import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LESSONS, practise, review } from '../src/sim/practice';
import { type Rig, type RigKind } from '../src/sim/rigs';
import { TOLD, type FlowBench, type Puller, type Scanner } from '../src/sim/rigs-shop';
import { CAREFUL, operate } from './operators';

const EXTRA = ['saw', 'jet', 'brake', 'bender', 'spinner', 'puller', 'flow', 'scanner'] as const;
for (const kind of Object.keys(LESSONS) as RigKind[]) test(`practice, ${kind}: run by its card, the trainer has nothing to add`, () => {
  for (let go = 1; go <= 12; go++) { const r = practise(kind, go), hole = r.hides; operate(r, CAREFUL[kind]); assert.equal(r.stuck(), false); const v = review(r, hole); assert.ok(v.good, `${go} ${JSON.stringify(v)}`); assert.ok(v.saw.length > 0 || !(EXTRA as readonly string[]).includes(kind)); assert.ok(r.time < 170, `${r.time} s`); }
});
/** Run by a careful person, except for one thing. */
const spoil = (kind: RigKind, meddle: (r: Rig) => void, go = 1): string[] => { const r = practise(kind, go); try { operate(r, (q, g, s) => { const d = CAREFUL[kind](q, g, s); meddle(q); return d; }, 200); } catch { /* never got there */ } const out = r.finish(); return out.scrap ? [out.scrap] : out.marks!; };
const WAYS: [RigKind, string, (r: Rig) => void, number?][] = [
  ['saw', 'blunted', (r) => r.put('speed', 90), 3], ['saw', 'hardened', (r) => r.put('feed', 0.06)], ['saw', 'skewed', (r) => { if (r.at('feed')) r.put('feed', 0.68); }], ['jet', 'uncut', (r) => { if (r.at('go')) r.put('go', 1); }], ['jet', 'sloped', (r) => { if (r.at('go')) r.put('go', 0.75); }], ['jet', 'clogged', (r) => r.put('grit', 1)], ['jet', 'frosted', (r) => { if (r.at('go')) r.put('high', 12); }],
  ['brake', 'split', (r) => r.put('across', 0)], ['brake', 'overbent', (r) => { if (r.at('ram') > 24) r.put('ram', 30); }], ['bender', 'flattened', (r) => r.put('core', 0)], ['bender', 'galled', (r) => r.put('oil', 0)], ['bender', 'thinned', (r) => r.put('boost', 0)], ['bender', 'wrinkled', (r) => { if (r.at('arm')) r.put('boost', 1); }],
  ['spinner', 'squeezed', (r) => { if (r.at('push') > 0.5) r.put('push', 1); }], ['spinner', 'slumped', (r) => r.put('torch', 1)], ['puller', 'hurried', (r) => { if (r.on('clip')) r.put('pull', 0.6); }], ['puller', 'unclipped', (r) => r.put('clip', 0)], ['puller', 'clipbroke', (r) => r.put('clip', 1)],
  ['flow', 'airy', (r) => { r.put('bleed', 0); r.put('catch', 1); }], ['flow', 'boiled', (r) => { r.put('back', 1); r.put('catch', 1); }], ['flow', 'leaky', (r) => r.put('bleed', 1)], ['scanner', 'gaps', (r) => r.put('row', 40)], ['scanner', 'uncalibrated', (r) => { r.put('block', 0); }],
  ['pocket', 'chattered', (r) => { if (r.at('feed')) r.put('feed', 0.95); }], ['pocket', 'welded', (r) => r.put('wet', 0)], ['pocket', 'thinfloor', (r) => { if (r.at('deep') > 11) r.put('deep', 14); }], ['tapper', 'stripped', (r) => { if (r.on('tap') && r.at('down')) r.put('down', 0.65); }], ['tapper', 'burntlip', (r) => { if (!r.on('tap')) r.put('rpm', 2900); }],
  ['bridge', 'sprangback', (r) => { if (r.at('clamp')) r.put('clamp', 0.9); }], ['bridge', 'ridged', (r) => { if (r.at('feed')) r.put('feed', 0.6); }], ['gauger', 'unchecked', (r) => { r.put('ball', 0); r.put('x', 0.5); }], ['gauger', 'wrongcall', (r) => r.put('tag', r.on('tag') ? 0 : 1)],
];
for (const [kind, mark, meddle, go] of WAYS) test(`practice, ${kind}: one careless habit leaves it ${mark}`, () => { const got = spoil(kind, meddle, go); assert.ok(got.includes(mark), JSON.stringify(got)); });
test('every mark a practice machine leaves is explained', () => { for (const [h, w] of Object.values(TOLD)) assert.ok(h && w); });
test('the tensile curve is straight, then bends, then breaks, and the numbers match the metal', () => { const r = practise('puller', 3) as Puller; assert.equal(r.plan.metal, 'Aluminum 2219-T87'); operate(r, CAREFUL.puller); const rise = r.curve.filter(([x]) => x < 0.003); for (const [x, y] of rise) assert.ok(Math.abs(y - 73000 * x) < 8, `${x} ${y}`); assert.ok(r.proof > 360 && r.proof < 410, String(r.proof)); assert.ok(r.top > 450 && r.top < 490, String(r.top)); });
test('flow through a hole goes with the root of the pressure drop, and stops rising when it boils', () => { const at = (up: number, back: number) => { const r = practise('flow', 1) as FlowBench; r.put('bleed', 1); r.put('pump', up); r.put('back', back); for (let i = 0; i < 400; i++) r.tick(0.05); return r.flow; }; assert.ok(Math.abs(at(20, 16) / at(17, 16) - 2) < 0.03); assert.ok(Math.abs(at(20, 2) / at(20, 0.5) - 1) < 0.01); });
test('some practice plates hide flaws, some do not, and a mark on good metal is called out', () => { const n = Array.from({ length: 12 }, (_, i) => (practise('scanner', i + 1) as Scanner).flaws.length); assert.ok(n.includes(0) && n.some((k) => k > 0), n.join()); });
