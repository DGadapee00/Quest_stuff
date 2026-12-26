/** How often the close-up can be redrawn. Every frame if the computer keeps up, every second or third one if that costs it frames. */
export class Beat {
  private count = 0; private wait = 0; private best = 1 / 30; private mean = 1 / 72; private over = 0; private calm = 0; private hold = 4;
  constructor(public every = 1, private readonly most = 4) {}
  /** Whether to draw this time. Nothing waits longer than `longest`. */
  next(dt: number, longest = 0.07): boolean {
    const d = Math.min(0.1, Math.max(1e-3, dt)); this.mean += (d - this.mean) * 0.1; this.best = Math.min(this.best * (1 + d * 0.02), Math.max(1 / 90, this.mean)); // what the screen can do, as seen lately
    if (this.mean > this.best * 1.25) { this.calm = 0; if ((this.over += d) > 0.4 && this.every < this.most) { this.every++; this.over = 0; this.hold = Math.min(120, this.hold * 2); } } else { this.over = 0; if ((this.calm += d) > this.hold && this.every > 1) { this.every--; this.calm = 0; } }
    this.wait += dt; if (++this.count < this.every && this.wait < longest) return false; this.count = 0; this.wait = 0; return true;
  }
}
