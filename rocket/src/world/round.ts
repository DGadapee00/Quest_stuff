import * as THREE from 'three';
import { finer } from './grade';

/** Round shapes with as many sides as the graphics card can take. Anything with eight sides or fewer is meant to have corners. */
const n = (sides: number): number => sides > 8 ? Math.min(256, Math.round(sides * finer)) : sides;
export class CylinderGeometry extends THREE.CylinderGeometry { constructor(a = 1, b = 1, h = 1, s = 32, t = 1, ...rest: [boolean?, number?, number?]) { super(a, b, h, n(s), t, ...rest); } }
export class ConeGeometry extends THREE.ConeGeometry { constructor(r = 1, h = 1, s = 32, t = 1, ...rest: [boolean?, number?, number?]) { super(r, h, n(s), t, ...rest); } }
export class TorusGeometry extends THREE.TorusGeometry { constructor(r = 1, t = 0.4, a = 12, b = 48, arc?: number) { super(r, t, n(a), n(b), arc); } }
export class SphereGeometry extends THREE.SphereGeometry { constructor(r = 1, a = 32, b = 16, ...rest: [number?, number?, number?, number?]) { super(r, n(a), n(b), ...rest); } }
export class LatheGeometry extends THREE.LatheGeometry { constructor(p?: THREE.Vector2[], s = 12, ...rest: [number?, number?]) { super(p, n(s), ...rest); } }
export class TubeGeometry extends THREE.TubeGeometry { constructor(path: THREE.Curve<THREE.Vector3>, t = 64, r = 1, s = 8, shut = false) { super(path, Math.round(t * finer), r, s >= 6 ? s * finer : s, shut); } }
export class CircleGeometry extends THREE.CircleGeometry { constructor(r = 1, s = 32, ...rest: [number?, number?]) { super(r, n(s), ...rest); } }
export class RingGeometry extends THREE.RingGeometry { constructor(a = 0.5, b = 1, s = 32, ...rest: [number?, number?, number?]) { super(a, b, n(s), ...rest); } }
