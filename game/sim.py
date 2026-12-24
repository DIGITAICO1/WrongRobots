"""Oyun simülasyonu: 3 kat, envanter, kapılar/dolaplar, görevler, vahşi robotlar, jumpscare, konuşmalar.

Sunucu "yarı yetkili": oyuncu hareketi istemciden gelir (hız/duvar kontrolüyle doğrulanır);
robotlar, hasar, eşyalar, görevler ve kazanma/kaybetme tamamen sunucuda hesaplanır.
"""
import math
import random
import time

from . import config as C
from .levels import build_levels, LIFT, CS, SLOT_ITEMS
from .mapdata import GameMap, room_cells
from .entities import num, ICODE

KINDS = (
    # hp, yarıçap, devriye, kovalama, hasar, bekleme, görüş, duyma, erişim, atılma öncesi, hedef yüksekliği, atılma menzili, kaybetme sn
    {"hp": 3, "r": 0.5, "patrol": 2.0, "chase": 5.4, "dmg": 14, "cd": 1.0, "sight": 13.0, "hear": 7.0,
     "reach": 1.7, "wind": 0.45, "cy": 1.0, "lunge": 4.6, "lose": 5.0},
    {"hp": 1, "r": 0.45, "patrol": 2.8, "chase": 7.8, "dmg": 9, "cd": 0.7, "sight": 16.0, "hear": 9.0,
     "reach": 1.6, "wind": 0.35, "cy": 0.9, "lunge": 5.5, "lose": 6.0},
    {"hp": 10, "r": 0.85, "patrol": 1.4, "chase": 4.4, "dmg": 32, "cd": 1.7, "sight": 12.0, "hear": 6.0,
     "reach": 2.3, "wind": 0.6, "cy": 1.3, "lunge": 0.0, "lose": 5.0},
    {"hp": 16, "r": 0.6, "patrol": 3.2, "chase": 7.2, "dmg": 38, "cd": 1.2, "sight": 22.0, "hear": 16.0,
     "reach": 2.2, "wind": 0.5, "cy": 1.5, "lunge": 6.5, "lose": 12.0},
)
S_PATROL, S_INVEST, S_CHASE, S_WIND, S_STUN, S_DORMANT, S_WAKE = 0, 1, 2, 3, 4, 5, 6

REVIVE_RANGE = 2.6


def r2(v):
    return round(v, 2)


class Robot:
    __slots__ = ("id", "kind", "lv", "x", "z", "ry", "hp", "state", "path", "target", "lx", "lz", "lt", "wait",
                 "wind", "cd", "stun", "repath", "sense", "seen", "goal", "timer", "hit", "dir")

    def __init__(self, rid, kind, lv, x, z, rng):
        self.id = rid
        self.kind = kind
        self.lv = lv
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
        self.timer = 0.0
        self.hit = False
        self.dir = (0.0, 0.0)


class World:
    def __init__(self, players, rng=None, settings=None):
        self.rng = rng or random.Random()
        self.set = dict(settings or {})
        self.diff = C.DIFF[int(self.set.get("diff", 1)) % 3]
        self.players = players
        self.levels = build_levels()
        self.t = 0.0
        self.tick = 0
        self.status = "play"
        self.events = []
        self.went = False
        self.end_t = 0.0
        self.stats = {"robots": 0}
        self.robots = []
        self.next_rid = 1
        self.power = False
        self.f2 = False
        self.f3 = False
        self.f4 = False
        self.sec_open = False
        self.max_lv = 0
        self._lift_radio = set()
        self.tp = 0.0
        self.wipe_started = False
        self.hunt_t = self.diff["hunt"]
        self.banter_t = 40.0
        self.bark_global = 0.0
        self.last_conv = {}
        self.fs_t = 0
        self.fs_force = True

        # ---- kapılar, dolaplar, eşyalar, görevler (küresel numaralı)
        self.doors, self.conts, self.tasks, self.notes, self.scares = [], [], [], [], []
        self.items = {}
        self.next_iid = 1
        for lv in self.levels:
            i = lv["idx"]
            for (cx, cz, kind, need) in lv["doors"]:
                x, z = GameMap.center(cx, cz)
                self.doors.append({"id": len(self.doors), "lv": i, "cx": cx, "cz": cz, "x": x, "z": z, "kind": kind,
                                   "need": need, "open": False, "locked": kind in "kg"})
            for (cx, cz, kind, loot) in lv["conts"]:
                x, z = GameMap.center(cx, cz)
                self.conts.append({"id": len(self.conts), "lv": i, "cx": cx, "cz": cz, "x": x, "z": z, "kind": kind,
                                   "loot": loot, "open": False})
            for t in lv["tasks"]:
                x, z = GameMap.center(*t["pos"])
                self.tasks.append({"id": len(self.tasks), "lv": i, "x": x, "z": z, "type": t["type"], "key": t["key"],
                                   "need": t["need"], "n": t["n"], "secs": t["secs"], "prog": 0.0, "count": 0,
                                   "done": False, "started": False, "holders": 0, "wave_t": 0.0})
            for (cx, cz, n) in lv["notes"]:
                x, z = GameMap.center(cx, cz)
                self.notes.append({"id": n, "lv": i, "x": x, "z": z})
            for (rect, kind) in lv["scares"]:
                self.scares.append({"lv": i, "rect": rect, "kind": kind, "done": False})
            for (typ, c) in lv["items"]:
                x, z = GameMap.center(*c)
                self._add_item(typ, x, z, i, silent=True)
            for (typ, cx, cz, y) in lv["shelf"]:
                x, z = GameMap.center(cx, cz)
                self._add_item(typ, x, z, i, silent=True, y=y)
            self.cams = getattr(self, "cams", [])
            for (cx, cz) in lv.get("cams", []):
                x, z = GameMap.center(cx, cz)
                self.cams.append({"lv": i, "x": x, "z": z})
        self.maps = [GameMap(lv, self.doors) for lv in self.levels]

        # ---- oyuncular
        for i, p in enumerate(self.players.values()):
            p.reset()
            sx, sz = GameMap.center(*self.levels[0]["spawns"][i % len(self.levels[0]["spawns"])])
            p.x, p.z = sx, sz
        self._populate()

    # ------------------------------------------------------------------ kurulum
    def _scale(self):
        n = max(1, len(self.players))
        return (0.7 + 0.15 * n) * self.diff["count"]

    def _populate(self):
        for lv in self.levels:
            i = lv["idx"]
            total = max(2, round(lv["base"] * self._scale()))
            cells = []
            for z in lv["zones"]:
                cells += room_cells(lv, z)
            self.rng.shuffle(cells)
            placed = []
            for k in range(total):
                roll = self.rng.random()
                kind = 2 if (i >= 1 and roll < 0.12) else (1 if roll < 0.32 else 0)
                if i >= 3 and self.diff["proto"] and roll > 0.88:
                    kind = 3
                for c in cells:
                    x, z = GameMap.center(*c)
                    if all(math.hypot(x - px, z - pz) > 8.0 for px, pz in placed):
                        placed.append((x, z))
                        cells.remove(c)
                        self._add_robot(kind, i, x, z)
                        break
            for c in lv["dormant"]:
                x, z = GameMap.center(*c)
                r = self._add_robot(self.rng.choice((0, 0, 1)), i, x, z)
                r.state = S_DORMANT

    def _add_robot(self, kind, lv, x, z, state=None, goal=None):
        r = Robot(self.next_rid, kind, lv, x, z, self.rng)
        self.next_rid += 1
        if goal is not None:
            r.state = S_INVEST
            r.goal = goal
            r.wait = 0.0
        if state is not None:
            r.state = state
        self.robots.append(r)
        return r

    def _add_item(self, typ, x, z, lv, silent=False, y=0.0):
        iid = self.next_iid
        self.next_iid += 1
        self.items[iid] = {"id": iid, "type": typ, "x": x, "z": z, "lv": lv, "y": y}
        if not silent:
            self.events.append(["iadd", iid, ICODE[typ], r2(x), r2(z), lv, r2(y)])
        return iid

    def _vent(self, lv, near=None, far_from=None, min_d=0.0):
        vents = [GameMap.center(*c) for c in self.levels[lv]["vents"]]
        if near is not None:
            vents.sort(key=lambda v: math.hypot(v[0] - near[0], v[1] - near[1]))
            return vents[0]
        if far_from:
            ok = [v for v in vents if all(math.hypot(v[0] - fx, v[1] - fz) > min_d for fx, fz in far_from)]
            if ok:
                return self.rng.choice(ok)
        return self.rng.choice(vents)

    def _spawn_wave(self, lv, count, alert=None):
        room = C.MAX_ROBOTS_PER_LEVEL - sum(1 for r in self.robots if r.lv == lv)
        count = max(0, min(count, room))
        for _ in range(count):
            vx, vz = self._vent(lv)
            roll = self.rng.random()
            kind = 2 if (lv >= 1 and roll < 0.1) else (1 if roll < 0.45 else 0)
            r = self._add_robot(kind, lv, vx, vz, goal=alert or self._players_center(lv))
            self.events.append(["rspawn", r.id, lv])
        if count:
            self.events.append(["wave", lv])

    def _players_center(self, lv):
        ps = [p for p in self.players.values() if p.state == "alive" and p.lv == lv]
        if not ps:
            return None
        return (sum(p.x for p in ps) / len(ps), sum(p.z for p in ps) / len(ps))

    # ------------------------------------------------------------------ yardımcılar
    def alive(self):
        return [p for p in self.players.values() if p.state == "alive"]

    def take_events(self):
        ev, self.events = self.events, []
        return ev

    def _bark(self, p, cat, force=False):
        if p is None or p.state != "alive":
            return
        if not force and (p.bark_t > 0 or self.bark_global > 0):
            return
        p.bark_t = 9.0
        self.bark_global = 2.5
        self.events.append(["bark", p.id, cat, self.rng.randrange(1000)])

    def _noise(self, lv, x, z, radius):
        """Gürültü: yakındaki robotları olay yerine çağırır."""
        for r in self.robots:
            if r.lv != lv or r.state in (S_DORMANT, S_WAKE, S_STUN):
                continue
            if r.state in (S_PATROL, S_INVEST) and math.hypot(r.x - x, r.z - z) < radius * (1.5 if r.kind == 3 else 1.0):
                r.state = S_INVEST
                r.goal = (x, z)
                r.wait = 0.0
                r.path = []

    def _msg(self, p, key):
        self.events.append(["msg", p.id, key])

    def _free_slot(self, p):
        if p.inv[p.sel] is None:
            return p.sel
        for i, v in enumerate(p.inv):
            if v is None:
                return i
        return -1

    def _take_item(self, p, typ):
        """Envanterden (herhangi bir slot) bir eşya düşür. Varsa True."""
        for i, v in enumerate(p.inv):
            if v == typ:
                p.inv[i] = None
                return True
        return False

    def _has_item(self, p, typ):
        return typ in p.inv

    # ------------------------------------------------------------------ oyuncu girdileri
    def on_input(self, p, m):
        now = time.monotonic()
        p.ry = num(m.get("ry"), p.ry, -1000, 1000)
        p.pitch = num(m.get("p"), p.pitch, -1.5, 1.5)
        p.y = num(m.get("y"), p.y, 0.0, 2.0)
        p.fl = bool(m.get("fl")) and p.has_light and p.bat > 0 and p.state != "dead"
        p.sprint = bool(m.get("sp"))
        if p.state != "alive" or self.t < C.BRIEF_SECONDS or self.status != "play" or p.trav > 0:
            p.last_inp = now
            p.moving = False
            return
        x = num(m.get("x"), p.x, -1e4, 1e4)
        z = num(m.get("z"), p.z, -1e4, 1e4)
        dt = min(max(now - p.last_inp, 0.02), 0.5)
        p.last_inp = now
        maxd = C.SPRINT_SPEED * 1.5 * dt + 0.6
        gm = self.maps[p.lv]
        if math.hypot(x - p.x, z - p.z) > maxd or gm.collides(x, z, C.PLAYER_R - 0.02):
            p.fix = True
            p.moving = False
        else:
            p.moving = math.hypot(x - p.x, z - p.z) > 0.03
            p.x, p.z = x, z
        p.water = gm.in_water(p.x, p.z)

    def on_reload(self, p):
        if p.state == "alive" and p.reload_t <= 0 and p.ammo < C.MAG_SIZE and p.res > 0:
            p.reload_t = C.RELOAD_SECONDS

    def on_shoot(self, p, m):
        if p.state != "alive" or self.t < C.BRIEF_SECONDS or self.status != "play" or p.trav > 0:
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
        ox, oy, oz = p.x, C.EYE + p.y, p.z
        gm = self.maps[p.lv]
        wall_h = gm.ray_wall(ox, oz, dx, dz, C.SHOT_RANGE)
        wall_t = wall_h / cp if cp > 0.05 else C.SHOT_RANGE
        max_t = min(C.SHOT_RANGE, wall_t)
        best, best_t = None, max_t
        for r in self.robots:
            if r.lv != p.lv:
                continue
            k = KINDS[r.kind]
            lying = r.state in (S_DORMANT,)
            cy = 0.25 if lying else k["cy"]
            rx, ry_, rz = r.x - ox, cy - oy, r.z - oz
            t = rx * dx + ry_ * dy + rz * dz
            if t < 0 or t > best_t:
                continue
            d2 = rx * rx + ry_ * ry_ + rz * rz - t * t
            rad = k["r"] * 1.15 + 0.15
            if d2 <= rad * rad:
                best, best_t = r, t
        hx, hy, hz = ox + dx * best_t, oy + dy * best_t, oz + dz * best_t
        self.events.append(["shot", p.id, r2(hx), r2(hy), r2(hz), best.id if best else -1, p.lv])
        if best:
            best.hp -= 1
            if best.hp <= 0:
                self.robots.remove(best)
                p.kills += 1
                self.stats["robots"] += 1
                self.events.append(["rdie", best.id, r2(best.x), r2(best.z), best.lv])
                if self.rng.random() < 0.5:
                    self._bark(p, "kill")
            else:
                if best.state in (S_DORMANT, S_WAKE):
                    best.state = S_CHASE
                    best.timer = 0
                tough = best.kind >= 2
                best.stun = 0.05 if tough else 0.25
                if best.state != S_WIND:
                    best.state = S_STUN
                best.target = p.id
                best.lx, best.lz, best.lt = p.x, p.z, self.t
                best.path = []
                self.events.append(["hit", best.id])
        self._noise(p.lv, p.x, p.z, 30)

    def on_sel(self, p, i):
        if isinstance(i, int) and not isinstance(i, bool) and 0 <= i < C.INV_SLOTS:
            p.sel = i

    def on_drop(self, p):
        if p.state != "alive" or p.trav > 0:
            return
        typ = p.inv[p.sel]
        if typ is None:
            return
        p.inv[p.sel] = None
        fx, fz = -math.sin(p.ry), -math.cos(p.ry)
        x, z = p.x + fx * 1.0, p.z + fz * 1.0
        if self.maps[p.lv].collides(x, z, 0.3):
            x, z = p.x, p.z
        self._add_item(typ, x, z, p.lv)

    def on_useitem(self, p):
        if p.state != "alive" or p.trav > 0:
            return
        typ = p.inv[p.sel]
        if typ == "battery":
            if not p.has_light:
                self._msg(p, "need_light")
            elif p.bat >= 99:
                self._msg(p, "bat_full")
            else:
                p.inv[p.sel] = None
                p.bat = min(100.0, p.bat + C.BAT_ITEM)
                self.events.append(["use", p.id, "battery"])
                self._bark(p, "battery")
        elif typ == "medkit":
            if p.hp >= C.MAX_HP:
                self._msg(p, "hp_full")
            else:
                p.inv[p.sel] = None
                p.hp = min(C.MAX_HP, p.hp + C.MED_HEAL)
                self.events.append(["use", p.id, "medkit"])
                self._bark(p, "heal")
        elif typ is not None:
            self._msg(p, "cant_use")

    # ------------------------------------------------------------------ etkileşim
    def _focus(self, p):
        """Oyuncunun baktığı/yakınındaki etkileşim: (tür, id) ya da None."""
        if p.state != "alive" or p.trav > 0:
            return None
        fx, fz = -math.sin(p.ry), -math.cos(p.ry)
        best, bs = None, 1e9

        def consider(kind, ident, x, z, rng, face, bonus=0.0):
            nonlocal best, bs
            dx, dz = x - p.x, z - p.z
            d = math.hypot(dx, dz)
            if d > rng:
                return
            if face and d > 0.9 and (dx * fx + dz * fz) / d < 0.3:
                return
            s = d + bonus
            if s < bs:
                bs, best = s, (kind, ident)

        for q in self.players.values():
            if q is not p and q.state == "down" and q.lv == p.lv:
                consider(1, q.id, q.x, q.z, REVIVE_RANGE, False, -100)
        for t in self.tasks:
            if t["lv"] == p.lv and not t["done"]:
                consider(2, t["id"], t["x"], t["z"], 3.4, True, 0.6)
        lx, lz = GameMap.center(*LIFT)
        consider(3, 0, lx, lz, 2.6, False, 0.6)
        for d in self.doors:
            if d["lv"] == p.lv and d["kind"] != "g":
                consider(4, d["id"], d["x"], d["z"], 3.6, True, 0.2)
        for c in self.conts:
            if c["lv"] != p.lv:
                continue
            if not c["open"]:
                consider(5, c["id"], c["x"], c["z"], 3.3, True)
            elif c["loot"] and c["loot"] != "ROBOT":
                consider(8, c["id"], c["x"], c["z"], 3.3, True, -0.2)
        for cm in self.cams:
            if cm["lv"] == p.lv:
                consider(9, 0, cm["x"], cm["z"], 3.4, True, 0.5)
        for it in self.items.values():
            if it["lv"] != p.lv:
                continue
            if it.get("y", 0) > 0:
                consider(6, it["id"], it["x"], it["z"], 2.8, True, -0.3)
            elif it["type"] != "ammo":
                consider(6, it["id"], it["x"], it["z"], 1.9, False, -0.3)
        for n in self.notes:
            if n["lv"] == p.lv:
                consider(7, n["id"], n["x"], n["z"], 2.2, False)
        return best

    def on_interact(self, p):
        if p.state != "alive" or self.t < C.BRIEF_SECONDS or self.status != "play":
            return
        f = self._focus(p)
        if not f:
            return
        kind, ident = f
        if kind == 6:
            it = self.items.get(ident)
            if it:
                self._pickup(p, it)
        elif kind == 5:
            self._open_container(p, self.conts[ident])
        elif kind == 8:
            self._take_from_container(p, self.conts[ident])
        elif kind == 4:
            self._use_door(p, self.doors[ident])
        elif kind == 2:
            self._use_task(p, self.tasks[ident])
        elif kind == 7:
            self.events.append(["note", p.id, ident])

    def _pickup(self, p, it):
        typ = it["type"]
        if typ == "ammo":
            if p.res >= C.MAX_RESERVE:
                self._msg(p, "ammo_full")
                return
            p.res = min(C.MAX_RESERVE, p.res + C.AMMO_PICKUP)
            del self.items[it["id"]]
            self.events.append(["irem", it["id"]])
            self.events.append(["pick", p.id, ICODE[typ]])
            return
        if typ == "flashlight":
            if p.has_light:
                self._msg(p, "have_light")
                return
            p.has_light = True
            p.bat = 100.0
            self._bark(p, "light", force=True)
        else:
            slot = self._free_slot(p)
            if slot < 0:
                self._msg(p, "full")
                return
            p.inv[slot] = typ
            if typ in ("card_a", "card_b", "wipekey"):
                self._bark(p, "key")
        del self.items[it["id"]]
        self.events.append(["irem", it["id"]])
        self.events.append(["pick", p.id, ICODE[typ]])

    def _open_container(self, p, c):
        c["open"] = True
        loot = c["loot"]
        self.events.append(["copen", c["id"], 1 if loot == "ROBOT" else 0, ICODE.get(loot, 0) if loot != "ROBOT" else 0])
        gm = self.maps[c["lv"]]
        if loot == "ROBOT":
            kind = self.rng.choice((0, 1, 1))
            x, z = self._front(c, p, gm)
            r = self._add_robot(kind, c["lv"], x, z)
            r.state = S_WIND
            r.wind = 0.5
            r.target = p.id
            r.ry = math.atan2(p.x - x, p.z - z)
            r.hit = False
            r.dir = (math.sin(r.ry), math.cos(r.ry))
            self.events.append(["scare", "locker", c["lv"], r2(x), r2(z)])
            self._bark(p, "trap", force=True)
            self._noise(c["lv"], x, z, 14)
        # sıradan dolap/sandıkta eşya içeride kalır; E ile alınır (_take_from_container)

    def _take_from_container(self, p, c):
        typ = c["loot"]
        if not typ or typ == "ROBOT":
            return
        if typ == "ammo":
            if p.res >= C.MAX_RESERVE:
                self._msg(p, "ammo_full")
                return
            p.res = min(C.MAX_RESERVE, p.res + C.AMMO_PICKUP)
        elif typ == "flashlight":
            if p.has_light:
                self._msg(p, "have_light")
                return
            p.has_light = True
            p.bat = 100.0
            self._bark(p, "light", force=True)
        else:
            slot = self._free_slot(p)
            if slot < 0:
                self._msg(p, "full")
                return
            p.inv[slot] = typ
            if typ in ("card_a", "card_b", "wipekey"):
                self._bark(p, "key")
        c["loot"] = None
        self.events.append(["ctake", c["id"]])
        self.events.append(["pick", p.id, ICODE[typ]])

    def _front(self, c, p, gm):
        dx, dz = p.x - c["x"], p.z - c["z"]
        d = math.hypot(dx, dz) or 1
        for dist in (2.6, 2.2, 1.8):
            x, z = c["x"] + dx / d * dist, c["z"] + dz / d * dist
            if not gm.collides(x, z, 0.3):
                return x, z
        return p.x, p.z

    def _use_door(self, p, d):
        gm = self.maps[d["lv"]]
        if d["open"]:
            for q in list(self.players.values()) + self.robots:
                if getattr(q, "lv", None) == d["lv"] and math.hypot(q.x - d["x"], q.z - d["z"]) < 1.9:
                    self._msg(p, "blocked")
                    return
            d["open"] = False
            gm.set_door(d, False)
            self.events.append(["dopen", d["id"], 0, 1 if d["locked"] else 0])
            return
        if d["locked"]:
            if d["kind"] == "k" and d["need"] and self._take_item(p, d["need"]):
                d["locked"] = False
                if d["need"] == "card_a":
                    self.sec_open = True
                    self.events.append(["radio", "card"])
                self._bark(p, "door", force=True)
            else:
                self._msg(p, "locked_" + d["need"] if d["need"] else "locked")
                return
        d["open"] = True
        gm.set_door(d, True)
        self.events.append(["dopen", d["id"], 1, 0])
        self._noise(d["lv"], d["x"], d["z"], 10)

    def _use_task(self, p, t):
        if t["type"] == "insert":
            if self._take_item(p, t["need"]):
                t["count"] += 1
                self.events.append(["tins", t["id"], t["count"]])
                if t["count"] == 1:
                    self.events.append(["radio", "f1"])
                elif t["count"] == 2:
                    self.events.append(["radio", "f2"])
                self._bark(p, "fuse", force=True)
                if t["count"] >= t["n"]:
                    t["done"] = True
                    self._power_on()
            else:
                self._msg(p, "need_" + t["need"])
        elif t["type"] == "terminal":
            if t["count"] == 0:
                if self._take_item(p, t["need"]):
                    t["count"] = 1
                    self.events.append(["tins", t["id"], 1])
                    self.events.append(["radio", "wipe_in"])
                else:
                    self._msg(p, "need_wipekey")
        else:
            if not self._task_ready(t):
                self._msg(p, "not_ready")

    def _task_ready(self, t):
        return t["type"] == "hold" or (t["type"] == "terminal" and t["count"] >= 1)

    def on_lift(self, p, to):
        if p.state != "alive" or p.trav > 0 or self.status != "play":
            return
        if not isinstance(to, int) or isinstance(to, bool) or not (0 <= to < len(self.levels)) or to == p.lv:
            return
        lx, lz = GameMap.center(*LIFT)
        if math.hypot(p.x - lx, p.z - lz) > 3.0:
            return
        if not self.power:
            self._msg(p, "lift_off")
            return
        if (to >= 2 and not self.f2) or (to >= 3 and not self.f3) or (to >= 4 and not self.f4):
            self._msg(p, "lift_locked" if to == 2 else "lift_locked" + str(to))
            return
        p.trav = C.LIFT_SECONDS
        p.trav_to = to
        p.hold = False
        self.events.append(["lift", p.id, to, 0])
        self._noise(p.lv, lx, lz, 24)
        self._noise(to, lx, lz, 24)
        self._bark(p, "lift")

    def set_hold(self, p, on):
        p.hold = bool(on) and p.state == "alive"

    def on_leave(self, p):
        self._drop_all(p)

    # ------------------------------------------------------------------ olaylar
    def _power_on(self):
        self.power = True
        gate = next(d for d in self.doors if d["kind"] == "g")
        gate["locked"] = False
        gate["open"] = True
        self.maps[gate["lv"]].set_door(gate, True)
        self.events.append(["dopen", gate["id"], 1, 0])
        self.events.append(["power"])
        self.events.append(["alarm"])
        self.events.append(["radio", "power"])
        self._spawn_wave(0, 2 + len(self.players), alert=GameMap.center(*LIFT))

    def _drop_all(self, p):
        for i, typ in enumerate(p.inv):
            if typ:
                ang = self.rng.uniform(0, 6.28)
                x, z = p.x + math.cos(ang) * 0.9, p.z + math.sin(ang) * 0.9
                if self.maps[p.lv].collides(x, z, 0.3):
                    x, z = p.x, p.z
                self._add_item(typ, x, z, p.lv)
                p.inv[i] = None

    def _damage_player(self, p, dmg, src):
        if p.trav > 0 or p.state != "alive":
            return
        p.hp -= dmg * self.diff["dmg"]
        self.events.append(["hurt", p.id, int(max(0, p.hp)), src.id if src else -1])
        if p.hp > 0:
            self._bark(p, "hurt")
        if p.hp <= 0:
            p.hp = 0
            p.state = "down"
            p.down_t = C.DOWN_SECONDS
            p.hold = False
            p.sprint = False
            p.revive = 0.0
            self._drop_all(p)
            self.events.append(["down", p.id])
            for q in self.alive():
                if q.lv == p.lv:
                    self._bark(q, "down_mate")
                    break

    # ------------------------------------------------------------------ ana döngü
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
        self.bark_global = max(0.0, self.bark_global - dt)

        for p in self.players.values():
            p.fire_cd = max(0.0, p.fire_cd - dt)
            p.bark_t = max(0.0, p.bark_t - dt)
            if p.reload_t > 0:
                p.reload_t -= dt
                if p.reload_t <= 0:
                    take = min(C.MAG_SIZE - p.ammo, p.res)
                    p.ammo += take
                    p.res -= take
            if p.fl and p.state == "alive":
                p.bat = max(0.0, p.bat - C.BAT_DRAIN * dt)
                if p.bat <= 0:
                    p.fl = False
                    self._msg(p, "bat_dead")
            if p.trav > 0:
                p.trav -= dt
                if p.trav <= 0:
                    self._arrive(p)
            if p.state == "down":
                p.down_t -= dt
                if p.down_t <= 0:
                    p.state = "dead"
                    p.revive = 0.0
                    self.events.append(["dead", p.id])
            p.focus = self._focus(p)

        self._holds(dt)
        self._pickups()
        self._scares()
        self._robots(dt)
        self._hunters(dt)
        self._banter(dt)
        self._check_end()

    def _arrive(self, p):
        p.lv = p.trav_to
        p.trav = 0.0
        self.max_lv = max(self.max_lv, p.lv)
        lx, lz = GameMap.center(*LIFT)
        idx = list(self.players).index(p.id)
        ox, oz = ((idx % 3) - 1) * 0.8, ((idx // 3) - 0.5) * 0.9
        p.x, p.z = lx + ox, lz + 0.8 + oz * 0.3
        p.y = 0.0
        p.fix = True
        p.last_inp = time.monotonic()
        self.events.append(["lift", p.id, p.lv, 1])
        if p.lv >= 1 and p.lv not in self._lift_radio:
            self._lift_radio.add(p.lv)
            self.events.append(["radio", "lift" + str(p.lv)])

    def _holds(self, dt):
        revived = set()
        for t in self.tasks:
            t["holders"] = 0
        down = [q for q in self.players.values() if q.state == "down"]
        for p in self.players.values():
            if p.state != "alive" or not p.hold or not p.focus:
                continue
            kind, ident = p.focus
            if kind == 1:
                tgt = self.players.get(ident)
                if tgt and tgt.state == "down":
                    tgt.revive += dt / C.REVIVE_SECONDS
                    revived.add(tgt.id)
                    if tgt.revive >= 1.0:
                        tgt.state = "alive"
                        tgt.hp = C.REVIVE_HP
                        tgt.revive = 0.0
                        p.revives += 1
                        self.events.append(["revive", tgt.id])
                        self._bark(p, "revive")
                        self._bark(tgt, "thanks")
            elif kind == 2:
                t = self.tasks[ident]
                if not t["done"] and self._task_ready(t):
                    t["holders"] += 1
        for d in down:
            if d.id not in revived:
                d.revive = max(0.0, d.revive - dt * 0.5)
        for t in self.tasks:
            if t["done"] or t["holders"] == 0:
                continue
            if not t["started"]:
                t["started"] = True
                t["wave_t"] = 0.0
                self.events.append(["radio", "start_" + t["key"]])
                self._spawn_wave(t["lv"], 2 + len(self.players) // 2, alert=(t["x"], t["z"]))
            t["wave_t"] += dt
            if t["wave_t"] > C.WAVE_INTERVAL:
                t["wave_t"] = 0.0
                self._spawn_wave(t["lv"], 2 + len(self.players) // 2, alert=(t["x"], t["z"]))
            h = t["holders"]
            t["prog"] = min(1.0, t["prog"] + dt / t["secs"] * min(2.4, 1.0 + 0.45 * (h - 1)))
            if t["prog"] >= 1.0:
                self._task_done(t)

    def _task_done(self, t):
        t["done"] = True
        self.events.append(["tdone", t["key"]])
        if t["key"] == "console":
            self.f2 = True
            self.events.append(["radio", "console"])
        elif t["key"] == "download":
            self.f3 = True
            self.events.append(["radio", "download"])
            self._add_item("wipekey", t["x"] - 3.0, t["z"], t["lv"])
        elif t["key"] == "relay":
            self.f4 = True
            self.events.append(["radio", "relay"])
        elif t["key"] == "terminal":
            self.tp = 1.0

    def _pickups(self):
        for p in self.players.values():
            if p.state != "alive" or p.trav > 0:
                continue
            for it in list(self.items.values()):
                if it["type"] == "ammo" and not it.get("y") and it["lv"] == p.lv and p.res < C.MAX_RESERVE \
                        and math.hypot(p.x - it["x"], p.z - it["z"]) < 1.7:
                    p.res = min(C.MAX_RESERVE, p.res + C.AMMO_PICKUP)
                    del self.items[it["id"]]
                    self.events.append(["irem", it["id"]])
                    self.events.append(["pick", p.id, ICODE["ammo"]])

    def _scares(self):
        for s in self.scares:
            if s["done"]:
                continue
            x0, z0, x1, z1 = s["rect"]
            for p in self.players.values():
                if p.state != "alive" or p.lv != s["lv"] or p.trav > 0:
                    continue
                cx, cz = GameMap.cell(p.x, p.z)
                if x0 <= cx <= x1 and z0 <= cz <= z1:
                    s["done"] = True
                    self._fire_scare(s, p)
                    break

    def _fire_scare(self, s, p):
        lv, kind = s["lv"], s["kind"]
        zx, zz = GameMap.center((s["rect"][0] + s["rect"][2]) // 2, (s["rect"][1] + s["rect"][3]) // 2)
        scare_kind = kind
        if kind == "lights":
            vx, vz = self._vent(lv, near=(zx, zz))
            rk = 3 if lv >= 1 else 1
            self._add_robot(rk, lv, vx, vz, goal=(zx, zz))
        elif kind == "bang":
            self._noise(lv, zx, zz, 28)
        elif kind == "ambush":
            vx, vz = self._vent(lv, near=(p.x, p.z))
            r = self._add_robot(1, lv, vx, vz)
            r.state = S_CHASE
            r.target = p.id
            r.lx, r.lz, r.lt = p.x, p.z, self.t
        elif kind == "proto":
            vx, vz = self._vent(lv, far_from=[(p.x, p.z)], min_d=14.0)
            self._add_robot(3, lv, vx, vz, goal=(zx, zz))
        self.events.append(["scare", scare_kind, lv, r2(zx), r2(zz)])
        self._bark(p, "scare", force=True)

    def _hunters(self, dt):
        if not self.went:
            return
        self.hunt_t -= dt
        if self.hunt_t > 0:
            return
        self.hunt_t = self.diff["hunt"] * self.rng.uniform(0.8, 1.25)
        lvls = sorted({p.lv for p in self.alive() if p.trav <= 0})
        if not lvls:
            return
        lv = self.rng.choice(lvls)
        if sum(1 for r in self.robots if r.lv == lv) >= C.MAX_ROBOTS_PER_LEVEL:
            return
        pc = self._players_center(lv)
        ps = [(p.x, p.z) for p in self.alive() if p.lv == lv]
        vx, vz = self._vent(lv, far_from=ps, min_d=18.0)
        roll = self.rng.random()
        kind = 3 if (lv >= 1 and roll < 0.15 and self.diff["proto"]) else (1 if roll < 0.5 else 0)
        self._add_robot(kind, lv, vx, vz, goal=pc)
        self.events.append(["hunt", lv])

    # ------------------------------------------------------------------ konuşmalar
    def _banter(self, dt):
        self.banter_t -= dt
        if self.banter_t > 0:
            return
        self.banter_t = self.rng.uniform(55, 100)
        al = self.alive()
        if not al:
            return
        for r in self.robots:
            if r.state in (S_CHASE, S_WIND):
                self.banter_t = 12.0
                return
        n = len(al)
        typ = "solo" if n < 2 else ("trio" if n >= 3 and self.rng.random() < 0.3 else "duo")
        idx = self.rng.randrange(C.NUM_CONV[typ])
        if self.last_conv.get(typ) == idx and C.NUM_CONV[typ] > 1:
            idx = (idx + 1) % C.NUM_CONV[typ]
        self.last_conv[typ] = idx
        need = {"solo": 1, "duo": 2, "trio": 3}[typ]
        who = [q.id for q in self.rng.sample(al, need)]
        self.events.append(["conv", typ, idx, who])

    def _check_end(self):
        if self.tp >= 1.0:
            self.status = "win"
            self.events.append(["radio", "win"])
            self.events.append(["win"])
        elif self.players and not self.alive():
            self.status = "lose"
            self.events.append(["radio", "lose"])
            self.events.append(["lose"])

    # ------------------------------------------------------------------ robot yapay zekası
    def _robots(self, dt):
        active = {p.lv for p in self.alive() if p.trav <= 0}
        alive_by_lv = {}
        for p in self.alive():
            if p.trav <= 0:
                alive_by_lv.setdefault(p.lv, []).append(p)
        for r in list(self.robots):
            if r.lv in active:
                self._robot_step(r, dt, alive_by_lv[r.lv])
        rs = [r for r in self.robots if r.lv in active and r.state not in (S_DORMANT,)]
        for i in range(len(rs)):
            a = rs[i]
            for j in range(i + 1, len(rs)):
                b = rs[j]
                if a.lv != b.lv:
                    continue
                dx, dz = b.x - a.x, b.z - a.z
                d = math.hypot(dx, dz)
                lim = KINDS[a.kind]["r"] + KINDS[b.kind]["r"]
                if 0.001 < d < lim:
                    push = (lim - d) * 0.5
                    ux, uz = dx / d, dz / d
                    gm = self.maps[a.lv]
                    a.x, a.z = gm.slide(a.x, a.z, -ux * push, -uz * push, KINDS[a.kind]["r"])
                    b.x, b.z = gm.slide(b.x, b.z, ux * push, uz * push, KINDS[b.kind]["r"])

    def _robot_step(self, r, dt, alive):
        k = KINDS[r.kind]
        sp = self.diff["speed"]
        gm = self.maps[r.lv]
        r.cd = max(0.0, r.cd - dt)

        if r.state == S_DORMANT:
            r.sense -= dt
            if r.sense <= 0:
                r.sense = 0.25
                for p in alive:
                    if math.hypot(p.x - r.x, p.z - r.z) < 4.6 and gm.los(r.x, r.z, p.x, p.z):
                        r.state = S_WAKE
                        r.timer = 1.3
                        r.target = p.id
                        r.ry = math.atan2(p.x - r.x, p.z - r.z)
                        self.events.append(["corpse", r.id])
                        self.events.append(["scare", "corpse", r.lv, r2(r.x), r2(r.z)])
                        self._bark(p, "scare", force=True)
                        break
            return
        if r.state == S_WAKE:
            r.timer -= dt
            if r.timer <= 0:
                r.state = S_CHASE
                r.lt = self.t
                tgt = self.players.get(r.target)
                if tgt:
                    r.lx, r.lz = tgt.x, tgt.z
            return
        if r.stun > 0:
            r.stun -= dt
            if r.stun <= 0:
                r.state = S_CHASE if r.target is not None else S_PATROL
            return

        # --- algılama
        r.sense -= dt
        if r.sense <= 0:
            r.sense = 0.2 + self.rng.random() * 0.1
            r.seen = None
            best = 1e9
            heard = None
            for p in alive:
                d = math.hypot(p.x - r.x, p.z - r.z)
                rng_ = k["sight"] * (1.8 if p.fl else 1.0) * (1.3 if p.sprint else 1.0)
                noise = 0.0
                if p.moving:
                    noise = (14.0 if p.sprint else 6.0) + (5.0 if p.water else 0.0)
                    noise *= k["hear"] / 7.0
                if d <= rng_ and d < best and gm.los(r.x, r.z, p.x, p.z):
                    r.seen, best = p.id, d
                elif noise and d <= noise:
                    heard = p
            if r.seen is not None:
                p = self.players[r.seen]
                r.lx, r.lz, r.lt = p.x, p.z, self.t
                if r.state in (S_PATROL, S_INVEST):
                    r.state = S_CHASE
                    r.target = r.seen
                    r.path = []
                    self.events.append(["alert", r.id])
                    if self.rng.random() < 0.4:
                        self._bark(p, "spotted")
                elif r.state == S_CHASE:
                    r.target = r.seen
            elif heard is not None and r.state in (S_PATROL, S_INVEST):
                r.state = S_INVEST
                r.goal = (heard.x, heard.z)
                r.wait = 0.0
                r.path = []

        # --- saldırı (atılma)
        if r.state == S_WIND:
            r.wind -= dt
            tgt = self.players.get(r.target)
            step = k["chase"] * sp * 2.4 * dt
            nx, nz = gm.slide(r.x, r.z, r.dir[0] * step, r.dir[1] * step, k["r"])
            r.x, r.z = nx, nz
            if tgt and tgt.state == "alive" and tgt.lv == r.lv and not r.hit:
                if math.hypot(tgt.x - r.x, tgt.z - r.z) <= k["reach"] + 0.45:
                    r.hit = True
                    if tgt.y < 0.6:
                        self._damage_player(tgt, k["dmg"], r)
                    else:
                        self.events.append(["dodge", tgt.id])
            if r.wind <= 0:
                r.cd = k["cd"]
                r.state = S_CHASE
            return

        if r.state == S_CHASE:
            tgt = self.players.get(r.target)
            if tgt is None or tgt.state != "alive" or tgt.lv != r.lv:
                r.state, r.target, r.path = S_PATROL, None, []
                return
            if r.seen != r.target and self.t - r.lt > k["lose"]:
                r.state, r.goal, r.wait, r.path, r.target = S_INVEST, (r.lx, r.lz), 0.0, [], None
                return
            tx, tz = (tgt.x, tgt.z) if r.seen == r.target else (r.lx, r.lz)
            d = math.hypot(tgt.x - r.x, tgt.z - r.z)
            rng_atk = k["lunge"] if k["lunge"] else k["reach"]
            if d <= rng_atk and r.cd <= 0 and gm.los(r.x, r.z, tgt.x, tgt.z):
                r.state = S_WIND
                r.wind = k["wind"] + (0.15 if k["lunge"] else 0)
                r.hit = False
                r.ry = math.atan2(tgt.x - r.x, tgt.z - r.z)
                r.dir = (math.sin(r.ry), math.cos(r.ry))
                self.events.append(["ratk", r.id])
                return
            if d > k["reach"] * 0.8:
                self._goto(r, tx, tz, k["chase"] * sp, dt)
            else:
                r.ry = math.atan2(tgt.x - r.x, tgt.z - r.z)
            return

        if r.state == S_INVEST:
            if r.goal is None:
                r.state = S_PATROL
                return
            if self._goto(r, r.goal[0], r.goal[1], k["patrol"] * 1.8 * sp, dt):
                r.wait += dt
                if r.wait > 2.0:
                    r.state, r.goal, r.path = S_PATROL, None, []
            return

        # devriye
        if r.goal is None:
            r.wait -= dt
            if r.wait <= 0:
                self._pick_patrol_goal(r, gm)
            return
        if self._goto(r, r.goal[0], r.goal[1], k["patrol"] * sp, dt):
            r.goal = None
            r.wait = self.rng.uniform(1.0, 3.5)

    def _pick_patrol_goal(self, r, gm):
        for _ in range(12):
            cx, cz = self.rng.choice(gm.floor_cells)
            x, z = gm.center(cx, cz)
            d = math.hypot(x - r.x, z - r.z)
            if 8.0 < d < 45.0:
                r.goal = (x, z)
                r.path = []
                return
        r.wait = 1.0

    def _goto(self, r, tx, tz, speed, dt):
        """Hedefe doğru yürü (kapıları açarak). Hedefe vardıysa True."""
        k = KINDS[r.kind]
        gm = self.maps[r.lv]
        d = math.hypot(tx - r.x, tz - r.z)
        if d < 0.9:
            return True
        r.repath -= dt
        if not r.path or r.repath <= 0:
            r.repath = 0.5
            if d < 14 and gm.walkable_line(r.x, r.z, tx, tz, k["r"]):
                r.path = [(tx, tz)]
            else:
                r.path = gm.find_path(r.x, r.z, tx, tz)
                if not r.path:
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
            # önündeki kapalı kapıyı aç
            ax, az = r.x + dx / dd * (k["r"] + 1.2), r.z + dz / dd * (k["r"] + 1.2)
            door = gm.door_at.get(gm.cell(ax, az))
            if door is not None and not door["open"] and door["kind"] == "d" and not door["locked"]:
                door["open"] = True
                gm.set_door(door, True)
                self.events.append(["dopen", door["id"], 1, 0])
            nx, nz = gm.slide(r.x, r.z, dx / dd * step, dz / dd * step, k["r"])
            if abs(nx - r.x) + abs(nz - r.z) < 1e-4:
                r.repath = 0.0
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
        if p.trav > 0:
            f |= 16
        if p.reload_t > 0:
            f |= 32
        if p.moving:
            f |= 64
        return f

    def objective(self):
        """(hedef numarası, sayı/yüzde)

        0 jeneratör, 1 kat 1'e çık, 2 kırmızı kart, 3 kilitlenmeyi kaldır, 4 kat 2'ye çık, 5 indirme, 6 kat 3'e çık,
        7 röleyi çalıştır, 8 kat 4'e çık, 9 silme anahtarını terminale götür, 10 terminali savun."""
        gen = self.tasks[0]
        term = next(t for t in self.tasks if t["key"] == "terminal")
        dl = next(t for t in self.tasks if t["key"] == "download")
        rl = next(t for t in self.tasks if t["key"] == "relay")
        if not self.power:
            return 0, gen["count"]
        if self.max_lv < 1:
            return 1, 0
        if not self.sec_open:
            return 2, 0
        if not self.f2:
            return 3, 0
        if self.max_lv < 2:
            return 4, 0
        if not dl["done"]:
            return 5, 0
        if self.max_lv < 3:
            return 6, 0
        if not rl["done"]:
            return 7, 0
        if self.max_lv < 4:
            return 8, 0
        if term["count"] == 0:
            return 9, 0
        return 10, int(term["prog"] * 100)

    def full_state(self):
        return {
            "d": [[1 if d["open"] else 0, 1 if d["locked"] else 0] for d in self.doors],
            "c": [[1 if c["open"] else 0, ICODE.get(c["loot"], 0) if c["loot"] != "ROBOT" else 0] for c in self.conts],
            "it": [[i["id"], ICODE[i["type"]], r2(i["x"]), r2(i["z"]), i["lv"], r2(i.get("y", 0))] for i in self.items.values()],
        }

    def client_info(self):
        lvls = []
        for lv in self.levels:
            i = lv["idx"]
            lvls.append({
                "rows": lv["rows"],
                "rooms": [{"k": f"l{i}.{k}", "r": list(r)} for k, r in lv["rooms"].items()],
                "doors": [{"id": d["id"], "cx": d["cx"], "cz": d["cz"], "kind": d["kind"]} for d in self.doors if d["lv"] == i],
                "conts": [{"id": c["id"], "cx": c["cx"], "cz": c["cz"], "kind": c["kind"]} for c in self.conts if c["lv"] == i],
                "tasks": [{"id": t["id"], "x": r2(t["x"]), "z": r2(t["z"]), "key": t["key"], "type": t["type"], "n": t["n"]}
                          for t in self.tasks if t["lv"] == i],
                "notes": [{"id": n["id"], "x": r2(n["x"]), "z": r2(n["z"])} for n in self.notes if n["lv"] == i],
                "bodies": [list(b) for b in lv["bodies"]],
                "vents": [list(v) for v in lv["vents"]],
                "puddles": [list(c) for c in lv["puddle_cells"]],
            })
        return {"cs": CS, "wh": 3.6, "lift": list(LIFT), "levels": lvls}

    def snapshot_base(self, events):
        ob, obn = self.objective()
        snap = {
            "t": "s",
            "n": self.tick,
            "p": [[p.id, r2(p.x), r2(p.z), r2(p.ry), r2(p.pitch), self.flags(p), int(p.hp), r2(p.revive),
                   r2(p.y), p.lv, p.hand_code()] for p in self.players.values()],
            "r": [[r.id, r.kind, r2(r.x), r2(r.z), r2(r.ry), r.state, r.hp, r.lv] for r in self.robots],
            "o": {
                "pw": 1 if self.power else 0, "f2": 1 if self.f2 else 0, "f3": 1 if self.f3 else 0, "f4": 1 if self.f4 else 0, "ob": ob, "obn": obn,
                "tk": [[round(t["prog"], 3), t["count"], 1 if t["done"] else 0] for t in self.tasks],
                "tp": round(self.tasks[-1]["prog"], 3),
            },
            "ev": events,
        }
        self.fs_t -= 1
        if self.fs_t <= 0 or self.fs_force:
            self.fs_t = 45
            self.fs_force = False
            snap["fs"] = self.full_state()
        return snap

    def me_block(self, p):
        f = p.focus
        fo = 0
        if f:
            kind, ident = f
            if kind == 1:
                q = self.players.get(ident)
                fo = [1, ident, r2(q.revive if q else 0)]
            elif kind == 2:
                t = self.tasks[ident]
                ready = self._task_ready(t) if t["type"] != "insert" else self._has_item(p, t["need"])
                fo = [2, ident, round(t["prog"], 3), 1 if ready else 0]
            elif kind == 3:
                fo = [3, 0]
            elif kind == 4:
                d = self.doors[ident]
                lk = 0
                if d["locked"]:
                    lk = ICODE.get(d["need"], 0) or 99
                fo = [4, ident, 1 if d["open"] else 0, lk]
            elif kind == 5:
                fo = [5, ident]
            elif kind == 8:
                c = self.conts[ident]
                fo = [8, ident, ICODE.get(c["loot"], 0) if c["loot"] else 0]
            elif kind == 9:
                fo = [9, 0]
            elif kind == 6:
                it = self.items.get(ident)
                fo = [6, ident, ICODE[it["type"]]] if it else 0
            elif kind == 7:
                fo = [7, ident]
        me = {
            "hp": int(p.hp), "am": p.ammo, "rs": p.res,
            "st": 0 if p.state == "alive" else (1 if p.state == "down" else 2),
            "dt": round(max(0.0, p.down_t), 1), "rv": round(p.revive, 2),
            "rl": 1 if p.reload_t > 0 else 0,
            "inv": [ICODE.get(v, 0) for v in p.inv], "sel": p.sel, "bat": int(p.bat), "hl": 1 if p.has_light else 0,
            "lv": p.lv, "fo": fo, "tv": round(max(0.0, p.trav), 1), "tt": p.trav_to,
        }
        if p.fix:
            me["fx"] = [r2(p.x), r2(p.z)]
            p.fix = False
        return me
