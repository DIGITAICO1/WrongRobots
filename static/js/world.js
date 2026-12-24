// Fabrikanın 5 katını sahnede kurar: zemin, duvarlar, kapılar, dolaplar, görev makineleri, eşyalar, cesetler, su birikintileri, tabelalar.
// v4: duvar/zemin çeşitleri, kan ve pençe izi çıkartmaları, boru/kablo/zincir, yeniden çizilen kasa-makine-raf-kolon-kapı, ışık halesi, toz.
import * as THREE from "three";
import { CS, Grid, openSide } from "./shared.js";
import { createItem, createContainer, setContainerOpen, createBody, makeSign, SUITS } from "./models.js";
import { t } from "./i18n.js";
import { buildTextures, decalMat, makeTex, drawHazard, SCRAWL_COUNT } from "./decor.js";

// kat temaları: style 0 beton (bodrum), 1 çelik (üretim), 2 fayans (kontrol), 3 steril laboratuvar, 4 çekirdek (kızıl)
const THEMES = [
  { style: 0, floor: 0xd4dde2, wall: 0xdbe4e8, lamp: 0xa9c0d8, fog: 0x020507 },
  { style: 1, floor: 0xdcdccc, wall: 0xe2e2d2, lamp: 0xd6dcc0, fog: 0x030503 },
  { style: 2, floor: 0xe0d2d4, wall: 0xe6d6d8, lamp: 0xf0d0d0, fog: 0x070203 },
  { style: 3, floor: 0xe8f0f0, wall: 0xeaf2f4, lamp: 0xd6f0ff, fog: 0x020608 },
  { style: 4, floor: 0xf0e8e8, wall: 0xf4ecec, lamp: 0xff7060, fog: 0x090203 },
];

// Her istemcide aynı dekor çıksın diye Math.random yerine konuma bağlı sahte rastgelelik
function hash(a, b, c = 0) {
  let n = (Math.imul(a + 101, 374761393) + Math.imul(b + 57, 668265263) + Math.imul(c + 13, 2147483647)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

// Aynı geometri+malzemeli parçaları tek bir InstancedMesh'te toplar.
class Batch {
  constructor(group) { this.group = group; this.parts = new Map(); }
  add(key, geo, mat, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) {
    let P = this.parts.get(key);
    if (!P) { P = { geo, mat, m: [] }; this.parts.set(key, P); }
    _e.set(rx, ry, rz, "YXZ");
    _q.setFromEuler(_e);
    _p.set(x, y, z);
    _s.set(sx, sy, sz);
    P.m.push(new THREE.Matrix4().compose(_p, _q, _s));
  }
  flush() {
    for (const P of this.parts.values()) {
      if (!P.m.length) continue;
      const im = new THREE.InstancedMesh(P.geo, P.mat, P.m.length);
      P.m.forEach((m, i) => im.setMatrixAt(i, m));
      this.group.add(im);
    }
    this.parts.clear();
  }
}

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.1, ...o });

export function buildWorld(scene, map) {
  const cs = map.cs || CS;
  const wallH = map.wh;
  const W = map.levels[0].rows[0].length;
  const H = map.levels[0].rows.length;
  const world = { levels: [], grids: [], doors: [], conts: [], tasks: [], items: new Map(), pool: [], lift: map.lift, W, H, cs };

  // ---- ortak dokular / malzemeler / geometriler
  const T = buildTextures();
  const hazTex = makeTex(256, 64, drawHazard, { repeat: true });
  const ventTex = makeTex(64, 64, (ctx, w, h) => {
    ctx.fillStyle = "#15181b"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#050607";
    for (let y = 6; y < h; y += 10) ctx.fillRect(4, y, w - 8, 5);
    ctx.strokeStyle = "#555d64"; ctx.lineWidth = 3; ctx.strokeRect(1, 1, w - 2, h - 2);
  });
  const nm = (map_, k = 0.9) => (map_.nrm ? { normalMap: map_.nrm, normalScale: new THREE.Vector2(k, k) } : {});
  const crateMats = T.crate.map((map_) => std(0xffffff, { map: map_, roughness: 0.95, ...nm(map_, 1.1) }));
  const machineMats = T.machine.map((map_) => std(0xffffff, { map: map_, roughness: 0.5, metalness: 0.5, ...nm(map_, 1.0) }));
  const barrelMats = T.barrel.map((map_) => std(0xffffff, { map: map_, roughness: 0.55, metalness: 0.55, ...nm(map_, 1.0) }));
  const rackBoxMats = T.rackBox.map((map_) => std(0xffffff, { map: map_, roughness: 0.9, ...nm(map_, 0.8) }));
  const steelMat = std(0x5a636a, { roughness: 0.5, metalness: 0.75 });
  const darkMat = std(0x16191c, { roughness: 0.7, metalness: 0.6 });
  const concDark = std(0x4a4f52, { roughness: 0.95 });
  const colMat = std(0x8d9396, { roughness: 0.9, metalness: 0.1 });
  const rustPipe = std(0x6a4a30, { roughness: 0.55, metalness: 0.7 });
  const bluePipe = std(0x35505f, { roughness: 0.5, metalness: 0.7 });
  const cabMat = std(0x3b454c, { roughness: 0.55, metalness: 0.6 });
  const ledG = new THREE.MeshStandardMaterial({ color: 0x0a110c, emissive: 0x39ff6a, emissiveIntensity: 1.3 });
  const ledR = new THREE.MeshStandardMaterial({ color: 0x140a0a, emissive: 0xff2a1f, emissiveIntensity: 1.3 });
  const hazMat = std(0xffffff, { map: hazTex, roughness: 0.7 });
  const ventMat = std(0xffffff, { map: ventTex, roughness: 0.8 });
  const headMat = std(0x59626a, { roughness: 0.4, metalness: 0.7 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x200505, emissive: 0xff2a1f, emissiveIntensity: 1.6 });
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0x300808, emissive: 0xff2a1f, emissiveIntensity: 1 });
  const beaconHalo = new THREE.SpriteMaterial({ map: T.glow, color: 0xff3a2a, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const ceilMats = T.ceil.map((map_) => std(0xb4babe, { map: map_, roughness: 1, ...nm(map_, 0.9) }));
  const noteMat = std(0xffffff, { map: T.paper[0], emissive: 0x6a5a20, emissiveIntensity: 0.9 });
  const debrisMat = std(0x3d3a36, { roughness: 1 });
  // güvenlik monitörleri: sürekli titreyen kamera paraziti
  const camCv = document.createElement("canvas");
  camCv.width = 64; camCv.height = 40;
  const camCtx = camCv.getContext("2d");
  const camTex = new THREE.CanvasTexture(camCv);
  camTex.colorSpace = THREE.SRGBColorSpace;
  const screenMat = new THREE.MeshBasicMaterial({ map: camTex, toneMapped: false });
  let camT = 0;
  const paintCam = (time) => {
    camCtx.fillStyle = "#06140c"; camCtx.fillRect(0, 0, 64, 40);
    for (let i = 0; i < 90; i++) { const v = (Math.random() * 120) | 0; camCtx.fillStyle = `rgba(${v},${v + 60},${v + 20},.5)`; camCtx.fillRect(Math.random() * 64, Math.random() * 40, 2, 1); }
    camCtx.fillStyle = "rgba(60,255,140,.55)";
    const y = (time * 14) % 44; camCtx.fillRect(0, y, 64, 2);
    camCtx.fillStyle = "rgba(60,255,140,.8)"; camCtx.font = "6px monospace"; camCtx.fillText("CAM " + (1 + ((time * 0.3) | 0) % 9), 3, 8);
    camCtx.fillStyle = "rgba(255,60,50,.9)"; if (((time * 2) | 0) % 2) camCtx.fillRect(56, 3, 4, 4);
    camTex.needsUpdate = true;
  };
  paintCam(0);

  const D = {
    splat: T.splat.map((x) => decalMat(x)),
    pool: T.pool.map((x) => decalMat(x, { rough: 0.25 })),
    drag: decalMat(T.drag),
    hands: T.hands.map((x) => decalMat(x)),
    claws: T.claws.map((x) => decalMat(x, { rough: 0.7 })),
    scrawl: T.scrawl.map((x) => decalMat(x)),
    caution: T.caution.map((x) => decalMat(x, { rough: 0.6, emissive: 0x2a2208 })),
    paper: T.paper.map((x) => decalMat(x, { rough: 0.9, po: -3 })),
    drain: decalMat(T.drain, { rough: 0.5 }),
  };

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const planeGeo = new THREE.PlaneGeometry(1, 1);
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 12);
  const cylX = new THREE.CylinderGeometry(1, 1, 1, 10); cylX.rotateZ(Math.PI / 2);
  const sphGeo = new THREE.SphereGeometry(1, 12, 8);
  const linkGeo = new THREE.TorusGeometry(0.09, 0.022, 6, 10);
  const tileGeo = new THREE.PlaneGeometry(cs, cs); tileGeo.rotateX(-Math.PI / 2);
  const ceilGeo = new THREE.PlaneGeometry(cs, cs); ceilGeo.rotateX(Math.PI / 2);
  const wallGeo = new THREE.BoxGeometry(cs, wallH, cs);
  const houseGeo = new THREE.BoxGeometry(1.9, 0.1, 0.6);
  const tubeGeo = new THREE.BoxGeometry(1.6, 0.05, 0.28);
  const m4 = new THREE.Matrix4();
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  world.fogs = THEMES.map((th) => th.fog);

  const instCells = (group, geo, mat, cells, fn) => {
    if (!cells.length) return;
    const im = new THREE.InstancedMesh(geo, mat, cells.length);
    cells.forEach(([x, z], i) => { fn(x, z); im.setMatrixAt(i, m4); });
    group.add(im);
  };

  map.levels.forEach((info, lv) => {
    const th = THEMES[lv] || THEMES[0];
    const grid = new Grid(info);
    world.grids.push(grid);
    const group = new THREE.Group();
    group.visible = false;
    scene.add(group);
    const L = { group, lamps: [], signs: [], itemsGroup: new THREE.Group(), info, beacons: [] };
    group.add(L.itemsGroup);
    const B = new Batch(group);
    const floorMats = [0, 1].map((i) => { const mp = i ? T.floorDmg[th.style] : T.floor[th.style]; return std(th.floor, { map: mp, roughness: th.style === 3 ? 0.35 : 0.85, metalness: th.style === 4 ? 0.5 : 0.1, ...nm(mp, 1.15) }); });
    const wallMats = [0, 1].map((i) => { const mp = i ? T.wallDmg[th.style] : T.wall[th.style]; return std(th.wall, { map: mp, roughness: th.style === 3 ? 0.55 : 0.9, metalness: th.style === 4 ? 0.45 : 0.06, ...nm(mp, 1.3) }); });
    const isFloor = (x, z) => x >= 0 && z >= 0 && x < W && z < H && (info.rows[z][x] === "." || info.rows[z][x] === "L");
    const near = (x, z) => x >= 0 && z >= 0 && x < W && z < H && info.rows[z][x] !== "#";

    const floorCells = [], wallCells = [], propCells = { x: [], M: [], r: [], p: [], S: [] };
    for (let z = 0; z < H; z++) {
      for (let x = 0; x < W; x++) {
        const ch = info.rows[z][x];
        if (ch === "#") { wallCells.push([x, z]); continue; }
        floorCells.push([x, z]);
        if (propCells[ch]) propCells[ch].push([x, z]);
      }
    }

    // --- zemin / tavan / duvar: düz ve hasarlı çeşitler
    const fN = floorCells.filter(([x, z]) => hash(x, z, 8) >= 0.14), fD = floorCells.filter(([x, z]) => hash(x, z, 8) < 0.14);
    instCells(group, tileGeo, floorMats[0], fN, (x, z) => m4.makeTranslation((x + 0.5) * cs, 0, (z + 0.5) * cs));
    instCells(group, tileGeo, floorMats[1], fD, (x, z) => m4.makeTranslation((x + 0.5) * cs, 0, (z + 0.5) * cs));
    const cA = floorCells.filter(([x, z]) => hash(x, z, 4) < 0.5), cB = floorCells.filter(([x, z]) => hash(x, z, 4) >= 0.5);
    instCells(group, ceilGeo, ceilMats[0], cA, (x, z) => m4.makeTranslation((x + 0.5) * cs, wallH, (z + 0.5) * cs));
    instCells(group, ceilGeo, ceilMats[1], cB, (x, z) => m4.makeTranslation((x + 0.5) * cs, wallH, (z + 0.5) * cs));
    const wl = wallCells.filter(([x, z]) => near(x + 1, z) || near(x - 1, z) || near(x, z + 1) || near(x, z - 1));
    const wN = wl.filter(([x, z]) => hash(x, z, 9) >= 0.2), wD = wl.filter(([x, z]) => hash(x, z, 9) < 0.2);
    instCells(group, wallGeo, wallMats[0], wN, (x, z) => m4.makeTranslation((x + 0.5) * cs, wallH / 2, (z + 0.5) * cs));
    instCells(group, wallGeo, wallMats[1], wD, (x, z) => m4.makeTranslation((x + 0.5) * cs, wallH / 2, (z + 0.5) * cs));

    // --- duvar yüzleri: borular, panolar, havalandırma, uyarı levhaları, alarm ışıkları, kan/pençe/yazı çıkartmaları
    for (const [x, z] of wl) {
      DIRS.forEach(([dx, dz], di) => {
        if (!isFloor(x + dx, z + dz)) return;
        const fx = (x + 0.5) * cs + dx * cs / 2, fz = (z + 0.5) * cs + dz * cs / 2;
        const ry = Math.atan2(dx, dz), lx = dz, lz = -dx;
        const P = (a, y, n) => [fx + dx * n + lx * a, y, fz + dz * n + lz * a];
        const hf = hash(x, z, di * 3 + lv), a = (hash(x, z, di + 40) - 0.5) * 2.2;
        if (hf < 0.26) {
          const along = dz !== 0 ? 0 : Math.PI / 2, rust = hf < 0.13;
          B.add(rust ? "pipeR" : "pipeB", cylX, rust ? rustPipe : bluePipe, ...P(0, 2.75, 0.2), along, cs, 0.11, 0.11);
          if (hf < 0.08) B.add("pipeS", cylX, steelMat, ...P(0, 2.4, 0.16), along, cs, 0.07, 0.07);
          for (const o of [-1.2, 1.2]) B.add("brk", boxGeo, darkMat, ...P(o, 2.75, 0.1), ry, 0.12, 0.16, 0.2);
        } else if (hf < 0.38) {
          B.add("cab", boxGeo, cabMat, ...P(a, 1.55, 0.12), ry, 0.8, 1.0, 0.24);
          B.add(hf < 0.32 ? "ledG" : "ledR", boxGeo, hf < 0.32 ? ledG : ledR, ...P(a + 0.25, 1.95, 0.26), ry, 0.08, 0.08, 0.03);
          B.add("cond", cylGeo, darkMat, ...P(a, 2.85, 0.08), 0, 0.05, 1.5, 0.05);
        } else if (hf < 0.46) {
          B.add("vent", boxGeo, ventMat, ...P(a, 2.3, 0.05), ry, 1.1, 0.8, 0.1);
        } else if (hf < 0.54) {
          const k = (hf * 100 | 0) % 3;
          B.add("caut" + k, planeGeo, D.caution[k], ...P(a, 1.7, 0.015), ry, 0.7, 0.7, 1);
        } else if (hf < 0.575) {
          const g = new THREE.Group();
          const base = new THREE.Mesh(boxGeo, darkMat); base.scale.set(0.3, 0.12, 0.3);
          const dome = new THREE.Mesh(sphGeo, beaconMat); dome.scale.set(0.15, 0.15, 0.15); dome.position.y = 0.12;
          const halo = new THREE.Sprite(beaconHalo); halo.scale.set(2.2, 2.2, 1); halo.position.y = 0.12;
          g.add(base, dome, halo);
          const q = P(0, 3.0, 0.15);
          g.position.set(q[0], q[1], q[2]);
          group.add(g);
          L.beacons.push(g);
        }
        // çıkartmalar
        const hd = hash(x, z, di * 5 + 100 + lv), da = ((hd * 7) % 1 - 0.5) * 2.0;
        if (hd < 0.10) {
          const sz = 1.5 + ((hd * 37) % 1) * 1.1;
          B.add("splat" + (di & 1), planeGeo, D.splat[di & 1], ...P(da, 1.5, 0.012), ry, sz, sz, 1);
        } else if (hd < 0.15) {
          B.add("hands" + (di & 1), planeGeo, D.hands[di & 1], ...P(da, 1.6, 0.013), ry, 1.5, 1.5, 1);
        } else if (hd < 0.20) {
          B.add("claws" + (di & 1), planeGeo, D.claws[di & 1], ...P(da, 1.5, 0.014), ry, 1.3, 1.3, 1);
        } else if (hd < 0.25) {
          const si = Math.floor(((hd * 91) % 1) * SCRAWL_COUNT);
          B.add("scrawl" + si, planeGeo, D.scrawl[si], ...P(da * 0.6, 1.9, 0.015), ry, 2.4, 0.6, 1);
        }
      });
    }

    // --- zemin çıkartmaları: kan gölü, sürüklenme izi, kâğıtlar, gider, enkaz
    const rot = -Math.PI / 2;
    for (const [x, z] of floorCells) {
      if (info.rows[z][x] !== ".") continue;
      if (x === map.lift[0] && z === map.lift[1]) continue;
      const cx0 = (x + 0.5) * cs, cz0 = (z + 0.5) * cs, h = hash(x, z, 60), h2 = hash(x, z, 61), h3 = hash(x, z, 62);
      const ox = (h2 - 0.5) * 1.6, oz = (h3 - 0.5) * 1.6, yaw = h * 6.28;
      if (h < 0.045) { const sz = 1.8 + h2 * 1.4; B.add("pool" + (x & 1), planeGeo, D.pool[x & 1], cx0 + ox, 0.014, cz0 + oz, yaw, sz, sz, 1, rot); }
      else if (h < 0.075) B.add("drag", planeGeo, D.drag, cx0 + ox, 0.015, cz0 + oz, yaw, 0.9, 3.4, 1, rot);
      else if (h < 0.13) { for (let k = 0; k < 2; k++) B.add("paper" + (k & 1), planeGeo, D.paper[k & 1], cx0 + ox + k * 0.5, 0.016 + k * 0.001, cz0 + oz - k * 0.3, yaw + k, 0.4, 0.4, 1, rot); }
      else if (h < 0.145) B.add("drain", planeGeo, D.drain, cx0, 0.012, cz0, 0, 0.9, 0.9, 1, rot);
      else if (h < 0.18) { const sz = 1.2 + h2; B.add("fsplat" + (z & 1), planeGeo, D.splat[z & 1], cx0 + ox, 0.013, cz0 + oz, yaw, sz, sz, 1, rot); }
      else if (h < 0.24) {
        for (let k = 0; k < 3; k++) B.add("debris", boxGeo, debrisMat, cx0 + ox + (k - 1) * 0.3, 0.08, cz0 + oz + ((k * 7) % 3 - 1) * 0.25, yaw + k, 0.28 + k * 0.08, 0.16, 0.2);
      }
    }

    // --- tavan: kirişler, boru hatları, sarkan kablolar, zincirler
    for (const [x, z] of floorCells) {
      const cx0 = (x + 0.5) * cs, cz0 = (z + 0.5) * cs;
      if (z % 4 === 0) B.add("beam", boxGeo, steelMat, cx0, wallH - 0.18, cz0, 0, cs, 0.3, 0.34);
      if (z % 4 === 3 && hash(0, z, lv + 3) < 0.55) {
        B.add(hash(0, z, 7) < 0.5 ? "cpipeR" : "cpipeB", cylX, hash(0, z, 7) < 0.5 ? rustPipe : bluePipe, cx0, wallH - 0.55, cz0, 0, cs, 0.14, 0.14);
        B.add("cflange", cylX, darkMat, cx0 - cs / 2 + 0.1, wallH - 0.55, cz0, 0, 0.12, 0.2, 0.2);
      }
      if (info.rows[z][x] !== ".") continue;
      if (hash(x, z, 5) < 0.05) {
        for (let k = 0; k < 3; k++) {
          const len = 0.8 + hash(x, z, 30 + k) * 1.0;
          B.add("cable", cylGeo, darkMat, cx0 + (k - 1) * 0.35, wallH - len / 2, cz0 + (hash(x, z, 33 + k) - 0.5), 0, 0.025, len, 0.025);
        }
      }
      if (th.style === 1 && hash(x, z, 6) < 0.03) {
        for (let j = 0; j < 7; j++) B.add("link", linkGeo, steelMat, cx0, wallH - 0.1 - j * 0.17, cz0, j % 2 ? 0 : Math.PI / 2);
        B.add("hook", boxGeo, steelMat, cx0, wallH - 0.1 - 7 * 0.17 - 0.1, cz0, 0, 0.12, 0.25, 0.06);
      }
    }

    // --- kasalar + variller
    for (const [x, z] of propCells.x) {
      const cx0 = (x + 0.5) * cs, cz0 = (z + 0.5) * cs, h1 = hash(x, z, 1), h2 = hash(x, z, 2), h3 = hash(x, z, 3);
      const bs = cs * 0.62, bh = bs * (0.8 + h1 * 0.4), mi = Math.floor(h1 * 3) % 3;
      B.add("crate" + mi, boxGeo, crateMats[mi], cx0, bh / 2, cz0, (h2 - 0.5) * 0.3, bs, bh, bs);
      if (h2 < 0.7) {
        const ss = bs * 0.62, mj = (mi + 1) % 3;
        B.add("crate" + mj, boxGeo, crateMats[mj], cx0 + (h3 - 0.5) * 0.4, bh + ss / 2, cz0 + (h1 - 0.5) * 0.4, h3 * 3, ss, ss, ss);
      }
      [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([sx, sz], i) => {
        if (hash(x, z, 10 + i) < 0.4) B.add("barrel" + (i & 1), cylGeo, barrelMats[i & 1], cx0 + sx * 1.55, 0.55, cz0 + sz * 1.55, 0, 0.42, 1.1, 0.42);
      });
      if (h3 < 0.5) B.add("plank", boxGeo, crateMats[0], cx0 + 1.6, 0.04, cz0 + (h2 - 0.5) * 2, h3 * 3, 1.4, 0.06, 0.18);
    }

    // --- makineler: gövde, üst ünite, egzoz, alarm ışığı, bazılarında sarkık robot kol
    for (const [x, z] of propCells.M) {
      const cx0 = (x + 0.5) * cs, cz0 = (z + 0.5) * cs, h1 = hash(x, z, 1), h2 = hash(x, z, 2), h3 = hash(x, z, 3);
      const mi = Math.floor(h1 * 3) % 3, bh = 2.2 * (0.9 + h2 * 0.25);
      B.add("mach" + mi, boxGeo, machineMats[mi], cx0, bh / 2, cz0, 0, cs * 0.82, bh, cs * 0.7);
      B.add("mtop", boxGeo, darkMat, cx0 + (h3 - 0.5) * 0.6, bh + 0.25, cz0, 0, cs * 0.45, 0.5, cs * 0.4);
      const pl = 1 + h1 * 0.8;
      B.add("mpipe", cylGeo, steelMat, cx0 - 0.9, bh + pl / 2, cz0 + 0.5, 0, 0.16, pl, 0.16);
      if (h2 > 0.4) B.add("malarm", sphGeo, beaconMat, cx0 + 1.2, bh + 0.2, cz0 - 0.7, 0, 0.14, 0.14, 0.14);
      if (h2 > 0.55) {
        const t1 = 0.5 + h1 * 0.6, t2 = t1 + 2.2, L1 = 1.3, L2 = 1.1, sy = bh + 0.8;
        B.add("abase", cylGeo, darkMat, cx0, bh + 0.65, cz0, 0, 0.3, 0.3, 0.3);
        B.add("arm", boxGeo, steelMat, cx0 - Math.sin(t1) * L1 / 2, sy + Math.cos(t1) * L1 / 2, cz0, 0, 0.22, L1, 0.22, 0, t1);
        const ex = cx0 - Math.sin(t1) * L1, ey = sy + Math.cos(t1) * L1;
        B.add("arm", boxGeo, steelMat, ex - Math.sin(t2) * L2 / 2, ey + Math.cos(t2) * L2 / 2, cz0, 0, 0.17, L2, 0.17, 0, t2);
        B.add("joint", sphGeo, darkMat, ex, ey, cz0, 0, 0.17, 0.17, 0.17);
      }
    }

    // --- raflar: çelik iskelet, tahta raflar, kolilar, ara sıra robot kafası
    for (const [x, z] of propCells.r) {
      const cx0 = (x + 0.5) * cs, cz0 = (z + 0.5) * cs;
      const hasH = info.rows[z][x - 1] === "r" || info.rows[z][x + 1] === "r";
      const ry = hasH ? 0 : Math.PI / 2, c = Math.cos(ry), sn = Math.sin(ry);
      const Lc = (lx, ly, lz) => [cx0 + lx * c + lz * sn, ly, cz0 - lx * sn + lz * c];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add("rpost", boxGeo, steelMat, ...Lc(sx * 1.78, 1.45, sz * 0.22), ry, 0.1, 2.9, 0.1);
      [0.3, 1.0, 1.7, 2.4].forEach((y, i) => {
        const tilt = i === 3 && hash(x, z, 19) < 0.2 ? 0.14 : 0;
        B.add("rboard", boxGeo, darkMat, ...Lc(0, y, 0), ry, 3.68, 0.05, 0.5, 0, tilt);
        for (let j = -1; j <= 1; j++) {
          if (hash(x, z, 20 + i * 3 + j + 1) >= 0.6) continue;
          const wv = 0.6 + hash(x, z, 40 + i + j) * 0.4, hv = 0.35 + hash(x, z, 44 + i + j) * 0.25, mi = (i + j + 3) % 3;
          B.add("rbox" + mi, boxGeo, rackBoxMats[mi], ...Lc(j * 1.1, y + 0.025 + hv / 2, (hash(x, z, 48 + i) - 0.5) * 0.1), ry + (hash(x, z, 52 + j) - 0.5) * 0.2, wv, hv, 0.4);
        }
      });
      if (hash(x, z, 50) < 0.25) {
        B.add("rhead", sphGeo, headMat, ...Lc(0.5, 2.67, 0), 0, 0.22, 0.22, 0.22);
        for (const o of [-0.08, 0.08]) B.add("reye", boxGeo, eyeMat, ...Lc(0.5 + o, 2.7, 0.2), ry, 0.06, 0.04, 0.03);
      }
    }

    // --- güvenlik masası: monitör sırası + duvarda büyük ekranlar
    for (const [x, z] of propCells.S) {
      const cx0 = (x + 0.5) * cs, cz0 = (z + 0.5) * cs;
      const [fx, fz] = openSide(grid, x, z);
      const ry = Math.atan2(fx, fz), c = Math.cos(ry), sn = Math.sin(ry);
      const Lc = (lx, ly, lz) => [cx0 + lx * c + lz * sn, ly, cz0 - lx * sn + lz * c];
      B.add("deskT", boxGeo, cabMat, ...Lc(0, 0.95, -1.2), ry, 3.9, 0.08, 1.3);
      B.add("deskB", boxGeo, darkMat, ...Lc(0, 0.45, -1.3), ry, 3.8, 0.9, 1.0);
      B.add("kbd", boxGeo, darkMat, ...Lc(0, 1.0, -0.8), ry, 1.4, 0.03, 0.4);
      for (const lx of [-1.2, 0, 1.2]) {
        B.add("monB", boxGeo, darkMat, ...Lc(lx, 1.5, -1.45), ry, 1.0, 0.72, 0.1);
        B.add("monS", planeGeo, screenMat, ...Lc(lx, 1.5, -1.39), ry, 0.9, 0.62, 1);
        B.add("monN", boxGeo, darkMat, ...Lc(lx, 1.1, -1.45), ry, 0.12, 0.2, 0.12);
      }
      for (const lx of [-0.95, 0.95]) {
        B.add("wallB", boxGeo, darkMat, ...Lc(lx, 2.45, -1.93), ry, 1.8, 1.0, 0.08);
        B.add("monS", planeGeo, screenMat, ...Lc(lx, 2.45, -1.88), ry, 1.7, 0.9, 1);
      }
      B.add("led" + ((x + z) & 1 ? "R" : "G"), boxGeo, (x + z) & 1 ? ledR : ledG, ...Lc(1.6, 1.0, -0.8), ry, 0.06, 0.04, 0.06);
    }

    // --- kolonlar: beton gövde, taban/başlık, tehlike bandı
    for (const [x, z] of propCells.p) {
      const cx0 = (x + 0.5) * cs, cz0 = (z + 0.5) * cs;
      B.add("col", cylGeo, colMat, cx0, wallH / 2, cz0, 0, 0.55, wallH, 0.55);
      B.add("colb", boxGeo, concDark, cx0, 0.15, cz0, 0, 1.5, 0.3, 1.5);
      B.add("colc", boxGeo, concDark, cx0, wallH - 0.15, cz0, 0, 1.5, 0.3, 1.5);
      B.add("colh", cylGeo, hazMat, cx0, 0.7, cz0, 0, 0.575, 0.6, 0.575);
    }

    // --- tavan lambaları: bir kısmı çalışır, bir kısmı titrer (bozuk), bir kısmı tamamen ölü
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
      const wx = (x + 0.5) * cs, wz = (z + 0.5) * cs;
      const house = new THREE.Mesh(houseGeo, darkMat);
      house.position.set(wx, wallH - 0.05, wz);
      const tubeMat = new THREE.MeshStandardMaterial({ color: type === "dead" ? 0x1c1e20 : 0xdfe8ff, emissive: th.lamp, emissiveIntensity: type === "dead" ? 0 : 1 });
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      tube.position.set(wx, wallH - 0.12, wz);
      if (type === "dead") {            // tek zincirle sarkan, kırık armatür
        const sway = (x + z) % 2 ? 1 : -1;
        house.rotation.z = 0.1 * sway; house.position.y -= 0.12;
        tube.rotation.z = 0.32 * sway; tube.position.y -= 0.35;
      }
      group.add(house, tube);
      let halo = null;
      if (type !== "dead") {
        halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: th.lamp, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
        halo.scale.set(3.6, 3.6, 1);
        halo.position.set(wx, wallH - 0.5, wz);
        group.add(halo);
      }
      L.lamps.push({ x, z, wx, wz, mesh: tube, halo, seed: x * 3 + z * 7, type });
    });

    // --- havalandırma ızgaraları (tavan)
    for (const [vx, vz] of info.vents) B.add("cvent", planeGeo, ventMat, (vx + 0.5) * cs, wallH - 0.02, (vz + 0.5) * cs, 0, 1.3, 1.3, 1, Math.PI / 2);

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

    // --- cesetler (kan gölü + sürüklenme izi + yatan ekip üyeleri)
    for (const [bx, bz, variant] of info.bodies) {
      const px = (bx + 0.5) * cs + ((bx * 7) % 5 - 2) * 0.25, pz = (bz + 0.5) * cs + ((bz * 5) % 5 - 2) * 0.25;
      const ang = (bx * 1.7 + bz * 0.9) % 6.28;
      const b = createBody(variant, SUITS[(bx * 3 + bz + variant) % SUITS.length]);
      b.position.set(px, 0, pz);
      b.rotation.y = ang;
      group.add(b);
      const ps = 2.2 + (variant % 2) * 0.8;
      B.add("pool" + (variant & 1), planeGeo, D.pool[variant & 1], px, 0.016, pz, ang, ps, ps, 1, rot);
      B.add("drag", planeGeo, D.drag, px - Math.sin(ang) * 1.6, 0.017, pz - Math.cos(ang) * 1.6, ang, 0.9, 3.0, 1, rot);
    }

    // --- asansör platformu
    {
      const [lx, lz] = map.lift;
      const cx = (lx + 0.5) * cs, cz = (lz + 0.5) * cs;
      const plat = new THREE.Mesh(new THREE.BoxGeometry(cs - 0.4, 0.06, cs - 0.4), new THREE.MeshStandardMaterial({ color: 0x59636b, metalness: 0.8, roughness: 0.4 }));
      plat.position.set(cx, 0.03, cz);
      group.add(plat);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(cs - 0.1, 0.02, 0.14), new THREE.MeshStandardMaterial({ color: 0xf2b61c, emissive: 0x6a4a00, emissiveIntensity: 0.6 }));
      for (const [dx, dz, r_] of [[0, 1, 0], [0, -1, 0], [1, 0, 1], [-1, 0, 1]]) {
        const e = edge.clone();
        e.position.set(cx + dx * (cs / 2 - 0.12), 0.07, cz + dz * (cs / 2 - 0.12));
        if (r_) e.rotation.y = Math.PI / 2;
        group.add(e);
      }
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x6c757d, metalness: 0.8, roughness: 0.35 });
      for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, wallH, 0.14), frameMat);
        post.position.set(cx + dx * (cs / 2 - 0.1), wallH / 2, cz + dz * (cs / 2 - 0.1));
        group.add(post);
      }
      for (const y of [1.1, 2.2]) for (const [dx, dz, r_] of [[0, 1, 0], [0, -1, 0], [1, 0, 1], [-1, 0, 1]]) {   // korkuluk çubukları
        B.add("lrail", boxGeo, frameMat, cx + dx * (cs / 2 - 0.1), y, cz + dz * (cs / 2 - 0.1), r_ ? Math.PI / 2 : 0, cs - 0.2, 0.05, 0.05);
      }
      const lt = new THREE.Mesh(new THREE.BoxGeometry(cs - 0.3, 0.1, cs - 0.3), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0x39ff6a, emissiveIntensity: 0.5 }));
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

    // --- kapılar: sabit çerçeve + iki kanatlı, yana kayan sanayi kapısı (pistonlar, şeritler, cam, kart okuyucu)
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x050a0c, emissive: 0x0c2a30, emissiveIntensity: 0.6, metalness: 0.9, roughness: 0.15 });
    const ribMat = new THREE.MeshStandardMaterial({ color: 0x14181b, roughness: 0.7, metalness: 0.7 });
    for (const d of info.doors) {
      const wallsLR = !near(d.cx - 1, d.cz) && !near(d.cx + 1, d.cz);   // sağ-solu duvar: geçit z boyunca, kapak x boyunca
      const dh = wallH * 0.98;
      const col = d.kind === "g" ? 0x7a1b17 : d.kind === "k" ? (lv === 1 ? 0x5a1d1a : 0x1a2d5a) : 0x5e6670;
      const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.5, metalness: 0.7 });
      const dcx = (d.cx + 0.5) * cs, dcz = (d.cz + 0.5) * cs;
      const slab = new THREE.Group();   // kanatların ortak kökü (kapı ekseni)
      const ax = (a_, y, n) => (wallsLR ? [a_, y, n] : [n, y, a_]);   // a_ = kapı genişliği boyunca, n = kalınlık boyunca
      const sz = (wd, ht, th_) => (wallsLR ? [wd, ht, th_] : [th_, ht, wd]);
      const panelMat = new THREE.MeshStandardMaterial({ color: 0x23282c, roughness: 0.6, metalness: 0.7 });
      const ledMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x39ff6a, emissiveIntensity: 1.2 });
      const leaves = [];
      for (const sgn of [-1, 1]) {
        const leaf = new THREE.Group();
        const lw_ = cs / 2 + 0.03;
        const add = (geo, m, a_, y, n, wd, ht, th_) => {
          const o = new THREE.Mesh(geo, m);
          o.scale.set(...sz(wd, ht, th_));
          o.position.set(...ax(a_, y, n));
          leaf.add(o);
          return o;
        };
        const ca = sgn * (cs / 4);   // kanat merkezi
        add(boxGeo, mat, ca, dh / 2, 0, lw_, dh, 0.22);
        for (const nsg of [-1, 1]) {
          // iki yüzde çıkıntılı panel, yatay nervürler ve cıvatalar
          add(boxGeo, panelMat, ca, 0.85, nsg * 0.125, lw_ * 0.8, 1.2, 0.04);
          add(boxGeo, panelMat, ca, 2.6, nsg * 0.125, lw_ * 0.8, 0.55, 0.04);
          for (let i = 0; i < 4; i++) add(boxGeo, ribMat, ca, 0.35 + i * 0.28, nsg * 0.15, lw_ * 0.74, 0.05, 0.03);
          add(boxGeo, glassMat, ca, 2.1, nsg * 0.14, 0.5, 0.42, 0.04);
          for (const [bx, by] of [[0.7, 0.2], [-0.7, 0.2], [0.7, 1.5], [-0.7, 1.5]]) add(boxGeo, ribMat, ca + bx * sgn * 0.8, by, nsg * 0.15, 0.06, 0.06, 0.04);
        }
        // iç kenar tehlike şeridi
        add(boxGeo, hazMat, sgn * 0.08, 1.55, 0, 0.16, 0.5, 0.26);
        add(boxGeo, hazMat, sgn * 0.08, 0.15, 0, 0.16, 0.3, 0.26);
        // iç kenarda ışık şeridi (kanatlar kapanınca tek şerit)
        const led = new THREE.Mesh(boxGeo, ledMat);
        led.scale.set(...sz(0.04, dh * 0.7, 0.3));
        led.position.set(...ax(sgn * 0.02, dh * 0.5, 0));
        leaf.add(led);
        slab.add(leaf);
        leaves.push(leaf);
      }
      slab.position.set(dcx, 0, dcz);
      group.add(slab);
      // sabit çerçeve: dikmeler, üst kasa, piston kutuları, uyarı ışığı
      for (const sgn of [-1, 1]) {
        B.add("djamb", boxGeo, darkMat, ...(wallsLR ? [dcx + sgn * (cs / 2 - 0.12), wallH / 2, dcz] : [dcx, wallH / 2, dcz + sgn * (cs / 2 - 0.12)]), 0, ...(wallsLR ? [0.26, wallH, 0.5] : [0.5, wallH, 0.26]));
      }
      B.add("dhead", boxGeo, darkMat, dcx, wallH - 0.2, dcz, 0, ...(wallsLR ? [cs, 0.4, 0.5] : [0.5, 0.4, cs]));
      for (const sgn of [-1, 1]) {
        B.add("dpis", cylGeo, steelMat, ...(wallsLR ? [dcx + sgn * 1.0, wallH - 0.5, dcz + 0.3] : [dcx + 0.3, wallH - 0.5, dcz + sgn * 1.0]), 0, 0.06, 1.0, 0.06, ...(wallsLR ? [0, 1.5708] : [1.5708, 0]));
      }
      const beacon = new THREE.Mesh(boxGeo, new THREE.MeshStandardMaterial({ color: 0x331100, emissive: 0xff7a1a, emissiveIntensity: 0 }));
      beacon.scale.set(0.2, 0.12, 0.2);
      beacon.position.set(dcx, wallH - 0.5, dcz);
      group.add(beacon);
      // kart okuyucu (kapı rengiyle aynı LED)
      const rd = new THREE.Mesh(boxGeo, panelMat); rd.scale.set(...(wallsLR ? [0.22, 0.36, 0.1] : [0.1, 0.36, 0.22]));
      rd.position.set(...(wallsLR ? [dcx + cs / 2 - 0.12, 1.4, dcz + 0.3] : [dcx + 0.3, 1.4, dcz + cs / 2 - 0.12]));
      const rdLed = new THREE.Mesh(boxGeo, ledMat); rdLed.scale.set(0.1, 0.06, 0.04);
      rdLed.position.set(rd.position.x, 1.5, rd.position.z + (wallsLR ? 0.07 : 0)); if (!wallsLR) { rdLed.scale.set(0.04, 0.06, 0.1); rdLed.position.x += 0.07; }
      group.add(rd, rdLed);
      world.doors[d.id] = { id: d.id, lv, cx: d.cx, cz: d.cz, kind: d.kind, slab, leaves, wallsLR, beacon, led: ledMat, open: false, locked: d.kind !== "d", k: 0, v: 0, shake: 0, rattle: 0, h: dh, x: dcx, z: dcz };
    }

    // --- dolap / sandıklar
    for (const c of info.conts) {
      const obj = createContainer(c.kind);
      const [fx, fz] = openSide(grid, c.cx, c.cz);
      obj.rotation.y = Math.atan2(fx, fz);
      const back = c.kind === "locker" ? 0.45 : 0.75;
      obj.position.set((c.cx + 0.5) * cs - fx * (cs / 2 - back), 0, (c.cz + 0.5) * cs - fz * (cs / 2 - back));
      group.add(obj);
      world.conts[c.id] = { id: c.id, lv, kind: c.kind, obj, k: 0, open: false };
    }

    // --- görev makineleri
    for (const tk of info.tasks) {
      const cx = Math.floor(tk.x / cs), cz = Math.floor(tk.z / cs);
      const [fx, fz] = openSide(grid, cx, cz);
      const obj = buildTask(tk, { steelMat, darkMat, hazMat, ledR, ledG });
      obj.group.rotation.y = Math.atan2(fx, fz);
      obj.group.position.set(tk.x, 0, tk.z);
      group.add(obj.group);
      world.tasks[tk.id] = { ...obj, lv, def: tk };
    }

    // --- notlar
    L.notes = [];
    for (const n of info.notes) {
      const m = new THREE.Mesh(boxGeo, noteMat);
      m.scale.set(0.5, 0.04, 0.4);
      m.position.set(n.x, 0.06, n.z);
      m.rotation.y = (n.id * 1.9) % 6;
      group.add(m);
      L.notes.push(m);
    }

    B.flush();
    world.levels.push(L);
  });

  // --- ışık havuzu: sahnede hep aynı sayıda ışık (shader yeniden derlenmesin)
  for (let i = 0; i < 4; i++) {
    const l = new THREE.PointLight(0xaec6ff, 0, 15, 1.8);
    scene.add(l);
    world.pool.push(l);
  }

  // --- toz zerrecikleri: oyuncunun çevresinde süzülür, yalnızca ışıklı yerde belli olur
  const DN = 240;
  const dpos = new Float32Array(DN * 3);
  const dgeo = new THREE.BufferGeometry();
  dgeo.setAttribute("position", new THREE.BufferAttribute(dpos, 3));
  const dmat = new THREE.PointsMaterial({ color: 0x9aa6ad, size: 0.05, transparent: true, opacity: 0.1, depthWrite: false });
  const dust = new THREE.Points(dgeo, dmat);
  dust.frustumCulled = false;
  scene.add(dust);
  let dustInit = false, lastT = 0;

  world.currentLv = -1;
  world.setLevel = (lv) => {
    world.currentLv = lv;
    world.levels.forEach((L, i) => { L.group.visible = i === lv; });
    const fc = world.fogs[lv];
    if (fc !== undefined && scene.fog && scene.fog.color && scene.fog.color.setHex) {
      scene.fog.color.setHex(fc);
      if (scene.background && scene.background.setHex) scene.background.setHex(fc);
    }
  };
  world.grid = (lv) => world.grids[lv];

  // ---- kapılar
  world.rattleNear = (lv, x, z) => {
    let best = null, bd = 12;
    for (const d of Object.values(world.doors)) {
      if (d.lv !== lv || d.open) continue;
      const dd = Math.hypot(d.x - x, d.z - z);
      if (dd < bd) { bd = dd; best = d; }
    }
    if (best) { best.rattle = 1; return best; }
    return null;
  };
  world.setDoor = (id, open, locked) => {
    const d = world.doors[id];
    if (!d) return;
    d.open = !!open;
    d.locked = !!locked;
    world.grids[d.lv].setDoor(d.cx, d.cz, d.open);
    d.led.emissive.setHex(d.locked ? 0xff2a1f : 0x39ff6a);
    d.led.emissiveIntensity = d.locked ? 1.4 : 1.0;
  };
  world.setCont = (id, open, loot) => {
    const c = world.conts[id];
    if (!c) return;
    c.open = !!open;
    if (loot !== undefined) world.setContLoot(id, loot);
  };
  // açık dolap/sandıkta duran eşya (yere atılmaz, içeride görünür)
  world.setContLoot = (id, code) => {
    const c = world.conts[id];
    if (!c) return;
    const u = c.obj.userData;
    if (u.lootObj && (!code || u.lootCode !== code)) { c.obj.remove(u.lootObj); u.lootObj = null; u.lootCode = 0; }
    if (code && !u.lootObj && u.lootPos) {
      const m = createItem(code);
      m.position.set(u.lootPos[0], u.lootPos[1], u.lootPos[2]);
      m.scale.setScalar(1.15);
      m.visible = c.k > 0.3;
      c.obj.add(m);
      u.lootObj = m;
      u.lootCode = code;
    }
  };

  // ---- yerdeki eşyalar
  world.addItem = (id, code, x, z, lv, y = 0) => {
    world.removeItem(id);
    const L = world.levels[lv];
    if (!L) return;
    const m = createItem(code);
    m.position.set(x, y > 0 ? y + 0.2 : 0.35, z);
    if (y > 0) m.rotation.y = (id * 1.3) % 6.28;   // rafta düz durur
    L.itemsGroup.add(m);
    world.items.set(id, { obj: m, lv, code, y, phase: Math.random() * 6 });
  };
  world.removeItem = (id) => {
    const it = world.items.get(id);
    if (!it) return;
    it.obj.parent && it.obj.parent.remove(it.obj);
    world.items.delete(id);
  };
  world.syncItems = (list) => {
    const seen = new Set();
    for (const [id, code, x, z, lv, y] of list) {
      seen.add(id);
      if (!world.items.has(id)) world.addItem(id, code, x, z, lv, y);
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
      // sabit hızlı, kalkış-duruşlu mekanik hareket + hafif takılma
      const dir = Math.sign(target - d.k);
      if (dir !== 0) {
        const prev = d.k;
        const sp = d.open ? 1.05 : 1.7;
        d.k += dir * dt * sp * (0.55 + 0.45 * Math.min(1, Math.min(d.k, 1 - d.k) * 8 + 0.35));
        if ((target - d.k) * dir <= 0) d.k = target;
        if (d.open && prev < 0.3 && d.k >= 0.3) d.shake = 0.5;
        if (!d.open && prev > 0.15 && d.k <= 0.15) d.shake = 0.8;   // kapanırken sert çarpma
        if (d.k === target && !d.open) d.shake = 1;
        d.beacon.material.emissiveIntensity = 1.8 * (0.5 + 0.5 * Math.sin(time * 22));
      } else {
        d.beacon.material.emissiveIntensity = 0;
      }
      d.shake = Math.max(0, d.shake - dt * 3);
      d.rattle = Math.max(0, d.rattle - dt * 2.2);
      const off = d.k * (cs / 2 - 0.05);
      const jit = (d.shake * 0.02 + (dir !== 0 ? 0.004 : 0)) * Math.sin(time * 70) + d.rattle * 0.045 * Math.sin(time * 55);
      d.leaves[0].position.set(...(d.wallsLR ? [-off + jit, 0, 0] : [0, 0, -off + jit]));
      d.leaves[1].position.set(...(d.wallsLR ? [off + jit * 0.7, 0, 0] : [0, 0, off + jit * 0.7]));
      d.slab.visible = d.k < 0.99;
    }
    for (const c of Object.values(world.conts)) {
      const target = c.open ? 1 : 0;
      c.k += (target - c.k) * Math.min(1, dt * 6);
      setContainerOpen(c.obj, c.open, c.k);
    }
    for (const it of world.items.values()) {
      if (it.y > 0) continue;
      it.obj.rotation.y += dt * 1.2;
      it.obj.position.y = 0.38 + Math.sin(time * 2 + it.phase) * 0.05;
    }
    for (const tk of Object.values(world.tasks)) if (tk.tick && tk.lv === world.currentLv) tk.tick(dt, time);
    if (time - camT > 0.12) { camT = time; paintCam(time); }
    const pulse = 0.5 + 0.5 * Math.sin(time * 4.2);   // alarm ışıkları
    beaconMat.emissiveIntensity = 0.25 + 2.2 * pulse;
    beaconHalo.opacity = 0.08 + 0.42 * pulse;
    eyeMat.emissiveIntensity = 1.0 + 0.9 * Math.sin(time * 1.3);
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
      const k = pw ? 1 : 0.7;
      l.mesh.material.emissive.setHex(pw ? th.lamp : 0xffb070);
      l.mesh.material.emissiveIntensity = l.type === "dead" ? 0 : f * (pw ? 1.1 : 0.6);
      if (l.halo) {
        l.halo.material.color.setHex(pw ? th.lamp : 0xffb070);
        l.halo.material.opacity = f * (pw ? 0.3 : 0.18);
        l.halo.visible = f > 0.03;
      }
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

    // toz
    const dt = Math.min(0.1, Math.max(0, time - lastT));
    lastT = time;
    for (let i = 0; i < DN; i++) {
      const j = i * 3;
      if (!dustInit) {
        dpos[j] = px + (Math.random() - 0.5) * 24; dpos[j + 1] = 0.2 + Math.random() * 3.2; dpos[j + 2] = pz + (Math.random() - 0.5) * 24;
        continue;
      }
      dpos[j] += Math.sin(time * 0.3 + i) * 0.18 * dt;
      dpos[j + 1] += (Math.cos(time * 0.2 + i * 1.3) * 0.08 - 0.03) * dt;
      dpos[j + 2] += Math.cos(time * 0.27 + i * 0.7) * 0.18 * dt;
      if (dpos[j] - px > 12) dpos[j] -= 24; else if (dpos[j] - px < -12) dpos[j] += 24;
      if (dpos[j + 2] - pz > 12) dpos[j + 2] -= 24; else if (dpos[j + 2] - pz < -12) dpos[j + 2] += 24;
      if (dpos[j + 1] < 0.1) dpos[j + 1] = 3.4; else if (dpos[j + 1] > 3.5) dpos[j + 1] = 0.2;
    }
    dustInit = true;
    if (dgeo.attributes && dgeo.attributes.position) dgeo.attributes.position.needsUpdate = true;
    const lit = cand.length && cand[0].d < 36 ? 0.38 : 0.07;
    dmat.opacity += (lit - dmat.opacity) * Math.min(1, dt * 2);
  };

  return world;
}

// ------------------------------------------------------------------ görev makineleri
function buildTask(tk, M) {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x46535b, roughness: 0.5, metalness: 0.7 });
  const dark = M.darkMat;
  const out = { group: g, update() {} };
  const bx = (w, h, d, mat, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    g.add(m);
    return m;
  };
  const cy = (r, len, mat, x, y, z, rz = 0, rx = 0) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), mat);
    m.position.set(x, y, z);
    m.rotation.z = rz;
    m.rotation.x = rx;
    g.add(m);
    return m;
  };
  const cable = (x0, z0, x1, z1) => {   // yerde sürünen kalın kablo
    const len = Math.hypot(x1 - x0, z1 - z0);
    const m = cy(0.05, len, dark, (x0 + x1) / 2, 0.05, (z0 + z1) / 2, 0, Math.PI / 2);
    m.rotation.set(Math.PI / 2, 0, 0);
    m.rotation.order = "YXZ";
    m.rotation.y = Math.atan2(x1 - x0, z1 - z0);
  };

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
    for (let y = 0; y < cv.height; y += 3) { ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(0, y, cv.width, 1); }   // tarama çizgileri
    scr.tex.needsUpdate = true;
  };

  if (tk.key === "generator") {
    // dizel jeneratör: kızak şasi, motor kasası, radyatör + dönen fan, alternatör, yakıt tankı, egzoz, kontrol dolabı
    const paint = new THREE.MeshStandardMaterial({ color: 0x3f5560, roughness: 0.55, metalness: 0.6 });
    const paintDirty = new THREE.MeshStandardMaterial({ color: 0x2b3a42, roughness: 0.8, metalness: 0.5 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x0e0f10, roughness: 0.95 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xa58a3a, roughness: 0.35, metalness: 0.9 });
    // şasi: iki I-kiriş + enine kirişler + lastik takozlar
    for (const sx of [-1, 1]) bx(0.3, 0.3, 3.4, dark, sx * 1.45, 0.2, 0);
    for (let i = 0; i < 5; i++) bx(3.0, 0.14, 0.24, dark, 0, 0.1, -1.4 + i * 0.7);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(0.4, 0.08, 0.4, rubber, sx * 1.45, 0.04, sz * 1.4);
    // motor kasası: panel + havalandırma
    bx(2.9, 1.55, 2.4, paint, 0, 1.1, 0.1);
    bx(3.0, 0.08, 2.5, paintDirty, 0, 1.92, 0.1);
    for (let i = 0; i < 9; i++) for (const sz of [1, -1]) bx(2.2, 0.035, 0.03, dark, 0, 0.55 + i * 0.09, 0.1 + sz * 1.215);   // panjur
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(0.06, 0.06, 0.06, M.steelMat, sx * 1.3, 1.85, 0.1 + sz * 1.1);   // cıvata
    // alternatör (+x tarafı): yuvarlak gövde, soğutma kanatları
    cy(0.62, 1.1, paint, 1.55, 1.1, 0.0, Math.PI / 2);
    for (let i = 0; i < 6; i++) cy(0.66, 0.04, dark, 1.2 + i * 0.16, 1.1, 0.0, Math.PI / 2);
    cy(0.2, 0.2, M.steelMat, 1.86, 1.1, 0.0, Math.PI / 2);
    // radyatör (-x tarafı): petek ve dönen fan
    bx(0.25, 1.5, 2.2, dark, -1.55, 1.1, 0.1);
    for (let i = 0; i < 14; i++) bx(0.04, 1.4, 0.03, M.steelMat, -1.69, 1.1, -0.95 + i * 0.15);
    const fan = new THREE.Group();
    fan.position.set(-1.78, 1.1, 0.1);
    for (let i = 0; i < 6; i++) {
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.78, 0.2), M.steelMat);
      bl.position.set(0, 0.4 * Math.cos((i / 6) * Math.PI * 2 + 0.01), 0.4 * Math.sin((i / 6) * Math.PI * 2));
      bl.rotation.x = (i / 6) * Math.PI * 2 + 0.35;
      bl.position.y = 0; bl.position.z = 0;
      const arm = new THREE.Group();
      arm.rotation.x = (i / 6) * Math.PI * 2;
      bl.position.y = 0.4;
      bl.rotation.x = 0.35;
      arm.add(bl);
      fan.add(arm);
    }
    fan.add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 10), brass));
    fan.children[fan.children.length - 1].rotation.z = Math.PI / 2;
    g.add(fan);
    // fan koruması (halka ve çubuklar)
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.025, 6, 20), M.steelMat);
    guard.position.set(-1.86, 1.1, 0.1);
    guard.rotation.y = Math.PI / 2;
    g.add(guard);
    for (let i = 0; i < 6; i++) {
      const rod = cy(0.012, 1.24, M.steelMat, -1.86, 1.1, 0.1);
      rod.rotation.x = (i / 6) * Math.PI;
    }
    // yakıt tankı (üstte, kayışlı) + gösterge camı
    cy(0.5, 2.4, paintDirty, 0, 2.5, -0.55, Math.PI / 2);
    for (const x of [-0.8, 0.8]) bx(0.1, 0.12, 1.1, dark, x, 2.1, -0.55);
    cy(0.04, 0.5, new THREE.MeshStandardMaterial({ color: 0xffb02e, emissive: 0x7a4a00, emissiveIntensity: 0.6 }), 1.2, 2.5, -0.55);
    cy(0.1, 0.08, brass, -0.8, 3.02, -0.55);
    // egzoz: boru, susturucu, yağ lekesi
    cy(0.12, 1.0, dark, 0.9, 2.45, 0.7);
    cy(0.26, 0.9, M.steelMat, 0.9, 3.35, 0.7);
    cy(0.14, 0.7, dark, 0.9, 4.0, 0.7);
    cy(0.17, 0.05, brass, 0.9, 4.37, 0.7);
    // kontrol dolabı: yan kapak, göstergeler, kırmızı acil durdurma
    bx(0.12, 1.0, 0.9, dark, 1.52, 1.15, 1.0);
    for (let i = 0; i < 3; i++) {
      const gg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 14), new THREE.MeshStandardMaterial({ color: 0xe8e4d2, roughness: 0.4 }));
      gg.rotation.z = Math.PI / 2;
      gg.position.set(1.6, 1.4, 0.75 + i * 0.25);
      g.add(gg);
      bx(0.02, 0.1, 0.012, new THREE.MeshStandardMaterial({ color: 0xaa1111 }), 1.63, 1.4, 0.75 + i * 0.25);
    }
    const eStop = cy(0.07, 0.06, new THREE.MeshStandardMaterial({ color: 0xd01818, emissive: 0x600000, emissiveIntensity: 0.6 }), 1.62, 1.0, 1.0, Math.PI / 2);
    bx(0.05, 0.2, 0.4, M.hazMat, 1.6, 0.8, 1.0);
    // yağ birikintisi ve damlama
    const oil = new THREE.Mesh(new THREE.CircleGeometry(0.9, 16), new THREE.MeshStandardMaterial({ color: 0x050403, roughness: 0.05, metalness: 0.3 }));
    oil.rotation.x = -Math.PI / 2;
    oil.position.set(-0.3, 0.012, 1.9);
    g.add(oil);
    // ön ve arkada sigorta yuvaları: çerçeveli panel, her yuva çıplak sigorta soketi
    const slots = [];
    for (let i = 0; i < tk.n; i++) {
      const m = new THREE.MeshStandardMaterial({ color: 0x1a0c0c, emissive: 0xff2a1f, emissiveIntensity: 0.9 });
      slots.push(m);
    }
    for (const sz of [1, -1]) {
      bx(0.7 + tk.n * 0.7, 0.9, 0.08, dark, 0, 1.55, sz * 1.31);
      bx(0.5 + tk.n * 0.7, 0.04, 0.02, M.hazMat, 0, 2.03, sz * 1.36);
      for (let i = 0; i < tk.n; i++) {
        const sx = -0.35 * (tk.n - 1) + i * 0.7;
        cy(0.17, 0.06, M.steelMat, sx, 1.55, sz * 1.38, 0, Math.PI / 2);
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.45, 0.1), slots[i]);
        s.position.set(sx, 1.55, sz * 1.41);
        g.add(s);
        cy(0.035, 0.14, brass, sx, 1.55, sz * 1.46, 0, Math.PI / 2);
      }
    }
    // kalın kablolar
    cable(0.6, 1.6, 1.8, 2.6); cable(-0.6, 1.6, -1.3, 2.8); cable(1.0, 1.0, 2.0, 0.2);
    let running = 0;
    out.update = (prog, count) => {
      slots.forEach((m, i) => { const on = i < count; m.emissive.setHex(on ? 0x39ff6a : 0xff2a1f); m.emissiveIntensity = on ? 1.5 : 0.9; });
      running = tk.n ? count / tk.n : 0;
    };
    let fs = 0;
    out.tick = (dt, time) => {
      fs += (running * 20 - fs) * Math.min(1, dt * 1.5);   // fan yavaş yavaş hızlanır
      fan.rotation.x += fs * dt;
      const sh = running > 0 ? Math.sin(time * 48) * 0.004 * (0.4 + running) : 0;
      g.position.y = sh;
    };
    return out;
  }
  const isTerm = tk.key === "terminal";
  if (isTerm) {
    bx(3.0, 1.0, 1.4, metal, 0, 0.5, 0);
    bx(3.1, 0.08, 1.5, dark, 0, 1.04, 0);
    bx(1.0, 1.1, 0.2, dark, 0, 1.6, -0.1);
    bx(1.6, 0.05, 0.5, dark, 0, 1.1, 0.45);                              // klavye
    for (let i = 0; i < 24; i++) bx(0.05, 0.03, 0.05, M.ledG, -0.7 + (i % 12) * 0.13, 1.14, 0.35 + Math.floor(i / 12) * 0.14);
    for (const sx of [-1, 1]) {                                          // yan ölü monitörler
      bx(0.7, 0.55, 0.08, dark, sx * 1.15, 1.55, 0.1, -sx * 0.35);
    }
    cable(0.4, 0.7, 1.6, 1.8); cable(-0.5, 0.7, -1.4, 2.0);
  } else {
    bx(1.8, 0.2, 1.4, M.hazMat, 0, 0.1, 0);
    bx(1.6, 2.6, 1.2, metal, 0, 1.5, 0);
    bx(1.2, 0.15, 0.5, dark, 0, 2.0, 0.65);
    for (let i = 0; i < 4; i++) bx(0.14, 0.14, 0.1, i % 2 ? M.ledR : M.ledG, -0.4 + i * 0.27, 1.0, 0.62);
    cy(0.06, 0.5, M.steelMat, 0.55, 1.45, 0.68, 0, Math.PI / 4);        // kol
    cable(0.5, 0.6, 1.5, 1.9);
  }
  const scr = mkScreen(isTerm ? 2.4 : 1.3, isTerm ? 1.2 : 0.9);
  scr.mesh.position.set(0, isTerm ? 1.95 : 1.9, isTerm ? 0.2 : 0.62);
  if (isTerm) scr.mesh.rotation.x = -0.25;
  g.add(scr.mesh);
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
