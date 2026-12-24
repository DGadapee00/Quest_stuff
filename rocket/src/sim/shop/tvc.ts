import { Steer, Wrench } from './handwork';
import { dial, fault, inOrder, num, pick, snug, upright, yes, type Notes, type Recipe } from './process';

/** Thrust vector control: two actuators push each engine sideways to steer. */
const built = (n: Notes) => !yes(n, 'built') && 'The actuators are not on the engine.';
/** The push it has to make: friction in the bearing, stiff hoses, and the engine's own weight on the move. */
const load = (n: Notes) => (n.bearing === 'Woven Teflon liner' ? 1.1 : 2.4) + (n.hoses === 'Straight across the joint' ? 2.6 : 0.5) + 1.2; // kN
const push = (n: Notes) => (n.motor === 'Hobby servo' ? 0.4 : 0.035) * num(n, 'gear', 1) * (n.motor === 'Brushless motor and ball screw' ? 1 : n.motor === 'Hydraulic piston' ? 1.6 : 0.03);
export const slew = (n: Notes) => 1400 / Math.max(1, num(n, 'gear', 1)); // degrees a second
export const quick = (n: Notes) => Math.min(25, (slew(n) * num(n, 'gain')) / 20);
const nullAt = (turn: number, l: (n: number) => number) => 1.6 - 3 * l(81) + turn / 240;

export const tvc: Recipe = {
  id: 'tvc', title: 'Engine steering',
  drawing: ['TV-700 rev A. Thrust vector control, two axes', 'Swings each outer engine ±5.0°, stops at 5.5°', 'At least 10° a second under full load', 'Pushes 1.5 times the load it will ever see. Swinging the engine takes 1.2 kN. The joint adds 1.1 if it slides on Teflon, 2.4 if not. Hoses add 0.5 looped, 2.6 straight', 'Centered within 0.10°', 'Follows a command within 60 ms, overshoot under 20%', 'Positive pitch command: nozzle swings toward the DOWN mark', 'Bearing carries full thrust, cold and dry', 'Hoses must not steer the engine', 'Still works with one motor winding open'],
  ops: [
    { id: 'bearing', name: 'Pick the gimbal bearing', group: 'Mount', knobs: [pick('metal', 'Block', '6061 aluminum', 'Titanium', '17-4 stainless'), pick('liner', 'Sliding face', 'Bare metal, greased', 'Bronze bushing', 'Woven Teflon liner')], run: (n, k) => { n.block = String(k.metal); n.bearing = String(k.liner); n.jointed = false; return 'The parts are on the table.'; }, tip: 'the whole push of the engine goes through this one joint. Grease goes stiff in the cold.' },
    { id: 'joint', name: 'Put the joint together', group: 'Mount', hand: 'stack', blocked: (n) => !n.bearing && 'There are no parts for it yet.', knobs: [],
      pieces: [{ name: 'Lower cup', shape: 'cup', tall: 0.026 }, { name: 'Swivel ball', shape: 'swivel', tall: 0.052 }, { name: 'Upper cup', shape: 'cup', tall: 0.026 }, { name: 'Clamp ring', shape: 'ring', tall: 0.022 }],
      run: (n, _k, h) => { const m = h.map ?? [1, 2, -3, 4]; n.jointed = false; if (m.length < 4) return `${4 - m.length === 1 ? 'One piece is' : `${4 - m.length} pieces are`} still on the table. It falls apart in your hands.`; if (!inOrder(m, 1, 2, 3, 4) && !inOrder(m, 3, 2, 1, 4)) return 'It will not close. The ball has to sit between the cups, and the clamp ring goes on last.'; n.jointed = true; n.edgy = !(upright(m, Math.abs(m[0])) && upright(m, -Math.abs(m[2]))); return 'Clamped. It swivels in two directions.'; }, tip: 'the ball should lie in both cups. Look at the hollow side of each one before you set it down.' },
    { id: 'motor', name: 'Pick the actuators', group: 'Actuator', knobs: [pick('kind', 'Kind', 'Hobby servo', 'Hydraulic piston', 'Brushless motor and ball screw'), pick('wind', 'Windings', 'One', 'Two, separate drivers')], run: (n, k) => { n.motor = String(k.kind); n.wind = String(k.wind); return 'Two for each engine, at right angles.'; }, tip: 'hydraulics push hardest, but then you own a pump, a tank and a hundred places to leak.' },
    { id: 'gear', name: 'Cut the gears', group: 'Actuator', blocked: (n) => !n.motor && 'There is no actuator.', knobs: [dial('ratio', 'Motor turns per screw turn', '', 10, 300, 5)], run: (n, k) => { n.gear = Number(k.ratio); return `Free speed ${slew(n).toFixed(1)}° a second. Stall push ${push(n).toFixed(1)} kN.`; }, tip: 'gears trade speed for push. The drawing wants both, so the answer is in the middle.' },
    { id: 'stops', name: 'Set the hard stops', group: 'Mount', blocked: (n) => !n.bearing && 'There is no joint.', knobs: [dial('deg', 'Stop at', '°', 1, 12, 0.5, 1)], run: (n, k) => { n.stop = Number(k.deg); return n.stop as number > 7 ? 'At full swing the bells touch.' : 'Clear all round.'; }, tip: 'nine engines in a circle, all swinging. Ask how close they come.' },
    { id: 'hoses', name: 'Route the hoses', group: 'Mount', knobs: [pick('how', 'Across the joint', 'Straight across the joint', 'Loops through the pivot')], run: (n, k) => { n.hoses = String(k.how); return 'Clipped down.'; }, tip: 'a cold hose at 90 bar is a spring. Bend it where the engine turns, not beside it.' },
    { id: 'mount', name: 'Bolt the actuators on', group: 'Mount', hand: 'bolts', job: () => new Wrench(35, 'ft·lbf'), blocked: (n) => (!n.motor && 'There are no actuators.') || (!n.gear && 'It has no gears.') || (!n.bearing && 'There is no joint.') || (!yes(n, 'jointed') && 'The joint is in pieces.'), knobs: [pick('lock', 'Lock with', 'Nothing', 'Thread locker', 'Safety wire')], run: (n, k, h) => { n.built = true; n.even = snug(h); n.locked = k.lock === 'Safety wire'; return 'Solid.'; }, tip: 'nothing on a rocket shakes harder than this. Thread locker lets go when it is hot.' },
    { id: 'null', name: 'Center it', group: 'Set', hand: 'turn', blocked: built, knobs: [], feel: (_n, _k, turn, l) => `${nullAt(turn, l).toFixed(2)}°`, run: (n, _k, h, c) => { n.off = nullAt(h.turn ?? 0, c.luck); return `Locked ${num(n, 'off').toFixed(2)}° from center.`; }, tip: 'turn the rod end until the laser reads zero. Every engine on the rocket copies this.' },
    { id: 'wire', name: 'Connect the position sensors', group: 'Set', blocked: built, knobs: [pick('way', 'Red and black', 'Red to A, black to B', 'Red to B, black to A')], run: (n, k, _h, c) => { n.backward = (k.way === 'Red to A, black to B') === c.luck(82) < 0.5; n.wired = true; return 'The meter reads. It goes one way when you push it.'; }, tip: 'half of these are wound the other way round, and nothing on the label says so. Find out with the polarity check.' },
    { id: 'gain', name: 'Set the servo gain', group: 'Set', blocked: built, knobs: [dial('gain', 'Gain', '1/s', 1, 60, 1)], run: (n, k) => { n.gain = Number(k.gain); return 'Loaded.'; }, tip: 'low is lazy, high is nervous. The step test shows which.' },
    { id: 'step', name: 'Step test', group: 'Test', hand: 'steer', job: (n, k, l) => servo(n, l, Number(k.load) || 0, 'Take the stick and jerk it to one side. Watch how fast the engine follows, and whether it swings past. The line on the screen is the motor’s own sensor.'), blocked: (n) => built(n) || (!n.gain && 'It has no gain set.'), knobs: [dial('load', 'Pushing against', 'kN', 0, 12, 0.1, 1)], run: (n, k, h) => {
      if (h.got && Number(h.got.moved) < 3) return 'The stick was hardly moved. Nothing to read.';
      if (yes(n, 'backward') && yes(n, 'wired')) return 'It ran straight to the stop and sat there humming.';
      const kN = Number(k.load) || 0; if (push(n) < kN) return 'It started to move, then stopped.';
      const g = num(n, 'gain'); return `Got there in ${Math.round(delay(n))} ms and overshot by ${Math.max(0, Math.round((g - 18) * 1.6))} percent.${push(n) < 1.5 * kN ? ' The motor got hot.' : ''}`;
    }, tip: 'an unloaded actuator always looks good. Add up what it has to push in flight and load it with that.' },
    { id: 'polarity', name: 'Polarity check, end to end', group: 'Test', hand: 'steer', job: (n, _k, l) => servo(n, l, 0, 'Push the stick toward DOWN and hold it. Then look at the nozzle, not at the screen. Which mark does it swing to?'), blocked: (n) => built(n) || (!n.gain && 'It has no gain set.'), knobs: [], run: (n, _k, h, c) => { if (h.got && Number(h.got.held) < 0.5) return 'The stick was not held over long enough to see anything.'; if (yes(n, 'backward') && yes(n, 'wired')) return 'It ran hard over and hummed. There is nothing to read until that is put right.'; const wrong = c.luck(83) < 0.5 !== yes(n, 'flip'); return wrong ? 'You sent plus five degrees. The nozzle swung toward the UP mark.' : 'You sent plus five degrees. The nozzle swung toward the DOWN mark.'; }, tip: 'rockets have been lost to one swapped sign. Stand under it and look.' },
    { id: 'flip', name: 'Swap the command sign', group: 'Test', knobs: [], run: (n) => { n.flip = !yes(n, 'flip'); return 'Swapped.'; }, tip: 'only if you saw it go the wrong way.' },
    { id: 'sign', name: 'Write down the command sign', group: 'Test', knobs: [], blocked: built, run: (n, _k, _h, c) => { n.wrongWay = c.luck(83) < 0.5 !== yes(n, 'flip'); n.signed = true; return `Command sign: ${yes(n, 'flip') ? 'swapped' : 'as wired'}.`; }, tip: 'the flight software reads this. Do it last.' },
    { id: 'life', name: 'Wear it in', group: 'Test', blocked: built, knobs: [dial('cycles', 'Full strokes', '', 0, 2000, 50)], run: (n, k) => { n.cycles = num(n, 'cycles') + Number(k.cycles); return `${n.cycles} strokes so far.`; }, tip: 'a few hundred finds the weak ones. A few thousand makes weak ones.' },
  ],
  missing: (n) => (!yes(n, 'jointed') && 'The joint is in pieces.') || built(n) || (n.off === undefined && 'It was never centered.') || (!yes(n, 'wired') && 'The position sensors are not connected.') || (!n.gain && 'It has no gain set.') || (!yes(n, 'signed') && 'Nobody has written down the command sign.'),
  measured: (n) => ({ off: Math.abs(num(n, 'off')), swing: Math.min(num(n, 'stop', 1), 5), slew: slew(n) }),
  faults: (n) => {
    const f = fault('tvc');
    return [
      ...f(yes(n, 'backward'), 'Connect the position sensors', 'ignition', 'An engine swung hard over and stuck', 'The position sensor was wired backward, so the servo drove away from center.', 0.8),
      ...f(yes(n, 'wrongWay'), 'Polarity check, end to end', 'climb', 'The rocket flipped over', 'Every correction went the wrong way. The command sign was reversed.', 3),
      ...f(n.block === '6061 aluminum', 'Pick the gimbal bearing', 'climb', 'The engine tore off its mount', 'The aluminum gimbal block crushed under full thrust.', 26),
      ...f(n.bearing === 'Bare metal, greased', 'Pick the gimbal bearing', 'climb', 'The engine froze in place', 'Grease turned solid in the cold and the joint seized.', 32),
      ...f(yes(n, 'edgy'), 'Put the joint together', 'climb', 'The engine froze in place', 'A cup of the joint was in upside down. The ball rode on its thin rim, and dug in.', 28),
      ...f(n.motor === 'Hydraulic piston', 'Pick the actuators', 'climb', 'The steering went limp', 'Hydraulic oil leaked past a cold seal until there was none left. This rocket has no room for a spare pump.', 81),
      ...f(push(n) < 1.5 * load(n), 'Cut the gears', 'climb', 'The steering stalled in the wind', `It could push ${push(n).toFixed(1)} kN against a load of ${load(n).toFixed(1)}. The drawing asks for 1.5 times.`, 54),
      ...f(slew(n) < 10, 'Cut the gears', 'climb', 'The rocket broke up in the wind', `The engines could only swing ${slew(n).toFixed(0)}° a second. The gust was over before they got there.`, 56),
      ...f(n.wind === 'One', 'Pick the actuators', 'climb', 'The steering went limp', 'One winding opened up. There was no second one.', 88),
      ...f(num(n, 'stop') < 5, 'Set the hard stops', 'climb', 'The rocket broke up in the wind', 'It needed five degrees and hit the stops first.', 55),
      ...f(num(n, 'stop') > 7, 'Set the hard stops', 'ignition', 'Two engines hit each other', 'The stops let the bells touch in the start checks.', 0.4),
      ...f(Math.abs(num(n, 'off')) > 0.13, 'Center it', 'climb', 'The rocket hit the tower', `The engines sat ${Math.abs(num(n, 'off')).toFixed(2)}° off center, so it slid sideways as it rose.`, 2),
      ...f(num(n, 'gain') > 30, 'Set the servo gain', 'climb', 'The steering shook itself apart', 'The servo gain was so high that it never stopped hunting.', 19),
      ...f(num(n, 'gain') <= 30 && delay(n) > 75 && slew(n) >= 10, 'Set the servo gain', 'climb', 'The rocket broke up in the wind', `The engines took ${Math.round(delay(n))} ms to answer.`, 57),
      ...f(!yes(n, 'even') || !yes(n, 'locked'), 'Bolt the actuators on', 'climb', 'An actuator came off', yes(n, 'even') ? 'The bolts shook loose. Nothing was locking them that could stand the heat.' : 'The bolts were pulled round the circle and never shared the load.', 62),
      ...f(num(n, 'cycles') < 200 || num(n, 'cycles') > 3000, 'Wear it in', 'climb', 'A ball screw jammed', num(n, 'cycles') < 200 ? 'It had hardly moved before flight. The first full strokes under load found the bad ball.' : 'It was worn out before it flew.', 69),
    ];
  },
};
/** The servo as it really is, wires and all. */
function servo(n: Notes, l: (n: number) => number, kN: number, ask: string): Steer { return new Steer({ gain: num(n, 'gain'), slew: slew(n), stop: num(n, 'stop', 5.5), runaway: yes(n, 'backward') && yes(n, 'wired'), flipped: l(83) < 0.5 !== yes(n, 'flip'), stalls: push(n) < kN, off: num(n, 'off') }, ask); }
function delay(n: Notes): number { return 1000 / Math.max(1, num(n, 'gain')) + 120 / Math.max(1, slew(n)); }
