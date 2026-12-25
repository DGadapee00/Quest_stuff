import * as THREE from 'three';
import type { Piece } from '../sim/shop/process';
import { COLOR, add, bake, box, canvasTexture, darkMetal, metal, paint, pipe, rod, type Shop } from './kit';
import * as Round from './round';

type P = [number, number][];
/** A ring or cup turned to this outline, which goes once round the cut face. */
const spun = (g: THREE.Object3D, outline: P, m: THREE.Material, sides = 72) => add(g, new Round.LatheGeometry([...outline, outline[0]].flatMap(([r, y]) => { const p = new THREE.Vector2(r, y); return [p, p.clone()]; }).slice(1, -1), sides), m);
const washer = (g: THREE.Object3D, inner: number, outer: number, y: number, m: THREE.Material) => { const o = add(g, new Round.RingGeometry(inner, outer, 72).rotateX(-Math.PI / 2), m, 0, y, 0); return o; };
const copper = () => paint(0xb06a3a, 0.9, 0.3), red = () => paint(0xd2261c, 0, 0.45);

/** How much a dome skin rises in the middle, on the bench model. */
const BOW = 0.016, EVEN = ['film', 'comb'];
const bowed = (g: THREE.Object3D, outline: P, m: THREE.Material) => { const [[, top], [r], , [, low]] = outline, at = (y: number) => Array.from({ length: 19 }, (_, i) => { const q = (i / 18) * r; return new THREE.Vector2(Math.max(0.0001, q), y + BOW * (1 - (q / r) ** 2)); }); add(g, new Round.LatheGeometry([...at(low), ...at(top).reverse()], 96), m); };
/** One piece, top side up, its middle at the origin. What is different about each side is there to be seen, not told. */
function piece({ shape, tall }: Piece): THREE.Group {
  const g = new THREE.Group(), h = tall / 2;
  if (shape === 'lip') { spun(g, [[0.028, -h], [0.041, -h], [0.041, h], [0.038, h], [0.0365, -h * 0.2], [0.0325, -h * 0.2], [0.031, h], [0.028, h]], paint(0xf4f1e4, 0, 0.35)); add(g, new Round.TorusGeometry(0.0345, 0.0016, 10, 90).rotateX(Math.PI / 2), metal(), 0, h * 0.15, 0); }
  if (shape === 'ball') { add(g, new Round.SphereGeometry(h, 72, 48), paint(0xdfe5e9, 0.95, 0.12)); for (const s of [-1, 1]) add(g, new Round.SphereGeometry(h * 1.004, 40, 12, 0, 6.283, 0, 0.6).rotateZ((s * Math.PI) / 2), paint(0x14181b, 0.2, 0.8)); box(g, 0.008, 0.02, 0.004, 0, 0, h - 0.0008, darkMetal(), 0.001); add(g, new Round.CylinderGeometry(0.0026, 0.0026, 0.001, 28), paint(0x0b0d0f, 0, 0.9), 0, h, 0); }
  if (shape === 'ring') { spun(g, [[0.027, -h], [0.042, -h], [0.042, h], [0.027, h]], metal()); for (let i = 0; i < 6; i++) add(g, new Round.TorusGeometry(0.0421, 0.0009, 8, 72).rotateX(Math.PI / 2), darkMetal(), 0, -h + 0.003 + i * 0.0031, 0); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, s = box(g, 0.012, 0.004, 0.006, 0.0345 * Math.cos(a), h, 0.0345 * Math.sin(a), paint(0x14181b, 0, 0.8), 0.001); s.rotation.y = -a; } }
  if (shape === 'bearing') {
    spun(g, [[0.035, -h], [0.042, -h], [0.042, h], [0.035, h]], metal()); spun(g, [[0.018, -h], [0.024, -h], [0.024, h], [0.018, h]], metal());
    for (let i = 0; i < 13; i++) { const a = (i / 13) * 6.283; add(g, new Round.SphereGeometry(0.0058, 24, 16), paint(0xf0f3f5, 0.95, 0.08), 0.0295 * Math.cos(a), 0, 0.0295 * Math.sin(a)); }
    spun(g, [[0.026, -0.0025], [0.033, -0.0025], [0.033, 0.0025], [0.026, 0.0025]], paint(0xe9e2cf, 0, 0.6)); washer(g, 0.0325, 0.0415, h + 0.0004, paint(0x101316, 0, 0.95)); washer(g, 0.0395, 0.0415, h + 0.0006, metal());
  }
  if (shape === 'tube') spun(g, [[0.0185, -h], [0.024, -h], [0.024, h], [0.0185, h]], paint(0xb8bec4, 0.9, 0.34));
  if (shape === 'wave') { const at = Array.from({ length: 73 }, (_, i) => { const a = (i / 72) * Math.PI * 2; return new THREE.Vector3(0.03 * Math.cos(a), h * 0.7 * Math.sin(a * 4), 0.03 * Math.sin(a)); }); for (const r of [0, 0.0032]) add(g, new Round.TubeGeometry(new THREE.CatmullRomCurve3(at.map((p) => p.clone().multiplyScalar(1 + r / 0.03)), true), 180, 0.0019, 10, true), paint(0x8b7fa8, 0.9, 0.3)); }
  if (shape === 'carbon') { spun(g, [[0.02, -h], [0.038, -h], [0.038, h * 0.5], [0.032, h], [0.023, h], [0.02, h * 0.5]], paint(0x1d2125, 0.15, 0.55)); washer(g, 0.0235, 0.0318, h + 0.0004, paint(0xdfe6ec, 0.98, 0.04)); }
  if (shape === 'nut') { const s = new THREE.Shape(Array.from({ length: 6 }, (_, i) => new THREE.Vector2(0.036 * Math.cos((i * Math.PI) / 3), 0.036 * Math.sin((i * Math.PI) / 3)))); s.holes.push(new THREE.Path().absarc(0, 0, 0.0185, 0, Math.PI * 2, true)); add(g, new THREE.ExtrudeGeometry(s, { depth: tall - 0.004, bevelSize: 0.0015, bevelThickness: 0.002, bevelSegments: 3, curveSegments: 40 }).rotateX(-Math.PI / 2).translate(0, -h + 0.002, 0), darkMetal()); }
  if (shape === 'cring') spun(g, [[0.049, -h], [0.053, -h], [0.053, h], [0.049, h]], paint(COLOR.gold, 0.95, 0.2), 96);
  const mark = (y: number, r: number) => { box(g, 0.004, 0.012, 0.006, r, y, 0, red(), 0.0005); }, holes = (r: number, y: number) => { for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; add(g, new Round.CylinderGeometry(0.0028, 0.0028, 0.0134, 20), paint(0x0e1113, 0, 0.9), r * Math.cos(a), y, r * Math.sin(a)); } };
  if (shape === 'chamber') {
    const inside: P = [[0.044, h], [0.044, 0.01], [0.034, -0.012], [0.021, -0.026], [0.023, -0.036], [0.036, -h]], outside: P = [[0.043, -h], [0.031, -0.036], [0.03, -0.026], [0.043, -0.01], [0.053, 0.012], [0.053, h - 0.013], [0.07, h - 0.013], [0.07, h]]; spun(g, [...inside, ...outside], copper(), 96); for (const [y, r] of [[-h + 0.008, 0.046], [h - 0.024, 0.057]]) add(g, new Round.TorusGeometry(r, 0.0065, 18, 90).rotateX(Math.PI / 2), metal(), 0, y, 0); holes(0.063, h - 0.0065); mark(h - 0.0065, 0.0705);
  }
  if (shape === 'injector') {
    spun(g, [[0.0001, -h + 0.006], [0.044, -h + 0.006], [0.07, -h + 0.006], [0.07, -h + 0.019], [0.052, -h + 0.019], [0.04, h - 0.006], [0.012, h - 0.004], [0.0001, h - 0.004]], paint(0xb8bec4, 0.9, 0.3), 96); add(g, new Round.CylinderGeometry(0.01, 0.01, 0.014, 32), metal(), 0, h, 0); add(g, new Round.TorusGeometry(0.0535, 0.005, 16, 72).rotateX(Math.PI / 2), metal(), 0, -h + 0.024, 0);
    for (let k = 0; k <= 3; k++) for (let i = 0; i < Math.max(1, k * 6); i++) { const a = (i / Math.max(1, k * 6)) * 6.283 + k * 0.2; add(g, new Round.CylinderGeometry(0.002, 0.002, 0.008, 14), metal(), 0.0115 * k * Math.cos(a), -h + 0.003, 0.0115 * k * Math.sin(a)); } washer(g, 0.0001, 0.043, -h + 0.0055, paint(0x9c9a92, 0.6, 0.75)).rotation.x = Math.PI; holes(0.063, -h + 0.0125); mark(-h + 0.0125, 0.0705);
  }
  if (shape === 'dome') { const m = paint(0xd3d8dc, 0.9, 0.3).clone(); m.side = THREE.DoubleSide; bowed(g, [[0, h], [0.092, h], [0.092, -h], [0, -h]], m); add(g, new Round.TorusGeometry(0.092, 0.0032, 10, 96).rotateX(Math.PI / 2), metal(), 0, -h * 0.2, 0); }
  if (shape === 'film') { const m = paint(0xb8432f, 0, 0.55).clone(); m.side = THREE.DoubleSide; bowed(g, [[0, 0.0006], [0.089, 0.0006], [0.089, -0.0006], [0, -0.0006]], m); }
  if (shape === 'comb') { const wall = paint(0xc9a24d, 0.45, 0.4).clone(); wall.side = THREE.DoubleSide; for (let q = -8; q <= 8; q++) for (let r = -8; r <= 8; r++) { const x = 0.0105 * (q + r / 2) * 1.0, z = 0.0105 * 0.866 * r, d = Math.hypot(x, z); if (d < 0.084) add(g, new Round.CylinderGeometry(0.00606, 0.00606, tall, 6, 1, true), wall, x, BOW * (1 - (d / 0.092) ** 2), z); } }
  if (shape === 'cup') { spun(g, [[0.012, -h], [0.044, -h], [0.044, h], ...Array.from({ length: 13 }, (_, i): [number, number] => { const a = (i / 12) * 0.9; return [0.0268 * Math.cos(a) + 0.0005, h - 0.0268 * Math.sin(a)]; }), [0.012, -h * 0.62]], metal(), 90); add(g, new Round.TorusGeometry(0.0445, 0.0012, 8, 90).rotateX(Math.PI / 2), darkMetal(), 0, h * 0.5, 0); }
  if (shape === 'swivel') { add(g, new Round.SphereGeometry(h, 72, 48), paint(0xd9cf9a, 0, 0.45)); add(g, new Round.CylinderGeometry(0.009, 0.009, tall + 0.004, 40), metal()); }
  bake(g); const wide = new THREE.Box3().setFromObject(g).max.x;
  // Fills the hole, so pointing at the middle of a ring takes hold of the ring.
  add(g, new Round.CylinderGeometry(wide, wide, Math.max(tall, 0.012), 24), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); return g;
}

interface Loose { spec: Piece; n: number; body: THREE.Group; home: THREE.Vector3; to: THREE.Vector3; turn: THREE.Quaternion; held: boolean }
const TABLE = 0.912, UP = new THREE.Vector3(0, 1, 0);

/** Pieces on the table and a stand to put them on. They can be picked up and turned any way, and go on either way up. */
export class HandStand {
  readonly root = new THREE.Group();
  private readonly at = new THREE.Vector3(0, TABLE, -0.02);
  private loose: Loose[] = [];
  private pile: Loose[] = [];
  inHand = '';
  constructor(private readonly shop: Shop, parent: THREE.Object3D) {
    parent.add(this.root); const g = new THREE.Group(), base = new THREE.Group(); g.position.copy(this.at); this.root.add(g); g.add(base);
    add(base, new Round.CylinderGeometry(0.1, 0.105, 0.012, 96), darkMetal(), 0, 0.006, 0); add(base, new Round.CylinderGeometry(0.05, 0.05, 0.004, 72), metal(), 0, 0.014, 0); for (let i = 0; i < 3; i++) { const a = (i * 2 * Math.PI) / 3 - Math.PI / 2; rod(base, 0.0045, 0.0045, 0.24, 0, 0, 0, metal()).rotation.z = Math.PI / 2; const last = base.children[base.children.length - 1]; last.position.set(0.084 * Math.cos(a), 0.012, 0.084 * Math.sin(a)); add(base, new Round.SphereGeometry(0.008, 24, 16), paint(COLOR.orange, 0, 0.4), 0.084 * Math.cos(a), 0.254, 0.084 * Math.sin(a)); }
    bake(base); this.root.visible = false;
  }
  /** Lay the pieces out, every one of them some way or other. */
  lay(pieces: Piece[], luck: (n: number) => number): void {
    this.clear(); const spots = [-0.72, -0.56, -0.4, 0.44, 0.6, 0.76];
    this.loose = pieces.map((spec, i) => {
      const body = piece(spec), home = new THREE.Vector3(spots[(i * 5 + 1) % 6], TABLE + spec.tall / 2, i % 2 ? 0.04 : -0.08), turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(luck(60 + i) < 0.5 && !EVEN.includes(spec.shape) ? Math.PI : 0, spec.marked ? (Math.PI / 12) * (3 + Math.floor(luck(70 + i) * 17)) : 0, 0)), l: Loose = { spec, n: i + 1, body, home, to: home.clone(), turn, held: false };
      this.settle(l); body.position.copy(l.to); body.quaternion.copy(turn); this.root.add(body); this.shop.hands.touchable.add(body);
      body.userData.target = { kind: 'free', first: 'move', grab: () => this.lift(l), drop: () => this.put(l) }; return l;
    });
  }
  clear(): void { for (const l of this.loose) { this.shop.hands.touchable.delete(l.body); l.body.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); l.body.removeFromParent(); } this.loose = []; this.pile = []; this.inHand = ''; }
  private lift(l: Loose): void {
    const i = this.pile.indexOf(l); if (i >= 0 && i < this.pile.length - 1) { this.shop.news('There is something on top of it.'); this.shop.hands.releaseAll(); return; }
    if (i >= 0) this.pile.pop(); l.held = true; this.inHand = l.spec.name;
  }
  private put(l: Loose): void {
    if (!l.held) return; l.held = false; this.inHand = '';
    const p = l.body.position, up = UP.clone().applyQuaternion(l.body.quaternion), across = Math.hypot(p.x - this.at.x, p.z - this.at.z), high = 0.016 + this.pile.reduce((a, q) => a + q.spec.tall, 0), flip = up.y < 0 && !EVEN.includes(l.spec.shape);
    // However it was tipped, it comes to rest flat, whichever way up was nearer.
    const side = new THREE.Vector3(1, 0, 0).applyQuaternion(l.body.quaternion); let yaw = Math.atan2(-side.z, side.x);
    if (across < 0.06 && Math.abs(up.y) > 0.86 && p.y < TABLE + 0.5) {
      if (l.spec.marked) { const step = Math.PI / 12, base = this.yaw(this.pile[0]); yaw = base + Math.round((yaw - base) / step) * step; }
      this.pile.push(l); l.to.set(this.at.x, TABLE + high + l.spec.tall / 2, this.at.z); this.shop.sound.beep(420, 0.05); this.shop.hands.buzz(null, 0.4, 30);
    } else l.to.copy(Math.abs(p.x) < 0.9 && Math.abs(p.z) < 0.33 && across > 0.16 ? p.clone().setY(l.home.y) : l.home);
    l.turn.setFromEuler(new THREE.Euler(0, yaw, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(flip ? Math.PI : 0, 0, 0))); this.settle(l);
  }
  /** A bowed skin lying hollow side up rests on its middle. */
  private settle(l: Loose): void { if (l.spec.shape === 'dome' && UP.clone().applyQuaternion(l.turn).y < 0) l.to.y += BOW; }
  private yaw(l?: Loose): number { if (!l) return 0; const s = new THREE.Vector3(1, 0, 0).applyQuaternion(l.turn); return Math.atan2(-s.z, s.x); }
  update(dt: number): void { const k = Math.min(1, dt * 14); for (const l of this.loose) if (!l.held) { l.body.position.lerp(l.to, k); l.body.quaternion.slerp(l.turn, k); } }
  get map(): number[] { return this.pile.map((l) => UP.clone().applyQuaternion(l.turn).y > 0 ? l.n : -l.n); }
  /** Degrees between the marked piece and the one it stands on. */
  get turned(): number { const m = this.pile.find((l) => l.spec.marked); if (!m) return 0; const d = this.yaw(m) - this.yaw(this.pile[0]); return Math.round((Math.atan2(Math.sin(d), Math.cos(d)) * 180) / Math.PI); }
}

/** A lever bender. It bends as far as the lever is lifted and never back. */
export class Bender {
  readonly root = new THREE.Group();
  private readonly arm = new THREE.Group();
  private readonly tube: THREE.Mesh;
  private readonly die: THREE.Mesh;
  private shown = '';
  constructor(shop: Shop, parent: THREE.Object3D, turn: (degrees: number) => void) {
    const g = this.root; parent.add(g); g.position.set(0, 1.2, 0.12); g.visible = false; const body = new THREE.Group(); g.add(body);
    box(body, 0.16, 0.28, 0.06, 0, -0.15, -0.09, paint(0x2f5f78, 0.1, 0.36), 0.015); box(body, 0.34, 0.02, 0.16, 0, -0.283, -0.05, darkMetal(), 0.006); box(body, 0.05, 0.15, 0.03, -0.27, -0.09, -0.03, darkMetal(), 0.006); box(body, 0.05, 0.28, 0.03, -0.27, -0.15, -0.06, paint(0x2f5f78, 0.1, 0.36), 0.008); box(body, 0.3, 0.02, 0.05, -0.16, -0.283, -0.06, darkMetal(), 0.006);
    // The scale. Zero points right and it runs up.
    const face = canvasTexture(1024, 1024, (c) => { c.translate(512, 512); c.fillStyle = '#e9ecea'; c.beginPath(); c.arc(0, 0, 505, 0, 7); c.fill(); c.strokeStyle = c.fillStyle = '#1b252d'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '650 46px system-ui, sans-serif'; for (let d = 0; d <= 130; d += 1) { const a = (-d * Math.PI) / 180, long = d % 10 ? d % 5 ? 22 : 36 : 54; c.lineWidth = d % 10 ? 3 : 6; c.beginPath(); c.moveTo(496 * Math.cos(a), 496 * Math.sin(a)); c.lineTo((496 - long) * Math.cos(a), (496 - long) * Math.sin(a)); c.stroke(); if (d % 10 === 0) c.fillText(String(d), 402 * Math.cos(a), 402 * Math.sin(a)); } });
    add(body, new Round.CylinderGeometry(0.19, 0.19, 0.012, 96).rotateX(Math.PI / 2), darkMetal(), 0, 0, -0.062); add(body, new Round.CircleGeometry(0.186, 96), new THREE.MeshStandardMaterial({ map: face, roughness: 0.5 }), 0, 0, -0.055); bake(body);
    this.die = add(g, new THREE.BufferGeometry(), metal()); this.tube = add(g, new THREE.BufferGeometry(), paint(0xc3cad0, 0.95, 0.22));
    const { arm } = this; g.add(arm); box(arm, 0.36, 0.03, 0.012, 0.18, 0, 0.034, metal(), 0.004); add(arm, new Round.CylinderGeometry(0.02, 0.02, 0.09, 40).rotateX(Math.PI / 2), darkMetal(), 0, 0, 0); pipe(arm, [[0.34, 0, 0.04], [0.38, 0, 0.045], [0.5, 0, 0.045]], 0.013, paint(COLOR.orange, 0, 0.42)); add(arm, new Round.CylinderGeometry(0.0025, 0.0025, 0.19, 10).rotateZ(Math.PI / 2), paint(0xd2261c, 0, 0.5), 0.09, 0, 0.045); bake(arm);
    add(arm, new THREE.BoxGeometry(0.56, 0.09, 0.06), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), 0.28, 0, 0.03);
    arm.userData.target = { kind: 'dial', pivot: g, turn: (rad: number) => turn((rad * 180) / Math.PI) }; shop.hands.touchable.add(arm);
  }
  /** `lever` and `bent` are in degrees, `radius` in tube diameters. */
  show(lever: number, bent: number, radius: number): void {
    this.arm.rotation.z = (lever * Math.PI) / 180; const key = `${bent.toFixed(1)}/${radius}`; if (key === this.shown) return; this.shown = key;
    const t = 0.013, R = Math.min(0.15, Math.max(0.03, t * 2 * radius * 0.9)), a = (bent * Math.PI) / 180, pts = [new THREE.Vector3(-0.36, -R, 0), new THREE.Vector3(-0.18, -R, 0)]; for (let i = 0; i <= 24; i++) { const u = (a * i) / 24 - Math.PI / 2; pts.push(new THREE.Vector3(R * Math.cos(u), R * Math.sin(u), 0)); } const end = pts[pts.length - 1], out = new THREE.Vector3(Math.cos(a), Math.sin(a), 0); pts.push(end.clone().addScaledVector(out, 0.1), end.clone().addScaledVector(out, 0.2));
    this.tube.geometry.dispose(); this.tube.geometry = new Round.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 120, t, 24); this.die.geometry.dispose(); this.die.geometry = new Round.LatheGeometry([[0.0001, -0.02], [R, -0.02], [R, -t], [R - t * 0.7, -t * 0.7], [Math.max(0.004, R - t), 0], [R - t * 0.7, t * 0.7], [R, t], [R, 0.02], [0.0001, 0.02]].map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r), y)), 80).rotateX(Math.PI / 2);
  }
}
