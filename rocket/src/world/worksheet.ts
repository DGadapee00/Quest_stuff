import { check, type Sum, type Verdict } from '../sim/office/sizing';
import { INK, type Panel } from '../vr/panel';
import { Calculator, problem } from './problem';

/** A page of sums: the list on the left, the one being worked in the middle, the calculator on the right, and a sketch if there is one. */
export class Worksheet {
  /** Told each time a line is written. */ onWrite: () => void = () => {}; line = 0; help = 0; private readonly pad = new Calculator();
  reset(): void { this.go(0); }
  private go(line: number): void { this.line = line; this.help = 0; this.pad.clear(); }
  get state(): unknown[] { return [this.line, this.help, this.pad.state]; }
  key(k: string, sums: Sum[], values: Record<string, number>): boolean { return this.pad.key(k, this.write(sums, values)); }
  private write = (sums: Sum[], values: Record<string, number>) => (v: number, gaveUp = false): void => { values[sums[this.line].id] = v; this.onWrite(); if (gaveUp) { this.help = 2; return; } this.help = 0; const blank = sums.findIndex((q) => !(q.id in values)); if (blank >= 0) this.line = blank; };
  /** `marks` null means every line is checked as soon as it is written. */
  draw(s: Panel, top: number, sums: Sum[], values: Record<string, number>, marks: Record<string, Verdict> | null, sketch?: (s: Panel, id: string, x: number, y: number, w: number, h: number) => boolean): void {
    this.line = Math.min(this.line, sums.length - 1); const q = sums[this.line], mark = (c: Sum) => marks ? marks[c.id] : c.id in values ? check(c, values[c.id]) : undefined, step = 74, tall = 600;
    list(s, 20, top, 440, step, sums, values, this.line, mark, (i) => this.go(i), (v) => this.pad.calc.put(v));
    s.box(480, top, 1100, tall, INK.card); s.text(q.title, 502, top + 32, 32, INK.text, 600, 'left', true); problem(s, q, 502, top + 78, 600, tall - 92, this.help, () => { this.help++; }, q.id in values ? mark(q) : undefined);
    sketch?.(s, q.id, 20, top + sums.length * step + 10, 440, tall - sums.length * step - 10); this.pad.draw(s, 1124, top + 10, 440, tall - 20, q, this.write(sums, values));
  }
}

/** The lines of a page of sums. A number already written can be pressed, to use it in the next sum. */
export function list(s: Panel, x: number, top: number, w: number, step: number, sums: Sum[], values: Record<string, number>, line: number, mark: (c: Sum) => Verdict | undefined, go: (i: number) => void, use: (v: number) => void, who: (id: string) => string = () => ''): void {
  sums.forEach((c, i) => { const y = top + i * step, h = step - 6, m = mark(c), has = c.id in values; s.box(x, y, w, h, i === line ? '#35556f' : INK.card); s.dot(x + 22, y + h / 2, 9, has && m ? m.ok ? INK.good : INK.bad : INK.line); s.text(who(c.id) ? `${c.title} · ${who(c.id)}` : c.title, x + 42, y + h / 2 + 1, 22, INK.text, has ? w - 200 : w - 60); if (has) s.button(`${values[c.id].toLocaleString('en-US', { maximumFractionDigits: 6 })} ${c.unit}`, x + w - 148, y + 7, 140, h - 14, () => use(values[c.id])); s.zone(c.title, x, y, w - (has ? 150 : 0), h, () => go(i)); });
}
