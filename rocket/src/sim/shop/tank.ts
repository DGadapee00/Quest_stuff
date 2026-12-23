import { bagOp, cleanOp, countOp, dial, dirt, dryOp, fault, leakOp, lightOp, num, pick, yes, type Notes, type Recipe } from './process';

/** Stage 1 tanks: one cylinder, two propellants, a bulkhead between them. Friction stir welded. */
const PSI = 45, INCH = 25.4;
/** Methane freezes at 90.7 K. Oxygen boils at 90.2 K. Half a degree apart, with one bulkhead between. */
const land = (n: Notes) => (num(n, 'wall') * num(n, 'land', 1)) / INCH;
const gives = (l: (n: number) => number) => 0.004 + 0.01 * l(51);
const skins = (n: Notes) => !n.wall && 'There are no skins yet.';
const welded = (n: Notes) => !n.flaw && 'It has not been welded.';
const aligned = (n: Notes, l: (n: number) => number, turn: number) => Math.hypot((turn - 40 - 280 * l(53)) / 200, 0.08);
const flaw = (n: Notes) => Math.max(num(n, 'flaw', 9), yes(n, 'plugged') ? 0 : 3);
const G = { skin: 'Skins', weld: 'Weld', inside: 'Inside', test: 'Test', out: 'Outside', clean: 'Clean' };

export const tank: Recipe = {
  id: 's1Tank', title: 'Stage 1 tanks',
  drawing: ['TK-100 rev B. Oxygen over methane, one shell', `Working pressure ${PSI} psi at the top`, 'Skin 2.00 ±0.10 mm, milled from plate', 'Thicker lands at every weld, per SP-8088', 'Largest weld flaw 0.64 mm', 'Weld edges level within 0.25 mm', 'Proof test: 1.25 times working pressure, at the top gauge', 'Water weighs. The tank is 10 m tall', 'Bulkhead must not let the methane freeze', 'Smooth flow at the outlets down to the last 1%', 'Cleanliness: level 4, 1 mg/ft² residue', 'Stage 2 is built the same way'],
  ops: [
    { id: 'plate', name: 'Pick the plate', group: G.skin, knobs: [pick('metal', 'Alloy', '7075-T6 aluminum', '6061-T6 aluminum', 'Ti-6Al-4V titanium', '2219-T87 aluminum', '4130 steel')], run: (n, k) => { n.metal = String(k.metal); delete n.wall; delete n.flaw; return `Plate of ${k.metal}, 6 mm thick, with its paperwork.`; }, tip: 'cold makes some metals tougher and others brittle. The test lab will break samples for you.' },
    { id: 'mill', name: 'Mill the skins', group: G.skin, blocked: (n) => !n.metal && 'There is no plate.', knobs: [dial('wall', 'Skin', 'mm', 1.5, 5, 0.05, 2), dial('land', 'Weld land', 'times skin', 1, 4, 0.1, 1), dial('wide', 'Land width', 'in', 0.25, 3, 0.25, 2)], run: (n, k, _h, c) => { n.wall = Math.min(num(n, 'wall', 9), Number(k.wall) + 0.3 * c.luck(50) - 0.05); n.land = Number(k.land); n.wide = Number(k.wide); delete n.flaw; return 'Pockets cut. The chips weigh more than the skin.'; }, tip: 'the cutter pushes the plate away and leaves it thick. Cut heavy, measure, then take the rest.' },
    { id: 'gauge', name: 'Ultrasonic thickness check', group: G.skin, blocked: skins, knobs: [], run: (n) => `Skin ${num(n, 'wall').toFixed(2)} mm. Lands ${land(n).toFixed(3)} in.`, tip: 'you need the land thickness again when you set up the weld.' },
    { id: 'domes', name: 'Form the domes', group: G.skin, blocked: skins, knobs: [pick('how', 'Method', 'Spin it cold at full strength', 'Spin it hot and leave it', 'Form it soft, then age it')], run: (n, k) => { if (k.how === 'Spin it cold at full strength') return { saw: 'It tore from the rim to the middle.', scrap: 'The dome split on the spinning lathe.' }; n.domes = true; n.soft = k.how === 'Spin it hot and leave it'; return 'Three domes. No wrinkles.'; }, tip: 'strong metal does not like to be bent. Strength can come after the shape.' },
    { id: 'bulkhead', name: 'Build the common bulkhead', group: G.skin, blocked: (n) => !yes(n, 'domes') && 'There are no domes.', knobs: [pick('how', 'Between the propellants', 'One sheet', 'Honeycomb sandwich, sealed in shop air', 'Honeycomb sandwich, pumped down and sealed')], run: (n, k) => { n.bulk = String(k.how); return 'It rings when you knock on it.'; }, tip: 'look up what temperature methane freezes at, then what temperature oxygen boils at.' },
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
  missing: (n) => skins(n) || (!yes(n, 'domes') && 'It has no ends.') || (!n.bulk && 'There is nothing between the oxygen and the methane.') || welded(n),
  measured: (n) => ({ wall: num(n, 'wall'), flaw: flaw(n) }),
  faults: (n) => {
    const f = fault('s1Tank');
    return [
      ...f(n.metal === '7075-T6 aluminum', 'Pick the plate', 'fill', 'The oxygen tank cracked open', '7075 is strong when warm and brittle when cold. The lab would have shown it.'),
      ...f(n.metal === '6061-T6 aluminum', 'Pick the plate', 'climb', 'The tank burst', '6061 is only about two thirds as strong as the skin was sized for.', 58),
      ...f(num(n, 'land') < 2 || num(n, 'wide') < 1.25, 'Mill the skins', 'climb', 'The tank unzipped along a weld', num(n, 'land') < 2 ? `The weld lands were only ${num(n, 'land').toFixed(1)} times the skin. NASA uses 2 to 2¼.` : `The lands were ${num(n, 'wide').toFixed(2)} in wide. The soft metal beside the weld ran into the thin skin.`, 47),
      ...f(yes(n, 'soft'), 'Form the domes', 'climb', 'The top of the tank blew out', 'The dome was left soft after hot forming. It never got its strength back.', 52),
      ...f(n.bulk !== undefined && n.bulk !== 'Honeycomb sandwich, pumped down and sealed', 'Build the common bulkhead', n.bulk === 'One sheet' ? 'ignition' : 'fill', n.bulk === 'One sheet' ? 'Frozen methane blocked the fuel outlet' : 'The common bulkhead came apart', n.bulk === 'One sheet' ? 'Methane freezes at 90.7 K and the oxygen above it sat at 90. It froze to the bulkhead and broke off.' : 'Air and water sealed in the honeycomb froze solid, then pulled the faces off.', 5),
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
