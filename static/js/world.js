// Fabrikanın 3 katını sahnede kurar: zemin, duvarlar, kapılar, dolaplar, görev makineleri, eşyalar, cesetler, su birikintileri, tabelalar.
import * as THREE from "three";
import { CS, Grid, openSide } from "./shared.js";
import { createItem, createContainer, setContainerOpen, createBody, makeSign, SUITS } from "./models.js";
import { t } from "./i18n.js";

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (repeat) tex.repeat.set(repeat[0], repeat[1]);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function noise(ctx, w, h, n, a) {
  for (let i = 0; i < n; i++) {
    const v = (Math.random() * 60) | 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${Math.random() * a})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
}

// kat temaları: [zemin rengi, duvar rengi, ışık rengi, acil ışık]
const THEMES = [
  { floor: 0x7d8a90, wall: 0x8a949a, lamp: 0xa9c0d8 },   // bodrum: soğuk, nemli
  { floor: 0x9a9a8a, wall: 0xa7a79a, lamp: 0xd6dcc0 },   // üretim: soluk yeşil-sarı
  { floor: 0x8a7a80, wall: 0x9a8a90, lamp: 0xf0d0d0 },   // kontrol: sıcak kırmızımsı
];

export function buildWorld(scene, map) {
  const cs = map.cs || CS;
  const wallH = map.wh;
  const W = map.levels[0].rows[0].length;
  const H = map.levels[0].rows.length;
  const world = { levels: [], grids: [], doors: [], conts: [], tasks: [], items: new Map(), pool: [], lift: map.lift, W, H, cs };

  // ---- ortak dokular / malzemeler
  const floorTex = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#34383c"; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#23262a"; ctx.lineWidth = 3; ctx.strokeRect(1, 1, w - 2, h - 2);
    ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.lineWidth = 1; ctx.stroke();
    noise(ctx, w, h, 1400, 0.35);
    ctx.fillStyle = "rgba(20,10,0,0.18)";
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, 6 + Math.random() * 22, 0, 7); ctx.fill(); }
  });
  const wallTex = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#4b5157"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#3b4045";
    for (let y = 0; y < h; y += 64) ctx.fillRect(0, y, w, 3);
    for (let x = 0; x < w; x += 128) ctx.fillRect(x, 0, 3, h);
    ctx.fillStyle = "#c9a31a"; ctx.fillRect(0, h - 40, w, 14);
    ctx.fillStyle = "#16181b";
    for (let x = -20; x < w; x += 36) { ctx.beginPath(); ctx.moveTo(x, h - 26); ctx.lineTo(x + 18, h - 26); ctx.lineTo(x + 30, h - 40); ctx.lineTo(x + 12, h - 40); ctx.fill(); }
    noise(ctx, w, h, 1600, 0.4);
    ctx.fillStyle = "rgba(60,20,0,0.25)";
    for (let i = 0; i < 4; i++) ctx.fillRect(Math.random() * w, 0, 2 + Math.random() * 6, 40 + Math.random() * 120);
  });
  const crateTex = canvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#6b5532"; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#3a2c16"; ctx.lineWidth = 6; ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w, h); ctx.moveTo(w, 0); ctx.lineTo(0, h); ctx.stroke();
    noise(ctx, w, h, 500, 0.4);
  });
  const machineTex = canvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#2e353b"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1b2024";
    for (let y = 8; y < h; y += 22) ctx.fillRect(8, y, w - 16, 10);
    ctx.fillStyle = "#c9a31a"; ctx.fillRect(0, h - 10, w, 10);
    const cols = ["#ff3b2f", "#39ff6a", "#ffb02e"];
    for (let i = 0; i < 6; i++) { ctx.fillStyle = cols[i % 3]; ctx.fillRect(14 + i * 18, 12 + (i % 2) * 22, 6, 6); }
    noise(ctx, w, h, 600, 0.4);
  });
  const ventTex = canvasTex(64, 64, (ctx, w, h) => {
    ctx.fillStyle = "#15181b"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#050607";
    for (let y = 6; y < h; y += 10) ctx.fillRect(4, y, w - 8, 5);
    ctx.strokeStyle = "#555d64"; ctx.lineWidth = 3; ctx.strokeRect(1, 1, w - 2, h - 2);
  });
  const shelfTex = canvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#26303a"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#6a5128";
    for (let y = 10; y < h; y += 32) ctx.fillRect(0, y, w, 6);
    ctx.fillStyle = "#4a3a1f";
    for (let i = 0; i < 12; i++) ctx.fillRect(Math.random() * w, 14 + Math.floor(Math.random() * 4) * 32 - 18, 14 + Math.random() * 14, 14 + Math.random() * 6);
    noise(ctx, w, h, 400, 0.3);
  });

  const crateMat = new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.95 });
  const machineMat = new THREE.MeshStandardMaterial({ map: machineTex, roughness: 0.6, metalness: 0.5 });
  const shelfMat = new THREE.MeshStandardMaterial({ map: shelfTex, roughness: 0.8, metalness: 0.2 });
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 1 });
  const colMat = new THREE.MeshStandardMaterial({ color: 0x555b60, roughness: 0.7, metalness: 0.3 });
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x5b4a30, roughness: 0.6, metalness: 0.6 });
  const ventMat = new THREE.MeshStandardMaterial({ map: ventTex, roughness: 0.8 });
  const lampGeo = new THREE.BoxGeometry(1.6, 0.08, 0.35);
  const tileGeo = new THREE.PlaneGeometry(cs, cs); tileGeo.rotateX(-Math.PI / 2);
  const ceilGeo = new THREE.PlaneGeometry(cs, cs); ceilGeo.rotateX(Math.PI / 2);
  const wallGeo = new THREE.BoxGeometry(cs, wallH, cs);
  const m4 = new THREE.Matrix4();

  map.levels.forEach((info, lv) => {
    const th = THEMES[lv] || THEMES[0];
    const grid = new Grid(info);
    world.grids.push(grid);
    const group = new THREE.Group();
    group.visible = false;
    scene.add(group);
    const L = { group, lamps: [], signs: [], itemsGroup: new THREE.Group(), info };
    group.add(L.itemsGroup);
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, color: th.floor, roughness: 0.92, metalness: 0.08 });
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, color: th.wall, roughness: 0.9, metalness: 0.05 });

    const floorCells = [], wallCells = [], propCells = { x: [], M: [], r: [], p: [] };
    for (let z = 0; z < H; z++) {
      for (let x = 0; x < W; x++) {
        const ch = info.rows[z][x];
        if (ch === "#") { wallCells.push([x, z]); continue; }
        floorCells.push([x, z]);
        if (propCells[ch]) propCells[ch].push([x, z]);
      }
    }
    const floor = new THREE.InstancedMesh(tileGeo, floorMat, floorCells.length);
    const ceil = new THREE.InstancedMesh(ceilGeo, ceilMat, floorCells.length);
    floorCells.forEach(([x, z], i) => {
      m4.makeTranslation((x + 0.5) * cs, 0, (z + 0.5) * cs); floor.setMatrixAt(i, m4);
      m4.makeTranslation((x + 0.5) * cs, wallH, (z + 0.5) * cs); ceil.setMatrixAt(i, m4);
    });
    group.add(floor, ceil);

    const near = (x, z) => x >= 0 && z >= 0 && x < W && z < H && info.rows[z][x] !== "#";
    const wl = wallCells.filter(([x, z]) => near(x + 1, z) || near(x - 1, z) || near(x, z + 1) || near(x, z - 1));
    const walls = new THREE.InstancedMesh(wallGeo, wallMat, wl.length);
    wl.forEach(([x, z], i) => { m4.makeTranslation((x + 0.5) * cs, wallH / 2, (z + 0.5) * cs); walls.setMatrixAt(i, m4); });
    group.add(walls);

    // --- kasalar
    const crates = new THREE.InstancedMesh(new THREE.BoxGeometry(cs * 0.78, cs * 0.78, cs * 0.78), crateMat, propCells.x.length);
    propCells.x.forEach(([x, z], i) => {
      const s = 0.85 + ((x * 7 + z * 13) % 5) * 0.06;
      m4.makeScale(1, s, 1); m4.setPosition((x + 0.5) * cs, (cs * 0.78 * s) / 2, (z + 0.5) * cs);
      crates.setMatrixAt(i, m4);
    });
    group.add(crates);
    // --- makineler
    const machines = new THREE.InstancedMesh(new THREE.BoxGeometry(cs * 0.9, 2.5, cs * 0.9), machineMat, propCells.M.length);
    propCells.M.forEach(([x, z], i) => {
      const s = 0.9 + ((x * 5 + z * 3) % 4) * 0.08;
      m4.makeScale(1, s, 1); m4.setPosition((x + 0.5) * cs, (2.5 * s) / 2, (z + 0.5) * cs);
      machines.setMatrixAt(i, m4);
    });
    group.add(machines);
    // --- raflar
    const racks = new THREE.InstancedMesh(new THREE.BoxGeometry(cs * 0.92, 2.9, cs * 0.5), shelfMat, propCells.r.length);
    propCells.r.forEach(([x, z], i) => {
      const alongX = !(info.rows[z][x - 1] === "r" || info.rows[z][x + 1] === "r");   // yan yana ise raf sırası x boyunca
      m4.makeRotationY(alongX ? Math.PI / 2 : 0);
      m4.setPosition((x + 0.5) * cs, 1.45, (z + 0.5) * cs);
      racks.setMatrixAt(i, m4);
    });
    group.add(racks);
    // --- kolonlar
    const cols = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.55, 0.55, wallH, 10), colMat, propCells.p.length);
    propCells.p.forEach(([x, z], i) => { m4.makeTranslation((x + 0.5) * cs, wallH / 2, (z + 0.5) * cs); cols.setMatrixAt(i, m4); });
    group.add(cols);

    // --- süs borular
    for (let i = 0; i < 22; i++) {
      const cx = 1 + ((i * 7 + lv * 3) % (W - 2)), cz = 1 + ((i * 11 + lv * 5) % (H - 2));
      if (info.rows[cz][cx] !== ".") continue;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, cs, 8), pipeMat);
      p.rotation.z = Math.PI / 2;
      p.position.set((cx + 0.5) * cs, wallH - 0.4, (cz + 0.5) * cs);
      group.add(p);
    }

    // --- tavan lambaları: bir kısmı çalışır, bir kısmı titrer (bozuk), bir kısmı tamamen ölü
    const houseMat = new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: 0.8, metalness: 0.5 });
    const houseGeo = new THREE.BoxGeometry(1.9, 0.1, 0.6);
    const tubeGeo = new THREE.BoxGeometry(1.6, 0.05, 0.28);
    const spots = floorCells.filter(([x, z]) => x % 4 === 1 && z % 4 === 2 && info.rows[z][x] === ".");
    for (const r of info.rooms) {   // her odanın ortasında en az bir lamba
      const [x0, z0, x1, z1] = r.r;
      const cx = (x0 + x1) >> 1, cz = (z0 + z1) >> 1;
      if (info.rows[cz][cx] === "." && !spots.some(([x, z]) => x === cx && z === cz)) spots.push([cx, cz]);
    }
    spots.forEach(([x, z]) => {
      const isCenter = info.rooms.some((r) => ((r.r[0] + r.r[2]) >> 1) === x && ((r.r[1] + r.r[3]) >> 1) === z);
      const roll = (x * 31 + z * 17 + lv * 7) % 10;
      const type = isCenter && roll >= 7 ? "flick" : isCenter ? "ok" : roll < 4 ? "ok" : roll < 7 ? "flick" : "dead";
      const house = new THREE.Mesh(houseGeo, houseMat);
      house.position.set((x + 0.5) * cs, wallH - 0.05, (z + 0.5) * cs);
      group.add(house);
      const tubeMat = new THREE.MeshStandardMaterial({ color: type === "dead" ? 0x1c1e20 : 0xdfe8ff, emissive: th.lamp, emissiveIntensity: type === "dead" ? 0 : 1 });
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      tube.position.set((x + 0.5) * cs, wallH - 0.12, (z + 0.5) * cs);
      if (type === "dead" && (x + z) % 2) tube.rotation.z = 0.08;   // sarkık, kırık tüp
      group.add(tube);
      L.lamps.push({ x, z, wx: (x + 0.5) * cs, wz: (z + 0.5) * cs, mesh: tube, seed: x * 3 + z * 7, type });
    });

    // --- havalandırma ızgaraları (tavan)
    for (const [vx, vz] of info.vents) {
      const v = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), ventMat);
      v.rotation.x = Math.PI / 2;
      v.position.set((vx + 0.5) * cs, wallH - 0.02, (vz + 0.5) * cs);
      group.add(v);
    }

    // --- su birikintileri
    if (info.puddles.length) {
      const pg = new THREE.CircleGeometry(1, 16); pg.rotateX(-Math.PI / 2);
      const pm = new THREE.MeshStandardMaterial({ color: 0x0b1c27, roughness: 0.04, metalness: 0.85, transparent: true, opacity: 0.82, polygonOffset: true, polygonOffsetFactor: -1 });
      const pud = new THREE.InstancedMesh(pg, pm, info.puddles.length);
      info.puddles.forEach(([x, z], i) => {
        const s = 0.9 + ((x * 13 + z * 7) % 10) * 0.1;
        m4.makeScale(s * 1.15, 1, s); m4.setPosition((x + 0.5) * cs + (((x * 5) % 7) - 3) * 0.12, 0.012, (z + 0.5) * cs + (((z * 3) % 7) - 3) * 0.12);
        pud.setMatrixAt(i, m4);
      });
      group.add(pud);
    }

    // --- cesetler (kan gölü + yatan ekip üyeleri)
    for (const [bx, bz, variant] of info.bodies) {
      const b = createBody(variant, SUITS[(bx * 3 + bz + variant) % SUITS.length]);
      b.position.set((bx + 0.5) * cs + ((bx * 7) % 5 - 2) * 0.25, 0, (bz + 0.5) * cs + ((bz * 5) % 5 - 2) * 0.25);
      b.rotation.y = (bx * 1.7 + bz * 0.9) % 6.28;
      group.add(b);
    }

    // --- asansör platformu
    {
      const [lx, lz] = map.lift;
      const cx = (lx + 0.5) * cs, cz = (lz + 0.5) * cs;
      const plat = new THREE.Mesh(new THREE.BoxGeometry(cs - 0.4, 0.06, cs - 0.4), new THREE.MeshStandardMaterial({ color: 0x59636b, metalness: 0.8, roughness: 0.4 }));
      plat.position.set(cx, 0.03, cz);
      group.add(plat);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(cs - 0.1, 0.02, 0.14), new THREE.MeshStandardMaterial({ color: 0xf2b61c, emissive: 0x6a4a00, emissiveIntensity: 0.6 }));
      for (const [dx, dz, rot] of [[0, 1, 0], [0, -1, 0], [1, 0, 1], [-1, 0, 1]]) {
        const e = edge.clone();
        e.position.set(cx + dx * (cs / 2 - 0.12), 0.07, cz + dz * (cs / 2 - 0.12));
        if (rot) e.rotation.y = Math.PI / 2;
        group.add(e);
      }
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x6c757d, metalness: 0.8, roughness: 0.35 });
      for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, wallH, 0.14), frameMat);
        post.position.set(cx + dx * (cs / 2 - 0.1), wallH / 2, cz + dz * (cs / 2 - 0.1));
        group.add(post);
      }
      const lt = new THREE.Mesh(new THREE.BoxGeometry(cs - 0.3, 0.1, cs - 0.3), new THREE.MeshStandardMaterial({ color: 0x222, emissive: 0x39ff6a, emissiveIntensity: 0.5 }));
      lt.position.set(cx, wallH - 0.4, cz);
      group.add(lt);
      L.liftLight = lt;
      const sign = makeSign(t("lift.title"), "#6dff9a", 2.4);
      sign.position.set(cx, wallH - 0.8, cz);
      group.add(sign);
      L.signs.push(sign);
    }

    // --- oda tabelaları (haritada kaybolmamak için)
    for (const r of info.rooms) {
      if (r.k.endsWith(".lobby")) continue;
      const [x0, z0, x1, z1] = r.r;
      const sign = makeSign(t("room." + r.k), "#ffd75e", 3.8);
      sign.position.set(((x0 + x1 + 1) / 2) * cs, wallH - 0.75, ((z0 + z1 + 1) / 2) * cs);
      group.add(sign);
      L.signs.push(sign);
    }

    // --- kapılar
    for (const d of info.doors) {
      const wallsLR = !near(d.cx - 1, d.cz) && !near(d.cx + 1, d.cz);   // sağ-solu duvar: geçit z boyunca, kapak x boyunca
      const w = wallsLR ? [cs, wallH * 0.98, 0.28] : [0.28, wallH * 0.98, cs];
      const col = d.kind === "g" ? 0x7a1b17 : d.kind === "k" ? (lv === 1 ? 0x5a1d1a : 0x1a2d5a) : 0x5e6670;
      const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.5, metalness: 0.7 });
      const slab = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(...w), mat);
      body.position.y = w[1] / 2;
      slab.add(body);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(wallsLR ? cs : 0.3, 0.35, wallsLR ? 0.3 : cs), new THREE.MeshStandardMaterial({ color: 0xc9a31a, emissive: 0x3a2d00, emissiveIntensity: 0.5 }));
      stripe.position.y = 1.0;
      slab.add(stripe);
      const ledMat = new THREE.MeshStandardMaterial({ color: 0x111, emissive: 0x39ff6a, emissiveIntensity: 1.2 });
      for (const sgn of [-1, 1]) {
        const led = new THREE.Mesh(new THREE.BoxGeometry(wallsLR ? 0.3 : 0.1, 0.3, wallsLR ? 0.1 : 0.3), ledMat);
        led.position.set(wallsLR ? 1.5 : sgn * 0.17, 1.5, wallsLR ? sgn * 0.17 : 1.5);
        slab.add(led);
      }
      slab.position.set((d.cx + 0.5) * cs, 0, (d.cz + 0.5) * cs);
      group.add(slab);
      world.doors[d.id] = { id: d.id, lv, cx: d.cx, cz: d.cz, kind: d.kind, slab, led: ledMat, open: false, locked: d.kind !== "d", k: 0, h: w[1], x: (d.cx + 0.5) * cs, z: (d.cz + 0.5) * cs };
    }

    // --- dolap / sandıklar
    for (const c of info.conts) {
      const obj = createContainer(c.kind);
      const [fx, fz] = openSide(grid, c.cx, c.cz);
      obj.rotation.y = Math.atan2(fx, fz);
      const back = c.kind === "locker" ? 1.55 : 1.2;
      obj.position.set((c.cx + 0.5) * cs - fx * (cs / 2 - (c.kind === "locker" ? 0.45 : 0.75)), 0, (c.cz + 0.5) * cs - fz * (cs / 2 - (c.kind === "locker" ? 0.45 : 0.75)));
      void back;
      group.add(obj);
      world.conts[c.id] = { id: c.id, lv, kind: c.kind, obj, k: 0, open: false };
    }

    // --- görev makineleri
    for (const tk of info.tasks) {
      const cx = Math.floor(tk.x / cs), cz = Math.floor(tk.z / cs);
      const [fx, fz] = openSide(grid, cx, cz);
      const obj = buildTask(tk);
      obj.group.rotation.y = Math.atan2(fx, fz);
      obj.group.position.set(tk.x, 0, tk.z);
      group.add(obj.group);
      world.tasks[tk.id] = { ...obj, lv, def: tk };
    }

    // --- notlar
    const noteMat = new THREE.MeshStandardMaterial({ color: 0xf1e6b8, emissive: 0x6a5a20, emissiveIntensity: 0.9 });
    L.notes = [];
    for (const n of info.notes) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.4), noteMat);
      m.position.set(n.x, 0.06, n.z);
      m.rotation.y = (n.id * 1.9) % 6;
      group.add(m);
      L.notes.push(m);
    }
    world.levels.push(L);
  });

  // --- ışık havuzu: sahnede hep aynı sayıda ışık (shader yeniden derlenmesin)
  for (let i = 0; i < 4; i++) {
    const l = new THREE.PointLight(0xaec6ff, 0, 15, 1.8);
    scene.add(l);
    world.pool.push(l);
  }

  world.currentLv = -1;
  world.setLevel = (lv) => {
    world.currentLv = lv;
    world.levels.forEach((L, i) => { L.group.visible = i === lv; });
  };
  world.grid = (lv) => world.grids[lv];

  // ---- kapılar
  world.setDoor = (id, open, locked) => {
    const d = world.doors[id];
    if (!d) return;
    d.open = !!open;
    d.locked = !!locked;
    world.grids[d.lv].setDoor(d.cx, d.cz, d.open);
    d.led.emissive.setHex(d.locked ? 0xff2a1f : 0x39ff6a);
    d.led.emissiveIntensity = d.locked ? 1.4 : 1.0;
  };
  world.setCont = (id, open) => {
    const c = world.conts[id];
    if (c) c.open = !!open;
  };

  // ---- yerdeki eşyalar
  world.addItem = (id, code, x, z, lv) => {
    world.removeItem(id);
    const L = world.levels[lv];
    if (!L) return;
    const m = createItem(code);
    m.position.set(x, 0.35, z);
    L.itemsGroup.add(m);
    world.items.set(id, { obj: m, lv, code, phase: Math.random() * 6 });
  };
  world.removeItem = (id) => {
    const it = world.items.get(id);
    if (!it) return;
    it.obj.parent && it.obj.parent.remove(it.obj);
    world.items.delete(id);
  };
  world.syncItems = (list) => {
    const seen = new Set();
    for (const [id, code, x, z, lv] of list) {
      seen.add(id);
      if (!world.items.has(id)) world.addItem(id, code, x, z, lv);
    }
    for (const id of [...world.items.keys()]) if (!seen.has(id)) world.removeItem(id);
  };

  // ---- görev ekranları
  world.setTask = (id, prog, count, done) => {
    const tk = world.tasks[id];
    if (tk) tk.update(prog, count, done);
  };

  // ---- her kare
  world.tick = (dt, time) => {
    for (const d of Object.values(world.doors)) {
      const target = d.open ? 1 : 0;
      d.k += (target - d.k) * Math.min(1, dt * 5);
      if (Math.abs(target - d.k) < 0.01) d.k = target;
      d.slab.position.y = d.k * d.h;
      d.slab.visible = d.k < 0.99;
    }
    for (const c of Object.values(world.conts)) {
      const target = c.open ? 1 : 0;
      c.k += (target - c.k) * Math.min(1, dt * 6);
      setContainerOpen(c.obj, c.open, c.k);
    }
    for (const it of world.items.values()) {
      it.obj.rotation.y += dt * 1.2;
      it.obj.position.y = 0.38 + Math.sin(time * 2 + it.phase) * 0.05;
    }
  };

  // ---- lambalar: oyuncuya en yakın birkaçına ışık ver. Enerji yokken hepsi loş ve sarımsı; bozuklar titrer, ölüler hiç yanmaz.
  world.updateLamps = (px, pz, time, pw, black) => {
    const L = world.levels[world.currentLv];
    if (!L) return;
    const th = THEMES[world.currentLv] || THEMES[0];
    const cand = [];
    for (const l of L.lamps) {
      let f = 0;
      if (!black) {
        if (l.type === "ok") f = Math.sin(time * 13 + l.seed) * Math.sin(time * 5.3 + l.seed * 2) > 0.93 ? 0.4 : 1;
        else if (l.type === "flick") {   // kısa yanıp sönen, çoğunlukla karanlık bozuk lamba
          const ph = (time * 1.7 + l.seed * 0.37) % 4;
          f = ph < 0.35 ? (Math.sin(time * 40 + l.seed) > 0 ? 1 : 0.1) : ph > 3.1 ? 0.6 : 0;
        }
      }
      l.f = f;
      const k = pw ? 1 : 0.4;
      l.mesh.material.emissive.setHex(pw ? th.lamp : 0xffb070);
      l.mesh.material.emissiveIntensity = l.type === "dead" ? 0 : f * (pw ? 1.1 : 0.6);
      if (f > 0.05 && l.type !== "dead") {
        const d = (l.wx - px) ** 2 + (l.wz - pz) ** 2;
        if (d < 22 * 22) cand.push({ l, d, k });
      }
    }
    cand.sort((a, b) => a.d - b.d);
    for (let i = 0; i < world.pool.length; i++) {
      const P = world.pool[i];
      const it = cand[i];
      if (!it) { P.intensity = 0; continue; }
      P.position.set(it.l.wx, 3.1, it.l.wz);
      P.color.setHex(pw ? th.lamp : 0xffb070);
      P.intensity = 4.2 * it.k * it.l.f;
    }
  };

  return world;
}

// ------------------------------------------------------------------ görev makineleri
function buildTask(tk) {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x3d4a52, roughness: 0.5, metalness: 0.7 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1f23, roughness: 0.6, metalness: 0.6 });
  const out = { group: g, update() {} };

  const mkScreen = (w, h) => {
    const cv = document.createElement("canvas");
    cv.width = 256; cv.height = Math.round(256 * h / w);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    return { cv, ctx: cv.getContext("2d"), tex, mesh };
  };
  const paint = (scr, title, lines, prog, col) => {
    const { ctx, cv } = scr;
    ctx.fillStyle = "#031208"; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = col; ctx.strokeStyle = col;
    ctx.font = "bold 17px monospace"; ctx.fillText(title, 8, 22, cv.width - 16);
    ctx.font = "13px monospace";
    lines.forEach((s, i) => ctx.fillText(s, 8, 46 + i * 17, cv.width - 16));
    if (prog >= 0) {
      ctx.strokeRect(8, cv.height - 30, cv.width - 16, 20);
      ctx.fillRect(10, cv.height - 28, Math.round((cv.width - 20) * prog), 16);
    }
    scr.tex.needsUpdate = true;
  };

  if (tk.key === "generator") {
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.4, 3.0), metal);
    body.position.y = 1.2;
    g.add(body);
    const slots = [];
    for (let i = 0; i < tk.n; i++) {
      const m = new THREE.MeshStandardMaterial({ color: 0x1a0c0c, emissive: 0xff2a1f, emissiveIntensity: 0.9 });
      slots.push(m);
      for (const sz of [1, -1]) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.55, 0.1), m);
        s.position.set(-0.7 + i * 0.7, 1.6, sz * 1.53);
        g.add(s);
      }
    }
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 1.2, 10), dark);
    ex.position.set(1.0, 3.0, 1.0);
    g.add(ex);
    out.update = (prog, count) => {
      slots.forEach((m, i) => { const on = i < count; m.emissive.setHex(on ? 0x39ff6a : 0xff2a1f); m.emissiveIntensity = on ? 1.5 : 0.9; });
    };
    return out;
  }
  const isTerm = tk.key === "terminal";
  const body = new THREE.Mesh(new THREE.BoxGeometry(isTerm ? 3.0 : 1.6, isTerm ? 1.3 : 2.6, isTerm ? 1.6 : 1.2), metal);
  body.position.y = isTerm ? 0.65 : 1.3;
  g.add(body);
  const scr = mkScreen(isTerm ? 2.4 : 1.3, isTerm ? 1.2 : 0.9);
  scr.mesh.position.set(0, isTerm ? 1.9 : 1.7, isTerm ? 0.2 : 0.62);
  if (isTerm) scr.mesh.rotation.x = -0.25;
  g.add(scr.mesh);
  if (isTerm) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.1, 0.2), dark);
    post.position.set(0, 1.3, 0.05);
    g.add(post);
  }
  let last = "";
  out.update = (prog, count, done) => {
    const k = `${tk.key}|${Math.round(prog * 50)}|${count}|${done}`;
    if (k === last) return;
    last = k;
    let lines;
    if (tk.key === "terminal") lines = [count ? "> KEY OK" : "> KEY MISSING", done ? "> VIRUS ERASED" : prog > 0 ? "> WIPING..." : "> WAITING"];
    else if (tk.key === "console") lines = [done ? "> LOCKDOWN OFF" : prog > 0 ? "> RELEASING..." : "> LOCKDOWN ON"];
    else lines = [done ? "> KILL SWITCH SAVED" : prog > 0 ? "> DOWNLOADING..." : "> READY"];
    paint(scr, "WRONG.EXE // KRONOS", lines, done ? 1 : prog, done ? "#39ff6a" : "#ff8a3a");
  };
  out.update(0, 0, 0);
  return out;
}
