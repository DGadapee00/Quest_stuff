import * as THREE from 'three';
import { part } from '../sim/catalog';
import { BOLTS, LEAK_LIMIT, TORQUE, boltState, leakRate, turnBolt } from '../sim/joint';
import { INK, Panel } from '../vr/panel';
import { COLOR, add, bake, box, metal, paint, type Shop } from './kit';
import { INCH, RocketModel } from './rocket';
import { CRADLE } from './site';

/** Between the stages, looking up at the end of the stage 2 tank: fit the flange, then torque six bolts. */
export class JointStation {
  private readonly panel = new Panel(760, 640, 0.52);
  private readonly root = new THREE.Group();
  private readonly loose = new THREE.Group();
  private readonly heads: THREE.Mesh[] = [];
  private readonly wrench = new THREE.Group();
  private bolt = 0;
  private leak: number | null = null;
  private clicked = false;
  private readonly start = new THREE.Vector3(-0.1, -0.05, 0.17);

  constructor(private readonly shop: Shop) {
    const g = this.root; g.position.copy(CRADLE); g.position.x += part('loxFlange').at; shop.scene.add(g);
    // The view from here is along +x, so a frame facing the player makes angles read the normal way round.
    const face = new THREE.Group(); face.rotation.y = -Math.PI / 2; face.position.x = -0.006; g.add(face);
    for (let i = 0; i < BOLTS; i++) {
      const a = Math.PI / 2 - (i * 2 * Math.PI) / BOLTS;
      const head = add(face, new THREE.CylinderGeometry(0.0066, 0.0066, 0.007, 6).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9aa4ad, metalness: 0.75, roughness: 0.3 }), 1.5 * INCH * Math.cos(a), 1.5 * INCH * Math.sin(a), 0);
      const pick = add(head, new THREE.SphereGeometry(0.014, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      pick.userData.target = { kind: 'button', press: () => this.choose(i) }; shop.hands.touchable.add(pick); this.heads.push(head);
    }
    const arm = new THREE.Group(); this.wrench.add(arm); face.add(this.wrench); arm.rotation.z = 0.5;
    add(arm, new THREE.CylinderGeometry(0.009, 0.009, 0.03, 40).rotateX(Math.PI / 2), paint(COLOR.dark, 0.5, 0.4), 0, 0, 0.012); add(arm, new THREE.CylinderGeometry(0.017, 0.017, 0.016, 40).rotateX(Math.PI / 2), metal(), 0, 0, 0.026); add(arm, new THREE.CapsuleGeometry(0.0058, 0.2, 8, 24).rotateZ(Math.PI / 2), metal(), 0.11, 0, 0.025); add(arm, new THREE.TorusGeometry(0.0085, 0.0025, 12, 32).rotateY(Math.PI / 2), metal(), 0.148, 0, 0.025); add(arm, new THREE.CapsuleGeometry(0.013, 0.09, 10, 32).rotateZ(Math.PI / 2), paint(COLOR.orange), 0.21, 0, 0.025);
    bake(arm);
    // The pivot stays still while the arm turns, so angles are measured against something fixed.
    arm.userData.target = { kind: 'dial', pivot: this.wrench, turn: (rad: number) => { arm.rotation.z += rad; this.pull(-rad, arm); } };
    shop.hands.touchable.add(arm);

    const flange = new RocketModel().parts.loxFlange; flange.visible = true; flange.position.set(0, 0, 0); this.loose.add(flange);
    // Fills the bore, so grabbing the middle works too.
    const grip = add(this.loose, new THREE.CylinderGeometry(0.06, 0.06, 0.03, 16).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); grip.position.x = 0.012; g.add(this.loose); this.loose.position.copy(this.start);
    const from = new THREE.Vector3();
    this.loose.userData.target = {
      kind: 'slide', grab: () => from.copy(this.loose.position),
      // It rides on a guide, so it only moves up, down and sideways across the end of the pipe.
      move: (d: THREE.Vector3) => { this.loose.position.set(this.start.x, from.y + d.y, from.z + d.z); },
      drop: () => {
        if (Math.hypot(this.loose.position.y, this.loose.position.z) < 0.045 && shop.program.install('loxFlange')) { shop.program.state.bolts.fill(0); this.leak = null; this.choose(0); shop.sound.beep(660); shop.news('Flange in place. Now the bolts.'); }
        this.loose.position.copy(this.start);
      },
    };
    shop.hands.touchable.add(this.loose);
    this.panel.mesh.position.set(0.02, 0.1, 0.56); this.panel.mesh.rotation.y = -Math.PI / 2 - 0.45; g.add(this.panel.mesh); shop.hands.touchable.add(this.panel.mesh);
    this.choose(0);
  }

  private choose(i: number): void { this.bolt = i; this.clicked = false; this.wrench.position.copy(this.heads[i].position); }
  private pull(rad: number, arm: THREE.Object3D): void {
    const { bolts } = this.shop.program.state, before = bolts[this.bolt], now = bolts[this.bolt] = turnBolt(before, rad);
    if (now === before) return;
    this.leak = null;
    if (now < 0) { this.shop.news('That bolt stretched. Put in a new one.', true); this.shop.sound.beep(160, 0.3); this.shop.hands.buzz(arm, 1, 150); return; }
    this.shop.hands.buzz(arm, 0.08 + (now / TORQUE.target) * 0.3, 25);
    if (now >= TORQUE.target && !this.clicked) { this.clicked = true; this.shop.sound.beep(1500, 0.05); this.shop.hands.buzz(arm, 1, 60); }
  }

  update(here: boolean): void {
    const { program, news, sound } = this.shop, { state } = program;
    const inHangar = !state.onPad, on = program.installed('loxFlange'), open = !program.installed('s2Engine') && program.get('s2Engine').status !== 'installing';
    this.root.visible = here && inHangar;
    if (!this.root.visible) return;
    this.loose.visible = program.canInstall('loxFlange'); this.wrench.visible = on && open;
    this.heads.forEach((h, i) => {
      h.visible = on && open; h.rotation.z = -Math.max(0, state.bolts[i]) / TORQUE.perRadian;
      (h.material as THREE.MeshStandardMaterial).color.set({ loose: 0x9aa4ad, good: 0x63d297, tight: 0xffc14d, broken: 0xff5a5a }[boltState(state.bolts[i])]);
    });
    const status = program.get('loxFlange').status, tank = program.installed('s2Tank');
    this.panel.draw([on, open, tank, status, this.bolt, this.leak, state.bolts.map((b) => b.toFixed(0))].join(), (s) => {
      s.text('Oxygen line joint', 26, 40, 34, INK.text, 700, 'left', true);
      if (!on) {
        s.text(!tank ? 'The stage 2 tanks go in first.' : status === 'ready' ? 'Grab the flange and line it up with the pipe.' : 'The flange is not ready yet.', 26, 96, 27, INK.dim, 700);
        if (status === 'ready' && tank) s.text('It clicks in when you let go.', 26, 134, 27, INK.dim, 700);
        return;
      }
      if (!open) { s.text('The engine is bolted on over this joint.', 26, 96, 27, INK.dim, 700); s.text('To get back in, take the flange out on the board.', 26, 134, 27, INK.dim, 700); return; }
      s.text(`Swing the wrench clockwise until it clicks at ${TORQUE.target} in·lbf.`, 26, 86, 24, INK.dim, 700);
      state.bolts.forEach((t, i) => {
        const y = 112 + i * 62, kind = boltState(t);
        s.button(`Bolt ${i + 1}`, 26, y, 150, 52, () => this.choose(i), this.bolt === i);
        s.box(190, y + 14, 340, 24, '#0b1218'); s.box(190, y + 14, (340 * Math.max(0, t)) / TORQUE.yields, 24, { loose: INK.line, good: INK.good, tight: INK.on, broken: INK.bad }[kind]); s.box(190 + (340 * TORQUE.target) / TORQUE.yields, y + 8, 3, 36, INK.text);
        if (kind === 'broken' || kind === 'tight') s.button('New bolt', 560, y, 174, 52, () => { state.bolts[i] = 0; this.leak = null; this.choose(i); }); else s.text(t.toFixed(0), 560, y + 27, 28, INK.text, 100);
      });
      s.button('Leak test', 26, 500, 220, 60, () => {
        const m = program.get('loxFlange').measured; this.leak = leakRate(m.groove, m.finish, state.bolts, m.holes);
        const ok = this.leak <= LEAK_LIMIT; sound.beep(ok ? 990 : 200, 0.2); news(ok ? 'The joint is tight.' : 'The joint leaks.', !ok);
      });
      if (this.leak !== null) { const ok = this.leak <= LEAK_LIMIT; s.text(`${this.leak.toExponential(1)} sccs of helium`, 270, 518, 26, ok ? INK.good : INK.bad, 460, 'left', true); s.text(`Limit ${LEAK_LIMIT.toExponential(0)}. ${ok ? 'It passes.' : 'Check the bolts and the groove.'}`, 270, 550, 23, INK.dim, 460); }
    });
  }
}
