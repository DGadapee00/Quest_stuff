/**
 * The machines that feed the others and check them: saw, water jet, press brake, tube bender, dome spinner,
 * tensile tester, flow bench and ultrasonic scanner. The last three only measure: run badly, they mislead you.
 * Time is squeezed. Unless a line names a source, the numbers are our estimates.
 */
import { Rig, clamp, flip, lever, spring, wheel, type Gauge, type Luck } from './rig-base';
import type { Settings } from './shop/process';

const round = (v: number, digits: number) => Number(v.toFixed(digits));
const mean = (now: number, to: number, dt: number, lag: number) => now + (to - now) * Math.min(1, dt / lag);

/** Blade speed for each metal, m/min. Ordinary saw-chart figures. */
const BLADE: [RegExp, number][] = [[/alum/i, 105], [/copper/i, 90], [/stainless/i, 45], [/inconel/i, 25], [/steel/i, 60]];
export const bladeFor = (metal: unknown): number => BLADE.find(([r]) => r.test(String(metal)))?.[1] ?? 45;
export class Saw extends Rig {
  readonly name = 'Band saw';
  readonly card = ['Blade speed by metal, m/min: aluminum 105, which is as fast as this saw goes, copper 90, plain steel 60, stainless 45, Inconel 25.', 'Coolant on. Then feed until the chips are about 0.05 mm thick.', 'A round bar is widest in the middle. The same push spreads over more teeth there, so ease on more, then ease off.', 'Too light a push is bad too. The teeth rub and the metal goes hard in front of them.', 'Too hard a push bends the blade, and the cut runs off square.'];
  readonly controls = [wheel('speed', 'Blade', 0, 107, 20), lever('feed', 'Feed'), flip('wet', 'Coolant')];
  /** How far through, 0 to 1. */ done = 0; private hot = 20; private dull = 0; private bow = 0; private rub = 0; private chip = 0;
  get width(): number { return 2 * Math.sqrt(Math.max(0.02, this.done * (1 - this.done))); }
  protected run(dt: number): void {
    const v = this.at('speed'), best = bladeFor(this.plan.metal), push = this.at('feed'); if (push <= 0 || this.done >= 1) { this.chip = 0; this.hot += (20 - this.hot) * 0.2 * dt; return; }
    if (v < 5) { this.break('The teeth hooked in the bar and sheared off.', 'The bar was fed into a blade that was not moving.'); return; }
    this.chip = mean(this.chip, (0.11 * push) / (0.45 + 0.55 * this.width) * (1 - 0.5 * this.dull), dt, 0.2); const k = v / best;
    this.done = Math.min(1, this.done + this.chip * Math.min(k, 1.6) * 0.9 * dt / (0.45 + 0.55 * this.width) * 0.7);
    this.hot += (90 * k * k * (this.on('wet') ? 0.35 : 1.5) * (0.6 + this.chip * 8) - (this.hot - 20) * 0.5) * dt; if (this.hot > 190) this.dull = Math.min(1, this.dull + 0.12 * dt); if (this.dull > 0.35) this.marks.add('blunted');
    this.bow = Math.max(this.bow, (this.chip - 0.07) * 22 + this.dull * 0.6); if (this.bow > 0.4) this.marks.add('skewed'); this.rub = this.chip < 0.02 ? this.rub + dt : 0; if (this.rub > 4) this.marks.add('hardened');
    if (this.chip > 0.13) this.break('A crack like a whip. The blade has come off its wheels.', 'The saw was pushed so hard that the blade snapped.');
  }
  gauges(): Gauge[] { return [{ label: 'Blade', value: this.at('speed'), unit: 'm/min', max: 107, digits: 0 }, { label: 'Chip', value: this.chip, unit: 'mm', max: 0.13, digits: 3 }, { label: 'Teeth', value: this.hot, unit: '°C', max: 400, digits: 0 }, { label: 'Cut through', value: this.done * 100, unit: '%', max: 100, digits: 0 }]; }
  stuck(): string | false { return this.done < 1 ? 'It is not cut through.' : this.at('speed') > 5 ? 'The blade is still running.' : false; }
  protected did(): Settings { return { off: round(Math.max(0, this.bow), 2) }; }
  protected saw(): string { return `The end is ${Math.max(0.05, this.bow).toFixed(2)} mm out of square.`; }
}

/** A thread of water and garnet. The bottom of the cut lags behind the top. */
export class Jet extends Rig {
  readonly name = 'Water jet';
  readonly card = ['Bring the pump up to 4000 bar, then turn on the garnet. Water alone does not cut metal.', 'Let it pierce right through before you move.', 'Keep the nozzle 3 mm off the plate. The plate is not flat, so follow it.', 'Slow travel cuts square. Fast travel leaves a slope and a rough bottom edge.', 'Garnet off, then pump down.'];
  readonly controls = [lever('pump', 'Pump', 0, 4140), flip('grit', 'Garnet'), wheel('high', 'Nozzle', 0, 20, 4, 12), lever('go', 'Travel')];
  bar = 0; /** Along the cut, 0 to 1. */ along = 0; /** How much of the plate it is through. */ depth = 0; private slope = 0; private sum = 0; private readonly wave = this.luck(981) * 6.28;
  /** How far the plate rises above the table just here, mm. */
  get bump(): number { return 1.8 * Math.sin(this.along * 7 + this.wave) - 1.8 * Math.sin(this.wave); }
  get gap(): number { return this.at('high') - this.bump; }
  protected run(dt: number): void {
    this.bar = mean(this.bar, this.at('pump'), dt, 1.2); const gap = this.gap, thick = Number(this.plan.thick ?? 25);
    if (gap <= 0.3) { this.break('The nozzle has bent against the plate.', 'The nozzle was run into the plate. It was following the table, not the metal.'); return; }
    const bite = this.on('grit') && this.bar > 1500 ? (this.bar / 4000) ** 1.4 * clamp(1.15 - 0.05 * Math.abs(gap - 3) ** 1.5, 0.1, 1.15) : 0, v = this.at('go'); if (this.on('grit') && this.bar < 1500) this.marks.add('clogged');
    if (v < 0.01) { this.depth = Math.min(1.3, this.depth + (bite * dt * 14) / thick); return; } if (this.along >= 1) return;
    const reach = clamp((bite * 0.42) / v / (thick / 25), 0, 1.3); this.depth = mean(this.depth, reach, dt, 0.5); this.along = Math.min(1, this.along + v * 0.09 * dt);
    if (this.depth < 1) this.marks.add('uncut'); const s = 0.4 * (v / 0.3) ** 1.3 + 0.35 * Math.abs(gap - 3); this.slope += s * v * dt; this.sum += v * dt; if (gap > 6) this.marks.add('frosted');
  }
  get taper(): number { return this.sum ? this.slope / this.sum : 0; }
  gauges(): Gauge[] { return [{ label: 'Pump', value: this.bar, unit: 'bar', max: 4200, digits: 0 }, { label: 'Nozzle to plate', value: this.gap, unit: 'mm', max: 20, digits: 1 }, { label: 'Depth of cut', value: Math.min(100, this.depth * 100), unit: '%', max: 100, digits: 0 }, { label: 'Slope of the edge', value: this.taper, unit: '°', max: 3, digits: 2 }, { label: 'Along the cut', value: this.along * 100, unit: '%', max: 100, digits: 0 }]; }
  stuck(): string | false { return this.along < 1 ? 'The blank is still part of the plate.' : this.bar > 100 ? 'The pump is still up.' : false; }
  protected did(): Settings { if (this.taper > 1) this.marks.add('sloped'); return { slope: round(this.taper, 2) }; }
  protected saw(): string { return `The edge slopes ${this.taper.toFixed(2)}°.`; }
}

/** Pull at yield MPa, stiffness MPa, and how far the outside may stretch across the grain. Bent cold, hard 7075 and magnesium crack. */
const SHEET: Record<string, [pull: number, stiff: number, most: number]> = { '2219': [350, 73000, 0.15], hard: [503, 71000, 0.06], soft: [100, 71000, 0.15], 'Mild steel': [250, 200000, 0.2], Magnesium: [200, 45000, 0.05] };
export const sheet = (metal: unknown, temper: unknown): [number, number, number] => SHEET[String(metal)] ?? (/7075/.test(String(metal)) ? SHEET[String(temper).startsWith('Soft') ? 'soft' : 'hard'] : SHEET['2219']);
/** Stretch on the outside of a right angle bend. */
export const outside = (t: number, nose: number): number => t / (2 * nose + t);
/** Metal springs back. How far depends on its strength, its stiffness and the radius it was bent over. */
export class Brake extends Rig {
  readonly name = 'Press brake';
  readonly card = ['Pick a nose at least 3 times as thick as the sheet. A sharper nose cracks it. A blunter one springs back more.', 'Bend across the grain of the sheet, not along it.', 'Push the ram down, then lift it right off. The angle only means something with the ram up.', 'It springs back. Creep up on the angle in two or three hits.', 'You cannot bend it back. It cracks.'];
  readonly controls = [wheel('nose', 'Nose radius', 2, 20, 4, 4), flip('across', 'Across the grain'), wheel('ram', 'Ram', 0, 30, 4)];
  /** Bend left in the sheet with nothing touching it, degrees. */ set = 0; private shown = 0; private hits = 0; private down = false; private readonly soft = 1 + 0.12 * (this.luck(982) - 0.5); private get t(): number { return Number(this.plan.thick ?? 3); }
  private sharp = 99; private readonly metal = sheet(this.plan.metal, this.plan.temper);
  /** Degrees it gives back for each degree of bend. Gardiner's formula. */
  get back(): number { const x = (this.at('nose') * this.metal[0] * this.soft) / (this.metal[1] * this.t); return clamp(3 * x - 4 * x ** 3, 0, 0.6); }
  /** Bend under the ram, for a die 10 thicknesses wide. */
  get held(): number { const d = this.at('ram') - 10; return d <= 0 ? 0 : 2 * Math.atan(d / (5 * this.t)) / Math.PI * 180; }
  protected run(dt: number): void {
    void dt; const h = this.held, free = this.at('ram') < 9.5;
    if (h > this.set) { this.down = true; const now = h * (1 - this.back); if (now > this.set) this.set = now; this.sharp = Math.min(this.sharp, this.at('nose')); const strain = outside(this.t, this.at('nose')) * Math.min(1, this.set / 60), most = this.metal[2] * (this.on('across') ? 1 : 0.6); if (strain > most) this.marks.add('split'); if (strain > most * 1.7) this.break('It has opened up along the whole bend.', 'The sheet was bent over too sharp a nose, and broke.'); }
    if (free) { if (this.down) { this.hits++; this.down = false; } this.shown = this.set; }
  }
  gauges(): Gauge[] { return [{ label: 'Ram', value: this.at('ram'), unit: 'mm', max: 30, digits: 1 }, { label: 'Push', value: this.held > this.set * 1.0 ? 4 + this.held * 0.12 : 0, unit: 'tons', max: 20, digits: 0 }, { label: 'Angle, ram up', value: this.shown, unit: '°', max: 120, digits: 1 }, { label: 'Hits', value: this.hits, unit: '', max: 10, digits: 0 }]; }
  stuck(): string | false { return this.at('ram') > 9.5 ? 'The ram is still down on it.' : this.set < 1 ? 'It is still flat.' : false; }
  protected did(): Settings { if (this.set > Number(this.plan.angle ?? 90) + 1) this.marks.add('overbent'); return { angle: round(this.set, 1), ...('nose' in this.plan ? { nose: round(this.sharp, 0) } : {}) }; }
  protected saw(): string { return `It measures ${this.set.toFixed(1)}°.`; }
}

/** Bending a tube: the outside stretches, the inside wants to buckle, and the middle wants to go flat. */
export class Bender extends Rig {
  readonly name = 'Tube bender';
  readonly card = ['Oil the mandrel and run it in. It holds the tube round from the inside.', 'Clamp, then swing the arm. Slow: the wall needs time to flow.', 'Boost pushes the tube in behind the bend, so the outside does not thin. Match it to the arm. Too much and the inside wrinkles.', 'It springs back about 3 degrees in 90. Go past the angle, then let go of the clamp and read it.', 'Mandrel out before you take it off.'];
  readonly controls = [flip('clamp', 'Clamp'), flip('core', 'Mandrel'), flip('oil', 'Oil'), lever('arm', 'Arm'), lever('boost', 'Boost')];
  /** Where the arm is, and what stays in the tube. */ swing = Number(this.there.angle ?? 0); set = this.swing; flat = 0; thin = 0; private crease = 0; private read = 0; private bare = false; private readonly give = 0.03 + 0.012 * (this.luck(983) - 0.5); private readonly tight = 3 / Math.max(0.5, Number(this.plan.radius ?? 3));
  /** Putting a bent tube back in does not take the harm out of it. */
  constructor(...a: ConstructorParameters<typeof Rig>) { super(...a); if (this.set > 1) for (const k of String(this.there['mark.bend'] ?? '').split(' ')) if (k) this.marks.add(k); }
  protected run(dt: number): void {
    const v = this.at('arm'); if (!this.on('clamp')) { this.read = this.set; this.swing = this.set; return; } if (v <= 0) return;
    const was = this.swing; this.swing = Math.min(185, this.swing + v * 14 * dt); const d = this.swing - was; this.set = Math.max(this.set, this.swing * (1 - this.give));
    const core = this.on('core'); if (!core) this.bare = true; const miss = this.at('boost') - v; this.flat = Math.min(40, this.flat + d * (core ? 0.03 + Math.max(0, v - 0.5) * 0.06 : 0.22)); this.thin = Math.min(45, this.thin + d * (0.12 * this.tight + Math.max(0, -miss) * 0.25 + (core && !this.on('oil') ? 0.12 : 0))); this.crease += d * Math.max(0, miss - 0.12) * 0.3;
    if (this.flat > 8) this.marks.add('flattened'); if (this.thin > 20) this.marks.add('thinned'); if (this.crease > 1.2) this.marks.add('wrinkled'); if (core && !this.on('oil') && this.swing > 25) this.marks.add('galled'); if (this.flat > 24) this.break('It has folded over like a drinking straw.', 'The tube was bent with nothing inside it, and kinked.');
  }
  gauges(): Gauge[] { return [{ label: 'Arm', value: this.swing, unit: '°', max: 185, digits: 1 }, { label: 'Tube, clamp off', value: this.read, unit: '°', max: 185, digits: 1 }, { label: 'Out of round', value: this.flat, unit: '%', max: 25, digits: 1 }, { label: 'Outside wall gone', value: this.thin, unit: '%', max: 40, digits: 1 }]; }
  stuck(): string | false { return this.set < 1 ? 'It is still straight.' : this.on('clamp') ? 'It is still clamped.' : this.on('core') ? 'The mandrel is still inside.' : false; }
  protected did(): Settings { if (this.set > Number(this.plan.angle ?? 90) + 1.5) this.marks.add('overbent'); return { angle: round(this.set, 1), ...('fill' in this.plan ? { fill: this.bare ? 'Nothing' : 'Mandrel' } : {}) }; }
  protected saw(): string { return `The protractor says ${this.set.toFixed(1)}°, ${this.flat.toFixed(1)} percent out of round.`; }
}

/** A flat disk pressed down over a turning form by a roller, a little at a time. */
export class Spinner extends Rig {
  readonly name = 'Dome spinner';
  readonly card = ['Spin it up, then warm the disk to between 600 and 750 °F. Cold, it tears. Over 850 °F it slumps.', 'Walk the roller out from the middle with the wheel. Push hard enough to lay the metal on the form.', 'Watch the rim. If it starts to wave, walk back a little under light push and iron it out.', 'Too much push squeezes the wall thin.', 'Torch off and let it cool below 200 °F before you touch it.'];
  readonly controls = [lever('spin', 'Spindle'), lever('torch', 'Torch'), lever('push', 'Roller push'), wheel('out', 'Roller', 0, 100, 12)];
  hot = 70; /** How much of the dome is laid down, 0 to 100. */ laid = 0; wave = 0; wall = 100; private was = 0; private pace = 0;
  get soft(): number { return clamp((this.hot - 70) / 550, 0.12, 1.15); }
  protected run(dt: number): void {
    const spin = this.at('spin'), push = this.at('push'), at = this.at('out'), v = (at - this.was) / dt; this.pace = mean(this.pace, v, dt, 0.25); this.was = at; this.hot += (this.at('torch') * 95 * (0.4 + 0.6 * spin) - (this.hot - 70) * 0.075) * dt; if (this.hot > 850) this.marks.add('slumped'); if (this.at('torch') > 0.3 && spin < 0.1) this.marks.add('slumped');
    if (push < 0.03) return; if (spin < 0.1) { if (this.pace > 0.5) this.marks.add('grooved'); return; }
    if (at > this.laid) {
      if (this.laid > 6 && /cold/.test(String(this.plan.how))) { this.break('It tore from the rim to the middle.', 'The dome split on the spinning lathe.'); return; }
      const flow = push * this.soft * spin * 9, want = this.pace; if (want > 0) { this.laid = Math.min(100, Math.max(this.laid, Math.min(at, this.laid + flow * dt))); this.wave += Math.max(0, want - 4.5 - 2 * this.soft) * (0.4 + this.laid / 80) * dt * 1.6; }
      if (this.hot < 380 && want > 1) { this.wall -= 6 * push * dt; if (push > 0.7) this.break('It has torn, right round, at the edge of the form.', 'The disk was spun cold. It had no stretch left in it.'); }
    } else this.wave = Math.max(0, this.wave - (this.pace < -0.3 && push < 0.5 ? 9 * this.soft * dt : 0));
    if (push > 0.65) this.wall -= (push - 0.65) * 7 * dt; if (this.wave > 14) this.marks.add('wavy'); if (this.wave > 40) this.break('The rim has folded into pleats.', 'The rim was left to wave until it folded.'); if (this.wall < 88) this.marks.add('squeezed');
  }
  gauges(): Gauge[] { return [{ label: 'Metal', value: this.hot, unit: '°F', max: 1000, digits: 0 }, { label: 'Laid on the form', value: this.laid, unit: '%', max: 100, digits: 0 }, { label: 'Rim wave', value: this.wave / 10, unit: 'mm', max: 4, digits: 1 }, { label: 'Thinnest wall', value: this.wall, unit: '%', max: 100, digits: 0 }]; }
  stuck(): string | false { return this.laid < 99 ? 'The rim is still standing off the form.' : this.at('spin') > 0.02 ? 'It is still turning.' : this.hot > 200 ? 'It is too hot to touch.' : false; }
  protected did(): Settings { return { wall: round(this.wall, 0) }; }
  protected saw(): string { return `A dome, ${this.wall.toFixed(0)} percent of its wall at the thinnest.`; }
}

/** Metals as the tester would find them: stiffness GPa, 0.2 percent yield, ultimate, stretch at break. 2219-T87 and 304L are close to MMPDS and mill figures. */
export const COUPON: Record<string, [e: number, yield_: number, top: number, stretch: number]> = { 'Aluminum 2219-T87': [73, 385, 470, 0.1], '304L stainless': [195, 240, 590, 0.5], 'Inconel 718': [200, 1080, 1320, 0.16], '2219-T87 aluminum': [73, 385, 470, 0.1], '7075-T6 aluminum': [72, 500, 570, 0.11], '6061-T6 aluminum': [69, 280, 315, 0.12], 'Ti-6Al-4V titanium': [114, 900, 970, 0.12], '4130 steel': [205, 460, 730, 0.2], 'Nickel on copper': [125, 250, 400, 0.12] };
/** What a sample of this plate would show, pulled properly. A plate can be weaker than its papers. */
export const WEAK = 0.84;
export const pulled = (metal: string, weak: boolean, l: Luck): [proof: number, top: number] => { const [, y, t] = COUPON[metal] ?? COUPON['Aluminum 2219-T87'], k = (1 + 0.06 * (l(984) - 0.5)) * (weak ? WEAK : 1); return [y * k, t * k]; };
export class Puller extends Rig {
  readonly name = 'Tensile tester';
  readonly card = ['Close the grips, then clip the strain gauge on the waist of the sample.', 'Pull slowly until it yields: under 1 percent a minute. A fast pull reads too strong.', 'Yield is where the line has bent 0.2 percent away from straight.', 'Once it has yielded, take the clip off. The break would wreck it.', 'Then pull it apart. The top of the curve is its strength.'];
  readonly controls = [flip('grip', 'Grips'), flip('clip', 'Strain clip'), lever('pull', 'Pull')];
  /** Stretch, as a share. */ strain = 0; stress = 0; readonly curve: [number, number][] = [[0, 0]]; broke = false; proof = 0; top = 0; private rate = 0; private lift = 0; private readonly of: readonly [number, number, number, number] = (() => { const [e, , , s] = COUPON[String(this.plan.metal)] ?? COUPON['Aluminum 2219-T87'], [y, t] = pulled(String(this.plan.metal), this.there.weak === true, this.luck); return [e, y, t, s * (0.9 + 0.2 * this.luck(985))]; })();
  /** Stress at a stretch: straight, then bending over, then up to the top and down a little as it necks. */
  private at_(x: number): number { const [e, y, top, s] = this.of, k = e * 1000, ey = y / k + 0.002; const knee = (0.8 * y) / k; if (x < knee) return k * x; if (x < ey) return y * (0.8 + 0.2 * (1 - (1 - (x - knee) / (ey - knee)) ** 2)); const u = clamp((x - ey) / (s * 0.72 - ey), 0, 1), neck = Math.max(0, (x - s * 0.72) / (s * 0.28)); return y + (top - y) * (1 - (1 - u) ** 2.2) - top * 0.16 * neck ** 2; }
  protected run(dt: number): void {
    const v = this.at('pull'); if (this.broke) return; if (!this.on('grip')) { if (v > 0) this.rate = 0; return; } const past = this.strain > this.of[1] / (this.of[0] * 1000) + 0.002; this.rate = 0.24 * v ** 2; if (v <= 0) return;
    this.strain += this.rate * dt / 6; this.lift = past ? this.lift : Math.max(this.lift, Math.max(0, this.rate - 0.012) * 0.9); this.stress = this.at_(this.strain) * (1 + (past ? 0 : Math.min(0.12, this.lift))); this.top = Math.max(this.top, this.stress);
    const last = this.curve[this.curve.length - 1]; if (this.strain - last[0] > (this.strain < 0.02 ? 0.0002 : 0.002)) this.curve.push([this.strain, this.stress]);
    if (!this.proof && past) { this.proof = this.on('clip') ? this.at_(this.of[1] / (this.of[0] * 1000) + 0.002) * (1 + Math.min(0.12, this.lift)) : -1; if (this.proof < 0) this.marks.add('unclipped'); if (this.lift > 0.012) this.marks.add('hurried'); }
    if (this.strain >= this.of[3] || this.stress >= Number(this.there.snaps ?? Infinity)) { this.broke = true; this.stress = 0; this.curve.push([this.strain, 0]); if (this.on('clip')) this.marks.add('clipbroke'); }
  }
  /** How far along the waist is to parting, from 0 to 1. */ get waist(): number { return clamp((this.strain - this.of[3] * 0.72) / (this.of[3] * 0.28), 0, 1); }
  /** Whether the numbers would let this plate into a rocket. */
  get passes(): boolean { const [, y, t] = COUPON[String(this.plan.metal)]; return this.proof > y * 0.9 && this.top > t * 0.9; }
  gauges(): Gauge[] { return [{ label: 'Stress', value: this.stress, unit: 'MPa', max: this.of[2] * 1.1, digits: 0 }, { label: 'Stretch', value: this.on('clip') || this.broke ? this.strain * 100 : 0, unit: '%', max: this.of[3] * 110, digits: 2 }, { label: 'Pulling at', value: this.broke ? 0 : this.rate * 100, unit: '% a minute', max: 25, digits: 2 }, { label: 'Yield', value: Math.max(0, this.proof), unit: 'MPa', max: this.of[2] * 1.1, digits: 0 }, { label: 'Highest', value: this.top, unit: 'MPa', max: this.of[2] * 1.1, digits: 0 }]; }
  stuck(): string | false { return !this.broke ? 'The sample is still whole.' : this.on('grip') ? 'The pieces are still in the grips.' : false; }
  protected did(): Settings { return { yields: Math.round(this.proof), breaks: Math.round(this.top) }; }
  protected saw(): string | undefined { return this.there.snaps !== undefined ? undefined : `${this.proof > 0 ? `Yield ${this.proof.toFixed(0)}` : 'No yield figure'}, strength ${this.top.toFixed(0)} MPa, stretched ${(this.strain * 100).toFixed(0)} percent.`; }
}

/** Water through one injector element, caught and weighed. Flow goes with the square root of the pressure drop. */
export class FlowBench extends Rig {
  readonly name = 'Flow bench';
  readonly card = ['Run the pump and open the bleed until there is no air in the line.', 'Set the drop on the job card: pressure before, less pressure after.', this.plan.back === undefined ? 'Keep pressure behind the hole. With too little, the water boils in the throat and the flow stops rising.' : `Keep pressure behind the hole, or the water boils in it. The plan says ${this.plan.back} psi. That is ${(Number(this.plan.back) / 14.5).toFixed(1)} bar.`, 'Turn the flow into the weighing tank for at least 20 seconds. A short catch is a guess.', 'Turn it away before you touch anything else.'];
  readonly controls = [lever('pump', 'Pump', 0, 40), wheel('back', 'Back pressure', 0, 25, 4), flip('bleed', 'Bleed'), flip('catch', 'Catch')];
  air = 1; up = 0; down = 0; caught = 0; time_ = 0; private worst = 0; private readonly hole = 0.0021 * (this.there.passes === undefined ? 1 + 0.08 * (this.luck(986) - 0.5) : Math.sqrt(Number(this.there.passes))); private span = [Infinity, 0];
  get drop(): number { return Math.max(0, this.up - this.down); }
  /** Boiling in the throat: too much of the pressure is spent in the hole. */
  get boils(): boolean { return this.up > 3 && this.drop / this.up > 0.72; }
  /** kg/s: discharge figure times area times the root of twice density times drop. */
  get flow(): number { const d = this.boils ? this.up * 0.72 : this.drop; return 0.78 * (Math.PI / 4) * this.hole ** 2 * Math.sqrt(2 * 998 * d * 1e5) * (1 - 0.25 * this.air); }
  protected run(dt: number): void {
    this.up = mean(this.up, this.at('pump'), dt, 0.6); this.down = mean(this.down, Math.min(this.at('back'), this.up * 0.98), dt, 0.6); if (this.on('bleed') && this.up > 2) this.air = Math.max(0, this.air - 0.16 * dt);
    if (!this.on('catch')) return; this.caught += this.flow * dt; this.time_ += dt; this.worst = Math.max(this.worst, this.air); this.span = [Math.min(this.span[0], this.drop), Math.max(this.span[1], this.drop)]; if (this.boils) this.marks.add('boiled'); if (this.on('bleed')) this.marks.add('leaky');
  }
  gauges(): Gauge[] { return [{ label: 'Before the hole', value: this.up, unit: 'bar', max: 40, digits: 1 }, { label: 'After the hole', value: this.down, unit: 'bar', max: 40, digits: 1 }, { label: 'Drop', value: this.drop, unit: 'bar', max: 20, digits: 2 }, { label: 'Air in the line', value: this.air * 100, unit: '%', max: 100, digits: 0 }, { label: 'Caught', value: this.caught, unit: 'kg', max: 6, digits: 3 }, { label: 'Clock', value: this.time_, unit: 's', max: 40, digits: 1 }]; }
  stuck(): string | false { return this.time_ < 1 ? 'Nothing has been caught yet.' : this.on('catch') ? 'It is still running into the tank.' : false; }
  protected did(): Settings { const want = Number(this.plan.drop ?? 8); if (this.worst > 0.03) this.marks.add('airy'); if (this.time_ < 20) this.marks.add('shortcatch'); if (this.span[0] < want * 0.95 || this.span[1] > want * 1.05) this.marks.add('offdrop'); const real = this.there.passes, q = (this.caught / this.time_) * (1 + (0.8 * (this.luck(997) - 0.5)) / this.time_);
    // A valve takes a moment to swing, so a short catch is a poor one. The rest is the square root law, turned round.
    if (real !== undefined) return { back: this.marks.has('boiled') ? 0 : Math.max(150, Math.round(this.down * 14.5)), reads: round(((0.78 * (Math.PI / 4) * this.hole ** 2 * Math.sqrt(2 * 998 * want * 1e5)) / q) ** 2, 3) };
    const cd = q / ((Math.PI / 4) * 0.0021 ** 2 * Math.sqrt(2 * 998 * want * 1e5)); return { cd: round(cd, 3) }; }
  protected saw(): string | undefined { return this.there.passes !== undefined ? undefined : `${((this.caught / this.time_) * 1000).toFixed(1)} grams a second. Against a perfect 2.1 mm hole that is a discharge figure of ${(this.did().cd as number).toFixed(2)}.`; }
}

export interface Flaw { x: number; y: number; deep: number; size: number }
/** Sound sent into a plate. The back of the plate sends it home. Anything in between sends some home early. */
export class Scanner extends Rig {
  readonly name = 'Ultrasonic scanner';
  readonly card = ['Water on. Sound does not cross air.', 'Put the probe on the test block and set the gain so its drilled hole reads 80 percent. Then take it off the block.', 'Sweep the plate back and forth. Step down no more than 8 percent a row, or a flaw can hide between two rows.', 'Not too fast: over half speed the echoes smear.', 'If an echo comes back early, stop on the strongest spot and press Mark.'];
  readonly controls = [flip('wet', 'Water'), flip('block', 'Test block', 1), wheel('gain', 'Gain', 0, 60, 8, 10), lever('sweep', 'Sweep'), wheel('row', 'Down', 0, 100, 16, 0), spring('mark', 'Mark')];
  x = 0; private way = 1; readonly flaws: Flaw[]; readonly marked: [number, number][] = []; private readonly loud: number[] = []; private ready = false; private set_ = false; readonly seen = new Uint8Array(20 * 25); private echo = 0; private depth = 0; private wall = 0;
  constructor(...a: ConstructorParameters<typeof Rig>) { super(...a); const n = 'porous' in this.there ? Number(this.there.porous === true) : Math.floor(this.luck(987) * 3); this.flaws = Array.from({ length: n }, (_, i) => ({ x: 12 + 76 * this.luck(988 + i), y: i * 45 + 8 + 34 * this.luck(990 + i), deep: 5 + 15 * this.luck(992 + i), size: 0.6 + 0.5 * this.luck(994 + i) })); }
  /** What a hole of standard size would read at this gain. */
  get scale(): number { return 80 * 10 ** ((this.at('gain') - 34 - 5 * this.luck(996)) / 20); }
  get cover(): number { let n = 0; for (const v of this.seen) n += v; return n / this.seen.length; }
  protected run(dt: number): void {
    const wet = this.on('wet'), k = wet ? this.scale : 0, v = this.at('sweep'); if (this.on('block')) { this.echo = mean(this.echo, Math.min(110, k), dt, 0.15); this.depth = 12; this.wall = wet ? 100 : 0; if (wet && Math.abs(this.echo - 80) < 8) this.set_ = true; else this.set_ = false; this.ready = this.set_; return; }
    this.x += this.way * v * 60 * dt; if (this.x > 100) { this.x = 100; this.way = -1; } if (this.x < 0) { this.x = 0; this.way = 1; } const y = this.at('row');
    let best = 0, deep = 0; for (const f of this.flaws) { const r2 = ((this.x - f.x) / 4) ** 2 + ((y - f.y) / 4.5) ** 2, e = f.size * Math.exp(-r2); if (e > best) { best = e; deep = f.deep; } } const smear = v > 0.5 ? 0.4 : 1; this.echo = mean(this.echo, Math.min(110, k * best * smear), dt, 0.06); this.depth = this.echo > 8 ? deep : 25; this.wall = wet ? 100 - best * 60 : 0;
    if (wet && v <= 0.5 && this.scale > 60) { const c = Math.min(24, Math.floor(this.x / 4)); for (let r = Math.floor((y - 4) / 5); r <= Math.floor((y + 4) / 5); r++) if (r >= 0 && r < 20) this.seen[r * 25 + c] = 1; }
    if (this.at('mark') > 0.5 && !this.marked.some(([a, b]) => Math.hypot(a - this.x, b - y) < 9)) { this.marked.push([this.x, y]); this.loud.push(this.echo); }
  }
  gauges(): Gauge[] { return [{ label: 'Early echo', value: this.echo, unit: '%', max: 110, digits: 0 }, { label: 'From this deep', value: this.depth, unit: 'mm', max: 25, digits: 1 }, { label: 'Back of the plate', value: this.wall, unit: '%', max: 100, digits: 0 }, { label: 'Across', value: this.x, unit: '%', max: 100, digits: 0 }, { label: 'Down', value: this.at('row'), unit: '%', max: 100, digits: 0 }, { label: 'Marks made', value: this.marked.length, unit: '', max: 5, digits: 0 }]; }
  stuck(): string | false { return this.on('block') ? 'The probe is still on the test block.' : false; }
  protected did(): Settings {
    if (!this.ready) this.marks.add('uncalibrated'); if (this.cover < 0.9) this.marks.add('gaps'); const near = (f: Flaw) => this.marked.some(([a, b]) => Math.hypot(a - f.x, b - f.y) < 9); if (this.flaws.some((f) => !near(f))) this.marks.add('missed'); if (this.marked.some(([a, b]) => !this.flaws.some((f) => Math.hypot(a - f.x, b - f.y) < 9))) this.marks.add('phantom');
    return { found: this.flaws.filter(near).length, ...('grid' in this.plan ? { grid: this.ready && this.flaws.every(near) && (this.flaws.length > 0 || this.cover >= 0.9) ? 0.1 : 1 } : {}) };
  }
  protected saw(): string { return `${Math.round(this.cover * 100)} percent of the plate looked at. ${this.marked.length ? `${this.marked.length} place${this.marked.length > 1 ? 's' : ''} marked. The echo there: ${this.loud.map((v) => `${v.toFixed(0)} percent`).join(', ')}.` : 'Nothing marked.'}`; }
}

/** What went wrong, for things a trainer would point at afterwards. */
export const TOLD: Record<string, [head: string, why: string]> = {
  blunted: ['The blade is finished', 'It ran too fast for the metal, or dry. The teeth lost their edge.'], skewed: ['The cut is not square', 'Too much push, or dull teeth. The blade bent and wandered.'], hardened: ['The face has gone hard', 'The push was so light that the teeth rubbed. The next tool will suffer for it.'],
  clogged: ['Garnet packed the nozzle', 'It was turned on before there was pressure to carry it.'], uncut: ['The cut does not go through', 'It moved before it had pierced, or faster than the jet could follow.'], frosted: ['The surface is frosted', 'The nozzle was over 6 mm away, so the jet spread.'], sloped: ['The edge slopes', 'More than 1 degree. Slow the travel and hold the nozzle at 3 mm.'],
  split: ['There are cracks along the bend', 'The nose was too sharp for the sheet, or the bend ran along the grain.'], overbent: ['It is bent too far', 'It cannot be opened again without cracking. Stop short and creep up.'], flattened: ['The tube is out of round', 'Over 8 percent. It needs the mandrel inside, and a slower arm.'], thinned: ['The outside wall is thin', 'Over 20 percent gone. Boost was behind the arm, or the mandrel was dry.'], wrinkled: ['There are ripples inside the bend', 'Boost was ahead of the arm and pushed in more tube than the bend could take.'], galled: ['The bore is scored', 'The mandrel was run without oil.'],
  slumped: ['The disk has slumped', 'It went over 850 °F, or the torch sat on one spot while it stood still.'], grooved: ['A groove is pressed into the disk', 'The roller was pushed while the disk was not turning.'], wavy: ['The rim is wavy', 'The roller went out faster than the metal could follow, and it was not ironed out.'], squeezed: ['The wall is too thin', 'Less than 88 percent left. Push less, or go in warmer.'],
  unclipped: ['There is no yield figure', 'The clip was not on when the metal yielded. Without it the machine cannot see so small a stretch.'], hurried: ['The yield figure reads too high', 'It was pulled faster than 1.2 percent a minute before it yielded.'], clipbroke: ['The strain clip is in pieces', 'It was still on when the sample broke.'],
  airy: ['The figure is low', 'There was still air in the line.'], shortcatch: ['The figure cannot be trusted', 'Under 20 seconds in the tank. Opening and closing the valve is too big a share of it.'], offdrop: ['It was not run at the drop on the card', 'More than 5 percent off, or it moved during the catch.'], boiled: ['The hole was boiling', 'There was too little pressure behind it. Real engines have chamber pressure there.'], leaky: ['Some water went out of the bleed', 'It was still open during the catch.'],
  uncalibrated: ['The scan means nothing', 'The gain was never set on the test block, or was moved afterwards.'], gaps: ['Part of the plate was never looked at', 'Under 90 percent covered. Smaller steps down, right to the edges.'], missed: ['There is a flaw you did not mark', 'It is shown on the plate now.'], phantom: ['You marked good metal', 'There is nothing there. Marks cost a repair, so stop on the strongest echo first.'],
};
