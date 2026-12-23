import * as THREE from 'three';
import { inTolerance, limits, part } from '../sim/catalog';
import { Lathe, LOAD, type Preset } from '../sim/lathe';
import { YOU } from '../sim/program';
import { INK, Panel } from '../vr/panel';
import { COLOR, add, box, metal, paint, rod, type Shop } from './kit';
import { INCH, flangeGeometry } from './rocket';

const AT = new THREE.Vector3(-7, 0, 6);
const SPINDLE = new THREE.Vector3(0, 1.18, 0);
const STEPS: { feature: string; preset: Preset; how: string }[] = [
  { feature: 'od', preset: 'od', how: 'Dial X in to 2.000, then feed left across the rim' },
  { feature: 'hub', preset: 'hub', how: 'Dial X in to .875, then feed left up to the step' },
  { feature: 'thickness', preset: 'shoulder', how: 'Set Z to .500, then dial X in to .900' },
  { feature: 'groove', preset: 'groove', how: 'Feed right, slowly, until Z reads .100' },
];

/** Turning the flange by hand: two handwheels, a digital readout and a list of sizes to hit. */
export class LatheStation {
  readonly lathe = new Lathe();
  private readonly root = new THREE.Group();
  private readonly panel = new Panel(1000, 700, 0.86);
  private readonly work: THREE.Mesh;
  private readonly chuck = new THREE.Group();
  private readonly turnTool = new THREE.Group();
  private readonly grooveTool = new THREE.Group();
  private readonly wheels: { x: THREE.Group; z: THREE.Group };
  private readonly chips: THREE.InstancedMesh;
  private readonly bits: { p: THREE.Vector3; v: THREE.Vector3; life: number }[] = [];
  private step = 0;
  private power = false;
  private drawn = -1;
  private wasBroken = false;
  private sinceDraw = 0;

  constructor(private readonly shop: Shop) {
    const g = this.root; g.position.copy(AT); shop.scene.add(g);
    box(g, 1.5, 0.85, 0.55, 0.1, 0.425, -0.02, paint(0x47606f)); box(g, 1.5, 0.1, 0.4, 0.1, 0.9, 0, metal());
    box(g, 0.45, 0.5, 0.42, 0.45, 1.18, 0, paint(COLOR.blue)); // headstock
    this.chuck.position.set(0.05, SPINDLE.y, 0); g.add(this.chuck);
    rod(this.chuck, 0.075, 0.075, 0.09, 0.09, 0, 0, metal()); rod(this.chuck, 0.018, 0.018, 0.17, -0.07, 0, 0, paint(COLOR.dark, 0.5, 0.4));
    for (let i = 0; i < 3; i++) { const jaw = box(this.chuck, 0.03, 0.03, 0.02, 0.08, 0.045 * Math.cos(i * 2.094), 0.045 * Math.sin(i * 2.094), paint(COLOR.dark)); jaw.rotation.x = -i * 2.094; }
    this.work = add(g, new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0xc9d1d8, metalness: 0.5, roughness: 0.32, side: THREE.DoubleSide }), 0, SPINDLE.y, 0);
    // The insert's working corner is at each tool's origin.
    const tip = paint(COLOR.gold, 0.4, 0.4);
    box(this.turnTool, 0.05 * INCH, 0.012, 0.012, 0.025 * INCH, 0, 0.006, tip); box(this.turnTool, 0.016, 0.016, 0.12, 0.008, -0.002, 0.07, paint(COLOR.dark)); box(this.turnTool, 0.07, 0.05, 0.07, 0.01, -0.025, 0.14, metal());
    box(this.grooveTool, 0.02, 0.01, 0.25 * INCH, -0.01, 0, 0, tip); box(this.grooveTool, 0.1, 0.016, 0.012, -0.07, 0, 0, paint(COLOR.dark)); box(this.grooveTool, 0.06, 0.07, 0.07, -0.14, -0.02, 0, metal());
    g.add(this.turnTool, this.grooveTool);
    this.wheels = { z: this.wheel(-0.32, 'Z'), x: this.wheel(-0.05, 'X') };
    this.chips = new THREE.InstancedMesh(new THREE.BoxGeometry(0.004, 0.001, 0.0015), paint(0xe8dcc0, 0.5, 0.3), 60); this.chips.frustumCulled = false; g.add(this.chips);
    this.panel.mesh.position.set(-0.05, 1.68, -0.34); this.panel.mesh.rotation.x = -0.08; g.add(this.panel.mesh); shop.hands.touchable.add(this.panel.mesh);
    this.begin(0); this.lathe.running = false;
  }

  private wheel(x: number, axis: 'X' | 'Z'): THREE.Group {
    const pivot = new THREE.Group(), face = new THREE.Group(); pivot.position.set(x, 0.94, 0.3); this.root.add(pivot); pivot.add(face);
    add(face, new THREE.TorusGeometry(0.075, 0.009, 10, 32), metal()); box(face, 0.15, 0.012, 0.008, 0, 0, 0, metal()); box(face, 0.012, 0.15, 0.008, 0, 0, 0, metal());
    add(face, new THREE.CylinderGeometry(0.011, 0.011, 0.05, 14).rotateX(Math.PI / 2), paint(COLOR.orange), 0.075, 0, 0.03);
    // An unseen disc makes the whole wheel easy to grab with a mouse or a ray.
    const disc = add(pivot, new THREE.CylinderGeometry(0.1, 0.1, 0.03, 20).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); disc.renderOrder = -1;
    pivot.userData.target = { kind: 'dial', pivot, turn: (rad: number, dt: number) => {
      face.rotation.z += rad;
      const turns = rad / (2 * Math.PI);
      if (axis === 'X') this.move(turns * 0.1, 0, dt); // clockwise goes in, like a screw
      else this.move(0, -turns * (this.lathe.tool === 'groove' ? 0.04 : 0.2), dt); // clockwise goes right
    } };
    this.shop.hands.touchable.add(pivot);
    return face;
  }

  private move(dx: number, dz: number, dt: number): void {
    if (!this.canCut()) return;
    if (this.lathe.move(dx, dz, dt)) {
      this.shop.program.claim('loxFlange');
      const load = this.lathe.load / LOAD.chatter;
      for (const w of [this.wheels.x, this.wheels.z]) this.shop.hands.buzz(w.parent, Math.min(1, 0.1 + load * 0.45), 30);
      this.spray();
    }
  }
  private canCut(): boolean {
    const p = this.shop.program.get('loxFlange');
    return p.status === 'todo' || p.status === 'rework' || (p.status === 'making' && p.maker === YOU);
  }
  private begin(step: number): void { this.step = step; this.power = false; this.lathe.go(STEPS[step].preset); }
  private fresh(): void { this.shop.program.release('loxFlange'); this.lathe.reset(); this.begin(0); }
  private handIn(): void {
    const { program, news, sound } = this.shop;
    this.lathe.running = false; this.power = false;
    if (program.submit('loxFlange', { ...this.lathe.measure() })) { sound.beep(880); news('Flange handed in. Inspect it on the board.'); this.lathe.reset(); this.begin(0); }
  }

  private spray(): void {
    if (this.bits.length > 55) return;
    const l = this.lathe;
    this.bits.push({ p: new THREE.Vector3(l.z * INCH, SPINDLE.y, l.x * INCH), v: new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.3 + Math.random() * 0.5, 0.2 + Math.random() * 0.5), life: 0.9 });
  }

  update(dt: number, here: boolean): void {
    const l = this.lathe, { sound, news } = this.shop;
    if (this.power && l.running) {
      const stop = l.tool === 'groove' ? 0.1 : this.step === 1 ? 0.505 : -0.06, dir = l.tool === 'groove' ? 1 : -1;
      const left = Math.max(0, (stop - l.z) * dir);
      if (left < 1e-6 || this.step === 2) this.power = false; else this.move(0, dir * Math.min(left, (l.tool === 'groove' ? 0.012 : 0.04) * dt), dt);
    }
    l.settle(dt);
    if (l.broken && !this.wasBroken) { this.power = false; sound.beep(140, 0.4); this.shop.hands.buzz(null, 1, 160); news(l.running ? 'The insert broke. That cut was too heavy.' : 'The insert broke. The spindle was not turning.', true); }
    this.wasBroken = l.broken;
    sound.lathe(here && l.running, l.load / LOAD.chatter);
    if (l.running) this.chuck.rotation.x += dt * 40;
    this.turnTool.visible = l.tool === 'turn'; this.grooveTool.visible = l.tool === 'groove';
    this.turnTool.position.set(l.z * INCH, SPINDLE.y, l.x * INCH); this.grooveTool.position.set(l.z * INCH, SPINDLE.y, l.x * INCH);
    this.sinceDraw += dt;
    if (l.version !== this.drawn && this.sinceDraw > 0.07) {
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
    if (here) this.draw();
  }

  private draw(): void {
    const l = this.lathe, free = this.canCut(), now = l.measure() as Record<string, number>, spec = part('loxFlange'), p = this.shop.program.get('loxFlange');
    const load = l.load / LOAD.chatter, bar = Math.round(Math.min(2.5, load) * 40);
    this.panel.draw([l.x.toFixed(3), l.z.toFixed(3), l.version, l.running, l.broken, this.step, this.power, bar, p.status, p.maker].join(), (s) => {
      s.text('Oxygen line flange', 30, 42, 36, INK.text, 440, 'left', true);
      if (!free) { s.text(p.status === 'making' ? `${p.maker} is making this one.` : 'The flange is made. Follow it on the board.', 30, 100, 28, INK.dim); return; }
      s.button(l.running ? 'Stop spindle' : 'Start spindle', 510, 16, 220, 60, () => { l.running = !l.running; this.power = false; }, l.running);
      s.button(this.power ? 'Stop feed' : 'Power feed', 745, 16, 225, 60, l.running && this.step !== 2 ? () => { this.power = !this.power; } : null, this.power);
      s.box(30, 95, 455, 120, '#0b1218');
      s.text('X', 50, 156, 40, INK.dim); s.text(l.x.toFixed(3), 100, 156, 58, '#7dffb0', 170); s.text('Z', 280, 156, 40, INK.dim); s.text(l.z.toFixed(3), 325, 156, 58, '#7dffb0', 155);
      s.text('Cutting load', 510, 112, 24, INK.dim); s.box(510, 132, 460, 34, INK.card); s.box(510, 132, Math.min(460, bar * 4.6), 34, load > 1 ? INK.bad : INK.good); s.box(694, 126, 3, 46, INK.text);
      s.text(l.broken ? 'Insert broken. Pick a cut to fit a new one.' : load > 1 ? 'Too heavy. It is leaving marks.' : 'Keep it left of the line.', 510, 196, 24, l.broken || load > 1 ? INK.bad : INK.dim, 460);
      STEPS.forEach(({ feature, how }, i) => {
        const f = spec.features.find((x) => x.id === feature)!, y = 235 + i * 82, ok = inTolerance(f, now[feature]);
        s.box(30, y, 940, 74, this.step === i ? '#2a4258' : INK.card); s.dot(58, y + 37, 11, ok ? INK.good : INK.line);
        s.text(f.label, 85, y + 24, 27, INK.text, 260, 'left', true); s.text(how, 85, y + 54, 21, INK.dim, 560);
        s.text(now[feature].toFixed(3), 760, y + 24, 30, ok ? INK.good : INK.text, 110, 'right'); s.text(limits(f), 760, y + 54, 21, INK.dim, 160, 'right');
        s.button('Set up', 800, y + 10, 155, 54, () => this.begin(i), this.step === i);
      });
      const finish = spec.features.find((f) => f.id === 'finish')!;
      s.text(`Surface finish ${now.finish.toFixed(0)} µin (${limits(finish)})`, 30, 592, 25, inTolerance(finish, now.finish) ? INK.dim : INK.bad);
      s.text('Left wheel moves Z. Right wheel moves X.', 30, 628, 25, INK.dim);
      s.button('New blank', 560, 580, 190, 64, () => this.fresh()); s.button('Hand it in', 770, 580, 200, 64, l.touched ? () => this.handIn() : null);
    });
  }
}
