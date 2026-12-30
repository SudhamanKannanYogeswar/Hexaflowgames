import type { HapticStrength } from './types';

/**
 * Zero-dependency Web Audio API ASMR foley synthesizer + safe haptic feedback.
 * Produces organic wooden/ceramic clacks, ascending pentatonic marimba merges,
 * crystalline 10-clear chimes, and tactile conveyor ticks.
 */

const PENTATONIC_HZ = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
  1174.66,// D6
  1318.51,// E6
  1567.98,// G6
  1760.0, // A6
  2093.0, // C7
];

export class AudioHapticEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public soundEnabled = true;
  public hapticsEnabled = true;
  public hapticStrength: HapticStrength = 'strong';

  public unlock(): void {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.createNoiseBuffer();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Ignore audio init errors on restricted environments
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * 0.25);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private ensureReady(): AudioContext | null {
    if (!this.soundEnabled) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  public vibrate(pattern: number | number[]): void {
    if (!this.hapticsEnabled || this.hapticStrength === 'off') return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        const scale = this.hapticStrength === 'light' ? 0.55 : 1.0;
        const scaled = Array.isArray(pattern)
          ? pattern.map((ms, idx) =>
              idx % 2 === 0 ? Math.max(4, Math.round(ms * scale)) : ms
            )
          : Math.max(4, Math.round(pattern * scale));
        navigator.vibrate(scaled);
      }
    } catch {
      // Safe no-op on desktop/iOS
    }
  }

  /** Warm hollow wooden/ceramic click. */
  private playClack(freq: number, gainPeak: number, dur = 0.065, filterFreq = 1600): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Pitched woody resonance
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.18, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + dur);

    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.linearRampToValueAtTime(gainPeak, now + 0.004);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);

    // Filtered micro noise transient for organic ceramic tap
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(filterFreq, now);
      filter.Q.setValueAtTime(3.2, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(gainPeak * 0.48, now + 0.002);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.032);
    }
  }

  public playPickup(): void {
    this.playClack(340, 0.14, 0.05, 1900);
    this.vibrate(8);
  }

  public playHoverSlot(): void {
    this.playClack(620, 0.03, 0.022, 2400);
  }

  public playPlace(): void {
    this.playClack(195, 0.24, 0.085, 1150);
    this.playClack(410, 0.11, 0.05, 2200);
    this.vibrate([12]);
  }

  public playInvalidDrop(): void {
    this.playClack(150, 0.12, 0.08, 700);
  }

  /** Ascending pentatonic marimba clink during rapid merges. */
  public playMergeStep(stepIndex: number): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const noteHz = PENTATONIC_HZ[stepIndex % PENTATONIC_HZ.length];

    // Fundamental marimba bar
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(noteHz, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);

    // Subtle 2nd harmonic woody attack
    const overtone = ctx.createOscillator();
    const oGain = ctx.createGain();
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(noteHz * 2.0, now);
    oGain.gain.setValueAtTime(0.0001, now);
    oGain.gain.linearRampToValueAtTime(0.045, now + 0.003);
    oGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    overtone.connect(oGain);
    oGain.connect(ctx.destination);
    overtone.start(now);
    overtone.stop(now + 0.065);

    this.vibrate(5);
  }

  /** Rapid sparkling tile pop during 10+ domino flip clear. */
  public playDominoFlipTile(idx: number): void {
    const noteHz = PENTATONIC_HZ[Math.min(idx + 2, PENTATONIC_HZ.length - 1)];
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(noteHz * 0.96, now);
    osc.frequency.exponentialRampToValueAtTime(noteHz * 1.04, now + 0.11);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  /** Crystalline chime chord on a 10-tile clear (escalates into fever shimmer on 3x+). */
  public playClearChord(combo: number): void {
    const ctx = this.ensureReady();
    if (ctx) {
      const now = ctx.currentTime;
      const baseMul = combo >= 3 ? 1.25 : combo === 2 ? 1.122 : 1.0;
      const chord = [523.25, 659.25, 783.99, 987.77, 1174.66]; // Cmaj9
      chord.forEach((hz, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(hz * baseMul, now + i * 0.032);
        gain.gain.setValueAtTime(0.0001, now + i * 0.032);
        gain.gain.linearRampToValueAtTime(combo >= 3 ? 0.1 : 0.085, now + i * 0.032 + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.032 + 0.65);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.032);
        osc.stop(now + i * 0.032 + 0.68);
      });

      if (combo >= 3) {
        // Subtle rising fever shimmer pad
        const shimmer = ctx.createOscillator();
        const sGain = ctx.createGain();
        shimmer.type = 'sine';
        shimmer.frequency.setValueAtTime(523.25 * baseMul, now);
        shimmer.frequency.exponentialRampToValueAtTime(1046.5 * baseMul, now + 0.52);
        sGain.gain.setValueAtTime(0.0001, now);
        sGain.gain.linearRampToValueAtTime(0.06, now + 0.12);
        sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);
        shimmer.connect(sGain);
        sGain.connect(ctx.destination);
        shimmer.start(now);
        shimmer.stop(now + 0.82);
      }
    }
    this.vibrate(combo >= 3 ? [18, 26, 26, 24, 38] : combo >= 2 ? [16, 28, 24, 28, 30] : [16, 28, 22]);
  }

  public playIceBreak(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    this.playClack(1800, 0.12, 0.05, 4200);
    this.playClack(2600, 0.09, 0.06, 5200);
    this.vibrate([10, 18, 12]);
  }

  public playConveyorAdvance(): void {
    this.playClack(260, 0.055, 0.04, 1400);
  }

  public playHammerSmash(): void {
    this.playClack(140, 0.28, 0.13, 950);
    this.playClack(980, 0.12, 0.09, 3600);
    this.vibrate([22, 20, 18]);
  }

  public playWildTransform(): void {
    const ctx = this.ensureReady();
    if (ctx) {
      const now = ctx.currentTime;
      const arp = [659.25, 880, 1174.66, 1567.98];
      arp.forEach((hz, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const t = now + i * 0.036;
        osc.frequency.setValueAtTime(hz, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.09, t + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.3);
      });
    }
    this.vibrate([10, 16, 14]);
  }

  public playBombBlast(): void {
    const ctx = this.ensureReady();
    if (ctx) {
      const now = ctx.currentTime;
      // Deep punchy sub thump
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.28);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.32, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.34);
    }
    this.playClack(190, 0.26, 0.14, 1400);
    this.playClack(820, 0.16, 0.11, 2800);
    this.vibrate([28, 22, 34, 18, 22]);
  }

  public playShuffle(): void {
    for (let i = 0; i < 4; i++) {
      window.setTimeout(() => this.playClack(380 + i * 95, 0.09, 0.045, 2200), i * 48);
    }
    this.vibrate([10, 16, 10]);
  }

  public playUndo(): void {
    this.playClack(420, 0.11, 0.055, 1600);
    window.setTimeout(() => this.playClack(310, 0.1, 0.06, 1300), 55);
    this.vibrate(10);
  }

  public playPauseToggle(paused: boolean): void {
    this.playClack(paused ? 320 : 510, 0.1, 0.045, 2100);
    this.vibrate(9);
  }

  public playWin(): void {
    const ctx = this.ensureReady();
    if (ctx) {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      notes.forEach((hz, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const t = now + i * 0.085;
        osc.frequency.setValueAtTime(hz, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.75);
      });
    }
    this.vibrate([18, 40, 24, 40, 38]);
  }

  public playFail(): void {
    const ctx = this.ensureReady();
    if (ctx) {
      const now = ctx.currentTime;
      [349.23, 293.66].forEach((hz, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const t = now + i * 0.15;
        osc.frequency.setValueAtTime(hz, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.1, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.4);
      });
    }
    this.vibrate([30, 50, 30]);
  }
}
