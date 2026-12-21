// Sunucuyla aynı ızgara ve çarpışma mantığı (game/mapdata.py ile eşleşmeli).
export const CS = 4;
export const WALL_H = 3.6;
export const PLAYER_R = 0.4;
export const EYE = 1.6;
export const WALK = 3.6;
export const SPRINT = 6.0;
export const GRAVITY = 17;
export const JUMP_V = 6.0;
const STATIC = "#xMrpcT";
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
    this.water = new Set((level.puddles || []).map(([x, z]) => z * this.W + x));
    for (let z = 0; z < this.H; z++) {
      for (let x = 0; x < this.W; x++) {
        const ch = this.rows[z][x];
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
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) if (this.isSolid(cx, cz)) return true;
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
