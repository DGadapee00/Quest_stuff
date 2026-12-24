import type { Fault } from '../shop/process';
import { filling, finish, press, solve, type Answer, type Dist, type Mesh } from './fem';

/** The arm that holds the oxygen line to the tank. Nobody hands you a drawing. This is where one comes from. */
export interface Metal { name: string; E: number; nu: number; yield: number; ultimate: number; rho: number; /** Stress at one turn, and how fast it falls with more (MPa, exponent). */ sn: [number, number]; note: string }
export const METALS: Metal[] = [
  { name: '6061-T6 aluminum', E: 68900, nu: 0.33, yield: 276, ultimate: 310, rho: 2700, sn: [540, -0.095], note: 'Cheap, easy, tough when cold.' },
  { name: '7075-T73 aluminum', E: 71700, nu: 0.33, yield: 435, ultimate: 505, rho: 2810, sn: [820, -0.104], note: 'Strong. Cannot be welded.' },
  { name: 'Ti-6Al-4V titanium', E: 113800, nu: 0.34, yield: 880, ultimate: 950, rho: 4430, sn: [1500, -0.095], note: 'Strong and light.' },
  { name: '304L stainless', E: 193000, nu: 0.29, yield: 205, ultimate: 515, rho: 8000, sn: [860, -0.1], note: 'Gets stronger and stays tough when cold.' },
];
export interface Drawing { metal: number; /** Height at the root and at the tip, thickness, root radius, lightening hole and where it is. mm. */ root: number; tip: number; thick: number; radius: number; hole: number; at: number }
export const FIRST_CUT: Drawing = { metal: 0, root: 44, tip: 28, thick: 6, radius: 0, hole: 0, at: 60 };
/** One that passes everything, for whoever is stuck: strong metal, deep at the wall, a real radius. */
export const WORKS: Drawing = { metal: 1, root: 60, tip: 28, thick: 10, radius: 8, hole: 0, at: 50 };
export const KNOBS: { id: Exclude<keyof Drawing, 'metal'>; name: string; min: number; max: number; step: number }[] = [
  { id: 'root', name: 'Height at the root', min: 30, max: 90, step: 1 }, { id: 'tip', name: 'Height at the pin', min: 22, max: 50, step: 1 }, { id: 'thick', name: 'Thickness', min: 2, max: 16, step: 0.5 }, { id: 'radius', name: 'Radius at the root', min: 0, max: 16, step: 1 }, { id: 'hole', name: 'Lightening hole', min: 0, max: 36, step: 1 }, { id: 'at', name: 'Hole from the wall', min: 34, max: 62, step: 1 },
];
export const ARM = 120, BASE = 16, TALL = 64, PIN = 6, BOLT: [number, number] = [44, 58];
/** What it has to carry. The line and its oxygen weigh 18 kg, shaken at 30 g. The cold pulls the line shorter. */
export const JOB = { mass: 18, g: 30, pull: 6000, down: 18 * 30 * 9.80665, yieldBy: 1.25, breakBy: 1.4, heavy: 0.2, hz: 120, /** Part of the load that comes and goes, turns in a flight, and flights it must be good for. */ shake: 0.55, turns: 3e4, scatter: 4 };
export const LEVELS = [5, 2.5, 1.25, 0.7];
export type Hold = 'bolts' | 'glued' | 'pin';
export const HOLDS: [Hold, string][] = [['glued', 'Whole back face glued'], ['bolts', 'Held at the two bolts'], ['pin', 'Held at one point']];

const half = (d: Drawing, x: number) => d.root / 2 + ((d.tip - d.root) / 2) * ((x - BASE) / (ARM - BASE));
/** Where the root radius sits: its middle, and where it touches the wall plate and the arm. */
function round(d: Drawing): { x: number; y: number } { const slope = (d.tip - d.root) / 2 / (ARM - BASE), n = Math.hypot(1, slope), x = BASE + d.radius; return { x, y: half(d, x) + d.radius * n }; }
/** Distance to the outline, less than zero inside. */
export function outline(d: Drawing): Dist {
  const slope = (d.tip - d.root) / 2 / (ARM - BASE), n = Math.hypot(1, slope), c = round(d), touch = { x: c.x + (d.radius * slope) / n, y: c.y - d.radius / n };
  return (x, y0) => {
    const y = Math.abs(y0), base = Math.max(-x, x - BASE, y - TALL), arm = Math.max((y - half(d, x)) / n, BASE - 1 - x, x - ARM), round2 = Math.hypot(x - ARM, y) - d.tip / 2; let v = Math.min(base, arm, round2);
    if (d.radius > 0 && x >= BASE - 0.5 && x <= touch.x && y <= c.y) v = Math.min(v, Math.max(d.radius - Math.hypot(x - c.x, y - c.y), BASE - 0.5 - x, y - c.y));
    v = Math.max(v, PIN - Math.hypot(x - ARM, y)); if (d.hole > 0) v = Math.max(v, d.hole / 2 - Math.hypot(x - d.at, y)); return v;
  };
}
/** Why the shop cannot make this, or null. */
export function unmakeable(d: Drawing): string | null {
  if (d.hole && (d.at + d.hole / 2 > ARM - PIN - 6 || d.at - d.hole / 2 < BASE + 2)) return 'The lightening hole runs into something.'; if (d.hole && half(d, d.at) - d.hole / 2 < 4) return 'Less than 4 mm of metal is left beside the hole.'; if (d.tip > d.root) return 'It gets taller toward the pin. That is weight in the wrong place.'; if (d.root / 2 + d.radius > BOLT[0] - 6) return 'The root radius is in the way of the bolt heads.'; return null;
}
export function* meshing(d: Drawing, level: number): Generator<number, Mesh> {
  const least = LEVELS[level], c = round(d), root = (x: number, y: number) => { const v = Math.abs(y); return d.radius ? Math.max(0, Math.abs(Math.hypot(x - c.x, v - c.y) - d.radius), x - c.x, v - c.y) : Math.hypot(x - BASE, v - half(d, BASE)); }, size: Dist = (x, y) => Math.min(9, least + 0.28 * Math.min(root(x, y), Math.max(0, Math.hypot(x - ARM, y) - PIN) + 0.6 * least, d.hole ? Math.max(0, Math.hypot(x - d.at, y) - d.hole / 2) + 0.4 * least : 99, Math.hypot(x, Math.abs(y) - BOLT[0]) + least));
  const corners: [number, number][] = [[0, TALL], [BASE, TALL], [0, BOLT[0]], [0, BOLT[1]]]; if (!d.radius) corners.push([BASE, half(d, BASE)]); return yield* filling(outline(d), size, least, [0, -TALL, ARM + d.tip / 2, TALL], corners.flatMap(([x, y]) => [[x, y], [x, -y]] as [number, number][]));
}
export const mesh = (d: Drawing, level: number): Mesh => finish(meshing(d, level));
/** Start a run. `down` and `pull` are what you typed, right or wrong. */
export function* analyse(d: Drawing, m: Mesh, hold: Hold, down: number, pull: number): Generator<number, Answer> {
  const held = new Uint8Array(m.x.length * 2); let one = -1; for (let i = 0; i < m.x.length; i++) if (m.x[i] < 1e-6) { const y = Math.abs(m.y[i]); if (hold === 'glued' || (hold === 'bolts' && y >= BOLT[0] - 0.01 && y <= BOLT[1] + 0.01)) held[i * 2] = held[i * 2 + 1] = 1; else if (hold === 'pin' && (one < 0 || y < Math.abs(m.y[one]))) one = i; } if (one >= 0) held[one * 2] = held[one * 2 + 1] = 1;
  if (hold === 'bolts') for (let i = 0; i < m.x.length; i++) if (m.x[i] < 1e-6 && m.y[i] < 0) held[i * 2] = 1; // the lower half is pressed against the wall
  return yield* solve(m, METALS[d.metal].E, METALS[d.metal].nu, d.thick, held, press(m, (x, y) => Math.hypot(x - ARM, y) < PIN + 0.5, ARM, 0, pull, -down));
}
/** Where you check the computer by hand: far from the wall, the pin and any hole. */
export const CHECK = 90;
/** Bending and pull across a plain beam, by hand. */
export const byHand = (d: Drawing, down: number, pull: number, x = CHECK): number => { const h = 2 * half(d, x); return (6 * down * (ARM - x)) / (d.thick * h * h) + pull / (d.thick * h); };
export interface Report { /** Stress on the top edge at the hand-check line. */ mid: number; /** Highest stress away from the supports, where it is, and the highest right at a support. */ peak: number; x: number; y: number; edge: number; /** Movement of the pin, mm. */ sag: number; hz: number; mass: number; back: [number, number]; nodes: number; loose: boolean }
export const area = (d: Drawing): number => { const o = outline(d); let n = 0; for (let x = 0.25; x < ARM + d.tip / 2; x += 0.5) for (let y = 0.25; y < TALL; y += 0.5) if (o(x, y) < 0) n++; return n * 0.5; };
export const weigh = (d: Drawing): number => area(d) * d.thick * METALS[d.metal].rho * 1e-9;
export function report(d: Drawing, m: Mesh, a: Answer, down: number): Report {
  let peak = 0, at = 0, edge = 0, sag = 0, pins = 0; for (let i = 0; i < m.x.length; i++) { if (m.x[i] < 7) edge = Math.max(edge, a.s[i]); else if (a.s[i] > peak) { peak = a.s[i]; at = i; } if (Math.hypot(m.x[i] - ARM, m.y[i]) < PIN + 0.01) { sag -= a.u[i * 2 + 1]; pins++; } } sag /= pins || 1;
  const line = Math.abs(half(d, CHECK)), top = Array.from(m.x, (x, i) => ({ i, far: Math.hypot(x - CHECK, m.y[i] - line) })).sort((p, q) => p.far - q.far).slice(0, 3), sum = top.reduce((v, p) => v + 1 / (p.far + 0.2), 0), mid = top.reduce((v, p) => v + a.s[p.i] / (p.far + 0.2), 0) / sum;
  return { mid, peak, x: m.x[at], y: m.y[at], edge, sag, hz: Math.sqrt((Math.abs(down) / Math.max(1e-9, sag)) * 1000 / JOB.mass) / (2 * Math.PI), mass: weigh(d), back: a.back, nodes: m.x.length, loose: a.loose };
}
export const run = (d: Drawing, level: number, hold: Hold = 'bolts', down = JOB.down, pull = JOB.pull): Report => { const m = mesh(d, level); return report(d, m, finish(analyse(d, m, hold, down, pull)), down); };
export interface Margins { yield: number; ultimate: number; /** Flights it would last, over the four it must. */ life: number }
export function margins(d: Drawing, peak: number): Margins { const m = METALS[d.metal], turns = ((JOB.shake * peak) / 2 / (1 - ((1 - JOB.shake / 2) * peak) / Math.max(m.ultimate, peak * 1.01)) / m.sn[0]) ** (1 / m.sn[1]); return { yield: m.yield / (JOB.yieldBy * peak) - 1, ultimate: m.ultimate / (JOB.breakBy * peak) - 1, life: turns / (JOB.turns * JOB.scatter) }; }

/** What is true of this drawing, whatever your model said. Kept, because it takes a moment. */
export interface Fact { ok: boolean; why: string; when: Fault['when']; after: number; head: string; r: Report }
export function* finding(d: Drawing): Generator<number, Fact> {
  const k = d.radius ? d : { ...d, radius: 0.5 }, grid = yield* meshing(k, 2), r = report(k, grid, yield* analyse(k, grid, 'bolts', JOB.down, JOB.pull), JOB.down), m = margins(d, r.peak), say = (head: string, why: string, after: number, when: Fault['when'] = 'climb'): Fact => ({ ok: false, head, why, after, when, r });
  if (d.metal === 2) return say('The oxygen line bracket caught fire', 'It is titanium, and it touches an oxygen line. A knock is enough to light it.', 32);
  if (m.ultimate < 0) return say('The oxygen line tore loose', `The bracket broke. It saw ${r.peak.toFixed(0)} MPa where the metal, with its factor, allows ${(METALS[d.metal].ultimate / JOB.breakBy).toFixed(0)}.`, 58);
  if (m.yield < 0) return say('The oxygen line tore loose', `The bracket bent and stayed bent, then the line hit the tank. ${r.peak.toFixed(0)} MPa against ${(METALS[d.metal].yield / JOB.yieldBy).toFixed(0)} allowed.`, 71);
  if (m.life < 1) return say('The oxygen line bracket cracked', `A crack grew from ${d.radius < 3 ? 'the sharp corner at the root' : 'the highest stress'}. It was good for ${Math.round(m.life * JOB.turns * JOB.scatter).toLocaleString('en-US')} turns of the load.`, 96);
  if (r.hz < JOB.hz) return say('The oxygen line shook itself apart', `The bracket was too soft. It rang at ${r.hz.toFixed(0)} Hz, in step with the engines.`, 44);
  return { ok: true, head: '', why: '', when: 'climb', after: 0, r };
}
export const fact = (d: Drawing): Fact => finish(finding(d));
