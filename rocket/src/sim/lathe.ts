/**
 * Turning the flange. Inches. z runs from the sealing face (0) to the hub end (1), x is the tool's radius.
 * The blank is a forging near its final shape, held on a mandrel through the bore, as a shop would do it.
 * The outside is a height field: one radius for each slice of z.
 */
const N = 400;
const LENGTH = 1;
const DZ = LENGTH / N;
const EDGE = 0.05; // width of the turning insert
const GROOVE_WIDTH = 0.25;
const SMOOTH = 0.15; // seconds the cutting load is averaged over
export const LOAD = { chatter: 0.012, breaks: 0.03 }; // in² of metal a second
export const BLANK = { od: 4.06, hub: 1.87, thickness: 0.53 };
export type Tool = 'turn' | 'groove';
export type Preset = 'od' | 'hub' | 'shoulder' | 'groove';
export const PRESETS: Record<Preset, { tool: Tool; x: number; z: number }> = {
  od: { tool: 'turn', x: 2.04, z: 0.56 },
  hub: { tool: 'turn', x: 0.95, z: 1.03 },
  shoulder: { tool: 'turn', x: 2.1, z: 0.52 },
  groove: { tool: 'groove', x: 1, z: -0.05 },
};

export class Lathe {
  readonly radius = new Float64Array(N);
  private readonly rough = new Uint8Array(N);
  private grooveRough = false;
  groove = 0;
  tool: Tool = 'turn';
  x = PRESETS.od.x;
  z = PRESETS.od.z;
  running = false;
  load = 0;
  private cutting = false;
  broken = false;
  touched = false;
  /** Goes up when the shape changes, so the view knows to redraw. */
  version = 0;

  constructor() { this.reset(); }

  reset(): void {
    for (let i = 0; i < N; i++) this.radius[i] = (this.zAt(i) < BLANK.thickness ? BLANK.od : BLANK.hub) / 2;
    this.rough.fill(0); this.grooveRough = false; this.groove = 0; this.touched = false; this.running = false; this.version++;
    this.go('od');
  }
  zAt(i: number): number { return (i + 0.5) * DZ; }

  /** Jump clear of the work to a starting point. Also fits a new insert. */
  go(preset: Preset): void { const p = PRESETS[preset]; this.tool = p.tool; this.x = p.x; this.z = p.z; this.load = 0; this.broken = false; }

  /** Move the tool by dx, dz over dt seconds. Returns true if it cut. */
  move(dx: number, dz: number, dt: number): boolean {
    if (this.broken || dt <= 0) return false;
    // Sweep in steps no longer than half an insert, so a fast hand cannot jump over metal.
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / (EDGE / 2)));
    let removed = 0;
    for (let s = 0; s < steps && !this.broken; s++) {
      const [x, z] = [this.x, this.z];
      this.z = Math.max(-0.1, Math.min(1.1, this.z + dz / steps));
      if (this.tool === 'turn') this.x = Math.max(0.76, Math.min(2.2, this.x + dx / steps));
      const bite = this.engaged();
      if (bite > 0 && !this.running) { this.x = x; this.z = z; this.broken = true; break; } // drove the tool into a part that is not spinning
      if (bite > 0) { removed += bite; this.cut(); }
    }
    const k = 1 - Math.exp(-dt / SMOOTH);
    this.load += (removed / dt - this.load) * k;
    if (this.load > LOAD.breaks) this.broken = true;
    this.cutting = true;
    if (removed > 0) { this.touched = true; this.version++; }
    return removed > 0;
  }

  /** With no wheel moving, the load dies away. Call once a frame. */
  settle(dt: number): void { if (!this.cutting) this.load *= Math.exp(-dt / SMOOTH); this.cutting = false; }

  private range(): [number, number] { return [Math.max(0, Math.ceil(this.z / DZ - 0.5)), Math.min(N - 1, Math.floor((this.z + EDGE) / DZ - 0.5))]; }
  private engaged(): number {
    if (this.tool === 'groove') return Math.max(0, this.z - this.groove) * GROOVE_WIDTH;
    let area = 0;
    const [a, b] = this.range();
    for (let i = a; i <= b; i++) area += Math.max(0, this.radius[i] - this.x) * DZ;
    return area;
  }
  private cut(): void {
    const bad = this.load > LOAD.chatter;
    if (this.tool === 'groove') { this.groove = Math.max(this.groove, this.z); this.grooveRough = bad; return; }
    const [a, b] = this.range();
    for (let i = a; i <= b; i++) if (this.radius[i] > this.x) { this.radius[i] = this.x; this.rough[i] = bad ? 1 : 0; }
  }

  measure(): { od: number; hub: number; thickness: number; groove: number; finish: number } {
    let step = 0;
    while (step < N && this.radius[step] > 1.2) step++;
    // Calipers find the largest size across the surface. Slices beside the step are left out.
    const across = (from: number, to: number) => { let r = 0; for (let i = from; i < to; i++) r = Math.max(r, this.radius[i]); return 2 * r; };
    const marks = this.rough.reduce((n, r) => n + r, 0) / N;
    return { od: across(0, step), hub: across(Math.min(N - 1, step + 4), N), thickness: step * DZ, groove: this.groove, finish: 32 + 120 * marks + (this.grooveRough ? 80 : 0) };
  }
}
