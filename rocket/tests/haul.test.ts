import test from 'node:test';
import assert from 'node:assert/strict';
import { PARTS, part, type PartId } from '../src/sim/catalog';
import { fly } from '../src/sim/flight';
import { Crane, Drive, RIDES } from '../src/sim/haul';
import { AISLE, route } from '../src/sim/plan';
import { Program } from '../src/sim/program';
import { RECIPES } from '../src/sim/shop';
import { luck } from '../src/sim/shop/process';
import { ON, jobFor, startRig } from '../src/sim/rigs';
import { GOLDEN, make, ORDER } from './golden';
import { perfect } from './helpers';
import { CAREFUL, operate } from './operators';

/** Steers from point to point at a walking pace, slowing for corners. */
function follow(d: Drive, way: [number, number][], fast = 0.45): void {
  d.raise = 1; for (let t = 0; t < 1.2; t += 0.05) d.tick(0.05); d.raise = 0;
  for (const [x, z] of way) for (let t = 0; t < 200; t += 0.05) {
    const dx = x - d.x, dz = z - d.z, far = Math.hypot(dx, dz); if (far < (x === way[way.length - 1][0] ? 0.4 : 1.3)) break; let off = Math.atan2(-dx, -dz) - d.yaw; off = Math.atan2(Math.sin(off), Math.cos(off));
    d.steer = Math.max(-1, Math.min(1, off * 2)); d.go = Math.abs(off) > 0.5 ? 0.14 : Math.min(fast, 0.12 + far * 0.2); d.tick(0.05); assert.ok(t < 199, `stuck at ${d.x.toFixed(1)}, ${d.z.toFixed(1)} on the way to ${x}, ${z}: ${d.lastHit}`);
  }
  d.go = 0; d.raise = -1; for (let t = 0; t < 4; t += 0.05) d.tick(0.05);
}
const toDock = (d: Drive): [number, number][] => { const side = d.z < 0 ? AISLE.north : AISLE.south, x0 = d.x; return d.z < 0 ? [[x0, side], [AISLE.cross, side], [AISLE.cross, AISLE.south - 1.5], [-11, 5], [-6, 4.8]] : [[x0, side], [AISLE.cross, side], [AISLE.cross + 0.6, 5.5], [-11, 5], [-6, 4.8]]; };

test('every part that rides can be driven to the dock without a mark on it', () => {
  for (const id of Object.keys(RIDES) as PartId[]) { const d = new Drive(id); d.cover = true; d.straps = 4; follow(d, toDock(d)); assert.equal(d.waiting, false, `${id} at ${d.x.toFixed(1)}, ${d.z.toFixed(1)}, ${d.v}`); assert.deepEqual([...d.marks], [], `${id} ${d.lastHit} ${d.shock}`); }
});
test('a fast one hits things, a bare one gets dirty, a loose one slides, a careless one falls', () => {
  const d = new Drive('gnc'); d.cover = true; d.straps = 4; d.raise = 1; d.tick(1); d.raise = 0; d.go = 1; d.tick(14); assert.ok(d.marks.has('bumped') && d.shock > 1, `${d.shock}`); assert.ok(d.lastHit);
  const bare = new Drive('payload'); bare.straps = 4; follow(bare, toDock(bare)); assert.deepEqual([...bare.marks], ['dusty']);
  const loose = new Drive('s2Engine'); loose.cover = true; loose.raise = 1; loose.tick(3); loose.raise = 0; loose.go = 0.9; for (let i = 0; i < 400 && !loose.dropped; i++) { loose.steer = Math.sin(i * 0.11) > 0 ? 1 : -1; loose.tick(0.05); } assert.ok(loose.dropped);
});
/** Lines it up, waits for the swing to die, and creeps down. */
function land(c: Crane, down: number, roll = 0, tilt = 0): void {
  c.roll = roll; c.tilt = tilt; for (let t = 0; t < 200 && !c.landed; t += 0.05) { const [x, y, z] = c.at; c.steady = true; const near = Math.hypot(c.hook[0], c.hook[2]) < 0.01; c.slow = y < 0.3; c.ask = [Math.max(-1, Math.min(1, -c.hook[0] * 2.5)), near ? (y > 0.3 ? -0.7 : -down) : 0, Math.max(-1, Math.min(1, -c.hook[2] * 2.5))]; void x; void z; c.tick(0.05); }
}
test('the crane: slow, level and lined up leaves nothing, and each way to be careless leaves its own mark', () => {
  for (const [args, marks] of [[[0.8], []], [[0.8, 1.2], ['twisted']], [[0.8, 0, 0.9], ['cocked']]] as const) { const c = new Crane('payload', (n) => luck(5, n)); land(c, args[0], args[1] ?? 0, args[2] ?? 0); assert.ok(c.landed, c.says); assert.deepEqual([...c.marks], marks); }
  const fast = new Crane('payload', () => 0.5); fast.hook = [0, 1, 0]; fast.roll = fast.tilt = 0; fast.ask = [0, -1, 0]; fast.tick(6); assert.ok(fast.landed && fast.marks.has('slammed'));
  const wrong = new Crane('payload', () => 0.5); land(wrong, 0.8, 5); assert.ok(!wrong.landed); assert.match(wrong.says, /line up/);
  const swinging = new Crane('payload', () => 0.5); swinging.ask = [-1, 0, 0]; let most = 0; for (let i = 0; i < 60; i++) { swinging.tick(0.05); if (i > 24) swinging.ask = [0, 0, 0]; most = Math.max(most, Math.abs(swinging.swing[0])); } assert.ok(most > 0.05, `${most}`);
});
test('a part has to be fetched, the way over is remembered, and it comes out in flight', () => {
  const p = perfect(); assert.ok(fly(p.state).ok); p.pull('payload'); delete p.state.moved.payload; assert.ok(p.away('payload')); p.arrive('payload', ['bumped'], 3.1); assert.ok(!p.away('payload')); p.setDown('payload', []); for (const s of PARTS) if (!p.installed(s.id) && !s.sub) p.install(s.id);
  const f = fly(p.state); assert.ok(!f.ok); assert.match(f.why!, /3\.1 g/);
  p.pull('payload'); p.setDown('payload', ['twisted']); assert.equal(p.get('payload').faults!.length, 2); p.pull('payload'); p.setDown('payload', []); assert.equal(p.get('payload').faults!.length, 1, 'putting it in again undoes a bad landing, not a bad ride');
  p.pull('payload'); p.dropped('payload'); assert.equal(p.get('payload').status, 'todo');
});
test('work done on the real machines by a careful person passes, like the plan would', () => {
  for (const seed of [3, 4, 5]) { const p = new Program(seed), step = p.step.bind(p), kinds = new Set<string>(); let used = 0;
  p.step = (id, op, set, hand) => { const job = jobFor(id, op, set, p.state.work[id]?.n ?? {}); if (!job || RECIPES[id].ops.find((o) => o.id === op)!.blocked?.(p.state.work[id]?.n ?? {})) return step(id, op, set, hand); used++; kinds.add(job.kind); const r = operate(startRig(job.kind, job.plan, p.state.work[id]?.serial ?? 9, job.there), CAREFUL[job.kind]).finish(); assert.equal(r.scrap, undefined, `${id} ${op}`); return step(id, op, set, { cover: 1, pace: 0, steady: 1, rig: r }); };
  for (const id of ORDER) { assert.ok(GOLDEN[id]); const no = make(p, id); assert.equal(no, null, `${id}: ${no}`); assert.deepEqual(p.get(id).faults, [], id); p.accept(id); }
  assert.ok(used >= 25, `${used}`); assert.deepEqual([...new Set(Object.values(ON))].filter((k) => !kinds.has(k)), [], 'every machine has had a turn'); }
});
test('every machine step exists, and a wreck scraps the part', () => {
  for (const k of Object.keys(ON)) { const [id, op] = k.split('/'); assert.ok(RECIPES[id as 'pump'].ops.some((o) => o.id === op), k); }
  const p = new Program(3); p.step('gasgen', 'body', { metal: 'Hastelloy X', mix: 7 }, { cover: 1, pace: 0, steady: 1, rig: { set: {}, marks: ['witness'] } }); assert.equal(p.state.work.gasgen!.n['mark.body'], 'witness');
  p.scrap('gasgen'); const r = p.step('gasgen', 'body', { metal: 'Titanium', mix: 7 }, { cover: 1, pace: 0, steady: 1, rig: { set: {}, marks: [], saw: 'A white flash.', scrap: 'It burned.' } }); assert.equal(r!.scrap, 'It burned.'); void part;
});
