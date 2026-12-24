/**
 * A small finite element program for flat parts. It fills the outline with triangles, gives each a node in the middle of every
 * side (six-node, quadratic), and solves K·u = f in plane stress. Millimeters, newtons, megapascals.
 */
export type Dist = (x: number, y: number) => number;
export interface Mesh { x: Float64Array; y: Float64Array; /** Six nodes each: corners, then the sides 01, 12, 20. */ el: Int32Array; /** Sides on the outline: end, end, middle. */ rim: [number, number, number][] }
const noise = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/** Triangles with no point inside another's circle. Points are swept from left to right. */
export function delaunay(px: ArrayLike<number>, py: ArrayLike<number>): number[] {
  const n = px.length, order = Array.from({ length: n }, (_, i) => i).sort((a, b) => px[a] - px[b]), far = 1e5, X = [...Array.from(px), -far, far, 0], Y = [...Array.from(py), -far, -far, far];
  interface T { a: number; b: number; c: number; x: number; y: number; r: number }
  const ring = (a: number, b: number, c: number): T => { const bx = X[b] - X[a], by = Y[b] - Y[a], cx = X[c] - X[a], cy = Y[c] - Y[a], d = 2 * (bx * cy - by * cx) || 1e-30, B = bx * bx + by * by, C = cx * cx + cy * cy, ux = (cy * B - by * C) / d, uy = (bx * C - cx * B) / d; return { a, b, c, x: X[a] + ux, y: Y[a] + uy, r: ux * ux + uy * uy }; };
  let open: T[] = [ring(n, n + 1, n + 2)]; const done: T[] = [];
  for (const i of order) {
    const sides = new Map<number, [number, number]>(), keep: T[] = [], flip = (a: number, b: number) => { const k = a < b ? a * (n + 3) + b : b * (n + 3) + a; if (sides.has(k)) sides.delete(k); else sides.set(k, [a, b]); };
    for (const t of open) { const dx = X[i] - t.x, dy = Y[i] - t.y; if (dx > 0 && dx * dx > t.r) { done.push(t); continue; } if (dx * dx + dy * dy < t.r * (1 - 1e-12)) { flip(t.a, t.b); flip(t.b, t.c); flip(t.c, t.a); } else keep.push(t); }
    for (const [a, b] of sides.values()) keep.push(ring(a, b, i)); open = keep;
  }
  return [...done, ...open].flatMap((t) => t.a < n && t.b < n && t.c < n ? [t.a, t.b, t.c] : []);
}

/** Points that push each other apart until they sit at the spacing asked for, then stop at the outline (after Persson and Strang). */
export function* filling(inside: Dist, spacing: Dist, least: number, box: [number, number, number, number], corners: [number, number][]): Generator<number, Mesh> {
  let px: number[] = corners.map((c) => c[0]), py: number[] = corners.map((c) => c[1]); const held = corners.length, [x0, y0, x1, y1] = box; let k = 0;
  for (let j = 0, y = y0; y <= y1; j++, y += least * 0.866) for (let x = x0 + (j % 2 ? least / 2 : 0); x <= x1; x += least) { k++; if (inside(x, y) < 0.001 * least && noise(k) < (least / spacing(x, y)) ** 2 && corners.every((c) => Math.hypot(c[0] - x, c[1] - y) > 0.5 * least)) { px.push(x + (noise(k + 0.3) - 0.5) * least * 1e-3); py.push(y + (noise(k + 0.7) - 0.5) * least * 1e-3); } }
  const slope = (x: number, y: number): [number, number, number] => { const d = inside(x, y), e = 1e-4 * least, gx = (inside(x + e, y) - d) / e, gy = (inside(x, y + e) - d) / e; return [d, gx, gy]; };
  const cut = () => { const t = delaunay(px, py), out: number[] = []; for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [t[i], t[i + 1], t[i + 2]]; if (inside((px[a] + px[b] + px[c]) / 3, (py[a] + py[b] + py[c]) / 3) < -0.02 * least) out.push(a, b, c); } return out; };
  const pairs = (t: number[]) => { const s = new Set<number>(), n = px.length; for (let i = 0; i < t.length; i += 3) for (const [a, b] of [[t[i], t[i + 1]], [t[i + 1], t[i + 2]], [t[i + 2], t[i]]]) s.add(Math.min(a, b) * n + Math.max(a, b)); return [...s].map((v) => [Math.floor(v / n), v % n] as const); };
  let bars = pairs(cut());
  // Where points crowd, drop one. Crowding is what makes thin triangles, and thin triangles give false stress.
  const thin = () => { const gone = new Set<number>(); for (let i = held; i < px.length; i++) for (let k = 0; k < held; k++) if (Math.hypot(px[i] - px[k], py[i] - py[k]) < 0.45 * spacing(px[k], py[k])) gone.add(i); for (const [a, b] of bars) if (!gone.has(a) && !gone.has(b) && Math.hypot(px[a] - px[b], py[a] - py[b]) < 0.62 * spacing((px[a] + px[b]) / 2, (py[a] + py[b]) / 2)) { const c = Math.max(a, b); if (c >= held) gone.add(c); } if (gone.size) { px = px.filter((_, i) => !gone.has(i)); py = py.filter((_, i) => !gone.has(i)); } };
  for (let it = 0; it < 90; it++) {
    yield 1;
    if (it % 20 === 19) { thin(); bars = pairs(cut()); } else if (it && it % 5 === 0) bars = pairs(cut()); const n = px.length, fx = new Float64Array(n), fy = new Float64Array(n); let L2 = 0, H2 = 0; const len = bars.map(([a, b]) => { const l = Math.hypot(px[a] - px[b], py[a] - py[b]), h = spacing((px[a] + px[b]) / 2, (py[a] + py[b]) / 2); L2 += l * l; H2 += h * h; return [l, h]; }), scale = 1.2 * Math.sqrt(L2 / H2);
    bars.forEach(([a, b], i) => { const [l, h] = len[i], f = Math.max(h * scale - l, 0) / l, dx = f * (px[a] - px[b]), dy = f * (py[a] - py[b]); fx[a] += dx; fy[a] += dy; fx[b] -= dx; fy[b] -= dy; });
    for (let i = held; i < n; i++) { px[i] += 0.2 * fx[i]; py[i] += 0.2 * fy[i]; const [d, gx, gy] = slope(px[i], py[i]); if (d > 0) { const g = gx * gx + gy * gy || 1; px[i] -= (d * gx) / g; py[i] -= (d * gy) / g; } }
  }
  // Last, let every inside point drift to the middle of the triangles around it.
  for (let it = 0; it < 14; it++) { yield 1; if (it === 5) { bars = pairs(cut()); thin(); } const t = cut(), n = px.length, w = new Float64Array(n), sx = new Float64Array(n), sy = new Float64Array(n); for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [t[i], t[i + 1], t[i + 2]], cx = (px[a] + px[b] + px[c]) / 3, cy = (py[a] + py[b] + py[c]) / 3, k = Math.abs((px[b] - px[a]) * (py[c] - py[a]) - (px[c] - px[a]) * (py[b] - py[a])) / spacing(cx, cy) ** 3; for (const v of [a, b, c]) { w[v] += k; sx[v] += k * cx; sy[v] += k * cy; } } for (let i = held; i < n; i++) if (w[i] && inside(px[i], py[i]) < -0.08 * spacing(px[i], py[i])) { px[i] = sx[i] / w[i]; py[i] = sy[i] / w[i]; } }
  thin(); const t = cut(), edge = px.map((x, i) => inside(x, py[i]) > -0.02 * least), good: number[] = []; for (let i = 0; i < t.length; i += 3) { let [a, b, c] = [t[i], t[i + 1], t[i + 2]]; const area = (px[b] - px[a]) * (py[c] - py[a]) - (px[c] - px[a]) * (py[b] - py[a]), l = Math.max(Math.hypot(px[a] - px[b], py[a] - py[b]), Math.hypot(px[c] - px[b], py[c] - py[b]), Math.hypot(px[a] - px[c], py[a] - py[c])); if (Math.abs(area) < 1e-9 || (edge[a] && edge[b] && edge[c] && Math.abs(area) < 0.1 * l * l)) continue; if (area < 0) [b, c] = [c, b]; good.push(a, b, c); }
  // Drop points nothing uses, then put a node in the middle of every side.
  const name = new Map<number, number>(), X: number[] = [], Y: number[] = [], id = (i: number) => { let v = name.get(i); if (v === undefined) { v = X.length; name.set(i, v); X.push(px[i]); Y.push(py[i]); } return v; }, tri = good.map(id), corner = X.length, mids = new Map<number, [number, number, number, number]>(), el = new Int32Array(tri.length * 2);
  for (let i = 0; i < tri.length; i += 3) { const v = [tri[i], tri[i + 1], tri[i + 2]]; for (let s = 0; s < 3; s++) { el[i * 2 + s] = v[s]; const a = v[s], b = v[(s + 1) % 3], key = Math.min(a, b) * corner + Math.max(a, b); let m = mids.get(key); if (!m) { m = [X.length, 0, a, b]; mids.set(key, m); X.push((X[a] + X[b]) / 2); Y.push((Y[a] + Y[b]) / 2); } m[1]++; el[i * 2 + 3 + s] = m[0]; } }
  const rim: Mesh['rim'] = []; for (const [m, uses, a, b] of mids.values()) if (uses === 1) { rim.push([a, b, m]); const [d, gx, gy] = slope(X[m], Y[m]), l = Math.hypot(X[a] - X[b], Y[a] - Y[b]); if (Math.abs(d) < 0.12 * l) { const g = gx * gx + gy * gy || 1; X[m] -= (d * gx) / g; Y[m] -= (d * gy) / g; } }
  return { x: Float64Array.from(X), y: Float64Array.from(Y), el, rim };
}

export const fill = (...a: Parameters<typeof filling>): Mesh => finish(filling(...a));

export interface Answer { u: Float64Array; /** Von Mises stress at each node, MPa. */ s: Float64Array; /** What the supports push back with, N. */ back: [number, number]; rounds: number; loose: boolean }
const N6 = (a: number, b: number) => { const c = 1 - a - b; return { da: [4 * c * -1 + 1, 4 * a - 1, 0, 4 * (c - a), 4 * b, -4 * b], db: [4 * c * -1 + 1, 0, 4 * b - 1, -4 * a, 4 * a, 4 * (c - b)] }; };
/** Strain from movement at one place in one triangle, and the size of that place. */
function bend(m: Mesh, e: number, a: number, b: number): { gx: number[]; gy: number[]; J: number } {
  const { da, db } = N6(a, b); let xa = 0, xb = 0, ya = 0, yb = 0; for (let i = 0; i < 6; i++) { const n = m.el[e * 6 + i]; xa += da[i] * m.x[n]; xb += db[i] * m.x[n]; ya += da[i] * m.y[n]; yb += db[i] * m.y[n]; }
  const J = xa * yb - xb * ya; return { gx: da.map((d, i) => (d * yb - db[i] * ya) / J), gy: da.map((d, i) => (db[i] * xa - d * xb) / J), J };
}
/** Solve it, a slice at a time, so the picture keeps moving. Yields how far the answer still is from balance. */
export function* solve(m: Mesh, E: number, nu: number, thick: number, held: Uint8Array, f: Float64Array): Generator<number, Answer> {
  const count = m.el.length / 6, dof = m.x.length * 2, K = new Float64Array(count * 144), diag = new Float64Array(dof), D = E / (1 - nu * nu), G = (E / (1 + nu)) / 2, spots = [[1 / 6, 1 / 6], [2 / 3, 1 / 6], [1 / 6, 2 / 3]];
  for (let e = 0; e < count; e++) for (const [a, b] of spots) {
    const { gx, gy, J } = bend(m, e, a, b), w = (Math.abs(J) * thick) / 6;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const o = e * 144 + i * 24 + j * 2; K[o] += w * (D * gx[i] * gx[j] + G * gy[i] * gy[j]); K[o + 1] += w * (D * nu * gx[i] * gy[j] + G * gy[i] * gx[j]); K[o + 12] += w * (D * nu * gy[i] * gx[j] + G * gx[i] * gy[j]); K[o + 13] += w * (D * gy[i] * gy[j] + G * gx[i] * gx[j]); }
  }
  for (let e = 0; e < count; e++) for (let i = 0; i < 12; i++) diag[m.el[e * 6 + (i >> 1)] * 2 + (i & 1)] += K[e * 144 + i * 13];
  const v = new Float64Array(12), times = (p: Float64Array, out: Float64Array) => { out.fill(0); for (let e = 0; e < count; e++) { for (let i = 0; i < 6; i++) { const n = m.el[e * 6 + i] * 2; v[i * 2] = p[n]; v[i * 2 + 1] = p[n + 1]; } for (let i = 0; i < 12; i++) { let s = 0; const o = e * 144 + i * 12; for (let j = 0; j < 12; j++) s += K[o + j] * v[j]; out[m.el[e * 6 + (i >> 1)] * 2 + (i & 1)] += s; } } };
  // Conjugate gradients. A held node never moves, so its line drops out.
  const u = new Float64Array(dof), r = new Float64Array(dof), z = new Float64Array(dof), p = new Float64Array(dof), q = new Float64Array(dof); let rz = 0, r0 = 0; for (let i = 0; i < dof; i++) if (!held[i]) { r[i] = f[i]; z[i] = p[i] = r[i] / diag[i]; rz += r[i] * z[i]; r0 += r[i] * r[i]; }
  let n = 0, left = 1; const most = 6000; for (; n < most && left > 1e-7; n++) { times(p, q); let pq = 0; for (let i = 0; i < dof; i++) { if (held[i]) q[i] = 0; pq += p[i] * q[i]; } if (!(pq > 0)) break; const a = rz / pq; let next = 0, rr = 0; for (let i = 0; i < dof; i++) if (!held[i]) { u[i] += a * p[i]; r[i] -= a * q[i]; z[i] = r[i] / diag[i]; next += r[i] * z[i]; rr += r[i] * r[i]; } left = Math.sqrt(rr / r0); const beta = next / rz; rz = next; for (let i = 0; i < dof; i++) p[i] = z[i] + beta * p[i]; if (n % 24 === 23) yield left; }
  let big = 0; for (const d of u) big = Math.max(big, Math.abs(d)); const loose = !(left < 1e-5) || big > 50; times(u, q); const back: [number, number] = [0, 0]; for (let i = 0; i < dof; i++) if (held[i]) back[i & 1] += q[i] - f[i];
  const s = new Float64Array(m.x.length), hits = new Float64Array(m.x.length), tensor = new Float64Array(m.x.length * 3), at = [[0, 0], [1, 0], [0, 1], [0.5, 0], [0.5, 0.5], [0, 0.5]], t = new Float64Array(9);
  // Stress is most true at the three inner points. Read it there, carry it out to the nodes in a straight line, and average.
  for (let e = 0; e < count; e++) { spots.forEach(([a, b], k) => { const { gx, gy } = bend(m, e, a, b); let ex = 0, ey = 0, g = 0; for (let i = 0; i < 6; i++) { const j = m.el[e * 6 + i] * 2; ex += gx[i] * u[j]; ey += gy[i] * u[j + 1]; g += gy[i] * u[j] + gx[i] * u[j + 1]; } t[k * 3] = D * (ex + nu * ey); t[k * 3 + 1] = D * (ey + nu * ex); t[k * 3 + 2] = G * g; });
    at.forEach(([a, b], k) => { const w1 = 2 * a - 1 / 3, w2 = 2 * b - 1 / 3, w0 = 1 - w1 - w2, node = m.el[e * 6 + k]; for (let c = 0; c < 3; c++) tensor[node * 3 + c] += w0 * t[c] + w1 * t[3 + c] + w2 * t[6 + c]; hits[node]++; }); }
  for (let i = 0; i < s.length; i++) { const h = hits[i] || 1, a = tensor[i * 3] / h, b = tensor[i * 3 + 1] / h, c = tensor[i * 3 + 2] / h; s[i] = Math.sqrt(a * a - a * b + b * b + 3 * c * c); }
  return { u, s, back, rounds: n, loose };
}
/** Spread a force over part of the outline, as a tight pin does: most where it presses straight on. */
export function press(m: Mesh, on: (x: number, y: number) => boolean, cx: number, cy: number, fx: number, fy: number): Float64Array {
  const f = new Float64Array(m.x.length * 2), size = Math.hypot(fx, fy) || 1; let sum = 0; const w = new Float64Array(m.x.length);
  for (const [a, b, c] of m.rim) { if (!on(m.x[c], m.y[c])) continue; const l = Math.hypot(m.x[a] - m.x[b], m.y[a] - m.y[b]); for (const [n, k] of [[a, 1], [b, 1], [c, 4]] as const) { const d = Math.hypot(m.x[n] - cx, m.y[n] - cy) || 1, push = Math.max(0, ((m.x[n] - cx) * fx + (m.y[n] - cy) * fy) / (d * size)); w[n] += (k / 6) * l * push; } }
  for (const v of w) sum += v; for (let i = 0; i < w.length; i++) { f[i * 2] = (fx * w[i]) / (sum || 1); f[i * 2 + 1] = (fy * w[i]) / (sum || 1); } return f;
}
export const finish = <T>(g: Generator<unknown, T>): T => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
