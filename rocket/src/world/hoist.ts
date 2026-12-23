import * as THREE from 'three';
import { PARTS, part, type PartId } from '../sim/catalog';
import { COLOR, box, paint, type Shop } from './kit';
import { RocketModel } from './rocket';
import { CRADLE } from './site';

/** The crane over the rocket. It holds the next part. The player steers it down into place. */
export class Hoist {
  private readonly load = new THREE.Group();
  private readonly ghost = new THREE.Group();
  private readonly models = new RocketModel();
  private readonly cable: THREE.Mesh;
  private id: PartId | undefined;
  private readonly offset = new THREE.Vector3();
  /** The middle of the part's place in the rocket. */
  readonly slot = new THREE.Vector3();

  constructor(private readonly shop: Shop) {
    shop.scene.add(this.load, this.ghost); this.cable = box(shop.scene, 0.03, 1, 0.03, 0, 0, 0, paint(COLOR.dark));
    const from = new THREE.Vector3();
    this.load.userData.target = {
      kind: 'slide', grab: () => from.copy(this.offset),
      move: (d: THREE.Vector3) => { this.offset.set(from.x + d.x, Math.max(0, Math.min(3, from.y + d.y)), 0); },
      drop: () => {
        if (!this.id || this.offset.length() > 0.28) return;
        const id = this.id;
        if (shop.program.install(id)) { shop.sound.beep(520, 0.15); shop.hands.buzz(null, 0.8, 90); shop.news(`${part(id).name} installed.`); }
      },
    };
    shop.hands.touchable.add(this.load);
  }
  get next(): PartId | undefined { return PARTS.find((p) => p.id !== 'loxFlange' && this.shop.program.canInstall(p.id))?.id; }

  update(here: boolean): void {
    const id = here ? this.next : undefined;
    if (id !== this.id) {
      this.id = id; this.load.clear(); this.ghost.clear();
      if (id) {
        const spec = part(id), model = this.models.parts[id]; model.visible = true; model.position.set(-spec.length / 2, 0, 0); this.load.add(model);
        this.slot.copy(CRADLE); this.slot.x += spec.at + spec.length / 2; this.offset.set(id === 's1Tank' ? 0.5 : 0.9, 1.7, 0);
        const cage = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(spec.length, 1.22, 1.22)), new THREE.LineBasicMaterial({ color: COLOR.orange })); this.ghost.add(cage);
      }
    }
    this.load.visible = this.ghost.visible = this.cable.visible = !!id;
    if (!id) return;
    this.load.position.copy(this.slot).add(this.offset); this.ghost.position.copy(this.slot);
    const top = 8.4, from = this.load.position.y + 0.5; this.cable.position.set(this.load.position.x, (top + from) / 2, 0); this.cable.scale.y = top - from;
  }
}
