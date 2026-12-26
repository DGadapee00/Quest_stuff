import * as THREE from 'three';
import { GROUPS, SHEETS, find, has, page, type Block, type Found, type Group } from '../sim/manual';
import { INK, Panel } from '../vr/panel';
import { bowtie } from './pid-symbol';
import type { Shop } from './kit';

const W = 900, H = 1180, L = 36, WIDE = W - 2 * L, TOP = 190, END = H - 96;
type View = 'sheet' | 'list' | 'find';
/** The guide. It opens on the page for wherever you are, and keeps up as you move, until you pick a page yourself. In the headset it floats beside you. On a screen it sits at the side of the window. */
export class Manual {
  readonly panel = new Panel(W, H, 0.6);
  open = false;
  /** The page for where the player is now. */ here: () => string = () => 'now';
  onShow: (open: boolean) => void = () => {};
  view: View = 'sheet';
  /** Set once you turn to a page yourself. */ private picked: string | null = null; private readonly back: string[] = [];
  private group: Group = 'Start'; private at = 0; private from = 0; words = ''; private shown = ''; private found: Found[] = []; private pages: [number, number][] = [];
  private readonly goal = new THREE.Vector3(); private readonly pivot = new THREE.Vector3(); private swung = 0; private yaw = 0; private settled = false; private wait = 0; private aimed = 'now';

  constructor(private readonly shop: Shop) { this.panel.mesh.visible = false; shop.hands.touchable.add(this.panel.mesh); }
  get id(): string { return this.picked ?? this.aimed; }
  /** Open it, on a page if you name one. */
  show(id?: string): void { if (id && has(id)) this.turn(id); else { this.picked = null; this.view = 'sheet'; this.back.length = 0; } this.aimed = this.here(); this.at = 0; this.shown = ''; this.settled = false; this.open = true; this.onShow(true); }
  hide(): void { this.open = false; this.panel.mesh.visible = false; this.shop.hands.releaseAll(); this.onShow(false); }
  toggle(): void { if (this.open) this.hide(); else this.show(); }
  private turn(id: string): void { if (this.view === 'sheet' && this.open) this.back.push(this.id); this.picked = id; this.view = 'sheet'; this.at = 0; this.shown = ''; }
  /** A key pressed while you are looking something up. */
  key(k: string): boolean { if (!this.open || this.view !== 'find') return false; if (k === 'Backspace') this.words = this.words.slice(0, -1); else if (k.length === 1 && this.words.length < 28) this.words += k.toLowerCase(); else return false; this.at = 0; return true; }
  /** Turn over. */
  leaf(by: number): void { this.at = Math.max(0, Math.min(this.last, this.at + by)); }
  private last = 0;

  /** Stay beside the player: a little to the right, facing them. It only moves when they have turned away or walked off, so it can be read and pressed. */
  follow(dt: number, camera: THREE.Object3D, rig: THREE.Object3D, inHeadset: boolean): void {
    const { mesh } = this.panel; mesh.visible = this.open && inHeadset; if (!mesh.visible) return; if (mesh.parent !== rig) rig.add(mesh);
    const head = camera.position, look = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ').y, off = Math.atan2(Math.sin(look - this.yaw), Math.cos(look - this.yaw)), gone = Math.hypot(mesh.position.x - head.x, mesh.position.z - head.z);
    if (!this.settled || Math.abs(off) > 1.15 || gone > 1.0 || gone < 0.35) { this.wait += dt; if (!this.settled || this.wait > 0.5) { this.yaw = look; this.goal.copy(head); this.wait = 0; } } else this.wait = 0;
    // It swings round you, the short way, and never through your face.
    const k = this.settled ? 1 - Math.exp(-dt * 7) : 1; this.settled = true; this.swung += Math.atan2(Math.sin(this.yaw - this.swung), Math.cos(this.yaw - this.swung)) * k; this.pivot.lerp(this.goal, k); mesh.position.set(0.42, -0.16, -0.58).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.swung).add(this.pivot); mesh.rotation.set(-0.12, this.swung - 0.62, 0, 'YXZ');
  }

  private rows(id: string): Block[] { return page(id).blocks(this.shop.program.state); }
  update(): void {
    if (!this.open) return; const { state } = this.shop.program, now = this.here(); if (now !== this.aimed) { this.aimed = now; if (!this.picked) { this.at = 0; this.shown = ''; } }
    const list = this.view === 'sheet' ? this.rows(this.id) : []; if (this.view === 'find' && this.words !== this.looked) { this.looked = this.words; this.found = find(this.words, state); }
    this.panel.draw(JSON.stringify([this.view, this.id, this.picked, this.at, this.words, this.group, this.from, list]), (s) => {
      s.text('Guide', L, 44, 34, INK.text, 130, 'left', true); s.button('Close', W - L - 110, 16, 110, 54, () => this.hide());
      ([['Where I am', this.view === 'sheet' && !this.picked, () => { this.picked = null; this.view = 'sheet'; this.at = 0; this.shown = ''; this.back.length = 0; }], ['Next step', this.view === 'sheet' && this.picked === 'now', () => this.turn('now')], ['All pages', this.view === 'list', () => { this.view = 'list'; this.at = 0; }], ['Look up', this.view === 'find', () => { this.view = 'find'; this.at = 0; }]] as [string, boolean, () => void][]).forEach(([t, on, go], i) => s.button(t, 172 + i * 141, 16, 135, 54, go, on));
      if (this.view === 'list') this.contents(s); else if (this.view === 'find') this.lookup(s); else this.sheet(s, list);
      if (this.last > 0) { s.button('Back', L, H - 78, 250, 60, this.at ? () => this.leaf(-1) : null); s.text(`${this.at + 1} of ${this.last + 1}`, W / 2, H - 47, 26, INK.dim, 200, 'center'); s.button('More', W - L - 250, H - 78, 250, 60, this.at < this.last ? () => this.leaf(1) : null, this.at < this.last); }
    });
  }
  private looked = '';

  private sheet(s: Panel, list: Block[]): void {
    const p = page(this.id); if (this.back.length) s.button('‹ Page before', L, 86, 190, 44, () => { this.picked = this.back.pop()!; this.at = 0; this.shown = ''; }); s.text(p.group, W - L, 108, 22, INK.dim, 300, 'right'); s.text(p.name, L, 156, 40, INK.text, WIDE, 'left', true);
    // Lay it out once without drawing, to see where each page ends. A heading never stands alone at the bottom.
    const key = `${this.id}${JSON.stringify(list)}`; if (key !== this.shown) {
      const first = this.shown === ''; this.shown = key; const high = list.map((b) => s.ghost(() => this.block(s, b, 0))); this.pages = []; let from = 0, y = TOP;
      list.forEach((b, i) => { const need = b.k === 'head' && list[i + 1] ? high[i] + high[i + 1] : high[i]; if (y + need > END && i > from) { this.pages.push([from, i]); from = i; y = TOP; } y += high[i]; }); this.pages.push([from, list.length]);
      if (first) { const now = list.findIndex((b) => b.k === 'step' && b.is === 'now'), on = this.pages.findIndex(([a, b]) => now >= a && now < b); this.at = this.id !== 'now' && on > 0 ? on : 0; }
    }
    this.last = this.pages.length - 1; this.at = Math.min(this.at, this.last); const [a, b] = this.pages[this.at]; let y = TOP; for (const q of list.slice(a, b)) y += this.block(s, q, y);
  }
  /** Draw one block with its top at y. Says how tall it is. */
  private block(s: Panel, b: Block, y: number): number {
    if (b.k === 'head') { s.text(b.t.length > 60 ? '' : b.t, L, y + 34, 29, INK.on, WIDE, 'left', true); return b.t.length > 60 ? s.wrap(b.t, L, y + 24, 31, WIDE) - y : 60; }
    if (b.k === 'text') return s.wrap(b.t, L, y + 20, 27, WIDE) - y + 4; if (b.k === 'note') return s.wrap(b.t, L, y + 16, 23, WIDE, INK.dim) - y + 6;
    if (b.k === 'link') { s.button('', L, y + 6, WIDE, 52, () => this.turn(b.to)); s.text(b.t, L + 20, y + 33, 26, INK.text, WIDE - 70, 'left', true); s.text('›', W - L - 26, y + 31, 34, INK.dim, 30, 'center'); return 64; }
    if (b.k === 'pair') { if (b.a === '·') { s.dot(L + 12, y + 20, 5, INK.on); return s.wrap(b.b, L + 34, y + 20, 26, WIDE - 34) - y + 2; } const left = b.a.length > 34 ? 300 : 250; const one = s.wrap(b.a, L, y + 20, 25, left - 14, '#ffd9bd'), two = s.wrap(b.b, L + left, y + 20, 25, WIDE - left); return Math.max(one, two) - y + 4; }
    if (b.k === 'step') { const done = b.is === 'done', now = b.is === 'now', paint = () => { s.text(done ? '✓' : String(b.n), L + 24, y + 26, 25, now ? '#1c1208' : done ? INK.good : INK.dim, 40, 'center', true); let q = s.wrap(b.t, L + 62, y + 26, 27, WIDE - 72, now ? '#1c1208' : done ? INK.dim : INK.text); if (b.more && !done) q = s.wrap(b.more, L + 62, q - 4, 22, WIDE - 72, now ? '#1c1208' : INK.dim); return q; }; if (now) { const q = s.ghost(paint); s.box(L, y + 4, WIDE, q - y - 14, INK.on); } return paint() - y; }
    return b.k === 'art' && b.id === 'symbols' ? this.symbols(s, y) : this.tag(s, y);
  }
  private symbols(s: Panel, y: number): number { ([['hand', 'By hand', 'A bar'], ['remote', 'From the screen', 'A circle'], ['auto', 'By the clock', 'A diamond'], ['relief', 'By itself', 'A spring']] as const).forEach(([k, who, hat], i) => { const x = L + 100 + i * 209; s.box(x - 98, y + 6, 196, 178, INK.card); bowtie(s, k, x, y + 78, false, false, INK.card); s.text(who, x, y + 128, 24, INK.text, 184, 'center', true); s.text(hat, x, y + 158, 21, INK.dim, 184, 'center'); }); return 200; }
  private tag(s: Panel, y: number): number { s.box(L, y + 6, WIDE, 190, INK.card); const at = [250, 316, 404, 494]; [['P', 'pressure'], ['T', 'gauge'], ['1', 'oxygen'], ['03', 'number 3']].forEach(([a, b], i) => { s.text(a, L + at[i], y + 66, 68, i % 2 ? INK.text : INK.on, 90, 'center', true); const x = L + 90 + i * 216; s.path([[L + at[i], y + 106], [x, y + 140]], INK.dim, 2); s.text(b, x, y + 162, 25, i % 2 ? INK.text : INK.on, 200, 'center'); }); s.text('–', L + 360, y + 62, 56, INK.dim, 40, 'center'); return 212; }

  private contents(s: Panel): void {
    GROUPS.forEach((g, i) => s.button(g, L + i * 139, 92, 133, 50, () => { this.group = g; this.at = 0; }, this.group === g)); const list = SHEETS.filter((q) => q.group === this.group), per = 12; this.last = Math.ceil(list.length / per) - 1; this.at = Math.min(this.at, this.last);
    list.slice(this.at * per, (this.at + 1) * per).forEach((q, i) => this.line(s, q.id, q.name, q.says, 162 + i * 76));
  }
  private line(s: Panel, id: string, name: string, says: string, y: number, tall = 70): void { s.button('', L, y, WIDE, tall, () => { this.turn(id); this.back.length = 0; }); s.box(L, y, WIDE, tall, INK.card); s.text(name, L + 18, y + 24, 27, INK.text, WIDE - 36, 'left', true); s.text(says.length > 105 ? `${says.slice(0, 103)}…` : says, L + 18, y + 51, 21, INK.dim, WIDE - 36); }
  /** Letters to press, for a hand without a keyboard. */
  private lookup(s: Panel): void {
    s.box(L, 92, WIDE, 60, '#0b1218'); s.text(this.words || 'Type a word: kbaud, valve, torque', L + 18, 123, 28, this.words ? INK.text : INK.dim, WIDE - 40);
    ['qwertyuiop', 'asdfghjkl', 'zxcvbnm&'].forEach((row, r) => [...row].forEach((k, i) => s.button(k, L + r * 40 + i * 83, 166 + r * 60, 77, 54, () => { this.key(k); }))); s.button('space', L + 80, 346, 380, 54, () => { this.key(' '); }); s.button('rub out', L + 470, 346, 178, 54, () => { this.key('Backspace'); }); s.button('clear', L + 654, 346, 174, 54, () => { this.words = ''; this.at = 0; });
    const list = this.found, per = 5; this.last = Math.max(0, Math.ceil(list.length / per) - 1); this.at = Math.min(this.at, this.last); if (!list.length) { s.text(this.words.trim().length < 2 ? '' : 'Nothing under that. Try one word, or fewer letters.', L, 440, 26, INK.dim, WIDE); return; }
    list.slice(this.at * per, (this.at + 1) * per).forEach((q, i) => { const y = 416 + i * 132; if (q.id === 'words') { s.box(L, y, WIDE, 126, INK.card); s.text(q.name, L + 18, y + 24, 26, '#ffd9bd', WIDE - 36, 'left', true); const size = [22, 20, 18, 16].find((z) => s.ghost(() => s.wrap(q.says, L + 18, y + 52, z, WIDE - 36)) < y + 140) ?? 15; s.wrap(q.says, L + 18, y + 52, size, WIDE - 36); } else { s.button('', L, y, WIDE, 126, () => { this.turn(q.id); this.back.length = 0; }); s.text(q.name, L + 18, y + 26, 27, INK.text, WIDE - 80, 'left', true); s.text('›', W - L - 26, y + 60, 36, INK.dim, 30, 'center'); s.wrap(q.says.length > 170 ? `${q.says.slice(0, 168)}…` : q.says, L + 18, y + 56, 21, WIDE - 80, INK.dim); } });
  }
}
/** Two buttons that ride on the back of the left hand, so the guide is never further than a glance at your wrist. */
export class Wrist {
  readonly panel = new Panel(300, 170, 0.085);
  constructor(shop: Shop, private readonly manual: Manual, private readonly onNext: () => void) { this.panel.mesh.position.set(0, 0.045, 0.075); this.panel.mesh.rotation.x = -0.95; shop.hands.touchable.add(this.panel.mesh); }
  update(hand: THREE.Object3D | null): void { const { mesh } = this.panel; if (!hand) { mesh.visible = false; return; } if (mesh.parent !== hand) hand.add(mesh); mesh.visible = true; this.panel.draw(String(this.manual.open), (s) => { s.button(this.manual.open ? 'Close the guide' : 'Guide', 10, 10, 280, 70, () => this.manual.toggle(), true); s.button('Next step', 10, 90, 280, 70, this.onNext); }); }
}
