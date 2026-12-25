import * as THREE from 'three';
import { PARTS, ROCKET, type PartId } from '../sim/catalog';
import { COLOR, add, bake, box, canvasTexture, darkMetal, metal, paint, pipe, rod } from './kit';
import * as Round from './round';

export const INCH = 0.0254;
const R = ROCKET.diameter / 2;

/** The flange from its measured outline. The sealing face is at x = 0 and the hub runs toward +x. */
export function flangeGeometry(outline: [z: number, r: number][], groove: number): THREE.BufferGeometry {
  const [first, last] = [outline[0], outline[outline.length - 1]];
  const loop: [number, number][] = [[0, 0.75], [0, 0.875], [groove, 0.875], [groove, 1.125], [0, 1.125], [0, first[1]], ...outline, [last[0], 0.75], [0, 0.75]];
  // Doubled points keep the corners sharp.
  const points = loop.flatMap(([z, r]) => { const p = new THREE.Vector2(r * INCH, z * INCH); return [p, p.clone()]; });
  return new Round.LatheGeometry(points, 96).rotateZ(-Math.PI / 2);
}
const FINISHED: [number, number][] = [[0.5, 2], [0.5, 0.875], [1, 0.875]];

/** Rocket skin: ring welds, rivets and a little weathering. Drawn with the rocket's length running up the canvas. */
const skins = new Map<string, THREE.MeshStandardMaterial>();
function skin(length: number, color: string, words = ''): THREE.MeshStandardMaterial {
  const key = `${length}/${color}/${words}`, had = skins.get(key); if (had) return had;
  const w = 1024, h = Math.min(4096, Math.max(512, Math.round(length * 270))), m = h / length;
  const map = canvasTexture(w, h, (g) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { g.globalAlpha = 0.018; g.fillStyle = i % 2 ? '#000' : '#fff'; g.fillRect(Math.random() * w, 0, 4 + Math.random() * 50, h); }
    g.globalAlpha = 0.2; g.fillStyle = '#10161b';
    for (let y = 0.9; y < length; y += 1.2) { g.fillRect(0, h - y * m, w, 2); for (let x = 4; x < w; x += 16) { g.fillRect(x, h - y * m - 8, 2.5, 2.5); g.fillRect(x, h - y * m + 8, 2.5, 2.5); } }
    for (const x of [0.12, 0.62]) g.fillRect(x * w, 0, 2, h);
    g.globalAlpha = 1;
    // Twice, so the name can be read from either side.
    if (words) for (const x of [0.25, 0.75]) { g.save(); g.translate(x * w, h * 0.72); g.rotate(-Math.PI / 2); g.fillStyle = '#20303d'; g.font = `800 ${Math.round(m * 0.5)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(words, 0, 0); g.restore(); }
  });
  map.wrapS = THREE.RepeatWrapping; map.offset.x = 0.25;
  const made = new THREE.MeshStandardMaterial({ map, roughness: 0.34, metalness: 0.05, side: THREE.DoubleSide }); skins.set(key, made); return made;
}

function build(id: PartId): THREE.Group {
  const g = new THREE.Group();
  const shell = (length: number, x: number, m: THREE.Material, r = R) => rod(g, r, r, length, x, 0, 0, m, true, 96);
  const band = (x: number, length: number, color: number) => shell(length, x, paint(color, 0.05, 0.35), R + 0.003);
  const ring = (x: number, m: THREE.Material = metal(), t = 0.012) => add(g, new Round.TorusGeometry(R, t, 8, 96).rotateY(Math.PI / 2), m, x);
  const dome = (x: number, face: 1 | -1) => { const m = add(g, new Round.SphereGeometry(R * 0.985, 72, 28, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ((-face * Math.PI) / 2), paint(0x7f8b95, 0.8, 0.5), x); m.scale.x = 0.45; };
  const glow = new THREE.MeshStandardMaterial({ color: 0x6d6660, metalness: 0.9, roughness: 0.3, side: THREE.DoubleSide });
  /** One stage 1 engine at true size: 174 mm across the mouth, 52 at the throat, 110 round the chamber, with its pump beside it. */
  const small = (y: number, z: number, turn: number) => {
    const e = new THREE.Group(); g.add(e); e.position.set(0, y, z); e.rotation.x = turn; const curve = new THREE.CatmullRomCurve3([[0.087, 0], [0.081, 0.03], [0.069, 0.08], [0.05, 0.14], [0.029, 0.19], [0.026, 0.205], [0.034, 0.235], [0.055, 0.28], [0.055, 0.42]].map(([r, h]) => new THREE.Vector3(r, h, 0)));
    add(e, new Round.LatheGeometry(curve.getPoints(30).map((p) => new THREE.Vector2(p.x, p.y)), 48).rotateZ(-Math.PI / 2), glow); for (const [r, h, t] of [[0.088, 0.002, 0.004], [0.071, 0.08, 0.0025], [0.06, 0.29, 0.01], [0.063, 0.41, 0.009]]) add(e, new Round.TorusGeometry(r, t, 8, 40).rotateY(Math.PI / 2), h > 0.2 ? metal() : darkMetal(), h);
    rod(e, 0.064, 0.064, 0.04, 0.42, 0, 0, darkMetal()); rod(e, 0.035, 0.022, 0.1, 0.46, 0, 0, metal()); rod(e, 0.05, 0.05, 0.05, 0.27, 0.13, 0, darkMetal()); rod(e, 0.036, 0.036, 0.12, 0.32, 0.13, 0, metal()); rod(e, 0.045, 0.045, 0.025, 0.4, 0.13, 0, metal());
    pipe(e, [[0.27, 0.15, 0.02], [0.2, 0.17, 0.03], [0.04, 0.13, 0.02]], 0.013, glow); pipe(e, [[0.42, 0.12, 0], [0.47, 0.07, 0], [0.46, 0.02, 0]], 0.012, metal()); pipe(e, [[0.34, 0.15, -0.03], [0.24, 0.1, -0.07], [0.06, 0.09, -0.03]], 0.008, paint(0xb06a3a, 0.9, 0.3)); pipe(e, [[0.425, 0.13, 0.01], [0.5, 0.13, 0.01], [0.56, 0.1, 0.01]], 0.016, metal());
  };
  if (id === 's1Tank') {
    shell(10.1, 0, skin(10.1, '#f1efe8', 'ORBITAL')); dome(0.32, -1); dome(9.81, 1);
    band(5.6, 0.5, COLOR.dark); band(9.55, 0.14, COLOR.orange); ring(0.01); ring(10.09);
    // The raceway that carries wiring past the tanks.
    box(g, 9.2, 0.05, 0.09, 5, R + 0.015, 0, paint(0xdad8d0, 0, 0.4), 0.02);
  }
  if (id === 's2Tank') {
    shell(2.6, 0, skin(2.6, '#f1efe8')); dome(0.32, -1); dome(2.3, 1);
    rod(g, 0.875 * INCH, 0.875 * INCH, 0.12, -0.075, 0, 0, metal()); band(0.1, 0.12, COLOR.orange); ring(0.01); ring(2.59);
    // Six stringers inside the skirt, seen from the joint.
    for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6 + 0.26; box(g, 0.3, 0.02, 0.05, 0.16, (R - 0.02) * Math.cos(a), (R - 0.02) * Math.sin(a), darkMetal()).rotation.x = -a; }
  }
  if (id === 's1Engines') {
    rod(g, R * 0.985, R * 0.985, 0.03, 0.56, 0, 0, darkMetal(), false, 96); shell(0.42, 0.58, paint(COLOR.dark, 0.1, 0.4)); ring(0.58, darkMetal(), 0.018); ring(0.99);
    small(0, 0, 0.4); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; small(0.42 * Math.cos(a), 0.42 * Math.sin(a), a + 2.4); }
  }
  if (id === 's2Engine') {
    // The same chamber as the nine below, 110 mm across, with the long nozzle: 330 mm at the mouth. It hangs from a cone of struts.
    const curve = new THREE.CatmullRomCurve3([[0.165, 0], [0.158, 0.07], [0.142, 0.16], [0.118, 0.26], [0.084, 0.36], [0.046, 0.44], [0.026, 0.475], [0.036, 0.51], [0.055, 0.55], [0.055, 0.7]].map(([r, h]) => new THREE.Vector3(r, h, 0))); add(g, new Round.LatheGeometry(curve.getPoints(60).map((p) => new THREE.Vector2(p.x, p.y)), 96).rotateZ(-Math.PI / 2), glow);
    for (const [r, h, t] of [[0.166, 0.003, 0.005], [0.145, 0.15, 0.003], [0.1, 0.32, 0.003], [0.06, 0.56, 0.012], [0.064, 0.69, 0.01]]) add(g, new Round.TorusGeometry(r, t, 12, 72).rotateY(Math.PI / 2), h > 0.5 ? metal() : darkMetal(), h); rod(g, 0.066, 0.066, 0.05, 0.7, 0, 0, darkMetal(), false, 48); rod(g, 0.05, 0.03, 0.05, 0.75, 0, 0, metal(), false, 36);
    // The pump beside it, the turbine's exhaust pipe, and the lines.
    rod(g, 0.062, 0.062, 0.07, 0.56, 0.17, 0, darkMetal(), false, 40); rod(g, 0.045, 0.045, 0.16, 0.63, 0.17, 0, metal(), false, 36); rod(g, 0.055, 0.055, 0.03, 0.72, 0.17, 0, metal(), false, 40); pipe(g, [[0.56, 0.2, 0.03], [0.46, 0.24, 0.04], [0.2, 0.22, 0.03], [0.06, 0.21, 0.02]], 0.02, glow); pipe(g, [[0.73, 0.14, 0], [0.79, 0.08, 0], [0.77, 0.02, 0]], 0.016, metal()); pipe(g, [[0.66, 0.2, -0.04], [0.5, 0.13, -0.09], [0.2, 0.15, -0.05]], 0.012, paint(0xb06a3a, 0.9, 0.3));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, b = a + (i % 2 ? 0.4 : -0.4); pipe(g, [[0.78, 0.035 * Math.cos(a), 0.035 * Math.sin(a)], [1.36, 0.42 * Math.cos(b), 0.42 * Math.sin(b)]], 0.011, metal()); } add(g, new Round.TorusGeometry(0.42, 0.016, 12, 96).rotateY(Math.PI / 2), darkMetal(), 1.36); rod(g, 0.026, 0.026, 0.52, 0.78, 0, 0, metal()); rod(g, 2 * INCH, 2 * INCH, 0.0127, 1.387, 0, 0, metal()); rod(g, 0.03, 0.03, 0.12, 1.27, 0, 0, metal());
  }
  if (id === 'downcomer') {
    // Foam-covered line, its bellows near the engines, and a flange at each end.
    const r = 2.25 * INCH; rod(g, r + 0.022, r + 0.022, 3.75, 0.7, 0, 0, paint(0xe2c98f, 0, 0.75)); rod(g, r, r, 0.3, 0.05, 0, 0, metal());
    for (let i = 0; i < 12; i++) add(g, new Round.TorusGeometry(r + 0.004, 0.009, 10, 48).rotateY(Math.PI / 2), metal(), 0.38 + i * 0.024);
    for (const x of [0.03, 4.46]) rod(g, r + 0.035, r + 0.035, 0.018, x, 0, 0, metal()); pipe(g, [[0.2, 0, 0.11], [2.3, 0, 0.11], [4.3, 0, 0.11]], 0.004, metal());
  }
  if (id === 'loxFlange') add(g, flangeGeometry(FINISHED, 0.1), metal());
  if (id === 'interstage') { shell(2, 0, skin(2, '#262d34')); ring(0.01); ring(1.99); for (let i = 0; i < 24; i++) { const a = (i * Math.PI) / 12; for (const x of [0.05, 1.95]) add(g, new Round.SphereGeometry(0.014, 8, 6), metal(), x, R * Math.cos(a), R * Math.sin(a)); } }
  if (id === 'computer') { box(g, 0.12, 0.16, 0.24, 0.06, 0.2, 0, paint(0x39434c, 0.7, 0.35)); box(g, 0.1, 0.012, 0.2, 0.06, 0.286, 0, paint(COLOR.green)); for (const z of [-0.06, 0, 0.06]) rod(g, 0.015, 0.015, 0.03, -0.02, 0.2, z, paint(COLOR.gold, 0.9, 0.3)); }
  if (id === 'payload') {
    const foil = paint(COLOR.gold, 0.95, 0.32), cells = paint(0x1a2f5c, 0.4, 0.18);
    box(g, 0.6, 0.55, 0.55, 0.45, 0, 0, foil, 0.03); for (const y of [0.3, -0.3]) { box(g, 0.55, 0.018, 0.55, 0.45, y, 0, cells, 0.005); for (let i = -2; i <= 2; i++) box(g, 0.55, 0.02, 0.006, 0.45, y, i * 0.1, metal(), 0.002); }
    rod(g, 0.35, 0.2, 0.15, 0, 0, 0, metal()); const dish = add(g, new Round.SphereGeometry(0.17, 40, 16, 0, Math.PI * 2, 0, 1.05).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: COLOR.white, roughness: 0.35, side: THREE.DoubleSide }), 0.94); dish.rotation.y = 0.15;
  }
  if (id === 'fuelLine') { const r = 0.05; pipe(g, [[0.88, 0.3, 0], [0.7, 0.3, 0], [0.6, 0.2, 0], [0.5, 0.12, 0]], r, metal()); for (let i = 0; i < 8; i++) add(g, new Round.TorusGeometry(r + 0.004, 0.008, 10, 40).rotateY(Math.PI / 2), metal(), 0.74 + i * 0.018, 0.3); add(g, new Round.TorusGeometry(0.24, 0.035, 16, 72).rotateY(Math.PI / 2), metal(), 0.42); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; pipe(g, [[0.4, 0.24 * Math.cos(a), 0.24 * Math.sin(a)], [0.2, 0.3 * Math.cos(a), 0.3 * Math.sin(a)], [0.02, 0.36 * Math.cos(a), 0.36 * Math.sin(a)]], 0.016, metal()); } }
  if (id === 'press') { for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.785, [y, z] = [0.34 * Math.cos(a), 0.34 * Math.sin(a)]; add(g, new Round.SphereGeometry(0.17, 48, 32), paint(0x1b1d1f, 0.3, 0.25), 0.3, y, z); rod(g, 0.02, 0.02, 0.08, 0.45, y, z, metal()); pipe(g, [[0.52, y, z], [0.58, y * 0.8, z * 0.8], [0.6, y * 0.3, z * 0.3]], 0.009, metal()); } rod(g, 0.05, 0.05, 0.1, 0.58, 0.0, 0.1, paint(COLOR.gold, 0.9, 0.3)); }
  if (id === 'tvc') for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { const a = (i / 8) * Math.PI * 2, b = a + s * 0.17, p = (r: number, k: number): [number, number] => [r * Math.cos(k), r * Math.sin(k)]; pipe(g, [[0.02, ...p(0.5, b)], [0.2, ...p(0.49, a + s * 0.2)]], 0.022, paint(COLOR.dark, 0.2, 0.4)); pipe(g, [[0.2, ...p(0.49, a + s * 0.2)], [0.29, ...p(0.485, a + s * 0.21)]], 0.012, metal()); }
  if (id === 'harness') { pipe(g, [[0.02, R - 0.05, 0.09], [0.2, R + 0.03, 0.09], [4.6, R + 0.03, 0.09], [9.2, R + 0.03, 0.09], [9.36, R - 0.05, 0.09]], 0.016, paint(0x23303a, 0, 0.5)); for (let x = 0.4; x < 9.2; x += 0.55) box(g, 0.04, 0.03, 0.05, x, R + 0.02, 0.09, paint(COLOR.orange, 0.1, 0.4), 0.006); for (const s of [-1, 1]) box(g, 0.3, 0.12, 0.16, 9.1, s * 0.0 + (s > 0 ? 0.1 : -0.1), R - 0.12, paint(COLOR.gold, 0.8, 0.35), 0.01); }
  if (id === 'gnc') { for (let i = 0; i < 3; i++) box(g, 0.09, 0.1, 0.1, 0.06, -0.2, (i - 1) * 0.14, paint(COLOR.dark, 0.2, 0.4), 0.008); box(g, 0.012, 0.16, 0.5, 0.008, -0.2, 0, metal(), 0.004); }
  if (id === 'fairing') {
    const nose = Array.from({ length: 41 }, (_, i) => { const t = i / 40; return new THREE.Vector2(Math.max(0.0001, R * Math.sqrt(1 - t ** 2.2)), 0.8 + 1.6 * t); });
    add(g, new Round.LatheGeometry([new THREE.Vector2(R, 0), new THREE.Vector2(R, 0.4), ...nose], 96).rotateZ(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: COLOR.white, roughness: 0.3, side: THREE.DoubleSide }));
    band(0.1, 0.1, COLOR.orange); ring(0.01);
    // The seam where the two halves split.
    const seam = nose.map((p) => [p.y, p.x + 0.001, 0] as [number, number, number]);
    for (const k of [1, -1]) pipe(g, [[0, k * R, 0], ...seam.filter((_, i) => i % 4 === 0).map(([x, y]) => [x, k * y, 0] as [number, number, number])], 0.005, darkMetal());
  }
  bake(g);
  return g;
}

/** The whole rocket, engine end at the origin and nose toward +x. Parts are shown as they are fitted. */
export class RocketModel {
  readonly root = new THREE.Group();
  readonly parts = {} as Record<PartId, THREE.Group>;
  constructor() { for (const { id, at } of PARTS) { const g = this.parts[id] = build(id); g.position.x = at; g.visible = false; this.root.add(g); } }
  show(which: (id: PartId) => boolean): void { for (const { id } of PARTS) this.parts[id].visible = which(id); }
}
export const LOWER: PartId[] = ['s1Tank', 'downcomer', 'fuelLine', 'press', 's1Engines', 'tvc', 'interstage', 'harness'];
