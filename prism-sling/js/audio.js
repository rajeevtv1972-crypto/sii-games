/* global window */
(function (root) {
  'use strict';

  /**
   * Pure Web Audio procedural synthesizer — zero external audio files,
   * crisp neon/arcade feedback, velocity-mapped tones, safe unlock on gesture.
   */
  const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

  const AudioEngine = {
    ctx: null,
    masterGain: null,
    muted: false,
    tempMuted: false, // used during ads
    lastBounceAt: 0,
    lastStretchAt: 0,

    unlock() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = (this.muted || this.tempMuted) ? 0 : 0.42;
        this.masterGain.connect(this.ctx.destination);
      } catch (_e) {
        this.ctx = null;
      }
    },

    setMuted(muted) {
      this.muted = Boolean(muted);
      this._applyGain();
    },

    setTempMuted(tempMuted) {
      this.tempMuted = Boolean(tempMuted);
      this._applyGain();
    },

    _applyGain() {
      if (!this.masterGain || !this.ctx) return;
      const target = (this.muted || this.tempMuted) ? 0 : 0.42;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    },

    _canPlay() {
      return Boolean(this.ctx && this.masterGain && !this.muted && !this.tempMuted && this.ctx.state === 'running');
    },

    _tone(freq, endFreq, dur, type, vol, delay = 0) {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(Math.max(40, freq), now);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    },

    _noise(dur, filterFreq, vol) {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(filterFreq, now);
      filter.Q.setValueAtTime(1.8, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
    },

    playStretch(ratio) {
      const nowMs = performance.now();
      if (nowMs - this.lastStretchAt < 75) return;
      this.lastStretchAt = nowMs;
      const f = 140 + ratio * 220;
      this._tone(f, f * 1.06, 0.055, 'triangle', 0.06);
    },

    playLaunch(powerRatio) {
      this._tone(160 + powerRatio * 90, 58, 0.16, 'triangle', 0.34);
      this._tone(320 + powerRatio * 240, 720, 0.12, 'sine', 0.14);
      this._noise(0.09, 1400 + powerRatio * 1200, 0.10);
    },

    playWallBounce(speedRatio) {
      const nowMs = performance.now();
      if (nowMs - this.lastBounceAt < 35) return;
      this.lastBounceAt = nowMs;
      const vol = 0.08 + Math.min(1, speedRatio) * 0.14;
      const base = 240 + Math.min(1, speedRatio) * 180;
      this._tone(base, base * 0.72, 0.075, 'triangle', vol);
    },

    playBumper() {
      this._tone(260, 680, 0.14, 'sine', 0.24);
      this._tone(520, 980, 0.11, 'triangle', 0.12);
    },

    playPrismShatter(combo) {
      const idx = Math.min(PENTATONIC.length - 1, Math.max(0, (combo || 1) - 1));
      const f = PENTATONIC[idx];
      this._tone(f, f * 1.5, 0.28, 'sine', 0.25);
      this._tone(f * 2, f * 2.01, 0.18, 'triangle', 0.12, 0.015);
      this._noise(0.11, 3600 + idx * 300, 0.12);
    },

    playMote() {
      this._tone(987.77, 1318.51, 0.16, 'sine', 0.18);
      this._tone(1479.98, 1975.53, 0.18, 'sine', 0.10, 0.05);
    },

    playGlassBreak() {
      this._noise(0.15, 2900, 0.22);
      this._tone(740, 290, 0.12, 'sawtooth', 0.09);
    },

    playGlassCrack() {
      this._noise(0.08, 2200, 0.14);
      this._tone(520, 310, 0.07, 'triangle', 0.12);
    },

    playPortal() {
      this._tone(340, 920, 0.18, 'sine', 0.2);
      this._tone(880, 380, 0.22, 'triangle', 0.12, 0.04);
    },

    playSplit() {
      this._tone(540, 1080, 0.13, 'triangle', 0.2);
      this._tone(680, 1360, 0.16, 'sine', 0.15, 0.03);
    },

    playBomb() {
      this._noise(0.32, 480, 0.36);
      this._tone(150, 38, 0.36, 'sawtooth', 0.26);
      this._tone(260, 52, 0.28, 'triangle', 0.22);
    },

    playHazard() {
      this._tone(240, 82, 0.22, 'sawtooth', 0.22);
      this._noise(0.16, 1200, 0.16);
    },

    playClick() {
      this._tone(660, 820, 0.045, 'sine', 0.10);
    },

    playWin() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => {
        this._tone(n, n * 1.01, 0.36, 'triangle', 0.18, i * 0.075);
        this._tone(n * 2, n * 2, 0.24, 'sine', 0.07, i * 0.075 + 0.02);
      });
    },

    playFail() {
      const notes = [392.0, 349.23, 293.66];
      notes.forEach((n, i) => {
        this._tone(n, n * 0.94, 0.28, 'triangle', 0.15, i * 0.11);
      });
    },
  };

  root.PrismSling = root.PrismSling || {};
  root.PrismSling.AudioEngine = AudioEngine;
})(typeof globalThis !== 'undefined' ? globalThis : window);
