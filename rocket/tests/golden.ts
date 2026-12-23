import type { Program } from '../src/sim/program';
import type { Hand, RecipeId, Settings } from '../src/sim/shop/process';

/** How a careful person who read the library would do it. Hidden values are measured first, as they would be in the shop. */
export type Do = [op: string, set?: Settings | ((said: Record<string, string>) => Settings), hand?: Hand];
const pace = (p: number): Hand => ({ cover: 1, pace: p, steady: 0.9 });
const read = (s: string) => Number(s.match(/-?\d+\.\d+/)![0]);
const clean: Do[] = [['clean', { with: 'Filtered oxygen-grade solvent', rinse: 120 }], ['count'], ['light'], ['dry', { temp: 200, hours: 6 }], ['bag', { how: 'Clean bags, purged with nitrogen' }]];
export const DESIGN = { size: { pc: 65, mr: 3.4, film: 2 }, inject: { drop: 15 }, cool: { count: 100, width: 0.7, depth: 3, wall: 0.7 }, quiet: { cavity: 39 } };
export const GOLDEN: Record<RecipeId, Do[]> = {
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
    ['join', { seal: 'Metal seal in a groove', order: 'Star pattern, three passes', torque: 200 }], ['leak', { gas: 'Nitrogen', how: 'Submerge in water', psi: 950, min: 5 }], ['gimbal', { shim: 0 }], ['gimbal', (s) => ({ shim: Math.round(read(s.gimbal) / 12 / 0.005) * 0.005 })], ['cold'],
    ['trim', (s) => ({ dia: Math.round(500 * 0.3 * (read(s.cold) / 3.4) ** (1 / 1.6)) / 500 })], ['cold'], ['timing', { first: 'Fuel', lead: 200, spark: 300 }], ['purge', { gas: 'Dry nitrogen', chill: 10 }], ['fire', { secs: 5 }], ['after', { min: 30 }], ['fire', { secs: 80 }], ['look'], ['after', { min: 30 }], ['bag', { how: 'Clean bags, purged with nitrogen' }],
  ],
};
export const ORDER: RecipeId[] = ['downcomer', 'design', 'injector', 'chamber', 's2Engine'];

/** Make one part by the book, with any steps left out or swapped, and hand it in. */
export function make(p: Program, id: RecipeId, change: Record<string, Do | null> = {}): string | null {
  const said: Record<string, string> = {};
  if (id === 'injector') for (let i = 0; i < 12; i++) { p.step(id, 'blank', { stock: '347 stainless, vacuum-melted forging' }); if (p.step(id, 'ultra', { grid: 0.1 })!.saw.startsWith('Only')) break; }
  let skipping = 0;
  for (const step of GOLDEN[id]) {
    // Only fix what a test found.
    if (step[0] === 'repair') { if (said.leak === 'The needle does not move.' && !('repair' in change)) { skipping = 3; continue; } }
    if (skipping) { skipping--; continue; }
    const [op, set, hand] = step[0] in change ? change[step[0]] ?? [''] : step;
    if (!op || (id === 'injector' && ['blank', 'ultra'].includes(step[0]) && !(step[0] in change))) continue;
    const r = p.step(id, op, typeof set === 'function' ? set(said) : set ?? {}, hand);
    if (!r) return 'Not allowed'; said[op] = r.saw;
    if (p.state.work[id]?.scrapped) return p.state.work[id]!.scrapped!;
  }
  return p.handIn(id);
}
export function teach(p: Program): void { for (const id of ORDER) { const no = make(p, id); if (no) throw new Error(`${id}: ${no}`); if (p.badFeatures(id).length) throw new Error(`${id} ${JSON.stringify(p.get(id).measured)}`); p.accept(id); } }
