import * as THREE from 'three';

/** Leaves out things too far away to be more than two or three dots. In a hall 76 m long that is most of what lies on the benches. */
export class Specks {
  private list: THREE.Mesh[] = []; private readonly from = new THREE.Vector3(1e9); private age = 0;
  constructor(private readonly scene: THREE.Scene) {}
  update(dt: number, camera: THREE.Camera): void {
    const eye = camera.getWorldPosition(new THREE.Vector3()), moved = eye.distanceToSquared(this.from) > 1; this.age += dt; if (!moved && this.age < 1) return; this.age = 0; this.from.copy(eye);
    this.list.length = 0; this.scene.traverse((o) => { if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.frustumCulled) this.list.push(o); });
    // Something made since the last frame does not know where it is yet, and would pass for far away.
    this.scene.updateMatrixWorld(); const at = new THREE.Vector3(); for (const m of this.list) { const g = m.geometry as THREE.BufferGeometry; if (!g.boundingSphere) g.computeBoundingSphere(); const s = g.boundingSphere!, far = at.copy(s.center).applyMatrix4(m.matrixWorld).distanceTo(eye); if (s.radius * m.matrixWorld.getMaxScaleOnAxis() < far * 0.002) m.layers.disable(0); else m.layers.enable(0); }
  }
}
