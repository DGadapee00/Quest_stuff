import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dome, rolling } from '../src/world/dome';

const far = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
test('one more percent on the lever never makes the roller or the metal jump', () => {
  for (const laid of [0, 0.1, 0.5, 0.95]) for (const out of [0, 0.12, 0.5, 1]) for (let i = 0; i < 100; i++) {
    const a = i / 100, b = (i + 1) / 100; assert.ok(far(rolling(laid, out, a), rolling(laid, out, b)) < 0.006, `roller ${laid} ${out} ${a}`); for (const s of [0, 0.3, 0.7, 1]) assert.ok(far(dome(s, laid, out, a), dome(s, laid, out, b)) < 0.003, `metal ${laid} ${out} ${a}`);
  }
});
test('pushing bends the metal toward the form, more with more push, and laid metal stays put', () => {
  const x = (p: number) => dome(0.6, 0.2, 0.6, p)[0]; assert.ok(x(0.1) < x(0) && x(0.8) < x(0.1)); assert.deepEqual(dome(0.15, 0.2, 0.6, 1), dome(0.15, 0.2, 0.6, 0)); assert.deepEqual(dome(0.8, 1, 0.8, 1), dome(0.8, 1, 0.8, 0));
});
test('walking the roller out, or the metal following it, is smooth too, and it never goes through the disk', () => {
  for (const p of [0, 0.03, 0.6]) for (let i = 0; i < 200; i++) { const a = i / 200, b = (i + 1) / 200; assert.ok(far(rolling(0.4, a, p), rolling(0.4, b, p)) < 0.012, `out ${a} ${p}`); assert.ok(far(rolling(a, 0.8, p), rolling(b, 0.8, p)) < 0.012, `laid ${a} ${p}`); }
  for (const laid of [0, 0.3, 0.7, 1]) for (const out of [0.05, 0.4, 0.8, 1]) for (const p of [0, 0.5, 1]) for (let s = 0; s <= 1; s += 0.02) assert.ok(far(rolling(laid, out, p), dome(s, laid, out, p)) > 0.018, `through at ${laid} ${out} ${p} ${s}`);
});
