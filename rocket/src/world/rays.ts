import * as THREE from 'three';
import { HALL } from '../sim/plan';
import { most, ultra } from './grade';
import type { Lamp } from './lamps';

/**
 * Real shadows, for a real graphics card. Every ceiling lamp looks down once and writes what it can see into its own square
 * of one very big picture. A surface then asks each lamp above it whether it is in view, and how softly it is hidden: a
 * lamp is a disk, not a point, so shadows are sharp where things touch and spread out with height. The squares nearest
 * the player are drawn again all the time, so shadows of moving things move.
 */
export interface Cast extends Lamp { /** Half as wide as the lit face. */ radius: number; /** Slope of the edge of its square. */ slope: number; at: [number, number, number]; }
const FIT = most >= 16384 ? 1 : 0.5, WIDE = 8192 * FIT, TALL = 10240 * FIT, BIG = 1280 * FIT, SMALL = 640 * FIT, NEAR = 0.12, W = 128, EACH = 8, GRID = 1, ROOM = 4.2;
const FROM = [HALL.x0 - 1, HALL.z0 - 1] as const, NX = Math.ceil((HALL.x1 - HALL.x0 + 2) / GRID), NZ = Math.ceil((HALL.z1 - HALL.z0 + 2) / GRID), GROW = 4;
/** Things that throw a shadow, and things that only hide what is behind them. */
export const SOLID = 7, SHINING = 8;

export const casts = (l: Lamp): boolean => ultra && l.down >= 0.6 && l.power >= 10;
export const CAST: Cast[] = [];
/** How much of a cast lamp goes that way. `c` is the cosine from straight down. The same sum is in the shader below. */
export const cone = (l: Lamp, slope: number, c: number): number => { const edge = 1 / Math.hypot(1, slope); return Math.max(0, Math.min(1, (c - edge - 0.01) / 0.32)) ** 1.2; };

/** Pick out the lamps that get shadows. Ceiling panels go in pairs, as one lamp twice as strong. */
export function sort(all: Lamp[]): void {
  CAST.length = 0; const left = all.filter(casts); let big = 0, small = 0;
  while (left.length) {
    let l = left.shift()!; let radius = l.reach > 12 ? 0.42 : l.y > ROOM ? 0.24 : 0.5;
    if (l.y < ROOM) { let best = -1, least = 5.6; left.forEach((o, i) => { const d = Math.hypot(o.x - l.x, o.z - l.z); if (o.y === l.y && o.color.equals(l.color) && d < least) { least = d; best = i; } }); if (best >= 0) { const [o] = left.splice(best, 1); l = { ...l, x: (l.x + o.x) / 2, z: (l.z + o.z) / 2, power: l.power + o.power, reach: l.reach + 0.6 }; radius = 0.8; } }
    const wide = l.reach > 12, slope = wide ? 1.4 : 2.1;
    if (wide ? big >= 24 : small >= 96) continue; const n = wide ? big++ : small++; CAST.push({ ...l, radius, slope, at: wide ? [(n % 6) * BIG, Math.floor(n / 6) * BIG, BIG] : [(n % 12) * SMALL, 4 * BIG + Math.floor(n / 12) * SMALL, SMALL] });
  }
}

const book = new Float32Array(W * (GROW + Math.ceil((NX * NZ * 2) / W)) * 4);
export const sun = { rBook: { value: null as THREE.DataTexture | null }, rNear: { value: null as THREE.Texture | null }, rFar: { value: null as THREE.Texture | null }, rOn: { value: 0 } };

/** Which lamps reach each square meter of floor. */
function list(): number {
  CAST.forEach((l, i) => { book.set([l.x, l.y, l.z, l.reach], i * 4); book.set([l.color.r * l.power, l.color.g * l.power, l.color.b * l.power, l.radius], (W + i) * 4); book.set([(l.at[0] + l.at[2] / 2) / WIDE, (l.at[1] + l.at[2] / 2) / TALL, l.at[2] / 2 / WIDE, l.at[2] / 2 / TALL], (2 * W + i) * 4); book.set([l.slope, 1 / Math.hypot(1, l.slope), 0, 0], (3 * W + i) * 4); });
  let most = 0;
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
    const x = FROM[0] + (i + 0.5) * GRID, z = FROM[1] + (k + 0.5) * GRID, near = CAST.map((l, n) => { const flat = Math.max(0, Math.hypot(l.x - x, l.z - z) - 0.75 * GRID); let e = 0; for (const y of [0, 1.2, 2.6, 4, 6]) { const h = l.y - y; if (h <= 0) continue; const d = Math.hypot(flat, h); if (d < l.reach) e = Math.max(e, (l.power * cone(l, l.slope, h / d) * (1 - (d / l.reach) ** 4) ** 2) / (d * d + 0.35)); } return { n, e }; }).filter((q) => q.e > 0.01).sort((a, b) => b.e - a.e);
    most = Math.max(most, near.length); for (let q = 0; q < EACH; q++) book[(GROW * W + (k * NX + i) * 2) * 4 + q] = near[q]?.n ?? -1;
  }
  const t = new THREE.DataTexture(book, W, book.length / 4 / W, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; sun.rBook.value = t; return most;
}

const depth = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: '#include <common>\nvarying float vZ; void main() { vec4 p = vec4(position, 1.);\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\np = modelViewMatrix * p; vZ = -p.z; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying float vZ; void main() { gl_FragColor = vec4(vZ, 0., 0., 1.); }' });
/** Mark what can throw a shadow. Things come and go, so this is asked again now and then. */
export function tag(top: THREE.Object3D): void {
  top.traverse((o) => { if (!(o instanceof THREE.Mesh) || o.userData.tagged === o.material) return; o.userData.tagged = o.material; const m = (Array.isArray(o.material) ? o.material[0] : o.material) as THREE.Material; o.layers.disable(SOLID); o.layers.disable(SHINING); if (m.transparent || !m.depthWrite || !m.visible || m.alphaTest > 0) return; if (m instanceof THREE.MeshStandardMaterial) o.layers.enable(SOLID); else if (m instanceof THREE.MeshBasicMaterial) o.layers.enable(SHINING); });
}

export class Rays {
  private readonly atlas: THREE.WebGLRenderTarget; private readonly eye = new THREE.PerspectiveCamera(); private turn = 0; private since = 9; readonly crowd: number;
  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.crowd = list(); const far = new THREE.DepthTexture(WIDE, TALL, THREE.UnsignedIntType); far.compareFunction = THREE.LessEqualCompare; far.magFilter = far.minFilter = THREE.LinearFilter;
    this.atlas = new THREE.WebGLRenderTarget(WIDE, TALL, { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: far, generateMipmaps: false }); this.eye.layers.set(SOLID); this.eye.up.set(0, 0, -1);
  }
  private one(scene: THREE.Scene, i: number): void {
    const l = CAST[i], { eye, renderer: r } = this, [x, y, s] = l.at; eye.fov = (Math.atan(l.slope) * 360) / Math.PI; eye.aspect = 1; eye.near = NEAR; eye.far = l.reach; eye.position.set(l.x, l.y, l.z); eye.lookAt(l.x, l.y - 1, l.z); eye.updateProjectionMatrix(); eye.updateMatrixWorld(true);
    this.atlas.viewport.set(x, y, s, s); this.atlas.scissor.set(x, y, s, s); this.atlas.scissorTest = true; r.setRenderTarget(this.atlas); r.clear(); r.render(scene, eye);
  }
  private with(scene: THREE.Scene, work: () => void): void {
    const r = this.renderer, was = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, xr = r.xr.enabled, sky = scene.background, clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
    r.xr.enabled = false; r.shadowMap.autoUpdate = false; scene.background = null; scene.overrideMaterial = depth; r.setClearColor(0x424242, 1); sun.rOn.value = 0; r.setClearColor(new THREE.Color(100, 0, 0), 1);
    work(); scene.overrideMaterial = null; scene.background = sky; r.setClearColor(clear, alpha); r.setRenderTarget(was); r.shadowMap.autoUpdate = auto; r.xr.enabled = xr; sun.rNear.value = this.atlas.depthTexture; sun.rFar.value = this.atlas.texture; sun.rOn.value = 1;
  }
  /** Every lamp, once, at the start. */
  all(scene: THREE.Scene): void { tag(scene); this.with(scene, () => CAST.forEach((_, i) => this.one(scene, i))); }
  /** The lamps round the player again, two a frame, nearest most often. */
  again(scene: THREE.Scene, x: number, z: number, dt: number): void {
    if ((this.since += dt) > 0.5) { this.since = 0; tag(scene); }
    const near = CAST.map((l, i) => ({ i, d: Math.hypot(l.x - x, l.z - z) })).filter((q) => q.d < CAST[q.i].reach + 3).sort((a, b) => a.d - b.d).slice(0, 10); if (!near.length) return;
    this.turn++; const pick = [near[this.turn % Math.min(3, near.length)].i, near[this.turn % near.length].i]; this.with(scene, () => { for (const i of new Set(pick)) this.one(scene, i); });
  }
}

/** Ask the lamps. `rShade` gives how much of lamp `i` reaches a spot, `rEach` its color there before shadow. */
export const RAYS = `uniform highp sampler2D rBook; uniform highp sampler2DShadow rNear; uniform highp sampler2D rFar; uniform float rOn;
  vec4 rRow(int row, int i) { return texelFetch(rBook, ivec2(i, row), 0); }
  void rList(vec3 p, out vec4 a, out vec4 b) { ivec2 c = ivec2(floor((p.xz - vec2(${FROM[0]}., ${FROM[1]}.)) / ${GRID}.)); if (c.x < 0 || c.y < 0 || c.x >= ${NX} || c.y >= ${NZ}) { a = b = vec4(-1.); return; } int n = (c.y * ${NX} + c.x) * 2 + ${GROW * W}; a = texelFetch(rBook, ivec2(n % ${W}, n / ${W}), 0); n++; b = texelFetch(rBook, ivec2(n % ${W}, n / ${W}), 0); }
  /** xyz: which way the lamp is. w: how much of its light comes this far, this far off to the side. */
  vec4 rWay(vec4 at, vec4 kind, vec3 p) { vec3 v = at.xyz - p; float d = length(v), e = 1. - pow(min(d / at.w, 1.), 4.); v /= d; return vec4(v, pow(clamp((v.y - kind.y - .01) / .32, 0., 1.), 1.2) * e * e / (d * d + .35)); }
  float rDeep(float z, float far) { return (far + ${NEAR}) / (far - ${NEAR}) * .5 + .5 - far * ${NEAR} / ((far - ${NEAR}) * z); }
  /** One quick look, for dust in the air. */
  float rPeek(int i, vec4 at, vec4 kind, vec3 p) { vec4 sq = rRow(2, i); vec3 v = p - at.xyz; float z = -v.y; if (z < ${NEAR}) return 0.; vec2 u = vec2(v.x, -v.z) / (z * kind.x); if (max(abs(u.x), abs(u.y)) > .99) return 0.; return textureLod(rNear, vec3(sq.xy + u * sq.zw, rDeep(z, at.w) - .0004), 0.); }
  float rShade(int i, vec4 at, vec4 kind, float radius, vec3 p, vec3 n, float ndl, float spin) {
    vec4 sq = rRow(2, i); float z0 = at.y - p.y, texel = z0 * kind.x / (sq.z * ${WIDE}.); vec3 q = p + n * (.004 + texel * 1.6 * (1.15 - ndl)); vec3 v = q - at.xyz; float z = -v.y; if (z < ${NEAR}) return 1.;
    vec2 u = vec2(v.x, -v.z) / (z * kind.x); if (max(abs(u.x), abs(u.y)) > .995) return 1.; vec2 c = sq.xy + u * sq.zw, lo = sq.xy - sq.zw * .996, hi = sq.xy + sq.zw * .996, one = sq.zw / (z * kind.x);
    // How high above is whatever is in the way?
    float cs = cos(spin), sn = sin(spin); mat2 turn = mat2(cs, sn, -sn, cs); float sum = 0., hit = 0.; vec2 wide = one * radius * .55; for (int k = 0; k < 8; k++) { float r = sqrt((float(k) + .5) / 8.), a = float(k) * 2.39996; float h = textureLod(rFar, clamp(c + turn * (vec2(cos(a), sin(a)) * r) * wide, lo, hi), 0.).r; if (h < z - .03 - r * radius * .2) { sum += h; hit += 1.; } }
    if (hit < .5) return textureLod(rNear, vec3(c, rDeep(z, at.w) - .00003 / z), 0.); float above = sum / hit, soft = clamp(radius * (z - above) / above, texel * 1.1, .9);
    float s = 0., ref = rDeep(z - .004 - soft * .06, at.w); for (int k = 0; k < 16; k++) { float r = sqrt((float(k) + .5) / 16.), a = float(k) * 2.39996; s += textureLod(rNear, vec3(clamp(c + turn * (vec2(cos(a), sin(a)) * r) * one * soft, lo, hi), ref), 0.); } return s / 16.;
  }`;
/** Each lamp on a surface, with its own shadow and its own glint. */
export const EACH_LAMP = `{ vec3 rN = inverseTransformDirection(normal, viewMatrix), rG = inverseTransformDirection(nonPerturbedNormal, viewMatrix); vec4 rA, rB; rList(hPos, rA, rB); float rSpin = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), rRough = material.roughness;
  for (int k = 0; k < ${EACH}; k++) { float f = k < 4 ? rA[k] : rB[k - 4]; if (f < 0.) break; int i = int(f + .5); vec4 at = rRow(0, i), kind = rRow(3, i), w = rWay(at, kind, hPos); float ndl = dot(rN, w.xyz), g = dot(rG, w.xyz); if (w.w < 1e-5 || ndl <= 0. || g <= -.05) continue; vec4 col = rRow(1, i); if (w.w * max(col.r, max(col.g, col.b)) * ndl < .004) continue;
    float s = rShade(i, at, kind, col.w, hPos, rG, clamp(g, 0., 1.), rSpin) * smoothstep(-.05, .12, g); if (s <= 0.) continue; IncidentLight rL; rL.color = col.rgb * w.w * s; rL.direction = normalize((viewMatrix * vec4(w.xyz, 0.)).xyz); rL.visible = true; material.roughness = min(1., sqrt(rRough * rRough + col.w * .35 / distance(at.xyz, hPos)));
    RE_Direct(rL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }
  material.roughness = rRough; }`;
