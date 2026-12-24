import test from 'node:test';
import assert from 'node:assert/strict';
import { startRig, type RigKind } from '../src/sim/rigs';
import type { Settings } from '../src/sim/shop/process';
import { CAREFUL, operate } from './operators';

export const PLANS: Record<RigKind, Settings> = {
  press: { fit: 0.0025, heat: 340 }, furnace: { air: 'Hydrogen', dew: -80, temp: 1800, hold: 10, swap: 500 }, autoclave: { temp: 270, psi: 40, ramp: 4 }, hydro: { fluid: 'De-ionized water', psi: 180, cycles: 5, min: 2 }, pit: { rpm: 55000, state: 'All drilled first' }, roll: { dia: 4.5 },
  printer: { metal: 'Hastelloy X', mix: 7 }, slots: { count: 100, width: 0.7, deep: 3.8 }, booth: { mm: 20, humid: 30 }, crimper: { die: '12', extra: 'Nothing else' }, shaker: { how: 'Hang it, hit it, listen' },
};
for (const kind of Object.keys(PLANS) as RigKind[]) test(`${kind}: run by the card it does what was planned and leaves nothing behind`, () => {
  for (let serial = 1; serial <= 25; serial++) {
    const r = operate(startRig(kind, PLANS[kind], serial), CAREFUL[kind]), out = r.finish(); assert.equal(r.wreck, null, `${serial} ${JSON.stringify(r.wreck)}`); assert.deepEqual(out.marks, [], `${serial}`); assert.equal(r.stuck(), false, `${serial}`); assert.ok(r.time < 170, `${r.time} s`); if (serial === 1) console.log(kind, r.time.toFixed(0), JSON.stringify(out));
    for (const [k, v] of Object.entries(out.set)) if (typeof PLANS[kind][k] === 'number' && k !== 'humid') assert.ok(Math.abs(Number(v) - Number(PLANS[kind][k])) <= Math.max(0.06 * Number(PLANS[kind][k]), k === 'min' || k === 'hold' || k === 'ramp' ? 2.5 : 0), `${serial} ${k} ${v}`);
  }
});
