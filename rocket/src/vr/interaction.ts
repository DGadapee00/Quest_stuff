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
  /** Held in the hand and moved and turned every way. Two hands hold it steadier. With a mouse, `first` says what a plain drag does; Shift does the other. */
  | { kind: 'free'; first: 'move' | 'turn'; grab: () => void; drop: () => void }
  /** Picked up and carried in the hand, pointing where the hand points. */
  | { kind: 'tool'; grab: () => void; drop: () => void };

const NEAR = 0.11; // meters: close enough to grab without pointing

interface Hand {
  /** Where the hand is, or for a mouse, the camera. Its -z is where it points. */
  object: THREE.Object3D; mouse: boolean; source?: XRInputSource;
  held?: { object: THREE.Object3D; target: Target; near: boolean; start: THREE.Vector3; angle: number; depth: number; /** The object, as seen from the hand or hands. */ grip?: THREE.Matrix4; at?: THREE.Vector3 };
  line?: THREE.Line; dot: THREE.Mesh; /** Which of its two buttons are down. */ down: Set<string>;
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
  private shift = false;
  /** Shift is down: everything the mouse turns or pushes goes a fifth as far. */ get fine(): boolean { return this.shift && !this.renderer.xr.isPresenting; }
  /** What the mouse is on, or holding. */ over(): THREE.Object3D | undefined { return this.mouse.held?.object ?? this.pick(this.mouse)?.object; }
  private readonly pulse = new Map<Hand, number>();

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly camera: THREE.Camera, private readonly rig: THREE.Object3D, scene: THREE.Scene) {
    const dot = () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.005, 24, 16), new THREE.MeshBasicMaterial({ color: 0xff8a3d, depthTest: false })); m.renderOrder = 9; m.visible = false; scene.add(m); return m; };
    this.mouse = { object: camera, mouse: true, dot: dot(), down: new Set() };
    this.hands.push(this.mouse);
    for (const i of [0, 1]) {
      const object = renderer.xr.getController(i);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.0155, 0.075, 12, 32).rotateX(Math.PI / 2 - 0.35).translate(0, -0.012, 0.055), new THREE.MeshStandardMaterial({ color: 0xf1f3f4, roughness: 0.35 }));
      body.add(new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0045, 16, 48).rotateX(-0.35), new THREE.MeshStandardMaterial({ color: 0xf47b2a, roughness: 0.35 })));
      object.add(line, body); object.visible = false; rig.add(object);
      const hand: Hand = { object, mouse: false, line, dot: dot(), down: new Set() };
      this.hands.push(hand);
      object.addEventListener('connected', (e) => { hand.source = (e as unknown as { data: XRInputSource }).data; });
      object.addEventListener('disconnected', () => { hand.down.clear(); this.release(hand); hand.source = undefined; hand.dot.visible = false; });
      // Trigger or grip, either one holds. Whatever is held is let go when both are up.
      for (const s of ['select', 'squeeze'] as const) { object.addEventListener(`${s}start`, () => { hand.down.add(s); this.grab(hand); }); object.addEventListener(`${s}end`, () => { hand.down.delete(s); if (!hand.down.size) this.release(hand); }); }
    }
    renderer.xr.addEventListener('sessionend', () => this.releaseAll());
    const el = renderer.domElement;
    const aim = (e: PointerEvent) => { const r = el.getBoundingClientRect(); this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2); };
    el.addEventListener('pointerdown', (e) => { if (renderer.xr.isPresenting) return; el.setPointerCapture(e.pointerId); aim(e); this.looking = !this.grab(this.mouse); });
    el.addEventListener('pointermove', (e) => { aim(e); this.shift = e.shiftKey; if (this.looking) this.onLook(e.movementX, e.movementY); });
    for (const s of ['pointerup', 'pointercancel'] as const) el.addEventListener(s, () => { this.looking = false; this.release(this.mouse); });
  }

  /** Take the pointers along to another scene. */
  enter(scene: THREE.Scene): void { for (const h of this.hands) scene.add(h.dot); }
  /** The controllers, for sticks and buttons. */
  sources(): XRInputSource[] { return this.hands.flatMap((h) => h.source ? [h.source] : []); }
  /** The hand itself, to hang something on. */
  side(which: 'left' | 'right'): THREE.Object3D | null { return this.hands.find((h) => !h.mouse && h.source?.handedness === which)?.object ?? null; }
  get inHeadset(): boolean { return this.renderer.xr.isPresenting; }
  /** How far the trigger is pulled on the hand holding this, 0 to 1. Null for a mouse, or if nobody holds it. */
  squeeze(object: THREE.Object3D): number | null { const h = this.hands.find((q) => !q.mouse && q.held?.object === object); return h ? h.source?.gamepad?.buttons[0]?.value ?? 1 : null; }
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
  /** On show, and in the world the player is in. The hall and the test stand use the same coordinates, so a lathe can be right behind a valve. */
  private shown(o: THREE.Object3D): boolean { let here: THREE.Object3D = this.camera; while (here.parent) here = here.parent; let p = o; for (;; p = p.parent) { if (!p.visible) return false; if (!p.parent) return p === here; } }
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
    const other = this.hands.find((o) => o.held?.object === object);
    if (other && target.kind !== 'free') return true;
    if (target.kind === 'panel') { if (hit.uv && target.panel.press(hit.uv)) this.shake(h, 0.3, 20); return true; }
    this.shake(h, 0.35, 30);
    if (target.kind === 'button') { target.press(); return true; }
    h.held = { object, target, near: hit.near, start: hit.point.clone(), angle: 0, depth: hit.distance };
    if (target.kind === 'dial') h.held.angle = this.angle(h) ?? 0;
    if (target.kind === 'slide') target.grab();
    if (target.kind === 'free') { if (!other) target.grab(); if (!h.held) return true; h.held.at = hit.point.clone(); this.regrip(object); }
    if (target.kind === 'tool') { target.grab(); if (!h.mouse) { h.object.add(object); object.position.set(0, 0, -0.03); object.quaternion.identity(); } }
    return true;
  }
  private release(h: Hand): void {
    const held = h.held;
    if (!held) return;
    h.held = undefined;
    if (held.target.kind === 'free') { if (this.hands.some((o) => o.held?.object === held.object)) this.regrip(held.object); else held.target.drop(); }
    if (held.target.kind === 'slide' || held.target.kind === 'tool') held.target.drop();
  }

  /** The frame an object is carried in: one hand, or the line between two. */
  private frame(object: THREE.Object3D): THREE.Matrix4 {
    const by = this.hands.filter((o) => o.held?.object === object), m = by.map((h) => { h.object.updateWorldMatrix(true, false); return h.object.matrixWorld; });
    if (m.length < 2) return m[0].clone();
    const [a, b] = m.map((q) => new THREE.Vector3().setFromMatrixPosition(q)), x = b.clone().sub(a).normalize(), up = new THREE.Vector3(0, 1, 0).transformDirection(m[0]).add(new THREE.Vector3(0, 1, 0).transformDirection(m[1])), z = x.clone().cross(up).normalize(), y = z.clone().cross(x);
    return new THREE.Matrix4().makeBasis(x, y, z).setPosition(a.add(b).multiplyScalar(0.5));
  }
  private regrip(object: THREE.Object3D): void { object.updateWorldMatrix(true, false); const grip = this.frame(object).invert().multiply(object.matrixWorld); for (const h of this.hands) if (h.held?.object === object) h.held.grip = grip.clone(); }
  private carry(object: THREE.Object3D, world: THREE.Matrix4): void { object.parent!.updateWorldMatrix(true, false); object.parent!.matrixWorld.clone().invert().multiply(world).decompose(object.position, object.quaternion, object.scale); }
  /** Bring what the mouse is holding nearer, or push it away. False if it holds nothing like that. */
  reach(wheel: number): boolean {
    const held = this.mouse.held; if (held?.target.kind !== 'free') return false;
    const eye = this.camera.getWorldPosition(new THREE.Vector3()), p = held.object.getWorldPosition(new THREE.Vector3()), k = Math.exp(wheel * 0.0008), w = held.object.matrixWorld.clone(); if (eye.distanceTo(p) * k > 0.25) { this.carry(held.object, w.setPosition(p.sub(eye).multiplyScalar(k).add(eye))); held.at!.sub(eye).multiplyScalar(k).add(eye); } return true;
  }
  /** Drag this far with the mouse, in the view's own sideways and up. */
  private haul(h: Hand): void {
    const held = h.held!, t = held.target as Extract<Target, { kind: 'free' }>, look = this.camera.getWorldDirection(new THREE.Vector3()), p = this.ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(look, held.at!), new THREE.Vector3()); if (!p) return;
    const d = p.clone().sub(held.at!); held.at!.copy(p); if (!d.lengthSq()) return;
    held.object.updateWorldMatrix(true, false); const w = held.object.matrixWorld.clone();
    if ((t.first === 'move') !== this.shift) { this.carry(held.object, w.setPosition(new THREE.Vector3().setFromMatrixPosition(w).add(d))); return; }
    // Like rolling a ball under the finger.
    const c = new THREE.Vector3().setFromMatrixPosition(w), axis = look.clone().cross(d).negate(), turn = new THREE.Matrix4().makeRotationAxis(axis.clone().normalize(), Math.min(1, d.length() * 9)); this.carry(held.object, w.setPosition(0, 0, 0).premultiply(turn).setPosition(c));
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
    if (target.kind === 'free') {
      if (h.mouse) { this.aim(h); this.haul(h); return; }
      if (this.hands.find((o) => o.held?.object === held.object) !== h) return; // the first hand carries, the second one steers through it
      // Something picked up from across the bench comes to the hand.
      const from = new THREE.Vector3().setFromMatrixPosition(held.grip!), far = from.length(); if (far > 0.3) held.grip!.setPosition(from.multiplyScalar(Math.max(0.3 / far, Math.exp(-6 * dt))));
      this.carry(held.object, this.frame(held.object).multiply(held.grip!)); return;
    }
    if (target.kind === 'dial') {
      const now = this.angle(h);
      if (now === undefined) return;
      let d = now - held.angle;
      if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
      held.angle = now;
      if (d) target.turn(h.mouse && this.shift ? d * 0.2 : d, dt);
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
