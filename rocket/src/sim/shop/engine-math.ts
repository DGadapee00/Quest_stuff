/**
 * The engine on paper: 26 kN, oxygen and methane, cooled by its own fuel. Textbook formulas (Bartz for the hot
 * side, Dittus-Boelter for the coolant). Gas properties are round numbers for this mixture, good to maybe 15 percent.
 */
export const ENGINE = { throat: 0.052, chamber: 0.11, cf: 1.875, g: 9.80665, elements: 37, rhoLox: 1141, sound: 1200, cavitySound: 1000 };
/**
 * The turbine's gas is thrown overboard slowly. It takes 4 kg for every 100 the chamber burns, and pushes at only 150 s.
 * Both are our estimates, for a turbine about 40 percent efficient. NASA keeps chamber and engine impulse apart for this (SP-125).
 */
export const TURBINE = { share: 0.04, isp: 150 };
/** One chamber, two nozzles. The short one fits nine side by side and works at sea level. The long one only works up high. */
export const NOZZLES = { short: { exit: 0.174, cf: 1.74 }, long: { exit: 0.33, cf: 1.875 } };
/** The whole engine, from what the chamber does with the long nozzle: thrust in kN, flow in kg/s. */
export function whole(r: { thrust: number; flow: number }, nozzle: keyof typeof NOZZLES): { thrust: number; isp: number; flow: number; gas: number; push: number } {
  const gas = r.flow * TURBINE.share, push = (gas * TURBINE.isp * ENGINE.g) / 1000, flow = r.flow + gas, thrust = (r.thrust * NOZZLES[nozzle].cf) / NOZZLES.long.cf + push; return { thrust, flow, gas, push, isp: (thrust * 1000) / (flow * ENGINE.g) };
}
export interface Paper { pc: number; mr: number; film: number; drop: number; count: number; width: number; depth: number; wall: number; cavity: number }
export interface Numbers { thrust: number; isp: number; flow: number; lox: number; fuel: number; flux: number; wallTemp: number; jacketDrop: number; rib: number; tone: number; tuned: number; orifice: number }

/** Round-entrance orifice: m = Cd A √(2ρΔp). */
export const orificeFor = (kgPerSecond: number, bar: number, cd = 0.75): number => Math.sqrt((4 * kgPerSecond) / (Math.PI * cd * Math.sqrt(2 * ENGINE.rhoLox * bar * 1e5)));

export function work(p: Paper): Numbers {
  const area = (Math.PI * ENGINE.throat ** 2) / 4, pc = p.pc * 1e5;
  const cstar = 1804 * (1 - 0.35 * ((p.mr - 3.3) / 3.3) ** 2) * (1 - 0.3 * p.film / 100);
  const thrust = pc * area * ENGINE.cf, flow = (pc * area) / cstar, isp = thrust / (flow * ENGINE.g);
  const lox = (flow * p.mr) / (1 + p.mr), fuel = flow - lox;
  // Hot side at the throat. Film cooling lowers the gas temperature the wall feels.
  const gas = (3450 - 700 * ((p.mr - 3.4) / 3.4) ** 2 * 10) * (1 - 0.045 * p.film);
  const hot = 0.026 * ENGINE.throat ** -0.2 * 0.158 * 3804 * (pc / cstar) ** 0.8;
  // Coolant side, with the ribs working as fins.
  const [w, d, t] = [p.width / 1000, p.depth / 1000, p.wall / 1000], pitch = (Math.PI * (ENGINE.throat + 2 * t)) / p.count, rib = pitch - w;
  const mass = fuel / (p.count * w * d), dh = (2 * w * d) / (w + d), mu = 3e-5, k = 0.1, copper = 320;
  const film = 0.023 * ((mass * dh) / mu) ** 0.8 * (k / dh);
  const m = Math.sqrt((2 * film) / (copper * Math.max(1e-4, rib))), fin = Math.tanh(m * d) / (m * d), cold = (film * (w + 2 * d * fin)) / pitch;
  const flux = (gas - 300) / (1 / hot + t / copper + 1 / cold);
  return {
    thrust: thrust / 1000, isp, flow, lox, fuel, flux: flux / 1e6, wallTemp: gas - flux / hot, rib: rib * 1000,
    jacketDrop: ((0.02 * 0.3) / dh) * (mass ** 2 / (2 * 260)) / 1e5,
    tone: (1.841 * ENGINE.sound) / (Math.PI * ENGINE.chamber), tuned: (1000 * ENGINE.cavitySound * Math.PI * ENGINE.chamber) / (4 * 1.841 * ENGINE.sound),
    orifice: orificeFor(lox / ENGINE.elements, (p.pc * p.drop) / 100) / 0.0254,
  };
}
