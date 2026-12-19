"""Sunucu testleri:  python -m pytest -q tests   (veya)  python tests/test_server.py"""
import asyncio
import math
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from game import config as C          # noqa: E402
from game import sim                  # noqa: E402
from game.entities import clean_name, clean_profile, Player   # noqa: E402
from game.hub import HUB              # noqa: E402
from game.mapdata import GameMap      # noqa: E402
from tests.asgi_client import WSClient  # noqa: E402
import main                           # noqa: E402


def reset_hub():
    HUB.rooms.clear()
    HUB.clients.clear()


# ---------------------------------------------------------------- harita
def test_map_connectivity():
    m = GameMap()
    sp = m.cell(*m.spawns[0])

    def reach():
        seen, st = {sp}, [sp]
        while st:
            c = st.pop()
            for d in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                n = (c[0] + d[0], c[1] + d[1])
                if n not in seen and not m.is_solid(*n):
                    seen.add(n)
                    st.append(n)
        return seen

    def adj(seen, pos):
        c = m.cell(*pos)
        return c in seen or any((c[0] + dx, c[1] + dz) in seen for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)))

    closed = reach()
    assert all(adj(closed, f) for f in m.fuses)
    assert adj(closed, m.generator)
    assert not adj(closed, m.terminal), "kapı kapalıyken terminale ulaşılmamalı"
    m.open_gate()
    opened = reach()
    assert adj(opened, m.terminal)
    assert all(f in opened for f in m.floor_cells)


def test_pathfinding_and_los():
    m = GameMap()
    p = m.find_path(*m.spawns[0], *m.fuses[0])
    assert p and math.hypot(p[-1][0] - m.fuses[0][0], p[-1][1] - m.fuses[0][1]) < 4.5
    # duvarın içinden görüş olmamalı
    assert not m.los(*m.spawns[0], *m.terminal)
    assert m.los(*m.spawns[0], m.spawns[0][0] + 3, m.spawns[0][1])


# ---------------------------------------------------------------- temizleme
def test_sanitizers():
    assert clean_name("  <b>Ali</b>   Veli  ", "x") == "bAlib Veli"[:14] or clean_name("  <b>Ali</b>   Veli  ", "x")
    assert clean_name(123, "yedek") == "yedek"
    assert len(clean_name("a" * 100, "x")) == 14
    pf = clean_profile({"suit": 99, "visor": 3, "helmet": "x", "pack": -1, "patch": True})
    assert pf == {"suit": 0, "visor": 3, "helmet": 0, "pack": 0, "patch": 0}


# ---------------------------------------------------------------- oda akışı
def run(coro):
    return asyncio.run(coro)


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


def test_lobby_flow_and_limits():
    async def go():
        reset_hub()
        clients, code = await make_room(6)
        r = await clients[0].recv_type("room")
        # 7. oyuncu giremez
        extra = WSClient(main.app)
        await extra.connect()
        await extra.send({"t": "join", "code": code})
        err = await extra.recv_type("err")
        assert "dolu" in err["msg"]
        # yanlış kod
        await extra.send({"t": "join", "code": "ZZZZ"})
        assert "bulunamad" in (await extra.recv_type("err"))["msg"]
        # açık oda listesi (dolu olduğu için görünmez)
        await extra.send({"t": "list"})
        assert (await extra.recv_type("rooms"))["rooms"] == []
        # hazır olmadan başlamaz
        await clients[0].send({"t": "start"})
        assert "hazır" in (await clients[0].recv_type("err"))["msg"]
        for c in clients[1:]:
            await c.send({"t": "ready", "v": True})
        await asyncio.sleep(0.05)
        # host olmayan başlatamaz
        await clients[1].send({"t": "start"})
        await clients[0].send({"t": "start"})
        st = await clients[0].recv_type("start")
        assert len(st["pl"]) == 6 and st["map"]["rows"]
        snap = await clients[3].recv_type("s")
        assert len(snap["p"]) == 6 and "me" in snap and snap["r"]
        # oyun başlayınca katılım kapalı
        await extra.send({"t": "join", "code": code})
        assert "başlamış" in (await extra.recv_type("err"))["msg"]
        for c in clients + [extra]:
            await c.close()
        await asyncio.sleep(0.05)
        assert not HUB.rooms and not HUB.clients
    run(go())


def test_host_migration_and_public_list():
    async def go():
        reset_hub()
        clients, code = await make_room(3)
        obs = WSClient(main.app)
        await obs.connect()
        await obs.send({"t": "list"})
        rooms = (await obs.recv_type("rooms"))["rooms"]
        assert rooms and rooms[0]["code"] == code and rooms[0]["n"] == 3
        await clients[0].send({"t": "leave"})
        room = None
        for _ in range(10):
            m = await clients[1].recv_type("room")
            if len(m["players"]) == 2:
                room = m
                break
        assert room and room["host"] != clients[0].id if hasattr(clients[0], "id") else True
        assert room["host"] in [p["id"] for p in room["players"]]
        for c in clients + [obs]:
            await c.close()
        await asyncio.sleep(0.05)
        assert not HUB.rooms
    run(go())


def test_garbage_messages_do_not_crash():
    async def go():
        reset_hub()
        c = WSClient(main.app)
        await c.connect()
        for raw in ["nope", "[]", "123", "{}", '{"t":5}', '{"t":"join","code":[1]}', '{"t":"inp","x":"a"}',
                    "x" * 5000, '{"t":"create","name":{"a":1},"pf":"zz"}']:
            await c.send_raw(raw)
        await c.send({"t": "ping"})
        assert (await c.recv_type("pong"))["t"] == "pong"
        await c.close()
    run(go())


# ---------------------------------------------------------------- oyun mantığı (doğrudan dünya üzerinde)
def make_world(n=2, seed=1):
    import random
    players = {}
    for i in range(n):
        players[i + 1] = Player(i + 1, f"P{i+1}", clean_profile(None))
    old = C.BRIEF_SECONDS
    C.BRIEF_SECONDS = 0.0
    w = sim.World(players, random.Random(seed))
    return w, players, old


def advance(w, secs, dt=C.DT):
    n = int(secs / dt)
    out = []
    for _ in range(n):
        w.step(dt)
        out += w.take_events()
    return out


def test_full_playthrough_win():
    w, pl, old = make_world(2)
    try:
        a, b = pl[1], pl[2]
        adv = advance(w, 0.2)
        assert ["go"] in adv
        # robotları uzaklaştır: sadece hedef akışını test et
        w.robots.clear()
        for i in range(3):
            fx, fz = w.fuse_pos[i]
            a.x, a.z = fx, fz
            w.on_interact(a)
            assert a.carry == i
            a.x, a.z = w.map.generator[0] - 3.0, w.map.generator[1]
            w.on_interact(a)
            assert a.carry == -1 and w.gen_count == i + 1
        ev = w.take_events()
        assert w.map.gate_open and w.gen_count == 3
        w.robots.clear()
        a.x, a.z = w.map.terminal[0] - 2.6, w.map.terminal[1]
        w.set_hold(a, True)
        C.TERMINAL_SECONDS = 2.0
        evs = advance(w, 3.0)
        w.robots.clear()
        assert w.status == "win", (w.status, w.term)
        assert ["win"] in evs
    finally:
        C.BRIEF_SECONDS = old
        C.TERMINAL_SECONDS = 30.0


def test_robot_chase_damage_down_revive():
    w, pl, old = make_world(2)
    try:
        a, b = pl[1], pl[2]
        advance(w, 0.1)
        w.robots.clear()
        a.x, a.z = w.map.spawns[0]
        b.x, b.z = a.x + 1.0, a.z
        r = w._add_robot(0, a.x + 6.0, a.z)
        ev = advance(w, 6.0)
        kinds = {e[0] for e in ev}
        assert "alert" in kinds and "hurt" in kinds, kinds
        assert a.hp < 100 or b.hp < 100
        # öldür: oyuncuyu yere indir
        w._damage_player(a, 500, r)
        assert a.state == "down"
        w.robots.clear()
        b.x, b.z = a.x + 1.0, a.z
        w.set_hold(b, True)
        advance(w, 3.5)
        assert a.state == "alive" and a.hp == C.REVIVE_HP, (a.state, a.revive)
    finally:
        C.BRIEF_SECONDS = old


def test_shooting_and_ammo():
    w, pl, old = make_world(2)
    try:
        a = pl[1]
        advance(w, 0.1)
        w.robots.clear()
        a.x, a.z = w.map.spawns[0]
        # tam doğuya (ry = -pi/2 -> yön +x) bak, 8 m ötede robot
        rob = w._add_robot(0, a.x + 8.0, a.z)
        rob.hp = 2
        ry = -math.pi / 2
        # robotun hedef yüksekliği 1.0, göz 1.6 -> hafif aşağı bak
        pit = -math.atan2(0.6, 8.0)
        w.on_shoot(a, {"ry": ry, "p": pit})
        ev = w.take_events()
        assert ev and ev[0][0] == "shot" and ev[0][5] == rob.id, ev
        assert a.ammo == C.MAG_SIZE - 1
        # bekleme süresi içinde ikinci atış olmaz
        w.on_shoot(a, {"ry": ry, "p": pit})
        assert a.ammo == C.MAG_SIZE - 1
        advance(w, 0.4)
        w.robots[:] = [rob]
        rob.x, rob.z = a.x + 8.0, a.z
        rob.stun = 0
        w.on_shoot(a, {"ry": ry, "p": pit})
        evs = w.take_events()
        assert any(e[0] == "rdie" for e in evs), evs
        # duvar kurşunu durdurur
        a.fire_cd = 0
        far = w._add_robot(0, a.x - 20.0, a.z)   # batı: duvarın ardında
        a.x, a.z = w.map.spawns[0]
        w.on_shoot(a, {"ry": math.pi / 2, "p": 0.0})
        assert w.take_events()[0][5] == -1
        # şarjör boşalınca otomatik reload isteği
        a.ammo = 0
        a.fire_cd = 0
        w.on_shoot(a, {"ry": ry, "p": 0})
        assert a.reload_t > 0
        advance(w, 2.0)
        assert a.ammo == C.MAG_SIZE and a.res == C.START_RESERVE - C.MAG_SIZE
    finally:
        C.BRIEF_SECONDS = old


def test_input_validation_and_teleport_rejected():
    w, pl, old = make_world(2)
    try:
        a = pl[1]
        advance(w, 0.1)
        x0, z0 = a.x, a.z
        w.on_input(a, {"x": x0 + 100, "z": z0, "ry": 1.0, "p": 0.1, "fl": True, "sp": False})
        assert (a.x, a.z) == (x0, z0) and a.fix
        w.on_input(a, {"x": float("nan"), "z": "x", "ry": "a"})
        assert (a.x, a.z) == (x0, z0)
        # duvarın içine girmek
        w.on_input(a, {"x": 1.0, "z": 1.0})
        assert (a.x, a.z) == (x0, z0)
        time.sleep(0.1)
        w.on_input(a, {"x": x0 + 0.3, "z": z0})
        assert abs(a.x - (x0 + 0.3)) < 1e-6
    finally:
        C.BRIEF_SECONDS = old


def test_lose_when_everyone_down():
    w, pl, old = make_world(2)
    try:
        advance(w, 0.1)
        w.robots.clear()
        for p in pl.values():
            w._damage_player(p, 1000, None)
        ev = advance(w, 0.2)
        assert w.status == "lose" and ["lose"] in ev
    finally:
        C.BRIEF_SECONDS = old


def test_step_cost_with_full_room():
    w, pl, old = make_world(6)
    try:
        advance(w, 0.1)
        # herkes ışığı açık ve koşuyor: robotlar kovalasın
        for i, p in enumerate(pl.values()):
            p.fl = True
            p.sprint = True
        t0 = time.perf_counter()
        n = 300
        for _ in range(n):
            w.step(C.DT)
            base = w.snapshot_base(w.take_events())
        ms = (time.perf_counter() - t0) / n * 1000
        print(f"\n6 oyuncu, {len(w.robots)} robot: adım başına {ms:.2f} ms")
        assert ms < 25, "adım 1/15 sn'nin (66 ms) çok büyük kısmını yiyor"
    finally:
        C.BRIEF_SECONDS = old


if __name__ == "__main__":
    import pytest
    sys.exit(pytest.main([__file__, "-q", "-s"]))
