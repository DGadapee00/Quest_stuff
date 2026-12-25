import { PARK, circular, MU_M, RM, raise, reach, rocketDv, coast, depart, type Trip } from './path';

/**
 * What customers want carried, and the plan to do it. Lander masses marked "published" come from the makers or press
 * kits. Everything else is our own estimate.
 */
export interface Site { id: string; name: string; lat: number; /** Can it launch north or south over empty sea? */ polar: boolean }
export const SITES: Site[] = [
  { id: 'cape', name: 'Cape Canaveral, 28.5° north', lat: 28.5, polar: false }, { id: 'kourou', name: 'Kourou, 5.2° north', lat: 5.2, polar: true },
  { id: 'vandenberg', name: 'Vandenberg, 34.7° north', lat: 34.7, polar: true }, { id: 'kodiak', name: 'Kodiak, 57.4° north', lat: 57.4, polar: true },
];
export type Kind = 'low' | 'polar' | 'geo' | 'orbiter' | 'lander';
export interface Mission {
  id: string; name: string; customer: string; kind: Kind; like: string;
  /** Launch mass, kg, with its own propellant. */ mass: number; /** Dry, with cargo, kg. */ dry: number; isp: number; /** Newtons. */ thrust: number;
  /** Wanted height, m. */ height: number; /** Paid up front, and on success, $k. */ advance: number; pay: number; wants: string[]; site?: string;
}
export const MISSIONS: Mission[] = [
  { id: 'watcher', name: 'Earth watcher', customer: 'A mapping start-up', kind: 'low', like: 'The satellite the rocket was drawn for', mass: 150, dry: 150, isp: 0, thrust: 0, height: PARK, advance: 0, pay: 22000, wants: ['150 kg to 300 km', 'Any launch site'] },
  { id: 'mapper', name: 'Crop and ice mapper', customer: 'A farm insurer', kind: 'polar', like: 'Small sun-synchronous imaging satellites', mass: 480, dry: 480, isp: 0, thrust: 0, height: 550e3, advance: 4000, pay: 26000, wants: ['480 kg to 550 km, round within 15 km', 'Over the poles, so it sees every field at the same time of day', 'The launch must not fly over people'] },
  { id: 'relay', name: 'Relay satellite', customer: 'A phone company', kind: 'geo', like: 'A mid-size geostationary satellite', mass: 2000, dry: 2000, isp: 0, thrust: 0, height: 35786e3, advance: 60000, pay: 40000, wants: ['2000 kg to 35,786 km, within 150 km', 'Over the equator, so it hangs still in the sky', 'You do both burns'] },
  { id: 'prospector', name: 'Ice prospector', customer: 'A university', kind: 'orbiter', like: 'Small lunar orbiters such as Danuri', mass: 680, dry: 480, isp: 310, thrust: 440, height: 100e3, advance: 15000, pay: 38000, wants: ['680 kg into orbit round the Moon', 'Low point between 60 and 160 km', 'It has 200 kg of its own propellant to stop with'] },
  { id: 'peregrine', name: 'Peregrine-class lander', customer: 'Small parcels to the Moon', kind: 'lander', like: 'Astrobotic Peregrine. 1283 kg at launch, published', mass: 1283, dry: 480, isp: 320, thrust: 3300, height: 100e3, advance: 40000, pay: 62000, site: 'flat', wants: ['1283 kg toward the Moon. 90 kg of it is cargo', 'Land upright on the plain, under 2 m/s', 'Within 500 m of the mark'] },
  { id: 'griffin', name: 'Griffin-class lander', customer: 'A rover team', kind: 'lander', like: 'Astrobotic Griffin. 625 kg of cargo, published. Launch mass is our guess', mass: 6000, dry: 2300, isp: 325, thrust: 17000, height: 100e3, advance: 110500, pay: 75000, site: 'crater', wants: ['6000 kg toward the Moon. 625 kg of it is a rover', 'Land inside a crater, past a 3 km rim', 'The ramps need less than 8° of slope'] },
  { id: 'bluemoon', name: 'Blue Moon-class lander', customer: 'The base camp', kind: 'lander', like: 'Blue Origin Blue Moon Mark 1. 21,350 kg fueled, 3000 kg of cargo, 8 m tall, all published', mass: 21350, dry: 9400, isp: 445, thrust: 44000, height: 100e3, advance: 254500, pay: 90000, site: 'pole', wants: ['21,350 kg toward the Moon. 3000 kg of it is cargo', 'Land on a ridge near the south pole, in long shadows', 'It is 8 m tall. It must not tip'] },
];
export const mission = (id: string): Mission => MISSIONS.find((m) => m.id === id)!;

/** What the player decides about the trip. The lander's own setup is in descent.ts. */
export interface Plan { size: number; site: string; /** Transfer stage propellant, kg. */ fuel: number; /** Burns, m/s. */ dv1: number; dv2: number; /** Degrees the Moon is ahead at departure. */ lead: number; /** Propellant the lander keeps for trims, m/s. */ spare: number }
export const startPlan = (): Plan => ({ size: 1, site: 'cape', fuel: 0, dv1: 0, dv2: 0, lead: 90, spare: 20 });
/** The rocket lifts this much to 300 km at size 1, from the Cape. */
export const LIFT = 285, KICK_ISP = 343;
/** A stage's tanks and engine weigh a tenth of its propellant, plus an adapter for what rides on top. */
export const kickDry = (p: Plan, m: Mission): number => p.fuel > 0 ? 0.1 * p.fuel + 0.03 * m.mass + 15 : 0;
export const stack = (p: Plan, m: Mission): number => m.mass + p.fuel + kickDry(p, m);
export const kickDv = (p: Plan, m: Mission): number => p.fuel > 0 ? rocketDv(KICK_ISP, stack(p, m), stack(p, m) - p.fuel) : 0;
/** Same drawings, bigger rocket. It costs more, but not in proportion. */
export const growth = (size: number): number => size ** 0.55;
/** The ground's own speed toward the east, m/s. A polar launch cannot use it. */
export const spin = (site: Site, polar: boolean): number => polar ? -90 : 465 * Math.cos((site.lat * Math.PI) / 180);
/** What size 1 lifts to 300 km from here, kg. Measured by flying our own rocket. */
export const liftOf = (site: Site, polar: boolean): number => LIFT + (spin(site, polar) - 408) * 0.165;
export const siteOf = (p: Plan): Site => SITES.find((s) => s.id === p.site) ?? SITES[0];
/** Your share of the bill, after the customer's advance, $k. */
export const bill = (p: Plan, m: Mission, value: number): number => value * growth(p.size) + kickDry(p, m) * 1.5 - m.advance;

export interface Verdict { ok: boolean; head: string; why: string }
/** Reasons the range or the arithmetic would say no before the truck leaves. */
export function refusal(p: Plan, m: Mission): string | null {
  const site = siteOf(p);
  if (m.kind === 'polar' && !site.polar) return `From ${site.name.split(',')[0]} that path crosses houses. The range says no.`;
  if (m.kind === 'low' && p.fuel > 0) return 'It is already where it needs to be. That stage has nothing to do.';
  return null;
}
/** The two-burn trips round the Earth. `slip` is how far off the burns are, m/s. */
export function earthTrip(p: Plan, m: Mission, slip = 0): Verdict & { height: number; low: number; tilt: number } {
  const site = siteOf(p), turn = m.kind === 'geo' ? site.lat : 0, has = kickDv(p, m), one = Math.min(p.dv1, has) + (p.dv1 > 0 ? slip : 0), two = Math.max(0, Math.min(p.dv2, has - one)), height = reach(one);
  if (m.kind === 'low') return { ok: true, head: 'Where the customer wanted it', why: '', height: PARK, low: PARK, tilt: site.lat };
  const bad = (head: string, why: string) => ({ ok: false, head, why, height, low: PARK, tilt: turn }), km = (h: number) => `${Math.round(h / 1000).toLocaleString('en-US')} km`, wide = m.kind === 'geo' ? 150e3 : 15e3;
  if (p.dv1 + p.dv2 > has + 1) return bad('The transfer stage ran dry', `The plan asked for ${Math.round(p.dv1 + p.dv2)} m/s. ${Math.round(p.fuel)} kg of propellant gave ${Math.round(has)}`);
  if (Math.abs(height - m.height) > wide) return bad('It is at the wrong height', `The first burn took it to ${km(height)}. The customer wanted ${km(m.height)}`);
  const need = raise(height, turn)[1], off = two - need;
  if (Math.abs(off) > (m.kind === 'geo' ? 12 : 4)) return bad('The orbit is not what they paid for', off < 0 ? `The second burn was ${Math.round(-off)} m/s short. ${turn ? 'It has to go round and level out in the same burn' : 'It keeps falling back to where it started'}` : `The second burn was ${Math.round(off)} m/s too long`);
  return { ok: true, head: `Round at ${km(height)}${turn ? ', over the equator' : ''}`, why: '', height, low: height, tilt: 0 };
}
/** Where the plan goes if everything works. */
export const preview = (p: Plan, m: Mission): Trip => coast(depart(p.lead, Math.min(p.dv1, kickDv(p, m))));
/** Stop at the Moon: from the flyby speed down to a circle, m/s. */
export const capture = (near: number, speed: number): number => speed - circular(MU_M, RM + near);
export const moonward = (m: Mission): boolean => m.kind === 'orbiter' || m.kind === 'lander';
