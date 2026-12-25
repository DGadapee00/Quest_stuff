import { pulled } from '../rigs-shop';
import { DRY, Evacuate, Tap, hollows } from './handwork';
import { bagOp, cleanOp, countOp, dial, dirt, dryOp, fault, inOrder, leakOp, lightOp, num, pick, yes, type Notes, type Recipe } from './process';

/** Stage 1 tanks: one cylinder, two propellants, a bulkhead between them. Friction stir welded. */
const PSI = 45, INCH = 25.4;
/** Methane freezes at 90.7 K. Oxygen boils at 90.2 K. Half a degree apart, with one bulkhead between. */
const land = (n: Notes) => (num(n, 'wall') * num(n, 'land', 1)) / INCH;
const gives = (l: (n: number) => number) => 0.004 + 0.01 * l(51);
const skins = (n: Notes) => !n.wall && 'There are no skins yet.';
const welded = (n: Notes) => !n.flaw && 'It has not been welded.';
const aligned = (n: Notes, l: (n: number) => number, turn: number) => Math.hypot((turn - 40 - 280 * l(53)) / 200, 0.08);
const flaw = (n: Notes) => Math.max(num(n, 'flaw', 9), yes(n, 'plugged') ? 0 : 3);
const G = { skin: 'Skins', bulk: 'Bulkhead', weld: 'Weld', inside: 'Inside', test: 'Test', out: 'Outside', clean: 'Clean' };

const core = (n: Notes) => n.bulk !== 'Honeycomb sandwich' && 'There is no honeycomb to work on.', bonded = (n: Notes) => core(n) || (!yes(n, 'cured') && 'It is still loose layers.');
/** Squares where the skin is not glued to the core. */
const gaps = (n: Notes): number[] => String(n.gaps ?? '').split(',').filter(Boolean).map(Number);
/** Meters. A dome half as deep as it is wide has 1.38 times the area of a flat circle, so the disk is wider by the root of that. */
const DISK = 1.2 * Math.sqrt(1.38);
export const tank: Recipe = {
  id: 's1Tank', title: 'Stage 1 tanks',
  drawing: ['TK-100 rev B. Oxygen over methane, one shell', `Working pressure ${PSI} psi at the top`, '1.20 m across, 10.7 m over the domes. Domes are 2 to 1: as deep as a quarter of the width', 'Skin 2.00 ±0.10 mm, milled from plate', 'Thicker lands at every weld, per SP-8088', 'Largest weld flaw 0.64 mm', 'Weld edges level within 0.25 mm', 'Proof test: 1.25 times working pressure, at the top gauge', 'Water weighs. The tank is 10.7 m tall', 'Bulkhead must not let the methane freeze', 'Smooth flow at the outlets down to the last 1%', 'Cleanliness: level 4, 1 mg/ft² residue', 'Stage 2 is built the same way'],
  ops: [
    { id: 'plate', name: 'Pick the plate', group: G.skin, knobs: [pick('metal', 'Alloy', '7075-T6 aluminum', '6061-T6 aluminum', 'Ti-6Al-4V titanium', '2219-T87 aluminum', '4130 steel')], run: (n, k, _h, c) => { n.metal = String(k.metal); n.plates = num(n, 'plates') + 1; n.weak = c.luck(200 + num(n, 'plates')) < 0.3; delete n.wall; delete n.flaw; delete n.disk; delete n.domes; return `Plate of ${k.metal}, 6 mm thick, with its paperwork.`; }, tip: 'cold makes some metals tougher and others brittle. The test lab will break samples for you.' },
    { id: 'sample', name: 'Pull a sample of the plate', group: G.skin, blocked: (n) => !n.metal && 'There is no plate.', knobs: [], card: (n) => ({ metal: String(n.metal) }), there: (n) => ({ weak: yes(n, 'weak') }), run: (n, _k, _h, c) => { const [y, t] = pulled(String(n.metal), yes(n, 'weak'), c.luck); return `Yield ${y.toFixed(0)}, strength ${t.toFixed(0)} MPa.`; }, tip: 'papers can be wrong. The library has the least each alloy may show. If it falls short, get other plate.' },
    { id: 'mill', name: 'Mill the skins', group: G.skin, blocked: (n) => !n.metal && 'There is no plate.', knobs: [dial('wall', 'Skin', 'mm', 1.5, 5, 0.05, 2), dial('land', 'Weld land', 'times skin', 1, 4, 0.1, 1), dial('wide', 'Land width', 'in', 0.25, 3, 0.25, 2)], run: (n, k, _h, c) => { n.wall = Math.min(num(n, 'wall', 9), Number(k.wall) + 0.3 * c.luck(50) - 0.05); n.land = Number(k.land); n.wide = Number(k.wide); delete n.flaw; return 'Pockets cut. The chips weigh more than the skin.'; }, tip: 'the cutter pushes the plate away and leaves it thick. Cut heavy, measure, then take the rest.' },
    { id: 'gauge', name: 'Ultrasonic thickness check', group: G.skin, blocked: skins, knobs: [], run: (n) => `Skin ${num(n, 'wall').toFixed(2)} mm. Lands ${land(n).toFixed(3)} in.`, tip: 'you need the land thickness again when you set up the weld.' },
    { id: 'disk', name: 'Cut the dome disks', group: G.skin, blocked: (n) => !n.metal && 'There is no plate.', card: (n) => ({ metal: String(n.metal), thick: 10 }), knobs: [dial('across', 'Disk', 'm', 1, 1.8, 0.01, 2)], run: (n, k) => { n.disk = Number(k.across); delete n.domes; return `Three disks, ${num(n, 'disk').toFixed(2)} m across.`; }, tip: 'a dome is spun from a flat disk, and keeps its thickness. So the disk needs the same area as the finished dome.' },
    { id: 'domes', name: 'Form the domes', group: G.skin, blocked: (n) => skins(n) || (!n.disk && 'There is nothing to spin. No disks have been cut.') || (num(n, 'disk') > 1.5 && 'The disk is too wide. It hits the bed of the spinning lathe.'), knobs: [pick('how', 'Method', 'Spin it cold at full strength', 'Spin it hot and leave it', 'Form it soft, then age it')], run: (n, k) => { if (k.how === 'Spin it cold at full strength') return { saw: 'It tore from the rim to the middle.', scrap: 'The dome split on the spinning lathe.' }; const short = DISK - num(n, 'disk'); if (short > 0.02) { delete n.disk; return `They came out short. The rims stop ${Math.round(short * 500)} mm above the weld line.`; } n.domes = true; n.soft = k.how === 'Spin it hot and leave it'; return 'Three domes. No wrinkles.'; }, tip: 'strong metal does not like to be bent. Strength can come after the shape.' },
    { id: 'bulkhead', name: 'Lay up the common bulkhead', group: G.bulk, hand: 'stack', blocked: (n) => !yes(n, 'domes') && 'There are no domes.', knobs: [],
      pieces: [{ name: 'Lower skin', shape: 'dome', tall: 0.006 }, { name: 'Glue film', shape: 'film', tall: 0.003 }, { name: 'Honeycomb', shape: 'comb', tall: 0.034 }, { name: 'Second glue film', shape: 'film', tall: 0.003 }, { name: 'Upper skin', shape: 'dome', tall: 0.006 }],
      run: (n, _k, h) => {
        const m = h.map ?? [1, 2, 3, 4, 5], p = m.map(Math.abs), skin = (i: number) => i === 1 || i === 5; for (const k of ['cured', 'pumped', 'gaps', 'filled', 'missed']) delete n[k];
        if (m.some((i) => i < 0 && skin(-i)) || (p.length > 1 && !skin(p[0]))) return 'It will not nest. The skins have to bow the same way, with one at the bottom.'; if (!p.length) return 'There is nothing on the stand.';
        if (!p.includes(3)) { n.bulk = 'One sheet'; return 'Only sheet metal between the propellants. It weighs next to nothing.'; }
        if (!skin(p.at(-1)!) || p.length < 3 || p.filter(skin).length < 2) return 'The honeycomb has to end up between the two skins.';
        n.bulk = 'Honeycomb sandwich'; n.dry = [2, 4].filter((f) => p.includes(f)).length < 2 || !(inOrder(m, 2, 3, 4) || inOrder(m, 4, 3, 2)); n.layups = num(n, 'layups') + 1; return `${p.length} layers, nested. Nothing holds them together yet.`;
      }, tip: 'look up what temperature methane freezes at, then what temperature oxygen boils at. Something has to keep them apart, and it has to stick to both skins.' },
    { id: 'bond', name: 'Cure the glue', group: G.bulk, blocked: core, knobs: [dial('bag', 'Vacuum in the bag', 'inHg', 0, 29, 1), dial('temp', 'Oven', '°F', 70, 500, 10), dial('hours', 'Hold', 'h', 0, 4, 0.5, 1)], run: (n, k, _h, c) => {
      if (yes(n, 'cured')) return 'It is already cured. Glue sets once.'; const t = Number(k.temp), extra = (yes(n, 'dry') ? 14 : 0) + Math.max(0, Math.ceil((24 - Number(k.bag)) / 3)) + Math.ceil(Math.abs(t - 350) > 20 ? Math.abs(t - 350) / 12 : 0) + (Number(k.hours) < 1 ? 8 : 0);
      n.cured = true; n.gaps = hollows(c.luck, num(n, 'layups', 1), extra).join(); n.rim = c.luck(230 + num(n, 'layups', 1)) < 0.4; return 'Out of the oven. A neat line of glue has squeezed out all round. The rim is welded shut.';
    }, tip: 'film glue has a data sheet, and the library has the numbers. The bag is what pushes the skins onto the core.' },
    { id: 'knock', name: 'Tap it all over', group: G.bulk, hand: 'tap', job: (n) => new Tap(gaps(n)), blocked: bonded, knobs: [], run: (n, _k, h) => {
      const bad = gaps(n), marks = h.map ?? bad, right = marks.filter((i) => bad.includes(i)), sound = marks.length - right.length; n.gaps = bad.filter((i) => !marks.includes(i)).join(); if (right.length) n.pumped = false;
      if (right.length > 8) return { saw: `${marks.length} spots marked. There is more loose skin than glued skin.`, scrap: 'The common bulkhead peeled apart in the hand. Most of the glue never took.' };
      return marks.length ? `Drilled and filled ${marks.length} ${marks.length === 1 ? 'spot' : 'spots'}. ${sound ? `At ${sound} of them the glue was already good.` : 'There was a gap behind every one.'}` : 'Nothing was marked.';
    }, tip: 'a coin or a small hammer. The ear is good at this. A dead spot sounds like cardboard.' },
    { id: 'evac', name: 'Pump out the honeycomb', group: G.bulk, hand: 'watch', job: (n) => new Evacuate(yes(n, 'rim')), blocked: bonded, knobs: [], run: (n, _k, h) => {
      const g = h.got ?? { torr: 0.01, water: 0.05, shut: 10, rise: yes(n, 'rim') ? 0.9 : 0.1 }; n.pumped = Number(g.torr) < 5 && Number(g.water) < DRY && !yes(n, 'rim'); return Number(g.shut) >= 1 ? `Pinched off. With the pump shut it climbed ${Number(g.rise).toFixed(2)} torr in ${Number(g.shut).toFixed(0)} minutes.` : `Pinched off at ${Number(g.torr).toFixed(Number(g.torr) < 10 ? 2 : 0)} torr.`;
    }, tip: 'a low number while the pump runs proves nothing. Shut the valve and wait. The needle tells you if it is wet or if it leaks.' },
    { id: 'rim', name: 'Weld the rim again', group: G.bulk, blocked: bonded, knobs: [], run: (n) => { n.rim = false; n.pumped = false; return 'Ground out and welded over, all the way round. It is full of air again.'; }, tip: 'only if the needle never levels off.' },
    { id: 'edges', name: 'Prepare the weld edges', group: G.weld, blocked: skins, knobs: [pick('how', 'Clean with', 'Acetone wipe only', 'Carbon steel brush', 'Scrape to bright metal, then wipe'), dial('wait', 'Hours before welding', 'h', 0, 72, 4)], run: (n, k) => { n.oxide = k.how !== 'Scrape to bright metal, then wipe' || Number(k.wait) > 24; return 'Bright all along.'; }, tip: 'aluminum grows a new skin of oxide in the air. Stirred in, it becomes a line of weakness nobody can see.' },
    { id: 'fit', name: 'Line up the edges', group: G.weld, hand: 'turn', blocked: (n) => skins(n) || (!yes(n, 'domes') && 'There are no domes.'), knobs: [], feel: (n, _k, turn, l) => `${aligned(n, l, turn).toFixed(2)} mm step`, run: (n, _k, h, c) => { n.step = aligned(n, c.luck, h.turn ?? 0); n.fitted = true; return `Clamped. The step at the joint is ${num(n, 'step').toFixed(2)} mm.`; }, tip: 'turn the jacking screw and watch the step. It gets better, then worse.' },
    { id: 'trial', name: 'Weld a scrap panel', group: G.weld, blocked: skins, knobs: [dial('gap', 'Set pin tip above the anvil', 'in', -0.02, 0.03, 0.001, 3)], run: (_n, k, _h, c) => { const real = Number(k.gap) + gives(c.luck); return real < 0 ? 'The pin dug into the anvil. There is steel in the weld.' : `Sectioned. The pin ran ${real.toFixed(3)} in above the anvil.`; }, tip: 'tons of force bend the machine. What you set is not what you get. Learn the difference on scrap.' },
    { id: 'weld', name: 'Friction stir weld', group: G.weld, hand: 'weld', blocked: (n) => !yes(n, 'fitted') && 'The edges are not clamped together.', knobs: [dial('rpm', 'Spindle', 'rpm', 100, 800, 10), dial('gap', 'Set pin tip above the anvil', 'in', -0.02, 0.03, 0.001, 3)],
      gauge: (k, pace) => ['Turns per inch', pace ? (Number(k.rpm) / pace).toFixed(0) : '–'],
      run: (n, k, h, c) => {
        if (n.metal === 'Ti-6Al-4V titanium' || n.metal === '4130 steel') return { saw: 'The pin glowed and snapped off in the joint.', scrap: `The weld tool broke in ${n.metal}.` };
        const gap = Number(k.gap) + gives(c.luck), pitch = Number(k.rpm) / Math.max(0.5, h.pace); n.passes = num(n, 'passes') + 1;
        if (num(n, 'passes') > 3) return { saw: 'The metal has gone soft and thin. A crack opened behind the tool.', scrap: 'The same joint was welded once too often.' };
        n.anvil = gap < 0; n.flaw = 0.22 + 0.2 * c.luck(54 + num(n, 'passes')) + Math.max(0, gap - 0.008) * 180 + Math.max(0, 45 - pitch) * 0.06 + (h.cover < 0.97 ? 3 : 0) + (h.steady < 0.5 ? 0.6 : 0); n.hot = pitch > 90; n.plugged = false;
        return `${pitch > 90 ? 'A wide, rough track with flash curling off the sides' : pitch < 45 ? 'A smooth track with a thin groove down one side' : 'A smooth, even track'}. The tool left its hole at the end.`;
      }, tip: 'turns per inch is the heat. NASA held the pin within thousandths of the anvil: too high and the root is not joined.' },
    { id: 'exit', name: 'Close the exit hole', group: G.weld, blocked: welded, knobs: [pick('how', 'With', 'Sealant', 'Fill it by arc welding', 'Friction plug weld')], run: (n, k) => { n.plugged = true; n.arc = k.how === 'Fill it by arc welding'; if (k.how === 'Sealant') n.plugged = false; return 'Ground flush.'; }, tip: 'the pin leaves a hole as big as itself. What goes in should be as strong as what came out.' },
    { id: 'phased', name: 'Ultrasonic weld inspection', group: G.test, blocked: welded, hand: 'sweep', knobs: [], run: (n, _k, h) => h.cover < 0.95 ? `${Math.round(h.cover * 100)} percent scanned. Nothing in that part.` : `Largest echo ${flaw(n).toFixed(2)} mm.${n.oxide !== false ? ' There is a faint gray line down the middle of the weld.' : ''}${yes(n, 'anvil') ? ' Bright specks at the root.' : ''}`, tip: 'all of the weld, not most of it.' },
    { id: 'baffles', name: 'Fit slosh rings', group: G.inside, blocked: skins, knobs: [dial('rings', 'Rings in each tank', '', 0, 14, 1)], run: (n, k) => { n.rings = Number(k.rings); return Number(k.rings) ? `${k.rings} rings riveted to the wall.` : 'Bare walls.'; }, tip: 'seventy percent of a rocket is loose liquid. NASA rings have to be under the surface at every level it passes.' },
    { id: 'vortex', name: 'Fit the outlets', group: G.inside, blocked: skins, knobs: [pick('how', 'Over the outlet', 'Nothing', 'Fine mesh basket', 'Cross of radial vanes')], run: (n, k) => { n.outlet = String(k.how); return 'Bolted down and locked.'; }, tip: 'watch a bath drain.' },
    { id: 'proof', name: 'Proof test', group: G.test, blocked: welded, knobs: [pick('fluid', 'Fill with', 'Tap water', 'Nitrogen gas', 'De-ionized water with inhibitor'), dial('psi', 'Pressure at the top gauge', 'psi', 0, 120, 1), dial('min', 'Hold', 'min', 1, 15, 1)], run: (n, k) => {
      const psi = Number(k.psi), wet = k.fluid !== 'Nitrogen gas'; if (wet) n.wet = 1; if (k.fluid === 'Tap water') n.tap = true;
      if ((flaw(n) > 1.6 || yes(n, 'anvil') || num(n, 'land') < 1.6) && psi >= 40) return { saw: wet ? 'A bang, and ten tons of water on the floor.' : 'It went off like a bomb. The cell needs a new roof.', scrap: 'The tank burst along a weld in the proof test.' };
      if (psi > 72) return { saw: 'It held, but it is 9 mm longer than it was, and the skin has a ripple.', scrap: 'The tank was stretched past its limit. The water at the bottom adds 14 psi to the gauge.' };
      n.proofed = psi >= PSI * 1.25 && Number(k.min) >= 5; return `Held at ${psi} psi. ${wet ? `At the bottom that is ${psi + 14}.` : 'Everyone stood a long way back.'}`;
    }, tip: 'NASA calls this the best inspection there is for a tank. Gas stores far more energy than water.' },
    dryOp(G.test), leakOp(G.test, 60, (n) => flaw(n) > 0.8),
    { id: 'coat', name: 'Protect the outside', group: G.out, blocked: skins, knobs: [pick('how', 'Finish', 'Bare metal', 'House paint', 'Conversion coat and primer')], run: (n, k) => { n.coat = String(k.how); return 'Dry to the touch.'; }, tip: 'the pad is beside the sea. NASA lost tanks to salt air and steady stress.' },
    { id: 'foam', name: 'Spray the insulation', group: G.out, blocked: skins, knobs: [dial('mm', 'Foam', 'mm', 0, 60, 2), dial('humid', 'Booth humidity', '%', 10, 90, 5)], run: (n, k) => { n.foam = Number(k.mm); n.damp = Number(k.humid) > 40; return Number(k.mm) ? 'It rises like bread and sets in a minute.' : 'No foam.'; }, tip: 'bare metal at -297 pulls water straight out of the air. Thick foam is dead weight and cracks.' },
    cleanOp(G.clean), countOp(G.clean), lightOp(G.clean), bagOp(G.clean),
  ],
  missing: (n) => skins(n) || (!yes(n, 'domes') && 'It has no ends.') || (!n.bulk && 'There is nothing between the oxygen and the methane.') || (n.bulk === 'Honeycomb sandwich' && !yes(n, 'cured') && 'The bulkhead is still loose layers.') || welded(n),
  measured: (n) => ({ wall: num(n, 'wall'), flaw: flaw(n) }),
  faults: (n) => {
    const f = fault('s1Tank');
    return [
      ...f(n.metal === '7075-T6 aluminum', 'Pick the plate', 'fill', 'The oxygen tank cracked open', '7075 is strong when warm and brittle when cold. The lab would have shown it.'),
      ...f(n.metal === '6061-T6 aluminum', 'Pick the plate', 'climb', 'The tank burst', '6061 is only about two thirds as strong as the skin was sized for.', 58),
      ...f(num(n, 'land') < 2 || num(n, 'wide') < 1.25, 'Mill the skins', 'climb', 'The tank unzipped along a weld', num(n, 'land') < 2 ? `The weld lands were only ${num(n, 'land').toFixed(1)} times the skin. NASA uses 2 to 2¼.` : `The lands were ${num(n, 'wide').toFixed(2)} in wide. The soft metal beside the weld ran into the thin skin.`, 47),
      ...f(yes(n, 'weak') && n.metal === '2219-T87 aluminum', 'Pick the plate', 'climb', 'The tank burst', 'The plate was weaker than its papers said. Nobody pulled a sample, or nobody believed it.', 63),
      ...f(yes(n, 'soft'), 'Form the domes', 'climb', 'The top of the tank blew out', 'The dome was left soft after hot forming. It never got its strength back.', 52),
      ...f(n.bulk === 'One sheet', 'Lay up the common bulkhead', 'ignition', 'Frozen methane blocked the fuel outlet', 'Methane freezes at 90.7 K and the oxygen above it sat at 90. It froze to the bulkhead and broke off.', 5),
      ...f(n.bulk === 'Honeycomb sandwich' && !yes(n, 'pumped'), 'Pump out the honeycomb', 'fill', 'The common bulkhead came apart', yes(n, 'rim') ? 'Its rim leaked. Air crept into the honeycomb, froze solid and pulled the faces off.' : 'Air and water left in the honeycomb froze solid, then pulled the faces off.', 5),
      ...f(gaps(n).length > 0, 'Tap it all over', 'fill', 'The common bulkhead came apart', `The skin was not glued down at ${gaps(n).length} ${gaps(n).length === 1 ? 'spot' : 'spots'}. It peeled away from there as it went cold.`, 6),
      ...f(n.oxide !== false, 'Prepare the weld edges', 'climb', 'The tank unzipped along a weld', 'Old oxide was stirred into the weld and left a line where the metal never joined.', 60),
      ...f(num(n, 'step') > 0.25, 'Line up the edges', 'climb', 'The tank unzipped along a weld', `The edges were ${num(n, 'step').toFixed(2)} mm out of line, so the load had to bend its way across.`, 55),
      ...f(yes(n, 'anvil'), 'Friction stir weld', 'climb', 'The tank unzipped along a weld', 'The pin had cut into the anvil and left steel in the root.', 44),
      ...f(yes(n, 'hot'), 'Friction stir weld', 'climb', 'The tank unzipped along a weld', 'Too many turns per inch. The weld overheated and went soft.', 64),
      ...f(flaw(n) > 0.8 && !yes(n, 'anvil'), 'Friction stir weld', 'climb', 'The tank unzipped along a weld', `A ${flaw(n).toFixed(1)} mm flaw was left in it.`, 40),
      ...f(yes(n, 'arc'), 'Close the exit hole', 'climb', 'The tank unzipped along a weld', 'It cracked around the arc-welded plug, where the heat had softened the stir weld.', 66),
      ...f(num(n, 'rings') < 6, 'Fit slosh rings', 'climb', 'The rocket swung itself sideways', 'The liquid started to slosh and the steering chased it, a little further each time.', 68),
      ...f(num(n, 'rings') > 10, 'Fit slosh rings', 'climb', 'The rocket ran out of push', 'The tanks were so full of rings that it could not lift enough.', 118),
      ...f(n.outlet !== 'Cross of radial vanes', 'Fit the outlets', 'climb', n.outlet === 'Fine mesh basket' ? 'The engines starved' : 'The engines swallowed gas', n.outlet === 'Fine mesh basket' ? 'Flakes of ice packed the mesh over the outlet.' : 'A whirlpool opened over the outlet as the tank ran low, and pressurant went down it.', 112),
      ...f(!yes(n, 'proofed'), 'Proof test', 'climb', 'The tank burst', `It was never proven at ${(PSI * 1.25).toFixed(0)} psi at the top. A flaw the scan missed opened up.`, 71),
      ...f(yes(n, 'tap'), 'Proof test', 'climb', 'The tank cracked', 'Tap water left chlorides on stressed aluminum.', 74),
      ...f(n.coat !== 'Conversion coat and primer', 'Protect the outside', 'climb', 'The tank cracked', 'Salt air had been working on bare, stressed metal.', 77),
      ...f(num(n, 'foam') < 10, 'Spray the insulation', 'climb', 'Falling ice broke an engine', 'Without enough foam the tank grew a coat of ice. It shook loose at liftoff.', 4),
      ...f(num(n, 'foam') > 34 || (num(n, 'foam') >= 10 && yes(n, 'damp')), 'Spray the insulation', 'climb', 'Falling foam broke an engine', yes(n, 'damp') ? 'It was sprayed in damp air and never stuck properly.' : 'Foam that thick cracks when its inner side shrinks.', 30),
      ...dirt('s1Tank', n, 'oxygen tank'),
    ];
  },
};
