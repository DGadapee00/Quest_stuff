import { bagOp, dial, fault, inOrder, leakOp, num, pick, upright, yes, type Notes, type Recipe } from './process';

/** Putting the engine together, setting it, and finding out. */
const joined = (n: Notes) => !yes(n, 'joined') && 'The injector and chamber are still two pieces.';
const leaks = (n: Notes) => n.seal !== 'Metal seal in a groove' || !yes(n, 'even') || yes(n, 'ringless');
/** The mixture it really runs at. Bigger fuel orifice, more fuel, lower ratio. */
export const mixture = (n: Notes): number => num(n, 'raw', 3.6) * (num(n, 'trim', 0.3) === 0 ? 1 : (0.3 / num(n, 'trim', 0.3)) ** 1.6);
const HOLD = 60;

export const engine: Recipe = {
  id: 's2Engine', title: 'Engine build and test',
  drawing: ['EN-500 rev A. Engine assembly', 'Fits the injector, chamber, pump, valve and gas generator you made', 'Mixture ratio on the test stand: 3.40 ±0.10', 'Injector and chamber: red mark to red mark', 'Flange bolts: 200 in·lbf, evenly', 'No leaks at 950 psi', 'Start: fuel arrives first. 100 to 300 ms', 'Oxygen side purged with dry nitrogen', 'Prove it: a full burn of 60 s or more', 'Then look inside before you sign'],
  ops: [
    { id: 'stack', name: 'Set injector on chamber', group: 'Build', hand: 'stack', knobs: [], blocked: (n) => yes(n, 'joined') && 'They are bolted together.',
      pieces: [{ name: 'Chamber', shape: 'chamber', tall: 0.13 }, { name: 'Seal ring', shape: 'cring', tall: 0.004 }, { name: 'Injector', shape: 'injector', tall: 0.04, marked: true }],
      run: (n, _k, h) => { const m = h.map ?? [1, 2, 3], holes = Math.round((h.turn ?? 0) / 15); n.set = false; if (!inOrder(m, 1, 3) || !upright(m, 1) || !upright(m, 3)) return 'It will not go together that way.'; n.set = true; n.ringless = !inOrder(m, 1, 2, 3); n.clock = holes; return `The injector is sitting on the chamber.${yes(n, 'ringless') ? ' The seal ring is not between them.' : ''}`; }, tip: 'the holes line up in 24 ways. One of them is right. Look for the red marks.' },
    { id: 'join', name: 'Join injector and chamber', group: 'Build', blocked: (n) => !yes(n, 'set') && 'The injector is not on the chamber.', knobs: [pick('seal', 'Seal', 'Soft O-ring in a step', 'Flat gasket', 'Metal seal in a groove'), pick('order', 'Bolts', 'One after another, round the circle', 'Star pattern, three passes'), dial('torque', 'Torque', 'in·lbf', 50, 350, 10)], run: (n, k) => { n.seal = String(k.seal); n.even = k.order === 'Star pattern, three passes' && Math.abs(Number(k.torque) - 200) <= 30; n.joined = true; return `24 bolts at ${k.torque} in·lbf. The flanges are closed.`; }, tip: 'the seal sees flame on one side and freezing oxygen on the other. The flange has to come down flat.' },
    { id: 'leak', ...((({ id: _id, ...rest }) => rest)(leakOp('Build', 950, leaks))) },
    { id: 'gimbal', name: 'Line up the thrust', group: 'Build', blocked: joined, knobs: [dial('shim', 'Shim', 'in', 0, 0.1, 0.005, 3)], run: (n, k, _h, c) => { n.lean = Math.abs(0.02 + 0.06 * c.luck(8) - Number(k.shim)) * 12; return `The laser says the thrust line is ${num(n, 'lean').toFixed(2)}° off.`; }, tip: 'try a shim, read the laser, try again.' },
    { id: 'cold', name: 'Cold flow the valves', group: 'Set', blocked: joined, knobs: [], run: (n, _k, _h, c) => { n.raw = 3.3 + 0.6 * c.luck(9); n.wetFlow = true; return `Mixture ratio as built: ${mixture(n).toFixed(2)}.`; }, tip: 'no two sets of plumbing flow the same. Find out where this one sits.' },
    { id: 'trim', name: 'Fit a fuel trim orifice', group: 'Set', blocked: joined, knobs: [dial('dia', 'Orifice', 'in', 0.2, 0.4, 0.002, 3)], run: (n, k) => { n.trim = Number(k.dia); return `A ${Number(k.dia).toFixed(3)} in orifice is in the fuel line. A 0.300 in one was there before.`; }, tip: 'a bigger hole passes more fuel. Change it, then cold flow again.' },
    { id: 'timing', name: 'Set the start', group: 'Set', blocked: joined, knobs: [pick('first', 'Opens first', 'Oxygen', 'Both together', 'Fuel'), dial('lead', 'By', 'ms', 0, 1000, 50), dial('spark', 'Spark on before', 'ms', 0, 1000, 50)], run: (n, k) => { n.first = String(k.first); n.lead = Number(k.lead); n.spark = Number(k.spark); return 'Sequence loaded.'; }, tip: 'hot copper and extra oxygen do not mix. And light the spark before there is anything to light.' },
    { id: 'purge', name: 'Purge and chill', group: 'Set', blocked: joined, knobs: [pick('gas', 'Purge with', 'Nothing', 'Shop air', 'Dry nitrogen'), dial('chill', 'Chill the pumps for', 'min', 0, 30, 1)], run: (n, k) => { n.purge = String(k.gas); n.chill = Number(k.chill); return Number(k.chill) >= 8 ? 'Frost all over. Clear liquid at the bleed.' : 'Frost on the pumps. The bleed spits gas and liquid.'; }, tip: 'watch the bleed. A pump that swallows a gas bubble runs away.' },
    { id: 'fire', name: 'Hot fire', group: 'Fire', blocked: joined, knobs: [dial('secs', 'Burn', 's', 1, 180, 1)], run: (n, k, _h, c) => {
      const secs = Number(k.secs), first = [...engineFaults(n), ...c.inherited].filter((x) => x.when !== 'staging' && x.when !== 'jettison' && !['Hot fire', 'Line up the thrust'].includes(x.step) && (x.step !== 'Seal it up' || x.part !== 's2Engine' || yes(n, 'oil'))).sort((a, b) => (a.after ?? 1) - (b.after ?? 1))[0];
      if (first && (first.after ?? 1) <= secs) return { saw: `At ${(first.after ?? 1).toFixed(1)} seconds: ${first.head.toLowerCase()}. ${first.step}: ${first.why}`, scrap: `${first.head}. ${first.why}`, destroys: true };
      const end = c.inherited.find((x) => x.when === 'staging' && x.part === 'valves'); n.burned = Math.max(num(n, 'burned'), secs); n.soot = n.open = true; return `${end ? `At shutdown: ${end.why} ` : ''}${secs} seconds, steady. ${first && (first.after ?? 1) < secs * 2 ? 'Near the end the exhaust had a green flicker in it.' : 'The exhaust stayed clear.'} Mixture ratio ${mixture(n).toFixed(2)}.`;
    }, tip: 'a short burn proves it starts. Only a long one proves it lasts. Copper burns green.' },
    { id: 'look', name: 'Look inside', group: 'Fire', hand: 'sweep', blocked: (n) => !yes(n, 'soot') && 'It has not been fired.', knobs: [], run: (n, _k, h, c) => { n.looked = h.cover > 0.85; const soon = c.inherited.some((x) => (x.after ?? 1) < num(n, 'burned') * 3 ); return h.cover < 0.85 ? 'You did not get all the way round.' : soon ? 'There is a blue streak down one side, and the copper is rough.' : 'Even soot. No streaks, no roughness.'; }, tip: 'the wall keeps a record of the burn.' },
    { id: 'after', name: 'Dry it out after firing', group: 'Fire', blocked: (n) => !yes(n, 'soot') && 'It has not been fired.', knobs: [dial('min', 'Warm nitrogen', 'min', 0, 60, 5)], run: (n, k) => { if (Number(k.min) >= 20) n.soot = false; return Number(k.min) >= 20 ? 'Dry. The wipe comes out clean.' : 'The wipe is still damp.'; }, tip: 'burning methane makes water, and it runs down into the injector.' },
    { id: 'plug', name: 'Fit the throat plug', group: 'Finish', blocked: joined, knobs: [pick('flag', 'Tag', 'No tag', 'Red flag')], run: (n) => { n.plug = true; return 'A foam plug keeps birds out.'; }, tip: 'only for storage. It comes out before you sign.' },
    { id: 'unplug', name: 'Take the throat plug out', group: 'Finish', blocked: (n) => !yes(n, 'plug') && 'There is no plug in it.', knobs: [], run: (n) => { n.plug = false; return 'Out, and counted.'; }, tip: 'count the plugs. All of them.' },
    bagOp('Finish'),
  ],
  missing: (n) => joined(n) || (n.first === undefined && 'It has no start sequence.'),
  measured: (n) => ({ throat: num(n, 'throat', 52), mix: mixture(n) }),
  faults: (n) => engineFaults(n),
};

function engineFaults(n: Notes): ReturnType<Recipe['faults']> {
  const f = fault('s2Engine'), mr = mixture(n);
  return [
    ...f(leaks(n), 'Join injector and chamber', 'ignition', 'Hot gas cut through the injector joint', n.seal === 'Metal seal in a groove' ? yes(n, 'ringless') ? 'There was no seal ring in it.' : 'The flange was pulled down unevenly, so the seal was loose on one side.' : 'That seal cannot live there. It froze, shrank and let the flame past.', 5),
    ...f(num(n, 'clock') !== 0, 'Set injector on chamber', 'climb', 'The chamber wall burned through', `The injector sat ${Math.abs(num(n, 'clock'))} bolt hole${Math.abs(num(n, 'clock')) === 1 ? '' : 's'} round from its mark. The film holes missed the spots they were drilled to protect.`, 52),
    ...f(n.first !== 'Fuel' || num(n, 'lead') < 100, 'Set the start', 'ignition', 'The engine burned itself at start', 'Oxygen got in first. For a moment it was burning the copper.', 0.3),
    ...f(n.first === 'Fuel' && (num(n, 'lead') > 300 || num(n, 'spark') < 100), 'Set the start', 'ignition', 'Hard start', 'Fuel pooled in the chamber before it lit, and it all went at once.', 0.2),
    ...f(n.purge !== 'Dry nitrogen', 'Purge and chill', 'ignition', 'The injector popped at start', n.purge === 'Shop air' ? 'Shop air carried water and oil into the oxygen side. It froze in the holes.' : 'Methane had drifted up into the oxygen side.', 0.4),
    ...f(num(n, 'chill') < 8, 'Purge and chill', 'ignition', 'The oxygen pump tore itself apart', 'It swallowed a bubble of gas, lost its load and overspeeded.', 0.6),
    ...f(Math.abs(mr - 3.4) > 0.125, 'Fit a fuel trim orifice', 'climb', 'The throat burned through', `It ran at a mixture ratio of ${mr.toFixed(2)}. The design was 3.40.`, 40),
    ...f(num(n, 'lean', 1) > 0.25, 'Line up the thrust', 'climb', 'The rocket could not hold its course', `The thrust line was ${num(n, 'lean', 1).toFixed(2)}° off.`, 75),
    ...f(yes(n, 'plug'), 'Take the throat plug out', 'ignition', 'The engine blew up at start', 'The foam plug was still in the throat.', 0.1),
    ...f(yes(n, 'soot'), 'Dry it out after firing', 'ignition', 'The injector popped at start', 'Water from the last test had frozen in the oxygen holes.', 0.5),
    ...f(yes(n, 'oil') || n.open !== false, 'Seal it up', 'ignition', 'Fire in the oxygen side', yes(n, 'oil') ? 'What it was covered with left dirt inside.' : 'It stood open in the shop. Dust and grease settled inside.', 0.7),
    ...f(num(n, 'burned') < HOLD, 'Hot fire', 'climb', 'An engine quit', 'It was never run for a full burn, and a valve bearing seized once it got cold right through.', 95),
  ];
}
