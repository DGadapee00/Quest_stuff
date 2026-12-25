import * as THREE from 'three';
import { PARTS, part, type PartId } from '../sim/catalog';
import { CREW_FEE, Crane, RIDES } from '../sim/haul';
import { HALL } from '../sim/plan';
import type { Control } from '../sim/rigs';
import { luck } from '../sim/shop/process';
import { INK, Panel } from '../vr/panel';
import { RAIL } from './facility';
import { COLOR, add, bake, box, darkMetal, metal, paint, type Shop } from './kit';
import { Controls } from './rig-station';
import { RocketModel } from './rocket';
import { CRADLE } from './site';
import * as Round from './round';

/** These cannot come down through the tank wall. They slide in from the engine end, this far. */
const SLIDES: Partial<Record<PartId, number>> = { downcomer: 5.6, fuelLine: 2.6, press: 5.6 };
const DEG = Math.PI / 180;

/** The bridge crane over the rocket, and the pendant that runs it. */
export class Hoist {
  private readonly load = new THREE.Group();
  private readonly ghost = new THREE.Group();
  private readonly models = new RocketModel();
  private readonly bridge = new THREE.Group();
  private readonly trolley = new THREE.Group();
  private readonly cables: THREE.Mesh[] = [];
  private readonly slings: THREE.Mesh[] = [];
  private readonly hook = new THREE.Group();
  private readonly stands = new THREE.Group();
  private readonly desk = new THREE.Group();
  readonly controls: Controls;
  private readonly panel = new Panel(900, 720, 0.66);
  private readonly list: Control[] = [
    { id: 'along', label: 'Along', kind: 'spring', min: -1, max: 1, value: 0 }, { id: 'away', label: 'Away', kind: 'spring', min: -1, max: 1, value: 0 }, { id: 'up', label: 'Hoist', kind: 'spring', min: -1, max: 1, value: 0 },
    { id: 'roll', label: 'Turn it', kind: 'wheel', min: -999, max: 999, value: 0, turn: 4 }, { id: 'tilt', label: 'Level it', kind: 'wheel', min: -999, max: 999, value: 0, turn: 1.5 }, { id: 'slow', label: 'Creep', kind: 'switch', min: 0, max: 1, value: 0 }, { id: 'tag', label: 'Tag line', kind: 'switch', min: 0, max: 1, value: 0 },
  ];
  /** Held keys do the same as the levers. */
  readonly keys: Record<string, number> = { along: 0, away: 0, up: 0 };
  onDrive: (id: PartId) => void = () => {};
  crane: Crane | null = null;
  private held = false;
  private id: PartId | undefined;
  private tall = 1;
  private readonly offset = new THREE.Vector3();
  /** The middle of the part's place in the rocket. */
  readonly slot = new THREE.Vector3();
  /** Where along the rocket to stand to move it. */
  get standAt(): number { return this.id ? this.slot.x - (SLIDES[this.id] ? SLIDES[this.id]! / 2 : 0) : 0; }

  constructor(private readonly shop: Shop) {
    shop.scene.add(this.load, this.ghost, this.bridge, this.hook, this.stands, this.desk); const yellow = paint(0xe3b32c, 0.1, 0.4), dark = darkMetal(), deep = 7.4;
    // Two girders across the high bay, riding on the rails.
    for (const x of [-0.55, 0.55]) { box(this.bridge, 0.28, 0.62, deep * 2, x, 0.42, 0, yellow, 0.02); for (const s of [-1, 1]) box(this.bridge, 0.34, 0.05, deep * 2, x, 0.42 + s * 0.31, 0, yellow, 0.01); } for (const z of [-deep, deep]) { box(this.bridge, 2.4, 0.36, 0.34, 0, 0.24, z, yellow, 0.03); for (const x of [-0.95, 0.95]) add(this.bridge, new Round.CylinderGeometry(0.17, 0.17, 0.12, 32).rotateX(Math.PI / 2), dark, x, 0.12, z); }
    box(this.bridge, 1.0, 0.5, 0.05, 0, 0.42, 3.4, paint(0xf6f7f5, 0, 0.5), 0.005); bake(this.bridge); this.bridge.add(this.trolley); box(this.trolley, 1.5, 0.12, 0.9, 0, 0.82, 0, dark, 0.02); add(this.trolley, new Round.CylinderGeometry(0.2, 0.2, 0.8, 40).rotateZ(Math.PI / 2), metal(), 0, 1.05, 0); box(this.trolley, 0.42, 0.36, 0.36, 0.5, 1.05, 0.2, paint(COLOR.orange, 0.1, 0.4), 0.04); bake(this.trolley);
    for (let i = 0; i < 4; i++) { const c = add(shop.scene, new Round.CylinderGeometry(0.007, 0.007, 1, 8), dark); c.castShadow = false; this.cables.push(c); } for (let i = 0; i < 2; i++) this.slings.push(add(shop.scene, new Round.CylinderGeometry(0.011, 0.011, 1, 10), paint(0x5b48a8, 0, 0.75)));
    const { hook } = this; box(hook, 0.34, 0.26, 0.2, 0, 0.2, 0, paint(COLOR.orange), 0.05); for (const x of [-0.09, 0.09]) add(hook, new Round.CylinderGeometry(0.09, 0.09, 0.05, 40).rotateX(Math.PI / 2), metal(), x, 0.22, 0.1); add(hook, new Round.TorusGeometry(0.06, 0.018, 16, 48, 4.6).rotateZ(2.4), metal(), 0, 0.02, 0); bake(hook);
    for (const x of [-13.2, -11.4, -9.6]) { box(this.stands, 0.5, 0.04, 0.5, x, 0.02, 0, darkMetal(), 0.01); add(this.stands, new Round.CylinderGeometry(0.03, 0.04, 1.24, 24), paint(COLOR.orange), x, 0.64, 0); for (const z of [-0.07, 0.07]) add(this.stands, new Round.CylinderGeometry(0.025, 0.025, 0.08, 24).rotateZ(Math.PI / 2), metal(), x, 1.29, z); } bake(this.stands);
    const d = this.desk; box(d, 0.09, 0.9, 0.09, 0, 0.47, -0.05, yellow, 0.01); box(d, 0.6, 0.05, 0.5, 0, 0.05, -0.05, dark, 0.01); for (const x of [-0.24, 0.24]) for (const z of [-0.24, 0.14]) add(d, new Round.CylinderGeometry(0.035, 0.035, 0.03, 20).rotateZ(Math.PI / 2), dark, x, 0.02, z); box(d, 0.92, 0.06, 0.46, 0, 0.945, 0, yellow, 0.02).rotation.x = 0.42; bake(d); this.controls = new Controls(shop); this.controls.root.position.y = 0.978; d.add(this.controls.root); this.panel.mesh.position.set(0.86, 1.42, -0.34); this.panel.mesh.rotation.set(0, -0.55, 0); d.add(this.panel.mesh); shop.hands.touchable.add(this.panel.mesh);
    this.controls.set(this.list, (c, v) => {
      const next = Math.max(c.min, Math.min(c.max, v)); if (this.crane && c.id === 'roll') this.crane.roll += next - c.value; if (this.crane && c.id === 'tilt') this.crane.tilt += next - c.value; c.value = next;
    });
    const from = new THREE.Vector3();
    this.load.userData.target = {
      // The big parts hang from the crane: a hand on them only takes the swing out. The long ones slide along their stands.
      kind: 'slide', grab: () => { from.copy(this.offset); this.held = true; },
      move: (d: THREE.Vector3) => { const far = this.id && SLIDES[this.id]; if (far) this.offset.set(Math.max(-far, Math.min(0, from.x + d.x)), 0, 0); },
      drop: () => { this.held = false; if (this.id && SLIDES[this.id] && this.offset.length() < 0.28) this.set(this.id, []); },
    };
    shop.hands.touchable.add(this.load);
  }
  private set(id: PartId, marks: Iterable<string>): void { const { shop } = this; if (shop.program.setDown(id, marks)) { shop.sound.clank(0.7, 0.22); shop.hands.buzz(null, 0.8, 90); shop.news(`${part(id).name} installed.`); } }
  /** Finished parts still in their own bay. */
  get waiting(): PartId[] { return PARTS.filter((p) => this.shop.program.away(p.id)).map((p) => p.id); }
  get next(): PartId | undefined { return PARTS.find((p) => p.id !== 'loxFlange' && this.shop.program.canInstall(p.id) && !this.shop.program.away(p.id))?.id; }

  update(dt: number, here: boolean): void {
    const id = here ? this.next : undefined;
    if (id !== this.id) {
      this.id = id; this.crane = null; this.held = false; this.load.clear(); this.ghost.clear(); this.load.rotation.set(0, 0, 0);
      if (id) {
        const spec = part(id), model = this.models.parts[id]; model.visible = true; model.position.set(-spec.length / 2, 0, 0); this.load.add(model);
        this.slot.copy(CRADLE); this.slot.x += spec.at + spec.length / 2; const far = SLIDES[id], wide = id === 'downcomer' ? 0.3 : id === 'computer' || id === 'gnc' ? 0.7 : 1.22; if (far) this.offset.set(-far, 0, 0); else { this.crane = new Crane(id, (n) => luck(this.shop.program.state.seed + PARTS.findIndex((p) => p.id === id), n)); this.tall = wide / 2; }
        const cage = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(spec.length, wide, wide)), new THREE.LineBasicMaterial({ color: COLOR.orange, depthTest: !far })); this.ghost.add(cage);
      }
    }
    const { crane } = this, hung = !!crane; this.load.visible = this.ghost.visible = !!id; this.hook.visible = true; this.stands.visible = id === 'downcomer'; for (const s of this.slings) s.visible = hung; this.desk.visible = here; this.desk.position.set(this.standAt, 0, 4.72);
    if (crane) {
      const at = (k: string) => this.list.find((c) => c.id === k)!.value, ask = (k: string) => Math.max(-1, Math.min(1, at(k) + (this.keys[k] ?? 0))); crane.ask = [ask('along'), ask('up'), -ask('away')]; crane.slow = at('slow') > 0.5; crane.steady = this.held || at('tag') > 0.5; const said = crane.marks.size; crane.tick(dt); const busy = Math.max(...crane.ask.map(Math.abs)); this.shop.sound.run('crane', { pitch: crane.slow ? 34 : 62, loud: busy * 0.035, rough: 0.6, hiss: busy * 0.004 }); if (crane.marks.size > said) this.shop.sound.clank(1, 0.3);
      const [x, y, z] = crane.at; this.offset.set(x, y, z); this.load.rotation.set(crane.roll * DEG, 0, crane.tilt * DEG); if (crane.landed) { this.set(crane.id, crane.marks); this.list.forEach((c) => { if (c.kind !== 'switch') c.value = 0; }); return; }
    }
    // A long part on the stands moves by hand, or with the same lever.
    if (id && !crane && here) { const along = this.list.find((c) => c.id === 'along')!, v = Math.max(-1, Math.min(1, along.value + (this.keys.along ?? 0))); if (v) { this.offset.x = Math.max(-SLIDES[id]!, Math.min(0, this.offset.x + v * 0.9 * dt)); this.shop.sound.run('crane', { pitch: 80, loud: 0.02, rough: 0.9 }); if (this.offset.x > -0.01) { along.value = 0; this.set(id, []); } } }
    this.controls.root.visible = !!id; if (here) { this.controls.pose(); this.draw(); }
    // The bridge parks over the end of the bay when nobody needs it.
    const hx = crane ? this.slot.x + crane.hook[0] : 11.5, hz = crane ? crane.hook[2] : -4, base = id ? this.slot.y + this.offset.y : 5, eye = crane ? base + this.tall + 0.75 : 5.6; if (id) { this.load.position.copy(this.slot).add(this.offset); this.ghost.position.copy(this.slot); }
    this.bridge.position.set(THREE.MathUtils.clamp(hx, HALL.x0 + 2, HALL.x1 - 1.4), RAIL, 0); this.trolley.position.z = hz; this.hook.position.set(hx, eye, hz); this.cables.forEach((c, i) => { const top = RAIL + 0.95, low = eye + 0.3; c.position.set(hx + (i % 2 ? 0.09 : -0.09), (top + low) / 2, hz + (i > 1 ? 0.05 : -0.05)); c.scale.y = top - low; });
    if (crane) { const long = part(crane.id).length * 0.32, a = new THREE.Vector3(hx, eye - 0.04, hz); this.slings.forEach((s, i) => { const b = new THREE.Vector3((i ? 1 : -1) * long, this.tall * 0.92, 0).applyEuler(new THREE.Euler(0, 0, crane.tilt * DEG)).add(this.load.position), v = b.clone().sub(a); s.scale.y = v.length(); s.position.copy(a).addScaledVector(v, 0.5); s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); }); }
  }
  private draw(): void {
    const { program, news } = this.shop, c = this.crane, wait = this.waiting, off = c?.at ?? [0, 0, 0];
    this.panel.draw(JSON.stringify([this.id, wait, c && [off.map((v) => v.toFixed(3)), c.roll.toFixed(1), c.tilt.toFixed(1), c.says, c.fastest.toFixed(2)], Math.round(program.state.books.cash)]), (s) => {
      s.text(this.id ? `On the ${SLIDES[this.id] ? 'stands' : 'hook'}: ${part(this.id).name}` : 'The hook is free', 24, 36, 32, INK.text, 850, 'left', true);
      if (c) {
        // What the camera in the ring sees: the pin, and the hole above it.
        s.box(20, 66, 330, 330, '#0e1a24'); const k = Math.min(1, 0.4 / Math.max(0.4, Math.hypot(off[0], off[2]))) , near = Math.hypot(off[0], off[2]) < 0.12 ? 1300 : 350, hx = 185 + off[0] * near * k, hz = 231 + off[2] * near * k; for (const r of [150, 100, 50]) s.path(Array.from({ length: 41 }, (_, i) => [185 + r * Math.cos(i * 0.157), 231 + r * Math.sin(i * 0.157)] as [number, number]), INK.line, 2); s.path([[35, 231], [335, 231]], INK.line, 2); s.path([[185, 81], [185, 381]], INK.line, 2); s.dot(185, 231, 11, INK.text);
        const px = THREE.MathUtils.clamp(hx, 45, 325), pz = THREE.MathUtils.clamp(hz, 91, 371), a = c.roll * DEG * 3; s.path(Array.from({ length: 25 }, (_, i) => [px + 18 * Math.cos(i * 0.262), pz + 18 * Math.sin(i * 0.262)] as [number, number]), INK.on, 5); s.path([[px + 18 * Math.sin(a), pz - 18 * Math.cos(a)], [px + 34 * Math.sin(a), pz - 34 * Math.cos(a)]], INK.on, 5);
        const rows: [string, string][] = [['Along', `${(off[0] * 100).toFixed(1)} cm`], ['Toward you', `${(off[2] * 100).toFixed(1)} cm`], ['Height', `${(off[1] * 100).toFixed(1)} cm`], ['Round, off the mark', `${c.roll.toFixed(1)}°`], ['Out of level', `${c.tilt.toFixed(1)}°`]]; rows.forEach(([n, v], i) => { s.box(366, 66 + i * 66, 514, 60, INK.card); s.text(n, 386, 97 + i * 66, 26, INK.text, 290); s.text(v, 862, 97 + i * 66, 30, INK.text, 200, 'right', true); });
        s.wrap(c.says || 'Over the pin, level, on the mark, then down. Land it below 0.12 m a second.', 24, 424, 24, 850, c.says ? INK.bad : INK.dim);
      } else s.wrap(this.id ? 'It goes in from the engine end. Push it along the stands, or use the along lever, until it is home.' : wait.length ? 'Nothing here is ready to hang. These are finished but still in their own bays.' : 'Finished parts show up here when the rocket is ready for them.', 24, 96, 27, 850, INK.dim);
      const top = c ? 496 : 190; s.text(wait.length ? 'Waiting in their bays' : '', 24, top - 14, 24, INK.dim); wait.slice(0, c ? 3 : 6).forEach((id, i) => { const y = top + 6 + i * 70; s.box(20, y, 860, 62, INK.card); s.text(part(id).name, 40, y + 32, 26, INK.text, 330); s.button(`Drive the ${RIDES[id]!.by}`, 385, y + 6, 220, 50, () => this.onDrive(id)); s.button(`Crew brings it, $${CREW_FEE}k`, 615, y + 6, 255, 50, () => { if (program.fetch(id)) news(`The crew brought the ${part(id).name.toLowerCase()} over.`); }); });
    });
  }
}
