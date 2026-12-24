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
import { Launch } from './world/launch';
import { MillStation } from './world/mill-station';
import { measure, settleAll } from './world/occlude';
import { OfficeStation, type Page } from './world/office-station';
import { next, type Go } from './sim/office';
import { Specks } from './world/speck';
import { EngStation } from './world/eng-station';
import { StandStation } from './world/stand-station';
import type { TestId } from './sim/stand';
import { ProcessStation } from './world/process-station';
import { RigStation } from './world/rig-station';
import { SPOTS } from './sim/plan';
import { CRADLE, Site } from './world/site';
import { Space } from './world/space';
import { fine } from './world/surface';
import { Sound } from './world/sound';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let store: Storage | undefined; try { store = localStorage; } catch { /* play on unsaved */ }
const seed = () => Math.floor(Math.random() * 2 ** 31);
const saved = load(store), program = new Program(saved ?? seed()); if (!saved) program.state.office.mode = 'new';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.xr.enabled = true; renderer.xr.setFoveation(0.6);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
$('view').append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, 0.03, 7000), rig = new THREE.Group();
camera.rotation.order = 'YXZ'; rig.add(camera); scene.add(rig);

/** Where the player stands. `look`, `fov` and `back` only frame the view on a flat screen: tilt, zoom and a step back. */
interface Stand { at: THREE.Vector3; yaw: number; look: number; fov: number; back?: number }
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const STANDS: Record<Place, Stand> = {
  lathe: { at: v(SPOTS.lathe[0], 0, SPOTS.lathe[1] + 0.78), yaw: 0, look: -0.24, fov: 62, back: 0.42 },
  bench: { at: v(SPOTS.bench[0], 0, SPOTS.bench[1] + 0.62), yaw: 0, look: -0.35, fov: 64, back: 0.2 },
  joint: { at: v(CRADLE.x + part('loxFlange').at - 0.68, 0, 0), yaw: -Math.PI / 2, look: -0.1, fov: 50, back: 0.3 },
  mill: { at: v(SPOTS.mill[0] - 0.14, 0, SPOTS.mill[1] + 0.85), yaw: 0, look: -0.24, fov: 58, back: 0.28 },
  process: { at: v(0, 0, 0), yaw: 0, look: -0.1, fov: 62, back: 0.14 },
  rig: { at: v(0, 0, 0), yaw: 0, look: -0.12, fov: 64, back: 0.32 },
  haul: { at: v(0, 0, 0), yaw: 0, look: -0.22, fov: 70, back: 0.15 },
  office: { at: v(0, 0, 0), yaw: 0, look: -0.05, fov: 58, back: 0.12 },
  stand: { at: v(0, 0, 0), yaw: 0, look: -0.03, fov: 60, back: 0.16 },
  eng: { at: v(0, 0, 0), yaw: 0, look: -0.07, fov: 52, back: 0.12 },
  hangar: { at: v(0, 0, 5.4), yaw: 0, look: -0.05, fov: 72, back: 0.45 },
  pad: { at: v(74, 0, 34), yaw: Math.atan2(74 - 90, 34), look: 0.12, fov: 62 },
  space: { at: v(0, 0, 0.35), yaw: 0, look: -0.13, fov: 64, back: 0.42 },
  moon: { at: v(0, 0, 17), yaw: 0, look: 0.14, fov: 58 },
};
let here: Place = 'hangar', shownX = 0;

const hands = new Interaction(renderer, camera, rig, scene), sound = new Sound();
hands.onGesture = () => sound.start();
hands.onLook = (dx, dy) => { camera.rotation.y += dx * 0.0032; camera.rotation.x = Math.max(-1.3, Math.min(1.4, camera.rotation.x + dy * 0.0032)); };

const news = (text: string, bad = false) => { board.latest = { text, bad }; $('news').textContent = text; $('news').className = bad ? 'bad' : ''; };
const shop: Shop = { scene, camera, program, hands, sound, news, travel, at: () => here };
const site = new Site(scene, program, renderer), board = new CrewBoard(shop), hoist = new Hoist(shop);
const lathe = new LatheStation(shop), mill = new MillStation(shop), bench = new BenchStation(shop), joint = new JointStation(shop), machines = new RigStation(shop), process = new ProcessStation(shop, machines), haul = new HaulStation(shop), office = new OfficeStation(shop), engineering = new EngStation(shop);
const specks = new Specks(scene);
const proving = new StandStation(shop, renderer);
const launch = new Launch(shop, site, STANDS.pad.at, STANDS.pad.yaw);
const space = new Space(shop, scene.environment);
program.onNews = news; measure([site.facility.root, ...machines.still]); settleAll(scene);
/** Take the player to whatever comes next. */
function go(to: Go): void {
  if (to.place === 'stand') proving.open(to.test as TestId); else if (to.place === 'eng') engineering.open(to.topic); else if (to.place === 'office') office.open(to.page); else if (to.place === 'sign') office.open('sign', to.id); else if (to.place === 'part') work(to.id); else if (to.place === 'board') { board.show(to.id); travel('hangar'); camera.rotation.y = 0.75; } else travel(to.place);
}
/** Start on a part, if you may. */
function work(id: PartId): void {
  const no = program.held(id); if (no && /signed on/.test(no) && office.page !== 'sign') { news(no, true); office.open('sign', id); return; } if (no && !/signed on/.test(no)) { news(no, true); go(next(program.state).go); return; }
  if (id === 'computer') travel('bench'); else if (id === 'loxFlange') travel(program.state.turned ? 'mill' : 'lathe'); else { process.open(id as RecipeId); travel('process'); }
}
office.onGo = go; board.onNext = () => go(next(program.state).go); process.onHeld = (id) => { office.page = 'home'; work(id); };
hoist.onDrive = (id) => haul.fetch(id);
launch.onFollow = () => { travel('space'); space.follow(); };
space.onSettled = (how) => launch.settle(how);

function stand(place: Place, x = STANDS[place].at.x): void {
  const { at, yaw, look, fov, back = 0 } = STANDS[place];
  // The flight room and the Moon are a world of their own.
  const world = place === 'space' || place === 'moon' ? space.scene : place === 'stand' ? proving.yard.scene : scene; if (rig.parent !== world) { world.add(rig); hands.enter(world); }
  shownX = x; if (place === 'haul') was = haul.spot; site.light(place, x, at.z); rig.rotation.y = yaw; rig.position.set(x, 0, at.z);
  if (renderer.xr.isPresenting) {
    // Put the player's head, not the middle of their room, on the spot.
    const head = camera.position.clone().setY(0).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw); rig.position.sub(head);
  } else { camera.position.set(0, 1.6, back); camera.rotation.set(look, 0, 0); camera.fov = fov; camera.updateProjectionMatrix(); }
  const close = place === 'joint' || place === 'process', turn = place === 'office' || place === 'eng' ? 1.8 : place === 'rig' ? 1.35 : close ? 1.1 : 0.85, reach = place === 'office' || place === 'eng' ? v(-2.6, 1.5, 0.9) : place === 'rig' ? v(-1.75, 1.5, 0.35) : place === 'joint' ? v(-0.85, 1.45, -0.35) : close ? v(-1.4, 1.5, -0.2) : v(-1.05, 1.5, -0.8);
  board.place(reach.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(v(x, 0, at.z)), yaw + turn);
}
function travel(place: Place): void {
  if (launch.flying && place !== 'pad' && place !== 'space' && place !== 'moon' && !launch.result) return;
  if (space.busy && place !== 'space' && place !== 'moon') { news('It is still up there. See it through.', true); return; }
  const bar = place === 'lathe' || place === 'mill' ? 'loxFlange' : place === 'bench' ? 'computer' : null, no = bar && program.held(bar); if (bar && no) { news(no, true); if (/signed on/.test(no)) office.open('sign', bar); else office.open(program.state.office.mode === 'new' ? 'home' : (next(program.state).go as { page?: Page }).page ?? 'home'); return; }
  if (place === 'pad') STANDS.pad.at.copy(site.spot);
  if (place === 'process') STANDS.process.at.set(process.spot[0], 0, process.spot[1] + 0.9);
  if (place === 'rig') STANDS.rig.at.set(machines.spot[0], 0, machines.spot[1]);
  if (place === 'office') { const s = office.spot; STANDS.office.at.set(s.x, 0, s.z); STANDS.office.yaw = s.yaw; STANDS.office.look = office.page === 'walk' ? 0 : -0.05; STANDS.office.fov = office.page === 'walk' ? 66 : 58; office.place(); }
  if (place === 'eng') { const s = engineering.spot; STANDS.eng.at.set(s.x, 0, s.z); STANDS.eng.yaw = s.yaw; engineering.place(); }
  if (place === 'haul') { const s = haul.spot; STANDS.haul.at.set(s.x, 0, s.z); STANDS.haul.yaw = s.yaw; }
  if (place === 'stand') { const s = proving.spot; STANDS.stand.at.set(s.x, 0, s.z); STANDS.stand.fov = proving.outside ? 70 : 60; STANDS.stand.look = proving.outside ? -0.2 : -0.03; }
  if (place === 'moon') STANDS.moon.at.z = space.standAt;
  hands.releaseAll(); here = place; stand(place);
  document.querySelectorAll<HTMLButtonElement>('nav button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.place === place)));
  $('how').textContent = {
    lathe: 'Pick a cut, start the spindle, then drag the two handwheels round. Clockwise on the right wheel moves the tool in.',
    mill: 'Drag the two wheels to move the table. Drag the lever down to lower the quill. Roll the mouse wheel to look closer.',
    bench: 'Hold the mouse on a pin to heat it. When it glows, hold Space to feed solder.',
    joint: 'Drag the flange onto the pipe. Then drag the wrench handle clockwise on each bolt.',
    process: 'Pick a step, set it up, do it. Drag the part to turn it, Shift-drag to move it, roll the wheel to bring it closer.',
    office: 'The paperwork that keeps rockets whole. Press the buttons. In the design book, type numbers on the keyboard.',
    eng: 'The work that happens on paper. Press the buttons, type numbers on the keyboard, drag the part to turn it.',
    stand: 'Work out the loads, line up the valves, set the red lines, run it, then work out what it did. Type numbers on the keyboard.',
    rig: 'Read the card on the right. Drag a wheel round, push a lever up, press a switch. Watch the gauges on the left.',
    haul: 'W and S drive, A and D steer, R and F raise and lower. Lift it before you roll.',
    hangar: 'A and D move the crane along, W and S away and back, R and F up and down. The two wheels turn and level the load.',
    pad: 'Load it, count it down, launch it. The flight manual is on the screen.',
    space: 'Pick a customer, plan the trip, rehearse it. Drag the model to turn it.',
    moon: 'Stand clear.',
  }[place];
}
board.onMake = (id) => work(id);
board.onRollOut = () => { const no = program.held('flight'); if (no) { news(no, true); office.open('ready'); } else if (program.grounded) news(program.grounded, true); else if (program.rollOut()) { site.rollOut(); travel('pad'); news('Rolling out.'); } };
board.onNewRocket = () => { if (sure !== 'new') { sure = 'new'; news('Press it again to scrap this rocket and start over. What the crew has learned, they keep.', true); setTimeout(() => { sure = ''; }, 4000); return; } sure = ''; program.restart(seed()); machines.forget(); haul.forget(); proving.forget(); engineering.forget(); lathe.lathe.reset(); mill.fresh(); bench.board.reset(); save(store, program.state); news('A clean hangar. What first?'); };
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
document.querySelectorAll<HTMLButtonElement>('nav button').forEach((b) => b.addEventListener('click', () => { if (b.dataset.place) travel(b.dataset.place as Place); else camera.rotation.set(-0.05, camera.rotation.y > 0.4 ? 0 : here === 'joint' ? 1.1 : 0.92, 0); }));
addEventListener('keydown', (e) => { if (here === 'office' && !(e.target instanceof HTMLInputElement) && !e.ctrlKey && !e.metaKey && office.key(e.key)) e.preventDefault(); if (here === 'eng' && !(e.target instanceof HTMLInputElement) && !e.ctrlKey && !e.metaKey && engineering.key(e.key)) e.preventDefault(); if (here === 'stand' && !(e.target instanceof HTMLInputElement) && !e.ctrlKey && !e.metaKey && proving.key(e.key)) e.preventDefault(); });
addEventListener('keydown', (e) => { if (e.code === 'Space' && e.target === document.body) { bench.feeding = true; e.preventDefault(); } });
addEventListener('keyup', (e) => { if (e.code === 'Space') bench.feeding = false; });
const KEYS: Record<string, [string, number][]> = { KeyW: [['go', 1], ['away', 1]], KeyS: [['go', -1], ['away', -1]], KeyA: [['steer', -1], ['along', -1]], KeyD: [['steer', 1], ['along', 1]], KeyR: [['raise', 1], ['up', 1]], KeyF: [['raise', -1], ['up', -1]] };
const letGo = () => { for (const k of [haul.keys, hoist.keys]) for (const n of Object.keys(k)) k[n] = 0; };
for (const [type, on] of [['keydown', 1], ['keyup', 0]] as const) addEventListener(type, (e) => { if (on && (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey)) return; for (const [name, way] of KEYS[e.code] ?? []) for (const k of [haul.keys, hoist.keys]) if (name in k) k[name] = on * way; });
addEventListener('blur', () => { letGo(); bench.feeding = false; hands.releaseAll(); });
renderer.domElement.addEventListener('wheel', (e) => { if (hands.reach(e.deltaY)) return; camera.fov = Math.max(12, Math.min(80, camera.fov + e.deltaY * 0.03)); camera.updateProjectionMatrix(); }, { passive: true });
const fit = () => { const { clientWidth: w, clientHeight: h } = $('view'); renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
new ResizeObserver(() => { if (!renderer.xr.isPresenting) fit(); }).observe($('view')); fit();
$('view').append(VRButton.createButton(renderer, { optionalFeatures: ['local-floor', 'hand-tracking'] }));
let settle = 0;
renderer.xr.addEventListener('sessionstart', () => { settle = 3; }); // head tracking needs a few frames before it can be trusted
renderer.xr.addEventListener('sessionend', () => { fit(); stand(here); });
let snapped = false;
function sticks(dt: number): void {
  if (here === 'haul') letGo();
  for (const s of hands.sources()) {
    const [, , x = 0, y = 0] = s.gamepad?.axes ?? [];
    // Behind a machine the sticks drive it: left to roll and steer, right to raise.
    if (here === 'haul') { if (s.handedness === 'left') Object.assign(haul.keys, { go: Math.abs(y) > 0.15 ? -y : 0, steer: Math.abs(x) > 0.15 ? x : 0 }); else haul.keys.raise = Math.abs(y) > 0.3 ? -y : 0; continue; }
    if (s.handedness === 'left' && Math.hypot(x, y) > 0.2) { const yaw = new THREE.Euler().setFromQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y; rig.position.add(v(x, 0, y).applyAxisAngle(v(0, 1, 0), yaw).multiplyScalar(1.6 * dt)); }
    if (s.handedness === 'right') {
      if (Math.abs(x) > 0.7 && !snapped) { snapped = true; const head = camera.getWorldPosition(v(0, 0, 0)), turn = (-Math.sign(x) * Math.PI) / 6; rig.position.sub(head).applyAxisAngle(v(0, 1, 0), turn).add(head); rig.rotation.y += turn; }
      if (Math.abs(x) < 0.3) snapped = false;
    }
  }
}

/** If a headset cannot keep up for a few seconds, drop the shadows and the fine surface detail, which cost the most. */
let slow = 0;
function watch(dt: number): void {
  if (!renderer.xr.isPresenting || !renderer.shadowMap.enabled) return;
  slow = Math.max(0, slow + (dt > 1 / 60 ? dt : -dt));
  if (slow < 4) return;
  plain();
}
function plain(): void { renderer.shadowMap.enabled = fine.on = false; for (const top of [scene, space.scene, ...proving.plain()]) top.traverse((o) => { if (o instanceof THREE.Mesh && o.material instanceof THREE.Material) o.material.needsUpdate = true; }); }

/** The driver goes where the machine goes. */
let was = { x: 0, z: 0, yaw: 0 };
function ride(): void {
  if (here !== 'haul' || !haul.drive) return; const s = haul.spot; if (Math.hypot(s.x - was.x, s.z - was.z) < 1e-6 && s.yaw === was.yaw) return;
  if (renderer.xr.isPresenting) { const turn = s.yaw - was.yaw; if (Math.hypot(s.x - was.x, s.z - was.z) < 1) { rig.position.sub(v(was.x, 0, was.z)).applyAxisAngle(v(0, 1, 0), turn).add(v(s.x, 0, s.z)); rig.rotation.y += turn; } } else { rig.position.set(s.x, 0, s.z); rig.rotation.y = s.yaw; }
  was = s; site.light('haul', s.x, s.z); board.place(v(-1.25, 1.5, -0.1).applyAxisAngle(v(0, 1, 0), s.yaw).add(v(s.x, 0, s.z)), s.yaw + 1.2);
}

const clock = new THREE.Clock(); let sinceSave = 0;
function frame(dt: number): void {
  if (settle && --settle === 0) stand(here);
  if (renderer.xr.isPresenting) sticks(dt);
  hands.update(dt); program.tick(dt);
  site.update(dt, launch.flying); hoist.update(dt, here === 'hangar' && !program.state.onPad); machines.update(dt, here === 'rig'); haul.update(dt, here === 'haul'); office.update(here === 'office'); engineering.update(dt, here === 'eng'); proving.update(dt, here === 'stand'); if (here !== 'stand' && here !== 'space' && here !== 'moon') specks.update(dt, camera); sound.update(); ride();
  // Stand in front of whatever is on the hook.
  if (here === 'hangar' && !program.state.onPad && Math.abs(hoist.standAt - shownX) > 0.01) stand('hangar', hoist.standAt);
  lathe.update(dt, here === 'lathe'); mill.update(dt, here === 'mill'); bench.update(dt, here === 'bench'); joint.update(here === 'joint'); process.update(dt, here === 'process'); space.update(dt, here === 'space' || here === 'moon' ? here : null); launch.update(dt, here === 'pad'); board.update(here);
  if ((sinceSave += dt) > 2) { sinceSave = 0; save(store, program.state); }
}
addEventListener('pagehide', () => save(store, program.state));
travel(program.state.onPad ? 'pad' : program.state.office.mode === 'new' ? 'office' : 'hangar');
renderer.setAnimationLoop(() => { const dt = clock.getDelta(); watch(dt); frame(Math.min(0.05, dt)); renderer.render(rig.parent as THREE.Scene, camera); });

// For the browser test, and for poking at things from the console.
Object.assign(window, { shop: { at: shop.at, program, lathe, mill, bench, joint, process, machines, haul, office, engineering, proving, specks, hoist, site, launch, hands, board, space, camera, rig, renderer, travel, command, frame, plain } });
