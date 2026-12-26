import { bladeFor, type Scanner } from '../src/sim/rigs-shop';
import type { Bridge, Gauger } from '../src/sim/rigs-wall';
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
  grinder: (r, g, s) => {
    const over = g('Diameter') - plan(r, 'dia'); if (s.dress) { r.put('dress', 1); if (g('Wheel loaded') < 10) { s.dress = 0; r.put('dress', 0); } return; } r.put('coolant', 1); r.put('table', 1);
    if (g('Wheel loaded') > 55) { s.dress = 1; r.put('in', r.at('in') - 0.2); r.put('table', 0); return; }
    if (g('Metal') > 24.5 && over < 0.06) return; if (over < 0.008) { s.end = 1; } if (s.end) { r.put('in', r.at('in') - 0.1); return true; }
    if (g('Sparks') < 60 * Math.min(1, over / 0.12)) r.put('in', r.at('in') + (over > 0.1 ? 0.002 : 0.0004)); return;
  },
  balancer: (r, g, s) => {
    s.p ??= 0; if (s.p === 0) { r.put('drive', 0.8); s.t = (s.t ?? 0) + 0.05; if (s.t > 5) { if (g('Pump end, too heavy by') < 2 && g('Turbine end, too heavy by') < 2) s.ok = 1; r.put('drive', 0); s.p = 1; s.t = 0; s.end = 0; } return; }
    if (g('Speed') > 5) return; if (s.ok) return true; const side = s.end ? 'Turbine' : 'Pump';
    if (s.p === 1) { r.put('far', s.end); r.put('turn', g(`${side} end, heavy at`)); r.put('cut', g(`${side} end, too heavy by`) * 0.95); r.put('grind', 1); s.p = 2; return; }
    if (r.on('grind')) return; if (s.end) { s.p = 0; } else { s.end = 1; s.p = 1; } return;
  },
  stirrer: (r, g, s) => {
    r.put('rpm', plan(r, 'rpm')); if (g('Along the seam') >= 100) { r.put('travel', 0); r.put('pin', 0.3); return r.time > 5 && r.at('pin') > 0.29; }
    if (!s.down) { r.put('pin', Math.max(plan(r, 'gap'), r.at('pin') - 0.01)); if (r.at('pin') <= plan(r, 'gap')) { s.down = 1; s.f = g('Push on the pin'); } return; }
    if (g('Push on the pin') > s.f + 0.1) r.put('pin', r.at('pin') + 0.0003); r.put('side', r.at('side') - g('Pin off the seam') * 0.4); if (g('Metal') > 775) r.put('travel', 5 / 12); return;
  },
  xray: (r, g, s) => {
    r.put('kv', 120); const want = Number(r.plan.views ?? 4); s.n ??= 0; if (!s.set) { r.put('secs', 11); s.set = 1; } if (r.on('fire')) return; const f = g('Last film, how dark');
    if (s.shot) { s.shot = 0; if (f < 2.2) { r.put('secs', r.at('secs') * 1.15); return; } if (f > 3.3) { r.put('secs', r.at('secs') * 0.9); return; } s.n++; r.put('angle', s.n * 25); }
    if (s.n >= want) { r.put('door', 0); return true; } r.put('door', 1); r.put('fire', 1); s.shot = 1; return;
  },
  plater: (r, g) => {
    r.put('heat', 120); r.put('stir', 0.7); r.put('filter', 1); if (g('Bath') < 112 && !g('Hours with current')) return; r.put('acid', g('pH') > 4.1 ? 0.3 : 0); if (g('Hours with current') >= plan(r, 'hours')) { r.put('amps', 0); return true; } r.put('amps', plan(r, 'density')); return;
  },
  winder: (r, g, s) => {
    r.put('blade', 0.47); const done = g('Layers') >= plan(r, 'layers') - 0.05; r.put('spin', done ? 0 : Math.min(0.8, r.at('spin') + 0.01)); if (done) return r.stuck() === false; if (!s.brake) { s.brake = 1; r.put('brake', plan(r, 'tension') / 0.8); r.put('ride', 1); }
    if (!g('Pull on the thread')) return; r.put('brake', r.at('brake') + (plan(r, 'tension') - g('Pull on the thread')) * 0.1); r.put('ride', r.at('ride') - g('Lay') * 0.002); return;
  },
  eroder: (r, g, s) => { r.put('flush', 0.8); r.put('amps', 5); if (g('Holes through') >= 37) { r.put('feed', 0); return true; } if (g('Rod left') < 18 || s.swap) { s.swap = 1; r.put('feed', 0); if (r.at('feed') === 0) { r.put('rod', 1); if (g('Rod left') > 50) s.swap = 0; } return; } r.put('feed', 0.33); return; },
  sniffer: (r, g, s) => {
    r.put('pump', 1); if (g('Background') > 1.5 && !s.ok) return; s.ok = 1; if (!s.known) { r.put('known', 1); if (g('Leak needle') > 22) { s.known = 1; r.put('known', 0); } return; }
    if (s.back) { r.put('press', 0); return r.stuck() === false; } r.put('press', 1); if (g('Helium') < plan(r, 'psi') * 0.97) return; r.put('wand', r.at('wand') + 0.4); if (r.at('wand') >= 100 && g('At pressure') >= plan(r, 'min')) s.back = 1; return;
  },
  saw: (r, g) => { const v = bladeFor(r.plan.metal); if (g('Cut through') >= 100) { r.put('feed', 0); r.put('speed', 0); return true; } r.put('wet', 1); r.put('speed', v); r.put('feed', Math.max(0.1, r.at('feed') + (0.048 - g('Chip')) * 0.8)); return; },
  jet: (r, g) => { if (g('Along the cut') >= 100) { r.put('go', 0); r.put('grit', 0); r.put('pump', 0); return g('Pump') < 90; } r.put('pump', 4000); if (g('Pump') < 3800) return; r.put('high', r.at('high') + (3 - g('Nozzle to plate')) * 0.5); if (g('Nozzle to plate') > 3.5) return; r.put('grit', 1); if (r.at('go') || g('Depth of cut') >= 100) r.put('go', 0.27); return; },
  brake: (r, g, s) => { r.put('nose', 10); r.put('across', 1); const want = plan(r, 'angle'); s.to ??= 72; const d = 10 + 5 * plan(r, 'thick') * Math.tan((s.to * Math.PI) / 360); if (!s.up) { r.put('ram', r.at('ram') + 0.2); if (r.at('ram') >= d) s.up = 1; return; } r.put('ram', r.at('ram') - 0.4); if (r.at('ram') > 9) return; const got = g('Angle, ram up'); if (got > want - 0.6) return true; s.to += (want - 0.2 - got) * 1.0; s.up = 0; return; },
  bender: (r, g, s) => { const want = plan(r, 'angle'); if (!s.off) { r.put('oil', 1); r.put('core', 1); r.put('clamp', 1); const go = g('Arm') < (s.to ?? want + 1.5); r.put('arm', go ? 0.4 : 0); r.put('boost', go ? 0.4 : 0); if (!go) { s.off = 1; s.t = 0; } return; } r.put('clamp', 0); if (++s.t < 4) return; if (g('Tube, clamp off') < want - 0.8) { s.to = (s.to ?? want + 1.5) + 0.9; s.off = 0; s.to += 0; return; } r.put('core', 0); return true; },
  spinner: (r, g, s) => { r.put('spin', 0.8); const f = g('Metal'); if (g('Laid on the form') >= 99) { r.put('torch', 0); r.put('push', 0); r.put('spin', f < 200 ? 0 : 0.8); return f < 195; } r.put('torch', f < 680 ? 1 : 0.5); if (f < 610) return; if (g('Rim wave') > 1) s.iron = 1; if (g('Rim wave') < 0.2) s.iron = 0; r.put('push', s.iron ? 0.3 : 0.6); if (s.iron) r.put('out', r.at('out') - 0.05); else if (r.at('out') < g('Laid on the form') + 1) r.put('out', r.at('out') + 0.2); return; },
  puller: (r, g) => { r.put('grip', 1); if (r.stuck() === 'The pieces are still in the grips.') { r.put('pull', 0); r.put('grip', 0); return true; } if (!g('Yield')) { r.put('clip', 1); r.put('pull', 0.19); return; } r.put('clip', 0); r.put('pull', 1); return; },
  flow: (r, g) => { r.put('pump', 18); r.put('back', 10); r.put('bleed', g('Air in the line') > 0 ? 1 : 0); if (g('Air in the line') > 0 || Math.abs(g('Drop') - plan(r, 'drop')) > 0.1) return; r.put('catch', 1); if (g('Clock') > 20.5) { r.put('catch', 0); return true; } return; },
  scanner: (r, g, s) => {
    r.put('wet', 1); if (r.on('block')) { if (Math.abs(g('Early echo') - 80) < 3) { s.n = (s.n ?? 0) + 1; if (s.n > 12) r.put('block', 0); } else { s.n = 0; r.put('gain', r.at('gain') + (g('Early echo') < 80 ? 0.1 : -0.1)); } return; }
    const q = r as Scanner; if (q.at('mark')) { r.put('mark', 0); return; } const x = g('Across'), y = g('Down');
    if (s.hunt) { r.put('sweep', 0.1); if (g('Early echo') > s.best) { s.best = g('Early echo'); s.bx = x; s.by = y; } s.hunt++; if (s.hunt > 400) { s.hunt = 0; } return; }
    s.dir ??= 1; r.put('sweep', 0.45); s.row ??= 4; r.put('row', s.row); if (g('Early echo') > 25 && !q.marked.some(([a, b]) => Math.hypot(a - x, b - y) < 14)) { s.pk = Math.max(s.pk ?? 0, g('Early echo')); if (g('Early echo') < s.pk) { r.put('mark', 1); s.pk = 0; } }
    const end = s.dir > 0 ? x >= 99.9 : x <= 0.1; if (end) { s.dir = -s.dir; s.row += 7; if (s.row > 100) { r.put('sweep', 0); return true; } } return;
  },
  pocket: (r, g) => { r.put('wet', 1); const done = g('Pocket depth') > plan(r, 'deep') - 0.05 && g('Floor at that depth') > 98; if (done) { r.put('feed', 0); r.put('rpm', 0); r.put('door', 0); return true; } r.put('door', 1); r.put('rpm', 9000); const all = g('Floor at that depth') > 98; if (all || !r.at('deep')) r.put('deep', Math.min(plan(r, 'deep'), r.at('deep') + 3)); r.put('feed', 0.62); return; },
  tapper: (r, g, s) => { r.put('wet', 1); const tap = g('Drilled') >= 4; if (g('Threaded') >= 4) { r.put('down', 0); if (g('Tip, below the face') > -8) return; r.put('rpm', 0); return true; } if (tap && !r.on('tap')) { r.put('down', 0); if (g('Tip, below the face') > -8) return; r.put('tap', 1); r.put('rpm', 240); return; } if (!tap) r.put('rpm', 2000); if (g('Tip, below the face') >= (tap ? 18 : 22) || g('Chips in the hole') > 60) s.up = 1; if (s.up) { r.put('down', 0); if (g('Chips in the hole') <= 0 && (g('Tip, below the face') <= -8 || !tap && g('Tip, below the face') < 0)) s.up = 0; return; } r.put('down', tap ? 0.5 : 0.8); return; },
  bridge: (r, g, s) => { const want = plan(r, 'tall'), q = r as Bridge; if (s.off) { r.put('feed', 0); r.put('rpm', 0); r.put('clamp', 0); return true; } r.put('clamp', 0.4); r.put('rpm', 1200); s.to ??= 42.4; r.put('down', 45 - s.to); r.put('feed', s.to <= want ? 0.4 : 0.6); s.from ??= q.gone; if (q.gone - s.from > q.lanes.long) { s.from = q.gone; if (s.to <= want) s.off = 1; s.to = Math.max(want, s.to - 0.5); } return; },
  gauger: (r, g, s) => { const q = r as Gauger; if (!q.ready) { r.put('ball', 1); return; } r.put('ball', 0); s.n ??= 0; if (q.points.length >= 6) { r.put('x', 0); r.put('y', 0); r.put('tag', Math.abs(g('Bore') - 100) > 0.05 ? 1 : 0); return true; } if (q.points.length > s.n) { r.put('x', 0); r.put('y', 0); if ((s.t = (s.t ?? 0) + 1) > 12) { s.n = q.points.length; s.t = 0; } return; } const a = s.n * 1.047 + 0.2, fast = Math.hypot(...q.at_) < 38 ? 0.8 : 0.3; r.put('x', Math.cos(a) * fast); r.put('y', -Math.sin(a) * fast); return; },
};
export function operate(r: Rig, by: Operator, most = 600): Rig {
  const s: Record<string, number> = {}; const g = (label: string) => { const q = r.gauges().find((x) => x.label === label); if (!q) throw new Error(`no gauge ${label}`); return q.value; };
  for (let t = 0; t < most; t += 0.05) { if (r.wreck || by(r, g, s)) return r; r.tick(0.05); }
  throw new Error(`${r.name} never finished: ${JSON.stringify(r.gauges().map((q) => [q.label, q.value]))}`);
}
