// Ön yüz efektleri: açılış (boot) animasyonu, tam ekran, uygulama kurulumu, arka plan canlandırması.
import * as THREE from "three";
import { t, tt } from "./i18n.js";
import { createRobot, animateRobot } from "./models.js";

const $ = (id) => document.getElementById(id);

// ------------------------------------------------------------------ tam ekran
export function isFullscreen() {
  if (document.fullscreenElement || document.webkitFullscreenElement) return true;
  try {
    return matchMedia("(display-mode: fullscreen)").matches || matchMedia("(display-mode: standalone)").matches;
  } catch (e) { return false; }
}

// Tarayıcılar tam ekranı yalnızca bir tıklama/tuş (kullanıcı hareketi) içinden açtırır.
export function goFullscreen() {
  if (isFullscreen()) return;
  const el = document.documentElement;
  const fn = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!fn) return;
  try {
    const p = fn.call(el, { navigationUI: "hide" });
    if (p && p.catch) p.catch(() => {});
  } catch (e) { /* yoksay */ }
}

export function leaveFullscreen() {
  const fn = document.exitFullscreen || document.webkitExitFullscreen;
  try { if (fn) { const p = fn.call(document); if (p && p.catch) p.catch(() => {}); } } catch (e) { /* */ }
}

export function toggleFullscreen() {
  if (document.fullscreenElement || document.webkitFullscreenElement) leaveFullscreen();
  else goFullscreen();
}

function syncFsButtons() {
  const on = !!(document.fullscreenElement || document.webkitFullscreenElement);
  document.querySelectorAll("[data-fs]").forEach((b) => {
    b.classList.toggle("on", on);
    b.textContent = on ? "⤡" : "⛶";
    b.title = on ? t("ui.exit_fs") : t("ui.fullscreen");
  });
}

let installEvt = null;
export function initChrome() {
  document.addEventListener("fullscreenchange", syncFsButtons);
  document.addEventListener("webkitfullscreenchange", syncFsButtons);
  document.querySelectorAll("[data-fs]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); toggleFullscreen(); }));
  syncFsButtons();

  // F11 yerine oyun içi kısayol: yalnızca menüde (oyunda F el fenerine ait)
  const inst = $("btn-install");
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installEvt = e;
    if (inst && !isFullscreen()) inst.classList.remove("hidden");
  });
  window.addEventListener("appinstalled", () => { installEvt = null; if (inst) inst.classList.add("hidden"); });
  if (inst) {
    inst.addEventListener("click", async () => {
      if (!installEvt) return;
      installEvt.prompt();
      try { await installEvt.userChoice; } catch (e) { /* */ }
      installEvt = null;
      inst.classList.add("hidden");
    });
  }
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
}

// ------------------------------------------------------------------ arka plan: perspektifli ızgara + veri yağmuru
export function makeBackdrop(cv, { rain = true, alpha = 1 } = {}) {
  const c = cv.getContext("2d");
  let W = 0, H = 0, raf = 0, last = 0, off = 0;
  let cols = [];
  const glyphs = "01ABCDEF{}<>/\\|=+*#";

  function resize() {
    const s = 0.55;
    W = cv.width = Math.max(320, Math.floor(innerWidth * s));
    H = cv.height = Math.max(200, Math.floor(innerHeight * s));
    const n = Math.floor(W / 14);
    cols = [];
    for (let i = 0; i < n; i++) cols.push({ y: Math.random() * H, v: 16 + Math.random() * 70, len: 6 + Math.random() * 14, on: Math.random() < 0.28 });
  }

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ts - last) / 1000 || 0.016);
    last = ts;
    off = (off + dt * 0.22) % 1;
    const hy = H * 0.6;
    c.clearRect(0, 0, W, H);
    // ufuk parıltısı
    const g = c.createLinearGradient(0, hy - H * 0.25, 0, hy + 4);
    g.addColorStop(0, "rgba(25,227,255,0)");
    g.addColorStop(1, `rgba(25,227,255,${0.16 * alpha})`);
    c.fillStyle = g;
    c.fillRect(0, hy - H * 0.25, W, H * 0.25 + 4);
    const g2 = c.createRadialGradient(W * 0.5, hy, 0, W * 0.5, hy, W * 0.5);
    g2.addColorStop(0, `rgba(255,74,58,${0.16 * alpha})`);
    g2.addColorStop(1, "rgba(255,74,58,0)");
    c.fillStyle = g2;
    c.fillRect(0, hy - H * 0.3, W, H * 0.6);

    // yer ızgarası
    c.lineWidth = 1;
    for (let k = 0; k < 16; k++) {
      const p = (k + off) / 16;
      const y = hy + (H - hy) * Math.pow(p, 2.3);
      c.strokeStyle = `rgba(25,227,255,${(0.05 + p * 0.32) * alpha})`;
      c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke();
    }
    for (let i = -16; i <= 16; i++) {
      const xb = W / 2 + i * (W / 9);
      c.strokeStyle = `rgba(25,227,255,${(0.14 - Math.abs(i) * 0.004) * alpha})`;
      c.beginPath(); c.moveTo(W / 2 + i * 6, hy); c.lineTo(xb, H); c.stroke();
    }

    // veri yağmuru
    if (rain) {
      c.font = "12px monospace";
      for (let i = 0; i < cols.length; i++) {
        const cl = cols[i];
        if (!cl.on) continue;
        cl.y += cl.v * dt;
        if (cl.y - cl.len * 14 > hy) { cl.y = -Math.random() * 60; cl.v = 16 + Math.random() * 70; }
        for (let j = 0; j < cl.len; j++) {
          const yy = cl.y - j * 14;
          if (yy < 0 || yy > hy) continue;
          const a = (1 - j / cl.len) * 0.5 * alpha;
          c.fillStyle = j === 0 ? `rgba(200,255,255,${a + 0.2})` : `rgba(25,227,255,${a})`;
          c.fillText(glyphs[(i * 7 + j * 3 + Math.floor(ts / 180)) % glyphs.length], i * 14, yy);
        }
      }
    }
  }

  resize();
  window.addEventListener("resize", resize);
  return {
    start() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } },
    stop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } },
  };
}

// ------------------------------------------------------------------ sinematik açılış (2D tuval): karanlık koridor, yaklaşan robot, jumpscare
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// Zaman çizelgesi (tıklamadan itibaren saniye): monitör açılır, sakin koridor, karanlık, kameraya atılan robot, çatlayan lens, kesilme, logo
export const TL = { on: 0.7, dark: 3.6, scare: 4.9, crack: 5.75, cut: 6.7, off: 7.0, logo: 7.4, end: 9.2 };
const ease = (u) => { u = clamp01(u); return u * u * (3 - 2 * u); };
const easeOut = (u) => { u = clamp01(u); return 1 - Math.pow(1 - u, 3); };

export function makeCinematic(cv) {
  const mc = cv.getContext("2d");          // ekran tuvali (oda + monitör)
  const fv = document.createElement("canvas");   // kamera görüntüsü (monitörün içi)
  let c = fv.getContext("2d");
  let W = 0, H = 0, SW = 0, SH = 0, noiseCv = null;
  const EYE = 1.6, HW = 1.7;            // göz yüksekliği, koridor yarı genişliği
  const LAMPS = [2.8, 7.4, 12.0, 16.6]; // tavan lambalarının derinliği
  const ZS = [];
  for (let z = 0.3; z < 24; z *= 1.11) ZS.push(z);
  const st = { t: 0, shake: 0 };

  function resize() {
    const s = Math.min(1, 1280 / Math.max(innerWidth, 1));
    SW = cv.width = Math.max(480, Math.floor(innerWidth * Math.min(s, 0.8)));
    SH = cv.height = Math.max(300, Math.floor(innerHeight * Math.min(s, 0.8)));
    W = fv.width = 640;
    H = fv.height = Math.max(280, Math.min(520, Math.round(640 * SH / SW)));
    noiseCv = document.createElement("canvas");
    noiseCv.width = noiseCv.height = 128;
    const n = noiseCv.getContext("2d");
    const im = n.createImageData(128, 128);
    for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
    n.putImageData(im, 0, 0);
  }

  function cam(t) {
    const sh = st.shake;
    return {
      vx: W * 0.5 + Math.sin(t * 0.7) * 3 + (Math.random() - 0.5) * sh * 26,
      vy: H * 0.46 + Math.sin(t * 0.9) * 2 + (Math.random() - 0.5) * sh * 26,
      f: H * 0.95,
    };
  }
  const P = (cm, x, y, z) => [cm.vx + (x * cm.f) / z, cm.vy - ((y - 0) * cm.f) / z];

  function shade(base, light, red) {
    const r = base[0] * (0.05 + light * 0.9 + red * 1.5);
    const g = base[1] * (0.055 + light * 1.0 + red * 0.18);
    const b = base[2] * (0.06 + light * 1.1 + red * 0.14);
    return `rgb(${Math.min(255, r) | 0},${Math.min(255, g) | 0},${Math.min(255, b) | 0})`;
  }
  function lightAt(z, pw) {
    let l = 0;
    for (let i = 0; i < 4; i++) { const d = (z - LAMPS[i]) / 2.6; l += pw[i] * Math.exp(-d * d); }
    return l;
  }
  const quad = (pts, fill) => {
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.closePath();
    c.fill();
  };

  function corridor(cm, pw, red, t) {
    c.fillStyle = "#020304";
    c.fillRect(0, 0, W, H);
    const zFar = ZS[ZS.length - 1];
    // en uçta kapı
    const fl = lightAt(zFar, pw);
    quad([P(cm, -HW, -EYE, zFar), P(cm, HW, -EYE, zFar), P(cm, HW, 1.6, zFar), P(cm, -HW, 1.6, zFar)], shade([60, 68, 74], fl, red));
    const dd = [P(cm, -0.9, -EYE, zFar), P(cm, 0.9, -EYE, zFar), P(cm, 0.9, 1.0, zFar), P(cm, -0.9, 1.0, zFar)];
    quad(dd, "#010202");
    for (let k = ZS.length - 2; k >= 0; k--) {
      const z0 = ZS[k], z1 = ZS[k + 1];
      const lz = lightAt((z0 + z1) / 2, pw);
      const wall = shade([70, 80, 88], lz, red);
      const floor = shade([54, 58, 60], lz * 1.1, red);
      const ceil = shade([46, 50, 54], lz * 0.7, red);
      quad([P(cm, -HW, -EYE, z0), P(cm, HW, -EYE, z0), P(cm, HW, -EYE, z1), P(cm, -HW, -EYE, z1)], floor);
      quad([P(cm, -HW, 1.6, z0), P(cm, HW, 1.6, z0), P(cm, HW, 1.6, z1), P(cm, -HW, 1.6, z1)], ceil);
      quad([P(cm, -HW, -EYE, z0), P(cm, -HW, 1.6, z0), P(cm, -HW, 1.6, z1), P(cm, -HW, -EYE, z1)], wall);
      quad([P(cm, HW, -EYE, z0), P(cm, HW, 1.6, z0), P(cm, HW, 1.6, z1), P(cm, HW, -EYE, z1)], wall);
    }
    // duvar panel derzleri, borular, kapı çerçeveleri
    c.lineCap = "butt";
    for (let zz = 1.0; zz < 22; zz += 2.0) {
      const lz = lightAt(zz, pw);
      c.strokeStyle = shade([20, 24, 28], lz, red * 0.6);
      c.lineWidth = Math.max(1, cm.f * 0.05 / zz);
      for (const sx of [-1, 1]) { const a = P(cm, sx * HW, -EYE, zz), b = P(cm, sx * HW, 1.6, zz); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
      const a = P(cm, -HW, -EYE, zz), b = P(cm, HW, -EYE, zz);
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
    }
    for (const [y, col, w] of [[0.95, [92, 62, 38], 0.07], [1.25, [62, 70, 78], 0.045], [-0.6, [40, 44, 48], 0.1]]) {
      for (const sx of [-1, 1]) {
        const lw = Math.max(1, (cm.f * w) / 8);
        for (let k = 0; k < ZS.length - 1; k++) {
          const z0 = ZS[k], z1 = ZS[k + 1];
          const a = P(cm, sx * (HW - 0.05), y, z0), b = P(cm, sx * (HW - 0.05), y, z1);
          c.strokeStyle = shade(col, lightAt((z0 + z1) / 2, pw) * 1.2, red);
          c.lineWidth = Math.max(1, (cm.f * w) / z0);
          c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
        }
        void lw;
      }
    }
    for (const [zz, sx] of [[5.2, -1], [9.6, 1], [14.0, -1]]) {
      const lz = lightAt(zz, pw);
      const x = sx * (HW - 0.02);
      quad([P(cm, x, -EYE, zz - 0.8), P(cm, x, 0.9, zz - 0.8), P(cm, x, 0.9, zz + 0.8), P(cm, x, -EYE, zz + 0.8)], shade([18, 20, 22], lz, red * 0.5));
      const led = P(cm, x, 0.55, zz + 0.9);
      const rr = Math.max(1.5, cm.f * 0.05 / zz);
      c.fillStyle = "#ff2a1f";
      c.beginPath(); c.arc(led[0], led[1], rr, 0, 6.3); c.fill();
      glow(led[0], led[1], rr * 7, "255,40,30", 0.55);
    }
    // kan lekeleri ve pençe izleri (sağ duvar)
    for (const [zz, y0, hh] of [[3.9, -0.3, 0.9], [8.2, 0.1, 1.2], [6.0, -0.9, 0.5]]) {
      const x = HW - 0.01;
      const lz = lightAt(zz, pw);
      quad([P(cm, x, y0, zz - 0.25), P(cm, x, y0 + hh, zz - 0.15), P(cm, x, y0 + hh * 0.9, zz + 0.3), P(cm, x, y0 - 0.1, zz + 0.35)], shade([90, 12, 10], lz * 1.3 + 0.1, red));
    }
    c.strokeStyle = "rgba(10,10,10,0.8)";
    for (let i = 0; i < 4; i++) {
      const a = P(cm, -HW + 0.01, 0.2 + i * 0.08, 4.4), b = P(cm, -HW + 0.01, 0.9 + i * 0.05, 5.2);
      c.lineWidth = Math.max(1, cm.f * 0.012 / 4.4);
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
    }
    // su birikintileri: lamba yansıması
    for (const [zz, x, w] of [[3.4, -0.4, 0.9], [6.6, 0.5, 1.1], [10.5, -0.6, 1.0], [13.5, 0.2, 1.2]]) {
      const a = P(cm, x, -EYE + 0.01, zz), b = P(cm, x, -EYE + 0.01, zz + w * 1.4);
      const rx = Math.abs(P(cm, x + w, -EYE, zz)[0] - a[0]);
      const ry = Math.abs(b[1] - a[1]) / 2 + 1;
      c.fillStyle = "rgba(10,18,22,0.85)";
      c.beginPath(); c.ellipse(a[0], (a[1] + b[1]) / 2, rx, ry, 0, 0, 6.3); c.fill();
      const lz = lightAt(zz, pw);
      if (lz > 0.15) { c.fillStyle = `rgba(170,200,220,${Math.min(0.5, lz * 0.4)})`; c.beginPath(); c.ellipse(a[0], (a[1] + b[1]) / 2, rx * 0.6, ry * 0.45, 0, 0, 6.3); c.fill(); }
    }
    // tavan lambaları
    for (let i = 0; i < 4; i++) {
      const z = LAMPS[i];
      const p = pw[i];
      const q = [P(cm, -0.45, 1.58, z - 0.5), P(cm, 0.45, 1.58, z - 0.5), P(cm, 0.45, 1.58, z + 0.5), P(cm, -0.45, 1.58, z + 0.5)];
      quad(q, p > 0.05 ? `rgb(${160 + p * 95 | 0},${190 + p * 65 | 0},${215 + p * 40 | 0})` : "#15191c");
      if (p > 0.05) {
        const m = P(cm, 0, 1.58, z);
        glow(m[0], m[1], cm.f * 0.75 / z * (0.8 + p * 0.6), "190,225,255", 0.35 * p);
      }
    }
  }

  function glow(x, y, r, rgb, a) {
    c.save();
    c.globalCompositeOperation = "lighter";
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`);
    g.addColorStop(0.4, `rgba(${rgb},${a * 0.35})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.restore();
  }

  // uzaktan/yakından görülen robot (ön görünüş), z = derinlik
  function robot(cm, z, lit, red, t, mood) {
    const s = cm.f / z;
    const cx = cm.vx + Math.sin(t * 2.1) * 0.03 * s * (mood > 0 ? 1 : 0);
    const gy = cm.vy + EYE * s;
    const Y = (m) => gy - m * s;
    const X = (m) => cx + m * s;
    const body = shade([46, 52, 58], lit, red);
    const dark = shade([14, 16, 18], lit * 0.6, red * 0.6);
    const por = shade([205, 198, 178], lit * 1.1, red);
    const sw = Math.sin(t * (mood > 1 ? 15 : 6)) * (mood > 0 ? 1 : 0);
    // bacaklar
    for (const sg of [-1, 1]) {
      const a = sg * sw * 0.22;
      c.strokeStyle = body; c.lineWidth = 0.17 * s; c.lineCap = "round";
      c.beginPath(); c.moveTo(X(sg * 0.14), Y(1.0)); c.lineTo(X(sg * 0.16 + a * 0.6), Y(0.52)); c.lineTo(X(sg * 0.14 + a), Y(0.05)); c.stroke();
      c.strokeStyle = dark; c.lineWidth = 0.05 * s;
      c.beginPath(); c.moveTo(X(sg * 0.1), Y(0.98)); c.lineTo(X(sg * 0.1 + a), Y(0.07)); c.stroke();
      c.fillStyle = dark; c.fillRect(X(sg * 0.14 + a) - 0.12 * s, Y(0.07), 0.24 * s, 0.07 * s);
    }
    // kollar: yere kadar sarkan pençeli
    for (const sg of [-1, 1]) {
      const a = -sg * sw * 0.2;
      const hx = sg * (0.5 + (mood > 2 ? 0.45 : 0)), hy = mood > 2 ? 1.6 : 0.2;
      c.strokeStyle = body; c.lineWidth = 0.11 * s; c.lineCap = "round";
      c.beginPath(); c.moveTo(X(sg * 0.36), Y(1.6)); c.lineTo(X(sg * 0.46 + a * 0.5), Y(1.0)); c.lineTo(X(hx + a), Y(hy)); c.stroke();
      c.strokeStyle = shade([150, 150, 140], lit, red); c.lineWidth = 0.02 * s;
      for (let k = -1; k <= 1; k++) { c.beginPath(); c.moveTo(X(hx + a + k * 0.04), Y(hy)); c.lineTo(X(hx + a + k * 0.07), Y(hy - 0.3)); c.stroke(); }
    }
    // gövde
    quad([[X(-0.33), Y(1.0)], [X(0.33), Y(1.0)], [X(0.4), Y(1.7)], [X(-0.4), Y(1.7)]], body);
    quad([[X(-0.1), Y(1.25)], [X(0.18), Y(1.25)], [X(0.18), Y(1.55)], [X(-0.1), Y(1.55)]], "#020202");
    c.strokeStyle = shade([150, 150, 140], lit, red); c.lineWidth = Math.max(1, 0.012 * s);
    for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(X(-0.1), Y(1.3 + k * 0.08)); c.lineTo(X(0.18), Y(1.3 + k * 0.08)); c.stroke(); }
    const coreP = 0.6 + 0.4 * Math.sin(t * 7);
    glow(X(0.04), Y(1.4), 0.22 * s, "255,30,20", 0.5 * coreP);
    // kafa
    c.fillStyle = por;
    c.beginPath(); c.ellipse(X(0), Y(1.92), 0.19 * s, 0.24 * s, 0, 0, 6.3); c.fill();
    c.fillStyle = "#050505";
    for (const sg of [-1, 1]) { c.beginPath(); c.ellipse(X(sg * 0.075), Y(1.96), 0.052 * s, 0.062 * s, 0, 0, 6.3); c.fill(); }
    const jaw = 0.02 + (mood > 1 ? 0.07 + Math.abs(Math.sin(t * 20)) * 0.06 : 0);
    c.fillStyle = "#050404";
    c.beginPath(); c.ellipse(X(0), Y(1.78 - jaw * 0.5), 0.1 * s, (0.03 + jaw) * s, 0, 0, 6.3); c.fill();
    c.fillStyle = shade([230, 225, 205], lit * 1.5, red);
    for (let k = -4; k <= 4; k++) c.fillRect(X(k * 0.02) - 0.005 * s, Y(1.8), 0.01 * s, 0.025 * s);
    // gözler: karanlıkta bile parlar
    const blink = hash(Math.floor(t * 10)) < 0.06 ? 0.15 : 1;
    for (const sg of [-1, 1]) {
      const ex = X(sg * 0.075), ey = Y(1.96);
      glow(ex, ey, 0.34 * s * (sg > 0 ? 1.2 : 1) + 6, "255,30,20", 0.85 * blink);
      c.fillStyle = `rgba(255,${90 + 100 * (1 - blink) | 0},70,${blink})`;
      c.beginPath(); c.ellipse(ex, ey, 0.026 * s + 0.8, 0.026 * s + 0.8, 0, 0, 6.3); c.fill();
    }
  }

  // yakın plan yüz (jumpscare)
  function face(cm, k, t) {
    // k: 0..1.4 büyüme
    const cx = cm.vx + Math.sin(t * 60) * 6 * k, cy = cm.vy - H * 0.04;
    const S = H * (0.55 + k * 0.55);
    // arka kızıl parıltı
    glow(cx, cy, S * 1.8, "255,30,20", 0.55);
    c.fillStyle = "#07090a";
    c.fillRect(0, 0, W, H);
    glow(cx, cy, S * 1.6, "255,40,25", 0.45);
    // kafatası
    const g = c.createRadialGradient(cx - S * 0.2, cy - S * 0.3, S * 0.1, cx, cy, S * 0.9);
    g.addColorStop(0, "#ded7c2"); g.addColorStop(0.6, "#a8a18c"); g.addColorStop(1, "#262219");
    c.fillStyle = g;
    c.beginPath(); c.ellipse(cx, cy, S * 0.55, S * 0.72, 0, 0, 6.3); c.fill();
    // çatlaklar
    c.strokeStyle = "rgba(20,15,10,0.85)"; c.lineWidth = S * 0.012;
    for (const [x0, y0, x1, y1, x2, y2] of [[0.1, -0.7, 0.18, -0.45, 0.08, -0.3], [-0.3, -0.5, -0.38, -0.3, -0.3, -0.12], [0.35, 0.0, 0.42, 0.18, 0.5, 0.3]]) {
      c.beginPath(); c.moveTo(cx + x0 * S, cy + y0 * S); c.lineTo(cx + x1 * S, cy + y1 * S); c.lineTo(cx + x2 * S, cy + y2 * S); c.stroke();
    }
    // göz çukurları ve kızıl gözler
    for (const sg of [-1, 1]) {
      const ex = cx + sg * S * 0.24, ey = cy - S * 0.12;
      c.fillStyle = "#020202";
      c.beginPath(); c.ellipse(ex, ey, S * 0.15, S * 0.19, sg * 0.2, 0, 6.3); c.fill();
      glow(ex, ey, S * 0.5, "255,20,10", 0.9);
      c.fillStyle = "#ff3a28";
      c.beginPath(); c.ellipse(ex, ey, S * (sg > 0 ? 0.095 : 0.07), S * (sg > 0 ? 0.095 : 0.07), 0, 0, 6.3); c.fill();
      c.fillStyle = "#fff0d8";
      c.beginPath(); c.arc(ex, ey, S * 0.022, 0, 6.3); c.fill();
    }
    // burun yarığı
    c.fillStyle = "#0a0707";
    c.beginPath(); c.ellipse(cx, cy + S * 0.14, S * 0.035, S * 0.07, 0, 0, 6.3); c.fill();
    // çene açık: kara ağız, iki sıra diş
    const open = 0.08 + clamp01(k * 1.1) * 0.3 + Math.abs(Math.sin(t * 30)) * 0.05;
    const my = cy + S * 0.33;
    c.fillStyle = "#030202";
    c.beginPath(); c.ellipse(cx, my + open * S * 0.35, S * 0.34, S * (0.07 + open * 0.55), 0, 0, 6.3); c.fill();
    c.fillStyle = "#e9e3cf";
    const n = 11;
    for (let i = 0; i < n; i++) {
      const x = cx + (i - (n - 1) / 2) * S * 0.058;
      const w = S * 0.022;
      const hh = S * (0.07 + 0.03 * Math.sin(i * 1.9));
      const ex = Math.abs(i - (n - 1) / 2) / n;
      c.beginPath(); c.moveTo(x - w, my - S * 0.03 + ex * S * 0.1); c.lineTo(x + w, my - S * 0.03 + ex * S * 0.1); c.lineTo(x, my + hh + ex * S * 0.1); c.fill();
      c.beginPath(); c.moveTo(x - w, my + open * S * 0.7 + S * 0.03 - ex * S * 0.1); c.lineTo(x + w, my + open * S * 0.7 + S * 0.03 - ex * S * 0.1); c.lineTo(x, my + open * S * 0.7 - hh * 0.9 - ex * S * 0.1); c.fill();
    }
    // sarkan teller
    c.strokeStyle = "#050505"; c.lineWidth = S * 0.01;
    for (let i = 0; i < 9; i++) {
      const x = cx + (i - 4) * S * 0.12;
      c.beginPath(); c.moveTo(x, cy - S * 0.7); c.quadraticCurveTo(x + Math.sin(t * 20 + i) * S * 0.05, cy - S * 0.3, x + (i - 4) * S * 0.02, cy + S * 0.2); c.stroke();
    }
  }

  function post(t, strength) {
    // film greni
    c.save();
    c.globalAlpha = 0.07 + strength * 0.2;
    c.globalCompositeOperation = "overlay";
    const ox = (Math.random() * 128) | 0, oy = (Math.random() * 128) | 0;
    const pat = c.createPattern(noiseCv, "repeat");
    c.translate(-ox, -oy);
    c.fillStyle = pat;
    c.fillRect(0, 0, W + 128, H + 128);
    c.restore();
    // vinyet
    const g = c.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.95);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.85)");
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  }

  // ---------------------------------------------------------------- oyundaki gerçek 3D robot (WebGL); başarısız olursa 2D çizime düşer
  let R3 = null;   // null: denenmedi, false: kullanılamıyor
  function r3init() {
    const cvs = document.createElement("canvas");
    const rn = new THREE.WebGLRenderer({ canvas: cvs, antialias: true, alpha: true });
    rn.setClearColor(0x000000, 0);
    rn.setSize(W, H, false);
    const sc = new THREE.Scene();
    const cm = new THREE.PerspectiveCamera(55.6, W / H, 0.05, 60);   // 2B koridorla aynı odak uzaklığı (0.95·H)
    const amb = new THREE.AmbientLight(0xaac0d8, 0.05);
    const key = new THREE.DirectionalLight(0xcfe0ff, 0);
    key.position.set(0.4, 2, 1.5);
    const rim = new THREE.DirectionalLight(0xff3020, 0);
    rim.position.set(0, 1, -1);
    const rb = createRobot(0);
    rb.rotation.y = Math.PI;                 // kameraya doğru bakar
    sc.add(amb, key, rim, rb);
    return { cvs, rn, sc, cm, amb, key, rim, rb, last: 0, off: null };
  }
  function r3draw(tm, z, lit, state, scareU) {
    if (R3 === null) { try { R3 = r3init(); } catch (e) { R3 = false; } }
    if (!R3) return false;
    try {
      const { rn, sc, cm, amb, key, rim, rb } = R3;
      if (R3.w !== W || R3.h !== H) { rn.setSize(W, H, false); cm.aspect = W / H; cm.updateProjectionMatrix(); R3.w = W; R3.h = H; R3.off = null; }
      const dt = Math.min(0.1, Math.max(0.001, tm - R3.last));
      R3.last = tm;
      amb.intensity = 0.04 + lit * 0.9;
      key.intensity = lit * 2.4;
      rim.intensity = scareU >= 0 ? 1.6 : 0;
      if (scareU >= 0) {
        // kameraya atlama: robot hızla yaklaşır, bakış kafaya kilitlenir
        const e = easeOut(scareU / 0.28);
        const zz = 2.1 - 1.15 * e;
        rb.position.set(Math.sin(tm * 41) * 0.015 * e, 0, zz);
        animateRobot(rb, 3, 0, tm, dt, 3, false);
        const u = rb.userData;
        if (u.head) u.head.rotation.z = Math.sin(tm * 47) * 0.14;
        if (u.jaw) u.jaw.rotation.x = 0.9 + Math.abs(Math.sin(tm * 26)) * 0.5;
        if (R3.off !== false) { cm.clearViewOffset(); R3.off = false; }
        cm.position.set(0, 1.6, 0);
        cm.lookAt(0, 1.6 + 0.4 * e, zz);
      } else {
        rb.position.set(0, 0, z);
        animateRobot(rb, state, 0, tm, dt, 3, false);
        if (R3.off !== true) { cm.setViewOffset(W, H, 0, 0.04 * H, W, H); R3.off = true; }
        cm.position.set(0, 1.6, 0);
        cm.lookAt(0, 1.6, 10);
      }
      rn.render(sc, cm);
      c.drawImage(rn.domElement, 0, 0, W, H);
      return true;
    } catch (e) { R3 = false; return false; }
  }
  function disposeR3() { try { if (R3) { R3.rn.dispose(); R3.rn.forceContextLoss && R3.rn.forceContextLoss(); } } catch (e) { /* */ } R3 = false; }

  // ---------------------------------------------------------------- sahne: kamera görüntüsü
  const win = (rt, a, b) => rt >= a && rt < b;

  function lampPower(rt) {
    if (rt < TL.dark) {
      const off = win(rt, 1.55, 1.72) || win(rt, 2.35, 2.52) || win(rt, 2.95, 3.1) || win(rt, 3.3, 3.38) || win(rt, 3.45, 3.5);
      const m = off ? 0.04 : 1;
      const fl = (i, rate) => { const h = hash(Math.floor(rt * rate) + i * 17); return h < 0.2 ? 0.35 : 1; };
      return [0.35 * m, 0.9 * fl(1, 9) * m, 0.65 * m, 0.0];
    }
    // karanlık: sadece kısa şimşek gibi aydınlanmalar
    if (win(rt, 4.08, 4.15) || win(rt, 4.43, 4.5) || win(rt, 4.74, 4.8)) return [0.9, 0.9, 0.7, 0.3];
    return [0, 0, 0, 0];
  }
  function robotZ(rt) {
    if (rt < 1.72) return 0;
    if (rt < 2.52) return 14;
    if (rt < 3.1) return 11;
    if (rt < 3.6) return 8.3;
    if (rt < 4.1) return 7.0;
    if (rt < 4.45) return 5.0;
    if (rt < 4.75) return 3.3;
    return 2.1;
  }

  function hud(t, rt) {
    const fs = Math.round(H * 0.045), pad = Math.round(H * 0.045);
    c.font = `${fs}px ui-monospace, Menlo, Consolas, monospace`;
    c.textBaseline = "top";
    c.fillStyle = "rgba(225,240,232,0.82)";
    c.fillText("CAM 07  B1 CORRIDOR", pad, pad);
    const sec = 17 + Math.max(0, Math.floor(rt));
    c.textAlign = "left";
    c.fillText(`02:${String(sec % 60).padStart(2, "0")}:${String(Math.floor((rt * 100) % 100)).padStart(2, "0")}`, pad, H - pad - fs);
    if (Math.floor(t * 1.7) % 2 === 0) {
      c.fillStyle = "#ff2a22";
      c.beginPath(); c.arc(W - pad - fs * 3.0, pad + fs * 0.5, fs * 0.38, 0, 6.3); c.fill();
      c.fillStyle = "rgba(225,240,232,0.82)";
      c.fillText("REC", W - pad - fs * 2.4, pad);
    }
    c.strokeStyle = "rgba(225,240,232,0.55)";
    c.lineWidth = Math.max(1.5, H * 0.004);
    const L = H * 0.06, m = pad * 0.55;
    for (const [x, y, dx, dy] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]]) {
      c.beginPath(); c.moveTo(x + dx * L, y); c.lineTo(x, y); c.lineTo(x, y + dy * L); c.stroke();
    }
  }

  // lensin üstüne yapışan pençeli eller
  function hands(u, t) {
    const S = H;
    for (const sg of [-1, 1]) {
      const reach = easeOut(u * 2.2);
      const bx = W * 0.5 + sg * W * (0.62 - 0.27 * reach);
      for (let f = 0; f < 4; f++) {
        const y0 = H * (0.18 + f * 0.17) + Math.sin(t * 40 + f) * 2;
        const x1 = W * 0.5 + sg * W * (0.2 + 0.03 * f) * (1.2 - 0.25 * reach);
        c.strokeStyle = "#14171a"; c.lineCap = "round"; c.lineWidth = S * 0.06;
        c.beginPath(); c.moveTo(bx + sg * W * 0.4, y0 + H * 0.15); c.lineTo(x1, y0); c.stroke();
        c.strokeStyle = "#2c3238"; c.lineWidth = S * 0.02;
        c.beginPath(); c.moveTo(bx + sg * W * 0.4, y0 + H * 0.14); c.lineTo(x1, y0 - S * 0.012); c.stroke();
        c.strokeStyle = "#d8d2bd"; c.lineWidth = S * 0.018;
        c.beginPath(); c.moveTo(x1, y0); c.lineTo(x1 - sg * S * 0.06, y0 + S * 0.03); c.stroke();
      }
    }
  }

  // lens çatlağı: darbe noktasından yayılan çizgiler
  function cracks(age) {
    const cx = W * 0.5, cy = H * 0.46;
    const reach = easeOut(age / 0.18);
    c.save();
    c.lineCap = "round";
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.283 + hash(i) * 0.3;
      const len = (0.25 + hash(i + 40) * 0.75) * H * 0.95 * reach;
      let x = cx, y = cy;
      const segs = 7;
      c.beginPath(); c.moveTo(x, y);
      for (let k = 1; k <= segs; k++) {
        const aa = a + (hash(i * 9 + k) - 0.5) * 0.5;
        x += Math.cos(aa) * len / segs; y += Math.sin(aa) * len / segs;
        c.lineTo(x, y);
      }
      c.strokeStyle = "rgba(0,0,0,0.55)"; c.lineWidth = Math.max(2.5, H * 0.007); c.stroke();
      c.strokeStyle = "rgba(235,245,255,0.8)"; c.lineWidth = Math.max(1, H * 0.0028); c.stroke();
    }
    for (let r = 1; r <= 3; r++) {
      c.beginPath();
      for (let i = 0; i <= 20; i++) {
        const a = (i / 20) * 6.283;
        const rr = r * H * 0.11 * reach * (0.8 + hash(i + r * 31) * 0.4);
        const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
        if (i) c.lineTo(px, py); else c.moveTo(px, py);
      }
      c.strokeStyle = "rgba(235,245,255,0.45)"; c.lineWidth = Math.max(1, H * 0.0028); c.stroke();
    }
    c.restore();
  }

  function staticOver(a) {
    c.save();
    c.globalAlpha = Math.min(1, a);
    const pat = c.createPattern(noiseCv, "repeat");
    c.translate(-((Math.random() * 128) | 0), -((Math.random() * 128) | 0));
    c.fillStyle = pat;
    c.fillRect(0, 0, W + 128, H + 128);
    c.restore();
  }

  function scanlines(a) {
    c.fillStyle = `rgba(0,0,0,${a})`;
    for (let y = 0; y < H; y += 3) c.fillRect(0, y, W, 1);
  }

  // kamera görüntüsünü kendi tuvaline çizer; rt: güç düğmesine basıldıktan sonraki saniye
  function feedScene(t, rt) {
    let glitch = 0;
    st.shake = 0;
    if (rt >= TL.scare && rt < TL.cut) {
      // robot lense atlar ve bağırır
      const u = rt - TL.scare;
      st.shake = 1.0 + (rt >= TL.crack ? 0.5 : 0);
      const cm = cam(t);
      const k = Math.min(1.5, 0.35 + easeOut(u / 0.4) * 1.15);
      c.fillStyle = "#07090a";
      c.fillRect(0, 0, W, H);
      glow(W / 2, H * 0.45, H * 1.2, "255,30,20", 0.5);
      if (!r3draw(t, 0, 1.0, 3, u)) {
        face(cm, k, t);
        if (u > 0.3) hands(u - 0.3, t);
      }
      // kızıl flaş ve alarm
      c.fillStyle = `rgba(255,20,10,${0.2 + 0.12 * Math.sin(t * 50)})`;
      c.fillRect(0, 0, W, H);
      if (u < 0.14) { c.fillStyle = `rgba(255,255,255,${1 - u / 0.14})`; c.fillRect(0, 0, W, H); }
      if (rt >= TL.crack) {
        cracks(rt - TL.crack);
        // lensten damlayan kan
        c.fillStyle = "rgba(110,5,5,0.55)";
        c.beginPath(); c.ellipse(W * 0.5, H * 0.46, H * 0.07, H * 0.05, 0, 0, 6.3); c.fill();
        c.fillRect(W * 0.5 - 3, H * 0.46, 6, (rt - TL.crack) * H * 0.35);
      }
      glitch = rt >= TL.crack ? 1.7 : 1.0;
      if (rt > TL.cut - 0.55) staticOver((rt - (TL.cut - 0.55)) / 0.55);
      post(t, 1.4);
      scanlines(0.16);
      return glitch;
    }
    const pw = lampPower(rt);
    const cm = cam(t);
    const z = robotZ(rt);
    corridor(cm, pw, 0, t);
    if (z > 0) {
      const lit = lightAt(z, pw);
      // karanlıkta bile yalnızca gözler seçilsin
      if (!r3draw(t, z, lit, rt > 3.6 ? 1 : 0, -1)) robot(cm, z, lit, 0, t, rt > 3.6 ? 1 : 0);
    }
    // sakin sahnede hafif yeşilimsi kamera tonu
    c.save();
    c.globalCompositeOperation = "multiply";
    c.fillStyle = "rgb(188,226,210)";
    c.fillRect(0, 0, W, H);
    c.restore();
    // ışık sönmeden önce yayın bozulur
    if (win(rt, 1.5, 1.75) || win(rt, 2.3, 2.55) || win(rt, 2.9, 3.15) || win(rt, 3.25, 3.55)) glitch = 0.8;
    if (rt >= TL.dark && rt < TL.scare) { glitch = 0.25 + (hash(Math.floor(t * 12)) < 0.12 ? 0.8 : 0); st.shake = 0.03; }
    if (rt < 0.6) staticOver(0.55 * (1 - rt / 0.6));
    post(t, rt >= TL.dark ? 0.6 : 0.25);
    scanlines(0.14);
    hud(t, rt);
    return glitch;
  }

  // ---------------------------------------------------------------- oda, masa ve monitör
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function zoomAt(rt) {
    const kf = [[0, 0.5, ease], [TL.dark, 0.68, ease], [TL.scare, 0.8, easeOut], [TL.scare + 0.14, 1.06, easeOut], [TL.crack, 1.3, ease], [TL.cut, 1.4, ease]];
    if (rt < 0) return 0.5;
    for (let i = 0; i < kf.length - 1; i++) {
      const [a, va, fn] = kf[i], [b, vb] = kf[i + 1];
      if (rt < b) return va + (vb - va) * fn((rt - a) / (b - a));
    }
    return kf[kf.length - 1][1];
  }

  function powerIcon(t) {
    const cx = SW / 2, cy = SH / 2, r = SH * 0.075;
    const pulse = 0.45 + 0.4 * Math.sin(t * 2.4);
    mc.save();
    mc.lineCap = "round";
    mc.shadowColor = "rgba(255,70,50,0.9)"; mc.shadowBlur = SH * 0.05;
    mc.strokeStyle = `rgba(255,96,78,${0.35 + pulse * 0.55})`;
    mc.lineWidth = SH * 0.012;
    mc.beginPath(); mc.arc(cx, cy, r, -Math.PI / 2 + 0.6, -Math.PI / 2 - 0.6 + Math.PI * 2, false); mc.stroke();
    mc.beginPath(); mc.moveTo(cx, cy - r * 1.25); mc.lineTo(cx, cy - r * 0.2); mc.stroke();
    mc.restore();
  }

  function compose(t, rt) {
    const on = rt >= 0;
    const portrait = SW < SH;
    let s = zoomAt(rt) * (portrait ? 1.45 : 1);
    s += Math.sin(t * 0.6) * 0.004;
    const sh = on && rt >= TL.scare && rt < TL.cut ? 0.012 * SW * (rt >= TL.crack ? 1.4 : 1) : on && rt >= TL.dark && rt < TL.scare ? 0.0015 * SW : 0;
    const shx = (Math.random() - 0.5) * sh * 2, shy = (Math.random() - 0.5) * sh * 2;

    mc.setTransform(1, 0, 0, 1, 0, 0);
    mc.globalAlpha = 1;
    mc.globalCompositeOperation = "source-over";
    mc.fillStyle = "#020304";
    mc.fillRect(0, 0, SW, SH);

    // ekran ışığı: odayı renklendirir
    let glowA = 0, glowRgb = "130,215,190";
    if (on) {
      if (rt < TL.dark) glowA = 0.34 * clamp01(rt / TL.on);
      else if (rt < TL.scare) glowA = 0.07;
      else { glowA = 0.55; glowRgb = "255,50,36"; }
    }

    mc.save();
    mc.translate(SW / 2 + shx, SH * 0.5 - SH * 0.05 * (1 - clamp01((s - 0.5) / 0.5)) + shy);
    mc.scale(s, s);
    mc.translate(-SW / 2, -SH / 2);

    // arka duvar ve masa üzerine düşen ışık
    if (glowA > 0) {
      mc.save();
      mc.globalCompositeOperation = "lighter";
      const g = mc.createRadialGradient(SW / 2, SH / 2, SH * 0.2, SW / 2, SH / 2, SW * 1.05);
      g.addColorStop(0, `rgba(${glowRgb},${glowA})`);
      g.addColorStop(1, `rgba(${glowRgb},0)`);
      mc.fillStyle = g;
      mc.fillRect(-SW * 2, -SH * 2, SW * 5, SH * 5);
      mc.restore();
    }
    // masa
    const dy = SH * 1.13;
    const dg = mc.createLinearGradient(0, dy, 0, dy + SH * 1.2);
    dg.addColorStop(0, "#0d0f10"); dg.addColorStop(1, "#030404");
    mc.fillStyle = dg;
    mc.fillRect(-SW * 2, dy, SW * 5, SH * 3);
    mc.fillStyle = `rgba(${glowRgb},${0.08 + glowA * 0.3})`;
    mc.fillRect(-SW * 2, dy, SW * 5, Math.max(1, SH * 0.004));
    // klavye
    mc.fillStyle = "#08090a";
    mc.beginPath(); mc.moveTo(SW * 0.2, dy + SH * 0.1); mc.lineTo(SW * 0.8, dy + SH * 0.1); mc.lineTo(SW * 0.86, dy + SH * 0.3); mc.lineTo(SW * 0.14, dy + SH * 0.3); mc.closePath(); mc.fill();
    mc.fillStyle = `rgba(${glowRgb},${0.05 + glowA * 0.25})`;
    for (let r = 0; r < 4; r++) for (let k = 0; k < 18; k++) {
      const u0 = 0.22 + k * 0.032 - r * 0.004, y0 = dy + SH * (0.12 + r * 0.045);
      mc.fillRect(SW * u0, y0, SW * 0.026, SH * 0.028);
    }
    // kupa ve buhar
    mc.fillStyle = "#15181a";
    rr(mc, SW * 1.13, dy - SH * 0.09, SW * 0.06, SH * 0.1, SW * 0.008); mc.fill();
    mc.strokeStyle = "rgba(180,190,195,0.12)"; mc.lineWidth = SH * 0.006;
    for (let k = 0; k < 2; k++) {
      mc.beginPath();
      const x0 = SW * (1.15 + k * 0.02);
      mc.moveTo(x0, dy - SH * 0.1);
      mc.bezierCurveTo(x0 + Math.sin(t + k) * SW * 0.01, dy - SH * 0.16, x0 - Math.sin(t * 1.3 + k) * SW * 0.012, dy - SH * 0.22, x0 + Math.sin(t * 0.8) * SW * 0.01, dy - SH * 0.28);
      mc.stroke();
    }
    // monitör ayağı ve çerçevesi
    mc.fillStyle = "#0a0b0c";
    mc.fillRect(SW * 0.45, SH * 1.0, SW * 0.1, SH * 0.14);
    mc.beginPath(); mc.ellipse(SW / 2, dy, SW * 0.14, SH * 0.03, 0, 0, 6.3); mc.fill();
    mc.fillStyle = "#0b0c0d";
    rr(mc, -SW * 0.045, -SH * 0.07, SW * 1.09, SH * 1.15, SW * 0.02); mc.fill();
    mc.strokeStyle = "rgba(160,175,185,0.16)"; mc.lineWidth = Math.max(1, SH * 0.004);
    rr(mc, -SW * 0.045, -SH * 0.07, SW * 1.09, SH * 1.15, SW * 0.02); mc.stroke();
    // durum LED'i
    const ledOn = on ? (rt >= TL.scare ? "#ff2a1f" : "#3cff8a") : (Math.sin(t * 2.4) > -0.2 ? "#ff3a2a" : "#3a0d0a");
    mc.fillStyle = ledOn;
    mc.beginPath(); mc.arc(SW * 0.5, SH * 1.045, SH * 0.008, 0, 6.3); mc.fill();
    mc.save(); mc.globalCompositeOperation = "lighter";
    const lg = mc.createRadialGradient(SW * 0.5, SH * 1.045, 0, SW * 0.5, SH * 1.045, SH * 0.06);
    lg.addColorStop(0, ledOn + "88"); lg.addColorStop(1, ledOn + "00");
    mc.fillStyle = lg; mc.fillRect(SW * 0.4, SH * 0.97, SW * 0.2, SH * 0.15); mc.restore();

    // ---- ekran
    mc.save();
    rr(mc, 0, 0, SW, SH, SW * 0.012);
    mc.clip();
    mc.fillStyle = "#010202";
    mc.fillRect(0, 0, SW, SH);
    if (!on) {
      powerIcon(t);
    } else if (rt < TL.off) {
      c = fv.getContext("2d");
      const glitch = feedScene(t, rt);
      // açılış (CRT) ve kapanış (çizgiye çökme)
      let dw = SW, dh = SH;
      if (rt < TL.on) { const u = rt / TL.on; dw = SW * (0.03 + 0.97 * ease(u / 0.35)); dh = Math.max(SH * 0.008, SH * ease((u - 0.3) / 0.6)); }
      else if (rt >= TL.cut) { const u = (rt - TL.cut) / (TL.off - TL.cut); dh = Math.max(SH * 0.006, SH * (1 - ease(u * 1.5))); dw = SW * (1 - ease((u - 0.65) / 0.35) * 0.97); }
      const x0 = (SW - dw) / 2, y0 = (SH - dh) / 2;
      const N = 20;
      for (let i = 0; i < N; i++) {
        let off = 0;
        if (glitch > 0 && hash(i * 3.7 + Math.floor(t * 18)) < 0.12 * glitch) off = (hash(i + t * 9) - 0.5) * SW * 0.12 * glitch;
        mc.drawImage(fv, 0, (i * H) / N, W, H / N + 1, x0 + off, y0 + (i * dh) / N, dw, dh / N + 1);
      }
      if (glitch > 0.2) {
        mc.save(); mc.globalCompositeOperation = "screen"; mc.globalAlpha = Math.min(0.4, 0.2 * glitch);
        mc.drawImage(fv, 0, 0, W, H, x0 + SW * 0.012 * glitch, y0, dw, dh);
        mc.restore();
      }
      // dönen yayın bandı
      const band = ((t * 0.35) % 1.3) - 0.15;
      mc.fillStyle = "rgba(255,255,255,0.035)";
      mc.fillRect(0, SH * band, SW, SH * 0.08);
      if (rt < TL.on || rt >= TL.cut) {
        const wl = rt < TL.on ? 1 - clamp01((rt / TL.on - 0.3) / 0.5) : clamp01((rt - TL.cut) / 0.12);
        mc.fillStyle = `rgba(255,255,255,${0.9 * Math.max(0, Math.min(1, wl))})`;
        mc.fillRect(x0, SH / 2 - Math.max(1, SH * 0.004), dw, Math.max(2, SH * 0.008));
      }
    } else if (rt < TL.off + 0.5) {
      const k = 1 - (rt - TL.off) / 0.5;
      mc.fillStyle = `rgba(255,255,255,${0.8 * k})`;
      mc.beginPath(); mc.arc(SW / 2, SH / 2, Math.max(1, SH * 0.012 * k), 0, 6.3); mc.fill();
    }
    // cam yansıması
    const rg = mc.createLinearGradient(0, 0, SW * 0.7, SH);
    rg.addColorStop(0, "rgba(255,255,255,0.07)"); rg.addColorStop(0.4, "rgba(255,255,255,0)");
    mc.fillStyle = rg; mc.fillRect(0, 0, SW, SH);
    mc.restore();
    mc.restore();

    // genel vinyet + tane
    mc.save();
    mc.globalAlpha = 0.06 + (on && rt >= TL.scare ? 0.12 : 0);
    mc.globalCompositeOperation = "overlay";
    mc.translate(-((Math.random() * 128) | 0), -((Math.random() * 128) | 0));
    mc.fillStyle = mc.createPattern(noiseCv, "repeat");
    mc.fillRect(0, 0, SW + 128, SH + 128);
    mc.restore();
    const vg = mc.createRadialGradient(SW / 2, SH / 2, SH * 0.35, SW / 2, SH / 2, SH * 1.0);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.8)");
    mc.fillStyle = vg; mc.fillRect(0, 0, SW, SH);
  }

  // t: toplam süre, run: güç düğmesine basıldıktan sonraki süre (-1: henüz basılmadı)
  function draw(t, run) {
    st.t = t;
    c = fv.getContext("2d");
    compose(t, run);
  }

  resize();
  window.addEventListener("resize", resize);
  return { draw, resize, dispose: disposeR3 };
}


// ------------------------------------------------------------------ açılış sekansı
// Kapalı monitör (sadece titreyen güç simgesi). Tıklayınca: güvenlik kamerası açılır, sakin koridor, ışıklar gider,
// karanlıkta yaklaşan kırmızı gözler, robot lense atlayıp bağırır, lens çatlar, yayın kesilir, logo gelir.
export function runIntro({ snd }) {
  return new Promise((resolve) => {
    const root = $("bs");
    if (!root) { resolve(); return; }
    root.classList.remove("hidden");
    const go = $("bs-go");
    const logo = root.querySelector(".bs-logo");
    const cv = $("bs-bg");
    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cine = null;
    try { cine = makeCinematic(cv); } catch (e) { cine = null; }
    const dbg = /[?&]introdebug=([\d.]+)/.exec(location.search);
    const fast = /[?&]introfast/.test(location.search) ? 6 : 1;
    let raf = 0, t0 = performance.now(), runAt = -1, entered = false, ended = false, logoShown = false;
    const fired = {};
    const once = (k, fn) => { if (!fired[k]) { fired[k] = true; try { fn(); } catch (e) { /* */ } } };

    function frame(ts) {
      raf = requestAnimationFrame(frame);
      const t = (ts - t0) / 1000;
      const run = runAt < 0 ? -1 : ((ts - runAt) / 1000) * fast;
      if (cine) {
        if (dbg) cine.draw(+dbg[1], +dbg[1] >= 50 ? +dbg[1] - 50 : -1);
        else cine.draw(t, run);
      }
      if (run < 0) return;
      if (run >= TL.dark) once("dark", () => snd.introDark());
      if (run >= TL.scare) once("scare", () => {
        snd.introScare();
        root.classList.add("shake");
        setTimeout(() => root.classList.remove("shake"), 1500);
      });
      if (run >= TL.crack) once("crack", () => snd.introCrack());
      if (run >= TL.cut) once("cut", () => snd.introCut());
      if (!logoShown && run >= TL.logo) {
        logoShown = true;
        logo.classList.add("show");
        try { snd.bootUp(); } catch (e) { /* */ }
      }
      if (!ended && run >= TL.end) finish();
    }
    function finish() {
      ended = true;
      document.body.classList.add("entered");
      root.classList.add("out");
      setTimeout(() => {
        cancelAnimationFrame(raf);
        if (cine && cine.dispose) cine.dispose();
        root.classList.add("hidden");
        resolve();
      }, 900);
    }
    function enter() {
      if (entered) return;
      entered = true;
      document.removeEventListener("keydown", onKey, true);
      root.removeEventListener("pointerdown", onDown);
      // Kullanıcı hareketi içindeyiz: ses + tam ekran
      try { snd.init(); } catch (e) { /* */ }
      goFullscreen();
      go.classList.add("hidden");
      root.classList.add("running");
      if (reduce) { logo.classList.add("show"); setTimeout(finish, 1200); return; }
      try { snd.introPower(); } catch (e) { /* */ }
      runAt = performance.now();
    }
    function onDown(e) {
      if (e.target.closest(".uilang")) return;
      enter();
    }
    function onKey(e) {
      if (e.key === "Tab" || e.key === "Shift" || e.key === "Control" || e.key === "Alt" || e.key === "Meta") return;
      e.preventDefault();
      enter();
    }
    root.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey, true);
    go.classList.remove("hidden");
    raf = requestAnimationFrame(frame);
  });
}
