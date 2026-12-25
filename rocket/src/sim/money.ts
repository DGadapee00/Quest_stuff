/** The budget, in thousands of dollars. Testing is cheap next to a rocket. The amounts are our own guesses. */
export interface Books { cash: number; build: number; test: number; lost: number; won: number }
export type Column = 'build' | 'test' | 'lost';
export const BUDGET = 40000, CONTRACT = 22000, PAD_REPAIR = 3000, ABORT = 600, SCRUB = 150, /** Loading it once for nothing, and draining it. */ REHEARSAL = 90, /** Putting right what a bad count hurt. */ MEND = 60;
export const openBooks = (): Books => ({ cash: BUDGET, build: 0, test: 0, lost: 0, won: 0 });
/** Steps that find things out, and what they cost. Everything else is shop time. */
const TEST_COST: Record<string, number> = { fire: 350, burn: 60, cold: 40, spin: 45, burst: 60, proof: 20, leak: 8, xray: 12, dye: 12, phased: 15, coupon: 5, sample: 5, count: 3, light: 1, neck: 4, trial: 6, blow: 90, monte: 10, loop: 60, tap: 25, knock: 3, evac: 6, test: 80, open: 120, step: 5, life: 15, load: 5, hipot: 4, ring: 4, pull: 1, gauge: 2, surge: 20, warm: 5, flow: 15, look: 2, sparks: 3, lockup: 3, ultra: 3, sound: 2, scope: 2 };
export const isTest = (op: string): boolean => op in TEST_COST;
export const fee = (op: string): number => TEST_COST[op] ?? 4;
export const dollars = (k: number): string => Math.abs(k) >= 1000 ? `$${(k / 1000).toFixed(1)}M` : `$${Math.round(k)}k`;
