import { outside, sheet } from '../rigs-shop';
import { dial, fault, num, pick, yes, type Notes, type Recipe } from './process';

/** The ring between the stages, and the moment it lets go. */
const LOTS = 24;
/** Springs from the same box are not the same. Newtons at full squeeze. */
export const spring = (l: (n: number) => number, i: number): number => 900 + 200 * l(110 + i);
const ring = (n: Notes) => !n.skin && 'There is no ring yet.';
const joint = (n: Notes) => !n.joint && 'There is no separation joint.';
const need = 1.1; // m/s apart
/** How much of a 400 Hz bang gets through a springy mount, and how much may. 20,000 g at the joint, 2,000 at the shelf. */
const BANG = 400, SOFT = 0.1, passes = (hz: number) => { const r = BANG / hz; return r <= 1.42 ? 1 : 1 / (r * r - 1); };
const tip = (n: Notes): number => num(n, 'spread', 200) / 120 / Math.max(1, Math.sqrt(num(n, 'springs') / 4)) + (num(n, 'springs') < 3 ? 9 : 0); // degrees a second
const away = (n: Notes): number => 0.55 * Math.sqrt(num(n, 'springs') / 4) * (num(n, 'squeeze') / 40); // m/s
export const interstage: Recipe = {
  id: 'interstage', title: 'Interstage and separation',
  drawing: ['IS-160 rev A. Interstage, with separation joint', 'Carries everything above it at 6 g', 'Stringers: 3 mm sheet, bent 90 ±2°, no cracks', 'Bolt holes within 0.36 mm of true position', `Parts the stages at ${need} m/s or more`, 'Tip-off 0.5° a second at most', 'Nothing between the stages may touch on the way out', 'Fires if either signal arrives', 'No loose pieces', 'Shock at the avionics under 2000 g. The joint makes 20,000 g, at 400 Hz. A springy shelf that rings at f lets through 1 ÷ ((400 ÷ f)² − 1)', 'The engines shake everything below 40 Hz. Nothing may ring there', 'Stage 2 lights inside it: let the gas out'],
  ops: [
    { id: 'skin', name: 'Build the ring', group: 'Ring', knobs: [pick('kind', 'Wall', 'Plain sheet', 'Skin with stringers', 'Solid plate'), pick('metal', 'Metal', '7075-T6 aluminum', 'Mild steel', 'Magnesium')], run: (n, k) => { n.skin = String(k.kind); n.metal = String(k.metal); return k.kind === 'Skin with stringers' ? 'A drum you could stand up in. Its stringers are still flat strips on the floor.' : 'A drum you could stand up in.'; }, tip: 'it is squeezed end to end. Stand on an empty can, then look at how NASA builds them.' },
    { id: 'bend', name: 'Bend the stringers', group: 'Ring', blocked: (n) => ring(n) || (n.skin !== 'Skin with stringers' && 'This ring has no stringers.'), card: (n) => ({ metal: String(n.metal), thick: 3 }), knobs: [pick('temper', 'Bend it', 'As it comes, at full strength', 'Soft, then heat treat'), dial('nose', 'Nose radius', 'mm', 2, 20, 1), dial('angle', 'Stop at', '°', 60, 120, 1)], run: (n, k, h) => { n.angle = Number(k.angle); n.cracked = !h.rig && outside(3, Number(k.nose)) > sheet(n.metal, k.temper)[2]; return `26 stringers, bent to ${num(n, 'angle').toFixed(1)}° and riveted in.`; }, tip: 'hard metal cracks if you bend it over a sharp nose. Soft metal bends, and can be made hard again. It springs back, so bend, let go and measure.' },
    { id: 'drill', name: 'Drill the bolt holes', group: 'Ring', blocked: ring, knobs: [pick('how', 'Lay them out with', 'Tape measure', 'Paper template', 'The mating ring as a guide'), dial('ream', 'Leave for the reamer', 'mm', 0, 1, 0.05, 2)], run: (n, k, _h, c) => { n.holes = (k.how === 'Tape measure' ? 1.4 : k.how === 'Paper template' ? 0.6 : 0.16) + 0.12 * c.luck(108); n.chatter = Number(k.ream) < 0.2; return '96 holes.'; }, tip: 'the other half is already made. The surest way to match it is to ask it.' },
    { id: 'joint', name: 'Pick the separation joint', group: 'Joint', blocked: ring, knobs: [pick('kind', 'Joint', 'Bolts and a wrench on a string', 'Explosive bolts', 'Clamp band', 'Frangible joint with a crushable tube'), pick('catch', 'Loose ends', 'Let them go', 'Caught and held')], run: (n, k) => { n.joint = String(k.kind); n.caught = k.catch !== 'Let them go'; return 'Fitted all round.'; }, tip: 'NASA wants no debris, and a clamp band that is held back when it springs open.' },
    { id: 'fire', name: 'Wire the firing circuit', group: 'Joint', blocked: joint, knobs: [pick('how', 'Initiators', 'One', 'Two, on one wire', 'Two, on separate wires'), pick('safe', 'Until launch', 'Live', 'Shorted by a safing plug')], run: (n, k) => { n.init = String(k.how); n.live = k.safe === 'Live'; return 'Meter reads one ohm.'; }, tip: 'NASA put numbers on it: a second path takes failures from one in a hundred to one in a thousand.' },
    { id: 'shock', name: 'Soften the shock', group: 'Joint', blocked: joint, knobs: [dial('hz', 'The shelf rings at', 'Hz', 10, 1000, 5)], run: (n, k) => { n.shelf = Number(k.hz); n.iso = passes(num(n, 'shelf')) <= SOFT; return Number(k.hz) > 600 ? 'Stiff rubber, hardly any give.' : Number(k.hz) < 40 ? 'Very soft. The shelf nods when you lean on it.' : 'Rubber pads under each foot.'; }, tip: 'on one Apollo flight the bang of a separation shut valves in another part of the ship.' },
    { id: 'gauge', name: 'Measure the springs', group: 'Springs', knobs: [dial('lot', 'How many to test', '', 0, LOTS, 1)], run: (n, k, _h, c) => { n.known = Number(k.lot); const all = Array.from({ length: Number(k.lot) }, (_, i) => spring(c.luck, i)); return all.length ? `From ${Math.min(...all).toFixed(0)} to ${Math.max(...all).toFixed(0)} N.` : 'They all look the same.'; }, tip: 'they came from one box. They are not the same. Measure them all, then you can choose.' },
    { id: 'springs', name: 'Fit the springs', group: 'Springs', knobs: [dial('count', 'Springs', '', 0, 12, 1), pick('how', 'Choose', 'First ones out of the box', 'Closest matched set'), dial('squeeze', 'Squeeze', 'mm', 5, 80, 5)], run: (n, k, _h, c) => {
      const count = Number(k.count), have = Array.from({ length: k.how === 'Closest matched set' ? num(n, 'known') : count }, (_, i) => spring(c.luck, i)).sort((a, b) => a - b); if (k.how === 'Closest matched set' && have.length < count) return 'You have not measured that many.';
      let best = have[have.length - 1] - have[0]; if (k.how === 'Closest matched set') { best = 1e9; for (let i = 0; i + count <= have.length; i++) best = Math.min(best, have[i + count - 1] - have[i]); }
      n.springs = count; n.spread = count ? best : 0; n.squeeze = Number(k.squeeze); return count ? `Seated in their cups. ${Number(k.squeeze) > 60 ? 'They are coil bound.' : 'They push back hard.'}` : 'No springs.';
    }, tip: 'three at least, says NASA, or it tips. Matched, or it tips. Too few and it does not go anywhere.' },
    { id: 'rails', name: 'Check the clearance', group: 'Springs', blocked: ring, knobs: [dial('gap', 'Gap round the engine bell', 'mm', 10, 200, 5)], run: (n, k) => { n.gap = Number(k.gap); return 'Swung through on the crane. It clears.'; }, tip: 'the bell has to slide out of a tube that is turning. Tip-off times time is distance.' },
    { id: 'vents', name: 'Cut the vents', group: 'Ring', blocked: ring, knobs: [dial('count', 'Vents', '', 0, 24, 1), pick('where', 'Place them', 'Just behind the step in the skin', 'On the smooth wall')], run: (n, k) => { n.vents = Number(k.count); n.step = k.where !== 'On the smooth wall'; return `${k.count} holes, the size of a hand.`; }, tip: 'an engine lights in here. And a whole rocket was once lost because a vent sat where the air made a shock.' },
    { id: 'test', name: 'Separation test', group: 'Prove', blocked: (n) => joint(n) || (!n.springs && 'There are no springs.'), knobs: [pick('how', 'Setup', 'Fire it on the floor', 'Hang both halves and film it')], run: (n, k) => {
      if (yes(n, 'live')) return { saw: 'It went off while someone was still holding it.', scrap: 'The joint fired in the shop. There was no safing plug.' };
      n.spent = true; if (k.how === 'Fire it on the floor') return 'Bang. It jumped.'; n.tested = true;
      return `Apart at ${away(n).toFixed(2)} m/s, turning ${tip(n).toFixed(2)}° a second. ${yes(n, 'caught') ? 'Nothing came off it.' : 'Two pieces hit the camera.'}`; }, tip: 'you get to see it once in flight, in the dark, at 60 km. Watch it here first. Then fit a new joint.' },
    { id: 'fresh', name: 'Fit a new joint and charge', group: 'Prove', blocked: joint, knobs: [], run: (n) => { n.spent = false; return 'New joint, new charge, new paperwork.'; }, tip: 'the last one is in pieces.' },
    { id: 'safing', name: 'Pull the safing plug', group: 'Prove', knobs: [], blocked: joint, run: (n) => { n.armed = true; return 'Out, with its red flag.'; }, tip: 'last of all.' },
  ],
  missing: (n) => ring(n) || (n.holes === undefined && 'There are no bolt holes.') || joint(n) || (!n.init && 'There is nothing to fire it.') || (n.springs === undefined && 'Nothing pushes the stages apart.'),
  measured: (n) => ({ holes: num(n, 'holes'), apart: away(n), tip: tip(n) }),
  faults: (n) => {
    const f = fault('interstage');
    return [
      ...f(n.skin === 'Plain sheet', 'Build the ring', 'climb', 'The rocket folded in the middle', 'The interstage was plain sheet. It buckled like an empty can.', 46),
      ...f(n.skin === 'Skin with stringers' && n.angle === undefined, 'Bend the stringers', 'climb', 'The rocket folded in the middle', 'The stringers were never bent or riveted in. The skin was on its own, and buckled like an empty can.', 46),
      ...f(n.angle !== undefined && Math.abs(num(n, 'angle') - 90) > 2.5, 'Bend the stringers', 'climb', 'The rocket folded in the middle', `The stringers were bent to ${num(n, 'angle').toFixed(0)}°, not 90. They touched the skin along one edge, and the rivets pulled out.`, 50),
      ...f(yes(n, 'cracked'), 'Bend the stringers', 'climb', 'The rocket folded in the middle', 'There were cracks along the bends of the stringers. The nose was too sharp for metal that hard.', 45),
      ...f(n.skin === 'Solid plate' || n.metal === 'Mild steel', 'Build the ring', 'climb', 'The rocket ran out of push', 'The interstage weighed as much as an engine.', 114),
      ...f(n.metal === 'Magnesium', 'Build the ring', 'staging', 'The interstage burned', 'Magnesium caught fire when stage 2 lit inside it.'),
      ...f(yes(n, 'chatter'), 'Drill the bolt holes', 'climb', 'The rocket folded in the middle', 'The holes were never reamed. Cracks ran from one rough hole to the next.', 78),
      ...f(n.joint === 'Bolts and a wrench on a string', 'Pick the separation joint', 'staging', 'The stages did not separate', 'There was no way to undo it from the ground.'),
      ...f(n.joint === 'Clamp band', 'Pick the separation joint', 'staging', yes(n, 'caught') ? 'The stages did not separate' : 'The band whipped into the engine', yes(n, 'caught') ? 'On a ring this wide the band relaxed, and one shoe hung on.' : 'NASA says to restrain a clamp band. This one was not.'),
      ...f(!yes(n, 'caught') && n.joint !== 'Clamp band', 'Pick the separation joint', 'staging', 'A loose piece hit the stage 2 engine', 'Fragments of the joint were free to fly.'),
      ...f(n.joint === 'Explosive bolts' && num(n, 'springs') > 0 && yes(n, 'caught'), 'Pick the separation joint', 'staging', 'The stages hung on by one bolt', 'With a dozen explosive bolts, all of them have to work. One did not.'),
      ...f(n.init !== 'Two, on separate wires', 'Wire the firing circuit', 'staging', 'The stages did not separate', n.init === 'One' ? 'The only initiator did not fire.' : 'Both initiators were on one wire, and the wire broke.'),
      ...f(!yes(n, 'armed') && !yes(n, 'live'), 'Pull the safing plug', 'staging', 'The stages did not separate', 'The safing plug was still in.'),
      ...f(yes(n, 'spent'), 'Fit a new joint and charge', 'climb', 'The stages came apart in flight', 'The joint had already been fired in the test. Tape was holding it.', 6),
      ...f(yes(n, 'live'), 'Wire the firing circuit', 'ignition', 'The stages came apart on the pad', 'Static set off a live charge.', 0.2),
      ...f(!yes(n, 'iso'), 'Soften the shock', 'staging', 'The next stage never lit', num(n, 'shelf') ? `${Math.round(passes(num(n, 'shelf')) * 20000).toLocaleString('en-US')} g of the bang got through and shook its valves shut. It happened on an Apollo flight.` : 'The bang of the joint shook its valves shut. It happened on an Apollo flight.'),
      ...f(num(n, 'shelf') > 0 && num(n, 'shelf') < 40, 'Soften the shock', 'climb', 'The avionics shelf shook loose', `It rang at ${num(n, 'shelf')} Hz, right where the engines shake the rocket.`, 47),
      ...f(num(n, 'squeeze') > 60, 'Fit the springs', 'staging', 'The stages hung together', 'The springs were coil bound and one had taken a set.'),
      ...f(away(n) < need, 'Fit the springs', 'staging', 'The spent stage ran into the next one', `The springs only parted them at ${away(n).toFixed(2)} m/s.`),
      ...f(tip(n) > 0.6, 'Fit the springs', 'staging', 'The engine bell hit the interstage', `It came away turning ${tip(n).toFixed(1)}° a second. The springs did not match.`),
      ...f(num(n, 'gap') < 50, 'Check the clearance', 'staging', 'The engine bell hit the interstage', `There were only ${num(n, 'gap')} mm to spare, and nothing comes out perfectly straight.`),
      ...f(num(n, 'vents') < 8, 'Cut the vents', 'staging', 'The interstage burst as stage 2 lit', 'The start gas had nowhere to go. NASA lost engines to the same thing.'),
      ...f(num(n, 'vents') > 16, 'Cut the vents', 'climb', 'The rocket folded in the middle', 'There was more hole than wall.', 53),
      ...f(yes(n, 'step'), 'Cut the vents', 'climb', 'The interstage burst', 'The vents sat behind a step in the skin, where a shock wave stood. Air was forced in instead of out.', 49),
    ];
  },
};
