import * as THREE from 'three';
import { num, yes, type Notes, type RecipeId } from '../sim/shop/process';
import { MORE } from './bench-parts';
import { COLOR, add, bake, box, darkMetal, metal, paint, pipe, rod } from './kit';
import * as Round from './round';

/** What is on the bench, drawn from what has really been done to it. Lying along x, centered, sizes in meters. */
const METALS: Record<string, [number, number, number]> = { alu: [0xd5dade, 0.9, 0.35], ti: [0x9a958f, 0.9, 0.4], steel: [0xc3cad0, 0.95, 0.24], copper: [0xc9764a, 0.95, 0.28], rust: [0x7a6a60, 0.8, 0.5], nickel: [0xcfc9b4, 0.95, 0.3] };
const tone = (name = ''): THREE.Material => paint(...METALS[/alumin/.test(name) ? 'alu' : /^Ti/.test(name) ? 'ti' : /[Cc]opper/.test(name) ? 'copper' : /4130/.test(name) ? 'rust' : 'steel']);
const flag = (g: THREE.Object3D, x: number, y: number, z: number) => { box(g, 0.05, 0.11, 0.003, x, y - 0.075, z, paint(0xd0201a, 0, 0.6), 0.001); pipe(g, [[x, y, z], [x, y - 0.02, z]], 0.0015, darkMetal()); };
const bag = (g: THREE.Object3D, x: number, r: number) => { const m = new THREE.MeshStandardMaterial({ color: 0xbfe3f2, transparent: true, opacity: 0.45, roughness: 0.15, side: THREE.DoubleSide, depthWrite: false }); rod(g, r, r, 0.035, x, 0, 0, m); };
const covers = (g: THREE.Object3D, n: Notes, x: number, r: number) => { if (n.open !== false) return; if (yes(n, 'oil')) for (const s of [-1, 1]) rod(g, r, r, 0.012, s * x - 0.006, 0, 0, paint(0x9aa0a0, 0.3, 0.6)); else for (const s of [-1, 1]) bag(g, s * x - 0.0175, r); };

function downcomer(g: THREE.Object3D, n: Notes): void {
  // The engine end of the line, at full size across. The rest of its 14 feet runs off the bench.
  const r = 0.057, tube = tone(String(n.tube)), left = 0.02, long = 0.52, joined = yes(n, 'joined'), apart = joined ? 0 : 0.09;
  if (n.tube && !yes(n, 'rolled')) box(g, long, 0.004, 0.36, left + long / 2, -0.055, 0, tube, 0.001);
  if (n.tube && yes(n, 'rolled')) {
    const shell = add(g, new Round.CylinderGeometry(r, r, long, 96, 1, true, 0, Math.PI * 2 - (yes(n, 'seam') ? 0 : 0.05)).rotateZ(-Math.PI / 2), new THREE.MeshStandardMaterial({ ...{ color: (tube as THREE.MeshStandardMaterial).color, metalness: 0.95, roughness: 0.24 }, side: THREE.DoubleSide }), left + long / 2); shell.rotation.x = Math.PI / 2 + 0.6;
    if (yes(n, 'seam')) bead(g, left, left + long, r, num(n, 'o2seen') > 500 ? 0x6f6a66 : num(n, 'o2seen') > 50 ? 0x8d86a8 : 0xe0e4e6, num(n, 'drop1') > 0.02 ? 0.005 : 0.0028);
  }
  if (n.bellows) {
    const x = -0.24 - apart, folds = num(n, 'folds'), step = 0.17 / folds, m = tone(String(n.bellows));
    const wave: THREE.Vector2[] = []; for (let i = 0; i <= folds * 16; i++) wave.push(new THREE.Vector2(r + 0.008 - 0.009 * Math.cos((i / 16) * Math.PI * 2), 0.03 + (i / 16) * step));
    add(g, new Round.LatheGeometry([new THREE.Vector2(r, 0), ...wave, new THREE.Vector2(r, 0.24)], 96).rotateZ(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: (m as THREE.MeshStandardMaterial).color, metalness: 0.95, roughness: 0.22, side: THREE.DoubleSide }), x);
    if (n.liner && n.liner !== 'No liner') rod(g, r - 0.008, r - 0.008, 0.23, x - 0.01, 0, 0, metal(), true);
    if (joined) for (const at of [-0.24, 0.01]) add(g, new Round.TorusGeometry(r + 0.001, 0.003, 10, 64).rotateY(Math.PI / 2), paint(0xaeb4b8, 0.8, 0.4), at);
    if (yes(n, 'braced')) { for (let i = 0; i < 3; i++) { const a = i * 2.09 + 0.5; rod(g, 0.006, 0.006, 0.26, x - 0.01, (r + 0.035) * Math.cos(a), (r + 0.035) * Math.sin(a), paint(COLOR.orange, 0.2, 0.4)); } for (const dx of [0.005, 0.235]) add(g, new Round.TorusGeometry(r + 0.022, 0.013, 12, 64).rotateY(Math.PI / 2), paint(COLOR.orange, 0.2, 0.4), x + dx); flag(g, x + 0.12, -0.05, r + 0.05); }
  }
  if (yes(n, 'flange')) { const x = joined ? -0.265 : -0.46; rod(g, r + 0.034, r + 0.034, 0.024, x, 0, 0, metal()); for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; rod(g, 0.005, 0.005, 0.008, x - 0.008, (r + 0.022) * Math.cos(a), (r + 0.022) * Math.sin(a), darkMetal(), false, 12); } }
  if (joined && n.insulation && n.insulation !== 'Leave it bare') rod(g, r + 0.024, r + 0.024, 0.44, left + 0.08, 0, 0, n.insulation === 'Foam' ? paint(0xe2c98f, 0, 0.8) : paint(0xd8d3c4, 0, 1));
  if (joined && n.helium && n.helium !== 'No helium') pipe(g, [[0.5, 0.1, 0.02], [0.2, 0.1, 0.02], [0.06, 0.09, 0.02], [0.05, 0.05, 0.01]], 0.0035, metal());
  covers(g, n, joined ? 0.26 : 0.4, r + 0.036);
}
function bead(g: THREE.Object3D, from: number, to: number, r: number, color: number, wide: number): void {
  const n = 60, m = paint(color, 0.85, 0.3), shape = new Round.TorusGeometry(wide, wide * 0.45, 8, 20);
  for (let i = 0; i < n; i++) { const t = add(g, shape.clone().rotateX(Math.PI / 2 - 0.6 - 0.36), m, from + ((to - from) * (i + 0.5)) / n, r * Math.sin(0.61), r * Math.cos(0.61)); t.castShadow = false; }
}

/** The inside of the chamber: x along it, radius at each point. Twice real size on the bench. */
const S = 2;
const contour = (x: number): number => { const t = (x + 0.2) / 0.4; return S * 0.5 * (t < 0.45 ? 0.11 : t < 0.7 ? 0.081 + 0.029 * Math.cos(((t - 0.45) / 0.25) * Math.PI) : 0.052 + 0.075 * Math.pow((t - 0.7) / 0.3, 1.25)); };
function profile(grow: number, from = -0.2, to = 0.2): THREE.Vector2[] { return Array.from({ length: 49 }, (_, i) => { const x = from + ((to - from) * i) / 48; return new THREE.Vector2(contour(x) + grow, x); }); }
const wall = (g: THREE.Object3D, grow: number, m: THREE.Material, from?: number, to?: number) => add(g, new Round.LatheGeometry(profile(grow, from, to), 96).rotateZ(-Math.PI / 2), m);
const doubled = (m: THREE.Material): THREE.MeshStandardMaterial => { const c = (m as THREE.MeshStandardMaterial).clone(); c.side = THREE.DoubleSide; return c; };

function chamber(g: THREE.Object3D, n: Notes, jacketed = true): void {
  if (!n.liner) return;
  const copper = doubled(tone(String(n.liner)));
  wall(g, 0, copper);
  if (!yes(n, 'cut')) { wall(g, 0.014, copper); ends(g, 0, 0.014, copper); return; }
  if (yes(n, 'plated') && jacketed) {
    const m = doubled(paint(...(yes(n, 'burnt') ? [0x5c574d, 0.7, 0.7] as [number, number, number] : METALS.nickel))); wall(g, 0.022, m, -0.19, 0.19); ends(g, 0, 0.022, m, 0.19);
    if (yes(n, 'manifolds')) for (const x of [-0.18, 0.18]) { add(g, new Round.TorusGeometry(contour(x) + 0.03, 0.017, 20, 80).rotateY(Math.PI / 2), metal(), x); rod(g, 0.013, 0.013, 0.05, x - 0.025, contour(x) + 0.055, 0, metal()); }
    return;
  }
  // Ribs standing on the liner, with green wax between them once it is filled.
  const count = num(n, 'cutCount', 60), spread = THREE.MathUtils.clamp(1 - (num(n, 'cutWidth', 1) * count) / 180, 0.25, 0.85), steps = 24, at: number[] = [];
  for (let k = 0; k < count; k++) {
    const mid = (k / count) * Math.PI * 2, half = (Math.PI / count) * spread;
    for (let i = 0; i < steps; i++) { const xs = [-0.2 + (0.4 * i) / steps, -0.2 + (0.4 * (i + 1)) / steps]; const p = (x: number, a: number, h: number) => { const r = contour(x) + h; return [x, r * Math.cos(a), r * Math.sin(a)]; }; const q = (a: number[], b: number[], c: number[], d: number[]) => at.push(...a, ...b, ...c, ...a, ...c, ...d);
      q(p(xs[0], mid - half, 0.014), p(xs[0], mid + half, 0.014), p(xs[1], mid + half, 0.014), p(xs[1], mid - half, 0.014)); q(p(xs[0], mid - half, 0.002), p(xs[0], mid - half, 0.014), p(xs[1], mid - half, 0.014), p(xs[1], mid - half, 0.002)); q(p(xs[0], mid + half, 0.014), p(xs[0], mid + half, 0.002), p(xs[1], mid + half, 0.002), p(xs[1], mid + half, 0.014)); }
  }
  const ribs = new THREE.BufferGeometry(); ribs.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); ribs.computeVertexNormals(); add(g, ribs, copper);
  wall(g, 0.002, copper);
  if (yes(n, 'waxed')) wall(g, n.wax === 'Leave the wax proud' ? 0.017 : n.wax === 'Scrape it below the ribs' ? 0.009 : 0.0135, doubled(n.coat && n.coat !== 'Nothing' ? paint(n.coat === 'Graphite spray, all over' ? 0x33373a : 0xc8ccd0, 0.7, 0.45) : paint(0x3f9a62, 0, 0.4)));
}
function ends(g: THREE.Object3D, from: number, to: number, m: THREE.Material, x = 0.2): void { for (const s of [-1, 1]) add(g, new Round.RingGeometry(contour(s * x) + from, contour(s * x) + to, 96).rotateY(Math.PI / 2), m, s * x); }

function injector(g: THREE.Object3D, n: Notes, x = 0, face = true): void {
  if (!n.body && !yes(n, 'joined')) return;
  const r = 0.125, m = tone(String(n.body)), spots: [number, number][] = [[0, 0]];
  for (let ring = 1; ring <= 3; ring++) for (let i = 0; i < ring * 6; i++) { const a = (i / (ring * 6)) * Math.PI * 2 + ring * 0.2; spots.push([0.031 * ring * Math.cos(a), 0.031 * ring * Math.sin(a)]); }
  rod(g, r, r, 0.07, x - 0.035, 0, 0, m, false, 96); rod(g, r + 0.018, r + 0.018, 0.018, x + 0.012, 0, 0, m, false, 96);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; rod(g, 0.0045, 0.0045, 0.003, x + 0.0295, (r + 0.009) * Math.cos(a), (r + 0.009) * Math.sin(a), darkMetal(), false, 12); }
  if (n.web !== undefined || yes(n, 'joined')) { rod(g, 0.075, 0.095, 0.05, x - 0.085, 0, 0, m, false, 80); rod(g, 0.022, 0.022, 0.05, x - 0.13, 0, 0, metal()); }
  if (!face) return;
  if (yes(n, 'drilled')) for (const [y, z] of spots) add(g, new Round.CircleGeometry(0.0075, 20).rotateY(Math.PI / 2), paint(0x0c0e10, 0, 0.9), x + 0.0355, y, z);
  const mesh = n.face && !yes(n, 'joined'); if (mesh) { rod(g, 0.108, 0.108, 0.008, x + 0.036, 0, 0, paint(n.face === 'Braze it' ? 0xb79a55 : 0x9c9a92, 0.6, 0.75), false, 80); }
  if (yes(n, 'loaded') || mesh) for (const [y, z] of spots) { rod(g, 0.0048, 0.0048, mesh ? 0.014 : 0.03, x + 0.035, y, z, metal(), true, 16); if (mesh) add(g, new Round.CircleGeometry(0.0075, 20).rotateY(Math.PI / 2), paint(0x0c0e10, 0, 0.9), x + 0.0445, y, z); if (yes(n, 'brazed') && !mesh) add(g, new Round.TorusGeometry(0.006, 0.0018, 8, 20).rotateY(Math.PI / 2), paint(COLOR.gold, 0.9, 0.3), x + 0.036, y, z); }
}
function engine(g: THREE.Object3D, n: Notes): void {
  const c = new THREE.Group(); g.add(c); c.position.x = yes(n, 'joined') ? 0.05 : 0.12;
  chamber(c, { liner: 'copper', cut: true, plated: true, manifolds: true });
  injector(g, { ...n, body: '347', joined: true }, yes(n, 'joined') ? -0.18 : -0.3, false);
  if (!yes(n, 'joined')) return;
  // Oxygen comes in at the back. Methane arrives at the far manifold and crosses to the injector.
  const top = (x: number) => contour(x) + 0.055, tee = paint(0xb06a3a, 0.9, 0.3);
  pipe(g, [[-0.3, 0, 0], [-0.36, 0, 0], [-0.4, 0.04, 0], [-0.41, 0.12, 0]], 0.02, metal()); rod(g, 0.032, 0.032, 0.014, -0.33, 0, 0, darkMetal());
  pipe(g, [[-0.15, top(-0.18), 0], [-0.21, top(-0.18), 0], [-0.25, 0.12, 0], [-0.255, 0.07, 0]], 0.011, tee); pipe(g, [[0.25, top(0.18), 0], [0.29, top(0.18) + 0.01, 0], [0.31, top(0.18) + 0.05, 0]], 0.013, tee);
  if (yes(n, 'soot')) { const s = new Round.LatheGeometry(profile(-0.002, 0.06, 0.2), 80).rotateZ(-Math.PI / 2); add(g, s, doubled(paint(0x1b1a19, 0, 0.95)), 0.051); }
  if (yes(n, 'plug')) { rod(g, 0.09, 0.1, 0.05, 0.22, 0, 0, paint(0xe8a13a, 0, 0.8)); flag(g, 0.27, 0, 0.02); }
}

export function onBench(id: RecipeId, n: Notes): THREE.Group {
  const g = new THREE.Group();
  if (id === 'downcomer') downcomer(g, n);
  if (id === 'injector') { injector(g, n); g.rotation.y = -1.05; covers(g, n, 0.05, 0.13); }
  if (id === 'chamber') { chamber(g, n); covers(g, n, 0.2, 0.15); }
  // The design is only paper, so show it as a plastic model with the channels drawn so far.
  if (id === 'design') chamber(g, { liner: 'copper', cut: n.count !== undefined, cutCount: num(n, 'count', 60), cutWidth: num(n, 'width', 1) });
  if (id === 's2Engine') { engine(g, n); if (yes(n, 'joined')) covers(g, n, 0.26, 0.13); }
  // Flat things sit above the cradle's horns.
  const more = new THREE.Group(); if (id === 'harness' || id === 'gnc') more.position.y = 0.06; g.add(more); MORE[id]?.(more, n);
  bake(g); return g;
}
/** Where the hand goes: a line along the front of the part, and how far the work reaches up and down. */
export const PATHS: Record<RecipeId, { from: number; to: number; y: number; z: number; tall: number }> = {
  downcomer: { from: 0.02, to: 0.54, y: 0.033, z: 0.05, tall: 0.1 }, design: { from: -0.2, to: 0.2, y: 0, z: 0.1, tall: 0.1 }, injector: { from: -0.12, to: 0.12, y: 0, z: 0.1, tall: 0.2 },
  chamber: { from: -0.2, to: 0.2, y: 0, z: 0.13, tall: 0.16 }, s2Engine: { from: -0.1, to: 0.26, y: 0, z: 0.15, tall: 0.16 },
  s1Tank: { from: -0.32, to: 0.32, y: 0.02, z: 0.12, tall: 0.16 }, fuelLine: { from: -0.3, to: 0.3, y: 0, z: 0.05, tall: 0.12 }, press: { from: -0.38, to: 0, y: 0.01, z: 0.1, tall: 0.14 }, pump: { from: -0.24, to: 0.24, y: 0, z: 0.12, tall: 0.16 }, valves: { from: -0.12, to: 0.18, y: 0, z: 0.11, tall: 0.12 }, gasgen: { from: -0.2, to: 0.12, y: 0, z: 0.08, tall: 0.12 },
  tvc: { from: -0.2, to: 0.2, y: 0, z: 0.15, tall: 0.14 }, interstage: { from: -0.15, to: 0.15, y: 0, z: 0.16, tall: 0.18 }, harness: { from: -0.38, to: 0.38, y: -0.03, z: 0.1, tall: 0.08 }, gnc: { from: -0.25, to: 0.25, y: 0, z: 0.12, tall: 0.08 }, fairing: { from: -0.32, to: 0.26, y: 0, z: 0.15, tall: 0.18 },
};
