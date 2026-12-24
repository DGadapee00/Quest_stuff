/** A pocket scientific calculator. Angles are in degrees. A sum is a list of keys, so one press of delete takes one key back. */
const FN: Record<string, (x: number) => number> = {
  sin: (x) => Math.sin((x * Math.PI) / 180), cos: (x) => Math.cos((x * Math.PI) / 180), tan: (x) => Math.tan((x * Math.PI) / 180),
  'sin⁻¹': (x) => (Math.asin(x) * 180) / Math.PI, 'cos⁻¹': (x) => (Math.acos(x) * 180) / Math.PI, 'tan⁻¹': (x) => (Math.atan(x) * 180) / Math.PI,
  '√': Math.sqrt, '∛': Math.cbrt, ln: Math.log, log: Math.log10,
};
/** The keys, six to a row. */
export const KEYS = ['sin', 'cos', 'tan', 'sin⁻¹', 'cos⁻¹', 'tan⁻¹', '√', '∛', 'x²', 'xʸ', '(', ')', '7', '8', '9', '÷', 'ln', 'log', '4', '5', '6', '×', 'eˣ', 'π', '1', '2', '3', '−', 'EXP', 'Ans', '0', '.', '=', '+', 'Clear', '⌫'];
const TYPED: Record<string, string> = { '*': '×', '/': '÷', '-': '−', '^': 'xʸ', Backspace: '⌫', Delete: 'Clear' };

/** Works out a sum. Throws a plain sentence if it cannot. Brackets left open are closed, as on a real one. */
export function work(keys: string[], ans = 0): number {
  const t = keys.join('').match(/\d*\.?\d+(?:E−?\d+)?|\d+\.|(?:sin|cos|tan)⁻¹|sin|cos|tan|ln|log|Ans|./gu) ?? []; let i = 0;
  const atom = (): number => {
    const k = t[i++]; if (k === undefined) throw new Error('The sum stops half way.');
    if (k === '(') { const v = sum(); if (t[i] === ')') i++; else if (i < t.length) throw new Error('That does not read as a sum.'); return v; }
    if (k in FN) return FN[k](power()); if (k === 'π') return Math.PI; if (k === 'e') return Math.E; if (k === 'Ans') return ans;
    const v = Number(k.replace('−', '-')); if (!/^[\d.]/.test(k) || !Number.isFinite(v)) throw new Error('That does not read as a sum.'); return v;
  };
  // A power is worked from the right, and before a minus sign in front of it: −3² is −9.
  const power = (): number => { if (t[i] === '−') { i++; return -power(); } const v = atom(); if (t[i] !== '^') return v; i++; return v ** power(); };
  const product = (): number => { let v = power(); for (;;) { if (t[i] === '×') { i++; v *= power(); } else if (t[i] === '÷') { i++; const d = power(); if (d === 0) throw new Error('Nothing can be divided by zero.'); v /= d; } else if (i < t.length && !'+−)^'.includes(t[i])) v *= power(); else return v; } };
  const sum = (): number => { let v = product(); while (t[i] === '+' || t[i] === '−') v += t[i++] === '+' ? product() : -product(); return v; };
  const v = sum(); if (i < t.length) throw new Error(t[i] === ')' ? 'There is a bracket too many.' : 'That does not read as a sum.'); if (!Number.isFinite(v)) throw new Error('There is no such number.'); return v;
}
const plain = (v: number): string => { const a = Math.abs(v); if (a && (a >= 1e10 || a < 1e-4)) { const [m, e] = v.toExponential(7).split('e'); return `${Number(m)}E${Number(e)}`; } return String(Number(v.toPrecision(9))); };
/** A number as the calculator's own keys. */
const digits = (v: number): string[] => [...plain(v).replace(/-/g, '−')];
/** A number to read, with commas. */
export const show = (v: number): string => plain(v).replace(/-/g, '−').replace(/^(−?)(\d+)/, (_, s: string, n: string) => s + n.replace(/\B(?=(\d{3})+$)/g, ',')).replace('E', ' × 10^');

/** The numbers printed in a list of given facts, each with the word after it. Names such as "stage 1" and "line 3" are not numbers to work with. */
export function numbers(given: string[]): { label: string; value: number }[] {
  const out: { label: string; value: number }[] = [], UP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  for (const g of given) for (const m of g.matchAll(/(?<![\w.])(\d[\d,]*(?:\.\d+)?)(?: × 10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+))?( ?%| ?°[FC]?| (?!and\b|to\b|of\b|for\b|at\b|per\b|times\b|across\b|deep\b|in vacuum|in,)[A-Za-z][^\s,.()]*)?/gu)) {
    if ((/\b(stage|line|lines) $/i.test(g.slice(0, m.index)) && m[1].length === 1) || /^ stainless/.test(m[3] ?? '')) continue;
    const e = m[2] ? Number([...m[2]].map((c) => c === '⁻' ? '-' : UP.indexOf(c)).join('')) : 0, value = Number(`${m[1].replace(/,/g, '')}e${e}`), label = m[0].trim(); if (value !== 1 && !out.some((q) => q.label === label)) out.push({ label, value });
  }
  return out;
}

export class Calc {
  keys: string[] = []; ans = 0; says = ''; /** The last sum worked, as it was keyed. */ last = ''; private fresh = false;
  get state(): unknown[] { return [this.keys.join(''), this.ans, this.says, this.last, this.fresh]; }
  get text(): string { return this.keys.join(''); }
  /** Brackets still open. They close by themselves at the end, so the display shows them. */
  get unclosed(): string { return ')'.repeat(Math.max(0, this.text.split('(').length - this.text.split(')').length)); }
  /** What it comes to so far, or null while it is not yet a sum. */
  get value(): number | null { if (!this.keys.length) return null; try { return work(this.keys, this.ans); } catch { return null; } }
  /** Whether anything is still to be worked out. */
  get open(): boolean { return !this.fresh && !/^−?[\d.]+(E−?\d+)?$/.test(this.text); }
  /** The display shows a finished answer. */ get done(): boolean { return this.fresh; }
  clear(): void { this.keys = []; this.says = ''; this.fresh = false; }
  /** Put a number in. After a finished number it starts a new one, because two numbers side by side are not a sum. */
  put(v: number): void { this.says = ''; if (this.fresh || /[\d.πeE)s]/.test(this.text.slice(-1))) this.keys = []; this.fresh = false; const d = digits(v); this.keys.push(...(v < 0 && this.keys.length ? ['(', ...d, ')'] : d)); }
  equals(): boolean {
    if (!this.keys.length) return false; if (this.fresh) return true;
    try { const v = work(this.keys, this.ans), sum = this.text; if (this.open) this.last = sum; this.ans = v; this.keys = digits(v); this.fresh = true; this.says = ''; return true; } catch (e) { this.says = (e as Error).message; return false; }
  }
  /** A key on the calculator or a real keyboard. False if it is not one of ours. */
  press(k: string): boolean {
    k = TYPED[k] ?? k; if (k !== '=' && !KEYS.includes(k)) return false; this.says = '';
    if (k === '=') { this.equals(); return true; } if (k === 'Clear') { this.clear(); return true; } if (k === '⌫') { if (this.fresh) this.clear(); else this.keys.pop(); return true; }
    const follows = ['+', '−', '×', '÷', 'x²', 'xʸ', ')'].includes(k) || k === 'EXP'; if (this.keys.length > 90) return true;
    if (this.fresh) { this.fresh = false; if (!follows) this.keys = []; else if (this.keys[0] === '−' && (k === 'x²' || k === 'xʸ')) this.keys = ['(', ...this.keys, ')']; }
    if (k === '.' && /\.\d*$/.test(this.text)) return true;
    if (k === 'EXP') { if (/(^|[^\dE.−])−?\d*\.?\d+$/.test(this.text) || /^\d*\.?\d+$/.test(this.text) || /−\d*\.?\d+$/.test(this.text) && !/E−\d+$/.test(this.text)) this.keys.push('E'); return true; }
    if (k in FN) this.keys.push(k, '('); else if (k === 'eˣ') this.keys.push('e', '^', '('); else if (k === 'x²') this.keys.push('^', '2'); else if (k === 'xʸ') this.keys.push('^'); else this.keys.push(k);
    return true;
  }
}
