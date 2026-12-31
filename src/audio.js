window.MG = window.MG || {};

(function (MG) {
  'use strict';

  const AudioSys = {
    ctx: null,
    master: null,
    noiseBuf: null,
    muted: false,
    lastPlayed: {},
    stepToggle: false,
    pickupStreak: 0,
    lastPickupTime: 0,
    ambientGain: null,
    ambientFilter: null,

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.42;
        this.master.connect(this.ctx.destination);

        // 预生成 1.5s 白噪声缓冲
        const sr = this.ctx.sampleRate;
        const len = Math.floor(sr * 1.5);
        this.noiseBuf = this.ctx.createBuffer(1, len, sr);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }

        // 轻微环境风噪/反应堆底噪
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        src.loop = true;
        this.ambientFilter = this.ctx.createBiquadFilter();
        this.ambientFilter.type = 'lowpass';
        this.ambientFilter.frequency.value = 180;
        this.ambientGain = this.ctx.createGain();
        this.ambientGain.gain.value = 0.05;
        src.connect(this.ambientFilter);
        this.ambientFilter.connect(this.ambientGain);
        this.ambientGain.connect(this.master);
        src.start();
      } catch (e) {
        this.ctx = null;
      }
    },

    toggleMute() {
      this.muted = !this.muted;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.03);
      }
      return this.muted;
    },

    setBiomeMood(biomeId) {
      if (!this.ambientFilter || !this.ctx) return;
      const freqMap = {
        rustland: 210,
        frost: 340,
        volcanic: 140,
        overgrown: 260,
        obsidian: 120,
      };
      this.ambientFilter.frequency.setTargetAtTime(freqMap[biomeId] || 200, this.ctx.currentTime, 0.6);
    },

    canPlay(key, minGap) {
      if (!this.ctx || this.muted || this.ctx.state !== 'running') return false;
      const now = this.ctx.currentTime;
      if (this.lastPlayed[key] && now - this.lastPlayed[key] < minGap) return false;
      this.lastPlayed[key] = now;
      return true;
    },

    tone(type, f0, f1, dur, vol, delay = 0) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, f0), t);
      if (f1 !== f0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      }
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    },

    noise(filterType, freq0, freq1, dur, vol, q = 1.2, delay = 0) {
      if (!this.ctx || !this.noiseBuf) return;
      const t = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = filterType;
      filter.Q.value = q;
      filter.frequency.setValueAtTime(Math.max(40, freq0), t);
      if (freq1 !== freq0) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(40, freq1), t + dur);
      }
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t, Math.random() * 0.5, dur + 0.03);
    },

    shoot(type) {
      const gap = type === 'flak' ? 0.08 : 0.055;
      if (!this.canPlay('shoot_' + type, gap)) return;
      const jitter = 0.94 + Math.random() * 0.12;
      if (type === 'autocannon') {
        this.tone('sawtooth', 170 * jitter, 52, 0.08, 0.16);
        this.noise('bandpass', 1400 * jitter, 420, 0.06, 0.14, 1.1);
      } else if (type === 'pulse') {
        this.tone('triangle', 760 * jitter, 180, 0.075, 0.12);
        this.tone('sine', 1240 * jitter, 420, 0.045, 0.06);
      } else if (type === 'flak') {
        this.tone('square', 125 * jitter, 38, 0.17, 0.24);
        this.noise('lowpass', 2200, 260, 0.18, 0.28, 0.9);
      }
    },

    enemyShoot(heavy = false) {
      if (!this.canPlay(heavy ? 'eshoot_h' : 'eshoot', heavy ? 0.09 : 0.07)) return;
      const j = 0.9 + Math.random() * 0.2;
      if (heavy) {
        this.tone('sawtooth', 260 * j, 60, 0.16, 0.12);
        this.noise('bandpass', 900, 240, 0.12, 0.1, 1.2);
      } else {
        this.tone('triangle', 480 * j, 180, 0.06, 0.06);
      }
    },

    missile() {
      if (!this.canPlay('missile', 0.08)) return;
      this.noise('bandpass', 900, 2800, 0.26, 0.16, 1.4);
      this.tone('sine', 240, 520, 0.15, 0.09);
    },

    railgun() {
      if (!this.canPlay('railgun', 0.1)) return;
      this.tone('sawtooth', 980, 48, 0.34, 0.26);
      this.tone('sine', 140, 32, 0.38, 0.3);
      this.noise('highpass', 1800, 450, 0.22, 0.22, 0.8);
    },

    explosion(scale = 1, distFactor = 1) {
      const s = Math.min(2.2, Math.max(0.4, scale));
      const v = Math.max(0.08, Math.min(1, distFactor));
      if (!this.canPlay(s > 1.2 ? 'boom_big' : 'boom', s > 1.2 ? 0.06 : 0.04)) return;
      this.tone('sine', 110 / Math.sqrt(s), 26, 0.26 * s, 0.28 * v);
      this.noise('lowpass', 1200, 140, 0.32 * s, 0.3 * v, 0.7);
      if (s > 1.3) {
        this.noise('bandpass', 600, 90, 0.55, 0.2 * v, 0.9, 0.04);
      }
    },

    hitArmor() {
      if (!this.canPlay('hit', 0.045)) return;
      this.tone('triangle', 260 + Math.random() * 120, 90, 0.05, 0.09);
    },

    hitShield() {
      if (!this.canPlay('hshield', 0.05)) return;
      this.tone('sine', 820 + Math.random() * 160, 420, 0.07, 0.1);
    },

    playerHurt(shielded) {
      if (!this.canPlay('phurt', 0.08)) return;
      if (shielded) {
        this.tone('sine', 640, 220, 0.14, 0.2);
      } else {
        this.tone('square', 130, 42, 0.16, 0.26);
        this.noise('bandpass', 720, 180, 0.12, 0.22, 1.0);
      }
    },

    dash() {
      if (!this.canPlay('dash', 0.08)) return;
      this.noise('bandpass', 420, 1900, 0.24, 0.22, 1.0);
      this.tone('triangle', 180, 75, 0.2, 0.16);
    },

    footstep() {
      if (!this.canPlay('step', 0.16)) return;
      this.stepToggle = !this.stepToggle;
      const f = this.stepToggle ? 74 : 66;
      this.tone('sine', f, 32, 0.09, 0.065);
      this.noise('lowpass', 240, 90, 0.06, 0.04, 1.2);
    },

    vent() {
      if (!this.canPlay('vent', 0.25)) return;
      this.noise('highpass', 2400, 900, 0.35, 0.16, 1.0);
      this.tone('sine', 520, 880, 0.18, 0.07);
    },

    overheat() {
      if (!this.canPlay('overheat', 0.4)) return;
      this.tone('sawtooth', 320, 160, 0.22, 0.16);
      this.tone('sawtooth', 320, 160, 0.22, 0.16, 0.24);
      this.noise('bandpass', 1800, 700, 0.55, 0.14, 0.9);
    },

    pickup() {
      if (!this.canPlay('pickup', 0.045)) return;
      const now = this.ctx.currentTime;
      if (now - this.lastPickupTime < 0.85) {
        this.pickupStreak = Math.min(10, this.pickupStreak + 1);
      } else {
        this.pickupStreak = 0;
      }
      this.lastPickupTime = now;
      const base = 660 * Math.pow(1.06, this.pickupStreak);
      this.tone('sine', base, base * 1.32, 0.085, 0.09);
    },

    levelUp() {
      if (!this.canPlay('lvlup', 0.3)) return;
      const notes = [440, 554.37, 659.25, 880];
      notes.forEach((n, i) => this.tone('triangle', n, n * 1.01, 0.26, 0.14, i * 0.065));
    },

    relayCapture() {
      if (!this.canPlay('relay', 0.3)) return;
      const notes = [392, 493.88, 587.33, 783.99];
      notes.forEach((n, i) => this.tone('sine', n, n, 0.36, 0.16, i * 0.09));
    },

    skillEmp() {
      if (!this.canPlay('emp', 0.2)) return;
      this.tone('sawtooth', 580, 48, 0.48, 0.26);
      this.tone('sine', 1200, 110, 0.35, 0.18);
      this.noise('bandpass', 2400, 300, 0.35, 0.2, 1.5);
    },

    skillShield() {
      if (!this.canPlay('shield_on', 0.2)) return;
      this.tone('sine', 280, 620, 0.25, 0.18);
      this.tone('triangle', 560, 840, 0.2, 0.1, 0.06);
    },

    bossAlert() {
      if (!this.canPlay('boss_alert', 0.8)) return;
      this.tone('sawtooth', 165, 130, 0.38, 0.2);
      this.tone('sawtooth', 165, 130, 0.38, 0.2, 0.44);
      this.tone('sine', 82, 48, 0.8, 0.22);
    },

    orbitalStrike() {
      if (!this.canPlay('orbital', 0.2)) return;
      this.tone('sawtooth', 1400, 60, 0.52, 0.26);
      this.noise('lowpass', 2600, 180, 0.55, 0.28, 0.8);
    },

    cryo() {
      if (!this.canPlay('cryo', 0.15)) return;
      this.tone('sine', 1500, 520, 0.22, 0.16);
      this.noise('highpass', 3000, 1200, 0.28, 0.16, 1.4);
    },

    click() {
      this.init();
      if (!this.canPlay('click', 0.04)) return;
      this.tone('triangle', 520, 640, 0.045, 0.08);
    },
  };

  MG.Audio = AudioSys;
})(window.MG);
