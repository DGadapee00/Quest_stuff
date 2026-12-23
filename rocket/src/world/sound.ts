/** A few made-up noises. Nothing plays until the player's first click, which browsers require. */
export class Sound {
  private ctx?: AudioContext;
  private spindle?: { osc: OscillatorNode; gain: GainNode };
  private roar?: GainNode;
  start(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = 'sawtooth'; gain.gain.value = 0; osc.connect(gain).connect(this.ctx.destination); osc.start();
    this.spindle = { osc, gain };
    const noise = this.ctx.createBufferSource(), buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate), data = buffer.getChannelData(0);
    let last = 0; for (let i = 0; i < data.length; i++) data[i] = last = last * 0.97 + (Math.random() * 2 - 1) * 0.12;
    this.roar = this.ctx.createGain(); this.roar.gain.value = 0; noise.buffer = buffer; noise.loop = true; noise.connect(this.roar).connect(this.ctx.destination); noise.start();
  }
  /** `load` is 0 to 1 and beyond: beyond 1 it screams. */
  lathe(on: boolean, load: number): void {
    if (!this.ctx || !this.spindle) return;
    this.spindle.osc.frequency.setTargetAtTime(70 + 130 * Math.min(2.5, load), this.ctx.currentTime, 0.05);
    this.spindle.gain.gain.setTargetAtTime(on ? 0.012 + 0.03 * Math.min(1.5, load) : 0, this.ctx.currentTime, 0.08);
  }
  rocket(volume: number): void { if (this.ctx) this.roar?.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.2); }
  beep(frequency: number, seconds = 0.08): void {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = this.ctx.currentTime;
    o.frequency.value = frequency; g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + seconds); o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + seconds);
  }
}
