import { PARTS, type PartId } from '../catalog';
import { fly } from '../flight';
import type { Sum } from '../office/sizing';
import type { ProgramState } from '../program';
import type { Fault } from '../shop/process';

/**
 * Range safety. Where every piece would come down if the engines stopped right now, who lives there, and when to end the flight.
 * The path is the one the rocket flies. The limits are the FAA's (14 CFR 450.101). Failure rates and debris are rounded estimates.
 */
const MU = 3.986004418e14, RE = 6.371e6, KM = 1000, RAD = Math.PI / 180;
export const PADAT: [number, number] = [28.56, -80.57];
export interface Town { name: string; lat: number; lon: number; people: number; /** Rough size, km. */ size: number }
export const TOWNS: Town[] = [
  { name: 'Titusville', lat: 28.61, lon: -80.81, people: 49000, size: 6 }, { name: 'Cape Canaveral', lat: 28.39, lon: -80.61, people: 10000, size: 2.5 }, { name: 'Cocoa Beach', lat: 28.32, lon: -80.61, people: 11000, size: 3 }, { name: 'Melbourne', lat: 28.08, lon: -80.61, people: 85000, size: 8 }, { name: 'Daytona Beach', lat: 29.21, lon: -81.02, people: 73000, size: 8 }, { name: 'Grand Bahama', lat: 26.6, lon: -78.5, people: 47000, size: 30 }, { name: 'Abaco', lat: 26.4, lon: -77.1, people: 17000, size: 35 }, { name: 'Bermuda', lat: 32.3, lon: -64.78, people: 64000, size: 9 }, { name: 'Outer Banks', lat: 35.4, lon: -75.5, people: 30000, size: 30 },
];
/** The coast, roughly, for the map. */
export const COAST: [number, number][][] = [
  [[25.2, -80.5], [25.8, -80.13], [26.7, -80.03], [27.2, -80.16], [27.9, -80.48], [28.4, -80.58], [28.56, -80.56], [28.8, -80.73], [29.3, -81.05], [30.4, -81.4], [31.1, -81.4], [32.0, -80.85], [32.7, -79.9], [33.3, -79.15], [33.85, -78.6], [33.9, -78.0], [34.65, -76.55], [35.25, -75.55], [36.0, -75.7], [36.9, -76.0], [37.6, -75.6], [38.4, -75.05]],
  [[26.52, -78.95], [26.72, -78.6], [26.75, -78.0], [26.62, -77.9], [26.5, -78.5], [26.52, -78.95]], [[26.9, -77.75], [26.9, -77.3], [26.6, -77.0], [26.0, -77.2], [26.3, -77.3], [26.7, -77.6], [26.9, -77.75]], [[25.15, -78.2], [25.1, -78.0], [24.0, -77.6], [24.3, -77.9], [25.15, -78.2]], [[25.6, -76.7], [25.1, -76.2], [24.6, -76.2], [25.1, -76.3], [25.6, -76.7]],
];
export type Abort = 'person' | 'box';
export interface Plan { /** Launch direction, degrees from north. */ az: number; /** How far off the path before you end it, degrees each side. */ left: number; right: number; how: Abort }
export const FIRST_PLAN: Plan = { az: 90, left: 12, right: 12, how: 'person' };
/** Seconds from a line being crossed to the engines being dead. */
export const DELAY: Record<Abort, number> = { person: 4.5, box: 0.8 };
/** One sigma of how far a healthy rocket wanders from its path, degrees. */
export const SIGMA = 0.8;
export const LIMIT = { all: 1e-4, one: 1e-6 };
/** Survey boats, somewhere under the obvious path. Different each time. */
export function boats(seed: number): Town { const k = Math.abs(Math.sin((seed % 9973) * 3.71 + 1.9)), far = 40 + 50 * k, az = 87.5 + 5 * Math.abs(Math.sin((seed % 9973) * 1.37)), [lat, lon] = from(PADAT, az, far); return { name: 'Sailing race', lat, lon, people: 6000, size: 4 }; }
/** Go so far from a place, in a direction. */
export function from([lat, lon]: [number, number], az: number, km: number): [number, number] { const d = (km * KM) / RE, a = az * RAD, p = lat * RAD, q = Math.asin(Math.sin(p) * Math.cos(d) + Math.cos(p) * Math.sin(d) * Math.cos(a)); return [q / RAD, lon + Math.atan2(Math.sin(a) * Math.sin(d) * Math.cos(p), Math.cos(d) - Math.sin(p) * Math.sin(q)) / RAD]; }
/** Kilometers along a direction, and to the right of it. */
export function along([lat, lon]: [number, number], az: number): [number, number] { const [a, b] = [PADAT[0] * RAD, lat * RAD], dl = (lon - PADAT[1]) * RAD, d = Math.acos(Math.min(1, Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(b) * Math.cos(dl))), to = Math.atan2(Math.sin(dl) * Math.cos(b), Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(dl)) - az * RAD, x = Math.asin(Math.sin(d) * Math.sin(to)); return [(Math.atan2(Math.sin(d) * Math.cos(to), Math.cos(d)) * RE) / KM, (x * RE) / KM]; }

export interface Point { t: number; /** Km from the pad to where it would come down, and how fast that moves, km/s. */ far: number; fast: number; h: number }
let track: Point[] | null = null;
/** The path of a rocket built exactly to the drawings, and where it would fall from each moment of it. Null once it would not fall. */
export function falls(s: ProgramState): Point[] {
  if (track) return track; const fit = { ...s, deal: null, bolts: s.bolts.map(() => 100), eng: null, parts: Object.fromEntries(PARTS.map((p) => [p.id, { id: p.id, status: 'installed', maker: '', waived: false, history: [], faults: [], measured: Object.fromEntries(p.features.map((f) => [f.id, f.max !== undefined ? f.max / 2 : f.nominal])) }])) as unknown as ProgramState['parts'] } as unknown as ProgramState;
  const { samples } = fly(fit), out: Point[] = []; for (let i = 1; i < samples.length - 1; i++) {
    const { t, h, v, downrange } = samples[i], r = RE + h, up = (samples[i + 1].h - samples[i - 1].h) / (samples[i + 1].t - samples[i - 1].t), e0 = (v * v + up * up) / 2 - MU / r, a = -MU / (2 * e0), H = r * v, e = Math.sqrt(Math.max(0, 1 - (H * H) / (MU * a))), low = a * (1 - e); if (low >= RE) break;
    // How far round it is from the highest point, on the way there and at the ground.
    const at = (R: number) => Math.acos(Math.max(-1, Math.min(1, (a * (1 - e * e) / R - 1) / e))), E = (f: number) => 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(f / 2), Math.sqrt(1 + e) * Math.cos(f / 2)), f1 = at(r) * (up < 0 ? -1 : 1), f2 = 2 * Math.PI - at(RE), M = (f: number) => { const q = E(f); return q - e * Math.sin(q); }, T = Math.sqrt((a * a * a) / MU), wait = T * ((M(f2) - M(f1) + 4 * Math.PI) % (2 * Math.PI)), turn = (f2 - f1 + 4 * Math.PI) % (2 * Math.PI); out.push({ t, h, far: Math.max(0, downrange + RE * turn - 408 * wait) / KM, fast: 0 });
  }
  out.forEach((p, i) => { const q = out[Math.min(out.length - 1, i + 1)], o = out[Math.max(0, i - 1)]; p.fast = (q.far - o.far) / Math.max(0.1, q.t - o.t); }); return track = out;
}
/** Off its path, the fall point swings aside about as fast as it moves ahead. */
const swing = (p: Point, delay: number) => Math.atan2(0.7 * Math.max(0.15, p.fast) * delay, Math.max(2, p.far)) / RAD;
export interface Risk { /** People hurt per launch, on average. */ all: number; /** The worst-off person. */ one: number; who: string; by: { name: string; ec: number; pi: number }[] }
/** One new rocket in five fails, at any moment. Half of those go straight in. Half turn, any way they like, until someone stops them. */
export function risk(s: ProgramState, p: Plan, race: Town | null): Risk {
  const pts = falls(s), towns = race ? [...TOWNS, race] : TOWNS, FAIL = 0.2, whole = 440, AREA = 0.005, delay = DELAY[p.how], by = towns.map((q) => ({ name: q.name, ec: 0, pi: 0 })), pos = towns.map((q) => { const [x, y] = along([q.lat, q.lon], p.az); return { far: Math.hypot(x, y), to: Math.atan2(y, x) / RAD }; });
  for (let i = 1; i < pts.length; i++) {
    const q = pts[i], share = (FAIL * (q.t - pts[i - 1].t)) / whole, reach = Math.min(170, 14 + 1200 / (q.far + 6)), over = swing(q, delay), lo = -Math.min(reach, p.left + over), hi = Math.min(reach, p.right + over), cloud = 2 + q.h / 2.5e4 * 2 + q.far * 0.012;
    towns.forEach((w, k) => {
      const { far, to } = pos[k], sr = Math.hypot(cloud, w.size), part = Math.abs(far - q.far) / sr; if (part > 5) return; const down = Math.exp((-part * part) / 2) / (sr * Math.sqrt(2 * Math.PI));
      const gauss = (deg: number, wide: number) => { const y = Math.max(1, far) * RAD * deg, sy = Math.hypot(sr, wide * RAD * Math.max(1, far)); return Math.abs(deg) > 120 ? 0 : Math.exp((-y * y) / (2 * sy * sy)) / (sy * Math.sqrt(2 * Math.PI)); }; let side = 0.5 * gauss(to, SIGMA); const N = 24; for (let j = 0; j < N; j++) side += (0.5 / N) * gauss(to - (lo + ((hi - lo) * (j + 0.5)) / N), 0.2);
      const per = share * down * side * AREA; by[k].pi += per; by[k].ec += per * w.people;
    });
  }
  const worst = by.reduce((a, b) => b.pi > a.pi ? b : a); return { all: by.reduce((a, b) => a + b.ec, 0), one: worst.pi, who: worst.name, by: by.sort((a, b) => b.ec - a.ec) };
}
/** Why the range will not license it, or null. */
export function refused(r: Risk, sums: boolean): string | null { return !sums ? 'The range wants your own sums first: the direction and the blast.' : r.all > LIMIT.all ? `Too many people in the way: ${sci(r.all)} hurt per launch, and the limit is 1 × 10⁻⁴. Most of it is ${r.by[0].name}.` : r.one > LIMIT.one ? `One person in ${r.who} carries ${sci(r.one)}. Nobody may carry more than 1 × 10⁻⁶.` : null; }
export const sci = (v: number): string => { if (!(v > 0)) return '0'; const e = Math.floor(Math.log10(v)); return `${(v / 10 ** e).toFixed(1)} × 10${[...String(e)].map((c) => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(c)]).join('')}`; };
/** What the plan does to a healthy rocket. */
export function rangeFaults(p: Plan): Fault[] { const near = Math.min(p.left, p.right); return near < 3 * SIGMA ? [{ part: 'gnc' as PartId, step: 'Flight limits', when: 'climb', after: 112, head: 'The range destroyed a good rocket', why: `A healthy rocket wanders up to ${(3 * SIGMA).toFixed(1)} degrees. The line was at ${near.toFixed(1)}` }] : []; }

export function rangeSums(seed: number): Sum[] {
  const inc = [33, 35, 38, 41, 44, 47, 51.6][Math.abs(seed) % 7], sb = Math.cos(inc * RAD) / Math.cos(PADAT[0] * RAD), az = Math.asin(sb) / RAD, prop = 11450, tnt = 0.2 * prop, d = 15.9 * Math.cbrt(tnt);
  return [
    { id: 'az', title: 'Direction for an orbit', ask: `Another customer wants an orbit tilted ${inc}°. Which way would you launch, in degrees from north, going northeast? Leave out the turning Earth.`, unit: '°', digits: 1, given: [`Latitude of the pad: ${PADAT[0]}°`, 'cos(tilt) = cos(latitude) × sin(direction)'], hint: 'Solve for the sine of the direction, then take the angle.', example: 'Tilt 60° from latitude 28.56°: 0.5 ÷ 0.878 = 0.569. The angle is 34.7°.', answer: az, within: 0.012, slips: [[180 - az, 'That one goes southeast, over the Bahamas. The sine has two angles.'], [Math.acos(sb) / RAD, 'You took the cosine. The direction is under a sine.'], [90 - inc, 'That would be true only from the equator.']], why: 'Due east gives a tilt equal to your latitude, and nothing lower. Every other direction gives up some of the push from the turning Earth.' },
    { id: 'blast', title: 'How far to keep people back', ask: 'If it all goes up on the pad, how far out does the blast still reach 1.2 psi? That breaks windows and cracks walls.', unit: 'm', digits: 0, given: ['On board: 11,450 kg of oxygen and methane', 'Count 20% of it as TNT. This is an estimate', '1.2 psi reaches 15.9 m times the cube root of the TNT, in kilograms'], hint: 'Find the TNT first. Then the cube root, then the distance.', example: '100,000 kg: 20,000 kg of TNT. Cube root 27.1. 432 m.', answer: d, within: 0.02, slips: [[15.9 * Math.cbrt(prop), 'Only a fifth of it counts as TNT.'], [15.9 * Math.sqrt(tnt), 'That is a square root. Blast fills a volume, so it goes by the cube root.']], why: 'Eight times the propellant only doubles the distance.' },
  ];
}

/** Your hand on the switch. Three tracks say where it would come down. One flight in the set is healthy, one is not, one goes dark. */
export type Trouble = 'turn' | 'liar' | 'dark';
export class Watch {
  t = 40; ended: 'cut' | 'flew' | null = null; ok = false; says = ''; private readonly start: number; private crossed = 0; private lost = 0;
  constructor(readonly kind: Trouble, private readonly pts: Point[], readonly line: number, seed: number) { this.start = 62 + (Math.abs(Math.sin(seed * 1.7 + kind.length)) * 26); }
  /** Where it would come down along the path, km. */ get far(): number { return this.pts[this.at].far; }
  private get at(): number { return Math.min(this.pts.length - 1, Math.max(0, this.pts.findIndex((p) => p.t >= this.t))); }
  /** Real angle off the path. */ get off(): number { const slow = 0.7 * Math.sin(this.t / 7), dt = this.t - this.start; return this.kind === 'turn' && dt > 0 ? slow + 0.16 * dt * dt : slow; }
  /** What each source says: radar north, radar south, satellite. Null is silence. */
  get tracks(): (number | null)[] { const dt = this.t - this.start, n = (k: number) => 0.18 * Math.sin(this.t * (2.1 + k)); if (this.kind === 'dark' && dt > 0) return [null, null, null]; return [this.off + n(0), this.off + n(1) + (this.kind === 'liar' && dt > 0 ? Math.min(30, 0.5 * dt * dt) : 0), this.off + n(2)]; }
  /** Seconds since anyone saw it, and how long it could take to reach the line from there. */
  get blind(): number { return this.lost ? this.t - this.lost : 0; } get allowed(): number { return Math.max(3, this.line * 0.8); }
  tick(dt: number): void {
    if (this.ended) return; this.t += dt; if (this.kind === 'dark' && !this.lost && this.t > this.start) this.lost = this.t; if (!this.crossed && Math.abs(this.off) > this.line) this.crossed = this.t;
    if (this.crossed && this.t - this.crossed > 2.5) this.stop('flew', false, 'It was over the line for more than two seconds, and nobody stopped it. The pieces reach people.'); else if (this.lost && this.blind > this.allowed + 3) this.stop('flew', false, 'Nobody could see it, and it had had time to reach the line. The rule is to end it then.'); else if (this.t > 125) this.stop('flew', true, this.kind === 'liar' ? 'It flew on. One radar was wrong and the other two agreed.' : 'It flew on.');
  }
  cut(): void { if (this.ended) return; if (this.kind === 'turn') this.stop('cut', !!this.crossed, this.crossed ? 'Right. It crossed the line, and two sources agreed.' : 'Too soon. It had not crossed yet, and it might have come back.'); else if (this.kind === 'dark') this.stop('cut', this.blind >= this.allowed, this.blind >= this.allowed ? 'Right. Blind for as long as it takes to reach the line, so it has to end.' : this.lost ? 'Too soon. It could not have reached the line yet.' : 'You ended a healthy flight.'); else this.stop('cut', false, 'You ended a healthy flight. One radar was wrong, and the other two agreed.'); }
  private stop(how: 'cut' | 'flew', ok: boolean, says: string): void { this.ended = how; this.ok = ok; this.says = says; }
}
