import * as THREE from 'three';
import { part, type PartId } from '../sim/catalog';
import { NEEDS, SHORTEST, SIGN_ON, SUMS, WALK, board, check, drill, gate, next, plan, shuffled, task, type Crew, type Go } from '../sim/office';
import { TOPICS, done } from '../sim/eng';
import { ARTICLES } from '../sim/stand';
import { BAYS, SPOTS, doorOf } from '../sim/plan';
import { RECIPES } from '../sim/shop';
import type { RecipeId } from '../sim/shop/process';
import { INK, Panel } from '../vr/panel';
import type { Shop } from './kit';

export type Page = 'home' | 'walk' | 'sums' | 'proof' | 'plan' | 'ready' | 'sign';
const TABS: [Page, string][] = [['home', 'The letter'], ['walk', 'The walk'], ['sums', 'Design book'], ['proof', 'Test plan'], ['plan', 'Build plan'], ['ready', 'Readiness review']];
const TINT: Record<Crew, string> = { buy: '#8d7bd8', structures: '#4f9bd1', engines: '#e07a3a', avionics: '#54b98a', integration: '#d7b13f' };
const W = 1600, H = 1060;

/** The program office. One big screen: everything that comes before the metal, and the last review before the pad. */
export class OfficeStation {
  readonly panel = new Panel(W, H, 1.75);
  page: Page = 'home';
  private line = 0; private typed = ''; private help = false; private says = ''; private bad = false; private wrong = ''; private tries = 0; private asked = 0; private job: PartId = 'design'; private pick = '';
  onGo: (go: Go) => void = () => {};
  constructor(private readonly shop: Shop) { shop.scene.add(this.panel.mesh); shop.hands.touchable.add(this.panel.mesh); this.panel.mesh.visible = false; }
  private get o() { return this.shop.program.state.office; }
  /** Where to stand. On the walk it is the doorway of the bay being talked about. */
  get spot(): { x: number; z: number; yaw: number } {
    if (this.page !== 'walk') return { x: SPOTS.desk[0], z: SPOTS.desk[1] + 0.6, yaw: 0 };
    const b = BAYS.find((q) => q.id === WALK[Math.min(this.o.walk, WALK.length - 1)].bay)!; if (b.id === 'tanks' || b.id === 'high') return { x: b.id === 'high' ? 6 : -30, z: 6.6, yaw: b.id === 'high' ? 0.5 : 0.7 };
    const d = doorOf(b), north = b.z0 < 0; return { x: d.x, z: north ? b.z1 - 0.4 : b.z0 + 0.4, yaw: north ? 0 : Math.PI };
  }
  open(page: Page, id?: PartId): void { this.page = page; if (id) this.job = id; this.says = ''; this.bad = false; this.help = false; this.typed = ''; this.wrong = ''; this.asked = 0; this.shop.travel('office'); }
  place(): void { const s = this.spot, walk = this.page === 'walk', at = new THREE.Vector3(walk ? 0.52 : 0, 1.5, -1.35).applyAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw); this.panel.mesh.position.set(s.x + at.x, at.y, s.z + at.z); this.panel.mesh.rotation.set(0, s.yaw - (walk ? 0.3 : 0), 0); this.panel.mesh.scale.setScalar(walk ? 0.85 : 1); }
  /** A digit from a real keyboard. */
  key(k: string): boolean { if (!(this.page === 'sums' && !this.o.sized) && !(this.page === 'sign' && this.asked >= 3 && !this.o.signed[this.job])) return false; if (/^[0-9]$/.test(k) || (k === '.' && !this.typed.includes('.')) || (k === '-' && !this.typed)) this.typed = (this.typed + k).slice(0, 9); else if (k === 'Backspace') this.typed = this.typed.slice(0, -1); else if (k === 'Enter') { if (this.page === 'sign') this.work(); else this.write(); } else return false; return true; }
  private write(): void { const v = Number(this.typed); if (!this.typed || !Number.isFinite(v)) return; const s = SUMS[this.line]; this.o.sums[s.id] = v; delete this.o.marked[s.id]; this.typed = ''; this.help = false; const blank = SUMS.findIndex((q) => !(q.id in this.o.sums)); if (blank >= 0) this.line = blank; }
  /** The sum at the end of a sign-on. Miss it and the numbers change. */
  private work(): void { const v = Number(this.typed); if (!this.typed || !Number.isFinite(v)) return; const s = drill(this.job, this.salt), r = check(s, v); this.typed = ''; this.tell(r.says, !r.ok); if (r.ok) { this.o.signed[this.job] = true; this.shop.sound.beep(740, 0.12); this.shop.news(`Signed on: ${part(this.job).name.toLowerCase()}.`); } else { this.salt++; this.o.missed++; this.shop.sound.beep(220, 0.2); } }
  private salt = 0;
  private keypad(s: Panel, kx: number, ky: number, unit: string, enter: () => void): void {
    s.box(kx, ky, 346, 66, '#0b1218'); s.text(this.typed || '0', kx + 330, ky + 34, 38, this.typed ? INK.text : INK.dim, 240, 'right', true); s.text(unit, kx + 14, ky + 34, 24, INK.dim, 90);
    ['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0', 'Backspace'].forEach((k, i) => s.button(k === 'Backspace' ? '⌫' : k, kx + (i % 3) * 117, ky + 76 + Math.floor(i / 3) * 62, 112, 56, () => { this.key(k); })); s.button('Write it down', kx, ky + 328, 346, 62, this.typed ? enter : null, !!this.typed);
  }
  private tell(text: string, bad = false): void { this.says = text; this.bad = bad; }

  update(here: boolean): void {
    this.panel.mesh.visible = here; if (!here) return; const { o } = this, { state } = this.shop.program;
    this.panel.draw(JSON.stringify([this.page, this.line, this.typed, this.help, this.says, this.wrong, this.tries, this.asked, this.salt, this.job, this.pick, { ...o, ledger: this.page === 'ready' ? o.ledger : 0 }, this.page === 'home' && next(state).text]), (s) => {
      TABS.forEach(([p, label], i) => s.button(label, 20 + i * 262, 16, 254, 58, () => this.open(p), this.page === p));
      ({ home: this.home, walk: this.walk, sums: this.sums, proof: this.proof, plan: this.plan, ready: this.ready, sign: this.sign })[this.page].call(this, s);
    });
  }
  private home(s: Panel): void {
    const { o } = this, { state } = this.shop.program, fresh = o.mode === 'new'; s.box(20, 92, 900, 620, '#f4f1e6'); let y = 140; const ink = '#1d262d';
    s.text('To the program office', 60, y, 34, ink, 820, 'left', true); y += 56;
    for (const t of ['We have a mapping satellite. It weighs 150 kg. We need it in a round orbit 300 km up, launched from the Cape.', 'It has never flown and there is one of it. It cannot be shaken above what its papers say, or heated, or dirtied.', 'Our season starts in 38 weeks. We pay $22M when it is where we asked, and nothing if it is not.', 'You will have questions. So will our insurer. They want to see how you know it works, not only that you think so.']) y = s.wrap(t, 60, y, 28, 820, ink) + 18;
    s.text('Earth Watcher, mission manager', 60, y + 12, 26, '#4d5a63', 820);
    const x = 940; s.box(x, 92, 640, 620, INK.card); s.text('Where the program stands', x + 24, 128, 30, INK.text, 590, 'left', true);
    ([['Walked the building', o.walk >= WALK.length, `${Math.min(o.walk, WALK.length)} of ${WALK.length} stops`], ['Design book approved', o.sized, `${Object.values(o.marked).filter((m) => m.ok).length} of ${SUMS.length} lines agreed`], ['Test plan agreed', o.matched, `${Object.keys(o.proof).length} of ${NEEDS.length} chosen`], ['Build plan approved', o.planned, plan(o.order).stuck.length ? 'cannot work as written' : `${plan(o.order).weeks} weeks as written`], ['Signed on for the work', Object.keys(o.signed).length >= Object.keys(SIGN_ON).length, `${Object.keys(o.signed).length} of ${Object.keys(SIGN_ON).length} jobs`], ['Engineering released', TOPICS.every(([t]) => done(state.eng, t)), `${TOPICS.filter(([t]) => done(state.eng, t)).length} of ${TOPICS.length} subjects`], ['Rocket put together', this.shop.program.complete(), ''], ['Cleared to fly', !gate({ ...state, office: { ...o, mode: 'train' } }, 'flight'), `${Object.keys(o.ready).length} of ${NEEDS.length} signed`]] as [string, boolean, string][]).forEach(([name, ok, more], i) => { const r = 164 + i * 67; s.box(x + 20, r, 600, 60, '#182632'); s.dot(x + 52, r + 30, 12, ok ? INK.good : INK.line); s.text(name, x + 84, r + 31, 26, INK.text, 320); s.text(more, x + 604, r + 31, 23, INK.dim, 210, 'right'); });
    if (fresh) {
      s.button('Train me: from this letter to orbit', 20, 736, 900, 96, () => { o.mode = 'train'; this.open('walk'); }, true); s.wrap('You walk the building, work out what the rocket has to be, plan the tests and the build, sign on for each job, make every part, and defend it all before it flies. Nothing opens out of order.', 24, 868, 26, 890, INK.dim);
      s.button('Open shop: no paperwork', 940, 736, 640, 96, () => { o.mode = 'open'; this.shop.travel('hangar'); }); s.wrap('Every machine is unlocked and nobody asks questions. The rocket is just as unforgiving. These pages stay here to read.', 944, 868, 26, 620, INK.dim); return;
    }
    const n = next(state); s.box(20, 736, 1560, 110, INK.card); s.text('Next', 44, 768, 24, INK.dim); s.text(n.text, 44, 808, 32, INK.text, 1130, 'left', true); s.button('Take me there', 1220, 754, 340, 74, () => this.onGo(n.go), true);
    if (o.mode === 'train') s.button('Turn the paperwork off', 20, 970, 380, 58, () => { o.mode = 'open'; }); else s.button('Turn training on', 20, 970, 380, 58, () => { o.mode = 'train'; });
    if (o.mode === 'train') s.text(`Wrong answers so far: ${o.missed}`, 1576, 998, 24, INK.dim, 500, 'right');
  }
  private quiz(s: Panel, q: { q: string; a: [string, string, string]; why: string }, top: number, right: () => void): void {
    let y = s.wrap(q.q, 44, top, 32, 1500) + 16; for (const a of shuffled(q, this.tries)) { const [t, no] = [a.text, this.wrong === a.text]; s.button(no ? `Not that one. ${t}` : t, 40, y, 1520, 72, () => { if (a.right) { this.wrong = ''; this.tries++; this.shop.sound.beep(740, 0.12); right(); } else { if (this.wrong !== t) this.o.missed++; this.wrong = t; this.shop.sound.beep(220, 0.2); } }, false); y += 84; }
    if (this.wrong) s.wrap(q.why, 44, y + 24, 28, 1500, INK.on);
  }
  private walk(s: Panel): void {
    const { o } = this, n = Math.min(o.walk, WALK.length - 1), w = WALK[n], done = o.walk >= WALK.length;
    s.text(`Stop ${n + 1} of ${WALK.length}. ${BAYS.find((b) => b.id === w.bay)!.name}`, 44, 112, 26, INK.dim, 1000); s.text(done ? 'You have seen the whole job' : w.title, 44, 160, 46, INK.text, 1500, 'left', true);
    if (done) { let y = 230; for (const t of ['Letter, requirements, sums, drawings, material, parts, tests, moving, stacking, evidence, launch. Every step exists because someone lost a rocket without it.', 'Now the work starts. First the design book: twelve sums that say whether this rocket can do what the letter asks.']) y = s.wrap(t, 44, y, 32, 1500) + 20; s.button('Open the design book', 40, y + 20, 520, 80, () => this.open('sums'), true); s.button('Walk it again', 580, y + 20, 360, 80, () => { o.walk = 0; this.open('walk'); }); return; }
    let y = 226; for (const t of w.talk) y = s.wrap(t, 44, y, 31, 1500) + 16; s.box(20, y, W - 40, H - y - 20, INK.card); this.quiz(s, w.quiz, y + 44, () => { o.walk++; this.open('walk'); });
  }
  private sums(s: Panel): void {
    const { o } = this, q = SUMS[this.line]; SUMS.forEach((c, i) => { const y = 92 + i * 62, m = o.marked[c.id], has = c.id in o.sums; s.button('', 20, y, 560, 56, () => { this.line = i; this.typed = ''; this.help = false; }); s.box(20, y, 560, 56, i === this.line ? '#35556f' : INK.card); s.dot(46, y + 28, 9, m ? m.ok ? INK.good : INK.bad : INK.line); s.text(c.title, 70, y + 29, 24, INK.text, 310); s.text(has ? `${o.sums[c.id]} ${c.unit}` : '–', 566, y + 29, 26, has ? INK.text : INK.dim, 180, 'right', true); });
    const x = 600; s.box(x, 92, 980, 740, INK.card); s.text(q.title, x + 24, 128, 34, INK.text, 920, 'left', true); let y = s.wrap(q.ask, x + 24, 178, 28, 930) + 8; for (const g of q.given) { s.dot(x + 34, y, 4, INK.on); y = s.wrap(g, x + 50, y, 25, 900, INK.dim) + 3; }
    y += 14; if (this.help) { y = s.wrap(q.hint, x + 24, y, 25, 560, INK.text) + 6; s.wrap(`Same sum, other numbers. ${q.example}`, x + 24, y, 24, 560, INK.on); } else s.button('How would you think about it?', x + 24, y - 6, 420, 54, () => { this.help = true; });
    const m = o.marked[q.id]; if (m) s.wrap(m.says, x + 24, 730, 26, 570, m.ok ? INK.good : INK.bad);
    // The keypad. Real keys work too.
    this.keypad(s, 1210, 420, q.unit, () => this.write());
    s.wrap(this.says || (o.sized ? 'The board signed this book. The rocket can do the job, with margin to grow.' : 'Use any calculator you like. The board wants the reasoning right and the number close.'), 24, 878, 27, 1060, this.bad ? INK.bad : o.sized ? INK.good : INK.dim);
    s.button(o.sized ? 'Go on to the test plan' : 'Put it before the board', 1210, 852, 370, 80, () => { if (o.sized) { this.open('proof'); return; } const ok = board.size(o), bad = SUMS.filter((c) => !o.marked[c.id].ok); this.tell(ok ? '' : `The board disagrees with ${bad.length} ${bad.length === 1 ? 'line' : 'lines'}. Open each red one to see what they said.`, !ok); if (!ok) this.line = SUMS.indexOf(bad[0]); }, true);
  }
  private opName(p: PartId, op: string): string { const at = ARTICLES.find((a) => `stand:${a.id}` === op); return at ? `Stand: ${at.short.toLowerCase()}` : RECIPES[p as RecipeId].ops.find((q) => q.id === op)!.name; }
  private proof(s: Panel): void {
    const { o } = this; s.text('For each thing the rocket must do, pick the test that would fail if it could not.', 24, 108, 27, INK.dim, 1550);
    NEEDS.forEach((n, i) => { const y = 128 + i * 37; s.box(20, y, W - 40, 34, INK.card); s.text(n.says, 36, y + 18, 22, INK.text, 640); s.text(part(n.part).name, 820, y + 18, 19, INK.dim, 130, 'right'); const all = [...n.options].map((op, k) => ({ op, at: Math.sin(i * 7.7 + k * 41) })).sort((a, b) => a.at - b.at); all.forEach(({ op }, k) => s.button(this.opName(n.part, op), 834 + k * 248, y + 2, 242, 30, () => { o.proof[n.id] = op; o.matched = false; this.says = ''; }, o.proof[n.id] === op)); });
    s.wrap(this.says || (o.matched ? 'Agreed. The readiness review will ask for exactly these.' : 'A test that passes good and bad parts alike proves nothing.'), 24, 958, 26, 1130, this.bad ? INK.bad : o.matched ? INK.good : INK.dim);
    s.button(o.matched ? 'Go on to the build plan' : 'Put it before the board', 1210, 940, 370, 80, () => { if (o.matched) { this.open('plan'); return; } const no = board.match(o); this.tell(no ?? '', !!no); }, true);
  }
  private plan(s: Panel): void {
    const { o } = this, p = plan(o.order), X = 640, scale = 700 / Math.max(SHORTEST, p.weeks, 1), row = 41; s.text('Each crew works down its list, one job at a time. A job waits for what it needs.', 24, 104, 25, INK.dim, 900); s.text(`${p.stuck.length ? 'Cannot finish' : `${p.weeks} weeks`}. The date allows ${SHORTEST}.`, 1576, 104, 27, p.stuck.length || p.weeks > SHORTEST ? INK.bad : INK.good, 600, 'right', true);
    for (let w = 0; w <= SHORTEST; w += 4) { s.box(X + w * scale, 126, 2, 19 * row, INK.line); s.text(String(w), X + w * scale + 6, 130, 17, INK.dim); }
    o.order.forEach((id, i) => { const t = task(id), y = 138 + i * row, b = p.bars.find((q) => q.id === id), crit = o.critical.includes(id), move = (d: number) => { const j = i + d; [o.order[i], o.order[j]] = [o.order[j], o.order[i]]; o.planned = false; this.says = ''; }; s.box(20, y, 600, row - 4, this.pick === id ? '#35556f' : INK.card); s.dot(38, y + 19, 8, TINT[t.crew]); s.text(t.name, 56, y + 20, 21, INK.text, 330); s.text(`${t.weeks} wk`, 452, y + 20, 19, INK.dim, 60, 'right'); s.button('▲', 466, y + 2, 72, row - 8, i ? () => move(-1) : null); s.button('▼', 544, y + 2, 72, row - 8, i < o.order.length - 1 ? () => move(1) : null);
      if (b) { s.box(X + b.from * scale, y + 5, (b.to - b.from) * scale, row - 14, TINT[t.crew]); if (crit) s.path([[X + b.from * scale, y + row - 6], [X + b.to * scale, y + row - 6]], INK.text, 4); } else s.text('waits for something that never comes', X + 10, y + 20, 19, INK.bad, 500); s.button(crit ? 'Critical' : 'Has slack', 1440, y + 2, 140, row - 8, () => { o.critical = crit ? o.critical.filter((c) => c !== id) : [...o.critical, id]; o.planned = false; this.says = ''; }, crit); });
    (Object.entries(TINT) as [Crew, string][]).forEach(([c, tint], i) => { s.dot(40 + i * 210, 940, 9, tint); s.text({ buy: 'Buying', structures: 'Structures', engines: 'Engines', avionics: 'Avionics', integration: 'Integration' }[c], 58 + i * 210, 941, 22, INK.dim); });
    s.wrap(this.says || (o.planned ? 'Approved. The shop will follow this plan.' : 'Move the jobs until it can work and nobody waits for nothing. Then mark the critical path.'), 24, 988, 25, 1130, this.bad ? INK.bad : o.planned ? INK.good : INK.dim);
    s.button(o.planned ? 'Start the engine design' : 'Put it before the board', 1210, 950, 370, 80, () => { if (o.planned) { this.onGo(next(this.shop.program.state).go); return; } const no = board.schedule(o); this.tell(no ?? '', !!no); }, true);
  }
  private sign(s: Panel): void {
    const { o } = this, name = part(this.job).name, list = SIGN_ON[this.job]!; s.text(`Sign on: ${name}`, 44, 128, 44, INK.text, 1500, 'left', true);
    if (o.signed[this.job]) { let y = s.wrap(`${this.says ? `${this.says} ` : ''}You are signed on. The bench is yours, and so is what you leave in the part.`, 44, 210, 32, 1500) + 30; const no = gate(this.shop.program.state, this.job); if (no) y = s.wrap(no, 44, y, 28, 1500, INK.bad) + 20; s.button('Go and do it', 40, y, 460, 84, () => this.onGo({ place: 'part', id: this.job }), true); return; }
    if (this.asked >= list.length) {
      const q = drill(this.job, this.salt); s.text('Last one. Work it out. If you miss, the numbers change.', 44, 184, 26, INK.dim, 1500); s.box(20, 220, W - 40, 620, INK.card); s.text(q.title, 44, 262, 34, INK.text, 1100, 'left', true); let y = s.wrap(q.ask, 44, 318, 30, 1100) + 12; for (const g of q.given) { s.dot(54, y, 4, INK.on); y = s.wrap(g, 72, y, 27, 1070, INK.dim) + 6; }
      y += 18; if (this.says) y = s.wrap(this.says, 44, y, 27, 1100, INK.bad) + 14; if (this.help) s.wrap(q.hint, 44, y, 27, 1100, INK.on); else s.button('How would you think about it?', 44, y - 8, 440, 58, () => { this.help = true; });
      this.keypad(s, 1210, 262, q.unit, () => this.work()); s.button('Read the library first', 40, 872, 420, 70, () => this.onGo({ place: 'part', id: this.job })); return;
    }
    const n = this.asked; s.text(`Question ${n + 1} of ${list.length}, then a sum. A wrong answer explains itself and starts you over.`, 44, 184, 26, INK.dim, 1500); s.box(20, 220, W - 40, 620, INK.card);
    this.quiz(s, list[n], 272, () => { if (this.slipped) { this.slipped = false; this.asked = 0; } else this.asked++; }); if (this.wrong) this.slipped = true;
    s.button('Read the library first', 40, 872, 420, 70, () => this.onGo({ place: 'part', id: this.job }));
  }
  private slipped = false;
  private ready(s: Panel): void {
    const { o } = this, { state } = this.shop.program; s.text('For every requirement: what was tested, and what it said. Read it. Then put your name to it.', 24, 108, 27, INK.dim, 1550);
    NEEDS.forEach((n, i) => { const y = 128 + i * 37, saw = board.shown(state, n.id), sel = this.pick === n.id; s.button('', 20, y, 1090, 34, () => { this.pick = n.id; }); s.box(20, y, W - 40, 34, sel ? '#35556f' : INK.card); s.text(n.says, 36, y + 18, 21, INK.text, 560); s.text(saw ? `${this.opName(n.part, o.proof[n.id] ?? n.best)}: ${saw}` : 'No evidence. This test was not done.', 612, y + 18, 18, saw ? INK.dim : INK.bad, 500); s.button('Proven', 1130, y + 2, 190, 30, saw ? () => { board.sign(state, n.id, 'proven'); } : null, o.ready[n.id] === 'proven'); s.button('I accept the risk', 1328, y + 2, 246, 30, () => { board.sign(state, n.id, 'risk'); }, o.ready[n.id] === 'risk'); });
    const n = NEEDS.find((q) => q.id === this.pick), left = NEEDS.filter((q) => !o.ready[q.id]).length; if (n) { s.box(20, 940, 1150, 104, INK.card); s.wrap(board.shown(state, n.id) ?? 'Nobody has done this test on the part in the rocket.', 40, 966, 23, 1110); }
    s.wrap(left ? `${left} still open.` : 'Every line has a name on it.', 1200, 966, 28, 370, left ? INK.dim : INK.good); s.button('Back to the rocket', 1200, 986, 380, 58, () => this.shop.travel('hangar'), !left);
  }
}
