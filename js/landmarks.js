// ============================================================================
// js/landmarks.js — 진안 본점 & 11개 읍·면 맞춤형 파스텔 SNG 풍경 직접 드로잉 렌더러
// - 이질적인 외부 크롭 이미지를 완전히 제거하고, 우드 데크·건물 화풍에 자연스럽게 녹아드는
//   파스텔 톤 원경 능선·호반·숲 실루엣을 100% Canvas 벡터로 직접 렌더링합니다.
// ============================================================================

(function (global) {
  'use strict';

  const { FRANCHISE_BRANCH_MAP } = global.CBConfig;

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

  const LANDMARK_VIEW_LABELS = {
    jinan:      { shortView: '마이산 쌍봉 · 고원 초원 뷰',       badge: '진안 본점 · 마이산 쌍봉 뷰' },
    maryeong:   { shortView: '남부마이산 · 탑사 돌탑 능선 뷰',    badge: '마령점 · 남부마이산 탑사 뷰' },
    bugwi:      { shortView: '모래재 메타세쿼이아 가로수길 뷰',   badge: '부귀점 · 메타세쿼이아길 뷰' },
    yongdam:    { shortView: '용담호 잔잔한 윤슬 · 태고정 뷰',    badge: '용담점 · 용담호 태고정 뷰' },
    jucheon:    { shortView: '운일암반일암 계곡 · 구름다리 뷰',   badge: '주천점 · 운일암 구름다리 뷰' },
    jeongcheon: { shortView: '운장산 능선 · 학동 편백숲 뷰',      badge: '정천점 · 학동 생태 숲길 뷰' },
    seongsu:    { shortView: '성수산 왕의 숲 · 상이암 산사 뷰',   badge: '성수점 · 성수산 왕의 숲 뷰' },
    baegun:     { shortView: '섬진강 발원지 데미샘 맑은 숲 뷰',   badge: '백운점 · 데미샘 원시림 뷰' },
    donghyang:  { shortView: '구량천 강변 · 천반산 고원 뷰',      badge: '동향점 · 구량천·천반산 뷰' },
    sangjeon:   { shortView: '금강 상류 호반 · 벚꽃 언덕 뷰',     badge: '상전점 · 금강 호반 도로 뷰' },
    ancheon:    { shortView: '보한숲 노거수 · 평화로운 들녘 뷰',  badge: '안천점 · 보한숲·리저브 뷰' }
  };

  // 11개 읍·면별 차분하고 아늑한 파스텔 SNG 팔레트 (데크가 주인공이 되도록 채도·대비 절제)
  const TOWN_PALETTES = {
    jinan: {
      skyTop: '#a8dcf4', skyMid: '#dff3fa', skyHor: '#fff7e5',
      farHill: '#9fc0b5', midHill: '#88b099',
      lawnTop: '#b9d89c', lawnMid: '#a5ca86', lawnBot: '#8eb672',
      accent: '#7ea38e', motif: 'maisan_north', water: false
    },
    maryeong: {
      skyTop: '#b2dff2', skyMid: '#e6f4f7', skyHor: '#fff4dc',
      farHill: '#a9bfb2', midHill: '#8fb196',
      lawnTop: '#c2da9b', lawnMid: '#aec985', lawnBot: '#96b470',
      accent: '#b5a289', motif: 'maryeong_pagoda', water: false
    },
    bugwi: {
      skyTop: '#aadcf0', skyMid: '#e2f5f2', skyHor: '#fdf6e2',
      farHill: '#9cc2b0', midHill: '#7fa88d',
      lawnTop: '#b7d698', lawnMid: '#9fc37f', lawnBot: '#87ae69',
      accent: '#6d9868', motif: 'bugwi_meta', water: false
    },
    yongdam: {
      skyTop: '#9fd5f2', skyMid: '#daf0fb', skyHor: '#fff6e6',
      farHill: '#96b9c8', midHill: '#7ea7b5',
      lawnTop: '#9cd2e6', lawnMid: '#84bfd9', lawnBot: '#8fb987',
      waterTop: '#94cde4', waterBot: '#77b6d2',
      accent: '#6c9cb0', motif: 'yongdam_lake', water: true
    },
    jucheon: {
      skyTop: '#a4dbf0', skyMid: '#dff4f5', skyHor: '#f9f8ea',
      farHill: '#95bdb9', midHill: '#7aa69f',
      lawnTop: '#b3d7a8', lawnMid: '#9ac48f', lawnBot: '#84b07b',
      waterTop: '#92d4ce', waterBot: '#76bdb6',
      accent: '#98a6ab', motif: 'jucheon_bridge', water: 'stream'
    },
    jeongcheon: {
      skyTop: '#a5daf0', skyMid: '#ddf2ef', skyHor: '#f7f7e6',
      farHill: '#8fb8a8', midHill: '#729f8b',
      lawnTop: '#aed39a', lawnMid: '#95bf80', lawnBot: '#7da86a',
      accent: '#548269', motif: 'jeongcheon_forest', water: false
    },
    seongsu: {
      skyTop: '#abdaf0', skyMid: '#e3f2ef', skyHor: '#fcf5e3',
      farHill: '#97b8ad', midHill: '#7ca090',
      lawnTop: '#b4d39b', lawnMid: '#9cc082', lawnBot: '#85aa6c',
      accent: '#5b7f6c', motif: 'seongsu_temple', water: false
    },
    baegun: {
      skyTop: '#a2daf2', skyMid: '#e2f6f7', skyHor: '#fbf9eb',
      farHill: '#92beb2', midHill: '#79a998',
      lawnTop: '#b2d8a2', lawnMid: '#99c589', lawnBot: '#82b073',
      waterTop: '#9ad8d6', waterBot: '#7ec3c2',
      accent: '#669887', motif: 'baegun_spring', water: 'stream'
    },
    donghyang: {
      skyTop: '#a9dcf2', skyMid: '#e2f3f8', skyHor: '#fff6e4',
      farHill: '#9abbb8', midHill: '#80a69d',
      lawnTop: '#b8d79f', lawnMid: '#a1c487', lawnBot: '#8bb072',
      waterTop: '#98cfe0', waterBot: '#7ebad0',
      accent: '#7b9c95', motif: 'donghyang_mesa', water: true
    },
    sangjeon: {
      skyTop: '#addaf4', skyMid: '#e7f2fb', skyHor: '#fff4ea',
      farHill: '#9fbac7', midHill: '#86a6b2',
      lawnTop: '#9fd1e4', lawnMid: '#89c0d6', lawnBot: '#9ac08c',
      waterTop: '#99d0e6', waterBot: '#7fb9d3',
      accent: '#f4b8cc', motif: 'sangjeon_blossom', water: true
    },
    ancheon: {
      skyTop: '#b0dff2', skyMid: '#e7f5f4', skyHor: '#fff7e2',
      farHill: '#a3c1ad', midHill: '#8ab092',
      lawnTop: '#c0da9a', lawnMid: '#abc884', lawnBot: '#93b26e',
      accent: '#6c9668', motif: 'ancheon_zelkova', water: false
    }
  };

  function resolveTownId(idOrName) {
    if (!idOrName) return 'jinan';
    const raw = String(idOrName).trim();
    if (TOWN_PALETTES[raw]) return raw;
    if (TOWN_NAME_TO_ID[raw]) return TOWN_NAME_TO_ID[raw];
    return 'jinan';
  }

  function getVisualWeather() {
    if (global.CBWeather && typeof global.CBWeather.getVisualState === 'function') {
      return global.CBWeather.getVisualState();
    }
    return { enabled: true, weather: 'CLEAR', timePhase: 'day', isPreview: false };
  }

  // 부드러운 뭉게구름 헬퍼
  function drawSoftCloud(ctx, cx, cy, scale, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 34 * scale, 11 * scale, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 16 * scale, cy - 4 * scale, 18 * scale, 11 * scale, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 8 * scale, cy - 7 * scale, 22 * scale, 13 * scale, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 24 * scale, cy - 2 * scale, 15 * scale, 9 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 아담한 원경 침엽수/메타세쿼이아 실루엣 헬퍼
  function drawConifer(ctx, x, baseY, w, h, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, baseY - h);
    ctx.quadraticCurveTo(x + w * 0.55, baseY - h * 0.35, x + w * 0.5, baseY);
    ctx.lineTo(x - w * 0.5, baseY);
    ctx.quadraticCurveTo(x - w * 0.55, baseY - h * 0.35, x, baseY - h);
    ctx.closePath();
    ctx.fill();
  }

  // 둥근 활엽수/노거수/벚나무 헬퍼
  function drawRoundTree(ctx, x, baseY, r, trunkColor, crownColor, subColor) {
    ctx.fillStyle = trunkColor;
    ctx.fillRect(x - r * 0.14, baseY - r * 0.7, r * 0.28, r * 0.72);
    ctx.fillStyle = crownColor;
    ctx.beginPath();
    ctx.arc(x, baseY - r * 1.05, r * 0.78, 0, Math.PI * 2);
    ctx.arc(x - r * 0.52, baseY - r * 0.82, r * 0.54, 0, Math.PI * 2);
    ctx.arc(x + r * 0.52, baseY - r * 0.82, r * 0.54, 0, Math.PI * 2);
    ctx.fill();
    if (subColor) {
      ctx.fillStyle = subColor;
      ctx.beginPath();
      ctx.arc(x - r * 0.18, baseY - r * 1.18, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 11개 읍·면별 은은한 원경 지평선 포인트 (과하지 않고 각 동네 분위기만 살리는 파스텔 실루엣)
  function drawTownHorizonMotif(ctx, motif, cx, horizonY, spanW, colors, phase, weather, ts) {
    const { farColor, midColor, softHighlight } = colors;

    // 1) 공통 배경 먼 고원 능선 (부드러운 곡선)
    ctx.fillStyle = farColor;
    ctx.beginPath();
    ctx.moveTo(cx - spanW, horizonY + 4);
    ctx.quadraticCurveTo(cx - spanW * 0.62, horizonY - 34, cx - spanW * 0.24, horizonY - 14);
    ctx.quadraticCurveTo(cx + spanW * 0.12, horizonY - 38, cx + spanW * 0.48, horizonY - 16);
    ctx.quadraticCurveTo(cx + spanW * 0.78, horizonY - 30, cx + spanW, horizonY + 4);
    ctx.closePath();
    ctx.fill();

    // 2) 읍·면별 상징 원경 실루엣
    if (motif === 'maisan_north' || motif === 'maryeong_pagoda') {
      // 마이산 암마이봉·수마이봉 특유의 귀 쫑긋 쌍봉 실루엣 (아담하고 은은한 원경 스케일)
      const mx = motif === 'maisan_north' ? cx - spanW * 0.16 : cx - spanW * 0.2;
      ctx.fillStyle = midColor;
      ctx.beginPath();
      ctx.moveTo(mx - 88, horizonY + 2);
      ctx.quadraticCurveTo(mx - 62, horizonY - 14, mx - 46, horizonY - 42);
      ctx.quadraticCurveTo(mx - 34, horizonY - 64, mx - 22, horizonY - 44);
      ctx.quadraticCurveTo(mx - 12, horizonY - 26, mx - 3, horizonY - 24);
      ctx.quadraticCurveTo(mx + 8, horizonY - 26, mx + 18, horizonY - 48);
      ctx.quadraticCurveTo(mx + 30, horizonY - 70, mx + 43, horizonY - 44);
      ctx.quadraticCurveTo(mx + 60, horizonY - 14, mx + 92, horizonY + 2);
      ctx.closePath();
      ctx.fill();

      // 봉우리 사이 얇은 고원 운무 한 줄
      ctx.fillStyle = softHighlight;
      ctx.beginPath();
      ctx.ellipse(mx + 4, horizonY - 16, 68, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 마령면: 우측 원경 언덕 위 아담한 탑사 돌탑 3기 실루엣
      if (motif === 'maryeong_pagoda') {
        const pxBase = cx + spanW * 0.22;
        [
          { dx: -18, h: 20, w: 8 },
          { dx: 0, h: 27, w: 10 },
          { dx: 17, h: 18, w: 7.5 }
        ].forEach((pg) => {
          const px = pxBase + pg.dx;
          ctx.fillStyle = phase === 'night' ? '#4a556e' : '#9b9687';
          ctx.beginPath();
          ctx.moveTo(px, horizonY - pg.h);
          ctx.quadraticCurveTo(px + pg.w * 0.55, horizonY - pg.h * 0.35, px + pg.w * 0.5, horizonY);
          ctx.lineTo(px - pg.w * 0.5, horizonY);
          ctx.quadraticCurveTo(px - pg.w * 0.55, horizonY - pg.h * 0.35, px, horizonY - pg.h);
          ctx.closePath();
          ctx.fill();
        });
      }
    } else if (motif === 'bugwi_meta') {
      // 부귀 모래재 메타세쿼이아 가로수길 (좌·우 원경에 질서 정연한 원뿔형 나무 행렬)
      const treeCol = phase === 'night' ? '#2c4648' : (weather === 'SNOW' ? '#8fb0be' : '#6f9b78');
      const treeCol2 = phase === 'night' ? '#365454' : (weather === 'SNOW' ? '#a4c2cf' : '#84af84');
      for (let i = 0; i < 6; i++) {
        const lx = cx - spanW * 0.38 + i * 20;
        const lh = 34 - i * 2.2;
        drawConifer(ctx, lx, horizonY + 1, 12, lh, i % 2 === 0 ? treeCol : treeCol2);

        const rx = cx + spanW * 0.38 - i * 20;
        drawConifer(ctx, rx, horizonY + 1, 12, lh, i % 2 === 0 ? treeCol2 : treeCol);
      }
    } else if (motif === 'yongdam_lake') {
      // 용담호 잔잔한 섬 능선 & 작은 태고정 정자 실루엣
      ctx.fillStyle = midColor;
      ctx.beginPath();
      ctx.moveTo(cx - spanW * 0.42, horizonY + 2);
      ctx.quadraticCurveTo(cx - spanW * 0.26, horizonY - 22, cx - spanW * 0.08, horizonY + 2);
      ctx.fill();

      const gx = cx + spanW * 0.25;
      ctx.fillStyle = midColor;
      ctx.beginPath();
      ctx.moveTo(gx - 54, horizonY + 2);
      ctx.quadraticCurveTo(gx, horizonY - 20, gx + 48, horizonY + 2);
      ctx.fill();
      // 아담한 정자 지붕
      const roofCol = phase === 'night' ? '#394861' : '#658594';
      ctx.fillStyle = roofCol;
      ctx.beginPath();
      ctx.moveTo(gx - 12, horizonY - 15);
      ctx.quadraticCurveTo(gx, horizonY - 23, gx + 12, horizonY - 15);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(gx - 6, horizonY - 15, 1.8, 6);
      ctx.fillRect(gx + 4.2, horizonY - 15, 1.8, 6);
    } else if (motif === 'jucheon_bridge') {
      // 주천 운일암반일암 둥근 암봉 & 아담한 구름다리
      const lx = cx - 72;
      const rx = cx + 72;
      ctx.fillStyle = midColor;
      ctx.beginPath();
      ctx.moveTo(lx - 58, horizonY + 2);
      ctx.quadraticCurveTo(lx - 6, horizonY - 46, lx + 34, horizonY + 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(rx - 34, horizonY + 2);
      ctx.quadraticCurveTo(rx + 6, horizonY - 44, rx + 58, horizonY + 2);
      ctx.fill();
      // 현수교 구름다리 라인
      ctx.strokeStyle = phase === 'night' ? 'rgba(210, 225, 240, 0.5)' : 'rgba(116, 138, 136, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(lx + 10, horizonY - 27);
      ctx.quadraticCurveTo(cx, horizonY - 19, rx - 10, horizonY - 26);
      ctx.stroke();
    } else if (motif === 'jeongcheon_forest') {
      // 정천 운장산 겹능선 & 편백숲 군락
      ctx.fillStyle = midColor;
      ctx.beginPath();
      ctx.moveTo(cx - spanW * 0.48, horizonY + 2);
      ctx.quadraticCurveTo(cx - spanW * 0.14, horizonY - 42, cx + spanW * 0.18, horizonY - 12);
      ctx.quadraticCurveTo(cx + spanW * 0.36, horizonY - 32, cx + spanW * 0.52, horizonY + 2);
      ctx.fill();
      const pineCol = phase === 'night' ? '#26423d' : '#5e8f75';
      [-0.34, -0.29, -0.24, 0.24, 0.29, 0.34].forEach((ratio, idx) => {
        drawConifer(ctx, cx + spanW * ratio, horizonY + 2, 13, 24 + (idx % 2) * 5, pineCol);
      });
    } else if (motif === 'seongsu_temple') {
      // 성수산 소나무 능선 & 고즈넉한 산사 처마
      ctx.fillStyle = midColor;
      ctx.beginPath();
      ctx.moveTo(cx - spanW * 0.44, horizonY + 2);
      ctx.quadraticCurveTo(cx, horizonY - 36, cx + spanW * 0.44, horizonY + 2);
      ctx.fill();
      const tx = cx + spanW * 0.16;
      ctx.fillStyle = phase === 'night' ? '#3a4a5e' : '#6c857a';
      ctx.beginPath();
      ctx.moveTo(tx - 16, horizonY - 14);
      ctx.quadraticCurveTo(tx, horizonY - 23, tx + 16, horizonY - 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(tx - 9, horizonY - 14, 18, 6);
    } else if (motif === 'baegun_spring') {
      // 백운 데미샘 완만한 원시림 봉우리 & 흰 구름
      ctx.fillStyle = midColor;
      ctx.beginPath();
      ctx.moveTo(cx - spanW * 0.45, horizonY + 2);
      ctx.quadraticCurveTo(cx - spanW * 0.18, horizonY - 34, cx + spanW * 0.06, horizonY - 10);
      ctx.quadraticCurveTo(cx + spanW * 0.28, horizonY - 36, cx + spanW * 0.48, horizonY + 2);
      ctx.fill();
      drawSoftCloud(ctx, cx - spanW * 0.12 + Math.sin(ts * 0.0005) * 8, horizonY - 26, 0.65, softHighlight);
    } else if (motif === 'donghyang_mesa') {
      // 동향 천반산 특유의 평평한 소반형 고원 능선
      ctx.fillStyle = midColor;
      ctx.beginPath();
      ctx.moveTo(cx - spanW * 0.36, horizonY + 2);
      ctx.lineTo(cx - spanW * 0.22, horizonY - 30);
      ctx.lineTo(cx + spanW * 0.08, horizonY - 30);
      ctx.lineTo(cx + spanW * 0.24, horizonY + 2);
      ctx.closePath();
      ctx.fill();
    } else if (motif === 'sangjeon_blossom') {
      // 상전 금강 호반 언덕 & 연분홍 벚나무 포인트
      ctx.fillStyle = midColor;
      ctx.beginPath();
      ctx.moveTo(cx - spanW * 0.46, horizonY + 2);
      ctx.quadraticCurveTo(cx - spanW * 0.2, horizonY - 24, cx + spanW * 0.08, horizonY + 2);
      ctx.fill();
      const crown = phase === 'night' ? '#7d6b8f' : '#f9cadb';
      const crownHi = phase === 'night' ? '#9582a8' : '#ffe0ec';
      [-0.31, -0.24, 0.25, 0.32].forEach((ratio, idx) => {
        drawRoundTree(ctx, cx + spanW * ratio, horizonY + 2, 11 + (idx % 2) * 2, '#7d5b46', crown, crownHi);
      });
    } else if (motif === 'ancheon_zelkova') {
      // 안천 보한숲 넉넉한 노거수 느티나무 동산
      ctx.fillStyle = midColor;
      ctx.beginPath();
      ctx.moveTo(cx - spanW * 0.42, horizonY + 2);
      ctx.quadraticCurveTo(cx, horizonY - 22, cx + spanW * 0.42, horizonY + 2);
      ctx.fill();
      const zCol = phase === 'night' ? '#32524c' : '#73a375';
      const zHi = phase === 'night' ? '#41665e' : '#8cb989';
      drawRoundTree(ctx, cx - spanW * 0.22, horizonY + 1, 15, '#6e4e37', zCol, zHi);
      drawRoundTree(ctx, cx + spanW * 0.23, horizonY + 1, 13, '#6e4e37', zCol, zHi);
    }
  }

  /**
   * 진안 본점 및 11개 읍·면 지점 파스텔 자연 배경 직접 드로잉
   * - 데크 상단 꼭짓점 위쪽은 시원한 하늘과 은은한 읍·면 원경 실루엣
   * - 데크 주변과 아래쪽은 차분한 파스텔 초원/호반으로 데크와 조화롭게 어우러집니다.
   */
  function drawTownBackdropImage(ctx, idOrName, x, y, w, h, wvInput, ts = 0, opts = {}) {
    const id = resolveTownId(idOrName);
    const pal = TOWN_PALETTES[id] || TOWN_PALETTES.jinan;
    const wv = wvInput || getVisualWeather();
    const weather = wv.enabled === false ? 'CLEAR' : (wv.weather || 'CLEAR');
    const phase = wv.enabled === false ? 'day' : (wv.timePhase || 'day');
    const alpha = typeof opts.alpha === 'number' ? opts.alpha : 1;

    const extX = opts.extendWorld ? x - w * 0.55 : x;
    const extW = opts.extendWorld ? w * 2.1 : w;
    const skyTopY = opts.extendWorld ? y - h * 0.9 : y;
    const groundBotY = opts.extendWorld ? y + h * 2.1 : y + h;

    const cx = Number.isFinite(opts.deckCenterX) ? opts.deckCenterX : x + w * 0.5;
    const horizonY = Number.isFinite(opts.horizonY) ? opts.horizonY : y + h * 0.36;
    const deckHalfW = Number.isFinite(opts.deckHalfW) ? opts.deckHalfW : Math.min(260, w * 0.3);
    const deckBotY = Number.isFinite(opts.deckBotY) ? opts.deckBotY : horizonY + deckHalfW;
    const spanW = Math.max(360, deckHalfW + 170);

    ctx.save();
    if (alpha < 1) ctx.globalAlpha *= alpha;

    // 1) 시간대·날씨 연동 파스텔 하늘 그라데이션
    const skyGrad = ctx.createLinearGradient(0, skyTopY, 0, horizonY + 12);
    if (phase === 'night') {
      skyGrad.addColorStop(0, '#0f1632');
      skyGrad.addColorStop(0.56, '#1b2850');
      skyGrad.addColorStop(1, '#2c3d68');
    } else if (phase === 'sunset') {
      skyGrad.addColorStop(0, '#6e5888');
      skyGrad.addColorStop(0.48, '#e58e6e');
      skyGrad.addColorStop(1, '#ffe2ab');
    } else if (weather === 'RAIN') {
      skyGrad.addColorStop(0, '#72899e');
      skyGrad.addColorStop(0.6, '#a3b6c6');
      skyGrad.addColorStop(1, '#d5e0e8');
    } else if (weather === 'SNOW') {
      skyGrad.addColorStop(0, '#acc9e4');
      skyGrad.addColorStop(0.6, '#dcebf8');
      skyGrad.addColorStop(1, '#f7fbff');
    } else {
      skyGrad.addColorStop(0, pal.skyTop);
      skyGrad.addColorStop(0.62, pal.skyMid);
      skyGrad.addColorStop(1, pal.skyHor);
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(extX, skyTopY, extW, horizonY - skyTopY + 16);

    // 2) 하늘 장식: 낮 구름 / 밤 별빛·달빛
    if (phase === 'night' && weather !== 'RAIN') {
      for (let i = 0; i < 22; i++) {
        const sx = cx - spanW * 0.9 + ((i * 83) % Math.round(spanW * 1.8));
        const sy = horizonY - 115 + ((i * 29) % 82);
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(ts * 0.0022 + i * 1.4));
        ctx.fillStyle = `rgba(255, 248, 200, ${tw.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, i % 4 === 0 ? 1.9 : 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      const moonX = cx + spanW * 0.52;
      const moonY = horizonY - 78;
      ctx.fillStyle = 'rgba(255, 244, 184, 0.92)';
      ctx.beginPath();
      ctx.arc(moonX, moonY, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#24325b';
      ctx.beginPath();
      ctx.arc(moonX + 4.5, moonY - 2.5, 9.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (weather !== 'RAIN') {
      const drift = Math.sin(ts * 0.00035) * 16;
      const cloudCol =
        phase === 'sunset'
          ? 'rgba(255, 236, 214, 0.72)'
          : 'rgba(255, 255, 255, 0.78)';
      drawSoftCloud(ctx, cx - spanW * 0.42 + drift, horizonY - 68, 0.95, cloudCol);
      drawSoftCloud(ctx, cx + spanW * 0.36 - drift * 0.8, horizonY - 76, 0.82, cloudCol);
    }

    // 3) 11개 읍·면 맞춤형 파스텔 원경 지평선 실루엣
    const farColor =
      phase === 'night'
        ? '#2d3d5c'
        : phase === 'sunset'
          ? '#9c7c8e'
          : weather === 'SNOW'
            ? '#bdd1e2'
            : pal.farHill;
    const midColor =
      phase === 'night'
        ? '#23344d'
        : phase === 'sunset'
          ? '#7f6a7c'
          : weather === 'SNOW'
            ? '#a6bfd4'
            : pal.midHill;
    const softHighlight =
      phase === 'night'
        ? 'rgba(180, 200, 235, 0.14)'
        : 'rgba(255, 252, 242, 0.48)';

    drawTownHorizonMotif(
      ctx,
      pal.motif,
      cx,
      horizonY,
      spanW,
      { farColor, midColor, softHighlight },
      phase,
      weather,
      ts
    );

    // 4) 데크 주변 파스텔 잔디 초원 / 호반 지면
    const groundGrad = ctx.createLinearGradient(0, horizonY, 0, Math.max(horizonY + 260, deckBotY + 120));
    if (phase === 'night') {
      groundGrad.addColorStop(0, pal.water === true ? '#182e49' : '#182a29');
      groundGrad.addColorStop(0.55, pal.water === true ? '#13243b' : '#132221');
      groundGrad.addColorStop(1, '#0e1919');
    } else if (weather === 'SNOW') {
      groundGrad.addColorStop(0, '#e8f2fa');
      groundGrad.addColorStop(0.55, '#dce9f5');
      groundGrad.addColorStop(1, '#cfe0ef');
    } else if (phase === 'sunset') {
      groundGrad.addColorStop(0, pal.water === true ? '#8ab5c9' : '#b7bf84');
      groundGrad.addColorStop(0.55, pal.water === true ? '#77a2b8' : '#9fb074');
      groundGrad.addColorStop(1, '#849964');
    } else {
      groundGrad.addColorStop(0, pal.lawnTop);
      groundGrad.addColorStop(0.52, pal.lawnMid);
      groundGrad.addColorStop(1, pal.lawnBot);
    }
    ctx.fillStyle = groundGrad;
    ctx.fillRect(extX, horizonY, extW, groundBotY - horizonY);

    // 4-B) 호반/계곡 읍·면(용담·상전·동향·주천·백운) 잔잔한 물결 & 윤슬 연출
    if (pal.water === true) {
      const waterH = Math.max(92, (deckBotY - horizonY) * 0.58);
      const wg = ctx.createLinearGradient(0, horizonY, 0, horizonY + waterH);
      if (phase === 'night') {
        wg.addColorStop(0, '#27486b');
        wg.addColorStop(1, 'rgba(35, 62, 92, 0)');
      } else if (weather === 'SNOW') {
        wg.addColorStop(0, '#b5d6ea');
        wg.addColorStop(1, 'rgba(220, 236, 248, 0)');
      } else {
        wg.addColorStop(0, pal.waterTop || '#94cde4');
        wg.addColorStop(0.75, pal.waterBot || '#7cb9d3');
        wg.addColorStop(1, 'rgba(148, 205, 228, 0)');
      }
      ctx.fillStyle = wg;
      ctx.fillRect(extX, horizonY, extW, waterH);

      // 반짝이는 호수 윤슬
      ctx.fillStyle = phase === 'night' ? 'rgba(255, 244, 186, 0.28)' : 'rgba(255, 252, 230, 0.52)';
      for (let i = 0; i < 14; i++) {
        const rx = cx - spanW * 0.72 + ((i * 79 + ts * 0.008) % Math.round(spanW * 1.44));
        const ry = horizonY + 12 + (i % 5) * 14;
        ctx.beginPath();
        ctx.roundRect(rx, ry, 16 + (i % 3) * 7, 2.2, 1.1);
        ctx.fill();
      }
    } else if (pal.water === 'stream') {
      // 주천·백운: 데크 바깥쪽으로 흐르는 맑은 시냇물 곡선
      ctx.save();
      ctx.strokeStyle =
        phase === 'night'
          ? 'rgba(64, 118, 132, 0.45)'
          : weather === 'SNOW'
            ? 'rgba(182, 218, 236, 0.65)'
            : 'rgba(134, 208, 204, 0.58)';
      ctx.lineWidth = 22;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - spanW * 0.85, horizonY + 34);
      ctx.quadraticCurveTo(cx - deckHalfW - 45, horizonY + 95, cx - spanW * 0.65, deckBotY + 36);
      ctx.stroke();
      ctx.restore();
    }

    // 4-C) 데크 2:1 쿼터뷰 각도와 일치하는 은은한 파스텔 잔디 결 & 가장자리 작은 수풀 포인트
    ctx.save();
    ctx.strokeStyle = phase === 'night' ? 'rgba(255, 255, 255, 0.03)' : 'rgba(255, 252, 232, 0.14)';
    ctx.lineWidth = 10;
    for (let i = -4; i <= 4; i++) {
      const ox = cx + i * 140;
      ctx.beginPath();
      ctx.moveTo(ox - 220, horizonY + 18);
      ctx.lineTo(ox + 220, horizonY + 238);
      ctx.stroke();
    }
    ctx.restore();

    // 데크 좌·우 바깥 여백에 시야를 방해하지 않는 아기자기한 둥근 수풀 & 들꽃 점묘
    const bushCol =
      phase === 'night'
        ? '#1f3630'
        : weather === 'SNOW'
          ? '#c7dceb'
          : '#7fa868';
    const bushHi =
      phase === 'night'
        ? '#29463e'
        : weather === 'SNOW'
          ? '#e5f1fa'
          : '#98bf7c';
    const sideDist = deckHalfW + 36;
    const midDeckY = (horizonY + deckBotY) * 0.5;
    [
      { x: cx - sideDist, y: midDeckY - 26, r: 13 },
      { x: cx - sideDist - 24, y: midDeckY + 18, r: 10 },
      { x: cx + sideDist, y: midDeckY - 22, r: 13 },
      { x: cx + sideDist + 22, y: midDeckY + 22, r: 10 }
    ].forEach((b) => {
      ctx.fillStyle = bushCol;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.arc(b.x + b.r * 0.7, b.y + 2, b.r * 0.76, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = bushHi;
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.2, b.y - b.r * 0.25, b.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    });

    // 본점 정면 계단 앞 아기자기한 디딤돌 산책로 포인트
    if (opts.isMainDeck && Number.isFinite(opts.stairX) && Number.isFinite(opts.stairY)) {
      const stoneCol = phase === 'night' ? 'rgba(138, 134, 126, 0.45)' : 'rgba(235, 222, 198, 0.78)';
      const stoneRim = phase === 'night' ? 'rgba(52, 46, 40, 0.5)' : 'rgba(148, 118, 84, 0.45)';
      [
        { dx: -8, dy: 14, rx: 12, ry: 5.5 },
        { dx: -22, dy: 25, rx: 10, ry: 4.8 },
        { dx: -35, dy: 35, rx: 9, ry: 4.2 }
      ].forEach((st) => {
        ctx.fillStyle = stoneCol;
        ctx.strokeStyle = stoneRim;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(opts.stairX + st.dx, opts.stairY + st.dy, st.rx, st.ry, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    }

    // 5) 지평선 부근 부드러운 대기 원근 안개 그라데이션 (원경과 데크 사이 자연스러운 공기감)
    const mistG = ctx.createLinearGradient(0, horizonY - 14, 0, horizonY + 22);
    mistG.addColorStop(0, 'rgba(255, 252, 244, 0)');
    mistG.addColorStop(0.5, phase === 'night' ? 'rgba(48, 64, 98, 0.2)' : 'rgba(255, 250, 238, 0.34)');
    mistG.addColorStop(1, 'rgba(255, 252, 244, 0)');
    ctx.fillStyle = mistG;
    ctx.fillRect(extX, horizonY - 14, extW, 36);

    ctx.restore();
    return true;
  }

  function ensureSheetLoaded() {}

  function getTownBackdropCanvas() {
    return null;
  }

  function getViewBadgeText(branchId) {
    const id = resolveTownId(branchId);
    const entry = LANDMARK_VIEW_LABELS[id];
    if (entry) return `🖼️ ${entry.badge}`;
    const br = FRANCHISE_BRANCH_MAP[id];
    return br ? `🖼️ ${br.town} · ${br.landmark}` : '🖼️ 진안고원 뷰';
  }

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
    TOWN_PALETTES,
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
