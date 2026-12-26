/**
 * Machines you run yourself. The settings on the job card are only the plan: what the machine really did is what the
 * part gets. A machine never says you ran it wrong. It shows its gauges, and the part remembers.
 * Time is squeezed: most of these jobs take hours in life. Unless a line says otherwise the numbers are our estimates.
 */
import { RECIPES } from './shop';
import { Rig, clamp, flip, lever, spring, wheel, type Gauge, type Luck } from './rig-base';
import { Balancer, Eroder, Grinder, Plater, Sniffer, Stirrer, Winder, Xray } from './rigs-more';
import { Bender, Brake, FlowBench, Jet, Puller, Saw, Scanner, Spinner } from './rigs-shop';
import { Bridge, Gauger, Pocket, Tapper } from './rigs-wall';
import { luck as roll, type Fault, type Notes, type RecipeId, type Settings } from './shop/process';
import { note } from './shop/gnc';

export { Rig, type Control, type Gauge } from './rig-base';
export type RigKind = 'press' | 'furnace' | 'autoclave' | 'hydro' | 'pit' | 'roll' | 'printer' | 'slots' | 'booth' | 'crimper' | 'shaker' | 'grinder' | 'balancer' | 'stirrer' | 'xray' | 'plater' | 'winder' | 'eroder' | 'sniffer' | Extra | Wall;
/** Along the back wall of the machine shop. */
export type Wall = 'pocket' | 'tapper' | 'bridge' | 'gauger';
/** The machines that feed the others and check them. */
export type Extra = 'saw' | 'jet' | 'brake' | 'bender' | 'spinner' | 'puller' | 'flow' | 'scanner';
/** A hot impeller goes onto a cold shaft before it cools. One second is one second. */
class Press extends Rig {
  readonly name = 'Oven and bearing press';
  readonly card = ['Level the ram first: turn the tilt wheel until the dial reads zero. Moving the part knocks it a little.', 'Set the oven. The part needs time to soak through.', 'Flip the switch to carry the part to the press. It cools from that moment.', 'Push the ram down. Hold about a ton on it until the part is below 200 °F, or it creeps back off its shoulder.', 'Stay under 4 tons.'];
  readonly controls = [wheel('oven', 'Oven', 70, 650, 60), flip('carry', 'To the press'), wheel('tilt', 'Ram tilt', -1, 1, 0.2, 0), lever('ram', 'Ram')];
  private hot = 70; private peak = 70; private lean = 1.2 * this.luck(900) - 0.6; private moved = false; depth = 0; private load = 0; private creep = 0;
  private get off(): number { return this.lean + this.at('tilt'); }
  protected run(dt: number): void {
    const carry = this.on('carry'); if (carry && !this.moved) { this.moved = true; this.lean += 0.16 * (this.luck(901) - 0.5); }
    this.hot += (carry ? (70 - this.hot) / 45 : (this.at('oven') - this.hot) / 4) * dt; this.peak = Math.max(this.peak, this.hot);
    if (!carry) { this.load = 0; return; }
    const ram = this.at('ram'), was = this.depth, fit = this.plans('fit'), opens = 1.02 * 13e-6 * (this.hot - 70);
    if (this.depth < 1) {
      this.depth = Math.min(1, this.depth + ram * 0.55 * dt); this.load = ram * (0.2 + Math.abs(this.off));
      if (this.depth > 0.05 && Math.abs(this.off) > 0.1) this.marks.add('crooked');
      if (this.depth > 0.05 && this.depth < 1 && opens < fit) this.break('It went partway on, grabbed the cold shaft and stopped for good.', 'The impeller seized halfway onto the shaft.');
    } else { this.load += (ram * 6 - this.load) * dt * 2; if (this.load > 4) this.marks.add('bruised'); if (this.hot > 200 && this.load < 0.5) this.creep += dt; }
    if (was < 1 && this.depth >= 1) this.creep = 0;
    if (this.creep > 4) this.marks.add('crept');
  }
  gauges(): Gauge[] { return [{ label: 'Part', value: this.hot, unit: '°F', max: 700, digits: 0 }, { label: 'Ram tilt', value: this.off, unit: '°', min: -1, max: 1, digits: 2 }, { label: 'Travel', value: this.depth * 1.5, unit: 'in', max: 1.5, digits: 2 }, { label: 'Force', value: this.load, unit: 'tons', max: 8, digits: 1 }]; }
  stuck(): string | false { return !this.on('carry') ? 'It is still in the oven.' : this.depth < 1 ? 'It is not down on its shoulder.' : this.hot > 200 && this.creep < 4 ? 'It is too hot to pick up.' : false; }
  protected did(): Settings { return { heat: Math.round(this.peak) }; }
}

/** Vacuum furnace. One second is one minute. */
class Furnace extends Rig {
  readonly name = 'Vacuum furnace';
  readonly card = ['Shut the door. Pump down until the gauge is under 0.001 torr. Only then let the gas in.', 'Raise the power slowly. The work lags behind the wall. More than 500 °F between them bends it.', 'Minutes only count while the work is within 25 °F of the plan.', 'Power off to cool. The argon fan starts the quench.', 'Open below 300 °F.'];
  readonly controls = [flip('door', 'Door'), flip('pump', 'Vacuum pump'), lever('gas', 'Gas valve'), wheel('power', 'Power', 0, 100, 25), flip('fan', 'Argon fan')];
  private wall = 70; private work = 70; private log = 2.88; private low = false; private peak = 70; private kept = 0; private swapped = 0; gassed = false;
  protected run(dt: number): void {
    const shut = this.on('door'), fan = this.on('fan'), goal = 70 + 2500 * (this.at('power') / 100) * (shut ? 1 : 0.3);
    this.wall += ((goal - this.wall) / 9) * dt * (fan ? 1.8 : 1); this.work += ((this.wall - this.work) / 3.5) * dt; this.peak = Math.max(this.peak, this.work);
    const end = !shut ? 2.88 : this.on('pump') && !this.at('gas') ? -4.4 : this.log; this.log += ((end - this.log) / 7) * dt;
    if (this.log < -3) this.low = true; if (!shut) this.low = false;
    if (this.at('gas') > 0.05 && shut && !this.gassed) { this.gassed = true; if (!this.low && String(this.plan.air) === 'Hydrogen') { if (this.wall > 500) { this.break('The door went across the shop. The windows went with it.', 'Hydrogen was let into a hot furnace that still had air in it.'); return; } this.marks.add('air'); } }
    if (this.gassed && this.at('gas') > 0.05) this.log = Math.min(2.88, this.log + 3 * dt);
    if (this.work > 500 && !this.low && String(this.plan.air) !== 'Air') this.marks.add('air');
    if (this.work > 300 && !shut && this.peak > 500) this.marks.add('scale');
    if (this.wall - this.work > 500) this.marks.add('warped');
    if (Math.abs(this.work - this.plans('temp')) <= 25) this.kept += dt;
    if (fan && !this.swapped) this.swapped = Math.max(200, Math.min(1500, this.work));
  }
  gauges(): Gauge[] { return [{ label: 'Wall', value: this.wall, unit: '°F', max: 2600, digits: 0 }, { label: 'Work', value: this.work, unit: '°F', max: 2600, digits: 0 }, { label: 'Pressure', value: 10 ** this.log, unit: 'torr', max: 760, digits: this.log < 0 ? 4 : 0 }, { label: 'At temperature', value: this.kept, unit: 'min', max: 60, digits: 0 }]; }
  stuck(): string | false { return this.peak < 400 ? 'It has not been hot yet.' : this.on('door') ? 'The door is shut.' : this.work > 900 ? 'It is glowing.' : false; }
  protected did(): Settings { return { temp: Math.round(this.peak), hold: Math.round(this.kept), swap: Math.round(this.swapped || 200) }; }
}

/** Heat and pressure together. One second is four minutes. */
class Autoclave extends Rig {
  readonly name = 'Autoclave';
  readonly card = ['Vacuum on the bag first. Bring the pressure up before the resin goes thin, near 180 °F.', 'Once the vessel is over 20 psi, vent the bag. Do not let it reach 40 with the bag still on the pump.', 'The rate gauge is the panel, not the air. Heat has to soak in.', 'Resin sets above 240 °F. Give it 80 minutes.', 'Cool under pressure. Vent below 150 °F.'];
  readonly controls = [flip('vac', 'Bag vacuum'), wheel('heat', 'Heat', 0, 100, 20), lever('press', 'Nitrogen in'), lever('vent', 'Vent')];
  private air = 70; private work = 70; private psi = 0; private rate = 0; private fast = 0; private peak = 70; private top = 0; private gel: number | null = null; set = 0;
  protected run(dt: number): void {
    this.air += ((70 + 430 * (this.at('heat') / 100) - this.air) / 9) * dt; const up = (this.air - this.work) / 4; this.work += up * dt; this.rate += (up / 4 - this.rate) * dt; this.peak = Math.max(this.peak, this.work);
    this.psi = clamp(this.psi + (this.at('press') * 8 - this.at('vent') * (4 + this.psi * 0.25)) * dt, 0, 150); this.top = Math.max(this.top, this.psi);
    if (this.set < 80) this.fast = Math.max(this.fast, this.rate);
    if (this.work > 185 && this.gel === null) { this.gel = this.psi; if (!this.on('vac') && this.psi < 20) this.marks.add('dry'); }
    if (this.on('vac') && this.psi > 40) this.marks.add('dry');
    if (this.work > 240) this.set += 4 * dt;
    if (this.peak > 185 && this.work > 180 && this.psi < 15) this.marks.add('blister');
  }
  gauges(): Gauge[] { return [{ label: 'Air', value: this.air, unit: '°F', max: 500, digits: 0 }, { label: 'Panel', value: this.work, unit: '°F', max: 500, digits: 0 }, { label: 'Panel rate', value: this.rate, unit: '°F/min', min: -20, max: 20, digits: 1 }, { label: 'Vessel', value: this.psi, unit: 'psi', max: 150, digits: 0 }, { label: 'Above 240', value: this.set, unit: 'min', max: 160, digits: 0 }]; }
  stuck(): string | false { return this.peak < 100 ? 'It has not been heated.' : this.psi > 1 ? 'The door will not open against pressure.' : this.work > 200 ? 'It is too hot to touch.' : false; }
  // A panel that was hot too short a time is as soft as one that never got hot.
  protected did(): Settings { return { temp: this.set >= 80 || this.peak > 400 ? Math.round(this.peak) : Math.min(230, Math.round(this.peak)), psi: Math.round(this.top > 60 ? this.top : this.gel ?? 0), ramp: Math.max(1, Math.round(this.fast)) }; }
}

/** Fill, bleed, pump, hold, let down, drain. One second is one minute. */
class Hydro extends Rig {
  readonly name = 'Proof stand';
  readonly card = ['Open the high vent, then fill. Air comes out of the vent before water does.', 'Shut the vent and the fill, then pump. Trapped air makes the needle creep up late and sag.', 'Minutes count while the needle is within 3 percent of the plan. For more cycles, let it down below a tenth and pump again.', 'Let it down gently. Full to nothing in a second slams the water.', 'Open the high vent before you drain.'];
  readonly controls = [flip('vent', 'High vent'), lever('fill', 'Fill'), spring('pump', 'Pump'), lever('dump', 'Let down'), lever('drain', 'Drain')];
  water = 0; private air = 1; private psi = 0; private peak = 0; private hold = 0; private holds: number[] = []; private shut = false; private gas = /Nitrogen|Helium/.test(String(this.plan.fluid));
  protected run(dt: number): void {
    const vent = this.on('vent'), goal = Math.max(5, this.plans('psi'));
    if (this.gas) this.water = 1;
    else { this.water = clamp(this.water + (this.at('fill') * 0.16 * (vent ? 1 : this.water < 0.8 ? 1 : 0) - (this.psi < goal * 0.05 ? this.at('drain') * 0.14 : 0)) * dt, 0, 1); }
    this.air = this.gas ? 0.25 : vent ? Math.max(0.004, 1 - this.water) : Math.max(this.air, 0.004);
    const was = this.psi, tight = !vent && (this.water > 0.75);
    if (tight) this.psi += (this.at('pump') * goal * 0.3) / (1 + 25 * this.air) * dt;
    this.psi -= (this.air * 0.12 * this.psi + this.at('dump') * (0.05 * goal + this.psi * 1.6)) * dt; if (vent) this.psi *= Math.exp(-6 * dt); this.psi = Math.max(0, this.psi);
    if (was - this.psi > goal * 0.9 * dt && this.air > 0.02 && !this.gas) this.marks.add('slammed');
    this.peak = Math.max(this.peak, this.psi);
    if (Math.abs(this.psi - goal) <= goal * 0.03) { this.hold += dt; this.shut = true; }
    if (this.shut && this.psi < goal * 0.1) { this.holds.push(this.hold); this.hold = 0; this.shut = false; }
    if (this.at('drain') > 0.1 && !vent && this.water > 0.02 && this.psi < 1 && !this.gas && this.peak > 0) { this.suck += this.at('drain') * dt; if (this.suck > 1.2) { if (goal < 100) this.break('A long groan, then a bang. The wall has folded in on itself.', 'It was drained with the high vent shut. The air outside crushed it.'); else this.marks.add('slammed'); } }
  }
  private suck = 0;
  gauges(): Gauge[] { return [{ label: 'Pressure', value: this.psi, unit: 'psi', max: Math.max(10, this.plans('psi') * 1.6), digits: 0 }, { label: this.gas ? 'Gas' : 'Water', value: this.water * 100, unit: '%', max: 100, digits: 0 }, { label: 'This hold', value: this.hold, unit: 'min', max: 15, digits: 1 }, { label: 'Cycles done', value: this.holds.length, unit: '', max: 10, digits: 0 }]; }
  stuck(): string | false { return this.psi > 1 ? 'It is still under pressure.' : !this.gas && this.water > 0.05 && this.peak ? 'It is still full of water.' : false; }
  protected did(): Settings { const h = this.shut ? [...this.holds, this.hold] : this.holds; return { psi: Math.round(this.peak), ...('min' in this.plan ? { min: h.length ? Math.floor(('cycles' in this.plan ? Math.min(...h) : Math.max(...h)) + 0.15) : 0 } : {}), ...('cycles' in this.plan ? { cycles: h.length } : {}) }; }
}

/** A wheel on a thin spindle in a steel pit. One second is one second, nearly. */
class Pit extends Rig {
  readonly name = 'Spin pit';
  readonly card = ['Pump the pit down under 1 torr. In air the blades only stir and heat it.', 'Every spindle has a speed where it whirls. Go through it quickly, up and down.', 'Hold the planned speed for five seconds, within 2 percent.', 'The brake is a soft one. Shut the air first.'];
  readonly controls = [flip('pump', 'Vacuum pump'), lever('air', 'Turbine air'), lever('brake', 'Brake')];
  private rpm = 0; private log = 2.88; private whirl = 0; private peak = 0; private held = 0; private good = 0; private readonly bad = 19000 + 6000 * this.luck(910);
  protected run(dt: number): void {
    this.log += (((this.on('pump') ? -1.5 : 2.88) - this.log) / 6) * dt; const thick = clamp(10 ** this.log / 760, 0, 1);
    this.rpm = Math.max(0, this.rpm + (this.at('air') * 9000 - this.rpm * (0.02 + 0.6 * thick) - this.at('brake') * 9000) * dt); this.peak = Math.max(this.peak, this.rpm);
    const near = Math.exp(-(((this.rpm - this.bad) / 900) ** 2)); this.whirl = Math.max(0, this.whirl + (near * 9 - this.whirl * 1.5) * dt);
    if (this.whirl > 3.4) this.marks.add('rubbed'); if (this.whirl > 5.2) this.break('A howl, then a scrape, then nothing.', 'It was left at the speed where the spindle whirls, and hit the wall of the pit.');
    if (this.rpm > 63000) this.break('The pit shook. What is left of the wheel is in the wall.', 'The rotor burst in the spin pit.');
    if (Math.abs(this.rpm - this.plans('rpm')) < this.plans('rpm') * 0.02) { this.held += dt; if (this.held >= 5) this.good = this.plans('rpm'); } else this.held = 0;
  }
  gauges(): Gauge[] { return [{ label: 'Speed', value: this.rpm, unit: 'rpm', max: 80000, digits: 0 }, { label: 'Pit', value: 10 ** this.log, unit: 'torr', max: 760, digits: this.log < 1 ? 2 : 0 }, { label: 'Whirl', value: this.whirl, unit: 'mils', max: 6, digits: 1 }, { label: 'Held', value: this.held, unit: 's', max: 10, digits: 1 }]; }
  stuck(): string | false { return this.rpm > 200 ? 'It is still turning.' : !this.peak ? 'It has not turned yet.' : false; }
  protected did(): Settings { return { rpm: this.good || 10000 }; }
}

/** Three rolls bend a flat sheet into a tube, a little more each pass. */
class Roll extends Rig {
  readonly name = 'Plate rolls';
  readonly card = ['The top roll wheel sets how hard it bends. Feed the sheet through and back.', 'The sheet springs back when it leaves the rolls. Measure, then take a little more.', 'It can be bent tighter. It cannot be opened again.', 'Take it down over four passes or more. All at once puts a crease in it.', 'Run the last pass over the whole length, both ends too.'];
  readonly controls = [wheel('top', 'Top roll', 0, 100, 5), spring('feed', 'Feed', -1, 1)];
  readonly bend = Array<number>(40).fill(0); at_ = 0; private readonly back = 0.92 + 0.05 * this.luck(920);
  protected run(dt: number): void {
    this.at_ = clamp(this.at_ + this.at('feed') * 9 * dt, 0, 39.99); if (!this.at('feed')) return;
    const i = Math.floor(this.at_), want = this.at('top') * 0.0026 * this.back;
    if (want > this.bend[i]) { if (want - this.bend[i] > 0.075) this.marks.add('creased'); this.bend[i] = want; }
  }
  get dia(): number { const m = this.bend.reduce((a, b) => a + b, 0) / 40; return m > 0.02 ? 1 / m : 50; }
  get spread(): number { return (Math.max(...this.bend) - Math.min(...this.bend)) * this.dia; }
  gauges(): Gauge[] { return [{ label: 'Bore, if closed now', value: this.dia, unit: 'in', max: 50, digits: 3 }, { label: 'Sheet', value: (this.at_ / 39.99) * 100, unit: '% through', max: 100, digits: 0 }, { label: 'Top roll', value: this.at('top'), unit: '', max: 100, digits: 1 }]; }
  stuck(): string | false { return this.dia > 4.75 ? 'The edges do not meet yet.' : false; }
  protected did(): Settings { if (this.spread > 0.05) this.marks.add('oval'); return { dia: Math.round(this.dia * 1000) / 1000 }; }
}

/** Laser powder bed. The order after the build, and the trouble with restarts, are from NASA reports. One second is about 20 minutes. */
class Printer extends Rig {
  readonly name = 'Metal printer';
  readonly card = ['Argon in until oxygen is under 0.1 percent. Metal powder burns.', 'Heat into the metal: watts divided by speed. Aim for 60 to 90 J per cubic mm.', 'Powder dose: 1.2 to 1.6 layers. Too little starves the far edge. Too much spills over and trips the machine.', 'If it stops, the plate cools and shrinks. Bring the level back to zero before you start again.', 'Then, in this order: shake the powder out until the scale stops falling, heat to relieve stress, cut it off the plate.'];
  readonly controls = [lever('argon', 'Argon'), wheel('watts', 'Laser', 0, 500, 100), wheel('speed', 'Scan speed', 300, 2000, 200), lever('dose', 'Powder dose', 0, 2.5), wheel('level', 'Plate level', -150, 150, 30, 0), flip('go', 'Print'), flip('shake', 'Shake'), flip('relief', 'Stress relief'), flip('cut', 'Cut off the plate')];
  layers = 0; private o2 = 21; private slip = 0; private stops = 0; private readonly trip = 35 + 25 * this.luck(930); private powder = 1; private relaxed = 0; private wait = 0; private hot = 70;
  get heat(): number { return this.at('watts') / (this.at('speed') * 0.1 * 0.04); }
  protected run(dt: number): void {
    this.o2 += ((21 * (1 - this.at('argon')) ** 2 - this.o2) / 3) * dt; if (this.at('argon') > 0.95) this.o2 = Math.max(0.02, this.o2 - 0.05 * dt);
    const e = this.heat;
    if (this.on('go') && this.layers < 100) {
      if (this.wait) { this.wait = 0; if (Math.abs(this.off) > 15) this.marks.add('witness'); this.slip = -this.at('level'); }
      this.hot += (350 - this.hot) * dt * 0.3; this.layers = Math.min(100, this.layers + 2.6 * dt);
      if (this.o2 > 0.1) { if (/Titanium|aluminum/.test(String(this.plan.metal)) && this.o2 > 3) { this.break('A white flash behind the window.', 'The powder caught fire. There was still air in the printer.'); return; } this.marks.add('oxide'); }
      if (e < 60) this.marks.add('unfused'); if (e > 90) this.marks.add('keyhole'); if (this.at('dose') < 1.2) this.marks.add('starved');
      const spill = this.at('dose') > 1.6;
      if ((this.stops === 0 && this.layers > this.trip) || (spill && this.layers > 12 + 22 * this.stops)) { this.stops++; this.put('go', 0); this.slip = (this.luck(931 + this.stops) > 0.5 ? 1 : -1) * (40 + 60 * this.luck(940 + this.stops)) - this.at('level'); this.wait = 1; }
    } else { this.hot += (70 - this.hot) * dt * 0.1; if (this.layers >= 100) this.put('go', 0); }
    if (this.layers < 100) { for (const s of ['shake', 'relief', 'cut']) this.put(s, 0); return; }
    if (this.on('shake')) this.powder = Math.max(0, this.powder - 0.12 * dt);
    if (this.on('relief')) { if (this.powder > 0.02) this.marks.add('caked'); this.relaxed += dt; }
    if (this.on('cut') && this.relaxed < 5) this.marks.add('sprung');
  }
  get off(): number { return this.slip + this.at('level'); }
  /** Why it has stopped, for the lamp on top. */
  get tripped(): boolean { return !!this.wait && !this.on('go'); }
  gauges(): Gauge[] { return [{ label: 'Oxygen', value: this.o2, unit: '%', max: 21, digits: 2 }, { label: 'Heat in', value: Math.min(400, this.heat), unit: 'J/mm³', max: 200, digits: 0 }, { label: 'Layers', value: this.layers, unit: '%', max: 100, digits: 0 }, { label: 'Level', value: this.off, unit: 'microns', min: -200, max: 200, digits: 0 }, { label: 'Scale', value: 1.8 + this.powder * 0.6, unit: 'kg', max: 3, digits: 2 }, { label: 'Relief', value: this.relaxed, unit: 'h', max: 10, digits: 1 }]; }
  stuck(): string | false { return this.layers < 100 ? 'It is not finished growing.' : !this.on('cut') ? 'It is still welded to the plate.' : false; }
  protected did(): Settings { if (this.powder > 0.02) this.marks.add('caked'); return {}; }
}

/** A thin slitting saw and a turning chamber. */
class Slots extends Rig {
  readonly name = 'Slot mill';
  readonly card = ['Zero first: bring the cutter down until the touch lamp lights, then flip the zero switch.', 'Set the depth, start the spindle, coolant on, then feed. It turns to the next slot by itself.', 'Chatter over 1 snaps the cutter. Slower feed or more speed.', 'A cutter wears. Watch the depth it really cuts, and follow it with the wheel.'];
  readonly controls = [wheel('depth', 'Depth', -2, 8.5, 0.5, -2), flip('zero', 'Zero here'), wheel('rpm', 'Spindle', 0, 6000, 1000), lever('coolant', 'Coolant'), lever('feed', 'Feed')];
  private readonly face = 1.2 * this.luck(950) - 0.6; private zero: number | null = null; private wear = 0; done = 0; private deepest = 0; private shallow = 99; private chatter = 0;
  /** True depth of the cutter below the copper. */
  private get down(): number { return this.at('depth') - this.face - this.wear; }
  protected run(dt: number): void {
    if (this.on('zero') && this.zero === null) this.zero = this.at('depth'); if (!this.on('zero')) this.zero = null;
    const feed = this.at('feed'), rpm = this.at('rpm'); this.chatter = 0; if (this.down <= 0 || !feed || this.done >= 1) return;
    this.chatter = (feed * this.down) / Math.max(0.05, rpm / 1600) / Math.max(0.5, this.plans('width')) / 1.6;
    if (this.chatter > 1) this.break('Crack. Half the cutter is still in the slot.', 'The slitting saw broke off in a channel.');
    this.done = Math.min(1, this.done + feed * 0.07 * dt); this.wear += feed * 0.0035 * dt * (this.at('coolant') > 0.3 ? 1 : 4);
    if (this.at('coolant') < 0.3) this.marks.add('smeared');
    this.deepest = Math.max(this.deepest, this.down); this.shallow = Math.min(this.shallow, this.down);
  }
  gauges(): Gauge[] { return [{ label: 'Depth on the dial', value: this.at('depth') - (this.zero ?? 0), unit: 'mm', min: -2, max: 8.5, digits: 2 }, { label: 'Touch', value: this.down >= 0 ? 1 : 0, unit: this.down >= 0 ? 'touching' : 'clear', max: 1, digits: 0 }, { label: 'Slot just cut', value: this.done ? Math.max(0, this.down) : 0, unit: 'mm', max: 8.5, digits: 2 }, { label: 'Chatter', value: this.chatter, unit: '', max: 1.5, digits: 2 }, { label: 'Slots', value: this.done * this.plans('count'), unit: `of ${this.plans('count')}`, max: this.plans('count'), digits: 0 }]; }
  stuck(): string | false { return this.done < 1 ? 'Not every slot is cut.' : this.down > 0 ? 'The cutter is still down in the last slot.' : false; }
  protected did(): Settings { if (this.deepest - this.shallow > 0.1) this.marks.add('uneven'); return { deep: Math.round(this.deepest * 1000) / 1000 }; }
}

/** The gun rides past the tank and back. */
class Booth extends Rig {
  readonly name = 'Foam booth';
  readonly card = ['Run the dryer until the air is as dry as the plan says.', 'The gun rides back and forth by itself, past both ends. The trigger sets how much, the carriage how fast.', 'Foam needs three seconds to skin over. No more than 7 mm in one pass.', 'Start and stop while it is off the end, or one end is thicker.'];
  readonly controls = [wheel('dryer', 'Dryer', 0, 100, 25), wheel('speed', 'Carriage', 0.1, 1, 0.25, 0.3), spring('gun', 'Trigger')];
  readonly coat = Array<number>(20).fill(0); private readonly wet = Array<number>(20).fill(99); at_ = -9; private way = 1; private damp = 72; private worst = 0;
  protected run(dt: number): void {
    this.damp += ((72 - 0.62 * this.at('dryer') - this.damp) / 5) * dt; for (let i = 0; i < 20; i++) this.wet[i] += dt;
    const v = this.at('speed') * 5.5; this.at_ += this.way * v * dt; if (this.at_ > 29) this.way = -1; if (this.at_ < -9) this.way = 1;
    const gun = this.at('gun'); if (!gun) return; const i = Math.floor(this.at_), more = (gun * 8 * dt); this.worst = Math.max(this.worst, this.damp); if (i < 0 || i > 19) { this.fresh = -1; return; }
    if (this.fresh !== i) { if (this.coat[i] > 0 && this.wet[i] < 3) this.marks.add('soft'); this.fresh = i; this.pass = 0; }
    this.pass += more; this.coat[i] += more; this.wet[i] = 0; if (this.pass > 7) this.marks.add('soft');
  }
  private fresh = -1; private pass = 0;
  get mm(): number { return this.coat.reduce((a, b) => a + b, 0) / 20; }
  gauges(): Gauge[] { const i = clamp(Math.floor(this.at_), 0, 19); return [{ label: 'Humidity', value: this.damp, unit: '%', max: 100, digits: 0 }, { label: 'Foam here', value: this.coat[i], unit: 'mm', max: 60, digits: 1 }, { label: 'Average', value: this.mm, unit: 'mm', max: 60, digits: 1 }, { label: 'Carriage', value: ((this.at_ + 9) / 38) * 100, unit: '%', max: 100, digits: 0 }, { label: 'Skin here', value: Math.min(9.9, this.wet[i]), unit: 's old', max: 10, digits: 1 }]; }
  stuck(): string | false { return false; }
  protected did(): Settings { if (Math.max(...this.coat) - Math.min(...this.coat) > 8) this.marks.add('patchy'); return { mm: Math.round(this.mm), humid: Math.round(this.worst || this.damp) }; }
}

/** Six sample pins. The tool will not let go until the stroke is finished. */
class Crimper extends Rig {
  readonly name = 'Crimp tool';
  readonly card = ['Push the wire in with the wheel. You should see copper in the little window: 0.80 to 1.00 of the way.', 'Squeeze the handle all the way. It will not open until it has closed.', 'Do six. Every wire is stripped a little differently, so look in the window each time.'];
  readonly controls = [wheel('wire', 'Wire', 0, 1.4, 0.5), spring('grip', 'Handle')];
  pins = 0; private shut = false; private jaw = 0;
  private get in(): number { return this.at('wire') + 0.24 * (this.luck(960 + this.pins) - 0.5); }
  protected run(dt: number): void {
    const g = this.at('grip'); this.jaw += (g - this.jaw) * Math.min(1, dt * 14); if (this.pins >= 6) return;
    if (this.jaw > 0.93 && !this.shut) { this.shut = true; if (this.in < 0.8) this.marks.add('strands'); if (this.in > 1.0) this.marks.add('insulation'); }
    if (this.shut && this.jaw < 0.1) { this.shut = false; this.pins++; this.put('wire', 0); }
  }
  gauges(): Gauge[] { return [{ label: 'Copper in the window', value: this.pins < 6 ? this.in : 0, unit: '', max: 1.4, digits: 2 }, { label: 'Jaws', value: this.jaw * 100, unit: '%', max: 100, digits: 0 }, { label: 'Pins done', value: this.pins, unit: 'of 6', max: 6, digits: 0 }]; }
  stuck(): string | false { return this.pins < 6 ? 'There are pins left.' : false; }
  protected did(): Settings { return {}; }
}

/** Hang it on bungees, shake it gently, and find where it rings. */
class Shaker extends Rig {
  readonly name = 'Shaker';
  readonly card = ['Turn the frequency slowly up from the bottom, with a little drive.', 'It takes a few seconds to build up. The loudest place is its note.', 'Back the drive off as it gets loud. Over 1 g at the sensor cracks solder.', 'Rough finds the hill. Slow finds the top.'];
  readonly controls = [wheel('hz', 'Frequency', 1, 10, 0.5), lever('drive', 'Drive')];
  private readonly real = note(this.luck); g = 0; private best = 0; private heard = 0;
  protected run(dt: number): void {
    const hz = this.at('hz'), r = hz / this.real, gain = 1 / Math.sqrt((1 - r * r) ** 2 + (0.04 * r) ** 2), drive = this.at('drive'); this.g += (drive * 0.12 * r * r * gain - this.g) * dt * 0.9;
    if (this.g > 1) this.marks.add('cracked'); if (drive > 0.02 && this.g / drive > this.best) { this.best = this.g / drive; this.heard = hz; }
  }
  gauges(): Gauge[] { return [{ label: 'Frequency', value: this.at('hz'), unit: 'Hz', max: 10, digits: 2 }, { label: 'Sensor', value: this.g, unit: 'g', max: 1.5, digits: 2 }, { label: 'Loudest so far', value: this.heard, unit: 'Hz', max: 10, digits: 2 }]; }
  stuck(): string | false { return !this.heard ? 'Nothing has shaken yet.' : false; }
  protected did(): Settings { return {}; }
  protected saw(): string { return `It was loudest at ${this.heard.toFixed(2)} Hz, with the tanks full of water.`; }
}

const MAKE: Record<RigKind, new (plan: Settings, luck: Luck, there?: Notes) => Rig> = { press: Press, furnace: Furnace, autoclave: Autoclave, hydro: Hydro, pit: Pit, roll: Roll, printer: Printer, slots: Slots, booth: Booth, crimper: Crimper, shaker: Shaker, grinder: Grinder, balancer: Balancer, stirrer: Stirrer, xray: Xray, plater: Plater, winder: Winder, eroder: Eroder, sniffer: Sniffer, saw: Saw, jet: Jet, brake: Brake, bender: Bender, spinner: Spinner, puller: Puller, flow: FlowBench, scanner: Scanner, pocket: Pocket, tapper: Tapper, bridge: Bridge, gauger: Gauger };
/** Which steps are done on a machine. */
export const ON: Record<string, RigKind> = { 'pump/shrink': 'press', 'injector/furnace': 'furnace', 'fairing/cure': 'autoclave', 's1Tank/proof': 'hydro', 'downcomer/proof': 'hydro', 'fuelLine/proof': 'hydro', 'press/proof': 'hydro', 'chamber/proof': 'hydro', 'pump/spin': 'pit', 'downcomer/roll': 'roll', 'gasgen/body': 'printer', 'chamber/mill': 'slots', 's1Tank/foam': 'booth', 'harness/crimp': 'crimper', 'gnc/tap': 'shaker',
  'pump/shaft': 'grinder', 'pump/balance': 'balancer', 's1Tank/weld': 'stirrer', 'downcomer/xray': 'xray', 'fuelLine/xray': 'xray', 'pump/dye': 'xray', 'chamber/plate': 'plater', 'press/wind': 'winder', 'injector/drill': 'eroder',
  'downcomer/flange': 'saw', 'injector/blank': 'saw', 's1Tank/disk': 'jet', 'interstage/bend': 'brake', 'fuelLine/bend': 'bender', 's1Tank/domes': 'spinner', 's1Tank/sample': 'puller', 'chamber/coupon': 'puller', 'injector/flow': 'flow', 'injector/ultra': 'scanner',
  ...Object.fromEntries((['s1Tank', 'downcomer', 'fuelLine', 'press', 'injector', 'chamber', 'pump', 'gasgen'] as const).map((p) => [`${p}/leak`, 'sniffer' as const])) };
/** Some choices need no machine: a guess, no foam at all, a twist drill, a brush of soap. A tube packed with sand is bent by hand. */
export function rigFor(id: RecipeId, op: string, set: Settings): RigKind | undefined {
  const kind = ON[`${id}/${op}`];
  if (kind === 'shaker' && String(set.how).startsWith('A guess')) return undefined;
  if (kind === 'booth' && !Number(set.mm)) return undefined;
  if (kind === 'eroder' && !String(set.how).startsWith('Spark')) return undefined;
  if (kind === 'sniffer' && (set.how !== 'Helium mass spectrometer' || set.gas !== 'Helium')) return undefined;
  if (kind === 'bender' && set.fill !== 'Mandrel') return undefined;
  return kind;
}
/** What goes to the machine: the plan with the rest of the job card, and what it will meet in the part. */
export function jobFor(id: RecipeId, op: string, set: Settings, n: Notes): { kind: RigKind; plan: Settings; there: Notes } | undefined {
  const kind = rigFor(id, op, set), o = RECIPES[id].ops.find((q) => q.id === op); if (!kind || !o) return undefined;
  return { kind, plan: { ...set, ...o.card?.(n, set) }, there: { ...n, hole: o.hides?.(n) ?? false, ...o.there?.(n) } };
}
export const startRig = (kind: RigKind, plan: Settings, serial: number, there: Notes = {}): Rig => new MAKE[kind](plan, (n) => roll(serial, n), there);

type Mark = Pick<Fault, 'when' | 'head' | 'why' | 'after'>;
const m = (when: Fault['when'], head: string, why: string, after?: number): Mark => ({ when, head, why, after });
const TANK = new Set(['s1Tank', 'downcomer', 'fuelLine', 'press']);
/** What a machine left in the part, and how it ends. */
export const LEFT: Record<string, Mark> = {
  crooked: m('climb', 'The turbopump shook itself apart', 'The impeller went onto its shaft crooked. The ram was not square to the table.', 17), bruised: m('climb', 'The impeller hub split', 'It was pressed with more than 4 tons. The shoulder bruised, and a crack grew from it.', 29), crept: m('ignition', 'The impeller rubbed its housing', 'It crept back off its shoulder while it was cooling, because nothing held it down.', 3),
  air: m('ignition', 'The injector posts came loose', 'There was still air in the furnace when it got hot. The braze ran over oxide and did not stick.', 2), warped: m('climb', 'The injector burned through at one edge', 'It was heated so fast that it bent. The posts on one side point at the wall.', 14), scale: m('ignition', 'Flakes blocked the injector', 'The furnace was opened while the part was still hot. Air put a scale on every passage.', 5),
  dry: m('climb', 'The nose fairing buckled', 'The bag was still on the pump under full pressure, or lost its vacuum too early. The resin was sucked out and the skin was dry.', 63), blister: m('climb', 'The nose fairing came apart', 'The autoclave was vented while the panel was hot. Gas in the resin blew it off its core.', 68),
  slammed: m('climb', 'A weld opened', 'The proof pressure was dropped all at once, or it was drained with no way for air to get in. The jolt started a crack at a weld.', 44), rubbed: m('climb', 'The turbopump shook itself apart', 'The rotor whirled in the spin pit and touched. It was never straight again.', 21),
  creased: m('fill', 'The oxygen line split', 'The sheet was bent too much in one pass. The crease opened when it got cold.'), oval: m('fill', 'The oxygen line leaked at its seam', 'The tube was rolled unevenly, so the seam was pulled together and left under strain.'),
  oxide: m('climb', 'The gas generator cracked', 'There was more than 0.1 percent oxygen in the printer. The layers have oxide between them.', 33), unfused: m('ignition', 'The gas generator burst', 'The laser put too little heat in. The layers were never fully joined.', 1), keyhole: m('climb', 'The gas generator cracked', 'The laser put too much heat in and left a line of bubbles.', 39), starved: m('climb', 'The gas generator burned through', 'The printer ran short of powder and one side came out thin.', 27),
  witness: m('climb', 'The gas generator split along one layer', 'The printer stopped partway, and was started again with the plate at the wrong height. NASA traced a printed chamber that came apart to pores at lines like that.', 52), caked: m('ignition', 'The gas generator overheated', 'Loose powder was left inside, or baked hard in the heat treatment. It blocked the cooling passages.', 6), sprung: m('ignition', 'The gas generator leaked', 'It was cut off its plate before the stress was taken out. It sprang, and its flange is not flat.', 3),
  smeared: m('climb', 'The chamber wall melted in one stripe', 'The slots were cut without coolant. The copper smeared and narrowed a channel.', 25), uneven: m('climb', 'The chamber wall cracked', 'The cutter wore and nobody followed it. Some walls came out thicker than others and ran hotter.', 41),
  soft: m('climb', 'Foam broke off and hit an engine', 'The foam was sprayed too thick, or over a layer that had not set. It had blisters inside.', 58), patchy: m('fill', 'Ice built up on the tank', 'The foam was much thinner at one end.'),
  strands: m('climb', 'The engines lost power to their controllers', 'A wire was not pushed all the way into its pin before it was crimped. A few strands held it, for a while.', 36), insulation: m('staging', 'The stages did not separate', 'Insulation was crimped inside a pin. The firing signal never got through.'), cracked: m('climb', 'The guidance box went dead', 'It was shaken past 1 g to find its note. A solder joint cracked.', 47),
  burnt: m('climb', 'The pump shaft snapped', 'It was ground too hot. The wheel was dull or ran dry, and the surface cracked where it burned.', 34), lobed: m('climb', 'The turbopump shook itself apart', 'The shaft was not round. The grinding wheel was pulled away before the sparks died, so the impellers sat out of balance.', 23), undersize: m('ignition', 'The oxygen pump exploded', 'The shaft was ground smaller than planned, so the impeller was loose on its shaft. It fretted until the bright metal lit.', 11),
  gouged: m('climb', 'The turbine wheel burst', 'The balancing stone was put to the rotor while it was turning. A crack grew from the gouge.', 43),
  offseam: m('climb', 'The tank split along its long seam', 'The stirring pin wandered off the seam. Part of the joint was never welded.', 38), cold: m('climb', 'The tank split along its long seam', 'The stir weld was started before the metal was hot. There was a tunnel inside it.', 51),
  pitted: m('climb', 'The cooling jacket split', 'The nickel was full of pits. The bath was not stirred or not filtered, and bubbles sat on the metal.', 37), stressed: m('climb', 'The cooling jacket peeled', 'The nickel was plated from a bath that was too cold or had lost its acid. It went on under stress and pulled itself off the ribs.', 19),
  dryfiber: m('climb', 'A helium bottle burst', 'The fiber was wound too dry. Where there was no resin, nothing passed the load along.', 49), flooded: m('climb', 'A helium bottle burst', 'The fiber was wound too wet. It floated in the resin and took up slack before it pulled.', 57),
  skewed: m('fill', 'The oxygen line leaked at its flange', 'The end flange was sawn crooked by a bent blade. It was thinner on one side, and the seal was never squeezed evenly.'), blunted: m('fill', 'The oxygen line leaked at its flange', 'The end flange was sawn with a blade that had lost its teeth. The heat tore its face, and a tear ran under the seal.'), hardened: m('climb', 'The downcomer cracked at a weld', 'The saw rubbed the flange blank more than it cut. That left a hard skin, and it cracked next to the weld.', 61),
  uncut: m('climb', 'The top of the tank tore open', 'The water jet had not gone right through the plate. The last of the disk was torn off, and the tear grew when it was spun.', 48), sloped: m('climb', 'The tank unzipped along a weld', 'The dome disks were cut with a sloping edge. The rims did not sit square in the weld, and it was thin on one side.', 69),
  slumped: m('climb', 'The top of the tank blew out', 'The disk was overheated on the spinning lathe. Its grains grew large, and no heat treatment brought the strength back.', 56), grooved: m('climb', 'The top of the tank tore open', 'The spinning roller was pushed into a disk that was not turning. A crack grew from the groove.', 62), wavy: m('climb', 'The tank unzipped along a weld', 'The rim of a dome came off the spinning lathe wavy. The weld round it had a gap in some places and a step in others.', 53), squeezed: m('climb', 'The top of the tank blew out', 'The roller was pushed so hard that the dome was spun thin. Less than 88 percent of its wall was left.', 59),
  split: m('climb', 'The rocket folded in the middle', 'There were cracks along the bends of the stringers. The nose of the brake was too sharp for the metal, or the bend ran along the grain.', 45),
  thinned: m('climb', 'The methane line burst', 'The outside of the bend had lost more than a fifth of its wall. Nothing pushed the tube along behind the bend.', 41), wrinkled: m('climb', 'The methane line cracked at its bend', 'There were ripples on the inside of the bend. Each shake bent them a little, until one cracked.', 58), galled: m('climb', 'An injector plugged and burned', 'The bending mandrel was run without oil. It scored the tube, and slivers came loose in the flow.', 22),
  recast: m('climb', 'The injector burned through at one edge', 'The holes were burned with too much current. A brittle skin inside them flaked and turned the streams.', 24), arced: m('ignition', 'The injector burned through', 'The electrode was pushed until it shorted. Arcs left pits in the oxygen holes and the streams hit the wall.', 7), tapered: m('climb', 'The injector burned through at one edge', 'The electrode was worn to a point. The last holes were narrow at one end and ran lean.', 31),
};
/** The same slip on another part. */
const ELSE: Record<string, Partial<Mark>> = {
  'injector/skewed': { when: 'climb', head: 'The injector burned through at one edge', why: 'The body blank was sawn crooked by a bent blade. The holes were laid out from that face, so every stream leaned.', after: 26 },
  'injector/blunted': { when: 'ignition', head: 'The injector bulged and leaked', why: 'The body blank was sawn with a blade that had lost its teeth. The heat tore the metal, and the tear was never cut away.', after: 9 },
  'injector/hardened': { when: 'climb', head: 'The injector burned through at one edge', why: 'The saw rubbed the body blank more than it cut. That left a hard skin, and the next tools wandered on it.', after: 30 },
};
/** Hidden faults from how the machines were run. Marks that only spoil a measurement are not faults in the part. */
export function markFaults(id: RecipeId, n: Notes): Fault[] {
  return Object.entries(n).flatMap(([k, v]) => { if (!k.startsWith('mark.') || !v) return []; const op = RECIPES[id].ops.find((o) => o.id === k.slice(5)); return String(v).split(' ').filter((code) => code in LEFT).map((code) => ({ part: id, step: op?.name ?? '', ...LEFT[code], ...ELSE[`${id}/${code}`], ...(code === 'slammed' && !TANK.has(id) ? { when: 'ignition' as const, head: 'The cooling jacket split', after: 8 } : {}) })); });
}
