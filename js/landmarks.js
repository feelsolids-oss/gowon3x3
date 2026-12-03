// ============================================================================
// js/landmarks.js — 진안군 11개 읍·면 손그림 일러스트 배경 크롭·전처리 & 월드 고정 렌더러
// (첨부 3×4 시트에서 11개 읍·면 패널 정밀 크롭 + 좌상단 라벨 자연 보정 + KST 시간대·날씨 연동)
// ============================================================================

(function (global) {
  'use strict';

  const { FRANCHISE_BRANCH_MAP } = global.CBConfig;

  const SHEET_SRC = 'assets/jinan_11_towns_bg.webp?v=20261203x';
  const SHEET_COLS = 3;
  const SHEET_ROWS = 4;

  // 11개 읍·면별 시트 좌표 (row, col), 좌상단 노란 이름표 자연 보정 방향, 상/하단 월드 연장 컬러
  // - row 2, col 1은 성수면 중복 컷이므로 사찰(상이암)이 돋보이는 row 2, col 0 사용
  const TOWN_SHEET_MAP = {
    jinan:      { row: 0, col: 0, patch: 'right', sky: '#7ec8f6', ground: '#6f8f47', name: '진안읍' },
    yongdam:    { row: 0, col: 1, patch: 'right', sky: '#95d2f7', ground: '#4a9ec7', name: '용담면' },
    ancheon:    { row: 0, col: 2, patch: 'right', sky: '#98d6f8', ground: '#6e9445', name: '안천면' },
    donghyang:  { row: 1, col: 0, patch: 'right', sky: '#8fd1f8', ground: '#6f9642', name: '동향면' },
    sangjeon:   { row: 1, col: 1, patch: 'right', sky: '#98d4f8', ground: '#7ea44a', name: '상전면' },
    baegun:     { row: 1, col: 2, patch: 'right', sky: '#689347', ground: '#3e6243', name: '백운면' },
    seongsu:    { row: 2, col: 0, patch: 'right', sky: '#9ad3f4', ground: '#4d7a3c', name: '성수면' },
    maryeong:   { row: 2, col: 2, patch: 'right', sky: '#9cd6f7', ground: '#9e9c67', name: '마령면' },
    bugwi:      { row: 3, col: 0, patch: 'below', sky: '#9cd5f8', ground: '#5c8340', name: '부귀면' },
    jeongcheon: { row: 3, col: 1, patch: 'below', sky: '#a2d9f8', ground: '#5d8645', name: '정천면' },
    jucheon:    { row: 3, col: 2, patch: 'right', sky: '#98d4f7', ground: '#5d8b74', name: '주천면' }
  };

  // 한글 읍·면명 -> branchId 매핑
  const TOWN_NAME_TO_ID = {
    '진안읍': 'jinan',
    '용담면': 'yongdam',
    '안천면': 'ancheon',
    '동향면': 'donghyang',
    '상전면': 'sangjeon',
    '백운면': 'baegun',
    '성수면': 'seongsu',
    '마령면': 'maryeong',
    '부귀면': 'bugwi',
    '정천면': 'jeongcheon',
    '주천면': 'jucheon'
  };

  // 11개 읍·면별 창밖 뷰 식별 배지 (기존 config.js landmark 명칭 기반)
  const LANDMARK_VIEW_LABELS = {
    jinan:      { shortView: '마이산 쌍봉 · 고원 읍내 뷰',     badge: '진안 본점 · 마이산 쌍봉 뷰' },
    maryeong:   { shortView: '남부마이산 탑사 돌탑 군락 뷰',    badge: '마령점 · 남부마이산 탑사 뷰' },
    bugwi:      { shortView: '모래재 메타세쿼이아 가로수길 뷰',  badge: '부귀점 · 메타세쿼이아길 뷰' },
    yongdam:    { shortView: '용담호 윤슬 · 태고정 수변 뷰',    badge: '용담점 · 용담호 태고정 뷰' },
    jucheon:    { shortView: '운일암반일암 기암 · 구름다리 뷰',  badge: '주천점 · 운일암 구름다리 뷰' },
    jeongcheon: { shortView: '운장산 · 학동 생태 숲길 뷰',      badge: '정천점 · 학동 생태 숲길 뷰' },
    seongsu:    { shortView: '성수산 왕의 숲 · 상이암 산사 뷰', badge: '성수점 · 성수산 왕의 숲 뷰' },
    baegun:     { shortView: '섬진강 발원지 데미샘 원시림 뷰',   badge: '백운점 · 데미샘 원시림 뷰' },
    donghyang:  { shortView: '구량천 강변 · 천반산 절벽 뷰',    badge: '동향점 · 구량천·천반산 뷰' },
    sangjeon:   { shortView: '금강 상류 호반 드라이브 뷰',      badge: '상전점 · 금강 호반 도로 뷰' },
    ancheon:    { shortView: '보한숲 노거수 · 용담 최상류 뷰',   badge: '안천점 · 보한숲·리저브 뷰' }
  };

  let sheetImg = null;
  let sheetReady = false;
  let sheetLoading = false;
  const cellCache = new Map();

  function resolveTownId(idOrName) {
    if (!idOrName) return 'jinan';
    const raw = String(idOrName).trim();
    if (TOWN_SHEET_MAP[raw]) return raw;
    if (TOWN_NAME_TO_ID[raw]) return TOWN_NAME_TO_ID[raw];
    return 'jinan';
  }

  function ensureSheetLoaded() {
    if (sheetReady || sheetLoading) return;
    sheetLoading = true;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      sheetImg = img;
      sheetReady = true;
      sheetLoading = false;
      cellCache.clear();
    };
    img.onerror = () => {
      sheetLoading = false;
    };
    img.src = SHEET_SRC;
  }

  // 즉시 프리로드 시작
  ensureSheetLoaded();

  /**
   * 3×4 시트에서 특정 읍·면 패널을 흰색/검은색 구분선 없이 정밀 크롭하고,
   * 좌상단 노란 이름표 영역을 인접 픽셀 미러 블렌딩으로 감쪽같이 지워 캐싱합니다.
   */
  function getTownBackdropCanvas(idOrName) {
    ensureSheetLoaded();
    const id = resolveTownId(idOrName);
    if (cellCache.has(id)) return cellCache.get(id);
    if (!sheetReady || !sheetImg) return null;

    const spec = TOWN_SHEET_MAP[id] || TOWN_SHEET_MAP.jinan;
    const nw = sheetImg.naturalWidth || sheetImg.width;
    const nh = sheetImg.naturalHeight || sheetImg.height;
    if (!nw || !nh) return null;

    const cellW = nw / SHEET_COLS;
    const cellH = nh / SHEET_ROWS;

    // 구분선(흰 여백 + 검은 테두리)을 100% 제거하는 안전 인셋
    const padX = Math.max(4, Math.round(cellW * 0.022));
    const padY = Math.max(4, Math.round(cellH * 0.036));
    const sx = Math.round(spec.col * cellW + padX);
    const sy = Math.round(spec.row * cellH + padY);
    const sw = Math.max(32, Math.round(cellW - padX * 2));
    const sh = Math.max(32, Math.round(cellH - padY * 2));

    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    const octx = out.getContext('2d');
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(sheetImg, sx, sy, sw, sh, 0, 0, sw, sh);

    // 좌상단 노란 라벨 알약(x: 0..27%, y: 0..26%) 인접 미러 복제 + 소프트 페더 제거
    const pw = Math.ceil(sw * 0.275);
    const ph = Math.ceil(sh * 0.265);
    const feather = 14;

    const patchCanvas = document.createElement('canvas');
    patchCanvas.width = pw + feather;
    patchCanvas.height = ph + feather;
    const pctx = patchCanvas.getContext('2d');

    if (spec.patch === 'below') {
      // 바로 아래쪽 숲/줄기 영역을 수직 미러링하여 경계선 없이 연결
      const srcY = Math.min(sh - (ph + feather), ph + 2);
      pctx.save();
      pctx.translate(0, ph + feather);
      pctx.scale(1, -1);
      pctx.drawImage(out, 0, srcY, pw + feather, ph + feather, 0, 0, pw + feather, ph + feather);
      pctx.restore();
    } else {
      // 바로 오른쪽 하늘/나뭇잎 영역을 수평 미러링하여 경계선 없이 연결
      const srcX = Math.min(sw - (pw + feather), pw + 2);
      pctx.save();
      pctx.translate(pw + feather, 0);
      pctx.scale(-1, 1);
      pctx.drawImage(out, srcX, 0, pw + feather, ph + feather, 0, 0, pw + feather, ph + feather);
      pctx.restore();
    }

    // 오른쪽 & 아래쪽 가장자리를 부드럽게 페더링(destination-in)
    pctx.globalCompositeOperation = 'destination-in';
    const maskH = pctx.createLinearGradient(pw - 2, 0, pw + feather, 0);
    maskH.addColorStop(0, 'rgba(0,0,0,1)');
    maskH.addColorStop(1, 'rgba(0,0,0,0)');
    pctx.fillStyle = maskH;
    pctx.fillRect(0, 0, pw + feather, ph + feather);

    const maskV = pctx.createLinearGradient(0, ph - 2, 0, ph + feather);
    maskV.addColorStop(0, 'rgba(0,0,0,1)');
    maskV.addColorStop(1, 'rgba(0,0,0,0)');
    pctx.fillStyle = maskV;
    pctx.fillRect(0, 0, pw + feather, ph + feather);

    octx.drawImage(patchCanvas, 0, 0);

    cellCache.set(id, out);
    return out;
  }

  function getVisualWeather() {
    if (global.CBWeather && typeof global.CBWeather.getVisualState === 'function') {
      return global.CBWeather.getVisualState();
    }
    return { enabled: true, weather: 'CLEAR', timePhase: 'day', isPreview: false };
  }

  /**
   * 캔버스 월드 좌표(x, y, w, h)에 11개 읍·면 일러스트를 렌더링하고
   * KST 시간대(아침/낮/노을/밤) 및 진안군 실시간 날씨(맑음/비/눈/흐림) 톤·연출을 오버레이합니다.
   */
  function drawTownBackdropImage(ctx, idOrName, x, y, w, h, wvInput, ts = 0, opts = {}) {
    const id = resolveTownId(idOrName);
    const spec = TOWN_SHEET_MAP[id] || TOWN_SHEET_MAP.jinan;
    const wv = wvInput || getVisualWeather();
    const weather = wv.enabled === false ? 'CLEAR' : (wv.weather || 'CLEAR');
    const phase = wv.enabled === false ? 'day' : (wv.timePhase || 'day');
    const alpha = typeof opts.alpha === 'number' ? opts.alpha : 1;

    ctx.save();
    if (alpha < 1) ctx.globalAlpha *= alpha;

    // 1) 줌아웃/팬 시 월드 바깥 여백을 자연스럽게 이어주는 상단 하늘·하단 초원 연장
    if (opts.extendWorld) {
      const extX = x - w * 0.45;
      const extW = w * 1.9;
      const skyTopY = y - h * 0.95;
      const skyGrad = ctx.createLinearGradient(0, skyTopY, 0, y + h * 0.35);
      skyGrad.addColorStop(0, phase === 'night' ? '#121a3a' : (phase === 'sunset' ? '#634375' : '#6cbdf2'));
      skyGrad.addColorStop(1, spec.sky);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(extX, skyTopY, extW, h * 1.3);

      const groundBotY = y + h * 0.68;
      const groundGrad = ctx.createLinearGradient(0, groundBotY, 0, y + h * 2.1);
      groundGrad.addColorStop(0, spec.ground);
      groundGrad.addColorStop(1, phase === 'night' ? '#1c2b26' : '#58783c');
      ctx.fillStyle = groundGrad;
      ctx.fillRect(extX, groundBotY, extW, h * 1.45);
    }

    // 2) 크롭된 11개 읍·면 일러스트 그리기 (로딩 전이면 폴백 그라데이션)
    const tile = getTownBackdropCanvas(id);
    if (tile) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(tile, x, y, w, h);

      // 월드 연장 모드일 때 좌/우/상/하 경계를 배경색과 부드럽게 블렌딩
      if (opts.extendWorld) {
        const edgeX = w * 0.08;
        const leftG = ctx.createLinearGradient(x, 0, x + edgeX, 0);
        leftG.addColorStop(0, spec.sky);
        leftG.addColorStop(1, 'rgba(150,210,245,0)');
        ctx.fillStyle = leftG;
        ctx.fillRect(x, y, edgeX, h * 0.55);

        const rightG = ctx.createLinearGradient(x + w - edgeX, 0, x + w, 0);
        rightG.addColorStop(0, 'rgba(150,210,245,0)');
        rightG.addColorStop(1, spec.sky);
        ctx.fillStyle = rightG;
        ctx.fillRect(x + w - edgeX, y, edgeX, h * 0.55);

        const topG = ctx.createLinearGradient(0, y, 0, y + h * 0.14);
        topG.addColorStop(0, spec.sky);
        topG.addColorStop(1, 'rgba(150,210,245,0)');
        ctx.fillStyle = topG;
        ctx.fillRect(x, y, w, h * 0.14);

        const botG = ctx.createLinearGradient(0, y + h * 0.82, 0, y + h + 4);
        botG.addColorStop(0, 'rgba(92,130,66,0)');
        botG.addColorStop(1, spec.ground);
        ctx.fillStyle = botG;
        ctx.fillRect(x, y + h * 0.82, w, h * 0.2 + 4);
      }
    } else {
      const fb = ctx.createLinearGradient(0, y, 0, y + h);
      fb.addColorStop(0, spec.sky);
      fb.addColorStop(0.58, '#dff2ff');
      fb.addColorStop(1, spec.ground);
      ctx.fillStyle = fb;
      ctx.fillRect(x, y, w, h);
    }

    // 3) KST 시간대 & 진안군 실시간 날씨 무드 그레이딩 오버레이 (배경과 함께 월드 고정!)
    const coverX = opts.extendWorld ? x - w * 0.45 : x;
    const coverY = opts.extendWorld ? y - h * 0.95 : y;
    const coverW = opts.extendWorld ? w * 1.9 : w;
    const coverH = opts.extendWorld ? h * 3.1 : h;

    if (phase === 'night') {
      const ng = ctx.createLinearGradient(0, y, 0, y + h);
      ng.addColorStop(0, 'rgba(14, 22, 56, 0.58)');
      ng.addColorStop(0.55, 'rgba(22, 32, 68, 0.46)');
      ng.addColorStop(1, 'rgba(18, 26, 48, 0.54)');
      ctx.fillStyle = ng;
      ctx.fillRect(coverX, coverY, coverW, coverH);

      // 밤하늘 별빛 + 초승달 (상단 하늘 영역)
      if (weather !== 'RAIN') {
        for (let i = 0; i < 20; i++) {
          const sx = x + w * (0.06 + ((i * 19.3) % 88) / 100);
          const sy = y + h * (0.05 + ((i * 13.7) % 24) / 100);
          const tw = 0.35 + 0.65 * Math.abs(Math.sin(ts * 0.0024 + i * 1.3));
          ctx.fillStyle = `rgba(255, 248, 198, ${tw.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, i % 3 === 0 ? 2.1 : 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
        const mx = x + w * 0.86;
        const my = y + h * 0.13;
        ctx.fillStyle = 'rgba(255, 243, 176, 0.92)';
        ctx.beginPath();
        ctx.arc(mx, my, Math.max(9, w * 0.017), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(22, 31, 66, 0.92)';
        ctx.beginPath();
        ctx.arc(mx + Math.max(4, w * 0.007), my - Math.max(2, w * 0.004), Math.max(8, w * 0.015), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (phase === 'sunset') {
      const sg = ctx.createLinearGradient(0, y, 0, y + h);
      sg.addColorStop(0, 'rgba(110, 56, 118, 0.28)');
      sg.addColorStop(0.45, 'rgba(238, 122, 64, 0.26)');
      sg.addColorStop(1, 'rgba(255, 196, 110, 0.16)');
      ctx.fillStyle = sg;
      ctx.fillRect(coverX, coverY, coverW, coverH);
    } else if (phase === 'morning') {
      const mg = ctx.createLinearGradient(0, y, 0, y + h);
      mg.addColorStop(0, 'rgba(255, 232, 198, 0.14)');
      mg.addColorStop(1, 'rgba(255, 244, 224, 0.08)');
      ctx.fillStyle = mg;
      ctx.fillRect(coverX, coverY, coverW, coverH);
    }

    if (weather === 'RAIN') {
      ctx.fillStyle = 'rgba(54, 78, 102, 0.28)';
      ctx.fillRect(coverX, coverY, coverW, coverH);
      // 빗줄기
      ctx.strokeStyle = 'rgba(225, 242, 255, 0.42)';
      ctx.lineWidth = 1.3;
      const offset = (ts * 0.12) % 36;
      for (let i = 0; i < 24; i++) {
        const rx = x + ((i * 53 + offset * 0.4) % w);
        const ry = y + ((i * 29 + offset * 2.2) % h);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 7, ry + 18);
        ctx.stroke();
      }
    } else if (weather === 'SNOW') {
      const wg = ctx.createLinearGradient(0, y, 0, y + h);
      wg.addColorStop(0, 'rgba(218, 236, 255, 0.26)');
      wg.addColorStop(1, 'rgba(242, 250, 255, 0.34)');
      ctx.fillStyle = wg;
      ctx.fillRect(coverX, coverY, coverW, coverH);
    } else if (weather === 'FOG_CLOUD') {
      ctx.fillStyle = 'rgba(224, 235, 244, 0.24)';
      ctx.fillRect(coverX, coverY, coverW, coverH);
      // 부드러운 진안고원 운해
      const drift = Math.sin(ts * 0.0004) * w * 0.03;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.beginPath();
      ctx.ellipse(x + w * 0.26 + drift, y + h * 0.46, w * 0.24, h * 0.07, 0, 0, Math.PI * 2);
      ctx.ellipse(x + w * 0.72 - drift, y + h * 0.42, w * 0.26, h * 0.075, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    return Boolean(tile);
  }

  function getViewBadgeText(branchId) {
    const id = resolveTownId(branchId);
    const entry = LANDMARK_VIEW_LABELS[id];
    if (entry) return `🖼️ ${entry.badge}`;
    const br = FRANCHISE_BRANCH_MAP[id];
    return br ? `🖼️ ${br.town} · ${br.landmark}` : '🖼️ 진안고원 뷰';
  }

  // 기존 DOM 레이어 호환용 (이제 캔버스 월드 내부에서 데크와 100% 고정 렌더링되므로 DOM SVG는 비움)
  function updateStageBackdrop(containerEl) {
    if (!containerEl) return;
    const layers = containerEl.querySelectorAll('.fr-bg-layer');
    if (layers.length) {
      layers.forEach((el) => {
        if (el.innerHTML) el.innerHTML = '';
        el.classList.remove('is-visible');
      });
    } else if (containerEl.innerHTML) {
      containerEl.innerHTML = '';
    }
  }

  global.CBLandmarks = {
    TOWN_SHEET_MAP,
    TOWN_NAME_TO_ID,
    LANDMARK_VIEW_LABELS,
    resolveTownId,
    ensureSheetLoaded,
    getTownBackdropCanvas,
    drawTownBackdropImage,
    getViewBadgeText,
    updateStageBackdrop
  };
})(window);
