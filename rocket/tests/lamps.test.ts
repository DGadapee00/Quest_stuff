import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LAMPS, air, hang, shine } from '../src/world/lamps';

/** How bright it is at a point, out of the finished block of light. */
const at = (x: number, y: number, z: number, c = 0): number => { const t = air.aCol.value!, { width: X, height: Y, data } = t.image as unknown as { width: number; height: number; data: Uint8Array }, f = air.aFrom.value, i = [x - f.x, y - f.y, z - f.z].map((v) => Math.floor(v / 0.5)); return data[((i[2] * Y + i[1]) * X + i[0]) * 4 + c]; };
/** One red lamp over open floor, with a wall to one side of it. */
LAMPS.length = 0; hang(-20, 6, 0, 0xff2010, 60, 12, 0); shine((x, y) => x > -18 && x < -17.4 && y < 7);

test('light fades with distance', () => { assert.ok(at(-20, 4.5, 0) > at(-20, 1, 0)); assert.ok(at(-20, 1, 0) > at(-26, 1, 0)); assert.ok(at(-26, 1, 0) > 0); });
test('a wall throws shade', () => { assert.ok(at(-23, 1, 0) > 40); assert.equal(at(-14, 1, 0), 0); });
test('light keeps the color of its lamp', () => { assert.ok(at(-20, 3, 0, 0) > 2 * at(-20, 3, 0, 2)); });
test('nothing is lit beyond the reach of a lamp', () => { assert.equal(at(-45, 1, 0), 0); });
