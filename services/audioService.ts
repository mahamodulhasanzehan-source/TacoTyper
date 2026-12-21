
export type SoundType = 
  | 'type' | 'mech_key' | 'mech_space' | 'mech_error' | 'hit' | 'rotten_penalty' | 'powerup' | 'fiesta' | 'trap_avoid'
  | 'mine_click' | 'mine_flag' | 'mine_explode' | 'mine_win'
  | 'tile_click' | 'piece_drop' | 'piece_land' | 'tictac_move'
  | 'success' | 'failure' | 'button_click' | 'word_valid' | 'word_invalid'
  | 'correct_answer' | 'wrong_answer'
  | 'knife_hit' | 'knife_deflect';

const MECH_KEY_URLS = [
  '/audio/mech/key1.opus',
  '/audio/mech/key2.opus',
  '/audio/mech/key3.opus',
  '/audio/mech/key4.opus',
  '/audio/mech/key5.opus',
  '/audio/mech/key6.opus',
  '/audio/mech/key7.opus',
  '/audio/mech/key8.opus',
];

class AudioService {
  private audioCtx: AudioContext | null = null;
  private soundEnabled: boolean = true;
  private mechBuffers: AudioBuffer[] = [];
  private mechLoading: Promise<void> | null = null;
  private lastMechIdx = -1;

  private init() {
    if (!this.audioCtx) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass) {
        this.audioCtx = new AudioContextClass();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
  }

  setSoundEnabled(enabled: boolean) {
    this.soundEnabled = enabled;
  }

  preloadMechSounds(): Promise<void> {
    if (this.mechLoading) return this.mechLoading;
    if (typeof window === 'undefined') return Promise.resolve();

    this.mechLoading = (async () => {
      this.init();
      const ctx = this.audioCtx;
      if (!ctx) return;
      const loaded: AudioBuffer[] = [];
      await Promise.all(
        MECH_KEY_URLS.map(async (url) => {
          try {
            const res = await fetch(url);
            if (!res.ok) return;
            const buf = await ctx.decodeAudioData(await res.arrayBuffer());
            loaded.push(buf);
          } catch {
            // Keep synth fallback if unavailable
          }
        })
      );
      if (loaded.length > 0) this.mechBuffers = loaded;
    })();

    return this.mechLoading;
  }

  private playMechSample(volume: number, rate: number) {
    if (!this.audioCtx || this.mechBuffers.length === 0) return false;
    let idx = Math.floor(Math.random() * this.mechBuffers.length);
    if (this.mechBuffers.length > 1 && idx === this.lastMechIdx) {
      idx = (idx + 1) % this.mechBuffers.length;
    }
    this.lastMechIdx = idx;

    const src = this.audioCtx.createBufferSource();
    src.buffer = this.mechBuffers[idx];
    src.playbackRate.value = rate;

    const gain = this.audioCtx.createGain();
    gain.gain.value = volume;

    src.connect(gain);
    gain.connect(this.audioCtx.destination);
    src.start(this.audioCtx.currentTime);
    return true;
  }

  playSound(type: SoundType) {
    if (!this.soundEnabled) return;
    this.init();
    if (!this.audioCtx) return;

    const now = this.audioCtx.currentTime;

    // Helper for filtered noise (landing/thump)
    const playThump = (freq: number, decay: number, gainVal: number) => {
      const osc = this.audioCtx!.createOscillator();
      const gain = this.audioCtx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(30, now + decay);
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + decay);
      osc.connect(gain);
      gain.connect(this.audioCtx!.destination);
      osc.start(now);
      osc.stop(now + decay);
    };

    if (type === 'mech_key' || type === 'mech_space' || type === 'mech_error') {
        if (!this.mechLoading) this.preloadMechSounds();
        const jitter = 0.95 + Math.random() * 0.11;
        if (type === 'mech_space') {
          if (this.playMechSample(0.462, 0.8 * jitter)) return;
        } else if (type === 'mech_error') {
          this.playMechSample(0.308, 0.72 * jitter);
          const osc = this.audioCtx.createOscillator();
          const gain = this.audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(165, now);
          osc.frequency.exponentialRampToValueAtTime(108, now + 0.085);
          gain.gain.setValueAtTime(0.0242, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
          osc.connect(gain);
          gain.connect(this.audioCtx.destination);
          osc.start(now);
          osc.stop(now + 0.095);
          return;
        } else {
          if (this.playMechSample(0.418, jitter)) return;
        }
        // Fallback crisp click before samples finish decoding
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(type === 'mech_space' ? 280 : 900, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.028);
        gain.gain.setValueAtTime(0.044, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.032);
    } else if (type === 'type') {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(620, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.035);
        gain.gain.setValueAtTime(0.018, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.035);
    } else if (type === 'hit') {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(760, now + 0.1);
        gain.gain.setValueAtTime(0.035, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.12);
    } else if (type === 'rotten_penalty') {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(170, now);
        osc.frequency.exponentialRampToValueAtTime(115, now + 0.1);
        gain.gain.setValueAtTime(0.025, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.1);
    } else if (type === 'powerup') {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(680, now);
        osc.frequency.linearRampToValueAtTime(1180, now + 0.22);
        gain.gain.setValueAtTime(0.045, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.24);
    } else if (type === 'fiesta') {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.linearRampToValueAtTime(620, now + 0.16);
        gain.gain.setValueAtTime(0.035, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.18);
    } else if (type === 'trap_avoid') {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, now);
        gain.gain.setValueAtTime(0.03, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.08);
    } 
    // --- Minesweeper Sounds ---
    else if (type === 'mine_click' || type === 'tile_click') {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'sine'; 
        osc.frequency.setValueAtTime(850, now); 
        osc.frequency.exponentialRampToValueAtTime(1300, now + 0.04);
        gain.gain.setValueAtTime(0.06, now); 
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
        osc.connect(gain); gain.connect(this.audioCtx.destination);
        osc.start(now); osc.stop(now+0.04);
    } else if (type === 'mine_flag') {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(320, now);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.connect(gain); gain.connect(this.audioCtx.destination);
        osc.start(now); osc.stop(now+0.08);
    } else if (type === 'mine_explode') {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(120, now);
        osc.frequency.exponentialRampToValueAtTime(20, now + 0.4);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
        osc.connect(gain); gain.connect(this.audioCtx.destination);
        osc.start(now); osc.stop(now+0.4);
    } else if (type === 'mine_win' || type === 'success') {
        const playNote = (freq: number, start: number, dur: number) => {
            const o = this.audioCtx!.createOscillator();
            const g = this.audioCtx!.createGain();
            o.type = 'sine';
            o.frequency.value = freq;
            o.connect(g);
            g.connect(this.audioCtx!.destination);
            g.gain.setValueAtTime(0.08, start);
            g.gain.exponentialRampToValueAtTime(0.001, start + dur);
            o.start(start);
            o.stop(start + dur);
        };
        playNote(523.25, now, 0.12); // C5
        playNote(659.25, now + 0.08, 0.12); // E5
        playNote(783.99, now + 0.16, 0.15); // G5
        playNote(1046.50, now + 0.24, 0.35); // C6
    }
    // --- Connect 4 & Board Game Sounds ---
    else if (type === 'piece_drop') {
        // Subtle whoosh/slide
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(450, now);
        osc.frequency.exponentialRampToValueAtTime(180, now + 0.18);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(gain); gain.connect(this.audioCtx.destination);
        osc.start(now); osc.stop(now + 0.18);
    } else if (type === 'piece_land') {
        // Realistic plastic/wood impact thud
        playThump(160, 0.14, 0.15);
    } else if (type === 'tictac_move') {
        // Soft tactile placement
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(480, now);
        osc.frequency.exponentialRampToValueAtTime(320, now + 0.07);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        osc.connect(gain); gain.connect(this.audioCtx.destination);
        osc.start(now); osc.stop(now + 0.07);
    } else if (type === 'button_click') {
        // Very subtle UI tap
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(600, now);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
        osc.connect(gain); gain.connect(this.audioCtx.destination);
        osc.start(now); osc.stop(now + 0.03);
    } else if (type === 'word_valid' || type === 'correct_answer') {
        // Gentle affirmative ding
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, now); // A5
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.connect(gain); gain.connect(this.audioCtx.destination);
        osc.start(now); osc.stop(now + 0.2);
    } else if (type === 'word_invalid' || type === 'failure' || type === 'wrong_answer') {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.linearRampToValueAtTime(120, now + 0.12);
        gain.gain.setValueAtTime(0.035, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.connect(gain); gain.connect(this.audioCtx.destination);
        osc.start(now); osc.stop(now + 0.12);
    } else if (type === 'knife_hit') {
        // Meaty wooden chop / thud sound
        const snap = this.audioCtx.createOscillator();
        const snapGain = this.audioCtx.createGain();
        snap.type = 'triangle';
        snap.frequency.setValueAtTime(800, now);
        snap.frequency.exponentialRampToValueAtTime(120, now + 0.05);
        snapGain.gain.setValueAtTime(0.18, now);
        snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        snap.connect(snapGain);
        snapGain.connect(this.audioCtx.destination);
        snap.start(now);
        snap.stop(now + 0.05);

        // Low wooden resonance body
        playThump(220, 0.12, 0.22);
    } else if (type === 'knife_deflect') {
        // Metallic ricochet blade clash & ringing resonance
        const ping1 = this.audioCtx.createOscillator();
        const ping2 = this.audioCtx.createOscillator();
        const metalGain = this.audioCtx.createGain();
        
        ping1.type = 'sine';
        ping2.type = 'triangle';
        ping1.frequency.setValueAtTime(2400, now);
        ping2.frequency.setValueAtTime(3600, now);
        
        metalGain.gain.setValueAtTime(0.2, now);
        metalGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        
        ping1.connect(metalGain);
        ping2.connect(metalGain);
        metalGain.connect(this.audioCtx.destination);
        
        ping1.start(now);
        ping2.start(now);
        ping1.stop(now + 0.35);
        ping2.stop(now + 0.35);
    }
  }
}

export const audioService = new AudioService();

