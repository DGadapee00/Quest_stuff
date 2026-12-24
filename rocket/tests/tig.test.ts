import test from 'node:test';
import assert from 'node:assert/strict';
import { weldOf, type Reading, type Rod } from '../src/sim/tig';
import { TestDay, WINDOW, truth, type TestId } from '../src/sim/stand';
import { RECIPES } from '../src/sim/shop';
import { modeOf } from '../src/sim/modes';
import { clue } from '../src/sim/clues';
import { weld, type Habit } from './tig-hand';
import { burn, lineUp } from './stand-hand';

const read = (slip: Habit = {}, rods?: Rod[]): Reading => { const { bead } = weld(45, 5.5, 9, slip); return weldOf({ cover: 1, pace: 6.5, steady: 1, bead }, 45, 5.5, 9, 3, rods); };
const clean = (r: Reading) => !r.cold && !r.pores && !r.speck && !r.crack && !r.iron && r.hot <= 9;

test('a careful hand leaves a sound weld', () => { const r = read(); assert.ok(clean(r), JSON.stringify(r)); assert.equal(r.look, 'An even bead, bright silver.'); assert.ok(clean(read({ rod: '347 stainless' }, ['347 stainless'])), JSON.stringify(read({ rod: '347 stainless' }, ['347 stainless']))); });
test('it forgives a person: a quarter second late to move, and a hand that wavers', () => { const r = read({ late: 0.25, waver: 0.2, gap: 0.09 }); assert.ok(clean(r), JSON.stringify(r)); });
const BAD: [string, Habit, keyof Reading | 'hot'][] = [['no gas', { flow: 0 }, 'pores'], ['a gale of gas', { flow: 45 }, 'pores'], ['a long arc', { gap: 0.17 }, 'pores'], ['touching the puddle', { touch: true }, 'speck'], ['no tacks', { tacks: 0 }, 'hot'], ['not waiting for the puddle', { wait: false }, 'cold'],
  ['racing', { speed: 14, wait: false }, 'cold'], ['crawling', { speed: 3.5, wait: false }, 'hot'], ['snapping the arc off', { ease: false }, 'crack'], ['leaving before the gas stops', { post: false, stopShort: 0.98 }, 'pores'], ['stopping halfway', { stopShort: 0.5 }, 'missed'], ['mild steel rod', { rod: 'Mild steel' }, 'iron']];
for (const [name, slip, want] of BAD) test(`it shows: ${name}`, () => { const r = read(slip); if (want === 'hot') assert.ok(r.hot > 9, JSON.stringify(r)); else assert.ok(r[want], JSON.stringify(r)); });
test('a joint that needs a rod cracks without the right one', () => { assert.ok(read({}, ['Inconel 82']).crack); assert.ok(read({ rod: '347 stainless' }, ['Inconel 82']).crack); assert.ok(!read({ rod: 'Inconel 82' }, ['Inconel 82']).crack); });
test('tungsten passes every test but the x-ray, and then flies', () => {
  const op = RECIPES.downcomer.ops.find((o) => o.id === 'xray')!, saw = op.run({ seam: true, speck: true }, {}, { cover: 1, pace: 0, steady: 1 }, { luck: () => 0.5, inherited: [] }); assert.match(String(saw), /white spot/);
  for (const id of ['downcomer', 'fuelLine'] as const) { const f = RECIPES[id].faults({ speck: true }).find((x) => /tungsten/.test(x.why)); assert.ok(f && modeOf(f)); assert.equal(clue(f!, modeOf(f!)!).exam, 'xray'); }
});

const day = (id: TestId = 'engine', seed = 7) => new TestDay(id, truth(null), [], seed);
const seedWith = (tag: string) => { for (let s = 1; s < 200; s++) { const d = day('engine', s); if ((d as unknown as { weak: string }).weak === tag) return s; } throw new Error('none'); };
const after = (d: TestDay, secs: number) => { for (let t = 0; t < secs; t += 0.1) d.tick(0.1); };
const filling = (d: TestDay) => { for (const t of ['HV-101', 'HV-201', 'HV-303']) d.turn(t, true); d.clear(); d.turn('BV-501'); for (const t of ['ROV-102', 'ROV-202']) d.turn(t); };
test('filling hard onto a warm tank costs you the tank, and cracking it open first does not', () => {
  const hard = day(); filling(hard); hard.throttle('ROV-106', 1); after(hard, 6); assert.ok(hard.lox.torn); const soft = day(); filling(soft); soft.throttle('ROV-106', 0.3); after(soft, 12); soft.throttle('ROV-106', 1); after(soft, 10); assert.ok(!soft.lox.torn); assert.ok(soft.lox.level > soft.lox.size * 0.95);
});
test('the line gauge goes cold before the pump does, and the bleed tells you which', () => {
  const d = day(); filling(d); d.turn('ROV-106'); after(d, 10); d.turn('ROV-105'); after(d, 23); assert.ok(d.lox.line < 110, `${d.lox.line}`); assert.equal(d.bleed('lox'), 'spitting'); assert.ok(d.lox.metal > 118); after(d, 40); assert.equal(d.bleed('lox'), 'liquid');
});
test('a bleed thrown wide open on a warm line hammers it', () => { const d = day(); filling(d); d.turn('ROV-106'); after(d, 10); d.throttle('ROV-105', 1); after(d, 6); assert.ok(d.lox.slam > 1); assert.match(d.log.map((l) => l.text).join(), /jumped/); });
test('packing shrinks in the cold, drips, and stops for a quarter turn at the stand', () => {
  const s = seedWith('HV-201'), bad = day('engine', s); lineUp(bad, 'packing'); assert.equal(bad.drips, 'HV-201'); after(bad, 60); assert.ok(bad.now['GD-510'] > 20, `${bad.now['GD-510']}`); burn(bad); assert.match(bad.out!.wreck!.why, /HV-201/);
  const good = day('engine', s); lineUp(good); assert.equal(good.drips, ''); burn(good); assert.ok(!good.out!.wreck, JSON.stringify(good.out!.wreck)); assert.match(day().snug('HV-101'), /dry/);
});
test('the range charges by the minute once your time is up', () => { const d = day(); after(d, WINDOW - 5); d.clear(); after(d, 130); assert.match(d.log.map((l) => l.text).join(), /range/i); });
