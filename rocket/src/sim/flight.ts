import type { Go } from './countdown';
import { mission, siteOf, spin, stack } from './space/missions';
import { part, used, ROCKET, type PartId } from './catalog';
import { LEAK_LIMIT, leakRate } from './joint';
import { paperFaults } from './eng';
import { devFaults } from './dev';
import type { ProgramState } from './program';
import { BOOK, Plant, Recorder, SLOW, active, type Active, type Built, type Trace, type World } from './plant';
import type { ModeId } from './modes';
import type { Fault, When } from './shop/process';
import { truth } from './stand/truth';
import { VEHICLE as V } from './office/sizing';

/**
 * The launch, worked out from the parts as built. A point mass in the plane of a round, turning Earth, with
 * drag, two stages, a gravity turn and closed-loop steering on stage 2. The engines, tanks and steering run in plant.ts. SI units.
 */
const MU = 3.986004418e14;
const RE = 6.371e6;
const G0 = 9.80665;
const EAST = 408; // m/s eastward from the turning Earth, at 28.5° latitude
export const TARGET = 300e3;
/** How far to tip over just after liftoff, in radians. More is a flatter climb. */
const LEAN = 0.13;
/** Hardware has some margin beyond its drawing. A size this far out uses all of it. */
const FAILS_AT = 1.25;

export interface Sample { t: number; h: number; downrange: number; v: number; q: number; pitch: number; stage: 1 | 2 }
export interface FlightEvent { t: number; text: string; bad?: boolean }
export interface Flight { samples: Sample[]; events: FlightEvent[]; ok: boolean; apogee: number; perigee: number; cause?: string; why?: string; /** Shut down while still held to the pad. The rocket is fine. */ aborted?: boolean; /** What the people in the room saw, and no more. */ seen?: string; /** What really did it. Never shown until the board has closed the case. */ root?: Fault; trace: Trace }

interface Stage { dry: number; prop: number; thrust: number; ispSea: number; ispVac: number }

export function stages(s: ProgramState): { s1: Stage; s2: Stage; payload: number; fairing: number } {
  const value = (id: PartId, f: string) => s.parts[id].measured[f] ?? part(id).features.find((x) => x.id === f)!.nominal;
  // Off-ratio burning wastes propellant. A wrong throat changes the thrust with its area.
  const paper = value('design', 'isp') / 343, push = value('design', 'thrust') / 26;
  const engine = (id: PartId, vac: number, sea: number, thrust: number) => {
    const loss = paper * 1 - 0.25 * ((value(id, 'mix') - 3.4) / 3.4) ** 2 * 10;
    return { ispVac: vac * loss, ispSea: sea * loss, thrust: thrust * push * (value(id, 'throat') / 52) ** 2 };
  };
  return {
    s1: { dry: 950 + 420 * (value('s1Tank', 'wall') / 2 - 1), prop: 9400, ...engine('s1Engines', V.ispVac1, V.ispSea1, V.thrust1) },
    s2: { dry: 240 + 90 * (value('s2Tank', 'wall') / 1.5 - 1), prop: 2050, ...engine('s2Engine', V.isp2, 100, V.thrust2) },
    payload: s.deal && s.deal.id !== 'watcher' ? stack(s.deal.plan, mission(s.deal.id)) / s.deal.plan.size : value('payload', 'mass'), fairing: Math.min(45, value('fairing', 'mass')),
  };
}

/** Sizes far enough off the drawing to be a mistake of their own. */
function faults(s: ProgramState): Fault[] {
  const out: Fault[] = [], put = (id: PartId, when: When, after: number, head: string, why: string, mode: ModeId) => { out.push({ part: id, step: 'Size', when, after, head, why, mode }); };
  const over = (id: PartId, f: string) => used(part(id).features.find((x) => x.id === f)!, s.parts[id].measured[f] ?? 0) > FAILS_AT;
  const thin = (id: PartId) => over(id, 'wall') && s.parts[id].measured.wall < part(id).features[0].nominal;
  const show = (id: PartId, f: string) => { const spec = part(id).features.find((x) => x.id === f)!; return `${spec.label.toLowerCase()} ${(s.parts[id].measured[f] ?? 0).toFixed(spec.digits)} ${spec.unit}`.trim(); };
  const flange = s.parts.loxFlange.measured, leak = leakRate(flange.groove ?? 0, flange.finish ?? 999, s.bolts, flange.holes, s.seal?.pinched), joints = s.parts.computer.measured.joints ?? 0;
  const engine = (id: PartId, when: When) => { if (over(id, 'throat') || over(id, 'mix')) put(id, when, 4, `${part(id).name} burned through`, show(id, over(id, 'throat') ? 'throat' : 'mix'), 'mixOff'); };
  const burst = (id: PartId, after: number, when: When) => { if (thin(id) || over(id, 'flaw')) put(id, when, after, `${part(id).name} burst`, show(id, thin(id) ? 'wall' : 'flaw'), 'tear'); };
  engine('s1Engines', 'ignition'); engine('s2Engine', 'climb'); burst('s1Tank', 58, 'climb'); burst('s2Tank', 148, 'climb');
  if (joints < part('computer').features[0].nominal) put('computer', 'climb', 56, 'Flight computer lost power', `${joints} good solder joints. A weak one shook loose`, 'open');
  if (over('interstage', 'holes')) put('interstage', 'staging', 0, 'The stages did not separate', show('interstage', 'holes'), 'hung');
  if (leak > LEAK_LIMIT * 10) put('loxFlange', 'climb', 142, 'Oxygen leaked and caught fire', `flange leak ${leak.toExponential(1)} against a limit of ${LEAK_LIMIT.toExponential(0)}`, 'lineOx');
  if (over('fairing', 'gap')) put('fairing', 'jettison', 0, 'The fairing jammed shut', show('fairing', 'gap'), 'shut');
  return out;
}
/** Things that go off with a bang take the rocket with them, held down or not. */
const VIOLENT = /explo|blew|burst|fire|broke loose|hit each other|came apart|screech|melted/i;
/** Everything wrong with it: from the shop, the drawings, the road and the pad. Nobody has told the player. */
export function wrongs(s: ProgramState): Fault[] { return [...faults(s), ...Object.values(s.parts).flatMap((p) => p.status === 'installed' ? p.faults ?? [] : []), ...paperFaults(s), ...devFaults(s)]; }
/** Stage 2's engine keeps its own clock. What is wrong on paper belongs to stage 1's, whichever part it names. */
function working(s: ProgramState, go: Go, only?: Fault[]): Active[] {
  if (only) return only.map((f) => active(f, f.part === 's2Engine' && f.when === 'climb'));
  const own = new Set(s.parts.s2Engine.status === 'installed' ? s.parts.s2Engine.faults ?? [] : []); return [...wrongs(s), ...go.faults.map((f): Fault => ({ part: 'pad' as PartId, ...f }))].map((f) => active(f, own.has(f) || (f.step === 'Size' && f.part === 's2Engine')));
}
/** Something in the rocket that gives way as soon as it gets cold. */
export const failsCold = (s: ProgramState): boolean => wrongs(s).some((f) => f.when === 'fill');
/** The rocket as the simulation sees it. */
function built(s: ProgramState): Built {
  const m = (id: PartId, k: string, or: number) => { const v = s.parts[id].measured[k]; return Number.isFinite(v) ? v : or; }, r = truth(s);
  return { ...BOOK, mix: m('s1Engines', 'mix', 3.4) / 3.4, hold: m('press', 'low', 40) + 4, relief: Math.max(m('press', 'low', 40) + 5, m('press', 'relief', 48.5)), volts: m('harness', 'volts', 28), swing: m('tvc', 'swing', 5), slew: m('tvc', 'slew', 12), lean: m('gnc', 'lean', 1.2), wall: m('design', 'wall', 760), gas: m('gasgen', 'temp', 1000), ox: r.oxPart, fuel: r.fuelPart };
}

export function orbit(x: number, y: number, vx: number, vy: number): { apogee: number; perigee: number } {
  const r = Math.hypot(x, y);
  const energy = (vx * vx + vy * vy) / 2 - MU / r;
  const h = x * vy - y * vx;
  const e = Math.sqrt(Math.max(0, 1 + (2 * energy * h * h) / (MU * MU)));
  const p = (h * h) / MU;
  return { perigee: p / (1 + e) - RE, apogee: e < 1 ? p / (1 - e) - RE : Infinity };
}

/** `only` flies the same rocket with a different set of mistakes, or none. It is how a story about a failure gets tested. */
export function fly(s: ProgramState, dt = 0.1, go: Go = { faults: [], prop: 1, hold: 0 }, only?: Fault[], at?: number[]): Flight {
  const { s1, s2, payload, fairing } = stages(s), all = working(s, go, only), specs = built(s), plant = new Plant(all, specs), tape = new Recorder();
  const cold = all.find((a) => a.clock === 'pad'), sour = specs.mix, mix2 = (s.parts.s2Engine.measured.mix ?? 3.4) / 3.4;
  const SPIN = s.deal ? spin(siteOf(s.deal.plan), mission(s.deal.id).kind === 'polar') : EAST * Math.sin(((s.eng?.licence?.plan.az ?? 90) * Math.PI) / 180);
  const area = (Math.PI * ROCKET.diameter ** 2) / 4, start = -Math.max(2.5, go.hold);
  let [x, y, vx, vy] = [0, RE, SPIN, 0], stage: 1 | 2 = 1, prop = s1.prop * go.prop, tankful = prop, capped = true, opened = false, [t, wait, peakQ, passedQ] = [0, 0, 0, false], lit = Infinity, parted = Infinity, feel = 1, silent = 0;
  const heavy = all.filter((a) => a.mode === 'heavy').length ? 330 : 0, load2 = s2.prop * go.prop; let above = s2.dry + load2 + payload + fairing + heavy;
  const samples: Sample[] = [], events: FlightEvent[] = [];
  const world = (q: number, burning: boolean, since: number, throttle: number, flying: boolean, loading?: number): World => ({ t, q, g: feel, stage, level: Math.max(0, prop / tankful), left: Math.max(0, prop / (stage === 1 ? s1 : s2).prop), burning, since, throttle, flying, apart: t - parted, lit: t - lit, loading, opened });
  const still = (): Sample => ({ t: 0, h: 0, downrange: 0, v: 0, q: 0, pitch: 90, stage: 1 });
  /** The mistake that did the most, when no part let go by itself. */
  const blame = (): Active | undefined => [...all].filter((a) => a.d > 0 || a.mode === 'heavy' || a.mode === 'dry' || a.mode === 'mute').sort((a, b) => (b.d + (SLOW[b.mode] ? 0.5 : 0)) - (a.d + (SLOW[a.mode] ? 0.5 : 0)))[0];
  const end = (ok: boolean, by?: Active, plain?: [string, string], extra: Partial<Flight> = {}): Flight => {
    const seen = extra.aborted ? 'The computer shut it down on the pad' : by ? by.m.seen : plain?.[0]; if (!ok) events.push({ t, text: seen!, bad: true });
    const cause = by ? extra.aborted ? `Shut down on the pad: ${by.f.head.toLowerCase()}` : by.f.head : plain?.[0], why = by ? `${by.f.step === 'Size' ? '' : `${by.f.step}. `}${by.f.why}`.replace(/\.$/, '') : plain?.[1];
    return { samples, events, ok, ...orbit(x, y, vx, vy), cause, why, trace: tape.done(at), ...(!ok && { seen }), ...(by && { root: { ...by.f, mode: by.mode } }), ...extra };
  };
  // Loading. Only told when something goes wrong in the cold.
  if (cold || (at && at[0] < -20)) for (t = -60; t < 0; t += dt) { const k = t + 60; prop = tankful * Math.min(1, k / 45); const w = world(0, false, -1, 1, false, k), gone = plant.tick(w, dt); if (cold && (gone || t + dt >= 0)) { t = 0; samples.push(still()); return end(false, gone ?? cold); } tape.add(t, () => plant.read(w)); }
  // The start, still held down. The computer watches, and lets go only if everything came up.
  for (t = start - 3; t < -dt / 2; t += dt) {
    const w = world(0, t >= start, t - start, 1, false), gone = plant.tick(w, dt); tape.add(t, () => plant.read(w));
    if (gone && t >= start) { samples.push(still()); return go.hold > 0 && !VIOLENT.test(gone.f.head) && gone.f.step !== 'Size' ? end(false, gone, undefined, { aborted: true }) : end(false, gone); }
  }
  events.push({ t: 0, text: 'Liftoff' }); prop -= go.hold * 70; t = 0;

  for (let n = 0; t < 1200; n++, t += dt) {
    const r = Math.hypot(x, y), h = r - RE, [ux, uy] = [x / r, y / r] /* up */, [ex, ey] = [uy, -ux] /* east */, wind = (SPIN * r) / RE, [ax, ay] = [vx - wind * ex, vy - wind * ey] /* through the air */, speed = Math.hypot(ax, ay), rho = 1.225 * Math.exp(-h / 7640), q = 0.5 * rho * speed * speed, up = vx * ux + vy * uy, along = vx * ex + vy * ey;
    if (h < -1) return end(false, blame(), ['It came back down on the pad', 'not enough thrust']);

    const now = stage === 1 ? s1 : s2, mass = (stage === 1 ? s1.dry : 0) + prop + above - (stage === 2 ? load2 : 0);
    let [dx, dy] = [ux, uy], done = false;
    if (stage === 1) {
      // Straight up, lean over a little, then let gravity bend the path.
      if (speed > 60 && speed < 130) { const lean = LEAN; dx = ux * Math.cos(lean) + ex * Math.sin(lean); dy = uy * Math.cos(lean) + ey * Math.sin(lean); }
      else if (speed >= 130) { dx = ax / speed; dy = ay / speed; }
    } else {
      // Steer to reach the target height, level, just as the speed gets there.
      const accel = now.thrust / mass, vOrbit = Math.sqrt(MU / (RE + TARGET)), ve = now.ispVac * G0, left = Math.max(5, (mass * ve / now.thrust) * (1 - Math.exp(-Math.max(1, vOrbit - along) / ve))), pull = MU / (r * r) - (along * along) / r;
      const want = (6 * (TARGET - h)) / (left * left) - (4 * up) / left + pull, sin = Math.max(-0.6, Math.min(0.85, want / accel)), cos = Math.sqrt(1 - sin * sin);
      dx = ux * sin + ex * cos; dy = uy * sin + ey * cos; done = along >= vOrbit && h > 150e3;
    }
    const point = (): Sample => ({ t, h, downrange: RE * Math.atan2(x, y) - (SPIN * t), v: along, q, pitch: (Math.asin(Math.max(-1, Math.min(1, dx * ux + dy * uy))) * 180) / Math.PI, stage });
    if (done) {
      samples.push(point()); events.push({ t, text: 'Engine off. In orbit' }); if (orbit(x, y, vx, vy).perigee < 160e3) return end(false, blame(), ['The orbit is too low. It will fall back', 'it will fall back']);
      // Made it, but some mistakes only show once it is up there.
      const by = blame(); return by && (SLOW[by.mode] || by.d > 0.35) ? end(false, by) : end(true);
    }
    if (n % 10 === 0) samples.push(point());

    if (!passedQ) { if (q > peakQ) peakQ = q; else if (q < peakQ * 0.98 && speed > 200) { passedQ = true; events.push({ t, text: 'Hardest push from the air (max Q)' }); } }
    if (capped && h > 110e3) { capped = false; opened = true; if (!all.some((a) => a.mode === 'shut')) { above -= fairing; events.push({ t, text: 'Fairing off' }); } }

    if (wait > 0) { wait -= dt; if (wait <= 0) { lit = t; events.push({ t, text: 'Stage 2 start command' }); } }
    const burning = wait <= 0 && prop > 0, limit = burning ? Math.min(1, (6 * G0 * mass) / now.thrust) : 1, w = world(q, burning, stage === 1 ? t - start : t - lit, limit, true), gone = plant.tick(w, dt); tape.add(t, () => plant.read(w));
    if (gone) { samples.push(point()); return end(false, gone); }
    if (plant.turned(w)) { samples.push(point()); return end(false, blame(), ['It turned across the wind and broke up', 'the steering could not hold it']); }
    if (stage === 2 && w.apart > 4 && all.some((a) => a.mode === 'hung' && a.clock === 'apart')) return end(false, all.find((a) => a.mode === 'hung'));

    let thrust = 0;
    if (burning) {
      const thin = Math.min(1, rho / 1.225), isp = now.ispVac - (now.ispVac - now.ispSea) * thin, full = (now.thrust * isp) / now.ispVac;
      // Ease off near the end so the stack never pulls more than 6 g. The engines give what the pumps can feed them.
      thrust = full * limit * plant.thrust; const share = stage === 1 ? sour : mix2, waste = 1 + 0.18 * Math.abs(share * plant.mr / Math.max(0.2, specs.mix) - 1);
      prop -= (((now.thrust * limit) / (now.ispVac * G0)) * (plant.flow + plant.harm.oxLeak * 0.77 + plant.harm.fuLeak * 0.23) * waste) * dt;
      if (plant.thrust < 0.02 && w.since > 6 && (silent += dt) > 6) return end(false, blame(), ['The engine never lit', 'it fell back']);
      if (prop <= 0 && stage === 1) { events.push({ t, text: 'Stage 1 empty. Release command' }); stage = 2; tankful = prop = load2; parted = t; wait = 3; plant.next(); }
    } else if (stage === 2 && wait <= 0) return end(false, blame(), ['Ran out of propellant', 'the rocket was too heavy or the engines too weak']);

    const drag = 0.35 * area * q * (stage === 1 ? 1 : 0.6), g = MU / (r * r), lost = (plant.th * Math.PI) / 180, [fx, fy] = Math.abs(plant.th) > 2 ? [dx * Math.cos(lost) - dy * Math.sin(lost), dx * Math.sin(lost) + dy * Math.cos(lost)] : [dx, dy];
    feel = Math.max(0, (thrust - drag) / mass / G0);
    vx += ((thrust * fx - (speed > 0.1 ? (drag * ax) / speed : 0)) / mass - g * ux) * dt; vy += ((thrust * fy - (speed > 0.1 ? (drag * ay) / speed : 0)) / mass - g * uy) * dt; x += vx * dt; y += vy * dt;
  }
  return end(false, blame(), ['Lost contact', 'the flight ran too long']);
}
