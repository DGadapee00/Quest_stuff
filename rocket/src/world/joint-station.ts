import * as THREE from 'three';
import { part } from '../sim/catalog';
import { BOLTS, CLICKS, LEAK_LIMIT, LUBES, TORQUE, boltState, greased, leakRate, swing, type Lube } from '../sim/joint';
import { INK, Panel } from '../vr/panel';
import { COLOR, add, bake, box, metal, paint, type Shop } from './kit';
import { INCH, RocketModel } from './rocket';
import { CRADLE } from './site';
import * as Round from './round';

/** Between the stages, looking up at the end of the stage 2 tank: fit the flange, grease the bolts, and bring six of them down evenly. */
export class JointStation {
  private readonly panel = new Panel(760, 800, 0.52);
  private readonly root = new THREE.Group();
  private readonly loose = new THREE.Group();
  private readonly heads: THREE.Mesh[] = [];
  private readonly wrench = new THREE.Group();
  private bolt = 0;
  private leak: number | null = null;
  private clicked = false;
  /** What the wrench is set to, what it last felt on each bolt, and whether the bolts were just measured for stretch. */
  private click = 0;
  private felt: number[] = Array(BOLTS).fill(0);
  private read = false;
  private readonly start = new THREE.Vector3(-0.1, -0.05, 0.17);

  constructor(private readonly shop: Shop) {
    const g = this.root; g.position.copy(CRADLE); g.position.x += part('loxFlange').at; shop.scene.add(g);
    // The view from here is along +x, so a frame facing the player makes angles read the normal way round.
    const face = new THREE.Group(); face.rotation.y = -Math.PI / 2; face.position.x = -0.006; g.add(face);
    for (let i = 0; i < BOLTS; i++) {
      const a = Math.PI / 2 - (i * 2 * Math.PI) / BOLTS;
      const head = add(face, new Round.CylinderGeometry(0.0066, 0.0066, 0.007, 6).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9aa4ad, metalness: 0.75, roughness: 0.3 }), 1.5 * INCH * Math.cos(a), 1.5 * INCH * Math.sin(a), 0);
      const pick = add(head, new Round.SphereGeometry(0.014, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      pick.userData.target = { kind: 'button', press: () => this.choose(i) }; shop.hands.touchable.add(pick); this.heads.push(head);
    }
    const arm = new THREE.Group(); this.wrench.add(arm); face.add(this.wrench); arm.rotation.z = 0.5;
    add(arm, new Round.CylinderGeometry(0.009, 0.009, 0.03, 40).rotateX(Math.PI / 2), paint(COLOR.dark, 0.5, 0.4), 0, 0, 0.012); add(arm, new Round.CylinderGeometry(0.017, 0.017, 0.016, 40).rotateX(Math.PI / 2), metal(), 0, 0, 0.026); add(arm, new THREE.CapsuleGeometry(0.0058, 0.2, 8, 24).rotateZ(Math.PI / 2), metal(), 0.11, 0, 0.025); add(arm, new Round.TorusGeometry(0.0085, 0.0025, 12, 32).rotateY(Math.PI / 2), metal(), 0.148, 0, 0.025); add(arm, new THREE.CapsuleGeometry(0.013, 0.09, 10, 32).rotateZ(Math.PI / 2), paint(COLOR.orange), 0.21, 0, 0.025);
    bake(arm);
    // The pivot stays still while the arm turns, so angles are measured against something fixed.
    arm.userData.target = { kind: 'dial', pivot: this.wrench, turn: (rad: number) => { arm.rotation.z += rad; this.pull(-rad, arm); } };
    shop.hands.touchable.add(arm);

    const flange = new RocketModel().parts.loxFlange; flange.visible = true; flange.position.set(0, 0, 0); this.loose.add(flange);
    // Fills the bore, so grabbing the middle works too.
    const grip = add(this.loose, new Round.CylinderGeometry(0.06, 0.06, 0.03, 16).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); grip.position.x = 0.012; g.add(this.loose); this.loose.position.copy(this.start);
    const from = new THREE.Vector3();
    this.loose.userData.target = {
      kind: 'slide', grab: () => from.copy(this.loose.position),
      // It rides on a guide, so it only moves up, down and sideways across the end of the pipe.
      move: (d: THREE.Vector3) => { this.loose.position.set(this.start.x, from.y + d.y, from.z + d.z); },
      drop: () => {
        if (Math.hypot(this.loose.position.y, this.loose.position.z) < 0.045 && shop.program.install('loxFlange')) { shop.program.state.bolts.fill(0); this.felt.fill(0); this.read = false; this.click = 0; this.leak = null; this.choose(0); shop.sound.beep(660); shop.news('Flange in place. Now the bolts.'); }
        this.loose.position.copy(this.start);
      },
    };
    shop.hands.touchable.add(this.loose);
    this.panel.mesh.position.set(0.02, 0.1, 0.56); this.panel.mesh.rotation.y = -Math.PI / 2 - 0.45; g.add(this.panel.mesh); shop.hands.touchable.add(this.panel.mesh);
    this.choose(0);
  }

  private choose(i: number): void { this.bolt = i; this.clicked = false; this.wrench.position.copy(this.heads[i].position); }
  private pull(rad: number, arm: THREE.Object3D): void {
    const { bolts, seal } = this.shop.program.state, set = CLICKS[this.click]; if (rad <= 0 || bolts[this.bolt] < 0) return;
    const now = this.felt[this.bolt] = swing(bolts, this.bolt, rad, seal); this.read = false; if (seal.lube === 'shop') this.shop.program.note('loxFlange', 'Bolts', greased());
    this.leak = null;
    if (now < 0) { this.shop.news('That bolt stretched. Put in a new one.', true); this.shop.sound.beep(160, 0.3); this.shop.hands.buzz(arm, 1, 150); return; }
    this.shop.hands.buzz(arm, 0.08 + (now / TORQUE.target) * 0.3, 25);
    if (now >= set && !this.clicked) { this.clicked = true; this.shop.sound.beep(1500, 0.05); this.shop.hands.buzz(arm, 1, 60); }
  }

  update(here: boolean): void {
    const { program, news, sound } = this.shop, { state } = program;
    const inHangar = !state.onPad, on = program.installed('loxFlange'), open = !program.installed('s2Engine') && program.get('s2Engine').status !== 'installing';
    this.root.visible = here && inHangar;
    if (!this.root.visible) return;
    this.loose.visible = program.canInstall('loxFlange'); this.wrench.visible = on && open;
    this.heads.forEach((h, i) => {
      h.visible = on && open; h.rotation.z = -Math.max(0, state.bolts[i]) / TORQUE.perRadian;
      (h.material as THREE.MeshStandardMaterial).color.set(state.bolts[i] < 0 ? 0xff5a5a : this.read ? { loose: 0x5a7fa8, good: 0x63d297, tight: 0xffc14d, broken: 0xff5a5a }[boltState(state.bolts[i])] : 0x9aa4ad);
    });
    const status = program.get('loxFlange').status, tank = program.installed('s2Tank');
    this.panel.draw([on, open, tank, status, this.bolt, this.leak, this.click, this.read, state.seal.lube, this.felt.map((b) => b.toFixed(0)), state.bolts.map((b) => b.toFixed(0))].join(), (s) => {
      s.text('Oxygen line joint', 26, 40, 34, INK.text, 700, 'left', true);
      if (!on) {
        s.text(!tank ? 'The stage 2 tanks go in first.' : status === 'ready' ? 'Grab the flange and line it up with the pipe.' : 'The flange is not ready yet.', 26, 96, 27, INK.dim, 700);
        if (status === 'ready' && tank) s.text('It clicks in when you let go.', 26, 134, 27, INK.dim, 700);
        return;
      }
      if (!open) { s.text('The engine is bolted on over this joint.', 26, 96, 27, INK.dim, 700); s.text('To get back in, take the flange out on the board.', 26, 134, 27, INK.dim, 700); return; }
      s.text(`The drawing asks for ${TORQUE.target} in·lbf, on greased threads. Swing clockwise until it clicks.`, 26, 86, 22, INK.dim, 710);
      const slack = state.bolts.every((b) => b === 0); (Object.keys(LUBES) as Lube[]).forEach((l, i) => s.button(LUBES[l].name, 26 + i * 238, 110, 230, 50, slack ? () => { state.seal.lube = l; } : null, state.seal.lube === l));
      s.text('Wrench set to', 26, 198, 23, INK.dim, 150); CLICKS.forEach((n, i) => s.button(String(n), 180 + i * 90, 173, 82, 50, () => { this.click = i; this.clicked = false; }, this.click === i)); s.button('Measure stretch', 468, 173, 266, 50, () => { this.read = true; sound.beep(1200, 0.06); }, this.read);
      state.bolts.forEach((t, i) => {
        const y = 236 + i * 60, kind = boltState(t), show = t < 0 ? t : this.read ? t : Math.max(0, this.felt[i]);
        s.button(`Bolt ${i + 1}`, 26, y, 150, 52, () => this.choose(i), this.bolt === i);
        s.box(190, y + 14, 340, 24, '#0b1218'); s.box(190, y + 14, Math.min(340, (340 * Math.max(0, show)) / TORQUE.yields), 24, !this.read ? INK.line : { loose: '#5a7fa8', good: INK.good, tight: INK.on, broken: INK.bad }[kind]); s.box(190 + (340 * TORQUE.target) / TORQUE.yields, y + 8, 3, 36, INK.text);
        if (kind === 'broken' || (this.read && kind === 'tight')) s.button('New bolt', 560, y, 174, 52, () => { state.bolts[i] = 0; this.felt[i] = 0; this.leak = null; this.choose(i); }); else s.text(`${show.toFixed(0)}${this.read ? ' squeeze' : ' felt'}`, 560, y + 27, 26, INK.text, 174);
      });
      s.button('New seal', 26, 698, 200, 56, () => { state.bolts.fill(0); this.felt.fill(0); state.seal.pinched = false; state.seal.lube = 'dry'; program.note('loxFlange', 'Bolts', []); this.read = false; this.leak = null; this.click = 0; this.choose(0); news('Flange off, threads wiped, new seal in.'); }); s.button('Leak test', 26, 618, 200, 60, () => {
        const m = program.get('loxFlange').measured; this.leak = leakRate(m.groove, m.finish, state.bolts, m.holes, state.seal.pinched);
        const ok = this.leak <= LEAK_LIMIT; sound.beep(ok ? 990 : 200, 0.2); news(ok ? 'The joint is tight.' : 'The joint leaks.', !ok);
      });
      if (this.leak !== null) { const ok = this.leak <= LEAK_LIMIT; s.text(`${this.leak.toExponential(1)} sccs of helium`, 250, 636, 26, ok ? INK.good : INK.bad, 460, 'left', true); s.text(`Limit ${LEAK_LIMIT.toExponential(0)}. ${ok ? 'It passes.' : 'Something under it is wrong.'}`, 250, 668, 23, INK.dim, 480); }
      s.wrap('Squeezing one bolt slackens its neighbors. Work across the ring, in steps, then go round again.', 250, 712, 21, 480, INK.dim);
    });
  }
}
