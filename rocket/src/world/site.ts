import * as THREE from 'three';
import { EYE, indoors } from './occlude';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { part, type Department } from '../sim/catalog';
import type { Program } from '../sim/program';
import { COLOR, add, bake, box, canvasTexture, darkMetal, grain, metal, paint, pipe, rod, sign, turned, type Place } from './kit';
import { CELLS, HALL, route } from '../sim/plan';
import { Facility } from './facility';
import { RocketModel } from './rocket';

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
  private readonly sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
  /** The launch mount, tower, masts and tanks. */
  private readonly stand = new THREE.Group();
  private slab!: THREE.Mesh;
  private roll = 1; // 0 in the hangar, 1 standing on the pad
  private time = 0;

  constructor(private readonly scene: THREE.Scene, private readonly program: Program, renderer: THREE.WebGLRenderer) {
    const maker = new THREE.PMREMGenerator(renderer); scene.environment = maker.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.5;
    scene.add(new THREE.HemisphereLight(0xe4eef8, 0x8d867a, 0.42), this.sun, this.sun.target);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 3;
    this.land(); scene.add(this.facility.root); this.pad();
    scene.add(this.rocket.root); this.transporter();
    program.state.robots.forEach((r, i) => this.crew.push(this.robot(r.name, [COLOR.orange, 0x3b8fd0, 0x4fb07a][i], i)));
    this.roll = program.state.onPad ? 1 : 0;
    this.update(0);
    // What shiny things reflect is this building: its lamps, its windows and its floor.
    this.grounds.visible = false; const hall = maker.fromScene(scene, 0.02, 0.1, 200, { size: 256, position: EYE }).texture; scene.environment.dispose(); scene.environment = hall; scene.environmentIntensity = 0.85; maker.dispose();
  }
  /** Keep the sharp shadows where the player is looking. */
  light(place: Place, x: number, z = 0, yard = place === 'pad'): void {
    indoors(place !== 'space' && place !== 'moon' && place !== 'stand');
    this.grounds.visible = yard; this.facility.look(x, z);
    const [center, reach] = place === 'pad' ? [new THREE.Vector3(PAD.x - 2, 6 * this.k, 8 * this.k), 34 * this.k] : [new THREE.Vector3(x, 1, z - 2.6), 7];
    this.sun.target.position.copy(center); this.sun.position.copy(center).add(place === 'pad' ? new THREE.Vector3(-34, 50, 40).multiplyScalar(this.k) : new THREE.Vector3(-5, 14, 8));
    const c = this.sun.shadow.camera; c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 1; c.far = place === 'pad' ? 150 * this.k : 32; c.updateProjectionMatrix();
  }

  private land(): void {
    const { scene } = this;
    const sky = canvasTexture(2048, 1024, (g) => {
      const f = g.createLinearGradient(0, 0, 0, 560); f.addColorStop(0, '#2a6db5'); f.addColorStop(0.55, '#6faee0'); f.addColorStop(0.92, '#cfe4f0'); f.addColorStop(1, '#e9eee9'); g.fillStyle = f; g.fillRect(0, 0, 2048, 1024);
      for (let c = 0; c < 34; c++) {
        // A cloud: a flat-bottomed heap of soft puffs, smaller toward the horizon.
        const y = 220 + Math.random() * 250, s = 0.35 + (490 - y) / 300, x = Math.random() * 2048;
        for (let i = 0; i < 26; i++) {
          const t = Math.random() * 2 - 1, r = (14 + 30 * (1 - Math.abs(t)) * Math.random()) * s, [px, py] = [x + t * 95 * s, y - Math.random() * 26 * (1 - Math.abs(t)) * s];
          for (const wrap of [-2048, 0, 2048]) { const p = g.createRadialGradient(px + wrap, py - r * 0.2, 0, px + wrap, py, r); p.addColorStop(0, 'rgba(255,255,255,.34)'); p.addColorStop(0.6, 'rgba(250,251,253,.16)'); p.addColorStop(1, 'rgba(235,241,247,0)'); g.fillStyle = p; g.fillRect(px + wrap - r, py - r, 2 * r, 2 * r); }
        }
      }
    });
    sky.mapping = THREE.EquirectangularReflectionMapping; scene.background = sky; scene.fog = new THREE.Fog(0xcfe0e8, 180, 1300);
    const grass = canvasTexture(1024, 1024, (g) => { g.fillStyle = '#6f8f4c'; g.fillRect(0, 0, 1024, 1024); grain(g, 1024, ['#4f7236', '#8fa85f', '#5f8040', '#a5a868'], 170, 26000, 0.3); }, [150, 150]);
    add(scene, new THREE.CircleGeometry(1500, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: grass, roughness: 1 }), 0, -0.06, 0).castShadow = false;
    // Rolling hills in the distance.
    const hill = new THREE.PlaneGeometry(1, 1, 180, 10), at = hill.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < at.count; i++) { const a = (at.getX(i) + 0.5) * Math.PI * 2, t = at.getY(i) + 0.5, d = 620 + t * 420, up = (1 + 0.5 * Math.sin(a * 5) + 0.35 * Math.sin(a * 11 + 2) + 0.2 * Math.sin(a * 23 + 1)) * 48 * Math.sin(t * Math.PI * 0.75); at.setXYZ(i, Math.cos(a) * d, up - 3, Math.sin(a) * d); }
    hill.computeVertexNormals(); const far = add(scene, hill, new THREE.MeshStandardMaterial({ color: 0x6d8b58, roughness: 1, side: THREE.DoubleSide })); far.castShadow = far.receiveShadow = false;
    // Trees: soft round crowns, two draws for the lot.
    const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), paint(0x4d7440, 0, 0.95), 240), trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.2, 2, 7), paint(0x6b5138, 0, 0.9), 80), m = new THREE.Matrix4();
    for (let i = 0; i < 80; i++) {
      const a = Math.random() * 6.283, d = 130 + Math.random() * 190, [x, z, s] = [50 + Math.cos(a) * d, Math.sin(a) * d, 1.4 + Math.random() * 1.6];
      trunks.setMatrixAt(i, m.makeScale(s, s, s).setPosition(x, s, z));
      for (let k = 0; k < 3; k++) crowns.setMatrixAt(i * 3 + k, m.makeScale(s * (1.25 - k * 0.2), s * (1.05 - k * 0.12), s * (1.25 - k * 0.2)).setPosition(x + (k - 1) * s * 0.55, s * (2.5 + (k === 1 ? 0.8 : 0)), z + (k % 2) * s * 0.4));
    }
    scene.add(crowns, trunks);
  }

  private pad(): void {
    const g = this.grounds; this.scene.add(g);
    const slab = (tone: string, repeat: [number, number]) => new THREE.MeshStandardMaterial({ roughness: 0.85, map: canvasTexture(1024, 1024, (c) => { c.fillStyle = tone; c.fillRect(0, 0, 1024, 1024); grain(c, 1024, ['#7f8486', '#d2d0c8', '#8e8a80'], 120, 12000, 0.2); c.strokeStyle = 'rgba(50,55,58,.55)'; c.lineWidth = 5; c.strokeRect(0, 0, 1024, 1024); }, repeat) });
    const road = add(g, new THREE.PlaneGeometry(72, 5.4).rotateX(-Math.PI / 2), slab('#b9b2a2', [14, 1]), 51, 0.01, 0); road.castShadow = false;
    const top = add(g, new THREE.CylinderGeometry(15, 15.6, 0.3, 96), slab('#aeb0ae', [8, 8]), 92, 0.05, 0); top.castShadow = false; top.userData.live = true; this.slab = top;
    // Scorch marks and a painted ring.
    const burnt = canvasTexture(512, 512, (c) => { const f = c.createRadialGradient(256, 256, 20, 256, 256, 250); f.addColorStop(0, 'rgba(20,20,20,.75)'); f.addColorStop(0.5, 'rgba(35,32,30,.35)'); f.addColorStop(1, 'rgba(40,36,34,0)'); c.fillStyle = f; c.fillRect(0, 0, 512, 512); });
    add(g, new THREE.CircleGeometry(6, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: burnt, transparent: true, depthWrite: false }), 90, 0.215, 0); add(g, new THREE.RingGeometry(8, 8.25, 96).rotateX(-Math.PI / 2), paint(0xe6b32e, 0, 0.7), 90, 0.21, 0).castShadow = false;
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
    add(g, new THREE.TorusGeometry(0.86, 0.13, 24, 72).rotateX(Math.PI / 2), darkMetal(), 90, 1.35, 0); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; const leg = add(g, new THREE.CylinderGeometry(0.09, 0.12, 1.3, 24), darkMetal(), 90 + Math.cos(a) * 1.02, 0.78, Math.sin(a) * 1.02); leg.rotation.set(-Math.sin(a) * -0.22, 0, Math.cos(a) * 0.22); }
    // The tower: round legs, cross bracing, decks with rails, and arms reaching to the rocket.
    const red = paint(0xb8492f, 0.15, 0.42), deck = paint(0xd8dcdd, 0.3, 0.5);
    for (const x of [-0.95, 0.95]) for (const z of [-0.95, 0.95]) add(g, new THREE.CylinderGeometry(0.085, 0.1, 21.5, 20), red, 90 + x, 10.8, -3.6 + z);
    for (let i = 0; i < 8; i++) {
      const y = 0.4 + i * 2.65;
      for (let k = 0; k < 4; k++) { const side = new THREE.Group(); side.position.set(90, y + 1.32, -3.6); side.rotation.y = (k * Math.PI) / 2; g.add(side); for (const lean of [1, -1]) { const b = add(side, new THREE.CylinderGeometry(0.038, 0.038, 3.25, 12), red, 0, 0, 0.95); b.rotation.z = lean * 0.622; } add(side, new THREE.CylinderGeometry(0.05, 0.05, 1.9, 12).rotateZ(Math.PI / 2), red, 0, 1.32, 0.95); add(side, new THREE.CylinderGeometry(0.02, 0.02, 2.4, 8).rotateZ(Math.PI / 2), deck, 0, 2.2, 1.2); }
      box(g, 2.5, 0.07, 2.5, 90, y + 2.66, -3.6, deck, 0.02);
    }
    for (const y of [7.5, 13.6, 16.2]) { box(g, 0.42, 0.2, 1.9, 90, y, -1.6, deck, 0.04); add(g, new THREE.TorusGeometry(0.67, 0.045, 14, 48, Math.PI).rotateX(Math.PI / 2).rotateY(0), darkMetal(), 90, y, 0).rotation.y = Math.PI; pipe(g, [[90.3, y + 0.1, -2.6], [90.35, y - 0.5, -1.7], [90.2, y - 0.1, -0.66]], 0.05, paint(COLOR.rubber)); }
    for (const [x, z] of [[104, -14], [76, -15], [107, 9]]) { add(g, new THREE.CylinderGeometry(0.06, 0.24, 27, 20), metal(), x, 13.5, z); add(g, new THREE.SphereGeometry(0.16, 20, 14), new THREE.MeshBasicMaterial({ color: 0xff5a48 }), x, 27, z); }
    // Oxygen and methane spheres on legs, piped to the mount.
    for (const [x, z, c] of [[112, -22, COLOR.white], [119, -14, 0xbfe0ec]]) { add(g, new THREE.SphereGeometry(3, 64, 40), paint(c, 0.1, 0.28), x, 4.4, z); add(g, new THREE.TorusGeometry(3.02, 0.07, 14, 80).rotateX(Math.PI / 2), metal(), x, 4.4, z); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; add(g, new THREE.CylinderGeometry(0.1, 0.1, 4.4, 16), metal(), x + Math.cos(a) * 2.85, 2.2, z + Math.sin(a) * 2.85); } pipe(g, [[x, 1.5, z], [x - 3, 0.5, z + 2], [100, 0.45, -5], [91.4, 0.6, -0.5]], 0.1, metal()); }
    bake(g);
  }

  /** It holds the rocket in the hangar and carries it out. */
  private transporter(): void {
    const g = this.mover, frame = paint(COLOR.orange, 0.1, 0.36);
    for (const z of [-0.5, 0.5]) box(g, 17, 0.26, 0.2, 8.8, -1.0, z, frame, 0.04); for (let x = 0.6; x < 17.4; x += 1.4) box(g, 0.16, 0.18, 1.1, x, -1.0, 0, darkMetal(), 0.03);
    for (const x of [2.2, 5.5, 9.5, 14.5]) { add(g, new THREE.TorusGeometry(0.675, 0.065, 18, 64, 2.3).rotateZ(Math.PI + 0.42).rotateY(Math.PI / 2), paint(COLOR.rubber, 0, 0.7), x); box(g, 0.2, 0.26, 0.9, x, -0.8, 0, frame, 0.04); }
    for (const x of [1.2, 2.0, 6, 11.5, 15.6, 16.4]) for (const z of [-0.68, 0.68]) { add(g, new THREE.TorusGeometry(0.15, 0.075, 20, 48), paint(COLOR.rubber, 0, 0.75), x, -1.175, z); add(g, new THREE.CylinderGeometry(0.1, 0.1, 0.1, 32).rotateX(Math.PI / 2), metal(), x, -1.175, z); }
    bake(g); this.scene.add(g);
  }

  private robot(name: string, color: number, i: number): Crew {
    const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(); root.position.copy(this.idle(i)); this.scene.add(root); root.add(body, head);
    const shell = paint(color, 0.05, 0.3), white = paint(COLOR.white, 0.05, 0.28), dark = paint(COLOR.rubber, 0.1, 0.3);
    // A round base on a rubber skirt, a slim waist and a pear-shaped body.
    turned(body, [[0.0001, 0.02], [0.27, 0.02], [0.29, 0.06], [0.275, 0.1]], dark); turned(body, [[0.275, 0.09], [0.27, 0.15], [0.2, 0.23], [0.09, 0.28], [0.065, 0.34], [0.062, 0.52]], white); for (const y of [0.36, 0.41, 0.46, 0.51]) add(body, new THREE.TorusGeometry(0.066, 0.014, 14, 40).rotateX(Math.PI / 2), dark, 0, y, 0);
    const torso = turned(body, [[0.0001, 0.52], [0.09, 0.525], [0.165, 0.58], [0.225, 0.74], [0.24, 0.92], [0.215, 1.06], [0.14, 1.14], [0.055, 1.165]], shell); torso.scale.z = 0.78;
    const chest = add(body, new THREE.SphereGeometry(0.1, 40, 24), white, 0, 0.92, 0.135); chest.scale.set(1.15, 0.9, 0.62); add(body, new THREE.TorusGeometry(0.035, 0.007, 14, 40), new THREE.MeshBasicMaterial({ color: 0x8ff0ff }), 0, 0.92, 0.198);
    add(body, new THREE.CylinderGeometry(0.045, 0.052, 0.09, 32), dark, 0, 1.19, 0);
    for (const x of [-0.245, 0.245]) add(body, new THREE.SphereGeometry(0.068, 32, 20), white, x, 1.03, 0);
    // The head: an egg on its side with a dark glass face.
    head.position.y = 1.35; const skull = add(head, new THREE.SphereGeometry(0.17, 48, 32), white); skull.scale.set(1.12, 0.86, 0.95); const visor = add(head, new THREE.SphereGeometry(0.15, 48, 32), paint(0x0a0f14, 0.3, 0.08), 0, 0, 0.042); visor.scale.set(1.06, 0.68, 0.86);
    for (const x of [-0.055, 0.055]) { const eye = add(head, new THREE.SphereGeometry(0.02, 24, 16), new THREE.MeshBasicMaterial({ color: 0x8ff0ff }), x, 0.005, 0.158); eye.scale.set(0.85, 1.35, 0.4); }
    for (const x of [-0.19, 0.19]) add(head, new THREE.CylinderGeometry(0.045, 0.045, 0.03, 36).rotateZ(Math.PI / 2), shell, x, 0, 0); add(head, new THREE.CylinderGeometry(0.004, 0.004, 0.09, 12), darkMetal(), 0.12, 0.17, 0); add(head, new THREE.SphereGeometry(0.013, 20, 14), shell, 0.12, 0.22, 0);
    const arms = [-1, 1].map((side) => {
      const a = new THREE.Group(); a.position.set(side * 0.275, 1.03, 0);
      add(a, new THREE.CapsuleGeometry(0.036, 0.17, 10, 28).rotateX(Math.PI / 2), shell, 0, 0, 0.12); add(a, new THREE.SphereGeometry(0.044, 28, 18), dark, 0, 0, 0.245); add(a, new THREE.CapsuleGeometry(0.031, 0.15, 10, 28).rotateX(Math.PI / 2), white, 0, 0, 0.345); add(a, new THREE.CylinderGeometry(0.036, 0.036, 0.03, 32).rotateX(Math.PI / 2), dark, 0, 0, 0.445);
      for (let k = 0; k < 3; k++) { const f = (k * 2 * Math.PI) / 3; const finger = add(a, new THREE.CapsuleGeometry(0.009, 0.045, 8, 16).rotateX(Math.PI / 2), darkMetal(), Math.cos(f) * 0.025, Math.sin(f) * 0.025, 0.485); finger.rotation.set(-Math.sin(f) * 0.2, Math.cos(f) * 0.2, 0); }
      bake(a); root.add(a); return a;
    });
    sign(root, name, 0.42, 0, 1.72, 0); bake(body); bake(head);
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
    this.time += dt;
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
