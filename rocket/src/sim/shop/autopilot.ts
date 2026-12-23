/**
 * Keeping a long, bendy, top-heavy thing pointed the right way. Pitch only, stage 1 near the hardest push from the
 * air. The rocket wants to fall over (it is unstable), the engines swing to stop it, and the body rings like a ruler.
 */
export interface Tune { kp: number; kd: number; notch: number; ring: number; /** How fast the engines follow, 1/s. */ quick: number }
export interface Ride { lean: number; swing: number; settled: boolean; lost?: 'fell over' | 'shook apart' }
const FALLS = 0.9, STEER = 3.2, GUST = 0.05; // 1/s², 1/s² per radian of swing, rad/s² of wind
export function ride(t: Tune, dt = 0.002): Ride {
  let [a, w, d, q, v] = [0, 0, 0, 0, 0], x1 = 0, x2 = 0, lean = 0, swing = 0, late = 0;
  const wb = 2 * Math.PI * t.ring, wn = 2 * Math.PI * Math.max(0.1, t.notch), limit = (5 * Math.PI) / 180;
  for (let s = 0; s < 24; s += dt) {
    // The rate gyro feels the turn and the bending both.
    const ask = -(t.kp * a + t.kd * (w + 0.9 * v));
    // Notch: takes out one frequency and leaves the rest.
    const back = ask - 1.4 * wn * x2 - wn * wn * x1; x1 += x2 * dt; x2 += back * dt; const out = back + wn * wn * x1;
    d += (Math.max(-limit, Math.min(limit, out)) - d) * t.quick * dt;
    w += (FALLS * a + STEER * d + (s > 1 ? GUST : 0)) * dt; a += w * dt;
    v += (-wb * wb * q - 0.02 * wb * v + 30 * d) * dt; q += v * dt;
    lean = Math.max(lean, Math.abs(a)); swing = Math.max(swing, Math.abs(q));
    if (Math.abs(a) > 0.35) return { lean: 20, swing, settled: false, lost: 'fell over' };
    if (s > 18) late = Math.max(late, Math.abs(v));
  }
  return { lean: (lean * 180) / Math.PI, swing, settled: late < 0.012, lost: late > 0.05 ? 'shook apart' : undefined };
}
