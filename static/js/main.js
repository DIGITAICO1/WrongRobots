// WrongRobots istemcisi: menü, karakter özelleştirme, lobi ve 3B oyun.
import * as THREE from "three";
import { Net } from "./net.js";
import { Sound } from "./audio.js";
import { Grid, CS, EYE, WALK, SPRINT, PLAYER_R, clamp, lerp, lerpAngle } from "./shared.js";
import {
  createAvatar, animateAvatar, makeNameTag, createRobot, animateRobot, robotHit, robotDeathPose,
  SUITS, VISORS, PATCHES,
} from "./models.js";
import { buildWorld, updateLamps } from "./world.js";
import { STORY } from "./story.js";

const $ = (id) => document.getElementById(id);
const hex = (c) => "#" + c.toString(16).padStart(6, "0");
const net = new Net();
const snd = new Sound();

const S = { myId: null, room: null, screen: "menu", locked: false, typing: false, profile: null, name: "", minP: 2, maxP: 6 };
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
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove("show"), ms);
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
  return { x: lerp(a.x, b.x, k), z: lerp(a.z, b.z, k), ry: lerpAngle(a.ry, b.ry, k), pitch: lerp(a.pitch || 0, b.pitch || 0, k), state: b.state };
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

// ------------------------------------------------------------------ karakter özelleştirme
const customize = { renderer: null, scene: null, camera: null, avatar: null, raf: 0 };

function loadProfile() {
  const saved = store("wr_profile") || {};
  const rnd = (n) => Math.floor(Math.random() * n);
  return {
    suit: Number.isInteger(saved.suit) ? saved.suit : rnd(SUITS.length),
    visor: Number.isInteger(saved.visor) ? saved.visor : rnd(VISORS.length),
    helmet: Number.isInteger(saved.helmet) ? saved.helmet : 0,
    pack: Number.isInteger(saved.pack) ? saved.pack : 0,
    patch: Number.isInteger(saved.patch) ? saved.patch : 0,
  };
}

function buildSwatches(id, colors, key) {
  const box = $(id);
  box.textContent = "";
  colors.forEach((c, i) => {
    const b = el("button", "sw");
    b.type = "button";
    b.style.background = hex(c);
    b.setAttribute("aria-label", `${key} ${i + 1}`);
    b.addEventListener("click", () => { S.profile[key] = i; onProfileChange(); });
    box.appendChild(b);
  });
}

function buildOptions(id, names, key) {
  const box = $(id);
  box.textContent = "";
  names.forEach((n, i) => {
    const b = el("button", "opt", n);
    b.type = "button";
    b.addEventListener("click", () => { S.profile[key] = i; onProfileChange(); });
    box.appendChild(b);
  });
}

function markSelected() {
  const mark = (id, key) => {
    [...$(id).children].forEach((c, i) => c.classList.toggle("sel", i === S.profile[key]));
  };
  mark("sw-suit", "suit"); mark("sw-visor", "visor"); mark("sw-patch", "patch");
  mark("op-helmet", "helmet"); mark("op-pack", "pack");
}

function onProfileChange() {
  store("wr_profile", S.profile);
  markSelected();
  rebuildPreview();
  if (S.room && S.room.state === "lobby") net.send({ t: "profile", pf: S.profile, name: S.name });
}

function initCustomize() {
  buildSwatches("sw-suit", SUITS, "suit");
  buildSwatches("sw-visor", VISORS, "visor");
  buildSwatches("sw-patch", PATCHES, "patch");
  buildOptions("op-helmet", STORY.helmets, "helmet");
  buildOptions("op-pack", STORY.packs, "pack");
  markSelected();
  try {
    const canvas = $("preview");
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.setSize(canvas.clientWidth || 280, canvas.clientHeight || 340, false);
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(32, (canvas.clientWidth || 280) / (canvas.clientHeight || 340), 0.1, 30);
    cam.position.set(0, 1.25, 4.3);
    cam.lookAt(0, 1.0, 0);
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
    Object.assign(customize, { renderer: r, scene, camera: cam });
    rebuildPreview();
    const loop = () => {
      customize.raf = requestAnimationFrame(loop);
      if (S.screen === "game") return;
      if (customize.avatar) customize.avatar.rotation.y += 0.012;
      r.render(scene, cam);
    };
    loop();
  } catch (e) {
    console.warn("Önizleme başlatılamadı", e);
  }
}

function rebuildPreview() {
  if (!customize.scene) return;
  if (customize.avatar) customize.scene.remove(customize.avatar);
  const av = createAvatar(S.profile);
  av.userData.fuse.visible = false;
  animateAvatar(av, 0, 0, 0, false);
  av.rotation.y = customize.avatar ? customize.avatar.rotation.y : 0.6;
  customize.scene.add(av);
  customize.avatar = av;
}

// ------------------------------------------------------------------ menü ve lobi
function renderIntro() {
  const box = $("intro");
  box.textContent = "";
  box.appendChild(el("p", "tag", STORY.tagline));
  STORY.intro.forEach((t) => box.appendChild(el("p", "", t)));
}

function menuError(msg) {
  const e = $("menu-err");
  e.textContent = msg || "";
}

function myName() {
  const v = $("name").value.trim();
  S.name = v || S.name || "Ekip-" + Math.floor(Math.random() * 900 + 100);
  store("wr_name", S.name);
  return S.name;
}

function renderRooms(rooms) {
  const box = $("room-list");
  box.textContent = "";
  if (!rooms.length) {
    box.appendChild(el("div", "empty", "Şu an açık oda yok. Kendi odanı kur!"));
    return;
  }
  rooms.forEach((r) => {
    const row = el("div", "room-row");
    row.appendChild(el("span", "code", r.code));
    row.appendChild(el("span", "who", `${r.host} · ${r.n}/${S.maxP}`));
    const b = el("button", "btn small", "Katıl");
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
  if (code.length !== 4) { menuError("Oda kodu 4 harfli olmalı."); return; }
  net.send({ t: "join", code, name: myName(), pf: S.profile });
}

function renderLobby() {
  const r = S.room;
  if (!r) return;
  $("lobby-code").textContent = r.code;
  const list = $("lobby-players");
  list.textContent = "";
  for (let i = 0; i < r.max; i++) {
    const p = r.players[i];
    const li = el("li", p ? "slot" : "slot empty");
    if (p) {
      const chip = el("span", "chip");
      chip.style.background = hex(SUITS[(p.pf.suit | 0) % SUITS.length]);
      chip.style.borderColor = hex(VISORS[(p.pf.visor | 0) % VISORS.length]);
      li.appendChild(chip);
      li.appendChild(el("span", "nm", p.name + (p.id === S.myId ? " (sen)" : "")));
      if (p.id === r.host) li.appendChild(el("span", "badge host", "KAPTAN"));
      else li.appendChild(el("span", p.rd ? "badge ok" : "badge", p.rd ? "HAZIR" : "BEKLİYOR"));
    } else {
      li.appendChild(el("span", "nm", "Boş yer"));
    }
    list.appendChild(li);
  }
  const isHost = r.host === S.myId;
  const me = r.players.find((p) => p.id === S.myId);
  $("btn-ready").classList.toggle("hidden", isHost);
  $("btn-ready").textContent = me && me.rd ? "Hazır değilim" : "Hazırım";
  $("btn-start").classList.toggle("hidden", !isHost);
  const others = r.players.filter((p) => p.id !== r.host);
  const allReady = others.every((p) => p.rd);
  const enough = r.players.length >= r.min;
  const btn = $("btn-start");
  btn.disabled = !(enough && allReady);
  let info = "";
  if (!enough) info = `Başlamak için en az ${r.min} oyuncu gerekli.`;
  else if (!allReady) info = "Herkesin hazır olmasını bekle.";
  else info = isHost ? "Hazırsanız görevi başlat." : "Kaptanın başlatmasını bekle.";
  $("lobby-info").textContent = info;
}

function leaveRoom() {
  net.send({ t: "leave" });
  S.room = null;
  show("menu");
  net.send({ t: "list" });
}

// ------------------------------------------------------------------ ağ olayları
function wireNet() {
  net.on("hi", (m) => { S.minP = m.min; S.maxP = m.max; $("conn").textContent = ""; $("conn").classList.add("hidden"); setMenuEnabled(true); net.send({ t: "list" }); autoJoin(); });
  net.on("joined", (m) => { S.myId = m.id; });
  net.on("room", (m) => {
    S.room = m;
    if (m.state === "lobby" && S.screen !== "game") { if (S.screen !== "lobby") show("lobby"); renderLobby(); }
    else if (S.screen === "menu") show("lobby");
  });
  net.on("err", (m) => {
    if (S.screen === "game") toast(m.msg);
    else if (S.screen === "lobby") $("lobby-info").textContent = m.msg;
    else menuError(m.msg);
  });
  net.on("rooms", (m) => renderRooms(m.rooms || []));
  net.on("left", () => {});
  net.on("chat", (m) => { addChat(m.name, m.x); if (S.screen !== "game") snd.click(); });
  net.on("start", (m) => startGame(m));
  net.on("s", (m) => { if (G) G.onSnapshot(m); });
  net.on("end", (m) => { if (G) G.onEnd(m); });
  net.on("back", () => { endGame(); S.room && (S.room.state = "lobby"); show("lobby"); renderLobby(); });
  net.on("_close", () => {
    endGame();
    S.room = null;
    show("menu");
    setMenuEnabled(false);
    $("conn").classList.remove("hidden");
    $("conn").textContent = "Bağlantı koptu. Yeniden bağlanılıyor…";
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
  c.textContent = "Sunucuya bağlanılıyor… (ücretsiz sunucu uyuyorsa ilk açılış yarım dakika sürebilir)";
  try {
    await net.connect();
  } catch (e) {
    c.textContent = "Sunucuya ulaşılamadı. Tekrar deneniyor…";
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
  renderer.toneMappingExposure = 1.15;
  return renderer;
}

function startGame(m) {
  endGame();
  snd.init();
  show("game");
  G = new Game(m);
  G.start();
}

function endGame() {
  if (G) { G.destroy(); G = null; }
}

class Game {
  constructor(m) {
    this.m = m;
    this.myId = m.you;
    this.renderer = getRenderer();
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030405);
    this.scene.fog = new THREE.FogExp2(0x030405, 0.055);
    this.camera = new THREE.PerspectiveCamera(74, 1, 0.05, 90);
    this.camera.rotation.order = "YXZ";
    this.scene.add(this.camera);
    this.scene.add(new THREE.AmbientLight(0x2a3140, 1.3));
    this.grid = new Grid(m.map);
    this.info = m.map;
    this.world = buildWorld(this.scene, m.map);

    // yerel oyuncu durumu (düz sayılar; sunucu bu konumu doğrular)
    const mine = m.pl.find((p) => p.id === this.myId);
    this.x = mine.x; this.z = mine.z;
    this.yaw = -0.9; this.pitch = 0;
    this.hp = 100; this.ammo = 12; this.reserve = 24; this.carry = -1;
    this.st = 0; this.downT = 0; this.revive = 0; this.reloading = false;
    this.fl = true; this.sprint = false; this.moving = false;
    this.fireCd = 0; this.firing = false;
    this.went = false; this.briefLeft = m.brief;
    this.holdE = false; this.noteOpen = 0;
    this.time = 0; this.bob = 0; this.shake = 0; this.recoil = 0;
    this.ended = false; this.endLeft = 0;
    this.nearRobot = 0;
    this.spec = null;
    this.sendT = 0; this.mapT = 0; this.hudT = 0;
    this.obj = { f: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], g: 0, d: 0, tp: 0 };
    this.radioT = 0;
    this.fx = [];
    this.ghosts = [];
    this.robots = new Map();
    this.pl = new Map();
    this.roster = m.pl;
    this.lastEventAlertT = 0;

    for (const p of m.pl) {
      const e = { id: p.id, name: p.name, pf: p.pf, buf: [], flags: 0, hp: 100, rv: 0, speed: 0, px: p.x, pz: p.z, x: p.x, z: p.z };
      if (p.id !== this.myId) {
        e.avatar = createAvatar(p.pf);
        e.tag = makeNameTag(p.name);
        e.avatar.add(e.tag);
        const spot = new THREE.SpotLight(0xdfe8ff, 0, 26, 0.5, 0.6, 1.2);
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
    this.flash = new THREE.SpotLight(0xe6eeff, 55, 34, 0.5, 0.55, 1.1);
    this.flash.position.set(0, 0, 0);
    const ft = new THREE.Object3D();
    ft.position.set(0, 0, -10);
    this.camera.add(this.flash, ft);
    this.flash.target = ft;
    this.gun = new THREE.Group();
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x5c646c, roughness: 0.4, metalness: 0.7 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.42), gunMat);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.07), new THREE.MeshStandardMaterial({ color: 0x1c1f23 }));
    grip.position.set(0, -0.1, 0.12);
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.18), new THREE.MeshStandardMaterial({ color: 0x49d6ff, emissive: 0x49d6ff, emissiveIntensity: 1.6 }));
    core.position.set(0, 0.06, -0.02);
    this.muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0x9be8ff, transparent: true, opacity: 0.95 }));
    this.muzzle.position.set(0, 0, -0.27);
    this.muzzle.visible = false;
    this.muzzleLight = new THREE.PointLight(0x7fdcff, 0, 9, 2);
    this.muzzleLight.position.set(0, 0, -0.4);
    this.gun.add(body, grip, core, this.muzzle, this.muzzleLight);
    this.gun.position.set(0.24, -0.22, -0.5);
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
      if (!S.locked || this.st === 2 && !this.spec) return;
      this.yaw -= e.movementX * 0.0022;
      this.pitch = clamp(this.pitch - e.movementY * 0.0022, -1.45, 1.45);
    };
    this._md = (e) => {
      if (e.button === 0 && S.locked) this.firing = true;
    };
    this._mu = (e) => { if (e.button === 0) this.firing = false; };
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
    document.addEventListener("pointerlockchange", this._pl);
    window.addEventListener("resize", this._rs);
    window.addEventListener("blur", this._bl);
    $("pause").onclick = () => this.lock();
  }

  lock() {
    snd.init();
    if (this.ended) return;
    const c = $("view");
    try { const p = c.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* */ }
  }

  syncPause() {
    const paused = !S.locked && !this.ended && !S.typing && !this.ended;
    $("pause").classList.toggle("hidden", !paused);
  }

  setHold(on) {
    if (this.holdE !== on) {
      this.holdE = on;
      net.send({ t: "hold", v: on });
    }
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
      if (c === "KeyF") { this.fl = !this.fl; snd.click(); }
      else if (c === "KeyR") { net.send({ t: "reload" }); if (this.ammo < 12 && this.reserve > 0) snd.reload(); }
      else if (c === "KeyE") { this.interact(); this.setHold(true); }
      else if (c === "Space" && this.st === 2) this.cycleSpec();
      if (["Space", "ArrowUp", "ArrowDown"].includes(c)) e.preventDefault();
    } else {
      this.keys.delete(c);
      if (c === "KeyE") this.setHold(false);
    }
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
        const t = box.value.trim();
        if (t) net.send({ t: "chat", x: t });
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

  interact() {
    if (this.st !== 0 || !this.went) return;
    // yakındaki not
    for (let i = 0; i < this.info.notes.length; i++) {
      const [nx, nz] = this.info.notes[i];
      if (Math.hypot(nx - this.x, nz - this.z) < 1.9 && !(this.carry >= 0)) { this.showNote(i); }
    }
    net.send({ t: "use" });
  }

  showNote(i) {
    const n = STORY.notes[i];
    if (!n) return;
    $("note-title").textContent = n.title;
    $("note-text").textContent = n.text;
    $("note").classList.remove("hidden");
    this.noteOpen = 14;
    snd.pickup();
  }

  cycleSpec() {
    const alive = [...this.pl.values()].filter((p) => p.id !== this.myId && !(p.flags & 12));
    if (!alive.length) { this.spec = null; return; }
    const idx = alive.findIndex((p) => p.id === this.spec);
    this.spec = alive[(idx + 1) % alive.length].id;
  }

  // ---------------------------------------------------------------- HUD
  initHud() {
    $("brief-title").textContent = STORY.brief[0];
    const body = $("brief-text");
    body.textContent = "";
    STORY.brief.slice(1).forEach((t) => body.appendChild(el("p", "", t)));
    $("brief").classList.remove("hidden");
    $("end").classList.add("hidden");
    $("note").classList.add("hidden");
    $("down").classList.add("hidden");
    $("radio").classList.add("hidden");
    $("banner").classList.add("hidden");
    $("chat").classList.add("ingame");
    const mates = $("mates");
    mates.textContent = "";
    this.mateEls = new Map();
    for (const p of this.roster) {
      if (p.id === this.myId) continue;
      const row = el("div", "mate");
      const chip = el("span", "chip");
      chip.style.background = hex(SUITS[(p.pf.suit | 0) % SUITS.length]);
      const nm = el("span", "nm", p.name);
      const bar = el("div", "bar");
      const fill = el("div", "fill");
      bar.appendChild(fill);
      row.append(chip, nm, bar);
      mates.appendChild(row);
      this.mateEls.set(p.id, { row, fill });
    }
    this.mapCtx = $("minimap").getContext("2d");
    $("minimap").width = this.grid.W * 6;
    $("minimap").height = this.grid.H * 6;
    this.paintMap();
    this.updateHud();
    $("hint").textContent = STORY.hints[Math.floor(Math.random() * STORY.hints.length)];
    $("pause").classList.remove("hidden");
  }

  updateObjective() {
    const o = this.obj;
    let t;
    if (!this.went) t = "Görev brifingi…";
    else if (o.g < 3) {
      t = this.carry >= 0 ? "Sigortayı merkez salondaki jeneratöre götür" : `Sigortaları bul ve jeneratöre tak (${o.g}/3)`;
    } else if (o.tp <= 0) t = "Kuzeydeki geçitten kontrol odasına git. Terminali ele geçir";
    else t = `Terminali koru! Virüs siliniyor %${Math.round(o.tp * 100)}`;
    $("objective").textContent = t;
  }

  updateHud() {
    $("hp-fill").style.width = Math.max(0, this.hp) + "%";
    $("hp-fill").classList.toggle("low", this.hp <= 30);
    $("hp-text").textContent = String(Math.max(0, Math.round(this.hp)));
    $("ammo").textContent = this.reloading ? "ŞARJÖR…" : `${this.ammo} / ${this.reserve}`;
    $("carry").classList.toggle("hidden", this.carry < 0);
    $("tbar").classList.toggle("hidden", !(this.obj.tp > 0 && this.obj.tp < 1));
    $("tbar-fill").style.width = Math.round(this.obj.tp * 100) + "%";
    for (const [id, m] of this.mateEls) {
      const p = this.pl.get(id);
      if (!p) { m.row.classList.add("gone"); continue; }
      m.fill.style.width = Math.max(0, p.hp) + "%";
      m.row.classList.toggle("down", !!(p.flags & 4));
      m.row.classList.toggle("dead", !!(p.flags & 8));
    }
  }

  paintMap() {
    const ctx = this.mapCtx;
    const u = 6;
    ctx.fillStyle = "#050607";
    ctx.fillRect(0, 0, this.grid.W * u, this.grid.H * u);
    for (let z = 0; z < this.grid.H; z++) {
      for (let x = 0; x < this.grid.W; x++) {
        const ch = this.info.rows[z][x];
        if (ch === "#") continue;
        ctx.fillStyle = ch === "x" ? "#3a3326" : "#1b2026";
        if (ch === "D") ctx.fillStyle = this.obj.d ? "#1b2026" : "#8a1f1a";
        ctx.fillRect(x * u, z * u, u, u);
      }
    }
    const dot = (px, pz, color, r = 2.5) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc((px / CS) * u, (pz / CS) * u, r, 0, 7);
      ctx.fill();
    };
    // hedefler
    this.obj.f.forEach((f, i) => { if (f[0] === 0) dot(f[1] || this.info.fuses[i][0], f[2] || this.info.fuses[i][1], "#c8ff3a", 2.2); });
    dot(this.info.gen[0], this.info.gen[1], this.obj.g >= 3 ? "#39ff6a" : "#ff4a3a", 3.4);
    if (this.obj.d) dot(this.info.term[0], this.info.term[1], "#39ff6a", 3.4);
    for (const e of this.pl.values()) {
      if (e.id === this.myId) continue;
      if (e.flags & 8) continue;
      dot(e.x, e.z, hex(SUITS[(e.pf.suit | 0) % SUITS.length]), 2.6);
    }
    // sen: yön okuyla
    const mx = (this.x / CS) * u, mz = (this.z / CS) * u;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(mx, mz, 3, 0, 7);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(mx, mz);
    ctx.lineTo(mx - Math.sin(this.yaw) * 8, mz - Math.cos(this.yaw) * 8);
    ctx.stroke();
  }

  radio(key) {
    const t = STORY.radio[key];
    if (!t) return;
    $("radio-text").textContent = t;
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

  // ---------------------------------------------------------------- ağ: anlık görüntü
  onSnapshot(m) {
    const now = performance.now();
    this.handleEvents(m.ev || []);

    for (const a of m.p) {
      const [id, x, z, ry, pit, fl, hp, rv] = a;
      const e = this.pl.get(id);
      if (!e) continue;
      e.flags = fl; e.hp = hp; e.rv = rv;
      if (id !== this.myId) {
        e.buf.push({ t: now, x, z, ry, pitch: pit });
        if (e.buf.length > 20) e.buf.shift();
      }
    }
    const seen = new Set();
    for (const a of m.r) {
      const [id, kind, x, z, ry, state, hp] = a;
      seen.add(id);
      let r = this.robots.get(id);
      if (!r) {
        r = { id, kind, obj: createRobot(kind), buf: [], x, z, speed: 0, state, hp };
        r.obj.position.set(x, 0, z);
        this.scene.add(r.obj);
        this.robots.set(id, r);
      }
      r.state = state; r.hp = hp;
      r.buf.push({ t: now, x, z, ry, state });
      if (r.buf.length > 12) r.buf.shift();
    }
    for (const [id, r] of this.robots) {
      if (!seen.has(id)) { this.scene.remove(r.obj); this.robots.delete(id); }
    }

    // hedef nesneleri
    const o = m.o;
    this.obj = o;
    o.f.forEach((f, i) => {
      this.world.setFuseVisible(i, f[0] === 0);
      if (f[0] === 0) this.world.setFusePos(i, f[1], f[2]);
    });
    this.world.setSlots(o.g);
    if (o.d && !this.gateOpen) {
      this.gateOpen = true;
      this.grid.openGate();
      this.world.setGateOpen(true);
    }
    this.world.drawTerminal(o.tp, o.d ? ["> KAPI AÇIK", o.tp > 0 ? "> SİLME İŞLEMİ SÜRÜYOR" : "> ELE GEÇİRMEYİ BEKLİYOR", `> %${Math.round(o.tp * 100)}`] : ["> VİRÜS AKTİF", "> TERMİNAL KİLİTLİ", "> JENERATÖR KAPALI"]);

    // ben
    const me = m.me;
    if (me) {
      if (me.fx) { this.x = me.fx[0]; this.z = me.fx[1]; }
      if (me.hp < this.hp - 0.5 && this.st === 0) this.shake = 0.3;
      this.hp = me.hp;
      this.ammo = me.am; this.reserve = me.rs; this.carry = me.cr;
      this.reloading = !!me.rl;
      this.st = me.st; this.downT = me.dt; this.revive = me.rv;
      const d = $("down");
      d.classList.toggle("hidden", this.st !== 1);
      if (this.st === 1) {
        $("down-t").textContent = String(Math.ceil(this.downT));
        $("down-bar").style.width = Math.round(this.revive * 100) + "%";
      }
      if (this.st === 2 && this.spec === null) this.cycleSpec();
    }
    this.updateHud();
    this.updateObjective();
  }

  dist(x, z) {
    return Math.hypot(x - this.x, z - this.z);
  }

  pan(x, z) {
    // kameranın sağına göre sol/sağ
    const dx = x - this.x, dz = z - this.z;
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    const d = Math.hypot(dx, dz) || 1;
    return clamp((dx * rx + dz * rz) / d, -1, 1);
  }

  handleEvents(events) {
    for (const ev of events) {
      const k = ev[0];
      if (k === "go") {
        this.went = true;
        $("brief").classList.add("hidden");
        this.banner("GÖREV BAŞLADI", 2500);
        snd.ambient(true);
      } else if (k === "radio") this.radio(ev[1]);
      else if (k === "ins") {
        snd.insert();
        this.banner(`Sigorta takıldı (${ev[2]}/3)`, 2500);
      } else if (k === "pick") {
        if (ev[1] === "a") { const m = this.world.ammo[ev[2]]; if (m) m.visible = false; }
        if (ev[1] === "m") { const m = this.world.meds[ev[2]]; if (m) m.visible = false; }
        if (ev[3] === this.myId) { snd.pickup(); if (ev[1] === "f") this.banner("Sigortayı aldın: jeneratöre götür", 2500); }
      } else if (k === "gate") { snd.gate(); this.banner("GEÇİT AÇILDI", 3500); }
      else if (k === "alarm") snd.alarm();
      else if (k === "wave") this.banner("Yeni robot dalgası!", 3000);
      else if (k === "shot") this.onShot(ev);
      else if (k === "hit") {
        const r = this.robots.get(ev[1]);
        if (r) robotHit(r.obj);
      } else if (k === "rdie") this.onRobotDie(ev);
      else if (k === "alert") {
        const r = this.robots.get(ev[1]);
        if (r) { const d = this.dist(r.x, r.z); snd.robotAlert(snd.spatial(d), this.pan(r.x, r.z)); }
      } else if (k === "ratk") {
        const r = this.robots.get(ev[1]);
        if (r) { const d = this.dist(r.x, r.z); snd.robotSwing(snd.spatial(d, 25), this.pan(r.x, r.z)); }
      } else if (k === "hurt") {
        if (ev[1] === this.myId) { snd.hurt(); this.shake = 0.35; $("vignette").classList.add("flash"); setTimeout(() => $("vignette").classList.remove("flash"), 220); }
      } else if (k === "down") {
        if (ev[1] === this.myId) { snd.down(); this.firing = false; this.setHold(false); }
        const p = this.pl.get(ev[1]);
        if (p && ev[1] !== this.myId) addChat("", `${p.name} yere düştü!`, true);
      } else if (k === "dead") {
        const p = this.pl.get(ev[1]);
        if (p) addChat("", `${p.name} kaybedildi.`, true);
      } else if (k === "revive") {
        snd.pickup();
        const p = this.pl.get(ev[1]);
        if (p) addChat("", `${p.name} ayağa kalktı.`, true);
      } else if (k === "left") {
        const p = this.pl.get(ev[1]);
        if (p) addChat("", `${p.name} oyundan ayrıldı.`, true);
        if (p && p.avatar) { this.scene.remove(p.avatar); p.avatar = null; }
        this.pl.delete(ev[1]);
      } else if (k === "win") snd.win();
      else if (k === "lose") snd.lose();
    }
  }

  onShot(ev) {
    const [, pid, hx, hy, hz] = ev;
    let ox, oy, oz;
    if (pid === this.myId) {
      const f = this.forward();
      ox = this.x - Math.sin(this.yaw - 0.35) * 0.4 + 0; oy = EYE - 0.2; oz = this.z - Math.cos(this.yaw - 0.35) * 0.4;
      this.flashMuzzle();
      this.recoil = 1;
      if (ev[5] >= 0) { $("cross").classList.add("hit"); setTimeout(() => $("cross").classList.remove("hit"), 120); }
      void f;
    } else {
      const p = this.pl.get(pid);
      if (!p) return;
      ox = p.x; oy = 1.3; oz = p.z;
      const d = this.dist(p.x, p.z);
      snd.shot(snd.spatial(d, 45), this.pan(p.x, p.z));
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

  forward() {
    const cp = Math.cos(this.pitch);
    return [-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp];
  }

  flashMuzzle() {
    this.muzzle.visible = true;
    this.muzzleLight.intensity = 6;
    clearTimeout(this._mz);
    this._mz = setTimeout(() => { this.muzzle.visible = false; this.muzzleLight.intensity = 0; }, 60);
  }

  onRobotDie(ev) {
    const [, id, x, z] = ev;
    let r = this.robots.get(id);
    let obj;
    if (r) { obj = r.obj; this.robots.delete(id); } else { obj = createRobot(0); obj.position.set(x, 0, z); this.scene.add(obj); }
    this.ghosts.push({ obj, t: 0, kind: obj.userData.kind });
    const d = this.dist(x, z);
    snd.robotDie(snd.spatial(d, 40), this.pan(x, z));
  }

  // ---------------------------------------------------------------- ana döngü
  start() {
    this.last = performance.now();
    const loop = (t) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (t - this.last) / 1000);
      this.last = t;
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

  moveLocal(dt) {
    const k = this.keys;
    let f = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
    let s = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    const canMove = this.st === 0 && this.went && S.locked && !this.ended;
    this.moving = false;
    this.sprint = false;
    if (!canMove) return;
    if (f || s) {
      const len = Math.hypot(f, s);
      f /= len; s /= len;
      this.sprint = (k.has("ShiftLeft") || k.has("ShiftRight")) && f > 0;
      const sp = this.sprint ? SPRINT : WALK;
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      const dx = (fx * f + rx * s) * sp * dt;
      const dz = (fz * f + rz * s) * sp * dt;
      const [nx, nz] = this.grid.slide(this.x, this.z, dx, dz, PLAYER_R);
      this.moving = Math.abs(nx - this.x) + Math.abs(nz - this.z) > 1e-4;
      this.x = nx; this.z = nz;
    }
  }

  update(dt) {
    this.time += dt;
    const now = performance.now();
    const rt = now - 130;
    if (this.yaw > Math.PI) this.yaw -= Math.PI * 2;
    if (this.yaw < -Math.PI) this.yaw += Math.PI * 2;

    // brifing geri sayımı (yalnızca görsel; asıl başlangıç "go" olayıyla gelir)
    if (!this.went) {
      this.briefLeft = Math.max(0, this.briefLeft - dt);
      $("brief-count").textContent = this.briefLeft > 0 ? `Görev ${Math.ceil(this.briefLeft)} sn içinde başlıyor` : "Başlıyor…";
    }

    this.moveLocal(dt);

    // ateş
    this.fireCd = Math.max(0, this.fireCd - dt);
    if (this.firing && this.fireCd <= 0 && this.st === 0 && this.went && S.locked) {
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
      net.send({ t: "inp", x: +this.x.toFixed(2), z: +this.z.toFixed(2), ry: +this.yaw.toFixed(3), p: +this.pitch.toFixed(3), fl: this.fl && this.st !== 2 ? 1 : 0, sp: this.sprint ? 1 : 0 });
    }

    // diğer oyuncular
    for (const e of this.pl.values()) {
      if (e.id === this.myId || !e.avatar) continue;
      const s = sampleBuf(e.buf, rt);
      if (!s) continue;
      const sp = Math.hypot(s.x - e.px, s.z - e.pz) / Math.max(dt, 0.001);
      e.speed = lerp(e.speed, Math.min(sp, 8), 0.25);
      e.px = s.x; e.pz = s.z; e.x = s.x; e.z = s.z;
      e.avatar.position.x = s.x;
      e.avatar.position.z = s.z;
      e.avatar.rotation.y = s.ry + Math.PI;
      const down = !!(e.flags & 12);
      animateAvatar(e.avatar, down ? 0 : e.speed, this.time, s.pitch, down);
      e.avatar.userData.fuse.visible = !!(e.flags & 16);
      e.spot.intensity = (e.flags & 1) && !down ? 50 : 0;
      e.tag.visible = !down;
    }

    // robotlar
    let nearest = 99, nearestState = 0;
    for (const r of this.robots.values()) {
      const s = sampleBuf(r.buf, rt);
      if (!s) continue;
      const sp = Math.hypot(s.x - r.x, s.z - r.z) / Math.max(dt, 0.001);
      r.speed = lerp(r.speed, Math.min(sp, 8), 0.25);
      r.x = s.x; r.z = s.z;
      r.obj.position.set(s.x, 0, s.z);
      r.obj.rotation.y = s.ry;
      animateRobot(r.obj, r.state, r.speed, this.time, dt, r.id);
      const d = this.dist(r.x, r.z);
      if (d < nearest) { nearest = d; nearestState = r.state; }
    }
    this.nearRobot = nearest;
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i];
      g.t += dt;
      robotDeathPose(g.obj, g.t / 1.2);
      if (g.t > 1.6) { this.scene.remove(g.obj); this.ghosts.splice(i, 1); }
    }
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.t += dt;
      f.upd(Math.min(1, f.t / f.life));
      if (f.t >= f.life) { f.done(); this.fx.splice(i, 1); }
    }

    // dünya animasyonu
    this.world.fuses.forEach((f, i) => {
      f.obj.rotation.y += dt * 1.5;
      f.obj.position.y = 1.0 + Math.sin(this.time * 2 + i) * 0.08;
    });
    for (const m of this.world.notes) m.rotation.y += dt * 0.4;
    for (const m of this.world.ammo) m.rotation.y += dt;
    for (const m of this.world.meds) m.rotation.y += dt * 0.8;
    if (this.obj.d) this.world.termLight.intensity = 0.9 + Math.sin(this.time * 6) * 0.2;

    // kamera
    this.updateCamera(dt);
    updateLamps(this.world, this.camera.position.x, this.camera.position.z, this.time);

    // ses
    snd.stepTick(dt, this.moving, this.sprint);
    const threat = nearest < 14 ? (1 - nearest / 14) * (nearestState >= 1 ? 1 : 0.55) : 0;
    snd.heartbeat(dt, this.st === 0 && this.went ? threat : 0);

    // HUD
    this.noteOpen = Math.max(0, this.noteOpen - dt);
    if (this.noteOpen === 0) $("note").classList.add("hidden");
    this.radioT = Math.max(0, this.radioT - dt);
    if (this.radioT === 0) $("radio").classList.add("hidden");
    this.shake = Math.max(0, this.shake - dt);
    this.recoil = Math.max(0, this.recoil - dt * 8);
    this.updatePrompt();
    this.mapT -= dt;
    if (this.mapT <= 0) { this.mapT = 0.12; this.paintMap(); }
    this.fadeChat();
    $("vignette").style.opacity = this.hp < 35 && this.st === 0 ? String(0.25 + (35 - this.hp) / 60) : "";
    $("tint").classList.toggle("on", this.st === 1);
  }

  updateCamera(dt) {
    const cam = this.camera;
    let x = this.x, z = this.z, yaw = this.yaw, pitch = this.pitch, y = EYE;
    let flOn = this.fl;
    if (this.st === 2) {
      const t = this.spec !== null ? this.pl.get(this.spec) : null;
      const s = t ? sampleBuf(t.buf, performance.now() - 130) : null;
      if (s) { x = s.x; z = s.z; yaw = s.ry; pitch = s.pitch; flOn = !!(t.flags & 1); }
    }
    if (this.st === 0) {
      if (this.moving) this.bob += dt * (this.sprint ? 11 : 7.5);
      y += Math.sin(this.bob) * (this.moving ? (this.sprint ? 0.07 : 0.045) : 0);
    } else if (this.st === 1) {
      y = 0.45;
      flOn = false;
    }
    let sx = 0, sy = 0;
    if (this.shake > 0) { sx = (Math.random() - 0.5) * this.shake * 0.12; sy = (Math.random() - 0.5) * this.shake * 0.12; }
    cam.position.set(x, y, z);
    cam.rotation.set(pitch + sy, yaw + sx, this.st === 1 ? 0.35 : 0);
    this.flash.intensity = flOn && this.st !== 2 || (this.st === 2 && flOn) ? 55 : 0;
    this.gun.visible = this.st === 0;
    this.gun.position.z = -0.5 + this.recoil * 0.07;
    this.gun.rotation.x = this.recoil * 0.08;
  }

  updatePrompt() {
    let text = "";
    if (this.st === 0 && this.went) {
      const [gx, gz] = this.info.gen;
      const [tx, tz] = this.info.term;
      let downNear = null;
      for (const e of this.pl.values()) {
        if (e.id !== this.myId && (e.flags & 4) && this.dist(e.x, e.z) < 2.6) downNear = e;
      }
      if (downNear) text = `E (basılı tut): ${downNear.name} adlı oyuncuyu diriltmek`;
      else if (this.carry >= 0 && this.dist(gx, gz) < 3.6) text = "E: Sigortayı jeneratöre tak";
      else if (this.carry < 0) {
        this.obj.f.forEach((f, i) => {
          if (f[0] === 0 && Math.hypot(f[1] - this.x, f[2] - this.z) < 2.2) text = "E: Sigortayı al";
        });
      }
      if (!text && this.obj.d && this.dist(tx, tz) < 3.6 && this.obj.tp < 1) text = "E (basılı tut): Terminali ele geçir";
      if (!text) {
        for (let i = 0; i < this.info.notes.length; i++) {
          const [nx, nz] = this.info.notes[i];
          if (Math.hypot(nx - this.x, nz - this.z) < 1.9) text = "E: Notu oku";
        }
      }
    }
    const p = $("prompt");
    p.textContent = text;
    p.classList.toggle("hidden", !text);
    if (this.st === 2) {
      const t = this.spec !== null ? this.pl.get(this.spec) : null;
      $("spec").textContent = t ? `İzleniyor: ${t.name}  (Boşluk: sıradaki)` : "Ekibin tamamı düştü…";
    }
    $("spec").classList.toggle("hidden", this.st !== 2);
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
    if (document.exitPointerLock) document.exitPointerLock();
    $("pause").classList.add("hidden");
    const [title, text] = m.win ? STORY.end.win : STORY.end.lose;
    $("end-title").textContent = title;
    $("end-title").className = m.win ? "win" : "lose";
    $("end-text").textContent = text;
    const rows = $("end-stats");
    rows.textContent = "";
    const head = el("div", "srow head");
    ["Oyuncu", "Robot", "Diriltme", "Durum"].forEach((t) => head.appendChild(el("span", "", t)));
    rows.appendChild(head);
    for (const p of m.stats.players) {
      const r = el("div", "srow");
      r.appendChild(el("span", "", p.name));
      r.appendChild(el("span", "", String(p.kills)));
      r.appendChild(el("span", "", String(p.rev)));
      r.appendChild(el("span", "", p.st === "alive" ? "Hayatta" : p.st === "down" ? "Yaralı" : "Kayıp"));
      rows.appendChild(r);
    }
    const mins = Math.floor(m.stats.time / 60), secs = m.stats.time % 60;
    $("end-sum").textContent = `Toplam ${m.stats.robots} robot etkisiz hale getirildi · Süre ${mins}:${String(secs).padStart(2, "0")}`;
    this.endLeft = m.back;
    $("end").classList.remove("hidden");
    clearInterval(this._endT);
    this._endT = setInterval(() => {
      this.endLeft = Math.max(0, this.endLeft - 1);
      $("end-timer").textContent = `${this.endLeft} sn sonra lobiye dönülüyor`;
    }, 1000);
    $("end-timer").textContent = `${this.endLeft} sn sonra lobiye dönülüyor`;
    const host = S.room && S.room.host === S.myId;
    $("btn-tolobby").classList.toggle("hidden", !host);
    snd.ambient(false);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    clearInterval(this._endT);
    clearTimeout(this._bt);
    document.removeEventListener("keydown", this._kd);
    document.removeEventListener("keyup", this._ku);
    document.removeEventListener("mousemove", this._mm);
    document.removeEventListener("mousedown", this._md);
    document.removeEventListener("mouseup", this._mu);
    document.removeEventListener("pointerlockchange", this._pl);
    window.removeEventListener("resize", this._rs);
    window.removeEventListener("blur", this._bl);
    if (document.exitPointerLock) document.exitPointerLock();
    snd.ambient(false);
    this.closeChat();
    for (const id of ["brief", "end", "note", "down", "radio", "banner", "pause"]) $(id).classList.add("hidden");
    disposeScene(this.scene);
    this.scene.clear();
    S.locked = false;
  }
}

// ------------------------------------------------------------------ başlangıç
function init() {
  S.name = store("wr_name") || "";
  $("name").value = S.name;
  S.profile = loadProfile();
  renderIntro();
  initCustomize();
  wireNet();
  show("menu");
  setMenuEnabled(false);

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
  $("btn-start").addEventListener("click", () => net.send({ t: "start" }));
  $("btn-leave").addEventListener("click", leaveRoom);
  $("btn-tolobby").addEventListener("click", () => net.send({ t: "tolobby" }));
  $("btn-copy").addEventListener("click", async () => {
    const link = `${location.origin}/?oda=${S.room ? S.room.code : ""}`;
    try { await navigator.clipboard.writeText(link); toast("Davet bağlantısı kopyalandı"); } catch (e) { toast(link, 6000); }
  });
  $("vol").addEventListener("input", (e) => snd.setVolume(Number(e.target.value)));
  $("chatin-l").addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") {
      const t = e.target.value.trim();
      if (t) net.send({ t: "chat", x: t });
      e.target.value = "";
    }
  });

  const q = new URLSearchParams(location.search).get("oda");
  if (q && /^[A-Za-z]{4}$/.test(q)) {
    pendingCode = q.toUpperCase();
    $("code-in").value = pendingCode;
  }
  connect();
  window.__wr = { S, get G() { return G; }, net };   // hata ayıklama için
}

init();
