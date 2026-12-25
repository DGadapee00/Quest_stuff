import * as THREE from 'three';
import { part, type PartId } from '../sim/catalog';
import { Drive, type Carrier } from '../sim/haul';
import { BAYS, DOCK, HALL, bayOf, homeOf } from '../sim/plan';
import type { Control } from '../sim/rigs';
import { INK, Panel } from '../vr/panel';
import { COLOR, add, bake, box, darkMetal, metal, paint, pipe, type Shop } from './kit';
import { bolts, stick, stop } from './sticker';
import { Controls } from './rig-station';
import { RocketModel } from './rocket';
import * as Round from './round';

const lever = (id: string, label: string, kind: Control['kind'] = 'spring'): Control => ({ id, label, kind, min: -1, max: 1, value: 0 });
/** A walk-behind machine that takes a finished part through the building. */
export class HaulStation {
  drive: Drive | null = null;
  private readonly root = new THREE.Group();
  private readonly bodies = {} as Record<Carrier, THREE.Group>;
  private readonly bed = new THREE.Group();
  private readonly load = new THREE.Group();
  private readonly cover: THREE.Mesh;
  private readonly straps: THREE.Object3D[] = [];
  private readonly wheels: THREE.Object3D[] = [];
  private readonly controls: Controls;
  private readonly handle = new THREE.Group();
  private readonly panel = new Panel(760, 620, 0.5);
  private readonly models = new RocketModel();
  private readonly levers = [lever('go', 'Go'), lever('steer', 'Steer'), lever('raise', 'Raise')];
  /** Held keys, from the keyboard: the same three. */
  readonly keys: Record<string, number> = { go: 0, steer: 0, raise: 0 };
  private hits = 0;

  constructor(private readonly shop: Shop) {
    shop.scene.add(this.root); this.root.visible = false; const orange = paint(COLOR.orange, 0.1, 0.36), dark = darkMetal(), black = paint(COLOR.rubber, 0, 0.75);
    // Everything points at -z, the way it drives.
    const make = (long: number, wide: number, dress: (g: THREE.Group) => void) => { const g = new THREE.Group(); this.root.add(g); for (const s of [-1, 1]) { box(g, 0.1, 0.12, long * 2, s * (wide - 0.12), 0.24, 0, orange, 0.02); for (const z of [-long + 0.2, long - 0.2]) { const w = new THREE.Group(); w.userData.live = true; w.position.set(s * (wide - 0.1), 0.12, z); g.add(w); add(w, new Round.CylinderGeometry(0.12, 0.12, 0.08, 32).rotateZ(Math.PI / 2), black); add(w, new Round.CylinderGeometry(0.05, 0.05, 0.084, 6).rotateZ(Math.PI / 2), metal()); bake(w); this.wheels.push(w); } } for (const z of [-long + 0.1, 0, long - 0.1]) box(g, wide * 2 - 0.2, 0.08, 0.1, 0, 0.24, z, dark, 0.01); dress(g); bake(g); return g; };
    this.bodies.lift = make(1.35, 0.6, (g) => { for (const s of [-1, 1]) box(g, 0.1, 1.9, 0.14, s * 0.3, 1.1, 1.12, orange, 0.015); box(g, 0.8, 0.5, 0.4, 0, 0.5, 1.2, paint(COLOR.dark, 0.1, 0.4), 0.05); box(g, 0.72, 0.1, 0.16, 0, 2.05, 1.12, orange, 0.015); stick(g, 'lift', 0.26, 0, 0.58, 1.402); stick(g, 'plateB', 0.14, 0.27, 0.36, 1.402); stick(g, 'stripe', 0.7, 0, 2.05, 1.202); stick(g, 'pinch', 0.1, 0.3, 1.5, 1.192); stick(g, 'nostep', 0.09, -0.3, 0.9, 1.192); bolts(g, [-1, 1].flatMap((s) => [0.4, 0.5, 1.85, 1.95].map((y): [number, number, number] => [s * 0.33, y, 1.19])), 0.009); for (const s of [-1, 1]) { for (let i = 0; i < 26; i++) box(g, 0.018, 0.03, 0.012, s * 0.215, 0.6 + i * 0.05, 1.12, dark, 0.004); add(g, new Round.CylinderGeometry(0.032, 0.032, 1.3, 24), metal(), s * 0.12, 1.2, 1.15); } pipe(g, [[0.12, 0.7, 1.2], [0.05, 0.95, 1.24], [-0.12, 0.72, 1.2]], 0.01, black); for (const s of [-1, 1]) add(g, new Round.SphereGeometry(0.035, 24, 12, 0, 6.283, 0, 1.571).rotateX(Math.PI / 2), paint(0xc9281e, 0, 0.2), s * 0.32, 0.72, 1.4); });
    this.bodies.cart = make(0.7, 0.42, (g) => { for (const s of [-1, 1]) for (const z of [-0.55, 0.55]) box(g, 0.04, 0.55, 0.04, s * 0.32, 0.5, z, metal(), 0.006); box(g, 0.72, 0.02, 1.2, 0, 0.42, 0, metal(), 0.005); pipe(g, [[-0.3, 0.72, 0.72], [-0.3, 0.95, 0.78], [0.3, 0.95, 0.78], [0.3, 0.72, 0.72]], 0.014, metal()); stick(g, 'esd', 0.2, 0, 0.3, 0.704); stick(g, 'bars', 0.1, 0.25, 0.42, 0.602); });
    this.bodies.dolly = make(1.35, 0.62, () => {});
    this.root.add(this.bed); this.bed.add(this.load); box(this.bed, 0.9, 0.05, 1.3, 0, -0.03, 0, dark, 0.01).userData.live = true;
    this.cover = add(this.bed, new THREE.BoxGeometry(1, 1, 1, 6, 4, 6), new THREE.MeshStandardMaterial({ color: 0xe4edf2, transparent: true, opacity: 0.62, roughness: 0.18, side: THREE.DoubleSide })); const p = this.cover.geometry.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const k = 1 + 0.025 * Math.sin(i * 12.9) * (0.5 - p.getY(i)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } this.cover.geometry.computeVertexNormals();
    for (let i = 0; i < 4; i++) { const s = box(this.bed, 1, 0.012, 0.045, 0, 0, 0, paint(0xe8a02c, 0, 0.7), 0.004); this.straps.push(s); }
    // The tiller: three levers and a screen, on a post at the back.
    this.root.add(this.handle); pipe(this.handle, [[0, 0.25, -0.25], [0, 0.6, -0.1], [0, 0.93, 0]], 0.025, dark); box(this.handle, 0.7, 0.05, 0.3, 0, 0.95, 0, paint(0x39434c, 0.3, 0.45), 0.015).rotation.x = 0.42; stop(this.handle, 0.27, 0.86, 0.1); bake(this.handle); this.controls = new Controls(shop); this.controls.root.position.y = 0.978; this.handle.add(this.controls.root);
    this.panel.mesh.position.set(0.62, 1.42, -0.06); this.panel.mesh.rotation.set(-0.1, -0.5, 0); this.handle.add(this.panel.mesh); shop.hands.touchable.add(this.panel.mesh);
  }
  /** Go and get this part. */
  fetch(id: PartId): void {
    if (!this.drive || this.drive.id !== id) {
      this.drive = new Drive(id); this.hits = 0; const { ride } = this.drive; for (const [k, b] of Object.entries(this.bodies)) b.visible = k === ride.by; const model = this.models.parts[id]; for (const m of Object.values(this.models.parts)) m.removeFromParent(); this.load.clear(); this.load.add(model); model.visible = true; model.position.set(0, 0, 0); this.load.rotation.set(0, Math.PI / 2, 0); this.load.position.set(0, 0, 0); this.load.scale.setScalar(1);
      // Sit it on the bed whatever its shape, and shrink nothing: it is as big as it will be on the rocket.
      this.bed.position.set(0, 0, 0); this.bed.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(model), inv = this.bed.matrixWorld.clone().invert(); b.applyMatrix4(inv); const c = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3()); this.load.position.set(-c.x, -b.min.y, -c.z);
      this.cover.scale.set(size.x + 0.08, size.y + 0.06, size.z + 0.08); this.cover.position.set(0, size.y / 2 + 0.03, 0); this.straps.forEach((s, i) => { s.scale.x = size.x + 0.1; s.position.set(0, size.y + 0.066, (i - 1.5) * size.z * 0.24); }); this.handle.position.set(0, 0, ride.long + 0.35);
    }
    this.controls.set(this.levers, (c, v) => { c.value = Math.max(c.min, Math.min(c.max, v)); }); this.pose(); this.shop.travel('haul');
  }
  forget(): void { this.drive = null; this.root.visible = false; this.controls.clear(); }
  /** Where the driver stands, and which way they face. */
  get spot(): { x: number; z: number; yaw: number } { const d = this.drive; if (!d) return { x: 0, z: 5.4, yaw: 0 }; const [ax, az] = d.ahead, back = d.ride.long + 0.95; return { x: d.x - ax * back, z: d.z - az * back, yaw: d.yaw }; }

  update(dt: number, here: boolean): void {
    const d = this.drive; this.root.visible = !!d; if (!d) return;
    if (here) {
      const ask = (id: string) => Math.max(-1, Math.min(1, this.levers.find((c) => c.id === id)!.value + this.keys[id])); d.go = ask('go'); d.steer = -ask('steer'); d.raise = ask('raise'); d.tick(dt);
      const { sound } = this.shop; sound.run('truck', { pitch: 40 + Math.abs(d.v) * 46, loud: 0.012 + Math.abs(d.v) * 0.012 + Math.abs(d.raise) * 0.02, rough: 0.5 });
      if (d.shock > this.hits + 0.05) { if (d.shock > 0.4) { sound.clank(0.8, Math.min(0.3, d.shock * 0.1)); this.shop.hands.buzz(null, Math.min(1, d.shock * 0.4), 120); } this.hits = d.shock; }
      if (d.dropped) { this.shop.program.dropped(d.id); sound.clank(1, 0.4); this.shop.news(`It went over. The ${part(d.id).name.toLowerCase()} is scrap.`, true); this.forget(); this.shop.travel('hangar'); return; }
      this.controls.pose(); this.draw(d);
    }
    this.pose(); for (const w of this.wheels) w.rotation.x -= (d.v * dt) / 0.12;
  }
  private pose(): void { const d = this.drive!; this.root.position.set(d.x, 0, d.z); this.root.rotation.y = d.yaw; const low = d.ride.by === 'cart' ? 0.78 : 0.36; this.bed.position.set(Math.sin(d.sway) * 0.4, low + d.height * 0.22, 0); this.bed.rotation.z = -d.sway; this.cover.visible = d.cover; this.straps.forEach((s, i) => { s.visible = i < d.straps; }); }
  private draw(d: Drive): void {
    const wait = d.waiting, b = bayOf(homeOf(d.id));
    this.panel.draw(JSON.stringify([d.id, d.x.toFixed(1), d.z.toFixed(1), d.yaw.toFixed(1), d.height.toFixed(1), d.cover, d.straps, d.shock.toFixed(1), wait, Math.abs(d.v) < 0.05]), (s) => {
      s.text(part(d.id).name, 24, 34, 32, INK.text, 460, 'left', true); s.text(`from ${b.name.toLowerCase()}`, 736, 34, 22, INK.dim, 260, 'right');
      // The floor plan, with you on it.
      const X = (x: number) => 20 + ((x - HALL.x0) / (HALL.x1 - HALL.x0)) * 720, Z = (z: number) => 64 + ((z - HALL.z0) / (HALL.z1 - HALL.z0)) * 330; s.box(20, 64, 720, 330, '#0e1a24'); for (const q of BAYS) s.box(X(q.x0) + 2, Z(q.z0) + 2, X(q.x1) - X(q.x0) - 4, Z(q.z1) - Z(q.z0) - 4, q === b ? '#35556f' : INK.card); s.box(X(DOCK.x0), Z(DOCK.z0), X(DOCK.x1) - X(DOCK.x0), Z(DOCK.z1) - Z(DOCK.z0), INK.good); s.box(X(-9), Z(-0.6), X(9) - X(-9), 8, INK.dim);
      const [ax, az] = d.ahead; s.path([[X(d.x), Z(d.z)], [X(d.x + ax * 4), Z(d.z + az * 4)]], INK.on, 5); s.dot(X(d.x), Z(d.z), 9, INK.on);
      s.button(d.cover ? 'Cover is on' : 'Put the cover on', 20, 410, 235, 56, () => { d.cover = !d.cover; }, d.cover); s.button(`Straps: ${d.straps} of 4`, 262, 410, 235, 56, Math.abs(d.v) < 0.05 ? () => { d.straps = d.straps >= 4 ? 0 : d.straps + 1; this.shop.sound.clank(0.12, 0.08); } : null, d.straps === 4); s.button('Leave it here', 505, 410, 235, 56, () => this.shop.travel('hangar'));
      s.box(20, 478, 720, 50, INK.card); s.text(`Shock recorder ${d.shock.toFixed(1)} g`, 40, 503, 25, INK.text, 340); s.text(`Sticker: ${d.ride.g} g at most`, 722, 503, 25, INK.dim, 340, 'right');
      s.button(wait || 'Hand it over to the crane', 20, 540, 480, 62, wait ? null : () => { const { program, news } = this.shop; if (program.arrive(d.id, d.marks, d.shock)) news(`${part(d.id).name} is beside the rocket.`); this.forget(); this.shop.travel('hangar'); }, !wait); s.button('Send it back', 510, 540, 230, 62, !wait || d.inside ? () => { const { program, news } = this.shop; program.reopen(d.id); news(`${part(d.id).name} is up for inspection again.`); this.forget(); this.shop.travel('hangar'); } : null);
    });
  }
}
