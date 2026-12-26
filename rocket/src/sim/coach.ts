import type { Rig, RigKind } from './rigs';
import { bladeFor, type Scanner } from './rigs-shop';
import type { Bridge, Gauger } from './rigs-wall';

/**
 * Someone at your shoulder who points: this one, now, to there. One thing at a time, for one pair of hands.
 * It knows the job card and the gauges, and nothing you could not see for yourself. It can be sent away.
 */
export interface Cue { /** The control to use, `done` to take the piece out, or nothing to do but wait. */ id: string | null; /** Where to put it. */ to?: number; /** How near is near enough. */ near?: number; /** Take your time over it. */ slow?: boolean; say: string }
type Memory = Record<string, number>;
interface Eye { r: Rig; /** A gauge. */ g: (label: string) => number; /** Where the hands have put a control. A heavy one may still be on its way. */ at: (id: string) => number; /** The job card. */ p: (k: string) => number; s: Memory }
const wait = (say: string): Cue => ({ id: null, say }), OUT: Cue = { id: 'done', say: 'That is it. Take it out.' };
/** Ask for a control only if it is not there yet. */
const put = (e: Eye, id: string, to: number, say: string, near?: number, slow?: boolean): Cue | null => { const c = e.r.controls.find((q) => q.id === id)!, t = Math.min(c.max, Math.max(c.min, to)), by = near ?? (c.kind === 'switch' ? 0.5 : (c.max - c.min) * 0.05); return Math.abs(e.at(id) - t) > by ? { id, to: t, near: by, say, ...(slow ? { slow } : {}) } : null; };
/** A spring goes home when it is let go, so it is asked for as long as it is needed. */
const hold = (e: Eye, id: string, to: number, say: string, near = 0.08): Cue => ({ id, to, near, say });
const n0 = (v: number): string => Math.round(v).toLocaleString('en-US');
/** Off means all the way off. */ const OFF = 0.002;

const COACH: Record<RigKind, (e: Eye) => Cue | null> = {
  press: (e) => {
    const { g, at, p } = e, tilt = () => put(e, 'tilt', at('tilt') - g('Ram tilt'), 'Turn this until Ram tilt reads zero.', 0.02); if (at('carry') < 0.5) return tilt() ?? put(e, 'oven', p('heat'), `Set the oven to ${p('heat')} °F.`, 4) ?? (g('Part') < p('heat') - 5 ? wait('Wait for the part to heat right through.') : put(e, 'carry', 1, 'Carry the part to the press. It starts to cool at once.'));
    if (g('Travel') < 1.5) return tilt() ?? put(e, 'ram', 0.55, 'Push the ram down before the part cools.', 0.1) ?? wait('Keep pushing until it is all the way on.'); return put(e, 'ram', 0.25, 'It is on. Ease back to about 25 percent and hold it there.', 0.07) ?? (g('Part') > 195 ? wait('Hold it down until the part is below 200 °F.') : OUT);
  },
  furnace: (e) => {
    const { g, p, s } = e, want = p('temp'); if (g('Pressure') < 0.0009) s.low = 1; if (g('At temperature') >= p('hold') - 1) s.done = 1;
    if (s.done) return put(e, 'power', 0, 'Long enough. Power right off.', 1) ?? (g('Work') > p('swap') + 40 ? wait(`Wait until the work is down to ${n0(p('swap'))} °F.`) : g('Work') > 290 || e.at('door') < 0.5 ? put(e, 'fan', 1, 'Start the argon fan to cool it faster.') ?? (g('Work') > 290 ? wait('Wait until the work is below 300 °F.') : OUT) : put(e, 'door', 0, 'Open the door.'));
    return put(e, 'door', 1, 'Shut the door.') ?? (s.low ? null : put(e, 'pump', 1, 'Start the vacuum pump.') ?? wait('Wait until the pressure is under 0.001 torr.')) ?? put(e, 'gas', 0.5, 'Now let the gas in, about halfway.', 0.2) ?? put(e, 'power', ((want - 70) / 2500) * 100, `Turn the power up to ${(((want - 70) / 2500) * 100).toFixed(1)} percent. That gives ${n0(want)} °F.`, 0.3) ?? wait(`Leave it alone. It needs ${p('hold')} minutes at ${n0(want)} °F.`);
  },
  autoclave: (e) => {
    const { g, p, s } = e, psi = p('psi'), v = g('Vessel'); if (v >= psi - 0.9) s.up = 1; if (g('Above 240') > 84) s.cool = 1;
    if (s.cool) return put(e, 'press', 0, 'Shut the nitrogen.', OFF) ?? put(e, 'heat', 0, 'It has set. Heat off.', 1) ?? (g('Panel') > 147 ? wait('Let it cool under pressure, to below 150 °F.') : v > 0.9 ? put(e, 'vent', 1, 'Now open the vent.', 0.2) ?? wait('Wait for the pressure to go.') : OUT);
    if (!s.up) return (v < 20 ? put(e, 'vac', 1, 'Pull a vacuum on the bag first.') : put(e, 'vac', 0, 'Over 20 psi. Take the bag off the pump.')) ?? (v < psi - 7 ? put(e, 'press', 0.5, 'Let nitrogen in, about halfway.', 0.12) : put(e, 'press', 0.16, 'Nearly there. Ease the nitrogen back.', 0.05)) ?? wait(`Wait for ${psi} psi.`);
    return put(e, 'press', 0, 'That is enough. Shut the nitrogen.', OFF) ?? put(e, 'vac', 0, 'Take the bag off the pump.') ?? put(e, 'heat', (p('temp') - 70) / 4.3, `Turn the heat up to ${n0((p('temp') - 70) / 4.3)} percent.`, 1) ?? wait('Leave it alone. It needs 80 minutes above 240 °F.');
  },
  hydro: (e) => {
    const { r, g, p, s } = e, gas = /Nitrogen|Helium/.test(String(r.plan.fluid)), goal = p('psi'), cycles = 'cycles' in r.plan ? p('cycles') : 1, min = 'min' in r.plan ? p('min') : 2, P = g('Pressure');
    if (!s.full && !gas) { if (g('Water') < 99.5) return put(e, 'vent', 1, 'Open the high vent, so the air can get out.') ?? put(e, 'fill', 1, 'Now fill it with water.', 0.3) ?? wait('Wait until it is full.'); s.full = 1; }
    if (g('Cycles done') >= cycles) return P >= 0.6 ? put(e, 'dump', 0.4, 'Last one done. Let it down gently.', 0.12) ?? wait('Wait for the needle to reach zero.') : put(e, 'vent', 1, 'Open the high vent before you drain it.') ?? (!gas && g('Water') > 4 ? put(e, 'drain', 1, 'Now drain it.', 0.3) ?? wait('Wait until it is empty.') : OUT);
    if (g('This hold') > min + 0.2) s.down = 1; if (P < goal * 0.09) s.down = s.top = 0; if (P >= goal) s.top = 1; if (P < goal * 0.978) s.top = 0; if (s.down) return put(e, 'dump', 0.3, 'Held long enough. Let it down gently.', 0.1) ?? wait('Wait until it is nearly at zero.');
    return put(e, 'fill', 0, 'Full. Shut the fill.', OFF) ?? put(e, 'vent', 0, 'Shut the high vent.') ?? put(e, 'dump', 0, 'Shut the let-down valve.', OFF) ?? (P < goal * 0.82 ? hold(e, 'pump', 0.8, `Pump it up to ${n0(goal)} psi.`, 0.25) : !s.top ? hold(e, 'pump', 0.11, `Gently now, right up to ${n0(goal)}. Not under.`, 0.04) : wait(`Hands off. Hold it for ${min} minutes.`));
  },
  pit: (e) => {
    const { g, at, p, s } = e, want = p('rpm'), v = g('Speed'); if (g('Held') >= 5.1) s.done = 1;
    if (s.done) return put(e, 'air', 0, 'Long enough. Shut the air.', OFF) ?? (v > 190 ? put(e, 'brake', 1, 'Now the brake.', 0.2) ?? wait('Wait for it to stop.') : OUT);
    if (g('Pit') > 0.95 && v < 100) return put(e, 'pump', 1, 'Start the vacuum pump.') ?? wait('Wait until the pit is under 1 torr.');
    const stay = (0.02 * want) / 9000, d = (v - want) / want; if (Math.abs(d) < 0.008) s.on = 1; if (Math.abs(d) > 0.016) s.on = 0; void at;
    return v < want * 0.55 ? put(e, 'air', 1, 'Open the air right up, to get through the whirl quickly.', 0.1) ?? wait('Let it run up.') : v < want * 0.88 ? put(e, 'air', 0.4, 'Past the whirl. Ease the air back to 40 percent.', 0.06) ?? wait('Let it run up.') : s.on ? put(e, 'air', stay, `Hold it here, at about ${n0(stay * 100)} percent air.`, 0.02) ?? wait('Steady. Five seconds.') : d < 0 ? put(e, 'air', 0.24, 'Nearly there. About 24 percent.', 0.04) ?? wait(`Wait for ${n0(want)} rpm.`) : put(e, 'air', 0.05, 'A little too fast. Ease the air back.', 0.03) ?? wait(`Wait for ${n0(want)} rpm.`);
  },
  roll: (e) => {
    const { g, p, s } = e, x = g('Sheet'); s.top ??= 20; s.way ??= 1;
    if (s.way > 0 ? x > 99.9 : x < 0.1) { const bore = g('Bore, if closed now'); if (bore < p('dia') + 0.03) return OUT; s.way = -s.way; const to = (e.at('top') * bore) / p('dia'); s.top = Math.min(to - s.top > 4 ? to * 0.985 : to, s.top + 20); }
    return put(e, 'top', s.top, `Set the top roll to ${s.top.toFixed(1)}.`, 0.1) ?? hold(e, 'feed', s.way, s.way > 0 ? 'Push it forward and hold, until the whole sheet is through.' : 'Pull it back and hold, until the whole sheet is through.', 0.2);
  },
  printer: (e) => {
    const { g, at } = e; if (g('Layers') < 100) {
      const set = put(e, 'argon', 1, 'Argon in, all the way.', 0.03) ?? put(e, 'watts', 285, 'Set the laser to 285 watts.', 8) ?? put(e, 'speed', 960, 'Set the scan speed to 960.', 25) ?? put(e, 'dose', 1.4, 'Powder dose, 1.4 layers.', 0.1); if (set) return set;
      if (at('go') < 0.5) return g('Oxygen') > 0.09 ? wait('Wait until the oxygen is under 0.1 percent.') : put(e, 'level', at('level') - g('Level'), g('Layers') > 1 ? 'It stopped, and the plate has shrunk. Turn this until Level reads zero.' : 'Turn this until Level reads zero.', 8) ?? put(e, 'go', 1, g('Layers') > 1 ? 'Carry on printing.' : 'Start the print.'); return wait('Watch it grow. If it stops, there is something to fix.');
    }
    return g('Relief') < 0.1 && g('Scale') > 1.805 ? put(e, 'shake', 1, 'Shake the loose powder out.') ?? wait('Wait until the scale stops falling.') : put(e, 'shake', 0, 'Stop shaking.') ?? put(e, 'relief', 1, 'Heat it, to take the stress out.') ?? (g('Relief') < 5.5 ? wait('Give it more than 5 hours.') : put(e, 'cut', 1, 'Now cut it off the plate.')) ?? OUT;
  },
  slots: (e) => {
    const { r, g, at, p, s } = e, deep = p('deep'), dial = g('Depth on the dial'), feed = Math.min(0.45, (0.55 * (5000 / 1600) * Math.max(0.5, p('width')) * 1.6) / deep);
    if (g('Slots') >= p('count')) return put(e, 'feed', 0, 'All cut. Stop the feed.', OFF) ?? (r.stuck() ? put(e, 'depth', -2, 'Wind the cutter up and out.', 0.4) : null) ?? OUT;
    if (at('zero') < 0.5) return g('Touch') ? { id: 'zero', to: 1, near: 0.5, say: 'It touches. Set zero here.' } : { id: 'depth', to: at('depth') + 0.4, near: 0.02, slow: true, say: 'Bring the cutter down slowly, until Touch lights.' };
    return put(e, 'rpm', 5000, 'Spindle to 5,000 rpm.', 300) ?? (r.at('rpm') < 4500 ? wait('Wait for the spindle.') : null) ?? put(e, 'coolant', 1, 'Coolant on.', 0.3) ?? (!s.down && Math.abs(deep - dial) > 0.03 ? put(e, 'depth', at('depth') + deep - dial, `Go down to ${deep} mm on the dial.`, 0.02) : (s.down = 1, null)) ?? (g('Slot just cut') && deep - g('Slot just cut') > 0.04 ? put(e, 'depth', at('depth') + deep - g('Slot just cut'), 'The cutter has worn. Go down a hair.', 0.01) : null) ?? put(e, 'feed', feed, `Feed, about ${n0(feed * 100)} percent.`, 0.06) ?? wait('Let it cut. Keep an eye on the slot depth.');
  },
  booth: (e) => {
    const { g, p, s } = e, c = g('Carriage'), out = c > 78 || c < 22, set = put(e, 'dryer', 80, 'Dryer to 80 percent.', 5) ?? put(e, 'speed', 1, 'Carriage to full speed.', 0.06); if (set && !s.on) return set; if (!s.on && g('Humidity') > p('humid')) return wait(`Wait until the air is down to ${p('humid')} percent.`);
    if (s.on && out && g('Average') > p('mm') - 0.9) s.done = 1; if (s.done) return e.at('gun') > 0.02 ? wait('That is thick enough. Let go of the trigger.') : OUT; if (!s.on && !out) return wait('Get ready. Start when the gun is off the end.'); s.on = 1; return hold(e, 'gun', 1, 'Pull the trigger and keep it pulled.', 0.1);
  },
  crimper: (e) => { const { g, at, s } = e, w = g('Copper in the window'); if (g('Pins done') >= 6) return OUT; if (g('Jaws') > 96) s.open = 1; if (g('Jaws') < 5) s.open = 0; if (s.open) return wait('Let go of the handle.'); return (g('Jaws') < 8 && !(Math.abs(w - 0.9) < 0.06) ? put(e, 'wire', at('wire') + 0.9 - w, 'Push the wire in until 0.90 shows in the window.', 0.03) : null) ?? hold(e, 'grip', 1, 'Squeeze the handle right shut.', 0.05); },
  shaker: (e) => { const { g, at, s } = e; if (at('hz') > 4.9) return put(e, 'drive', 0, 'Drive off. The loudest place was its note.', 0.01) ?? OUT; if (g('Sensor') > 0.45) s.loud = 1; return (s.loud ? put(e, 'drive', 0.05, 'It is getting loud. Back the drive off to 5 percent.', 0.02) : put(e, 'drive', 0.12, 'A little drive, about 12 percent.', 0.03)) ?? put(e, 'hz', 5, 'Turn the frequency up slowly, all the way to 5.', 0.08, true); },
  grinder: (e) => {
    const { r, g, at, p, s } = e, over = g('Diameter') - p('dia'), sparks = g('Sparks'); if (g('Wheel loaded') > 52 && !s.dress) { s.dress = 1; s.back = at('in') - 0.22; }
    if (s.dress) { const back = s.dress === 1 ? put(e, 'in', s.back, 'The wheel is loaded. Back it off.', 0.02) : null; if (back) return back; s.dress = 2; if (g('Wheel loaded') > 12) return hold(e, 'dress', 1, 'Hold the diamond on it until it is clean.', 0.2); s.dress = 0; s.to = NaN; }
    const ready = put(e, 'coolant', 1, 'Coolant on.') ?? put(e, 'table', 1, 'Start the table moving.', 0.2); if (ready) return ready;
    if (Number.isFinite(s.to)) { const c = put(e, 'in', s.to, s.fine ? `The sparks have died. It is ${over.toFixed(3)} mm over, so go in that much.` : 'Wheel in, a little at a time.', s.fine ? 0.002 : 0.008, !!s.fine); if (c) return c; s.to = NaN; s.since = r.time; }
    if (over < 0.009) return sparks < 1 ? OUT : wait('It is on size. Let the sparks die.'); const left = over - sparks / 600;
    if (left > 0.13) { if (sparks < 45 && r.time - (s.since ?? 0) > (sparks < 1 ? 0 : 0.7)) { s.fine = 0; s.to = at('in') + Math.min(0.05, left - 0.09); } return Number.isFinite(s.to) ? put(e, 'in', s.to, 'Wheel in, a little at a time.', 0.008) : wait('Good sparks. Let it cut.'); }
    if (sparks > 1.5 || g('Metal') > 24.5) return wait('Hands off. Let the sparks die and the metal cool.'); s.fine = 1; s.to = at('in') + over; return put(e, 'in', s.to, `The sparks have died. It is ${over.toFixed(3)} mm over, so go in that much.`, 0.002, true);
  },
  balancer: (e) => {
    const { r, g, at, s } = e, ends = ['Pump', 'Turbine'] as const; s.p ??= 0;
    if (s.p === 0) { if (g('Speed') > 800) s.since ??= r.time; const c = put(e, 'grind', 0, 'Stone off.') ?? put(e, 'drive', 0.8, 'Run it up, to about 80 percent.', 0.08); if (c) return c; if (g('Speed') < 800 || r.time - s.since < 3) return wait('Let the needles settle.'); s.p = 1; s.end = 0; s.since = NaN; }
    if (Number.isNaN(s.since)) delete s.since; const stop = put(e, 'drive', 0, 'Stop it. The needles keep their reading.', OFF); if (stop) return stop; if (g('Speed') > 50) return wait('Wait until it has stopped.');
    while (s.end < 2 && g(`${ends[s.end]} end, too heavy by`) < 2) { s.end++; s.skip = (s.skip ?? 0) + 1; } if (s.end >= 2) { if (s.skip >= 2) return OUT; s.p = 0; s.skip = 0; return wait('Now run it again, to see.'); }
    const side = ends[s.end], much = g(`${side} end, too heavy by`), where = g(`${side} end, heavy at`), off = ((((where - at('turn')) % 360) + 540) % 360) - 180; if (at('grind') > 0.5) { s.on = 1; return wait('Let the stone work.'); } if (s.on) { s.on = 0; s.end++; return wait('That end is done.'); }
    const c = put(e, 'far', s.end, s.end ? 'Now the turbine end.' : 'Pick the pump end.') ?? put(e, 'turn', at('turn') + off, `Turn the rotor until ${n0(where)}° is under the stone.`, 1.5) ?? put(e, 'cut', much * 0.95, `Take off ${n0(Math.min(80, much * 0.95))}, a bit less than it asks for.`, Math.min(1, much * 0.1)); return c ?? { id: 'grind', to: 1, near: 0.5, say: 'Grind.' };
  },
  stirrer: (e) => {
    const { r, g, at, p, s } = e, gap = p('gap'); if (g('Along the seam') >= 100) return put(e, 'travel', 0, 'The end of the seam. Stop.', OFF) ?? put(e, 'pin', 0.3, 'Lift the pin out.', 0.03) ?? OUT;
    if (!s.down) { const c = put(e, 'rpm', p('rpm'), `Spindle to ${p('rpm')} rpm.`, 6) ?? (r.at('rpm') < p('rpm') * 0.96 ? wait('Wait for the spindle.') : null) ?? put(e, 'pin', gap, `Lower the pin to ${gap} in.`, 0.001); if (c) return c; s.down = 1; }
    const off = g('Pin off the seam'), push = g('Push on the pin'), go = at('travel') > 0.1; if (go && Math.abs(off) > 0.022) s.side = 1; if (Math.abs(off) < 0.008) s.side = 0; if (s.side) return { id: 'side', to: at('side') - off, near: 0.006, say: 'The seam wanders. Bring the pin back onto it.' };
    if (Math.abs(push - 9.5) > 0.14) return { id: 'pin', to: at('pin') + (push - 9.5) / 130, near: 0.0004, slow: true, say: push > 9.5 ? 'The push is climbing. Raise the pin a hair.' : 'The push has dropped. Lower the pin a hair.' };
    return !go && g('Metal') < 775 ? wait('Wait. The metal has to reach 775 °F.') : put(e, 'travel', 5 / 12, 'Travel, 5 inches a minute.', 0.03) ?? wait('Steady. Watch the seam and the push.');
  },
  xray: (e) => {
    const { r, g, at, p, s } = e, want = 'views' in r.plan ? p('views') : 4, good = g('Good views'), dark = g('Last film, how dark'); if (at('fire') > 0.5) { s.shot = 1; return wait('Stand clear.'); } if (good >= want) return put(e, 'door', 0, 'Enough views. Open the lead door.') ?? OUT;
    s.secs ??= 11; if (s.shot) { s.shot = 0; if (dark < 2.1) s.secs = at('secs') * 1.18; else if (dark > 3.4) s.secs = at('secs') * 0.88; }
    return put(e, 'kv', 120, 'Voltage to 120 kV.', 2) ?? put(e, 'secs', s.secs, `Exposure to ${s.secs.toFixed(0)} seconds.`, 0.4) ?? put(e, 'angle', good * 26, `Turn the part to ${n0(good * 26)}°.`, 2) ?? put(e, 'door', 1, 'Shut the lead door.') ?? { id: 'fire', to: 1, near: 0.5, say: `Fire. View ${good + 1} of ${want}.` };
  },
  plater: (e) => {
    const { g, p, s } = e, a = p('density'), h = g('Hours with current'), left = p('hours') - h; if (h && left < 3) return put(e, 'amps', 0, 'Thick enough. Current off.', 0.4) ?? OUT;
    if (g('pH') > 4.15) s.acid = 1; if (g('pH') < 3.9) s.acid = 0;
    return put(e, 'heat', 120, 'Warm the bath to 120 °F.', 3) ?? put(e, 'stir', 0.7, 'Start the stirrer.', 0.15) ?? put(e, 'filter', 1, 'Start the filter.') ?? (!h && g('Bath') < 112 ? wait('Wait for the bath to warm.') : null) ?? put(e, 'amps', a, `Current to ${a}.`, 0.6) ?? (s.acid ? hold(e, 'acid', 0.5, 'The pH is over 4.1. Add a little acid.', 0.2) : wait('Leave the current on, and keep an eye on the pH.'));
  },
  winder: (e) => {
    const { r, g, at, p, s } = e, n = g('Layers'), pull = p('tension'), brake = pull / (0.8 + 0.035 * n), turning = g('Pull on the thread') > 0, lay = g('Lay'); if (n >= p('layers') - 0.2) return put(e, 'spin', 0, 'A whole number of layers. Stop the spindle.', OFF) ?? (r.stuck() ? wait('Let it run down.') : OUT);
    if (!turning) return put(e, 'blade', 0.47, 'Set the resin blade to 0.47.', 0.05) ?? put(e, 'brake', brake, `Set the brake to ${brake.toFixed(1)}.`, 0.2) ?? put(e, 'ride', 1, 'Set the carriage to 1.', 0.03) ?? put(e, 'spin', 0.5, 'Ease the spindle up to half.', 0.06) ?? wait('Here it goes.'); s.since ??= r.time; if (Math.abs(lay) > 4) s.lay = 1; if (Math.abs(lay) < 1.5) s.lay = 0;
    return (s.lay ? put(e, 'ride', at('ride') / (1 + lay / 100), lay > 0 ? 'There are gaps. Slow the carriage until Lay is zero.' : 'It is piling up. Speed the carriage up until Lay is zero.', 0.012) : null) ?? (Math.abs(g('Pull on the thread') - pull) > 0.35 ? put(e, 'brake', brake, 'The spool is emptying. Ease the brake.', 0.1) : null) ?? (r.time - s.since > 4 ? put(e, 'spin', 0.8, 'All good. Bring the spindle up to 80 percent.', 0.08) : null) ?? wait('Let it wind.');
  },
  eroder: (e) => {
    const { g, at, s } = e; if (g('Holes through') >= 37) return put(e, 'feed', 0, 'All 37. Pull the rod back.', OFF) ?? OUT; if (g('Rod left') < 21) s.swap = 1; if (g('Rod left') > 50) s.swap = 0;
    if (s.swap) return put(e, 'feed', 0, 'The rod is short. Stop the feed.', OFF) ?? (at('feed') === 0 ? { id: 'rod', to: 1, near: 0.5, say: 'Fit a new rod.' } : { id: 'feed', to: 0, near: 0, say: 'Feed right off.' }); return put(e, 'flush', 0.8, 'Oil flush on.', 0.15) ?? put(e, 'amps', 5, 'Current to 5 amps.', 0.3) ?? put(e, 'feed', 0.33, 'Feed, about a third.', 0.05) ?? wait('Let it burn. It moves from hole to hole by itself.');
  },
  sniffer: (e) => {
    const { r, g, at, p, s } = e; if (!s.known) { if (g('Background') > 1.6) return put(e, 'pump', 1, 'Start the vacuum pump.') ?? wait('Wait until the background is under 2.'); if (g('Leak needle') > 22.5) s.known = 1; else return put(e, 'known', 1, 'Open the known leak, to see that the detector works.') ?? wait('Watch for the needle to jump.'); }
    if (s.back) return put(e, 'press', 0, 'All gone over. Let the helium out.', OFF) ?? (r.stuck() ? wait('Wait for the pressure to go.') : OUT); const c = put(e, 'known', 0, 'It jumped, so it works. Shut the known leak.') ?? put(e, 'press', 1, `Helium in, up to ${p('psi')} psi.`, 0.01) ?? (g('Helium') < p('psi') * 0.97 ? wait('Wait for full pressure.') : null); if (c) return c;
    s.to ??= 100; if (Math.abs(at('wand') - s.to) < 0.5) { if (g('Joints gone over') < 96) s.to = 100 - s.to; else if (g('At pressure') < p('min')) return wait(`Hold it at pressure for ${p('min')} minutes.`); else { s.back = 1; return wait('Every joint is covered.'); } } return put(e, 'wand', s.to, g('Leak needle') > 12 ? 'There! It jumps here. Remember this spot, and go on slowly.' : 'Walk the wand to the other end. Take ten seconds over it.', 0.3, true);
  },
  saw: (e) => {
    const { r, g } = e, v = bladeFor(r.plan.metal), k = Math.min(1, g('Cut through') / 100); if (k >= 1) return put(e, 'feed', 0, 'Through. Feed off.', OFF) ?? put(e, 'speed', 0, 'Stop the blade.', 1) ?? (g('Blade') > 5 ? wait('Let the blade run down.') : OUT);
    const wide = 2 * Math.sqrt(Math.max(0.02, k * (1 - k))), push = 0.45 * (0.45 + 0.55 * wide); return put(e, 'speed', v, `Blade to ${v}. That is the speed for this metal.`, 3) ?? put(e, 'wet', 1, 'Coolant on.') ?? (g('Blade') < v - 4 ? wait('Wait for the blade.') : null) ?? put(e, 'feed', push, k < 0.02 ? `Feed gently, about ${n0(push * 100)} percent.` : k < 0.5 ? 'The bar gets wider here. Ease on a little more.' : 'The bar gets narrower. Ease off a little.', 0.05) ?? wait('Let it cut. Keep the chip near 0.05 mm.');
  },
  jet: (e) => {
    const { g, at } = e, gap = g('Nozzle to plate'); if (g('Along the cut') >= 100) return put(e, 'go', 0, 'All the way round. Stop.', OFF) ?? put(e, 'grit', 0, 'Garnet off.') ?? put(e, 'pump', 0, 'Pump down.', 40) ?? (g('Pump') > 95 ? wait('Wait for the pressure to go.') : OUT);
    return put(e, 'pump', 4000, 'Pump up to 4,000 bar.', 90) ?? (Math.abs(gap - 3) > 0.55 ? put(e, 'high', at('high') + 3 - gap, at('go') > 0.01 ? 'The plate is not flat. Bring the nozzle back to 3 mm.' : 'Bring the nozzle to 3 mm off the plate.', 0.2) : null) ?? (g('Pump') < 3700 ? wait('Wait for the pressure.') : null) ?? put(e, 'grit', 1, 'Garnet on.') ?? (at('go') < 0.01 && g('Depth of cut') < 100 ? wait('Let it pierce right through.') : null) ?? put(e, 'go', 0.27, 'Now move, about 27 percent.', 0.03) ?? wait('Let it cut. Watch the gap.');
  },
  brake: (e) => {
    const { r, g, at, p, s } = e, t = p('thick') || 3, want = p('angle') || 90, nose = p('nose') || Math.max(4, Math.round(t * 3.4)), ram = r.at('ram'); s.to ??= want * 0.8; const deep = 10 + 5 * t * Math.tan((s.to * Math.PI) / 360);
    if (!s.up) { const c = put(e, 'nose', nose, `Pick the ${nose} mm nose.`, 0.3) ?? put(e, 'across', 1, 'Turn the sheet so it bends across the grain.') ?? put(e, 'ram', deep, `Push the ram down to ${deep.toFixed(1)} mm.`, 0.04) ?? (ram < deep - 0.08 ? wait('Let the ram get there.') : null); if (c) return c; s.up = 1; }
    if (ram > 9) return put(e, 'ram', 6, 'Now lift it right off, and read the angle.', 2.5) ?? wait('Let it come up.'); const got = g('Angle, ram up'); if (got > want - 0.7) return OUT; s.to += want - 0.2 - got; s.up = 0; void at; return wait(`It sprang back to ${got.toFixed(1)}°. Go again, a little deeper.`);
  },
  bender: (e) => {
    const { r, g, at, p, s } = e, want = p('angle') || 90; s.to ??= want + 1.8; if (s.off) { const c = put(e, 'arm', 0, 'Stop the arm.', OFF) ?? put(e, 'boost', 0, 'Boost off.', OFF) ?? put(e, 'clamp', 0, 'Let go of the clamp, and read the angle.'); if (c) return c; s.t ??= r.time; if (r.time - s.t < 0.3) return wait('Read it.'); const got = g('Tube, clamp off'); if (got > want - 1.1) return put(e, 'core', 0, 'That is the angle. Mandrel out.') ?? OUT; s.to += want - 0.1 - got; s.off = 0; delete s.t; }
    if (g('Arm') > s.to - 1.3) { s.off = 1; return put(e, 'arm', 0, 'Stop the arm.', OFF) ?? wait('Good.'); }
    return put(e, 'oil', 1, 'Oil on.') ?? put(e, 'core', 1, 'Run the mandrel in.') ?? put(e, 'clamp', 1, 'Clamp the tube.') ?? put(e, 'boost', 0.25, 'Boost to 25 percent. It has to match the arm.', 0.03) ?? put(e, 'arm', 0.25, 'Now swing the arm, also 25 percent.', 0.03) ?? wait(`Let it come round to about ${n0(s.to)}°.`);
  },
  spinner: (e) => {
    const { r, g, at, s } = e, f = g('Metal'), laid = g('Laid on the form'), wave = g('Rim wave'); if (laid >= 99) return put(e, 'torch', 0, 'It is down. Torch off.', OFF) ?? put(e, 'push', 0, 'Take the push off.', OFF) ?? (f > 195 ? wait('Keep it turning while it cools below 200 °F.') : null) ?? put(e, 'spin', 0, 'Stop the spindle.', 0.01) ?? (r.stuck() ? wait('Let it stop.') : OUT);
    if (f > 625) s.warm = 1; const c = put(e, 'spin', 0.8, 'Spin it up to 80 percent.', 0.08) ?? (r.at('spin') < 0.6 ? wait('Wait for the spindle.') : null) ?? (s.warm ? put(e, 'torch', 0.56, 'Warm enough. Torch back to 56 percent, to hold it there.', 0.04) : put(e, 'torch', 1, 'Torch full on.', 0.1) ?? wait('Wait until the metal is over 620 °F.')); if (c) return c;
    if (wave > 0.9 && !s.iron) { s.iron = 1; s.to = at('out') - 5; } if (wave < 0.15) s.iron = 0; if (s.iron) { const i = put(e, 'push', 0.3, 'The rim is waving. Ease the push to 30 percent.', 0.05); if (i) return i; if (at('out') <= s.to + 0.4) s.to = at('out') - 5; return put(e, 'out', s.to, 'Walk the roller back, to iron it out.', 0.3, true) ?? wait('Better.'); }
    return put(e, 'push', 0.6, 'Roller push to 60 percent.', 0.035) ?? put(e, 'out', Math.min(100, laid + 3), 'Walk the roller out slowly, just ahead of the metal.', laid > 96 ? 0.01 : 1.2, true) ?? wait('Let the metal catch up.');
  },
  puller: (e) => {
    const { r, g, at } = e; if (r.stuck() === 'The pieces are still in the grips.') return put(e, 'pull', 0, 'It broke. Pull off.', OFF) ?? put(e, 'grip', 0, 'Open the grips.'); if (!r.stuck()) return OUT;
    if (!g('Yield')) return put(e, 'grip', 1, 'Close the grips on the sample.') ?? put(e, 'clip', 1, 'Clip the strain gauge on.') ?? put(e, 'pull', 0.19, 'Pull slowly, about 19 percent.', 0.025) ?? wait('Watch the line. It is straight, and then it bends.'); void at; return put(e, 'clip', 0, 'It has yielded. Take the clip off, or the break will wreck it.') ?? put(e, 'pull', 1, 'Now pull it apart.', 0.15) ?? wait('Watch the waist.');
  },
  flow: (e) => {
    const { r, g, at, p, s } = e, want = p('drop') || 8, back = r.plan.back === undefined ? 10 : Math.max(10, p('back') / 14.5), off = want - g('Drop'); if (g('Clock') > 20.4) return put(e, 'catch', 0, 'Long enough. Turn it away.') ?? OUT; if (at('catch') > 0.5) return wait('Catch it for 20 seconds. Touch nothing.');
    return (s.set ? null : put(e, 'pump', back + want, `Pump to ${(back + want).toFixed(0)} bar.`, 0.5) ?? put(e, 'back', back, `Back pressure to ${back.toFixed(0)} bar.`, 0.3)) ?? (g('Air in the line') > 0 ? put(e, 'bleed', 1, 'Open the bleed, to let the air out.') ?? wait('Wait until there is no air left.') : put(e, 'bleed', 0, 'No air left. Shut the bleed.')) ?? ((): null => { s.set = 1; return null; })() ?? (Math.abs(at('back') - (s.was ?? -1)) > 1e-6 ? ((s.was = at('back')), (s.t = r.time), wait('Let the needles settle.')) : r.time - s.t < 2.2 ? wait('Let the needles settle.') : null) ?? (Math.abs(off) > 0.2 ? { id: 'back', to: at('back') - off, near: 0.08, say: `Turn this until Drop reads ${want}.` } : { id: 'catch', to: 1, near: 0.5, say: 'Turn the flow into the weighing tank.' });
  },
  scanner: (e) => {
    const { r, g, at, s } = e, q = r as Scanner, echo = g('Early echo'), x = g('Across'), y = g('Down'), ready = put(e, 'wet', 1, 'Water on.'); if (ready) return ready;
    if (at('block') > 0.5) return Math.abs(echo - 80) > 4 ? { id: 'gain', to: at('gain') + (echo > 2 && echo < 108 ? 20 * Math.log10(80 / echo) : echo >= 108 ? -4 : 6), near: 0.25, say: 'On the test block, turn the gain until Early echo reads 80.' } : put(e, 'block', 0, 'Set. Take the probe off the block.');
    s.row ??= 4; let end = false; if (x !== s.px) { const dir = x > (s.px ?? 0) ? 1 : -1; end = s.dir !== undefined && dir !== s.dir; s.dir = dir; s.px = x; } const known = q.marked.some(([a, b]) => Math.abs(a - x) < 9 && Math.abs(b - y) < 9); if (s.done) return put(e, 'sweep', 0, 'The whole plate is done. Stop.', OFF) ?? OUT;
    // Something came back early. Slow down on the way back over it, and mark it where it is loudest.
    s.t0 ??= r.time; if (echo > 22 && !known && !s.find && r.time > s.t0 + 0.7) { s.find = 1; s.best = 0; s.fx = x; s.ends = 0; } if (s.find && end && ++s.ends > 4) s.find = 0; if (s.find) { if (known) s.find = 0; else { if (at('mark') > 0.5) return wait('Marked.'); const away = (x - s.fx) * s.dir > 0, near = (away ? (s.dir > 0 ? 200 - x - s.fx : x + s.fx) : Math.abs(x - s.fx)) < 30; if (echo > s.best) { s.best = echo; } if (echo > 18 && at('sweep') < 0.1 && echo >= Math.max(22, s.best * 0.8)) return { id: 'mark', to: 1, near: 0.4, say: 'Loud here. Mark it.' }; return near ? put(e, 'sweep', 0.06, 'Something is in there. Slow right down over it.', 0.025) ?? wait('Slowly. Mark it where the echo is loudest.') : put(e, 'sweep', 0.4, 'Go on to the end, and come back over it.', 0.06) ?? wait('It will come round again.'); } }
    if (end && y >= Math.min(100, s.row) - 0.6) { s.row += 6; if (s.row > 105) { s.done = 1; return wait('That was the last row.'); } }
    return put(e, 'row', s.row, `Step down to ${n0(Math.min(100, s.row))}.`, 0.5) ?? put(e, 'sweep', 0.44, 'Sweep, about 44 percent.', 0.04) ?? wait('Watch for an early echo.');
  },
  pocket: (e) => {
    const { r, g, at, p } = e, want = p('deep'), flat = g('Floor at that depth') > 98; if (g('Pocket depth') > want - 0.06 && flat) return put(e, 'feed', 0, 'Down to depth, and flat. Feed off.', OFF) ?? put(e, 'rpm', 0, 'Stop the spindle.', 30) ?? (g('Spindle') > 50 ? wait('Let it stop.') : null) ?? put(e, 'door', 0, 'Open the door.') ?? OUT;
    const first = put(e, 'door', 1, 'Shut the door.') ?? put(e, 'wet', 1, 'Coolant on.') ?? put(e, 'rpm', 9000, 'Spindle to 9,000 rpm.', 300) ?? (g('Spindle') < 8500 ? wait('Wait for the spindle.') : null); if (first) return first; const now = g('Pocket depth'); e.s.to ??= 3; if (flat && now > e.s.to - 0.1) e.s.to = Math.min(want, e.s.to + 3); return put(e, 'deep', e.s.to, `Wind the tool down to ${e.s.to.toFixed(0)} mm.`, 0.03) ?? (void at, put(e, 'feed', 0.62, 'Feed, about 62 percent.', 0.05)) ?? wait('Let it clear the whole floor.');
  },
  tapper: (e) => {
    const { r, g, at, s } = e, tip = g('Tip, below the face'), tap = g('Drilled') >= 4, chips = g('Chips in the hole'); if (g('Threaded') >= 4) return tip > -8 ? wait('Let go, and it comes up.') : put(e, 'rpm', 0, 'All threaded. Stop the spindle.', 5) ?? (r.stuck() ? wait('Let it stop.') : OUT);
    if (tap && at('tap') < 0.5) return tip > -8 ? wait('Let go, and it comes up.') : put(e, 'tap', 1, 'Four holes. Put the tap in.'); const c = put(e, 'wet', 1, 'Coolant on.') ?? put(e, 'rpm', tap ? 240 : 1400, tap ? 'Slow down to 240 rpm for the tap.' : 'Spindle to 1,400 rpm.', tap ? 5 : 60) ?? (Math.abs(r.at('rpm') - (tap ? 240 : 1400)) > (tap ? 8 : 90) ? wait('Wait for the spindle.') : null); if (c) return c;
    if (tip >= (tap ? 17.99 : 21.99) || chips > 42) s.up = 1; if (s.up) { if (chips <= 0 && (tip <= -8 || (!tap && tip < 0))) s.up = 0; else return wait(tip >= (tap ? 17.9 : 21.9) ? 'Through. Let go.' : 'Chips. Let go and let it clear.'); } return tap ? hold(e, 'down', 0.5, 'Down at exactly 50 percent. Hold the match at 100.', 0.03) : hold(e, 'down', 0.5, 'Push the quill down, about halfway.', 0.1);
  },
  bridge: (e) => {
    const { r, g, p, s } = e, want = p('tall'), q = r as Bridge; s.to ??= Math.max(want, 42.4); if (s.off) return put(e, 'feed', 0, 'Flat, and on size. Feed off.', OFF) ?? put(e, 'rpm', 0, 'Stop the spindle.', 10) ?? (r.at('rpm') > 20 ? wait('Let it stop.') : null) ?? put(e, 'clamp', 0, 'Let go of the clamps.', 0.02) ?? OUT;
    const last = s.to <= want + 0.001, L = q.lanes.long, c = put(e, 'clamp', 0.4, 'Clamp it, about 40 percent.', 0.07) ?? put(e, 'rpm', 1200, 'Spindle to 1,200 rpm.', 50) ?? (r.at('rpm') < 1100 ? wait('Wait for the spindle.') : null); if (c) return c;
    // It steps down with the feed stopped, at an end of the path, so that every pass goes over the whole plate.
    if (s.stop) { const d = put(e, 'feed', 0, 'It has been right over. Stop the feed.', OFF); if (d) return d; s.stop = 0; delete s.end; if (last) s.off = 1; else s.to = Math.max(want, s.to - 0.5); return wait(last ? 'That was the last pass.' : 'Now the next pass.'); }
    const d = put(e, 'down', 45 - s.to, `Wind the cutter down, to ${s.to.toFixed(1)} mm over the table.`, 0.03) ?? put(e, 'feed', last ? 0.4 : 0.58, last ? 'The last pass. Feed at 40 percent.' : 'Feed, about 58 percent.', 0.03); s.end ??= Math.ceil((q.gone + L - 100) / L) * L; if (d) return d; void g;
    if (q.gone > s.end - 100) s.stop = 1; return wait(last ? 'Let it go over the whole plate once more.' : 'Let it go over the whole plate.');
  },
  gauger: (e) => {
    const { g, s } = e, q = e.r as Gauger, [x, y] = q.at_; if (!q.ready) return put(e, 'ball', 1, 'Set the probe on the check ball.') ?? wait('Wait for the lamp on the probe.'); const c = put(e, 'ball', 0, 'It knows its size now. Off the ball.'); if (c) return c; if (g('Touches') > (s.n ?? 0)) { s.n = g('Touches'); s.until = e.r.time + 0.6; }
    if (e.r.time < (s.until ?? 0)) return wait('Touched. Let go.'); if (s.n >= 5) { const bad = Math.abs(g('Bore') - 100) > 0.05; return put(e, 'tag', bad ? 1 : 0, bad ? `It measures ${g('Bore').toFixed(3)}. The limit is 100, give or take 0.05. Hang the reject tag on it.` : `It measures ${g('Bore').toFixed(3)}, inside the limit. No tag.`) ?? OUT; }
    const pace = (d: number) => (d > 10 ? 0.62 : 0.33), gently = (d: number) => (d > 10 ? '' : ' Gently now, under 4 mm a second.'), drive = (id: string, way: number, left: number, say: string) => hold(e, id, way * pace(left), say + gently(left), 0.02);
    if (!s.n) return drive('y', 1, 48 + y, 'Drive to the far wall.'); if (s.n === 1) return drive('y', -1, 48 - y, 'Now the near wall.');
    if (s.n === 2) { if (Math.abs(y) < 9) s.mid = 1; return s.mid ? drive('x', 1, 48 - x, 'Now the right wall.') : hold(e, 'y', y > 0 ? 0.6 : -0.6, 'Back to the middle first.', 0.1); } if (s.n === 3) return drive('x', -1, 48 + x, 'Now the left wall.'); return drive('y', 1, 0, 'One more. From here, to the far wall.');
  },
};

/** One of these goes with one piece on one machine. */
export class Coach {
  private readonly s: Memory = {}; private last: Cue | null = null;
  constructor(readonly kind: RigKind, readonly rig: Rig) {}
  /** What to do now. `at` is where the hands have put things, when the machine is slower than they are. */
  cue(at: (id: string) => number = (id) => this.rig.at(id)): Cue | null {
    const { rig, s } = this; if (rig.wreck) return null; const list = rig.gauges();
    const c = COACH[this.kind]({ r: rig, at, s, g: (label) => { const q = list.find((x) => x.label === label); if (!q) throw new Error(`${this.kind} has no gauge ${label}`); return q.value; }, p: (k) => Number(rig.plan[k] ?? 0) });
    return (this.last = c?.id === 'done' && rig.stuck() ? { id: null, say: String(rig.stuck()) } : c);
  }
  get now(): Cue | null { return this.last; }
}
