import * as THREE from 'three';
import { SPOTS } from '../sim/plan';
import { JOINTS } from '../sim/catalog';
import { YOU } from '../sim/program';
import { Board, GROUND, IRONS, MELTS, type JointState } from '../sim/solder';
import { INK, Panel } from '../vr/panel';
import { COLOR, add, bake, box, canvasTexture, darkMetal, metal, paint, pipe, turned, type Shop } from './kit';
import * as Round from './round';

const AT = new THREE.Vector3(SPOTS.bench[0], 0, SPOTS.bench[1]);
const TIP = 0.15; // from the hand to the working end of a tool
const TOUCH = 0.011;
const SAYS: Record<JointState, string> = { empty: 'Empty', thin: 'Needs more', cold: 'Gray, cold', good: 'Good', bridged: 'Too much', lifted: 'Pad burned' };

/** Soldering the flight computer's power connector: iron in one hand, solder in the other. */
export class BenchStation {
  readonly board = new Board();
  private readonly panel = new Panel(900, 740, 0.74);
  private readonly root = new THREE.Group();
  private readonly pins: { spot: THREE.Object3D; blob: THREE.Mesh; pin: THREE.Mesh }[] = [];
  private readonly iron = this.tool('iron');
  private readonly wire = this.tool('wire');
  private readonly heated = new Set<number>();
  private readonly fed = new Set<number>();
  /** Brass wool, for wiping the iron's tip on. */
  private readonly wool = new THREE.Group();
  /** Set by the mouse and the space bar, for playing without a headset. */
  feeding = false;

  constructor(private readonly shop: Shop) {
    const g = this.root; g.position.copy(AT); shop.scene.add(g);
    const body = new THREE.Group(); g.add(body);
    const wood = new THREE.MeshStandardMaterial({ roughness: 0.45, map: canvasTexture(1024, 512, (c) => { c.fillStyle = '#c99a63'; c.fillRect(0, 0, 1024, 512); for (let y = 0; y < 512; y += 1.5) { c.globalAlpha = Math.random() * 0.16; c.strokeStyle = y % 2 ? '#7a4d22' : '#f0cf9c'; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(300, y + 9 * Math.sin(y / 23), 700, y - 9 * Math.sin(y / 31), 1024, y); c.stroke(); } c.globalAlpha = 0.3; c.fillStyle = '#5d3a18'; for (const y of [128, 256, 384]) c.fillRect(0, y, 1024, 1.5); }) });
    box(body, 1.5, 0.05, 0.65, 0, 0.925, 0, wood, 0.012); box(body, 0.62, 0.006, 0.42, 0, 0.953, 0.06, paint(0x26515f, 0, 0.7), 0.003); // the mat
    for (const x of [-0.68, 0.68]) for (const z of [-0.26, 0.26]) box(body, 0.06, 0.9, 0.06, x, 0.45, z, darkMetal(), 0.012);
    box(body, 1.34, 0.05, 0.03, 0, 0.8, 0.26, darkMetal(), 0.01); box(body, 1.34, 0.05, 0.03, 0, 0.8, -0.26, darkMetal(), 0.01); box(body, 0.42, 0.5, 0.5, 0.42, 0.62, 0, paint(0x2f5f78, 0.1, 0.36), 0.025); for (const y of [0.5, 0.65, 0.8]) box(body, 0.2, 0.014, 0.02, 0.42, y, 0.26, metal());
    // Solder station, its stand, a lamp and a few reels.
    box(body, 0.16, 0.12, 0.16, 0.52, 1.01, -0.12, paint(COLOR.dark, 0.1, 0.4), 0.02); box(body, 0.1, 0.035, 0.004, 0.51, 1.03, -0.04, new THREE.MeshBasicMaterial({ color: 0x59ffb0 }), 0.001); add(body, new Round.CylinderGeometry(0.013, 0.015, 0.02, 32).rotateX(Math.PI / 2), paint(COLOR.orange), 0.52, 0.98, -0.035);
    pipe(body, [[0.45, 0.98, -0.05], [0.4, 0.965, 0.05], [0.33, 0.965, 0.22], [0.26, 0.995, 0.26]], 0.004, paint(COLOR.rubber));
    turned(body, [[0.0001, 0], [0.06, 0], [0.06, 0.012], [0.02, 0.022], [0.008, 0.05]], darkMetal(), -0.55, 0.95, -0.15); pipe(body, [[-0.55, 0.98, -0.15], [-0.6, 1.24, -0.17], [-0.42, 1.42, -0.1], [-0.33, 1.4, -0.05]], 0.008, darkMetal()); const shade = turned(body, [[0.018, 0.05], [0.03, 0.045], [0.07, 0]], new THREE.MeshStandardMaterial({ color: COLOR.orange, roughness: 0.35, side: THREE.DoubleSide }), -0.32, 1.355, -0.045); shade.rotation.z = 0.25;
    [0xd9dde0, 0xb06a3a, 0xc8322b].forEach((c, i) => { const r = add(body, new Round.TorusGeometry(0.028, 0.013, 20, 48).rotateX(Math.PI / 2), paint(c, i < 2 ? 0.8 : 0, 0.35), -0.62 + i * 0.085, 0.966, 0.12); r.scale.y = 1.4; });
    this.wool.position.set(0.41, 0.965, 0.16); g.add(this.wool); const cup = new THREE.Group(); this.wool.add(cup); turned(cup, [[0.0001, 0], [0.03, 0], [0.036, 0.03], [0.033, 0.03], [0.028, 0.004]], darkMetal()); for (let i = 0; i < 26; i++) { const c = add(cup, new Round.TorusGeometry(0.009 + (i % 4) * 0.002, 0.0011, 6, 20, 4.5), paint(0xd9a441, 0.9, 0.3), Math.cos(i * 2.4) * 0.013, 0.02 + (i % 5) * 0.004, Math.sin(i * 2.4) * 0.013); c.rotation.set(i, i * 1.7, i * 0.6); } bake(cup);
    bake(body);
    const tray = new THREE.Group(); tray.position.set(0, 1.0, 0.08); tray.rotation.x = 0.45; g.add(tray);
    const parts = new THREE.Group(); tray.add(parts);
    // The board's print: traces, vias and labels, drawn once.
    const print = canvasTexture(1024, 683, (c) => {
      c.fillStyle = '#0f5a38'; c.fillRect(0, 0, 1024, 683); c.strokeStyle = '#2f8a5c'; c.lineWidth = 5; c.lineJoin = 'round';
      for (let i = 0; i < JOINTS; i++) { const x = 512 + ((i - (JOINTS - 1) / 2) * 0.026 * 1024) / 0.24; c.beginPath(); c.moveTo(x, 470); c.lineTo(x, 380 - Math.abs(i - 3.5) * 14); c.lineTo(300 + i * 24 + (i > 3 ? 330 : 0), 300 - (i % 4) * 9); c.lineTo(300 + i * 24 + (i > 3 ? 330 : 0), 190); c.stroke(); }
      for (let i = 0; i < 46; i++) { const [x, y] = [30 + Math.random() * 964, 30 + Math.random() * 320]; c.fillStyle = '#d9b04c'; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); c.fillStyle = '#08301e'; c.beginPath(); c.arc(x, y, 2.4, 0, 7); c.fill(); }
      c.fillStyle = '#e9f2ec'; c.font = '600 30px system-ui, sans-serif'; c.fillText('FLIGHT COMPUTER  REV A', 40, 652); c.font = '600 24px system-ui, sans-serif'; c.textAlign = 'center'; for (let i = 0; i < JOINTS; i++) c.fillText(String(i + 1), 512 + ((i - (JOINTS - 1) / 2) * 0.026 * 1024) / 0.24, 520);
      c.strokeStyle = '#e9f2ec'; c.lineWidth = 3; c.strokeRect(12, 12, 1000, 659);
    });
    add(parts, new THREE.PlaneGeometry(0.24, 0.16).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: print, roughness: 0.32, metalness: 0.1 }), 0, 0.0034, 0); box(parts, 0.24, 0.006, 0.16, 0, 0, 0, paint(COLOR.green), 0.002);
    const chip = paint(COLOR.rubber, 0, 0.5);
    for (const [x, z, w] of [[-0.05, -0.035, 0.042], [0.05, -0.04, 0.028]]) { box(parts, w, 0.006, w, x, 0.0085, z, chip, 0.001); for (let i = 0; i < 8; i++) for (const k of [-1, 1]) { const o = ((i - 3.5) * w) / 9; box(parts, w * 0.045, 0.002, 0.005, x + o, 0.005, z + k * (w / 2 + 0.002), metal(), 0.0004); box(parts, 0.005, 0.002, w * 0.045, x + k * (w / 2 + 0.002), 0.005, z + o, metal(), 0.0004); } }
    for (let i = 0; i < 5; i++) { add(parts, new Round.CylinderGeometry(0.0055, 0.0055, 0.013, 32), paint(i % 2 ? 0x2b4a7c : 0x33383d, 0.4, 0.3), 0.092, 0.01, -0.062 + i * 0.016); box(parts, 0.006, 0.003, 0.003, -0.098, 0.005, -0.06 + i * 0.012, paint(COLOR.rubber), 0.0006); }
    box(parts, 0.22, 0.012, 0.012, 0, 0.007, 0.067, paint(COLOR.white), 0.002);
    for (const x of [-0.108, 0.108]) add(parts, new Round.TorusGeometry(0.004, 0.0014, 12, 32).rotateX(Math.PI / 2), paint(COLOR.gold, 0.9, 0.3), x, 0.0045, 0.045);
    bake(parts);
    for (let i = 0; i < JOINTS; i++) {
      const spot = new THREE.Group(); spot.position.set((i - (JOINTS - 1) / 2) * 0.026, 0.004, 0.03); tray.add(spot);
      add(spot, new Round.CylinderGeometry(0.0065, 0.0065, 0.001, 40), paint(COLOR.gold, 0.95, 0.25));
      const pin = add(spot, new Round.CylinderGeometry(0.0016, 0.0016, 0.012, 20), new THREE.MeshStandardMaterial({ color: 0xd9dde0, emissive: 0xff4a10, emissiveIntensity: 0, metalness: 0.9, roughness: 0.3 }), 0, 0.005, 0);
      const blob = add(spot, new Round.SphereGeometry(0.006, 32, 18, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xdfe6ea, metalness: 0.95, roughness: 0.16 }));
      const pick = add(spot, new Round.SphereGeometry(0.012, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      pick.userData.target = { kind: 'hold', hold: () => { this.heated.add(i); if (this.feeding) this.fed.add(i); } }; shop.hands.touchable.add(pick);
      this.pins.push({ spot, blob, pin });
    }
    this.panel.mesh.position.set(0, 1.42, -0.32); g.add(this.panel.mesh); shop.hands.touchable.add(this.panel.mesh);
  }

  private tool(which: 'iron' | 'wire'): THREE.Group {
    const g = new THREE.Group(), home = new THREE.Vector3(which === 'iron' ? 0.24 : -0.24, 1.03, 0.2);
    // Modeled pointing along -z with the tip at -TIP, so it points where the hand points.
    const upright = (outline: [number, number][], m: THREE.Material) => { turned(g, outline, m).rotation.x = -Math.PI / 2; };
    if (which === 'iron') {
      upright([[0.0001, -0.095], [0.009, -0.093], [0.0135, -0.08], [0.0115, -0.05], [0.0125, -0.015], [0.016, 0.022], [0.0155, 0.03], [0.008, 0.034]], paint(COLOR.orange, 0, 0.45));
      upright([[0.007, 0.03], [0.007, 0.06], [0.0045, 0.066], [0.0045, 0.11], [0.0042, 0.116]], metal()); upright([[0.0042, 0.115], [0.0036, 0.125], [0.0012, 0.147], [0.0001, 0.15]], darkMetal());
    } else {
      const wire = paint(0xdfe6ea, 0.95, 0.24); for (let i = 0; i < 5; i++) add(g, new Round.TorusGeometry(0.0205, 0.0032, 12, 48), wire, 0, 0, 0.004 + i * 0.006);
      for (const z of [-0.002, 0.034]) add(g, new Round.TorusGeometry(0.02, 0.006, 14, 48), paint(COLOR.blue), 0, 0, z).scale.set(1.15, 1.15, 0.5); add(g, new Round.CylinderGeometry(0.0014, 0.0014, 0.15, 14).rotateX(Math.PI / 2), wire, 0, 0, -0.075);
    }
    bake(g);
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
    if (here && this.iron.parent !== this.root && board.tip < 0.95 && this.iron.localToWorld(new THREE.Vector3(0, 0, -TIP)).distanceTo(this.wool.getWorldPosition(new THREE.Vector3())) < 0.045) { board.wipe(); this.shop.hands.buzz(this.iron, 0.4, 40); }
    if (!this.canWork()) { this.heated.clear(); this.fed.clear(); }
    board.step(dt, this.heated, this.fed);
    if (board.touched) this.shop.program.claim('computer');
    for (const i of this.fed) if (board.joints[i].temp > MELTS || this.heated.has(i)) this.shop.hands.buzz(this.wire, 0.2, 25);
    if (this.heated.size) this.shop.hands.buzz(this.iron, 0.12, 25);
    this.heated.clear(); this.fed.clear();
    if (!here && this.panel.painted) return;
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
    this.panel.draw([rows.join(), board.iron, board.tip.toFixed(1), board.strap, board.residue, free, p.status, p.maker].join('|'), (s) => {
      s.text('Flight computer', 28, 42, 36, INK.text, 500, 'left', true);
      if (!free) { s.text(p.status === 'making' ? `${p.maker} is making this one.` : 'The computer is made. Follow it on the board.', 28, 100, 28, INK.dim); return; }
      s.text(`${board.good()} of ${JOINTS} good`, 872, 42, 32, board.good() === JOINTS ? INK.good : INK.dim, 260, 'right', true);
      s.text(`Heat the pin past ${MELTS}° with the iron first. Then touch the solder to it.`, 28, 82, 23, INK.dim, 840);
      IRONS.forEach((n, i) => s.button(`${n}°`, 28 + i * 92, 104, 86, 48, () => { board.iron = n; }, board.iron === n)); s.text(board.tip > 0.7 ? 'Tip bright' : board.tip > 0.35 ? 'Tip dull' : 'Tip black', 316, 128, 23, board.tip > 0.7 ? INK.dim : INK.on, 110); s.button('Wipe tip', 430, 104, 130, 48, () => board.wipe()); s.button('Wrist strap', 570, 104, 146, 48, () => { board.strap = !board.strap; }, board.strap); s.button('Wash', 726, 104, 146, 48, board.touched ? () => { board.wash(); this.shop.news('Scrubbed with alcohol and dried.'); } : null);
      rows.forEach(([state, temp], i) => {
        const x = 28 + (i % 2) * 426, y = 166 + Math.floor(i / 2) * 104;
        s.box(x, y, 416, 94, INK.card); s.text(`${i + 1}`, x + 18, y + 40, 34, INK.dim, 30, 'left', true); if (i === GROUND) s.text('GND', x + 12, y + 74, 18, INK.dim, 44);
        s.text(SAYS[state], x + 60, y + 30, 27, state === 'good' ? INK.good : state === 'empty' || state === 'thin' ? INK.text : INK.bad, 190, 'left', true);
        s.box(x + 60, y + 56, 190, 16, '#0b1218'); s.box(x + 60, y + 56, (190 * Math.min(350, temp)) / 350, 16, temp > 330 ? INK.bad : temp > MELTS ? INK.on : INK.line);
        s.text(`${temp}°`, x + 262, y + 65, 22, INK.dim, 60);
        s.button('Wick off', x + 312, y + 20, 92, 54, state !== 'empty' && state !== 'lifted' ? () => board.wick(i) : null);
      });
      s.button('New board', 28, 600, 200, 62, () => { board.reset(); this.shop.program.release('computer'); });
      s.button('Hand it in', 652, 600, 220, 62, board.touched ? () => { if (this.shop.program.submit('computer', { joints: board.good() })) { this.shop.program.note('computer', 'Bench', board.faults()); this.shop.news('Computer handed in. Inspect it on the board.'); this.shop.sound.beep(880); board.reset(); } } : null);
    });
  }
}
