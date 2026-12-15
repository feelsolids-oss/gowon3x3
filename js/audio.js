// ============================================================================
// js/audio.js — 100% 오리지널 저작권 프리 Web Audio API 효과음 & 오프닝/카페/퍼즐 BGM 신디사이저
// - 외부 음원 파일 없이 순수 Web Audio로 웰컴 오르골 오프닝, 카페 보사노바, 퍼즐 스윙 BGM 실시간 연주
// - 자동 재생 시도 + 브라우저 정책 시 첫 터치 즉시 시작, 백그라운드 자동 일시정지, 부드러운 크로스페이드
// ============================================================================

(function (global) {
  'use strict';

  // MIDI 노트 번호 -> 주파수(Hz) 변환
  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  // ==================== 100% 오리지널 작곡 3트랙 ====================
  // 트랙 0: 'welcome' — 진안고원 웰컴 오르골 (104 BPM, G Major, 16마디 루프)
  // 오프닝 화면에서 손님을 반갑게 맞이하는 포근하고 밝은 어쿠스틱 오르골 + 하프 아르페지오 왈츠풍 테마
  const WELCOME_TRACK = {
    id: 'welcome',
    title: '✨ 진안고원 웰컴 오르골',
    bpm: 104,
    swing: 0.012,
    bars: [
      // A 파트 (1~8마디): "어서오세요! 마이산 노을빛 카페에 오신 걸 환영해요"
      { bass: [43, 50], chord: [55, 59, 62, 66], mel: [71, 0, 74, 0, 79, 0, 78, 74], chime: true }, // Gmaj7
      { bass: [40, 47], chord: [55, 59, 62, 66], mel: [76, 0, 79, 0, 81, 79, 76, 0] },              // Em9
      { bass: [48, 43], chord: [55, 60, 64, 67], mel: [76, 0, 79, 81, 83, 0, 79, 0] },              // Cmaj7
      { bass: [50, 45], chord: [57, 60, 64, 67], mel: [78, 0, 76, 74, 76, 0, 0, 0] },               // D9sus4
      { bass: [47, 54], chord: [54, 59, 62, 66], mel: [74, 0, 78, 0, 81, 0, 79, 78] },              // Bm7
      { bass: [40, 47], chord: [55, 59, 62, 64], mel: [76, 0, 71, 74, 76, 0, 79, 0] },              // Em7
      { bass: [45, 52], chord: [55, 60, 64, 67], mel: [76, 74, 72, 0, 74, 0, 76, 0] },              // Am9
      { bass: [50, 45], chord: [57, 60, 66, 71], mel: [74, 0, 76, 0, 78, 0, 0, 0] },                // D13
      // B 파트 (9~16마디): "따뜻한 원두 향기와 함께 즐거운 하루 시작"
      { bass: [48, 43], chord: [55, 60, 64, 67], mel: [79, 0, 83, 0, 81, 79, 76, 0], chime: true }, // Cmaj7
      { bass: [48, 50], chord: [57, 62, 66, 69], mel: [78, 0, 81, 0, 79, 78, 74, 0] },              // D/C
      { bass: [47, 54], chord: [54, 59, 62, 66], mel: [78, 0, 74, 0, 76, 78, 79, 0] },              // Bm7
      { bass: [40, 47], chord: [55, 59, 62, 64], mel: [76, 0, 74, 71, 74, 0, 0, 0] },               // Em7
      { bass: [45, 52], chord: [55, 60, 64, 67], mel: [72, 0, 76, 0, 79, 76, 74, 0] },              // Am7
      { bass: [50, 45], chord: [57, 60, 62, 66], mel: [74, 76, 78, 0, 81, 0, 78, 0] },              // D7
      { bass: [43, 50], chord: [55, 59, 62, 66], mel: [79, 0, 83, 0, 86, 0, 83, 79] },              // Gmaj9
      { bass: [50, 45], chord: [57, 60, 64, 67], mel: [78, 0, 74, 0, 76, 0, 0, 0] }                 // D9sus4
    ]
  };

  // 트랙 1: 'cafe' — 진안고원 아침 보사노바 (94 BPM, F Major, 16마디 루프)
  const CAFE_TRACK = {
    id: 'cafe',
    title: '☕ 진안고원 아침 보사노바',
    bpm: 94,
    swing: 0.018,
    bars: [
      // A 파트 (1~8마디): 따뜻하고 포근한 햇살 카페
      { bass: [41, 48], chord: [53, 57, 60, 64], mel: [69, 0, 72, 0, 74, 72, 69, 0] },       // Fmaj7
      { bass: [50, 45], chord: [53, 57, 60, 62], mel: [69, 0, 65, 67, 69, 0, 0, 0] },        // Dm7
      { bass: [43, 50], chord: [55, 58, 62, 65], mel: [67, 0, 70, 0, 72, 70, 67, 65] },      // Gm7
      { bass: [48, 43], chord: [55, 58, 62, 64], mel: [67, 0, 0, 64, 65, 67, 0, 0] },        // C9
      { bass: [41, 48], chord: [53, 57, 60, 64], mel: [69, 0, 72, 0, 76, 74, 72, 69] },      // Fmaj7
      { bass: [45, 52], chord: [55, 57, 60, 64], mel: [72, 0, 69, 0, 67, 69, 0, 0] },        // Am7
      { bass: [43, 50], chord: [55, 58, 62, 65], mel: [65, 67, 70, 0, 72, 0, 70, 67] },      // Gm7
      { bass: [48, 43], chord: [55, 58, 64, 69], mel: [69, 0, 67, 0, 64, 0, 0, 0] },         // C13
      // B 파트 (9~16마디): 진안고원 바람이 스치는 감성 브릿지
      { bass: [46, 53], chord: [53, 57, 58, 62], mel: [74, 0, 77, 0, 76, 74, 72, 0] },       // Bbmaj7
      { bass: [46, 53], chord: [53, 56, 58, 62], mel: [74, 0, 72, 70, 68, 0, 70, 0] },       // Bbm6
      { bass: [45, 52], chord: [55, 57, 60, 64], mel: [72, 0, 69, 0, 67, 0, 72, 0] },        // Am7
      { bass: [50, 45], chord: [53, 57, 60, 62], mel: [69, 0, 65, 0, 69, 72, 0, 0] },        // Dm7
      { bass: [43, 50], chord: [55, 58, 62, 65], mel: [70, 0, 74, 0, 72, 70, 67, 0] },       // Gm7
      { bass: [48, 43], chord: [55, 58, 62, 64], mel: [67, 69, 70, 0, 69, 67, 64, 0] },      // C9
      { bass: [41, 48], chord: [53, 57, 60, 64], mel: [65, 0, 69, 72, 74, 0, 72, 0] },       // Fmaj7
      { bass: [48, 43], chord: [55, 58, 60, 65], mel: [70, 0, 67, 0, 64, 0, 0, 0] }          // C9sus4
    ]
  };

  // 트랙 2: 'puzzle' — 원두 로스팅 경쾌한 스윙 (112 BPM, C Major, 16마디 루프)
  const PUZZLE_TRACK = {
    id: 'puzzle',
    title: '🧩 원두 로스팅 카페 스윙',
    bpm: 112,
    swing: 0.032,
    bars: [
      // A 파트 (1~8마디): 톡톡 튀는 마림바 퍼즐 그루브
      { bass: [48, 43], chord: [60, 64, 67, 71], mel: [76, 0, 79, 76, 72, 0, 74, 0] },       // Cmaj7
      { bass: [45, 52], chord: [57, 60, 64, 67], mel: [72, 0, 76, 72, 69, 0, 72, 0] },       // Am7
      { bass: [50, 45], chord: [57, 60, 62, 65], mel: [74, 0, 77, 74, 72, 74, 76, 0] },      // Dm7
      { bass: [43, 50], chord: [55, 59, 62, 65], mel: [74, 0, 71, 67, 71, 0, 0, 0] },        // G7
      { bass: [40, 47], chord: [55, 59, 62, 64], mel: [76, 0, 79, 81, 79, 0, 76, 0] },       // Em7
      { bass: [45, 52], chord: [55, 57, 61, 64], mel: [76, 73, 69, 0, 73, 76, 79, 0] },      // A7
      { bass: [50, 45], chord: [57, 60, 62, 65], mel: [77, 0, 74, 0, 72, 74, 76, 0] },       // Dm7
      { bass: [43, 50], chord: [55, 59, 62, 69], mel: [74, 0, 71, 0, 67, 0, 0, 0] },         // G9
      // B 파트 (9~16마디): 밝고 리듬감 있는 콤보 브릿지
      { bass: [41, 48], chord: [57, 60, 64, 65], mel: [77, 0, 81, 79, 77, 0, 76, 0] },       // Fmaj7
      { bass: [43, 50], chord: [55, 59, 62, 65], mel: [74, 0, 77, 76, 74, 0, 71, 0] },       // G7
      { bass: [40, 47], chord: [55, 59, 62, 64], mel: [72, 0, 76, 79, 76, 0, 74, 0] },       // Em7
      { bass: [45, 52], chord: [57, 60, 64, 67], mel: [72, 0, 69, 72, 76, 0, 0, 0] },        // Am7
      { bass: [50, 45], chord: [57, 60, 62, 65], mel: [74, 76, 77, 0, 76, 74, 72, 0] },      // Dm7
      { bass: [43, 50], chord: [55, 59, 62, 65], mel: [71, 74, 79, 0, 76, 74, 71, 0] },      // G7
      { bass: [48, 43], chord: [60, 64, 67, 71], mel: [72, 0, 76, 79, 84, 0, 79, 0] },       // Cmaj7
      { bass: [43, 50], chord: [55, 60, 62, 65], mel: [74, 0, 72, 0, 71, 0, 0, 0] }          // G7sus4
    ]
  };

  const TRACKS = {
    welcome: WELCOME_TRACK,
    cafe: CAFE_TRACK,
    puzzle: PUZZLE_TRACK
  };

  const AudioFX = {
    ctx: null,
    muted: false,

    // BGM 엔진 상태
    bgmEnabled: true,
    bgmVolume: 0.55,
    bgmTrackId: 'welcome',
    bgmRunning: false,
    bgmPausedByVisibility: false,
    bgmUnlocked: false,
    bgmAutoplayBlocked: false,
    bgmBus: null,
    bgmMasterGain: null,
    bgmNoiseBuf: null,
    bgmTimer: null,
    bgmTempoMul: 1,
    bgmNextStepTime: 0,
    bgmStepIndex: 0,
    _bgmListeners: [],

    onBgmStateChange(fn) {
      if (typeof fn === 'function') this._bgmListeners.push(fn);
    },

    _notifyBgmChange() {
      const snap = this.getBgmState();
      this._bgmListeners.forEach((fn) => {
        try {
          fn(snap);
        } catch {
          // ignore
        }
      });
    },

    setMuted(flag) {
      this.muted = Boolean(flag);
      this._syncBgmGain();
      if (this.muted) {
        this._stopBgmLoopOnly();
      } else if (this.bgmEnabled && this.bgmUnlocked && !this.bgmPausedByVisibility) {
        this._startBgmLoop();
      }
      this._notifyBgmChange();
    },

    setBgmEnabled(flag) {
      this.bgmEnabled = Boolean(flag);
      this._syncBgmGain();
      if (!this.bgmEnabled) {
        this._stopBgmLoopOnly();
      } else if (!this.muted && this.bgmUnlocked && !this.bgmPausedByVisibility) {
        this._startBgmLoop();
      }
      this._notifyBgmChange();
    },

    setBgmVolume(vol) {
      const v = Math.max(0, Math.min(1, Number(vol)));
      if (!Number.isFinite(v)) return;
      this.bgmVolume = v;
      this._syncBgmGain();
      this._notifyBgmChange();
    },

    getBgmState() {
      const tr = TRACKS[this.bgmTrackId] || WELCOME_TRACK;
      const ctxRunning = Boolean(this.ctx && this.ctx.state === 'running');
      const playing = Boolean(this.bgmRunning && ctxRunning && !this.muted && this.bgmEnabled && !this.bgmPausedByVisibility);
      return {
        enabled: this.bgmEnabled,
        muted: this.muted,
        volume: this.bgmVolume,
        trackId: tr.id,
        trackTitle: tr.title,
        playing,
        needsGesture: Boolean(this.bgmEnabled && !this.muted && !playing && (this.bgmAutoplayBlocked || !this.bgmUnlocked))
      };
    },

    ensure(forBgm = false) {
      if (this.muted) return null;
      if (forBgm && !this.bgmEnabled) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().then(() => {
          if (this.ctx && this.ctx.state === 'running') {
            this.bgmAutoplayBlocked = false;
            this.bgmUnlocked = true;
            this._notifyBgmChange();
          }
        }).catch(() => {});
      }
      return this.ctx;
    },

    // 오프닝 진입 직후 자동재생 시도 (브라우저가 허용하면 즉시 웰컴 음악 시작, 차단 시 첫 터치 대기 상태 알림)
    tryAutoplayBgm(trackId = 'welcome') {
      if (trackId && TRACKS[trackId]) {
        this.bgmTrackId = trackId;
      }
      if (this.muted || !this.bgmEnabled || this.bgmPausedByVisibility) {
        this._notifyBgmChange();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!this.ctx) {
        try {
          this.ctx = new AC();
        } catch {
          this.bgmAutoplayBlocked = true;
          this._notifyBgmChange();
          return;
        }
      }
      const startIfRunning = () => {
        if (!this.ctx || this.muted || !this.bgmEnabled || this.bgmPausedByVisibility) return;
        if (this.ctx.state === 'running') {
          this.bgmUnlocked = true;
          this.bgmAutoplayBlocked = false;
          this._ensureBgmGraph(this.ctx);
          this._startBgmLoop();
          this._notifyBgmChange();
        } else {
          this.bgmAutoplayBlocked = true;
          this._notifyBgmChange();
        }
      };

      if (this.ctx.state === 'running') {
        startIfRunning();
      } else {
        this.bgmAutoplayBlocked = true;
        this._notifyBgmChange();
        this.ctx.resume().then(startIfRunning).catch(() => {
          this.bgmAutoplayBlocked = true;
          this._notifyBgmChange();
        });
      }
    },

    // 첫 사용자 터치/클릭 시 오디오 컨텍스트 잠금 해제 + BGM 자연 시작
    unlockAndStartBgm(trackId = null) {
      if (trackId && TRACKS[trackId]) {
        this.bgmTrackId = trackId;
      }
      this.bgmUnlocked = true;
      this.bgmAutoplayBlocked = false;
      if (this.muted || !this.bgmEnabled || this.bgmPausedByVisibility) {
        this._notifyBgmChange();
        return;
      }
      const ctx = this.ensure(true);
      if (!ctx) return;
      this._ensureBgmGraph(ctx);
      if (!this.bgmRunning) {
        this._startBgmLoop();
      } else {
        this._syncBgmGain();
      }
      this._notifyBgmChange();
    },

    // 오프닝 <-> 카페 <-> 사천성 퍼즐 화면 전환 시 부드럽게 트랙 전환
    setBgmTrack(trackId) {
      if (!TRACKS[trackId]) return;
      if (this.bgmTrackId === trackId) {
        if (this.bgmUnlocked && this.bgmEnabled && !this.muted && !this.bgmPausedByVisibility && !this.bgmRunning) {
          this._startBgmLoop();
        }
        this._notifyBgmChange();
        return;
      }
      this.bgmTrackId = trackId;
      if (!this.bgmRunning || !this.ctx || !this.bgmMasterGain) {
        this.bgmStepIndex = 0;
        this._notifyBgmChange();
        return;
      }
      // 짧은 크로스페이드 느낌으로 다음 마디부터 새 트랙 자연 전환
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const targetGain = this._calcEffectiveBgmGain();
      try {
        this.bgmMasterGain.gain.cancelScheduledValues(now);
        this.bgmMasterGain.gain.setValueAtTime(this.bgmMasterGain.gain.value, now);
        this.bgmMasterGain.gain.linearRampToValueAtTime(0.001, now + 0.22);
        this.bgmMasterGain.gain.linearRampToValueAtTime(targetGain, now + 0.65);
      } catch {
        // ignore
      }
      this.bgmStepIndex = 0;
      this.bgmNextStepTime = now + 0.24;
      this._notifyBgmChange();
    },

    pauseBgmForVisibility() {
      this.bgmPausedByVisibility = true;
      this._syncBgmGain();
      this._stopBgmLoopOnly();
    },

    resumeBgmFromVisibility() {
      this.bgmPausedByVisibility = false;
      if (this.bgmUnlocked && this.bgmEnabled && !this.muted) {
        const ctx = this.ensure(true);
        if (ctx) {
          this._ensureBgmGraph(ctx);
          this._startBgmLoop();
        }
      }
    },

    _calcEffectiveBgmGain() {
      if (this.muted || !this.bgmEnabled || this.bgmPausedByVisibility) return 0.0001;
      // 효과음을 가리지 않는 포근한 배경 음량 커브 (최대 0.34)
      return Math.max(0.0001, Math.pow(this.bgmVolume, 1.25) * 0.34);
    },

    _syncBgmGain() {
      if (!this.ctx || !this.bgmMasterGain) return;
      const now = this.ctx.currentTime;
      const target = this._calcEffectiveBgmGain();
      try {
        this.bgmMasterGain.gain.cancelScheduledValues(now);
        this.bgmMasterGain.gain.setValueAtTime(Math.max(0.0001, this.bgmMasterGain.gain.value), now);
        this.bgmMasterGain.gain.linearRampToValueAtTime(target, now + (target > 0.001 ? 0.35 : 0.18));
      } catch {
        // ignore
      }
    },

    _ensureBgmGraph(ctx) {
      if (this.bgmBus && this.bgmMasterGain) return;

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);

      // 전체 BGM에 따뜻한 아날로그 LP 톤 필터 적용
      const warmLP = ctx.createBiquadFilter();
      warmLP.type = 'lowpass';
      warmLP.frequency.setValueAtTime(2800, ctx.currentTime);
      warmLP.Q.setValueAtTime(0.6, ctx.currentTime);

      // 아늑한 카페 공간감용 소프트 에코 딜레이 버스
      const dryGain = ctx.createGain();
      dryGain.gain.setValueAtTime(0.84, ctx.currentTime);

      const delay = ctx.createDelay(0.6);
      delay.delayTime.setValueAtTime(0.28, ctx.currentTime);

      const delayLP = ctx.createBiquadFilter();
      delayLP.type = 'lowpass';
      delayLP.frequency.setValueAtTime(1450, ctx.currentTime);

      const fbGain = ctx.createGain();
      fbGain.gain.setValueAtTime(0.24, ctx.currentTime);

      const wetGain = ctx.createGain();
      wetGain.gain.setValueAtTime(0.22, ctx.currentTime);

      warmLP.connect(dryGain);
      dryGain.connect(masterGain);

      warmLP.connect(delay);
      delay.connect(delayLP);
      delayLP.connect(fbGain);
      fbGain.connect(delay);
      delayLP.connect(wetGain);
      wetGain.connect(masterGain);

      masterGain.connect(ctx.destination);

      // 부드러운 브러시 셰이커용 캐시 화이트 노이즈 버퍼 (0.12초)
      const len = Math.floor(ctx.sampleRate * 0.12);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.45));
      }

      this.bgmBus = warmLP;
      this.bgmMasterGain = masterGain;
      this.bgmNoiseBuf = buf;
    },

    _startBgmLoop() {
      const ctx = this.ensure(true);
      if (!ctx) return;
      this._ensureBgmGraph(ctx);

      if (this.bgmRunning && this.bgmTimer) {
        this._syncBgmGain();
        return;
      }

      this.bgmRunning = true;
      this.bgmNextStepTime = ctx.currentTime + 0.08;
      this._syncBgmGain();

      // 100ms 주기로 0.28초 앞까지 노트를 정밀 예약(지터 0%)
      this.bgmTimer = setInterval(() => {
        if (!this.bgmRunning || this.muted || !this.bgmEnabled || this.bgmPausedByVisibility) {
          return;
        }
        if (!this.ctx || this.ctx.state !== 'running') return;
        const horizon = this.ctx.currentTime + 0.28;
        let guard = 0;
        while (this.bgmNextStepTime < horizon && guard < 12) {
          this._scheduleBgmStep(this.bgmNextStepTime, this.bgmStepIndex);
          const tr = TRACKS[this.bgmTrackId] || CAFE_TRACK;
          const eighthDur = 60 / (tr.bpm * (this.bgmTempoMul || 1)) / 2;
          this.bgmNextStepTime += eighthDur;
          this.bgmStepIndex = (this.bgmStepIndex + 1) % (tr.bars.length * 8);
          guard++;
        }
      }, 95);
    },

    _stopBgmLoopOnly() {
      this.bgmRunning = false;
      if (this.bgmTimer) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
    },

    _scheduleBgmStep(baseTime, totalStep) {
      const ctx = this.ctx;
      const bus = this.bgmBus;
      if (!ctx || !bus) return;

      const tr = TRACKS[this.bgmTrackId] || CAFE_TRACK;
      const barIdx = Math.floor(totalStep / 8) % tr.bars.length;
      const stepInBar = totalStep % 8; // 0..7 (8분음표)
      const bar = tr.bars[barIdx];
      const eighth = 60 / (tr.bpm * (this.bgmTempoMul || 1)) / 2;
      const swingOffset = stepInBar % 2 === 1 ? tr.swing : 0;
      const t = baseTime + swingOffset;

      // 0) 오프닝 웰컴 전용: 포근한 웰컴 오르골 + 하프 아르페지오 + 카페 종소리
      if (tr.id === 'welcome') {
        // 부드러운 왈츠 느낌 베이스 (0, 4)
        if (stepInBar === 0) this._playBass(ctx, bus, midiToFreq(bar.bass[0]), t, eighth * 3.4, 0.2);
        else if (stepInBar === 4) this._playBass(ctx, bus, midiToFreq(bar.bass[1]), t, eighth * 2.8, 0.16);

        // 포근한 로즈 코드 쿠션 (0, 4)
        if (stepInBar === 0 || stepInBar === 4) {
          const chordDur = stepInBar === 0 ? eighth * 3.2 : eighth * 2.6;
          const chordVel = stepInBar === 0 ? 0.08 : 0.056;
          this._playRhodesChord(ctx, bus, bar.chord.map(midiToFreq), t, chordDur, chordVel);
        }

        // 어쿠스틱 하프/기타 반짝이는 아르페지오 (모든 8분음표에 부드럽게 흐름)
        const arpIdx = stepInBar % bar.chord.length;
        const arpMidi = bar.chord[arpIdx] + (stepInBar >= 4 ? 12 : 0);
        this._playAcousticArp(ctx, bus, midiToFreq(arpMidi), t, eighth * 1.9, stepInBar % 2 === 0 ? 0.048 : 0.036);

        // 반짝이는 오르골/첼레스타 웰컴 멜로디
        const melNote = bar.mel[stepInBar];
        if (melNote && melNote > 0) {
          const isStrong = stepInBar === 0 || stepInBar === 4;
          this._playCelestaBell(ctx, bus, midiToFreq(melNote), t, eighth * 2.8, isStrong ? 0.145 : 0.115);
        }

        // 1마디, 9마디 시작 시 카페 문 열리는 반짝임 차임벨
        if (bar.chime && stepInBar === 0) {
          this._playWelcomeChime(ctx, bus, t);
        }

        // 아주 잔잔한 깃털 브러시 셰이커 (2, 6)
        if (stepInBar === 2 || stepInBar === 6) {
          this._playBrush(ctx, bus, t, 0.018);
        }
        return;
      }

      // 1) 업라이트 우드 베이스 (보사노바: 0, 3, 4 / 스윙: 0, 4, 6)
      if (tr.id === 'cafe') {
        if (stepInBar === 0) this._playBass(ctx, bus, midiToFreq(bar.bass[0]), t, eighth * 2.6, 0.24);
        else if (stepInBar === 3) this._playBass(ctx, bus, midiToFreq(bar.bass[1]), t, eighth * 1.1, 0.16);
        else if (stepInBar === 4) this._playBass(ctx, bus, midiToFreq(bar.bass[1]), t, eighth * 2.6, 0.21);
      } else {
        if (stepInBar === 0) this._playBass(ctx, bus, midiToFreq(bar.bass[0]), t, eighth * 1.9, 0.22);
        else if (stepInBar === 4) this._playBass(ctx, bus, midiToFreq(bar.bass[1]), t, eighth * 1.8, 0.20);
        else if (stepInBar === 6) this._playBass(ctx, bus, midiToFreq(bar.bass[0] + 7), t, eighth * 1.2, 0.14);
      }

      // 2) 따뜻한 로즈(Rhodes) 일렉트릭 피아노 코드 컴핑
      const chordSteps = tr.id === 'cafe' ? [0, 3, 6] : [0, 2, 5];
      if (chordSteps.includes(stepInBar)) {
        const chordDur = stepInBar === 0 ? eighth * 2.4 : eighth * 1.7;
        const chordVel = stepInBar === 0 ? 0.085 : 0.062;
        this._playRhodesChord(ctx, bus, bar.chord.map(midiToFreq), t, chordDur, chordVel);
      }

      // 3) 멜로디 (카페: 포근한 칼림바·나일론 / 퍼즐: 톡톡 튀는 우드 마림바)
      const melNote = bar.mel[stepInBar];
      if (melNote && melNote > 0) {
        const isStrong = stepInBar === 0 || stepInBar === 4;
        const melDur = tr.id === 'cafe' ? eighth * 2.2 : eighth * 1.45;
        const melVel = (isStrong ? 0.135 : 0.105) * (tr.id === 'cafe' ? 1.0 : 0.96);
        this._playMelodyNote(ctx, bus, midiToFreq(melNote), t, melDur, melVel, tr.id);
      }

      // 4) 깃털처럼 가벼운 브러시 셰이커 & 우드 림 클라베 리듬
      if (tr.id === 'cafe') {
        this._playBrush(ctx, bus, t, stepInBar % 2 === 0 ? 0.036 : 0.02);
        if (stepInBar === 0 || stepInBar === 3 || stepInBar === 6) {
          this._playWoodRim(ctx, bus, t, stepInBar === 0 ? 0.032 : 0.024);
        }
      } else {
        if (stepInBar % 2 === 0 || stepInBar === 7) {
          this._playBrush(ctx, bus, t, stepInBar === 2 || stepInBar === 6 ? 0.042 : 0.022);
        }
        if (stepInBar === 2 || stepInBar === 6) {
          this._playWoodRim(ctx, bus, t, 0.03);
        }
      }
    },

    _playRhodesChord(ctx, dest, freqs, t, dur, vel) {
      const perVoice = vel / Math.max(1, Math.sqrt(freqs.length));
      freqs.forEach((f, idx) => {
        const start = t + idx * 0.011; // 손으로 살며시 굴려 치는 아르페지오 질감
        const osc = ctx.createOscillator();
        const tine = ctx.createOscillator();
        const g = ctx.createGain();
        const tg = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, start);
        tine.type = 'triangle';
        tine.frequency.setValueAtTime(f * 2, start);

        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(perVoice, start + 0.022);
        g.gain.exponentialRampToValueAtTime(perVoice * 0.52, start + dur * 0.45);
        g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        tg.gain.setValueAtTime(0.0001, start);
        tg.gain.linearRampToValueAtTime(perVoice * 0.22, start + 0.012);
        tg.gain.exponentialRampToValueAtTime(0.0001, start + Math.min(0.18, dur * 0.35));

        osc.connect(g);
        tine.connect(tg);
        tg.connect(g);
        g.connect(dest);

        osc.start(start);
        tine.start(start);
        osc.stop(start + dur + 0.03);
        tine.stop(start + Math.min(0.22, dur + 0.03));
      });
    },

    _playMelodyNote(ctx, dest, freq, t, dur, vel, style) {
      const osc = ctx.createOscillator();
      const over = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      const og = ctx.createGain();

      osc.type = style === 'cafe' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);

      over.type = 'sine';
      over.frequency.setValueAtTime(freq * (style === 'cafe' ? 2 : 3), t);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(style === 'cafe' ? 1850 : 2300, t);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vel, t + 0.014);
      g.gain.exponentialRampToValueAtTime(vel * 0.42, t + dur * 0.45);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      og.gain.setValueAtTime(0.0001, t);
      og.gain.linearRampToValueAtTime(vel * (style === 'cafe' ? 0.16 : 0.22), t + 0.008);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);

      osc.connect(lp);
      over.connect(og);
      og.connect(lp);
      lp.connect(g);
      g.connect(dest);

      osc.start(t);
      over.start(t);
      osc.stop(t + dur + 0.03);
      over.stop(t + 0.14);
    },

    _playBass(ctx, dest, freq, t, dur, vel) {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, t);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vel, t + 0.018);
      g.gain.exponentialRampToValueAtTime(vel * 0.55, t + dur * 0.45);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(lp);
      lp.connect(g);
      g.connect(dest);

      osc.start(t);
      osc.stop(t + dur + 0.03);
    },

    _playBrush(ctx, dest, t, vel) {
      if (!this.bgmNoiseBuf) return;
      const src = ctx.createBufferSource();
      src.buffer = this.bgmNoiseBuf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(6200, t);
      bp.Q.setValueAtTime(2.0, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vel, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);

      src.connect(bp);
      bp.connect(g);
      g.connect(dest);

      src.start(t);
      src.stop(t + 0.09);
    },

    _playWoodRim(ctx, dest, t, vel) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(840, t);
      osc.frequency.exponentialRampToValueAtTime(520, t + 0.025);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vel, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);

      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.04);
    },

    // 오프닝 웰컴 전용: 맑고 영롱한 오르골/첼레스타 멜로디 신스
    _playCelestaBell(ctx, dest, freq, t, dur, vel) {
      const osc = ctx.createOscillator();
      const harm2 = ctx.createOscillator();
      const harm4 = ctx.createOscillator();
      const g = ctx.createGain();
      const g2 = ctx.createGain();
      const g4 = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      harm2.type = 'sine';
      harm2.frequency.setValueAtTime(freq * 2, t);

      harm4.type = 'triangle';
      harm4.frequency.setValueAtTime(freq * 4, t);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vel, t + 0.008);
      g.gain.exponentialRampToValueAtTime(vel * 0.36, t + dur * 0.38);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      g2.gain.setValueAtTime(0.0001, t);
      g2.gain.linearRampToValueAtTime(vel * 0.24, t + 0.005);
      g2.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.26, dur * 0.5));

      g4.gain.setValueAtTime(0.0001, t);
      g4.gain.linearRampToValueAtTime(vel * 0.08, t + 0.003);
      g4.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);

      osc.connect(g);
      harm2.connect(g2);
      harm4.connect(g4);
      g2.connect(dest);
      g4.connect(dest);
      g.connect(dest);

      osc.start(t);
      harm2.start(t);
      harm4.start(t);
      osc.stop(t + dur + 0.04);
      harm2.stop(t + Math.min(0.3, dur + 0.04));
      harm4.stop(t + 0.11);
    },

    // 오프닝 웰컴 전용: 부드럽게 흐르는 어쿠스틱 하프/나일론 아르페지오
    _playAcousticArp(ctx, dest, freq, t, dur, vel) {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2100, t);
      lp.frequency.exponentialRampToValueAtTime(920, t + dur);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vel, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(lp);
      lp.connect(g);
      g.connect(dest);

      osc.start(t);
      osc.stop(t + dur + 0.03);
    },

    // 오프닝 웰컴 전용: 카페 환영 풍경(윈드차임) 반짝임
    _playWelcomeChime(ctx, dest, t) {
      const sparkle = [79, 83, 86, 91]; // G5, B5, D6, G6
      sparkle.forEach((m, i) => {
        const st = t + i * 0.075;
        this._playCelestaBell(ctx, dest, midiToFreq(m), st, 0.45, 0.045);
      });
    },

    // ==================== 기존 효과음 (SFX) ====================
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

    // 짝맞추기 성공 시 콤보별 피치 단계 상승 (펜타토닉 계단식: 콤보가 쌓일수록 한 음씩 위로, 최대 2옥타브)
    match(combo = 1) {
      const PENTA = [0, 2, 4, 7, 9];
      const step = Math.max(0, Math.min(combo - 1, 14));
      const semis = PENTA[step % 5] + 12 * Math.floor(step / 5);
      const root = 523.25 * Math.pow(2, semis / 12);
      this.tone(root, 0.13, 'sine', 0.09, 0);
      this.tone(root * 1.25, 0.16, 'triangle', 0.08, 0.045);
      if (combo >= 3) {
        this.tone(root * 1.5, 0.2, 'sine', 0.07, 0.09);
      }
      if (combo >= 6) {
        // 높은 콤보에서는 반짝이는 별빛 옥타브 음이 한 겹 더 얹힘
        this.tone(root * 2, 0.22, 'sine', 0.05, 0.12);
      }
    },

    // 피버 타임 BGM 템포 가속 (1.0 = 원래 속도)
    setFeverTempo(on) {
      this.bgmTempoMul = on ? 1.28 : 1;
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
    },

    // 오프닝에서 매장 문 열 때 울리는 따뜻한 카페 문종 소리 (딸랑~)
    doorBell() {
      this.tone(987.77, 0.24, 'sine', 0.08, 0);        // B5
      this.tone(1318.51, 0.32, 'sine', 0.085, 0.075);  // E6
      this.tone(1567.98, 0.42, 'triangle', 0.06, 0.15);// G6
    }
  };

  global.CBAudio = AudioFX;
})(window);
