import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { mirror } from './surface';

/** Some graphics chips give "not a number" where others give black. The glow would smear one such pixel over half the screen, so none may get that far. Tested by its bits, because a chip may skip a plain comparison. */
const SAFE = 'vec3 safe(vec3 c) { bvec3 bad = equal(floatBitsToUint(c) & 0x7f800000u, uvec3(0x7f800000u)); return any(bad) ? vec3(0.) : clamp(c, 0., 500.); }';
THREE.ShaderChunk.opaque_fragment += '\n{ bvec3 oddBits = equal(floatBitsToUint(gl_FragColor.rgb) & 0x7f800000u, uvec3(0x7f800000u)); if (any(oddBits)) gl_FragColor.rgb = vec3(0.); else gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(500.)); }';

/** What a camera adds: bright things bleed, the corners fall off, a little grain, and film-like contrast. Flat screens only; a headset has no time for it. */
export class Lens {
  private readonly composer: EffectComposer; private readonly pass: RenderPass; private readonly last: ShaderPass; private readonly bloom: UnrealBloomPass; /** 2 is everything, 1 leaves out the mirror in the floor, 0 draws straight to the screen. */ level = 2; private readonly glass = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); private readonly under = new THREE.PerspectiveCamera();
  constructor(private readonly renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })); this.pass = new RenderPass(scene, camera); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42 * 4, 0.7, 1.15);
    // What the glow is made from is kept in plain bytes, a quarter as bright. A byte cannot hold "not a number", whatever the chip does.
    this.bloom.renderTargetBright.texture.type = THREE.UnsignedByteType; const pick = this.bloom.materialHighPassFilter; pick.fragmentShader = pick.fragmentShader.replace(/}\s*$/, 'gl_FragColor = vec4(clamp(gl_FragColor.rgb * .25, 0., 1.), 1.); }'); pick.blending = THREE.NoBlending;
    this.last = new ShaderPass({ uniforms: { tDiffuse: { value: null }, time: { value: 0 }, open: { value: 1 } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse; uniform float time, open;
      vec3 film(vec3 x) { x *= open * .82; vec3 a = x * (2.51 * x + .03), b = x * (2.43 * x + .59) + .14; return clamp(a / b, 0., 1.); }
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + time) * 43758.5453); }
      void main() { vec2 d = u - .5; float r = dot(d, d); vec2 s = d * r * .006; vec3 c = vec3(texture2D(tDiffuse, u - s).r, texture2D(tDiffuse, u).g, texture2D(tDiffuse, u + s).b); c = film(max(c, 0.) * (1. - r * .75));
        float l = dot(c, vec3(.3, .59, .11)); c = mix(c * vec3(.95, 1., 1.07), c * vec3(1.03, 1., .96), smoothstep(.05, .6, l)); c = mix(vec3(l), c, 1.06);
        c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c)); gl_FragColor = vec4(c + (hash(gl_FragCoord.xy) - .5) * .018, 1.); }` });
    this.composer.addPass(this.pass); this.composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse; ${SAFE} void main() { gl_FragColor = vec4(safe(texture2D(tDiffuse, u).rgb), 1.); }` })); this.composer.addPass(this.bloom); this.composer.addPass(this.last);
  }
  size(w: number, h: number): void { this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(w, h); this.glass.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); }
  /** See the room from as far below the floor as the eye is above it. */
  private reflect(scene: THREE.Scene, camera: THREE.Camera): void {
    const { under: u, renderer } = this, at = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); camera.updateWorldMatrix(true, false); camera.matrixWorld.decompose(at, q, s); mirror.gOn.value = 0; if (at.y < 0.05 || at.y > 30) return;
    const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(q), up = new THREE.Vector3(0, 1, 0).applyQuaternion(q); u.position.set(at.x, -at.y, at.z); u.up.set(up.x, -up.y, up.z); u.lookAt(at.x + ahead.x, -at.y - ahead.y, at.z + ahead.z); u.layers.mask = camera.layers.mask; u.projectionMatrix.copy(camera.projectionMatrix); u.projectionMatrixInverse.copy(camera.projectionMatrixInverse); u.updateMatrixWorld(true);
    const was = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate; mirror.gGlass.value = null; renderer.setRenderTarget(this.glass); renderer.clear(); renderer.render(scene, u); renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = auto;
    mirror.gView.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(u.projectionMatrix).multiply(u.matrixWorldInverse); mirror.gGlass.value = this.glass.texture; mirror.gOn.value = 1;
  }
  render(scene: THREE.Scene, camera: THREE.Camera): void { if (this.level > 1) this.reflect(scene, camera); this.pass.scene = scene; this.pass.camera = camera; this.last.uniforms.time.value = (performance.now() / 1000) % 10; this.last.uniforms.open.value = this.renderer.toneMappingExposure; this.composer.render(); mirror.gOn.value = 0; }
}
