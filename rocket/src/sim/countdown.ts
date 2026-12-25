import type { When } from './shop/process';

/**
 * The last hours before launch, squeezed into a few minutes. Rates and pressures follow the Saturn V flight manual's
 * order of events, scaled to this rocket. Nothing stops you doing it wrong.
 */
export type Rate = 'Off' | 'Chill' | 'Slow' | 'Fast' | 'Top up';
export const RATES: Rate[] = ['Off', 'Chill', 'Slow', 'Fast', 'Top up'];
const FLOW: Record<Rate, number> = { Off: 0, Chill: 0.25, Slow: 1.2, Fast: 6, 'Top up': 0.4 }; // % of a tank a second
export type Bottles = 'Vent' | 'Hold' | 'Fill to 1400' | 'Fill to 3150';
export interface PadFault { step: string; when: When; head: string; why: string; after?: number }
export interface Set { lox: Rate; fuel: Rate; ventLox: boolean; ventFuel: boolean; bubble: boolean; bottles: Bottles; press: boolean; onboard: boolean; align: boolean; armed: boolean; water: boolean; arms: boolean; hold: number }
export interface Gauges { t: number; lox: number; fuel: number; coldLox: number; coldFuel: number; psiLox: number; psiFuel: number; bottle: number; bottleCold: number; battery: number; aligned: number; wind: number; still: number }
export interface Go { faults: PadFault[]; prop: number; hold: number }
export const WIND_LIMIT = 28;

export class Countdown {
  readonly set: Set = { lox: 'Off', fuel: 'Off', ventLox: true, ventFuel: true, bubble: false, bottles: 'Hold', press: false, onboard: false, align: false, armed: false, water: false, arms: true, hold: 0 };
  readonly g: Gauges = { t: 0, lox: 0, fuel: 0, coldLox: 0, coldFuel: 0, psiLox: 0, psiFuel: 0, bottle: 200, bottleCold: 0, battery: 100, aligned: 0, wind: 15, still: 0 };
  /** What has gone wrong that no gauge shows. */
  readonly hurt = new Map<string, PadFault>();
  /** Something you can see or hear from the desk. */
  heard = '';
  /** Lost the rocket without ever pressing the button. */
  lost: PadFault | null = null;

  constructor(private readonly seed = 1) {}
  private mark(step: string, when: When, head: string, why: string, after?: number): void { if (!this.hurt.has(step + head)) this.hurt.set(step + head, { step, when, head, why, after }); }

  tick(dt: number): void {
    if (this.lost) return;
    const { set: s, g } = this; g.t += dt;
    // Gusts come and go. Waiting works.
    const w = this.seed % 97, a = Math.sin(g.t / 23 + w), b = Math.sin(g.t / 7.3 + w * 2); g.wind = 19 + 9 * a + 5 * b;
    for (const [side, name, vent, cold, psi] of [['lox', 'oxygen', 'ventLox', 'coldLox', 'psiLox'], ['fuel', 'methane', 'ventFuel', 'coldFuel', 'psiFuel']] as const) {
      const rate = s[side], flow = FLOW[rate], full = side === 'lox' ? g.lox : g.fuel;
      if (flow) {
        // Liquid on a warm wall flashes to gas.
        if (g[cold] < 0.85 && (rate === 'Fast' || rate === 'Slow')) { this.heard = `Banging in the ${name} line.`; this.mark(`Load the ${name}`, 'climb', `The ${name} tank split`, `It was filled at the ${rate.toLowerCase()} rate while the tank was still warm. The bottom shrank and the top did not.`, 22); }
        if (rate === 'Fast' && full < 8 && g[cold] >= 0.85) { this.heard = `The ${name} level is jumping about.`; this.mark(`Load the ${name}`, 'climb', `The ${name} tank split`, 'The fast fill was started before the level had settled. Liquid hammered the slosh rings loose.', 41); }
        g[cold] = Math.min(1, g[cold] + dt * (rate === 'Chill' ? 0.05 : 0.08));
      }
      const boil = full > 0 ? 0.12 : 0, level = Math.max(0, full + (flow * (g[cold] < 0.4 ? 0.2 : 1) - boil) * dt);
      if (side === 'lox') g.lox = level; else g.fuel = level;
      if (level > 101) { this.heard = `Liquid ${name} is pouring out of the vent.`; this.mark(`Load the ${name}`, 'ignition', `Fire at the ${name} vent`, 'It was overfilled. Liquid ran down the side of the rocket and pooled round the engines.', 0.3); if (side === 'lox') g.lox = 101; else g.fuel = 101; }
      // Boiling and filling both make gas. It leaves by the vent or it does not.
      const goal = s[vent] ? 0 : s.press && g.bottle > 700 ? 43 : -1;
      if (goal >= 0) g[psi] += (goal - g[psi]) * Math.min(1, dt * (s[vent] ? 0.8 : 0.35)); else g[psi] += dt * (level > 1 ? 0.7 + flow * 1.5 : 0);
      if (!s[vent] && flow > 0.5) g[psi] += flow * 2 * dt;
      if (g[psi] > 62) { this.lost = { step: `Vent the ${name}`, when: 'fill', head: `The ${name} tank burst on the pad`, why: 'The vent was shut while it was filling or boiling, and the pressure had nowhere to go' }; return; }
    }
    // A tall column of liquid at its boiling point burps. Helium bubbles keep it moving and cold.
    g.still = s.bubble || g.lox < 25 ? Math.max(0, g.still - dt) : g.still + dt;
    if (g.still > 28) { this.heard = 'A thump from inside the oxygen line. The whole rocket shook.'; this.mark('Bubble the oxygen line', 'ignition', 'The oxygen line broke loose', 'It geysered. A slug of liquid fell back down 14 feet of pipe. Helium bubbling stops that.', 1.4); g.still = 0; }
    // The bottles sit in the oxygen tank.
    const colder = g.lox > 40 ? 1 : 0, before = g.bottleCold; g.bottleCold += (colder - g.bottleCold) * Math.min(1, dt * 0.05);
    g.bottle *= 1 - (g.bottleCold - before) * 0.55;
    const aim = s.bottles === 'Vent' ? 0 : s.bottles === 'Fill to 1400' ? 1400 : s.bottles === 'Fill to 3150' ? 3150 : g.bottle;
    if (s.bottles === 'Vent' || aim > g.bottle) g.bottle += Math.max(-90 * dt, Math.min(90 * dt, aim - g.bottle));
    if (g.bottle > 1900 && g.bottleCold < 0.4) { this.heard = 'A sharp crack from the oxygen tank.'; this.mark('Fill the helium bottles', 'climb', 'A helium bottle burst', 'It was filled to flight pressure while warm. It is only that strong when it is cold.', 11); }
    if (s.press && !(s.ventLox && s.ventFuel)) g.bottle = Math.max(0, g.bottle - 1.5 * dt);
    if (s.onboard) g.battery = Math.max(0, g.battery - dt * 0.45);
    if (s.align) { const shaking = s.lox === 'Fast' || s.fuel === 'Fast'; g.aligned = Math.min(1, g.aligned + dt / 35); if (shaking && g.aligned < 1) this.mark('Line up the gyros', 'staging', 'It pointed the wrong way in the dark', 'The gyros were lined up while the fast fill was shaking the rocket.'); } else if (g.aligned < 1) g.aligned = 0;
  }

  /** Press the button. A string means the range said no. */
  launch(): string | Go {
    const { set: s, g } = this;
    if (!s.armed) return 'Range safety says no go. The flight termination system is still safe.';
    return { faults: this.wrong(), prop: Math.min(1, g.lox / 98, g.fuel / 98), hold: s.hold };
  }
  /**
   * The wet dress rehearsal: load it, count it down to ten seconds, and stop. Nothing is armed and the arm stays where it is.
   * Because nothing was lit, everybody gets to read what would have happened. A string means the crew will not do it like this.
   */
  rehearse(): string | { wrong: PadFault[]; damage: PadFault[] } {
    if (this.set.armed) return 'Nobody arms the termination system for a rehearsal, with people coming back to the pad. Make it safe.'; const NOT = ['Swing the arms back', 'Watch the wind', 'Set the hold-down']; return { wrong: this.wrong().filter((f) => !NOT.includes(f.step)), damage: [...this.hurt.values()] };
  }
  /** Everything that would go wrong if it were lit now. */
  private wrong(): PadFault[] {
    const { set: s, g } = this;
    const f: PadFault[] = [...this.hurt.values()], bad = (is: boolean, step: string, when: When, head: string, why: string, after?: number) => { if (is) f.push({ step, when, head, why, after }); };
    for (const [name, vent, psi, level, cold] of [['oxygen', s.ventLox, g.psiLox, g.lox, g.coldLox], ['methane', s.ventFuel, g.psiFuel, g.fuel, g.coldFuel]] as const) {
      bad(level < 20 || cold < 0.8, `Load the ${name}`, 'ignition', 'The engines swallowed gas', `There was hardly any ${name} in the tank.`, 0.2);
      bad(level >= 20 && level < 95, `Load the ${name}`, 'climb', 'The engines ran dry', `The ${name} tank was only ${level.toFixed(0)} percent full.`, 108);
      bad(level >= 20 && (vent || psi < 38), `Pressurize the ${name}`, 'ignition', `The ${name} pumps cavitated at start`, `The tank was at ${psi.toFixed(0)} psi. The pumps need 38 to start on.`, 0.5);
      bad(psi > 50, `Pressurize the ${name}`, 'climb', `The ${name} tank burst`, `It left the pad at ${psi.toFixed(0)} psi. It was good for 50.`, 20);
    }
    bad(s.lox !== 'Off' || s.fuel !== 'Off', 'Close the fill valves', 'ignition', 'Fire at the fill line', 'Propellant was still flowing when the line pulled away.', 0.6);
    bad(s.bubble, 'Bubble the oxygen line', 'ignition', 'The engines swallowed gas', 'The helium bubbling was still on, and the pumps took the bubbles in.', 0.7);
    bad(g.bottle < 2700, 'Fill the helium bottles', 'climb', 'The helium ran out early', `The bottles left the pad at ${g.bottle.toFixed(0)} psi. They shrink as they chill and have to be topped up cold.`, 88);
    bad(!s.onboard, 'Go to onboard power', 'climb', 'Everything went dark', 'It was still running on the ground supply when the cable pulled out.', 0.3);
    bad(s.onboard && g.battery < 55, 'Go to onboard power', 'climb', 'The batteries ran flat', 'It had been sitting on battery power for too long before launch.', 104);
    bad(g.aligned < 1, 'Line up the gyros', 'climb', 'The rocket flew the wrong path', 'The gyros had not finished finding which way was up.', 60);
    bad(!s.water, 'Turn on the water', 'climb', 'The sound of its own engines broke it', 'There was no water on the pad to soak up the noise. It bounced back up and shook the satellite off its mount.', 1.5);
    bad(s.arms, 'Swing the arms back', 'climb', 'The rocket hit the service arm', 'It was still across the top of the rocket.', 1.2);
    bad(g.wind > WIND_LIMIT, 'Watch the wind', 'climb', 'The wind pushed it into the tower', `It was gusting to ${g.wind.toFixed(0)} knots. The limit was ${WIND_LIMIT}.`, 2.5);
    bad(s.hold > 6, 'Set the hold-down', 'climb', 'The rocket cooked itself', `It sat in its own fire for ${s.hold} seconds before it was let go.`, 5);
    return f;
  }
}
