/**
 * How much the graphics chip can take, decided once, before anything is built. The headset by itself gets the lean picture.
 * A PC with a real graphics card gets the full one, on its screen and down the cable to a headset.
 */
export type Picture = 'ultra' | 'high' | 'low';
export const NAMES: Record<Picture, string> = { ultra: 'Ultra', high: 'High', low: 'Low' };

/** What the browser calls the chip it draws with, cut down to the part a person would know. */
export function short(raw: string): string {
  const s = raw.replace(/^ANGLE \((.*)\)$/, '$1'), known = /(NVIDIA )?(GeForce )?(RTX|GTX) ?\d{3,4}( ?(Ti|SUPER))*( Laptop GPU)?|Radeon[^,(]*|Arc[^,(]*|Intel[^,]*Graphics[^,(]*|Apple M\d[^,(]*|Adreno[^,(]*|SwiftShader/i.exec(s);
  return (known?.[0] ?? s.split(',')[0]).replace(/\(TM\)|\(R\)/g, '').replace(/^NVIDIA /, '').trim() || 'unknown chip';
}
/** True for cards that hold the full picture at a headset's frame rate, or close enough to be worth offering. */
export const strong = (raw: string): boolean => /RTX ?(20[678]0|30[5-9]0|40[5-9]0|50[5-9]0)|Radeon.*RX ?(6[6-9]|7[6-9]|90)\d\d|Arc.*[AB][57]\d0|Apple M\d+ (Pro|Max|Ultra)/i.test(raw);
export const choose = (raw: string, agent: string, asked: string | null): Picture => asked === 'ultra' || asked === 'high' || asked === 'low' ? asked : /OculusBrowser|Quest|Mobile|Android/i.test(agent) ? 'high' : strong(raw) ? 'ultra' : 'high';

function look(): { chip: string; picture: Picture; most: number } {
  if (typeof document === 'undefined') return { chip: 'none', picture: 'high', most: 4096 };
  let raw = '', most = 4096; try { const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' }), info = gl?.getExtension('WEBGL_debug_renderer_info'); most = gl?.getParameter(gl.MAX_TEXTURE_SIZE) ?? 4096; raw = String(gl && (info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))); gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* unknown */ }
  let asked = new URLSearchParams(location.search).get('picture'); try { asked ??= localStorage.getItem('picture'); } catch { /* none kept */ }
  return { chip: short(raw), picture: choose(raw, navigator.userAgent, asked), most };
}
export const { chip, picture, /** The biggest picture the chip can hold. */ most } = look();
export const ultra = picture === 'ultra';
/** A new sharpness, from how long the card took and how long it had. It backs off at once, comes back slowly, and leaves small differences alone. */
export function pace(scale: number, took: number, had: number, least = 0.55, best = 1): number {
  const k = took / had, want = k > 1 ? scale * Math.max(0.75, Math.sqrt(0.92 / k)) : k < 0.72 ? scale + 0.05 : scale; return Math.round(Math.max(least, Math.min(best, want)) * 20) / 20;
}
/** Round things get this many times the sides. */
export const finer = ultra ? 2 : 1;
