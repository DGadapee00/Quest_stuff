import * as THREE from 'three';
import { INK, Panel } from '../vr/panel';
import type { Floor } from '../sim/walk';
import { long } from '../sim/walk';
import { add, box, darkMetal, paint, sign } from './kit';

const MANY = 90;
/** The line on the floor that runs to where you are going, and the sign that hangs over it. */
export class Guide {
  readonly root = new THREE.Group(); private readonly marks: THREE.InstancedMesh; private readonly tag = new Panel(640, 150, 1.5); private readonly ring: THREE.Mesh; private way: [number, number][] = []; private to = ''; private from = [1e9, 0]; private t = 0; left = 0;
  constructor(scene: THREE.Scene, private readonly floor: Floor) {
    const s = new THREE.Shape(); s.moveTo(-0.17, -0.1); s.lineTo(0, 0.07); s.lineTo(0.17, -0.1); s.lineTo(0.17, 0); s.lineTo(0, 0.17); s.lineTo(-0.17, 0); s.closePath(); const glow = new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
    this.marks = new THREE.InstancedMesh(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), glow, MANY); this.marks.frustumCulled = false; this.root.add(this.marks); this.ring = add(this.root, new THREE.RingGeometry(0.32, 0.38, 64).rotateX(-Math.PI / 2), glow); this.root.add(this.tag.mesh); this.root.visible = false; this.tag.mesh.raycast = () => {}; scene.add(this.root);
  }
  /** Lay it out from where the player stands. */
  show(dt: number, at: THREE.Vector3, to: { x: number; z: number; name: string } | null): void {
    this.root.visible = !!to; if (!to) { this.to = ''; this.left = 0; return; } this.t += dt; const key = `${to.x.toFixed(1)},${to.z.toFixed(1)}`;
    // A new way only when the old one is no use any more.
    if (key !== this.to || Math.hypot(at.x - this.from[0], at.z - this.from[1]) > 1.2) { this.to = key; this.from = [at.x, at.z]; this.way = this.floor.path([at.x, at.z], [to.x, to.z]) ?? [[at.x, at.z], [to.x, to.z]]; this.left = long(this.way); }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), size = new THREE.Vector3(1, 1, 1); let n = 0, next = 0.9 + ((this.t * 0.9) % 0.75), gone = 0; const y = at.x > 15 || to.x > 15 ? 0.09 : 0.035;
    for (let i = 1; i < this.way.length && n < MANY; i++) { const [ax, az] = this.way[i - 1], [bx, bz] = this.way[i], far = Math.hypot(bx - ax, bz - az); q.setFromAxisAngle(up, Math.atan2(-(bx - ax), -(bz - az))); while (next < gone + far && n < MANY) { const k = (next - gone) / far; this.marks.setMatrixAt(n++, m.compose(new THREE.Vector3(ax + (bx - ax) * k, y, az + (bz - az) * k), q, size)); next += 0.75; } gone += far; }
    this.marks.count = n; this.marks.instanceMatrix.needsUpdate = true; this.ring.position.set(to.x, y, to.z); this.ring.scale.setScalar(1 + 0.08 * Math.sin(this.t * 3));
    const p = this.tag.mesh, far = Math.hypot(at.x - to.x, at.z - to.z); p.visible = far > 3; p.position.set(to.x, 2.75, to.z); p.rotation.y = Math.atan2(at.x - to.x, at.z - to.z); p.scale.setScalar(Math.min(6, Math.max(1, far / 9))); p.position.y += (p.scale.y - 1) * 0.35; this.tag.draw(`${to.name}${Math.round(this.left)}`, (s) => { s.text(to.name, 320, 50, 50, INK.text, 600, 'center', true); s.text(`${Math.round(this.left)} m`, 320, 108, 38, INK.on, 600, 'center'); });
  }
}
/** A double door that leads somewhere else. It faces +z and stands at the origin. */
export function doorway(words: string): THREE.Group {
  const g = new THREE.Group(), leaf = paint(0x2f6f9f, 0.2, 0.45), frame = paint(0xe8b23a, 0.15, 0.45); for (const s of [-1, 1]) { box(g, 0.82, 2.2, 0.06, s * 0.42, 1.1, 0, leaf, 0.012); box(g, 0.12, 2.36, 0.16, s * 0.9, 1.18, 0, frame, 0.012); add(g, new THREE.PlaneGeometry(0.3, 0.55), new THREE.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false }), s * 0.42, 1.55, 0.032); box(g, 0.03, 0.3, 0.05, s * 0.1, 1.05, 0.055, darkMetal(), 0.01); } box(g, 1.92, 0.14, 0.16, 0, 2.31, 0, frame, 0.012); sign(g, words, 1.8, 0, 2.62, 0.03); return g;
}
/** In a headset, sliding along can turn the stomach. Closing in the edges of the view while it happens helps. */
export function blinkers(camera: THREE.Camera): (moving: number) => void {
  const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 v; void main() { v = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; uniform float k; void main() { gl_FragColor = vec4(0., 0., 0., k * smoothstep(.55, .95, length(v))); }' }), ring = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), m); ring.position.z = -1; ring.renderOrder = 999; ring.raycast = () => {}; ring.visible = false; camera.add(ring); let now = 0; return (moving) => { now += (moving - now) * 0.12; ring.visible = now > 0.02; m.uniforms.k.value = now; };
}
