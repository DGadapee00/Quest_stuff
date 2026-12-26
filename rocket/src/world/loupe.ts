import * as THREE from 'three';
import { INK, Panel } from '../vr/panel';
import { Beat } from './beat';
import { ultra } from './grade';
import { box, darkMetal, type Shop } from './kit';

/** Where a close-up looks: a spot in `on`'s own frame, and where the eye is from there. Meters. */
export interface Look { on: THREE.Object3D; at: [number, number, number]; from: [number, number, number]; what: string; /** How much to open the lens. Dark corners need more. */ bright?: number }
const W = 1000, H = 104, WIDE = 16 / 9;
// Only one is ever on, so they share one picture.
let film: THREE.WebGLRenderTarget | null = null, lean = false, beat: Beat | null = null;

/** A screen with a small camera on the end of it, held right up to the work. Roll the wheel or press + to go closer, drag the picture to go round. */
export class Loupe {
  readonly root = new THREE.Group();
  private readonly glass: THREE.Mesh; private readonly strip: Panel; private readonly eye = new THREE.PerspectiveCamera(32, WIDE, 0.012, 16);
  private look: Look | null = null; private near = 1; private turn = 0; private tilt = 0; private from = [0, 0]; on = true;
  /** `hide` is what must not get in the picture. */
  constructor(private readonly shop: Shop, private readonly renderer: THREE.WebGLRenderer, readonly wide = 0.84, private readonly hide: THREE.Object3D[] = []) {
    film ??= new THREE.WebGLRenderTarget(960, 540, { samples: 4, type: THREE.HalfFloatType });
    const high = wide / WIDE; this.glass = new THREE.Mesh(new THREE.PlaneGeometry(wide, high), new THREE.MeshBasicMaterial({ map: film.texture, color: new THREE.Color(1.5, 1.5, 1.5), fog: false })); box(this.glass, wide + 0.03, high + 0.03, 0.022, 0, 0, -0.012, darkMetal(), 0.008); this.strip = new Panel(W, H, wide);
    this.strip.mesh.position.y = -high / 2 - (wide * H) / W / 2 - 0.022; this.root.add(this.glass, this.strip.mesh); this.root.visible = false; shop.hands.touchable.add(this.strip.mesh); shop.hands.touchable.add(this.glass);
    this.glass.userData.target = { kind: 'slide', grab: () => { this.from = [this.turn, this.tilt]; }, move: (d: THREE.Vector3) => { const q = this.root.getWorldQuaternion(new THREE.Quaternion()).invert(), p = d.clone().applyQuaternion(q); this.turn = this.from[0] - (p.x / wide) * 3; this.tilt = this.from[1] - (p.y / high) * 1.6; }, drop: () => {} };
  }
  /** Point it at something new. */
  aim(look: Look | null): void { this.look = look; this.reset(); this.root.visible = !!look; if (look) (this.glass.material as THREE.MeshBasicMaterial).color.setScalar(look.bright ?? 1.5); }
  private reset(): void { this.near = 1; this.turn = this.tilt = 0; }
  /** Above 1 goes in. */
  zoom(k: number): void { this.near = Math.max(0.35, Math.min(7, this.near * k)); }
  /** Keep the picture going. Call it while the player is here. */
  update(dt: number): void {
    const { look, renderer: r, eye, shop } = this; if (!look) return;
    this.strip.draw(`${look.what}${this.on}${this.near.toFixed(1)}`, (s) => {
      if (!this.on) { s.button('Show the close-up', 14, 14, 330, 76, () => { this.on = true; }, true); return; }
      s.text(look.what, 22, 34, 29, INK.text, 510, 'left', true); s.text('Drag the picture to look round it', 22, 74, 23, INK.dim, 510);
      s.button('−', 548, 14, 76, 76, () => this.zoom(1 / 1.35)); s.text(`${this.near.toFixed(1)}×`, 668, 52, 28, INK.text, 80, 'center', true); s.button('+', 712, 14, 76, 76, () => this.zoom(1.35)); s.button('Reset', 800, 14, 92, 76, () => this.reset()); s.button('Hide', 902, 14, 84, 76, () => { this.on = false; });
    });
    this.glass.visible = this.on; if (!this.on) return; const xr = r.xr.enabled, going = r.xr.isPresenting; beat ??= new Beat(going && !ultra ? 2 : 1); if (!beat.next(dt, lean ? 0.1 : 0.07)) return;
    look.on.updateWorldMatrix(true, false); const at = new THREE.Vector3(...look.at).applyMatrix4(look.on.matrixWorld), [x, y, z] = look.from, flat = Math.hypot(x, z), far = Math.hypot(flat, y) / this.near, round = Math.atan2(x, z) + this.turn, up = Math.max(-0.35, Math.min(1.5, Math.atan2(y, flat) + this.tilt)); this.tilt = up - Math.atan2(y, flat);
    eye.position.set(at.x + far * Math.cos(up) * Math.sin(round), Math.max(0.03, at.y + far * Math.sin(up)), at.z + far * Math.cos(up) * Math.cos(round)); eye.lookAt(at); eye.updateMatrixWorld(true);
    const had = r.getRenderTarget(), shadows = r.shadowMap.autoUpdate, gone = [this.root, ...this.hide].map((o) => [o, o.visible] as const); for (const [o] of gone) o.visible = false; r.xr.enabled = false; r.shadowMap.autoUpdate = false; r.setRenderTarget(film); r.clear(); r.render(shop.scene, eye); r.setRenderTarget(had); r.xr.enabled = xr; r.shadowMap.autoUpdate = shadows; for (const [o, was] of gone) o.visible = was;
  }
  /** For computers that are struggling. */
  static lean(): void { film?.setSize(480, 270); lean = true; }
}
