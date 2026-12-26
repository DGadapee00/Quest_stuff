/**
 * The floor plan. One list drives the walls, the signs, the map, the crew's routes and what a cart can run into.
 * Meters. x runs along the rocket, toward the big door and the pad. z runs across the building.
 * The shell is the size of the Antares integration building at Wallops: 76 by 46 by 18 m. The bays inside are ours,
 * in the order work flows: stores, machining and printing, heat, weld, proof, clean rooms, final integration.
 */
import type { PartId } from './catalog';

export const HALL = { x0: -61, x1: 15, z0: -23, z1: 23, high: 18 };
export type BayId = 'stores' | 'machining' | 'printing' | 'heat' | 'engines' | 'lifts' | 'composites' | 'proof' | 'booth' | 'avionics' | 'design' | 'control' | 'tanks' | 'high';
export interface Bay { id: BayId; name: string; x0: number; x1: number; z0: number; z1: number; /** What stands between it and the aisle. */ wall: 'open' | 'glass' | 'block'; what: string }
const bay = (id: BayId, name: string, x0: number, x1: number, z0: number, z1: number, wall: Bay['wall'], what: string): Bay => ({ id, name, x0, x1, z0, z1, wall, what });
const N = [-23, -11] as const, S = [11, 23] as const;
export const BAYS: Bay[] = [
  bay('stores', 'Receiving and stores', -61, -50, ...N, 'open', 'Plate, bar and forgings come in here with their paperwork.'),
  bay('machining', 'Machine shop', -50, -30, ...N, 'open', 'Saw, lathe, mill, grinder, slot mill and a tester that pulls samples apart. Two cutting centers, the bridge mill and the measuring table stand along the back wall.'),
  bay('printing', '3D printing', -30, -19, ...N, 'glass', 'Laser powder printers and the spark drill, in one sealed room, because metal powder burns.'),
  bay('heat', 'Furnaces and presses', -19, -8, ...N, 'open', 'Vacuum furnace, bearing press and tube bender.'),
  bay('engines', 'Engine clean room', -8, 8, ...N, 'glass', 'Injector, chamber, pump, valve and engine build. Spin pit at the back.'),
  bay('lifts', 'Engine lifts', 8, 15, ...N, 'open', 'Finished engines wait on their stands. The lifts park here.'),
  bay('tanks', 'Tank line', -61, -17, -7.5, 7.5, 'open', 'Water jet, press brake, rolls, dome spinner, stir welder, scanner and nickel bath, in order toward the door.'),
  bay('high', 'Final integration', -12.5, 15, -7.5, 7.5, 'open', 'The rocket goes together here, lying down, then rolls out.'),
  bay('composites', 'Composites', -61, -45, ...S, 'glass', 'Freezer, layup, bottle winder and autoclave.'),
  bay('proof', 'Proof and shake cell', -45, -31, ...S, 'block', 'Thick walls. Pressure tests and the shaker.'),
  bay('booth', 'Foam and paint booth', -31, -20, ...S, 'block', 'Dry, filtered air. Insulation and primer.'),
  bay('avionics', 'Avionics clean room', -20, -5, ...S, 'glass', 'Circuit boards, wiring, batteries and guidance.'),
  bay('design', 'Design office', -5, 4, ...S, 'glass', 'Drawings, the plan of this building, and models.'),
  bay('control', 'Control room', 4, 15, ...S, 'glass', 'The flight room is through here.'),
];
export const bayOf = (id: BayId): Bay => BAYS.find((b) => b.id === id)!;
/** Middle of the two long aisles, and of the one that joins them. */
export const AISLE = { north: -9.25, south: 9.25, cross: -14.75 };
export const DOOR = 4.4; // width of the way in

/** Where every machine and bench stands. The player stands on the +z side and looks toward -z. */
export const SPOTS = {
  // The tank line runs toward the door: plate in, shape, weld, check, clean. One row each side of a clear lane.
  jet: [-57.4, -4.4], spinner: [-43.2, -4.4], stirrer: [-36.8, -4.4], brake: [-57.4, 3.4], roll: [-52.8, 3.4], scanner: [-39.6, 3.4], plater: [-28, 3.4], structures: [-22, 3.4],
  saw: [-47.4, -13.4], puller: [-33, -13.4], pocket: [-47.4, -21], tapper: [-43.9, -21], bridge: [-39, -21], gauger: [-34.2, -21], lathe: [-46, -17], mill: [-42.2, -17], grinder: [-38, -17], slots: [-33.6, -17], eroder: [-27.9, -16.6], printer: [-24.5, -17], furnace: [-16.4, -17.6], press: [-11.2, -17], bender: [-13.6, -13.4],
  sniffer: [-6.6, -16.8], engines: [-3, -16.6], balancer: [0.8, -16.9], pit: [4.4, -17], flow: [-4.8, -13.4],
  winder: [-56.4, 16.4], tow: [-52.9, 16.4], autoclave: [-49.4, 17.6], hydro: [-41, 16.6], xray: [-37.9, 16.6], shaker: [-34.8, 16.6],
  desk: [-0.6, 16.6], booth: [-25.4, 17], crimper: [-17.6, 15.8], bench: [-13.6, 15.8], avionics: [-8.4, 15.8],
} satisfies Record<string, [x: number, z: number]>;
export type Spot = keyof typeof SPOTS;
/** Where the crew's own machines are. */
export const CELLS = { structures: [-50.3, -4.2], engines: [-39, -21.3], avionics: [-10.5, 20.6] } as const;

/** Where a finished part waits for a ride. */
const HOME: Partial<Record<PartId, BayId>> = { s1Tank: 'tanks', s2Tank: 'tanks', interstage: 'tanks', downcomer: 'tanks', fuelLine: 'tanks', loxFlange: 'machining', press: 'composites', fairing: 'composites', s1Engines: 'engines', s2Engine: 'engines', tvc: 'engines', harness: 'avionics', computer: 'avionics', gnc: 'avionics', payload: 'avionics' };
export const homeOf = (id: PartId): BayId => HOME[id] ?? 'engines';
/** Where it has to be set down so the crane can reach it. */
export const DOCK = { x0: -11, x1: 4, z0: 3, z1: 6.6 };

/** The way into a bay from its aisle. */
export function doorOf(b: Bay): { x: number; z: number } { return { x: (b.x0 + b.x1) / 2, z: b.id === 'tanks' || b.id === 'high' ? 0 : b.z0 < 0 ? b.z1 : b.z0 }; }
const sideOf = (z: number) => z < 0 ? AISLE.north : AISLE.south;
/** A walk along the aisles from one place to another, never through a wall. */
export function route(from: [number, number], to: [number, number]): [number, number][] {
  const at = (x: number, z: number) => BAYS.find((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1), a = at(...from), b = at(...to);
  if (a && a === b) return [to];
  const way: [number, number][] = [], out = (p: [number, number], q?: Bay) => q && q.wall !== 'open' ? doorOf(q).x : p[0], za = sideOf(from[1]), zb = sideOf(to[1]);
  if (a) way.push([out(from, a), from[1]], [out(from, a), za]);
  if (za !== zb) way.push([AISLE.cross, za], [AISLE.cross, zb]);
  if (b) way.push([out(to, b), zb], [out(to, b), to[1]]); else way.push([to[0], zb]);
  return [...way, to];
}
export interface Block { x0: number; x1: number; z0: number; z1: number; what: string }
/** Everything solid at bumper height. */
export function blocks(): Block[] {
  const out: Block[] = [{ x0: -10, x1: 10, z0: -1.1, z1: 1.1, what: 'the rocket' }], T = 0.12;
  for (const b of BAYS) {
    const d = doorOf(b).x, z = b.z0 < 0 ? b.z1 : b.z0;
    if (b.wall !== 'open') out.push({ x0: b.x0, x1: d - DOOR / 2, z0: z - T, z1: z + T, what: `the ${b.name.toLowerCase()} wall` }, { x0: d + DOOR / 2, x1: b.x1, z0: z - T, z1: z + T, what: `the ${b.name.toLowerCase()} wall` });
  }
  for (const [name, [x, z]] of Object.entries(SPOTS)) out.push({ x0: x - 0.9, x1: x + 0.9, z0: z - 0.6, z1: z + 0.6, what: name === 'structures' ? 'the workbench' : 'a machine' });
  // Rows of columns stand between the aisles and the middle.
  for (let x = -58; x <= 14; x += 8) for (const z of [-7.75, 7.75]) if (Math.abs(x - AISLE.cross) > 2.6) out.push({ x0: x - 0.22, x1: x + 0.22, z0: z - 0.22, z1: z + 0.22, what: 'a column' });
  out.push({ x0: HALL.x0 - 1, x1: HALL.x0, z0: HALL.z0, z1: HALL.z1, what: 'the wall' }, { x0: HALL.x1, x1: HALL.x1 + 1, z0: HALL.z0, z1: HALL.z1, what: 'the wall' });
  return out;
}
