import type { Go } from './countdown';
import { mission, siteOf, spin, stack } from './space/missions';
import { part, used, ROCKET, type PartId } from './catalog';
import { LEAK_LIMIT, leakRate } from './joint';
import { paperFaults } from './eng';
import type { ProgramState } from './program';
import type { When } from './shop/process';

/**
 * The launch, worked out from the parts as built. A point mass in the plane of a round, turning Earth, with
 * drag, two stages, a gravity turn and closed-loop steering on stage 2. SI units.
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
export interface Flight { samples: Sample[]; events: FlightEvent[]; ok: boolean; apogee: number; perigee: number; cause?: string; why?: string; /** Shut down while still held to the pad. The rocket is fine. */ aborted?: boolean }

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
    s1: { dry: 950 + 420 * (value('s1Tank', 'wall') / 2 - 1), prop: 9400, ...engine('s1Engines', 325, 295, 230e3) },
    s2: { dry: 240 + 90 * (value('s2Tank', 'wall') / 1.5 - 1), prop: 2050, ...engine('s2Engine', 345, 100, 26e3) },
    payload: s.deal && s.deal.id !== 'watcher' ? stack(s.deal.plan, mission(s.deal.id)) / s.deal.plan.size : value('payload', 'mass'), fairing: Math.min(45, value('fairing', 'mass')),
  };
}

/** What will break, and when. Each fault traces to one part, so the player can go and look at it. */
function faults(s: ProgramState): Record<'maxq' | 'separation' | 'stage2' | 'fairing' | 'ignition', [string, string] | undefined> {
  const over = (id: PartId, f: string) => used(part(id).features.find((x) => x.id === f)!, s.parts[id].measured[f] ?? 0) > FAILS_AT;
  const thin = (id: PartId) => over(id, 'wall') && s.parts[id].measured.wall < part(id).features[0].nominal;
  const show = (id: PartId, f: string) => { const spec = part(id).features.find((x) => x.id === f)!; return `${spec.label.toLowerCase()} ${(s.parts[id].measured[f] ?? 0).toFixed(spec.digits)} ${spec.unit}`; };
  const flange = s.parts.loxFlange.measured;
  const leak = leakRate(flange.groove ?? 0, flange.finish ?? 999, s.bolts, flange.holes);
  const burst = (id: PartId): [string, string] | undefined => thin(id) || over(id, 'flaw') ? [`${part(id).name} burst`, show(id, thin(id) ? 'wall' : 'flaw')] : undefined;
  const engine = (id: PartId): [string, string] | undefined => over(id, 'throat') || over(id, 'mix') ? [`${part(id).name} burned through`, show(id, over(id, 'throat') ? 'throat' : 'mix')] : undefined;
  const joints = s.parts.computer.measured.joints ?? 0;
  return {
    ignition: engine('s1Engines'),
    maxq: joints < part('computer').features[0].nominal ? ['Flight computer lost power', `${joints} good solder joints. A weak one shook loose`] : burst('s1Tank'),
    separation: over('interstage', 'holes') ? ['The stages did not separate', show('interstage', 'holes')] : undefined,
    stage2: leak > LEAK_LIMIT * 10 ? ['Oxygen leaked and caught fire', `flange leak ${leak.toExponential(1)} against a limit of ${LEAK_LIMIT.toExponential(0)}`] : burst('s2Tank') ?? engine('s2Engine'),
    fairing: over('fairing', 'gap') ? ['The fairing jammed shut', show('fairing', 'gap')] : undefined,
  };
}

interface Hidden { t: number; when: When; fault: [string, string] }
const hide = (f: { step: string; when: When; head: string; why: string; after?: number }): Hidden => ({ t: f.when === 'fill' ? -1 : f.after ?? 1, when: f.when, fault: [f.head, `${f.step}. ${f.why}`.replace(/\.$/, '')] });
/** Things that go off with a bang take the rocket with them, held down or not. */
const VIOLENT = /explo|blew|burst|fire|broke loose|hit each other|came apart|screech|melted/i;
/** Hidden faults from hand work, soonest first. `t` is seconds after liftoff; loading oxygen comes before it. */
function hidden(s: ProgramState, on: (id: PartId) => boolean): Hidden[] {
  const all = Object.values(s.parts).flatMap((p) => p.status === 'installed' && on(p.id) ? p.faults ?? [] : []);
  // What is wrong on paper flies too. It belongs to stage 1's clock, whichever part it names.
  if (on('s1Tank')) all.push(...paperFaults(s));
  return all.map(hide).sort((a, b) => a.t - b.t);
}

/** Something in the rocket that gives way as soon as it gets cold. */
export const failsCold = (s: ProgramState): boolean => hidden(s, () => true).some((h) => h.t < 0);

export function orbit(x: number, y: number, vx: number, vy: number): { apogee: number; perigee: number } {
  const r = Math.hypot(x, y);
  const energy = (vx * vx + vy * vy) / 2 - MU / r;
  const h = x * vy - y * vx;
  const e = Math.sqrt(Math.max(0, 1 + (2 * energy * h * h) / (MU * MU)));
  const p = (h * h) / MU;
  return { perigee: p / (1 + e) - RE, apogee: e < 1 ? p / (1 - e) - RE : Infinity };
}

export function fly(s: ProgramState, dt = 0.1, go: Go = { faults: [], prop: 1, hold: 0 }): Flight {
  const { s1, s2, payload, fairing } = stages(s);
  const timed = (h: Hidden) => h.when !== 'staging' && h.when !== 'jettison';
  const all = [...hidden(s, (id) => id !== 's2Engine'), ...go.faults.map(hide)].sort((a, b) => a.t - b.t), early = all.filter(timed), late = hidden(s, (id) => id === 's2Engine').filter(timed), waiting = early[0];
  const broken = faults(s); broken.separation ??= all.find((h) => h.when === 'staging')?.fault; broken.fairing ??= all.find((h) => h.when === 'jettison')?.fault;
  /** When the stage 2 engine lit. Its own faults count from there. */
  let lit = Infinity;
  const SPIN = s.deal ? spin(siteOf(s.deal.plan), mission(s.deal.id).kind === 'polar') : EAST * Math.sin(((s.eng?.licence?.plan.az ?? 90) * Math.PI) / 180);
  const area = (Math.PI * ROCKET.diameter ** 2) / 4;
  let [x, y, vx, vy] = [0, RE, SPIN, 0];
  let stage: 1 | 2 = 1;
  let prop = s1.prop * go.prop;
  const load2 = s2.prop * go.prop;
  let above = s2.dry + load2 + payload + fairing;
  let capped = true;
  let [t, wait, peakQ, passedQ] = [0, 0, 0, false];
  const samples: Sample[] = [];
  const events: FlightEvent[] = [{ t: 0, text: 'Liftoff' }];
  const end = (ok: boolean, fault?: [string, string]): Flight => {
    if (fault) events.push({ t, text: fault[0], bad: true });
    return { samples, events, ok, ...orbit(x, y, vx, vy), cause: fault?.[0], why: fault?.[1] };
  };
  const pad = [...early, ...late].find((x) => x.t < 0); if (pad) broken.ignition = pad.fault;
  // Held down with the engines running, the ones that will not come up get shut off in time.
  if (go.hold > 0 && waiting?.when === 'ignition' && waiting.t <= go.hold && !VIOLENT.test(waiting.fault[0]) && !broken.ignition) { samples.push({ t: 0, h: 0, downrange: 0, v: 0, q: 0, pitch: 90, stage: 1 }); events.length = 0; return { ...end(false, [`Shut down on the pad: ${waiting.fault[0].toLowerCase()}`, waiting.fault[1]]), aborted: true }; }
  prop -= go.hold * 70;
  if (broken.ignition) { samples.push({ t: 0, h: 0, downrange: 0, v: 0, q: 0, pitch: 90, stage: 1 }); events.length = 0; return end(false, broken.ignition); }

  for (let n = 0; t < 1200; n++, t += dt) {
    if (waiting && t >= waiting.t && t > 0) return end(false, waiting.fault);
    if (late.length && t - lit >= late[0].t) return end(false, late[0].fault);
    const r = Math.hypot(x, y);
    const h = r - RE;
    const [ux, uy] = [x / r, y / r]; // up
    const [ex, ey] = [uy, -ux]; // east
    const wind = (SPIN * r) / RE;
    const [ax, ay] = [vx - wind * ex, vy - wind * ey]; // velocity through the air
    const speed = Math.hypot(ax, ay);
    const rho = 1.225 * Math.exp(-h / 7640);
    const q = 0.5 * rho * speed * speed;
    const up = vx * ux + vy * uy;
    const along = vx * ex + vy * ey;
    if (h < -1) return end(false, ['Hit the ground', 'not enough thrust']);

    const now = stage === 1 ? s1 : s2;
    const mass = (stage === 1 ? s1.dry : 0) + prop + above - (stage === 2 ? load2 : 0);
    let [dx, dy] = [ux, uy];
    if (stage === 1) {
      // Straight up, lean over a little, then let gravity bend the path.
      if (speed > 60 && speed < 130) { const lean = LEAN; dx = ux * Math.cos(lean) + ex * Math.sin(lean); dy = uy * Math.cos(lean) + ey * Math.sin(lean); }
      else if (speed >= 130) { dx = ax / speed; dy = ay / speed; }
    } else {
      // Steer to reach the target height, level, just as the speed gets there.
      const accel = now.thrust / mass;
      const vOrbit = Math.sqrt(MU / (RE + TARGET));
      const ve = now.ispVac * G0;
      const go = Math.max(5, (mass * ve / now.thrust) * (1 - Math.exp(-Math.max(1, vOrbit - along) / ve)));
      const pull = MU / (r * r) - (along * along) / r;
      const want = (6 * (TARGET - h)) / (go * go) - (4 * up) / go + pull;
      const sin = Math.max(-0.6, Math.min(0.85, want / accel));
      const cos = Math.sqrt(1 - sin * sin);
      dx = ux * sin + ex * cos; dy = uy * sin + ey * cos;
      if (along >= vOrbit && h > 150e3) { samples.push(point()); events.push({ t, text: 'Engine off. In orbit' }); 
        if (orbit(x, y, vx, vy).perigee < 160e3) return end(false, ['The orbit was too low', 'it will fall back']);
        // Made it, but the satellite cannot get out of a jammed nose.
        return broken.fairing ? { ...end(false), cause: broken.fairing[0], why: broken.fairing[1] } : end(true);
      }
    }
    function point(): Sample { return { t, h, downrange: RE * Math.atan2(x, y) - (SPIN * t), v: along, q, pitch: (Math.asin(Math.max(-1, Math.min(1, dx * ux + dy * uy))) * 180) / Math.PI, stage }; }
    if (n % 10 === 0) samples.push(point());

    if (!passedQ) {
      if (q > peakQ) peakQ = q;
      else if (q < peakQ * 0.98 && speed > 200) { passedQ = true; events.push({ t, text: 'Hardest push from the air (max Q)' }); if (broken.maxq) return end(false, broken.maxq); }
    }
    if (capped && h > 110e3) {
      if (broken.fairing) { capped = false; events.push({ t, text: broken.fairing[0], bad: true }); }
      else { capped = false; above -= fairing; events.push({ t, text: 'Fairing off' }); }
    }

    let thrust = 0;
    if (wait > 0) { wait -= dt; if (wait <= 0) { lit = t; events.push({ t, text: 'Stage 2 engine lit' }); if (broken.stage2) return end(false, broken.stage2); } }
    else if (prop > 0) {
      const thin = Math.min(1, rho / 1.225);
      const isp = now.ispVac - (now.ispVac - now.ispSea) * thin;
      thrust = (now.thrust * isp) / now.ispVac;
      // Ease off near the end so the stack never pulls more than 6 g.
      const limit = Math.min(1, (6 * G0 * mass) / thrust);
      thrust *= limit;
      prop -= ((now.thrust * limit) / (now.ispVac * G0)) * dt;
      if (prop <= 0 && stage === 1) {
        events.push({ t, text: 'Stage 1 empty. Stages apart' });
        if (broken.separation) return end(false, broken.separation);
        stage = 2; prop = load2; wait = 3;
      }
    } else return end(false, broken.fairing ?? ['Ran out of propellant', 'the rocket was too heavy or the engines too weak']);

    const drag = 0.35 * area * q * (stage === 1 ? 1 : 0.6);
    const g = MU / (r * r);
    vx += ((thrust * dx - (speed > 0.1 ? (drag * ax) / speed : 0)) / mass - g * ux) * dt;
    vy += ((thrust * dy - (speed > 0.1 ? (drag * ay) / speed : 0)) / mass - g * uy) * dt;
    x += vx * dt; y += vy * dt;
  }
  return end(false, ['Lost contact', 'the flight ran too long']);
}
