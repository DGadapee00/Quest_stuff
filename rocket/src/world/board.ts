import * as THREE from 'three';
import { PARTS, inTolerance, limits, part, type Department, type PartId } from '../sim/catalog';
import { orderName } from '../sim/command';
import { dollars } from '../sim/money';
import { YOU, type Order, type Status } from '../sim/program';
import { isRecipe } from '../sim/shop';
import { next, type Go } from '../sim/office';
import { path, type Mark } from '../sim/path';
import { INK, Panel } from '../vr/panel';
import type { Place, Shop } from './kit';

const SAYS: Record<Status, string> = { todo: 'Not started', making: 'Being made', inspect: 'Inspect it', rework: 'Needs rework', ready: 'Ready to fit', installing: 'Being fitted', installed: 'In the rocket' };
const TINT: Record<Status, string> = { todo: INK.dim, making: '#79c0ff', inspect: INK.on, rework: INK.bad, ready: INK.text, installing: '#79c0ff', installed: INK.good };
const HALLS: [Department, string][] = [['structures', 'Structures'], ['engines', 'Engines'], ['avionics', 'Avionics']];
const ORDERS: [string, Order][] = [['Structures', 'structures'], ['Engines', 'engines'], ['Avionics', 'avionics'], ['Assembly', 'assembly']];

type View = 'path' | 'crew' | 'places';
const PLACES: [string, Place, string][] = [['Office', 'office', 'Letter, design book, plans, reviews'], ['Development', 'dev', 'From idea to a rocket you can trust'], ['Engineering', 'eng', 'Bracket, interfaces, code, safe path'], ['Lathe', 'lathe', 'Turn the flange'], ['Mill', 'mill', 'Drill its bolt holes'], ['Electronics', 'bench', 'Solder the flight computer'], ['Workshop', 'process', 'Make the big parts, step by step'], ['Assembly', 'hangar', 'The crane and the rocket'], ['Oxygen joint', 'joint', 'Bolt the flange and test it'], ['Test stand', 'stand', 'Run engines and tanks'], ['Flight room', 'space', 'Customers, orbits, the Moon'], ['Launch pad', 'pad', 'Load, count down, launch'], ['Investigation', 'inquiry', 'Find out what broke']];

/** The chief engineer's board. It follows the player from place to place. It opens on the one thing to do next. */
export class CrewBoard {
  readonly panel = new Panel(1200, 1090, 1.1);
  private pick: PartId = 's1Tank'; view: View = 'path'; /** A chapter or a step you are looking at. Otherwise, where you are. */ private chapter: string | null = null; private mark: string | null = null; private seen = '';
  onHow: (go: Go) => void = () => {}; onGo: (go: Go) => void = () => {};
  latest = { text: 'The orange button is always your next step.', bad: false };
  onRollOut: () => void = () => {};
  onNewRocket: () => void = () => {};
  onMake: (id: PartId) => void = () => {};
  onNext: () => void = () => {};
  onTalk: (() => void) | null = null;
  listening = false;

  constructor(private readonly shop: Shop) { shop.scene.add(this.panel.mesh); shop.hands.touchable.add(this.panel.mesh); }
  place(at: THREE.Vector3, yaw: number): void { this.panel.mesh.position.copy(at); this.panel.mesh.rotation.set(0, yaw, 0); }

  update(here: Place): void {
    const { program, travel, news } = this.shop, { state } = program;
    const jobs = state.robots.map((r) => [r.order, r.job?.part, r.job?.kind, r.job && Math.floor((r.job.t / r.job.total) * 20)]);
    const chosen = program.get(this.pick), way = this.view === 'path' ? path(state) : null; if (way) { const at = `${way.chapters[way.chapter].id} ${way.mark}`; if (at !== this.seen) { this.seen = at; this.chapter = this.mark = null; } }
    this.panel.draw(JSON.stringify([state.books, here, this.pick, this.latest, this.listening, state.onPad, next(state).text, this.view, this.chapter, this.mark, state.office.mode, way && [way.done, way.chapter, way.mark, way.chapters.map((c) => c.marks.map((m) => [m.done, m.who]))], jobs, PARTS.map((p) => program.get(p.id).status), chosen]), (s) => {
      const look = PARTS.filter((p) => program.get(p.id).status === 'inspect').length; ([['path', 'My path'], ['crew', look ? `Crew and parts (${look} to inspect)` : 'Crew and parts'], ['places', 'Go somewhere']] as const).forEach(([v, label], i) => s.button(label, 20 + i * 389, 16, 382, 60, () => { this.view = v; this.chapter = this.mark = null; }, this.view === v));
      if (way) { this.path(s, way); return; } const ahead = next(state).text;
      if (this.view === 'places') { PLACES.forEach(([label, place, what], i) => { const x = 20 + (i % 2) * 584, y = 96 + Math.floor(i / 2) * 118; s.button('', x, y, 576, 108, () => travel(place)); if (here === place) s.box(x, y, 576, 108, '#35556f'); s.text(label, x + 24, y + 38, 31, INK.text, 520, 'left', true); s.text(here === place ? 'You are here' : what, x + 24, y + 76, 24, here === place ? INK.on : INK.dim, 530); }); s.box(20, 1020, 1160, 58, '#35556f'); s.text(`Next: ${ahead}`, 40, 1050, 27, INK.text, 860, 'left', true); s.button('Take me there', 920, 1026, 250, 46, () => this.onNext(), true); return; }

      const hall = part(this.pick).department;
      HALLS.forEach(([d, label], i) => { const own = PARTS.filter((p) => p.department === d), look = own.filter((p) => program.get(p.id).status === 'inspect').length; s.button(look ? `${label}, ${look} to inspect` : label, 20 + i * 191, 92, 185, 50, () => { this.pick = (own.find((p) => program.get(p.id).status === 'inspect') ?? own[0]).id; }, hall === d); });
      PARTS.filter((p) => p.department === hall).forEach((p, i) => {
        const y = 152 + i * 53, { status } = program.get(p.id);
        s.button('', 20, y, 570, 48, () => { this.pick = p.id; });
        s.box(20, y, 570, 48, this.pick === p.id ? '#35556f' : INK.card);
        s.text(p.name, p.sub ? 62 : 40, y + 25, 25, INK.text, 320, 'left', true); s.text(p.sub && status === 'ready' ? 'Signed off' : SAYS[status], 572, y + 25, 23, TINT[status], 190, 'right');
      });

      const spec = part(this.pick), { status } = chosen, x = 610;
      s.box(x, 92, 570, 534, INK.card);
      s.text(spec.name, x + 22, 126, 32, INK.text, 520, 'left', true);
      s.text(chosen.maker ? `Made by ${chosen.maker}${chosen.waived ? '. Accepted out of tolerance' : ''}` : `${spec.hours} shop hours, ${dollars(spec.price)}${spec.byHand ? '. You can make this one' : ''}`, x + 22, 164, 23, chosen.waived ? INK.bad : INK.dim, 520);
      spec.features.forEach((f, i) => {
        const y = 200 + i * 56, v = chosen.measured[f.id], ok = v !== undefined && inTolerance(f, v);
        s.text(f.label, x + 22, y + 14, 24, INK.text, 250); s.text(`${limits(f)} ${f.unit}`, x + 22, y + 38, 19, INK.dim, 250);
        s.text(v === undefined ? '–' : v.toFixed(f.digits), x + 440, y + 24, 30, v === undefined ? INK.dim : ok ? INK.good : INK.bad, 140, 'right', true);
        if (v !== undefined) s.text(ok ? 'OK' : 'Out', x + 460, y + 24, 23, ok ? INK.good : INK.bad, 90);
      });
      if (status === 'inspect') {
        const bad = program.badFeatures(this.pick).length > 0;
        s.button(bad ? 'Accept anyway' : 'Accept', x + 22, 546, 256, 62, () => { program.accept(this.pick); this.nextInspection(); }, !bad);
        s.button('Send back', x + 292, 546, 256, 62, () => { program.reject(this.pick); news(chosen.maker === YOU && isRecipe(this.pick) ? `${spec.name} is back on your bench.` : `${spec.name} sent back. A robot on ${spec.department} will rework it.`); this.nextInspection(); }, bad);
      } else if (status === 'installed' && !state.onPad) s.button('Take it out', x + 22, 546, 256, 62, () => { program.pull(this.pick); news(`${spec.name} is out, with anything stacked after it.`); });
      else if (status === 'ready') s.button('Inspect again', x + 22, 546, 256, 62, () => program.reopen(this.pick));
      else if ((status === 'todo' || status === 'rework') && spec.byHand) s.button('Make it by hand', x + 22, 546, 256, 62, () => { this.onMake(this.pick); });
      if (status === 'todo' && !state.onPad) { const idle = state.robots.find((r) => !r.job); const show = program.needsLesson(this.pick); s.button(show ? 'Crew has not learned it' : idle ? `Give to ${idle.name}` : 'Crew is busy', x + 292, 546, 256, 62, idle && !show ? () => program.order(idle.id, this.pick) : null); }

      state.robots.forEach((r, i) => {
        const y = 642 + i * 76, doing = r.job ? `${{ make: 'Making', rework: 'Reworking', install: 'Fitting' }[r.job.kind]} ${part(r.job.part).name.toLowerCase()}` : r.order ? `${orderName(r.order)}: ${PARTS.some((p) => p.department === r.order && program.get(p.id).status === 'todo' && program.needsLesson(p.id)) ? 'make one first, I will copy it' : 'nothing to do yet'}` : 'Waiting for orders';
        s.box(20, y, 1160, 70, INK.card); s.text(r.name, 40, y + 36, 30, INK.text, 90, 'left', true); s.text(doing, 135, y + (r.job ? 26 : 36), 23, INK.dim, 345);
        if (r.job) { s.box(135, y + 46, 330, 10, '#0b1218'); s.box(135, y + 46, 330 * Math.min(1, r.job.t / r.job.total), 10, INK.on); }
        ORDERS.forEach(([label, order], k) => s.button(label, 490 + k * 146, y + 8, 138, 54, state.onPad ? null : () => program.order(r.id, order), r.order === order));
        s.button('Stop', 1074, y + 8, 98, 54, r.order || r.job ? () => program.order(r.id, null) : null);
      });
      const { books } = state; s.box(20, 958, 1160, 50, INK.card); s.text(program.broke ? `Out of money, by ${dollars(-books.cash)}` : `Money left ${dollars(books.cash)}`, 40, 984, 28, program.broke ? INK.bad : INK.good, 330, 'left', true); ([['Building', books.build], ['Testing', books.test], ['Lost', books.lost], ['Earned', books.won]] as const).forEach(([a, b], i) => s.text(`${a} ${dollars(b)}`, 400 + i * 198, 984, 24, INK.dim, 185));
      s.box(20, 1020, 1160, 58, '#35556f'); s.text(`Next: ${ahead}`, 40, 1050, 27, INK.text, 860, 'left', true); s.button('Take me there', 920, 1026, 250, 46, () => this.onNext(), true);
      s.text(this.latest.text, 24, 912, 27, this.latest.bad ? INK.bad : INK.text, this.onTalk ? 620 : 790);
      if (this.onTalk) s.button(this.listening ? 'Listening' : 'Talk', 665, 882, 150, 62, this.onTalk, this.listening);
      if (state.onPad) s.button('Go to the pad', 830, 882, 350, 62, () => travel('pad'), true);
      else if (program.broke) s.button('Start a new program', 830, 882, 350, 62, () => this.onNewRocket(), true);
      else if (program.complete()) s.button('Roll out to the pad', 830, 882, 350, 62, () => this.onRollOut(), true);
      else s.button('Start a new rocket', 940, 882, 240, 62, () => this.onNewRocket());
    });
  }
  /** After signing one off, show the next one waiting. */
  private nextInspection(): void { const next = PARTS.find((p) => this.shop.program.get(p.id).status === 'inspect'); if (next) this.pick = next.id; }
  show(id: PartId): void { this.pick = id; this.view = 'crew'; }

  /** One thing to do, big. Under it the whole way to the launch, and how far along you are. */
  private path(s: Panel, p: ReturnType<typeof path>): void {
    const { state } = this.shop.program, now = p.chapters[p.chapter], on = now.marks[p.mark]; s.box(20, 92, 1160, 352, INK.card);
    s.text(`NEXT  ·  ${now.name}, step ${p.mark + 1} of ${now.marks.length}`, 46, 124, 24, INK.on, 700, 'left', true); s.text(`${p.done} of ${p.all} done`, 1154, 124, 24, INK.dim, 300, 'right');
    s.text(on.name, 46, 176, 48, INK.text, 1100, 'left', true); const y = s.wrap(p.text, 46, 230, 29, 1100); s.wrap(on.why, 46, y + 6, 25, 1100, INK.dim);
    s.button('Take me there', 46, 352, 520, 76, () => this.onNext(), true); s.button('Show me how', 584, 352, 300, 76, () => this.onHow(p.go)); if (state.onPad) s.button('Launch desk', 902, 352, 252, 76, () => this.shop.travel('pad')); else if (this.shop.program.broke) s.button('New program', 902, 352, 252, 76, () => this.onNewRocket(), true); else if (on.id === 'fit roll') s.button('Roll out', 902, 352, 252, 76, () => this.onRollOut(), true);
    // The line itself. Each chapter fills up as you go.
    const wide = 1160 / p.chapters.length, open = this.chapter ? p.chapters.find((c) => c.id === this.chapter) ?? now : now; p.chapters.forEach((c, i) => { const x = 20 + i * wide, w = wide - 7, k = c.marks.filter((m) => m.done).length / c.marks.length; s.button('', x, 460, w, 76, () => { this.chapter = c.id; this.mark = null; }); s.zone(`Chapter: ${c.name}`, x, 460, w, 76, () => { this.chapter = c.id; this.mark = null; }); s.box(x, 460, w, 76, c === open ? '#35556f' : INK.card); s.text(c.name, x + w / 2, 488, 23, c === now ? INK.on : k === 1 ? INK.good : INK.text, w - 12, 'center', true); s.box(x + 10, 514, w - 20, 10, '#0b1218'); if (k) s.box(x + 10, 514, Math.max(10, (w - 20) * k), 10, k === 1 ? INK.good : INK.on); });
    s.text(`${open.name}. ${open.says}`, 24, 566, 26, INK.text, 1150);
    const list = open.marks, cols = list.length > 21 ? 4 : list.length > 7 ? 3 : 2, w = 1160 / cols, tall = Math.min(56, 380 / Math.ceil(list.length / cols)); const picked = list.find((m) => m.id === this.mark);
    list.forEach((m, i) => { const x = 20 + Math.floor(i / Math.ceil(list.length / cols)) * w, q = 590 + (i % Math.ceil(list.length / cols)) * tall, is = m === on, h = tall - 6; s.zone(`Step: ${m.name}`, x, q, w - 8, h, () => { this.mark = m.id; }); s.box(x, q, w - 8, h, is ? INK.on : m === picked ? '#35556f' : INK.card); const ink = is ? '#1c1208' : m.done ? INK.dim : INK.text; s.text(m.done ? '✓' : String(i + 1), x + 24, q + h / 2 + 1, 22, is ? ink : m.done ? INK.good : INK.dim, 34, 'center', true); s.text(m.name, x + 48, q + h / 2 + 1, 24, ink, w - (m.who ? 122 : 70), 'left', is); if (m.who) s.text(m.who.replace('The ', ''), x + w - 20, q + h / 2 + 1, 19, is ? ink : INK.dim, 60, 'right'); });
    if (picked) this.about(s, picked, picked === on); else s.wrap(this.latest.text, 24, 1004, 25, 1150, this.latest.bad ? INK.bad : INK.dim);
  }
  private about(s: Panel, m: Mark, now: boolean): void { s.box(20, 978, 1160, 96, INK.card); s.text(`${m.name}${m.done ? ', done' : now ? '' : ', later'}`, 44, 1000, 26, INK.text, 640, 'left', true); s.wrap(m.why, 44, 1030, 21, 690, INK.dim); s.button('How', 760, 996, 130, 60, () => this.onHow(m.go)); s.button(m.done ? 'Look at it' : 'Go there', 906, 996, 250, 60, () => this.onGo(m.go), now); }
}
