import { JOINTS, PARTS, SECONDS_PER_HOUR, inTolerance, part, type Department, type Feature, type PartId } from './catalog';
import { BOLTS, TORQUE, openSeal, type Seal } from './joint';
import { ABORT, CONTRACT, MEND, PAD_REPAIR, REHEARSAL, SCRUB, fee, isTest, openBooks, type Books, type Column } from './money';
import { COPIES, FIRST, INTO_ENGINE, RECIPES, isRecipe, keep } from './shop';
import { CREW_FEE, MOVED, RIDES, SET, moveFaults } from './haul';
import { markFaults } from './rigs';
import { gate, openOffice, settle, theirs, type Office } from './office';
import { workTeam } from './specialists';
import { nextEng, openEng, type Eng } from './eng';
import { catchUp, nextDev, openDev, type Dev } from './dev';
import { nextCampaign, openCampaign, type Campaign, type Outcome, type TestId, TEARDOWN } from './stand';
import { openCase, seekHelp, type Case } from './inquiry';
import type { Go } from './countdown';
import type { Flight } from './flight';
import { FEE, sample, type Reading, type Test } from './shop/lab';
import { bill, mission, refusal } from './space/missions';
import { deal, slipOf, type Deal, type Slip } from './space/voyage';
import { newArticle, perform, type Article, type Fault, type Hand, type RecipeId, type Result, type Settings } from './shop/process';

/**
 * todo → making → inspect → ready → installing → installed, with a rework loop back from inspect.
 * Nothing moves past `inspect` without the player: robots build, the chief engineer signs.
 */
export type Status = 'todo' | 'making' | 'inspect' | 'rework' | 'ready' | 'installing' | 'installed';
export type Order = Department | 'assembly' | PartId;
export interface PartState { id: PartId; status: Status; maker: string; measured: Record<string, number>; waived: boolean; history: string[]; /** Design numbers the next part needs. */ carry?: Record<string, number>; /** What is wrong with it that nobody has seen. Never shown until it breaks. */ faults?: Fault[] }
/** How you made it, mistakes and all. The crew copies this. */
export interface Lesson { measured: Record<string, number>; faults: Fault[]; carry: Record<string, number> }
export interface Job { part: PartId; kind: 'make' | 'rework' | 'install'; t: number; total: number }
export interface Robot { id: string; name: string; order: Order | null; job: Job | null }
export interface ProgramState { /** The last failure, and what is known about it. */ inquiry?: Case | null; office: Office; stand: Campaign; eng: Eng; dev: Dev; seed: number; parts: Record<PartId, PartState>; robots: Robot[]; bolts: number[]; /** Under the flange. */ seal: Seal; flights: number; onPad: boolean; /** Finished parts that are waiting beside the rocket. */ moved: Partial<Record<PartId, true>>; work: Partial<Record<RecipeId, Article>>; taught: Partial<Record<RecipeId, Lesson>>; books: Books; /** What the test lab has found, newest last. */ lab: Reading[]; /** What this rocket is for. Nothing signed means the 150 kg satellite. */ deal: Deal | null; /** Sizes of a flange that is off the lathe and still needs its holes. */ turned: Record<string, number> | null; /** Missions flown and paid for. */ done: string[] }

export const YOU = 'You';
const INSTALL_SECONDS = 8;

export function freshState(seed: number): ProgramState {
  return {
    office: openOffice(), stand: openCampaign(), eng: openEng(seed), dev: openDev(seed), seed, bolts: Array(BOLTS).fill(0), seal: openSeal(), flights: 0, onPad: false, moved: {}, work: {}, taught: {}, books: openBooks(), lab: [], deal: null, done: [], turned: null,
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
  canInstall(id: PartId): boolean { return !this.state.onPad && !part(id).sub && this.get(id).status === 'ready' && part(id).needs.every((n) => this.installed(n)); }
  installed(id: PartId): boolean { return this.get(id).status === 'installed'; }
  nextInstall(): PartId | undefined { return PARTS.find((p) => this.canInstall(p.id))?.id; }
  /** Out of money. Nobody works for free. */
  get broke(): boolean { return this.state.books.cash < 0; }
  /** Loaded, counted down and drained. Clean, and it is ready to fly. What was hurt is put right, for money. */
  rehearsed(wrong: number, damage: number): void { this.pay(REHEARSAL + damage * MEND, 'test'); if (!wrong) this.state.dev.wet = true; }
  pay(k: number, column: Column): void { this.state.books.cash -= k; this.state.books[column] += k; }
  /** Break a sample in the lab. */
  tryOut(name: string, test: Test): Reading | null { if (this.broke) return null; this.pay(FEE[test], 'test'); const r = sample(name, test); this.state.lab.push(r); if (this.state.lab.length > 60) this.state.lab.shift(); return r; }
  complete(): boolean { return PARTS.every((p) => p.sub || this.installed(p.id)); }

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
    if (theirs(this.state.office, id)) return false;
    const p = this.get(id);
    if (p.status === 'making' && p.maker === YOU) return true;
    if (p.status !== 'todo' && p.status !== 'rework') return false;
    p.status = 'making'; p.maker = YOU; p.waived = false;
    return true;
  }
  /** Hand in a part made by hand. It goes to inspection like any other. */
  submit(id: PartId, measured: Record<string, number>): boolean {
    if (!this.claim(id)) return false;
    if (id === 'loxFlange' || id === 'computer') this.state.office.ledger[id] = {}; this.pay(part(id).price, 'build'); this.finish(id, YOU, measured, 'Made');
    return true;
  }
  release(id: PartId): void { const p = this.get(id); if (p.status === 'making' && p.maker === YOU) { p.status = 'todo'; p.maker = ''; } }

  // ---- step-by-step work ----
  /** What has to be made and accepted before this can be started, or undefined if nothing is in the way. */
  waitingFor(id: PartId): RecipeId | undefined { return FIRST[id]?.find((n) => this.get(n).status !== 'ready'); }
  /** The crew only makes these parts after you have made one. The nine stage 1 engines copy the stage 2 engine, and the stage 2 tanks the stage 1 tanks. */
  private lesson(id: PartId): Lesson | undefined { const from = COPIES[id] ?? id; return isRecipe(from) ? this.state.taught[from] : undefined; }
  needsLesson(id: PartId): boolean { return (isRecipe(id) || !!COPIES[id]) && !this.lesson(id); }

  /** Do one step on the part you are making. Starts the part if there is none on the bench. */
  step(id: RecipeId, op: string, set: Settings, hand?: Hand): Result | null {
    if (this.broke || this.held(id) || this.waitingFor(id) || !this.claim(id)) return null;
    const { work } = this.state, from = Object.assign({}, ...(FIRST[id] ?? []).map((n) => this.kept(n)));
    if (!work[id]) this.pay(part(id).price, 'build');
    const a = work[id] ??= newArticle(id, Math.floor(this.random() * 2 ** 31), from);
    if (!a.scrapped) this.pay(fee(op), isTest(op) ? 'test' : 'build');
    const r = perform(RECIPES[id], a, op, set, hand, this.inherited(id));
    this.record(id, op, r.saw);
    if (r.destroys) for (const n of FIRST[id] ?? []) { const p = this.get(n); p.status = 'todo'; p.maker = ''; p.measured = {}; p.faults = []; delete work[n]; p.history.push('Destroyed on the test stand'); }
    return r;
  }
  /** Why nobody may work on this yet, or null. */
  held(id: PartId | 'flight'): string | null { return gate(this.state, id); }
  /** Test results go in the book, good or bad. The readiness review reads them. */
  private record(id: RecipeId, op: string, saw: string): void { if (!this.state.work[id]?.scrapped) (this.state.office.ledger[id] ??= {})[op] = saw; }
  /** A run on the stand is over: pay for it, keep the numbers, and lose what blew up. */
  tested(id: TestId, out: Outcome, fee: number, parts: PartId[]): void {
    this.pay(fee, 'test'); if (out.bill) this.pay(out.bill, 'lost'); this.state.stand.runs++; delete this.state.stand.signed[id]; this.state.stand.last[id] = { out, sums: {} };
    if (out.wreck) for (const p of parts) { const x = this.get(p); if (x.status === 'installed') this.pull(p); if (x.status === 'ready') { this.dropped(p); x.history[x.history.length - 1] = 'Lost on the test stand'; delete this.state.office.ledger[p]; } }
  }
  /** Pay to have the pieces of a test laid out and read. */
  teardown(id: TestId): void { const l = this.state.stand.last[id]; if (!l?.out.wreck || l.known) return; l.known = true; this.pay(TEARDOWN, 'test'); }
  /** Sizes and design choices that carry into the next part. */
  private kept(id: RecipeId): Record<string, number> { return { ...this.get(id).carry, ...(id === 'chamber' ? { throat: this.get(id).measured.throat } : {}) }; }
  private inherited(id: RecipeId): Fault[] {
    if (id !== 's2Engine') return [];
    const now = JSON.stringify(this.get('design').carry), old = FIRST.s2Engine!.find((n) => 'pc' in (this.get(n).carry ?? {}) && JSON.stringify(this.get(n).carry) !== now);
    return [...INTO_ENGINE.flatMap((n) => this.get(n).faults ?? []), ...(old ? [{ part: old, step: 'Set the operating point', when: 'ignition' as const, after: 7, head: 'The throat burned through', why: `The design was changed after the ${part(old).name.toLowerCase()} was made. They no longer match.` }] : [])];
  }
  /** Your work on a part stays on the bench until you scrap it, so a part that comes back can be put right. */
  scrap(id: RecipeId): void { delete this.state.work[id]; delete this.state.office.ledger[id]; this.release(id); }
  /** Sign it off yourself. Returns why not, if it is not all there. */
  handIn(id: RecipeId): string | null {
    const a = this.state.work[id], recipe = RECIPES[id];
    if (!a || a.scrapped) return 'There is nothing to hand in.';
    const no = recipe.missing(a.n); if (no) return no;
    const measured = recipe.measured(a.n), faults = [...recipe.faults(a.n), ...markFaults(id, a.n), ...this.inherited(id)];
    this.finish(id, YOU, measured, 'Made');
    this.get(id).faults = faults; this.get(id).carry = keep(a.n) as Record<string, number>;
    this.state.taught[id] = { measured, faults, carry: this.get(id).carry! };
    return null;
  }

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

  // ---- moving ----
  /** A finished part that is still in its bay. */
  away(id: PartId): boolean { return !!RIDES[id] && this.get(id).status === 'ready' && !this.state.moved[id]; }
  /** It is beside the rocket. `marks` is what happened to it on the way, which only the shock recorder saw. */
  arrive(id: PartId, marks: Iterable<string> = [], shock = 0): boolean { if (!this.away(id)) return false; this.state.moved[id] = true; this.note(id, MOVED, moveFaults(id, marks, shock)); this.get(id).history.push('Moved to final integration'); return true; }
  /** The crew brings it over, slowly and for a fee. */
  fetch(id: PartId): boolean { if (!this.away(id)) return false; this.pay(CREW_FEE, 'build'); return this.arrive(id); }
  /** You lowered it in yourself. */
  setDown(id: PartId, marks: Iterable<string>): boolean { if (!this.install(id)) return false; this.note(id, SET, moveFaults(id, marks)); return true; }
  /** It fell off. It has to be made again. */
  dropped(id: PartId): void { const p = this.get(id); if (p.status !== 'ready') return; p.status = 'todo'; p.maker = ''; p.measured = {}; p.faults = []; delete this.state.moved[id]; if (isRecipe(id)) delete this.state.work[id]; p.history.push('Dropped, and scrapped'); }
  note(id: PartId, step: string, found: Fault[]): void { const p = this.get(id); p.faults = [...(p.faults ?? []).filter((f) => f.step !== step), ...found]; }

  /** Take a part back out to fix it. Whatever was stacked after it comes off too, and stays accepted. */
  pull(id: PartId): boolean {
    if (this.state.onPad || !this.installed(id)) return false;
    for (const p of PARTS) if (p.needs.includes(id)) this.pull(p.id);
    // A robot fitting something onto this part has to stop.
    for (const r of this.state.robots) if (r.job?.kind === 'install' && part(r.job.part).needs.includes(id)) this.drop(r);
    const p = this.get(id);
    p.status = 'ready'; p.history.push('Taken back out');
    if (id === 'loxFlange') { this.state.bolts = this.state.bolts.map(() => 0); this.state.seal = openSeal(); this.note(id, 'Bolts', []); }
    return true;
  }
  /** Ask to look at an accepted part again. */
  reopen(id: PartId): boolean { const p = this.get(id); if (p.status !== 'ready') return false; p.status = 'inspect'; return true; }

  rollOut(): boolean { if (!this.complete() || gate(this.state, 'flight') || this.state.onPad || this.broke || this.grounded) return false; this.state.onPad = true; for (const r of this.state.robots) r.order = null; return true; }
  /** Take a customer on, or change your mind. */
  sign(id: string): void { if (!this.state.onPad) this.state.deal = id === 'watcher' ? null : deal(id); }
  /** Why the plan cannot fly, if anyone would say so in advance. */
  get grounded(): string | null { const { deal: d } = this.state; return d && refusal(d.plan, mission(d.id)); }
  /** How far off the rocket's guidance will leave the ship. Nobody knows until it is up there. */
  get slip(): Slip { return slipOf(this.get('gnc').measured.drift ?? 0.05, this.voyageSeed); }
  get voyageSeed(): number { return this.state.seed + 7919 * this.state.flights; }
  /** What going again costs you: the parts, scaled up, less what the customer pays in advance. */
  get cost(): number { const { deal: d } = this.state; return d ? Math.max(0, bill(d.plan, mission(d.id), this.value)) : this.value; }
  /** What the whole rocket costs to build again. */
  get value(): number { return PARTS.reduce((a, p) => a + p.price, 0); }
  /** It failed. Keep the recording and open a case. */
  impound(go: Go, f: Flight): void { this.state.inquiry = openCase(this.state, go, f); }
  /** Lab work and outside help are paid for as they happen. */
  settleLab(before: number): void { const c = this.state.inquiry; if (c && c.spent > before) this.pay(c.spent - before, 'test'); }
  seekHelp(): boolean { const c = this.state.inquiry; if (!c) return false; const was = c.spent, ok = seekHelp(c); this.settleLab(was); return ok; }
  /** After a flight. The crew builds the same rocket again from your drawings, mistakes included, and sends the bill. */
  revert(how: 'orbit' | 'missed' | 'lost' | 'aborted' | 'scrubbed' | 'not flown' = 'not flown'): void {
    this.state.onPad = false; const { books } = this.state; if (how === 'not flown') return;
    if (how === 'scrubbed') { this.pay(SCRUB, 'test'); return; }
    this.state.flights++; delete this.state.dev.wet; // the next one has never been loaded
    if (how === 'aborted') this.pay(ABORT, 'test'); else this.pay(this.cost + (how === 'lost' ? PAD_REPAIR : 0), how === 'orbit' ? 'build' : 'lost');
    if (how !== 'orbit') return;
    const { deal: d } = this.state, won = d ? mission(d.id).pay : this.value + CONTRACT; books.cash += won; books.won += won;
    if (!this.state.done.includes(d?.id ?? 'watcher')) this.state.done.push(d?.id ?? 'watcher'); this.state.deal = null;
  }
  /** A new program, with new money. What the crew has learned, they keep. */
  restart(seed: number): void { const { flights, taught, books, lab, done, inquiry } = this.state, broke = this.broke; const office = settle(this.state.office), stand = nextCampaign(this.state.stand), eng = nextEng(this.state.eng, seed), dev = nextDev(this.state.dev, seed); this.state = { ...freshState(seed), office, stand, eng, dev, flights, taught, lab, done, inquiry, books: broke ? openBooks() : books }; }

  // ---- robots ----
  tick(dt: number): void {
    workTeam(this, dt, () => this.random());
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
        if (job.part === 'loxFlange') { this.state.bolts = this.state.bolts.map(() => TORQUE.target + this.gauss() * 6); this.state.seal = { lube: 'oxygen', pinched: false }; }
        this.onNews(`${robot.name} installed the ${name.toLowerCase()}.`);
      } else {
        const lesson = this.lesson(job.part), sizes = isRecipe(job.part) && lesson ? { ...lesson.measured } : this.build(job.part, job.kind === 'rework');
        this.pay(part(job.part).price * (job.kind === 'rework' ? 0.2 : 1), 'build'); this.finish(job.part, robot.name, sizes, job.kind === 'make' ? 'Made' : 'Reworked');
        if (lesson) { this.get(job.part).faults = [...lesson.faults]; this.get(job.part).carry = lesson.carry; }
        if (isRecipe(job.part)) delete this.state.work[job.part];
        this.onNews(`${robot.name} finished the ${name.toLowerCase()}. It needs your inspection.`);
      }
      if (robot.order === job.part) robot.order = null;
    }
  }

  private assign(robot: Robot): void {
    const { order } = robot;
    if (!order || (this.broke && order !== 'assembly')) return;
    let id: PartId | undefined;
    let kind: Job['kind'] = 'make';
    if (order === 'assembly') { id = this.nextInstall(); kind = 'install'; }
    else {
      const open = PARTS.filter((p) => (p.id === order || p.department === order) && !theirs(this.state.office, p.id) && !gate(this.state, p.id, true) && !this.needsLesson(p.id) && !this.waitingFor(p.id)
        // Your own work that came back is yours to put right.
        && !(this.get(p.id).status === 'rework' && isRecipe(p.id) && this.get(p.id).maker === YOU));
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
    delete this.state.moved[id]; p.measured = measured; p.faults = []; p.maker = by; p.status = 'inspect'; p.waived = false; p.history.push(`${verb} by ${by}`);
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

const KEY = 'orbital-shop.v3';
export function save(store: Storage | undefined, state: ProgramState): void { try { store?.setItem(KEY, JSON.stringify(state)); } catch { /* private window or full disk: play on unsaved */ } }
export function load(store: Storage | undefined): ProgramState | undefined {
  try {
    const s = JSON.parse(store?.getItem(KEY) ?? 'null') as ProgramState | null;
    if (!s || !Number.isFinite(s.seed) || !Array.isArray(s.robots) || !s.work || !s.taught || !Number.isFinite(s.books?.cash) || !Array.isArray(s.lab) || s.bolts?.length !== BOLTS || !PARTS.every((p) => s.parts?.[p.id]?.status)) return undefined;
    s.deal ??= null; s.turned ??= null; s.seal ??= openSeal(); const flange = s.parts.loxFlange.measured; if (flange.od !== undefined) flange.holes ??= 0; /* made before there was a mill */ if (s.parts.loxFlange.maker !== YOU || s.parts.loxFlange.status !== 'making') s.turned = null; s.done ??= []; s.moved ??= {}; s.office ??= openOffice(); s.stand ??= openCampaign(); s.eng ??= openEng(s.seed); s.dev ??= catchUp(s);
    // Chips and solder on the bench are not saved, so those start over. Step-by-step work is kept, mistakes included.
    for (const p of Object.values(s.parts)) if (p.status === 'making' && p.maker === YOU && !s.work[p.id as RecipeId] && !(p.id === 'loxFlange' && s.turned)) { p.status = 'todo'; p.maker = ''; }
    return s;
  } catch { return undefined; }
}
export function wipe(store: Storage | undefined): void { try { store?.removeItem(KEY); } catch { /* nothing saved */ } }
