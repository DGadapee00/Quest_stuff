import { DESIGN } from '../sim/shop/design';
import * as THREE from 'three';
import { part } from '../sim/catalog';
import { YOU } from '../sim/program';
import { dollars, fee, isTest } from '../sim/money';
import { RECIPES } from '../sim/shop';
import { jobFor } from '../sim/rigs';
import { LIBRARY } from '../sim/shop/library';
import { order, say, shown } from '../sim/shop/say';
import { showMe } from '../sim/shop/known';
import { pageFor } from '../sim/shop/look';
import { along } from '../sim/shop/way';
import { isChoice, luck, ready, start, yes, type Hand, type Knob, type Op, type RecipeId, type Settings } from '../sim/shop/process';
import { SPOTS, type Spot } from '../sim/plan';
import { INK, Panel } from '../vr/panel';
import { COLOR, add, bake, box, canvasTexture, darkMetal, metal, paint, pipe, rod, turned, type Shop } from './kit';
import { Bender, HandStand } from './hand-stand';
import type { RigStation } from './rig-station';
import { LabBench } from './lab-bench';
import { Torch } from './torch';
import { HandRigs, clickWrench } from './hand-rigs';
import { Evacuate, Wrench, type Work } from '../sim/shop/handwork';
import { onBench, PATHS } from './process-models';
import * as Round from './round';

/** Where each part is worked on. The bench stands in the bay the work belongs to. */
export const WHERE: Record<RecipeId, Spot> = { s1Tank: 'structures', downcomer: 'structures', fuelLine: 'structures', interstage: 'structures', press: 'winder', fairing: 'winder', design: 'desk', injector: 'engines', chamber: 'engines', pump: 'engines', valves: 'engines', gasgen: 'engines', s2Engine: 'engines', tvc: 'engines', harness: 'avionics', gnc: 'avionics' };
type Shelf = 'structures' | 'engines' | 'avionics' | 'lab';
const SHELVES: [Shelf, string, [RecipeId, string][]][] = [
  ['structures', 'Structures', [['s1Tank', 'Tanks'], ['downcomer', 'Oxygen line'], ['fuelLine', 'Methane line'], ['press', 'Helium'], ['interstage', 'Interstage'], ['fairing', 'Fairing']]],
  ['engines', 'Engines', [['design', 'Design'], ['injector', 'Injector'], ['chamber', 'Chamber'], ['pump', 'Pump'], ['valves', 'Valve'], ['gasgen', 'Gas gen'], ['s2Engine', 'Engine'], ['tvc', 'Steering']]],
  ['avionics', 'Avionics', [['harness', 'Power and wiring'], ['gnc', 'Guidance and control']]], ['lab', 'Test lab', []],
];
const CIRCLE = 0.105;
/** Inches a minute at the weld for each meter a second your hand moves: about 125 times real time. */
const PACE = 100;
const COLUMNS = 14, ROWS = 3;
interface Trace { op: Op; x: number; y: number; done: Set<string>; time: number; paces: number[]; from: number; last: number; since: number; clock: number; /** Handwheel, degrees clockwise. */ turn: number; /** Bolts in the order pulled, or the socket each plug is in. */ map: number[]; /** A job with rules of its own. */ job?: Work }

/** One bench for all the step-by-step work. Left: drawing, record and library. Right: the steps and their settings. */
export class ProcessStation {
  private readonly root = new THREE.Group();
  private readonly console = new Panel(1000, 860, 0.83);
  private readonly paper = new Panel(880, 860, 0.73);
  private readonly stage = new THREE.Group();
  /** What the part lies on. Out of the way when the bench is used for something else. */
  private readonly blocks = new THREE.Group();
  private readonly tool = new THREE.Group();
  readonly torch: Torch;
  private readonly puddle: THREE.Mesh;
  private readonly smear: THREE.Mesh;
  private readonly marks: THREE.InstancedMesh;
  private readonly flame: THREE.Mesh;
  private shown = '';
  private id: RecipeId = 's1Tank';
  private op: Record<string, string> = {};
  private readonly set: Record<string, Settings> = {};
  private view: 'drawing' | 'record' | 'library' = 'drawing';
  private page = 0;
  private says = '';
  private trace: Trace | null = null;
  private held = false;
  private firing = 0;
  private sure = false;
  private shelf: Shelf = 'structures';
  private readonly lab: LabBench;
  private readonly wheel = new THREE.Group();
  private readonly rim = new THREE.Group();
  private readonly flange = new THREE.Group();
  private readonly heads: THREE.Mesh[] = [];
  private readonly wall = new THREE.Group();
  private readonly home = new THREE.Vector3(0, 1.075, 0.02);
  private readonly stand: HandStand;
  private readonly bender: Bender;
  readonly rigs: HandRigs;
  readonly wrench: THREE.Group;
  private readonly plugs: THREE.Group[] = [];
  private readonly names: THREE.Mesh[] = [];

  /** The office has not cleared this work. */
  onHeld: (id: RecipeId) => void = () => {};
  constructor(private readonly shop: Shop, private readonly machines: RigStation) {
    const g = this.root; shop.scene.add(g); this.settle();
    const body = new THREE.Group(); g.add(body);
    // A steel welding table with a grid of holes, a gas bottle and a power supply.
    box(body, 1.9, 0.05, 0.72, 0, 0.885, 0, metal(), 0.012); for (const x of [-0.85, 0.85]) for (const z of [-0.29, 0.29]) box(body, 0.08, 0.86, 0.08, x, 0.43, z, paint(0x2f5f78, 0.1, 0.36), 0.015); box(body, 1.66, 0.04, 0.5, 0, 0.28, 0, darkMetal(), 0.01);
    for (let i = -8; i <= 8; i++) for (const z of [-0.24, -0.08, 0.08, 0.24]) add(body, new Round.CircleGeometry(0.008, 16).rotateX(-Math.PI / 2), paint(0x14181b, 0, 0.9), i * 0.105, 0.9105, z);
    box(body, 0.34, 0.38, 0.42, -0.5, 0.5, 0, paint(COLOR.orange, 0.1, 0.4), 0.03); box(body, 0.24, 0.1, 0.01, -0.5, 0.58, 0.212, paint(COLOR.dark), 0.004); for (const x of [-0.56, -0.44]) add(body, new Round.CylinderGeometry(0.02, 0.022, 0.02, 32).rotateX(Math.PI / 2), darkMetal(), x, 0.42, 0.22);
    turned(body, [[0.0001, 0], [0.1, 0], [0.105, 0.04], [0.105, 1.12], [0.085, 1.24], [0.032, 1.3], [0.032, 1.38]], paint(0x3b6ea5, 0.2, 0.35), 1.13, 0, -0.1); pipe(body, [[1.13, 1.34, -0.06], [1.05, 1.3, 0.1], [1.0, 1.0, 0.2], [0.9, 0.93, 0.22]], 0.007, paint(COLOR.rubber));
    // V blocks hold whatever is being worked on.
    for (const x of [-0.19, 0.3]) { const body = this.blocks; box(body, 0.05, 0.05, 0.2, x, 0.935, 0.02, darkMetal(), 0.008); for (const s of [-1, 1]) { const arm = box(body, 0.045, 0.02, 0.11, x, 0.985, 0.02 + s * 0.062, darkMetal(), 0.006); arm.rotation.x = -s * 0.8; } }
    bake(body); bake(this.blocks); g.add(this.blocks);
    this.stage.position.copy(this.home); g.add(this.stage);
    // Whatever is on the bench can be picked up and looked at from any side.
    this.stage.userData.target = { kind: 'free', first: 'turn', grab: () => {}, drop: () => {} };
    this.stand = new HandStand(shop, g); this.bender = new Bender(shop, g, (d) => { const w = this.trace; if (w?.op.hand === 'bend') { w.turn = Math.max(w.turn, Math.min(130, w.turn + d)); shop.hands.buzz(null, 0.25, 20); } });

    const t = this.tool; g.add(t);
    pipe(t, [[0, 0, 0.012], [0, 0.006, 0.04], [0.01, 0.03, 0.075], [0.03, 0.06, 0.16]], 0.009, paint(COLOR.dark, 0.1, 0.4)); add(t, new Round.CylinderGeometry(0.007, 0.01, 0.03, 24).rotateX(Math.PI / 2), paint(0xe07a7a, 0, 0.4), 0, 0, 0.02); add(t, new Round.SphereGeometry(0.06, 12, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), 0.01, 0.03, 0.07); bake(t);
    this.puddle = add(g, new Round.SphereGeometry(0.005, 20, 14), new THREE.MeshBasicMaterial({ color: 0xfff2c8, toneMapped: false }));
    this.smear = add(g, new Round.CircleGeometry(0.022, 32), new THREE.MeshBasicMaterial({ color: 0x8fc8ff, transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false })); this.smear.scale.y = 0.45;
    this.marks = new THREE.InstancedMesh(new Round.SphereGeometry(0.0035, 10, 8), new THREE.MeshBasicMaterial({ color: 0xf47b2a }), COLUMNS * ROWS); this.marks.frustumCulled = false; g.add(this.marks);
    this.flame = add(g, new Round.CylinderGeometry(0.03, 0.1, 0.8, 48, 1, true).rotateZ(-Math.PI / 2).translate(0.66, 0, 0), new THREE.MeshBasicMaterial({ map: canvasTexture(4, 256, (c) => { const f = c.createLinearGradient(0, 256, 0, 0); f.addColorStop(0, 'rgba(120,140,255,.85)'); f.addColorStop(0.35, 'rgba(235,120,90,.45)'); f.addColorStop(1, 'rgba(255,140,80,0)'); c.fillStyle = f; c.fillRect(0, 0, 4, 256); }), transparent: true, depthWrite: false, side: THREE.DoubleSide })); this.flame.position.copy(this.stage.position);
    const from = new THREE.Vector2();
    t.userData.target = {
      kind: 'slide', grab: () => { this.held = true; if (this.trace) from.set(this.trace.x, this.trace.op.tig ? this.torch.grab() : this.trace.y); },
      move: (d: THREE.Vector3) => { const w = this.trace, p = PATHS[this.id]; if (!w) return; w.x = THREE.MathUtils.clamp(from.x + d.x, p.from, p.to); if (w.op.tig) this.torch.lift = THREE.MathUtils.clamp(from.y + d.y + d.z, -0.01, 0.12); if (w.op.hand === 'sweep') w.y = THREE.MathUtils.clamp(from.y + d.y, -p.tall / 2, p.tall / 2); },
      drop: () => { this.held = false; },
    };
    shop.hands.touchable.add(t); this.torch = new Torch(shop, g, t);
    this.rigs = new HandRigs(shop, g); this.wrench = clickWrench(shop, (rad, arm) => this.crank(rad, arm)); this.flange.add(this.wrench); this.fixtures(); this.lab = new LabBench(shop, g, this.home);
    this.paper.mesh.position.set(-0.47, 1.72, -0.3); this.paper.mesh.rotation.set(-0.05, 0.16, 0); this.console.mesh.position.set(0.37, 1.72, -0.3); this.console.mesh.rotation.set(-0.05, -0.14, 0);
    for (const p of [this.paper, this.console]) { g.add(p.mesh); shop.hands.touchable.add(p.mesh); }
  }

  /** Things for the hands: a wheel with a needle, a ring of bolts, and a wall of plugs. */
  private fixtures(): void {
    const { shop, wheel, rim, flange, wall } = this, spot = new THREE.Vector3(0, 1.13, 0.1);
    wheel.position.set(0.4, 1.12, 0.16); box(wheel, 0.1, 0.12, 0.05, 0, -0.09, -0.06, paint(COLOR.dark, 0.2, 0.4), 0.01); add(wheel, new Round.CylinderGeometry(0.014, 0.014, 0.07, 24).rotateX(Math.PI / 2), metal(), 0, 0, -0.04);
    add(rim, new Round.TorusGeometry(0.1, 0.0095, 20, 80), darkMetal()); add(rim, new Round.CylinderGeometry(0.024, 0.024, 0.022, 40).rotateX(Math.PI / 2), metal()); for (let i = 0; i < 3; i++) { const b = box(rim, 0.012, 0.09, 0.008, 0, 0, 0, metal(), 0.003); b.position.set(Math.sin(i * 2.094) * 0.056, Math.cos(i * 2.094) * 0.056, 0); b.rotation.z = -i * 2.094; }
    add(rim, new Round.CylinderGeometry(0.0105, 0.0125, 0.045, 28).rotateX(Math.PI / 2), paint(COLOR.orange, 0, 0.4), 0, 0.1, 0.03); add(rim, new Round.CircleGeometry(0.115, 48), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); bake(rim); wheel.add(rim);
    const turn = new THREE.Group(); wheel.add(turn); // stays still, so angles are measured against something fixed
    rim.userData.target = { kind: 'dial', pivot: turn, turn: (rad: number) => { if (this.trace) { this.trace.turn -= (rad * 180) / Math.PI; shop.hands.buzz(rim, 0.08, 15); } } }; shop.hands.touchable.add(rim); this.root.add(wheel);

    flange.position.copy(spot).add(new THREE.Vector3(0, 0.02, -0.02)); add(flange, new Round.CylinderGeometry(0.145, 0.145, 0.03, 80).rotateX(Math.PI / 2), metal()); add(flange, new Round.CylinderGeometry(0.062, 0.062, 0.034, 64).rotateX(Math.PI / 2), paint(0x0f1316, 0.2, 0.8)); add(flange, new Round.TorusGeometry(0.075, 0.004, 12, 72), paint(COLOR.gold, 0.9, 0.3), 0, 0, 0.016); bake(flange);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, m = new THREE.Mesh(new Round.CylinderGeometry(0.019, 0.019, 0.02, 6).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6c757c, metalness: 0.85, roughness: 0.35 })); m.position.set(CIRCLE * Math.sin(a), CIRCLE * Math.cos(a), 0.025); m.castShadow = true; m.userData.target = { kind: 'button', press: () => this.pull(i) }; flange.add(m); this.heads.push(m); shop.hands.touchable.add(m); }
    this.root.add(flange);

    wall.position.copy(spot).add(new THREE.Vector3(0, 0.03, -0.06)); box(wall, 0.72, 0.27, 0.012, 0, 0, 0, paint(0x39434c, 0.6, 0.45), 0.006); for (let i = 0; i < 6; i++) { const x = this.across(i); add(wall, new Round.TorusGeometry(0.024, 0.005, 16, 48), metal(), x, 0.05, 0.008); add(wall, new Round.CircleGeometry(0.022, 40), paint(0x0d1013, 0, 0.9), x, 0.05, 0.0075); for (let k = 0; k < 7; k++) add(wall, new Round.CylinderGeometry(0.0016, 0.0016, 0.008, 8).rotateX(Math.PI / 2), paint(COLOR.gold, 0.9, 0.3), x + (k ? 0.011 * Math.cos(k) : 0), 0.05 + (k ? 0.011 * Math.sin(k) : 0), 0.011); } bake(wall);
    for (let i = 0; i < 6; i++) {
      const p = new THREE.Group(), from = new THREE.Vector3(); rod(p, 0.022, 0.022, 0.045, 0, 0, 0, paint([0xc0392b, 0xc0392b, 0x2f6fc0, 0x3fa45b, 0xe8b13a, 0x8a4fb0][i], 0.1, 0.4)).rotation.y = -Math.PI / 2; add(p, new Round.TorusGeometry(0.0235, 0.003, 12, 40), darkMetal(), 0, 0, 0.012); pipe(p, [[0, 0, 0.045], [0, -0.01, 0.075], [0, -0.06, 0.09]], 0.007, paint(COLOR.rubber, 0, 0.7)); bake(p);
      p.userData.target = { kind: 'slide', grab: () => { from.copy(p.position); if (this.trace) this.trace.map[i] = -1; }, move: (d: THREE.Vector3) => p.position.copy(from).add(d.setZ(0)), drop: () => this.seat(i) }; shop.hands.touchable.add(p); wall.add(p); this.plugs.push(p);
      const label = (x: number, y: number) => { const t = canvasTexture(256, 56, () => {}), m = add(wall, new THREE.PlaneGeometry(0.108, 0.0236), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false }), x, y, 0.0085); this.names.push(m); }; label(this.across(i), 0.1); label(this.across(i), -0.01);
    }
    this.root.add(wall);
  }
  private across(i: number): number { return (i - 2.5) * 0.112; }
  /** Put the wrench on this bolt. */
  private pull(i: number): void { const j = this.trace?.job; if (!(j instanceof Wrench)) return; j.choose(i); this.wrench.position.copy(this.heads[i].position); this.shop.sound.clank(0.05, 0.05); }
  private crank(rad: number, arm: THREE.Object3D): void {
    const j = this.trace?.job; if (!(j instanceof Wrench) || rad <= 0 || j.bolts[j.bolt] < 0) return; const click = j.pull(rad), { sound, hands } = this.shop; this.heads[j.bolt].rotation.z -= rad;
    if (j.bolts[j.bolt] < 0) { sound.clank(0.2, 0.16); hands.buzz(arm, 1, 160); this.shop.news('The bolt snapped. Put in a new one.', true); return; } hands.buzz(arm, 0.06 + j.felt * 0.3, 20); if (click) { sound.beep(1500, 0.05); hands.buzz(arm, 1, 60); }
  }
  private seat(i: number): void {
    const w = this.trace, p = this.plugs[i]; if (!w) return;
    const at = [0, 1, 2, 3, 4, 5].find((s) => Math.hypot(p.position.x - this.across(s), p.position.y - 0.05) < 0.045 && !w.map.includes(s)) ?? -1; w.map[i] = at;
    if (at >= 0) { p.position.set(this.across(at), 0.05, 0.014); this.shop.sound.beep(500, 0.05); } else p.position.set(this.across(i), -0.085, 0.03);
  }
  private relabel(op: Op): void {
    const a = this.article, l = op.ends?.(a?.n ?? {}, (n) => luck(a?.serial ?? 0, n)); if (!l) return;
    this.names.forEach((m, k) => { const words = k % 2 ? l.plugs[k >> 1] : l.sockets[k >> 1], t = (m.material as THREE.MeshBasicMaterial).map!, c = (t.image as HTMLCanvasElement).getContext('2d')!; c.clearRect(0, 0, 256, 56); c.fillStyle = '#f4f7f9'; c.font = '650 34px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(words, 128, 30, 248); t.needsUpdate = true; });
  }

  open(id: RecipeId): void { this.shelf = SHELVES.find(([, , list]) => list.some(([r]) => r === id))![0]; this.id = id; this.view = 'drawing'; this.page = 0; this.says = ''; this.trace = null; this.sure = false; this.firing = 0; this.back(); if (this.settle() && this.shop.at() === 'process') this.shop.travel('process'); }
  /** Where the bench is now. */
  /** The part on the bench. */
  get current(): RecipeId { return this.id; }
  get spot(): readonly [number, number] { return SPOTS[WHERE[this.id]]; }
  /** Move the bench to the bay for this part. True if that is somewhere else. */
  private settle(): boolean { const [x, z] = this.spot, { position: p } = this.root, moved = p.x !== x || p.z !== z; p.set(x, 0, z); this.root.updateMatrixWorld(true); return moved; }
  /** Put the part back in its cradle. */
  private back(): void { this.shop.hands.releaseAll(); this.stage.position.copy(this.home); this.stage.quaternion.identity(); }
  private get away(): boolean { return this.stage.position.distanceTo(this.home) > 0.004 || Math.abs(this.stage.quaternion.w) < 0.9999; }
  private get article() { return this.shop.program.state.work[this.id]; }
  private get chosen(): Op { const { ops } = RECIPES[this.id]; return ops.find((o) => o.id === this.op[this.id]) ?? ops[0]; }
  private settings(op: Op): Settings { return this.set[`${this.id}/${op.id}`] ??= start(op); }
  /** Why the bench is not yours to use right now. */
  private closed(): string | false {
    const { program } = this.shop, p = program.get(this.id), first = program.waitingFor(this.id);
    if (program.broke) return 'The money is gone. The program is closed.';
    if (program.state.onPad) return 'The rocket is on the pad.';
    if (p.status === 'making' && p.maker !== YOU) return `${p.maker} is making this one.`;
    if (p.status === 'inspect') return 'It is waiting for your signature on the board.';
    if (['ready', 'installing', 'installed'].includes(p.status)) return part(this.id).sub ? 'This one is signed off. To change it, inspect it again on the board and send it back.' : 'This one is finished. To change it, take it out and send it back on the board.';
    return first ? `This needs a finished ${part(first).name.toLowerCase()} first.` : false;
  }

  private begin(op: Op): void {
    if (this.closed()) return; if (this.machines.busy) { this.shop.news(`Your part is still on the ${this.machines.rig!.name.toLowerCase()}.`); this.shop.travel('rig'); return; }
    const no = op.blocked?.(this.article?.n ?? {}); if (no) { this.says = no; return; }
    const held = this.shop.program.held(this.id); if (held) { this.shop.news(held, true); this.onHeld(this.id); return; }
    const job = jobFor(this.id, op.id, this.settings(op), this.article?.n ?? {}); if (job) { this.back(); this.machines.open(job.kind, this.id, op.name, job.plan, this.article?.serial ?? this.shop.program.state.seed, job.there, (hand) => { if (hand) this.finish(op, hand); }); return; }
    if (!op.hand) { this.finish(op); return; }
    const p = PATHS[this.id]; this.back(); if (op.hand === 'stack') { const serial = this.article?.serial ?? 1; this.stand.lay(op.pieces!, (n) => luck(serial + (this.article?.log.length ?? 0), n)); }
    if (op.hand === 'plug') { this.relabel(op); this.plugs.forEach((g, i) => g.position.set(this.across(i), -0.085, 0.03)); }
    this.heads.forEach((h) => { h.rotation.z = 0; }); this.trace = { turn: op.hand === 'bend' ? Number(this.article?.n.angle ?? 0) : 0, map: op.hand === 'plug' ? Array(6).fill(-1) : [], op, x: p.from, y: op.hand === 'sweep' ? p.tall / 3 : 0, done: new Set(), time: 0, paces: [], from: p.from, last: p.from, since: 0, clock: performance.now() / 1000 };
    if (op.job) { const a = this.article, job = this.trace.job = op.job(a?.n ?? {}, this.settings(op), (n) => luck(a?.serial ?? this.shop.program.state.seed, n)); this.rigs.begin(op.hand, job); if (job instanceof Wrench) this.pull(0); }
    if (op.tig) this.torch.begin(Number(this.settings(op).amps ?? 35), op.tig); this.says = '';
  }
  private hand(w: Trace): Hand {
    if (w.job) return { cover: 1, pace: 0, steady: 1, map: w.job.map?.(), got: w.job.got() };
    const p = w.paces, mean = p.reduce((a, b) => a + b, 0) / Math.max(1, p.length), spread = Math.sqrt(p.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, p.length));
    if (w.op.hand === 'turn' || w.op.hand === 'plug' || w.op.hand === 'bend') return { cover: 1, pace: 0, steady: 1, turn: w.turn, map: [...w.map] };
    if (w.op.hand === 'stack') return { cover: 1, pace: 0, steady: 1, turn: this.stand.turned, map: this.stand.map };
    return { cover: w.done.size / (w.op.hand === 'weld' ? COLUMNS : COLUMNS * ROWS), pace: mean, steady: mean ? Math.max(0, 1 - spread / mean) : 0 };
  }
  private finish(op: Op, hand?: Hand): void {
    this.trace = null; this.held = false; this.torch.clear(); this.back();
    const r = this.shop.program.step(this.id, op.id, { ...this.settings(op) }, hand);
    if (!r) return;
    this.says = r.saw; this.shop.sound.beep(r.scrap ? 130 : 620, r.scrap ? 0.6 : 0.09);
    if (op.id === 'fire' || op.id === 'burn') { this.firing = 3; this.shop.hands.buzz(null, 1, 400); }
    if (r.scrap) this.shop.news(`${part(this.id).name}: ${r.scrap}`, true);
  }

  update(dt: number, here: boolean): void {
    this.lab.update(dt, here && this.shelf === 'lab');
    if (!here) { if (this.trace) { this.trace = null; this.held = false; } if (this.firing) { this.firing = 0; this.shop.sound.rocket(0); } }
    const n = this.article?.n ?? {}, key = `${this.id}${JSON.stringify(n)}`;
    if (key !== this.shown) {
      this.shown = key;
      this.stage.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); this.stage.clear(); this.stage.add(onBench(this.id, n));
    }
    const w = this.trace, p = PATHS[this.id], base = this.home, how = w?.op.hand, tig = !!w?.op.tig; if (!tig && this.torch.tig) this.torch.clear(); const drawn = how === 'weld' || how === 'sweep';
    this.blocks.visible = this.shelf === 'lab' || !how || drawn || how === 'turn'; this.wheel.visible = how === 'turn'; this.flange.visible = how === 'bolts'; this.wall.visible = how === 'plug'; this.stage.visible = this.shelf !== 'lab' && (!how || drawn || how === 'turn'); this.stand.root.visible = how === 'stack'; this.bender.root.visible = how === 'bend'; w?.job?.tick?.(Math.min(dt, 0.25)); this.rigs.update(w?.job ?? null, dt);
    if (w) this.shop.hands.touchable.delete(this.stage); else this.shop.hands.touchable.add(this.stage);
    if (how === 'stack') this.stand.update(dt); if (w && how === 'bend') this.bender.show(w.turn, w.turn, Number(this.settings(w.op).radius));
    if (w && how === 'turn') { this.rim.rotation.z = (-w.turn * Math.PI) / 180; if (this.id === 'pump') this.stage.rotation.x = (w.turn * Math.PI) / 180; } else if (w) this.stage.rotation.set(0, 0, 0);
    if (w?.job instanceof Wrench) { const j = w.job; this.heads.forEach((h, i) => { h.visible = j.bolts[i] >= 0; (h.material as THREE.MeshStandardMaterial).color.setHex(j.order.includes(i) ? 0xc98a4a : 0x6c757c); }); }
    this.tool.visible = this.marks.visible = drawn; this.puddle.visible = !!w && w.op.hand === 'weld' && this.held && (!tig || !!this.torch.tig?.arc); this.smear.visible = false;
    if (w && drawn) this.follow(w);
    if (w && drawn && this.trace) {
      const weld = w.op.hand === 'weld';
      this.tool.position.set(base.x + w.x, base.y + p.y + w.y, base.z + p.z); this.puddle.position.copy(this.tool.position); if (tig) { this.tool.position.y += this.torch.lift * 0.35; this.tool.position.z += this.torch.lift * 0.6; this.puddle.scale.setScalar(THREE.MathUtils.clamp(this.torch.tig!.puddle / 7, 0.3, 2.2)); }
      if (weld && !tig) this.puddle.scale.setScalar(THREE.MathUtils.clamp(this.warmth(w) / 7, 0.4, 2.2) * (0.92 + Math.random() * 0.16));
      const spot = [p.from + (p.to - p.from) * 0.68, -p.tall * 0.25];
      if (w.op.id === 'light' && yes(n, 'oil') && Math.hypot(w.x - spot[0], w.y - spot[1]) < 0.06) { this.smear.visible = true; this.smear.position.set(base.x + spot[0], base.y + p.y + spot[1], base.z + p.z + 0.004); }
      const m = new THREE.Matrix4();
      for (let i = 0; i < COLUMNS * ROWS; i++) { const [c, r] = [i % COLUMNS, Math.floor(i / COLUMNS)]; if (w.done.has(`${c},${r}`) || (weld && r)) m.makeScale(0, 0, 0); else m.makeTranslation(base.x + p.from + ((c + 0.5) / COLUMNS) * (p.to - p.from), base.y + p.y + (weld ? 0 : (r - 1) * (p.tall / ROWS)), base.z + p.z + 0.002); this.marks.setMatrixAt(i, m); }
      this.marks.instanceMatrix.needsUpdate = true;
    }
    this.flame.visible = this.firing > 0;
    if (this.firing > 0) { this.firing = Math.max(0, this.firing - dt); this.flame.scale.set(0.9 + Math.random() * 0.2, 1, 1); this.shop.sound.rocket(this.firing ? 0.5 : 0); }
    if (here || !this.console.painted) this.draw();
  }
  private warmth(w: Trace): number { return Number(this.settings(w.op).amps ?? 35) / Math.max(0.5, w.paces.slice(-2).reduce((a, b) => a + b, 0) / Math.max(1, Math.min(2, w.paces.length))); }
  /** Watch the hand: which parts of the path it has been over, and how fast. */
  private follow(w: Trace): void {
    // The real clock, not the frame's: a slow computer must not make a steady hand look fast.
    const now = performance.now() / 1000, dt = now - w.clock; w.clock = now;
    if (w.op.tig) { const p = PATHS[this.id], long = p.to - p.from, b = this.home, start = new THREE.Vector3(b.x + p.from, b.y + p.y, b.z + p.z), x = (w.x - p.from) / long; w.done.clear(); for (let c = 0; c < COLUMNS; c++) if (this.torch.tig!.bead.heat[Math.floor(((c + 0.5) / COLUMNS) * this.torch.tig!.bead.heat.length)]) w.done.add(`${c},0`); this.torch.step(dt, x, this.held, start.clone().setX(b.x + w.x), start, long, PACE); return; }
    if (!this.held) return;
    const p = PATHS[this.id], column = (x: number) => Math.min(COLUMNS - 1, Math.floor(((x - p.from) / (p.to - p.from)) * COLUMNS)), row = w.op.hand === 'weld' ? 0 : THREE.MathUtils.clamp(Math.round((w.y / p.tall) * ROWS) + 1, 0, ROWS - 1);
    if (w.op.hand === 'weld' && !w.done.size && w.x - p.from < 0.004) { w.last = w.from = w.x; return; } // the arc is lit but has not moved off
    for (let c = Math.min(column(w.last), column(w.x)); c <= Math.max(column(w.last), column(w.x)); c++) w.done.add(`${c},${row}`);
    w.last = w.x; w.since += dt;
    if (w.op.hand === 'weld') this.shop.hands.buzz(this.tool, 0.12, 25);
    if (w.since >= 0.35) { w.paces.push((Math.abs(w.x - w.from) / w.since) * PACE); w.from = w.x; w.since = 0; }
    const h = this.hand(w);
    if (w.op.hand === 'weld' ? w.x >= p.to - 0.003 : h.cover >= 1) { if (!w.paces.length) w.paces.push((Math.abs(w.x - w.from) / Math.max(dt, w.since)) * PACE); this.finish(w.op, this.hand(w)); }
  }

  private tabs(s: Panel): void {
    SHELVES.forEach(([id, label, list], i) => s.button(label, 20 + i * 241, 12, 235, 44, () => { if (id === 'lab') { this.shelf = 'lab'; this.trace = null; this.held = false; } else this.open(list[0][0]); }, this.shelf === id));
    const list = SHELVES.find(([id]) => id === this.shelf)![2], wide = 962 / Math.max(1, list.length); list.forEach(([id, label], i) => s.button(label, 20 + i * wide, 62, wide - 6, 44, () => this.open(id), this.id === id));
  }
  private draw(): void {
    if (this.shelf === 'lab') { this.lab.draw(this.console, this.paper, (s) => this.tabs(s)); return; }
    const { program, news } = this.shop, a = this.article, recipe = RECIPES[this.id], op = this.chosen, set = this.settings(op), closed = this.closed(), w = this.trace, live = w && this.hand(w);
    this.console.draw(JSON.stringify([this.id, op.id, set, closed, a?.log.length, a?.scrapped, this.says, this.sure, w && [w.paces.length, w.done.size, this.held, w.turn.toFixed(1), this.torch.key, w.map.join(), live?.map?.join(), live?.turn, this.stand.inHand, w.job?.rows(), w.job?.buttons?.().map((b) => [b[0], !!b[1], b[2]]), w.job?.strip && Math.floor(performance.now() / 120)], program.broke, this.away]), (s) => {
      this.tabs(s);
      const groups = [...new Set(recipe.ops.map((o) => o.group))], wide = 960 / groups.length;
      if (groups.length > 1) groups.forEach((g, i) => s.button(g, 20 + i * wide, 116, wide - 7, 40, w ? null : () => { this.op[this.id] = recipe.ops.find((o) => o.group === g)!.id; this.says = ''; }, g === op.group));
      recipe.ops.filter((o) => o.group === op.group).forEach((o, i) => { s.button('', 20, 166 + i * 54, 340, 48, w ? null : () => { this.op[this.id] = o.id; this.says = ''; }, o === op); const did = !a?.scrapped && a?.log.some((e) => e.op === o.id); s.text(o.name, 36, 191 + i * 54, 24, o === op ? '#1c1208' : did ? INK.dim : INK.text, did ? 280 : 310, 'left', true); if (did) s.text('✓', 344, 191 + i * 54, 24, o === op ? '#1c1208' : INK.good, 24, 'center', true); });

      const x = 380, right = 600; s.box(x, 166, right, 538, INK.card); s.text(op.name, x + 22, 196, 32, INK.text, right - 44, 'left', true);
      let y = 222;
      if (closed) s.wrap(closed, x + 22, y + 15, 26, right - 44, INK.dim);
      else if (a?.scrapped) { y = s.wrap('Scrap.', x + 22, y + 15, 32, right - 44, INK.bad); s.wrap(this.says === a.scrapped ? this.says : `${this.says} ${a.scrapped}`.trim(), x + 22, y + 8, 25, right - 44); }
      else if (w?.op.tig && this.torch.tig) this.torch.draw(s, x + 22, 222, right - 44, () => { if (this.torch.tig!.started) this.finish(w.op, this.torch.result()); else { this.trace = null; this.back(); } });
      else if (w?.job) this.busy(s, w.job, x, right, w.op);
      else if (w && live) {
        s.wrap({ weld: ['wind', 'trim'].includes(w.op.id) ? 'Take the tool and draw it along the part, left to right, at an even speed.' : 'Take the torch and draw it along the joint, left to right. Let go to stop the arc.', sweep: 'Take the tool and work over all the orange marks.', turn: 'Turn the wheel in front of you and watch the reading. Lock it when you like what you see.', plug: 'Take each plug and push it into a socket.', stack: 'Set each piece on the stand, bottom one first. It goes on either way up.', bend: 'Lift the orange lever. The tube follows, and does not come back.' }[w.op.hand as 'turn'], x + 22, y + 15, 25, right - 44);
        const row = (label: string, value: string, i: number) => { s.text(label, x + 22, 330 + i * 60, 26, INK.dim); s.text(value, x + right - 22, 330 + i * 60, 34, '#7dffb0', 330, 'right', true); };
        if (w.op.hand === 'turn') { row('Reading', w.op.feel!(a?.n ?? {}, set, w.turn, (n) => luck(a?.serial ?? 0, n)), 0); row('Wheel', `${(w.turn / 360).toFixed(2)} turns`, 1); }
        else if (w.op.hand === 'plug') row('Connected', `${w.map.filter((m) => m >= 0).length} of 6`, 0);
        else if (w.op.hand === 'bend') row('Lever', `${w.turn.toFixed(1)}°`, 0);
        else if (w.op.hand === 'stack') { row('In your hand', this.stand.inHand || 'Nothing', 0); row('On the stand', `${this.stand.map.length} of ${w.op.pieces!.length}`, 1); s.wrap('Mouse: drag to move, Shift-drag to turn, wheel to bring it closer. Headset: just turn your hand.', x + 22, 470, 22, right - 44, INK.dim); }
        else row('Covered', `${Math.round(live.cover * 100)} %`, 0);
        if (w.op.hand === 'weld' && (w.op.gauge || set.amps === undefined)) { const [label, reading] = w.op.gauge?.(set, w.paces.at(-1) ?? 0) ?? ['Tool', '–']; row('Speed', `${(w.paces.at(-1) ?? 0).toFixed(1)} in/min`, 1); row(label, reading, 2); }
        else if (w.op.hand === 'weld') { row('Speed', `${(w.paces.at(-1) ?? 0).toFixed(1)} in/min`, 1); row('Puddle', !w.paces.length || !this.held ? '–' : `${(0.025 * this.warmth(w) ** 0.8).toFixed(2)} in wide`, 2); }
        s.button(w.op.hand === 'turn' ? 'Lock it here' : w.op.hand === 'bend' ? 'Let go, and measure' : w.op.hand === 'plug' || w.op.hand === 'stack' ? 'Done' : 'Stop here', x + 22, 620, 260, 64, () => this.finish(w.op, this.hand(w)));
      } else {
        op.knobs.forEach((k) => { this.knob(s, k, set, x + 22, y, right - 44); y += op.knobs.length > 4 ? 73 : isChoice(k) ? 80 : 84; });
        if (!op.knobs.length) s.text(op.hand ? 'Done by hand.' : 'Nothing to set.', x + 22, y + 15, 25, INK.dim);
        const page = pageFor(this.id, op.id); s.button('Look it up', x + 22, 582, 170, 46, page < 0 ? null : () => { this.view = 'library'; this.page = page; }); s.button('Stuck? Show me', x + 200, 582, 220, 46, () => { const got = showMe(this.id, op.id, a); Object.assign(set, got.set); this.says = `Ada: ${got.says}${got.set && got.says.length + op.tip.length < 180 ? ` Why: ${op.tip}` : ''}`; });
        s.text(`${isTest(op.id) ? 'Test' : 'Work'}, ${dollars(fee(op.id))}`, x + right - 22, 606, 21, INK.dim, 130, 'right');
        s.button(op.hand && jobFor(this.id, op.id, set, {}) ? 'Take it to the machine' : op.hand ? { weld: op.tig ? 'Take the torch' : 'Pick up the tool', sweep: 'Pick up the tool', turn: 'Take the wheel', bolts: 'Take the wrench', plug: 'Take the plugs', stack: 'Clear the stand', bend: 'Take the lever', press: 'Take the lever', watch: 'Connect it up', tap: 'Take the hammer', springs: 'Open the box', steer: 'Take the stick' }[op.hand] : 'Do it', x + 22, 634, right - 44, 60, ready(op, set) ? () => this.begin(op) : null, true);
      }
      s.box(20, 716, 960, 72, '#0b1218');
      const words = a?.scrapped ? 'The parts bin is that way.' : this.says || (closed || w ? '' : `Ada: ${op.tip}`), long = words.length > 86; s.wrap(words, 38, words.length > 190 ? 730 : long ? 738 : 752, words.length > 190 ? 17 : long ? 21 : 24, 925, this.says ? '#dfe9ef' : INK.dim);
      s.button(this.sure ? 'Press again to scrap it' : a?.scrapped ? 'Start another' : 'Scrap it, start over', 20, 798, 330, 52, a && !closed && !w ? () => { if (!this.sure && !a.scrapped) { this.sure = true; return; } this.sure = false; this.says = ''; program.scrap(this.id); } : null, !!a?.scrapped);
      if (this.id === 'design' && a && !a.scrapped && !closed && !w) s.button('Set it all', 572, 798, 140, 52, () => { for (const [op, k] of Object.entries(DESIGN)) Object.assign(this.settings(recipe.ops.find((q) => q.id === op)!), k); this.says = 'Every dial now has a setting that works. Go down the list on the left and press Do it on each, then Run the numbers.'; });
      s.button('What next?', 362, 798, 200, 52, !a?.scrapped && !closed && !w ? () => { const to = along(this.id, a?.log ?? []).find((q) => !q.done)?.op; if (to) this.op[this.id] = to; this.says = to ? '' : 'Ada: You have done everything I would do. Whether you did it right, the hardware will tell you.'; } : null);
      if (this.away && !w) s.button('Put it back', 572, 798, 140, 52, () => this.back());
      s.button('Hand it in', 720, 798, 260, 52, a && !a.scrapped && !closed && !w ? () => { const no = program.handIn(this.id); if (no) { this.says = no; return; } this.says = ''; this.shop.sound.beep(880); news(`${part(this.id).name} handed in. Sign for it on the board. The crew can copy it now.`); } : null);
    });

    const pages = this.view === 'library' ? LIBRARY[this.id].length : this.view === 'record' ? Math.max(1, Math.ceil((a?.log.length ?? 0) / 7)) : 1; this.page = Math.min(this.page, pages - 1);
    this.paper.draw(JSON.stringify([this.id, this.view, this.page, a?.serial, a?.log.length, program.get('design').carry]), (s) => {
      s.box(12, 84, 856, 700, '#f3efe4');
      ([['drawing', 'Drawing'], ['record', 'Work record'], ['library', 'Library']] as const).forEach(([v, label], i) => s.button(label, 12 + i * 288, 16, 280, 56, () => { this.view = v; this.page = v === 'record' ? Infinity : 0; }, this.view === v));
      const dark = '#1d2a33', soft = '#5d6a70'; let y = 128;
      if (this.view === 'drawing') {
        s.text(recipe.drawing[0], 40, y, 32, dark, 800, 'left', true); y += 58;
        for (const line of recipe.drawing.slice(1)) { s.dot(48, y, 4, soft); y = s.wrap(line, 66, y, 26, 760, dark) + 8; }
        const c = program.get('design').carry;
        if (this.id === 'pump' && c) y = s.wrap(`Design sheet: chamber ${c.pc} bar, injector drop ${c.drop}%, cooling jacket ${(program.get('design').measured.jacket ?? 0).toFixed(1)} bar.`, 40, y + 14, 26, 800, dark);
        if ((this.id === 'injector' || this.id === 'chamber') && c) { y += 8; s.path([[40, y - 14], [840, y - 14]], '#b9b29d', 2); y = s.wrap(this.id === 'injector' ? `Design sheet: chamber ${c.pc} bar, injector drop ${c.drop}%, that is ${(c.pc * c.drop / 100).toFixed(2)} bar. Oxygen ${this.lox().toFixed(2)} kg/s through 37 holes.` : `Design sheet: ${c.count} channels, ${c.width} mm wide, ${c.depth} mm deep. Wall under them ${c.wall.toFixed(2)} mm.`, 40, y + 14, 26, 800, dark); }
      } else if (this.view === 'library') {
        const p = LIBRARY[this.id][this.page]; s.text(p.title, 40, y, 34, dark, 800, 'left', true); y = s.wrap(p.source, 40, y + 44, 21, 800, p.source.startsWith('Shop') ? '#a14a12' : '#2b6385') + 14;
        for (const line of p.says) { s.dot(48, y, 4, soft); y = s.wrap(line, 66, y, 26, 760, dark) + 14; }
      } else {
        s.text(a ? `Serial ${String(a.serial % 10000).padStart(4, '0')}` : 'Blank', 40, y, 32, dark, 800, 'left', true); y += 48;
        a?.log.slice(this.page * 7, this.page * 7 + 7).forEach((e, i) => { s.text(`${this.page * 7 + i + 1}. ${e.name}`, 40, y, 24, dark, 340, 'left', true); s.text(e.set, 390, y, 20, soft, 450); s.text(e.saw, 66, y + 30, 21, dark, 780); y += 82; });
      }
      s.button('Back', 12, 798, 200, 52, this.page > 0 ? () => { this.page--; } : null); s.text(`${this.page + 1} of ${pages}`, 440, 824, 26, INK.dim, 300, 'center'); s.button('Next', 668, 798, 200, 52, this.page < pages - 1 ? () => { this.page++; } : null);
    });
  }
  /** The screen while a job of many moves is going on. */
  private busy(s: Panel, job: Work, x: number, right: number, op: Op): void {
    let y = s.wrap(job.ask, x + 22, 234, 21, right - 44) + 6; for (const [label, value] of job.rows()) { s.text(label, x + 22, y + 10, 22, INK.dim); s.text(value, x + right - 22, y + 10, 27, '#7dffb0', 330, 'right', true); y += 32; }
    const strip = job.strip?.(), foot = 548; if (strip) {
      const top = y + 20, tall = foot - 14 - top, wide = right - 44, first = strip.span > 4 && strip.points.length ? Math.max(0, strip.points.at(-1)![0] - strip.span) : 0, up = (v: number) => { const at = strip.log ? (Math.log10(Math.max(strip.low, v)) - Math.log10(strip.low)) / (Math.log10(strip.high) - Math.log10(strip.low)) : (v - strip.low) / (strip.high - strip.low); return top + tall * (1 - Math.min(1, Math.max(0, at))); };
      s.text(strip.name, x + 22, y + 8, 19, INK.dim, wide); s.box(x + 22, top, wide, tall, '#0b1218'); const line = (p: [number, number][], c: string, w: number) => { const q = p.filter(([t]) => t >= first && t - first <= strip.span).map(([t, v]): [number, number] => [x + 22 + ((t - first) / strip.span) * wide, up(v)]); if (q.length > 1) s.path(q, c, w); }; if (strip.goal) line(strip.goal, '#8fa3b0', 2); line(strip.points, '#7dffb0', 3);
    }
    const b = job.buttons?.() ?? [], each = (right - 44 + 8) / Math.max(1, b.length); b.forEach(([label, press, lit], i) => s.button(label, x + 22 + i * each, 560, each - 8, 52, press, !!lit)); s.button(job instanceof Evacuate ? 'Pinch it off here' : 'Done', x + 22, 628, 260, 62, () => this.finish(op, this.hand(this.trace!))); s.button('Leave it', x + right - 202, 628, 180, 62, () => { this.trace = null; });
  }
  private lox(): number { const d = this.shop.program.get('design'), m = d.measured, mr = d.carry!.mr; return ((m.thrust * 1000) / (m.isp * 9.80665)) * (mr / (1 + mr)); }

  private knob(s: Panel, k: Knob, set: Settings, x: number, y: number, w: number): void { drawKnob(s, k, set, x, y, w, this.article?.serial ?? this.shop.program.state.seed); }
}
/** One setting on a screen: a list to step through, or a slider with a readout. */
export function drawKnob(s: Panel, k: Knob, set: Record<string, string | number>, x: number, y: number, w: number, serial = 0): void {
    s.text(k.label, x, y + 14, 23, INK.dim);
    if (isChoice(k)) {
      const list = order(k, serial), i = list.indexOf(String(set[k.id])), go = (d: number) => () => { set[k.id] = list[i < 0 ? (d > 0 ? 0 : list.length - 1) : (i + d + list.length) % list.length]; };
      s.button('‹', x, y + 29, 56, 44, go(-1)); s.box(x + 64, y + 29, w - 128, 44, '#0b1218'); s.text(i < 0 ? `${list.length} ways. Pick one` : say(k, list[i]), x + w / 2, y + 54, 24, i < 0 ? INK.dim : INK.text, w - 150, 'center', true); s.button('›', x + w - 56, y + 29, 56, 44, go(1));
      return;
    }
    const v = Number(set[k.id]), put = (to: number) => { set[k.id] = Number(Math.min(k.max, Math.max(k.min, k.min + Math.round((to - k.min) / k.step) * k.step)).toFixed(6)); };
    s.text(shown(k, v), x + w, y + 14, 27, '#7dffb0', 300, 'right', true);
    s.button('−', x, y + 31, 56, 46, () => put(v - k.step)); s.slider(x + 84, y + 31, w - 168, 46, (v - k.min) / (k.max - k.min), (at) => put(k.min + at * (k.max - k.min))); s.button('+', x + w - 56, y + 31, 56, 46, () => put(v + k.step));
}
