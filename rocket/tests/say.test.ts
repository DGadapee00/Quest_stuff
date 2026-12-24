import test from 'node:test';
import assert from 'node:assert/strict';
import { RECIPES } from '../src/sim/shop';
import { isChoice, start, ready, type Choice, type RecipeId } from '../src/sim/shop/process';
import { order, say } from '../src/sim/shop/say';
import { GEAR } from '../src/sim/space/descent';
import { GOLDEN, ORDER } from './golden';

/** Every list a careful person answers, with the answer they give. */
const asked: { k: Choice; right: string }[] = []; const seen = new Set<string>();
for (const id of ORDER as RecipeId[]) for (const d of GOLDEN[id]) { const op = RECIPES[id].ops.find((o) => o.id === d[0])!; for (const k of op.knobs) if (isChoice(k) && typeof d[1] === 'object' && !seen.has(`${id}/${op.id}/${k.id}`)) { seen.add(`${id}/${op.id}/${k.id}`); asked.push({ k, right: String(d[1]![k.id]) }); } }
const chance = asked.reduce((a, { k }) => a + 1 / k.choices.length, 0) / asked.length;

test('neither the place in the list nor the length of an answer gives it away', () => {
  assert.ok(asked.length > 130, `${asked.length}`);
  for (let serial = 1; serial < 40; serial++) for (const at of [0, -1]) { const hit = asked.filter(({ k, right }) => order(k, serial * 7919).at(at) === right).length / asked.length; assert.ok(hit < chance + 0.14, `always number ${at}: ${hit.toFixed(2)} against ${chance.toFixed(2)}`); }
  for (const pick of [Math.max, Math.min]) { const hit = asked.filter(({ k, right }) => { const long = k.choices.map((c) => say(k, c).length); return long[k.choices.indexOf(right)] === pick(...long); }).length / asked.length; assert.ok(hit < chance + 0.1, `by length: ${hit.toFixed(2)} against ${chance.toFixed(2)}`); }
});
test('nothing is chosen for you, and no two answers read the same', () => {
  for (const r of Object.values(RECIPES)) for (const op of r.ops) { const s = start(op), lists = op.knobs.filter(isChoice); assert.equal(ready(op, s), !lists.length); for (const k of lists) { const said = k.choices.map((c) => say(k, c)); assert.equal(new Set(said).size, said.length, `${r.id} ${op.id}`); assert.ok(said.every((c) => c.length < 56)); assert.deepEqual([...order(k, 5)].sort(), [...k.choices].sort()); } }
  for (const g of GEAR) if (g.choices) for (const c of g.choices) assert.equal(say({ id: g.id, label: g.label, choices: g.choices }, c), c);
});
