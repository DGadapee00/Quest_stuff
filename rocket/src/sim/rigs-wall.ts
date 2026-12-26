/**
 * The four machines along the back wall of the machine shop: a cutting center that mills pockets, one that drills and
 * taps, a bridge mill that skims plates flat, and a table that measures by touch. Millimeters.
 * Cutting speeds are handbook-style and time is squeezed. The rest of the numbers are our estimates.
 */
import { Rig, clamp, flip, lever, spring, wheel, type Gauge } from './rig-base';
import type { Settings } from './shop/process';

const round = (v: number, digits: number) => Number(v.toFixed(digits));
const mean = (now: number, to: number, dt: number, lag: number) => now + (to - now) * Math.min(1, dt / lag);
const soon = (going: number, yes: boolean, dt: number) => (yes ? going + dt : Math.max(0, going - dt * 2));

/** A surface as a grid of numbers, for work whose shape changes as you watch. */
export class Grid {
  readonly v: Float32Array; version = 0;
  constructor(readonly nx: number, readonly nz: number, readonly wide: number, readonly deep: number) { this.v = new Float32Array(nx * nz); }
  x(i: number): number { return (i / (this.nx - 1) - 0.5) * this.wide; }
  z(j: number): number { return (j / (this.nz - 1) - 0.5) * this.deep; }
  /** Every spot under a round cutter. */
  under(x: number, z: number, r: number, f: (n: number, i: number, j: number) => void): void {
    const di = this.wide / (this.nx - 1), dj = this.deep / (this.nz - 1), i0 = Math.max(0, Math.ceil((x - r + this.wide / 2) / di)), i1 = Math.min(this.nx - 1, Math.floor((x + r + this.wide / 2) / di)), j0 = Math.max(0, Math.ceil((z - r + this.deep / 2) / dj)), j1 = Math.min(this.nz - 1, Math.floor((z + r + this.deep / 2) / dj));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if ((this.x(i) - x) ** 2 + (this.z(j) - z) ** 2 <= r * r) f(j * this.nx + i, i, j);
  }
  get cell(): number { return (this.wide / (this.nx - 1)) * (this.deep / (this.nz - 1)); }
}
/** Back and forth in lanes, there and back again. `s` is how far the tool has gone. */
export class Lanes {
  readonly long: number; constructor(readonly half: number, readonly lanes: number[]) { this.long = lanes.length * 2 * half + Math.abs(lanes[lanes.length - 1] - lanes[0]); }
  at(s: number): [x: number, z: number] {
    const lap = s % (2 * this.long); let d = lap <= this.long ? lap : 2 * this.long - lap; const { half, lanes } = this;
    for (let k = 0; k < lanes.length; k++) { const way = k % 2 ? -1 : 1; if (d <= 2 * half) return [way * (d - half), lanes[k]]; d -= 2 * half; const next = lanes[k + 1]; if (next === undefined) break; const gap = Math.abs(next - lanes[k]); if (d <= gap) return [way * half, lanes[k] + Math.sign(next - lanes[k]) * d]; d -= gap; }
    const last = lanes.length - 1; return [(last % 2 ? -1 : 1) * half, lanes[last]];
  }
}

/** A pocket milled in plate, to take weight out and leave a thin floor. */
export const POCKET = { wide: 176, deep: 88, r: 10, plate: 14.5 };
export class Pocket extends Rig {
  readonly name = 'Cutting center';
  readonly card = ['Shut the door, or the spindle will not turn. Coolant on: dry aluminum welds itself to the cutter.', 'Aluminum with this cutter: about 9,000 rpm. Then feed until each tooth takes near 0.10 mm.', 'Wind the tool down 3 to 4 mm at a time. It goes back and forth by itself while you feed.', 'Keep the load under 100 percent. Over that the cutter sings and leaves waves.', 'Stop at the depth on the card. What is left is the wall of a tank.'];
  readonly controls = [flip('door', 'Door shut'), wheel('rpm', 'Spindle', 0, 12000, 2000), flip('wet', 'Coolant'), wheel('deep', 'Tool depth', 0, POCKET.plate, 2), lever('feed', 'Feed')];
  /** How deep it is cut, everywhere. */ readonly floor = new Grid(121, 61, POCKET.wide, POCKET.deep); readonly lanes = new Lanes((POCKET.wide - 2 * POCKET.r) / 2, [-34, -17, 0, 17, 34]);
  gone = 0; load = 0; tooth = 0; private gum = 0; private sing = 0;
  get turning(): number { return this.on('door') ? this.at('rpm') : 0; }
  get tool(): [number, number] { return this.lanes.at(this.gone); }
  protected run(dt: number): void {
    const v = this.at('feed') * 90, n = this.turning, z = this.at('deep'), [x, y] = this.lanes.at((this.gone += v * dt)); let took = 0; this.tooth = mean(this.tooth, n > 100 ? (v * 60) / (n * 3) * 0.6 : 0, dt, 0.15);
    this.floor.under(x, y, POCKET.r + 0.2, (i) => { const d = z - this.floor.v[i]; if (d > 0.001) { took += d * this.floor.cell; if (n > 500) this.floor.v[i] = z; } });
    if (took > 0.5 && n <= 500) { if (v > 1) this.break('The cutter was dragged through the plate and snapped.', 'The pocket was fed with the spindle stopped.'); return; }
    if (took > 0) this.floor.version++; this.load = mean(this.load, (took / dt / 4600) * (this.tooth > 0.16 ? 1.5 : 1), dt, 0.35);
    this.sing = soon(this.sing, this.load > 1, dt); if (this.sing > 0.8) this.marks.add('chattered'); if (this.load > 2) this.break('A bang behind the glass. The cutter is in two pieces.', 'The cut was so heavy that the cutter broke and dug in.');
    if (took > 0 && !this.on('wet')) this.gum += dt; if (this.gum > 3) this.marks.add('welded'); if (z > 13.3 && took > 0) this.marks.add('thinfloor');
  }
  /** How much of the pocket is as deep as its deepest place. */
  private even(most: number): number { const f = this.floor; let on = 0, all = 0; if (most < 0.2) return 0; for (let j = 0; j < f.nz; j++) for (let i = 0; i < f.nx; i++) { const ax = Math.abs(f.x(i)), az = Math.abs(f.z(j)); if (ax > POCKET.wide / 2 - 5 || az > POCKET.deep / 2 - 5) continue; all++; if (f.v[j * f.nx + i] > most - 0.06) on++; } return on / all; }
  get depth(): number { return this.known().depth; } get level(): number { return this.known().level; }
  private last = { version: -1, depth: 0, level: 0 };
  private known(): { depth: number; level: number } { const f = this.floor; if (this.last.version !== f.version) { let m = 0; for (const v of f.v) m = Math.max(m, v); this.last = { version: f.version, depth: m, level: this.even(m) }; } return this.last; }
  gauges(): Gauge[] { return [{ label: 'Spindle', value: this.turning, unit: 'rpm', max: 12000, digits: 0 }, { label: 'Each tooth takes', value: this.tooth, unit: 'mm', max: 0.25, digits: 3 }, { label: 'Load', value: this.load * 100, unit: '%', max: 200, digits: 0 }, { label: 'Pocket depth', value: this.depth, unit: 'mm', max: POCKET.plate, digits: 1 }, { label: 'Floor at that depth', value: this.level * 100, unit: '%', max: 100, digits: 0 }]; }
  stuck(): string | false { return this.depth < 1 ? 'Nothing has been cut.' : this.level < 0.97 ? 'The floor is not all at one depth.' : this.turning > 50 ? 'It is still turning.' : this.on('door') ? 'The door is shut.' : false; }
  protected did(): Settings { return { deep: round(this.depth, 1) }; }
  protected saw(): string { return `A pocket ${this.depth.toFixed(1)} mm deep, with ${(POCKET.plate - this.depth).toFixed(1)} mm of floor left.`; }
}

/** Four holes drilled in plate, then threaded. */
export const HOLES = { count: 4, thick: 20, through: 22, thread: 18, pitch: 1.25, clear: -8 };
export class Tapper extends Rig {
  readonly name = 'Column drill';
  readonly card = ['Coolant on. Drill at about 1,400 rpm.', 'Push the quill down. Chips pack in the hole behind the drill. Before they reach 70 percent, let go and it comes up to clear them.', 'It moves to the next hole by itself once one is through.', 'With all four drilled, put the tap in and slow down to about 240 rpm.', 'A tap must go down exactly one thread for each turn. Hold the quill where the match reads 100 percent.'];
  readonly controls = [flip('tap', 'Tap in'), wheel('rpm', 'Spindle', 0, 1500, 300), flip('wet', 'Coolant'), spring('down', 'Quill')];
  readonly holes = Array.from({ length: HOLES.count }, () => ({ deep: 0, thread: 0 })); /** Which one the tool is over. */ hole = 0; /** The tip, below the face of the plate. */ tip = HOLES.clear; pack = 0; match = 100; private off = 0; private lean = 0; private hot = 0; cutting = false;
  protected run(dt: number): void {
    const tap = this.on('tap'), h = this.holes[this.hole], rpm = this.at('rpm'), push = this.at('down'), done = tap ? h.thread : h.deep, end = tap ? HOLES.thread : HOLES.through; this.cutting = false;
    if (push < 0.02) {
      if (this.tip > HOLES.clear) this.tip = Math.max(HOLES.clear, this.tip - (tap && this.tip > 0 ? 14 : 45) * dt); if (this.tip < h.deep - 7 || this.tip < 0) this.pack = Math.max(0, this.pack - dt * 4); this.off = 0; this.match = mean(this.match, 100, dt, 0.2); this.lean = 0;
      if (this.tip < 0 && done >= end - 0.01) { const next = this.holes.findIndex((q) => (tap ? q.thread : q.deep) < end - 0.01); if (next >= 0) this.hole = next; } return;
    }
    if (tap && h.deep < HOLES.through - 0.01 && this.tip >= 0) { this.break('The tap hit solid plate and snapped off in it.', 'A tap was pushed into a place with no hole.'); return; }
    if (this.tip < done - 0.05) { this.tip = Math.min(done, this.tip + push * 40 * dt); return; } if (this.tip >= end) return;
    if (rpm < 60) { this.lean += push * dt; if (this.lean > 1) this.break('The tool bent, then snapped. It was never turning.', 'The quill was pushed down with the spindle stopped.'); return; }
    this.cutting = true;
    if (tap) {
      const v = push * 10; this.match = mean(this.match, (v / ((rpm / 60) * HOLES.pitch)) * 100, dt, 0.3); this.tip = h.thread = Math.min(end, this.tip + v * dt); this.off = soon(this.off, Math.abs(this.match - 100) > 14, dt); if (this.off > 0.5) this.marks.add('stripped'); if (this.off > 0.5 && (this.match > 190 || !this.on('wet') && this.match > 130)) this.break('It squealed and stopped. The tap is broken off in the hole.', 'The tap was driven far faster than its thread.');
    } else {
      const v = push * 4 * Math.min(1.3, rpm / 1400); this.tip = h.deep = Math.min(end, this.tip + v * dt); this.pack += v * dt * (0.03 + 0.005 * h.deep) * (this.on('wet') ? 1 : 2); if (this.pack > 0.8) this.marks.add('scored'); if (this.pack > 1.2) this.break('The drill locked in its own chips and broke.', 'The drill was never lifted to clear its chips.'); if (!this.on('wet')) { this.hot += dt; if (this.hot > 6) this.marks.add('burntlip'); }
    }
  }
  get drilled(): number { return this.holes.filter((h) => h.deep >= HOLES.through - 0.01).length; } get threaded(): number { return this.holes.filter((h) => h.thread >= HOLES.thread - 0.01).length; }
  gauges(): Gauge[] { return [{ label: 'Drilled', value: this.drilled, unit: 'of 4', max: 4, digits: 0 }, { label: 'Threaded', value: this.threaded, unit: 'of 4', max: 4, digits: 0 }, { label: 'Tip, below the face', value: this.tip, unit: 'mm', min: HOLES.clear, max: HOLES.through, digits: 1 }, { label: 'Chips in the hole', value: this.pack * 100, unit: '%', max: 120, digits: 0 }, { label: 'Thread match', value: this.on('tap') ? this.match : 0, unit: '%', max: 200, digits: 0 }]; }
  stuck(): string | false { return this.drilled < 4 ? 'Not all the holes are through.' : this.threaded < 4 ? 'Not all the holes are threaded.' : this.tip > HOLES.clear ? 'The tool is still in the hole.' : this.at('rpm') > 20 ? 'It is still turning.' : false; }
  protected did(): Settings { return {}; }
  protected saw(): string { return this.marks.has('stripped') ? 'Four holes. The thread gauge wobbles in at least one.' : 'Four holes. The thread gauge goes in, and the no-go gauge does not.'; }
}

/** A plate that is never flat to begin with, skimmed under a wide cutter. */
export const PLATE = { wide: 1400, deep: 500, r: 100, rough: 42 };
export class Bridge extends Rig {
  readonly name = 'Bridge mill';
  readonly card = ['Clamp between 30 and 50 percent. Too little and the plate slides. Too much and it is pulled flat, then springs back bowed when you let go.', 'Spindle near 1,200 rpm. Wind the cutter down until it just marks the high spot.', 'Feed, and take about 0.5 mm off at each pass. It sweeps up and down the plate by itself.', 'Go on until no old skin is left, and the height is what the card asks for.', 'Make the last pass light, and feed under 45 percent. A fast one leaves ridges.'];
  readonly controls = [lever('clamp', 'Clamps'), wheel('rpm', 'Spindle', 0, 2000, 400), wheel('down', 'Cutter down', 0, 7, 1), lever('feed', 'Feed')];
  private readonly bow = 0.5 + 0.5 * this.luck(971); private readonly tilt = (this.luck(972) - 0.5) * 0.5;
  /** Height of the top face over the table with the clamps off, and whether the old skin is gone. */ readonly top = new Grid(141, 51, PLATE.wide, PLATE.deep); readonly bare = new Uint8Array(141 * 51); private readonly ridge = new Float32Array(141 * 51);
  readonly lanes = new Lanes(PLATE.wide / 2 + 60, [-165, 0, 165]); gone = 0; load = 0; private sing = 0; private pulled = 0; /** How far it has slid. */ slid = 0;
  constructor(...a: ConstructorParameters<typeof Rig>) { super(...a); const t = this.top; for (let j = 0; j < t.nz; j++) for (let i = 0; i < t.nx; i++) t.v[j * t.nx + i] = PLATE.rough - 0.35 + this.bend(t.x(i)) + this.tilt * (t.z(j) / PLATE.deep) + 0.05 * Math.sin(i * 0.95 + j * 1.35); }
  private bend(x: number): number { return this.bow * (1 - (x / (PLATE.wide / 2)) ** 2); }
  /** How much the clamps have pulled the bow out of it, right now. */
  get drawn(): number { return clamp((this.at('clamp') - 0.55) / 0.4, 0, 1); }
  /** The top face as it lies under the cutter. */ height(n: number, i: number): number { return this.top.v[n] - this.bend(this.top.x(i)) * this.drawn; }
  get cutter(): number { return 45 - this.at('down'); } get tool(): [number, number] { return this.lanes.at(this.gone); }
  protected run(dt: number): void {
    const v = this.at('feed') * 420, n = this.at('rpm'), h = this.cutter, [x, z] = this.lanes.at((this.gone += v * dt)); let took = 0; const hits: [number, number][] = [];
    this.top.under(x, z, PLATE.r, (k, i) => { const d = this.height(k, i) - h; if (d > 0.002) { took += d * this.top.cell; hits.push([k, i]); } });
    if (took > 400 && n < 200) { if (v > 5) this.break('The cutter caught the plate and tore a tooth out.', 'The plate was fed into a cutter that was not turning.'); return; } if (n < 200) { this.load = mean(this.load, 0, dt, 0.3); return; }
    if (took > 0) { this.top.version++; if (this.at('clamp') < 0.2) { this.slid += dt * 30; if (this.slid > 25) this.break('The plate slid out from under its clamps and hit the column.', 'The plate was cut with the clamps hardly tight.'); } }
    for (const [k, i] of hits) { this.top.v[k] = h + this.bend(this.top.x(i)) * this.drawn; this.bare[k] = 1; this.ridge[k] = this.at('feed'); this.pulled = Math.max(this.pulled, this.drawn); }
    this.load = mean(this.load, (took / dt / 62000) * Math.max(0.7, 1200 / n), dt, 0.35); this.sing = soon(this.sing, this.load > 1, dt); if (this.sing > 0.8) this.marks.add('chattered'); if (this.load > 2.2) this.break('The whole bridge shook. Three teeth are gone from the cutter.', 'The cut was far too deep for one pass.');
  }
  get skin(): number { let k = 0; for (const b of this.bare) k += b ? 0 : 1; return k / this.bare.length; }
  /** High to low over the face, once it is let go. */ get flat(): number { let lo = 1e9, hi = -1e9; for (const v of this.top.v) { lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo; }
  get lowest(): number { let lo = 1e9; for (const v of this.top.v) lo = Math.min(lo, v); return lo; }
  /** The same, as it lies now, clamps and all. */ get lies(): number { const t = this.top; let lo = 1e9, hi = -1e9; for (let n = 0; n < t.v.length; n++) { const h = this.height(n, n % t.nx); lo = Math.min(lo, h); hi = Math.max(hi, h); } return hi - lo; }
  gauges(): Gauge[] { return [{ label: 'Cutter over the table', value: this.cutter, unit: 'mm', min: 38, max: 45, digits: 2 }, { label: 'Load', value: this.load * 100, unit: '%', max: 200, digits: 0 }, { label: 'Old skin left', value: this.skin * 100, unit: '%', max: 100, digits: 0 }, { label: 'Lowest place', value: this.lowest, unit: 'mm', min: 38, max: 45, digits: 2 }, { label: this.at('clamp') > 0.05 ? 'High to low, clamped' : 'High to low, let go', value: this.lies, unit: 'mm', max: 1.5, digits: 2 }]; }
  stuck(): string | false { return this.skin > 0.002 ? 'There is still old skin on it.' : this.at('rpm') > 20 ? 'It is still turning.' : this.at('clamp') > 0.05 ? 'It is still clamped.' : false; }
  protected did(): Settings { const want = Number(this.plan.tall ?? 40); if (this.lowest < want - 0.25) this.marks.add('underthick'); if (this.lowest > want + 0.25) this.marks.add('overthick'); if (this.flat > 0.2) this.marks.add(this.pulled > 0.1 ? 'sprangback' : 'stepped'); let fast = 0; for (const r of this.ridge) fast += r > 0.5 ? 1 : 0; if (fast > this.ridge.length * 0.08) this.marks.add('ridged'); return { tall: round(this.lowest, 2) }; }
  protected saw(): string { return `${this.lowest.toFixed(2)} mm thick, and flat within ${this.flat.toFixed(2)} mm.`; }
}

/** A bore measured by touching its wall. The machine finds the circle; you decide what it means. */
export const BORE = { dia: 100, tol: 0.05, ball: 2 };
export class Gauger extends Rig {
  readonly name = 'Measuring table';
  readonly card = ['Set the probe on the check ball first. Until then it does not know how big its own tip is.', 'Drive it to the wall of the bore with the two sticks. It backs off by itself when it touches.', 'Touch gently: under 4 mm a second. A hard touch bends the stylus and reads wrong.', 'Take at least five touches, spread all the way round.', `The bore must be ${BORE.dia} mm, give or take ${BORE.tol}. If it is not, hang the reject tag on it.`];
  readonly controls = [flip('ball', 'Check ball'), spring('x', 'Left and right', -1, 1), spring('y', 'Near and far', -1, 1), flip('tag', 'Reject tag')];
  private readonly error = [0.012, -0.028, 0.11, 0.02, -0.12, -0.01, 0.16][Math.floor(this.luck(961) * 7)]; readonly middle: [number, number] = [(this.luck(962) - 0.5) * 5, (this.luck(963) - 0.5) * 5];
  /** The tip of the probe from the middle of the table, and how it is moving. */ at_: [number, number] = [0, 0]; speed = 0; readonly points: { x: number; y: number; a: number }[] = []; /** Seconds since the last touch, for the lamp on the probe. */ lit = 9; ready = false; private back = 0; private zero = 0; private held = false;
  get radius(): number { return (BORE.dia + this.error) / 2; } get good(): boolean { return Math.abs(this.error) <= BORE.tol; }
  protected run(dt: number): void {
    this.lit += dt; if (this.on('ball')) { this.zero += dt; this.speed = 0; if (this.zero > 1.5 && !this.ready) { this.ready = true; this.lit = 0; } this.at_ = [mean(this.at_[0], 0, dt, 0.2), mean(this.at_[1], 0, dt, 0.2)]; return; } this.zero = 0;
    const [cx, cy] = this.middle; let [x, y] = this.at_;
    if (this.back > 0) { this.back -= dt; const dx = cx - x, dy = cy - y, l = Math.hypot(dx, dy) || 1; this.at_ = [x + (dx / l) * 14 * dt, y + (dy / l) * 14 * dt]; this.speed = 0; return; }
    const push = (id: string) => { const v = this.at(id); return Math.sign(v) * v * v * 32; }, vx = push('x'), vy = -push('y'), v = Math.hypot(vx, vy); if (this.held) { if (v < 0.2) this.held = false; this.speed = 0; return; } this.speed = v; x += vx * dt; y += vy * dt;
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy), reach = this.radius - BORE.ball; if (d < reach) { this.at_ = [x, y]; return; }
    if (v > 22) { this.break('The stylus hit the wall and snapped. The ruby is somewhere on the floor.', 'The probe was driven into the wall at full speed.'); return; } if (v > 6) this.marks.add('struck');
    const a = Math.atan2(dy, dx), read = this.radius + v * 0.003 + (this.ready ? 0 : 0.09) + (this.luck(980 + this.points.length) - 0.5) * 0.004; this.at_ = [cx + Math.cos(a) * reach, cy + Math.sin(a) * reach]; if (this.points.length < 16) this.points.push({ x: cx + Math.cos(a) * read, y: cy + Math.sin(a) * read, a }); if (!this.ready) this.marks.add('unchecked'); this.back = 0.35; this.held = true; this.lit = 0;
  }
  /** The circle that fits the touches best. */
  get fit(): { x: number; y: number; r: number; round: number } | null {
    const p = this.points, n = p.length; if (n < 3) return null; const mx = p.reduce((s, q) => s + q.x, 0) / n, my = p.reduce((s, q) => s + q.y, 0) / n; let uu = 0, vv = 0, uv = 0, a = 0, b = 0; for (const q of p) { const u = q.x - mx, v = q.y - my, w = u * u + v * v; uu += u * u; vv += v * v; uv += u * v; a += u * w; b += v * w; }
    const det = uu * vv - uv * uv; if (Math.abs(det) < 1) return null; const x = (a * vv - b * uv) / (2 * det), y = (b * uu - a * uv) / (2 * det), r = Math.sqrt(x * x + y * y + (uu + vv) / n), off = p.map((q) => Math.hypot(q.x - mx - x, q.y - my - y) - r); return { x: x + mx, y: y + my, r, round: Math.max(...off) - Math.min(...off) };
  }
  /** The widest stretch of wall nobody has touched, in degrees. */
  get gap(): number { const a = this.points.map((p) => p.a).sort((p, q) => p - q); if (a.length < 2) return 360; return (Math.max(...a.map((v, i) => (i ? v - a[i - 1] : v - a[a.length - 1] + Math.PI * 2))) * 180) / Math.PI; }
  gauges(): Gauge[] { const f = this.fit; return [{ label: 'Touches', value: this.points.length, unit: '', max: 16, digits: 0 }, { label: 'Probe speed', value: this.speed, unit: 'mm/s', max: 32, digits: 1 }, { label: 'Bore', value: f ? f.r * 2 : 0, unit: 'mm', min: 99.7, max: 100.3, digits: 3 }, { label: 'Out of round', value: f?.round ?? 0, unit: 'mm', max: 0.1, digits: 3 }, { label: 'Widest stretch not touched', value: this.gap, unit: '°', max: 360, digits: 0 }]; }
  stuck(): string | false { return this.points.length < 5 ? 'Fewer than five touches.' : this.on('ball') ? 'The probe is still on the check ball.' : false; }
  protected did(): Settings { if (this.gap > 130) this.marks.add('bunched'); if (this.on('tag') === this.good) this.marks.add('wrongcall'); return {}; }
  protected saw(): string { return `You measured ${(2 * (this.fit?.r ?? 0)).toFixed(3)} mm and ${this.on('tag') ? 'rejected' : 'passed'} it. It is ${(2 * this.radius).toFixed(3)} mm.`; }
}
export const TOLD_WALL: Record<string, [head: string, why: string]> = {
  chattered: ['The face is covered in waves', 'The load was over 100 percent for too long. Take less depth, or feed slower.'], welded: ['Metal has welded itself to the cutter', 'Aluminum was cut without coolant. It tears the wall after that.'], thinfloor: ['The floor is too thin', 'It went well past the depth on the card. That wall holds pressure.'],
  scored: ['The holes are scored', 'Chips packed over 80 percent. Lift the drill sooner to clear them.'], burntlip: ['The drill has lost its edge', 'It was drilled dry. Aluminum stuck to the lip and tore it.'], stripped: ['A thread is torn', 'The quill did not keep to one thread for each turn. Hold the match near 100 percent.'],
  underthick: ['The plate is too thin', 'More than 0.25 mm under. It cannot be put back.'], overthick: ['The plate is still too thick', 'More than 0.25 mm over what the card asks. Take one more light pass.'], sprangback: ['It sprang back bowed', 'The clamps pulled it flat while it was cut. Let go, and the bow came back into the top face.'], stepped: ['There are steps in the face', 'The last pass did not go over the whole plate.'], ridged: ['The face is ridged', 'The last pass was fed at over 50 percent. Slow down for the finish.'],
  unchecked: ['The numbers are wrong by the size of the tip', 'The probe was never set on the check ball before you measured.'], struck: ['The probe was driven in too hard', 'Over 6 mm a second. The stylus bends before it trips, so the bore reads big.'], bunched: ['The touches are all on one side', 'A circle cannot be found from one piece of its edge. Leave no stretch over 130 degrees.'], wrongcall: ['You made the wrong call', `The limit is ${BORE.dia} mm, give or take ${BORE.tol}. Compare the bore with that before you tag it, or let it through.`],
};
