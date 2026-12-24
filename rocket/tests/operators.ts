import type { Rig, RigKind } from '../src/sim/rigs';

/** What a careful operator does, looking only at the gauges and the card. Called twenty times a second. */
type Operator = (r: Rig, g: (label: string) => number, s: Record<string, number>) => boolean | void;
const plan = (r: Rig, k: string) => Number(r.plan[k]);
export const CAREFUL: Record<RigKind, Operator> = {
  press: (r, g, s) => {
    r.put('tilt', r.at('tilt') - g('Ram tilt') * 0.2); r.put('oven', plan(r, 'heat')); if (g('Part') > plan(r, 'heat') - 4 && Math.abs(g('Ram tilt')) < 0.02) r.put('carry', 1);
    if (r.on('carry') && Math.abs(g('Ram tilt')) < 0.03) s.go = 1; if (s.go) r.put('ram', g('Travel') < 1.5 ? 0.8 : 0.25); return g('Travel') >= 1.5 && g('Part') < 190;
  },
  furnace: (r, g, s) => {
    r.put('door', 1); if (g('Pressure') < 0.0008) s.low = 1; r.put('gas', s.low ? 0.5 : 0); r.put('pump', s.low ? 0 : 1); const want = plan(r, 'temp'), hold = plan(r, 'hold');
    if (g('At temperature') >= hold) s.done = 1; if (s.done) { r.put('power', 0); if (g('Work') < plan(r, 'swap')) r.put('fan', 1); if (g('Work') < 280) { r.put('door', 0); return true; } return; }
    if (s.low) { const aim = Math.min(want, g('Work') + 380); r.put('power', r.at('power') + Math.max(-1, Math.min(1, (aim - g('Wall')) * 0.01))); if (g('Work') < want - 60) return; r.put('power', ((want - 70) / 2500) * 100); }
  },
  autoclave: (r, g, s) => {
    if (!s.t) { s.t = 1; r.put('vac', 1); } const psi = plan(r, 'psi'); if (g('Vessel') > 20) r.put('vac', 0); if (!s.cool) r.put('press', g('Vessel') < psi ? 0.6 : 0);
    if (g('Vessel') >= psi) s.up = 1; if (!s.up) return;
    if (g('Above 240') > 85) s.cool = 1; if (s.cool) { r.put('heat', 0); r.put('press', 0); if (g('Panel') < 145) r.put('vent', 1); return g('Vessel') < 1 && g('Panel') < 145; }
    const air = Math.min(plan(r, 'temp'), g('Panel') + 60); r.put('heat', r.at('heat') + Math.max(-0.6, Math.min(0.6, (air - g('Air')) * 0.05)));
  },
  hydro: (r, g, s) => {
    const wet = !/Nitrogen/.test(String(r.plan.fluid)), goal = plan(r, 'psi'), cycles = 'cycles' in r.plan ? plan(r, 'cycles') : 1, min = 'min' in r.plan ? plan(r, 'min') : 2;
    if (!s.full) { r.put('vent', 1); r.put('fill', 1); if (g('Water') >= 99.9 || !wet) { s.full = 1; r.put('fill', 0); r.put('vent', 0); } return; }
    if (g('Cycles done') >= cycles) { r.put('dump', 1); r.put('pump', 0); if (g('Pressure') < 0.5) { r.put('vent', 1); r.put('drain', 1); } return g('Pressure') < 1 && (g('Water') < 4 || !wet); }
    if (g('This hold') > min + 0.4) s.down = 1; if (s.down) { r.put('pump', 0); r.put('dump', 0.3); if (g('This hold') === 0 && g('Pressure') < goal * 0.1) { s.down = 0; r.put('dump', 0); } return;}
    r.put('pump', g('Pressure') < goal * 1.004 ? Math.min(1, Math.max(0.08, (goal * 1.01 - g('Pressure')) / goal * 6)) : 0);
  },
  pit: (r, g, s) => {
    r.put('pump', 1); if (g('Pit') > 0.9 && !s.ok) return; s.ok = 1; const want = plan(r, 'rpm'); if (g('Held') >= 5.2) s.done = 1;
    if (s.done) { r.put('air', 0); r.put('brake', 1); return g('Speed') < 150; } r.put('air', g('Speed') < want ? (want - g('Speed') > 2000 ? 1 : 0.25) : 0);
  },
  roll: (r, g, s) => {
    const rate = 1, bore = g('Bore, if closed now'); if (!s.n) { s.n = 1; s.top = 20; s.way = 1; } r.put('top', s.top); r.put('feed', s.way * rate); const end = s.way > 0 ? g('Sheet') > 99.9 : g('Sheet') < 0.1; if (!end) return;
    if (bore < plan(r, 'dia') + 0.012) { r.put('feed', 0); return true; } s.way *= -1; const next = s.top * bore / plan(r, 'dia'); s.top = Math.min(next * (next - s.top > 4 ? 0.985 : 1), s.top + 20);
  },
  printer: (r, g, s) => {
    r.put('argon', 1); r.put('watts', 285); r.put('speed', 960); r.put('dose', 1.4); if (g('Oxygen') > 0.09) return; s.go = 1;
    if (g('Layers') < 100) { r.put('level', r.at('level') - g('Level') * 0.3); if (Math.abs(g('Level')) < 5) r.put('go', 1); return; }
    r.put('shake', 1); if (g('Scale') > 1.801) return; r.put('shake', 0); r.put('relief', 1); if (g('Relief') < 6) return; r.put('cut', 1); s.cut = (s.cut ?? 0) + 1; return s.cut > 2;
  },
  slots: (r, g, s) => {
    if (!s.zero) { r.put('depth', r.at('depth') + (g('Touch') ? 0 : 0.01)); if (g('Touch')) { r.put('zero', 1); s.zero = 1; } return; }
    r.put('rpm', 5000); r.put('coolant', 1); if (g('Slots') >= plan(r, 'count')) { r.put('feed', 0); r.put('depth', -2); return true; }
    const deep = plan(r, 'deep'); if (!s.down) { r.put('depth', r.at('depth') + Math.max(0, Math.min(0.05, deep - g('Depth on the dial')))); if (g('Depth on the dial') >= deep - 0.001) s.down = 1; return; }
    r.put('feed', 0.45); if (g('Slot just cut')) r.put('depth', r.at('depth') + Math.max(0, deep - g('Slot just cut')) * 0.5); r.put('feed', g('Chatter') > 0.7 ? r.at('feed') * 0.8 : 0.45);
  },
  booth: (r, g, s) => {
    r.put('dryer', 80); r.put('speed', 1); s.t = (s.t ?? 0) + 0.05; if (g('Humidity') > plan(r, 'humid') && !s.ok) return; s.ok = 1;
    const c = g('Carriage'), out = c > 78 || c < 22; if (out && g('Average') > plan(r, 'mm') - 0.8) s.done = 1; if (out) r.put('gun', s.done ? 0 : 1); return !!s.done;
  },
  crimper: (r, g, s) => { if (g('Pins done') >= 6) return true; const w = g('Copper in the window'); if (g('Jaws') < 5) r.put('wire', r.at('wire') + (0.9 - w) * 0.5); if (Math.abs(w - 0.9) < 0.02 && g('Jaws') < 5) s.sq = 1; if (g('Jaws') > 96) s.sq = 0; r.put('grip', s.sq ? 1 : 0); return false; },
  shaker: (r, g, s) => { r.put('drive', g('Sensor') > 0.5 ? 0.05 : 0.15); r.put('hz', r.at('hz') + 0.004); s.t = 1; return r.at('hz') > 5; },
};
export function operate(r: Rig, by: Operator, most = 600): Rig {
  const s: Record<string, number> = {}; const g = (label: string) => { const q = r.gauges().find((x) => x.label === label); if (!q) throw new Error(`no gauge ${label}`); return q.value; };
  for (let t = 0; t < most; t += 0.05) { if (r.wreck || by(r, g, s)) return r; r.tick(0.05); }
  throw new Error(`${r.name} never finished: ${JSON.stringify(r.gauges().map((q) => [q.label, q.value]))}`);
}
