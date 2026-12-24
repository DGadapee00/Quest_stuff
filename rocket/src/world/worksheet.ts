import { check, type Sum, type Verdict } from '../sim/office/sizing';
import { INK, type Panel } from '../vr/panel';

/** A page of sums with a keypad: the list on the left, the one being worked on the right, and a sketch if there is one. */
export class Worksheet {
  /** Told each time a line is written. */ onWrite: () => void = () => {}; line = 0; typed = ''; help = false;
  reset(): void { this.line = 0; this.typed = ''; this.help = false; }
  get state(): unknown[] { return [this.line, this.typed, this.help]; }
  key(k: string, sums: Sum[], values: Record<string, number>): boolean {
    if (/^[0-9]$/.test(k) || (k === '.' && !this.typed.includes('.')) || (k === '-' && !this.typed)) this.typed = (this.typed + k).slice(0, 9); else if (k === 'Backspace') this.typed = this.typed.slice(0, -1); else if (k === 'Enter') this.write(sums, values); else return false; return true;
  }
  private write(sums: Sum[], values: Record<string, number>): void { const v = Number(this.typed); if (!this.typed || !Number.isFinite(v)) return; values[sums[this.line].id] = v; this.onWrite(); this.typed = ''; this.help = false; const blank = sums.findIndex((q) => !(q.id in values)); if (blank >= 0) this.line = blank; }
  /** `marks` null means every line is checked as soon as it is written. */
  draw(s: Panel, top: number, sums: Sum[], values: Record<string, number>, marks: Record<string, Verdict> | null, sketch?: (s: Panel, id: string, x: number, y: number, w: number, h: number) => boolean): void {
    this.line = Math.min(this.line, sums.length - 1); const q = sums[this.line], mark = (c: Sum) => marks ? marks[c.id] : c.id in values ? check(c, values[c.id]) : undefined;
    sums.forEach((c, i) => { const y = top + i * 74, m = mark(c); s.zone(c.title, 20, y, 470, 66, () => { this.line = i; this.typed = ''; this.help = false; }); s.box(20, y, 470, 66, i === this.line ? '#35556f' : INK.card); s.dot(44, y + 33, 9, m && c.id in values ? m.ok ? INK.good : INK.bad : INK.line); s.text(c.title, 66, y + 34, 23, INK.text, 270); s.text(c.id in values ? `${values[c.id]} ${c.unit}` : '–', 478, y + 34, 23, INK.text, 135, 'right', true); });
    const x = 510, wide = 1070, tall = 600; s.box(x, top, wide, tall, INK.card); s.text(q.title, x + 22, top + 32, 32, INK.text, 660, 'left', true); let y = s.wrap(q.ask, x + 22, top + 78, 26, 660) + 6; for (const g of q.given) { s.dot(x + 32, y, 4, INK.on); y = s.wrap(g, x + 48, y, 23, 636, INK.dim) + 3; } y += 10;
    const m = mark(q), drawn = sketch?.(s, q.id, 20, top + sums.length * 74 + 10, 470, tall - sums.length * 74 - 10); void drawn;
    if (this.help) y = s.wrap(q.hint, x + 22, y, 24, 660, INK.on) + 8; else { s.button('How would you think about it?', x + 22, y - 6, 400, 50, () => { this.help = true; }); y += 58; }
    if (m && q.id in values) s.wrap(m.says, x + 22, y + 4, 25, 660, m.ok ? INK.good : INK.bad);
    const kx = x + 706, ky = top + 20; s.box(kx, ky, 346, 66, '#0b1218'); s.text(this.typed || '0', kx + 330, ky + 34, 38, this.typed ? INK.text : INK.dim, 230, 'right', true); s.text(q.unit, kx + 14, ky + 34, 24, INK.dim, 100);
    ['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0', 'Backspace'].forEach((k, i) => s.button(k === 'Backspace' ? '⌫' : k, kx + (i % 3) * 117, ky + 78 + Math.floor(i / 3) * 68, 112, 62, () => { this.key(k, sums, values); })); s.button('−', kx, ky + 350, 112, 62, () => { this.key('-', sums, values); }); s.button('Write it down', kx + 117, ky + 350, 229, 62, this.typed ? () => this.write(sums, values) : null, !!this.typed);
  }
}
