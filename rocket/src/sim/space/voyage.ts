import { luck } from '../shop/process';
import { startGear, land, type Gear, type Landing } from './descent';
import { capture, earthTrip, kickDv, mission, moonward, type Mission, type Plan, startPlan } from './missions';
import { DAY, coast, depart, rocketDv, trim, G0, type State, type Trip } from './path';

/** A mission the player has signed for. */
export interface Deal { id: string; plan: Plan; gear: Gear }
export const deal = (id: string): Deal => ({ id, plan: startPlan(), gear: startGear() });
/** Sloppy guidance on the rocket leaves the trip off by this much. */
export interface Slip { speed: number; angle: number }
export const slipOf = (drift: number, seed: number): Slip => ({ speed: (luck(seed, 41) - 0.5) * (2 + 40 * drift), angle: (luck(seed, 42) - 0.5) * (0.1 + 3 * drift) });
export const NO_SLIP: Slip = { speed: 0, angle: 0 };

export interface Voyage {
  mission: Mission; trip: Trip | null; events: { t: number; text: string; bad?: boolean }[];
  /** Trouble before the Moon, or the finished job for trips round the Earth. */ over: { ok: boolean; head: string; why: string } | null;
  /** Speed change needed to stop at the Moon, and what the ship has, m/s. */ stop: number; has: number;
  landing: Landing | null; /** Mass when it starts down, kg. */ mass: number;
}
/** When the ship can be nudged. */
export const TRIM_AT = 0.8 * DAY;
export interface Nudge { along: number; left: number }

/** From the parking orbit to the end. Without a seed it is a rehearsal, where nothing breaks that you did not think of. */
export function voyage(d: Deal, slip: Slip = NO_SLIP, nudge: Nudge = { along: 0, left: 0 }, seed?: number): Voyage {
  const roll = (n: number) => seed === undefined ? n === 34 || n === 43 ? 0.99 : 0.5 : luck(seed, n);
  const m = mission(d.id), { plan } = d, events: Voyage['events'] = [], own = m.dry < m.mass ? rocketDv(m.isp, m.mass, m.dry) : 0;
  const out = (o: Partial<Voyage>): Voyage => ({ mission: m, trip: null, events, over: null, stop: 0, has: own, landing: null, mass: m.mass, ...o });
  if (!moonward(m)) { const e = earthTrip(plan, m, slip.speed * 0.4); events.push({ t: 0, text: 'First burn' }, { t: 1, text: e.head, bad: !e.ok }); return out({ over: e }); }
  const dv = Math.min(plan.dv1, kickDv(plan, m)) + (plan.dv1 > 0 ? slip.speed : 0), first = coast(depart(plan.lead + slip.angle, dv), TRIM_AT), points = [...first.points];
  events.push({ t: 0, text: `Burn for the Moon, ${Math.round(dv)} m/s` });
  const lost = (t: number, head: string, why: string, trip: Trip): Voyage => { events.push({ t, text: head, bad: true }); return out({ trip, over: { ok: false, head, why } }); };
  if (first.hit) return lost(first.end.t, 'It fell back to Earth', plan.dv1 > kickDv(plan, m) + 1 ? `The plan asked for ${Math.round(plan.dv1)} m/s and the transfer stage had ${Math.round(kickDv(plan, m))}` : `${Math.round(dv)} m/s is not enough to leave`, first);
  if (m.kind === 'lander' && d.gear.valve.startsWith('One') && roll(43) < 0.7) return lost(first.end.t, 'A tank burst on the way', 'The helium valve never shut again after the ride up. Shaking opened it, and nobody had leak checked it after a shake test', first);
  const mid: State = trim(first.end, nudge.along, nudge.left), used = Math.hypot(nudge.along, nudge.left), trip = coast(mid); trip.points = points.concat(trip.points);
  if (used) events.push({ t: TRIM_AT, text: `Nudged by ${used.toFixed(1)} m/s` });
  const at = trip.end.t;
  if (used > plan.spare + 0.05) return lost(TRIM_AT, 'Not enough set aside to steer', `The nudge took ${used.toFixed(1)} m/s and the plan kept ${plan.spare}`, trip);
  if (trip.hit === 'moon') return lost(at, 'It flew straight into the Moon', `The path passed ${Math.round(-trip.near / 1000)} km under the ground`, trip);
  if (trip.hit === 'earth') return lost(at, 'It fell back to Earth', 'It never got near enough for the Moon to catch it', trip);
  if (trip.missed) return lost(at, 'It missed the Moon', plan.dv1 > kickDv(plan, m) + 1 ? `The plan asked for ${Math.round(plan.dv1)} m/s and the transfer stage had ${Math.round(kickDv(plan, m))}` : 'The Moon was somewhere else when it got there', trip);
  const near = trip.near, stop = capture(near, trip.speed), left = own - used, km = Math.round(near / 1000);
  events.push({ t: at, text: `Closest to the Moon, ${km.toLocaleString('en-US')} km up` });
  if (stop > left) return { ...lost(at, 'It could not stop', `Stopping takes ${Math.round(stop)} m/s from ${km.toLocaleString('en-US')} km. It had ${Math.round(left)}`, trip), stop, has: left };
  if (near < 20e3) return { ...lost(at, 'It clipped a mountain', `${km} km is lower than the ground gets in places`, trip), stop, has: left };
  events.push({ t: at, text: `Stopped into orbit, ${Math.round(stop)} m/s` });
  if (m.kind === 'orbiter') { const ok = near >= 60e3 && near <= 160e3; return out({ trip, stop, has: left, over: { ok, head: ok ? `In orbit round the Moon at ${km} km` : 'The orbit is wrong for the instruments', why: ok ? `${Math.round(left - stop)} m/s to spare` : `${km} km up. The customer wanted 60 to 160` } }); }
  // Down to 15 km on the low side, then the long brake.
  const drop = 22 + Math.max(0, near - 100e3) * 0.00022, mass = m.mass / Math.exp((used + stop + drop) / (m.isp * G0));
  if (mass <= m.dry) return { ...lost(at, 'It had nothing left to land with', `Stopping from ${km.toLocaleString('en-US')} km used ${Math.round(stop)} m/s`, trip), stop, has: left };
  const landing = land(m, d.gear, mass, roll); return out({ trip, stop, has: left, landing, mass, over: { ok: landing.ok, head: landing.head, why: landing.why } });
}
