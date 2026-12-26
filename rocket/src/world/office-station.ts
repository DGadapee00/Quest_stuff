import * as THREE from 'three';
import { inTolerance, part, type Feature, type PartId } from '../sim/catalog';
import { LINE, answerTo, NEEDS, type Need, PEOPLE, SHORTEST, SIGN_ON, SUMS, TASKS, WALK, answered, ask, board, check, drill, fromThem, gate, hands, holdUps, limits, next, person, plan, shuffled, staffed, task, theirs, waitingOnYou, seatOf, type Crew, type Go, type Seat } from '../sim/office';
import { LOOK_FEE, seat, secondLook, tell } from '../sim/specialists';
import { TOPICS, done } from '../sim/eng';
import { ARTICLES } from '../sim/stand';
import { BAYS, SPOTS, doorOf } from '../sim/plan';
import { RECIPES } from '../sim/shop';
import type { RecipeId } from '../sim/shop/process';
import { STEPS, did } from '../sim/dev';
import { INK, Panel } from '../vr/panel';
import type { Shop } from './kit';
import { Calculator, problem } from './problem';
import { list } from './worksheet';

export type Page = 'home' | 'team' | 'walk' | 'sums' | 'proof' | 'plan' | 'ready' | 'sign';
const TABS: [Page, string][] = [['home', 'The letter'], ['team', 'The team'], ['walk', 'The walk'], ['sums', 'Design book'], ['proof', 'Test plan'], ['plan', 'Build plan'], ['ready', 'Readiness review']];
const TINT: Record<Crew, string> = { buy: '#8d7bd8', structures: '#4f9bd1', engines: '#e07a3a', avionics: '#54b98a', integration: '#d7b13f' };
const W = 1600, H = 1060, spec = (f: Feature): string => f.max !== undefined ? `${f.max} ${f.unit} at most` : `${f.nominal} ±${f.tol} ${f.unit}`;

/** The program office. One big screen: everything that comes before the metal, and the last review before the pad. */
export class OfficeStation {
  readonly panel = new Panel(W, H, 1.75);
  page: Page = 'home';
  private line = 0; private readonly pad = new Calculator(); private help = 0; private says = ''; private bad = false; private wrong = ''; private tries = 0; private asked = 0; job: PartId = 'design'; private pick = '';
  onGo: (go: Go) => void = () => {};
  constructor(private readonly shop: Shop) { shop.scene.add(this.panel.mesh); shop.hands.touchable.add(this.panel.mesh); this.panel.mesh.visible = false; }
  private get o() { return this.shop.program.state.office; }
  /** Where to stand. On the walk it is the doorway of the bay being talked about. */
  get spot(): { x: number; z: number; yaw: number } {
    if (this.page !== 'walk') return { x: SPOTS.desk[0], z: SPOTS.desk[1] + 0.6, yaw: 0 };
    const b = BAYS.find((q) => q.id === WALK[Math.min(this.o.walk, WALK.length - 1)].bay)!; if (b.id === 'tanks' || b.id === 'high') return { x: b.id === 'high' ? 6 : -30, z: 6.6, yaw: b.id === 'high' ? 0.5 : 0.7 };
    const d = doorOf(b), north = b.z0 < 0; return { x: d.x, z: north ? b.z1 - 0.4 : b.z0 + 0.4, yaw: north ? 0 : Math.PI };
  }
  open(page: Page, id?: PartId): void { this.page = page; if (id) this.job = id; this.says = ''; this.bad = false; this.help = 0; this.pad.clear(); this.wrong = ''; this.asked = 0; this.leaf = 0; if (page === 'ready') this.turnTo((n) => !this.o.ready[n.id]); if (page === 'proof') this.turnTo((n) => !this.o.proof[n.id]); this.shop.travel('office'); }
  place(): void { const s = this.spot, walk = this.page === 'walk', at = new THREE.Vector3(walk ? 0.52 : 0, 1.5, -1.35).applyAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw); this.panel.mesh.position.set(s.x + at.x, at.y, s.z + at.z); this.panel.mesh.rotation.set(0, s.yaw - (walk ? 0.3 : 0), 0); this.panel.mesh.scale.setScalar(walk ? 0.85 : 1); }
  /** A key on a real keyboard. */
  key(k: string): boolean { if (this.page === 'team') return !!this.asking && this.pad.key(k, this.give); if (!(this.page === 'sums' && !this.o.sized) && !(this.page === 'sign' && this.asked >= 3 && !this.o.signed[this.job])) return false; return this.pad.key(k, this.page === 'sign' ? this.work : this.write); }
  private write = (v: number, gaveUp = false): void => { const s = SUMS[this.line]; if (staffed(this.o, LINE[s.id])) { this.tell(`${person(LINE[s.id]).name} fills in this line.`, true); return; } this.o.sums[s.id] = v; delete this.o.marked[s.id]; this.says = ''; if (gaveUp) { this.o.marked[s.id] = check(s, v); this.help = 2; this.tell('Written in for you. The working is in green. Press the next line when you are ready.'); return; } this.help = 0; const blank = SUMS.findIndex((q) => !(q.id in this.o.sums) && !staffed(this.o, LINE[q.id])); if (blank >= 0) this.line = blank; };
  /** The sum at the end of a sign-on. Miss it and the numbers change. */
  private work = (v: number): void => { const s = drill(this.job, this.salt), r = check(s, v); this.tell(r.says, !r.ok); if (r.ok) { this.o.signed[this.job] = true; this.shop.sound.beep(740, 0.12); this.shop.news(`Signed on: ${part(this.job).name.toLowerCase()}.`); } else { this.salt++; this.o.missed++; this.shop.sound.beep(220, 0.2); } };
  private salt = 0;
  private tell(text: string, bad = false): void { this.says = text; this.bad = bad; }

  update(here: boolean): void {
    this.panel.mesh.visible = here; if (!here) return; const { o } = this, { state } = this.shop.program;
    this.panel.draw(JSON.stringify([this.page, this.line, this.leaf, this.taught, this.pad.state, this.help, this.says, this.wrong, this.tries, this.asked, this.salt, this.job, this.pick, this.asking, this.side, this.page === 'team' && PEOPLE.map((q) => { const d = o.team?.[q.seat]?.duty; return d && [d.id, Math.floor((20 * d.t) / d.total)]; }), { ...o, team: Object.keys(o.team ?? {}), ledger: this.page === 'ready' ? o.ledger : 0 }, this.page === 'home' && next(state).text]), (s) => {
      TABS.forEach(([p, label], i) => s.button(label, 20 + i * 224, 16, 216, 58, () => this.open(p), this.page === p));
      ({ home: this.home, team: this.team, walk: this.walk, sums: this.sums, proof: this.proof, plan: this.plan, ready: this.ready, sign: this.sign })[this.page].call(this, s);
    });
  }
  private home(s: Panel): void {
    const { o } = this, { state } = this.shop.program, fresh = o.mode === 'new'; s.box(20, 92, 900, 620, '#f4f1e6'); let y = 140; const ink = '#1d262d';
    s.text('To the program office', 60, y, 34, ink, 820, 'left', true); y += 56;
    for (const t of ['We have a mapping satellite. It weighs 150 kg. We need it in a round orbit 300 km up, launched from the Cape.', 'It has never flown and there is one of it. It cannot be shaken above what its papers say, or heated, or dirtied.', 'Take the years you need to prove the design. Once you start on the flight rocket, we expect it in 38 weeks. We pay $22M when it is where we asked, and nothing if it is not.', 'You will have questions. So will our insurer. They want to see how you know it works, not only that you think so.']) y = s.wrap(t, 60, y, 28, 820, ink) + 18;
    s.text('Earth Watcher, mission manager', 60, y + 12, 26, '#4d5a63', 820);
    const x = 940; s.box(x, 92, 640, 620, INK.card); s.text(fresh ? 'What is ahead of you' : 'Where the program stands', x + 24, 128, 30, INK.text, 590, 'left', true);
    ([['Tank metal, tried by hand', hands(o) >= 2, o.own ? `gave way at ${o.own[0]} MPa` : hands(o) ? 'bar cut' : ''], ['Walked the building', o.walk >= WALK.length, `${Math.min(o.walk, WALK.length)} of ${WALK.length} stops`], ['Design book approved', o.sized, `${Object.values(o.marked).filter((m) => m.ok).length} of ${SUMS.length} lines agreed`], ['Test plan agreed', o.matched, `${Object.keys(o.proof).length} of ${NEEDS.length} chosen`], ['Build plan approved', o.planned, plan(o.order).stuck.length ? 'cannot work as written' : `${plan(o.order).weeks} weeks as written`], ['Signed on for the work', Object.keys(o.signed).length >= Object.keys(SIGN_ON).length, `${Object.keys(o.signed).length} of ${Object.keys(SIGN_ON).length} jobs`], ['Engineering released', TOPICS.every(([t]) => done(state.eng, t)), `${TOPICS.filter(([t]) => done(state.eng, t)).length} of ${TOPICS.length} subjects`], ['Development signed', STEPS.every(([k]) => did(state.dev, k)), `${STEPS.filter(([k]) => did(state.dev, k)).length} of ${STEPS.length} steps`], ['Rocket put together', this.shop.program.complete(), ''], ['Cleared to fly', !gate({ ...state, office: { ...o, mode: 'train' } }, 'flight'), `${Object.keys(o.ready).length} of ${NEEDS.length} signed`]] as [string, boolean, string][]).forEach(([name, ok, more], i) => { const r = 158 + i * 54; s.box(x + 20, r, 600, 49, '#182632'); s.dot(x + 52, r + 25, 12, ok ? INK.good : INK.line); s.text(name, x + 84, r + 26, 25, INK.text, 320); if (!fresh) s.text(more, x + 604, r + 26, 22, INK.dim, 210, 'right'); });
    if (fresh) {
      s.button('Train me: start here', 20, 736, 512, 96, () => { o.mode = 'train'; this.onGo(next(state).go); }, true); s.wrap('New? This one. You cut metal in the first few minutes, and the next step is always shown. Every job is yours, and you can hand any of them to a specialist.', 24, 864, 25, 500, INK.dim);
      s.button('One seat on a team', 544, 736, 512, 96, () => { o.mode = 'train'; this.open('team'); }); s.wrap('Pick your subject. Specialists do the rest, ask you for numbers, and hold you to theirs. Change seats whenever you like.', 548, 864, 25, 500, INK.dim);
      s.button('Open shop: no paperwork', 1068, 736, 512, 96, () => { o.mode = 'open'; this.shop.travel('hangar'); }); s.wrap('Every machine is unlocked and nobody asks questions. The rocket is just as unforgiving. These pages stay here to read.', 1072, 864, 25, 500, INK.dim); return;
    }
    const n = next(state); s.box(20, 736, 1560, 110, INK.card); s.text('Next', 44, 768, 24, INK.dim); s.text(n.text, 44, 808, 32, INK.text, 1130, 'left', true); s.button('Take me there', 1220, 754, 340, 74, () => this.onGo(n.go), true);
    if (o.mode === 'train') s.button('Turn the paperwork off', 20, 970, 380, 58, () => { o.mode = 'open'; }); else s.button('Turn training on', 20, 970, 380, 58, () => { o.mode = 'train'; });
    if (o.mode === 'train') s.text(`Wrong answers so far: ${o.missed}`, 1576, 998, 24, INK.dim, 500, 'right');
  }
  /** Who sits where, what they are doing, and what passes between you. */
  private team(s: Panel): void {
    const { o } = this, program = this.shop.program, q = this.asking && ask(this.asking); s.text(o.team ? 'They build their own parts, to the numbers you give them. You build to theirs.' : 'You are doing every job yourself. Give a seat to a specialist, or keep one and fill the rest.', 24, 104, 25, INK.dim, 1550);
    PEOPLE.forEach((w, i) => {
      const y = 130 + i * 172, at = o.team?.[w.seat], d = at?.duty, busy = waitingOnYou(o).filter((a) => a.from === w.seat).length; s.box(20, y, 540, 162, at ? INK.card : '#35556f'); s.text(w.title, 40, y + 28, 29, INK.text, 330, 'left', true); s.text(w.does, 40, y + 60, 20, INK.dim, 500);
      s.text(!at ? 'Your seat' : `${w.name}: ${d ? d.name : busy ? `waiting for ${busy === 1 ? 'a number' : `${busy} numbers`} from you` : o.mode === 'train' && !o.sized ? 'waiting for the design book' : 'nothing to do just now'}`, 40, y + 90, 21, busy && !d ? INK.on : INK.text, 500); if (d) { s.box(396, y + 24, 144, 8, '#0b1218'); s.box(396, y + 24, Math.max(8, (144 * d.t) / d.total), 8, INK.good); }
      s.button('Me', 40, y + 110, 120, 42, () => this.sit(w.seat, false), !at); s.button(w.name, 168, y + 110, 150, 42, () => this.sit(w.seat, true), !!at); s.button('Me, and only this', 326, y + 110, 214, 42, () => { for (const p of PEOPLE) seat(program.state, p.seat, p.seat !== w.seat); this.asking = ''; this.shop.news(`You have ${w.title.toLowerCase()}. The others have the rest.`); });
    });
    const x = 580, wide = 1000; if (q) {
      const told = o.told?.[q.id]; s.box(x, 130, wide, 850, INK.card); let y = s.wrap(`${person(q.from).name}: ${o.back?.[q.id] ?? q.says}`, x + 22, 164, 25, 500, o.back?.[q.id] ? INK.bad : INK.on) + 8; y = s.wrap(q.sum.title, x + 22, y + 4, 31, 500) + 8; problem(s, q.sum, x + 22, y, 500, 850 - y, this.help, () => { this.help++; }); this.pad.draw(s, 1124, 142, 440, 690, q.sum, this.give);
      if (this.says) s.wrap(this.says, x + 22, 884, 25, 960, this.bad ? INK.bad : INK.text); s.button('Back', x + 22, 990, 200, 58, () => { this.asking = ''; this.tell(''); }); if (told !== undefined) { s.text(`You told them ${told.toLocaleString('en-US')} ${q.sum.unit}`, x + 250, 1020, 24, INK.dim, 330); s.button(`Have it checked, $${LOOK_FEE}k`, 1200, 990, 380, 58, () => { const r = secondLook(program, q.id); this.tell(r.says, !r.ok); }); } return;
    }
    const wait = waitingOnYou(o), told = answered(o), hold = limits(o), got = fromThem(o); ([['asks', `They ask you (${wait.length})`], ['limits', 'You must meet'], ['gave', 'They gave you']] as const).forEach(([k, label], i) => s.button(label, x + i * 336, 130, 328, 54, () => { this.side = k; }, this.side === k)); let y = 198;
    const none = (t: string) => { s.wrap(t, x + 20, y + 30, 27, 940, INK.dim); };
    if (!o.team) none('Nobody else is here yet. Press “Me, and only this” on the seat you want, and the other four are filled.');
    else if (this.side === 'asks') { for (const a of [...wait, ...told].slice(0, 11)) { const v = o.told?.[a.id]; s.box(x, y, wide, 70, INK.card); s.dot(x + 22, y + 35, 9, v === undefined ? INK.on : INK.line); s.text(`${person(a.from).name}, for the ${part(a.part).name.toLowerCase()}`, x + 44, y + 19, 19, INK.dim, 700); s.text(o.back?.[a.id] ? `Again: ${o.back[a.id]}` : a.says, x + 44, y + 47, 22, o.back?.[a.id] ? INK.bad : INK.text, 720); s.button(v === undefined ? 'Work it out' : `${v.toLocaleString('en-US')} ${a.sum.unit}`, x + 786, y + 10, 200, 50, () => { this.asking = a.id; this.help = 0; this.pad.clear(); this.tell(''); }, v === undefined); s.zone(a.sum.title, x, y, 780, 70, () => { this.asking = a.id; this.help = 0; this.pad.clear(); this.tell(''); }); y += 76; } if (!wait.length && !told.length) none('Nobody needs a number from you.'); }
    else if (this.side === 'limits') { for (const l of hold.slice(0, 11)) { const f = part(l.part).features.find((q) => q.id === l.feature)!, v = program.get(l.part).measured[l.feature], ok = v !== undefined && inTolerance(f, v); s.box(x, y, wide, 70, INK.card); s.dot(x + 22, y + 35, 9, v === undefined ? INK.line : ok ? INK.good : INK.bad); s.text(`${part(l.part).name}: ${f.label.toLowerCase()} ${spec(f)}`, x + 44, y + 21, 22, INK.text, 700); s.text(`${person(l.from).name}: ${l.says}`, x + 44, y + 49, 20, INK.dim, 720); s.text(v === undefined ? 'not made yet' : `${v.toFixed(f.digits)} ${f.unit}`, x + 984, y + 35, 23, v === undefined ? INK.dim : ok ? INK.good : INK.bad, 200, 'right', true); y += 76; } if (!hold.length) none('They hold you to nothing.'); }
    else { if (o.mode === 'train' && !o.sized) none('They will know more when the design book is approved.'); else for (const a of got.slice(0, 11)) { s.box(x, y, wide, 70, INK.card); s.text(a.sum.title, x + 22, y + 21, 23, INK.text, 700, 'left', true); s.text(`From ${person(a.to).name}, for your ${part(a.part).name.toLowerCase()}. ${a.sum.why}`, x + 22, y + 49, 20, INK.dim, 740); s.text(`${Number(a.sum.answer.toFixed(a.sum.digits)).toLocaleString('en-US')} ${a.sum.unit}`, x + 984, y + 35, 25, INK.on, 210, 'right', true); y += 76; } }
    s.button('What is next for me?', 1200, 990, 380, 58, () => { const n = next(program.state); this.tell(n.text); if (!(n.go.place === 'office' && n.go.page === 'team')) this.onGo(n.go); }, !!o.team); if (this.says) s.text(this.says, x, 1020, 24, INK.dim, 600);
  }
  private asking = ''; private side: 'asks' | 'limits' | 'gave' = 'asks';
  private sit(who: Seat, them: boolean): void { seat(this.shop.program.state, who, them); this.asking = ''; }
  private give = (v: number): void => { const q = ask(this.asking), r = tell(this.shop.program, q.id, v); this.tell(r.says, !r.ok); this.shop.sound.beep(r.ok ? 740 : 220, 0.15); };
  private quiz(s: Panel, q: { q: string; a: [string, string, string]; why: string }, top: number, right: () => void): void {
    let y = s.wrap(q.q, 44, top, 32, 1500) + 16; for (const a of shuffled(q, this.tries)) { const [t, no] = [a.text, this.wrong === a.text]; s.button(no ? `Not that one. ${t}` : t, 40, y, 1520, 72, () => { if (a.right) { this.wrong = ''; this.tries++; this.shop.sound.beep(740, 0.12); right(); } else { if (this.wrong !== t) this.o.missed++; this.wrong = t; this.shop.sound.beep(220, 0.2); } }, false); y += 84; }
    if (this.wrong) s.wrap(q.why, 44, y + 24, 28, 1500, INK.on);
  }
  private walk(s: Panel): void {
    const { o } = this, n = Math.min(o.walk, WALK.length - 1), w = WALK[n], done = o.walk >= WALK.length;
    s.text(`Stop ${n + 1} of ${WALK.length}. ${BAYS.find((b) => b.id === w.bay)!.name}`, 44, 112, 26, INK.dim, 1000); s.text(done ? 'You have seen the whole job' : w.title, 44, 160, 46, INK.text, 1500, 'left', true);
    if (done) { let y = 230; for (const t of ['Letter, requirements, sums, drawings, material, parts, tests, moving, stacking, evidence, launch. Every step exists because someone lost a rocket without it.', 'Now the work starts. First pick a rocket and check what it must do, in the development room. Then the design book: fourteen sums that say whether this rocket can do what the letter asks.']) y = s.wrap(t, 44, y, 32, 1500) + 20; s.button('Take me there', 40, y + 20, 520, 80, () => this.onGo(next(this.shop.program.state).go), true); s.button('Walk it again', 580, y + 20, 360, 80, () => { o.walk = 0; this.open('walk'); }); return; }
    let y = 226; for (const t of w.talk) y = s.wrap(t, 44, y, 31, 1500) + 16; s.box(20, y, W - 40, H - y - 20, INK.card); this.quiz(s, w.quiz, y + 44, () => { o.walk++; this.open('walk'); });
  }
  private sums(s: Panel): void {
    const { o } = this, line = SUMS[this.line], q = line.id === 'hoop' && o.own ? { ...line, why: `The sample you broke gave way at ${o.own[0]} MPa. A friction stir weld in that metal holds only about two thirds of it, so the plate is milled thicker at every weld.` } : line; list(s, 20, 92, 450, 54, SUMS, o.sums, this.line, (c) => o.marked[c.id], (i) => { this.line = i; this.pad.clear(); this.help = 0; }, (v) => this.pad.calc.put(v), (id) => staffed(o, LINE[id]) ? person(LINE[id]).name : '');
    s.box(490, 92, 1090, 740, INK.card); s.text(q.title, 514, 128, 34, INK.text, 590, 'left', true); problem(s, q, 514, 178, 590, 640, this.help, () => { this.help++; }, o.marked[q.id]);
    this.pad.draw(s, 1124, 102, 440, 720, q, this.write);
    s.wrap(this.says || (o.sized ? 'The board signed this book. The rocket can do the job, with margin to grow.' : 'Press a number to put it in the calculator: from the facts, or from a line you have written. Real keys work too.'), 24, 878, 26, 890, this.bad ? INK.bad : o.sized ? INK.good : INK.dim);
    if (!o.sized) s.button('Fill in every line', 930, 852, 268, 80, () => { for (const c of SUMS) if (!staffed(o, LINE[c.id])) { o.sums[c.id] = answerTo(c); o.marked[c.id] = check(c, o.sums[c.id]); } this.pad.clear(); this.help = 2; this.tell('All filled in. Press any line to see how it is worked, or put it before the board.'); });
    s.button(o.sized ? 'Go on to the test plan' : 'Put it before the board', 1210, 852, 370, 80, () => { if (o.sized) { this.open('proof'); return; } const ok = board.size(o), bad = SUMS.filter((c) => !o.marked[c.id].ok); this.tell(ok ? '' : `The board disagrees with ${bad.length} ${bad.length === 1 ? 'line' : 'lines'}. Open each red one to see what they said.`, !ok); if (!ok) this.line = SUMS.indexOf(bad[0]); }, true);
  }
  private opName(p: PartId, op: string): string { const at = ARTICLES.find((a) => `stand:${a.id}` === op); return at ? `Stand: ${at.short.toLowerCase()}` : RECIPES[p as RecipeId].ops.find((q) => q.id === op)!.name; }
  /** Six lines at a time, large enough to read, with a button for each page. A page is ticked when nothing on it is open. */
  private leaf = 0; private taught = false;
  private pages(s: Panel, open: (n: Need) => boolean): Need[] {
    const count = Math.ceil(NEEDS.length / 6); for (let k = 0; k < count; k++) { const of = NEEDS.slice(k * 6, k * 6 + 6), left = of.filter(open).length; s.button(`${k * 6 + 1} to ${k * 6 + of.length}${left ? '' : ' ✓'}`, 20 + k * 204, 134, 194, 50, () => { this.leaf = k; this.says = ''; }, k === this.leaf); }
    const left = NEEDS.filter(open).length; s.text(left ? `${left} of ${NEEDS.length} still open` : 'Nothing left open', 1576, 160, 25, left ? INK.dim : INK.good, 500, 'right'); return NEEDS.slice(this.leaf * 6, this.leaf * 6 + 6);
  }
  private turnTo(open: (n: Need) => boolean): void { const i = NEEDS.findIndex(open); if (i >= 0) this.leaf = Math.floor(i / 6); }
  private proof(s: Panel): void {
    const { o } = this, open = (n: Need) => !o.proof[n.id], tell = o.matched || this.taught; s.text('For each thing the rocket must do, pick the test that would fail if it could not.', 24, 108, 27, INK.dim, 1550);
    this.pages(s, open).forEach((n, k) => {
      const i = NEEDS.indexOf(n), y = 196 + k * 122; s.box(20, y, W - 40, 114, INK.card); s.wrap(n.says, 44, y + 28, 27, 640); if (tell && o.proof[n.id] === n.best) s.wrap(n.why, 700, y + 82, 21, 860, INK.good); else s.text(part(n.part).name, 44, y + 94, 21, INK.dim, 500);
      [...n.options].map((op, q) => ({ op, at: Math.sin(i * 7.7 + q * 41) })).sort((a, b) => a.at - b.at).forEach(({ op }, q) => s.button(this.opName(n.part, op), 700 + q * 292, y + 10, 284, tell ? 54 : 94, () => { o.proof[n.id] = op; o.matched = false; this.says = ''; }, o.proof[n.id] === op));
    });
    s.wrap(this.says || (o.matched ? 'Agreed. The readiness review will ask for exactly these.' : 'A test that passes good and bad parts alike proves nothing.'), 24, 958, 26, 880, this.bad ? INK.bad : o.matched ? INK.good : INK.dim);
    if (!o.matched) s.button('Stuck? Show me', 930, 940, 268, 80, () => { for (const n of NEEDS) o.proof[n.id] = n.best; this.taught = true; this.tell('Filled in for you, with the reasons in green. Read each page before you go on.'); });
    const more = NEEDS.slice(this.leaf * 6, this.leaf * 6 + 6).every((n) => !open(n)) && NEEDS.some(open); s.button(o.matched ? 'Go on to the build plan' : more ? 'Next page' : 'Put it before the board', 1210, 940, 370, 80, () => { if (o.matched) { this.open('plan'); return; } if (more) { this.says = ''; this.turnTo(open); return; } const no = board.match(o); this.tell(no ?? '', !!no); this.turnTo((n) => open(n) || (!o.matched && NEEDS.every((q) => o.proof[q.id]) && o.proof[n.id] !== n.best)); if (o.matched) this.leaf = 0; }, true);
  }
  private plan(s: Panel): void {
    const { o } = this, p = plan(o.order), X = 640, scale = 700 / Math.max(SHORTEST, p.weeks, 1), row = 41, /* what holds this one up: the thing itself, or the job above it on the same list */ late = (after: string[], i: number): string => { const a = after.find((q) => p.stuck.includes(q)), up = o.order.slice(0, i).find((q) => p.stuck.includes(q) && task(q).crew === task(o.order[i]).crew); return a ? task(a).name : up ? `its crew, held up by “${task(up).name}”` : 'something that never comes'; }; s.text('Each crew works down its list, one job at a time. A job waits for what it needs.', 24, 104, 25, INK.dim, 900); s.text(`${p.stuck.length ? 'Cannot finish' : `${p.weeks} weeks`}. The date allows ${SHORTEST}.`, 1576, 104, 27, p.stuck.length || p.weeks > SHORTEST ? INK.bad : INK.good, 600, 'right', true);
    for (let w = 0; w <= SHORTEST; w += 4) { s.box(X + w * scale, 126, 2, 19 * row, INK.line); s.text(String(w), X + w * scale + 6, 130, 17, INK.dim); }
    o.order.forEach((id, i) => { const t = task(id), y = 138 + i * row, b = p.bars.find((q) => q.id === id), crit = o.critical.includes(id), move = (d: number) => { const j = i + d; [o.order[i], o.order[j]] = [o.order[j], o.order[i]]; o.planned = false; this.says = ''; }; s.box(20, y, 600, row - 4, this.pick === id ? '#35556f' : INK.card); s.dot(38, y + 19, 8, TINT[t.crew]); s.text(t.name, 56, y + 20, 21, INK.text, 330); s.text(`${t.weeks} wk`, 452, y + 20, 19, INK.dim, 60, 'right'); s.button('▲', 466, y + 2, 72, row - 8, i ? () => move(-1) : null); s.button('▼', 544, y + 2, 72, row - 8, i < o.order.length - 1 ? () => move(1) : null);
      if (b) { s.box(X + b.from * scale, y + 5, (b.to - b.from) * scale, row - 14, TINT[t.crew]); s.zone(`Slip ${t.name}`, X + b.from * scale, y + 2, (b.to - b.from) * scale, row - 6, () => { const w = plan(o.order, id).weeks; this.pick = id; this.tell(w > p.weeks ? `If “${t.name}” slips a week, the finish moves from ${p.weeks} to ${w}. Everyone waits for it.` : `If “${t.name}” slips a week, the finish stays at ${p.weeks}. It has slack.`); }); if (crit) s.path([[X + b.from * scale, y + row - 6], [X + b.to * scale, y + row - 6]], INK.text, 4); } else s.text(`waits for: ${late(t.after, i)}`, X + 10, y + 20, 19, INK.bad, 760); s.button(crit ? 'Critical' : 'Has slack', 1440, y + 2, 140, row - 8, () => { o.critical = crit ? o.critical.filter((c) => c !== id) : [...o.critical, id]; o.planned = false; this.says = ''; }, crit); });
    (Object.entries(TINT) as [Crew, string][]).forEach(([c, tint], i) => { s.dot(40 + i * 172, 940, 9, tint); s.text({ buy: 'Buying', structures: 'Structures', engines: 'Engines', avionics: 'Avionics', integration: 'Integration' }[c], 58 + i * 172, 941, 22, INK.dim); });
    s.wrap(this.says || (o.planned ? `Approved. ${SHORTEST} weeks is one rocket, once its design is proven. Proving it comes first, in the development room, and takes a real team years.` : 'Move the jobs until it can work and nobody waits for nothing. Then mark the critical path: the jobs where one lost week moves the finish. Press a bar to test one.'), 24, 976, 24, 890, this.bad ? INK.bad : o.planned ? INK.good : INK.dim);
    if (!o.planned) s.button('Stuck? Show me', 930, 950, 268, 80, () => { const bad = p.stuck.length || p.weeks > SHORTEST; if (bad) { o.order = TASKS.map((t) => t.id); o.critical = []; this.tell('This order works: long orders first, then each job after what it needs. Now the critical path. Press again to see it.'); return; } o.critical = holdUps(o.order); const last = task(o.critical.at(-1)!); this.tell(`Start at the end: “${last.name}”. The bar that ends just as it starts is what it waited for. Follow that back to week 0. Those ${o.critical.length} are marked.`); });
    s.button(o.planned ? 'Go on' : 'Put it before the board', 1210, 950, 370, 80, () => { if (o.planned) { this.onGo(next(this.shop.program.state).go); return; } const no = board.schedule(o); this.tell(no ?? '', !!no); }, true);
  }
  private sign(s: Panel): void {
    const { o } = this, name = part(this.job).name, list = SIGN_ON[this.job]!; s.text(`Sign on: ${name}`, 44, 128, 44, INK.text, 1500, 'left', true);
    if (o.signed[this.job]) { let y = s.wrap(`${this.says ? `${this.says} ` : ''}You are signed on. The bench is yours, and so is what you leave in the part.`, 44, 210, 32, 1500) + 30; const no = gate(this.shop.program.state, this.job); if (no) y = s.wrap(no, 44, y, 28, 1500, INK.bad) + 20; s.button('Go and do it', 40, y, 460, 84, () => this.onGo({ place: 'part', id: this.job }), true); return; }
    if (this.asked >= list.length) {
      const q = drill(this.job, this.salt); s.text('Last one. Work it out. If you miss, the numbers change.', 44, 184, 26, INK.dim, 1500); s.box(20, 220, W - 40, 620, INK.card); s.text(q.title, 44, 262, 34, INK.text, 1100, 'left', true); if (this.says) s.wrap(this.says, 44, 806, 25, 1040, INK.bad); problem(s, q, 44, 318, 1040, this.says ? 460 : 510, this.help, () => { this.help++; });
      this.pad.draw(s, 1120, 230, 440, 600, q, this.work); s.button('Read the library first', 40, 872, 420, 70, () => this.onGo({ place: 'part', id: this.job })); return;
    }
    const n = this.asked; s.text(`Question ${n + 1} of ${list.length}, then a sum. A wrong answer explains itself and starts you over.`, 44, 184, 26, INK.dim, 1500); s.box(20, 220, W - 40, 620, INK.card);
    this.quiz(s, list[n], 272, () => { if (this.slipped) { this.slipped = false; this.asked = 0; } else this.asked++; }); if (this.wrong) this.slipped = true;
    s.button('Read the library first', 40, 872, 420, 70, () => this.onGo({ place: 'part', id: this.job }));
  }
  private slipped = false;
  private ready(s: Panel): void {
    const { o } = this, { state } = this.shop.program, open = (n: Need) => !o.ready[n.id]; s.text('For every requirement: what was tested, and what it said. Read it. Then put your name to it.', 24, 108, 27, INK.dim, 1550);
    this.pages(s, open).forEach((n, k) => {
      const y = 196 + k * 122, saw = board.shown(state, n.id), who = person(seatOf(n.part)).name; s.box(20, y, W - 40, 114, INK.card); s.wrap(n.says, 44, y + 28, 26, 440); s.text(this.opName(n.part, o.proof[n.id] ?? n.best), 510, y + 24, 22, INK.dim, 600); s.wrap(saw ?? 'No evidence. This test was not done on the part in the rocket.', 510, y + 54, 22, 620, saw ? INK.text : INK.bad);
      if (theirs(o, n.part)) { s.text(o.ready[n.id] ? `Signed by ${who}` : `${who} is on it`, 1360, y + 57, 25, o.ready[n.id] ? INK.good : INK.dim, 420, 'center'); return; }
      s.button('Proven', 1150, y + 12, 170, 90, saw ? () => { board.sign(state, n.id, 'proven'); } : null, o.ready[n.id] === 'proven'); s.button('I accept the risk', 1330, y + 12, 236, 90, () => { board.sign(state, n.id, 'risk'); }, o.ready[n.id] === 'risk');
    });
    const left = NEEDS.filter(open).length, more = left > 0 && NEEDS.slice(this.leaf * 6, this.leaf * 6 + 6).every((n) => !open(n)); s.wrap(left ? 'Sign “Proven” only if the test would have failed on a bad part. Accept a risk only if you would say so out loud.' : 'Every line has a name on it.', 24, 966, 26, 1100, left ? INK.dim : INK.good);
    if (more) s.button('Next page', 1200, 950, 380, 80, () => this.turnTo(open), true); else s.button('Back to the rocket', 1200, 950, 380, 80, () => this.shop.travel('hangar'), !left);
  }
}
