import * as THREE from 'three';
import { fly, type Flight, type Sample } from '../sim/flight';
import { INK, Panel } from '../vr/panel';
import { add, canvasTexture, darkMetal, paint, turned, COLOR, type Shop } from './kit';
import { LOWER, RocketModel } from './rocket';
import { PAD, type Site } from './site';

const PUFFS = 130;

/** The pad: countdown, the real climb out of sight, then the rest of the flight on the screen and a desk model. */
export class Launch {
  private readonly panel = new Panel(1100, 760, 1.5);
  private readonly desk = new THREE.Group();
  private readonly model = new RocketModel();
  private readonly flame: THREE.Mesh;
  private readonly smoke: THREE.InstancedMesh;
  private readonly puffs: { p: THREE.Vector3; v: THREE.Vector3; age: number }[] = [];
  private readonly flash: THREE.Mesh;
  private flight: Flight | null = null;
  private t = 0;
  private burst = 0;

  constructor(private readonly shop: Shop, private readonly site: Site, at: THREE.Vector3, yaw: number) {
    this.desk.position.copy(at); this.desk.rotation.y = yaw; shop.scene.add(this.desk);
    this.panel.mesh.position.set(1.45, 1.6, -1.3); this.panel.mesh.rotation.y = -0.7; this.desk.add(this.panel.mesh); shop.hands.touchable.add(this.panel.mesh);
    turned(this.desk, [[0.0001, 0], [0.22, 0], [0.22, 0.03], [0.06, 0.09], [0.04, 0.3], [0.04, 0.78], [0.13, 0.86], [0.15, 0.885], [0.0001, 0.885]], paint(COLOR.dark, 0.2, 0.3), 0.42, 0, -1.5); add(this.desk, new THREE.TorusGeometry(0.15, 0.006, 14, 64).rotateX(Math.PI / 2), darkMetal(), 0.42, 0.885, -1.5);
    this.model.root.scale.setScalar(1 / 26); this.model.root.position.set(0.42, 1.3, -1.5);
    // Balance the model on its middle.
    for (const g of Object.values(this.model.parts)) g.position.x -= 9;
    this.desk.add(this.model.root);
    // Exhaust: a bright core inside a wide soft plume, both fading out toward the tail.
    const fade = (stops: [number, string][]) => { const t = canvasTexture(4, 256, (g) => { const f = g.createLinearGradient(0, 0, 0, 256); for (const [at, c] of stops) f.addColorStop(at, c); g.fillStyle = f; g.fillRect(0, 0, 4, 256); }); return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }); };
    const plume = (r: number, long: number) => new THREE.LatheGeometry(Array.from({ length: 33 }, (_, i) => { const t = i / 32; return new THREE.Vector2(r * (0.8 + 0.6 * Math.sin(t * 2.2)) * Math.sqrt(1 - t * 0.999), -t * long); }), 48).rotateZ(-Math.PI / 2);
    this.flame = add(site.rocket.root, plume(0.58, 11), fade([[0, 'rgba(255,214,140,.95)'], [0.3, 'rgba(255,150,60,.55)'], [0.7, 'rgba(255,100,40,.16)'], [1, 'rgba(255,80,30,0)']])); this.flame.visible = false;
    add(this.flame, plume(0.36, 6), fade([[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,240,200,.8)'], [1, 'rgba(255,190,110,0)']]));
    const puff = canvasTexture(256, 256, (g) => { for (let i = 0; i < 60; i++) { const a = Math.random() * 6.28, d = Math.random() * 62, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, r = 26 + Math.random() * 36, tone = 255 - Math.round(Math.max(0, y - 90) * 0.42), f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, `rgba(${tone},${tone},${tone},.3)`); f.addColorStop(1, `rgba(${tone},${tone},${tone},0)`); g.fillStyle = f; g.fillRect(0, 0, 256, 256); } });
    this.smoke = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: puff, transparent: true, depthWrite: false }), PUFFS); this.smoke.frustumCulled = false; this.smoke.visible = false; shop.scene.add(this.smoke);
    this.flash = add(shop.scene, new THREE.SphereGeometry(1, 48, 32), new THREE.MeshBasicMaterial({ color: 0xffb04a, transparent: true, toneMapped: false })); this.flash.visible = false;
  }
  get flying(): boolean { return this.flight !== null; }
  get result(): Flight | null { return this.flight && this.t >= this.last() ? this.flight : null; }
  private last(): number { return this.flight ? this.flight.events[this.flight.events.length - 1].t : 0; }

  go(): void { if (!this.site.standing || this.flight) return; this.flight = fly(this.shop.program.state); this.t = -5; this.burst = 0; this.shop.sound.beep(700, 0.2); }
  revert(): void {
    this.flight = null; this.flash.visible = this.flame.visible = this.smoke.visible = false; this.puffs.length = 0; this.shop.sound.rocket(0);
    this.shop.program.revert(); this.site.backInside(); this.shop.travel('hangar');
  }

  private sample(): Sample {
    const { samples } = this.flight!, t = Math.max(0, this.t), i = samples.findIndex((s) => s.t > t);
    if (i <= 0) return samples[i === 0 ? 0 : samples.length - 1];
    const [a, b] = [samples[i - 1], samples[i]], k = (t - a.t) / (b.t - a.t), mix = (key: keyof Sample) => a[key] + (b[key] - a[key]) * k;
    return { t, h: mix('h'), downrange: mix('downrange'), v: mix('v'), q: mix('q'), pitch: mix('pitch'), stage: a.stage };
  }

  update(dt: number, here: boolean): void {
    const { program, sound } = this.shop;
    this.desk.visible = here;
    if (this.flight) {
      const before = this.t, end = this.last();
      // Real time off the pad. After that, sixteen times faster.
      this.t = Math.min(end, this.t + dt * (this.t < 20 ? 1 : 16));
      if (before < 0 && Math.floor(before) !== Math.floor(this.t)) sound.beep(this.t >= 0 ? 1100 : 700, 0.12);
      for (const e of this.flight.events) if (e.t > before && e.t <= this.t) { sound.beep(e.bad ? 150 : 900, 0.25); this.shop.news(`${e.text}.`, e.bad); if (e.bad) this.burst = 1; }
      if (this.t === end && before < end && !this.flight.ok && !this.burst) this.burst = 1;
      const s = this.sample(), done = this.t >= end, lost = done && !this.flight.ok, r = this.site.rocket.root;
      r.position.set(PAD.x + s.downrange, PAD.y + s.h, 0); r.rotation.z = (s.pitch * Math.PI) / 180;
      const burning = this.t > -1.5 && !done; this.flame.visible = burning; this.flame.scale.x = 0.85 + Math.random() * 0.3;
      r.visible = !lost; sound.rocket(burning && here ? 0.7 / (1 + s.h / 1500) : 0);
      if (burning && this.t < 9 && this.puffs.length < PUFFS) { const a = Math.random() * 6.28; this.puffs.push({ p: new THREE.Vector3(PAD.x + Math.cos(a) * 1.5, 0.8, Math.sin(a) * 1.5), v: new THREE.Vector3(Math.cos(a) * (6 + Math.random() * 7), 0.6 + Math.random() * 2.4, Math.sin(a) * (6 + Math.random() * 7)), age: 0 }); }
      this.model.show((id) => program.installed(id) && !lost && (s.stage === 1 || !LOWER.includes(id)) && (id !== 'fairing' || s.h < 110e3 || !this.flight!.events.some((e) => e.text === 'Fairing off')));
      this.model.root.rotation.z = r.rotation.z;
      if (this.burst > 0) { this.burst = Math.max(0, this.burst - dt * 0.7); this.flash.visible = this.burst > 0; this.flash.position.copy(r.position); this.flash.scale.setScalar(4 + (1 - this.burst) * 22); (this.flash.material as THREE.MeshBasicMaterial).opacity = this.burst; }
    } else { this.site.rocket.root.visible = true; this.model.show((id) => program.installed(id)); this.model.root.rotation.z = Math.PI / 2; }
    this.smoke.visible = this.puffs.length > 0;
    if (this.puffs.length) {
      // Flat puffs turned to face the player.
      const m = new THREE.Matrix4(), scale = new THREE.Vector3(), facing = this.shop.camera.getWorldQuaternion(new THREE.Quaternion());
      this.puffs.forEach((q) => { q.age += dt; q.v.multiplyScalar(Math.exp(-0.7 * dt)); q.p.addScaledVector(q.v, dt); });
      for (let i = 0; i < PUFFS; i++) { const q = this.puffs[i], size = q ? Math.max(0, 0.6 + q.age * 1.1) * Math.max(0, 1 - q.age / 7) : 0; if (q) m.compose(q.p, facing, scale.setScalar(size)); else m.makeScale(0, 0, 0); this.smoke.setMatrixAt(i, m); }
      this.smoke.instanceMatrix.needsUpdate = true;
      if (this.puffs.every((q) => q.age > 7)) this.puffs.length = 0;
    }
    if (here) this.draw();
  }

  private draw(): void {
    const { program } = this.shop, f = this.flight, km = (m: number) => (m / 1000).toFixed(m < 1e4 ? 1 : 0);
    this.panel.draw(f ? `${this.t.toFixed(this.t < 20 ? 1 : 0)}` : `${program.state.onPad}${this.site.standing}`, (s) => {
      s.text('Mission control', 28, 44, 38, INK.text, 400, 'left', true);
      if (!f) {
        s.text(!program.state.onPad ? 'Nothing on the pad. Finish the rocket and roll it out.' : this.site.standing ? 'The rocket is on the pad.' : 'Rolling out.', 28, 110, 30, INK.dim, 1040);
        if (program.state.onPad) { s.button('Launch', 28, 170, 320, 100, this.site.standing ? () => this.go() : null, this.site.standing); s.button('Back to the hangar', 372, 170, 320, 100, this.site.standing ? () => this.revert() : null); }
        else s.button('Go to the hangar', 28, 170, 320, 80, () => this.shop.travel('hangar'));
        return;
      }
      const now = this.sample(), done = this.t >= this.last();
      s.text(`T${this.t < 0 ? '−' : '+'}${Math.abs(this.t).toFixed(0)} s`, 1072, 44, 38, INK.on, 300, 'right', true);
      ([['Height', `${km(now.h)} km`], ['Orbital speed', `${(now.v / 1000).toFixed(2)} km/s`], ['Air pressure', `${(now.q / 1000).toFixed(1)} kPa`], ['Stage', String(now.stage)]] as const).forEach(([a, b], i) => { s.box(28 + i * 264, 80, 252, 86, INK.card); s.text(a, 44 + i * 264, 104, 21, INK.dim); s.text(b, 44 + i * 264, 140, 32, INK.text, 225, 'left', true); });
      // Height against distance over the ground.
      const [px, py, pw, ph] = [28, 184, 620, 380], far = Math.max(1000e3, f.samples[f.samples.length - 1].downrange), X = (d: number) => px + 16 + (d / far) * (pw - 32), Y = (h: number) => py + ph - 24 - (h / 340e3) * (ph - 48);
      s.box(px, py, pw, ph, '#0b1218'); s.path([[px, Y(0)], [px + pw, Y(0)]], INK.good, 4); s.path([[px, Y(300e3)], [px + pw, Y(300e3)]], INK.line, 2); s.text('300 km', px + 12, Y(300e3) - 18, 20, INK.dim);
      const flown = f.samples.filter((q) => q.t <= this.t).map((q): [number, number] => [X(q.downrange), Y(q.h)]); if (flown.length > 1) s.path(flown, INK.on, 4); s.dot(X(now.downrange), Y(now.h), 8, INK.text);
      f.events.filter((e) => e.t <= this.t).slice(-7).forEach((e, i) => { s.text(`+${e.t.toFixed(0)}`, 670, 206 + i * 48, 22, INK.dim); s.text(e.text, 735, 206 + i * 48, 24, e.bad ? INK.bad : INK.text, 340); });
      if (!done) return;
      s.text(f.ok ? `In orbit: ${km(f.perigee)} by ${km(f.apogee)} km` : f.cause!, 28, 602, 38, f.ok ? INK.good : INK.bad, 1040, 'left', true);
      if (!f.ok) s.text(`Why: ${f.why}.`, 28, 644, 26, INK.dim, 1040);
      s.button('Revert to the hangar', 28, 672, 330, 70, () => this.revert(), !f.ok);
    });
  }
}
