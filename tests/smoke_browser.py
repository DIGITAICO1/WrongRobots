import asyncio, sys, json, os
os.environ["MIN_PLAYERS"] = "2"
sys.path.insert(0, ".")
import main as gamemain
from tests.asgi_client import WSClient
from tests.test_server import stand_near, cont
from playwright.async_api import async_playwright
STUB = open("tests/three_stub.js").read()
URL = "http://127.0.0.1:8765/"
errors = []

async def ws_handler(route):
    c = WSClient(gamemain.app)
    await c.start()
    route.on_message(lambda m: asyncio.ensure_future(c.send_raw(m)))
    async def pump():
        while True:
            msg = await c.outq.get()
            if msg["type"] == "websocket.send":
                route.send(msg["text"])
            elif msg["type"] == "websocket.close":
                route.close(); return
    asyncio.ensure_future(pump())

async def mk(browser, name):
    ctx = await browser.new_context(viewport={"width": 1280, "height": 720})
    page = await ctx.new_page()
    page.on("pageerror", lambda e: errors.append((name, "pageerror", str(e))))
    page.on("console", lambda m: errors.append((name, "console."+m.type, m.text)) if m.type in ("error",) else None)
    async def route(r):
        await r.fulfill(status=200, content_type="text/javascript", body=STUB)
    await page.route("**/static/vendor/three.module.js", route)
    await page.route_web_socket("**/ws", ws_handler)
    return page

def ok(label, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + label, extra)
    if not cond: errors.append(("check", "fail", label))

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        A = await mk(b, "A"); B = await mk(b, "B")
        await A.goto(URL + "?introfast"); await B.goto(URL + "?introfast")
        # opening sequence: wait for the typed boot text, screenshot, then enter with a key press
        await A.wait_for_selector("#bs-go:not(.hidden)", timeout=20000)
        ok("intro shows enter prompt", True, await A.inner_text("#bs-go"))
        await A.screenshot(path="/tmp/intro.png")
        await A.keyboard.press("Enter")
        await A.wait_for_selector("#bs.hidden", state="attached", timeout=15000)
        ok("intro dismissed + entered class", await A.evaluate("document.body.classList.contains('entered')"))
        await B.wait_for_selector("#bs-go:not(.hidden)", timeout=20000)
        await B.mouse.click(400, 300)
        await B.wait_for_selector("#bs.hidden", state="attached", timeout=15000)
        await A.screenshot(path="/tmp/front.png")
        await A.wait_for_function("document.getElementById('btn-create') && !document.getElementById('btn-create').disabled", timeout=15000)
        ok("default UI language is English", await A.evaluate("document.documentElement.lang") == "en", await A.inner_text("#btn-create"))
        await A.fill("#name", "Alp"); await A.click("#btn-create")
        await A.wait_for_selector("#lobby:not(.hidden)", timeout=5000)
        code = (await A.inner_text("#lobby-code")).strip()
        await B.wait_for_function("!document.getElementById('btn-join').disabled", timeout=15000)
        await B.fill("#name", "Bora"); await B.fill("#code-in", code); await B.click("#btn-join")
        await B.wait_for_selector("#lobby:not(.hidden)", timeout=5000)
        # kaptan dili Türkçe yapar -> iki taraf da Türkçe olur
        await A.click("#set-lang button[data-v=tr]")
        await B.wait_for_function("document.documentElement.lang === 'tr'", timeout=3000)
        ok("captain language switch reaches B", True, await B.inner_text("#btn-ready"))
        ok("non-host settings locked", await B.evaluate("document.getElementById('settings').classList.contains('locked')"))
        await A.click("#set-lang button[data-v=en]")
        await B.wait_for_function("document.documentElement.lang === 'en'", timeout=3000)
        await A.click("#set-mature button[data-v='0']"); await A.click("#set-diff button[data-v='2']")
        await asyncio.sleep(0.3)
        ok("settings stored", await B.evaluate("window.__wr.S.room.set.mature === false && window.__wr.S.room.set.diff === 2"))
        await A.click("#set-mature button[data-v='1']"); await A.click("#set-diff button[data-v='1']")
        await B.click("#btn-ready")
        await A.wait_for_function("!document.getElementById('btn-start').disabled", timeout=5000)
        await A.click("#btn-start")
        await A.wait_for_selector("#game:not(.hidden)", timeout=25000)
        await B.wait_for_selector("#game:not(.hidden)", timeout=25000)
        ok("brief shown", await A.is_visible("#brief"), await A.inner_text("#brief-title"))
        await A.wait_for_function("window.__wr.G.went", timeout=15000)
        print("tasks:", (await A.inner_text("#tasklist")).replace("\n"," | "))
        ok("task list asks for flashlight", "flashlight" in (await A.inner_text("#tasklist")).lower())
        ok("inventory visible", await A.is_visible("#inv") and await A.is_visible("#invwrap"))
        ok("3 inventory slots", await A.evaluate("document.querySelectorAll('.slot3').length") == 3)
        await A.wait_for_function("document.getElementById('levelbadge').textContent.trim().length > 3", timeout=10000)
        ok("level badge shows room", len((await A.inner_text("#levelbadge")).strip()) > 3, await A.inner_text("#levelbadge"))
        room = next(iter(gamemain.HUB.rooms.values()))
        w = room.world
        pa = w.players[1] if 1 in w.players else list(w.players.values())[0]
        pa = [q for q in w.players.values() if q.name == "Alp"][0]
        await A.evaluate("window.__wr.S.locked = true")
        # ---- zıplama
        await A.keyboard.press("Space"); await asyncio.sleep(0.15)
        y = await A.evaluate("window.__wr.G.y")
        ok("jump raises y", y > 0.05, y)
        await asyncio.sleep(0.8)
        ok("lands", await A.evaluate("window.__wr.G.y") == 0)
        # ---- sprint stamina
        await A.evaluate("window.__wr.G.yaw = 0")
        await A.keyboard.down("ShiftLeft"); await A.keyboard.down("KeyW"); await asyncio.sleep(1.0)
        st = await A.evaluate("window.__wr.G.stam")
        await A.keyboard.up("KeyW"); await A.keyboard.up("ShiftLeft")
        ok("stamina drains while sprinting", st < 95, st)
        # ---- dolap -> el feneri
        c = cont(w, 0, 2, 19)
        stand_near(w, pa, c["x"], c["z"]); pa.fix = True
        await asyncio.sleep(0.3)
        await A.evaluate(f"window.__wr.G.yaw = {pa.ry}; window.__wr.G.x = {pa.x}; window.__wr.G.z = {pa.z}")
        await asyncio.sleep(0.2)
        fo = await A.evaluate("window.__wr.G.fo")
        ok("container focus", fo and fo[0] == 5, fo)
        print("prompt:", await A.inner_text("#prompt"))
        await A.keyboard.press("KeyE"); await asyncio.sleep(0.4)
        ok("locker opened client-side", await A.evaluate(f"window.__wr.G.world.conts[{c['id']}].open") is True)
        ok("loot stays in locker", c["loot"] == "flashlight" and not any(i["type"] == "flashlight" for i in w.items.values()))
        await asyncio.sleep(0.4)
        fo = await A.evaluate("window.__wr.G.fo")
        ok("take focus on open locker", fo and fo[0] == 8, fo)
        print("prompt:", await A.inner_text("#prompt"))
        await A.keyboard.press("KeyE"); await asyncio.sleep(0.5)
        ok("flashlight acquired", await A.evaluate("window.__wr.G.hl") == 1)
        ok("battery hud visible", await A.is_visible("#batt"))
        # ---- envanter: slot seçimi
        pa.inv = ["battery", "medkit", None]; pa.bat = 50.0
        await asyncio.sleep(0.3)
        await A.keyboard.press("Digit2"); await asyncio.sleep(0.3)
        ok("slot 2 selected", await A.evaluate("window.__wr.G.sel") == 1 and pa.sel == 1)
        await A.mouse.move(640, 360); await A.mouse.wheel(0, 100); await asyncio.sleep(1.0)
        ok("wheel cycles to slot 3", pa.sel == 2, pa.sel)
        await A.keyboard.press("Digit1"); await asyncio.sleep(0.3)
        await A.keyboard.press("KeyQ"); await asyncio.sleep(0.4)
        ok("Q uses battery", pa.inv[0] is None and pa.bat > 50, (pa.inv, pa.bat))
        # ---- not: E ile aç, E ile kapat
        note = w.notes[0]
        stand_near(w, pa, note["x"], note["z"], 1.0); pa.fix = True
        await asyncio.sleep(0.4)
        await A.evaluate(f"window.__wr.G.x = {pa.x}; window.__wr.G.z = {pa.z}")
        await asyncio.sleep(0.3)
        fo = await A.evaluate("window.__wr.G.fo")
        ok("note focus", fo and fo[0] == 7, fo)
        await A.keyboard.press("KeyE"); await asyncio.sleep(0.4)
        ok("note opens", await A.is_visible("#note"), (await A.inner_text("#note-title")))
        await A.keyboard.press("KeyE"); await asyncio.sleep(0.3)
        ok("second E closes note", not await A.is_visible("#note"))
        # ---- asansör
        lx, lz = (16 + 0.5) * 4, (2 + 0.5) * 4
        pa.x, pa.z = lx, lz + 0.5; pa.fix = True
        await asyncio.sleep(0.4)
        await A.evaluate(f"window.__wr.G.x = {pa.x}; window.__wr.G.z = {pa.z}")
        await asyncio.sleep(0.3)
        fo = await A.evaluate("window.__wr.G.fo")
        ok("lift focus", fo and fo[0] == 3, fo)
        await A.keyboard.press("KeyE"); await asyncio.sleep(0.2)
        ok("lift panel open", await A.is_visible("#lift"))
        w.power = True
        await A.keyboard.press("Digit2"); await asyncio.sleep(0.4)
        ok("travel overlay", await A.is_visible("#travel"))
        await asyncio.sleep(4.2)
        ok("arrived on floor 1", await A.evaluate("window.__wr.G.lv") == 1 and await A.evaluate("window.__wr.G.world.currentLv") == 1,
           await A.inner_text("#levelbadge"))
        if os.environ.get("SHOT"): await A.screenshot(path=os.environ["SHOT"])
        # ---- harita
        await A.keyboard.press("KeyM"); await asyncio.sleep(0.3)
        ok("big map opens", await A.is_visible("#bigmap"))
        await A.keyboard.press("KeyM")
        # ---- konuşma / bark altyazısı
        w.events.append(["bark", pa.id, "hurt", 1]); await asyncio.sleep(0.4)
        sub = await A.inner_text("#subs")
        ok("bark subtitle", "Alp" in sub, sub)
        w.events.append(["conv", "duo", 0, [pa.id, [q for q in w.players if q != pa.id][0]]]); await asyncio.sleep(0.5)
        ok("conversation line", "Did you hear" in await A.inner_text("#subs"), await A.inner_text("#subs"))
        # ---- kapı/su vb: sahne hatasız çiziliyor mu
        print("renders:", await A.evaluate("globalThis.__renders"))
        await B.evaluate("window.__wr.net.send({t:'leave'})"); await asyncio.sleep(0.3)
        await b.close()
    bad = [e for e in errors if "favicon" not in e[2]]
    print("ERRORS:", json.dumps(bad, ensure_ascii=False, indent=1) if bad else "none")
    return 1 if bad else 0
sys.exit(asyncio.run(main()))
