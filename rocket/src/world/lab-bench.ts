import * as THREE from 'three';
import { dollars } from '../sim/money';
import { FEE, SAMPLES, TESTS, curve, type Reading, type Test } from '../sim/shop/lab';
import { INK, type Panel } from '../vr/panel';
import { COLOR, add, bake, box, darkMetal, metal, paint, type Shop } from './kit';
import * as Round from './round';

const SECONDS = 2.6;
const TINT = (name: string): THREE.Material => /alum/.test(name) ? paint(0xd3d8dc, 0.9, 0.34) : /Copper/.test(name) ? paint(0xc9764a, 0.95, 0.28) : /titan/.test(name) ? paint(0x9a958f, 0.9, 0.4) : /4130/.test(name) ? paint(0x7a6a60, 0.8, 0.5) : /Kel/.test(name) ? paint(0xf2efe2, 0, 0.4) : /Buna|Carbon/.test(name) ? paint(COLOR.rubber, 0.1, 0.45) : paint(0xc3cad0, 0.95, 0.24);

/** A pulling machine. It ends every sample the same way, and draws how it got there. */
export class LabBench {
  private readonly root = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly ends: THREE.Group[] = [];
  private readonly frost: THREE.Mesh;
  private readonly flash: THREE.Mesh;
  private name = Object.keys(SAMPLES)[0];
  private test: Test = TESTS[0];
  private now: Reading | null = null;
  private t = 0;
  private page = 0;

  constructor(private readonly shop: Shop, parent: THREE.Object3D, at: THREE.Vector3) {
    const g = this.root; g.position.copy(at); g.position.y -= 0.165; parent.add(g); const body = new THREE.Group(); g.add(body);
    box(body, 0.34, 0.05, 0.2, 0, 0.025, 0, paint(0x2f5f78, 0.1, 0.36), 0.01); for (const x of [-0.13, 0.13]) add(body, new Round.CylinderGeometry(0.013, 0.013, 0.34, 32), metal(), x, 0.2, 0); box(body, 0.34, 0.035, 0.12, 0, 0.375, 0, paint(0x2f5f78, 0.1, 0.36), 0.01); add(body, new Round.CylinderGeometry(0.03, 0.036, 0.05, 40), darkMetal(), 0, 0.075, 0); bake(body);
    box(this.head, 0.31, 0.04, 0.1, 0, 0, 0, paint(COLOR.orange, 0.1, 0.4), 0.01); add(this.head, new Round.CylinderGeometry(0.036, 0.03, 0.05, 40), darkMetal(), 0, -0.045, 0); bake(this.head); g.add(this.head);
    for (let i = 0; i < 2; i++) { const e = new THREE.Group(); this.ends.push(e); g.add(e); }
    this.frost = add(g, new Round.CylinderGeometry(0.055, 0.055, 0.16, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0xdff2ff, transparent: true, opacity: 0.35, roughness: 0.3, side: THREE.DoubleSide, depthWrite: false }), 0, 0.19, 0);
    this.flash = add(g, new Round.SphereGeometry(0.12, 32, 20), new THREE.MeshBasicMaterial({ color: 0xffe9b0, transparent: true, opacity: 0, toneMapped: false, depthWrite: false }), 0, 0.19, 0);
    this.load();
  }
  /** Clamp a fresh sample in the grips. Two halves, so it can come apart. */
  private load(): void {
    for (const [i, e] of this.ends.entries()) { e.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); e.clear(); const s = i ? 1 : -1; add(e, new Round.LatheGeometry([[0.0001, 0], [0.0085, 0], [0.0085, 0.03], [0.009, 0.038], [0.017, 0.055], [0.017, 0.085], [0.0001, 0.085]].map(([r, h]) => new THREE.Vector2(r, h)), 40).scale(1, s, 1), TINT(this.name)); }
  }
  private go(): void { const r = this.shop.program.tryOut(this.name, this.test); if (!r) return; this.load(); this.now = r; this.t = 0; this.page = 0; }

  update(dt: number, here: boolean): void {
    this.root.visible = here; if (!here) return;
    const r = this.now, before = this.t; if (r) this.t = Math.min(1, this.t + dt / SECONDS);
    const stretch = r?.pull ? Math.min(0.05, (r.pull[1] / 100) * 0.075) : 0, broke = !!r && this.t >= 1, apart = broke ? (r.pull ? 0.012 : 0.02) : 0, long = stretch * this.t + apart;
    this.ends[0].position.y = 0.185; this.ends[1].position.y = 0.185 + long; this.head.position.y = 0.335 + long;
    // Ductile metal thins in the middle before it goes.
    const neck = r?.pull && r.pull[1] > 8 ? 1 - 0.45 * Math.max(0, this.t - 0.6) * 2.5 : 1; for (const e of this.ends) e.scale.set(neck, 1 + stretch * this.t * 6, neck);
    this.frost.visible = /−297|oxygen/.test(this.now?.test ?? this.test);
    const lit = !!r && broke && /flash|bang/.test(r.saw); if (r && before < 1 && broke) { this.shop.sound.beep(lit ? 90 : r.pull && r.pull[1] < 3 ? 1400 : 420, 0.2); this.shop.hands.buzz(null, 0.8, 80); if (lit) (this.flash.material as THREE.MeshBasicMaterial).opacity = 1; }
    const m = this.flash.material as THREE.MeshBasicMaterial; m.opacity = Math.max(0, m.opacity - dt * 1.4); this.flash.visible = m.opacity > 0; this.flash.scale.setScalar(1.6 - m.opacity * 0.8);
  }

  draw(desk: Panel, paper: Panel, tabs: (s: Panel) => void): void {
    const { program } = this.shop, busy = !!this.now && this.t < 1, { lab, books } = program.state;
    desk.draw(JSON.stringify(['lab', this.name, this.test, busy, lab.length, books.cash]), (s) => {
      tabs(s); s.text('Break a sample before you bet a rocket on it.', 24, 92, 26, INK.dim, 940);
      Object.keys(SAMPLES).forEach((n, i) => s.button(n, 20 + (i % 2) * 243, 122 + Math.floor(i / 2) * 62, 236, 55, busy ? null : () => { this.name = n; this.now = null; this.load(); }, n === this.name));
      TESTS.forEach((t, i) => { s.button('', 520, 122 + i * 62, 460, 55, busy ? null : () => { this.test = t; }, t === this.test); s.text(t, 538, 150 + i * 62, 22, t === this.test ? '#1c1208' : INK.text, 340, 'left', true); s.text(dollars(FEE[t]), 964, 150 + i * 62, 22, t === this.test ? '#1c1208' : INK.dim, 80, 'right'); });
      s.button(busy ? 'Watch it' : 'Break it', 520, 510, 460, 80, busy || program.broke ? null : () => this.go(), !busy);
      s.text(program.broke ? 'The money is gone.' : `Money left: ${dollars(books.cash)}`, 24, 550, 26, program.broke ? INK.bad : INK.text, 470);
      s.box(20, 620, 960, 220, '#0b1218'); const r = busy ? null : this.now; s.wrap(r ? `${r.sample}. ${r.test}.` : busy ? 'Loading.' : 'Nothing tested yet today.', 42, 655, 24, 910, INK.dim); if (r) s.wrap(r.saw, 42, 700, 28, 910);
    });
    const pages = Math.max(1, Math.ceil(lab.length / 7)), old = [...lab].reverse(); this.page = Math.min(this.page, pages - 1);
    paper.draw(JSON.stringify(['lab', lab.length, this.page, this.now && Math.round(this.t * 40)]), (s) => {
      s.box(12, 12, 856, 772, '#f3efe4'); const dark = '#1d2a33', soft = '#5d6a70', r = this.now;
      s.text('Lab notebook', 40, 50, 34, dark, 500, 'left', true); s.text('Round handbook-style values, to choose by', 840, 50, 21, '#a14a12', 480, 'right');
      const [x, y, w, h] = [90, 84, 740, 250]; s.path([[x, y], [x, y + h], [x + w, y + h]], soft, 2); s.text('Pull', x - 12, y + 12, 20, soft, 70, 'right'); s.text('Stretch', x + w, y + h + 20, 20, soft, 120, 'right');
      if (r?.pull) { const c = curve(r.pull), wide = Math.max(12, r.pull[1] * 1.15), high = Math.max(60, r.pull[0] * 1.2), pts = c.slice(0, Math.max(2, Math.round(this.t * c.length))).map(([a, b]): [number, number] => [x + (a / wide) * w, y + h - (b / high) * h]); s.path(pts, '#c4511a', 5); if (this.t >= 1) { const [ex, ey] = pts[pts.length - 1]; s.path([[ex - 10, ey - 10], [ex + 10, ey + 10]], dark, 4); s.path([[ex - 10, ey + 10], [ex + 10, ey - 10]], dark, 4); } }
      let at = 385; for (const e of old.slice(this.page * 7, this.page * 7 + 7)) { s.text(`${e.sample}. ${e.test}`, 40, at, 21, dark, 790, 'left', true); s.text(e === r && this.t < 1 ? '…' : e.saw, 40, at + 25, 20, soft, 790); at += 57; }
      s.button('Newer', 12, 798, 200, 52, this.page > 0 ? () => { this.page--; } : null); s.text(`${this.page + 1} of ${pages}`, 440, 824, 26, INK.dim, 300, 'center'); s.button('Older', 668, 798, 200, 52, this.page < pages - 1 ? () => { this.page++; } : null);
    });
  }
}
