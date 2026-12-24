import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SPOTS, blocks } from '../src/sim/plan';
import { Floor, long } from '../src/sim/walk';

/** The building's walls and machines, without the small things only the full model knows about. Loads never leave the hall, so their list shuts the big door. That one is left to the floor map. */
const floor = new Floor(); for (const b of blocks()) if (b.x1 < 15) floor.block(b.x0, b.x1, b.z0, b.z1); floor.close();

test('nothing solid can be walked through, from any side', () => {
  const inside: string[] = []; for (const [x0, z0] of [[-20, 9.25], [-50, -9.25], [5, 5], [5, -5], [20, 3]] as const) for (let a = 0; a < 32; a++) { let x = x0 as number, z = z0 as number; const t = (a / 32) * 2 * Math.PI; for (let i = 0; i < 400; i++) { [x, z] = floor.step(x, z, Math.cos(t) * 0.12, Math.sin(t) * 0.12); if (floor.depth(x, z) > 0) { inside.push(`${x0},${z0} heading ${a}`); break; } } } assert.deepEqual(inside, []);
});
test('one huge step does not jump a wall', () => {
  const [, z] = floor.step(0, 6, 0, -12); assert.ok(z > 1.2, `came out at ${z}, across the rocket`);
});
test('someone caught inside a thing can always get out of it', () => {
  const f = new Floor(); f.rocket = false; f.block(-30, -28, -1, 1); f.close(); let out = 0; for (let a = 0; a < 8; a++) { let x = -29, z = 0; for (let i = 0; i < 60; i++) [x, z] = f.step(x, z, Math.cos(a * 0.785) * 0.1, Math.sin(a * 0.785) * 0.1); if (f.depth(x, z) === 0) out++; } assert.ok(out >= 4, `${out} of 8 ways out`);
});
test('there is a way on foot from the lathe to every other place, and it stays on open floor', () => {
  const from: [number, number] = [SPOTS.lathe[0], SPOTS.lathe[1] + 0.78]; for (const [id, [x, z]] of Object.entries(SPOTS)) { const way = floor.path(from, [x, z + 1.2]); assert.ok(way, `no way to ${id}`); assert.ok(long(way) < 120, `${id} is ${long(way)} m`); for (const p of way.slice(2, -2)) assert.equal(floor.depth(...p), 0, id); }
});
test('the way to the launch desk goes out by the big door', () => {
  const way = floor.path([1.75, 17.2], [74, 34])!; assert.ok(way); for (let i = 1; i < way.length; i++) { const [ax, az] = way[i - 1], [bx, bz] = way[i]; if (ax < 15 && bx >= 15) { const z = az + ((15 - ax) / (bx - ax)) * (bz - az); assert.ok(Math.abs(z) < 4.6, `crossed the end wall at ${z}`); } }
});
