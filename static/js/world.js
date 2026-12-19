// Fabrika haritasını sahnede kurar: zemin, duvarlar, kasalar, jeneratör, terminal, sigortalar, pikaplar.
import * as THREE from "three";
import { CS } from "./shared.js";

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function noise(ctx, w, h, n, a) {
  for (let i = 0; i < n; i++) {
    const v = (Math.random() * 60) | 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${Math.random() * a})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
}

export function buildWorld(scene, info) {
  const W = info.rows[0].length;
  const H = info.rows.length;
  const root = new THREE.Group();
  scene.add(root);
  const wallH = info.wh;
  const dyn = { fuses: [], ammo: [], meds: [], notes: [], gateMeshes: [], lights: [], gen: null, term: null, genLamps: [], flicker: [] };

  // --- dokular
  const floorTex = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#34383c";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#23262a";
    ctx.lineWidth = 3;
    ctx.strokeRect(1, 1, w - 2, h - 2);
    ctx.beginPath();
    ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
    ctx.lineWidth = 1;
    ctx.stroke();
    noise(ctx, w, h, 1400, 0.35);
    ctx.fillStyle = "rgba(20,10,0,0.18)";
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, 6 + Math.random() * 22, 0, 7); ctx.fill(); }
  });
  floorTex.repeat.set(1, 1);
  const wallTex = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#4b5157";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#3b4045";
    for (let y = 0; y < h; y += 64) ctx.fillRect(0, y, w, 3);
    for (let x = 0; x < w; x += 128) ctx.fillRect(x, 0, 3, h);
    ctx.fillStyle = "#c9a31a";
    ctx.fillRect(0, h - 40, w, 14);
    ctx.fillStyle = "#16181b";
    for (let x = -20; x < w; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, h - 26); ctx.lineTo(x + 18, h - 26); ctx.lineTo(x + 30, h - 40); ctx.lineTo(x + 12, h - 40);
      ctx.fill();
    }
    noise(ctx, w, h, 1600, 0.4);
    ctx.fillStyle = "rgba(60,20,0,0.25)";
    for (let i = 0; i < 4; i++) ctx.fillRect(Math.random() * w, 0, 2 + Math.random() * 6, 40 + Math.random() * 120);
  });
  const crateTex = canvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#6b5532";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#3a2c16";
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(w, h); ctx.moveTo(w, 0); ctx.lineTo(0, h);
    ctx.stroke();
    noise(ctx, w, h, 500, 0.4);
  });

  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.92, metalness: 0.08 });
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9, metalness: 0.05 });
  const crateMat = new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.95 });
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 1 });

  // --- zemin ve tavan (hücre başına tek mesh yerine InstancedMesh)
  const floorCells = [];
  const wallCells = [];
  const crateCells = [];
  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      const ch = info.rows[z][x];
      if (ch === "#") wallCells.push([x, z]);
      else if (ch === "x") { crateCells.push([x, z]); floorCells.push([x, z]); }
      else if (ch === "D" || ch === "G" || ch === "T") floorCells.push([x, z]);
      else floorCells.push([x, z]);
    }
  }
  const tileGeo = new THREE.PlaneGeometry(CS, CS);
  tileGeo.rotateX(-Math.PI / 2);
  const floor = new THREE.InstancedMesh(tileGeo, floorMat, floorCells.length);
  const ceilGeo = new THREE.PlaneGeometry(CS, CS);
  ceilGeo.rotateX(Math.PI / 2);
  const ceil = new THREE.InstancedMesh(ceilGeo, ceilMat, floorCells.length);
  const m4 = new THREE.Matrix4();
  floorCells.forEach(([x, z], i) => {
    m4.makeTranslation((x + 0.5) * CS, 0, (z + 0.5) * CS);
    floor.setMatrixAt(i, m4);
    m4.makeTranslation((x + 0.5) * CS, wallH, (z + 0.5) * CS);
    ceil.setMatrixAt(i, m4);
  });
  root.add(floor, ceil);

  // sadece boşluğa bakan duvar hücreleri çizilir
  const isFloorish = (x, z) => x >= 0 && z >= 0 && x < W && z < H && info.rows[z][x] !== "#";
  const wallList = wallCells.filter(([x, z]) => isFloorish(x + 1, z) || isFloorish(x - 1, z) || isFloorish(x, z + 1) || isFloorish(x, z - 1));
  const wallGeo = new THREE.BoxGeometry(CS, wallH, CS);
  const walls = new THREE.InstancedMesh(wallGeo, wallMat, wallList.length);
  wallList.forEach(([x, z], i) => {
    m4.makeTranslation((x + 0.5) * CS, wallH / 2, (z + 0.5) * CS);
    walls.setMatrixAt(i, m4);
  });
  root.add(walls);

  const crateGeo = new THREE.BoxGeometry(CS * 0.78, CS * 0.78, CS * 0.78);
  const crates = new THREE.InstancedMesh(crateGeo, crateMat, crateCells.length);
  crateCells.forEach(([x, z], i) => {
    const s = 0.85 + ((x * 7 + z * 13) % 5) * 0.06;
    m4.makeScale(1, s, 1);
    m4.setPosition((x + 0.5) * CS, (CS * 0.78 * s) / 2, (z + 0.5) * CS);
    crates.setMatrixAt(i, m4);
  });
  root.add(crates);

  // --- tavan lambaları (bazıları titrer) + zayıf ortam ışığı
  const lampGeo = new THREE.BoxGeometry(1.6, 0.08, 0.35);
  const lampOn = new THREE.MeshStandardMaterial({ color: 0xdfe8ff, emissive: 0xaec6ff, emissiveIntensity: 1.1 });
  const lampOff = new THREE.MeshStandardMaterial({ color: 0x222428, emissive: 0x000000 });
  const lampPoints = [];
  const lampSpots = floorCells.filter(([x, z]) => x % 4 === 1 && z % 4 === 2 && info.rows[z][x] === ".");
  lampSpots.forEach(([x, z], i) => {
    const working = ((x * 31 + z * 17) % 5) < 3;
    const lamp = new THREE.Mesh(lampGeo, working ? lampOn.clone() : lampOff);
    lamp.position.set((x + 0.5) * CS, wallH - 0.08, (z + 0.5) * CS);
    root.add(lamp);
    if (working) {
      lampPoints.push([x, z, lamp]);
    }
  });
  // Yalnızca birkaç yakın ışık oyuncuya bağlı olarak güncellenir (performans)
  const POOL = 4;
  const pool = [];
  for (let i = 0; i < POOL; i++) {
    const l = new THREE.PointLight(0xaec6ff, 0, 15, 1.8);
    scene.add(l);
    pool.push(l);
  }
  dyn.lampPoints = lampPoints;
  dyn.pool = pool;

  // --- jeneratör
  const gen = new THREE.Group();
  gen.position.set(info.gen[0], 0, info.gen[1]);
  const gBody = new THREE.Mesh(new THREE.BoxGeometry(CS * 0.85, 2.4, CS * 0.85), new THREE.MeshStandardMaterial({ color: 0x3d4a52, roughness: 0.5, metalness: 0.7 }));
  gBody.position.y = 1.2;
  gen.add(gBody);
  const slotMat = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.MeshStandardMaterial({ color: 0x1a0c0c, emissive: 0xff2a1f, emissiveIntensity: 0.9 });
    slotMat.push(m);
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.55, 0.1), m);
    s.position.set(-0.7 + i * 0.7, 1.6, CS * 0.425 + 0.03);
    gen.add(s);
    const s2 = s.clone();
    s2.position.z = -(CS * 0.425 + 0.03);
    s2.material = m;
    gen.add(s2);
  }
  const genLight = new THREE.PointLight(0xff3a2a, 1.4, 14, 1.8);
  genLight.position.set(0, 2.9, 0);
  gen.add(genLight);
  dyn.gen = gen;
  dyn.genSlots = slotMat;
  dyn.genLight = genLight;
  root.add(gen);

  // --- terminal
  const term = new THREE.Group();
  term.position.set(info.term[0], 0, info.term[1]);
  const tBody = new THREE.Mesh(new THREE.BoxGeometry(CS * 0.8, 1.3, CS * 0.6), new THREE.MeshStandardMaterial({ color: 0x23282d, roughness: 0.5, metalness: 0.6 }));
  tBody.position.y = 0.65;
  term.add(tBody);
  const scrCanvas = document.createElement("canvas");
  scrCanvas.width = 256;
  scrCanvas.height = 128;
  const scrTex = new THREE.CanvasTexture(scrCanvas);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.1), new THREE.MeshBasicMaterial({ map: scrTex, toneMapped: false }));
  scr.position.set(-CS * 0.4 - 0.02, 1.7, 0);
  scr.rotation.y = -Math.PI / 2;
  term.add(scr);
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.9, 1.0), new THREE.MeshStandardMaterial({ color: 0x23282d }));
  post.position.set(-CS * 0.4 - 0.02, 1.2, 0);
  term.add(post);
  const termLight = new THREE.PointLight(0x2aff7a, 0.9, 12, 1.8);
  termLight.position.set(-CS * 0.4 - 1.2, 1.9, 0);
  term.add(termLight);
  dyn.term = term;
  dyn.termCtx = scrCanvas.getContext("2d");
  dyn.termTex = scrTex;
  dyn.termLight = termLight;
  root.add(term);

  // --- kapı (jeneratör çalışınca açılır)
  const gateMat = new THREE.MeshStandardMaterial({ color: 0x7a1b17, roughness: 0.5, metalness: 0.6, emissive: 0x330000, emissiveIntensity: 0.6 });
  for (const [cx, cz] of info.gate) {
    const g = new THREE.Mesh(new THREE.BoxGeometry(CS, wallH * 0.97, CS * 0.45), gateMat);
    g.position.set((cx + 0.5) * CS, wallH / 2, (cz + 0.5) * CS);
    root.add(g);
    dyn.gateMeshes.push(g);
  }

  // --- sigortalar, cephane, ilk yardım, notlar
  const fuseMat = new THREE.MeshStandardMaterial({ color: 0xc8ff3a, emissive: 0xc8ff3a, emissiveIntensity: 1.5 });
  info.fuses.forEach((p, i) => {
    const m = new THREE.Group();
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.6, 10), fuseMat);
    const cap1 = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 10), new THREE.MeshStandardMaterial({ color: 0x888d93, metalness: 0.8, roughness: 0.4 }));
    cap1.position.y = 0.34;
    const cap2 = cap1.clone();
    cap2.position.y = -0.34;
    m.add(c, cap1, cap2);
    m.position.set(p[0], 1.0, p[1]);
    root.add(m);
    dyn.fuses.push({ obj: m, base: 1.0 });
  });
  const ammoMat = new THREE.MeshStandardMaterial({ color: 0x2a6fd0, emissive: 0x2a6fd0, emissiveIntensity: 0.7, roughness: 0.5 });
  info.ammo.forEach((p) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.35), ammoMat);
    m.position.set(p[0], 0.2, p[1]);
    root.add(m);
    dyn.ammo.push(m);
  });
  const medMat = new THREE.MeshStandardMaterial({ color: 0xe9ecef, emissive: 0x335533, emissiveIntensity: 0.5 });
  const crossMat = new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff2a2a, emissiveIntensity: 0.8 });
  info.meds.forEach((p) => {
    const m = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.36, 0.4), medMat);
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.1), crossMat);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.28), crossMat);
    c1.position.y = c2.position.y = 0.2;
    m.add(b, c1, c2);
    m.position.set(p[0], 0.22, p[1]);
    root.add(m);
    dyn.meds.push(m);
  });
  const noteMat = new THREE.MeshStandardMaterial({ color: 0xf1e6b8, emissive: 0x5a4b1a, emissiveIntensity: 0.8 });
  info.notes.forEach((p) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.4), noteMat);
    m.position.set(p[0], 0.05, p[1]);
    m.rotation.y = Math.random() * 3;
    root.add(m);
    dyn.notes.push(m);
  });

  // --- harita sınırı için eşya: bakım koridoru boruları ve süs
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x5b4a30, roughness: 0.6, metalness: 0.6 });
  for (let i = 0; i < 26; i++) {
    const cx = 1 + ((i * 7) % (W - 2));
    const cz = 1 + ((i * 11) % (H - 2));
    if (info.rows[cz][cx] !== ".") continue;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, CS, 8), pipeMat);
    p.rotation.z = Math.PI / 2;
    p.position.set((cx + 0.5) * CS, wallH - 0.4, (cz + 0.5) * CS);
    root.add(p);
  }

  dyn.root = root;
  dyn.setGateOpen = (open) => {
    for (const g of dyn.gateMeshes) g.visible = !open;
  };
  dyn.setFuseVisible = (i, v) => {
    if (dyn.fuses[i]) dyn.fuses[i].obj.visible = v;
  };
  dyn.setFusePos = (i, x, z) => {
    if (dyn.fuses[i]) dyn.fuses[i].obj.position.set(x, 1.0, z);
  };
  dyn.setSlots = (n) => {
    dyn.genSlots.forEach((m, i) => {
      const on = i < n;
      m.emissive.setHex(on ? 0x39ff6a : 0xff2a1f);
      m.emissiveIntensity = on ? 1.4 : 0.9;
    });
    dyn.genLight.color.setHex(n >= 3 ? 0x39ff6a : 0xff3a2a);
  };
  dyn.drawTerminal = (progress, lines) => {
    const ctx = dyn.termCtx;
    ctx.fillStyle = "#031208";
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = "#39ff6a";
    ctx.font = "bold 14px monospace";
    ctx.fillText("WRONG.EXE  // KRONOS", 8, 18);
    ctx.font = "12px monospace";
    lines.forEach((t, i) => ctx.fillText(t, 8, 40 + i * 15));
    ctx.strokeStyle = "#39ff6a";
    ctx.strokeRect(8, 96, 240, 18);
    ctx.fillRect(10, 98, Math.round(236 * progress), 14);
    dyn.termTex.needsUpdate = true;
  };
  dyn.drawTerminal(0, ["> VİRÜS AKTİF", "> TERMİNAL KİLİTLİ", "> SİLME KOMUTU BEKLENİYOR"]);
  return dyn;
}

// Oyuncuya en yakın tavan lambalarına ışık havuzunu ata; bazıları titrer.
export function updateLamps(dyn, px, pz, time) {
  const list = dyn.lampPoints.map(([x, z, lamp]) => {
    const wx = (x + 0.5) * CS, wz = (z + 0.5) * CS;
    return { lamp, wx, wz, d: (wx - px) ** 2 + (wz - pz) ** 2 };
  });
  list.sort((a, b) => a.d - b.d);
  const n = dyn.pool.length;
  for (let i = 0; i < n; i++) {
    const L = dyn.pool[i];
    const it = list[i];
    if (!it || it.d > 20 * 20) { L.intensity = 0; continue; }
    L.position.set(it.wx, 3.1, it.wz);
    const seed = Math.floor(it.wx * 3 + it.wz * 7);
    const flick = Math.sin(time * 13 + seed) * Math.sin(time * 5.3 + seed * 2) > 0.82 ? 0.15 : 1;
    L.intensity = 6 * flick;
    it.lamp.material.emissiveIntensity = flick > 0.5 ? 1.1 : 0.1;
  }
}
