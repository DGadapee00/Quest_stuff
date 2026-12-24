/**
 * The test lab: break a sample before you bet a rocket on it. The numbers are handbook-style round values, good
 * enough to choose by, not to certify anything with.
 */
interface Metal { warm: [ksi: number, stretch: number]; cold: [number, number]; hot: [number, number]; lox: string; weld: string; salt: string; kg: number }
const quiet = 'Twenty drops, 72 ft·lbf each. Nothing.', no = 'It cannot be fusion welded to itself.';
export const SAMPLES: Record<string, Metal> = {
  '2219-T87 aluminum': { warm: [68, 10], cold: [84, 12], hot: [0, 90], lox: quiet, weld: 'Stir welded, it broke at 70% of the plate. It bent flat without a crack.', salt: 'After 30 days stretched in salt water: pits, no cracks. It wants paint.', kg: 2.84 },
  '6061-T6 aluminum': { warm: [45, 12], cold: [60, 18], hot: [0, 95], lox: quiet, weld: 'It broke beside the weld at 55% of the plate. The heat had softened it.', salt: 'Light pitting, no cracks.', kg: 2.7 },
  '7075-T6 aluminum': { warm: [83, 11], cold: [95, 2], hot: [0, 90], lox: quiet, weld: 'The bead cracked as it cooled.', salt: 'Cracked right through on day 6.', kg: 2.81 },
  '321 stainless': { warm: [90, 50], cold: [215, 35], hot: [28, 40], lox: quiet, weld: 'It broke in the plate, not the weld.', salt: 'Clean metal: nothing. With chloride solvent in a crevice: cracked.', kg: 7.92 },
  '4130 steel': { warm: [130, 20], cold: [190, 1], hot: [18, 40], lox: quiet, weld: 'Hard and glassy beside the weld. It snapped when bent.', salt: 'Red rust all over.', kg: 7.85 },
  'Inconel 718': { warm: [195, 18], cold: [235, 18], hot: [95, 12], lox: quiet, weld: 'It broke in the weld at 90%, after heat treatment.', salt: 'Nothing.', kg: 8.19 },
  'Hastelloy X': { warm: [110, 45], cold: [150, 45], hot: [58, 40], lox: quiet, weld: 'It broke in the plate. No heat treatment needed after.', salt: 'Nothing.', kg: 8.22 },
  'Ti-6Al-4V titanium': { warm: [140, 13], cold: [220, 10], hot: [15, 45], lox: 'First drop: a white flash. The sample and the anvil cup are gone.', weld: 'Good, but only welded inside a box of argon.', salt: 'Nothing.', kg: 4.43 },
  'Copper-chromium-zirconium': { warm: [65, 20], cold: [85, 25], hot: [14, 30], lox: quiet, weld: 'It went soft beside the weld.', salt: 'Green, no cracks.', kg: 8.89 },
  'Kel-F plastic': { warm: [5.5, 150], cold: [22, 8], hot: [0, 0], lox: quiet, weld: no, salt: 'Nothing.', kg: 2.12 },
  'Buna-N rubber': { warm: [2.5, 400], cold: [9, 0.3], hot: [0, 0], lox: 'Second drop: a bang and black smoke.', weld: no, salt: 'Nothing.', kg: 1 },
  'Carbon and epoxy': { warm: [110, 1.2], cold: [115, 1], hot: [0, 0], lox: 'Seventh drop: a flash along the broken edge.', weld: no, salt: 'Nothing by itself. Bolted to bare aluminum, the aluminum turned to white powder.', kg: 1.58 },
};
export const TESTS = ['Pull it warm', 'Pull it at −297 °F', 'Pull it at 1000 K', 'Drop a weight on it in liquid oxygen', 'Weld two and bend them', 'Stretch it in salt water for a month'] as const;
export type Test = typeof TESTS[number];
/** Thousands of dollars. */
export const FEE: Record<Test, number> = { 'Pull it warm': 2, 'Pull it at −297 °F': 5, 'Pull it at 1000 K': 6, 'Drop a weight on it in liquid oxygen': 8, 'Weld two and bend them': 6, 'Stretch it in salt water for a month': 9 };
export interface Reading { sample: string; test: Test; saw: string; pull?: [ksi: number, stretch: number] }
export function sample(name: string, test: Test): Reading {
  const m = SAMPLES[name], pull = test === 'Pull it warm' ? m.warm : test === 'Pull it at −297 °F' ? m.cold : test === 'Pull it at 1000 K' ? m.hot : undefined;
  const saw = pull ? !pull[0] ? (m.kg > 2.2 && m.kg < 3 ? 'It ran out of the grips like syrup.' : 'It was smoke before the load came on.') : `Broke at ${pull[0]} thousand psi after stretching ${pull[1]}%.${pull[1] <= 2 ? ' No warning at all. It snapped like glass.' : pull[1] > 25 ? ' It pulled out like toffee first.' : ''} For its weight: ${(pull[0] / m.kg).toFixed(0)}.`
    : test === 'Drop a weight on it in liquid oxygen' ? m.lox : test === 'Weld two and bend them' ? m.weld : m.salt;
  return { sample: name, test, saw, pull };
}
/** Points along the pull curve, stretch in % and load in ksi, for drawing. */
export function curve([ksi, stretch]: [number, number]): [number, number][] {
  const yieldAt = 0.75 * ksi, bend = Math.min(stretch * 0.4, 0.6);
  return Array.from({ length: 40 }, (_, i) => { const s = (i / 39) * stretch; return [s, s < bend ? (s / bend) * yieldAt : yieldAt + (ksi - yieldAt) * Math.sin((Math.PI / 2) * Math.min(1, (s - bend) / Math.max(1e-6, (stretch - bend) * 0.8)))]; });
}
