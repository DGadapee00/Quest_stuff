import * as THREE from 'three';
import { HALL } from '../sim/plan';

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

/** `solid` answers whether a point is inside something. */
export function shine(solid: (x: number, y: number, z: number) => boolean): void {
  const [X, Y, Z] = N, all = X * Y * Z, col = new Float32Array(all * 3), dir = new Float32Array(all * 3), full = new Uint8Array(all), at = (i: number, j: number, k: number) => (k * Y + j) * X + i;
  for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { let n = 0; for (const a of [0.12, 0.38]) for (const b of [0.12, 0.38]) for (const c of [0.12, 0.38]) if (solid(FROM.x + i * CELL + a, FROM.y + j * CELL + b, FROM.z + k * CELL + c)) n++; full[at(i, j, k)] = n > 3 ? 1 : 0; }
  for (const l of LAMPS) {
    const lo = (v: number, o: number) => Math.max(0, Math.floor((v - l.reach - o) / CELL)), hi = (v: number, o: number, n: number) => Math.min(n - 1, Math.floor((v + l.reach - o) / CELL)), { r, g, b } = l.color;
    for (let k = lo(l.z, FROM.z); k <= hi(l.z, FROM.z, Z); k++) for (let j = lo(l.y, FROM.y); j <= hi(l.y, FROM.y, Y); j++) for (let i = lo(l.x, FROM.x); i <= hi(l.x, FROM.x, X); i++) {
      const c = at(i, j, k); if (full[c]) continue; const x = FROM.x + (i + 0.5) * CELL, y = FROM.y + (j + 0.5) * CELL, z = FROM.z + (k + 0.5) * CELL, dx = l.x - x, dy = l.y - y, dz = l.z - z, d = Math.hypot(dx, dy, dz) || 0.01; if (d > l.reach) continue;
      const cone = l.down > 0 ? 1 - l.down + l.down * Math.max(0, Math.min(1, (dy / d - 0.42) / 0.4)) ** 1.4 : 1, edge = (1 - (d / l.reach) ** 4) ** 2, e = (l.power * cone * edge) / (d * d + 0.35); if (e < 0.004) continue;
      let open = true; for (let s = 0.5; s < d - 0.45 && open; s += 0.34) { const py = y + (dy / d) * s; if (py > 7.2 && dy > 0) break; if (solid(x + (dx / d) * s, py, z + (dz / d) * s)) open = false; } if (!open) continue;
      const w = e * (r * 0.3 + g * 0.6 + b * 0.1); col[c * 3] += e * r; col[c * 3 + 1] += e * g; col[c * 3 + 2] += e * b; dir[c * 3] += (dx / d) * w; dir[c * 3 + 1] += (dy / d) * w; dir[c * 3 + 2] += (dz / d) * w;
    }
  }
  // Cubes inside things take the light beside them, so faces do not go black where they meet the air.
  for (let round = 0; round < 2; round++) { const was = full.slice(); for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) { const c = at(i, j, k); if (!was[c]) continue; let n = 0; const s = [0, 0, 0, 0, 0, 0]; for (const o of [1, -1, X, -X, X * Y, -X * Y]) if (!was[c + o]) { n++; for (let q = 0; q < 3; q++) { s[q] += col[(c + o) * 3 + q]; s[q + 3] += dir[(c + o) * 3 + q]; } } if (n) { for (let q = 0; q < 3; q++) { col[c * 3 + q] = s[q] / n; dir[c * 3 + q] = s[q + 3] / n; } full[c] = 0; } } }
  const a = new Uint8Array(all * 4), b = new Uint8Array(all * 4); for (let c = 0; c < all; c++) { const w = col[c * 3] * 0.3 + col[c * 3 + 1] * 0.6 + col[c * 3 + 2] * 0.1 || 1; for (let q = 0; q < 3; q++) { a[c * 4 + q] = Math.min(255, Math.sqrt(col[c * 3 + q] / MOST) * 255); b[c * 4 + q] = 127.5 + 127.5 * Math.max(-1, Math.min(1, dir[c * 3 + q] / w)); } a[c * 4 + 3] = b[c * 4 + 3] = 255; }
  const block = (data: Uint8Array<ArrayBuffer>, mips: boolean) => { const t = new THREE.Data3DTexture(data, X, Y, Z); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.magFilter = THREE.LinearFilter; t.minFilter = mips ? THREE.LinearMipmapNearestFilter : THREE.LinearFilter; t.generateMipmaps = mips; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  air.aCol.value = block(a, true); air.aDir.value = block(b, false);
}

/** What every surface needs to know to use it. */
export const AIR = `uniform mediump sampler3D aCol, aDir; uniform vec3 aFrom, aSize; uniform float aMost, aHaze;
  vec3 aLight(vec3 p, float lod) { vec3 c = textureLod(aCol, clamp((p - aFrom) / aSize, 0., 1.), lod).rgb; return c * c * aMost; }`;
/** Lamp light on a surface: most of it from one way, so it shapes and glints, and the rest from all round. */
export const LIT = `{ vec3 aN = inverseTransformDirection(normal, viewMatrix), aP = hPos + aN * .32, aE = aLight(aP, 0.), aD = texture(aDir, (aP - aFrom) / aSize).rgb * 2. - 1.; float aK = clamp(length(aD), 0., 1.);
  IncidentLight aL; aL.color = aE * aK; aL.direction = normalize((viewMatrix * vec4(aD + vec3(0., .001, 0.), 0.)).xyz); aL.visible = true; RE_Direct(aL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  reflectedLight.indirectDiffuse += (aE * (1. - aK) * .55 + aLight(hPos + aN * 1.3, 2.) * .5) * BRDF_Lambert(material.diffuseColor); }`;
/** Dusty air: it glows where lamps shine through it, and hides what is far away. */
export const HAZE = `{ vec3 aV = hPos - cameraPosition; float aF = 1. - exp(-length(aV) * aHaze); vec3 aC = aLight(cameraPosition + aV * .55, 3.) * .06 + vec3(.006, .010, .016); gl_FragColor.rgb = mix(gl_FragColor.rgb, aC, aF); }`;

/** Shafts of light under the high lamps, and a glow about small ones. They add up, so they are never dark. */
export function shafts(root: THREE.Object3D, list: { x: number; y: number; z: number; tall: number; wide: number; color: number; strong: number }[]): void {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'attribute vec4 tint; varying vec4 vT; varying vec2 vU; varying vec3 vN, vV; void main() { vT = tint; vU = uv; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'varying vec4 vT; varying vec2 vU; varying vec3 vN, vV; void main() { float e = abs(dot(normalize(vec3(vN.x, 0., vN.z)), normalize(vec3(vV.x, 0., vV.z)))), d = length(vV); gl_FragColor = vec4(vT.rgb * vT.a * pow(e, 2.2) * pow(vU.y, 1.7) * smoothstep(1., 5., d), 1.); }' });
  const g = new THREE.CylinderGeometry(0.16, 1, 1, 24, 1, true).translate(0, -0.5, 0), mesh = new THREE.InstancedMesh(g, m, list.length), tint = new Float32Array(list.length * 4), c = new THREE.Color(), q = new THREE.Quaternion();
  list.forEach((s, i) => { mesh.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(s.wide, s.tall, s.wide))); c.set(s.color); tint.set([c.r, c.g, c.b, s.strong], i * 4); }); g.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 4)); mesh.frustumCulled = false; mesh.raycast = () => {}; root.add(mesh);
}
const soft = new Map<number, THREE.SpriteMaterial>();
let halo: THREE.CanvasTexture | undefined;
export function glowAt(root: THREE.Object3D, x: number, y: number, z: number, size: number, color: number, wide = 1): void {
  if (!halo) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, f = g.createRadialGradient(64, 64, 0, 64, 64, 64); f.addColorStop(0, 'rgba(255,255,255,.5)'); f.addColorStop(0.2, 'rgba(255,255,255,.16)'); f.addColorStop(0.55, 'rgba(255,255,255,.035)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 0, 128, 128); halo = new THREE.CanvasTexture(c); }
  let m = soft.get(color); if (!m) soft.set(color, m = new THREE.SpriteMaterial({ map: halo, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); const s = new THREE.Sprite(m); s.position.set(x, y, z); s.scale.set(size * wide, size, 1); s.raycast = () => {}; root.add(s);
}
