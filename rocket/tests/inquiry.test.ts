import test from 'node:test';
import assert from 'node:assert/strict';
import { clue, EXAMS } from '../src/sim/clues';
import { fly } from '../src/sim/flight';
import { EXPERT, examine, first, gaps, jobs, movers, present, rivalOf, suppose, type Case } from '../src/sim/inquiry';
import { MODES, MODE_IDS, type ModeId } from '../src/sim/modes';
import { load, save, type Program } from '../src/sim/program';
import { RECIPES } from '../src/sim/shop';
import type { Fault, When } from '../src/sim/shop/process';
import { gate } from '../src/sim/office';
import { perfect } from './helpers';

const go = { faults: [], prop: 1, hold: 3 };
const when: Partial<Record<ModeId, [When, number]>> = { hung: ['staging', 0], hit: ['staging', 0], shut: ['jettison', 0], hard: ['ignition', 0.5], early: ['ignition', 0.5], dud: ['ignition', 1], geyser: ['fill', 0], backward: ['climb', 3] };
const fault = (mode: ModeId): Fault => { const [w, after] = when[mode] ?? ['climb', 45]; return { part: 'pump', step: RECIPES.pump.ops[3].name, when: w, after, head: 'x', why: 'It was never proven.', mode }; };
function lose(mode: ModeId): { p: Program; c: Case } { const p = perfect(); p.get('pump').faults = [fault(mode)]; p.get('pump').status = 'installed'; const f = fly(p.state, 0.1, go); assert.ok(!f.ok, mode); p.impound(go, f); assert.ok(p.state.inquiry, mode); return { p, c: p.state.inquiry! }; }

test('a perfect flight and its plan are the same, and nothing is opened', () => { const p = perfect(), f = fly(p.state, 0.1, go); assert.ok(f.ok); p.impound(go, f); assert.equal(p.state.inquiry, null); });
for (const [name, some] of [['tanks, feed and engine', MODE_IDS.slice(0, 27)], ['pumps, steering, power and the rest', MODE_IDS.slice(27)]] as const) test(`every kind of failure leaves a trace of its own: ${name}`, () => {
  for (const m of some) { if (m === 'dry') continue; const { c } = lose(m); assert.ok(first(c).length, `${m} moves nothing`); assert.equal(gaps(c, suppose(c, m)).length, 0, `${m}: the true story fits`); const r = rivalOf(c); assert.ok(r && r.choices.length >= 3, `${m} has a rival that can be ruled out`); }
});
test('one worn seal is felt all the way down the line', () => {
  const { c } = lose('lineOx'), m = movers(c).map((x) => x.ch); assert.equal(m[0], 'bay'); for (const k of ['oxIn', 'wO', 'pc', 'left'] as const) assert.ok(m.includes(k), k);
  const tear = movers(lose('tear').c), at = (k: string) => tear.find((x) => x.ch === k)!.t; assert.ok(at('oxP') < at('oxIn') && at('oxIn') < at('wO') && at('wO') <= at('pc') + 1, 'tank, then pump inlet, then flow, then chamber');
});
test('the board: no guessing, no skipping, and it says what does not fit', () => {
  const { p, c } = lose('sealMix'); p.get('gnc').measured.lean = 9; p.get('pump').faults = []; assert.match(present(c)!, /not finished/); Object.assign(c.claim, { mode: 'oxFire', part: 'pump', step: jobs('pump')[3] });
  assert.match(present(c)!, /marked nothing/); c.marks = [{ ch: 'bottle', t: 20 }]; assert.match(present(c)!, /meant to do/); const [m] = first(c); c.marks = [{ ch: m.ch, t: m.t + 30 }]; assert.match(present(c)!, /left its line/); c.marks = [{ ch: m.ch, t: m.t }];
  assert.match(present(c)!, /We flew your story.*It read/); c.claim.mode = 'sealMix'; c.claim.part = 'valves'; assert.match(present(c)!, /nothing ties it/); c.claim.part = 'pump'; assert.match(present(c)!, /only a story/);
  for (const e of EXAMS) assert.ok(!examine(c, 'valves', e.id).tells); assert.ok(!examine(c, 'pump', 'bench').tells); const was = c.spent, found = examine(c, 'pump', clue(c.root, 'sealMix').exam); assert.ok(found.tells && c.spent > was); examine(c, 'pump', found.exam); assert.equal(c.exams.length, 8);
  c.claim.step = jobs('pump')[4]; assert.match(present(c)!, /right piece/); c.claim.step = c.root.step; assert.match(present(c)!, /Which reading rules that out/); const r = rivalOf(c)!, good = gaps(c, suppose(c, r.mode))[0].ch; c.claim.against = r.choices.find((x) => x !== good); assert.match(present(c)!, /same either way/);
  assert.equal(c.state, 'open'); c.claim.against = good; assert.equal(present(c), null); assert.equal(c.state, 'solved');
});
test('in training nothing flies until it is closed, help costs money, and a case survives a reload', () => {
  const { p, c } = lose('heLost'); p.revert('lost'); p.state.office.mode = 'train'; assert.match(gate(p.state, 'flight')!, /last failure/); assert.ok(!p.seekHelp(), 'not before you have tried'); c.back.push('a', 'b', 'c'); const cash = p.state.books.cash; assert.ok(p.seekHelp()); assert.equal(p.state.books.cash, cash - EXPERT); assert.doesNotMatch(gate(p.state, 'flight') ?? '', /last failure/);
  const box: Record<string, string> = {}, store = { getItem: (k: string) => box[k] ?? null, setItem: (k: string, v: string) => { box[k] = v; } } as unknown as Storage; save(store, p.state); assert.ok(Object.values(box)[0].length < 4e5, `${Object.values(box)[0].length}`); assert.deepEqual(load(store)!.inquiry, JSON.parse(JSON.stringify(p.state.inquiry)));
});
test('what the player is told on the day gives nothing away', () => { for (const m of MODE_IDS) { const { seen, name } = MODES[m]; assert.notEqual(seen, name); } const { c } = lose('oxFire'); assert.doesNotMatch(c.seen, /pump|oxygen|burn/i); });
