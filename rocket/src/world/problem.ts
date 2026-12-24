import { answerTo, type Sum, type Verdict } from '../sim/office/sizing';
import { FORMULAS } from '../sim/formulas';
import { Calc, KEYS, numbers, show } from '../sim/calc';
import { INK, type Panel } from '../vr/panel';
import { WORKED } from '../sim/worked';
import data from './formulas.json';

interface Set { w: number; up: number; down: number; marks: number[][] }
const SET = data.set as unknown as Record<string, Set>, outlines: Path2D[] = [];
/** Write a typeset formula with its line at `y`. `size` is the height of a capital M in the type, near enough. Returns how wide it is. */
function formula(s: Panel, tex: string, x: number, y: number, size: number, color: string): number {
  const f = SET[tex], k = size / 1000; if (!f) return 0;
  for (const [g, sx, sy, mx, my] of f.marks) { if (g < 0) s.box(x + mx * k, y + my * k, sx * k, Math.max(1.5, sy * k), color); else s.fill(outlines[g] ??= new Path2D(data.glyphs[g]), [sx * k, 0, 0, sy * k, x + mx * k, y + my * k], color); }
  return f.w * k;
}

/** One sum set out to read: what is asked, what is known, the formula with its letters explained, and the verdict. Shrinks to fit the space. */
export function problem(s: Panel, q: Sum, x: number, top: number, w: number, h: number, help: number, onHelp: () => void, mark?: Verdict): void {
  const lay = (k: number): number => {
    let y = s.wrap(q.ask, x, top, 28 * k, w) + 6 * k; for (const g of q.given) { s.dot(x + 8, y, 4, INK.on); y = s.wrap(g, x + 24, y, 25 * k, w - 24, INK.dim) + 3; }
    const f = FORMULAS[q.title]; if (f) {
      const wide = Math.max(...f.tex.map((t) => SET[t].w)), size = Math.min(33 * k, ((w - 40) / wide) * 1000), high = f.tex.reduce((a, t) => a + ((SET[t].up + SET[t].down) / 1000) * size + 14, 14); y += 2; s.box(x - 6, y, w + 12, high, '#0f1a24'); let line = y + 14;
      for (const t of f.tex) { line += (SET[t].up / 1000) * size; formula(s, t, x + 14, line, size, INK.text); line += (SET[t].down / 1000) * size + 14; } y += high + 22 * k;
      let at = x; for (const [t, words] of f.key) { const small = 23 * k, sign = (SET[t].w / 1000) * small, need = sign + 10 + s.measure(words, 21 * k); if (at > x && at + need > x + w) { at = x; y += 30 * k; } formula(s, t, at, y + small * 0.3, small, INK.on); s.text(words, at + sign + 10, y, 21 * k, INK.dim); at += need + 26 * k; } y += 34 * k;
    }
    if (help) y = s.wrap(q.example ? `${q.hint} Same sum, other numbers: ${q.example}` : q.hint, x, y, 24 * k, w, INK.on) + 6; else { s.button('How would you think about it?', x, y - 8 * k, Math.min(w, 420 * k), 50 * k, onHelp); y += 62 * k; }
    if (help === 1) { s.button('Still stuck. Show me', x, y - 8 * k, Math.min(w, 420 * k), 50 * k, onHelp); y += 62 * k; }
    if (help > 1) { const how = WORKED[q.title], value = `${Number(q.answer.toFixed(Math.max(q.digits, 1))).toLocaleString('en-US')} ${q.unit}`; y = s.wrap(how ? `Key in ${how.replace(/([÷×+−])/g, ' $1 ').replace(/E −  ?/g, 'E−').replace(/\^2/g, '²').replace(/\^3/g, '³').replace(/\^4/g, '⁴')}. That gives ${value}.` : `The answer is ${value}. Work back from it and see where you turned off.`, x, y, 25 * k, w, INK.good) + 6; }
    return mark ? s.wrap(mark.says, x, y, 25 * k, w, mark.ok ? INK.good : INK.bad) : y;
  };
  let k = 1; while (k > 0.6 && s.ghost(() => lay(k)) > top + h) k -= 0.05; lay(k);
}

/** The calculator beside a sum. The numbers in the facts are keys too. */
export class Calculator {
  readonly calc = new Calc();
  get state(): unknown[] { return this.calc.state; }
  /** Back to an empty display. The last answer is kept. */
  clear(): void { this.calc.clear(); }
  /** Work the sum out and hand it over. Six figures are plenty. */
  private give(write: (v: number) => void): void { if (!this.calc.equals()) return; const v = Number(this.calc.ans.toPrecision(6)); this.calc.clear(); write(v); }
  /** A key on a real keyboard. Enter works out a sum first, and writes it down the second time. */
  key(k: string, write: (v: number) => void): boolean { if (k !== 'Enter') return this.calc.press(k); if (this.calc.open) this.calc.equals(); else this.give(write); return true; }
  draw(s: Panel, x: number, y: number, w: number, h: number, q: Sum, write: (v: number, gaveUp?: boolean) => void): void {
    const c = this.calc, v = c.value, facts = numbers(q.given).slice(0, 8), live = v !== null && c.open; s.box(x, y, w, 96, '#0b1218');
    const shut = c.keys.length ? c.unclosed.slice(0, 6) : '', gap = shut && s.measure(shut, 29); if (shut) s.text(shut, x + w - 14, y + 28, 29, INK.on, undefined, 'right'); s.text(c.text.length > 32 ? `…${c.text.slice(-31)}` : c.text || (c.last ? `Ans = ${show(c.ans)}` : '0'), x + w - 14 - (gap || 0), y + 28, c.keys.length ? 29 : 24, c.keys.length ? INK.text : INK.dim, w - 28 - (gap || 0), 'right', c.keys.length > 0);
    s.text(c.says || (live ? `= ${show(v)}` : c.done ? `${c.last.length > 30 ? `…${c.last.slice(-29)}` : c.last} =` : ''), x + w - 14, y + 70, c.says || c.done ? 21 : 30, c.says ? INK.bad : live ? INK.good : INK.dim, w - 130, 'right', live); s.text(q.unit, x + 14, y + 62, 22, INK.dim, 90); s.text('degrees', x + 14, y + 84, 15, INK.dim);
    let top = y + 104; const cw = (w - 18) / 4; facts.forEach((f, i) => s.button(f.label, x + (i % 4) * (cw + 6), top + Math.floor(i / 4) * 42, cw, 37, () => c.put(f.value))); if (facts.length) top += Math.ceil(facts.length / 4) * 42 + 4;
    const rows = KEYS.length / 6, step = Math.min(72, (y + h - 62 - top) / rows), kw = (w - 30) / 6;
    KEYS.forEach((k, i) => s.button(k, x + (i % 6) * (kw + 6), top + Math.floor(i / 6) * step, kw, step - 6, () => { c.press(k); }, k === '=' && v !== null && c.open)); s.button('Write it down', x, top + rows * step + 2, w * 0.54, 56, c.keys.length ? () => this.give(write) : null, v !== null && !c.open); s.button('Give up', x + w * 0.54 + 6, top + rows * step + 2, w * 0.46 - 6, 56, () => { c.clear(); write(answerTo(q), true); });
  }
}
