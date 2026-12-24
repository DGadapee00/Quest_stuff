/**
 * Moving things about: driving a part from its bay to final integration, and setting it into the rocket with the crane.
 * Nobody tells you that you hit something too hard. There is a shock recorder on the load, and you can read it.
 */
import { part, type PartId } from './catalog';
import { DOCK, bayOf, blocks, doorOf, homeOf, type Block } from './plan';
import type { Fault } from './shop/process';

export type Carrier = 'lift' | 'cart' | 'dolly';
interface Ride { by: Carrier; /** Half length and half width of machine and load, meters. */ long: number; wide: number; /** The most it takes, g. */ g: number }
/** Engines ride a lift, boxes a cart, big light things a dolly. The rest come down the tank line on the crane. */
export const RIDES: Partial<Record<PartId, Ride>> = {
  s1Engines: { by: 'lift', long: 1.5, wide: 0.75, g: 2 }, s2Engine: { by: 'lift', long: 1.4, wide: 0.6, g: 1.5 }, press: { by: 'cart', long: 0.7, wide: 0.45, g: 1.5 }, tvc: { by: 'cart', long: 0.7, wide: 0.45, g: 2 },
  harness: { by: 'cart', long: 0.7, wide: 0.45, g: 2.5 }, computer: { by: 'cart', long: 0.7, wide: 0.45, g: 1.5 }, gnc: { by: 'cart', long: 0.7, wide: 0.45, g: 1 }, payload: { by: 'dolly', long: 1.2, wide: 0.6, g: 1 }, fairing: { by: 'dolly', long: 1.6, wide: 0.75, g: 1.5 },
};
export const CREW_FEE = 15; // thousands, for having the crew fetch it
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const has = (b: Block, x: number, z: number, r: number) => { const dx = x - clamp(x, b.x0, b.x1), dz = z - clamp(z, b.z0, b.z1); return dx * dx + dz * dz < r * r; };

export class Drive {
  x: number; z: number; yaw: number; v = 0;
  /** -1 to 1, both. Positive steer turns left. */
  go = 0; steer = 0;
  /** How high the load is carried, 0 to 1. It has to be up to roll and down to be handed over. */
  height = 0; raise = 0;
  cover = false; straps = 0;
  sway = 0; private swing = 0;
  /** The worst jolt so far, in g. */
  shock = 0; lastHit = ''; readonly marks = new Set<string>(); dropped = false;
  readonly ride: Ride; private readonly solid: Block[]; private readonly clean: boolean; private readonly home; private was = true; private slide = 0;
  constructor(readonly id: PartId) {
    this.ride = RIDES[id]!; const b = this.home = bayOf(homeOf(id)), d = doorOf(b); this.clean = b.wall === 'glass'; this.x = d.x; this.z = b.id === 'tanks' ? 0 : d.z + Math.sign(b.z0) * 3; this.yaw = b.z0 < 0 ? Math.PI : 0; // nose toward the aisle
    this.solid = blocks().filter((s) => !(s.what === 'a machine' && s.x0 > b.x0 && s.x1 < b.x1 && has(s, this.x, this.z, 3.2)));
  }
  /** Which way it points: yaw 0 is toward -z. */
  get ahead(): [number, number] { return [-Math.sin(this.yaw), -Math.cos(this.yaw)]; }
  get inside(): boolean { const b = this.home; return this.x > b.x0 && this.x < b.x1 && this.z > b.z0 && this.z < b.z1; }
  get docked(): boolean { return this.x > DOCK.x0 && this.x < DOCK.x1 && this.z > DOCK.z0 && this.z < DOCK.z1; }
  /** What is still in the way of handing it over. */
  get waiting(): string | false { return !this.docked ? 'Drive it into the painted box beside the rocket.' : Math.abs(this.v) > 0.05 ? 'It is still rolling.' : this.height > 0.1 ? 'Lower it.' : false; }
  private jolt(g: number): void { this.shock = Math.max(this.shock, g); if (g > this.ride.g) this.marks.add('bumped'); }
  tick(dt: number): void { for (let left = dt; left > 1e-9 && !this.dropped; left -= 0.02) this.run(Math.min(0.02, left)); }
  private run(dt: number): void {
    this.height = clamp(this.height + this.raise * 0.35 * dt, 0, 1);
    const top = this.height < 0.12 ? 0 : 2.4, want = this.go * top, before = this.v; this.v += clamp(want - this.v, -2.6 * dt, 1.1 * dt * (Math.abs(want) < Math.abs(this.v) ? 2.4 : 1));
    const turn = this.v * this.steer * 0.95; const [ax, az] = this.ahead, yaw = this.yaw + turn * dt, x = this.x + ax * this.v * dt, z = this.z + az * this.v * dt;
    const [nx, nz] = [-Math.sin(yaw), -Math.cos(yaw)], far = this.ride.long - this.ride.wide, hit = [-1, 0, 1].map((k) => this.solid.find((b) => has(b, x + nx * far * k, z + nz * far * k, this.ride.wide))).find(Boolean);
    if (hit) { this.lastHit = hit.what; this.jolt(Math.abs(this.v) * 2.4); this.swing += this.v * 1.4; this.v *= -0.25; }
    else { this.x = x; this.z = z; this.yaw = yaw; }
    // The strip across a clean room door is a small step.
    const inside = this.inside; if (this.was && !inside) { this.jolt(Math.abs(this.v) * 0.7); this.swing += this.v * 0.12; if (this.clean && !this.cover) this.marks.add('dusty'); } this.was = inside;
    // The load leans in the corners, more the higher it is carried.
    const push = (this.v * turn) * (0.4 + this.height) + ((this.v - before) / dt) * 0.12 * this.height; this.swing += (-11 * this.sway - 1.6 * this.swing + push * 1.6) * dt; this.sway += this.swing * dt;
    if (this.straps < 4 && Math.abs(this.sway) > 0.05 + 0.02 * this.straps) { this.slide += Math.abs(this.sway) * dt; if (this.slide > 0.05) this.marks.add('slid'); }
    if (Math.abs(this.sway) > (this.straps < 2 ? 0.2 : 0.38)) this.dropped = true;
  }
}

/** Where the load hangs, measured from its place in the rocket: meters and degrees. */
export class Crane {
  hook: [number, number, number]; private hv: [number, number, number] = [0, 0, 0];
  /** What the pendant asks for, -1 to 1: along the rocket, up, toward you. */
  ask: [number, number, number] = [0, 0, 0]; slow = false;
  /** The load swings under the hook, along and across. */
  swing: [number, number] = [0, 0]; private sv: [number, number] = [0, 0];
  /** How far round it is, against the mark on the ring, and how far out of level. The two sling wheels change them. */
  roll: number; tilt: number;
  /** Someone holding the load steady. */
  steady = false;
  fastest = 0; landed = false; says = ''; readonly marks = new Set<string>(); private knocked = 0;
  constructor(readonly id: PartId, luck: (n: number) => number, from: [number, number, number] = [0.9, 1.7, 0.7]) { this.hook = [...from]; this.roll = (luck(970) > 0.5 ? 1 : -1) * (4 + 10 * luck(971)); this.tilt = (luck(972) > 0.5 ? 1 : -1) * (1 + 2 * luck(973)); }
  get at(): [number, number, number] { return [this.hook[0] + this.swing[0], this.hook[1], this.hook[2] + this.swing[1]]; }
  get off(): number { const [x, , z] = this.at; return Math.hypot(x, z); }
  tick(dt: number): void { for (let left = dt; left > 1e-9 && !this.landed; left -= 0.02) this.run(Math.min(0.02, left)); }
  private run(dt: number): void {
    const top = this.slow ? 0.05 : 0.45, a = [0, 0, 0];
    for (const i of [0, 1, 2]) { const want = this.ask[i] * top * (i === 1 ? 0.7 : 1), dv = clamp(want - this.hv[i], -1.2 * dt, 1.2 * dt); a[i] = dv / dt; this.hv[i] += dv; this.hook[i] += this.hv[i] * dt; }
    this.hook[0] = clamp(this.hook[0], -3, 3); this.hook[1] = Math.min(3, this.hook[1]); this.hook[2] = clamp(this.hook[2], -1.6, 1.6);
    for (const i of [0, 1]) { this.sv[i] += (-1.9 * this.swing[i] - (this.steady ? 3.2 : 0.12) * this.sv[i] - a[i * 2] * 0.55) * dt; this.swing[i] += this.sv[i] * dt; }
    this.knocked = Math.max(0, this.knocked - dt);
    if (this.hook[1] > 0) return;
    // It touches.
    const down = -this.hv[1], side = Math.hypot(this.sv[0] + this.hv[0], this.sv[1] + this.hv[2]); this.hook[1] = 0; if (!this.knocked) this.fastest = Math.max(this.fastest, down, side); this.hv[1] = 0;
    if (this.off > 0.025) { this.bounce(down, 'It is touching, but not at the pins.'); return; }
    if (Math.abs(this.roll) > 2) { this.bounce(down, 'The pins and the holes do not line up.'); return; }
    if (this.fastest > 0.12) this.marks.add('slammed'); if (Math.abs(this.roll) > 0.6) this.marks.add('twisted'); if (Math.abs(this.tilt) > 0.4) this.marks.add('cocked');
    this.landed = true;
  }
  private bounce(down: number, says: string): void { this.says = says; if (down > 0.12) this.marks.add('slammed'); this.hook[1] = 0.004; this.knocked = 0.5; }
}

export const MOVED = 'Move it to final integration', SET = 'Set it in place with the crane';
const WHY: Record<string, (name: string, shock: number) => Pick<Fault, 'step' | 'when' | 'head' | 'why' | 'after'>> = {
  bumped: (n, g) => ({ step: MOVED, when: 'climb', head: `The ${n} failed`, why: `It was hit on the way through the building. The shock recorder said ${g.toFixed(1)} g and nobody read it.`, after: 28 }),
  dusty: (n) => ({ step: MOVED, when: 'climb', head: `Dirt stopped the ${n}`, why: 'It left the clean room with no cover on. The aisle is full of metal dust.', after: 42 }),
  slid: (n) => ({ step: MOVED, when: 'climb', head: `The ${n} shook loose`, why: 'It was not strapped at all four corners. It slid on the way over and bent its mounts.', after: 35 }),
  slammed: (n) => ({ step: SET, when: 'climb', head: `The ${n} tore at its joint`, why: 'It was landed faster than 0.12 m a second. The ring was dented where nobody looked.', after: 49 }),
  twisted: (n) => ({ step: SET, when: 'climb', head: `A bolt sheared at the ${n}`, why: 'It was forced onto its pins more than half a degree out of line.', after: 54 }),
  cocked: (n) => ({ step: SET, when: 'climb', head: `The ${n} worked loose`, why: 'It went on out of level, so one side of the ring never touched.', after: 60 }),
};
export const moveFaults = (id: PartId, marks: Iterable<string>, shock = 0): Fault[] => [...marks].map((k) => ({ part: id, ...WHY[k](part(id).name.toLowerCase(), shock) }));
