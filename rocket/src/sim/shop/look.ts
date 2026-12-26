import { LIBRARY } from './library';
import type { RecipeId } from './process';

/** Which page of the shelf answers which steps. A step that is on no page has all it needs in its tip and on the drawing. */
const EVERY: Record<string, string> = { 'Proof and leak tests': 'proof dry leak', 'Clean for oxygen': 'clean count light bag' };
export const PAGE: Record<RecipeId, Record<string, string>> = {
  s1Tank: { 'Metals and weld lands': 'plate mill gauge coat', 'A plate and its papers': 'sample', 'From a flat disk to a dome': 'disk domes', 'A bulkhead that keeps cold from cold': 'bond knock evac rim', 'Two cold liquids': 'bulkhead baffles foam', 'Weld settings': 'edges fit weld', 'Friction stir welding': 'trial', 'Inside the tank': 'vortex' },
  downcomer: { Metals: 'stock flange gloves', Bellows: 'mic neck trim liner brace unbrace', 'Cold and bellows travel': 'form age move gap', 'Welding thin stainless': 'edges purge seam expand join repair', 'Saturn V oxygen lines': 'insulate bubble' },
  fuelLine: { 'Bending tube': 'bend', 'Lines and bends': 'flex manifold screen', Methane: 'weld clamps route bond flush' },
  press: { 'Winding a bottle': 'wind cure burst proof', 'Titanium and oxygen': 'liner', 'Regulators and relief valves': 'regulator lockup relief start check', 'Pressurization systems': 'diffuser gas' },
  design: { 'Thrust and flow': 'size', 'Chug and screech': 'inject', 'Cooling the throat': 'cool', 'Tuning a cavity': 'quiet' },
  injector: { 'Keeping propellants apart': 'blank manifold', 'Measuring without fooling yourself': 'ultra', 'Holes and burrs': 'drill entry deburr scope', 'Braze and post data': 'ream load bend', 'Concentric tubes': 'tip center', 'Furnace brazing': 'prep furnace', 'Porous face': 'face', 'Flow testing': 'flow' },
  chamber: { 'Growing a jacket': 'mill activate gloves coupon', 'Plating numbers': 'turn fill silver plate melt gauge hone', 'Joining to plated nickel': 'manifolds', Testing: 'air proof leak' },
  pump: { 'Sums for this pump': 'shaft shrink liner spin', Impellers: 'impeller', Spinning: 'wheel', 'Bearings and seals': 'bearing lap flat', 'Pump explosions': 'seal', 'Bearings that push one way': 'stack', 'Putting it together': 'lock feel cold' },
  valves: { 'Which way up': 'stack vent', Settings: 'ball seal build cycle time surge', 'Valves that failed': 'burrs lube', 'Seats and leaks': 'warm cold' },
  gasgen: { Settings: 'body mr jet spark gap pot sparks', 'Drive gas': 'burn' },
  s2Engine: { 'Match marks': 'stack', Seals: 'join', 'Start and stop': 'timing', 'Chill and purge': 'cold purge after', 'Reading an engine': 'fire look' },
  tvc: { 'The joint': 'joint', 'Steering an engine': 'bearing gear hoses mount gain life', Signs: 'wire polarity flip sign' },
  interstage: { 'Bending sheet': 'bend', 'Letting go': 'joint fire', 'Separations that failed': 'shock', Settings: 'drill springs rails vents' },
  harness: { 'Wire list, bulkhead 1': 'plugs ring', Wire: 'wire', Power: 'battery warm load', 'Saturn V power': 'charge ftsbox' },
  gnc: { 'Three rockets': 'mount which units word', Gains: 'tap notch gains sim', Sensors: 'gyros still vote' },
  fairing: { 'Layup sheet': 'skin core thaw cure trim', 'Letting the air out': 'vents', 'Getting rid of it': 'latch open' },
};
/** The number of the page that answers this step, or -1. */
export function pageFor(id: RecipeId, op: string): number { const on = (m: Record<string, string>) => Object.keys(m).find((t) => m[t].split(' ').includes(op)), title = on(PAGE[id]) ?? on(EVERY); return LIBRARY[id].findIndex((p) => p.title === title); }
