import * as THREE from 'three';
import { num, yes, type Notes, type RecipeId } from '../sim/shop/process';
import { detail } from './surface';
import { COLOR, add, box, canvasTexture, darkMetal, metal, paint, pipe, rod } from './kit';
import * as Round from './round';

/** The newer parts on the bench, drawn from what has been done to them. Same rules as process-models.ts. */
type G = THREE.Object3D;
const two = (m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial => { const c = m.clone(); c.side = THREE.DoubleSide; return detail(c); };
const alu = () => paint(0xd3d8dc, 0.9, 0.34), brass = () => paint(COLOR.gold, 0.9, 0.3), red = () => paint(0xc22a22, 0, 0.5), copper = () => paint(0xb06a3a, 0.9, 0.3), ink = () => paint(COLOR.dark, 0.2, 0.45);
const ring = (g: G, r: number, t: number, x: number, m: THREE.Material, y = 0, z = 0, arc = Math.PI * 2, from = 0) => { const o = add(g, new Round.TorusGeometry(r, t, 14, 72, arc).rotateZ(from).rotateY(Math.PI / 2), m, x, y, z); return o; };
/** A tube with its front cut away, so you can see in. */
const open = (g: G, r: number, long: number, x: number, m: THREE.Material, cut = 1.9) => add(g, new Round.CylinderGeometry(r, r, long, 96, 1, true, 0.35 + cut / 2, Math.PI * 2 - cut).rotateZ(-Math.PI / 2).rotateX(-0.9), m, x + long / 2);
const bolts = (g: G, n: number, r: number, x: number, size = 0.004, y = 0) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; add(g, new Round.CylinderGeometry(size, size, size * 1.4, 6).rotateZ(Math.PI / 2), darkMetal(), x, y + r * Math.cos(a), r * Math.sin(a)); } };
const flag = (g: G, x: number, y: number, z: number) => { box(g, 0.045, 0.09, 0.003, x, y - 0.06, z, red(), 0.001); pipe(g, [[x, y, z], [x, y - 0.016, z]], 0.0015, darkMetal()); };
const capped = (g: G, n: Notes, x: number, r: number) => { if (n.open !== false) return; const m = yes(n, 'oil') ? paint(0x9aa0a0, 0.3, 0.6) : new THREE.MeshStandardMaterial({ color: 0xbfe3f2, transparent: true, opacity: 0.45, roughness: 0.15, depthWrite: false }); for (const s of [-1, 1]) rod(g, r, r, 0.022, s * x - 0.011, 0, 0, m); };

function tank(g: G, n: Notes): void {
  // One twelfth size, with the near side cut away.
  const R = 0.105, L = 0.72, skin = !n.metal ? 0 : /titan/.test(String(n.metal)) ? 0x9a958f : /steel/.test(String(n.metal)) ? 0x7a6a60 : 0xd3d8dc, m = two(paint(skin, 0.9, 0.34));
  if (!n.metal) return;
  if (n.disk && !yes(n, 'domes')) for (let i = 0; i < 3; i++) add(g, new Round.CylinderGeometry(num(n, 'disk') * 0.0875, num(n, 'disk') * 0.0875, 0.004, 96), alu(), -0.68 + i * 0.012, -0.162 + i * 0.0045, i * 0.008);
  if (!n.wall) { for (let i = 0; i < 3; i++) box(g, 0.6, 0.007, 0.3, i * 0.01, -0.06 + i * 0.009, 0, alu(), 0.002); return; }
  const together = yes(n, 'fitted'), gap = together ? 0 : 0.05, coat = n.coat === 'Conversion coat and primer' ? two(paint(0xb9c36a, 0.1, 0.6)) : n.coat === 'House paint' ? two(paint(0xf4f2ec, 0, 0.4)) : m, foam = num(n, 'foam');
  for (const [x, long] of [[-L / 2 - gap, L * 0.42], [-L / 2 + L * 0.42, L * 0.58]] as const) open(g, R, long, x, coat);
  if (foam > 0) for (const [x, long] of [[-L / 2 - gap + 0.02, L * 0.42 - 0.03], [-L / 2 + L * 0.42 + 0.01, L * 0.58 - 0.03]] as const) open(g, R + 0.003 + foam / 3000, long, x, two(paint(0xe2b56a, 0, 0.85)), 2.5);
  if (yes(n, 'domes')) for (const s of [-1, 1]) { const d = add(g, new Round.SphereGeometry(R, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ((-s * Math.PI) / 2), m, s * (L / 2 + gap * 1.4)); d.scale.x = 0.5; }
  if (n.bulk) { const d = add(g, new Round.SphereGeometry(R * 0.985, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(-Math.PI / 2), two(n.bulk === 'One sheet' ? paint(0xd3d8dc, 0.9, 0.34) : paint(0xc9a24d, 0.5, 0.4)), -L / 2 + L * 0.42 - gap / 2); d.scale.x = 0.5; }
  for (let i = 0; i < num(n, 'rings'); i++) { const count = num(n, 'rings'), x = -L / 2 + 0.03 + ((i + 0.5) / count) * (L - 0.06); add(g, new Round.RingGeometry(R * 0.8, R * 0.985, 72, 1, 1.2, 4.4).rotateY(Math.PI / 2), two(paint(0x9fb0bb, 0.8, 0.4)), x); }
  if (n.outlet === 'Cross of radial vanes') for (const x of [-L / 2 + 0.02, -L / 2 + L * 0.42 + 0.035]) for (const a of [0, Math.PI / 2]) box(g, 0.035, 0.07, 0.003, x, 0, 0, brass(), 0.001).rotation.x = a; if (n.outlet === 'Fine mesh basket') for (const x of [-L / 2 + 0.03, -L / 2 + L * 0.42 + 0.05]) rod(g, 0.024, 0.024, 0.03, x, 0, 0, paint(0x7d868c, 0.5, 0.9));
  if (n.flaw) { ring(g, R + 0.001, yes(n, 'hot') ? 0.004 : 0.0025, -L / 2 + L * 0.42, paint(yes(n, 'hot') ? 0x8c8a84 : 0xeef1f3, 0.9, 0.5), 0, 0, 4.4, 1); for (const s of [-1, 1]) ring(g, R + 0.001, 0.0025, (s * L) / 2, paint(0xeef1f3, 0.9, 0.5)); }
  capped(g, n, L / 2 + 0.06, 0.03);
}

function line(g: G, n: Notes): void {
  if (!n.metal) return;
  const m = /Copper/.test(String(n.metal)) ? copper() : /PEX/.test(String(n.metal)) ? paint(0xe8e6da, 0, 0.5) : /4130/.test(String(n.metal)) ? paint(0x7a6a60, 0.8, 0.5) : metal(), r = 0.026;
  if (!n.radius) { for (const z of [-0.05, 0.05]) rod(g, r, r, 0.62, -0.31, -0.03, z, m); return; }
  const done = yes(n, 'joined'), off = done ? 0 : 0.05, k = Math.min(0.12, 0.03 + num(n, 'radius') * 0.016);
  pipe(g, [[-0.42 - off, 0.1, 0], [-0.3 - off, 0.1, 0], [-0.3 + k - off, 0.1 - k * 0.3, 0], [-0.14 - off, 0, 0], [-0.06 - off, 0, 0]], r, m);
  rod(g, r + 0.022, r + 0.022, 0.012, -0.425 - off, 0.1, 0, metal()); bolts(g, 8, r + 0.013, -0.43 - off, 0.004, 0.1);
  if (n.flex === 'Gimbaled bellows') { for (let i = 0; i < 9; i++) ring(g, r + 0.004, 0.0052, -0.04 + i * 0.0105, metal()); for (const s of [-1, 1]) box(g, 0.13, 0.006, 0.02, 0.002, s * (r + 0.018), 0, darkMetal(), 0.002); } else if (n.flex) rod(g, r + 0.004, r + 0.004, 0.09, -0.045, 0, 0, n.flex === 'Rubber hose' ? paint(COLOR.rubber, 0, 0.8) : m);
  rod(g, r, r, 0.12, 0.055, 0, 0, m); if (n.screen && n.screen !== 'None') { rod(g, r + 0.016, r + 0.016, 0.055, 0.07, 0, 0, darkMetal()); bolts(g, 8, r + 0.009, 0.068); }
  if (n.ring !== undefined) {
    const x = 0.24 + off;
    if (yes(n, 'ring')) { ring(g, 0.1, 0.017, x, m); for (const a of [0.5, 2.6, 4.7]) pipe(g, [[0.17, 0, 0], [x - 0.02, 0.05 * Math.cos(a), 0.05 * Math.sin(a)], [x, 0.09 * Math.cos(a), 0.09 * Math.sin(a)]], 0.012, m); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; rod(g, 0.009, 0.009, 0.06, x + 0.01, 0.1 * Math.cos(a), 0.1 * Math.sin(a), m); rod(g, 0.013, 0.013, 0.008, x + 0.066, 0.1 * Math.cos(a), 0.1 * Math.sin(a), paint(COLOR.orange, 0.1, 0.4)); } }
    else { rod(g, 0.02, 0.02, 0.3, 0.17, 0, 0, m); for (let i = 0; i < 9; i++) pipe(g, [[0.19 + i * 0.031, 0, 0], [0.19 + i * 0.031, 0.06, 0]], 0.008, m); }
  }
  if (done && yes(n, 'foam')) rod(g, r + 0.02, r + 0.02, 0.07, -0.145, 0, 0, paint(0xe2b56a, 0, 0.85));
  if (yes(n, 'bond')) pipe(g, [[-0.4, 0.05, 0.03], [-0.3, 0.02, 0.05], [-0.15, -0.04, 0.05], [0.05, -0.05, 0.04], [0.09, -0.03, 0.03]], 0.004, copper());
  if (num(n, 'clamp')) for (const x of [-0.12, 0.13]) { ring(g, r + 0.004, 0.005, x, paint(COLOR.orange, 0.2, 0.4)); box(g, 0.014, 0.05, 0.014, x, -r - 0.025, 0, darkMetal(), 0.002); }
  if (n.open === false) for (const [x, y] of [[-0.44, 0.1]] as const) rod(g, r + 0.024, r + 0.024, 0.02, x - 0.012, y, 0, paint(0xbfe3f2, 0, 0.2));
}

let weave: THREE.MeshStandardMaterial | undefined;
/** Black fiber laid at crossing angles. */
const fiber = () => weave ??= new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.25, map: canvasTexture(256, 256, (c) => { c.fillStyle = '#17191b'; c.fillRect(0, 0, 256, 256); for (let i = -16; i < 32; i++) for (const s of [1, -1]) { c.strokeStyle = s > 0 ? 'rgba(95,102,108,.5)' : 'rgba(58,63,68,.55)'; c.lineWidth = 5; c.beginPath(); c.moveTo(i * 16, s > 0 ? 0 : 256); c.lineTo(i * 16 + 110, s > 0 ? 256 : 0); c.stroke(); } }, [4, 2]) });
function press(g: G, n: Notes): void {
  if (!n.liner) return;
  const bare = n.liner === 'Titanium' ? paint(0x9a958f, 0.9, 0.3) : n.liner === '4130 steel' ? paint(0x7a6a60, 0.8, 0.5) : alu(), wrap = !yes(n, 'wound') || n.wrap === 'None' ? bare : n.wrap === 'Glass fiber' ? paint(0xb9c79a, 0.05, 0.3) : fiber(), r = 0.085 + (yes(n, 'wound') ? num(n, 'burst') / 1.6e6 : 0);
  for (const x of [-0.3, -0.09]) { add(g, new Round.SphereGeometry(r, 64, 40), wrap, x, 0.01, 0); for (const s of [-1, 1]) add(g, new Round.CylinderGeometry(0.016, 0.022, 0.03, 32), bare, x, 0.01 + s * (r + 0.008), 0); }
  if (n.set !== undefined) { rod(g, 0.032, 0.032, 0.07, 0.13, 0.02, 0, brass()); add(g, new Round.CylinderGeometry(0.03, 0.036, 0.06, 40), alu(), 0.165, 0.075, 0); add(g, new Round.CylinderGeometry(0.007, 0.007, 0.04, 16), darkMetal(), 0.165, 0.12, 0); const dial = add(g, new Round.CylinderGeometry(0.026, 0.026, 0.014, 40).rotateX(Math.PI / 2), paint(COLOR.white, 0, 0.4), 0.165, 0.02, 0.045); ring(g, 0.026, 0.003, 0, darkMetal()).position.copy(dial.position); g.children[g.children.length - 1].rotation.y = Math.PI / 2; box(g, 0.002, 0.018, 0.002, 0.169, 0.028, 0.053, red()).rotation.z = -0.5; }
  if (n.relief !== undefined) { add(g, new Round.CylinderGeometry(0.016, 0.016, 0.07, 32), alu(), 0.27, 0.06, 0); add(g, new Round.CylinderGeometry(0.02, 0.02, 0.02, 6), brass(), 0.27, 0.03, 0); }
  if (n.start) for (let i = 0; i < (n.start === 'One solenoid' ? 1 : 2); i++) { const [x, y] = n.start === 'Two side by side' ? [0.05, i * 0.075 - 0.02] : [0.03 + i * 0.05, 0.02]; box(g, 0.036, 0.036, 0.036, x, y, 0, brass(), 0.004); add(g, new Round.CylinderGeometry(0.013, 0.013, 0.045, 28), ink(), x, y + 0.038, 0); }
  if (yes(n, 'built')) { const m = metal(); pipe(g, [[-0.3, 0.12, 0], [-0.3, 0.145, 0], [-0.2, 0.15, 0], [-0.09, 0.145, 0], [0, 0.11, 0], [0.035, 0.05, 0]], 0.006, m); pipe(g, [[0.06, 0.02, 0], [0.13, 0.02, 0]], 0.006, m); for (const s of [-1, 1]) pipe(g, [[0.2, 0.02, 0], [0.25, 0.02, 0], [0.3, 0.02 + s * 0.05, 0], [0.4, 0.02 + s * 0.05, 0]], 0.006, m); if (n.check && n.check !== 'One shared line') for (const s of [-1, 1]) for (let i = 0; i < (String(n.check).startsWith('Two') ? 2 : 1); i++) rod(g, 0.011, 0.011, 0.024, 0.32 + i * 0.035, 0.02 + s * 0.05, 0, brass(), false, 6); if (yes(n, 'diffuse')) for (const s of [-1, 1]) add(g, new Round.SphereGeometry(0.022, 32, 20), paint(0x8d979e, 0.6, 0.85), 0.415, 0.02 + s * 0.05, 0); }
  capped(g, n, 0.45, 0.02);
}

/** Curved vanes on a disk, like a flower. */
function impeller(g: G, r: number, x: number, m: THREE.Material): void {
  rod(g, r, r, 0.006, x, 0, 0, m, false, 80); rod(g, r * 0.42, r * 0.24, r * 0.62, x + 0.005, 0, 0, m, false, 48);
  for (let k = 0; k < 7; k++) { const shape = new THREE.Shape(), a0 = (k / 7) * Math.PI * 2, at = (t: number, w: number): [number, number] => { const q = r * (0.3 + 0.68 * t), a = a0 + t * 1.05 + w / q; return [q * Math.cos(a), q * Math.sin(a)]; }; for (let i = 0; i <= 12; i++) i ? shape.lineTo(...at(i / 12, 0)) : shape.moveTo(...at(0, 0)); for (let i = 12; i >= 0; i--) shape.lineTo(...at(i / 12, 0.003)); add(g, new THREE.ExtrudeGeometry(shape, { depth: r * 0.3, bevelEnabled: false }).rotateY(Math.PI / 2), m, x + 0.004); }
}
function pump(g: G, n: Notes): void {
  const S = 1.7, shut = yes(n, 'closed'), fit = yes(n, 'fitted'), away = fit ? 0 : 0.09, metalOf = (v: unknown) => /Titan/.test(String(v)) ? paint(0x9a958f, 0.9, 0.35) : /Bronze/.test(String(v)) ? paint(0xa87a3d, 0.9, 0.35) : /alum/.test(String(v)) ? alu() : metal();
  if (n.shaft) { const r = (num(n, 'shaft') / 2000) * S; rod(g, r, r, 0.56, -0.28, 0, 0, metalOf(n.shaftMetal)); for (const x of [-0.285, 0.275]) rod(g, r * 0.6, r * 0.6, 0.02, x, 0, 0, darkMetal()); }
  if (n.impeller) { impeller(g, (num(n, 'ox') / 2000) * S, -0.18 - away, metalOf(n.impeller)); impeller(g, (num(n, 'fuel') / 2000) * S, 0.0 - away * 0.4, metalOf(n.impeller)); }
  if (n.wheel) { const x = 0.2 + away, m = n.wheel === 'Inconel 718' ? paint(0xb8ab92, 0.9, 0.35) : metalOf(n.wheel); rod(g, 0.066, 0.066, 0.016, x, 0, 0, m, false, 80); for (let i = 0; i < 61; i++) { const a = (i / 61) * Math.PI * 2, b = add(g, new THREE.BoxGeometry(0.014, 0.02, 0.0022), m, x + 0.008, 0.075 * Math.cos(a), 0.075 * Math.sin(a)); b.rotation.set(a, 0.55, 0, 'XYZ'); } for (let i = 0; i < num(n, 'grinds'); i++) add(g, new Round.CircleGeometry(0.006, 24).rotateY(Math.PI / 2), paint(0xf4f6f7, 0.95, 0.12), x + 0.0165, 0.05 * Math.cos(i * 1.9), 0.05 * Math.sin(i * 1.9)); }
  if (n.cage) for (const x of [-0.095, 0.12]) { const r = (num(n, 'shaft', 20) / 2000) * S; ring(g, r + 0.004, 0.004, x, metal()); ring(g, r + 0.02, 0.004, x, metal()); for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2; add(g, new Round.SphereGeometry(0.0058, 16, 12), paint(0xf0f3f5, 0.95, 0.08), x, (r + 0.012) * Math.cos(a), (r + 0.012) * Math.sin(a)); } if (n.cage === 'Glass and Teflon') ring(g, r + 0.012, 0.0035, x + 0.004, paint(0xe9e2cf, 0, 0.6)); }
  if (n.seals) for (const x of [-0.06, -0.045]) ring(g, 0.032, 0.004, x, ink());
  if (n.ring) ring(g, (num(n, 'ox', 50) / 2000) * S + 0.004, 0.003, -0.16 - away, n.ring === 'Kel-F plastic' ? paint(0xf6f2e2, 0, 0.35) : metalOf(n.ring));
  if (shut) {
    const h = two(paint(0xaeb5ba, 0.85, 0.42)); open(g, 0.062, 0.12, -0.24, h); open(g, 0.094, 0.13, -0.05, h); open(g, 0.104, 0.09, 0.16, two(paint(0x8f8574, 0.85, 0.45)));
    for (const [x, r, t] of [[-0.175, 0.066, 0.017], [0.01, 0.102, 0.02], [0.18, 0.108, 0.018]] as const) { ring(g, r, t, x, x > 0.1 ? paint(0x8f8574, 0.85, 0.45) : paint(0xaeb5ba, 0.85, 0.42), 0, 0, 4.5, 0.95); }
    pipe(g, [[-0.175, 0.05, -0.06], [-0.175, 0.1, -0.07], [-0.175, 0.17, -0.07]], 0.016, metal()); pipe(g, [[0.01, 0.08, -0.07], [0.01, 0.13, -0.08], [0.01, 0.18, -0.08]], 0.016, copper()); bolts(g, 14, 0.1, 0.085); if (n.seals === 'Two seals, helium fed between, drained both sides') pipe(g, [[-0.053, 0.03, -0.03], [-0.053, 0.09, -0.05], [-0.053, 0.15, -0.05]], 0.005, paint(0x4fa3c7, 0.4, 0.35));
  }
  capped(g, n, 0.29, 0.06);
}

function valves(g: G, n: Notes): void {
  const built = yes(n, 'built'), m = /Ti/.test(String(n.body)) ? paint(0x9a958f, 0.9, 0.38) : /Carbon/.test(String(n.body)) ? paint(0x7a6a60, 0.8, 0.5) : /alum/.test(String(n.body)) ? alu() : metal(), x0 = built ? 0 : -0.16;
  if (n.body) { open(g, 0.095, 0.17, x0 - 0.085, two(m as THREE.MeshStandardMaterial)); for (const s of [-1, 1]) { rod(g, 0.062, 0.062, 0.06, x0 + (s > 0 ? 0.085 : -0.145), 0, 0, m, true); add(g, new Round.RingGeometry(0.058, 0.108, 72).rotateY(Math.PI / 2), two(m as THREE.MeshStandardMaterial), x0 + s * 0.145); rod(g, 0.108, 0.108, 0.016, x0 + s * 0.153 - 0.008, 0, 0, m, false, 72); bolts(g, 12, 0.092, x0 + s * 0.163); } add(g, new Round.CylinderGeometry(0.026, 0.032, 0.06, 40), m, x0, 0.115, 0); }
  if (n.finish) { const x = built ? 0 : 0.12, dull = Math.min(1, num(n, 'finish') / 45), ball = new THREE.Mesh(new Round.SphereGeometry(0.066, 72, 48), paint(0xdfe5e9, 0.97, Math.round((0.05 + dull * 0.5) * 20) / 20)); ball.position.x = x; g.add(ball); ball.castShadow = true; for (const s of [-1, 1]) add(g, new Round.CircleGeometry(0.036, 48).rotateY((s * Math.PI) / 2), paint(0x0c0e10, 0, 0.9), x + s * 0.0575); add(g, new Round.CylinderGeometry(0.012, 0.012, 0.09, 28), metal(), x, 0.095, 0); if (n.vent && n.vent !== 'No hole') add(g, new Round.CircleGeometry(0.003, 16), paint(0x0c0e10, 0, 0.9), x - 0.03, 0.02, 0.0565); }
  if (n.seal) for (const s of [-1, 1]) ring(g, 0.05, 0.006, built ? s * 0.052 : 0.27 + s * 0.012, n.seal === 'Buna-N rubber' ? paint(COLOR.rubber, 0, 0.7) : paint(0xf4f1e4, 0, 0.35));
  if (built) { add(g, new Round.CylinderGeometry(0.044, 0.044, 0.1, 48), ink(), 0, 0.2, 0); add(g, new Round.CylinderGeometry(0.047, 0.047, 0.01, 48), brass(), 0, 0.153, 0); add(g, new Round.CylinderGeometry(0.03, 0.03, 0.018, 48), paint(COLOR.orange, 0.1, 0.4), 0, 0.258, 0); if (n.opens) for (const s of [-1, 1]) pipe(g, [[s * 0.044, 0.19, 0], [s * 0.075, 0.19, 0], [s * 0.085, 0.16, -0.02], [s * 0.085, 0.12, -0.04]], 0.005, copper()); }
  capped(g, n, built ? 0.17 : 0.33, 0.1);
}

function gasgen(g: G, n: Notes): void {
  if (n.metal) { const hot = num(n, 'burned') > 0, m = /alum/.test(String(n.metal)) ? alu() : hot ? paint(0x8d7a86, 0.9, 0.34) : metal(), long = 0.1 + num(n, 'mix') * 0.018, x = -0.2; rod(g, 0.06, 0.06, long, x, 0, 0, m, false, 72); rod(g, 0.074, 0.074, 0.018, x - 0.018, 0, 0, m, false, 72); bolts(g, 12, 0.067, x - 0.021); add(g, new Round.SphereGeometry(0.056, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(Math.PI / 2), m, x - 0.018).scale.x = 0.7; ring(g, 0.062, 0.004, x + long * 0.5, m); rod(g, 0.06, 0.034, 0.05, x + long, 0, 0, m, false, 64);
    for (const [s, c] of [[1, metal()], [-1, copper()]] as const) pipe(g, [[x - 0.045, s * 0.03, 0], [x - 0.09, s * 0.05, 0], [x - 0.1, s * 0.1, 0]], 0.009, c);
    if (n.duct) { const e = x + long + 0.05; pipe(g, [[e - 0.004, 0, 0], [e + 0.06, 0, 0], [e + 0.12, 0.03, 0], [e + 0.15, 0.1, 0]], 0.03, m); if (n.duct === 'Tube with a bellows') for (let i = 0; i < 6; i++) ring(g, 0.032, 0.005, e + 0.006 + i * 0.01, metal()); add(g, new Round.CylinderGeometry(0.052, 0.052, 0.014, 56), m, e + 0.155, 0.112, 0); } }
  if (n.spark) { const x = n.metal ? -0.16 : 0, y = n.metal ? 0.06 : 0; add(g, new Round.CylinderGeometry(0.012, 0.012, 0.045, 28), brass(), x, y + 0.02, 0); add(g, new Round.CylinderGeometry(0.008, 0.01, 0.05, 28), paint(0xf6f4ee, 0, 0.25), x, y + 0.06, 0); const boxes = n.spark === 'Spark torch, two exciters' ? 2 : String(n.spark).startsWith('Spark') ? 1 : 0; for (let i = 0; i < boxes; i++) { box(g, 0.07, 0.045, 0.045, x + 0.12 + i * 0.09, y + 0.075, 0, n.pot === 'Potted solid' ? paint(0x23303a, 0, 0.3) : paint(0x56646e, 0.6, 0.4), 0.004); pipe(g, [[x, y + 0.085, 0], [x + 0.03, y + 0.12, 0], [x + 0.12 + i * 0.09, y + 0.115, 0], [x + 0.12 + i * 0.09, y + 0.095, 0]], 0.003, red()); } }
  capped(g, n, 0.36, 0.02);
}

function tvc(g: G, n: Notes): void {
  const bellShape = new THREE.CatmullRomCurve3([[0.13, 0], [0.112, 0.06], [0.076, 0.15], [0.04, 0.21], [0.052, 0.25], [0.066, 0.29], [0.066, 0.33]].map(([r, h]) => new THREE.Vector3(r, h, 0))).getPoints(40).map((p) => new THREE.Vector2(p.x, p.y));
  const lean = yes(n, 'built') ? THREE.MathUtils.clamp(num(n, 'off', 1.6) * 0.03, -0.09, 0.09) : 0, e = new THREE.Group(); g.add(e); e.position.x = 0.2; e.rotation.z = lean;
  add(e, new Round.LatheGeometry(bellShape, 64).rotateZ(Math.PI / 2), two(paint(0x6d6660, 0.9, 0.3)), 0.06 + 0.13); rod(e, 0.05, 0.05, 0.03, -0.17, 0, 0, darkMetal());
  if (n.bearing) { const m = /alum/.test(String(n.block)) ? alu() : /Ti/.test(String(n.block)) ? paint(0x9a958f, 0.9, 0.38) : metal(); add(g, new Round.SphereGeometry(0.036, 40, 28), n.bearing === 'Woven Teflon liner' ? paint(0xd9cf9a, 0, 0.5) : n.bearing === 'Bronze bushing' ? paint(0xa87a3d, 0.9, 0.35) : m, 0, 0, 0); box(g, 0.03, 0.12, 0.12, -0.045, 0, 0, m, 0.006); bolts(g, 8, 0.046, -0.028); }
  if (n.motor) for (const s of [0, 1]) { const a = new THREE.Group(); g.add(a); const on = yes(n, 'built'); a.position.set(on ? 0.0 : -0.25, on ? (s ? 0 : 0.085) : -0.02, on ? (s ? 0.1 : 0) : s * 0.09 - 0.04); if (on) a.rotation.set(0, s ? 0.0 : 0, s ? 0 : 0); const body = n.motor === 'Hydraulic piston' ? brass() : ink(); rod(a, 0.021, 0.021, 0.1, -0.02, 0, 0, body); rod(a, 0.009, 0.009, 0.07, 0.08, 0, 0, metal()); add(a, new Round.SphereGeometry(0.013, 24, 16), metal(), 0.155); add(a, new Round.SphereGeometry(0.013, 24, 16), metal(), -0.03); if (n.motor !== 'Hydraulic piston') rod(a, 0.017, 0.017, 0.065, -0.015, 0.036, 0, paint(COLOR.orange, 0.1, 0.4)); if (yes(n, 'wired')) pipe(a, [[-0.02, 0.05, 0], [-0.07, 0.07, 0], [-0.12, 0.05, 0]], 0.0025, red()); }
  if (n.hoses) for (const s of [-1, 1]) pipe(g, n.hoses === 'Loops through the pivot' ? [[-0.05, s * 0.05, -0.06], [-0.01, s * 0.1, -0.08], [0.04, s * 0.09, -0.07], [0.05, s * 0.03, -0.04]] : [[-0.05, s * 0.05, -0.05], [0.05, s * 0.04, -0.045]], 0.008, metal());
  if (n.stop) for (const s of [-1, 1]) box(g, 0.02, 0.012, 0.03, 0.03, s * 0.066, -0.03, paint(COLOR.orange, 0.1, 0.4), 0.002);
}

function interstage(g: G, n: Notes): void {
  if (!n.skin) return;
  const R = 0.14, L = 0.3, m = two(n.metal === 'Mild steel' ? paint(0x7a6a60, 0.8, 0.5) : n.metal === 'Magnesium' ? paint(0xb9bdb6, 0.6, 0.55) : paint(0xd3d8dc, 0.9, 0.36)); open(g, R, L, -L / 2, m, 2.1);
  if (n.skin === 'Skin with stringers' && n.angle === undefined) for (let i = 0; i < 9; i++) box(g, L, 0.0015, 0.016, 0.55 + 0.012 * (i % 3), -0.163 + (i % 3) * 0.0017, -0.03 + Math.floor(i / 3) * 0.022 + (i % 3) * 0.003, alu(), 0.0004);
  if (n.skin === 'Skin with stringers' && n.angle !== undefined) for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; if (Math.cos(a - 0.67) > 0.5) continue; const b = add(g, new THREE.BoxGeometry(L, 0.013, 0.005), alu(), 0, (R - 0.008) * Math.cos(a), (R - 0.008) * Math.sin(a)); b.rotation.x = a; }
  for (const s of [-1, 1]) ring(g, R, 0.0065, (s * L) / 2, m); if (n.holes !== undefined) for (const s of [-1, 1]) bolts(g, 32, R + 0.004, (s * L) / 2 + s * 0.007, 0.0034);
  if (n.joint) { ring(g, R + 0.004, 0.0075, L * 0.22, yes(n, 'spent') ? paint(0x3a3430, 0.3, 0.8) : paint(COLOR.orange, 0.1, 0.4)); if (n.init) for (let i = 0; i < (n.init === 'One' ? 1 : 2); i++) { box(g, 0.03, 0.02, 0.02, L * 0.22, R * Math.cos(2.4 + i * 0.5) + 0.0, R * Math.sin(2.4 + i * 0.5) * -1, brass(), 0.003); } }
  for (let i = 0; i < num(n, 'springs'); i++) { const a = (i / num(n, 'springs')) * Math.PI * 2, long = 0.09 - num(n, 'squeeze') * 0.0005, at: [number, number, number][] = Array.from({ length: 40 }, (_, k) => [L * 0.22 - (k / 39) * long, (R - 0.026) * Math.cos(a) + 0.01 * Math.cos(k * 0.95), (R - 0.026) * Math.sin(a) + 0.01 * Math.sin(k * 0.95)]); add(g, new Round.TubeGeometry(new THREE.CatmullRomCurve3(at.map((p) => new THREE.Vector3(...p))), 120, 0.0018, 6), darkMetal()); }
  for (let i = 0; i < num(n, 'vents'); i++) { const a = (i / num(n, 'vents')) * Math.PI * 2; if (Math.cos(a - 0.67) > 0.5) continue; const c = add(g, new Round.CircleGeometry(0.009, 24), paint(0x0c0e10, 0, 0.9), -L * 0.3, (R + 0.0012) * Math.cos(a), (R + 0.0012) * Math.sin(a)); c.lookAt(c.getWorldPosition(new THREE.Vector3()).multiply(new THREE.Vector3(1, 3, 3))); }
  if (n.joint && !yes(n, 'armed') && n.live === false) flag(g, L * 0.22, -R - 0.01, 0.03);
}

const WIRES = [0xd23b32, 0x2f6fc0, 0xe8b13a, 0x3fa45b, 0xe8e6e0, 0x8a4fb0, 0x222222, 0xe07a2a];
function harness(g: G, n: Notes): void {
  box(g, 0.86, 0.012, 0.34, 0, -0.075, 0, paint(0x9c7b52, 0, 0.7), 0.004);
  const y = -0.055;
  if (n.awg) { const r = Math.max(0.0014, 0.0052 - num(n, 'awg') * 0.00015); if (!yes(n, 'crimped')) for (let i = 0; i < 4; i++) { add(g, new Round.TorusGeometry(0.035, 0.012, 18, 48).rotateX(Math.PI / 2), paint(WIRES[i], 0, 0.4), -0.3 + i * 0.1, y + 0.012, 0.06); } else WIRES.forEach((c, i) => { const z = (i - 3.5) * r * 2.2; pipe(g, [[-0.4, y, -0.1 + i * 0.012], [-0.3, y, -0.04 + z * 0.5], [-0.15, y + 0.002, z], [0.1, y + 0.002, z], [0.25, y, 0.02 + z * 0.8], [0.4, y, -0.06 + i * 0.024]], r, paint(c, 0, 0.4)); }); }
  if (yes(n, 'crimped')) { for (let i = 0; i < 8; i++) rod(g, 0.003, 0.0022, 0.02, 0.4, y, -0.06 + i * 0.024, brass()); if (n.gap) for (let x = -0.16; x < 0.16; x += Math.max(0.03, num(n, 'gap') / 170)) box(g, 0.01, 0.022, 0.05, x, y + 0.004, 0, ink(), 0.003); if (n.shield && n.shield !== 'Neither end') for (const x of n.shield === 'Both ends' ? [-0.2, 0.2] : [-0.2]) { ring(g, 0.018, 0.003, x, copper(), y); pipe(g, [[x, y, 0.02], [x, y, 0.06], [x, y - 0.01, 0.09]], 0.003, copper()); } }
  if (n.kind) { const m = String(n.kind).startsWith('Car') ? ink() : paint(0x3f6f8c, 0.2, 0.4); for (const s of [0, 1]) { box(g, 0.13, 0.08, 0.07, 0.33 - s * 0.16, 0.0, -0.13, n.box === 'Heater and blanket, vented' ? brass() : m, 0.006); for (const k of [-1, 1]) add(g, new Round.CylinderGeometry(0.006, 0.006, 0.014, 16), k > 0 ? red() : ink(), 0.33 - s * 0.16 + k * 0.035, 0.047, -0.13); } }
  if (n.fts) { for (let i = 0; i < (String(n.fts).startsWith('Two') ? 2 : 1); i++) { box(g, 0.09, 0.05, 0.07, -0.33 + i * 0.13, -0.02, -0.13, paint(0xd8432e, 0.1, 0.4), 0.005); add(g, new Round.CylinderGeometry(0.003, 0.003, 0.1, 10), darkMetal(), -0.33 + i * 0.13, 0.05, -0.14); } if (yes(n, 'inert')) flag(g, -0.33, 0.03, -0.09); }
}

function gnc(g: G, n: Notes): void {
  box(g, 0.62, 0.014, 0.28, 0, -0.07, 0, alu(), 0.004); for (const x of [-0.28, 0.28]) for (const z of [-0.11, 0.11]) add(g, new Round.CylinderGeometry(0.012, 0.014, 0.02, 24), yes(n, 'soft') ? paint(COLOR.rubber, 0, 0.8) : darkMetal(), x, -0.086, z);
  for (let i = 0; i < num(n, 'units'); i++) { const b = new THREE.Group(); g.add(b); b.position.set(-0.21 + i * 0.14, -0.022, 0); if (yes(n, 'upside')) b.rotation.y = Math.PI; if (yes(n, 'forced')) b.rotation.z = 0.05; box(b, 0.11, 0.08, 0.12, 0, 0, 0, n.gyros === 'Phone chip' ? paint(COLOR.green, 0, 0.5) : n.gyros === 'Spinning wheel' ? brass() : ink(), 0.006); add(b, new Round.TorusGeometry(0.03, 0.005, 16, 48).rotateX(Math.PI / 2), brass(), 0, 0.042, 0); for (const [x, w] of [[-0.012, 0.05]] as const) { box(b, w, 0.002, 0.008, x, 0.042, 0.05, paint(COLOR.orange, 0, 0.4), 0.001); const tip = add(b, new Round.ConeGeometry(0.01, 0.02, 3).rotateZ(-Math.PI / 2), paint(COLOR.orange, 0, 0.4), x + 0.034, 0.042, 0.05); tip.scale.y = 0.2; } for (const s of [-1, 1]) for (const z of [-0.045, 0.045]) add(b, new Round.CylinderGeometry(0.004, 0.004, 0.006, 6), metal(), s * 0.048, 0.043, z); }
  if (n.kp !== undefined || n.bits !== undefined) { box(g, 0.12, 0.07, 0.18, 0.23, -0.026, 0, paint(0x39434c, 0.7, 0.35), 0.006); for (const z of [-0.05, 0, 0.05]) rod(g, 0.011, 0.011, 0.02, 0.29, -0.02, z, brass()); if (num(n, 'units')) pipe(g, [[0.16, -0.02, 0.05], [0.13, 0.02, 0.07], [0.0, 0.04, 0.09], [-0.21, 0.02, 0.09], [-0.21, -0.02, 0.07]], 0.005, paint(WIRES[1], 0, 0.4)); }
}

let comb: THREE.MeshStandardMaterial | undefined;
const honey = () => comb ??= new THREE.MeshStandardMaterial({ metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide, map: canvasTexture(256, 222, (c) => { c.fillStyle = '#4b545b'; c.fillRect(0, 0, 256, 222); c.strokeStyle = '#dfe5e8'; c.lineWidth = 5; const s = 32; for (let q = -1; q < 7; q++) for (let r = -1; r < 6; r++) { const x = q * s * 1.5 * 0.89, y = (r + (q % 2 ? 0.5 : 0)) * s * 1.732 * 0.8; c.beginPath(); for (let k = 0; k < 7; k++) { const a = (k * Math.PI) / 3; c.lineTo(x + s * 0.89 * Math.cos(a), y + s * 0.92 * Math.sin(a)); } c.stroke(); } }, [9, 6]) });
function fairing(g: G, n: Notes): void {
  // Lying on its mold with the outside up. A fifth of full size.
  const prof = (grow: number, from = 0) => Array.from({ length: 41 }, (_, i) => { const t = from + ((1 - from) * i) / 40, x = t * 0.66; return new THREE.Vector2(Math.max(0.0001, (x < 0.2 ? 0.13 : 0.13 * Math.sqrt(Math.max(0, 1 - ((x - 0.2) / 0.46) ** 2.2))) + grow), x - 0.33); });
  const half = (grow: number, m: THREE.Material, from = 0, y = -0.05, flip = false) => { const o = add(g, new Round.LatheGeometry(prof(grow, from), 72, Math.PI / 2, Math.PI).rotateZ(-Math.PI / 2), m, 0, y); o.rotation.x = flip ? Math.PI : 0; return o; };
  const y = -0.07, hard = yes(n, 'cured'), skin = two(n.skin === '6061 aluminum sheet' ? paint(0xd3d8dc, 0.9, 0.34) : n.skin === 'Glass and epoxy' ? paint(0xb9c79a, 0.05, 0.3) : paint(0x1b1d1f, 0.3, hard ? 0.22 : 0.6));
  const both = yes(n, 'trimmed'), up = both ? 0.0 : y;
  if (!hard) half(-0.004, two(paint(0xc9b48a, 0, 0.6)), 0, y); if (!n.skin) return;
  half(0, skin, 0, up); if (num(n, 'core')) half(0.002 + num(n, 'core') / 5000, honey(), hard ? 0.02 : 0.16, up); if (yes(n, 'laid')) half(0.004 + num(n, 'core') / 5000, yes(n, 'shut') ? two(paint(COLOR.white, 0, 0.3)) : skin, hard ? 0 : 0.42, up);
  const t = 0.0055 + num(n, 'core') / 5000; if (both) { half(t - 0.0015, yes(n, 'shut') ? two(paint(COLOR.white, 0, 0.3)) : skin, 0, yes(n, 'shut') ? 0 : -0.012, true); }
  if (num(n, 'cork')) half(t + num(n, 'cork') / 3000, two(paint(0xb98a56, 0, 0.9)), 0.8, up);
  for (let i = 0; i < num(n, 'vents') / 2; i++) { const a = -1.1 + (2.2 * (i + 0.5)) / (num(n, 'vents') / 2), x = yes(n, 'shoulder') ? -0.11 : -0.24, c = add(g, new Round.CircleGeometry(0.008, 24), paint(0x0c0e10, 0, 0.9), x, up + (0.1325 + t) * Math.cos(a), (0.1325 + t) * Math.sin(a)); c.rotation.set(a - Math.PI / 2, 0, 0); }
  if (n.latch) for (const x of [-0.28, -0.14, 0.02]) box(g, 0.03, 0.014, 0.012, x, up, 0.137 + t, brass(), 0.002);
  if (yes(n, 'laid') && !hard && n.vac !== undefined) half(0.012 + num(n, 'core') / 5000, new THREE.MeshStandardMaterial({ color: 0xe9a0b4, transparent: true, opacity: 0.35, roughness: 0.2, side: THREE.DoubleSide, depthWrite: false }), 0, up);
}
export const MORE: Partial<Record<RecipeId, (g: G, n: Notes) => void>> = { s1Tank: tank, fuelLine: line, press, pump, valves, gasgen, tvc, interstage, harness, gnc, fairing };
