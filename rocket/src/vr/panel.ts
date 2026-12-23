import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const INK = { bg: '#14202b', card: '#1f303f', line: '#35506a', text: '#f2f6f9', dim: '#9fb4c5', on: '#ff8a3d', good: '#63d297', bad: '#ff6b6b', button: '#2d4a63' };
interface Hit { x: number; y: number; w: number; h: number; press: () => void }

/** A screen in the world: one canvas, one draw call, any number of buttons. Repainted only when `key` changes. */
export class Panel {
  readonly mesh: THREE.Mesh;
  private readonly canvas = document.createElement('canvas');
  private readonly c: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private hits: Hit[] = [];
  private key = '';

  constructor(readonly w: number, readonly h: number, meters: number) {
    this.canvas.width = w; this.canvas.height = h;
    this.c = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = 4;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(meters, (meters * h) / w), new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false }));
    // The screen's case. It cannot be pressed.
    const deep = 0.022, high = (meters * h) / w, shell = new THREE.Mesh(new RoundedBoxGeometry(meters + 0.03, high + 0.03, deep, 4, 0.0105), new THREE.MeshStandardMaterial({ color: 0x20272d, roughness: 0.35, metalness: 0.4 }));
    shell.position.z = -deep / 2 - 0.001; shell.raycast = () => {}; shell.castShadow = true; this.mesh.add(shell);
    this.mesh.userData.target = { kind: 'panel', panel: this };
  }
  /** False until the first paint. A screen seen from across the room should not be blank. */
  get painted(): boolean { return this.key !== ''; }
  draw(key: string, paint: (p: Panel) => void): void {
    if (key === this.key) return;
    this.key = key; this.hits = [];
    this.c.fillStyle = INK.bg; this.c.fillRect(0, 0, this.w, this.h);
    paint(this);
    this.texture.needsUpdate = true;
  }
  box(x: number, y: number, w: number, h: number, fill: string): void { if (w <= 0) return; this.c.fillStyle = fill; this.c.beginPath(); this.c.roundRect(x, y, w, h, Math.min(12, w / 2, h / 2)); this.c.fill(); }
  /** `fit` shrinks the text to a width, so long names cannot run into the next column. */
  text(s: string, x: number, y: number, size = 28, color = INK.text, fit?: number, align: CanvasTextAlign = 'left', bold = false): void {
    this.c.font = `${bold ? 650 : 450} ${size}px system-ui, sans-serif`; this.c.textAlign = align; this.c.textBaseline = 'middle'; this.c.fillStyle = color;
    if (fit) this.c.fillText(s, x, y, fit); else this.c.fillText(s, x, y);
  }
  button(label: string, x: number, y: number, w: number, h: number, press: (() => void) | null, on = false): void {
    this.box(x, y, w, h, on ? INK.on : press ? INK.button : INK.card);
    this.text(label, x + w / 2, y + h / 2 + 1, Math.min(28, h * 0.5), on ? '#1c1208' : press ? INK.text : '#6d8396', w - 16, 'center', true);
    if (press) this.hits.push({ x, y, w, h, press });
  }
  path(points: [number, number][], color: string, width = 3): void {
    this.c.strokeStyle = color; this.c.lineWidth = width; this.c.beginPath();
    points.forEach(([x, y], i) => i ? this.c.lineTo(x, y) : this.c.moveTo(x, y)); this.c.stroke();
  }
  dot(x: number, y: number, r: number, color: string): void { this.c.fillStyle = color; this.c.beginPath(); this.c.arc(x, y, r, 0, Math.PI * 2); this.c.fill(); }
  /** Press at a texture coordinate. Returns false on empty space. */
  press(uv: THREE.Vector2): boolean {
    const [x, y] = [uv.x * this.w, (1 - uv.y) * this.h];
    const hit = this.hits.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    hit?.press();
    return !!hit;
  }
}
