import { bagOp, dial, dryOp, fault, leakOp, num, pick, yes, type Notes, type Recipe } from './process';
import { weldOf } from '../tig';

/** Methane from the tank to nine engines. Short, bent, cold and full of fuel. */
const PSI = 60, PROOF = 90, SHORTER = 0.22;
const tube = (n: Notes) => !n.metal && 'There is no tube.';
const joined = (n: Notes) => !yes(n, 'joined') && 'It is still in pieces.';
export const fuelLine: Recipe = {
  id: 'fuelLine', title: 'Methane feed line',
  drawing: ['FL-120 rev A. Methane feed, tank to engines', 'Fluid: liquid methane, -259 °F', `Steady ${PSI} psi. Proof ${PROOF} psi, 5 min`, 'Two bends of 90° ±1, then nine branches of equal length', 'Clears the oxygen line by 2 in or more', `It shrinks ${SHORTER} in when cold`, 'Lowest natural frequency well clear of 35 Hz', 'Stops anything bigger than 0.015 in', 'Methane in air burns from 5 to 15 percent', 'No sparks, no pockets, no guessing'],
  ops: [
    { id: 'tube', name: 'Pick the tube', group: 'Tube', knobs: [pick('metal', 'Metal', 'Copper', '4130 steel', '6061-T6 aluminum', 'PEX plastic', '304L stainless'), dial('wall', 'Wall', 'in', 0.01, 0.12, 0.005, 3)], run: (n, k) => { n.angle = 0; n.metal = String(k.metal); n.wall = Number(k.wall); return `Two lengths of ${k.metal}.`; }, tip: 'it gets bent, welded, frozen and shaken. Not many metals take all four.' },
    { id: 'bend', name: 'Bend it', group: 'Tube', hand: 'bend', blocked: tube, card: (n) => ({ angle: 90, metal: String(n.metal) }), knobs: [dial('radius', 'Bend radius', 'diameters', 0.5, 5, 0.25, 2), pick('fill', 'Inside while bending', 'Nothing', 'Sand', 'Mandrel')], run: (n, k, h, c) => { if (n.metal === '6061-T6 aluminum' && Number(k.radius) < 3) return { saw: 'The outside of the bend cracked right across.', scrap: 'T6 aluminum cannot be bent that tight.' }; n.radius = Number(k.radius); n.kink = k.fill === 'Nothing' || Number(k.radius) < 1.5; n.sand = k.fill === 'Sand'; const back = 0.02 + 0.006 * Number(k.radius) + 0.01 * c.luck(6); n.angle = typeof k.angle === 'number' ? k.angle : h.turn === undefined ? 90 : Math.max(num(n, 'angle'), h.turn * (1 - back)); return `${n.kink ? 'The inside of the bend has gone a little flat.' : 'Round all the way.'} It sprang back when you let go. The protractor says ${num(n, 'angle').toFixed(1)}°.`; }, tip: 'it always springs back a little, and you can bend more but never less. Tight bends steal pressure from the pump. Hollow tubes fold unless something holds them open. With a mandrel it goes on the tube bender. Without one, bend it at the bench.' },
    { id: 'flex', name: 'Let it move', group: 'Tube', blocked: tube, knobs: [pick('how', 'Joint', 'Rigid', 'Rubber hose', 'Gimbaled bellows'), dial('cold', 'Install it stretched by', 'in', 0, 0.4, 0.02, 2)], run: (n, k) => { n.flex = String(k.how); n.pre = Number(k.cold); return 'In place.'; }, tip: 'it will be shorter in an hour. Rubber is glass at that temperature.' },
    { id: 'manifold', name: 'Make the branches', group: 'Tube', blocked: tube, knobs: [pick('how', 'Nine branches', 'Straight row, tapped along one side', 'Ring, all the same length')], run: (n, k) => { n.ring = k.how === 'Ring, all the same length'; return 'Nine stubs, capped.'; }, tip: 'if one engine is farther along the pipe, it gets less.' },
    { id: 'screen', name: 'Fit the filter', group: 'Tube', blocked: tube, knobs: [pick('kind', 'Filter', 'None', 'Sintered metal plug', 'Pleated woven screen'), dial('mesh', 'Opening', 'in', 0.001, 0.05, 0.001, 3)], run: (n, k) => { n.screen = String(k.kind); n.mesh = Number(k.mesh); return 'Pinned in its housing.'; }, tip: 'small enough to stop trouble, open enough not to be trouble. NASA has a story about sintered metal.' },
    { id: 'weld', name: 'Weld it up', group: 'Weld', hand: 'weld', tig: [6.5, 10], blocked: (n) => tube(n) || (!n.flex && 'It has no joint yet.') || (!n.radius && 'The tube is still straight.'), knobs: [dial('amps', 'Current', 'A', 15, 120, 1), dial('argon', 'Argon inside first', 'min', 0, 20, 1)], run: (n, k, h) => {
      if (['Copper', 'PEX plastic'].includes(String(n.metal))) return { saw: n.metal === 'Copper' ? 'The heat ran away down the tube and nothing melted, then everything did.' : 'It melted, dripped and caught fire.', scrap: `${n.metal} cannot be welded to a steel fitting.` };
      const o2 = 209000 * Math.exp(-0.75 * Number(k.argon)), w = weldOf(h, Number(k.amps), 6.5, 10, o2, ['347 stainless', 'Inconel 82']); n.joined = true; n.cold = w.cold; n.burnt = w.hot > 10; n.rough = o2 > 50 || w.pores; n.split = w.crack || w.iron; n.speck = w.speck; n.fixes = num(n, 'fixes') + 1; return w.look;
    }, tip: 'thicker than the bellows, so more heat, and a rod to fill it. The inside needs argon too.' },
    { id: 'xray', name: 'X-ray the welds', group: 'Weld', blocked: joined, knobs: [], run: (n, k) => k.views !== undefined && Number(k.views) < 4 ? `Only ${k.views} good view${Number(k.views) === 1 ? '' : 's'}. Nothing shows, but most of the weld was never looked through.` : yes(n, 'cold') ? 'A dark line down one weld: not fused.' : yes(n, 'burnt') ? 'Metal has sagged through at the bottom.' : yes(n, 'rough') ? 'Rough, sugary metal on the inside.' : yes(n, 'speck') ? 'A hard white spot in one weld, brighter than the steel around it.' : 'Clear all the way round.', tip: 'you can weld it again if you catch it here.' },
    { id: 'clamps', name: 'Space the clamps', group: 'Fit', blocked: joined, knobs: [dial('gap', 'Clamp every', 'in', 4, 60, 2)], run: (n, k) => { n.clamp = Number(k.gap); return `Tapped with a hammer, it rings at ${hum(n).toFixed(0)} Hz.`; }, tip: 'the engines shake at 35. A pipe that rings near that will ring until it breaks.' },
    { id: 'route', name: 'Route it past the oxygen line', group: 'Fit', blocked: joined, knobs: [dial('gap', 'Clearance', 'in', 0, 6, 0.25, 2), pick('foam', 'Insulation', 'None', 'Foam')], run: (n, k) => { n.gap = Number(k.gap); n.foam = k.foam === 'Foam'; return 'It fits.'; }, tip: 'oxygen is 38 degrees colder than methane. Cold enough to freeze it.' },
    { id: 'bond', name: 'Ground it', group: 'Fit', blocked: joined, knobs: [pick('how', 'Strap', 'None', 'Copper braid at both ends')], run: (n, k) => { n.bond = k.how !== 'None'; return n.bond ? '0.8 milliohms to the tank.' : 'The meter reads open.'; }, tip: 'flowing liquid rubs charge off the wall. Charge finds a gap.' },
    { id: 'proof', name: 'Proof test', group: 'Test', blocked: joined, knobs: [pick('fluid', 'Fill with', 'Nitrogen gas', 'Water'), dial('psi', 'Pressure', 'psi', 0, 200, 5), dial('min', 'Hold', 'min', 1, 10, 1)], run: (n, k) => { if (k.fluid === 'Water') n.wet = 1; if ((yes(n, 'cold') || num(n, 'wall') < 0.03) && Number(k.psi) >= 80) return { saw: 'It let go at a weld.', scrap: 'The line burst in the proof test.' }; n.proofed = Number(k.psi) >= PROOF && Number(k.min) >= 5; return `Held at ${k.psi} psi.`; }, tip: 'the drawing says how much and how long.' },
    dryOp('Test'), leakOp('Test', PSI, (n) => yes(n, 'rough') || yes(n, 'cold') || yes(n, 'split')),
    { id: 'flush', name: 'Flush it out', group: 'Test', blocked: joined, knobs: [pick('with', 'With', 'Shop air', 'Filtered solvent'), dial('times', 'Times', '', 1, 6, 1)], run: (n, k) => { n.flushed = k.with === 'Filtered solvent' && Number(k.times) >= (n.sand ? 4 : 2); return n.flushed ? 'The last patch is white.' : 'There are gray specks on the patch.'; }, tip: 'keep going until the patch comes out white.' },
    bagOp('Test'),
  ],
  missing: (n) => joined(n) || (n.ring === undefined && 'It has no branches.') || (!n.clamp && 'Nothing is holding it up.'),
  measured: (n) => ({ loss: loss(n) }),
  faults: (n) => {
    const f = fault('fuelLine'), stretch = n.flex === 'Gimbaled bellows' ? 0.3 : 0.05;
    return [
      ...f(n.metal === '4130 steel', 'Pick the tube', 'fill', 'The methane line shattered', '4130 steel is brittle at -259 °F.'),
      ...f(n.metal === '6061-T6 aluminum', 'Pick the tube', 'climb', 'The methane line cracked at a weld', 'Welding took T6 aluminum down to half its strength, and nobody aged it again.', 39),
      ...f(num(n, 'wall') < 0.03, 'Pick the tube', 'climb', 'The methane line burst', 'The wall was too thin for the surge when the engines throttled.', 33),
      ...f(n.flex === 'Rubber hose', 'Let it move', 'fill', 'The methane line shattered', 'The rubber hose froze hard as glass.'),
      ...f(n.flex !== 'Rubber hose' && Math.abs(SHORTER - num(n, 'pre')) > stretch, 'Let it move', 'fill', 'The methane line tore off its flange', `It shrank ${SHORTER} in and had nowhere to go.`),
      ...f(!yes(n, 'ring'), 'Make the branches', 'climb', 'One engine ran lean and burned through', 'The last engine on the row got the least fuel.', 27),
      ...f(n.screen !== 'Pleated woven screen', 'Fit the filter', 'climb', n.screen === 'Sintered metal plug' ? 'The engines starved of fuel' : 'A fuel pump jammed', n.screen === 'Sintered metal plug' ? 'Ice collected in the pores of the sintered plug until nothing got through.' : 'A flake from the tank went into the pump.', 49),
      ...f(n.screen === 'Pleated woven screen' && num(n, 'mesh') > 0.015, 'Fit the filter', 'climb', 'A fuel pump jammed', 'The filter let through a piece bigger than the drawing allows.', 51),
      ...f(n.screen === 'Pleated woven screen' && num(n, 'mesh') < 0.005, 'Fit the filter', 'climb', 'The engines starved of fuel', 'The mesh was so fine that ordinary dust closed it.', 61),
      ...f(Math.abs(num(n, 'angle', 90) - 90) > 1.25, 'Bend it', 'climb', 'The methane line cracked at a weld', `The bend was ${num(n, 'angle').toFixed(1)}°, not 90. Somebody had to spring it into place, and it stayed under strain.`, 47),
      ...f(loss(n) > 6, 'Bend it', 'climb', 'The fuel pumps cavitated', `The bends cost ${loss(n).toFixed(1)} psi, so the methane boiled at the pump inlets.`, 72),
      ...f(yes(n, 'cold') || yes(n, 'rough'), 'Weld it up', 'climb', 'Methane leaked and caught fire', yes(n, 'cold') ? 'A weld had never fused all the way through.' : 'The inside of the weld was rough and porous from air.', 42),
      ...f(yes(n, 'split'), 'Weld it up', 'climb', 'Methane leaked and caught fire', 'A weld had cracked as it cooled: stopped too suddenly, or short of the right rod.', 44),
      ...f(yes(n, 'speck'), 'Weld it up', 'climb', 'The methane line cracked at a weld', 'A speck of tungsten from the torch was left in the bead. A crack started at it.', 57),
      ...f(hum(n) > 25 && hum(n) < 49, 'Space the clamps', 'climb', 'The methane line shook itself apart', `It rang at ${hum(n).toFixed(0)} Hz and the engines shook it at 35.`, 24),
      ...f(hum(n) <= 25, 'Space the clamps', 'climb', 'The methane line shook itself apart', 'The clamps were so far apart that it whipped like a rope.', 18),
      ...f(num(n, 'gap') < 2 || !yes(n, 'foam'), 'Route it past the oxygen line', 'ignition', 'The methane froze in its own line', 'It ran too close to the bare cold of the oxygen side.', 4),
      ...f(!yes(n, 'bond'), 'Ground it', 'ignition', 'The engine bay blew up', 'The flow charged the pipe. It jumped to the frame through a little methane vapor.', 2),
      ...f(!yes(n, 'proofed'), 'Proof test', 'climb', 'The methane line burst', `It was never proven at ${PROOF} psi.`, 53),
      ...f(num(n, 'wet') > 0.05, 'Dry it', 'fill', 'Ice in the methane line', 'Water left inside froze and blocked it.'),
      ...f(!yes(n, 'flushed') || n.open === undefined || yes(n, 'grit'), 'Flush it out', 'climb', 'An injector plugged and burned', yes(n, 'grit') ? 'What it was covered with shed fibers into it.' : n.open === undefined ? 'It was left open in the shop.' : 'Grit from the shop went down the line.', 36),
      ...f(yes(n, 'soap'), 'Leak test', 'climb', 'The methane line cracked', 'Soap solution was left on it. NASA warns it can cause stress corrosion.', 70),
    ];
  },
};
/** Pressure lost in the bends, in psi. */
function loss(n: Notes): number { return 1.5 + 5 / Math.max(0.4, num(n, 'radius', 0.4)) + (yes(n, 'kink') ? 3 : 0); }
/** How fast it rings: goes down with the square of the span. */
function hum(n: Notes): number { return 34000 / num(n, 'clamp', 60) ** 2; }
