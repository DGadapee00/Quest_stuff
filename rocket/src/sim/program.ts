import { JOINTS, PARTS, SECONDS_PER_HOUR, inTolerance, part, type Department, type Feature, type PartId } from './catalog';
import { BOLTS, TORQUE } from './joint';

/**
 * todo → making → inspect → ready → installing → installed, with a rework loop back from inspect.
 * Nothing moves past `inspect` without the player: robots build, the chief engineer signs.
 */
export type Status = 'todo' | 'making' | 'inspect' | 'rework' | 'ready' | 'installing' | 'installed';
export type Order = Department | 'assembly' | PartId;
export interface PartState { id: PartId; status: Status; maker: string; measured: Record<string, number>; waived: boolean; history: string[] }
export interface Job { part: PartId; kind: 'make' | 'rework' | 'install'; t: number; total: number }
export interface Robot { id: string; name: string; order: Order | null; job: Job | null }
export interface ProgramState { seed: number; parts: Record<PartId, PartState>; robots: Robot[]; bolts: number[]; flights: number; onPad: boolean }

export const YOU = 'You';
const INSTALL_SECONDS = 8;

export function freshState(seed: number): ProgramState {
  return {
    seed, bolts: Array(BOLTS).fill(0), flights: 0, onPad: false,
    parts: Object.fromEntries(PARTS.map(({ id }) => [id, { id, status: 'todo', maker: '', measured: {}, waived: false, history: [] }])) as unknown as Record<PartId, PartState>,
    robots: ['Ada', 'Bolt', 'Kit'].map((name) => ({ id: name.toLowerCase(), name, order: null, job: null })),
  };
}

export class Program {
  state: ProgramState;
  onNews: (text: string, bad?: boolean) => void = () => {};

  constructor(seedOrState: number | ProgramState) { this.state = typeof seedOrState === 'number' ? freshState(seedOrState) : seedOrState; }

  get(id: PartId): PartState { return this.state.parts[id]; }
  badFeatures(id: PartId): Feature[] { const m = this.get(id).measured; return part(id).features.filter((f) => f.id in m && !inTolerance(f, m[f.id])); }
  canInstall(id: PartId): boolean { return !this.state.onPad && this.get(id).status === 'ready' && part(id).needs.every((n) => this.installed(n)); }
  installed(id: PartId): boolean { return this.get(id).status === 'installed'; }
  nextInstall(): PartId | undefined { return PARTS.find((p) => this.canInstall(p.id))?.id; }
  complete(): boolean { return PARTS.every((p) => this.installed(p.id)); }

  // ---- orders ----
  order(robotId: string, order: Order | null): void {
    const robot = this.state.robots.find((r) => r.id === robotId);
    if (!robot) return;
    robot.order = order;
    if (order === null) this.drop(robot);
  }
  /** Stopping mid-job puts the part back where it was. */
  private drop(robot: Robot): void {
    if (!robot.job) return;
    const back: Record<Job['kind'], Status> = { make: 'todo', rework: 'rework', install: 'ready' };
    this.get(robot.job.part).status = back[robot.job.kind];
    robot.job = null;
  }

  // ---- the player's own work ----
  /** Take a part to make by hand. False if a robot has it or it is past making. */
  claim(id: PartId): boolean {
    const p = this.get(id);
    if (p.status === 'making' && p.maker === YOU) return true;
    if (p.status !== 'todo' && p.status !== 'rework') return false;
    p.status = 'making'; p.maker = YOU; p.waived = false;
    return true;
  }
  /** Hand in a part made by hand. It goes to inspection like any other. */
  submit(id: PartId, measured: Record<string, number>): boolean {
    if (!this.claim(id)) return false;
    this.finish(id, YOU, measured, 'Made');
    return true;
  }
  release(id: PartId): void { const p = this.get(id); if (p.status === 'making' && p.maker === YOU) { p.status = 'todo'; p.maker = ''; } }

  accept(id: PartId): boolean {
    const p = this.get(id);
    if (p.status !== 'inspect') return false;
    p.waived = this.badFeatures(id).length > 0;
    p.status = 'ready'; p.history.push(p.waived ? 'Accepted out of tolerance' : 'Accepted');
    return true;
  }
  reject(id: PartId): boolean {
    const p = this.get(id);
    if (p.status !== 'inspect') return false;
    p.status = 'rework'; p.history.push(`Sent back: ${this.badFeatures(id).map((f) => f.label.toLowerCase()).join(', ') || 'your call'}`);
    return true;
  }
  /** Set by hand with the hoist. The flange also needs its bolts, which `state.bolts` records. */
  install(id: PartId, by = YOU): boolean {
    if (!this.canInstall(id)) return false;
    this.get(id).status = 'installed'; this.get(id).history.push(`Installed by ${by}`);
    return true;
  }

  /** Take a part back out to fix it. Whatever was stacked after it comes off too, and stays accepted. */
  pull(id: PartId): boolean {
    if (this.state.onPad || !this.installed(id)) return false;
    for (const p of PARTS) if (p.needs.includes(id)) this.pull(p.id);
    // A robot fitting something onto this part has to stop.
    for (const r of this.state.robots) if (r.job?.kind === 'install' && part(r.job.part).needs.includes(id)) this.drop(r);
    const p = this.get(id);
    p.status = 'ready'; p.history.push('Taken back out');
    if (id === 'loxFlange') this.state.bolts = this.state.bolts.map(() => 0);
    return true;
  }
  /** Ask to look at an accepted part again. */
  reopen(id: PartId): boolean { const p = this.get(id); if (p.status !== 'ready') return false; p.status = 'inspect'; return true; }

  rollOut(): boolean { if (!this.complete() || this.state.onPad) return false; this.state.onPad = true; for (const r of this.state.robots) r.order = null; return true; }
  /** After a flight: the same rocket, back in the hangar as it was. */
  revert(): void { this.state.onPad = false; this.state.flights++; }

  // ---- robots ----
  tick(dt: number): void {
    for (const robot of this.state.robots) {
      if (!robot.job) this.assign(robot);
      const job = robot.job;
      if (!job) continue;
      job.t += dt;
      if (job.t < job.total) continue;
      robot.job = null;
      const { name } = part(job.part);
      if (job.kind === 'install') {
        this.get(job.part).status = 'ready';
        this.install(job.part, robot.name);
        if (job.part === 'loxFlange') this.state.bolts = this.state.bolts.map(() => TORQUE.target + this.gauss() * 6);
        this.onNews(`${robot.name} installed the ${name.toLowerCase()}.`);
      } else {
        this.finish(job.part, robot.name, this.build(job.part, job.kind === 'rework'), job.kind === 'make' ? 'Made' : 'Reworked');
        this.onNews(`${robot.name} finished the ${name.toLowerCase()}. It needs your inspection.`);
      }
      if (robot.order === job.part) robot.order = null;
    }
  }

  private assign(robot: Robot): void {
    const { order } = robot;
    if (!order) return;
    let id: PartId | undefined;
    let kind: Job['kind'] = 'make';
    if (order === 'assembly') { id = this.nextInstall(); kind = 'install'; }
    else {
      const open = PARTS.filter((p) => p.id === order || p.department === order);
      id = (open.find((p) => this.get(p.id).status === 'rework') ?? open.find((p) => this.get(p.id).status === 'todo'))?.id;
      if (id && this.get(id).status === 'rework') kind = 'rework';
    }
    if (!id) return;
    const hours = part(id).hours * (kind === 'rework' ? 0.4 : 1);
    robot.job = { part: id, kind, t: 0, total: kind === 'install' ? INSTALL_SECONDS : hours * SECONDS_PER_HOUR };
    this.get(id).status = kind === 'install' ? 'installing' : 'making';
    if (kind !== 'install') this.get(id).maker = robot.name;
  }

  private finish(id: PartId, by: string, measured: Record<string, number>, verb: string): void {
    const p = this.get(id);
    p.measured = measured; p.maker = by; p.status = 'inspect'; p.waived = false; p.history.push(`${verb} by ${by}`);
  }

  /** Robots are good, not perfect. A new size misses about one time in ten. Rework only touches what was wrong. */
  private build(id: PartId, rework: boolean): Record<string, number> {
    const before = this.get(id).measured;
    return Object.fromEntries(part(id).features.map((f) => {
      const old = before[f.id];
      if (rework && old !== undefined && inTolerance(f, old)) return [f.id, old];
      const spread = rework ? 0.25 : 0.6;
      if (f.id === 'joints') return [f.id, JOINTS - (!rework && this.random() < 0.25 ? 1 : 0)];
      if (f.max !== undefined) return [f.id, Math.max(0.05, 0.55 + spread * 0.55 * this.gauss()) * f.max];
      return [f.id, f.nominal + f.tol! * spread * this.gauss()];
    }));
  }

  /** Mulberry32. The seed lives in the state, so a saved game carries on with the same luck. */
  private random(): number {
    this.state.seed = (this.state.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state.seed ^ (this.state.seed >>> 15), 1 | this.state.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  private gauss(): number { return Math.sqrt(-2 * Math.log(1 - this.random())) * Math.cos(2 * Math.PI * this.random()); }
}

const KEY = 'orbital-shop.v1';
export function save(store: Storage | undefined, state: ProgramState): void { try { store?.setItem(KEY, JSON.stringify(state)); } catch { /* private window or full disk: play on unsaved */ } }
export function load(store: Storage | undefined): ProgramState | undefined {
  try {
    const s = JSON.parse(store?.getItem(KEY) ?? 'null') as ProgramState | null;
    if (!s || !Number.isFinite(s.seed) || !Array.isArray(s.robots) || s.bolts?.length !== BOLTS || !PARTS.every((p) => s.parts?.[p.id]?.status)) return undefined;
    // Chips and solder on the bench are not saved, so a part half made by hand starts over.
    for (const p of Object.values(s.parts)) if (p.status === 'making' && p.maker === YOU) { p.status = 'todo'; p.maker = ''; }
    return s;
  } catch { return undefined; }
}
export function wipe(store: Storage | undefined): void { try { store?.removeItem(KEY); } catch { /* nothing saved */ } }
