import * as THREE from 'three';
import type { Control } from '../sim/rig-base';
import { COLOR, add, bake, box, canvasTexture, darkMetal, metal, paint, type Shop } from './kit';
import { bolts } from './sticker';
import { Marker } from './point';
import * as Round from './round';

const live = <T extends THREE.Object3D>(o: T): T => { o.userData.live = true; return o; };
const GHOST = () => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
/** How a set of controls is laid out. A desk slopes a little; the front of a machine stands almost upright, and its wheels are bigger. */
export interface Layout { /** Radians from lying flat. */ slope: number; size: number; gap: number; /** The most in one row. */ across: number }
export const DESK: Layout = { slope: 0.42, size: 1, gap: 0.2, across: 5 };
interface Widget { c: Control; object: THREE.Object3D; pose: () => void; /** Its own patch of the desk, and the angle of its lever at a setting. */ on: THREE.Group; lean: (v: number) => number }
/** Which control to use now, and where it should end up. */
export interface Aim { id: string; to: number; /** That, in words. */ says: string }

export class Controls {
  readonly root = new THREE.Group();
  widgets: Widget[] = [];
  private clicks = new Map<string, number>();
  constructor(private readonly shop: Shop) {}
  private readonly mark = new Marker(); private aim: Aim | null = null;
  /** Show the hands where to go. */
  point(aim: Aim | null): void { const w = aim && this.widgets.find((q) => q.c.id === aim.id); this.aim = w ? aim : null; const { root, arrow, ghost } = this.mark; if (!w) { root.removeFromParent(); ghost.removeFromParent(); return; }
    if (root.parent !== w.on) { root.rotation.x = -Math.PI / 2; root.position.y = 0.031; ghost.position.y = 0.02; w.on.add(root, ghost); } const { c } = w; arrow.visible = c.kind === 'wheel'; this.mark.way(aim!.to >= (this.want?.(c) ?? c.value)); ghost.visible = c.kind === 'lever' || c.kind === 'spring'; ghost.rotation.x = w.lean(aim!.to); }
  get pointing(): Aim | null { return this.aim; }
  clear(): void { this.point(null); for (const w of this.widgets) this.shop.hands.touchable.delete(w.object); this.root.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const m = o.material as THREE.MeshBasicMaterial; if (o.userData.tag) { m.map?.dispose(); m.dispose(); } } }); this.root.clear(); this.widgets = []; this.clicks.clear(); }
  /** A wheel has marks. You hear and feel each one go by. */
  private tick(c: Control, o: THREE.Object3D, now: number, step: number): void { const n = Math.floor(now / step + 1e-6), was = this.clicks.get(c.id); this.clicks.set(c.id, n); if (was === undefined || was === n) return; this.shop.sound.clank(0.02, 0.022); this.shop.hands.buzz(o, 0.16, 9); }

  /** Wheels, levers and switches for this list, facing the player. `use` is told what the hands ask for. `read` is what the little window by each one says. */
  set(list: Control[], use: (c: Control, v: number) => void, read?: (c: Control) => string, lay: Layout = DESK): void {
    this.clear(); const across = list.length > lay.across ? Math.ceil(list.length / 2) : list.length, slope = new THREE.Group(); slope.rotation.x = lay.slope; this.root.add(slope);
    list.forEach((c, i) => {
      const row = Math.floor(i / across), count = row ? list.length - across : across, two = list.length > across, g = new THREE.Group(); g.position.set(((i % across) - (count - 1) / 2) * lay.gap, 0, two ? (row ? 0.1 : -0.105) * lay.size : 0); g.scale.setScalar(lay.size); slope.add(g); let object: THREE.Object3D, pose: () => void, lean = (_: number): number => 0;
      if (c.kind === 'wheel') {
        // Lies on the slope, facing up at the player: the pivot's z axis is the desk's normal.
        const pivot = new THREE.Group(); pivot.rotation.x = -Math.PI / 2; pivot.position.y = 0.045; g.add(pivot); const rim = new THREE.Group(); pivot.add(rim); add(rim, new Round.TorusGeometry(0.052, 0.007, 16, 56), metal()); add(rim, new Round.CylinderGeometry(0.016, 0.02, 0.03, 32).rotateX(Math.PI / 2), darkMetal(), 0, 0, -0.012);
        for (let k = 0; k < 3; k++) { const a = k * 2.094, s = add(rim, new THREE.CapsuleGeometry(0.0042, 0.036, 6, 14), metal(), Math.sin(a) * 0.031, Math.cos(a) * 0.031, -0.004); s.rotation.z = -a; }
        // The collar turns with the wheel and is cut with fifty marks.
        add(rim, new Round.CylinderGeometry(0.026, 0.026, 0.011, 48).rotateX(Math.PI / 2), metal(), 0, 0, -0.022); for (let k = 0; k < 50; k++) { const a = k * 0.12566, t = add(rim, new THREE.BoxGeometry(0.0007, k % 5 ? 0.003 : 0.0055, 0.0006), paint(0x14181b, 0, 0.8), Math.sin(a) * (k % 5 ? 0.0238 : 0.0226), Math.cos(a) * (k % 5 ? 0.0238 : 0.0226), -0.0162); t.rotation.z = -a; t.castShadow = false; }
        add(rim, new THREE.CapsuleGeometry(0.0085, 0.022, 8, 20).rotateX(Math.PI / 2), paint(COLOR.orange, 0, 0.35), 0, 0.052, 0.022); add(rim, new Round.CylinderGeometry(0.075, 0.075, 0.03, 16).rotateX(Math.PI / 2), GHOST()); bake(rim);
        const spin = (rad: number) => { const v = c.value; use(c, (this.want?.(c) ?? v) - (rad / (2 * Math.PI)) * c.turn!); this.tick(c, rim, this.want?.(c) ?? c.value, c.turn! / 25); };
        object = rim; pose = () => { rim.rotation.z = (-(this.want?.(c) ?? c.value) / c.turn!) * Math.PI * 2; }; rim.userData.target = { kind: 'dial', pivot, turn: spin }; rim.userData.nudge = (n: number) => spin((-n * 2 * Math.PI) / 50);
      } else if (c.kind === 'switch') {
        // A selector: a black bat that snaps over, and a lamp that says it took.
        const b = new THREE.Group(); g.add(b); add(b, new Round.CylinderGeometry(0.03, 0.032, 0.016, 48), metal(), 0, 0.032, 0); add(b, new Round.CylinderGeometry(0.0225, 0.024, 0.016, 48), paint(0x15181b, 0, 0.45), 0, 0.044, 0); const bat = live(new THREE.Group()); bat.position.y = 0.056; b.add(bat); box(bat, 0.013, 0.016, 0.052, 0, 0, -0.003, paint(0x1c2023, 0, 0.35), 0.005); add(bat, new THREE.BoxGeometry(0.0025, 0.001, 0.02), paint(0xf4f7f9, 0, 0.5), 0, 0.0085, -0.017);
        const lens = new THREE.MeshStandardMaterial({ color: 0x59626a, roughness: 0.25 }), lamp = live(add(b, new Round.SphereGeometry(0.0085, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), lens, 0, 0.031, -0.05)); add(b, new Round.CylinderGeometry(0.0115, 0.012, 0.01, 28), metal(), 0, 0.028, -0.05); void lamp; add(b, new Round.SphereGeometry(0.05, 10, 8), GHOST(), 0, 0.03, 0); let a = c.value > 0.5 ? -0.7 : 0.7;
        object = b; pose = () => { const on = c.value > 0.5; a += ((on ? -0.7 : 0.7) - a) * 0.4; bat.rotation.y = a; lens.color.setHex(on ? 0x5fe39a : 0x59626a); lens.emissive.setHex(on ? 0x2fae6c : 0); }; b.userData.target = { kind: 'button', press: () => { use(c, c.value > 0.5 ? 0 : 1); this.shop.sound.clank(0.09, 0.09); } };
      } else {
        // A lever in a slot. Forward is more. One with a red ball goes home when you let go.
        const home = Math.max(0, c.min), rest = lay.slope > 0.6 ? 0.12 : 0.55; add(g, new THREE.BoxGeometry(0.05, 0.006, 0.122), darkMetal(), 0, 0.028, -0.012); add(g, new THREE.BoxGeometry(0.014, 0.004, 0.106), paint(0x090b0d, 0, 0.9), 0, 0.0305, -0.012); const arm = new THREE.Group(); arm.position.y = 0.02; g.add(arm); add(arm, new Round.CylinderGeometry(0.0052, 0.0062, 0.1, 20), metal(), 0, 0.055, 0); add(arm, new Round.CylinderGeometry(0.009, 0.0125, 0.012, 24), darkMetal(), 0, 0.02, 0); add(arm, new Round.SphereGeometry(0.0185, 32, 20), paint(c.kind === 'spring' ? 0xc0392b : COLOR.dark, 0, 0.25), 0, 0.115, 0); add(arm, new Round.SphereGeometry(0.045, 10, 8), GHOST(), 0, 0.1, 0); bake(arm);
        lean = (v) => rest - (1.1 * (v - c.min)) / (c.max - c.min); const push = (v: number) => { use(c, v); this.tick(c, arm, this.want?.(c) ?? c.value, (c.max - c.min) / 10); }; let from = 0, a = rest - (1.1 * (c.value - c.min)) / (c.max - c.min);
        object = arm; pose = () => { const v = this.want?.(c) ?? c.value; a += (rest - (1.1 * (v - c.min)) / (c.max - c.min) - a) * 0.5; arm.rotation.x = a; };
        arm.userData.target = { kind: 'slide', grab: () => { from = this.want?.(c) ?? c.value; }, move: (d: THREE.Vector3) => push(from + ((d.y - d.z) / (0.13 * lay.size)) * (c.max - c.min) * (this.shop.hands.fine ? 0.2 : 1)), drop: () => { if (c.kind === 'spring') { use(c, home); c.value = home; } } }; if (c.kind === 'lever') arm.userData.nudge = (n: number) => push((this.want?.(c) ?? c.value) + (n * (c.max - c.min)) / 50);
      }
      if (c.kind !== 'switch') { const base = new THREE.Group(); g.add(base); bolts(base, [[-0.075, 0.026, -0.075], [0.075, 0.026, -0.075]], 0.004, 'y'); if (c.kind === 'wheel') { add(base, new Round.CylinderGeometry(0.062, 0.064, 0.006, 48), darkMetal(), 0, 0.028, 0); add(base, new Round.CylinderGeometry(0.012, 0.012, 0.02, 24), metal(), 0, 0.035, 0); } else for (let k = 0; k <= 10; k++) add(base, new THREE.BoxGeometry(k % 5 ? 0.006 : 0.011, 0.001, 0.0016), paint(0xf4f7f9, 0, 0.6), 0.034, 0.0265, 0.055 - k * 0.011).castShadow = false; bake(base); }
      // An engraved plate with a small window that shows the setting.
      let said = ''; const wide = 256, high = read ? 116 : 60, name = canvasTexture(wide, high, () => {}), write = () => { const s = read?.(c) ?? '', to = this.aim?.id === c.id ? this.aim.says : '', all = s + to; if (all === said && said !== '') return; if (!read && said === '-') return; said = all || '-'; const q = (name.image as HTMLCanvasElement).getContext('2d')!; q.clearRect(0, 0, wide, high); q.fillStyle = '#f4f7f9'; q.font = '650 34px system-ui, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; if (to) { q.fillStyle = '#ff8a3d'; q.beginPath(); q.roundRect(2, 1, 252, 50, 12); q.fill(); q.fillStyle = '#1c1208'; q.font = '750 36px system-ui, sans-serif'; q.fillText(to, 128, 27, 240); } else q.fillText(c.label, 128, 27, 250); if (read) { q.fillStyle = '#0a120d'; q.beginPath(); q.roundRect(14, 52, 228, 58, 8); q.fill(); q.fillStyle = '#7dffb0'; q.font = '650 42px ui-monospace, monospace'; q.fillText(s, 128, 83, 212); } name.needsUpdate = true; };
      const deep = (0.17 * high) / wide, tag = add(g, new THREE.PlaneGeometry(0.17, deep).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: name, transparent: true, toneMapped: false }), 0, 0.029, 0.057 + deep / 2); tag.userData.tag = true; write();
      const turn = pose; this.shop.hands.touchable.add(object); this.widgets.push({ c, object, pose: () => { turn(); write(); }, on: g, lean });
    });
  }
  /** Where the hands have put a control, when the machine is slower than they are. */ want?: (c: Control) => number;
  pose(): void { this.mark.pulse(); for (const w of this.widgets) w.pose(); }
}
