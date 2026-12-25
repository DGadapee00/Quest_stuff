import { develop } from './dev-hand';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ARTICLES, blame, guesses, known, GAUGES, LINES, TestDay, VALVES, article, fitted, reduction, review, signTest, trulyMet, truth, waits, type TestId } from '../src/sim/stand';
import { check, openOffice } from '../src/sim/office';
import { freshState } from '../src/sim/program';
import type { Fault } from '../src/sim/shop/process';
import { burn, lineUp } from './stand-hand';
import { perfect } from './helpers';

const day = (id: TestId, faults: Fault[] = [], seed = 7) => new TestDay(id, truth(null), faults, seed);
const bad = (after: number, when: Fault['when'] = 'climb', head = 'The pump bearings overheated'): Fault => ({ part: 'pump', step: 'Stack the bearing cartridge', when, head, why: 'The spring was missing.', after });

test('every test runs clean for a careful crew, and the numbers say what the hardware does', () => {
  for (const a of ARTICLES) {
    const d = day(a.id); lineUp(d); burn(d); const o = d.out!; assert.ok(!o.wreck && !o.cut && !o.found && !o.bill, `${a.id}: ${JSON.stringify(o.wreck ?? o.cut ?? o.found)} ${d.log.map((l) => l.text).slice(-3)}`); assert.equal(o.secs, a.secs); assert.ok(a.meets(o.data, d.truth), a.id);
    for (const s of a.reduce(o.data, d.truth)) { assert.ok(Number.isFinite(s.answer), `${a.id}/${s.id}`); assert.ok(check(s, +s.answer.toFixed(s.digits)).ok, `${a.id}/${s.id} rounding ${s.answer}`); for (const [w, says] of s.slips) { assert.ok(!check(s, w).ok, `${a.id}/${s.id} takes ${w} for ${s.answer}`); assert.ok(says); } }
  }
});
test('the load sums take their own answers and catch the usual slips', () => {
  for (const a of ARTICLES) for (const s of a.statics.sums) { assert.ok(check(s, +s.answer.toFixed(s.digits)).ok, `${a.id}/${s.id}`); for (const [w] of s.slips) assert.ok(!check(s, w).ok, `${a.id}/${s.id} takes ${w} for ${s.answer}`); }
});
test('the data finds the engine it was given', () => {
  const d = day('engine'); lineUp(d); burn(d); const q = Object.fromEntries(article('engine').reduce(d.out!.data, d.truth).map((s) => [s.id, s.answer])); assert.ok(Math.abs(q.vac - d.truth.vac) < 0.1, `${q.vac}`); assert.ok(Math.abs(q.mr - 3.4) < 0.03); assert.ok(q.isp > 309 && q.isp < 315, `${q.isp}`);
  const lean = new TestDay('engine', { ...truth(null), lox: 6.3, fuel: 1.6 }, [], 7); lineUp(lean); burn(lean); assert.ok(!article('engine').meets(lean.out!.data, lean.truth));
});
test('each thing left out of the line-up has its own way of going wrong', () => {
  const out = (id: TestId, skip: string) => { const d = day(id); lineUp(d, skip); return burn(d); };
  assert.match(out('oxpump', 'ROV-105').out!.wreck?.head ?? '', /swallowed gas/); assert.match(out('engine', 'SOV-302').out!.wreck?.why ?? '', /air/); assert.match(out('engine', 'lead').out!.wreck?.head ?? '', /turbine burned/);
  assert.match(out('oxpump', 'pressure').out!.found?.head ?? '', /blades/); assert.ok(out('engine', 'ROV-601').out!.bill > 0); assert.equal(out('turbine', 'HV-402').out!.ran, false); assert.equal(out('engine', 'HV-101').out!.ran, false);
  const d = day('fuelpump'); lineUp(d, 'BV-501'); assert.ok(d.cloud > 0.35); d.turn('BV-501'); assert.ok(d.shock); assert.match(d.log.at(-2)!.text, /cloud/);
});
test('a red line in the right place saves the hardware, and one left loose does not', () => {
  for (const loose of [false, true]) { const d = day('powerpack', [bad(8)]); lineUp(d, loose ? 'red' : ''); burn(d); assert.equal(!!d.out!.wreck, loose, JSON.stringify(d.out)); if (!loose) { assert.equal(d.out!.cut, 'VT-821'); assert.match(d.out!.found!.why, /spring/); assert.ok(d.out!.secs > 8 && d.out!.secs < 14, `${d.out!.secs}`); } }
  const fast = day('powerpack', [bad(1, 'ignition', 'The oxygen pump exploded')]); lineUp(fast); burn(fast); assert.ok(fast.out!.wreck, 'an oxygen fire is faster than any valve');
  const tight = day('powerpack'); lineUp(tight); tight.red['VT-821'] = 7; burn(tight); assert.equal(tight.out!.cut, 'VT-821'); assert.ok(!tight.out!.found);
});
test('nobody is out there when it is under pressure', () => {
  const d = day('engine'); assert.match(d.turn('HV-101')!, /by hand/); assert.equal(d.turn('HV-101', true), null); assert.match(d.turn('ROV-106')!, /still out there/); assert.match(d.start()!, /still out there/); d.clear(); assert.match(d.turn('HV-201', true)!, /Nobody/);
  d.turn('ROV-106'); d.turn('ROV-102'); d.tick(20); d.turn('ROV-102'); d.turn('ROV-106'); d.set.loxP = 4; d.turn('PCV-104'); d.tick(12); assert.match(d.clear()!, /Vent it/); d.set.loxP = 40; d.tick(20); assert.ok(d.lox.p < 7.1 && d.log.some((l) => /PSV-103/.test(l.text)));
});
test('the drawing has every valve and gauge once, inside the sheet', () => {
  const tags = [...VALVES, ...GAUGES].map((v) => v.tag); assert.equal(new Set(tags).size, tags.length); for (const p of [...VALVES, ...GAUGES]) assert.ok(p.x > 30 && p.x < 1560 && p.y > 100 && p.y < 900, p.tag); for (const l of LINES) assert.ok(l.pts.length > 1);
  assert.ok(!fitted('HV-101', article('turbine').uses) && fitted('HV-402', article('turbine').uses));
});
test('the campaign: in order, cleared, reduced, signed, and lost if it blows up', () => {
  const p = perfect(); p.state.office = openOffice('train'); const s = p.state; assert.match(waits(s, article('engine'))!, /readiness review/); s.office.planned = true; develop(s, ['trr']); assert.match(waits(s, article('engine'))!, /^First/); assert.equal(waits(s, article('igniter')), null);
  assert.equal(review(s, 'igniter').blow.ok, false); s.stand.sums.igniter = Object.fromEntries(article('igniter').statics.sums.map((q) => [q.id, +q.answer.toFixed(q.digits)])); review(s, 'igniter'); assert.ok(s.stand.cleared.igniter);
  const d = new TestDay('igniter', truth(s), [], s.seed); lineUp(d); burn(d); p.tested('igniter', d.out!, 20, ['gasgen']); assert.match(signTest(s, 'igniter', true)!, /not settled/); for (const q of reduction(s, 'igniter')) s.stand.last.igniter!.sums[q.id] = +q.answer.toFixed(q.digits); assert.equal(signTest(s, 'igniter', true), null); assert.ok(trulyMet(s, 'igniter')); assert.match(s.office.ledger.gasgen!['stand:igniter'], /Signed: meets/);
  const cash = s.books.cash, b = new TestDay('tank', truth(s), [], 1); b.out = { secs: 3, ran: true, bill: 100, data: { avg: {}, zero: {} }, wreck: { tag: 'ZT-842', head: 'It buckled', step: 'Test', why: '' } }; p.tested('tank', b.out, 250, ['s1Tank']); assert.equal(p.get('s1Tank').status, 'todo'); assert.equal(s.books.cash, cash - 350); assert.equal(signTest(s, 'tank', false), null); assert.ok(!s.stand.signed.tank!.ok);
});
test('each kind of failure pulls on its own needles, and a wreck does not say what broke it', () => {
  const fault = (head: string, why = ''): Fault => ({ part: 'pump', step: 'Fit the bearings', when: 'climb', after: 4, head, why });
  const run = (head: string, why = '') => { const d = day('powerpack', [fault(head, why)]); lineUp(d, 'red'); burn(d); assert.ok(d.out!.wreck, head); return d; };
  const tags = [run('The turbine melted'), run('The turbopump shook itself apart', 'Too much imbalance was left in it'), run('The pumps cavitated')].map((d) => d.out!.wreck!.tag); assert.deepEqual(tags, ['TT-806', 'VT-821', 'ST-820']);
  const d = run('The pump bearings broke up'), text = d.log.map((l) => l.text).join(' '); assert.doesNotMatch(text, /bearing/i); assert.match(text, /went off the scale/); const last = (t: string) => d.out!.tape![t].slice(-2)[0][1], usual = (t: string) => d.a.channels.find((c) => c.tag === t)!.real(d.truth); assert.ok(last('ST-820') < usual('ST-820') * 0.98, 'it drags'); assert.ok(JSON.stringify(d.out).length < 30000);
  const list = guesses(d.a, d.out!); assert.ok(list.length >= 4 && list.includes('bearing') && new Set(list).size === list.length);
  const s = freshState(1); s.stand.last.powerpack = { out: d.out!, sums: {} }; const l = s.stand.last.powerpack!; assert.ok(!known(l)); for (const m of list) if (m !== 'bearing') { assert.ok(blame(s, 'powerpack', m)); assert.ok(!known(l)); } assert.equal(l.no!.length, list.length - 1); assert.equal(blame(s, 'powerpack', 'bearing'), null); assert.ok(known(l));
});
