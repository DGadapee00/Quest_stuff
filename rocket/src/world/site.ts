import * as THREE from 'three';
import { EYE, indoors, pool } from './occlude';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { part, type Department } from '../sim/catalog';
import type { Program } from '../sim/program';
import { COLOR, add, bake, box, canvasTexture, darkMetal, grain, metal, paint, pipe, rod, sign, turned, type Place } from './kit';
import { CELLS, HALL, route } from '../sim/plan';
import { Facility } from './facility';
import { grass, sky as heavens, trees } from './outdoors';
import { worn } from './surface';
import { most, ultra } from './grade';
import { RocketModel } from './rocket';
import * as Round from './round';

export const CRADLE = new THREE.Vector3(-9, 1.4, 0); // engine end of the rocket in the hangar
export const PAD = new THREE.Vector3(90, 1.6, 0); // engine end on the pad
const ROLL_SECONDS = 14;
interface Crew { root: THREE.Group; arms: THREE.Group[]; head: THREE.Group; way: [number, number][]; to: string }

/** The ground, the hangar, the pad and the crew. */
export class Site {
  readonly rocket = new RocketModel();
  private readonly grounds = new THREE.Group();
  private readonly mover = new THREE.Group();
  private readonly crew: Crew[] = [];
  readonly facility = new Facility();
  private readonly sky = new THREE.HemisphereLight(0x9fb6d0, 0x4a4238, 0.1);
  private readonly sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
  /** The launch mount, tower, masts and tanks. */
  private readonly stand = new THREE.Group();
  private slab!: THREE.Mesh; private lawn?: ReturnType<typeof grass>; private hall: THREE.Texture | null = null; private open: THREE.Texture | null = null; private renderer!: THREE.WebGLRenderer;
  /** Low in the east-southeast, an hour after sunrise. */ private static readonly LOW = new THREE.Vector3(0.86, 0.17, -0.34).normalize();
  private roll = 1; // 0 in the hangar, 1 standing on the pad
  private time = 0;

  constructor(private readonly scene: THREE.Scene, private readonly program: Program, renderer: THREE.WebGLRenderer) {
    this.renderer = renderer; const maker = new THREE.PMREMGenerator(renderer); scene.environment = maker.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.5;
    scene.add(this.sky, this.sun, this.sun.target);
    this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(ultra ? Math.min(4096, most) : 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 3;
    this.land(); scene.add(this.facility.root, this.facility.moving); this.pad();
    scene.add(this.rocket.root); this.transporter();
    program.state.robots.forEach((r, i) => this.crew.push(this.robot(r.name, [COLOR.orange, 0x3b8fd0, 0x4fb07a][i], i)));
    this.roll = program.state.onPad ? 1 : 0;
    this.update(0);
  }
  /** What shiny things reflect is this building: its lamps, its windows and its floor. */
  reflect(renderer: THREE.WebGLRenderer): void {
    const { scene } = this, maker = new THREE.PMREMGenerator(renderer); this.grounds.visible = false; this.facility.whole(); const hall = maker.fromScene(scene, 0.02, 0.1, 200, { size: 256, position: EYE }).texture; scene.environment?.dispose(); scene.environment = this.hall = hall; scene.environmentIntensity = 0.9; maker.dispose();
  }
  /** Outside, shiny things show the sky and the pad. Taken the first time anyone goes there. */
  private outdoors(): void { const { scene } = this, k = this.k, maker = new THREE.PMREMGenerator(this.renderer), lawn = this.lawn!; lawn.visible = false; scene.environmentIntensity = 0; this.open = maker.fromScene(scene, 0.01, 0.5, 6000, { size: 256, position: new THREE.Vector3(PAD.x - 6 * k, 4 * k, 12 * k) }).texture; lawn.visible = true; maker.dispose(); }
  /** Keep the sharp shadows where the player is looking. */
  light(place: Place, x: number, z = 0, yard = place === 'pad'): void {
    indoors(place !== 'space' && place !== 'moon' && place !== 'stand'); pool(place === 'pad' ? PAD.x - 4 : x, place === 'pad' ? 6 * this.k : z - 1.2, place === 'pad' ? 30 * this.k : 4.4);
    const out = place === 'pad'; this.sun.intensity = out ? 3.4 : ultra ? 0 : 0.95; this.sun.shadow.autoUpdate = out || !ultra; this.sun.color.set(out ? 0xf2f4ff : 0xffe6c4); this.sky.intensity = out ? 0.7 : 0.08;
    this.grounds.visible = yard; this.facility.look(x, z);
    if (ultra && this.hall) { if (this.lawn) { this.lawn.visible = out || yard; const s = this.slab.scale.x; this.lawn.bare.set(92, 0, 15.8 * s, 0); } if (out && !this.open) { this.sun.intensity = 0; indoors(false); this.outdoors(); } this.scene.environment = out ? this.open : this.hall; this.scene.environmentIntensity = out ? 1 : 0.9; if (out) { this.sun.intensity = 2; this.sun.color.set(0xffc48a); this.sky.intensity = 0; } }
    const [center, reach] = place === 'pad' ? [new THREE.Vector3(PAD.x - 2, 6 * this.k, 8 * this.k), 34 * this.k] : [new THREE.Vector3(x, 1, z - 2.6), 7];
    this.sun.target.position.copy(center); this.sun.position.copy(center).add(place === 'pad' ? (ultra ? Site.LOW.clone().multiplyScalar(74) : new THREE.Vector3(-34, 50, 40)).multiplyScalar(this.k) : new THREE.Vector3(-5, 14, 8));
    const c = this.sun.shadow.camera; c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 1; c.far = place === 'pad' ? 150 * this.k : 32; c.updateProjectionMatrix();
  }

  private land(): void {
    const { scene } = this;
    if (ultra) { this.meadow(); return; }
    const sky = canvasTexture(2048, 1024, (g) => {
      const f = g.createLinearGradient(0, 0, 0, 560); f.addColorStop(0, '#070c18'); f.addColorStop(0.45, '#14233c'); f.addColorStop(0.72, '#3a3f58'); f.addColorStop(0.88, '#8a5442'); f.addColorStop(0.97, '#d98a4a'); f.addColorStop(1, '#e8a862'); g.fillStyle = f; g.fillRect(0, 0, 2048, 1024);
      for (let c = 0; c < 34; c++) {
        // A cloud: a flat-bottomed heap of soft puffs, smaller toward the horizon.
        const y = 220 + Math.random() * 250, s = 0.35 + (490 - y) / 300, x = Math.random() * 2048;
        for (let i = 0; i < 26; i++) {
          const t = Math.random() * 2 - 1, r = (14 + 30 * (1 - Math.abs(t)) * Math.random()) * s, [px, py] = [x + t * 95 * s, y - Math.random() * 26 * (1 - Math.abs(t)) * s];
          for (const wrap of [-2048, 0, 2048]) { const p = g.createRadialGradient(px + wrap, py - r * 0.2, 0, px + wrap, py, r); const low = Math.max(0, Math.min(1, (py - 250) / 220)), tint = `${Math.round(38 + 150 * low)},${Math.round(44 + 60 * low)},${Math.round(62 + 12 * low)}`; p.addColorStop(0, `rgba(${tint},.3)`); p.addColorStop(0.6, `rgba(${tint},.14)`); p.addColorStop(1, `rgba(${tint},0)`); g.fillStyle = p; g.fillRect(px + wrap - r, py - r, 2 * r, 2 * r); }
        }
      }
    });
    sky.mapping = THREE.EquirectangularReflectionMapping; scene.background = sky; scene.fog = new THREE.Fog(0x4a3a3c, 120, 1100);
    const grass = canvasTexture(1024, 1024, (g) => { g.fillStyle = '#6f8f4c'; g.fillRect(0, 0, 1024, 1024); grain(g, 1024, ['#4f7236', '#8fa85f', '#5f8040', '#a5a868'], 170, 26000, 0.3); }, [150, 150]);
    add(scene, new Round.CircleGeometry(1500, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: grass, roughness: 1, color: 0x59604e }), 0, -0.06, 0).castShadow = false;
    // Rolling hills in the distance.
    const hill = new THREE.PlaneGeometry(1, 1, 180, 10), at = hill.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < at.count; i++) { const a = (at.getX(i) + 0.5) * Math.PI * 2, t = at.getY(i) + 0.5, d = 620 + t * 420, up = (1 + 0.5 * Math.sin(a * 5) + 0.35 * Math.sin(a * 11 + 2) + 0.2 * Math.sin(a * 23 + 1)) * 48 * Math.sin(t * Math.PI * 0.75); at.setXYZ(i, Math.cos(a) * d, up - 3, Math.sin(a) * d); }
    hill.computeVertexNormals(); const far = add(scene, hill, new THREE.MeshStandardMaterial({ color: 0x6d8b58, roughness: 1, side: THREE.DoubleSide })); far.castShadow = far.receiveShadow = false;
    // Trees: soft round crowns, two draws for the lot.
    const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), paint(0x4d7440, 0, 0.95), 240), trunks = new THREE.InstancedMesh(new Round.CylinderGeometry(0.14, 0.2, 2, 7), paint(0x6b5138, 0, 0.9), 80), m = new THREE.Matrix4();
    for (let i = 0; i < 80; i++) {
      const a = Math.random() * 6.283, d = 130 + Math.random() * 190, [x, z, s] = [50 + Math.cos(a) * d, Math.sin(a) * d, 1.4 + Math.random() * 1.6];
      trunks.setMatrixAt(i, m.makeScale(s, s, s).setPosition(x, s, z));
      for (let k = 0; k < 3; k++) crowns.setMatrixAt(i * 3 + k, m.makeScale(s * (1.25 - k * 0.2), s * (1.05 - k * 0.12), s * (1.25 - k * 0.2)).setPosition(x + (k - 1) * s * 0.55, s * (2.5 + (k === 1 ? 0.8 : 0)), z + (k % 2) * s * 0.4));
    }
    scene.add(crowns, trunks);
  }

  /** The same field as the headset sees, for a card that can draw every blade. */
  private meadow(): void {
    const { scene } = this, sun = Site.LOW; scene.background = heavens(this.renderer, { sun, cover: 0.56, bright: 0.42, seed: 2.6 }); scene.backgroundIntensity = 1;
    const soil = canvasTexture(2048, 2048, (g) => { g.scale(2, 2); g.fillStyle = '#5d6a3a'; g.fillRect(0, 0, 1024, 1024); grain(g, 1024, ['#49592b', '#7c8248', '#55643a', '#857a4c', '#3e4d28'], 260, 90000, 0.3); }, [110, 110]), ground = new THREE.MeshStandardMaterial({ map: soil, roughness: 1, color: 0xd2d99a });
    // Seen from far off, a field is patches: mown, wet, dry. They also hide that the ground repeats.
    ground.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 fP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfP = position.xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 fP;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat fA = texture2D(map, fP * .0041).g + texture2D(map, fP.yx * .00107).g; diffuseColor.rgb *= .55 + 3.2 * fA * fA * vec3(1.02, 1., .62);'); };
    add(scene, new THREE.CircleGeometry(4200, 128).rotateX(-Math.PI / 2), ground, 0, -0.06, 0).castShadow = false;
    const wave = (a: number, d: number) => { const x = Math.cos(a) * d, z = Math.sin(a) * d; let s = 0, k = 1; for (let i = 0; i < 6; i++) { s += Math.abs(Math.sin(x * 0.0021 * k + Math.sin(z * 0.0017 * k + i) * 1.4 + i * 2) * Math.sin(z * 0.0024 * k + i * 1.3)) / k; k *= 2.02; } return s; };
    const hill = new THREE.PlaneGeometry(1, 1, 720, 60), at = hill.attributes.position as THREE.BufferAttribute; for (let i = 0; i < at.count; i++) { const a = (at.getX(i) + 0.5) * Math.PI * 2, t = at.getY(i) + 0.5, d = 900 + t * 2600; at.setXYZ(i, Math.cos(a) * d, wave(a, d) * 105 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5) ** 1.5 - 4, Math.sin(a) * d); } hill.computeVertexNormals();
    const far = add(scene, hill, new THREE.MeshStandardMaterial({ color: 0x5c6a42, roughness: 1, side: THREE.DoubleSide })); far.castShadow = far.receiveShadow = false;
    const spots: { x: number; z: number; tall: number }[] = []; let luck = 23; const next = () => (luck = (luck * 16807) % 2147483647) / 2147483647; while (spots.length < 420) { const a = next() * 6.283, d = 130 + next() ** 1.5 * 520, clump = 1 + Math.floor(next() * 5); for (let i = 0; i < clump; i++) spots.push({ x: 50 + Math.cos(a) * d + (next() - 0.5) * 26, z: Math.sin(a) * d + (next() - 0.5) * 26, tall: 7 + next() * 7 }); } trees(scene, spots);
    this.lawn = grass(sun, new THREE.Color(0xffc48a).multiplyScalar(1.5), new THREE.Color(0.21, 0.25, 0.32), 'if (distance(p, bareAt.xy) < bareAt.z || (abs(p.y) < 2.75 && p.x > 14. && p.x < bareAt.x) || (p.x > -62. && p.x < 16. && abs(p.y) < 24.)) bare = 1.;'); scene.add(this.lawn);
  }

  private pad(): void {
    const g = this.grounds; this.scene.add(g);
    const slab = (tone: string, repeat: [number, number]) => ultra ? worn(0xa3a199, 0.62) : new THREE.MeshStandardMaterial({ roughness: 0.85, map: canvasTexture(1024, 1024, (c) => { c.fillStyle = tone; c.fillRect(0, 0, 1024, 1024); grain(c, 1024, ['#7f8486', '#d2d0c8', '#8e8a80'], 120, 12000, 0.2); c.strokeStyle = 'rgba(50,55,58,.55)'; c.lineWidth = 5; c.strokeRect(0, 0, 1024, 1024); }, repeat) });
    const road = add(g, new THREE.PlaneGeometry(72, 5.4).rotateX(-Math.PI / 2), slab('#b9b2a2', [14, 1]), 51, 0.01, 0); road.castShadow = false;
    const top = add(g, new Round.CylinderGeometry(15, 15.6, 0.3, 96), slab('#aeb0ae', [8, 8]), 92, 0.05, 0); top.castShadow = false; top.userData.live = true; this.slab = top;
    // Scorch marks and a painted ring.
    const burnt = canvasTexture(512, 512, (c) => { const f = c.createRadialGradient(256, 256, 20, 256, 256, 250); f.addColorStop(0, 'rgba(20,20,20,.75)'); f.addColorStop(0.5, 'rgba(35,32,30,.35)'); f.addColorStop(1, 'rgba(40,36,34,0)'); c.fillStyle = f; c.fillRect(0, 0, 512, 512); });
    add(g, new Round.CircleGeometry(6, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: burnt, transparent: true, depthWrite: false }), 90, 0.215, 0); add(g, new Round.RingGeometry(8, 8.25, 96).rotateX(-Math.PI / 2), paint(0xe6b32e, 0, 0.7), 90, 0.21, 0).castShadow = false;
    this.fixtures();
    // The hangar from outside: a curved roof so it is not just a box.
    const curve = Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * Math.PI; return new THREE.Vector2(Math.cos(a) * (HALL.z1 + 0.3), HALL.high + 0.05 + Math.sin(a) * 4); }), arch = new THREE.Shape([...curve]);
    const roof = add(g, new THREE.ExtrudeGeometry(arch, { depth: HALL.x1 - HALL.x0 + 0.4, bevelEnabled: false }).rotateY(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4d7389, roughness: 0.4, metalness: 0.3 }), HALL.x0 - 0.2, 0, 0); roof.castShadow = false;
    sign(g, 'ORBITAL SHOP', 13, 15.12, 13.6, 0).rotation.y = Math.PI / 2;
    bake(g);
  }

  /** Everything on the pad that grows with a bigger rocket. */
  private fixtures(): void {
    const g = new THREE.Group(); g.position.x = -PAD.x; this.stand.position.x = PAD.x; this.stand.add(g); this.stand.userData.live = true; this.grounds.add(this.stand);
    // Launch mount: a ring on six legs.
    add(g, new Round.TorusGeometry(0.86, 0.13, 24, 72).rotateX(Math.PI / 2), darkMetal(), 90, 1.35, 0); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; const leg = add(g, new Round.CylinderGeometry(0.09, 0.12, 1.3, 24), darkMetal(), 90 + Math.cos(a) * 1.02, 0.78, Math.sin(a) * 1.02); leg.rotation.set(-Math.sin(a) * -0.22, 0, Math.cos(a) * 0.22); }
    // The tower: round legs, cross bracing, decks with rails, and arms reaching to the rocket.
    const red = paint(0xb8492f, 0.15, 0.42), deck = paint(0xd8dcdd, 0.3, 0.5);
    for (const x of [-0.95, 0.95]) for (const z of [-0.95, 0.95]) add(g, new Round.CylinderGeometry(0.085, 0.1, 21.5, 20), red, 90 + x, 10.8, -3.6 + z);
    for (let i = 0; i < 8; i++) {
      const y = 0.4 + i * 2.65;
      for (let k = 0; k < 4; k++) { const side = new THREE.Group(); side.position.set(90, y + 1.32, -3.6); side.rotation.y = (k * Math.PI) / 2; g.add(side); for (const lean of [1, -1]) { const b = add(side, new Round.CylinderGeometry(0.038, 0.038, 3.25, 12), red, 0, 0, 0.95); b.rotation.z = lean * 0.622; } add(side, new Round.CylinderGeometry(0.05, 0.05, 1.9, 12).rotateZ(Math.PI / 2), red, 0, 1.32, 0.95); add(side, new Round.CylinderGeometry(0.02, 0.02, 2.4, 8).rotateZ(Math.PI / 2), deck, 0, 2.2, 1.2); }
      box(g, 2.5, 0.07, 2.5, 90, y + 2.66, -3.6, deck, 0.02);
    }
    for (const y of [7.5, 13.6, 16.2]) { box(g, 0.42, 0.2, 1.9, 90, y, -1.6, deck, 0.04); add(g, new Round.TorusGeometry(0.67, 0.045, 14, 48, Math.PI).rotateX(Math.PI / 2).rotateY(0), darkMetal(), 90, y, 0).rotation.y = Math.PI; pipe(g, [[90.3, y + 0.1, -2.6], [90.35, y - 0.5, -1.7], [90.2, y - 0.1, -0.66]], 0.05, paint(COLOR.rubber)); }
    for (const [x, z] of [[104, -14], [76, -15], [107, 9]]) { add(g, new Round.CylinderGeometry(0.06, 0.24, 27, 20), metal(), x, 13.5, z); add(g, new Round.SphereGeometry(0.16, 20, 14), new THREE.MeshBasicMaterial({ color: 0xff5a48 }), x, 27, z); }
    // Oxygen and methane spheres on legs, piped to the mount.
    for (const [x, z, c] of [[112, -22, COLOR.white], [119, -14, 0xbfe0ec]]) { add(g, new Round.SphereGeometry(3, 64, 40), paint(c, 0.1, 0.28), x, 4.4, z); add(g, new Round.TorusGeometry(3.02, 0.07, 14, 80).rotateX(Math.PI / 2), metal(), x, 4.4, z); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; add(g, new Round.CylinderGeometry(0.1, 0.1, 4.4, 16), metal(), x + Math.cos(a) * 2.85, 2.2, z + Math.sin(a) * 2.85); } pipe(g, [[x, 1.5, z], [x - 3, 0.5, z + 2], [100, 0.45, -5], [91.4, 0.6, -0.5]], 0.1, metal()); }
    bake(g);
  }

  /** It holds the rocket in the hangar and carries it out. */
  private transporter(): void {
    const g = this.mover, frame = paint(COLOR.orange, 0.1, 0.36);
    for (const z of [-0.5, 0.5]) box(g, 17, 0.26, 0.2, 8.8, -1.0, z, frame, 0.04); for (let x = 0.6; x < 17.4; x += 1.4) box(g, 0.16, 0.18, 1.1, x, -1.0, 0, darkMetal(), 0.03);
    for (const x of [2.2, 5.5, 9.5, 14.5]) { add(g, new Round.TorusGeometry(0.675, 0.065, 18, 64, 2.3).rotateZ(Math.PI + 0.42).rotateY(Math.PI / 2), paint(COLOR.rubber, 0, 0.7), x); box(g, 0.2, 0.26, 0.9, x, -0.8, 0, frame, 0.04); }
    for (const x of [1.2, 2.0, 6, 11.5, 15.6, 16.4]) for (const z of [-0.68, 0.68]) { add(g, new Round.TorusGeometry(0.15, 0.075, 20, 48), paint(COLOR.rubber, 0, 0.75), x, -1.175, z); add(g, new Round.CylinderGeometry(0.1, 0.1, 0.1, 32).rotateX(Math.PI / 2), metal(), x, -1.175, z); }
    bake(g); this.scene.add(g);
  }

  private robot(name: string, color: number, i: number): Crew {
    const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(); root.position.copy(this.idle(i)); this.scene.add(root); root.add(body, head);
    const shell = paint(color, 0.1, 0.42), dark = paint(0x1b1f23, 0.35, 0.5), steel = paint(0x7d858b, 0.92, 0.32), rubber = paint(COLOR.rubber, 0, 0.8), eye = new THREE.MeshBasicMaterial({ color: 0x9fe8ff }); eye.color.multiplyScalar(4); const lampy = new THREE.MeshBasicMaterial({ color }); lampy.color.multiplyScalar(3);
    // Two rubber tracks on a low steel chassis.
    for (const x of [-0.24, 0.24]) { const loop = new THREE.Shape(); loop.absarc(-0.19, 0.115, 0.115, Math.PI / 2, Math.PI * 1.5); loop.absarc(0.19, 0.115, 0.115, -Math.PI / 2, Math.PI / 2); loop.closePath(); add(body, new THREE.ExtrudeGeometry(loop, { depth: 0.11, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, -0.055).rotateY(Math.PI / 2), rubber, x); for (let k = 0; k < 9; k++) for (const y of [0.0, 0.232]) box(body, 0.126, 0.014, 0.018, x, y + 0.006, -0.2 + k * 0.05, rubber, 0.003); for (const z of [-0.19, -0.06, 0.06, 0.19]) { add(body, new Round.CylinderGeometry(0.062, 0.062, 0.135, 28).rotateZ(Math.PI / 2), steel, x, 0.112, z); add(body, new Round.CylinderGeometry(0.02, 0.02, 0.15, 12).rotateZ(Math.PI / 2), dark, x, 0.112, z); } box(body, 0.15, 0.02, 0.46, x, 0.262, 0, shell, 0.008); }
    box(body, 0.36, 0.13, 0.42, 0, 0.17, 0, dark, 0.02); box(body, 0.3, 0.1, 0.34, 0, 0.28, 0, shell, 0.02); for (const x of [-0.09, 0.09]) box(body, 0.07, 0.03, 0.01, x, 0.19, 0.213, eye, 0.004);
    // The mast: a turntable, a square column, two rams and the hoses that feed them.
    add(body, new Round.CylinderGeometry(0.12, 0.13, 0.05, 40), steel, 0, 0.35, 0); box(body, 0.13, 0.42, 0.12, 0, 0.56, -0.02, dark, 0.014); for (const x of [-0.105, 0.105]) { add(body, new Round.CylinderGeometry(0.024, 0.024, 0.24, 20), shell, x, 0.47, 0.03); add(body, new Round.CylinderGeometry(0.013, 0.013, 0.24, 16), steel, x, 0.68, 0.03); for (const y of [0.37, 0.79]) add(body, new Round.CylinderGeometry(0.022, 0.022, 0.05, 16).rotateZ(Math.PI / 2), dark, x, y, 0.03); pipe(body, [[x * 0.7, 0.36, -0.09], [x * 1.5, 0.52, -0.14], [x * 0.9, 0.74, -0.12]], 0.009, rubber); }
    // The trunk: a cast frame, bolted armor, a vent, a work light and a battery on its back.
    box(body, 0.36, 0.34, 0.2, 0, 0.95, -0.01, dark, 0.03); const plate = (w: number, h: number, x: number, y: number, z: number, lean = 0) => { const q = box(body, w, h, 0.024, x, y, z, shell, 0.008); q.rotation.x = lean; for (const a of [-1, 1]) for (const b of [-1, 1]) add(body, new Round.CylinderGeometry(0.0065, 0.0065, 0.008, 6).rotateX(Math.PI / 2), steel, x + a * (w / 2 - 0.018), y + b * (h / 2 - 0.018), z + 0.014 - b * lean * (h / 2)); };
    plate(0.17, 0.17, -0.093, 1.02, 0.106, -0.12); plate(0.17, 0.17, 0.093, 1.02, 0.106, -0.12); plate(0.2, 0.1, 0, 0.86, 0.104); for (let k = 0; k < 5; k++) box(body, 0.13, 0.007, 0.012, 0, 0.83 + k * 0.014, 0.117, dark, 0.002); box(body, 0.1, 0.018, 0.012, -0.093, 0.955, 0.12, lampy, 0.004); box(body, 0.3, 0.27, 0.11, 0, 0.95, -0.16, paint(0x2c3136, 0.2, 0.5), 0.02); box(body, 0.2, 0.03, 0.02, 0, 1.03, -0.22, lampy, 0.005); for (const x of [-0.12, 0.12]) pipe(body, [[x, 0.84, -0.16], [x * 1.5, 0.74, -0.12], [x * 0.6, 0.68, -0.06]], 0.011, rubber);
    for (const x of [-1, 1]) { add(body, new Round.CylinderGeometry(0.068, 0.068, 0.1, 36).rotateZ(Math.PI / 2), steel, x * 0.215, 1.03, 0); add(body, new Round.CylinderGeometry(0.05, 0.05, 0.13, 6).rotateZ(Math.PI / 2), dark, x * 0.215, 1.03, 0); const cap = box(body, 0.13, 0.045, 0.19, x * 0.24, 1.125, 0, shell, 0.018); cap.rotation.z = -x * 0.28; }
    // The head: a camera cluster on a neck, two lenses of different size, a light bar and a roll hoop.
    add(body, new Round.CylinderGeometry(0.035, 0.045, 0.12, 24), steel, 0, 1.17, 0); head.position.y = 1.3; box(head, 0.23, 0.13, 0.17, 0, 0, 0, dark, 0.022); box(head, 0.24, 0.04, 0.18, 0, 0.07, -0.004, shell, 0.014); for (const x of [-1, 1]) box(head, 0.025, 0.11, 0.13, x * 0.122, 0, -0.01, shell, 0.008);
    for (const [x, q] of [[-0.05, 0.042], [0.056, 0.028]] as const) { add(head, new Round.CylinderGeometry(q, q * 1.08, 0.05, 36).rotateX(Math.PI / 2), steel, x, -0.004, 0.1); add(head, new Round.CylinderGeometry(q * 0.8, q * 0.8, 0.004, 36).rotateX(Math.PI / 2), paint(0x05080c, 0.2, 0.04), x, -0.004, 0.126); add(head, new Round.TorusGeometry(q * 0.6, 0.0022, 8, 36), eye, x, -0.004, 0.129); } box(head, 0.17, 0.012, 0.014, 0, 0.052, 0.09, eye, 0.003);
    pipe(head, [[-0.11, 0.08, -0.05], [-0.1, 0.15, -0.05], [0.1, 0.15, -0.05], [0.11, 0.08, -0.05]], 0.008, steel); add(head, new Round.CylinderGeometry(0.003, 0.003, 0.2, 8), dark, 0.09, 0.2, -0.06);
    const arms = [-1, 1].map((side) => {
      const a = new THREE.Group(); a.position.set(side * 0.3, 1.03, 0);
      add(a, new Round.CylinderGeometry(0.05, 0.05, 0.09, 32).rotateZ(Math.PI / 2), steel); box(a, 0.055, 0.075, 0.24, 0, 0, 0.13, shell, 0.014); add(a, new Round.CylinderGeometry(0.014, 0.014, 0.17, 14).rotateX(Math.PI / 2), steel, 0, -0.052, 0.14); add(a, new Round.CylinderGeometry(0.02, 0.02, 0.09, 16).rotateX(Math.PI / 2), dark, 0, -0.052, 0.09); add(a, new Round.CylinderGeometry(0.046, 0.046, 0.085, 30).rotateZ(Math.PI / 2), steel, 0, 0, 0.26); add(a, new Round.CylinderGeometry(0.022, 0.022, 0.1, 6).rotateZ(Math.PI / 2), dark, 0, 0, 0.26); box(a, 0.045, 0.055, 0.16, 0, 0, 0.35, dark, 0.012); box(a, 0.05, 0.02, 0.12, 0, 0.032, 0.35, shell, 0.006);
      add(a, new Round.CylinderGeometry(0.03, 0.034, 0.05, 28).rotateX(Math.PI / 2), steel, 0, 0, 0.45); pipe(a, [[side * 0.03, 0.02, 0.08], [side * 0.075, 0.05, 0.24], [side * 0.03, 0.02, 0.42]], 0.007, rubber); for (const s of [-1, 1]) { const f = box(a, 0.012, 0.03, 0.07, s * 0.026, 0, 0.5, dark, 0.004); f.rotation.y = s * 0.22; const tip = box(a, 0.01, 0.026, 0.045, s * 0.027, 0, 0.55, steel, 0.003); tip.rotation.y = -s * 0.3; }
      bake(a); root.add(a); return a;
    });
    sign(root, name, 0.3, 0, 1.62, 0); bake(body); bake(head);
    return { root, arms, head, way: [], to: '' };
  }

  private idle(i: number): THREE.Vector3 { return new THREE.Vector3(-1.4 + i * 1.4, 0, -2.9); }

  /** Start the drive out to the pad, or put the rocket straight back. */
  rollOut(): void { this.roll = 0; }
  backInside(): void { this.roll = 0; this.place(0); }
  /** How many times bigger than the one in the hangar the rocket on the pad is. Twice the size is 1.26 times as tall. */
  get k(): number { const { onPad, deal } = this.program.state; return onPad && deal ? Math.cbrt(deal.plan.size) : 1; }
  /** Where to watch from: farther off when it is bigger. */
  get spot(): THREE.Vector3 { return new THREE.Vector3(PAD.x - 16 * this.k ** 0.75, 0, PAD.z + 34 * this.k ** 0.75); }
  get standing(): boolean { return this.program.state.onPad && this.roll >= 1; }

  private place(roll: number): void {
    const drive = Math.min(1, roll / 0.7), tilt = Math.max(0, (roll - 0.7) / 0.3), ease = (t: number) => t * t * (3 - 2 * t);
    const r = this.rocket.root;
    const { k } = this; for (const o of [r, this.mover, this.stand]) o.scale.setScalar(k); this.slab.scale.set(Math.min(k, 4), 1, Math.min(k, 4));
    r.position.lerpVectors(CRADLE, PAD, ease(drive)); r.position.y = k * (CRADLE.y + (PAD.y - CRADLE.y) * ease(tilt));
    r.rotation.z = (ease(tilt) * Math.PI) / 2;
    this.mover.position.set(r.position.x, CRADLE.y * k, 0);
    // Once the rocket stands on its own the transporter backs away.
    if (tilt >= 1) this.mover.position.x -= 21 * k;
  }
  /** `flying` leaves the rocket to the launch, which moves it itself. */
  update(dt: number, flying = false): void {
    this.time += dt; if (this.lawn?.visible) this.lawn.tick(this.time);
    const { state } = this.program;
    if (!flying) {
      if (state.onPad) this.roll = Math.min(1, this.roll + dt / ROLL_SECONDS); else this.roll = 0;
      this.place(this.roll);
      this.rocket.show((id) => this.program.installed(id));
    }
    const busy = new Set<Department>();
    state.robots.forEach((robot, i) => {
      const { root, arms, head } = this.crew[i], { job } = robot;
      const spec = job && part(job.part), installing = job?.kind === 'install';
      const end: [number, number] = !spec ? [this.idle(i).x, this.idle(i).z] : installing ? [CRADLE.x + spec.at + spec.length / 2 + i * 0.8 - 0.8, -1.5] : [CELLS[spec.department][0] + i * 0.9 - 0.9, CELLS[spec.department][1] + (spec.department === 'avionics' ? -1.3 : 1.6)];
      const crew = this.crew[i], to = end.join(); if (to !== crew.to) { crew.to = to; crew.way = route([root.position.x, root.position.z], end); } while (crew.way.length > 1 && Math.hypot(crew.way[0][0] - root.position.x, crew.way[0][1] - root.position.z) < 0.12) crew.way.shift();
      const way = new THREE.Vector3(crew.way[0][0], 0, crew.way[0][1]).sub(root.position), last = crew.way.length < 2, far = last ? way.length() : Math.max(0.1, way.length());
      let face = !spec || installing || spec.department === 'avionics' ? 0 : Math.PI;
      if (far > 0.05) { root.position.addScaledVector(way, Math.min(1, (6 * dt) / far)); face = Math.atan2(way.x, way.z); }
      // Turn smoothly, the short way round.
      const off = Math.atan2(Math.sin(face - root.rotation.y), Math.cos(face - root.rotation.y)); root.rotation.y += off * Math.min(1, dt * 7);
      const working = !!spec && far <= 0.05;
      if (working && !installing) busy.add(spec!.department);
      head.rotation.set(working ? 0.22 : 0.03 * Math.sin(this.time * 1.3 + i), 0.25 * Math.sin(this.time * 0.7 + i * 2), 0);
      arms.forEach((a, k) => { const want = working ? -0.2 + 0.35 * Math.sin(this.time * 6 + k * 2.4) : 1.25; a.rotation.x += (want - a.rotation.x) * Math.min(1, dt * 9); });
    });
    for (const d of busy) this.facility.spinners[d].rotation.y += dt * (d === 'avionics' ? 3 : 14);
  }
}
