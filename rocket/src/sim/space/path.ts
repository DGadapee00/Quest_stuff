/** Earth, Moon and one small ship, in the Moon's orbital plane. The Earth sits still at the center and the Moon goes round it in a circle. */
export const MU_E = 3.986004418e14, MU_M = 4.9028e12, RE = 6371e3, RM = 1737.4e3, MOON = 384.4e6, G0 = 9.80665, DAY = 86400;
export const PARK = 300e3, SOI = 66.1e6;
export const OMEGA = Math.sqrt((MU_E + MU_M) / MOON ** 3);
export type V2 = [number, number];
export interface Point { t: number; x: number; y: number }
export interface State { t: number; x: number; y: number; vx: number; vy: number }
export interface Trip { points: Point[]; end: State; /** Height above the Moon at the closest point, m. Negative: it hit. */ near: number; /** Speed past the Moon there. */ speed: number; hit: 'moon' | 'earth' | null; /** Never came near the Moon. */ missed: boolean }
export const moonAt = (t: number): V2 => [MOON * Math.cos(OMEGA * t), MOON * Math.sin(OMEGA * t)];
export const circular = (mu: number, r: number): number => Math.sqrt(mu / r);

function pull(t: number, x: number, y: number): V2 {
  const r3 = Math.hypot(x, y) ** 3, [mx, my] = moonAt(t), dx = x - mx, dy = y - my, d3 = Math.hypot(dx, dy) ** 3;
  // The last term is there because the Moon pulls on the Earth too.
  return [-MU_E * x / r3 - MU_M * (dx / d3 + mx / MOON ** 3), -MU_E * y / r3 - MU_M * (dy / d3 + my / MOON ** 3)];
}
/** Leave the 300 km parking orbit. `lead` is how far ahead the Moon is, in degrees. `dv` in m/s. */
export function depart(lead: number, dv: number): State {
  const a = (-lead * Math.PI) / 180, r = RE + PARK, v = circular(MU_E, r) + dv;
  return { t: 0, x: r * Math.cos(a), y: r * Math.sin(a), vx: -v * Math.sin(a), vy: v * Math.cos(a) };
}
/** Coast to the closest point to the Moon, or `until`. Fourth-order Runge-Kutta, with short steps where the pull is strong. */
export function coast(from: State, until = 12 * DAY): Trip {
  let { t, x, y, vx, vy } = from; const points: Point[] = [{ t, x, y }]; let was = Infinity, out = 0;
  const done = (o: Partial<Trip>): Trip => { points.push({ t, x, y }); return { points, end: { t, x, y, vx, vy }, near: Infinity, speed: 0, hit: null, missed: true, ...o }; };
  for (let n = 0; n < 60000 && t < until; n++) {
    const [mx, my] = moonAt(t), re = Math.hypot(x, y), dx = x - mx, dy = y - my, rm = Math.hypot(dx, dy);
    if (re < RE + 60e3) return done({ hit: 'earth' });
    const ux = vx + OMEGA * my, uy = vy - OMEGA * mx;
    // How low it would have gone, had the ground not been there.
    if (rm < RM) { const h = dx * uy - dy * ux, e = (ux * ux + uy * uy) / 2 - MU_M / rm; return done({ hit: 'moon', near: Math.min(-1, h * h / (MU_M * (1 + Math.sqrt(Math.max(0, 1 + (2 * e * h * h) / MU_M ** 2)))) - RM), speed: Math.hypot(ux, uy), missed: false }); }
    if (rm < SOI && dx * ux + dy * uy >= 0 && was < Infinity) return done({ near: rm - RM, speed: Math.hypot(ux, uy), missed: false });
    was = rm;
    const h = Math.min(900, until - t, 0.025 * Math.min(Math.sqrt(re ** 3 / MU_E), Math.sqrt(rm ** 3 / MU_M)));
    const [a1, b1] = pull(t, x, y), [a2, b2] = pull(t + h / 2, x + vx * h / 2, y + vy * h / 2), [a3, b3] = pull(t + h / 2, x + vx * h / 2 + a1 * h * h / 4, y + vy * h / 2 + b1 * h * h / 4), [a4, b4] = pull(t + h, x + vx * h + a2 * h * h / 2, y + vy * h + b2 * h * h / 2);
    x += vx * h + (a1 + a2 + a3) * h * h / 6; y += vy * h + (b1 + b2 + b3) * h * h / 6; vx += (a1 + 2 * a2 + 2 * a3 + a4) * h / 6; vy += (b1 + 2 * b2 + 2 * b3 + b4) * h / 6; t += h;
    if (t - out > Math.max(20, h * 2.5)) { points.push({ t, x, y }); out = t; }
  }
  return done({});
}
/** A small push along the way it is going, and one to the left of it. m/s. */
export function trim(s: State, along: number, left: number): State { const v = Math.hypot(s.vx, s.vy), [a, b] = [s.vx / v, s.vy / v]; return { ...s, vx: s.vx + a * along - b * left, vy: s.vy + b * along + a * left }; }

/** Raising an orbit from the 300 km park: two burns. The second also turns the orbit by `turn` degrees. */
export function raise(height: number, turn = 0): V2 {
  const a = RE + PARK, b = RE + height, sum = a + b, at = circular(MU_E, b) * Math.sqrt((2 * a) / sum), want = circular(MU_E, b);
  return [circular(MU_E, a) * (Math.sqrt((2 * b) / sum) - 1), Math.sqrt(at * at + want * want - 2 * at * want * Math.cos((turn * Math.PI) / 180))];
}
/** How high a first burn of `dv` takes you, m above the ground. */
export function reach(dv: number): number { const r = RE + PARK, v = circular(MU_E, r) + dv, e = (v * v) / 2 - MU_E / r; return e >= 0 ? Infinity : -MU_E / e - r - RE; }
export const rocketDv = (isp: number, full: number, empty: number): number => isp * G0 * Math.log(full / empty);
