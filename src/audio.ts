// ============================================================================
// NOCTURNE '27 — WEB AUDIO SOUND ENGINE
// Procedural ambient observatory soundscape + tactile keepsake SFX
// Zero external audio assets required; respects browser autoplay policies.
// ============================================================================

class NocturneAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientNodes: AudioNode[] = [];
  private ambientTimers: number[] = [];
  private ambientRunning = false;
  private enabled = true;

  public isEnabled() {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? 0.85 : 0;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Autoplay policy may keep suspended until next user gesture
      });
    }
    return this.ctx;
  }

  public unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.enabled && !this.ambientRunning) {
      this.startAmbient();
    }
  }

  public setEnabled(next: boolean) {
    this.enabled = next;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(next ? 0.85 : 0, now + 0.35);

    if (next) {
      if (!this.ambientRunning) {
        this.startAmbient();
      }
      this.playSoftClick();
    } else {
      this.stopAmbientTimers();
      window.setTimeout(() => {
        if (!this.enabled) {
          this.stopAmbient();
        }
      }, 420);
    }
  }

  // --------------------------------------------------------------------------
  // BACKGROUND AMBIENT SOUNDSCAPE (Warm celestial pad + gentle night breeze)
  // --------------------------------------------------------------------------
  private startAmbient() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.ambientRunning) return;

    this.ambientRunning = true;
    const now = ctx.currentTime;

    const ambientGain = ctx.createGain();
    ambientGain.gain.setValueAtTime(0.0001, now);
    ambientGain.gain.exponentialRampToValueAtTime(0.18, now + 2.4);
    ambientGain.connect(this.masterGain);
    this.ambientGain = ambientGain;

    // Warm low-pass filter slowly breathing
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.setValueAtTime(420, now);
    padFilter.Q.value = 0.8;
    padFilter.connect(ambientGain);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.08;
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(padFilter.frequency);
    lfo.start(now);

    this.ambientNodes.push(padFilter, lfo, lfoGain);

    // Subtle open-fifth celestial chord drone (D3, A3, E4, F#4)
    const freqs = [146.83, 220.0, 329.63, 369.99];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = (idx - 1.5) * 4.5;
      oscGain.gain.value = idx < 2 ? 0.14 : 0.045;
      osc.connect(oscGain);
      oscGain.connect(padFilter);
      osc.start(now);
      this.ambientNodes.push(osc, oscGain);
    });

    // Gentle filtered night breeze / water shimmer
    const bufferSize = ctx.sampleRate * 3;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 340;
    noiseFilter.Q.value = 0.6;

    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.09;

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(ambientGain);
    noise.start(now);
    this.ambientNodes.push(noise, noiseFilter, noiseGain);

    // Occasional distant starlight chime
    const scheduleTwinkle = () => {
      if (!this.ambientRunning || !this.enabled) return;
      const delay = 4200 + Math.random() * 6400;
      const timerId = window.setTimeout(() => {
        if (this.ambientRunning && this.enabled) {
          this.playDistantTwinkle();
        }
        scheduleTwinkle();
      }, delay);
      this.ambientTimers.push(timerId);
    };
    scheduleTwinkle();
  }

  private stopAmbientTimers() {
    this.ambientTimers.forEach((id) => window.clearTimeout(id));
    this.ambientTimers = [];
  }

  private stopAmbient() {
    this.stopAmbientTimers();
    this.ambientNodes.forEach((node) => {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // ignore already stopped
      }
    });
    this.ambientNodes = [];
    if (this.ambientGain) {
      try {
        this.ambientGain.disconnect();
      } catch {
        // ignore
      }
      this.ambientGain = null;
    }
    this.ambientRunning = false;
  }

  private playDistantTwinkle() {
    const ctx = this.ctx;
    if (!ctx || !this.ambientGain || ctx.state !== 'running') return;
    const notes = [587.33, 659.25, 739.99, 880.0, 1174.66];
    const freq = notes[Math.floor(Math.random() * notes.length)];
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);

    osc.connect(gain);
    gain.connect(this.ambientGain);
    osc.start(now);
    osc.stop(now + 2.9);
  }

  // --------------------------------------------------------------------------
  // TACTILE INTERACTION SOUND EFFECTS
  // --------------------------------------------------------------------------

  // Warm ascending lantern chime + airy shimmer when releasing a new wish
  public playWishRelease() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Gentle upward airy whoosh
    const dur = 1.4;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(1600, now + dur);
    filter.Q.value = 1.6;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.08, now + 0.35);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + dur + 0.05);

    // Ascending pentatonic chime arpeggio (D5 -> F#5 -> A5 -> D6 -> E6)
    const arpeggio = [587.33, 739.99, 880.0, 1174.66, 1318.51];
    arpeggio.forEach((freq, i) => {
      const t = now + i * 0.095;
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 2, t);

      const overGain = ctx.createGain();
      overGain.gain.value = 0.18;

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.11, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.85);

      osc.connect(gain);
      overtone.connect(overGain);
      overGain.connect(gain);
      gain.connect(this.masterGain!);

      osc.start(t);
      overtone.start(t);
      osc.stop(t + 1.9);
      overtone.stop(t + 1.9);
    });
  }

  // Delicate seal unbreak + warm parchment chord when reading a letter
  public playLetterOpen() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const chord = [440.0, 554.37, 659.25]; // A major warmth
    chord.forEach((freq, i) => {
      const t = now + i * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.065, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 1.3);
    });
  }

  // Muted glass/brass tap when clicking a locked keepsake before midnight
  public playSealedTap() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.14);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  // Lush midnight reveal shimmer chord (Preview 00:00 & Create Sky)
  public playMidnightReveal() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const notes = [293.66, 440.0, 587.33, 739.99, 880.0, 1174.66];
    notes.forEach((freq, i) => {
      const t = now + i * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i < 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(i < 2 ? 0.08 : 0.055, t + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 2.7);
    });
  }

  // Subtle tick for theme switch / vessel pick / copy
  public playSoftClick() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(720, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.055);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.04, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }
}

export const sound = new NocturneAudio();
