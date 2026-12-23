import { bagOp, cleanOp, countOp, dial, dirt, dryOp, fault, lightOp, num, pick, yes, type Notes, type Recipe } from './process';

/** The main oxygen valve: a ball valve that must seal at -297 °F and move on time, every time. */
export const LIMIT = 3; // standard cubic inches a minute of helium at 500 psi, from SP-8097
const PIPE = 45; // mm
const body = (n: Notes) => !n.body && 'There is no body yet.';
const ball = (n: Notes) => !n.finish && 'There is no ball yet.';
const built = (n: Notes) => !yes(n, 'built') && 'It is in pieces.';
/** Leakage in scim. Plastic shrinks far more than metal, so a seal that is tight warm may not be cold. */
export function leaks(n: Notes, cold: boolean): number {
  const squeeze = num(n, 'squeeze') - (cold ? 0.0085 : 0) + (n.spring === 'Spring behind the seal' ? 0.006 : 0);
  return Math.max(0, (num(n, 'finish', 60) - 3) * 0.12) + (squeeze < 0.003 ? 400 * (0.003 - squeeze) * 25 : 0) + (yes(n, 'scratched') ? 22 : 0) + (cold && n.seal !== 'Kel-F' ? (n.seal === 'Teflon' ? 7 : 900) : 0);
}
export const valves: Recipe = {
  id: 'valves', title: 'Main valve',
  drawing: ['VA-650 rev A. Main oxygen valve, ball type', `Bore ${PIPE} mm. Liquid oxygen at 90 bar, -297 °F`, `Leak past the ball: ${LIMIT} scim of helium at 500 psi, cold`, 'Opens in 150 ms, ±30', 'Closing surge in the line 5 bar or less', 'With the power gone it must close itself', 'Liquid trapped in the ball must have a way out', 'Nothing loose bigger than a grain of dust', 'Cleanliness: level 4, 1 mg/ft² residue'],
  ops: [
    { id: 'body', name: 'Machine the body', group: 'Parts', knobs: [pick('metal', 'Metal', 'Ti-6Al-4V', 'Carbon steel', '6061 aluminum, bare', '347 stainless')], run: (n, k) => { n.body = String(k.metal); n.burr = 1; return 'Six holes meet inside it. The edges feel smooth.'; }, tip: 'cold, oxygen, and a ball rubbing in it.' },
    { id: 'ball', name: 'Lap the ball', group: 'Parts', hand: 'sweep', knobs: [dial('grit', 'Paste', 'micron', 1, 30, 1)], run: (n, k, h) => { const was = num(n, 'finish', 63), floor = 1 + Number(k.grit) * 0.9; n.finish = Math.max(floor, was - (was - floor) * h.cover * Math.min(1, 0.2 + Number(k.grit) / 15)); return `${num(n, 'finish').toFixed(0)} microinches on the gauge.`; }, tip: 'coarse first, then finer. The seal only touches the peaks.' },
    { id: 'vent', name: 'Drill the ball vent', group: 'Parts', blocked: ball, knobs: [pick('where', 'Hole', 'No hole', 'To the engine side when shut', 'To the tank side when shut')], run: (n, k) => { n.vent = String(k.where); n.burr = 1; return k.where === 'No hole' ? 'The ball is left as it is.' : 'A 1 mm hole.'; }, tip: 'shut the valve and the ball is full of liquid oxygen with nowhere to go. Now let it warm up.' },
    { id: 'burrs', name: 'Break the burrs at 10x', group: 'Parts', hand: 'sweep', blocked: body, knobs: [pick('look', 'Look with', 'Bare eye', '10x microscope')], run: (n, k, h) => { n.burr = num(n, 'burr', 1) * (1 - h.cover * (k.look === '10x microscope' ? 1 : 0.6)); return h.cover < 0.95 ? 'Some edges were not looked at.' : 'Every edge looked at.'; }, tip: 'NASA had valves fail from burrs that snapped off during assembly. They looked at every part under a microscope.' },
    { id: 'seal', name: 'Cut the seal', group: 'Seal', knobs: [pick('kind', 'Material', 'Buna-N rubber', 'Teflon', 'Kel-F'), dial('squeeze', 'Squeeze', 'in', 0, 0.02, 0.001, 3), pick('spring', 'Backing', 'None', 'Spring behind the seal')], run: (n, k) => { n.seal = String(k.kind); n.squeeze = Number(k.squeeze); n.spring = String(k.spring); return 'A clean ring, no nicks.'; }, tip: 'plastic shrinks several times as much as metal. What is tight on the bench is loose at -297.' },
    { id: 'lube', name: 'Lubricate the stem', group: 'Seal', knobs: [pick('with', 'With', 'Nothing', 'Silicone grease', 'Moly disulfide in oil', 'Oxygen-safe fluorinated grease')], run: (n, k) => { n.lube = String(k.with); return 'It turns freely.'; }, tip: 'most grease is fuel.' },
    { id: 'build', name: 'Put it together', group: 'Build', blocked: (n) => body(n) || ball(n) || (!n.seal && 'There is no seal.'), knobs: [pick('fail', 'Return spring', 'Pushes it open', 'Pushes it shut'), pick('push', 'Seat the ball', 'Tap it in', 'Press it in with the seal greased', 'Guide sleeve over the port edges')], run: (n, k) => { n.built = true; n.failsafe = k.fail === 'Pushes it shut'; n.scratched = k.push !== 'Guide sleeve over the port edges'; if (k.push === 'Press it in with the seal greased') n.oil = true; n.dust = true; n.cycles = 0; return 'It clicks from stop to stop.'; }, tip: 'think about what it does when a wire breaks. And the seal has to get past every sharp port edge on its way in.' },
    { id: 'cycle', name: 'Cycle it', group: 'Build', blocked: built, knobs: [dial('times', 'Times', '', 1, 400, 1)], run: (n, k) => { n.cycles = num(n, 'cycles') + Number(k.times); n.grit = true; return `Open and shut, ${k.times} times. ${Number(k.times) >= 25 ? 'A little gray dust at the port.' : 'It is getting smoother.'}`; }, tip: 'new parts shed. Better here than in the engine. Then ask yourself where that dust went.' },
    { id: 'time', name: 'Set the timing orifice', group: 'Build', blocked: built, knobs: [dial('open', 'Opening orifice', 'in', 0.01, 0.1, 0.002, 3), dial('close', 'Closing orifice', 'in', 0.01, 0.1, 0.002, 3)], run: (n, k, _h, c) => { const stiff = 0.85 + 0.3 * c.luck(41); n.opens = (stiff * 0.33) / Number(k.open) ** 0.9 * 15; n.shut = (stiff * 0.33) / Number(k.close) ** 0.9 * 15; return `On the scope: opens in ${num(n, 'opens').toFixed(0)} ms, shuts in ${num(n, 'shut').toFixed(0)}.`; }, tip: 'stopping six kilograms a second of oxygen in an instant hits the pipe like a hammer. The library has the sum.' },
    { id: 'switch', name: 'Set the position switches', group: 'Build', blocked: built, knobs: [pick('how', 'Rig them to', 'The command', 'The actuator', 'The ball stem')], run: (n, k) => { n.rig = String(k.how); return 'Two green lights.'; }, tip: 'a light should tell you where the ball is, not where it was told to be.' },
    { id: 'warm', name: 'Leak test, warm', group: 'Test', blocked: built, knobs: [dial('psi', 'Helium', 'psi', 0, 600, 25)], run: (n, k) => `${(leaks(n, false) * (Number(k.psi) / 500) + 0.2).toFixed(1)} scim past the ball at ${k.psi} psi.`, tip: 'quick and cheap. Now ask what temperature it flies at.' },
    { id: 'cold', name: 'Leak test in liquid nitrogen', group: 'Test', blocked: built, knobs: [dial('psi', 'Helium', 'psi', 0, 600, 25), dial('soak', 'Soak', 'min', 0, 60, 5)], run: (n, k) => { n.wet = Math.max(num(n, 'wet'), 0.12); const ready = Number(k.soak) >= 20; return `${(leaks(n, ready) * (Number(k.psi) / 500) + 0.2).toFixed(1)} scim past the ball. ${ready ? 'Still boiling a little' : 'Boiling hard'}.`; }, tip: 'soak until it stops boiling, or you are testing the outside of it.' },
    { id: 'surge', name: 'Flow it and slam it shut', group: 'Test', blocked: (n) => built(n) || (!n.shut && 'The timing is not set.'), knobs: [], run: (n) => { n.wet = 1; return `The gauge upstream jumped ${surge(n).toFixed(0)} bar.`; }, tip: 'water will do for this. Read the spike, not the needle after it settles.' },
    dryOp('Clean'), cleanOp('Clean'), countOp('Clean'), lightOp('Clean'), bagOp('Clean'),
  ],
  missing: (n) => built(n) || (!n.opens && 'The timing is not set.') || (!n.rig && 'It has no position switches.'),
  measured: (n) => ({ leak: leaks(n, true), open: num(n, 'opens'), surge: surge(n) }),
  faults: (n) => {
    const f = fault('valves');
    return [
      ...f(n.body !== '347 stainless', 'Machine the body', n.body === 'Ti-6Al-4V' ? 'ignition' : 'climb', n.body === 'Ti-6Al-4V' ? 'The oxygen valve exploded' : 'The oxygen valve stuck', n.body === 'Ti-6Al-4V' ? 'The ball struck a titanium body in liquid oxygen.' : n.body === 'Carbon steel' ? 'It cracked in the cold and jammed.' : 'The ball galled on bare aluminum.', n.body === 'Ti-6Al-4V' ? 0.2 : 70),
      ...f(leaks(n, true) > LIMIT * 1.25, 'Leak test in liquid nitrogen', 'ignition', 'The engine blew up at start', `The main valve leaked ${leaks(n, true).toFixed(0)} scim when cold, so oxygen was already in the chamber.${n.seal === 'Buna-N rubber' ? ' Rubber goes hard as glass at that temperature.' : ''}`, 0.15),
      ...f(num(n, 'burr', 1) > 0.05, 'Break the burrs at 10x', 'climb', 'The oxygen valve jammed half open', 'A burr broke off inside and wedged beside the ball.', 34),
      ...f(!n.vent || n.vent !== 'To the tank side when shut', 'Drill the ball vent', n.vent === 'To the engine side when shut' ? 'ignition' : 'fill', n.vent === 'To the engine side when shut' ? 'The engine blew up at start' : 'The oxygen valve burst', n.vent === 'To the engine side when shut' ? 'The vent hole let oxygen past the shut valve into the chamber.' : 'Liquid oxygen shut inside the ball warmed up, boiled and had no way out.', 0.15),
      ...f(n.lube === 'Silicone grease' || n.lube === 'Moly disulfide in oil', 'Lubricate the stem', 'ignition', 'The oxygen valve exploded', `${n.lube} is fuel. It lit when the valve snapped open.`, 0.1),
      ...f(num(n, 'squeeze') > 0.014, 'Cut the seal', 'climb', 'The oxygen valve stuck', 'The seal gripped the ball so hard that the actuator could not finish the stroke.', 41),
      ...f(!n.lube || n.lube === 'Nothing', 'Lubricate the stem', 'climb', 'The oxygen valve stuck', 'The dry stem galled and seized.', 57),
      ...f(!yes(n, 'failsafe'), 'Put it together', 'staging', 'The engine would not shut down', 'The spring pushes the valve open when the power goes. It ran on into the next stage.'),
      ...f(num(n, 'cycles') < 25, 'Cycle it', 'climb', 'The oxygen valve jammed half open', 'It had hardly been moved before flight. The parts shed flakes as they wore in, and one caught.', 46),
      ...f(num(n, 'cycles') > 250, 'Cycle it', 'climb', 'The oxygen valve leaked by', `Its seal was already worn out by ${num(n, 'cycles')} cycles on the bench.`, 80),
      ...f(Math.abs(num(n, 'opens') - 150) > 40, 'Set the timing orifice', 'ignition', 'Hard start', `The valve opened in ${num(n, 'opens').toFixed(0)} ms. The start sequence needs 150.`, 0.2),
      ...f(surge(n) > 6.5, 'Set the timing orifice', 'staging', 'The oxygen line burst at shutdown', `Closing in ${num(n, 'shut').toFixed(0)} ms sent a ${surge(n).toFixed(0)} bar hammer up the line.`),
      ...f(num(n, 'shut') > 420, 'Set the timing orifice', 'staging', 'The spent stage ran into the next one', 'The valve took so long to shut that the engine was still pushing when the stages parted.'),
      ...f(n.rig !== 'The ball stem', 'Set the position switches', 'climb', 'An engine quit with every light green', 'The valve had stopped halfway. The switch was watching something else.', 63),
      ...dirt('valves', n, 'oxygen valve'),
    ];
  },
};
/** Surge from stopping a column of liquid: 2 × density × length × speed ÷ time, for 5 m of line at 3.3 m/s. An instant stop gives 34 bar. */
export function surge(n: Notes): number { return Math.min(34, (2 * 1141 * 5 * 3.3) / (Math.max(5, num(n, 'shut', 5)) / 1000) / 1e5); }
