import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AXIAL, BEND, CHANGES, LOOKS, NORMAL, PUSHES, REVIEWS, STARTS, STEPS, VOLUMES, WEAK, before, boxFaults, boxOpen, buildOne, catchUp, change, checkBox, devFaults, did, fireOne, hidden, lives, lookWith, misSorted, newFlyer, nextDev, objection, oddOne, openBench, openDev, openShed, owes, packet, proofs, remaining, rings, showMe, sign, soft2, strike, sumsOf, ten, LIMITS, trace, tryBox, mend, FIX, type Step } from '../src/sim/dev';
import { check, openOffice } from '../src/sim/office';
import { ARTICLES } from '../src/sim/stand';
import { fly, wrongs } from '../src/sim/flight';
import { Program, freshState } from '../src/sim/program';
import { develop } from './dev-hand';
import { perfect } from './helpers';

const open = () => { const p = perfect(); p.state.office = openOffice('open'); p.state.dev = openDev(p.state.seed); return p; };
test('every sum takes its own answer, and none of the usual slips', () => {
  for (const seed of [1, 7, 23, 58]) { const d = openDev(seed); for (const look of ['eye', 'dye', 'eddy'] as const) { lookWith(d, look); for (const [k] of STEPS) for (const q of sumsOf(d, k)) { assert.ok(check(q, +q.answer.toFixed(q.digits)).ok, `${q.title} ${q.answer}`); for (const [w] of q.slips) assert.ok(!check(q, w).ok, `${q.title} takes ${w} for ${q.answer}`); } } }
});
test('the loads on paper are the ones on the test stand', () => { const text = JSON.stringify(ARTICLES.find((a) => a.id === 'tank')); assert.equal(Math.round(AXIAL), 95); assert.equal(Math.round(BEND), 28); assert.match(text, /95/); assert.equal(misSorted(Object.fromEntries(PUSHES.map((p) => [p.id, p.right]))).length, 0); });
test('only the finest looks leave enough starts in the disc', () => { assert.ok(lives(LOOKS.eye.finds) < 4 * STARTS); assert.ok(lives(LOOKS.eddy.finds) >= 4 * STARTS); });
test('one can, in one place, keeps the pipe and the body apart', () => { assert.match(rings(null, 0)!, /cross/); const good = VOLUMES.flatMap((v) => [0, 1, 2].filter((p) => !rings(v, p)).map((p) => `${v}@${p}`)); assert.ok(good.includes('0.3@2') && good.every((g) => g.endsWith('@2')), good.join()); assert.match(rings(2, 2)!, /soft/); });
test('each engine design hides three things, and the full program finds them all', () => {
  const sets = new Set<string>(), cost: number[] = [];
  for (let seed = 0; seed < 60; seed++) { sets.add(hidden(seed).join()); assert.equal(hidden(seed).length, 3); const p = open(); p.state.dev = openDev(seed); develop(p.state, ['engine']); const { shed } = p.state.dev; assert.deepEqual(remaining(seed, shed.changes), [], `seed ${seed}`); cost.push(shed.runs.length); }
  assert.ok(sets.size >= 8, String(sets.size)); assert.ok(Math.max(...cost) < 60, `${Math.max(...cost)} runs`);
});
test('no certificate can be had with a weakness still in the design', () => {
  for (let seed = 0; seed < 60; seed++) for (const w of hidden(seed)) { const fixes = CHANGES.map(([c]) => c).filter((c) => !['liner', 'spin'].includes(c) && c !== WEAK[w].fix); const hits = [{ ...NORMAL, press: 110, bomb: true, secs: 10 }, { ...NORMAL, press: 110, mix: 3.7 }, { ...NORMAL, inlet: 'low' as const }, { ...NORMAL, starts: 3 }].some((at) => strike(seed, fixes, 0, at)) || strike(seed, fixes, 255, { ...NORMAL, secs: 255 }); assert.ok(hits, `${seed} ${w}`); }
});
test('a change starts the count again, and three odd things at once tell you nothing', () => {
  const seed = [...Array(60).keys()].find((n) => hidden(n).includes('screech'))!, shed = openShed(); assert.match(String(fireOne(seed, shed)), /no engine/); buildOne(shed); shed.at = { ...NORMAL }; assert.ok((fireOne(seed, shed) as { ok: boolean }).ok); assert.match(proofs(shed)[5].more, /^60 /); change(shed, 'springs'); assert.match(proofs(shed)[5].more, /^0 /); assert.match(String(fireOne(seed, shed)), /no engine/);
  buildOne(shed); shed.at = { ...NORMAL, press: 110, mix: 3.7, bomb: true }; const r = fireOne(seed, shed); assert.ok(typeof r !== 'string' && !r.ok && /cannot say/.test(r.saw)); assert.match(String(fireOne(seed, shed)), /in pieces/); if (typeof r !== 'string') for (const c of ['pc', 'wall', 'bear', 'shake', 'inlet'] as const) for (let t = 0; t <= r.ran; t += 0.2) assert.ok(Number.isFinite(trace(r, c, t)));
});
test('the twin takes the hard tests, and the one that flies does not', () => {
  for (let seed = 0; seed < 12; seed++) { const b = openBench(), t = soft2(seed); tryBox(b, 'twin', t, 'hard'); assert.match(checkBox(b, seed, 'twin'), /stopped/); assert.equal(boxFaults(b, seed).length, 1); mend(b, FIX[t]); for (const q of ['shake', 'shock', 'heat', 'radio'] as const) tryBox(b, 'twin', q, 'hard'); assert.match(checkBox(b, seed, 'twin'), /works/); tryBox(b, 'flyer', 'shake', 'hard'); assert.match(boxOpen(b)!, /used up/); assert.match(boxFaults(b, seed)[0].why, /worn out/); newFlyer(b); for (const q of ['shake', 'heat', 'radio'] as const) tryBox(b, 'flyer', q, 'flight'); checkBox(b, seed, 'flyer'); assert.equal(boxOpen(b), null); assert.deepEqual(boxFaults(b, seed), []); }
});
test('ten good engines, one of them not like the others', () => { for (let seed = 0; seed < 200; seed++) { const all = ten(seed), bad = oddOne(seed); assert.equal(all.length, 10); for (const u of all) for (const [k, , , lo, hi] of LIMITS) assert.ok(u[k] >= lo && u[k] <= hi, `${seed} ${u.name} ${k} ${u[k]}`); assert.equal(all.reduce((a, u, i) => u.gas > all[a].gas ? i : a, 0), bad); } });
test('a review shows some of every kind, and the same ones each time you look', () => { for (const r of REVIEWS) for (let seed = 0; seed < 30; seed++) { const a = packet(r.id, seed); assert.equal(a.length, r.show); assert.equal(new Set(a.map((l) => l.right)).size, r.calls.length); assert.deepEqual(a, packet(r.id, seed)); } });
test('done right, nothing is left in it. Signed blind in an open shop, it flies with it', () => {
  const p = open(); develop(p.state); assert.deepEqual(devFaults(p.state), []); assert.ok(fly(p.state).ok);
  for (const k of ['loads', 'flaws', 'engine', 'pogo', 'box', 'ten'] as Step[]) { const q = open(); assert.equal(sign(q.state, k), null); assert.ok(devFaults(q.state).length, k); assert.ok(wrongs(q.state).length, k); assert.ok(!fly(q.state).ok, `${k} flew`); }
});
test('training takes nothing on trust, and in order', () => {
  const p = open(); p.state.office = openOffice('train'); assert.match(sign(p.state, 'srr')!, /First/); assert.match(sign(p.state, 'concept')!, /Pick one/); assert.equal(owes(p.state, 'idea'), 'concept'); assert.match(before(p.state, 'loads')!, /design book/); develop(p.state, ['concept', 'srr']); assert.equal(owes(p.state, 'idea'), undefined);
});
test('show me never signs, and says something for every step', () => { const d = openDev(4); for (const [k] of STEPS) { assert.ok(showMe(d, k).length > 5); assert.ok(!did(d, k)); } });
test('the next rocket keeps the design and has to earn the rest', () => { const p = open(); develop(p.state); const d = nextDev(p.state.dev, 991); assert.ok(did(d, 'engine') && did(d, 'cdr')); for (const k of ['trr', 'box', 'ten'] as Step[]) assert.ok(!did(d, k)); assert.deepEqual(hidden(d.seed), hidden(p.state.dev.seed)); });
test('an old saved game is not sent back to the start', () => { const p = perfect(); p.state.office = { ...openOffice('train'), sized: true, planned: true }; const d = catchUp(p.state); assert.ok(did(d, 'concept') && did(d, 'cdr')); const f = freshState(3); f.office = openOffice('train'); assert.ok(!did(catchUp(f), 'concept')); });
test('a new rocket is rehearsed before it is lit', () => { const p = perfect(); p.rehearsed(2, 1); assert.ok(!p.state.dev.wet); const cash = p.state.books.cash; p.rehearsed(0, 0); assert.ok(p.state.dev.wet && p.state.books.cash < cash); assert.ok(p.rollOut()); p.revert('aborted'); assert.ok(!p.state.dev.wet); assert.ok(new Program(1).state.dev); });
