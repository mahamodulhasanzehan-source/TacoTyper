class DoodleAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastJetpackTime = 0;

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  isMuted() {
    return this.muted;
  }

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.14
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playJump() {
    this.tone(260, 560, 0.12, 'sine', 0.13);
  }

  playSpring() {
    this.tone(280, 920, 0.24, 'triangle', 0.16);
  }

  playTrampoline() {
    this.tone(220, 1080, 0.28, 'sine', 0.16);
  }

  playBreak() {
    this.tone(190, 75, 0.14, 'sawtooth', 0.1);
  }

  playShoot() {
    this.tone(720, 290, 0.09, 'square', 0.08);
  }

  playEnemyHit() {
    this.tone(240, 140, 0.08, 'triangle', 0.12);
  }

  playEnemyKill() {
    this.tone(420, 960, 0.16, 'triangle', 0.15);
  }

  playPowerUp() {
    const ctx = this.getCtx();
    if (!ctx) return;
    [523, 659, 784].forEach((freq, i) => {
      const now = ctx.currentTime + i * 0.05;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    });
  }

  playFlightTick(kind: 'propeller' | 'jetpack') {
    const nowMs = performance.now();
    if (nowMs - this.lastJetpackTime < 110) return;
    this.lastJetpackTime = nowMs;
    if (kind === 'jetpack') {
      this.tone(140, 95, 0.09, 'sawtooth', 0.06);
    } else {
      this.tone(310, 360, 0.08, 'triangle', 0.05);
    }
  }

  playGameOver() {
    this.tone(380, 95, 0.45, 'sawtooth', 0.14);
  }
}

export const doodleAudio = new DoodleAudio();
