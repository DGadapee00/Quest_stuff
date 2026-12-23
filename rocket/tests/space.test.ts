import test from 'node:test';
import assert from 'node:assert/strict';
import { fly } from '../src/sim/flight';
import { BUDGET } from '../src/sim/money';
import { GEAR, ground, startGear, type Gear } from '../src/sim/space/descent';
import { MISSIONS, SITES, bill, kickDv, liftOf, mission, moonward, refusal, siteOf, spin, stack } from '../src/sim/space/missions';
import { DAY, MU_E, PARK, RE, coast, depart, raise, reach, trim } from '../src/sim/space/path';
import { NO_SLIP, TRIM_AT, deal, slipOf, voyage, type Deal } from '../src/sim/space/voyage';
import { perfect } from './helpers';

const GOOD: Gear = { altimeter: 'Both, compared', jump: 'Check it against the map', cap: 'Pulled, and signed for', gyros: 'Two, swap without stopping', valve: 'Two in line, shaken first', eyes: 'Laser scanner', touch: 'A leg feels a bump under 30 m', legs: 4, brake: 520, gate: 140, drop: 1.5 };
/** A plan a careful player could make. */
function good(id: string, change: Partial<Gear> = {}): Deal {
  const d = deal(id), m = mission(id), p = d.plan; d.gear = { ...GOOD, ...(id === 'bluemoon' ? { brake: 760, legs: 7 } : {}), ...change };
  if (m.kind === 'polar') p.site = 'vandenberg'; if (m.kind === 'geo') p.site = 'kourou';
  if (moonward(m)) { p.dv1 = 3110; p.lead = 116.75; } else if (m.kind !== 'low') { const [a, b] = raise(m.height, m.kind === 'geo' ? siteOf(p).lat : 0); p.dv1 = Math.round(a); p.dv2 = Math.round(b); }
  while (m.kind !== 'low' && kickDv(p, m) < p.dv1 + p.dv2 + 3) p.fuel += 10; p.size = Math.ceil((stack(p, m) / (liftOf(siteOf(p), m.kind === 'polar') - 5)) * 2) / 2; return d;
}

test('the numbers match the textbook', () => {
  const [a, b] = raise(35786e3); assert.ok(Math.abs(a - 2427) < 5 && Math.abs(b - 1467) < 8, `${a} ${b}`); assert.ok(Math.abs(reach(a) - 35786e3) < 2e3);
  assert.ok(raise(35786e3, 28.5)[1] > raise(35786e3, 5.2)[1] + 300, 'a tilted orbit costs more to flatten');
  const free = coast({ t: 0, x: RE + PARK, y: 0, vx: 0, vy: Math.sqrt(MU_E / (RE + PARK)) }, 5400 * 3); assert.ok(Math.abs(Math.hypot(free.end.x, free.end.y) - RE - PARK) < 500, 'a parking orbit stays put');
});
test('the Moon is about 3.1 km/s and four or five days away', () => {
  const t = coast(depart(116.75, 3110)); assert.ok(!t.hit && !t.missed); assert.ok(t.near > 60e3 && t.near < 160e3, `${t.near}`); assert.ok(t.end.t > 3 * DAY && t.end.t < 5.5 * DAY);
  assert.ok(coast(depart(116.75, 2900)).missed || coast(depart(116.75, 2900)).hit === 'earth'); assert.ok(coast(depart(60, 3110)).missed);
});
test('a path into the Moon says how deep it would have gone', () => {
  // Aim lower and lower: the low point has to slide down smoothly, through the ground.
  const near = [116.75, 116.95, 117.15, 117.35, 117.55, 117.75].map((lead) => coast(depart(lead, 3110))), step = near.slice(1).map((t, i) => Math.abs(t.near - near[i].near));
  assert.ok(near.some((t) => t.hit === 'moon') || near[0].near > 0); for (const s of step) assert.ok(s > 20e3 && s < 120e3, near.map((t) => `${t.hit} ${Math.round(t.near / 1000)}`).join(', '));
});
for (const m of MISSIONS) test(`${m.name} can be done, and paid for`, () => {
  const d = good(m.id), v = voyage(d); assert.equal(refusal(d.plan, m), null); assert.ok(v.over?.ok, JSON.stringify(v.over));
  const p = perfect(); if (m.id !== 'watcher') p.state.deal = d; assert.ok(fly(p.state).ok, 'the rocket lifts it');
  const owe = m.id === 'watcher' ? p.value : bill(d.plan, m, p.value); assert.ok(owe < BUDGET * 0.75, `${m.id} costs ${owe}`); assert.ok(m.pay > owe * 1.2 || m.id === 'watcher', `${m.id} pays ${m.pay} for ${owe}`);
  if (m.kind === 'lander') for (let seed = 1; seed < 30; seed++) { const w = voyage(d, NO_SLIP, undefined, seed); assert.ok(w.over?.ok, `${seed}: ${JSON.stringify(w.over)}`); }
});
test('a rocket that is too small never gets there', () => { const p = perfect(); p.state.deal = good('griffin'); p.state.deal.plan.size *= 0.8; const f = fly(p.state); assert.ok(!f.ok); assert.match(f.cause!, /propellant/); });
test('where you launch from matters', () => {
  const p = good('mapper').plan; p.site = 'cape'; assert.match(refusal(p, mission('mapper'))!, /houses/); assert.ok(spin(SITES[1], false) > spin(SITES[3], false) + 150);
  const d = good('relay'); d.plan.site = 'kodiak'; assert.match(voyage(d).over!.why, /level out/);
});

const crash: [string, Partial<Gear>, RegExp, boolean?][] = [
  ['griffin', { jump: 'Throw the reading out' }, /3 km cliff/], ['peregrine', { altimeter: 'Laser', cap: 'Still in' }, /safety pin/], ['peregrine', { touch: 'A leg feels the first bump' }, /legs swung out/], ['peregrine', { altimeter: 'Radar', jump: 'Believe every reading' }, /false echo/],
  ['peregrine', { brake: 300 }, /too short to stop/], ['peregrine', { drop: 4 }, /built for 2/], ['peregrine', { touch: 'The height reads zero', drop: 1.5 }, /dust/], ['bluemoon', { legs: 2.5, eyes: 'Cameras' }, /span could not hold/], ['bluemoon', { eyes: 'Cameras' }, /dark/], ['peregrine', { eyes: 'Nothing' }, /mark|slope/], ['peregrine', { brake: 1000, gate: 1000 }, /ran|used it up|dry/i],
  ['peregrine', { gyros: 'One, restarts if it faults' }, /took the engine with it/, true], ['peregrine', { valve: 'One, leak checked once' }, /leak checked/, true],
];
for (const [id, change, why, lucky] of crash) test(`${id}: ${JSON.stringify(change)} goes wrong, and says why`, () => {
  const d = good(id, change), runs = lucky ? Array.from({ length: 20 }, (_, i) => voyage(d, NO_SLIP, undefined, i + 1)) : [voyage(d)], bad = runs.filter((v) => !v.over!.ok);
  assert.ok(lucky ? bad.length > 7 && bad.length < 20 : bad.length === 1, JSON.stringify(runs[0].over)); assert.match(bad[0].over!.why, why); if (lucky) assert.ok(voyage(d).over!.ok, 'a rehearsal does not know that parts break');
});
test('nobody lands with the settings it comes with', () => { for (const id of ['peregrine', 'griffin', 'bluemoon']) assert.ok(!voyage(good(id, startGear())).over!.ok); assert.deepEqual(Object.keys(startGear()).sort(), GEAR.map((g) => g.id).sort()); });
test('sloppy guidance throws the path off, and a small nudge fixes it', () => {
  const d = good('prospector'), slip = slipOf(0.09, 4), off = voyage(d, slip, undefined, 4); assert.ok(!off.over!.ok, JSON.stringify(off.over)); d.plan.spare = 60;
  // Hunt for it the way a person would: try, look, try again.
  let best = { along: 0, left: 0 }, miss = Infinity; const score = (n: typeof best) => { const t = voyage(d, slip, n, 4).trip!; return t.hit === 'moon' ? 1e6 - t.near : t.missed ? 1e12 : Math.abs(t.near - 110e3); };
  for (let step = 16; step >= 0.1; step /= 2) for (let k = 0; k < 6; k++) { let moved = false; for (const [a, l] of [[step, 0], [-step, 0], [0, step], [0, -step]]) { const n = { along: best.along + a, left: best.left + l }, s = score(n); if (s < miss && Math.hypot(n.along, n.left) < 60) { miss = s; best = n; moved = true; } } if (!moved) break; }
  const v = voyage(d, slip, best, 4); assert.ok(v.over!.ok, `${JSON.stringify(best)} ${JSON.stringify(v.over)}`); d.plan.spare = 0; if (Math.hypot(best.along, best.left) > 0.1) assert.match(voyage(d, slip, best, 4).over!.why, /kept 0/);
  assert.ok(TRIM_AT < DAY); const s = depart(100, 3100), n = trim(s, 3, 4); assert.ok(Math.abs(Math.hypot(n.vx - s.vx, n.vy - s.vy) - 5) < 1e-6);
});
test('a mission pays once it works, and a failed one still costs', () => {
  const p = perfect(); p.state.books.cash = BUDGET; p.state.deal = good('peregrine'); const owe = p.cost; assert.ok(owe > 0); assert.ok(p.rollOut()); p.revert('missed'); assert.equal(p.state.books.cash, BUDGET - owe); assert.equal(p.state.deal!.id, 'peregrine', 'they will try again');
  assert.ok(p.rollOut()); p.revert('orbit'); assert.equal(p.state.books.cash, BUDGET - 2 * owe + mission('peregrine').pay); assert.equal(p.state.deal, null); assert.deepEqual(p.state.done, ['peregrine']);
  p.sign('mapper'); assert.ok(p.grounded); assert.ok(!p.rollOut());
});
test('the ground is level at the mark', () => { for (const s of ['flat', 'crater', 'pole']) assert.ok(Math.abs(ground(s, 0)) < 1); assert.ok(ground('crater', -60e3) > 2900); });
