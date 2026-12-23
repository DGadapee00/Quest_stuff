import { PARTS } from '../src/sim/catalog';
import { Program } from '../src/sim/program';

/** A rocket with every size dead on, bolted up and finished. */
export function perfect(): Program {
  const p = new Program(1);
  for (const spec of PARTS) {
    p.submit(spec.id, Object.fromEntries(spec.features.map((f) => [f.id, f.max ? f.max / 2 : f.nominal])));
    p.accept(spec.id);
  }
  for (const spec of PARTS) p.install(spec.id);
  p.state.bolts = p.state.bolts.map(() => 100);
  return p;
}
