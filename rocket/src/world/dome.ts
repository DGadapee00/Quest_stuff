/** The shape of a disk on the spinning lathe, and where the roller sits on it. A place on the disk is `s`, 0 in the middle to 1 at the rim. Lengths are meters: how far out along the spindle, then how far from its middle. */
export type Spot = [x: number, r: number];
const LEAN = 0.35;
/** The metal with nothing pushing: on the form as far as it is laid, straight on from there. */
function free(s: number, laid: number): Spot {
  const t = Math.min(s, laid) * 1.5, x = 0.285 * Math.cos(t), r = 0.462 * Math.sin(t); if (s <= laid) return [x, r];
  const over = (s - laid) * 0.62, tx = -0.285 * Math.sin(t), tr = 0.462 * Math.cos(t), l = Math.hypot(tx, tr); return [x + (tx / l) * over * 0.6, r + (tr / l) * over];
}
/** The metal with the roller at `out`, pushing with `push` of its strength. It gives toward the form under the roller, and the rim outside comes along. */
export function dome(s: number, laid: number, out: number, push: number): Spot {
  const p = free(s, laid); if (s <= laid || out <= laid || push <= 0) return p; const u = Math.min(s, out), a = free(u, laid), b = free(u, 1), k = LEAN * Math.min(1, push); return [p[0] + (b[0] - a[0]) * k, p[1] + (b[1] - a[1]) * k];
}
/** The middle of the roller. It stands 15 mm off, and comes down over the first few percent of the lever, not all at once. */
export function rolling(laid: number, out: number, push: number): Spot {
  const s = Math.max(0.04, out), [x, r] = dome(s, laid, s, push), a = dome(s - 0.03, laid, s, push), b = dome(s + 0.03, laid, s, push), l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, nr = (a[0] - b[0]) / l;
  const down = Math.max(0, Math.min(1, push / 0.05)), off = 0.05 * Math.abs(nx) + 0.022 + 0.015 * (1 - down * down * (3 - 2 * down)); return [x + nx * off, r + nr * off];
}
