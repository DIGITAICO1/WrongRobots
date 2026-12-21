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
const mesh = (g, m) => new THREE.Mesh(g, m);
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, ...o });
const glow = (color, k = 1) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.4 });

function pivot(x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  return g;
}

// ---------------------------------------------------------------- oyuncu
export function createAvatar(profile) {
  const P = profile || {};
  const suit = std(SUITS[(P.suit | 0) % SUITS.length]);
  const dark = std(0x1d2127, { roughness: 0.9 });
  const metal = std(0x7b838c, { roughness: 0.45, metalness: 0.6 });
  const visorC = VISORS[(P.visor | 0) % VISORS.length];
  const visor = glow(visorC, 0.9);
  const patchC = PATCHES[(P.patch | 0) % PATCHES.length];
  const patch = glow(patchC, 0.35);
  const g = new THREE.Group();
  g.rotation.order = "YXZ";
  const u = {};

  const torso = mesh(box(0.56, 0.66, 0.3), suit);
  torso.position.y = 1.15;
  g.add(torso);
  const belt = mesh(box(0.58, 0.08, 0.32), dark);
  belt.position.y = 0.86;
  g.add(belt);
  const stripe = mesh(box(0.58, 0.05, 0.32), std(0xdfe5ea, { emissive: 0x555a60, emissiveIntensity: 0.4 }));
  stripe.position.y = 1.12;
  g.add(stripe);

  const mkLeg = (x) => {
    const p = pivot(x, 0.85, 0);
    const l = mesh(box(0.2, 0.74, 0.22), suit);
    l.position.y = -0.37;
    const boot = mesh(box(0.22, 0.14, 0.32), dark);
    boot.position.set(0, -0.78, 0.05);
    p.add(l, boot);
    return p;
  };
  u.legL = mkLeg(-0.14);
  u.legR = mkLeg(0.14);
  g.add(u.legL, u.legR);

  const mkArm = (x) => {
    const p = pivot(x, 1.42, 0);
    const a = mesh(box(0.16, 0.6, 0.18), suit);
    a.position.y = -0.3;
    const hand = mesh(box(0.14, 0.14, 0.16), dark);
    hand.position.y = -0.64;
    p.add(a, hand);
    return p;
  };
  u.armL = mkArm(-0.37);
  u.armR = mkArm(0.37);
  const band = mesh(box(0.19, 0.1, 0.2), patch);
  band.position.y = -0.1;
  u.armL.add(band);
  const gun = new THREE.Group();
  gun.position.y = -0.76;
  const gb = mesh(box(0.07, 0.34, 0.11), metal);
  const gl = mesh(box(0.05, 0.05, 0.05), glow(0x49d6ff, 1.2));
  gl.position.set(0, -0.2, 0);
  gun.add(gb, gl);
  u.armR.add(gun);
  g.add(u.armL, u.armR);

  // kafa
  const head = pivot(0, 1.62, 0);
  const helmet = (P.helmet | 0) % 4;
  if (helmet === 3) {
    const face = mesh(sph(0.16), std(0xd7a98c));
    head.add(face);
    const glass = new THREE.Mesh(sph(0.26), new THREE.MeshStandardMaterial({ color: 0xaad8ff, transparent: true, opacity: 0.28, roughness: 0.1, metalness: 0.3 }));
    head.add(glass);
    const eyes = mesh(box(0.2, 0.04, 0.04), visor);
    eyes.position.set(0, 0.02, 0.15);
    head.add(eyes);
    const ring = mesh(cyl(0.22, 0.06, 14), suit);
    ring.position.y = -0.2;
    head.add(ring);
  } else {
    const dome = mesh(sph(0.23), helmet === 1 ? suit : suit);
    head.add(dome);
    if (helmet === 0) {
      const v = mesh(box(0.3, 0.12, 0.1), visor);
      v.position.set(0, 0.02, 0.17);
      head.add(v);
    } else if (helmet === 1) {
      const hood = mesh(sph(0.25, 12, 8), dark);
      hood.scale.set(1, 0.7, 1);
      hood.position.set(0, 0.07, -0.03);
      head.add(hood);
      const v = mesh(box(0.26, 0.07, 0.08), visor);
      v.position.set(0, 0.0, 0.19);
      const lamp = mesh(box(0.09, 0.07, 0.07), glow(0xfff2c4, 1.6));
      lamp.position.set(0, 0.14, 0.2);
      head.add(v, lamp);
    } else if (helmet === 2) {
      const l = mesh(box(0.1, 0.09, 0.05), visor);
      const r = mesh(box(0.1, 0.09, 0.05), visor);
      l.position.set(-0.08, 0.04, 0.2);
      r.position.set(0.08, 0.04, 0.2);
      const f1 = mesh(cyl(0.055, 0.1, 10), metal);
      const f2 = mesh(cyl(0.055, 0.1, 10), metal);
      f1.rotation.x = f2.rotation.x = Math.PI / 2;
      f1.position.set(-0.08, -0.08, 0.22);
      f2.position.set(0.08, -0.08, 0.22);
      head.add(l, r, f1, f2);
    }
  }
  u.head = head;
  g.add(head);

  // sırt çantası
  const pack = (P.pack | 0) % 4;
  if (pack === 1) {
    for (const x of [-0.12, 0.12]) {
      const t = mesh(cyl(0.09, 0.55, 10), metal);
      t.position.set(x, 1.2, -0.25);
      const cap = mesh(cyl(0.05, 0.08, 8), dark);
      cap.position.set(x, 1.52, -0.25);
      g.add(t, cap);
    }
  } else if (pack === 2) {
    const b = mesh(box(0.32, 0.4, 0.14), dark);
    b.position.set(0, 1.2, -0.22);
    const ant = mesh(cyl(0.012, 0.75, 6), metal);
    ant.position.set(0.1, 1.75, -0.24);
    const tip = mesh(sph(0.03, 8, 6), glow(0xff3b2f, 1.6));
    tip.position.set(0.1, 2.13, -0.24);
    g.add(b, ant, tip);
  } else if (pack === 3) {
    const b = mesh(box(0.36, 0.46, 0.16), dark);
    b.position.set(0, 1.2, -0.23);
    g.add(b);
    for (let i = 0; i < 3; i++) {
      const bar = mesh(box(0.28, 0.04, 0.02), glow(0x59e07a, 1.2));
      bar.position.set(0, 1.08 + i * 0.12, -0.32);
      g.add(bar);
    }
  }

  // taşınan sigorta (yalnızca taşırken görünür)
  const fuse = mesh(cyl(0.07, 0.28, 8), glow(0xc8ff3a, 1.6));
  fuse.position.set(0.0, 2.1, 0);
  fuse.visible = false;
  g.add(fuse);
  u.fuse = fuse;

  // ağız hizası: fener ve namlu için
  u.muzzle = new THREE.Object3D();
  u.muzzle.position.set(0.37, 1.25, 0.55);
  g.add(u.muzzle);
  g.userData = u;
  return g;
}

export function animateAvatar(g, speed, t, pitch, down, y = 0) {
  const u = g.userData;
  const k = Math.min(speed / 3.2, 1.3);
  const sw = Math.sin(t * 9) * k * 0.75;
  u.legL.rotation.x = sw;
  u.legR.rotation.x = -sw;
  u.armL.rotation.x = -sw * 0.6;
  u.armR.rotation.x = -1.45 - pitch + Math.sin(t * 9) * 0.03 * k;
  u.head.rotation.x = -pitch * 0.7;
  if (down) {
    g.rotation.x = -Math.PI / 2;
    g.position.y = 0.14;
  } else {
    g.rotation.x = 0;
    g.position.y = y;
    if (y > 0.05) { u.legL.rotation.x = -0.5; u.legR.rotation.x = 0.4; }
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
// kind 0 sürünen/yürüyen, 1 koşucu (çok hızlı), 2 ağır, 3 PROTOTİP (uzun, kollar yere kadar, ağzı yarık)
const CFG = [
  { body: 0x56616c, accent: 0xff2a1f, torso: [0.62, 0.7, 0.38], head: [0.34, 0.3, 0.34], arm: [0.14, 0.8, 0.14], leg: [0.2, 0.85, 0.2], s: 1.0 },
  { body: 0x33383e, accent: 0xff8a1f, torso: [0.46, 0.62, 0.28], head: [0.26, 0.26, 0.3], arm: [0.1, 1.0, 0.1], leg: [0.13, 1.05, 0.13], s: 1.0 },
  { body: 0xa98a18, accent: 0xff2a1f, torso: [0.95, 0.95, 0.6], head: [0.42, 0.3, 0.42], arm: [0.26, 0.85, 0.26], leg: [0.32, 0.8, 0.32], s: 1.55 },
  { body: 0x1a1c21, accent: 0xff1010, torso: [0.5, 0.95, 0.28], head: [0.3, 0.46, 0.3], arm: [0.085, 1.75, 0.085], leg: [0.11, 1.55, 0.11], s: 1.2 },
];

export function createRobot(kind) {
  const c = CFG[kind] || CFG[0];
  const g = new THREE.Group();
  g.rotation.order = "YXZ";
  const bodyMat = std(c.body, { roughness: 0.55, metalness: 0.55 });
  const darkMat = std(0x0e1013, { roughness: 0.8, metalness: 0.3 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: c.accent, emissive: c.accent, emissiveIntensity: 1, roughness: 0.3 });
  const accentMat = glow(c.accent, 0.8);
  const u = { mats: [bodyMat], eyeMat, accentMat, kind, lie: 0, lieTarget: 0, scale: c.s };

  const [tw, th, td] = c.torso;
  const L = c.leg[1];
  const mkLeg = (x) => {
    const p = pivot(x, L, 0);
    const m = mesh(box(c.leg[0], L, c.leg[2]), bodyMat);
    m.position.y = -L / 2;
    const foot = mesh(box(c.leg[0] * 1.3, 0.12, c.leg[2] * 1.8), darkMat);
    foot.position.set(0, -L + 0.04, c.leg[2] * 0.3);
    p.add(m, foot);
    return p;
  };
  u.legL = mkLeg(-tw * 0.28);
  u.legR = mkLeg(tw * 0.28);
  const torso = new THREE.Group();
  torso.position.y = L;
  const tm = mesh(box(tw, th, td), bodyMat);
  tm.position.y = th / 2;
  const vent = mesh(box(tw * 0.55, th * 0.22, 0.04), accentMat);
  vent.position.set(0, th * 0.55, td / 2 + 0.01);
  const back = mesh(box(tw * 0.7, th * 0.6, 0.2), darkMat);
  back.position.set(0, th * 0.55, -td / 2 - 0.08);
  torso.add(tm, vent, back);
  g.add(u.legL, u.legR, torso);
  u.torso = torso;

  const head = pivot(0, th + c.head[1] / 2 + 0.05, 0);
  const hm = mesh(box(...c.head), kind === 3 ? std(0xcfd2d6, { roughness: 0.6, metalness: 0.1 }) : bodyMat);
  head.add(hm);
  if (kind === 3) {
    // tek kırmızı göz + yarık ağız: Prototip hissi veren özgün tasarım
    const e1 = mesh(box(0.07, 0.07, 0.05), eyeMat);
    e1.position.set(-0.07, 0.1, c.head[2] / 2 + 0.01);
    const e2 = mesh(box(0.07, 0.07, 0.05), eyeMat);
    e2.position.set(0.07, 0.1, c.head[2] / 2 + 0.01);
    const mouth = mesh(box(c.head[0] * 0.85, 0.07, 0.05), darkMat);
    mouth.position.set(0, -0.1, c.head[2] / 2 + 0.01);
    head.add(e1, e2, mouth);
    for (let i = 0; i < 6; i++) {
      const tooth = mesh(box(0.025, 0.07, 0.04), std(0xe9e3d0));
      tooth.position.set(-0.11 + i * 0.044, -0.1, c.head[2] / 2 + 0.03);
      head.add(tooth);
    }
    u.jaw = mouth;
  } else {
    const eye = mesh(box(c.head[0] * 0.7, c.head[1] * 0.28, 0.05), eyeMat);
    eye.position.set(0, 0.02, c.head[2] / 2 + 0.01);
    head.add(eye);
  }
  if (kind === 1) {
    const ant = mesh(cyl(0.012, 0.3, 5), darkMat);
    ant.position.set(0.08, c.head[1] / 2 + 0.12, 0);
    head.add(ant);
  }
  torso.add(head);
  u.head = head;

  const mkArm = (x) => {
    const p = pivot(x, th - 0.1, 0);
    const m = mesh(box(c.arm[0], c.arm[1], c.arm[2]), bodyMat);
    m.position.y = -c.arm[1] / 2;
    const claw = mesh(box(c.arm[0] * 1.6, kind === 3 ? 0.4 : 0.22, c.arm[2] * 1.6), darkMat);
    claw.position.y = -c.arm[1] - 0.05;
    p.add(m, claw);
    if (kind === 3) {
      for (let i = -1; i <= 1; i++) {
        const f = mesh(box(0.025, 0.35, 0.025), darkMat);
        f.position.set(i * 0.05, -c.arm[1] - 0.3, 0.02);
        p.add(f);
      }
    }
    if (kind === 2) {
      const sh = mesh(box(c.arm[0] * 1.5, 0.3, c.arm[2] * 1.5), bodyMat);
      sh.position.y = 0.05;
      p.add(sh);
    }
    return p;
  };
  u.armL = mkArm(-(tw / 2 + c.arm[0] / 2 + 0.02));
  u.armR = mkArm(tw / 2 + c.arm[0] / 2 + 0.02);
  torso.add(u.armL, u.armR);
  if (kind === 2) {
    const st = mesh(box(tw + 0.02, 0.1, td + 0.02), darkMat);
    st.position.y = th * 0.25;
    torso.add(st);
  }
  u.flashT = 0;
  g.userData = u;
  g.scale.setScalar(c.s);
  return g;
}

// state: 0 devriye, 1 araştırma, 2 kovalama, 3 saldırı hazırlığı, 4 sersemlemiş, 5 yatıyor (uyuyan), 6 uyanıyor
export function animateRobot(g, state, speed, t, dt, id) {
  const u = g.userData;
  const lieT = state === 5 ? 1 : state === 6 ? 0.45 : 0;
  u.lie += (lieT - u.lie) * Math.min(1, dt * (state === 6 ? 3.5 : 14));
  if (u.lie > 0.02) {
    g.rotation.x = -1.5 * u.lie;
    g.position.y = 0.26 * u.lie * u.scale;
    const tw = state === 6 ? (Math.random() < 0.3 ? 2.5 : 0.2) : 0.05;
    u.eyeMat.emissiveIntensity = state === 5 ? 0.04 : tw;
    u.accentMat.emissiveIntensity = 0.02;
    u.legL.rotation.x = u.legR.rotation.x = 0;
    u.armL.rotation.x = u.armR.rotation.x = state === 6 ? -0.8 + Math.sin(t * 25 + id) * 0.3 : 0;
    u.head.rotation.y = state === 6 ? Math.sin(t * 18 + id) * 0.5 : 0;
    return;
  }
  g.rotation.x = 0;
  g.position.y = 0;
  const chase = state === 2 || state === 3;
  const k = Math.min(speed / 2.4, 1.6);
  const rate = u.kind === 1 ? 17 : u.kind === 3 ? 14 : 12;
  const sw = Math.sin(t * (chase ? rate : 7) + id) * k * 0.8;
  u.legL.rotation.x = sw;
  u.legR.rotation.x = -sw;
  if (state === 3) {
    u.armL.rotation.x = -2.5;
    u.armR.rotation.x = -2.5;
  } else if (chase) {
    const reach = u.kind === 3 ? -1.7 : -1.2;
    u.armL.rotation.x = reach + sw * 0.3;
    u.armR.rotation.x = reach - sw * 0.3;
  } else {
    u.armL.rotation.x = -sw * 0.5;
    u.armR.rotation.x = sw * 0.5;
  }
  u.torso.rotation.x = u.kind === 1 && chase ? 0.4 : u.kind === 3 && chase ? 0.3 : (chase ? 0.15 : 0);
  u.head.rotation.y = state === 0 ? Math.sin(t * 0.8 + id) * 0.6 : 0;
  if (u.kind === 3) {
    u.head.rotation.z = chase ? Math.sin(t * 30 + id) * 0.12 : Math.sin(t * 1.3 + id) * 0.2;   // titreyen, yana yatık kafa
    if (u.jaw) u.jaw.scale.y = chase ? 1.5 + Math.abs(Math.sin(t * 20)) * 1.6 : 1;
  }
  let ei = state === 0 ? 0.8 : state === 1 ? 1.4 : state === 2 ? 2.4 : 3.6;
  if (state === 4) ei = Math.random() < 0.5 ? 0.1 : 3;
  u.eyeMat.emissiveIntensity = ei;
  u.accentMat.emissiveIntensity = ei * 0.5;
  if (u.flashT > 0) {
    u.flashT -= dt;
    for (const m of u.mats) m.emissive.setHex(u.flashT > 0 ? 0xffffff : 0x000000);
  }
}

export function robotHit(g) {
  g.userData.flashT = 0.1;
}

// k: 0 -> 1 ölüm animasyonu
export function robotDeathPose(g, k) {
  const u = g.userData;
  const e = Math.min(1, k * 1.6);
  g.rotation.x = -e * 1.45;
  g.position.y = 0.26 * e * (u.scale || 1);
  u.eyeMat.emissiveIntensity = Math.random() < 0.4 * (1 - k) ? 3 : 0.05;
  u.accentMat.emissiveIntensity = 0.05;
}

// ---------------------------------------------------------------- eşyalar (yerdeki ganimet)
export const ITEM_NAMES = { 1: "flashlight", 2: "battery", 3: "medkit", 4: "fuse", 5: "card_a", 6: "card_b", 7: "wipekey", 8: "ammo" };
export const ITEM_ICON = { 1: "✦", 2: "▰", 3: "✚", 4: "ϟ", 5: "▭", 6: "▭", 7: "⚷", 8: "▤" };
export const ITEM_COLOR = { 1: "#ffe27a", 2: "#7dff7a", 3: "#ffffff", 4: "#c8ff3a", 5: "#ff5a4a", 6: "#4a9bff", 7: "#49f0ff", 8: "#49a0ff" };

export function createItem(code) {
  const g = new THREE.Group();
  const metal = std(0x8a929a, { roughness: 0.4, metalness: 0.8 });
  const dark = std(0x15181b);
  if (code === 1) {
    const b = mesh(cyl(0.05, 0.32, 10), dark);
    b.rotation.z = Math.PI / 2;
    const h = mesh(cyl(0.085, 0.12, 10), glow(0xffe27a, 1.2));
    h.rotation.z = Math.PI / 2;
    h.position.x = 0.2;
    g.add(b, h);
  } else if (code === 2) {
    const b = mesh(cyl(0.08, 0.3, 10), glow(0x39ff6a, 0.9));
    const cap = mesh(cyl(0.04, 0.06, 8), metal);
    cap.position.y = 0.17;
    g.add(b, cap);
  } else if (code === 3) {
    const b = mesh(box(0.5, 0.3, 0.36), std(0xe9ecef, { emissive: 0x223322, emissiveIntensity: 0.4 }));
    const cm = glow(0xff2a2a, 0.9);
    const c1 = mesh(box(0.26, 0.04, 0.09), cm);
    const c2 = mesh(box(0.09, 0.04, 0.26), cm);
    c1.position.y = c2.position.y = 0.17;
    g.add(b, c1, c2);
  } else if (code === 4) {
    const c = mesh(cyl(0.1, 0.45, 10), glow(0xc8ff3a, 1.4));
    const c1 = mesh(cyl(0.125, 0.06, 10), metal);
    c1.position.y = 0.25;
    const c2 = c1.clone();
    c2.position.y = -0.25;
    g.add(c, c1, c2);
  } else if (code === 5 || code === 6) {
    const col = code === 5 ? 0xff3a2a : 0x2a7bff;
    g.add(mesh(box(0.34, 0.03, 0.22), glow(col, 0.8)));
    const st = mesh(box(0.34, 0.035, 0.05), dark);
    st.position.z = -0.05;
    g.add(st);
  } else if (code === 7) {
    g.add(mesh(box(0.26, 0.07, 0.12), glow(0x49f0ff, 0.9)));
    const t = mesh(box(0.1, 0.05, 0.08), metal);
    t.position.x = 0.18;
    g.add(t);
  } else {
    g.add(mesh(box(0.42, 0.26, 0.3), glow(0x2a6fd0, 0.7)));
  }
  g.userData.code = code;
  return g;
}

// ---------------------------------------------------------------- dolap ve sandık
// Yerel +z ön yüzdür. Üretilen nesne hücrenin 4 m'lik alanını dolduracak şekilde geniştir.
export function createContainer(kind) {
  const g = new THREE.Group();
  const u = {};
  if (kind === "locker") {
    const bodyM = std(0x2f4a52, { roughness: 0.5, metalness: 0.6 });
    const doorM = std(0x3b5a63, { roughness: 0.45, metalness: 0.6 });
    const body = mesh(box(3.2, 2.1, 0.8), bodyM);
    body.position.y = 1.05;
    g.add(body);
    for (let i = 0; i < 3; i++) {
      const hinge = pivot(-1.55 + i * 1.07, 0, 0.41);
      const d = mesh(box(1.0, 1.95, 0.05), doorM);
      d.position.set(0.52, 1.05, 0);
      const vent = mesh(box(0.6, 0.18, 0.02), dark1());
      vent.position.set(0.52, 1.65, 0.03);
      const handle = mesh(box(0.05, 0.28, 0.05), std(0x9aa3ab, { metalness: 0.8, roughness: 0.3 }));
      handle.position.set(0.9, 1.05, 0.05);
      hinge.add(d, vent, handle);
      g.add(hinge);
      if (i === 1) u.lid = hinge;
    }
    u.openAngle = -1.9;
    u.axis = "y";
  } else {
    const wood = std(0x5b4326, { roughness: 0.8 });
    const steel = std(0x6d747b, { roughness: 0.4, metalness: 0.8 });
    const body = mesh(box(2.2, 0.8, 1.2), wood);
    body.position.y = 0.4;
    g.add(body);
    for (const x of [-0.8, 0.8]) {
      const band = mesh(box(0.14, 0.82, 1.22), steel);
      band.position.set(x, 0.41, 0);
      g.add(band);
    }
    const hinge = pivot(0, 0.8, -0.6);
    const lid = mesh(box(2.2, 0.22, 1.2), wood);
    lid.position.set(0, 0.11, 0.6);
    const lock = mesh(box(0.2, 0.2, 0.06), steel);
    lock.position.set(0, -0.05, 1.2);
    hinge.add(lid, lock);
    g.add(hinge);
    u.lid = hinge;
    u.openAngle = -1.5;
    u.axis = "x";
  }
  g.userData = u;
  return g;
}
function dark1() { return std(0x0b0e10); }

export function setContainerOpen(g, open, k) {
  const u = g.userData;
  if (!u.lid) return;
  u.lid.rotation[u.axis] = u.openAngle * k;
}

// ---------------------------------------------------------------- cesetler
export function createBody(variant, suitCol) {
  const g = new THREE.Group();
  const suit = std(suitCol, { roughness: 0.9 });
  const dark = std(0x1d2127);
  const skin = std(0xc49a82);
  const blood = new THREE.Mesh(new THREE.CircleGeometry(0.9 + (variant % 2) * 0.35, 18), new THREE.MeshStandardMaterial({ color: 0x3a0606, roughness: 0.3, metalness: 0.2, transparent: true, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }));
  blood.rotation.x = -Math.PI / 2;
  blood.position.y = 0.012;
  g.add(blood);
  const body = new THREE.Group();
  body.position.y = 0.17;
  const torso = mesh(box(0.56, 0.3, 0.66), suit);
  const head = mesh(sph(0.2), skin);
  head.position.set(0, 0.02, 0.5);
  const helm = mesh(sph(0.22, 10, 8), suit);
  helm.scale.set(1, 0.7, 1);
  helm.position.set(0, 0.07, 0.48);
  const mkLimb = (x, z, len, rotY, col) => {
    const l = mesh(box(0.16, 0.16, Math.abs(len)), col);
    const p = pivot(x, 0, z);
    l.position.z = len / 2;
    p.add(l);
    p.rotation.y = rotY;
    return p;
  };
  const armL = mkLimb(-0.38, 0.25, 0.6, [0.5, -1.0, 0.9, -0.3][variant % 4], suit);
  const armR = mkLimb(0.38, 0.25, 0.6, [-0.6, 0.8, -1.4, 0.4][variant % 4], suit);
  const legL = mkLimb(-0.14, -0.33, -0.75, [0.1, -0.5, 0.3, 0.6][variant % 4], suit);
  const legR = mkLimb(0.14, -0.33, -0.75, [-0.2, 0.4, -0.4, -0.5][variant % 4], suit);
  body.add(torso, head, helm, armL, armR, legL, legR);
  body.rotation.y = [0.2, 1.3, -0.7, 2.4][variant % 4];
  if (variant % 4 === 1) body.rotation.z = 0.35;
  if (variant % 4 === 2) { body.rotation.x = Math.PI; body.position.y = 0.17; }
  g.add(body);
  void dark;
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
