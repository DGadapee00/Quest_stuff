import * as THREE from 'three';
import type { Program } from '../sim/program';
import type { Interaction } from '../vr/interaction';
import type { Sound } from './sound';

/** What every station is handed. */
export interface Shop { scene: THREE.Scene; program: Program; hands: Interaction; sound: Sound; news: (text: string, bad?: boolean) => void; travel: (place: Place) => void }
export type Place = 'lathe' | 'bench' | 'joint' | 'hangar' | 'pad';

export const COLOR = { white: 0xf3f1ea, dark: 0x2b333b, steel: 0xb4bec7, orange: 0xff8a3d, blue: 0x3f7fb5, floor: 0x9aa3a8, gold: 0xd9a441, green: 0x1f7a4d };
const cache = new Map<string, THREE.MeshStandardMaterial>();
export function paint(color: number, metal = 0, rough = 0.75): THREE.MeshStandardMaterial {
  const key = `${color}/${metal}/${rough}`;
  let m = cache.get(key);
  if (!m) cache.set(key, m = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough }));
  return m;
}
export const metal = () => paint(COLOR.steel, 0.55, 0.35);
export function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); parent.add(m); return m;
}
export const box = (p: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => add(p, new THREE.BoxGeometry(w, h, d), m, x, y, z);
/** A cylinder lying along x, starting at x. */
export const rod = (p: THREE.Object3D, r0: number, r1: number, length: number, x: number, y: number, z: number, m: THREE.Material, open = false, sides = 32) =>
  add(p, new THREE.CylinderGeometry(r1, r0, length, sides, 1, open).rotateZ(-Math.PI / 2).translate(length / 2, 0, 0), m, x, y, z);

export function sign(parent: THREE.Object3D, words: string, width: number, x: number, y: number, z: number): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const g = c.getContext('2d')!; g.fillStyle = '#14202b'; g.fillRect(0, 0, 512, 96); g.fillStyle = '#f2f6f9'; g.font = '700 52px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(words, 256, 51, 490);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return add(parent, new THREE.PlaneGeometry(width, (width * 96) / 512), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }), x, y, z);
}
