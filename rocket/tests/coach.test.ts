import assert from 'node:assert/strict';
import test from 'node:test';
import { Program } from '../src/sim/program';
import { jobFor, startRig, type RigKind } from '../src/sim/rigs';
import { follow } from './follow';
import { ORDER, make } from './golden';
import { LESSONS, practise, review } from '../src/sim/practice';

const only = process.env.ONLY;
for (const kind of (Object.keys(LESSONS) as RigKind[]).filter((k) => !only || only.split(',').includes(k))) test(`the coach, ${kind}: a slow beginner who only does what it says gets a good piece`, () => {
  for (let go = 1; go <= 8; go++) { const r = practise(kind, go), hole = r.hides, { cues, log } = follow(kind, r, go), v = review(r, hole); assert.ok(v.good, `${go} ${JSON.stringify(v)} ${log.slice(-30).join('\n')}`); if (go === 1) console.log(kind, r.time.toFixed(0), 's', cues.length); for (const c of cues) assert.ok(c.say.length < 125 && /[.!]$/.test(c.say), c.say); }
});
/** The rocket itself: every step that has a machine is done on it, by the beginner, with the real job card. */
for (const seed of [3, 11]) test(`the coach, on every machine step of rocket ${seed}: nothing is wrong with any part`, () => {
  const p = new Program(seed), step = p.step.bind(p), ran = new Set<string>(), used = new Set<string>();
  p.step = (id, op, set, hand) => { const a = p.state.work[id], job = jobFor(id, op, set, a?.n ?? {}); if (!job) return step(id, op, set, hand); const r = startRig(job.kind, job.plan, a?.serial ?? p.state.seed, job.there), { log } = follow(job.kind, r, seed + ran.size); ran.add(`${id}/${op}`); used.add(job.kind); const rig = r.finish(); assert.equal(rig.scrap ?? '', '', `${id}/${op} ${log.slice(-12).join('\n')}`); assert.deepEqual(rig.marks, [], `${id}/${op} ${log.slice(-30).join('\n')}`); return step(id, op, set, { cover: 1, pace: 0, steady: 1, rig }); };
  for (const id of ORDER) { const no = make(p, id); assert.equal(no, null, `${id}: ${no}`); assert.deepEqual(p.get(id).faults ?? [], [], id); p.accept(id); } console.log(ran.size, 'steps on', used.size, 'machines');
});
