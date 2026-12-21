"""Bağlantılar, odalar ve lobi mantığı."""
import asyncio
import json
import random
import re
import time

from . import config as C
from .entities import Player, clean_name, clean_profile, num
from .sim import World

CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ"
CTRL_RE = re.compile(r"[\x00-\x1f\x7f<>]")


def dumps(obj):
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=False)


class Client:
    """Tek bir WebSocket bağlantısı. Giden mesajlar kuyruğa alınır; yavaş istemci sunucuyu yavaşlatmaz."""

    def __init__(self, ws, cid):
        self.ws = ws
        self.id = cid
        self.q = asyncio.Queue()
        self.room = None
        self.player = None
        self.closed = False
        self.tokens = 120.0
        self.tok_t = time.monotonic()
        self.last_chat = 0.0

    def send(self, obj, droppable=False):
        if self.closed:
            return
        if droppable and self.q.qsize() > 30:
            return
        self.q.put_nowait(dumps(obj))

    def allow(self):
        now = time.monotonic()
        self.tokens = min(120.0, self.tokens + (now - self.tok_t) * 70.0)
        self.tok_t = now
        if self.tokens < 1:
            return False
        self.tokens -= 1
        return True

    async def writer(self):
        try:
            while True:
                text = await self.q.get()
                if text is None:
                    break
                await self.ws.send_text(text)
        except Exception:
            pass
        finally:
            self.closed = True

    def close(self):
        self.closed = True
        self.q.put_nowait(None)


class Room:
    def __init__(self, hub, code, public):
        self.hub = hub
        self.code = code
        self.public = public
        self.players = {}
        self.host_id = None
        self.state = "lobby"      # lobby | play
        self.world = None
        self.task = None
        self.ended = False
        self.settings = {"lang": "en", "mature": True, "diff": 1}

    # --- yayın
    def broadcast(self, obj, droppable=False):
        for p in self.players.values():
            if p.client:
                p.client.send(obj, droppable)

    def lobby_msg(self):
        return {
            "t": "room", "code": self.code, "host": self.host_id, "state": self.state,
            "pub": self.public, "max": C.MAX_PLAYERS, "min": C.MIN_PLAYERS, "set": self.settings,
            "players": [p.lobby_dict() for p in self.players.values()],
        }

    def push_lobby(self):
        self.broadcast(self.lobby_msg())

    # --- üyelik
    def add(self, p):
        self.players[p.id] = p
        if self.host_id is None:
            self.host_id = p.id
        p.client.room = self
        p.client.player = p

    def remove(self, p):
        if p.id not in self.players:
            return
        if self.world:
            self.world.on_leave(p)
            self.world.events.append(["left", p.id])
        del self.players[p.id]
        p.client.room = None
        p.client.player = None
        if not self.players:
            self.close()
            return
        if self.host_id == p.id:
            self.host_id = next(iter(self.players))
        self.push_lobby()

    def close(self):
        if self.task:
            self.task.cancel()
            self.task = None
        self.hub.rooms.pop(self.code, None)

    # --- mesajlar
    def handle(self, p, m):
        t = m.get("t")
        if t in ("inp", "shoot", "use", "hold", "reload", "sel", "useitem", "drop", "lift"):
            w = self.world
            if self.state != "play" or w is None:
                return
            if t == "inp":
                w.on_input(p, m)
            elif t == "shoot":
                w.on_shoot(p, m)
            elif t == "use":
                w.on_interact(p)
            elif t == "hold":
                w.set_hold(p, m.get("v"))
            elif t == "reload":
                w.on_reload(p)
            elif t == "sel":
                w.on_sel(p, m.get("i"))
            elif t == "useitem":
                w.on_useitem(p)
            elif t == "drop":
                w.on_drop(p)
            elif t == "lift":
                w.on_lift(p, m.get("to"))
            return
        if t == "chat":
            now = time.monotonic()
            if now - p.client.last_chat < 0.5:
                return
            p.client.last_chat = now
            text = m.get("x")
            if isinstance(text, str):
                text = CTRL_RE.sub("", text).strip()[:120]
                if text:
                    self.broadcast({"t": "chat", "id": p.id, "name": p.name, "x": text})
            return
        if self.state == "lobby":
            if t == "profile":
                p.profile = clean_profile(m.get("pf"), p.profile)
                p.name = clean_name(m.get("name"), p.name)
                self.push_lobby()
            elif t == "settings" and p.id == self.host_id:
                lang = m.get("lang")
                if lang in C.LANGS:
                    self.settings["lang"] = lang
                if isinstance(m.get("mature"), bool):
                    self.settings["mature"] = m["mature"]
                d = m.get("diff")
                if isinstance(d, int) and not isinstance(d, bool) and 0 <= d <= 2:
                    self.settings["diff"] = d
                self.push_lobby()
            elif t == "ready":
                p.ready = bool(m.get("v"))
                self.push_lobby()
            elif t == "start" and p.id == self.host_id:
                self.try_start(p)
        elif self.state == "play" and t == "tolobby" and p.id == self.host_id and self.ended:
            self.to_lobby()

    # --- oyun akışı
    def try_start(self, host):
        n = len(self.players)
        if n < C.MIN_PLAYERS:
            host.client.send({"t": "err", "k": "need_players", "n": C.MIN_PLAYERS, "msg": f"At least {C.MIN_PLAYERS} players are needed to start."})
            return
        if any(not q.ready for q in self.players.values() if q.id != self.host_id):
            host.client.send({"t": "err", "k": "wait_ready", "msg": "Everyone must be ready."})
            return
        self.state = "play"
        self.ended = False
        for q in self.players.values():
            q.ready = False
        self.world = World(self.players, settings=self.settings)
        info = self.world.client_info()
        roster = [{"id": q.id, "name": q.name, "pf": q.profile, "x": round(q.x, 2), "z": round(q.z, 2)}
                  for q in self.players.values()]
        for q in self.players.values():
            q.client.send({"t": "start", "map": info, "pl": roster, "you": q.id, "brief": C.BRIEF_SECONDS,
                           "set": self.settings})
        self.push_lobby()
        self.task = asyncio.get_running_loop().create_task(self.run())

    def to_lobby(self):
        if self.task:
            self.task.cancel()
            self.task = None
        self.world = None
        self.state = "lobby"
        self.ended = False
        for q in self.players.values():
            q.reset()
            q.ready = False
        self.broadcast({"t": "back"})
        self.push_lobby()

    async def run(self):
        dt_target = C.DT
        last = time.monotonic()
        next_t = last + dt_target
        try:
            while self.players and self.world:
                delay = next_t - time.monotonic()
                if delay > 0:
                    await asyncio.sleep(delay)
                else:
                    await asyncio.sleep(0)
                now = time.monotonic()
                next_t += dt_target
                if next_t < now - 0.5:
                    next_t = now + dt_target
                dt = min(now - last, 0.1)
                last = now
                w = self.world
                w.step(dt)
                base = w.snapshot_base(w.take_events())
                for q in list(self.players.values()):
                    msg = dict(base)
                    msg["me"] = w.me_block(q)
                    q.client.send(msg, droppable=not base["ev"] and "fs" not in base)
                if w.status != "play" and not self.ended:
                    self.ended = True
                    stats = {
                        "robots": w.stats["robots"],
                        "time": int(w.t),
                        "players": [{"id": q.id, "name": q.name, "kills": q.kills, "rev": q.revives,
                                     "st": q.state} for q in self.players.values()],
                    }
                    self.broadcast({"t": "end", "win": w.status == "win", "stats": stats, "back": C.END_RETURN_SECONDS})
                if self.ended and w.end_t >= C.END_RETURN_SECONDS:
                    self.to_lobby()
                    return
        except asyncio.CancelledError:
            pass


class Hub:
    def __init__(self):
        self.rooms = {}
        self.clients = {}
        self._next = 0

    def new_client(self, ws):
        self._next += 1
        c = Client(ws, self._next)
        self.clients[c.id] = c
        return c

    def drop_client(self, c):
        self.leave(c)
        self.clients.pop(c.id, None)
        c.close()

    def make_code(self):
        for _ in range(100):
            code = "".join(random.choice(CODE_ALPHABET) for _ in range(4))
            if code not in self.rooms:
                return code
        raise RuntimeError("oda kodu üretilemedi")

    def leave(self, c):
        if c.room and c.player:
            c.room.remove(c.player)
        c.room = None
        c.player = None

    def public_rooms(self):
        out = []
        for r in self.rooms.values():
            if r.public and r.state == "lobby" and len(r.players) < C.MAX_PLAYERS:
                host = r.players.get(r.host_id)
                out.append({"code": r.code, "host": host.name if host else "?", "n": len(r.players)})
        return out[:20]

    def handle(self, c, m):
        t = m.get("t")
        if t == "ping":
            c.send({"t": "pong"})
            return
        if t == "list":
            c.send({"t": "rooms", "rooms": self.public_rooms()})
            return
        if t == "leave":
            self.leave(c)
            c.send({"t": "left"})
            return
        if t in ("create", "join"):
            if c.room:
                return
            name = clean_name(m.get("name"), f"Ekip-{c.id % 1000}")
            profile = clean_profile(m.get("pf"))
            if t == "create":
                if len(self.rooms) >= C.MAX_ROOMS:
                    c.send({"t": "err", "k": "server_full", "msg": "Server is full, try again in a moment."})
                    return
                room = Room(self, self.make_code(), bool(m.get("pub", True)))
                self.rooms[room.code] = room
            else:
                code = str(m.get("code", "")).strip().upper()[:4]
                room = self.rooms.get(code)
                if room is None:
                    c.send({"t": "err", "k": "err_not_found", "msg": "Room not found."})
                    return
                if room.state != "lobby":
                    c.send({"t": "err", "k": "err_started", "msg": "That mission already started."})
                    return
                if len(room.players) >= C.MAX_PLAYERS:
                    c.send({"t": "err", "k": "err_room_full", "msg": "Room is full."})
                    return
            p = Player(c.id, name, profile, c)
            room.add(p)
            c.send({"t": "joined", "id": c.id})
            room.push_lobby()
            return
        if c.room and c.player:
            c.room.handle(c.player, m)


HUB = Hub()
