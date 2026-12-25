import * as THREE from 'three';
import { HALL } from '../sim/plan';
import { SEEN, seen } from './full';
import { ultra } from './grade';
import { AIR, HAZE, LIT, air, shine } from './lamps';
import { EACH_LAMP, RAYS, sun } from './rays';
import { fine } from './surface';

/**
 * How much of the room's light reaches each spot. The building is chopped into quarter-meter cubes once, at the start, and
 * the filled ones are smeared out. Corners, gaps under machines and shelves come out dark; open floor does not.
 * Mirrors are also bent so what they show lines up with the real walls.
 */
const CELL = 0.25, HIGH = 7, FROM = new THREE.Vector3(HALL.x0 - 1, -0.5, HALL.z0 - 1), N = [Math.ceil((HALL.x1 - HALL.x0 + 2) / CELL), Math.ceil((HIGH + 0.5) / CELL), Math.ceil((HALL.z1 - HALL.z0 + 2) / CELL)] as const;
export const EYE = new THREE.Vector3(-20, 2.6, 1); // where the reflections were taken from
const shared = { hVol: { value: null as THREE.Data3DTexture | null }, hFrom: { value: FROM }, hSize: { value: new THREE.Vector3(...N).multiplyScalar(CELL) }, hBase: { value: new THREE.Vector2() }, hOn: { value: 1 }, hLo: { value: new THREE.Vector3(HALL.x0, 0, HALL.z0) }, hHi: { value: new THREE.Vector3(HALL.x1, HALL.high, HALL.z1) }, hEye: { value: EYE }, hPool: { value: new THREE.Vector3(0, 0, 1e6) } };
/** Where the lamp over the work shines, and how wide. */
export const pool = (x: number, z: number, r: number): void => { shared.hPool.value.set(x, z, r); };
/** Off in the flight room and on the Moon, which are other worlds. */
export const indoors = (on: boolean): void => { shared.hOn.value = on ? 1 : 0; };

function smear(from: Float32Array, reach: number): Float32Array {
  let a = from; const [X, Y, Z] = N;
  // Three box blurs in a row are close enough to a bell curve.
  for (const [step, count, lanes] of [[1, X, (i: number) => i * X], [X, Y, (i: number) => (i % X) + Math.floor(i / X) * X * Y], [X * Y, Z, (i: number) => i]] as [number, number, (i: number) => number][]) for (let pass = 0; pass < 2; pass++) {
    const b = new Float32Array(a.length), total = a.length / count, w = 1 / (2 * reach + 1);
    for (let l = 0; l < total; l++) { const o = lanes(l); let sum = 0; for (let k = -reach; k <= reach; k++) sum += a[o + Math.max(0, Math.min(count - 1, k)) * step]; for (let k = 0; k < count; k++) { b[o + k * step] = sum * w; sum += a[o + Math.min(count - 1, k + reach + 1) * step] - a[o + Math.max(0, k - reach) * step]; } }
    a = b;
  }
  return a;
}

/** Measure the building. `things` is everything that never moves. */
export function measure(things: THREE.Object3D[], seen: (x: number, y: number, z: number) => void = () => {}): void {
  const [X, Y, Z] = N, full = new Float32Array(X * Y * Z), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  // What color things are, half a meter at a time, so that light picks it up when it bounces.
  const hues = new Map<number, [number, number, number, number]>(), spot = (x: number, y: number, z: number) => Math.floor((x - FROM.x) * 2) + 1000 * (Math.floor((y - FROM.y) * 2) + 100 * Math.floor((z - FROM.z) * 2)), hue = [0, 0, 0];
  const mark = (x: number, y: number, z: number) => { seen(x, y, z); if (ultra) { const s = spot(x, y, z), h = hues.get(s); if (h) { h[0] += hue[0]; h[1] += hue[1]; h[2] += hue[2]; h[3]++; } else hues.set(s, [hue[0], hue[1], hue[2], 1]); } const i = Math.floor((x - FROM.x) / CELL), j = Math.floor((y - FROM.y) / CELL), k = Math.floor((z - FROM.z) / CELL); if (i >= 0 && j >= 0 && k >= 0 && i < X && j < Y && k < Z) full[(k * Y + j) * X + i] = 1; };
  for (const top of things) { top.updateMatrixWorld(true); top.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || !(o.material instanceof THREE.MeshStandardMaterial) || o.material.transparent) return;
    const p = o.geometry.attributes.position as THREE.BufferAttribute, idx = o.geometry.index, count = idx?.count ?? p.count;
    const its = o.material as THREE.MeshStandardMaterial, tint = its.vertexColors ? o.geometry.attributes.color as THREE.BufferAttribute : null, k0 = its.map ? 0.6 : 1; hue[0] = its.color.r * k0; hue[1] = its.color.g * k0; hue[2] = its.color.b * k0;
    for (let t = 0; t < count; t += 3) {
      if (ultra && tint) { const n = idx ? idx.getX(t) : t; hue[0] = tint.getX(n); hue[1] = tint.getY(n); hue[2] = tint.getZ(n); }
      const at = (v: THREE.Vector3, k: number) => v.fromBufferAttribute(p, idx ? idx.getX(t + k) : t + k).applyMatrix4(o.matrixWorld); at(a, 0); at(b, 1); at(c, 2); if (Math.min(a.y, b.y, c.y) > HIGH || Math.max(a.y, b.y, c.y) < 0.03) continue;
      const n = Math.min(400, Math.ceil(Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) / (CELL * 0.8))); if (n <= 1) { mark(a.x, a.y, a.z); continue; }
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const [u, v] = [i / n, j / n], w = 1 - u - v; mark(a.x * w + b.x * u + c.x * v, a.y * w + b.y * u + c.y * v, a.z * w + b.z * u + c.z * v); }
    }
  }); }
  const floor = Math.floor((-0.01 - FROM.y) / CELL); for (let k = 0; k < Z; k++) for (let i = 0; i < X; i++) full[(k * Y + floor) * X + i] = 1;
  shine((x, y, z) => { const i = Math.floor((x - FROM.x) / CELL), j = Math.floor((y - FROM.y) / CELL), k = Math.floor((z - FROM.z) / CELL); return i >= 0 && j >= 0 && k >= 0 && i < X && j < Y && k < Z && full[(k * Y + j) * X + i] > 0; }, (x, y, z) => { const h = hues.get(spot(x, y, z)); return h ? [Math.min(0.8, h[0] / h[3]), Math.min(0.8, h[1] / h[3]), Math.min(0.8, h[2] / h[3])] : [0.2, 0.21, 0.22]; });
  const near = smear(full, 1), far = smear(near, 3), data = new Uint8Array(full.length * 2); for (let i = 0; i < full.length; i++) { data[i * 2] = Math.min(255, near[i] * 255); data[i * 2 + 1] = Math.min(255, far[i] * 255); }
  // What an open stretch of floor reads, so that counts as fully lit.
  const usual = (from: Float32Array, y: number) => { const j = Math.floor((y - FROM.y) / CELL), all: number[] = []; for (let k = 0; k < Z; k += 3) for (let i = 0; i < X; i += 3) all.push(from[(k * Y + j) * X + i]); all.sort((p, q) => p - q); return all[Math.floor(all.length * 0.3)]; };
  shared.hBase.value.set(usual(near, 0.3), usual(far, 0.6)); const t = new THREE.Data3DTexture(data, X, Y, Z); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; shared.hVol.value = t;
}

const done = new WeakSet<THREE.Material>();
/** Teach a surface about the room it is in. */
export function settle(m: THREE.Material): void {
  if (!(m instanceof THREE.MeshStandardMaterial) || done.has(m)) return; done.add(m); const before = m.onBeforeCompile, key = m.customProgramCacheKey, had = before !== THREE.Material.prototype.onBeforeCompile, name = had ? key.bind(m) : () => ''; m.needsUpdate = true;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r); Object.assign(s.uniforms, shared, air, ultra ? { ...sun, ...seen } : {});
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 hPos;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 hW = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nhW = instanceMatrix * hW;\n#endif\nhPos = (modelMatrix * hW).xyz; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 hPos; uniform mediump sampler3D hVol; uniform vec3 hFrom, hSize, hLo, hHi, hEye; uniform vec2 hBase; uniform vec3 hPool; uniform float hOn;
      ${AIR} ${ultra ? RAYS + SEEN : ''}
      bool hIn() { return hOn > .5 && all(greaterThan(hPos, hLo - .3)) && all(lessThan(hPos, hHi + .3)); }
      vec3 hBend(vec3 d) { if (hOn < .5 || any(lessThan(hPos, hLo - .1)) || any(greaterThan(hPos, hHi))) return d; vec3 s = mix(vec3(-1.), vec3(1.), step(0., d)) * max(abs(d), vec3(1e-4)), t = max((hHi - hPos) / s, (hLo - hPos) / s); return hPos + d * max(.5, min(t.x, min(t.y, t.z))) - hEye; }`)
      .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace('reflectVec = inverseTransformDirection( reflectVec, viewMatrix );', 'reflectVec = normalize(hBend(inverseTransformDirection( reflectVec, viewMatrix )));'))
      // Bounced light, measured where the surface is, takes the place of one picture of the hall for all of it. Then look at what is really next to it.
      .replace('#include <lights_fragment_end>', !ultra ? '#include <lights_fragment_end>' : `
        #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
        { vec3 vN = inverseTransformDirection(normal, viewMatrix), vR = reflect(normalize(hPos - cameraPosition), vN);
          if (hIn() && rOn > .5) { vec3 vS = aSoft(hPos + vN * .3, vN); float vL = dot(vS, vec3(.3, .6, .1)), vI = dot(iblIrradiance, vec3(.3, .6, .1)); radiance *= clamp(1.6 * vL / max(vI, .02), .12, 1.25); iblIrradiance = vS; }
          if (vOn > .5) { vec4 vG = vGlance(hPos, inverseTransformDirection(nonPerturbedNormal, viewMatrix), vR, material.roughness); radiance = mix(radiance, vG.rgb, vG.a); } }
        #endif
        #include <lights_fragment_end>`)
      .replace('#include <aomap_fragment>', `if (hOn > .5) { float hW = mix(.03, 1., smoothstep(1.5, .45, length(hPos.xz - hPool.xy) / hPool.z)); reflectedLight.directDiffuse *= hW; reflectedLight.directSpecular *= hW; }
 if (hIn()) { ${LIT} ${ultra ? `if (rOn > .5) ${EACH_LAMP}` : ''} }
 ${ultra ? 'if (vOn > .5) { float vC = texture2D(vCrease, gl_FragCoord.xy / vSize).r; reflectedLight.indirectDiffuse *= vC; reflectedLight.indirectSpecular *= mix(1., vC, .35 + .65 * clamp(material.roughness * 1.5, 0., 1.)); reflectedLight.directDiffuse *= mix(1., vC, .3); }' : ''}
#include <aomap_fragment>
        if (hOn > .5 && ${fine.on}) { vec3 hN = inverseTransformDirection(normal, viewMatrix), hA = (hPos + hN * .3 - hFrom) / hSize, hB = (hPos + hN * .6 - hFrom) / hSize; if (all(greaterThan(hA, vec3(0.))) && all(lessThan(hA, vec3(1.)))) {
          float hFade = smoothstep(6.4, 3.5, hPos.y); float hO = max(0., texture(hVol, hA).r - hBase.x) * 1.5 + max(0., texture(hVol, hB).g - hBase.y) * 3.2, hL = mix(.24, 1., exp(-hO * 2.2)); hL = mix(1., hL, hFade); hL *= 1. - .12 * smoothstep(.6, -.6, hN.y);
          ${ultra ? 'hL = mix(1., hL, .45); reflectedLight.indirectDiffuse *= hL; reflectedLight.indirectSpecular *= hL;' : 'reflectedLight.indirectDiffuse *= hL; reflectedLight.indirectSpecular *= hL; reflectedLight.directDiffuse *= mix(1., hL, .6); reflectedLight.directSpecular *= mix(1., hL, .4);'} } }`)
      .replace('#include <tonemapping_fragment>', `if (hIn()) ${HAZE}
#include <tonemapping_fragment>`);
  };
  m.customProgramCacheKey = () => `${name()}/hall${fine.on}/${had}`;
}
export const settleAll = (top: THREE.Object3D): void => top.traverse((o) => { if (o instanceof THREE.Mesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) settle(m); });
