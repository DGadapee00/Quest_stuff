import test from 'node:test';
import assert from 'node:assert/strict';
import { BAYS, CELLS, DOCK, HALL, SPOTS, bayOf, blocks, homeOf, route } from '../src/sim/plan';
import { PARTS } from '../src/sim/catalog';

test('no two bays overlap, and all of them fit in the building', () => {
  for (const a of BAYS) { assert.ok(a.x0 >= HALL.x0 && a.x1 <= HALL.x1 && a.z0 >= HALL.z0 && a.z1 <= HALL.z1, a.id); for (const b of BAYS) if (a !== b) assert.ok(a.x1 <= b.x0 || b.x1 <= a.x0 || a.z1 <= b.z0 || b.z1 <= a.z0, `${a.id} and ${b.id}`); }
});
test('every machine stands inside a bay, clear of the others, with room to stand in front of it', () => {
  const spots = Object.entries(SPOTS);
  for (const [name, [x, z]] of spots) { assert.ok(BAYS.some((b) => x - 1 >= b.x0 && x + 1 <= b.x1 && z > b.z0 + 1 && z + 1.2 < b.z1), name); for (const [other, [u, v]] of spots) if (name !== other) assert.ok(Math.abs(x - u) > 3 || Math.abs(z - v) > 3, `${name} and ${other}`); }
});
test('the crew walks round walls, not through them', () => {
  const ends: [number, number][] = [...Object.values(SPOTS).map(([x, z]) => [x, z + 1.1] as [number, number]), ...Object.values(CELLS).map(([x, z]) => [x, z + 1.5] as [number, number]), [0, -5]], walls = blocks().filter((b) => b.what.endsWith('wall'));
  for (const a of ends) for (const b of ends) { let p = a; for (const q of route(a, b)) { for (let t = 0; t <= 1; t += 0.01) { const x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t; const hit = walls.find((w) => x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1); assert.ok(!hit, `${a} to ${b} hits ${hit?.what} at ${x.toFixed(1)}, ${z.toFixed(1)}`); } p = q; } assert.deepEqual(p, b); }
});
test('every part has a bay to come from, and the dock is in final integration', () => { for (const p of PARTS) assert.ok(bayOf(homeOf(p.id))); const h = bayOf('high'); assert.ok(DOCK.x0 > h.x0 && DOCK.x1 < h.x1 && DOCK.z1 < h.z1); });
