// Sunucuyla aynı ızgara ve çarpışma mantığı (game/mapdata.py ile eşleşmeli).
export const CS = 4;
export const WALL_H = 3.6;
export const PLAYER_R = 0.4;
export const EYE = 1.6;
export const WALK = 3.6;
export const SPRINT = 6.0;
const SOLID = "#xGTD";

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export function lerpAngle(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export class Grid {
  constructor(info) {
    this.rows = info.rows;
    this.H = this.rows.length;
    this.W = this.rows[0].length;
    this.gate = info.gate || [];
    this.solid = new Uint8Array(this.W * this.H);
    for (let z = 0; z < this.H; z++) {
      for (let x = 0; x < this.W; x++) {
        if (SOLID.includes(this.rows[z][x])) this.solid[z * this.W + x] = 1;
      }
    }
  }
  isSolid(cx, cz) {
    if (cx < 0 || cz < 0 || cx >= this.W || cz >= this.H) return true;
    return this.solid[cz * this.W + cx] === 1;
  }
  openGate() {
    for (const [cx, cz] of this.gate) this.solid[cz * this.W + cx] = 0;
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
