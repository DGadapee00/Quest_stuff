import * as THREE from 'three';
import { SPOTS } from '../sim/plan';
import { DIAMETER, HOLES, Mill, SPEEDS, THICK, THROUGH, TIP, TOP, type Bit } from '../sim/mill';
import { YOU } from '../sim/program';
import { luck } from '../sim/shop/process';
import { INK, Panel } from '../vr/panel';
import { COLOR, add, bake, box, darkMetal, metal, paint, pipe, rod, turned, type Shop } from './kit';
import { INCH, flangeGeometry } from './rocket';
import { Loupe } from './loupe';
import { MillCoach, type Point } from '../sim/coach-hand';
import { Line, Marker, pointing } from './point';
import { detail } from './surface';
import * as Round from './round';

const AT = new THREE.Vector3(SPOTS.mill[0], 0, SPOTS.mill[1]), FACE = 1.09; // height of the flange's drilled face
const BITS: [Bit, string][] = [['finder', 'Edge finder'], ['spot', 'Center drill'], ['drill', 'Drill, 0.281']];

/** The vertical mill: two table wheels, a quill lever and a readout. It does not know where the part is. */
export class MillStation {
  mill!: Mill;
  private readonly root = new THREE.Group();
  private readonly table = new THREE.Group();
  private readonly quill = new THREE.Group();
  private readonly spin = new THREE.Group();
  private readonly bits: Record<Bit, THREE.Group>;
  private readonly part: THREE.Mesh;
  private readonly holes = new THREE.Group();
  private readonly chips: THREE.InstancedMesh;
  private readonly flying: { p: THREE.Vector3; v: THREE.Vector3; life: number }[] = [];
  private readonly panel = new Panel(1000, 760, 0.8);
  readonly wheels: Record<'x' | 'y' | 'z', THREE.Group>;
  private drawn = -1;
  private broke = '';
  private had: unknown = null;

  readonly loupe: Loupe; /** What to do next, for as long as you want to be told. */ readonly coach = new MillCoach(); cue: Point<'x' | 'y' | 'z'> | null = null; private readonly mark = new Marker(0.095); private readonly line = new Line();
  constructor(private readonly shop: Shop, renderer: THREE.WebGLRenderer) {
    const g = this.root, coat = paint(0x2f5f78, 0.1, 0.36), pale = paint(0xa9aea6, 0.05, 0.4); g.position.copy(AT); shop.scene.add(g); const body = new THREE.Group(); g.add(body);
    // Base, column with its dovetail, the knee, and the head on its ram.
    box(body, 0.7, 0.12, 0.8, 0, 0.06, -0.16, coat, 0.03); box(body, 0.34, 1.5, 0.34, 0, 0.85, -0.42, coat, 0.05); box(body, 0.2, 1.2, 0.04, 0, 0.95, -0.235, metal(), 0.008); box(body, 0.3, 0.34, 0.42, 0, 0.76, -0.04, coat, 0.04); rod(body, 0.03, 0.03, 0.55, 0, 0.1, 0, metal()).rotation.z = Math.PI / 2;
    box(body, 0.24, 0.18, 0.62, 0, 1.68, -0.24, pale, 0.05); box(body, 0.22, 0.34, 0.24, 0, 1.6, 0.0, pale, 0.05); turned(body, [[0.0001, 0], [0.085, 0], [0.09, 0.02], [0.09, 0.2], [0.075, 0.24], [0.0001, 0.245]], coat, 0, 1.77, 0); for (let i = 0; i < 5; i++) add(body, new Round.TorusGeometry(0.0905, 0.003, 10, 64).rotateX(Math.PI / 2), darkMetal(), 0, 1.81 + i * 0.028, 0); add(body, new Round.CylinderGeometry(0.05, 0.056, 0.05, 56), darkMetal(), 0, 1.41, 0);
    pipe(body, [[0.12, 1.6, -0.02], [0.17, 1.52, 0.0], [0.13, 1.3, 0.02], [0.05, 1.19, 0.03]], 0.006, paint(COLOR.orange)); box(body, 0.09, 0.12, 0.012, -0.05, 1.64, 0.122, paint(COLOR.dark), 0.004); add(body, new Round.CylinderGeometry(0.014, 0.016, 0.02, 32).rotateX(Math.PI / 2), paint(0xc8322b, 0, 0.3), -0.05, 1.615, 0.134); bake(body);
    // The table, with three T-slots, a vise's worth of clamps, and the flange on parallels.
    const top = new THREE.Group(); this.table.add(top); box(top, 0.74, 0.05, 0.24, 0, -0.1, 0, metal(), 0.006); for (const z of [-0.075, 0, 0.075]) box(top, 0.735, 0.004, 0.014, 0, -0.0745, z, paint(0x23292e, 0.6, 0.6), 0.001); box(top, 0.6, 0.05, 0.2, 0, -0.15, 0, coat, 0.01);
    for (const x of [-0.033, 0.033]) box(top, 0.012, 0.062, 0.09, x, -0.0437, 0, darkMetal(), 0.001); for (const s of [-1, 1]) { box(top, 0.05, 0.012, 0.022, s * 0.066, -0.002, 0, darkMetal(), 0.003); rod(top, 0.004, 0.004, 0.085, 0, 0, 0, metal()).rotation.z = Math.PI / 2; top.children[top.children.length - 1].position.set(s * 0.072, -0.075, 0); add(top, new Round.CylinderGeometry(0.008, 0.008, 0.008, 6), metal(), s * 0.072, 0.009, 0); } bake(top);
    this.part = add(this.table, new THREE.BufferGeometry(), detail(new THREE.MeshStandardMaterial({ color: 0xdadfe3, metalness: 0.95, roughness: 0.22, side: THREE.DoubleSide }), 'brushed')); this.table.add(this.holes); g.add(this.table);
    this.quill.add(this.spin); g.add(this.quill); add(this.quill, new Round.CylinderGeometry(0.036, 0.036, 0.32, 56), metal(), 0, 0.24, 0); add(this.spin, new Round.CylinderGeometry(0.02, 0.024, 0.05, 48), darkMetal(), 0, 0.075, 0); add(this.spin, new Round.CylinderGeometry(0.013, 0.02, 0.02, 48), metal(), 0, 0.045, 0); for (let i = 0; i < 3; i++) box(this.spin, 0.004, 0.02, 0.043, 0, 0.075, 0, metal(), 0.001).rotation.y = (i * Math.PI) / 3;
    // Every bit's working end is at the origin.
    const bit = (make: (b: THREE.Group) => void) => { const b = new THREE.Group(); make(b); bake(b); this.spin.add(b); return b; };
    this.bits = {
      finder: bit((b) => { add(b, new Round.CylinderGeometry(TIP * INCH, TIP * INCH, 0.006, 40), metal(), 0, 0.003, 0); add(b, new Round.CylinderGeometry(0.0055, 0.0055, 0.032, 40), paint(0xaeb5ba, 0.95, 0.2), 0, 0.022, 0); }),
      spot: bit((b) => { add(b, new Round.CylinderGeometry(0.0016, 0.0003, 0.004, 24), metal(), 0, 0.002, 0); add(b, new Round.CylinderGeometry(0.0045, 0.0016, 0.005, 32), metal(), 0, 0.0065, 0); add(b, new Round.CylinderGeometry(0.0045, 0.0045, 0.03, 32), metal(), 0, 0.024, 0); }),
      drill: bit((b) => { const r = (DIAMETER.drill / 2) * INCH, m = paint(COLOR.gold, 0.85, 0.3); add(b, new Round.ConeGeometry(r, 0.0022, 32).rotateX(Math.PI), m, 0, 0.0011, 0); add(b, new Round.CylinderGeometry(r * 0.62, r * 0.62, 0.04, 24), m, 0, 0.022, 0); for (const s of [0, Math.PI]) add(b, new Round.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => new THREE.Vector3(r * 0.6 * Math.cos(i * 0.42 + s), i * 0.00095 + 0.002, r * 0.6 * Math.sin(i * 0.42 + s)))), 120, r * 0.42, 8), m); }),
    };
    this.wheels = { x: this.wheel(-0.24, 0.9, 0.2, 'X', 0.075), y: this.wheel(0.06, 0.9, 0.24, 'Y', 0.075), z: this.lever() };
    this.chips = new THREE.InstancedMesh(new Round.TorusGeometry(0.0018, 0.0005, 6, 10, 4), paint(0xe8dcc0, 0.6, 0.3), 50); this.chips.frustumCulled = false; g.add(this.chips);
    this.panel.mesh.position.set(-0.56, 1.5, 0.02); this.panel.mesh.rotation.y = 0.36; g.add(this.panel.mesh); shop.hands.touchable.add(this.panel.mesh); this.line.panel.mesh.position.set(0, -0.37, 0.01); this.line.panel.mesh.visible = false; this.panel.mesh.add(this.line.panel.mesh); shop.hands.touchable.add(this.line.panel.mesh); this.loupe = new Loupe(shop, renderer, 0.56, [this.panel.mesh]); this.loupe.root.position.set(0.6, 1.4, 0.0); this.loupe.root.rotation.y = -0.42; g.add(this.loupe.root); this.loupe.aim({ on: g, at: [0, FACE + 0.006, 0], from: [0.07, 0.09, 0.2], what: 'The bit over the flange' }); this.fresh();
  }
  private grip(pivot: THREE.Group, face: THREE.Group, r: number, turn: (turns: number, dt: number) => void): void {
    add(pivot, new Round.CylinderGeometry(r, r, 0.03, 24).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    pivot.userData.target = { kind: 'dial', pivot, turn: (rad: number, dt: number) => { face.rotation.z += rad; turn(-rad / (2 * Math.PI), dt); } }; pivot.userData.nudge = (n: number) => pivot.userData.target.turn((-n * 2 * Math.PI) / 200, 0.1); this.shop.hands.touchable.add(pivot); this.root.add(pivot);
  }
  private wheel(x: number, y: number, z: number, axis: 'X' | 'Y', r: number): THREE.Group {
    const pivot = new THREE.Group(), face = new THREE.Group(); pivot.position.set(x, y, z); pivot.add(face); add(face, new Round.TorusGeometry(r, 0.0085, 18, 72), metal()); for (let i = 0; i < 3; i++) { const a = i * 2.094; add(face, new THREE.CapsuleGeometry(0.0055, r - 0.015, 6, 16).rotateZ(a - Math.PI / 2), metal(), (r / 2) * Math.cos(a), (r / 2) * Math.sin(a), 0); }
    add(face, new Round.CylinderGeometry(0.017, 0.02, 0.03, 36).rotateX(Math.PI / 2), darkMetal()); add(face, new THREE.CapsuleGeometry(0.011, 0.032, 8, 24).rotateX(Math.PI / 2), paint(COLOR.orange), r, 0, 0.034); bake(face); rod(this.root, 0.011, 0.011, 0.2, 0, 0, 0, metal()).rotation.y = Math.PI / 2; this.root.children[this.root.children.length - 1].position.set(x, y, z);
    this.grip(pivot, face, r + 0.025, (turns) => { this.claim(); this.mill.move(axis === 'X' ? turns * 0.2 : 0, axis === 'Y' ? turns * 0.2 : 0); }); return face;
  }
  private lever(): THREE.Group {
    const pivot = new THREE.Group(), face = new THREE.Group(); pivot.position.set(0.2, 1.52, 0.1); pivot.add(face); add(face, new Round.CylinderGeometry(0.028, 0.032, 0.04, 40).rotateX(Math.PI / 2), darkMetal()); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 1.2; add(face, new THREE.CapsuleGeometry(0.0055, 0.12, 6, 16).rotateZ(a - Math.PI / 2), metal(), 0.075 * Math.cos(a), 0.075 * Math.sin(a), 0.01); add(face, new Round.SphereGeometry(0.015, 28, 20), paint(COLOR.rubber, 0, 0.3), 0.145 * Math.cos(a), 0.145 * Math.sin(a), 0.01); } bake(face);
    this.grip(pivot, face, 0.165, (turns, dt) => { this.claim(); if (this.mill.plunge(turns * 1.2, dt)) { this.spray(); this.shop.hands.buzz(pivot, Math.min(1, 0.15 + this.mill.feed / 40), 25); } }); return face;
  }
  private get mine(): boolean { return !!this.shop.program.state.turned; }
  private claim(): void { if (this.mine) this.shop.program.claim('loxFlange'); }
  /** A new part in the clamps, and nobody knows quite where. */
  fresh(): void { const serial = Math.floor(Math.random() * 1e9); this.mill = new Mill((n) => luck(serial, n)); this.drawn = -1; this.broke = ''; this.coach.reset(); }
  private scrap(): void { this.shop.program.state.turned = null; this.shop.program.release('loxFlange'); this.fresh(); this.shop.news('In the bin. Turn another flange.', true); this.shop.travel('lathe'); }
  private handIn(): void {
    const { program, news, sound } = this.shop, { state } = program; if (!state.turned) return;
    program.claim('loxFlange'); if (!program.submit('loxFlange', { ...state.turned, holes: Math.min(9.999, this.mill.worst() + (state.turned.eccentric ?? 0)) })) return;
    state.turned = null; this.fresh(); sound.beep(880); news('Flange handed in. Inspect it on the board.');
  }
  private spray(): void { if (this.flying.length < 46) this.flying.push({ p: new THREE.Vector3(0, FACE + 0.004, 0), v: new THREE.Vector3((Math.random() - 0.5) * 0.7, 0.2 + Math.random() * 0.4, (Math.random() - 0.3) * 0.7), life: 0.8 }); }

  update(dt: number, here: boolean): void {
    if (here) this.loupe.update(dt);
    const m = this.mill, { state } = this.shop.program, r = m.read;
    if (this.had !== state.turned) { this.had = state.turned; if (state.turned) this.fresh(); }
    if (m.broken && m.broken !== this.broke) { this.shop.news(m.broken, true); this.shop.sound.beep(140, 0.4); this.shop.hands.buzz(null, 1, 160); } this.broke = m.broken; m.settle(dt);
    this.point(here); if (!here && this.panel.painted) return;
    this.table.position.set(-m.x * INCH, FACE, m.y * INCH); const down = FACE + (TOP - m.z) * INCH; this.quill.position.y = down; for (const [b] of BITS) this.bits[b].visible = m.bit === b && !m.broken;
    if (m.running) this.spin.rotation.y -= dt * 30; const loose = m.finder; this.bits.finder.position.x = loose === 'wobbling' ? 0.0012 : loose === 'kicked over' ? 0.0022 : 0;
    this.shop.sound.lathe(here && m.running, Math.min(1.5, m.feed / 14));
    if (m.version !== this.drawn) {
      this.drawn = m.version; const t = state.turned ?? { od: 4, hub: 1.75, thickness: 0.5, groove: 0.1 };
      this.part.geometry.dispose(); this.part.geometry = flangeGeometry([[t.thickness, t.od / 2], [t.thickness, t.hub / 2], [1, t.hub / 2]], t.groove).rotateZ(Math.PI / 2).translate(0, -t.thickness * INCH, 0); this.part.position.set(m.middle.x * INCH, 0, -m.middle.y * INCH);
      this.holes.clear(); for (const h of m.holes) { const hole = h.deep > 0.02 ? (DIAMETER.drill / 2) * INCH : 0.0022; add(this.holes, new Round.CircleGeometry(hole, 40).rotateX(-Math.PI / 2), paint(0x0b0d0f, 0, 0.95), h.x * INCH, 0.0004, -h.y * INCH); add(this.holes, new Round.RingGeometry(hole, hole * 1.14, 40).rotateX(-Math.PI / 2), metal(), h.x * INCH, 0.0005, -h.y * INCH); }
    }
    this.part.visible = this.holes.visible = this.mine;
    const at = new THREE.Matrix4(); for (let i = 0; i < 50; i++) { const c = this.flying[i]; if (c) { c.life -= dt; c.v.y -= 5 * dt; c.p.addScaledVector(c.v, dt); at.makeRotationFromEuler(new THREE.Euler(c.life * 20, c.life * 13, 0)).setPosition(c.p); } else at.makeScale(0, 0, 0); this.chips.setMatrixAt(i, at); } this.chips.instanceMatrix.needsUpdate = true; for (let i = this.flying.length - 1; i >= 0; i--) if (this.flying[i].life <= 0) this.flying.splice(i, 1);
    this.draw(r);
  }
  /** The wheel, the lever or the button to use now. */
  private point(here: boolean): void {
    const c = this.cue = here && this.mine ? this.coach.cue(this.mill) : null, w = pointing.on && c?.wheel ? this.wheels[c.wheel] : null, { root } = this.mark; this.line.panel.mesh.visible = !!c; if (!w) root.removeFromParent(); else { if (root.parent !== w.parent) w.parent!.add(root); root.position.z = 0.03; this.mark.way(c!.way! > 0); this.mark.pulse(); }
    if (c) this.line.draw(c.press ? 'Press' : c.wheel ? c.wheel === 'z' ? 'Quill' : c.wheel.toUpperCase() : 'Wait', c.say, !!(c.press || c.wheel), true);
  }
  private draw(r: { x: number; y: number }): void {
    const m = this.mill, p = this.shop.program.get('loxFlange'), depth = m.z - TOP;
    this.panel.draw([r.x.toFixed(3), r.y.toFixed(3), m.z.toFixed(3), m.bit, m.rpm, m.running, m.version, m.broken, m.finder, m.feed.toFixed(0), m.chips.toFixed(1), this.mine, pointing.on && this.cue?.press, this.cue?.nth, p.status].join(), (s) => {
      s.text('Bolt holes', 30, 42, 36, INK.text, 300, 'left', true);
      if (!this.mine) { s.wrap(p.status === 'making' && p.maker !== YOU ? `${p.maker} is making this flange.` : p.status === 'todo' || p.status === 'rework' || p.status === 'making' ? 'Nothing in the clamps. Turn a flange on the lathe first.' : 'The flange is made. Follow it on the board.', 30, 110, 30, 900, INK.dim); s.button('To the lathe', 30, 190, 260, 70, () => this.shop.travel('lathe')); return; }
      s.button(m.running ? 'Stop spindle' : 'Start spindle', 400, 14, 250, 60, () => { m.running = !m.running; }, m.running); SPEEDS.forEach((n, i) => s.button(String(n), 664 + i * 104, 14, 98, 60, () => { m.rpm = n; }, m.rpm === n));
      for (const [i, axis] of (['x', 'y'] as const).entries()) { const y = 92 + i * 92; s.box(30, y, 440, 82, '#0b1218'); s.text(axis.toUpperCase(), 52, y + 42, 42, INK.dim); s.text(r[axis].toFixed(3), 440, y + 42, 60, '#7dffb0', 330, 'right'); s.button('Zero', 484, y + 6, 150, 70, () => m.setZero(axis)); s.button('Half', 644, y + 6, 150, 70, () => m.half(axis)); }
      s.box(30, 276, 440, 82, '#0b1218'); s.text('Depth', 52, 317, 30, INK.dim); s.text(depth > 0 ? depth.toFixed(3) : 'clear', 440, 317, 48, '#7dffb0', 260, 'right'); s.text(m.bit === 'finder' ? `Finder: ${m.finder}` : `Feed ${m.feed.toFixed(0)} in/min`, 490, 300, 27, INK.text, 480); if (m.bit !== 'finder') { s.text('Chips in the flutes', 490, 338, 23, INK.dim); s.box(720, 326, 250, 22, INK.card); s.box(720, 326, 250 * Math.min(1, m.chips), 22, m.chips > 0.75 ? INK.bad : INK.good); }
      BITS.forEach(([b, label], i) => s.button(label, 30 + i * 316, 376, 308, 60, m.z < 0.02 ? () => m.fit(b) : null, m.bit === b && !m.broken));
      s.box(30, 452, 940, 170, '#f3efe4'); s.text('OL-210 rev B, sheet 2', 50, 480, 27, '#1d2a33', 500, 'left', true); s.wrap(`${HOLES} holes, ${DIAMETER.drill.toFixed(3)} in, right through. Evenly spaced on a 3.000 in circle about the middle of the flange, each within 0.010 in. The first can point anywhere.`, 50, 518, 26, 890, '#1d2a33');
      const done = m.holes.filter((h) => h.deep > THICK + 0.05).length; s.wrap(m.broken || (m.z < 0.02 ? `${done} of ${HOLES} holes go through. Finder tip: 0.200 in across. Flange: 4.000.` : `Quill ${(THROUGH - m.z).toFixed(2)} in from the end of its travel.`), 32, 652, 24, 920, m.broken ? INK.bad : INK.dim);
      s.button('Scrap it', 30, 684, 220, 62, () => this.scrap()); s.button('Hand it in', 720, 684, 250, 62, m.unfinished ? null : () => this.handIn(), !m.unfinished); if (pointing.on && this.cue?.press) s.ring(this.cue.press, this.cue.nth);
    });
  }
}
