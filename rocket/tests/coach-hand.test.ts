import assert from 'node:assert/strict';
import test from 'node:test';
import { inTolerance, part } from '../src/sim/catalog';
import { LatheCoach, MillCoach, type Point } from '../src/sim/coach-hand';
import { Lathe, SPEEDS, type Preset } from '../src/sim/lathe';
import { Mill, type Bit } from '../src/sim/mill';
import { luck } from '../src/sim/shop/process';

/** A beginner's hand: it takes a moment to start and to stop, and it only knows what it is told. */
function play(cue: () => Point<string>, turn: (wheel: string, v: number, dt: number) => void, push: (label: string, nth: number) => boolean, tick: (dt: number) => void, fast: Record<string, number>, seed: number): { log: string[]; time: number } {
  const dt = 1 / 60, log: string[] = []; let doing: Point<string> | null = null, lag = 0, r = seed * 0.37; const next = () => (r = (r * 9301 + 0.49297) % 1); let said = '', t = 0, v = 0;
  for (; t < 900; t += dt) {
    const c = cue(), key = `${c.wheel}${c.way}${c.press}${c.nth}${c.most}`, had = doing ? `${doing.wheel}${doing.way}${doing.press}${doing.nth}${doing.most}` : ''; if (c.say !== said) { said = c.say; log.push(`${t.toFixed(1)} ${c.press ?? c.wheel ?? '-'} ${c.to ?? ''} ${c.say}`); }
    if (key !== had) { if (lag <= 0) lag = 0.2 + 0.15 * next(); /* the old move goes on until it is noticed */ lag -= dt; if (lag > 0) { if (doing?.wheel) turn(doing.wheel, v * 0.7, dt); tick(dt); continue; } doing = c; }
    if (c.wheel) { const near = c.to === undefined ? 1 : Math.max(0.02, Math.min(1, Math.abs(c.to - at(c.wheel)) / 0.05)); v = c.way! * Math.min(fast[c.wheel] * near, c.most ?? 99) * (0.75 + 0.25 * next()); turn(c.wheel, v, dt); } else if (c.press) { if (push(c.press, c.nth ?? 0)) return { log, time: t }; }
    tick(dt);
  }
  throw new Error(`never finished: ${log.slice(-14).join('\n')}`);
}
let at: (wheel: string) => number = () => 0;

test('the lathe coach: a beginner who does what it says turns a flange that passes', () => {
  for (let seed = 1; seed <= 12; seed++) {
    let n = 0; const l = new Lathe(() => luck(seed, n++)), c = new LatheCoach(), sets: Preset[] = ['od', 'hub', 'shoulder', 'groove']; let step = 0, power = false; at = (w) => w === 'turn' ? 1e9 : l.dial[w as 'x' | 'z'];
    const { log, time } = play(() => c.cue(l, step, power), (w, v, dt) => { if (w === 'turn') l.spin += v * dt; else l.move(w === 'x' ? v * dt : 0, w === 'z' ? v * dt : 0, dt); }, (label, nth) => {
      if (label === 'Hit it' || label === 'Tap lightly') l.tap(label === 'Hit it'); else if (label === 'Start spindle') l.running = true; else if (label === 'Stop spindle') l.running = false; else if (label === 'Coolant') l.coolant = !l.coolant; else if (label === 'Set up') { step = nth; power = false; l.go(sets[nth]); } else if (label === 'Power feed') power = true; else if (label === 'Measure and set') l.tell(); else if (label === 'To the mill') return true; else if (SPEEDS.includes(Number(label))) l.rpm = Number(label); else throw new Error(`${seed} ${label} ${log.slice(-12).join('\n')}`); return false;
    }, (dt) => { if (power) { const stop = step === 3 ? 0.06 : step === 1 ? 0.55 : -0.06, dir = step === 3 ? 1 : -1, left = Math.max(0, (stop - l.dial.z) * dir); if (left < 1e-6) power = false; else l.move(0, dir * Math.min(left, (step === 3 ? 0.012 : 0.04) * dt), dt); } l.settle(dt); }, { x: 0.12, z: 0.25, turn: 4 }, seed);
    const m = l.measure() as Record<string, number>; for (const f of part('loxFlange').features.filter((q) => q.id !== 'holes')) assert.ok(inTolerance(f, m[f.id]), `seed ${seed}: ${f.id} ${m[f.id]}\n${log.join('\n')}`); assert.ok(l.eccentric < 0.0015, `${l.eccentric}`); if (seed === 1) console.log('lathe', time.toFixed(0), 's', log.length);
  }
});
test('the mill coach: the holes come out where the drawing wants them', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const m = new Mill((n) => luck(seed, n)), c = new MillCoach(), bits: Record<string, Bit> = { 'Edge finder': 'finder', 'Center drill': 'spot', 'Drill, 0.281': 'drill' }; at = (w) => w === 'z' ? m.z : m.read[w as 'x' | 'y'];
    const { log, time } = play(() => c.cue(m), (w, v, dt) => { if (w === 'z') m.plunge(v * dt, dt); else m.move(w === 'x' ? v * dt : 0, w === 'y' ? v * dt : 0); }, (label, nth) => { if (label === 'Start spindle') m.running = true; else if (label === 'Zero') m.setZero(nth ? 'y' : 'x'); else if (label === 'Half') m.half(nth ? 'y' : 'x'); else if (label in bits) m.fit(bits[label]); else if (label === 'Hand it in') return true; else throw new Error(`${seed} ${label} ${m.broken} ${log.slice(-12).join('\n')}`); return false; }, (dt) => m.settle(dt), { x: 0.4, y: 0.4, z: 0.6 }, seed);
    assert.equal(m.unfinished, false); assert.ok(inTolerance(part('loxFlange').features.find((f) => f.id === 'holes')!, m.worst()), `seed ${seed} ${m.worst()}`); if (seed === 1) console.log('mill', time.toFixed(0), 's', log.length);
  }
});
