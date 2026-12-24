/**
 * Jobs done with the hands that take more than one move. Each one is a small machine with its own rules, no graphics and no clock of its own,
 * so it can be tested without a headset. Where a number has no source here, it is our own estimate, chosen to feel right on a bench.
 */
export type Got = Record<string, number | boolean>;
type Luck = (n: number) => number;
/** A line on the screen while you work: time along, reading up. `goal` is a second line to compare it with. */
export interface Strip { points: [number, number][]; goal?: [number, number][]; span: number; low: number; high: number; log?: boolean; name: string }
export interface Work {
  ask: string; rows(): [string, string][]; got(): Got; tick?(dt: number): void;
  buttons?(): [label: string, press: (() => void) | null, lit?: boolean][]; strip?(): Strip; map?(): number[];
}
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

/**
 * Eight bolts and a click wrench. Squeezing the joint under one bolt slackens the two beside it, so one lap is never enough.
 * Forces are in parts of the full torque.
 */
export const GIVES = 0.22;
export class Wrench implements Work {
  readonly kind = 'bolts'; readonly bolts: number[] = Array(8).fill(0); readonly order: number[] = [];
  bolt = 0; click = 0; felt = 0; clicked = false; pinched = false; snapped = 0;
  constructor(readonly full: number, readonly unit: string) {}
  get ask(): string { return 'Point at a bolt to put the wrench on it, then pull the orange handle clockwise until it clicks. Work across the circle, a little at a time, and go round again until nothing moves.'; }
  static readonly CLICKS = [0.3, 0.6, 1];
  choose(i: number): void { this.bolt = i; this.clicked = false; this.felt = 0; }
  /** Clockwise, in radians. The ratchet lets it swing back freely. True at the click. */
  pull(rad: number): boolean {
    const { bolts: b, bolt: i } = this; if (rad <= 0 || b[i] < 0) return false; const was = b[i], now = was + rad * 1.1;
    if (now > 1.7) { b[i] = -1; this.snapped++; this.felt = 0; return false; }
    if (this.order.at(-1) !== i) this.order.push(i); b[i] = now; this.felt = now;
    for (const j of [(i + 1) % 8, (i + 7) % 8]) if (b[j] > 0) b[j] = Math.max(0, b[j] - GIVES * (now - was));
    if (now > 0.75 && Math.max(0, b[(i + 4) % 8]) < 0.12) this.pinched = true;
    if (!this.clicked && now >= Wrench.CLICKS[this.click]) { this.clicked = true; return true; } return false;
  }
  fresh(): void { this.bolts[this.bolt] = 0; this.clicked = false; }
  /** What a wrench says when it only just starts to move each one. */
  get even(): boolean { return !this.pinched && this.bolts.every((t) => t >= 0.78 && t <= 1.25); }
  rows(): [string, string][] { const t = this.bolts[this.bolt]; return [['Wrench set to', `${Math.round(this.full * Wrench.CLICKS[this.click])} ${this.unit}`], [`Bolt ${this.bolt + 1} feels`, t < 0 ? 'Snapped' : this.felt ? `${Math.round(this.felt * this.full)} ${this.unit}` : '–']]; }
  buttons(): ReturnType<NonNullable<Work['buttons']>> { return [...Wrench.CLICKS.map((c, i): [string, () => void, boolean] => [`${Math.round(c * this.full)}`, () => { this.click = i; this.clicked = false; }, this.click === i]), ['New bolt', this.bolts[this.bolt] < 0 ? () => this.fresh() : null]]; }
  map(): number[] { return this.order; }
  got(): Got { return { even: this.even, done: new Set(this.order).size, low: Math.min(...this.bolts), high: Math.max(...this.bolts), pinched: this.pinched }; }
}

/**
 * An arbor press seating a ball between plastic seals. The seal grips it, then has to climb past a sharp port edge, then the ball meets its seat
 * and the force shoots up. Too quick over the edge and the lip rolls. Lean on it after it lands and the ball dents its seat.
 */
export const SEAT = 14, EDGE: [number, number] = [5, 7.5], ROLLS = 9, DENTS = 2000;
export class Press implements Work {
  readonly kind = 'press'; lever = 0; depth = 0; peak = 0; rolled = false; readonly trace: [number, number][] = []; private at = 0; private speed = 0; private moved = 0;
  readonly ask = 'Pull the lever down and watch the force. Ease it past the port edge, then stop when it lands.';
  /** Degrees the lever came down. */
  pull(degrees: number): void { this.lever = clamp(this.lever + degrees, 0, 120); const to = Math.max(this.depth, this.lever * 0.14); this.moved += to - this.depth; this.depth = to; this.peak = Math.max(this.peak, this.force); this.trace.push([this.depth, this.force]); }
  get force(): number { const d = this.depth, hump = d > EDGE[0] && d < EDGE[1] ? 260 * Math.sin((Math.PI * (d - EDGE[0])) / (EDGE[1] - EDGE[0])) : 0; return (d > 0.5 ? 60 + d * 8 : 0) + hump + Math.max(0, d - SEAT) * 3500; }
  tick(dt: number): void { this.at += dt; if (this.at < 0.1) return; this.speed = this.moved / this.at; this.moved = this.at = 0; if (this.speed > ROLLS && this.depth > EDGE[0] && this.depth - this.speed * 0.1 < EDGE[1]) this.rolled = true; }
  rows(): [string, string][] { return [['Force', `${Math.round(this.force)} N`], ['Ram travel', `${this.depth.toFixed(1)} mm`], ['Speed', `${this.speed.toFixed(1)} mm/s`]]; }
  strip(): Strip { return { points: this.trace, span: 16, low: 0, high: 2400, name: 'Force against travel' }; }
  got(): Got { return { depth: this.depth, rolled: this.rolled, dented: this.peak > DENTS }; }
}

/** Something that takes its own time. You open a valve, watch a needle, and decide when it is over. One second on the bench is a minute here. */
export abstract class Watch implements Work {
  readonly kind = 'watch'; open = false; min = 0; fast = false; readonly past: [number, number][] = []; abstract readonly ask: string; abstract readonly what: 'evac' | 'chill' | 'soak';
  protected abstract step(dt: number): void; abstract rows(): [string, string][]; abstract strip(): Strip; abstract got(): Got; abstract readonly level: number; abstract readonly valve: [shut: string, open: string];
  tick(dt: number): void { for (let left = dt * (this.fast ? 4 : 1); left > 1e-9; left -= 0.05) { const d = Math.min(0.05, left); this.step(d); this.min += d; } if (!this.past.length || this.min - this.past.at(-1)![0] > 0.25) { this.past.push([this.min, this.level]); if (this.past.length > 600) this.past.splice(0, 100); } }
  buttons(): [string, () => void, boolean][] { return [[this.open ? this.valve[1] : this.valve[0], () => { this.open = !this.open; }, this.open], ['4 times faster', () => { this.fast = !this.fast; }, this.fast]]; }
}
/**
 * Pumping out a honeycomb. Water clings to the walls and comes off slowly. Shut the pump off and the pressure climbs: water levels out, a leak never does.
 * That is the rate-of-rise test every vacuum shop uses. The amounts are ours.
 */
export const DRY = 0.12;
export class Evacuate extends Watch {
  readonly what = 'evac'; torr = 760; water = 1; private loose = 0; private shutAt = 0; private shutTorr = 760; readonly valve: [string, string] = ['Open the pump valve', 'Shut the pump valve'];
  readonly ask = 'Pump the honeycomb down. Then shut the valve and watch the needle for 10 minutes. Water climbs and levels off. A leak keeps climbing.';
  constructor(private readonly leak: boolean) { super(); }
  protected step(dt: number): void {
    if (this.open) { this.water -= this.loose; this.loose = 0; this.torr *= Math.exp(-dt / 1.1); this.torr = Math.max(0.004 + this.water * 0.4 + (this.leak ? 0.05 : 0), this.torr); this.water *= Math.exp(-dt / 10); this.shutAt = this.min; this.shutTorr = this.torr; }
    else { const off = (this.water - this.loose) * (1 - Math.exp(-dt / 2.5)); this.loose += off; if (this.torr < 700) this.torr += off * 2 + (this.leak ? 0.08 * dt : 0); }
  }
  get level(): number { return this.torr; }
  get shut(): number { return this.open || !this.shutAt ? 0 : this.min - this.shutAt; }
  get rise(): number { return this.torr - this.shutTorr; }
  rows(): [string, string][] { return [['Pressure', `${this.torr < 10 ? this.torr.toFixed(3) : this.torr.toFixed(0)} torr`], ['Valve shut for', this.shut ? `${this.shut.toFixed(0)} min` : '–'], ['Climbed', this.shut ? `${this.rise.toFixed(3)} torr` : '–']]; }
  strip(): Strip { return { points: this.past, span: 60, low: 0.001, high: 1000, log: true, name: 'Pressure, last hour' }; }
  got(): Got { return { torr: this.torr, water: this.water, shut: this.shut, rise: this.rise }; }
}
/** Chilling something with cold liquid. How long it takes depends on the metal, so a clock will not do. */
export class Chill extends Watch {
  temp = 292; private phase = 0; readonly valve: [string, string]; readonly ask: string; private readonly tau: number;
  constructor(readonly what: 'chill' | 'soak', luck: number) { super(); this.tau = what === 'chill' ? 2.2 + luck : 4 + 2 * luck; this.valve = what === 'chill' ? ['Open the bleed', 'Shut the bleed'] : ['Lower it in', 'Lift it out']; this.ask = what === 'chill' ? 'Open the bleed and let cold liquid run through the pumps. Watch the glass: gas, then spit, then clear liquid.' : 'Lower the valve into the liquid nitrogen. It boils hard while the metal is warm. Wait until it goes quiet.'; }
  get floor(): number { return this.what === 'chill' ? 90 : 77; }
  protected step(dt: number): void { this.phase += dt; this.temp += this.open ? (this.floor - this.temp) * (1 - Math.exp(-dt / this.tau)) : (292 - this.temp) * (1 - Math.exp(-dt / 60)); }
  /** How much of what comes out is gas, 0 to 1. It spits, so it never settles until the metal is cold. */
  get gas(): number { const warm = clamp((this.temp - this.floor - 3) / 110, 0, 1); return warm < 0.02 ? 0 : clamp(warm + 0.25 * Math.sin(this.phase * 9) * Math.sqrt(warm), 0, 1); }
  get cold(): boolean { return this.temp < this.floor + 9; }
  get level(): number { return this.temp; }
  rows(): [string, string][] { return [['Skin temperature', `${this.temp.toFixed(0)} K`], [this.what === 'chill' ? 'In the glass' : 'The bath', !this.open ? '–' : this.gas > 0.6 ? this.what === 'chill' ? 'Gas' : 'Boiling hard' : !this.cold ? this.what === 'chill' ? 'Spitting' : 'Boiling a little' : this.what === 'chill' ? 'Clear liquid' : 'Quiet'], ['Time', `${this.min.toFixed(0)} min`]]; }
  strip(): Strip { return { points: this.past, span: 30, low: 60, high: 300, name: 'Temperature, last half hour' }; }
  got(): Got { return { cold: this.cold, min: this.min, temp: this.temp }; }
}

/** Knocking on a bonded sandwich. Glued places ring, loose ones thud. Ground: 7 across, 4 down. */
export const PATCH = { wide: 7, tall: 4 }, CELLS = PATCH.wide * PATCH.tall;
/** Where the glue never took. A poor cure leaves more. */
export function hollows(luck: Luck, serial: number, extra: number): number[] {
  const count = Math.min(CELLS, 1 + Math.floor(luck(220 + serial * 40) * 3) + extra), out: number[] = []; for (let i = 0; out.length < count && i < 400; i++) { const c = Math.floor(luck(221 + serial * 40 + i) * CELLS); if (!out.includes(c)) out.push(c); } return out;
}
export class Tap implements Work {
  readonly kind = 'tap'; readonly knocked = new Set<number>(); readonly marked = new Set<number>(); last = -1; private heard = '';
  readonly ask = 'Knock on every square and listen. Good glue rings. A loose patch thuds. Mark each one that sounds dead.';
  constructor(private readonly bad: number[]) {}
  /** Pitch in hertz. A square beside a loose patch rings a little low, so go by the lowest. */
  knock(i: number): number { this.last = i; this.knocked.add(i); const x = i % PATCH.wide, y = Math.floor(i / PATCH.wide), near = Math.min(9, ...this.bad.map((b) => Math.abs((b % PATCH.wide) - x) + Math.abs(Math.floor(b / PATCH.wide) - y))), hz = near === 0 ? 210 : near === 1 ? 560 : 680 + ((i * 37) % 5) * 8; this.heard = `${hz} Hz`; return hz; }
  mark(): void { if (this.last < 0) return; if (!this.marked.delete(this.last)) this.marked.add(this.last); }
  rows(): [string, string][] { return [['Knocked on', `${this.knocked.size} of ${CELLS}`], ['Last knock', this.heard || '–'], ['Marked', String(this.marked.size)]]; }
  buttons(): [string, (() => void) | null, boolean][] { return [[this.marked.has(this.last) ? 'Rub out the mark' : 'Mark this one', this.last < 0 ? null : () => this.mark(), this.marked.has(this.last)]]; }
  map(): number[] { return [...this.marked]; }
  got(): Got { return { knocked: this.knocked.size }; }
}

/** Twelve springs from one box and eight cups round a ring. A load cell on the bench tells them apart. */
export const TRAY = 12, CUPS = 8;
/** How far the push is from the middle, as a part of the whole push. Opposite springs cancel if they match. */
export function lean(cups: number[], force: (i: number) => number): number { let x = 0, y = 0, all = 0; cups.forEach((s, c) => { if (s < 0) return; const f = force(s), a = (c / CUPS) * 2 * Math.PI; x += f * Math.cos(a); y += f * Math.sin(a); all += f; }); return all ? Math.hypot(x, y) / all : 0; }
/** What a careful person ends up with: springs that match go in opposite cups. */
export function matched(force: (i: number) => number, count = CUPS): number[] {
  const all = Array.from({ length: TRAY }, (_, i) => i).sort((a, b) => force(a) - force(b)), pairs: [number, number][] = [], used = new Set<number>(), gaps = all.slice(1).map((b, i) => [force(b) - force(all[i]), all[i], b] as const).sort((a, b) => a[0] - b[0]);
  for (const [, a, b] of gaps) if (pairs.length < count / 2 && !used.has(a) && !used.has(b)) { used.add(a).add(b); pairs.push([a, b]); }
  const cups = Array(CUPS).fill(-1) as number[], left = all.filter((i) => !used.has(i)); while (pairs.length < count / 2) pairs.push([left.shift()!, left.shift()!]); pairs.forEach(([a, b], i) => { const c = count === 4 ? i * 2 : i; cups[c] = a; cups[c + 4] = b; }); return cups;
}
export class Springs implements Work {
  readonly kind = 'springs'; readonly cups: number[] = Array(CUPS).fill(-1); cell = -1; readonly known = new Map<number, number>();
  readonly ask = 'Set a spring on the load cell to weigh its push. Then put springs in the cups. Springs in opposite cups should match, or the stage tips.';
  constructor(private readonly force: (i: number) => number) {}
  lift(i: number): void { const c = this.cups.indexOf(i); if (c >= 0) this.cups[c] = -1; if (this.cell === i) this.cell = -1; }
  weigh(i: number): boolean { if (this.cell >= 0 && this.cell !== i) return false; this.lift(i); this.cell = i; this.known.set(i, Math.round(this.force(i))); return true; }
  seat(i: number, cup: number): boolean { if (this.cups[cup] >= 0 && this.cups[cup] !== i) return false; this.lift(i); this.cups[cup] = i; return true; }
  rows(): [string, string][] { return [['Load cell', this.cell < 0 ? '–' : `Spring ${this.cell + 1}: ${this.known.get(this.cell)} N`], ['In the cups', `${this.cups.filter((c) => c >= 0).length} of ${CUPS}`], ['Weighed', `${this.known.size} of ${TRAY}`]]; }
  map(): number[] { return [...this.cups]; }
  got(): Got { return { known: this.known.size }; }
}

/** An engine on its gimbal, driven by the real servo: a gain, a top speed, a lag, a stop, and whichever wires are crossed. */
const LAG = 0.022;
export interface Servo { gain: number; slew: number; stop: number; /** The position sensor is backward. */ runaway: boolean; /** The command arrives with its sign swapped. */ flipped: boolean; stalls: boolean; off: number }
export class Steer implements Work {
  readonly kind = 'steer'; readonly want: [number, number] = [0, 0]; readonly at: [number, number]; private readonly rate: [number, number] = [0, 0]; private t = 0; most = 0; held = 0; private readonly past: [number, number, number][] = [];
  constructor(private readonly s: Servo, readonly ask: string) { this.at = [s.off, 0]; }
  /** Where the stick is, in degrees of swing asked for. First number: toward the DOWN mark. */
  stick(pitch: number, yaw: number): void { this.want[0] = clamp(pitch, -5, 5); this.want[1] = clamp(yaw, -5, 5); }
  tick(dt: number): void {
    const { s } = this; for (let left = dt; left > 1e-9; left -= 0.002) { const d = Math.min(0.002, left);
      for (const i of [0, 1]) { const to = i ? this.want[1] : (s.flipped ? -1 : 1) * this.want[0], error = (to - this.at[i]) * (!i && s.runaway ? -1 : 1), idle = !i && s.runaway && Math.abs(this.want[0]) < 0.05 && Math.abs(this.at[0]) < 0.6; const ask = idle || (s.stalls && Math.abs(this.at[i]) > 0.8 && error * this.at[i] > 0) ? 0 : clamp(s.gain * error, -s.slew, s.slew); this.rate[i] += (ask - this.rate[i]) * (d / LAG); this.at[i] += this.rate[i] * d; if (Math.abs(this.at[i]) >= s.stop) { this.at[i] = clamp(this.at[i], -s.stop, s.stop); this.rate[i] = 0; } } }
    this.t += dt; this.most = Math.max(this.most, Math.abs(this.want[0])); if (Math.abs(this.want[0]) > 3) this.held += dt; this.past.push([this.t, this.want[0], this.at[0]]); while (this.past.length && this.past[0][0] < this.t - 4) this.past.shift();
  }
  rows(): [string, string][] { return [['Stick, toward DOWN', `${this.want[0].toFixed(1)}°`], ['Stick, toward RIGHT', `${this.want[1].toFixed(1)}°`]]; }
  buttons(): [string, () => void, boolean][] { return [['Jump to +5°', () => this.stick(5, 0), this.want[0] === 5], ['Center', () => this.stick(0, 0), !this.want[0] && !this.want[1]]]; }
  /** The trace is the motor's own sensor. It cannot tell you which way is really down. */
  strip(): Strip { const from = Math.max(0, this.t - 4), sign = this.s.flipped !== this.s.runaway ? -1 : 1; return { points: this.past.map(([t, , a]) => [t - from, a * sign]), goal: this.past.map(([t, w]) => [t - from, w]), span: 4, low: -6, high: 6, name: 'Asked, and what the sensor says. 4 seconds' }; }
  got(): Got { return { moved: this.most, held: this.held }; }
}
