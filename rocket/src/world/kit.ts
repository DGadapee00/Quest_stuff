import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Program } from '../sim/program';
import type { Interaction } from '../vr/interaction';
import type { Sound } from './sound';
import { finer } from './grade';
import { detail, finishOf, mixed } from './surface';
import * as Round from './round';

/** What every station is handed. */
export interface Shop { scene: THREE.Scene; camera: THREE.Camera; program: Program; hands: Interaction; sound: Sound; news: (text: string, bad?: boolean) => void; travel: (place: Place) => void; /** Step back from whatever you were running. */ leave?: () => void; /** Open the guide on a page. */ help?: (page: string) => void; /** Where the player is. */ at: () => Place }
export type Place = 'lathe' | 'bench' | 'joint' | 'process' | 'mill' | 'rig' | 'haul' | 'office' | 'stand' | 'eng' | 'dev' | 'inquiry' | 'hangar' | 'pad' | 'space' | 'moon' | 'floor';

export const COLOR = { white: 0xb4b5ad, dark: 0x262d34, steel: 0xc3cad0, orange: 0xd9601a, blue: 0x25597f, gold: 0xd9a441, green: 0x14653f, rubber: 0x15181b };
const cache = new Map<string, THREE.MeshStandardMaterial>();
export function paint(color: number, metal = 0, rough = 0.42): THREE.MeshStandardMaterial {
  const key = `${color}/${metal}/${rough}`;
  let m = cache.get(key);
  if (!m) { cache.set(key, m = detail(new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough }))); m.userData.paint = true; }
  return m;
}
export const metal = () => paint(COLOR.steel, 0.95, 0.26);
export const darkMetal = () => paint(0x4a525a, 0.9, 0.38);
export function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); parent.add(m);
  m.castShadow = m.receiveShadow = material instanceof THREE.MeshStandardMaterial && !material.transparent;
  return m;
}
/** A box with broken edges, as a machinist would leave them. `edge` is the radius in meters, 14 mm at most. */
export function box(p: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, edge?: number): THREE.Mesh {
  const least = Math.min(w, h, d), most = Math.max(w, h, d);
  return add(p, new RoundedBoxGeometry(w, h, d, (most < 0.06 ? 1 : 2) * finer, Math.min(edge ?? 0.012, 0.014, least * 0.3)), m, x, y, z);
}
/** A cylinder lying along x, starting at x. */
export const rod = (p: THREE.Object3D, r0: number, r1: number, length: number, x: number, y: number, z: number, m: THREE.Material, open = false, sides = 48) =>
  add(p, new Round.CylinderGeometry(r1, r0, length, sides, 1, open).rotateZ(-Math.PI / 2).translate(length / 2, 0, 0), m, x, y, z);
/** A solid of revolution standing up. The outline is [radius, height] and is rounded off between points. */
export function turned(p: THREE.Object3D, outline: [number, number][], m: THREE.Material, x = 0, y = 0, z = 0, smooth = 40): THREE.Mesh {
  const points = new THREE.CatmullRomCurve3(outline.map(([r, h]) => new THREE.Vector3(r, h, 0)), false, 'centripetal').getPoints(smooth).map((q) => new THREE.Vector2(Math.max(0.0001, q.x), q.y));
  return add(p, new Round.LatheGeometry(points, 48), m, x, y, z);
}
export function pipe(p: THREE.Object3D, points: [number, number, number][], radius: number, m: THREE.Material): THREE.Mesh {
  return add(p, new Round.TubeGeometry(new THREE.CatmullRomCurve3(points.map((q) => new THREE.Vector3(...q)), false, 'catmullrom', 0.25), points.length * 14, radius, 14), m);
}

const isPlain = (m: THREE.MeshStandardMaterial): boolean => !!(m.userData.paint || m.userData.mixed) && m.side === THREE.FrontSide;
/** Join everything still in this group into one mesh per material. Do this only where nothing moves on its own. */
export function bake(group: THREE.Object3D, shadows = true): void {
  group.updateMatrixWorld(true);
  const home = group.matrixWorld.clone().invert(), sets = new Map<string, THREE.Mesh[]>();
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || Array.isArray(o.material)) return;
    for (let up: THREE.Object3D | null = o; up && up !== group; up = up.parent) if (up.userData.target || up.userData.live) return;
    // Plain paints go together whatever their color.
    // A paint seen from both sides stays on its own, or its back would vanish.
    const m = o.material as THREE.MeshStandardMaterial, plain = isPlain(m), key = plain ? `${m.userData.mixed ?? finishOf(m.metalness, m.roughness)}/${o.castShadow}` : m.uuid; const had = sets.get(key); if (had) had.push(o); else sets.set(key, [o]);
  });
  for (const meshes of sets.values()) {
    if (meshes.length < 2) { if (!shadows) meshes[0].castShadow = false; continue; }
    const first = meshes[0].material as THREE.MeshStandardMaterial, plain = isPlain(first), material = plain ? mixed(first.userData.mixed ?? finishOf(first.metalness, first.roughness)) : first;
    const pieces = meshes.map((m) => {
      const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(home.clone().multiply(m.matrixWorld));
      for (const name of Object.keys(g.attributes)) if (!(plain ? ['position', 'normal', 'color', 'finish'] : ['position', 'normal', 'uv']).includes(name)) g.deleteAttribute(name);
      const its = m.material as THREE.MeshStandardMaterial;
      if (plain && !its.userData.mixed) { const n = g.attributes.position.count, tint = new Uint16Array(n * 3), feel = new Uint8Array(n * 4), of = [its.color.r, its.color.g, its.color.b].map((v) => Math.round(Math.min(1, v) * 65535)), [a, b] = [Math.round(its.metalness * 255), Math.round(its.roughness * 255)]; for (let i = 0; i < n; i++) { tint.set(of, i * 3); feel[i * 4] = a; feel[i * 4 + 1] = b; } g.setAttribute('color', new THREE.BufferAttribute(tint, 3, true)); g.setAttribute('finish', new THREE.BufferAttribute(feel, 4, true)); }
      g.clearGroups(); return g;
    });
    const whole = mergeGeometries(pieces); if (!whole) continue;
    for (const m of meshes) { m.removeFromParent(); m.geometry.dispose(); }
    const joined = add(group, whole, material); joined.castShadow = shadows && meshes.some((m) => m.castShadow); joined.receiveShadow = meshes.some((m) => m.receiveShadow);
  }
}

// ---- painted surfaces ----
export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8 * finer;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
/** Soft blotches and fine grain. They wrap at the edges, so the result tiles. */
export function grain(g: CanvasRenderingContext2D, size: number, tones: string[], blotches: number, specks: number, strength = 0.1): void {
  for (let i = 0; i < blotches; i++) {
    const [x, y, r] = [Math.random() * size, Math.random() * size, size * (0.04 + Math.random() * 0.14)];
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      if (x + dx < -r || x + dx > size + r || y + dy < -r || y + dy > size + r) continue;
      const f = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r), tone = tones[i % tones.length];
      f.addColorStop(0, tone); f.addColorStop(1, `${tone.slice(0, 7)}00`); g.globalAlpha = strength; g.fillStyle = f; g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
    }
  }
  for (let i = 0; i < specks; i++) { g.globalAlpha = 0.05 + Math.random() * 0.12; g.fillStyle = tones[i % tones.length]; g.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 1.6, 1 + Math.random() * 1.6); }
  g.globalAlpha = 1;
}

export function sign(parent: THREE.Object3D, words: string, width: number, x: number, y: number, z: number): THREE.Mesh {
  const t = canvasTexture(768, 144, (g) => { g.fillStyle = '#182632'; g.beginPath(); g.roundRect(2, 2, 764, 140, 40); g.fill(); g.fillStyle = '#f4f7f9'; g.font = '650 78px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(words, 384, 76, 700); });
  return add(parent, new THREE.PlaneGeometry(width, (width * 144) / 768), new THREE.MeshBasicMaterial({ map: t, toneMapped: false, transparent: true }), x, y, z);
}
