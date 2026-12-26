/**
 * The second row of machines: grinding, balancing, stir welding, X-ray, plating, winding, spark erosion and leak hunting.
 * Same rules as the first. Time is squeezed, and unless a line says otherwise the numbers are our estimates.
 */
import { Rig, clamp, flip, lever, spring, wheel, type Gauge } from './rig-base';
import { PLATE } from './shop/chamber';
import type { Hand, Settings } from './shop/process';

const RAD = Math.PI / 180;
const round = (v: number, digits: number) => Number(v.toFixed(digits));
/** Shortest way round from one angle to another, -180 to 180. */
export const around = (from: number, to: number): number => ((((to - from) % 360) + 540) % 360) - 180;

/** The shaft turns one way, the wheel the other. Steel bends, so the wheel goes on cutting after you stop pushing. */
export class Grinder extends Rig {
  readonly name = 'Cylindrical grinder';
  readonly card = ['Coolant on, table moving, then turn the wheel in until it sparks. The blank is half a millimeter over size.', 'The part bends away from the wheel. It is on size when the sparks have died, not when the dial says so.', 'A loaded wheel rubs and burns. Dress it with the diamond before it passes 60 percent. Back it off first: a dressed wheel is smaller.', 'Warm metal is bigger. Let it cool to 24 °C before you believe the gauge.', 'You cannot put metal back.'];
  readonly controls = [flip('coolant', 'Coolant'), lever('table', 'Table'), wheel('in', 'Wheel in', 0, 1.4, 0.1), spring('dress', 'Diamond')];
  private size = this.plans('dia') + 0.5 + 0.04 * this.luck(970); private readonly start = this.size; private load = 0.25; private worn = 0; private hot = 20; private cut = 0; private left = 0; private last = 9;
  /** What has come off the diameter so far, in millimeters. */ get gone(): number { return this.start - this.size; }
  /** How far the wheel is into the metal, on the diameter. Below zero it is clear. */
  get bite(): number { return this.size - (this.start + 0.1 - this.at('in') + this.worn); }
  protected run(dt: number): void {
    const table = this.at('table'), wet = this.on('coolant');
    if (this.at('dress') > 0.5) { if (this.bite > 0.004) this.marks.add('burnt'); this.load = Math.max(0.05, this.load - 0.5 * dt); this.worn += 0.012 * dt; }
    this.cut = this.bite > 0 ? this.bite * 0.9 * table * (1 - 0.5 * this.load) : 0; this.size -= this.cut * dt; this.load = Math.min(1, this.load + this.cut * dt * 1.5);
    this.hot += (this.cut * (wet ? 90 : 420) * (0.4 + 1.8 * this.load) - (this.hot - 20) * (wet ? 0.35 : 0.06)) * dt;
    if (this.hot > 95) this.marks.add('burnt'); if (this.bite > 0.32) this.break('A bang, and pieces of the wheel in the guard.', 'The grinding wheel was driven into the shaft and burst.');
    if (this.bite > 0 && this.cut > 0) this.last = this.bite; else if (this.bite > 0.004) this.left = 1;
  }
  gauges(): Gauge[] { return [{ label: 'Diameter', value: this.size * (1 + 13e-6 * (this.hot - 20)), unit: 'mm', max: 40, digits: 3 }, { label: 'Sparks', value: this.cut * 1000, unit: 'microns a second', max: 150, digits: 0 }, { label: 'Metal', value: this.hot, unit: '°C', max: 120, digits: 0 }, { label: 'Wheel loaded', value: this.load * 100, unit: '%', max: 100, digits: 0 }, { label: 'Wheel in', value: this.at('in'), unit: 'mm', max: 1.4, digits: 3 }]; }
  stuck(): string | false { return this.size > this.start - 0.05 ? 'It is still the rough blank.' : this.bite > 0.06 ? 'The wheel is still cutting.' : false; }
  protected did(): Settings { void this.left; if (this.last > 0.012) this.marks.add('lobed'); if (this.size < this.plans('dia') - 0.02) this.marks.add('undersize'); return { dia: round(this.size, 2) }; }
  protected saw(): string { return `Ground to ${this.size.toFixed(3)} mm, cold. ${this.marks.has('burnt') ? 'There is a faint straw color along it.' : 'It looks like glass.'}`; }
}

/** Two planes, because a rotor can be balanced standing still and still wobble like a thrown plate. */
export class Balancer extends Rig {
  readonly name = 'Balancing machine';
  readonly card = ['Run it up past 800 rpm and let the needles settle. They keep their last reading when you stop.', 'Each end shows how much is too heavy, and at what angle. The stone works on the end the switch picks.', 'Stop it. Turn the rotor until that angle is under the stone. Set how much to take off, then grind.', 'Each end disturbs the other a little. Run it again, and again, until both are down.', 'Take a bit less than it asks for. You cannot put it back.'];
  readonly controls = [lever('drive', 'Drive'), wheel('turn', 'Rotor', -3600, 3600, 90, 0), flip('far', 'Turbine end'), wheel('cut', 'Take off', 0, 80, 10, Math.min(80, this.plans('mg'))), flip('grind', 'Grind')];
  rpm = 0; private readonly ends = [this.first(0), this.first(1)]; private shown = [[0, 0], [0, 0]]; private read = 0; private going = 0; private took = 0; private runs = 0;
  /** The first end is the one the job sheet talks about. If it has been balanced before, that is what is left. */
  private first(end: number): { x: number; y: number } {
    const n = this.there, had = typeof n.ux === 'number' ? Math.hypot(n.ux, Number(n.uy)) : -1, much = had >= 0 ? (end ? had * 0.6 : had) : (end ? 25 + 35 * this.luck(33) : 50 + 70 * this.luck(31)), a = !end && had >= 0 ? Math.atan2(Number(n.uy), Number(n.ux)) : this.luck(end ? 34 : 32) * 6.283;
    return { x: much * Math.cos(a), y: much * Math.sin(a) };
  }
  get stone(): number { return (((this.at('turn') % 360) + 360) % 360); }
  protected run(dt: number): void {
    this.rpm += (this.at('drive') * 2400 - this.rpm) * Math.min(1, dt * 0.9); if (this.rpm < 4 && !this.at('drive')) this.rpm = 0;
    if (this.rpm > 800) { this.read = Math.min(1, this.read + dt * 0.5); if (this.read >= 1) { const seen = [0, 1].map((e) => { const a = this.ends[e], b = this.ends[1 - e]; return { x: a.x + 0.16 * b.x, y: a.y + 0.16 * b.y }; }); this.shown = seen.map((u) => [Math.hypot(u.x, u.y), ((Math.atan2(u.y, u.x) / RAD) + 360) % 360]); this.runs++; } } else this.read = 0;
    if (!this.on('grind')) { this.going = 0; return; }
    if (this.rpm > 60) { this.marks.add('gouged'); this.put('grind', 0); return; }
    const u = this.ends[this.on('far') ? 1 : 0], step = Math.min(22 * dt, this.at('cut') - this.going); this.going += step; this.took += step; u.x -= step * Math.cos(this.stone * RAD); u.y -= step * Math.sin(this.stone * RAD);
    if (this.going >= this.at('cut') - 1e-6) this.put('grind', 0); if (this.took > 420) this.marks.add('gouged');
  }
  gauges(): Gauge[] { const [a, b] = this.shown; return [{ label: 'Speed', value: this.rpm, unit: 'rpm', max: 2500, digits: 0 }, { label: 'Pump end, too heavy by', value: a[0], unit: 'mg·in', max: 130, digits: 1 }, { label: 'Pump end, heavy at', value: a[1], unit: '°', max: 360, digits: 0 }, { label: 'Turbine end, too heavy by', value: b[0], unit: 'mg·in', max: 130, digits: 1 }, { label: 'Turbine end, heavy at', value: b[1], unit: '°', max: 360, digits: 0 }, { label: 'Under the stone', value: this.stone, unit: '°', max: 360, digits: 0 }]; }
  stuck(): string | false { return this.rpm > 60 ? 'It is still turning.' : !this.runs ? 'It has not been measured.' : false; }
  protected did(): Settings { const u = [...this.ends].sort((a, b) => Math.hypot(b.x, b.y) - Math.hypot(a.x, a.y))[0]; return { ux: round(u.x, 2), uy: round(u.y, 2) }; }
  protected saw(): string { const [a, b] = this.shown; return `The last run showed ${a[0].toFixed(1)} mg·in at the pump end and ${b[0].toFixed(1)} at the turbine end.`; }
}

/** The big one. A steel pin stirs two plates into one without melting them. */
export class Stirrer extends Rig {
  readonly name = 'Friction stir welder';
  readonly card = ['Spindle up to the planned speed, then lower the pin to the planned height.', 'Wait. The metal has to reach 750 °F before the pin can travel, or the pin snaps.', 'Keep the pin on the seam. The rings were rolled by people, so the seam wanders.', 'The head grows as it warms and pushes the pin deeper. If the force climbs, raise the pin until it is back where it was.', 'Steady travel. At the far end, stop, then lift the pin out.'];
  readonly controls = [wheel('rpm', 'Spindle', 0, 800, 200), wheel('pin', 'Pin height', -0.02, 0.3, 0.02, 0.3), lever('travel', 'Travel'), wheel('side', 'Side to side', -0.4, 0.4, 0.1, 0)];
  along = 0; temp = 75; private grew = 0; private low = 0; private high = 0; private off = 0; private lost = 0; private sum = 0; private sum2 = 0; private n = 0; private moved = false; private holeAt: number | null = null; private chill = 0;
  /** True height above the anvil, in the dial's own terms. */
  private get tip(): number { return this.at('pin') - this.grew; }
  get wander(): number { const t = this.along * 6.283; return 0.11 * Math.sin(t * 1.1 + 6 * this.luck(980)) - 0.11 * Math.sin(6 * this.luck(980)) + 0.05 * Math.sin(t * 2.7 + 6 * this.luck(981)) - 0.05 * Math.sin(6 * this.luck(981)); }
  get force(): number { return this.tip > 0.2 ? 0 : Math.max(0, 9.5 - (this.tip - this.plans('gap')) * (this.tip > 0.05 ? 50 : 130)); }
  protected run(dt: number): void {
    const rpm = this.at('rpm'), ipm = this.at('travel') * 12, inside = this.tip < 0.2, deep = this.tip < 0.05;
    this.temp += ((inside && rpm > 40 ? 75 + 830 * (rpm / 300) ** 0.35 * (deep ? 1 : 0.6) * (1 - 0.012 * ipm) : 75) - this.temp) * dt * 0.28; if (this.temp > 500) this.grew = Math.min(0.012, this.grew + 0.00022 * dt);
    if (inside && rpm < 40 && this.force > 2) { this.break('A crack like a rifle. The pin is still in the plate.', 'The pin was pushed into cold metal without turning.'); return; }
    if (this.along >= 1 && !inside) { this.holeAt ??= 1; return; } if (!inside || ipm < 0.2) return;
    if (this.temp < 620) { this.break('The pin snapped off in the joint.', 'The stir welder was sent off before the metal was hot.'); return; } if (this.temp < 750) { this.chill += dt; if (this.chill > 0.6) this.marks.add('cold'); }
    if (!this.moved) { this.moved = true; this.low = this.high = this.tip; } if (this.along >= 1) return;
    this.along = Math.min(1, this.along + (ipm / 200) * dt); if (this.along > 0.02) { this.low = Math.min(this.low, this.tip); this.high = Math.max(this.high, this.tip); this.sum += ipm * dt; this.sum2 += ipm * ipm * dt; this.n += dt; }
    this.off = this.at('side') - this.wander; if (Math.abs(this.off) > 0.06) { this.lost += dt; if (this.lost > 0.5) this.marks.add('offseam'); }
  }
  gauges(): Gauge[] { return [{ label: 'Push on the pin', value: this.force, unit: 'thousand lbf', max: 20, digits: 1 }, { label: 'Metal', value: this.temp, unit: '°F', max: 1100, digits: 0 }, { label: 'Pin off the seam', value: this.at('side') - this.wander, unit: 'in', min: -0.3, max: 0.3, digits: 3 }, { label: 'Pin height, on the dial', value: this.at('pin'), unit: 'in', min: -0.02, max: 0.3, digits: 3 }, { label: 'Travel', value: this.at('travel') * 12, unit: 'in a minute', max: 12, digits: 1 }, { label: 'Along the seam', value: this.along * 100, unit: '%', max: 100, digits: 0 }]; }
  stuck(): string | false { return this.tip < 0.2 ? 'The pin is still in the metal.' : !this.moved ? 'Nothing has been welded.' : false; }
  protected did(): Settings { const goal = this.plans('gap'), worst = Math.abs(this.low - goal) * 1.4 > Math.abs(this.high - goal) ? this.low : this.high; return { rpm: Math.round(this.at('rpm') || this.plans('rpm')), gap: round(worst, 4) }; }
  protected ran(): Partial<Hand> { const mean = this.n ? this.sum / this.n : 0, spread = Math.sqrt(Math.max(0, this.n ? this.sum2 / this.n - mean * mean : 0)); return { cover: this.along >= 0.995 ? 1 : this.along, pace: mean, steady: mean ? Math.max(0, 1 - spread / mean) : 0 }; }
}

/** What a film can show depends on the voltage, the time and which way you look. */
export interface Film { angle: number; dark: number; /** The thinnest thing it could show, as a share of the wall. */ fine: number; good: boolean; seen: boolean }
export class Xray extends Rig {
  readonly name = 'X-ray cell';
  readonly card = ['Shut the lead door. The tube will not fire with it open.', 'High voltage goes through more metal but grays everything out. Use as little as gives a dark enough film.', 'A film is good between 2.0 and 3.5 dark, with a fineness of 2 percent or better.', 'Turn the part between shots. A flat flaw only shows when you look along it. Four views is the least for a weld.', 'Shots closer than 20 degrees apart count as one.'];
  readonly controls = [flip('door', 'Lead door'), wheel('kv', 'Voltage', 40, 225, 40), wheel('secs', 'Exposure', 1, 60, 10), wheel('angle', 'Turn the part', 0, 360, 60), flip('fire', 'Fire')];
  readonly films: Film[] = []; private left = 0; private dose = 0; private readonly thick = 0.9 + 0.2 * this.luck(990); private readonly flaw = 180 * this.luck(991);
  get firing(): boolean { return this.left > 0; }
  /** Voltage sets contrast. Voltage and time together set how dark it comes out. */
  get dark(): number { return clamp(((this.at('kv') / 100) ** 3.2 * this.at('secs') * 0.14) / this.thick, 0, 4); }
  protected run(dt: number): void {
    if (this.on('fire') && !this.left) { if (!this.on('door') || this.films.length >= 24) { this.put('fire', 0); return; } this.left = 1.2; }
    if (!this.left) return; if (!this.on('door')) { this.left = 0; this.put('fire', 0); return; }
    this.left -= dt; this.dose += dt; if (this.left > 0) return; this.left = 0; this.put('fire', 0); const dark = this.dark, fine = 1.1 * (this.at('kv') / 110) ** 1.6 * (1 + 0.5 * Math.max(0, 2 - dark) ** 2 + Math.max(0, dark - 3.5) * 3), good = dark >= 2 && dark <= 3.5 && fine <= 2, angle = this.at('angle') % 360, near = Math.abs(around(this.flaw * 2, angle * 2)) / 2;
    this.films.push({ angle, dark, fine, good, seen: good && near < 32 });
  }
  /** Good films that look from different sides. */
  get views(): number { const kept: number[] = []; for (const f of this.films) if (f.good && kept.every((a) => Math.abs(around(a, f.angle)) >= 20)) kept.push(f.angle); return kept.length; }
  gauges(): Gauge[] { const f = this.films.at(-1); return [{ label: 'Tube', value: this.at('kv'), unit: 'kV', max: 220, digits: 0 }, { label: 'Exposure', value: this.at('secs'), unit: 's', max: 60, digits: 0 }, { label: 'Part turned', value: this.at('angle'), unit: '°', max: 360, digits: 0 }, { label: 'Last film, how dark', value: f?.dark ?? 0, unit: '', max: 4, digits: 2 }, { label: 'Last film, finest it shows', value: Math.min(9.9, f?.fine ?? 0), unit: '% of the wall', max: 10, digits: 1 }, { label: 'Good views', value: this.views, unit: `of ${this.films.length} films`, max: 12, digits: 0 }]; }
  stuck(): string | false { return this.firing ? 'The tube is on.' : this.on('door') ? 'The lead door is shut.' : !this.films.length ? 'There is no film yet.' : false; }
  protected did(): Settings { return { views: this.views }; }
}

/** One second is three hours. */
export class Plater extends Rig {
  readonly name = 'Nickel bath';
  readonly card = ['Warm the bath to 120 °F and start the stirrer and the filter before you turn on the current.', 'Amps times hours is thickness. The gauge is what a weighed sample says.', 'The acid is used up as it plates. Add a little when the pH passes 4.2. Under 3.4 the current makes bubbles instead of nickel.', 'Never let the current drop out. Nickel does not stick to nickel that has stood in air.', 'Slow is ductile. Fast is brittle.'];
  readonly controls = [wheel('heat', 'Bath heat', 70, 180, 20), lever('stir', 'Stirrer'), flip('filter', 'Filter pump'), wheel('amps', 'Current', 0, 100, 20), spring('acid', 'Acid')];
  hours = 0; private warm = 72; ph = 3.9; mils = 0; private charge = 0; private heavy = 0; private bad = 0; private poor = 0; private gone = 0; private top = 0;
  protected run(dt: number): void {
    const h = 3 * dt, a = this.at('amps'); this.warm += (this.at('heat') - this.warm) * dt * 0.22; this.ph = clamp(this.ph - this.at('acid') * 0.35 * dt + a * 0.0009 * dt, 2.8, 5.6);
    if (a < 1) { if (this.charge > 60) { this.gone += h; if (this.gone > 1.5) this.cut = true; } return; } this.gone = 0; const eff = this.ph < 3.4 ? 0.8 : 1; this.hours += h; this.charge += a * h; this.heavy += a * a * h * eff; this.mils += (a * h * eff) / PLATE; if (h > 0) this.top = Math.max(this.top, a);
    if (this.at('stir') < 0.35 || !this.on('filter') || this.ph < 3.4) { this.bad += h; if (this.bad > 6) this.marks.add('pitted'); } if (this.warm < 105 || this.warm > 145 || this.ph > 4.6) { this.poor += h; if (this.poor > 9) this.marks.add('stressed'); }
  }
  private cut = false;
  gauges(): Gauge[] { return [{ label: 'Bath', value: this.warm, unit: '°F', max: 180, digits: 0 }, { label: 'pH', value: this.ph, unit: '', max: 6, digits: 2 }, { label: 'Current', value: this.at('amps'), unit: 'A per ft²', max: 100, digits: 0 }, { label: 'Hours with current', value: this.hours, unit: 'h', max: 200, digits: 0 }, { label: 'Nickel', value: this.mils, unit: 'thousandths', max: 250, digits: 0 }]; }
  stuck(): string | false { return this.at('amps') >= 1 ? 'The current is still on.' : !this.charge ? 'Nothing has been plated.' : false; }
  protected did(): Settings { /* What the nickel saw, so that easing the current on and off counts for little. */ const a = this.top > 50 ? this.top : this.heavy / Math.max(1, this.charge); return { density: round(a, 2), hours: round((this.mils * PLATE) / Math.max(1, a), 1), ...(this.cut ? { nights: 'Switch off and go home' } : {}) }; }
}

/** The bottle turns, the carriage rides along it, and the thread goes on wherever the two of them say. */
export class Winder extends Rig {
  readonly name = 'Filament winder';
  readonly card = ['Set the brake for the tension you planned. As the spool empties the pull rises, so ease the brake as you go.', 'Carriage speed against spindle speed sets how the bands lie. Zero on the lay gauge is edge to edge. Plus is a gap, minus is a lump.', 'The blade sets how much resin stays on the thread. 30 to 38 percent.', 'Ease the spindle up and down. A jerk snaps the thread.', 'Stop on a whole layer.'];
  readonly controls = [lever('spin', 'Spindle'), wheel('ride', 'Carriage', 0, 2, 0.25), wheel('brake', 'Spool brake', 0, 20, 4), wheel('blade', 'Resin blade', 0, 1, 0.2)];
  layers = 0; angle = 0; private speed = 0; private sum = 0; private n = 0; private peak = 0; private low = 99; private badLay = 0; private resin = 0; private dry = 0; private wet = 0; private readonly match = 0.85 + 0.3 * this.luck(1000); private lay = 0;
  get pull(): number { return this.at('brake') * (0.8 + 0.035 * this.layers) * (this.speed > 0.02 ? 1 : 0); }
  protected run(dt: number): void {
    const want = this.at('spin'); if (want - this.speed > 0.6 && this.at('brake') > 6) { this.snap += dt; if (this.snap > 0.1) { this.broke++; this.put('spin', 0); this.snap = 0; } } else this.snap = 0;
    this.speed += (want - this.speed) * Math.min(1, dt * 1.2); this.lay = this.speed > 0.02 ? (this.at('ride') / this.match - 1) * 100 : 0; this.resin = 18 + 34 * this.at('blade'); this.angle += this.speed * dt * 14; if (this.speed < 0.05) return;
    const d = this.speed * 0.3 * dt; this.layers += d; this.sum += this.pull * d; this.n += d; this.peak = Math.max(this.peak, this.pull); if (this.layers > 0.1) this.low = Math.min(this.low, this.pull); if (Math.abs(this.lay) > 12) this.badLay += d; if (this.resin < 30) this.dry += d; if (this.resin > 38) this.wet += d;
    if (this.dry > 0.5) this.marks.add('dryfiber'); if (this.wet > 0.5) this.marks.add('flooded');
  }
  private snap = 0; broke = 0;
  gauges(): Gauge[] { return [{ label: 'Pull on the thread', value: this.pull, unit: 'lbf', max: 25, digits: 1 }, { label: 'Lay', value: this.lay, unit: '%', min: -60, max: 60, digits: 0 }, { label: 'Resin', value: this.resin, unit: '%', max: 60, digits: 0 }, { label: 'Layers', value: this.layers, unit: '', max: 20, digits: 1 }, { label: 'Times the thread broke', value: this.broke, unit: '', max: 5, digits: 0 }]; }
  stuck(): string | false { return this.speed > 0.05 ? 'It is still turning.' : this.layers < 0.9 ? 'There is hardly any thread on it.' : false; }
  protected did(): Settings { const mean = this.n ? this.sum / this.n : 0; return { tension: round(this.peak > 12.5 ? this.peak : mean, 1), layers: Math.floor(this.layers + 0.15) }; }
  protected ran(): Partial<Hand> { return { cover: 1, pace: this.badLay > 0.6 ? (this.lay > 0 ? 11 : 3) : 6, steady: this.broke > 1 ? 0.3 : 0.9 }; }
}

/** A brass tube, a spark, and oil. Nothing touches anything. */
export class Eroder extends Rig {
  readonly name = 'Spark drill';
  readonly card = ['Flush first. The sparks need clean oil between the rod and the metal.', 'Feed no faster than the sparks can eat. If the gap voltage falls under 20 it is about to touch.', 'More current is faster, but over 6 amps it leaves a hard, cracked skin in the hole.', 'The rod is eaten too. Fit a new one before it is under 15 mm.', 'It moves to the next hole by itself.'];
  readonly controls = [lever('flush', 'Oil flush'), wheel('amps', 'Current', 0, 12, 3), lever('feed', 'Feed'), flip('rod', 'New rod')];
  done = 0; rod = 60; volts = 80; private hot = 0; private touch = 0; rods = 1;
  protected run(dt: number): void {
    if (this.on('rod')) { this.put('rod', 0); if (!this.at('feed')) { this.rod = 60; this.rods++; } }
    const amps = this.at('amps'), feed = this.at('feed') * 2.4, clean = 0.25 + 0.75 * Math.min(1, this.at('flush') / 0.6), eats = amps * 0.24 * clean, idle = !feed || this.done >= 37 || !this.rod;
    this.volts += ((idle ? 80 : clamp(78 - 60 * (feed / Math.max(0.02, eats)), 0, 80)) - this.volts) * Math.min(1, dt * 4); if (idle) return;
    if (this.volts < 8) { this.touch += dt; if (this.touch > 0.8) this.marks.add('arced'); if (this.touch > 6) this.break('It welded itself into the plate.', 'The spark drill was driven in until the rod stuck.'); return; }
    const go = Math.min(feed, eats) * dt; this.done = Math.min(37, this.done + go); this.rod = Math.max(0, this.rod - go * (2.6 + amps * 0.12)); if (amps > 6) { this.hot += go; if (this.hot > 1.5) this.marks.add('recast'); } if (this.rod < 12) this.marks.add('tapered');
  }
  gauges(): Gauge[] { return [{ label: 'Gap voltage', value: this.volts, unit: 'V', max: 80, digits: 0 }, { label: 'Current', value: this.at('amps'), unit: 'A', max: 12, digits: 1 }, { label: 'Rod left', value: this.rod, unit: 'mm', max: 60, digits: 0 }, { label: 'Holes through', value: Math.floor(this.done + 1e-6), unit: 'of 37', max: 37, digits: 0 }]; }
  stuck(): string | false { return this.done < 37 ? 'There are holes left to burn.' : this.at('feed') ? 'The rod is still down.' : false; }
  protected did(): Settings { return {}; }
}

/** Helium outside or in, and a machine that can count single atoms on the other side. One second is about ten. */
export class Sniffer extends Rig {
  readonly name = 'Helium leak detector';
  readonly card = ['Pump the detector down until its background is under 2.', 'Open the known leak. The needle has to jump, or a silent needle means nothing. Close it again.', 'Pressurize to the plan. Then move the wand along every joint, slowly.', 'Helium takes a moment to reach the detector. Fast hands miss leaks.', 'If it jumps, go back over that spot. Sweep the whole length before you believe a zero.'];
  readonly controls = [flip('pump', 'Vacuum pump'), flip('known', 'Known leak'), lever('press', 'Helium in'), wheel('wand', 'Wand', 0, 100, 20)];
  private log = 3; psi = 0; private needle = 0; private proven = false; private was = 0; private pace = 0; private held = 0; private readonly spot = 8 + 84 * this.luck(1010); private readonly swept = new Set<number>(); private heard = 0;
  get cover(): number { return this.swept.size / 50; }
  protected run(dt: number): void {
    this.log += ((this.on('pump') ? -0.6 : 3) - this.log) * dt * 0.35; const back = 10 ** this.log, goal = this.plans('psi'); this.psi += (this.at('press') * goal * 1.03 - this.psi) * Math.min(1, dt * 0.7); if (this.psi >= goal * 0.98) this.held += dt / 6;
    const at = this.at('wand'); this.pace += (Math.abs(at - this.was) / dt - this.pace) * Math.min(1, dt * 6); const from = this.was, slow = this.pace < 14 && this.pace > 0.05; this.was = at; const hole = this.there.hole === true && this.psi > goal * 0.5 ? 60 * (this.psi / goal) * Math.exp(-(((at - this.spot) / 3.5) ** 2)) : 0;
    this.needle += (hole + (this.on('known') ? 25 : 0) - this.needle) * Math.min(1, dt * 1.6); if (this.on('known') && back < 2 && this.needle > 20) this.proven = true;
    if (back < 2 && this.psi > goal * 0.95 && slow) for (let i = Math.floor(Math.min(from, at) / 2); i <= Math.floor(Math.max(from, at) / 2); i++) this.swept.add(clamp(i, 0, 49)); if (hole > 20 && back < 2 && !this.on('known')) this.heard = Math.max(this.heard, this.needle);
  }
  gauges(): Gauge[] { return [{ label: 'Leak needle', value: Math.min(100, this.needle + 10 ** this.log), unit: '', max: 100, digits: 1 }, { label: 'Background', value: Math.min(1000, 10 ** this.log), unit: '', max: 1000, digits: this.log < 1 ? 1 : 0 }, { label: 'Helium', value: this.psi, unit: 'psi', max: Math.max(10, this.plans('psi') * 1.2), digits: 0 }, { label: 'At pressure', value: this.held, unit: 'min', max: 10, digits: 1 }, { label: 'Wand', value: this.at('wand'), unit: '% along', max: 100, digits: 0 }, { label: 'Joints gone over', value: this.cover * 100, unit: '%', max: 100, digits: 0 }]; }
  stuck(): string | false { return this.psi > Math.max(2, this.plans('psi') * 0.05) ? 'It is still full of helium.' : !this.held && !this.swept.size ? 'Nothing has been tested yet.' : false; }
  protected did(): Settings { return { psi: this.held ? this.plans('psi') : 0, min: Math.floor(this.held + 0.2), known: this.proven ? 'yes' : 'no', heard: this.heard > 12 ? 'yes' : 'no' }; }
}
