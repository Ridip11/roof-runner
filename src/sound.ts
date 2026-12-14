import type { GameEvent } from './world';

/** Tiny synthesized sound effects, so the game ships with no audio files. */
export class Sound {
  private ctx: AudioContext | null = null;
  muted = false;

  /** Browsers only allow audio after a user gesture, so call this from one. */
  unlock(): void {
    if (!this.ctx) this.ctx = new AudioContext();
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  play(event: GameEvent): void {
    if (this.muted || !this.ctx) return;
    switch (event) {
      case 'jump':
        this.tone(320, 640, 0.12, 'square', 0.05);
        break;
      case 'slide':
        this.tone(260, 140, 0.12, 'triangle', 0.07);
        break;
      case 'move':
        this.tone(500, 560, 0.05, 'sine', 0.04);
        break;
      case 'cell':
        this.tone(880, 1320, 0.09, 'sine', 0.06);
        break;
      case 'crash':
        this.tone(200, 40, 0.45, 'sawtooth', 0.12);
        break;
    }
  }

  private tone(from: number, to: number, duration: number, type: OscillatorType, volume: number): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, now);
    osc.frequency.exponentialRampToValueAtTime(to, now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }
}
