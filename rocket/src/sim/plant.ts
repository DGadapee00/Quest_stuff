import { HARMS, MODES, modeOf, type Harm, type Mode, type ModeId } from './modes';
import type { Fault } from './shop/process';

/**
 * The rocket as one machine, a fraction of a second at a time. Helium pushes the propellant to the pumps, the pumps feed
 * the engines, the methane cools the chamber on its way, and the steering holds the nose up. Everything here pulls on the
 * next thing, so one worn part shows up in five places. Ratios are 1 for a rocket built to the drawings. The shapes are
 * textbook (pump laws, chamber heating as pressure to the 0.8). The gains and time constants are our estimates.
 */
export interface Channel { id: ChannelId; name: string; unit: string; digits: number; system: string; /** What counts as a clear change, and how much the sensor wobbles. */ step: number; hiss: number }
const C = <T extends string>(id: T, name: string, unit: string, digits: number, system: string, step: number, hiss: number) => ({ id, name, unit, digits, system, step, hiss });
const LIST = [
  C('bottle', 'Helium bottles', 'psi', 0, 'Tanks', 130, 12), C('oxP', 'Oxygen tank', 'psi', 1, 'Tanks', 2, 0.15), C('fuP', 'Methane tank', 'psi', 1, 'Tanks', 2, 0.15), C('strain', 'Strain in the skin', '% of limit', 0, 'Tanks', 6, 0.7), C('nose', 'Push out on the nose', 'kPa', 1, 'Tanks', 2.2, 0.15), C('noseT', 'Nose skin', '°C', 0, 'Tanks', 14, 0.8), C('shock', 'Loudest knock', 'g', 1, 'Tanks', 1.6, 0.12), C('acc', 'Pull from the engines', 'g', 2, 'Tanks', 0.12, 0.01),
  C('left', 'Propellant left', '%', 1, 'Tanks', 1.5, 0.1), C('oxIn', 'Oxygen at the pump', 'psi', 1, 'Engine', 4, 0.3), C('fuIn', 'Methane at the pump', 'psi', 1, 'Engine', 4, 0.3), C('wO', 'Oxygen flow', '% of plan', 1, 'Engine', 3, 0.25), C('wF', 'Methane flow', '% of plan', 1, 'Engine', 3, 0.25), C('pc', 'Chamber pressure', 'bar', 1, 'Engine', 2.2, 0.2), C('ripple', 'Roughness in the chamber', '% of pressure', 1, 'Engine', 3, 0.2), C('wall', 'Throat wall', 'K', 0, 'Engine', 35, 3), C('side', 'Throat wall, far side', 'K', 0, 'Engine', 35, 3), C('sw', 'Oxygen valve switch', '1 is open', 0, 'Engine', 0.5, 0), C('bay', 'Engine bay air', '°C', 0, 'Engine', 14, 0.6),
  C('rpm', 'Pump speed', 'rpm', 0, 'Pump', 1500, 90), C('oxOut', 'Oxygen out of the pump', 'bar', 1, 'Pump', 3, 0.3), C('fuOut', 'Methane out of the pump', 'bar', 1, 'Pump', 4, 0.4), C('gasT', 'Gas into the turbine', 'K', 0, 'Pump', 35, 3), C('bear', 'Pump bearing', 'K', 0, 'Pump', 6, 0.5), C('vib', 'Pump shake', 'g', 1, 'Pump', 2.5, 0.25), C('seal', 'Seal drain', 'psi', 1, 'Pump', 4, 0.2),
  C('said', 'Tilt error, from the gyros', '°', 2, 'Steering', 1.2, 0.03), C('radar', 'Tilt error, from the ground', '°', 2, 'Steering', 1.5, 0.1), C('gim', 'Engine swing', '°', 2, 'Steering', 1, 0.03), C('gyro', 'Gyros apart by', '° a second', 2, 'Steering', 0.8, 0.02), C('bend', 'Body bending', 'mm', 1, 'Steering', 6, 0.3),
  C('volts', 'Main power', 'V', 1, 'Power', 1.2, 0.04), C('amps', 'Current', 'A', 0, 'Power', 14, 1), C('comp', 'Computers running', 'of 3', 0, 'Power', 0.5, 0), C('radio', 'Command radio margin', 'dB', 0, 'Power', 4, 0.4),
  C('gap', 'Gap between the stages', 'm', 2, 'Parting', 0.3, 0), C('open', 'Nose halves open', 'of 2', 0, 'Parting', 0.5, 0), C('beat', 'Satellite heartbeat', '1 is alive', 0, 'Parting', 0.5, 0),
] as const;
export type ChannelId = (typeof LIST)[number]['id'];
export const CHANNELS: readonly Channel[] = LIST;
export const channel = (id: ChannelId): Channel => CHANNELS.find((c) => c.id === id)!;
export type Reads = Record<ChannelId, number>;

/** One mistake, at work. */
export interface Active { f: Fault; mode: ModeId; m: Mode; /** Seconds until it lets go in an ordinary flight. */ after: number; /** What starts its clock. */ clock: 'pad' | 'start' | 'climb' | 'lit' | 'apart' | 'nose'; /** 0 is as made. 1 is gone. */ d: number }
/** These end a flight in their own time, not when a part lets go. */
export const SLOW: Partial<Record<ModeId, true>> = { mute: true, shut: true, heavy: true, dry: true, hung: true };
export function active(f: Fault, late = false): Active {
  const mode = modeOf(f) ?? 'shaken', soon = Math.max(0.3, f.after ?? (f.when === 'climb' ? 60 : 1)), clock = f.when === 'fill' ? 'pad' : f.when === 'staging' ? 'apart' : f.when === 'jettison' ? 'nose' : late ? 'lit' : f.when === 'ignition' ? 'start' : 'climb';
  return { f, mode, m: MODES[mode], after: clock === 'pad' ? 40 : clock === 'apart' ? 1.6 : soon, clock, d: 0 };
}

export interface World { t: number; /** Air pressure of the flow, Pa. */ q: number; /** Felt push, g. */ g: number; stage: 1 | 2; /** Propellant left, 0 to 1. */ level: number; burning: boolean; /** Seconds since these engines started. */ since: number; throttle: number; /** Propellant aboard, against full tanks. */ left: number; flying: boolean; apart: number; /** Seconds since stage 2 lit, or less than zero. */ lit: number; loading?: number; opened: boolean }
export interface Built { /** Oxygen to fuel, against the design. */ mix: number; /** Tank pressure held, psi. */ hold: number; relief: number; volts: number; swing: number; slew: number; lean: number; flow: number; /** Hottest wall, gas, K. */ wall: number; gas: number; ox: number; fuel: number; purge: number }
export const BOOK: Built = { mix: 1, hold: 44, relief: 48.5, volts: 28, swing: 5, slew: 12, lean: 1.2, flow: 1, wall: 760, gas: 1000, ox: 1, fuel: 1, purge: 1 };

const clamp = (v: number, lo: number, hi: number) => v < lo ? lo : v > hi ? hi : v, MR = 3.4, DO = 1.24, DF = 1.6, TAW = 3380;
/** Push of the air on the way up in an ordinary flight, and how much of it has built up by a given second. */
const usual = (t: number) => Math.exp(-(((t - 57) / 25) ** 2)); const soFar = (t: number): number => { let s = 0; for (let x = 0; x < t; x++) s += usual(x + 0.5); return Math.max(1, s); };
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };

export class Plant {
  bottle = 3150; oxP = 44; fuP = 44; n = 0; wO = 0; wF = 0; pc = 0; dO = 0; dF = 0; gas = 0; wall = 293; side = 293; bear = 100; bay = 20; th = 0; om = 0; de = 0; nose = 0; noseT = 20; vib = 0; ripple = 0; oxIn = 0; fuIn = 0; mr = 1; amps = 40; volts = 28; run = 0;
  readonly harm = Object.fromEntries(HARMS.map((k) => [k, 0])) as unknown as Harm; readonly air: Map<Active, number> = new Map(); beat = 1; shout = 0;
  constructor(readonly all: Active[], readonly b: Built) { this.oxP = this.fuP = b.hold; this.volts = b.volts; for (const a of all) if (a.m.load === 'air' && a.clock === 'climb' && a.after > 12 && a.after < 115) this.air.set(a, 1 / soFar(a.after)); }
  /** New engine, new tanks. The old ones are falling away. */
  next(): void { this.bottle = 3150; this.oxP = this.fuP = this.b.hold; this.n = this.wO = this.wF = this.pc = this.dO = this.dF = this.gas = 0; this.wall = this.side = 293; this.bear = 100; this.bay = 0; this.ripple = this.vib = 0; this.om = 0; this.de = 0; }
  /** How far along each one is, and what all of them do together. The first one to let go is returned. */
  private wear(w: World, dt: number): Active | null {
    const h = this.harm; for (const k of HARMS) h[k] = 0; let gone: Active | null = null;
    for (const a of this.all) {
      const going = a.clock === 'pad' ? w.loading !== undefined && w.loading > 20 : a.clock === 'start' ? w.since >= 0 && w.stage === 1 : a.clock === 'climb' ? w.flying && w.t >= 0 : a.clock === 'lit' ? w.lit >= 0 : a.clock === 'apart' ? w.apart >= 0 : w.opened; if (!going) { if (a.m.fx.early && a.clock === 'start' && w.stage === 1) h.early += a.m.fx.early; if (a.mode === 'heavy') h.mass += a.m.fx.mass!; continue; }
      const { load } = a.m, busy = w.burning ? 1 : 0.5, by = this.air.get(a), rate = by !== undefined ? (w.q / 39700) * by : clamp(load === 'spin' ? this.n ** 3 : load === 'push' ? this.pc : load === 'press' ? (this.oxP / this.b.hold) ** 2 : load === 'steer' ? 0.8 + Math.abs(this.de) * 0.25 : busy, 0.6, 2.2) / a.after;
      a.d += dt * (a.clock === 'pad' ? 1 / a.after : rate); const { shape, fx } = a.m, g = shape === 0 ? 1 : Math.min(1.2, a.d) ** shape; for (const k in fx) h[k as keyof Harm] += fx[k as keyof Harm]! * g;
      if (a.d >= 1) { if (a.mode === 'mute') this.beat = 0; if (!SLOW[a.mode] && (!gone || a.d > gone.d)) gone = a; }
    }
    return gone;
  }
  /** Push and flow, against a perfect engine at this moment. */
  get thrust(): number { return this.pc; }
  get flow(): number { return (this.wO * MR + this.wF) / (1 + MR); }
  /** Moves everything on. What let go, if something did. */
  tick(w: World, dt: number): Active | null {
    const { b, harm: h } = this, gone = this.wear(w, dt), steps = Math.max(1, Math.round(dt / 0.02)), e = dt / steps; this.run += dt; this.shout = Math.max(0, h.shock);
    // Helium into the tanks. It has to fill the room the propellant leaves, and it can only come so fast.
    const used = 1 - w.level, room = 0.05 + 0.95 * used, leaving = w.burning ? (w.stage === 1 ? 1 / 131 : 1 / 245) * w.throttle : 0, most = (b.hold / 131) * 3.2 * clamp(this.bottle / 500, 0, 1) * (1 - clamp(h.heStop, 0, 1)), set = b.hold + h.over; let gulped = 0;
    for (const side of ['oxP', 'fuP'] as const) { let p = this[side]; const out = leaving * (side === 'oxP' ? this.wO + h.oxLeak : this.wF + h.fuLeak), want = p * out + (set - p) * room * 4, he = clamp(want, 0, w.loading !== undefined ? 99 : most); p += ((he - p * out) / room) * dt - (side === 'oxP' ? h.oxTear : h.fuTear) * dt; if (p > b.relief && !h.over) p -= (p - b.relief) * Math.min(1, 6 * dt); this[side] = Math.max(0, p); gulped += he; }
    this.bottle = Math.max(0, this.bottle - (gulped / b.hold) * 1100 * dt - h.heLeak * dt);
    const lit = w.burning && w.since >= 0;
    for (let i = 0; i < steps; i++) {
      if (lit) this.engine(w, e); else { const off = Math.exp(-e * 6); this.n *= off; this.wO *= off; this.wF *= off; this.pc = this.pc * off; this.dO *= off; this.dF *= off; this.gas *= Math.exp(-e); this.oxIn = this.oxP + 8 * w.g * w.level; this.fuIn = this.fuP + 3 * w.g * w.level; this.wall += (293 - this.wall) * e; this.side += (293 - this.side) * e; if (h.early && w.since < 0) this.pc = h.early / 65; }
      if (w.flying) this.steer(w, e, i);
    }
    this.bear += ((lit ? 100 + 14 * this.n * this.n : 98) + h.bear + 30 * h.rub - this.bear) * Math.min(1, dt * 1.2); this.bay += ((lit ? 34 : w.stage === 1 ? 18 : 0) + h.bay - this.bay) * Math.min(1, dt * 0.6);
    const shy = clamp((0.86 - this.n) * 0, 0, 1); this.vib = 5 * this.n * this.n + h.vib * Math.max(0.3, this.n * this.n) + this.ripple * 0.08 + shy;
    // The nose breathes out through its vents as the air outside thins. Its skin heats with the cube of speed, near enough.
    this.nose += (1.6 * (w.q / 39700) + h.nose - this.nose) * Math.min(1, dt * 2); this.noseT += ((w.stage === 1 ? 20 + 78 * clamp((w.t - 35) / 45, 0, 1) : 88) + h.noseT - this.noseT) * Math.min(1, dt * 0.15);
    this.volts = b.volts - h.volts - this.amps * 0.004; return gone;
  }
  private engine(w: World, e: number): void {
    const { b, harm: h } = this, soak = 1 - clamp(h.gasIn, 0, 0.97), ob = 1 / (1 - clamp(h.oxBlock, 0, 0.95)) ** 2, fb = 1 / (1 - clamp(h.fuBlock, 0, 0.95)) ** 2, dry = w.level <= 0.002 ? 0.2 : 1;
    this.oxIn = this.oxP + 8 * w.g * w.level - 4 * (this.wO + h.oxLeak) ** 2 * ob - 14 * h.oxLeak; this.fuIn = this.fuP + 3 * w.g * w.level - 6 * (this.wF + h.fuLeak) ** 2 * fb - 14 * h.fuLeak;
    // Below this much pressure over its boiling point, a pump stops pumping. Boiling is at 14.7 psi.
    const headO = clamp((this.oxIn - 14.7) / 13, 0.12, 1) * soak * dry, headF = clamp((this.fuIn - 14.7) / 9, 0.12, 1) * soak * dry, n2 = this.n * this.n;
    this.dO = DO * n2 * headO; this.dF = DF * n2 * headF;
    const shut = 1 - clamp(h.valve, 0, 1), rO = (DO - 1) / Math.max(1e-3, shut) ** 2, rF = (DF - 1) * (1 + (fb - 1) * 0.35), toO = Math.sqrt(Math.max(0, this.dO - this.pc) / rO) * (1 - 0.6 * h.oxLeak) * (shut > 0 ? 1 : 0), toF = Math.sqrt(Math.max(0, this.dF - this.pc) / rF) * (1 - h.fuLeak), k = Math.min(1, e * 18); this.wO += (toO - this.wO) * k; this.wF += (toF - this.wF) * k;
    const flow = (this.wO * MR + this.wF) / (1 + MR); this.mr = (this.wO / Math.max(0.05, this.wF)) * b.mix; const off = this.mr - 1, good = clamp(1 - 0.35 * off * off - (Math.abs(off) > 0.9 ? 0.5 : 0), 0.1, 1); this.pc += (flow * good - this.pc) * Math.min(1, e * 22); if (h.spike) this.pc += (h.spike / 65) * e * 4;
    const hot = (this.dO / DO) / Math.max(0.1, this.dF / DF); this.gas += (b.gas * clamp(1 + 0.45 * (hot - 1), 0.5, 1.9) + h.gasT - this.gas) * Math.min(1, e * 8);
    // The turbine turns the pumps. Less liquid to lift, and it runs away.
    const drive = ((this.dO / DO + this.dF / DF) / 2) ** 0.6 * Math.sqrt(Math.max(0.2, this.gas / b.gas)) * (1 - clamp(h.power, 0, 0.95)) + Math.max(0, 1 - w.since) * 0.75, lift = 0.6 * this.wO * (this.dO / DO) + 0.4 * this.wF * (this.dF / DF) + (h.rub + 0.0) * this.n; this.n = clamp(this.n + ((drive - lift) / Math.max(0.35, this.n)) * e * 2.2, 0, 1.45);
    // Heat into the throat goes with pressure to the 0.8. The methane has to carry it off.
    const s = 0.176 * (Math.max(0.01, this.pc) / Math.max(0.12, this.wF)) ** 0.8, aim = 300 + (TAW + 260 * clamp(off, -1, 0.4) - 300) * (s / (1 + s)) * clamp(this.pc * 3, 0, 1) + (b.wall - BOOK.wall); const kw = Math.min(1, e * 5); this.wall += (aim + h.wall - this.wall) * kw; this.side += (aim + h.wall + h.side - this.side) * kw;
    this.ripple += (1.4 + h.ripple + 22 * (1 - soak) + 14 * clamp(1 - headO, 0, 1) - this.ripple) * Math.min(1, e * 6);
  }
  private steer(w: World, e: number, i: number): void {
    const { b, harm: h } = this, air = w.q / 39700, t = this.run + i * e, bite = w.stage === 1 ? 5.4 : 3, weak = clamp(h.limp, 0, 1), gust = b.lean * air * (0.75 * Math.sin(t * 0.61 + 1) + 0.6 * Math.sin(t * 1.37)) * 5, wag = h.slosh * Math.sin(t * 3.1) * 2.5, ring = h.bend * 0.09 * Math.sin(t * 24);
    const seen = this.th + h.aim, rate = this.om + h.noise * hash(Math.round(t * 50)) + ring, sign = 1 - 2 * clamp(h.flip, 0, 1), cmd = clamp(-(1.5 * seen + 1.1 * rate) * sign, -b.swing, b.swing), far = b.swing * (1 - weak * 0.97), move = b.slew * (1 - weak * 0.9) * e, before = this.de;
    this.de = clamp(this.de + clamp((cmd - this.de) * Math.min(1, e * 14), -move, move), -far, far); if (!w.burning) this.de *= 0.9;
    this.om += (1.35 * air * this.th + bite * this.de * (w.burning ? Math.max(0.05, this.pc) : 0) + gust + wag + (h.flip ? 0.3 : 0)) * e; if (w.stage === 2) this.om *= Math.exp(-e * 0.4); this.th = clamp(this.th + this.om * e, -180, 180);
    this.amps += (38 + (Math.abs(this.de - before) / e) * 2.2 + Math.abs(this.de) * 2 + h.amps - this.amps) * Math.min(1, e * 4);
  }
  /** It has turned too far across the wind to stay in one piece. */
  turned(w: World): boolean { return w.stage === 1 && Math.abs(this.th) > (w.q > 4000 ? 24 : 70); }
  read(w: World): Reads {
    const { harm: h } = this, thr = w.throttle, r = Math.sqrt(thr), dead = this.volts < 19, down = dead ? 0 : Math.max(0, 3 - Math.round(h.down)), air = w.q / 39700, bend = 1.2 + 7 * air + h.bend, late = w.apart < 0 ? 0 : this.all.some((a) => a.clock === 'apart' && a.mode === 'hung') ? 0.01 : this.all.some((a) => a.clock === 'apart' && a.mode === 'hit') ? Math.max(0.04, 0.5 * Math.sin(Math.min(3.14, w.apart * 1.9))) : 1.35 * w.apart + 0.6 * w.apart ** 2;
    return {
      left: w.left * 100, bottle: this.bottle, oxP: this.oxP, fuP: this.fuP, strain: 12 + 34 * air + 5 * w.g + 26 * clamp(1 - this.oxP / this.b.hold, 0, 1) + h.strain + Math.abs(this.th) * 6 * air + h.bend * 0.2, nose: this.nose, noseT: this.noseT, shock: 0.6 + 1.2 * this.pc + h.shock, acc: w.g,
      oxIn: this.oxIn, fuIn: this.fuIn, wO: this.wO * 100 * thr, wF: (this.wF * 100 * thr) / Math.max(0.5, this.b.mix), pc: this.pc * 65 * thr, ripple: this.ripple, wall: this.wall, side: this.side, sw: w.burning && (h.valve < 0.04 || h.lies > 0) ? 1 : 0, bay: this.bay,
      rpm: this.n * 45000 * r, oxOut: this.dO * 65 * thr * this.b.ox, fuOut: this.dF * 65 * thr * this.b.fuel, gasT: Math.max(293, this.gas), bear: this.bear, vib: this.vib * thr, seal: 2 + 3 * this.n + h.purge * Math.max(0.2, this.n),
      said: this.th + h.aim, radar: this.th, gim: this.de, gyro: 0.03 + h.gyro, bend, volts: Math.max(0, this.volts), amps: dead ? 0 : Math.max(0, this.amps), comp: down, radio: 14 - h.radio, gap: Math.min(late, 60), open: w.opened && !this.all.some((a) => a.mode === 'shut') ? 2 : 0, beat: this.beat,
    };
  }
}

/** What the ground heard. Close together at the start and at the end, where it matters. */
export interface Trace { t: number[]; v: Record<ChannelId, number[]> }
export class Recorder {
  private readonly rows: { t: number; r: Reads }[] = []; private last = -1e9;
  add(t: number, r: () => Reads): void { if (t - this.last < 0.0999) return; this.last = t; this.rows.push({ t, r: r() }); }
  /** At most a couple of hundred moments, so a case can be kept. `at` asks for certain times instead. */
  done(at?: number[]): Trace {
    const { rows } = this, v = Object.fromEntries(CHANNELS.map((c) => [c.id, [] as number[]])) as Trace['v'], out: number[] = []; if (!rows.length) return { t: out, v };
    const put = (i: number, t: number) => { out.push(+t.toFixed(2)); for (const c of CHANNELS) v[c.id].push(+rows[i].r[c.id].toFixed(c.digits + 1)); };
    if (at) { let i = 0; for (const t of at) { while (i < rows.length - 1 && rows[i + 1].t <= t + 0.051) i++; put(i, t); } return { t: out, v }; }
    const end = rows[rows.length - 1].t, start = rows[0].t; let next = -1e9;
    rows.forEach(({ t }, i) => { if (t + 1e-6 < next && i < rows.length - 1) return; put(i, t); next = t + (end - t < 12 ? 0.1 : end - t < 40 ? 0.5 : t - start < 14 ? 0.5 : Math.max(1, (end - start) / 120)); }); return { t: out, v };
  }
}
