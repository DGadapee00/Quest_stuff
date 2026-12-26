import * as THREE from 'three';

/** Something round whose outline changes while you watch: a shaft being ground, a sample necking, foam building up. */
export class Shaped {
  readonly mesh: THREE.Mesh; private readonly at: THREE.BufferAttribute; private readonly up: THREE.BufferAttribute; private readonly tint: THREE.BufferAttribute;
  private readonly along: Float32Array; private readonly radius: Float32Array;
  constructor(p: THREE.Object3D, readonly rings: number, material: THREE.MeshStandardMaterial, private readonly axis: 'x' | 'y' = 'x', private readonly sides = 64) {
    const n = (rings + 1) * (sides + 1), g = new THREE.BufferGeometry(), index: number[] = []; this.at = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.up = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.tint = new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3);
    for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) { const a = i * (sides + 1) + j, b = a + sides + 1; index.push(a, a + 1, b, b, a + 1, b + 1); } g.setIndex(index); g.setAttribute('position', this.at); g.setAttribute('normal', this.up); g.setAttribute('color', this.tint); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    this.along = new Float32Array(rings + 1); this.radius = new Float32Array(rings + 1); material.vertexColors = true; material.side = THREE.DoubleSide; this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.userData.live = true; p.add(this.mesh);
  }
  /** Where each ring is, how big, and what color. */
  set(ring: (i: number) => [along: number, radius: number], color?: (i: number, c: THREE.Color) => void): void {
    const { rings, sides, along, radius, at, up, tint } = this, c = new THREE.Color(); for (let i = 0; i <= rings; i++) [along[i], radius[i]] = ring(i);
    for (let i = 0; i <= rings; i++) {
      const a = Math.max(0, i - 1), b = Math.min(rings, i + 1), dl = along[b] - along[a], dr = radius[b] - radius[a], l = Math.hypot(dl, dr) || 1, out = dl / l, on = -dr / l; if (color) { c.setRGB(1, 1, 1); color(i, c); }
      for (let j = 0; j <= sides; j++) { const w = (j / sides) * Math.PI * 2, u = Math.cos(w), v = Math.sin(w), k = i * (sides + 1) + j; if (this.axis === 'x') { at.setXYZ(k, along[i], radius[i] * u, radius[i] * v); up.setXYZ(k, on, out * u, out * v); } else { at.setXYZ(k, radius[i] * v, along[i], radius[i] * u); up.setXYZ(k, out * v, on, out * u); } if (color) tint.setXYZ(k, c.r, c.g, c.b); }
    }
    at.needsUpdate = up.needsUpdate = true; if (color) tint.needsUpdate = true;
  }
}
