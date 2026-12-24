import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { bake, paint } from '../src/world/kit';

test('joining parts into one mesh does not take the back off a skin that is seen from both sides', () => {
  const g = new THREE.Group(), both = paint(0xd3d8dc, 0.9, 0.34).clone(); both.side = THREE.DoubleSide;
  for (const m of [paint(0xd3d8dc, 0.9, 0.34), paint(0x222222, 0.9, 0.34), both, both]) g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m));
  bake(g); const sides = g.children.map((o) => ((o as THREE.Mesh).material as THREE.Material).side).sort(); assert.deepEqual(sides, [THREE.FrontSide, THREE.DoubleSide]);
});
