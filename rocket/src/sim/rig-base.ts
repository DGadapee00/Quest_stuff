/** What every machine you run yourself has in common: things to turn, gauges to read, and a memory of what it did. */
import type { Hand, Notes, Rigged, Settings } from './shop/process';

/** `wheel` turns for ever, `lever` stays where you leave it, `spring` goes back when you let go. */
export interface Control { id: string; label: string; kind: 'wheel' | 'lever' | 'spring' | 'switch'; min: number; max: number; value: number; /** What one turn of a wheel adds. */ turn?: number }
export interface Gauge { label: string; value: number; unit: string; max: number; digits: number; min?: number }
export type Luck = (n: number) => number;
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const wheel = (id: string, label: string, min: number, max: number, turn: number, value = min): Control => ({ id, label, kind: 'wheel', min, max, turn, value });
export const lever = (id: string, label: string, min = 0, max = 1): Control => ({ id, label, kind: 'lever', min, max, value: 0 });
export const spring = (id: string, label: string, min = 0, max = 1): Control => ({ id, label, kind: 'spring', min, max, value: 0 });
export const flip = (id: string, label: string, value = 0): Control => ({ id, label, kind: 'switch', min: 0, max: 1, value });

export abstract class Rig {
  time = 0;
  /** The trainer has had a say. Anything hidden can be shown now. */ told = false;
  readonly marks = new Set<string>();
  /** The part is ruined: what you saw, and why. */
  wreck: { saw: string; scrap: string } | null = null;
  abstract readonly name: string;
  /** How to run it, as it would be printed on the machine. */
  abstract readonly card: string[];
  abstract readonly controls: Control[];
  /** `there` is the part as it lies on the bench. Only for what the machine itself would feel. */
  constructor(readonly plan: Settings, protected readonly luck: Luck, protected readonly there: Notes = {}) {}
  /** There is something in it to be found. */ get hides(): boolean { return this.there.hole === true; }
  at(id: string): number { return this.controls.find((c) => c.id === id)!.value; }
  on(id: string): boolean { return this.at(id) > 0.5; }
  put(id: string, v: number): void { const c = this.controls.find((q) => q.id === id)!; c.value = clamp(v, c.min, c.max); }
  tick(dt: number): void { for (let left = dt; left > 1e-9 && !this.wreck; left -= 0.02) { const d = Math.min(0.02, left); this.time += d; this.run(d); } }
  protected plans(id: string): number { return Number(this.plan[id] ?? 0); }
  protected break(saw: string, scrap: string): void { this.wreck ??= { saw, scrap }; }
  protected abstract run(dt: number): void;
  abstract gauges(): Gauge[];
  /** Why the part cannot be taken out yet. */
  abstract stuck(): string | false;
  /** What it really did, in the job card's own terms. */
  protected abstract did(): Settings;
  protected saw(): string | undefined { return undefined; }
  /** How the travel was run, for steps that were done by hand before there was a machine. */
  protected ran(): Partial<Hand> | undefined { return undefined; }
  finish(): Rigged { const set = this.wreck ? {} : this.did(), hand = this.wreck ? undefined : this.ran(); return { set, marks: [...this.marks], ...(hand ? { hand } : {}), ...(this.wreck ?? {}), ...(this.wreck ? {} : { saw: this.saw() }) }; }
}
