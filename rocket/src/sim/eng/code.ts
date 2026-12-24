import type { Fault, When } from '../shop/process';

/**
 * The flight code, line by line, and a rocket for it to fly. The code really runs: change a line and the rocket behaves as that
 * line says. One rigid body with a bending mode, a nozzle that moves only so far and so fast, three gyros and a navigation unit.
 */
export interface Line { id: string; says: string; /** The right one first, then two that look fine. */ is: [string, string, string]; fault: { when: When; after: number; head: string; why: string } }
const L = (id: string, says: string, is: Line['is'], when: When, after: number, head: string, why: string): Line => ({ id, says, is, fault: { when, after, head, why } });
export const LINES: Line[] = [
  L('clock', 'How long since liftoff', ['t = clock - liftoffAt', 't = clock - powerOnAt', 't = clock'], 'climb', 4, 'The rocket tipped over at the pad', 'The code counted from the wrong moment, so it leaned over early'),
  L('east', 'Speed east, packed for the compass correction', ['east = int32(vEast * 64)', 'east = int16(vEast * 64)', 'east = int16(min(vEast, 511) * 64)'], 'climb', 24, 'Guidance shut itself down', 'A speed too big for its box in memory. The last, slower rocket never reached it'),
  L('vote', 'Turning rate from three gyros', ['rate = middle(gyroA, gyroB, gyroC)', 'rate = gyroA', 'rate = (gyroA + gyroB + gyroC) / 3'], 'climb', 41, 'The rocket tumbled', 'One gyro stuck, and the code believed it'),
  L('stale', 'When the navigation unit goes quiet', ['if (age > 0.1) angle += rate * dt', 'if (age > 0.1) angle = lastAngle', 'if (age > 0.1) angle = 0'], 'climb', 55, 'The rocket broke up in the wind', 'The navigation unit paused, and the code steered on an old angle'),
  L('notch', 'Keep the body’s own bending out of the steering', ['rate = notch(rate, 3.2 Hz)', 'rate = rate', 'rate = lowpass(rate, 0.05 Hz)'], 'climb', 28, 'The rocket shook itself apart', 'The steering answered the bending of the body and fed it'),
  L('yaw', 'How far off, left to right', ['errYaw = wantYaw - yaw', 'errYaw = yaw - wantYaw', 'errYaw = abs(wantYaw - yaw)'], 'climb', 22, 'The rocket turned out of the sky', 'A sign was backward in yaw. In still air it never mattered'),
  L('wind', 'Add up what is left over', ['if (!atStop) sum += err * dt', 'sum += err * dt', 'sum = 0'], 'climb', 69, 'The rocket swung wide and broke up', 'The nozzle was on its stop, and the code kept adding up error it could not correct'),
  L('settle', 'Settling thrusters: 90 lbf. How long to fire', ['fire = dv * mass / (90 * 4.448)', 'fire = dv * mass / 90', 'fire = dv * mass / (90 * 0.454)'], 'staging', 0, 'Stage 2 ran out of attitude gas', 'Pounds were read as newtons, so the thrusters fired for far too long'),
  L('togo', 'Time to go until cutoff', ['tgo = vgo / max(accel, 1)', 'tgo = vgo / accel', 'tgo = vgo / 10'], 'staging', 0, 'Guidance lost its place', 'The engine lit late. With no push yet, the code divided by zero'),
];
export interface Case { id: string; name: string; says: string; /** Thousands of dollars on the desk computer. The real box costs four times that. */ fee: number }
export const CASES: Case[] = [
  { id: 'old', name: 'Last rocket’s flight, replayed', says: 'Recorded data. Slower, stage 1 only.', fee: 1 }, { id: 'full', name: 'This rocket, liftoff to cutoff', says: 'Still air. Everything works.', fee: 2 }, { id: 'wind', name: 'Steady crosswind', says: '20 m/s from the left, all the way up.', fee: 2 }, { id: 'gust', name: 'Hard gust at max Q', says: 'Enough to put the nozzle on its stop.', fee: 2 },
  { id: 'gyro', name: 'A gyro sticks', says: 'Gyro A reads 25 degrees a second for good.', fee: 2 }, { id: 'quiet', name: 'Navigation goes quiet', says: 'Six seconds with no new angle, in wind.', fee: 2 }, { id: 'hold', name: 'Long hold on the pad', says: 'Power on, then 25 minutes of waiting.', fee: 2 }, { id: 'bend', name: 'The body bends', says: 'The real first bending mode, 3.2 Hz.', fee: 3 }, { id: 'late', name: 'Stage 2 lights late', says: 'Two seconds with guidance on and no push.', fee: 2 },
];
export type Where = 'desk' | 'box';
export interface Trace { t: number[]; pitch: number[]; yaw: number[]; nozzle: number[] }
export interface Run { ok: boolean; /** Largest error in either axis, degrees. */ error: number; /** Longest time with the nozzle on its stop, s. */ stop: number; /** Attitude gas left, %. */ gas: number; /** Cutoff speed error, m/s. */ speed: number; halted: string | null; /** Which lines this case used at all. */ hit: string[]; trace: Trace }
/** Most a case may show. A hard gust is allowed to swing it, as long as it comes back. */
export const limits = (id: string) => ({ error: id === 'gust' ? 15 : 3.5, stop: id === 'gust' ? 3.5 : 1, gas: 30, speed: 10 });
const DEG = Math.PI / 180, TOP = 5 * DEG, DT = 0.01;

/** Fly one case. `code` holds which version of each line is in the box. */
export function test(code: number[], id: string, where: Where = 'box'): Run {
  const v = Object.fromEntries(LINES.map((l, i) => [l.id, code[i]])), hit = new Set(['clock', 'east', 'vote', 'notch', 'yaw', 'wind']), most = limits(id), trace: Trace = { t: [], pitch: [], yaw: [], nozzle: [] }, old = id === 'old', end = old ? 110 : 235, light = id === 'late' ? 158 : 156, powered = id === 'hold' ? 1500 : 4, midnight = 41000;
  const axis = () => ({ angle: 0, rate: 0, nozzle: 0, sum: 0, bend: 0, bendV: 0, seen: 0, low: 0, x1: 0, x2: 0, y1: 0, y2: 0, heard: 0 }), P = axis(), Y = axis(); P.angle = P.heard = P.seen = 90 * DEG; let halted: string | null = null, speed = 0, east = 408, drift = 0, gas = 100, stuck = 0, stop = 0, error = 0, cut = false, cutAt = 0, tgo = 80;
  // Notch at 3.2 Hz, as a digital filter.
  const w0 = 2 * Math.PI * 3.2 * DT, a = Math.sin(w0) * 0.5, n0 = 1 + a, B = [1 / n0, (-2 * Math.cos(w0)) / n0, 1 / n0, (-2 * Math.cos(w0)) / n0, (1 - a) / n0], want = 7000;
  const program = (t: number) => (90 - 62 * Math.min(1, Math.max(0, t - 12) / 140)) * DEG;
  for (let n = 0; n * DT < end; n++) {
    const t = n * DT, one = t < 150, burn = one || (t >= light && !cut), push = one ? 12 + t * 0.22 : burn ? 38 : 0; speed += push * DT; east = old ? 300 + t : 408 + Math.max(0, speed - 200) * 0.9;
    // ---- the code
    const clock = midnight + powered + t, mine = v.clock === 0 ? clock - (midnight + powered) : v.clock === 1 ? clock - midnight : clock;
    if (where === 'box' && !halted && v.east === 1 && Math.abs(east * 64) > 32767) halted = 'Number too big: 16 bits hold 32,767'; if (v.east === 2) drift += (east - Math.min(east, 511)) * 2.4e-7 * DT * 9;
    const quiet = id === 'quiet' && t > 52 && t < 58; if (quiet) hit.add('stale'); const inCoast = !one && t < 156, guide = t >= 156; if (guide) { hit.add('togo'); const accel = burn ? push : 0, vgo = want - speed; tgo = v.togo === 0 ? vgo / Math.max(accel, 1) : v.togo === 1 ? vgo / accel : vgo / 10; if (!cut && v.togo === 1 && accel === 0) tgo = tgo * accel; if (Number.isNaN(tgo)) halted ??= 'Not a number: time to go'; if (!cut && !old && tgo < (v.togo === 2 ? 2 : DT)) { cut = true; cutAt = speed; } }
    if (inCoast && gas > 0 && n === Math.round(150 / DT)) { hit.add('settle'); const secs = (0.35 * 2485) / (v.settle === 0 ? 90 * 4.448 : v.settle === 1 ? 90 : 90 * 0.454); gas = Math.max(0, gas - secs * 11); }
    const aim = [program(mine), 0]; let worst = 0;
    [P, Y].forEach((s, k) => {
      const flex = id === 'bend' && one ? 1 : 0, true_ = s.rate - 0.9 * s.bendV * flex, A = id === 'gyro' && t > 40 ? 25 * DEG : true_; let rate = v.vote === 0 ? [A, true_, true_].sort((p, q) => p - q)[1] : v.vote === 1 ? A : (A + 2 * true_) / 3;
      if (v.notch === 0) { const y = B[0] * rate + B[1] * s.x1 + B[2] * s.x2 - B[3] * s.y1 - B[4] * s.y2; s.x2 = s.x1; s.x1 = rate; s.y2 = s.y1; s.y1 = y; rate = y; } else if (v.notch === 2) { s.low += (rate - s.low) * DT * 2 * Math.PI * 0.05; rate = s.low; }
      if (!quiet) s.heard = s.seen = s.angle + drift; else s.seen = v.stale === 0 ? s.seen + rate * DT : v.stale === 1 ? s.heard : 0;
      let err = aim[k] - s.seen; if (k === 1) err = v.yaw === 0 ? err : v.yaw === 1 ? -err : Math.abs(err);
      const ask = 1.3 * err - 1.25 * rate + 0.9 * s.sum, atStop = Math.abs(ask) > TOP; if (v.wind === 2) s.sum = 0; else if (v.wind === 1 || !atStop) s.sum += err * DT;
      // Once the box has stopped, what it sends is nonsense, and the nozzle goes to its stop.
      const cmd = halted ? TOP : Math.max(-TOP, Math.min(TOP, ask)), step = Math.max(-20 * DEG * DT, Math.min(20 * DEG * DT, (cmd - s.nozzle) * 0.3)); if (burn) s.nozzle += step;
      // ---- the rocket
      const q = Math.exp(-(((t - 62) / 26) ** 2)), air = k === 1 && ['wind', 'quiet'].includes(id) ? 15 * DEG : 0, gust = k === 1 && id === 'gust' && t > 60 && t < 62 ? 18 * DEG : 0, lift = one ? q * (0.3 * (s.angle - (k ? 0 : program(t))) + 0.9 * (air + gust)) : 0;
      s.rate += ((burn ? 3 * s.nozzle : 0) + lift + (burn && !k ? 0.02 : 0)) * DT; if (!burn) s.rate *= gas > 0 ? 1 - DT * 2 : 1; s.angle += s.rate * DT; const w = 2 * Math.PI * 3.2; s.bendV += (-0.01 * w * s.bendV - w * w * s.bend + 24 * s.nozzle) * DT; s.bend += s.bendV * DT;
      const off = Math.abs(s.angle - (k ? 0 : program(t))) / DEG; if (t > 1 && !cut) error = Math.max(error, Math.min(180, off)); worst = Math.max(worst, Math.abs(s.nozzle) / TOP);
    });
    stuck = worst > 0.98 && burn ? stuck + DT : 0; stop = Math.max(stop, stuck); if (n % 50 === 0) { trace.t.push(t); trace.pitch.push(Math.max(-30, Math.min(30, (P.angle - program(t)) / DEG))); trace.yaw.push(Math.max(-30, Math.min(30, Y.angle / DEG))); trace.nozzle.push((Math.abs(P.nozzle) > Math.abs(Y.nozzle) ? P.nozzle : Y.nozzle) / DEG); } if (error > 60) break;
  }
  const off = old ? 0 : cut ? Math.abs(cutAt - want) : 999, ok = error <= most.error && stop <= most.stop && gas >= most.gas && off <= most.speed && !halted; return { ok, error, stop, gas, speed: off, halted, hit: LINES.filter((l) => hit.has(l.id)).map((l) => l.id), trace };
}
/** What was handed to you: working code, with four lines that are not. */
export function handed(seed: number): number[] { const at = LINES.map((_, i) => ({ i, k: Math.sin((seed % 9973) * 12.9898 + i * 78.233) * 43758.5453 % 1 })).sort((a, b) => a.k - b.k).slice(0, 4).map((x) => x.i); return LINES.map((_, i) => at.includes(i) ? 1 : 0); }
export const codeFaults = (code: number[]): Fault[] => LINES.flatMap((l, i) => code[i] ? [{ part: 'gnc' as const, step: 'Flight code', ...l.fault }] : []);
