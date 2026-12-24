import { HALL, SPOTS } from './plan';

/** Going about on foot. A map of the floor in 20 cm squares: what you would bump into, and the way round it. */
const CELL = 0.2, X0 = HALL.x0 - 2, Z0 = HALL.z0 - 2, NX = Math.ceil((HALL.x1 + 6 - X0) / CELL), NZ = Math.ceil((HALL.z1 + 2 - Z0) / CELL);
/** How wide you are, in squares either side. */
const WIDE = 1; type Way = [x: number, z: number][];
/** Half the big door's opening. */
const GATE = 4.6;
export const WALK = 2.4, RUN = 5.5, YARD = 9;

export class Floor {
  private readonly full = new Uint8Array(NX * NZ); /** Squares to the nearest place you could stand. 0 is open floor. */ private deep: Uint8Array | null = null;
  /** The rocket and its cradle, which come and go. */ rocket = true;
  private at(x: number, z: number): number { const i = Math.floor((x - X0) / CELL), k = Math.floor((z - Z0) / CELL); return i < 0 || k < 0 || i >= NX || k >= NZ ? -1 : k * NX + i; }
  /** Something is here, at this height. Ankles step over what is low, and heads pass under what is high. */
  mark(x: number, y: number, z: number): void { if (y < 0.28 || y > 1.7) return; const i = this.at(x, z); if (i >= 0) this.full[i] = 1; }
  block(x0: number, x1: number, z0: number, z1: number): void { for (let x = x0; x <= x1 + 1e-6; x += CELL / 2) for (let z = z0; z <= z1 + 1e-6; z += CELL / 2) this.mark(x, 1, z); }
  /** Done measuring. Fatten everything by half a person, and work out how deep inside things each square is. */
  close(): void {
    // The hall's own walls, all but the big door.
    const { x0, x1, z0, z1 } = HALL; this.block(x0, x1, z0, z0); this.block(x0, x1, z1, z1); this.block(x0, x0, z0, z1); this.block(x1, x1, z0, -GATE); this.block(x1, x1, GATE, z1);
    for (const spot of ['lathe', 'mill', 'bench'] as const) { const [x, z] = SPOTS[spot]; this.block(x - 0.8, x + 0.8, z - 0.5, z + 0.3); }
    const fat = new Uint8Array(NX * NZ); for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) if (this.full[k * NX + i]) for (let dk = -WIDE; dk <= WIDE; dk++) for (let di = -WIDE; di <= WIDE; di++) { const a = i + di, b = k + dk; if (a >= 0 && b >= 0 && a < NX && b < NZ) fat[b * NX + a] = 1; }
    const deep = this.deep = fat.map((v) => v ? 255 : 0); for (let round = 1, more = true; more && round < 250; round++) { more = false; for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) { const c = k * NX + i; if (deep[c] === 255 && [c - 1, c + 1, c - NX, c + NX].some((n) => deep[n] === round - 1)) { deep[c] = round; more = true; } } }
  }
  /** 0 is open floor. More is further inside something. */
  depth(x: number, z: number): number {
    if (this.rocket && Math.abs(x) < 10.3 && Math.abs(z) < 1.25) return Math.max(1, Math.round((1.25 - Math.abs(z)) / CELL)); const i = this.at(x, z); return i < 0 ? 0 : this.deep?.[i] ?? 0;
  }
  /** One step. You slide along what you run into, and can always back out of it. */
  step(x: number, z: number, dx: number, dz: number): [number, number] {
    const far = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(far / 0.08)); for (let k = 0; k < n; k++) { const a = dx / n, b = dz / n, now = this.depth(x, z), ok = (p: number, q: number) => { const d = this.depth(p, q); return d === 0 || (now > 0 && d <= now); }; if (ok(x + a, z + b)) { x += a; z += b; } else if (ok(x + a, z)) x += a; else if (ok(x, z + b)) z += b; else break; } return [x, z];
  }
  /** The shortest way on foot, or null if there is none. Outside is open grass, so only the building needs searching. */
  path(from: [number, number], to: [number, number]): Way | null {
    const gate: [number, number] = [HALL.x1 + 3, 3.4], out = (p: [number, number]) => p[0] > gate[0]; if (out(from) && out(to)) return [from, to]; if (out(from)) { const way = this.path(gate, to); return way && [from, ...way]; } if (out(to)) { const way = this.path(from, gate); return way && [...way, to]; }
    const near = (p: [number, number]): number => { let best = -1, far = 1e9; const ci = Math.floor((p[0] - X0) / CELL), ck = Math.floor((p[1] - Z0) / CELL); for (let k = -7; k <= 7; k++) for (let i = -7; i <= 7; i++) { const a = ci + i, b = ck + k, d = i * i + k * k; if (a >= 0 && b >= 0 && a < NX && b < NZ && d < far && this.free(a, b)) { far = d; best = b * NX + a; } } return best; };
    const s = near(from), e = near(to); if (s < 0 || e < 0) return null; const cost = new Float32Array(NX * NZ).fill(1e9), back = new Int32Array(NX * NZ).fill(-1), shut = new Uint8Array(NX * NZ), ei = e % NX, ek = Math.floor(e / NX), guess = (c: number) => { const i = Math.abs((c % NX) - ei), k = Math.abs(Math.floor(c / NX) - ek); return Math.max(i, k) + 0.414 * Math.min(i, k); };
    // A heap of [score, square].
    const heap: [number, number][] = [], push = (v: [number, number]) => { let i = heap.push(v) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= v[0]) break; heap[i] = heap[p]; i = p; } heap[i] = v; }, pop = () => { const top = heap[0], v = heap.pop()!; if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= v[0]) break; heap[i] = heap[c]; i = c; } heap[i] = v; } return top[1]; };
    cost[s] = 0; push([guess(s), s]); while (heap.length) {
      const c = pop(); if (shut[c]) continue; shut[c] = 1; if (c === e) break; const i = c % NX, k = Math.floor(c / NX);
      for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) { if (!di && !dk) continue; const a = i + di, b = k + dk; if (a < 1 || b < 1 || a >= NX - 1 || b >= NZ - 1 || !this.free(a, b) || (di && dk && (!this.free(a, k) || !this.free(i, b)))) continue; const n = b * NX + a, edge = this.free(a + 1, b) && this.free(a - 1, b) && this.free(a, b + 1) && this.free(a, b - 1) ? 0 : 1.5, v = cost[c] + (di && dk ? 1.414 : 1) + edge; if (v < cost[n]) { cost[n] = v; back[n] = c; push([v + guess(n), n]); } }
    }
    if (e !== s && back[e] < 0) return null; const way: Way = []; for (let c = e; c >= 0; c = back[c]) way.push([X0 + ((c % NX) + 0.5) * CELL, Z0 + (Math.floor(c / NX) + 0.5) * CELL]); way.reverse(); return smooth([from, ...way, to], (a, b) => this.clear(a, b));
  }
  private free(i: number, k: number): boolean { return this.depth(X0 + (i + 0.5) * CELL, Z0 + (k + 0.5) * CELL) === 0; }
  private clear(a: [number, number], b: [number, number]): boolean { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1); for (let i = 1; i < n; i++) if (this.depth(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)) return false; return true; }
}
/** Cut the corners that can be cut. */
function smooth(way: Way, clear: (a: [number, number], b: [number, number]) => boolean): Way { const out: Way = [way[0]]; let i = 0; while (i < way.length - 1) { let j = Math.min(way.length - 1, i + 60); while (j > i + 1 && !clear(way[i], way[j])) j--; out.push(way[j]); i = j; } return out; }
export const long = (way: Way): number => way.reduce((s, p, i) => i ? s + Math.hypot(p[0] - way[i - 1][0], p[1] - way[i - 1][1]) : 0, 0);
