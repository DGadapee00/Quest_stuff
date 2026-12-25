import type { ProgramState } from '../program';
import type { PartId } from '../catalog';
import { ENGINE, NOZZLES, whole, work, type Paper } from '../shop/engine-math';
import { FUEL, RPM } from '../shop/pump';

/** What this set of hardware really does. The stand measures it, with noise and zero shifts on top. */
export const AIR = 101325, G0 = 9.80665, LOX = ENGINE.rhoLox, CH4 = FUEL, THROAT = 52, EXIT = NOZZLES.short.exit;
const BOOK: Paper = { pc: 65, mr: 3.4, film: 2, drop: 15, count: 100, width: 0.7, depth: 3, wall: 0.7, cavity: 39 };
/** `flow`, `lox` and `fuel` are what the pumps move: the chamber's share and the turbine's. `gas` is K, `gen` is kg/s. */
export interface Truth { pc: number; vac: number; sea: number; flow: number; lox: number; fuel: number; gen: number; push: number; mr: number; oxRise: number; fuelRise: number; oxPart: number; fuelPart: number; power: number; wall: number; gas: number }
export function truth(s: ProgramState | null): Truth {
  const carry = s?.parts.design.carry, p = carry && 'pc' in carry ? carry as unknown as Paper : BOOK, m = (id: PartId, k: string, usual: number) => s?.parts[id].measured[k] ?? usual;
  const oxPart = m('pump', 'ox', 100) / 100, fuelPart = m('pump', 'fuel', 100) / 100, weak = Math.min(1, oxPart, fuelPart), mr = m('s2Engine', 'mix', p.mr), r = work({ ...p, pc: p.pc * Math.min(1.03, weak), mr }), e = whole(r, 'short'), lox = (e.flow * mr) / (1 + mr), fuel = e.flow - lox;
  const oxRise = p.pc * (1 + p.drop / 100) + 6, fuelRise = oxRise + r.jacketDrop, power = ((lox / LOX) * oxRise * oxPart * 1e5) / 0.6 + ((fuel / CH4) * fuelRise * fuelPart * 1e5) / 0.55;
  return { pc: p.pc * Math.min(1.03, weak), vac: e.thrust, sea: e.thrust - (AIR * area(EXIT)) / 1000, flow: e.flow, lox, fuel, gen: e.gas, push: e.push, mr, oxRise, fuelRise, oxPart, fuelPart, power: power / 1000, wall: m('s1Tank', 'wall', 2), gas: m('gasgen', 'temp', 1000) };
}
export const area = (d: number): number => (Math.PI * d * d) / 4;
export const RATED = RPM;
