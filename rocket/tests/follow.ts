import assert from 'node:assert/strict';
import { Coach, type Cue } from '../src/sim/coach';
import type { Rig, RigKind } from '../src/sim/rigs';

/** A beginner: one hand, slow to react, never quite exact, and does nothing but what the coach says. */
export function follow(kind: RigKind, r: Rig, seed = 1, most = 500): { cues: Cue[]; log: string[] } {
  const coach = new Coach(kind, r), cues: Cue[] = [], log: string[] = []; let on: string | null = null, lag = 0, luck = seed * 0.37 % 1; const next = () => (luck = (luck * 9301 + 0.49297) % 1);
  let miss = 0, said = '';
  for (let t = 0; t < most; t += 0.05) {
    if (r.wreck) return { cues, log }; const c = coach.cue(); assert.ok(c, 'it always has something to say'); if (c.say !== said) { said = c.say; cues.push(c); log.push(`${r.time.toFixed(1)} ${c.id ?? '-'} ${c.to?.toFixed(3) ?? ''} ${c.say}`); }
    if (c.id === 'done') { assert.equal(r.stuck(), false); return { cues, log }; }
    if (c.id !== on) { const was = r.controls.find((q) => q.id === on); if (was?.kind === 'spring') r.put(was.id, Math.max(0, was.min)); on = c.id; lag = 0.35 + 0.2 * next(); miss = (next() - 0.5) * 1.2; }
    if (lag > 0) lag -= 0.05; else if (c.id) { const q = r.controls.find((k) => k.id === c.id)!, to = c.to! + (c.near ?? 0) * miss * (Math.abs(c.to! - q.min) < 1e-9 ? 0 : 1), pace = (q.kind === 'switch' ? 99 : q.kind === 'wheel' ? q.turn! : (q.max - Math.max(0, q.min)) * 1.6) * (c.slow ? 0.35 : 1) * 0.05; if (q.kind === 'spring') r.put(c.id, r.at(c.id) + Math.max(-pace * 1.5, Math.min(pace * 1.5, to - r.at(c.id)))); else r.put(c.id, r.at(c.id) + Math.max(-pace, Math.min(pace, to - r.at(c.id)))); }
    r.tick(0.05);
  }
  throw new Error(`${kind} never finished. ${log.slice(-8).join(' | ')} ${JSON.stringify(r.gauges().map((g) => [g.label, +g.value.toFixed(3)]))}`);
}
