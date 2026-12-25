import * as THREE from 'three';
import { CELLS, RODS, TACKS, Tig, type Rod } from '../sim/tig';
import type { Hand } from '../sim/shop/process';
import { INK, type Panel } from '../vr/panel';
import { add, bake, canvasTexture, metal, paint, type Shop } from './kit';
import * as Round from './round';

/** Inches of arc for each meter you lift your hand: a tenth of an inch is an inch of hand. */
const REACH = 4, START = 0.0175, NO_TURN = new THREE.Quaternion();
const RODC: Record<Rod, number> = { 'No rod': 0x888888, '347 stainless': 0xc9ced2, 'Inconel 82': 0xb9a98c, 'Mild steel': 0xb87346 };

/** The TIG torch: what the hand holding it does, what the other hand feeds in, and what it leaves on the metal. */
export class Torch {
  tig: Tig | null = null; /** How far the tip is off the metal, in meters of hand. */ lift = START; /** The mouse wheel is the pedal. */ foot = 1; /** Space bar. */ dipping = false;
  private readonly beads: THREE.InstancedMesh; private readonly arc: THREE.Mesh; private readonly wire = new THREE.Group(); private readonly fill: THREE.MeshStandardMaterial; private last = 0; private readonly rest = new THREE.Vector3(0.36, 0.99, 0.2); private inHand = false; private dip = 0; private readonly spot = new THREE.Vector3();
  constructor(private readonly shop: Shop, private readonly bench: THREE.Group, private readonly tool: THREE.Object3D) {
    this.beads = new THREE.InstancedMesh(new Round.SphereGeometry(1, 18, 12), new THREE.MeshStandardMaterial({ metalness: 0.9, roughness: 0.28 }), CELLS); this.beads.frustumCulled = false; for (let i = 0; i < CELLS; i++) this.beads.setColorAt(i, new THREE.Color(1, 1, 1)); bench.add(this.beads);
    const glow = canvasTexture(128, 128, (g) => { const f = g.createRadialGradient(64, 64, 2, 64, 64, 64); f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(0.12, 'rgba(210,232,255,.95)'); f.addColorStop(0.4, 'rgba(110,160,255,.28)'); f.addColorStop(1, 'rgba(60,110,255,0)'); g.fillStyle = f; g.fillRect(0, 0, 128, 128); });
    this.arc = add(bench, new THREE.PlaneGeometry(0.11, 0.11), new THREE.MeshBasicMaterial({ map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); this.arc.castShadow = false;
    const { wire } = this; this.fill = metal().clone() as THREE.MeshStandardMaterial; add(wire, new Round.CylinderGeometry(0.0016, 0.0016, 0.3, 12).rotateX(Math.PI / 2).translate(0, 0, -0.12), this.fill); const grip = new THREE.Group(); add(grip, new Round.CylinderGeometry(0.007, 0.007, 0.07, 16).rotateX(Math.PI / 2), paint(0x2f5f78, 0, 0.5), 0, 0, 0.02); add(grip, new Round.SphereGeometry(0.045, 10, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); bake(grip); wire.add(grip);
    wire.userData.target = { kind: 'tool', grab: () => { this.inHand = true; }, drop: () => { this.inHand = false; bench.add(wire); } }; shop.hands.touchable.add(wire); bench.add(wire); this.show(false);
  }
  begin(amps: number, limits: [number, number]): void { this.tig = new Tig(amps, ...limits); this.last = 0; this.lift = START; this.foot = 1; }
  clear(): void { this.tig = null; this.show(false); }
  grab(): number { this.foot = 1; if (this.tig && !this.tig.arc) this.lift = START; return this.lift; }
  /** The pedal, for a mouse. False if there is no torch in the hand. */
  press(by: number): boolean { if (!this.tig) return false; this.foot = Math.max(0, Math.min(1, this.foot + by)); return true; }
  private show(on: boolean): void { this.beads.visible = on; if (!on) { this.arc.visible = this.wire.visible = false; } }

  /** `x` is how far along, 0 to 1. `at` is that place on the bench, `long` the path in meters, `pace` turns hand speed into shop speed. */
  step(dt: number, x: number, held: boolean, at: THREE.Vector3, from: THREE.Vector3, long: number, pace: number): void {
    const { tig: t, shop } = this; if (!t) return; const n = Math.max(1, Math.ceil(Math.min(dt, 0.6) / 0.02)), d = Math.min(dt, 0.6) / n, gap = this.lift * REACH, pedal = shop.hands.squeeze(this.tool) ?? this.foot, was = this.last, inches = (Math.abs(x - was) * long / Math.max(1e-3, dt)) * pace;
    // The rod: a hand in a headset touches the puddle with it, a mouse player taps the space bar.
    this.wire.visible = t.rod !== 'No rod'; this.fill.color.setHex(RODC[t.rod]); let wet = this.dipping; this.dip += ((this.dipping ? 1 : 0) - this.dip) * Math.min(1, dt * 18);
    if (this.inHand && this.wire.parent !== this.bench) { this.wire.updateWorldMatrix(true, false); this.spot.set(0, 0, -0.27).applyMatrix4(this.wire.matrixWorld); this.bench.worldToLocal(this.spot); wet = this.spot.distanceTo(at) < 0.018; }
    else { this.wire.quaternion.copy(NO_TURN); if (this.wire.visible && held && !shop.hands.squeeze(this.tool)) { const away = 0.27 + 0.03 * (1 - this.dip); this.wire.rotation.set(-0.42, Math.PI / 2 - 0.5, 0, 'YXZ'); this.wire.position.set(0, 0, away).applyQuaternion(this.wire.quaternion).add(at); } else { this.wire.rotation.set(0, Math.PI / 2, 0, 'YXZ'); this.wire.position.copy(this.rest); } }
    const lit = t.arc; for (let i = 1; i <= n; i++) t.tick(d, was + (x - was) * (i / n), inches, gap, pedal, held); this.last = x; if (t.dip(wet)) shop.sound.beep(1500, 0.02); if (lit && t.foul && !t.arc) shop.hands.buzz(this.tool, 0.9, 80);
    if (t.arc) { shop.hands.buzz(this.tool, 0.08 + gap * 0.5, 20); shop.sound.run('arc', { pitch: 118 + 420 * gap, loud: 0.018, rough: 0.25 + 3 * gap, hiss: 0.02 + 0.1 * gap, color: 5200 - 14000 * gap }); } else if (t.post > 0 && held) shop.sound.run('gas', { pitch: 60, loud: 0, hiss: 0.02, color: 4200 });
    this.show(true); this.arc.visible = t.arc; if (t.arc) { this.arc.position.copy(at); this.arc.position.z += 0.012; this.arc.scale.setScalar((0.7 + 2.4 * gap) * (0.5 + 0.5 * t.pedal) * (0.92 + Math.random() * 0.16)); }
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), { bead } = t;
    for (let i = 0; i < CELLS; i++) {
      const q = bead.heat[i]; if (!q) { m.makeScale(0, 0, 0); this.beads.setMatrixAt(i, m); continue; } const wide = 0.0022 + 0.00042 * Math.min(16, q), hot = t.arc ? Math.max(0, 1 - Math.abs((i + 0.5) / CELLS - x) * 9) : 0;
      p.set(from.x + ((i + 0.5) / CELLS) * long, from.y, from.z - 0.001); s.set(long / CELLS * 0.85, wide, 0.0012 + 0.0005 * Math.min(4, bead.fill[i])); if (bead.craters.includes(i)) s.multiplyScalar(0.72); m.compose(p, NO_TURN, s); this.beads.setMatrixAt(i, m);
      c.setHex(bead.pores.includes(i) ? 0x4a4844 : i % 2 ? 0xd9dde0 : 0xc4cacf); if (hot) { c.r += hot * 2.2; c.g += hot * 0.9; c.b += hot * 0.2; } this.beads.setColorAt(i, c);
    }
    this.beads.instanceMatrix.needsUpdate = true; this.beads.instanceColor!.needsUpdate = true;
  }
  /** What goes on the work record. */
  result(): Hand { const bead = this.tig!.end(), done = bead.heat.filter((h) => h > 0), mean = done.reduce((a, b) => a + b, 0) / Math.max(1, done.length), spread = Math.sqrt(done.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, done.length)); return { cover: this.tig!.cover, pace: this.tig!.amps / Math.max(0.1, mean), steady: mean ? Math.max(0, 1 - spread / mean) : 0, bead }; }
  get key(): string { const t = this.tig; return t ? JSON.stringify([t.sharp, t.foul, t.flow, t.tacks, t.rod, t.says, t.dabs, t.arc, Math.round(t.volts * 5), Math.round(t.now), Math.round(t.puddle * 3), Math.round(t.pace * 2), Math.ceil(t.post * 5), Math.round(t.cover * 40)]) : ''; }

  draw(s: Panel, x: number, y: number, w: number, done: () => void): void {
    const t = this.tig!, idle = !t.arc, half = (w - 12) / 2; s.wrap(shopWords(this.shop), x, y + 14, 19, w, INK.dim); y += 84;
    s.button(t.sharp && !t.foul ? 'Tungsten ground' : 'Grind the tungsten', x, y, half, 48, idle ? () => t.grind() : null, t.sharp && !t.foul); s.button(`Tack the joint: ${t.tacks}`, x + half + 12, y, half, 48, t.started ? null : () => t.tack(), t.tacks >= TACKS); y += 56;
    s.button(t.rod === 'No rod' ? 'No filler rod' : `Rod: ${t.rod}`, x, y, w, 48, t.dabs ? null : () => t.take(RODS[(RODS.indexOf(t.rod) + 1) % RODS.length])); y += 58;
    s.text('Argon', x, y + 24, 23, INK.dim); s.slider(x + 84, y + 2, w - 224, 44, t.flow / 50, (v) => { t.flow = Math.round(v * 50); }); s.text(`${t.flow} cu ft/h`, x + w, y + 24, 23, INK.on, 130, 'right', true); y += 62;
    const cells: [string, string][] = [['Arc', t.arc ? `${t.volts.toFixed(1)} V` : t.post > 0 ? `gas ${t.post.toFixed(1)} s` : 'out'], ['Current', `${t.now.toFixed(0)} A`], ['Speed', `${t.pace.toFixed(1)} in/min`], ['Puddle', t.arc ? `${(0.025 * Math.max(0, t.puddle) ** 0.8).toFixed(2)} in` : '–'], ['Drops', String(t.dabs)], ['Along', `${Math.round(t.cover * 100)} %`]];
    cells.forEach(([k, v], i) => { const cx = x + (i % 3) * (w / 3), cy = y + Math.floor(i / 3) * 62; s.text(k, cx, cy + 10, 19, INK.dim); s.text(v, cx, cy + 36, 25, '#7dffb0', w / 3 - 8, 'left', true); }); y += 128;
    s.wrap(t.says, x + 170, y + 14, 19, w - 175, INK.on); s.button('Torch down', x, y, 156, 56, idle ? done : null, t.cover > 0.95);
  }
}
const shopWords = (shop: Shop) => shop.hands.inHeadset ? 'Squeeze the trigger for current, hold on with the grip. Lift or pull back for a longer arc. Touch the puddle with the rod in your other hand.' : 'Drag along the joint. Up is a longer arc. The wheel, or − and =, is the pedal. Space dips the rod.';
