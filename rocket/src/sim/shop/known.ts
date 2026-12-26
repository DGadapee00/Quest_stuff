import { DESIGN } from './design';
import { RECIPES } from './index';
import { shown } from './say';
import { type Article, type Hand, type RecipeId, type Settings } from './process';

/** How a careful person who read the library would do it. Hidden values are measured first, as they would be in the shop. */
export type Do = [op: string, set?: Settings | ((said: Record<string, string>) => Settings), hand?: Hand | 'best' | ((op: string) => Feel)];
/** Turn the handwheel until the needle reads this. */
export type Feel = { until: number };
const pace = (p: number): Hand => ({ cover: 1, pace: p, steady: 0.9 });
const near = (v: number, step: number) => Math.round(v / step) * step;
const near2 = (_op: string, until: number): Feel => ({ until });
/** Eight bolts, across and across, twice. */
export const STAR: Hand = { cover: 1, pace: 0, steady: 1, map: [0, 4, 2, 6, 1, 5, 3, 7, 0, 4, 2, 6, 1, 5, 3, 7] };
export const CAST = { metal: 'A357 aluminum', ox: 50.5, fuel: 87.5, fillet: 2.5 };
export const read = (s: string) => Number(s.match(/-?\d+\.\d+/)![0]);
const clean: Do[] = [['clean', { with: 'Filtered oxygen-grade solvent', rinse: 120 }], ['count'], ['light'], ['dry', { temp: 200, hours: 6 }], ['bag', { how: 'Clean bags, purged with nitrogen' }]];
export const GOLDEN: Record<RecipeId, Do[]> = {
  s1Tank: [
    ['plate', { metal: '2219-T87 aluminum' }], ['sample'], ['mill', { wall: 3, land: 2.2, wide: 1.5 }], ['gauge'], ['mill', (s) => ({ wall: near(2 - (read(s.gauge) - 3), 0.05), land: 2.2, wide: 1.5 })], ['gauge'], ['disk', { across: 1.41 }], ['domes', { how: 'Form it soft, then age it' }], ['bulkhead'], ['bond', { bag: 28, temp: 350, hours: 2 }], ['knock'], ['evac'], ['rim'], ['evac'],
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
    ['time', { open: 0.022, close: 0.03 }], ['time', (s) => ({ open: near(0.022 * (Number(s.time.match(/in (\d+) ms/)![1]) / 150) ** (1 / 0.9), 0.002), close: 0.03 })], ['switch', { how: 'The ball stem' }], ['warm', { psi: 500 }], ['cold', { psi: 500 }], ['surge'], ...clean,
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
    ['stack'], ['join', { seal: 'Metal seal in a groove' }, STAR], ['leak', { gas: 'Nitrogen', how: 'Submerge in water', psi: 950, min: 5 }], ['gimbal', { shim: 0 }], ['gimbal', (s) => ({ shim: Math.round(read(s.gimbal) / 12 / 0.005) * 0.005 })], ['cold'],
    ['trim', (s) => ({ dia: Math.round(500 * 0.3 * (read(s.cold) / 3.4) ** (1 / 1.6)) / 500 })], ['cold'], ['timing', { first: 'Fuel', lead: 200, spark: 300 }], ['purge', { gas: 'Dry nitrogen' }], ['fire', { secs: 5 }], ['after', { min: 30 }], ['fire', { secs: 260 }], ['look'], ['after', { min: 30 }], ['bag', { how: 'Clean bags, purged with nitrogen' }],
  ],
  tvc: [
    ['bearing', { metal: '17-4 stainless', liner: 'Woven Teflon liner' }], ['joint'], ['motor', { kind: 'Brushless motor and ball screw', wind: 'Two, separate drivers' }], ['gear', { ratio: 125 }], ['stops', { deg: 5.5 }], ['hoses', { how: 'Loops through the pivot' }], ['mount', { lock: 'Safety wire' }, STAR], ['null', {}, 'best'], ['wire', { way: 'Red to A, black to B' }], ['gain', { gain: 20 }],
    ['step', { load: 2.8 }], ['wire', (s) => ({ way: /humming/.test(s.step) ? 'Red to B, black to A' : 'Red to A, black to B' })], ['step', { load: 2.8 }], ['polarity'], ['flip'], ['sign'], ['life', { cycles: 400 }],
  ],
  interstage: [
    ['skin', { kind: 'Skin with stringers', metal: '7075-T6 aluminum' }], ['bend', { temper: 'Soft, then heat treat', nose: 10, angle: 90 }], ['drill', { how: 'The mating ring as a guide', ream: 0.3 }], ['joint', { kind: 'Frangible joint with a crushable tube', catch: 'Caught and held' }], ['fire', { how: 'Two, on separate wires', safe: 'Shorted by a safing plug' }], ['shock', { hz: 80 }], ['springs', { squeeze: 60 }], ['rails', { gap: 100 }], ['vents', { count: 12, where: 'On the smooth wall' }], ['test', { how: 'Hang both halves and film it' }], ['fresh'], ['safing'],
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

/** One way through a step that is known to work, set for the piece on the bench. Some settings only come out of a measurement, so those need the measurement first. */
export function showMe(id: RecipeId, opId: string, a?: Article): { set?: Settings; says: string } {
  const { ops } = RECIPES[id], op = ops.find((o) => o.id === opId)!, log = a?.log ?? [], list = GOLDEN[id].filter(([o]) => o === opId), last = (o: string) => log.filter((e) => e.op === o).at(-1), name = (o: string) => ops.find((q) => q.id === o)!.name;
  if (!list.length) return { says: 'On the usual way through, this step is not needed. Its tip says what it is for.' };
  /** What the record would say if the step had been done with these settings, or null if they depend on something. */
  const wrote = (d?: Do): string | null => !d || typeof d[1] === 'function' ? null : ops.find((o) => o.id === d[0])!.knobs.filter((k) => k.id in ((d[1] as Settings) ?? {})).map((k) => `${k.label.toLowerCase()} ${shown(k, (d[1] as Settings)[k.id])}`).join(', '), fixed = (o: string) => GOLDEN[id].find((d) => d[0] === o && typeof d[1] !== 'function');
  const worked = list.find((d) => typeof d[1] === 'function'), base = list.find((d) => typeof d[1] !== 'function'), mine = last(opId), step = worked ? !base || mine?.set === wrote(base) ? worked : base : list[log.filter((e) => e.op === opId).length % list.length];
  const [, given, how] = step, hand = !op.hand ? '' : typeof how === 'function' ? ` Then turn it until it reads ${how(opId).until}.` : how === 'best' && op.hand === 'turn' ? ' Then turn it until the reading is as near zero as it will go.' : ' The rest is in your hands.';
  if (typeof given !== 'function') return { set: given ?? {}, says: op.knobs.length && !Object.keys(given ?? {}).length ? `This one is found by trying. Change the setting a little and watch which way the reading goes.${hand}` : op.knobs.length ? `Set for you.${hand}` : `There is nothing to set.${hand}` };
  let no = ''; const said = new Proxy({}, { get: (_t, o: string) => { const e = last(o), want = wrote(fixed(o)); if (!e) { no ||= `“${name(o)}” comes first. The setting is worked out from what it shows.`; return '0.0'; } if (want && o !== opId && e.set !== want) no ||= `Do “${name(o)}” again first, with ${want}. The setting is worked out from what that shows.`; return e.saw; } }) as Record<string, string>;
  let set: Settings | undefined; try { set = given(said); } catch { no ||= 'That depends on a measurement that did not come out. Measure again first.'; }
  return no ? { says: no } : { set, says: `Set for you, worked out from what you measured.${hand}` };
}
