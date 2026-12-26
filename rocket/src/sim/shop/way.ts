import type { RecipeId } from './process';

/** A way through each part that works, step by step. There are others. Only the order: what to set is still yours to find. The careful builds in the tests follow the same list. */
export const WAY: Record<RecipeId, string> = {
  s1Tank: 'plate sample mill gauge mill gauge disk domes bulkhead bond knock evac rim evac edges fit trial weld exit phased baffles vortex proof dry leak coat foam clean count light dry bag',
  fuelLine: 'tube bend flex manifold screen weld xray clamps route bond proof dry leak flush bag',
  press: 'liner wind cure burst proof regulator lockup relief filter start valve check diffuser plumb dry leak gas blow clean count light dry bag',
  pump: 'shaft impeller dye wheel spin balance balance shrink bearing lap lap lap lap lap flat seal stack liner close lock feel leak cold clean count light dry bag',
  valves: 'body ball ball ball vent burrs seal lube stack build cycle time time switch warm cold surge clean count light dry bag',
  gasgen: 'body mr jet spark gap pot sparks duct bolt leak burn jet burn swab clean count light dry bag',
  downcomer: 'stock flange edges roll purge seam expand mic gloves form brace neck trim liner join xray ball proof dry leak repair proof dry leak unbrace move brace clean count light dry bag insulate bubble gap unbrace',
  design: 'size inject cool quiet solve',
  injector: 'blank ultra manifold drill ream entry deburr scope tip prep load furnace center bend face leak flow clean count light dry bag',
  chamber: 'liner turn sound mill deburr fill silver gloves activate plate coupon melt air manifolds gauge hone proof dry leak clean dry bag',
  s2Engine: 'stack join leak gimbal gimbal cold trim cold timing purge fire after fire look after bag',
  tvc: 'bearing joint motor gear stops hoses mount null wire gain step wire step polarity flip sign life',
  interstage: 'skin bend drill joint fire shock springs rails vents test fresh safing',
  harness: 'wire strip crimp pull shield clamp battery warm plugs ring hipot load charge ftsbox ftstest covers',
  gnc: 'gyros mount which still tap notch gains sim sim units word stage vote monte loop',
  fairing: 'skin core thaw glass lay bag cure tap coupon trim cork vents quiet latch open close',
};
export const way = (id: RecipeId): string[] => WAY[id].split(' ');
/** Which of its steps have been done. A step that comes twice has to be done twice. The one to do now is the first that has not. */
export function along(id: RecipeId, log: { op: string }[]): { op: string; done: boolean }[] { const left = new Map<string, number>(); for (const e of log) left.set(e.op, (left.get(e.op) ?? 0) + 1); return way(id).map((op) => { const n = left.get(op) ?? 0; left.set(op, n - 1); return { op, done: n > 0 }; }); }
