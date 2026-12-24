import { PARTS, type PartId } from './catalog';
import type { Order } from './program';

/** Plain orders, typed or spoken: "Ada, go work on the structures", "everybody stop", "Kit build the fairing". */
export interface Command { robots: string[]; order: Order | null }

const PART_WORDS: [RegExp, PartId][] = [
  [/flange|oxygen line|lox line/, 'loxFlange'], [/turbo ?pump|\bpump/, 'pump'], [/\bvalves?\b/, 'valves'], [/gas generator|igniter/, 'gasgen'], [/steering|gimbal|actuator|thrust vector|\btvc\b/, 'tvc'],
  [/methane|fuel ?line/, 'fuelLine'], [/helium|pressuri[sz]ation|bottles?/, 'press'], [/wiring|harness|batter/, 'harness'], [/guidance|navigation|gyro|autopilot|\bgnc\b/, 'gnc'],
  [/(first|1st|one|1).{0,8}engine|booster engine|engine.{0,14}(stage (one|1)|first stage)/, 's1Engines'],
  [/(second|2nd|two|2|upper).{0,8}engine|engine.{0,14}(stage (two|2)|second stage)/, 's2Engine'],
  [/(first|1st|one|1).{0,8}tank|booster tank|tank.{0,14}(stage (one|1)|first stage)/, 's1Tank'],
  [/(second|2nd|two|2|upper).{0,8}tank|tank.{0,14}(stage (two|2)|second stage)/, 's2Tank'],
  [/down ?comer|feed ?line/, 'downcomer'], [/injector/, 'injector'], [/combustion chamber|\bchamber\b/, 'chamber'], [/engine design|design the engine/, 'design'],
  [/inter ?stage/, 'interstage'], [/computer|circuit|board|\bpcb\b/, 'computer'], [/satellite|payload/, 'payload'], [/fairing|nose/, 'fairing'],
];

export function parseCommand(text: string, robots: { id: string; name: string }[], idle: string[] = []): Command | null {
  const said = text.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ');
  const named = robots.filter((r) => new RegExp(`\\b${r.name.toLowerCase()}\\b`).test(said)).map((r) => r.id);
  const everyone = /\b(everyone|everybody|all of you|you all|y all|robots|team|crew)\b/.test(said);
  // With nobody named, a free robot takes it.
  const who = named.length ? named : everyone ? robots.map((r) => r.id) : [idle[0] ?? robots[0].id];
  if (/\b(stop|halt|stand down|take a break|quit)\b/.test(said)) return { robots: named.length ? named : robots.map((r) => r.id), order: null };
  if (/\b(assembl\w*|install\w*|stack\w*|put (it|the rocket) together)\b/.test(said)) return { robots: who, order: 'assembly' };
  for (const [re, id] of PART_WORDS) if (re.test(said)) return { robots: who, order: id };
  if (/\b(structur\w*|tanks?|weld\w*|metal)\b/.test(said)) return { robots: who, order: 'structures' };
  if (/\b(engines?|propulsion|motors?)\b/.test(said)) return { robots: who, order: 'engines' };
  if (/\b(avionics?|electronics?|electrical)\b/.test(said)) return { robots: who, order: 'avionics' };
  return null;
}
export const orderName = (o: Order | null): string => !o ? 'waiting for orders' : PARTS.find((p) => p.id === o)?.name ?? o;
