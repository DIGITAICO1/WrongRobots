// Fabrikanın yüzeyleri için kodla çizilen dokular: duvar/zemin/tavan çeşitleri ve kan, pençe izi, yazı gibi çıkartmalar (decal).
import * as THREE from "three";

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];

// Yükseklik (parlaklık) -> normal haritası. Koyu çizgiler çukur, açık kenarlar çıkıntı gibi okunur.
function heightToNormal(src, strength, wrap) {
  const w = src.width, h = src.height;
  const d = src.getContext("2d").getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) lum[j] = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
  const out = document.createElement("canvas");
  out.width = w; out.height = h;
  const octx = out.getContext("2d");
  const im = octx.createImageData(w, h);
  const at = (x, y) => {
    if (wrap) { x = (x + w) % w; y = (y + h) % h; } else { x = x < 0 ? 0 : x >= w ? w - 1 : x; y = y < 0 ? 0 : y >= h ? h - 1 : y; }
    return lum[y * w + x];
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
      let nx = -dx * strength, ny = dy * strength, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      const o = (y * w + x) * 4;
      im.data[o] = (nx * 0.5 + 0.5) * 255;
      im.data[o + 1] = (ny * 0.5 + 0.5) * 255;
      im.data[o + 2] = (nz * 0.5 + 0.5) * 255;
      im.data[o + 3] = 255;
    }
  }
  octx.putImageData(im, 0, 0);
  return out;
}

function make(w, h, draw, { repeat = false, aniso = 4, normal = 0, logical = 0 } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const cx = c.getContext("2d");
  if (logical) { cx.save(); cx.scale(w / logical, h / logical); draw(cx, logical, logical * (h / w)); cx.restore(); }
  else draw(cx, w, h);
  const tex = new THREE.CanvasTexture(c);
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  if (normal) {
    const nt = new THREE.CanvasTexture(heightToNormal(c, normal, repeat));
    if (repeat) nt.wrapS = nt.wrapT = THREE.RepeatWrapping;
    nt.anisotropy = aniso;
    tex.nrm = nt;
  }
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

// ------------------------------------------------------------------ ek çizim araçları (v5)
// Bulutsu gürültü: küçük rastgele tuvali büyüterek yumuşak leke/kir dağılımı üretir
function cloud(ctx, w, h, rgb, a, cell = 32, octaves = 2) {
  for (let o = 0; o < octaves; o++) {
    const cs = Math.max(2, Math.floor(cell / (1 << o)));
    const sw = Math.ceil(w / cs) + 2, sh = Math.ceil(h / cs) + 2;
    const sc = document.createElement("canvas");
    sc.width = sw; sc.height = sh;
    const sx = sc.getContext("2d");
    const im = sx.createImageData(sw, sh);
    for (let i = 0; i < im.data.length; i += 4) {
      im.data[i] = im.data[i + 1] = im.data[i + 2] = 255;
      im.data[i + 3] = Math.random() * 255 * (o ? 0.6 : 1);
    }
    sx.putImageData(im, 0, 0);
    ctx.save();
    ctx.globalAlpha = a / (o + 1);
    ctx.imageSmoothingEnabled = true;
    // renk: önce beyaz bulutu çiz, sonra source-in ile boya
    const tc = document.createElement("canvas");
    tc.width = w; tc.height = h;
    const tx = tc.getContext("2d");
    tx.imageSmoothingEnabled = true;
    tx.drawImage(sc, 0, 0, sw, sh, -cs, -cs, sw * cs, sh * cs);
    tx.globalCompositeOperation = "source-in";
    tx.fillStyle = `rgb(${rgb})`;
    tx.fillRect(0, 0, w, h);
    ctx.drawImage(tc, 0, 0);
    ctx.restore();
  }
}

// Oluk: koyu çizgi + açık kenar (kabartma haritasında girinti olarak görünür)
function groove(ctx, x0, y0, x1, y1, wd = 3) {
  ctx.lineCap = "butt";
  ctx.strokeStyle = "rgba(0,0,0,.7)"; ctx.lineWidth = wd;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  const vert = Math.abs(x1 - x0) < Math.abs(y1 - y0);
  ctx.strokeStyle = "rgba(255,255,255,.13)"; ctx.lineWidth = Math.max(1, wd * 0.4);
  ctx.beginPath(); ctx.moveTo(x0 + (vert ? wd : 0), y0 + (vert ? 0 : wd)); ctx.lineTo(x1 + (vert ? wd : 0), y1 + (vert ? 0 : wd)); ctx.stroke();
}

function bolt(ctx, x, y, r = 3) {
  ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.beginPath(); ctx.arc(x + 0.8, y + 1, r, 0, 7); ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
  g.addColorStop(0, "#c8ccd0"); g.addColorStop(1, "#4a4f55");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
}

function drip(ctx, x, y, len, rgb, a = 0.5, wd = 3) {
  const g = ctx.createLinearGradient(0, y, 0, y + len);
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.8, `rgba(${rgb},${a * 0.6})`); g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g; ctx.fillRect(x, y, wd, len);
  ctx.fillStyle = `rgba(${rgb},${a * 0.8})`; ctx.beginPath(); ctx.arc(x + wd / 2, y + len * 0.85, wd * 0.9, 0, 7); ctx.fill();
}

function scratches(ctx, w, h, n, a = 0.25) {
  ctx.lineWidth = 1;
  for (let i = 0; i < n; i++) {
    const x = Math.random() * w, y = Math.random() * h, l = rnd(8, 60), an = rnd(-0.4, 0.4) + (Math.random() < 0.5 ? 0 : 1.57);
    ctx.strokeStyle = Math.random() < 0.5 ? `rgba(230,230,230,${a})` : `rgba(0,0,0,${a * 1.4})`;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l); ctx.stroke();
  }
}

function rustBloom(ctx, w, h, n, big = 60) {
  for (let i = 0; i < n; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = rnd(big * 0.3, big);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(120,52,18,.6)"); g.addColorStop(0.5, "rgba(96,44,16,.32)"); g.addColorStop(1, "rgba(96,44,16,0)");
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    for (let k = 0; k < 14; k++) { ctx.fillStyle = `rgba(${150 + (Math.random() * 40) | 0},${70 + (Math.random() * 30) | 0},20,.5)`; ctx.fillRect(x + rnd(-r, r) * 0.7, y + rnd(-r, r) * 0.7, rnd(1, 4), rnd(1, 4)); }
  }
}

function hexPlate(ctx, x, y, r, fill, line) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.5236; const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (!i) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = line; ctx.lineWidth = 2; ctx.stroke();
}

// ------------------------------------------------------------------ duvar (v5): 0 beton, 1 paslı çelik, 2 fayans, 3 steril laboratuvar, 4 çekirdek
function drawWall(ctx, w, h, style, dmg) {
  const base = ["#7b8083", "#6e777c", "#8a8a88", "#9aa5a8", "#2b3035"][style];
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  cloud(ctx, w, h, "0,0,0", 0.35, 96, 3);
  cloud(ctx, w, h, "200,200,200", 0.14, 64, 2);
  speckle(ctx, w, h, 9000, 0.5);
  speckle(ctx, w, h, 2500, 0.25, 1);
  if (style === 0) {
    // beton: kalıp derzleri, kalıp bağ delikleri, kabarma ve ortaya çıkan donatı
    for (let y = h / 3; y < h; y += h / 3) groove(ctx, 0, y, w, y, 4);
    groove(ctx, w / 2, 0, w / 2, h, 4);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) {
      const x = 64 + j * 128, y = 56 + i * 170;
      ctx.fillStyle = "rgba(0,0,0,.65)"; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.18)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.stroke();
      drip(ctx, x - 2, y + 6, rnd(40, 110), "30,30,26", 0.35, 4);
    }
    for (let i = 0; i < 4; i++) {   // dökülme: açığa çıkan çimento ve donatı
      const x = rnd(40, w - 90), y = rnd(40, h * 0.7), r = rnd(18, 40);
      blob(ctx, x, y, r, "58,56,52", 0.9);
      ctx.strokeStyle = "rgba(110,52,22,.95)"; ctx.lineWidth = 3;
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(x - r, y - r * 0.4 + k * r * 0.5); ctx.lineTo(x + r, y - r * 0.3 + k * r * 0.5); ctx.stroke(); }
      rustBloom(ctx, w, h, 0);
    }
    streaks(ctx, w, h, 40, "18,38,30", 300, 0.5);
    cloud(ctx, w, h * 0.3, "30,70,40", 0.25, 40, 2);   // zemin hizasında nem ve yosun
  } else if (style === 1) {
    // çelik levhalar: bindirmeler, cıvata sıraları, pas çiçekleri, soyulan boya
    const pw = w / 2, ph = h / 3;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
      const x = c * pw, y = r * ph;
      ctx.fillStyle = `rgba(${c ^ r ? 255 : 0},${c ^ r ? 255 : 0},${c ^ r ? 255 : 0},${c ^ r ? 0.04 : 0.08})`; ctx.fillRect(x, y, pw, ph);
      groove(ctx, x, y, x + pw, y, 4); groove(ctx, x, y, x, y + ph, 4);
      for (let bx = x + 14; bx < x + pw - 6; bx += 26) { bolt(ctx, bx, y + 12, 3.4); bolt(ctx, bx, y + ph - 14, 3.4); }
      for (let by = y + 40; by < y + ph - 30; by += 30) { bolt(ctx, x + 12, by, 3); bolt(ctx, x + pw - 12, by, 3); }
    }
    rustBloom(ctx, w, h, 14, 70);
    streaks(ctx, w, h, 60, "120,56,20", 360, 0.55);
    for (let i = 0; i < 9; i++) {   // soyulan boya
      const x = rnd(0, w), y = rnd(0, h);
      blob(ctx, x, y, rnd(10, 30), "50,54,56", 0.8);
      blob(ctx, x + 2, y + 2, rnd(6, 20), "110,60,28", 0.7);
    }
    cloud(ctx, w, h * 0.35, "10,10,10", 0.35, 48, 2);
  } else if (style === 2) {
    // fayans: derz, çatlak, düşmüş parça, küf ve koyu kırmızı lambri
    const cols = 8, rows = 9, tw = w / cols, th = (h * 0.78) / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const v = 120 + ((Math.random() * 26) | 0);
      ctx.fillStyle = `rgba(${v + 30},${v + 30},${v + 26},.35)`; ctx.fillRect(c * tw + 2, r * th + 2, tw - 4, th - 4);
      ctx.fillStyle = "rgba(255,255,255,.09)"; ctx.fillRect(c * tw + 3, r * th + 3, tw - 6, 5);
    }
    ctx.strokeStyle = "rgba(10,10,10,.7)"; ctx.lineWidth = 3;
    for (let c = 0; c <= cols; c++) { ctx.beginPath(); ctx.moveTo(c * tw, 0); ctx.lineTo(c * tw, h * 0.78); ctx.stroke(); }
    for (let r = 0; r <= rows; r++) { ctx.beginPath(); ctx.moveTo(0, r * th); ctx.lineTo(w, r * th); ctx.stroke(); }
    for (let i = 0; i < 5; i++) {   // düşmüş fayans: altındaki harç görünür
      const c = (Math.random() * cols) | 0, r = (Math.random() * rows) | 0;
      ctx.fillStyle = "#3b3a37"; ctx.fillRect(c * tw + 2, r * th + 2, tw - 4, th - 4);
      speckle(ctx, w, h, 0, 0);
    }
    cracks(ctx, w, h * 0.78, 8, "rgba(10,10,10,.75)", 1.6);
    ctx.fillStyle = "#4b2024"; ctx.fillRect(0, h * 0.78, w, h * 0.22);
    ctx.fillStyle = "rgba(0,0,0,.5)"; for (let x = 0; x < w; x += w / 4) ctx.fillRect(x, h * 0.78, 4, h * 0.22);
    groove(ctx, 0, h * 0.78, w, h * 0.78, 5);
    cloud(ctx, w, h, "40,60,30", 0.22, 56, 2);   // küf
    streaks(ctx, w, h, 30, "60,40,20", 300, 0.45);
  } else if (style === 3) {
    // laboratuvar: steril paneller, gözlem camı şeridi, havalandırma ızgarası, biyotehlike işareti, sızan kara sıvı
    const pw = w / 4, ph = h * 0.72;
    for (let c = 0; c < 4; c++) { groove(ctx, c * pw, 0, c * pw, ph, 4); ctx.fillStyle = `rgba(255,255,255,${0.03 + (c % 2) * 0.05})`; ctx.fillRect(c * pw, 0, pw, ph); for (let by = 20; by < ph; by += 60) { bolt(ctx, c * pw + 10, by, 2.6); bolt(ctx, c * pw + pw - 10, by, 2.6); } }
    groove(ctx, 0, ph, w, ph, 5);
    ctx.fillStyle = "#1c2a2e"; ctx.fillRect(w * 0.08, h * 0.16, w * 0.38, h * 0.2);   // gözlem camı
    const gg = ctx.createLinearGradient(w * 0.08, h * 0.16, w * 0.46, h * 0.36);
    gg.addColorStop(0, "rgba(160,220,230,.28)"); gg.addColorStop(0.45, "rgba(160,220,230,0)"); gg.addColorStop(0.55, "rgba(255,255,255,.14)"); gg.addColorStop(1, "rgba(160,220,230,0)");
    ctx.fillStyle = gg; ctx.fillRect(w * 0.08, h * 0.16, w * 0.38, h * 0.2);
    ctx.strokeStyle = "#51616a"; ctx.lineWidth = 7; ctx.strokeRect(w * 0.08, h * 0.16, w * 0.38, h * 0.2);
    ctx.fillStyle = "#0f1315"; ctx.fillRect(w * 0.62, h * 0.12, w * 0.26, h * 0.22);   // havalandırma
    ctx.fillStyle = "#050607"; for (let y = h * 0.14; y < h * 0.32; y += 12) ctx.fillRect(w * 0.64, y, w * 0.22, 6);
    ctx.strokeStyle = "#5b666d"; ctx.lineWidth = 5; ctx.strokeRect(w * 0.62, h * 0.12, w * 0.26, h * 0.22);
    ctx.fillStyle = "#d2a90f"; ctx.beginPath(); ctx.arc(w * 0.78, h * 0.55, 34, 0, 7); ctx.fill();
    ctx.strokeStyle = "#14161a"; ctx.lineWidth = 5; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(w * 0.78 + Math.cos(i * 2.09) * 12, h * 0.55 + Math.sin(i * 2.09) * 12, 12, 0, 7); ctx.stroke(); }
    for (let i = 0; i < 7; i++) drip(ctx, rnd(0, w), rnd(0, h * 0.4), rnd(60, 220), "20,18,16", 0.55, rnd(2, 6));
    cloud(ctx, w, h, "90,70,40", 0.12, 70, 2);
  } else {
    // çekirdek: altıgen zırh plakaları, kırmızı akım hatları, kömürleşmiş yanık izleri
    const r = 38, dx = r * 1.5, dy = r * 1.732;
    for (let cx = 0, i = 0; cx < w + r; cx += dx, i++) for (let cy = (i % 2) * dy / 2; cy < h + r; cy += dy) {
      const v = 28 + ((Math.random() * 14) | 0);
      hexPlate(ctx, cx, cy, r - 2, `rgb(${v},${v + 4},${v + 8})`, "rgba(0,0,0,.8)");
    }
    for (let i = 0; i < 3; i++) {   // kırmızı kablo/akım hattı
      const x = w * (0.18 + i * 0.32);
      ctx.fillStyle = "#14171a"; ctx.fillRect(x - 9, 0, 18, h);
      ctx.fillStyle = "rgba(255,40,30,.8)"; ctx.fillRect(x - 2, 0, 4, h);
      const g = ctx.createLinearGradient(x - 22, 0, x + 22, 0); g.addColorStop(0, "rgba(255,40,30,0)"); g.addColorStop(0.5, "rgba(255,40,30,.22)"); g.addColorStop(1, "rgba(255,40,30,0)");
      ctx.fillStyle = g; ctx.fillRect(x - 22, 0, 44, h);
      for (let y = 20; y < h; y += 70) { bolt(ctx, x - 9, y, 3); bolt(ctx, x + 9, y, 3); }
    }
    for (let i = 0; i < 5; i++) blob(ctx, rnd(0, w), rnd(0, h), rnd(30, 90), "0,0,0", 0.35);   // yanık
    streaks(ctx, w, h, 22, "255,40,30", 160, 0.12);
  }
  // alt şerit: tehlike bandı (çekirdekte kırmızı-siyah, laboratuvarda ince sarı)
  const sy = h * 0.84, sh2 = style === 3 ? h * 0.025 : h * 0.045;
  ctx.fillStyle = style === 4 ? "#7a1410" : "#b8921a"; ctx.fillRect(0, sy, w, sh2);
  ctx.fillStyle = "#14161a";
  for (let x = -30; x < w; x += 38) { ctx.beginPath(); ctx.moveTo(x, sy + sh2); ctx.lineTo(x + 19, sy + sh2); ctx.lineTo(x + 31, sy); ctx.lineTo(x + 12, sy); ctx.fill(); }
  ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.fillRect(0, sy, w, sh2);
  // süpürgelik ve kenar kirlenmesi
  const bg = ctx.createLinearGradient(0, h * 0.9, 0, h); bg.addColorStop(0, "rgba(0,0,0,0)"); bg.addColorStop(1, "rgba(0,0,0,.7)");
  ctx.fillStyle = bg; ctx.fillRect(0, h * 0.9, w, h * 0.1);
  vgrad(ctx, w, h, [[0, "rgba(0,0,0,.55)"], [0.18, "rgba(0,0,0,0)"], [0.75, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,.45)"]]);
  scratches(ctx, w, h, 70, 0.25);
  if (dmg) {
    blob(ctx, rnd(w * .25, w * .75), rnd(h * .2, h * .5), rnd(36, 64), "6,6,6", 0.95);
    cracks(ctx, w, h, 12, "rgba(8,8,8,.85)", 2.2);
    blob(ctx, rnd(0, w), rnd(h * .1, h * .6), rnd(60, 110), "0,0,0", 0.45);
    ctx.strokeStyle = "rgba(210,130,30,.8)"; ctx.lineWidth = 2.5;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(w / 2 + rnd(-20, 20), h * 0.4); ctx.bezierCurveTo(w / 2 + rnd(-70, 70), h * 0.55, w / 2 + rnd(-70, 70), h * 0.7, w / 2 + rnd(-40, 40), h * 0.85); ctx.stroke(); }
    for (let i = 0; i < 6; i++) drip(ctx, rnd(0, w), rnd(0, h * 0.5), rnd(80, 260), BLOOD, 0.45, rnd(2, 5));
  }
}

// ------------------------------------------------------------------ zemin (v5)
function drawFloor(ctx, w, h, style, dmg) {
  const base = ["#676d70", "#3a4045", "#4c4f52", "#8e9a9a", "#1c2024"][style];
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  cloud(ctx, w, h, "0,0,0", 0.3, 80, 3);
  cloud(ctx, w, h, "210,210,210", 0.1, 50, 2);
  speckle(ctx, w, h, 9000, 0.55);
  speckle(ctx, w, h, 2200, 0.25, 1);
  if (style === 0) {
    groove(ctx, w / 2, 0, w / 2, h, 5); groove(ctx, 0, h / 2, w, h / 2, 5);
    cracks(ctx, w, h, 7, "rgba(8,8,8,.8)", 2);
    for (let i = 0; i < 6; i++) blob(ctx, rnd(0, w), rnd(0, h), rnd(20, 70), "14,16,18", 0.28);
    for (let i = 0; i < 4; i++) blob(ctx, rnd(0, w), rnd(0, h), rnd(20, 50), "30,56,36", 0.2);
    blob(ctx, rnd(w * .2, w * .8), rnd(h * .2, h * .8), rnd(26, 48), "4,4,4", 0.5);   // yağ
  } else if (style === 1) {
    // baklavalı sac: eğik çıkıntılar (açık/koyu kenar)
    const sx = 24, sy2 = 16;
    for (let y = 0, r = 0; y < h + sy2; y += sy2, r++) for (let x = (r % 2) * sx / 2; x < w + sx; x += sx) {
      ctx.save(); ctx.translate(x, y); ctx.rotate((r % 2 ? 1 : -1) * 0.7);
      ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fillRect(-9, -2.5, 18, 5);
      ctx.fillStyle = "rgba(140,148,154,.8)"; ctx.fillRect(-8.5, -3, 17, 3);
      ctx.restore();
    }
    groove(ctx, 0, 0, w, 0, 6); groove(ctx, 0, 0, 0, h, 6); groove(ctx, w / 2, 0, w / 2, h, 4); groove(ctx, 0, h / 2, w, h / 2, 4);
    for (let bx = 18; bx < w; bx += 64) { bolt(ctx, bx, 12, 3.6); bolt(ctx, bx, h / 2 + 12, 3.6); }
    rustBloom(ctx, w, h, 12, 60);
    for (let i = 0; i < 5; i++) blob(ctx, rnd(0, w), rnd(0, h), rnd(18, 50), "4,4,4", 0.4);   // yağ
    cloud(ctx, w, h, "20,12,6", 0.25, 40, 2);
  } else if (style === 2) {
    const n = 8, tw = w / n;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const dark = (r + c) % 2;
      const v = (dark ? 70 : 96) + ((Math.random() * 12) | 0);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`; ctx.fillRect(c * tw, r * tw, tw, tw);
      ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.fillRect(c * tw + 2, r * tw + 2, tw - 4, 4);
    }
    ctx.strokeStyle = "rgba(0,0,0,.75)"; ctx.lineWidth = 3;
    for (let i = 0; i <= n; i++) { ctx.beginPath(); ctx.moveTo(i * tw, 0); ctx.lineTo(i * tw, h); ctx.moveTo(0, i * tw); ctx.lineTo(w, i * tw); ctx.stroke(); }
    cracks(ctx, w, h, 9, "rgba(8,8,8,.8)", 1.8);
    for (let i = 0; i < 4; i++) { const c = (Math.random() * n) | 0, r = (Math.random() * n) | 0; ctx.fillStyle = "#262422"; ctx.fillRect(c * tw + 3, r * tw + 3, tw - 6, tw - 6); }
    for (let i = 0; i < 5; i++) blob(ctx, rnd(0, w), rnd(0, h), rnd(16, 48), "46,12,12", 0.3);
  } else if (style === 3) {
    // epoksi zemin: sarı rehber çizgisi, parlama izleri, dökülmüş sıvı
    groove(ctx, 0, h * 0.5, w, h * 0.5, 3);
    ctx.fillStyle = "#c2a21c"; ctx.fillRect(0, h * 0.18, w, 14); ctx.fillRect(0, h * 0.82, w, 14);
    ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(0, h * 0.18 + 14, w, 3); ctx.fillRect(0, h * 0.82 + 14, w, 3);
    for (let i = 0; i < 18; i++) { const x = rnd(0, w), y = rnd(0, h); ctx.strokeStyle = "rgba(255,255,255,.1)"; ctx.lineWidth = rnd(1, 3); ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + rnd(-60, 60), y + rnd(-30, 30), x + rnd(-120, 120), y + rnd(-60, 60)); ctx.stroke(); }
    for (let i = 0; i < 6; i++) blob(ctx, rnd(0, w), rnd(0, h), rnd(16, 56), "30,26,20", 0.35);
    for (let i = 0; i < 3; i++) blob(ctx, rnd(0, w), rnd(0, h), rnd(10, 30), "20,50,30", 0.35);
    cracks(ctx, w, h, 3, "rgba(30,30,30,.6)", 1.4);
  } else {
    // ızgara zemin: delikli grating, altta kızıl ışıltı
    const g = 32;
    ctx.fillStyle = "#090a0c"; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += g) for (let x = 0; x < w; x += g) {
      const gl = ctx.createLinearGradient(x, y, x, y + g); gl.addColorStop(0, "rgba(120,20,14,.55)"); gl.addColorStop(1, "rgba(30,4,4,.5)");
      ctx.fillStyle = gl; ctx.fillRect(x + 5, y + 5, g - 10, g - 10);
    }
    ctx.strokeStyle = "#3c4349"; ctx.lineWidth = 5;
    for (let i = 0; i <= w; i += g) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke(); }
    ctx.strokeStyle = "rgba(255,255,255,.12)"; ctx.lineWidth = 1.5;
    for (let i = 0; i <= w; i += g) { ctx.beginPath(); ctx.moveTo(i - 1.5, 0); ctx.lineTo(i - 1.5, h); ctx.moveTo(0, i - 1.5); ctx.lineTo(w, i - 1.5); ctx.stroke(); }
    groove(ctx, 0, 0, w, 0, 8); groove(ctx, 0, 0, 0, h, 8);
    cloud(ctx, w, h, "0,0,0", 0.3, 40, 2);
    speckle(ctx, w, h, 3000, 0.4);
  }
  scratches(ctx, w, h, 60, 0.2);
  if (dmg) {
    blob(ctx, rnd(w * .3, w * .7), rnd(h * .3, h * .7), rnd(54, 96), BLOOD, 0.85);
    blob(ctx, rnd(w * .3, w * .7), rnd(h * .3, h * .7), rnd(28, 50), "58,4,6", 0.75);
    for (let i = 0; i < 40; i++) blob(ctx, rnd(0, w), rnd(0, h), rnd(1, 4), BLOOD, 0.75);
    ctx.strokeStyle = `rgba(${BLOOD},.72)`; ctx.lineCap = "round";
    for (let i = 0; i < 2; i++) {
      ctx.lineWidth = rnd(8, 16);
      ctx.beginPath();
      let x = rnd(0, w), y = 0;
      ctx.moveTo(x, y);
      for (let s = 0; s < 7; s++) { x += rnd(-18, 18); y += h / 7; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  }
  vgrad(ctx, w, h, [[0, "rgba(0,0,0,.22)"], [0.5, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,.22)"]]);
}

function drawCeil(ctx, w, h) {
  ctx.fillStyle = "#34383b"; ctx.fillRect(0, 0, w, h);
  cloud(ctx, w, h, "0,0,0", 0.35, 80, 3);
  speckle(ctx, w, h, 6000, 0.5);
  const n = 2, pw = w / n;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    ctx.fillStyle = `rgba(255,255,255,${0.04 + Math.random() * 0.05})`; ctx.fillRect(c * pw + 4, r * pw + 4, pw - 8, pw - 8);
    groove(ctx, c * pw, r * pw, c * pw + pw, r * pw, 5); groove(ctx, c * pw, r * pw, c * pw, r * pw + pw, 5);
    for (const [bx, by] of [[14, 14], [pw - 14, 14], [14, pw - 14], [pw - 14, pw - 14]]) bolt(ctx, c * pw + bx, r * pw + by, 4);
  }
  for (let i = 0; i < 7; i++) { const x = rnd(0, w), y = rnd(0, h), r = rnd(30, 80); const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, "rgba(96,70,26,.4)"); g.addColorStop(1, "rgba(96,70,26,0)"); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < 5; i++) drip(ctx, rnd(0, w), rnd(0, h * 0.7), rnd(30, 90), "20,18,14", 0.4, 3);
  if (Math.random() < 0.5) { ctx.fillStyle = "#050607"; ctx.fillRect(w * rnd(0.05, 0.5), h * rnd(0.05, 0.5), w * 0.3, h * 0.3); }
  scratches(ctx, w, h, 30, 0.18);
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
  for (let s = 0; s < 5; s++) {
    T.wall.push(make(512, 512, (c, w, h) => drawWall(c, w, h, s, false), { repeat: true, aniso: 8, normal: 3.2 }));
    T.wallDmg.push(make(512, 512, (c, w, h) => drawWall(c, w, h, s, true), { repeat: true, aniso: 8, normal: 3.2 }));
    T.floor.push(make(512, 512, (c, w, h) => drawFloor(c, w, h, s, false), { repeat: true, aniso: 8, normal: 3.0 }));
    T.floorDmg.push(make(512, 512, (c, w, h) => drawFloor(c, w, h, s, true), { repeat: true, aniso: 8, normal: 3.0 }));
  }
  T.ceil = [make(512, 512, drawCeil, { repeat: true, normal: 2.5 }), make(512, 512, drawCeil, { repeat: true, normal: 2.5 })];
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
  const L = { logical: 128, normal: 3.0, aniso: 4 };
  T.barrel = [make(256, 256, (c, w, h) => drawBarrel(c, w, h, "#7a2a1c"), { repeat: true, ...L }), make(256, 256, (c, w, h) => drawBarrel(c, w, h, "#2d4a58"), { repeat: true, ...L }), make(256, 256, (c, w, h) => drawBarrel(c, w, h, "#8a7a1a"), { repeat: true, ...L })];
  T.crate = [0, 1, 2].map(() => make(256, 256, drawCrate, L));
  T.machine = ["#4c5961", "#4f5a4a", "#5a4d44"].map((tint) => make(256, 256, (c, w, h) => drawMachine(c, w, h, tint), L));
  T.rackBox = [0, 1, 2].map(() => make(128, 128, drawRackBox, { logical: 64, normal: 2.5 }));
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
