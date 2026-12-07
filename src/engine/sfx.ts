/**
 * Zero-Asset Web Audio API Micro-SFX & Haptics Engine (v4.0)
 * Automatically muted when Silent Mode is enabled.
 */
class SfxEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  setMuted(isMuted: boolean): void {
    this.muted = isMuted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.08,
    delaySec = 0
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  private vibrate(pattern: number | number[]): void {
    if (this.muted) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore unsupported browsers
      }
    }
  }

  playTap(): void {
    this.tone(520, 0.045, 'triangle', 0.045);
    this.vibrate(10);
  }

  playReveal(): void {
    this.tone(440, 0.08, 'sine', 0.055, 0);
    this.tone(660, 0.11, 'sine', 0.06, 0.05);
    this.vibrate(14);
  }

  playGood(combo = 1): void {
    const boost = Math.min(combo - 1, 8) * 32;
    this.tone(523.25 + boost, 0.09, 'sine', 0.07, 0);
    this.tone(659.25 + boost, 0.14, 'sine', 0.08, 0.06);
    this.vibrate(18);
  }

  playAgain(): void {
    this.tone(220, 0.12, 'triangle', 0.065, 0);
    this.tone(185, 0.14, 'triangle', 0.055, 0.07);
    this.vibrate([25, 30, 25]);
  }

  playComplete(): void {
    this.tone(523.25, 0.1, 'sine', 0.07, 0);
    this.tone(659.25, 0.1, 'sine', 0.075, 0.08);
    this.tone(783.99, 0.18, 'sine', 0.085, 0.16);
    this.vibrate([20, 40, 30]);
  }
}

export const sfx = new SfxEngine();
