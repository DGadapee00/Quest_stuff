import * as THREE from 'three';
import { AISLE, BAYS, CELLS, DOCK, DOOR, HALL, SPOTS, doorOf, type Bay, type BayId } from '../sim/plan';
import type { Department } from '../sim/catalog';
import { ultra } from './grade';
import { glowAt, hang, shafts } from './lamps';
import { worn } from './surface';
import { bolts, stick } from './sticker';
import { chamber, drafting, drum, lift, meeting, plotter, power, reflow, scope, shelves, turntable, washer } from './fittings';
import { COLOR, add, bake, box, canvasTexture, darkMetal, metal, paint, pipe, sign, turned } from './kit';
import * as Round from './round';

const ROOM = 4.2; // ceiling of the rooms along the sides
export const RAIL = 10.6; // height of the crane rails
/** Which bays are dressed how. Floors you could tell apart with your eyes on your shoes. */
const FLOOR: Record<BayId, number> = { stores: 0x6f7472, machining: 0x5f6b6f, printing: 0xb4bcbd, heat: 0x67635e, engines: 0xb9c1c3, lifts: 0x66727a, composites: 0xb3b3aa, proof: 0x596064, booth: 0x79807e, avionics: 0x8fa6b5, design: 0x47535e, control: 0x2f3942, tanks: 0x747d80, high: 0x838d90 };

/** A plain box, for things nobody holds. */
const slab = (p: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => add(p, new THREE.BoxGeometry(w, h, d), m, x, y, z);
const flat = (p: THREE.Object3D, w: number, d: number, x: number, z: number, m: THREE.Material, y = 0.004) => { const f = add(p, new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m, x, y, z); f.castShadow = false; return f; };
const tube = (p: THREE.Object3D, r: number, h: number, x: number, y: number, z: number, m: THREE.Material, sides = 20) => add(p, new Round.CylinderGeometry(r, r, h, sides), m, x, y, z);
const PALE = () => paint(0xa9adab, 0.05, 0.42), YELLOW = () => paint(0xd8960f, 0.08, 0.42), RED = () => paint(0x9c2620, 0.1, 0.38), BLUE = () => paint(0x23495d, 0.15, 0.38), WOOD = () => paint(0x7d5a36, 0, 0.8), CARD = () => paint(0x94714a, 0, 0.88), BLACK = () => paint(COLOR.rubber, 0, 0.7);
const glow = new Map<number, THREE.MeshBasicMaterial>();
/** A lamp face. `strong` is how far past white it goes, for reflections and glare. */
const lit = (c: number, strong = 1) => { const key = c * 64 + strong; let m = glow.get(key); if (!m) { glow.set(key, m = new THREE.MeshBasicMaterial({ color: c })); m.color.multiplyScalar(strong); } return m; };
const WARM = 0xffd9a0, WHITE = 0xe9f2ff, CYAN = 0x35d6ff, AMBER = 0xff6a1f, MOON = 0x6f9dff;

const hazardTall = () => new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.2, map: canvasTexture(64, 128, (c) => { c.fillStyle = '#c98a10'; c.fillRect(0, 0, 64, 128); c.fillStyle = '#14171a'; for (let y = -64; y < 192; y += 64) { c.beginPath(); c.moveTo(0, y + 48); c.lineTo(64, y); c.lineTo(64, y + 32); c.lineTo(0, y + 80); c.fill(); } }, [1, 7]) });
/** The building: the shell, the bays, and everything in them that stays put. */
/** What is stenciled on the floor in front of each. */
const TITLE: Record<string, string> = { jet: 'WATER JET', spinner: 'DOME SPINNER', stirrer: 'STIR WELDER', brake: 'PRESS BRAKE', roll: 'PLATE ROLLS', scanner: 'ULTRASONIC SCANNER', plater: 'NICKEL BATH', structures: 'TANK BENCH', saw: 'BAND SAW', puller: 'TENSILE TESTER', slots: 'SLOT MILL', eroder: 'SPARK DRILL', printer: 'POWDER PRINTER', furnace: 'VACUUM FURNACE', press: 'BEARING PRESS', bender: 'TUBE BENDER', sniffer: 'LEAK DETECTOR', engines: 'ENGINE BENCH', balancer: 'BALANCING', pit: 'SPIN PIT', flow: 'FLOW BENCH', winder: 'COMPOSITES BENCH', tow: 'FILAMENT WINDER', hydro: 'PROOF STAND', xray: 'X-RAY', shaker: 'SHAKER', booth: 'FOAM BOOTH', crimper: 'CRIMPING', bench: 'ELECTRONICS', avionics: 'AVIONICS BENCH' };

export class Facility {
  readonly root = new THREE.Group();
  /** One group for each bay, so what is behind a wall need not be drawn. */
  readonly rooms = {} as Record<BayId, THREE.Group>;
  /** Things that drive about. Kept apart, so that where they start is not taken for a wall. */ readonly moving = new THREE.Group();
  private readonly turns: ((t: number, dt: number, eye: THREE.Vector3) => void)[] = []; private clock = 0;
  /** Cutters on the crew's machines. */
  readonly spinners: Record<Department, THREE.Object3D>;
  private readonly shade: THREE.MeshBasicMaterial;
  private readonly pane = new THREE.MeshStandardMaterial({ color: 0xcfe6ee, transparent: true, opacity: 0.13, roughness: 0.05, metalness: 0.2, depthWrite: false });
  private readonly wire: THREE.MeshBasicMaterial;
  private readonly edge = worn(0xc48a14, 0.5);

  constructor() {
    this.shade = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvasTexture(128, 128, (c) => { const f = c.createRadialGradient(64, 64, 8, 64, 64, 64); f.addColorStop(0, 'rgba(10,14,18,.62)'); f.addColorStop(0.55, 'rgba(10,14,18,.36)'); f.addColorStop(1, 'rgba(10,14,18,0)'); c.fillStyle = f; c.fillRect(0, 0, 128, 128); }) });
    this.wire = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, alphaTest: 0.4, map: canvasTexture(64, 64, (c) => { c.strokeStyle = '#d9b23a'; c.lineWidth = 5; c.strokeRect(0, 0, 64, 64); }, [40, 20]) });
    this.shell();
    for (const b of BAYS) { const g = this.rooms[b.id] = new THREE.Group(); this.root.add(g); this.bay(b, g); }
    const r = this.rooms; this.stores(r.stores); this.machining(r.machining); this.printing(r.printing); this.heat(r.heat); this.engines(r.engines); this.lifts(r.lifts); this.composites(r.composites); this.proof(r.proof); this.booth(r.booth); this.avionics(r.avionics); this.design(r.design); this.control(r.control); this.tanks(r.tanks); this.high(r.high);
    this.fit(r); this.places(); for (const g of [this.cart()]) this.moving.add(g);
    this.spinners = { structures: this.gantry(r.tanks, ...CELLS.structures, 1.7), engines: this.gantry(r.machining, ...CELLS.engines, 1), avionics: this.placer(r.avionics, ...CELLS.avionics) };
    // It throws no sharp shadows of its own: soft ones are painted on the floor instead.
    for (const g of Object.values(r)) bake(g, false);
  }

  /** Equipment that runs by itself, along the walls and out of the way. */
  private fit(r: Record<BayId, THREE.Group>): void {
    const N = Math.PI, E = Math.PI / 2, W = -Math.PI / 2, run = (...all: ((t: number, dt: number) => void)[][]) => { for (const set of all) this.turns.push(...set); };
    const a = r.avionics; run(reflow(a, -19.3, 18.7, E), chamber(a, -12.95, 22.3, N), scope(a, -5.55, 13.7, W), scope(a, -7.7, 11.65)); shelves(a, -19.7, 14.2, E, 2.4, false); for (const [w, d, x, z] of [[1.1, 2.8, -19.3, 18.7], [1.4, 1.2, -12.95, 22.3], [0.9, 1.6, -5.55, 13.7], [1.6, 0.9, -7.7, 11.65]]) this.under(a, w, d, x, z);
    const d = r.design; run(plotter(d, 2.9, 11.9)); shelves(d, -4.72, 19.1, E, 2.4, true); drafting(d, -3.7, 12.4); meeting(d, -2.9, 18.5, (g, x, z) => this.chair(g, x, z)); this.under(d, 2, 2, -2.9, 18.5); this.under(d, 1.8, 0.9, 2.9, 11.9); this.under(d, 1.5, 1, -3.7, 12.4);
    const e = r.engines; run(turntable(e, -4.1, -21.4), washer(e, 3.75, -12, N)); shelves(e, 7.72, -17.4, W, 3, false); shelves(e, -7.72, -13.6, E, 2.4, false); this.under(e, 1.6, 1.6, -4.1, -21.4); this.under(e, 2.6, 1, 3.75, -12);
    const l = r.lifts; run(lift(l, 9.6, -14, 0, (p, x, y, z, s) => this.bell(p, x, y, z, s)), power(l, 14.2, -18.6, W)); this.under(l, 1.7, 1.7, 9.6, -14); this.under(l, 0.9, 1.6, 14.2, -18.6);
    const h = r.high; run(power(h, -5.2, -6.5)); drum(h, 1.4, -6.5, 0xd96f2a); drum(h, 2.6, -6.5, 0x2f6fa8); drum(h, -2.4, -6.5, 0x15191c); this.under(h, 1.6, 0.9, -5.2, -6.5); for (const x of [1.4, 2.6, -2.4]) this.under(h, 0.9, 0.9, x, -6.5);
  }

  /** A soft dark patch where something stands. */
  private under(g: THREE.Object3D, w: number, d: number, x: number, z: number): void { if (ultra) return; const f = add(g, new THREE.PlaneGeometry(w * 1.5, d * 1.6).rotateX(-Math.PI / 2), this.shade, x, 0.012, z); f.renderOrder = 1; }

  private shell(): void {
    const g = new THREE.Group(); this.root.add(g); const { x0, x1, z0, z1, high } = HALL, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2;
    flat(g, w, d, cx, 0, worn(ultra ? 0x858784 : 0x2a2e31, ultra ? 0.34 : 0.28), 0);
    const ribs = (repeat: number) => new THREE.MeshStandardMaterial({ color: ultra ? 0xa3adb2 : 0x6b7880, roughness: 0.5, metalness: ultra ? 0.05 : 0.25, side: THREE.DoubleSide, map: canvasTexture(256, 512, (c) => { const f = c.createLinearGradient(0, 0, 256, 0); for (const [t, s] of [[0, '#aeb8bd'], [0.12, '#e2e6e6'], [0.45, '#dbe1e2'], [0.55, '#c9cfd2'], [0.68, '#cfd6d8'], [1, '#aeb8bd']] as const) f.addColorStop(t, s); c.fillStyle = f; c.fillRect(0, 0, 256, 512); const v = c.createLinearGradient(0, 0, 0, 512); v.addColorStop(0, 'rgba(20,30,38,.24)'); v.addColorStop(0.35, 'rgba(20,30,38,0)'); v.addColorStop(0.9, 'rgba(20,30,38,0)'); v.addColorStop(1, 'rgba(20,30,38,.28)'); c.fillStyle = v; c.fillRect(0, 0, 256, 512); }, [repeat, 1]) });
    const wall = (len: number, h: number, x: number, y: number, z: number, turn: number) => { const m = add(g, new THREE.PlaneGeometry(len, h), ribs(len / 0.6), x, y, z); m.rotation.y = turn; m.castShadow = false; };
    wall(w, high, cx, high / 2, z0, 0); wall(w, high, cx, high / 2, z1, Math.PI); wall(d, high, x0, high / 2, 0, Math.PI / 2);
    // The big door, with its panels run up and to the sides.
    const half = 4.6, up = 9; for (const s of [-1, 1]) wall(z1 - half, high, x1, high / 2, s * (half + (z1 - half) / 2), -Math.PI / 2); wall(half * 2, high - up, x1, up + (high - up) / 2, 0, -Math.PI / 2);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) slab(g, 0.12, up, 1.7, x1 - 0.25 - i * 0.14, up / 2, s * (half + 1.1 + i * 1.5), paint(0x6f8fa3, 0.2, 0.45)); slab(g, 0.5, 0.5, 20, x1 - 0.35, up + 0.3, 0, darkMetal());
    slab(g, w, 1.2, 0.08, cx, 0.6, z0 + 0.05, paint(0x2c4756, 0.1, 0.5)); slab(g, w, 1.2, 0.08, cx, 0.6, z1 - 0.05, paint(0x2c4756, 0.1, 0.5)); slab(g, 0.08, 1.2, d, x0 + 0.05, 0.6, 0, paint(0x2c4756, 0.1, 0.5));
    for (const s of [-1, 1]) { const f = add(g, new THREE.PlaneGeometry(0.7, 8.6), hazardTall(), x1 - 0.07, 4.4, s * (half + 0.42)); f.rotation.y = -Math.PI / 2; slab(g, 0.06, 7, 0.06, x1 - 0.1, 4.6, s * (half + 0.86), lit(AMBER, 3)); hang(x1 - 1, 4.6, s * (half + 0.9), AMBER, 9, 9, 0); glowAt(this.root, x1 - 0.2, 4.6, s * (half + 0.86), 7, AMBER, 0.16); }
    // A long band of windows high on both sides.
    const hazard = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.2, map: canvasTexture(128, 256, (c) => { c.fillStyle = '#c98a10'; c.fillRect(0, 0, 128, 256); c.fillStyle = '#14171a'; for (let y = -128; y < 384; y += 86) { c.beginPath(); c.moveTo(0, y + 64); c.lineTo(128, y); c.lineTo(128, y + 43); c.lineTo(0, y + 107); c.fill(); } for (let i = 0; i < 260; i++) { c.fillStyle = Math.random() > 0.5 ? 'rgba(58,54,50,.8)' : 'rgba(20,18,16,.35)'; const s = Math.random() * 7; c.fillRect(Math.random() * 128, 256 - Math.random() ** 2 * 256, s * 1.6, s); } }) });
    const day = lit(0x3f5f96, 0.55); for (let x = x0 + 4; x < x1 - 2; x += 12) hang(x, 12.6, z0 + 1.2, MOON, 16, 11, 0.2); for (let x = x0 + 4; x < x1 - 2; x += 6) for (const z of [z0 + 0.06, z1 - 0.06]) { slab(g, 4.6, 2.6, 0.06, x, 13.6, z, darkMetal()); for (const k of [-1.12, 1.12]) for (const j of [-0.6, 0.6]) { const p = add(g, new THREE.PlaneGeometry(2.1, 1.1), day, x + k, 13.6 + j, z + (z < 0 ? 0.04 : -0.04)); if (z > 0) p.rotation.y = Math.PI; } }
    const roof = add(g, new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: ultra ? 0xa9adab : 0x2a3034, roughness: 0.85, side: THREE.DoubleSide }), cx, high, 0); roof.castShadow = false;
    // Steel: columns, crane rails, roof trusses.
    const steel = paint(ultra ? 0x77828a : 0x434d54, ultra ? 0.1 : 0.45, 0.45), beam = YELLOW(); for (let x = -58; x <= 14; x += 8) {
      for (const z of [-7.75, 7.75]) if (Math.abs(x - AISLE.cross) > 2.6) { slab(g, 0.36, high, 0.05, x, high / 2, z - 0.16, steel); slab(g, 0.36, high, 0.05, x, high / 2, z + 0.16, steel); slab(g, 0.05, high, 0.3, x, high / 2, z, steel); slab(g, 0.44, 1.1, 0.44, x, 0.55, z, beam); const s = z < 0 ? -1 : 1; box(g, 0.6, 0.03, 0.6, x, 0.015, z, darkMetal(), 0.004); bolts(g, [[x - 0.25, 0.03, z - 0.25], [x + 0.25, 0.03, z - 0.25], [x - 0.25, 0.03, z + 0.25], [x + 0.25, 0.03, z + 0.25]], 0.02, 'y'); stick(g, 'stripe', 0.44, x, 1.02, z + s * 0.222, s < 0 ? Math.PI : 0); stick(g, 'stripe', 0.44, x, 1.02, z - s * 0.222, s < 0 ? 0 : Math.PI); if (Math.round((x + 58) / 8) % 2) { turned(g, [[0.0001, 0.98], [0.075, 0.98], [0.078, 1.02], [0.078, 1.4], [0.05, 1.48], [0.022, 1.51], [0.022, 1.56]], RED(), x, 0.2, z + s * 0.31, 16); box(g, 0.05, 0.04, 0.12, x, 1.77, z + s * 0.32, darkMetal(), 0.006); stick(g, 'fire', 0.34, x, 2.3, z + s * 0.19, s < 0 ? Math.PI : 0); } else { box(g, 0.34, 0.5, 0.16, x, 1.7, z + s * 0.27, PALE(), 0.01); stick(g, 'breakers', 0.28, x, 1.7, z + s * 0.352, s < 0 ? Math.PI : 0); pipe(g, [[x, 1.95, z + s * 0.27], [x, 4, z + s * 0.27], [x, 7, z + s * 0.4]], 0.025, metal()); } } else slab(g, 0.3, high - RAIL, 0.3, x, (high + RAIL) / 2, z, steel);
      for (const y of [high - 0.3, high - 1.7]) slab(g, 0.16, 0.12, d, x, y, 0, steel); for (let z = z0; z < z1; z += 2) { const web = slab(g, 0.06, 0.06, 1.96, x, high - 1, z + 1, steel); web.rotation.x = (Math.round((z - z0) / 2) % 2 ? 1 : -1) * 0.62; }
    }
    for (const z of [-7.75, 7.75]) { slab(g, w - 0.6, 0.5, 0.3, cx, RAIL - 0.3, z, steel); slab(g, w - 0.6, 0.08, 0.07, cx, RAIL, z, darkMetal()); }
    // Rows of long lamps, and the pools of light they make on the floor.
    const cones: Parameters<typeof shafts>[1] = [];
    for (let x = -57, n = 0; x < 14; x += 7, n++) {
      for (const z of [-4.2, 4.2]) { const cool = (n + (z > 0 ? 1 : 0)) % 3 === 0, c = cool ? 0xbfd8ff : WARM; slab(g, 1.1, 0.34, 1.1, x, 12.6, z, darkMetal()); tube(g, 0.02, high - 12.8, x, (high + 12.8) / 2, z, darkMetal(), 6); add(g, new Round.CircleGeometry(0.46, 32).rotateX(Math.PI / 2), lit(c, 9), x, 12.42, z); hang(x, 12.3, z, c, n % 2 === (z > 0 ? 0 : 1) ? 210 : ultra ? 170 : 70, 16, 1); cones.push({ x, y: 12.4, z, tall: 11.8, wide: 4.4, color: c, strong: n % 2 === (z > 0 ? 0 : 1) ? 0.03 : 0.012 }); glowAt(this.root, x, 12.3, z, 3.4, c); }
      for (const z of [AISLE.north, AISLE.south]) if (n % 2 === (z > 0 ? 1 : 0)) { slab(g, 1.6, 0.1, 0.2, x, 6.2, z, darkMetal()); add(g, new THREE.PlaneGeometry(1.45, 0.12).rotateX(Math.PI / 2), lit(WHITE, 5), x, 6.14, z); hang(x, 5.9, z, WHITE, 30, 8, 0.9); cones.push({ x, y: 6.1, z, tall: 5.6, wide: 2.2, color: WHITE, strong: 0.035 }); }
    }
    // Strip lamps down the columns, amber beacons, and hazard paint at the foot.
    for (let x = -58, n = 0; x <= 14; x += 8, n++) for (const z of [-7.75, 7.75]) if (Math.abs(x - AISLE.cross) > 2.6) {
      const s = z < 0 ? 1 : -1; if (n % 2 === (z > 0 ? 0 : 1)) { slab(g, 0.05, 1.9, 0.05, x, 4.4, z + s * 0.2, lit(CYAN, 3.5)); hang(x, 4.4, z + s * 0.7, CYAN, 5, 6.5, 0); glowAt(this.root, x, 4.4, z + s * 0.24, 2.8, CYAN, 0.45); }
      else { slab(g, 0.22, 0.12, 0.12, x, 3.3, z + s * 0.24, lit(AMBER, 5)); hang(x, 3.3, z + s * 0.8, AMBER, 4, 6, 0); glowAt(this.root, x, 3.3, z + s * 0.3, 1.5, AMBER); }
      for (const k of [-1, 1]) { const f = add(g, new THREE.PlaneGeometry(0.42, 1.6), hazard, x, 1.9, z + k * 0.19); if (k < 0) f.rotation.y = Math.PI; }
    }
    // Long strips under the crane rails.
    for (const z of [-7.75, 7.75]) for (let x = -56; x < 14; x += 14) { const s = z < 0 ? 1 : -1; slab(g, 5, 0.05, 0.05, x, RAIL - 0.62, z + s * 0.16, lit(AMBER, 3)); hang(x, RAIL - 0.9, z + s * 0.9, AMBER, 6, 7, 0.2); glowAt(this.root, x, RAIL - 0.62, z + s * 0.2, 1.2, AMBER, 5); }
    const cable = (at: [number, number, number][], r: number, m: THREE.Material) => add(g, new Round.TubeGeometry(new THREE.CatmullRomCurve3(at.map((q) => new THREE.Vector3(...q))), 14, r, 5), m);
    // Cables, slung between the trusses and hanging where nobody tidied them.
    let luck = 7; const next = () => (luck = (luck * 16807) % 2147483647) / 2147483647, rubber = BLACK(); for (let i = 0; i < 46; i++) { const x = x0 + 4 + next() * (w - 8), z = -7 + next() * 14, far = 3 + next() * 7, y = high - 1.8 - next() * 0.6, sag = 0.6 + next() * 1.9, side = (next() - 0.5) * 3; cable([[x, y, z], [x + far * 0.25, y - sag * 0.75, z + side * 0.3], [x + far / 2, y - sag, z + side * 0.5], [x + far * 0.75, y - sag * 0.75, z + side * 0.8], [x + far, y, z + side]], 0.014 + next() * 0.016, rubber); }
    for (let i = 0; i < 34; i++) { const s = next() > 0.5 ? 1 : -1, x = x0 + 3 + next() * (w - 6), y = 6.9 + next() * 0.6, far = 1.4 + next() * 3; cable([[x, y, s * 7.95], [x + far / 2, y - 0.4 - next() * 0.8, s * 8], [x + far, y, s * 7.95]], 0.012, rubber); }
    shafts(this.root, cones);
    // Aisles: a green walkway with yellow edges, and stripes where the crane swings.
    const green = worn(ultra ? 0x3c6a57 : 0x24473a, 0.36), line = worn(0xc48a14, 0.5), len = w - 1.6;
    for (const z of [AISLE.north, AISLE.south]) { flat(g, len, 2.7, cx, z, green, 0.003); for (const s of [-1, 1]) flat(g, len, 0.1, cx, z + s * 1.4, line, 0.007); } flat(g, 3.6, 15.7, AISLE.cross, 0, green, 0.0035); for (const s of [-1, 1]) flat(g, 0.1, 15.7, AISLE.cross + s * 1.85, 0, line, 0.0075);
    for (let i = 0; i < 9; i++) for (const z of [-6.9, 6.9]) flat(g, 0.4, 0.95, AISLE.cross - 1.6 + i * 0.4 + 0.02 * i, z, i % 2 ? line : lit(0xeef1f0), 0.009);
    // Air ducts, cable trays and pipes, high up.
    for (const z of [-10.6, 10.6]) { const duct = tube(g, 0.42, w - 4, cx, 7.9, z, paint(0x6b757b, 0.75, 0.42), 28); duct.rotation.z = Math.PI / 2; for (let x = x0 + 5; x < x1; x += 6) slab(g, 0.5, 0.35, 0.5, x, 7.45, z, darkMetal()); } for (const [y, c] of [[7.0, 0x4f8f5a], [6.8, 0x3b6ea5], [6.6, 0xb8492f]]) for (const z of [-10.98, 10.98]) { const p = tube(g, 0.045, w - 3, cx, y, z, paint(c, 0.2, 0.4), 12); p.rotation.z = Math.PI / 2; }
    sign(g, 'ORBITAL SHOP', 13, -12, 15.9, z0 + 0.1);
    bake(g, false);
  }

  /** Floor, walls, ceiling and name of one bay. */
  private bay(b: Bay, g: THREE.Group): void {
    const w = b.x1 - b.x0, d = b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, north = b.z0 < 0, face = north ? b.z1 : b.z0, out = north ? 1 : -1, door = doorOf(b).x, middle = b.id === 'tanks' || b.id === 'high';
    flat(g, w - 0.1, d - 0.1, cx, cz, worn(FLOOR[b.id], b.wall === 'glass' ? 0.24 : 0.42, b.wall === 'glass' ? 0 : 1), middle ? 0.0022 : 0.005);
    const edge = this.edge;
    if (middle) { for (const z of [b.z0 + 0.35, b.z1 - 0.35]) flat(g, w - 0.4, 0.1, cx, z, edge, 0.008); const tag = sign(g, b.name, 5, b.id === 'high' ? 8.5 : -40, 9.2, -7.5); tag.userData.live = true; return; }
    const frame = paint(b.wall === 'block' ? 0x57534c : 0x8d9599, 0.1, 0.45), T = 0.12;
    const wall = (len: number, x: number, z: number, along: boolean, clear: boolean) => {
      const put = (h: number, y: number, m: THREE.Material, t = T) => along ? slab(g, len, h, t, x, y, z, m) : slab(g, t, h, len, x, y, z, m);
      if (!clear) { put(ROOM, ROOM / 2, frame, b.wall === 'block' ? 0.3 : T); return; }
      put(0.9, 0.45, frame); put(0.24, ROOM - 0.12, frame); const p = put(ROOM - 1.14, (ROOM + 0.66) / 2, this.pane, 0.03); p.castShadow = p.receiveShadow = false; for (let k = -len / 2; k <= len / 2 + 0.01; k += len / Math.max(1, Math.round(len / 1.6))) slab(g, 0.07, ROOM, 0.07, along ? x + k : x, ROOM / 2, along ? z : z + k, frame);
    };
    if (b.wall === 'open') {
      flat(g, w, 0.1, cx, face, edge, 0.009); for (const x of [b.x0, b.x1]) { flat(g, 0.1, d, x, cz, edge, 0.009); slab(g, 0.14, 2.6, 4.5, x + (x < cx ? 0.09 : -0.09), 1.3, north ? b.z0 + 2.3 : b.z1 - 2.3, PALE()); }
      slab(g, 0.08, 1.3, 0.08, b.x0 + 0.3, 3.9, face, darkMetal()); slab(g, 0.08, 1.3, 0.08, b.x1 - 0.3, 3.9, face, darkMetal()); slab(g, w, 0.08, 0.08, cx, 4.5, face, darkMetal());
      for (let x = b.x0 + 2; x < b.x1 - 1; x += 4.2) { const c = b.id === 'heat' ? 0xffa050 : WARM, z = cz - out * 0.6; tube(g, 0.012, 3, x, 6.2, z, darkMetal(), 6); add(g, new Round.ConeGeometry(0.36, 0.3, 32, 1, true), paint(0x2b3338, 0.5, 0.4), x, 4.75, z); add(g, new Round.CircleGeometry(0.26, 24).rotateX(Math.PI / 2), lit(c, 7), x, 4.63, z); hang(x, 4.5, z, c, 32, 8.5, 0.85); glowAt(this.root, x, 4.6, z, 1.5, c); }
    } else {
      const clear = b.wall === 'glass', left = door - DOOR / 2 - b.x0, right = b.x1 - door - DOOR / 2; if (left > 0.1) wall(left, b.x0 + left / 2, face, true, clear); if (right > 0.1) wall(right, b.x1 - right / 2, face, true, clear);
      slab(g, DOOR, ROOM - 3.1, T, door, (ROOM + 3.1) / 2, face, frame); wall(d, b.x0 + T / 2, cz, false, clear); wall(d, b.x1 - T / 2, cz, false, clear);
      // Clear strips hang in the doorway, tied back. A sticky mat lies across it.
      if (clear) { for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const p = slab(g, 0.16, 3, 0.01, door + s * (DOOR / 2 - 0.12 - i * 0.14), 1.55, face, this.pane); p.castShadow = false; } flat(g, DOOR - 0.6, 1, door, face - out * 0.9, new THREE.MeshStandardMaterial({ color: 0x5da9d8, roughness: 0.2 }), 0.011); } else slab(g, 0.5, 3.1, 0.35, door - DOOR / 2 - 0.2, 1.55, face, YELLOW());
      // Ceiling: a grid of filters and light panels.
      const top = add(g, new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2), paint(b.wall === 'block' ? 0x55534e : 0x7f878b, 0, 0.8), cx, ROOM, cz); top.castShadow = false; slab(g, w, 0.1, d, cx, ROOM + 0.06, cz, paint(0x3d464c, 0.2, 0.6));
      const tone = b.id === 'control' ? 0x7fc4ff : b.wall === 'block' ? 0xffc98a : 0xe6f1ff, dim = b.id === 'control' ? 0.8 : 1, off = lit(0x20262a); let count = 0; for (let x = b.x0 + 1.3; x < b.x1 - 0.7; x += 2.4) for (let z = b.z0 + 1.6; z < b.z1 - 0.8; z += 2.6) { const on = count++ % 2 === 0, panel = on ? lit(tone, 5 * dim) : off; if (on) hang(x, ROOM - 0.25, z, tone, 13 * dim, 6.5, 0.7); add(g, new THREE.PlaneGeometry(1.15, 0.55).rotateX(Math.PI / 2), panel, x, ROOM - 0.01, z); if (clear && b.id !== 'control' && b.id !== 'design') { slab(g, 1.15, 0.03, 1.15, x, ROOM - 0.02, z + 1.2, PALE()); for (let k = -2; k <= 2; k++) slab(g, 1.1, 0.012, 0.03, x, ROOM - 0.045, z + 1.2 + k * 0.2, darkMetal()); } }
      if (clear) for (let i = 0; i < 2; i++) { slab(g, 1.6, 0.9, 1.6, b.x0 + w * (0.3 + 0.4 * i), ROOM + 0.6, cz, paint(0xd3d9db, 0.4, 0.45)); }
    }
    const tag = sign(g, b.name, Math.min(w - 0.4, 4.4), cx, b.wall === 'open' ? 4.95 : ROOM + 0.55, face + out * 0.1); if (!north) tag.rotation.y = Math.PI; tag.userData.live = true;
  }

  // ---- things found all over ----
  private rack(g: THREE.Object3D, x: number, z: number, long: number, along: boolean, seed = 0): void {
    const r = new THREE.Group(); r.position.set(x, 0, z); if (!along) r.rotation.y = Math.PI / 2; g.add(r); const n = Math.max(1, Math.round(long / 2.6)), s = long / n;
    for (let i = 0; i <= n; i++) for (const k of [-0.5, 0.5]) slab(r, 0.09, 4.4, 0.07, -long / 2 + i * s, 2.2, k, paint(0x2f5f9a, 0.2, 0.4));
    for (const y of [0.9, 2.1, 3.3]) { for (const k of [-0.5, 0.5]) slab(r, long, 0.12, 0.05, 0, y, k, paint(0xd96f2a, 0.1, 0.45)); for (let i = 0; i < n * 2; i++) { const q = (i * 7 + Math.round(y * 3) + seed) % 5; if (q === 4) continue; const cx = -long / 2 + (i + 0.5) * (s / 2); slab(r, 1.05, 0.1, 0.95, cx, y + 0.11, 0, WOOD()); const h = 0.4 + q * 0.13; slab(r, 0.95, h, 0.85, cx, y + 0.16 + h / 2, 0, [CARD(), PALE(), paint(0x4a6b7f, 0.1, 0.5), CARD()][q]); stick(r, q === 2 ? 'nostep' : 'bars', 0.26, cx + 0.22, y + 0.16 + h * 0.55, 0.427); if (q === 0) { slab(r, 0.05, h + 0.004, 0.856, cx, y + 0.162 + h / 2, 0, paint(0xd9c39a, 0, 0.5)); } if (q === 1) for (const k of [-0.25, 0.25]) slab(r, 0.02, h + 0.006, 0.858, cx + k, y + 0.163 + h / 2, 0, BLACK()); stick(r, 'bars', 0.15, cx, y, 0.527); } }
    this.under(g, along ? long : 1.2, along ? 1.2 : long, x, z);
  }
  private chest(g: THREE.Object3D, x: number, z: number, c = 0xb8362f, turn = 0): void {
    const r = new THREE.Group(); r.position.set(x, 0, z); r.rotation.y = turn; g.add(r); box(r, 1.2, 1.0, 0.62, 0, 0.62, 0, paint(c, 0.1, 0.32), 0.03); for (let i = 0; i < 5; i++) { slab(r, 1.1, 0.01, 0.01, 0, 0.26 + i * 0.18, 0.312, darkMetal()); slab(r, 0.5, 0.018, 0.03, 0, 0.36 + i * 0.17, 0.32, metal()); } slab(r, 1.24, 0.04, 0.66, 0, 1.14, 0, BLACK()); for (const k of [-0.5, 0.5]) tube(r, 0.008, 0.012, k, 0.95, 0.318, metal(), 12).rotation.x = Math.PI / 2; pipe(r, [[0.6, 0.95, -0.22], [0.68, 0.97, -0.2], [0.68, 0.97, 0.2], [0.6, 0.95, 0.22]], 0.014, metal()); stick(r, 'plateC', 0.13, -0.42, 1.06, 0.312); stick(r, 'cal', 0.09, 0.4, 0.44, 0.312); box(r, 0.26, 0.09, 0.13, -0.3, 1.2, 0, BLUE(), 0.02); slab(r, 0.34, 0.012, 0.04, 0.2, 1.17, 0.1, metal()); tube(r, 0.045, 0.1, 0.42, 1.21, -0.12, PALE()); for (const k of [-0.5, 0.5]) for (const j of [-0.22, 0.22]) { const w = tube(r, 0.06, 0.04, k, 0.06, j, BLACK()); w.rotation.x = Math.PI / 2; } this.under(g, 1.3, 0.8, x, z);
  }
  private bottles(g: THREE.Object3D, x: number, z: number, n: number, along = true): void { for (let i = 0; i < n; i++) turned(g, [[0.0001, 0], [0.11, 0], [0.115, 0.04], [0.115, 1.15], [0.09, 1.28], [0.035, 1.34], [0.035, 1.42]], paint([0x3b6ea5, 0xd8d6cf, 0x8a2f2b, 0x4f8f5a][i % 4], 0.2, 0.35), x + (along ? i * 0.27 : 0), 0, z + (along ? 0 : i * 0.27), 16); for (let i = 0; i < n; i++) { const [bx, bz] = [x + (along ? i * 0.27 : 0), z + (along ? 0 : i * 0.27)]; tube(g, 0.02, 0.07, bx, 1.45, bz, paint(0xb58a3c, 0.9, 0.3), 10); const h = add(g, new Round.TorusGeometry(0.032, 0.007, 8, 20).rotateX(Math.PI / 2), i % 2 ? RED() : BLUE(), bx, 1.5, bz); h.castShadow = false; stick(g, i % 3 ? 'gas' : 'press', i % 3 ? 0.13 : 0.15, bx, 1.0, bz + 0.117); } slab(g, along ? n * 0.27 + 0.1 : 0.04, 0.05, along ? 0.04 : n * 0.27 + 0.1, x + (along ? (n - 1) * 0.135 : 0.13), 0.9, z + (along ? 0.13 : (n - 1) * 0.135), YELLOW()); this.under(g, along ? n * 0.27 : 0.4, along ? 0.4 : n * 0.27, x + (along ? (n - 1) * 0.135 : 0), z + (along ? 0 : (n - 1) * 0.135)); }
  private table(g: THREE.Object3D, w: number, x: number, z: number, top: THREE.Material = PALE(), d = 0.8): void { slab(g, w, 0.05, d, x, 0.9, z, top); for (const k of [-1, 1]) for (const j of [-1, 1]) slab(g, 0.05, 0.88, 0.05, x + k * (w / 2 - 0.06), 0.44, z + j * (d / 2 - 0.06), darkMetal()); slab(g, w - 0.1, 0.03, d - 0.1, x, 0.25, z, metal()); this.under(g, w, d, x, z); }
  private screen(g: THREE.Object3D, x: number, y: number, z: number, turn: number, tint = 0x2e7fa3, w = 0.55): void { const r = new THREE.Group(); r.position.set(x, y, z); r.rotation.y = turn; g.add(r); slab(r, w, w * 0.6, 0.04, 0, 0, 0, paint(COLOR.dark, 0.1, 0.4)); const s = add(r, new THREE.PlaneGeometry(w * 0.94, w * 0.53), this.shows(tint), 0, 0, 0.021); s.castShadow = false; slab(r, 0.05, 0.26, 0.05, 0, -w * 0.3 - 0.1, -0.03, darkMetal()); slab(r, 0.24, 0.02, 0.18, 0, -w * 0.3 - 0.22, -0.02, darkMetal()); }
  private readonly faces = new Map<number, THREE.MeshBasicMaterial>();
  /** A screen with something on it: lines, a plot and a few numbers. */
  private shows(tint: number): THREE.MeshBasicMaterial {
    let m = this.faces.get(tint); if (m) return m; const c = `#${tint.toString(16).padStart(6, '0')}`;
    this.faces.set(tint, m = new THREE.MeshBasicMaterial({ toneMapped: false, map: canvasTexture(256, 144, (g) => { g.fillStyle = '#0c151c'; g.fillRect(0, 0, 256, 144); g.fillStyle = c; g.fillRect(0, 0, 256, 14); g.strokeStyle = c; g.lineWidth = 2; g.strokeRect(10, 24, 150, 70); g.beginPath(); for (let i = 0; i < 150; i++) g.lineTo(10 + i, 70 - 26 * Math.sin(i / 17) * Math.exp(-i / 90)); g.stroke(); g.fillStyle = '#c9d8e0'; for (let i = 0; i < 7; i++) g.fillRect(172, 26 + i * 15, 30 + ((i * 37) % 44), 6); for (let i = 0; i < 3; i++) g.fillRect(10, 104 + i * 12, 90 + ((i * 53) % 50), 5); }) })); return m;
  }
  /** The machine the crew uses: bed, columns, beam, head. */
  private gantry(g: THREE.Object3D, x: number, z: number, k: number): THREE.Object3D {
    const r = new THREE.Group(); r.position.set(x, 0, z); g.add(r); const coat = BLUE(), pale = PALE();
    box(r, 3.4 * k, 0.62, 1.5 * k, 0, 0.35, 0, coat, 0.05); box(r, 3.1 * k, 0.1, 1.2 * k, 0, 0.72, 0, metal(), 0.02); for (let i = -2; i <= 2; i++) slab(r, 3 * k, 0.012, 0.035, 0, 0.772, i * 0.22 * k, darkMetal());
    for (const s of [-1, 1]) { box(r, 0.34, 2.5 * k, 0.7, s * 1.75 * k, 1.25 * k, -0.1, pale, 0.05); slab(r, 0.36, 0.3, 0.72, s * 1.75 * k, 0.17, -0.1, darkMetal()); } box(r, 3.9 * k, 0.46, 0.5, 0, 2.45 * k, -0.15, pale, 0.06); box(r, 0.5, 0.86, 0.36, 0.1, 2.25 * k, 0.26, coat, 0.05); tube(r, 0.12, 0.3, 0.1, 2.25 * k - 0.55, 0.26, metal());
    slab(r, 0.1, 1.1, 0.1, 2.35 * k, 0.55, 0.9, darkMetal()); this.screen(r, 2.35 * k, 1.3, 0.95, 0, 0x3fb6d8, 0.5); this.under(g, 4 * k, 2 * k, x, z);
    const cutter = new THREE.Group(); cutter.userData.live = true; cutter.position.set(0.1, 2.25 * k - 0.87, 0.26); r.add(cutter); tube(cutter, 0.035, 0.36, 0, 0, 0, metal()); for (let i = 0; i < 3; i++) { const f = slab(cutter, 0.016, 0.3, 0.06, 0, -0.06, 0, darkMetal()); f.rotation.y = (i * Math.PI) / 3; } bake(cutter); return cutter;
  }
  /** For circuit boards: a glass box with a little arm that never stops. */
  private placer(g: THREE.Object3D, x: number, z: number): THREE.Object3D {
    box(g, 2.2, 0.95, 1.1, x, 0.475, z, PALE(), 0.04); slab(g, 2.0, 0.04, 0.95, x, 0.97, z, darkMetal()); slab(g, 1.3, 0.01, 0.3, x, 1, z + 0.1, paint(COLOR.green, 0, 0.5)); const p = slab(g, 2.1, 0.75, 1, x, 1.36, z, this.pane); p.castShadow = false; slab(g, 2.2, 0.08, 1.1, x, 1.78, z, PALE()); for (let i = 0; i < 9; i++) { const reel = tube(g, 0.11, 0.02, x - 0.85 + i * 0.21, 0.72, z + 0.62, PALE()); reel.rotation.z = Math.PI / 2; } this.screen(g, x + 1.25, 1.55, z + 0.3, 0, 0x5fb489, 0.4); this.under(g, 2.3, 1.2, x, z);
    const arm = new THREE.Group(); arm.userData.live = true; arm.position.set(x, 1.45, z); g.add(arm); slab(arm, 0.7, 0.05, 0.06, 0.2, 0, 0, darkMetal()); tube(arm, 0.015, 0.4, 0.5, -0.18, 0, metal()); bake(arm); return arm;
  }

  // ---- things that work by themselves ----
  /** Keep them going, if anyone is near enough to see. */
  tick(dt: number, eye: THREE.Vector3): void { if (eye.x > 20 || eye.y > 20) return; this.clock += dt; for (const f of this.turns) f(this.clock, dt, eye); }
  private part<T extends THREE.Object3D>(p: THREE.Object3D, o: T): T { o.userData.live = true; p.add(o); return o; }
  /** A closed cutting center: door, window, lamp inside, and a spindle that never stops. */
  private center(g: THREE.Object3D, x: number, z: number): void {
    const r = new THREE.Group(); r.position.set(x, 0, z); g.add(r); box(r, 2.6, 0.75, 1.7, 0, 0.4, 0, PALE(), 0.05); box(r, 2.6, 0.5, 1.7, 0, 2.15, 0, PALE(), 0.05); for (const s of [-1, 1]) box(r, 0.45, 1.3, 1.7, s * 1.075, 1.35, 0, s > 0 ? BLUE() : PALE(), 0.03); slab(r, 1.7, 1.2, 0.05, 0, 1.35, -0.8, darkMetal()); slab(r, 1.6, 0.06, 1.2, 0, 0.82, 0, metal()); box(r, 0.34, 0.22, 0.3, 0.05, 0.95, 0.1, darkMetal(), 0.01); box(r, 0.4, 0.1, 0.34, 0.05, 1.11, 0.1, metal(), 0.01); add(r, new THREE.PlaneGeometry(1.5, 0.08).rotateX(Math.PI / 2), lit(0xe6f1ff, 6), 0, 1.89, 0.1); const pane = slab(r, 1.68, 1.1, 0.02, 0, 1.36, 0.82, this.pane); pane.castShadow = false; for (const s of [-0.84, 0, 0.84]) slab(r, 0.05, 1.15, 0.05, s, 1.36, 0.83, darkMetal()); slab(r, 0.03, 0.4, 0.05, 0.08, 1.36, 0.87, metal()); this.screen(r, 1.07, 1.6, 0.87, 0, 0x5fb489, 0.32); add(r, new THREE.PlaneGeometry(0.2, 0.05), lit(0x5fe39a, 3), 1.07, 1.1, 0.853); stick(r, 'pinch', 0.2, -1.07, 1.6, 0.853); stick(r, 'spin', 0.2, -1.07, 1.35, 0.853); stick(r, 'plateA', 0.18, -1.07, 1.1, 0.853); stick(r, 'stripe', 1.6, 0, 0.2, 0.853); this.under(g, 2.8, 2, x, z);
    const head = this.part(r, new THREE.Group()); tube(head, 0.1, 0.4, 0, 1.68, 0, PALE()); tube(head, 0.05, 0.1, 0, 1.43, 0, metal()); const bit = this.part(head, new THREE.Group()); bit.position.y = 1.3; tube(bit, 0.016, 0.2, 0, 0, 0, metal(), 12); slab(bit, 0.04, 0.12, 0.006, 0, -0.03, 0, darkMetal()); bake(bit); bake(head); const spray = this.part(r, add(r, new Round.ConeGeometry(0.12, 0.3, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xd8f0ea, transparent: true, opacity: 0.22, depthWrite: false }), 0, 1.28, 0)); const o = x * 1.7;
    this.turns.push((t, dt) => { head.position.set(0.05 + 0.17 * Math.sin((t + o) * 0.9), 0.02 + 0.03 * Math.max(0, Math.sin((t + o) * 0.31)), 0.1 + 0.13 * Math.sin((t + o) * 0.47)); bit.rotation.y += dt * 40; spray.position.x = head.position.x; spray.position.z = head.position.z; });
  }
  /** The bridge of the measuring table, going from point to point and touching each one. */
  private toucher(g: THREE.Object3D, x: number, z: number): void {
    box(g, 0.5, 0.18, 0.5, x + 0.2, 0.9, z + 0.05, metal(), 0.02); tube(g, 0.12, 0.2, x - 0.4, 0.91, z + 0.1, metal(), 40); const q = this.part(g, new THREE.Group()); q.position.set(x, 0, z); slab(q, 0.2, 0.4, 0.3, 0, 2.3, 0.2, PALE()); slab(q, 0.1, 0.9, 0.1, 0, 1.75, 0.2, metal()); slab(q, 0.014, 0.16, 0.014, 0, 1.24, 0.2, darkMetal()); add(q, new Round.SphereGeometry(0.016, 14, 10), paint(0xc23b3b, 0, 0.2), 0, 1.16, 0.2); bake(q); const at = [[-0.5, 0], [-0.3, 0], [0.05, 0], [0.35, 0], [0.2, 0]];
    this.turns.push((t) => { const n = Math.floor(t / 2.4), k = (t / 2.4) % 1, a = at[n % at.length][0], b = at[(n + 1) % at.length][0], go = Math.min(1, k * 2); q.position.x = x + a + (b - a) * (go * go * (3 - 2 * go)); q.position.y = k > 0.55 ? -0.1 * Math.sin(Math.min(1, (k - 0.55) / 0.4) * Math.PI) : 0; });
  }
  /** A robot arm on a rail, welding brackets along a finished barrel. */
  private welder(g: THREE.Object3D, x: number, z: number): void {
    slab(g, 7.2, 0.14, 0.5, x, 0.09, z, darkMetal()); for (const k of [-0.17, 0.17]) slab(g, 7.2, 0.05, 0.05, x, 0.18, z + k, metal()); for (let i = 0; i < 9; i++) { slab(g, 0.16, 0.05, 0.08, x - 3.2 + i * 0.8, 1.02, z - 1.18, metal()); }
    const r = this.part(g, new THREE.Group()); r.position.set(x, 0, z); const o = paint(0xd96f2a, 0.1, 0.36), limb = (len: number, w: number, px: number, py: number, pz: number, tilt: number) => { const m = box(r, w, len, w, px, py, pz, o, 0.04); m.rotation.x = tilt; }; box(r, 0.6, 0.16, 0.5, 0, 0.28, 0, darkMetal(), 0.02); tube(r, 0.2, 0.3, 0, 0.5, 0, o, 32); limb(0.95, 0.17, 0, 1.02, -0.12, -0.3); add(r, new Round.SphereGeometry(0.13, 24, 16), darkMetal(), 0, 0.62, 0); add(r, new Round.SphereGeometry(0.12, 24, 16), darkMetal(), 0, 1.46, -0.26); limb(0.62, 0.12, 0, 1.32, -0.55, 1.12); add(r, new Round.SphereGeometry(0.07, 20, 14), darkMetal(), 0, 1.18, -0.84); limb(0.24, 0.05, 0, 1.12, -0.97, 1.1); pipe(r, [[0.12, 0.6, 0.05], [0.18, 1.2, 0], [0.12, 1.62, -0.3], [0.1, 1.4, -0.7], [0.02, 1.16, -0.9]], 0.016, BLACK()); bake(r); const arc = this.part(r, add(r, new Round.SphereGeometry(0.022, 12, 8), lit(0xcfe4ff, 14), 0, 1.06, -1.09)), n = 26, spit = this.part(r, new THREE.InstancedMesh(new THREE.BoxGeometry(0.006, 0.006, 0.02), lit(0xffb35a, 7), n)); spit.frustumCulled = false; const m = new THREE.Matrix4();
    this.turns.push((t, dt) => { const lap = (t * 0.05) % 2, k = lap < 1 ? lap : 2 - lap, spot = k * 8, stay = spot % 1; void dt; const s = stay < 0.55 ? 0 : (stay - 0.55) / 0.45; r.position.x = x - 3.2 + (Math.floor(spot) + s * s * (3 - 2 * s)) * 0.8; const on = stay < 0.5; arc.visible = on && Math.random() < 0.8; spit.visible = on; if (on) { for (let i = 0; i < n; i++) { const f = Math.random() * 0.5; spit.setMatrixAt(i, m.makeTranslation((Math.random() - 0.5) * f, 1.05 - f * f * 1.6 + f * 0.3 * Math.random(), -1.05 + f * 0.7 * Math.random())); } spit.instanceMatrix.needsUpdate = true; } });
  }
  /** The clear lane down the tank line, with arrows toward the door. */
  private lane(g: THREE.Object3D): void { for (const z of [-1.25, 1.25]) flat(g, 38, 0.08, -38.4, z, paint(0xd9dcd6, 0, 0.7), 0.0085); const arrow = new THREE.Shape([[-0.5, -0.09], [0.1, -0.09], [0.1, -0.28], [0.6, 0], [0.1, 0.28], [0.1, 0.09], [-0.5, 0.09]].map(([a, b]) => new THREE.Vector2(a, b))); for (let x = -55; x < -19; x += 5) { const a = add(g, new THREE.ShapeGeometry(arrow).rotateX(-Math.PI / 2), paint(0xd9dcd6, 0, 0.7), x, 0.0085, 0); a.castShadow = false; } }
  /** A small crane on a post, for what is too heavy to lift. */
  private jib(g: THREE.Object3D, x: number, z: number, way: number): void { const s = Math.sign(-z); tube(g, 0.13, 3.9, x, 1.95, z, YELLOW(), 32); tube(g, 0.24, 0.05, x, 0.03, z, darkMetal(), 32); const b = slab(g, 0.14, 0.22, 2.9, x + way * 0.55, 3.75, z + s * 1.3, YELLOW()); b.rotation.y = way * s * 0.4; box(g, 0.24, 0.3, 0.24, x + way * 0.85, 3.5, z + s * 2.0, darkMetal(), 0.03); slab(g, 0.015, 1.1, 0.015, x + way * 0.85, 2.8, z + s * 2.0, metal()); add(g, new Round.TorusGeometry(0.06, 0.015, 10, 24, 4.6), metal(), x + way * 0.85, 2.2, z + s * 2.0); sign(g, '500 kg', 0.4, x + way * 0.28, 3.98, z + s * 0.65); this.under(g, 0.6, 0.6, x, z); }
  /** A tray on wheels that follows a wire in the floor, and waits if you are in its way. */
  private cart(): THREE.Object3D {
    const r = new THREE.Group(); box(r, 1.7, 0.24, 1.0, 0, 0.24, 0, YELLOW(), 0.05); slab(r, 1.5, 0.05, 0.86, 0, 0.385, 0, BLACK()); for (const x of [-0.55, 0.55]) for (const z of [-0.42, 0.42]) { const w = tube(r, 0.1, 0.08, x, 0.1, z, BLACK(), 24); w.rotation.x = Math.PI / 2; } stick(r, 'stripe', 1.4, 0, 0.22, 0.503); const d = add(r, new Round.SphereGeometry(0.4, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), metal(), 0, 0.42, 0); d.scale.y = 0.5; tube(r, 0.41, 0.03, 0, 0.42, 0, darkMetal(), 48); bake(r); const lamp = this.part(r, add(r, new Round.CylinderGeometry(0.04, 0.05, 0.06, 20), lit(0xffa030, 6), 0.74, 0.43, 0.38)); r.position.set(-56.5, 0, 0); let way = 1, rest = 0;
    this.turns.push((t, dt, eye) => { lamp.visible = t % 1 < 0.5; if (rest > 0) { rest -= dt; return; } const ahead = (eye.x - r.position.x) * way; if (Math.abs(eye.z) < 1.5 && ahead > -1.2 && ahead < 2.8) return; r.position.x += way * 0.8 * dt; if (r.position.x > -19 || r.position.x < -56.5) { r.position.x = Math.max(-56.5, Math.min(-19, r.position.x)); way = -way; rest = 9; } }); return r;
  }
  /** Tools on a board, each with its outline painted behind it, so a missing one shows. */
  private readonly shadow = new THREE.MeshStandardMaterial({ roughness: 0.75, map: canvasTexture(1024, 512, (c) => {
    c.fillStyle = '#cfd4d2'; c.fillRect(0, 0, 1024, 512); c.fillStyle = 'rgba(60,70,76,.35)'; for (let x = 16; x < 1024; x += 32) for (let y = 16; y < 512; y += 32) { c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill(); }
    const tool = (x: number, y: number, draw: () => void) => { c.save(); c.translate(x, y); c.fillStyle = '#c23b2c'; c.strokeStyle = '#c23b2c'; c.lineWidth = 12; c.lineJoin = 'round'; draw(); c.stroke(); c.fill(); c.lineWidth = 1; c.translate(-3, -4); c.fillStyle = '#5c666d'; c.strokeStyle = '#343c42'; draw(); c.fill(); c.stroke(); c.restore(); };
    for (let i = 0; i < 9; i++) { const s = 0.6 + i * 0.06; tool(60 + i * 58, 60, () => { c.beginPath(); c.rect(-7 * s, 20 * s, 14 * s, 150 * s); c.moveTo(24 * s, 8 * s); c.arc(0, 8 * s, 24 * s, 0, 5.2); c.closePath(); }); } for (let i = 0; i < 5; i++) tool(630 + i * 82, 50, () => { c.beginPath(); c.rect(-34, 0, 68, 30); c.rect(-7, 30, 14, 130 + i * 6); }); for (let i = 0; i < 7; i++) tool(60 + i * 62, 290, () => { c.beginPath(); c.rect(-13, 0, 26, 70); c.rect(-5, 70, 10, 90 - i * 6); }); for (let i = 0; i < 3; i++) tool(560 + i * 100, 300, () => { c.beginPath(); c.moveTo(0, 60); c.lineTo(-26, 160); c.lineTo(-12, 160); c.lineTo(0, 90); c.lineTo(12, 160); c.lineTo(26, 160); c.lineTo(10, 50); c.lineTo(14, 0); c.lineTo(-14, 0); c.lineTo(-10, 50); c.closePath(); }); tool(870, 300, () => { c.beginPath(); c.rect(0, 0, 14, 160); c.rect(14, 146, 100, 14); });
  }) });
  private boards(g: THREE.Object3D, x: number, wide: number): void { const n = Math.max(1, Math.round(wide / 2.5)); for (let i = 0; i < n; i++) { const a = x - wide / 2 + (i + 0.5) * (wide / n); slab(g, 2.3, 1.2, 0.03, a, 3.0, -22.9, darkMetal()); const p = add(g, new THREE.PlaneGeometry(2.2, 1.1), this.shadow, a, 3.0, -22.88); p.castShadow = false; } }
  private vise(g: THREE.Object3D, x: number, z: number): void { box(g, 0.16, 0.12, 0.26, x, 0.99, z, BLUE(), 0.02); for (const s of [-0.07, 0.07]) box(g, 0.2, 0.08, 0.04, x, 1.08, z + s, darkMetal(), 0.006); const h = tube(g, 0.01, 0.26, x, 1.0, z + 0.2, metal(), 12); h.rotation.z = 1.2; }
  /** Every place has a painted edge and a number, in the order the work goes. */
  private places(): void {
    const all = Object.entries(SPOTS).filter(([k]) => k !== 'desk'), order = BAYS.map((b) => b.id), bayAt = ([x, z]: readonly number[]) => BAYS.find((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1)!; all.sort((a, b) => order.indexOf(bayAt(a[1]).id) - order.indexOf(bayAt(b[1]).id) || a[1][0] - b[1][0]); const W = 1024, R = 124, map = canvasTexture(W, R * all.length, (c) => { c.fillStyle = '#e9ebe6'; c.font = '700 92px system-ui'; c.textAlign = 'center'; all.forEach(([k], i) => c.fillText(`${String(i + 1).padStart(2, '0')}   ${TITLE[k] ?? k.toUpperCase()}`, W / 2, R * i + 94, W - 20)); }), ink = new THREE.MeshStandardMaterial({ map, transparent: true, opacity: 0.8, roughness: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), line = paint(0xd9a21c, 0, 0.6);
    all.forEach(([k, [x, z]], i) => { const b = bayAt([x, z]), g = this.rooms[b.id], wide = k === 'stirrer' ? 4.4 : k === 'autoclave' ? 3 : 2.86, near = Math.min(z + 1.86, b.z1 - 0.25), far = Math.max(z - (k === 'autoclave' ? 1.2 : 1.0), b.z0 + 0.15); for (const q of [near, far]) flat(g, wide, 0.06, x, q, line, 0.0095); for (const s of [-1, 1]) flat(g, 0.06, near - far, x + (s * wide) / 2, (near + far) / 2, line, 0.0095); const p = new THREE.PlaneGeometry(2.5, 2.5 * R / W).rotateX(-Math.PI / 2), uv = p.attributes.uv; for (let j = 0; j < 4; j++) uv.setY(j, 1 - (i + 1 - uv.getY(j)) / all.length); add(g, p, ink, x, 0.0115, near - 0.2).castShadow = false; this.under(g, 1.9, 1.2, x, z); });
  }

  // ---- the bays ----
  private stores(g: THREE.Group): void {
    for (const z of [-21.8, -18.4]) this.rack(g, -55.6, z, 9.4, true, z < -20 ? 1 : 4); this.rack(g, -60.2, -14.2, 4.6, false, 3);
    // Bar and plate stock on arms, each with its heat number.
    for (const x of [-54.6, -52.4]) { for (const z of [-15.8, -13.4]) { slab(g, 0.1, 2.4, 0.1, x, 1.2, z, YELLOW()); for (const y of [0.7, 1.3, 1.9]) slab(g, 0.7, 0.07, 0.07, x + 0.3, y, z, YELLOW()); } for (const [i, y] of [0.7, 1.3, 1.9].entries()) for (let k = 0; k < 4; k++) { const b = tube(g, 0.045 + 0.02 * ((i + k) % 3), 3.2, x + 0.12 + k * 0.15, y + 0.09, -14.6, i % 2 ? metal() : paint(0xb87040, 0.9, 0.35), 14); b.rotation.x = Math.PI / 2; slab(g, 0.05, 0.07, 0.002, x + 0.12 + k * 0.15, y + 0.09, -12.99, lit(0xf5f2e6)); } }
    this.forklift(g, -57.4, -13.2, 0.5); this.table(g, 1.5, -51.2, -20.6, WOOD()); this.screen(g, -51.2, 1.3, -20.8, 0);
  }
  private forklift(g: THREE.Object3D, x: number, z: number, turn: number): void {
    const r = new THREE.Group(); r.position.set(x, 0, z); r.rotation.y = turn; g.add(r); box(r, 1.0, 0.7, 1.5, 0, 0.62, 0.2, YELLOW(), 0.1); box(r, 0.98, 0.5, 0.45, 0, 1.0, 0.85, BLACK(), 0.08); for (const s of [-1, 1]) { slab(r, 0.06, 1.2, 0.06, s * 0.46, 1.5, -0.45, BLACK()); slab(r, 0.06, 1.1, 0.06, s * 0.46, 1.45, 0.75, BLACK()); slab(r, 0.08, 2.2, 0.1, s * 0.3, 1.2, -0.72, darkMetal()); slab(r, 0.12, 0.04, 1.1, s * 0.25, 0.08, -1.3, darkMetal()); } slab(r, 1, 0.05, 1.3, 0, 2.08, 0.15, BLACK()); box(r, 0.45, 0.5, 0.1, 0, 1.1, 0.5, BLACK(), 0.04); for (const [k, j, q] of [[0.46, -0.4, 0.3], [-0.46, -0.4, 0.3], [0.44, 0.75, 0.24], [-0.44, 0.75, 0.24]]) { const w = tube(r, q, 0.2, k, q, j, BLACK(), 28); w.rotation.z = Math.PI / 2; } this.under(g, 1.2, 1.9, x, z);
  }
  private machining(g: THREE.Group): void {
    // Two closed cutting centers that run by themselves, and an inspection table that measures by touch.
    for (const x of [-47.4, -43.9]) this.center(g, x, -21.3); this.boards(g, -45.6, 8); this.boards(g, -32.6, 4);
    slab(g, 2.6, 0.8, 1.6, -34.2, 0.4, -20.8, paint(0x2b2e31, 0.1, 0.25)); for (const s of [-1, 1]) slab(g, 0.24, 1.5, 0.3, -34.2 + s * 1.15, 1.55, -20.8, PALE()); slab(g, 2.6, 0.26, 0.34, -34.2, 2.35, -20.8, PALE()); this.toucher(g, -34.2, -20.8); this.under(g, 2.8, 1.8, -34.2, -20.8); sign(g, 'Inspection', 1.2, -34.2, 2.75, -20.6);
    for (const [a, b, c] of [[-49.3, -18.4, 0xb8362f]]) this.chest(g, a, b, c, Math.PI / 2); this.chest(g, -30.7, -15.6, 0x2b3a45, -Math.PI / 2); this.table(g, 2.4, -44.2, -13.1, WOOD()); this.vise(g, -44.9, -12.95);
    for (const a of [-49.3, -36.2]) { box(g, 0.9, 0.6, 0.7, a, 0.35, -13.2, paint(0x3f6f55, 0.1, 0.5), 0.03); for (let i = 0; i < 26; i++) { const c = add(g, new Round.TorusGeometry(0.03, 0.006, 5, 10, 4), i % 3 ? metal() : paint(0xb87040, 0.9, 0.35), a - 0.32 + ((i * 37) % 64) / 100, 0.66 + ((i * 13) % 7) / 100, -13.45 + ((i * 23) % 50) / 100); c.rotation.set(i, i * 2, 0); } this.under(g, 1, 0.8, a, -13.2); }
    this.bottles(g, -36.8, -22.5, 4);
  }
  private printing(g: THREE.Group): void {
    // A row of printers. The one you use stands in front.
    for (const x of [-28, -25.9, -23.2, -21]) { box(g, 1.7, 2.1, 1.3, x, 1.05, -21.6, PALE(), 0.05); slab(g, 0.7, 0.6, 0.03, x - 0.2, 1.35, -20.94, paint(0x14202a, 0.3, 0.15)); add(g, new THREE.PlaneGeometry(0.5, 0.36), this.shows(0xe58a3a), x - 0.2, 1.33, -20.922); this.screen(g, x + 0.55, 1.4, -20.9, 0, 0x3fb6d8, 0.34); add(g, new Round.CylinderGeometry(0.035, 0.035, 0.14, 16), lit(0x5fe39a), x + 0.7, 2.18, -21.2); this.under(g, 1.8, 1.4, x, -21.6); }
    // Powder station, sieve, sealed drums and an argon tank.
    box(g, 1, 1.7, 0.9, -28.8, 0.85, -12.5, PALE(), 0.05); turned(g, [[0.05, 0.5], [0.1, 0.55], [0.4, 1.0], [0.42, 1.05]], metal(), -28.8, 0.7, -12.5); for (let i = 0; i < 6; i++) { tube(g, 0.24, 0.62, -20.1, 0.31, -18.5 + i * 0.6, paint([0xb87040, 0x8b98a3][i % 2], 0.6, 0.4), 28); slab(g, 0.2, 0.12, 0.002, -20.345, 0.4, -18.5 + i * 0.6, lit(0xf5d94a)); }
    turned(g, [[0.0001, 0.3], [0.5, 0.35], [0.55, 0.6], [0.55, 2.4], [0.4, 2.7], [0.0001, 2.75]], PALE(), -29.2, 0, -19); sign(g, 'ARGON', 0.7, -28.63, 1.7, -19).rotation.y = Math.PI / 2; this.under(g, 1.2, 1.2, -29.2, -19); sign(g, 'Metal powder burns', 1.9, -24.5, 3.3, -22.85);
  }
  private heat(g: THREE.Group): void {
    // Quench tank, plating tanks, gas farm and fume hood.
    turned(g, [[0.7, 0], [0.7, 0.9], [0.66, 0.9], [0.66, 0.1]], metal(), -9.6, 0, -21.2); add(g, new Round.CircleGeometry(0.655, 40).rotateX(-Math.PI / 2), paint(0x23333d, 0.4, 0.06), -9.6, 0.8, -21.2); this.under(g, 1.5, 1.5, -9.6, -21.2); this.bottles(g, -18.4, -13, 5, false); this.chest(g, -13.7, -21.9, 0x2b3a45); this.boards(g, -13.7, 2.4);
    for (const x of [-18, -8.9]) turned(g, [[0.0001, 0.3], [0.45, 0.35], [0.5, 0.6], [0.5, 2.8], [0.35, 3.1], [0.0001, 3.15]], PALE(), x, 0, -20.6); pipe(g, [[-18, 3.1, -20.6], [-18, 5.4, -20.8], [-16.4, 5.4, -20], [-16.4, 2.6, -19]], 0.05, metal());
    slab(g, 2.4, 0.5, 1.6, -11.2, 3.5, -18.6, paint(0xc7ced1, 0.6, 0.4)); tube(g, 0.25, 4, -11.2, 5.7, -18.9, paint(0xc7ced1, 0.6, 0.4)); sign(g, 'Hot', 0.8, -13.8, 3.2, -22.85);
  }
  private engines(g: THREE.Group): void {
    // Two engines in build on their stands, a flow bench and drying ovens.
    for (const [x, s] of [[-6.4, 1], [6.4, 0.8]]) this.engineStand(g, x, -20.6, s); this.table(g, 3, -1.2, -21.9); for (let i = 0; i < 5; i++) turned(g, [[0.04, 0], [0.07, 0.02], [0.05, 0.12], [0.03, 0.16]], i % 2 ? metal() : paint(0xb06a3a, 0.9, 0.3), -2.3 + i * 0.5, 0.93, -21.9); this.screen(g, 0.1, 1.35, -22, 0);
    slab(g, 1.7, 1.7, 0.7, 2.9, 0.85, -22.3, PALE()); for (const y of [0.5, 1.2]) slab(g, 1.4, 0.5, 0.02, 2.9, y, -21.94, paint(0x1b2730, 0.3, 0.2)); this.chest(g, 7.4, -14.4, 0x2f6f9f, -Math.PI / 2); this.boards(g, -5.2, 2.6); this.lockers(g, 6.3, -12);
  }
  private engineStand(g: THREE.Object3D, x: number, z: number, s: number): void {
    const f = YELLOW(); for (const a of [-1, 1]) { slab(g, 0.09, 1.7, 0.09, x + a * 0.6, 0.85, z, f); slab(g, 0.09, 0.09, 1.4, x + a * 0.6, 0.1, z, f); } slab(g, 1.3, 0.1, 0.12, x, 1.7, z, f); this.bell(g, x, 0.45, z, s); this.under(g, 1.5, 1.5, x, z);
  }
  /** An engine standing on its bell. */
  private bell(g: THREE.Object3D, x: number, y: number, z: number, s: number): void {
    turned(g, [[0.42 * s, 0], [0.38 * s, 0.16 * s], [0.27 * s, 0.42 * s], [0.13 * s, 0.68 * s], [0.115 * s, 0.76 * s], [0.18 * s, 0.86 * s], [0.2 * s, 1.1 * s]], paint(0x8a7c70, 0.85, 0.32), x, y, z); add(g, new Round.TorusGeometry(0.42 * s, 0.012, 8, 48).rotateX(Math.PI / 2), darkMetal(), x, y, z); tube(g, 0.22 * s, 0.07, x, y + 1.13 * s, z, metal(), 40); for (const k of [-1, 1]) pipe(g, [[x + k * 0.21 * s, y + 1.12 * s, z], [x + k * 0.36 * s, y + 0.95 * s, z + 0.1], [x + k * 0.33 * s, y + 0.6 * s, z + 0.05], [x + k * 0.22 * s, y + 0.5 * s, z]], 0.028 * s, k > 0 ? metal() : paint(0xb06a3a, 0.9, 0.3)); tube(g, 0.09 * s, 0.3 * s, x + 0.3 * s, y + 1.05 * s, z - 0.1, metal());
  }
  /** Gowns on hooks, a bench to sit on and boxes of gloves, by a clean room door. */
  private lockers(g: THREE.Object3D, x: number, z: number): void { slab(g, 2.2, 0.06, 0.1, x, 1.85, z, darkMetal()); for (let i = 0; i < 5; i++) { const c = add(g, new Round.CylinderGeometry(0.1, 0.19, 1.05, 12, 1, true), paint(0xd5e2ea, 0, 0.95), x - 0.85 + i * 0.42, 1.25, z); c.scale.z = 0.4; } slab(g, 2, 0.06, 0.35, x, 0.45, z + 0.1, WOOD()); }
  private lifts(g: THREE.Group): void {
    for (const z of [-20.6, -17.4]) this.engineStand(g, 9.6, z, 1); for (const z of [-20.6, -17.4]) this.engineStand(g, 12, z, 1); this.chest(g, 13.8, -14, 0xb8362f, -Math.PI / 2); for (const [x, z] of [[9.6, -14], [12, -14]]) { flat(g, 1.8, 3, x, z, new THREE.MeshStandardMaterial({ color: 0x5b7f96, roughness: 0.5 }), 0.012); }
  }
  private composites(g: THREE.Group): void {
    // Freezer, cutting table with rolls of carbon, the nose mold and an oven.
    slab(g, 3, 2.6, 2.2, -59.2, 1.3, 21.6, PALE()); slab(g, 1.1, 2.1, 0.08, -59.2, 1.1, 20.46, metal()); sign(g, '-18 °C', 0.7, -59.2, 2.35, 20.43).rotation.y = Math.PI; this.table(g, 4.2, -53.6, 21.6, paint(0x3b4650, 0, 0.7), 1.5); for (let i = 0; i < 4; i++) { const r = tube(g, 0.12, 1.2, -51.9 - i * 0.02, 1.08 + i * 0.0, 21.1 + i * 0.28, i % 2 ? paint(0x202326, 0.4, 0.35) : paint(0xe8e2cf, 0, 0.6)); r.rotation.z = Math.PI / 2; }
    const mold = add(g, new Round.LatheGeometry(Array.from({ length: 24 }, (_, i) => new THREE.Vector2(0.62 * Math.sqrt(1 - (i / 23) ** 2.2) + 0.0001, 0.9 + (i / 23) * 1.7)), 48), paint(0x1d2023, 0.35, 0.22), -47.6, 0, 21.4); mold.castShadow = false; tube(g, 0.62, 0.9, -47.6, 0.45, 21.4, paint(0xb9793f, 0.1, 0.5), 48); this.under(g, 1.5, 1.5, -47.6, 21.4);
    this.lockers(g, -59.4, 11.6);
  }
  private proof(g: THREE.Group): void {
    // Cage, water tanks, pumps, relief stacks. Everything here is bolted down.
    for (const x of [-43.8, -42.3]) turned(g, [[0.0001, 0.1], [0.6, 0.12], [0.62, 0.3], [0.62, 2.9], [0.4, 3.1], [0.0001, 3.12]], paint(0x3b6ea5, 0.2, 0.4), x, 0, 21.6); pipe(g, [[-42.3, 0.4, 21], [-41.6, 0.4, 20], [-41, 0.5, 18.5]], 0.06, metal()); const cage = slab(g, 4, 2.6, 0.02, -37.9, 1.3, 19.4, this.wire); cage.castShadow = false; for (const x of [-39.9, -37.9, -35.9]) slab(g, 0.06, 2.7, 0.06, x, 1.35, 19.4, YELLOW()); box(g, 1.2, 0.8, 0.8, -37.4, 0.4, 21.6, RED(), 0.05); this.bottles(g, -36.2, 22.3, 6); sign(g, 'Nobody inside under pressure', 2.6, -38, 3.2, 22.8).rotation.y = Math.PI; this.chest(g, -44, 13, 0x2b3a45, Math.PI / 2);
    for (let i = 0; i < 5; i++) slab(g, 0.06, 0.7, 1.6, -31.25, 1.2 + (i % 2), 13 + i * 2, paint(0x3f4a52, 0, 0.95));
  }
  private booth(g: THREE.Group): void { for (let x = -30; x < -21; x += 1.5) for (const y of [0.9, 2.2]) { slab(g, 1.35, 1.2, 0.06, x + 0.7, y, 22.6, paint(0xd9d2b8, 0, 0.95)); } for (let i = 0; i < 4; i++) { tube(g, 0.29, 0.85, -21, 0.43, 14 + i * 0.66, paint([0xe2c98f, 0x7f9f7a, 0x3b6ea5, 0xd8d6cf][i], 0.2, 0.5), 28); } box(g, 0.9, 1.6, 0.7, -30.2, 0.8, 14, BLUE(), 0.05); this.under(g, 1, 3, -21, 15); }
  private avionics(g: THREE.Group): void {
    // Wire racks, the box that pretends to be a flight, battery cabinet and a clean flow bench.
    for (let i = 0; i < 3; i++) { box(g, 0.62, 2, 0.8, -19 + i * 0.68, 1, 21.8, paint(COLOR.dark, 0.2, 0.4), 0.02); for (let k = 0; k < 6; k++) { slab(g, 0.5, 0.2, 0.02, -19 + i * 0.68, 0.4 + k * 0.27, 21.39, PALE()); for (let j = 0; j < 4; j++) slab(g, 0.02, 0.02, 0.01, -19.18 + i * 0.68 + j * 0.06, 0.44 + k * 0.27, 21.374, lit([0x5fe39a, 0x5fe39a, 0xf2b64b][(i + j + k) % 3])); } }
    slab(g, 0.1, 1.8, 2.6, -5.3, 1.3, 20.4, WOOD()); for (let i = 0; i < 24; i++) { const s = tube(g, 0.09, 0.09, -5.42, 0.6 + (i % 4) * 0.42, 19.4 + Math.floor(i / 4) * 0.4, paint([0xc0392b, 0x2f6fc0, 0x3fa45b, 0xe8b13a, 0xf4f2ec, 0x23303a][i % 6], 0, 0.6)); s.rotation.z = Math.PI / 2; }
    this.table(g, 2.6, -15.4, 21.8, paint(0x6fa3b8, 0, 0.6)); this.screen(g, -16.1, 1.35, 21.9, Math.PI, 0x5fb489); this.screen(g, -14.9, 1.35, 21.9, Math.PI); this.lockers(g, -17.4, 12.2);
  }
  private design(g: THREE.Group): void {
    for (const [x, z] of [[-3.6, 21.4], [-1, 21.4], [1.8, 21.4]]) { this.table(g, 1.9, x, z, WOOD()); this.screen(g, x - 0.4, 1.32, z + 0.2, Math.PI, 0x2e7fa3, 0.6); this.screen(g, x + 0.35, 1.32, z + 0.2, Math.PI, 0x8a6fd0, 0.6); this.chair(g, x, z - 0.8); }
    // The plan of this building on the wall, drawn from the same list as the building.
    const { x0, x1, z0, z1 } = HALL, W = 1520, H = 920, map = canvasTexture(W, H, (c) => { c.fillStyle = '#12314a'; c.fillRect(0, 0, W, H); const X = (x: number) => ((x - x0) / (x1 - x0)) * W, Z = (z: number) => ((z - z0) / (z1 - z0)) * H; c.strokeStyle = 'rgba(180,215,240,.16)'; for (let i = 0; i < 77; i++) { c.beginPath(); c.moveTo(i * 20, 0); c.lineTo(i * 20, H); c.moveTo(0, i * 20); c.lineTo(W, i * 20); c.stroke(); } c.textAlign = 'center'; for (const b of BAYS) { c.strokeStyle = '#d9ecf8'; c.lineWidth = b.wall === 'open' ? 2 : 6; c.strokeRect(X(b.x0), Z(b.z0), X(b.x1) - X(b.x0), Z(b.z1) - Z(b.z0)); c.fillStyle = '#eef6fb'; c.font = '600 21px system-ui'; const words = b.name.split(' '), cut = b.x1 - b.x0 > 14 ? words.length : Math.ceil(words.length / 2); c.fillText(words.slice(0, cut).join(' '), X((b.x0 + b.x1) / 2), Z((b.z0 + b.z1) / 2) - 8); c.fillText(words.slice(cut).join(' '), X((b.x0 + b.x1) / 2), Z((b.z0 + b.z1) / 2) + 18); } c.fillStyle = '#f7b267'; for (const [x, z] of Object.values(SPOTS)) c.fillRect(X(x) - 5, Z(z) - 5, 10, 10); });
    const plan = add(g, new THREE.PlaneGeometry(3.6, 3.6 * H / W), new THREE.MeshBasicMaterial({ map, toneMapped: false }), 3.86, 2.05, 17); plan.rotation.y = -Math.PI / 2; slab(g, 0.03, 2.3, 3.75, 3.89, 2.05, 17, darkMetal());
    // A model of the rocket on the shelf.
    slab(g, 0.3, 0.05, 2.4, -4.75, 1.1, 15.2, WOOD()); for (const [r, y, h] of [[0.09, 0.45, 0.9], [0.09, 1.02, 0.24]]) tube(g, r, h, -4.75, 1.125 + y, 15.2, PALE(), 32); turned(g, [[0.09, 0], [0.085, 0.08], [0.05, 0.18], [0.0001, 0.24]], paint(COLOR.orange, 0, 0.4), -4.75, 2.265, 15.2); tube(g, 0.092, 0.08, -4.75, 2.0, 15.2, paint(COLOR.dark), 32);
  }
  private chair(g: THREE.Object3D, x: number, z: number): void { box(g, 0.46, 0.07, 0.44, x, 0.5, z, BLACK(), 0.03); box(g, 0.42, 0.5, 0.06, x, 0.82, z - 0.22, BLACK(), 0.03); tube(g, 0.03, 0.42, x, 0.27, z, metal()); for (let i = 0; i < 5; i++) { const l = slab(g, 0.28, 0.03, 0.04, x + 0.13 * Math.cos(i * 1.257), 0.06, z + 0.13 * Math.sin(i * 1.257), darkMetal()); l.rotation.y = -i * 1.257; } }
  private control(g: THREE.Group): void {
    // Task lamps over the engineering desk and the wreck table.
    for (const [x, z, c] of [[8.2, 20.4, WHITE], [11, 20.4, WHITE], [2.9, 17.2, WARM]] as const) { tube(g, 0.01, 1.1, x, 3.6, z, darkMetal(), 6); add(g, new Round.ConeGeometry(0.3, 0.24, 32, 1, true), paint(0x2b3338, 0.5, 0.4), x, 3.0, z); add(g, new Round.CircleGeometry(0.22, 24).rotateX(Math.PI / 2), lit(c, 7), x, 2.9, z); hang(x, 2.8, z, c, 34, 7, 0.6); }
    // Two rows of desks facing a wall of screens.
    for (const [i, z] of [15.4, 18.6].entries()) { slab(g, 8.4, 0.06, 0.9, 9.5, 0.78, z, paint(0x2b3640, 0.1, 0.5)); slab(g, 8.4, 0.76, 0.06, 9.5, 0.38, z - 0.4, paint(0x222b33, 0.1, 0.5)); for (let k = 0; k < 6; k++) { this.screen(g, 6.1 + k * 1.36, 1.12, z - 0.05, 0, [0x2e7fa3, 0x5fb489, 0xe58a3a][(k + i) % 3], 0.56); this.chair(g, 6.1 + k * 1.36, z + 0.85); } }
    // Hung high, on the aisle side, so everyone at a desk can see.
    for (let k = 0; k < 3; k++) { slab(g, 2.5, 1.45, 0.06, 6.7 + k * 2.7, 3.1, 12.1, paint(COLOR.dark, 0.1, 0.4)); add(g, new THREE.PlaneGeometry(2.4, 1.35), this.shows([0x5fb489, 0x2e7fa3, 0xe58a3a][k]), 6.7 + k * 2.7, 3.1, 12.135); }
  }
  private tanks(g: THREE.Group): void {
    // Barrels, domes, the big stir welder and a finished tank rolling toward the door.
    const skin = new THREE.MeshStandardMaterial({ color: 0xc9d0d4, metalness: 0.85, roughness: 0.34, side: THREE.DoubleSide }), cradle = YELLOW();
    const barrel = (x: number, z: number, long: number, m: THREE.Material) => { const b = add(g, new Round.CylinderGeometry(0.6, 0.6, long, 72, 1, true), m, x, 1.35, z); b.rotation.z = Math.PI / 2; b.castShadow = false; for (const k of [-0.36, 0.36]) { slab(g, 0.16, 0.5, 1.1, x + k * long, 0.45, z, cradle); for (const s of [-1, 1]) { const w = tube(g, 0.11, 0.1, x + k * long, 0.83, z + s * 0.34, BLACK()); w.rotation.z = Math.PI / 2; } } for (let i = 1; i < long / 1.2; i++) { const r = add(g, new Round.TorusGeometry(0.602, 0.006, 6, 72), darkMetal(), x - long / 2 + i * 1.2, 1.35, z); r.rotation.y = Math.PI / 2; } this.under(g, long, 1.4, x, z); };
    barrel(-35.4, 4.5, 2.4, skin); barrel(-32.4, 4.5, 2.4, skin); barrel(-28, -4.9, 7.6, skin); this.welder(g, -28, -3.1);
    for (const [i, x] of [-48.6, -47.1, -45.6, -44.1].entries()) { const d = add(g, new Round.SphereGeometry(0.6, 56, 20, 0, Math.PI * 2, 0, Math.PI / 2), i % 2 ? skin : paint(0x7f9a6a, 0.5, 0.45), x, 0.42, 4.8); d.scale.y = 0.45; tube(g, 0.61, 0.4, x, 0.21, 4.8, cradle, 48); this.under(g, 1.3, 1.3, x, 4.8); }
    // The stir welder stands in the middle of this line. You run it yourself.
    this.lane(g); this.jib(g, -46.2, -6.3, 1); this.jib(g, -32.8, -6.3, -1); this.jib(g, -50.2, 6.4, 1);
    for (const [a, b] of [[-54.6, -6.7], [-39.9, -6.7], [-20.6, -6.7]]) this.chest(g, a, b, 0xb8362f); for (const a of [-30.4, -24.9]) this.chest(g, a, 6.6, 0x2b3a45, Math.PI); this.scissor(g, -20, -3.8); for (let i = 0; i < 5; i++) slab(g, 1.8, 0.012, 1.2, -59.9 + i * 0.03, 0.42 + i * 0.03, -0.2, skin); slab(g, 1.9, 0.36, 1.3, -59.9, 0.2, -0.2, WOOD()); this.under(g, 2, 1.4, -59.9, -0.2);
  }
  private scissor(g: THREE.Object3D, x: number, z: number): void { box(g, 2.2, 0.4, 1, x, 0.35, z, paint(0xd96f2a, 0.1, 0.42), 0.04); for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const b = slab(g, 1.9, 0.08, 0.05, x, 0.8 + i * 0.44, z + s * 0.38, darkMetal()); b.rotation.z = (i % 2 ? 1 : -1) * 0.24; const c = slab(g, 1.9, 0.08, 0.05, x, 0.8 + i * 0.44, z + s * 0.34, darkMetal()); c.rotation.z = (i % 2 ? -1 : 1) * 0.24; } slab(g, 2.2, 0.08, 1, x, 1.5, z, darkMetal()); for (const y of [2, 2.5]) for (const s of [-1, 1]) slab(g, 2.2, 0.04, 0.04, x, y, z + s * 0.48, YELLOW()); for (const a of [-1.08, 1.08]) for (const s of [-1, 1]) slab(g, 0.04, 1, 0.04, x + a, 2, z + s * 0.48, YELLOW()); for (const a of [-0.8, 0.8]) for (const s of [-1, 1]) { const w = tube(g, 0.19, 0.12, x + a, 0.19, z + s * 0.45, BLACK(), 24); w.rotation.x = Math.PI / 2; } this.under(g, 2.3, 1.1, x, z); }
  private high(g: THREE.Group): void {
    // Rails for the transporter, the dock where parts are set down, work stands and tool carts.
    for (const z of [-0.68, 0.68]) slab(g, 27, 0.012, 0.12, 1.4, 0.006, z, darkMetal());
    const stripes = canvasTexture(128, 32, (c) => { c.fillStyle = '#e6b32e'; c.fillRect(0, 0, 128, 32); c.fillStyle = '#23292e'; for (const x of [0, 64, 128]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 32, 0); c.lineTo(x, 32); c.lineTo(x - 32, 32); c.fill(); } }, [30, 1]), m = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.6 }); const { x0, x1, z0, z1 } = DOCK; for (const z of [z0, z1]) flat(g, x1 - x0, 0.14, (x0 + x1) / 2, z, m, 0.012); for (const x of [x0, x1]) { const f = add(g, new THREE.PlaneGeometry(z1 - z0, 0.14).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), m, x, 0.012, (z0 + z1) / 2); f.castShadow = false; }
    for (const x of [-7, 0.5, 8]) this.steps(g, x, -3.7); for (const [x, c] of [[-10.6, 0xb8362f], [11.8, 0x2b3a45]]) this.chest(g, x, -5.8, c); this.scissor(g, 11.4, 4.6); this.bottles(g, -11.6, -6.9, 5); this.table(g, 2, 5.6, -6.2); this.screen(g, 5.2, 1.32, -6.4, 0); this.screen(g, 6, 1.32, -6.4, 0, 0x5fb489);
  }
  /** A platform on wheels beside the rocket. */
  private steps(g: THREE.Object3D, x: number, z: number): void { const f = YELLOW(); slab(g, 2.6, 0.06, 1, x, 1.2, z, darkMetal()); for (const a of [-1.25, 1.25]) for (const s of [-0.46, 0.46]) { slab(g, 0.06, 2.2, 0.06, x + a, 1.15, z + s, f); const w = tube(g, 0.08, 0.05, x + a, 0.08, z + s, BLACK()); w.rotation.x = Math.PI / 2; } for (const y of [1.7, 2.2]) slab(g, 2.5, 0.04, 0.04, x, y, z - 0.46, f); for (let i = 0; i < 4; i++) slab(g, 0.28, 0.04, 0.8, x + 1.45 + i * 0.26, 1.0 - i * 0.26, z, darkMetal()); this.under(g, 3, 1.2, x, z); }
  /** Only draw the rooms you could see from here. */
  whole(): void { for (const r of Object.values(this.rooms)) r.visible = true; }
  look(x: number, z: number): void { const inside = BAYS.find((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1), shut = inside && inside.wall !== 'open' ? inside : undefined; for (const b of BAYS) { const near = Math.max(b.x0 - x, x - b.x1, 0); this.rooms[b.id].visible = shut?.wall === 'block' ? b === shut : near < (Math.abs(z) > 8 ? 26 : 60); } }
}
