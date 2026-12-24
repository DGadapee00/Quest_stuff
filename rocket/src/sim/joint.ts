import type { Fault } from './shop/process';
/** The bolted flange on the oxygen line: six quarter-inch bolts squeezing a seal. Torques in in·lbf. */
export const BOLTS = 6;
export const TORQUE = { target: 100, low: 75, high: 125, yields: 165, perRadian: 48 };
export const LEAK_LIMIT = 1e-4; // standard cc of helium a second
const SEAL = { height: 0.12, squeeze: 0.02, tol: 0.005 };

/** A ratchet: only tightening counts. Past yield the bolt stretches and lets go of its load. */
export function turnBolt(torque: number, radians: number): number {
  if (radians <= 0 || torque < 0) return torque;
  const next = torque + radians * TORQUE.perRadian;
  return next > TORQUE.yields ? -1 : next;
}
export const boltState = (t: number): 'loose' | 'good' | 'tight' | 'broken' => t < 0 ? 'broken' : t < TORQUE.low ? 'loose' : t > TORQUE.high ? 'tight' : 'good';

/** Leak rate from how well the seal is squeezed, how rough the groove is, how evenly the bolts pull, and whether the holes line up. */
export function leakRate(groove: number, finish: number, bolts: number[], holes = 0, pinched = false): number {
  const squeezeOff = Math.max(0, Math.abs(SEAL.height - groove - SEAL.squeeze) - SEAL.tol) / 0.002;
  const rough = Math.max(0, finish - 63) / 60;
  const loose = bolts.reduce((n, t) => n + Math.max(0, TORQUE.low - Math.max(0, t)) / 25, 0);
  return 2e-5 * 10 ** Math.min(8, squeezeOff + rough + loose + Math.max(0, holes - 0.0125) / 0.004 + (pinched ? 2 : 0));
}

/**
 * What a torque wrench cannot see. It feels friction, not squeeze: on dry threads most of the pull goes into rubbing. And squeezing the seal
 * under one bolt slackens the bolts beside it, so one lap is never enough. Shop practice is a star, in steps, then laps until nothing moves.
 * The friction ratio is close to handbook values. How much a neighbor gives up is our own estimate.
 */
export type Lube = 'dry' | 'shop' | 'oxygen';
export interface Seal { lube: Lube; pinched: boolean }
export const LUBES: Record<Lube, { name: string; grip: number }> = { dry: { name: 'Dry threads', grip: 0.62 }, shop: { name: 'Shop grease', grip: 1 }, oxygen: { name: 'Oxygen-safe grease', grip: 1 } };
export const CLICKS = [30, 60, 100];
const GIVES = 0.25;
export const openSeal = (): Seal => ({ lube: 'dry', pinched: false });
/** Swing the wrench. `bolts` holds how hard each one really squeezes, as the torque it would take with clean grease. Returns what the wrench feels, or -1 if the bolt let go. */
export function swing(bolts: number[], i: number, radians: number, seal: Seal): number {
  const was = bolts[i], now = bolts[i] = turnBolt(was, radians), { grip } = LUBES[seal.lube]; if (now < 0) return -1;
  for (const j of [(i + 1) % BOLTS, (i + BOLTS - 1) % BOLTS]) if (bolts[j] > 0) bolts[j] = Math.max(0, bolts[j] - GIVES * (now - was));
  // One side pulled right down with the other side hanging: the flange tips and bites the seal.
  if (now > 75 && Math.max(0, bolts[(i + BOLTS / 2) % BOLTS]) < 12) seal.pinched = true;
  return now / grip;
}
/** Oil and liquid oxygen, pressed together, go off when knocked. */
export const greased = (): Fault[] => [{ part: 'loxFlange', step: 'Bolts', when: 'ignition', after: 0.8, head: 'The oxygen line caught fire', why: 'Shop grease on the flange bolts. Oil soaked in oxygen burns like a fuse, and the engine start knocked it.', mode: 'lineOx' }];
