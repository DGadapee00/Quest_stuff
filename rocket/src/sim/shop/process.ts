/**
 * Hand work, step by step. A recipe is a list of things you *can* do to a part, not a script. Nothing here says
 * a step was wrong: it only reports what a person in the shop would have seen. What went wrong comes out later.
 */
import type { Bead } from '../tig';
import type { PartId } from '../catalog';
import { shown } from './say';
import type { Got, Work } from './handwork';
export type RecipeId = 's1Tank' | 'downcomer' | 'fuelLine' | 'press' | 'design' | 'injector' | 'chamber' | 'pump' | 'valves' | 'gasgen' | 's2Engine' | 'tvc' | 'interstage' | 'harness' | 'gnc' | 'fairing';
/** Everything true about the part so far, seen or not. Plain values, so it can be saved. */
export type Notes = Record<string, number | string | boolean>;
export type Settings = Record<string, number | string>;

/** When a fault shows itself: loading on the pad, just after engine start, on the way up, as the stages part, or as the nose opens. */
export type When = 'fill' | 'ignition' | 'climb' | 'staging' | 'jettison';
export interface Fault { part: PartId; step: string; when: When; head: string; why: string; /** Seconds of burning before it shows. */ after?: number; /** What physically happens, if the words do not say it. See modes.ts. */ mode?: string }

export interface Choice { id: string; label: string; choices: string[] }
export interface Dial { id: string; label: string; unit: string; min: number; max: number; step: number; digits: number }
export type Knob = Choice | Dial;
export const isChoice = (k: Knob): k is Choice => 'choices' in k;

/**
 * What the hand did: how much of the path it covered, how fast, and how evenly. `turn` is where a handwheel was left,
 * in degrees. `map` is which socket each plug went in, or the order bolts were tightened.
 */
export interface Hand { cover: number; pace: number; steady: number; turn?: number; map?: number[]; /** What the torch left, cell by cell. */ bead?: Bead; /** What a machine really did, if this step was run on one. */ rig?: Rigged; /** What a job of many moves came to. See handwork.ts. */ got?: Got }
/** `set` replaces the plan. `marks` are flaws nobody saw. */
export interface Rigged { set: Settings; marks: string[]; /** How the travel went, where the step cares. */ hand?: Partial<Hand>; saw?: string; scrap?: string }
export type HandWork = 'weld' | 'sweep' | 'turn' | 'plug' | 'bolts' | 'bend' | 'stack' | 'press' | 'watch' | 'tap' | 'springs' | 'steer';
/** Something to pick up and put on the stand. `top` says what is different about its top side. */
export interface Piece { name: string; shape: string; /** Meters. */ tall: number; /** It matters how far round it is turned. */ marked?: boolean }

export interface Context { luck: (n: number) => number; inherited: Fault[] }
export interface Result { saw: string; scrap?: string; /** Destroys the parts built into this one too. */ destroys?: boolean }
export interface Op {
  id: string; name: string; group: string; knobs: Knob[]; hand?: HandWork;
  /** For `turn`: what the instrument reads with the handwheel here. */
  feel?: (n: Notes, k: Settings, turn: number, luck: (n: number) => number) => string;
  /** For `weld` with a TIG torch: the heat that joins it, and the heat that sags it. */
  tig?: [low: number, high: number];
  /** For `weld`: a second instrument, next to the speed. */
  gauge?: (k: Settings, pace: number) => [label: string, reading: string];
  /** For `plug`: what gets plugged into what. */
  ends?: (n: Notes, luck: (n: number) => number) => { plugs: string[]; sockets: string[] };
  /** Is there a flaw a test machine would react to? Only the machine is told. */
  hides?: (n: Notes) => boolean;
  /** More for the job card, when the step is run on a machine. */
  card?: (n: Notes, k: Settings) => Settings;
  /** What the machine would feel in the part, seen by nobody. */
  there?: (n: Notes) => Notes;
  /** For the jobs in handwork.ts: the thing to work with, set up for this part. */
  job?: (n: Notes, k: Settings, luck: (n: number) => number) => Work;
  /** For `stack`: what lies on the table. */
  pieces?: Piece[];
  /** Physical impossibility only, like welding a tube that is not there. Never "you should do X first". */
  blocked?: (n: Notes) => string | false;
  run: (n: Notes, k: Settings, hand: Hand, c: Context) => string | Result;
  /** What the mentor says if this is the next thing not yet done. */
  tip: string;
}
export interface Recipe {
  id: RecipeId; title: string; drawing: string[]; ops: Op[];
  /** Why it cannot be handed in yet, if parts of it are missing. */
  missing: (n: Notes) => string | false;
  measured: (n: Notes) => Record<string, number>;
  faults: (n: Notes) => Fault[];
}
export interface Entry { op: string; name: string; set: string; saw: string }
export interface Article { recipe: RecipeId; serial: number; n: Notes; log: Entry[]; scrapped?: string; asked: number }

export const num = (n: Notes, k: string, or = 0): number => typeof n[k] === 'number' ? n[k] as number : or;
export const yes = (n: Notes, k: string): boolean => n[k] === true;
export const dial = (id: string, label: string, unit: string, min: number, max: number, step: number, digits = 0): Dial => ({ id, label, unit, min, max, step, digits });
export const pick = (id: string, label: string, ...choices: string[]): Choice => ({ id, label, choices });
export const fault = (part: RecipeId) => (bad: boolean, step: string, when: When, head: string, why: string, after?: number): Fault[] => bad ? [{ part, step, when, head, why, after }] : [];

/** Dials start at the low end and lists start empty, so a starting value is never a hint. */
export const start = (op: Op): Settings => Object.fromEntries(op.knobs.map((k) => [k.id, isChoice(k) ? '' : k.min]));
/** Every list has been answered. */
export const ready = (op: Op, set: Settings): boolean => op.knobs.every((k) => !isChoice(k) || k.choices.includes(String(set[k.id])));

/** Same part, same question, same answer, so reloading the game cannot reroll a hidden flaw. */
export function luck(serial: number, n: number): number {
  let t = Math.imul(serial ^ Math.imul(n + 1, 0x9e3779b1), 0x85ebca6b);
  t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}
export const newArticle = (recipe: RecipeId, serial: number, from: Notes = {}): Article => ({ recipe, serial, n: { ...from }, log: [], asked: 0 });

export function perform(recipe: Recipe, a: Article, opId: string, set: Settings, hand: Hand = { cover: 1, pace: 0, steady: 1 }, inherited: Fault[] = []): Result {
  const op = recipe.ops.find((o) => o.id === opId);
  if (!op) return { saw: 'No such step.' };
  if (a.scrapped) return { saw: 'This one is scrap. Start another.' };
  const no = op.blocked?.(a.n);
  if (no) return { saw: no };
  const { rig } = hand, k = { ...start(op), ...set, ...rig?.set };
  if (rig) { if (rig.marks.length) a.n[`mark.${op.id}`] = rig.marks.join(' '); else delete a.n[`mark.${op.id}`]; }
  const out = rig?.scrap ? { saw: rig.saw ?? '', scrap: rig.scrap } : op.run(a.n, k, { ...hand, ...rig?.hand }, { luck: (n) => luck(a.serial, n), inherited });
  const r = typeof out === 'string' ? { saw: out } : out;
  if (rig?.saw) r.saw = rig.saw;
  if (r.scrap) a.scrapped = r.scrap;
  a.log.push({ op: op.id, name: op.name, set: op.knobs.map((q) => `${q.label.toLowerCase()} ${shown(q, k[q.id])}`).join(', '), saw: r.saw });
  return r;
}
/** The mentor knows the usual order. It does not know, or say, what you already got wrong. */
export function mentor(recipe: Recipe, a: Article): string {
  a.asked++;
  const next = recipe.ops.find((o) => !a.log.some((e) => e.op === o.id));
  return next ? `${next.name}: ${next.tip}` : 'You have done everything I would do. Whether you did it right, the hardware will tell you.';
}

// ---- steps every oxygen part shares ----
const GAS = pick('gas', 'Gas', 'Shop air', 'Nitrogen', 'Helium');
/** Eight bolts in a circle, numbered round. True if every one was pulled opposite, or nearly opposite, the one before. */
export function crossed(order: number[] = []): boolean {
  if (order.length < 16 || new Set(order).size !== 8) return false;
  return order.every((b, i) => { if (!i || i % 8 === 0) return true; const d = Math.abs(b - order[i - 1]); return Math.min(d, 8 - d) >= 3 || (i % 2 === 0 && Math.min(d, 8 - d) >= 1); });
}
/** Did the bolts come down evenly? A click wrench knows how hard. Without one there is only the order they were pulled in. */
export const snug = (h: Hand): boolean => h.got ? h.got.even === true : crossed(h.map);
/** What went on the stand, from the bottom up: piece number from 1, below zero if it is upside down. */
export const upright = (map: number[], piece: number): boolean => map.includes(piece);
export const inOrder = (map: number[], ...pieces: number[]): boolean => { const at = pieces.map((p) => map.findIndex((m) => Math.abs(m) === p)); return at.every((a, i) => a >= 0 && (!i || a > at[i - 1])); };
/** Weld heat from the current and how fast the torch really moved. */
export const heat = (amps: number, hand: Hand): number => amps / Math.max(0.5, hand.pace);
export const beadLook = (h: number, low: number, high: number, o2: number): string => `${h < low ? 'A narrow, ropy bead' : h > high ? 'A wide, sunken bead' : 'An even bead'}, ${o2 > 500 ? 'gray and crusted at the edges' : o2 > 50 ? 'straw to blue in color' : 'bright silver'}.`;

export const dryOp = (group: string): Op => ({
  id: 'dry', name: 'Dry it', group, knobs: [dial('temp', 'Gas temperature', '°F', 70, 260, 10), dial('hours', 'Time', 'h', 0, 12, 0.5, 1)],
  run: (n, k) => { n.wet = num(n, 'wet') * Math.exp((-Number(k.hours) * (Number(k.temp) - 50)) / 170); const dew = Math.round(-65 + 110 * Math.min(1, num(n, 'wet') * 4)); return `Warm nitrogen through it. The gas coming out has a dew point of ${dew} °F.`; },
  tip: 'water left inside will plug a pinhole. Watch the dew point of the gas coming out, not the clock.',
});
export const leakOp = (group: string, operating: number, holes: (n: Notes) => boolean): Op => ({
  id: 'leak', name: 'Leak test', group, hides: (n) => holes(n) && num(n, 'wet') <= 0.05, knobs: [GAS, pick('how', 'Method', 'Brush on soap solution', 'Submerge in water', 'Helium mass spectrometer'), dial('psi', 'Pressure', 'psi', 0, operating * 2, operating / 20), dial('min', 'Hold', 'min', 1, 10, 1)],
  run: (n, k) => {
    if (k.how === 'Brush on soap solution') n.soap = true;
    if (k.how === 'Helium mass spectrometer' && k.gas !== 'Helium') return 'The detector only sees helium. The needle sits at zero.';
    if (k.gas === 'Shop air') n.oil = true;
    const wasWet = num(n, 'wet') > 0.05, sees = Number(k.psi) >= operating * 0.98 && Number(k.min) >= (k.how === 'Helium mass spectrometer' ? 2 : 5);
    if (k.how === 'Submerge in water') n.wet = Math.max(num(n, 'wet'), 0.15);
    // On the detector itself, what counts is whether the wand went over the hole.
    if (k.known === 'no') return 'The needle did not move. Nobody checked that it could.';
    if (holes(n) && sees && !wasWet && k.heard !== 'no') { n.leakFound = true; return 'A thread of bubbles, one every few seconds, from the same spot.'.replace('A thread of bubbles, one every few seconds,', k.how === 'Helium mass spectrometer' ? 'The needle jumps. Helium is coming' : 'A thread of bubbles, one every few seconds,'); }
    return k.how === 'Helium mass spectrometer' ? 'The needle does not move.' : 'No bubbles.';
  },
  tip: 'full operating pressure, and long enough for a slow leak to make a bubble. NASA has something to say about soap.',
});
export const cleanOp = (group: string): Op => ({
  id: 'clean', name: 'Clean for oxygen', group, knobs: [pick('with', 'Solvent', 'Shop degreaser', 'Chlorinated solvent', 'Filtered oxygen-grade solvent'), dial('rinse', 'Final rinse', 'mL per ft²', 0, 200, 10)],
  run: (n, k) => {
    const good = k.with === 'Filtered oxygen-grade solvent';
    if (k.with === 'Chlorinated solvent') n.chloride = true;
    n.oil = !good; n.grit = !good || Number(k.rinse) < 100; n.wiped = 0; n.open = true; n.cleaned = true;
    n.wet = Math.max(num(n, 'wet'), 0.02);
    return `Flushed and drained. ${Number(k.rinse) ? 'The rinse is in the sample jar.' : 'No rinse sample was taken.'}`;
  },
  tip: 'the last rinse is also the sample the lab counts, so there has to be enough of it.',
});
export const countOp = (group: string): Op => ({
  id: 'count', name: 'Send the rinse to the lab', group, knobs: [], blocked: (n) => !yes(n, 'cleaned') && 'There is no rinse sample.',
  run: (n) => { const bad = yes(n, 'grit'); return `Per square foot: ${bad ? 3400 : 610} particles of 25 to 50 microns, ${bad ? 41 : 9} of 100 to 180, ${bad ? 6 : 0} over 350. Residue ${yes(n, 'oil') ? '4.2' : '0.3'} mg.`; },
  tip: 'compare the count with the cleanliness level on the drawing. The levels are in the library.',
});
export const lightOp = (group: string): Op => ({
  id: 'light', name: 'Look with the ultraviolet lamp', group, knobs: [], hand: 'sweep',
  run: (n, _k, h) => h.cover < 0.8 ? `You looked at about ${Math.round(h.cover * 100)} percent of it. Nothing glowed there.` : yes(n, 'oil') ? 'A smear glows pale blue.' : 'Nothing glows.',
  tip: 'oil glows under the lamp. Look at all of it.',
});
export const bagOp = (group: string): Op => ({
  id: 'bag', name: 'Seal it up', group, knobs: [pick('how', 'Cover', 'Shop tape over the openings', 'Rags in the openings', 'Clean bags, purged with nitrogen')],
  run: (n, k) => { n.open = false; if (k.how !== 'Clean bags, purged with nitrogen') { n.oil = true; n.grit = true; } return 'Covered and tagged.'; },
  tip: 'clean only stays clean if nothing gets in. The cover must not be dirt itself.',
});
/** What dirt, grease and water do in an oxygen part, whichever part it is. */
export function dirt(part: RecipeId, n: Notes, name: string): Fault[] {
  const f = fault(part);
  return [
    ...f(!yes(n, 'cleaned') || yes(n, 'oil'), 'Clean for oxygen', 'ignition', `Fire in the ${name}`, 'Oil was left inside. In high-speed oxygen it lit and took the metal with it.', 1),
    ...f(!yes(n, 'oil') && yes(n, 'cleaned') && yes(n, 'grit'), 'Clean for oxygen', 'ignition', `Fire in the ${name}`, 'A metal chip came loose, hit a wall in the oxygen stream and lit.', 6),
    ...f(yes(n, 'cleaned') && yes(n, 'open'), 'Seal it up', 'ignition', `Fire in the ${name}`, 'It was cleaned, then left open in the shop. Dust and grease settled inside.', 4),
    ...f(num(n, 'wet') > 0.05, 'Dry it', 'fill', `Ice in the ${name}`, 'Water left inside froze when the oxygen came in and blocked the flow.'),
    ...f(yes(n, 'chloride'), 'Clean for oxygen', 'climb', `The ${name} cracked`, 'Chlorides from the solvent stayed in the crevices. The thin metal cracked along its grain boundaries.', 60),
    ...f(yes(n, 'soap'), 'Leak test', 'climb', `The ${name} cracked`, 'Soap solution was left on it. NASA warns it can cause stress corrosion.', 70),
  ];
}
