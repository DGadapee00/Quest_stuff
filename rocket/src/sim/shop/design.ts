import { ENGINE, work, type Numbers, type Paper } from './engine-math';
import { dial, fault, num, type Notes, type Recipe } from './process';

export const paper = (n: Notes): Paper => ({ pc: num(n, 'pc', 20), mr: num(n, 'mr', 2), film: num(n, 'film'), drop: num(n, 'drop', 1), count: num(n, 'count', 30), width: num(n, 'width', 0.5), depth: num(n, 'depth', 0.5), wall: num(n, 'wall', 0.4), cavity: num(n, 'cavity', 5) });
export const PAPER_KEYS = ['pc', 'mr', 'film', 'drop', 'count', 'width', 'depth', 'wall', 'cavity'];
const set = (n: Notes, k: Record<string, number | string>) => { for (const [key, v] of Object.entries(k)) n[key] = Number(v); n.solved = false; };
const report = (r: Numbers) => `Thrust ${r.thrust.toFixed(1)} kN, ${r.isp.toFixed(1)} s. Throat wall ${r.wallTemp.toFixed(0)} K at ${r.flux.toFixed(0)} MW/m². Jacket drop ${r.jacketDrop.toFixed(1)} bar. Ribs ${r.rib.toFixed(2)} mm. Oxygen ${r.lox.toFixed(2)} kg/s, methane ${r.fuel.toFixed(2)} kg/s. First sideways tone ${r.tone.toFixed(0)} Hz.`;

/** Settings that meet every line of the requirements. The ones in the design book. */
export const DESIGN: Record<string, Record<string, number>> = { size: { pc: 65, mr: 3.4, film: 2 }, inject: { drop: 15 }, cool: { count: 100, width: 0.7, depth: 3, wall: 0.7 }, quiet: { cavity: 39 } };
export const design: Recipe = {
  id: 'design', title: 'Engine design',
  drawing: ['EN-200 rev A. Engine requirements', 'Chamber thrust in vacuum, long nozzle: 26.0 ±0.5 kN', 'Chamber specific impulse 343 ±3 s. The turbine costs 7 s of it', 'Liquid oxygen and methane', 'Throat 52.0 mm. Chamber 110 mm. 37 elements', 'Liner: copper-chromium-zirconium', 'Hottest wall 800 K or less', 'Cooling jacket drop 35 bar or less', 'Ribs 0.6 mm or wider. Throat wall 0.6 mm or thicker', 'Must stay quiet: no chug, no screech', 'One chamber, ten engines. Nine short nozzles, 174 mm. One long, 330 mm'],
  ops: [
    { id: 'size', name: 'Set the operating point', group: 'Engine', knobs: [dial('pc', 'Chamber pressure', 'bar', 20, 120, 1), dial('mr', 'Oxygen to fuel ratio', '', 2, 4.5, 0.05, 2), dial('film', 'Fuel used to film cool the wall', '%', 0, 15, 1)], run: (n, k) => { set(n, k); return 'Written on the design sheet.'; }, tip: 'thrust is pressure times throat area times a coefficient of about 1.88. Work back from that.' },
    { id: 'inject', name: 'Set the injector', group: 'Engine', knobs: [dial('drop', 'Pressure drop', '% of chamber', 1, 40, 1)], run: (n, k) => { set(n, k); return 'Written on the design sheet.'; }, tip: 'too little drop and the chamber can push back on the feed line. Too much and the pump pays for it.' },
    { id: 'cool', name: 'Lay out the cooling channels', group: 'Engine', knobs: [dial('count', 'Channels', '', 30, 120, 2), dial('width', 'Width', 'mm', 0.5, 2, 0.1, 1), dial('depth', 'Depth', 'mm', 0.5, 6, 0.25, 2), dial('wall', 'Wall to the flame', 'mm', 0.4, 2, 0.05, 2)], run: (n, k) => { set(n, k); return 'Written on the design sheet.'; }, tip: 'narrow and deep moves heat best, but watch the rib that is left and the pressure it costs.' },
    { id: 'quiet', name: 'Tune the acoustic cavities', group: 'Engine', knobs: [dial('cavity', 'Cavity depth', 'mm', 5, 80, 1)], run: (n, k) => { set(n, k); return 'Written on the design sheet.'; }, tip: 'a closed slot soaks up the tone whose wave is four times as long as the slot is deep. The gas in the slot is cooler than the flame.' },
    { id: 'solve', name: 'Run the numbers', group: 'Engine', knobs: [], run: (n) => { const r = work(paper(n)); n.solved = true; return report(r); }, tip: 'read every number against the requirements sheet, then change one thing at a time.' },
  ],
  missing: (n) => (['pc', 'drop', 'count', 'cavity'].some((k) => n[k] === undefined) && 'The design sheet still has blanks.') || (n.solved !== true && 'The numbers have not been run on this version.'),
  measured: (n) => { const r = work(paper(n)); return { thrust: r.thrust, isp: r.isp, wall: r.wallTemp, jacket: r.jacketDrop }; },
  faults: (n) => {
    const f = fault('design'), p = paper(n), r = work(p);
    return [
      ...f(p.drop < 5, 'Set the injector', 'ignition', 'The engine chugged itself to pieces', `The injector drop was ${p.drop}% of chamber pressure. Each pressure pulse stopped the flow behind it. NASA found concentric-tube elements need at least 5%.`, 1),
      ...f(Math.abs(p.cavity - r.tuned) > r.tuned * 0.15, 'Tune the acoustic cavities', 'ignition', 'The engine screeched and melted', `The chamber rang at ${r.tone.toFixed(0)} Hz. Cavities ${p.cavity} mm deep do not soak that up. They needed about ${r.tuned.toFixed(0)} mm.`, 2),
      ...f(r.wallTemp > 850, 'Lay out the cooling channels', 'ignition', 'The throat burned through', `The wall reached ${r.wallTemp.toFixed(0)} K. This copper goes soft above 800 K.`, r.wallTemp > 1000 ? 2 : 25),
      ...f(p.wall < 0.6 || r.rib < 0.6, 'Lay out the cooling channels', 'climb', 'A cooling channel tore open', p.wall < 0.6 ? `A ${p.wall.toFixed(2)} mm wall could not hold the coolant pressure.` : `Ribs ${r.rib.toFixed(2)} mm wide pulled away from the jacket.`, 15),
      ...f(r.jacketDrop > 45, 'Lay out the cooling channels', 'ignition', 'The engine never reached full pressure', `The cooling jacket ate ${r.jacketDrop.toFixed(0)} bar.`, 3),
    ];
  },
};
export const { cf: CF } = ENGINE;
