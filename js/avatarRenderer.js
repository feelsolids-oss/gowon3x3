// ============================================================================
// js/avatarRenderer.js — 5레이어 120×120 아바타 & 파트너 펫 SVG/이미지 합성 렌더러
// (헤어 동적 염색 + 모자 레이어 분리 + 미니 44×44 프로필 + 퍼즐 중 애니메이션 일시정지)
// ============================================================================

(function (global) {
  'use strict';

  const AvatarCfg = global.CBAvatarConfig;
  let animationsPaused = false;
  const loadedImgUrls = new Set();
  const failedImgUrls = new Set();

  // 기본 브라운 헤어 PNG(#7B5138 기준)에 대한 8색상 실시간 CSS 염색 필터 프리셋
  const HAIR_COLOR_FILTER_MAP = {
    '#4A3222': 'brightness(0.74) saturate(1.08) contrast(1.06)',
    '#1E1E24': 'saturate(0.18) brightness(0.42) contrast(1.22)',
    '#D49B4B': 'hue-rotate(10deg) saturate(1.32) brightness(1.28) contrast(0.96)',
    '#8E949E': 'saturate(0.14) brightness(1.18) contrast(0.95)',
    '#8B2635': 'hue-rotate(-32deg) saturate(1.55) brightness(0.84) contrast(1.08)',
    '#F2A6B8': 'hue-rotate(-38deg) saturate(1.25) brightness(1.38) contrast(0.92)',
    '#6CC4A1': 'hue-rotate(128deg) saturate(1.15) brightness(1.24) contrast(0.95)',
    '#2E5B9A': 'hue-rotate(188deg) saturate(1.48) brightness(0.86) contrast(1.10)'
  };

  function rgbToHsl(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
      else if (max === gn) h = ((bn - rn) / d + 2) * 60;
      else h = ((rn - gn) / d + 4) * 60;
    }
    return { h, s, l };
  }

  function getHairColorFilter(hex) {
    const norm = AvatarCfg ? AvatarCfg.normalizeHairColor(hex) : String(hex || '#D49B4B').toUpperCase();
    if (HAIR_COLOR_FILTER_MAP[norm]) return HAIR_COLOR_FILTER_MAP[norm];
    const { r, g, b } = hexToRgb(norm);
    const hsl = rgbToHsl(r, g, b);
    const hueShift = Math.round(hsl.h - 25);
    const sat = Math.max(0.12, Math.min(2.0, +(hsl.s / 0.38).toFixed(2)));
    const bri = Math.max(0.38, Math.min(1.55, +(hsl.l / 0.36).toFixed(2)));
    return `hue-rotate(${hueShift}deg) saturate(${sat}) brightness(${bri})`;
  }

  function _onImgLoad(imgEl) {
    if (!imgEl) return;
    const src = imgEl.getAttribute('data-av-src') || imgEl.getAttribute('src') || '';
    if (src) loadedImgUrls.add(src);
    imgEl.classList.add('is-loaded');
    const slot = imgEl.closest('.av-layer-slot, .av-thumb-img-wrap');
    if (slot) {
      slot.classList.add('has-img');
      const svgFallback = slot.querySelector('.av-layer-svg, .av-thumb-fallback');
      if (svgFallback) svgFallback.remove();
    }
    if (imgEl.classList.contains('is-layer-hair')) {
      const charWrap = imgEl.closest('.av-char-layers');
      const backHair = charWrap ? charWrap.querySelector('.is-layer-back-hair') : null;
      if (backHair) backHair.remove();
    }
  }

  function _onImgError(imgEl) {
    if (!imgEl) return;
    const src = imgEl.getAttribute('data-av-src') || imgEl.getAttribute('src') || '';
    if (src) failedImgUrls.add(src);
    imgEl.remove();
  }

  function escapeAttr(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function hexToRgb(hex) {
    const clean = String(hex || '#D49B4B').replace('#', '');
    const full = clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean.padEnd(6, '0').slice(0, 6);
    const num = parseInt(full, 16);
    if (!Number.isFinite(num)) return { r: 212, g: 155, b: 75 };
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  }

  function rgbToHex(r, g, b) {
    const cl = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return `#${cl(r)}${cl(g)}${cl(b)}`.toUpperCase();
  }

  function mixHex(hexA, hexB, ratio) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    const t = Math.max(0, Math.min(1, ratio));
    return rgbToHex(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t);
  }

  function buildHairShades(baseHex) {
    const base = AvatarCfg ? AvatarCfg.normalizeHairColor(baseHex) : (baseHex || '#D49B4B');
    return {
      base,
      light: mixHex(base, '#FFFFFF', 0.28),
      dark: mixHex(base, '#1A0F0A', 0.34),
      stroke: mixHex(base, '#1F1108', 0.62)
    };
  }

  // -------------------- 1) 뒷머리 레이어 (염색 반영) --------------------
  function renderBackHairSvg(hairId, shades) {
    if (hairId === 'hair_twin_braids') {
      return `
        <g class="av-svg-back-hair" fill="${shades.base}" stroke="${shades.stroke}" stroke-width="2.2" stroke-linejoin="round">
          <ellipse cx="33" cy="63" rx="8" ry="12" fill="${shades.dark}" />
          <circle cx="31" cy="74" r="5.5" />
          <path d="M28,68 H35" stroke="#E07A5F" stroke-width="2.6" stroke-linecap="round" />
          <ellipse cx="87" cy="63" rx="8" ry="12" fill="${shades.dark}" />
          <circle cx="89" cy="74" r="5.5" />
          <path d="M85,68 H92" stroke="#E07A5F" stroke-width="2.6" stroke-linecap="round" />
        </g>`;
    }
    if (hairId === 'hair_fluffy_wave') {
      return `
        <g class="av-svg-back-hair" fill="${shades.dark}" stroke="${shades.stroke}" stroke-width="2.2">
          <circle cx="33" cy="53" r="11" />
          <circle cx="87" cy="53" r="11" />
          <circle cx="37" cy="64" r="8" />
          <circle cx="83" cy="64" r="8" />
        </g>`;
    }
    return '';
  }

  // -------------------- 2) 의상 & 바디 레이어 --------------------
  function renderOutfitSvg(outfitId, isPortrait) {
    const yOff = isPortrait ? 2 : 0;
    let bodyInner = '';
    if (outfitId === 'outfit_brew_apron') {
      bodyInner = `
        <!-- 셔츠 소매 & 인사하는 손 -->
        <path d="M39,73 Q31,79 34,88 L43,88 Z" fill="#F6EFE2" stroke="#4A2C18" stroke-width="2.1" />
        <path d="M81,73 Q92,70 95,62" fill="none" stroke="#FFE3C8" stroke-width="6.5" stroke-linecap="round" />
        <path d="M81,73 Q92,70 95,62" fill="none" stroke="#4A2C18" stroke-width="2.1" stroke-linecap="round" />
        <circle cx="96" cy="60" r="4.2" fill="#FFE3C8" stroke="#4A2C18" stroke-width="1.9" />
        <path d="M42,71 Q60,67 78,71 L82,99 H38 Z" fill="#F6EFE2" stroke="#4A2C18" stroke-width="2.2" stroke-linejoin="round" />
        <!-- 브루랩 에스프레소 앞치마 -->
        <path d="M46,73 H74 L77,100 H43 Z" fill="#7F5539" stroke="#4A2C18" stroke-width="2.2" stroke-linejoin="round" />
        <path d="M51,71 V76 M69,71 V76" stroke="#582F0E" stroke-width="2.6" stroke-linecap="round" />
        <rect x="51" y="85" width="18" height="10" rx="2.5" fill="#653D22" stroke="#4A2C18" stroke-width="1.6" />
        <rect x="63" y="78" width="10" height="5.2" rx="1.5" fill="#FFF8E7" stroke="#4A2C18" stroke-width="1.2" />
        <!-- 테이크아웃 커피컵 -->
        <g transform="translate(38, 79)">
          <path d="M1,3 H11 L9.8,14 H2.2 Z" fill="#FFFDF9" stroke="#4A2C18" stroke-width="1.7" />
          <rect x="1.6" y="6.2" width="8.8" height="4.2" fill="#B07D52" />
          <rect x="0" y="1.2" width="12" height="2.6" rx="1.2" fill="#EDE0D4" stroke="#4A2C18" stroke-width="1.5" />
          <circle cx="1.5" cy="9" r="3.4" fill="#FFE3C8" stroke="#4A2C18" stroke-width="1.6" />
        </g>`;
    } else if (outfitId === 'outfit_farmer_overall') {
      bodyInner = `
        <path d="M40,72 Q31,79 34,89 L43,89 Z" fill="#F4A261" stroke="#4A2C18" stroke-width="2.1" />
        <path d="M80,72 Q89,79 86,89 L77,89 Z" fill="#F4A261" stroke="#4A2C18" stroke-width="2.1" />
        <path d="M42,71 Q60,67 78,71 L80,98 H40 Z" fill="#F4A261" stroke="#4A2C18" stroke-width="2.2" />
        <path d="M46,76 H74 L77,100 H43 Z" fill="#3D5A80" stroke="#293241" stroke-width="2.2" stroke-linejoin="round" />
        <path d="M49,71 V78 M71,71 V78" stroke="#3D5A80" stroke-width="3.4" stroke-linecap="round" />
        <circle cx="49" cy="78" r="1.8" fill="#FFD166" />
        <circle cx="71" cy="78" r="1.8" fill="#FFD166" />
        <rect x="52" y="84" width="16" height="9" rx="3" fill="#2B4566" stroke="#293241" stroke-width="1.5" />`;
    } else if (outfitId === 'outfit_hiker_jacket') {
      bodyInner = `
        <path d="M39,72 Q30,80 34,90 L44,90 Z" fill="#7F8F69" stroke="#3B2314" stroke-width="2.1" />
        <path d="M81,72 Q90,80 86,90 L76,90 Z" fill="#7F8F69" stroke="#3B2314" stroke-width="2.1" />
        <path d="M41,72 Q60,68 79,72 L82,99 H38 Z" fill="#8FA377" stroke="#3B2314" stroke-width="2.2" stroke-linejoin="round" />
        <path d="M55,72 H65 V99 H55 Z" fill="#F2E8CF" stroke="#3B2314" stroke-width="1.6" />
        <rect x="43" y="83" width="9" height="9" rx="2" fill="#6B7D57" stroke="#3B2314" stroke-width="1.5" />
        <rect x="68" y="83" width="9" height="9" rx="2" fill="#6B7D57" stroke="#3B2314" stroke-width="1.5" />
        <!-- 등산 머플러 -->
        <path d="M45,70 Q60,77 75,70 Q76,75 60,78 Q44,75 45,70 Z" fill="#D95D39" stroke="#3B2314" stroke-width="1.8" />`;
    } else {
      // outfit_basic_tee
      bodyInner = `
        <path d="M40,73 Q31,80 35,89 L44,89 Z" fill="#FFF3D6" stroke="#4A2C18" stroke-width="2.1" />
        <path d="M80,73 Q89,80 85,89 L76,89 Z" fill="#FFF3D6" stroke="#4A2C18" stroke-width="2.1" />
        <circle cx="35" cy="90" r="3.6" fill="#FFE3C8" stroke="#4A2C18" stroke-width="1.8" />
        <circle cx="85" cy="90" r="3.6" fill="#FFE3C8" stroke="#4A2C18" stroke-width="1.8" />
        <path d="M43,71 Q60,67 77,71 L80,99 H40 Z" fill="#FFF3D6" stroke="#4A2C18" stroke-width="2.2" stroke-linejoin="round" />
        <circle cx="60" cy="84" r="5.2" fill="#D4A373" stroke="#4A2C18" stroke-width="1.5" />
        <path d="M60,80 Q58,84 60,88" fill="none" stroke="#4A2C18" stroke-width="1.4" />`;
    }

    const legsSvg = isPortrait
      ? ''
      : `
        <rect x="47" y="98" width="10" height="11" rx="3" fill="#3D2B22" stroke="#2B1A12" stroke-width="1.8" />
        <rect x="63" y="98" width="10" height="11" rx="3" fill="#3D2B22" stroke="#2B1A12" stroke-width="1.8" />
        <ellipse cx="51" cy="110" rx="7" ry="3.8" fill="#8D5B3C" stroke="#2B1A12" stroke-width="1.8" />
        <ellipse cx="69" cy="110" rx="7" ry="3.8" fill="#8D5B3C" stroke="#2B1A12" stroke-width="1.8" />`;

    return `<g class="av-svg-outfit" transform="translate(0, ${yOff})">
      <rect x="54" y="63" width="12" height="10" rx="4" fill="#FFE3C8" stroke="#4A2C18" stroke-width="2" />
      ${legsSvg}
      ${bodyInner}
    </g>`;
  }

  // -------------------- 3) 얼굴 & 표정 레이어 --------------------
  function renderHeadAndFaceSvg(faceId, hideHeadBase) {
    const headBase = hideHeadBase
      ? ''
      : `
        <circle cx="34" cy="52" r="5.2" fill="#FFE3C8" stroke="#4A2C18" stroke-width="2.1" />
        <circle cx="86" cy="52" r="5.2" fill="#FFE3C8" stroke="#4A2C18" stroke-width="2.1" />
        <rect x="35" y="25" width="50" height="43" rx="21" fill="#FFE6CE" stroke="#4A2C18" stroke-width="2.3" />
        <ellipse cx="44" cy="56" rx="4.6" ry="2.5" fill="#F7A8A0" opacity="0.62" />
        <ellipse cx="76" cy="56" rx="4.6" ry="2.5" fill="#F7A8A0" opacity="0.62" />`;

    let expr = '';
    if (faceId === 'face_focus') {
      expr = `
        <path d="M42,42 L52,45 M78,42 L68,45" stroke="#4A2C18" stroke-width="2.3" stroke-linecap="round" />
        <ellipse cx="47" cy="50" rx="4.4" ry="4.8" fill="#3B2314" />
        <ellipse cx="73" cy="50" rx="4.4" ry="4.8" fill="#3B2314" />
        <circle cx="45.6" cy="48.4" r="1.7" fill="#FFFFFF" />
        <circle cx="71.6" cy="48.4" r="1.7" fill="#FFFFFF" />
        <path d="M48.5,51.6 L50,53 L48.5,54.2" fill="#FFD166" />
        <path d="M56,59 Q60,57.5 64,59" fill="none" stroke="#4A2C18" stroke-width="2.2" stroke-linecap="round" />`;
    } else if (faceId === 'face_wink') {
      expr = `
        <path d="M43,43 Q47,40.5 51,43 M69,42.5 Q73,40 77,42.5" fill="none" stroke="#4A2C18" stroke-width="2" stroke-linecap="round" />
        <ellipse cx="47" cy="50" rx="4.3" ry="4.7" fill="#4A2C18" />
        <circle cx="45.7" cy="48.4" r="1.7" fill="#FFFFFF" />
        <path d="M68.5,50 Q73,46.2 77.5,50" fill="none" stroke="#4A2C18" stroke-width="2.5" stroke-linecap="round" />
        <path d="M54.5,57.5 Q60,63.5 65.5,57.5 Z" fill="#F28482" stroke="#4A2C18" stroke-width="1.9" stroke-linejoin="round" />`;
    } else if (faceId === 'face_sleepy') {
      expr = `
        <path d="M43,44 Q47,46 51,44 M69,44 Q73,46 77,44" fill="none" stroke="#4A2C18" stroke-width="1.9" stroke-linecap="round" />
        <path d="M42.5,50.5 Q47,53.5 51.5,50.5" fill="none" stroke="#4A2C18" stroke-width="2.4" stroke-linecap="round" />
        <path d="M68.5,50.5 Q73,53.5 77.5,50.5" fill="none" stroke="#4A2C18" stroke-width="2.4" stroke-linecap="round" />
        <circle cx="60" cy="59" r="2.3" fill="#F28482" stroke="#4A2C18" stroke-width="1.7" />`;
    } else {
      // face_smile
      expr = `
        <path d="M43,42.5 Q47,40.5 51,42.5 M69,42.5 Q73,40.5 77,42.5" fill="none" stroke="#4A2C18" stroke-width="1.9" stroke-linecap="round" />
        <ellipse cx="47" cy="49.8" rx="4.4" ry="4.9" fill="#58311A" />
        <ellipse cx="73" cy="49.8" rx="4.4" ry="4.9" fill="#58311A" />
        <circle cx="45.5" cy="48.1" r="1.8" fill="#FFFFFF" />
        <circle cx="71.5" cy="48.1" r="1.8" fill="#FFFFFF" />
        <circle cx="48.5" cy="51.6" r="0.9" fill="#FFE6A7" />
        <circle cx="74.5" cy="51.6" r="0.9" fill="#FFE6A7" />
        <path d="M54.5,57.2 Q60,63.5 65.5,57.2 Z" fill="#F28482" stroke="#4A2C18" stroke-width="1.9" stroke-linejoin="round" />`;
    }
    return `<g class="av-svg-face">${headBase}${expr}</g>`;
  }

  // -------------------- 4) 앞머리/베이스 헤어 레이어 (염색 반영) --------------------
  function renderFrontHairSvg(hairId, shades) {
    if (hairId === 'hair_twin_braids') {
      return `
        <g class="av-svg-front-hair" stroke="${shades.stroke}" stroke-width="2.2" stroke-linejoin="round">
          <path d="M33,48 Q32,19 60,19 Q88,19 87,48 Q83,39 78,43 L75,35 L70,43 L64,34 L59,43 L53,34 L48,43 L42,35 L38,44 Z" fill="${shades.base}" />
          <path d="M44,27 Q60,22 76,27" fill="none" stroke="${shades.light}" stroke-width="3" stroke-linecap="round" opacity="0.82" />
        </g>`;
    }
    if (hairId === 'hair_fluffy_wave') {
      return `
        <g class="av-svg-front-hair" stroke="${shades.stroke}" stroke-width="2.2" stroke-linejoin="round">
          <path d="M31,47 Q27,34 36,26 Q42,16 54,18 Q60,13 68,18 Q80,16 84,27 Q93,34 89,47 Q83,40 77,44 Q72,37 66,43 Q60,36 53,43 Q46,37 41,44 Z" fill="${shades.base}" />
          <path d="M42,27 Q52,22 61,26 M63,25 Q72,22 79,27" fill="none" stroke="${shades.light}" stroke-width="2.8" stroke-linecap="round" opacity="0.8" />
        </g>`;
    }
    if (hairId === 'hair_vroom_cap' || hairId === 'hair_straw_hat' || hairId === 'hair_beret') {
      // 모자 아래로 자연스럽게 내려오는 염색 앞머리·옆머리 레이어 (모자와 완전 분리!)
      return `
        <g class="av-svg-front-hair" stroke="${shades.stroke}" stroke-width="2.1" stroke-linejoin="round">
          <path d="M34,37 H86 L87,49 Q82,42 78,45 L73,38 L67,45 L60,38 L53,45 L46,38 L41,45 Q36,42 33,49 Z" fill="${shades.base}" />
          <path d="M43,40 H77" stroke="${shades.light}" stroke-width="2.2" stroke-linecap="round" opacity="0.65" />
        </g>`;
    }
    // hair_neat_brown & hair_ginseng_band 공통 풍성한 단정 헤어
    return `
      <g class="av-svg-front-hair" stroke="${shades.stroke}" stroke-width="2.2" stroke-linejoin="round">
        <path d="M31,46 Q30,21 57,18 Q61,12 65,18 Q89,20 89,46 L83,42 L79,45 L74,36 L67,44 L61,35 L54,44 L47,36 L41,45 L36,42 Z" fill="${shades.base}" />
        <path d="M43,27 Q59,21 76,27" fill="none" stroke="${shades.light}" stroke-width="3.2" stroke-linecap="round" opacity="0.82" />
      </g>`;
  }

  // -------------------- 5) 모자/헤어액세서리 독립 레이어 (고유 색상 유지!) --------------------
  function renderHatSvg(hairId) {
    if (hairId === 'hair_vroom_cap') {
      return `
        <g class="av-svg-hat" stroke="#3B2314" stroke-width="2.2" stroke-linejoin="round">
          <path d="M34,36 Q35,16 60,16 Q85,16 86,36 Z" fill="#7F5539" />
          <path d="M43,35 Q45,18 60,18 Q75,18 77,35 Z" fill="#FFF8EA" />
          <path d="M27,36 Q46,29 74,36 Q52,41 27,36 Z" fill="#653D22" />
          <!-- 커피부릉 미니 커피잔 로고 -->
          <path d="M56,24 H64 L63,30 H57 Z" fill="#7F5539" stroke="#3B2314" stroke-width="1.4" />
        </g>`;
    }
    if (hairId === 'hair_straw_hat') {
      return `
        <g class="av-svg-hat" stroke="#5C3A18" stroke-width="2.1" stroke-linejoin="round">
          <ellipse cx="60" cy="34" rx="37" ry="8.5" fill="#E9C46A" />
          <path d="M39,33 Q40,15 60,15 Q80,15 81,33 Z" fill="#F4D58D" />
          <path d="M39,30 Q60,34 81,30" fill="none" stroke="#C94A38" stroke-width="4.2" />
        </g>`;
    }
    if (hairId === 'hair_beret') {
      return `
        <g class="av-svg-hat" stroke="#3B2314" stroke-width="2.2" stroke-linejoin="round">
          <path d="M33,35 Q30,18 57,16 Q88,15 89,31 Q88,37 62,36 Z" fill="#6F452B" />
          <path d="M58,13 L61,17" stroke="#3B2314" stroke-width="2.6" stroke-linecap="round" />
          <path d="M36,35 H84" stroke="#3B2314" stroke-width="2.8" stroke-linecap="round" />
        </g>`;
    }
    if (hairId === 'hair_ginseng_band') {
      return `
        <g class="av-svg-hat" stroke="#2D4A1E" stroke-width="2" stroke-linejoin="round">
          <path d="M36,38 Q60,22 84,38" fill="none" stroke="#8C5327" stroke-width="3.4" stroke-linecap="round" />
          <path d="M60,26 V15" stroke="#4D9028" stroke-width="2.6" stroke-linecap="round" />
          <path d="M60,17 Q47,8 46,18 Q51,23 60,17 Z" fill="#7AE582" />
          <path d="M60,17 Q73,8 74,18 Q69,23 60,17 Z" fill="#52B788" />
        </g>`;
    }
    return '';
  }

  // -------------------- 6) 파트너 펫 레이어 --------------------
  function renderPetSvg(petId, compact) {
    if (!petId || petId === 'pet_none') return '';
    const tr = compact ? 'translate(86, 76) scale(0.76)' : 'translate(101, 52) scale(0.88)';
    if (petId === 'pet_mini_hipmangi') {
      return `
        <g class="av-svg-pet av-anim-pet" transform="${tr}">
          <path d="M0,-15 Q-8,-23 -10,-16 Q-5,-12 0,-15 Z" fill="#4F772D" stroke="#231815" stroke-width="1.8" />
          <path d="M0,-15 Q8,-23 10,-16 Q5,-12 0,-15 Z" fill="#6A994E" stroke="#231815" stroke-width="1.8" />
          <ellipse cx="0" cy="0" rx="14" ry="15" fill="#433A3F" stroke="#231815" stroke-width="2.1" />
          <circle cx="-4.8" cy="-1.5" r="1.9" fill="#FFFDF7" />
          <circle cx="4.8" cy="-1.5" r="1.9" fill="#FFFDF7" />
          <ellipse cx="-7" cy="2" rx="2.2" ry="1.2" fill="#F28482" opacity="0.65" />
          <ellipse cx="7" cy="2" rx="2.2" ry="1.2" fill="#F28482" opacity="0.65" />
          <path d="M-2.5,2.5 Q0,5 2.5,2.5" fill="none" stroke="#FFFDF7" stroke-width="1.6" stroke-linecap="round" />
        </g>`;
    }
    if (petId === 'pet_mini_ppamangi') {
      return `
        <g class="av-svg-pet av-anim-pet" transform="${tr}">
          <path d="M0,-15 Q-7,-22 -9,-15 M0,-15 Q7,-22 9,-15" fill="none" stroke="#40916C" stroke-width="2.4" stroke-linecap="round" />
          <ellipse cx="0" cy="0" rx="13.5" ry="15" fill="#E63946" stroke="#3B1D14" stroke-width="2.1" />
          <circle cx="-4.5" cy="-1.5" r="1.8" fill="#2B1810" />
          <circle cx="4.5" cy="-1.5" r="1.8" fill="#2B1810" />
          <path d="M-3,3 Q0,6.5 3,3" fill="none" stroke="#2B1810" stroke-width="1.8" stroke-linecap="round" />
        </g>`;
    }
    if (petId === 'pet_bean_fairy') {
      return `
        <g class="av-svg-pet av-anim-pet" transform="${tr}">
          <ellipse cx="-12" cy="-3" rx="6" ry="4" fill="#E0FBFC" stroke="#4A2C18" stroke-width="1.5" />
          <ellipse cx="12" cy="-3" rx="6" ry="4" fill="#E0FBFC" stroke="#4A2C18" stroke-width="1.5" />
          <ellipse cx="0" cy="0" rx="11" ry="13.5" fill="#7F4F24" stroke="#3B200D" stroke-width="2.1" />
          <path d="M0,-9 Q-3,0 0,9" fill="none" stroke="#3B200D" stroke-width="1.8" stroke-linecap="round" />
          <circle cx="-4" cy="-1" r="1.6" fill="#FFFDF7" />
          <circle cx="4" cy="-1" r="1.6" fill="#FFFDF7" />
        </g>`;
    }
    if (petId === 'pet_bumbawi_tiger') {
      return `
        <g class="av-svg-pet av-anim-pet" transform="${tr}">
          <circle cx="-9" cy="-10" r="4.5" fill="#F79D36" stroke="#3B2314" stroke-width="1.9" />
          <circle cx="9" cy="-10" r="4.5" fill="#F79D36" stroke="#3B2314" stroke-width="1.9" />
          <ellipse cx="0" cy="0" rx="14" ry="13" fill="#F9AE42" stroke="#3B2314" stroke-width="2.1" />
          <path d="M-4,-11 H4 M-6,-8 H6 M-13,-1 H-9 M9,-1 H13" stroke="#3B2314" stroke-width="1.8" stroke-linecap="round" />
          <ellipse cx="0" cy="3.5" rx="6.5" ry="4.5" fill="#FFF8EA" />
          <circle cx="-4.6" cy="-1" r="1.8" fill="#2B1810" />
          <circle cx="4.6" cy="-1" r="1.8" fill="#2B1810" />
          <path d="M-2,2.5 L0,4.2 L2,2.5" fill="none" stroke="#3B2314" stroke-width="1.6" stroke-linecap="round" />
        </g>`;
    }
    return '';
  }

  function buildLayerSlotHtml(layerName, imgSrc, fallbackSvgInner, opts = {}) {
    const vb = opts.vb || '-6 4 132 114';
    const size = opts.size || 164;
    const extraCls = opts.extraCls ? ` ${opts.extraCls}` : '';
    const imgStyle = opts.filter ? ` style="filter:${escapeAttr(opts.filter)};"` : '';
    const hasSrc = Boolean(imgSrc) && !failedImgUrls.has(imgSrc);
    const isLoaded = hasSrc && loadedImgUrls.has(imgSrc);
    const slotCls = `av-layer-slot is-layer-${escapeAttr(layerName)}${extraCls}${isLoaded ? ' has-img' : ''}`;
    const svgHtml = (!isLoaded && fallbackSvgInner)
      ? `<svg class="av-layer-svg" viewBox="${vb}" width="${size}" height="${size}" aria-hidden="true">${fallbackSvgInner}</svg>`
      : '';
    const imgHtml = hasSrc
      ? `<img class="av-img-layer is-layer-${escapeAttr(layerName)}${isLoaded ? ' is-loaded' : ''}" src="${escapeAttr(imgSrc)}" data-av-src="${escapeAttr(imgSrc)}" alt="" width="256" height="256" loading="lazy" decoding="async"${imgStyle} onload="window.CBAvatarRenderer&&window.CBAvatarRenderer._onImgLoad(this)" onerror="window.CBAvatarRenderer&&window.CBAvatarRenderer._onImgError(this)" />`
      : '';
    if (!svgHtml && !imgHtml) return '';
    return `<div class="${slotCls}">${svgHtml}${imgHtml}</div>`;
  }

  // -------------------- 통합 아바타 HTML 합성 (PNG 우선 + 미존재 파츠 SVG 폴백) --------------------
  function renderAvatarHtml(rawConfig, options = {}) {
    const mode = options.mode || 'mini'; // 'stage' | 'mini' | 'podium'
    const size = Number(options.size) || (mode === 'stage' ? 164 : mode === 'podium' ? 68 : 44);
    const seed = options.seed || '';
    const cfg = AvatarCfg
      ? AvatarCfg.sanitizeAvatarConfig(rawConfig, seed)
      : (rawConfig || {});

    const shades = buildHairShades(cfg.hairColor);
    const hairFilter = getHairColorFilter(cfg.hairColor);
    const framePart = AvatarCfg ? AvatarCfg.getFramePart(cfg) : { id: 'frame_wood' };
    const facePart = AvatarCfg ? AvatarCfg.getPartById(cfg.face) : null;
    const hairPart = AvatarCfg ? AvatarCfg.getPartById(cfg.hair) : null;
    const outfitPart = AvatarCfg ? AvatarCfg.getPartById(cfg.outfit) : null;
    const petPart = AvatarCfg ? AvatarCfg.getPartById(cfg.pet) : null;

    const isPortrait = mode === 'mini';
    const vb = isPortrait ? '18 10 84 78' : '-6 4 132 114';
    const pauseCls = animationsPaused ? 'av-paused' : '';
    const frameCls = `is-${escapeAttr(framePart.id || 'frame_wood')}`;
    const zoomedCls = options.zoomed ? 'is-zoomed' : '';
    const floatCls = mode === 'stage' ? 'av-anim-float' : '';

    const baseImgSrc = AvatarCfg ? AvatarCfg.AVATAR_BASE_IMG : null;
    const faceImgSrc = facePart ? (facePart.imgSrc || facePart.imageUrl || null) : null;
    const outfitImgSrc = outfitPart ? (outfitPart.imgSrc || outfitPart.imageUrl || null) : null;

    // 모자/머리띠 착용 시에도 직전 기본 헤어(baseHair)를 아래 레이어에 유지하고 위에 모자만 분리 중첩
    const isHatEquipped = Boolean(hairPart && hairPart.hasHat);
    const baseHairPart = isHatEquipped
      ? ((AvatarCfg && AvatarCfg.getPartById(cfg.baseHair || 'hair_neat_brown')) || (AvatarCfg && AvatarCfg.getPartById('hair_neat_brown')) || null)
      : hairPart;
    const activeHairId = baseHairPart ? baseHairPart.id : 'hair_neat_brown';
    const hairImgSrc = baseHairPart
      ? (baseHairPart.hairSrc || baseHairPart.imgSrc || baseHairPart.imageUrl || null)
      : (hairPart ? (hairPart.hairSrc || null) : null);
    const hatImgSrc = isHatEquipped
      ? (hairPart.hatSrc || hairPart.hatImageUrl || hairPart.imgSrc || hairPart.imageUrl || null)
      : null;

    const petImgSrc = petPart && petPart.id !== 'pet_none'
      ? (petPart.imgSrc || petPart.imageUrl || null)
      : null;
    const frameImgSrc = framePart && mode !== 'stage'
      ? (framePart.imgSrc || framePart.imageUrl || null)
      : null;

    const stageFrameHtml = mode === 'stage'
      ? `<div class="av-stage-frame-bg ${frameCls}" aria-hidden="true"></div>`
      : '';
    const stageShadowHtml = mode === 'stage'
      ? `<svg class="av-stage-shadow" viewBox="${vb}" width="${size}" height="${size}" aria-hidden="true"><ellipse cx="60" cy="111" rx="34" ry="6.5" fill="rgba(92, 52, 22, 0.18)" /></svg>`
      : '';

    const baseLayer = buildLayerSlotHtml('base', baseImgSrc, '', { vb, size });
    const needsBackHairFallback = !hairImgSrc || failedImgUrls.has(hairImgSrc);
    const backHairLayer = needsBackHairFallback
      ? buildLayerSlotHtml('back-hair', null, renderBackHairSvg(activeHairId, shades), { vb, size })
      : '';
    const faceLayer = buildLayerSlotHtml('face', faceImgSrc, renderHeadAndFaceSvg(cfg.face, false), { vb, size });
    const outfitLayer = buildLayerSlotHtml('outfit', outfitImgSrc, renderOutfitSvg(cfg.outfit, isPortrait), { vb, size });
    const hairLayer = buildLayerSlotHtml('hair', hairImgSrc, renderFrontHairSvg(activeHairId, shades), {
      vb,
      size,
      filter: hairFilter
    });
    const hatLayer = buildLayerSlotHtml('hat', hatImgSrc, renderHatSvg(cfg.hair), { vb, size });
    const petLayer = buildLayerSlotHtml('pet', petImgSrc, renderPetSvg(cfg.pet, isPortrait), {
      vb,
      size,
      extraCls: petPart && petPart.id !== 'pet_none' ? 'av-pet-layer-wrap' : ''
    });
    const frameLayer = buildLayerSlotHtml('frame', frameImgSrc, '', { vb, size });

    return `<div class="av-root av-mode-${escapeAttr(mode)} ${frameCls} ${pauseCls} ${zoomedCls}" style="--av-sz:${size}px;">
      ${stageFrameHtml}
      ${stageShadowHtml}
      <div class="av-layer-stack">
        <div class="av-char-layers ${floatCls}">
          ${baseLayer}
          ${backHairLayer}
          ${faceLayer}
          ${outfitLayer}
          ${hairLayer}
          ${hatLayer}
        </div>
        ${petLayer}
        ${frameLayer}
      </div>
    </div>`;
  }

  // -------------------- 파츠 카드 썸네일 미리보기 (카테고리별 확대 크롭 + 헤어 컬러 실시간 연동!) --------------------
  function buildThumbWithFallbackHtml(category, imgItems, fallbackHtml) {
    const validImgs = (imgItems || []).filter((it) => it && it.src && !failedImgUrls.has(it.src));
    if (!validImgs.length) return fallbackHtml;
    const allLoaded = validImgs.every((it) => loadedImgUrls.has(it.src));
    const imgsHtml = validImgs
      .map((it) => {
        const isLoaded = loadedImgUrls.has(it.src);
        const filterStyle = it.filter ? ` style="filter:${escapeAttr(it.filter)};"` : '';
        return `<img class="av-thumb-img is-cat-${escapeAttr(it.cat || category)}${isLoaded ? ' is-loaded' : ''}" src="${escapeAttr(it.src)}" data-av-src="${escapeAttr(it.src)}" alt="${escapeAttr(it.alt || '')}" width="256" height="256" loading="lazy" decoding="async"${filterStyle} onload="window.CBAvatarRenderer&&window.CBAvatarRenderer._onImgLoad(this)" onerror="window.CBAvatarRenderer&&window.CBAvatarRenderer._onImgError(this)" />`;
      })
      .join('');
    return `<div class="av-thumb-img-wrap is-cat-${escapeAttr(category)}${allLoaded ? ' has-img' : ''}">
      ${allLoaded ? '' : `<div class="av-thumb-fallback">${fallbackHtml}</div>`}
      ${imgsHtml}
    </div>`;
  }

  function renderPartThumbnailHtml(part, currentHairColor) {
    if (!part) return '';
    const shades = buildHairShades(currentHairColor);
    const hairFilter = getHairColorFilter(currentHairColor);

    if (part.category === 'hair') {
      const fallbackSvg = `<svg class="av-thumb-svg" viewBox="18 8 84 74" width="60" height="54" aria-hidden="true">
        ${renderBackHairSvg(part.id, shades)}
        <rect x="35" y="25" width="50" height="42" rx="21" fill="#FFF5E9" stroke="#8C6239" stroke-width="2" stroke-dasharray="3 2" />
        ${renderFrontHairSvg(part.id, shades)}
        ${renderHatSvg(part.id)}
      </svg>`;
      const hairSrc = part.hairSrc || (!part.hasHat ? (part.imgSrc || part.imageUrl) : null);
      const hatSrc = part.hatSrc || part.hatImageUrl || (part.hasHat ? (part.imgSrc || part.imageUrl) : null);
      const imgs = [];
      if (hairSrc) imgs.push({ src: hairSrc, cat: 'hair', filter: hairFilter, alt: part.name });
      if (hatSrc) imgs.push({ src: hatSrc, cat: 'hat', filter: '', alt: part.name });
      return buildThumbWithFallbackHtml('hair', imgs, fallbackSvg);
    }
    if (part.category === 'face') {
      const fallbackSvg = `<svg class="av-thumb-svg" viewBox="24 18 72 56" width="58" height="48" aria-hidden="true">
        ${renderHeadAndFaceSvg(part.id, false)}
      </svg>`;
      return buildThumbWithFallbackHtml('face', [{ src: part.imgSrc || part.imageUrl, cat: 'face', alt: part.name }], fallbackSvg);
    }
    if (part.category === 'outfit') {
      const fallbackSvg = `<svg class="av-thumb-svg" viewBox="22 58 76 56" width="60" height="50" aria-hidden="true">
        ${renderOutfitSvg(part.id, false)}
      </svg>`;
      return buildThumbWithFallbackHtml('outfit', [{ src: part.imgSrc || part.imageUrl, cat: 'outfit', alt: part.name }], fallbackSvg);
    }
    if (part.category === 'pet') {
      if (part.id === 'pet_none') {
        return `<span class="av-thumb-empty">🚫</span>`;
      }
      const fallbackSvg = `<svg class="av-thumb-svg" viewBox="62 24 60 56" width="58" height="50" aria-hidden="true">
        ${renderPetSvg(part.id, false)}
      </svg>`;
      return buildThumbWithFallbackHtml('pet', [{ src: part.imgSrc || part.imageUrl, cat: 'pet', alt: part.name }], fallbackSvg);
    }
    if (part.category === 'frame') {
      const fallbackFrame = `<div class="av-thumb-frame is-${escapeAttr(part.id)}"><span>☕</span></div>`;
      return buildThumbWithFallbackHtml('frame', [{ src: part.imgSrc || part.imageUrl, cat: 'frame', alt: part.name }], fallbackFrame);
    }
    if (part.category === 'title') {
      return `<span class="av-title-pill is-${escapeAttr(part.id)}">${escapeAttr(part.badgeText || part.name)}</span>`;
    }
    return '';
  }

  function renderTitleBadgeHtml(rawConfig, seed = '') {
    if (!AvatarCfg) return '';
    const cfg = AvatarCfg.sanitizeAvatarConfig(rawConfig, seed);
    const t = AvatarCfg.getTitlePart(cfg);
    if (!t) return '';
    return `<span class="av-rank-title-badge is-${escapeAttr(t.id)}">${escapeAttr(t.badgeText || t.name)}</span>`;
  }

  function setPaused(flag) {
    animationsPaused = Boolean(flag);
    if (typeof document !== 'undefined') {
      document.body.classList.toggle('is-avatar-paused', animationsPaused);
    }
  }

  global.CBAvatarRenderer = {
    buildHairShades,
    getHairColorFilter,
    renderAvatarHtml,
    renderPartThumbnailHtml,
    renderTitleBadgeHtml,
    setPaused,
    _onImgLoad,
    _onImgError
  };
})(window);
