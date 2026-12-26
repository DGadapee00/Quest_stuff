import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { PARTS } from '../src/sim/catalog';
import { DOCS, TOPICS } from '../src/sim/eng';
import { STEPS } from '../src/sim/dev';
import { SHEETS, find, has, page, sheetFor } from '../src/sim/manual';
import { JOINTS, WORDS } from '../src/sim/manual/words';
import { chapters } from '../src/sim/path';
import { LESSONS } from '../src/sim/practice';
import { freshState } from '../src/sim/program';
import { REAL } from '../src/sim/reference';
import { startRig, type RigKind } from '../src/sim/rigs';
import { RECIPES } from '../src/sim/shop';
import { ARTICLES } from '../src/sim/stand';
import { GAUGES, VALVES } from '../src/sim/stand/pid';

const KINDS = Object.keys(LESSONS) as RigKind[], s = freshState(1);
test('everything in the building has a page, and every link leads somewhere', () => {
  for (const id of [...KINDS.map((k) => `rig ${k}`), ...Object.keys(RECIPES).map((k) => `part ${k}`), ...ARTICLES.map((a) => `test ${a.id}`), ...TOPICS.map(([t]) => `eng ${t}`), ...STEPS.map(([k]) => `dev ${k}`), 'lathe', 'mill', 'bench', 'torch', 'wrench', 'pid', 'stand', 'valves', 'units', 'words']) assert.ok(has(id), id);
  assert.equal(new Set(SHEETS.map((p) => p.id)).size, SHEETS.length); for (const p of SHEETS) { const list = p.blocks(s); assert.ok(list.length, p.id); assert.ok(p.says && p.says.length < 130, `${p.id}: ${p.says}`); for (const b of list) { if (b.k === 'link') assert.ok(has(b.to), `${p.id} links to ${b.to}`); if (b.k === 'step') assert.ok(b.t, p.id); if (b.k === 'pair') assert.ok(b.a && b.b, `${p.id}: ${b.a}`); } }
  for (const mode of ['new', 'train', 'open'] as const) { s.office.mode = mode; for (const c of chapters(s)) for (const m of c.marks) { const id = sheetFor(m.go, s); assert.ok(has(id), `${m.id} has no page`); if (m.id !== 'letter' && !(m.go.place === 'office')) assert.notEqual(id, 'now', `${m.id} only leads to the front page`); } }
});
test('every line between two teams is explained, and none is given away', () => {
  for (const r of DOCS.flatMap((d) => d.rows)) { const says = JOINTS[r.id]; assert.ok(says?.length > 40, r.id); assert.ok(!says.includes(r.clash), `${r.id} gives it away`); } assert.equal(Object.keys(JOINTS).length, DOCS.flatMap((d) => d.rows).length); assert.match(JOINTS.bits, /not K band/);
});
test('every tag on the drawing is in the guide', () => { const text = JSON.stringify(page('valves').blocks(s)); for (const t of [...VALVES, ...GAUGES]) assert.ok(text.includes(t.tag), t.tag); });
test('looking a word up finds it', () => {
  for (const [q, id] of [['kbaud', 'words'], ['K band', 'words'], ['p&id', 'pid'], ['P&ID', 'pid'], ['grinder', 'rig grinder'], ['critical path', 'plan'], ['data link', 'eng joints'], ['ROV-105', 'valves'], ['turbopump', 'part pump'], ['psi', 'units'], ['solder', 'bench']] as const) assert.ok(find(q, s).some((f) => f.id === id), `${q}: ${find(q, s).map((f) => f.id)}`);
  assert.deepEqual(find('zzqx', s), []); assert.deepEqual(find('a', s), []); assert.equal(new Set(WORDS.map(([a]) => a)).size, WORDS.length);
});
test('the page of a part shows how far it is', () => {
  const st = freshState(2), at = () => page('part gasgen').blocks(st).filter((b) => b.k === 'step').findIndex((b) => b.k === 'step' && b.is === 'now'); assert.equal(at(), 0); st.work.gasgen = { recipe: 'gasgen', serial: 1, n: {}, asked: 0, log: [{ op: 'body', name: '', set: '', saw: '' }, { op: 'mr', name: '', set: '', saw: '' }] }; assert.equal(at(), 2); st.work.gasgen.scrapped = 'x'; assert.equal(at(), 0);
});
test('every machine stands on a real one, with a source, and stays inside what the real one can do', () => {
  for (const id of [...KINDS, 'lathe', 'mill', 'bench', 'torch', 'wrench'] as (keyof typeof REAL)[]) { const r = REAL[id]; assert.ok(r, id); assert.ok(r.machine && r.what && r.facts.length && r.ours && r.from, id); assert.match(r.link, /^https:\/\//); }
  const top = (k: RigKind, c: string) => startRig(k, LESSONS[k].plan, 1).controls.find((q) => q.id === c)!.max;
  for (const [k, c, most] of [['saw', 'speed', 107], ['jet', 'pump', 4140], ['printer', 'watts', 400], ['xray', 'kv', 225], ['tapper', 'rpm', 1500], ['pocket', 'rpm', 12000], ['shaker', 'hz', 2400], ['stirrer', 'rpm', 3000]] as const) assert.ok(top(k, c) <= most, `${k} goes past the real one`);
  const doc = '../docs/machines.md', file = new URL(doc, import.meta.url); assert.ok(existsSync(file)); const text = readFileSync(file, 'utf8'); for (const r of Object.values(REAL)) assert.ok(text.includes(r.link) && text.includes(r.machine), `${r.machine} is not in the list of sources`);
  assert.equal(PARTS.length > 0, true);
});
