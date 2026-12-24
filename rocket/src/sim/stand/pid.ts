/**
 * The piping and instrumentation diagram. Tags follow the usual ISA letters: P pressure, T temperature, F flow, L level, S speed,
 * V vibration, W force; T transmitter, V valve. HV is turned by hand at the stand. ROV and SOV are worked from here.
 */
export type Medium = 'lox' | 'fuel' | 'gas' | 'water' | 'spark';
export type Kind = 'hand' | 'remote' | 'relief' | 'auto' | 'check';
export interface Valve { tag: string; name: string; kind: Kind; x: number; y: number; m: Medium; up?: boolean }
export interface Gauge { tag: string; x: number; y: number; m: Medium; name: string }
export interface Line { m: Medium; pts: [number, number][] }
const V = (tag: string, kind: Kind, m: Medium, x: number, y: number, name: string, up = false): Valve => ({ tag, kind, m, x, y, name, up });
export const VALVES: Valve[] = [
  V('ROV-102', 'remote', 'lox', 250, 170, 'Oxygen tank vent', true), V('PSV-103', 'relief', 'lox', 330, 170, 'Oxygen tank relief, 7 bar', true), V('PCV-104', 'remote', 'gas', 130, 250, 'Oxygen tank pressure'), V('ROV-106', 'remote', 'lox', 130, 420, 'Oxygen fill'), V('HV-101', 'hand', 'lox', 290, 500, 'Oxygen tank outlet', true), V('ROV-105', 'remote', 'lox', 170, 620, 'Oxygen bleed to dump'), V('MOV-801', 'auto', 'lox', 560, 580, 'Main oxygen valve'),
  V('ROV-202', 'remote', 'fuel', 1230, 170, 'Methane tank vent, to flare', true), V('PSV-203', 'relief', 'fuel', 1310, 170, 'Methane tank relief, 7 bar', true), V('PCV-204', 'remote', 'gas', 1430, 250, 'Methane tank pressure'), V('ROV-206', 'remote', 'fuel', 1430, 420, 'Methane fill'), V('HV-201', 'hand', 'fuel', 1270, 500, 'Methane tank outlet', true), V('ROV-205', 'remote', 'fuel', 1400, 620, 'Methane bleed, to flare'), V('MFV-802', 'auto', 'fuel', 1000, 580, 'Main methane valve'),
  V('HV-303', 'hand', 'gas', 640, 170, 'Nitrogen supply'), V('SOV-301', 'remote', 'gas', 560, 400, 'Purge, oxygen side', true), V('SOV-302', 'remote', 'gas', 1000, 400, 'Purge, methane side', true), V('HV-402', 'hand', 'gas', 780, 250, 'Spin gas bottles', true), V('SOV-401', 'auto', 'gas', 780, 380, 'Spin gas to turbine', true),
  V('BV-501', 'remote', 'fuel', 1500, 540, 'Flare pilot', true), V('HV-602', 'hand', 'water', 500, 790, 'Water tower outlet'), V('ROV-601', 'remote', 'water', 640, 790, 'Deluge'),
];
export const GAUGES: Gauge[] = [
  { tag: 'PT-103', x: 390, y: 270, m: 'lox', name: 'Oxygen tank pressure' }, { tag: 'LT-102', x: 390, y: 350, m: 'lox', name: 'Oxygen in the tank' }, { tag: 'TT-113', x: 390, y: 640, m: 'lox', name: 'Oxygen line' }, { tag: 'AT-311', x: 470, y: 480, m: 'lox', name: 'Air left, oxygen side' },
  { tag: 'PT-203', x: 1170, y: 270, m: 'fuel', name: 'Methane tank pressure' }, { tag: 'LT-202', x: 1170, y: 350, m: 'fuel', name: 'Methane in the tank' }, { tag: 'TT-213', x: 1170, y: 640, m: 'fuel', name: 'Methane line' }, { tag: 'AT-312', x: 1090, y: 480, m: 'fuel', name: 'Air left, methane side' },
  { tag: 'PT-303', x: 560, y: 250, m: 'gas', name: 'Nitrogen' }, { tag: 'PT-403', x: 880, y: 310, m: 'gas', name: 'Spin gas' }, { tag: 'GD-510', x: 1500, y: 650, m: 'fuel', name: 'Gas in the air' }, { tag: 'FT-600', x: 860, y: 790, m: 'water', name: 'Water flow' },
];
export const LINES: Line[] = [
  { m: 'gas', pts: [[60, 250], [220, 250]] }, { m: 'lox', pts: [[250, 220], [250, 120]] }, { m: 'lox', pts: [[330, 220], [330, 120]] }, { m: 'lox', pts: [[60, 420], [220, 420]] }, { m: 'lox', pts: [[290, 440], [290, 580], [700, 580]] }, { m: 'lox', pts: [[290, 580], [290, 620], [60, 620]] },
  { m: 'gas', pts: [[1500, 250], [1340, 250]] }, { m: 'fuel', pts: [[1310, 220], [1310, 120], [1500, 120], [1500, 480]] }, { m: 'fuel', pts: [[1230, 220], [1230, 120], [1310, 120]] }, { m: 'fuel', pts: [[1540, 420], [1340, 420]] }, { m: 'fuel', pts: [[1270, 440], [1270, 580], [860, 580]] }, { m: 'fuel', pts: [[1270, 580], [1270, 620], [1460, 620], [1460, 480], [1500, 480]] },
  { m: 'gas', pts: [[470, 170], [780, 170], [780, 540]] }, { m: 'gas', pts: [[690, 170], [690, 330], [560, 330], [560, 580]] }, { m: 'gas', pts: [[690, 330], [1000, 330], [1000, 580]] }, { m: 'water', pts: [[400, 790], [780, 790], [780, 720]] },
];
/** Which parts of the drawing a test needs. The rest is capped off with blank flanges. */
export interface Uses { lox?: boolean; fuel?: boolean; spin?: boolean; fire?: boolean; water?: boolean }
const need = (tag: string): keyof Uses | null => { const n = Number(tag.match(/\d+/)![0]); return n >= 800 ? n === 801 ? 'lox' : 'fuel' : n >= 600 ? 'water' : n >= 500 ? 'fuel' : n >= 400 ? 'spin' : n === 301 || n === 311 ? 'lox' : n === 302 || n === 312 ? 'fuel' : n >= 300 ? null : n >= 200 ? 'fuel' : 'lox'; };
export const fitted = (tag: string, u: Uses): boolean => { const n = need(tag); return n === null ? !!(u.lox || u.fuel) || !!u.spin : !!u[n]; };
