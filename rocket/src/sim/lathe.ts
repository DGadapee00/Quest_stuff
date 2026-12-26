/** Aluminum. Surface speeds in feet a minute, from the usual carbide insert charts. The wear and heat rates are our own estimates. */
export const SPEEDS = [500, 1000, 1600, 2200];
const SLOW = 500, FAST = 1800, ROOM = 70, GROWS = 13e-6; // inches for each inch and °F
const FORCED = 0.03; // how far the wheel can be forced before the insert goes
const NOSE = 0.031; // corner radius of the insert
const BENDS = 0.08; // how far the tool is pushed off the work, inches for each in² a second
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
  private grooveRough = 0;
  groove = 0;
  tool: Tool = 'turn';
  x = PRESETS.od.x;
  z = PRESETS.od.z;
  running = false;
  load = 0;
  private cutting = false;
  private pitch = 0;
  broken = false;
  touched = false; /** How hard the tool has been wound against a part that is not turning, in inches. */ jam = 0;
  rpm = 1000;
  coolant = false;
  /** Of the part, °F. A warm part is a bigger part. */
  temp = ROOM;
  /** Of the insert, 0 to 1. */
  wear = 0;
  /** How far the blank sits off the spindle's middle, in the part's own directions, and how far round the spindle has been turned by hand. */
  off = { x: 0, y: 0 }; spin = 0;
  /** What the readout says, less where the tool really is. Nobody knows it until something is measured. */
  private readonly lies = { x: 0, z: 0 };
  /** Goes up when the shape changes, so the view knows to redraw. */
  version = 0;

  /** Without `luck`, everything is perfectly set up already. */
  constructor(private readonly luck?: () => number) { this.reset(); }

  reset(): void {
    for (let i = 0; i < N; i++) this.radius[i] = (this.zAt(i) < BLANK.thickness ? BLANK.od : BLANK.hub) / 2;
    this.rough.fill(0); this.grooveRough = 0; this.groove = 0; this.touched = false; this.running = false; this.version++; this.temp = ROOM; this.coolant = false; this.rpm = 1000; this.spin = 0;
    if (this.luck) { const r = 0.004 + 0.006 * this.luck(), a = this.luck() * 6.283; this.off = { x: r * Math.cos(a), y: r * Math.sin(a) }; } else this.off = { x: 0, y: 0 };
    this.go('od'); this.fit();
  }
  zAt(i: number): number { return (i + 0.5) * DZ; }

  /** Jump clear of the work to a starting point. The same tool keeps its zero. A broken insert is replaced. */
  go(preset: Preset): void { const p = PRESETS[preset], other = p.tool !== this.tool || this.broken; this.tool = p.tool; this.x = p.x; this.z = p.z; this.load = 0; this.jam = 0; if (other) this.fit(); }
  /** A new insert never sits quite where the old one did, so the readout has to be set again. */
  fit(): void { this.broken = false; this.wear = 0; if (this.luck) { this.lies.x = (this.luck() - 0.5) * 0.036; this.lies.z = (this.luck() - 0.5) * 0.024; } }

  /** What the readout shows. */
  get dial(): { x: number; z: number } { return { x: this.x + this.lies.x, z: this.z + this.lies.z }; }
  private get swell(): number { return 1 + GROWS * (this.temp - ROOM); }
  /** Feet of metal past the tool each minute. */
  get speed(): number { return (Math.PI * 2 * this.x * this.rpm) / 12; }
  /** The indicator on the rim, in inches. It rises and falls as the spindle is turned by hand. */
  get needle(): number { return this.off.x * Math.cos(this.spin) + this.off.y * Math.sin(this.spin); }
  /** Off the middle of the bore, in inches. The needle swings twice this. */
  get eccentric(): number { return Math.hypot(this.off.x, this.off.y); }
  /** Hit the rim under the indicator with a soft hammer. */
  tap(hard: boolean): boolean { if (this.running || this.touched) return false; const d = hard ? 0.003 : 0.0005; this.off.x -= d * Math.cos(this.spin); this.off.y -= d * Math.sin(this.spin); return true; }
  /** Which ways the tool is resting on metal it has cut or touched, so that measuring the part says where the tool is. */
  rests(): { x: boolean; z: boolean } {
    if (this.broken) return { x: false, z: false };
    if (this.tool === 'groove') return { x: false, z: this.groove > 0 && Math.abs(this.groove - this.z) < 5e-4 };
    const [a, b] = this.range(), near = (i: number) => Math.abs(this.radius[i] * this.swell - this.x) < 0.0015; let x = false; for (let i = a; i <= b; i++) x ||= near(i);
    return { x, z: a > 0 && a < N && this.radius[a - 1] * this.swell > this.x + 0.02 && (this.radius[a] < this.x + 0.02) && Math.abs(this.z - a * DZ) < DZ };
  }
  /** Measure the part where the tool rests and set the readout by it. Good to a few ten-thousandths. */
  tell(): '' | 'x' | 'z' | 'both' {
    const r = this.rests(), hand = () => (this.luck ? (this.luck() - 0.5) * 0.0006 : 0); if (r.x) this.lies.x = hand(); if (r.z) this.lies.z = hand(); return r.x && r.z ? 'both' : r.x ? 'x' : r.z ? 'z' : '';
  }

  /** Move the tool by dx, dz over dt seconds. Returns true if it cut. */
  move(dx: number, dz: number, dt: number): boolean {
    if (dt <= 0) return false;
    // Sweep in steps no longer than half an insert, so a fast hand cannot jump over metal.
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / (EDGE / 2)));
    let removed = 0; this.pitch = (Math.max(Math.abs(dx), Math.abs(dz)) / dt) * 60 / this.rpm;
    const whole = !this.broken; for (let s = 0; s < steps && this.broken !== whole; s++) {
      const [x, z] = [this.x, this.z];
      this.z = Math.max(-0.1, Math.min(1.1, this.z + dz / steps));
      if (this.tool === 'turn') this.x = Math.max(0.76, Math.min(2.2, this.x + dx / steps));
      const bite = this.engaged();
      // Against a part that is not turning, or with nothing left to cut with, the slide just stops. Lean on it and the insert snaps.
      if (bite > 0 && (!this.running || !whole)) { this.x = x; this.z = z; if (whole && (this.jam += Math.max(Math.abs(dx), Math.abs(dz)) / steps) > FORCED) this.broken = true; break; }
      this.jam = 0;
      if (bite > 0) { removed += bite; this.cut(); }
    }
    const k = 1 - Math.exp(-dt / SMOOTH);
    this.load += (removed / dt - this.load) * k;
    if (this.load > LOAD.breaks) this.broken = true;
    this.cutting = true;
    this.wear = Math.min(1, this.wear + removed * 1.6 * (this.speed > FAST ? 8 : 1) * (this.coolant ? 1 : 2)); this.temp += removed * (this.coolant ? 200 : 1500);
    if (removed > 0) { this.touched = true; this.version++; }
    return removed > 0;
  }

  /** What the tool is doing, for someone who cannot see a few thousandths of an inch. */
  get state(): 'broken' | 'jammed' | 'still' | 'cutting' | 'clear' | 'touching' {
    if (this.broken) return 'broken'; if (this.jam > 0) return 'jammed'; if (!this.running) return 'still'; if (this.load > 2e-4) return 'cutting'; const r = this.rests(); return r.x || r.z ? 'touching' : 'clear';
  }
  /** With no wheel moving, the load dies away. Call once a frame. */
  settle(dt: number): void { this.temp += (ROOM - this.temp) * (1 - Math.exp(-dt / (this.coolant ? 8 : 90))); if (!this.cutting) this.load *= Math.exp(-dt / SMOOTH); this.cutting = false; }

  private range(): [number, number] { return [Math.max(0, Math.ceil(this.z / DZ - 0.5)), Math.min(N - 1, Math.floor((this.z + EDGE) / DZ - 0.5))]; }
  /** The work pushes the tool away, so a heavy cut leaves the part big. A dull tool is pushed further. A second pass at the same setting takes it off. */
  private get push(): number { return BENDS * Math.min(LOAD.breaks, this.load) * (1 + 2 * this.wear); }
  /** Microinches over a clean cut. */
  private mark(): number {
    const built = this.speed < SLOW * (this.coolant ? 0.75 : 1) ? 60 + 60 * (1 - this.speed / SLOW) : 0; // aluminum welds itself to a slow tool
    return (this.load * (1 + 60 * this.eccentric) > LOAD.chatter ? 120 : 0) + built + Math.max(0, this.wear - 0.6) * 200 + (this.tool === 'turn' ? Math.max(0, (this.pitch ** 2 / (32 * NOSE)) * 1e6 - 32) : 0);
  }
  private engaged(): number {
    if (this.tool === 'groove') return Math.max(0, this.z - this.groove) * GROOVE_WIDTH;
    let area = 0;
    const [a, b] = this.range();
    const least = this.x + this.push + 1e-6, hot = this.swell; for (let i = a; i <= b; i++) { const r = this.radius[i] * hot; if (r > least) area += (r - this.x) * DZ; }
    return area;
  }
  private cut(): void {
    const mark = this.mark(), least = this.x + this.push, hot = this.swell;
    if (this.tool === 'groove') { this.groove = Math.max(this.groove, this.z); this.grooveRough = Math.min(150, mark); return; }
    const [a, b] = this.range();
    for (let i = a; i <= b; i++) if (this.radius[i] * hot > least + 1e-6) { this.radius[i] = least / hot; this.rough[i] = Math.min(255, mark); }
  }

  /** Calipers on the part as it is now, warm or not. */
  calipers(): ReturnType<Lathe['measure']> { const m = this.measure(), k = this.swell; return { ...m, od: m.od * k, hub: m.hub * k, thickness: m.thickness * k }; }
  /** Cold, as inspection will see it. */
  measure(): { od: number; hub: number; thickness: number; groove: number; finish: number } {
    let step = 0;
    while (step < N && this.radius[step] > 1.2) step++;
    // Calipers find the largest size across the surface. Slices beside the step are left out.
    const across = (from: number, to: number) => { let r = 0; for (let i = from; i < to; i++) r = Math.max(r, this.radius[i]); return 2 * r; };
    const marks = this.rough.reduce((n, r) => n + r, 0) / N;
    // The groove is what the seal sits on, so it counts for more.
    return { od: across(0, step), hub: across(Math.min(N - 1, step + 4), N), thickness: step * DZ, groove: this.groove, finish: 32 + marks + this.grooveRough * 0.67 };
  }
}
