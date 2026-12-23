// Sunucuyla aynı ızgara ve çarpışma mantığı (game/mapdata.py ile eşleşmeli).
export const CS = 4;
export const WALL_H = 3.6;
export const PLAYER_R = 0.4;
export const EYE = 1.6;
export const WALK = 3.6;
export const SPRINT = 6.0;
export const GRAVITY = 17;
export const JUMP_V = 6.0;
const STATIC = "#xMrpTS";   // dolap/sandık hücreleri katı değil: küçük kutu çarpar
const DOORS = "dkg";

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export function lerpAngle(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

// Tek katın ızgarası. Kapı hücreleri kapalıyken katıdır (setDoor ile açılıp kapanır).
export class Grid {
  constructor(level) {
    this.rows = level.rows;
    this.H = this.rows.length;
    this.W = this.rows[0].length;
    this.solid = new Uint8Array(this.W * this.H);
    this.boxes = (level.conts || []).map((c) => contBox(this.rows, c.cx, c.cz, c.kind));
    this.rackcell = new Set();
    this.water = new Set((level.puddles || []).map(([x, z]) => z * this.W + x));
    for (let z = 0; z < this.H; z++) {
      for (let x = 0; x < this.W; x++) {
        const ch = this.rows[z][x];
        if (ch === "r") { this.rackcell.add(z * this.W + x); this.boxes.push(rackBox(this.rows, x, z)); }
        if (STATIC.includes(ch) || DOORS.includes(ch)) this.solid[z * this.W + x] = 1;
      }
    }
  }
  setDoor(cx, cz, open) {
    this.solid[cz * this.W + cx] = open ? 0 : 1;
  }
  isSolid(cx, cz) {
    if (cx < 0 || cz < 0 || cx >= this.W || cz >= this.H) return true;
    return this.solid[cz * this.W + cx] === 1;
  }
  isFloor(cx, cz) {
    if (cx < 0 || cz < 0 || cx >= this.W || cz >= this.H) return false;
    return this.rows[cz][cx] === "." || this.rows[cz][cx] === "L";
  }
  inWater(x, z) {
    return this.water.has(Math.floor(z / CS) * this.W + Math.floor(x / CS));
  }
  collides(x, z, r) {
    const x0 = Math.floor((x - r) / CS), x1 = Math.floor((x + r) / CS);
    const z0 = Math.floor((z - r) / CS), z1 = Math.floor((z + r) / CS);
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) if (this.isSolid(cx, cz) && !this.rackcell.has(cz * this.W + cx)) return true;
    for (const b of this.boxes) {
      const qx = Math.min(Math.max(x, b[0]), b[2]), qz = Math.min(Math.max(z, b[1]), b[3]);
      if ((x - qx) ** 2 + (z - qz) ** 2 < r * r) return true;
    }
    return false;
  }
  // (x,z) noktasını (dx,dz) kadar ilerlet, duvara çarparsa eksen eksen kay
  slide(x, z, dx, dz, r) {
    let nx = x + dx;
    if (this.collides(nx, z, r)) nx = x;
    let nz = z + dz;
    if (this.collides(nx, nz, r)) nz = z;
    return [nx, nz];
  }
}

// Bir hücrenin açık (yürünebilir) komşusuna doğru birim yön: eşyaların "ön yüzü" için
export function openSide(grid, cx, cz) {
  const order = [[0, 1], [0, -1], [1, 0], [-1, 0]];
  let best = order[0], bs = -1;
  for (const [dx, dz] of order) {
    let s = 0;
    if (grid.isFloor(cx + dx, cz + dz)) s += 2;
    if (grid.isFloor(cx + 2 * dx, cz + 2 * dz)) s += 1;
    if (!grid.isFloor(cx - dx, cz - dz)) s += 1.5;   // arkası duvar
    if (s > bs) { bs = s; best = [dx, dz]; }
  }
  return best;
}

// Dolap/sandık çarpışma kutusu: game/levels.py cont_box ile aynı hesap (duvara yaslı küçük kutu)
export const CONT_DIMS = { locker: [3.2, 0.95, 0.45], chest: [2.2, 1.2, 0.75] };
export function contBox(rows, cx, cz, kind) {
  const [len, depth, pad] = CONT_DIMS[kind] || CONT_DIMS.chest;
  const fl = (x, z) => z >= 0 && z < rows.length && x >= 0 && x < rows[0].length && (rows[z][x] === "." || rows[z][x] === "L");
  let best = [0, 1], bs = -1;
  for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    let sc = 0;
    if (fl(cx + dx, cz + dz)) sc += 2;
    if (fl(cx + 2 * dx, cz + 2 * dz)) sc += 1;
    if (!fl(cx - dx, cz - dz)) sc += 1.5;
    if (sc > bs) { bs = sc; best = [dx, dz]; }
  }
  const [fx, fz] = best;
  const mx = (cx + 0.5) * CS - fx * (CS / 2 - pad), mz = (cz + 0.5) * CS - fz * (CS / 2 - pad);
  const [hx, hz] = fz !== 0 ? [len / 2, depth / 2] : [depth / 2, len / 2];
  return [mx - hx, mz - hz, mx + hx, mz + hz];
}

// Raf çarpışma kutusu: game/levels.py rack_box ile aynı
export const RACK_LONG = 3.68, RACK_DEPTH = 0.6;
export function rackLongX(rows, cx, cz) {
  return (cx > 0 && rows[cz][cx - 1] === "r") || (cx + 1 < rows[0].length && rows[cz][cx + 1] === "r");
}
export function rackBox(rows, cx, cz) {
  const mx = (cx + 0.5) * CS, mz = (cz + 0.5) * CS;
  const [hx, hz] = rackLongX(rows, cx, cz) ? [RACK_LONG / 2, RACK_DEPTH / 2] : [RACK_DEPTH / 2, RACK_LONG / 2];
  return [mx - hx, mz - hz, mx + hx, mz + hz];
}
