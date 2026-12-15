// ============================================================================
// js/seasonTheme.js — 외부 통신 없는 초경량 월(Month) 기반 사계절 자동 테마 엔진
//  - 클라이언트 로컬 날짜(new Date().getMonth() + 1)만으로 4계절 자동 판별
//  - 봄(3~5월)   : 진안 벚꽃 시즌 · 파스텔 핑크 + 벚꽃잎 · [진안벚꽃길] 점수 1.5배
//  - 여름(6~8월) : 운일암반일암 & 용담호 시즌 · 에메랄드 블루 + 물방울 · [운일암반일암·용담호] 피버 2배 충전
//  - 가을(9~11월): 마이산 단풍 & 홍삼축제 시즌 · 단풍 황금 톤 + 단풍잎 · [진안홍삼·마이산] 콤보 점수 1.5배
//  - 겨울(12~2월): 마이산 설경 & 고원 로스팅 시즌 · 아이보리 윈터 블루 + 눈송이 · [마령고구마·정천곶감] 시간 +3초
//  - 초경량 성능: 동시 파티클 최대 10~12개 이하, DPR 1.5 캡, 비활성 탭 자동 일시정지, 저사양용 '끄기(off)' 지원
// ============================================================================

(function (global) {
  'use strict';

  const STORAGE_KEY = 'coffeebrew_season_preview_v1';
  const VALID_MODES = ['auto', 'spring', 'summer', 'autumn', 'winter', 'off'];

  const SEASONS = {
    spring: {
      id: 'spring',
      name: '봄',
      title: '진안 벚꽃 시즌',
      monthsLabel: '3~5월',
      icon: '🌸',
      bonusTileIds: ['jinan_cherry'],
      bonusTileNames: ['진안벚꽃길'],
      buffType: 'score_1_5x',
      buffShort: '점수 1.5배',
      popupText: '🌸 점수 x1.5!',
      fxGlyphs: ['🌸', '💮', '✨'],
      bannerText: '🌸 봄 시즌 버프: [진안벚꽃길] 맞추면 점수 1.5배!',
      palette: {
        appBgTop: '#fff4f8',
        appBgBottom: '#fde8f0',
        boardInner: '#fff8fb',
        boardOuter: '#f9dce8',
        boardBorder: '#b85d79',
        infoCardBg: '#fff7fa',
        pillBg: 'linear-gradient(90deg, #ffe3ee 0%, #ffd6e7 100%)',
        pillBorder: '#e6739f',
        pillInk: '#6b1d3f',
        tileGlow: 'rgba(236, 114, 164, 0.55)'
      }
    },
    summer: {
      id: 'summer',
      name: '여름',
      title: '운일암반일암 & 용담호 시즌',
      monthsLabel: '6~8월',
      icon: '🌊',
      bonusTileIds: ['unilam', 'yongdam'],
      bonusTileNames: ['운일암반일암', '용담호'],
      buffType: 'fever_2x',
      buffShort: '피버 2배 충전',
      popupText: '💧 피버 x2 충전!',
      fxGlyphs: ['💧', '🫧', '✨'],
      bannerText: '🌊 여름 시즌 버프: [운일암반일암 · 용담호] 맞추면 피버 2배 충전!',
      palette: {
        appBgTop: '#effcf9',
        appBgBottom: '#dff5f8',
        boardInner: '#f3fdfb',
        boardOuter: '#cdeef2',
        boardBorder: '#2d7d8a',
        infoCardBg: '#f2fbfd',
        pillBg: 'linear-gradient(90deg, #d8f8f3 0%, #cdeeff 100%)',
        pillBorder: '#2a9d8f',
        pillInk: '#0f4c5c',
        tileGlow: 'rgba(42, 157, 143, 0.52)'
      }
    },
    autumn: {
      id: 'autumn',
      name: '가을',
      title: '마이산 단풍 & 홍삼축제 시즌',
      monthsLabel: '9~11월',
      icon: '🍁',
      bonusTileIds: ['hongsam', 'maisan'],
      bonusTileNames: ['진안홍삼', '마이산'],
      buffType: 'combo_1_5x',
      buffShort: '콤보 점수 1.5배',
      popupText: '🍁 콤보 x1.5!',
      fxGlyphs: ['🍁', '🍂', '✨'],
      bannerText: '🍁 가을 시즌 버프: [진안홍삼 · 마이산] 맞추면 콤보 점수 1.5배!',
      palette: {
        appBgTop: '#fff7eb',
        appBgBottom: '#f8e4c8',
        boardInner: '#fff9ef',
        boardOuter: '#f3d9b1',
        boardBorder: '#9c4a1a',
        infoCardBg: '#fff8ec',
        pillBg: 'linear-gradient(90deg, #ffe8cc 0%, #ffd8a8 100%)',
        pillBorder: '#d96b27',
        pillInk: '#692705',
        tileGlow: 'rgba(217, 107, 39, 0.52)'
      }
    },
    winter: {
      id: 'winter',
      name: '겨울',
      title: '마이산 설경 & 고원 로스팅 시즌',
      monthsLabel: '12~2월',
      icon: '❄️',
      bonusTileIds: ['croissant', 'gotgam'],
      bonusTileNames: ['마령고구마', '정천곶감'],
      buffType: 'time_plus_3',
      buffShort: '시간 +3초',
      popupText: '❄️ +3초!',
      fxGlyphs: ['❄️', '⛄', '✨'],
      bannerText: '❄️ 겨울 시즌 버프: [마령고구마 · 정천곶감] 맞추면 시간 +3초!',
      palette: {
        appBgTop: '#f5f9ff',
        appBgBottom: '#e6effa',
        boardInner: '#fbfdff',
        boardOuter: '#dce8f7',
        boardBorder: '#476a92',
        infoCardBg: '#f6faff',
        pillBg: 'linear-gradient(90deg, #e7f2ff 0%, #dbeafe 100%)',
        pillBorder: '#4dabf7',
        pillInk: '#183b66',
        tileGlow: 'rgba(77, 171, 247, 0.55)'
      }
    }
  };

  // 외부 API 호출 없이 클라이언트 로컬 날짜(new Date().getMonth() + 1)로 현재 월(1~12) 판별
  function getKstMonth(nowMs = Date.now()) {
    return new Date(nowMs).getMonth() + 1;
  }

  function detectSeasonIdByMonth(month) {
    const m = Number(month) || getKstMonth();
    if (m >= 3 && m <= 5) return 'spring';
    if (m >= 6 && m <= 8) return 'summer';
    if (m >= 9 && m <= 11) return 'autumn';
    return 'winter';
  }

  let previewMode = 'auto';
  let canvasEl = null;
  let ctx = null;
  let dpr = 1;
  let viewW = 0;
  let viewH = 0;
  let particles = [];
  let activeParticleSeason = '';
  let rafId = 0;
  let lastTs = 0;
  let paused = false;
  const listeners = [];

  function loadPreviewMode() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && VALID_MODES.includes(saved)) {
        previewMode = saved;
      }
    } catch {
      previewMode = 'auto';
    }
  }

  function savePreviewMode(mode) {
    try {
      if (mode === 'auto') localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // ignore storage quota errors
    }
  }

  function getAutoSeasonId() {
    return detectSeasonIdByMonth(getKstMonth());
  }

  function getActiveSeasonId() {
    if (previewMode === 'off') return getAutoSeasonId();
    return previewMode !== 'auto' && SEASONS[previewMode] ? previewMode : getAutoSeasonId();
  }

  function isEffectsOff() {
    return previewMode === 'off';
  }

  function getActiveSeason() {
    const id = getActiveSeasonId();
    const base = SEASONS[id] || SEASONS.winter;
    const autoId = getAutoSeasonId();
    const kstMonth = getKstMonth();
    return {
      ...base,
      previewMode,
      isPreview: previewMode !== 'auto' && previewMode !== 'off',
      effectsOff: previewMode === 'off',
      autoSeasonId: autoId,
      autoSeasonName: (SEASONS[autoId] || SEASONS.winter).name,
      kstMonth
    };
  }

  function isSeasonBonusTile(tileId) {
    if (!tileId) return false;
    const s = SEASONS[getActiveSeasonId()];
    return Boolean(s && s.bonusTileIds.includes(tileId));
  }

  function applyThemeCss() {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const body = document.body;
    if (isEffectsOff()) {
      if (body) body.removeAttribute('data-season');
      if (root) root.removeAttribute('data-season');
      if (canvasEl) {
        canvasEl.style.display = 'none';
        if (ctx) ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
      }
      return;
    }
    if (canvasEl) canvasEl.style.display = '';
    const s = SEASONS[getActiveSeasonId()] || SEASONS.winter;
    if (body) {
      body.setAttribute('data-season', s.id);
    }
    if (root) {
      root.setAttribute('data-season', s.id);
      const p = s.palette;
      root.style.setProperty('--season-app-bg-top', p.appBgTop);
      root.style.setProperty('--season-app-bg-bottom', p.appBgBottom);
      root.style.setProperty('--season-board-inner', p.boardInner);
      root.style.setProperty('--season-board-outer', p.boardOuter);
      root.style.setProperty('--season-board-border', p.boardBorder);
      root.style.setProperty('--season-info-card-bg', p.infoCardBg);
      root.style.setProperty('--season-pill-bg', p.pillBg);
      root.style.setProperty('--season-pill-border', p.pillBorder);
      root.style.setProperty('--season-pill-ink', p.pillInk);
      root.style.setProperty('--season-tile-glow', p.tileGlow);
    }
  }

  // ==================== 초경량 사계절 포인트 파티클 엔진 (동시 최대 10~12개 이하) ====================
  function getMaxParticleCount() {
    if (isEffectsOff()) return 0;
    const w = typeof window !== 'undefined' ? window.innerWidth || 390 : 390;
    return w <= 480 ? 10 : 12;
  }

  function resizeCanvas() {
    if (!canvasEl || typeof window === 'undefined') return;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(1, window.innerWidth || 390);
    const h = Math.max(1, window.innerHeight || 780);
    viewW = w;
    viewH = h;
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (canvasEl.width !== targetW || canvasEl.height !== targetH) {
      canvasEl.width = targetW;
      canvasEl.height = targetH;
      canvasEl.style.width = `${w}px`;
      canvasEl.style.height = `${h}px`;
    }
  }

  function createParticle(seasonId, randomY = false) {
    const w = Math.max(320, viewW);
    const h = Math.max(480, viewH);
    const x = Math.random() * w;
    const y = randomY ? Math.random() * h : -20 - Math.random() * 40;

    if (seasonId === 'spring') {
      return {
        x,
        y,
        size: 6.5 + Math.random() * 5,
        vy: 26 + Math.random() * 22,
        vx: 10 + Math.random() * 16,
        swayAmp: 14 + Math.random() * 16,
        swaySpeed: 1.1 + Math.random() * 1.1,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 1.8,
        alpha: 0.62 + Math.random() * 0.28,
        tint: Math.random() < 0.5 ? '#ffb3c9' : '#ffc8dd'
      };
    }
    if (seasonId === 'summer') {
      // 여름 물방울·청량 기포: 아래에서 위로 떠오르거나 반짝이며 유영
      const rising = Math.random() < 0.65;
      return {
        x,
        y: randomY ? Math.random() * h : (rising ? h + 16 + Math.random() * 30 : -16),
        size: 3.5 + Math.random() * 5.5,
        vy: rising ? -(18 + Math.random() * 20) : (18 + Math.random() * 16),
        vx: (Math.random() - 0.5) * 10,
        swayAmp: 8 + Math.random() * 12,
        swaySpeed: 1.3 + Math.random() * 1.2,
        phase: Math.random() * Math.PI * 2,
        rot: 0,
        vRot: 0,
        alpha: 0.42 + Math.random() * 0.34,
        rising,
        tint: Math.random() < 0.5 ? '#48cae4' : '#63e6be'
      };
    }
    if (seasonId === 'autumn') {
      const palette = ['#e8590c', '#f08c00', '#d9480f', '#e67700'];
      return {
        x,
        y,
        size: 7 + Math.random() * 5.5,
        vy: 28 + Math.random() * 24,
        vx: 12 + Math.random() * 18,
        swayAmp: 18 + Math.random() * 18,
        swaySpeed: 1.0 + Math.random() * 1.0,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 2.1,
        alpha: 0.65 + Math.random() * 0.26,
        tint: palette[Math.floor(Math.random() * palette.length)]
      };
    }
    // winter (기본)
    return {
      x,
      y,
      size: 3.2 + Math.random() * 4.6,
      vy: 20 + Math.random() * 22,
      vx: (Math.random() - 0.5) * 10,
      swayAmp: 10 + Math.random() * 12,
      swaySpeed: 0.9 + Math.random() * 0.9,
      phase: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.9,
      alpha: 0.58 + Math.random() * 0.34,
      crystal: Math.random() < 0.42,
      tint: '#ffffff'
    };
  }

  function rebuildParticles(seasonId) {
    activeParticleSeason = seasonId;
    const count = getMaxParticleCount();
    particles = [];
    for (let i = 0; i < count; i++) {
      particles.push(createParticle(seasonId, true));
    }
  }

  function drawCherryPetal(c, p) {
    c.save();
    c.translate(p.x, p.y);
    c.rotate(p.rot);
    c.globalAlpha = p.alpha;
    c.fillStyle = p.tint;
    const s = p.size;
    c.beginPath();
    c.moveTo(0, s);
    c.bezierCurveTo(-s * 0.95, s * 0.35, -s * 0.85, -s * 0.85, -s * 0.22, -s);
    c.lineTo(0, -s * 0.58);
    c.lineTo(s * 0.22, -s);
    c.bezierCurveTo(s * 0.85, -s * 0.85, s * 0.95, s * 0.35, 0, s);
    c.closePath();
    c.fill();
    c.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    c.lineWidth = 0.8;
    c.stroke();
    c.restore();
  }

  function drawWaterBubble(c, p, pulse) {
    c.save();
    c.translate(p.x, p.y);
    c.globalAlpha = p.alpha * (0.82 + 0.18 * pulse);
    const r = p.size;
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fillStyle = p.tint;
    c.fill();
    c.lineWidth = 1.1;
    c.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    c.stroke();
    // 하이라이트 물방울 반사광
    c.beginPath();
    c.arc(-r * 0.32, -r * 0.32, Math.max(1.1, r * 0.26), 0, Math.PI * 2);
    c.fillStyle = 'rgba(255, 255, 255, 0.92)';
    c.fill();
    c.restore();
  }

  function drawAutumnLeaf(c, p) {
    c.save();
    c.translate(p.x, p.y);
    c.rotate(p.rot);
    c.globalAlpha = p.alpha;
    c.fillStyle = p.tint;
    const s = p.size;
    // 단풍잎 5갈래 실루엣
    c.beginPath();
    c.moveTo(0, -s * 1.1);
    c.lineTo(s * 0.26, -s * 0.42);
    c.lineTo(s * 0.98, -s * 0.52);
    c.lineTo(s * 0.48, 0);
    c.lineTo(s * 0.85, s * 0.55);
    c.lineTo(s * 0.18, s * 0.42);
    c.lineTo(0, s * 0.95);
    c.lineTo(-s * 0.18, s * 0.42);
    c.lineTo(-s * 0.85, s * 0.55);
    c.lineTo(-s * 0.48, 0);
    c.lineTo(-s * 0.98, -s * 0.52);
    c.lineTo(-s * 0.26, -s * 0.42);
    c.closePath();
    c.fill();
    c.strokeStyle = 'rgba(120, 35, 5, 0.35)';
    c.lineWidth = 0.8;
    c.stroke();
    c.restore();
  }

  function drawWinterSnow(c, p) {
    c.save();
    c.translate(p.x, p.y);
    c.rotate(p.rot);
    c.globalAlpha = p.alpha;
    const r = p.size;
    if (p.crystal) {
      c.strokeStyle = '#ffffff';
      c.lineWidth = 1.35;
      c.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a = (Math.PI / 3) * i;
        const dx = Math.cos(a) * r * 1.35;
        const dy = Math.sin(a) * r * 1.35;
        c.beginPath();
        c.moveTo(-dx, -dy);
        c.lineTo(dx, dy);
        c.stroke();
      }
    } else {
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.fillStyle = '#ffffff';
      c.shadowColor = 'rgba(145, 195, 255, 0.8)';
      c.shadowBlur = 5;
      c.fill();
    }
    c.restore();
  }

  function tickFrame(ts) {
    if (paused || isEffectsOff() || (typeof document !== 'undefined' && document.hidden)) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(tickFrame);
    if (!canvasEl || !ctx) return;

    const dt = lastTs ? Math.min(0.05, Math.max(0.004, (ts - lastTs) / 1000)) : 0.016;
    lastTs = ts;

    const seasonId = getActiveSeasonId();
    if (activeParticleSeason !== seasonId || particles.length === 0) {
      rebuildParticles(seasonId);
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, viewW, viewH);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.phase += p.swaySpeed * dt;
      p.x += (p.vx + Math.sin(p.phase) * p.swayAmp) * dt;
      p.y += p.vy * dt;
      p.rot += p.vRot * dt;

      if (seasonId === 'summer' && p.rising) {
        if (p.y < -24) {
          Object.assign(p, createParticle(seasonId, false));
          p.y = viewH + 18;
        }
      } else if (p.y > viewH + 26) {
        Object.assign(p, createParticle(seasonId, false));
      }
      if (p.x > viewW + 24) p.x = -20;
      else if (p.x < -24) p.x = viewW + 20;

      if (seasonId === 'spring') drawCherryPetal(ctx, p);
      else if (seasonId === 'summer') drawWaterBubble(ctx, p, Math.sin(p.phase));
      else if (seasonId === 'autumn') drawAutumnLeaf(ctx, p);
      else drawWinterSnow(ctx, p);
    }

    ctx.restore();
  }

  function startLoop() {
    if (paused || isEffectsOff() || (typeof document !== 'undefined' && document.hidden)) return;
    if (!canvasEl || !ctx) return;
    if (!rafId) {
      lastTs = 0;
      rafId = requestAnimationFrame(tickFrame);
    }
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function notifyChange() {
    const info = getActiveSeason();
    listeners.forEach((fn) => {
      try {
        fn(info);
      } catch {
        // ignore listener errors
      }
    });
  }

  const SeasonTheme = {
    SEASONS,
    VALID_MODES,
    getKstMonth,
    detectSeasonIdByMonth,
    getAutoSeasonId,
    getActiveSeasonId,
    getActiveSeason,
    isEffectsOff,
    getMaxParticleCount,
    isSeasonBonusTile,

    init(targetCanvas) {
      loadPreviewMode();
      applyThemeCss();

      canvasEl = targetCanvas || (typeof document !== 'undefined' ? document.getElementById('season-particle-canvas') : null);
      if (canvasEl && canvasEl.getContext) {
        ctx = canvasEl.getContext('2d');
        resizeCanvas();
        rebuildParticles(getActiveSeasonId());
        if (typeof window !== 'undefined') {
          window.addEventListener('resize', () => {
            resizeCanvas();
            if (particles.length > getMaxParticleCount()) {
              particles.length = getMaxParticleCount();
            }
          });
        }
        if (typeof document !== 'undefined') {
          document.addEventListener('visibilitychange', () => {
            if (document.hidden) stopLoop();
            else startLoop();
          });
        }
        startLoop();
      }
      notifyChange();
    },

    getPreviewMode() {
      return previewMode;
    },

    setPreviewMode(mode) {
      const next = VALID_MODES.includes(mode) ? mode : 'auto';
      previewMode = next;
      savePreviewMode(next);
      applyThemeCss();
      if (isEffectsOff()) {
        stopLoop();
        particles = [];
        if (ctx && canvasEl) ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
      } else {
        rebuildParticles(getActiveSeasonId());
        startLoop();
      }
      notifyChange();
      return getActiveSeason();
    },

    pause() {
      paused = true;
      stopLoop();
    },

    resume() {
      paused = false;
      startLoop();
    },

    onChange(fn) {
      if (typeof fn === 'function') listeners.push(fn);
    }
  };

  // 스크립트 로드 즉시 테마 CSS 변수 선적용 (첫 페인트 깜빡임 방지)
  loadPreviewMode();
  applyThemeCss();

  global.CBSeasonTheme = SeasonTheme;
})(window);
