import { inletNeed, type TestDay } from '../src/sim/stand';

/** What a careful test conductor does, from the drawing and the gauges. `skip` leaves one thing out. */
export function lineUp(d: TestDay, skip = ''): void {
  const u = d.a.uses, on = (tag: string, want = true, there = false) => { if (tag in d.valves && d.valves[tag] !== want && tag !== skip) { const no = d.turn(tag, there); if (no) throw new Error(`${tag}: ${no}`); } }, wait = (until: () => boolean, most = 400) => { for (let t = 0; t < most && !until(); t += 0.1) d.tick(0.1); };
  for (const tag of ['HV-101', 'HV-201', 'HV-303', 'HV-402', 'HV-602']) on(tag, true, true); d.clear();
  on('BV-501'); on('SOV-301'); on('SOV-302'); wait(() => (!u.lox || d.lox.air < 0.04) && (!u.fuel || d.fuel.air < 0.04), 40);
  on('ROV-102'); on('ROV-202'); on('ROV-106'); on('ROV-206'); on('ROV-105'); on('ROV-205'); wait(() => (!u.lox || d.lox.level > d.lox.size * 0.98) && (!u.fuel || d.fuel.level > d.fuel.size * 0.98)); wait(() => (!u.lox || d.lox.line < 95 || skip === 'ROV-105') && (!u.fuel || d.fuel.line < 116 || skip === 'ROV-205'), 90); // cold metal, not just a cold gauge
  if (d.a.id !== 'igniter') wait(() => (!u.lox || skip === 'ROV-105' || d.bleed('lox') === 'liquid') && (!u.fuel || skip === 'ROV-205' || d.bleed('fuel') === 'liquid'), 120);
  for (const tag of ['ROV-106', 'ROV-206', 'ROV-105', 'ROV-205']) on(tag, false);
  if (d.a.id !== 'tank') { on('ROV-102', false); on('ROV-202', false); if (d.drips && skip !== 'packing') { d.valves['ROV-102'] = d.valves['ROV-202'] = true; wait(() => Math.max(d.lox.p, d.fuel.p) < 1.4, 60); let no = d.clear(); if (no) throw new Error(no); d.snug(d.drips); no = d.clear(); if (no) throw new Error(no); on('ROV-102', false); on('ROV-202', false); } d.set.loxP = skip === 'pressure' ? 0.3 : inletNeed('lox', d.a.suction?.lox ?? 10) + 1; d.set.fuelP = inletNeed('fuel', d.a.suction?.fuel ?? 10) + 0.8; on('PCV-104'); on('PCV-204'); wait(() => (!u.lox || d.lox.p >= d.set.loxP - 0.01) && (!u.fuel || d.fuel.p >= d.set.fuelP - 0.01), 30); }
  on('ROV-601'); d.set.lead = skip === 'lead' ? 0 : 200; d.set.spark = 400; d.set.secs = d.a.secs; if (skip !== 'red') for (const c of d.a.channels) if (c.breaks) { const usual = c.real(d.truth); d.red[c.tag] = usual + (c.breaks - usual) * 0.35; }
}
export function burn(d: TestDay): TestDay { const no = d.start(); if (no) throw new Error(no); for (let t = 0; t < 400 && !d.out; t += 0.05) d.tick(0.05); if (!d.out) throw new Error('it never ended'); return d; }
