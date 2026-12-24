import * as THREE from 'three';
import { detail } from './surface';

/** Far things are drawn as one coarse copy of themselves, in one go. Up close the real thing takes over. */
const CELL = 0.055; // meters: a tenth of a degree at the distance it takes over
let coat: THREE.MeshStandardMaterial | null = null;
const material = () => coat ??= detail(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.25, roughness: 0.5 }));

/** Pull every corner to the middle of its neighbors in a small box of space, and throw away the triangles that closed up. */
export function coarse(root: THREE.Object3D, cell = CELL): THREE.BufferGeometry {
  root.updateMatrixWorld(true); const home = root.matrixWorld.clone().invert(), at = new Map<number, number>(), sum: number[] = [], out: number[] = [], tint: number[] = [], seen = new Set<string>();
  const v = new THREE.Vector3(), m = new THREE.Matrix4(), key = (p: THREE.Vector3) => (Math.floor(p.x / cell) + 1024) * 4194304 + (Math.floor(p.y / cell) + 1024) * 2048 + (Math.floor(p.z / cell) + 1024);
  const faces: [number, number, number, number, number, number][] = [];
  root.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || Array.isArray(o.material) || o.material.transparent) return;
    const g = o.geometry as THREE.BufferGeometry, p = g.attributes.position, c = g.attributes.color, base = (o.material as THREE.MeshStandardMaterial).color ?? new THREE.Color(1, 1, 1), n = g.index?.count ?? p.count, id: number[] = []; m.multiplyMatrices(home, o.matrixWorld);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); const k = key(v); let j = at.get(k); if (j === undefined) { j = sum.length / 4; at.set(k, j); sum.push(0, 0, 0, 0); } sum[j * 4] += v.x; sum[j * 4 + 1] += v.y; sum[j * 4 + 2] += v.z; sum[j * 4 + 3]++; id.push(j); }
    for (let i = 0; i < n; i += 3) {
      const [a, b, d] = [0, 1, 2].map((q) => g.index ? g.index.getX(i + q) : i + q), [x, y, z] = [id[a], id[b], id[d]]; if (x === y || y === z || x === z) continue;
      const low = Math.min(x, y, z), name = low === x ? `${x},${y},${z}` : low === y ? `${y},${z},${x}` : `${z},${x},${y}`; if (seen.has(name)) continue; seen.add(name);
      faces.push([x, y, z, base.r * (c ? c.getX(a) : 1), base.g * (c ? c.getY(a) : 1), base.b * (c ? c.getZ(a) : 1)]);
    }
  });
  for (const [x, y, z, r, g, b] of faces) for (const j of [x, y, z]) { out.push(sum[j * 4] / sum[j * 4 + 3], sum[j * 4 + 1] / sum[j * 4 + 3], sum[j * 4 + 2] / sum[j * 4 + 3]); tint.push(r, g, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3)); g.computeVertexNormals(); return g;
}

/** Swaps things for their coarse copies as the player walks away. */
export class Afar {
  private readonly all: { root: THREE.Object3D; middle: THREE.Vector3; copy: THREE.Mesh | null; far: boolean }[] = [];
  constructor(private readonly reach = 34) {}
  add(root: THREE.Object3D): void { const box = new THREE.Box3().setFromObject(root); this.all.push({ root, middle: box.getCenter(new THREE.Vector3()), copy: null, far: false }); }
  update(eye: THREE.Vector3): void {
    let built = false;
    for (const one of this.all) {
      const d = one.middle.distanceTo(eye), far = one.far ? d > this.reach - 1 : d > this.reach; // a step back and forth does not flicker
      // One copy a frame, so that nothing stutters.
      if (far && !one.copy) { if (built) continue; built = true; one.root.visible = true; one.copy = new THREE.Mesh(coarse(one.root), material()); one.copy.receiveShadow = true; one.root.updateWorldMatrix(true, false); one.copy.matrixAutoUpdate = false; one.copy.matrix.copy(one.root.matrixWorld); let top = one.root; while (top.parent) top = top.parent; top.add(one.copy); one.copy.updateMatrixWorld(true); }
      one.far = far; one.root.visible = !far; if (one.copy) one.copy.visible = far;
    }
  }
}
