import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { HALL } from '../sim/plan';
import { air, AIR } from './lamps';
import { RAYS, SHINING, SOLID, sun } from './rays';
import { mirror } from './surface';

/**
 * The full picture, for a real graphics card. Each eye goes through the same steps: measure how far away everything is;
 * from that, find the creases light cannot get into; draw the room, letting shiny things look up what is really beside
 * them; light the dust in the air; then do what a camera does. A headset gets all of it, once per eye.
 */
const BLANK = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); BLANK.needsUpdate = true;
/** What surfaces may look up while the room is being drawn. Off for every other camera in the building. */
export const seen = { vOn: { value: 0 }, vCrease: { value: BLANK as THREE.Texture }, vFar: { value: BLANK as THREE.Texture }, vPast: { value: BLANK as THREE.Texture }, vSize: { value: new THREE.Vector2(1, 1) }, vNow: { value: new THREE.Matrix4() }, vThen: { value: new THREE.Matrix4() }, vEye: { value: new THREE.Vector3() }, vAhead: { value: new THREE.Vector3() }, vReady: { value: 0 } };

/** Creases, and what is reflected. A ray goes out from the surface across the picture until it runs into something, then takes that color from the last picture. */
export const SEEN = `uniform highp sampler2D vFar; uniform sampler2D vCrease, vPast; uniform vec2 vSize; uniform mat4 vNow, vThen; uniform vec3 vEye, vAhead; uniform float vOn, vReady;
  vec4 vGlance(vec3 p, vec3 n, vec3 r, float rough) {
    // A ray coming back at the eye is off to things the picture does not show.
    float vBack = smoothstep(-.35, .15, dot(r, vAhead)); if (vBack <= 0.) return vec4(0.);
    if (vReady < .5 || rough > .5) return vec4(0.); float t = .02, was = 0.; vec3 o = p + n * .012;
    for (int i = 0; i < 32; i++) { vec3 q = o + r * t; vec4 c = vNow * vec4(q, 1.); if (c.w < .05) return vec4(0.); vec2 u = c.xy / c.w * .5 + .5; if (any(lessThan(u, vec2(0.))) || any(greaterThan(u, vec2(1.)))) return vec4(0.);
      float z = dot(q - vEye, vAhead), d = textureLod(vFar, u, 0.).a, thick = .04 + (t - was) * 1.3;
      if (z > d + .004 && z < d + thick) {
        float lo = was, hi = t; for (int k = 0; k < 5; k++) { float m = (lo + hi) * .5; vec3 qq = o + r * m; vec4 cc = vNow * vec4(qq, 1.); vec2 uu = cc.xy / cc.w * .5 + .5; if (dot(qq - vEye, vAhead) > textureLod(vFar, uu, 0.).a + .002) { hi = m; u = uu; } else lo = m; }
        vec4 b = vThen * vec4(o + r * hi, 1.); vec2 s = b.xy / b.w * .5 + .5; vec2 e = smoothstep(vec2(0.), vec2(.09), s) * smoothstep(vec2(0.), vec2(.09), 1. - s);
        return vec4(min(textureLod(vPast, s, clamp(log2(1. + rough * hi / max(z, .3) * vSize.y * .7), 0., 7.)).rgb, 24.), vBack * e.x * e.y * (1. - smoothstep(.3, .5, rough)) * (1. - smoothstep(9., 14., hi)));
      }
      was = t; t += max(.025, t * .21); if (t > 14.) break; }
    return vec4(0.); }`;

const PASS = 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }', IGN = 'float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }';
const SAFE = 'vec3 safe(vec3 c) { bvec3 bad = equal(floatBitsToUint(c) & 0x7f800000u, uvec3(0x7f800000u)); return any(bad) ? vec3(0.) : clamp(c, 0., 400.); }';
const quad = (uniforms: Record<string, THREE.IUniform>, frag: string, blending: THREE.Blending = THREE.NoBlending) => new THREE.ShaderMaterial({ uniforms, vertexShader: PASS, fragmentShader: `varying vec2 u; ${frag}`, depthTest: false, depthWrite: false, blending, transparent: blending !== THREE.NoBlending });
const film = (w: number, h: number, type: THREE.TextureDataType = THREE.HalfFloatType, extra: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...extra });

/** What is kept from one frame to the next for one eye. */
class View {
  w = 0; h = 0; fresh = true; readonly then = new THREE.Matrix4();
  readonly far = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); readonly crease = [film(1, 1, THREE.UnsignedByteType), film(1, 1, THREE.UnsignedByteType)]; readonly dust = [film(1, 1), film(1, 1)];
  readonly past = film(1, 1, THREE.HalfFloatType, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  size(w: number, h: number): void { if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.fresh = true; this.far.setSize(w, h); for (const c of this.crease) c.setSize(w >> 1, h >> 1); for (const c of this.dust) c.setSize(Math.ceil(w / 4), Math.ceil(h / 4)); this.past.setSize(w >> 1, h >> 1); }
}

const STEPS = 6;
export class Full {
  private readonly views = [new View(), new View()]; private readonly room = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); private readonly glass = film(4, 4, THREE.HalfFloatType, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: true }); private readonly steps = Array.from({ length: STEPS }, () => film(4, 4)); private readonly back = Array.from({ length: STEPS - 1 }, () => film(4, 4));
  private readonly iris = [film(1, 1), film(1, 1)]; private readonly cam = new THREE.PerspectiveCamera(); private readonly under = new THREE.PerspectiveCamera(); private readonly q = new FullScreenQuad();
  /** What the air is like: 0 dusty and lit by lamps, 1 out of doors, 2 none at all. */ outside = 0; /** The color of far-off haze, and where the sun is. */ readonly glow = new THREE.Vector3(); readonly sunny = new THREE.Vector3(0, 1, 0); /** How far the iris may close and open. */ readonly range = new THREE.Vector2(0.7, 4.5);
  /** A floor to look into. */ wet = true;
  /** Hold the iris still, for pictures that must match. */ fixed = 0;
  private readonly measure = new THREE.ShaderMaterial({ side: THREE.DoubleSide, blending: THREE.NoBlending, vertexShader: 'varying vec3 vN; varying float vZ; void main() { vec4 p = vec4(position, 1.); vec3 n = normal;\n#ifdef USE_INSTANCING\np = instanceMatrix * p; n = mat3(instanceMatrix) * n;\n#endif\np = modelViewMatrix * p; vN = mat3(modelViewMatrix) * n; vZ = -p.z; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec3 vN; varying float vZ; void main() { gl_FragColor = vec4(normalize(vN + vec3(0., 0., 1e-5)) * (gl_FrontFacing ? 1. : -1.), vZ); }' });
  /** Dark creases: a dozen looks about each spot, at all scales up to half a meter. */
  private readonly creases = quad({ far: { value: null }, lens: { value: new THREE.Vector4() }, size: { value: new THREE.Vector2() } }, `uniform sampler2D far; uniform vec4 lens; uniform vec2 size; ${IGN} vec3 at(vec2 u, float z) { return vec3((u * 2. - 1. + lens.zw) * lens.xy * z, -z); }
    void main() { vec4 g = textureLod(far, u, 0.); if (g.a <= 0. || g.a > 60.) { gl_FragColor = vec4(1.); return; } vec3 p = at(u, g.a), n = normalize(g.xyz); if (dot(n, p) > 0.) n = -n; p += n * (.002 + g.a * .0015); float spin = ign(floor(gl_FragCoord.xy)) * 6.2832, sum = 0., reach = .55, wide = reach / (lens.y * g.a) * .5; wide = min(wide, .35);
      for (int i = 0; i < 14; i++) { float k = (float(i) + .5 + ign(gl_FragCoord.yx + 7.) * .7 - .35) / 14., a = spin + float(i) * 2.39996; vec2 s = u + vec2(cos(a) * size.y / size.x, sin(a)) * (.0016 + wide * k * k); if (any(lessThan(s, vec2(0.))) || any(greaterThan(s, vec2(1.)))) continue; float z = textureLod(far, s, 0.).a; if (z <= 0.) continue; vec3 v = at(s, z) - p; float d = dot(v, v), f = max(0., 1. - d / (reach * reach)); sum += f * f * max(0., dot(v, n) / sqrt(d + 1e-6) - .06) * (.6 + .8 * (1. - k)); }
      gl_FragColor = vec4(vec3(pow(clamp(1. - sum * 2. / 14., 0., 1.), 1.5)), 1.); }`);
  private readonly soften = quad({ from: { value: null }, far: { value: null }, px: { value: new THREE.Vector2() } }, `uniform sampler2D from, far; uniform vec2 px; void main() { float z = textureLod(far, u, 0.).a, w = 1e-4; vec4 s = textureLod(from, u, 0.) * w; for (int i = -3; i <= 3; i++) { vec2 q = u + px * float(i); float k = exp(-float(i * i) * .12) * step(abs(textureLod(far, q, 0.).a - z), .02 + z * .025); s += textureLod(from, q, 0.) * k; w += k; } gl_FragColor = s / w; }`);
  /** Light on the dust between here and there. Lamps are hidden by whatever is in their way, so beams have edges. */
  private readonly haze = quad({ ...air, ...sun, far: { value: null }, eye: { value: new THREE.Vector3() }, ahead: { value: new THREE.Vector3() }, back: { value: new THREE.Matrix4() }, outside: { value: 0 }, glow: { value: this.glow }, sunny: { value: this.sunny } }, `precision highp sampler3D; uniform sampler2D far; uniform vec3 eye, ahead, glow, sunny; uniform mat4 back; uniform float outside; ${IGN} ${AIR} ${RAYS}
    float lump(vec3 p) { return .5 + .5 * sin(p.x * .9 + sin(p.z * .7 + p.y * .4)) * sin(p.y * 1.1 + sin(p.x * .6) * 1.3) * sin(p.z * .8 + sin(p.y * .5)); }
    void main() { float z = textureLod(far, u, 0.).a; if (z <= 0.) z = 1e4; vec4 e = back * vec4(u * 2. - 1., 1., 1.); vec3 d = e.xyz / e.w - eye; d /= dot(d, ahead); float unit = length(d); vec3 way = d / unit; if (outside > 1.5) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
      if (outside > .5) { float l = min(z * unit, 4000.), t = exp(-l * .00042), up = max(way.y, 0.); vec3 c = glow * (.35 + 2.2 * pow(max(dot(way, sunny), 0.), 8.)); gl_FragColor = vec4(c * (1. - t) * exp(-up * 5.), mix(1., t, exp(-up * 5.))); return; }
      float end = min(z, 46.), t = 1., step_ = end / 28.; vec3 sum = vec3(0.); if (end <= 0.) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
      for (int i = 0; i < 28; i++) { vec3 p = eye + d * (float(i) + ign(gl_FragCoord.xy)) * step_; if (p.x < ${HALL.x0}. || p.x > ${HALL.x1}. || p.z < ${HALL.z0}. || p.z > ${HALL.z1}. || p.y < 0. || p.y > ${HALL.high}.) continue; float dens = .0085 * (.45 + 1.1 * lump(p * .55)); vec3 l = aLight(p, 0.) * .07 + aSoft(p, vec3(0., 1., 0.)) * .05; vec4 A, B; rList(p, A, B);
        for (int k = 0; k < 8; k++) { float f = k < 4 ? A[k] : B[k - 4]; if (f < 0.) break; int n = int(f + .5); vec4 at = rRow(0, n), kind = rRow(3, n), w = rWay(at, kind, p); if (w.w < 1e-4) continue; float c = dot(w.xyz, way), g = 1.2 - .9 * c * .55; l += rRow(1, n).rgb * w.w * rPeek(n, at, kind, p) * .062 / (g * sqrt(g)); }
        float a = exp(-dens * step_ * unit); sum += t * (1. - a) * l; t *= a; }
      gl_FragColor = vec4(sum, t); }`);
  private readonly copy = quad({ from: { value: null } }, `uniform sampler2D from; ${SAFE} void main() { gl_FragColor = vec4(safe(textureLod(from, u, 0.).rgb), 1.); }`);
  private readonly shrink = quad({ from: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }, `uniform sampler2D from; uniform vec2 px; uniform float first; ${SAFE} vec3 t(float x, float y) { vec3 c = safe(textureLod(from, u + px * vec2(x, y), 0.).rgb); return first > .5 ? c / (1. + max(c.r, max(c.g, c.b)) * .06) : c; }
    void main() { vec3 c = t(0., 0.) * .125 + (t(-1., -1.) + t(1., -1.) + t(-1., 1.) + t(1., 1.)) * .125 + (t(-2., 0.) + t(2., 0.) + t(0., -2.) + t(0., 2.)) * .0625 + (t(-2., -2.) + t(2., -2.) + t(-2., 2.) + t(2., 2.)) * .03125; gl_FragColor = vec4(c, 1.); }`);
  private readonly grow = quad({ from: { value: null }, same: { value: null }, px: { value: new THREE.Vector2() } }, 'uniform sampler2D from, same; uniform vec2 px; vec3 t(float x, float y) { return textureLod(from, u + px * vec2(x, y), 0.).rgb; } void main() { vec3 c = (t(-1., -1.) + t(1., -1.) + t(-1., 1.) + t(1., 1.)) * .0625 + (t(-1., 0.) + t(1., 0.) + t(0., -1.) + t(0., 1.)) * .125 + t(0., 0.) * .25; gl_FragColor = vec4(mix(textureLod(same, u, 0.).rgb, c, .62), 1.); }');
  /** The eye opens in the dark, slowly. */
  private readonly adapt = quad({ from: { value: null }, was: { value: null }, k: { value: 1 }, range: { value: this.range } }, `uniform sampler2D from, was; uniform float k; uniform vec2 range; ${SAFE} void main() { float s = 0., w = 0.; for (int y = 0; y < 6; y++) for (int x = 0; x < 6; x++) { vec2 p = (vec2(x, y) + .5) / 6.; float q = 1.2 - length(p - .5); s += q * log(.004 + dot(min(safe(textureLod(from, p, 0.).rgb), 6.), vec3(.3, .59, .11))); w += q; } float want = clamp(.24 / exp(s / w), range.x, range.y), had = textureLod(was, vec2(.5), 0.).r; gl_FragColor = vec4(had > .01 && had < 9. ? mix(had, want, k) : want); }`);
  private readonly last = quad({ from: { value: null }, dust: { value: null }, far: { value: null }, glow: { value: null }, iris: { value: null }, time: { value: 0 }, open: { value: 1 }, flat_: { value: 1 }, px: { value: new THREE.Vector2() } }, `uniform sampler2D from, dust, far, glow, iris; uniform float time, open, flat_; uniform vec2 px; ${IGN} ${SAFE}
    vec3 film(vec3 x) { mat3 a = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777), b = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602); x = a * x; x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081); return clamp(b * x, 0., 1.); }
    vec4 dusty(vec2 u) { float z = textureLod(far, u, 0.).a; vec2 s = px * 4.; vec4 c = vec4(0.); float w = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 q = u + s * vec2(x, y) * .7; float d = textureLod(far, q, 0.).a, k = 1. / (.05 + abs(d - z)); c += textureLod(dust, q, 0.) * k; w += k; } return c / w; }
    void main() { vec2 d = u - .5; float r = dot(d, d) * flat_; vec2 s = d * r * .004; vec3 c = flat_ > .5 ? vec3(textureLod(from, u - s, 0.).r, textureLod(from, u, 0.).g, textureLod(from, u + s, 0.).b) : textureLod(from, u, 0.).rgb; c = safe(c); vec4 h = dusty(u); c = c * h.a + h.rgb; c = mix(c, safe(textureLod(glow, u, 0.).rgb), .055);
      c = film(c * open * textureLod(iris, vec2(.5), 0.).r * (1. - r * .55)); float l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, 1.07); c = mix(c * vec3(.97, 1., 1.04), c * vec3(1.02, 1., .97), smoothstep(.05, .6, l));
      c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c)); gl_FragColor = vec4(c + (ign(gl_FragCoord.xy + time * 60.) - .5) * mix(.006, .012, flat_), 1.); }`);

  constructor(private readonly renderer: THREE.WebGLRenderer) { this.room.texture.name = 'room'; this.cam.matrixAutoUpdate = this.cam.matrixWorldAutoUpdate = false; this.under.matrixAutoUpdate = this.under.matrixWorldAutoUpdate = false; }
  private go(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void { this.renderer.setRenderTarget(to); this.q.material = m; this.q.render(this.renderer); }

  /** The room from as far below the floor as the eye is above it. */
  private reflect(scene: THREE.Scene, w: number, h: number): void {
    const { cam, under: u, renderer: r } = this, at = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld); if (at.y < 0.05 || at.y > 30) return; this.glass.setSize(w >> 1, h >> 1);
    u.matrixWorld.makeScale(1, -1, 1).multiply(cam.matrixWorld).multiply(new THREE.Matrix4().makeScale(1, -1, 1)); u.matrixWorldInverse.copy(u.matrixWorld).invert(); const p = cam.projectionMatrix.clone(); p.elements[9] = -p.elements[9]; u.projectionMatrix.copy(p); u.projectionMatrixInverse.copy(p).invert(); u.layers.mask = cam.layers.mask;
    mirror.gGlass.value = null; r.setRenderTarget(this.glass); r.clear(); r.render(scene, u); mirror.gView.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(u.projectionMatrix).multiply(u.matrixWorldInverse); mirror.gGlass.value = this.glass.texture; mirror.gOn.value = 1;
  }

  /** Draw what `from` sees. `eye` is 0 or 1. `place` is where it goes in the target, in pixels. */
  draw(scene: THREE.Scene, from: THREE.Camera, eye: number, w: number, h: number, to: THREE.WebGLRenderTarget | null, place: THREE.Vector4 | null, dt: number, flat = true): void {
    const { cam, renderer: r } = this, v = this.views[eye]; v.size(w, h); if (this.room.width !== w || this.room.height !== h) { this.room.setSize(w, h); this.steps.forEach((s, i) => s.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); this.back.forEach((s, i) => s.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); }
    cam.matrixWorld.copy(from.matrixWorld); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.projectionMatrix.copy(from.projectionMatrix); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.layers.mask = 1;
    const now = cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse), P = cam.projectionMatrix.elements, at = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), ahead = new THREE.Vector3(0, 0, -1).transformDirection(cam.matrixWorld), auto = r.shadowMap.autoUpdate, sky = scene.background, tone = r.toneMapping, clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
    r.toneMapping = THREE.NoToneMapping; seen.vOn.value = 0; mirror.gOn.value = 0;
    // 1. How far, and which way it faces.
    scene.background = null; scene.overrideMaterial = this.measure; cam.layers.set(SOLID); cam.layers.enable(SHINING); r.setClearColor(0, 0); r.shadowMap.autoUpdate = false; r.setRenderTarget(v.far); r.clear(); r.render(scene, cam); scene.overrideMaterial = null; scene.background = sky; cam.layers.mask = 1; r.setClearColor(clear, alpha);
    // 2. Creases.
    let q = this.creases.uniforms; q.far.value = v.far.texture; q.lens.value.set(1 / P[0], 1 / P[5], P[8], P[9]); q.size.value.set(w, h); this.go(this.creases, v.crease[0]); q = this.soften.uniforms; q.far.value = v.far.texture; q.from.value = v.crease[0].texture; q.px.value.set(2 / w, 0); this.go(this.soften, v.crease[1]); q.from.value = v.crease[1].texture; q.px.value.set(0, 2 / h); this.go(this.soften, v.crease[0]);
    // 3. The room, upside down, for the floor. Then the room.
    r.shadowMap.autoUpdate = eye === 0 && auto; if (this.wet) { this.reflect(scene, w, h); r.shadowMap.autoUpdate = false; }
    seen.vOn.value = 1; seen.vReady.value = v.fresh ? 0 : 1; seen.vCrease.value = v.crease[0].texture; seen.vFar.value = v.far.texture; seen.vPast.value = v.past.texture; seen.vSize.value.set(w, h); seen.vNow.value.copy(now); seen.vThen.value.copy(v.then); seen.vEye.value.copy(at); seen.vAhead.value.copy(ahead);
    r.setRenderTarget(this.room); r.clear(); r.render(scene, cam); seen.vOn.value = 0; mirror.gOn.value = 0; r.shadowMap.autoUpdate = auto;
    // 4. Dust.
    q = this.haze.uniforms; q.far.value = v.far.texture; q.eye.value.copy(at); q.ahead.value.copy(ahead); q.back.value.copy(now).invert(); q.outside.value = this.outside; this.go(this.haze, v.dust[0]); q = this.soften.uniforms; q.from.value = v.dust[0].texture; q.px.value.set(4 / w, 0); this.go(this.soften, v.dust[1]); q.from.value = v.dust[1].texture; q.px.value.set(0, 4 / h); this.go(this.soften, v.dust[0]);
    // 5. Kept for the next frame's reflections.
    this.copy.uniforms.from.value = this.room.texture; this.go(this.copy, v.past); v.then.copy(now); v.fresh = false;
    // 6. Glare.
    q = this.shrink.uniforms; this.steps.forEach((s, i) => { const src = i ? this.steps[i - 1] : this.room; q.from.value = src.texture; q.first.value = i ? 0 : 1; q.px.value.set(1 / src.width, 1 / src.height); this.go(this.shrink, s); });
    q = this.grow.uniforms; let up = this.steps[STEPS - 1]; for (let i = STEPS - 2; i >= 0; i--) { q.from.value = up.texture; q.same.value = this.steps[i].texture; q.px.value.set(1 / up.width, 1 / up.height); this.go(this.grow, this.back[i]); up = this.back[i]; }
    // 7. The iris. Both eyes share one, or they would fight.
    if (eye === 0) { q = this.adapt.uniforms; q.from.value = this.steps[STEPS - 1].texture; q.was.value = this.iris[1].texture; q.k.value = this.fixed || 1 - Math.exp(-Math.min(dt, 0.1) * 1.6); this.go(this.adapt, this.iris[0]); this.iris.reverse(); }
    q = this.last.uniforms; q.from.value = this.room.texture; q.dust.value = v.dust[0].texture; q.far.value = v.far.texture; q.glow.value = this.back[0].texture; q.iris.value = this.iris[1].texture; q.time.value = (performance.now() / 1000) % 10; q.open.value = r.toneMappingExposure; q.flat_.value = flat ? 1 : 0; q.px.value.set(1 / w, 1 / h);
    const had = to?.viewport.clone(); if (to && place) to.viewport.copy(place); r.setRenderTarget(to); const wipe = r.autoClear; r.autoClear = false; this.q.material = this.last; this.q.render(r); r.autoClear = wipe; if (to && had) to.viewport.copy(had); r.toneMapping = tone;
  }
}
