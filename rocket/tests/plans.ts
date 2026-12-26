import type { Extra, RigKind, Wall } from '../src/sim/rigs';
import type { Settings } from '../src/sim/shop/process';

/** What a good job card asks of each machine. */
export const PLANS: Record<Exclude<RigKind, Extra | Wall>, Settings> = {
  press: { fit: 0.0025, heat: 340 }, furnace: { air: 'Hydrogen', dew: -80, temp: 1800, hold: 10, swap: 500 }, autoclave: { temp: 270, psi: 40, ramp: 4 }, hydro: { fluid: 'De-ionized water', psi: 180, cycles: 5, min: 2 }, pit: { rpm: 55000, state: 'All drilled first' }, roll: { dia: 4.5 },
  printer: { metal: 'Hastelloy X', mix: 7 }, slots: { count: 100, width: 0.7, deep: 3.8 }, booth: { mm: 20, humid: 30 }, crimper: { die: '12', extra: 'Nothing else' }, shaker: { how: 'Hang it, hit it, listen' },
  grinder: { metal: 'Inconel 718', dia: 26 }, balancer: { mg: 0 }, stirrer: { rpm: 300, gap: -0.004 }, xray: { views: 8 }, plater: { density: 25, hours: 130, nights: 'Keep it running' }, winder: { tension: 8, layers: 9 }, eroder: { how: 'Spark erosion, spinning electrode', guide: 'Drill bushing' }, sniffer: { gas: 'Helium', how: 'Helium mass spectrometer', psi: 100, min: 5 },
};
