import { develop } from './dev-hand';
import assert from 'node:assert/strict';
import test from 'node:test';
import { PARTS } from '../src/sim/catalog';
import { BAYS } from '../src/sim/plan';
import { NEEDS, SHORTEST, drill, SIGN_ON, SUMS, TASKS, VEHICLE, WALK, board, check, gate, hands, next, openOffice, plan, shuffled } from '../src/sim/office';
import { Program, freshState } from '../src/sim/program';
import { RECIPES } from '../src/sim/shop';
import { fly, stages } from '../src/sim/flight';
import { ARTICLES, TestDay, article, flaws, reduction, signTest, trulyMet, truth, type TestId } from '../src/sim/stand';
import { FULL } from '../src/sim/stand/articles';
import { NOZZLES, whole } from '../src/sim/shop/engine-math';
import { engineer } from './eng-hand';
import { burn, lineUp } from './stand-hand';
import { GOLDEN, make } from './golden';
import { chapters, markOf, path } from '../src/sim/path';
import { along, way } from '../src/sim/shop/way';
import { perfect } from './helpers';
import { follow } from './follow';
import { firstJob, review } from '../src/sim/practice';
import { sheetFor } from '../src/sim/manual';

const trainee = () => { const p = new Program(3); p.state.office = openOffice('train'); return p; };
const good = [...TASKS.map((t) => t.id)];
const study = (p: Program) => { const o = p.state.office; o.walk = WALK.length; for (const s of SUMS) o.sums[s.id] = +s.answer.toFixed(s.digits); assert.ok(board.size(o)); for (const n of NEEDS) o.proof[n.id] = n.best; assert.equal(board.match(o), null); o.order = [...good]; o.critical = plan(good).critical; assert.equal(board.schedule(o), null); };

test('the design book uses the rocket that flies', () => {
  const p = new Program(1); p.state.parts.fairing.measured.mass = 45; const s = stages(p.state); assert.deepEqual([s.s1.prop, s.s1.dry, s.s2.prop, s.s2.dry, s.payload, s.fairing, s.s1.thrust, s.s1.ispVac, s.s1.ispSea, s.s2.ispVac], [VEHICLE.prop1, VEHICLE.dry1, VEHICLE.prop2, VEHICLE.dry2, VEHICLE.payload, VEHICLE.fairing, VEHICLE.thrust1, VEHICLE.ispVac1, VEHICLE.ispSea1, VEHICLE.isp2]); assert.equal(s.s2.thrust, VEHICLE.thrust2);
  // The two nozzles and the turbine, from the chamber the design desk draws. And everything fits in the tank.
  const paper = { thrust: 26, flow: 26000 / (343 * 9.80665) }, long = whole(paper, 'long'), short = whole(paper, 'short'); assert.ok(Math.abs(long.isp - VEHICLE.isp2) < 0.6 && Math.abs(long.thrust * 1000 - VEHICLE.thrust2) < 60, `${long.isp} ${long.thrust}`); assert.ok(Math.abs(short.isp - VEHICLE.ispVac1) < 0.6 && Math.abs(9 * short.thrust * 1000 - VEHICLE.thrust1) < 600, `${short.isp} ${short.thrust}`);
  const sea = short.thrust - 101.325 * (Math.PI / 4) * NOZZLES.short.exit ** 2; assert.ok(Math.abs((sea * 1000) / (short.flow * 9.80665) - VEHICLE.ispSea1) < 1, `${sea}`); assert.ok(FULL * long.flow > VEHICLE.prop2 * 0.995, 'the stand runs a whole stage 2 burn');
  // The margin on paper is about what the flight has: by about 285 kg it is gone.
  const heavy = perfect(); heavy.state.parts.payload.measured.mass = 280; assert.ok(fly(heavy.state).ok); heavy.state.parts.payload.measured.mass = 320; assert.ok(!fly(heavy.state).ok);
});
test('every sum takes its own rounded answer, and names the usual slips', () => {
  for (const s of SUMS) { assert.ok(check(s, +s.answer.toFixed(s.digits)).ok, s.id); for (const [w, says] of s.slips) { const v = check(s, w); assert.ok(!v.ok, `${s.id} takes ${w}`); assert.equal(v.says, says, s.id); } assert.ok(!check(s, s.answer * 1.3).ok); assert.match(check(s, s.answer * 1000).says, /units/); }
});
test('the plan has to be possible, short, and understood', () => {
  const o = openOffice('train'); assert.match(board.schedule(o)!, /is planned before/); o.order = [...good]; assert.equal(plan(good).weeks, SHORTEST); assert.match(board.schedule(o)!, /critical path/); o.critical = ['nose']; assert.match(board.schedule(o)!, /slack/); o.critical = plan(good).critical; assert.equal(board.schedule(o), null); assert.ok(o.planned);
  // Putting something else in front of the engine work costs time.
  const late = [...good]; late.splice(late.indexOf('buyCopper'), 1); assert.ok(plan(late).stuck.includes('chamber'));
});
test('every question and every requirement points at something real', () => {
  assert.ok(WALK.every((w) => BAYS.some((b) => b.id === w.bay))); assert.equal(WALK[0].bay, 'design');
  for (const p of PARTS) if (p.byHand) assert.equal(SIGN_ON[p.id]?.length, 3, `${p.id} has no sign-on`);
  for (const n of NEEDS) { assert.equal(n.best, n.options[0]); for (const op of n.options) assert.ok(op.startsWith('stand:') ? ARTICLES.some((a) => `stand:${a.id}` === op) : RECIPES[n.part as keyof typeof RECIPES].ops.some((q) => q.id === op), `${n.id}: ${op}`); assert.ok(n.best.startsWith('stand:') || GOLDEN[n.part as keyof typeof GOLDEN].some(([op]) => op === n.best), `a careful build never does ${n.part}/${n.best}`); }
  for (const p of PARTS) if (p.byHand) assert.ok(new Set(Array.from({ length: 12 }, (_, k) => drill(p.id, k).given.join())).size > 5, p.id);
  for (const p of PARTS) if (p.byHand) for (let k = 0; k < 40; k++) { const d = drill(p.id, k); assert.ok(Number.isFinite(d.answer) && Math.abs(d.answer) > 0.01, `${p.id} ${d.answer}`); assert.ok(check(d, +d.answer.toFixed(d.digits)).ok, `${p.id} rounding ${d.answer}`); assert.ok(d.given.every((g) => !/\d\.\d{4}/.test(g)), d.given.join()); for (const [w] of d.slips) assert.ok(!check(d, w).ok, `${p.id} takes ${w} for ${d.answer}`); }
  const at = new Set<number>(); for (const w of WALK) at.add(shuffled(w.quiz, 0).findIndex((x) => x.right)); assert.ok(at.size > 1, 'the right answer is not always in one place');
});
test('nothing opens out of order in training, and nothing is locked in an open shop', () => {
  const p = trainee(); assert.match(gate(p.state, 'design')!, /break a sample/); p.state.office.first = 2; assert.match(gate(p.state, 'design')!, /Walk/); assert.equal(p.step('downcomer', 'stock', { metal: '321 stainless' }), null); p.order('ada', 'structures'); p.tick(1); assert.ok(p.state.robots.every((r) => !r.job)); p.order('ada', null);
  study(p); assert.match(gate(p.state, 'design')!, /which rocket/); develop(p.state, ['concept', 'srr', 'loads', 'pdr']); assert.match(gate(p.state, 'injector')!, /engine design/); assert.match(gate(p.state, 'design')!, /signed on/); p.state.office.signed.design = true; assert.equal(gate(p.state, 'design'), null); assert.equal(make(p, 'design'), null); p.accept('design'); assert.match(gate(p.state, 'injector')!, /signed on/); assert.equal(gate(p.state, 'injector', true), null);
  assert.equal(gate(new Program(1).state, 'fairing'), null);
});
test('someone who only follows the next line gets to the pad', () => {
  const p = trainee(); p.state.books.cash = 1e6; study(p); const seen: string[] = []; let furthest = 0;
  for (let i = 0; i < 400; i++) {
    const { text, go } = next(p.state), way = path(p.state), on = way.chapters[way.chapter].marks[way.mark]; if (seen.at(-1) !== text) seen.push(text);
    assert.equal(way.text, text); assert.ok(!on.done, `the path points at ${on.id}, which is done: ${text}`); if (!(go.place === 'office' && go.page === 'team')) assert.equal(on.id, markOf(go, p.state)); assert.ok(way.chapter >= furthest, `the path goes back from ${furthest} to ${way.chapters[way.chapter].name}: ${text}`); furthest = way.chapter;
    if (go.place === 'sign') p.state.office.signed[go.id] = true;
    else if (go.place === 'board') { if (p.get(go.id).status === 'inspect') { if (p.badFeatures(go.id).length) p.reject(go.id); else p.accept(go.id); } else p.order('ada', go.id); }
    else if (go.place === 'part') { if (go.id in RECIPES) assert.equal(make(p, go.id as keyof typeof RECIPES), null, go.id); else p.submit(go.id, go.id === 'loxFlange' ? { od: 4, hub: 1.75, thickness: 0.5, groove: 0.1, finish: 32, holes: 0.004 } : { joints: 8 }); }
    else if (go.place === 'dev') { assert.ok(!p.rollOut()); develop(p.state, [go.step]); }
    else if (go.place === 'eng') { assert.ok(!p.rollOut()); engineer(p.state, [go.topic]); }
    else if (go.place === 'hangar') { const id = p.nextInstall(); if (id) { if (p.away(id)) p.arrive(id); assert.ok(p.install(id)); if (id === 'loxFlange') p.state.bolts.fill(100); } else if (/Roll out/.test(text)) break; }
    else if (go.place === 'stand') { const id = go.test as TestId, d = new TestDay(id, truth(p.state), flaws(p.state, article(id)), p.state.seed); lineUp(d); burn(d); assert.ok(!d.out!.wreck && !d.out!.found, `${id}: ${JSON.stringify(d.out!.wreck ?? d.out!.found)}`); p.tested(id, d.out!, article(id).fee, article(id).parts); for (const q of reduction(p.state, id)) p.state.stand.last[id]!.sums[q.id] = +q.answer.toFixed(q.digits); assert.equal(signTest(p.state, id, true), null); assert.ok(trulyMet(p.state, id), `${id} ${JSON.stringify(d.out!.data)}`); }
    else if (go.place === 'office') { assert.ok(!p.rollOut()); for (const n of NEEDS) { assert.ok(board.shown(p.state, n.id), `${n.id} has no evidence`); board.sign(p.state, n.id, 'proven'); } }
    p.tick(5); for (let k = 0; k < 40; k++) p.tick(1);
  }
  assert.ok(p.complete(), seen.slice(-5).join(' | ')); assert.ok(p.rollOut()); assert.ok(fly(p.state).ok, JSON.stringify(fly(p.state).why));
  assert.ok(seen.findIndex((s) => /engine design/.test(s)) < seen.findIndex((s) => /injector/.test(s)));
});
test('evidence is only what was really done, and goes with the part', () => {
  const p = trainee(); study(p); assert.ok(!board.sign(p.state, 'hold', 'proven')); assert.ok(board.sign(p.state, 'hold', 'risk')); assert.match(gate(p.state, 'flight')!, /21 requirements/); assert.equal(next(freshState(1)).go.place, 'part');
});

test('the first jobs are quick, and a beginner who does what the coach says gets a figure that can be trusted', () => {
  for (let go = 1; go <= 30; go++) { const saw = firstJob('saw', go), pull = firstJob('puller', go); follow('saw', saw, go); follow('puller', pull, go); assert.ok(review(saw).good && review(pull).good, `${go}`); assert.ok(saw.time + pull.time < 90, `${saw.time} ${pull.time}`); const y = Number(pull.finish().set.yields); assert.ok(y > 370 && y < 410, `${y}`); }
  // A program that was already past this point is not sent back.
  const old = trainee(); delete old.state.office.first; old.state.office.walk = 3; assert.equal(hands(old.state.office), 2); assert.equal(markOf(next(old.state).go, old.state), 'walk'); for (const kind of ['saw', 'puller'] as const) assert.equal(sheetFor({ place: 'rig', kind }, old.state), `rig ${kind}`);
});
test('the path starts with the letter, names every part and test once, and asks for nothing twice', () => {
  const p = trainee(); p.state.office.mode = 'new'; let w = path(p.state); assert.equal(w.chapters[0].marks[0].id, 'letter'); assert.deepEqual([w.chapter, w.mark, w.done], [0, 0, 0]); p.state.office.mode = 'train'; for (const [first, id] of [[undefined, 'first saw'], [1, 'first puller'], [2, 'walk']] as const) { p.state.office.first = first; w = path(p.state); assert.equal(w.chapters[w.chapter].marks[w.mark].id, id); assert.equal(w.done, 1 + (first ?? 0)); }
  const ids = w.chapters.flatMap((c) => c.marks.map((m) => m.id)); assert.equal(new Set(ids).size, ids.length); for (const q of PARTS) { assert.ok(ids.includes(`make ${q.id}`), q.id); assert.equal(ids.includes(`fit ${q.id}`), !q.sub); } for (const a of ARTICLES) assert.ok(ids.includes(`test ${a.id}`), a.id); for (const c of w.chapters) for (const m of c.marks) assert.ok(m.name.length <= 26 && m.why.length <= 110, `${m.id}: ${m.name.length} ${m.why.length}`);
  p.state.office.mode = 'open'; assert.ok(!chapters(p.state).some((c) => c.marks.some((m) => m.go.place === 'dev' || m.go.place === 'eng'))); assert.equal(path(p.state).chapters[0].id, 'build');
});
test('the way through each part is the way a careful build goes', () => {
  for (const [id, list] of Object.entries(GOLDEN)) { assert.deepEqual(way(id as keyof typeof GOLDEN), list.map(([op]) => op), id); assert.ok(way(id as keyof typeof GOLDEN).every((op) => RECIPES[id as keyof typeof RECIPES].ops.some((q) => q.id === op))); }
  const log = (...ops: string[]) => ops.map((op) => ({ op })), at = (l: { op: string }[]) => along('gasgen', l).findIndex((q) => !q.done); assert.equal(at([]), 0); assert.equal(at(log('body', 'mr')), 2); assert.equal(at(log('mr', 'body', 'jet')), 3); assert.ok(along('gasgen', log('burn')).filter((q) => q.op === 'burn').map((q) => q.done).join() === 'true,false');
});
