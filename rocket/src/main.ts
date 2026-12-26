import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import './style.css';
import { part, type PartId } from './sim/catalog';
import type { RecipeId } from './sim/shop/process';
import { orderName, parseCommand } from './sim/command';
import { Program, load, save } from './sim/program';
import { Interaction } from './vr/interaction';
import { BenchStation } from './world/bench-station';
import { CrewBoard } from './world/board';
import { HaulStation } from './world/haul-station';
import { Hoist } from './world/hoist';
import { JointStation } from './world/joint-station';
import type { Place, Shop } from './world/kit';
import { LatheStation } from './world/lathe-station';
import { InquiryStation } from './world/inquiry-station';
import { Launch } from './world/launch';
import { MillStation } from './world/mill-station';
import { measure, settleAll } from './world/occlude';
import { OfficeStation, type Page } from './world/office-station';
import { next, type Go } from './sim/office';
import { Specks } from './world/speck';
import { DevStation } from './world/dev-station';
import { EngStation } from './world/eng-station';
import { StandStation } from './world/stand-station';
import type { TestId } from './sim/stand';
import { ProcessStation, WHERE } from './world/process-station';
import { Lens } from './world/post';
import { Guide, blinkers, doorway } from './world/guide';
import { Floor, RUN, WALK, YARD } from './sim/walk';
import { LESSONS } from './sim/practice';
import { KINDS, RigStation } from './world/rig-station';
import { Loupe } from './world/loupe';
import { SPOTS, type Spot } from './sim/plan';
import { CRADLE, Site } from './world/site';
import { Space } from './world/space';
import { fine } from './world/surface';
import { Sound } from './world/sound';
import { Full } from './world/full';
import { NAMES as PICTURES, chip, pace, picture, ultra } from './world/grade';
import { Rays } from './world/rays';
import { Manual, Wrist } from './world/manual';
import { sheetFor } from './sim/manual';
import { path } from './sim/path';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let store: Storage | undefined; try { store = localStorage; } catch { /* play on unsaved */ }
const seed = () => Math.floor(Math.random() * 2 ** 31);
const saved = load(store), program = new Program(saved ?? seed()); if (!saved) program.state.office.mode = 'new';

const renderer = new THREE.WebGLRenderer({ antialias: !ultra, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.xr.enabled = true; renderer.xr.setFoveation(ultra ? 0 : 0.6); if (ultra) renderer.xr.setFramebufferScaleFactor(1.2);
renderer.localClippingEnabled = true; // the printed part grows and the sawn bar parts, both by hiding what is not there yet
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
$('view').append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, 0.03, 7000), rig = new THREE.Group();
camera.rotation.order = 'YXZ'; rig.add(camera); scene.add(rig);

/** Where the player stands. `look`, `fov` and `back` only frame the view on a flat screen: tilt, zoom and a step back. */
interface Stand { at: THREE.Vector3; yaw: number; look: number; fov: number; back?: number }
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const STANDS: Record<Place, Stand> = {
  lathe: { at: v(SPOTS.lathe[0], 0, SPOTS.lathe[1] + 0.78), yaw: 0, look: -0.16, fov: 62, back: 0.42 },
  bench: { at: v(SPOTS.bench[0], 0, SPOTS.bench[1] + 0.62), yaw: 0, look: -0.35, fov: 64, back: 0.2 },
  joint: { at: v(CRADLE.x + part('loxFlange').at - 0.68, 0, 0), yaw: -Math.PI / 2, look: -0.1, fov: 50, back: 0.3 },
  mill: { at: v(SPOTS.mill[0] - 0.14, 0, SPOTS.mill[1] + 0.85), yaw: 0, look: -0.24, fov: 58, back: 0.28 },
  process: { at: v(0, 0, 0), yaw: 0, look: -0.1, fov: 62, back: 0.14 },
  rig: { at: v(0, 0, 0), yaw: 0, look: -0.12, fov: 64, back: 0.32 },
  haul: { at: v(0, 0, 0), yaw: 0, look: -0.22, fov: 70, back: 0.15 },
  office: { at: v(0, 0, 0), yaw: 0, look: -0.05, fov: 58, back: 0.12 },
  stand: { at: v(0, 0, 0), yaw: 0, look: -0.03, fov: 60, back: 0.16 },
  eng: { at: v(0, 0, 0), yaw: 0, look: -0.07, fov: 52, back: 0.12 },
  dev: { at: v(0, 0, 0), yaw: 0, look: -0.07, fov: 52, back: 0.12 },
  inquiry: { at: v(0, 0, 0), yaw: 0, look: -0.07, fov: 52, back: 0.12 },
  hangar: { at: v(0, 0, 5.4), yaw: 0, look: -0.05, fov: 72, back: 0.45 },
  pad: { at: v(74, 0, 34), yaw: Math.atan2(74 - 90, 34), look: 0.12, fov: 62 },
  space: { at: v(0, 0, 0.35), yaw: 0, look: -0.13, fov: 64, back: 0.42 },
  moon: { at: v(0, 0, 17), yaw: 0, look: 0.14, fov: 58 },
  floor: { at: v(0, 0, 0), yaw: 0, look: -0.05, fov: 66 },
};
const NAMES: Record<Place, string> = { lathe: 'Lathe', bench: 'Electronics bench', joint: 'Oxygen joint', mill: 'Mill', process: 'Workbench', rig: 'Machine', haul: 'Your load', office: 'Program office', stand: 'Test stand', eng: 'Engineering desk', dev: 'Development desk', inquiry: 'Investigation', hangar: 'Crane controls', pad: 'Launch desk', space: 'Flight room', moon: 'The Moon', floor: '' };
let here: Place = 'hangar', shownX = 0;
/** True if you go everywhere on foot. Otherwise every button jumps. */
let feet = true; try { feet = localStorage.getItem('feet') !== 'no'; } catch { /* keep walking */ }

const hands = new Interaction(renderer, camera, rig, scene), sound = new Sound();
hands.onGesture = () => sound.start();
hands.onLook = (dx, dy) => { camera.rotation.y += dx * 0.0032; camera.rotation.x = Math.max(-1.3, Math.min(1.4, camera.rotation.x + dy * 0.0032)); };

const news = (text: string, bad = false) => { board.latest = { text, bad }; $('news').textContent = text; $('news').className = bad ? 'bad' : ''; };
const shop: Shop = { scene, camera, program, hands, sound, news, travel, at: () => here, leave: () => { if (here !== 'rig' || !feet) return; for (const z of zones()) if (z.key.startsWith('try')) left.add(z.key); here = 'floor'; settleIn('floor'); } };
const site = new Site(scene, program, renderer), board = new CrewBoard(shop), hoist = new Hoist(shop);
const lathe = new LatheStation(shop, renderer), mill = new MillStation(shop, renderer), bench = new BenchStation(shop), joint = new JointStation(shop), machines = new RigStation(shop, renderer), process = new ProcessStation(shop, machines), haul = new HaulStation(shop), office = new OfficeStation(shop), engineering = new EngStation(shop), developing = new DevStation(shop), inquiry = new InquiryStation(shop);
const specks = new Specks(scene);
const proving = new StandStation(shop, renderer);
const launch = new Launch(shop, site, STANDS.pad.at, STANDS.pad.yaw);
const space = new Space(shop, scene.environment);
program.onNews = news; const ground = new Floor(); measure([site.facility.root, ...machines.still], (x, y, z) => ground.mark(x, y, z)); ground.close(); settleAll(scene); const rays = ultra ? new Rays(renderer) : null; if (rays) { site.facility.whole(); rays.all(scene); } site.reflect(renderer);
/** Take the player to whatever comes next. */
function go(to: Go): void {
  if (to.place === 'rig') machines.first(to.kind); else if (to.place === 'stand') proving.open(to.test as TestId); else if (to.place === 'eng') engineering.open(to.topic); else if (to.place === 'dev') developing.open(to.step); else if (to.place === 'office') office.open(to.page); else if (to.place === 'sign') office.open('sign', to.id); else if (to.place === 'part') work(to.id); else if (to.place === 'board') { board.show(to.id); travel('hangar'); camera.rotation.y = 0.75; } else travel(to.place);
}
/** Start on a part, if you may. */
function work(id: PartId): void {
  const no = program.held(id); if (no && /signed on/.test(no) && office.page !== 'sign') { news(no, true); office.open('sign', id); return; } if (no && !/signed on/.test(no)) { news(no, true); go(next(program.state).go); return; }
  if (id === 'computer') travel('bench'); else if (id === 'loxFlange') travel(program.state.turned ? 'mill' : 'lathe'); else { process.open(id as RecipeId); travel('process'); }
}
office.onGo = go; board.onGo = go; machines.onNext = () => go(next(program.state).go); board.onNext = () => go(next(program.state).go); process.onHeld = (id) => { office.page = 'home'; work(id); };
hoist.onDrive = (id) => haul.fetch(id);
launch.onFollow = () => { travel('space'); space.follow(); };
launch.onInquiry = () => inquiry.open();
space.onSettled = (how) => launch.settle(how);

function stand(place: Place, x = STANDS[place].at.x): void {
  const { at, yaw, look, fov, back = 0 } = STANDS[place];
  // The flight room and the Moon are a world of their own.
  const world = place === 'space' || place === 'moon' ? space.scene : place === 'stand' ? proving.yard.scene : scene; if (rig.parent !== world) { world.add(rig); hands.enter(world); }
  shownX = x; if (place === 'haul') was = haul.spot; site.light(place, x, at.z); rig.rotation.y = yaw; rig.position.set(x, 0, at.z);
  if (renderer.xr.isPresenting) {
    // Put the player's head, not the middle of their room, on the spot.
    const head = camera.position.clone().setY(0).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw); rig.position.sub(head);
  } else { const own = place === 'rig' ? machines.pose : null; camera.position.set(0, 1.6, own?.back ?? back); camera.rotation.set(own?.look ?? look, 0, 0); camera.fov = fov; camera.updateProjectionMatrix(); }
  seat(place, x);
}
/** Hang the crew board where it can be seen from there. */
function seat(place: Place, x: number): void {
  const { at, yaw } = STANDS[place], close = place === 'joint' || place === 'process', turn = place === 'office' || place === 'eng' || place === 'dev' || place === 'inquiry' ? 1.8 : place === 'rig' ? 1.35 : close ? 1.1 : 0.85, reach = place === 'office' || place === 'eng' || place === 'dev' || place === 'inquiry' ? v(-2.6, 1.5, 0.9) : place === 'rig' ? v(-1.75, 1.5, 0.35) : place === 'joint' ? v(-0.85, 1.45, -0.35) : close ? v(-1.4, 1.5, -0.2) : v(-1.05, 1.5, -0.8);
  board.place(reach.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(v(x, 0, at.z)), yaw + turn);
}
const HOW: Record<Place, string> = {
  lathe: 'Pick a cut, start the spindle, then drag the two handwheels round. Clockwise on the right wheel moves the tool in. Roll the mouse wheel over one for 0.001 at a time.',
  mill: 'Drag the two wheels to move the table, or roll the mouse wheel over one for 0.001 at a time. Drag the lever down to lower the quill.',
  bench: 'Hold the mouse on a pin to heat it. When it glows, hold Space to feed solder.',
  joint: 'Drag the flange onto the pipe. Then drag the wrench handle clockwise on each bolt.',
  process: 'Pick a step, set it up, do it. Drag the part to turn it, Shift-drag to move it, roll the wheel to bring it closer.',
  office: 'The paperwork that keeps rockets whole. Press the buttons. In the design book, type numbers on the keyboard.',
  dev: 'Everything between an idea and a rocket you can trust. Press the buttons, type numbers on the keyboard.',
  eng: 'The work that happens on paper. Press the buttons, type numbers on the keyboard, drag the part to turn it.',
  inquiry: 'Find what moved first, look at the pieces, read how each was made, then convince the board. Drag a piece to turn it.',
  stand: 'Work out the loads, line up the valves, set the red lines, run it, then work out what it did. Type numbers on the keyboard.',
  rig: 'Drag a wheel round or roll the mouse wheel over it for fine steps. Shift goes finer. Roll anywhere else to zoom the close-up.',
  haul: 'W and S drive, A and D steer, R and F raise and lower. Lift it before you roll. E steps off.',
  hangar: 'Arrow keys move the crane, R and F lift and lower. W, A, S and D walk. The two wheels turn and level the load.',
  pad: 'Load it, count it down, launch it. The flight manual is on the screen.',
  space: 'Pick a customer, plan the trip, rehearse it. Drag the model to turn it.',
  moon: 'Stand clear.',
  floor: 'Walk with W, A, S and D. Hold Shift to run. Drag to look around. The line on the floor leads to your next job.',
};

// ---- on foot ----
const held = new Set<string>(), push = new THREE.Vector3(), guide = new Guide(scene, ground), blink = blinkers(camera);
/** Where you said you were going. With nothing said, the line leads to the next job. */
let heading: Place | null = null; /** Where you just were. It lets you leave before it takes hold again. */ const left = new Set<string>(); let refused = '', lit = v(1e9, 0, 0);
/** The two doors that lead out of the building, and the way back in each of those worlds. */
const STAND_DOOR = { x: 13.2, z: -22.75 }, FLIGHT_DOOR = { x: 14.75, z: 13.1 };
{ const a = doorway('Test stand'), b = doorway('Flight room'), c = doorway('Back to the shop'), d = doorway('Back to the shop'); a.position.set(STAND_DOOR.x, 0, STAND_DOOR.z); b.position.set(FLIGHT_DOOR.x, 0, FLIGHT_DOOR.z); b.rotation.y = -Math.PI / 2; scene.add(a, b); c.position.set(0, 0, 2.05); c.rotation.y = Math.PI; space.scene.add(c); d.position.set(0, 0, 2.5); d.rotation.y = Math.PI; proving.onYard = (s) => s.add(d); }
const FOLLOW = 'follow the line on the floor.'; /** On a screen, your head comes round to the work as you arrive. */ let turn: { to: number; look: number; left: number } | null = null;
interface Zone { key: string; place: Place; name: string; x: number; z: number; r: number; /** Going there moves you: behind a tiller, in among the pipes, through a door. */ step?: true; enter?: () => boolean }
const eye = (): THREE.Vector3 => camera.getWorldPosition(v(0, 0, 0));
/** Everything you can walk up to. */
function zones(): Zone[] {
  const at = (place: Place, x: number, z: number, more: Partial<Zone> = {}): Zone => ({ key: place, place, name: NAMES[place], x, z, r: 1.7, ...more }), desk = office.spot, out = program.state.onPad;
  const bar = (place: Place, id: PartId): Zone => at(place, STANDS[place].at.x, STANDS[place].at.z, { enter: () => { const no = program.held(id); if (no && refused !== place) { refused = place; news(no, true); } return !no; } });
  const all = [bar('lathe', 'loxFlange'), bar('mill', 'loxFlange'), bar('bench', 'computer'), at('eng', engineering.spot.x, engineering.spot.z, { r: 1.1 }), at('dev', developing.spot.x, developing.spot.z, { r: 1 }), at('inquiry', inquiry.spot.x, inquiry.spot.z, { r: 1.5 }), at('office', desk.x, desk.z, { r: 1.2 }), at('stand', STAND_DOOR.x, STAND_DOOR.z + 0.55, { step: true, r: 0.75 }), at('space', FLIGHT_DOOR.x - 0.55, FLIGHT_DOOR.z, { step: true, r: 0.75 })];
  if (office.page === 'walk') all.push(at('office', SPOTS.desk[0], SPOTS.desk[1] + 0.6, { key: 'desk', r: 1.2, enter: () => { office.page = 'home'; office.place(); return true; } }));
  for (const spot of [...new Set(Object.values(WHERE))].filter((s) => s !== 'desk') as Spot[]) all.push(at('process', SPOTS[spot][0], SPOTS[spot][1] + 0.9, { key: `process ${spot}`, name: spot === 'structures' ? 'Tank and line bench' : spot === 'engines' ? 'Engine bench' : spot === 'winder' ? 'Composites bench' : 'Avionics bench', r: 1.5, enter: () => { if (WHERE[process.current] !== spot) { const mine = (Object.keys(WHERE) as RecipeId[]).filter((id) => WHERE[id] === spot); const n = next(program.state).go; process.open(n.place === 'part' && mine.includes(n.id as RecipeId) ? n.id as RecipeId : mine.find((id) => ['todo', 'rework', 'making'].includes(program.get(id).status) && !program.held(id)) ?? mine[0]); } return true; } }));
  if (WHERE[process.current] === 'desk') all.push(at('process', SPOTS.desk[0], SPOTS.desk[1] + 0.9, { key: 'process desk', name: 'Design desk', r: heading === 'process' ? 1.5 : 0 }));
  if (machines.rig) all.push(at('rig', machines.spot[0], machines.spot[1], { name: machines.practicing ? 'Practice machine' : NAMES.rig })); else for (const k of KINDS) { const [x, z] = machines.spotOf(k); all.push(at('rig', x, z, { key: `try ${k}`, name: LESSONS[k].name, r: 0.95, enter: () => { machines.coming = true; const n = next(program.state).go; if (n.place === 'rig' && n.kind === k) machines.first(n.kind); else machines.practice(k); return true; } })); } if (haul.drive) all.push(at('haul', haul.spot.x, haul.spot.z, { step: true, r: 0.8 }));
  if (!out) { all.push(at('hangar', hoist.standAt, 5.4, { r: 1.6 })); all.push(at('joint', STANDS.joint.at.x, 1.75, { step: true, r: 0.55 })); } if (out || launch.flying) all.push(at('pad', site.spot.x, site.spot.z, { r: 1.3 }));
  return all;
}
/** Which of them a place means just now. */
const zoneOf = (place: Place): Zone | undefined => zones().filter((z) => z.place === place).sort((a, b) => +(b.key === `process ${WHERE[process.current]}`) - +(a.key === `process ${WHERE[process.current]}`))[0];
const away = (place: Place): boolean => place === 'space' || place === 'moon' || place === 'stand';
/** True if it is worth walking there, and there is a way to walk. */
function far(place: Place): boolean { if (away(here) && away(place)) return false; if (here === 'pad' && place === 'space') return false; const z = zoneOf(place); if (!z) return false; const p = eye(); return here !== place || Math.hypot(p.x - z.x, p.z - z.z) > z.r; }
/** Set off. */
function aim(place: Place): void {
  machines.coming = place === 'rig'; if (away(here)) through(here); else if (here === 'pad' && place !== 'pad') { put(12, 4.2, Math.PI / 2); here = 'floor'; }
  const z = zoneOf(place)!, p = eye(); if (!z.step && Math.hypot(p.x - z.x, p.z - z.z) < z.r) { arrive(z); return; }
  if (here !== 'floor') { hands.releaseAll(); letGo(); here = 'floor'; settleIn('floor'); } heading = place; left.clear(); for (const q of zones()) if (q.place !== place && Math.hypot(p.x - q.x, p.z - q.z) < q.r) left.add(q.key); news(`${z.name}: ${FOLLOW}`);
}
/** Set the player's feet on a spot. */
function put(x: number, z: number, yaw: number): void { if (rig.parent !== scene) { scene.add(rig); hands.enter(scene); } rig.rotation.y = yaw; if (!renderer.xr.isPresenting) { camera.position.set(0, 1.6, 0); camera.rotation.set(-0.05, 0, 0); } rig.position.set(0, 0, 0); rig.updateMatrixWorld(true); const p = eye(); rig.position.set(x - p.x, 0, z - p.z); rig.updateMatrixWorld(true); }
/** Back into the building by the door you left it by. */
function through(from: Place): void { hands.releaseAll(); if (from === 'stand') put(STAND_DOOR.x, STAND_DOOR.z + 1.6, Math.PI); else put(FLIGHT_DOOR.x - 1.6, FLIGHT_DOOR.z, Math.PI / 2); here = 'floor'; left.clear(); left.add(from); lit.x = 1e9; camera.fov = 66; camera.updateProjectionMatrix(); settleIn('floor'); }
function settleIn(place: Place): void { document.querySelectorAll<HTMLButtonElement>('nav button').forEach((b) => { if (b.dataset.place) b.setAttribute('aria-pressed', String(b.dataset.place === place)); }); $('how').textContent = HOW[place]; }
/** You are there. Nothing moves you: the place wakes up round you. */
function arrive(z: Zone): void {
  const asked = z.place === heading || z.key === job;  if (z.enter && !z.enter()) return; heading = null; machines.coming = false; if ($('news').textContent?.endsWith(FOLLOW)) news(''); if (z.step) { travel(z.place, true); return; }
  if (z.place === 'office') office.place(); if (z.place === 'eng') engineering.place(); if (z.place === 'dev') developing.place(); if (z.place === 'inquiry') inquiry.place(); here = z.place; const s = STANDS[z.place]; s.at.set(z.x, 0, z.z); shownX = z.x; if (z.place === 'office') s.yaw = office.spot.yaw; if (z.place === 'eng') s.yaw = engineering.spot.yaw; if (z.place === 'dev') s.yaw = developing.spot.yaw; if (z.place === 'inquiry') s.yaw = inquiry.spot.yaw; seat(z.place, z.x); settleIn(z.place); if (asked && !renderer.xr.isPresenting) turn = { to: s.yaw - rig.rotation.y, look: s.look, left: 0.6 };
}
/** Let go of whatever is carrying you. */
function stepOff(): void { if (here !== 'haul' || !feet) return; letGo(); hands.releaseAll(); here = 'floor'; left.add('haul'); settleIn('floor'); }
function stroll(dt: number): void {
  if (turn) { const k = Math.min(1, dt / turn.left), e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ'), d = Math.atan2(Math.sin(turn.to - e.y), Math.cos(turn.to - e.y)); camera.rotation.set(e.x + (turn.look - e.x) * k, e.y + d * k, 0, 'YXZ'); turn.left -= dt; if (turn.left <= 0) turn = null; }
  if (!feet && !renderer.xr.isPresenting) { guide.root.visible = false; return; } const vr = renderer.xr.isPresenting, on = (k: string) => held.has(k) ? 1 : 0;
  if (!vr) push.set(on('KeyD') - on('KeyA'), on('KeyS') - on('KeyW'), on('ShiftLeft') || on('ShiftRight') ? 1 : 0); let x = push.x, z = push.y, moved = 0; const big = Math.hypot(x, z); if (big > 1) { x /= big; z /= big; } const walks = big > 0 && here !== 'haul'; blink(vr && walks ? 0.75 : 0);
  if (walks) {
    const yaw = new THREE.Euler().setFromQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y, p = eye(), outside = !away(here) && p.x > 16, d = v(x, 0, z).applyAxisAngle(v(0, 1, 0), yaw).multiplyScalar((push.z ? outside ? YARD : RUN : outside ? RUN : WALK) * dt); let to: [number, number];
    if (here === 'moon') { const r = STANDS.moon.at; to = [p.x + d.x, p.z + d.z]; if (Math.hypot(to[0] - r.x, to[1] - r.z) > 12) to = [p.x, p.z]; }
    else if (here === 'space') { to = [Math.max(-2, Math.min(2, p.x + d.x)), Math.max(-0.9, p.z + d.z)]; if (to[1] > 1.6) { if (space.busy) to[1] = 1.6; else if (feet) { through('space'); return; } } }
    else if (here === 'stand') { const s = proving.spot, room = !proving.outside; to = [Math.max(s.x - 2.4, Math.min(s.x + 2.4, p.x + d.x)), Math.max(s.z - (room ? 0.9 : 0.35), Math.min(s.z + 2.2, p.z + d.z))]; if (room && to[1] > 1.9) { if (proving.day?.running) to[1] = 1.9; else if (feet) { through('stand'); return; } } }
    else { ground.rocket = !program.state.onPad; to = ground.step(p.x, p.z, d.x, d.z); const k = site.k; if (Math.hypot(to[0] - 90, to[1] + 1.6 * k) < 3.2 * k && Math.hypot(p.x - 90, p.z + 1.6 * k) >= 3.2 * k) to = [p.x, p.z]; to = [Math.min(170, to[0]), Math.max(-90, Math.min(90, to[1]))]; }
    moved = Math.hypot(to[0] - p.x, to[1] - p.z) / dt; rig.position.x += to[0] - p.x; rig.position.z += to[1] - p.z; rig.updateMatrixWorld(true);
  }
  if (!feet || away(here)) { guide.root.visible = false; return; } const p = eye(), all = zones(), gap = (q: Zone) => Math.hypot(p.x - q.x, p.z - q.z); for (const k of left) if (!all.some((q) => q.key === k && gap(q) < q.r + 0.3)) left.delete(k); if (refused && !all.some((q) => q.place === refused && gap(q) < q.r + 1)) refused = '';
  if (here !== 'haul') {
    if (Math.hypot(p.x - lit.x, p.z - lit.z) > 0.8) { lit.copy(p); const out = p.x > 15; site.light(out ? 'pad' : 'floor', p.x, p.z + (out ? 0 : 1), out || (p.x > -14 && Math.abs(p.z) < 8)); }
    const now = here === 'floor' ? undefined : all.filter((q) => q.place === here).sort((a, b) => gap(a) - gap(b))[0]; if (here !== 'floor' && (here === 'joint' ? Math.hypot(p.x - STANDS.joint.at.x, p.z) > 1.1 : !now || gap(now) > now.r + 1)) { hands.releaseAll(); letGo(); if (here === 'joint') left.add('joint'); here = 'floor'; settleIn('floor'); }
    const best = all.filter((q) => !left.has(q.key) && gap(q) < (q.step || moved < 0.6 ? q.r : Math.min(q.r, 0.5)) && !(q.step && here !== 'floor')).sort((a, b) => +(b.place === heading) - +(a.place === heading) || gap(a) - gap(b))[0]; if (best && best.place !== refused && (here === 'floor' || (best !== now && gap(best) < gap(now!) - 0.4)) && !(launch.flying && !launch.result)) arrive(best);
  }
  if ((since += dt) > 0.5) { since = 0; job = zoneFor(next(program.state).go); } const key = heading ? zoneOf(heading)?.key : here === 'floor' ? job : ''; guide.show(dt, p, (key && here !== 'haul' && all.find((q) => q.key === key)) || null);
}
/** Where the next job is done. */
let since = 1, job = '';
function zoneFor(to: Go): string { if (to.place === 'sign') return 'office'; if (to.place === 'board') return 'hangar'; if (to.place === 'rig') return machines.rig ? 'rig' : `try ${to.kind}`; if (to.place !== 'part') return to.place; if (to.id === 'computer') return 'bench'; if (to.id === 'loxFlange') return program.state.turned ? 'mill' : 'lathe'; const spot = WHERE[to.id as RecipeId]; return !spot || spot === 'desk' ? 'office' : `process ${spot}`; }
function showMap(): void { const on = document.body.classList.toggle('map'); $('map').setAttribute('aria-expanded', String(on)); }
$('map').addEventListener('click', showMap);
const label = () => { $('feet').textContent = feet ? 'Always jump' : 'Go on foot'; }; label(); $('feet').addEventListener('click', () => { feet = !feet; heading = null; label(); try { localStorage.setItem('feet', feet ? 'yes' : 'no'); } catch { /* not saved */ } news(feet ? 'On foot. Walk with W, A, S and D.' : 'Every button now jumps straight there.'); });
function travel(place: Place, jump = false): void {
  if (launch.flying && place !== 'pad' && place !== 'space' && place !== 'moon' && !launch.result) return;
  if (space.busy && place !== 'space' && place !== 'moon') { news('It is still up there. See it through.', true); return; }
  const bar = place === 'lathe' || place === 'mill' ? 'loxFlange' : place === 'bench' ? 'computer' : null, no = bar && program.held(bar); if (bar && no) { news(no, true); if (/signed on/.test(no)) office.open('sign', bar); else office.open(program.state.office.mode === 'new' ? 'home' : (next(program.state).go as { page?: Page }).page ?? 'home'); return; }
  if (place === 'pad') STANDS.pad.at.copy(site.spot);
  if (place === 'process') STANDS.process.at.set(process.spot[0], 0, process.spot[1] + 0.9);
  if (place === 'rig' && !machines.rig) { machines.practice(); return; }
  if (place === 'rig') STANDS.rig.at.set(machines.spot[0], 0, machines.spot[1]);
  if (place === 'office') { const s = office.spot; STANDS.office.at.set(s.x, 0, s.z); STANDS.office.yaw = s.yaw; STANDS.office.look = office.page === 'walk' ? 0 : -0.05; STANDS.office.fov = office.page === 'walk' ? 66 : 58; office.place(); }
  if (place === 'eng') { const s = engineering.spot; STANDS.eng.at.set(s.x, 0, s.z); STANDS.eng.yaw = s.yaw; engineering.place(); }
  if (place === 'dev') { const s = developing.spot; STANDS.dev.at.set(s.x, 0, s.z); STANDS.dev.yaw = s.yaw; developing.place(); }
  if (place === 'inquiry') { const s = inquiry.spot; STANDS.inquiry.at.set(s.x, 0, s.z); STANDS.inquiry.yaw = s.yaw; inquiry.place(); }
  if (place === 'haul') { const s = haul.spot; STANDS.haul.at.set(s.x, 0, s.z); STANDS.haul.yaw = s.yaw; }
  if (place === 'stand') { const s = proving.spot; STANDS.stand.at.set(s.x, 0, s.z); STANDS.stand.fov = proving.outside ? 70 : 60; STANDS.stand.look = proving.outside ? -0.2 : -0.03; }
  if (place === 'moon') STANDS.moon.at.z = space.standAt;
  if (feet && !jump && far(place)) { aim(place); return; }
  heading = null; hands.releaseAll(); here = place; stand(place);
  settleIn(place);
}
// ---- the guide, and the path on a flat screen ----
const manual = new Manual(shop), wrist = new Wrist(shop, manual, () => manual.show('now')); shop.help = (id) => manual.show(id);
/** The page for what is in front of you. */
manual.here = () => {
  if (here === 'process') return process.torch.tig ? 'torch' : `part ${process.current}`; if (here === 'rig') return machines.rig ? `rig ${machines.kind}` : 'now'; if (here === 'joint') return 'wrench'; if (here === 'lathe' || here === 'mill' || here === 'bench' || here === 'inquiry' || here === 'pad') return here; if (here === 'space' || here === 'moon') return 'space';
  if (here === 'hangar' || here === 'haul') return 'fit'; if (here === 'eng') return `eng ${engineering.topic}`; if (here === 'dev') return `dev ${developing.step}`; if (here === 'stand') return proving.page === 'pid' || proving.outside ? 'pid' : 'stand';
  if (here === 'office') return office.page === 'sign' ? sheetFor({ place: 'part', id: office.job }, program.state) : sheetFor({ place: 'office', page: office.page }, program.state); return 'now';
};
board.onHow = (to) => manual.show(sheetFor(to, program.state));
/** On a flat screen the guide and the path sit at the side of the window: the same screens, only not in the world. */
let docked: 'guide' | 'way' | null = null;
function dock(what: typeof docked): void { docked = what; const box = $('dock'); box.replaceChildren(); box.hidden = !what; box.classList.toggle('wide', what === 'way'); if (what) box.append((what === 'guide' ? manual : board).panel.canvas); for (const id of ['guide', 'way']) $(id).setAttribute('aria-pressed', String(id === what)); }
manual.onShow = (open) => { if (renderer.xr.isPresenting) return; if (open) dock('guide'); else if (docked === 'guide') dock(null); };
$('guide').addEventListener('click', () => manual.toggle()); $('way').addEventListener('click', () => { if (docked === 'way') { dock(null); return; } if (manual.open) manual.hide(); board.view = 'path'; dock('way'); });
$('step').addEventListener('click', () => { if (docked === 'way') dock(null); board.onNext(); });
$('dock').addEventListener('click', (e) => { const c = e.target; if (!(c instanceof HTMLCanvasElement)) return; const r = c.getBoundingClientRect(), was = here, going = heading, by = docked === 'guide' ? manual.panel : board.panel; by.press(new THREE.Vector2((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height)); if (docked === 'way' && (here !== was || heading !== going)) dock(null); });
$('dock').addEventListener('wheel', (e) => { if (docked === 'guide') manual.leaf(Math.sign(e.deltaY)); e.stopPropagation(); }, { passive: true });
// Before anyone else hears the key: while you type a word to look up, nothing else moves.
addEventListener('keydown', (e) => { if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return; if (manual.key(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); return; } if (e.key === 'Escape' && docked) { if (docked === 'guide') manual.hide(); else dock(null); } else if (e.code === 'KeyH' && !e.repeat) manual.toggle(); }, { capture: true });
let told = '';
function todo(): void { const p = path(program.state), m = p.chapters[p.chapter].marks[p.mark], say = `${m.name}|${p.text}`; if (say === told) return; told = say; $('step-name').textContent = `Next: ${m.name}`; $('step-text').textContent = p.text; $('step').title = p.text; }
board.onMake = (id) => work(id);
board.onRollOut = () => { const no = program.held('flight'); if (no) { news(no, true); office.open('ready'); } else if (program.grounded) news(program.grounded, true); else if (program.rollOut()) { site.rollOut(); travel('pad'); news('Rolling out.'); } };
board.onNewRocket = () => { if (sure !== 'new') { sure = 'new'; news('Press it again to scrap this rocket and start over. What the crew has learned, they keep.', true); setTimeout(() => { sure = ''; }, 4000); return; } sure = ''; program.restart(seed()); machines.forget(); haul.forget(); proving.forget(); engineering.forget(); developing.forget(); lathe.lathe.reset(); mill.fresh(); bench.board.reset(); save(store, program.state); news('A clean hangar. What first?'); };
let sure = '';

// ---- orders, typed or spoken ----
function command(text: string): void {
  if (!text.trim()) return;
  if (program.state.onPad) { news('The crew has nothing to build while a rocket is on the pad.'); return; }
  const c = parseCommand(text, program.state.robots, program.state.robots.filter((r) => !r.job).map((r) => r.id));
  if (!c) { news(`I did not catch an order in “${text}”. Try “Ada, work on structures”.`, true); return; }
  for (const id of c.robots) program.order(id, c.order);
  const who = c.robots.map((id) => program.state.robots.find((r) => r.id === id)!.name).join(' and ');
  news(c.order ? `${who}: on it. ${orderName(c.order)[0].toUpperCase()}${orderName(c.order).slice(1)}.` : `${who}: stopping.`);
}
$<HTMLFormElement>('say').addEventListener('submit', (e) => { e.preventDefault(); const i = $<HTMLInputElement>('words'); command(i.value); i.value = ''; });
interface Listener { lang: string; start(): void; onresult: (e: { results: { transcript: string }[][] }) => void; onend: () => void; onerror: (e: { error: string }) => void }
const w = window as unknown as Record<string, (new () => Listener) | undefined>, Speech = w.SpeechRecognition ?? w.webkitSpeechRecognition;
if (Speech) {
  // The browser does the listening, and may send the sound to its maker to be written out. Only while the button is lit.
  board.onTalk = () => {
    if (board.listening) return;
    const l = new Speech(); l.lang = 'en-US'; board.listening = true;
    l.onresult = (e) => command(e.results[0][0].transcript); l.onend = () => { board.listening = false; }; l.onerror = (e) => { board.listening = false; news(`This browser could not listen (${e.error}). Use the buttons.`, true); };
    try { l.start(); } catch { board.listening = false; }
  };
  $('talk').hidden = false; $('talk').addEventListener('click', () => board.onTalk?.());
}

// ---- flat screen and headset controls ----
document.querySelectorAll<HTMLButtonElement>('nav button').forEach((b) => b.addEventListener('click', () => { if (b.id === 'feet') return; if (b.dataset.place) travel(b.dataset.place as Place, true); else camera.rotation.set(-0.05, camera.rotation.y > 0.4 ? 0 : here === 'joint' ? 1.1 : 0.92, 0); }));
addEventListener('keydown', (e) => { if (here === 'office' && !(e.target instanceof HTMLInputElement) && !e.ctrlKey && !e.metaKey && office.key(e.key)) e.preventDefault(); if (here === 'dev' && !(e.target instanceof HTMLInputElement) && !e.ctrlKey && !e.metaKey && developing.key(e.key)) e.preventDefault(); if (here === 'eng' && !(e.target instanceof HTMLInputElement) && !e.ctrlKey && !e.metaKey && engineering.key(e.key)) e.preventDefault(); if (here === 'stand' && !(e.target instanceof HTMLInputElement) && !e.ctrlKey && !e.metaKey && proving.key(e.key)) e.preventDefault(); });
addEventListener('keydown', (e) => { if (e.code === 'Space' && e.target === document.body) { bench.feeding = process.torch.dipping = true; e.preventDefault(); } if (here === 'process' && (e.code === 'Minus' || e.code === 'Equal')) process.torch.press(e.code === 'Equal' ? 0.1 : -0.1); });
addEventListener('keyup', (e) => { if (e.code === 'Space') bench.feeding = process.torch.dipping = false; });
const KEYS: Record<string, [string, number][]> = { KeyW: [['go', 1]], KeyS: [['go', -1]], KeyA: [['steer', -1]], KeyD: [['steer', 1]], ArrowUp: [['away', 1]], ArrowDown: [['away', -1]], ArrowLeft: [['along', -1]], ArrowRight: [['along', 1]], KeyR: [['raise', 1], ['up', 1]], KeyF: [['raise', -1], ['up', -1]] };
const letGo = () => { for (const k of [haul.keys, hoist.keys]) for (const n of Object.keys(k)) k[n] = 0; };
for (const [type, on] of [['keydown', 1], ['keyup', 0]] as const) addEventListener(type, (e) => { if (on && (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey)) return; for (const [name, way] of KEYS[e.code] ?? []) for (const k of [haul.keys, hoist.keys]) if (name in k) k[name] = on * way; });
for (const type of ['keydown', 'keyup'] as const) addEventListener(type, (e) => { if (type === 'keydown' && (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey)) return; if (type === 'keydown') held.add(e.code); else held.delete(e.code); if (type === 'keydown' && !e.repeat && e.code === 'KeyE') stepOff(); if (type === 'keydown' && !e.repeat && e.code === 'KeyM') showMap(); });
addEventListener('blur', () => { held.clear(); letGo(); bench.feeding = false; hands.releaseAll(); });
/** Roll the wheel over a control to turn it one mark at a time. */
let rolled = 0;
function notch(e: WheelEvent): boolean { const by = hands.over()?.userData.nudge as ((n: number) => void) | undefined; if (!by) return false; const far = e.deltaY || e.deltaX; rolled -= e.deltaMode ? far * 33 : far; const n = Math.trunc(rolled / 40); if (n) { rolled -= n * 40; by(Math.sign(n) * Math.min(3, Math.abs(n)) * (e.shiftKey ? 0.2 : 1)); } return true; }
renderer.domElement.addEventListener('wheel', (e) => { if (notch(e)) return; const lens_ = here === 'rig' && machines.rig ? machines.loupe : here === 'lathe' ? lathe.loupe : here === 'mill' ? mill.loupe : null; if (lens_?.on) { lens_.zoom(Math.exp(-e.deltaY * 0.0012)); return; } if (hands.reach(e.deltaY) || (here === 'process' && process.torch.press(-e.deltaY * 0.001))) return; camera.fov = Math.max(12, Math.min(80, camera.fov + e.deltaY * 0.03)); camera.updateProjectionMatrix(); }, { passive: true });
const lens = new Lens(renderer, scene, camera), full = ultra ? new Full(renderer) : null, draw = (dt = 0.016) => { if (full && lens.level) return whole(dt); if (renderer.xr.isPresenting || !lens.level) renderer.render(rig.parent as THREE.Scene, camera); else lens.render(rig.parent as THREE.Scene, camera); };
const fit = () => { const { clientWidth: w, clientHeight: h } = $('view'); renderer.setSize(w, h); lens.size(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
/** The full picture, once for a screen or once for each eye. */
function whole(dt: number): void {
  const world = rig.parent as THREE.Scene, { xr } = renderer, inside = world === scene && here !== 'pad'; if (inside && rays) { const p = eye(); rays.again(scene, p.x, p.z, dt); } full!.wet = inside; const away_ = here === 'space' || here === 'moon'; full!.outside = away_ ? 2 : here === 'pad' || here === 'stand' ? 1 : 0; if (here === 'pad') { full!.glow.set(0.2, 0.2, 0.2); full!.sunny.set(0.914, 0.181, -0.361); } else { full!.glow.set(0.055, 0.055, 0.07); full!.sunny.set(-0.798, 0.075, -0.598); } full!.range.set(away_ ? 0.3 : 0.7, away_ ? 0.95 : 4.5); if (inside && lens.level < 2) full!.wet = false; const stop = meter(dt);
  if (!xr.isPresenting) { camera.updateWorldMatrix(true, false); const s = renderer.getDrawingBufferSize(new THREE.Vector2()); full!.draw(world, camera, 0, Math.round(s.x * scale), Math.round(s.y * scale), null, null, dt); stop(); return; }
  const to = renderer.getRenderTarget() as THREE.WebGLRenderTarget; xr.updateCamera(camera); const two = xr.getCamera().cameras as (THREE.PerspectiveCamera & { viewport: THREE.Vector4 })[]; xr.enabled = false;
  two.forEach((c, i) => full!.draw(world, c, i, Math.round(c.viewport.z * scale), Math.round(c.viewport.w * scale), to, c.viewport, dt, false)); xr.enabled = true; renderer.setRenderTarget(to); stop();
}
/** Time what the card does. Some browsers will not say; then all there is to go on is late frames. */
const watchmaker = ultra ? renderer.getContext().getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null : null, asked_: WebGLQuery[] = []; let sum = 0, count = 0, slowest = 0;
function meter(dt: number): () => void {
  const gl = renderer.getContext() as WebGL2RenderingContext, xr = renderer.xr, had = xr.isPresenting ? 1000 / ((xr.getSession() as { frameRate?: number } | null)?.frameRate || 72) : 1000 / 60;
  if (watchmaker) { while (asked_.length && gl.getQueryParameter(asked_[0], gl.QUERY_RESULT_AVAILABLE)) { const q = asked_.shift()!; if (!gl.getParameter(watchmaker.GPU_DISJOINT_EXT)) { sum += gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; count++; } gl.deleteQuery(q); } }
  else if (dt < 0.25) { sum += dt * 1000 > had * 1.35 ? dt * 1000 : had * 0.7; count++; }
  if (count >= 40) { const took = sum / count, to = pace(scale, took, had * 0.82); sum = count = 0; if (to !== scale) scale = to; else if (scale <= 0.55 && took > had) { if (++slowest === 3 && lens.level > 1) { lens.level = 1; glowLabel(); } else if (slowest === 9) news(`${chip} is struggling with this picture. Press "Picture" for the lighter one.`, true); } else slowest = 0; }
  if (!watchmaker || asked_.length > 6) return () => {}; const q = gl.createQuery()!; gl.beginQuery(watchmaker.TIME_ELAPSED_EXT, q); return () => { gl.endQuery(watchmaker.TIME_ELAPSED_EXT); asked_.push(q); };
}
/** How much of the headset's own sharpness is drawn. Goes down when the card falls behind, and back up when it has time to spare. */
let scale = 0.9;
// Anyone can pick another picture. Everything is built for one of them, so changing it starts the page again. The game is kept.
const glow = $('glow'); let old = false; try { old = store?.getItem('glow') === 'no'; } catch { /* nothing kept */ } if (picture === 'low' || (old && !ultra)) lens.level = 0; const glowLabel = () => { glow.textContent = `Picture: ${!lens.level ? PICTURES.low : lens.level < 2 ? `${PICTURES[picture]}, eased` : PICTURES[picture]}${ultra || /Adreno|unknown/.test(chip) ? '' : `, on ${chip}`}`; glow.title = `Drawn by ${chip}. Press to change.`; }; glowLabel();
glow.addEventListener('click', () => { const to = !lens.level ? 'ultra' : picture === 'ultra' ? 'high' : 'low'; try { store?.setItem('picture', to); store?.removeItem('glow'); } catch { /* not saved */ } save(store, program.state); const at = new URL(location.href); at.searchParams.delete('picture'); if (!store) at.searchParams.set('picture', to); location.href = at.href; if (at.href === location.href) location.reload(); });
new ResizeObserver(() => { if (!renderer.xr.isPresenting) fit(); }).observe($('view')); fit();
$('view').append(VRButton.createButton(renderer, { optionalFeatures: ['local-floor', 'hand-tracking'] }));
let settle = 0;
renderer.xr.addEventListener('sessionstart', () => { settle = 3; dock(null); manual.hide(); }); // head tracking needs a few frames before it can be trusted
renderer.xr.addEventListener('sessionend', () => { manual.hide(); fit(); stand(here); });
let snapped = false, clicked = false;
function sticks(dt: number): void {
  if (here === 'haul') letGo(); push.set(0, 0, 0);
  for (const s of hands.sources()) {
    const [, , x = 0, y = 0] = s.gamepad?.axes ?? [];
    if (s.handedness === 'left' && s.gamepad?.buttons[5]?.pressed) stepOff(); if (s.handedness === 'left') { const down = !!s.gamepad?.buttons[3]?.pressed; if (down && !clicked) manual.toggle(); clicked = down; }
    // Behind a machine the sticks drive it: left to roll and steer, right to raise.
    if (here === 'haul') { if (s.handedness === 'left') Object.assign(haul.keys, { go: Math.abs(y) > 0.15 ? -y : 0, steer: Math.abs(x) > 0.15 ? x : 0 }); else haul.keys.raise = Math.abs(y) > 0.3 ? -y : 0; continue; }
    if (s.handedness === 'left') push.set(Math.hypot(x, y) > 0.2 ? x : 0, Math.hypot(x, y) > 0.2 ? y : 0, s.gamepad?.buttons[4]?.pressed ? 1 : 0);
    if (s.handedness === 'right') {
      if (Math.abs(x) > 0.7 && !snapped) { snapped = true; const head = camera.getWorldPosition(v(0, 0, 0)), turn = (-Math.sign(x) * Math.PI) / 6; rig.position.sub(head).applyAxisAngle(v(0, 1, 0), turn).add(head); rig.rotation.y += turn; }
      if (Math.abs(x) < 0.3) snapped = false;
    }
  }
}

/** If a headset cannot keep up for a few seconds, drop the shadows and the fine surface detail, which cost the most. */
let slow = 0;
function watch(dt: number): void {
  if (full && lens.level) return; // the full picture keeps its own time
  if (!renderer.xr.isPresenting) {
    // On a screen: below 28 frames a second for three seconds, give up one thing. One long wait counts as a second at most.
    if (document.hidden || !fine.on) return; slow = Math.max(0, slow + (dt > 1 / 28 ? Math.min(1, dt) : -dt)); if (slow < 3) return; slow = 0;
    if (lens.level) { lens.level--; renderer.setPixelRatio(1); fit(); glowLabel(); } else plain(); return;
  }
  if (!renderer.shadowMap.enabled) return;
  slow = Math.max(0, slow + (dt > 1 / 60 ? dt : -dt));
  if (slow < 4) return;
  plain();
}
function plain(): void { Loupe.lean(); renderer.shadowMap.enabled = fine.on = false; for (const top of [scene, space.scene, ...proving.plain()]) top.traverse((o) => { if (o instanceof THREE.Mesh && o.material instanceof THREE.Material) o.material.needsUpdate = true; }); }

/** The driver goes where the machine goes. */
let was = { x: 0, z: 0, yaw: 0 };
function ride(): void {
  if (here !== 'haul' || !haul.drive) return; const s = haul.spot; if (Math.hypot(s.x - was.x, s.z - was.z) < 1e-6 && s.yaw === was.yaw) return;
  if (renderer.xr.isPresenting) { const turn = s.yaw - was.yaw; if (Math.hypot(s.x - was.x, s.z - was.z) < 1) { rig.position.sub(v(was.x, 0, was.z)).applyAxisAngle(v(0, 1, 0), turn).add(v(s.x, 0, s.z)); rig.rotation.y += turn; } } else { rig.position.set(s.x, 0, s.z); rig.rotation.y = s.yaw; }
  was = s; site.light('haul', s.x, s.z); board.place(v(-1.25, 1.5, -0.1).applyAxisAngle(v(0, 1, 0), s.yaw).add(v(s.x, 0, s.z)), s.yaw + 1.2);
}

const clock = new THREE.Clock(); let sinceSave = 0, sinceTodo = 1;
function frame(dt: number): void {
  if (settle && --settle === 0) { if (here === 'floor') put(eye().x, eye().z, rig.rotation.y); else stand(here); if (feet) news('Left stick walks, and hold X to run. Right stick turns. Click the left stick for the guide. The line on the floor leads to your next step.'); }
  if (renderer.xr.isPresenting) sticks(dt);
  stroll(dt);
  hands.update(dt); program.tick(dt);
  site.update(dt, launch.flying); site.facility.tick(dt, eye()); hoist.update(dt, here === 'hangar' && !program.state.onPad); machines.update(dt, here === 'rig'); haul.update(dt, here === 'haul'); office.update(here === 'office'); engineering.update(dt, here === 'eng'); developing.update(dt, here === 'dev'); inquiry.update(here === 'inquiry'); proving.update(dt, here === 'stand'); if (here !== 'stand' && here !== 'space' && here !== 'moon') specks.update(dt, camera); sound.update(); ride();
  // Stand in front of whatever is on the hook.
  if (here === 'hangar' && !program.state.onPad && Math.abs(hoist.standAt - shownX) > 0.01) { if (feet && Math.abs(hoist.standAt - shownX) > 1) aim('hangar'); else stand('hangar', hoist.standAt); }
  lathe.update(dt, here === 'lathe'); mill.update(dt, here === 'mill'); bench.update(dt, here === 'bench'); joint.update(here === 'joint'); process.update(dt, here === 'process'); space.update(dt, here === 'space' || here === 'moon' ? here : null); launch.update(dt, here === 'pad'); board.update(here); manual.follow(dt, camera, rig, renderer.xr.isPresenting); manual.update(); wrist.update(renderer.xr.isPresenting ? hands.side('left') : null); if ((sinceTodo += dt) > 0.4) { sinceTodo = 0; todo(); }
  if ((sinceSave += dt) > 2) { sinceSave = 0; save(store, program.state); }
}
addEventListener('pagehide', () => save(store, program.state));
$('wait').remove(); travel(program.state.onPad ? 'pad' : program.state.office.mode === 'new' ? 'office' : 'hangar', true);
renderer.setAnimationLoop(() => { const dt = clock.getDelta(); watch(dt); frame(Math.min(0.05, dt)); draw(dt); });

// For the browser test, and for poking at things from the console.
Object.assign(window, { shop: { manual, wrist, dock, at: shop.at, program, lathe, mill, bench, joint, process, machines, haul, office, engineering, developing, inquiry, proving, specks, hoist, site, launch, hands, board, space, camera, rig, renderer, ground, guide, zones, walk: (on: boolean) => { feet = on; }, travel, command, frame, plain, draw, lens, full, rays } });
