import * as THREE from 'three';
import { BOX_FEE, CHANGES, CHANNELS, CONTROLS, DIALS, IDEAS, LIMITS, LOOKS, MENDS, PLACES, PRICE, PUSHES, REASONS, RISKY, SORTS, STEPS, TRIALS, VOLUMES, WEAK, before, body, buildOne, change, checkBox, did, fireOne, lineNote, lives, lookWith, mend, mounted, newFlyer, objection, odd, packet, proofs, reopen, review, reviewOf, showMe, sign, sumsOf, ten, trace, tryBox, type Look, type ReviewId, type Run, type Setting, type Step, type Who } from '../sim/dev';
import { STEP_SEAT } from '../sim/office';
import { person, staffed } from '../sim/office/team';
import { INK, Panel } from '../vr/panel';
import type { Shop } from './kit';
import { Worksheet } from './worksheet';

const W = 1600, H = 1060, SHORT: Record<Step, string> = { concept: 'Which rocket', srr: 'Requirements', loads: 'Loads', pdr: 'Preliminary', flaws: 'Cracks', engine: 'Engine', pogo: 'Pogo', cdr: 'Critical', trr: 'Readiness', box: 'Computer', ten: 'Ten engines' };
const WHY: Record<Step, string> = {
  concept: 'Four ways to put 150 kg in orbit. Pick one, and say what is wrong with each of the others. The sums tell you.',
  srr: review('srr').intro, pdr: review('pdr').intro, cdr: review('cdr').intro, trr: review('trr').intro,
  loads: 'The air pushes hardest 70 seconds up. Which of these are on the rocket at that moment, and which of those come and go?',
  flaws: 'Every part has cracks in it, too small to see. For each of these, how do you make sure that none of them kills it?',
  engine: 'Something is wrong with this design. Nobody knows what. Take it away from its normal settings, one or two at a time, until it shows.',
  pogo: 'If the oxygen line and the body of the rocket ever ring at the same note, each feeds the other. Move one of them.',
  box: 'Two computers from one drawing. Be cruel to the twin, which never flies. Be gentle with the other one.',
  ten: 'Each engine that will fly has had one short run. All ten are inside every limit. One of them should not fly.',
};
/** The development desk: everything between an idea and a rocket worth trusting. */
export class DevStation {
  readonly panel = new Panel(W, H, 1.75); step: Step = 'concept'; sums = false;
  private readonly sheet = new Worksheet(); private says = ''; private bad = false; private n = 0; private show: { run: Run; t: number } | null = null;
  constructor(private readonly shop: Shop) { this.sheet.onWrite = () => { this.says = ''; }; shop.scene.add(this.panel.mesh); shop.hands.touchable.add(this.panel.mesh); this.panel.mesh.visible = false; }
  private get s() { return this.shop.program.state; } private get d() { return this.s.dev; } private get shut() { return did(this.d, this.step); }
  get spot(): { x: number; z: number; yaw: number } { return { x: -3.05, z: 14.9, yaw: Math.PI / 2 }; }
  open(step?: Step): void { if (step) this.go(step); this.shop.travel('dev'); }
  place(): void { const s = this.spot, at = new THREE.Vector3(0, 1.5, -1.35).applyAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw); this.panel.mesh.position.set(s.x + at.x, at.y, s.z + at.z); this.panel.mesh.rotation.set(0, s.yaw, 0); }
  forget(): void { this.says = ''; this.show = null; this.sums = false; this.sheet.reset(); }
  go(step: Step, sums = false): void { this.step = step; this.sums = sums; this.says = ''; this.bad = false; this.sheet.reset(); }
  private tell(no: string | null, ok = ''): void { this.says = no ?? ok; this.bad = !!no; this.shop.sound.beep(no ? 220 : 740, no ? 0.15 : 0.12); }
  private store() { return this.d.sums[this.step] ??= {}; }
  key(k: string): boolean { return this.sums && !this.shut && this.sheet.key(k, sumsOf(this.d, this.step), this.store()); }
  /** A choice on a page that is still open. */
  private set = (f: () => void) => this.shut ? null : () => { f(); this.says = ''; this.n++; };
  private pay(k: number): boolean { if (this.shop.program.broke) { this.tell('There is no money left.'); return false; } this.shop.program.pay(k, 'test'); return true; }

  update(dt: number, here: boolean): void {
    this.panel.mesh.visible = here; const r = this.show; if (r) { r.t += dt * Math.max(3, r.run.at.secs / 14); this.shop.sound.run('dev engine', { pitch: 44, loud: here ? 0.05 * r.run.at.press / 100 : 0, rough: 0.8, hiss: 0.08, color: 700 }); if (r.t >= r.run.ran) { this.show = null; this.tell(r.run.ok ? null : r.run.saw, r.run.saw); if (!r.run.ok) this.shop.sound.clank(0.7, 0.25); } } if (!here) return;
    this.panel.draw(JSON.stringify([this.step, this.sums, this.sheet.state, this.says, this.n, this.d, this.show && Math.floor(this.show.t * 4), this.s.office.mode]), (p) => {
      STEPS.forEach(([k], i) => p.button(did(this.d, k) ? `${SHORT[k]} ✓` : SHORT[k], 20 + i * 142, 16, 138, 50, () => this.go(k), this.step === k));
      const has = sumsOf(this.d, this.step).length > 0; p.text(STEPS.find(([k]) => k === this.step)![1], 24, 104, 36, INK.text, 560, 'left', true); if (has) { p.button('The work', 1250, 80, 160, 48, () => this.go(this.step), !this.sums); p.button('Sums', 1420, 80, 160, 48, () => this.go(this.step, true), this.sums); }
      if (this.sums && has) this.sheet.draw(p, 145, sumsOf(this.d, this.step), this.store(), null); else { const r = reviewOf(this.step); if (r) this.lines(p, r); else this[this.step as 'concept'](p); }
      this.foot(p);
    });
  }
  private foot(p: Panel): void {
    const k = this.step, wait = before(this.s, k), o = this.s.office, other = !this.shut && staffed(o, STEP_SEAT[k]) ? `${person(STEP_SEAT[k]).name} is on this. You can still do it yourself. ` : ''; p.wrap(this.says || (this.shut ? 'Signed. To change anything, open it again. Then it has to be signed again.' : `${wait ? `${wait} ` : ''}${other}${WHY[k]}`), 24, 966, 26, 1010, this.bad ? INK.bad : this.says ? INK.good : INK.dim);
    if (this.shut) { p.button('Open it again', 1270, 960, 310, 76, () => { reopen(this.d, k); this.says = ''; }); return; }
    p.button('Stuck? Show me', 1060, 960, 220, 76, this.show ? null : () => { const t = showMe(this.d, k); this.sums = false; this.tell(null, t); }); p.button(o.mode === 'train' ? 'Sign it' : 'Sign it, right or wrong', 1290, 960, 290, 76, this.show ? null : () => { const no = sign(this.s, k); if (!no && k === 'flaws') this.shop.program.pay(LOOKS[this.d.look].fee, 'test'); this.tell(no, 'Signed.'); if (!no) this.shop.news(`${STEPS.find(([q]) => q === k)![1]}: signed.`); }, true);
  }

  // ---- paper
  private concept(p: Panel): void {
    const { d } = this; IDEAS.forEach((q, i) => {
      const x = 20 + i * 392, on = d.idea === q.id; p.box(x, 145, 384, 795, on ? '#35556f' : INK.card); p.text(q.name, x + 18, 178, 29, INK.text, 350, 'left', true); p.wrap(q.what, x + 18, 218, 22, 350, INK.dim);
      q.facts.forEach(([a, b], j) => { const y = 366 + j * 58; p.text(a, x + 18, y, 20, INK.dim, 350); p.text(b, x + 18, y + 25, 24, b === 'work it out' ? INK.on : INK.text, 350); }); p.button(on ? 'This one' : 'Pick this one', x + 18, 664, 348, 54, this.set(() => { d.idea = q.id; }), on);
      if (d.idea && !on) { p.text('Turned down because', x + 18, 738, 20, INK.dim, 350); REASONS.forEach(([r, name], j) => p.button(name, x + 18, 754 + j * 45, 348, 41, this.set(() => { d.why[q.id] = r; }), d.why[q.id] === r)); } else if (on) p.wrap(q.id === 'pumps' ? 'The usual shape for a small rocket, for good reasons.' : 'Are you sure? Work the sums.', x + 18, 758, 23, 350, INK.dim);
    });
  }
  private loads(p: Panel): void {
    const { d } = this; ['What pushes', 'Squeeze, kN', 'Bend, kN·m'].forEach((t, i) => p.text(t, [36, 560, 700][i], 160, 20, INK.dim, 200));
    PUSHES.forEach((q, i) => { const y = 180 + i * 95, now = d.sorted[q.id]; p.box(20, y, 1560, 88, INK.card); p.text(q.name, 36, y + (this.shut || now ? 30 : 44), 26, INK.text, 500); if (this.shut || now === q.right) p.text(q.why, 36, y + 64, 20, INK.dim, 860); p.text(q.axial ? String(q.axial) : '–', 600, y + 30, 27, INK.text, 90, 'center'); p.text(q.bend ? String(q.bend) : '–', 745, y + 30, 27, INK.text, 90, 'center'); SORTS.forEach(([k, name], j) => p.button(name, 920 + j * 218, y + 14, 210, 60, this.set(() => { d.sorted[q.id] = k; }), now === k)); });
  }
  private flaws(p: Panel): void {
    const { d } = this; RISKY.forEach((r, i) => { const y = 145 + i * 146, now = d.control[r.id]; p.box(20, y, 1560, 138, INK.card); p.text(r.name, 36, y + 28, 28, INK.text, 660, 'left', true); p.wrap(now === r.right ? r.why : r.facts, 36, y + 62, 21, 670, now === r.right ? INK.good : INK.dim); CONTROLS.forEach(([k, name], j) => p.button(name, 730 + (j % 2) * 424, y + 12 + Math.floor(j / 2) * 58, 416, 52, this.set(() => { d.control[r.id] = k; }), now === k)); });
    p.text('How do you look for cracks in the disc?', 24, 752, 24, INK.dim, 700); (Object.keys(LOOKS) as Look[]).forEach((l, i) => { const x = 20 + i * 523, q = LOOKS[l]; p.box(x, 772, 514, 165, d.look === l ? '#35556f' : INK.card); p.button(q.name, x + 14, 784, 486, 54, this.set(() => lookWith(d, l)), d.look === l); p.text(`Finds every crack over ${q.finds} mm. ${q.fee} thousand dollars.`, x + 18, 868, 22, INK.text, 480); const s = d.sums.flaws ?? {}; p.text('lives' in s || this.shut ? `${lives(q.finds).toFixed(0)} starts left, if one that size is there` : 'How many starts does that leave? See Sums.', x + 18, 902, 21, INK.dim, 480); });
  }
  private pogo(p: Panel): void {
    const { d } = this, X = (t: number) => 100 + (t / 130) * 900, Y = (f: number) => 880 - (f / 45) * 690, line = lineNote(d.liters, d.place); p.box(20, 145, 1010, 795, '#0b1218'); p.text('Hz', 36, 172, 22, INK.dim, 60); for (let f = 0; f <= 40; f += 10) { p.path([[X(0), Y(f)], [X(130), Y(f)]], 'rgba(255,255,255,.1)', 1); p.text(String(f), 84, Y(f), 21, INK.dim, 50, 'right'); } for (let t = 0; t <= 120; t += 30) p.text(`${t} s`, X(t), 912, 21, INK.dim, 80, 'center');
    const at = Array.from({ length: 66 }, (_, i) => i * 2); p.shapes([{ at: [...at.map((t): [number, number] => [X(t), Y(body(t))]), ...[...at].reverse().map((t): [number, number] => [X(t), Y(body(t) / 1.5)])], fill: 'rgba(255,107,107,.16)' }]); p.path(at.map((t) => [X(t), Y(body(t))]), INK.text, 5); p.text('The body, as the tanks empty', X(4), Y(body(0)) - 74, 23, INK.text, 420); p.text('too close', X(100), Y(body(100) / 1.22), 20, '#ff9c9c', 160);
    p.path([[X(0), Y(line)], [X(130), Y(line)]], INK.on, 5); p.text(`The oxygen line, ${line.toFixed(1)} Hz`, X(2), Y(line) + (line > 24 ? -24 : 28), 23, INK.on, 420); const hit = at.find((t) => body(t) >= line); if (hit !== undefined && line > body(0)) { p.dot(X(hit), Y(line), 11, INK.bad); p.text('They cross here', X(hit) + 18, Y(line) + 30, 22, INK.bad, 260); }
    p.text('A can of helium on the line', 1060, 175, 28, INK.text, 500, 'left', true); [null, ...VOLUMES].forEach((v, i) => p.button(v === null ? 'None' : v < 1 ? `${v * 1000} ml` : `${v} liters`, 1060 + (i % 2) * 262, 205 + Math.floor(i / 2) * 68, 254, 60, this.set(() => { d.liters = v; }), d.liters === v)); p.text('Where', 1060, 440, 28, INK.text, 500, 'left', true); PLACES.forEach((q, i) => p.button(q, 1060, 470 + i * 68, 516, 60, this.set(() => { d.place = i; }), d.place === i));
    p.wrap('Gas is a soft spring. The more of it, the lower the line rings. But below 5 Hz the line is so soft that the pump starves at the start, and the steering begins to feel it.', 1060, 710, 23, 510, INK.dim); p.wrap('This shook Titan II, Saturn V and others. On Apollo 13 it shut an engine down.', 1060, 868, 22, 510, INK.dim);
  }
  private lines(p: Panel, id: ReviewId): void {
    const { d } = this, r = review(id), all = packet(id, d.seed), mine = d.calls[id] ??= {}, high = Math.min(126, 795 / all.length), wide = r.calls.length > 2 ? 185 : id === 'pdr' ? 300 : 225, from = 1580 - r.calls.length * wide;
    all.forEach((l, i) => { const y = 145 + i * high, h = high - 8; p.box(20, y, 1560, h, INK.card); p.dot(38, y + h / 2, 7, mine[l.id] === undefined ? INK.line : INK.on); const told = this.shut || (mine[l.id] === l.right && this.says.startsWith('Called')), low = p.wrap(l.text, 60, y + (l.more || told ? 24 : h / 2 - (p.measure(l.text, 23) > from - 90 ? 15 : 0)), 23, from - 90); if (l.more) p.text(l.more, 60, low, 20, INK.dim, from - 90); if (told) p.text(l.why, 60, Math.min(y + h - 13, low + (l.more ? 27 : 0)), 19, INK.good, from - 90); r.calls.forEach((c, j) => p.button(c, from + j * wide, y + (h - 56) / 2, wide - 8, 56, this.set(() => { mine[l.id] = j; }), mine[l.id] === j)); });
  }

  // ---- metal
  private engine(p: Panel): void {
    const { d } = this, { shed } = d, on = mounted(shed), busy = !!this.show, k = (n: number) => `$${n.toFixed(0)}k`; p.text('Settings', 24, 162, 24, INK.dim, 300);
    DIALS.forEach((q, i) => { const y = 180 + i * 66; p.text(q.name, 24, y + 14, 20, INK.dim, 480); q.steps.forEach((v, j) => { const w = 490 / q.steps.length; p.button(q.show(v as never), 20 + j * w, y + 27, w - 6, 36, busy || this.shut ? null : () => { shed.at = { ...shed.at, [q.id]: v } as Setting; this.says = ''; }, shed.at[q.id] === v); }); });
    p.text(!on ? 'The stand is empty.' : on.dead ? `Engine ${on.no} is in pieces.` : `Engine ${on.no}, drawing ${on.design}. ${on.secs.toFixed(0)} s so far.`, 24, 598, 24, on && !on.dead ? INK.text : INK.on, 480); const n = odd(shed.at); p.text(n > 2 ? `${n} things away from normal at once. If it breaks, will you know why?` : `${n} away from normal`, 24, 628, 20, n > 2 ? INK.on : INK.dim, 480);
    p.button(`Build an engine, ${k(PRICE.engine)}`, 20, 648, 240, 60, busy || this.shut ? null : () => { if (this.pay(PRICE.engine)) { buildOne(shed); this.tell(null, `Engine ${shed.on} is on the stand, built to drawing ${shed.design}.`); } }); const fee = PRICE.run + PRICE.second * shed.at.secs; p.button(busy ? 'Running…' : `Fire it, ${k(fee)}`, 268, 648, 240, 60, busy || this.shut || !on || on.dead ? null : () => { if (!this.pay(fee)) return; const r = fireOne(d.seed, shed); if (typeof r === 'string') this.tell(r); else { this.show = { run: r, t: 0 }; this.says = ''; } }, !!on && !on.dead && !busy);
    p.text('Runs', 24, 730, 20, INK.dim, 100); const past = shed.runs.slice(busy ? -7 : -6, busy ? -1 : undefined); past.reverse().forEach((r, i) => { const y = 746 + i * 32, old = r.design !== shed.design; p.dot(34, y + 14, 6, r.ok ? INK.good : INK.bad); p.text(`${r.no}. Engine ${r.engine}: ${r.at.press}%, ${r.at.mix}${r.at.inlet === 'low' ? ', low inlet' : ''}${r.at.starts > 1 ? `, ${r.at.starts} starts` : ''}${r.at.bomb ? ', charge' : ''}, ${r.ran.toFixed(0)} of ${r.at.secs} s`, 50, y + 14, 20, old ? '#6d8396' : INK.text, 455); });
    // The recorder.
    const run = this.show?.run ?? shed.runs.at(-1), upto = this.show?.t ?? run?.ran ?? 0, x = 530, w = 540; p.box(x, 145, w, 795, '#0b1218'); CHANNELS.forEach(([c, name, unit, top], i) => { const y = 160 + i * 156; p.text(name, x + 14, y + 12, 20, INK.dim, 260); p.path([[x + 14, y + 142], [x + w - 14, y + 142]], 'rgba(255,255,255,.18)', 1); if (!run) return; const N = 260, pts: [number, number][] = []; let last = 0; for (let j = 0; j <= N; j++) { const t = Math.min(upto, (j / N) * run.at.secs); last = trace(run, c, t); pts.push([x + 14 + (t / run.at.secs) * (w - 28), y + 142 - Math.max(0, Math.min(1, last / top)) * 112]); if (t >= upto) break; } p.path(pts, !this.show && run.weak && WEAK[run.weak].ch === c ? INK.bad : INK.on, 3); p.text(`${last.toFixed(0)} ${unit}`, x + w - 14, y + 12, 22, INK.text, 160, 'right'); }); if (!run) p.text('Nothing has been fired yet.', x + w / 2, 540, 24, INK.dim, w - 40, 'center');
    // The drawing, and what it still has to show.
    p.text(`Drawing ${shed.design}. A change costs ${k(PRICE.change)} and starts the count again`, 1090, 162, 20, INK.dim, 490); CHANGES.forEach(([c, name, more], i) => { const y = 180 + i * 49, has = shed.changes.includes(c), h = busy || this.shut ? null : () => { if (this.pay(PRICE.change)) { change(shed, c); this.tell(null, `Drawing ${shed.design}. ${more}.`); } }; p.button(name, 1090, y, 490, 44, h, has); });
    p.text('To show, all on one drawing', 1090, 646, 20, INK.dim, 490); if (!busy) proofs(shed).forEach((q, i) => { const y = 664 + i * 39; p.dot(1104, y + 16, 8, q.ok ? INK.good : INK.line); p.text(q.text, 1124, y + 17, 21, q.ok ? INK.good : INK.text, 340); p.text(q.more, 1578, y + 17, 20, INK.dim, 110, 'right'); });
  }
  private box(p: Panel): void {
    const { d } = this, { bench: b } = d, who: [Who, string, string][] = [['twin', 'The twin', 'It never flies'], ['flyer', 'The flight unit', 'It flies']];
    p.text('Test', 36, 200, 21, INK.dim, 200); who.forEach(([w, name, more], i) => { const x = 440 + i * 390, u = b[w]; p.text(name, x, 164, 27, INK.text, 260, 'left', true); p.text(more, x, 196, 20, INK.dim, 200); p.button(u.checked === null ? 'Does it work?' : u.checked ? 'It works' : 'Broken', x + 200, 150, 174, 54, this.shut ? null : () => { const t = checkBox(b, d.seed, w); this.tell(b[w].checked ? null : t, t); }, u.checked !== null); });
    TRIALS.forEach(([t, name, soft, hard], i) => { const y = 218 + i * 104; p.box(20, y, 1184, 96, INK.card); p.text(name, 36, y + 28, 25, INK.text, 390, 'left', true); p.text(`Flight: ${soft}`, 36, y + 56, 19, INK.dim, 390); p.text(`Hard: ${hard}`, 36, y + 80, 19, INK.dim, 390); who.forEach(([w], j) => (['flight', 'hard'] as const).forEach((l, n) => { const x = 440 + j * 390 + n * 190; p.button(`${l === 'flight' ? 'Flight' : 'Hard'}, $${BOX_FEE[l]}k`, x, y + 20, 184, 56, this.shut ? null : () => { if (!this.pay(BOX_FEE[l])) return; tryBox(b, w, t, l); this.says = ''; this.shop.sound.clank(l === 'hard' ? 0.5 : 0.25, 0.1); }, b[w].did[t] === l); })); });
    p.text(`Change the drawing, $${BOX_FEE.mend}k. Two new boxes are built, and both start again`, 36, 662, 22, INK.dim, 1150); MENDS.forEach(([m, name], i) => p.button(name, 20 + (i % 2) * 596, 684 + Math.floor(i / 2) * 66, 588, 58, this.shut ? null : () => { if (this.pay(BOX_FEE.mend)) { mend(b, m); this.says = ''; } }, b.mends.includes(m))); p.button(`Scrap the flight unit and build another, $${BOX_FEE.flyer}k`, 20, 830, 1184, 58, this.shut ? null : () => { if (this.pay(BOX_FEE.flyer)) { newFlyer(b); this.says = ''; } });
    p.box(1220, 145, 360, 795, '#0b1218'); p.text('Log', 1238, 170, 22, INK.dim, 200); let y = 206; for (const l of b.log.slice(-11)) { y = p.wrap(l, 1238, y, 20, 325, /stopped|broken/.test(l) ? INK.bad : INK.text) + 6; if (y > 920) break; }
  }
  private ten(p: Panel): void {
    const { d } = this, all = ten(d.seed), cols = LIMITS.map((_, i) => 300 + i * 320); LIMITS.forEach(([, name, unit, lo, hi], i) => { p.text(`${name}, ${unit}`, cols[i] + 145, 166, 24, INK.text, 300, 'center', true); p.text(lo ? `${lo} to ${hi} allowed` : `up to ${hi} allowed`, cols[i] + 145, 194, 19, INK.dim, 300, 'center'); });
    all.forEach((u, i) => { const y = 215 + i * 72, on = d.pick === i; p.box(20, y, 1560, 65, on ? '#35556f' : INK.card); p.button(on ? `${u.name}: off` : u.name, 30, y + 8, 230, 49, this.set(() => { d.pick = i; }), on); LIMITS.forEach(([k, , , lo, hi, digits], j) => { const x = cols[j], v = u[k]; p.text(v.toFixed(digits), x + 88, y + 33, 27, INK.text, 90, 'right'); p.path([[x + 110, y + 33], [x + 290, y + 33]], INK.line, 3); p.dot(x + 110 + ((v - lo) / (hi - lo)) * 180, y + 33, 8, INK.on); }); });
  }
}
