import type { Fault } from '../shop/process';
import type { Sum } from '../office/sizing';

/**
 * The paper a real program does before and between the hardware: which rocket to build at all, what the sky does to it,
 * how big a crack may live in it, and whether its pipes and its body can shake each other. Methods are NASA's. The
 * numbers are worked for this rocket, and the loads are our estimates.
 */
const G = 9.80665, S = (id: string, title: string, ask: string, unit: string, digits: number, given: string[], hint: string, example: string, answer: number, within: number, slips: [number, string][], why: string): Sum => ({ id, title, ask, unit, digits, given, hint, example, answer, within, slips, why });

// ---- which rocket
export type Idea = 'pumps' | 'squeeze' | 'solid' | 'hydrogen';
export const IDEAS: { id: Idea; name: string; what: string; facts: [string, string][] }[] = [
  { id: 'pumps', name: 'Two stages, pumps', what: 'Oxygen and methane. Thin tanks at 45 psi. A small turbine drives the pumps.', facts: [['On the pad', '12.8 t'], ['Can lift', '285 kg'], ['Never flown before', '1: the small pump'], ['Hardest push', '6.9 g'], ['Can be fired before it flies', 'yes']] },
  { id: 'squeeze', name: 'Two stages, no pumps', what: 'The same liquids, pushed out of the tanks by gas at 450 psi. Hardly a moving part in it.', facts: [['On the pad', '13.9 t'], ['Can lift', 'work it out'], ['Never flown before', 'none'], ['Hardest push', '5.0 g'], ['Can be fired before it flies', 'yes']] },
  { id: 'solid', name: 'Three solid motors', what: 'Like big fireworks. Cheap, and ready for years. Once lit they burn to the end.', facts: [['On the pad', '16.5 t'], ['Can lift', '190 kg'], ['Never flown before', 'none'], ['Hardest push', 'work it out'], ['Can be fired before it flies', 'not the one you fly']] },
  { id: 'hydrogen', name: 'Hydrogen on top', what: 'Our stage 1, with a hydrogen stage 2. The best specific impulse there is, at −253 °C.', facts: [['On the pad', '11.9 t'], ['Can lift', '410 kg'], ['Never flown before', '4: pump, tank foam, valves, vent'], ['Hardest push', '6.2 g'], ['Can be fired before it flies', 'yes']] },
];
export type Reason = 'weight' | 'push' | 'new' | 'dear';
export const REASONS: [Reason, string][] = [['weight', 'Its tanks are too heavy. It never reaches orbit'], ['push', 'It pushes harder than the satellite can stand'], ['new', 'Too much of it has never flown'], ['dear', 'It costs more on the pad']];
export const KILLER: Partial<Record<Idea, Reason>> = { squeeze: 'weight', solid: 'push', hydrogen: 'new' };
const wall = (2 * 3.1e6 * 2840) / (200e6 * 825) * 100, squeezed = 285 * G * Math.log(13905 / 4505) + 318 * G * Math.log(2630 / 580), last = 40000 / (450 * G);
export const conceptSums: Sum[] = [
  S('tank', 'Tanks for a rocket with no pumps', 'How many kilograms of tank wall does every 100 kg of propellant need, at 450 psi?', 'kg', 1, ['450 psi is 3.1 MPa', 'A weld may carry 200 MPa', 'Aluminum 2,840 kg/m³. The two liquids together 825 kg/m³', 'For any long round tank: wall ÷ contents = 2 p ρ(wall) ÷ (σ ρ(liquid))'], 'The size of the tank drops out. Only pressure, strength and the two densities are left.', '1 MPa, 150 MPa, 2,700 and 1,000 kg/m³: 2 × 1 × 2,700 ÷ (150 × 1,000) = 3.6 kg for 100.', wall, 0.02, [[wall / 2, 'The pull round a tank is p R ÷ t. Work it through and a 2 stays on top.'], [wall / 100, 'That is for 1 kg. We asked for 100.']], 'Ours, at 45 psi, need about a tenth of that. The pumps weigh less than the wall they save. That is why they are there.'),
  S('squeezed', 'Speed without pumps', 'How much speed do both stages of the pumpless rocket give together?', 'm/s', 0, ['Stage 1: 13,905 kg at liftoff, 4,505 kg when it runs dry, 285 s', 'Stage 2: 2,630 kg at its start, 580 kg at its end, 318 s', 'g = 9.807 m/s²'], 'The rocket equation, once for each stage. Then add.', '300 s, 10 t to 4 t, then 320 s, 3 t to 1 t: 2,696 + 3,448 = 6,144 m/s.', squeezed, 0.012, [[squeezed / G, 'Specific impulse needs g beside it.'], [285 * G * Math.log(13905 / 4505), 'That is stage 1 alone.']], 'It needs about 9,100. It falls more than a kilometer a second short, and no satellite is light enough to fix that.'),
  S('last', 'The last push of a solid motor', 'The third motor cannot be turned down. How hard does it push just before it burns out?', 'g', 1, ['Thrust 40 kN to the end', 'Motor case and satellite, empty: 450 kg'], 'Push over mass, then over 9.807 to get it in g.', '20 kN on 500 kg: 40 m/s² = 4.1 g.', last, 0.015, [[last * G, 'That is in m/s². Divide by 9.807.']], 'The satellite is good for 8 g. A liquid engine can throttle or shut down. This cannot.'),
  S('luck', 'Four new things at once', 'If each new thing has an 80% chance of working first time, what is the chance that all four do?', '%', 0, ['Four new things', '80% each, and none depends on another'], 'They all have to work. Chances multiply.', 'Three at 90%: 0.9 × 0.9 × 0.9 = 73%.', 0.8 ** 4 * 100, 0.02, [[20, 'Chances multiply. They do not subtract.'], [320, 'Chances multiply. They do not add.']], 'A first rocket should have one or two new things in it, no more. The rest should be dull.'),
  S('spare', 'Room to grow', 'How much more could ours lift than the job needs, as a percent of the job?', '%', 0, ['It can lift 285 kg', 'The satellite is 150 kg'], 'What is spare, over what is needed.', '200 kg for a 160 kg job: 25%.', 90, 0.02, [[190, 'Take the 100 percent off.'], [(135 / 285) * 100, 'Over the job, not over what it can lift.']], 'NASA’s guide asks for at least 20% at this stage, because everything gets heavier once it is real.'),
];

// ---- what the sky does
export type Sort = 'always' | 'chance' | 'never';
export const SORTS: [Sort, string][] = [['always', 'Always there'], ['chance', 'Comes and goes'], ['never', 'Another moment']];
export interface Push { id: string; name: string; axial: number; bend: number; right: Sort; why: string }
export const PUSHES: Push[] = [
  { id: 'thrust', name: 'Its own weight and the drag, held up by the engines', axial: 88, bend: 0, right: 'always', why: 'The engines push and the air pushes back for as long as it climbs.' },
  { id: 'wind', name: 'The steady wind on launch day', axial: 0, bend: 21.5, right: 'always', why: 'A balloon measures it that morning. It is there the whole way through.' },
  { id: 'twang', name: 'The jolt when the pad lets go', axial: 14, bend: 9, right: 'never', why: 'That is over a minute before the air is at its hardest.' },
  { id: 'gust', name: 'Gusts', axial: 0, bend: 5.5, right: 'chance', why: 'Nobody knows when one comes, or which way.' },
  { id: 'flutter', name: 'Thrust going up and down', axial: 6, bend: 2.2, right: 'chance', why: 'Nine engines, each with its own flutter.' },
  { id: 'cutoff', name: 'The engines shutting down', axial: 22, bend: 0, right: 'never', why: 'By then it is above nearly all of the air.' },
  { id: 'steer', name: 'Steering, and liquid swinging in the tanks', axial: 3.5, bend: 2.4, right: 'chance', why: 'It answers the gusts, but never in step with them.' },
  { id: 'pad', name: 'Wind while it stands on the pad', axial: 0, bend: 12, right: 'never', why: 'It is not standing on the pad and flying at once.' },
];
const total = (k: 'axial' | 'bend', of = PUSHES) => of.filter((p) => p.right === 'always').reduce((a, p) => a + p[k], 0) + Math.hypot(...of.filter((p) => p.right === 'chance').map((p) => p[k])), plain = (k: 'axial' | 'bend') => PUSHES.filter((p) => p.right !== 'never').reduce((a, p) => a + p[k], 0);
export const AXIAL = total('axial'), BEND = total('bend');
export const loadSums: Sum[] = [
  S('axial', 'Squeeze at the worst moment', 'How hard is the stage 1 tank squeezed end to end, when the air pushes hardest?', 'kN', 1, ['Always there: 88 kN', 'Comes and goes: 6 kN and 3.5 kN'], 'Things that come and go on their own hardly ever peak together. Take the root of the sum of their squares, then add what is always there.', 'Steady 50, comes and goes 3 and 4: 50 + √(9 + 16) = 55.', AXIAL, 0.006, [[plain('axial'), 'You added every peak. They would all have to come at the same instant.'], [Math.hypot(88, 6, 3.5), 'What is always there does not go under the root.'], [88, 'You left out what comes and goes.']], 'This is the 95 kN they put on the tank at the test stand. Now you know where it came from.'),
  S('bend', 'Bending at the worst moment', 'And how hard is it bent?', 'kN·m', 1, ['Always there: 21.5 kN·m', 'Comes and goes: 5.5, 2.2 and 2.4 kN·m'], 'The same way.', 'Steady 10, comes and goes 2, 1 and 2: 10 + √(4 + 1 + 4) = 13.', BEND, 0.008, [[plain('bend'), 'You added every peak. They would all have to come at the same instant.'], [Math.hypot(21.5, 5.5, 2.2, 2.4), 'What is always there does not go under the root.'], [21.5, 'You left out what comes and goes.']], 'The 28 kN·m at the stand. Nearly all of it is wind, which is why they send up a balloon before every launch.'),
  S('lift', 'Squeeze as the pad lets go', 'Is liftoff worse? Work out the squeeze then.', 'kN', 1, ['Always there: 78 kN', 'The jolt as it is let go: 14 kN', 'Thrust going up and down: 6 kN'], 'The jolt and the flutter come and go. They go under the root.', 'Steady 40, comes and goes 6 and 8: 40 + 10 = 50.', 78 + Math.hypot(14, 6), 0.006, [[98, 'You added every peak.']], 'Close, but a little less. Every moment of the flight has to be checked like this. The worst one sizes the metal.'),
];
export const misSorted = (sorted: Record<string, Sort>): Push[] => PUSHES.filter((p) => sorted[p.id] !== p.right);

// ---- cracks
export type Control = 'leaks' | 'proof' | 'count' | 'share';
export const CONTROLS: [Control, string][] = [['leaks', 'It leaks long before it bursts'], ['proof', 'Proof test every one, then keep it covered'], ['count', 'Look for cracks, and count its starts'], ['share', 'If one goes, the others carry it']];
export const RISKY: { id: string; name: string; facts: string; right: Control; why: string }[] = [
  { id: 'tank', name: 'Stage 1 tank', facts: 'Aluminum, 2 mm. A crack runs away only once it is about 50 mm long.', right: 'leaks', why: 'A crack 50 mm long went through a 2 mm wall long ago. You see the leak first.' },
  { id: 'bottle', name: 'Helium bottle', facts: 'Carbon fiber at 3,150 psi. One hard knock breaks fibers you cannot see.', right: 'proof', why: 'It gives no warning and it does not leak first. Prove each one, then let nothing touch it.' },
  { id: 'disc', name: 'Turbine disc', facts: 'Spins fast enough to go through its housing. Every start stretches it once.', right: 'count', why: 'Nothing else carries it and it will not leak. Find the biggest crack that could be there, and know how many starts it has left.' },
  { id: 'latch', name: 'Nose latches', facts: 'Twelve of them. Ten hold the nose shut in the worst air.', right: 'share', why: 'Two can go and it still holds.' },
];
export type Look = 'eye' | 'dye' | 'eddy';
export const LOOKS: Record<Look, { name: string; finds: number; fee: number }> = { eye: { name: 'By eye, with a lens', finds: 5, fee: 2 }, dye: { name: 'Dye that soaks into cracks', finds: 1.9, fee: 12 }, eddy: { name: 'Eddy currents, by machine', finds: 1, fee: 35 } };
export const STARTS = 12, K = 80, PULL = 480, C = 1e-11;
const critical = (K / (1.12 * PULL)) ** 2 / Math.PI * 1000;
/** Starts from a crack this deep, in mm, to the one that runs. The fourth-power law, so it can be done by hand. */
export const lives = (a: number): number => (1 / (a / 1000) - 1 / (critical / 1000)) / (C * (1.12 * PULL) ** 4 * Math.PI ** 2);
export function flawSums(look: Look): Sum[] {
  const a = LOOKS[look].finds, n = lives(a); return [
    S('runs', 'The crack that runs', 'How deep may a crack in the turbine disc get before it runs through the disc at once?', 'mm', 2, ['Pull in the disc at full speed: 480 MPa', 'This metal holds until K = 80 MPa√m', 'For a crack in a surface: K = 1.12 σ √(π a), with a in meters'], 'Solve for a. The crack is the only thing you do not know.', '300 MPa, K = 60: 60 ÷ 336 = 0.1786. Squared, over π: 0.01015 m = 10.2 mm.', critical, 0.015, [[critical * 1.12 ** 2, 'The 1.12 is missing. A crack that opens to the surface is worse.'], [critical / 1000, 'That is in meters.'], [critical * Math.PI, 'The π is still in there.']], 'Below this it grows a little with every start. At this depth it does not grow. It goes.'),
    S('lives', 'Starts left in the disc', `${LOOKS[look].name} finds anything deeper than ${a} mm. So one of ${a} mm may be there now. How many starts until it runs?`, 'starts', 0, [`Now: ${a / 1000} m. The end: your line above, in meters`, 'Growth in one start: 1 × 10⁻¹¹ × K⁴ m', 'Added up over all the starts: N = (1/a − 1/a(end)) ÷ (10⁻¹¹ × (1.12 × 480)⁴ × π²)'], 'Do the bottom first. It is a plain number. Then the two depths, in meters.', 'From 3 mm to 7 mm, bottom 8: (333 − 143) ÷ 8 = 24 starts.', n, 0.03, [[n / 1000, 'Both depths have to be in meters.']], n >= 4 * STARTS ? `It needs ${STARTS}: tests, checkout and the flight. The rule is four times that, ${4 * STARTS}. This passes.` : `It needs ${STARTS}: tests, checkout and the flight. The rule is four times that, ${4 * STARTS}. This does not pass. Look harder for the crack.`),
    S('proof', 'What a proof test tells you', 'A weld in the stage 1 tank would let go at a crack 51.5 mm long. It passes a proof test at 1.25 times flight pressure. How long can a crack in it still be?', 'mm', 1, ['Flight pressure: lets go at 51.5 mm', 'Tested at 1.25 times that', 'K goes with stress, and with the root of the crack'], 'At the higher pressure a smaller crack would have let go. How much smaller?', 'Tested at 1.5 times, 40 mm: 40 ÷ 2.25 = 17.8 mm.', 51.5 / 1.25 ** 2, 0.012, [[51.5 / 1.25, 'The crack is under a root, so the 1.25 is squared.'], [51.5 * 1.25 ** 2, 'A harder test leaves smaller cracks, not bigger.']], 'That is what a proof test is for. It does not show that the tank is strong. It shows how big a flaw can still be hiding.'),
  ];
}

// ---- the pipes and the body
const PSI = 6894.76, AREA = Math.PI * 0.05 ** 2, LONG = 4.27, RHO = 1141, SOUND = 520;
export const VOLUMES = [0.03, 0.1, 0.3, 2], PLACES = ['At the tank', 'Halfway down', 'At the pump inlet'], LOWEST = 5, CLEAR = 1.5;
/** How the whole rocket stretches and shrinks, Hz, and t seconds into the burn. Lighter rings higher. */
export const body = (t: number): number => 21 / Math.sqrt(1 - 0.72 * Math.min(1, t / 130));
export const bare = SOUND / (4 * LONG);
/** The oxygen line with this many liters of gas at its end. */
export const soft = (liters: number): number => Math.sqrt((1.66 * 45 * PSI * AREA) / (RHO * LONG * (liters / 1000))) / (2 * Math.PI);
/** The line's note with this fitted. Only gas right at the pump softens the whole column. */
export const lineNote = (liters: number | null, place: number): number => liters === null ? bare : place === 2 ? Math.min(bare, soft(liters)) : place === 1 ? Math.min(bare, Math.max(soft(liters), bare * 0.82)) : bare;
/** What is wrong with it, or null. */
export function rings(liters: number | null, place: number): string | null { const f = lineNote(liters, place); if (f > body(0) / CLEAR) return f > body(0) ? 'The two notes still cross while it burns.' : 'The two notes are too close at liftoff. The rule here is one and a half times apart.'; return f < LOWEST ? 'Too soft. Below 5 Hz the pump starves at the start, and the steering hears it.' : null; }
export const pogoSums: Sum[] = [
  S('line', 'The note of the oxygen line', 'The line is a pipe open at the tank and shut at the pump, like a clarinet. What note does it ring at?', 'Hz', 1, ['Length 4.27 m', 'Sound goes through liquid with a few bubbles in it at 520 m/s'], 'A pipe with one end shut holds a quarter of a wave.', '10 m at 800 m/s: 800 ÷ 40 = 20 Hz.', bare, 0.012, [[bare * 2, 'That is for a pipe open at both ends.'], [bare * 4, 'A quarter of a wave fits in the pipe, not a whole one.']], 'The body starts at 21 Hz and climbs to 40 as the tanks empty. So at some point they ring together.'),
  S('soft', 'A pocket of gas at the pump', 'Fit a can with 0.3 liters of helium at the pump inlet. What note does the line have now?', 'Hz', 1, ['Gas: 0.0003 m³ at 310,000 Pa. For helium γ = 1.66', 'Pipe: 0.00785 m² across, 4.27 m long', 'Oxygen 1,141 kg/m³', 'f = √(γ p A ÷ (ρ L V)) ÷ 2π'], 'The gas is a spring and the oxygen in the pipe is the weight on it.', '1 liter, 200,000 Pa, 0.01 m², 5 m, 1,000 kg/m³: √(3,320 ÷ 5) ÷ 6.283 = 4.1 Hz.', soft(0.3), 0.015, [[soft(0.3) * 2 * Math.PI, 'That is in radians a second. Divide by 2π.']], 'Now it rings well under the body from start to end. A cup of gas is enough.'),
  S('margin', 'Room before it runs away', 'On the shake rig, 1.00 in at the engine came back as 0.42 round the whole loop. How many decibels short of running away is it?', 'dB', 1, ['It runs away when 1.00 comes back as 1.00 or more', 'Decibels: 20 × log of the ratio'], 'The ratio is 1 over what came back.', '0.25 comes back: 20 × log(4) = 12.0 dB.', 20 * Math.log10(1 / 0.42), 0.015, [[10 * Math.log10(1 / 0.42), 'It is a push, not a power. Use 20.'], [-20 * Math.log10(1 / 0.42), 'Margins are written as a plus.']], 'NASA asks for at least 6 dB. If it were zero, each shake would feed the next one, until something broke.'),
];

/** What wrong paper does to a rocket, once it is in the metal. */
export const paperBreaks = {
  loads: { part: 's1Tank', step: 'Flight loads', when: 'climb', after: 58, head: 'The stage 1 tank buckled', why: 'The loads were added up wrongly, so nobody knew how hard the wind would bend it', mode: 'fold' },
  flaws: { part: 's1Engines', step: 'Crack control', when: 'climb', after: 74, head: 'A turbine disc burst', why: 'It had a crack in it that the check could not have found, and nobody worked out how many starts it had left', mode: 'blade' },
  pogo: { part: 'downcomer', step: 'Pogo', when: 'climb', after: 95, head: 'The oxygen line shook apart', why: 'The line and the body rang at the same note, and each fed the other', mode: 'shaken' },
} satisfies Record<string, Fault>;
