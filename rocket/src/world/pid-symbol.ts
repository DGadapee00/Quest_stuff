import type { Kind } from '../sim/stand/pid';
import { INK, type Panel } from '../vr/panel';

/** One valve as the drawing shows it: a bow tie, and a hat that says who moves it. `up` stands it on end. Returns where the hat is. */
export function bowtie(s: Panel, kind: Kind, x: number, y: number, up: boolean, open: boolean, back = INK.bg): void {
  const c = open ? INK.good : '#dfe8ee', flat = !up, bow = flat ? [[x - 24, y - 15], [x + 24, y + 15], [x + 24, y - 15], [x - 24, y + 15], [x - 24, y - 15]] : [[x - 15, y - 24], [x + 15, y + 24], [x - 15, y + 24], [x + 15, y - 24], [x - 15, y - 24]]; s.box(x - 26, y - 26, 52, 52, back); s.path(bow as [number, number][], c, 4);
  const [tx, ty] = flat ? [x, y - 34] : [x + 34, y]; s.path([[x, y], [tx, ty]], c, 3); if (kind === 'hand') s.path(flat ? [[tx - 14, ty], [tx + 14, ty]] : [[tx, ty - 14], [tx, ty + 14]], c, 4); else if (kind === 'relief') s.path([[tx - 4, ty - 12], [tx + 6, ty - 6], [tx - 4, ty], [tx + 6, ty + 6], [tx - 4, ty + 12]], c, 3); else if (kind === 'auto') s.path([[tx - 11, ty], [tx, ty - 11], [tx + 11, ty], [tx, ty + 11], [tx - 11, ty]], c, 3); else s.path(Array.from({ length: 17 }, (_, i) => [tx + 11 * Math.cos(i * 0.393), ty + 11 * Math.sin(i * 0.393)] as [number, number]), c, 3);
}
