import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EXAMS, type ExamId } from '../sim/clues';
import { ASKS, EXPERT, clockOf, examine, giveUp, jobName, jobs, nameOf, present, reading, rivalOf, stories, suppose, suspects, type Case, type Suspect } from '../sim/inquiry';
import type { Notes, RecipeId } from '../sim/shop/process';
import { modeById, type ModeId } from '../sim/modes';
import { dollars } from '../sim/money';
import { CHANNELS, channel, type ChannelId, type Trace } from '../sim/plant';
import { INK, Panel } from '../vr/panel';
import { add, box, darkMetal, paint, type Shop } from './kit';
import { onBench } from './process-models';
import { RocketModel } from './rocket';

const W = 1600, H = 1060, PLAN = '#7f98ab', IDEA = '#79c0ff';
type Page = 'tape' | 'lab' | 'made' | 'story';
export const GROUPS = [...new Set(CHANNELS.map((c) => c.system))];
const WINDOWS: [string, number][] = [['All of it', 1e9], ['Last 60 s', 60], ['Last 12 s', 12], ['Last 3 s', 3]];
/** What the sensor adds. The same every time you look. */
const hiss = (i: number, k: number): number => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };

/** One reading against the clock: where it was meant to be, where it was, and what a story says it would have been. */
export function strip(s: Panel, id: ChannelId, real: Trace, plan: Trace, x: number, y: number, w: number, h: number, t0: number, t1: number, more: { idea?: Trace | null; upTo?: number; marks?: { ch: ChannelId; t: number }[]; at?: number | null; small?: boolean } = {}): void {
  const c = channel(id), n = CHANNELS.indexOf(c), size = more.small ? 19 : 22, top = y + (more.small ? 30 : 34), tall = h - (more.small ? 36 : 42); s.box(x, y, w, h, '#0b1218'); s.text(c.name, x + 10, y + 18, size, INK.dim, w * (more.small ? 0.52 : 0.58));
  const idx: number[] = []; for (let i = 0; i < real.t.length; i++) if (real.t[i] >= t0 - 1e-6 && real.t[i] <= t1 + 1e-6) idx.push(i); if (!idx.length) return;
  const seen = idx.filter((i) => real.t[i] <= (more.upTo ?? 1e9)), lists = [real.v[id], plan.v[id], ...(more.idea ? [more.idea.v[id]] : [])]; let lo = Infinity, hi = -Infinity; for (const l of lists) for (const i of idx) { lo = Math.min(lo, l[i]); hi = Math.max(hi, l[i]); } const room = Math.max(0, c.step * 4 - (hi - lo)) / 2 + (hi - lo) * 0.06; lo -= room; hi += room;
  const X = (t: number) => x + 6 + ((t - t0) / Math.max(1e-6, t1 - t0)) * (w - 12), Y = (v: number) => top + tall - ((v - lo) / (hi - lo)) * tall, line = (l: number[], ink: string, wide: number, which = idx, shake = 0) => { if (which.length > 1) s.path(which.map((i): [number, number] => [X(real.t[i]), Y(l[i] + hiss(i, n) * shake)]), ink, wide); };
  line(plan.v[id], PLAN, 2); if (more.idea) line(more.idea.v[id], IDEA, 3); line(real.v[id], INK.on, more.small ? 2 : 2.5, seen, c.hiss);
  for (const m of more.marks ?? []) if (m.ch === id && m.t >= t0 && m.t <= t1) { s.path([[X(m.t), top - 4], [X(m.t), top + tall]], INK.text, 3); s.dot(X(m.t), top - 2, 7, INK.text); }
  const at = more.at ?? seen.map((i) => real.t[i]).at(-1); if (more.at != null && more.at >= t0 && more.at <= t1) s.path([[X(more.at), top], [X(more.at), top + tall]], '#4a657c', 1.5);
  if (at !== undefined) { let i = idx[0]; for (const j of idx) if (real.t[j] <= at) i = j; s.text(reading(id, real.v[id][i] + hiss(i, n) * c.hiss), x + w - 10, y + 18, size, INK.text, w * 0.38, 'right', true); }
}

/** Parts that live inside the engine are laid out on their own, all steps done. */
const WHOLE: Partial<Record<string, Notes>> = { injector: { body: '347', loaded: true, joined: true, brazed: true, drilled: true }, chamber: { liner: 'copper', cut: true, plated: true, manifolds: true }, /* The housing burst, so what is left is the shaft and what turned on it. */ pump: { shaft: 22, shaftMetal: 'Inconel 718', impeller: 'Titanium', ox: 100, fuel: 100, wheel: 'Inconel 718', cage: 'Glass and Teflon', seals: 'fitted', ring: 'Bronze', fitted: true }, valves: { body: '316', finish: 5, seal: 'Teflon', built: true, opens: true }, gasgen: { metal: '316', mix: 3, burned: 1, duct: 'Tube with a bellows', spark: 'Spark torch, two exciters' } };
/** After a loss: the recordings, the pieces, the records of how each was made, and a board that wants to know. */
export class InquiryStation {
  readonly panel = new Panel(W, H, 1.75); page: Page = 'tape';
  private group = GROUPS[0]; private span = 0; private at: number | null = null; private pick: Suspect = 'pad'; private sheet = 0; private idea: { mode: ModeId; trace: Trace } | null = null; private flown = false; private says = ''; private bad = false; private system = ''; private n = 0; private sure = false;
  private readonly table = new THREE.Group(); private readonly pieces = new Map<Suspect, THREE.Mesh>(); private readonly homes = new Map<Suspect, THREE.Vector3>(); private laid = -1;
  constructor(private readonly shop: Shop) { shop.scene.add(this.panel.mesh, this.table); shop.hands.touchable.add(this.panel.mesh); this.panel.mesh.visible = this.table.visible = false; }
  get case(): Case | null { return this.shop.program.state.inquiry ?? null; }
  get spot(): { x: number; z: number; yaw: number } { return { x: 9.5, z: 21.3, yaw: Math.PI }; }
  place(): void {
    const s = this.spot, put = (o: THREE.Object3D, x: number, y: number, z: number, turn = 0) => { const at = new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw); o.position.set(s.x + at.x, y, s.z + at.z); o.rotation.set(0, s.yaw + turn, 0); }; put(this.panel.mesh, 0, 1.5, -1.35); put(this.table, 1.62, 0, -0.35, -Math.PI / 2 + 0.25); this.lay();
  }
  open(): void { this.page = 'tape'; this.says = ''; this.idea = null; this.at = null; this.shop.travel('inquiry'); }
  /** What was fished out of the sea, on a table. Burned and bent, every piece, so the bending says nothing. */
  private lay(): void {
    const c = this.case; if (!c || this.laid === c.flight) return; this.laid = c.flight; for (const m of this.pieces.values()) { this.shop.hands.touchable.delete(m); m.geometry.dispose(); } this.pieces.clear(); this.table.clear();
    const list = suspects(c).filter((p) => p !== 'pad'), wide = 7, deep = Math.ceil(list.length / wide), leg = darkMetal(); box(this.table, 2.3, 0.05, 1.02, 0, 0.8, 0, paint(0xd8dcda, 0.05, 0.6), 0.012); for (const x of [-1.05, 1.05]) for (const z of [-0.42, 0.42]) box(this.table, 0.06, 0.78, 0.06, x, 0.39, z, leg);
    const model = new RocketModel(), soot = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.25, roughness: 0.78, side: THREE.DoubleSide });
    list.forEach((id, i) => {
      let g = model.parts[id as keyof typeof model.parts]; if (!g.children.length) g = onBench(id as RecipeId, WHOLE[id] ?? {}); g.position.set(0, 0, 0); g.updateMatrixWorld(true); const bits: THREE.BufferGeometry[] = [];
      g.traverse((o) => { if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || Array.isArray(o.material)) return; const raw = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()) as THREE.BufferGeometry; for (const k of Object.keys(raw.attributes)) if (k !== 'position' && k !== 'normal') raw.deleteAttribute(k); raw.applyMatrix4(o.matrixWorld); const tone = ((o.material as THREE.MeshStandardMaterial).color ?? new THREE.Color(0x888888)), count = raw.attributes.position.count, col = new Float32Array(count * 3); for (let k = 0; k < count; k++) col.set([tone.r, tone.g, tone.b], k * 3); raw.setAttribute('color', new THREE.BufferAttribute(col, 3)); bits.push(raw); });
      if (!bits.length) return; const all = mergeGeometries(bits)!; for (const b of bits) b.dispose(); all.computeBoundingBox(); const size = all.boundingBox!.getSize(new THREE.Vector3()), k = 0.25 / Math.max(size.x, size.y, size.z), mid = all.boundingBox!.getCenter(new THREE.Vector3()); all.translate(-mid.x, -mid.y, -mid.z); all.scale(k, k, k);
      const p = all.attributes.position, col = all.attributes.color, a = i * 2.4 + c.flight; for (let v = 0; v < p.count; v++) { const x = p.getX(v), y = p.getY(v), z = p.getZ(v), wave = Math.sin(x * 21 + a) * 0.014 + Math.sin(x * 47 + z * 38 + a * 2) * 0.005, dark = 0.05 + 0.3 * Math.max(0, Math.sin(x * 34 + a) * Math.cos(z * 41 + y * 29 + a * 1.7)); p.setXYZ(v, x, y + wave, z + Math.cos(x * 17 + a * 3) * 0.009); col.setXYZ(v, col.getX(v) * dark + 0.01, col.getY(v) * dark * 0.95 + 0.009, col.getZ(v) * dark * 0.9 + 0.008); }
      all.computeVertexNormals(); all.computeBoundingBox(); const m = add(this.table, all, soot), home = new THREE.Vector3((i % wide - (wide - 1) / 2) * 0.32, 0.828 - all.boundingBox!.min.y, (Math.floor(i / wide) - (deep - 1) / 2) * 0.3); m.position.copy(home); m.rotation.y = Math.sin(a * 5) * 0.5; m.name = id;
      m.userData.target = { kind: 'free', first: 'turn', grab: () => { this.pick = id; this.sheet = 0; if (this.page === 'tape' || this.page === 'story') this.page = 'lab'; }, drop: () => {} }; this.pieces.set(id, m); this.homes.set(id, home); this.shop.hands.touchable.add(m);
    });
  }
  private tell(no: string | null, ok = ''): void { this.says = no ?? ok; this.bad = !!no; this.n++; this.shop.sound.beep(no ? 220 : 740, no ? 0.15 : 0.12); }

  update(here: boolean): void {
    this.panel.mesh.visible = here; this.table.visible = here && !!this.case; if (!here) return; const c = this.case;
    this.panel.draw(JSON.stringify([c && [c.flight, c.state, c.marks, c.exams.length, c.claim, c.back.length, c.rival], this.page, this.group, this.span, this.at, this.pick, this.sheet, this.idea?.mode, this.flown, this.says, this.system, this.n, this.sure]), (s) => {
      if (!c) { s.text('Investigation', 28, 60, 44, INK.text, 800, 'left', true); s.wrap('Nothing has been lost yet. When something is, everything that was recorded and every piece that was found comes here.', 28, 130, 30, 1300, INK.dim); return; }
      const over = c.state !== 'open'; ([['tape', 'Recordings'], ['lab', 'Pieces and lab'], ['made', 'How it was made'], ['story', over ? 'What happened' : 'Your story']] as [Page, string][]).forEach(([k, name], i) => s.button(name, 20 + i * 262, 16, 254, 56, () => { this.page = k; }, this.page === k));
      s.text(`${c.name}, flight ${c.flight}`, 1580, 34, 26, INK.text, 480, 'right', true); s.text(`Spent finding out: ${dollars(c.spent)}`, 1580, 62, 21, INK.dim, 480, 'right');
      if (this.page === 'tape') this.tape(s, c); else if (this.page === 'lab') this.lab(s, c); else if (this.page === 'made') this.made(s, c); else this.story(s, c);
    });
  }
  private tape(s: Panel, c: Case): void {
    GROUPS.forEach((g, i) => { const own = c.marks.filter((m) => channel(m.ch).system === g).length; s.button(own ? `${g} (${own})` : g, 20 + i * 158, 84, 152, 50, () => { this.group = g; }, this.group === g); }); WINDOWS.forEach(([name, w], i) => s.button(name, 990 + i * 149, 84, 143, 50, () => { this.span = i; }, this.span === i));
    const t0 = Math.max(c.trace.t[0], c.end - WINDOWS[this.span][1]), t1 = c.end, list = CHANNELS.filter((q) => q.system === this.group), cols = list.length > 5 ? 2 : 1, rows = Math.ceil(list.length / cols), h = Math.min(190, Math.floor((800 - (rows - 1) * 8) / rows)), w = cols === 2 ? 776 : 1560;
    list.forEach((q, i) => {
      const x = 20 + (i % cols) * 784, y = 146 + Math.floor(i / cols) * (h + 8); strip(s, q.id, c.trace, c.plan, x, y, w, h, t0, t1, { idea: this.idea?.trace, marks: c.marks, at: this.at });
      s.track(q.name, x, y, w, h, (k) => { const t = t0 + Math.max(0, Math.min(1, (k * w - 6) / (w - 12))) * (t1 - t0); this.at = t; if (c.state !== 'open') return; const near = c.marks.find((m) => m.ch === q.id && Math.abs(m.t - t) < (t1 - t0) * 0.02); if (near) c.marks.splice(c.marks.indexOf(near), 1); else { const old = c.marks.findIndex((m) => m.ch === q.id); if (old >= 0) c.marks.splice(old, 1); if (c.marks.length >= 3) c.marks.shift(); c.marks.push({ ch: q.id, t }); } });
    });
    s.dot(34, 976, 8, INK.on); s.text('What was recorded', 52, 976, 22, INK.dim, 220); s.dot(284, 976, 8, PLAN); s.text('What was planned', 302, 976, 22, INK.dim, 200); if (this.idea) { s.dot(524, 976, 8, IDEA); s.text(`If it was this: ${modeById(this.idea.mode).name.toLowerCase()}`, 542, 976, 22, INK.dim, 700); s.button('Take it off', 1390, 952, 190, 46, () => { this.idea = null; }); }
    s.text(`Showing ${clockOf(t0)} to ${clockOf(t1)}`, 20, 1016, 24, INK.dim, 360); const m = [...c.marks].sort((a, b) => a.t - b.t).map((q) => `${channel(q.ch).name} at ${clockOf(q.t)}`).join(', '); s.text(c.state !== 'open' ? '' : m ? `Marked: ${m}` : 'Press a line where it first left its plan. You can mark three readings.', 390, 1016, 24, INK.text, 1190);
  }
  private who(s: Panel, c: Case, press: (p: Suspect) => void, on: Suspect | undefined, y = 90, h = 42): void { suspects(c).forEach((p, i) => s.button(nameOf(p), 20 + (i % 2) * 262, y + Math.floor(i / 2) * (h + 6), 256, h, () => press(p), on === p)); }
  private lab(s: Panel, c: Case): void {
    this.who(s, c, (p) => { this.pick = p; }, this.pick); const x = 570; s.text(nameOf(this.pick), x, 118, 38, INK.text, 1000, 'left', true); s.text(this.pick === 'pad' ? 'No piece of this. The console kept its own log. The bench can play it back.' : 'Pick it up from the table to look at it. The lab sees more.', x, 158, 24, INK.dim, 1000);
    EXAMS.forEach((e, i) => { const y = 188 + Math.floor(i / 2) * 124, at = x + (i % 2) * 508, had = c.exams.find((q) => q.part === this.pick && q.exam === e.id), can = c.state === 'open' && !had && (this.pick !== 'pad' || e.id === 'bench'); s.box(at, y, 500, 116, INK.card); s.button(e.name, at + 10, y + 10, 330, 50, can ? () => this.send(c, e.id) : null, false); s.text(had ? 'Done' : dollars(e.cost), at + 484, y + 35, 25, had ? INK.good : INK.text, 130, 'right', true); s.wrap(e.what, at + 14, y + 80, 19, 474, INK.dim); });
    s.text('What the lab has found', x, 588, 28, INK.text, 600, 'left', true); const all = [...c.exams].reverse(), own = all.slice(this.sheet * 6, this.sheet * 6 + 6); if (!all.length) s.text('Nothing has been sent yet.', x, 628, 24, INK.dim);
    own.forEach((e, i) => { const y = 614 + i * 62; s.box(x, y, 1010, 56, INK.card); s.text(`${nameOf(e.part)}, ${EXAMS.find((q) => q.id === e.exam)!.name.toLowerCase()}`, x + 14, y + 16, 19, INK.dim, 980); s.text(e.saw, x + 14, y + 39, 22, INK.text, 984); });
    if (all.length > 6) { s.button('Newer', 1290, 566, 136, 40, this.sheet ? () => { this.sheet--; } : null); s.button('Older', 1434, 566, 146, 40, (this.sheet + 1) * 6 < all.length ? () => { this.sheet++; } : null); }
  }
  private send(c: Case, exam: ExamId): void { const was = c.spent; examine(c, this.pick, exam); this.shop.program.settleLab(was); this.sheet = 0; this.n++; this.shop.sound.beep(620, 0.12); }
  private made(s: Panel, c: Case): void {
    this.who(s, c, (p) => { this.pick = p; this.sheet = 0; }, this.pick); const x = 570, p = this.pick, x2 = p === 'pad' ? null : c.rocket.parts[p], log = p === 'pad' ? [] : c.rocket.work[p as keyof typeof c.rocket.work]?.log ?? []; s.text(nameOf(p), x, 118, 38, INK.text, 700, 'left', true);
    if (x2) s.text(`Made by ${x2.maker || 'nobody on record'}`, 1580, 118, 24, INK.dim, 300, 'right'); if (!log.length) { let y = 180; y = s.wrap(p === 'pad' ? 'The switches were thrown by hand, and nobody wrote it down. The console did. Ask the lab to play it back.' : x2!.history.length ? 'There is no step by step record. What was written down:' : 'Nothing was written down.', x, y, 26, 1000, INK.dim) + 10; for (const t of (x2?.history ?? []).slice(-12)) y = s.wrap(t, x, y, 24, 1000) + 8; for (const [k, v] of Object.entries(x2?.measured ?? {}).slice(0, 8)) { s.text(`${k}: ${Number(v).toFixed(3)}`, x, y, 22, INK.dim); y += 30; } return; }
    const each = 9, pages = Math.ceil(log.length / each); this.sheet = Math.min(this.sheet, pages - 1); log.slice(this.sheet * each, this.sheet * each + each).forEach((e, i) => { const y = 148 + i * 92; s.box(x, y, 1010, 86, INK.card); s.text(`${this.sheet * each + i + 1}. ${e.name}`, x + 14, y + 20, 23, INK.text, 980, 'left', true); s.text(e.set || 'Nothing to set', x + 14, y + 46, 20, INK.dim, 984); s.text(e.saw, x + 14, y + 70, 21, INK.text, 984); });
    s.button('Earlier', 1110, 984, 230, 54, this.sheet ? () => { this.sheet--; } : null); s.button('Later', 1350, 984, 230, 54, this.sheet < pages - 1 ? () => { this.sheet++; } : null); s.text(`Page ${this.sheet + 1} of ${pages}`, x, 1011, 24, INK.dim);
  }
  private story(s: Panel, c: Case): void {
    const { claim } = c; if (c.state === 'solved' || c.state === 'told') { this.answer(s, c); return; } if (c.state === 'unknown') { s.text('Closed without an answer', 28, 130, 40, INK.text, 1400, 'left', true); s.wrap('Nobody knows what happened. It can happen again.', 28, 190, 30, 1400, INK.dim); return; }
    const systems = [...new Set(CLAIMS.map((m) => modeById(m).system))], open = this.system || (claim.mode ? modeById(claim.mode).system : systems[0]);
    s.text('1. What gave way', 24, 104, 26, INK.text, 500, 'left', true); systems.forEach((k, i) => s.button(k, 20, 126 + i * 46, 226, 42, () => { this.system = k; }, open === k)); stories(open).forEach((m, i) => s.button(modeById(m).name, 252, 126 + i * 46, 420, 42, () => { claim.mode = m; claim.against = undefined; c.rival = undefined; }, claim.mode === m));
    s.button(this.idea && this.idea.mode === claim.mode ? 'Look at it on the recordings' : 'Fly this story', 20, 596, 652, 50, claim.mode ? () => { if (this.idea?.mode !== claim.mode) { this.idea = { mode: claim.mode!, trace: suppose(c, claim.mode!) }; this.tell(null, 'Flown. The blue lines are what your story would have done.'); } this.page = 'tape'; } : null);
    s.text('2. Which part', 690, 104, 26, INK.text, 400, 'left', true); const list = suspects(c); list.forEach((p, i) => s.button(nameOf(p), 686 + (i % 2) * 154, 126 + Math.floor(i / 2) * 44, 149, 40, () => { claim.part = p; claim.step = undefined; }, claim.part === p));
    s.text('3. The job that left it that way', 1004, 104, 26, INK.text, 560, 'left', true); if (claim.part) { const all = jobs(claim.part), cols = all.length > 12 ? 2 : 1, rows = Math.ceil(all.length / cols), w = Math.floor(584 / cols) - 4, h = Math.min(44, Math.floor(520 / rows)); all.forEach((j, i) => s.button(jobName(j), 1000 + Math.floor(i / rows) * (w + 4), 126 + (i % rows) * h, w, h - 4, () => { claim.step = j; }, claim.step === j)); }
    // The board.
    s.box(20, 662, 1560, 378, INK.card); s.text('The board', 44, 692, 30, INK.text, 300, 'left', true); s.text(c.marks.length ? `You say it began with ${[...c.marks].sort((a, b) => a.t - b.t).map((m) => `${channel(m.ch).name.toLowerCase()} at ${clockOf(m.t)}`).join(', ')}.` : 'You have not marked where it began.', 220, 692, 23, INK.dim, 1340);
    let y = 736; if (this.says) y = s.wrap(this.says, 44, y, 29, 1500, this.bad ? INK.on : INK.good) + 6; else y = s.wrap(c.back.length ? c.back[c.back.length - 1] : 'Five people round a table. They will fly your story and hold it against what was recorded.', 44, y, 29, 1500, INK.dim) + 6;
    if (c.rival) { const r = rivalOf(c); if (r) r.choices.forEach((id, i) => s.button(channel(id).name, 44 + (i % 4) * 380, Math.max(y, 830) + Math.floor(i / 4) * 60, 370, 52, () => { claim.against = id; }, claim.against === id)); }
    s.text(c.back.length ? `Sent back ${c.back.length} time${c.back.length === 1 ? '' : 's'}.` : '', 44, 928, 23, INK.dim, 300);
    s.button('Take it to the board', 44, 960, 420, 64, () => { const no = present(c); this.sure = false; if (no) this.tell(no); else { this.tell(null, ''); this.shop.news('The board accepts your report.'); } }, true);
    s.button(`Bring in an expert, ${dollars(EXPERT)}`, 484, 960, 420, 64, c.back.length >= ASKS ? () => { if (!this.sure) { this.sure = true; this.tell(null, 'They will tell you what happened. You will not have worked it out. Press again to call them.'); return; } this.shop.program.seekHelp(); this.says = ''; } : null); if (c.back.length < ASKS) s.text(`After you have been sent back ${ASKS} times.`, 920, 992, 22, INK.dim, 300);
    if (this.shop.program.state.office.mode === 'open') s.button('Close it without an answer', 1240, 960, 320, 64, () => { giveUp(c); this.says = ''; });
  }
  private answer(s: Panel, c: Case): void {
    const { root } = c, m = modeById(root.mode); s.text(c.state === 'solved' ? 'The board accepts your report' : 'What the expert found', 28, 126, 40, c.state === 'solved' ? INK.good : INK.text, 1500, 'left', true); let y = 196; y = s.wrap(`${root.head}.`, 28, y, 34, 1500) + 8; y = s.wrap(`${root.why[0].toUpperCase()}${root.why.slice(1)}${/[.!?]$/.test(root.why) ? '' : '.'}`, 28, y, 30, 1500) + 24;
    for (const [a, b] of [['What gave way', m.name], ['Which part', nameOf(root.part)], ['The job that left it that way', jobName(root.step)], ['What it cost to find out', dollars(c.spent)], ['Times sent back', String(c.back.length)]]) { s.text(a, 28, y, 25, INK.dim, 420); s.text(b, 460, y, 27, INK.text, 1100); y += 46; }
    y += 20; s.wrap('This is the thing that ended this flight. If anything else is wrong with the rocket, it has not had its turn yet.', 28, y, 27, 1500, INK.on); s.button('Back to the hangar', 28, 960, 380, 64, () => this.shop.travel('hangar'), true); s.button('Look at the recordings', 424, 960, 380, 64, () => { this.idea = null; this.page = 'tape'; });
  }
}
const CLAIMS = [...new Set(['Tanks and body', 'Feed and helium', 'Engine', 'Turbopump', 'Steering', 'Power and computers', 'Parting', 'Weight and the pad'].flatMap(stories))];
