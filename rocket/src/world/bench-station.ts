import * as THREE from 'three';
import { JOINTS } from '../sim/catalog';
import { YOU } from '../sim/program';
import { Board, MELTS, type JointState } from '../sim/solder';
import { INK, Panel } from '../vr/panel';
import { COLOR, add, box, metal, paint, type Shop } from './kit';

const AT = new THREE.Vector3(-3, 0, 6);
const TIP = 0.15; // from the hand to the working end of a tool
const TOUCH = 0.011;
const SAYS: Record<JointState, string> = { empty: 'Empty', thin: 'Needs more', cold: 'Cold joint', good: 'Good', bridged: 'Too much', lifted: 'Pad burned' };

/** Soldering the flight computer's power connector: iron in one hand, solder in the other. */
export class BenchStation {
  readonly board = new Board();
  private readonly panel = new Panel(900, 640, 0.74);
  private readonly root = new THREE.Group();
  private readonly pins: { spot: THREE.Object3D; blob: THREE.Mesh; pin: THREE.Mesh }[] = [];
  private readonly iron = this.tool('iron');
  private readonly wire = this.tool('wire');
  private readonly heated = new Set<number>();
  private readonly fed = new Set<number>();
  /** Set by the mouse and the space bar, for playing without a headset. */
  feeding = false;

  constructor(private readonly shop: Shop) {
    const g = this.root; g.position.copy(AT); shop.scene.add(g);
    box(g, 1.5, 0.06, 0.65, 0, 0.92, 0, paint(0xc49a6c)); for (const x of [-0.68, 0.68]) box(g, 0.08, 0.9, 0.55, x, 0.45, 0, paint(0x47606f));
    const tray = new THREE.Group(); tray.position.set(0, 1.0, 0.08); tray.rotation.x = 0.45; g.add(tray);
    box(tray, 0.24, 0.006, 0.16, 0, 0, 0, paint(COLOR.green)); box(tray, 0.045, 0.01, 0.045, -0.05, 0.008, -0.035, paint(COLOR.dark)); box(tray, 0.03, 0.008, 0.02, 0.05, 0.007, -0.04, paint(COLOR.dark)); box(tray, 0.13, 0.012, 0.012, 0, 0.007, 0.065, paint(COLOR.white));
    for (let i = 0; i < JOINTS; i++) {
      const spot = new THREE.Group(); spot.position.set((i - (JOINTS - 1) / 2) * 0.026, 0.004, 0.03); tray.add(spot);
      add(spot, new THREE.CylinderGeometry(0.0065, 0.0065, 0.001, 20), paint(COLOR.gold, 0.6, 0.35));
      const pin = add(spot, new THREE.CylinderGeometry(0.0016, 0.0016, 0.012, 10), new THREE.MeshStandardMaterial({ color: 0xd9dde0, emissive: 0xff4a10, emissiveIntensity: 0, metalness: 0.5, roughness: 0.4 }), 0, 0.005, 0);
      const blob = add(spot, new THREE.SphereGeometry(0.006, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xdfe6ea, metalness: 0.7, roughness: 0.2 }));
      const pick = add(spot, new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      pick.userData.target = { kind: 'hold', hold: () => { this.heated.add(i); if (this.feeding) this.fed.add(i); } }; shop.hands.touchable.add(pick);
      this.pins.push({ spot, blob, pin });
    }
    this.panel.mesh.position.set(0, 1.42, -0.32); g.add(this.panel.mesh); shop.hands.touchable.add(this.panel.mesh);
  }

  private tool(which: 'iron' | 'wire'): THREE.Group {
    const g = new THREE.Group(), home = new THREE.Vector3(which === 'iron' ? 0.24 : -0.24, 1.03, 0.2);
    // Modeled pointing along -z with the tip at -TIP, so it points where the hand points.
    if (which === 'iron') { add(g, new THREE.CylinderGeometry(0.012, 0.014, 0.12, 16).rotateX(Math.PI / 2), paint(COLOR.orange), 0, 0, 0.03); add(g, new THREE.CylinderGeometry(0.004, 0.004, 0.09, 10).rotateX(Math.PI / 2), metal(), 0, 0, -0.07); add(g, new THREE.ConeGeometry(0.004, 0.035, 10).rotateX(-Math.PI / 2), paint(COLOR.dark), 0, 0, -0.1325); }
    else { add(g, new THREE.TorusGeometry(0.022, 0.01, 10, 20), paint(0xdfe6ea, 0.6, 0.3), 0, 0, 0.02); add(g, new THREE.CylinderGeometry(0.0014, 0.0014, 0.15, 8).rotateX(Math.PI / 2), paint(0xdfe6ea, 0.6, 0.3), 0, 0, -0.075); }
    const rest = () => { this.root.add(g); g.position.copy(home); g.rotation.set(-0.5, which === 'iron' ? 0.25 : -0.25, 0); };
    g.userData.target = { kind: 'tool', grab: () => {}, drop: rest };
    // Fields are set up before the constructor body runs, so wait for `root` to have a place.
    queueMicrotask(() => { rest(); this.shop.hands.touchable.add(g); });
    return g;
  }

  private canWork(): boolean { const p = this.shop.program.get('computer'); return p.status === 'todo' || p.status === 'rework' || (p.status === 'making' && p.maker === YOU); }
  private touching(tool: THREE.Object3D, into: Set<number>): void {
    if (tool.parent === this.root) return;
    const tip = tool.localToWorld(new THREE.Vector3(0, 0, -TIP)), at = new THREE.Vector3();
    let [best, near] = [-1, TOUCH];
    this.pins.forEach(({ spot }, i) => { const d = spot.getWorldPosition(at).distanceTo(tip); if (d < near) { near = d; best = i; } });
    if (best >= 0) into.add(best);
  }

  update(dt: number, here: boolean): void {
    const { board } = this;
    if (here) { this.touching(this.iron, this.heated); this.touching(this.wire, this.fed); }
    if (!this.canWork()) { this.heated.clear(); this.fed.clear(); }
    board.step(dt, this.heated, this.fed);
    if (board.touched) this.shop.program.claim('computer');
    for (const i of this.fed) if (board.joints[i].temp > MELTS || this.heated.has(i)) this.shop.hands.buzz(this.wire, 0.2, 25);
    if (this.heated.size) this.shop.hands.buzz(this.iron, 0.12, 25);
    this.heated.clear(); this.fed.clear();
    if (!here) return;
    this.pins.forEach(({ blob, pin }, i) => {
      const j = board.joints[i], state = board.state(i), size = Math.cbrt(Math.min(2.4, j.solder));
      blob.visible = j.solder > 0.02; blob.scale.set(size * (state === 'bridged' ? 1.6 : 1), size, size);
      const m = blob.material as THREE.MeshStandardMaterial; m.roughness = state === 'cold' ? 0.95 : 0.2; m.color.set(state === 'cold' ? 0x8d9296 : 0xdfe6ea);
      (pin.material as THREE.MeshStandardMaterial).emissiveIntensity = Math.max(0, (j.temp - 120) / 230);
    });
    this.draw();
  }

  private draw(): void {
    const { board } = this, p = this.shop.program.get('computer'), free = this.canWork();
    const rows = board.joints.map((j, i) => [board.state(i), Math.round(j.temp / 5) * 5, j.solder.toFixed(1)] as const);
    this.panel.draw([rows.join(), free, p.status, p.maker].join('|'), (s) => {
      s.text('Flight computer', 28, 42, 36, INK.text, 500, 'left', true);
      if (!free) { s.text(p.status === 'making' ? `${p.maker} is making this one.` : 'The computer is made. Follow it on the board.', 28, 100, 28, INK.dim); return; }
      s.text(`${board.good()} of ${JOINTS} good`, 872, 42, 32, board.good() === JOINTS ? INK.good : INK.dim, 260, 'right', true);
      s.text(`Heat the pin past ${MELTS}° with the iron first. Then touch the solder to it.`, 28, 86, 24, INK.dim, 840);
      rows.forEach(([state, temp], i) => {
        const x = 28 + (i % 2) * 426, y = 116 + Math.floor(i / 2) * 104;
        s.box(x, y, 416, 94, INK.card); s.text(`${i + 1}`, x + 18, y + 47, 34, INK.dim, 30, 'left', true);
        s.text(SAYS[state], x + 60, y + 30, 27, state === 'good' ? INK.good : state === 'empty' || state === 'thin' ? INK.text : INK.bad, 190, 'left', true);
        s.box(x + 60, y + 56, 190, 16, '#0b1218'); s.box(x + 60, y + 56, (190 * Math.min(350, temp)) / 350, 16, temp > 330 ? INK.bad : temp > MELTS ? INK.on : INK.line);
        s.text(`${temp}°`, x + 262, y + 65, 22, INK.dim, 60);
        s.button('Wick off', x + 312, y + 20, 92, 54, state !== 'empty' && state !== 'lifted' ? () => board.wick(i) : null);
      });
      s.button('New board', 28, 556, 200, 62, () => { board.reset(); this.shop.program.release('computer'); });
      s.button('Hand it in', 652, 556, 220, 62, board.touched ? () => { if (this.shop.program.submit('computer', { joints: board.good() })) { this.shop.news('Computer handed in. Inspect it on the board.'); this.shop.sound.beep(880); board.reset(); } } : null);
    });
  }
}
