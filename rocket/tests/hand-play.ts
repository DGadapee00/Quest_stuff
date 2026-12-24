import { CELLS, CUPS, Evacuate, Chill, Press, SEAT, Springs, Steer, TRAY, Tap, Wrench, type Work } from '../src/sim/shop/handwork';
import type { Hand, Op } from '../src/sim/shop/process';

const until = (w: Work, done: () => boolean, most = 300) => { for (let t = 0; t < most && !done(); t += 0.05) w.tick!(0.05); };
/** A careful person at each job, who only knows what the screen and the ears say. */
export const PLAY: { [k: string]: (w: any) => void } = {
  bolts: (w: Wrench) => { const pull = () => { while (!w.pull(0.02) && w.bolts[w.bolt] >= 0); }; for (const c of [0, 1, 2, 2, 2, 2, 2]) { w.click = c; for (const b of [0, 4, 2, 6, 1, 5, 3, 7]) { w.choose(b); pull(); } } },
  press: (w: Press) => { while (w.force < 700) { w.pull(0.5); w.tick(0.05); if (w.depth > SEAT + 1) break; } },
  watch: (w: Evacuate | Chill) => { w.open = true; if (w instanceof Chill) { const clear = () => w.rows()[1][1] === 'Clear liquid' || w.rows()[1][1] === 'Quiet'; until(w, clear); until(w, () => false, 1); return; } until(w, () => false, 25); w.open = false; until(w, () => w.shut >= 10); },
  tap: (w: Tap) => { const low: number[] = []; for (let i = 0; i < CELLS; i++) low.push(w.knock(i)); low.forEach((hz, i) => { if (hz < 300) { w.last = i; w.mark(); } }); },
  springs: (w: Springs) => { for (let i = 0; i < TRAY; i++) { w.weigh(i); w.lift(i); } const by = [...w.known].sort((a, b) => a[1] - b[1]).map(([i]) => i), used = new Set<number>(); let c = 0; const near = by.slice(1).map((b, i) => [w.known.get(b)! - w.known.get(by[i])!, by[i], b]).sort((a, b) => a[0] - b[0]); for (const [, a, b] of near) if (c < CUPS / 2 && !used.has(a) && !used.has(b)) { used.add(a).add(b); w.seat(a, c); w.seat(b, c + 4); c++; } const left = by.filter((i) => !used.has(i)); while (c < CUPS / 2) { w.seat(left.shift()!, c); w.seat(left.shift()!, c + 4); c++; } },
  steer: (w: Steer) => { w.stick(5, 0); until(w, () => false, 2); },
};
export function played(op: Op, n: Parameters<NonNullable<Op['job']>>[0], k: Parameters<NonNullable<Op['job']>>[1], luck: (n: number) => number, meddle?: (w: any) => void): Hand {
  const w = op.job!(n, k, luck); (meddle ?? PLAY[op.hand!])(w); return { cover: 1, pace: 0, steady: 1, map: w.map?.(), got: w.got() };
}
