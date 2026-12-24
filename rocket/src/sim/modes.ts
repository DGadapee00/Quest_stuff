/**
 * What can physically go wrong with a rocket. A mistake in the shop does not end a flight: it starts one of these, it
 * grows with whatever loads it, and the rest of the rocket answers. How fast each one grows is our estimate.
 */
import type { Fault } from './shop/process';

/** What damage does to the machine. All zero in a healthy one. Amounts are what it does when the part lets go. */
export interface Harm {
  /** Gas lost from a tank, psi a second. */ oxTear: number; fuTear: number; /** Tank pressure pushed up, psi. */ over: number;
  /** Liquid lost before the pump, share of the flow. */ oxLeak: number; fuLeak: number; /** Share of a passage that is shut. */ oxBlock: number; fuBlock: number; /** Gas in the liquid, 0 to 1. */ gasIn: number;
  /** Bottle pressure lost, psi a second. */ heLeak: number; /** Share of the helium that no longer gets through. */ heStop: number;
  /** Turbine power lost, share. */ power: number; /** K. */ gasT: number; /** Extra drag on the shaft, share. */ rub: number; /** K. */ bear: number; /** g. */ vib: number; /** psi. */ purge: number;
  /** K. */ wall: number; side: number; /** % of chamber pressure. */ ripple: number; /** Chamber pressure spike, bar. */ spike: number; /** Share shut. */ valve: number; /** The switch says open anyway. */ lies: number; /** Bar in the chamber before it is lit. */ early: number;
  /** °C. */ bay: number; /** % of what the skin can take. */ strain: number; /** mm. */ bend: number; /** kPa. */ nose: number; /** °C. */ noseT: number; /** g. */ shock: number;
  /** °. */ aim: number; /** ° a second. */ noise: number; gyro: number; /** Share of the steering lost. */ limp: number; /** 1 is backward. */ flip: number; /** ° of slow swing. */ slosh: number;
  /** V. */ volts: number; /** A. */ amps: number; /** Computers down. */ down: number; /** dB. */ radio: number; /** kg. */ mass: number;
}
export type HarmId = keyof Harm;
export const HARMS: HarmId[] = ['oxTear', 'fuTear', 'over', 'oxLeak', 'fuLeak', 'oxBlock', 'fuBlock', 'gasIn', 'heLeak', 'heStop', 'power', 'gasT', 'rub', 'bear', 'vib', 'purge', 'wall', 'side', 'ripple', 'spike', 'valve', 'lies', 'early', 'bay', 'strain', 'bend', 'nose', 'noseT', 'shock', 'aim', 'noise', 'gyro', 'limp', 'flip', 'slosh', 'volts', 'amps', 'down', 'radio', 'mass'];

export type System = 'Tanks and body' | 'Feed and helium' | 'Engine' | 'Turbopump' | 'Steering' | 'Power and computers' | 'Parting' | 'Weight and the pad';
/** What makes it worse: time, air, the push of the engines, spinning, tank pressure, or steering hard. */
export type Load = 'time' | 'air' | 'push' | 'spin' | 'press' | 'steer';
export interface Mode {
  name: string; system: System; load: Load; fx: Partial<Harm>;
  /** How it builds. 1 is steadily. 3 is nothing, nothing, then all at once. 0 is there from the start. */ shape: number;
  /** What the people in the room see and hear. */ seen: string;
  /** What it is easily taken for. */ like: string[];
}
const M = (name: string, system: System, load: Load, shape: number, fx: Partial<Harm>, seen: string, ...like: string[]): Mode => ({ name, system, load, shape, fx, seen, like });
const FLASH = 'A flash. No signal', BROKE = 'It turned across the wind and broke up', FADED = 'It fell behind its path, then no signal', PAD = 'A fireball on the pad';
export const MODES = {
  tear: M('A tank wall or weld opened', 'Tanks and body', 'press', 3, { oxTear: 14, strain: 38, shock: 4 }, FLASH, 'heStop', 'heLost', 'lineOx'),
  fold: M('A wall folded under the load', 'Tanks and body', 'air', 3, { strain: 45, bend: 30 }, 'It bent in the middle. No signal', 'tear', 'ring', 'limp'),
  over: M('A tank was pumped up past its strength', 'Tanks and body', 'time', 1, { over: 16, strain: 10 }, FLASH, 'tear', 'heStop'),
  nose: M('The nose gave way', 'Tanks and body', 'air', 3, { nose: -9, shock: 5, strain: 6 }, BROKE, 'trapped', 'fold'),
  trapped: M('Air was trapped inside and pushed out', 'Tanks and body', 'time', 1, { nose: 24, shock: 1 }, BROKE, 'nose', 'fold'),
  hotNose: M('The nose got too hot', 'Tanks and body', 'time', 1, { noseT: 130, nose: -3 }, BROKE, 'nose', 'trapped'),
  bits: M('Something fell off and hit an engine', 'Tanks and body', 'time', 6, { shock: 9, power: 0.5, side: 160, vib: 12 }, 'Something fell past the engines. No signal', 'blade', 'streak'),
  shaken: M('Something shook loose or broke at its joint', 'Tanks and body', 'push', 2, { shock: 7, bend: 14, strain: 16 }, 'A bang, then no signal', 'fold', 'bits'),
  lineOx: M('Oxygen leaked out of its line', 'Feed and helium', 'time', 2, { oxLeak: 0.32, bay: -75 }, FLASH, 'starveOx', 'tear'),
  lineFu: M('Methane leaked out of its line', 'Feed and helium', 'time', 2, { fuLeak: 0.3, bay: 260 }, 'Fire at the tail. No signal', 'starveFu', 'hotGas'),
  geyser: M('A slug of liquid hammered the oxygen line', 'Feed and helium', 'time', 6, { shock: 10, oxLeak: 0.4, bay: -60 }, PAD, 'lineOx', 'tear'),
  starveOx: M('The oxygen flow was choked', 'Feed and helium', 'time', 2, { oxBlock: 0.8 }, FADED, 'lineOx', 'gulp', 'stuck'),
  starveFu: M('The methane flow was choked', 'Feed and helium', 'time', 2, { fuBlock: 0.6, wall: 70 }, FADED, 'lineFu', 'mixOff', 'gulp'),
  gulp: M('The pumps swallowed gas', 'Feed and helium', 'time', 2, { gasIn: 0.75, vib: 9 }, 'The engines coughed. No signal', 'starveOx', 'starveFu', 'heStop'),
  heLost: M('The helium leaked away', 'Feed and helium', 'time', 0.6, { heLeak: 42 }, FADED, 'heStop', 'tear'),
  heStop: M('The helium stopped flowing', 'Feed and helium', 'time', 0.7, { heStop: 1 }, FADED, 'heLost', 'tear', 'gulp'),
  bottle: M('A helium bottle burst', 'Feed and helium', 'time', 8, { heLeak: 9000, over: 14, shock: 14 }, FLASH, 'over', 'heLost'),
  vapors: M('Oxygen and methane met where they should not', 'Feed and helium', 'time', 5, { shock: 14, bay: 140, over: 6 }, FLASH, 'lineFu', 'bottle', 'sealMix'),
  hotWall: M('The chamber wall lost its cooling', 'Engine', 'push', 1.6, { wall: 330 }, 'The flame turned green. No signal', 'streak', 'mixOff', 'starveFu'),
  streak: M('The injector put a hot streak on the wall', 'Engine', 'push', 1.2, { side: 300, wall: 60 }, 'The flame turned green. No signal', 'hotWall', 'mixOff'),
  jacket: M('The cooling jacket came open', 'Engine', 'push', 3, { fuLeak: 0.24, wall: 170, bay: 120 }, 'Fire at the tail. No signal', 'hotWall', 'lineFu'),
  rough: M('The burning turned into a screech', 'Engine', 'time', 2, { ripple: 55, vib: 14, wall: 150 }, FLASH, 'gulp', 'unbal'),
  mixOff: M('The engine burned at the wrong mixture', 'Engine', 'push', 0.4, { fuBlock: 0.2, wall: 190 }, 'The flame turned green. No signal', 'starveFu', 'hotWall'),
  hard: M('Propellant pooled, then lit all at once', 'Engine', 'time', 4, { spike: 95, shock: 12, ripple: 25 }, PAD, 'early', 'rough'),
  early: M('Oxygen was in the chamber before the start', 'Engine', 'time', 0, { early: 2.4, spike: 80, shock: 10 }, PAD, 'hard', 'oxFire'),
  dud: M('It never lit', 'Engine', 'time', 0, { valve: 1 }, 'No flame', 'starveOx', 'down'),
  hotGas: M('Hot gas cut through a joint', 'Engine', 'time', 2, { power: 0.3, bay: 420 }, 'Fire at the tail. No signal', 'lineFu', 'weak'),
  stuck: M('A valve stopped partway', 'Engine', 'time', 6, { valve: 0.55 }, FADED, 'starveOx', 'gulp'),
  liar: M('A valve stopped partway and its switch said otherwise', 'Engine', 'time', 6, { valve: 0.55, lies: 1 }, FADED, 'stuck', 'starveOx'),
  bearing: M('The pump bearings failed', 'Turbopump', 'spin', 1.8, { bear: 60, vib: 17, rub: 0.35 }, FLASH, 'unbal', 'rubbed'),
  unbal: M('The rotor ran out of balance', 'Turbopump', 'spin', 0.35, { vib: 26, bear: 16 }, FLASH, 'bearing', 'rubbed', 'rough'),
  rubbed: M('A spinning part touched its housing', 'Turbopump', 'spin', 1, { rub: 0.75, vib: 13, bear: 8 }, FLASH, 'bearing', 'oxFire'),
  blade: M('A spinning part broke', 'Turbopump', 'spin', 7, { vib: 44, power: 0.6, shock: 7 }, FLASH, 'rubbed', 'bits'),
  sealMix: M('A shaft seal leaked', 'Turbopump', 'spin', 1.2, { purge: 48, bear: 6 }, FLASH, 'oxFire', 'bearing'),
  oxFire: M('Something burned in the liquid oxygen', 'Turbopump', 'spin', 7, { bear: 260, shock: 12, rub: 0.5 }, FLASH, 'rubbed', 'sealMix', 'blade'),
  hotTurb: M('The turbine gas was too hot', 'Turbopump', 'time', 0.25, { gasT: 260 }, 'Sparks in the exhaust. No signal', 'weak', 'hotGas'),
  weak: M('The turbine did not give the power it should', 'Turbopump', 'time', 0.5, { power: 0.42, gasT: -45 }, FADED, 'hotGas', 'rubbed'),
  backward: M('The steering pushed the wrong way', 'Steering', 'time', 0, { flip: 1 }, 'It flipped over just above the pad', 'limp', 'aim'),
  limp: M('The steering was too weak or too slow', 'Steering', 'steer', 0.9, { limp: 1, amps: -14 }, BROKE, 'jam', 'backward', 'fold'),
  jam: M('An actuator jammed or came loose', 'Steering', 'steer', 4, { limp: 1, amps: 75, shock: 2 }, BROKE, 'limp', 'short'),
  aim: M('It did not know which way it was pointing', 'Steering', 'time', 1, { aim: 13 }, 'It flew off its path', 'gyros', 'backward'),
  gyros: M('The gyros disagreed and the wrong one won', 'Steering', 'time', 5, { gyro: 14, aim: 12 }, 'It flew off its path', 'aim', 'noise'),
  noise: M('The gyros heard noise and the engines chased it', 'Steering', 'time', 1, { noise: 5, amps: 42, limp: 0.5 }, BROKE, 'ring', 'gyros', 'jam'),
  ring: M('The steering and the body’s ringing fed each other', 'Steering', 'air', 2, { bend: 75, noise: 1.6, strain: 28 }, 'It shook itself to pieces', 'slosh', 'fold', 'noise'),
  slosh: M('The liquid in the tanks swung and the steering chased it', 'Steering', 'time', 2, { slosh: 11 }, BROKE, 'ring', 'limp'),
  flat: M('The batteries ran down', 'Power and computers', 'time', 3, { volts: 13 }, 'Every line went flat at once', 'short', 'down'),
  short: M('A wire shorted', 'Power and computers', 'time', 7, { volts: 9, amps: 130 }, 'Every line went flat at once', 'flat', 'open'),
  open: M('A connection opened', 'Power and computers', 'push', 7, { volts: 12, amps: -34 }, 'Every line went flat at once', 'short', 'flat'),
  down: M('The computers stopped', 'Power and computers', 'time', 12, { down: 2 }, 'The lines froze at once', 'flat', 'open'),
  fts: M('Range safety lost touch with it and ended the flight', 'Power and computers', 'time', 2, { radio: 34 }, 'The range ended the flight', 'aim', 'down'),
  hung: M('The stages did not part', 'Parting', 'time', 0, {}, 'Stage 2 lit and went nowhere', 'hit', 'dud'),
  hit: M('The stages touched after they parted', 'Parting', 'time', 1, { shock: 9 }, 'A bang as the stages parted. No signal', 'hung', 'aim'),
  split: M('The stages parted too soon', 'Parting', 'push', 9, { shock: 11, bend: 40 }, 'It came apart', 'fold', 'shaken'),
  shut: M('The nose did not open', 'Parting', 'time', 0, {}, 'In orbit, still inside its nose', 'mute', 'hung'),
  mute: M('The satellite was hurt on the way up', 'Parting', 'time', 0, {}, 'In orbit. The satellite does not answer', 'shut', 'open'),
  heavy: M('It was too heavy for its engines', 'Weight and the pad', 'time', 0, { mass: 330 }, 'It ran dry short of orbit', 'dry', 'weak'),
  dry: M('It left with too little propellant', 'Weight and the pad', 'time', 0, {}, 'It ran dry short of orbit', 'heavy', 'mixOff'),
  tower: M('It hit something on the way off the pad', 'Weight and the pad', 'time', 2, { shock: 16, aim: 3 }, 'It touched the tower', 'backward', 'aim'),
  spill: M('Propellant burned outside the rocket', 'Weight and the pad', 'time', 1.5, { bay: 480 }, PAD, 'lineFu', 'hotGas'),
} satisfies Record<string, Mode>;
export type ModeId = keyof typeof MODES;
export const modeById = (id: ModeId): Mode => MODES[id];
export const MODE_IDS = Object.keys(MODES) as ModeId[];

/** Which of them a mistake starts. The first that fits, read from what went wrong and why. */
const RULES: [RegExp, ModeId][] = [
  [/never lit/i, 'dud'], [/satellite was (blind|dead)/i, 'mute'], [/jammed shut|fairing jammed/i, 'shut'], [/pointed the wrong way in the dark/i, 'aim'],
  [/came apart in flight|came apart on the pad/i, 'split'], [/did not separate|hung (on|together)/i, 'hung'], [/ran into the next one|hit the interstage|loose piece hit|whipped into the engine|would not shut down|line burst at shutdown/i, 'hit'],
  [/interstage burned/i, 'hit'], [/interstage burst/i, 'trapped'],
  [/engines ran dry/i, 'dry'], [/out of push|orbit was too low/i, 'heavy'], [/hit the (tower|service arm)|into the tower/i, 'tower'], [/fire at the|cooked itself/i, 'spill'], [/sound of its own/i, 'shaken'],
  [/range safety|range destroyed|destroyed a good/i, 'fts'],
  [/every light green/i, 'liar'], [/flipped over|swung hard over/i, 'backward'], [/gyros went mad/i, 'noise'], [/sense of direction/i, 'gyros'], [/off course|wrong path|hold its course|drifted/i, 'aim'],
  [/swung itself sideways/i, 'slosh'], [/shook itself apart.*(gyros|ringing)|body ringing|ringing/i, 'ring'], [/ball screw|froze in place|actuator (burned|came off)|steering shook|two engines hit|off its mount/i, 'jam'], [/broke up in the wind|steering (went|stalled)|fell over/i, 'limp'], [/tipped over at the pad/i, 'aim'],
  [/batteries ran flat|went dark/i, 'flat'], [/reset itself/i, 'flat'], [/shorted|electronics burned|battery (split|box)/i, 'short'], [/computers? (shut|stopped|reset)|computers both|box went dead/i, 'down'], [/wire (pulled|snapped)|lost power to their|computer lost power/i, 'open'],
  [/bottle (burst|exploded|shattered)/i, 'bottle'], [/helium line exploded/i, 'vapors'], [/helium ran out|burst disk/i, 'heLost'], [/regulator froze|tank pressure fell|pumps cavitated.*(dipped|psi)/i, 'heStop'],
  [/fuel pumps cavitated/i, 'starveFu'], [/cavitated|swallowed (gas|a bubble)|pump lost its load/i, 'gulp'], [/(tank|it) burst.*(relief|regulator|psi. it was good)|burst on the pad/i, 'over'],
  [/geyser|line broke loose/i, 'geyser'], [/ice in the methane|froze in its own line|starved of fuel|frozen methane/i, 'starveFu'], [/starved/i, 'starveOx'], [/ice built up on the tank|falling (ice|foam)|foam broke/i, 'bits'],
  [/nose (caved|split|fairing buckled|fairing came)|skin peeled|fairing (buckled|came)/i, 'nose'], [/nose burst/i, 'trapped'], [/nose went soft/i, 'hotNose'],
  [/tank (burst|unzipped|cracked|split)|top of the tank|bulkhead came apart|tore at its joint/i, 'tear'], [/tank buckled|folded in the middle/i, 'fold'],
  [/engine blew up at start/i, 'early'], [/hard start|popped at start/i, 'hard'],
  [/injector blew up/i, 'vapors'], [/engine bay blew up/i, 'lineFu'], [/chugged|screeched|jumped about|rang and cracked/i, 'rough'],
  [/generator lost power|gummed|wrong speed|full pressure|wrong pressure/i, 'weak'], [/turbine (melted|burned)|generator (melted|overheated)|turbine blade melted/i, 'hotTurb'], [/hot gas|hot gas duct|generator (burst|cracked|burned|split|leaked)|fire around the injector|injector (bulged|joint)/i, 'hotGas'],
  [/jacket (peeled|burst|split|cracked)|channel tore|leaked and burned around/i, 'jacket'], [/mixture ratio|mixture was wrong|burned itself at start/i, 'mixOff'],
  [/streak|post (tips|sleeves)|posts came loose|injector (plugged|burned|face)|flakes blocked|oxygen hole|wall burned through|melted in one stripe|one engine ran lean/i, 'streak'], [/throat|cooling channel|chamber wall cracked/i, 'hotWall'],
  [/valve (stuck|jammed)|engine quit/i, 'stuck'], [/valve leaked/i, 'lineOx'],
  [/bearings?/i, 'bearing'], [/shook itself apart.*(balance|crooked|whirled|impeller|pit)|whipped into|imbalance/i, 'unbal'], [/oxygen pump exploded.*(titanium|loose|oil|nut|lockwire|tab|wrong place|metal ring|locking|lock)/i, 'oxFire'], [/seal|turbopump blew up/i, 'sealMix'], [/rubbed|wear ring|housing opened/i, 'rubbed'], [/blade|wheel burst|impeller (burst|hub|split)|shaft snapped|fuel pump jammed|tore itself apart/i, 'blade'],
  [/oxygen (pump|valve) (exploded|burst)|fire in the oxygen/i, 'oxFire'],
  [/methane line|methane leaked/i, 'lineFu'], [/downcomer|bellows|oxygen line|oxygen leaked|line rusted|line split/i, 'lineOx'],
  [/worked loose|shook loose|sheared|weld opened|failed$|mount|tore/i, 'shaken'], [/dirt stopped/i, 'starveOx'],
];
/** Where the headline alone would mislead. */
const FIRST: [RegExp, ModeId][] = [
  [/tank burst.*(relief valve was|regulator|left the pad at|nowhere to go)/i, 'over'], [/turbopump shook/i, 'unbal'], [/tumbled.*gyro/i, 'gyros'], [/place.*divided by|lit late.*zero/i, 'down'], [/shut itself down/i, 'down'], [/attitude gas/i, 'aim'], [/swung wide/i, 'limp'], [/turned out of the sky/i, 'backward'], [/steering answered/i, 'ring'],
  [/satellite (broke loose|shook the rocket)/i, 'shaken'], [/satellite (hit|went silent|never answered)/i, 'mute'], [/came apart at max Q/i, 'split'], [/stages did not part/i, 'hung'], [/lit inside stage 1|nozzle hit the interstage/i, 'hit'], [/line across the joint/i, 'lineOx'], [/pumps lost their grip/i, 'gulp'],
  [/turned over.*Plus meant/i, 'backward'], [/thrust block/i, 'shaken'], [/engine blew at start/i, 'early'], [/dented inward/i, 'fold'], [/plug did not let go/i, 'tower'], [/commanded off and on/i, 'open'], [/range lost track/i, 'fts'], [/tumbled.*radians/i, 'aim'], [/battery ran out/i, 'flat'],
  [/hold itself up|gas pressure in it/i, 'fold'], [/run tank|ran away/i, 'gulp'], [/blades were eaten/i, 'gulp'], [/ice jammed the oxygen valve/i, 'stuck'],
];
/** The same shop slip does different things to different parts. */
const DIRT: Partial<Record<string, ModeId>> = { downcomer: 'lineOx', press: 'heLost', s1Tank: 'tear', chamber: 'jacket', injector: 'hotGas', pump: 'rubbed', valves: 'lineOx' };
export function modeOf(f: Pick<Fault, 'head' | 'why'> & { part?: string; mode?: string }): ModeId | undefined {
  if (f.mode && f.mode in MODES) return f.mode as ModeId; const text = `${f.head}. ${f.why}`;
  if (/^Fire in the /.test(f.head)) return 'oxFire'; if (/^Ice in the (?!methane)/.test(f.head)) return f.part === 'press' ? 'heStop' : 'starveOx'; if (f.part && /^The .* cracked$/.test(f.head) && /Chlorides from the solvent|Soap solution/.test(f.why) && DIRT[f.part]) return DIRT[f.part];
  return (FIRST.find(([r]) => r.test(text)) ?? RULES.find(([r]) => r.test(f.head)) ?? RULES.find(([r]) => r.test(text)))?.[1];
}
