import { JOINTS } from './catalog';

/** Soldering the flight computer. A good joint needs a hot pin first, then the right amount of solder. */
export const MELTS = 190; // °C
const IRON = 350;
const ROOM = 25;
export type JointState = 'empty' | 'thin' | 'cold' | 'good' | 'bridged' | 'lifted';
export interface Joint { temp: number; solder: number; cold: boolean; scorch: number }

export class Board {
  joints: Joint[] = [];
  constructor() { this.reset(); }
  reset(): void { this.joints = Array.from({ length: JOINTS }, () => ({ temp: ROOM, solder: 0, cold: false, scorch: 0 })); }
  get touched(): boolean { return this.joints.some((j) => j.solder > 0 || j.scorch > 0); }

  /** `heated` and `fed` are the joints the iron and the solder wire are touching. */
  step(dt: number, heated: ReadonlySet<number>, fed: ReadonlySet<number>): void {
    this.joints.forEach((j, i) => {
      const hot = heated.has(i);
      j.temp += ((hot ? IRON : ROOM) - j.temp) * (1 - Math.exp(-dt / (hot ? 0.8 : 2)));
      if (hot && j.temp > 330) j.scorch += dt;
      if (fed.has(i)) {
        if (j.temp > MELTS) j.solder += 1.1 * dt;
        else if (hot) { j.solder += 0.6 * dt; j.cold = true; } // melted on the iron, not on the pin
      }
      if (j.temp > 230) j.cold = false; // reflowed
    });
  }
  /** Wick the solder off and try again. A lifted pad cannot be saved. */
  wick(i: number): void { const j = this.joints[i]; if (j.scorch <= 3) { j.solder = 0; j.cold = false; } }
  state(i: number): JointState {
    const j = this.joints[i];
    return j.scorch > 3 ? 'lifted' : j.solder <= 0 ? 'empty' : j.solder > 1.6 ? 'bridged' : j.cold ? 'cold' : j.solder < 0.6 ? 'thin' : 'good';
  }
  good(): number { return this.joints.filter((_, i) => this.state(i) === 'good').length; }
}
