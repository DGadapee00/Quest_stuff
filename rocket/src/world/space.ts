import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { dollars } from '../sim/money';
import { dial, pick, type Knob } from '../sim/shop/process';
import { LANDER_NOTES, SPACE_BOOK } from '../sim/shop/library';
import { GEAR, TALL } from '../sim/space/descent';
import { LIFT, MISSIONS, SITES, bill, kickDry, kickDv, liftOf, mission, moonward, refusal, siteOf, stack, type Mission, type Plan } from '../sim/space/missions';
import { DAY, MOON, PARK, RE, RM, moonAt, type Point } from '../sim/space/path';
import { TRIM_AT, voyage, type Deal, type Nudge, type Voyage } from '../sim/space/voyage';
import { INK, Panel } from '../vr/panel';
import { COLOR, add, bake, canvasTexture, darkMetal, metal, paint, type Shop } from './kit';
import { Moonscape } from './moonscape';
import { drawKnob } from './process-station';
import * as Round from './round';

type View = 'trip' | 'earth' | 'moon' | 'ship';
const VIEWS: [View, string][] = [['trip', 'Whole trip'], ['earth', 'Earth'], ['moon', 'Moon'], ['ship', 'Ship']];
const MM = 1e6; // one unit inside the model is a thousand kilometers
const MIDDLE = new THREE.Vector3(0, 1.28, -1.75), REHEARSE = 25;

/** The flight room: customers, the plan, and the Earth and Moon hanging in the air at true scale. Then the landing, from the ground. */
export class Space {
  readonly scene = new THREE.Scene();
  readonly moonscape: Moonscape;
  private readonly room = new THREE.Group();
  private readonly model = new THREE.Group();
  private readonly console = new Panel(1000, 860, 0.92);
  private readonly paper = new Panel(880, 860, 0.81);
  private readonly dash = new Panel(900, 620, 5);
  private readonly earth: THREE.Mesh;
  private readonly clouds: THREE.Mesh;
  private readonly moon: THREE.Mesh;
  private readonly ship: THREE.Mesh;
  private readonly tags: Record<'earth' | 'moon' | 'ship', THREE.Sprite>;
  private readonly path: Line2;
  private readonly flown: Line2;
  private readonly hook: Line2;
  private tab: 'job' | 'rocket' | 'path' | 'gear' = 'job';
  private sheet: 'customer' | 'numbers' | 'library' = 'customer';
  private group: 'Sensors' | 'Safety' | 'Landing' = 'Sensors';
  private chosen = 'watcher';
  private page = 0;
  private view: View = 'trip';
  private yaw = 0.5;
  private tilt = 0.75;
  private scale = 1e-3;
  private readonly center = new THREE.Vector3();
  private phase: 'plan' | 'fly' | 'trim' | 'land' | 'done' = 'plan';
  private live = false;
  private v: Voyage | null = null;
  private t = 0;
  private nudge: Nudge = { along: 0, left: 0 };
  private drawn = '';
  private points: Point[] = [];
  private says = '';
  /** The flight is over: tell the pad, so the bill can be paid. */
  onSettled: (how: 'orbit' | 'missed') => void = () => {};

  constructor(private readonly shop: Shop, environment: THREE.Texture | null) {
    const { scene, room, model } = this, load = new THREE.TextureLoader(), tex = (name: string, color = true) => { const t = load.load(`./space/${name}.jpg`); if (color) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }, earthMap = tex('earth'), moonMap = tex('moon');
    scene.background = new THREE.Color(0x020308); scene.environment = environment; scene.environmentIntensity = 0.28; scene.add(room);
    // Real stars are points, not smears, so these are points.
    const stars = new Float32Array(3 * 5000), tint = new Float32Array(3 * 5000); for (let i = 0; i < 5000; i++) { const milky = i % 5 < 2, a = Math.random() * 6.283, h = milky ? (Math.random() + Math.random() + Math.random() - 1.5) * 0.24 : Math.random() * 2 - 1, r = Math.sqrt(1 - h * h), p = new THREE.Vector3(r * Math.cos(a), h, r * Math.sin(a)); if (milky) p.applyEuler(new THREE.Euler(1.05, 0, 0.4)); p.multiplyScalar(4800).toArray(stars, i * 3); const b = 0.25 + 0.75 * Math.random() ** 4, w = Math.random(); tint.set([b * (0.8 + 0.2 * w), b * 0.92, b * (1.05 - 0.2 * w)], i * 3); }
    const dots = new THREE.BufferGeometry(); dots.setAttribute('position', new THREE.BufferAttribute(stars, 3)); dots.setAttribute('color', new THREE.BufferAttribute(tint, 3)); const sky = new THREE.Points(dots, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, toneMapped: false })); sky.frustumCulled = false; scene.add(sky);

    // A dark round floor with a lit edge, and the ring the model floats over.
    const floor = new THREE.Group(); add(floor, new Round.CylinderGeometry(3, 3.1, 0.12, 128), paint(0x141b22, 0.6, 0.32), 0, -0.06, -0.8); add(floor, new Round.TorusGeometry(3.02, 0.014, 12, 160).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff8a3d, toneMapped: false }), 0, 0, -0.8);
    add(floor, new Round.CylinderGeometry(0.62, 0.74, 0.5, 96), paint(0x1b242d, 0.7, 0.3), 0, 0.25, MIDDLE.z); add(floor, new Round.TorusGeometry(0.6, 0.016, 14, 128).rotateX(Math.PI / 2), metal(), 0, 0.5, MIDDLE.z); add(floor, new Round.TorusGeometry(0.5, 0.006, 10, 128).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x79c0ff, toneMapped: false }), 0, 0.505, MIDDLE.z); add(floor, new Round.CylinderGeometry(0.49, 0.49, 0.01, 96), darkMetal(), 0, 0.5, MIDDLE.z); bake(floor); room.add(floor);
    const light = new THREE.DirectionalLight(0xfff6e6, 3.4); light.position.set(-4, 1.8, 2.5); room.add(light, new THREE.HemisphereLight(0x8fb4dd, 0x20262c, 0.35));

    room.add(model); const ball = (r: number, m: THREE.Material) => { const b = new THREE.Mesh(new Round.SphereGeometry(r, 96, 64), m); model.add(b); return b; };
    this.earth = ball(RE / MM, new THREE.MeshStandardMaterial({ map: earthMap, roughness: 0.65 })); this.clouds = ball((RE / MM) * 1.008, new THREE.MeshStandardMaterial({ color: 0xffffff, alphaMap: tex('clouds', false), transparent: true, depthWrite: false, roughness: 1 })); this.earth.add(this.clouds);
    // A thin blue edge where the air is.
    const air = new THREE.Mesh(new Round.SphereGeometry((RE / MM) * 1.025, 96, 64), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 n; varying vec3 e; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); e = normalize(-p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec3 n; varying vec3 e; void main(){ float k = pow(clamp(1. + dot(n, e) * 3.4, 0., 1.), 2.) ; gl_FragColor = vec4(.35, .62, 1., (1. - k) * .55 * smoothstep(0., .25, -dot(n, e))); }' })); this.earth.add(air);
    this.moon = ball(RM / MM, new THREE.MeshStandardMaterial({ map: moonMap, bumpMap: tex('moon-height', false), bumpScale: 6, roughness: 1 }));
    this.ship = new THREE.Mesh(new THREE.OctahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); model.add(this.ship);
    const tag = (words: string) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTexture(256, 64, (c) => { c.font = '600 40px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#dbe7f2'; c.fillText(words, 128, 34); }), transparent: true, depthTest: false, toneMapped: false })); model.add(s); return s; }; this.tags = { earth: tag('Earth'), moon: tag('Moon'), ship: tag('Ship') };
    const line = (color: number, width: number, opacity = 1) => { const l = new Line2(new LineGeometry(), new LineMaterial({ color, linewidth: width, transparent: opacity < 1, opacity, toneMapped: false })); l.frustumCulled = false; model.add(l); return l; };
    this.path = line(0x79c0ff, 2.2, 0.75); this.flown = line(0xff8a3d, 3.4); this.hook = line(0x63d297, 2.4, 0.9);
    const orbit = line(0x9aa7b3, 1.2, 0.35); orbit.geometry.setPositions(Array.from({ length: 257 }, (_, i) => { const a = (i / 256) * Math.PI * 2; return [(MOON / MM) * Math.cos(a), 0, (MOON / MM) * Math.sin(a)]; }).flat());

    // Take hold of space and turn it.
    const grip = new THREE.Mesh(new Round.SphereGeometry(0.85, 32, 20), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); grip.position.copy(MIDDLE); let was: [number, number] = [0, 0];
    grip.userData.target = { kind: 'slide', grab: () => { was = [this.yaw, this.tilt]; }, move: (d: THREE.Vector3) => { this.yaw = was[0] + d.x * 2.4; this.tilt = Math.max(-1.5, Math.min(1.5, was[1] + d.y * -2.4)); }, drop: () => {} }; room.add(grip); shop.hands.touchable.add(grip);
    this.paper.mesh.position.set(-1.08, 1.5, -1.05); this.paper.mesh.rotation.y = 0.72; this.console.mesh.position.set(1.1, 1.5, -1.05); this.console.mesh.rotation.y = -0.72; room.add(this.paper.mesh, this.console.mesh); for (const p of [this.paper, this.console, this.dash]) shop.hands.touchable.add(p.mesh);

    this.moonscape = new Moonscape(earthMap, shop.camera); scene.add(this.moonscape.root); this.moonscape.root.add(this.dash.mesh); this.dash.mesh.traverse((o) => { o.castShadow = false; }); this.chosen = shop.program.state.deal?.id ?? 'watcher';
  }
  /** How far to stand from the mark: taller landers want more room. */
  get standAt(): number { return this.v?.mission.id === 'bluemoon' ? 27 : 17; }
  get busy(): boolean { return this.live && this.phase !== 'plan'; }
  get result(): Voyage['over'] { return this.phase === 'done' ? this.v!.over : null; }
  private get deal(): Deal | null { return this.shop.program.state.deal; }

  /** The rocket got it to orbit. Now it is on its own. */
  follow(): void { this.live = true; this.nudge = { along: 0, left: 0 }; this.launch(); }
  private compute(): Voyage { const { program } = this.shop, d = this.deal!; return this.live ? voyage(d, program.slip, this.nudge, program.voyageSeed) : voyage(d); }
  private launch(): void { this.v = this.compute(); this.phase = 'fly'; this.t = 0; this.says = ''; this.view = moonward(this.v.mission) ? 'trip' : 'earth'; this.points = this.v.trip?.points ?? earthPath(this.v.mission, this.deal!.plan); this.drawn = ''; this.shop.sound.beep(700, 0.2); }
  private rehearse(): void {
    const d = this.deal!, m = mission(d.id), no = refusal(d.plan, m); if (no) { this.says = no; return; }
    const heavy = stack(d.plan, m) / d.plan.size, can = liftOf(siteOf(d.plan), m.kind === 'polar'); if (heavy > can) { this.says = `It never got to orbit. ${Math.round(stack(d.plan, m)).toLocaleString('en-US')} kg is too much for a size ${d.plan.size} rocket from there.`; return; }
    this.shop.program.pay(REHEARSE, 'test'); this.live = false; this.launch();
  }
  private stop(): void { this.phase = 'plan'; this.live = false; this.v = null; this.drawn = ''; }
  private settle(): void { const ok = !!this.v?.over?.ok, live = this.live; this.stop(); if (this.moonscape.root.visible) this.shop.travel('space'); if (live) this.onSettled(ok ? 'orbit' : 'missed'); }
  private down(): void { const d = this.deal!, v = this.v!; this.moonscape.stage(d.id, v.mission.site ?? 'flat', d.gear.legs, v.landing!); this.phase = 'land'; this.t = Math.max(0, v.landing!.ticks[v.landing!.ticks.length - 1].t - 140); this.shop.travel('moon'); }

  update(dt: number, here: 'space' | 'moon' | null): void {
    this.room.visible = here === 'space'; this.moonscape.root.visible = here === 'moon'; if (!here) return;
    if (this.phase === 'land') this.landing(dt);
    if (here === 'moon') { if (this.v?.landing) this.moonscape.update(dt, this.t); this.face(); this.drawDash(); return; }
    if (this.phase === 'fly') this.travel(dt);
    this.place(dt); this.drawConsole(); this.drawPaper();
  }
  private travel(dt: number): void {
    const v = this.v!, end = this.points[this.points.length - 1].t, before = this.t; this.t = Math.min(end, this.t + (end / 15) * dt);
    if (this.live && v.trip && before < TRIM_AT && this.t >= TRIM_AT && end > TRIM_AT) { this.t = TRIM_AT; this.phase = 'trim'; this.shop.sound.beep(880, 0.3); this.shop.news('Tracking has a fix. The path can be nudged now.'); return; }
    if (this.t < end) return;
    if (v.landing) { this.view = 'moon'; this.down(); return; }
    this.phase = 'done'; const o = v.over!; this.view = !v.trip ? 'earth' : v.trip.missed ? 'trip' : 'moon'; this.shop.sound.beep(o.ok ? 1100 : 150, 0.4); this.shop.news(`${o.head}.`, !o.ok);
  }
  private landing(dt: number): void {
    const l = this.v!.landing!, end = l.ticks[l.ticks.length - 1].t, s = this.moonscape.sample(this.t), before = this.t; this.t = Math.min(end, this.t + dt * (s.alt > 1200 ? 4 : 1)); this.shop.sound.rocket(0); // no air, no sound
    for (const e of l.events) if (e.t > before && e.t <= this.t && e.t < end) this.shop.news(`${e.text}.`, e.bad);
    if (this.t >= end) { this.phase = 'done'; this.shop.hands.buzz(null, l.ok ? 0.3 : 1, 200); this.shop.sound.beep(l.ok ? 1100 : 150, 0.4); this.shop.news(`${l.head}.`, !l.ok); }
  }

  private at(t: number): Point { const p = this.points, i = p.findIndex((q) => q.t >= t); if (i <= 0) return p[i === 0 ? 0 : p.length - 1]; const [a, b] = [p[i - 1], p[i]], k = (t - a.t) / Math.max(1e-6, b.t - a.t); return { t, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }; }
  /** Put the model where the player is looking, at the scale they asked for. */
  private place(dt: number): void {
    const d = this.deal, planning = this.phase === 'plan', key = planning ? JSON.stringify(d?.plan ?? null) + (d?.id ?? '') : `${this.phase}${JSON.stringify(this.nudge)}`;
    if (key !== this.drawn) {
      this.drawn = key; if (planning) { this.v = d && moonward(mission(d.id)) ? voyage(d) : null; this.points = this.v?.trip?.points ?? earthPath(d ? mission(d.id) : MISSIONS[0], d?.plan ?? null); } else if (this.phase === 'trim') { this.v = this.compute(); this.points = this.v.trip!.points; }
      this.path.geometry.dispose(); this.path.geometry = new LineGeometry(); this.path.geometry.setPositions(this.points.flatMap((p) => [p.x / MM, 0, -p.y / MM]));
      // The last part again, as seen from the Moon.
      const trip = this.v?.trip, end = trip?.end, last = end && moonAt(end.t), seen = last ? this.points.filter((p) => { const m = moonAt(p.t); return Math.hypot(p.x - m[0], p.y - m[1]) < 40e6; }).map((p) => { const m = moonAt(p.t); return [(p.x - m[0] + last[0]) / MM, 0, -(p.y - m[1] + last[1]) / MM]; }) : []; this.hook.visible = seen.length > 2; if (this.hook.visible) { this.hook.geometry.dispose(); this.hook.geometry = new LineGeometry(); this.hook.geometry.setPositions(seen.flat()); }
    }
    const trip = this.v?.trip, still = planning || this.phase === 'trim', t = still ? trip?.end.t ?? 0 : this.t, now = this.at(t), [mx, my] = moonAt(trip ? t : 0), moon = new THREE.Vector3(mx / MM, 0, -my / MM), ship = new THREE.Vector3(now.x / MM, 0, -now.y / MM);
    const done = this.points.filter((p) => p.t <= t); this.flown.visible = !still && done.length > 1; if (this.flown.visible) { this.flown.geometry.dispose(); this.flown.geometry = new LineGeometry(); this.flown.geometry.setPositions([...done, now].flatMap((p) => [p.x / MM, 0, -p.y / MM])); }
    const far = this.points.reduce((a, p) => Math.max(a, Math.hypot(p.x, p.y)), 0) / MM, m = d && mission(d.id), wide = m && moonward(m) ? MOON / MM : Math.max(9, far);
    const goal = { trip: 0.72 / wide, earth: Math.min(0.4 / (RE / MM), 0.72 / (m && moonward(m) ? 9 : wide)), moon: 0.22 / (RM / MM), ship: 0.72 / 40 }[this.view], look = this.view === 'moon' ? moon : this.view === 'ship' ? ship : new THREE.Vector3(), k = Math.min(1, dt * 3.5);
    this.scale *= (goal / this.scale) ** k; this.center.lerp(look, Math.min(1, dt * 5)); if (this.view === 'ship' && this.phase === 'fly') this.center.copy(look);
    const { model } = this; model.scale.setScalar(this.scale); model.rotation.set(this.tilt, 0, 0); model.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw)); model.position.copy(this.center).multiplyScalar(-this.scale).applyQuaternion(model.quaternion).add(MIDDLE);
    this.moon.position.copy(moon); this.moon.rotation.y = Math.atan2(my, mx) + Math.PI; this.ship.position.copy(ship); this.ship.scale.setScalar(0.0055 / this.scale); this.ship.visible = !still;
    // Too small to see from far off, so mark them with a dot of light at least this big.
    const least = 0.011 / this.scale; this.earth.scale.setScalar(Math.max(1, least / (RE / MM))); this.moon.scale.setScalar(Math.max(1, (least * 0.6) / (RM / MM))); this.earth.rotation.y += dt * 0.04; this.clouds.rotation.y += dt * 0.012;
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(model.quaternion.clone().invert()), put = (s: THREE.Sprite, p: THREE.Vector3, r: number) => { s.scale.set(0.16 / this.scale, 0.04 / this.scale, 1); s.position.copy(p).addScaledVector(up, r + 0.028 / this.scale); }; put(this.tags.earth, this.earth.position, (RE / MM) * this.earth.scale.x); put(this.tags.moon, moon, (RM / MM) * this.moon.scale.x); put(this.tags.ship, ship, 0.006 / this.scale); this.tags.ship.visible = this.ship.visible; this.tags.moon.visible = this.moon.visible = this.view !== 'earth'; this.tags.earth.visible = this.view !== 'moon';
  }

  private knobs(): Knob[] {
    const d = this.deal!, m = mission(d.id), step = m.mass > 5000 ? 50 : m.mass > 1500 ? 20 : 5, most = m.kind === 'polar' ? 200 : m.kind === 'low' ? 100 : Math.ceil((m.mass * 3.4) / 100) * 100;
    if (this.tab === 'rocket') return [pick('site', 'Launch from', ...SITES.map((s) => s.name)), dial('size', 'Rocket size', '×', 1, Math.max(8, Math.ceil(m.mass / 60)), 0.5, 1), dial('fuel', 'Transfer stage propellant', 'kg', 0, most, step)];
    if (moonward(m)) return [dial('lead', 'The Moon is ahead by', '°', 90, 150, 0.05, 2), dial('dv1', 'Burn for the Moon', 'm/s', 3050, 3250, 1), dial('spare', 'Kept back for nudges', 'm/s', 0, 120, 5)];
    return m.kind === 'geo' ? [dial('dv1', 'First burn', 'm/s', 1800, 2800, 1), dial('dv2', 'Second burn', 'm/s', 1200, 2200, 1)] : [dial('dv1', 'First burn', 'm/s', 0, 200, 1), dial('dv2', 'Second burn', 'm/s', 0, 200, 1)];
  }
  private readonly face = (): void => { const { mesh } = this.dash; mesh.position.set(5, 3.1, this.standAt - 9); mesh.rotation.y = -0.45; };
  private buttons(s: Panel, y: number): void { VIEWS.forEach(([v, label], i) => s.button(label, 20 + i * 241, y, 235, 48, () => { this.view = v; }, this.view === v)); }

  private drawConsole(): void {
    const { program } = this.shop, { state } = program, d = this.deal, m = d ? mission(d.id) : MISSIONS[0], v = this.v;
    this.console.draw(JSON.stringify([this.tab, this.group, this.chosen, this.view, this.phase, this.live, this.says, d, this.nudge, state.done, state.onPad, state.books.cash, this.phase === 'fly' ? Math.round(this.t / 3000) : 0, this.drawn]), (s) => {
      if (this.phase !== 'plan') { this.drawFlight(s, v!); return; }
      ([['job', 'Customers'], ['rocket', 'Rocket'], ['path', 'Path'], ['gear', 'Lander']] as const).forEach(([t, label], i) => s.button(label, 20 + i * 241, 12, 235, 52, (t === 'rocket' && d) || t === 'job' || (t === 'path' && d) || (t === 'gear' && m.kind === 'lander') ? () => { this.tab = t; this.says = ''; } : null, this.tab === t));
      if (this.tab === 'job' || !d) {
        MISSIONS.forEach((q, i) => { const y = 78 + i * 66, on = q.id === this.chosen; s.button('', 20, y, 960, 60, () => { this.chosen = q.id; this.sheet = 'customer'; }, on); const ink = on ? '#1c1208' : INK.text; s.text(q.name, 40, y + 31, 28, ink, 330, 'left', true); s.text(q.wants[0], 390, y + 31, 23, on ? '#1c1208' : INK.dim, 380); s.text(state.done.includes(q.id) ? 'Done' : dollars(q.pay), 960, y + 31, 26, on ? '#1c1208' : state.done.includes(q.id) ? INK.good : INK.text, 170, 'right', true); });
        const signed = (d?.id ?? 'watcher') === this.chosen; s.text(d ? `Signed: ${m.name}` : 'Nothing signed. The rocket carries the 150 kg Earth watcher.', 28, 580, 25, INK.dim, 560); s.button(signed ? 'This is your job' : 'Sign for this one', 610, 552, 370, 58, signed || state.onPad ? null : () => { program.sign(this.chosen); this.says = ''; if (this.deal) this.tab = 'rocket'; }, !signed);
      } else if (this.tab === 'gear') {
        (['Sensors', 'Safety', 'Landing'] as const).forEach((g, i) => s.button(g, 20 + i * 322, 78, 314, 46, () => { this.group = g; }, this.group === g));
        GEAR.filter((k) => k.group === this.group).forEach((k, i) => drawKnob(s, k.choices ? pick(k.id, k.label, ...k.choices) : dial(k.id, k.label, k.unit!, k.min!, k.max!, k.step!, k.step! < 1 ? 1 : 0), d.gear as unknown as Record<string, string | number>, 30, 140 + i * 98, 940, state.seed));
      } else {
        const set = { ...d.plan, site: siteOf(d.plan).name } as unknown as Record<string, string | number>;
        const live = new Proxy(set, { set: (o, k: string, n) => { o[k] = n; if (!state.onPad) (d.plan as unknown as Record<string, string | number>)[k] = k === 'site' ? SITES.find((q) => q.name === n)!.id : n; return true; } }); this.knobs().forEach((k, i) => drawKnob(s, k, live, 30, 82 + i * 98, 940));
        const row = (a: string, b: string, i: number, bad = false) => { s.text(a, 36, 400 + i * 42, 25, INK.dim, 560); s.text(b, 966, 400 + i * 42, 27, bad ? INK.bad : INK.text, 380, 'right', true); }, kg = (n: number) => `${Math.round(n).toLocaleString('en-US')} kg`;
        if (this.tab === 'rocket') { row('On top of the rocket, all told', kg(stack(d.plan, m)), 0); row('That is, for each step in size', kg(stack(d.plan, m) / d.plan.size), 1); row('The transfer stage can give', `${Math.round(kickDv(d.plan, m)).toLocaleString('en-US')} m/s`, 2); const owe = bill(d.plan, m, program.value); row(owe > 0 ? 'Your share of the bill if it is lost' : 'Your share of the bill', owe > 0 ? dollars(owe) : 'Nothing. The advance covers it', 3, owe > state.books.cash); }
        else if (v?.trip) { const { trip } = v, km = Math.round(trip.near / 1000).toLocaleString('en-US'), short = d.plan.dv1 > kickDv(d.plan, m) + 1; row('Transfer stage', short ? `${Math.round(d.plan.dv1 - kickDv(d.plan, m))} m/s short` : 'Has enough', 0, short); row('Closest to the Moon', trip.hit === 'moon' ? 'Flies into it' : trip.hit === 'earth' ? 'Falls back to Earth' : trip.missed ? 'Never gets close' : `${km} km up`, 1, trip.missed || !!trip.hit); if (!trip.missed && !trip.hit) { row('Gets there after', `${(trip.end.t / DAY).toFixed(2)} days`, 2); row('To stop there it needs, and has', `${Math.round(v.stop)} and ${Math.round(v.has)} m/s`, 3, v.stop > v.has); } }
        else { row('The transfer stage can give', `${Math.round(kickDv(d.plan, m))} m/s`, 0); row('The two burns ask for', `${Math.round(d.plan.dv1 + d.plan.dv2)} m/s`, 1, d.plan.dv1 + d.plan.dv2 > kickDv(d.plan, m)); }
      }
      this.buttons(s, 626); s.box(20, 686, 960, 78, '#0b1218'); s.wrap(state.onPad ? 'The rocket is on the pad. The plan is locked.' : this.says || (this.tab === 'gear' ? `Near empty, the middle of its mass sits ${TALL[d!.id]} m up. ${LANDER_NOTES}` : 'Hold the model and drag to turn it.'), 38, 712, 22, 925, '#dfe9ef');
      s.button(`Rehearse it, ${dollars(REHEARSE)}`, 20, 780, 470, 66, d && !program.broke ? () => this.rehearse() : null, !!d); s.button('Back to the hangar', 510, 780, 470, 66, () => this.shop.travel(state.onPad ? 'pad' : 'hangar'));
    });
  }
  private drawFlight(s: Panel, v: Voyage): void {
    const plan = this.deal!.plan; s.text(this.live ? v.mission.name : `Rehearsal: ${v.mission.name.toLowerCase()}`, 28, 44, 34, INK.text, 620, 'left', true); if (v.trip) s.text(`Day ${(this.t / DAY).toFixed(1)}`, 970, 44, 32, INK.on, 200, 'right', true); this.buttons(s, 78);
    v.events.filter((e) => e.t <= this.t || this.phase === 'done').forEach((e, i) => { if (v.trip) s.text(`${(e.t / DAY).toFixed(1)}`, 36, 168 + i * 44, 23, INK.dim); s.text(e.text, 110, 168 + i * 44, 26, e.bad ? INK.bad : INK.text, 860); });
    if (this.phase === 'trim') {
      const { trip } = v; s.text('Tracking has a fix. Without a nudge the path goes here.', 28, 270, 26, INK.dim, 940); s.text(!trip || trip.missed ? 'It misses the Moon' : trip.hit === 'moon' ? `${Math.round(-trip.near / 1000)} km under the ground` : trip.hit ? 'It falls back to Earth' : `Passes the Moon ${Math.round(trip.near / 1000).toLocaleString('en-US')} km up`, 28, 316, 36, trip?.hit || trip?.missed ? INK.bad : INK.good, 940, 'left', true);
      drawKnob(s, dial('along', 'Push along the path', 'm/s', -20, 20, 0.1, 1), this.nudge as unknown as Record<string, number>, 30, 350, 940); drawKnob(s, dial('left', 'Push to the left of it', 'm/s', -20, 20, 0.1, 1), this.nudge as unknown as Record<string, number>, 30, 448, 940);
      const used = Math.hypot(this.nudge.along, this.nudge.left); s.text(`${used.toFixed(1)} of the ${plan.spare} m/s kept back`, 966, 566, 27, used > plan.spare ? INK.bad : INK.dim, 500, 'right'); s.button('Do it, and carry on', 20, 770, 470, 76, () => { this.v = this.compute(); this.points = this.v.trip!.points; this.phase = 'fly'; this.t = TRIM_AT + 1; this.drawn = ''; }, true);
    }
    if (this.phase === 'done') { const o = v.over!; s.wrap(o.head, 28, 560, 40, 940, o.ok ? INK.good : INK.bad); if (o.why) s.wrap(`${o.why}.`, 28, 616, 27, 940, INK.text); s.button(this.live ? 'Settle the account' : 'Back to the plan', 20, 770, 470, 76, () => this.settle(), true); if (v.landing) s.button('See the landing again', 510, 770, 470, 76, () => this.down()); }
  }
  private drawPaper(): void {
    const { program } = this.shop, d = this.deal, q = mission(this.tab === 'job' || !d ? this.chosen : d.id), pages = this.sheet === 'library' ? SPACE_BOOK.length : 1; this.page = Math.min(this.page, pages - 1);
    this.paper.draw(JSON.stringify([this.sheet, this.page, q.id, d, this.v?.stop, program.value]), (s) => {
      ([['customer', 'Requirements'], ['numbers', 'Speed budget'], ['library', 'Library']] as const).forEach(([k, label], i) => s.button(label, 12 + i * 288, 16, 280, 56, () => { this.sheet = k; this.page = 0; }, this.sheet === k)); s.box(12, 84, 856, 700, '#f3efe4');
      const dark = '#1d2a33', soft = '#5d6a70'; let y = 128;
      if (this.sheet === 'customer') {
        s.text(q.name, 40, y, 36, dark, 800, 'left', true); y = s.wrap(`${q.customer}. ${q.like}.`, 40, y + 46, 23, 800, soft) + 16; for (const w of q.wants) { s.dot(48, y, 4, soft); y = s.wrap(w, 66, y, 27, 760, dark) + 10; }
        s.path([[40, y + 4], [840, y + 4]], '#b9b29d', 2); y += 40; const row = (a: string, b: string) => { s.text(a, 40, y, 25, soft, 430); s.text(b, 840, y, 27, dark, 380, 'right', true); y += 42; };
        row('Paid in advance', q.advance ? dollars(q.advance) : 'Nothing'); row('Paid when it works', dollars(q.pay)); row(`Our rocket at size 1, new`, dollars(program.value)); if (q.dry < q.mass) row('Its own propellant', `${(q.mass - q.dry).toLocaleString('en-US')} kg, rated ${q.isp} s`); if (q.kind === 'lander') row('Its engines push', `${(q.thrust / 1000).toFixed(1)} kN`);
        s.wrap('A bigger rocket is the same drawings, scaled up. The one you built in the hangar decides how well it was made. Twice the size costs about half as much again.', 40, y + 14, 22, 800, '#a14a12');
      } else if (this.sheet === 'numbers') {
        s.text('What the trip asks for', 40, y, 34, dark, 800, 'left', true); y += 58; const m = d && mission(d.id), p: Plan | null = d && d.plan, row = (a: string, need: string, has: string) => { s.text(a, 40, y, 24, dark, 400); s.text(need, 640, y, 25, dark, 190, 'right', true); s.text(has, 840, y, 25, soft, 180, 'right'); y += 48; };
        s.text('Needs, m/s', 640, y, 21, soft, 180, 'right'); s.text('Has, m/s', 840, y, 21, soft, 180, 'right'); y += 42; row('Ground to a 300 km orbit', 'about 9,300', `size × ${LIFT} kg`);
        if (m && p && moonward(m)) { row('Orbit to the Moon', '?', Math.round(kickDv(p, m)).toLocaleString('en-US')); row('Nudges on the way', '?', String(p.spare)); row('Stop at the Moon', this.v?.stop ? Math.round(this.v.stop).toLocaleString('en-US') : '?', Math.round(this.v?.has ?? 0).toLocaleString('en-US')); if (m.kind === 'lander') row('Get down, and hold itself up', '?', this.v?.stop ? Math.round(this.v.has - this.v.stop).toLocaleString('en-US') : '?'); }
        else if (m && p && m.kind !== 'low') { row('First burn, to stretch the orbit', '?', String(p.dv1)); row('Second burn, to round it off', '?', String(p.dv2)); row('Transfer stage, for both', '', Math.round(kickDv(p, m)).toLocaleString('en-US')); }
        y += 10; for (const w of [`From the Cape, going east, our rocket lifts ${LIFT} kg to 300 km for each step in size. Sites nearer the equator lift more. Over the poles it lifts much less.`, 'The question marks are yours to work out. The library has the sums.', p && m ? `The transfer stage weighs ${Math.round(kickDry(p, m)).toLocaleString('en-US')} kg empty.` : 'Sign for a job to fill this in.']) y = s.wrap(w, 40, y, 23, 800, soft) + 12;
      } else { const p = SPACE_BOOK[this.page]; s.text(p.title, 40, y, 34, dark, 800, 'left', true); y = s.wrap(p.source, 40, y + 44, 21, 800, '#2b6385') + 14; for (const w of p.says) { s.dot(48, y, 4, soft); y = s.wrap(w, 66, y, 24, 760, dark) + 12; } }
      s.button('Back', 12, 798, 200, 52, this.page > 0 ? () => { this.page--; } : null); s.text(`${this.page + 1} of ${pages}`, 440, 824, 26, INK.dim, 300, 'center'); s.button('Next', 668, 798, 200, 52, this.page < pages - 1 ? () => { this.page++; } : null);
    });
  }
  private drawDash(): void {
    const v = this.v, l = v?.landing; this.dash.mesh.visible = !!l; if (!v || !l) return; const s0 = this.moonscape.sample(this.t), over = this.phase === 'done';
    this.dash.draw(`${this.t.toFixed(1)}${over}${this.live}`, (s) => {
      s.text(v.mission.name, 28, 42, 34, INK.text, 600, 'left', true); s.text(`${Math.floor(this.t / 60)} min ${String(Math.floor(this.t % 60)).padStart(2, '0')} s`, 872, 42, 30, INK.on, 230, 'right', true);
      const km = (h: number) => h > 2000 ? `${(h / 1000).toFixed(1)} km` : `${Math.max(0, h).toFixed(0)} m`; ([['True height', km(s0.alt)], ['It thinks', km(s0.thinks)], ['Falling', `${Math.max(0, -s0.vy).toFixed(1)} m/s`], ['Sideways', `${Math.abs(s0.vx).toFixed(1)} m/s`], ['Engine', `${Math.round(s0.push * 100)} %`], ['Propellant', `${Math.round(s0.fuel)} kg`]] as const).forEach(([a, b], i) => { const [x, y] = [28 + (i % 3) * 284, 80 + Math.floor(i / 3) * 100]; s.box(x, y, 274, 88, INK.card); s.text(a, x + 16, y + 24, 21, INK.dim); s.text(b, x + 16, y + 60, 34, INK.text, 244, 'left', true); });
      l.events.filter((e) => e.t <= this.t && (over || e.t < l.ticks[l.ticks.length - 1].t)).slice(over ? -2 : -5).forEach((e, i) => s.text(e.text, 32, 306 + i * 40, 26, e.bad ? INK.bad : INK.text, 840));
      if (over) { s.wrap(l.head, 28, 400, 40, 850, l.ok ? INK.good : INK.bad); s.wrap(`${l.why}.`, 28, 448, 24, 850); s.button(this.live ? 'Settle the account' : 'Back to the plan', 28, 548, 400, 62, () => this.settle(), true); s.button('See it again', 448, 548, 300, 62, () => this.down()); }
    });
  }
}

/** Circles and a stretched loop, for trips that stay near the Earth. Time here only orders the points. */
function earthPath(m: Mission, p: Plan | null): Point[] {
  const out: Point[] = [], a = RE + PARK, spin = (from: number, to: number, r0: number, r1: number) => { for (let i = 0; i <= 90; i++) { const k = i / 90, u = from + (to - from) * k, e = Math.abs(r1 - r0) / (r0 + r1), semi = (r0 + r1) / 2, r = r0 === r1 ? r0 : (semi * (1 - e * e)) / (1 + e * Math.cos(u - from)); out.push({ t: out.length, x: r * Math.cos(u), y: r * Math.sin(u) }); } };
  spin(0, Math.PI * 2, a, a); if (!p || m.kind === 'low' || p.dv1 <= 0) return out;
  const v = Math.sqrt(3.986004418e14 / a) + p.dv1, e = (v * v) / 2 - 3.986004418e14 / a, high = e < 0 ? Math.min(6e7, -3.986004418e14 / e - a) : 6e7; spin(Math.PI * 2, Math.PI * 3, a, Math.max(a + 1, high)); spin(Math.PI * 3, Math.PI * 5, high, high); return out;
}
