import * as THREE from 'three';
import { Afar } from './afar';
import { SPOTS, type Spot } from '../sim/plan';
import { part } from '../sim/catalog';
import { LESSONS, practise, review, type Review } from '../sim/practice';
import { startRig, type Control, type Extra, type Rig, type RigKind } from '../sim/rigs';
import type { Hand, Notes, RecipeId, Settings } from '../sim/shop/process';
import { INK, Panel } from '../vr/panel';
import { dress } from './dress';
import { MORE, hum, type More } from './rig-models';
import { EXTRA, murmur } from './rig-shop-models';
import { bolts, stick, stop } from './sticker';
import { COLOR, add, bake, box, canvasTexture, darkMetal, metal, paint, pipe, turned, type Shop } from './kit';

const AT: Record<RigKind, Spot> = { press: 'press', furnace: 'furnace', autoclave: 'autoclave', hydro: 'hydro', pit: 'pit', roll: 'roll', printer: 'printer', slots: 'slots', booth: 'booth', crimper: 'crimper', shaker: 'shaker', grinder: 'grinder', balancer: 'balancer', stirrer: 'stirrer', xray: 'xray', plater: 'plater', winder: 'tow', eroder: 'eroder', sniffer: 'sniffer', saw: 'saw', jet: 'jet', brake: 'brake', bender: 'bender', spinner: 'spinner', puller: 'puller', flow: 'flow', scanner: 'scanner' };
export const KINDS = Object.keys(AT) as RigKind[];
const DESK: Partial<Record<RigKind, number>> = { autoclave: 1.9, furnace: 1.15, stirrer: 1.35, xray: 1.05, plater: 1.05, jet: 1.05, scanner: 1.05, spinner: 1.0 }; // how far in front of the machine its desk stands, if not the usual
export interface Machine { root: THREE.Group; /** Make the machine look like what it is doing. `rig` is null when nobody is using it. */ show: (rig: Rig | null, dt: number) => void }
const PALE = () => paint(0xa9aea6, 0.05, 0.38), BLUE = () => paint(0x2f5f78, 0.1, 0.36), YELLOW = () => paint(0xd8960f, 0.05, 0.45), BLACK = () => paint(COLOR.rubber, 0, 0.7);
const glass = () => new THREE.MeshStandardMaterial({ color: 0xbfe0ea, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.3, depthWrite: false });
const cyl = (p: THREE.Object3D, r: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, sides = 48) => add(p, new THREE.CylinderGeometry(r, r, h, sides), m, x, y, z);
const live = <T extends THREE.Object3D>(o: T): T => { o.userData.live = true; return o; };
/** Metal at this many °F: dark, then red, then yellow. */
function heatGlow(m: THREE.MeshStandardMaterial, f: number): void { const k = THREE.MathUtils.clamp((f - 900) / 1100, 0, 1); m.emissive.setRGB(k * 1.6, k * k * 0.8, k ** 4 * 0.5); }

/** One kind of control desk for every machine in the building. */
export class Controls {
  readonly root = new THREE.Group();
  widgets: { c: Control; object: THREE.Object3D; pose: () => void }[] = [];
  constructor(private readonly shop: Shop) {}
  clear(): void { for (const w of this.widgets) this.shop.hands.touchable.delete(w.object); this.root.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const m = o.material as THREE.MeshBasicMaterial; if (o.userData.tag) { m.map?.dispose(); m.dispose(); } } }); this.root.clear(); this.widgets = []; }

  /** Wheels, levers and switches for this list, on a slope facing the player. `use` is told what the hands ask for. */
  set(list: Control[], use: (c: Control, v: number) => void): void {
    this.clear(); const across = list.length > 5 ? Math.ceil(list.length / 2) : list.length, slope = new THREE.Group(); slope.rotation.x = 0.42; this.root.add(slope);
    list.forEach((c, i) => {
      const row = Math.floor(i / across), count = row ? list.length - across : across, two = list.length > across, g = new THREE.Group(); g.position.set(((i % across) - (count - 1) / 2) * 0.2, 0, two ? (row ? 0.1 : -0.105) : 0); slope.add(g); let object: THREE.Object3D, pose: () => void;
      if (c.kind === 'wheel') {
        // Lies on the slope, facing up at the player: the pivot's z axis is the desk's normal.
        const pivot = new THREE.Group(); pivot.rotation.x = -Math.PI / 2; pivot.position.y = 0.045; g.add(pivot); const rim = new THREE.Group(); pivot.add(rim); add(rim, new THREE.TorusGeometry(0.052, 0.007, 12, 48), darkMetal()); add(rim, new THREE.CylinderGeometry(0.016, 0.02, 0.03, 24).rotateX(Math.PI / 2), metal(), 0, 0, -0.012); for (let k = 0; k < 3; k++) { const s = add(rim, new THREE.BoxGeometry(0.009, 0.05, 0.007), metal(), Math.sin(k * 2.094) * 0.027, Math.cos(k * 2.094) * 0.027, 0); s.rotation.z = -k * 2.094; } add(rim, new THREE.CylinderGeometry(0.008, 0.01, 0.032, 20).rotateX(Math.PI / 2), paint(COLOR.orange, 0, 0.4), 0, 0.052, 0.018); add(rim, new THREE.CircleGeometry(0.066, 32), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); bake(rim);
        object = rim; pose = () => { rim.rotation.z = (-(c.value) / c.turn!) * Math.PI * 2; };
        rim.userData.target = { kind: 'dial', pivot, turn: (rad: number) => { use(c, c.value - (rad / (2 * Math.PI)) * c.turn!); this.shop.hands.buzz(rim, 0.07, 12); } };
      } else if (c.kind === 'switch') {
        const b = new THREE.Group(); g.add(b); add(b, new THREE.CylinderGeometry(0.024, 0.026, 0.02, 32), darkMetal(), 0, 0.03, 0); const cap = live(add(b, new THREE.CylinderGeometry(0.018, 0.018, 0.024, 32), new THREE.MeshStandardMaterial({ color: 0x4a525a, roughness: 0.35 }), 0, 0.044, 0)); add(b, new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), 0, 0.03, 0);
        object = b; pose = () => { const on = c.value > 0.5; cap.position.y = on ? 0.037 : 0.046; const m = cap.material as THREE.MeshStandardMaterial; m.color.setHex(on ? 0x5fe39a : 0x59626a); m.emissive.setHex(on ? 0x1f7a48 : 0); }; b.userData.target = { kind: 'button', press: () => { use(c, c.value > 0.5 ? 0 : 1); this.shop.sound.clank(0.05, 0.07); } };
      } else {
        // A lever in a slot. Forward is more.
        add(g, new THREE.BoxGeometry(0.035, 0.012, 0.13), darkMetal(), 0, 0.03, 0); const arm = new THREE.Group(); arm.position.y = 0.02; g.add(arm); add(arm, new THREE.CylinderGeometry(0.006, 0.007, 0.11, 16), metal(), 0, 0.055, 0); add(arm, new THREE.SphereGeometry(0.017, 24, 16), paint(c.kind === 'spring' ? 0xc0392b : COLOR.dark, 0, 0.35), 0, 0.115, 0); add(arm, new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), 0, 0.1, 0); bake(arm);
        object = arm; pose = () => { const v = c.value; arm.rotation.x = 0.55 - (1.1 * (v - c.min)) / (c.max - c.min); }; let from = 0; const home = Math.max(0, c.min);
        arm.userData.target = { kind: 'slide', grab: () => { from = c.value; }, move: (d: THREE.Vector3) => { use(c, from + (((d.y - d.z) * 1) / 0.13) * (c.max - c.min)); }, drop: () => { if (c.kind === 'spring') { use(c, home); c.value = home; } } };
      }
      if (c.kind !== 'switch') { const base = new THREE.Group(); g.add(base); bolts(base, [[-0.075, 0.026, -0.075], [0.075, 0.026, -0.075]], 0.004, 'y'); if (c.kind === 'wheel') { add(base, new THREE.CylinderGeometry(0.062, 0.064, 0.006, 48), metal(), 0, 0.028, 0); for (let k = 0; k < 24; k++) { const a = k * 0.2618, t = add(base, new THREE.BoxGeometry(k % 6 ? 0.0015 : 0.003, 0.001, k % 6 ? 0.005 : 0.009), darkMetal(), Math.sin(a) * 0.072, 0.0262, Math.cos(a) * 0.072); t.rotation.y = a; t.castShadow = false; } } else for (let k = 0; k <= 10; k++) add(base, new THREE.BoxGeometry(k % 5 ? 0.006 : 0.012, 0.001, 0.0015), metal(), 0.028, 0.0262, -0.055 + k * 0.011); bake(base); }
      const name = canvasTexture(256, 60, (q) => { q.fillStyle = '#f4f7f9'; q.font = '650 36px system-ui, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(c.label, 128, 30, 250); }), tag = add(g, new THREE.PlaneGeometry(0.17, 0.04).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: name, transparent: true, toneMapped: false }), 0, 0.028, 0.076); tag.userData.tag = true;
      this.shop.hands.touchable.add(object); this.widgets.push({ c, object, pose });
    });
  }
  pose(): void { for (const w of this.widgets) w.pose(); }
}

/** The big machines, each in its own bay, and one kind of desk to run them from. */
/** The desk every machine is run from. It is always there. Its screens wake up when you do. */
function console_(root: THREE.Object3D, z: number): void {
  const d = new THREE.Group(); d.position.z = z; root.add(d); box(d, 1.16, 0.9, 0.34, 0, 0.45, -0.03, PALE(), 0.03); const top = box(d, 1.16, 0.05, 0.44, 0, 0.95, 0, paint(0x39434c, 0.3, 0.45), 0.012); top.rotation.x = 0.42; box(d, 1.18, 0.1, 0.36, 0, 0.05, -0.03, BLACK(), 0.01); add(d, new THREE.CylinderGeometry(0.022, 0.022, 0.03, 24), paint(0xc0392b, 0, 0.35), 0.53, 0.995, -0.13); stop(d, 0.45, 0.72, 0.14); stick(d, 'keys', 0.2, -0.4, 0.68, 0.141); stick(d, 'louver', 0.26, 0.12, 0.6, 0.141); stick(d, 'plateB', 0.14, -0.12, 0.76, 0.141); stick(d, 'check', 0.15, -0.14, 0.52, 0.142);
  for (const s of [-1, 1]) pipe(d, [[s * 0.5, 0.86, -0.1], [s * 0.72, 1.0, -0.26], [s * 0.78, 1.18, -0.31]], 0.016, darkMetal());
}
export class RigStation {
  private readonly machines = {} as Record<RigKind, Machine>;
  /** The rest of the hall's heavy things are kept here too. */
  readonly afar = new Afar();
  private readonly desk = new THREE.Group();
  readonly controls: Controls;
  private readonly gauges = new Panel(760, 700, 0.62);
  private readonly card = new Panel(700, 700, 0.56);
  rig: Rig | null = null;
  kind: RigKind = 'press';
  private touched = false;
  private job: { id: RecipeId | null; name: string; done: (hand: Hand | null) => void } | null = null;
  private sure = false;
  /** Set when a practice piece has been taken out and talked over. */ private verdict: Review | null = null; private go = 1; private hole = false;

  constructor(private readonly shop: Shop) {
    const make: Record<RigKind, () => Machine> = { press: press_, furnace, autoclave, hydro, pit, roll, printer, slots, booth, crimper, shaker, ...MORE, ...EXTRA };
    for (const k of Object.keys(make) as RigKind[]) { const m = this.machines[k] = make[k](), [x, z] = SPOTS[AT[k]]; if (!(k in MORE) && !(k in EXTRA)) dress(k as Exclude<RigKind, More | Extra>, m.root); console_(m.root, DESK[k] ?? 0.92); bake(m.root); m.root.position.set(x, 0, z); shop.scene.add(m.root); m.show(null, 0); this.afar.add(m.root); }
    const d = this.desk; this.controls = new Controls(shop); this.controls.root.position.y = 0.978; d.add(this.controls.root); shop.scene.add(d);
    this.gauges.mesh.position.set(-0.78, 1.5, -0.28); this.gauges.mesh.rotation.set(0, 0.6, 0); this.card.mesh.position.set(0.78, 1.5, -0.28); this.card.mesh.rotation.set(0, -0.6, 0);
    for (const p of [this.gauges, this.card]) { d.add(p.mesh); shop.hands.touchable.add(p.mesh); } d.visible = false;
  }
  /** The bodies, for working out what shades what. */
  get still(): THREE.Object3D[] { return Object.values(this.machines).map((m) => m.root); }
  /** Where to stand. */
  /** The operator is on the way over. */ coming = false;
  get spot(): [number, number] { const [x, z] = SPOTS[AT[this.kind]]; return [x, z + this.reach + 0.62]; }
  private get reach(): number { return DESK[this.kind] ?? 0.92; }
  get center(): readonly [number, number] { return SPOTS[AT[this.kind]]; }

  open(kind: RigKind, id: RecipeId, name: string, plan: Settings, serial: number, there: Notes, done: (hand: Hand | null) => void): void { this.start(kind, startRig(kind, plan, serial, there), { id, name, done }); }
  /** Run it on a scrap piece. Nothing you do here reaches the rocket. */
  practice(kind: RigKind = this.kind): void { const rig = practise(kind, this.go++); this.hole = !!rig.hides; this.start(kind, rig, { id: null, name: LESSONS[kind].name, done: () => {} }); }
  /** The next one along, for people who jump from place to place. */
  private next(): void { this.practice(KINDS[(KINDS.indexOf(this.kind) + 1) % KINDS.length]); }
  spotOf(kind: RigKind): [number, number] { const [x, z] = SPOTS[AT[kind]]; return [x, z + (DESK[kind] ?? 0.92) + 0.62]; }
  get practicing(): boolean { return !!this.rig && !this.job?.id; }
  private start(kind: RigKind, rig: Rig, job: NonNullable<RigStation['job']>): void {
    this.shop.hands.releaseAll(); this.verdict = null; this.kind = kind; this.rig = rig; this.job = job; this.touched = this.sure = false; this.controls.set(this.rig.controls, (c, v) => this.use(c, v)); const [x, z] = SPOTS[AT[kind]]; this.desk.position.set(x, 0, z + this.reach); this.desk.visible = true; this.desk.updateMatrixWorld(true); this.shop.travel('rig');
  }
  /** Something of yours is still on a machine. */
  get busy(): boolean { return !!this.rig && !!this.job?.id; }
  /** Forget it, when the whole program starts over. */
  forget(): void { this.verdict = null; this.rig = null; this.job = null; this.controls.clear(); this.desk.visible = false; }
  private close(hand: Hand | null): void { if (this.practicing) { this.judge(hand); return; } const { job } = this; this.coming = false; this.shop.hands.releaseAll(); this.rig = null; this.job = null; this.controls.clear(); this.desk.visible = false; this.shop.travel('process'); job?.done(hand); }
  private use(c: Control, v: number): void { if (!this.rig || this.rig.wreck || this.verdict) return; this.touched = true; this.rig.put(c.id, v); }

  update(dt: number, here: boolean): void {
    const { rig } = this; if (rig && here && !this.verdict) { rig.tick(dt); this.noise(rig); } if (rig && !here && (!this.touched || this.practicing) && !this.coming) this.forget();
    this.afar.update(this.shop.camera.getWorldPosition(new THREE.Vector3()));
    for (const k of Object.keys(this.machines) as RigKind[]) { const m = this.machines[k]; if (m.root.visible) m.show(k === this.kind ? this.rig : null, dt); }
    if (!rig || !here) return; this.controls.pose(); this.draw(rig);
  }
  private noise(r: Rig): void {
    hum(this.kind, r, this.shop.sound); murmur(this.kind, r, this.shop.sound);
    const s = this.shop.sound, on = (id: string) => r.at(id), g = (n: string) => r.gauges().find((q) => q.label === n)!.value;
    if (this.kind === 'pit') s.run('rig', { pitch: 30 + g('Speed') / 60, loud: Math.min(0.05, g('Speed') / 9e5), rough: 0.2 + g('Whirl') * 0.2, hiss: on('air') * 0.06, color: 2600 });
    if (this.kind === 'furnace') s.run('rig', { pitch: 58, loud: on('power') / 2500 + on('pump') * 0.02, rough: 0.3, hiss: on('gas') * 0.02 + on('fan') * 0.06, color: 900 });
    if (this.kind === 'autoclave') s.run('rig', { pitch: 50, loud: 0.012 + on('heat') / 8000, rough: 0.2, hiss: on('press') * 0.05 + on('vent') * 0.12 * Math.min(1, g('Vessel') / 20), color: 2200 });
    if (this.kind === 'hydro') s.run('rig', { pitch: 38 + 20 * on('pump'), loud: on('pump') * 0.05, rough: 0.7, hiss: on('fill') * 0.05 + on('drain') * 0.05 + on('dump') * 0.1 * Math.min(1, g('Pressure') / 20), color: 1300 });
    if (this.kind === 'roll') s.run('rig', { pitch: 32, loud: Math.abs(on('feed')) * 0.05, rough: 0.8 });
    if (this.kind === 'slots') s.run('rig', { pitch: 20 + on('rpm') / 24, loud: Math.min(0.03, on('rpm') / 1e5), rough: 0.4 + g('Chatter'), hiss: on('coolant') * 0.02 + g('Chatter') * 0.07, color: 1500 + 1800 * g('Chatter') });
    if (this.kind === 'printer') s.run('rig', { pitch: 95, loud: 0.01 + on('go') * 0.02 + on('shake') * 0.05, rough: on('shake') ? 1 : 0.3, hiss: on('argon') * 0.02, color: 3000 });
    if (this.kind === 'booth') s.run('rig', { pitch: 44, loud: 0.012 + on('dryer') / 4000, rough: 0.2, hiss: on('gun') * 0.12, color: 3400 });
    if (this.kind === 'press') s.run('rig', { pitch: 48 + 40 * on('ram'), loud: on('ram') * 0.04, rough: 0.6 });
    if (this.kind === 'shaker') s.run('rig', { pitch: on('hz') * 8, loud: 0.02 * on('drive') + Math.min(0.09, g('Sensor') * 0.09), rough: 0.1 });
  }
  private judge(hand: Hand | null): void { const r = this.rig!; this.shop.hands.releaseAll(); if (!hand) { this.leave(); return; } this.verdict = hand.rig?.scrap && !r.wreck ? { good: false, saw: 'You shut it off and pulled it out.', lines: [['It was never finished', 'That is fine. It is scrap. Have another go.']] } : review(r, this.hole); r.told = true; this.shop.sound.beep(this.verdict.good ? 880 : 330); }
  private leave(): void { this.forget(); this.shop.leave!(); }
  /** What the trainer says once the piece is out. */
  private talk(v: Review): void {
    this.gauges.draw(`told${this.go}${v.saw}${v.lines.length}`, (s) => {
      s.text(v.good ? 'That one is good' : 'Here is what happened', 24, 38, 34, v.good ? INK.good : INK.text, 700, 'left', true); let y = s.wrap(v.saw || 'It came out as the card asked.', 24, 84, 25, 712, INK.dim) + 14;
      for (const [head, why] of v.lines.slice(0, 5)) { s.text(head, 24, y + 14, 27, INK.on, 712, 'left', true); y = s.wrap(why, 24, y + 46, 23, 712, INK.text) + 16; } if (v.good) s.wrap(LESSONS[this.kind].why, 24, y + 14, 26, 712, INK.text);
      s.button('Another go', 20, 622, 230, 62, () => this.practice(), true); s.button('Next machine', 265, 622, 230, 62, () => this.next()); s.button('Done', 510, 622, 230, 62, () => this.leave());
    });
  }
  private draw(r: Rig): void {
    if (this.verdict) { this.talk(this.verdict); return; }
    const g = r.gauges(), stuck = r.stuck(), lamp = 'tripped' in r && r.tripped;
    this.gauges.draw(JSON.stringify([g.map((q) => q.value.toFixed(q.digits)), stuck, r.wreck, this.sure, this.touched, lamp]), (s) => {
      s.text(this.job!.name, 24, 34, 32, INK.text, 480, 'left', true); s.text(r.name, 736, 34, 24, INK.dim, 240, 'right');
      g.forEach((q, i) => { const y = 72 + i * 84, lo = q.min ?? 0, k = THREE.MathUtils.clamp((q.value - lo) / (q.max - lo), 0, 1); s.box(20, y, 720, 76, INK.card); s.text(q.label, 40, y + 25, 25, INK.text, 330); s.text(`${q.value.toFixed(q.digits)} ${q.unit}`, 722, y + 25, 32, INK.text, 340, 'right', true); s.box(40, y + 53, 680, 11, '#0b1218'); if (lo < 0) { const mid = 40 + (680 * -lo) / (q.max - lo), at = 40 + 680 * k; s.box(Math.min(mid, at), y + 53, Math.max(3, Math.abs(at - mid)), 11, INK.on); } else s.box(40, y + 53, Math.max(3, 680 * k), 11, INK.on); });
      s.text(r.wreck?.saw ?? (lamp ? 'It has stopped by itself.' : stuck || ''), 24, 594, 25, r.wreck || lamp ? INK.bad : INK.dim, 712);
      if (r.wreck) s.button('Clear it away', 20, 622, 350, 62, () => this.close({ cover: 1, pace: 0, steady: 1, rig: r.finish() }), true); else s.button('Take it out', 20, 622, 350, 62, stuck ? null : () => this.close({ cover: 1, pace: 0, steady: 1, rig: r.finish() }), !stuck);
      if (!r.wreck) s.button(this.practicing ? this.touched ? 'Stop here' : 'Next machine' : !this.touched ? 'Not now' : this.sure ? 'Press again to scrap it' : 'Give up on it', 390, 622, 350, 62, () => { if (!this.touched || this.practicing) { this.practicing && !this.touched ? this.next() : this.close(this.touched ? { cover: 1, pace: 0, steady: 1, rig: { set: {}, marks: [], scrap: 'left' } } : null); return; } if (!this.sure) { this.sure = true; return; } this.close({ cover: 1, pace: 0, steady: 1, rig: { set: {}, marks: [], saw: 'You shut it all off and pulled out what was in there.', scrap: `The ${part(this.job!.id!).name.toLowerCase()} was left half done on the machine.` } }); });
    });
    const plan = Object.entries(r.plan).filter(([, v]) => v !== '');
    this.card.draw(`${this.practicing}${this.kind}${JSON.stringify(plan)}`, (s) => { s.text('How to run it', 24, 34, 32, INK.text, 500, 'left', true); let y = 64; for (const line of r.card) { const rows = wrap(line, 52); const h = 20 + rows.length * 30; s.box(20, y, 660, h, INK.card); rows.forEach((t, i) => s.text(t, 40, y + 25 + i * 30, 24, INK.text, 624)); y += h + 8; } s.text(`${this.practicing ? 'Practice, on scrap' : 'Job card'}: ${plan.map(([k, v]) => `${this.shopWords(k)} ${v}`).join(', ')}`, 24, 676, 23, INK.on, 652); });
  }
  private shopWords(k: string): string { if (k === 'dia' && this.kind !== 'roll') return 'diameter, mm'; if (k === 'min' && this.kind === 'flow') return 'catch, s'; return ({ psi: 'psi', temp: '°F', hold: 'hold, min', dew: 'dew point', air: 'gas', swap: 'fan at °F', deep: 'depth, mm', width: 'cutter, mm', count: 'slots', dia: 'bore, in', mix: 'length, in', mm: 'foam, mm', humid: 'humidity %', fit: 'fit, in', heat: 'oven °F', min: 'hold, min', mg: 'take off, mg·in', rpm: 'rpm', gap: 'pin height, in', views: 'views', density: 'A per ft²', hours: 'hours', nights: 'overnight:', tension: 'pull, lbf', layers: 'layers', how: '', angle: 'bend, degrees', thick: 'thick, mm', drop: 'drop, bar', guide: 'guide', gas: '', metal: '', state: 'holes', fluid: '', ramp: '°F a minute' } as Record<string, string>)[k] ?? k; }
}
function wrap(s: string, n: number): string[] { const out: string[] = []; let line = ''; for (const w of s.split(' ')) { if (line && (line + w).length >= n) { out.push(line); line = w; } else line = line ? `${line} ${w}` : w; } return [...out, line]; }

// ---- the machines ----
function press_(): Machine {
  const root = new THREE.Group(), coat = BLUE(); for (const s of [-1, 1]) box(root, 0.16, 2, 0.3, 0.35 + s * 0.42, 1, 0, coat, 0.02); box(root, 1.0, 0.22, 0.34, 0.35, 2.02, 0, coat, 0.03); box(root, 1.0, 0.12, 0.42, 0.35, 0.98, 0, darkMetal(), 0.01); box(root, 1.1, 0.12, 0.7, 0.35, 0.06, 0, coat, 0.02); cyl(root, 0.11, 0.45, PALE(), 0.35, 2.25, 0);
  // The oven, with a window.
  box(root, 0.6, 1.0, 0.6, -0.65, 0.5, 0, PALE(), 0.03); box(root, 0.64, 0.08, 0.6, -0.65, 1.04, 0, metal(), 0.01); box(root, 0.64, 0.08, 0.6, -0.65, 1.56, 0, metal(), 0.01); for (const s of [-1, 1]) box(root, 0.06, 0.5, 0.6, -0.65 + s * 0.29, 1.3, 0, metal(), 0.01); box(root, 0.6, 0.5, 0.04, -0.65, 1.3, -0.28, darkMetal(), 0.01); const door = live(add(root, new THREE.BoxGeometry(0.52, 0.44, 0.015), glass(), -0.65, 1.3, 0.3)); bake(root);
  const ram = live(new THREE.Group()); root.add(ram); cyl(ram, 0.06, 0.6, metal(), 0, 0.3, 0); cyl(ram, 0.09, 0.05, darkMetal(), 0, 0.0, 0); bake(ram); const shaft = live(new THREE.Group()); shaft.position.set(0.35, 1.04, 0); root.add(shaft); cyl(shaft, 0.026, 0.42, metal(), 0, 0.21, 0); cyl(shaft, 0.05, 0.03, metal(), 0, 0.12, 0); bake(shaft);
  const hot = new THREE.MeshStandardMaterial({ color: 0xc3cad0, metalness: 0.9, roughness: 0.3 }), wheel = live(new THREE.Group()); root.add(wheel); turned(wheel, [[0.028, -0.03], [0.13, -0.028], [0.13, -0.01], [0.06, 0.02], [0.045, 0.05], [0.028, 0.05]], hot); for (let i = 0; i < 12; i++) { const b = add(wheel, new THREE.BoxGeometry(0.085, 0.035, 0.006), hot, Math.cos(i * 0.5236) * 0.085, 0.0, Math.sin(i * 0.5236) * 0.085); b.rotation.y = -i * 0.5236 + 0.4; } bake(wheel);
  return { root, show: (r) => { const g = r?.gauges(), carried = !!r?.on('carry'), depth = (g?.[2].value ?? 0) / 1.5, tilt = ((g?.[1].value ?? 0) * Math.PI) / 180; door.visible = !carried; if (carried) wheel.position.set(0.35, 1.47 - 0.27 * depth, 0); else wheel.position.set(-0.65, 1.16, 0); wheel.rotation.z = carried ? tilt : 0; ram.position.set(0.35, carried && (depth > 0 || r!.at('ram') > 0) ? 1.545 - 0.27 * depth : 1.72, 0); ram.rotation.z = tilt * 4; hot.color.setHex((g?.[0].value ?? 0) > 420 ? 0xc9b27a : 0xc3cad0); } };
}
function furnace(): Machine {
  const root = new THREE.Group(), coat = PALE(); const drum = add(root, new THREE.CylinderGeometry(0.72, 0.72, 1.5, 64, 1, true).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd8dcdd, roughness: 0.4, metalness: 0.2, side: THREE.DoubleSide }), 0, 1.35, -0.75); drum.castShadow = false; for (const z of [-0.1, -0.7, -1.3]) add(root, new THREE.TorusGeometry(0.74, 0.03, 12, 64), darkMetal(), 0, 1.35, z); add(root, new THREE.CircleGeometry(0.72, 48), darkMetal(), 0, 1.35, -1.48); for (const s of [-1, 1]) box(root, 0.2, 0.75, 1.3, s * 0.5, 0.37, -0.75, BLUE(), 0.02);
  box(root, 0.6, 1.7, 0.7, 1.25, 0.85, -0.8, coat, 0.03); cyl(root, 0.26, 0.7, BLUE(), -1.25, 0.35, -0.7); pipe(root, [[-1.25, 0.7, -0.7], [-1.25, 1.3, -0.7], [-0.7, 1.35, -0.7]], 0.09, metal()); pipe(root, [[1.0, 1.6, -0.6], [0.8, 2.1, -0.6], [0.3, 2.1, -0.6]], 0.03, paint(0xb87040, 0.9, 0.3)); const inside = new THREE.MeshStandardMaterial({ color: 0x33302d, roughness: 0.9, side: THREE.BackSide }); live(add(root, new THREE.CylinderGeometry(0.5, 0.5, 1.2, 48, 1, true).rotateX(Math.PI / 2), inside, 0, 1.35, -0.7)); const shield = live(add(root, new THREE.RingGeometry(0.5, 0.72, 48), metal(), 0, 1.35, -0.02)); void shield; bake(root);
  const work = new THREE.MeshStandardMaterial({ color: 0xaab2b8, metalness: 0.85, roughness: 0.35 }), piece = live(new THREE.Group()); root.add(piece); cyl(piece, 0.17, 0.12, work, 0, 1.12, -0.5); for (let i = 0; i < 18; i++) cyl(piece, 0.008, 0.09, work, 0.11 * Math.cos(i * 0.349), 1.22, -0.5 + 0.11 * Math.sin(i * 0.349), 10); bake(piece);
  const hinge = live(new THREE.Group()); hinge.position.set(-0.76, 1.35, 0.04); root.add(hinge); const door = add(hinge, new THREE.CylinderGeometry(0.76, 0.76, 0.1, 64).rotateX(Math.PI / 2), coat, 0.76, 0, 0); door.castShadow = true; add(hinge, new THREE.TorusGeometry(0.16, 0.018, 12, 40), darkMetal(), 0.76, 0, 0.1); const peep = add(hinge, new THREE.CircleGeometry(0.07, 32), new THREE.MeshBasicMaterial({ color: 0x120a06 }), 0.76, 0.34, 0.056); let a = 1; hinge.rotation.y = -1.9;
  return { root, show: (r, dt) => { const g = r?.gauges(), wall = g?.[0].value ?? 70; heatGlow(inside, wall); heatGlow(work, g?.[1].value ?? 70); a += ((r?.on('door') ? 0 : 1) - a) * Math.min(1, dt * 3); hinge.rotation.y = -1.9 * a; const k = THREE.MathUtils.clamp((wall - 900) / 1100, 0, 1); (peep.material as THREE.MeshBasicMaterial).color.setRGB(0.07 + k, 0.04 + 0.6 * k * k, 0.03 + 0.25 * k ** 3); } };
}
function autoclave(): Machine {
  const root = new THREE.Group(), skin = new THREE.MeshStandardMaterial({ color: 0xd4d9db, roughness: 0.42, metalness: 0.25, side: THREE.DoubleSide }), R = 1.05, y = 1.35; const t = add(root, new THREE.CylinderGeometry(R, R, 3.4, 72, 1, true).rotateX(Math.PI / 2), skin, 0, y, -1.75); t.castShadow = false; const end = add(root, new THREE.SphereGeometry(R, 56, 18, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2), skin, 0, y, -3.45); end.scale.z = 0.4; for (const z of [-0.12, -1.2, -2.3, -3.3]) add(root, new THREE.TorusGeometry(R + 0.02, 0.05, 12, 72), darkMetal(), 0, y, z); for (const z of [-0.7, -2.7]) box(root, 1.7, 0.5, 0.3, 0, 0.25, z, YELLOW(), 0.02); for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, b = box(root, 0.12, 0.1, 0.14, Math.cos(a) * (R + 0.09), y + Math.sin(a) * (R + 0.09), -0.07, darkMetal(), 0.012); b.rotation.z = a; } box(root, 1.2, 0.05, 2.8, 0, 0.72, -1.8, metal(), 0.008); pipe(root, [[0.5, 2.3, -1.6], [0.5, 3.2, -1.6], [1.6, 3.4, -1.6]], 0.07, metal());
  bake(root); const panel = live(add(root, new THREE.CylinderGeometry(0.62, 0.62, 2.1, 48, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1e2124, roughness: 0.35, metalness: 0.3, side: THREE.DoubleSide }), 0, 0.78, -1.7)); const bag = live(add(root, new THREE.CylinderGeometry(0.66, 0.66, 2.2, 32, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe6b7a0, transparent: true, opacity: 0.35, roughness: 0.25, side: THREE.DoubleSide }), 0, 0.78, -1.7));
  const hinge = live(new THREE.Group()); hinge.position.set(-R - 0.1, y, 0.02); root.add(hinge); const door = add(hinge, new THREE.SphereGeometry(R + 0.04, 56, 16, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), PALE(), R + 0.1, 0, 0); door.scale.z = 0.26; add(hinge, new THREE.TorusGeometry(0.2, 0.02, 12, 48), darkMetal(), R + 0.1, 0, 0.32); let a = 1; panel.castShadow = bag.castShadow = false;
  return { root, show: (r, dt) => { const g = r?.gauges(), shut = !!r && (g![3].value > 0.2 || r.at('heat') > 0 || r.at('press') > 0 || g![1].value > 90); a += ((shut ? 0 : 1) - a) * Math.min(1, dt * 1.6); hinge.rotation.y = -1.75 * a; bag.scale.setScalar(r?.on('vac') ? 0.972 : 1); } };
}
function hydro(): Machine {
  const root = new THREE.Group(); box(root, 1.5, 0.12, 0.9, 0, 0.1, 0, YELLOW(), 0.02); for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; box(root, 0.07, 0.6, 0.07, 0.32 * Math.cos(a), 0.45, 0.32 * Math.sin(a), YELLOW(), 0.01); } box(root, 0.5, 0.6, 0.5, 0.95, 0.45, -0.3, PALE(), 0.03); cyl(root, 0.11, 0.4, paint(0xb8362f, 0.1, 0.35), 0.95, 0.95, -0.3); pipe(root, [[0.95, 0.6, -0.05], [0.6, 0.35, 0.1], [0, 0.35, 0], [0, 0.7, 0]], 0.03, BLACK()); bake(root);
  const shell = live(new THREE.Group()); root.add(shell); const can = add(shell, new THREE.CylinderGeometry(0.36, 0.36, 1.3, 64, 1, true), new THREE.MeshStandardMaterial({ color: 0xc7d0d5, metalness: 0.6, roughness: 0.3, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide }), 0, 1.45, 0); can.castShadow = true; for (const [y, s] of [[2.1, 1], [0.8, -1]]) { const d = add(shell, new THREE.SphereGeometry(0.36, 48, 14, 0, Math.PI * 2, 0, Math.PI / 2), metal(), 0, y, 0); d.scale.y = 0.4 * s; } for (const y of [0.82, 1.45, 2.08]) add(shell, new THREE.TorusGeometry(0.362, 0.008, 8, 64).rotateX(Math.PI / 2), darkMetal(), 0, y, 0);
  const water = live(add(root, new THREE.CylinderGeometry(0.345, 0.345, 1, 48), new THREE.MeshStandardMaterial({ color: 0x3f8fc0, transparent: true, opacity: 0.6, roughness: 0.08 }), 0, 1.45, 0)); water.castShadow = false; cyl(root, 0.03, 0.2, metal(), 0, 2.32, 0); const spray = live(add(root, new THREE.ConeGeometry(0.06, 0.35, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xbfe3f5, transparent: true, opacity: 0.5, depthWrite: false }), 0, 2.55, 0)); spray.rotation.x = Math.PI;
  const dial = live(new THREE.Group()); dial.position.set(0.5, 2.2, 0.15); root.add(dial); add(dial, new THREE.CylinderGeometry(0.13, 0.13, 0.04, 48).rotateX(Math.PI / 2), darkMetal()); add(dial, new THREE.CircleGeometry(0.12, 48), paint(0xf4f2ec, 0, 0.6), 0, 0, 0.021); for (let i = 0; i <= 10; i++) { const a = (225 - i * 27) * (Math.PI / 180), k = add(dial, new THREE.BoxGeometry(0.018, 0.004, 0.002), BLACK(), Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.023); k.rotation.z = a; } const hand = live(new THREE.Group()); dial.add(hand); add(hand, new THREE.BoxGeometry(0.09, 0.006, 0.003), paint(0xc0392b, 0, 0.4), 0.04, 0, 0.027);
  return { root, show: (r) => { const g = r?.gauges(), w = r ? g![1].value / 100 : 0, gas = r && /Gas/.test(g![1].label); water.visible = w > 0.01 && !gas; water.scale.y = Math.max(0.01, 1.3 * w); water.position.y = 0.8 + 0.65 * w; spray.visible = !!r?.on('vent') && w > 0.995 && r.at('fill') > 0; hand.rotation.z = ((225 - 270 * Math.min(1.05, r ? g![0].value / g![0].max : 0)) * Math.PI) / 180; const bad = !!r?.wreck; shell.scale.set(bad ? 0.5 : 1, bad ? 0.9 : 1, bad ? 1.1 : 1); } };
}
function pit(): Machine {
  const root = new THREE.Group(); const wall = add(root, new THREE.CylinderGeometry(0.85, 0.9, 0.95, 64, 1, true), new THREE.MeshStandardMaterial({ color: 0x4d5b64, roughness: 0.45, metalness: 0.4, side: THREE.DoubleSide }), 0, 0.475, -0.1); wall.castShadow = false; add(root, new THREE.TorusGeometry(0.87, 0.06, 14, 64).rotateX(Math.PI / 2), YELLOW(), 0, 0.95, -0.1); add(root, new THREE.CircleGeometry(0.84, 48).rotateX(-Math.PI / 2), BLACK(), 0, 0.12, -0.1); for (const s of [-1, 1]) box(root, 0.14, 2.6, 0.14, s * 1.02, 1.3, -0.4, BLUE(), 0.02); box(root, 2.2, 0.18, 0.2, 0, 2.6, -0.4, BLUE(), 0.02); pipe(root, [[-0.9, 0.3, -0.3], [-1.3, 0.3, -0.5], [-1.3, 0.8, -0.8]], 0.06, metal()); cyl(root, 0.18, 0.5, PALE(), -1.3, 0.25, -0.9); bake(root);
  const lid = live(new THREE.Group()); root.add(lid); add(lid, new THREE.RingGeometry(0.34, 0.9, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x66747d, metalness: 0.5, roughness: 0.4, side: THREE.DoubleSide }), 0, 0.02, 0); add(lid, new THREE.TorusGeometry(0.34, 0.03, 12, 48).rotateX(Math.PI / 2), metal(), 0, 0.03, 0); add(lid, new THREE.CircleGeometry(0.34, 48).rotateX(-Math.PI / 2), glass(), 0, 0.05, 0); cyl(lid, 0.05, 0.5, metal(), 0, 0.3, 0, 24); cyl(lid, 0.12, 0.2, BLUE(), 0, 0.6, 0);
  const rotor = live(new THREE.Group()); lid.add(rotor); cyl(rotor, 0.012, 0.5, metal(), 0, -0.2, 0, 16); cyl(rotor, 0.14, 0.03, metal(), 0, -0.42, 0); for (let i = 0; i < 30; i++) { const b = add(rotor, new THREE.BoxGeometry(0.03, 0.028, 0.004), darkMetal(), Math.cos(i * 0.2094) * 0.155, -0.42, Math.sin(i * 0.2094) * 0.155); b.rotation.y = -i * 0.2094 + 0.5; } const lamp = add(rotor, new THREE.CircleGeometry(0.018, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf47b2a }), 0.09, -0.403, 0); void lamp; bake(rotor); let up = 1, a = 0;
  return { root, show: (r, dt) => { const g = r?.gauges(), rpm = g?.[0].value ?? 0, on = !!r && (rpm > 5 || r.on('pump')); up += ((on ? 0 : 1) - up) * Math.min(1, dt * 2); lid.position.set(0, 0.98 + 0.62 * up, -0.1); a += Math.min(rpm / 60, 11.7) * 6.283 * dt; const w = (g?.[2].value ?? 0) * 0.004; rotor.rotation.y = a; rotor.position.set(w * Math.cos(a * 0.9), 0, w * Math.sin(a * 0.9)); rotor.visible = !r?.wreck; } };
}
function roll(): Machine {
  const root = new THREE.Group(), coat = BLUE(); for (const s of [-1, 1]) box(root, 0.22, 1.35, 0.7, s * 0.72, 0.68, 0, coat, 0.03); box(root, 1.7, 0.16, 0.8, 0, 0.08, 0, darkMetal(), 0.02); bake(root); const bar = (y: number, z: number) => { const b = live(new THREE.Group()); b.position.set(0, y, z); root.add(b); add(b, new THREE.CylinderGeometry(0.075, 0.075, 1.3, 40).rotateZ(Math.PI / 2), metal()); add(b, new THREE.BoxGeometry(1.3, 0.004, 0.01), darkMetal(), 0, 0.075, 0); return b; }; const low = [bar(1.0, -0.13), bar(1.0, 0.13)], top = bar(1.2, 0);
  const N = 40, long = (4.5 * Math.PI * 0.0254) * 1.9, geo = new THREE.PlaneGeometry(0.95, long, 1, N).rotateX(-Math.PI / 2), sheet = live(add(root, geo, new THREE.MeshStandardMaterial({ color: 0xd2d8dc, metalness: 0.9, roughness: 0.25, side: THREE.DoubleSide }))); sheet.frustumCulled = false; let key = '';
  return { root, show: (r) => {
    const q = r as (Rig & { bend: number[]; at_: number }) | null, at = q?.at_ ?? 0, bend = q?.bend ?? Array<number>(N).fill(0), pinch = r ? r.at('top') / 100 : 0; top.position.y = 1.165 - pinch * 0.035 + 0.03; for (const b of [...low, top]) b.rotation.x = (b === top ? 1 : -1) * at * 0.35; const k = `${at.toFixed(2)}${pinch.toFixed(3)}${q ? 1 : 0}`; if (k === key) return; key = k;
    // Walk out from the rolls both ways, turning by each strip's own bend.
    const ds = long / N, scale = 0.0254 * 1.9, p = geo.attributes.position as THREE.BufferAttribute, put = (i: number, y: number, z: number) => { p.setXYZ(i * 2, -0.475, y, z); p.setXYZ(i * 2 + 1, 0.475, y, z); }; const c = Math.min(N, Math.max(0, Math.round(at)));
    for (const s of [1, -1]) { let [y, z, a] = [1.088 - pinch * 0.012, (c - at) * ds * -1, 0]; put(c, y, z); for (let i = c; s > 0 ? i < N : i > 0; i += s) { const seg = s > 0 ? i : i - 1; a += ((bend[seg] ?? 0) * 2 * ds) / scale; y += Math.sin(a) * ds; z += s * Math.cos(a) * ds; put(i + s, y, z); } } p.needsUpdate = true; geo.computeVertexNormals();
  } };
}
function printer(): Machine {
  const root = new THREE.Group(), coat = PALE(); box(root, 1.7, 0.9, 1, 0, 0.45, -0.1, coat, 0.04); box(root, 1.7, 0.35, 1, 0, 2.02, -0.1, coat, 0.05); for (const s of [-1, 1]) box(root, 0.36, 1.0, 1, s * 0.67, 1.35, -0.1, coat, 0.03); box(root, 1.0, 1.0, 0.05, 0, 1.35, -0.56, darkMetal(), 0.01); box(root, 1.0, 0.03, 0.9, 0, 0.93, -0.1, metal(), 0.004); cyl(root, 0.03, 0.14, darkMetal(), 0.7, 2.27, 0.2, 20); const pane = live(add(root, new THREE.BoxGeometry(0.98, 0.95, 0.02), new THREE.MeshStandardMaterial({ color: 0xd99a4a, transparent: true, opacity: 0.18, roughness: 0.05, depthWrite: false }), 0, 1.36, 0.38)); void pane; bake(root);
  const lamp = live(cyl(root, 0.032, 0.08, new THREE.MeshBasicMaterial({ color: 0x5fe39a }) as unknown as THREE.Material, 0.7, 2.37, 0.2, 20)), bed = live(add(root, new THREE.CylinderGeometry(0.2, 0.2, 0.012, 48), darkMetal(), 0, 0.955, -0.1)), powder = live(add(root, new THREE.BoxGeometry(0.62, 1, 0.5), new THREE.MeshStandardMaterial({ color: 0x8b9096, roughness: 0.95, metalness: 0.2 }), 0, 1, -0.1));
  const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), solid = new THREE.MeshStandardMaterial({ color: 0xb4bac0, metalness: 0.8, roughness: 0.5, clippingPlanes: [clip], side: THREE.DoubleSide }), can = live(turned(root, [[0.13, 0], [0.13, 0.02], [0.095, 0.03], [0.09, 0.2], [0.1, 0.24], [0.07, 0.31], [0.07, 0.36]], solid, 0, 0.96, -0.1)), blade = live(add(root, new THREE.BoxGeometry(0.04, 0.05, 0.6), metal(), 0, 1, -0.1)), dot = live(add(root, new THREE.SphereGeometry(0.008, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff6d8, toneMapped: false }))), glare = live(new THREE.PointLight(0xffc890, 0, 1.2)); root.add(glare); let t = 0;
  return { root, show: (r, dt) => { const g = r?.gauges(), k = (g?.[2].value ?? 0) / 100, loose = r ? (g![4].value - 1.8) / 0.6 : 0, on = !!r?.on('go'), h = 0.36 * k; t += dt; clip.constant = 0.96 + Math.max(0.002, h); can.visible = k > 0.005; bed.visible = !(r?.on('cut') ?? false); powder.visible = !!r && loose > 0.02 && k > 0.004; powder.scale.y = Math.max(0.004, h * (k < 1 ? 1 : loose)); powder.position.y = 0.95 + powder.scale.y / 2; (powder.material as THREE.MeshStandardMaterial).transparent = true; (powder.material as THREE.MeshStandardMaterial).opacity = 0.55; const sweep = (t * 0.9) % 1; blade.position.set(-0.33 + 0.66 * (on ? Math.min(1, sweep * 3) : 0), 0.985 + h, -0.1); dot.visible = on && sweep > 0.36; const a = t * 41; dot.position.set(0.095 * Math.cos(a), 0.963 + h, -0.1 + 0.095 * Math.sin(a * 1.13)); glare.intensity = dot.visible ? 1.6 : 0; glare.position.copy(dot.position).y += 0.05; (lamp.material as THREE.MeshBasicMaterial).color.setHex(r && 'tripped' in r && r.tripped ? 0xff5a48 : on ? 0x5fb8ff : 0x5fe39a); } };
}
function slots(): Machine {
  const root = new THREE.Group(), coat = BLUE(); box(root, 1.5, 0.85, 0.8, 0, 0.425, -0.05, coat, 0.04); box(root, 1.3, 0.06, 0.44, 0, 0.9, 0.05, metal(), 0.008); box(root, 0.42, 1.25, 0.4, 0.15, 1.5, -0.42, PALE(), 0.04); box(root, 0.24, 0.34, 0.3, -0.42, 1.08, 0.05, PALE(), 0.03); box(root, 0.1, 0.22, 0.16, 0.44, 1.03, 0.05, darkMetal(), 0.01); bake(root); const copper = new THREE.MeshStandardMaterial({ color: 0xc27a4b, metalness: 0.9, roughness: 0.3 }), cut = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.006, 0.0022), new THREE.MeshStandardMaterial({ color: 0x3a1d10, roughness: 0.8 }), 120), work = live(new THREE.Group()); work.position.set(0.05, 1.09, 0.05); root.add(work); const body = add(work, new THREE.LatheGeometry([[0.0001, -0.26], [0.09, -0.26], [0.09, -0.18], [0.075, -0.05], [0.056, 0.03], [0.075, 0.13], [0.1, 0.26], [0.0001, 0.26]].map(([a, b]) => new THREE.Vector2(a, b)), 72).rotateZ(-Math.PI / 2), copper); body.castShadow = true; cut.userData.live = true; work.add(cut);
  const head = live(new THREE.Group()); root.add(head); box(head, 0.2, 0.2, 0.3, 0.1, 0.2, -0.32, PALE(), 0.03); const saw = live(new THREE.Group()); head.add(saw); add(saw, new THREE.CylinderGeometry(0.075, 0.075, 0.0025, 64).rotateX(Math.PI / 2), metal()); add(saw, new THREE.CylinderGeometry(0.02, 0.02, 0.3, 24).rotateX(Math.PI / 2).translate(0, 0, -0.14), darkMetal()); for (let i = 0; i < 24; i++) { const a = i * 0.2618, b = add(saw, new THREE.BoxGeometry(0.007, 0.004, 0.003), darkMetal(), Math.cos(a) * 0.076, Math.sin(a) * 0.076, 0); b.rotation.z = a; } bake(saw); const wet = live(pipe(root, [[0.3, 1.5, 0.0], [0.24, 1.36, 0.04], [0.14, 1.27, 0.05]], 0.006, paint(COLOR.orange, 0, 0.4))); void wet; const mist = live(add(root, new THREE.ConeGeometry(0.02, 0.1, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xd9f0f5, transparent: true, opacity: 0.4, depthWrite: false }), 0.11, 1.23, 0.05)); const m = new THREE.Matrix4(); let shown = -1;
  return { root, show: (r, dt) => { const g = r?.gauges(), n = Math.floor(g?.[4].value ?? 0), of = r ? Number(r.plan.count) : 100, down = r ? r.at('depth') : -2; saw.rotation.z -= (r?.at('rpm') ?? 0) * 0.02 * dt * 6.283; head.position.set(0.02 + 0.12 * (((g?.[4].value ?? 0) % 1) - 0.5), 1.225 - down * 0.004 + 0.012, 0.05); work.rotation.x = (n / of) * Math.PI * 2; mist.visible = !!r && r.at('coolant') > 0.3; if (n !== shown) { shown = n; for (let i = 0; i < 120; i++) { const a = Math.PI / 2 - (i / of) * Math.PI * 2; cut.setMatrixAt(i, i < n ? m.makeRotationX(-a + Math.PI / 2).multiply(new THREE.Matrix4().makeTranslation(0, 0.074, 0)) : m.makeScale(0, 0, 0)); } cut.instanceMatrix.needsUpdate = true; } } };
}
function booth(): Machine {
  const root = new THREE.Group(); const skin = new THREE.MeshStandardMaterial({ color: 0xc9d0d4, metalness: 0.7, roughness: 0.35, side: THREE.DoubleSide }), y = 1.55, x0 = -1.3, w = 2.6; const t = add(root, new THREE.CylinderGeometry(0.6, 0.6, w, 72).rotateZ(Math.PI / 2), skin, 0, y, -0.75); t.castShadow = true; for (const s of [-1, 1]) { box(root, 0.14, 1.0, 1.1, s * 1.05, 0.5, -0.75, YELLOW(), 0.02); } box(root, 5, 0.06, 0.1, 0, 2.62, -0.1, metal(), 0.008); for (const s of [-1, 1]) box(root, 0.1, 2.6, 0.1, s * 2.5, 1.3, -0.1, darkMetal(), 0.01); bake(root); const foam = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, w / 20 + 0.004, 48).rotateZ(Math.PI / 2), paint(0xe8c987, 0, 0.92), 20); foam.userData.live = true; foam.frustumCulled = false; root.add(foam);
  const gun = live(new THREE.Group()); root.add(gun); box(gun, 0.14, 0.12, 0.14, 0, 2.55, -0.1, BLUE(), 0.02); cyl(gun, 0.015, 0.9, metal(), 0, 2.1, -0.1, 16); const g2 = box(gun, 0.05, 0.05, 0.16, 0, 1.6, -0.1, darkMetal(), 0.01); void g2; const mist = live(add(gun, new THREE.ConeGeometry(0.08, 0.2, 24, 1, true).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf5e3b8, transparent: true, opacity: 0.55, depthWrite: false }), 0, 1.6, -0.24)); const m = new THREE.Matrix4();
  return { root, show: (r) => { const q = r as (Rig & { coat: number[]; at_: number }) | null, at = q?.at_ ?? -9; gun.position.x = x0 + ((at + 0) / 20) * w; mist.visible = !!r && r.at('gun') > 0; mist.scale.setScalar(0.5 + 0.5 * (r?.at('gun') ?? 0)); for (let i = 0; i < 20; i++) { const c = q?.coat[i] ?? 0, k = c > 0.05 ? 0.6 + c / 1000 : 0; foam.setMatrixAt(i, m.makeScale(k ? 1 : 0, k, k).setPosition(x0 + ((i + 0.5) / 20) * w, y, -0.75)); } foam.instanceMatrix.needsUpdate = true; } };
}
function crimper(): Machine {
  const root = new THREE.Group(); box(root, 1.3, 0.05, 0.7, 0, 1.0, 0, paint(0x6fa3b8, 0, 0.6), 0.01); for (const x of [-0.6, 0.6]) for (const z of [-0.3, 0.3]) box(root, 0.05, 1, 0.05, x, 0.5, z, darkMetal(), 0.006); box(root, 0.16, 0.12, 0.12, 0, 1.08, 0.05, BLUE(), 0.02); add(root, new THREE.CylinderGeometry(0.055, 0.055, 0.06, 40).rotateX(Math.PI / 2), metal(), 0, 1.2, 0.05); add(root, new THREE.CylinderGeometry(0.016, 0.016, 0.066, 24).rotateX(Math.PI / 2), BLACK(), 0, 1.2, 0.05); turned(root, [[0.03, 0], [0.12, 0.01], [0.12, 0.03], [0.03, 0.04], [0.03, 0.12], [0.12, 0.13], [0.12, 0.15], [0.03, 0.16]], paint(0xb8362f, 0, 0.5), 0.42, 1.03, -0.12); bake(root);
  const jaws = Array.from({ length: 4 }, (_, i) => { const j = live(add(root, new THREE.BoxGeometry(0.012, 0.02, 0.01), darkMetal(), 0, 1.2, 0.085)); j.userData.a = (i * Math.PI) / 2; return j; }), handle = live(new THREE.Group()); handle.position.set(0.05, 1.2, 0.05); root.add(handle); const bar = add(handle, new THREE.CylinderGeometry(0.01, 0.012, 0.3, 20), paint(0xb8362f, 0, 0.45), 0.02, 0.16, 0); bar.castShadow = true; add(handle, new THREE.SphereGeometry(0.02, 20, 14), BLACK(), 0.02, 0.31, 0); const wire = live(new THREE.Group()); root.add(wire); add(wire, new THREE.CylinderGeometry(0.005, 0.005, 0.02, 16).rotateX(Math.PI / 2), paint(0xc77b48, 0.9, 0.3), 0, 0, 0); add(wire, new THREE.CylinderGeometry(0.0075, 0.0075, 0.25, 16).rotateX(Math.PI / 2), paint(0xb8362f, 0, 0.5), 0, 0, 0.135); const done = Array.from({ length: 6 }, (_, i) => { const p = live(new THREE.Group()); p.position.set(-0.42 + i * 0.05, 1.035, 0.1); root.add(p); add(p, new THREE.CylinderGeometry(0.006, 0.006, 0.12, 12).rotateX(Math.PI / 2), paint(0xb8362f, 0, 0.5)); add(p, new THREE.CylinderGeometry(0.007, 0.004, 0.035, 12).rotateX(Math.PI / 2), paint(COLOR.gold, 0.9, 0.3), 0, 0, -0.075); return p; });
  return { root, show: (r) => { const g = r?.gauges(), j = (g?.[1].value ?? 0) / 100, w = r ? r.at('wire') : 0; handle.rotation.z = -1.25 * j; for (const q of jaws) { const a = q.userData.a as number, d = 0.02 - 0.008 * j; q.position.set(Math.cos(a) * d, 1.2 + Math.sin(a) * d, 0.085); q.rotation.z = a; } wire.position.set(0, 1.2, 0.17 - 0.07 * w); done.forEach((p, i) => { p.visible = i < (g?.[2].value ?? 0); }); } };
}
function shaker(): Machine {
  const root = new THREE.Group(); for (const s of [-1, 1]) box(root, 0.1, 2.7, 0.1, s * 1.35, 1.35, -0.2, YELLOW(), 0.01); box(root, 2.9, 0.12, 0.12, 0, 2.7, -0.2, YELLOW(), 0.01); box(root, 0.6, 0.55, 0.5, 0, 0.28, -0.2, BLUE(), 0.04); cyl(root, 0.17, 0.12, darkMetal(), 0, 0.62, -0.2); bake(root); const N = 40, geo = new THREE.CylinderGeometry(0.09, 0.09, 2.4, 32, N).rotateZ(Math.PI / 2), base = (geo.attributes.position.array as Float32Array).slice(), tube = live(add(root, geo, paint(0xbdbcb3, 0.05, 0.35), 0, 1.5, -0.2)); tube.frustumCulled = false; const push = live(cyl(root, 0.012, 0.72, metal(), 0, 1.05, -0.2, 16)), cords = [-0.72, 0.72].map((x) => live(cyl(root, 0.008, 1, paint(0xd96f2a, 0, 0.7), x, 2.1, -0.2, 12))); const box_ = live(box(root, 0.05, 0.05, 0.05, 1.1, 1.61, -0.2, paint(COLOR.orange, 0, 0.4), 0.006)); let t = 0;
  // A free tube's first bend: the ends go up as the middle goes down, and two spots stay still.
  const shape = (x: number) => { const s = x / 1.2; return s * s * 1.52 - 0.55; };
  return { root, show: (r, dt) => { const g = r?.gauges(); t += dt * Math.min(5, (r?.at('hz') ?? 0)) * 6.283 * 0.55; const a = Math.min(0.16, (g?.[1].value ?? 0) * 0.13) * Math.sin(t), p = geo.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setY(i, base[i * 3 + 1] + a * shape(base[i * 3])); p.needsUpdate = true; push.position.y = 1.05 + a * shape(0); cords.forEach((c, i) => { const y = 1.59 + a * shape(i ? 0.72 : -0.72); c.scale.y = 2.64 - y; c.position.y = (2.64 + y) / 2; }); box_.position.y = 1.615 + a * shape(1.1); } };
}
