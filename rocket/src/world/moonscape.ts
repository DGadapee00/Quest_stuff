import * as THREE from 'three';
import type { Landing, Tick } from '../sim/space/descent';
import { COLOR, add, bake, box, canvasTexture, darkMetal, grain, metal, paint, pipe, rod, turned } from './kit';

const DUST = 260;
interface Hole { x: number; z: number; r: number }
/** The same craters every time. */
function holes(): Hole[] {
  let s = 7; const next = () => (s = (s * 16807) % 2147483647) / 2147483647, out: Hole[] = [];
  for (let i = 0; i < 420; i++) { const r = 0.5 + 26 * next() ** 7 + next() * 1.4, a = next() * 6.283, d = 5 + 190 * Math.sqrt(next()), [x, z] = [Math.cos(a) * d, Math.sin(a) * d]; if (Math.hypot(x, z) > r * 1.3 + 4.5 && Math.hypot(x, z - 17) > r * 1.3 + 2 && Math.hypot(x, z - 27) > r * 1.3 + 2) out.push({ x, z, r }); }
  return out;
}
/** A lander at true size, feet at y = 0. Our own shapes, after the real ones. */
export function lander(id: string, span: number): THREE.Group {
  const g = new THREE.Group(), foil = paint(COLOR.gold, 0.95, 0.34), white = paint(COLOR.white, 0.05, 0.35), cells = paint(0x14264a, 0.5, 0.16), silver = metal();
  const tall = id === 'bluemoon', big = id === 'griffin', deck = tall ? 1.35 : big ? 1.35 : 0.95, wide = tall ? 1.54 : big ? 2.1 : 1.15, n = 4;
  const bell = (x: number, z: number, y: number, r: number) => { const m = add(g, new THREE.LatheGeometry([[1, 0], [0.86, 0.45], [0.6, 0.95], [0.32, 1.35], [0.36, 1.6]].map(([a, b]) => new THREE.Vector2(a * r, b * r)), 40), new THREE.MeshStandardMaterial({ color: 0x5c5752, metalness: 0.9, roughness: 0.32, side: THREE.DoubleSide }), x, y, z); m.castShadow = true; };
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.PI / 4, [c, s] = [Math.cos(a), Math.sin(a)], f = span / 2, at = (r: number, y: number, side = 0): [number, number, number] => [r * c - side * s, y, r * s + side * c];
    pipe(g, [at(wide * 0.72, deck + 0.35), at((wide * 0.72 + f) / 2, deck * 0.62 + 0.15), at(f, 0.08)], tall ? 0.075 : 0.035, silver); for (const k of [-1, 1]) pipe(g, [at(wide * 0.7, deck, k * wide * 0.35), at(f * 0.85, deck * 0.32)], tall ? 0.04 : 0.018, darkMetal());
    turned(g, [[0.0001, 0], [0.24, 0], [0.26, 0.03], [0.1, 0.07], [0.0001, 0.08]].map(([r, h]) => [r * (tall ? 1.9 : big ? 1.2 : 0.8), h] as [number, number]), foil, f * c, 0, f * s, 24);
  }
  if (tall) {
    // A tall tank stack: hydrogen above, oxygen below, a flat cargo deck on top.
    turned(g, [[0.0001, deck], [1.2, deck], [1.52, deck + 0.3], [1.54, deck + 0.6], [1.54, 5.9], [1.5, 6.2], [1.3, 6.45], [0.0001, 6.5]], white, 0, 0, 0, 90); for (const y of [2.35, 2.6, 5.7]) add(g, new THREE.TorusGeometry(1.545, 0.022, 10, 90).rotateX(Math.PI / 2), silver, 0, y, 0);
    add(g, new THREE.CylinderGeometry(1.575, 1.575, 0.7, 90, 1, true), foil, 0, 2.0, 0); for (let i = 0; i < 3; i++) add(g, new THREE.CylinderGeometry(1.61, 1.61, 1.7, 40, 1, true, i * 2.094 + 0.25, 1.55), cells, 0, 4.4, 0);
    add(g, new THREE.CylinderGeometry(1.45, 1.45, 0.08, 72), darkMetal(), 0, 6.55, 0); box(g, 1.1, 0.8, 0.9, 0.1, 7, 0, foil, 0.05); add(g, new THREE.CylinderGeometry(0.03, 0.03, 0.9, 16), silver, -0.9, 7, 0); const dish = add(g, new THREE.SphereGeometry(0.36, 40, 16, 0, 6.283, 0, 1.1), new THREE.MeshStandardMaterial({ color: COLOR.white, roughness: 0.4, side: THREE.DoubleSide }), -0.9, 7.1, 0); dish.rotation.z = 2.2; bell(0, 0, 0.42, 0.55);
  } else {
    const h = big ? 0.5 : 0.35; box(g, wide * 1.4, 0.08, wide * 1.4, 0, deck + h, 0, silver, 0.02).rotation.y = 0; add(g, new THREE.CylinderGeometry(wide, wide, 0.07, 8), white, 0, deck, 0);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2, r = wide * 0.62; add(g, new THREE.SphereGeometry(wide * 0.3, 48, 32), i % 2 ? foil : silver, r * Math.cos(a), deck + h * 0.5, r * Math.sin(a)); }
    add(g, new THREE.ConeGeometry(wide * 0.55, wide * 0.8, 8, 1, true), foil, 0, deck + h + wide * 0.4, 0); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.39, p = box(g, wide * 0.68, wide * 0.55, 0.02, wide * 0.92 * Math.cos(a), deck + h + 0.05, wide * 0.92 * Math.sin(a), cells, 0.005); p.rotation.y = -a + Math.PI / 2; }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, r = i ? wide * 0.3 : 0; bell(r * Math.cos(a), r * Math.sin(a), deck - 0.32, big ? 0.17 : 0.1); }
    if (big) { box(g, 1.3, 0.35, 0.95, 0, deck + h + 0.3, 0, white, 0.05); for (const z of [-0.55, 0.55]) for (const x of [-0.5, 0, 0.5]) add(g, new THREE.CylinderGeometry(0.17, 0.17, 0.12, 32).rotateX(Math.PI / 2), darkMetal(), x, deck + h + 0.2, z); for (const z of [-0.45, 0.45]) box(g, 1.9, 0.04, 0.24, 1.9, deck * 0.95, z, silver, 0.01).rotation.z = -0.25; }
    rod(g, 0.012, 0.012, 0.6, 0, 0, 0, silver).rotation.z = 0; const mast = g.children[g.children.length - 1]; mast.rotation.z = Math.PI / 2; mast.position.set(wide * 0.4, deck + h, 0);
  }
  bake(g); return g;
}

/** Standing on the Moon at one-to-one, watching it come down. */
export class Moonscape {
  readonly root = new THREE.Group();
  private craft = new THREE.Group();
  private readonly flame: THREE.Mesh;
  private readonly dust: THREE.InstancedMesh;
  private readonly grains: { p: THREE.Vector3; v: THREE.Vector3; age: number }[] = [];
  private readonly bits: THREE.InstancedMesh;
  private readonly shards: { p: THREE.Vector3; v: THREE.Vector3; r: number }[] = [];
  private readonly bowls = holes();
  private landing: Landing | null = null;
  private tall = false;
  private broken = false;
  private lean = 0;
  readonly sun = new THREE.DirectionalLight(0xfffaf0, 4.2);

  constructor(earth: THREE.Texture, private readonly camera: THREE.Camera) {
    const g = this.root, soil = canvasTexture(1024, 1024, (c) => { c.fillStyle = '#8b8884'; c.fillRect(0, 0, 1024, 1024); grain(c, 1024, ['#6f6c69', '#a3a09b', '#7c7976', '#b3b0aa'], 260, 60000, 0.22); });
    // Gravel and pits down to a few centimeters, for the raking light to catch.
    const pits = canvasTexture(1024, 1024, (c) => { c.fillStyle = '#808080'; c.fillRect(0, 0, 1024, 1024); grain(c, 1024, ['#606060', '#a4a4a4', '#747474', '#909090'], 160, 90000, 0.2); for (let i = 0; i < 900; i++) { const r = 2 + 26 * Math.random() ** 6, [x, y] = [r + Math.random() * (1024 - 2 * r), r + Math.random() * (1024 - 2 * r)], f = c.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, 'rgba(40,40,40,.55)'); f.addColorStop(0.6, 'rgba(90,90,90,.4)'); f.addColorStop(0.8, 'rgba(205,205,205,.4)'); f.addColorStop(1, 'rgba(128,128,128,0)'); c.fillStyle = f; c.fillRect(x - r, y - r, 2 * r, 2 * r); } });
    pits.wrapS = pits.wrapT = THREE.RepeatWrapping; soil.wrapS = soil.wrapT = THREE.RepeatWrapping; const ground = new THREE.MeshStandardMaterial({ map: soil, bumpMap: pits, bumpScale: 3.5, roughness: 1 });
    // Fine mesh near the mark, coarse farther out.
    const patch = (from: number, to: number, rings: number, sides: number) => { const geo = new THREE.RingGeometry(from, to, sides, rings).rotateX(-Math.PI / 2), at = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < at.count; i++) { const [x, z] = [at.getX(i), at.getZ(i)], r = Math.hypot(x, z), k = from + (to - from) * Math.max(0, (r - from) / (to - from)) ** 1.8, [X, Z] = r ? [(x / r) * k, (z / r) * k] : [0, 0]; at.setXYZ(i, X, this.height(X, Z), Z); uv.setXY(i, X / 7, Z / 7); } geo.computeVertexNormals(); const m = add(g, geo, ground); m.castShadow = true; return m; };
    patch(0, 210, 220, 300); patch(209, 5200, 70, 220);
    // Loose rocks, in three draws.
    for (const [count, size, seed] of [[500, 0.09, 3], [160, 0.28, 11], [36, 0.8, 17]] as const) {
      const geo = new THREE.IcosahedronGeometry(1, 3), at = geo.attributes.position as THREE.BufferAttribute; for (let i = 0; i < at.count; i++) { const p = new THREE.Vector3().fromBufferAttribute(at, i), k = 0.78 + 0.2 * Math.sin(p.x * 3.1 + seed) * Math.sin(p.y * 2.7) + 0.13 * Math.sin(p.z * 5.3 + p.x * 4); at.setXYZ(i, p.x * k * 1.2, p.y * k * 0.72, p.z * k); } geo.computeVertexNormals();
      const rocks = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x8d8985, roughness: 1 }), count), m = new THREE.Matrix4(), q = new THREE.Quaternion(); let s = seed * 99; const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < count; i++) { const a = next() * 6.283, d = (size > 0.5 ? 25 : 4) + 110 * next() ** 1.5, k = size * (0.4 + next()), [x, z] = [Math.cos(a) * d, Math.sin(a) * d]; m.compose(new THREE.Vector3(x, this.height(x, z) + k * 0.2, z), q.setFromEuler(new THREE.Euler(next(), next() * 6, next())), new THREE.Vector3(k, k, k)); rocks.setMatrixAt(i, m); }
      rocks.castShadow = rocks.receiveShadow = true; rocks.frustumCulled = false; g.add(rocks);
    }
    // Home, hanging in the sky, about four times as wide as the Moon looks from Earth. Nearly half lit.
    const globe = add(g, new THREE.SphereGeometry(33, 64, 48), new THREE.MeshStandardMaterial({ map: earth, roughness: 0.6 }), -560, 560, -1500); globe.rotation.set(0.4, 2.2, 0); globe.castShadow = globe.receiveShadow = false;
    const sun = this.sun; sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04; const c = sun.shadow.camera; c.left = c.bottom = -38; c.right = c.top = 38; c.near = 1; c.far = 220; g.add(sun, sun.target); g.add(new THREE.HemisphereLight(0x2a3340, 0x4a4742, 0.5));
    // A small mast with the flag of the mark.
    add(g, new THREE.TorusGeometry(3.4, 0.03, 8, 90).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.55 }), 0, 0.05, 0);
    const fade = canvasTexture(4, 128, (k) => { const f = k.createLinearGradient(0, 0, 0, 128); f.addColorStop(0, 'rgba(190,215,255,.75)'); f.addColorStop(0.4, 'rgba(150,185,255,.22)'); f.addColorStop(1, 'rgba(120,160,255,0)'); k.fillStyle = f; k.fillRect(0, 0, 4, 128); });
    this.flame = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.75, 3.2, 40, 1, true).translate(0, -1.6, 0), new THREE.MeshBasicMaterial({ map: fade, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }));
    const puff = canvasTexture(64, 64, (k) => { const f = k.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(190,186,180,.5)'); f.addColorStop(1, 'rgba(190,186,180,0)'); k.fillStyle = f; k.fillRect(0, 0, 64, 64); });
    this.dust = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: puff, transparent: true, depthWrite: false }), DUST); this.dust.frustumCulled = false; g.add(this.dust);
    this.bits = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.05, 0.22), paint(COLOR.gold, 0.9, 0.4), 90); this.bits.frustumCulled = false; this.bits.castShadow = true; g.add(this.bits); this.root.visible = false;
  }
  /** Craters with raised rims, gentle swells, and hills on the skyline. Level at the mark. */
  height(x: number, z: number): number {
    const d = Math.hypot(x, z); let y = 0.25 * Math.sin(x / 17) * Math.cos(z / 23) * Math.min(1, d / 30) + Math.max(0, d - 300) * 0.045 * (1 + 0.8 * Math.sin(Math.atan2(z, x) * 5 + 1) + 0.5 * Math.sin(Math.atan2(z, x) * 13)) - (d * d) / 3.47e6;
    if (d < 260) for (const h of this.bowls) { const k = Math.hypot(x - h.x, z - h.z) / h.r; if (k < 2) y += h.r * (k < 1 ? 0.2 * (k * k) - 0.16 : 0.04 * (2 - k) ** 2); }
    return y;
  }
  /** Get ready for one landing. The pole has the Sun almost on the horizon. */
  stage(id: string, site: string, span: number, landing: Landing): void {
    this.root.remove(this.craft); this.craft = lander(id, span); this.craft.add(this.flame); this.root.add(this.craft); this.landing = landing; this.tall = id === 'bluemoon'; this.flame.position.y = this.tall ? 0.5 : 0.65; this.flame.scale.setScalar(this.tall ? 2.4 : 1);
    this.broken = false; this.lean = 0; this.shards.length = this.grains.length = 0; this.craft.rotation.set(0, 0, 0); this.sun.position.set(...(site === 'pole' ? [-110, 13, 40] : [-96, 40, 46]) as [number, number, number]);
  }
  sample(t: number): Tick { const { ticks } = this.landing!, i = ticks.findIndex((s) => s.t > t); if (i <= 0) return ticks[i === 0 ? 0 : ticks.length - 1]; const [a, b] = [ticks[i - 1], ticks[i]], k = (t - a.t) / (b.t - a.t); return Object.fromEntries((Object.keys(a) as (keyof Tick)[]).map((n) => [n, a[n] + (b[n] - a[n]) * k])) as unknown as Tick; }

  update(dt: number, t: number): void {
    const l = this.landing; if (!l) return;
    const s = this.sample(t), last = l.ticks[l.ticks.length - 1], done = t >= last.t, wreck = !l.ok && Math.hypot(last.vx, last.vy) > 6, far = Math.abs(s.x) > 4000 || s.alt > 4500;
    const at = this.craft.position; at.set(done && wreck ? THREE.MathUtils.clamp(s.x, -5, 5) : s.x, s.alt, 0); this.craft.visible = !far && !(done && wreck);
    // It leans to push sideways while it brakes.
    const tilt = s.alt > 200 ? Math.min(1.2, Math.abs(s.vx) / 90) : Math.min(0.12, Math.abs(s.vx) / 40); if (!done) this.craft.rotation.z = tilt * Math.sign(s.vx); else { this.lean += ((l.lean * Math.PI) / 180 - this.lean) * Math.min(1, dt * (l.lean > 60 ? 0.9 : 3)); this.craft.rotation.z = -this.lean; if (l.lean > 60) at.y += Math.sin(this.lean) * 0.4; }
    this.flame.visible = s.push > 0 && !done; this.flame.scale.y = (this.tall ? 2.4 : 1) * (0.5 + s.push) * (0.92 + Math.random() * 0.16);
    if (s.push > 0 && s.alt < 32 && !done) for (let i = 0; i < 6 && this.grains.length < DUST; i++) { const a = Math.random() * 6.283, v = 9 + Math.random() * 16; this.grains.push({ p: new THREE.Vector3(at.x + Math.cos(a) * 1.6, 0.12, Math.sin(a) * 1.6), v: new THREE.Vector3(Math.cos(a) * v, 0.15 + Math.random() * 1.3, Math.sin(a) * v), age: 0 }); }
    if (done && wreck && !this.broken) {
      this.broken = true; for (let i = 0; i < 90; i++) { const a = Math.random() * 6.283, v = 1 + 20 * Math.random() ** 2.5; this.shards.push({ p: new THREE.Vector3(at.x, 0.4, 0), v: new THREE.Vector3(Math.cos(a) * v, 3 + Math.random() * 16, Math.sin(a) * v), r: Math.random() * 9 }); }
      while (this.grains.length < DUST) { const a = Math.random() * 6.283, v = 5 + Math.random() * 34; this.grains.push({ p: new THREE.Vector3(at.x, 0.3, 0), v: new THREE.Vector3(Math.cos(a) * v, Math.random() ** 2 * 11, Math.sin(a) * v), age: 0 }); }
    }
    const m = new THREE.Matrix4(), q = this.camera.getWorldQuaternion(new THREE.Quaternion()), size = new THREE.Vector3();
    for (const p of this.grains) { p.age += dt; p.v.y -= 1.62 * dt; p.p.addScaledVector(p.v, dt); } for (let i = this.grains.length - 1; i >= 0; i--) if (this.grains[i].p.y < -0.5 || this.grains[i].age > 9) this.grains.splice(i, 1);
    for (let i = 0; i < DUST; i++) { const p = this.grains[i]; if (p) m.compose(p.p, q, size.setScalar(0.35 + p.age * 0.45)); else m.makeScale(0, 0, 0); this.dust.setMatrixAt(i, m); } this.dust.instanceMatrix.needsUpdate = true;
    // No air: things thrown up come straight back down, a sixth as fast.
    for (let i = 0; i < 90; i++) { const p = this.shards[i]; if (p) { if (p.p.y > 0.05 || p.v.y > 0) { p.v.y -= 1.62 * dt; p.p.addScaledVector(p.v, dt); p.r += dt * 3; p.p.y = Math.max(0.05, p.p.y); } m.compose(p.p, new THREE.Quaternion().setFromEuler(new THREE.Euler(p.r, p.r * 0.7, i)), size.setScalar((this.tall ? 2.6 : 1.3) * (0.4 + (i % 7) / 4))); } else m.makeScale(0, 0, 0); this.bits.setMatrixAt(i, m); } this.bits.instanceMatrix.needsUpdate = true;
  }
}
