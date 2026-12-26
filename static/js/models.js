// Oyuncu (temizlik ekibi) ve robot modelleri: tamamen kodla çizilen low-poly parçalar.
import * as THREE from "three";

export const SUITS = [0xe0b020, 0xe2661c, 0xd8dde2, 0x2f6fd0, 0x3f9a4a, 0xc02f2f, 0x2a2d33, 0x1f9d9a, 0x7a46b8, 0x6b7a35];
export const VISORS = [0x4cf0ff, 0xffb02e, 0x56ff8a, 0xff4a4a, 0xf2f8ff, 0xff4ad8, 0x5a8cff, 0x14181c];
export const PATCHES = [0xffffff, 0xff4d2e, 0xffc400, 0x2fc4ff, 0x59e07a, 0xc077ff, 0xff7ac8, 0x222222];

const geos = new Map();
function box(w, h, d) {
  const k = `${w},${h},${d}`;
  if (!geos.has(k)) geos.set(k, new THREE.BoxGeometry(w, h, d));
  return geos.get(k);
}
function cyl(r, h, seg = 10) {
  const k = `c${r},${h},${seg}`;
  if (!geos.has(k)) geos.set(k, new THREE.CylinderGeometry(r, r, h, seg));
  return geos.get(k);
}
function sph(r, w = 14, h = 10) {
  const k = `s${r},${w},${h}`;
  if (!geos.has(k)) geos.set(k, new THREE.SphereGeometry(r, w, h));
  return geos.get(k);
}
const dimHex = (c, k) => (Math.round(((c >> 16) & 255) * k) << 16) | (Math.round(((c >> 8) & 255) * k) << 8) | Math.round((c & 255) * k);
const mesh = (g, m) => new THREE.Mesh(g, m);
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, ...o });
const glow = (color, k = 1) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.4 });

function pivot(x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  return g;
}

// ---------------------------------------------------------------- silah (oyuncu avatarı ve birinci şahıs için ortak)
// Yerel -z namlu yönü, +y yukarı; kabzanın merkezi orijindir. userData.muzzle: namlu ucu (z).
const cyl2 = (rt, rb, h, seg = 10) => {
  const k = `k${rt},${rb},${h},${seg}`;
  if (!geos.has(k)) geos.set(k, new THREE.CylinderGeometry(rt, rb, h, seg));
  return geos.get(k);
};
const cone = (r, h, seg = 6) => {
  const k = `n${r},${h},${seg}`;
  if (!geos.has(k)) geos.set(k, new THREE.ConeGeometry(r, h, seg));
  return geos.get(k);
};
let gunMats = null;
function GM() {
  if (gunMats) return gunMats;
  gunMats = {
    body: std(0x3b4047, { roughness: 0.42, metalness: 0.75 }),
    dark: std(0x14171a, { roughness: 0.55, metalness: 0.6 }),
    steel: std(0x8d949b, { roughness: 0.3, metalness: 0.9 }),
    poly: std(0x1b1e22, { roughness: 0.85, metalness: 0.1 }),
    cell: glow(0x49d6ff, 1.5),
    lens: glow(0xff3b2a, 1.6),
    tape: std(0xd9a21b, { roughness: 0.7 }),
  };
  return gunMats;
}

export function createGun() {
  const m = GM();
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const o = mesh(geo, mat);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    g.add(o);
    return o;
  };
  const HP = Math.PI / 2;
  // gövde (receiver) + üst ray
  add(box(0.054, 0.082, 0.3), m.body, 0, 0.012, -0.11);
  add(box(0.034, 0.014, 0.3), m.steel, 0, 0.06, -0.12);
  for (let i = 0; i < 6; i++) add(box(0.036, 0.008, 0.012), m.dark, 0, 0.068, -0.03 - i * 0.045);   // ray dişleri
  add(box(0.058, 0.03, 0.1), m.dark, 0, -0.02, 0.04);                                              // arka kasa
  // yanlarda kapak ve vida
  for (const sx of [-1, 1]) {
    add(box(0.004, 0.05, 0.14), m.steel, sx * 0.028, 0.012, -0.13);
    add(cyl2(0.007, 0.007, 0.006, 8), m.dark, sx * 0.03, 0.03, -0.05, 0, 0, HP);
  }
  // el koruması: delikli tüp + enerji bobini
  add(cyl2(0.03, 0.03, 0.3, 10), m.body, 0, 0.006, -0.4, HP, 0, 0);
  for (let i = 0; i < 4; i++) add(cyl2(0.034, 0.034, 0.014, 10), m.dark, 0, 0.006, -0.3 - i * 0.07, HP, 0, 0);
  for (const sx of [-1, 1]) add(box(0.006, 0.012, 0.22), m.cell, sx * 0.031, 0.006, -0.4);
  // namlu ve ağız freni
  add(cyl2(0.011, 0.011, 0.2, 8), m.steel, 0, 0.006, -0.62, HP, 0, 0);
  add(box(0.05, 0.04, 0.06), m.dark, 0, 0.006, -0.69);
  add(box(0.052, 0.008, 0.03), m.steel, 0, 0.026, -0.69);
  // nişangâh: koruyucu + kırmızı nokta
  add(box(0.042, 0.04, 0.09), m.dark, 0, 0.093, -0.1);
  add(box(0.034, 0.028, 0.004), m.lens, 0, 0.096, -0.148);
  add(box(0.02, 0.014, 0.01), m.steel, 0, 0.12, -0.2);   // arka dişli
  // kabza + tetik koruması
  add(box(0.04, 0.11, 0.05), m.poly, 0, -0.08, 0.03, 0.28, 0, 0);
  add(box(0.042, 0.02, 0.052), m.dark, 0, -0.14, 0.05, 0.28, 0, 0);
  add(box(0.008, 0.024, 0.064), m.dark, 0, -0.046, -0.055);
  add(box(0.008, 0.04, 0.008), m.steel, 0, -0.05, -0.03, 0.3, 0, 0);
  // şarjör: enerji hücresi ve sayacı
  add(box(0.04, 0.12, 0.058), m.dark, 0, -0.088, -0.14);
  add(box(0.006, 0.07, 0.03), m.cell, 0.021, -0.085, -0.14);
  add(box(0.045, 0.012, 0.062), m.tape, 0, -0.03, -0.14);
  // dipçik
  add(box(0.038, 0.07, 0.16), m.poly, 0, -0.005, 0.2, -0.08, 0, 0);
  add(box(0.042, 0.09, 0.02), m.dark, 0, -0.01, 0.285);
  // dipçik yanağı
  add(box(0.034, 0.022, 0.09), m.poly, 0, 0.04, 0.17);
  g.userData.muzzle = -0.74;
  return g;
}

// ---------------------------------------------------------------- insan (oyuncu ve ceset için ortak gövde)
// Yerel +z ön, y yukarı, ayaklar y=0. Eklemler: legL/legR (kalça), kneeL/kneeR, armL/armR (omuz), elbowL/elbowR.
// Yerel +z ön, y yukarı, ayaklar y=0 (boy ~1.78 m). Eklemler: legL/legR (kalça), kneeL/kneeR, footL/footR (ayak bileği),
// armL/armR (omuz), elbowL/elbowR, head, chest (bel üstü), hips (kalça grubu).
export const SKINS = [0xf6d7c3, 0xefc2a0, 0xdba982, 0xc68863, 0xa86a47, 0x8a5233, 0x6a3b24, 0x452413];
export const HAIRC = [0x0f0c0a, 0x2a1b12, 0x4d331f, 0x8a5a2b, 0xc79a52, 0xe3c987, 0xa83a1a, 0x777b7f, 0xdedede, 0x2f6fd0];
export const PANTS = [0x2b2f36, 0x15171a, 0x7a6d52, 0x1f2c4a, 0x4b5232, 0x4a3426, 0x3d5a80, 0x8a8f95];
export const BOOTS = [0x1a1d22, 0x3b2a1e, 0x4a4f3a, 0x7a1d1d, 0xb8b8b0];
export const EYEC = [0x4a2f1a, 0x2e6fb0, 0x3f7a4a, 0x77828c, 0x8a6a2a];
export const GLOVES = [0, 0x16181b, 0x9a7b4f, 0xe0b020];
// seçenek sayıları (sunucudaki PROFILE_LIMITS ile aynı olmalı)
export const PROFILE_COUNTS = { suit: 10, visor: 8, helmet: 8, pack: 6, patch: 8, skin: 8, hair: 10, hcol: 10, beard: 5, outfit: 4, pants: 8, boots: 5, gloves: 4, mask: 4, glasses: 4, eyes: 5, face: 4 };

let humanMats = null;
function HM() {
  if (humanMats) return humanMats;
  humanMats = {
    dark: std(0x1a1d22, { roughness: 0.9 }),
    rubber: std(0x0f1113, { roughness: 0.95 }),
    metal: std(0x7b838c, { roughness: 0.4, metalness: 0.7 }),
    strap: std(0x2b2f2a, { roughness: 0.9 }),
    refl: std(0xe3e8ec, { roughness: 0.4, emissive: 0x6c7074, emissiveIntensity: 0.55 }),
    white: std(0xf0f0ea, { roughness: 0.5 }),
    lensGlass: new THREE.MeshStandardMaterial({ color: 0xaad8ff, transparent: true, opacity: 0.25, roughness: 0.05, metalness: 0.4 }),
    mouth: std(0x6a2f2c, { roughness: 0.6 }),
  };
  return humanMats;
}
const dome = (r, len, seg = 14) => {
  const k = `d${r},${len},${seg}`;
  if (!geos.has(k)) geos.set(k, new THREE.SphereGeometry(r, seg, 8, 0, Math.PI * 2, 0, len));
  return geos.get(k);
};
const mixHex = (a, b, k) => {
  const f = (s) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
  return (f(16) << 16) | (f(8) << 8) | f(0);
};

function buildHuman(P, o = {}) {
  const H = HM();
  const pick = (k, n) => ((P[k] | 0) % n + n) % n;
  const suitC = o.suitCol != null ? o.suitCol : SUITS[pick("suit", SUITS.length)];
  const outfit = pick("outfit", 4);
  const pantsC = outfit === 0 ? suitC : PANTS[pick("pants", PANTS.length)];
  let skinC = SKINS[pick("skin", SKINS.length)];
  if (o.dead) skinC = mixHex(skinC, 0x8a9088, 0.38);
  const hairC = HAIRC[pick("hcol", HAIRC.length)];
  const hairStyle = pick("hair", 10);
  const beard = pick("beard", 5);
  const mask = pick("mask", 4);
  const glasses = pick("glasses", 4);
  const head_ = pick("helmet", 8);
  const gloveC = GLOVES[pick("gloves", 4)];
  const bootC = BOOTS[pick("boots", BOOTS.length)];
  const eyeC = EYEC[pick("eyes", EYEC.length)];
  const faceV = pick("face", 4);
  const visorC = VISORS[pick("visor", VISORS.length)];
  const patchC = PATCHES[pick("patch", PATCHES.length)];

  const skin = std(skinC, { roughness: 0.62 });
  const skinD = std(mixHex(skinC, 0x3a1008, 0.28), { roughness: 0.7 });
  const top = std(suitC, { roughness: outfit === 3 ? 0.95 : 0.82 });
  const topD = std(dimHex(suitC, 0.7), { roughness: 0.9 });
  const pants = std(pantsC, { roughness: 0.88 });
  const pantsD = std(dimHex(pantsC, 0.72), { roughness: 0.92 });
  const boot = std(bootC, { roughness: 0.7 });
  const bootD = std(dimHex(bootC, 0.6), { roughness: 0.8 });
  const hairM = std(hairC, { roughness: 0.55 });
  const glove = gloveC ? std(gloveC, { roughness: 0.75 }) : null;
  const handM = glove || skin;
  const visor = glow(visorC, o.dead ? 0.08 : 0.9);
  const patch = glow(patchC, 0.35);
  const dark = H.dark, metal = H.metal, strap = H.strap;
  const g = new THREE.Group();
  g.rotation.order = "YXZ";
  const u = { suit: top, suit2: topD };
  const add = (parent, geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
    const m = mesh(geo, mat);
    m.position.set(x, y, z);
    if (sx !== 1 || sy !== 1 || sz !== 1) m.scale.set(sx, sy, sz);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  };

  // =============== kalça grubu: pelvis + bacaklar
  const hips = pivot(0, 0.95, 0);
  u.hips = hips;
  add(hips, sph(0.16, 14, 10), pants, 0, 0.03, 0, 1.0, 0.8, 0.74);
  add(hips, sph(0.15, 12, 8), pantsD, 0, -0.06, -0.02, 1.0, 0.7, 0.8);   // kalça/popo hacmi
  const mkLeg = (sx) => {
    const hip = pivot(sx * 0.088, 0, 0);
    add(hip, sph(0.092, 10, 8), pants, 0, 0, 0, 1, 1.1, 1);
    add(hip, cyl2(0.088, 0.066, 0.45, 12), pants, 0, -0.235, 0);
    if (outfit !== 0) add(hip, box(0.035, 0.13, 0.11), pantsD, sx * 0.085, -0.2, 0.0);      // kargo cep
    const knee = pivot(0, -0.46, 0);
    add(knee, sph(0.066, 10, 8), pantsD, 0, 0, 0.004, 1, 1, 1.05);
    add(knee, cyl2(0.066, 0.05, 0.38, 12), pants, 0, -0.2, 0);
    add(knee, sph(0.06, 10, 8), pants, 0, -0.12, -0.022, 1, 1.5, 1);                          // baldır
    const ankle = pivot(0, -0.4, 0);
    knee.add(ankle);
    add(ankle, cyl2(0.058, 0.052, 0.17, 12), boot, 0, 0.03, 0);                                // bot konçu
    add(ankle, box(0.096, 0.07, 0.17), boot, 0, -0.045, 0.045);
    add(ankle, sph(0.05, 10, 8), boot, 0, -0.05, 0.135, 1, 0.78, 1.1);                          // burun
    add(ankle, box(0.1, 0.028, 0.27), H.rubber, 0, -0.078, 0.055);
    add(ankle, box(0.1, 0.034, 0.06), H.rubber, 0, -0.07, -0.05);
    add(ankle, box(0.105, 0.03, 0.02), bootD, 0, 0.1, 0.04, 1, 1, 1, 0.3, 0, 0);               // dil
    if (outfit === 0) add(knee, cyl2(0.068, 0.062, 0.045, 12), H.refl, 0, -0.27, 0);
    hip.add(knee);
    hips.add(hip);
    return [hip, knee, ankle];
  };
  [u.legL, u.kneeL, u.footL] = mkLeg(-1);
  [u.legR, u.kneeR, u.footR] = mkLeg(1);
  g.add(hips);

  // =============== üst gövde grubu (bel eklemi)
  const chest = pivot(0, 1.02, 0);
  u.chest = chest;
  g.add(chest);
  // karın, göğüs, omuz çizgisi, boyun
  add(chest, cyl2(0.15, 0.142, 0.18, 14), top, 0, 0.0, 0, 1, 1, 0.68);
  const ch = add(chest, cyl2(0.188, 0.152, 0.4, 16), top, 0, 0.27, 0, 1, 1, 0.64);
  add(chest, sph(0.12, 12, 8), top, -0.085, 0.36, 0.045, 1, 0.82, 0.62);                         // göğüs kasları
  add(chest, sph(0.12, 12, 8), top, 0.085, 0.36, 0.045, 1, 0.82, 0.62);
  add(chest, sph(0.19, 14, 8), top, 0, 0.47, -0.005, 1.0, 0.28, 0.58);                           // trapez/omuz eğimi
  add(chest, cyl2(0.056, 0.064, 0.12, 10), skin, 0, 0.58, 0.004);                                // boyun
  add(chest, sph(0.052, 8, 6), skin, 0, 0.55, 0.03, 1, 0.9, 0.7);
  // yaka
  if (outfit === 0 || outfit === 1) {
    add(chest, cyl2(0.092, 0.11, 0.05, 14), topD, 0, 0.545, -0.005, 1, 1, 0.92);
    add(chest, box(0.06, 0.05, 0.035), topD, -0.05, 0.535, 0.075, 1, 1, 1, 0.3, 0, 0.5);
    add(chest, box(0.06, 0.05, 0.035), topD, 0.05, 0.535, 0.075, 1, 1, 1, 0.3, 0, -0.5);
  }
  // bel kemeri
  add(chest, cyl2(0.152, 0.152, 0.055, 14), strap, 0, -0.07, 0, 1, 1, 0.7);
  add(chest, box(0.055, 0.04, 0.02), metal, 0, -0.07, 0.108);
  for (const sx of [-1, 1]) add(chest, box(0.05, 0.09, 0.08), strap, sx * 0.14, -0.1, 0.03);   // kemer çantaları

  // kıyafet tipine özgü detaylar
  if (outfit === 0) {
    // tulum: yansıtıcı şeritler, göğüs cebi, fermuar
    add(chest, cyl2(0.176, 0.173, 0.04, 16), H.refl, 0, 0.18, 0, 1, 1, 0.645);
    add(chest, cyl2(0.186, 0.18, 0.04, 16), H.refl, 0, 0.28, 0, 1, 1, 0.645);
    add(chest, box(0.1, 0.095, 0.025), topD, -0.095, 0.36, 0.108);
    add(chest, box(0.012, 0.36, 0.01), dark, 0, 0.26, 0.122);
    add(chest, box(0.065, 0.04, 0.008), patch, 0.095, 0.4, 0.112);
  } else if (outfit === 1) {
    // ceket: belde bant, cepler, fermuar
    add(chest, cyl2(0.158, 0.162, 0.07, 16), topD, 0, -0.035, 0, 1, 1, 0.7);
    add(chest, box(0.012, 0.42, 0.012), dark, 0, 0.22, 0.123);
    add(chest, box(0.08, 0.07, 0.03), topD, -0.095, 0.03, 0.098, 1, 1, 1, -0.1, 0, 0);
    add(chest, box(0.08, 0.07, 0.03), topD, 0.095, 0.03, 0.098, 1, 1, 1, -0.1, 0, 0);
    add(chest, box(0.065, 0.04, 0.008), patch, 0.095, 0.4, 0.112);
  } else if (outfit === 2) {
    // taktik yelek: plakalar, şarjör ceplerinin sıraları, omuz askıları
    const vest = std(0x2a2e2b, { roughness: 0.9 });
    add(chest, cyl2(0.196, 0.162, 0.34, 16), vest, 0, 0.27, 0.0, 1.0, 1, 0.68);
    add(chest, box(0.2, 0.22, 0.04), std(0x1d201f, { roughness: 0.7 }), 0, 0.31, 0.118);
    for (let i = 0; i < 3; i++) add(chest, box(0.052, 0.08, 0.04), strap, -0.07 + i * 0.07, 0.14, 0.12);
    for (const sx of [-1, 1]) add(chest, box(0.06, 0.05, 0.22), vest, sx * 0.1, 0.5, 0.0);
    const radio = mesh(box(0.05, 0.1, 0.04), dark);
    radio.position.set(0.16, 0.42, 0.06);
    chest.add(radio);
    add(chest, cyl(0.005, 0.13, 5), dark, 0.165, 0.53, 0.06);
    add(chest, sph(0.008, 6, 4), glow(0x6aff7a, 1.6), 0.158, 0.46, 0.082);
    add(chest, box(0.065, 0.04, 0.008), patch, -0.09, 0.4, 0.14);
  } else {
    // kapüşonlu: kanguru cep, bağcıklar, sırtta toplanmış kapüşon
    add(chest, box(0.24, 0.1, 0.05), topD, 0, 0.06, 0.1, 1, 1, 1, -0.1, 0, 0);
    add(chest, cyl(0.006, 0.12, 5), H.white, -0.035, 0.38, 0.125);
    add(chest, cyl(0.006, 0.12, 5), H.white, 0.035, 0.38, 0.125);
    add(chest, cyl2(0.1, 0.12, 0.09, 14), top, 0, 0.55, -0.05, 1, 1, 0.9);
    add(chest, sph(0.105, 12, 8), top, 0, 0.55, -0.09, 1, 0.8, 0.9);                              // toplanmış kapüşon
    add(chest, box(0.065, 0.04, 0.008), patch, 0.095, 0.4, 0.115);
  }

  // ---- kollar
  const shortSleeve = outfit === 2;
  const mkArm = (sx, left) => {
    const sh = pivot(sx * 0.208, 0.5, 0);
    add(sh, sph(0.07, 12, 8), top, 0, 0, 0, 1, 0.92, 1.0);                                        // deltoid
    add(sh, cyl2(0.056, 0.047, 0.3, 12), shortSleeve ? skin : top, 0, -0.165, 0);
    if (shortSleeve) add(sh, cyl2(0.06, 0.058, 0.14, 12), top, 0, -0.07, 0);
    const el = pivot(0, -0.32, 0);
    add(el, sph(0.047, 10, 8), shortSleeve ? skin : topD, 0, 0, 0);
    add(el, cyl2(0.047, 0.036, 0.26, 12), shortSleeve ? skin : top, 0, -0.14, 0);
    add(el, sph(0.045, 10, 8), shortSleeve ? skin : top, 0, -0.06, -0.006, 1, 1.4, 1);            // ön kol kası
    if (!shortSleeve) add(el, cyl2(0.04, 0.04, 0.035, 12), outfit === 0 ? H.refl : topD, 0, -0.26, 0);    // manşet
    // el: avuç, dört parmak (kıvrık), başparmak
    const hand = pivot(0, -0.285, 0);
    add(hand, box(0.075, 0.085, 0.034), handM, 0, -0.03, 0);
    add(hand, box(0.07, 0.06, 0.03), handM, 0, -0.095, 0.014, 1, 1, 1, -0.5, 0, 0);
    add(hand, box(0.02, 0.06, 0.024), handM, sx * 0.045, -0.04, 0.012, 1, 1, 1, -0.4, 0, sx * 0.35);
    add(hand, box(0.076, 0.012, 0.036), glove ? strap : skin, 0, 0.012, 0);
    el.add(hand);
    sh.add(el);
    return [sh, el, hand];
  };
  [u.armL, u.elbowL, u.handL] = mkArm(-1, true);
  [u.armR, u.elbowR, u.handR] = mkArm(1, false);
  add(u.armL, cyl2(0.058, 0.055, 0.07, 12), patch, 0, -0.1, 0);                                    // kol bandı
  chest.add(u.armL, u.armR);

  // ---- silah (sağ elde)
  if (!o.noGun) {
    const gun = createGun();
    gun.position.set(0, -0.3, 0.02);
    gun.scale.setScalar(0.92);
    u.elbowR.add(gun);
    u.gun = gun;
    u.gunRest = gun.rotation;
  }

  // =============== kafa
  const head = pivot(0, 0.66, 0);
  u.head = head;
  chest.add(head);
  const skull = add(head, sph(0.1, 18, 14), skin, 0, 0.03, -0.005, 0.86, 1.1, 1.02);
  add(head, sph(0.08, 14, 10), skin, 0, -0.043, 0.012, 1.0, 0.9, 0.98);                            // çene/yanak
  add(head, sph(0.03, 8, 6), skin, 0, -0.092, 0.07, 1.2, 0.8, 1.0);                                // çene ucu
  for (const sx of [-1, 1]) {
    add(head, sph(0.026, 8, 6), skin, sx * 0.087, 0.0, -0.005, 0.45, 1.0, 0.75);                   // kulak
  }
  // yüz: göz akları, iris, göz kapağı, kaşlar, burun, ağız
  const eyeW = std(o.dead ? 0xcfcfc0 : 0xf2f0ea, { roughness: 0.3 });
  const iris = std(o.dead ? 0x8a8a80 : eyeC, { roughness: 0.3 });
  const pupil = std(0x050505, { roughness: 0.2 });
  u.lids = [];
  for (const sx of [-1, 1]) {
    add(head, sph(0.0135, 10, 8), eyeW, sx * 0.037, 0.04, 0.085, 1.2, 0.8, 0.7);
    add(head, sph(0.0098, 8, 6), iris, sx * 0.037, 0.04, 0.0925, 1, 1, 0.5);
    add(head, sph(0.0045, 6, 4), pupil, sx * 0.037, 0.04, 0.0965, 1, 1, 0.4);
    const lid = add(head, sph(0.0155, 10, 8), skin, sx * 0.037, 0.043, 0.0855, 1.25, 0.01, 0.8);
    lid.userData.base = 0.01;
    u.lids.push(lid);
    add(head, box(0.042, 0.009, 0.012), hairM, sx * 0.038, 0.068, 0.088, 1, 1, 1, -0.2, 0, sx * -0.14 + (faceV === 1 ? sx * 0.18 : 0));
  }
  add(head, box(0.016, 0.05, 0.02), skin, 0, 0.012, 0.1, 1, 1, 1, -0.2, 0, 0);                    // burun sırtı
  add(head, sph(0.02, 8, 6), skin, 0, -0.012, 0.108, 1.1, 0.9, 1.0);
  add(head, sph(0.011, 6, 4), skinD, -0.014, -0.02, 0.104);
  add(head, sph(0.011, 6, 4), skinD, 0.014, -0.02, 0.104);
  const mw = faceV === 2 ? 0.06 : 0.05;
  add(head, box(mw, 0.007, 0.01), H.mouth, 0, -0.055, 0.092, 1, 1, 1, 0, 0, faceV === 1 ? 0.0 : 0);
  add(head, box(mw * 0.8, 0.012, 0.012), skinD, 0, -0.0645, 0.088, 1, 1, 1, 0.1, 0, 0);          // alt dudak gölgesi
  if (faceV === 3) {   // yara izi
    add(head, box(0.006, 0.07, 0.006), std(0x7a2a2a, { roughness: 0.5 }), 0.045, 0.02, 0.09, 1, 1, 1, 0, 0, 0.25);
  }

  // ---- saç
  const covered = head_ === 0 || head_ === 1 || head_ === 6 ? 1 : head_ === 2 || head_ === 4 ? 2 : 0;
  const hair = new THREE.Group();
  head.add(hair);
  const cap = (r, y, z, sx = 0.9, sy = 1.0, sz = 1.05, len = 1.95) => add(hair, dome(r, len, 16), hairM, 0, y, z, sx, sy, sz, -0.5, 0, 0);
  if (hairStyle !== 0 && covered < 2) {
    if (hairStyle === 1) cap(0.103, 0.045, -0.005, 0.87, 1.04, 1.02, 1.8);                         // kısa kesim
    if (hairStyle === 2 || hairStyle === 3) {
      cap(0.108, 0.05, -0.01, 0.9, 1.06, 1.05, 1.95);
      if (covered === 0) add(hair, box(0.17, 0.035, 0.045), hairM, hairStyle === 3 ? 0.02 : 0, 0.108, 0.075, 1, 1, 1, 0.5, 0, hairStyle === 3 ? -0.18 : 0);
    }
    if (hairStyle === 4 || hairStyle === 5 || hairStyle === 6) {
      cap(0.11, 0.05, -0.012, 0.92, 1.06, 1.06, 2.0);
      if (hairStyle === 4) {   // uzun saç: omuza kadar iner
        add(hair, box(0.19, 0.26, 0.05), hairM, 0, -0.07, -0.085, 1, 1, 1, 0.05, 0, 0);
        for (const sx of [-1, 1]) add(hair, box(0.03, 0.2, 0.09), hairM, sx * 0.085, -0.04, -0.03);
      }
      if (hairStyle === 5) {   // at kuyruğu
        add(hair, cyl2(0.032, 0.018, 0.24, 8), hairM, 0, -0.03, -0.14, 1, 1, 1, 0.4, 0, 0);
        add(hair, sph(0.026, 8, 6), hairM, 0, 0.0, -0.105);
      }
      if (hairStyle === 6 && covered === 0) add(hair, sph(0.05, 10, 8), hairM, 0, 0.14, -0.05);   // topuz
      if (hairStyle === 6) add(hair, sph(0.04, 8, 6), hairM, 0, 0.1, -0.1);
    }
    if (hairStyle === 7 && covered === 0) {   // mohawk
      for (let i = 0; i < 6; i++) add(hair, box(0.022, 0.07 - Math.abs(i - 2.5) * 0.008, 0.035), hairM, 0, 0.12 - Math.abs(i - 2.5) * 0.005, 0.07 - i * 0.03, 1, 1, 1, -0.2 + i * 0.1, 0, 0);
      cap(0.1, 0.035, -0.005, 0.8, 1.0, 1.0, 1.7);
    }
    if (hairStyle === 8 && covered === 0) add(hair, sph(0.15, 14, 10), hairM, 0, 0.06, -0.025, 1.0, 0.95, 1.0);   // afro
    if (hairStyle === 9) {   // dağınık/kıvırcık
      cap(0.105, 0.05, -0.008, 0.9, 1.05, 1.05, 2.0);
      if (covered === 0) for (let i = 0; i < 9; i++) {
        const a = i * 0.7;
        add(hair, sph(0.04, 7, 5), hairM, Math.cos(a) * 0.06, 0.1 + (i % 3) * 0.012, Math.sin(a) * 0.06 - 0.01);
      }
    }
  }
  // sakal ve bıyık
  const beardM = std(mixHex(hairC, 0x000000, 0.1), { roughness: 0.8 });
  if (beard === 1) add(head, dome(0.093, 1.5, 14), std(mixHex(skinC, hairC, 0.45), { roughness: 0.85 }), 0, -0.075, 0.012, 0.87, 0.9, 1.02, Math.PI, 0, 0);
  if (beard >= 2) add(head, box(0.058, 0.014, 0.02), beardM, 0, -0.037, 0.104, 1, 1, 1, 0.1, 0, 0);
  if (beard === 3) add(head, box(0.026, 0.035, 0.022), beardM, 0, -0.092, 0.092, 1, 1, 1, 0.2, 0, 0);
  if (beard === 4) {
    add(head, sph(0.082, 12, 10), beardM, 0, -0.065, 0.01, 0.98, 0.78, 0.98);
    add(head, box(0.058, 0.014, 0.02), beardM, 0, -0.037, 0.104, 1, 1, 1, 0.1, 0, 0);
    add(head, sph(0.03, 8, 6), beardM, 0, -0.105, 0.06, 1.3, 1, 1);
  }

  // ---- maske
  if (mask === 1) {            // cerrahi maske
    add(head, box(0.14, 0.085, 0.075), std(0x9ed6e6, { roughness: 0.8 }), 0, -0.04, 0.062, 1, 1, 1, 0.05, 0, 0);
    for (let i = 0; i < 3; i++) add(head, box(0.13, 0.004, 0.077), std(0x7fbccf), 0, -0.06 + i * 0.02, 0.063);
    for (const sx of [-1, 1]) add(head, cyl(0.004, 0.1, 4), H.white, sx * 0.088, -0.01, 0.0, 1, 1, 1, 0, 0, 0.1);
  } else if (mask === 2) {     // bandana
    add(head, dome(0.098, 1.65, 14), std(0x7a1d1d, { roughness: 0.95 }), 0, -0.052, 0.008, 0.9, 0.98, 1.06, Math.PI, 0, 0);
    add(head, box(0.14, 0.05, 0.07), std(0x7a1d1d, { roughness: 0.95 }), 0, -0.03, 0.075);
    add(head, box(0.05, 0.08, 0.02), std(0x7a1d1d), 0, -0.06, -0.1);
  } else if (mask === 3) {     // yarım yüz solunum maskesi
    add(head, sph(0.075, 12, 8), std(0x23272b, { roughness: 0.6 }), 0, -0.045, 0.06, 1.1, 0.85, 0.85);
    for (const sx of [-1, 1]) { const f = add(head, cyl2(0.03, 0.03, 0.04, 10), metal, sx * 0.058, -0.065, 0.1, 1, 1, 1, Math.PI / 2, 0, 0); void f; }
    add(head, cyl2(0.1, 0.1, 0.014, 14), strap, 0, 0.01, 0, 0.9, 1, 1.0);
  }

  // ---- gözlük
  if (glasses === 1) {
    for (const sx of [-1, 1]) {
      add(head, cyl2(0.026, 0.026, 0.006, 14), std(0x14181c, { roughness: 0.3, metalness: 0.5 }), sx * 0.037, 0.04, 0.105, 1, 1, 1, Math.PI / 2, 0, 0);
      add(head, cyl2(0.022, 0.022, 0.007, 14), H.lensGlass, sx * 0.037, 0.04, 0.107, 1, 1, 1, Math.PI / 2, 0, 0);
      add(head, box(0.004, 0.004, 0.1), std(0x14181c), sx * 0.09, 0.045, 0.045);
    }
    add(head, box(0.024, 0.004, 0.006), std(0x14181c), 0, 0.045, 0.108);
  } else if (glasses === 2) {
    for (const sx of [-1, 1]) {
      add(head, box(0.056, 0.036, 0.008), std(0x090a0c, { roughness: 0.15, metalness: 0.5 }), sx * 0.038, 0.04, 0.106);
      add(head, box(0.005, 0.01, 0.1), std(0x090a0c), sx * 0.091, 0.05, 0.05);
    }
    add(head, box(0.024, 0.008, 0.008), std(0x090a0c), 0, 0.05, 0.108);
  } else if (glasses === 3) {   // koruyucu gözlük: bantlı, renkli camlı
    add(head, cyl2(0.106, 0.106, 0.045, 18), std(0x1b1e22, { roughness: 0.85 }), 0, 0.045, -0.002, 0.88, 1, 1.03);
    for (const sx of [-1, 1]) {
      add(head, cyl2(0.036, 0.036, 0.03, 12), std(0x23272b, { roughness: 0.5 }), sx * 0.042, 0.045, 0.098, 1, 1, 1, Math.PI / 2, 0, 0);
      add(head, cyl2(0.029, 0.029, 0.03, 12), visor, sx * 0.042, 0.045, 0.108, 1, 1, 1, Math.PI / 2, 0, 0);
    }
    add(head, box(0.05, 0.03, 0.04), std(0x23272b), 0, 0.04, 0.1);
  }

  // ---- başlık / kask
  if (head_ === 0) {            // baret: kubbe, siperlik, sırt, el feneri
    const shell = std(mixHex(suitC, 0xf0c020, 0.55), { roughness: 0.45 });
    add(head, dome(0.125, 1.75, 18), shell, 0, 0.058, -0.008, 0.94, 1.0, 1.1, -0.1, 0, 0);
    add(head, cyl2(0.128, 0.128, 0.018, 18), shell, 0, 0.074, 0, 0.96, 1, 1.1);
    add(head, box(0.2, 0.012, 0.075), shell, 0, 0.072, 0.115, 1, 1, 1, 0.08, 0, 0);
    add(head, box(0.024, 0.02, 0.19), std(dimHex(mixHex(suitC, 0xf0c020, 0.55), 0.85), { roughness: 0.45 }), 0, 0.178, -0.005);
    add(head, box(0.07, 0.05, 0.05), dark, 0, 0.115, 0.115);
    add(head, box(0.045, 0.03, 0.03), glow(0xfff2c4, o.dead ? 0.05 : 1.8), 0, 0.115, 0.14);
  } else if (head_ === 1) {     // kep
    const capM = std(dimHex(suitC, 0.9), { roughness: 0.85 });
    add(head, dome(0.118, 1.7, 16), capM, 0, 0.058, -0.006, 0.92, 1.0, 1.08, -0.15, 0, 0);
    add(head, box(0.17, 0.01, 0.1), capM, 0, 0.072, 0.115, 1, 1, 1, 0.1, 0, 0);
    add(head, sph(0.012, 6, 4), strap, 0, 0.18, -0.01);
    add(head, box(0.05, 0.03, 0.006), patch, 0, 0.1, 0.108, 1, 1, 1, -0.3, 0, 0);
  } else if (head_ === 2) {     // bere
    const bm = std(dimHex(suitC, 0.85), { roughness: 1 });
    add(head, dome(0.117, 1.95, 16), bm, 0, 0.044, -0.01, 0.93, 1.06, 1.08, -0.18, 0, 0);
    add(head, cyl2(0.112, 0.112, 0.045, 16), std(dimHex(suitC, 0.7), { roughness: 1 }), 0, 0.078, -0.006, 0.92, 1, 1.08, -0.18, 0, 0);
    add(head, sph(0.028, 8, 6), bm, 0, 0.16, -0.05);
  } else if (head_ === 3) {     // kulaklık + mikrofon
    for (const sx of [-1, 1]) {
      add(head, cyl2(0.04, 0.04, 0.03, 12), std(0x1b1e22, { roughness: 0.6 }), sx * 0.1, 0.0, 0.0, 1, 1, 1, 0, 0, Math.PI / 2);
      add(head, cyl2(0.034, 0.034, 0.012, 12), visor, sx * 0.118, 0.0, 0.0, 1, 1, 1, 0, 0, Math.PI / 2);
    }
    add(head, dome(0.112, 1.35, 16), std(0x1b1e22, { roughness: 0.6 }), 0, 0.045, 0, 0.78, 1.0, 0.18, 0, 0, 0);
    add(head, cyl(0.004, 0.1, 4), std(0x1b1e22), 0.1, -0.04, 0.06, 1, 1, 1, 1.3, 0, 0.3);
    add(head, sph(0.011, 6, 4), dark, 0.075, -0.06, 0.115);
  } else if (head_ === 4) {     // kapüşon
    const hd = std(dimHex(suitC, 0.92), { roughness: 0.98 });
    add(head, dome(0.128, 1.98, 18), hd, 0, 0.04, -0.03, 0.96, 1.04, 1.12, -0.5, 0, 0);
    add(head, sph(0.1, 10, 8), hd, 0, -0.01, -0.1, 1.1, 1.05, 0.7);
  } else if (head_ === 6) {     // taktik kask
    const hm = std(0x353b35, { roughness: 0.65 });
    add(head, dome(0.122, 1.85, 18), hm, 0, 0.05, -0.012, 0.94, 1.0, 1.1, -0.12, 0, 0);
    add(head, box(0.04, 0.035, 0.05), dark, 0, 0.14, 0.095);
    add(head, box(0.008, 0.05, 0.18), strap, -0.095, 0.05, 0.0);
    add(head, box(0.008, 0.05, 0.18), strap, 0.095, 0.05, 0.0);
    add(head, box(0.03, 0.02, 0.06), metal, 0, 0.17, 0.02);
    add(head, sph(0.02, 8, 6), glow(0x6aff7a, 1.4), 0.0, 0.168, 0.07);
  } else if (head_ === 7) {     // cam fanus
    add(head, sph(0.19, 18, 12), H.lensGlass, 0, 0.0, 0.005);
    add(head, cyl2(0.15, 0.17, 0.07, 16), top, 0, -0.16, 0, 1, 1, 0.95);
    add(head, cyl2(0.152, 0.152, 0.012, 16), visor, 0, -0.13, 0, 1, 1, 0.95);
  }
  if (o.dead) {   // yüze bulaşmış kan
    const bl = std(0x3a0606, { roughness: 0.3 });
    add(head, box(0.035, 0.1, 0.01), bl, 0.045, -0.01, 0.099, 1, 1, 1, 0, 0, 0.1);
  }

  // =============== sırt çantası (gövdeye bağlı)
  const pack = pick("pack", 6);
  const pz = -0.19;
  if (pack === 0) {
    add(chest, box(0.3, 0.38, 0.12), topD, 0, 0.3, pz);
    add(chest, box(0.22, 0.1, 0.04), dark, 0, 0.18, pz - 0.07);
    add(chest, box(0.1, 0.22, 0.03), strap, 0, 0.3, pz - 0.075);
  } else if (pack === 1) {
    for (const x of [-0.09, 0.09]) {
      add(chest, cyl2(0.07, 0.07, 0.55, 12), metal, x, 0.3, pz - 0.01);
      add(chest, sph(0.07, 8, 6), dark, x, 0.58, pz - 0.01);
      add(chest, cyl(0.02, 0.06, 6), strap, x, 0.65, pz - 0.01);
      add(chest, cyl2(0.075, 0.075, 0.03, 12), strap, x, 0.2, pz - 0.01);
    }
    add(chest, cyl(0.012, 0.3, 5), H.rubber, 0, 0.62, pz + 0.04, 1, 1, 1, 0.9, 0, 0);
  } else if (pack === 2) {
    add(chest, box(0.32, 0.4, 0.14), dark, 0, 0.3, pz);
    add(chest, box(0.33, 0.05, 0.15), topD, 0, 0.5, pz);
    add(chest, cyl(0.01, 0.75, 6), metal, 0.12, 0.85, pz - 0.03);
    add(chest, sph(0.026, 8, 6), glow(0xff3b2f, 1.6), 0.12, 1.22, pz - 0.03);
  } else if (pack === 3) {
    add(chest, box(0.34, 0.44, 0.15), dark, 0, 0.28, pz);
    for (let i = 0; i < 3; i++) add(chest, box(0.26, 0.032, 0.02), glow(0x59e07a, 1.2), 0, 0.15 + i * 0.12, pz - 0.085);
  } else if (pack === 5) {   // omuz çantası ve alet torbası
    add(chest, box(0.26, 0.2, 0.09), std(0x4a4f3a, { roughness: 0.9 }), 0.18, -0.12, 0.0);
    add(chest, box(0.05, 0.52, 0.012), strap, 0.0, 0.3, 0.115, 1, 1, 1, 0, 0, -0.6);
    add(chest, box(0.05, 0.52, 0.012), strap, 0.0, 0.3, -0.115, 1, 1, 1, 0, 0, -0.6);
  }

  // taşınan sigorta
  const fuse = mesh(cyl(0.07, 0.28, 8), glow(0xc8ff3a, 1.6));
  fuse.position.set(0.0, 2.1, 0);
  fuse.visible = false;
  g.add(fuse);
  u.fuse = fuse;
  u.muzzle = new THREE.Object3D();
  u.muzzle.position.set(0.3, 1.5, 0.5);
  g.add(u.muzzle);
  // kişiye özgü animasyon fazı ve göz kırpma zamanı
  let seed = 7;
  for (const k of Object.keys(P).sort()) seed = (seed * 31 + (P[k] | 0) + 3) % 9973;
  u.seed = seed;
  u.ph = (seed % 100) * 0.37;
  u.hand = false;
  g.userData = u;
  return g;
}
const HALF = Math.PI / 2;

export function createAvatar(profile) {
  const g = buildHuman(profile || {});
  return g;
}

const sm = (cur, tgt, k) => cur + (tgt - cur) * k;

// speed: m/s, t: saniye, pitch: bakış açısı (yukarı +), down: yerde
export function animateAvatar(g, speed, t, pitch, down, y = 0) {
  const u = g.userData;
  const tt = t + u.ph;
  const k = Math.min(speed / 3.4, 1.35);          // 0 dururken, 1 yürürken, ~1.35 koşarken
  const run = Math.max(0, Math.min(1, (speed - 4.4) / 2));
  const ph = tt * (8.2 + run * 2.8);
  const s1 = Math.sin(ph), c1 = Math.cos(ph);
  const idle = 1 - Math.min(1, k * 2);
  const br = Math.sin(tt * 1.7);                  // nefes

  if (down) {
    g.rotation.x = -Math.PI / 2;
    g.position.y = 0.16;
    u.hips.rotation.set(0, 0, 0); u.chest.rotation.set(0.1, 0, 0);
    u.legL.rotation.set(0.1, 0, -0.12); u.legR.rotation.set(-0.12, 0, 0.14);
    u.kneeL.rotation.x = 0.15; u.kneeR.rotation.x = 0.5;
    u.footL.rotation.x = 0.2; u.footR.rotation.x = 0.1;
    u.armL.rotation.set(0.3, 0, 0.35); u.armR.rotation.set(0.2, 0, -0.3);
    u.elbowL.rotation.x = -0.3; u.elbowR.rotation.x = -0.2;
    u.head.rotation.set(0.15, 0.4, 0.1);
    for (const l of u.lids) l.scale.y = 1;
    if (u.gun) u.gun.rotation.set(0, 0, 0);
    return;
  }
  g.rotation.x = 0;

  // ---- gövde: yürürken kalça ve omuzlar zıt yönde döner, öne eğilme hızla artar
  const bob = Math.abs(c1) * 0.028 * k - 0.012 * k;
  g.position.y = y + bob;
  u.hips.position.x = Math.sin(tt * 0.6) * 0.008 * idle + s1 * 0.012 * k;
  u.hips.rotation.y = -s1 * 0.13 * k;
  u.hips.rotation.z = s1 * 0.04 * k + Math.sin(tt * 0.6) * 0.012 * idle;
  u.chest.rotation.y = s1 * 0.11 * k + Math.sin(tt * 0.35) * 0.04 * idle;
  u.chest.rotation.x = 0.02 + 0.07 * k + 0.1 * run + br * 0.012;
  u.chest.rotation.z = -s1 * 0.025 * k;
  u.chest.scale.set(1 + br * 0.008, 1 + br * 0.012, 1 + br * 0.012);

  // ---- bacaklar: topuk vuruşu, diz bükülmesi, parmak ucu itişi
  const stride = 0.62 + run * 0.35;
  const sw = s1 * k * stride;
  const bendL = Math.max(0, -c1) * k * (0.9 + run * 0.5), bendR = Math.max(0, c1) * k * (0.9 + run * 0.5);
  u.legL.rotation.set(sw - 0.04 * idle, 0, 0.02 + (Math.sin(tt * 0.6) > 0 ? 0.02 : 0) * idle);
  u.legR.rotation.set(-sw - 0.04 * idle, 0, -0.02);
  u.kneeL.rotation.x = 0.06 + bendL + idle * 0.05;
  u.kneeR.rotation.x = 0.06 + bendR + idle * 0.05 + Math.sin(tt * 0.6) * 0.04 * idle;
  u.footL.rotation.x = -(u.legL.rotation.x + u.kneeL.rotation.x) * 0.55 + Math.max(0, -c1) * 0.4 * k;
  u.footR.rotation.x = -(u.legR.rotation.x + u.kneeR.rotation.x) * 0.55 + Math.max(0, c1) * 0.4 * k;

  // ---- kollar: silahı iki elle, göğüs hizasında, dirsekler bükülü ve doğal tutuş
  const aim = -pitch;
  const gunBob = Math.sin(ph * 2) * 0.018 * k;
  const lift = run * 0.12;
  u.armR.rotation.set(-0.95 + aim * 0.85 + gunBob - lift, 0.06, -0.06);
  u.elbowR.rotation.x = -0.75 + aim * 0.15;
  u.armL.rotation.set(-0.95 + aim * 0.85 + gunBob - lift, 0.0, 0.42 + k * 0.03);
  u.elbowL.rotation.x = -0.55 + aim * 0.1;
  u.armR.rotation.x += br * 0.01;
  u.armL.rotation.x += br * 0.01;
  if (u.gun) {
    const C = u.armR.rotation.x + u.elbowR.rotation.x;
    u.gun.rotation.set(-Math.PI + 0.17 - pitch - C, 0, Math.PI);
  }

  // ---- kafa: dengelenir, bakışı hafifçe gezdirir, göz kırpar
  u.head.rotation.x = -pitch * 0.7 - u.chest.rotation.x * 0.6;
  u.head.rotation.y = -u.chest.rotation.y * 0.8 + Math.sin(tt * 0.45) * 0.18 * idle + Math.sin(tt * 0.9) * 0.03;
  u.head.rotation.z = Math.sin(tt * 0.31) * 0.03 * idle - u.chest.rotation.z;
  const bl = Math.sin(tt * 0.9 + u.seed) > 0.985 || (tt * 0.37 + u.seed) % 4.2 < 0.12;
  for (const l of u.lids) l.scale.y = sm(l.scale.y, bl ? 1 : 0.01, 0.6);

  if (y > 0.05) {   // havada
    u.legL.rotation.x = -0.45; u.legR.rotation.x = 0.35;
    u.kneeL.rotation.x = 0.8; u.kneeR.rotation.x = 0.45;
    u.footL.rotation.x = 0.2; u.footR.rotation.x = 0.1;
  }
}

export function makeNameTag(text, color = "#ffffff") {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext("2d");
  ctx.font = "bold 34px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 6;
  ctx.strokeStyle = "rgba(0,0,0,0.85)";
  ctx.strokeText(text, 128, 34);
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false });
  const s = new THREE.Sprite(mat);
  s.scale.set(1.5, 0.375, 1);
  s.position.y = 2.3;
  return s;
}

// ---------------------------------------------------------------- robotlar
// kind 0 gezgin (porselen maskeli), 1 koşucu (iskelet, ters dizli), 2 ağır (testereli), 3 PROTOTİP (uzun, kollar yere kadar, ağzı yarık)
const CFG = [
  { body: 0x3e464d, accent: 0xff2a1f, torso: [0.6, 0.72, 0.36], head: [0.36, 0.34, 0.34], arm: [0.12, 1.0, 0.12], leg: [0.18, 0.95, 0.18], s: 1.0 },
  { body: 0x24282c, accent: 0xff8a1f, torso: [0.4, 0.62, 0.24], head: [0.26, 0.4, 0.3], arm: [0.085, 1.15, 0.085], leg: [0.11, 1.2, 0.11], s: 1.05 },
  { body: 0xa98a18, accent: 0xff2a1f, torso: [0.95, 0.95, 0.6], head: [0.42, 0.3, 0.42], arm: [0.26, 0.85, 0.26], leg: [0.32, 0.9, 0.32], s: 1.55 },
  { body: 0x1a1c21, accent: 0xff1010, torso: [0.5, 0.95, 0.28], head: [0.3, 0.46, 0.3], arm: [0.085, 1.75, 0.085], leg: [0.11, 1.6, 0.11], s: 1.2 },
];

let haloTex = null;
function getHaloTex() {
  if (haloTex) return haloTex;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d");
  const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.25, "rgba(255,255,255,0.55)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = gr;
  x.fillRect(0, 0, 64, 64);
  haloTex = new THREE.CanvasTexture(c);
  return haloTex;
}

let rm = null;
function RM() {
  if (rm) return rm;
  rm = {
    dark: std(0x07080a, { roughness: 0.9, metalness: 0.3 }),
    bone: std(0x9a9c92, { roughness: 0.55, metalness: 0.5 }),
    blood: std(0x3a0505, { roughness: 0.3, metalness: 0.1 }),
    oil: std(0x0c0a08, { roughness: 0.2, metalness: 0.4 }),
    tooth: std(0xe6e0cc, { roughness: 0.5 }),
    steel: std(0x6a727a, { roughness: 0.35, metalness: 0.85 }),
    rubber: std(0x111214, { roughness: 0.95 }),
    cloth: std(0x2b241d, { roughness: 1 }),
    cloth2: std(0x4a3c2c, { roughness: 1 }),
    porcelain: std(0xd8d2c0, { roughness: 0.4 }),
    eyeWhite: std(0xe8e4d2, { roughness: 0.3 }),
    rust: std(0x5b3a1a, { roughness: 0.9, metalness: 0.5 }),
  };
  return rm;
}

export function createRobot(kind) {
  const c = CFG[kind] || CFG[0];
  const R = RM();
  const g = new THREE.Group();
  g.rotation.order = "YXZ";
  const bodyMat = std(kind === 2 ? 0x6b5a14 : c.body, { roughness: 0.72, metalness: 0.55 });
  const plateMat = std(kind === 2 ? 0xa98a18 : kind === 0 ? 0x59636b : 0x2c3036, { roughness: 0.6, metalness: 0.65 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: c.accent, emissive: c.accent, emissiveIntensity: 1, roughness: 0.3 });
  const accentMat = glow(c.accent, 0.8);
  const haloMat = new THREE.SpriteMaterial({ map: getHaloTex(), color: c.accent, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8, fog: false });
  const u = { mats: [bodyMat, plateMat], eyeMat, accentMat, haloMat, kind, lie: 0, lieTarget: 0, scale: c.s, wires: [], rags: [], det: [], lod: false };
  const mkDet = (parent) => { const gr = new THREE.Group(); u.det.push(gr); parent.add(gr); return gr; };
  const digi = kind === 1 || kind === 3;   // ters dizli bacaklar

  const [tw, th, td] = c.torso;
  const L = c.leg[1];
  const lw = c.leg[0];

  // ---------------- bacaklar: uyluk, diz, baldır, ayak ve pençeler
  const mkLeg = (x) => {
    const hip = pivot(x, L, 0);
    const seg = digi ? L / 1.73 : L / 2;
    const thigh = pivot(0, 0, 0);
    thigh.rotation.x = digi ? -0.55 : 0;
    const tm = mesh(cyl2(lw * 0.62, lw * 0.46, seg, 8), bodyMat);
    tm.position.y = -seg / 2;
    const hipJ = mesh(sph(lw * 0.7, 8, 6), R.steel);
    const kneeJ = mesh(sph(lw * 0.55, 8, 6), R.steel);
    kneeJ.position.y = -seg;
    thigh.add(hipJ, tm, kneeJ);
    // uylukta açık hidrolik piston
    const pis = mesh(cyl(lw * 0.14, seg * 0.8, 6), R.steel);
    pis.position.set(0, -seg * 0.5, lw * 0.55);
    thigh.add(pis);
    const knee = pivot(0, -seg, 0);
    knee.rotation.x = digi ? 1.05 : 0.06;
    const sm = mesh(cyl2(lw * 0.44, lw * 0.3, seg, 8), bodyMat);
    sm.position.y = -seg / 2;
    const cable = mesh(cyl(lw * 0.07, seg * 0.95, 4), R.dark);
    cable.position.set(lw * 0.3, -seg * 0.5, -lw * 0.35);
    cable.rotation.z = 0.08;
    knee.add(sm, cable);
    const ankle = pivot(0, -seg, 0);
    ankle.rotation.x = digi ? -0.5 : 0;
    const foot = mesh(box(lw * 1.3, 0.1, lw * 2.1), R.dark);
    foot.position.set(0, 0.03, lw * 0.5);
    ankle.add(foot);
    const nToe = kind === 2 ? 2 : 3;
    for (let i = 0; i < nToe; i++) {
      const toe = mesh(cone(lw * 0.1, 0.24, 5), R.bone);
      toe.rotation.x = HALF;
      toe.position.set((i - (nToe - 1) / 2) * lw * 0.5, 0.03, lw * 1.5 + 0.08);
      ankle.add(toe);
    }
    knee.add(ankle);
    thigh.add(knee);
    hip.add(thigh);
    return [hip, knee];
  };
  [u.legL, u.kneeL] = mkLeg(-tw * 0.28);
  [u.legR, u.kneeR] = mkLeg(tw * 0.28);
  u.kneeBase = digi ? 1.05 : 0.06;
  g.add(u.legL, u.legR);

  // ---------------- gövde
  const torso = new THREE.Group();
  torso.position.y = L;
  const pelvis = mesh(box(tw * 0.9, th * 0.22, td * 0.9), R.dark);
  pelvis.position.y = th * 0.06;
  const tm = mesh(box(tw, th * 0.84, td), bodyMat);
  tm.position.y = th * 0.55;
  torso.add(pelvis, tm);
  // göğüs: yırtık yüzey, kaburgalar, çekirdek
  const cavity = mesh(box(tw * 0.62, th * 0.5, 0.06), R.dark);
  cavity.position.set(tw * 0.08, th * 0.58, td / 2 + 0.005);
  const core = mesh(box(tw * 0.2, th * 0.18, 0.05), accentMat);
  core.position.set(tw * 0.08, th * 0.6, td / 2 + 0.02);
  torso.add(cavity, core);
  const tdet = mkDet(torso);
  for (let i = 0; i < 5; i++) {
    const rib = mesh(cyl(0.016, tw * 0.62, 5), R.bone);
    rib.rotation.z = HALF + (i % 2 ? 0.1 : -0.1);
    rib.position.set(tw * 0.08, th * (0.36 + i * 0.1), td / 2 + 0.07);
    tdet.add(rib);
  }
  // sarkan hasarlı plaka ve kan
  const plate = mesh(box(tw * 0.5, th * 0.4, 0.04), plateMat);
  plate.position.set(-tw * 0.2, th * 0.72, td / 2 + 0.03);
  plate.rotation.set(0.1, 0, 0.2);
  torso.add(plate);
  for (let i = 0; i < 3; i++) {
    const st = mesh(box(0.1 + i * 0.05, 0.3 + i * 0.12, 0.014), R.blood);
    st.position.set(-tw * 0.3 + i * tw * 0.28, th * (0.25 + (i % 2) * 0.2), td / 2 + 0.01);
    torso.add(st);
  }
  // sırt: omurga (vertebra), borular, yağ sızıntısı
  for (let i = 0; i < 7; i++) {
    const v = mesh(sph(0.04 + (i % 2) * 0.01, 6, 5), R.bone);
    v.position.set(0, th * (0.12 + i * 0.12), -td / 2 - 0.06);
    tdet.add(v);
    if (i % 2 === 0) {
      const sp = mesh(cone(0.022, 0.16, 5), R.bone);
      sp.rotation.x = -HALF;
      sp.position.set(0, th * (0.12 + i * 0.12), -td / 2 - 0.15);
      tdet.add(sp);
    }
  }
  for (const sx of [-1, 1]) {
    const pipe = mesh(cyl(0.03, th * 0.75, 6), R.steel);
    pipe.position.set(sx * tw * 0.22, th * 0.55, -td / 2 - 0.05);
    tdet.add(pipe);
  }
  // sarkan kablolar (sallanır)
  for (let i = 0; i < 5; i++) {
    const w = pivot(-tw * 0.38 + i * tw * 0.19, th * 0.1, td / 2 - 0.02);
    const wm = mesh(cyl(0.012, 0.5 + (i % 3) * 0.2, 4), i % 2 ? R.dark : R.oil);
    wm.position.y = -(0.25 + (i % 3) * 0.1);
    w.add(wm);
    w.rotation.z = (i - 2) * 0.1;
    torso.add(w);
    u.wires.push(w);
  }
  g.add(torso);
  u.torso = torso;

  // ---------------- kafa
  const hw = c.head[0], hh = c.head[1], hd = c.head[2];
  const neck = mesh(cyl(0.04, 0.22, 6), R.oil);
  neck.position.y = th + 0.03;
  torso.add(neck);
  const head = pivot(0, th + hh / 2 + 0.1, 0);
  const skull = mesh(sph(0.5, 12, 10), kind === 0 || kind === 3 ? R.porcelain : bodyMat);
  skull.scale.set(hw, hh * (kind === 1 ? 1.45 : 0.95), hd);
  skull.position.y = hh * 0.1;
  head.add(skull);

  // çene: aşağı açılır, dişli
  const jaw = pivot(0, -hh * 0.18, hd * 0.12);
  const jawW = kind === 1 ? hw * 0.5 : hw * 0.84;
  const jawM = mesh(box(jawW, hh * 0.2, hd * 0.66), R.dark);
  jawM.position.set(0, -hh * 0.08, hd * 0.14);
  jaw.add(jawM);
  const hdet = mkDet(head);
  const jdet = mkDet(jaw);
  const nTeeth = kind === 3 ? 12 : kind === 2 ? 5 : kind === 1 ? 5 : 9;
  const tl = kind === 3 ? 0.11 : kind === 1 ? 0.12 : 0.07;
  for (let i = 0; i < nTeeth; i++) {
    const tx = -jawW * 0.46 + (i + 0.5) * (jawW * 0.92 / nTeeth);
    const lo = mesh(cone(0.014, tl, 4), R.tooth);
    lo.position.set(tx, hh * 0.04 + tl / 2 - 0.04, hd * 0.44);
    jdet.add(lo);
    const up = mesh(cone(0.014, tl, 4), R.tooth);
    up.rotation.x = Math.PI;
    up.position.set(tx, -hh * 0.1 - tl / 2 + 0.06, hd * 0.47 + (kind === 3 ? 0.04 : 0));
    hdet.add(up);
  }
  head.add(jaw);
  u.jaw = jaw;
  // ağız içi kara boşluk
  const mouth = mesh(box(jawW * 0.95, hh * 0.1, 0.04), R.dark);
  mouth.position.set(0, -hh * 0.1, hd * 0.5);
  head.add(mouth);

  // gözler
  const eyeSets = {
    0: [[-0.22, 0.2, 0.15, 1], [0.22, 0.2, 0.15, 1.8]],
    1: [[-0.2, 0.34, 0.09, 1], [0.2, 0.34, 0.09, 1], [0, 0.55, 0.06, 1]],
    2: [[0, 0.22, 0.28, 1]],
    3: [[-0.22, 0.26, 0.17, 1], [0.22, 0.26, 0.17, 1]],
  }[kind];
  u.eyes = [];
  for (const [ex, ey, er, es] of eyeSets) {
    const x = ex * hw * 2.0, y = hh * ey, z = hd * 0.44;
    const sock = mesh(sph(er * hw * 1.7 * es, 8, 6), R.dark);
    sock.position.set(x, y, z);
    sock.scale.set(1, 1.1, 0.45);
    head.add(sock);
    if (kind === 3) {
      const white = mesh(sph(er * hw * 1.5, 8, 6), R.eyeWhite);
      white.position.set(x, y, z + 0.02);
      white.scale.set(1, 1, 0.55);
      head.add(white);
    }
    const eye = mesh(sph(er * hw * (kind === 3 ? 0.8 : 1.0) * es, 8, 6), eyeMat);
    eye.position.set(x, y, z + 0.05);
    eye.scale.set(kind === 1 ? 1.5 : 1, kind === 1 ? 0.55 : 1, 0.5);
    if (kind === 0 && ex > 0) eye.scale.set(1.2, 1.2, 0.6);
    head.add(eye);
    const halo = new THREE.Sprite(haloMat);
    halo.scale.set(0.5 * es, 0.5 * es, 1);
    halo.position.set(x, y, z + 0.1);
    head.add(halo);
    u.eyes.push(eye);
  }
  // yüz çatlağı ve boyun kablosu
  const crack = mesh(box(0.018, hh * 0.6, 0.03), R.dark);
  crack.position.set(hw * 0.12, hh * 0.18, hd / 2 + 0.01);
  crack.rotation.z = 0.5;
  head.add(crack);
  if (kind === 0) {
    // saç gibi sarkan teller
    for (let i = 0; i < 9; i++) {
      const w = pivot((i - 4) * hw * 0.09, hh * 0.45, -hd * 0.25);
      const wm = mesh(cyl(0.006, 0.3 + (i % 3) * 0.12, 3), R.dark);
      wm.position.y = -0.15 - (i % 3) * 0.06;
      w.add(wm);
      w.rotation.x = 0.35;
      head.add(w);
      u.wires.push(w);
    }
    // sol yanak dikişi
    for (let i = 0; i < 4; i++) {
      const stt = mesh(box(0.016, 0.06, 0.012), R.dark);
      stt.position.set(-hw * 0.3, -hh * 0.02 - i * 0.04, hd / 2 + 0.012);
      stt.rotation.z = i % 2 ? 0.8 : -0.8;
      head.add(stt);
    }
  }
  if (kind === 1) {
    // uzun yüz: dikenli taç ve dilsiz ağız
    for (let i = 0; i < 5; i++) {
      const sp = mesh(cone(0.02, 0.22 + (i % 2) * 0.1, 5), R.bone);
      sp.position.set(0, hh * (0.4 + i * 0.12), -hd * (0.1 + i * 0.12));
      sp.rotation.x = -0.9;
      head.add(sp);
    }
    const tongue = mesh(cyl(0.012, 0.35, 4), R.blood);
    tongue.position.set(0, -hh * 0.2, hd * 0.45);
    tongue.rotation.x = HALF;
    jaw.add(tongue);
  }
  if (kind === 2) {
    // ağır: gözlük şeridi gibi vizör, boynuz ve ızgara ağız
    const vis = mesh(box(hw * 1.15, hh * 0.28, 0.06), R.dark);
    vis.position.set(0, hh * 0.22, hd * 0.46);
    head.add(vis);
    for (const sx of [-1, 1]) {
      const horn = mesh(cone(0.04, 0.3, 5), R.bone);
      horn.position.set(sx * hw * 0.5, hh * 0.65, 0);
      horn.rotation.z = -sx * 0.5;
      head.add(horn);
    }
    const helm = mesh(box(hw * 1.1, 0.06, hd * 1.1), plateMat);
    helm.position.set(0, hh * 0.58, 0);
    head.add(helm);
  }
  if (kind === 3) {
    // dikişli kocaman gülümseme ve tepede yarık
    for (let i = -5; i <= 5; i++) {
      const stt = mesh(box(0.01, 0.08, 0.012), R.dark);
      stt.position.set(i * hw * 0.085, -hh * 0.1 + Math.abs(i) * 0.004, hd * 0.5 + 0.01);
      head.add(stt);
    }
    const seam = mesh(box(hw * 0.98, 0.012, hd * 0.98), R.dark);
    seam.position.y = hh * 0.4;
    head.add(seam);
    for (const sx of [-1, 1]) {
      const tear = mesh(box(0.012, hh * 0.45, 0.01), R.blood);
      tear.position.set(sx * hw * 0.38, hh * 0.04, hd * 0.5 + 0.012);
      head.add(tear);
    }
  }
  torso.add(head);
  u.head = head;

  // ---------------- kollar: omuz, üst kol, dirsek, ön kol, el
  const mkArm = (x, long, left) => {
    const len = c.arm[1] * (long ? 1.15 : 1) / 2;
    const aw = c.arm[0];
    const sh = pivot(x, th - 0.08, 0);
    const shJ = mesh(sph(aw * (kind === 2 ? 1.1 : 0.95), 8, 6), R.steel);
    const um = mesh(cyl2(aw * 0.55, aw * 0.42, len, 8), bodyMat);
    um.position.y = -len / 2;
    const el = pivot(0, -len, 0);
    const elJ = mesh(sph(aw * 0.55, 8, 6), R.steel);
    const fm = mesh(cyl2(aw * 0.4, aw * 0.28, len, 8), bodyMat);
    fm.position.y = -len / 2;
    const dr = mesh(box(aw * 0.5, 0.2, 0.02), R.blood);
    dr.position.set(0, -len * 0.5, aw * 0.45);
    sh.add(shJ, um, el);
    el.add(elJ, fm, dr);
    const hand = pivot(0, -len, 0);
    const palm = mesh(box(aw * 0.9, 0.1, aw * 0.5), R.dark);
    hand.add(palm);
    const fdet = mkDet(hand);
    const nf = kind === 3 ? 4 : kind === 2 ? 2 : 3;
    const fl = kind === 3 ? 0.5 : kind === 1 ? 0.42 : kind === 2 ? 0.26 : 0.3;
    for (let i = 0; i < nf; i++) {
      const fx = (i - (nf - 1) / 2) * (aw * 0.9 / Math.max(nf - 1, 1)) * (nf > 1 ? 1 : 0);
      const f1 = pivot(fx, -0.05, 0);
      f1.rotation.x = -0.25;
      const a1 = mesh(cyl2(0.012, 0.01, fl * 0.55, 4), R.bone);
      a1.position.y = -fl * 0.275;
      const f2 = pivot(0, -fl * 0.55, 0);
      f2.rotation.x = -0.45;
      const a2 = mesh(cone(0.011, fl * 0.55, 4), R.bone);
      a2.rotation.x = Math.PI;
      a2.position.y = -fl * 0.275;
      f2.add(a2);
      f1.add(a1, f2);
      fdet.add(f1);
    }
    el.add(hand);
    if (kind === 2) {
      const sp = mesh(box(aw * 1.7, 0.3, aw * 1.7), plateMat);
      sp.position.y = 0.05;
      sh.add(sp);
    }
    return [sh, el, hand];
  };
  [u.armL, u.elbowL, u.handL] = mkArm(-(tw / 2 + c.arm[0] / 2 + 0.02), false, true);
  [u.armR, u.elbowR, u.handR] = mkArm(tw / 2 + c.arm[0] / 2 + 0.02, true, false);   // sağ kol daha uzun: asimetri
  torso.add(u.armL, u.armR);

  // ---------------- türe özel eklemeler
  if (kind === 0) {
    // kemerde asılı eski ekip kimlik kartı ve kancalı zincir
    const tag = mesh(box(0.1, 0.14, 0.01), R.eyeWhite);
    tag.position.set(tw * 0.28, th * 0.18, td / 2 + 0.02);
    torso.add(tag);
    const chain = mesh(cyl(0.012, 0.5, 4), R.steel);
    chain.position.set(-tw * 0.35, th * 0.1, td / 2 + 0.02);
    torso.add(chain);
  }
  if (kind === 1) {
    // kamburlaşmış sırt: omurga uzantıları ve ince karın
    u.hunch = 0.35;
  }
  if (kind === 2) {
    const st = mesh(box(tw + 0.02, 0.1, td + 0.02), R.dark);
    st.position.y = th * 0.25;
    torso.add(st);
    // fırın ızgarası: ışıldayan bölmeler
    for (let i = 0; i < 4; i++) {
      const sl = mesh(box(tw * 0.5, 0.035, 0.03), accentMat);
      sl.position.set(0, th * (0.45 + i * 0.09), td / 2 + 0.03);
      torso.add(sl);
    }
    for (let i = 0; i < 3; i++) {   // omuz çivileri
      const sp = mesh(cone(0.035, 0.3, 5), R.bone);
      sp.position.set(-tw * 0.3 + i * tw * 0.3, th + 0.08, 0);
      torso.add(sp);
    }
    // egzoz boruları
    for (const sx of [-1, 1]) {
      const ex = mesh(cyl(0.05, 0.6, 8), R.rust);
      ex.position.set(sx * tw * 0.3, th + 0.25, -td / 2);
      torso.add(ex);
    }
    // sağ elde testere diski
    const saw = new THREE.Group();
    saw.position.set(0, -0.05, 0.1);
    const disc = mesh(cyl(0.34, 0.03, 18), R.steel);
    disc.rotation.z = HALF;
    saw.add(disc);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const tooth = mesh(cone(0.04, 0.09, 4), R.steel);
      tooth.position.set(0, Math.cos(a) * 0.36, Math.sin(a) * 0.36);
      tooth.rotation.x = a + Math.PI / 2 + 0.6;
      saw.add(tooth);
    }
    const hub = mesh(cyl(0.07, 0.07, 8), accentMat);
    hub.rotation.z = HALF;
    saw.add(hub);
    u.handR.add(saw);
    u.saw = saw;
    u.handR.children.forEach((ch) => { if (ch !== saw) ch.visible = false; });
  }
  if (kind === 3) {
    // yırtık kıyafet parçaları: gövdeden sarkan paçavralar
    for (let i = 0; i < 6; i++) {
      const rg = pivot(-tw * 0.4 + i * tw * 0.16, th * 0.2, td / 2 + 0.02 * (i % 2));
      const rm_ = mesh(box(0.1, 0.5 + (i % 3) * 0.15, 0.012), i % 2 ? R.cloth : R.cloth2);
      rm_.position.y = -0.25 - (i % 3) * 0.07;
      rg.add(rm_);
      torso.add(rg);
      u.rags.push(rg);
    }
    u.hunch = 0.1;
  }
  u.flashT = 0;
  g.userData = u;
  g.scale.setScalar(c.s);
  return g;
}

// state: 0 devriye, 1 araştırma, 2 kovalama, 3 saldırı hazırlığı, 4 sersemlemiş, 5 yatıyor (uyuyan), 6 uyanıyor
export function animateRobot(g, state, speed, t, dt, id, far = false) {
  const u = g.userData;
  if (u.lod !== far) { u.lod = far; for (const d of u.det) d.visible = !far; }
  const lieT = state === 5 ? 1 : state === 6 ? 0.45 : 0;
  u.lie += (lieT - u.lie) * Math.min(1, dt * (state === 6 ? 3.5 : 14));
  if (u.lie > 0.02) {
    g.rotation.x = -1.5 * u.lie;
    g.position.y = 0.26 * u.lie * u.scale;
    const tw = state === 6 ? (Math.random() < 0.3 ? 2.5 : 0.2) : 0.05;
    u.eyeMat.emissiveIntensity = state === 5 ? 0.04 : tw;
    u.haloMat.opacity = state === 5 ? 0 : tw * 0.25;
    u.accentMat.emissiveIntensity = 0.02;
    u.legL.rotation.x = u.legR.rotation.x = 0;
    u.kneeL.rotation.x = u.kneeR.rotation.x = u.kneeBase;
    u.armL.rotation.x = u.armR.rotation.x = state === 6 ? -0.8 + Math.sin(t * 25 + id) * 0.3 : 0;
    u.elbowL.rotation.x = u.elbowR.rotation.x = state === 6 ? -0.5 : -0.1;
    u.head.rotation.y = state === 6 ? Math.sin(t * 18 + id) * 0.5 : 0;
    return;
  }
  g.rotation.x = 0;
  g.position.y = 0;
  const chase = state === 2 || state === 3;
  const k = Math.min(speed / 2.4, 1.6);
  const rate = u.kind === 1 ? 17 : u.kind === 3 ? 14 : 12;
  const ph = t * (chase ? rate : 7) + id;
  const sw = Math.sin(ph) * k * 0.8;
  u.legL.rotation.x = sw;
  u.legR.rotation.x = -sw;
  u.kneeL.rotation.x = u.kneeBase + Math.max(0, -Math.sin(ph)) * k * 0.9;
  u.kneeR.rotation.x = u.kneeBase + Math.max(0, Math.sin(ph)) * k * 0.9;
  if (state === 3) {
    u.armL.rotation.x = -2.5;
    u.armR.rotation.x = -2.5;
    u.elbowL.rotation.x = u.elbowR.rotation.x = -0.15 + Math.sin(t * 40) * 0.08;
  } else if (chase) {
    const reach = u.kind === 3 ? -1.7 : -1.2;
    u.armL.rotation.x = reach + sw * 0.3;
    u.armR.rotation.x = reach - sw * 0.3;
    u.elbowL.rotation.x = u.elbowR.rotation.x = -0.35;
  } else {
    u.armL.rotation.x = -sw * 0.5;
    u.armR.rotation.x = sw * 0.5;
    u.elbowL.rotation.x = u.elbowR.rotation.x = -0.25 - Math.abs(sw) * 0.2;
  }
  if (u.jaw) u.jaw.rotation.x = chase ? 0.55 + Math.abs(Math.sin(t * 22 + id)) * 0.5 : Math.max(0, Math.sin(t * 0.9 + id) * 0.12) + 0.05;
  if (state !== 5 && Math.sin(t * 3.1 + id * 2.3) > 0.97) u.head.rotation.z = (Math.random() - 0.5) * 0.7;   // seğirme
  const hunch = u.hunch || 0;
  u.torso.rotation.x = hunch + (u.kind === 1 && chase ? 0.4 : u.kind === 3 && chase ? 0.3 : (chase ? 0.15 : 0));
  u.torso.rotation.z = chase ? Math.sin(ph * 0.5) * 0.08 : Math.sin(t * 0.6 + id) * 0.03;
  u.head.rotation.y = state === 0 ? Math.sin(t * 0.8 + id) * 0.6 : 0;
  if (u.kind === 3) {
    u.head.rotation.z = chase ? Math.sin(t * 30 + id) * 0.12 : Math.sin(t * 1.3 + id) * 0.2;   // titreyen, yana yatık kafa
  }
  if (u.saw) u.saw.rotation.x = t * (chase ? 38 : 9);
  for (let i = 0; i < u.wires.length; i++) u.wires[i].rotation.z = Math.sin(t * 2.3 + i * 1.7 + id) * 0.18 + (i - 2) * 0.05 + (chase ? Math.sin(t * 9 + i) * 0.12 : 0);
  for (let i = 0; i < u.rags.length; i++) u.rags[i].rotation.x = Math.sin(t * 1.9 + i * 1.3 + id) * 0.1 + (chase ? 0.3 : 0);
  let ei = state === 0 ? 0.8 : state === 1 ? 1.4 : state === 2 ? 2.4 : 3.6;
  if (state === 4) ei = Math.random() < 0.5 ? 0.1 : 3;
  else if (Math.random() < 0.015) ei *= 0.2;   // göz titremesi
  u.eyeMat.emissiveIntensity = ei;
  u.haloMat.opacity = Math.min(1, 0.25 + ei * 0.22);
  u.accentMat.emissiveIntensity = ei * 0.5;
  if (u.flashT > 0) {
    u.flashT -= dt;
    for (const m of u.mats) if (m.emissive) m.emissive.setHex(u.flashT > 0 ? 0xffffff : 0x000000);
  }
}

export function robotHit(g) {
  g.userData.flashT = 0.1;
}

// Ölüm animasyonu, s: ölümden beri geçen saniye.
// 0-0.3 elektrik şoku (kollar açılır, kafa geriye, çene açık, gözler beyaz parlar) -> 0.3-1.0 sendeleme ve diz çökme
// -> 1.0-1.5 devrilme (yere çarpıp hafif sekme) -> 1.5-3.4 yerde seğirme, gözler tek tek söner -> 3.4-4.4 yere gömülme
export const ROBOT_DEATH_LIFE = 4.4;
export const ROBOT_DEATH_IMPACT = 1.45;
const clampK = (v) => Math.max(0, Math.min(1, v));
export function robotDeathPose(g, s, id = 0) {
  const u = g.userData;
  const sc = u.scale || 1;
  if (!u.death) {
    u.death = { x: g.position.x, z: g.position.z, side: (id | 0) % 2 ? 1 : -1, seed: Math.random() * 100 };
    u.flashT = 0;
    for (const m of u.mats) if (m.emissive) m.emissive.setHex(0x000000);
    if (u.lod) { u.lod = false; for (const d of u.det) d.visible = true; }
  }
  const d = u.death, side = d.side;
  const shock = clampK(s / 0.3);
  const buckle = clampK((s - 0.3) / 0.7);
  const topple = clampK((s - 1.0) / 0.45);
  const fall = topple * topple;
  const floorT = clampK((s - 1.45) / 1.95);          // 1 -> 0: yerdeki seğirme gücü
  const amp = Math.max(0, 1 - floorT);
  const tw = (f, k) => Math.sin(s * f + d.seed + k * 1.7);

  // gövde: şokta sarsılır, çökerken öne/arkaya eğilir, sonra devrilir
  let rx = 0, jx = 0, jz = 0;
  if (s < 0.3) { jx = (Math.random() - 0.5) * 0.09; jz = (Math.random() - 0.5) * 0.09; }
  else if (s < 1.0) { jx = (Math.random() - 0.5) * 0.02 * (1 - buckle); jz = (Math.random() - 0.5) * 0.02 * (1 - buckle); }
  rx = side * 0.5 * buckle * (1 - topple);
  rx += -side * 1.5 * fall;                           // yere uzanır (yüzüstü ya da sırtüstü)
  if (s > 1.45) rx += -side * 0.07 * Math.exp(-(s - 1.45) * 7) * Math.cos((s - 1.45) * 22);   // sekme
  g.rotation.x = rx;
  const bend = Math.sin(buckle * Math.PI * 0.5);
  g.position.set(d.x + jx, 0.26 * sc * fall - 0.22 * sc * bend * (1 - topple), d.z + jz);
  if (s > 3.4) g.position.y -= ((s - 3.4) / 1.0) * 0.5 * sc;   // yere gömülür

  // bacaklar: dizler bükülür
  const kb = u.kneeBase || 0;
  u.legL.rotation.x = -0.5 * bend * (1 - topple) + tw(31, 0) * 0.5 * amp * topple;
  u.legR.rotation.x = -0.35 * bend * (1 - topple) + tw(27, 1) * 0.5 * amp * topple;
  u.kneeL.rotation.x = kb + 1.1 * bend + tw(29, 2) * 0.4 * amp * topple;
  u.kneeR.rotation.x = kb + 0.9 * bend + tw(25, 3) * 0.4 * amp * topple;

  // kollar: şokta yanlara fırlar, sonra düşerken sallanır, yerde seğirir
  const spread = (1 - shock * 0.0) * (s < 1.0 ? 1 - buckle * 0.6 : 0.4) * (s < 0.3 ? shock : 1);
  u.armL.rotation.z = -0.9 * spread - tw(33, 4) * 0.35 * amp * topple;
  u.armR.rotation.z = 0.9 * spread + tw(35, 5) * 0.35 * amp * topple;
  const swing = s < 0.3 ? -1.1 * shock : -1.1 + 1.3 * topple;
  u.armL.rotation.x = swing + (s < 0.3 ? Math.sin(s * 70) * 0.3 : 0) + tw(23, 6) * 0.6 * amp * topple;
  u.armR.rotation.x = swing + (s < 0.3 ? Math.sin(s * 64 + 1) * 0.3 : 0) + tw(21, 7) * 0.6 * amp * topple;
  u.elbowL.rotation.x = -0.4 - 0.5 * (s < 0.3 ? shock : 1) * 0.6 + tw(37, 8) * 0.4 * amp * topple;
  u.elbowR.rotation.x = -0.4 - 0.5 * (s < 0.3 ? shock : 1) * 0.6 + tw(39, 9) * 0.4 * amp * topple;

  // kafa ve çene
  const shockHead = s < 0.3 ? -0.7 * shock : -0.7 + 0.8 * clampK((s - 0.3) / 0.7);
  u.head.rotation.x = shockHead + tw(26, 10) * 0.25 * amp * topple;
  u.head.rotation.y = tw(9, 11) * 0.6 * clampK(buckle) * (1 - topple * 0.5);
  u.head.rotation.z = tw(17, 12) * 0.3 * amp;
  if (u.jaw) u.jaw.rotation.x = (s < 0.3 ? 0.4 + shock * 0.7 : 1.1 - 0.9 * clampK((s - 0.3) / 1.2)) + Math.abs(tw(40, 13)) * 0.2 * amp;
  u.torso.rotation.x = (u.hunch || 0) * (1 - topple);
  u.torso.rotation.z = tw(14, 14) * 0.15 * amp * (s > 0.3 ? 1 : 0);
  for (let i = 0; i < u.wires.length; i++) u.wires[i].rotation.z = Math.sin(s * 12 + i) * 0.4 * (s < 2 ? 1 : amp);
  for (let i = 0; i < u.rags.length; i++) u.rags[i].rotation.x = 0.5 * Math.min(1, s * 2);
  if (u.saw) u.saw.rotation.x += 0.25 * Math.max(0, 1 - s * 0.8);

  // gözler: önce beyaz-sıcak parlama, sonra kırpışarak teker teker sönme
  let ei;
  if (s < 0.12) ei = 7;
  else if (s < 2.9) ei = Math.random() < 0.55 * (1 - clampK((s - 0.12) / 2.8)) ? 3.2 : 0.06;
  else ei = 0.03;
  u.eyeMat.emissiveIntensity = ei;
  u.haloMat.opacity = ei > 1 ? Math.min(0.7, ei * 0.12) : 0;
  u.accentMat.emissiveIntensity = ei > 1 ? 0.8 : 0.04;
}

// ---------------------------------------------------------------- eşyalar (yerdeki ganimet)
export const ITEM_NAMES = { 1: "flashlight", 2: "battery", 3: "medkit", 4: "fuse", 5: "card_a", 6: "card_b", 7: "wipekey", 8: "ammo" };
export const ITEM_ICON = { 1: "✦", 2: "▰", 3: "✚", 4: "ϟ", 5: "▭", 6: "▭", 7: "⚷", 8: "▤" };
export const ITEM_COLOR = { 1: "#ffe27a", 2: "#7dff7a", 3: "#ffffff", 4: "#c8ff3a", 5: "#ff5a4a", 6: "#4a9bff", 7: "#49f0ff", 8: "#49a0ff" };

export function createItem(code) {
  const g = new THREE.Group();
  const metal = std(0x8a929a, { roughness: 0.35, metalness: 0.85 });
  const dark = std(0x15181b, { roughness: 0.8 });
  const rubber = std(0x0f1113, { roughness: 0.95 });
  const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const o = mesh(geo, mat);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    g.add(o);
    return o;
  };
  const H = Math.PI / 2;
  if (code === 1) {
    // el feneri: gövde, tırtıklı sap, reflektör, cam, anahtar
    const body = std(0x2b3138, { roughness: 0.4, metalness: 0.8 });
    add(cyl2(0.034, 0.034, 0.24, 12), body, -0.04, 0, 0, 0, 0, H);
    for (let i = 0; i < 5; i++) add(cyl2(0.037, 0.037, 0.012, 12), rubber, -0.1 + i * 0.03, 0, 0, 0, 0, H);
    add(cyl2(0.058, 0.04, 0.1, 14), metal, 0.12, 0, 0, 0, 0, H);
    add(cyl2(0.05, 0.05, 0.012, 14), glow(0xffe9a0, 1.5), 0.174, 0, 0, 0, 0, H);
    add(cyl2(0.058, 0.058, 0.014, 14), dark, 0.164, 0, 0, 0, 0, H);
    add(box(0.03, 0.016, 0.022), glow(0xffcf40, 0.8), 0.0, 0.036, 0);
    add(cyl2(0.03, 0.036, 0.03, 10), dark, -0.17, 0, 0, 0, 0, H);
  } else if (code === 2) {
    // pil: gövde, kutup, enerji bandı
    add(cyl2(0.065, 0.065, 0.26, 14), dark, 0, 0, 0);
    add(cyl2(0.067, 0.067, 0.14, 14), glow(0x39ff6a, 0.9), 0, 0.0, 0);
    add(cyl2(0.068, 0.068, 0.02, 14), metal, 0, 0.09, 0);
    add(cyl2(0.068, 0.068, 0.02, 14), metal, 0, -0.09, 0);
    add(cyl2(0.03, 0.03, 0.04, 10), metal, 0, 0.15, 0);
    add(box(0.05, 0.1, 0.004), std(0xf0f0e8), 0, 0.0, 0.068);
    add(box(0.14, 0.008, 0.008), dark, 0, 0.14 - 0.0, 0.0);
  } else if (code === 3) {
    // ilk yardım çantası: beyaz kutu, kırmızı haç, sap, kemer
    const white = std(0xe9ecef, { roughness: 0.5 });
    add(box(0.42, 0.26, 0.17), white, 0, 0, 0);
    add(box(0.43, 0.02, 0.18), std(0xc8ccd0), 0, 0.09, 0);
    add(box(0.16, 0.04, 0.05), dark, 0, 0.145, 0);
    add(box(0.2, 0.05, 0.015), glow(0xff2a2a, 0.8), 0, 0.01, 0.087);
    add(box(0.05, 0.2, 0.015), glow(0xff2a2a, 0.8), 0, 0.01, 0.087);
    add(box(0.05, 0.03, 0.02), metal, -0.15, 0.09, 0.085);
    add(box(0.05, 0.03, 0.02), metal, 0.15, 0.09, 0.085);
    add(box(0.02, 0.18, 0.18), std(0xd4d8dc), -0.215, 0, 0);
  } else if (code === 4) {
    // sigorta: cam tüp, ışıldayan çekirdek, metal başlıklar
    add(cyl2(0.07, 0.07, 0.34, 14), new THREE.MeshStandardMaterial({ color: 0xbfe8a0, transparent: true, opacity: 0.35, roughness: 0.1 }), 0, 0, 0);
    add(cyl2(0.035, 0.035, 0.3, 10), glow(0xc8ff3a, 1.8), 0, 0, 0);
    for (const sy of [-1, 1]) {
      add(cyl2(0.085, 0.085, 0.07, 14), metal, 0, sy * 0.19, 0);
      add(cyl2(0.05, 0.05, 0.05, 10), dark, 0, sy * 0.24, 0);
      add(cyl2(0.092, 0.092, 0.012, 14), std(0xf2b61c), 0, sy * 0.15, 0);
    }
  } else if (code === 5 || code === 6) {
    // erişim kartı: plastik kart, manyetik şerit, çip, bant
    const col = code === 5 ? 0xff3a2a : 0x2a7bff;
    add(box(0.34, 0.012, 0.22), std(0x24282c, { roughness: 0.4 }), 0, 0, 0);
    add(box(0.34, 0.014, 0.05), glow(col, 0.8), 0, 0.001, -0.085);
    add(box(0.3, 0.014, 0.02), dark, 0, 0.002, 0.065);
    add(box(0.07, 0.014, 0.055), std(0xd9b44a, { roughness: 0.3, metalness: 0.9 }), -0.1, 0.002, 0.0);
    add(box(0.1, 0.014, 0.012), std(0xdddddd), 0.07, 0.002, -0.01);
  } else if (code === 7) {
    // silme anahtarı: tutamak, gövde, dişli uç
    add(box(0.16, 0.04, 0.1), glow(0x49f0ff, 0.9), -0.06, 0, 0);
    add(box(0.14, 0.05, 0.1), dark, -0.06, 0.003, 0, 0, 0, 0).scale.set(0.9, 0.5, 0.8);
    add(cyl2(0.015, 0.015, 0.18, 8), metal, 0.1, 0, 0, 0, 0, H);
    for (let i = 0; i < 3; i++) add(box(0.016, 0.028, 0.022), metal, 0.16 + i * 0.012, -0.022 + (i % 2) * 0.01, 0);
    add(cyl2(0.032, 0.032, 0.05, 10), metal, -0.13, 0, 0, H, 0, 0);
  } else {
    // mühimmat: enerji hücresi sandığı (cephane kutusu): kapak, kilit, kulp, etiket
    const crate = std(0x3a4a2a, { roughness: 0.7, metalness: 0.3 });
    add(box(0.4, 0.2, 0.22), crate, 0, 0, 0);
    add(box(0.42, 0.03, 0.24), std(0x2c3a20, { roughness: 0.75, metalness: 0.3 }), 0, 0.105, 0);
    add(box(0.06, 0.04, 0.02), metal, 0, 0.07, 0.115);
    add(cyl2(0.012, 0.012, 0.14, 6), metal, 0, 0.13, 0, 0, 0, H);
    for (const sx of [-1, 1]) add(box(0.012, 0.05, 0.012), metal, sx * 0.07, 0.12, 0);
    add(box(0.14, 0.07, 0.004), std(0xe8e2c4), 0, -0.01, 0.112);
    add(box(0.1, 0.012, 0.005), glow(0x49d6ff, 1.4), 0, -0.01, 0.115);
    for (let i = 0; i < 3; i++) add(box(0.018, 0.03, 0.005), std(0xd9a21b), -0.15 + i * 0.02, -0.01, 0.113);
    for (const sx of [-1, 1]) add(box(0.012, 0.19, 0.225), std(0x252f1b), sx * 0.13, 0, 0);
  }
  g.userData.code = code;
  return g;
}

// ---------------------------------------------------------------- dolap ve sandık
// Yerel +z ön yüzdür. Gövde ayak izi (3.2 x 0.8 dolap, 2.2 x 1.2 sandık) çarpışma kutusuyla uyumlu kalmalı.
const texCache = new Map();
function cTex(key, w, h, draw) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}
function specks(ctx, w, h, n, a) {
  for (let i = 0; i < n; i++) { const v = (Math.random() * 60) | 0; ctx.fillStyle = `rgba(${v},${v},${v},${Math.random() * a})`; ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3); }
}
function lockerDoorTex(variant) {
  return cTex("ld" + variant, 128, 256, (ctx, w, h) => {
    ctx.fillStyle = variant ? "#4c6a6c" : "#52666e"; ctx.fillRect(0, 0, w, h);
    specks(ctx, w, h, 1800, 0.6);
    ctx.fillStyle = "rgba(0,0,0,.55)";
    for (let i = 0; i < 6; i++) ctx.fillRect(w * 0.18, h * 0.08 + i * 11, w * 0.64, 5);       // havalandırma yuvaları
    ctx.fillStyle = "#d9d3b0"; ctx.fillRect(w * 0.3, h * 0.3, w * 0.4, h * 0.07);          // numara plakası
    ctx.fillStyle = "#222"; ctx.font = "bold 15px monospace"; ctx.fillText(String(10 + ((Math.random() * 80) | 0)), w * 0.36, h * 0.35);
    for (let i = 0; i < 12; i++) {                                                          // pas ve sıyrık
      const x = Math.random() * w, y = Math.random() * h, g = ctx.createLinearGradient(0, y, 0, y + 70);
      g.addColorStop(0, "rgba(120,55,20,.55)"); g.addColorStop(1, "rgba(120,55,20,0)");
      ctx.fillStyle = g; ctx.fillRect(x, y, 2 + Math.random() * 5, 70);
    }
    if (variant) {                                                                          // kan izi
      ctx.strokeStyle = "rgba(95,6,8,.85)"; ctx.lineWidth = 9; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(w * 0.7, h * 0.45); ctx.bezierCurveTo(w * 0.5, h * 0.6, w * 0.6, h * 0.75, w * 0.35, h * 0.95); ctx.stroke();
      for (let i = 0; i < 3; i++) { const x = w * (0.3 + i * 0.15); const g = ctx.createLinearGradient(0, h * 0.45, 0, h * 0.8); g.addColorStop(0, "rgba(95,6,8,.9)"); g.addColorStop(1, "rgba(95,6,8,0)"); ctx.fillStyle = g; ctx.fillRect(x, h * 0.45, 4, h * 0.35); }
    }
    ctx.strokeStyle = "rgba(0,0,0,.7)"; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4);
  });
}
function chestTex() {
  return cTex("chest", 256, 128, (ctx, w, h) => {
    ctx.fillStyle = "#4b5632"; ctx.fillRect(0, 0, w, h);
    specks(ctx, w, h, 1600, 0.6);
    ctx.fillStyle = "rgba(0,0,0,.35)"; for (let x = 20; x < w; x += 54) ctx.fillRect(x, 0, 5, h);
    ctx.fillStyle = "rgba(230,225,190,.7)"; ctx.font = "bold 20px monospace"; ctx.fillText("KRONOS SUPPLY", 22, 70);
    ctx.fillStyle = "#c9a01c"; ctx.fillRect(0, h - 16, w, 8);
    for (let i = 0; i < 10; i++) { const x = Math.random() * w, g = ctx.createLinearGradient(0, 0, 0, 60); g.addColorStop(0, "rgba(120,55,20,.6)"); g.addColorStop(1, "rgba(120,55,20,0)"); ctx.fillStyle = g; ctx.fillRect(x, 0, 3 + Math.random() * 5, 60); }
    ctx.strokeStyle = "rgba(0,0,0,.7)"; ctx.lineWidth = 5; ctx.strokeRect(2, 2, w - 4, h - 4);
  });
}

export function createContainer(kind) {
  const g = new THREE.Group();
  const u = {};
  const steel = std(0x8d959c, { metalness: 0.85, roughness: 0.35 });
  if (kind === "locker") {
    const bodyM = std(0x34454b, { roughness: 0.55, metalness: 0.6 });
    const body = mesh(box(3.2, 2.1, 0.8), bodyM);
    body.position.y = 1.05;
    g.add(body);
    const top = mesh(box(3.3, 0.08, 0.86), std(0x21292d, { metalness: 0.6 }));
    top.position.y = 2.14;
    const plinth = mesh(box(3.26, 0.12, 0.84), std(0x15191b));
    plinth.position.y = 0.06;
    g.add(top, plinth);
    // üstte atılmış eşyalar
    const tin = mesh(cyl(0.18, 0.3, 10), std(0x6a4b2a, { roughness: 0.6, metalness: 0.5 }));
    tin.position.set(-1.0, 2.33, 0.1);
    const papers = mesh(box(0.5, 0.05, 0.4), std(0xcfc7a6));
    papers.position.set(0.9, 2.2, 0);
    papers.rotation.y = 0.5;
    g.add(tin, papers);
    for (let i = 0; i < 3; i++) {
      const cav = mesh(box(0.96, 1.96, 0.03), dark1());
      cav.position.set(-1.07 + i * 1.07, 1.05, 0.405);
      g.add(cav);
      const hinge = pivot(-1.55 + i * 1.07, 0, 0.42);
      const doorM = new THREE.MeshStandardMaterial({ map: lockerDoorTex(i === 2 ? 1 : 0), roughness: 0.5, metalness: 0.55 });
      const d = mesh(box(1.0, 1.98, 0.05), doorM);
      d.position.set(0.52, 1.05, 0);
      const handle = mesh(box(0.05, 0.3, 0.06), steel);
      handle.position.set(0.9, 1.05, 0.05);
      hinge.add(d, handle);
      g.add(hinge);
      if (i === 1) u.lid = hinge;
      if (i === 0) hinge.rotation.y = -0.42;        // sol kapak hep aralık, içi karanlık
      if (i === 2) { d.rotation.z = 0.025; d.position.y = 1.02; }   // sağ kapak ezik
    }
    u.openAngle = -1.9;
    u.axis = "y";
    const ledge = mesh(box(0.9, 0.05, 0.4), steel);   // açılınca içindeki eşya burada durur
    ledge.position.set(0.04, 1.0, 0.62);
    ledge.visible = false;
    g.add(ledge);
    u.ledge = ledge;
    u.lootPos = [0.04, 1.2, 0.62];
  } else {
    const tex = chestTex();
    const olive = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65, metalness: 0.35 });
    const body = mesh(box(2.2, 0.8, 1.2), olive);
    body.position.y = 0.4;
    g.add(body);
    for (const x of [-0.9, 0.9]) {
      const band = mesh(box(0.12, 0.84, 1.24), steel);
      band.position.set(x, 0.41, 0);
      g.add(band);
    }
    for (const sx of [-1, 1]) {   // yan tutamaklar
      const h = mesh(box(0.05, 0.1, 0.5), steel);
      h.position.set(sx * 1.13, 0.55, 0);
      g.add(h);
    }
    for (const [cx, cz] of [[-1.08, -0.58], [1.08, -0.58], [-1.08, 0.58], [1.08, 0.58]]) {   // köşe koruyucular
      const c = mesh(box(0.14, 0.16, 0.14), steel);
      c.position.set(cx, 0.78, cz);
      g.add(c);
    }
    const hinge = pivot(0, 0.8, -0.6);
    const lid = mesh(box(2.2, 0.22, 1.2), olive);
    lid.position.set(0, 0.11, 0.6);
    const latch = mesh(box(0.22, 0.3, 0.07), steel);
    latch.position.set(0, -0.08, 1.21);
    const pad = mesh(box(0.1, 0.12, 0.05), std(0xb8921a, { metalness: 0.7, roughness: 0.4 }));
    pad.position.set(0, -0.26, 1.24);
    hinge.add(lid, latch, pad);
    g.add(hinge);
    u.lid = hinge;
    u.openAngle = -1.5;
    u.axis = "x";
    const inner = mesh(box(2.0, 0.04, 1.0), dark1());   // açıldığında görünen karanlık iç
    inner.position.set(0, 0.8, 0);
    g.add(inner);
    u.lootPos = [0, 0.95, 0.05];
  }
  g.userData = u;
  return g;
}
function dark1() { return std(0x0b0e10); }

export function setContainerOpen(g, open, k) {
  const u = g.userData;
  if (!u.lid) return;
  u.lid.rotation[u.axis] = u.openAngle * k;
  if (u.ledge) u.ledge.visible = k > 0.3;
  if (u.lootObj) u.lootObj.visible = k > 0.3;
}

// ---------------------------------------------------------------- cesetler
// ---------------------------------------------------------------- ceset: aynı insan modeli, yere yatırılmış poz
// Yerel +z baş yönü; ayaklar -z'ye uzanır (sürüklenme izi o tarafta).
const BODY_POSE = [
  { th: 0.15, aL: [-2.7, 0, 0.25], aR: [-3.0, 0, -0.3], eL: -0.5, eR: -0.2, lL: [0.1, 0, -0.2], lR: [-0.15, 0, 0.3], kL: 0.1, kR: 0.6, hy: 0.7, gun: false },
  { th: Math.PI + 0.2, aL: [0, 0, 0.5], aR: [0.2, 0, -0.65], eL: -0.2, eR: -0.7, lL: [0.05, 0, -0.25], lR: [-0.9, 0, 0.2], kL: 0.1, kR: 1.5, hy: -0.5, gun: true },
  { th: 1.35, aL: [-0.7, 0, 0.8], aR: [-1.1, 0, -0.3], eL: -1.3, eR: -1.2, lL: [-0.5, 0, 0.1], lR: [-0.9, 0, -0.1], kL: 1.0, kR: 1.2, hy: 0.4, gun: false },
  { th: -1.2, aL: [-2.4, 0, 0.5], aR: [0.3, 0, -0.5], eL: -0.9, eR: -0.2, lL: [-0.7, 0, 0.3], lR: [0.2, 0, -0.2], kL: 1.3, kR: 0.2, hy: -0.8, gun: true },
];
export function createBody(variant, suitCol) {
  const v = variant % 4;
  const P = BODY_POSE[v];
  const g = new THREE.Group();
  const prof = { helmet: [5, 0, 2, 1][v], pack: [0, 4, 1, 5][v], visor: variant, patch: variant + 2, skin: (variant * 3 + 1) % 8, hair: (variant * 3 + 2) % 10, hcol: (variant * 7) % 10, beard: [0, 1, 4, 0][v], outfit: v, pants: (variant * 3) % 8, boots: v % 5, gloves: v % 4, mask: [0, 0, 1, 0][v], glasses: [0, 1, 0, 2][v], eyes: variant % 5, face: [0, 3, 0, 1][v] };
  const h = buildHuman(prof, { suitCol, dead: true, noGun: true });
  const u = h.userData;
  u.armL.rotation.set(P.aL[0], P.aL[1], P.aL[2]);
  u.armR.rotation.set(P.aR[0], P.aR[1], P.aR[2]);
  u.elbowL.rotation.x = P.eL;
  u.elbowR.rotation.x = P.eR;
  u.legL.rotation.set(P.lL[0], P.lL[1], P.lL[2]);
  u.legR.rotation.set(P.lR[0], P.lR[1], P.lR[2]);
  u.kneeL.rotation.x = P.kL;
  u.kneeR.rotation.x = P.kR;
  u.head.rotation.y = P.hy;
  u.fuse.visible = false;
  h.rotation.y = P.th;
  const outer = pivot(0, v === 2 ? 0.24 : 0.17, -0.85);
  outer.rotation.x = HALF;
  outer.add(h);
  g.add(outer);
  // yere düşmüş silah ve fener
  if (P.gun) {
    const gn = createGun();
    gn.rotation.set(0, 0.6 + v, HALF);
    gn.position.set(v === 1 ? 0.7 : -0.7, 0.05, 0.1);
    g.add(gn);
  }
  if (variant % 2 === 0) {
    const fl = mesh(cyl(0.035, 0.24, 8), std(0x15181b, { metalness: 0.5 }));
    fl.rotation.z = HALF;
    fl.position.set(0.9 * (variant % 4 === 0 ? 1 : -1), 0.035, 0.3);
    const lensF = mesh(cyl(0.04, 0.02, 8), glow(0xffe27a, 0.35));
    lensF.rotation.z = HALF;
    lensF.position.set(fl.position.x + (variant % 4 === 0 ? 0.13 : -0.13), 0.035, 0.3);
    g.add(fl, lensF);
  }
  return g;
}

// ---------------------------------------------------------------- tabelalar
export function makeSign(text, color = "#ffd75e", w = 3.6) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "rgba(8,10,12,0.82)";
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.strokeRect(5, 5, 502, 86);
  ctx.font = "bold 44px 'Bahnschrift','Segoe UI',Arial,sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(text, 256, 52, 480);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, opacity: 0.9 });
  const s = new THREE.Sprite(mat);
  s.scale.set(w, w * 96 / 512, 1);
  return s;
}
