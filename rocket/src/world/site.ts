import * as THREE from 'three';
import { part, type Department } from '../sim/catalog';
import type { Program } from '../sim/program';
import { COLOR, add, box, metal, paint, sign } from './kit';
import { RocketModel } from './rocket';

export const CRADLE = new THREE.Vector3(-9, 1.4, 0); // engine end of the rocket in the hangar
export const PAD = new THREE.Vector3(90, 1.6, 0); // engine end on the pad
const CELLS: Record<Department, number> = { structures: -7, engines: 0, avionics: 7 };
const ROLL_SECONDS = 14;

/** The ground, the hangar, the pad and the crew. */
export class Site {
  readonly rocket = new RocketModel();
  private readonly mover = new THREE.Group();
  private readonly crew: { root: THREE.Group; arms: THREE.Object3D[] }[] = [];
  private readonly spinners: THREE.Object3D[] = [];
  private roll = 1; // 0 in the hangar, 1 standing on the pad
  private time = 0;

  constructor(private readonly scene: THREE.Scene, private readonly program: Program) {
    scene.background = new THREE.Color(0x8fc7ee); scene.fog = new THREE.Fog(0x8fc7ee, 150, 900);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x9a9a94, 2.3));
    const sun = new THREE.DirectionalLight(0xfff2dc, 2.2); sun.position.set(40, 60, 50); scene.add(sun);
    add(scene, new THREE.CircleGeometry(1500, 48).rotateX(-Math.PI / 2), paint(0x79a35a), 0, -0.05, 0);
    this.hangar(); this.pad();
    scene.add(this.rocket.root);
    // The transporter: it holds the rocket in the hangar and carries it out.
    box(this.mover, 17, 0.3, 1.1, 8.8, -1.05, 0, paint(COLOR.orange));
    for (const x of [2.2, 5.5, 9.5, 14.5]) box(this.mover, 0.25, 0.42, 1, x, -0.72, 0, paint(COLOR.dark));
    for (const x of [1.5, 6, 11.5, 16]) for (const z of [-0.6, 0.6]) add(this.mover, new THREE.CylinderGeometry(0.2, 0.2, 0.2, 20).rotateX(Math.PI / 2), paint(COLOR.dark), x, -1.2, z);
    scene.add(this.mover);
    program.state.robots.forEach((r, i) => this.crew.push(this.robot(r.name, [0xff8a3d, 0x3f9ad6, 0x63c08a][i], i)));
    this.roll = program.state.onPad ? 1 : 0;
    this.update(0);
  }

  private hangar(): void {
    const g = new THREE.Group(); this.scene.add(g);
    box(g, 30, 0.1, 19, 0, -0.05, 0.5, paint(COLOR.floor));
    const wall = new THREE.MeshStandardMaterial({ color: 0xdfe5e8, roughness: 0.9, side: THREE.DoubleSide }), roof = new THREE.MeshBasicMaterial({ color: 0x8b9ba6 });
    box(g, 30, 9, 0.2, 0, 4.5, -9, wall); box(g, 30, 9, 0.2, 0, 4.5, 10, wall); box(g, 0.2, 9, 19, -15, 4.5, 0.5, wall);
    // The door end is open, wide enough for the transporter.
    box(g, 0.2, 9, 6, 15, 4.5, -6, wall); box(g, 0.2, 9, 7, 15, 4.5, 6.5, wall); box(g, 0.2, 4.5, 6, 15, 6.75, 0, wall);
    box(g, 30.4, 0.3, 19.4, 0, 9.1, 0.5, roof);
    for (const x of [-10, -3.3, 3.3, 10]) { box(g, 0.25, 0.4, 19, x, 8.6, 0.5, paint(COLOR.orange)); box(g, 1.6, 0.06, 0.4, x, 8.3, 0, new THREE.MeshBasicMaterial({ color: 0xffffff })); }
    box(g, 26, 0.02, 0.12, 0, 0.012, 2.2, paint(COLOR.gold)); box(g, 26, 0.02, 0.12, 0, 0.012, -2.2, paint(COLOR.gold));
    for (const [name, x] of Object.entries(CELLS)) {
      sign(g, name[0].toUpperCase() + name.slice(1), 3, x, 4.2, -8.85);
      box(g, 3.4, 0.9, 1.2, x, 0.45, -7.4, paint(0x4d6272)); box(g, 0.5, 1.6, 0.6, x - 1.2, 1.7, -7.6, paint(COLOR.blue)); box(g, 1.6, 0.35, 0.5, x - 0.5, 2.4, -7.5, paint(COLOR.blue));
      this.spinners.push(add(g, new THREE.CylinderGeometry(0.12, 0.05, 0.9, 6), metal(), x + 0.1, 1.85, -7.4));
    }
  }
  private pad(): void {
    const g = new THREE.Group(); this.scene.add(g);
    box(g, 72, 0.04, 5, 51, 0, 0, paint(0xb9b2a2)); box(g, 26, 0.3, 26, 92, 0.05, 0, paint(0xa9adb0));
    add(g, new THREE.CylinderGeometry(1.1, 1.3, 1, 24, 1, true), new THREE.MeshStandardMaterial({ color: COLOR.dark, side: THREE.DoubleSide }), 90, 0.65, 0);
    for (let i = 0; i < 7; i++) { box(g, 1.6, 0.12, 1.6, 90, 3 + i * 2.7, -3, paint(COLOR.orange)); }
    for (const x of [-0.7, 0.7]) for (const z of [-0.7, 0.7]) box(g, 0.14, 20, 0.14, 90 + x, 10, -3 + z, paint(0xb5533a));
    for (const [x, z] of [[104, -14], [78, -16], [106, 10]]) { box(g, 0.2, 24, 0.2, x, 12, z, paint(COLOR.steel)); }
    for (const [x, z, c] of [[112, -22, COLOR.white], [118, -16, 0x9fd3e6]]) add(g, new THREE.SphereGeometry(3, 24, 16), paint(c), x, 3.2, z);
  }
  private robot(name: string, color: number, i: number): { root: THREE.Group; arms: THREE.Object3D[] } {
    const root = new THREE.Group(); root.position.copy(this.idle(i)); this.scene.add(root);
    const shell = paint(color), dark = paint(COLOR.dark);
    box(root, 0.5, 0.2, 0.6, 0, 0.12, 0, dark); box(root, 0.16, 0.5, 0.16, 0, 0.45, 0, metal()); box(root, 0.46, 0.5, 0.32, 0, 0.92, 0, shell); box(root, 0.34, 0.24, 0.26, 0, 1.34, 0, paint(COLOR.white)); box(root, 0.26, 0.1, 0.02, 0, 1.35, 0.135, dark);
    for (const x of [-0.07, 0.07]) add(root, new THREE.SphereGeometry(0.025, 10, 8), new THREE.MeshBasicMaterial({ color: 0x8ff0ff }), x, 1.35, 0.146);
    const arms = [-0.29, 0.29].map((x) => { const a = new THREE.Group(); a.position.set(x, 1.08, 0); box(a, 0.09, 0.09, 0.5, 0, 0, 0.22, metal()); box(a, 0.12, 0.12, 0.08, 0, 0, 0.48, dark); root.add(a); return a; });
    sign(root, name, 0.5, 0, 1.7, 0);
    return { root, arms };
  }

  private idle(i: number): THREE.Vector3 { return new THREE.Vector3(-1.4 + i * 1.4, 0, -2.9); }

  /** Start the drive out to the pad, or put the rocket straight back. */
  rollOut(): void { this.roll = 0; }
  backInside(): void { this.roll = 0; this.place(0); }
  get standing(): boolean { return this.program.state.onPad && this.roll >= 1; }

  private place(roll: number): void {
    const drive = Math.min(1, roll / 0.7), tilt = Math.max(0, (roll - 0.7) / 0.3), ease = (t: number) => t * t * (3 - 2 * t);
    const r = this.rocket.root;
    r.position.lerpVectors(CRADLE, PAD, ease(drive)); r.position.y = CRADLE.y + (PAD.y - CRADLE.y) * ease(tilt);
    r.rotation.z = (ease(tilt) * Math.PI) / 2;
    this.mover.position.set(r.position.x, CRADLE.y, 0);
    // Once the rocket stands on its own the transporter backs away.
    if (tilt >= 1) this.mover.position.x -= 21;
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
      const { root, arms } = this.crew[i], { job } = robot;
      const spec = job && part(job.part), installing = job?.kind === 'install';
      const goal = !spec ? this.idle(i) : installing ? new THREE.Vector3(CRADLE.x + spec.at + spec.length / 2 + i * 0.8 - 0.8, 0, -1.5) : new THREE.Vector3(CELLS[spec.department] + i * 0.9 - 0.9, 0, -6);
      const way = goal.sub(root.position), far = way.length();
      if (far > 0.05) { root.position.addScaledVector(way, Math.min(1, (3 * dt) / far)); root.rotation.y = Math.atan2(way.x, way.z); }
      else root.rotation.y = !spec ? 0 : installing ? 0 : Math.PI;
      const working = !!spec && far <= 0.05;
      if (working && !installing) busy.add(spec!.department);
      arms.forEach((a, k) => { a.rotation.x = working ? -0.2 + 0.35 * Math.sin(this.time * 6 + k * 2.4) : 0.9; });
    });
    Object.keys(CELLS).forEach((d, i) => { if (busy.has(d as Department)) this.spinners[i].rotation.y += dt * 14; });
  }
}
