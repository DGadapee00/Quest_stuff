import { DESIGN } from '../src/sim/shop/design';
import type { Program } from '../src/sim/program';
import { RECIPES } from '../src/sim/shop';
import { CAST, GOLDEN, STAR, type Do } from '../src/sim/shop/known';
import { luck, type Hand, type RecipeId, type Settings } from '../src/sim/shop/process';
export { DESIGN, GOLDEN, STAR, type Do };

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
