import { Wrench } from './handwork';
import { bagOp, cleanOp, countOp, dial, dirt, dryOp, fault, leakOp, lightOp, num, pick, snug, yes, type Notes, type Recipe } from './process';

/** Burns a little propellant, very rich, to spin the turbine. And the spark that starts everything. */
export const NEED = 100; // percent of the power the pumps want
export const gasTemp = (mr: number): number => 620 + 1050 * mr; // K. Rich: far more methane than it can burn
const body = (n: Notes) => !n.metal && 'There is no body yet.';
const power = (n: Notes, l: (n: number) => number) => 100 * (num(n, 'jet') / (2.6 + 0.5 * l(71))) ** 2 * (gasTemp(num(n, 'mr')) / 1000);
export const gasgen: Recipe = {
  id: 'gasgen', title: 'Gas generator',
  drawing: ['GG-640 rev A. Gas generator and igniter', 'Drive gas 950 to 1050 K. The turbine takes no more', 'Power 100 ±5 percent of what the pumps want', 'Runs very rich, so almost no free oxygen', 'Lights every time, hot, cold, wet or dry', 'Stage 2 lights in vacuum', 'Duct grows 0.09 in when hot', 'No leaks at 900 psi', 'Cleanliness: level 4, 1 mg/ft² residue'],
  ops: [
    { id: 'body', name: 'Make the body', group: 'Burner', knobs: [pick('metal', 'Metal', '321 stainless', '6061 aluminum', 'Hastelloy X', 'Titanium'), dial('mix', 'Mixing length', 'in', 1, 12, 0.5, 1)], run: (n, k) => { n.metal = String(k.metal); n.mix = Number(k.mix); return 'A can, a little bigger than a fist.'; }, tip: 'red hot, at pressure, for minutes. And the gas has to be the same temperature all across by the time it leaves.' },
    { id: 'mr', name: 'Set the mixture', group: 'Burner', blocked: body, knobs: [dial('mr', 'Oxygen to fuel ratio', '', 0.1, 1.5, 0.01, 2)], run: (n, k) => { n.mr = Number(k.mr); return 'Orifices fitted.'; }, tip: 'the engine wants 3.4. The turbine would last a second at that. The library has the line of temperature against mixture.' },
    { id: 'jet', name: 'Size the turbine nozzle', group: 'Burner', blocked: body, knobs: [dial('dia', 'Nozzle', 'mm', 1, 5, 0.05, 2)], run: (n, k) => { n.jet = Number(k.dia); return 'Reamed and polished.'; }, tip: 'more hole, more gas, more power. Test, then change it. It goes with the square.' },
    { id: 'spark', name: 'Pick the igniter', group: 'Igniter', knobs: [pick('kind', 'Kind', 'Glow plug', 'One-shot powder charge', 'Spark torch, one exciter', 'Spark torch, two exciters')], run: (n, k) => { n.spark = String(k.kind); return 'It fits the boss.'; }, tip: 'think about how many times it has to light, and what happens if one wire breaks.' },
    { id: 'gap', name: 'Set the spark gap', group: 'Igniter', hand: 'turn', blocked: (n) => !n.spark && 'There is no igniter.', knobs: [], feel: (_n, _k, turn, l) => `${gapAt(turn, l).toFixed(3)} in`, run: (n, _k, h, c) => { n.gap = gapAt(h.turn ?? 0, c.luck); return `Locked at ${num(n, 'gap').toFixed(3)} in.`; }, tip: 'the exciter sheet says 0.030 to 0.040. Too wide and it will not jump when the pressure is up.' },
    { id: 'pot', name: 'Seal the exciter', group: 'Igniter', knobs: [pick('how', 'Box', 'Vented', 'Potted solid', 'Sealed with air inside')], run: (n, k) => { n.pot = String(k.how); return 'Done.'; }, tip: 'high voltage loves thin air. On the way up, the air gets thin.' },
    { id: 'sparks', name: 'Spark test', group: 'Igniter', blocked: (n) => !n.gap && 'The gap is not set.', knobs: [pick('where', 'In', 'The open shop', 'A vacuum tank')], run: (n, k) => k.where === 'A vacuum tank' && n.pot !== 'Potted solid' ? 'No spark at the tip. There is a purple glow inside the box.' : num(n, 'gap') > 0.045 ? 'It misses about one in four.' : num(n, 'gap') < 0.022 ? 'Small, thin sparks.' : 'Fat blue sparks, every time.', tip: 'the shop is not where stage 2 lights.' },
    { id: 'duct', name: 'Fit the hot gas duct', group: 'Build', blocked: body, knobs: [pick('how', 'Duct', 'Straight tube', 'Tube with a bellows'), pick('seal', 'Joint seal', 'Kel-F ring', 'Copper gasket', 'Pressure-assisted metal seal')], run: (n, k) => { n.duct = String(k.how); n.seal = String(k.seal); return 'Bolted to the turbine.'; }, tip: 'it grows as it heats, and it goes from freezing to red hot in a second.' },
    { id: 'bolt', name: 'Bolt it up', group: 'Build', hand: 'bolts', job: () => new Wrench(90, 'in·lbf'), blocked: (n) => body(n) || (!n.duct && 'There is no duct.') || (!n.spark && 'There is no igniter.'), knobs: [], run: (n, _k, h) => { const o = h.map ?? []; n.built = true; n.even = h.got ? snug(h) : o.length >= 16 && new Set(o).size === 8 && o.every((b, i) => !i || i % 8 === 0 || i % 2 === 0 || Math.min(Math.abs(b - o[i - 1]), 8 - Math.abs(b - o[i - 1])) >= 3); return `${o.length} wrench pulls.`; }, tip: 'across, not around. Twice.' },
    leakOp('Test', 900, (n) => !yes(n, 'even')),
    { id: 'burn', name: 'Fire it alone', group: 'Test', blocked: (n) => (!yes(n, 'built') && 'It is in pieces.') || (!n.mr && 'The mixture is not set.') || (!n.jet && 'There is no nozzle.'), knobs: [dial('secs', 'Burn', 's', 1, 120, 1)], run: (n, k, _h, c) => {
      const t = gasTemp(num(n, 'mr')), streak = num(n, 'mix') < 5 ? 260 : 25; n.soot = true;
      if (n.metal === '6061 aluminum' || t + streak > 1700) return { saw: 'It glowed white and was gone.', scrap: 'The gas generator melted on the stand.' };
      if (n.spark === 'One-shot powder charge') n.used = true;
      n.burned = Math.max(num(n, 'burned'), Number(k.secs)); n.power = power(n, c.luck);
      return `${t.toFixed(0)} K on average, ${(t + streak).toFixed(0)} at the hottest probe. Power ${num(n, 'power').toFixed(0)} percent.`;
    }, tip: 'cheap to run on its own. Read the hottest probe, not the average. A turbine blade feels every streak.' },
    { id: 'swab', name: 'Clean out the soot', group: 'Test', blocked: body, knobs: [], run: (n) => { n.soot = false; return 'Black, black, gray, white.'; }, tip: 'rich flames make soot. Soot fills small holes.' },
    dryOp('Clean'), cleanOp('Clean'), countOp('Clean'), lightOp('Clean'), bagOp('Clean'),
  ],
  missing: (n) => (!yes(n, 'built') && 'It is in pieces.') || (!n.mr && 'The mixture is not set.') || (!n.jet && 'There is no nozzle.') || (!n.gap && 'The spark gap is not set.'),
  measured: (n) => ({ temp: gasTemp(num(n, 'mr')), power: num(n, 'power', 60) }),
  faults: (n) => {
    const f = fault('gasgen'), t = gasTemp(num(n, 'mr')), torch = String(n.spark).startsWith('Spark');
    return [
      ...f(n.metal === '6061 aluminum' || n.metal === 'Titanium', 'Make the body', 'ignition', 'The gas generator melted', n.metal === 'Titanium' ? 'Titanium caught fire where the oxygen came in.' : 'Aluminum melts at 900 K. The gas was hotter.', 1),
      ...f(n.metal === '321 stainless', 'Make the body', 'climb', 'The gas generator burst', '321 stainless has little strength left at 1000 K. It swelled, then split.', 43),
      ...f(num(n, 'mix') < 5, 'Make the body', 'climb', 'A turbine blade melted', 'The gas had not finished mixing. One hot streak hit the blades the whole way.', 17),
      ...f(num(n, 'mix') > 9, 'Make the body', 'ignition', 'The gas generator rang and cracked', 'A can that long is an organ pipe.', 8),
      ...f(t > 1070, 'Set the mixture', 'ignition', 'The turbine melted', `The drive gas was ${t.toFixed(0)} K. The turbine was good for 1050.`, t > 1250 ? 2 : 22),
      ...f(t < 930, 'Set the mixture', 'climb', 'The turbine gummed up with soot', `At ${t.toFixed(0)} K the methane did not burn clean.`, 65),
      ...f(Math.abs(num(n, 'power', 60) - 100) > 8, 'Size the turbine nozzle', 'ignition', 'The pumps ran at the wrong speed', n.power === undefined ? 'It was never fired on its own to see how much power it made.' : `It made ${num(n, 'power').toFixed(0)} percent of the power the pumps wanted.`, 2.5),
      ...f(!torch && n.spark !== undefined, 'Pick the igniter', 'ignition', 'The engine never lit', n.spark === 'Glow plug' ? 'The cold propellant put the glow plug out.' : 'A powder charge lights once. The first engine test used it up.', 0.5),
      ...f(n.spark === 'Spark torch, one exciter', 'Pick the igniter', 'staging', 'The next stage never lit', 'The one exciter failed. There was no other.'),
      ...f(num(n, 'gap') < 0.025 || num(n, 'gap') > 0.045, 'Set the spark gap', 'ignition', 'Hard start', `The gap was ${num(n, 'gap').toFixed(3)} in. It lit late, onto a puddle.`, 0.3),
      ...f(n.pot !== 'Potted solid', 'Seal the exciter', 'staging', 'The next stage never lit', 'In thin air the high voltage arced inside its own box and never reached the tip.'),
      ...f(n.duct !== 'Tube with a bellows', 'Fit the hot gas duct', 'climb', 'The hot gas duct tore', 'It grew 0.09 in and had nowhere to go.', 14),
      ...f(n.seal !== 'Pressure-assisted metal seal', 'Fit the hot gas duct', 'climb', 'Hot gas cut through a joint', n.seal === 'Kel-F ring' ? 'The plastic ring was vapor in a second.' : 'The copper gasket crept thin and let go.', n.seal === 'Kel-F ring' ? 2 : 37),
      ...f(!yes(n, 'even'), 'Bolt it up', 'climb', 'Hot gas cut through a joint', 'The flange was pulled down round the circle and never sat flat.', 29),
      ...f(yes(n, 'soot'), 'Clean out the soot', 'climb', 'The gas generator lost power', 'Soot from its test still sat in the injector holes.', 48),
      ...dirt('gasgen', n, 'gas generator'),
    ];
  },
};
const gapAt = (turn: number, l: (n: number) => number): number => Math.max(0, 0.06 + 0.03 * l(72) - turn / 7200);
