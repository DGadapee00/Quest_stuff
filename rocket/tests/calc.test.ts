import { ASKS, SIGN_ON, SUMS, answerTo, check, drill } from '../src/sim/office';
import { STEPS, openDev, sumsOf } from '../src/sim/dev';
import { WORKED } from '../src/sim/worked';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Calc, numbers, work } from '../src/sim/calc';

const type = (...k: string[]): number => { const c = new Calc(); for (const q of k) assert.ok(c.press(q), q); assert.ok(c.equals(), `${c.text} ${c.says}`); return c.ans; };
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) <= Math.abs(b) * 1e-7 + 1e-12, `${a} is not ${b}`);

test('sums follow the usual order', () => { near(type(...'2+3×4'), 14); near(type(...'(2+3)×4'), 20); near(type(...'8÷4÷2'), 1); near(type('2', 'xʸ', '3', 'xʸ', '2'), 512); near(type('−', '3', 'x²'), -9); near(type(...'5−−2'), 7); near(type(...'2(3+4)'), 14); near(type('2', 'π'), 2 * Math.PI); near(type(...'1.5×', '.', '5'), 0.75); });
test('angles are in degrees', () => { near(type('sin', ...'30'), 0.5); near(type('tan⁻¹', '1'), 45); near(type('sin⁻¹', ...'0.5)', '×', '2'), 60); });
test('roots, logs and powers of ten', () => { near(type('√', ...'9)+1'), 4); near(type('∛', ...'27'), 3); near(type('ln', 'eˣ', '2'), 2); near(type('log', ...'1000'), 3); near(type('1', '÷', '2', 'EXP', '3'), 0.0005); near(type('4', 'EXP', '−', '2'), 0.04); near(type('2', '−', '4', 'EXP', '1'), -38); });
test('a sum that cannot be done says why', () => { for (const [k, w] of [['1÷0', /zero/], ['3+', /half way/], ['3)', /too many/], ['√(0−1', /no such/]] as const) assert.throws(() => work([...k]), w); });
test('the answer carries on into the next sum', () => { const c = new Calc(); for (const k of '6×7=') c.press(k); c.press('+'); c.press('1'); c.equals(); assert.equal(c.ans, 43); for (const k of '2×') c.press(k); c.press('Ans'); c.equals(); assert.equal(c.ans, 86); c.press('5'); assert.equal(c.text, '5'); assert.equal(c.last, '2×Ans'); });
test('a result too small or large to write out still goes back in whole', () => { const c = new Calc(); for (const k of '1÷4000000=') c.press(k); near(c.value!, 2.5e-7); c.press('×'); c.press('2'); c.equals(); near(c.ans, 5e-7); });
test('it shows the brackets it is going to close', () => { const c = new Calc(); for (const k of ['ln', '(', '8', '÷', '2', ')']) c.press(k); assert.equal(c.unclosed, ')'); c.press(')'); assert.equal(c.unclosed, ''); });
test('delete takes back one key', () => { const c = new Calc(); for (const k of ['4', '×', 'sin']) c.press(k); c.press('Backspace'); c.press('Backspace'); assert.equal(c.text, '4×'); });
test('the walking keys are left alone', () => { const c = new Calc(); for (const k of ['w', 'a', 's', 'd', 'e', 'm', 'Shift']) assert.equal(c.press(k), false); });
test('it picks the numbers out of the facts', () => {
  assert.deepEqual(numbers(['At liftoff: 9,400 kg propellant and 950 kg empty stage', 'On top of it: stage 2 full (2,050 + 240 kg)', 'Everything on the pad: from line 3', '7.6 × 10⁻⁶ per °F', 'g = 9.807 m/s²', '321 stainless', 'Propellant 2,050 kg. Empty stage 240 kg', '1 bar = 100,000 Pa', 'Coefficient 1.875 in vacuum']).map((n) => n.label), ['9,400 kg', '950 kg', '2,050', '240 kg', '7.6 × 10⁻⁶', '9.807 m/s²', '2,050 kg', '100,000 Pa', '1.875']);
});
test('the whole design book can be worked on it', () => {
  const by = (id: string) => SUMS.find((s) => s.id === id)!.answer, ok = (id: string, v: number) => { const s = SUMS.find((q) => q.id === id)!; assert.ok(Math.abs(v - s.answer) <= Math.abs(s.answer) * s.within, `${id}: ${v}, wanted ${s.answer}`); };
  ok('orbit', type('√', '3', '.', '9', '8', '6', 'EXP', '1', '4', '÷', ...'(6371000+300000')); ok('dv1', type(...'305×9.807×', 'ln', ...'(9400+950+2050+240+150+45)÷(950+2050+240+150+45)'));
  ok('pc', type(...'26000÷(1.875×', 'π', ...'×0.026', 'x²', ...')÷100000')); ok('flow', type(...'26500÷(336×9.807)×3.4÷4.4')); assert.ok(by('pump') > 0);
});

test('every sum of the design book and the team is worked through, and the keys give the answer', () => { /* two sums change their numbers with the game, so they are not here */ const dev = STEPS.flatMap(([k]) => sumsOf(openDev(1), k)).filter((s) => !['lives', 'far'].includes(s.id)); for (const s of [...SUMS, ...ASKS.map((a) => a.sum), ...dev]) { const v = work([...WORKED[s.title]]); assert.ok(Math.abs(v / s.answer - 1) < s.within * 0.6, `${s.title} ${v} ${s.answer}`); } });
test('giving up writes an answer that is accepted, on every sum', () => { for (const s of [...SUMS, ...STEPS.flatMap(([k]) => sumsOf(openDev(1), k)), ...ASKS.map((a) => a.sum), ...Object.keys(SIGN_ON).flatMap((k) => [0, 1, 2, 3].map((n) => drill(k as never, n)))]) assert.ok(check(s, answerTo(s)).ok, s.title); });
