import assert from 'node:assert/strict';
import { test } from 'node:test';
import { choose, pace, short, strong } from '../src/world/grade';

const RTX = 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Laptop GPU (0x000028E0) Direct3D11 vs_5_0 ps_5_0, D3D11)', INTEL = 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x000046A6) Direct3D11 vs_5_0 ps_5_0, D3D11)', PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/142', QUEST = 'Mozilla/5.0 (X11; Linux x86_64; Quest 3) OculusBrowser/38';
test('a real graphics card gets the full picture, and the headset by itself does not', () => {
  assert.equal(choose(RTX, PC, null), 'ultra'); assert.equal(choose(INTEL, PC, null), 'high'); assert.equal(choose('Adreno (TM) 740', QUEST, null), 'high'); assert.equal(choose('ANGLE (Google, SwiftShader)', PC, null), 'high');
  for (const s of ['NVIDIA GeForce RTX 3060', 'NVIDIA GeForce RTX 5090', 'AMD Radeon RX 7800 XT', 'Apple M3 Max']) assert.ok(strong(s), s); for (const s of ['NVIDIA GeForce MX450', 'AMD Radeon(TM) Graphics', 'Apple M2']) assert.ok(!strong(s), s);
});
test('what a person picks wins over the guess', () => { assert.equal(choose(RTX, PC, 'low'), 'low'); assert.equal(choose(INTEL, PC, 'ultra'), 'ultra'); assert.equal(choose(RTX, PC, 'nonsense'), 'ultra'); });
test('the chip is named the way its owner would', () => { assert.equal(short(RTX), 'GeForce RTX 4060 Laptop GPU'); assert.match(short(INTEL), /^Intel Iris Xe Graphics/); });
test('sharpness backs off when the card is late, settles, and comes back', () => {
  assert.ok(pace(1, 20, 10) < 0.85); assert.equal(pace(0.8, 9, 10), 0.8); assert.equal(pace(0.8, 5, 10), 0.85); assert.equal(pace(0.55, 40, 10), 0.55); assert.equal(pace(1, 1, 10), 1);
  // A card whose time goes with the number of dots ends up inside its budget and stays there.
  let s = 1; for (let i = 0; i < 20; i++) s = pace(s, 18 * s * s, 11); const end = s; assert.ok(18 * s * s <= 11, String(s)); assert.equal(pace(s, 18 * s * s, 11), end);
});
