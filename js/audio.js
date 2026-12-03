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
    },

    // 주간 캡슐 뽑기 손잡이 회전 + 드럼롤 효과음
    gachaRoll() {
      // 손잡이 딸깍딸깍 3회
      [260, 310, 370].forEach((f, i) => {
        this.tone(f, 0.06, 'square', 0.04, i * 0.09, f * 1.15);
      });
      // 경쾌한 상승 드럼롤 타다다닥
      const steps = 12;
      for (let i = 0; i < steps; i++) {
        const delay = 0.26 + i * 0.045;
        const freq = 220 + i * 32;
        this.tone(freq, 0.055, 'triangle', 0.055 + i * 0.003, delay, freq * 1.08);
      }
    },

    // 희귀 SR 당첨 팝 사운드
    gachaSrPop() {
      [587.33, 739.99, 880, 1174.66].forEach((f, i) => {
        this.tone(f, 0.2, 'sine', 0.08, i * 0.055);
      });
    },

    // 한정 SSR 당첨 황금 특별 팡파르!
    gachaSsrFanfare() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5, 1567.98];
      notes.forEach((f, i) => {
        const delay = i * 0.075;
        this.tone(f, 0.32, 'triangle', 0.1, delay);
        this.tone(f * 1.5, 0.24, 'sine', 0.05, delay + 0.02);
      });
    },

    // 7콤보 피버 타임 발동 네온 상승 효과음
    feverStart() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => {
        this.tone(f, 0.19, 'sawtooth', 0.045, i * 0.045, f * 1.06);
        this.tone(f * 2, 0.16, 'sine', 0.04, i * 0.045);
      });
    },

    // 황금 타일 쌍 제거 코인 분수음
    goldenCoinBurst() {
      [1046.5, 1318.5, 1567.98, 2093.0].forEach((f, i) => {
        this.tone(f, 0.14, 'sine', 0.085, i * 0.045);
      });
    },

    // 얼음 타일 '쨍그랑!' 해동 파편음
    iceShatter() {
      this.tone(1760, 0.07, 'triangle', 0.075, 0, 2400);
      this.tone(2217, 0.09, 'sine', 0.065, 0.03, 1480);
      this.tone(2793, 0.11, 'triangle', 0.05, 0.06, 1975);
    },

    // 중력 밀림 '툭!' 착지음
    gravityThud() {
      this.tone(190, 0.075, 'sine', 0.065, 0, 95);
    }
  };

  global.CBAudio = AudioFX;
})(window);
