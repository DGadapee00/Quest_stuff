import * as THREE from 'three';
import { PARTS, inTolerance, limits, part, type Department, type PartId } from '../sim/catalog';
import { orderName } from '../sim/command';
import { dollars } from '../sim/money';
import { YOU, type Order, type Status } from '../sim/program';
import { isRecipe } from '../sim/shop';
import { next } from '../sim/office';
import { INK, Panel } from '../vr/panel';
import type { Place, Shop } from './kit';

const SAYS: Record<Status, string> = { todo: 'Not started', making: 'Being made', inspect: 'Inspect it', rework: 'Needs rework', ready: 'Ready to fit', installing: 'Being fitted', installed: 'In the rocket' };
const TINT: Record<Status, string> = { todo: INK.dim, making: '#79c0ff', inspect: INK.on, rework: INK.bad, ready: INK.text, installing: '#79c0ff', installed: INK.good };
const HALLS: [Department, string][] = [['structures', 'Structures'], ['engines', 'Engines'], ['avionics', 'Avionics']];
const ORDERS: [string, Order][] = [['Structures', 'structures'], ['Engines', 'engines'], ['Avionics', 'avionics'], ['Assembly', 'assembly']];

/** The chief engineer's board. It follows the player from place to place. */
export class CrewBoard {
  readonly panel = new Panel(1200, 1090, 1.1);
  private pick: PartId = 's1Tank';
  latest = { text: 'Give the crew something to do, or make a part yourself.', bad: false };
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
    const chosen = program.get(this.pick);
    this.panel.draw(JSON.stringify([state.books, here, this.pick, this.latest, this.listening, state.onPad, next(state).text, jobs, PARTS.map((p) => program.get(p.id).status), chosen]), (s) => {
      const places: [string, Place][] = [['Lathe', 'lathe'], ['Mill', 'mill'], ['Electronics', 'bench'], ['Oxygen joint', 'joint'], ['Workshop', 'process'], ['Assembly', 'hangar'], ['Flight room', 'space'], ['Launch pad', 'pad']], ahead = next(state).text; places.unshift(['Office', 'office'], ['Development', 'dev'], ['Engineering', 'eng']); places.splice(-2, 0, ['Test stand', 'stand']); places.push(['Investigation', 'inquiry']);
      places.forEach(([label, place], i) => s.button(label, 20 + i * 89.5, 16, 87, 60, () => travel(place), here === place));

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
  show(id: PartId): void { this.pick = id; }
}
