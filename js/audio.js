/**
 * Lightweight procedural Web Audio synthesizer for JET.
 * Zero external audio assets needed; respects mute toggle and browser autoplay rules.
 */
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.master = null;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
  }

  unlock() {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.24;
      this.master.connect(this.ctx.destination);
      // Pre-generate one reusable white-noise buffer to eliminate GC spikes on explosions/hits.
      const len = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  playTone(freq, endFreq, duration, type = 'triangle', volume = 0.3, delay = 0) {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playNoise(duration = 0.25, filterFreq = 900, volume = 0.28) {
    if (!this.enabled || !this.ctx || !this.master || !this.noiseBuffer) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;

    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    const maxOffset = Math.max(0, 1.0 - duration - 0.05);
    source.start(now, Math.random() * maxOffset, duration);
  }

  click() {
    this.unlock();
    this.playTone(540, 380, 0.06, 'sine', 0.18);
  }

  coin(combo = 1) {
    this.unlock();
    const mult = Math.min(1.8, 1 + (combo - 1) * 0.08);
    this.playTone(680 * mult, 920 * mult, 0.1, 'sine', 0.24);
    this.playTone(1020 * mult, 1280 * mult, 0.09, 'triangle', 0.14, 0.04);
  }

  powerup() {
    this.unlock();
    this.playTone(420, 840, 0.18, 'triangle', 0.28);
    this.playTone(630, 1260, 0.22, 'sine', 0.2, 0.06);
  }

  nearMiss() {
    this.unlock();
    this.playNoise(0.14, 1800, 0.2);
    this.playTone(300, 560, 0.12, 'sine', 0.16);
  }

  boost() {
    this.unlock();
    this.playNoise(0.32, 1400, 0.32);
    this.playTone(120, 260, 0.28, 'sawtooth', 0.12);
  }

  shieldBreak() {
    this.unlock();
    this.playTone(640, 160, 0.22, 'square', 0.2);
    this.playNoise(0.18, 2200, 0.22);
  }

  hit() {
    this.unlock();
    this.playNoise(0.36, 650, 0.44);
    this.playTone(160, 42, 0.34, 'sawtooth', 0.28);
  }

  checkpoint() {
    this.unlock();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.01, 0.26, 'triangle', 0.22, idx * 0.075);
    });
  }

  levelUp() {
    this.unlock();
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((n, idx) => {
      this.playTone(n, n, 0.28, 'sine', 0.22, idx * 0.065);
    });
  }

  unlockJet() {
    this.unlock();
    const notes = [392, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.02, 0.24, 'triangle', 0.22, idx * 0.055);
    });
  }

  fire() {
    this.unlock();
    this.playTone(980, 260, 0.09, 'sawtooth', 0.16);
    this.playTone(460, 140, 0.08, 'triangle', 0.18, 0.01);
  }

  explode() {
    this.unlock();
    this.playNoise(0.28, 1200, 0.36);
    this.playTone(210, 48, 0.24, 'sawtooth', 0.22);
  }

  ricochet() {
    this.unlock();
    this.playTone(1350, 720, 0.075, 'square', 0.11);
  }

  reloadStart() {
    this.unlock();
    this.playTone(280, 210, 0.08, 'triangle', 0.14);
    this.playTone(220, 340, 0.09, 'sine', 0.12, 0.08);
  }

  reloadDone() {
    this.unlock();
    this.playTone(660, 880, 0.09, 'triangle', 0.16);
    this.playTone(990, 1320, 0.11, 'sine', 0.14, 0.07);
  }

  flip() {
    this.unlock();
    this.playNoise(0.22, 1600, 0.16);
    this.playTone(260, 520, 0.12, 'sine', 0.1);
    this.playTone(520, 240, 0.18, 'sine', 0.08, 0.11);
  }
}

window.soundEngine = new SoundEngine();
