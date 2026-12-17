// 8-bit chiptune Web Audio synthesizer for crisp pixel-art game feedback

class SoundManager {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'square',
    volume = 0.08,
    delay = 0,
    endFreq?: number
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  public playCorrect(streak = 1): void {
    const boost = Math.min(streak - 1, 6) * 45;
    this.playTone(523 + boost, 0.08, 'square', 0.08, 0);
    this.playTone(659 + boost, 0.08, 'square', 0.08, 0.07);
    this.playTone(784 + boost, 0.14, 'square', 0.09, 0.14);
  }

  public playWrong(): void {
    this.playTone(220, 0.12, 'sawtooth', 0.08, 0, 140);
    this.playTone(150, 0.18, 'sawtooth', 0.08, 0.1, 110);
  }

  public playBuild(): void {
    this.playTone(330, 0.06, 'square', 0.07, 0);
    this.playTone(440, 0.06, 'square', 0.07, 0.05);
    this.playTone(660, 0.11, 'square', 0.08, 0.1);
  }

  public playUpgrade(): void {
    this.playTone(440, 0.07, 'square', 0.07, 0);
    this.playTone(554, 0.07, 'square', 0.07, 0.06);
    this.playTone(659, 0.07, 'square', 0.07, 0.12);
    this.playTone(880, 0.16, 'square', 0.09, 0.18);
  }

  public playSell(): void {
    this.playTone(600, 0.07, 'triangle', 0.08, 0, 420);
    this.playTone(750, 0.1, 'triangle', 0.08, 0.07, 880);
  }

  public playShoot(type: 'arrow' | 'frost' | 'cannon' | 'laser'): void {
    if (type === 'arrow') {
      this.playTone(680, 0.045, 'square', 0.035, 0, 320);
    } else if (type === 'frost') {
      this.playTone(960, 0.08, 'triangle', 0.045, 0, 620);
    } else if (type === 'cannon') {
      this.playTone(165, 0.13, 'sawtooth', 0.06, 0, 60);
    } else {
      this.playTone(1240, 0.09, 'sawtooth', 0.045, 0, 480);
    }
  }

  public playEnemyKill(): void {
    this.playTone(380, 0.05, 'triangle', 0.05, 0, 580);
  }

  public playCastleHit(): void {
    this.playTone(140, 0.16, 'sawtooth', 0.09, 0, 65);
    this.playTone(95, 0.18, 'square', 0.07, 0.08, 55);
  }

  public playWaveStart(): void {
    this.playTone(392, 0.09, 'square', 0.07, 0);
    this.playTone(523, 0.14, 'square', 0.08, 0.1);
  }

  public playVictory(): void {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, idx) => {
      this.playTone(n, idx === 3 ? 0.28 : 0.1, 'square', 0.08, idx * 0.11);
    });
  }

  public playDefeat(): void {
    const notes = [392, 349, 311, 261];
    notes.forEach((n, idx) => {
      this.playTone(n, idx === 3 ? 0.3 : 0.12, 'sawtooth', 0.07, idx * 0.13);
    });
  }
}

export const soundFx = new SoundManager();
