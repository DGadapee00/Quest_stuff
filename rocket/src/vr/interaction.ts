import * as THREE from 'three';
import type { Panel } from './panel';

/** Everything a hand can touch. Attach one to `object.userData.target`; children count as the object. */
export type Target =
  | { kind: 'panel'; panel: Panel }
  | { kind: 'button'; press: () => void }
  /** Held with the mouse, for jobs that take two tools in VR. */
  | { kind: 'hold'; hold: (dt: number) => void }
  /** Turns about the pivot's own z axis, which points at the player. Radians, counterclockwise positive. */
  | { kind: 'dial'; pivot: THREE.Object3D; turn: (radians: number, dt: number) => void }
  /** Moves without turning, like a load on a hoist. `move` gets the distance since it was grabbed. */
  | { kind: 'slide'; grab: () => void; move: (delta: THREE.Vector3) => void; drop: () => void }
  /** Picked up and carried in the hand, pointing where the hand points. */
  | { kind: 'tool'; grab: () => void; drop: () => void };

const NEAR = 0.11; // meters: close enough to grab without pointing

interface Hand {
  /** Where the hand is, or for a mouse, the camera. Its -z is where it points. */
  object: THREE.Object3D; mouse: boolean; source?: XRInputSource;
  held?: { object: THREE.Object3D; target: Target; near: boolean; start: THREE.Vector3; angle: number; depth: number };
  line?: THREE.Line; dot: THREE.Mesh;
}

export class Interaction {
  /** Only what is in here can be touched. */
  readonly touchable = new Set<THREE.Object3D>();
  onGesture: () => void = () => {};
  onLook: (dx: number, dy: number) => void = () => {};
  private readonly ray = new THREE.Raycaster();
  private readonly hands: Hand[] = [];
  private readonly mouse: Hand;
  private readonly pointer = new THREE.Vector2();
  private looking = false;
  private readonly pulse = new Map<Hand, number>();

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly camera: THREE.Camera, private readonly rig: THREE.Object3D, scene: THREE.Scene) {
    const dot = () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.005, 24, 16), new THREE.MeshBasicMaterial({ color: 0xff8a3d, depthTest: false })); m.renderOrder = 9; m.visible = false; scene.add(m); return m; };
    this.mouse = { object: camera, mouse: true, dot: dot() };
    this.hands.push(this.mouse);
    for (const i of [0, 1]) {
      const object = renderer.xr.getController(i);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.0155, 0.075, 12, 32).rotateX(Math.PI / 2 - 0.35).translate(0, -0.012, 0.055), new THREE.MeshStandardMaterial({ color: 0xf1f3f4, roughness: 0.35 }));
      body.add(new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0045, 16, 48).rotateX(-0.35), new THREE.MeshStandardMaterial({ color: 0xf47b2a, roughness: 0.35 })));
      object.add(line, body); object.visible = false; rig.add(object);
      const hand: Hand = { object, mouse: false, line, dot: dot() };
      this.hands.push(hand);
      object.addEventListener('connected', (e) => { hand.source = (e as unknown as { data: XRInputSource }).data; });
      object.addEventListener('disconnected', () => { this.release(hand); hand.source = undefined; hand.dot.visible = false; });
      for (const s of ['selectstart', 'squeezestart'] as const) object.addEventListener(s, () => this.grab(hand));
      for (const s of ['selectend', 'squeezeend'] as const) object.addEventListener(s, () => this.release(hand));
    }
    renderer.xr.addEventListener('sessionend', () => this.releaseAll());
    const el = renderer.domElement;
    const aim = (e: PointerEvent) => { const r = el.getBoundingClientRect(); this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2); };
    el.addEventListener('pointerdown', (e) => { if (renderer.xr.isPresenting) return; el.setPointerCapture(e.pointerId); aim(e); this.looking = !this.grab(this.mouse); });
    el.addEventListener('pointermove', (e) => { aim(e); if (this.looking) this.onLook(e.movementX, e.movementY); });
    for (const s of ['pointerup', 'pointercancel'] as const) el.addEventListener(s, () => { this.looking = false; this.release(this.mouse); });
  }

  /** Take the pointers along to another scene. */
  enter(scene: THREE.Scene): void { for (const h of this.hands) scene.add(h.dot); }
  /** The controllers, for sticks and buttons. */
  sources(): XRInputSource[] { return this.hands.flatMap((h) => h.source ? [h.source] : []); }
  /** Shake the hand holding this object, or both hands if there is none. */
  buzz(object: THREE.Object3D | null, strength: number, ms: number): void { for (const h of this.hands) if (!object || h.held?.object === object) this.shake(h, strength, ms); }
  private shake(h: Hand, strength: number, ms: number): void {
    const now = performance.now();
    if (!h.source || (this.pulse.get(h) ?? 0) > now) return;
    this.pulse.set(h, now + ms);
    const pad = h.source.gamepad as (Gamepad & { hapticActuators?: { pulse?: (s: number, ms: number) => Promise<unknown> }[] }) | undefined;
    void pad?.hapticActuators?.[0]?.pulse?.(Math.min(1, strength), ms)?.catch(() => {});
  }
  releaseAll(): void { for (const h of this.hands) this.release(h); }

  update(dt: number): void {
    const xr = this.renderer.xr.isPresenting;
    for (const h of this.hands) {
      if (h.mouse === xr) { h.dot.visible = false; continue; }
      if (h.held) { this.drag(h, dt); if (h.held?.target.kind !== 'slide') h.dot.visible = false; if (h.line) h.line.scale.z = 0.05; continue; }
      const hit = this.pick(h);
      h.dot.visible = !!hit;
      if (hit) h.dot.position.copy(hit.point);
      if (h.line) h.line.scale.z = hit ? hit.distance : 1.5;
      if (h.mouse) this.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    }
  }

  private aim(h: Hand): void {
    if (h.mouse) { this.ray.setFromCamera(this.pointer, this.camera); return; }
    h.object.updateWorldMatrix(true, false);
    this.ray.ray.origin.setFromMatrixPosition(h.object.matrixWorld);
    this.ray.ray.direction.set(0, 0, -1).transformDirection(h.object.matrixWorld);
  }
  private shown(o: THREE.Object3D): boolean { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false; return true; }
  private pick(h: Hand): { object: THREE.Object3D; target: Target; point: THREE.Vector3; distance: number; near: boolean; uv?: THREE.Vector2 } | undefined {
    this.aim(h);
    const live = [...this.touchable].filter((o) => this.shown(o));
    if (!h.mouse) {
      const from = this.ray.ray.origin;
      let best: { object: THREE.Object3D; distance: number } | undefined;
      for (const object of live) {
        const { kind } = object.userData.target as Target;
        if (kind === 'panel' || kind === 'hold') continue;
        const box = new THREE.Box3().setFromObject(object);
        const distance = box.distanceToPoint(from);
        if (distance < NEAR && (!best || distance < best.distance)) best = { object, distance };
      }
      if (best) return { object: best.object, target: best.object.userData.target, point: from.clone(), distance: 0.02, near: true };
    }
    for (const hit of this.ray.intersectObjects(live, true)) {
      let object: THREE.Object3D | null = hit.object;
      while (object && !object.userData.target) object = object.parent;
      if (!object) continue;
      const target = object.userData.target as Target;
      if (target.kind === 'hold' && !h.mouse) continue;
      return { object, target, point: hit.point, distance: hit.distance, near: false, uv: hit.uv };
    }
    return undefined;
  }

  private grab(h: Hand): boolean {
    this.onGesture();
    if (h.held) return true;
    const hit = this.pick(h);
    if (!hit) return false;
    const { object, target } = hit;
    if (this.hands.some((o) => o.held?.object === object)) return true;
    if (target.kind === 'panel') { if (hit.uv && target.panel.press(hit.uv)) this.shake(h, 0.3, 20); return true; }
    this.shake(h, 0.35, 30);
    if (target.kind === 'button') { target.press(); return true; }
    h.held = { object, target, near: hit.near, start: hit.point.clone(), angle: 0, depth: hit.distance };
    if (target.kind === 'dial') h.held.angle = this.angle(h) ?? 0;
    if (target.kind === 'slide') target.grab();
    if (target.kind === 'tool') { target.grab(); if (!h.mouse) { h.object.add(object); object.position.set(0, 0, -0.03); object.quaternion.identity(); } }
    return true;
  }
  private release(h: Hand): void {
    const held = h.held;
    if (!held) return;
    h.held = undefined;
    if (held.target.kind === 'slide' || held.target.kind === 'tool') held.target.drop();
  }

  private angle(h: Hand): number | undefined {
    const { target, near } = h.held!;
    if (target.kind !== 'dial') return undefined;
    this.aim(h);
    let p: THREE.Vector3 | null = this.ray.ray.origin.clone();
    if (!near) {
      const normal = new THREE.Vector3(0, 0, 1).transformDirection(target.pivot.matrixWorld);
      p = this.ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(normal, target.pivot.getWorldPosition(new THREE.Vector3())), p);
    }
    if (!p) return undefined;
    target.pivot.worldToLocal(p);
    // At the very center an angle means nothing and would jump about.
    return Math.hypot(p.x, p.y) < 0.012 ? undefined : Math.atan2(p.y, p.x);
  }

  private drag(h: Hand, dt: number): void {
    const held = h.held!;
    const { target } = held;
    if (target.kind === 'hold') target.hold(dt);
    if (target.kind === 'dial') {
      const now = this.angle(h);
      if (now === undefined) return;
      let d = now - held.angle;
      if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
      held.angle = now;
      if (d) target.turn(d, dt);
    }
    if (target.kind === 'slide') {
      this.aim(h);
      const p = new THREE.Vector3();
      if (h.mouse) { if (!this.ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(this.camera.getWorldDirection(new THREE.Vector3()), held.start), p)) return; }
      else if (held.near) p.copy(this.ray.ray.origin); else this.ray.ray.at(held.depth, p);
      h.dot.visible = true; h.dot.position.copy(p);
      target.move(p.sub(held.start));
    }
  }
}
