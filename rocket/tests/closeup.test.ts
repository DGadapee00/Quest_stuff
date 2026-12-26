import test from 'node:test';
import assert from 'node:assert/strict';
import { Beat } from '../src/world/beat';

/** Pictures a second, on a screen of `hz`, when drawing the close-up costs `cost` seconds on top of `rest`. */
const run = (b: Beat, hz: number, cost: number, rest: number, secs: number): [pictures: number, frames: number] => { let t = 0, drew = 0, frames = 0, last = 1 / hz; while (t < secs) { const on = b.next(last); const work = rest + (on ? cost : 0); last = Math.max(1, Math.ceil(work * hz - 1e-9)) / hz; t += last; frames++; if (on && t > secs / 2) drew++; } return [drew / (secs / 2), frames / secs]; };
test('the close-up moves as often as the screen when the computer can keep up', () => {
  for (const hz of [60, 72, 90]) assert.ok(run(new Beat(1), hz, 0.003, 0.004, 6)[0] > hz * 0.95, `${hz}`);
  assert.ok(run(new Beat(2), 72, 0.003, 0.004, 20)[0] > 68, 'a cautious start speeds up');
});
test('it gives way when it costs frames, but never drops as low as it used to run', () => {
  const [pictures] = run(new Beat(1), 72, 0.012, 0.011, 12); assert.ok(pictures > 14 && pictures < 45, `${pictures}`);
  assert.ok(run(new Beat(1), 60, 0, 0.09, 10)[0] > 10, 'a slow computer still sees every frame it makes');
});
