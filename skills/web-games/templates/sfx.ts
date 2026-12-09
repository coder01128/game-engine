// Every sound is synthesised here. Nothing plays unless the player caused it.
type Ctor = typeof AudioContext;

class Sfx {
  private ctx: AudioContext | null = null;
  private allowed = true;
  private paused = false;

  /** Call from a tap or key press: browsers only start audio on a gesture. */
  unlock(): void {
    if (!this.allowed || this.paused) return;
    if (!this.ctx) {
      const Context: Ctor | undefined = window.AudioContext ?? (window as { webkitAudioContext?: Ctor }).webkitAudioContext;
      if (!Context) return;
      this.ctx = new Context();
    }
    if (this.ctx.state !== 'running') void this.ctx.resume();
  }

  /** The sound setting (the player’s choice, saved with their progress). */
  setAllowed(allowed: boolean): void {
    this.allowed = allowed;
    this.sync();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.sync();
  }

  tick(): void {
    this.tone(1150, 0, 0.035, 0.07, 'triangle', 700);
  }

  chime(): void {
    [523.25, 659.25, 783.99].forEach((f, i) => this.tone(f, i * 0.09, 0.28, 0.14, 'sine'));
  }

  low(): void {
    this.tone(246.94, 0, 0.18, 0.12, 'sine', 220);
    this.tone(196, 0.16, 0.32, 0.12, 'sine', 174.61);
  }

  private sync(): void {
    if (!this.ctx) return;
    if (this.allowed && !this.paused) void this.ctx.resume();
    else void this.ctx.suspend();
  }

  private tone(freq: number, delay: number, length: number, volume: number, type: OscillatorType, endFreq = freq): void {
    const ctx = this.ctx;
    if (!ctx || !this.allowed || this.paused) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + length);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + length + 0.02);
  }
}

export const sfx = new Sfx();
