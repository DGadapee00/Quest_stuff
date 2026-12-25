import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FORMULAS } from '../src/sim/formulas';
import { ASKS, SIGN_ON, SUMS, drill } from '../src/sim/office';
import { STEPS, openDev, sumsOf } from '../src/sim/dev';
import { ARTICLES } from '../src/sim/stand';
import { stack } from '../src/sim/eng/icd';
import type { PartId } from '../src/sim/catalog';

const { set } = JSON.parse(readFileSync('src/world/formulas.json', 'utf8')) as { set: Record<string, unknown> };
test('every sum shows its formula', () => {
  const titles = [...SUMS, ...(Object.keys(SIGN_ON) as PartId[]).map((id) => drill(id, 0)), ...ARTICLES.flatMap((a) => a.statics.sums), ...stack(1), ...ASKS.map((a) => a.sum), ...STEPS.flatMap(([k]) => sumsOf(openDev(1), k))].map((s) => s.title);
  for (const f of ['src/sim/eng/index.ts', 'src/sim/eng/range.ts', 'src/sim/stand/articles.ts']) for (const m of readFileSync(f, 'utf8').matchAll(/(?:id: '\w+', title: |\bsum\('\w+', )'([^']+)', (?:ask: )?['`]/g)) titles.push(m[1]);
  assert.ok(titles.length > 70, String(titles.length)); assert.deepEqual(titles.filter((t) => !FORMULAS[t]), []); assert.deepEqual(Object.keys(FORMULAS).filter((t) => !titles.includes(t)), []);
});
test('every formula has been typeset (npm run formulas)', () => { for (const f of Object.values(FORMULAS)) for (const t of [...f.tex, ...f.key.map(([k]) => k)]) assert.ok(set[t], t); });
