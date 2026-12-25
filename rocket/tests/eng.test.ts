import assert from 'node:assert/strict';
import test from 'node:test';
import { CASES, DOCS, FIRST_CUT, JOB, LIMIT, LINES, ROWS, SIGMA, TOWNS, Watch, along, boats, byHand, clashes, close, done, edit, fact, falls, from, jointFaults, jointSums, license, load, logRun, margins, nextEng, openEng, owed, partSums, questions, rangeFaults, rangeWork, redraw, release, risk, run, test as fly1, theirs, weigh, type Drawing } from '../src/sim/eng';
import { fill, finish, solve, type Mesh } from '../src/sim/eng/fem';
import { check } from '../src/sim/office';
import { fly } from '../src/sim/flight';
import { Program, freshState, load as reload } from '../src/sim/program';
import { GOOD, engineer } from './eng-hand';
import { perfect } from './helpers';

const box = (m: Mesh, side: number, E: number, thick: number, fx: (y: number) => number, fy: number, hold: 'clamp' | 'slide') => {
  const held = new Uint8Array(m.x.length * 2), f = new Float64Array(m.x.length * 2); let mid = -1; for (let i = 0; i < m.x.length; i++) if (m.x[i] < -side + 1e-6) { held[i * 2] = 1; if (hold === 'clamp') held[i * 2 + 1] = 1; if (mid < 0 || Math.abs(m.y[i]) < Math.abs(m.y[mid])) mid = i; } held[mid * 2 + 1] = 1;
  for (const [a, b, c] of m.rim) if (m.x[c] > side - 1e-6) { const l = Math.abs(m.y[a] - m.y[b]); for (const [n, k] of [[a, 1], [b, 1], [c, 4]]) { f[n * 2] += (k * l * thick * fx(m.y[n])) / 6; f[n * 2 + 1] += (k * l * fy) / 6; } } return finish(solve(m, E, 0.33, thick, held, f));
};
const bar = (w: number, h: number) => (x: number, y: number) => Math.max(Math.abs(x) - w, Math.abs(y) - h), four = (w: number, h: number): [number, number][] => [[-w, -h], [w, -h], [w, h], [-w, h]];

test('the solver bends a plain beam the way the textbook does', () => {
  const m = fill(bar(100, 10), () => 5, 5, [-100, -10, 100, 10], four(100, 10)), a = box(m, 100, 70000, 5, () => 0, -100 / 20, 'clamp'), I = (5 * 20 ** 3) / 12; let tip = 0, n = 0; for (let i = 0; i < m.x.length; i++) if (m.x[i] > 99.99) { tip -= a.u[i * 2 + 1]; n++; }
  const G = 70000 / 2.66, want = (100 * 200 ** 3) / (3 * 70000 * I) + (1.2 * 100 * 200) / (G * 100); assert.ok(Math.abs(tip / n / want - 1) < 0.01, `${tip / n} ${want}`); assert.ok(Math.abs(a.back[1] - 100) < 0.01, 'the wall pushes back with the load');
  const at = Array.from(m.x, (x, i) => i).filter((i) => Math.abs(m.x[i]) < 6 && m.y[i] > 9.99); for (const i of at) { const s = (100 * (100 - m.x[i]) * 10) / I; assert.ok(Math.abs(a.s[i] / s - 1) < 0.03, `${a.s[i]} ${s}`); }
});
test('a hole in a plate triples the stress beside it, and the answer settles', () => {
  // Finite width, after Heywood: 3.14 on the gross section for a hole a fifth of the width.
  const got = [4, 2, 1].map((h) => { const m = fill((x, y) => Math.max(bar(120, 50)(x, y), 10 - Math.hypot(x, y)), (x, y) => Math.min(14, h + 0.3 * Math.max(0, Math.hypot(x, y) - 10)), h, [-120, -50, 120, 50], four(120, 50)); return Math.max(...box(m, 120, 70000, 1, () => 100, 0, 'slide').s); }); assert.ok(Math.abs(got[2] / 314 - 1) < 0.02, got.join()); assert.ok(Math.abs(got[1] / got[2] - 1) < 0.02, got.join());
});
test('no triangle is thin, and the pieces fill the outline', () => {
  for (const [w, h, s] of [[100, 10, 3], [60, 60, 7]]) { const m = fill(bar(w, h), () => s, s, [-w, -h, w, h], four(w, h)); let area = 0, worst = 1; for (let i = 0; i < m.el.length; i += 6) { const [a, b, c] = m.el.subarray(i, i + 3), t = (m.x[b] - m.x[a]) * (m.y[c] - m.y[a]) - (m.x[c] - m.x[a]) * (m.y[b] - m.y[a]), l = [[a, b], [b, c], [c, a]].reduce((v, [p, q]) => v + (m.x[p] - m.x[q]) ** 2 + (m.y[p] - m.y[q]) ** 2, 0); assert.ok(t > 0); area += t / 2; worst = Math.min(worst, (2 * Math.sqrt(3) * t) / l); } assert.ok(Math.abs(area / (4 * w * h) - 1) < 1e-3); assert.ok(worst > 0.3, String(worst)); }
});
test('a rounded corner settles and a sharp one never does', () => {
  const peak = (d: Drawing) => [0, 1, 2, 3].map((l) => run(d, l).peak), soft = peak(GOOD), sharp = peak({ ...GOOD, radius: 0 }); assert.ok(Math.abs(soft[3] / soft[2] - 1) < 0.08 && Math.abs(soft[2] / soft[1] - 1) < 0.08, soft.join()); assert.ok(sharp[3] > 1.6 * sharp[1] && sharp[3] > sharp[2] && sharp[2] > sharp[1], sharp.join());
});
test('the bracket: held right it pushes back, agrees with the hand sum, and glue flatters it', () => {
  const r = run(GOOD, 2), glue = run(GOOD, 2, 'glued'); assert.ok(Math.abs(r.back[1] - JOB.down) < 1 && Math.abs(r.back[0] + JOB.pull) < 1); assert.ok(Math.abs(r.mid / byHand(GOOD, JOB.down, JOB.pull) - 1) < 0.05, `${r.mid}`); assert.ok(glue.peak < 0.85 * r.peak); assert.ok(run(GOOD, 1, 'pin').loose);
  assert.ok(weigh(GOOD) <= JOB.heavy); const m = margins(GOOD, r.peak); assert.ok(m.yield > 0 && m.ultimate > 0 && m.life > 1); assert.equal(fact(GOOD).ok, true); for (const bad of [{ ...GOOD, thick: 4 }, { ...GOOD, metal: 0, thick: 9 }, { ...GOOD, metal: 2 }, { ...GOOD, radius: 0 }, FIRST_CUT]) { const f = fact(bad); assert.ok(!f.ok && f.why, JSON.stringify(bad)); }
});
test('another engineer asks about the load, the supports, the mesh and the hand sum, in turn', () => {
  const s = freshState(4), e = s.eng; s.office.mode = 'train'; redraw(e, GOOD); assert.match(questions(e)!, /load/); const sum = (id: string) => partSums(e).find((q) => q.id === id)!, solveAt = (level: number, hold: 'glued' | 'bolts', down = JOB.down) => e.solved.push({ level, hold, down, pull: JOB.pull, r: run(e.draw, level, hold, down) }); e.sums.part = { down: 540 }; solveAt(1, 'bolts', 540); assert.match(questions(e)!, /load/); assert.match(check(sum('down'), 540).says, /9.807/);
  e.sums.part.down = 5296; assert.match(questions(e)!, /No run/); solveAt(1, 'glued'); assert.match(questions(e)!, /held/); solveAt(1, 'bolts'); assert.match(questions(e)!, /one mesh/); solveAt(2, 'bolts'); assert.match(questions(e)!, /by hand/); e.sums.part.hand = Math.round(sum('hand').answer); assert.match(questions(e)!, /margin/); e.sums.part.margin = +sum('margin').answer.toFixed(2); assert.equal(release(s), null); assert.ok(done(e, 'part')); assert.equal(e.released!.fault, null);
  redraw(e, { thick: 9 }); assert.ok(!e.released && !e.solved.length, 'a new drawing needs new answers'); s.office.mode = 'open'; redraw(e, { thick: 4 }); assert.equal(release(s), null); assert.ok(e.released!.fault, 'an open shop makes what you drew');
});
test('right code passes everything, and each wrong line is caught by some case', () => {
  const good = LINES.map(() => 0); for (const c of CASES) assert.ok(fly1(good, c.id).ok, c.id); const only: Record<string, string> = { clock: 'hold', vote: 'gyro', stale: 'quiet', notch: 'bend', wind: 'gust', togo: 'late' };
  LINES.forEach((l, i) => { for (const k of [1, 2]) { const code = [...good]; code[i] = k; const caught = CASES.filter((c) => !fly1(code, c.id).ok).map((c) => c.id); assert.ok(caught.length, `${l.id} ${k}`); if (k === 1 && only[l.id]) assert.deepEqual(caught, [only[l.id]], l.id); } });
  const big = [...good]; big[1] = 1; assert.ok(fly1(big, 'old').ok, 'the last rocket never went that fast'); assert.ok(fly1(big, 'full', 'desk').ok, 'the desk computer has bigger numbers'); assert.match(fly1(big, 'full').halted!, /32,767/); assert.ok(!fly1(good, 'old').hit.includes('togo'));
});
test('code is loaded only after all of it ran in the box since the last change', () => {
  const s = freshState(9), e = s.eng; s.office.mode = 'train'; assert.equal(e.code.filter(Boolean).length, 4); assert.match(load(s)!, /not been run/); for (const c of CASES) logRun(e, c.id, 'box', fly1(e.code, c.id)); assert.match(load(s)!, /does not pass/); LINES.forEach((_, i) => edit(e, i, 0)); assert.match(load(s)!, /9 cases/); for (const c of CASES) logRun(e, c.id, 'desk', fly1(e.code, c.id, 'desk')); assert.match(load(s)!, /desk computer/); for (const c of CASES) logRun(e, c.id, 'box', fly1(e.code, c.id)); assert.equal(load(s), null); edit(e, 0, 1); assert.ok(!done(e, 'code'));
});
test('interfaces: seven real clashes, and each one missed breaks something', () => {
  assert.equal(new Set(ROWS.map((r) => r.id)).size, 25); assert.equal(DOCS.length, 5); const sets = new Set<string>(); for (let seed = 1; seed < 40; seed++) { const bad = clashes(seed); assert.equal(bad.size, 7); sets.add([...bad].sort().join()); for (const r of ROWS) assert.equal(theirs(seed, r), bad.has(r.id) ? r.clash : r.fits); assert.equal(jointFaults(seed, {}).length, 7); for (const q of jointSums(openEng(seed))) { assert.ok(q.answer > 0 && check(q, +q.answer.toFixed(q.digits)).ok, q.id); for (const [w] of q.slips) assert.ok(!check(q, w).ok, `${q.id} ${seed}`); } } assert.ok(sets.size > 30);
  const s = freshState(3); s.office.mode = 'train'; for (const r of ROWS) s.eng.called[r.id] = 'fits'; assert.match(close(s)!, /fit sums/); s.eng.sums.joints = Object.fromEntries(jointSums(s.eng).map((q) => [q.id, q.answer])); assert.match(close(s)!, /7 lines/); s.office.mode = 'open'; assert.equal(close(s), null); assert.equal(s.eng.closed!.faults.length, 7);
});
test('the numbers in the interface documents are what they say', () => {
  const near = (a: number, b: number, by: number) => assert.ok(Math.abs(a - b) < by, `${a} ${b}`); near(24.016 * 25.4, 610, 0.05); near(24.5 * 25.4, 622.3, 0.1); near(0.55 * 25.4, 13.97, 0.1); near(0.35 * 25.4, 8.9, 0.1); near(2.4 * 14.5038, 34.8, 0.1); near(2.9 * 14.5038, 42, 0.2); near(8300 * 4.448 / 1000, 36.9, 0.1); assert.ok(26 * 1.4 < 36.9 && 6500 * 4.448 / 1000 < 26 * 1.4); near(600 / 60 * 1.141, 11.4, 0.1); near(900 / 60 * 1.141, 17.1, 0.1); near(35 * 4.448, 156, 1); near(0.345 * 145.038, 50, 0.1); near(4 * 25.4, 101.6, 0.01);
});
test('where it would come down moves out over the sea and then never comes down', () => {
  const f = falls(freshState(1)); assert.ok(f.length > 200 && f.at(-1)!.h > 200e3); for (let i = 1; i < f.length; i++) assert.ok(f[i].far >= f[i - 1].far - 0.5, `${f[i].t}`); assert.ok(f[60].far < 80 && f[120].far > 600); const [x, y] = along(from([28.56, -80.57], 75, 500), 75); assert.ok(Math.abs(x - 500) < 0.5 && Math.abs(y) < 0.5); const b = TOWNS.find((t) => t.name === 'Bermuda')!, [bx, by] = along([b.lat, b.lon], 90); assert.ok(Math.hypot(bx, by) > 1450 && Math.hypot(bx, by) < 1650);
});
test('the obvious path is refused, there is a safe one, and lines too tight end a good flight', () => {
  for (const seed of [1, 2, 5, 9, 77]) { const s = freshState(seed), race = boats(seed); assert.ok(risk(s, { az: 90, left: 5, right: 5, how: 'box' }, race).all > LIMIT.all, `${seed}`); assert.ok(risk(s, { az: 70, left: 5, right: 5, how: 'box' }, race).all > 0.85 * LIMIT.all); assert.ok([76, 78, 80, 102, 105].some((az) => { const r = risk(s, { az, left: 5, right: 5, how: 'box' }, race); return r.all < LIMIT.all && r.one < LIMIT.one; })); }
  assert.equal(rangeFaults({ az: 80, left: 2, right: 6, how: 'box' }).length, 1); assert.equal(rangeFaults({ az: 80, left: 3 * SIGMA + 0.1, right: 6, how: 'box' }).length, 0); for (let seed = 0; seed < 14; seed++) for (const q of rangeWork(openEng(seed))) assert.ok(check(q, +q.answer.toFixed(q.digits)).ok, `${q.id} ${seed}`);
});
test('the switch: end the bad one, spare the healthy one, and count when blind', () => {
  const pts = falls(freshState(1)), go = (k: 'turn' | 'liar' | 'dark', when: (w: Watch) => boolean) => { const w = new Watch(k, pts, 6, 5); while (!w.ended) { w.tick(0.1); if (!w.ended && when(w)) w.cut(); } return w.ok; }, two = (w: Watch) => w.tracks.filter((v) => v !== null && Math.abs(v) > 6).length >= 2, one = (w: Watch) => w.tracks.some((v) => v !== null && Math.abs(v) > 6), rule = (w: Watch) => two(w) || (w.blind > 0 && w.blind >= w.allowed);
  for (const k of ['turn', 'liar', 'dark'] as const) assert.ok(go(k, rule), k); assert.ok(!go('liar', one)); assert.ok(!go('turn', () => false)); assert.ok(!go('dark', () => false)); assert.ok(!go('dark', (w) => w.blind > 0));
});
test('what is wrong on paper is found in flight, and an untouched office changes nothing', () => {
  const plain = fly(perfect().state); assert.ok(plain.ok); const p = perfect(), e = p.state.eng; engineer(p.state); assert.ok(fly(p.state).ok, fly(p.state).why); const lost = (f: () => void): string => { f(); const r = fly(p.state); assert.ok(!r.ok); return r.cause!; }; const keep = structuredClone(e);
  assert.equal(lost(() => { e.loaded = { faults: [] }; edit(e, 2, 1); p.state.office.mode = 'open'; assert.equal(load(p.state), null); }), 'The rocket tumbled'); Object.assign(e, structuredClone(keep)); assert.equal(lost(() => { e.plan.left = 1.5; assert.equal(license(p.state), null); }), 'The range destroyed a good rocket'); Object.assign(e, structuredClone(keep));
  assert.match(lost(() => { redraw(e, { thick: 4 }); assert.equal(release(p.state), null); }), /oxygen line/i); Object.assign(e, structuredClone(keep)); for (const r of ROWS) { e.closed = { faults: jointFaults(e.seed, {}).slice(0, 0).concat([{ part: r.part, step: 'Interface document', when: r.when, after: r.after, head: r.head, why: r.why }]) }; const f = fly(p.state); assert.ok(!f.ok, `${r.id} did nothing`); assert.equal(f.cause, r.head); }
  LINES.forEach((l) => { e.closed = { faults: [] }; e.loaded = { faults: [{ part: 'gnc', step: 'Flight code', ...l.fault }] }; assert.equal(fly(p.state).cause, l.fault.head, l.id); });
});
test('training asks for it in order, a new rocket starts it over, and old saves still open', () => {
  const s = freshState(2); assert.equal(owed(s, false), 'part'); engineer(s, ['part', 'joints']); assert.equal(owed(s, false), undefined); assert.equal(owed(s, true), 'code'); engineer(s); assert.equal(owed(s, true), undefined); const n = nextEng(s.eng, 88); assert.deepEqual(n.draw, s.eng.draw); assert.ok(!n.released && !n.licence && n.watched.turn);
  const old = JSON.parse(JSON.stringify(new Program(6).state)); delete old.eng; const got = reload({ getItem: () => JSON.stringify(old) } as unknown as Storage)!; assert.equal(got.eng.seed, old.seed); assert.ok(fly(got));
});
