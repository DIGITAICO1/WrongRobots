"""WebSocket'i gerçek ağ olmadan, doğrudan ASGI üzerinden süren küçük test istemcisi."""
import asyncio
import json


class WSClient:
    def __init__(self, app):
        self.app = app
        self.inq = asyncio.Queue()
        self.outq = asyncio.Queue()
        self.task = None
        self.log = []

    async def connect(self):
        await self.start()
        return await self.recv_type("hi")

    async def start(self):
        scope = {
            "type": "websocket", "path": "/ws", "raw_path": b"/ws", "headers": [], "query_string": b"",
            "subprotocols": [], "scheme": "ws", "server": ("test", 80), "client": ("c", 1),
            "root_path": "", "asgi": {"version": "3.0"},
        }

        async def receive():
            return await self.inq.get()

        async def send(msg):
            await self.outq.put(msg)

        self.task = asyncio.create_task(self.app(scope, receive, send))
        await self.inq.put({"type": "websocket.connect"})
        msg = await asyncio.wait_for(self.outq.get(), 2)
        assert msg["type"] == "websocket.accept", msg

    async def send(self, obj):
        await self.inq.put({"type": "websocket.receive", "text": json.dumps(obj)})

    async def send_raw(self, text):
        await self.inq.put({"type": "websocket.receive", "text": text})

    async def recv(self, timeout=3.0):
        while True:
            msg = await asyncio.wait_for(self.outq.get(), timeout)
            if msg["type"] == "websocket.send":
                data = json.loads(msg["text"])
                self.log.append(data)
                return data
            if msg["type"] == "websocket.close":
                return {"t": "_closed"}

    async def recv_type(self, t, timeout=3.0):
        end = asyncio.get_running_loop().time() + timeout
        while True:
            left = end - asyncio.get_running_loop().time()
            if left <= 0:
                raise AssertionError(f"'{t}' mesajı gelmedi; gelenler: {[m.get('t') for m in self.log[-10:]]}")
            m = await self.recv(left)
            if m.get("t") == t:
                return m

    async def drain(self, wait=0.05):
        out = []
        try:
            while True:
                out.append(await self.recv(wait))
        except asyncio.TimeoutError:
            return out

    async def close(self):
        await self.inq.put({"type": "websocket.disconnect", "code": 1000})
        try:
            await asyncio.wait_for(self.task, 2)
        except Exception:
            pass
