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

// ------------------------------------------------------------------ açılış sekansı
// Yazı satırları yazılır, bir tıklama/tuş ile "GİRİŞ" açılır; o tıklama aynı zamanda ses ve tam ekranı da açar.
export function runIntro({ snd }) {
  return new Promise((resolve) => {
    const root = $("bs");
    if (!root) { resolve(); return; }
    root.classList.remove("hidden");
    const term = $("bs-term");
    const bar = $("bs-bar");
    const go = $("bs-go");
    const bd = makeBackdrop($("bs-bg"), { rain: true, alpha: 1.1 });
    bd.start();

    const lines = tt("intro.lines") || [];
    let li = 0, ci = 0, ready = false, done = false, timer = 0, cur = null;
    const total = lines.reduce((n, l) => n + l.length, 0) || 1;
    let typed = 0;

    function paint(line, cls) {
      const d = document.createElement("div");
      d.className = "tl " + (cls || "");
      term.appendChild(d);
      return d;
    }
    function clsFor(line) {
      if (/WARNING|UYARI|ALERT|!!/i.test(line)) return "warn";
      if (/OK|HAZIR|READY/.test(line)) return "ok";
      return "";
    }
    function step() {
      if (done) return;
      if (li >= lines.length) { finish(); return; }
      if (!cur) cur = paint(lines[li], clsFor(lines[li]));
      const line = lines[li];
      const burst = 1 + (Math.random() < 0.3 ? 2 : 0);
      ci = Math.min(line.length, ci + burst);
      typed += burst;
      cur.textContent = line.slice(0, ci);
      bar.style.width = Math.min(100, (typed / total) * 100) + "%";
      if (ci >= line.length) {
        li++; ci = 0; cur = null;
        timer = setTimeout(step, 120 + Math.random() * 160);
      } else {
        timer = setTimeout(step, 12 + Math.random() * 18);
      }
    }
    function finish() {
      if (ready) return;
      done = true;
      clearTimeout(timer);
      // kalan satırları anında göster
      term.textContent = "";
      lines.forEach((l) => { paint(l, clsFor(l)).textContent = l; });
      bar.style.width = "100%";
      ready = true;
      root.classList.add("ready");
      go.classList.remove("hidden");
    }
    function enter() {
      document.removeEventListener("keydown", onKey, true);
      root.removeEventListener("pointerdown", onDown);
      // Kullanıcı hareketi içindeyiz: ses + tam ekran
      try { snd.init(); snd.bootUp(); } catch (e) { /* */ }
      goFullscreen();
      document.body.classList.add("entered");
      root.classList.add("out");
      setTimeout(() => {
        bd.stop();
        root.classList.add("hidden");
        resolve();
      }, 900);
    }
    function act() { if (!ready) finish(); else enter(); }
    function onDown(e) {
      if (e.target.closest(".uilang")) return;
      act();
    }
    function onKey(e) {
      if (e.key === "Tab" || e.key === "Shift" || e.key === "Control" || e.key === "Alt" || e.key === "Meta") return;
      e.preventDefault();
      act();
    }
    root.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey, true);
    setTimeout(step, 350);
  });
}
