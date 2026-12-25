import type { PartId } from '../catalog';

/** The build plan for one rocket, once the design has been proven: what has to happen before what, who does it, and how long it takes. Weeks are our own estimates.
 * Proving a new design first, with engines built to be broken, takes a real team years. That is the development room. */
export type Crew = 'buy' | 'structures' | 'engines' | 'avionics' | 'integration';
export interface Task { id: string; name: string; crew: Crew; weeks: number; after: string[]; why: string; parts?: PartId[] }
export const TASKS: Task[] = [
  { id: 'buyPlate', name: 'Order aluminum plate', crew: 'buy', weeks: 9, after: [], why: 'Mills roll thick 2219 plate to order.' }, { id: 'buyCopper', name: 'Order copper forgings', crew: 'buy', weeks: 7, after: [], why: 'A forging needs a die, a melt and an ultrasonic check.' }, { id: 'buyGyro', name: 'Order the inertial unit', crew: 'buy', weeks: 16, after: [], why: 'There are few makers and long queues.' },
  { id: 'design', name: 'Final engine drawings', crew: 'engines', weeks: 4, after: [], why: '', parts: ['design'] },
  { id: 'injector', name: 'Injector', crew: 'engines', weeks: 4, after: ['design'], why: 'Its holes come from the design sheet.', parts: ['injector'] }, { id: 'chamber', name: 'Combustion chamber', crew: 'engines', weeks: 6, after: ['design', 'buyCopper'], why: 'Channels come from the design sheet, and there is nothing to cut until the copper is here.', parts: ['chamber'] },
  { id: 'pump', name: 'Turbopump', crew: 'engines', weeks: 7, after: ['design'], why: 'Pump pressure comes from the chamber pressure.', parts: ['pump'] }, { id: 'valves', name: 'Main valve and gas generator', crew: 'engines', weeks: 3, after: ['design'], why: 'The generator has to match what the pumps want.', parts: ['valves', 'gasgen'] },
  { id: 'engine', name: 'Engine build and hot fire', crew: 'engines', weeks: 4, after: ['injector', 'chamber', 'pump', 'valves'], why: 'An engine cannot be fired with a piece missing.', parts: ['s2Engine'] }, { id: 'nine', name: 'Nine engines for stage 1', crew: 'engines', weeks: 5, after: ['engine'], why: 'Nobody builds nine of something that has not run once.', parts: ['s1Engines'] },
  { id: 'tanks', name: 'Both sets of tanks', crew: 'structures', weeks: 8, after: ['buyPlate'], why: 'The skins are milled from the plate.', parts: ['s1Tank', 's2Tank'] }, { id: 'lines', name: 'Downcomer, methane line, flange', crew: 'structures', weeks: 4, after: [], why: '', parts: ['downcomer', 'fuelLine', 'loxFlange'] }, { id: 'press', name: 'Helium pressurization', crew: 'structures', weeks: 3, after: [], why: '', parts: ['press'] }, { id: 'nose', name: 'Interstage and fairing', crew: 'structures', weeks: 4, after: [], why: '', parts: ['interstage', 'fairing'] },
  { id: 'harness', name: 'Wiring and flight computer', crew: 'avionics', weeks: 5, after: [], why: '', parts: ['harness', 'computer'] }, { id: 'gnc', name: 'Guidance, with the real box', crew: 'avionics', weeks: 5, after: ['buyGyro', 'harness'], why: 'You cannot fly the real box before the inertial unit is here and the computer is wired.', parts: ['gnc'] }, { id: 'tvc', name: 'Engine steering', crew: 'avionics', weeks: 3, after: [], why: '', parts: ['tvc'] },
  { id: 'stack', name: 'Stack the stages', crew: 'integration', weeks: 3, after: ['nine', 'tanks', 'lines', 'press', 'nose', 'tvc'], why: 'You cannot stack what is not built.' }, { id: 'ship', name: 'Whole-vehicle test and satellite', crew: 'integration', weeks: 2, after: ['stack', 'gnc'], why: 'The satellite goes on last, after the rocket has shown that it works.', parts: ['payload'] },
];
export const task = (id: string): Task => TASKS.find((t) => t.id === id)!;
export interface Bar { id: string; from: number; to: number }
/** One crew does one thing at a time, in the order you give. Buying runs by itself. */
export function plan(order: string[], late?: string): { bars: Bar[]; weeks: number; stuck: string[]; critical: string[] } {
  const bars = new Map<string, Bar>(), left = [...order], free: Partial<Record<Crew, number>> = {}, before = new Map<string, string | undefined>(), last: Partial<Record<Crew, string>> = {}; let moved = true;
  while (left.length && moved) { moved = false; const blocked = new Set<Crew>(); for (const id of [...left]) { const t = task(id), weeks = t.weeks + (id === late ? 1 : 0); if (blocked.has(t.crew) && t.crew !== 'buy') continue; if (t.after.some((a) => !bars.has(a))) { blocked.add(t.crew); continue; } let from = 0, by: string | undefined; for (const a of t.after) if (bars.get(a)!.to > from) { from = bars.get(a)!.to; by = a; } if (t.crew !== 'buy' && (free[t.crew] ?? 0) > from) { from = free[t.crew]!; by = last[t.crew]; } bars.set(id, { id, from, to: from + weeks }); before.set(id, by); if (t.crew !== 'buy') { free[t.crew] = from + weeks; last[t.crew] = id; } left.splice(left.indexOf(id), 1); moved = true; } }
  const all = [...bars.values()], weeks = Math.max(0, ...all.map((b) => b.to)), critical: string[] = []; for (let at: string | undefined = all.find((b) => b.to === weeks)?.id; at; at = before.get(at)) critical.unshift(at); return { bars: all, weeks, stuck: left, critical };
}
/** The jobs where one lost week moves the finish. */
export const holdUps = (order: string[]): string[] => { const { weeks } = plan(order); return order.filter((id) => plan(order, id).weeks > weeks); };
/** As a newcomer would write it down: in no order that works. */
export const FIRST_DRAFT = ['nose', 'tanks', 'stack', 'engine', 'harness', 'ship', 'nine', 'injector', 'buyPlate', 'press', 'chamber', 'gnc', 'valves', 'lines', 'tvc', 'pump', 'design', 'buyCopper', 'buyGyro'];
/** The board wants the shortest plan there is. */
export const SHORTEST = 38;
