"""WrongRobots sunucusu (Starlette + WebSocket).

Render ayarları:
  Build Command : pip install -r requirements.txt
  Start Command : uvicorn main:app --host 0.0.0.0 --port $PORT
"""
import json
import logging
import os

from starlette.applications import Starlette
from starlette.datastructures import MutableHeaders
from starlette.responses import FileResponse, PlainTextResponse
from starlette.routing import Mount, Route, WebSocketRoute
from starlette.staticfiles import StaticFiles
from starlette.websockets import WebSocket

from game import config as C
from game.hub import HUB

log = logging.getLogger("wrongrobots")
BASE = os.path.dirname(os.path.abspath(__file__))
STATIC = os.path.join(BASE, "static")


async def index(request):
    return FileResponse(os.path.join(STATIC, "index.html"))


async def sw(request):
    # Kök kapsamlı servis çalışanı (PWA kurulumu için); önbellek tutmaz.
    return FileResponse(os.path.join(STATIC, "sw.js"), media_type="text/javascript",
                        headers={"Service-Worker-Allowed": "/"})


async def manifest(request):
    return FileResponse(os.path.join(STATIC, "manifest.webmanifest"), media_type="application/manifest+json")


async def health(request):
    return PlainTextResponse("ok")


async def status(request):
    from starlette.responses import JSONResponse
    return JSONResponse({
        "clients": len(HUB.clients),
        "rooms": len(HUB.rooms),
        "min_players": C.MIN_PLAYERS,
    })


async def ws_endpoint(ws: WebSocket):
    await ws.accept()
    if len(HUB.clients) >= C.MAX_CONNECTIONS:
        await ws.close(code=1013)
        return
    import asyncio
    client = HUB.new_client(ws)
    writer = asyncio.create_task(client.writer())
    client.send({"t": "hi", "id": client.id, "max": C.MAX_PLAYERS, "min": C.MIN_PLAYERS})
    try:
        while True:
            message = await ws.receive()
            if message["type"] == "websocket.disconnect":
                break
            text = message.get("text")
            if text is None or len(text) > 2048:
                continue
            if not client.allow():
                continue
            try:
                m = json.loads(text)
            except ValueError:
                continue
            if not isinstance(m, dict):
                continue
            try:
                HUB.handle(client, m)
            except Exception:  # tek bir kötü mesaj sunucuyu düşürmesin
                log.exception("mesaj işlenemedi")
    except Exception:
        log.exception("bağlantı hatası")
    finally:
        HUB.drop_client(client)
        writer.cancel()


class NoCache:
    """Geliştirme sırasında eski JS/CSS önbelleğe takılmasın diye."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def wrapped(message):
            if message["type"] == "http.response.start":
                MutableHeaders(scope=message)["Cache-Control"] = "no-cache"
            await send(message)

        await self.app(scope, receive, wrapped)


routes = [
    Route("/", index),
    Route("/sw.js", sw),
    Route("/manifest.webmanifest", manifest),
    Route("/health", health),
    Route("/status", status),
    WebSocketRoute("/ws", ws_endpoint),
    Mount("/static", StaticFiles(directory=STATIC), name="static"),
]

app = NoCache(Starlette(routes=routes))
