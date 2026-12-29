/**
 * Procedural Web Audio engine with proper bus mixing graph (per audio-design skill):
 *   Master <- Compressor/Limiter <- { Music <- MusicDuck, SFX, Ambience, UI }
 * Sliders map quadratically (gain = v * v) for smooth perceptual travel and true silence at 0.
 * Zero external audio files required.
 */

import { AUDIO_DEFAULTS } from './config.js';

const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

function jitter(base, rangePct = 0.06) {
  return base * (1 + (Math.random() * 2 - 1) * rangePct);
}

export class AudioEngine {
  constructor(initial = AUDIO_DEFAULTS) {
    this.ctx = null;
    this.settings = { ...AUDIO_DEFAULTS, ...initial };
    this.buses = {};
    this._musicTimer = null;
    this._noteIdx = 0;
    this._altitudeProgress = 0;
    this._unlocked = false;
    this._windNode = null;
  }

  unlock() {
    if (this._unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    try {
      this.ctx = new AC();
      this._buildGraph();
      this.applySettings(this.settings);
      this._startAmbienceAndMusic();
      this._unlocked = true;
    } catch {
      this.ctx = null;
    }
  }

  _buildGraph() {
    const ctx = this.ctx;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.005;
    limiter.release.value = 0.12;
    limiter.connect(ctx.destination);

    const master = ctx.createGain();
    const musicDuck = ctx.createGain();
    const music = ctx.createGain();
    const sfx = ctx.createGain();
    const ambience = ctx.createGain();
    const ui = ctx.createGain();

    musicDuck.gain.value = 1;
    music.connect(musicDuck);
    musicDuck.connect(master);
    sfx.connect(master);
    ambience.connect(master);
    ui.connect(master);
    master.connect(limiter);

    this.buses = { master, musicDuck, music, sfx, ambience, ui };
  }

  /** Map 0..1 slider quadratically -> perceptual curve & true silence at 0. */
  applySettings(next) {
    this.settings = { ...this.settings, ...next };
    if (!this.ctx || !this.buses.master) return;
    const now = this.ctx.currentTime;
    const m = this.settings.muted ? 0 : this.settings.masterVolume * this.settings.masterVolume;
    const mus = this.settings.musicVolume * this.settings.musicVolume;
    const s = this.settings.sfxVolume * this.settings.sfxVolume;

    this.buses.master.gain.setTargetAtTime(m, now, 0.03);
    this.buses.music.gain.setTargetAtTime(mus * 0.42, now, 0.06);
    this.buses.sfx.gain.setTargetAtTime(s * 0.72, now, 0.03);
    this.buses.ambience.gain.setTargetAtTime(mus * 0.18, now, 0.1);
    this.buses.ui.gain.setTargetAtTime(s * 0.5, now, 0.03);
  }

  setAltitudeProgress(progress01) {
    this._altitudeProgress = Math.max(0, Math.min(1, progress01));
  }

  /** Smoothly dip music on dedicated duck bus so player's Music slider is never overwritten. */
  duckMusic(duration = 0.65, level = 0.28) {
    if (!this.ctx || !this.buses.musicDuck) return;
    const now = this.ctx.currentTime;
    const g = this.buses.musicDuck.gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(level, now, 0.04);
    g.setTargetAtTime(1.0, now + duration, 0.28);
  }

  _startAmbienceAndMusic() {
    const ctx = this.ctx;
    // Gentle filtered alpine wind bed
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const wind = ctx.createBufferSource();
    wind.buffer = buf;
    wind.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 1.6;
    const wg = ctx.createGain();
    wg.gain.value = 0.18;
    wind.connect(filter);
    filter.connect(wg);
    wg.connect(this.buses.ambience);
    wind.start();
    this._windNode = wind;

    // Adaptive kalimba/marimba arpeggio loop
    const pattern = [0, 2, 4, 5, 4, 2, 3, 1];
    this._musicTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const idx = pattern[this._noteIdx % pattern.length];
      this._noteIdx += 1;
      // Add subtle upward shimmer notes as altitude climbs!
      const highShift = this._altitudeProgress > 0.55 && this._noteIdx % 2 === 0 ? 3 : 0;
      const freq = PENTATONIC[(idx + highShift) % PENTATONIC.length] * 0.5;
      this._playTone(freq, 'sine', 0.55, 0.14, this.buses.music, 0.015);
      if (this._altitudeProgress > 0.35 && this._noteIdx % 4 === 0) {
        this._playTone(freq * 2.0, 'triangle', 0.8, 0.06, this.buses.music, 0.04);
      }
    }, 480);
  }

  _playTone(freq, type, duration, peak, bus, attack = 0.008, endFreq = null) {
    if (!this.ctx || !bus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  _playNoiseBurst(duration, peak, filterFreq, bus) {
    if (!this.ctx || !bus) return;
    const now = this.ctx.currentTime;
    const n = Math.max(256, Math.floor(this.ctx.sampleRate * duration));
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i += 1) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = filterFreq;
    flt.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(peak, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(flt);
    flt.connect(g);
    g.connect(bus);
    src.start(now);
  }

  playJump() {
    this._playTone(jitter(240), 'triangle', 0.16, 0.24, this.buses.sfx, 0.006, jitter(520));
  }

  playDoubleJump() {
    this._playTone(jitter(390), 'sine', 0.18, 0.22, this.buses.sfx, 0.008, jitter(760));
    this._playNoiseBurst(0.09, 0.12, 1600, this.buses.sfx);
  }

  playLand(speed = 8, kind = 'grass') {
    const vol = Math.min(0.28, 0.08 + speed * 0.012);
    const base = kind === 'grass' ? 115 : kind === 'wood' ? 165 : 135;
    this._playTone(jitter(base), 'sine', 0.11, vol, this.buses.sfx, 0.004, 52);
    this._playNoiseBurst(0.06, vol * 0.45, kind === 'grass' ? 700 : 1200, this.buses.sfx);
  }

  playGrappleFire() {
    this._playTone(jitter(320), 'sawtooth', 0.11, 0.14, this.buses.sfx, 0.004, 880);
    this._playNoiseBurst(0.08, 0.16, 2200, this.buses.sfx);
  }

  playGrappleLatch() {
    this._playTone(jitter(640), 'triangle', 0.14, 0.22, this.buses.sfx, 0.005, 980);
  }

  playSlingshot() {
    this._playTone(jitter(280), 'triangle', 0.26, 0.26, this.buses.sfx, 0.006, 940);
    this._playNoiseBurst(0.18, 0.18, 1900, this.buses.sfx);
  }

  playWallKick() {
    this._playTone(jitter(210), 'square', 0.09, 0.12, this.buses.sfx, 0.004, 420);
  }

  playBounce() {
    this._playTone(jitter(190), 'sine', 0.32, 0.32, this.buses.sfx, 0.006, 680);
    this._playTone(jitter(380), 'triangle', 0.22, 0.18, this.buses.sfx, 0.01, 900);
  }

  /** Playful resonant frog RIBBIT/CROAK call! */
  playCroak() {
    if (!this.ctx || !this.buses.sfx) return;
    this.duckMusic(0.45, 0.45);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(215, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(125, now + 0.24);
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(520, now);
    flt.frequency.exponentialRampToValueAtTime(980, now + 0.1);
    flt.frequency.exponentialRampToValueAtTime(420, now + 0.25);
    flt.Q.value = 3.2;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    osc.connect(flt);
    flt.connect(g);
    g.connect(this.buses.sfx);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  playFirefly(combo = 0) {
    const f = PENTATONIC[Math.min(PENTATONIC.length - 1, 2 + combo)];
    this._playTone(f, 'sine', 0.42, 0.26, this.buses.sfx, 0.008);
    this._playTone(f * 1.5, 'triangle', 0.3, 0.12, this.buses.sfx, 0.02);
  }

  playCheckpoint() {
    this._playTone(523.25, 'triangle', 0.28, 0.26, this.buses.sfx, 0.006);
    setTimeout(() => this._playTone(659.25, 'triangle', 0.34, 0.26, this.buses.sfx, 0.006), 90);
    setTimeout(() => this._playTone(783.99, 'sine', 0.46, 0.22, this.buses.sfx, 0.008), 180);
  }

  playShaleCrack() {
    this._playNoiseBurst(0.14, 0.16, 950, this.buses.sfx);
  }

  playSummitFanfare() {
    this.duckMusic(2.6, 0.12);
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, i) => {
      setTimeout(() => this._playTone(f, 'triangle', 1.15, 0.24, this.buses.sfx, 0.02), i * 110);
    });
  }

  playUiClick() {
    if (!this.buses.ui) return;
    this._playTone(jitter(540, 0.04), 'sine', 0.07, 0.14, this.buses.ui, 0.004);
  }

  dispose() {
    if (this._musicTimer) clearInterval(this._musicTimer);
    if (this._windNode) {
      try { this._windNode.stop(); } catch {}
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
    }
  }
}
