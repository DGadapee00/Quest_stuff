/** What the rocket is made of. Everything about a part that is data, not behavior, lives here. */

export type Department = 'structures' | 'engines' | 'avionics';
export type PartId =
  | 's1Tank' | 's1Engines' | 's2Tank' | 'loxFlange' | 's2Engine'
  | 'downcomer' | 'design' | 'injector' | 'chamber'
  | 'interstage' | 'computer' | 'payload' | 'fairing';

/** A measured size. With `tol` it is nominal ± tol. With `max` it only has an upper limit. */
export interface Feature { id: string; label: string; unit: string; nominal: number; tol?: number; max?: number; digits: number }

export interface PartSpec {
  id: PartId; name: string; department: Department;
  /** Real shop hours. The game compresses them (see SECONDS_PER_HOUR). */
  hours: number;
  /** Where it sits along the rocket, in meters from the engine end, and how long it is. */
  at: number; length: number;
  needs: PartId[]; features: Feature[]; byHand?: boolean;
  /** Goes into an engine, not straight onto the rocket. */
  sub?: boolean;
}

export const ROCKET = { length: 18, diameter: 1.2 };
export const SECONDS_PER_HOUR = 0.5;

const tol = (id: string, label: string, unit: string, nominal: number, t: number, digits: number): Feature => ({ id, label, unit, nominal, tol: t, digits });
const max = (id: string, label: string, unit: string, limit: number, digits: number): Feature => ({ id, label, unit, nominal: 0, max: limit, digits });

export const JOINTS = 8;

export const PARTS: PartSpec[] = [
  { id: 's1Tank', name: 'Stage 1 tanks', department: 'structures', hours: 60, at: 1, length: 10, needs: [],
    features: [tol('wall', 'Wall thickness', 'mm', 2, 0.1, 2), max('flaw', 'Worst weld flaw', 'mm', 0.64, 2)] },
  { id: 'downcomer', name: 'Oxygen downcomer', department: 'structures', hours: 60, at: 1, length: 4.5, needs: ['s1Tank'], byHand: true,
    features: [tol('bore', 'Bore', 'in', 4.5, 0.01, 3)] },
  { id: 'design', name: 'Engine design', department: 'engines', hours: 40, at: 0, length: 0.3, needs: [], byHand: true, sub: true,
    features: [tol('thrust', 'Thrust in vacuum', 'kN', 26, 0.5, 1), tol('isp', 'Specific impulse', 's', 343, 3, 1), max('wall', 'Hottest wall', 'K', 800, 0), max('jacket', 'Cooling jacket drop', 'bar', 35, 1)] },
  { id: 'injector', name: 'Injector', department: 'engines', hours: 60, at: 0, length: 0.3, needs: [], byHand: true, sub: true,
    features: [tol('drop', 'Pressure drop', '% of design', 100, 5, 0), max('off', 'Worst post off center', 'in', 0.002, 4)] },
  { id: 'chamber', name: 'Combustion chamber', department: 'engines', hours: 80, at: 0, length: 0.4, needs: [], byHand: true, sub: true,
    features: [tol('throat', 'Throat diameter', 'mm', 52, 0.1, 2), max('floor', 'Wall thickness error', 'mm', 0.05, 2)] },
  { id: 's1Engines', name: 'Stage 1 engines (9)', department: 'engines', hours: 80, at: 0, length: 1, needs: ['downcomer'],
    features: [tol('throat', 'Throat diameter', 'mm', 52, 0.1, 2), tol('mix', 'Oxygen to fuel ratio', '', 3.4, 0.1, 2)] },
  { id: 's2Tank', name: 'Stage 2 tanks', department: 'structures', hours: 40, at: 13, length: 2.6, needs: [],
    features: [tol('wall', 'Wall thickness', 'mm', 1.5, 0.08, 2), max('flaw', 'Worst weld flaw', 'mm', 0.64, 2)] },
  { id: 'loxFlange', name: 'Oxygen line flange', department: 'structures', hours: 16, at: 12.9, length: 0.0254, needs: ['s2Tank'], byHand: true,
    // The same part as Flux's site/rocket flange, so its numbers can be checked there.
    features: [tol('od', 'Outside diameter', 'in', 4, 0.01, 3), tol('hub', 'Hub diameter', 'in', 1.75, 0.005, 3), tol('thickness', 'Thickness', 'in', 0.5, 0.01, 3), tol('groove', 'Seal groove depth', 'in', 0.1, 0.003, 3), max('finish', 'Surface finish', 'µin', 63, 0)] },
  { id: 's2Engine', name: 'Stage 2 engine', department: 'engines', hours: 50, at: 11.5, length: 1.4, needs: ['loxFlange'], byHand: true,
    features: [tol('throat', 'Throat diameter', 'mm', 52, 0.1, 2), tol('mix', 'Oxygen to fuel ratio', '', 3.4, 0.1, 2)] },
  { id: 'interstage', name: 'Interstage', department: 'structures', hours: 24, at: 11, length: 2, needs: ['s1Tank', 's2Engine'],
    features: [max('holes', 'Bolt hole position error', 'mm', 0.36, 2)] },
  { id: 'computer', name: 'Flight computer', department: 'avionics', hours: 12, at: 15.62, length: 0.12, needs: ['s2Tank'], byHand: true,
    features: [tol('joints', 'Good solder joints', `of ${JOINTS}`, JOINTS, 0, 0)] },
  { id: 'payload', name: 'Satellite', department: 'avionics', hours: 40, at: 15.8, length: 0.9, needs: ['computer'],
    features: [tol('mass', 'Mass', 'kg', 150, 3, 1)] },
  { id: 'fairing', name: 'Nose fairing', department: 'structures', hours: 24, at: 15.6, length: 2.4, needs: ['payload'],
    features: [max('gap', 'Seam gap', 'mm', 0.5, 2)] },
];

export const part = (id: PartId): PartSpec => PARTS.find((p) => p.id === id)!;

/** How much of the allowance is used up. Above 1 is out of tolerance. */
export function used(f: Feature, value: number): number {
  if (f.max !== undefined) return value / f.max;
  const off = Math.abs(value - f.nominal);
  return f.tol ? off / f.tol : off < 1e-9 ? 0 : 1 + off;
}
export const inTolerance = (f: Feature, value: number): boolean => used(f, value) <= 1 + 1e-9;
export const limits = (f: Feature): string => f.max !== undefined ? `max ${f.max.toFixed(f.digits)}` : f.tol ? `${f.nominal.toFixed(f.digits)} ±${f.tol.toFixed(f.digits)}` : f.nominal.toFixed(f.digits);
