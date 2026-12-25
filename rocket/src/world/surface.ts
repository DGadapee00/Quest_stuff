import * as THREE from 'three';
import { finer, ultra } from './grade';

/**
 * Fine detail for every painted and metal surface: brush marks, orange peel, scratches and handling wear, down to about a
 * millimeter. It is laid on from three sides by position, so nothing needs its own texture layout and nothing stretches.
 */
export const fine = { on: true };
export type Finish = 'brushed' | 'peel' | 'rubber';
const SIZE = 512, tiles = new Map<Finish, THREE.DataTexture>();

/** Red and green: which way the surface leans. Blue: how rough it is. Tiles in both directions. */
function tile(kind: Finish): THREE.DataTexture {
  const had = tiles.get(kind); if (had) return had;
  let seed = 11; const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647, N = SIZE, h = new Float32Array(N * N), rough = new Float32Array(N * N), at = (x: number, y: number) => ((y + N) % N) * N + ((x + N) % N);
  /** Smooth noise with cells of a by b pixels. */
  const noise = (a: number, b: number, amount: number, into: Float32Array) => { const [w, t] = [N / a, N / b], v = Float32Array.from({ length: w * t }, next); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const [u, s] = [x / a, y / b], [i, j] = [Math.floor(u), Math.floor(s)], f = (k: number) => k * k * (3 - 2 * k), [p, q] = [f(u - i), f(s - j)], g = (m: number, n: number) => v[(n % t) * w + (m % w)]; into[y * N + x] += amount * ((g(i, j) * (1 - p) + g(i + 1, j) * p) * (1 - q) + (g(i, j + 1) * (1 - p) + g(i + 1, j + 1) * p) * q - 0.5); } };
  if (kind === 'brushed') { noise(128, 2, 0.5, h); noise(64, 4, 0.35, h); noise(256, 1, 0.35, h); noise(64, 64, 0.7, rough); noise(128, 4, 0.5, rough); }
  if (kind === 'peel') { noise(16, 16, 1.5, h); noise(8, 8, 0.5, h); noise(2, 2, 0.05, h); noise(64, 64, 0.6, rough); noise(16, 16, 0.25, rough); }
  if (kind === 'rubber') { noise(4, 4, 1, h); noise(2, 2, 0.6, h); noise(32, 32, 0.5, rough); }
  // Scratches from being handled.
  for (let i = 0; i < (kind === 'rubber' ? 10 : 46); i++) { let [x, y] = [next() * N, next() * N]; const a = next() * 6.283, long = 20 + next() * 130, deep = 0.35 + next() * 0.6, bow = (next() - 0.5) * 0.01; for (let k = 0; k < long; k++) { x += Math.cos(a + bow * k); y += Math.sin(a + bow * k); const c = at(Math.round(x), Math.round(y)); h[c] -= deep * Math.sin((k / long) * Math.PI); rough[c] += 0.35; } }
  const data = new Uint8Array(N * N * 4), k = kind === 'peel' ? 60 : 46, byte = (v: number) => Math.max(0, Math.min(255, Math.round(128 + v)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; data[i] = byte((h[at(x - 1, y)] - h[at(x + 1, y)]) * k); data[i + 1] = byte((h[at(x, y - 1)] - h[at(x, y + 1)]) * k); data[i + 2] = byte(rough[y * N + x] * 150); data[i + 3] = 255; }
  const t = new THREE.DataTexture(data, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = ultra ? 8 : 1; t.needsUpdate = true; tiles.set(kind, t); return t;
}

export const finishOf = (metalness: number, roughness: number): Finish => metalness > 0.55 ? 'brushed' : roughness > 0.6 ? 'rubber' : 'peel';
/** Any number of paints in one draw: each corner of the mesh carries its own color, metalness and roughness. */
const mixes = new Map<Finish, THREE.MeshStandardMaterial>();
export function mixed(kind: Finish): THREE.MeshStandardMaterial {
  const had = mixes.get(kind); if (had) return had; const m = detail(new THREE.MeshStandardMaterial({ vertexColors: true }), kind), inner = m.onBeforeCompile, key = m.customProgramCacheKey; mixes.set(kind, m); m.userData.mixed = kind;
  m.onBeforeCompile = (s, r) => { inner.call(m, s, r); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 finish; varying vec2 vFin;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFin = finish.xy;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFin;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vFin.y;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vFin.x;'); };
  m.customProgramCacheKey = () => `${key.call(m)}/mixed`; return m;
}
/** What a wet or polished floor shows: the room, upside down. Flat screens only, filled in by the lens. */
export const mirror = { gGlass: { value: null as THREE.Texture | null }, gView: { value: new THREE.Matrix4() }, gOn: { value: 0 } };
/** Concrete and floor paint, worn by feet and wheels: joints every six meters, tire marks, and patches that shine less. Laid on by position. */
let ground: THREE.CanvasTexture | undefined;
export function worn(color: number, rough: number, joints = 1): THREE.MeshStandardMaterial {
  if (!ground) {
    const c = document.createElement('canvas'); c.width = c.height = 1024 * finer; const g = c.getContext('2d')!; g.scale(finer, finer); let seed = 5; const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647, soft = (n: number, r0: number, r1: number, ink: (a: number) => string, a: number) => { for (let i = 0; i < n; i++) { const [x, y, r] = [next() * 1024, next() * 1024, r0 + next() * (r1 - r0)]; for (const dx of [-1024, 0, 1024]) for (const dy of [-1024, 0, 1024]) { if (x + dx < -r || x + dx > 1024 + r || y + dy < -r || y + dy > 1024 + r) continue; const f = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); f.addColorStop(0, ink(a)); f.addColorStop(1, ink(0)); g.fillStyle = f; g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r); } } };
    // Red: light and dark. Green: how dull. Blue: the joints.
    g.fillStyle = 'rgb(128,128,0)'; g.fillRect(0, 0, 1024, 1024); soft(70, 60, 260, (a) => `rgba(100,170,0,${a})`, 0.3); soft(60, 40, 200, (a) => `rgba(155,85,0,${a})`, 0.3); soft(26, 5, 26, (a) => `rgba(70,60,0,${a})`, 0.5);
    for (let i = 0; i < 9000; i++) { const v = Math.floor(80 + next() * 100); g.fillStyle = `rgba(${v},${120 + Math.floor(next() * 60)},0,.28)`; g.fillRect(next() * 1024, next() * 1024, 1 + next() * 2, 1 + next() * 2); }
    for (let i = 0; i < 12; i++) { const [x, y, a, r] = [next() * 1024, next() * 1024, next() * 6.283, 200 + next() * 900]; for (const off of [0, 7, 14]) { g.strokeStyle = `rgba(66,190,0,${0.1 + next() * 0.12})`; g.lineWidth = 4; for (const dx of [-1024, 0, 1024]) for (const dy of [-1024, 0, 1024]) { g.beginPath(); g.arc(x + dx, y + dy, r + off, a, a + 0.25 + 90 / r); g.stroke(); } } }
    for (let i = 0; i < 130; i++) { g.strokeStyle = `rgba(${next() > 0.5 ? 185 : 70},180,0,.22)`; g.lineWidth = 1; const [x, y, a, l] = [next() * 1024, next() * 1024, next() * 6.283, 14 + next() * 90]; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    // A crack or two, and the saw cuts.
    for (let i = 0; i < 3; i++) { let [x, y, a] = [next() * 900 + 60, next() * 900 + 60, next() * 6.283]; g.strokeStyle = 'rgba(62,210,0,.6)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 22; k++) { a += (next() - 0.5) * 1.1; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); } g.stroke(); }
    g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgb(0,0,255)'; g.lineWidth = 5; g.strokeRect(0, 0, 1024, 1024); g.globalCompositeOperation = 'source-over';
    ground = new THREE.CanvasTexture(c); ground.wrapS = ground.wrapT = THREE.RepeatWrapping; ground.anisotropy = ultra ? 16 : 4;
  }
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02 }), tile = ground;
  m.onBeforeCompile = (s) => {
    if (!fine.on) return; Object.assign(s.uniforms, mirror); s.uniforms.gTile = { value: tile }; s.uniforms.gJoint = { value: joints };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 gPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\ngPos = (modelMatrix * vec4(position, 1.)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 gPos; uniform sampler2D gTile, gGlass; uniform mat4 gView; uniform float gJoint, gOn;')
      .replace('#include <aomap_fragment>', `if (gOn > .5) { vec4 gC = gView * vec4(gPos.x, 0., gPos.y, 1.); vec2 gU = gC.xy / gC.w + (gA.rg - .5) * .02 * (.3 + roughnessFactor); vec3 gR = textureLod(gGlass, gU, clamp(roughnessFactor * 9. - .6, 0., 6.)).rgb; reflectedLight.indirectSpecular = gR * EnvironmentBRDF(geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.roughness) * 1.25; }\n#include <aomap_fragment>`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 gA = texture2D(gTile, gPos / 6.).rgb, gB = texture2D(gTile, (gPos.yx + 3.7) / 19.3).rgb; float gCut = gA.b * gJoint; diffuseColor.rgb *= (1. + (gA.r - .5) * .75 + (gB.r - .5) * .55) * (1. - .55 * gCut);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat gWet = smoothstep(.56, .43, texture2D(gTile, (gPos + 11.) / 31.).g) * gJoint; roughnessFactor = mix(clamp(roughnessFactor + (gA.g - .5) * .5 + (gB.g - .5) * .45 + gCut * .4, .06, 1.), .07, gWet * .85); diffuseColor.rgb *= 1. - .45 * gWet;');
    // Up close, concrete has grit and little pits, and the trowel left it not quite flat.
    if (ultra) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float gE = .0022, gH = texture2D(gTile, gPos * 1.7).g; vec2 gL = vec2(gH - texture2D(gTile, (gPos + vec2(gE, 0.)) * 1.7).g, gH - texture2D(gTile, (gPos + vec2(0., gE)) * 1.7).g); vec2 gW = vec2(sin(gPos.x * 1.3 + sin(gPos.y * .8)), sin(gPos.y * 1.1 + sin(gPos.x * .9))) * .0022; normal = normalize(normal + (viewMatrix * vec4((gL.x * .5 + gW.x) * (1. - gWet), 0., (gL.y * .5 + gW.y) * (1. - gWet), 0.)).xyz * smoothstep(14., 2., length(vViewPosition))); }`);
  };
  m.customProgramCacheKey = () => `worn${fine.on}`; return m;
}

export function detail<T extends THREE.MeshStandardMaterial>(m: T, kind: Finish = finishOf(m.metalness, m.roughness), strength = 1): T {
  const [across, lean, rough, grime] = { brushed: [0.16, 0.3, 0.34, 0.16], peel: [0.09, 0.13, 0.22, 0.1], rubber: [0.06, 0.4, 0.2, 0.1] }[kind];
  if (kind === 'peel') { const d = m as unknown as { defines?: Record<string, unknown> }; d.defines = { ...d.defines, WORN_PAINT: '' }; }
  m.onBeforeCompile = (s) => {
    if (!fine.on) return;
    s.uniforms.dTile = { value: tile(kind) }; s.uniforms.dFine = { value: new THREE.Vector4(1 / across, lean * strength, rough * strength, grime * strength) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 dPos; varying vec3 dNor;').replace('#include <begin_vertex>', '#include <begin_vertex>\ndPos = position; dNor = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 dPos; varying vec3 dNor; uniform sampler2D dTile; uniform vec4 dFine; uniform mat3 normalMatrix;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 dW = pow(abs(normalize(dNor)), vec3(5.)); dW /= dW.x + dW.y + dW.z; vec3 dP = dPos * dFine.x;
        vec3 dX = texture2D(dTile, dP.zy).xyz * 2. - 1., dY = texture2D(dTile, dP.xz).xyz * 2. - 1., dZ = texture2D(dTile, dP.xy).xyz * 2. - 1.;
        vec2 dBig = (dW.x > dW.y && dW.x > dW.z ? dP.zy : dW.y > dW.z ? dP.xz : dP.xy) * .13; float dWear = texture2D(dTile, dBig).b * 2. - 1., dRough = dX.z * dW.x + dY.z * dW.y + dZ.z * dW.z;
        diffuseColor.rgb *= 1. - dFine.w * clamp(dWear * 1.3 + .1, 0., 1.);
        float dBare = 0.;
        #ifdef WORN_PAINT
          // Paint goes first where hands and carts knock it: along edges, more on bright machine colors. Under it is dark steel.
          vec3 dC = diffuseColor.rgb; float dSat = (max(dC.r, max(dC.g, dC.b)) - min(dC.r, min(dC.g, dC.b))) / (max(dC.r, max(dC.g, dC.b)) + .02), dPx = length(fwidth(dPos)), dBend = length(fwidth(normalize(dNor))) / max(dPx, 1e-5), dNear = smoothstep(.012, .002, dPx);
          vec2 dQ = dBig / .13 / dFine.x; float dN = texture2D(dTile, dQ * 1.9).b * .62 + texture2D(dTile, dQ * 7.3).b * .38, dLot = smoothstep(.1, .75, dSat);
          float dEdge = smoothstep(28., 90., dBend) * dNear; dBare = smoothstep(.0, .05, dN - (.74 - .1 * dLot - .3 * dEdge)) * (.62 + .38 * dLot);
          float dDirt = smoothstep(.42, .72, texture2D(dTile, dQ * vec2(.9, .23)).b) * (.46 + .2 * dLot);
          diffuseColor.rgb = mix(diffuseColor.rgb * (1. - dDirt) + vec3(.035, .024, .015) * dDirt * .6, vec3(.085, .078, .072), dBare);
        #endif`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (1. + dFine.z * (dRough + dWear * 1.4)) + dBare * .12, .04, 1.);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, .75, dBare);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + normalMatrix * (vec3(0., dX.y, dX.x) * dW.x + vec3(dY.x, 0., dY.y) * dW.y + vec3(dZ.x, dZ.y, 0.) * dW.z) * dFine.y * faceDirection);');
  };
  m.customProgramCacheKey = () => fine.on ? `fine${kind}` : 'plain';
  return m;
}
