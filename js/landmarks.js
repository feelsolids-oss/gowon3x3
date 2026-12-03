// ============================================================================
// js/landmarks.js — 진안군 11개 읍·면 고밀도 파노라마 통창 SVG 랜드마크 배경 렌더러
// (기존 config.js 랜드마크 텍스트 최우선 반영 · KST 시간대·날씨·야간 경관조명·설경 연동)
// ============================================================================

(function (global) {
  'use strict';

  const { FRANCHISE_BRANCH_MAP } = global.CBConfig;

  // 11개 읍·면별 창밖 뷰 식별 배지 (기존 config.js landmark 명칭 기반)
  const LANDMARK_VIEW_LABELS = {
    jinan:      { shortView: '마이산 쌍봉 · 고원 읍내 뷰',     badge: '진안 본점 · 마이산 쌍봉 뷰' },
    maryeong:   { shortView: '남부마이산 탑사 돌탑 군락 뷰',    badge: '마령점 · 남부마이산 탑사 뷰' },
    bugwi:      { shortView: '모래재 메타세쿼이아 가로수길 뷰',  badge: '부귀점 · 메타세쿼이아길 뷰' },
    yongdam:    { shortView: '용담호 윤슬 · 태고정 수변 뷰',    badge: '용담점 · 용담호 태고정 뷰' },
    jucheon:    { shortView: '운일암반일암 기암 · 구름다리 뷰',  badge: '주천점 · 운일암 구름다리 뷰' },
    jeongcheon: { shortView: '운장산 · 학동 생태 숲길 뷰',      badge: '정천점 · 학동 생태 숲길 뷰' },
    seongsu:    { shortView: '성수산 왕의 숲 · 산사 바위 뷰',   badge: '성수점 · 성수산 왕의 숲 뷰' },
    baegun:     { shortView: '섬진강 발원지 데미샘 원시림 뷰',   badge: '백운점 · 데미샘 원시림 뷰' },
    donghyang:  { shortView: '구량천 강변 · 천반산 절벽 뷰',    badge: '동향점 · 구량천·천반산 뷰' },
    sangjeon:   { shortView: '금강 상류 호반 드라이브 뷰',      badge: '상전점 · 금강 호반 도로 뷰' },
    ancheon:    { shortView: '보한숲 노거수 · 용담 최상류 뷰',   badge: '안천점 · 보한숲·리저브 뷰' }
  };

  function getVisualWeather() {
    if (global.CBWeather && typeof global.CBWeather.getVisualState === 'function') {
      return global.CBWeather.getVisualState();
    }
    return { enabled: true, weather: 'CLEAR', timePhase: 'day', isPreview: false };
  }

  function getSkyPalette(wv) {
    if (wv.timePhase === 'night') {
      return {
        top: '#121936', mid: '#25325e', bot: '#44507e',
        farHill: '#202b47', midHill: '#192638', nearHill: '#162529',
        water: '#223b5e', waterShine: '#9fc8ff', isNight: true
      };
    }
    if (wv.timePhase === 'sunset') {
      return {
        top: '#4b3f72', mid: '#e87f5a', bot: '#ffd584',
        farHill: '#5a4968', midHill: '#4c525f', nearHill: '#3f5a4a',
        water: '#c97c68', waterShine: '#ffe7a3', isNight: false
      };
    }
    if (wv.weather === 'RAIN') {
      return {
        top: '#5d7389', mid: '#8ca3b8', bot: '#bfd0df',
        farHill: '#546b7d', midHill: '#4c6d69', nearHill: '#486c58',
        water: '#628399', waterShine: '#d4e6f2', isNight: false
      };
    }
    if (wv.weather === 'SNOW') {
      return {
        top: '#89b3da', mid: '#c6e0f7', bot: '#eef7ff',
        farHill: '#7d9db8', midHill: '#8ea9ba', nearHill: '#cfe3f5',
        water: '#8eb6d4', waterShine: '#ffffff', isNight: false
      };
    }
    if (wv.weather === 'FOG_CLOUD') {
      return {
        top: '#9fb4c7', mid: '#cedbe6', bot: '#edf3f8',
        farHill: '#7e939f', midHill: '#6c8b82', nearHill: '#5f8769',
        water: '#86adc0', waterShine: '#f4f9fc', isNight: false
      };
    }
    if (wv.timePhase === 'morning') {
      return {
        top: '#78bdf0', mid: '#c2e6fb', bot: '#fff0d1',
        farHill: '#5b8a82', midHill: '#558b6f', nearHill: '#639b66',
        water: '#6ebae0', waterShine: '#fff6d6', isNight: false
      };
    }
    return {
      top: '#63b4f0', mid: '#b5e1fc', bot: '#eaf6ff',
      farHill: '#53867c', midHill: '#4d8a68', nearHill: '#639e62',
      water: '#5cb3de', waterShine: '#fffbe6', isNight: false
    };
  }

  // 공통 하늘 장식: 밤하늘 별·초승달 / 낮 구름 / 운해 / 눈발·빗방울
  function buildSkyAtmosphereSvg(wv) {
    let out = '';
    if (wv.timePhase === 'night') {
      const stars = [
        [52, 26, 1.8], [108, 42, 1.2], [176, 22, 2.0], [238, 38, 1.3],
        [312, 20, 1.9], [388, 34, 1.4], [456, 24, 2.1], [520, 44, 1.3],
        [586, 28, 1.8], [142, 62, 1.2], [492, 66, 1.4], [280, 56, 1.1]
      ];
      out += `<g class="lm-stars">`;
      stars.forEach(([x, y, r], i) => {
        out += `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff7c2" opacity="${i % 2 === 0 ? 0.92 : 0.65}" />`;
      });
      // 초승달
      out += `
        <g transform="translate(556,42)">
          <circle cx="0" cy="0" r="14" fill="#fff3b0" opacity="0.95" />
          <circle cx="6" cy="-3" r="12" fill="#1b254a" />
        </g>`;
      out += `</g>`;
    } else if (wv.weather === 'RAIN') {
      out += `
        <g opacity="0.72" fill="#d9e4ee">
          <ellipse cx="145" cy="44" rx="58" ry="18" />
          <ellipse cx="330" cy="36" rx="74" ry="20" />
          <ellipse cx="520" cy="48" rx="64" ry="18" />
        </g>
        <g class="lm-rain-streaks" stroke="rgba(232,245,255,0.68)" stroke-width="1.3">
          ${Array.from({ length: 18 }, (_, i) => {
            const x = 24 + i * 35;
            const y = 24 + (i % 3) * 32;
            return `<line x1="${x}" y1="${y}" x2="${x - 10}" y2="${y + 28}" />`;
          }).join('')}
        </g>`;
    } else {
      out += `
        <g class="lm-clouds" fill="#ffffff" opacity="${wv.weather === 'SNOW' ? '0.88' : '0.78'}">
          <path d="M84,54 Q96,38 116,44 Q130,30 150,42 Q166,42 168,54 Z" />
          <path d="M446,48 Q460,32 482,38 Q498,26 518,38 Q536,38 538,48 Z" />
        </g>`;
    }

    // 운해(안개·흐림 또는 부귀·백운 아침 산자락 운해)
    if (wv.weather === 'FOG_CLOUD') {
      out += `
        <g class="lm-fog-bands" opacity="0.62" fill="#ffffff">
          <ellipse cx="160" cy="148" rx="150" ry="20" />
          <ellipse cx="470" cy="156" rx="170" ry="22" />
        </g>`;
    }
    return out;
  }

  // ==================== 11개 읍·면별 고밀도 SVG 랜드마크 씬 빌더 ====================
  function buildTownSceneSvg(branchId, pal, wv) {
    const isSnow = wv.weather === 'SNOW';
    const isNight = pal.isNight;
    const warmGlow = isNight ? '1' : '0';

    switch (branchId) {
      // 1) 진안읍: 쫑긋 솟은 마이산 암마이봉·수마이봉 + 고원 읍내 풍경
      case 'jinan':
        return `
          <!-- 먼 산맥 -->
          <path d="M0,175 Q110,120 220,152 T460,136 Q560,122 640,158 L640,260 L0,260 Z" fill="${pal.farHill}" opacity="0.72" />
          <!-- 마이산 수마이봉(좌) & 암마이봉(우) 쌍봉 실루엣 -->
          <path d="M48,196 L128,128 Q166,46 202,118 L244,132 Q292,32 346,116 L418,176 L640,180 L640,260 L0,260 Z" fill="${pal.midHill}" stroke="#35251a" stroke-width="1.4" />
          ${isSnow ? `
            <path d="M148,88 Q166,46 184,84 L173,94 L166,86 L157,96 Z" fill="#ffffff" opacity="0.94" />
            <path d="M270,84 Q292,32 318,78 L303,92 L292,82 L280,94 Z" fill="#ffffff" opacity="0.94" />
          ` : ''}
          <!-- 진안 고원 읍내 아기자기한 지붕 실루엣 -->
          <g fill="${isNight ? '#2a334d' : '#d89b6a'}" stroke="#3c271a" stroke-width="1.2">
            <rect x="424" y="154" width="28" height="22" rx="2" fill="${isNight ? '#242e48' : '#fff2dc'}" />
            <polygon points="420,155 438,141 456,155" fill="${isNight ? '#394669' : '#c86a4b'}" />
            <rect x="462" y="148" width="34" height="28" rx="2" fill="${isNight ? '#202a42' : '#fcebd0'}" />
            <polygon points="458,149 479,134 500,149" fill="${isNight ? '#44537a' : '#d68246'}" />
            <rect x="506" y="156" width="26" height="20" rx="2" fill="${isNight ? '#26304a' : '#fff3df'}" />
            <polygon points="503,157 519,144 535,157" fill="${isNight ? '#3a496e' : '#b85d43'}" />
            ${isNight ? `
              <rect x="431" y="160" width="5" height="6" fill="#ffe066" />
              <rect x="441" y="160" width="5" height="6" fill="#ffe066" />
              <rect x="470" y="156" width="6" height="7" fill="#ffd43b" />
              <rect x="482" y="156" width="6" height="7" fill="#ffd43b" />
              <rect x="514" y="162" width="5" height="6" fill="#ffe066" />
            ` : ''}
          </g>
          <path d="M0,186 Q210,164 420,182 T640,178 L640,360 L0,360 Z" fill="${pal.nearHill}" />`;

      // 2) 마령면: 남부마이산 기암절벽 + 신비로운 탑사 돌탑 군락 (야간 경관 조명!)
      case 'maryeong':
        return `
          <!-- 남부마이산 거대한 암벽 능선 -->
          <path d="M0,182 Q70,88 150,74 Q220,62 282,126 Q356,42 438,88 Q528,118 640,164 L640,260 L0,260 Z" fill="${pal.farHill}" />
          <!-- 마이산 기암절벽 & 타포니 질감 -->
          <path d="M24,192 L82,92 Q132,48 188,92 L248,162 L322,158 Q386,74 446,112 L528,184 L640,190 L640,260 L0,260 Z" fill="${pal.midHill}" stroke="#35251a" stroke-width="1.4" />
          ${isSnow ? `
            <path d="M108,76 Q132,48 164,74 L148,84 L132,76 L118,86 Z" fill="#ffffff" opacity="0.93" />
            <path d="M366,104 Q396,76 426,102 L408,112 L392,104 L378,114 Z" fill="#ffffff" opacity="0.92" />
          ` : ''}
          <!-- 탑사 신비로운 돌탑 군락 5기 -->
          <g stroke="#3c2d23" stroke-width="1.3">
            ${isNight ? `
              <circle cx="152" cy="148" r="36" fill="rgba(255,216,110,0.28)" />
              <circle cx="294" cy="136" r="46" fill="rgba(255,216,110,0.34)" />
              <circle cx="472" cy="152" r="34" fill="rgba(255,216,110,0.26)" />
            ` : ''}
            <!-- 좌측 소탑 2기 -->
            <path d="M106,184 L116,142 L122,122 L128,142 L138,184 Z" fill="${isSnow ? '#cfd8e3' : '#9c9286'}" />
            <path d="M138,186 L146,126 L154,96 L162,126 L170,186 Z" fill="${isSnow ? '#dce5f0' : '#aba194'}" />
            <!-- 중앙 천지탑 대형 돌탑 -->
            <path d="M266,188 L279,122 L294,76 L309,122 L322,188 Z" fill="${isSnow ? '#e2eaf3' : '#b7ada0'}" />
            <line x1="274" y1="154" x2="314" y2="154" stroke="#6c6257" />
            <line x1="280" y1="128" x2="308" y2="128" stroke="#6c6257" />
            <line x1="286" y1="104" x2="302" y2="104" stroke="#6c6257" />
            <!-- 우측 돌탑 2기 -->
            <path d="M454,186 L464,132 L472,102 L480,132 L490,186 Z" fill="${isSnow ? '#d8e2ee' : '#a69c8f'}" />
            <path d="M498,188 L506,148 L512,130 L518,148 L526,188 Z" fill="${isSnow ? '#cfd8e3' : '#968c80'}" />
          </g>
          <path d="M0,186 Q320,168 640,188 L640,360 L0,360 Z" fill="${pal.nearHill}" />`;

      // 3) 부귀면: 양옆으로 곧게 뻗은 모래재 메타세쿼이아 가로수길 + 산자락 운해
      case 'bugwi':
        return `
          <!-- 먼 산자락 & 운해 -->
          <path d="M0,168 Q170,96 320,136 T640,132 L640,260 L0,260 Z" fill="${pal.farHill}" />
          <g opacity="0.52" fill="#ffffff">
            <ellipse cx="168" cy="144" rx="132" ry="18" />
            <ellipse cx="476" cy="142" rx="146" ry="19" />
          </g>
          <!-- 원근감 있게 뻗은 모래재 가로수길 도로 -->
          <path d="M0,182 L640,182 L640,360 L0,360 Z" fill="${pal.nearHill}" />
          <polygon points="306,144 334,144 436,246 204,246" fill="${isNight ? '#3a4254' : '#8b8378'}" />
          <line x1="320" y1="148" x2="320" y2="236" stroke="#fff0b8" stroke-width="2" stroke-dasharray="8 8" opacity="0.75" />
          <!-- 양옆으로 우뚝 솟은 메타세쿼이아 가로수 열 (좌 5그루 · 우 5그루) -->
          ${[
            [268, 152, 0.52], [232, 162, 0.68], [186, 174, 0.86], [126, 186, 1.06], [56, 198, 1.24],
            [372, 152, 0.52], [408, 162, 0.68], [454, 174, 0.86], [514, 186, 1.06], [584, 198, 1.24]
          ].map(([x, y, s], i) => {
            const foliage = isSnow ? '#d8e9f8' : (isNight ? '#214236' : (i % 2 === 0 ? '#4b864c' : '#6ca157'));
            const trunk = '#6c472c';
            return `
              <g transform="translate(${x},${y}) scale(${s})">
                <rect x="-4" y="-18" width="8" height="22" fill="${trunk}" />
                <polygon points="0,-108 -22,-54 22,-54" fill="${foliage}" stroke="#2d472c" stroke-width="1.2" />
                <polygon points="0,-84 -26,-32 26,-32" fill="${foliage}" stroke="#2d472c" stroke-width="1.2" />
                <polygon points="0,-60 -29,-14 29,-14" fill="${foliage}" stroke="#2d472c" stroke-width="1.2" />
                ${isSnow ? `<polygon points="0,-108 -12,-82 12,-82" fill="#ffffff" />` : ''}
              </g>`;
          }).join('')}
          ${isNight ? `
            <circle cx="238" cy="176" r="14" fill="rgba(255,220,120,0.45)" />
            <circle cx="402" cy="176" r="14" fill="rgba(255,220,120,0.45)" />
          ` : ''}`;

      // 4) 용담면: 탁 트인 용담호의 잔잔한 윤슬 물결 + 댐 수변 + 정자(태고정) 실루엣
      case 'yongdam':
        return `
          <!-- 호수 너머 잔잔한 산맥 -->
          <path d="M0,148 Q140,86 290,124 T560,104 L640,128 L640,210 L0,210 Z" fill="${pal.farHill}" />
          <!-- 탁 트인 용담호 수면 -->
          <rect x="0" y="138" width="640" height="100" fill="${pal.water}" />
          <!-- 반짝이는 윤슬 물결 -->
          <g stroke="${pal.waterShine}" stroke-width="2" stroke-linecap="round" opacity="0.72">
            <line x1="78" y1="156" x2="132" y2="156" />
            <line x1="210" y1="168" x2="296" y2="168" />
            <line x1="340" y1="154" x2="408" y2="154" />
            <line x1="468" y1="172" x2="546" y2="172" />
            <line x1="142" y1="184" x2="220" y2="184" />
            <line x1="378" y1="186" x2="452" y2="186" />
          </g>
          <!-- 우측 용담댐 수변 둑 & 좌측 태고정 전통 정자 언덕 -->
          <path d="M0,182 Q125,134 226,184 L226,260 L0,260 Z" fill="${pal.midHill}" />
          <g transform="translate(132,148)" stroke="#35251a" stroke-width="1.4">
            ${isNight ? `<circle cx="0" cy="-16" r="34" fill="rgba(255,220,120,0.34)" />` : ''}
            <rect x="-24" y="-6" width="48" height="8" fill="#8b5a2b" />
            <rect x="-18" y="-26" width="4" height="20" fill="#7a4522" />
            <rect x="14" y="-26" width="4" height="20" fill="#7a4522" />
            <path d="M-34,-24 Q0,-34 34,-24 L22,-36 Q0,-44 -22,-36 Z" fill="${isSnow ? '#e9f3fc' : '#3a4a4f'}" />
            <path d="M-22,-36 L0,-48 L22,-36 Z" fill="${isSnow ? '#ffffff' : '#2d3b40'}" />
            ${isNight ? `<circle cx="0" cy="-17" r="4" fill="#ffe066" />` : ''}
          </g>
          <!-- 우측 수변 댐 라인 -->
          <path d="M440,148 L640,148 L640,164 L424,164 Z" fill="${isSnow ? '#dce8f5' : '#cfd5dc'}" stroke="#4a5560" stroke-width="1.2" />
          <path d="M0,196 Q320,178 640,196 L640,360 L0,360 Z" fill="${pal.nearHill}" />`;

      // 5) 주천면: 운일암반일암 거대한 기암괴석 계곡 + 양 봉우리를 잇는 구름다리(출렁다리)!
      case 'jucheon':
        return `
          <!-- 깊은 계곡 원경 -->
          <path d="M0,166 Q320,108 640,166 L640,260 L0,260 Z" fill="${pal.farHill}" opacity="0.7" />
          <!-- 좌·우 거대한 기암괴석 봉우리 -->
          <path d="M0,210 L0,76 L72,62 L138,108 L184,174 L184,260 L0,260 Z" fill="${pal.midHill}" stroke="#332820" stroke-width="1.5" />
          <path d="M640,210 L640,70 L562,56 L496,104 L452,174 L452,260 L640,260 Z" fill="${pal.midHill}" stroke="#332820" stroke-width="1.5" />
          ${isSnow ? `
            <polygon points="0,76 72,62 110,88 54,94 0,88" fill="#ffffff" opacity="0.92" />
            <polygon points="640,70 562,56 522,86 584,92 640,84" fill="#ffffff" opacity="0.92" />
          ` : ''}
          <!-- 운일암반일암 구름다리(출렁다리)! -->
          <g stroke="${isNight ? '#ffe066' : '#c94a38'}" fill="none">
            <!-- 양쪽 주탑 -->
            <rect x="128" y="76" width="8" height="44" fill="${isNight ? '#e6b84c' : '#b84232'}" stroke="#3c2218" stroke-width="1.2" />
            <rect x="504" y="72" width="8" height="46" fill="${isNight ? '#e6b84c' : '#b84232'}" stroke="#3c2218" stroke-width="1.2" />
            <!-- 현수 메인 케이블 -->
            <path d="M132,78 Q320,152 508,74" stroke-width="2.6" />
            <path d="M132,114 Q320,158 508,112" stroke="#6c492d" stroke-width="4.2" />
            <!-- 수직 현수 와이어 & 야간 경관 전구 -->
            ${Array.from({ length: 13 }, (_, i) => {
              const t = (i + 1) / 14;
              const x = 132 + t * 376;
              const yTop = (1 - t) * (1 - t) * 78 + 2 * (1 - t) * t * 152 + t * t * 74;
              const yBot = (1 - t) * (1 - t) * 114 + 2 * (1 - t) * t * 158 + t * t * 112;
              return `<line x1="${x.toFixed(1)}" y1="${yTop.toFixed(1)}" x2="${x.toFixed(1)}" y2="${yBot.toFixed(1)}" stroke-width="1.1" opacity="0.85" />` +
                (isNight ? `<circle cx="${x.toFixed(1)}" cy="${yTop.toFixed(1)}" r="2.8" fill="#fff3a1" stroke="none" />` : '');
            }).join('')}
          </g>
          <!-- 아래 청정 계곡물과 화강암 바위 -->
          <path d="M168,184 Q320,164 472,184 L520,238 L120,238 Z" fill="${pal.water}" />
          <ellipse cx="222" cy="196" rx="28" ry="12" fill="#8b969c" stroke="#3c3c3c" stroke-width="1.2" />
          <ellipse cx="422" cy="194" rx="32" ry="13" fill="#7d888e" stroke="#3c3c3c" stroke-width="1.2" />
          <path d="M0,202 Q320,186 640,202 L640,360 L0,360 Z" fill="${pal.nearHill}" />`;

      // 6) 정천면: 울창한 운장산·학동 생태 숲길 + 맑게 흐르는 계곡물
      case 'jeongcheon':
        return `
          <!-- 운장산 웅장한 능선 -->
          <path d="M0,152 Q160,64 318,108 Q476,58 640,136 L640,260 L0,260 Z" fill="${pal.farHill}" />
          <!-- 울창한 학동 생태 편백·소나무 숲 -->
          <g fill="${isSnow ? '#cfe4f5' : (isNight ? '#1b3a2e' : '#326b48')}" stroke="#1f3b28" stroke-width="1.1">
            ${Array.from({ length: 14 }, (_, i) => {
              const tx = 20 + i * 46;
              const ty = 178 + (i % 3) * 6;
              const h = 48 + (i % 4) * 14;
              return `<polygon points="${tx},${ty - h} ${tx - 20},${ty} ${tx + 20},${ty}" />`;
            }).join('')}
          </g>
          <!-- 맑은 계곡물 & 생태 목조 산책로 -->
          <path d="M0,184 Q320,168 640,184 L640,360 L0,360 Z" fill="${pal.nearHill}" />
          <path d="M240,174 Q316,184 282,226 L362,226 Q388,184 312,174 Z" fill="${pal.water}" opacity="0.88" />
          <path d="M126,184 Q188,176 244,186" stroke="#c89252" stroke-width="5" fill="none" />`;

      // 7) 성수면: 고즈넉한 성수산 산세 + 왕의 숲 노송·바위 + 전통 산사(상이암)
      case 'seongsu':
        return `
          <path d="M0,162 Q170,72 340,118 Q500,66 640,144 L640,260 L0,260 Z" fill="${pal.farHill}" />
          <path d="M0,182 Q220,122 440,164 T640,166 L640,260 L0,260 Z" fill="${pal.midHill}" />
          <!-- 성수산 산자락 전통 산사(상이암) -->
          <g transform="translate(468,144)" stroke="#332218" stroke-width="1.3">
            ${isNight ? `<circle cx="0" cy="-14" r="38" fill="rgba(255,216,110,0.34)" />` : ''}
            <rect x="-32" y="-14" width="64" height="22" fill="${isNight ? '#3a2d24' : '#f5e4c8'}" />
            <path d="M-44,-14 Q0,-34 44,-14 L30,-28 Q0,-40 -30,-28 Z" fill="${isSnow ? '#edf6ff' : '#3a424a'}" />
            <rect x="-10" y="-6" width="20" height="14" fill="${isNight ? '#ffd43b' : '#7a4b25'}" />
          </g>
          <!-- 왕의 숲 굽은 노송 소나무 & 바위 -->
          <g transform="translate(154,174)">
            <ellipse cx="0" cy="4" rx="44" ry="16" fill="#7c7d78" stroke="#3c3c38" stroke-width="1.3" />
            <path d="M-6,0 Q-16,-28 6,-48" stroke="#6c4529" stroke-width="7" fill="none" stroke-linecap="round" />
            <ellipse cx="10" cy="-54" rx="34" ry="13" fill="${isSnow ? '#e4f1fc' : '#2e6340'}" stroke="#1c3b27" stroke-width="1.2" />
            <ellipse cx="-14" cy="-44" rx="24" ry="10" fill="${isSnow ? '#e4f1fc' : '#3a754d'}" stroke="#1c3b27" stroke-width="1.2" />
          </g>
          <path d="M0,192 Q320,174 640,192 L640,360 L0,360 Z" fill="${pal.nearHill}" />`;

      // 8) 백운면: 섬진강 발원지 데미샘 깊은 원시림 + 맑은 샘터 연못
      case 'baegun':
        return `
          <path d="M0,148 Q180,68 350,110 T640,126 L640,260 L0,260 Z" fill="${pal.farHill}" />
          <!-- 깊은 원시림 겹겹이 나무 실루엣 -->
          <g fill="${isSnow ? '#d3e6f7' : (isNight ? '#19362d' : '#2f6c4f')}">
            ${Array.from({ length: 12 }, (_, i) => {
              const x = 28 + i * 54;
              const y = 148 + (i % 3) * 10;
              return `<circle cx="${x}" cy="${y}" r="${26 + (i % 2) * 8}" />`;
            }).join('')}
          </g>
          <path d="M0,178 Q320,158 640,178 L640,360 L0,360 Z" fill="${pal.nearHill}" />
          <!-- 데미샘 맑은 발원지 연못 & 반짝이는 물방울 -->
          <ellipse cx="320" cy="186" rx="132" ry="26" fill="${pal.water}" stroke="#3e6d6c" stroke-width="1.5" />
          <ellipse cx="320" cy="184" rx="76" ry="11" fill="none" stroke="${pal.waterShine}" stroke-width="1.6" opacity="0.72" />
          <ellipse cx="320" cy="184" rx="34" ry="5" fill="none" stroke="${pal.waterShine}" stroke-width="1.5" opacity="0.88" />
          <!-- 샘터 바위에서 떨어지는 맑은 물줄기 -->
          <ellipse cx="222" cy="166" rx="28" ry="14" fill="#7d8a86" stroke="#3a4240" stroke-width="1.3" />
          <path d="M236,164 Q248,174 244,184" stroke="#d8f5ff" stroke-width="3.5" fill="none" stroke-linecap="round" />`;

      // 9) 동향면: 여유로운 구량천 강변 + 천반산 절벽 실루엣
      case 'donghyang':
        return `
          <!-- 천반산 웅장한 절벽 실루엣 -->
          <path d="M0,176 L0,118 L112,86 L192,92 L248,158 L380,156 Q490,112 640,148 L640,260 L0,260 Z" fill="${pal.farHill}" stroke="#352b22" stroke-width="1.4" />
          <path d="M60,96 L112,86 L186,92 L168,158 L76,164 Z" fill="${pal.midHill}" opacity="0.85" />
          ${isSnow ? `<polygon points="94,88 188,92 174,104 98,102" fill="#ffffff" opacity="0.92" />` : ''}
          <!-- 푸른 동향 들녘 & 굽이치는 구량천 강변 -->
          <path d="M0,174 Q320,158 640,174 L640,360 L0,360 Z" fill="${pal.nearHill}" />
          <path d="M0,192 Q180,172 340,196 T640,188 L640,224 Q460,234 300,214 T0,222 Z" fill="${pal.water}" />
          <line x1="120" y1="198" x2="210" y2="198" stroke="${pal.waterShine}" stroke-width="2" opacity="0.7" />
          <line x1="410" y1="204" x2="510" y2="204" stroke="${pal.waterShine}" stroke-width="2" opacity="0.7" />`;

      // 10) 상전면: 금강 상류 호반을 따라 이어지는 드라이브 도로 + 망향의 동산 언덕
      case 'sangjeon':
        return `
          <path d="M0,146 Q170,84 340,126 T640,114 L640,220 L0,220 Z" fill="${pal.farHill}" />
          <!-- 금강 상류 넓은 호반 -->
          <rect x="0" y="138" width="640" height="78" fill="${pal.water}" />
          <g stroke="${pal.waterShine}" stroke-width="1.8" opacity="0.7">
            <line x1="90" y1="154" x2="178" y2="154" />
            <line x1="360" y1="162" x2="466" y2="162" />
            <line x1="210" y1="176" x2="294" y2="176" />
          </g>
          <!-- 우측 망향의 동산 수변 언덕 & 기념비 -->
          <path d="M380,176 Q490,116 640,160 L640,230 L380,230 Z" fill="${pal.midHill}" />
          <rect x="518" y="114" width="8" height="32" fill="#ece6da" stroke="#4a4035" stroke-width="1.2" />
          ${isNight ? `<circle cx="522" cy="116" r="18" fill="rgba(255,224,120,0.38)" />` : ''}
          <!-- 호반을 따라 굽이치는 드라이브 도로 & 가로등 -->
          <path d="M0,186 Q220,164 430,186 T640,180 L640,360 L0,360 Z" fill="${pal.nearHill}" />
          <path d="M0,192 Q220,172 440,194 T640,188" stroke="#6f7278" stroke-width="12" fill="none" />
          <path d="M0,192 Q220,172 440,194 T640,188" stroke="#ffe599" stroke-width="1.8" stroke-dasharray="10 8" fill="none" />
          ${isNight ? `
            <circle cx="150" cy="176" r="12" fill="rgba(255,232,130,0.52)" />
            <circle cx="340" cy="180" r="12" fill="rgba(255,232,130,0.52)" />
            <circle cx="515" cy="184" r="12" fill="rgba(255,232,130,0.52)" />
          ` : ''}`;

      // 11) 안천면: 천연기념물 노거수 숲(보한숲) 고목 군락 + 용담 최상류 평화로운 들녘
      case 'ancheon':
      default:
        return `
          <path d="M0,154 Q180,96 360,132 T640,126 L640,240 L0,240 Z" fill="${pal.farHill}" />
          <!-- 용담댐 최상류 잔잔한 수변 -->
          <rect x="0" y="148" width="640" height="44" fill="${pal.water}" opacity="0.78" />
          <path d="M0,176 Q320,160 640,176 L640,360 L0,360 Z" fill="${pal.nearHill}" />
          <!-- 천연기념물 보한숲 웅장한 노거수(고목) 군락 -->
          ${[
            [118, 178, 1.15], [218, 172, 0.92], [444, 172, 1.0], [540, 180, 1.2]
          ].map(([tx, ty, s], idx) => {
            const crown = isSnow ? '#e2f0fc' : (isNight ? '#1e4234' : (idx % 2 === 0 ? '#3f7d49' : '#539454'));
            return `
              <g transform="translate(${tx},${ty}) scale(${s})">
                <path d="M-8,6 Q-6,-18 -14,-34 M8,6 Q6,-18 14,-34 M0,6 L0,-36" stroke="#5c3b20" stroke-width="7" fill="none" stroke-linecap="round" />
                <circle cx="0" cy="-46" r="28" fill="${crown}" stroke="#27472c" stroke-width="1.3" />
                <circle cx="-22" cy="-38" r="20" fill="${crown}" stroke="#27472c" stroke-width="1.3" />
                <circle cx="22" cy="-38" r="20" fill="${crown}" stroke="#27472c" stroke-width="1.3" />
                ${isNight ? `<circle cx="0" cy="-10" r="14" fill="rgba(255,224,120,0.34)" />` : ''}
              </g>`;
          }).join('')}`;
    }
  }

  // 매장 뒷벽 대형 파노라마 통창(테라스 뷰) 프레임 + 유리 반사광
  function buildPanoramicWindowFrameSvg(wv) {
    const mullion = wv.timePhase === 'night' ? '#241c17' : '#3a281d';
    return `
      <!-- 유리창 은은한 대각선 반사광 -->
      <g opacity="0.13" fill="#ffffff" pointer-events="none">
        <polygon points="88,0 132,0 64,195 20,195" />
        <polygon points="442,0 474,0 406,195 374,195" />
      </g>
      <!-- 대형 파노라마 통창 상단 처마·기둥 프레임 (하단 데크·건물은 절대 가리지 않음!) -->
      <g pointer-events="none">
        <rect x="0" y="0" width="640" height="8" fill="${mullion}" />
        <rect x="0" y="0" width="7" height="206" fill="${mullion}" opacity="0.88" />
        <rect x="633" y="0" width="7" height="206" fill="${mullion}" opacity="0.88" />
        <rect x="210" y="0" width="4" height="172" fill="${mullion}" opacity="0.42" />
        <rect x="426" y="0" width="4" height="172" fill="${mullion}" opacity="0.42" />
      </g>`;
  }

  function buildLandmarkBackdropSvg(branchId) {
    const wv = getVisualWeather();
    const pal = getSkyPalette(wv);
    const uid = `sky_${branchId}_${wv.timePhase}_${wv.weather}`;
    return `
      <svg class="fr-landmark-svg" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="${pal.top}" />
            <stop offset="52%" stop-color="${pal.mid}" />
            <stop offset="100%" stop-color="${pal.bot}" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="640" height="360" fill="url(#${uid})" />
        ${buildSkyAtmosphereSvg(wv)}
        ${buildTownSceneSvg(branchId, pal, wv)}
        ${buildPanoramicWindowFrameSvg(wv)}
      </svg>`;
  }

  function getViewBadgeText(branchId) {
    const entry = LANDMARK_VIEW_LABELS[branchId];
    if (entry) return `🪟 ${entry.badge}`;
    const br = FRANCHISE_BRANCH_MAP[branchId];
    return br ? `🪟 ${br.town} · ${br.landmark}` : '🪟 진안고원 뷰';
  }

  // 부드러운 크로스페이드 배경 전환 컨트롤러
  let currentRenderedKey = '';
  let activeSlotIdx = 0;

  function updateStageBackdrop(containerEl, branchId, force = false) {
    if (!containerEl) return;
    const wv = getVisualWeather();
    const key = `${branchId}|${wv.timePhase}|${wv.weather}`;
    if (!force && key === currentRenderedKey) return;
    currentRenderedKey = key;

    const layers = containerEl.querySelectorAll('.fr-bg-layer');
    if (layers.length < 2) {
      containerEl.innerHTML = buildLandmarkBackdropSvg(branchId);
      return;
    }

    const nextIdx = activeSlotIdx === 0 ? 1 : 0;
    const nextLayer = layers[nextIdx];
    const prevLayer = layers[activeSlotIdx];

    nextLayer.innerHTML = buildLandmarkBackdropSvg(branchId);
    // 다음 프레임에 부드럽게 크로스페이드 전환
    requestAnimationFrame(() => {
      nextLayer.classList.add('is-visible');
      prevLayer.classList.remove('is-visible');
      activeSlotIdx = nextIdx;
    });
  }

  global.CBLandmarks = {
    LANDMARK_VIEW_LABELS,
    getViewBadgeText,
    buildLandmarkBackdropSvg,
    updateStageBackdrop
  };
})(window);
