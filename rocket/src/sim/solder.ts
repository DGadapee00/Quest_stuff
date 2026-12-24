import { JOINTS } from './catalog';
import type { Fault } from './shop/process';

/** Soldering the flight computer. A good joint needs a hot pin first, then the right amount of solder. */
export const MELTS = 190; // °C
/** What the iron can be set to, °C. */
export const IRONS = [300, 350, 400];
/** The ground pin. Its copper runs under the whole board and carries the heat away. */
export const GROUND = JOINTS - 1;
const ROOM = 25;
export type JointState = 'empty' | 'thin' | 'cold' | 'good' | 'bridged' | 'lifted';
export interface Joint { temp: number; solder: number; cold: boolean; scorch: number; /** Seconds hot since fresh solder brought fresh flux. */ dry: number }

export class Board {
  joints: Joint[] = [];
  iron = 350;
  /** How bright the iron's tip is, 0 to 1. A black tip hardly passes heat. */
  tip = 1;
  /** The wrist strap is on. */
  strap = false;
  shocked = false;
  residue = false;
  constructor() { this.reset(); }
  reset(): void { this.joints = Array.from({ length: JOINTS }, () => ({ temp: ROOM, solder: 0, cold: false, scorch: 0, dry: 0 })); this.shocked = this.residue = false; }
  get touched(): boolean { return this.joints.some((j) => j.solder > 0 || j.scorch > 0); }

  /** `heated` and `fed` are the joints the iron and the solder wire are touching. */
  step(dt: number, heated: ReadonlySet<number>, fed: ReadonlySet<number>): void {
    if (heated.size || fed.size) { if (!this.strap) this.shocked = true; }
    if (heated.size) this.tip = Math.max(0, this.tip - dt * 0.03 * (this.iron / 350) ** 6);
    this.joints.forEach((j, i) => {
      const hot = heated.has(i);
      j.temp += ((hot ? this.iron : ROOM) - j.temp) * (1 - Math.exp(-dt / (hot ? (0.8 * (i === GROUND ? 1.8 : 1)) / (0.3 + 0.7 * this.tip) : 2)));
      if (hot && j.temp > 330) j.scorch += dt;
      if (hot && j.temp > 200) j.dry += dt;
      if (fed.has(i)) {
        if (j.temp > MELTS || hot) { j.dry = 0; this.residue = true; }
        if (i === GROUND) j.temp -= 90 * dt; // the cold solder and the copper under it drink heat
        if (j.temp > MELTS) j.solder += 1.1 * dt;
        else if (hot) { j.solder += 0.6 * dt; j.cold = true; } // melted on the iron, not on the pin
      }
      if (j.temp > 230) j.cold = j.solder > 0 && j.dry > 3; // it flows again, unless the flux has boiled off: then it goes gray
    });
  }
  /** Wick the solder off and try again. A lifted pad cannot be saved. */
  wick(i: number): void { const j = this.joints[i]; if (j.scorch <= 3) { j.solder = 0; j.cold = false; } }
  wipe(): void { this.tip = 1; }
  wash(): void { this.residue = false; }
  /** What nobody can see by looking at the joints. */
  faults(): Fault[] {
    const f = (after: number, head: string, why: string, mode: string): Fault => ({ part: 'computer', step: 'Bench', when: 'climb', after, head, why, mode });
    return [...(this.shocked ? [f(74, 'The flight computer locked up', 'It was soldered with no wrist strap. A spark too small to feel cooked a chip half through, and the shaking did the rest.', 'open')] : []), ...(this.residue ? [f(118, 'The flight computer shorted', 'The flux was never washed off. It is an acid salt: it drew water on the pad and grew a bridge between two pins.', 'short')] : [])];
  }
  state(i: number): JointState {
    const j = this.joints[i];
    return j.scorch > 3 ? 'lifted' : j.solder <= 0 ? 'empty' : j.solder > 1.6 ? 'bridged' : j.cold ? 'cold' : j.solder < 0.6 ? 'thin' : 'good';
  }
  good(): number { return this.joints.filter((_, i) => this.state(i) === 'good').length; }
}
