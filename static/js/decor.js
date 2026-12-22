// Fabrikanın yüzeyleri için kodla çizilen dokular: duvar/zemin/tavan çeşitleri ve kan, pençe izi, yazı gibi çıkartmalar (decal).
import * as THREE from "three";

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];

function make(w, h, draw, { repeat = false, aniso = 4 } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(c);
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  return tex;
}

// ------------------------------------------------------------------ çizim yardımcıları
function speckle(ctx, w, h, n, amax, light = 0) {
  for (let i = 0; i < n; i++) {
    const v = light ? 120 + ((Math.random() * 100) | 0) : (Math.random() * 50) | 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${Math.random() * amax})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
}

function streaks(ctx, w, h, n, rgb, maxLen, maxA = 0.35) {
  for (let i = 0; i < n; i++) {
    const x = Math.random() * w, y = Math.random() * h * 0.7, l = rnd(20, maxLen), sw = rnd(1, 6);
    const g = ctx.createLinearGradient(0, y, 0, y + l);
    g.addColorStop(0, `rgba(${rgb},${rnd(0.1, maxA)})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, sw, l);
  }
}

function blob(ctx, x, y, r, rgb, a) {
  ctx.fillStyle = `rgba(${rgb},${a})`;
  ctx.beginPath();
  const n = 9 + ((Math.random() * 5) | 0);
  for (let i = 0; i <= n; i++) {
    const ang = (i / n) * Math.PI * 2, rr = r * rnd(0.6, 1.15);
    const px = x + Math.cos(ang) * rr, py = y + Math.sin(ang) * rr * 0.9;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function cracks(ctx, w, h, n, col, wd = 1.5) {
  ctx.strokeStyle = col;
  ctx.lineWidth = wd;
  for (let i = 0; i < n; i++) {
    let x = Math.random() * w, y = Math.random() * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    const steps = 4 + ((Math.random() * 6) | 0);
    for (let s = 0; s < steps; s++) {
      x += rnd(-22, 22); y += rnd(4, 26);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function rivets(ctx, x0, y, x1, step, col) {
  ctx.fillStyle = col;
  for (let x = x0; x < x1; x += step) { ctx.beginPath(); ctx.arc(x, y, 2, 0, 7); ctx.fill(); }
}

function vgrad(ctx, w, h, stops) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  stops.forEach(([p, c]) => g.addColorStop(p, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

const BLOOD = "92,6,8";

// ------------------------------------------------------------------ duvar: stil 0 beton (bodrum), 1 çelik levha (üretim), 2 fayans/panel (kontrol)
function drawWall(ctx, w, h, style, dmg) {
  const base = style === 0 ? "#7d8286" : style === 1 ? "#737b80" : "#858686";
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  speckle(ctx, w, h, 5000, 0.5);
  speckle(ctx, w, h, 1500, 0.25, 1);
  ctx.strokeStyle = "rgba(10,12,14,0.55)";
  ctx.lineWidth = 3;
  if (style === 0) {            // beton döküm kalıp izleri
    for (let y = 0; y <= h; y += h / 3) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke();
    for (let i = 0; i < 6; i++) rivets(ctx, 20 + (i % 2) * w / 2, h / 3 * (1 + (i >> 1)) - 12, w, 9999, "rgba(20,20,20,.6)");
    streaks(ctx, w, h, 32, "20,40,30", 260, 0.5);   // nem ve yosun
  } else if (style === 1) {     // bindirmeli çelik levhalar
    for (let y = 0; y <= h; y += h / 3) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); rivets(ctx, 8, y + 9, w, 24, "rgba(30,30,30,.7)"); }
    for (let x = 0; x <= w; x += w / 2) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    streaks(ctx, w, h, 36, "110,55,20", 300, 0.55);   // pas
    for (let i = 0; i < 5; i++) blob(ctx, rnd(0, w), rnd(0, h * 0.8), rnd(10, 40), "120,60,20", 0.22);
  } else {                      // eski fayans
    ctx.lineWidth = 2;
    for (let x = 0; x <= w; x += w / 8) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h * 0.78); ctx.stroke(); }
    for (let y = 0; y <= h * 0.78; y += h / 9) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.fillStyle = "#4a1f22"; ctx.fillRect(0, h * 0.78, w, h * 0.22);   // koyu kırmızı lambri
    ctx.fillStyle = "rgba(0,0,0,.35)";
    for (let x = 0; x < w; x += w / 4) ctx.fillRect(x, h * 0.78, 3, h * 0.22);
    streaks(ctx, w, h, 22, "50,15,15", 280, 0.5);
    cracks(ctx, w, h * 0.78, 5, "rgba(20,20,20,.6)", 1.2);
  }
  // tehlike şeridi
  const sy = h * 0.82;
  ctx.fillStyle = "#b8921a"; ctx.fillRect(0, sy, w, h * 0.045);
  ctx.fillStyle = "#14161a";
  for (let x = -30; x < w; x += 38) { ctx.beginPath(); ctx.moveTo(x, sy + h * 0.045); ctx.lineTo(x + 19, sy + h * 0.045); ctx.lineTo(x + 31, sy); ctx.lineTo(x + 12, sy); ctx.fill(); }
  ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.fillRect(0, sy, w, h * 0.045);   // eskitme
  // genel kirlenme: üst ve alt kararma
  vgrad(ctx, w, h, [[0, "rgba(0,0,0,.45)"], [0.2, "rgba(0,0,0,0)"], [0.7, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,.6)"]]);
  for (let i = 0; i < 4; i++) blob(ctx, rnd(0, w), rnd(0, h), rnd(30, 80), "0,0,0", 0.12);
  if (dmg) {                    // hasarlı panel: delik, çatlak, kuruma, kömür karası
    blob(ctx, rnd(w * .25, w * .75), rnd(h * .2, h * .5), rnd(36, 64), "8,8,8", 0.9);
    cracks(ctx, w, h, 9, "rgba(12,12,12,.8)", 2);
    blob(ctx, rnd(0, w), rnd(h * .1, h * .6), rnd(50, 90), "0,0,0", 0.4);
    ctx.strokeStyle = "rgba(200,120,30,.7)"; ctx.lineWidth = 2;      // açık kablo
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(w / 2 + rnd(-20, 20), h * 0.4); ctx.bezierCurveTo(w / 2 + rnd(-60, 60), h * 0.55, w / 2 + rnd(-60, 60), h * 0.7, w / 2 + rnd(-80, 80), h * 0.78); ctx.stroke(); }
  }
}

// ------------------------------------------------------------------ zemin
function drawFloor(ctx, w, h, style, dmg) {
  if (style === 0) {            // beton
    ctx.fillStyle = "#6a7073"; ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 5000, 0.55);
    speckle(ctx, w, h, 1200, 0.25, 1);
    for (let i = 0; i < 7; i++) blob(ctx, rnd(0, w), rnd(0, h), rnd(14, 50), "20,22,24", 0.22);
    cracks(ctx, w, h, 4, "rgba(10,10,10,.7)", 1.6);
    ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.lineWidth = 4; ctx.strokeRect(0, 0, w, h);
    ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
    for (let i = 0; i < 3; i++) blob(ctx, rnd(0, w), rnd(0, h), rnd(16, 40), "35,60,40", 0.18);   // yosun
  } else if (style === 1) {     // çelik ızgara / baklavalı sac
    ctx.fillStyle = "#3a4045"; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#575f66"; ctx.lineWidth = 2;
    for (let y = 0; y < h; y += 14) for (let x = (y / 14) % 2 ? 0 : 10; x < w; x += 20) {
      ctx.beginPath(); ctx.moveTo(x, y + 6); ctx.lineTo(x + 9, y); ctx.stroke();
    }
    speckle(ctx, w, h, 3500, 0.5);
    for (let i = 0; i < 8; i++) blob(ctx, rnd(0, w), rnd(0, h), rnd(10, 44), "120,60,20", 0.25);   // pas
    for (let i = 0; i < 3; i++) blob(ctx, rnd(0, w), rnd(0, h), rnd(14, 40), "5,5,5", 0.35);         // yağ
    ctx.strokeStyle = "rgba(0,0,0,.7)"; ctx.lineWidth = 5; ctx.strokeRect(0, 0, w, h);
  } else {                      // karo
    for (let y = 0; y < h; y += h / 4) for (let x = 0; x < w; x += w / 4) {
      ctx.fillStyle = ((x + y) / (w / 4)) % 2 ? "#505356" : "#42464a";
      ctx.fillRect(x, y, w / 4, h / 4);
    }
    ctx.strokeStyle = "rgba(0,0,0,.65)"; ctx.lineWidth = 2;
    for (let i = 0; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(i * w / 4, 0); ctx.lineTo(i * w / 4, h); ctx.moveTo(0, i * h / 4); ctx.lineTo(w, i * h / 4); ctx.stroke(); }
    speckle(ctx, w, h, 4000, 0.5);
    cracks(ctx, w, h, 6, "rgba(8,8,8,.75)", 1.6);
    for (let i = 0; i < 5; i++) blob(ctx, rnd(0, w), rnd(0, h), rnd(12, 36), "40,10,10", 0.28);
  }
  if (dmg) {                    // kuru kan gölü + sürüklenme izi
    blob(ctx, rnd(w * .3, w * .7), rnd(h * .3, h * .7), rnd(34, 66), BLOOD, 0.8);
    blob(ctx, rnd(w * .3, w * .7), rnd(h * .3, h * .7), rnd(18, 36), "60,4,6", 0.7);
    ctx.strokeStyle = `rgba(${BLOOD},.7)`; ctx.lineCap = "round";
    for (let i = 0; i < 2; i++) {
      ctx.lineWidth = rnd(6, 12);
      ctx.beginPath();
      let x = rnd(0, w), y = 0;
      ctx.moveTo(x, y);
      for (let s = 0; s < 6; s++) { x += rnd(-14, 14); y += h / 6; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  }
  vgrad(ctx, w, h, [[0, "rgba(0,0,0,.18)"], [0.5, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,.18)"]]);
}

function drawCeil(ctx, w, h) {
  ctx.fillStyle = "#34383b"; ctx.fillRect(0, 0, w, h);
  speckle(ctx, w, h, 3000, 0.5);
  ctx.strokeStyle = "rgba(0,0,0,.7)"; ctx.lineWidth = 3;
  for (let i = 0; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * w / 2, 0); ctx.lineTo(i * w / 2, h); ctx.moveTo(0, i * h / 2); ctx.lineTo(w, i * h / 2); ctx.stroke(); }
  for (let i = 0; i < 6; i++) blob(ctx, rnd(0, w), rnd(0, h), rnd(16, 44), "70,50,20", 0.28);   // su lekeleri
  if (Math.random() < 0.5) { ctx.fillStyle = "#07080a"; ctx.fillRect(w * rnd(0.05, 0.5), h * rnd(0.05, 0.5), w * 0.3, h * 0.3); }   // eksik tavan paneli
}

// ------------------------------------------------------------------ çıkartmalar (saydam)
function drawSplat(ctx, w, h) {
  const cx = w / 2, cy = h / 2;
  ctx.fillStyle = `rgba(${BLOOD},.9)`;
  blob(ctx, cx, cy, w * 0.2, BLOOD, 0.9);
  for (let i = 0; i < 18; i++) {   // ışınsal sıçrama
    const a = Math.random() * 6.28, l = rnd(w * 0.2, w * 0.46);
    ctx.strokeStyle = `rgba(${BLOOD},.85)`; ctx.lineWidth = rnd(2, 8); ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * w * 0.12, cy + Math.sin(a) * w * 0.12); ctx.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l); ctx.stroke();
    blob(ctx, cx + Math.cos(a) * (l + 8), cy + Math.sin(a) * (l + 8), rnd(2, 6), BLOOD, 0.9);
  }
  for (let i = 0; i < 40; i++) blob(ctx, rnd(0, w), rnd(0, h), rnd(1, 4), BLOOD, 0.7);
  for (let i = 0; i < 4; i++) {    // akan damlalar
    const x = cx + rnd(-w * 0.16, w * 0.16), l = rnd(h * 0.2, h * 0.45);
    const g = ctx.createLinearGradient(0, cy, 0, cy + l);
    g.addColorStop(0, `rgba(${BLOOD},.9)`); g.addColorStop(1, `rgba(${BLOOD},.0)`);
    ctx.fillStyle = g; ctx.fillRect(x, cy, rnd(3, 7), l);
  }
}

function drawPool(ctx, w, h) {
  const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  g.addColorStop(0, "rgba(70,3,5,.95)"); g.addColorStop(0.7, "rgba(80,5,6,.85)"); g.addColorStop(1, "rgba(80,5,6,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 6.283, r = w * 0.38 * rnd(0.7, 1.15);
    const px = w / 2 + Math.cos(a) * r, py = h / 2 + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.fill();
  for (let i = 0; i < 12; i++) blob(ctx, rnd(w * .1, w * .9), rnd(h * .1, h * .9), rnd(2, 9), "75,5,6", 0.8);
}

function drawDrag(ctx, w, h) {
  ctx.lineCap = "round";
  for (let k = 0; k < 3; k++) {
    ctx.strokeStyle = `rgba(${BLOOD},${rnd(0.5, 0.85)})`;
    ctx.lineWidth = rnd(10, 22);
    ctx.beginPath();
    let x = w / 2 + rnd(-10, 10);
    ctx.moveTo(x, 0);
    for (let y = 0; y <= h; y += h / 10) { x += rnd(-9, 9); ctx.lineTo(x, y); }
    ctx.stroke();
  }
  for (let i = 0; i < 30; i++) blob(ctx, w / 2 + rnd(-w * 0.4, w * 0.4), rnd(0, h), rnd(1, 4), BLOOD, 0.7);
}

function handprint(ctx, x, y, s, rot, a) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  ctx.fillStyle = `rgba(${BLOOD},${a})`;
  ctx.beginPath(); ctx.ellipse(0, 0, 22 * s, 26 * s, 0, 0, 7); ctx.fill();
  for (let f = 0; f < 5; f++) {
    const ang = -0.9 + f * 0.45, len = (f === 0 ? 24 : 36 - Math.abs(f - 2) * 5) * s;
    ctx.save(); ctx.rotate(ang);
    ctx.beginPath(); ctx.ellipse(0, -26 * s - len / 2 + (f === 0 ? 10 * s : 0), 6 * s, len / 2, 0, 0, 7); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawHands(ctx, w, h) {
  const n = 3 + ((Math.random() * 3) | 0);
  for (let i = 0; i < n; i++) {
    const x = w * (0.2 + 0.6 * Math.random()), y = h * (0.2 + 0.4 * Math.random());
    handprint(ctx, x, y, rnd(0.8, 1.2), rnd(-0.5, 0.5), rnd(0.65, 0.9));
    const g = ctx.createLinearGradient(0, y, 0, y + rnd(60, 140));   // aşağı sürtünme
    g.addColorStop(0, `rgba(${BLOOD},.55)`); g.addColorStop(1, `rgba(${BLOOD},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - 16, y + 10, 32, 140);
  }
}

function drawClaws(ctx, w, h) {
  const off = rnd(-30, 30), ang = rnd(-0.35, 0.35);
  ctx.save();
  ctx.translate(w / 2, h / 2); ctx.rotate(ang);
  for (let i = -2; i <= 2; i++) {
    const x = i * 26 + off * 0.2;
    ctx.beginPath();
    ctx.moveTo(x - 4, -h * 0.4);
    ctx.bezierCurveTo(x + 14, -h * 0.15, x - 10, h * 0.15, x + 6, h * 0.42);
    ctx.lineTo(x + 12, h * 0.42);
    ctx.bezierCurveTo(x - 4, h * 0.15, x + 20, -h * 0.15, x + 2, -h * 0.4);
    ctx.closePath();
    ctx.fillStyle = "rgba(10,8,8,.9)"; ctx.fill();
    ctx.strokeStyle = "rgba(210,200,190,.45)"; ctx.lineWidth = 1.5; ctx.stroke();
  }
  ctx.restore();
}

const SCRAWL = ["RUN", "THEY SEE YOU", "NO EXIT", "DON'T LOOK BACK", "HELP US", "IT'S INSIDE", "TURN BACK", "LIGHTS OUT"];
function drawScrawl(ctx, w, h, text) {
  ctx.font = "bold 76px 'Segoe Print','Bradley Hand','Comic Sans MS',cursive";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.save(); ctx.translate(w / 2, h * 0.42); ctx.rotate(rnd(-0.05, 0.05));
  ctx.fillStyle = `rgba(${BLOOD},.92)`; ctx.fillText(text, 0, 0, w - 30);
  ctx.strokeStyle = "rgba(40,0,0,.4)"; ctx.lineWidth = 2; ctx.strokeText(text, 0, 0, w - 30);
  ctx.restore();
  for (let i = 0; i < 9; i++) {    // harf altından akan damlalar
    const x = rnd(w * 0.14, w * 0.86), y = h * 0.5, l = rnd(10, h * 0.45);
    const g = ctx.createLinearGradient(0, y, 0, y + l);
    g.addColorStop(0, `rgba(${BLOOD},.9)`); g.addColorStop(1, `rgba(${BLOOD},0)`);
    ctx.fillStyle = g; ctx.fillRect(x, y, rnd(2, 4), l);
  }
}

function drawCaution(ctx, w, h, kind) {
  ctx.fillStyle = "#c9a01c";
  ctx.beginPath(); ctx.moveTo(w / 2, 6); ctx.lineTo(w - 6, h - 10); ctx.lineTo(6, h - 10); ctx.closePath(); ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = "#131517"; ctx.stroke();
  ctx.fillStyle = "#131517"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  if (kind === 0) {      // yüksek gerilim
    ctx.beginPath(); ctx.moveTo(w * 0.55, h * 0.3); ctx.lineTo(w * 0.4, h * 0.58); ctx.lineTo(w * 0.52, h * 0.58); ctx.lineTo(w * 0.44, h * 0.82); ctx.lineTo(w * 0.64, h * 0.5); ctx.lineTo(w * 0.52, h * 0.5); ctx.closePath(); ctx.fill();
  } else if (kind === 1) {   // biyolojik/virüs
    ctx.lineWidth = 7; ctx.strokeStyle = "#131517";
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(w / 2 + Math.cos(i * 2.09) * 20, h * 0.6 + Math.sin(i * 2.09) * 20, 22, 0, 7); ctx.stroke(); }
  } else {               // ünlem
    ctx.font = "bold 90px sans-serif"; ctx.fillText("!", w / 2, h * 0.62);
  }
  // eskitme: sıyrık
  for (let i = 0; i < 300; i++) { ctx.clearRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3); }
}

function drawPaper(ctx, w, h) {
  ctx.fillStyle = "#cfc7a6"; ctx.fillRect(4, 4, w - 8, h - 8);
  ctx.fillStyle = "rgba(60,50,30,.5)";
  for (let y = 12; y < h - 8; y += 6) ctx.fillRect(10, y, (w - 20) * rnd(0.4, 1), 2);
  ctx.fillStyle = `rgba(${BLOOD},.6)`; if (Math.random() < 0.5) blob(ctx, rnd(10, w - 10), rnd(10, h - 10), rnd(6, 14), BLOOD, 0.7);
}

function drawDrain(ctx, w, h) {
  ctx.fillStyle = "#0a0b0c"; ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.46, 0, 7); ctx.fill();
  ctx.strokeStyle = "#6b727a"; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.46, 0, 7); ctx.stroke();
  ctx.lineWidth = 5;
  for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(w / 2 + i * 14, h * 0.12); ctx.lineTo(w / 2 + i * 14, h * 0.88); ctx.stroke(); }
}

function drawGlow(ctx, w, h) {
  const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

function drawBarrel(ctx, w, h, col) {
  ctx.fillStyle = col; ctx.fillRect(0, 0, w, h);
  speckle(ctx, w, h, 1500, 0.5);
  ctx.fillStyle = "rgba(0,0,0,.45)";
  for (const y of [h * 0.1, h * 0.5, h * 0.9]) ctx.fillRect(0, y - 4, w, 8);
  streaks(ctx, w, h, 14, "110,50,15", 90, 0.7);
  ctx.fillStyle = "#d8c22a"; ctx.fillRect(w * 0.1, h * 0.28, w * 0.45, h * 0.18);   // etiket
  ctx.fillStyle = "#111"; ctx.font = "bold 22px sans-serif"; ctx.fillText("KR-" + ((Math.random() * 90 + 10) | 0), w * 0.14, h * 0.41);
  blob(ctx, rnd(0, w), rnd(0, h), rnd(8, 24), "0,0,0", 0.3);
}

function drawCrate(ctx, w, h) {
  ctx.fillStyle = "#6e5a36"; ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += h / 5) {   // tahtalar
    ctx.fillStyle = `rgba(0,0,0,${rnd(0.05, 0.25)})`; ctx.fillRect(0, y, w, h / 5);
    ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fillRect(0, y, w, 2);
  }
  ctx.strokeStyle = "#2a2012"; ctx.lineWidth = 10; ctx.strokeRect(5, 5, w - 10, h - 10);
  ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w, h); ctx.moveTo(w, 0); ctx.lineTo(0, h); ctx.stroke();
  speckle(ctx, w, h, 1400, 0.5);
  ctx.fillStyle = "rgba(220,220,200,.55)"; ctx.font = "bold 26px monospace"; ctx.fillText("KRONOS", w * 0.14, h * 0.5);
  ctx.fillText("FRAGILE", w * 0.14, h * 0.62);
  blob(ctx, rnd(0, w), rnd(0, h), rnd(14, 30), "0,0,0", 0.3);
  if (Math.random() < 0.4) blob(ctx, rnd(0, w), rnd(0, h), rnd(8, 18), BLOOD, 0.7);
}

function drawMachine(ctx, w, h, tint) {
  ctx.fillStyle = tint; ctx.fillRect(0, 0, w, h);
  speckle(ctx, w, h, 2500, 0.55);
  ctx.fillStyle = "rgba(0,0,0,.4)";
  for (let y = 10; y < h * 0.7; y += 26) ctx.fillRect(10, y, w - 20, 12);
  ctx.strokeStyle = "rgba(0,0,0,.7)"; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4);
  rivets(ctx, 8, 8, w, 20, "rgba(0,0,0,.6)"); rivets(ctx, 8, h - 8, w, 20, "rgba(0,0,0,.6)");
  const cols = ["#ff3b2f", "#39ff6a", "#ffb02e", "#2fc4ff"];
  for (let i = 0; i < 8; i++) { ctx.fillStyle = cols[i % 4]; ctx.fillRect(14 + i * 14, h * 0.78 + (i % 2) * 10, 6, 6); }
  ctx.fillStyle = "#b8921a"; ctx.fillRect(0, h - 14, w, 14);
  ctx.fillStyle = "rgba(0,0,0,.5)"; for (let x = 0; x < w; x += 24) ctx.fillRect(x, h - 14, 12, 14);
  streaks(ctx, w, h, 14, "110,55,20", 120, 0.6);
  blob(ctx, rnd(0, w), rnd(0, h * 0.6), rnd(10, 30), "0,0,0", 0.35);
  if (Math.random() < 0.5) streaks(ctx, w, h, 3, BLOOD, 120, 0.8);
}

function drawRackBox(ctx, w, h) {
  ctx.fillStyle = pick(["#5d4a2a", "#4a4f55", "#3d5240", "#5a3a2a"]); ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4);
  ctx.fillStyle = "rgba(230,230,210,.5)"; ctx.fillRect(w * 0.15, h * 0.3, w * 0.7, h * 0.3);
  speckle(ctx, w, h, 400, 0.5);
}

// ------------------------------------------------------------------ dışa aktarım
export function buildTextures() {
  const T = { wall: [], wallDmg: [], floor: [], floorDmg: [] };
  for (let s = 0; s < 3; s++) {
    T.wall.push(make(512, 512, (c, w, h) => drawWall(c, w, h, s, false), { repeat: true }));
    T.wallDmg.push(make(512, 512, (c, w, h) => drawWall(c, w, h, s, true), { repeat: true }));
    T.floor.push(make(256, 256, (c, w, h) => drawFloor(c, w, h, s, false), { repeat: true }));
    T.floorDmg.push(make(256, 256, (c, w, h) => drawFloor(c, w, h, s, true), { repeat: true }));
  }
  T.ceil = [make(256, 256, drawCeil, { repeat: true }), make(256, 256, drawCeil, { repeat: true })];
  T.splat = [make(256, 256, drawSplat), make(256, 256, drawSplat)];
  T.pool = [make(256, 256, drawPool), make(256, 256, drawPool)];
  T.drag = make(128, 512, drawDrag);
  T.hands = [make(256, 256, drawHands), make(256, 256, drawHands)];
  T.claws = [make(256, 256, drawClaws), make(256, 256, drawClaws)];
  T.scrawl = SCRAWL.map((s) => make(512, 128, (c, w, h) => drawScrawl(c, w, h, s)));
  T.caution = [0, 1, 2].map((k) => make(128, 128, (c, w, h) => drawCaution(c, w, h, k)));
  T.paper = [make(64, 64, drawPaper), make(64, 64, drawPaper)];
  T.drain = make(128, 128, drawDrain);
  T.glow = make(128, 128, drawGlow);
  T.barrel = [make(128, 128, (c, w, h) => drawBarrel(c, w, h, "#7a2a1c"), { repeat: true }), make(128, 128, (c, w, h) => drawBarrel(c, w, h, "#2d4a58"), { repeat: true })];
  T.crate = [make(128, 128, drawCrate), make(128, 128, drawCrate), make(128, 128, drawCrate)];
  T.machine = [make(128, 128, (c, w, h) => drawMachine(c, w, h, "#4c5961")), make(128, 128, (c, w, h) => drawMachine(c, w, h, "#4f5a4a")), make(128, 128, (c, w, h) => drawMachine(c, w, h, "#5d4d48"))];
  T.rackBox = [make(64, 64, drawRackBox), make(64, 64, drawRackBox), make(64, 64, drawRackBox)];
  return T;
}

export function decalMat(map, opts = {}) {
  return new THREE.MeshStandardMaterial({
    map, transparent: true, depthWrite: false, roughness: opts.rough ?? 0.4, metalness: 0.05,
    polygonOffset: true, polygonOffsetFactor: opts.po ?? -2, polygonOffsetUnits: -2,
    emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.emissive ? 0.3 : 0,
  });
}

export const SCRAWL_COUNT = SCRAWL.length;

export const makeTex = make;
export function drawHazard(ctx, w, h) {
  ctx.fillStyle = "#b8921a"; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#15171a";
  for (let x = -h; x < w + h; x += 40) { ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + 20, h); ctx.lineTo(x + 20 + h, 0); ctx.lineTo(x + h, 0); ctx.fill(); }
  speckle(ctx, w, h, 400, 0.6);
}
