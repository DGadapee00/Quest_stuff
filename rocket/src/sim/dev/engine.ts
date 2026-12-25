import type { Fault } from '../shop/process';
import type { Sum } from '../office/sizing';

/**
 * Engines built to be broken. A new engine has weaknesses that only show away from its normal settings. You go there on
 * purpose, on the ground, change the design, and start the count again. Then you prove the design at every corner, and
 * after that every engine that will fly gets one short run of its own. The test program follows NASA SP-125 and the
 * Shuttle and J-2X engines. The weaknesses are real ones. Where they show is our estimate.
 */
export interface Setting { press: number; mix: number; secs: number; starts: number; inlet: 'low' | 'normal'; bomb: boolean }
export const NORMAL: Setting = { press: 100, mix: 3.4, secs: 60, starts: 1, inlet: 'normal', bomb: false };
export const DIALS: { id: keyof Setting; name: string; steps: (number | string | boolean)[]; show: (v: never) => string }[] = [
  { id: 'press', name: 'Chamber pressure', steps: [90, 100, 110], show: (v: number) => `${v}%` }, { id: 'mix', name: 'Mixture', steps: [3.1, 3.4, 3.7], show: (v: number) => v.toFixed(1) }, { id: 'inlet', name: 'Pressure at the pump inlet', steps: ['low', 'normal'], show: (v: string) => v === 'low' ? 'Lowest' : 'Normal' },
  { id: 'starts', name: 'Starts in one run', steps: [1, 3], show: (v: number) => String(v) }, { id: 'bomb', name: 'Small charge in the chamber', steps: [false, true], show: (v: boolean) => v ? 'Set it off' : 'None' }, { id: 'secs', name: 'How long', steps: [10, 60, 255, 320], show: (v: number) => `${v} s` },
];
export const RATED = 255, TOTAL = 6 * RATED;
export type Weak = 'screech' | 'streak' | 'bearing' | 'suck' | 'relight';
export type Change = 'baffles' | 'film' | 'coolant' | 'inducer' | 'purge' | 'liner' | 'spin' | 'springs' | 'spark';
export const CHANGES: [Change, string, string][] = [
  ['baffles', 'Baffles on the injector face', 'Low walls that break up sound waves in the chamber'], ['film', 'More methane at the wall', 'The outer ring of elements runs cooler'], ['coolant', 'More flow through the bearings', 'Twice the liquid past the balls'],
  ['inducer', 'A wider inducer', 'Longer, gentler blades at the pump inlet'], ['purge', 'Purge before each start', 'Helium blows the injector dry'], ['liner', 'A thicker chamber liner', 'More copper between the flame and the methane'],
  ['spin', 'Spin the pump faster', 'More pressure from the same wheel'], ['springs', 'Stiffer bearing springs', 'Hold the shaft tighter'], ['spark', 'A stronger spark', 'More energy at the igniter'],
];
interface Weakness { fix: Change; saw: string; dead: boolean; lead: number; ch: Channel; fault: Fault }
export type Channel = 'pc' | 'wall' | 'bear' | 'shake' | 'inlet';
export const CHANNELS: [Channel, string, string, number][] = [['pc', 'Chamber', 'bar', 90], ['wall', 'Chamber wall', 'K', 1100], ['bear', 'Pump bearing', 'K', 320], ['shake', 'Shaking', 'g', 60], ['inlet', 'Pump inlet', 'psi', 60]];
export const WEAK: Record<Weak, Weakness> = {
  screech: { fix: 'baffles', saw: 'The charge went off and the chamber rang at 5,000 Hz. It did not die away. It should be gone in 45 milliseconds.', dead: true, lead: 0.3, ch: 'shake', fault: { part: 's1Engines', step: 'Engine design', when: 'climb', after: 37, head: 'An engine screeched and burst', why: 'The design was never made to ring on purpose, so nobody knew that it would not stop', mode: 'rough' } },
  streak: { fix: 'film', saw: 'The wall ran hot in one stripe, only with the richest oxygen, and the flame turned green. The stop line caught it.', dead: false, lead: 22, ch: 'wall', fault: { part: 's2Engine', step: 'Engine design', when: 'staging', after: 140, head: 'The chamber wall burned through', why: 'The mixture wanders in flight, and the design was never run at its richest', mode: 'streak' } },
  bearing: { fix: 'coolant', saw: 'Fine all through the early runs. Then the bearing warmed up a little more in every run, and in this one it did not stop.', dead: true, lead: 60, ch: 'bear', fault: { part: 's2Engine', step: 'Engine design', when: 'staging', after: 215, head: 'A pump bearing wore out', why: 'No engine of this design had ever run for longer than one flight', mode: 'bearing' } },
  suck: { fix: 'inducer', saw: 'At the lowest inlet pressure the pump lost its grip on the liquid. Speed up, pressure down, and a shudder you could feel in the control room.', dead: false, lead: 3, ch: 'inlet', fault: { part: 's1Engines', step: 'Engine design', when: 'climb', after: 121, head: 'The pumps lost suction as the tank ran low', why: 'The pump was never run at the lowest inlet pressure it would see', mode: 'gulp' } },
  relight: { fix: 'purge', saw: 'The first start was clean. The third jumped to twice the pressure in two milliseconds. Something from the last run was still in the injector.', dead: true, lead: 0.1, ch: 'pc', fault: { part: 's2Engine', step: 'Engine design', when: 'staging', after: 0.4, head: 'The second-stage engine blew up as it lit', why: 'Propellant from its last run was still in the injector. It had never been started twice in one test', mode: 'hard' } },
};
const ALL: Weak[] = ['screech', 'streak', 'bearing', 'suck', 'relight'];
/** Three of the five, for this design. Nobody is told. */
export const hidden = (seed: number): Weak[] => { const n = Math.abs(seed), a = n % 5, b = (a + 1 + (Math.floor(n / 5) % 4)) % 5; return ALL.filter((_, i) => i !== a && i !== b); };

export interface Run { no: number; engine: number; design: number; at: Setting; /** Seconds it really ran. */ ran: number; ok: boolean; weak?: Weak; /** What the data shows. */ saw: string }
export interface Built { no: number; design: number; secs: number; starts: number; dead: boolean }
export interface Shed { /** Which drawing. Goes up with every change. */ design: number; changes: Change[]; built: Built[]; runs: Run[]; on: number; at: Setting }
export const openShed = (): Shed => ({ design: 1, changes: [], built: [], runs: [], on: 0, at: { ...NORMAL } });
export const PRICE = { engine: 350, run: 45, second: 0.25, change: 120 };
/** Hard things in one run beyond the normal settings. */
export const odd = (s: Setting): number => +(s.press !== 100) + +(s.mix !== 3.4) + +(s.inlet === 'low') + +(s.starts > 1) + +s.bomb;

/** What this design does at these settings: the first thing that goes wrong, and when. */
export function strike(seed: number, changes: Change[], secs: number, s: Setting): { weak: Weak; at: number } | null {
  const has = (c: Change) => changes.includes(c), left = hidden(seed).filter((w) => !has(WEAK[w].fix)), out: { weak: Weak; at: number }[] = [], hit = (weak: Weak, when: boolean, at: number) => { if (when && at < s.secs) out.push({ weak, at }); };
  if (left.includes('screech')) hit('screech', s.bomb && s.press >= 110, 5); if (left.includes('suck') || (has('spin') && !has('inducer'))) hit('suck', s.inlet === 'low', 8);
  // A thicker liner is a hotter liner: the flame side is farther from the methane.
  if (left.includes('streak') || (has('liner') && !has('film'))) hit('streak', s.mix >= (has('liner') ? 3.4 : 3.7) && s.press >= 100, 41); const life = has('spin') ? 300 : 480; if (left.includes('bearing') || (has('spin') && !has('coolant'))) hit('bearing', secs + s.secs > life, Math.max(1, life - secs)); if (left.includes('relight')) hit('relight', s.starts > 1, s.secs * 0.67);
  return out.sort((a, b) => a.at - b.at)[0] ?? null;
}
export function buildOne(shed: Shed): Built { const e = { no: shed.built.length + 1, design: shed.design, secs: 0, starts: 0, dead: false }; shed.built.push(e); shed.on = e.no; return e; }
export const mounted = (shed: Shed): Built | undefined => shed.built.find((e) => e.no === shed.on);
/** Change the drawing. Nothing the old one did counts any more. */
export function change(shed: Shed, c: Change): void { shed.changes = shed.changes.includes(c) ? shed.changes.filter((q) => q !== c) : [...shed.changes, c]; shed.design = Math.max(shed.design, ...shed.built.map((e) => e.design)) + 1; shed.on = 0; }
export function fireOne(seed: number, shed: Shed): Run | string {
  const e = mounted(shed); if (!e) return 'There is no engine on the stand. Build one to this drawing.'; if (e.dead) return 'That one is in pieces. Build another.'; const at = { ...shed.at }, s = strike(seed, shed.changes, e.secs, at), ran = s ? s.at : at.secs; e.secs += ran; e.starts += at.starts;
  const many = odd(at) > 2; if (s && (WEAK[s.weak].dead)) e.dead = true; const saw = !s ? at.bomb ? 'The charge went off. The chamber rang and was quiet again in 28 milliseconds. Every line stayed where it should.' : 'It ran to the end. Every line stayed where it should.' : many ? `It stopped at ${ran.toFixed(0)} s${e.dead ? ', and the engine is lost' : ''}. ${odd(at)} things were away from normal in that run, and three readings moved at once. The data cannot say which one did it.` : `${WEAK[s.weak].saw}${e.dead ? ' The engine is lost.' : ''}`;
  const run: Run = { no: shed.runs.length + 1, engine: e.no, design: e.design, at, ran, ok: !s, ...(s ? { weak: s.weak } : {}), saw }; shed.runs.push(run); if (shed.runs.length > 60) shed.runs.shift(); return run;
}
/** Every line the certificate needs, on the drawing as it is now. */
export function proofs(shed: Shed): { text: string; ok: boolean; more: string }[] {
  const good = shed.runs.filter((r) => r.ok && r.design === shed.design), corner = (p: number, m: number) => good.some((r) => r.at.press === p && r.at.mix === m && r.ran >= 60), corners = [[90, 3.1], [90, 3.7], [110, 3.1], [110, 3.7]].filter(([p, m]) => corner(p, m)).length, secs = good.reduce((a, r) => a + r.ran, 0), by = new Map<number, number>(); for (const r of good) by.set(r.engine, (by.get(r.engine) ?? 0) + r.ran); const two = [...by.values()].filter((v) => v >= 500).length;
  return [{ text: 'All four corners of pressure and mixture, 60 s each', ok: corners === 4, more: `${corners} of 4` }, { text: 'A charge set off at 110% pressure', ok: good.some((r) => r.at.bomb && r.at.press === 110), more: '' }, { text: 'The lowest inlet pressure', ok: good.some((r) => r.at.inlet === 'low'), more: '' }, { text: 'Three starts in one run', ok: good.some((r) => r.at.starts >= 3), more: '' }, { text: `A full burn, ${RATED} s or more`, ok: good.some((r) => r.ran >= RATED), more: '' }, { text: 'Six full burns in all', ok: secs >= TOTAL, more: `${secs.toFixed(0)} of ${TOTAL} s` }, { text: 'Two engines, 500 s or more on each', ok: two >= 2, more: `${Math.min(2, two)} of 2` }];
}
/** What is still in the design. It flies with it. */
export const remaining = (seed: number, changes: Change[]): Weak[] => [...new Set([...hidden(seed).filter((w) => !changes.includes(WEAK[w].fix)), ...(changes.includes('liner') && !changes.includes('film') ? ['streak' as const] : []), ...(changes.includes('spin') ? [...(changes.includes('inducer') ? [] : ['suck' as const]), ...(changes.includes('coolant') ? [] : ['bearing' as const])] : [])])];

/** What the screen draws for a run, on one channel, `t` seconds in. */
export function trace(r: Run, ch: Channel, t: number): number {
  const s = r.at, each = s.secs / s.starts, into = t % each, up = Math.min(1, into / 0.6) * (s.starts > 1 && into > each - 4 && t < s.secs - 4 ? Math.max(0, 1 - (into - each + 4) / 1.2) : 1), n = Math.sin(t * 3.1) + 0.6 * Math.sin(t * 7.7 + 1), w = r.weak && WEAK[r.weak], near = w ? Math.max(0, 1 - (r.ran - t) / Math.max(0.5, Math.min(w.lead, r.ran * 0.6))) : 0, bad = w?.ch === ch ? near ** 2 : 0, ring = s.bomb && t > 5 && t < 5.6 ? 1 - (t - 5) / 0.6 : 0;
  switch (ch) { case 'pc': return up * (62.5 * s.press / 100 + 0.4 * n + 9 * ring) * (r.weak === 'relight' ? 1 + bad * 0.4 : 1) * (r.weak === 'suck' ? 1 - near * 0.3 : 1); case 'wall': return 290 + up * (430 + (s.press - 100) * 3 + (s.mix - 3.4) * 190 + 4 * n) + 260 * bad; case 'bear': return 105 + up * (22 + 1.5 * n) + 150 * bad; case 'shake': return up * (7 + 0.8 * n) + 24 * ring + 46 * bad; default: return (s.inlet === 'low' ? 31 : 45) - up * (3 + 0.4 * n) - 22 * bad; }
}

// ---- the ten that fly
export interface Unit { name: string; thrust: number; gas: number; shake: number; flow: number }
export const LIMITS: [keyof Omit<Unit, 'name'>, string, string, number, number, number][] = [['thrust', 'Thrust', 'kN', 24.1, 25.1, 2], ['flow', 'Flow', 'kg/s', 7.9, 8.2, 2], ['gas', 'Turbine gas', 'K', 840, 960, 0], ['shake', 'Shaking', 'g', 0, 12, 1]];
const luck = (n: number): number => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
export const oddOne = (seed: number): number => Math.floor(luck(seed + 0.3) * 10);
/** One short run of each. Every number is inside its limits, on every engine. */
export function ten(seed: number): Unit[] {
  const bad = oddOne(seed), low = (bad + 3 + (Math.abs(seed) % 5)) % 10, wob = (i: number, k: number) => { const p = Array.from({ length: 10 }, (_, j) => luck(seed + j * 3.7 + k * 19)), at = [...p].sort((a, b) => a - b).indexOf(p[i]); return (at - 4.5) / 4.5; };
  return Array.from({ length: 10 }, (_, i) => ({ name: i < 9 ? `Engine ${i + 1}` : 'Stage 2', thrust: +(24.6 + 0.09 * wob(i, 1) - (i === low ? 0.12 : 0)).toFixed(2), flow: +(8.05 + 0.03 * wob(i, 2)).toFixed(2), gas: i === bad ? 951 : Math.round(900 + 9 * wob(i, 3)), shake: i === bad ? 10.9 : +(6.8 + 0.7 * wob(i, 4)).toFixed(1) }));
}
const stats = (v: number[]) => { const m = v.reduce((a, b) => a + b, 0) / v.length; return { m, s: Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1)) }; };
export function tenSums(seed: number): Sum[] {
  const all = ten(seed), i = all.findIndex((u) => u.gas === Math.max(...all.map((q) => q.gas))), { m, s } = stats(all.filter((_, k) => k !== i).map((u) => u.gas)), M = +m.toFixed(1), D = +s.toFixed(1), z = (all[i].gas - M) / D;
  return [{ id: 'far', title: 'One of the family?', ask: `The hottest turbine ran at ${all[i].gas} K. How many standard deviations is that from the other nine?`, unit: '', digits: 1, given: [`The other nine: ${M} K on average`, `Their spread, one standard deviation: ${D} K`, 'The limit is 960 K'], hint: 'How far it is from the average, counted in spreads.', example: '520, when the rest are 500 with a spread of 5: 4.0.', answer: z, within: 0.02, slips: [[all[i].gas - M, 'That is in kelvins. Divide by the spread.'], [(960 - all[i].gas) / D, 'That is how far it is from the limit. How far is it from its family?']], why: 'It is inside the limit and it is still telling you something. Past three, something is different about it. Find out what before it flies.' }];
}
export const tenFault: Fault = { part: 's1Engines', step: 'Engine acceptance', when: 'climb', after: 88, head: 'A turbine overheated and came apart', why: 'One engine ran hotter than its nine sisters in its own short test. It was inside the limits, so nobody asked why', mode: 'hotTurb' };
