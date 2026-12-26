/**
 * Tiny Web Audio synth for Refract's interface sounds. Every sound is
 * generated — there are no audio assets — and every call fails silently if
 * audio is unavailable or blocked.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      const ctx = this.ctx;
      if (ctx && ctx.state === "running") void ctx.suspend().catch(() => undefined);
    }
  }

  dispose(): void {
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx) void ctx.close().catch(() => undefined);
  }

  private context(): AudioContext | null {
    if (!this.enabled) return null;
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ??
          (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return null;
        this.ctx = new Ctor();
      }
      if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => undefined);
      return this.ctx;
    } catch {
      return null;
    }
  }

  private tone(
    freq: number,
    options: {
      delay?: number;
      duration?: number;
      type?: OscillatorType;
      volume?: number;
      slideTo?: number;
    } = {},
  ): void {
    const ctx = this.context();
    if (!ctx) return;
    try {
      const start = ctx.currentTime + (options.delay ?? 0);
      const duration = options.duration ?? 0.18;
      const volume = options.volume ?? 0.05;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = options.type ?? "sine";
      osc.frequency.setValueAtTime(freq, start);
      if (options.slideTo) {
        osc.frequency.exponentialRampToValueAtTime(options.slideTo, start + duration * 0.85);
      }
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.04);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // already disconnected
        }
      };
    } catch {
      // Sound is a nicety, never a requirement.
    }
  }

  /** Glassy click when a mirror turns. */
  turn(orientation: "/" | "\\"): void {
    const base = orientation === "/" ? 640 : 500;
    this.tone(base, { duration: 0.13, type: "triangle", volume: 0.055, slideTo: base * 0.8 });
    this.tone(base * 2.01, { delay: 0.008, duration: 0.07, type: "sine", volume: 0.016 });
  }

  /** Soft chime when a newly lit crystal is reached. */
  crystal(): void {
    this.tone(987.77, { duration: 0.34, type: "sine", volume: 0.032 });
    this.tone(1318.51, { delay: 0.035, duration: 0.3, type: "sine", volume: 0.018 });
  }

  /** Two-note ping when a hint is requested. */
  hint(): void {
    this.tone(587.33, { duration: 0.11, type: "sine", volume: 0.04 });
    this.tone(783.99, { delay: 0.1, duration: 0.2, type: "sine", volume: 0.036 });
  }

  /** Rising arpeggio when a puzzle is completed. */
  win(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, i) => {
      this.tone(freq, { delay: i * 0.095, duration: 0.65, type: "triangle", volume: 0.055 });
      this.tone(freq * 2, { delay: i * 0.095, duration: 0.36, type: "sine", volume: 0.016 });
    });
  }

  /** Quiet blip for undo/reset. */
  nudge(): void {
    this.tone(360, { duration: 0.1, type: "sine", volume: 0.035, slideTo: 290 });
  }
}
