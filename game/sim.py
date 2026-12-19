"""Oyun simülasyonu: robot yapay zekası, hedefler (sigorta -> jeneratör -> terminal), silah, diriltme.

Sunucu "yarı yetkili": oyuncu hareketi istemciden gelir (hız/duvar kontrolüyle doğrulanır),
robotlar, hasar, mermi, hedefler ve kazanma/kaybetme tamamen sunucuda hesaplanır.
"""
import math
import random
import time

from . import config as C
from .mapdata import GameMap, ROBOT_ZONES, room_cells
from .entities import num

KINDS = (
    # name, hp, yarıçap, devriye hızı, kovalama hızı, hasar, bekleme, görüş, duyma, erişim, vuruş öncesi bekleme, hedef yüksekliği
    {"name": "gezgin", "hp": 3, "r": 0.5, "patrol": 1.6, "chase": 3.0, "dmg": 12, "cd": 1.1,
     "sight": 11.0, "hear": 6.0, "reach": 1.6, "wind": 0.4, "cy": 1.0},
    {"name": "kosucu", "hp": 2, "r": 0.45, "patrol": 2.2, "chase": 5.0, "dmg": 8, "cd": 0.7,
     "sight": 14.0, "hear": 8.0, "reach": 1.5, "wind": 0.25, "cy": 0.9},
    {"name": "agir", "hp": 9, "r": 0.85, "patrol": 1.2, "chase": 2.6, "dmg": 30, "cd": 1.8,
     "sight": 10.0, "hear": 5.0, "reach": 2.2, "wind": 0.6, "cy": 1.3},
)
S_PATROL, S_INVEST, S_CHASE, S_WIND, S_STUN = 0, 1, 2, 3, 4

INTERACT_GEN = 3.6
INTERACT_TERM = 3.6
INTERACT_FUSE = 2.2
REVIVE_RANGE = 2.6


class Robot:
    __slots__ = ("id", "kind", "x", "z", "ry", "hp", "state", "path", "target", "lx", "lz", "lt",
                 "wait", "wind", "cd", "stun", "repath", "sense", "seen", "goal")

    def __init__(self, rid, kind, x, z, rng):
        self.id = rid
        self.kind = kind
        self.x = x
        self.z = z
        self.ry = rng.uniform(-math.pi, math.pi)
        self.hp = KINDS[kind]["hp"]
        self.state = S_PATROL
        self.path = []
        self.target = None
        self.lx = self.lz = 0.0
        self.lt = 0.0
        self.wait = rng.uniform(0.5, 3.0)
        self.wind = 0.0
        self.cd = 0.0
        self.stun = 0.0
        self.repath = 0.0
        self.sense = rng.uniform(0, 0.3)
        self.seen = None
        self.goal = None


def r2(v):
    return round(v, 2)


class World:
    def __init__(self, players, rng=None):
        self.rng = rng or random.Random()
        self.map = GameMap()
        self.players = players          # Room.players ile aynı sözlük (id -> Player)
        self.robots = []
        self.next_rid = 1
        self.t = 0.0
        self.tick = 0
        self.status = "play"            # play | win | lose
        self.events = []
        self.went = False
        self.fuse_state = [0, 0, 0]     # 0 yerde, 1 taşınıyor, 2 jeneratörde
        self.fuse_pos = [tuple(p) for p in self.map.fuses]
        self.gen_count = 0
        self.term = 0.0
        self.term_active = False
        self.wave_t = C.WAVE_INTERVAL
        self.ammo_taken = set()
        self.med_taken = set()
        self.end_t = 0.0
        self.stats = {"robots": 0}
        for i, p in enumerate(self.players.values()):
            p.reset()
            sx, sz = self.map.spawns[i % len(self.map.spawns)]
            p.x, p.z = sx, sz
        self._populate()

    # ------------------------------------------------------------------ kurulum
    def _populate(self):
        n = len(self.players)
        total = min(18, 6 + 2 * n)
        kinds = []
        heavy = max(1 if n >= 3 else 0, round(total * 0.15))
        runners = round(total * 0.25)
        kinds += [2] * heavy + [1] * runners
        kinds += [0] * (total - len(kinds))
        cells = []
        for z in ROBOT_ZONES:
            cells += room_cells(z)
        cells = [c for c in cells if not self.map.is_solid(*c)]
        self.rng.shuffle(cells)
        placed = []
        for kind in kinds:
            for c in cells:
                x, z = self.map.center(*c)
                if all(math.hypot(x - px, z - pz) > 7.0 for px, pz in placed):
                    placed.append((x, z))
                    cells.remove(c)
                    self._add_robot(kind, x, z)
                    break
            else:
                x, z = self.map.center(*cells.pop())
                self._add_robot(kind, x, z)

    def _add_robot(self, kind, x, z, alert=None):
        r = Robot(self.next_rid, kind, x, z, self.rng)
        self.next_rid += 1
        if alert:
            r.state = S_INVEST
            r.goal = alert
            r.wait = 0.0
        self.robots.append(r)
        return r

    def _spawn_wave(self, count, alert=None):
        room = C.MAX_ROBOTS - len(self.robots)
        count = min(count, room)
        for _ in range(max(0, count)):
            vx, vz = self.rng.choice(self.map.vents)
            roll = self.rng.random()
            kind = 2 if roll < 0.15 else (1 if roll < 0.45 else 0)
            r = self._add_robot(kind, vx, vz, alert)
            self.events.append(["rspawn", r.id])

    # ------------------------------------------------------------------ oyuncu girdileri
    def alive(self):
        return [p for p in self.players.values() if p.state == "alive"]

    def on_input(self, p, m):
        now = time.monotonic()
        p.ry = num(m.get("ry"), p.ry, -1000, 1000)
        p.pitch = num(m.get("p"), p.pitch, -1.5, 1.5)
        p.fl = bool(m.get("fl"))
        p.sprint = bool(m.get("sp"))
        if p.state != "alive" or self.t < C.BRIEF_SECONDS or self.status != "play":
            p.last_inp = now
            return
        x = num(m.get("x"), p.x, -1e4, 1e4)
        z = num(m.get("z"), p.z, -1e4, 1e4)
        dt = min(max(now - p.last_inp, 0.02), 0.5)
        p.last_inp = now
        maxd = C.SPRINT_SPEED * 1.5 * dt + 0.6
        if math.hypot(x - p.x, z - p.z) > maxd or self.map.collides(x, z, C.PLAYER_R - 0.02):
            p.fix = True
        else:
            p.x, p.z = x, z

    def on_reload(self, p):
        if p.state == "alive" and p.reload_t <= 0 and p.ammo < C.MAG_SIZE and p.res > 0:
            p.reload_t = C.RELOAD_SECONDS

    def on_shoot(self, p, m):
        if p.state != "alive" or self.t < C.BRIEF_SECONDS or self.status != "play":
            return
        if p.reload_t > 0 or p.fire_cd > 0:
            return
        if p.ammo <= 0:
            self.on_reload(p)
            return
        p.fire_cd = C.FIRE_COOLDOWN
        p.ammo -= 1
        yaw = num(m.get("ry"), p.ry, -1000, 1000)
        pit = num(m.get("p"), p.pitch, -1.5, 1.5)
        cp = math.cos(pit)
        dx, dy, dz = -math.sin(yaw) * cp, math.sin(pit), -math.cos(yaw) * cp
        ox, oy, oz = p.x, C.EYE, p.z
        # Duvara kadar yatay mesafe -> 3B mesafe
        wall_h = self.map.ray_wall(ox, oz, dx, dz, C.SHOT_RANGE)
        wall_t = wall_h / cp if cp > 0.05 else C.SHOT_RANGE
        max_t = min(C.SHOT_RANGE, wall_t)
        best = None
        best_t = max_t
        for r in self.robots:
            k = KINDS[r.kind]
            rx, ry_, rz = r.x - ox, k["cy"] - oy, r.z - oz
            t = rx * dx + ry_ * dy + rz * dz
            if t < 0 or t > best_t:
                continue
            d2 = rx * rx + ry_ * ry_ + rz * rz - t * t
            rad = k["r"] * 1.15 + 0.15
            if d2 <= rad * rad:
                best, best_t = r, t
        hx, hy, hz = ox + dx * best_t, oy + dy * best_t, oz + dz * best_t
        self.events.append(["shot", p.id, r2(hx), r2(hy), r2(hz), best.id if best else -1])
        if best:
            best.hp -= 1
            if best.hp <= 0:
                self.robots.remove(best)
                p.kills += 1
                self.stats["robots"] += 1
                self.events.append(["rdie", best.id, r2(best.x), r2(best.z)])
            else:
                best.stun = 0.12 if best.kind == 2 else 0.3
                best.state = S_STUN
                best.target = p.id
                best.lx, best.lz, best.lt = p.x, p.z, self.t
                best.path = []
                self.events.append(["hit", best.id])
        # Silah sesi robotları çeker
        for r in self.robots:
            if r.state in (S_PATROL, S_INVEST) and math.hypot(r.x - p.x, r.z - p.z) < 30:
                r.state = S_INVEST
                r.goal = (p.x, p.z)
                r.wait = 0.0
                r.path = []

    def on_interact(self, p):
        if p.state != "alive" or self.t < C.BRIEF_SECONDS or self.status != "play":
            return
        gx, gz = self.map.generator
        if p.carry >= 0 and math.hypot(p.x - gx, p.z - gz) <= INTERACT_GEN:
            idx = p.carry
            p.carry = -1
            self.fuse_state[idx] = 2
            self.gen_count += 1
            self.events.append(["ins", idx, self.gen_count, p.id])
            if self.gen_count == 1:
                self.events.append(["radio", "f1"])
            elif self.gen_count == 2:
                self.events.append(["radio", "f2"])
            elif self.gen_count >= C.FUSE_COUNT:
                self._power_on()
            return
        if p.carry < 0:
            for i in range(C.FUSE_COUNT):
                if self.fuse_state[i] == 0:
                    fx, fz = self.fuse_pos[i]
                    if math.hypot(p.x - fx, p.z - fz) <= INTERACT_FUSE:
                        self.fuse_state[i] = 1
                        p.carry = i
                        self.events.append(["pick", "f", i, p.id])
                        return

    def set_hold(self, p, on):
        p.hold = bool(on) and p.state == "alive"

    def on_leave(self, p):
        self._drop_fuse(p)

    # ------------------------------------------------------------------ olaylar
    def _power_on(self):
        self.map.open_gate()
        self.events.append(["gate"])
        self.events.append(["alarm"])
        self.events.append(["radio", "gen"])
        self._spawn_wave(3 + len(self.players), alert=self.map.generator)

    def _drop_fuse(self, p):
        if p.carry >= 0:
            idx = p.carry
            self.fuse_state[idx] = 0
            self.fuse_pos[idx] = (p.x, p.z)
            p.carry = -1
            self.events.append(["drop", idx, r2(p.x), r2(p.z)])

    def _damage_player(self, p, dmg, src):
        p.hp -= dmg
        self.events.append(["hurt", p.id, int(max(0, p.hp)), src.id if src else -1])
        if p.hp <= 0:
            p.hp = 0
            p.state = "down"
            p.down_t = C.DOWN_SECONDS
            p.hold = False
            p.sprint = False
            p.revive = 0.0
            self._drop_fuse(p)
            self.events.append(["down", p.id])

    # ------------------------------------------------------------------ ana döngü
    def take_events(self):
        ev, self.events = self.events, []
        return ev

    def step(self, dt):
        self.tick += 1
        if self.status != "play":
            self.end_t += dt
            return
        self.t += dt
        if self.t < C.BRIEF_SECONDS:
            return
        if not self.went:
            self.went = True
            self.events.append(["go"])
            self.events.append(["radio", "start"])

        for p in self.players.values():
            p.fire_cd = max(0.0, p.fire_cd - dt)
            if p.reload_t > 0:
                p.reload_t -= dt
                if p.reload_t <= 0:
                    take = min(C.MAG_SIZE - p.ammo, p.res)
                    p.ammo += take
                    p.res -= take
            if p.state == "down":
                p.down_t -= dt
                if p.down_t <= 0:
                    p.state = "dead"
                    p.revive = 0.0
                    self.events.append(["dead", p.id])

        self._holds(dt)
        self._pickups()
        self._robots(dt)
        self._waves(dt)
        self._check_end()

    def _holds(self, dt):
        revived = set()
        term_holders = 0
        tx, tz = self.map.terminal
        down = [p for p in self.players.values() if p.state == "down"]
        for p in self.players.values():
            if p.state != "alive" or not p.hold:
                continue
            target = None
            bd = REVIVE_RANGE
            for d in down:
                dist = math.hypot(d.x - p.x, d.z - p.z)
                if dist <= bd:
                    target, bd = d, dist
            if target:
                target.revive += dt / C.REVIVE_SECONDS
                revived.add(target.id)
                if target.revive >= 1.0:
                    target.state = "alive"
                    target.hp = C.REVIVE_HP
                    target.revive = 0.0
                    p.revives += 1
                    self.events.append(["revive", target.id])
            elif self.map.gate_open and math.hypot(p.x - tx, p.z - tz) <= INTERACT_TERM:
                term_holders += 1
        for d in down:
            if d.id not in revived:
                d.revive = max(0.0, d.revive - dt * 0.5)
        if term_holders and self.term < 1.0:
            if not self.term_active:
                self.term_active = True
                self.events.append(["radio", "term"])
                self._spawn_wave(2 + len(self.players) // 2)
            speed = min(2.5, 1.0 + 0.5 * (term_holders - 1))
            self.term = min(1.0, self.term + dt / C.TERMINAL_SECONDS * speed)

    def _pickups(self):
        for p in self.players.values():
            if p.state != "alive":
                continue
            for i, (ax, az) in enumerate(self.map.ammo):
                if i not in self.ammo_taken and p.res < C.MAX_RESERVE and math.hypot(p.x - ax, p.z - az) < 1.6:
                    self.ammo_taken.add(i)
                    p.res = min(C.MAX_RESERVE, p.res + C.AMMO_PICKUP)
                    self.events.append(["pick", "a", i, p.id])
            for i, (mx, mz) in enumerate(self.map.meds):
                if i not in self.med_taken and p.hp < C.MAX_HP and math.hypot(p.x - mx, p.z - mz) < 1.6:
                    self.med_taken.add(i)
                    p.hp = min(C.MAX_HP, p.hp + C.MED_PICKUP)
                    self.events.append(["pick", "m", i, p.id])

    def _waves(self, dt):
        if self.term_active and self.term < 1.0:
            self.wave_t -= dt
            if self.wave_t <= 0:
                self.wave_t = C.WAVE_INTERVAL
                self._spawn_wave(2 + len(self.players) // 2)
                self.events.append(["wave"])

    def _check_end(self):
        if self.term >= 1.0:
            self.status = "win"
            self.events.append(["radio", "win"])
            self.events.append(["win"])
        elif self.players and not self.alive():
            self.status = "lose"
            self.events.append(["radio", "lose"])
            self.events.append(["lose"])

    # ------------------------------------------------------------------ robot yapay zekası
    def _robots(self, dt):
        alive = self.alive()
        for r in self.robots:
            self._robot_step(r, dt, alive)
        # Robotlar birbirinin içine girmesin
        rs = self.robots
        for i in range(len(rs)):
            a = rs[i]
            for j in range(i + 1, len(rs)):
                b = rs[j]
                dx, dz = b.x - a.x, b.z - a.z
                d = math.hypot(dx, dz)
                lim = KINDS[a.kind]["r"] + KINDS[b.kind]["r"]
                if 0.001 < d < lim:
                    push = (lim - d) * 0.5
                    ux, uz = dx / d, dz / d
                    a.x, a.z = self.map.slide(a.x, a.z, -ux * push, -uz * push, KINDS[a.kind]["r"])
                    b.x, b.z = self.map.slide(b.x, b.z, ux * push, uz * push, KINDS[b.kind]["r"])

    def _robot_step(self, r, dt, alive):
        k = KINDS[r.kind]
        r.cd = max(0.0, r.cd - dt)
        if r.stun > 0:
            r.stun -= dt
            r.state = S_STUN
            return
        if r.state == S_STUN:
            r.state = S_CHASE if r.target is not None else S_PATROL

        # --- algılama (her 0.2-0.3 sn'de bir)
        r.sense -= dt
        if r.sense <= 0:
            r.sense = 0.2 + self.rng.random() * 0.1
            r.seen = None
            best = 1e9
            heard = None
            for p in alive:
                d = math.hypot(p.x - r.x, p.z - r.z)
                rng = k["sight"] * (1.8 if p.fl else 1.0) * (1.3 if p.sprint else 1.0)
                if d <= rng and d < best and self.map.los(r.x, r.z, p.x, p.z):
                    r.seen, best = p.id, d
                elif p.sprint and d <= k["hear"] * 1.5:
                    heard = p
            if r.seen is not None:
                p = self.players[r.seen]
                r.lx, r.lz, r.lt = p.x, p.z, self.t
                if r.state in (S_PATROL, S_INVEST):
                    r.state = S_CHASE
                    r.target = r.seen
                    r.path = []
                    self.events.append(["alert", r.id])
                elif r.state == S_CHASE:
                    r.target = r.seen
            elif heard is not None and r.state == S_PATROL:
                r.state = S_INVEST
                r.goal = (heard.x, heard.z)
                r.wait = 0.0
                r.path = []

        # --- durum işleme
        if r.state == S_WIND:
            r.wind -= dt
            if r.wind <= 0:
                tgt = self.players.get(r.target)
                if tgt and tgt.state == "alive" and math.hypot(tgt.x - r.x, tgt.z - r.z) <= k["reach"] + 0.7:
                    self._damage_player(tgt, k["dmg"], r)
                r.cd = k["cd"]
                r.state = S_CHASE
            return

        if r.state == S_CHASE:
            tgt = self.players.get(r.target)
            if tgt is None or tgt.state != "alive":
                r.state, r.target, r.path = S_PATROL, None, []
                return
            if r.seen != r.target and self.t - r.lt > 4.0:
                r.state, r.goal, r.wait, r.path, r.target = S_INVEST, (r.lx, r.lz), 0.0, [], None
                return
            tx, tz = (tgt.x, tgt.z) if r.seen == r.target else (r.lx, r.lz)
            d = math.hypot(tgt.x - r.x, tgt.z - r.z)
            if d <= k["reach"] and r.cd <= 0 and self.map.los(r.x, r.z, tgt.x, tgt.z):
                r.state = S_WIND
                r.wind = k["wind"]
                r.ry = math.atan2(tgt.x - r.x, tgt.z - r.z)
                self.events.append(["ratk", r.id])
                return
            if d > k["reach"] * 0.8:
                self._goto(r, tx, tz, k["chase"], dt)
            else:
                r.ry = math.atan2(tgt.x - r.x, tgt.z - r.z)
            return

        if r.state == S_INVEST:
            if r.goal is None:
                r.state = S_PATROL
                return
            if self._goto(r, r.goal[0], r.goal[1], k["patrol"] * 1.5, dt):
                r.wait += dt
                if r.wait > 2.0:
                    r.state, r.goal, r.path = S_PATROL, None, []
            return

        # devriye
        if r.goal is None:
            r.wait -= dt
            if r.wait <= 0:
                self._pick_patrol_goal(r)
            return
        if self._goto(r, r.goal[0], r.goal[1], k["patrol"], dt):
            r.goal = None
            r.wait = self.rng.uniform(1.0, 3.5)

    def _pick_patrol_goal(self, r):
        for _ in range(12):
            cx, cz = self.rng.choice(self.map.floor_cells)
            x, z = self.map.center(cx, cz)
            d = math.hypot(x - r.x, z - r.z)
            if 8.0 < d < 45.0 and not self.map.is_solid(cx, cz):
                r.goal = (x, z)
                r.path = []
                return
        r.wait = 1.0

    def _goto(self, r, tx, tz, speed, dt):
        """Hedefe doğru yürü. Hedefe vardıysa True."""
        k = KINDS[r.kind]
        d = math.hypot(tx - r.x, tz - r.z)
        if d < 0.9:
            return True
        r.repath -= dt
        if not r.path or r.repath <= 0:
            r.repath = 0.5
            if d < 14 and self.map.walkable_line(r.x, r.z, tx, tz, k["r"]):
                r.path = [(tx, tz)]
            else:
                r.path = self.map.find_path(r.x, r.z, tx, tz)
                if not r.path:
                    # ulaşılamıyor (ör. kapalı kapı): hedefi bırak
                    r.goal = None
                    r.wait = 0.8
                    if r.state == S_INVEST:
                        r.state = S_PATROL
                    return False
        while r.path:
            wx, wz = r.path[0]
            dx, dz = wx - r.x, wz - r.z
            dd = math.hypot(dx, dz)
            if dd < 0.5 and len(r.path) > 1:
                r.path.pop(0)
                continue
            if dd < 0.05:
                r.path.pop(0)
                continue
            step = min(speed * dt, dd)
            r.ry = math.atan2(dx, dz)
            nx, nz = self.map.slide(r.x, r.z, dx / dd * step, dz / dd * step, k["r"])
            if abs(nx - r.x) + abs(nz - r.z) < 1e-4:
                r.repath = 0.0   # sıkıştı, yolu yeniden hesapla
            r.x, r.z = nx, nz
            if dd <= step + 0.05 and len(r.path) == 1:
                r.path.pop(0)
            break
        return not r.path and math.hypot(tx - r.x, tz - r.z) < 1.2

    # ------------------------------------------------------------------ anlık görüntü
    @staticmethod
    def flags(p):
        f = 0
        if p.fl:
            f |= 1
        if p.sprint:
            f |= 2
        if p.state == "down":
            f |= 4
        if p.state == "dead":
            f |= 8
        if p.carry >= 0:
            f |= 16
        if p.reload_t > 0:
            f |= 32
        return f

    def snapshot_base(self, events):
        return {
            "t": "s",
            "n": self.tick,
            "p": [[p.id, r2(p.x), r2(p.z), r2(p.ry), r2(p.pitch), self.flags(p), int(p.hp), r2(p.revive)]
                  for p in self.players.values()],
            "r": [[r.id, r.kind, r2(r.x), r2(r.z), r2(r.ry), r.state, r.hp] for r in self.robots],
            "o": {
                "f": [[self.fuse_state[i], r2(self.fuse_pos[i][0]), r2(self.fuse_pos[i][1])] for i in range(C.FUSE_COUNT)],
                "g": self.gen_count,
                "d": 1 if self.map.gate_open else 0,
                "tp": round(self.term, 3),
            },
            "ev": events,
        }

    def me_block(self, p):
        me = {
            "hp": int(p.hp), "am": p.ammo, "rs": p.res, "cr": p.carry,
            "st": 0 if p.state == "alive" else (1 if p.state == "down" else 2),
            "dt": round(max(0.0, p.down_t), 1), "rv": round(p.revive, 2),
            "rl": 1 if p.reload_t > 0 else 0,
        }
        if p.fix:
            me["fx"] = [r2(p.x), r2(p.z)]
            p.fix = False
        return me
