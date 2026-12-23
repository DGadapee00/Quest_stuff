import * as THREE from 'three';

/**
 * Fine detail for every painted and metal surface: brush marks, orange peel, scratches and handling wear, down to about a
 * millimeter. It is laid on from three sides by position, so nothing needs its own texture layout and nothing stretches.
 */
export const fine = { on: true };
type Finish = 'brushed' | 'peel' | 'rubber';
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
  const t = new THREE.DataTexture(data, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; tiles.set(kind, t); return t;
}

export function detail<T extends THREE.MeshStandardMaterial>(m: T, kind: Finish = m.metalness > 0.55 ? 'brushed' : m.roughness > 0.6 ? 'rubber' : 'peel', strength = 1): T {
  const [across, lean, rough, grime] = { brushed: [0.16, 0.3, 0.34, 0.16], peel: [0.09, 0.13, 0.22, 0.1], rubber: [0.06, 0.4, 0.2, 0.1] }[kind];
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
        diffuseColor.rgb *= 1. - dFine.w * clamp(dWear * 1.3 + .1, 0., 1.);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (1. + dFine.z * (dRough + dWear * 1.4)), .04, 1.);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + normalMatrix * (vec3(0., dX.y, dX.x) * dW.x + vec3(dY.x, 0., dY.y) * dW.y + vec3(dZ.x, dZ.y, 0.) * dW.z) * dFine.y * faceDirection);');
  };
  m.customProgramCacheKey = () => fine.on ? 'fine' : 'plain';
  return m;
}
