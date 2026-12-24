import type { ModeId } from '../modes';
import type { Fault } from '../shop/process';
import { luck } from '../shop/process';
import { article, inletNeed, zeroOf, type Article, type Data, type TestId } from './articles';
import { VALVES, fitted } from './pid';
import { signOf } from './post';
import { AIR, CH4, LOX, RATED, type Truth } from './truth';

/**
 * One day on the stand. You line up the valves, chill the lines, set the red lines and the clock, and press the button once.
 * Everything that happens after that was decided before it.
 */
export interface Side { /** Run tank, kg, and its size. */ level: number; size: number; /** Gauge pressure, bar. */ p: number; /** Line, K. */ line: number; /** Part of the line that is still air. */ air: number; /** Metal behind the line gauge, K: the pump, or whatever hangs there. It lags. */ metal: number; /** The bottom of the run tank, K. */ skin: number; /** Seconds of filling too fast onto warm metal. */ rush: number; /** Seconds of a line bled too hard while warm. */ slam: number; torn?: boolean }
/** Valves that can be opened part way. 0.3 is a slow, safe start. */
export const THROTTLED = ['ROV-106', 'ROV-206', 'ROV-105', 'ROV-205', 'SOV-301', 'SOV-302'], EASY = 0.3;
/** Seconds of stand time in the price, and what a minute past that costs, in thousands. Our guess. */
export const WINDOW = 600, LATE = 4;
export interface Note { t: number; text: string; bad: boolean }
export interface Outcome { secs: number; cut?: string; wreck?: { head: string; step: string; why: string; /** What kind of failure it was, if it had to be worked out. */ mode?: ModeId; /** The needle that ran away. */ tag: string }; /** What was recorded, kept only when it broke. */ tape?: Record<string, [number, number][]>; /** Something found that was not yet a wreck. */ found?: { head: string; step: string; why: string }; bill: number; data: Data; ran: boolean }
interface Trouble { at: number; tag: string; rate: number; head: string; step: string; why: string; fast?: boolean; moves: Record<string, number>; mode?: ModeId }
const BOIL = { lox: 90.2, fuel: 111.7 }, SEAL = 1.5;
const has = (words: RegExp, f: { head: string; why: string }) => words.test(`${f.head} ${f.why}`);

export class TestDay {
  readonly a: Article; t = 0; /** People are out at the stand. */ open = true;
  readonly valves: Record<string, boolean> = {}; /** How far the ones that throttle stand open, 0 to 1. */ readonly pos: Record<string, number> = {}; /** The packing that will let go when it gets cold. */ private weak = ''; /** It is leaking now. */ private weeps = false; private late = 0; readonly lox: Side; readonly fuel: Side; spin = 200; nitrogen = 150; cloud = 0;
  /** What you decide. */
  readonly set = { loxP: 0, fuelP: 0, secs: 5, lead: 0, spark: 0 }; readonly red: Record<string, number> = {};
  /** Seconds from ignition once the clock runs. Null before and after. */ T: number | null = null; out: Outcome | null = null;
  readonly log: Note[] = []; readonly now: Record<string, number> = {}; readonly trace: Record<string, [number, number][]> = {};
  private readonly zero: Record<string, number> = {}; private over = 0; private cutAt = Infinity; private cutBy = ''; private last = 0; private troubles: Trouble[] = []; private sum: Record<string, [number, number]> = {}; private dry = 0; private wreck?: Outcome['wreck']; private bill = 0; private spun = false; private lit = false; private bang = 0;
  constructor(id: TestId, readonly truth: Truth, private readonly faults: Fault[], private readonly seed: number, private readonly names: (id: string) => string = (x) => x) {
    const a = this.a = article(id), kg = (f: number) => Math.max(20, f * a.secs * 1.5), k = id === 'stage' ? 9 : id === 'igniter' ? 0.002 : id === 'oxpump' || id === 'fuelpump' ? 0.8 : 1;
    const tank = id === 'tank'; this.lox = { level: 0, size: tank ? 5200 : kg(truth.lox * k), p: 0, line: 293, air: 1, metal: 293, skin: 293, rush: 0, slam: 0 }; this.fuel = { level: 0, size: kg(truth.fuel * k), p: 0, line: 293, air: 1, metal: 293, skin: 293, rush: 0, slam: 0 };
    for (const v of VALVES) if (fitted(v.tag, a.uses)) this.valves[v.tag] = false; a.channels.forEach((c, i) => { this.zero[c.tag] = zeroOf(c, seed, i); this.trace[c.tag] = []; if (c.breaks) this.red[c.tag] = +(c.breaks * 1.1).toPrecision(3); });
    this.set.loxP = this.set.fuelP = 0.5; for (const tag of THROTTLED) this.pos[tag] = EASY; const l = luck(seed, 91); this.weak = l < 0.22 ? 'HV-101' : l < 0.44 ? 'HV-201' : ''; if (!(this.weak in this.valves)) this.weak = '';
  }
  get running(): boolean { return this.T !== null; }
  private side(tag: string): Side { return /^\D+2|802/.test(tag) ? this.fuel : this.lox; }
  private say(text: string, bad = false): void { this.log.push({ t: this.T ?? this.t, text, bad }); }
  /** Move a valve. The answer is why not, or null. */
  turn(tag: string, atStand = false): string | null {
    const v = VALVES.find((q) => q.tag === tag); if (!v || !(tag in this.valves)) return 'That line is capped for this test.'; if (this.running) return 'The sequencer has it now.'; if (v.kind === 'auto') return 'The sequencer works that one.'; if (v.kind === 'relief') return 'It opens by itself at 7 bar.';
    if (v.kind === 'hand') { if (!atStand) return 'That one is turned by hand, out at the stand.'; if (!this.open) return 'The area is clear. Nobody is out there.'; }
    else if (this.open && /^(ROV-[12]06|PCV)/.test(tag)) return 'People are still out there. Clear the area first.';
    this.valves[tag] = !this.valves[tag]; if (tag === 'BV-501' && this.valves[tag] && this.cloud > 0.35) { this.cloud = 0; this.bill += 400; this.say('The pilot lit a cloud of methane. It took the windows and two cable trays.', true); this.bang = 1; }
    this.say(`${tag} ${this.valves[tag] ? 'open' : 'shut'}.`); return null;
  }
  /** Set a throttling valve part way. Moving it off the seat opens it, closing it shuts it. */
  throttle(tag: string, at: number): string | null {
    const v = Math.max(0, Math.min(1, at)), want = v > 0.03; if (!(tag in this.valves) || !(tag in this.pos)) return 'That line is capped for this test.'; if (want !== this.valves[tag]) { const no = this.turn(tag); if (no) return no; } else if (this.running) return 'The sequencer has it now.'; if (want) this.pos[tag] = v; return null;
  }
  /** What comes out of the bleed. The line gauge can be cold long before the pump behind it is. */
  bleed(side: 'lox' | 'fuel'): 'shut' | 'gas' | 'spitting' | 'liquid' { const s = this[side], n = side === 'lox' ? '1' : '2'; return !this.valves[`HV-${n}01`] || !this.valves[`ROV-${n}05`] || s.level < 0.5 ? 'shut' : s.line > BOIL[side] + 25 ? 'gas' : s.metal > BOIL[side] + 14 ? 'spitting' : 'liquid'; }
  /** Which hand valve is dripping, for someone standing in front of it. */
  get drips(): string { return this.weeps ? this.weak : ''; }
  /** A quarter turn on the packing nut, at the stand. */
  snug(tag: string): string { if (!this.open) return 'Nobody is out there.'; if (this.drips !== tag) return `${tag} is dry. Leave the nut alone.`; this.weeps = false; this.weak = ''; this.say(`Packing nut on ${tag} taken up a quarter turn, cold.`); return 'A quarter turn, and it stopped.'; }
  /** Range time used, in seconds. */
  get clock(): number { return this.t; }
  clear(): string | null {
    if (this.running) return 'Not now.'; if (!this.open && Math.max(this.lox.p, this.fuel.p) > SEAL) return 'A tank out there is above 1.5 bar. Vent it before anyone walks in.';
    this.open = !this.open; this.say(this.open ? 'All clear. The crew is walking back out.' : 'Horn. Heads counted. The area is clear.'); return null;
  }
  /** Take the last bang, for the noise and the flash. */
  get shock(): number { const b = this.bang; this.bang = 0; return b; }

  start(): string | null {
    if (this.running || this.out) return 'It has been run.'; if (this.open) return 'People are still out there.'; if (this.set.secs <= 0) return 'Set how long it should run.';
    this.T = -6; this.say('Sequencer has control.'); return null;
  }
  /** The big red button. */
  stop(): void { if (this.T !== null && this.T >= 0 && this.cutAt === Infinity) { this.cutAt = this.T; this.cutBy = 'You'; this.say('Cut by hand.', true); } else if (this.T !== null && this.T < 0) { this.T = null; this.say('Hold. The clock is back to the start.'); } }

  tick(dt: number): void { for (let left = dt; left > 1e-9; left -= 0.02) this.run(Math.min(0.02, left)); }
  private tank(s: Side, side: 'lox' | 'fuel', dt: number): void {
    const n = side === 'lox' ? '1' : '2', on = (tag: string) => !!this.valves[tag], vent = on(`ROV-${n}02`), want = side === 'lox' ? this.set.loxP : this.set.fuelP;
    if (on(`ROV-${n}06`) && !this.running) { if (s.p < 2.5) { const rate = this.pos[`ROV-${n}06`] / EASY; s.level = Math.min(s.size, s.level + (s.size / 28) * rate * dt); s.p += (vent ? 0.02 : 0.16) * rate * dt;
        // Liquid thrown onto warm steel flashes, and the cold side of the plate pulls on the warm side.
        if (rate > 1.8 && s.skin > 170) { s.p += 0.5 * rate * dt; s.rush += dt; if (s.rush > 2 && !s.torn) { s.torn = true; this.bill += 180; this.say(`The ${side === 'lox' ? 'oxygen' : 'methane'} run tank rang like a bell. It was filled hard while it was warm, and a weld in it has to be repaired.`, true); this.bang = 0.5; } } } } if (s.level > s.size * 0.01) s.skin += (BOIL[side] - s.skin) * dt / 9; else if (!this.running) s.skin += (293 - s.skin) * dt / 300;
    if (on(`PCV-${n}04`) && s.p < want) s.p = Math.min(want, s.p + 0.45 * dt); if (s.level > 0) s.p += 0.012 * dt; if (vent) s.p = Math.max(0, s.p - (0.25 + s.p * 0.5) * dt);
    if (s.p > 7) { s.p = 6.4; this.say(`PSV-${n}03 popped. The ${side === 'lox' ? 'oxygen' : 'methane'} tank was over 7 bar.`, true); }
    const wet = on(`HV-${n}01`) && s.level > 0.5, bleed = on(`ROV-${n}05`); if (wet && bleed && !this.running) { const wide = this.pos[`ROV-${n}05`] / EASY; if (wide > 1.8 && s.line > 160) { if (!s.slam) this.say(`The ${side === 'lox' ? 'oxygen' : 'methane'} line jumped on its hangers.`, true); s.slam += dt; } s.line += (BOIL[side] + 1 - s.line) * dt * Math.min(2.4, wide) / 7; s.metal += (s.line - s.metal) * dt * Math.min(1.6, Math.sqrt(wide)) / 11; s.level = Math.max(0, s.level - s.size * 0.0011 * wide * dt); } else if (!this.running) { s.line += (293 - s.line) * dt / (wet ? 420 : 90); s.metal += (Math.max(s.line, 293) - s.metal) * dt / 500; }
    if (wet && s.line < 150 && this.weak === `HV-${n}01`) this.weeps = true; const drip = this.weeps && wet && this.weak === `HV-${n}01`; if (drip) s.level = Math.max(0, s.level - s.size * 0.0007 * dt);
    const purge = on(side === 'lox' ? 'SOV-301' : 'SOV-302') && on('HV-303') && this.nitrogen > 5; if (purge) { const flow = this.pos[side === 'lox' ? 'SOV-301' : 'SOV-302'] / EASY; s.air *= Math.exp(-dt * flow / 5); this.nitrogen -= 0.05 * flow * flow * dt; } else if (wet && bleed) s.air *= Math.exp(-dt / 40);
    if (side === 'fuel') { const lit = on('BV-501'), loose = !lit && ((vent && (s.p > 0.05 || s.level > 0.5)) || (wet && bleed)); this.cloud = Math.max(0, Math.min(1, this.cloud + (loose ? 0.06 : drip ? (this.cloud < 0.55 ? 0.012 : 0) : -0.02) * dt)); }
  }
  private run(dt: number): void {
    this.t += dt; const { a } = this; if (a.uses.lox) this.tank(this.lox, 'lox', dt); if (a.uses.fuel) this.tank(this.fuel, 'fuel', dt);
    if (this.T === null && !this.out && this.t > WINDOW + this.late * 60) { if (!this.late++) this.say(`The range is ours for ${WINDOW / 60} minutes, and they are gone. Every minute now costs ${LATE} thousand.`, true); this.bill += LATE; }
    const on = (tag: string) => !!this.valves[tag];
    this.now['PT-103'] = this.lox.p; this.now['LT-102'] = this.lox.level; this.now['TT-113'] = this.lox.line; this.now['AT-311'] = this.lox.air * 100; this.now['PT-203'] = this.fuel.p; this.now['LT-202'] = this.fuel.level; this.now['TT-213'] = this.fuel.line; this.now['AT-312'] = this.fuel.air * 100; this.now['PT-303'] = on('HV-303') ? this.nitrogen : 0; this.now['PT-403'] = on('HV-402') ? this.spin : 0; this.now['GD-510'] = this.cloud * 100; this.now['FT-600'] = on('HV-602') && on('ROV-601') ? 1 : 0;
    if (this.T === null) { for (const c of a.channels) if (!(c.tag in this.now) || !['PT-103'].includes(c.tag)) if (!this.out) this.now[c.tag] = this.zero[c.tag] + this.rest(c.tag); return; }
    const before = this.T; this.T += dt; if (before < 0 && this.T >= 0) this.light(); if (this.T >= 0) this.burn(dt);
  }
  private rest(tag: string): number { return tag === 'TT-706' || tag === 'TT-806' || tag === 'TT-807' ? 293 : tag === 'TT-822' && this.T !== null ? this.a.channels.find((c) => c.tag === tag)!.real(this.truth) : tag === 'TT-822' ? (this.a.uses.lox ? this.lox.line : this.fuel.line) : 0; }
  private hurt(at: number, tag: string, rate: number, step: string, head: string, why: string, fast = false): void {
    const s = signOf(this.a, { head, why }, tag), size = (t: string) => { const c = this.a.channels.find((q) => q.tag === t); if (!c?.breaks) return 1; const v = Math.max(1, Math.abs(c.real(this.truth))); return Math.log(1 + Math.max(0.1, c.breaks - v) / (0.06 * v)); };
    this.troubles.push({ at, tag: s.tag, rate: rate * size(s.tag) / size(tag), step, head, why, fast, moves: s.moves, mode: s.mode });
  }
  /** T zero. Whatever you left undone is now part of the test. */
  private light(): void {
    const { a, set } = this, u = a.uses, on = (tag: string) => !!this.valves[tag], hot = a.channels.find((c) => /^TT-(70|80)6/.test(c.tag))?.tag, shake = a.channels.find((c) => c.tag === 'VT-821')?.tag ?? hot ?? 'AE-843', quick = a.channels.find((c) => c.tag === 'ST-820')?.tag ?? shake, stand = 'Line-up';
    if (u.spin && !on('HV-402')) { this.say('The spin gas bottles are shut. Nothing turned.', true); this.finish(0); return; }
    if (u.lox && a.id !== 'tank' && (!on('HV-101') || this.lox.level < 0.5)) { this.say('No oxygen reached it.', true); this.finish(0); return; } if (u.fuel && (!on('HV-201') || this.fuel.level < 0.5)) { this.say('No methane reached it.', true); this.finish(0); return; }
    this.spun = !!u.spin; this.lit = !!u.fire; this.say(u.fire ? 'Ignition.' : a.id === 'tank' ? 'Jacks loading.' : 'Spin gas on.');
    if (a.id === 'tank') { if (this.lox.level < this.lox.size * 0.9) this.say('The tank is not full. The metal above the liquid is warm.', true); if (this.lox.p > 0.15) this.say('There is gas pressure in it. It is holding the wall up.', true); }
    else {
      if (u.lox && a.id !== 'igniter' && this.lox.line > 110) this.hurt(0.35, quick, 9, stand, 'The oxygen pump swallowed gas and ran away', `The oxygen line was at ${this.lox.line.toFixed(0)} K. Liquid boiled in it and the pump lost its load.`);
      if (u.fuel && a.id !== 'igniter' && this.fuel.line > 135) this.hurt(0.4, quick, 8, stand, 'The methane pump swallowed gas and ran away', `The methane line was at ${this.fuel.line.toFixed(0)} K.`);
      for (const [side, hot2, what] of [['lox', 118, 'oxygen'], ['fuel', 142, 'methane']] as const) { const s = this[side]; if (!u[side] || a.id === 'igniter') continue; if (s.line <= (side === 'lox' ? 110 : 135) && s.metal > hot2) this.hurt(0.5, quick, 7, stand, `The ${what} pump swallowed gas and ran away`, `The line gauge was cold, but the pump behind it was still at ${s.metal.toFixed(0)} K. The bleed was shut before clear liquid came out.`); if (s.slam > 1.5) this.hurt(0.9, shake, 6, stand, side === 'lox' ? 'Oxygen leaked at a flange' : 'Methane leaked and caught fire', `The ${what} line had been chilled with its bleed wide open. The hammering loosened a flange.`); }
      if (u.fire && this.weeps && this.weak === 'HV-201' && this.cloud > 0.2) this.hurt(0.05, shake, 30, stand, 'Methane leaked and caught fire', 'The packing on HV-201 had shrunk in the cold and was dripping. The gas gauge had been climbing with every vent shut.', true);
      if (u.fire && this.fuel.air > 0.06) this.hurt(0.05, shake, 60, stand, 'The methane line blew open', `There was still ${(this.fuel.air * 100).toFixed(0)}% air in it when it was lit.`, true); if (u.lox && this.lox.air > 0.12) this.hurt(0.3, shake, 5, stand, 'Ice jammed the oxygen valve', 'The line was full of damp air when the cold liquid reached it.');
      if (u.fire && a.id !== 'igniter') { if (set.lead < 100) this.hurt(0.1, hot ?? shake, 22, 'Sequencer', 'The turbine burned', `Methane had ${set.lead < 0 ? 'no' : `only ${set.lead} ms`} head start. For a moment it ran on nearly pure oxygen.`, set.lead < 40); if (set.lead > 320) this.hurt(0.05, shake, 45, 'Sequencer', 'Hard start', `Methane pooled for ${set.lead} ms before there was oxygen to burn it with.`, true); }
      if (u.fire && set.spark < 200) this.hurt(0.08, shake, 40, 'Sequencer', 'Hard start', `The spark came only ${set.spark} ms ahead. Propellant was already waiting.`, true);
      if (u.water && a.uses.fire && this.now['FT-600'] < 0.5) this.dry = a.id === 'stage' ? 3 : 7;
    }
    for (const f of this.faults) { const late = f.after ?? 1; if (f.when === 'staging' || f.when === 'jettison') continue; const fire = has(/explod|burst|blew|fire|snapped|whipped/i, f); this.hurt(Math.max(0.6, late), f.when === 'ignition' && has(/melt|burn/i, f) ? hot ?? shake : shake, fire ? 14 : 1.1, f.step, f.head, `${this.names(f.part)}. ${f.why}`, fire); }
  }
  private burn(dt: number): void {
    const { a, truth: q } = this, T = this.T!, on = (tag: string) => !!this.valves[tag], stopping = T >= Math.min(this.cutAt, this.set.secs), up = stopping ? 0 : 1 - Math.exp(-T / (a.id === 'tank' ? 4 : 0.5)), k = a.id === 'stage' ? 9 : a.id === 'igniter' ? 0.002 : a.speed && a.speed < RATED ? 0.8 : 1;
    // The tanks empty, and lose pressure as they do unless the regulator keeps up.
    let starve = 0; if (a.id !== 'tank' && !stopping) for (const [s, side, flow, n] of [[this.lox, 'lox', q.lox, '1'], [this.fuel, 'fuel', q.fuel, '2']] as const) { if (!a.uses[side]) continue; s.level = Math.max(0, s.level - flow * k * up * dt); s.p = Math.max(0, s.p - (on(`PCV-${n}04`) ? 0.1 : 0.55) * (flow * k * up * dt / s.size) * (1 + s.p) * 4); const need = a.suction?.[side]; if (need) { const inlet = s.p - inletNeed(side, need); if (inlet < 0) starve = Math.max(starve, Math.min(1, -inlet / 0.8 + 0.15)); } if (s.level <= 0 && !this.troubles.some((x) => x.step === 'Run tank')) this.hurt(T, a.channels.some((c) => c.tag === 'ST-820') ? 'ST-820' : 'PT-705', 7, 'Run tank', 'A pump ran dry and overspeeded', `The ${side === 'lox' ? 'oxygen' : 'methane'} tank was empty ${T.toFixed(1)} s in.`); }
    if (starve && !this.troubles.some((x) => x.step === 'Tank pressure')) this.hurt(T + 1.5, 'VT-821', 0.7 + 2 * starve, 'Tank pressure', 'The pump blades were eaten away', 'The inlet pressure was too low. The liquid boiled on the blades, and the bubbles hammered them.');
    const values: Record<string, number> = {}; a.channels.forEach((c, i) => {
      const rest = this.rest(c.tag), steady = c.tag === 'PT-114' ? this.lox.p + AIR / 1e5 + (LOX * 9.807 * 3) / 1e5 - 0.4 : c.tag === 'PT-214' ? this.fuel.p + AIR / 1e5 + (CH4 * 9.807 * 3) / 1e5 - 0.3 : c.tag === 'PT-103' ? this.lox.p : c.real(q); let v = rest + (steady - rest) * (c.tag === 'PT-103' || c.tag.endsWith('14') ? 1 : up);
      if (c.tag === 'TT-806' && !stopping) v *= 1 + 0.06 * Math.exp(-(((T - 0.7) / 0.4) ** 2)); if (starve && /^PT-81/.test(c.tag)) v *= 1 - 0.25 * starve;
      for (const x of this.troubles) if (x.tag === c.tag && T >= x.at) v += Math.max(Math.abs(steady), 1) * 0.06 * (Math.exp(Math.min(9, x.rate * (Math.min(T, this.cutAt + 0.15) - x.at))) - 1) * (stopping ? Math.exp(-(T - Math.min(this.cutAt, this.set.secs)) * 3) : 1);
      for (const x of this.troubles) if (x.moves[c.tag] && T >= x.at) { const m = a.channels.find((q) => q.tag === x.tag), top = m?.breaks ? Math.log(1 + (m.breaks - Math.max(1, Math.abs(m.real(q)))) / (0.06 * Math.max(1, Math.abs(m.real(q))))) : 4, far = Math.min(1, (x.rate * (Math.min(T, this.cutAt + 0.15) - x.at)) / Math.max(0.5, top)); v += steady * x.moves[c.tag] * far * (stopping ? up : 1); }
      const n = (c.noise ?? 0.003) * Math.abs(steady) * up; v += n * (luck(this.seed + i * 17, Math.round(T * 50)) - 0.5) * 2; if (/^PT-81[12]/.test(c.tag) && a.speed && a.speed < RATED) v += values[c.tag === 'PT-811' ? 'PT-114' : 'PT-214']; values[c.tag] = v; this.now[c.tag] = v + this.zero[c.tag];
    });
    if (T - this.last >= 0.1 || T < 0.05) { this.last = T; for (const c of a.channels) this.trace[c.tag].push([T, this.now[c.tag]]); }
    // The average comes from the last two thirds, once it has settled.
    if (!stopping && T > Math.max(1.5, Math.min(this.set.secs, a.secs) * 0.35)) for (const c of a.channels) { const m = this.sum[c.tag] ??= [0, 0]; m[0] += this.now[c.tag]; m[1]++; }
    if (this.dry && T > this.dry && !stopping) { this.dry = 0; const cost = a.id === 'stage' ? 900 : 250; this.bill += cost; this.say('The flame bucket burned through. There was no water on it.', true); this.bang = 0.6; if (this.cutAt === Infinity) { this.cutAt = T; this.cutBy = 'The fire detector'; } }
    if (!stopping || T < this.cutAt + 0.2) for (const c of a.channels) if (c.breaks && values[c.tag] > c.breaks) { const x = this.troubles.find((y) => y.tag === c.tag && T >= y.at); this.wreck = x ? { head: x.head, step: x.step, why: x.why, mode: x.mode, tag: c.tag } : { tag: c.tag, head: `${c.name} went past what the hardware can take`, step: 'Test', why: `It read ${values[c.tag].toFixed(c.digits)} ${c.unit}.` }; this.bang = 1; this.bill += a.fee; this.say(`${c.name} went off the scale, and then the pictures stopped.`, true); this.finish(T); return; }
    if (this.cutAt === Infinity && T > 0.25) { const hit = a.channels.find((c) => c.breaks && this.now[c.tag] > this.red[c.tag]); this.over = hit ? this.over + dt : 0; if (hit && this.over >= 0.04) { this.cutAt = T; this.cutBy = hit.tag; this.say(`Cut by ${hit.tag}. ${hit.name} passed your red line.`, true); } }
    if (T > Math.min(this.cutAt, this.set.secs) + 1.5) this.finish(Math.min(this.cutAt, this.set.secs));
  }
  private finish(secs: number): void {
    const data: Data = { avg: {}, zero: {} }; for (const c of this.a.channels) { const m = this.sum[c.tag]; data.avg[c.tag] = +(m ? m[0] / m[1] : this.now[c.tag] ?? 0).toFixed(Math.max(c.digits, 0) + (c.digits >= 3 ? 1 : 0)); data.zero[c.tag] = +this.zero[c.tag].toFixed(c.digits); }
    const seen = this.troubles.filter((x) => secs >= x.at && x.step !== 'Run tank').sort((p, q) => p.at - q.at)[0]; this.T = null;
    this.out = { secs, ran: secs > 0, data, bill: this.bill, ...(this.cutBy && { cut: this.cutBy }), ...(this.wreck && { wreck: this.wreck, tape: Object.fromEntries(Object.entries(this.trace).map(([k, l]) => { const from = l.filter(([t]) => t > secs - 8), n = Math.ceil(from.length / 90); return [k, [...from.filter((_, i) => i % n === 0), ...from.slice(-1)].map(([t, v]): [number, number] => [+t.toFixed(2), +v.toPrecision(5)])]; })) }), ...(!this.wreck && seen && { found: { head: seen.head, step: seen.step, why: seen.why } }) };
    this.say(this.wreck ? 'It is over. Fire crew to the stand.' : secs > 0 ? `Shutdown at ${secs.toFixed(1)} s. Purges on. Now the numbers.` : 'Nothing ran.'); void this.spun; void this.lit;
    for (const tag of ['PCV-104', 'PCV-204', 'ROV-106', 'ROV-206']) if (tag in this.valves) this.valves[tag] = false; for (const tag of ['ROV-102', 'ROV-202']) if (tag in this.valves) this.valves[tag] = true;
  }
}
