import type { PartId } from '../catalog';

/** What the rocket has to do, and how you will show that it does. `options` are steps from the workshop; one of them really answers the question. */
export interface Need { id: string; says: string; part: PartId; options: [string, string, string]; best: string; why: string }
const N = (id: string, says: string, p: PartId, best: string, b: string, c: string, why: string): Need => ({ id, says, part: p, options: [best, b, c], best, why });
export const NEEDS: Need[] = [
  N('hold', 'The tank holds 1.25 times its working pressure', 's1Tank', 'proof', 'phased', 'leak', 'Finding no flaw is not the same as carrying the load. Only loading it shows that.'),
  N('loads', 'The tank carries the worst flight load when it is cold', 's1Tank', 'stand:tank', 'proof', 'phased', 'Pressure stretches a tank. Flight squeezes and bends it. Thin walls fail in squeeze, by buckling.'),
  N('tight', 'The tank does not leak', 's1Tank', 'leak', 'proof', 'phased', 'A leak far too small to see on a pressure gauge still matters. Helium finds it.'),
  N('whole', 'Tanks, lines and nine engines work together', 's1Engines', 'stand:stage', 'stand:engine', 'stand:powerpack', 'Nine good engines on one bad feed system is one bad stage. Test it the way it flies.'),
  N('oxclean', 'Nothing in the oxygen line can burn', 'downcomer', 'count', 'proof', 'neck', 'The rinse carries out what is in there, and the lab weighs it.'),
  N('shrink', 'The oxygen line takes up its own shrinkage', 'downcomer', 'move', 'xray', 'proof', 'Stretch it as far as the cold will and watch the bellows. Pressure and pictures say nothing about movement.'),
  N('fuelflow', 'The methane line survives its pressure', 'fuelLine', 'proof', 'leak', 'xray', 'A leak test is done at low pressure. It does not load the line.'),
  N('helium', 'Tank pressure stays between 38 and 50 psi to the end of the burn', 'press', 'blow', 'lockup', 'burst', 'Only a full blowdown runs the bottles all the way from full to cold and empty.'),
  N('spray', 'The injector passes the right flow', 'injector', 'flow', 'scope', 'leak', 'Water at a known pressure measures the drop. Looking does not.'),
  N('cooling', 'The cooling jacket holds 1.2 times its peak pressure', 'chamber', 'proof', 'coupon', 'gauge', 'The coupon tells you about the nickel. The proof tells you about this jacket.'),
  N('rotor', 'The rotor stands more than its running speed', 'pump', 'spin', 'dye', 'cold', 'An X-ray can miss a crack that lies flat. Overspeed opens it in the pit and not in flight.'),
  N('head', 'The pumps make their pressure at flight speed', 'pump', 'stand:oxpump', 'cold', 'leak', 'A bench run on nitrogen shows that it turns and holds. Only the stand reads head, flow and torque together.'),
  N('shutoff', 'The main valve shuts when it is cold', 'valves', 'cold', 'warm', 'surge', 'The seal shrinks. A warm test flatters it.'),
  N('drive', 'The gas generator lights and runs at the right heat', 'gasgen', 'burn', 'sparks', 'leak', 'A spark in air is not a flame in the chamber.'),
  N('torch', 'The igniter lights cold, at the right mixture', 'gasgen', 'stand:igniter', 'sparks', 'leak', 'Measure both gas flows through known holes, with a flame at the end.'),
  N('engine', 'The engine runs a full burn at the right mixture', 's2Engine', 'fire', 'leak', 'cold', 'Test as you fly: whole engine, full time.'),
  N('isp', 'Thrust and specific impulse are what the design book used', 's2Engine', 'stand:engine', 'fire', 'cold', 'It ran, on the bench. How hard it pushed for each kilogram takes load cells, flow meters and a calm look at the zeros.'),
  N('steer', 'A command moves the nozzle the right way', 'tvc', 'polarity', 'step', 'life', 'A step test shows speed, and it looks perfect with the sign backward. Watch the nozzle itself, end to end.'),
  N('part', 'The stages part cleanly', 'interstage', 'test', 'springs', 'fire', 'Good springs on a bench are not a stage leaving. Part the real thing once.'),
  N('power', 'Every box gets its volts with everything on', 'harness', 'load', 'ring', 'hipot', 'Ringing out finds wrong wires with no current in them. Voltage drop only shows under load.'),
  N('guide', 'The real flight box flies the rocket', 'gnc', 'loop', 'monte', 'tap', 'Thousands of flights on paper do not include the delays in the real box.'),
  N('nose', 'Both halves of the nose come off', 'fairing', 'open', 'tap', 'coupon', 'Open it once in vacuum. Air holds the halves back and hides a slow latch.'),
];
