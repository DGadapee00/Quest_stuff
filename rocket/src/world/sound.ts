/** Every noise is worked out from scratch as it plays; nothing is a recording. Nothing plays until the player's first click, which browsers require. */
type Voice = { tones: { osc: OscillatorNode; gain: GainNode; at: number }[]; hiss: GainNode; filter: BiquadFilterNode; out: GainNode; pan: StereoPannerNode; seen: number };
export interface Tone { /** Hz of the lowest note. */ pitch?: number; loud?: number; /** 0 is a smooth hum, 1 is all teeth. */ rough?: number; /** Rushing air, water or arc. */ hiss?: number; /** What part of the rushing gets through, Hz. */ color?: number; /** -1 left, 1 right. */ side?: number }
export class Sound {
  private ctx?: AudioContext;
  private roar?: GainNode;
  private wet!: ConvolverNode;
  private noise!: AudioBuffer;
  private readonly voices = new Map<string, Voice>();
  start(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const { ctx } = this, rate = ctx.sampleRate; this.noise = ctx.createBuffer(1, rate * 2, rate); const white = this.noise.getChannelData(0); for (let i = 0; i < white.length; i++) white[i] = Math.random() * 2 - 1;
    // A big steel hall: two seconds of echo that gets duller as it dies.
    const echo = ctx.createBuffer(2, Math.floor(rate * 2.2), rate); for (let c = 0; c < 2; c++) { const d = echo.getChannelData(c); let low = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length, k = 0.55 * (1 - t) ** 2 + 0.03; low += ((Math.random() * 2 - 1) - low) * k; d[i] = low * Math.exp(-5.5 * t) * (i < rate * 0.012 ? 0 : 1); } }
    this.wet = ctx.createConvolver(); this.wet.buffer = echo; const back = ctx.createGain(); back.gain.value = 0.5; this.wet.connect(back).connect(ctx.destination);
    const buffer = ctx.createBuffer(1, rate * 2, rate), data = buffer.getChannelData(0); let last = 0; for (let i = 0; i < data.length; i++) data[i] = last = last * 0.97 + white[i] * 0.12;
    const low = ctx.createBufferSource(); this.roar = ctx.createGain(); this.roar.gain.value = 0; low.buffer = buffer; low.loop = true; low.connect(this.roar).connect(ctx.destination); low.start();
    // The fans in the roof never stop.
    const air = ctx.createBufferSource(), dull = ctx.createBiquadFilter(), quiet = ctx.createGain(); air.buffer = buffer; air.loop = true; air.playbackRate.value = 0.6; dull.type = 'lowpass'; dull.frequency.value = 240; quiet.gain.value = 0.05; air.connect(dull).connect(quiet).connect(ctx.destination); air.start();
  }
  /** Keep a steady noise going. Call it every frame; it fades by itself when you stop. */
  run(name: string, { pitch = 60, loud = 0, rough = 0.3, hiss = 0, color = 1200, side = 0 }: Tone): void {
    const { ctx } = this; if (!ctx) return; let v = this.voices.get(name);
    if (!v) {
      if (loud < 0.001 && hiss < 0.001) return; const out = ctx.createGain(), pan = ctx.createStereoPanner(), filter = ctx.createBiquadFilter(), rush = ctx.createGain(), src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true; filter.type = 'bandpass'; filter.Q.value = 0.7; rush.gain.value = 0; src.connect(filter).connect(rush).connect(out); src.start(Math.random()); out.connect(pan); pan.connect(ctx.destination); pan.connect(this.wet);
      // A motor is a stack of notes: the shaft, the poles, the gear teeth, each a hair out of tune.
      const tones = [1, 2.003, 3.01, 5.98, 11.04].map((at) => { const osc = ctx.createOscillator(), gain = ctx.createGain(); osc.type = at > 5 ? 'triangle' : 'sine'; gain.gain.value = 0; osc.connect(gain).connect(out); osc.start(); return { osc, gain, at }; }); v = { tones, hiss: rush, filter, out, pan, seen: 0 }; this.voices.set(name, v);
    }
    const t = ctx.currentTime; v.seen = t; v.tones.forEach((n, i) => { n.osc.frequency.setTargetAtTime(Math.min(9000, pitch * n.at), t, 0.05); n.gain.gain.setTargetAtTime(loud * [1, 0.6, 0.35, 0.3 * rough * 2, 0.22 * rough * 2][i], t, 0.06); }); v.hiss.gain.setTargetAtTime(hiss, t, 0.06); v.filter.frequency.setTargetAtTime(color, t, 0.08); v.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, side)), t, 0.1);
  }
  /** Fade out anything nobody asked for lately. */
  update(): void { const t = this.ctx?.currentTime ?? 0; for (const v of this.voices.values()) if (t - v.seen > 0.25) { for (const n of v.tones) n.gain.gain.setTargetAtTime(0, t, 0.08); v.hiss.gain.setTargetAtTime(0, t, 0.08); } }
  /** `load` is 0 to 1 and beyond: beyond 1 it screams. */
  lathe(on: boolean, load: number): void { if (on) this.run('spindle', { pitch: 46 + 6 * Math.min(2, load), loud: 0.03, rough: 0.35 + 0.5 * Math.min(1, load), hiss: 0.05 * Math.min(1.2, load) + (load > 1 ? 0.09 : 0), color: load > 1 ? 3300 : 1700 }); }
  rocket(volume: number): void { if (this.ctx) this.roar?.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.2); }
  /** Metal on metal. `size` 0 is a pin, 1 a girder. */
  clank(size = 0.3, loud = 0.12): void {
    const { ctx } = this; if (!ctx) return; const t = ctx.currentTime, base = 2400 * 0.09 ** size, out = ctx.createGain(); out.connect(ctx.destination); out.connect(this.wet);
    // A struck bar rings at notes that do not belong to any scale.
    [1, 2.756, 5.404, 8.933].forEach((at, i) => { const o = ctx.createOscillator(), g = ctx.createGain(), long = (0.16 + 0.7 * size) / (1 + i * 0.7); o.frequency.value = base * at * (0.985 + Math.random() * 0.03); g.gain.setValueAtTime(loud / (1 + i * 0.8), t); g.gain.exponentialRampToValueAtTime(0.0004, t + long); o.connect(g).connect(out); o.start(t); o.stop(t + long); });
    const n = ctx.createBufferSource(), g = ctx.createGain(); n.buffer = this.noise; g.gain.setValueAtTime(loud * 0.9, t); g.gain.exponentialRampToValueAtTime(0.0004, t + 0.03 + 0.05 * size); n.connect(g).connect(out); n.start(t, Math.random()); n.stop(t + 0.1);
  }
  /** A short tone from a machine that wants you to know something. */
  beep(frequency: number, seconds = 0.08): void {
    const { ctx } = this; if (!ctx) return; const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = 'triangle'; o.frequency.value = frequency; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.06, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + seconds + 0.05); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + seconds + 0.06);
  }
}
