import test from 'node:test';
import assert from 'node:assert/strict';
import { clue } from '../src/sim/clues';
import { jobs } from '../src/sim/inquiry';
import { modeOf } from '../src/sim/modes';
import { PARTS } from '../src/sim/catalog';
import { fly } from '../src/sim/flight';
import { Program, load, save } from '../src/sim/program';
import { FIRST, INTO_ENGINE, RECIPES } from '../src/sim/shop';
import { along } from '../src/sim/shop/way';
import { showMe } from '../src/sim/shop/known';
import { PAGE, pageFor } from '../src/sim/shop/look';
import { LIBRARY } from '../src/sim/shop/library';
import { start, type Hand, type RecipeId } from '../src/sim/shop/process';
import { GOLDEN, make, ORDER, STAR, teach, type Do } from './golden';

/** Hand-made parts, with every other part dead on. */
function rocket(p: Program): Program {
  for (const spec of PARTS) {
    if (p.get(spec.id).status === 'ready') continue;
    if (!p.state.work[spec.id as RecipeId]) p.submit(spec.id, Object.fromEntries(spec.features.map((f) => [f.id, f.max ? f.max / 2 : f.nominal])));
    p.accept(spec.id);
    if (spec.id === 's1Engines') p.get('s1Engines').faults = p.state.taught.s2Engine?.faults;
    if (spec.id === 's2Tank') p.get('s2Tank').faults = p.state.taught.s1Tank?.faults;
  }
  for (const { id } of PARTS) p.install(id);
  p.state.bolts.fill(100); return p;
}

test('careful work passes inspection, hides nothing and flies, whatever the luck', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const p = new Program(seed); teach(p);
    for (const id of ORDER) assert.deepEqual(p.get(id).faults, [], `seed ${seed} ${id}`);
    if (seed <= 5) { const f = fly(rocket(p).state); assert.ok(f.ok, `${f.cause} ${f.why}`); }
  }
});

/** One mistake, and what it does in the end. `scrap` means the shop finds out first. */
const wrong: [RecipeId, string, Do | null, RegExp][] = [
  ['downcomer', 'flange', ['flange', { blank: '321 bar stock' }], /slag/], ['downcomer', 'edges', ['edges', { brush: 'Carbon steel brush', wipe: 'Acetone' }], /iron/], ['downcomer', 'stock', ['stock', { metal: 'Ti-5Al-2.5Sn titanium' }], /cannot be welded/],
  ['downcomer', 'gloves', null, /bare hands/], ['downcomer', 'form', ['form', { metal: '321 stainless', how: 'Roll formed', wall: 0.011, folds: 12 }], /0\.010/], ['downcomer', 'liner', null, /ring/], ['downcomer', 'liner', ['liner', { how: 'Liner welded at both ends' }], /both ends/], ['downcomer', 'liner', ['liner', { how: 'Liner welded at the downstream end' }], /faced the flow/],
  ['downcomer', 'proof', ['proof', { fluid: 'De-ionized water', psi: 150, cycles: 5, min: 2 }], /180 psi/], ['downcomer', 'proof', ['proof', { fluid: 'Tap water', psi: 180, cycles: 5, min: 2 }], /tap water/], ['downcomer', 'brace', null, /bent too far/], ['downcomer', 'unbrace', null, /strongback was still on/],
  ['downcomer', 'insulate', null, /flashed/], ['downcomer', 'bubble', ['bubble', { at: 'At the top' }], /flashed/], ['downcomer', 'clean', null, /oxygen/], ['downcomer', 'clean', ['clean', { with: 'Filtered oxygen-grade solvent', rinse: 40 }], /chip/], ['downcomer', 'bag', null, /left open/], ['downcomer', 'bag', ['bag', { how: 'Rags in the openings' }], /Oil/],
  ['downcomer', 'join', ['join', { amps: 75 }, { cover: 1, pace: 6, steady: 1 }], /sagged/], ['downcomer', 'form', ['form', { metal: '321 stainless', how: 'Formed with water pressure', wall: 0.014, folds: 5 }], /had to move/], ['downcomer', 'trim', ['trim', { at: 0.1 }], /burst|pinhole/],
  ['design', 'inject', ['inject', { drop: 3 }], /5%/], ['design', 'quiet', ['quiet', { cavity: 20 }], /39 mm/], ['design', 'cool', ['cool', { count: 60, width: 1.5, depth: 3, wall: 1.2 }], /soft/],
  ['injector', 'manifold', ['manifold', { web: 0.05 }], /0\.100/], ['injector', 'deburr', ['deburr', { how: 'Polish only' }], /burr/], ['injector', 'ream', ['ream', { dia: 0.095, land: 0.2 }], /diameters long/], ['injector', 'ream', ['ream', { dia: 0.08, land: 0.45 }], /% of its design/],
  ['injector', 'entry', null, /% of its design/], ['injector', 'tip', ['tip', { angle: 12, recess: 0.15 }], /5°/], ['injector', 'tip', ['tip', { angle: 4, recess: 0.3 }], /too far back/], ['injector', 'prep', null, /wetting/], ['injector', 'load', ['load', { alloy: 'Nickel-gold', gap: 0.006, joint: 'Single' }], /never bonded/],
  ['injector', 'furnace', ['furnace', { air: 'Hydrogen', dew: -40, temp: 1800, hold: 10, swap: 500 }], /never bonded/], ['injector', 'bend', null, /off center/], ['injector', 'face', ['face', { fix: 'Braze it', holes: 'Spark erosion', slack: 0.02 }], /pores/], ['injector', 'face', ['face', { fix: 'Small spot welds', holes: 'Milling', slack: 0.02 }], /smeared/],
  ['chamber', 'liner', ['liner', { metal: '347 stainless' }], /melted/], ['chamber', 'deburr', null, /blocked/], ['chamber', 'fill', ['fill', { finish: 'Leave the wax proud' }], /came off/], ['chamber', 'silver', null, /came off/], ['chamber', 'gloves', null, /came off/], ['chamber', 'activate', ['activate', { how: 'Anodic clean in sulfuric acid', wait: 30 }], /came off/],
  ['chamber', 'plate', ['plate', { density: 90, hours: 36, nights: 'Keep it running' }], /brittle/], ['chamber', 'plate', ['plate', { density: 25, hours: 130, nights: 'Switch off and go home' }], /overnight/], ['chamber', 'melt', ['melt', { temp: 250, hours: 10, flush: 'Hot water' }], /blocked/], ['chamber', 'manifolds', ['manifolds', { how: 'Arc weld to the nickel' }], /joining cracked/], ['chamber', 'proof', null, /1920/],
];
const again: Hand = { cover: 1, pace: 0, steady: 1, map: [0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7] }, at = (p: number): Hand => ({ cover: 1, pace: p, steady: 0.9 });
wrong.push(
  ['s1Tank', 'plate', ['plate', { metal: '7075-T6 aluminum' }], /brittle when cold/], ['s1Tank', 'plate', ['plate', { metal: 'Ti-6Al-4V titanium' }], /weld tool broke/], ['s1Tank', 'domes', ['domes', { how: 'Spin it hot and leave it' }], /never got its strength/],
  ['s1Tank', 'edges', null, /./], ['s1Tank', 'fit', ['fit', {}, { cover: 1, pace: 0, steady: 1, turn: 900 }], /out of line/], ['s1Tank', 'weld', ['weld', { rpm: 300, gap: 0.02 }, at(5)], /weld|flaw/], ['s1Tank', 'weld', ['weld', { rpm: 800, gap: -0.004 }, at(5)], /Too many turns|anvil|weld/], ['s1Tank', 'exit', null, /weld/], ['s1Tank', 'baffles', null, /slosh/], ['s1Tank', 'baffles', ['baffles', { rings: 14 }], /full of rings/],
  ['s1Tank', 'vortex', null, /whirlpool/], ['s1Tank', 'proof', ['proof', { fluid: 'De-ionized water with inhibitor', psi: 45, min: 5 }], /never proven/], ['s1Tank', 'proof', ['proof', { fluid: 'De-ionized water with inhibitor', psi: 90, min: 5 }], /adds 14 psi/], ['s1Tank', 'coat', null, /Salt air/], ['s1Tank', 'foam', null, /ice/], ['s1Tank', 'foam', ['foam', { mm: 20, humid: 80 }], /damp air/], ['s1Tank', 'dry', null, /froze/],
  ['fuelLine', 'tube', ['tube', { metal: '4130 steel', wall: 0.05 }], /brittle/], ['fuelLine', 'tube', ['tube', { metal: 'PEX plastic', wall: 0.05 }], /cannot be welded/], ['fuelLine', 'flex', ['flex', { how: 'Rubber hose', cold: 0.1 }], /hard as glass/], ['fuelLine', 'flex', ['flex', { how: 'Rigid', cold: 0 }], /nowhere to go/], ['fuelLine', 'manifold', ['manifold', { how: 'Straight row, tapped along one side' }], /last engine/], ['fuelLine', 'screen', ['screen', { kind: 'Sintered metal plug', mesh: 0.01 }], /pores/],
  ['fuelLine', 'bend', ['bend', { radius: 1, fill: 'Mandrel' }], /bends cost/], ['fuelLine', 'clamps', ['clamps', { gap: 30 }], /35/], ['fuelLine', 'route', ['route', { gap: 0.5, foam: 'Foam' }], /too close/], ['fuelLine', 'bond', null, /charged the pipe/], ['fuelLine', 'proof', null, /never proven/], ['fuelLine', 'flush', null, /Grit/],
  ['press', 'liner', ['liner', { metal: 'Titanium', wrap: 'Carbon fiber' }], /Titanium lights/], ['press', 'wind', ['wind', { tension: 8, layers: 4 }, at(6)], /burst|psi/], ['press', 'proof', ['proof', { fluid: 'Water', psi: 6500 }], /broken a good part/], ['press', 'regulator', ['regulator', {}, { cover: 1, pace: 0, steady: 1, turn: 360 }], /dipped/], ['press', 'relief', ['relief', { open: 45 }], /never shut/], ['press', 'relief', ['relief', { open: 60 }], /only good for/],
  ['press', 'filter', ['filter', { kind: 'Sintered metal' }], /blocked the control gas/], ['press', 'start', null, /opened straight/], ['press', 'valve', ['valve', { how: 'Two in line' }], /stuck shut/], ['press', 'check', ['check', { how: 'One shared line' }], /shared line/], ['press', 'diffuser', null, /gas shrank/], ['press', 'gas', ['gas', { grade: 'Welding grade' }], /snow/],
  ['pump', 'shaft', ['shaft', { metal: 'Inconel 718', dia: 20 }], /seized/], ['pump', 'bearing', ['bearing', { cage: 'Glass and Teflon', balls: 'Grade 10', preload: 45, wash: 'Oxygen-grade solvent, then dry nitrogen' }], /whirl|whipped/], ['pump', 'shaft', ['shaft', { metal: 'Inconel 718', dia: 32 }], /1\.2/], ['pump', 'shaft', ['shaft', { metal: 'Titanium', dia: 26 }], /Titanium/], ['pump', 'wheel', ['wheel', { metal: '347 stainless', tip: 0.005, root: 0.03 }], /cannot take/], ['pump', 'wheel', ['wheel', { metal: 'Inconel 718', tip: 0.02, root: 0.03 }], /one percent/], ['pump', 'spin', null, /never spun/], ['pump', 'spin', ['spin', { rpm: 75000, state: 'All drilled first' }], /burst in the spin pit/],
  ['pump', 'balance', null, /imbalance|housing/], ['pump', 'shrink', ['shrink', { fit: 0.0025, heat: 150 }], /seized/], ['pump', 'shrink', ['shrink', { fit: 0.0005, heat: 200 }], /fretted/], ['pump', 'bearing', ['bearing', { cage: 'Brass', balls: 'Grade 10', preload: 100, wash: 'Oxygen-grade solvent, then dry nitrogen' }], /chips/], ['pump', 'bearing', ['bearing', { cage: 'Glass and Teflon', balls: 'Grade 10', preload: 100, wash: 'Mineral spirits' }], /oil in a bearing/],
  ['pump', 'lap', null, /light bands/], ['pump', 'seal', ['seal', { how: 'Two carbon seals', back: 'Holes to its back face' }], /met on the shaft/], ['pump', 'seal', ['seal', { how: 'Two seals, helium fed between, drained both sides', back: 'Solid' }], /H-1/], ['pump', 'liner', ['liner', { metal: 'Stainless steel', clear: 0.008 }], /Kel-F/], ['pump', 'close', ['close', {}, again], /round the circle/], ['pump', 'lock', ['lock', { how: 'Lockwire' }], /never puts it inside/], ['pump', 'cold', ['cold', { chill: 2, rpm: 45000, secs: 30 }], /ran dry/], ['pump', 'cold', ['cold', { chill: 15, rpm: 45000, secs: 300 }], /wears/],
  ['valves', 'body', ['body', { metal: 'Ti-6Al-4V' }], /titanium body/], ['valves', 'burrs', null, /burr/], ['valves', 'vent', null, /no way out/], ['valves', 'seal', ['seal', { kind: 'Kel-F', squeeze: 0.002, spring: 'None' }], /leaked/], ['valves', 'seal', ['seal', { kind: 'Buna-N rubber', squeeze: 0.009, spring: 'Spring behind the seal' }], /glass/], ['valves', 'lube', ['lube', { with: 'Silicone grease' }], /is fuel/], ['valves', 'build', ['build', { fail: 'Pushes it open', push: 'Guide sleeve over the port edges' }], /power goes/], ['valves', 'cycle', null, /hardly been moved/], ['valves', 'switch', ['switch', { how: 'The command' }], /something else/],
  ['gasgen', 'body', ['body', { metal: '321 stainless', mix: 7 }], /strength left/], ['gasgen', 'body', ['body', { metal: 'Hastelloy X', mix: 2 }], /not finished mixing/], ['gasgen', 'mr', ['mr', { mr: 0.6 }], /1050/], ['gasgen', 'spark', ['spark', { kind: 'One-shot powder charge' }], /lights once/], ['gasgen', 'pot', ['pot', { how: 'Vented' }], /thin air/], ['gasgen', 'duct', ['duct', { how: 'Straight tube', seal: 'Pressure-assisted metal seal' }], /0\.09/], ['gasgen', 'swab', null, /Soot/], ['gasgen', 'bolt', ['bolt', {}, again], /round the circle/],
  ['tvc', 'gear', ['gear', { ratio: 40 }], /1\.5/], ['tvc', 'gear', ['gear', { ratio: 300 }], /° a second/], ['tvc', 'null', ['null', {}, { cover: 1, pace: 0, steady: 1, turn: 2000 }], /off center/], ['tvc', 'gain', ['gain', { gain: 50 }], /hunting/], ['tvc', 'gain', ['gain', { gain: 5 }], /ms to answer/], ['tvc', 'mount', ['mount', { lock: 'Thread locker' }, STAR], /shook loose/], ['tvc', 'life', null, /hardly moved/], ['tvc', 'stops', ['stops', { deg: 3 }], /hit the stops/], ['tvc', 'bearing', ['bearing', { metal: '17-4 stainless', liner: 'Bare metal, greased' }], /Grease|1\.5/],
  ['interstage', 'skin', ['skin', { kind: 'Plain sheet', metal: '7075-T6 aluminum' }], /empty can/], ['interstage', 'joint', ['joint', { kind: 'Clamp band', catch: 'Let them go' }], /restrain/], ['interstage', 'fire', ['fire', { how: 'Two, on one wire', safe: 'Shorted by a safing plug' }], /one wire/], ['interstage', 'fire', ['fire', { how: 'Two, on separate wires', safe: 'Live' }], /no safing plug/], ['interstage', 'shock', null, /Apollo/],  ['interstage', 'vents', ['vents', { count: 12, where: 'Just behind the step in the skin' }], /shock wave/], ['interstage', 'fresh', null, /already been fired/], ['interstage', 'safing', null, /still in/],
  ['harness', 'wire', ['wire', { awg: 18, skin: 'Crosslinked fluoropolymer' }], /reached the far end/], ['harness', 'wire', ['wire', { awg: 12, skin: 'PVC' }], /cracked in the cold/], ['harness', 'crimp', ['crimp', { die: '16', extra: 'Nothing else' }], /held/], ['harness', 'crimp', ['crimp', { die: '12', extra: 'A drop of solder to be safe' }], /stiff spot/], ['harness', 'shield', ['shield', { how: 'Both ends' }], /loop/], ['harness', 'battery', ['battery', { kind: 'Lithium-ion, 3.6 V a cell', cells: 14, ah: 10 }], /made for 28/], ['harness', 'battery', ['battery', { kind: 'Lithium-ion, 3.6 V a cell', cells: 8, ah: 4 }], /not enough/], ['harness', 'charge', null, /Nobody charged/], ['harness', 'ftsbox', ['ftsbox', { how: 'Two, both on the main battery', ant: 'Two, on opposite sides' }], /do not wait/], ['harness', 'covers', null, /inert/],
  ['gnc', 'gyros', ['gyros', { kind: 'Fiber optic', count: 2 }], /no third/], ['gnc', 'mount', ['mount', { way: 'Toward the engines', fit: 'Tap it down', soft: 'Damped rubber mounts' }], /upside down/], ['gnc', 'still', null, /drifted/], ['gnc', 'notch', ['notch', { hz: 9 }], /ringing/], ['gnc', 'gains', ['gains', { kp: 0.2, kd: 1 }], /hold it up/], ['gnc', 'gains', ['gains', { kp: 0.6, kd: 1 }], /leaned/], ['gnc', 'gains', ['gains', { kp: 1.2, kd: 3 }], /noise/], ['gnc', 'units', ['units', { units: 'Whatever each team uses' }], /newtons/], ['gnc', 'word', ['word', { bits: 16, per: 10 }], /16 bits/], ['gnc', 'word', ['word', { bits: 24, per: 1 }], /steps of 1/], ['interstage', 'shock', ['shock', { hz: 25 }], /engines shake/], ['interstage', 'shock', ['shock', { hz: 200 }], /Apollo/], ['gnc', 'stage', ['stage', { on: 'By the clock' }], /clock/], ['gnc', 'vote', ['vote', { how: 'Average them' }], /believed it/],
  ['fairing', 'skin', ['skin', { kind: 'Carbon and epoxy', plies: 1 }], /stiffness/], ['fairing', 'skin', ['skin', { kind: 'Carbon and epoxy', plies: 10 }], /weighed|stiffness/], ['fairing', 'core', ['core', { kind: 'Aluminum honeycomb, solid walls', mm: 25 }], /core cells/], ['fairing', 'glass', null, /corroded/], ['fairing', 'thaw', ['thaw', { hours: 2, out: 2 }], /never bonded/], ['fairing', 'bag', null, /never bonded/], ['fairing', 'cure', ['cure', { temp: 270, psi: 90, ramp: 4 }], /crushed/], ['fairing', 'cork', null, /180/], ['fairing', 'vents', ['vents', { count: 10, where: 'At the shoulder', flap: 'Filter' }], /shoulder/], ['fairing', 'quiet', null, /cracked its solar/], ['fairing', 'latch', ['latch', { kind: 'Pneumatic, one supply', push: 4 }], /gas supply/], ['fairing', 'open', null, /cable/],
);
const put = (...map: number[]): Hand => ({ cover: 1, pace: 0, steady: 1, turn: 0, map });
wrong.push(
  ['valves', 'stack', ['stack', {}, put(1, -2, -3, 4)], /upside down/], ['valves', 'stack', ['stack', {}, put(-1, -2, 3, 4)], /upside down/], ['valves', 'stack', ['stack', {}, put(-1, 2, -3, 4)], /back to front/],
  ['pump', 'stack', ['stack', {}, put(1, 2, 3, 4, 5, 6)], /face away/], ['pump', 'stack', ['stack', {}, put(-1, 2, 3, -4, 5, 6)], /face away/], ['pump', 'stack', ['stack', {}, put(-1, 2, 4, 5, 6)], /skidded/], ['pump', 'stack', ['stack', {}, put(-1, 2, 3, 4, -5, 6)], /polished face/], ['pump', 'stack', ['stack', {}, put(6, -1, 2, 3, 4, 5)], /in pieces/],
  ['fuelLine', 'bend', ['bend', { radius: 3, fill: 'Mandrel' }, { ...put(), turn: 90 }], /spring it into place/], ['fuelLine', 'bend', ['bend', { radius: 3, fill: 'Mandrel' }, { ...put(), turn: 110 }], /not 90/],
);
wrong.push(
  ['s1Tank', 'bulkhead', ['bulkhead', {}, put(1)], /90\.7 K/], ['s1Tank', 'bulkhead', ['bulkhead', {}, put(1, 2, 3, 5)], /never took/], ['s1Tank', 'evac', null, /froze solid/], ['s1Tank', 'evac', ['evac', {}, { ...put(), got: { torr: 0.3, water: 0.7, shut: 0, rise: 0 } }], /froze solid/], ['s1Tank', 'knock', ['knock', {}, put()], /not glued down/], ['s1Tank', 'bond', ['bond', { bag: 0, temp: 350, hours: 2 }], /never took/],
  ['valves', 'build', ['build', { fail: 'Pushes it shut', push: 'Guide sleeve over the port edges' }, { ...put(), got: { depth: 14.1, rolled: true, dented: false } }], /rolled on the way in/], ['valves', 'build', ['build', { fail: 'Pushes it shut', push: 'Guide sleeve over the port edges' }, { ...put(), got: { depth: 14.7, rolled: false, dented: true } }], /dented its seat/],
  ['tvc', 'joint', ['joint', {}, put(1, 2, 3, 4)], /thin rim/], ['tvc', 'joint', ['joint', {}, put(-1, 2, -3, 4)], /thin rim/], ['tvc', 'mount', ['mount', { lock: 'Safety wire' }, { ...put(), got: { even: false } }], /never shared the load/],
  ['interstage', 'springs', ['springs', { squeeze: 60 }, put(-1, -1, 0, -1, -1, 1, 2, -1)], /m\/s/], ['interstage', 'springs', ['springs', { squeeze: 60 }, put(0, 1, 2, 3, 4, 5, 6, -1)], /did not match/],
);
test('pieces that cannot physically go together stop the next step', () => {
  const p = new Program(4), stack = (id: RecipeId, next: string, ...maps: number[][]) => { for (const m of maps) { p.step(id, 'stack', {}, put(...m)); assert.ok(RECIPES[id].ops.find((o) => o.id === next)!.blocked!(p.state.work[id]!.n), `${id} ${m}`); } };
  p.step('valves', 'body', { metal: '347 stainless' }); p.step('valves', 'ball', { grit: 3 }, { cover: 1, pace: 0, steady: 1 }); p.step('valves', 'seal', { kind: 'Kel-F', squeeze: 0.009, spring: 'Spring behind the seal' });
  stack('valves', 'build', [-1, -2, -3], [-1, -3, -2, 4], [4, -1, -2, -3]); p.step('valves', 'stack', {}, put(-1, -2, -3, 4)); assert.ok(!RECIPES.valves.ops.find((o) => o.id === 'build')!.blocked!(p.state.work.valves!.n));
  for (const n of ORDER.filter((n) => FIRST.s2Engine!.includes(n) || n === 'design')) { if (n === 'valves') p.scrap(n); make(p, n); p.accept(n); }
  stack('s2Engine', 'join', [1, 2, -3], [-1, 2, 3], [3, 2, 1], [1, 2]);
});
test('a bend can be crept up on: bend, measure, bend a little more', () => {
  for (let seed = 1; seed < 12; seed++) {
    const p = new Program(seed); p.step('fuelLine', 'tube', { metal: '321 stainless', wall: 0.05 });
    const n = () => p.state.work.fuelLine!.n, pull = (turn: number) => p.step('fuelLine', 'bend', { radius: 3, fill: 'Mandrel' }, { ...put(), turn });
    let lever = 88; for (let i = 0; i < 6 && Number(n().angle ?? 0) < 89.5; i++) { pull(lever); lever += 90 - Number(n().angle); } const got = Number(n().angle); assert.ok(Math.abs(got - 90) < 1, `${got}`); pull(40); assert.equal(n().angle, got);
  }
});
for (const [id, step, swap, why] of wrong) test(`${id}: ${step} ${swap ? JSON.stringify(swap[1]) : 'skipped'}`, () => {
  const p = new Program(4);
  for (const n of [...(FIRST[id] ?? [])]) { assert.equal(make(p, n), null); p.accept(n); }
  const no = make(p, id, { [step]: swap });
  if (no) { assert.match(no, why); return; }
  assert.ok(p.get(id).faults!.some((f) => why.test(f.why)), JSON.stringify(p.get(id).faults)); for (const f of p.get(id).faults!) { assert.ok(modeOf(f), `no cause for ${f.head}`); assert.ok(jobs(f.part).includes(f.step), f.step); assert.ok(clue(f, modeOf(f)!).saw); } p.accept(id);
  // On the rocket, one mistake is enough to lose it.
  if (!INTO_ENGINE.includes(id)) { const f = fly(rocket(p).state); assert.ok(!f.ok); assert.ok(p.get(id).faults!.some((x) => x.head === f.cause)); }
});

const badStart: [string, Do | null, RegExp][] = [['timing', ['timing', { first: 'Oxygen', lead: 200, spark: 300 }], /Oxygen got in first/], ['timing', ['timing', { first: 'Fuel', lead: 600, spark: 300 }], /pooled/], ['purge', null, /drifted|bubble/], ['purge', ['purge', { gas: 'Dry nitrogen' }, { ...put(), got: { cold: false } }], /bubble/], ['join', ['join', { seal: 'Soft O-ring in a step' }, STAR], /cannot live/], ['join', ['join', { seal: 'Metal seal in a groove' }, { ...put(), got: { even: false } }], /unevenly/], ['trim', ['trim', { dia: 0.24 }], /mixture ratio/], ['after', null, /Water from the last test/],
  ['stack', ['stack', {}, put(1, 3)], /no seal ring/], ['stack', ['stack', {}, { ...put(1, 2, 3), turn: 45 }], /3 bolt holes/]];
for (const [step, swap, why] of badStart) test(`hot fire: ${step} ${swap ? JSON.stringify(swap[1]) : 'skipped'} wrecks the engine and the parts in it`, () => {
  const p = new Program(4); for (const n of ORDER.filter((n) => FIRST.s2Engine!.includes(n) || n === 'design')) { make(p, n); p.accept(n); }
  assert.match(make(p, 's2Engine', { [step]: swap }) ?? 'survived', why);
  assert.equal(p.get('injector').status, 'todo'); assert.equal(p.get('chamber').status, 'todo');
});

test('a short burn hides a fault that a long burn finds, and an untested engine quits in flight', () => {
  const setup = () => { const p = new Program(4); for (const n of ORDER.filter((n) => FIRST.s2Engine!.includes(n) || n === 'design')) { make(p, n, n === 'injector' ? { tip: ['tip', { angle: 12, recess: 0.15 }] } : {}); p.accept(n); } return p; };
  assert.match(make(setup(), 's2Engine')!, /5° at most/);
  const p = setup(); assert.equal(make(p, 's2Engine', { fire: ['fire', { secs: 5 }] }), null);
  const f = fly(rocket(p).state); assert.ok(!f.ok); assert.match(f.cause!, /post tips/); assert.match(f.why!, /Cut the post tips/);
});

test('water hides a pinhole from the leak test', () => {
  let hidden = 0;
  for (let seed = 1; seed < 30; seed++) {
    const p = new Program(seed); make(p, 'downcomer', { dry: null, repair: null });
    const saw = p.state.work.downcomer!.log.filter((e) => e.op === 'leak').map((e) => e.saw);
    assert.ok(saw.every((s) => s === 'The needle does not move.'));
    if (p.get('downcomer').faults!.some((f) => /No test caught it/.test(f.why))) hidden++;
  }
  assert.ok(hidden > 2, String(hidden));
});

test('robots cannot make what you have not made, then copy you, mistakes and all', () => {
  const p = new Program(5); p.order('ada', 'downcomer'); for (let i = 0; i < 50; i++) p.tick(1);
  assert.equal(p.get('downcomer').status, 'todo');
  p.order('ada', null); make(p, 'downcomer', { gloves: null }); p.accept('downcomer');
  const lesson = p.state.taught.downcomer!; p.state = { ...new Program(6).state, taught: p.state.taught };
  p.order('ada', 'downcomer'); for (let i = 0; i < 100; i++) p.tick(1);
  assert.equal(p.get('downcomer').maker, 'Ada'); assert.deepEqual(p.get('downcomer').faults, lesson.faults); assert.ok(lesson.faults.length);
});

test('a changed design no longer fits parts made to the old one', () => {
  const p = new Program(4); for (const n of ORDER.filter((n) => FIRST.s2Engine!.includes(n) || n === 'design')) { make(p, n); p.accept(n); }
  p.reopen('design'); p.reject('design'); make(p, 'design', { inject: ['inject', { drop: 18 }] }); p.accept('design');
  assert.match(make(p, 's2Engine')!, /design was changed/);
});

test('half-finished work survives a save, and nothing tells you off', () => {
  const m = new Map<string, string>(), store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage;
  const p = new Program(7); assert.equal(p.step('injector', 'blank', {}), null, 'no design yet');
  p.step('downcomer', 'form', { metal: '321 stainless', how: 'Roll formed', wall: 0.008, folds: 10 }); save(store, p.state);
  const back = new Program(load(store)!); assert.equal(back.get('downcomer').status, 'making'); assert.deepEqual(back.state.work, p.state.work);
  assert.equal(back.handIn('downcomer'), 'There is no tube on the bench.');
  assert.equal(along('downcomer', back.state.work.downcomer!.log).find((q) => !q.done)!.op, 'stock');
  for (const r of Object.values(RECIPES)) for (const op of r.ops) { assert.ok(op.tip); for (const k of Object.keys(start(op))) assert.ok(op.knobs.some((q) => q.id === k)); assert.equal(r.ops.filter((o) => o.id === op.id).length, 1); }
});

test('someone stuck on every step, who takes the settings they are shown, still ends with good parts', () => {
  for (const serial of [1, 5, 9]) { const p = new Program(serial); p.state.office.mode = 'open'; p.state.books.cash = 1e9; for (const id of ORDER) {
    const change: Record<string, Do> = {};
    for (const [op, , how] of GOLDEN[id]) if (!['plate', 'sample', 'blank', 'ultra', 'dye', 'repair', 'flip'].includes(op)) change[op] = [op, () => { const got = showMe(id, op, p.state.work[id]); assert.ok(got.set, `${id} ${op}: ${got.says}`); return got.set; }, how];
    assert.equal(make(p, id, change), null, `${serial} ${id}`); assert.deepEqual(p.badFeatures(id), [], id); p.accept(id);
  } }
});
test('a setting that comes from a measurement asks for the measurement', () => {
  const p = new Program(3); p.state.office.mode = 'open'; assert.match(showMe('s1Tank', 'weld', p.state.work.s1Tank).says, /comes first/); assert.equal(showMe('s1Tank', 'weld').set, undefined);
  p.step('s1Tank', 'plate', { metal: '2219-T87 aluminum' }); p.step('s1Tank', 'mill', { wall: 2.5, land: 2, wide: 1.5 }); assert.equal(showMe('s1Tank', 'mill', p.state.work.s1Tank).set!.wall, 3, 'a first cut it does not know is made again');
});
test('every step says something, and the page it sends you to is there', () => {
  for (const [id, r] of Object.entries(RECIPES) as [RecipeId, (typeof RECIPES)[RecipeId]][]) { for (const o of r.ops) { assert.ok(o.tip.length > 9 && o.tip.length < 260, `${id} ${o.id}`); assert.ok(showMe(id, o.id).says); assert.ok(pageFor(id, o.id) < LIBRARY[id].length); } for (const [title, ops] of Object.entries(PAGE[id])) { assert.ok(LIBRARY[id].some((q) => q.title === title), `${id}: ${title}`); for (const op of ops.split(' ')) assert.ok(r.ops.some((o) => o.id === op), `${id}: ${op}`); } }
});
