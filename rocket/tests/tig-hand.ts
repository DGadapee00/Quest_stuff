import { Tig, type Bead, type Rod } from '../src/sim/tig';

/** Someone who can weld. `slip` changes one habit. */
export interface Habit { sharp?: boolean; flow?: number; tacks?: number; rod?: Rod; gap?: number; speed?: number; wait?: boolean; ease?: boolean; post?: boolean; touch?: boolean; stopShort?: number; /** Seconds late in moving off, and a hand that wavers by this share. */ late?: number; waver?: number }
export function weld(amps: number, low: number, high: number, slip: Habit = {}): { bead: Bead; tig: Tig } {
  const h = { late: 0, waver: 0, sharp: true, flow: 18, tacks: 5, rod: 'No rod' as Rod, gap: 0.07, speed: 6.6, wait: true, ease: true, post: true, touch: false, stopShort: 1, ...slip }, t = new Tig(amps, low, high), dt = 0.02, long = 85; // inches of seam at the panel's rate: 0.52 m of hand travel, 100 in/min for each m/s
  if (h.sharp) t.grind(); t.flow = h.flow; for (let i = 0; i < h.tacks; i++) t.tack(); t.take(h.rod); let x = 0, since = 0; void long;
  const go = (v: number, gap: number, pedal: number, down = true) => { x = Math.min(1, x + (v / 100 / 0.52) * dt); t.tick(dt, x, v, gap, pedal, down); };
  for (let i = 0; h.wait && i < 200 && t.puddle < low + 1; i++) go(0, h.gap, 1);
  for (let i = 0; i < h.late * 50; i++) go(0, h.gap, 1);
  while (x < h.stopShort - 1e-6) { const aim = (low + high) / 2, v = h.speed * (1 + h.waver * Math.sin(x * 60)) * (h.wait ? Math.max(0.6, Math.min(1.6, t.puddle / aim)) : 1); go(v, h.touch && Math.abs(x - 0.5) < 0.005 ? 0 : h.gap, 1); since += dt; if (h.rod !== 'No rod') { t.dip(since > 0.7); if (since > 0.75) since = 0; } }
  if (h.ease) for (let k = 1; k > 0; k -= 0.04) go(0, h.gap, k); for (let i = 0; h.post && i < 80; i++) go(0, h.gap, 0); t.tick(dt, x, 0, h.gap, h.ease ? 0 : 1, false); return { bead: t.end(), tig: t };
}
