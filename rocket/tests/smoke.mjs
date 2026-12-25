/** Plays the built game in a browser. `mouse`, `stack`, `hands`, `mission`, `office`, `eng`, `stand`, `inquiry` and `walk` use a flat screen, `headset` an emulated Quest 3 with two controllers. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { build } from 'esbuild';
import { preview } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const which = process.argv[2]; if (!['mouse', 'jobs', 'hands', 'mission', 'office', 'eng', 'stand', 'stack', 'inquiry', 'walk', 'headset'].includes(which)) throw new Error('Say mouse, jobs, hands, mission, office, eng, stand, stack, inquiry, walk or headset');
// The office questions and the careful operators, straight from the source, so the answers here cannot drift from it.
const scratch = `node_modules/.smoke-${process.pid}`; process.env.OFFICE = `${process.cwd()}/${scratch}/office.mjs`; process.env.OPERATORS = `${scratch}/operators.js`;
if (which === 'eng') await build({ stdin: { contents: "export * from './src/sim/eng'; export { GOOD } from './tests/eng-hand';", resolveDir: process.cwd(), loader: 'ts' }, platform: 'node', bundle: true, format: 'esm', outfile: process.env.OFFICE, logLevel: 'error' });
if (which === 'stand') await build({ entryPoints: ['src/sim/stand/index.ts'], bundle: true, format: 'esm', outfile: process.env.OFFICE, logLevel: 'error' });
if (which === 'office') { await build({ entryPoints: ['src/sim/office/index.ts'], bundle: true, format: 'esm', outfile: process.env.OFFICE, logLevel: 'error' }); await build({ stdin: { contents: "export { CAREFUL } from './tests/operators'; import { AISLE } from './src/sim/plan'; window.WAY = (d) => d.z < 0 ? [[d.x, AISLE.north], [AISLE.cross, AISLE.north], [AISLE.cross, AISLE.south - 1.5], [-11, 5], [-6, 4.8]] : [[d.x, AISLE.south], [AISLE.cross, AISLE.south], [AISLE.cross + 0.6, 5.5], [-11, 5], [-6, 4.8]];", resolveDir: '.', loader: 'ts' }, bundle: true, format: 'iife', globalName: 'OPS', outfile: process.env.OPERATORS, footer: { js: 'window.OPS = OPS;' }, logLevel: 'error' }); }
if (which === 'inquiry') await build({ stdin: { contents: "export { perfect } from './tests/helpers'; export { clue } from './src/sim/clues'; export { first, rivalOf, gaps, suppose } from './src/sim/inquiry';", resolveDir: process.cwd(), loader: 'ts' }, platform: 'node', bundle: true, format: 'esm', outfile: process.env.OFFICE, logLevel: 'error' });
const shots = process.env.SHOTS; if (shots) mkdirSync(shots, { recursive: true });
const server = await preview({ preview: { port: 0 }, logLevel: 'silent' });
const url = `http://localhost:${server.httpServer.address().port}/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const problems = [];
const open = async (emulate) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(e.stack)); page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  if (emulate) {
    await page.addInitScript({ path: 'node_modules/iwer/build/iwer.min.js' });
    await page.addInitScript(() => { const device = new IWER.XRDevice(IWER.metaQuest3); device.installRuntime({ forceInstall: true }); device.stereoEnabled = false; window.device = device; });
  }
  await page.goto(url); await page.waitForFunction(() => window.shop);
  // Most of these check what happens at a place, so they jump, and leave out the camera effects, which take a second a frame without a graphics card. `walk` keeps those and goes everywhere on foot.
  if (which !== 'walk') await page.evaluate(() => { document.querySelector('#map').click(); shop.walk(false); shop.lens.level = 0; });
  // A new game starts in the program office. Most of these want the shop with nothing locked.
  if (which !== 'office') await page.evaluate(() => { shop.program.state.office.mode = 'open'; shop.travel('hangar'); });
  // This checks what things do, not how they look, so draw cheaply. Machines without a graphics card need it.
  await page.evaluate((all) => { shop.renderer.setPixelRatio(0.4); if (all) shop.renderer.shadowMap.enabled = false; else shop.plain(); }, which === 'mission');
  return page;
};
const snap = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
/** Where a world point lands on the page. */
const spot = (page, find) => page.evaluate((src) => { const o = new Function('shop', `return ${src}`)(window.shop), p = o.getWorldPosition(o.position.clone()).project(window.shop.camera); const r = document.querySelector('canvas').getBoundingClientRect(); return [r.x + (p.x + 1) / 2 * r.width, r.y + (1 - p.y) / 2 * r.height]; }, find);
const skip = (page, seconds) => page.evaluate((s) => { for (let i = 0; i < s * 20; i++) window.shop.frame(0.05); }, seconds);

/** Click the button that says this, on any screen in the world. */
const click = async (page, panel, label) => {
  const at = await page.evaluate(([src, label]) => { const p = new Function('shop', `return ${src}`)(window.shop), f = p.find(label); if (!f) return null; const m = p.mesh, { width, height } = m.geometry.parameters, o = m.position.clone().set((f[0] / p.w - 0.5) * width, (0.5 - f[1] / p.h) * height, 0); m.updateWorldMatrix(true, false); shop.camera.updateWorldMatrix(true, false); m.localToWorld(o).project(shop.camera); const r = document.querySelector('canvas').getBoundingClientRect(); return [r.x + (o.x + 1) / 2 * r.width, r.y + (1 - o.y) / 2 * r.height]; }, [panel, label]);
  assert.ok(at, `no button says "${label}"`); await page.mouse.click(...at); await page.waitForTimeout(110);
};
/** Land whatever hangs on the crane, on the same keys a person has. */
const land = (page) => page.evaluate(() => { const h = shop.hoist, c = h.crane, k = h.keys, set = (id, v) => { h.list.find((q) => q.id === id).value = v; }; c.roll = c.tilt = 0; set('tag', 1); for (let i = 0; i < 6000 && !c.landed; i++) { const [x, , z] = c.hook, y = c.at[1], near = Math.hypot(x, z) < 0.01, lim = (v) => Math.max(-1, Math.min(1, v)); set('slow', y < 0.3 ? 1 : 0); k.along = lim(-x * 2.5); k.away = lim(z * 2.5); k.up = near ? (y > 0.3 ? -0.7 : -0.8) : 0; shop.frame(0.05); } k.along = k.away = k.up = 0; return [c.landed, c.says, [...c.marks]]; });

/** Click the workshop screen, in its own pixels. */
/** With no graphics card this draws a frame or two a second, and a hand that jumps burns holes. Everything still runs, only the picture waits. */
const blind = (page, on) => page.evaluate((on) => { const r = shop.renderer; if (on) { r.shown = r.render; r.render = () => {}; } else r.render = r.shown; }, on);
const presser = (page) => async (x, y) => { const at = await page.evaluate(([x, y]) => { const m = shop.process.console.mesh, p = m.localToWorld(m.position.clone().set((x / 1000 - 0.5) * 0.83, (0.5 - y / 860) * 0.83 * 0.86, 0)).project(shop.camera), r = document.querySelector('canvas').getBoundingClientRect(); return [r.x + (p.x + 1) / 2 * r.width, r.y + (1 - p.y) / 2 * r.height]; }, [x, y]); await page.mouse.click(...at); await page.waitForTimeout(120); };
try {
  let page;
  if (which === 'mouse') {
  page = await open(false);
  await snap(page, '1-hangar');
  await page.evaluate(() => { shop.camera.rotation.y = 0.9; }); await snap(page, '2-board');
  await page.fill('#words', 'Ada, go work on the structures'); await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => shop.program.state.robots[0].order), 'structures');
  await page.evaluate(() => { shop.command('stop'); shop.program.release('loxFlange'); }); // she took the flange, which we want

  await page.click('nav [data-place=lathe]'); await snap(page, '3-lathe');
  await page.evaluate(() => { shop.lathe.lathe.running = true; });
  const before = await page.evaluate(() => shop.lathe.lathe.x);
  const [cx, cy] = await spot(page, 'shop.lathe.wheels.x.parent');
  await page.mouse.move(cx + 40, cy); await page.mouse.down();
  for (let i = 1; i <= 24; i++) await page.mouse.move(cx + 40 * Math.cos(i * 0.26), cy + 40 * Math.sin(i * 0.26)); // about one turn clockwise
  await page.mouse.up();
  const turned = before - await page.evaluate(() => shop.lathe.lathe.x);
  assert.ok(turned > 0.07 && turned < 0.12, `one mouse turn moved the tool ${turned}`);

  await page.click('nav [data-place=bench]');
  const [jx, jy] = await spot(page, 'shop.bench.pins[3].spot');
  await page.mouse.move(jx, jy); await page.mouse.down(); await page.waitForTimeout(300);
  await page.waitForFunction(() => shop.bench.board.joints[3].temp > 200); await page.evaluate(() => document.activeElement.blur()); await page.keyboard.down('Space');
  await page.waitForFunction(() => shop.bench.board.joints[3].solder > 0.8); await page.mouse.up(); await page.keyboard.up('Space');
  await snap(page, '4-bench');
  assert.equal(await page.evaluate(() => shop.bench.board.state(3)), 'good');

  const press = presser(page), said2 = (label) => click(page, 'shop.process.console', label);
  // One weld on the downcomer, with the steps before it pressed on the real panel.
  await page.click('nav [data-place=process]'); await page.evaluate(() => shop.process.open('downcomer')); await page.waitForTimeout(200); await snap(page, '4b-workshop');
  for (let i = 0; i < 8 && await page.evaluate(() => shop.process.set['downcomer/stock']?.metal) !== '321 stainless'; i++) await press(955, 273); await press(700, 659);
  assert.equal(await page.evaluate(() => shop.program.state.work.downcomer.n.tube), '321 stainless');
  await page.evaluate(() => { const p = shop.program; p.step('downcomer', 'roll', { dia: 4.5 }); p.step('downcomer', 'purge', { min: 15 }); shop.process.op.downcomer = 'seam'; shop.process.set['downcomer/seam'] = { amps: 45 }; }); await page.waitForTimeout(150);
  await press(700, 659); await said2('Grind the tungsten'); for (let i = 1; i <= 5; i++) await said2(`Tack the joint: ${i - 1}`); await page.evaluate(() => { shop.process.torch.tig.flow = 18; }); await page.waitForTimeout(100); await snap(page, '4c-torch');
  const seamAt = (x) => page.evaluate((x) => { const g = shop.process.root, p = g.localToWorld(g.position.clone().set(x, 1.075 + 0.033, 0.07)).project(shop.camera), r = document.querySelector('canvas').getBoundingClientRect(); return [r.x + (p.x + 1) / 2 * r.width, r.y + (1 - p.y) / 2 * r.height]; }, x);
  // Wait for the puddle, draw it along, ease the pedal off with the wheel, and hold until the gas stops.
  const [a, b] = [await seamAt(0.02), await seamAt(0.64)], tig = (f) => page.evaluate(`((t) => ${f})(shop.process.torch.tig)`); await blind(page, true); await page.mouse.move(a[0] + 1, a[1]); await page.mouse.down(); await page.waitForFunction(() => shop.process.torch.tig.puddle > 6); const began = Date.now();
  for (let k = 0; k < 1;) { k = Math.min(1, (Date.now() - began) / 8500); await page.mouse.move(a[0] + (b[0] - a[0]) * k, a[1]); if (await page.evaluate(() => shop.process.torch.last > 0.99)) break; await page.waitForTimeout(30); }
  for (let i = 0; i < 11; i++) { await page.mouse.wheel(0, 100); await page.waitForTimeout(40); } await page.waitForFunction(() => !shop.process.torch.tig.arc && !shop.process.torch.tig.post); await page.mouse.up(); await blind(page, false); assert.equal(await tig('t.foul'), false); await snap(page, '4c-bead'); await said2('Torch down');
  const seam = await page.evaluate(() => shop.program.state.work.downcomer.log.at(-1)); assert.equal(seam.op, 'seam'); assert.match(seam.saw, /^An even bead, bright silver/, JSON.stringify(seam));

  } else if (which === 'jobs') {
  page = await open(false); const press = presser(page); await page.evaluate(() => { shop.command('stop'); }); await page.click('nav [data-place=process]');
  // The wheel, the wrench and the plugs.
  await page.evaluate(() => { const p = shop.program; Object.assign(window, { have: (id, n) => { p.step(id, p.state.work[id] ? '' : { tvc: 'bearing', harness: 'wire' }[id], { metal: '17-4 stainless', liner: 'Woven Teflon liner', awg: 12, skin: 'Crosslinked fluoropolymer' }); Object.assign(p.state.work[id].n, n); } }); have('tvc', { motor: 'Brushless motor and ball screw', gear: 125, jointed: true }); });
  await page.evaluate(() => { shop.process.open('tvc'); shop.process.op.tvc = 'mount'; shop.process.begin(shop.process.chosen); }); await page.waitForTimeout(150);
  /** Take hold of something that turns, `r` pixels out from its middle, and pull it round this many degrees. */
  const swing = async (what, grip, degrees, r = 90, from = 0) => { const [cx, cy] = await spot(page, what), at = (a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)]; await page.mouse.move(...at(from)); await page.mouse.down(); assert.ok(await page.evaluate((g) => shop.hands.mouse.held?.object === eval(g), grip), `took hold of ${grip}`); for (let i = 1; i <= 10; i++) await page.mouse.move(...at(from + (i / 10) * degrees * Math.PI / 180)); await page.mouse.up(); };
  for (const i of [0, 4, 2, 6]) { await page.mouse.click(...await spot(page, `shop.process.heads[${i}]`)); await page.evaluate(() => { shop.process.wrench.children[0].rotation.z = 0; }); await page.waitForTimeout(60); await swing('shop.process.wrench', 'shop.process.wrench.children[0]', 30); } await snap(page, '4d-bolts');
  const bolts = await page.evaluate(() => { const j = shop.process.trace.job; return [j.order, j.bolts, j.pinched]; }); assert.deepEqual(bolts[0], [0, 4, 2, 6]); assert.ok(bolts[1][0] > 0.3 && !bolts[2], JSON.stringify(bolts));
  // The other jobs with rules of their own: a press, a pump, a hammer, springs and a stick.
  const job = async (id, op, n, set = {}) => { await page.evaluate(([id, op, n, set]) => { const p = shop.program; shop.process.trace = null; p.state.work[id] ??= { recipe: id, serial: 7, n: {}, log: [], asked: 0 }; Object.assign(p.state.work[id].n, n); shop.process.open(id); shop.process.op[id] = op; shop.process.set[`${id}/${op}`] = set; shop.process.begin(shop.process.chosen); }, [id, op, n, set]); await page.waitForTimeout(200); assert.equal(await page.evaluate(() => shop.process.trace?.op.id), op, await page.evaluate(() => shop.process.says)); };
  const sees = (f) => page.evaluate(`((j) => ${f})(shop.process.trace.job)`), done = async () => { await press(500, 658); return page.evaluate(() => shop.process.says); }, rig = (k) => `shop.process.rigs.made.get('${k}').root`;
  const arm = `[...shop.hands.touchable].find((o) => o.parent?.parent === ${rig('press')})`; await job('valves', 'build', { body: '347 stainless', finish: 4, seal: 'Kel-F', squeeze: 0.009, stacked: true }, { fail: 'Pushes it shut', push: 'Guide sleeve over the port edges' });
  for (let i = 0; i < 40 && await sees('j.depth') < 13.95; i++) { const a = await sees('(j.lever - 50) * Math.PI / 180'); await swing(`${arm}.parent`, arm, 4, 80, a); await page.waitForTimeout(100); } await snap(page, '4d-press'); assert.ok(await sees('j.depth > 13.9 && !j.rolled'), JSON.stringify(await sees('j.got()'))); assert.match(await done(), /stop to stop/);
  await job('s1Tank', 'knock', { domes: true, bulk: 'Honeycomb sandwich', cured: true, gaps: '9' }); const tiles = `[...shop.hands.touchable].filter((o) => o.parent?.parent === ${rig('tap')})`; for (const i of [2, 9]) await page.mouse.click(...await spot(page, `${tiles}[${i}]`)); assert.ok(await sees('j.last === 9 && j.knocked.size === 2')); await press(690, 586); await snap(page, '4d-tap'); assert.match(await done(), /a gap behind every one/);
  await job('s1Tank', 'evac', { rim: false }); const cock = `[...shop.hands.touchable].find((o) => o.parent === ${rig('watch')})`; await page.mouse.click(...await spot(page, cock)); await page.waitForTimeout(500); assert.ok(await sees('j.open && j.torr < 700')); await snap(page, '4d-pump'); await press(530, 586); assert.ok(await sees('!j.open')); assert.match(await done(), /Pinched off/);
  await job('interstage', 'springs', { skin: 'Skin with stringers' }, { squeeze: 60 }); const coil = `[...shop.hands.touchable].find((o) => o.parent === ${rig('springs')})`, to = async (x, y, z) => page.evaluate(([x, y, z, r]) => { const p = eval(r).localToWorld(shop.camera.position.clone().set(x, y, z)).project(shop.camera), b = document.querySelector('canvas').getBoundingClientRect(); return [b.x + (p.x + 1) / 2 * b.width, b.y + (1 - p.y) / 2 * b.height]; }, [x, y, z, rig('springs')]);
  const drag = async (x, y) => { await page.mouse.move(...await spot(page, coil)); await page.mouse.down(); for (let i = 0; i < 4; i++) { const p = await page.evaluate((c) => eval(c).position.toArray(), coil), a = await to(...p), b = await to(x, y, p[2]); pointer = [pointer[0] + b[0] - a[0], pointer[1] + b[1] - a[1]]; await page.mouse.move(...pointer); await page.waitForTimeout(40); } await page.mouse.up(); await page.waitForTimeout(300); }; let pointer = await spot(page, coil);
  await drag(-0.36, 1.12); assert.equal(await sees('j.cell'), 0); pointer = await spot(page, coil); await drag(0.255, 1.185); assert.equal(await sees('j.cups[0]'), 0); await snap(page, '4d-springs'); assert.match(await done(), /^1 of 8/);
  await job('tvc', 'polarity', { built: true, gain: 20, stop: 5.5, off: 0 }); await press(530, 586); await page.waitForTimeout(1400); assert.ok(await sees('Math.abs(Math.abs(j.at[0]) - 5) < 0.3'), JSON.stringify(await sees('j.at'))); await snap(page, '4d-steer'); assert.match(await done(), /toward the (UP|DOWN) mark/);
  await page.evaluate(() => { for (const id of ['valves', 's1Tank', 'interstage']) delete shop.program.state.work[id]; shop.process.trace = null; shop.process.open('tvc'); });
  await page.evaluate(() => { shop.process.op.tvc = 'null'; shop.program.state.work.tvc.n.built = true; shop.process.begin(shop.process.chosen); }); await page.waitForTimeout(150);
  const [hx, hy] = await spot(page, 'shop.process.rim'); await page.mouse.move(hx + 40, hy); await page.mouse.down(); for (let i = 1; i <= 24; i++) await page.mouse.move(hx + 40 * Math.cos(i * 0.26), hy + 40 * Math.sin(i * 0.26)); await page.mouse.up(); await snap(page, '4e-wheel');
  const wheel = await page.evaluate(() => shop.process.trace.turn); assert.ok(wheel > 300 && wheel < 420, `one mouse turn read ${wheel} degrees`);
  await page.evaluate(() => { have('harness', { crimped: true }); shop.process.open('harness'); shop.process.op.harness = 'plugs'; shop.process.begin(shop.process.chosen); }); await page.waitForTimeout(150);
  const [qx, qy] = await spot(page, 'shop.process.plugs[0]'), [ux, uy] = await spot(page, 'shop.process.names[2]'), [, low] = await spot(page, 'shop.process.names[1]');
  await page.mouse.move(qx, qy); await page.mouse.down(); await page.mouse.move(ux, uy + (low - uy) * 0.4545, { steps: 8 }); await page.waitForTimeout(100); await page.mouse.up(); await snap(page, '4f-plugs');
  assert.equal(await page.evaluate(() => shop.process.trace.map[0]), 1, 'the first plug went in the second socket');
  await page.evaluate(() => { shop.process.trace = null; shop.process.shelf = 'lab'; }); await page.waitForTimeout(150); await press(750, 550); await page.waitForTimeout(3200); await snap(page, '4g-lab');
  assert.equal(await page.evaluate(() => shop.program.state.lab.length), 1, 'the lab broke a sample');

  } else if (which === 'stack') {
  page = await open(false);
  // Robots make everything, once they have been shown. The first tank goes in by hand, on the crane.
  await page.evaluate(() => {
    const p = shop.program; shop.bench.board.reset(); for (const id of ['downcomer', 'tvc', 'harness']) p.scrap(id); p.release('computer'); p.state.books.cash = 1e6;
    for (const [id, measured] of Object.entries({ downcomer: { bore: 4.5 }, design: { thrust: 26, isp: 343, wall: 780, jacket: 9 }, injector: { drop: 100, off: 0.001 }, chamber: { throat: 52, floor: 0.01 }, s2Engine: { throat: 52, mix: 3.4 }, s1Tank: { wall: 2, flaw: 0.1 }, fuelLine: { loss: 3 }, press: { low: 40, relief: 48.5 }, pump: { ox: 100, fuel: 100, left: 1 }, valves: { leak: 1, open: 150, surge: 3 }, gasgen: { temp: 1000, power: 100 }, tvc: { off: 0, swing: 5, slew: 12 }, interstage: { holes: 0.1, apart: 1.35, tip: 0.2 }, harness: { volts: 28, pull: 60 }, gnc: { drift: 0.02, lean: 1 }, fairing: { gap: 0.1, mass: 48 } })) p.state.taught[id] = { measured, faults: [], carry: { pc: 65, mr: 3.4, film: 2, drop: 15, count: 100, width: 0.7, depth: 3, wall: 0.7, cavity: 39 } }; p.release('loxFlange'); shop.command('stop');
    shop.command('ada structures'); shop.command('bolt engines'); shop.command('kit avionics');
    for (let i = 0; i < 60000 && !Object.values(p.state.parts).every((x) => x.status === 'ready'); i++) { p.tick(0.05); for (const x of Object.values(p.state.parts)) if (x.status === 'inspect') p.badFeatures(x.id).length ? p.reject(x.id) : p.accept(x.id); }
  });
  await page.click('nav [data-place=hangar]'); await snap(page, '5-crane');
  const drag = async (from, to) => { await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(...to, { steps: 8 }); await page.waitForTimeout(150); await page.mouse.up(); };
  assert.deepEqual(await land(page), [true, '', []]);
  assert.ok(await page.evaluate(() => shop.program.installed('s1Tank')), 'the crane put the tank in');
  // The downcomer slides in from the engine end.
  await page.waitForTimeout(300); await snap(page, '5b-downcomer');
  const push = async (id) => { await page.evaluate(() => document.activeElement.blur()); await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => shop.hoist.keys.along > 0); await page.evaluate((id) => { for (let i = 0; i < 400 && !shop.program.installed(id); i++) shop.frame(0.05); }, id); await page.keyboard.up('ArrowRight'); };
  await push('downcomer');
  assert.ok(await page.evaluate(() => shop.program.installed('downcomer')), 'the downcomer went in');
  await page.waitForTimeout(300); await push('fuelLine');
  assert.ok(await page.evaluate(() => shop.program.installed('fuelLine')), 'the methane line went in');
  // Fit up to the joint, then do the flange by hand.
  await page.evaluate(() => { shop.program.install('s2Tank'); shop.travel('joint'); }); await snap(page, '6-flange');
  await drag(await spot(page, 'shop.joint.loose'), await spot(page, 'shop.joint.root'));
  assert.ok(await page.evaluate(() => shop.program.installed('loxFlange')), 'the flange went on');
  await page.waitForTimeout(200);
  const [wx, wy] = await spot(page, 'shop.joint.wrench');
  const reach = 110; await page.mouse.move(wx + reach * Math.cos(-0.5), wy + reach * Math.sin(-0.5)); await page.mouse.down();
  for (let i = 1; i <= 20; i++) await page.mouse.move(wx + reach * Math.cos(-0.5 + i * 0.105), wy + reach * Math.sin(-0.5 + i * 0.105));
  await page.waitForTimeout(150); await page.mouse.up();
  const torque = await page.evaluate(() => shop.program.state.bolts[0]); assert.ok(torque > 80 && torque < 120, `bolt torque ${torque}`);
  await snap(page, '7-bolts');
  assert.ok(await page.evaluate(() => shop.program.state.seal.pinched), 'one bolt right down with the rest loose pinches the seal'); await click(page, 'shop.joint.panel', 'New seal'); assert.ok(await page.evaluate(() => !shop.program.state.seal.pinched && shop.program.state.bolts.every((b) => b === 0)));
  await page.evaluate(() => { shop.program.state.bolts.fill(100); shop.command('everybody assemble'); });
  await skip(page, 160); assert.ok(await page.evaluate(() => shop.program.complete()), 'the crew finished stacking');
  await page.click('nav [data-place=hangar]'); await snap(page, '8-stacked');
  const cost = await page.evaluate(() => shop.renderer.info.render); console.log(`Whole hangar: ${cost.calls} draw calls, ${cost.triangles} triangles`); assert.ok(cost.calls < 500 && cost.triangles < 1500000);
  await page.evaluate(() => shop.board.onRollOut()); await skip(page, 6); await snap(page, '9-rollout');
  await skip(page, 12); await snap(page, '10-pad');
  // The count, on the real switches.
  await page.evaluate(() => { const l = shop.launch, S = l.count.set, g = l.count.g, run = (until, most) => { for (let t = 0; t < most && !until(); t += 0.05) { for (const [side, level, cold] of [['lox', g.lox, g.coldLox], ['fuel', g.fuel, g.coldFuel]]) S[side] = cold < 0.95 ? 'Chill' : level < 10 ? 'Slow' : level < 92 ? 'Fast' : level < 98.5 ? 'Slow' : level < 99.6 ? 'Top up' : 'Off'; shop.frame(0.05); } };
    S.bubble = true; S.bottles = 'Fill to 1400'; run(() => g.lox > 98 && g.fuel > 98 && g.bottleCold > 0.95, 400); S.bottles = 'Fill to 3150'; S.align = true; run(() => false, 40); run(() => g.wind < 20 && g.lox > 99 && g.fuel > 99, 200); });
  await snap(page, '10b-count');
  await page.evaluate(() => { Object.assign(shop.launch.count.set, { lox: 'Off', fuel: 'Off', bubble: false, ventLox: false, ventFuel: false, press: true, arms: false, water: true, armed: true, onboard: true, hold: 3 }); }); await skip(page, 9);
  await page.evaluate(() => shop.launch.go()); assert.ok(await page.evaluate(() => shop.launch.flying), 'the range said go'); await skip(page, 12); await snap(page, '11-liftoff');
  await skip(page, 45); await page.evaluate(() => { shop.camera.rotation.set(0, -0.6, 0); }); await snap(page, '12-orbit');
  assert.ok(await page.evaluate(() => shop.launch.result?.ok), 'reached orbit');
  await page.evaluate(() => shop.launch.revert()); assert.equal(await page.evaluate(() => shop.program.state.onPad), false);
  await page.waitForTimeout(2500); await page.reload(); await page.waitForFunction(() => window.shop); await page.evaluate(() => { document.querySelector('#map').click(); shop.walk(false); shop.lens.level = 0; });
  assert.ok(await page.evaluate(() => shop.program.complete()), 'the rocket was still there after a reload');
  } else if (which === 'stand') {
  // One test the whole way: load sums, valves, chill, red lines, fire, data, signature. Then one that is done wrong.
  page = await open(false); const P = 'shop.proving.panel', said = (label) => click(page, P, label), type = async (v) => { await page.keyboard.type(v); await page.keyboard.press('Enter'); }, { article, reduction, trulyMet } = await import(process.env.OFFICE), day = (what) => page.evaluate((w) => new Function('d', `return ${w}`)(shop.proving.day), what), later = (t) => page.evaluate((s) => { for (let i = 0; i < s * 10; i++) shop.proving.day.tick(0.1); }, t);
  await page.evaluate(() => { for (const id of ['gasgen', 'pump', 'valves']) shop.program.state.parts[id].status = 'ready'; }); await page.click('nav [data-place=stand]'); await snap(page, 't1-list'); await said('Torch igniter'); await said('Work out the loads');
  const loads = article('igniter').statics.sums; await type((loads[0].answer * 4).toFixed(0)); await type(loads[1].answer.toFixed(0)); await said('Have it checked'); assert.match(await page.evaluate(() => shop.proving.says), /1 line does not agree/); await said(loads[0].title); await snap(page, 't2-loads'); await type(loads[0].answer.toFixed(0)); await said('Have it checked'); await said('Go on');
  await said('ROV-106'); await said('Open'); assert.match(await page.evaluate(() => shop.proving.says), /still out there/); await said('Walk out'); await snap(page, 't3-valves');
  const [wx, wy] = await spot(page, 'shop.proving.wheels.widgets[0].object'), stem = async (n) => { for (let i = 0; i <= n * 9; i++) await page.mouse.move(wx + 30 * Math.cos(i * 0.698), wy + 30 * Math.sin(i * 0.698)); }; await page.mouse.move(wx + 30, wy); await page.mouse.down(); await stem(2.3); await page.mouse.up(); assert.ok(await day("d.valves['HV-101']"), 'two turns of the wheel open the valve');
  await page.evaluate(() => { for (const w of shop.proving.wheels.widgets.slice(1)) for (let i = 0; i < 20; i++) w.object.userData.target.turn(-0.7); }); assert.deepEqual(await day("['HV-201', 'HV-303'].map((t) => d.valves[t])"), [true, true]); await click(page, 'shop.proving.tag', 'Walk back'); await said('Clear the area');
  const set = async (tag, how) => { await said(tag); await said(how); }; for (const t of ['BV-501', 'SOV-301', 'SOV-302']) await set(t, 'Open'); await later(20); /* the drawing and the levers on the desk move the same valve */ await page.evaluate(() => { const p = shop.proving, i = p.levers.findIndex((c) => c.id === 'ROV-105'), t = p.desk.widgets[i].object.userData.target; t.grab(); t.move({ x: 0, y: 0.05, z: 0 }); t.drop(); }); assert.ok(await day("d.valves['ROV-105'] && d.pos['ROV-105'] > 0.3 && d.pos['ROV-105'] < 0.5")); await page.evaluate(() => shop.proving.day.throttle('ROV-105', 0.3)); await set('ROV-105', 'Shut'); for (const t of ['ROV-102', 'ROV-202', 'ROV-106', 'ROV-206', 'ROV-105', 'ROV-205']) await set(t, 'Open'); await later(60); assert.equal(await day("d.bleed('lox')"), 'liquid'); await said('ROV-105'); await page.waitForTimeout(100); await snap(page, 't4-pid'); for (const t of ['ROV-106', 'ROV-206', 'ROV-105', 'ROV-205', 'ROV-102', 'ROV-202']) await set(t, 'Shut');
  await page.evaluate(() => { const { set } = shop.proving.day; set.loxP = set.fuelP = 2; }); await set('PCV-104', 'Open'); await set('PCV-204', 'Open'); await later(8); const cold = await day('[d.lox.p, d.lox.line, d.fuel.air, d.lox.level]'); assert.ok(cold[0] > 1.9 && cold[1] < 105 && cold[2] < 0.04, `${cold}`); await said('Red lines and clock'); await page.evaluate(() => { const d = shop.proving.day; d.red['PT-705'] = 17; d.red['TT-706'] = 800; Object.assign(d.set, { secs: 3, spark: 400 }); }); await page.waitForTimeout(100); await snap(page, 't5-red'); await said('Go to the run'); await said('Start the sequence');
  assert.equal(await day('d.running'), true); await page.evaluate(() => { while (shop.proving.day.T < 1) shop.proving.day.tick(0.05); }); await snap(page, 't6-fire'); await page.evaluate(() => { for (let i = 0; i < 400 && !shop.proving.day.out; i++) shop.proving.day.tick(0.02); }); await page.waitForFunction(() => shop.proving.page === 'data');
  const state = () => page.evaluate(() => JSON.parse(JSON.stringify(shop.program.state))), s1 = await state(); assert.ok(!s1.stand.last.igniter.out.cut && !s1.stand.last.igniter.out.wreck, JSON.stringify(s1.stand.last.igniter.out)); await said('It meets the requirement'); assert.match(await page.evaluate(() => shop.proving.says), /not settled/);
  for (const q of reduction(s1, 'igniter')) { await said(q.title); await type(q.answer.toFixed(q.digits)); } await page.waitForTimeout(100); await snap(page, 't7-data'); await said('It meets the requirement'); const s2 = await state(); assert.ok(s2.stand.signed.igniter.ok && trulyMet(s2, 'igniter')); await said('Back to the list');
  // Full spin gas into a warm oxygen line, with the red lines left where they were.
  await page.evaluate(() => { shop.program.state.stand.cleared.oxpump = true; }); await said('Oxygen pump'); await said('Put it on the stand'); // A leak that only shows when it is cold: go out and take up the nut.
  await page.evaluate(() => { const d = shop.proving.day; d.weak = 'HV-101'; d.weeps = true; }); await said('Walk out'); await page.waitForTimeout(700); await snap(page, 't8-drip'); await click(page, 'shop.proving.tag', 'Snug the nut'); assert.equal(await day('d.drips'), ''); await click(page, 'shop.proving.tag', 'Walk back');
  await page.evaluate(() => { const d = shop.proving.day; for (const t of ['HV-101', 'HV-303', 'HV-402', 'ROV-106', 'ROV-102']) d.valves[t] = true; d.open = false; for (let i = 0; i < 400; i++) d.tick(0.1); }); await said('Run'); await said('Start the sequence'); await page.evaluate(() => { for (let i = 0; i < 700 && !shop.proving.day.out; i++) shop.proving.day.tick(0.02); }); await page.waitForFunction(() => shop.proving.page === 'data'); await snap(page, 't8-wreck');
  const s3 = await state(); assert.match(s3.stand.last.oxpump.out.wreck.why, /oxygen line was at/); assert.equal(s3.parts.pump.status, 'todo', 'the pump is gone'); await said('It does not'); await page.click('nav [data-place=hangar]'); assert.equal(await page.evaluate(() => shop.at()), 'hangar');
  } else if (which === 'walk') {
  // Everywhere on foot. First: can every place be reached from the desk, on open floor?
  page = await open(false); await page.evaluate(() => { shop.program.sign('watcher'); shop.travel('office', true); shop.frame(0.05); }); const ways = await page.evaluate(() => { const c = shop.rig.position, desk = shop.zones().find((z) => z.key === 'office'); return shop.zones().filter((z) => z.r).map((z) => { const w = shop.ground.path([desk.x, desk.z], [z.x, z.z]); return [z.key, w && Math.round(w.reduce((s, p, i) => i ? s + Math.hypot(p[0] - w[i - 1][0], p[1] - w[i - 1][1]) : 0, 0)), w && Math.max(...w.slice(1, -2).map((p) => shop.ground.depth(...p)))]; }); }); console.log(ways.map((w) => w.slice(0, 2).join(' ')).join(', ')); for (const [k, far, deep] of ways) { assert.ok(far !== null, `no way to ${k}`); assert.ok(!(deep > 0), `${k} leads through something`); }
  // Some graphics chips give "not a number" for a pixel. Plant one: the glow must not smear it over the screen.
  const lit = await page.evaluate(() => {
    const { lens, camera, renderer: r } = shop, was = lens.level, gl = r.getContext(), Mesh = shop.office.panel.mesh.constructor, look = () => { const n = new Uint8Array(4 * gl.drawingBufferWidth * gl.drawingBufferHeight); shop.draw(); gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, n); let on = 0; for (let i = 0; i < n.length; i += 4) if (n[i] + n[i + 1] + n[i + 2] > 24) on++; return on / (n.length / 4); };
    lens.level = 2; lens.size(r.domElement.clientWidth, r.domElement.clientHeight);
    const before = look(), bad = new Mesh(shop.office.panel.mesh.geometry, new lens.last.material.constructor({ uniforms: { z: { value: 0 } }, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float z; void main() { gl_FragColor = vec4(z / z); }' }));
    bad.scale.setScalar(0.02); bad.position.set(0, 0, -0.8); camera.add(bad); const after = look(); camera.remove(bad); lens.level = was; return { before, after };
  }); assert.ok(lit.before > 0.3 && lit.after > lit.before - 0.05, `a bad pixel blacked out the screen: ${JSON.stringify(lit)}`);
  // Hold W and turn to face the line, the way a person would. Nothing else moves the player.
  const at = () => page.evaluate(() => shop.at()), go = (key, seconds = 60) => page.evaluate(([key, seconds]) => { let t = 0; const goal = () => shop.zones().find((z) => z.key === key), z0 = goal(), was = shop.at(); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); let last = null, jump = 0; for (; t < seconds; t += 0.05) { const p = shop.camera.getWorldPosition(shop.camera.position.clone()), z = goal() ?? z0; if (last) jump = Math.max(jump, Math.hypot(p.x - last.x, p.z - last.z)); last = p; if (t > 0.2 && shop.at() === z.place) break; const w = shop.ground.path([p.x, p.z], [z.x, z.z]), n = w.find((q, i) => i && Math.hypot(q[0] - p.x, q[1] - p.z) > 0.25) ?? w[w.length - 1]; shop.camera.rotation.y = Math.atan2(-(n[0] - p.x), -(n[1] - p.z)) - shop.rig.rotation.y; shop.frame(0.05); } dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); return { at: shop.at(), was, t: Math.round(t), jump: +jump.toFixed(2) }; }, [key, seconds]);
  await page.evaluate(() => shop.travel('lathe')); assert.equal(await at(), 'floor', 'a button does not carry you'); await skip(page, 0.2); assert.ok(await page.evaluate(() => shop.guide.root.visible)); await page.evaluate(() => { shop.camera.rotation.set(-0.25, 0, 0); }); await snap(page, '60-line');
  let w = await go('eng'); assert.equal(w.at, 'eng', JSON.stringify(w)); await page.evaluate(() => shop.travel('lathe')); w = await go('lathe'); assert.equal(w.at, 'lathe', JSON.stringify(w)); assert.ok(w.jump < 0.2, `carried ${w.jump} m`); await skip(page, 1); await snap(page, '61-lathe'); w = await go('process engines'); assert.equal(w.at, 'process', JSON.stringify(w)); assert.equal(await page.evaluate(() => shop.process.current !== 's1Tank'), true); await skip(page, 1); await snap(page, '62-engines');
  // Walls are walls.
  const hit = await page.evaluate(() => { const g = shop.ground; let [x, z] = [-20, 9.2]; for (let i = 0; i < 200; i++) [x, z] = g.step(x, z, 0, 0.05); return z; }); assert.ok(hit < 11, `walked through the glass to ${hit}`);
  // Out through a door, and back in by it.
  w = await go('stand'); assert.equal(w.at, 'stand', JSON.stringify(w)); await skip(page, 0.2); await snap(page, '63-stand'); await page.evaluate(() => { shop.camera.rotation.y = Math.PI; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); for (let i = 0; i < 60 && shop.at() === 'stand'; i++) shop.frame(0.05); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); }); assert.equal(await at(), 'floor'); await skip(page, 0.3); assert.equal(await at(), 'floor', 'the door does not pull you back'); await snap(page, '64-back');
  w = await go('hangar'); assert.equal(w.at, 'hangar', JSON.stringify(w)); w = await go('space'); assert.equal(w.at, 'space', JSON.stringify(w)); await page.evaluate(() => shop.travel('hangar')); assert.equal(await at(), 'floor');
  // A part on a machine waits there while you walk over. The cart does too, and you can step off it.
  await page.evaluate(() => { shop.program.state.office.mode = 'open'; shop.process.open('pump'); shop.machines.open('press', 'pump', 'Shrink the impellers on', { fit: 0.0015, heat: 400 }, 7, {}, () => {}); }); assert.equal(await at(), 'floor'); w = await go('rig'); assert.equal(w.at, 'rig', JSON.stringify(w)); assert.ok(await page.evaluate(() => !!shop.machines.rig)); await skip(page, 1); await snap(page, '64b-press');
  await page.evaluate(() => shop.haul.fetch('press')); assert.equal(await at(), 'floor'); w = await go('haul', 90); assert.equal(w.at, 'haul', JSON.stringify(w)); const cart = await page.evaluate(() => { const d = shop.haul.drive, x = d.x, z = d.z; shop.haul.keys.raise = 1; for (let i = 0; i < 60; i++) shop.frame(0.05); shop.haul.keys.raise = 0; shop.haul.keys.go = 1; for (let i = 0; i < 40; i++) shop.frame(0.05); shop.haul.keys.go = 0; return Math.hypot(d.x - x, d.z - z); }); assert.ok(cart > 0.3, `the cart rolled ${cart} m`); await snap(page, '64c-cart'); await page.keyboard.press('KeyE'); assert.equal(await at(), 'floor', 'stepped off'); w = await go('hangar'); assert.equal(w.at, 'hangar', JSON.stringify(w));
  // Out of the big door to the pad.
  await page.evaluate(() => { for (const p of Object.values(shop.program.state.parts)) p.status = 'installed'; shop.program.state.onPad = true; }); w = await go('pad', 90); assert.equal(w.at, 'pad', JSON.stringify(w)); await skip(page, 1); await snap(page, '65-pad');
  } else if (which === 'inquiry') {
  // A good rocket with one worn seal. Nobody says so. Work it out on the screens, the way a person would.
  const { perfect, clue, first, rivalOf, gaps, suppose } = await import(process.env.OFFICE); const good = perfect().state; good.office.mode = 'train'; good.onPad = true; for (const p of Object.values(good.parts)) p.status = 'installed';
  good.parts.pump.faults = [{ part: 'pump', step: 'Fit the shaft seals', when: 'climb', after: 62, head: 'The turbopump blew up', why: 'Oxygen leaked past one seal, methane past the other, and they met on the shaft' }];
  page = await open(false); await page.evaluate((s) => { Object.assign(shop.program.state, s); shop.travel('pad'); for (let i = 0; i < 1500 && !shop.launch.count; i++) shop.frame(0.05); shop.launch.count.launch = () => ({ faults: [], prop: 1, hold: 3 }); shop.launch.go(); }, good); await skip(page, 40);
  const said = (label) => click(page, 'shop.inquiry.panel', label), state = () => page.evaluate(() => JSON.parse(JSON.stringify(shop.program.state.inquiry)));
  await page.evaluate(() => { shop.camera.rotation.y = -0.9; shop.camera.fov = 60; shop.camera.updateProjectionMatrix(); }); assert.equal(await page.evaluate(() => shop.launch.result?.seen), 'A flash. No signal', JSON.stringify(await page.evaluate(() => [shop.at(), shop.launch.flying, shop.launch.t, !!shop.launch.count, shop.site.standing, shop.launch.flight?.events, shop.program.state.parts.pump]))); await snap(page, '40-lost'); await click(page, 'shop.launch.panel', 'Find out why');
  assert.equal(await page.evaluate(() => shop.at()), 'inquiry'); assert.match(await page.evaluate(() => shop.program.rollOut() ? 'rolled' : 'held'), /held/); let c = await state(); assert.equal(c.root.mode, 'sealMix');
  // Mark the reading that moved first, on its own chart.
  const [m] = first(c); await said('Pump'); const mark = await page.evaluate(([label, k]) => { const p = shop.inquiry.panel, h = p.hits.find((q) => q.label === label); return [(h.x + 6 + k * (h.w - 12)) / p.w, 1 - (h.y + h.h / 2) / p.h]; }, ['Seal drain', (m.t - c.trace.t[0]) / (c.end - c.trace.t[0])]); await page.evaluate(([x, y]) => { const p = shop.inquiry.panel; assertPress(p, x, y); function assertPress(q, a, b) { if (!q.press({ x: a, y: b })) throw new Error('nothing there'); } }, mark); await snap(page, '41-tape');
  // The wrong story comes back with a number that does not fit.
  await said('Your story'); await said('Turbopump'); await said('The pump bearings failed'); await page.evaluate(() => { const I = shop.inquiry; I.case.claim.part = 'pump'; I.case.claim.step = 'Fit the bearings'; }); await said('Take it to the board'); c = await state(); assert.match(c.back[0], /We flew your story/); await snap(page, '42-returned');
  await said('A shaft seal leaked'); await said('Fly this story'); assert.ok(await page.evaluate(() => !!shop.inquiry.idea)); await snap(page, '43-flown'); await said('Pieces and lab'); await said('Turbopump'); const exam = { look: 'Microscope', chem: 'Chemistry', xray: 'X-ray', cut: 'Cut and polish', measure: 'Measure it', bench: 'Run it on a bench' }; await said(exam.bench); await said(exam[clue(c.root, c.root.mode).exam]); c = await state(); assert.equal(c.exams.length, 2); assert.ok(c.exams[1].tells && c.spent > 0); await snap(page, '44-lab');
  await said('How it was made'); await snap(page, '45-made'); await said('Your story'); await said('Fit the shaft seals'); await said('Take it to the board'); c = await state(); const r = rivalOf(c); assert.equal(c.rival, r.mode); await snap(page, '46-rival'); const good1 = gaps(c, suppose(c, r.mode))[0].ch; await page.evaluate((id) => { shop.inquiry.case.claim.against = id; }, good1); await said('Take it to the board'); assert.equal((await state()).state, 'solved'); await snap(page, '47-solved');
  // The pieces on the table can be picked up.
  await page.evaluate(() => { shop.camera.rotation.y = -1.2; shop.camera.rotation.x = -0.35; shop.frame(0.05); }); await snap(page, '48-table'); const n = await page.evaluate(() => { const I = shop.inquiry, t = I.pieces.get('injector').userData.target; t.grab(); return [I.pieces.size, I.pick]; }); assert.ok(n[0] >= 18 && n[1] === 'injector', JSON.stringify(n));
  } else if (which === 'eng') {
  // The engineering office, with other engineers who ask questions: a part drawn and solved, the interfaces, the code, the range.
  page = await open(false); const P = 'shop.engineering.panel', said = (label) => click(page, P, label), eng = () => page.evaluate(() => JSON.parse(JSON.stringify(shop.engineering.e))), says = () => page.evaluate(() => shop.engineering.says), type = async (v) => { await page.keyboard.type(String(v)); await page.keyboard.press('Enter'); await page.waitForTimeout(110); }, idle = () => page.waitForFunction(() => !shop.engineering.busy);
  const { GOOD, ROWS, CASES, LINES, partSums, jointSums, rangeWork, clashes } = await import(process.env.OFFICE); await page.evaluate(() => { shop.program.state.office.mode = 'train'; shop.program.state.books.cash = 1e6; }); await page.click('nav [data-place=eng]'); await idle();
  await said('Solve'); assert.match(await says(), /needs a load/); await said('Sums'); await type(540); await said('Drawing'); await said('7075-T73'); await idle(); await page.evaluate((d) => { Object.assign(shop.engineering.e.draw, d); }, GOOD); await page.waitForTimeout(120); await idle(); await said('Held at the two bolts'); await said('Solve'); await idle(); await page.waitForTimeout(150); assert.equal((await eng()).solved.length, 1); await said('Put it before'); await idle(); assert.match(await says(), /Where does your load come from/);
  await said('Sums'); await said('The load'); await type(5296); await said('Drawing'); for (const l of ['2.5 mm', '1.25 mm']) { await said(l); await said('Solve'); await idle(); await page.waitForTimeout(120); } await snap(page, 'e1-part'); let e = await eng(); assert.ok(Math.abs(e.solved.at(-1).r.back[1] - 5296) < 1, 'the bolts push back with the load'); await said('Sums'); for (const id of ['hand', 'margin']) { const q = partSums(e).find((x) => x.id === id); await said(q.title); await type(q.answer.toFixed(q.digits)); } await said('Drawing'); await said('Put it before'); await idle(); await page.waitForTimeout(150); e = await eng(); assert.ok(e.released && !e.released.fault, await says());
  await said('Interfaces'); await said('They agree'); assert.equal(Object.keys((await eng()).called).length, 1); await said('Sign all'); assert.match(await says(), /24 lines/); const bad = clashes(e.seed); await page.evaluate((c) => { Object.assign(shop.engineering.e.called, c); }, Object.fromEntries(ROWS.map((r) => [r.id, bad.has(r.id) ? 'clash' : 'fits']))); await said('Sums'); for (const q of jointSums(e)) await type(q.answer.toFixed(q.digits)); await said('Documents'); await said('Sign all'); await snap(page, 'e2-joints'); assert.ok((await eng()).closed, await says());
  await said('Flight code'); await said('All nine'); assert.match(await says(), /outside the limits/); await snap(page, 'e3-code'); for (const [i, l] of LINES.entries()) if (e.code[i]) { await said(l.id); const k = [0, 1, 2].sort((a, b) => Math.sin((a + 1) * 53.1 + i * 7.7) - Math.sin((b + 1) * 53.1 + i * 7.7)).indexOf(0); await said(`way ${k + 1}`); } assert.ok((await eng()).code.every((v) => v === 0)); await said('All nine'); assert.match(await says(), new RegExp(`All ${CASES.length} inside`)); await said('Load it'); assert.ok((await eng()).loaded, await says());
  await said('Range safety'); await said('Ask for the licence'); assert.match(await says(), /your own sums/); await said('Sums'); for (const q of rangeWork(e)) await type(q.answer.toFixed(q.digits)); await said('The path'); await said('Ask for the licence'); assert.match(await says(), /Too many people/); await said('A box on board'); await page.evaluate(() => { const p = shop.engineering.e.plan; p.az = 79; p.left = p.right = 5; }); await said('Ask for the licence'); assert.match(await says(), /rehearsals/);
  await said('The switch'); for (const name of ['First flight', 'Second flight', 'Third flight']) { await said(name); await said('Start'); await page.evaluate(() => { const s = shop.engineering; for (let i = 0; i < 2000 && !s.watch.ended; i++) { shop.frame(0.05); const w = s.watch; if (w.tracks.filter((v) => v !== null && Math.abs(v) > 6).length > 1 || (w.blind && w.blind >= w.allowed)) break; } }); if (await page.evaluate(() => !shop.engineering.watch.ended)) await said('End it'); } await snap(page, 'e4-switch'); assert.equal(Object.keys((await eng()).watched).length, 3, await says());
  await said('The path'); await page.waitForTimeout(100); await snap(page, 'e5-map'); await said('Ask for the licence'); assert.ok((await eng()).licence, await says());
  } else if (which === 'office') {
  // A new person, from the letter to the first bench, on the real buttons.
  page = await open(false); const P = 'shop.office.panel', said = (label) => click(page, P, label);
  assert.equal(await page.evaluate(() => shop.at()), 'office', 'a new game starts at the letter'); await snap(page, 'o1-letter');
  await page.click('nav [data-place=lathe]'); assert.equal(await page.evaluate(() => shop.at()), 'office', 'nobody cuts metal before the walk');
  await said('Train me'); const { WALK, SIGN_ON, SUMS, NEEDS, TASKS, plan, drill } = await import(process.env.OFFICE);
  await said(WALK[0].quiz.a[1]); assert.equal(await page.evaluate(() => shop.office.o.missed), 1, 'a wrong answer is remembered');
  for (const w of WALK) { await said(w.quiz.a[0]); } assert.equal(await page.evaluate(() => shop.office.o.walk), WALK.length); await snap(page, 'o2-walked');
  await said('Open the design book'); await said('Give up'); assert.deepEqual(await page.evaluate(() => [shop.office.o.sums.orbit, shop.office.o.marked.orbit.ok, shop.office.line]), [7730, true, 0], 'giving up writes it in and stays to show it'); await snap(page, 'o2-give-up');
  await said('Fill in every line'); await said('Put it before the board'); assert.ok(await page.evaluate(() => shop.office.o.sized), 'the board takes a book that was filled in'); await page.evaluate(() => { Object.assign(shop.office.o, { sized: false, sums: {}, marked: {} }); shop.office.open('sums'); shop.office.line = 0; }); await page.waitForTimeout(100);
  for (const k of ['√', '3.986', '÷', '(', '6,371 km', '+', '300 km', ')', '÷', '1', '0', '0', '0', '=']) await said(k); await snap(page, 'o2-calculator'); await said('Write it down'); assert.ok(Math.abs(await page.evaluate(() => shop.office.o.sums.orbit) / SUMS[0].answer - 1) < 0.001, 'worked out on the calculator');
  for (const q of SUMS.slice(1)) { await page.keyboard.type(q.id === 'tw' ? '1.80' : q.answer.toFixed(q.digits)); await page.keyboard.press('Enter'); } await page.waitForTimeout(100); await snap(page, 'o3-book'); await said('Put it before the board');
  assert.match(await page.evaluate(() => shop.office.o.marked.tw.says), /vacuum thrust/); await page.keyboard.type('1.66'); await page.keyboard.press('Enter'); await page.waitForTimeout(100); await said('Put it before the board'); await said('Go on to the test plan');
  await page.evaluate((list) => { for (const [id, op] of list) shop.office.o.proof[id] = op; }, NEEDS.slice(1).map((n) => [n.id, n.best])); await page.waitForTimeout(100); await said('Put it before the board'); assert.match(await page.evaluate(() => shop.office.says), /1 line is blank/); await said('Proof test'); await said('Put it before the board'); await said('Go on to the build plan');
  await said('▼'); await said('▲'); await snap(page, 'o4-plan'); const order = TASKS.map((t) => t.id); await page.evaluate(([o, c]) => Object.assign(shop.office.o, { order: o, critical: c }), [order, plan(order).critical]); await page.waitForTimeout(100); await said('Put it before the board'); await said('Start the engine design');
  // Two things come before metal: the bracket and the interfaces. The "eng" run does those by hand.
  assert.equal(await page.evaluate(() => shop.at()), 'eng'); await page.evaluate(() => { const e = shop.engineering.e; e.released = { draw: e.draw, fault: null }; e.closed = { faults: [] }; shop.office.open('plan'); }); await page.waitForTimeout(120); await said('Start the engine design');
  assert.equal(await page.evaluate(() => shop.office.page), 'sign'); for (const q of SIGN_ON.design) await said(q.a[0]); await snap(page, 'o5-sum');
  const d = drill('design', 0); await page.keyboard.type((d.answer * 1.4).toFixed(1)); await page.keyboard.press('Enter'); const e = drill('design', 1); assert.notDeepEqual(d.given, e.given); await page.keyboard.type(e.answer.toFixed(1)); await page.keyboard.press('Enter'); await page.waitForTimeout(100);
  assert.ok(await page.evaluate(() => shop.office.o.signed.design)); await said('Go and do it'); assert.deepEqual(await page.evaluate(() => [shop.at(), shop.process.id]), ['process', 'design']);
  await page.waitForTimeout(2300); await page.reload(); await page.waitForFunction(() => window.shop); await page.evaluate(() => { document.querySelector('#map').click(); shop.walk(false); shop.lens.level = 0; }); assert.ok(await page.evaluate(() => shop.office.o.planned && shop.office.o.signed.design), 'the paperwork is kept');
  // The press, run on its own levers, by the same careful person the tests use.
  // One seat on a team: hand the rest over, get asked for a number, work it out, and see the part made. Then take it all back.
  await page.evaluate(() => { window.KEPT = JSON.stringify(shop.program.state); shop.office.o.mode = 'open'; shop.program.state.books.cash = 1e6; shop.office.open('team'); }); await page.waitForTimeout(100); await said('Me, and only this'); assert.deepEqual(await page.evaluate(() => Object.keys(shop.office.o.team).sort()), ['avionics', 'fluids', 'structures', 'systems']);
  await said('Work it out'); await said('How would you think about it?'); await said('Still stuck. Show me'); await snap(page, 'o6-ask'); await page.keyboard.type('9*5.97'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); await page.waitForTimeout(100); assert.match(await page.evaluate(() => shop.office.says), /I am building to 53.7/); await said('Back');
  await page.evaluate(() => { for (let i = 0; i < 900; i++) shop.program.tick(0.5); }); assert.ok(await page.evaluate(() => ['ready', 'installed'].includes(shop.program.get('downcomer').status) && shop.program.get('downcomer').maker === 'Priya' && shop.program.get('design').status === 'todo')); await said('You must meet'); await snap(page, 'o7-team'); await page.evaluate(() => { shop.program.state = JSON.parse(window.KEPT); });
  await page.evaluate(() => { shop.office.o.mode = 'open'; shop.command('stop'); shop.program.state.books.cash = 1e6; }); await page.evaluate(readFileSync(process.env.OPERATORS, 'utf8'));
  const job = await page.evaluate(() => { shop.process.open('pump'); let out; shop.machines.open('press', 'pump', 'Shrink the impellers on', { fit: 0.0015, heat: 400 }, 7, {}, (hand) => { out = hand; }); for (let i = 0; i < 4; i++) shop.frame(0.05); const g = shop.machines.rig, st = {}, G = (l) => g.gauges().find((x) => x.label === l).value; let ok = false; for (let t = 0; t < 600 && !ok; t += 0.05) { ok = OPS.CAREFUL.press(g, G, st); shop.frame(0.05); } window.__out = () => out; return [ok, shop.at(), g.wreck]; });
  assert.deepEqual(job.slice(0, 2), [true, 'rig'], JSON.stringify(job)); assert.ok(!job[2]); await page.evaluate(() => { shop.machines.touched = true; }); await snap(page, 'o6-rig'); await click(page, 'shop.machines.gauges', 'Take it out'); assert.ok(await page.evaluate(() => window.__out()?.rig), 'the machine gave the part back');
  // Every machine on the floor can be practiced on, and the trainer has something to say at the end. Nothing of it reaches the rocket.
  const drills = await page.evaluate(() => { const before = JSON.stringify(shop.program.state), bad = []; let n = 0, first = ''; shop.travel('hangar'); shop.travel('rig'); first = shop.machines.kind; do { const g = shop.machines.rig, kind = shop.machines.kind, st = {}, G = (l) => g.gauges().find((x) => x.label === l).value; let ok = false; for (let t = 0; t < 300 && !ok && !g.wreck; t += 0.05) { ok = OPS.CAREFUL[kind](g, G, st); g.tick(0.05); } shop.machines.touched = true; shop.frame(0.02); const press = (w) => { const h = shop.machines.gauges.hits.find((q) => q.label === w); if (h) h.press(0); else bad.push(`${kind}: no ${w}`); shop.frame(0.02); }; press('Take it out'); if (!shop.machines.verdict?.good) bad.push(`${kind}: ${JSON.stringify(shop.machines.verdict)}`); n++; press('Next machine'); } while (shop.machines.kind !== first && n < 40); return { n, bad, same: before === JSON.stringify(shop.program.state) }; }); console.log(`Practiced on ${drills.n} machines`); assert.deepEqual(drills, { n: 27, bad: [], same: true });
  // The machines that feed the others and check them, on real parts: from the bench to the machine and back, and the bench writes down what the machine did.
  await page.evaluate(() => { window.KEPT = JSON.stringify(shop.program.state); const nom = { wall: 2, flaw: 0.1, throat: 52, mix: 3.4, od: 4, hub: 1.75, thickness: 0.5, groove: 0.1, finish: 32, holes: 0.004, joints: 8, mass: 150, gap: 0.1 }, st = shop.program.state; for (const x of Object.values(st.parts)) { x.measured = { ...nom }; x.status = 'ready'; } for (const id of ['s1Tank', 'interstage', 'fuelLine', 'downcomer', 'injector']) { delete st.work[id]; st.parts[id].status = 'todo'; } });
  const JOBS = [['s1Tank', 'plate', { metal: '2219-T87 aluminum' }], ['s1Tank', 'sample', {}, 'puller'], ['s1Tank', 'mill', { wall: 2, land: 2.2, wide: 1.5 }], ['s1Tank', 'disk', { across: 1.41 }, 'jet'], ['s1Tank', 'domes', { how: 'Form it soft, then age it' }, 'spinner'], ['interstage', 'skin', { kind: 'Skin with stringers', metal: '7075-T6 aluminum' }], ['interstage', 'bend', { temper: 'Soft, then heat treat', nose: 10, angle: 90 }, 'brake'], ['fuelLine', 'tube', { metal: '304L stainless', wall: 0.05 }], ['fuelLine', 'bend', { radius: 3, fill: 'Mandrel' }, 'bender'], ['downcomer', 'flange', { blank: '321 vacuum-melted forging' }, 'saw'], ['injector', 'blank', { stock: '347 stainless, vacuum-melted forging' }, 'saw'], ['injector', 'ultra', { grid: 0.1 }, 'scanner']];
  for (const [i, [id, op, set, kind]] of JOBS.entries()) {
    const got = await page.evaluate(([id, op, set]) => { const p = shop.program, s = shop.process, m = shop.machines; for (const [q, x] of Object.entries(p.state.parts)) if (q !== id) x.status = 'ready'; else if (x.status === 'ready') x.status = 'todo'; s.open(id); shop.travel('process'); s.op[id] = op; Object.assign(s.settings(s.chosen), set); shop.frame(0.02); s.begin(s.chosen); if (!m.busy) return ['bench', s.says]; const g = m.rig, st = {}, G = (l) => g.gauges().find((x) => x.label === l).value; let ok = false; for (let t = 0; t < 300 && !ok && !g.wreck; t += 0.05) { ok = OPS.CAREFUL[m.kind](g, G, st); g.tick(0.05); } m.touched = true; shop.frame(0.02); return [m.kind, shop.at()]; }, [id, op, set]);
    if (!kind) { assert.equal(got[0], 'bench', JSON.stringify(got)); continue; } assert.deepEqual(got, [kind, 'rig'], `${id}/${op}`); await snap(page, `j${i}-${kind}`); await click(page, 'shop.machines.gauges', 'Take it out');
    const after = await page.evaluate(([id]) => { shop.frame(0.05); const a = shop.program.state.work[id]; return [a.log.at(-1), Object.keys(a.n).filter((k) => k.startsWith('mark.') && a.n[k]), shop.machines.busy]; }, [id]); assert.equal(after[0].op, op, JSON.stringify(after)); assert.deepEqual(after.slice(1), [[], false], JSON.stringify(after)); console.log(`  ${op}: ${after[0].saw}`); if (['disk', 'domes', 'bend'].includes(op)) await snap(page, `j${i}-bench`);
  }
  await page.evaluate(() => { shop.program.state = JSON.parse(window.KEPT); });
  // Something has to be fetched: drive it, hand it over, land it.
  await page.evaluate(() => { const nom = { wall: 2, flaw: 0.1, throat: 52, mix: 3.4, od: 4, hub: 1.75, thickness: 0.5, groove: 0.1, finish: 32, holes: 0.004, joints: 8, mass: 150, gap: 0.1 }, p = shop.program, first = ['s1Tank', 'downcomer', 'fuelLine']; p.state.moved = {}; for (const [id, x] of Object.entries(p.state.parts)) { x.measured = { ...nom }; x.status = first.includes(id) ? 'installed' : 'ready'; } shop.travel('hangar'); }); await page.waitForTimeout(150);
  await click(page, 'shop.hoist.panel', 'Drive the cart'); assert.equal(await page.evaluate(() => shop.at()), 'haul'); await click(page, 'shop.haul.panel', 'Put the cover on'); for (let i = 0; i < 4; i++) await click(page, 'shop.haul.panel', 'Straps');
  const ride = await page.evaluate(() => { const h = shop.haul, d = h.drive, k = h.keys, way = window.WAY(d); k.raise = 1; for (let i = 0; i < 70; i++) shop.frame(0.05); k.raise = 0; for (const [n, [x, z]] of way.entries()) for (let i = 0; i < 4000; i++) { const dx = x - d.x, dz = z - d.z, far = Math.hypot(dx, dz); if (far < (n === way.length - 1 ? 0.4 : 1.3)) break; let off = Math.atan2(-dx, -dz) - d.yaw; off = Math.atan2(Math.sin(off), Math.cos(off)); k.steer = -Math.max(-1, Math.min(1, off * 2)); k.go = Math.abs(off) > 0.5 ? 0.14 : Math.min(0.45, 0.12 + far * 0.2); shop.frame(0.05); } k.go = k.steer = 0; k.raise = -1; for (let i = 0; i < 90; i++) shop.frame(0.05); k.raise = 0; return [d.id, d.waiting, [...d.marks]]; });
  assert.deepEqual(ride.slice(1), [false, []], JSON.stringify(ride)); await snap(page, 'o7-dock'); await click(page, 'shop.haul.panel', 'Hand it over'); assert.ok(await page.evaluate((id) => !shop.program.away(id), ride[0]));
  await skip(page, 0.3); const hung = await page.evaluate(() => { const h = shop.hoist, id = h.next; h.keys.along = h.crane ? 0 : 1; for (let i = 0; i < 400 && !h.crane && h.next === id; i++) shop.frame(0.05); h.keys.along = 0; return [id, !!h.crane]; }); if (hung[1]) assert.deepEqual(await land(page), [true, '', []]); assert.ok(await page.evaluate((id) => shop.program.installed(id), hung[0]), hung[0]);
  } else if (which === 'hands') {
  page = await open(false); const press = presser(page); await page.evaluate(() => { shop.command('stop'); shop.program.state.books.cash = 1e6; });
  // The mill: the lathe hands the flange over, a wheel moves the table, the lever feeds the quill.
  const raw = await page.evaluate(() => { shop.process.trace = null; const l = shop.lathe.lathe, was = l.eccentric; for (let k = 0; k < 40; k++) { let best = -1, at = 0; for (let i = 0; i < 180; i++) { l.spin = i * Math.PI / 90; if (l.needle > best) { best = l.needle; at = l.spin; } } if (best < 0.0005) break; l.spin = at; l.tap(best > 0.003); } const now = l.eccentric; shop.lathe.handIn(); return [was, now]; }); assert.ok(raw[0] > 0.003 && raw[1] < 0.001, `centering the blank: ${raw}`); await page.waitForTimeout(200); assert.ok(await page.evaluate(() => !!shop.program.state.turned && !shop.program.state.parts.loxFlange.measured.od), 'the flange still needs its holes');
  const crank = async (find, turns) => { const [x, y] = await spot(page, find); await page.mouse.move(x + 26, y); await page.mouse.down(); for (let i = 1; i <= 24 * Math.abs(turns); i++) { const a = i * 0.2618 * Math.sign(turns); await page.mouse.move(x + 26 * Math.cos(a), y + 26 * Math.sin(a)); } await page.mouse.up(); };
  const x0 = await page.evaluate(() => shop.mill.mill.x); await crank('shop.mill.wheels.x.parent', 1); const slid = await page.evaluate((x) => shop.mill.mill.x - x, x0); assert.ok(slid > 0.17 && slid < 0.23, `one turn moved the table ${slid}`);
  await crank('shop.mill.wheels.z.parent', 0.25); assert.ok(await page.evaluate(() => shop.mill.mill.z > 0.2), 'the lever lowers the quill'); await snap(page, '4h-mill');
  await page.evaluate(() => { const m = shop.mill.mill, { middle: c } = m; Object.assign(m, { z: 0 }); for (let i = 0; i < 6; i++) m.holes.push({ x: c.x + 1.5 * Math.cos(i * Math.PI / 3), y: c.y + 1.5 * Math.sin(i * Math.PI / 3), deep: 0.6, spotted: true }); shop.mill.handIn(); });
  assert.ok(await page.evaluate(() => shop.program.state.parts.loxFlange.measured.holes < 0.0015 && !shop.program.state.turned), 'handed in from the mill'); await page.evaluate(() => { const f = shop.program.state.parts.loxFlange; f.status = 'todo'; f.maker = ''; f.measured = {}; });
  // Picking things up: a plain drag turns the part, Shift moves it, and it goes back.
  await page.evaluate(() => { shop.program.step('valves', 'body', { metal: '347 stainless' }); Object.assign(shop.program.state.work.valves.n, { ball: true, finish: 4, seal: 'Kel-F', squeeze: 0.009 }); shop.travel('process'); shop.process.open('valves'); }); await page.waitForTimeout(250);
  const pose = () => page.evaluate(() => { const { position: p, quaternion: q } = shop.process.stage; return [p.x, p.y, q.w]; }), pull = async (from, dx, dy) => { await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(from[0] + dx, from[1] + dy, { steps: 8 }); await page.waitForTimeout(80); await page.mouse.up(); };
  const rest = await pose(), hold = await spot(page, 'shop.process.stage'); await pull(hold, 60, 25); const spunRound = await pose(); assert.ok(Math.abs(spunRound[2]) < 0.99 && Math.abs(spunRound[0] - rest[0]) < 0.01, `turned ${spunRound}`);
  await page.keyboard.down('Shift'); await pull(hold, 50, -40); await page.keyboard.up('Shift'); const carried = await pose(); assert.ok(carried[0] > rest[0] + 0.03 && carried[1] > rest[1] + 0.02 && Math.abs(carried[2] - spunRound[2]) < 1e-6, `moved ${carried}`); await snap(page, '4i-inspect');
  await press(642, 824); assert.deepEqual((await pose()).map((v) => +v.toFixed(3)), rest.map((v) => +v.toFixed(3)), 'the button puts it back');
  // Stack the valve: the bottom seal has to be turned over by hand first if it lies the wrong way.
  await page.evaluate(() => { shop.process.op.valves = 'stack'; shop.process.begin(shop.process.chosen); }); await page.waitForTimeout(400);
  for (let i = 0; i < 4; i++) {
    const from = await spot(page, `shop.process.stand.loose[${i}].body`), to = await page.evaluate(() => { const g = shop.process.stand, p = g.root.localToWorld(g.at.clone().setY(1.2)).project(shop.camera), r = document.querySelector('canvas').getBoundingClientRect(); return [r.x + (p.x + 1) / 2 * r.width, r.y + (1 - p.y) / 2 * r.height]; });
    await page.evaluate((i) => { const g = shop.process.stand, l = g.loose[i]; const put = g.put.bind(g); g.put = (q) => { if (q === l) l.body.position.set(g.at.x, 1.25, g.at.z); put(q); g.put = put; }; }, i); // the mouse moves in a flat plane, so finish the reach
    await page.mouse.move(...from); await page.mouse.down(); await page.waitForTimeout(60); assert.ok(await page.evaluate((i) => shop.process.stand.loose[i].held, i), `picked up piece ${i}`); await page.mouse.move(...to, { steps: 6 }); await page.waitForTimeout(60); await page.mouse.up(); await page.waitForTimeout(350);
  }
  const stacked = await page.evaluate(() => shop.process.stand.map); assert.deepEqual(stacked.map(Math.abs), [1, 2, 3, 4], String(stacked)); await snap(page, '4j-stack');
  await press(480, 656); assert.equal(await page.evaluate(() => shop.program.state.work.valves.n.stacked), true, await page.evaluate(() => JSON.stringify([shop.process.says, shop.process.trace?.op.id, shop.program.state.work.valves])));
  // The bench lever, for a tube packed with sand.
  await page.evaluate(() => { shop.program.step('fuelLine', 'tube', { metal: '321 stainless', wall: 0.05 }); shop.process.open('fuelLine'); shop.process.op.fuelLine = 'bend'; shop.process.set['fuelLine/bend'] = { radius: 3, fill: 'Sand' }; shop.process.begin(shop.process.chosen); }); await page.waitForTimeout(250);
  const [lx, ly] = await spot(page, 'shop.process.bender.root'); await page.mouse.move(lx + 90, ly); await page.mouse.down(); for (let i = 1; i <= 20; i++) await page.mouse.move(lx + 90 * Math.cos(i * 0.082), ly - 90 * Math.sin(i * 0.082)); await page.mouse.up(); await snap(page, '4k-bend');
  const lever = await page.evaluate(() => shop.process.trace.turn); assert.ok(lever > 85 && lever < 103, `the lever read ${lever}`); await press(480, 656); assert.ok(await page.evaluate((l) => { const a = shop.program.state.work.fuelLine.n.angle; return a < l && a > l - 8; }, lever), 'it sprang back');
  await page.evaluate(() => { shop.program.scrap('valves'); shop.program.scrap('fuelLine'); });

  } else if (which === 'mission') {
  page = await open(false);
  /** Click a spot on a screen in the world, in that screen's own pixels. */
  const tap = async (name, x, y) => { await page.waitForTimeout(120); const at = await page.evaluate(([n, px, py]) => { const p = shop.space[n], m = p.mesh, { width, height } = m.geometry.parameters, o = m.position.clone().set((px / p.w - 0.5) * width, (0.5 - py / p.h) * height, 0); m.updateWorldMatrix(true, false); shop.camera.updateWorldMatrix(true, false); m.localToWorld(o).project(shop.camera); const r = document.querySelector('canvas').getBoundingClientRect(); return [r.left + (o.x + 1) / 2 * r.width, r.top + (1 - o.y) / 2 * r.height]; }, [name, x, y]); await page.mouse.click(...at); await page.waitForTimeout(120); };
  await page.click('nav [data-place=space]'); await page.waitForTimeout(300);
  await tap('console', 300, 372); await tap('console', 795, 581); assert.equal(await page.evaluate(() => shop.program.state.deal?.id), 'peregrine', 'signed by hand');
  await tap('console', 255, 813); assert.ok(await page.evaluate(() => shop.space.says.length > 0), 'the untouched plan is refused out loud');
  const turned = await page.evaluate(() => shop.space.yaw), mid = await page.evaluate(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * 0.42]; });
  await page.mouse.move(...mid); await page.waitForTimeout(80); await page.mouse.down(); for (let i = 1; i <= 8; i++) { await page.mouse.move(mid[0] + i * 12, mid[1]); await page.waitForTimeout(30); } await page.mouse.up(); assert.ok(await page.evaluate((y) => Math.abs(shop.space.yaw - y) > 0.1, turned), 'dragging turns the model');
  // A good plan, a good lander and a finished rocket.
  await page.evaluate(() => { const { program: p } = shop, d = p.state.deal; shop.command('stop'); Object.assign(d.plan, { fuel: 2400, size: 13, dv1: 3110, lead: 116.75, spare: 40 }); d.plan.fuel = 2500; Object.assign(d.gear, { altimeter: 'Both, compared', jump: 'Check it against the map', cap: 'Pulled, and signed for', gyros: 'Two, swap without stopping', valve: 'Two in line, shaken first', eyes: 'Laser scanner', touch: 'A leg feels a bump under 30 m', legs: 4, brake: 520, gate: 140, drop: 1.5 });
    const nom = { wall: 2, flaw: 0.1, throat: 52, mix: 3.4, od: 4, hub: 1.75, thickness: 0.5, groove: 0.1, finish: 32, holes: 0.1, joints: 8, mass: 150, gap: 0.1, drift: 0 }; for (const [id, part] of Object.entries(p.state.parts)) { part.measured = { ...nom, ...(id === 's2Tank' ? { wall: 1.5 } : id === 'loxFlange' ? { holes: 0.004 } : {}) }; part.status = 'installed'; } p.state.bolts.fill(100); });
  await page.waitForTimeout(300); await tap('console', 255, 813); assert.equal(await page.evaluate(() => shop.space.phase), 'fly'); await skip(page, 17); assert.equal(await page.evaluate(() => shop.space.phase), 'land'); await snap(page, 'm1-landing'); await skip(page, 150);
  assert.ok(await page.evaluate(() => shop.space.result?.ok), JSON.stringify(await page.evaluate(() => shop.space.result))); await snap(page, 'm2-rehearsed'); await page.evaluate(() => shop.space.settle());
  // For real: off the pad, after the ship, one nudge, down.
  await page.evaluate(() => shop.board.onRollOut()); await skip(page, 18); assert.ok(await page.evaluate(() => shop.site.standing)); await snap(page, 'm3-pad');
  await page.evaluate(() => { shop.launch.count.launch = () => ({ faults: [], prop: 1, hold: 3 }); shop.launch.go(); }); await skip(page, 70); assert.ok(await page.evaluate(() => shop.launch.result?.ok), JSON.stringify(await page.evaluate(() => shop.launch.result?.cause)));
  const cash = await page.evaluate(() => { const c = shop.program.state.books.cash; shop.launch.onFollow(); return c; }); await skip(page, 6); assert.equal(await page.evaluate(() => shop.space.phase), 'trim'); await snap(page, 'm4-nudge');
  await page.evaluate(() => { const s = shop.space, score = () => { const t = s.compute().trip; return t.hit === 'moon' ? 1e6 - t.near : t.missed ? 1e12 : Math.abs(t.near - 11e4); }; let best = score(); for (let step = 16; step > 0.05; step /= 2) for (let k = 0; k < 5; k++) for (const [a, l] of [[step, 0], [-step, 0], [0, step], [0, -step]]) { const was = { ...s.nudge }; s.nudge.along += a; s.nudge.left += l; const n = score(); if (n < best && Math.hypot(s.nudge.along, s.nudge.left) < 40) best = n; else Object.assign(s.nudge, was); } });
  await page.waitForTimeout(200); await tap('console', 255, 808); assert.equal(await page.evaluate(() => shop.space.phase), 'fly', 'the button carries on'); await skip(page, 180);
  assert.ok(await page.evaluate(() => shop.space.result?.ok), JSON.stringify(await page.evaluate(() => shop.space.result))); await page.evaluate(() => shop.space.settle());
  const after = await page.evaluate(() => { const { state } = shop.program; return [state.books.cash, state.done, state.deal, state.onPad]; }); assert.ok(after[0] > cash + 30000, `${cash} to ${after[0]}`); assert.deepEqual(after.slice(1), [['peregrine'], null, false]);
  } else {
  page = await open(true);
  await page.waitForFunction(() => document.querySelector('#VRButton')?.textContent.includes('ENTER VR'));
  await page.click('#VRButton'); await page.waitForTimeout(800);
  /** Put a controller at a world point, pointing the way the player faces. */
  await page.evaluate(() => {
    window.hand = (side, p) => { const at = p.clone(); shop.rig.updateWorldMatrix(true, false); shop.rig.worldToLocal(at); const c = device.controllers[side]; c.position.set(at.x, at.y, at.z); c.quaternion.set(0, 0, 0, 1); };
    window.world = (o, x = 0, y = 0, z = 0) => { o.updateWorldMatrix(true, false); return o.localToWorld(o.position.clone().set(x, y, z)); };
    shop.travel('lathe');
  });
  await page.waitForTimeout(500);
  const vrTurn = await page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), l = shop.lathe.lathe, x = l.x, pivot = shop.lathe.wheels.x.parent;
    l.running = true;
    const at = (a) => hand('right', world(pivot, 0.075 * Math.cos(a), 0.075 * Math.sin(a), 0.03));
    at(0); await wait(250); device.controllers.right.updateButtonValue('trigger', 1); await wait(250);
    for (let i = 1; i <= 24; i++) { at(-i * 2 * Math.PI / 24); await wait(110); }
    device.controllers.right.updateButtonValue('trigger', 0); await wait(150);
    return x - l.x;
  });
  assert.ok(vrTurn > 0.085 && vrTurn < 0.115, `one hand turn in VR moved the tool ${vrTurn}`);
  await snap(page, '13-vr-lathe');
  // On foot with the left stick: ask for the bench, follow the way there, and it wakes when you reach it.
  const strolled = await page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), pad = device.controllers.left; shop.walk(true); shop.travel('mill'); if (shop.at() !== 'floor') return `carried to ${shop.at()}`; const goal = shop.zones().find((z) => z.key === 'mill'); let last = null, jump = 0;
    for (let i = 0; i < 700 && shop.at() !== 'mill'; i++) { const p = shop.camera.getWorldPosition(shop.camera.position.clone()); if (last) jump = Math.max(jump, Math.hypot(p.x - last.x, p.z - last.z)); last = p; const w = shop.ground.path([p.x, p.z], [goal.x, goal.z]), n = w.find((q, i) => i && Math.hypot(q[0] - p.x, q[1] - p.z) > 0.3) ?? w[w.length - 1], m = shop.camera.matrixWorld.elements, yaw = Math.atan2(m[8], m[10]), a = Math.atan2(n[0] - p.x, n[1] - p.z) - yaw; pad.updateAxes('thumbstick', Math.sin(a), Math.cos(a)); await wait(40); }
    pad.updateAxes('thumbstick', 0, 0); await wait(200); shop.walk(false); return shop.at() === 'mill' ? jump < 1 ? 'walked' : `jumped ${jump}` : `stuck at ${JSON.stringify(last)}`;
  });
  assert.equal(strolled, 'walked'); await snap(page, '13b-vr-walked');
  await page.evaluate(() => shop.travel('bench')); await page.waitForTimeout(400);
  const soldered = await page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), b = shop.bench, { left, right } = device.controllers;
    hand('right', world(b.iron)); hand('left', world(b.wire)); await wait(250); right.updateButtonValue('trigger', 1); left.updateButtonValue('trigger', 1); await wait(250);
    if (b.iron.parent === b.root || b.wire.parent === b.root) return 'tools not picked up';
    // Tools sit 3 cm ahead of the hand and reach 15 cm further.
    const pin = world(b.pins[2].spot); const touch = (side) => { const p = pin.clone(); p.z += 0.18; hand(side, p); };
    hand('left', pin.clone().setY(1.5)); touch('right');
    for (let i = 0; i < 100 && b.board.joints[2].temp < 220; i++) await wait(30);
    touch('left'); for (let i = 0; i < 200 && b.board.joints[2].solder < 0.8; i++) await wait(15);
    const state = b.board.state(2); hand('left', pin.clone().setY(1.5)); hand('right', pin.clone().setY(1.5)); await wait(150);
    right.updateButtonValue('trigger', 0); left.updateButtonValue('trigger', 0); await wait(200);
    return b.iron.parent === b.root ? state : 'iron was not put down';
  });
  assert.equal(soldered, 'good', soldered); await snap(page, '14-vr-bench');
  await page.evaluate(() => { const p = shop.program; p.step('downcomer', 'stock', { metal: '321 stainless' }); p.step('downcomer', 'roll', { dia: 4.5 }); p.step('downcomer', 'purge', { min: 15 }); shop.travel('process'); const s = shop.process; s.open('downcomer'); s.op.downcomer = 'seam'; s.set['downcomer/seam'] = { amps: 45 }; s.begin(s.chosen); }); await page.waitForTimeout(400);
  const vrSeam = await page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), s = shop.process, from = world(s.tool), at = (x) => { const p = from.clone(); p.x += x; p.z += 0.05; hand('right', p); };
    const { render } = shop.renderer; shop.renderer.render = () => {}; await wait(300); // see blind()
    const g = s.torch.tig, { right } = device.controllers; g.grind(); g.flow = 18; for (let i = 0; i < 5; i++) g.tack();
    at(0); await wait(250); right.updateButtonValue('squeeze', 1); right.updateButtonValue('trigger', 1); for (let i = 0; i < 100 && g.puddle < 6; i++) await wait(20);
    const t = performance.now(); while (performance.now() - t < 7900) { at((performance.now() - t) / 1000 * 0.067); await wait(20); }
    for (let k = 9; k >= 0; k--) { right.updateButtonValue('trigger', k / 10); await wait(50); } for (let i = 0; i < 200 && (g.arc || g.post); i++) await wait(20);
    right.updateButtonValue('squeeze', 0); await wait(150); if (shop.hands.hands.some((h) => h.held || h.down.size)) throw new Error('the torch is still in the hand'); s.finish(s.chosen, s.torch.result()); shop.renderer.render = render; await wait(100); return shop.program.state.work.downcomer.log.at(-1);
  });
  assert.equal(vrSeam.op, 'seam'); assert.match(vrSeam.saw, /^An even bead/, JSON.stringify(vrSeam)); await snap(page, '15-vr-weld');
  // Hold a part in one hand, then two.
  const vrHold = await page.evaluate(async () => {
    const wait = async () => { for (let n = 0; n < 4; n++) await new Promise((r) => shop.renderer.xr.getSession().requestAnimationFrame(r)); }, /* frames, not milliseconds */ s = shop.process, { left, right } = device.controllers, V = s.stage.position, at = () => world(s.stage);
    s.trace = null; s.back(); await wait(250); const seen = s.root.position.clone(); let start = null; s.stage.traverse((o) => { if (!start && o.isMesh) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; start = world(o, (b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2); start.y -= 0.004; } }); void seen; hand('right', start.clone().setZ(start.z + 0.25)); await wait(250); right.updateButtonValue('trigger', 1); await wait(250);
    const first = at(); const up = start.clone().setZ(start.z + 0.25); up.y += 0.2; up.x += 0.1; hand('right', up); await wait(250); const moved = at().sub(first);
    // Roll the wrist a quarter turn: the part rolls with it.
    const before = s.stage.quaternion.clone(); right.quaternion.set(0, 0, Math.SQRT1_2, Math.SQRT1_2); await wait(250); const rolled = 2 * Math.acos(Math.min(1, Math.abs(before.dot(s.stage.quaternion)))) * 57.3; right.quaternion.set(0, 0, 0, 1); await wait(250);
    // The second hand takes hold too, and swinging it round turns the part.
    const p = up.clone(); p.x -= 0.3; const near = world(s.stage), l = start.clone().sub(first).add(near); l.x -= 0.1; hand('left', l); await wait(250); left.updateButtonValue('trigger', 1); await wait(250); const both = s.shop.hands.hands.filter((h) => h.held?.object === s.stage).length, q = s.stage.quaternion.clone(), jump = at().distanceTo(near); l.y += 0.15; hand('left', l); await wait(250); const steered = 2 * Math.acos(Math.min(1, Math.abs(q.dot(s.stage.quaternion)))) * 57.3;
    left.updateButtonValue('trigger', 0); await wait(150); const still = at(); await wait(150); const drift = at().distanceTo(still); right.updateButtonValue('trigger', 0); await wait(150); void V;
    return { x: moved.x, y: moved.y, rolled, both, jump, steered, drift };
  });
  assert.ok(Math.abs(vrHold.x - 0.1) < 0.02 && Math.abs(vrHold.y - 0.2) < 0.02, `carried ${JSON.stringify(vrHold)}`); assert.ok(vrHold.rolled > 80 && vrHold.rolled < 100, `rolled ${JSON.stringify(vrHold)}`); assert.equal(vrHold.both, 2, JSON.stringify(vrHold)); assert.ok(vrHold.jump < 0.03 && vrHold.steered > 15 && vrHold.drift < 0.01, JSON.stringify(vrHold)); await snap(page, '16-vr-hold');
  // The test stand in the headset: the desk camera draws its own picture in the middle of a VR frame.
  await page.evaluate(() => { for (const p of Object.values(shop.program.state.parts)) p.status = 'ready'; shop.program.state.stand.cleared.igniter = true; shop.proving.id = 'igniter'; shop.travel('stand'); }); await page.waitForTimeout(600);
  const vr = await page.evaluate(async () => { const P = shop.proving; P.mount(); P.go('run'); const y = P.yard; let shots = 0; const was = y.shoot.bind(y); y.shoot = (...a) => { const had = y.filmed; was(...a); if (y.filmed < had) shots++; }; for (let i = 0; i < 100 && !shots; i++) await new Promise((r) => setTimeout(r, 200)); return [shop.renderer.xr.isPresenting, shop.renderer.xr.enabled, shots > 0]; }); assert.deepEqual(vr, [true, true, true]); await snap(page, '17-vr-stand');
  // The bracket in the engineering office is a real thing to pick up.
  const vrPart = await page.evaluate(async () => { const wait = (ms) => new Promise((r) => setTimeout(r, ms)), E = shop.engineering, { right } = device.controllers; shop.travel('eng'); for (let i = 0; i < 100 && (E.busy || !E.view); i++) await wait(50); await wait(200); const b = E.body, g = b.geometry; let k = 0; const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i) - 30, p.getY(i)) < Math.hypot(p.getX(k) - 30, p.getY(k))) k = i; const at = world(b, p.getX(k), p.getY(k), p.getZ(k)); hand('right', at); await wait(250); right.updateButtonValue('trigger', 1); await wait(250); const from = world(E.model); at.y += 0.15; hand('right', at); await wait(250); const up = world(E.model).y - from.y, held = shop.hands.hands.some((h) => h.held?.object === E.model); right.updateButtonValue('trigger', 0); await wait(100); return { up, held, shown: b.layers.isEnabled(0) }; });
  assert.ok(vrPart.held && vrPart.shown && Math.abs(vrPart.up - 0.15) < 0.02, JSON.stringify(vrPart));
  }
  assert.deepEqual(problems, []);
  console.log(`${which} play-through passed.`);
} finally {
  if (['office', 'stand', 'eng', 'inquiry'].includes(which)) rmSync(scratch, { recursive: true, force: true }); if (problems.length) console.log(problems.slice(0, 5).join('\n')); await browser.close(); await server.close(); }
