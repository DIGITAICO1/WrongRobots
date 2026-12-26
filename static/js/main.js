// WrongRobots istemcisi: menü, karakter özelleştirme, lobi ve 3B oyun (3 kat).
import * as THREE from "three";
import { Net } from "./net.js";
import { Sound } from "./audio.js";
import { runIntro, initChrome, makeBackdrop, goFullscreen } from "./fx.js";
import { CS, EYE, WALK, SPRINT, PLAYER_R, GRAVITY, JUMP_V, clamp, lerp, lerpAngle } from "./shared.js";
import {
  createAvatar, createGun, animateAvatar, makeNameTag, createRobot, animateRobot, robotHit, robotDeathPose, ROBOT_DEATH_LIFE, ROBOT_DEATH_IMPACT,
  SUITS, VISORS, PATCHES, SKINS, HAIRC, PANTS, BOOTS, EYEC, PROFILE_COUNTS, ITEM_NAMES, ITEM_ICON, ITEM_COLOR,
} from "./models.js";
import { buildWorld } from "./world.js";
import { t, tt, pick, setLang, lang, hasLang, applyStatic } from "./i18n.js";

const $ = (id) => document.getElementById(id);
const hex = (c) => "#" + c.toString(16).padStart(6, "0");
const net = new Net();
const snd = new Sound();

const S = { myId: null, room: null, screen: "menu", locked: false, typing: false, profile: null, name: "", minP: 2, maxP: 6, lang: "en", rooms: [] };
let G = null;
let renderer = null;

// ------------------------------------------------------------------ yardımcılar
function store(key, val) {
  try {
    if (val === undefined) return JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify(val));
  } catch (e) { /* özel pencere vb. */ }
  return null;
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function toast(msg, ms = 3500) {
  const x = $("toast");
  x.textContent = msg;
  x.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => x.classList.remove("show"), ms);
}

function addChat(name, text, system = false) {
  const log = $("chatlog");
  const line = el("div", "chatline" + (system ? " sys" : ""));
  if (!system) line.appendChild(el("b", "", name + ": "));
  line.appendChild(document.createTextNode(text));
  log.appendChild(line);
  while (log.children.length > 40) log.removeChild(log.firstChild);
  log.scrollTop = log.scrollHeight;
  line.dataset.t = String(Date.now());
}

function show(screen) {
  S.screen = screen;
  if (S.bg) { if (screen === "game") S.bg.stop(); else S.bg.start(); }
  $("front").classList.toggle("hidden", screen === "game");
  $("menu").classList.toggle("hidden", screen !== "menu");
  $("lobby").classList.toggle("hidden", screen !== "lobby");
  $("game").classList.toggle("hidden", screen !== "game");
  $("chat").classList.toggle("ingame", screen === "game");
}

function sampleBuf(buf, rt) {
  if (!buf.length) return null;
  if (rt <= buf[0].t) return buf[0];
  let i = 0;
  while (i < buf.length && buf[i].t < rt) i++;
  if (i >= buf.length) return buf[buf.length - 1];
  const a = buf[i - 1], b = buf[i];
  const k = clamp((rt - a.t) / Math.max(1, b.t - a.t), 0, 1);
  return {
    x: lerp(a.x, b.x, k), z: lerp(a.z, b.z, k), ry: lerpAngle(a.ry, b.ry, k), pitch: lerp(a.pitch || 0, b.pitch || 0, k),
    y: lerp(a.y || 0, b.y || 0, k), state: b.state, lv: b.lv,
  };
}

function disposeScene(scene) {
  scene.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of mats) {
      if (m.map) m.map.dispose();
      m.dispose();
    }
  });
}

// ------------------------------------------------------------------ dil
function localLang() { return S.lang; }

function applyLang(code) {
  if (!hasLang(code) || code === lang()) { applyStatic(); return; }
  setLang(code);
  refreshTexts();
}

function refreshTexts() {
  applyStatic();
  renderIntro();
  if (cust.built) renderCustUI();
  renderRooms(S.rooms);
  if (S.room) renderLobby();
  $("ul-en").classList.toggle("sel", lang() === "en");
  $("in-en").classList.toggle("sel", lang() === "en");
  $("in-tr").classList.toggle("sel", lang() === "tr");
  $("ul-tr").classList.toggle("sel", lang() === "tr");
  $("chatin").placeholder = t("ui.chat_game_ph");
  if (S.fillVoices) S.fillVoices();
}

function setLocalLang(code) {
  S.lang = code;
  store("wr_lang", code);
  if (!S.room) applyLang(code);
}

// ------------------------------------------------------------------ karakter özelleştirme
const customize = { renderer: null, scene: null, camera: null, avatar: null, raf: 0 };
const cust = { built: false, open: false, renderer: null, scene: null, camera: null, avatar: null, raf: 0, rot: 0.5, tab: "body", last: 0, dragAt: 0, zoom: 1, cam: null, look: null, sel: new Map() };
const RANDOM_KEYS = ["suit", "visor", "skin", "hair", "hcol", "eyes", "outfit", "pants", "boots", "helmet", "pack", "patch"];
const SETS = {   // kategori sekmeleri: renk kutuları (sw) ya da yazılı seçenekler (opt)
  body: [{ k: "skin", sw: SKINS }, { k: "eyes", sw: EYEC }, { k: "face", names: "faces" }],
  hair: [{ k: "hair", names: "hairs" }, { k: "hcol", sw: HAIRC }, { k: "beard", names: "beards" }],
  outfit: [{ k: "outfit", names: "outfits" }, { k: "suit", sw: SUITS }, { k: "pants", sw: PANTS }, { k: "boots", sw: BOOTS }, { k: "gloves", names: "gloveNames" }, { k: "patch", sw: PATCHES }],
  head: [{ k: "helmet", names: "helmets" }, { k: "mask", names: "masks" }, { k: "glasses", names: "eyewear" }, { k: "visor", sw: VISORS }],
  gear: [{ k: "pack", names: "packs" }],
};
const FACE_TABS = new Set(["body", "hair", "head"]);

function loadProfile() {
  const saved = store("wr_profile") || {};
  const rnd = (n) => Math.floor(Math.random() * n);
  const pf = {};
  for (const [k, n] of Object.entries(PROFILE_COUNTS)) {
    const v = saved[k];
    pf[k] = Number.isInteger(v) && v >= 0 && v < n ? v : RANDOM_KEYS.includes(k) ? rnd(n) : 0;
  }
  return pf;
}

function onProfileChange() {
  store("wr_profile", S.profile);
  markCust();
  rebuildPreview();
  if (S.room && S.room.state === "lobby") net.send({ t: "profile", pf: S.profile, name: S.name });
}

function markCust() {
  for (const [key, list] of cust.sel) list.forEach((b, i) => b.classList.toggle("sel", i === S.profile[key]));
}

function renderCustUI() {
  const tabs = $("cust-tabs");
  tabs.textContent = "";
  for (const id of Object.keys(SETS)) {
    const b = el("button", cust.tab === id ? "sel" : "", t("cust.t_" + id));
    b.type = "button";
    b.addEventListener("click", () => { cust.tab = id; renderCustUI(); });
    tabs.appendChild(b);
  }
  const body = $("cust-body");
  body.textContent = "";
  cust.sel = new Map();
  for (const g of SETS[cust.tab]) {
    const box = el("div", "cgroup");
    box.appendChild(el("h4", "", t("cust.g_" + g.k)));
    const grid = el("div", "cgrid");
    const list = [];
    const n = g.sw ? g.sw.length : tt(g.names).length;
    for (let i = 0; i < n; i++) {
      let b;
      if (g.sw) {
        b = el("button", "sw");
        b.style.background = hex(g.sw[i]);
        b.setAttribute("aria-label", `${g.k} ${i + 1}`);
      } else b = el("button", "opt", tt(g.names)[i]);
      b.type = "button";
      b.addEventListener("click", () => { S.profile[g.k] = i; onProfileChange(); });
      grid.appendChild(b);
      list.push(b);
    }
    cust.sel.set(g.k, list);
    box.appendChild(grid);
    body.appendChild(box);
  }
  markCust();
  cust.built = true;
}

function makeStage(canvas, fov, camPos, look) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const w = canvas.clientWidth || 280, h = canvas.clientHeight || 340;
  r.setSize(w, h, false);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(fov, w / h, 0.1, 30);
  cam.position.set(...camPos);
  cam.lookAt(...look);
  scene.add(new THREE.HemisphereLight(0xbfd2ff, 0x2a2018, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(2, 3, 3);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xff6a3a, 1.6);
  rim.position.set(-3, 2, -2);
  scene.add(rim);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.1, 32), new THREE.MeshStandardMaterial({ color: 0x20252a, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  return { renderer: r, scene, camera: cam };
}

function fitStage(st, canvas) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    st.renderer.setSize(w, h, false);
    st.camera.aspect = w / h;
    st.camera.updateProjectionMatrix();
  }
}

function initCustomize() {
  renderCustUI();
  $("btn-personalize").addEventListener("click", openCust);
  $("cust-done").addEventListener("click", closeCust);
  $("cust-rand").addEventListener("click", () => {
    for (const [k, n] of Object.entries(PROFILE_COUNTS)) S.profile[k] = Math.floor(Math.random() * n);
    S.profile.gloves = Math.random() < 0.5 ? 0 : S.profile.gloves;
    S.profile.mask = Math.random() < 0.7 ? 0 : S.profile.mask;
    S.profile.glasses = Math.random() < 0.6 ? 0 : S.profile.glasses;
    S.profile.beard = Math.random() < 0.55 ? 0 : S.profile.beard;
    onProfileChange();
  });
  window.addEventListener("keydown", (e) => { if (cust.open && e.key === "Escape") closeCust(); });
  try {
    const st = makeStage($("preview"), 32, [0, 1.25, 4.3], [0, 1.0, 0]);
    Object.assign(customize, st);
    rebuildPreview();
    const loop = () => {
      customize.raf = requestAnimationFrame(loop);
      if (S.screen === "game" || cust.open) return;
      const now = performance.now() / 1000;
      if (customize.avatar) { customize.avatar.rotation.y += 0.012; animateAvatar(customize.avatar, 0, now, 0, false); }
      fitStage(customize, $("preview"));
      customize.renderer.render(customize.scene, customize.camera);
    };
    loop();
  } catch (e) {
    console.warn("Preview failed", e);
  }
}

function openCust() {
  $("cust").classList.remove("hidden");
  cust.open = true;
  try {
    if (!cust.renderer) {
      const st = makeStage($("cust-view"), 28, [0, 1.15, 4.8], [0, 0.95, 0]);
      Object.assign(cust, st);
      cust.cam = new THREE.Vector3(0, 1.15, 4.8);
      cust.look = new THREE.Vector3(0, 0.95, 0);
      const cv = $("cust-view");
      let drag = null;
      cv.addEventListener("pointerdown", (e) => { drag = e.clientX; cust.dragAt = performance.now(); cv.setPointerCapture(e.pointerId); });
      cv.addEventListener("pointermove", (e) => { if (drag !== null) { cust.rot += (e.clientX - drag) * 0.012; drag = e.clientX; cust.dragAt = performance.now(); } });
      cv.addEventListener("pointerup", () => { drag = null; });
      cv.addEventListener("wheel", (e) => { e.preventDefault(); cust.zoom = Math.max(0.55, Math.min(1.4, cust.zoom * (e.deltaY > 0 ? 1.07 : 0.93))); }, { passive: false });
    }
    rebuildPreview();
    cust.last = performance.now() / 1000;
    cancelAnimationFrame(cust.raf);
    const loop = () => {
      if (!cust.open) return;
      cust.raf = requestAnimationFrame(loop);
      const now = performance.now() / 1000;
      const dt = Math.min(0.05, now - cust.last);
      cust.last = now;
      if (cust.avatar) {
        const face = FACE_TABS.has(cust.tab);
        if (performance.now() - cust.dragAt > 2500) {
          const target = cust.tab === "gear" ? Math.PI : cust.tab === "outfit" ? cust.rot : face ? 0.35 : cust.rot + 0.4 * dt;
          const d = Math.atan2(Math.sin(target - cust.rot), Math.cos(target - cust.rot));
          cust.rot += d * Math.min(1, dt * (cust.tab === "outfit" ? 0 : 1.6));
          if (cust.tab === "outfit") cust.rot += 0.35 * dt;
        }
        cust.avatar.rotation.y = cust.rot;
        animateAvatar(cust.avatar, 0, now, 0, false);
      }
      const face = FACE_TABS.has(cust.tab);
      const tp = face ? [0, 1.72, 1.9 * cust.zoom] : [0, 1.15, 4.8 * cust.zoom];
      const tl = face ? [0, 1.68, 0] : [0, 0.95, 0];
      const k = Math.min(1, dt * 4);
      cust.cam.x += (tp[0] - cust.cam.x) * k; cust.cam.y += (tp[1] - cust.cam.y) * k; cust.cam.z += (tp[2] - cust.cam.z) * k;
      cust.look.x += (tl[0] - cust.look.x) * k; cust.look.y += (tl[1] - cust.look.y) * k; cust.look.z += (tl[2] - cust.look.z) * k;
      cust.camera.position.set(cust.cam.x, cust.cam.y, cust.cam.z);
      cust.camera.lookAt(cust.look.x, cust.look.y, cust.look.z);
      fitStage(cust, $("cust-view"));
      cust.renderer.render(cust.scene, cust.camera);
    };
    loop();
  } catch (e) {
    console.warn("Customizer failed", e);
  }
}

function closeCust() {
  cust.open = false;
  cancelAnimationFrame(cust.raf);
  $("cust").classList.add("hidden");
}

function rebuildPreview() {
  const build = (st, rot) => {
    if (!st.scene) return null;
    if (st.avatar) st.scene.remove(st.avatar);
    const av = createAvatar(S.profile);
    av.userData.fuse.visible = false;
    animateAvatar(av, 0, 0, 0, false);
    av.rotation.y = st.avatar ? st.avatar.rotation.y : rot;
    st.scene.add(av);
    st.avatar = av;
    return av;
  };
  build(customize, 0.6);
  if (cust.scene) build(cust, cust.rot);
}

// ------------------------------------------------------------------ menü ve lobi
function renderIntro() {
  const box = $("intro");
  box.textContent = "";
  box.appendChild(el("p", "tag", t("story.tagline")));
}

function menuError(msg) {
  $("menu-err").textContent = msg || "";
}

function myName() {
  const v = $("name").value.trim();
  S.name = v || S.name || "Crew-" + Math.floor(Math.random() * 900 + 100);
  store("wr_name", S.name);
  return S.name;
}

function renderRooms(rooms) {
  S.rooms = rooms;
  const box = $("room-list");
  box.textContent = "";
  if (!rooms.length) {
    box.appendChild(el("div", "empty", S.connected ? t("ui.no_rooms") : t("ui.connecting_list")));
    return;
  }
  rooms.forEach((r) => {
    const row = el("div", "room-row");
    row.appendChild(el("span", "code", r.code));
    row.appendChild(el("span", "who", `${r.host} · ${r.n}/${S.maxP}`));
    const b = el("button", "btn small", t("ui.join"));
    b.addEventListener("click", () => joinRoom(r.code));
    row.appendChild(b);
    box.appendChild(row);
  });
}

function createRoom() {
  snd.init();
  net.send({ t: "create", name: myName(), pf: S.profile, pub: $("pub").checked });
}

function joinRoom(code) {
  snd.init();
  code = (code || "").trim().toUpperCase();
  if (code.length !== 4) { menuError(t("ui.err_code")); return; }
  net.send({ t: "join", code, name: myName(), pf: S.profile });
}

function renderSettings() {
  const r = S.room;
  const set = (r && r.set) || { lang: "en", mature: true, diff: 1 };
  const isHost = r && r.host === S.myId;
  $("settings").classList.toggle("locked", !isHost);
  const mark = (id, val) => [...$(id).children].forEach((b) => b.classList.toggle("sel", b.dataset.v === String(val)));
  mark("set-lang", set.lang);
  mark("set-mature", set.mature ? 1 : 0);
  mark("set-diff", set.diff);
}

function sendSettings(patch) {
  const r = S.room;
  if (!r || r.host !== S.myId) return;
  const cur = r.set || { lang: "en", mature: true, diff: 1 };
  net.send({ t: "settings", lang: cur.lang, mature: cur.mature, diff: cur.diff, ...patch });
  snd.click();
}

function renderLobby() {
  const r = S.room;
  if (!r) return;
  $("lobby-code").textContent = r.code;
  const list = $("lobby-players");
  list.textContent = "";
  const prev = S.lobbyIds || new Set();
  for (let i = 0; i < r.max; i++) {
    const p = r.players[i];
    const li = el("li", p ? (prev.has(p.id) ? "slot" : "slot join") : "slot empty");
    if (p) {
      const chip = el("span", "chip");
      chip.style.background = hex(SUITS[(p.pf.suit | 0) % SUITS.length]);
      chip.style.borderColor = hex(VISORS[(p.pf.visor | 0) % VISORS.length]);
      li.appendChild(chip);
      li.appendChild(el("span", "nm", p.name + (p.id === S.myId ? ` (${t("ui.you")})` : "")));
      if (p.id === r.host) li.appendChild(el("span", "badge host", t("ui.captain")));
      else li.appendChild(el("span", p.rd ? "badge ok" : "badge", p.rd ? t("ui.ready_badge") : t("ui.waiting")));
    } else {
      li.appendChild(el("span", "nm", t("ui.empty_slot")));
    }
    list.appendChild(li);
  }
  const isHost = r.host === S.myId;
  const me = r.players.find((p) => p.id === S.myId);
  S.lobbyIds = new Set(r.players.map((p) => p.id));
  $("btn-ready").classList.toggle("hidden", isHost);
  $("btn-ready").textContent = me && me.rd ? t("ui.not_ready") : t("ui.ready");
  $("btn-start").classList.toggle("hidden", !isHost);
  const others = r.players.filter((p) => p.id !== r.host);
  const allReady = others.every((p) => p.rd);
  const enough = r.players.length >= r.min;
  $("btn-start").disabled = !(enough && allReady);
  void enough;
  $("lobby-info").textContent = "";
  renderSettings();
}

function leaveRoom() {
  net.send({ t: "leave" });
  S.room = null;
  S.lobbyIds = null;
  applyLang(S.lang);
  show("menu");
  net.send({ t: "list" });
}

// ------------------------------------------------------------------ ağ olayları
function wireNet() {
  net.on("hi", (m) => {
    S.minP = m.min; S.maxP = m.max; S.connected = true;
    $("conn").classList.add("hidden");
    setMenuEnabled(true);
    net.send({ t: "list" });
    autoJoin();
  });
  net.on("joined", (m) => { S.myId = m.id; });
  net.on("room", (m) => {
    const first = !S.room;
    S.room = m;
    if (m.set && m.set.lang && m.set.lang !== lang()) applyLang(m.set.lang);   // oda dili tüm arayüzü belirler
    else if (first) refreshTexts();
    if (m.state === "lobby" && S.screen !== "game") { if (S.screen !== "lobby") show("lobby"); renderLobby(); }
    else if (S.screen === "menu") show("lobby");
  });
  net.on("err", (m) => {
    const text = m.k && t("ui." + m.k) !== "ui." + m.k ? t("ui." + m.k, { n: m.n }) : m.msg;
    if (S.screen === "game") toast(text);
    else if (S.screen === "lobby") $("lobby-info").textContent = text;
    else menuError(text);
  });
  net.on("rooms", (m) => renderRooms(m.rooms || []));
  net.on("chat", (m) => { addChat(m.name, m.x); if (S.screen !== "game") snd.click(); });
  net.on("start", (m) => startGame(m));
  net.on("s", (m) => { if (G) G.onSnapshot(m); });
  net.on("end", (m) => { if (G) G.onEnd(m); });
  net.on("back", () => { endGame(); if (S.room) S.room.state = "lobby"; show("lobby"); renderLobby(); });
  net.on("_close", () => {
    endGame();
    S.room = null;
    S.connected = false;
    applyLang(S.lang);
    show("menu");
    setMenuEnabled(false);
    $("conn").classList.remove("hidden");
    $("conn").textContent = t("ui.disconnected");
    setTimeout(connect, 1500);
  });
}

function setMenuEnabled(on) {
  for (const id of ["btn-create", "btn-join", "btn-refresh"]) $(id).disabled = !on;
}

let pendingCode = null;
function autoJoin() {
  if (pendingCode) {
    const c = pendingCode;
    pendingCode = null;
    joinRoom(c);
  }
}

async function connect() {
  const c = $("conn");
  c.classList.remove("hidden");
  c.textContent = t("ui.connecting");
  try {
    await net.connect();
  } catch (e) {
    c.textContent = t("ui.connect_fail");
    setTimeout(connect, 2500);
  }
}

// ------------------------------------------------------------------ oyun
function getRenderer() {
  if (renderer) return renderer;
  const canvas = $("view");
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  return renderer;
}

function startGame(m) {
  endGame();
  snd.init();
  if (m.set && m.set.lang) applyLang(m.set.lang);
  snd.setSpeech($("voices").checked, lang());
  show("game");
  G = new Game(m);
  G.start();
}

function endGame() {
  if (G) { G.destroy(); G = null; }
}

const FLOOR_LABELS = ["B1", "1F", "2F", "3F", "4F"];
const ITEM_NEED = { generator: "fuse", terminal: "wipekey" };
const ICODE_NAME = ITEM_NAMES;

class Game {
  constructor(m) {
    this.m = m;
    this.myId = m.you;
    this.set = m.set || { lang: "en", mature: true, diff: 1 };
    this.mature = !!this.set.mature;
    this.renderer = getRenderer();
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x020304);
    this.scene.fog = new THREE.FogExp2(0x020304, 0.062);
    this.camera = new THREE.PerspectiveCamera(74, 1, 0.05, 90);
    this.camera.rotation.order = "YXZ";
    this.scene.add(this.camera);
    this.ambient = new THREE.AmbientLight(0x2a3140, 0.95);
    this.scene.add(this.ambient);
    this.map = m.map;
    this.world = buildWorld(this.scene, m.map);
    this.lv = 0;
    this.viewLv = 0;
    this.world.setLevel(0);

    const mine = m.pl.find((p) => p.id === this.myId);
    this.x = mine.x; this.z = mine.z; this.y = 0; this.vy = 0;
    this.yaw = -0.9; this.pitch = 0;
    this.hp = 100; this.ammo = 12; this.reserve = 24;
    this.st = 0; this.downT = 0; this.revive = 0; this.reloading = false;
    this.inv = [0, 0, 0]; this.sel = 0; this.selHold = 0; this.bat = 0; this.hl = 0;
    this.fo = 0; this.tv = 0; this.tt = 0;
    this.stam = 100; this.stamLock = false; this.stamDelay = 0;
    this.fl = true; this.sprint = false; this.moving = false; this.grounded = true;
    this.fireCd = 0; this.firing = false;
    this.went = false; this.briefLeft = m.brief;
    this.holdE = false; this.noteOpen = false; this.liftOpen = false; this.mapOpen = false;
    this.time = 0; this.bob = 0; this.shake = 0; this.recoil = 0; this.stepT = 0; this.blackout = 0; this.flashA = 0;
    this.ended = false; this.endLeft = 0;
    this.spec = null;
    this.sendT = 0; this.mapT = 0;
    this.obj = { pw: 0, f2: 0, ob: 0, obn: 0, tk: [], tp: 0 };
    this.radioT = 0;
    this.fx = [];
    this.ghosts = [];
    this.timers = [];
    this.robots = new Map();
    this.pl = new Map();
    this.roster = m.pl;
    this.wasTravel = false;
    this.lastHp = 100;

    for (const p of m.pl) {
      const e = { id: p.id, name: p.name, pf: p.pf, buf: [], flags: 0, hp: 100, rv: 0, speed: 0, px: p.x, pz: p.z, x: p.x, z: p.z, lv: 0, y: 0, hand: 0 };
      if (p.id !== this.myId) {
        e.avatar = createAvatar(p.pf);
        e.tag = makeNameTag(p.name);
        e.avatar.add(e.tag);
        const spot = new THREE.SpotLight(0xdfe8ff, 0, 26, 0.78, 0.8, 1.2);
        spot.position.set(0.2, 1.45, 0.25);
        const tgt = new THREE.Object3D();
        tgt.position.set(0.2, 1.3, 8);
        e.avatar.add(spot, tgt);
        spot.target = tgt;
        e.spot = spot;
        e.avatar.position.set(p.x, 0, p.z);
        this.scene.add(e.avatar);
      }
      this.pl.set(p.id, e);
    }

    // el feneri + silah (kameraya bağlı)
    this.flash = new THREE.SpotLight(0xe6eeff, 0, 42, 1.02, 0.9, 1.0);
    this.flash.position.set(0, 0, 0);
    const ft = new THREE.Object3D();
    ft.position.set(0, 0, -10);
    this.camera.add(this.flash, ft);
    this.flash.target = ft;
    this.gun = new THREE.Group();
    const wp = createGun();
    wp.scale.setScalar(0.8);
    this.gun.add(wp);
    {
      // birinci şahıs kolları: kol, eldiven; silahla birlikte geri teper
      const suitHex = SUITS[(S.profile.suit | 0) % SUITS.length];
      const sleeve = new THREE.MeshStandardMaterial({ color: suitHex, roughness: 0.85 });
      const glove = new THREE.MeshStandardMaterial({ color: 0x101214, roughness: 0.95 });
      const mkFpArm = (hand, elbow) => {
        const dx = elbow[0] - hand[0], dy = elbow[1] - hand[1], dz = elbow[2] - hand[2];
        const len = Math.hypot(dx, dy, dz);
        const grp = new THREE.Group();
        grp.rotation.order = "YXZ";
        grp.rotation.set(-Math.asin(dy / len), Math.atan2(dx, dz), 0);
        grp.position.set((hand[0] + elbow[0]) / 2, (hand[1] + elbow[1]) / 2, (hand[2] + elbow[2]) / 2);
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.038, len, 10), sleeve);
        cyl.rotation.x = Math.PI / 2;
        grp.add(cyl);
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.05, 10), glove);
        cuff.rotation.x = Math.PI / 2;
        cuff.position.z = -len / 2 + 0.06;
        grp.add(cuff);
        this.gun.add(grp);
        const gl = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.07, 0.1), glove);
        gl.position.set(hand[0], hand[1], hand[2]);
        this.gun.add(gl);
      };
      mkFpArm([0, -0.062, 0.024], [0.14, -0.36, 0.5]);
      mkFpArm([0, -0.026, -0.3], [-0.3, -0.34, 0.3]);
    }
    this.muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0x9be8ff, transparent: true, opacity: 0.95 }));
    this.muzzle.position.set(0, 0.005, -0.64);
    this.muzzle.visible = false;
    this.muzzleLight = new THREE.PointLight(0x7fdcff, 0, 9, 2);
    this.muzzleLight.position.set(0, 0, -0.75);
    this.gun.add(this.muzzle, this.muzzleLight);
    this.gun.position.set(0.19, -0.2, -0.38);
    this.camera.add(this.gun);

    this.keys = new Set();
    this.bind();
    this.resize();
    this.initHud();
    this.updateObjective();
  }

  // ---------------------------------------------------------------- girdiler
  bind() {
    this._kd = (e) => this.onKey(e, true);
    this._ku = (e) => this.onKey(e, false);
    this._mm = (e) => {
      if (!S.locked || (this.st === 2 && !this.spec)) return;
      this.yaw -= e.movementX * 0.0022;
      this.pitch = clamp(this.pitch - e.movementY * 0.0022, -1.45, 1.45);
    };
    this._md = (e) => { if (e.button === 0 && S.locked) this.firing = true; };
    this._mu = (e) => { if (e.button === 0) this.firing = false; };
    this._wh = (e) => {
      if (!S.locked || this.st !== 0) return;
      this.selectSlot((this.sel + (e.deltaY > 0 ? 1 : 2)) % 3);
      e.preventDefault();
    };
    this._pl = () => {
      S.locked = document.pointerLockElement === $("view");
      if (!S.locked) { this.firing = false; this.keys.clear(); this.setHold(false); }
      this.syncPause();
    };
    this._rs = () => this.resize();
    this._bl = () => { this.keys.clear(); this.firing = false; this.setHold(false); };
    document.addEventListener("keydown", this._kd);
    document.addEventListener("keyup", this._ku);
    document.addEventListener("mousemove", this._mm);
    document.addEventListener("mousedown", this._md);
    document.addEventListener("mouseup", this._mu);
    document.addEventListener("wheel", this._wh, { passive: false });
    document.addEventListener("pointerlockchange", this._pl);
    window.addEventListener("resize", this._rs);
    window.addEventListener("blur", this._bl);
    $("pause").onclick = () => this.lock();
  }

  lock() {
    snd.init();
    goFullscreen();
    if (this.ended) return;
    const c = $("view");
    try { const p = c.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* */ }
  }

  syncPause() {
    const paused = !S.locked && !this.ended && !S.typing;
    $("pause").classList.toggle("hidden", !paused);
  }

  setHold(on) {
    if (this.holdE !== on) {
      this.holdE = on;
      net.send({ t: "hold", v: on });
    }
  }

  selectSlot(i) {
    if (i === this.sel) return;
    this.sel = i;
    this.selHold = 1.0;
    net.send({ t: "sel", i });
    snd.click();
    this.updateInv();
  }

  later(fn, ms) {
    const id = setTimeout(() => { this.timers = this.timers.filter((x) => x !== id); if (G === this) fn(); }, ms);
    this.timers.push(id);
  }

  onKey(e, down) {
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    const c = e.code;
    if (down) {
      if (c === "Enter") { this.openChat(); e.preventDefault(); return; }
      if (e.repeat) return;
      this.keys.add(c);
      if (!S.locked) return;
      if (this.camOpen) {   // güvenlik kameraları: 1-2-3 kat seçer
        const n = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3, Numpad5: 4 }[c];
        if (n !== undefined) { this.camFloor = n; snd.uiTick(); e.preventDefault(); return; }
        if (c === "Escape" || c === "KeyE") { this.closeCams(); return; }
      }
      if (this.liftOpen) {   // asansör paneli açıkken 1-2-3 kat seçer
        const n = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3, Numpad5: 4 }[c];
        if (n !== undefined) { this.chooseFloor(n); e.preventDefault(); return; }
        if (c === "Escape" || c === "KeyE") { this.closeLift(); return; }
      }
      if (c === "KeyE") {
        if (this.noteOpen) { this.closeNote(); return; }   // not açıkken ikinci E notu kapatır
        if (this.liftOpen) { this.closeLift(); return; }
        if (this.camOpen) { this.closeCams(); return; }
        if (this.st !== 0 || !this.went) return;
        if (this.fo && this.fo[0] === 3) { this.openLift(); return; }
        if (this.fo && this.fo[0] === 9) { this.openCams(); return; }
        net.send({ t: "use" });
        this.setHold(true);
      } else if (c === "KeyF") this.toggleLight();
      else if (c === "KeyR") { net.send({ t: "reload" }); if (this.ammo < 12 && this.reserve > 0) snd.reload(); }
      else if (c === "KeyQ") { if (this.st === 0 && this.went) net.send({ t: "useitem" }); }
      else if (c === "KeyG") { if (this.st === 0 && this.went) net.send({ t: "drop" }); }
      else if (c === "KeyM") this.toggleMap();
      else if (c === "Digit1" || c === "Digit2" || c === "Digit3") { if (this.st === 0) this.selectSlot(Number(c.slice(5)) - 1); }
      else if (c === "Space") {
        if (this.st === 2) this.cycleSpec();
        else this.jump();
      }
      if (["Space", "ArrowUp", "ArrowDown", "Tab"].includes(c)) e.preventDefault();
    } else {
      this.keys.delete(c);
      if (c === "KeyE") this.setHold(false);
    }
  }

  jump() {
    if (this.st !== 0 || !this.went || this.ended || this.tv > 0 || !this.grounded || this.noteOpen || this.liftOpen) return;
    if (this.stam < 10) return;
    this.stam -= 10;
    this.stamDelay = 0.8;
    this.vy = JUMP_V;
    this.grounded = false;
    snd.jump();
  }

  toggleLight() {
    if (this.st !== 0) return;
    if (!this.hl) { toast(t("msg.need_light"), 1800); return; }
    if (this.bat <= 0) { toast(t("msg.bat_dead"), 1800); return; }
    this.fl = !this.fl;
    snd.click();
  }

  toggleMap() {
    this.mapOpen = !this.mapOpen;
    $("bigmap").classList.toggle("hidden", !this.mapOpen);
    if (this.mapOpen) this.paintBig();
  }

  openChat() {
    if (S.typing) return;
    S.typing = true;
    if (document.exitPointerLock) document.exitPointerLock();
    const box = $("chatin");
    box.classList.remove("hidden");
    box.focus();
    $("pause").classList.add("hidden");
    box.onkeydown = (e) => {
      if (e.key === "Enter") {
        const x = box.value.trim();
        if (x) net.send({ t: "chat", x });
        this.closeChat();
      } else if (e.key === "Escape") this.closeChat();
      e.stopPropagation();
    };
  }

  closeChat() {
    const box = $("chatin");
    box.value = "";
    box.classList.add("hidden");
    box.blur();
    S.typing = false;
    this.syncPause();
  }

  showNote(i) {
    const n = tt("story.notes")[i];
    if (!n) return;
    $("note-title").textContent = n.title;
    $("note-text").textContent = n.text;
    $("note-close").textContent = t("prompt.close_note");
    $("note").classList.remove("hidden");
    this.noteOpen = true;
    this.setHold(false);
    snd.pickup();
  }

  closeNote() {
    this.noteOpen = false;
    $("note").classList.add("hidden");
    snd.click();
  }

  openLift() {
    this.liftOpen = true;
    const box = $("lift-btns");
    box.textContent = "";
    $("lift-title").textContent = t("lift.title");
    $("lift-hint").textContent = t("lift.hint");
    for (let i = 0; i < this.map.levels.length; i++) {
      const b = el("button", "btn" + (i === this.lv ? " here" : ""));
      b.appendChild(el("span", "", `${i + 1}  ${t("lift.f" + i)}`));
      if (i === this.lv) b.appendChild(el("span", "", t("lift.here")));
      b.onclick = () => this.chooseFloor(i);
      box.appendChild(b);
    }
    $("lift").classList.remove("hidden");
    snd.click();
  }

  closeLift() {
    this.liftOpen = false;
    $("lift").classList.add("hidden");
  }

  // ---------------------------------------------------------------- güvenlik kameraları
  openCams() {
    this.camOpen = true;
    this.camFloor = this.lv;
    $("cams-title").textContent = t("cams.title");
    $("cams-hint").textContent = t("cams.hint");
    $("cams").classList.remove("hidden");
    snd.bootUp && snd.uiTick();
    this.camCtx = $("cams-cv").getContext("2d");
  }

  closeCams() {
    this.camOpen = false;
    $("cams").classList.add("hidden");
  }

  paintCams(time) {
    const c = this.camCtx, cv = $("cams-cv");
    if (!c) return;
    const W = cv.width, H = cv.height, lvl = this.map.levels[this.camFloor];
    const U = 14, ox = 8, oy = 8;
    c.fillStyle = "#020604"; c.fillRect(0, 0, W, H);
    // kat
    for (let z = 0; z < lvl.rows.length; z++) for (let x = 0; x < lvl.rows[0].length; x++) {
      const ch = lvl.rows[z][x];
      if (ch === "#") continue;
      c.fillStyle = ch === "." || ch === "L" ? "#0c2a18" : "#164a2a";
      c.fillRect(ox + x * U, oy + z * U, U - 1, U - 1);
    }
    // odalar + düşman sayısı
    const rooms = lvl.rooms.map((r) => {
      let n = 0;
      for (const rb of this.robots.values()) {
        if (rb.lv !== this.camFloor) continue;
        const cx = Math.floor(rb.x / CS), cz = Math.floor(rb.z / CS);
        if (cx >= r.r[0] && cx <= r.r[2] && cz >= r.r[1] && cz <= r.r[3]) n++;
      }
      return { r, n };
    });
    c.font = "bold 11px monospace";
    for (const { r, n } of rooms) {
      const x0 = ox + r.r[0] * U, z0 = oy + r.r[1] * U, w = (r.r[2] - r.r[0] + 1) * U, h = (r.r[3] - r.r[1] + 1) * U;
      c.strokeStyle = n ? `rgba(255,70,50,${0.6 + 0.4 * Math.sin(time * 6)})` : "rgba(57,255,106,.45)";
      c.lineWidth = n ? 2 : 1;
      c.strokeRect(x0, z0, w, h);
      if (n) { c.fillStyle = "rgba(255,50,40,.12)"; c.fillRect(x0, z0, w, h); }
      c.fillStyle = n ? "#ff6a5a" : "#39ff6a";
      c.fillText(t("room." + r.k), x0 + 4, z0 + 12, w - 6);
    }
    // robotlar (kırmızı), ekip (renkli)
    for (const rb of this.robots.values()) {
      if (rb.lv !== this.camFloor) continue;
      const px = ox + (rb.x / CS) * U, pz = oy + (rb.z / CS) * U;
      const rr = 3 + (rb.kind >= 2 ? 3 : 0) + 1.5 * Math.sin(time * 8 + rb.id);
      c.fillStyle = "#ff3a2a"; c.shadowColor = "#ff3a2a"; c.shadowBlur = 10;
      c.beginPath(); c.arc(px, pz, rr, 0, 7); c.fill();
      c.shadowBlur = 0;
    }
    for (const p of this.pl.values()) {
      if (p.lv !== this.camFloor || (p.flags & 8)) continue;
      const px = ox + (p.x / CS) * U, pz = oy + (p.z / CS) * U;
      c.fillStyle = p.id === this.myId ? "#ffffff" : "#8fe3ff";
      c.fillRect(px - 3, pz - 3, 6, 6);
    }
    // sağ sütun: oda listesi
    const sx = ox + lvl.rows[0].length * U + 16;
    c.fillStyle = "#39ff6a"; c.font = "bold 13px monospace";
    c.fillText(`${t("cams.floor")} ${FLOOR_LABELS[this.camFloor]}`, sx, 24);
    c.font = "11px monospace";
    rooms.forEach(({ r, n }, i) => {
      const y = 48 + i * 34;
      c.fillStyle = n ? "#ff6a5a" : "#39ff6a";
      c.fillText(t("room." + r.k), sx, y, 190);
      c.fillStyle = n ? "#ff3a2a" : "#2a8a4a";
      c.fillText(n ? t("cams.hostile", { n }) : t("cams.clear"), sx, y + 14);
    });
    // tarama çizgisi + parazit
    const sy = (time * 120) % H;
    c.fillStyle = "rgba(57,255,106,.08)"; c.fillRect(0, sy, W, 18);
    for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(120,255,160,${Math.random() * 0.08})`; c.fillRect(Math.random() * W, Math.random() * H, 30 + Math.random() * 60, 1); }
    $("cams-rec").textContent = `● ${t("cams.rec")}  ${new Date().toTimeString().slice(0, 8)}`;
  }

  chooseFloor(n) {
    if (n === this.lv) { this.closeLift(); return; }
    net.send({ t: "lift", to: n });
    this.closeLift();
  }

  cycleSpec() {
    const alive = [...this.pl.values()].filter((p) => p.id !== this.myId && !(p.flags & 12));
    if (!alive.length) { this.spec = null; return; }
    const idx = alive.findIndex((p) => p.id === this.spec);
    this.spec = alive[(idx + 1) % alive.length].id;
  }

  // ---------------------------------------------------------------- HUD
  initHud() {
    const brief = tt("story.brief");
    $("brief-title").textContent = brief[0];
    const body = $("brief-text");
    body.textContent = "";
    brief.slice(1).forEach((x) => body.appendChild(el("p", "", x)));
    for (const id of ["end", "note", "down", "radio", "banner", "lift", "travel", "bigmap", "cams"]) $(id).classList.add("hidden");
    $("brief").classList.remove("hidden");
    $("chat").classList.add("ingame");
    $("chatin").placeholder = t("ui.chat_game_ph");
    $("pause-title").textContent = t("hud.click_resume");
    $("down-title").textContent = t("hud.down_title");
    $("bigmap-title").textContent = t("map.title");
    $("bigmap-hint").textContent = t("map.hint");
    $("st-text").textContent = t("hud.stamina");
    $("tasks-title").textContent = t("mission.title");
    $("inv-hint").textContent = t("mission.inv_hint");
    $("map-hint").textContent = t("mission.map_hint");
    this._taskKey = "";
    $("btn-tolobby").textContent = t("end.to_lobby");
    $("subs").textContent = "";
    const mates = $("mates");
    mates.textContent = "";
    this.mateEls = new Map();
    for (const p of this.roster) {
      if (p.id === this.myId) continue;
      const row = el("div", "mate");
      const chip = el("span", "chip");
      chip.style.background = hex(SUITS[(p.pf.suit | 0) % SUITS.length]);
      const nm = el("span", "nm", p.name);
      const fl = el("span", "fl", "");
      nm.appendChild(fl);
      const bar = el("div", "bar");
      const fill = el("div", "fill");
      bar.appendChild(fill);
      row.append(chip, nm, bar);
      mates.appendChild(row);
      this.mateEls.set(p.id, { row, fill, fl });
    }
    const mm = $("minimap");
    this.mapCtx = mm.getContext("2d");
    this.MU = 6;
    mm.width = this.world.W * this.MU;
    mm.height = this.world.H * this.MU;
    const big = $("bigmap-cv");
    this.BU = 5;
    big.width = (this.world.W * this.BU + 14) * 3;
    big.height = (this.world.H * this.BU + 24) * 2;
    this.bigCtx = big.getContext("2d");
    this.paintMap();
    this.buildInv();
    this.updateHud();
    const hints = tt("story.hints");
    $("hint").textContent = hints[Math.floor(Math.random() * hints.length)];
    $("pause").classList.remove("hidden");
  }

  buildInv() {
    const box = $("inv");
    box.textContent = "";
    this.slotEls = [];
    $("invwrap").dataset.label = t("mission.inv");
    for (let i = 0; i < 3; i++) {
      const s = el("div", "slot3 empty");
      s.appendChild(el("span", "num", String(i + 1)));
      const ic = el("span", "ic", "");
      const nm = el("span", "nm", t("hud.empty"));
      s.append(ic, nm);
      s.onclick = () => this.selectSlot(i);
      box.appendChild(s);
      this.slotEls.push({ s, ic, nm });
    }
    this.updateInv();
  }

  updateInv() {
    this.slotEls.forEach((o, i) => {
      const code = this.inv[i] | 0;
      o.s.classList.toggle("sel", i === this.sel);
      o.s.classList.toggle("empty", !code);
      o.ic.textContent = code ? ITEM_ICON[code] : "";
      o.ic.style.color = code ? ITEM_COLOR[code] : "";
      o.nm.textContent = code ? t("item." + ICODE_NAME[code]) : t("hud.empty");
    });
  }

  objTarget() {
    const w = this.world;
    const taskPos = (key) => {
      const tk = Object.values(w.tasks).find((x) => x.def.key === key);
      return tk ? { lv: tk.lv, x: tk.def.x, z: tk.def.z } : null;
    };
    const roomPos = (k) => {
      for (let lv = 0; lv < this.map.levels.length; lv++) {
        const r = this.map.levels[lv].rooms.find((q) => q.k === k);
        if (r) return { lv, x: ((r.r[0] + r.r[2] + 1) / 2) * CS, z: ((r.r[1] + r.r[3] + 1) / 2) * CS };
      }
      return null;
    };
    let tg = null;
    switch (this.obj.ob) {
      case 0: tg = this.hl ? taskPos("generator") : roomPos("l0.locker"); break;
      case 1: tg = { lv: 1, ...this.liftPos() }; break;
      case 2: tg = roomPos("l1.cafe"); break;
      case 3: tg = taskPos("console"); break;
      case 4: tg = { lv: 2, ...this.liftPos() }; break;
      case 5: tg = taskPos("download"); break;
      case 6: tg = { lv: 3, ...this.liftPos() }; break;
      case 7: tg = taskPos("relay"); break;
      case 8: tg = { lv: 4, ...this.liftPos() }; break;
      default: tg = taskPos("terminal");
    }
    if (tg && tg.lv !== this.lv) return { lv: this.lv, ...this.liftPos(), viaLift: true };
    return tg;
  }

  liftPos() {
    return { x: (this.map.lift[0] + 0.5) * CS, z: (this.map.lift[1] + 0.5) * CS };
  }

  distText() {
    const tg = this.objTarget();
    if (!tg) return "";
    const d = Math.round(Math.hypot(tg.x - this.x, tg.z - this.z));
    return t(tg.viaLift ? "mission.via_lift" : "mission.meters", { n: d });
  }

  // Sol üstteki görev listesi: biten adımlar işaretli, sıradaki parlak, sonraki iki adım soluk
  updateObjective() {
    const o = this.obj;
    const list = $("tasklist");
    const rows = [];
    if (!this.went) rows.push({ cls: "cur", text: t("hud.brief_count", { n: Math.ceil(this.briefLeft) }) });
    else {
      const steps = tt("steps");
      if (o.ob === 0 && !this.hl) rows.push({ cls: "cur", text: t("mission.light"), dist: true });
      else if (o.ob === 0) rows.push({ cls: "done", text: t("mission.light") });
      if (o.ob > 0) rows.push({ cls: "done", text: steps[o.ob - 1] });
      if (!(o.ob === 0 && !this.hl)) rows.push({ cls: "cur", text: tt("ob")[o.ob].replace("{n}", o.obn), dist: true });
      const from = o.ob === 0 && !this.hl ? 0 : o.ob + 1;
      for (let i = from; i < Math.min(steps.length, from + 2); i++) rows.push({ cls: "next", text: steps[i] });
    }
    const key = JSON.stringify(rows) + (this.went ? this.distText() : "");
    if (key === this._taskKey) return;
    this._taskKey = key;
    list.textContent = "";
    for (const r of rows) {
      const li = el("li", r.cls);
      li.appendChild(el("span", "box", r.cls === "done" ? "✓" : r.cls === "cur" ? "▶" : "○"));
      li.appendChild(el("span", "txt", r.text));
      if (r.dist) { const d = this.distText(); if (d) li.appendChild(el("span", "dist", d)); }
      list.appendChild(li);
    }
  }

  roomName(lv, x, z) {
    const cx = Math.floor(x / CS), cz = Math.floor(z / CS);
    const L = this.map.levels[lv];
    if (!L) return "";
    for (const r of L.rooms) if (cx >= r.r[0] && cx <= r.r[2] && cz >= r.r[1] && cz <= r.r[3]) return t("room." + r.k);
    return "";
  }

  updateHud() {
    $("hp-fill").style.width = Math.max(0, this.hp) + "%";
    $("hp-fill").classList.toggle("low", this.hp <= 30);
    $("hp-text").textContent = String(Math.max(0, Math.round(this.hp)));
    $("st-fill").style.width = Math.round(this.stam) + "%";
    $("st-fill").classList.toggle("low", this.stamLock || this.stam < 25);
    $("ammo").textContent = this.reloading ? t("hud.reloading") : `${this.ammo} / ${this.reserve}`;
    $("ammo-lbl").textContent = t("hud.ammo");
    const b = $("batt");
    b.classList.toggle("hidden", !this.hl);
    b.classList.toggle("low", this.bat < 20);
    $("bat-fill").style.width = Math.round(this.bat) + "%";
    $("bat-text").textContent = `${t("hud.battery")} ${Math.round(this.bat)}%`;
    this.updateInv();
    // görev çubuğu: bulunulan katta ilerleyen görev
    let prog = 0, key = "";
    Object.values(this.world.tasks).forEach((tk) => {
      const d = this.obj.tk[tk.def.id];
      if (tk.lv === this.lv && d && d[0] > 0 && d[0] < 1 && !d[2]) { prog = d[0]; key = tk.def.key; }
    });
    $("tbar").classList.toggle("hidden", !(prog > 0));
    $("tbar-fill").style.width = Math.round(prog * 100) + "%";
    $("tbar-text").textContent = key === "terminal" ? t("hud.wipe") : key ? t("task." + key) : "";
    for (const [id, m] of this.mateEls) {
      const p = this.pl.get(id);
      if (!p) { m.row.classList.add("gone"); continue; }
      m.fill.style.width = Math.max(0, p.hp) + "%";
      m.row.classList.toggle("down", !!(p.flags & 4));
      m.row.classList.toggle("dead", !!(p.flags & 8));
      m.fl.textContent = " " + (FLOOR_LABELS[p.lv] || "");
    }
  }

  // ---------------------------------------------------------------- harita
  paintLevel(ctx, lv, ox, oy, u, labels, fontPx) {
    const L = this.map.levels[lv];
    const grid = this.world.grids[lv];
    const rows = L.rows;
    ctx.fillStyle = "#050607";
    ctx.fillRect(ox, oy, this.world.W * u, this.world.H * u);
    for (let z = 0; z < rows.length; z++) {
      for (let x = 0; x < rows[z].length; x++) {
        const ch = rows[z][x];
        if (ch === "#") continue;
        let col = "#1d242b";
        if (grid.water.has(z * grid.W + x)) col = "#17303f";
        if (ch === "x" || ch === "M" || ch === "r" || ch === "p") col = "#3a3326";
        else if (ch === "c") col = "#5a4a2a";
        else if (ch === "L") col = "#1d6b3a";
        ctx.fillStyle = col;
        ctx.fillRect(ox + x * u, oy + z * u, u, u);
      }
    }
    if (labels) {
      ctx.font = `bold ${fontPx}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const r of L.rooms) {
        if (r.k.endsWith(".lobby")) continue;
        const name = t("room." + r.k);
        const cx = ox + ((r.r[0] + r.r[2] + 1) / 2) * u, cz = oy + ((r.r[1] + r.r[3] + 1) / 2) * u;
        ctx.fillStyle = "#000a";
        const w = ctx.measureText(name).width + 6;
        ctx.fillRect(cx - w / 2, cz - fontPx / 2 - 2, w, fontPx + 4);
        ctx.fillStyle = "#ffd75e";
        ctx.fillText(name, cx, cz);
      }
    }
    for (const d of Object.values(this.world.doors)) {
      if (d.lv !== lv) continue;
      ctx.fillStyle = d.open ? "#39ff6a" : d.locked ? "#ff4a3a" : "#8aa0b0";
      ctx.fillRect(ox + d.cx * u, oy + d.cz * u, u, u);
    }
    const dot = (px, pz, color, r) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(ox + (px / CS) * u, oy + (pz / CS) * u, r, 0, 7);
      ctx.fill();
    };
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `bold ${Math.round(u * 1.5)}px sans-serif`;
    const lp = this.liftPos();
    ctx.fillStyle = "#6dff9a";
    ctx.fillText("↕", ox + (lp.x / CS) * u, oy + (lp.z / CS) * u);
    for (const tk of Object.values(this.world.tasks)) {
      if (tk.lv !== lv) continue;
      const d = this.obj.tk[tk.def.id];
      dot(tk.def.x, tk.def.z, d && d[2] ? "#39ff6a" : "#ff8a3a", u * 0.7);
    }
    // hedef işareti (nabız atar)
    const tg = this.objTarget();
    if (tg && tg.lv === lv) {
      const k = 0.5 + 0.5 * Math.sin(this.time * 5);
      ctx.strokeStyle = `rgba(255,215,94,${0.5 + 0.5 * k})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ox + (tg.x / CS) * u, oy + (tg.z / CS) * u, u * (1.2 + k * 0.9), 0, 7);
      ctx.stroke();
    }
    for (const e of this.pl.values()) {
      if (e.id === this.myId || e.lv !== lv || (e.flags & 8)) continue;
      dot(e.x, e.z, hex(SUITS[(e.pf.suit | 0) % SUITS.length]), u * 0.55);
    }
    if (this.lv === lv) {
      const mx = ox + (this.x / CS) * u, mz = oy + (this.z / CS) * u;
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(mx, mz, u * 0.6, 0, 7); ctx.fill();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(mx, mz);
      ctx.lineTo(mx - Math.sin(this.yaw) * u * 1.8, mz - Math.cos(this.yaw) * u * 1.8);
      ctx.stroke();
    }
  }

  paintMap() {
    this.paintLevel(this.mapCtx, this.viewLv, 0, 0, this.MU, true, 7);
  }

  paintBig() {
    const ctx = this.bigCtx;
    ctx.fillStyle = "#050607";
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    for (let lv = 0; lv < this.map.levels.length; lv++) {
      const ox = (lv % 3) * (this.world.W * this.BU + 14) + 4;
      const oy = Math.floor(lv / 3) * (this.world.H * this.BU + 24) + 20;
      this.paintLevel(ctx, lv, ox, oy, this.BU, true, 8);
      ctx.fillStyle = lv === this.viewLv ? "#ffd75e" : "#8a96a1";
      ctx.font = "bold 14px monospace";
      ctx.textAlign = "left";
      ctx.fillText(t("lift.f" + lv), ox + 4, oy - 6);
    }
  }

  radio(key) {
    const x = tt("story.radio")[key];
    if (!x) return;
    $("radio-text").textContent = x;
    $("radio").classList.remove("hidden");
    this.radioT = 8;
    snd.radio();
  }

  banner(text, ms = 3000) {
    const b = $("banner");
    b.textContent = text;
    b.classList.remove("hidden");
    clearTimeout(this._bt);
    this._bt = setTimeout(() => b.classList.add("hidden"), ms);
  }

  subtitle(name, text, ms = 4500) {
    const box = $("subs");
    const line = el("div", "line");
    line.appendChild(el("b", "", name + ": "));
    line.appendChild(document.createTextNode(text));
    box.appendChild(line);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    this.later(() => line.classList.add("fade"), ms);
    this.later(() => line.remove(), ms + 700);
  }

  // ---------------------------------------------------------------- ağ: anlık görüntü
  onSnapshot(m) {
    const now = performance.now();
    if (m.fs) this.applyFull(m.fs);
    this.handleEvents(m.ev || []);

    for (const a of m.p) {
      const [id, x, z, ry, pit, fl, hp, rv, y, lv, hand] = a;
      const e = this.pl.get(id);
      if (!e) continue;
      e.flags = fl; e.hp = hp; e.rv = rv; e.lv = lv; e.hand = hand;
      if (id !== this.myId) {
        e.buf.push({ t: now, x, z, ry, pitch: pit, y, lv });
        if (e.buf.length > 20) e.buf.shift();
      }
    }
    const seen = new Set();
    for (const a of m.r) {
      const [id, kind, x, z, ry, state, hp, lv] = a;
      seen.add(id);
      let r = this.robots.get(id);
      if (!r) {
        r = { id, kind, obj: createRobot(kind), buf: [], x, z, speed: 0, state, hp, lv };
        r.obj.position.set(x, 0, z);
        this.scene.add(r.obj);
        this.robots.set(id, r);
      }
      r.state = state; r.hp = hp; r.lv = lv;
      r.buf.push({ t: now, x, z, ry, state });
      if (r.buf.length > 12) r.buf.shift();
    }
    for (const [id, r] of this.robots) {
      if (!seen.has(id)) { this.scene.remove(r.obj); this.robots.delete(id); }
    }

    const o = m.o;
    this.obj = o;
    o.tk.forEach((d, i) => this.world.setTask(i, d[0], d[1], d[2]));

    const me = m.me;
    if (me) {
      if (me.fx) { this.x = me.fx[0]; this.z = me.fx[1]; }
      if (me.hp < this.hp - 0.5 && this.st === 0) this.shake = Math.max(this.shake, 0.3);
      this.hp = me.hp;
      this.ammo = me.am; this.reserve = me.rs;
      this.reloading = !!me.rl;
      this.st = me.st; this.downT = me.dt; this.revive = me.rv;
      this.inv = me.inv;
      if (this.selHold <= 0) this.sel = me.sel;
      if (me.hl && !this.hl) this.fl = true;
      this.hl = me.hl; this.bat = me.bat;
      this.fo = me.fo; this.tv = me.tv; this.tt = me.tt;
      if (me.lv !== this.lv) this.lv = me.lv;
      const d = $("down");
      d.classList.toggle("hidden", this.st !== 1);
      if (this.st === 1) {
        $("down-text").textContent = t("hud.down_text", { n: Math.ceil(this.downT) });
        $("down-bar").style.width = Math.round(this.revive * 100) + "%";
        this.closeNote(); this.closeLift(); this.closeCams();
      }
      if (this.st === 2 && this.spec === null) this.cycleSpec();
    }
    this.updateHud();
    this.updateObjective();
  }

  applyFull(fs) {
    fs.d.forEach((d, i) => this.world.setDoor(i, d[0], d[1]));
    fs.c.forEach((c, i) => this.world.setCont(i, c[0], c[1]));
    this.world.syncItems(fs.it);
  }

  dist(x, z) {
    return Math.hypot(x - this.x, z - this.z);
  }

  pan(x, z) {
    const dx = x - this.x, dz = z - this.z;
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    const d = Math.hypot(dx, dz) || 1;
    return clamp((dx * rx + dz * rz) / d, -1, 1);
  }

  nameOf(id) {
    const p = this.pl.get(id);
    return p ? p.name : "?";
  }

  handleEvents(events) {
    for (const ev of events) {
      const k = ev[0];
      if (this.ended && k !== "win" && k !== "lose") continue;
      const me = ev[1] === this.myId;
      if (k === "go") {
        this.went = true;
        $("brief").classList.add("hidden");
        this.banner(t("hud.mission_start"), 2500);
        snd.ambient(true);
      } else if (k === "radio") this.radio(ev[1]);
      else if (k === "dopen") {
        this.world.setDoor(ev[1], ev[2], ev[3]);
        const d = this.world.doors[ev[1]];
        if (d && d.lv === this.lv) snd.door(snd.spatial(this.dist(d.x, d.z), 30), this.pan(d.x, d.z));
      } else if (k === "copen") {
        this.world.setCont(ev[1], 1, ev[3]);
        const c = this.world.conts[ev[1]];
        if (c && c.lv === this.lv) (c.kind === "chest" ? snd.chestOpen : snd.locker).call(snd, snd.spatial(this.dist(c.obj.position.x, c.obj.position.z), 25), this.pan(c.obj.position.x, c.obj.position.z));
      } else if (k === "ctake") this.world.setContLoot(ev[1], 0);
      else if (k === "iadd") this.world.addItem(ev[1], ev[2], ev[3], ev[4], ev[5], ev[6] || 0);
      else if (k === "irem") this.world.removeItem(ev[1]);
      else if (k === "pick") {
        if (ev[1] === this.myId) {
          snd.pickup(); toast(t("item." + ICODE_NAME[ev[2]]), 1500);
          $("invwrap").classList.add("pulse"); this.later(() => $("invwrap").classList.remove("pulse"), 1200);
        }
      } else if (k === "note") {
        if (ev[1] === this.myId) this.showNote(ev[2]);
      } else if (k === "tins") {
        snd.insert();
        const tk = this.world.tasks[ev[1]];
        if (tk && tk.def.key === "generator") this.banner(t("hud.fuse_in", { n: ev[2] }), 2500);
      } else if (k === "tdone") snd.gate();
      else if (k === "power") { snd.powerup(); this.banner(t("hud.power_on"), 3500); }
      else if (k === "alarm") snd.alarm();
      else if (k === "wave") { if (ev[1] === this.lv) this.banner(t("hud.wave"), 2500); }
      else if (k === "hunt") { if (ev[1] === this.lv) snd.sting(); }
      else if (k === "lift") {
        if (ev[1] === this.myId) {
          if (ev[3]) { snd.lift(true); $("travel").classList.add("hidden"); this.flashA = 0.6; this.later(() => this.banner(`${t("hud.floor")} ${FLOOR_LABELS[ev[2]]} · ${t("lift.f" + ev[2]).slice(4)}`, 2600), 300); }
          else { snd.lift(false); $("travel-text").textContent = `${t("lift.title")} → ${t("lift.f" + ev[2])}`; $("travel").classList.remove("hidden"); this.closeLift(); }
        }
      } else if (k === "scare") this.onScare(ev);
      else if (k === "msg") {
        if (me) {
          toast(t("msg." + ev[2]), 2600);
          if (String(ev[2]).startsWith("locked")) {
            const dd = this.world.rattleNear(this.lv, this.x, this.z);
            if (dd) snd.bang(0.5, this.pan(dd.x, dd.z));
          }
        }
      }
      else if (k === "use") { if (me) ev[2] === "battery" ? snd.battery() : snd.heal(); }
      else if (k === "dodge") { if (me) snd.dodge(); }
      else if (k === "bark") this.onBark(ev);
      else if (k === "conv") this.onConv(ev);
      else if (k === "shot") this.onShot(ev);
      else if (k === "hit") {
        const r = this.robots.get(ev[1]);
        if (r) robotHit(r.obj);
      } else if (k === "rdie") this.onRobotDie(ev);
      else if (k === "alert") {
        const r = this.robots.get(ev[1]);
        if (r && r.lv === this.lv) snd.robotAlert(snd.spatial(this.dist(r.x, r.z)), this.pan(r.x, r.z));
      } else if (k === "ratk") {
        const r = this.robots.get(ev[1]);
        if (r && r.lv === this.lv) snd.robotSwing(snd.spatial(this.dist(r.x, r.z), 25), this.pan(r.x, r.z));
      } else if (k === "hurt") {
        if (me) { snd.hurt(); this.shake = 0.35; $("vignette").classList.add("flash"); setTimeout(() => $("vignette").classList.remove("flash"), 220); }
      } else if (k === "down") {
        if (me) { snd.down(); this.firing = false; this.setHold(false); }
        else addChat("", t("hud.team_down", { name: this.nameOf(ev[1]) }), true);
      } else if (k === "dead") addChat("", t("hud.team_dead", { name: this.nameOf(ev[1]) }), true);
      else if (k === "revive") { snd.pickup(); addChat("", t("hud.team_up", { name: this.nameOf(ev[1]) }), true); }
      else if (k === "left") {
        const p = this.pl.get(ev[1]);
        if (p) addChat("", t("hud.team_left", { name: p.name }), true);
        if (p && p.avatar) { this.scene.remove(p.avatar); p.avatar = null; }
        this.pl.delete(ev[1]);
      } else if (k === "win") snd.win();
      else if (k === "lose") snd.lose();
    }
  }

  onScare(ev) {
    const [, kind, lv, x, z] = ev;
    if (lv !== this.lv) return;
    const d = this.dist(x, z);
    if (kind === "lights") { this.blackout = 1.6; snd.lights(); }
    else if (kind === "bang") { snd.bang(snd.spatial(d, 40), this.pan(x, z)); this.shake = Math.max(this.shake, 0.2); }
    else if (kind === "ambush") { snd.sting(); this.shake = Math.max(this.shake, 0.25); }
    else if (kind === "proto") { snd.sting(); this.flashA = 0.35; this.shake = Math.max(this.shake, 0.4); this.blackout = 0.7; }
    else if (kind === "locker" || kind === "corpse") {
      if (d < 12) { snd.jumpscare(); this.shake = 0.7; this.flashA = 0.5; }
      else snd.sting();
    }
  }

  onBark(ev) {
    const [, pid, cat, rnd] = ev;
    const arr = tt("barks." + cat);
    if (!arr || !arr.length) return;
    const text = pick(arr[rnd % arr.length], this.mature);
    const p = this.pl.get(pid);
    if (!p) return;
    this.subtitle(p.name, text, 3500);
    const vol = pid === this.myId ? 1 : (p.lv === this.lv ? clamp(1 - this.dist(p.x, p.z) / 40, 0.2, 1) : 0.12);
    snd.speak(text, pid, vol);
  }

  onConv(ev) {
    const [, typ, idx, who] = ev;
    const conv = (tt("convs." + typ) || [])[idx];
    if (!conv) return;
    let delay = 0;
    for (const [sp, raw] of conv) {
      const text = pick(raw, this.mature);
      const pid = who[sp];
      this.later(() => {
        const p = this.pl.get(pid);
        if (!p || (p.flags & 12)) return;
        this.subtitle(p.name, text, 3800);
        snd.speak(text, pid, 0.85);
      }, delay * 1000);
      delay += Math.max(1.9, text.length * 0.075);
    }
  }

  onShot(ev) {
    const [, pid, hx, hy, hz, , lv] = ev;
    if (lv !== undefined && lv !== this.lv) return;
    let ox, oy, oz;
    if (pid === this.myId) {
      ox = this.x - Math.sin(this.yaw - 0.35) * 0.4; oy = EYE + this.y - 0.2; oz = this.z - Math.cos(this.yaw - 0.35) * 0.4;
      this.flashMuzzle();
      this.recoil = 1;
      if (ev[5] >= 0) { $("cross").classList.add("hit"); setTimeout(() => $("cross").classList.remove("hit"), 120); }
    } else {
      const p = this.pl.get(pid);
      if (!p) return;
      ox = p.x; oy = 1.3; oz = p.z;
      snd.shot(snd.spatial(this.dist(p.x, p.z), 45), this.pan(p.x, p.z));
    }
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(ox, oy, oz), new THREE.Vector3(hx, hy, hz)]);
    const mat = new THREE.LineBasicMaterial({ color: 0x7fe3ff, transparent: true, opacity: 0.9 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), new THREE.MeshBasicMaterial({ color: 0xbff3ff, transparent: true }));
    spark.position.set(hx, hy, hz);
    this.scene.add(spark);
    this.fx.push({ life: 0.16, t: 0, upd: (k) => { mat.opacity = 0.9 * (1 - k); spark.material.opacity = 1 - k; spark.scale.setScalar(1 + k * 2); }, done: () => { this.scene.remove(line); this.scene.remove(spark); geo.dispose(); mat.dispose(); spark.geometry.dispose(); spark.material.dispose(); } });
  }

  flashMuzzle() {
    this.muzzle.visible = true;
    this.muzzleLight.intensity = 6;
    clearTimeout(this._mz);
    this._mz = setTimeout(() => { this.muzzle.visible = false; this.muzzleLight.intensity = 0; }, 60);
  }

  onRobotDie(ev) {
    const [, id, x, z] = ev;
    const r = this.robots.get(id);
    let obj;
    if (r) { obj = r.obj; this.robots.delete(id); } else { obj = createRobot(0); obj.position.set(x, 0, z); this.scene.add(obj); }
    this.ghosts.push({ obj, t: 0, lv: ev[4], id });
    if (ev[4] === this.lv) snd.robotDie(snd.spatial(this.dist(x, z), 40), this.pan(x, z));
    this.deathFx(obj.position.x, obj.position.z, ev[4], (obj.userData && obj.userData.scale) || 1);
  }

  // ölen robotun kıvılcımları ve dumanı: ilk şok, kafa/gövde çarpması, yere düşüş anı ve sonrasında kesik kesik çıtırtı
  deathFx(x, z, lv, sc) {
    const sparkGeo = this._sparkGeo || (this._sparkGeo = new THREE.BoxGeometry(0.03, 0.03, 0.14));
    const sparkMat = this._sparkMat || (this._sparkMat = new THREE.MeshBasicMaterial({ color: 0xffc060 }));
    const smokeGeo = this._smokeGeo || (this._smokeGeo = new THREE.SphereGeometry(0.2, 7, 5));
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    this.scene.add(grp);
    const sparks = [], smoke = [];
    const spawnSpark = (hmin, hmax, power) => {
      if (sparks.length > 70) return;
      const m = new THREE.Mesh(sparkGeo, sparkMat);
      m.position.set((Math.random() - 0.5) * 0.4, (hmin + Math.random() * (hmax - hmin)) * sc, (Math.random() - 0.5) * 0.4);
      const a = Math.random() * 6.283, sp = (0.6 + Math.random() * 2.4) * power;
      m.userData = { vx: Math.cos(a) * sp, vy: (1 + Math.random() * 3) * power, vz: Math.sin(a) * sp, life: 0.35 + Math.random() * 0.6, age: 0 };
      m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      grp.add(m);
      sparks.push(m);
    };
    const spawnSmoke = (h) => {
      if (smoke.length > 12) return;
      const mat = new THREE.MeshBasicMaterial({ color: 0x1c1d1f, transparent: true, opacity: 0.4, depthWrite: false });
      const m = new THREE.Mesh(smokeGeo, mat);
      m.position.set((Math.random() - 0.5) * 0.5, h * sc, (Math.random() - 0.5) * 0.5);
      m.userData = { vy: 0.35 + Math.random() * 0.4, vx: (Math.random() - 0.5) * 0.25, age: 0, life: 1.6 + Math.random() * 0.9 };
      grp.add(m);
      smoke.push(m);
    };
    const burst = (n, a, b, p) => { for (let i = 0; i < n; i++) spawnSpark(a, b, p); };
    burst(22, 0.4, 1.9, 1.15);
    const life = ROBOT_DEATH_LIFE - 0.3;
    let prev = 0, acc = 0, accS = 0, headBurst = false, hit = false;
    this.fx.push({
      life, t: 0,
      upd: (k) => {
        const tt = k * life, dt = Math.max(0, tt - prev);
        prev = tt;
        grp.visible = lv === this.viewLv;
        if (!headBurst && tt > 0.3) { headBurst = true; burst(10, 1.5, 2.0, 0.9); }
        if (!hit && tt > ROBOT_DEATH_IMPACT) { hit = true; burst(18, 0.05, 0.4, 1.3); }
        acc += dt * (tt < 1.5 ? 14 : tt < 3.0 ? 7 * (1 - (tt - 1.5) / 1.5) : 0);
        while (acc >= 1) { acc--; spawnSpark(0.2, tt < 1.4 ? 1.8 : 0.6, 0.8); }
        accS += dt * (tt > 0.4 && tt < 3.2 ? 5 : 0);
        while (accS >= 1) { accS--; spawnSmoke(tt < 1.4 ? 1.6 : 0.5); }
        for (let i = sparks.length - 1; i >= 0; i--) {
          const m = sparks[i], d = m.userData;
          d.age += dt;
          d.vy -= 9.8 * dt;
          m.position.x += d.vx * dt; m.position.y += d.vy * dt; m.position.z += d.vz * dt;
          if (m.position.y < 0.03) { m.position.y = 0.03; d.vy *= -0.3; d.vx *= 0.6; d.vz *= 0.6; }
          m.rotation.x += dt * 9;
          m.scale.setScalar(Math.max(0.01, 1 - d.age / d.life));
          if (d.age >= d.life) { grp.remove(m); sparks.splice(i, 1); }
        }
        for (let i = smoke.length - 1; i >= 0; i--) {
          const m = smoke[i], d = m.userData;
          d.age += dt;
          m.position.y += d.vy * dt; m.position.x += d.vx * dt;
          const u = d.age / d.life;
          m.scale.setScalar(1 + u * 2.6);
          m.material.opacity = 0.4 * (1 - u);
          if (d.age >= d.life) { grp.remove(m); m.material.dispose(); smoke.splice(i, 1); }
        }
      },
      done: () => { this.scene.remove(grp); for (const m of smoke) m.material.dispose(); },
    });
  }

  // ---------------------------------------------------------------- ana döngü
  start() {
    this.last = performance.now();
    const loop = (tm) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (tm - this.last) / 1000);
      this.last = tm;
      try { this.update(dt); } catch (e) { console.error(e); }
      this.renderer.render(this.scene, this.camera);
    };
    this.raf = requestAnimationFrame(loop);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  get grid() { return this.world.grids[this.lv]; }

  moveLocal(dt) {
    const k = this.keys;
    let f = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
    let s = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    const canMove = this.st === 0 && this.went && S.locked && !this.ended && this.tv <= 0;
    this.moving = false;
    this.sprint = false;

    // zıplama fiziği (yerde değilken havada hareket sürer)
    if (!this.grounded || this.vy > 0) {
      this.vy -= GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        this.y = 0; this.vy = 0; this.grounded = true;
        snd.land(this.grid.inWater(this.x, this.z));
      }
    }
    if (!canMove) { this.regen(dt, false); return; }

    let sprinting = false;
    if (f || s) {
      const len = Math.hypot(f, s);
      f /= len; s /= len;
      const wantSprint = (k.has("ShiftLeft") || k.has("ShiftRight")) && f > 0;
      sprinting = wantSprint && this.stam > 0 && !this.stamLock;
      this.sprint = sprinting;
      const sp = sprinting ? SPRINT : WALK;
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      const dx = (fx * f + rx * s) * sp * dt;
      const dz = (fz * f + rz * s) * sp * dt;
      const [nx, nz] = this.grid.slide(this.x, this.z, dx, dz, PLAYER_R);
      this.moving = Math.abs(nx - this.x) + Math.abs(nz - this.z) > 1e-4;
      this.x = nx; this.z = nz;
    }
    this.regen(dt, sprinting && this.moving);
  }

  regen(dt, sprinting) {
    if (sprinting) {
      this.stam = Math.max(0, this.stam - 20 * dt);
      this.stamDelay = 0.9;
      if (this.stam <= 0) this.stamLock = true;
    } else {
      this.stamDelay = Math.max(0, this.stamDelay - dt);
      if (this.stamDelay <= 0) this.stam = Math.min(100, this.stam + (this.moving ? 12 : 22) * dt);
      if (this.stamLock && this.stam >= 30) this.stamLock = false;
    }
  }

  get viewTarget() {
    return this.st === 2 && this.spec !== null ? this.pl.get(this.spec) : null;
  }

  update(dt) {
    this.time += dt;
    const now = performance.now();
    const rt = now - 130;
    if (this.yaw > Math.PI) this.yaw -= Math.PI * 2;
    if (this.yaw < -Math.PI) this.yaw += Math.PI * 2;
    this.selHold = Math.max(0, this.selHold - dt);
    this.blackout = Math.max(0, this.blackout - dt);

    if (!this.went) {
      this.briefLeft = Math.max(0, this.briefLeft - dt);
      $("brief-count").textContent = this.briefLeft > 0 ? t("hud.brief_count", { n: Math.ceil(this.briefLeft) }) : t("hud.starting");
    }

    this.moveLocal(dt);
    if (this.liftOpen && !(this.fo && this.fo[0] === 3)) this.closeLift();
    if (this.camOpen && !(this.fo && this.fo[0] === 9)) this.closeCams();

    // ateş
    this.fireCd = Math.max(0, this.fireCd - dt);
    if (this.firing && this.fireCd <= 0 && this.st === 0 && this.went && S.locked && this.tv <= 0 && !this.noteOpen) {
      if (this.ammo > 0 && !this.reloading) {
        net.send({ t: "shoot", ry: +this.yaw.toFixed(3), p: +this.pitch.toFixed(3) });
        this.fireCd = 0.28;
        this.ammo--;
        snd.shot(0.8, 0.2);
        this.flashMuzzle();
        this.recoil = 1;
      } else if (this.ammo <= 0 && !this.reloading) {
        this.fireCd = 0.3;
        snd.dry();
        if (this.reserve > 0) { net.send({ t: "reload" }); snd.reload(); }
      }
    }

    // sunucuya konum (20 Hz)
    this.sendT -= dt;
    if (this.sendT <= 0) {
      this.sendT = 0.05;
      const lightOn = this.fl && this.hl && this.bat > 0 && this.st !== 2;
      net.send({ t: "inp", x: +this.x.toFixed(2), z: +this.z.toFixed(2), y: +this.y.toFixed(2), ry: +this.yaw.toFixed(3), p: +this.pitch.toFixed(3), fl: lightOn ? 1 : 0, sp: this.sprint ? 1 : 0 });
    }

    // görüntülenen kat (izleyiciyken hedefin katı)
    const vt = this.viewTarget;
    const vlv = vt ? vt.lv : this.lv;
    if (vlv !== this.viewLv || this.world.currentLv !== vlv) {
      this.viewLv = vlv;
      this.world.setLevel(vlv);
      this.paintMap();
    }

    // diğer oyuncular
    for (const e of this.pl.values()) {
      if (e.id === this.myId || !e.avatar) continue;
      const s = sampleBuf(e.buf, rt);
      if (!s) continue;
      const sp = Math.hypot(s.x - e.px, s.z - e.pz) / Math.max(dt, 0.001);
      e.speed = lerp(e.speed, Math.min(sp, 8), 0.25);
      e.px = s.x; e.pz = s.z; e.x = s.x; e.z = s.z;
      const down = !!(e.flags & 12);
      const here = e.lv === this.viewLv && !(e.flags & 16);
      e.avatar.position.x = s.x;
      e.avatar.position.z = s.z;
      e.avatar.rotation.y = s.ry + Math.PI;
      animateAvatar(e.avatar, down ? 0 : e.speed, this.time, s.pitch, down, s.y);
      if (!here) e.avatar.position.y = -100;
      e.avatar.userData.fuse.visible = e.hand === 4 && here;
      e.spot.intensity = (e.flags & 1) && !down && here ? 50 : 0;
      e.tag.visible = !down && here;
    }

    // robotlar
    let nearest = 99, nearestState = 0;
    for (const r of this.robots.values()) {
      const s = sampleBuf(r.buf, rt);
      if (!s) continue;
      const here = r.lv === this.viewLv;
      r.obj.visible = here;
      const sp = Math.hypot(s.x - r.x, s.z - r.z) / Math.max(dt, 0.001);
      r.speed = lerp(r.speed, Math.min(sp, 12), 0.25);
      r.x = s.x; r.z = s.z;
      r.obj.position.set(s.x, 0, s.z);
      r.obj.rotation.y = s.ry;
      const d = here && r.lv === this.lv ? this.dist(r.x, r.z) : 99;
      animateRobot(r.obj, r.state, r.speed, this.time, dt, r.id, d > 15);
      if (here && r.lv === this.lv) {
        if (r.state !== 5 && d < nearest) { nearest = d; nearestState = r.state; }
      }
    }
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i];
      g.t += dt;
      g.obj.visible = g.lv === undefined || g.lv === this.viewLv;
      robotDeathPose(g.obj, g.t, g.id);
      if (g.t > ROBOT_DEATH_LIFE) { this.scene.remove(g.obj); this.ghosts.splice(i, 1); }
    }
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.t += dt;
      f.upd(Math.min(1, f.t / f.life));
      if (f.t >= f.life) { f.done(); this.fx.splice(i, 1); }
    }

    // dünya
    this.world.tick(dt, this.time);
    this.updateCamera(dt);
    if (this.camOpen) this.paintCams(this.time);
    this.world.updateLamps(this.camera.position.x, this.camera.position.z, this.time, this.obj.pw, this.blackout > 0);

    // ses: adımlar (suda şapırtı), kalp atışı
    if (this.moving && this.grounded && this.st === 0) {
      this.stepT -= dt;
      if (this.stepT <= 0) {
        this.stepT = this.sprint ? 0.3 : 0.48;
        if (this.grid.inWater(this.x, this.z)) snd.splash(this.sprint ? 1 : 0.6);
        else snd.footstep(this.sprint);
      }
    } else this.stepT = 0;
    const threat = nearest < 14 ? (1 - nearest / 14) * (nearestState >= 1 ? 1 : 0.55) : 0;
    snd.heartbeat(dt, this.st === 0 && this.went && !this.ended ? threat : 0);
    snd.hold(!this.ended && this.holdE && this.fo && this.fo[0] === 2);

    // HUD
    this.radioT = Math.max(0, this.radioT - dt);
    if (this.radioT === 0) $("radio").classList.add("hidden");
    this.shake = Math.max(0, this.shake - dt);
    this.recoil = Math.max(0, this.recoil - dt * 8);
    this.flashA = Math.max(0, this.flashA - dt * 1.5);
    $("flashfx").style.opacity = String(this.flashA);
    $("travel").classList.toggle("hidden", !(this.tv > 0 && this.st === 0));
    this.updatePrompt();
    this.mapT -= dt;
    if (this.mapT <= 0) {
      this.mapT = 0.12;
      this.paintMap();
      this.updateObjective();
      if (this.mapOpen) this.paintBig();
      const rn = this.roomName(this.viewLv, vt ? vt.x : this.x, vt ? vt.z : this.z);
      $("levelbadge").textContent = `${t("lift.f" + this.viewLv)}${rn ? "  ·  " + rn : ""}`;
    }
    this.fadeChat();
    $("vignette").style.opacity = this.hp < 35 && this.st === 0 ? "1" : "";
    $("tint").classList.toggle("on", this.st === 1);
  }

  updateCamera(dt) {
    const cam = this.camera;
    let x = this.x, z = this.z, yaw = this.yaw, pitch = this.pitch, y = EYE + this.y;
    let flOn = this.fl && this.hl && this.bat > 0;
    const vt = this.viewTarget;
    if (this.st === 2 && vt) {
      const s = sampleBuf(vt.buf, performance.now() - 130);
      if (s) { x = s.x; z = s.z; yaw = s.ry; pitch = s.pitch; y = EYE + s.y; flOn = !!(vt.flags & 1); }
    }
    if (this.st === 0) {
      if (this.moving && this.grounded) this.bob += dt * (this.sprint ? 11 : 7.5);
      y += Math.sin(this.bob) * (this.moving && this.grounded ? (this.sprint ? 0.07 : 0.045) : 0);
    } else if (this.st === 1) {
      y = 0.45;
      flOn = false;
    }
    let sx = 0, sy = 0;
    if (this.shake > 0) { sx = (Math.random() - 0.5) * this.shake * 0.12; sy = (Math.random() - 0.5) * this.shake * 0.12; }
    cam.position.set(x, y, z);
    cam.rotation.set(pitch + sy, yaw + sx, this.st === 1 ? 0.35 : 0);
    let inten = flOn ? 68 : 0;
    if (inten && this.st === 0 && this.bat < 15) inten *= Math.sin(this.time * 31) * Math.sin(this.time * 7.3) > 0.1 ? 0.9 : 0.15;
    if (this.st !== 2 && !this.hl) {   // el feneri yokken: yakın çevreyi gösteren geniş, zayıf bir parıltı
      this.flash.angle = 1.15; this.flash.penumbra = 1; this.flash.distance = 18;
      inten = 14;
    } else { this.flash.angle = 1.02; this.flash.penumbra = 0.9; this.flash.distance = 42; }
    this.ambient.intensity = this.hl ? 0.95 : 1.6;
    this.flash.intensity = this.blackout > 0.9 ? 0 : inten;
    this.gun.visible = this.st === 0;
    this.gun.position.z = -0.38 + this.recoil * 0.07;
    this.gun.rotation.x = this.recoil * 0.08;
  }

  updatePrompt() {
    let text = "";
    const fo = this.fo;
    if (this.noteOpen) text = "";
    else if (this.st === 0 && this.went && fo && !this.liftOpen && !this.camOpen) {
      const k = fo[0];
      if (k === 1) text = t("prompt.revive", { name: this.nameOf(fo[1]) });
      else if (k === 2) {
        const tk = this.world.tasks[fo[1]];
        const key = tk ? tk.def.key : "";
        const need = ITEM_NEED[key];
        if (tk && tk.def.type === "insert") text = fo[3] ? t("prompt.insert", { item: t("item." + need) }) : t("prompt.need", { item: t("item." + need) });
        else if (key === "terminal" && !fo[3]) text = this.hasItem(7) ? t("prompt.terminal_in") : t("prompt.need", { item: t("item.wipekey") });
        else text = t("prompt.hold", { task: t("task." + key) });
      } else if (k === 3) text = t("prompt.lift");
      else if (k === 4) {
        if (fo[3]) text = fo[3] === 99 ? t("msg.locked") : t("prompt.door_locked", { item: t("item." + ICODE_NAME[fo[3]]) });
        else text = fo[2] ? t("prompt.door_close") : t("prompt.door_open");
      } else if (k === 5) text = t("prompt.container");
      else if (k === 8) text = t("prompt.take", { item: t("item." + ICODE_NAME[fo[2]]) });
      else if (k === 9) text = t("prompt.cam");
      else if (k === 6) text = t("prompt.item", { item: t("item." + ICODE_NAME[fo[2]]) });
      else if (k === 7) text = t("prompt.note");
    }
    const p = $("prompt");
    p.textContent = text;
    p.classList.toggle("hidden", !text);
    if (this.st === 2) {
      const tg = this.viewTarget;
      $("spec").textContent = tg ? t("hud.spectating", { name: tg.name }) : t("hud.all_down");
    }
    $("spec").classList.toggle("hidden", this.st !== 2);
  }

  hasItem(code) {
    return this.inv.includes(code);
  }

  fadeChat() {
    if (S.screen !== "game") return;
    const now = Date.now();
    for (const line of $("chatlog").children) {
      const age = now - Number(line.dataset.t || 0);
      line.style.opacity = S.typing ? "1" : age > 9000 ? "0" : "1";
    }
  }

  // ---------------------------------------------------------------- bitiş
  onEnd(m) {
    this.ended = true;
    this.firing = false;
    this.setHold(false);
    for (const id of this.timers) clearTimeout(id);   // bekleyen replik/altyazıları iptal et
    this.timers = [];
    snd.stopAll();
    this.closeNote(); this.closeLift();
    this.mapOpen = false;
    $("bigmap").classList.add("hidden");
    if (document.exitPointerLock) document.exitPointerLock();
    $("pause").classList.add("hidden");
    const [title, text] = m.win ? tt("story.end.win") : tt("story.end.lose");
    $("end-title").textContent = title;
    $("end-title").className = m.win ? "win" : "lose";
    $("end-text").textContent = text;
    const rows = $("end-stats");
    rows.textContent = "";
    const head = el("div", "srow head");
    [t("end.player"), t("end.robots"), t("end.revives"), t("end.status")].forEach((x) => head.appendChild(el("span", "", x)));
    rows.appendChild(head);
    for (const p of m.stats.players) {
      const r = el("div", "srow");
      r.appendChild(el("span", "", p.name));
      r.appendChild(el("span", "", String(p.kills)));
      r.appendChild(el("span", "", String(p.rev)));
      r.appendChild(el("span", "", p.st === "alive" ? t("end.alive") : p.st === "down" ? t("end.down") : t("end.lost")));
      rows.appendChild(r);
    }
    const mins = Math.floor(m.stats.time / 60), secs = m.stats.time % 60;
    $("end-sum").textContent = t("end.summary", { r: m.stats.robots, t: `${mins}:${String(secs).padStart(2, "0")}` });
    this.endLeft = m.back;
    $("end").classList.remove("hidden");
    clearInterval(this._endT);
    const tick = () => { $("end-timer").textContent = t("end.timer", { n: this.endLeft }); };
    this._endT = setInterval(() => { this.endLeft = Math.max(0, this.endLeft - 1); tick(); }, 1000);
    tick();
    const host = S.room && S.room.host === S.myId;
    $("btn-tolobby").classList.toggle("hidden", !host);
    snd.ambient(false);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    clearInterval(this._endT);
    clearTimeout(this._bt);
    for (const id of this.timers) clearTimeout(id);
    this.timers = [];
    document.removeEventListener("keydown", this._kd);
    document.removeEventListener("keyup", this._ku);
    document.removeEventListener("mousemove", this._mm);
    document.removeEventListener("mousedown", this._md);
    document.removeEventListener("mouseup", this._mu);
    document.removeEventListener("wheel", this._wh);
    document.removeEventListener("pointerlockchange", this._pl);
    window.removeEventListener("resize", this._rs);
    window.removeEventListener("blur", this._bl);
    if (document.exitPointerLock) document.exitPointerLock();
    snd.ambient(false);
    snd.hold(false);
    snd.setSpeech(false);
    this.closeChat();
    $("subs").textContent = "";
    $("flashfx").style.opacity = "0";
    for (const id of ["brief", "end", "note", "down", "radio", "banner", "pause", "lift", "travel", "bigmap", "cams"]) $(id).classList.add("hidden");
    disposeScene(this.scene);
    this.scene.clear();
    S.locked = false;
  }
}

// ------------------------------------------------------------------ ses seçici
function initVoicePicker() {
  const sel = $("voice-sel");
  const fill = () => {
    const list = snd.rankVoices(lang());
    const saved = store("wr_voice") || "";
    sel.textContent = "";
    const auto = el("option", "", t("ui.voice_auto"));
    auto.value = "";
    sel.appendChild(auto);
    list.forEach((v) => { const o = el("option", "", `${v.name}${v.localService ? "" : " ☁"}`); o.value = v.name; sel.appendChild(o); });
    sel.value = list.some((v) => v.name === saved) ? saved : "";
    snd.setVoicePref(sel.value);
  };
  fill();
  S.fillVoices = fill;
  if (typeof speechSynthesis !== "undefined") speechSynthesis.onvoiceschanged = fill;
  sel.addEventListener("change", () => {
    store("wr_voice", sel.value);
    snd.setVoicePref(sel.value);
    snd.setSpeech($("voices").checked, lang());
    snd.speak(lang() === "tr" ? "Beni duyabiliyor musun?" : "Can you hear me? Stay close.", 1, 1);
  });
}

// ------------------------------------------------------------------ başlangıç
function init() {
  S.name = store("wr_name") || "";
  S.lang = hasLang(store("wr_lang")) ? store("wr_lang") : ((navigator.language || "").toLowerCase().startsWith("tr") ? "tr" : "en");
  setLang(S.lang);
  $("name").value = S.name;
  S.profile = loadProfile();
  initCustomize();
  refreshTexts();
  wireNet();
  initChrome();
  S.bg = makeBackdrop($("front-bg"));
  show("menu");
  setMenuEnabled(false);
  $("voices").checked = store("wr_voices") !== false;

  $("btn-create").addEventListener("click", createRoom);
  $("btn-join").addEventListener("click", () => joinRoom($("code-in").value));
  $("code-in").addEventListener("keydown", (e) => { if (e.key === "Enter") joinRoom($("code-in").value); });
  $("code-in").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4); });
  $("btn-refresh").addEventListener("click", () => net.send({ t: "list" }));
  $("name").addEventListener("change", () => { myName(); if (S.room) net.send({ t: "profile", pf: S.profile, name: S.name }); });
  $("btn-ready").addEventListener("click", () => {
    const me = S.room && S.room.players.find((p) => p.id === S.myId);
    net.send({ t: "ready", v: !(me && me.rd) });
    snd.click();
  });
  $("btn-start").addEventListener("click", () => { goFullscreen(); net.send({ t: "start" }); });
  $("btn-leave").addEventListener("click", leaveRoom);
  $("btn-tolobby").addEventListener("click", () => net.send({ t: "tolobby" }));
  $("btn-copy").addEventListener("click", async () => {
    const link = `${location.origin}/?room=${S.room ? S.room.code : ""}`;
    try { await navigator.clipboard.writeText(link); toast(t("ui.copied")); } catch (e) { toast(link, 6000); }
  });
  $("vol").addEventListener("input", (e) => snd.setVolume(Number(e.target.value)));
  $("voices").addEventListener("change", (e) => { store("wr_voices", e.target.checked); snd.setSpeech(e.target.checked, lang()); });
  initVoicePicker();
  $("ul-en").addEventListener("click", () => setLocalLang("en"));
  $("ul-tr").addEventListener("click", () => setLocalLang("tr"));
  $("in-en").addEventListener("click", () => setLocalLang("en"));
  $("in-tr").addEventListener("click", () => setLocalLang("tr"));
  $("set-lang").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) sendSettings({ lang: b.dataset.v }); });
  $("set-mature").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) sendSettings({ mature: b.dataset.v === "1" }); });
  $("set-diff").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) sendSettings({ diff: Number(b.dataset.v) }); });
  $("chatin-l").addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") {
      const x = e.target.value.trim();
      if (x) net.send({ t: "chat", x });
      e.target.value = "";
    }
  });

  const q = new URLSearchParams(location.search);
  const code = q.get("room") || q.get("oda");
  if (code && /^[A-Za-z]{4}$/.test(code)) {
    pendingCode = code.toUpperCase();
    $("code-in").value = pendingCode;
  }
  connect();
  runIntro({ snd }).catch(() => {}).finally(() => document.body.classList.add("entered"));
  window.__wr = { S, get G() { return G; }, net };   // hata ayıklama için
}

init();
