import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fly } from '../src/sim/flight';
import { ASKS, LINE, LIMITS, NEEDS, PEOPLE, SUMS, TASKS, WALK, answered, board, builtWrong, check, gate, holdUps, next, openOffice, plan, seatOf, theirs, waitingOnYou, type Seat } from '../src/sim/office';
import { PARTS, part } from '../src/sim/catalog';
import { modeOf, MODES } from '../src/sim/modes';
import { Program } from '../src/sim/program';
import { secondLook, seat, tell } from '../src/sim/specialists';
import { TORQUE } from '../src/sim/joint';
import { develop } from './dev-hand';
import { make, ORDER } from './golden';

const SEATS = PEOPLE.map((p) => p.seat), start = (mine: Seat[], mode: 'train' | 'open' = 'train'): Program => { const p = new Program(5); p.state.office = openOffice(mode); p.state.office.walk = WALK.length; for (const s of SEATS) if (!mine.includes(s)) seat(p.state, s, true); return p; };
const run = (p: Program, secs: number) => { for (let t = 0; t < secs; t += 0.5) p.tick(0.5); }, book = (p: Program) => { p.tick(0.1); for (let k = 0; k < 4; k++) { for (const s of SUMS) if (!theirsLine(p, s.id)) p.state.office.sums[s.id] = +s.answer.toFixed(s.digits); p.tick(0.1); } if (!p.state.office.sized) board.size(p.state.office); }, theirsLine = (p: Program, id: string) => !!p.state.office.team?.[LINE[id]];
const tellAll = (p: Program, off = 1) => { for (const a of waitingOnYou(p.state.office)) { const r = tell(p, a.id, a.sum.answer * off); assert.ok(r.ok, r.says); } };

test('every question can be answered, and names a real part and a real failure', () => {
  for (const a of ASKS) { assert.equal(seatOf(a.part), a.from, a.id); assert.notEqual(a.from, a.to); assert.ok(check(a.sum, +a.sum.answer.toFixed(a.sum.digits)).ok, a.id); assert.ok(modeOf(a.fault)! in MODES); for (const [w] of a.sum.slips) assert.ok(!check(a.sum, w).ok, `${a.id}: ${w}`); }
  for (const s of SEATS) { assert.ok(ASKS.some((a) => a.to === s) && ASKS.some((a) => a.from === s) && LIMITS.some((l) => l.from === s), s); assert.ok(s === 'systems' || LIMITS.some((l) => seatOf(l.part) === s), s); } for (const l of LIMITS) assert.ok(part(l.part).features.some((f) => f.id === l.feature), `${l.part} ${l.feature}`);
});
test('with specialists in every other seat, one seat is enough to reach orbit', () => {
  for (const me of SEATS) {
    const p = start([me]); book(p); assert.ok(p.state.office.sized, `${me} ${JSON.stringify(p.state.office.marked)}`); tellAll(p); const o = p.state.office;
    if (me === 'systems') { for (const n of NEEDS) o.proof[n.id] = n.best; board.match(o); o.order = TASKS.map((t) => t.id); o.critical = holdUps(o.order); assert.equal(board.schedule(o), null); }
    o.mode = 'open'; run(p, 400); // the player's own benches are played elsewhere
    for (let k = 0; k < 3; k++) { for (const id of ORDER) if (seatOf(id) === me && p.get(id).status === 'todo') { assert.equal(make(p, id), null, id); p.accept(id); } for (const x of PARTS) if (seatOf(x.id) === me && p.get(x.id).status === 'todo') { p.submit(x.id, Object.fromEntries(x.features.map((f) => [f.id, f.max ? f.max / 2 : f.nominal]))); p.accept(x.id); } run(p, 400); while (p.nextInstall()) { const id = p.nextInstall()!; p.install(id); if (id === 'loxFlange') p.state.bolts = p.state.bolts.map(() => TORQUE.target); } }
    assert.ok(p.complete(), `${me}: ${PARTS.filter((x) => p.get(x.id).status !== 'installed' && !x.sub).map((x) => `${x.id} ${p.get(x.id).status}`)}`); for (const x of PARTS) if (theirs(o, x.id)) assert.deepEqual([p.badFeatures(x.id), p.get(x.id).faults], [[], []], x.id);
    const f = fly(p.state, 0.1, { faults: [], prop: 1, hold: 1 } as never); assert.ok(f.ok, `${me}: ${f.root?.head}`);
  }
});
test('they wait for your number, and only that part waits', () => { const p = start(['propulsion']); book(p); run(p, 300); assert.equal(p.get('downcomer').status, 'todo'); assert.ok(['ready', 'installed'].includes(p.get('fuelLine').status)); assert.match(next(p.state).text, /needs a number/); tellAll(p); run(p, 200); assert.ok(['ready', 'installed'].includes(p.get('downcomer').status)); });
test('a wild number comes back, and a wrong one that looks right does not', () => {
  const p = start(['propulsion']); book(p); assert.equal(tell(p, 'loxall', 6.21).ok, false); assert.ok(!('loxall' in (p.state.office.told ?? {}))); const r = tell(p, 'loxall', 50); assert.ok(r.ok); assert.doesNotMatch(r.says, /wrong/); assert.equal(secondLook(p, 'loxall').ok, false); assert.equal(answered(p.state.office).length, 1);
  for (const a of waitingOnYou(p.state.office)) tell(p, a.id, a.sum.answer); run(p, 200); assert.equal(p.get('downcomer').faults![0].mode, 'starveOx'); assert.equal(builtWrong(p.state.office, 'downcomer').length, 1);
  const cash = p.state.books.cash; assert.match(tell(p, 'loxall', 55.9).says, /made again/); assert.ok(p.state.books.cash < cash); run(p, 200); assert.deepEqual(p.get('downcomer').faults, []);
});
test('a part built to your wrong number is lost on their stand, and they ask again', () => { const p = start(['structures']); book(p); tellAll(p); tell(p, 'outlet', 60); run(p, 300); develop(p.state, ['loads', 'flaws']); run(p, 900); assert.ok(!('outlet' in p.state.office.told!)); assert.match(p.state.office.back!.outlet, /failed on the stand/); assert.equal(p.get('pump').status, 'todo'); });
test('the others work from your line in the book, right or wrong', () => { const p = start(['propulsion']); for (const id of ['tw', 'burn', 'pc', 'flow', 'pump']) p.state.office.sums[id] = +SUMS.find((s) => s.id === id)!.answer.toFixed(2); p.state.office.sums.tw = 1.8; p.tick(0.1); assert.ok(p.state.office.sums.head > 59); board.size(p.state.office); assert.match(p.state.office.marked.head.says, /Tomas worked this from/); });
test('a filled seat is theirs until you take it back', () => { const p = start(['propulsion'], 'open'); assert.match(gate(p.state, 's1Tank')!, /Tomas has this one/); assert.equal(p.claim('s1Tank'), false); seat(p.state, 'structures', false); assert.equal(gate(p.state, 's1Tank'), null); assert.ok(p.claim('s1Tank')); for (const s of SEATS) seat(p.state, s, false); assert.equal(p.state.office.team, undefined); });
test('the critical path is every job where a lost week moves the finish', () => { const order = TASKS.map((t) => t.id), c = holdUps(order); assert.deepEqual([...c].sort(), [...plan(order).critical].sort()); assert.ok(!c.includes('nose')); assert.equal(plan(order, 'nose').weeks, plan(order).weeks); });
