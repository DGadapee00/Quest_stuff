import test from 'node:test';
import assert from 'node:assert/strict';
import { inTolerance, part } from '../src/sim/catalog';
import { leakRate } from '../src/sim/joint';
import { CIRCLE, Mill, THROUGH } from '../src/sim/mill';
import { luck } from '../src/sim/shop/process';

const DT = 1 / 72, make = (seed: number): Mill => { const m = new Mill((n) => luck(seed, n)); m.running = true; return m; };
const quill = (m: Mill, to: number, inchesPerMinute: number) => { const step = (inchesPerMinute / 60) * DT; for (let i = 0; i < 20000 && Math.abs(m.z - to) > 1e-6 && !m.broken; i++) m.plunge(Math.max(-0.05, Math.min(step, to - m.z)), DT); };
/** Creep up to an edge along x or y until the finder just runs true. */
const touch = (m: Mill, dx: number, dy: number) => { quill(m, 0.5, 60); for (let i = 0; i < 20000 && m.finder === 'wobbling'; i++) m.move(dx * 0.001, dy * 0.001); assert.equal(m.finder, 'dead true'); };
const find = (m: Mill) => {
  touch(m, 1, 0); m.setZero('x'); quill(m, 0, 60); m.x = 3; touch(m, -1, 0); m.half('x'); quill(m, 0, 60);
  m.move(-m.read.x, 0); m.y = -3; touch(m, 0, 1); m.setZero('y'); quill(m, 0, 60); m.y = 3; touch(m, 0, -1); m.half('y'); quill(m, 0, 60);
};
const holes = (m: Mill, go: (m: Mill) => void) => { for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3, r = m.read; m.move(CIRCLE * Math.cos(a) - r.x, CIRCLE * Math.sin(a) - r.y); go(m); if (m.broken) return; quill(m, 0, 60); } };
const peck = (m: Mill) => { for (let z = 0.45; ; z += 0.2) { quill(m, Math.min(z, THROUGH), 12); if (z >= THROUGH || m.broken) return; quill(m, 0.2, 60); quill(m, z - 0.01, 12); } };

test('find the middle, spot, then drill with care, and the holes are in place wherever the part sat', () => {
  for (let seed = 1; seed < 9; seed++) {
    const m = make(seed); find(m); m.fit('spot'); holes(m, (q) => quill(q, 0.4, 10)); m.fit('drill'); holes(m, peck);
    assert.equal(m.broken, ''); assert.equal(m.unfinished, false); assert.ok(m.worst() < 0.005, `${m.worst()}`);
    assert.ok(inTolerance(part('loxFlange').features.find((f) => f.id === 'holes')!, m.worst()));
  }
});
test('guessing the middle or skipping the center drill puts holes in the wrong place, and says nothing', () => {
  const guess = make(3); guess.setZero('x'); guess.zero.x = guess.zero.y = 0; guess.fit('spot'); holes(guess, (q) => quill(q, 0.4, 10)); guess.fit('drill'); holes(guess, peck);
  assert.equal(guess.unfinished, false); assert.ok(guess.worst() > 0.02);
  const skate = make(3); find(skate); skate.fit('drill'); holes(skate, peck); assert.equal(skate.unfinished, false); assert.ok(skate.worst() > 0.01, `${skate.worst()}`);
});
test('a drill breaks from pushing too hard, packed flutes, or moving the table', () => {
  const ready = () => { const m = make(5); find(m); m.fit('drill'); return m; };
  const hard = ready(); holes(hard, (q) => quill(q, THROUGH, 60)); assert.match(hard.broken, /too hard a push/);
  const packed = ready(); holes(packed, (q) => quill(q, THROUGH, 12)); assert.match(packed.broken, /packed/);
  const side = ready(); quill(side, 0.4, 12); side.move(0.05, 0); assert.match(side.broken, /drill still down/);
});
test('holes out of place make the oxygen joint leak', () => { const good = Array<number>(6).fill(100); assert.ok(leakRate(0.1, 32, good, 0.004) < 1e-4); assert.ok(leakRate(0.1, 32, good, 0.03) > 1e-3); });
