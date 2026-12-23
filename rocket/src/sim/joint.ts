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
export function leakRate(groove: number, finish: number, bolts: number[], holes = 0): number {
  const squeezeOff = Math.max(0, Math.abs(SEAL.height - groove - SEAL.squeeze) - SEAL.tol) / 0.002;
  const rough = Math.max(0, finish - 63) / 60;
  const loose = bolts.reduce((n, t) => n + Math.max(0, TORQUE.low - Math.max(0, t)) / 25, 0);
  return 2e-5 * 10 ** Math.min(8, squeezeOff + rough + loose + Math.max(0, holes - 0.0125) / 0.004);
}
