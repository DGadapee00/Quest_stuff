// Typesets every formula in src/sim/formulas.ts with MathJax, and keeps only the outlines, so the game needs no typesetter.
import { writeFileSync } from 'node:fs';
import { build } from 'esbuild';
import mj from 'mathjax-full/js/mathjax.js';
import { TeX } from 'mathjax-full/js/input/tex.js';
import { SVG } from 'mathjax-full/js/output/svg.js';
import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js';
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js';
import { AllPackages } from 'mathjax-full/js/input/tex/AllPackages.js';

const js = (await build({ entryPoints: ['src/sim/formulas.ts'], bundle: true, format: 'esm', write: false })).outputFiles[0].text;
const { FORMULAS } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
const dom = liteAdaptor(); RegisterHTMLHandler(dom);
const doc = mj.mathjax.document('', { InputJax: new TeX({ packages: AllPackages.filter((p) => p !== 'bussproofs') }), OutputJax: new SVG({ fontCache: 'none' }) });
const glyphs = [], seen = new Map(), out = {}, r = (v) => Math.round(v * 1000) / 1000;

function set(tex) {
  const svg = dom.firstChild(doc.convert(tex, { display: true })), box = dom.getAttribute(svg, 'viewBox').split(' ').map(Number), marks = [];
  const walk = (node, [sx, sy, x, y]) => {
    if (dom.kind(node) === '#text') return; if (/merror/.test(dom.getAttribute(node, 'data-mml-node') ?? '')) throw new Error(`Bad LaTeX: ${tex}`);
    for (const [, kind, args] of (dom.getAttribute(node, 'transform') ?? '').matchAll(/(\w+)\(([^)]*)\)/g)) { const [a, b = kind === 'scale' ? a : 0] = args.split(/[ ,]+/).map(Number); if (kind === 'translate') { x += a * sx; y += b * sy; } else if (kind === 'scale') { sx *= a; sy *= b; } else throw new Error(`${kind} in ${tex}`); }
    const kind = dom.kind(node), at = (n) => Number(dom.getAttribute(node, n) ?? 0);
    if (kind === 'path') { const d = dom.getAttribute(node, 'd'); if (d) { if (!seen.has(d)) { seen.set(d, glyphs.length); glyphs.push(d); } marks.push([seen.get(d), r(sx), r(sy), r(x), r(y)]); } }
    else if (kind === 'rect') marks.push([-1, r(at('width') * sx), r(at('height') * sy), r(x + at('x') * sx), r(y + at('y') * sy)]);
    else if (kind === 'svg' && node !== svg) throw new Error(`A stretched sign in ${tex}`);
    for (const c of dom.childNodes(node)) walk(c, [sx, sy, x, y]);
  };
  walk(svg, [1, 1, 0, 0]); return { w: r(box[2]), up: r(-box[1]), down: r(box[3] + box[1]), marks };
}
for (const f of Object.values(FORMULAS)) for (const tex of [...f.tex, ...f.key.map(([t]) => t)]) out[tex] ??= set(tex);
writeFileSync('src/world/formulas.json', `${JSON.stringify({ glyphs, set: out })}\n`); console.log(`${Object.keys(out).length} pieces, ${glyphs.length} signs`);
