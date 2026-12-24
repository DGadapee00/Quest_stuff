/**
 * Drilling the flange's six bolt holes on a vertical mill. Inches.
 * Nobody knows where the part sits on the table until the edge finder has touched both sides of it.
 */
export const CIRCLE = 1.5, HOLES = 6, OUTSIDE = 2, THICK = 0.5, TOP = 0.3; // hole circle radius, holes, flange radius, thickness, quill travel before it touches
export const TIP = 0.1; // radius of the edge finder
export const THROUGH = TOP + THICK + 0.08; // the point of the drill has to clear the back
export type Bit = 'finder' | 'spot' | 'drill';
export const DIAMETER: Record<Bit, number> = { finder: 2 * TIP, spot: 0.125, drill: 0.281 };
export const SPEEDS = [300, 900, 2400];
export interface Hole { x: number; y: number; /** How far down the full drill has been. */ deep: number; spotted: boolean }

export class Mill {
  /** Where the spindle is over the table, and how far the quill is down. */
  x = -2.9; y = 0.4; z = 0;
  bit: Bit = 'finder';
  rpm = 900;
  running = false;
  readonly holes: Hole[] = [];
  /** What the readout subtracts. */
  readonly zero = { x: 0, y: 0 };
  readonly middle: { x: number; y: number };
  broken = '';
  /** Chips packed in the flutes, 0 to 1. Lifting clear empties them. */
  chips = 0;
  feed = 0;
  scars = 0;
  version = 0;
  constructor(private readonly luck: (n: number) => number) { this.middle = { x: (luck(1) - 0.5) * 0.7, y: (luck(2) - 0.5) * 0.7 }; }

  get read(): { x: number; y: number } { return { x: this.x - this.zero.x, y: this.y - this.zero.y }; }
  setZero(axis: 'x' | 'y'): void { this.zero[axis] = this[axis]; }
  /** The half button on every shop readout: whatever it says, say half of that. */
  half(axis: 'x' | 'y'): void { this.zero[axis] += (this[axis] - this.zero[axis]) / 2; }
  fit(bit: Bit): void { if (this.z > 0.02) return; this.bit = bit; this.broken = ''; this.chips = 0; this.version++; }
  /** From the flange's rim to the edge of the finder. Below zero it has been pushed past touching. */
  get gap(): number { return Math.hypot(this.x - this.middle.x, this.y - this.middle.y) - OUTSIDE - TIP; }
  get finder(): 'off' | 'wobbling' | 'dead true' | 'kicked over' { return !this.running || this.bit !== 'finder' || this.z < TOP + 0.05 ? 'off' : this.gap > 0.001 ? 'wobbling' : this.gap > -0.0015 ? 'dead true' : 'kicked over'; }
  private over(): boolean { return Math.hypot(this.x - this.middle.x, this.y - this.middle.y) < OUTSIDE + DIAMETER[this.bit] / 2; }

  move(dx: number, dy: number): void {
    if (this.broken) return;
    const [x, y] = [this.x, this.y]; this.x = Math.max(-3.2, Math.min(3.2, x + dx)); this.y = Math.max(-3.2, Math.min(3.2, y + dy));
    if (this.z <= TOP) return;
    if (this.bit !== 'finder' && this.over() && Math.hypot(this.x - x, this.y - y) > 0.0005) { this.scars++; this.broken = 'You moved the table with the drill still down.'; this.version++; }
    if (this.bit === 'finder' && this.gap < -0.08) this.broken = 'The edge finder bent. It only has to touch.';
  }
  /** Pull the quill down by dz over dt seconds. Negative lets it back up. */
  plunge(dz: number, dt: number): boolean {
    if (this.broken) return false;
    const was = this.z; let to = Math.max(0, Math.min(THROUGH + 0.05, was + dz));
    if (this.bit === 'finder' && this.over() && to > TOP - 0.02) to = Math.min(to, Math.max(was, TOP - 0.02));
    if (to < TOP) this.chips = 0;
    this.feed += ((dt > 0 ? Math.max(0, to - was) / dt : 0) * 60 - this.feed) * (1 - Math.exp(-dt / 0.15));
    if (this.bit === 'finder' || to <= TOP || !this.over()) { this.z = to; return false; }
    if (!this.running) { this.z = Math.min(to, TOP); if (dz > 0.02) this.broken = 'You pushed a drill that was not turning.'; return false; }
    if (this.bit === 'spot') {
      to = Math.min(to, TOP + 0.12); this.z = to; if (to < TOP + 0.05) return true;
      if (!this.holes.some((h) => Math.hypot(h.x - this.x, h.y - this.y) < 0.12)) { this.holes.push({ x: this.x, y: this.y, deep: 0, spotted: true }); this.version++; }
      return true;
    }
    // A drill follows a spot if there is one. On a bare face it skates.
    let h = this.holes.find((q) => Math.hypot(q.x - this.x, q.y - this.y) < 0.12);
    if (!h) { const a = this.luck(10 + this.holes.length) * 6.283, off = 0.014 + 0.012 * this.luck(20 + this.holes.length); h = { x: this.x + off * Math.cos(a), y: this.y + off * Math.sin(a), deep: 0, spotted: false }; this.holes.push(h); this.version++; }
    const depth = to - TOP, fresh = Math.max(0, depth - h.deep); this.z = to;
    if (!fresh) return false;
    h.deep = depth; this.chips += fresh / 0.32; this.version++;
    const best = this.rpm === 900 ? 14 : this.rpm === 300 ? 5 : 8;
    if (this.feed > best * 1.8) this.broken = `The drill snapped. ${this.feed.toFixed(0)} inches a minute was too hard a push at ${this.rpm} rpm.`;
    else if (this.chips > 1) this.broken = 'The drill snapped. The flutes were packed solid with chips.';
    if (this.broken) this.version++;
    return true;
  }
  settle(dt: number): void { this.feed *= Math.exp(-dt / 0.15); }
  /** Why it cannot be handed in. Only what anyone can see. */
  get unfinished(): string | false {
    const done = this.holes.filter((h) => h.deep >= THICK + 0.05).length;
    return this.z > 0.02 ? 'The quill is still down.' : done < HOLES ? `${done} of ${HOLES} holes go through.` : false;
  }
  /** The worst hole, in inches from where the drawing wants it. The first hole can point anywhere, since the flange is round. */
  worst(): number {
    const at = this.holes.map((h) => ({ x: h.x - this.middle.x, y: h.y - this.middle.y })), step = (2 * Math.PI) / HOLES; let best = Infinity;
    for (let i = 0; i < 1200; i++) {
      const a = (i / 1200) * step, want = Array.from({ length: HOLES }, (_, k) => ({ x: CIRCLE * Math.cos(a + k * step), y: CIRCLE * Math.sin(a + k * step) }));
      const from = (p: { x: number; y: number }, list: { x: number; y: number }[]) => Math.min(...list.map((q) => Math.hypot(p.x - q.x, p.y - q.y)));
      best = Math.min(best, Math.max(...at.map((p) => from(p, want)), ...want.map((p) => from(p, at))));
    }
    return best;
  }
}
