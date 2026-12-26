import { inTolerance, part } from './catalog';
import type { Lathe } from './lathe';
import { CIRCLE, HOLES, THICK, THROUGH, TOP, type Mill } from './mill';

/** The same someone at your shoulder, for the lathe and the mill. Those have handwheels and a screen with buttons, so it points at one or the other. */
export interface Point<W extends string> { say: string; /** The wheel to turn. */ wheel?: W; /** Up or down on its readout. */ way?: 1 | -1; /** Where the readout should stop. */ to?: number; /** How near is near enough. */ near?: number; /** How fast is safe, in inches a second. */ most?: number; /** Or the button to press, and which one if two say the same. */ press?: string; nth?: number }
const wait = (say: string): Point<never> => ({ say }), press = (label: string, say: string, nth = 0): Point<never> => ({ press: label, nth, say });
const n3 = (v: number): string => v.toFixed(3);

type LW = 'x' | 'z' | 'turn';
interface Cut { feature: string; name: string; rpm: number; /** First a light cut to measure. */ skim: number; stop: number; size: number; end: number; out: number; home: number }
const CUTS: Cut[] = [{ feature: 'od', name: 'Outside diameter', rpm: 1000, skim: 2.02, stop: 0.36, size: 2, end: -0.06, out: 2.05, home: 0.56 }, { feature: 'hub', name: 'Hub diameter', rpm: 2200, skim: 0.905, stop: 0.82, size: 0.875, end: 0.55, out: 0.94, home: 1.03 }];
const NAMES = ['Outside diameter', 'Hub diameter', 'Thickness', 'Seal groove depth'], FEATURES = ['od', 'hub', 'thickness', 'groove'];
export class LatheCoach {
  private phase = 0; private step = -1; private best = -1; private there = false; private at = 0; private seen = 0; private last = 0; private true_ = false; private passes = 0; private power = false; private skim = 0; /** The hub is only finished once the face beside it is cut, so each of these says its own cuts are made. */ private hubbed = false; private faced = false;
  reset(): void { this.phase = 0; this.step = -1; this.best = -1; this.seen = 0; this.true_ = this.hubbed = this.faced = false; }
  /** `step` is the row that is set up, and `power` whether the slide is feeding by itself. */
  cue(l: Lathe, step: number, power: boolean): Point<LW> {
    if (l.broken) { this.phase = 0; return press('Fit a new insert', 'The insert is broken. Fit a new one.'); }
    if (!l.touched && !l.running && !this.true_) return this.center(l);
    const now = l.calipers() as Record<string, number>, spec = part('loxFlange').features, ok = (i: number) => inTolerance(spec.find((f) => f.id === FEATURES[i])!, now[FEATURES[i]]), fine = (i: number) => i === 1 ? ok(1) || (this.hubbed && !this.faced) : i === 2 ? ok(2) && (this.faced || ok(1)) : ok(i);
    if (ok(0) && ok(1) && ok(2) && ok(3)) return l.running ? press('Stop spindle', 'All four sizes are good. Stop the spindle.') : press('To the mill', 'It is finished here. Take it to the mill for its holes.');
    if (now.od < 3.99 || (now.hub < 1.745 && step !== 0) || now.thickness < 0.49 || now.groove > 0.103) return press('New blank', 'It is too small now, and metal cannot be put back. Take a new blank.');
    if (step !== this.step) { this.step = step; this.phase = 0; this.passes = 0; this.skim = 0; } const todo = [0, 1, 2, 3].find((i) => !fine(i))!;
    if (step !== todo) return press('Set up', `${step < todo ? 'That size is good. ' : ''}Set up for the ${NAMES[todo].toLowerCase()}.`, todo);
    if (!l.coolant) return press('Coolant', 'Coolant on, or the part grows warm and measures wrong.'); const rpm = CUTS[step]?.rpm ?? 1000; if (l.rpm !== rpm) return press(String(rpm), `${rpm.toLocaleString('en-US')} rpm for this one.`); if (!l.running) return press('Start spindle', 'Start the spindle.');
    const was = this.power; this.power = power; if (power) return wait('It feeds by itself. Watch the load.'); const { x, z } = l.dial, go = (wheel: 'x' | 'z', to: number, near: number, say: string, most?: number): Point<LW> | null => { const d = to - (wheel === 'x' ? x : z); return Math.abs(d) <= near ? null : { wheel, way: d > 0 ? 1 : -1, to, near, say, ...(most ? { most } : {}) }; };
    const next = (p: number): Point<LW> => { this.phase = p; return this.cue(l, step, power); };
    if (step < 2) {
      const c = CUTS[step];
      if (this.phase === 0) return go('x', c.skim - this.skim, 0.0015, `Turn X in to ${n3(c.skim - this.skim)}. The first cut is a light one.`) ?? next(1);
      if (this.phase === 1) { const q = z > c.stop + 0.004 ? go('z', c.stop, 0.004, 'Turn Z to the left, slowly. Shave a little off, then stop with the tool still on the metal.', 0.06) : null; if (q) return q; if (!l.rests().x) { this.skim += 0.012; return next(7); } return next(2); }
      if (this.phase === 7) return go('x', c.out, 0.006, 'It cut only air. Back out.') ?? next(8); if (this.phase === 8) return go('z', c.home, 0.02, 'And back to the right.') ?? next(0);
      if (this.phase === 2) { this.phase = 3; this.passes = 0; return press('Measure and set', 'Do not move. Measure what you cut, so the readout tells the truth.'); }
      if (this.phase === 3) { if (Math.abs(l.dial.x - l.x) > 0.0005 && l.rests().x) return press('Measure and set', 'Do not move. Measure what you cut, so the readout tells the truth.'); return next(4); }
      if (this.phase === 4) return go('x', c.out, 0.006, 'Back X out first, so the tool does not drag a line.') ?? next(5); if (this.phase === 5) return go('z', c.home, 0.02, 'Now Z back to the right.') ?? next(6);
      if (this.phase === 6) return go('x', c.size, 0.0006, `X in to ${n3(c.size)}. That is the finished size.`) ?? next(9);
      if (z > c.end + 0.01) return was ? wait('It feeds by itself.') : press('Power feed', this.passes ? 'Once more along the same line. The tool bends away a little, and this takes the rest.' : 'Power feed. It is steadier than a hand, and it stops by itself.'); if (++this.passes > 1 && step === 1) { this.hubbed = true; this.faced = false; } return next(4);
    }
    if (step === 2) {
      if (this.phase === 0) return go('z', 0.515, 0.001, 'Turn Z to 0.515.') ?? next(1); if (this.phase === 1) { const q = x > 1.904 ? go('x', 1.9, 0.004, 'X in, slowly, to 1.900. Just a shaving off the face.', 0.05) : null; return q ?? next(2); }
      if (this.phase === 2) { this.phase = 3; return press('Measure and set', 'Stay there, and measure.'); } if (this.phase === 3) { if (Math.abs(l.dial.z - l.z) > 0.0005 && l.rests().z) return press('Measure and set', 'Stay there, and measure.'); return next(4); }
      if (this.phase === 4) return go('x', 2.08, 0.02, 'Back X right out.') ?? next(5); if (this.phase === 5) return go('z', 0.5, 0.0008, 'Z to 0.500. That is the thickness.') ?? next(6);
      if (this.phase === 7) return go('z', 0.575, 0.008, 'Now Z a little to the right, along the hub. It takes off the thin ring the last tool left.', 0.05) ?? ((this.faced = true), (this.phase = 4), this.cue(l, step, power)); return go('x', 0.8758, 0.0007, 'X in slowly, all the way to 0.876. Stop just as it meets the hub.', x > 0.9 ? 0.1 : 0.01) ?? next(7);
    }
    if (this.phase === 0) { if (z < 0.055) return was ? wait('It feeds by itself.') : press('Power feed', 'Power feed. It stops at 0.060, short of the size.'); return next(1); }
    if (this.phase === 1) { this.phase = 2; return press('Measure and set', 'Measure the groove. This tool has never been set.'); } if (this.phase === 2) { if (Math.abs(l.dial.z - l.z) > 0.0005 && l.rests().z) return press('Measure and set', 'Measure the groove. This tool has never been set.'); return next(3); }
    return go('z', 0.1, 0.0008, 'Now Z to the right, very slowly, to 0.100.', 0.01) ?? next(0);
  }
  /** Find the high spot, tap it down, and look again. */
  private center(l: Lathe): Point<LW> {
    const { needle: n, spin } = l; if (this.best < -0.5) { this.best = n; this.at = spin; this.last = spin; this.seen = 0; }
    this.seen += Math.abs(spin - this.last); this.last = spin; if (n > this.best) { this.best = n; this.at = spin; }
    if (this.seen < 6.5) return { wheel: 'turn', way: 1, say: 'Turn the third wheel right round, and watch the needle of the gauge.' };
    if (this.best < 0.0006) { this.true_ = true; return wait('It runs true.'); } const off = (((this.at - spin) % 6.2832) + 9.4248) % 6.2832 - 3.1416;
    if (Math.abs(off) < 0.15) this.there = true; if (Math.abs(off) > 0.4) this.there = false;
    if (!this.there) return { wheel: 'turn', way: off > 0 ? 1 : -1, ...(Math.abs(off) < 1.2 ? { most: 0.4 } : {}), say: `Back to the high spot, where the needle reads ${(this.best * 1000).toFixed(1)}.` };
    if (n > 0.0028) return press('Hit it', 'This is the high spot. Hit it.'); if (n > 0.0004) return press('Tap lightly', 'Now light taps, until the needle is near zero.'); this.best = -1; return wait('Good. Look again.');
  }
}

type MW = 'x' | 'y' | 'z';
/** Where the six holes go, from the middle. */
const SPOT = Array.from({ length: HOLES }, (_, k): [number, number] => [CIRCLE * Math.cos((k * Math.PI * 2) / HOLES), CIRCLE * Math.sin((k * Math.PI * 2) / HOLES)]);
export class MillCoach {
  private phase = 0; private hole = 0; private lift = false; private back = false;
  reset(): void { this.phase = this.hole = 0; this.lift = this.back = false; }
  cue(m: Mill): Point<MW> {
    if (m.broken) return press('Scrap it', `${m.broken} This one is lost.`); const { x, y } = m.read, next = (): Point<MW> => { this.phase++; return this.cue(m); };
    const go = (wheel: 'x' | 'y', to: number, near: number, say: string): Point<MW> | null => { const d = to - (wheel === 'x' ? x : y); return Math.abs(d) <= near ? null : { wheel, way: d > 0 ? 1 : -1, to, near, say }; };
    const up = (say = 'Lift the quill clear.'): Point<MW> | null => m.z > 0.015 ? { wheel: 'z', way: -1, to: 0, near: 0.01, say } : null, down = (to: number, say: string, most?: number): Point<MW> | null => m.z < to ? { wheel: 'z', way: 1, to: to + 0.02, near: 0.02, say, ...(most ? { most } : {}) } : null;
    if (m.rpm !== 900) return press('900', '900 rpm.'); if (!m.running) return press('Start spindle', 'Start the spindle.');
    if (this.phase < 14) {
      if (m.bit !== 'finder') return up() ?? press('Edge finder', 'Fit the edge finder.'); const axis = this.phase < 7 ? 'x' : 'y', A = axis.toUpperCase(), nth = axis === 'x' ? 0 : 1, k = this.phase % 7, way = k < 3 ? 1 : -1;
      if (k === 0) { if (this.phase === 7) { const q = go('x', 0, 0.02, 'X back to 0, the middle you just found.') ?? go('y', -2.9, 0.05, 'Now the same for Y. Move clear of the near edge, to −2.900.'); if (q) return up() ?? q; } return down(0.48, `Lower the finder beside the flange, not onto it.`) ?? next(); }
      if (k === 1 || k === 4) {
        const f = m.finder; if (f === 'dead true') { this.back = false; return next(); } if (f === 'kicked over') this.back = true; if (this.back && m.gap > 0.006) this.back = false;
        if (this.back) return { wheel: axis, way: -way as 1 | -1, say: 'Too far. Back off until it wobbles, and come in again.', most: 0.02 };
        return { wheel: axis, way, say: m.gap > 0.12 ? `Turn ${A} toward the flange.` : m.gap > 0.012 ? 'Slowly now.' : 'One mark at a time, until the finder stops wobbling and runs dead true.', ...(m.gap > 0.12 ? {} : { most: m.gap > 0.012 ? 0.02 : 0.0025 }) };
      }
      if (k === 2) { if (Math.abs(axis === 'x' ? x : y) > 1e-6) return press('Zero', `It just touches. Zero ${A} here.`, nth); const q = up(); if (q) return q; return next(); }
      if (k === 3) return go(axis, 4.6, 0.06, `Over to the other side, to 4.600.`) ?? down(0.48, 'Lower the finder again.') ?? next();
      if (k === 5) { this.phase++; return press('Half', `It touches. Press Half: the middle is half way between the two.`, nth); }
      if ((axis === 'x' ? x : y) < -0.5 || (axis === 'x' ? x : y) > 3) return press('Half', `It touches. Press Half: the middle is half way between the two.`, nth);
      return up() ?? next();
    }
    const spot = this.phase === 14, bit = spot ? 'spot' : 'drill', label = spot ? 'Center drill' : 'Drill, 0.281';
    if (this.hole >= HOLES) { const q = up(); if (q) return q; if (spot) { this.hole = 0; return next(); } return press('Hand it in', 'Six holes. Hand it in.'); } if (m.bit !== bit) return up() ?? press(label, spot ? 'Zero is the middle now. Fit the center drill, to mark the holes.' : 'Now the real drill. It follows the marks.');
    const [hx, hy] = SPOT[this.hole], at = m.holes.find((h) => Math.hypot(h.x - m.x, h.y - m.y) < 0.12), over = Math.hypot(x - hx, y - hy) < 0.004, done = over && at && (spot ? at.spotted : at.deep > THICK + 0.055); if (done) return up('That one is done. Lift clear.') ?? (this.hole++, this.lift = false, this.cue(m));
    if (!over) return up() ?? go('x', hx, 0.0015, `Hole ${this.hole + 1} of ${HOLES}. X to ${n3(hx)}.`) ?? go('y', hy, 0.0015, `Hole ${this.hole + 1} of ${HOLES}. Y to ${n3(hy)}.`)!;
    if (spot) return { wheel: 'z', way: 1, to: TOP + 0.1, say: 'Down just far enough to leave a mark.', most: 0.15 };
    if (m.chips > 0.6) this.lift = true; if (m.chips <= 0 && m.z < TOP) this.lift = false; if (this.lift) return { wheel: 'z', way: -1, to: TOP - 0.04, say: 'Chips are packing the drill. Lift right out to clear them.' };
    return { wheel: 'z', way: 1, to: THROUGH, say: 'Drill down slowly. About 12 inches a minute.', most: 0.2 };
  }
}
