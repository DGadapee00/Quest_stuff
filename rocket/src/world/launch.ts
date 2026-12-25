import * as THREE from 'three';
import { Countdown, RATES, WIND_LIMIT, type Bottles, type Rate } from '../sim/countdown';
import { failsCold, fly, type Flight, type Sample } from '../sim/flight';
import { CHANNELS, type Trace } from '../sim/plant';
import { GROUPS, strip } from './inquiry-station';
import type { Go, PadFault } from '../sim/countdown';
import { ABORT, CONTRACT, MEND, PAD_REPAIR, REHEARSAL, SCRUB, dollars } from '../sim/money';
import { mission } from '../sim/space/missions';
import { PAD_BOOK } from '../sim/shop/library';
import { INK, Panel } from '../vr/panel';
import { add, canvasTexture, darkMetal, paint, turned, COLOR, type Shop } from './kit';
import { LOWER, RocketModel } from './rocket';
import { PAD, type Site } from './site';
import * as Round from './round';

const PUFFS = 130;

/** The pad: countdown, the real climb out of sight, then the rest of the flight on the screen and a desk model. */
export class Launch {
  private readonly panel = new Panel(1100, 860, 1.5);
  private readonly desk = new THREE.Group();
  private readonly model = new RocketModel();
  private readonly flame: THREE.Mesh;
  private readonly smoke: THREE.InstancedMesh;
  private readonly puffs: { p: THREE.Vector3; v: THREE.Vector3; age: number }[] = [];
  private readonly flash: THREE.Mesh;
  private flight: Flight | null = null;
  private t = 0;
  private burst = 0;
  count: Countdown | null = null;
  private hold = 0;
  private book = false;
  private page = 0;
  private frost = 0;
  /** What the last rehearsal showed. */ private dress: { wrong: PadFault[]; damage: PadFault[] } | null = null;
  /** The payload has farther to go than the first orbit. */
  onFollow: () => void = () => {};
  /** It was lost, and nobody knows why yet. */
  onInquiry: () => void = () => {};
  /** What the plan says every reading should be doing, and which of them are on the screen. */
  private plan: Trace | null = null; private flew: Go | null = null; private group = GROUPS[1];

  constructor(private readonly shop: Shop, private readonly site: Site, at: THREE.Vector3, yaw: number) {
    this.desk.position.copy(at); this.desk.rotation.y = yaw; shop.scene.add(this.desk);
    this.panel.mesh.position.set(1.45, 1.6, -1.3); this.panel.mesh.rotation.y = -0.7; this.desk.add(this.panel.mesh); shop.hands.touchable.add(this.panel.mesh);
    turned(this.desk, [[0.0001, 0], [0.22, 0], [0.22, 0.03], [0.06, 0.09], [0.04, 0.3], [0.04, 0.78], [0.13, 0.86], [0.15, 0.885], [0.0001, 0.885]], paint(COLOR.dark, 0.2, 0.3), 0.42, 0, -1.5); add(this.desk, new Round.TorusGeometry(0.15, 0.006, 14, 64).rotateX(Math.PI / 2), darkMetal(), 0.42, 0.885, -1.5);
    this.model.root.scale.setScalar(1 / 26); this.model.root.position.set(0.42, 1.3, -1.5);
    // Balance the model on its middle.
    for (const g of Object.values(this.model.parts)) g.position.x -= 9;
    this.desk.add(this.model.root);
    // Exhaust: a bright core inside a wide soft plume, both fading out toward the tail.
    const fade = (stops: [number, string][]) => { const t = canvasTexture(4, 256, (g) => { const f = g.createLinearGradient(0, 0, 0, 256); for (const [at, c] of stops) f.addColorStop(at, c); g.fillStyle = f; g.fillRect(0, 0, 4, 256); }); return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }); };
    const plume = (r: number, long: number) => new Round.LatheGeometry(Array.from({ length: 33 }, (_, i) => { const t = i / 32; return new THREE.Vector2(r * (0.8 + 0.6 * Math.sin(t * 2.2)) * Math.sqrt(1 - t * 0.999), -t * long); }), 48).rotateZ(-Math.PI / 2);
    this.flame = add(site.rocket.root, plume(0.58, 11), fade([[0, 'rgba(255,214,140,.95)'], [0.3, 'rgba(255,150,60,.55)'], [0.7, 'rgba(255,100,40,.16)'], [1, 'rgba(255,80,30,0)']])); this.flame.visible = false;
    add(this.flame, plume(0.36, 6), fade([[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,240,200,.8)'], [1, 'rgba(255,190,110,0)']]));
    const puff = canvasTexture(256, 256, (g) => { for (let i = 0; i < 60; i++) { const a = Math.random() * 6.28, d = Math.random() * 62, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, r = 26 + Math.random() * 36, tone = 255 - Math.round(Math.max(0, y - 90) * 0.42), f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, `rgba(${tone},${tone},${tone},.3)`); f.addColorStop(1, `rgba(${tone},${tone},${tone},0)`); g.fillStyle = f; g.fillRect(0, 0, 256, 256); } });
    this.smoke = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: puff, transparent: true, depthWrite: false }), PUFFS); this.smoke.frustumCulled = false; this.smoke.visible = false; shop.scene.add(this.smoke);
    this.flash = add(shop.scene, new Round.SphereGeometry(1, 48, 32), new THREE.MeshBasicMaterial({ color: 0xffb04a, transparent: true, toneMapped: false })); this.flash.visible = false;
  }
  get flying(): boolean { return this.flight !== null; }
  get result(): Flight | null { return this.flight && this.t >= this.last() ? this.flight : null; }
  private last(): number { return this.flight ? this.flight.events[this.flight.events.length - 1].t : 0; }

  /** The button. The range can still say no. */
  go(): void {
    if (!this.site.standing || this.flight || !this.count) return;
    const { office, dev } = this.shop.program.state; if (office.mode === 'train' && !dev.wet) { this.shop.news('This rocket has never been loaded. Rehearse the count first, and stop before the engines light.', true); this.shop.sound.beep(180, 0.3); return; }
    const go = this.count.launch(); if (typeof go === 'string') { this.shop.news(go, true); this.shop.sound.beep(180, 0.3); return; }
    this.begin(go, -5 - go.hold, go.hold);
  }
  /** Count it down to ten seconds, stop, and drain it. */
  rehearse(): void { if (!this.site.standing || this.flight || !this.count) return; const r = this.count.rehearse(); if (typeof r === 'string') { this.shop.news(r, true); this.shop.sound.beep(180, 0.3); return; } this.dress = r; this.shop.program.rehearsed(r.wrong.length, r.damage.length); this.count = null; this.shop.sound.beep(r.wrong.length ? 220 : 740, 0.25); this.shop.news(r.wrong.length ? 'Stopped at ten seconds. Read what would have happened.' : 'Stopped at ten seconds, with nothing wrong. It is drained, and ready to fly.', !!r.wrong.length); }
  private begin(go: Go, t: number, hold: number): void {
    const { state } = this.shop.program, f = fly(state, 0.1, go); this.flew = go; this.plan = fly(state, 0.1, { ...go, faults: [], prop: Math.max(go.prop, 1) }, [], f.trace.t).trace; this.flight = f; this.t = t; this.hold = hold; this.burst = 0; this.book = false; this.shop.sound.beep(700, 0.2);
  }
  /** Loading, while nothing has been lit. */
  private tick(dt: number, here: boolean): void {
    if (!this.site.standing) { this.count = null; this.dress = null; return; } if (this.dress) return;
    const c = this.count ??= new Countdown(Math.floor(Math.random() * 1e6)), said = c.heard; if (!here) return;
    c.tick(dt); if (c.heard !== said) { this.shop.news(c.heard, true); this.shop.sound.beep(130, 0.35); }
    if (c.lost) this.begin({ faults: [c.lost], prop: 1, hold: 0 }, -0.05, 0);
    else if (c.g.lox > 45 && failsCold(this.shop.program.state)) this.begin({ faults: [], prop: 1, hold: 0 }, -0.05, 0);
    // Cold tanks breathe.
    if (c.g.lox > 2 && c.set.ventLox && (this.frost += dt) > 0.35 && this.puffs.length < 40) { this.frost = 0; this.puffs.push({ p: new THREE.Vector3(PAD.x + 0.6 * this.site.k, (PAD.y + 5.6) * this.site.k, 0.3 * this.site.k), v: new THREE.Vector3(1.2 + Math.random(), -0.5 - Math.random() * 0.4, 0.8 * Math.random()), age: 1.5 }); }
  }
  settle(how: 'orbit' | 'missed'): void { this.revert(how); }
  revert(told?: 'orbit' | 'missed'): void {
    const f = this.flight; this.flight = null; this.flash.visible = this.flame.visible = this.smoke.visible = false; this.puffs.length = 0; this.shop.sound.rocket(0);
    const how = told ?? (!f ? (this.count?.g.lox ?? 0) > 1 ? 'scrubbed' as const : 'not flown' as const : f.ok ? 'orbit' as const : f.aborted ? 'aborted' as const : 'lost' as const);
    if (f && this.flew && (how === 'lost' || how === 'aborted')) this.shop.program.impound(this.flew, f);
    this.shop.program.revert(how); this.count = null; this.site.backInside(); if (f && this.shop.program.state.inquiry?.state === 'open' && (how === 'lost' || how === 'aborted')) this.onInquiry(); else this.shop.travel('hangar');
  }

  private sample(): Sample {
    const { samples } = this.flight!, t = Math.max(0, this.t), i = samples.findIndex((s) => s.t > t);
    if (i <= 0) return samples[i === 0 ? 0 : samples.length - 1];
    const [a, b] = [samples[i - 1], samples[i]], k = (t - a.t) / (b.t - a.t), mix = (key: keyof Sample) => a[key] + (b[key] - a[key]) * k;
    return { t, h: mix('h'), downrange: mix('downrange'), v: mix('v'), q: mix('q'), pitch: mix('pitch'), stage: a.stage };
  }

  update(dt: number, here: boolean): void {
    const { program, sound } = this.shop;
    this.desk.visible = here; const { k } = this.site; if (here) this.desk.position.copy(this.site.spot);
    if (this.flight) {
      const before = this.t, end = this.last();
      // Real time off the pad. After that, sixteen times faster.
      this.t = Math.min(end, this.t + dt * (this.t < 20 ? 1 : 16));
      if (before < 0 && Math.floor(before) !== Math.floor(this.t)) sound.beep(this.t >= 0 ? 1100 : 700, 0.12);
      for (const e of this.flight.events) if (e.t > before && e.t <= this.t) { sound.beep(e.bad ? 150 : 900, 0.25); this.shop.news(`${e.text}.`, e.bad); if (e.bad && !this.flight.aborted) this.burst = 1; }
      if (this.t === end && before < end && !this.flight.ok && !this.flight.aborted && !this.burst) this.burst = 1;
      const s = this.sample(), done = this.t >= end, lost = done && !this.flight.ok && !this.flight.aborted, r = this.site.rocket.root;
      r.position.set(PAD.x + s.downrange, PAD.y * k + s.h, 0); r.rotation.z = (s.pitch * Math.PI) / 180;
      const burning = this.t > -Math.max(1.5, this.hold) && !done; this.flame.visible = burning; this.flame.scale.x = 0.85 + Math.random() * 0.3;
      r.visible = !lost; sound.rocket(burning && here ? 0.7 / (1 + s.h / 1500) : 0);
      if (burning && this.t < 9 && this.puffs.length < PUFFS) { const a = Math.random() * 6.28; this.puffs.push({ p: new THREE.Vector3(PAD.x + Math.cos(a) * 1.5 * k, 0.8 * k, Math.sin(a) * 1.5 * k), v: new THREE.Vector3(Math.cos(a) * (6 + Math.random() * 7) * k, (0.6 + Math.random() * 2.4) * k, Math.sin(a) * (6 + Math.random() * 7) * k), age: 0 }); }
      this.model.show((id) => program.installed(id) && !lost && (s.stage === 1 || !LOWER.includes(id)) && (id !== 'fairing' || s.h < 110e3 || !this.flight!.events.some((e) => e.text === 'Fairing off')));
      this.model.root.rotation.z = r.rotation.z;
      if (this.burst > 0) { this.burst = Math.max(0, this.burst - dt * 0.7); this.flash.visible = this.burst > 0; this.flash.position.copy(r.position); this.flash.scale.setScalar((4 + (1 - this.burst) * 22) * k); (this.flash.material as THREE.MeshBasicMaterial).opacity = this.burst; }
    } else { this.tick(dt, here); this.site.rocket.root.visible = true; this.model.show((id) => program.installed(id)); this.model.root.rotation.z = Math.PI / 2; }
    this.smoke.visible = this.puffs.length > 0;
    if (this.puffs.length) {
      // Flat puffs turned to face the player.
      const m = new THREE.Matrix4(), scale = new THREE.Vector3(), facing = this.shop.camera.getWorldQuaternion(new THREE.Quaternion());
      this.puffs.forEach((q) => { q.age += dt; q.v.multiplyScalar(Math.exp(-0.7 * dt)); q.p.addScaledVector(q.v, dt); });
      for (let i = 0; i < PUFFS; i++) { const q = this.puffs[i], size = q ? Math.max(0, 0.6 + q.age * 1.1) * Math.max(0, 1 - q.age / 7) : 0; if (q) m.compose(q.p, facing, scale.setScalar(size * k)); else m.makeScale(0, 0, 0); this.smoke.setMatrixAt(i, m); }
      this.smoke.instanceMatrix.needsUpdate = true;
      if (this.puffs.every((q) => q.age > 7)) this.puffs.length = 0;
    }
    if (here) this.draw();
  }

  private draw(): void {
    const { program } = this.shop, f = this.flight, km = (m: number) => (m / 1000).toFixed(m < 1e4 ? 1 : 0);
    const c = this.count;
    this.panel.draw(f ? `${this.t.toFixed(this.t < 20 ? 1 : 0)}${this.group}${this.t >= this.last()}` : `${program.state.onPad}${this.site.standing}${this.book}${this.page}${this.dress?.wrong.length}${c && JSON.stringify([c.set, c.heard, Math.round(c.g.t * 4)])}`, (s) => {
      s.text('Mission control', 28, 44, 38, INK.text, 400, 'left', true);
      if (!f && this.dress) { this.learned(s, this.dress); return; }
      if (!f && c && this.site.standing) { this.switches(s, c); return; }
      if (!f) {
        s.text(!program.state.onPad ? 'Nothing on the pad. Finish the rocket and roll it out.' : this.site.standing ? 'The rocket is on the pad.' : 'Rolling out. The flight manual is worth a read on the way.', 28, 110, 30, INK.dim, 1040);
        if (program.state.onPad) this.manual(s, 150); else s.button('Go to the hangar', 28, 170, 320, 80, () => this.shop.travel('hangar'));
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
      if (!done) { this.live(s, f); return; }
      s.text(f.ok ? `In orbit: ${km(f.perigee)} by ${km(f.apogee)} km` : f.seen!, 28, 602, 38, f.ok ? INK.good : INK.bad, 1040, 'left', true);
      if (!f.ok) s.text('Nobody knows why yet. The recordings are safe, and the boats are picking up the pieces.', 28, 644, 26, INK.dim, 1040);
      const deal = program.state.deal; if (f.ok && deal) { s.text(`Stage 2 is empty. ${mission(deal.id).name} is on its own now, in the parking orbit.`, 28, 688, 26, INK.text, 1040); s.button('Follow it out', 28, 740, 400, 80, () => this.onFollow(), true); return; }
      s.text(f.ok ? `The customer pays ${dollars(CONTRACT)} and the next rocket.` : f.aborted ? `The rocket is fine. Going round again costs ${dollars(ABORT)}.` : `Gone. Your share is ${dollars(program.cost)}, and ${dollars(PAD_REPAIR)} to put the pad right.`, 28, 688, 26, f.ok ? INK.good : INK.text, 1040);
      s.button(f.ok ? 'Build the next one' : 'Find out why', 28, 740, 330, 80, () => this.revert(), !f.ok);
    });
  }
  /** What the engineers at the desks see: every reading against its plan, as it comes in. */
  private live(s: Panel, f: Flight): void {
    GROUPS.forEach((g, i) => s.button(g, 28 + i * 176, 576, 168, 42, () => { this.group = g; }, this.group === g)); if (!this.plan) return; const t0 = Math.max(f.trace.t[0], this.t - 40), list = CHANNELS.filter((c) => c.system === this.group).slice(0, 8), cols = Math.min(4, list.length), w = Math.floor((1044 - (cols - 1) * 8) / cols), h = list.length > 4 ? 108 : 224;
    list.forEach((c, i) => strip(s, c.id, f.trace, this.plan!, 28 + (i % cols) * (w + 8), 626 + Math.floor(i / cols) * 114, w, h, t0, t0 + 44, { upTo: this.t, small: true }));
  }
  /** After a rehearsal: what would have happened, while it still has not. */
  private learned(s: Panel, d: { wrong: PadFault[]; damage: PadFault[] }): void {
    s.text(d.wrong.length ? 'Held at ten seconds' : 'Held at ten seconds. A clean count.', 28, 104, 32, d.wrong.length ? INK.bad : INK.good, 1040, 'left', true); if (!d.wrong.length) s.wrap('Loaded, chilled, pressurized and counted down, and nothing on it minded. The next time, the engines light. Then the arm has to swing back, the termination system has to be armed, and the wind has to be low.', 28, 150, 27, 1040, INK.dim); else s.text(`If the engines had lit, this is what would have happened.${d.wrong.length > 5 ? ` The first five of ${d.wrong.length}.` : ''}`, 28, 146, 25, INK.dim, 1040);
    d.wrong.slice(0, 5).forEach((w, i) => { const y = 172 + i * 106; s.box(20, y, 1060, 100, INK.card); s.text(`${w.step}: ${w.head[0].toLowerCase()}${w.head.slice(1)}`, 38, y + 24, 25, INK.text, 1020, 'left', true); s.wrap(w.why, 38, y + 56, 21, 1020, INK.dim); });
    s.text(d.damage.length ? `${d.damage.length === 1 ? 'One of these had' : `${d.damage.length} of these had`} already hurt the rocket. It is put right, for ${dollars(MEND * d.damage.length)}.` : 'Both tanks are drained. The rocket is unhurt.', 28, 724, 25, d.damage.length ? INK.on : INK.dim, 1040); s.button(d.wrong.length ? 'Go through it again' : 'Back to the switches', 20, 750, 420, 92, () => { this.dress = null; }, true); s.button('Back to the hangar', 740, 750, 340, 92, () => { this.dress = null; this.revert(); });
  }
  private manual(s: Panel, y: number): void {
    const p = PAD_BOOK[this.page], dark = '#1d2a33'; s.box(20, y, 1060, 610, '#f3efe4'); s.text(p.title, 52, y + 48, 38, dark, 990, 'left', true); s.text(p.source, 52, y + 92, 23, /NASA/.test(p.source) ? '#0b4f8a' : '#a14a12', 990);
    let at = y + 148; for (const line of p.says) at = s.wrap(line, 52, at, 27, 980, dark) + 14;
    s.button('Previous', 20, y + 622, 220, 62, this.page > 0 ? () => { this.page--; } : null); s.button('Next', 260, y + 622, 220, 62, this.page < PAD_BOOK.length - 1 ? () => { this.page++; } : null);
  }
  /** Every switch the pad crew has. Nothing here is locked. */
  private switches(s: Panel, c: Countdown): void {
    const { set, g } = c;
    s.button(this.book ? 'Back to the switches' : 'Flight manual', 740, 16, 340, 56, () => { this.book = !this.book; }); if (this.book) { this.manual(s, 90); return; }
    s.text(`${Math.floor(g.t / 60)} min ${String(Math.floor(g.t % 60)).padStart(2, '0')} s on the clock`, 400, 46, 26, INK.dim, 330);
    ([['Oxygen', 'lox', 'ventLox', g.lox, g.coldLox, g.psiLox], ['Methane', 'fuel', 'ventFuel', g.fuel, g.coldFuel, g.psiFuel]] as const).forEach(([name, side, vent, level, cold, psi], i) => {
      const y = 88 + i * 158; s.box(20, y, 1060, 148, INK.card); s.text(name, 40, y + 34, 30, INK.text, 140, 'left', true);
      s.box(180, y + 22, 400, 24, '#0b1218'); s.box(180, y + 22, Math.min(400, level * 4), 24, side === 'lox' ? '#79c0ff' : INK.on); s.text(`${level.toFixed(1)} %`, 596, y + 34, 26, INK.text, 100, 'left', true);
      s.text(`Tank ${Math.round(70 - cold * (side === 'lox' ? 367 : 328))} °F`, 730, y + 34, 25, INK.dim, 160); s.text(`${psi.toFixed(0)} psi`, 1060, y + 34, 28, INK.text, 130, 'right', true);
      RATES.forEach((r: Rate, k) => s.button(r, 40 + k * 142, y + 74, 134, 58, () => { set[side] = r; }, set[side] === r));
      s.button(set[vent] ? 'Vent is open' : 'Vent is shut', 790, y + 74, 270, 58, () => { set[vent] = !set[vent]; }, set[vent]);
    });
    s.box(20, 404, 1060, 84, INK.card); s.text('Helium bottles', 40, 446, 26, INK.text, 190, 'left', true); (['Vent', 'Hold', 'Fill to 1400', 'Fill to 3150'] as Bottles[]).forEach((b, k) => s.button(b, 240 + k * 160, 417, 152, 58, () => { set.bottles = b; }, set.bottles === b)); s.text(`${g.bottle.toFixed(0)} psi`, 1060, 446, 28, INK.text, 150, 'right', true);
    const flip = (label: string, k: 'bubble' | 'press' | 'onboard' | 'align' | 'armed' | 'water' | 'arms', i: number, on = set[k]) => s.button(label, 20 + (i % 4) * 267, 500 + Math.floor(i / 4) * 66, 259, 58, () => { set[k] = !set[k]; }, on);
    flip(`Bubbling ${set.bubble ? 'on' : 'off'}`, 'bubble', 0); flip(set.press ? 'Helium to tanks: on' : 'Helium to tanks: off', 'press', 1); flip(set.onboard ? 'On its own batteries' : 'On ground power', 'onboard', 2); flip(set.align ? g.aligned >= 1 ? 'Gyros lined up' : `Gyros ${Math.round(g.aligned * 100)} %` : 'Line up the gyros', 'align', 3);
    flip(set.armed ? 'Termination armed' : 'Termination safe', 'armed', 4); flip(set.water ? 'Water on' : 'Water off', 'water', 5); flip(set.arms ? 'Service arm across' : 'Service arm back', 'arms', 6, !set.arms);
    s.box(821, 566, 259, 58, INK.card); s.button('−', 827, 571, 54, 48, set.hold > 0 ? () => { set.hold--; } : null); s.text(`Hold ${set.hold} s`, 950, 596, 24, INK.text, 125, 'center', true); s.button('+', 1020, 571, 54, 48, set.hold < 10 ? () => { set.hold++; } : null);
    s.text(`Wind ${g.wind.toFixed(0)} knots, limit ${WIND_LIMIT}`, 28, 660, 26, g.wind > WIND_LIMIT ? INK.bad : INK.dim, 420); s.text(`Batteries ${g.battery.toFixed(0)} %`, 500, 660, 26, INK.dim, 250); if (c.heard) s.text(c.heard, 28, 702, 25, INK.bad, 1040);
    const wet = this.shop.program.state.dev.wet; s.button('Launch', wet ? 20 : 392, 750, wet ? 420 : 338, 92, () => this.go(), !!wet); s.button(`Rehearse, ${dollars(REHEARSAL)}`, wet ? 450 : 20, 750, wet ? 280 : 362, 92, () => this.rehearse(), !wet); s.button(g.lox > 1 ? `Scrub, ${dollars(SCRUB)}` : 'Back to the hangar', 740, 750, 340, 92, () => this.revert());
  }
}
