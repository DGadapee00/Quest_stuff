import * as THREE from 'three';
import { finer } from '../world/grade';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const INK = { bg: '#14202b', card: '#1f303f', line: '#35506a', text: '#f2f6f9', dim: '#9fb4c5', on: '#ff8a3d', good: '#63d297', bad: '#ff6b6b', button: '#2d4a63' };
interface Hit { label?: string; x: number; y: number; w: number; h: number; press: (across: number) => void }

/** A screen in the world: one canvas, one draw call, any number of buttons. Repainted only when `key` changes. */
export class Panel {
  readonly mesh: THREE.Mesh;
  readonly canvas = document.createElement('canvas');
  private readonly c: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private hits: Hit[] = [];
  private key = '';

  constructor(readonly w: number, readonly h: number, meters: number) {
    this.canvas.width = w * finer; this.canvas.height = h * finer; // twice as crisp, where there is power for it
    this.c = this.canvas.getContext('2d')!; this.c.scale(finer, finer);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = finer > 1 ? 16 : 4;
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
    if (press) this.hits.push({ label, x, y, w, h, press });
  }
  measure(s: string, size: number): number { this.c.font = `450 ${size}px system-ui, sans-serif`; return this.c.measureText(s).width; }
  /** Lay something out without drawing it, to see how far it comes. */
  ghost<T>(lay: () => T): T { const n = this.hits.length, was = this.c.globalAlpha; this.c.globalAlpha = 0; try { return lay(); } finally { this.c.globalAlpha = was; this.hits.length = n; } }
  /** One outline, moved and scaled. */
  fill(path: Path2D, m: [number, number, number, number, number, number], color: string): void { this.c.save(); this.c.transform(...m); this.c.fillStyle = color; this.c.fill(path); this.c.restore(); }
  /** Somewhere to press that something else has drawn. */
  zone(label: string, x: number, y: number, w: number, h: number, press: () => void): void { this.hits.push({ label, x, y, w, h, press }); }
  /** Text over several lines. Returns the y below the last one. */
  wrap(s: string, x: number, y: number, size: number, width: number, color = INK.text): number {
    this.c.font = `450 ${size}px system-ui, sans-serif`;
    let line = '';
    for (const word of s.split(' ')) {
      const more = line ? `${line} ${word}` : word;
      if (line && this.c.measureText(more).width > width) { this.text(line, x, y, size, color); y += size * 1.32; line = word; } else line = more;
    }
    this.text(line, x, y, size, color);
    return y + size * 1.32;
  }
  /** A track to press anywhere along. `at` and the answer run from 0 to 1. */
  slider(x: number, y: number, w: number, h: number, at: number, set: (at: number) => void): void {
    this.box(x, y + h / 2 - 5, w, 10, '#0b1218'); this.box(x, y + h / 2 - 5, Math.max(10, w * at), 10, INK.on); this.dot(x + w * at, y + h / 2, 13, INK.text);
    this.hits.push({ x: x - 14, y, w: w + 28, h, press: (across) => set(Math.max(0, Math.min(1, (across * (w + 28) - 14) / w))) });
  }
  /** Somewhere to press that wants to know how far along, 0 to 1. */
  track(label: string, x: number, y: number, w: number, h: number, press: (across: number) => void): void { this.hits.push({ label, x, y, w, h, press }); }
  /** An outline round a button, to point it out. `nth` tells two with the same words apart. */
  ring(label: string, nth = 0): void { const b = this.hits.filter((q) => q.label === label)[nth]; if (!b) return; this.c.strokeStyle = INK.on; this.c.lineWidth = 7; this.c.beginPath(); this.c.roundRect(b.x - 7, b.y - 7, b.w + 14, b.h + 14, 16); this.c.stroke(); }
  /** The middle of the button that says this, or undefined. */
  find(label: string): [number, number] | undefined { const b = this.hits.find((q) => q.label === label) ?? this.hits.find((q) => q.label?.startsWith(label)); return b && [b.x + b.w / 2, b.y + b.h / 2]; }
  path(points: [number, number][], color: string, width = 3): void {
    this.c.strokeStyle = color; this.c.lineWidth = width; this.c.beginPath();
    points.forEach(([x, y], i) => i ? this.c.lineTo(x, y) : this.c.moveTo(x, y)); this.c.stroke();
  }
  /** Many small filled shapes at once, as for a stress picture. Each is a list of corners and a color. */
  shapes(list: { at: [number, number][]; fill: string }[]): void { this.c.lineWidth = 0.7; for (const { at, fill } of list) { this.c.fillStyle = this.c.strokeStyle = fill; this.c.beginPath(); at.forEach(([x, y], i) => i ? this.c.lineTo(x, y) : this.c.moveTo(x, y)); this.c.closePath(); this.c.fill(); this.c.stroke(); } }
  /** A line of code. */
  code(s: string, x: number, y: number, size: number, color: string, fit: number): void { this.c.font = `600 ${size}px ui-monospace, Menlo, Consolas, monospace`; this.c.textAlign = 'left'; this.c.textBaseline = 'middle'; this.c.fillStyle = color; this.c.fillText(s, x, y, fit); }
  dot(x: number, y: number, r: number, color: string): void { this.c.fillStyle = color; this.c.beginPath(); this.c.arc(x, y, r, 0, Math.PI * 2); this.c.fill(); }
  /** Press at a texture coordinate. Returns false on empty space. */
  press(uv: THREE.Vector2): boolean {
    const [x, y] = [uv.x * this.w, (1 - uv.y) * this.h];
    const hit = this.hits.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    hit?.press((x - hit.x) / hit.w);
    return !!hit;
  }
}
