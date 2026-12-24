import type { Hand } from './shop/process';

/**
 * A TIG torch in the hand. The puddle follows the current, the speed and the length of the arc, a little late, and the part gets hotter as you go.
 * What the drawing cannot show is how it was stopped, what the tungsten touched and whether the gas ever covered it.
 * The heat limits come from the part. Everything about time and distance here is our own estimate, in shop time.
 */
export const RODS = ['No rod', '347 stainless', 'Inconel 82', 'Mild steel'] as const;
export type Rod = (typeof RODS)[number];
export const CELLS = 40, TACKS = 5, POST = 1.2;
/** What is left on the part when the torch goes back on its hook. */
export interface Bead { /** Heat where it was welded, 0 where it never was. */ heat: number[]; fill: number[]; pores: number[]; specks: number[]; craters: number[]; rod: Rod; tacks: number }

export class Tig {
  /** Heat in the puddle, amps per inch a minute. */ puddle = 0; gap = 0; pedal = 0; volts = 0; pace = 0; arc = false;
  sharp = false; foul = false; flow = 0; tacks = 0; rod: Rod = 'No rod'; says = ''; dabs = 0;
  /** Seconds of gas still to come after the arc went out. */ post = 0;
  readonly bead: Bead = { heat: Array(CELLS).fill(0), fill: Array(CELLS).fill(0), pores: [], specks: [], craters: [], rod: 'No rod', tacks: 0 };
  private at = 0; private was = 0; private struck = false; private stuck = false; private rodIn = false;
  constructor(readonly amps: number, private readonly low: number, private readonly high: number) {}

  get started(): boolean { return this.struck; }
  /** The current that is really flowing. */
  get now(): number { return this.arc ? this.amps * this.pedal : 0; }
  get cover(): number { return this.bead.heat.filter((h) => h > 0).length / CELLS; }
  private get cell(): number { return Math.min(CELLS - 1, Math.max(0, Math.floor(this.at * CELLS))); }
  private mark(list: number[], c = this.cell): void { if (!list.includes(c)) list.push(c); }
  /** A fresh point on the tungsten. */
  grind(): void { if (this.arc) return; this.sharp = true; this.foul = false; this.stuck = false; this.says = 'Ground to a point, lengthwise.'; }
  tack(): void { if (this.struck || this.tacks >= 8) return; this.tacks++; this.says = `${this.tacks} ${this.tacks === 1 ? 'tack' : 'tacks'} along the joint.`; }
  take(rod: Rod): void { if (!this.dabs) this.rod = this.bead.rod = rod; }

  /** `x` is how far along, 0 to 1. `inches` is how fast, in inches a minute. `gap` is tip to metal, in inches. */
  private move(dt: number, x: number, inches: number, gap: number, pedal: number, down: boolean): void {
    this.gap = gap; this.pedal = pedal; this.at = x; this.pace += (inches - this.pace) * (1 - Math.exp(-dt / 0.22));
    if (this.stuck && (gap > 0.03 || !down)) this.stuck = false;
    const on = down && pedal > 0.06 && gap < 0.3 && !this.stuck;
    if (on && gap <= 0.008) { this.touch('The tungsten touched the puddle and froze to it. Its point is gone.'); this.stop(false); this.stuck = true; }
    else if (on) this.burn(dt, x);
    else { if (this.arc) this.stop(true, down); this.puddle = Math.max(0, this.puddle - 14 * dt); }
    // The gas runs on after the arc. The end stays bright only if the cup is still over it.
    if (!this.arc && this.post > 0) { if (down && gap < 0.24 && Math.abs(x - this.was) < 0.05) { this.post = Math.max(0, this.post - dt); if (!this.post) this.says = 'The end has gone dark under the gas.'; } else { this.air(); this.foul = true; this.says = 'The end was still red when the air got to it. So was the tungsten.'; } }
    if (this.arc) this.was = x;
  }
  private burn(dt: number, x: number): void {
    const { bead } = this; if (!this.arc) { this.arc = true; this.struck = true; this.was = x; this.post = 0; this.puddle = 0; bead.tacks = this.tacks; this.says = ''; }
    this.volts = 9.6 + 19 * this.gap;
    // A long arc spreads out. A dull or dirty point lets it wander. The part itself is warmer toward the end.
    const aim = Math.max(0.6, Math.min(1.1, 1 - 2.2 * (this.gap - 0.07))) * (this.foul ? 0.78 : this.sharp ? 1 : 0.88), power = this.amps * this.pedal * aim * (1 + 0.2 * this.cover), want = power / Math.max(2.5, this.pace); // standing still, a puddle grows until it loses heat as fast as it gets it
    this.puddle += Math.max(-20, Math.min(5, (want - this.puddle) / 0.35)) * dt;
    const from = Math.floor(Math.min(this.was, x) * CELLS), to = Math.min(CELLS - 1, Math.floor(Math.max(this.was, x) * CELLS)), bare = this.gap > 0.14 || this.flow < 10 || this.flow > 30;
    for (let c = Math.max(0, from); c <= to; c++) {
      const open = (c + 0.5) / CELLS > (this.tacks / TACKS) * 1.001 && c > 3, p = open ? this.puddle * 0.7 : this.puddle; // the edges have crept apart
      if (p >= this.low) for (const list of [bead.craters, bead.pores]) { const i = list.indexOf(c); if (i >= 0 && !bare) list.splice(i, 1); } // melted again, and healed
      bead.heat[c] = Math.max(bead.heat[c], p, 0.1); if (open && p > this.low * 0.85) bead.heat[c] = Math.max(bead.heat[c], this.high * 1.3);
      if (bare) this.mark(bead.pores, c); if (this.foul && c % 6 === 0) this.mark(bead.specks, c);
    }
    if (this.flow < 10) this.foul = true;
  }
  private stop(easy: boolean, held = false): void {
    this.arc = false; this.post = POST; if (!easy) { this.mark(this.bead.craters); return; }
    // Cut off at full heat, the last puddle shrinks from the outside in and cracks in the middle.
    if (this.pedalWas > 0.5) this.mark(this.bead.craters); this.says = held ? 'Arc out. Gas still running.' : '';
  }
  /** Where the pedal was while the arc was still lit. */ private pedalWas = 0;
  tick(dt: number, x: number, inches: number, gap: number, pedal: number, down: boolean): void { if (this.arc && down && pedal > 0.06) this.pedalWas = pedal; this.move(dt, x, inches, gap, pedal, down); if (this.arc) this.pedalWas = pedal; }
  /** Air on red metal: the last stretch goes bad. */
  private air(): void { this.post = 0; for (const c of [this.cell, Math.max(0, this.cell - 1), Math.min(CELLS - 1, this.cell + 1)]) this.mark(this.bead.pores, c); }
  private touch(why: string): void { this.mark(this.bead.specks); this.foul = true; this.says = why; }
  /** The rod goes in, or comes out. One dip, one drop. */
  dip(on: boolean): boolean {
    if (!on || this.rodIn) { this.rodIn = on; return false; } this.rodIn = true; if (this.rod === 'No rod') return false;
    if (!this.arc) { this.says = 'There is no puddle to put it in.'; return false; } if (this.gap < 0.03) { this.touch('The rod hit the tungsten.'); return false; }
    if (this.puddle < this.low * 0.8) { this.says = 'The rod stuck. The puddle was not wet enough to take it.'; return false; }
    this.dabs++; this.puddle -= 0.7; for (let c = this.cell - 1; c <= this.cell + 1; c++) if (c >= 0 && c < CELLS) this.bead.fill[c]++; return true;
  }
  /** Taking the torch away for good. */
  end(): Bead { if (this.arc) { this.stop(true); } if (this.post > 0) this.air(); return this.bead; }
}

export interface Reading { /** Heat, on average and at its worst. */ q: number; hot: number; cold: boolean; pores: boolean; speck: boolean; /** Cracked in the last puddle, or for want of the right rod. */ crack: boolean; iron: boolean; missed: boolean; look: string }
/** What a weld came out as. Without a bead it goes by the average speed, which is how the crew's own welds are written down. `rods` are the ones that make sound metal here, if it needs any. */
export function weldOf(h: Hand, amps: number, low: number, high: number, o2: number, rods?: Rod[]): Reading {
  const b = h.bead, back = o2 > 500 ? 'gray and crusted at the edges' : o2 > 50 ? 'straw to blue in color' : 'bright silver', shape = (q: number, hot: number) => q < low ? 'A narrow, ropy bead' : hot > high ? 'A wide, sunken bead' : 'An even bead';
  if (!b) { const q = amps / Math.max(0.5, h.pace); return { q, hot: q, cold: q < low || h.cover < 0.95, pores: false, speck: false, crack: false, iron: false, missed: h.cover < 0.95, look: `${shape(q, q)}, ${back}.` }; }
  const done = b.heat.filter((v) => v > 0), sorted = [...done].sort((x, y) => x - y), q = done.reduce((s, v) => s + v, 0) / Math.max(1, done.length), hot = sorted[Math.floor(sorted.length * 0.93)] ?? 0, missed = done.length < CELLS * 0.95, thin = done.filter((v) => v < low).length;
  const filled = b.fill.filter((v) => v > 0).length / CELLS, used = b.rod !== 'No rod' && filled > 0, crack = b.craters.length > 0 || (!!rods && (!rods.includes(b.rod) || filled < 0.7));
  const extra = [missed ? 'Part of it was missed.' : '', b.pores.length > CELLS * 0.1 ? 'Sooty along the edges.' : '', b.craters.length ? 'It ends in a small dished crater.' : '', used && Math.max(...b.fill) > 4 ? 'Lumpy where the rod went in.' : ''].filter(Boolean);
  return { q, hot, cold: missed || thin > 1, pores: b.pores.length > 1, speck: b.specks.length > 0, crack, iron: used && b.rod === 'Mild steel', missed, look: [`${shape(thin > 1 ? low - 1 : q, hot)}, ${back}.`, ...extra].join(' ') };
}
