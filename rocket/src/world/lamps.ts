import * as THREE from 'three';
import { HALL } from '../sim/plan';
import { ultra } from './grade';
import { CAST, casts, cone as spread, sort } from './rays';

/**
 * The building's lighting, worked out once at the start. Every lamp shines through the same small cubes that say where
 * things are, so machines, shelves and walls throw shade. The answer is kept as a block of light: how bright and what
 * color each half meter of air is, and which way most of it comes from. After that a hundred lamps cost no more than one.
 */
export interface Lamp { x: number; y: number; z: number; color: THREE.Color; power: number; reach: number; /** 1 shines down only, 0 every way. */ down: number }
export const LAMPS: Lamp[] = [];
export const hang = (x: number, y: number, z: number, color: number, power: number, reach: number, down = 1): void => { LAMPS.push({ x, y, z, color: new THREE.Color(color), power, reach, down }); };

const CELL = 0.5, FROM = new THREE.Vector3(HALL.x0 - 1, -0.5, HALL.z0 - 1), N = [Math.ceil((HALL.x1 - HALL.x0 + 2) / CELL), Math.ceil((HALL.high + 1) / CELL), Math.ceil((HALL.z1 - HALL.z0 + 2) / CELL)] as const;
/** The brightest light that can be written down. */ const MOST = 14;
export const air = { aCol: { value: null as THREE.Data3DTexture | null }, aDir: { value: null as THREE.Data3DTexture | null }, aFrom: { value: FROM }, aSize: { value: new THREE.Vector3(...N).multiplyScalar(CELL) }, aMost: { value: MOST }, aHaze: { value: 0.013 } };

/** `solid` answers whether a point is inside something, `tone` what color the things near it are. */
export function shine(solid: (x: number, y: number, z: number) => boolean, tone: (x: number, y: number, z: number) => [number, number, number] = () => [0.35, 0.35, 0.35]): void {
  if (ultra) sort(LAMPS);
  const [X, Y, Z] = N, all = X * Y * Z, col = new Float32Array(all * 3), dir = new Float32Array(all * 3), full = new Uint8Array(all), at = (i: number, j: number, k: number) => (k * Y + j) * X + i;
  for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { let n = 0; for (const a of [0.12, 0.38]) for (const b of [0.12, 0.38]) for (const c of [0.12, 0.38]) if (solid(FROM.x + i * CELL + a, FROM.y + j * CELL + b, FROM.z + k * CELL + c)) n++; full[at(i, j, k)] = n > 3 ? 1 : 0; }
  /** What the lamps with real shadows add. The air has to know, to bounce it, but surfaces ask those lamps themselves. */
  const kept = ultra ? new Float32Array(all * 3) : col, keptWay = ultra ? new Float32Array(all * 3) : dir;
  const wall = full.slice();
  // A lamp with a shadow also glows a little to the sides and up, off its shade and the dust on it. That part is soft.
  const glowing = CAST.map((l) => ({ ...l, power: l.power * 0.2, down: 0, reach: l.reach * 0.9 }));
  for (const l of ultra ? [...LAMPS.filter((o) => !casts(o)), ...glowing, ...CAST] : LAMPS) { const own = CAST.find((c) => c === l), into = own ? kept : col, way = own ? keptWay : dir;
    const lo = (v: number, o: number) => Math.max(0, Math.floor((v - l.reach - o) / CELL)), hi = (v: number, o: number, n: number) => Math.min(n - 1, Math.floor((v + l.reach - o) / CELL)), { r, g, b } = l.color;
    for (let k = lo(l.z, FROM.z); k <= hi(l.z, FROM.z, Z); k++) for (let j = lo(l.y, FROM.y); j <= hi(l.y, FROM.y, Y); j++) for (let i = lo(l.x, FROM.x); i <= hi(l.x, FROM.x, X); i++) {
      const c = at(i, j, k); if (full[c]) continue; const x = FROM.x + (i + 0.5) * CELL, y = FROM.y + (j + 0.5) * CELL, z = FROM.z + (k + 0.5) * CELL, dx = l.x - x, dy = l.y - y, dz = l.z - z, d = Math.hypot(dx, dy, dz) || 0.01; if (d > l.reach) continue;
      const cone = own ? spread(l, own.slope, dy / d) : l.down > 0 ? 1 - l.down + l.down * Math.max(0, Math.min(1, (dy / d - 0.42) / 0.4)) ** 1.4 : 1, edge = (1 - (d / l.reach) ** 4) ** 2, e = (l.power * cone * edge) / (d * d + 0.35); if (e < 0.004) continue;
      let open = true; for (let s = 0.5; s < d - 0.45 && open; s += 0.34) { const py = y + (dy / d) * s; if (py > 7.2 && dy > 0) break; if (solid(x + (dx / d) * s, py, z + (dz / d) * s)) open = false; } if (!open) continue;
      const w = e * (r * 0.3 + g * 0.6 + b * 0.1); into[c * 3] += e * r; into[c * 3 + 1] += e * g; into[c * 3 + 2] += e * b; way[c * 3] += (dx / d) * w; way[c * 3 + 1] += (dy / d) * w; way[c * 3 + 2] += (dz / d) * w;
    }
  }
  const bounced = ultra ? bounce(wall, col, dir, kept, keptWay, tone) : null;
  // Cubes inside things take the light beside them, so faces do not go black where they meet the air.
  for (let round = 0; round < 2; round++) { const was = full.slice(); for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) { const c = at(i, j, k); if (!was[c]) continue; let n = 0; const s = [0, 0, 0, 0, 0, 0]; for (const o of [1, -1, X, -X, X * Y, -X * Y]) if (!was[c + o]) { n++; for (let q = 0; q < 3; q++) { s[q] += col[(c + o) * 3 + q]; s[q + 3] += dir[(c + o) * 3 + q]; } } if (n) { for (let q = 0; q < 3; q++) { col[c * 3 + q] = s[q] / n; dir[c * 3 + q] = s[q + 3] / n; } full[c] = 0; } } }
  const a = new Uint8Array(all * 4), b = new Uint8Array(all * 4); for (let c = 0; c < all; c++) { const w = col[c * 3] * 0.3 + col[c * 3 + 1] * 0.6 + col[c * 3 + 2] * 0.1 || 1; for (let q = 0; q < 3; q++) { a[c * 4 + q] = Math.min(255, Math.sqrt(col[c * 3 + q] / MOST) * 255); b[c * 4 + q] = 127.5 + 127.5 * Math.max(-1, Math.min(1, dir[c * 3 + q] / w)); } a[c * 4 + 3] = b[c * 4 + 3] = 255; }
  const block = (data: Uint8Array<ArrayBuffer>, mips: boolean) => { const t = new THREE.Data3DTexture(data, X, Y, Z); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.magFilter = THREE.LinearFilter; t.minFilter = mips ? THREE.LinearMipmapNearestFilter : THREE.LinearFilter; t.generateMipmaps = mips; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  if (!bounced) { air.aCol.value = block(a, true); air.aDir.value = block(b, false); return; }
  // Four blocks on top of each other in one, because a surface may only look at so many pictures.
  const four = new Uint8Array(all * 16); four.set(a); four.set(b, all * 4); four.set(bounced.much, all * 8); four.set(bounced.way, all * 12);
  const t = new THREE.Data3DTexture(four, X, Y, Z * 4); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; air.aCol.value = t;
}

/** The brightest bounced light that can be written down. */ const SOFT = 5;
/** Light that has already hit something. Each half meter of air looks out thirty-two ways, takes the color and brightness of whatever it sees there, and does it all again for the second bounce. */
function bounce(full: Uint8Array, col: Float32Array, dir: Float32Array, kept: Float32Array, keptWay: Float32Array, tone: (x: number, y: number, z: number) => [number, number, number]): { much: Uint8Array; way: Uint8Array } {
  const [X, Y, Z] = N, all = X * Y * Z, RAYS = 32, FAR = 26, hue = new Float32Array(all * 3), out = new Float32Array(all * 3), way = new Float32Array(all * 3), old = new Float32Array(all * 3);
  for (let c = 0; c < all; c++) if (full[c]) { const i = c % X, j = Math.floor(c / X) % Y, k = Math.floor(c / (X * Y)); hue.set(tone(FROM.x + (i + 0.5) * CELL, FROM.y + (j + 0.5) * CELL, FROM.z + (k + 0.5) * CELL), c * 3); }
  const rays = Array.from({ length: RAYS }, (_, n) => { const y = 1 - (2 * (n + 0.5)) / RAYS, r = Math.sqrt(1 - y * y), a = n * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  // Walk each ray once and remember where it ended: the last open cube, and the one it hit. How bright that face is under the lamps never changes either.
  const open: number[] = []; for (let c = 0; c < all; c++) if (!full[c]) open.push(c);
  const near = new Int32Array(open.length * RAYS), hits = new Int32Array(open.length * RAYS), first = new Float32Array(open.length * RAYS * 3), bright = (m: Float32Array) => { const w = new Float32Array(all); for (let c = 0; c < all; c++) { const l = m[c * 3] * 0.3 + m[c * 3 + 1] * 0.6 + m[c * 3 + 2] * 0.1; w[c] = l < 1e-4 ? 0 : 1 / l; } return w; }, w1 = bright(col), w2 = bright(kept);
  for (let n = 0, e = 0; n < open.length; n++) { const c = open[n], i = c % X, j = Math.floor(c / X) % Y, k = Math.floor(c / (X * Y)); for (let t = 0; t < RAYS; t++, e++) {
    const [dx, dy, dz] = rays[t]; let x = i + 0.5, y = j + 0.5, z = k + 0.5, last = c; hits[e] = -1;
    for (let s = 0; s < FAR; s++) { x += dx; y += dy; z += dz; if (x < 0 || y < 0 || z < 0 || x >= X || y >= Y || z >= Z) break; const h = ((z | 0) * Y + (y | 0)) * X + (x | 0); if (!full[h]) { last = h; continue; }
      // The face it hit looks back at us, near enough. How square on is the light there?
      const l = last * 3, q = h * 3, p1 = w1[last] ? Math.max(0.12, Math.min(1, -(dir[l] * dx + dir[l + 1] * dy + dir[l + 2] * dz) * w1[last])) : 0, p2 = w2[last] ? Math.max(0.12, Math.min(1, -(keptWay[l] * dx + keptWay[l + 1] * dy + keptWay[l + 2] * dz) * w2[last])) : 0;
      for (let v = 0; v < 3; v++) first[e * 3 + v] = ((col[l + v] * p1 + kept[l + v] * p2) * hue[q + v]) / Math.PI; near[e] = last; hits[e] = h; break; } } }
  for (let round = 0; round < 3; round++) {
    for (let n = 0, e = 0; n < open.length; n++) {
      let r = 0, g = 0, b = 0, wx = 0, wy = 0, wz = 0; for (let t = 0; t < RAYS; t++, e++) { const h = hits[e] * 3; if (h < 0) continue; const l = near[e] * 3, lr = first[e * 3] + old[l] * hue[h], lg = first[e * 3 + 1] + old[l + 1] * hue[h + 1], lb = first[e * 3 + 2] + old[l + 2] * hue[h + 2], w = lr * 0.3 + lg * 0.6 + lb * 0.1, d = rays[t]; r += lr; g += lg; b += lb; wx += d[0] * w; wy += d[1] * w; wz += d[2] * w; }
      const c = open[n] * 3; out[c] = r / RAYS; out[c + 1] = g / RAYS; out[c + 2] = b / RAYS; way[c] = wx / RAYS; way[c + 1] = wy / RAYS; way[c + 2] = wz / RAYS;
    }
    old.set(out);
  }
  // Inside things, take what is beside them.
  const shut = full.slice(); for (let round = 0; round < 2; round++) { const was = shut.slice(); for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) { const c = (k * Y + j) * X + i; if (!was[c]) continue; let n = 0; const s = [0, 0, 0, 0, 0, 0]; for (const o of [1, -1, X, -X, X * Y, -X * Y]) if (!was[c + o]) { n++; for (let q = 0; q < 3; q++) { s[q] += out[(c + o) * 3 + q]; s[q + 3] += way[(c + o) * 3 + q]; } } if (n) { for (let q = 0; q < 3; q++) { out[c * 3 + q] = s[q] / n; way[c * 3 + q] = s[q + 3] / n; } shut[c] = 0; } } }
  const much = new Uint8Array(all * 4), which = new Uint8Array(all * 4); for (let c = 0; c < all; c++) { const w = out[c * 3] * 0.3 + out[c * 3 + 1] * 0.6 + out[c * 3 + 2] * 0.1 || 1; for (let q = 0; q < 3; q++) { much[c * 4 + q] = Math.min(255, Math.sqrt(out[c * 3 + q] / SOFT) * 255); which[c * 4 + q] = 127.5 + 127.5 * Math.max(-1, Math.min(1, way[c * 3 + q] / w)); } much[c * 4 + 3] = which[c * 4 + 3] = 255; }
  return { much, way: which };
}

/** The full picture's own way to read the four blocks. `aSoft` is the bounced light that lands on a face looking along `n`. */
const AIR_ULTRA = `uniform mediump sampler3D aCol; uniform vec3 aFrom, aSize; uniform float aMost;
  vec3 aRead(vec3 p, float which) { vec3 q = clamp((p - aFrom) / aSize, 0., 1.); q.z = (clamp(q.z, ${(0.5 / N[2]).toFixed(5)}, ${(1 - 0.5 / N[2]).toFixed(5)}) + which) * .25; return textureLod(aCol, q, 0.).rgb; }
  vec3 aLight(vec3 p, float lod) { vec3 c = aRead(p, 0.); return c * c * aMost; }
  vec3 aSoft(vec3 p, vec3 n) { vec3 c = aRead(p, 2.), d = aRead(p, 3.) * 2. - 1.; return c * c * ${SOFT}. * 4.6 * max(.12, 1. + 2. * dot(d, n)); }`;
const LIT_ULTRA = `{ vec3 aN = inverseTransformDirection(normal, viewMatrix), aP = hPos + aN * .32, aE = aLight(aP, 0.), aD = aRead(aP, 1.) * 2. - 1.; float aK = clamp(length(aD), 0., 1.);
  if (dot(aE, vec3(1.)) > .004) { IncidentLight aL; aL.color = aE * aK; aL.direction = normalize((viewMatrix * vec4(aD + vec3(0., .001, 0.), 0.)).xyz); aL.visible = true; RE_Direct(aL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); reflectedLight.indirectDiffuse += aE * (1. - aK) * .55 * BRDF_Lambert(material.diffuseColor); } }`;
/** What every surface needs to know to use it. */
export const AIR = ultra ? AIR_ULTRA : `uniform mediump sampler3D aCol, aDir; uniform vec3 aFrom, aSize; uniform float aMost, aHaze;
  vec3 aLight(vec3 p, float lod) { vec3 c = textureLod(aCol, clamp((p - aFrom) / aSize, 0., 1.), lod).rgb; return c * c * aMost; }`;
/** Lamp light on a surface: most of it from one way, so it shapes and glints, and the rest from all round. */
export const LIT = ultra ? LIT_ULTRA : `{ vec3 aN = inverseTransformDirection(normal, viewMatrix), aP = hPos + aN * .32, aE = aLight(aP, 0.), aD = texture(aDir, (aP - aFrom) / aSize).rgb * 2. - 1.; float aK = clamp(length(aD), 0., 1.);
  IncidentLight aL; aL.color = aE * aK; aL.direction = normalize((viewMatrix * vec4(aD + vec3(0., .001, 0.), 0.)).xyz); aL.visible = true; RE_Direct(aL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  reflectedLight.indirectDiffuse += (aE * (1. - aK) * .55 + aLight(hPos + aN * 1.3, 2.) * .5) * BRDF_Lambert(material.diffuseColor); }`;
/** Dusty air: it glows where lamps shine through it, and hides what is far away. */
export const HAZE = ultra ? '{}' : `{ vec3 aV = hPos - cameraPosition; float aF = 1. - exp(-length(aV) * aHaze); vec3 aC = aLight(cameraPosition + aV * .55, 3.) * .06 + vec3(.006, .010, .016); gl_FragColor.rgb = mix(gl_FragColor.rgb, aC, aF); }`;

/** Shafts of light under the high lamps, and a glow about small ones. They add up, so they are never dark. */
export function shafts(root: THREE.Object3D, list: { x: number; y: number; z: number; tall: number; wide: number; color: number; strong: number }[]): void {
  if (ultra) return; // there, the dust itself is lit
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'attribute vec4 tint; varying vec4 vT; varying vec2 vU; varying vec3 vN, vV; void main() { vT = tint; vU = uv; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'varying vec4 vT; varying vec2 vU; varying vec3 vN, vV; void main() { float e = abs(dot(normalize(vec3(vN.x, 0., vN.z)), normalize(vec3(vV.x, 0., vV.z)))), d = length(vV); gl_FragColor = vec4(vT.rgb * vT.a * pow(e, 2.2) * pow(vU.y, 1.7) * smoothstep(1., 5., d), 1.); }' });
  const g = new THREE.CylinderGeometry(0.16, 1, 1, 24, 1, true).translate(0, -0.5, 0), mesh = new THREE.InstancedMesh(g, m, list.length), tint = new Float32Array(list.length * 4), c = new THREE.Color(), q = new THREE.Quaternion();
  list.forEach((s, i) => { mesh.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(s.wide, s.tall, s.wide))); c.set(s.color); tint.set([c.r, c.g, c.b, s.strong], i * 4); }); g.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 4)); mesh.frustumCulled = false; mesh.raycast = () => {}; root.add(mesh);
}
const soft = new Map<number, THREE.SpriteMaterial>();
let halo: THREE.CanvasTexture | undefined;
export function glowAt(root: THREE.Object3D, x: number, y: number, z: number, size: number, color: number, wide = 1): void {
  if (ultra) return;
  if (!halo) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, f = g.createRadialGradient(64, 64, 0, 64, 64, 64); f.addColorStop(0, 'rgba(255,255,255,.5)'); f.addColorStop(0.2, 'rgba(255,255,255,.16)'); f.addColorStop(0.55, 'rgba(255,255,255,.035)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 0, 128, 128); halo = new THREE.CanvasTexture(c); }
  let m = soft.get(color); if (!m) soft.set(color, m = new THREE.SpriteMaterial({ map: halo, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); const s = new THREE.Sprite(m); s.position.set(x, y, z); s.scale.set(size * wide, size, 1); s.raycast = () => {}; root.add(s);
}
