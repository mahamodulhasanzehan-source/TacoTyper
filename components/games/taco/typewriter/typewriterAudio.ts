type TypewriterBufferKey =
  | 'keyany'
  | 'keystroke'
  | 'keydown'
  | 'keyup'
  | 'newline'
  | 'ding';

const SAMPLE_URLS: Record<TypewriterBufferKey, string> = {
  keyany: '/audio/typewriter/keyany.opus',
  keystroke: '/audio/typewriter/keystroke.opus',
  keydown: '/audio/typewriter/keydown.opus',
  keyup: '/audio/typewriter/keyup.opus',
  newline: '/audio/typewriter/newline.opus',
  ding: '/audio/typewriter/ding.opus',
};

class TypewriterAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private buffers: Partial<Record<TypewriterBufferKey, AudioBuffer>> = {};
  private loadingPromise: Promise<void> | null = null;
  private enabled = true;
  private crispFilter: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private lastKeyVariant = 0;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.masterGain) {
      this.crispFilter = this.ctx.createBiquadFilter();
      this.crispFilter.type = 'highshelf';
      this.crispFilter.frequency.value = 3400;
      this.crispFilter.gain.value = 3.5;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.935;

      this.crispFilter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx && !this.noiseBuffer) {
      const len = Math.floor(this.ctx.sampleRate * 0.25);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
    }
    if (this.ctx && !this.loadingPromise) {
      this.preload();
    }
    return this.ctx;
  }

  preload(): Promise<void> {
    if (this.loadingPromise) return this.loadingPromise;
    if (typeof window === 'undefined') return Promise.resolve();

    this.loadingPromise = (async () => {
      if (!this.ctx) {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      const ctx = this.ctx;
      if (!ctx) return;

      const entries = Object.entries(SAMPLE_URLS) as Array<[TypewriterBufferKey, string]>;
      await Promise.all(
        entries.map(async ([key, url]) => {
          try {
            const res = await fetch(url);
            if (!res.ok) return;
            const arr = await res.arrayBuffer();
            const decoded = await ctx.decodeAudioData(arr);
            this.buffers[key] = decoded;
          } catch {
            // Keep silent fallback if a fetch fails
          }
        })
      );
    })();

    return this.loadingPromise;
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  private playBuffer(
    ctx: AudioContext,
    buf: AudioBuffer,
    volume: number,
    rate = 1,
    delay = 0,
    maxDuration?: number
  ) {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;

    const gain = ctx.createGain();
    const start = ctx.currentTime + delay;
    gain.gain.setValueAtTime(volume, start);

    const out = this.crispFilter || ctx.destination;
    src.connect(gain);
    gain.connect(out);
    if (maxDuration) {
      gain.gain.setValueAtTime(volume, start + Math.max(0, maxDuration - 0.025));
      gain.gain.exponentialRampToValueAtTime(0.001, start + maxDuration);
      src.start(start, 0, maxDuration);
    } else {
      src.start(start);
    }
  }

  playKeyStrike(correct: boolean, isSpace = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const jitter = 0.94 + Math.random() * 0.13;

    if (isSpace) {
      const spaceBuf = this.buffers.keydown || this.buffers.keyany;
      if (spaceBuf) {
        this.playBuffer(ctx, spaceBuf, 0.72, 0.85 * jitter, 0, 0.18);
        return;
      }
      this.playFallbackStrike(ctx, true, true);
      return;
    }

    if (!correct) {
      const errBuf = this.buffers.keyany || this.buffers.keystroke;
      if (errBuf) {
        this.playBuffer(ctx, errBuf, 0.56, 0.78 * jitter, 0, 0.16);
      } else {
        this.playFallbackStrike(ctx, false, false);
      }
      // Subtle low dull mechanical thud distinguishing an error
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      lp.type = 'lowpass';
      lp.frequency.value = 340;
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(72, now + 0.08);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      osc.connect(lp);
      lp.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
      return;
    }

    const variants: Array<AudioBuffer | undefined> = [
      this.buffers.keystroke,
      this.buffers.keyany,
      this.buffers.keydown,
    ];
    const available = variants.filter((b): b is AudioBuffer => Boolean(b));
    if (available.length > 0) {
      const idx = (this.lastKeyVariant + 1 + Math.floor(Math.random() * available.length)) % available.length;
      this.lastKeyVariant = idx;
      const chosen = available[idx];
      const vol = chosen === this.buffers.keystroke ? 0.82 : chosen === this.buffers.keyany ? 0.68 : 0.58;
      this.playBuffer(ctx, chosen, vol, jitter, 0, 0.19);
      return;
    }

    this.playFallbackStrike(ctx, true, false);
  }

  playCarriageReturn() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const ding = this.buffers.ding;
    const nl = this.buffers.newline;
    if (ding) this.playBuffer(ctx, ding, 0.6, 1.0, 0);
    if (nl) this.playBuffer(ctx, nl, 0.72, 1.0, ding ? 0.055 : 0);

    if (!ding && !nl) {
      const now = ctx.currentTime;
      const bell = ctx.createOscillator();
      const g = ctx.createGain();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(2349, now);
      g.gain.setValueAtTime(0.1, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      bell.connect(g);
      g.connect(ctx.destination);
      bell.start(now);
      bell.stop(now + 0.65);
    }
  }

  playLineFeed() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.buffers.newline) {
      this.playBuffer(ctx, this.buffers.newline, 0.58, 1.18, 0, 0.28);
      return;
    }
    if (this.buffers.keyup) {
      this.playBuffer(ctx, this.buffers.keyup, 0.5, 0.9, 0);
    }
  }

  playBackspace() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const buf = this.buffers.keystroke || this.buffers.keyup || this.buffers.keyany;
    if (buf) {
      this.playBuffer(ctx, buf, 0.48, 1.14 + Math.random() * 0.08, 0, 0.12);
      return;
    }
    this.playFallbackStrike(ctx, true, false);
  }

  private playFallbackStrike(ctx: AudioContext, correct: boolean, isSpace: boolean) {
    if (!this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = isSpace ? 900 : correct ? 2600 : 1200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isSpace ? 0.055 : 0.028));
    src.connect(hp);
    hp.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.06);
  }
}

export const typewriterAudio = new TypewriterAudio();
