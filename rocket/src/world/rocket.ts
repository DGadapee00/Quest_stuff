import * as THREE from 'three';
import { PARTS, ROCKET, type PartId } from '../sim/catalog';
import { COLOR, add, box, metal, paint, rod } from './kit';

export const INCH = 0.0254;
const R = ROCKET.diameter / 2;

/** The flange from its measured outline. The sealing face is at x = 0 and the hub runs toward +x. */
export function flangeGeometry(outline: [z: number, r: number][], groove: number): THREE.BufferGeometry {
  const [first, last] = [outline[0], outline[outline.length - 1]];
  const loop: [number, number][] = [[0, 0.75], [0, 0.875], [groove, 0.875], [groove, 1.125], [0, 1.125], [0, first[1]], ...outline, [last[0], 0.75], [0, 0.75]];
  // Doubled points keep the corners sharp.
  const points = loop.flatMap(([z, r]) => { const p = new THREE.Vector2(r * INCH, z * INCH); return [p, p.clone()]; });
  return new THREE.LatheGeometry(points, 48).rotateZ(-Math.PI / 2);
}
const FINISHED: [number, number][] = [[0.5, 2], [0.5, 0.875], [1, 0.875]];

function build(id: PartId): THREE.Group {
  const g = new THREE.Group();
  const both = new THREE.MeshStandardMaterial({ color: COLOR.white, roughness: 0.6, side: THREE.DoubleSide });
  const dome = (x: number, face: 1 | -1) => { const m = add(g, new THREE.SphereGeometry(R * 0.98, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ((-face * Math.PI) / 2), metal(), x); m.scale.x = 0.45; };
  const bell = (x: number, y: number, z: number, s: number) => {
    const outline = [[0.1, 0.42], [0.1, 0.32], [0.05, 0.24], [0.11, 0.14], [0.17, 0]].map(([r, h]) => new THREE.Vector2(r * s, h * s));
    add(g, new THREE.LatheGeometry(outline, 24).rotateZ(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x59636c, metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }), x, y, z);
    rod(g, 0.1 * s, 0.07 * s, 0.08 * s, x + 0.42 * s, y, z, metal());
  };
  if (id === 's1Tank') {
    rod(g, R, R, 10, 0, 0, 0, both, true, 48); dome(0.35, -1); dome(9.65, 1);
    rod(g, R + 0.004, R + 0.004, 0.5, 4.2, 0, 0, paint(COLOR.dark), true, 48); rod(g, R + 0.004, R + 0.004, 0.12, 9.6, 0, 0, paint(COLOR.orange), true, 48);
  }
  if (id === 's2Tank') {
    rod(g, R, R, 2.6, 0, 0, 0, both, true, 48); dome(0.32, -1); dome(2.3, 1);
    rod(g, 0.875 * INCH, 0.875 * INCH, 0.12, -0.075, 0, 0, metal()); rod(g, R + 0.004, R + 0.004, 0.12, 0.1, 0, 0, paint(COLOR.orange), true, 48);
  }
  if (id === 's1Engines') {
    rod(g, R, R, 0.42, 0.58, 0, 0, paint(COLOR.dark), false, 48);
    bell(0, 0, 0, 1.2); for (let i = 0; i < 8; i++) bell(0, 0.41 * Math.cos((i * Math.PI) / 4), 0.41 * Math.sin((i * Math.PI) / 4), 1.2);
  }
  if (id === 's2Engine') { bell(0, 0, 0, 2.9); rod(g, 2 * INCH, 2 * INCH, 0.0127, 1.387, 0, 0, metal()); rod(g, 0.03, 0.03, 0.12, 1.27, 0, 0, metal()); }
  if (id === 'loxFlange') add(g, flangeGeometry(FINISHED, 0.1), metal());
  if (id === 'interstage') { rod(g, R, R, 2, 0, 0, 0, new THREE.MeshStandardMaterial({ color: COLOR.dark, roughness: 0.6, side: THREE.DoubleSide }), true, 48); }
  if (id === 'computer') { box(g, 0.12, 0.16, 0.24, 0.06, 0.2, 0, paint(COLOR.green)); box(g, 0.05, 0.03, 0.05, 0.06, 0.29, 0, paint(COLOR.dark)); }
  if (id === 'payload') { box(g, 0.6, 0.55, 0.55, 0.45, 0, 0, paint(COLOR.gold, 0.5, 0.4)); box(g, 0.55, 0.02, 0.55, 0.45, 0.32, 0, paint(0x26406e, 0.3, 0.4)); box(g, 0.55, 0.02, 0.55, 0.45, -0.32, 0, paint(0x26406e, 0.3, 0.4)); rod(g, 0.35, 0.2, 0.15, 0, 0, 0, metal()); }
  if (id === 'fairing') {
    const nose = Array.from({ length: 17 }, (_, i) => { const t = i / 16; return new THREE.Vector2(R * Math.sqrt(1 - t ** 2.2) + (i === 16 ? 0.0001 : 0), 0.8 + 1.6 * t); });
    add(g, new THREE.LatheGeometry([new THREE.Vector2(R, 0), ...nose], 48).rotateZ(-Math.PI / 2), both); rod(g, R + 0.004, R + 0.004, 0.1, 0.1, 0, 0, paint(COLOR.orange), true, 48);
  }
  return g;
}

/** The whole rocket, engine end at the origin and nose toward +x. Parts are shown as they are fitted. */
export class RocketModel {
  readonly root = new THREE.Group();
  readonly parts = {} as Record<PartId, THREE.Group>;
  constructor() { for (const { id, at } of PARTS) { const g = this.parts[id] = build(id); g.position.x = at; g.visible = false; this.root.add(g); } }
  show(which: (id: PartId) => boolean): void { for (const { id } of PARTS) this.parts[id].visible = which(id); }
}
export const LOWER: PartId[] = ['s1Tank', 's1Engines', 'interstage'];
