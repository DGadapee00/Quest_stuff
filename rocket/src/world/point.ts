import * as THREE from 'three';
import { INK, Panel } from '../vr/panel';

/** Whether someone points at the next control. One answer for every machine, and it is remembered. */
export const pointing = { on: true, set(on: boolean): void { pointing.on = on; try { localStorage.setItem('point', on ? 'yes' : 'no'); } catch { /* not kept */ } } };
try { pointing.on = localStorage.getItem('point') !== 'no'; } catch { /* not kept */ }

/** A ring round the control to use now, an arrow for which way to turn it, and a ghost of the lever where it should end up. It faces +z. */
export class Marker {
  readonly root = new THREE.Group(); readonly arrow = new THREE.Group(); private readonly glow = new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false }); private beat = 0;
  /** The lever's own pivot is a little way in front of the desk. */ readonly ghost = new THREE.Group();
  constructor(r = 0.076) {
    const plain = (g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh => { const o = new THREE.Mesh(g, m); o.raycast = () => {}; o.castShadow = o.receiveShadow = false; return o; }, { glow } = this, R = r * 0.86, k = r / 0.076, pale = new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.5, toneMapped: false, depthWrite: false });
    this.arrow.add(plain(new THREE.TorusGeometry(R, 0.0042 * k, 10, 40, 1.5).rotateZ(0.45), glow), plain(new THREE.ConeGeometry(0.0115 * k, 0.024 * k, 20).rotateZ(Math.PI - 0.15).translate(R + 0.002, 0, 0).applyMatrix4(new THREE.Matrix4().makeRotationZ(0.42)), glow)); this.arrow.position.z = 0.035;
    this.ghost.add(plain(new THREE.CylinderGeometry(0.0045, 0.0045, 0.09, 14).translate(0, 0.055, 0), pale), plain(new THREE.SphereGeometry(0.02, 24, 16).translate(0, 0.115, 0), pale));
    this.root.add(plain(new THREE.TorusGeometry(r, 0.0032 * k, 10, 72), glow), this.arrow);
  }
  /** Clockwise or not, as you see it. */ way(clockwise: boolean): void { this.arrow.scale.x = clockwise ? 1 : -1; }
  pulse(): void { this.glow.opacity = 0.76 + 0.24 * Math.sin((this.beat += 0.09)); }
}

/** One line: what to do now. */
export class Line {
  readonly panel = new Panel(1000, 116, 0.82);
  /** `head` names the control. With `switch_` it can be sent away and called back from the line itself. */
  draw(head: string, say: string, act: boolean, switch_ = false): void {
    const end = switch_ ? 850 : 1000; this.panel.draw(`${head}|${say}|${act}|${pointing.on}`, (s) => {
      if (switch_) s.button(pointing.on ? 'Hide' : 'Point it out', pointing.on ? 860 : 700, 28, pointing.on ? 126 : 286, 60, () => pointing.set(!pointing.on)); if (!pointing.on) { s.text('Working without help.', 34, 59, 30, INK.dim); return; }
      const wide = Math.min(260, s.measure(head, 32) * 1.12 + 44), room = end - wide - 56; s.box(14, 14, wide, 88, act ? INK.on : INK.button); s.text(head, 14 + wide / 2, 59, 32, act ? '#1c1208' : INK.text, wide - 24, 'center', true); const two = s.measure(say, 32) > room; s.wrap(say, wide + 34, two ? 40 : 59, two ? 29 : 32, room);
    });
  }
}
