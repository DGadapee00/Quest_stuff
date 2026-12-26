import * as THREE from 'three';
import { SPOTS } from '../sim/plan';
import { inTolerance, limits, part } from '../sim/catalog';
import { Lathe, LOAD, SPEEDS, type Preset } from '../sim/lathe';
import { YOU } from '../sim/program';
import { INK, Panel } from '../vr/panel';
import { COLOR, add, bake, box, canvasTexture, darkMetal, metal, paint, pipe, rod, turned, type Shop } from './kit';
import { INCH, flangeGeometry } from './rocket';
import { Loupe } from './loupe';
import { LatheCoach, type Point } from '../sim/coach-hand';
import { Line, Marker, pointing } from './point';
import { detail } from './surface';
import * as Round from './round';

const AT = new THREE.Vector3(SPOTS.lathe[0], 0, SPOTS.lathe[1]);
const SPINDLE = new THREE.Vector3(0, 1.18, 0);
const STEPS: { feature: string; preset: Preset; how: string }[] = [
  { feature: 'od', preset: 'od', how: 'Skim at 2.020 and measure. Then 2.000, feeding left across the rim' },
  { feature: 'hub', preset: 'hub', how: 'X at .905, then .875. Feed left, and stop short of the step' },
  { feature: 'thickness', preset: 'shoulder', how: 'Skim at Z .515 and measure. Then .500, dialing X in to .876' },
  { feature: 'groove', preset: 'groove', how: 'Feed right to .060, slowly, and measure. Then on to .100' },
];

/** Turning the flange by hand: center the blank, find out where the tool really is, then cut to size on two handwheels. */
export class LatheStation {
  readonly lathe = new Lathe(Math.random);
  private readonly root = new THREE.Group();
  private readonly panel = new Panel(1000, 900, 0.76);
  private readonly work: THREE.Mesh;
  private readonly chuck = new THREE.Group();
  private readonly turnTool = new THREE.Group();
  private readonly grooveTool = new THREE.Group();
  private readonly wheels: { x: THREE.Group; z: THREE.Group; turn: THREE.Group };
  private readonly gauge = new THREE.Group();
  private readonly hand = new THREE.Group();
  private readonly flood: THREE.Mesh;
  private readonly chips: THREE.InstancedMesh;
  private readonly bits: { p: THREE.Vector3; v: THREE.Vector3; life: number }[] = [];
  private step = 0;
  private power = false;
  private drawn = -1;
  private wasBroken = false;
  private sinceDraw = 0; private hinted = -9; private clock = 0;
  /** What rides along the bed with the tool, and what rides on that toward the work. */ private readonly saddle = new THREE.Group(); private readonly slide = new THREE.Group();

  readonly loupe: Loupe; /** What to do next, for as long as you want to be told. */ readonly coach = new LatheCoach(); cue: Point<'x' | 'z' | 'turn'> | null = null; private readonly mark = new Marker(0.105); private readonly line = new Line();
  constructor(private readonly shop: Shop, renderer: THREE.WebGLRenderer) {
    const g = this.root; g.position.copy(AT); shop.scene.add(g);
    const body = new THREE.Group(), coat = paint(0x2f5f78, 0.1, 0.36), pale = paint(0xa9aea6, 0.05, 0.4); g.add(body);
    // Two pedestals, a chip tray, and the bed with its polished ways.
    for (const x of [-0.42, 0.55]) { box(body, 0.44, 0.72, 0.5, x, 0.38, -0.02, coat, 0.04); box(body, 0.46, 0.06, 0.52, x, 0.03, -0.02, paint(COLOR.rubber), 0.02); }
    box(body, 1.56, 0.05, 0.58, 0.07, 0.76, 0, darkMetal(), 0.02); box(body, 1.5, 0.12, 0.3, 0.1, 0.84, -0.02, coat, 0.03);
    for (const z of [-0.13, 0.09]) { rod(body, 0.016, 0.016, 1.46, -0.62, 0.915, z, metal()); box(body, 1.46, 0.03, 0.05, 0.11, 0.9, z, metal(), 0.008); }
    rod(body, 0.011, 0.011, 1.4, -0.6, 0.86, 0.17, metal()); rod(body, 0.008, 0.008, 1.4, -0.6, 0.825, 0.17, metal());
    // Headstock, with its gear levers and stop button.
    box(body, 0.5, 0.42, 0.42, 0.47, 1.14, -0.01, pale, 0.06); box(body, 0.51, 0.1, 0.43, 0.47, 1.0, -0.01, coat, 0.03); box(body, 0.34, 0.16, 0.02, 0.5, 1.23, 0.2, paint(COLOR.dark), 0.02);
    for (const x of [0.41, 0.51]) { add(body, new Round.CylinderGeometry(0.02, 0.022, 0.03, 32).rotateX(Math.PI / 2), metal(), x, 1.23, 0.22); add(body, new THREE.CapsuleGeometry(0.006, 0.05, 6, 16), metal(), x, 1.26, 0.235); add(body, new Round.SphereGeometry(0.012, 20, 14), paint(COLOR.rubber), x, 1.297, 0.235); }
    add(body, new Round.CylinderGeometry(0.022, 0.024, 0.025, 32).rotateX(Math.PI / 2), paint(0xc8322b, 0, 0.3), 0.6, 1.23, 0.222);
    // Tailstock pushed back out of the way, the apron the wheels are on, and a coolant hose.
    box(body, 0.16, 0.2, 0.17, -0.52, 1.02, -0.02, coat, 0.03); rod(body, 0.022, 0.022, 0.12, -0.46, 1.1, -0.02, metal()); box(body, 0.46, 0.17, 0.09, -0.18, 0.93, 0.235, pale, 0.025); this.carriage(g);
    pipe(body, [[0.24, 1.28, -0.12], [0.18, 1.42, -0.12], [0.06, 1.4, -0.1], [0.012, 1.3, -0.07]], 0.007, paint(COLOR.orange)); bake(body);
    this.chuck.position.set(0.05, SPINDLE.y, 0); g.add(this.chuck);
    turned(this.chuck, [[0.0001, 0], [0.06, 0], [0.074, 0.004], [0.075, 0.03], [0.072, 0.034], [0.075, 0.038], [0.075, 0.095], [0.05, 0.1]], metal(), 0.085, 0, 0, 60).rotation.z = -Math.PI / 2; rod(this.chuck, 0.0188, 0.0188, 0.17, -0.07, 0, 0, darkMetal());
    for (let i = 0; i < 3; i++) { const jaw = box(this.chuck, 0.03, 0.03, 0.02, 0.08, 0.045 * Math.cos(i * 2.094), 0.045 * Math.sin(i * 2.094), paint(COLOR.dark)); jaw.rotation.x = -i * 2.094; }
    bake(this.chuck);
    this.work = add(g, new THREE.BufferGeometry(), detail(new THREE.MeshStandardMaterial({ color: 0xdadfe3, metalness: 0.95, roughness: 0.22, side: THREE.DoubleSide }), 'brushed'), 0, SPINDLE.y, 0);
    // The insert's working corner is at each tool's origin.
    const tip = paint(COLOR.gold, 0.4, 0.4);
    box(this.turnTool, 0.05 * INCH, 0.012, 0.012, 0.025 * INCH, 0, 0.006, tip); box(this.turnTool, 0.016, 0.016, 0.12, 0.008, -0.002, 0.07, paint(COLOR.dark)); box(this.turnTool, 0.07, 0.05, 0.07, 0.01, -0.025, 0.14, metal());
    box(this.grooveTool, 0.02, 0.01, 0.25 * INCH, -0.01, 0, 0, tip); box(this.grooveTool, 0.1, 0.016, 0.012, -0.07, 0, 0, paint(COLOR.dark)); box(this.grooveTool, 0.06, 0.07, 0.07, -0.14, -0.02, 0, metal());
    for (const t of [this.turnTool, this.grooveTool]) bake(t);
    g.add(this.turnTool, this.grooveTool);
    this.wheels = { z: this.wheel(-0.32, 'Z'), x: this.wheel(-0.05, 'X'), turn: this.wheel(0.26, 'turn') };
    // A dial indicator riding on the rim, on an arm from the bed.
    const face = new THREE.MeshStandardMaterial({ roughness: 0.4, map: canvasTexture(256, 256, (c) => { c.fillStyle = '#f4f1e8'; c.fillRect(0, 0, 256, 256); c.translate(128, 128); c.strokeStyle = c.fillStyle = '#1b2226'; c.font = '700 26px system-ui'; c.textAlign = 'center'; for (let i = -10; i <= 10; i++) { const a = i * 0.27 - Math.PI / 2; c.lineWidth = i % 5 ? 3 : 7; c.beginPath(); c.moveTo(118 * Math.cos(a), 118 * Math.sin(a)); c.lineTo((i % 5 ? 104 : 96) * Math.cos(a), (i % 5 ? 104 : 96) * Math.sin(a)); c.stroke(); if (!(i % 5)) c.fillText(String(Math.abs(i)), 74 * Math.cos(a), 74 * Math.sin(a) + 9); } c.font = '600 17px system-ui'; c.fillText('.001 in', 0, 50); }) });
    this.gauge.position.set(0.008, SPINDLE.y + 0.125, 0.02); g.add(this.gauge); const still = new THREE.Group(); this.gauge.add(still); add(still, new Round.CylinderGeometry(0.034, 0.034, 0.016, 56).rotateX(Math.PI / 2), metal()); add(still, new Round.CircleGeometry(0.031, 56), face, 0, 0, 0.0085); add(still, new Round.CylinderGeometry(0.004, 0.004, 0.034, 20), metal(), 0, -0.05, 0); add(still, new Round.SphereGeometry(0.003, 16, 12), metal(), 0, -0.069, 0); pipe(still, [[-0.03, 0, -0.004], [-0.13, 0.03, -0.05], [-0.16, -0.14, -0.11], [-0.16, -0.33, -0.11]], 0.006, darkMetal()); bake(still);
    this.gauge.add(this.hand); add(this.hand, new THREE.CapsuleGeometry(0.0009, 0.022, 4, 10), paint(0xc8322b, 0, 0.4), 0, 0.011, 0.0105); add(this.hand, new Round.SphereGeometry(0.003, 16, 12), darkMetal(), 0, 0, 0.0105);
    this.flood = add(g, new Round.CylinderGeometry(0.003, 0.0055, 0.075, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0xdff2ee, transparent: true, opacity: 0.55, roughness: 0.1 }), 0.012, 1.262, -0.03); this.flood.rotation.x = -0.75;
    this.chips = new THREE.InstancedMesh(new THREE.BoxGeometry(0.004, 0.001, 0.0015), paint(0xe8dcc0, 0.5, 0.3), 60); this.chips.frustumCulled = false; g.add(this.chips);
    this.panel.mesh.position.set(-0.05, 1.7, -0.3); this.panel.mesh.rotation.x = -0.08; g.add(this.panel.mesh); shop.hands.touchable.add(this.panel.mesh); this.line.panel.mesh.position.set(0, 0.407, 0.01); this.line.panel.mesh.visible = false; this.panel.mesh.add(this.line.panel.mesh); shop.hands.touchable.add(this.line.panel.mesh);
    this.loupe = new Loupe(shop, renderer, 0.56, [this.panel.mesh]); this.loupe.root.position.set(0.68, 1.62, 0.02); this.loupe.root.rotation.y = -0.42; g.add(this.loupe.root); this.loupe.aim({ on: g, at: [0.012, SPINDLE.y + 0.004, 0.04], from: [-0.08, 0.1, 0.2], what: 'The tool and the work' });
    this.begin(0); this.lathe.running = false;
  }

  /** The slides under the tool. They go where the wheels send them, so a turn of a wheel can be seen as well as read. */
  private carriage(g: THREE.Object3D): void {
    const { saddle, slide } = this, scale = canvasTexture(512, 32, (c) => { c.fillStyle = '#d9dcd8'; c.fillRect(0, 0, 512, 32); c.fillStyle = '#14181b'; for (let i = 0; i <= 80; i++) c.fillRect(i * 6.3 + 2, 0, 1.6, i % 10 ? (i % 5 ? 10 : 16) : 26); }), rule = new THREE.MeshStandardMaterial({ map: scale, roughness: 0.4, metalness: 0.3 });
    g.add(saddle); saddle.add(slide); box(saddle, 0.2, 0.03, 0.36, -0.03, 0.945, 0.05, paint(0x8d9596, 0.6, 0.35), 0.006); for (const x of [-0.075, 0.015]) box(saddle, 0.022, 0.022, 0.34, x, 0.968, 0.06, metal(), 0.004); rod(saddle, 0.007, 0.007, 0.3, -0.03, 0.968, 0.06, metal()).rotation.set(Math.PI / 2, 0, 0); add(saddle, new THREE.PlaneGeometry(0.19, 0.012), rule, -0.03, 0.945, 0.2305);
    box(slide, 0.13, 0.03, 0.13, -0.02, 0.994, 0.14, paint(0xa9aea6, 0.05, 0.4), 0.006); box(slide, 0.075, 0.125, 0.075, 0.01, 1.07, 0.14, darkMetal(), 0.006); for (const x of [-0.014, 0.034]) add(slide, new Round.CylinderGeometry(0.006, 0.006, 0.02, 6), metal(), x, 1.142, 0.14); add(slide, new THREE.PlaneGeometry(0.12, 0.01).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), rule, 0.047, 1.0095, 0.14); bake(slide); slide.userData.live = true; bake(saddle);
  }
  private wheel(x: number, axis: 'X' | 'Z' | 'turn'): THREE.Group {
    const pivot = new THREE.Group(), face = new THREE.Group(); pivot.position.set(x, 0.94, 0.3); this.root.add(pivot); pivot.add(face);
    add(face, new Round.TorusGeometry(0.075, 0.0085, 18, 72), metal()); for (let i = 0; i < 3; i++) { const a = (i * 2 * Math.PI) / 3; add(face, new THREE.CapsuleGeometry(0.0055, 0.06, 6, 16).rotateZ(a - Math.PI / 2), metal(), 0.038 * Math.cos(a), 0.038 * Math.sin(a), 0); } add(face, new Round.CylinderGeometry(0.017, 0.02, 0.03, 36).rotateX(Math.PI / 2), darkMetal());
    add(face, new THREE.CapsuleGeometry(0.011, 0.032, 8, 24).rotateX(Math.PI / 2), paint(COLOR.orange), 0.075, 0, 0.034); bake(face);
    // An unseen disc makes the whole wheel easy to grab with a mouse or a ray.
    const disc = add(pivot, new Round.CylinderGeometry(0.1, 0.1, 0.03, 20).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); disc.renderOrder = -1;
    pivot.userData.target = { kind: 'dial', pivot, turn: (rad: number, dt: number) => {
      face.rotation.z += rad;
      const turns = rad / (2 * Math.PI);
      if (axis === 'turn') { if (!this.lathe.running) { this.lathe.spin -= rad / 2; this.chuck.rotation.x -= rad / 2; } } else if (axis === 'X') this.move(turns * 0.1, 0, dt); // clockwise goes in, like a screw
      else this.move(0, -turns * (this.lathe.tool === 'groove' ? 0.04 : 0.2), dt); // clockwise goes right
    } };
    pivot.userData.nudge = (n: number) => pivot.userData.target.turn((-n * 2 * Math.PI) / 100, 0.1);
    this.shop.hands.touchable.add(pivot);
    return face;
  }

  private move(dx: number, dz: number, dt: number): void {
    if (!this.canCut()) { this.hint(this.shop.program.state.turned ? 'This flange is on the mill now. Nothing is in the lathe.' : 'Nothing of yours is in the lathe. Look at the screen above it.'); return; }
    if (this.lathe.state === 'broken') this.hint('The insert is broken. You can wind the tool away, but press "Fit a new insert" to cut.');
    const cut = this.lathe.move(dx, dz, dt); if (this.lathe.state === 'jammed') { this.shop.hands.buzz(null, 0.7, 40); this.hint('The tool is against the metal and the spindle is stopped. Start the spindle.'); }
    if (cut) {
      this.shop.program.claim('loxFlange');
      const load = this.lathe.load / LOAD.chatter;
      for (const w of [this.wheels.x, this.wheels.z]) this.shop.hands.buzz(w.parent, Math.min(1, 0.1 + load * 0.45), 30);
      this.spray();
    }
  }
  /** Say why nothing happened, but not over and over. */
  private hint(s: string): void { if (this.clock - this.hinted < 4) return; this.hinted = this.clock; this.shop.news(s, true); }
  private canCut(): boolean {
    const p = this.shop.program.get('loxFlange');
    if (this.shop.program.state.turned) return false;
    return p.status === 'todo' || p.status === 'rework' || (p.status === 'making' && p.maker === YOU);
  }
  private tell(): void { const got = this.lathe.tell(), { news, sound } = this.shop; if (!got) return; sound.beep(1200, 0.06); news(got === 'both' ? 'Measured. X and Z now read true.' : `Measured. ${got.toUpperCase()} now reads true.`); }
  private tap(hard: boolean): void { if (this.lathe.tap(hard)) this.shop.sound.beep(hard ? 190 : 330, 0.04); }
  private begin(step: number): void { this.step = step; this.power = false; this.lathe.go(STEPS[step].preset); }
  private fresh(): void { this.shop.program.release('loxFlange'); this.lathe.reset(); this.coach.reset(); this.begin(0); }
  private handIn(): void {
    const { program, news, sound, travel } = this.shop;
    this.lathe.running = false; this.power = false; if (!program.claim('loxFlange')) return;
    program.state.turned = { ...this.lathe.measure(), eccentric: this.lathe.eccentric }; sound.beep(880); news('Off the lathe. Now it needs six bolt holes.'); this.lathe.reset(); this.coach.reset(); this.begin(0); travel('mill');
  }

  private spray(): void {
    if (this.bits.length > 55) return;
    const l = this.lathe;
    this.bits.push({ p: new THREE.Vector3(l.z * INCH, SPINDLE.y, l.x * INCH), v: new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.3 + Math.random() * 0.5, 0.2 + Math.random() * 0.5), life: 0.9 });
  }

  update(dt: number, here: boolean): void {
    this.clock += dt; if (here) this.loupe.update(dt);
    const l = this.lathe, { sound, news } = this.shop;
    if (this.power && l.running) {
      const stop = l.tool === 'groove' ? 0.06 : this.step === 1 ? 0.55 : -0.06, dir = l.tool === 'groove' ? 1 : -1; // it stops by what the readout says
      const left = Math.max(0, (stop - l.dial.z) * dir);
      if (left < 1e-6 || this.step === 2) this.power = false; else this.move(0, dir * Math.min(left, (l.tool === 'groove' ? 0.012 : 0.04) * dt), dt);
    }
    l.settle(dt);
    if (l.broken && !this.wasBroken) { this.power = false; sound.beep(140, 0.4); this.shop.hands.buzz(null, 1, 160); news(l.running ? 'The insert broke. That cut was too heavy.' : 'The insert broke. The spindle was not turning.', true); }
    this.wasBroken = l.broken;
    sound.lathe(here && l.running, l.load / LOAD.chatter);
    if (l.running) this.chuck.rotation.x += dt * l.rpm * 0.04; this.gauge.visible = !l.touched && !l.running && this.canCut(); this.hand.rotation.z = -Math.max(-2.9, Math.min(2.9, l.needle * 270)); this.flood.visible = l.coolant && l.running;
    this.turnTool.visible = l.tool === 'turn'; this.grooveTool.visible = l.tool === 'groove';
    this.saddle.position.x = l.z * INCH; this.slide.position.z = (l.tool === 'turn' ? l.x : 1) * INCH; this.slide.visible = l.tool === 'turn';
    this.turnTool.position.set(l.z * INCH, SPINDLE.y, l.x * INCH); this.grooveTool.position.set(l.z * INCH, SPINDLE.y, l.x * INCH);
    this.sinceDraw += dt;
    if (l.version !== this.drawn && this.sinceDraw > 0.012) {
      this.sinceDraw = 0; this.drawn = l.version;
      const outline: [number, number][] = [];
      // Only slices where the size changes are needed to draw the shape.
      for (let i = 0; i < l.radius.length; i++) if (!i || i === l.radius.length - 1 || l.radius[i] !== l.radius[i - 1] || l.radius[i] !== l.radius[i + 1]) outline.push([l.zAt(i), l.radius[i]]);
      this.work.geometry.dispose(); this.work.geometry = flangeGeometry(outline, l.groove);
    }
    const m = new THREE.Matrix4();
    for (let i = 0; i < 60; i++) {
      const b = this.bits[i];
      if (b) { b.life -= dt; b.v.y -= 5 * dt; b.p.addScaledVector(b.v, dt); m.makeRotationFromEuler(new THREE.Euler(b.life * 20, b.life * 13, 0)).setPosition(b.p); } else m.makeScale(0, 0, 0);
      this.chips.setMatrixAt(i, m);
    }
    this.chips.instanceMatrix.needsUpdate = true;
    for (let i = this.bits.length - 1; i >= 0; i--) if (this.bits[i].life <= 0) this.bits.splice(i, 1);
    this.point(here); if (here || !this.panel.painted) this.draw();
  }

  /** The wheel or the button to use now. */
  private point(here: boolean): void {
    const c = this.cue = here && this.canCut() ? this.coach.cue(this.lathe, this.step, this.power) : null, w = pointing.on && c?.wheel ? this.wheels[c.wheel] : null, { root } = this.mark; this.line.panel.mesh.visible = !!c; if (!w) root.removeFromParent(); else { if (root.parent !== w.parent) w.parent!.add(root); root.position.z = 0.03; this.mark.way(c!.wheel === 'x' ? c!.way! < 0 : c!.way! > 0); this.mark.pulse(); }
    if (c) this.line.draw(c.press ? 'Press' : c.wheel ? c.wheel === 'turn' ? 'Third wheel' : c.wheel.toUpperCase() : 'Wait', c.say, !!(c.press || c.wheel), true);
  }
  /** One line on what the tool is doing and what to turn next. */
  private now(load: number): [string, string] {
    const l = this.lathe, first = this.step === 0 || this.step === 1 ? 'Turn X clockwise, then Z counterclockwise' : this.step === 2 ? 'Turn Z counterclockwise, then X clockwise' : 'Turn Z clockwise, slowly';
    switch (l.state) {
      case 'broken': return ['The insert is broken. Press the orange button to fit a new one.', INK.bad]; case 'jammed': return ['The tool is against still metal. Start the spindle.', INK.bad]; case 'still': return [l.touched ? 'The spindle is stopped.' : 'Center the blank, then start the spindle.', INK.on];
      case 'cutting': return load > 1 ? ['Too heavy. It is leaving marks.', INK.bad] : ['Cutting. Keep it left of the line.', INK.good]; case 'touching': return ['Resting on the metal, at the last cut.', INK.text]; default: return [pointing.on ? 'In the air.' : `In the air. ${first}.`, INK.on];
    }
  }
  private draw(): void {
    const l = this.lathe, free = this.canCut(), now = l.calipers() as Record<string, number>, spec = part('loxFlange'), p = this.shop.program.get('loxFlange');
    const load = l.load / LOAD.chatter, bar = Math.round(Math.min(2.5, load) * 40);
    const at = l.dial, rest = l.rests(), warm = Math.round(l.temp), needle = (l.needle * 1000).toFixed(1);
    this.panel.draw([at.x.toFixed(3), at.z.toFixed(3), rest.x, rest.z, warm, needle, l.rpm, l.coolant, l.touched, l.wear.toFixed(1), l.version, l.running, l.state, this.step, this.power, bar, pointing.on && this.cue?.press, this.cue?.nth, !!this.shop.program.state.turned, p.status, p.maker].join(), (s) => {
      s.text('Oxygen line flange', 30, 42, 36, INK.text, 440, 'left', true);
      if (!free) { s.text(this.shop.program.state.turned ? 'It is on the mill, waiting for its holes.' : p.status === 'making' ? `${p.maker} is making this one.` : 'The flange is made. Follow it on the board.', 30, 100, 28, INK.dim); return; }
      s.button(l.running ? 'Stop spindle' : 'Start spindle', 510, 16, 220, 60, () => { l.running = !l.running; this.power = false; }, l.running);
      s.button(this.power ? 'Stop feed' : 'Power feed', 745, 16, 225, 60, l.running && this.step !== 2 ? () => { this.power = !this.power; } : null, this.power);
      s.box(30, 95, 455, 120, '#0b1218');
      s.text('X', 50, 156, 40, INK.dim); s.text(at.x.toFixed(3), 100, 156, 58, '#7dffb0', 170); s.text('Z', 280, 156, 40, INK.dim); s.text(at.z.toFixed(3), 325, 156, 58, '#7dffb0', 155);
      s.text('Load', 510, 110, 24, INK.dim); s.box(580, 97, 390, 26, INK.card); s.box(580, 97, Math.min(390, bar * 3.9), 26, load > 1 ? INK.bad : INK.good); s.box(736, 92, 3, 36, INK.text);
      const [says, tone] = this.now(load); s.wrap(says, 510, 158, 30, 465, tone);
      SPEEDS.forEach((n, i) => s.button(`${n}`, 30 + i * 96, 232, 90, 54, () => { l.rpm = n; }, l.rpm === n)); s.text('rpm', 420, 260, 22, INK.dim); s.text(`${Math.round(l.speed)} ft/min at the tool`, 475, 260, 25, INK.text, 270);
      s.button('Coolant', 745, 232, 225, 54, () => { l.coolant = !l.coolant; }, l.coolant);
      if (!l.touched && !l.running && !l.broken) { s.text(`Indicator ${needle} thousandths`, 30, 324, 26, INK.text, 330); s.button('Tap lightly', 380, 298, 175, 54, () => this.tap(false)); s.button('Hit it', 565, 298, 130, 54, () => this.tap(true)); s.wrap('Third wheel: find the high spot. Tap it down.', 712, 312, 21, 258, INK.dim); }
      else { s.text(`Part ${warm} °F`, 30, 324, 26, warm > 95 ? INK.on : INK.text, 200); s.button(l.broken ? 'Fit a new insert' : 'New insert', 230, 298, 170, 54, () => l.fit(), l.broken); s.button('Measure and set', 410, 298, 285, 54, rest.x || rest.z ? () => this.tell() : null); s.wrap(rest.x || rest.z ? `The tool rests on the metal. This sets ${rest.x && rest.z ? 'X and Z' : rest.x ? 'X' : 'Z'}.` : 'Leave the tool on a surface it has cut.', 712, 312, 21, 258, INK.dim); }
      STEPS.forEach(({ feature, how }, i) => {
        const f = spec.features.find((x) => x.id === feature)!, y = 370 + i * 82, ok = inTolerance(f, now[feature]);
        s.box(30, y, 940, 74, this.step === i ? '#2a4258' : INK.card); s.dot(58, y + 37, 11, ok ? INK.good : INK.line);
        s.text(f.label, 85, y + 24, 27, INK.text, 260, 'left', true); s.text(how, 85, y + 54, 20, INK.dim, 500);
        s.text(now[feature].toFixed(3), 760, y + 24, 30, ok ? INK.good : INK.text, 110, 'right'); s.text(limits(f), 760, y + 54, 21, INK.dim, 160, 'right');
        s.button('Set up', 800, y + 10, 155, 54, () => this.begin(i), this.step === i);
      });
      const finish = spec.features.find((f) => f.id === 'finish')!;
      s.text(`Surface finish ${now.finish.toFixed(0)} µin (${limits(finish)})`, 30, 726, 25, inTolerance(finish, now.finish) ? INK.dim : INK.bad);
      s.text('Wheels, left to right: Z, X, and turning the work by hand.', 30, 764, 24, INK.dim, 520); s.wrap('Slow metal sticks to the tool and tears. Fast metal eats the tool. Heavy cuts push the tool away. Warm parts shrink later. Back off before you wind home.', 30, 806, 22, 940, INK.dim);
      s.button('New blank', 560, 712, 190, 64, () => this.fresh()); s.button('To the mill', 770, 712, 200, 64, l.touched ? () => this.handIn() : null); if (pointing.on && this.cue?.press) s.ring(this.cue.press, this.cue.nth);
    });
  }
}
