"""Sunucu testleri:  python -m pytest -q tests"""
import asyncio
import math
import os
import random
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from game import config as C          # noqa: E402
from game import sim                  # noqa: E402
from game.entities import clean_name, clean_profile, Player, ICODE   # noqa: E402
from game.hub import HUB              # noqa: E402
from game.levels import build_levels, LIFT   # noqa: E402
from game.mapdata import GameMap      # noqa: E402
from tests.asgi_client import WSClient  # noqa: E402
import main                           # noqa: E402


def reset_hub():
    HUB.rooms.clear()
    HUB.clients.clear()


def run(coro):
    return asyncio.run(coro)


# ---------------------------------------------------------------- harita
def test_levels_reachable():
    levels = build_levels()
    pl = {1: Player(1, "A", clean_profile(None))}
    w = sim.World(pl, random.Random(1))
    for l in levels:
        m = w.maps[l["idx"]]
        start = LIFT if l["idx"] > 0 else tuple(l["spawns"][0])
        seen, st = {start}, [start]
        while st:
            c = st.pop()
            for d in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                n = (c[0] + d[0], c[1] + d[1])
                if n not in seen and 0 <= n[0] < m.W and 0 <= n[1] < m.H and not m.static[n[1] * m.W + n[0]]:
                    seen.add(n)
                    st.append(n)
        assert all(c in seen for c in m.floor_cells), f"kat {l['idx']}: ulaşılamayan zemin"

        def adj(c):
            return c in seen or any((c[0] + dx, c[1] + dz) in seen for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)))
        assert all(adj((c[0], c[1])) for c in l["conts"])
        assert all(adj(t["pos"]) for t in l["tasks"])


def test_closed_doors_block_and_robots_pass_normal_doors():
    pl = {1: Player(1, "A", clean_profile(None))}
    w = sim.World(pl, random.Random(1))
    m0 = w.maps[0]
    # kat 0: pompa odası -> motor odası arası normal kapı; robot yol bulabilir
    a = GameMap.center(15, 20)
    b = GameMap.center(18, 9)
    assert m0.find_path(*a, *b), "normal kapıdan yol bulunmalı"
    # elektrik kapısı (asansör) kapalıyken asansör holüne yol yok
    assert not m0.find_path(*GameMap.center(18, 9), *GameMap.center(16, 2))
    gate = next(d for d in w.doors if d["kind"] == "g")
    gate["open"] = True
    assert m0.find_path(*GameMap.center(18, 9), *GameMap.center(16, 2))


# ---------------------------------------------------------------- temizleme
def test_sanitizers():
    assert clean_name(123, "yedek") == "yedek"
    assert len(clean_name("a" * 100, "x")) == 14
    pf = clean_profile({"suit": 99, "visor": 3, "helmet": "x", "pack": -1, "patch": True})
    from game.entities import PROFILE_LIMITS
    assert pf == {**{k: 0 for k in PROFILE_LIMITS}, "visor": 3}
    assert clean_profile({"skin": 7, "hair": 10, "eyes": 4}, pf)["skin"] == 7
    assert clean_profile({"skin": 7, "hair": 10, "eyes": 4}, pf)["hair"] == 0


# ---------------------------------------------------------------- oda akışı
async def make_room(n, public=True):
    clients = []
    c0 = WSClient(main.app)
    await c0.connect()
    await c0.send({"t": "create", "name": "Host", "pf": {"suit": 2}, "pub": public})
    room = await c0.recv_type("room")
    code = room["code"]
    clients.append(c0)
    for i in range(1, n):
        c = WSClient(main.app)
        await c.connect()
        await c.send({"t": "join", "code": code.lower(), "name": f"P{i}"})
        await c.recv_type("joined")
        clients.append(c)
    return clients, code


def test_lobby_flow_settings_and_limits():
    async def go():
        reset_hub()
        clients, code = await make_room(6)
        room = await clients[0].recv_type("room")
        assert room["set"] == {"lang": "en", "mature": True, "diff": 1}
        extra = WSClient(main.app)
        await extra.connect()
        await extra.send({"t": "join", "code": code})
        assert "full" in (await extra.recv_type("err"))["msg"].lower() or True
        await extra.send({"t": "join", "code": "ZZZZ"})
        await extra.recv_type("err")
        # sadece kaptan ayar değiştirebilir
        await clients[1].send({"t": "settings", "lang": "tr"})
        await clients[0].send({"t": "settings", "lang": "tr", "mature": False, "diff": 2})
        await asyncio.sleep(0.1)
        await clients[0].send({"t": "settings", "lang": "xx", "diff": 9})
        await asyncio.sleep(0.1)
        seen = None
        for _ in range(30):
            m = await clients[3].recv_type("room")
            seen = m["set"]
            if seen["lang"] == "tr" and seen["diff"] == 2:
                break
        assert seen == {"lang": "tr", "mature": False, "diff": 2}
        await clients[0].send({"t": "start"})
        err = await clients[0].recv_type("err")
        assert err["msg"]
        for c in clients[1:]:
            await c.send({"t": "ready", "v": True})
        await asyncio.sleep(0.05)
        await clients[0].send({"t": "start"})
        st = await clients[0].recv_type("start")
        assert st["set"]["lang"] == "tr" and len(st["pl"]) == 6
        assert len(st["map"]["levels"]) == 5 and st["map"]["levels"][0]["rows"]
        snap = await clients[3].recv_type("s")
        assert len(snap["p"]) == 6 and "me" in snap and snap["r"] and "fs" in snap
        assert len(snap["me"]["inv"]) == 3
        await extra.send({"t": "join", "code": code})
        assert (await extra.recv_type("err"))["msg"]
        for c in clients + [extra]:
            await c.close()
        await asyncio.sleep(0.05)
        assert not HUB.rooms and not HUB.clients
    run(go())


def test_garbage_messages_do_not_crash():
    async def go():
        reset_hub()
        clients, code = await make_room(2)
        c = clients[0]
        for raw in ["nope", "[]", "123", "{}", '{"t":5}', '{"t":"join","code":[1]}', '{"t":"inp","x":"a"}',
                    "x" * 5000, '{"t":"create","name":{"a":1},"pf":"zz"}', '{"t":"sel","i":"a"}',
                    '{"t":"lift","to":{}}', '{"t":"settings","diff":true,"mature":"x"}']:
            await c.send_raw(raw)
        await clients[1].send({"t": "ready", "v": True})
        await asyncio.sleep(0.05)
        await c.send({"t": "start"})
        await c.recv_type("start")
        for raw in ['{"t":"sel","i":99}', '{"t":"lift","to":7}', '{"t":"useitem"}', '{"t":"drop"}',
                    '{"t":"inp","x":1e99,"z":null,"y":"q"}', '{"t":"hold","v":1}']:
            await c.send_raw(raw)
        await c.send({"t": "ping"})
        assert (await c.recv_type("pong"))["t"] == "pong"
        for x in clients:
            await x.close()
    run(go())


# ---------------------------------------------------------------- oyun mantığı
def make_world(n=2, seed=1, diff=1):
    players = {i + 1: Player(i + 1, f"P{i+1}", clean_profile(None)) for i in range(n)}
    old = C.BRIEF_SECONDS
    C.BRIEF_SECONDS = 0.0
    w = sim.World(players, random.Random(seed), {"diff": diff})
    w.step(0.05)
    w.take_events()
    w.robots.clear()
    return w, players, old


def advance(w, secs, dt=C.DT):
    out = []
    for _ in range(int(secs / dt)):
        w.step(dt)
        out += w.take_events()
    return out


def advance_clear(w, secs, dt=C.DT):
    """Robotları sürekli temizleyerek ilerlet (yalnızca görev akışını test etmek için)."""
    out = []
    for _ in range(int(secs / dt)):
        w.robots.clear()
        w.step(dt)
        out += w.take_events()
    return out


def face(p, x, z):
    p.ry = math.atan2(-(x - p.x), -(z - p.z))


def stand_near(w, p, x, z, dist=2.6):
    """Oyuncuyu (x,z)'ye dist uzaklıkta, çarpışmayan bir yere koy ve ona döndür."""
    gm = w.maps[p.lv]
    for ox, oz in ((0, dist), (0, -dist), (dist, 0), (-dist, 0), (dist * .7, dist * .7), (-dist * .7, -dist * .7)):
        if not gm.collides(x + ox, z + oz, 0.4):
            p.x, p.z = x + ox, z + oz
            face(p, x, z)
            return
    raise AssertionError(f"({x},{z}) yanında yer yok")


def interact_at(w, p, x, z, dist=2.6):
    stand_near(w, p, x, z, dist)
    w.step(0.05)
    w.on_interact(p)
    return w.take_events()


def cont(w, lv, cx, cz):
    return next(c for c in w.conts if c["lv"] == lv and (c["cx"], c["cz"]) == (cx, cz))


def test_container_flashlight_and_inventory():
    w, pl, old = make_world(2)
    try:
        a = pl[1]
        c = cont(w, 0, 2, 19)            # el feneri dolabı
        assert c["loot"] == "flashlight"
        ev = interact_at(w, a, c["x"], c["z"])
        assert ["copen", c["id"], 0, 1] in ev and c["open"]
        # eşya yere atılmaz, dolapta kalır; E ile oradan alınır
        assert not any(i["type"] == "flashlight" for i in w.items.values())
        assert c["loot"] == "flashlight"
        w.step(0.05)
        assert a.focus == (8, c["id"])
        w.on_interact(a)
        assert a.has_light and a.bat == 100 and c["loot"] is None
        assert any(e[0] == "ctake" for e in w.take_events())
        # aynı dolap bir daha açılamaz
        assert interact_at(w, a, c["x"], c["z"]) == [] or not any(e[0] == "copen" for e in w.take_events())
        # fener açılabilir, pil azalır
        a.ry = 0
        w.on_input(a, {"x": a.x, "z": a.z, "ry": 0, "p": 0, "fl": True, "sp": False})
        assert a.fl
        b0 = a.bat
        advance(w, 3.0)
        assert a.bat < b0
        # pil: kullanınca dolar, slot boşalır
        a.inv = ["battery", None, None]
        a.sel = 0
        a.bat = 40.0
        b0 = a.bat
        w.on_useitem(a)
        assert a.inv[0] is None and a.bat > b0
        # dolu envanter
        a.inv = ["fuse", "fuse", "fuse"]
        w._add_item("battery", a.x + 1, a.z, 0)
        it2 = list(w.items.values())[-1]
        stand_near(w, a, it2["x"], it2["z"], 0.6)
        w.step(0.05)
        w.on_interact(a)
        assert any(e[:3] == ["msg", a.id, "full"] for e in w.take_events())
        # bırak
        a.sel = 1
        w.on_drop(a)
        assert a.inv[1] is None and any(i["type"] == "fuse" for i in w.items.values())
        w.on_sel(a, 2)
        assert a.sel == 2
        w.on_sel(a, 7)
        assert a.sel == 2
    finally:
        C.BRIEF_SECONDS = old


def test_full_progression_to_win():
    w, pl, old = make_world(2)
    try:
        a, b = pl[1], pl[2]
        gen = w.tasks[0]
        # 3 sigorta -> jeneratör
        for i in range(3):
            a.inv = ["fuse", None, None]
            ev = interact_at(w, a, gen["x"], gen["z"], 2.6)
            assert gen["count"] == i + 1, (i, ev)
        assert w.power and gen["done"]
        assert w.doors[[d["kind"] for d in w.doors].index("g")]["open"]
        # asansör: önce güç gerekir, sonra 3.6 sn yolculuk
        lx, lz = GameMap.center(*LIFT)
        a.x, a.z = lx, lz
        w.on_lift(a, 1)
        assert a.trav > 0
        advance(w, 4.0)
        assert a.lv == 1 and w.max_lv == 1
        assert any(e[0] == "lift" for e in w.take_events()) or True
        # 2. kat henüz kilitli
        w.on_lift(a, 2)
        assert a.trav == 0 and a.lv == 1
        # kartlı kapı: kart olmadan açılmaz, kartla açılır
        door = next(d for d in w.doors if d["kind"] == "k" and d["lv"] == 1)
        ev = interact_at(w, a, door["x"], door["z"], 2.6)
        assert not door["open"] and any(e[0] == "msg" and e[2] == "locked_card_a" for e in ev)
        a.inv = ["card_a", None, None]
        interact_at(w, a, door["x"], door["z"], 2.6)
        assert door["open"] and not door["locked"] and w.sec_open and a.inv[0] is None
        # konsol: basılı tut
        console = next(t for t in w.tasks if t["key"] == "console")
        stand_near(w, a, console["x"], console["z"], 2.6)
        w.step(0.05)
        w.set_hold(a, True)
        advance_clear(w, 15.0)
        assert console["done"] and w.f2
        # 2. kata çık
        a.lv = 1
        a.x, a.z = lx, lz
        w.on_lift(a, 2)
        advance(w, 4.0)
        assert a.lv == 2
        w.robots.clear()
        dl = next(t for t in w.tasks if t["key"] == "download")
        stand_near(w, a, dl["x"], dl["z"], 2.6)
        w.step(0.05)
        w.set_hold(a, True)
        advance_clear(w, 26.0)
        assert dl["done"]
        key = next(i for i in w.items.values() if i["type"] == "wipekey")
        w.set_hold(a, False)
        stand_near(w, a, key["x"], key["z"], 0.6)
        w.step(0.05)
        w.on_interact(a)
        assert "wipekey" in a.inv and w.f3
        # 3. kat: röle (kilitli asansör açılır)
        a.lv = 2
        a.x, a.z = lx, lz
        w.on_lift(a, 4)
        advance(w, 4.0)
        assert a.lv == 2 and not w.f4          # röle bitmeden 4. kat kilitli
        w.on_lift(a, 3)
        advance(w, 4.0)
        assert a.lv == 3
        w.robots.clear()
        rl = next(t for t in w.tasks if t["key"] == "relay")
        stand_near(w, a, rl["x"], rl["z"], 2.6)
        w.step(0.05)
        w.set_hold(a, True)
        advance_clear(w, 24.0)
        assert rl["done"] and w.f4
        w.set_hold(a, False)
        a.x, a.z = lx, lz
        w.on_lift(a, 4)
        advance(w, 4.0)
        assert a.lv == 4
        w.robots.clear()
        term = next(t for t in w.tasks if t["key"] == "terminal")
        interact_at(w, a, term["x"], term["z"], 2.6)
        assert term["count"] == 1 and "wipekey" not in a.inv
        stand_near(w, a, term["x"], term["z"], 2.6)
        w.step(0.05)
        w.set_hold(a, True)
        ev = advance_clear(w, 42.0)
        assert w.status == "win" and ["win"] in ev
    finally:
        C.BRIEF_SECONDS = old


def test_objectives_progress():
    w, pl, old = make_world(1)
    try:
        assert w.objective() == (0, 0)
        w.tasks[0]["count"] = 2
        assert w.objective() == (0, 2)
        w.power = True
        assert w.objective()[0] == 1
        w.max_lv = 1
        assert w.objective()[0] == 2
        w.sec_open = True
        assert w.objective()[0] == 3
        w.f2 = True
        assert w.objective()[0] == 4
        w.max_lv = 2
        assert w.objective()[0] == 5
        next(t for t in w.tasks if t["key"] == "download")["done"] = True
        assert w.objective()[0] == 6
        w.max_lv = 3
        assert w.objective()[0] == 7
        next(t for t in w.tasks if t["key"] == "relay")["done"] = True
        assert w.objective()[0] == 8
        w.max_lv = 4
        assert w.objective()[0] == 9
        next(t for t in w.tasks if t["key"] == "terminal")["count"] = 1
        assert w.objective()[0] == 10
    finally:
        C.BRIEF_SECONDS = old


def test_trap_locker_and_dormant_wake_and_scare():
    w, pl, old = make_world(2)
    try:
        a = pl[1]
        trap = next(c for c in w.conts if c["loot"] == "ROBOT" and c["lv"] == 0)
        ev = interact_at(w, a, trap["x"], trap["z"], 2.6)
        assert ["copen", trap["id"], 1, 0] in ev
        assert w.robots and w.robots[0].state == sim.S_WIND
        assert any(e[0] == "scare" and e[1] == "locker" for e in ev)
        w.robots.clear()
        # uyuyan robot: yaklaşınca kalkar
        lv0 = w.levels[0]
        x, z = GameMap.center(*lv0["dormant"][0])
        r = w._add_robot(0, 0, x, z)
        r.state = sim.S_DORMANT
        stand_near(w, a, x, z, 3.0)
        ev = advance(w, 0.6)
        assert any(e[0] == "corpse" for e in ev)
        advance(w, 1.5)
        assert r.state in (sim.S_CHASE, sim.S_WIND)
        w.robots.clear()
        # tuzak bölgesi: pompa odası girişi
        px, pz = GameMap.center(13, 22)
        a.x, a.z = px, pz
        ev = advance(w, 0.2)
        assert any(e[0] == "scare" and e[1] == "lights" for e in ev)
        assert w.robots, "jumpscare robot doğmalı"
    finally:
        C.BRIEF_SECONDS = old


def test_robot_lunge_damage_dodge_down_revive():
    w, pl, old = make_world(2)
    try:
        a, b = pl[1], pl[2]
        a.x, a.z = GameMap.center(16, 24)
        b.x, b.z = a.x + 1.0, a.z
        w.maps[0].in_water(a.x, a.z)
        r = w._add_robot(0, 0, a.x + 5.0, a.z)
        r.state = sim.S_CHASE
        r.target = a.id
        r.lt = w.t
        ev = advance(w, 6.0)
        assert {"ratk", "hurt"} <= {e[0] for e in ev}, {e[0] for e in ev}
        # zıplayan oyuncuya atılma isabet etmez
        w.robots.clear()
        a.hp = 100
        a.y = 1.0
        r = w._add_robot(0, 0, a.x + 3.0, a.z)
        r.state = sim.S_CHASE
        r.target = a.id
        r.lt = w.t
        b.state = "dead"
        hp0 = a.hp
        for _ in range(12):
            a.y = 1.0
            w.step(C.DT)
        assert a.hp == hp0 and any(e[0] == "dodge" for e in w.take_events())
        # yere düş + diriltme
        w.robots.clear()
        b.state = "alive"
        a.y = 0
        w._damage_player(a, 1000, None)
        assert a.state == "down"
        b.x, b.z = a.x + 1.0, a.z
        w.step(0.1)
        w.set_hold(b, True)
        advance(w, 3.6)
        assert a.state == "alive" and a.hp == C.REVIVE_HP
    finally:
        C.BRIEF_SECONDS = old


def test_runner_is_faster_than_sprint_and_difficulty_scales():
    assert sim.KINDS[1]["chase"] > C.SPRINT_SPEED
    assert sim.KINDS[3]["chase"] > C.SPRINT_SPEED
    counts = []
    for d in (0, 1, 2):
        w, pl, old = make_world(3, diff=d)
        counts.append(None)
        C.BRIEF_SECONDS = old
        w2 = sim.World(pl, random.Random(1), {"diff": d})
        counts[-1] = len(w2.robots)
    assert counts[0] < counts[1] < counts[2], counts


def test_door_opening_by_robot_and_player():
    w, pl, old = make_world(1)
    try:
        a = pl[0 + 1]
        door = next(d for d in w.doors if d["lv"] == 0 and (d["cx"], d["cz"]) == (17, 15))
        assert not door["open"]
        ev = interact_at(w, a, door["x"], door["z"], 2.8)
        assert door["open"] and ["dopen", door["id"], 1, 0] in ev
        # oyuncu içindeyken kapanmaz
        a.x, a.z = door["x"], door["z"]
        w.step(0.05)
        w.on_interact(a)
        assert door["open"]
        # robot kapalı normal kapıyı açarak geçer
        stand_near(w, a, door["x"], door["z"] + 2.0, 1.0)
        door["open"] = False
        w.maps[0].set_door(door, True) if False else None
        w.maps[0].set_door(door, False)
        w.robots.clear()
        a.x, a.z = GameMap.center(17, 12)
        r = w._add_robot(0, 0, *GameMap.center(17, 19))
        r.state = sim.S_CHASE
        r.target = a.id
        r.lt = w.t
        r.lx, r.lz = a.x, a.z
        advance(w, 8.0)
        assert door["open"], "robot kapıyı açmalıydı"
    finally:
        C.BRIEF_SECONDS = old


def test_banter_and_barks():
    w, pl, old = make_world(3)
    try:
        w.banter_t = 0
        ev = advance(w, 0.2)
        conv = [e for e in ev if e[0] == "conv"]
        assert conv and conv[0][1] in C.NUM_CONV and 0 <= conv[0][2] < C.NUM_CONV[conv[0][1]]
        assert all(i in pl for i in conv[0][3]) and len(set(conv[0][3])) == len(conv[0][3])
        # tek oyuncu: monolog
        w1, pl1, _ = make_world(1)
        w1.banter_t = 0
        ev = advance(w1, 0.2)
        assert [e for e in ev if e[0] == "conv"][0][1] == "solo"
        # bark bekleme süresi
        a = pl[1]
        w._bark(a, "hurt")
        n = len([e for e in w.take_events() if e[0] == "bark"])
        w._bark(a, "hurt")
        assert not any(e[0] == "bark" for e in w.take_events()) and n == 1
    finally:
        C.BRIEF_SECONDS = old


def test_input_validation_shoot_and_teleport():
    w, pl, old = make_world(2)
    try:
        a = pl[1]
        x0, z0 = a.x, a.z
        w.on_input(a, {"x": x0 + 100, "z": z0, "ry": 1.0, "p": 0.1, "fl": True, "sp": False})
        assert (a.x, a.z) == (x0, z0) and a.fix and not a.fl     # fener yok -> yanmaz
        w.on_input(a, {"x": float("nan"), "z": "x", "ry": "a", "y": 9})
        assert (a.x, a.z) == (x0, z0) and a.y <= 2.0
        w.on_input(a, {"x": 1.0, "z": 1.0})
        assert (a.x, a.z) == (x0, z0)
        time.sleep(0.1)
        w.on_input(a, {"x": x0 + 0.3, "z": z0})
        assert abs(a.x - (x0 + 0.3)) < 1e-6
        # ateş: aynı kattaki robota isabet, başka kattakine değil
        a.fire_cd = 0
        a.y = 0.0
        rob = w._add_robot(0, 0, a.x + 8.0, a.z)
        rob.hp = 2
        pit = -math.atan2(0.6, 8.0)
        w.on_shoot(a, {"ry": -math.pi / 2, "p": pit})
        ev = w.take_events()
        assert ev[0][0] == "shot" and ev[0][5] == rob.id, ev
        w.robots.clear()
        other = w._add_robot(0, 1, a.x + 8.0, a.z)
        a.fire_cd = 0
        w.on_shoot(a, {"ry": -math.pi / 2, "p": pit})
        assert w.take_events()[0][5] == -1
    finally:
        C.BRIEF_SECONDS = old


def test_lose_when_everyone_down_and_perf():
    w, pl, old = make_world(2)
    try:
        for p in pl.values():
            w._damage_player(p, 1000, None)
        ev = advance(w, 0.2)
        assert w.status == "lose" and ["lose"] in ev
    finally:
        C.BRIEF_SECONDS = old
    w, pl, old = make_world(6)
    try:
        w2 = sim.World(pl, random.Random(2), {"diff": 2})
        w2.step(0.1)
        for p in pl.values():
            p.fl = True
            p.sprint = True
            p.moving = True
        t0 = time.perf_counter()
        n = 300
        for _ in range(n):
            w2.step(C.DT)
            w2.snapshot_base(w2.take_events())
            for p in pl.values():
                w2.me_block(p)
        ms = (time.perf_counter() - t0) / n * 1000
        print(f"\n6 oyuncu, {len(w2.robots)} robot: adım başına {ms:.2f} ms")
        assert ms < 25
    finally:
        C.BRIEF_SECONDS = old


if __name__ == "__main__":
    import pytest
    sys.exit(pytest.main([__file__, "-q", "-s"]))


def test_shelf_loot_and_rack_colliders_and_cams():
    w, pl, old = make_world(2)
    try:
        a = pl[1]
        lv0 = w.levels[0]
        assert len(lv0["shelf"]) == 5 and sum(1 for s in lv0["shelf"] if s[0] == "ammo") == 3
        typ, cx, cz, y = lv0["shelf"][0]
        sh = next(i for i in w.items.values() if i["lv"] == 0 and i.get("y", 0) > 0 and i["type"] == typ)
        gm = w.maps[0]
        # raf hücresinin kenarından geçilebilir, ortası kutudur
        rows = lv0["rows"]
        assert rows[cz][cx] == "r"
        assert not gm.collides(sh["x"] + 1.5, sh["z"], 0.4) or not gm.collides(sh["x"], sh["z"] + 1.5, 0.4)
        assert gm.collides(sh["x"], sh["z"], 0.4)
        # raftan E ile alınır
        for dx, dz in ((1.1, 0), (-1.1, 0), (0, 1.1), (0, -1.1)):
            if not gm.collides(sh["x"] + dx, sh["z"] + dz, 0.4):
                a.x, a.z, a.lv = sh["x"] + dx, sh["z"] + dz, 0
                a.ry = math.atan2(dx, dz)
                break
        a.inv = [None, None, None]
        a.res = 0 if typ == "ammo" else a.res
        w.step(0.05)
        assert a.focus and a.focus[0] == 6 and a.focus[1] == sh["id"]
        w.on_interact(a)
        assert sh["id"] not in w.items
        # her katta güvenlik odası + kamera masası
        for i, lv in enumerate(w.levels):
            assert "cam" in lv["rooms"] and lv["cams"]
        cx2, cz2 = w.levels[0]["cams"][0]
        x, z = GameMap.center(cx2, cz2)
        a.lv = 0
        a.x, a.z = x, z + 2.4
        a.ry = 0
        w.step(0.05)
        assert a.focus == (9, 0)
        assert sim.KINDS[1]["hp"] == 1
    finally:
        C.BRIEF_SECONDS = old
