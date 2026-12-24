// Ön yüz efektleri: açılış (boot) animasyonu, tam ekran, uygulama kurulumu, arka plan canlandırması.
import { t, tt } from "./i18n.js";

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

export function makeCinematic(cv) {
  const c = cv.getContext("2d");
  let W = 0, H = 0, noiseCv = null;
  const EYE = 1.6, HW = 1.7;            // göz yüksekliği, koridor yarı genişliği
  const LAMPS = [2.8, 7.4, 12.0, 16.6]; // tavan lambalarının derinliği
  const ZS = [];
  for (let z = 0.3; z < 24; z *= 1.11) ZS.push(z);
  const st = { t: 0, run: -1, robotZ: 13, lastBlack: 0, shake: 0, flash: 0, scareT: -1 };

  function resize() {
    const s = Math.min(1, 1280 / Math.max(innerWidth, 1));
    W = cv.width = Math.max(480, Math.floor(innerWidth * Math.min(s, 0.8)));
    H = cv.height = Math.max(300, Math.floor(innerHeight * Math.min(s, 0.8)));
    noiseCv = document.createElement("canvas");
    noiseCv.width = noiseCv.height = 128;
    const n = noiseCv.getContext("2d");
    const im = n.createImageData(128, 128);
    for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
    n.putImageData(im, 0, 0);
  }

  // lamba gücü: boşta yavaş seğirme; koşuda gitgide sönüyor
  function lamps(t, run) {
    const p = [0, 0, 0, 0];
    const fl = (i, rate) => { const h = hash(Math.floor(t * rate) + i * 17); return h < 0.28 ? 0.05 : h < 0.45 ? 0.5 : 1; };
    if (run < 0) {
      p[0] = 0.0;                         // yakın lamba ölü
      p[1] = 0.85 * fl(1, 9);             // asıl titreyen lamba
      p[2] = 0.55;
      p[3] = 0.0;
    } else {
      p[0] = run < 2.0 ? 0.8 * fl(0, 16) : 0;
      p[1] = run < 1.5 ? 0.9 * fl(1, 18) : 0;
      p[2] = run < 2.6 ? 0.6 * fl(2, 14) : 0;
      p[3] = run < 1.0 ? 0.5 : 0;
    }
    return p;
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

  // t: toplam süre, run: tıklamadan beri geçen süre (-1: boşta)
  function draw(t, run) {
    st.t = t;
    const cm = cam(t);
    let red = 0;
    let pw = lamps(t, run);
    // robot konumu
    let z, mood = 0;
    if (run < 0) {
      // boşta: ışık söndükçe robot bir adım yaklaşır
      const phase = Math.floor(t / 3.1);
      z = Math.max(8.5, 14.5 - phase * 0.9 + Math.floor(phase / 7) * 6.3);
      z = 14.5 - (phase % 7) * 0.85;
      mood = 0;
    } else if (run < 0.9) { z = 8.5; mood = 0; }
    else if (run < 3.15) {
      const u = (run - 0.9) / 2.25;
      z = 8.5 - (8.5 - 1.5) * (u * u * 0.6 + u * 0.4);
      mood = u > 0.35 ? 2 : 1;
    } else z = 1.5;
    if (run >= 2.2 && run < 3.15) red = 0.12 + 0.1 * Math.sin(t * 16);
    st.shake = run >= 1.6 && run < 3.1 ? (run - 1.6) / 1.5 * 0.18 : 0;

    const scare = run >= 3.1 && run < 3.85;
    if (run >= 3.85) {
      // kara ekran, parazit
      c.fillStyle = "#000";
      c.fillRect(0, 0, W, H);
      if (run < 4.15) post(t, 1.5);
      else {
        glow(W / 2, H / 2, H * 0.8, "255,30,20", 0.06 + 0.04 * Math.sin(t * 9));
        post(t, 0.3);
      }
      return;
    }
    if (scare) {
      const k = (run - 3.1) / 0.75;
      st.shake = 1.1;
      const cm2 = cam(t);
      face(cm2, Math.min(1.4, k * 1.6), t);
      c.fillStyle = `rgba(255,20,10,${0.18 + 0.1 * Math.sin(t * 50)})`;
      c.fillRect(0, 0, W, H);
      if (run < 3.22) { c.fillStyle = `rgba(255,255,255,${1 - (run - 3.1) / 0.12})`; c.fillRect(0, 0, W, H); }
      post(t, 1.2);
      return;
    }
    corridor(cm, pw, red, t);
    const lit = lightAt(z, pw);
    robot(cm, z, lit, red, t, mood);
    // yaklaşırken ışık çok sönük: ek kızıl alarm yanıp sönmesi
    if (red > 0) { c.fillStyle = `rgba(255,0,0,${red * 0.4})`; c.fillRect(0, 0, W, H); }
    // ani karanlık kareler
    if (run >= 0 && run < 2.4 && hash(Math.floor(t * 20)) < 0.07) { c.fillStyle = "rgba(0,0,0,0.85)"; c.fillRect(0, 0, W, H); }
    post(t, run >= 0 ? 0.5 + st.shake : 0.1);
  }

  resize();
  window.addEventListener("resize", resize);
  return { draw, resize };
}


// ------------------------------------------------------------------ açılış sekansı
// Karanlık koridorda uzaktaki robot ışık söndükçe yaklaşır. Bir tıklama/tuş: ses + tam ekran açılır, robot koşarak
// saldırır (jumpscare), ardından logo gelir ve menüye geçilir. Neredeyse hiç yazı yok.
export function runIntro({ snd }) {
  return new Promise((resolve) => {
    const root = $("bs");
    if (!root) { resolve(); return; }
    root.classList.remove("hidden");
    const go = $("bs-go");
    const logo = root.querySelector(".bs-logo");
    const flash = root.querySelector(".bs-flash");
    const cv = $("bs-bg");
    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cine = null;
    try { cine = makeCinematic(cv); } catch (e) { cine = null; }
    const dbg = /[?&]introdebug=([\d.]+)/.exec(location.search);
    const fast = /[?&]introfast/.test(location.search) ? 6 : 1;
    let raf = 0, t0 = performance.now(), runAt = -1, entered = false, ended = false, scared = false, logoShown = false;

    function frame(ts) {
      raf = requestAnimationFrame(frame);
      const t = (ts - t0) / 1000;
      const run = runAt < 0 ? -1 : ((ts - runAt) / 1000) * fast;
      if (cine) {
        if (dbg) cine.draw(+dbg[1] + (+dbg[1] < 0 ? 0 : 0), +dbg[1] >= 50 ? +dbg[1] - 50 : -1);
        else cine.draw(t, run);
      }
      if (run < 0) return;
      if (!scared && run >= 3.1) {
        scared = true;
        try { snd.introScare(); } catch (e) { /* */ }
        root.classList.add("shake");
        setTimeout(() => root.classList.remove("shake"), 650);
      }
      if (!logoShown && run >= 4.15) {
        logoShown = true;
        logo.classList.add("show");
        try { snd.bootUp(); } catch (e) { /* */ }
      }
      if (!ended && run >= 5.9) finish();
    }
    function finish() {
      ended = true;
      document.body.classList.add("entered");
      root.classList.add("out");
      setTimeout(() => {
        cancelAnimationFrame(raf);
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
      try { snd.introRun(); } catch (e) { /* */ }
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
    void flash;
    raf = requestAnimationFrame(frame);
  });
}
