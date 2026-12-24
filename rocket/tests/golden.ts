import { DESIGN } from '../src/sim/shop/design';
import type { Program } from '../src/sim/program';
import { RECIPES } from '../src/sim/shop';
import { luck, type Hand, type RecipeId, type Settings } from '../src/sim/shop/process';

/** How a careful person who read the library would do it. Hidden values are measured first, as they would be in the shop. */
export type Do = [op: string, set?: Settings | ((said: Record<string, string>) => Settings), hand?: Hand | 'best' | ((op: string) => Feel)];
/** Turn the handwheel until the needle reads this. */
type Feel = { until: number };
const pace = (p: number): Hand => ({ cover: 1, pace: p, steady: 0.9 });
const near = (v: number, step: number) => Math.round(v / step) * step;
const near2 = (_op: string, until: number): Feel => ({ until });
/** Eight bolts, across and across, twice. */
export const STAR: Hand = { cover: 1, pace: 0, steady: 1, map: [0, 4, 2, 6, 1, 5, 3, 7, 0, 4, 2, 6, 1, 5, 3, 7] };
const CAST = { metal: 'A357 aluminum', ox: 50.5, fuel: 87.5, fillet: 2.5 };
const read = (s: string) => Number(s.match(/-?\d+\.\d+/)![0]);
const clean: Do[] = [['clean', { with: 'Filtered oxygen-grade solvent', rinse: 120 }], ['count'], ['light'], ['dry', { temp: 200, hours: 6 }], ['bag', { how: 'Clean bags, purged with nitrogen' }]];
export { DESIGN };
export const GOLDEN: Record<RecipeId, Do[]> = {
  s1Tank: [
    ['plate', { metal: '2219-T87 aluminum' }], ['sample'], ['mill', { wall: 3, land: 2.2, wide: 1.5 }], ['gauge'], ['mill', (s) => ({ wall: near(2 - (read(s.gauge) - 3), 0.05), land: 2.2, wide: 1.5 })], ['gauge'], ['disk', { across: 1.41 }], ['domes', { how: 'Form it soft, then age it' }], ['bulkhead', { how: 'Honeycomb sandwich, pumped down and sealed' }],
    ['edges', { how: 'Scrape to bright metal, then wipe', wait: 4 }], ['fit', {}, 'best'], ['trial', { gap: 0.01 }], ['weld', (s) => ({ rpm: 300, gap: near(0.005 - (read(s.trial) - 0.01), 0.001) }), pace(5)], ['exit', { how: 'Friction plug weld' }], ['phased'], ['baffles', { rings: 8 }], ['vortex', { how: 'Cross of radial vanes' }],
    ['proof', { fluid: 'De-ionized water with inhibitor', psi: 57, min: 5 }], ['dry', { temp: 200, hours: 6 }], ['leak', { gas: 'Helium', how: 'Helium mass spectrometer', psi: 60, min: 5 }], ['coat', { how: 'Conversion coat and primer' }], ['foam', { mm: 20, humid: 30 }], ...clean,
  ],
  fuelLine: [
    ['tube', { metal: '304L stainless', wall: 0.05 }], ['bend', { radius: 3, fill: 'Mandrel' }], ['flex', { how: 'Gimbaled bellows', cold: 0.1 }], ['manifold', { how: 'Ring, all the same length' }], ['screen', { kind: 'Pleated woven screen', mesh: 0.01 }], ['weld', { amps: 40, argon: 12 }, pace(5)], ['xray'], ['clamps', { gap: 20 }], ['route', { gap: 3, foam: 'Foam' }], ['bond', { how: 'Copper braid at both ends' }],
    ['proof', { fluid: 'Water', psi: 90, min: 5 }], ['dry', { temp: 200, hours: 6 }], ['leak', { gas: 'Helium', how: 'Helium mass spectrometer', psi: 60, min: 5 }], ['flush', { with: 'Filtered solvent', times: 3 }], ['bag', { how: 'Clean bags, purged with nitrogen' }],
  ],
  press: [
    ['liner', { metal: '6061 aluminum', wrap: 'Carbon fiber' }], ['wind', { tension: 8, layers: 9 }, pace(6)], ['cure', { temp: 280, hours: 5 }], ['burst'], ['proof', { fluid: 'Water', psi: 3950 }], ['regulator', {}, (s) => near2(s, 42.5)], ['lockup', { min: 15 }], ['relief', { open: 49.5 }], ['filter', { kind: 'Etched disk stack' }], ['start', { how: 'Flow limiter' }], ['valve', { how: 'Two side by side' }],
    ['check', { how: 'Two check valves each, tested' }], ['diffuser', { how: 'Diffuser' }], ['plumb', {}, STAR], ['dry', { temp: 200, hours: 6 }], ['leak', { gas: 'Helium', how: 'Helium mass spectrometer', psi: 3150, min: 5 }], ['gas', { grade: 'Dry, certified, 5 ppm water' }], ['blow'], ...clean,
  ],
  pump: [
    ['shaft', { metal: 'Inconel 718', dia: 26 }], ['impeller', CAST], ['dye', { views: 8 }], ['wheel', { metal: 'Inconel 718', tip: 0.005, root: 0.03 }], ['spin', { rpm: 55000, state: 'All drilled first' }], ['balance', {}, 'best'], ['balance', {}, 'best'], ['shrink', { fit: 0.0025, heat: 340 }], ['bearing', { cage: 'Glass and Teflon', balls: 'Grade 10', preload: 100, wash: 'Oxygen-grade solvent, then dry nitrogen' }],
    ['lap', { grit: 15 }], ['lap', { grit: 5 }], ['lap', { grit: 5 }], ['lap', { grit: 5 }], ['lap', { grit: 5 }], ['flat'], ['seal', { how: 'Two seals, helium fed between, drained both sides', back: 'Holes to its back face' }], ['stack'], ['liner', { metal: 'Kel-F plastic', clear: 0.008 }], ['close', {}, STAR], ['lock', { how: 'Bent tabs, new' }], ['feel'],
    ['leak', { gas: 'Helium', how: 'Helium mass spectrometer', psi: 1300, min: 5 }], ['cold', { chill: 15, rpm: 45000, secs: 30 }], ...clean,
  ],
  valves: [
    ['body', { metal: '347 stainless' }], ['ball', { grit: 10 }], ['ball', { grit: 5 }], ['ball', { grit: 5 }], ['vent', { where: 'To the tank side when shut' }], ['burrs', { look: '10x microscope' }], ['seal', { kind: 'Kel-F', squeeze: 0.009, spring: 'Spring behind the seal' }], ['lube', { with: 'Oxygen-safe fluorinated grease' }], ['stack'], ['build', { fail: 'Pushes it shut', push: 'Guide sleeve over the port edges' }], ['cycle', { times: 50 }],
    ['time', { open: 0.022, close: 0.03 }], ['time', (s) => ({ open: near(0.022 * (Number(s.time.match(/in (\d+) ms/)![1]) / 150) ** (1 / 0.9), 0.002), close: 0.03 })], ['switch', { how: 'The ball stem' }], ['warm', { psi: 500 }], ['cold', { psi: 500, soak: 30 }], ['surge'], ...clean,
  ],
  gasgen: [
    ['body', { metal: 'Hastelloy X', mix: 7 }], ['mr', { mr: 0.36 }], ['jet', { dia: 2.8 }], ['spark', { kind: 'Spark torch, two exciters' }], ['gap', {}, (s) => near2(s, 0.035)], ['pot', { how: 'Potted solid' }], ['sparks', { where: 'A vacuum tank' }], ['duct', { how: 'Tube with a bellows', seal: 'Pressure-assisted metal seal' }], ['bolt', {}, STAR], ['leak', { gas: 'Helium', how: 'Helium mass spectrometer', psi: 900, min: 5 }],
    ['burn', { secs: 5 }], ['jet', (s) => ({ dia: near(2.8 * Math.sqrt(100 / Number(s.burn.match(/Power (\d+)/)![1])), 0.05) })], ['burn', { secs: 30 }], ['swab'], ...clean,
  ],
  downcomer: [
    ['stock', { metal: '321 stainless' }], ['flange', { blank: '321 vacuum-melted forging' }], ['edges', { brush: 'Stainless brush', wipe: 'Acetone' }], ['roll', { dia: 4.5 }], ['purge', { min: 15 }], ['seam', { amps: 45 }, pace(6.5)],
    ['expand', { to: 4.514 }], ['mic'], ['gloves'], ['form', { metal: '321 stainless', how: 'Formed with water pressure', wall: 0.014, folds: 12 }], ['brace'], ['neck'], ['trim', (s) => ({ at: Math.round(read(s.neck) * 200) / 200 })], ['liner', { how: 'Liner welded at the upstream end' }],
    ['join', { amps: 45 }, pace(6.5)], ['xray'], ['ball', { ball: 4.44 }], ['proof', { fluid: 'De-ionized water', psi: 180, cycles: 5, min: 2 }], ['dry', { temp: 200, hours: 6 }], ['leak', { gas: 'Helium', how: 'Helium mass spectrometer', psi: 100, min: 5 }],
    ['repair', { amps: 45 }, pace(6.5)], ['proof', { fluid: 'De-ionized water', psi: 180, cycles: 5, min: 2 }], ['dry', { temp: 200, hours: 6 }], ['leak', { gas: 'Helium', how: 'Helium mass spectrometer', psi: 100, min: 5 }],
    ['unbrace'], ['move', { by: 0.3 }], ['brace'], ...clean, ['insulate', { how: 'Foam' }], ['bubble', { at: 'At the bottom' }], ['gap', { gap: 0.25 }], ['unbrace'],
  ],
  design: [['size', DESIGN.size], ['inject', DESIGN.inject], ['cool', DESIGN.cool], ['quiet', DESIGN.quiet], ['solve']],
  injector: [
    ['blank', { stock: '347 stainless, vacuum-melted forging' }], ['ultra', { grid: 0.1 }], ['manifold', { web: 0.12 }], ['drill', { how: 'Spark erosion, spinning electrode', guide: 'Drill bushing' }], ['ream', { dia: 0.095, land: 0.45 }], ['entry', { how: 'Round and polish' }],
    ['deburr', { how: 'Polish, rod through, polish again' }], ['scope'], ['tip', { angle: 4, recess: 0.15 }], ['prep', { how: 'Alkaline wash and purified rinse' }], ['load', { alloy: 'Nickel-gold', gap: 0.002, joint: 'Double, vented between' }],
    ['furnace', { air: 'Hydrogen', dew: -80, temp: 1800, hold: 10, swap: 500 }], ['center'], ['bend', (s) => ({ by: Math.round(read(s.center) * 2000) / 2000 })], ['face', { fix: 'Small spot welds', holes: 'Spark erosion', slack: 0.02 }],
    ['leak', { gas: 'Helium', how: 'Helium mass spectrometer', psi: 1200, min: 5 }], ['flow', { back: 300 }], ...clean,
  ],
  chamber: [
    ['liner', { metal: 'Copper-chromium-zirconium' }], ['turn', { throat: 51.9 }], ['sound'], ['mill', (s) => ({ count: 100, width: 0.7, deep: Math.round((read(s.sound) - 0.82) * 20) / 20 })], ['deburr'], ['fill', { finish: 'Shave it flush with the ribs' }], ['silver', { with: 'Silver powder, wax only' }], ['gloves'],
    ['activate', { how: 'Anodic clean in sulfuric acid', wait: 2 }], ['plate', { density: 25, hours: 130, nights: 'Keep it running' }], ['coupon'], ['melt', { temp: 250, hours: 10, flush: 'Hot solvent' }], ['air'], ['manifolds', { how: 'Electron beam weld' }], ['gauge'], ['hone', { to: 52 }],
    ['proof', { fluid: 'De-ionized water', psi: 1920 }], ['dry', { temp: 200, hours: 6 }], ['leak', { gas: 'Helium', how: 'Helium mass spectrometer', psi: 1440, min: 5 }], ...clean.filter(([o]) => !['count', 'light'].includes(o)),
  ],
  s2Engine: [
    ['stack'], ['join', { seal: 'Metal seal in a groove', order: 'Star pattern, three passes', torque: 200 }], ['leak', { gas: 'Nitrogen', how: 'Submerge in water', psi: 950, min: 5 }], ['gimbal', { shim: 0 }], ['gimbal', (s) => ({ shim: Math.round(read(s.gimbal) / 12 / 0.005) * 0.005 })], ['cold'],
    ['trim', (s) => ({ dia: Math.round(500 * 0.3 * (read(s.cold) / 3.4) ** (1 / 1.6)) / 500 })], ['cold'], ['timing', { first: 'Fuel', lead: 200, spark: 300 }], ['purge', { gas: 'Dry nitrogen', chill: 10 }], ['fire', { secs: 5 }], ['after', { min: 30 }], ['fire', { secs: 80 }], ['look'], ['after', { min: 30 }], ['bag', { how: 'Clean bags, purged with nitrogen' }],
  ],
  tvc: [
    ['bearing', { metal: '17-4 stainless', liner: 'Woven Teflon liner' }], ['motor', { kind: 'Brushless motor and ball screw', wind: 'Two, separate drivers' }], ['gear', { ratio: 125 }], ['stops', { deg: 5.5 }], ['hoses', { how: 'Loops through the pivot' }], ['mount', { lock: 'Safety wire' }, STAR], ['null', {}, 'best'], ['wire', { way: 'Red to A, black to B' }], ['gain', { gain: 20 }],
    ['step', { load: 2.8 }], ['wire', (s) => ({ way: /humming/.test(s.step) ? 'Red to B, black to A' : 'Red to A, black to B' })], ['step', { load: 2.8 }], ['polarity', { how: 'The nozzle itself' }], ['flip'], ['sign'], ['life', { cycles: 400 }],
  ],
  interstage: [
    ['skin', { kind: 'Skin with stringers', metal: '7075-T6 aluminum' }], ['bend', { temper: 'Soft, then heat treat', nose: 10, angle: 90 }], ['drill', { how: 'The mating ring as a guide', ream: 0.3 }], ['joint', { kind: 'Frangible joint with a crushable tube', catch: 'Caught and held' }], ['fire', { how: 'Two, on separate wires', safe: 'Shorted by a safing plug' }], ['shock', { hz: 80 }], ['gauge', { lot: 24 }], ['springs', { count: 8, how: 'Closest matched set', squeeze: 60 }], ['rails', { gap: 100 }], ['vents', { count: 12, where: 'On the smooth wall' }], ['test', { how: 'Hang both halves and film it' }], ['fresh'], ['safing'],
  ],
  harness: [
    ['wire', { awg: 12, skin: 'Crosslinked fluoropolymer' }], ['strip', { with: 'Thermal stripper' }], ['crimp', { die: '12', extra: 'Nothing else' }], ['pull'], ['shield', { how: 'One end' }], ['clamp', { gap: 8, edge: 'Rubber grommets' }], ['battery', { kind: 'Lithium-ion, 3.6 V a cell', cells: 8, ah: 10 }], ['warm', { how: 'Heater and blanket, vented' }], ['plugs', {}, 'best'], ['ring'], ['hipot', { volts: 600 }], ['load', { min: 25 }], ['charge'],
    ['ftsbox', { how: 'Two, each with its own battery', ant: 'Two, on opposite sides' }], ['ftstest', { how: 'An inert plug' }], ['covers'],
  ],
  gnc: [
    ['gyros', { kind: 'Fiber optic', count: 3 }], ['mount', { way: 'Toward the nose', fit: 'Turn it round', soft: 'Damped rubber mounts' }], ['which'], ['still', { min: 45, temp: 'Cold, room and hot' }], ['tap', { how: 'Hang it, hit it, listen' }], ['notch', (s) => ({ hz: near(read(s.tap) * 0.92, 0.1) })], ['gains', { kp: 1.2, kd: 1.2 }], ['sim', { tanks: 'Full' }], ['sim', { tanks: 'Nearly empty' }],
    ['units', { units: 'SI, written on both sides' }], ['word', { bits: 24, per: 100 }], ['stage', { on: 'When thrust has really gone' }], ['vote', { how: 'Take the middle one' }], ['monte', { runs: 1000 }], ['loop', { what: 'Computer, gyros and actuators' }],
  ],
  fairing: [
    ['skin', { kind: 'Carbon and epoxy', plies: 4 }], ['core', { kind: 'Aluminum honeycomb, pierced walls', mm: 25 }], ['thaw', { hours: 12, out: 2 }], ['glass', { how: 'One ply of glass' }], ['lay', { angle: 'Four directions, mirrored' }], ['bag', { vac: 'Full vacuum, checked for 10 minutes' }], ['cure', { temp: 270, psi: 40, ramp: 4 }], ['tap', { with: 'Ultrasound' }], ['coupon'], ['trim', { how: 'Diamond router on a rail' }, pace(6)], ['cork', { mm: 4 }],
    ['vents', { count: 10, where: 'On the straight side', flap: 'Filter' }], ['quiet', { how: 'Melamine foam, bagged' }], ['latch', { kind: 'Pneumatic, two supplies', push: 4 }], ['open'], ['close', { how: 'Vacuum and solvent wipe, under black light' }],
  ],
};
export const ORDER: RecipeId[] = ['s1Tank', 'downcomer', 'fuelLine', 'press', 'design', 'injector', 'chamber', 'pump', 'valves', 'gasgen', 's2Engine', 'tvc', 'interstage', 'harness', 'gnc', 'fairing'];

/** Turn a handwheel the way a person would: watch the needle, stop at the best spot. For the balance, change the weight too. */
export function steer(p: Program, id: RecipeId, op: string, set: Settings, until?: number): [Settings, Hand] {
  const spec = RECIPES[id].ops.find((o) => o.id === op)!, a = p.state.work[id]!, L = (n: number) => luck(a.serial, n), hand: Hand = { cover: 1, pace: 0, steady: 1 };
  if (op === 'plugs') { const { plugs, sockets } = spec.ends!(a.n, L); return [set, { ...hand, map: plugs.map((_, i) => sockets.indexOf(`J${i + 1}`)) }]; }
  const at = (k: Settings, turn: number) => Math.abs(Number(spec.feel!(a.n, k, turn, L).match(/-?[\d.]+/)![0]) - (until ?? 0));
  let best = { v: Infinity, k: set, turn: 0 };
  for (const k of op === 'balance' ? Array.from({ length: 151 }, (_, i) => ({ mg: i })) : [set]) for (let turn = -1080; turn <= (op === 'balance' ? 360 : 2520); turn += op === 'balance' ? 10 : 1) { const v = at(k, turn); if (v < best.v) best = { v, k, turn }; }
  return [best.k, { ...hand, turn: best.turn }];
}

/** Make one part by the book, with any steps left out or swapped, and hand it in. */
export function make(p: Program, id: RecipeId, change: Record<string, Do | null> = {}): string | null {
  const said: Record<string, string> = {};
  if (id === 'injector') for (let i = 0; i < 12; i++) { p.step(id, 'blank', { stock: '347 stainless, vacuum-melted forging' }); if (p.step(id, 'ultra', { grid: 0.1 })!.saw.match(/^Only|Nothing marked/)) break; }
  const plates = id === 's1Tank' && !('plate' in change) && !('sample' in change); if (plates) for (let i = 0; i < 12; i++) { p.step(id, 'plate', { metal: '2219-T87 aluminum' }); if (Number(p.step(id, 'sample', {})!.saw.match(/\d+/)![0]) >= 350) break; }
  let skipping = 0;
  for (const step of GOLDEN[id]) {
    // Only fix what a test found.
    if (step[0] === 'repair') { if (said.leak === 'The needle does not move.' && !('repair' in change)) { skipping = 3; continue; } }
    if (skipping) { skipping--; continue; }
    const [op, given, how] = step[0] in change ? change[step[0]] ?? [''] : step;
    if (!op || (id === 'injector' && ['blank', 'ultra'].includes(step[0]) && !(step[0] in change)) || (plates && ['plate', 'sample'].includes(step[0]))) continue;
    // Only swap the sign if the nozzle was seen to go the wrong way.
    if (op === 'flip' && !/UP mark/.test(said.polarity ?? '') && !('flip' in change)) continue;
    let set = typeof given === 'function' ? given(said) : given ?? {}, hand: Hand | undefined;
    if (how === 'best') [set, hand] = steer(p, id, op, set); else if (typeof how === 'function') [set, hand] = steer(p, id, op, set, how(op).until); else hand = how;
    if (id === 'pump' && op === 'dye' && !('dye' in change)) for (let i = 0; i < 12 && p.state.work.pump!.n.void; i++) { p.step(id, 'dye', set as Settings); p.step(id, 'impeller', CAST); }
    const r = p.step(id, op, set as Settings, hand);
    if (!r) return 'Not allowed'; said[op] = r.saw;
    if (p.state.work[id]?.scrapped) return p.state.work[id]!.scrapped!;
  }
  return p.handIn(id);
}
export function teach(p: Program): void { for (const id of ORDER) { const no = make(p, id); if (no) throw new Error(`${id}: ${no}`); if (p.badFeatures(id).length) throw new Error(`${id} ${JSON.stringify(p.get(id).measured)}`); p.accept(id); } }
