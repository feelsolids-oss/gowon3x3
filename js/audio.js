// ============================================================================
// js/audio.js — 외부 음원 없는 Web Audio API 효과음 신디사이저
// ============================================================================

(function (global) {
  'use strict';

  const AudioFX = {
    ctx: null,
    muted: false,

    setMuted(flag) {
      this.muted = Boolean(flag);
    },

    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },

    tone(freq, dur, type = 'sine', vol = 0.08, delay = 0, freqEnd = null) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (freqEnd) {
        osc.frequency.exponentialRampToValueAtTime(freqEnd, now + dur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.025);
    },

    // 타일 클릭음
    click() {
      this.tone(480, 0.055, 'triangle', 0.075, 0, 560);
    },

    // 짝맞추기 성공 시 콤보별 피치 상승 화음
    match(combo = 1) {
      const step = Math.min(combo - 1, 12);
      const root = 523.25 * Math.pow(1.06, step);
      this.tone(root, 0.13, 'sine', 0.09, 0);
      this.tone(root * 1.25, 0.16, 'triangle', 0.08, 0.045);
      if (combo >= 3) {
        this.tone(root * 1.5, 0.2, 'sine', 0.07, 0.09);
      }
    },

    // 오답 버저
    wrong() {
      this.tone(210, 0.11, 'sawtooth', 0.04, 0, 170);
      this.tone(165, 0.14, 'sawtooth', 0.035, 0.06, 130);
    },

    // 셔플음
    shuffle() {
      [340, 420, 520, 620].forEach((f, i) => {
        this.tone(f, 0.07, 'triangle', 0.06, i * 0.035);
      });
    },

    // 금전 등록기 코인음 (딸랑~)
    coin() {
      this.tone(1174.66, 0.075, 'sine', 0.07, 0);
      this.tone(1567.98, 0.17, 'sine', 0.075, 0.055);
    },

    // 건물 착지 '쿵!' + 완공 팡파르
    buildFanfare() {
      // '쿵!' 저음 착지 충격음
      this.tone(130, 0.22, 'triangle', 0.16, 0, 46);
      // 팡파르 화음
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        this.tone(f, 0.28, 'triangle', 0.09, 0.12 + i * 0.08);
      });
    },

    // 퍼즐 스테이지 클리어 팡파르
    stageClear() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this.tone(f, 0.26, 'triangle', 0.09, i * 0.085);
      });
    }
  };

  global.CBAudio = AudioFX;
})(window);
