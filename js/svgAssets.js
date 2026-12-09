// ============================================================================
// js/svgAssets.js — 커피브루 & 진안고원 사천성 전용 커스텀 SVG 에셋 레지스트리
// - OS별 시스템 이모지 편차 제거 · 외부 무거운 이미지 없이 초고속 60fps 벡터 렌더링
// - 통일된 캐주얼 타이쿤 톤: 둥근 에스프레소 외곽선(#4A3123), 파스텔 + 스페셜티 브라운 + 진안 고원 그린
// - 구성:
//   1) TILES (16종 사천성 타일 고시인성 벡터 일러스트 · viewBox="0 0 64 64")
//   2) UI_ICONS (상단 재화 3종 + 하단 핵심 경영 6종 + 타일 특수 배지 · viewBox="0 0 48 48")
//   3) STRUCTURES (주간 뽑기 SSR '마이산 소원 돌탑 분수대' 외 스페셜 구조물 레이어드 아트워크)
//   4) LANDMARKS (마령 마이산점 남부마이산 탑사 뷰 등 지역 랜드마크 레이어드 SVG)
// ============================================================================

(function (global) {
  'use strict';

  const STROKE = '#4A3123';

  // ==================== 1) 사천성 퍼즐 패 16종 고시인성 커스텀 SVG ====================
  // 각 타일은 배경 틴트·실루엣·색상 대비를 뚜렷하게 차별화 (48장 보드 60fps 최적화 경량 패스)
  const TILE_SVGS = {
    americano: `<svg class="cb-tile-svg" viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="54" rx="14" ry="3.6" fill="rgba(74,49,35,0.16)"/>
      <path d="M36 6 L33 24" stroke="#2B7A9E" stroke-width="4" stroke-linecap="round"/>
      <path d="M18 22 H46 L42 52 Q41.5 55 38 55 H26 Q22.5 55 22 52 Z" fill="#6F3F22" stroke="${STROKE}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M19.5 22 C19.5 15 25 12 32 12 C39 12 44.5 15 44.5 22 Z" fill="#E3F4FC" stroke="${STROKE}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M17 22 H47" stroke="${STROKE}" stroke-width="3" stroke-linecap="round"/>
      <rect x="23" y="27" width="8" height="7" rx="2" fill="#D4EFFA" stroke="#538BA8" stroke-width="1.6"/>
      <rect x="34" y="31" width="7.5" height="7" rx="2" fill="#D4EFFA" stroke="#538BA8" stroke-width="1.6"/>
      <path d="M23 41 H41 L40 48 H24 Z" fill="#FFD43B" stroke="${STROKE}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M24 25 V49" stroke="rgba(255,255,255,0.28)" stroke-width="2.2" stroke-linecap="round"/>
    </svg>`,

    bugwi_meta: `<svg class="cb-tile-svg" viewBox="0 0 64 64" aria-hidden="true">
      <rect x="6" y="8" width="52" height="47" rx="11" fill="#DCF2FF" stroke="${STROKE}" stroke-width="2.4"/>
      <circle cx="32" cy="19" r="5.5" fill="#FFE066"/>
      <path d="M7 39 H57 V45 Q57 54 47 54 H17 Q7 54 7 45 Z" fill="#6BB85C"/>
      <path d="M13 54 L28 36 H36 L51 54 Z" fill="#66707A" stroke="${STROKE}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M32 38 V41 M32 44 V48 M32 51 V53.5" stroke="#FFD43B" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="25" y1="36" x2="25" y2="41" stroke="#6E4427" stroke-width="2.2"/>
      <line x1="39" y1="36" x2="39" y2="41" stroke="#6E4427" stroke-width="2.2"/>
      <path d="M21 37 L25 19 L29 37 Z" fill="#4BA35E" stroke="${STROKE}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M35 37 L39 19 L43 37 Z" fill="#4BA35E" stroke="${STROKE}" stroke-width="1.6" stroke-linejoin="round"/>
      <line x1="15" y1="42" x2="15" y2="51" stroke="#5C361C" stroke-width="3"/>
      <line x1="49" y1="42" x2="49" y2="51" stroke="#5C361C" stroke-width="3"/>
      <path d="M8 44 L15 11 L22 44 Z" fill="#2E7D47" stroke="${STROKE}" stroke-width="2.1" stroke-linejoin="round"/>
      <path d="M42 44 L49 11 L56 44 Z" fill="#2E7D47" stroke="${STROKE}" stroke-width="2.1" stroke-linejoin="round"/>
      <path d="M12 31 L15 17 L18 31 Z M46 31 L49 17 L52 31 Z" fill="#5CC272" opacity="0.65"/>
    </svg>`,

    jinan_cherry: `<svg class="cb-tile-svg" viewBox="0 0 64 64" aria-hidden="true">
      <rect x="6" y="8" width="52" height="47" rx="11" fill="#FFF1F6" stroke="${STROKE}" stroke-width="2.4"/>
      <path d="M7 40 H57 V45 Q57 54 47 54 H17 Q7 54 7 45 Z" fill="#A6D48A"/>
      <path d="M14 54 L28 37 H36 L50 54 Z" fill="#8C7E8A" stroke="${STROKE}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M14 53 Q15 41 19 35 M50 53 Q49 41 45 35" fill="none" stroke="#6E4036" stroke-width="3.6" stroke-linecap="round"/>
      <circle cx="15" cy="24" r="10.5" fill="#FF9EC4" stroke="${STROKE}" stroke-width="2"/>
      <circle cx="49" cy="24" r="10.5" fill="#FF9EC4" stroke="${STROKE}" stroke-width="2"/>
      <circle cx="25" cy="17" r="9.5" fill="#FFB8D4" stroke="${STROKE}" stroke-width="2"/>
      <circle cx="39" cy="17" r="9.5" fill="#FFB8D4" stroke="${STROKE}" stroke-width="2"/>
      <circle cx="32" cy="15" r="7.5" fill="#FFD6E7" stroke="${STROKE}" stroke-width="1.8"/>
      <circle cx="19" cy="31" r="7" fill="#FF85B3" stroke="${STROKE}" stroke-width="1.8"/>
      <circle cx="45" cy="31" r="7" fill="#FF85B3" stroke="${STROKE}" stroke-width="1.8"/>
      <circle cx="27" cy="29" r="2.2" fill="#FF6B9E"/>
      <circle cx="36" cy="33" r="2.2" fill="#FF85B3"/>
      <circle cx="31" cy="44" r="2" fill="#FFB8D4"/>
      <circle cx="36" cy="49" r="1.8" fill="#FFD6E7"/>
      <circle cx="26" cy="50" r="1.8" fill="#FF9EC4"/>
    </svg>`,

    latte: `<svg class="cb-tile-svg" viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="31" cy="53" rx="19" ry="4.5" fill="rgba(74,49,35,0.16)"/>
      <path d="M47 26 H52 C55.5 26 57.5 29 57.5 33 C57.5 37 55.5 40 52 40 H47" fill="none" stroke="${STROKE}" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M47 26 H52 C55.5 26 57.5 29 57.5 33 C57.5 37 55.5 40 52 40 H47" fill="none" stroke="#FFF4E3" stroke-width="1.8" stroke-linecap="round"/>
      <circle cx="30" cy="33" r="20" fill="#FFF4E3" stroke="${STROKE}" stroke-width="2.8"/>
      <circle cx="30" cy="33" r="15" fill="#B87643" stroke="#854E24" stroke-width="1.6"/>
      <path d="M30 43 C21 36.5 19.5 29 24.2 25.8 C27.2 23.8 29.4 26.2 30 28.4 C30.6 26.2 32.8 23.8 35.8 25.8 C40.5 29 39 36.5 30 43 Z" fill="#FFFDF8"/>
      <path d="M25 22 Q29 20 34 22" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="2" stroke-linecap="round"/>
    </svg>`,

    kim_junghoon: `<svg class="cb-tile-svg" viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="59" rx="18" ry="3.2" fill="rgba(45,65,90,0.16)"/>
      <path d="M13 58 C13.5 47 19 42.5 32 42.5 C45 42.5 50.5 47 51 58 Z" fill="#3B9AE1" stroke="${STROKE}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M21 44 L23 58 M43 44 L41 58" stroke="#FFD43B" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M26 43 Q32 48 38 43" fill="#FFFDF7" stroke="${STROKE}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M32 49 L33.2 51.4 L35.8 51.8 L33.9 53.6 L34.4 56.1 L32 54.9 L29.6 56.1 L30.1 53.6 L28.2 51.8 L30.8 51.4 Z" fill="#FFE066" stroke="#9C6B00" stroke-width="1.1" stroke-linejoin="round"/>
      <circle cx="16.5" cy="30.5" r="3.6" fill="#FFD9B8" stroke="${STROKE}" stroke-width="2"/>
      <circle cx="47.5" cy="30.5" r="3.6" fill="#FFD9B8" stroke="${STROKE}" stroke-width="2"/>
      <circle cx="32" cy="29.5" r="15.2" fill="#FFE1C4" stroke="${STROKE}" stroke-width="2.4"/>
      <path d="M16.5 29 C16 17 22.5 11.5 32 11.5 C41.5 11.5 48 17 47.5 29 C45 23.5 41.5 21 37.5 23.5 C34.5 20.5 29.5 20.5 26.5 23.5 C22.5 21 19 23.5 16.5 29 Z" fill="#3B2820" stroke="${STROKE}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M30 11.8 Q33 6.5 37.5 9.5 Q34.5 10.8 34 12.2" fill="#3B2820" stroke="${STROKE}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M23 16.5 Q29 14.5 36 16" fill="none" stroke="#6E4E3E" stroke-width="1.8" stroke-linecap="round" opacity="0.7"/>
      <circle cx="26" cy="30.5" r="2.6" fill="#2A1B14"/>
      <circle cx="25.2" cy="29.6" r="0.95" fill="#FFFFFF"/>
      <circle cx="38" cy="30.5" r="2.6" fill="#2A1B14"/>
      <circle cx="37.2" cy="29.6" r="0.95" fill="#FFFFFF"/>
      <ellipse cx="21.8" cy="34.6" rx="2.6" ry="1.6" fill="#FF9AA8" opacity="0.65"/>
      <ellipse cx="42.2" cy="34.6" rx="2.6" ry="1.6" fill="#FF9AA8" opacity="0.65"/>
      <path d="M27.2 35.5 Q32 41.2 36.8 35.5 Z" fill="#D9535F" stroke="${STROKE}" stroke-width="1.7" stroke-linejoin="round"/>
      <path d="M28.8 36.1 Q32 37.2 35.2 36.1" stroke="#FFFFFF" stroke-width="1.5" stroke-linecap="round"/>
    </svg>`,

    kim_junghyo: `<svg class="cb-tile-svg" viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="59" rx="18" ry="3.2" fill="rgba(90,45,65,0.16)"/>
      <circle cx="13.5" cy="28" r="7.2" fill="#4A2E20" stroke="${STROKE}" stroke-width="2.2"/>
      <circle cx="50.5" cy="28" r="7.2" fill="#4A2E20" stroke="${STROKE}" stroke-width="2.2"/>
      <path d="M14 58 C14.5 47 20 42.5 32 42.5 C44 42.5 49.5 47 50 58 Z" fill="#FF7AA8" stroke="${STROKE}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M22 44 Q27 50 32 45.5 Q37 50 42 44 L38 42.5 H26 Z" fill="#FFFFFF" stroke="${STROKE}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M29 48.5 L32 46.5 L35 48.5 L32 51.5 Z" fill="#E84368" stroke="${STROKE}" stroke-width="1.4" stroke-linejoin="round"/>
      <circle cx="32" cy="29.5" r="15" fill="#FFE2C8" stroke="${STROKE}" stroke-width="2.4"/>
      <path d="M17 28.5 C17 16.5 23 11.5 32 11.5 C41 11.5 47 16.5 47 28.5 C44.5 23 41 21 37 22.5 L35 19.5 L32 23 L29 19.5 L27 22.5 C23 21 19.5 23 17 28.5 Z" fill="#4A2E20" stroke="${STROKE}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M24 16 Q32 14 40 16" fill="none" stroke="#7D533D" stroke-width="1.8" stroke-linecap="round" opacity="0.72"/>
      <circle cx="17.5" cy="22.5" r="3.4" fill="#FFD43B" stroke="${STROKE}" stroke-width="1.7"/>
      <circle cx="46.5" cy="22.5" r="3.4" fill="#FFD43B" stroke="${STROKE}" stroke-width="1.7"/>
      <circle cx="26" cy="30.5" r="2.7" fill="#2A1B14"/>
      <circle cx="25.2" cy="29.5" r="1" fill="#FFFFFF"/>
      <circle cx="38" cy="30.5" r="2.7" fill="#2A1B14"/>
      <circle cx="37.2" cy="29.5" r="1" fill="#FFFFFF"/>
      <ellipse cx="21.5" cy="34.8" rx="2.8" ry="1.7" fill="#FF8FA8" opacity="0.72"/>
      <ellipse cx="42.5" cy="34.8" rx="2.8" ry="1.7" fill="#FF8FA8" opacity="0.72"/>
      <path d="M27.8 35.8 Q32 40.6 36.2 35.8" fill="none" stroke="${STROKE}" stroke-width="2.2" stroke-linecap="round"/>
    </svg>`,

    sandwich: `<svg class="cb-tile-svg" viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="54" rx="22" ry="4" fill="rgba(74,49,35,0.15)"/>
      <path d="M10 38 L32 12 L54 38 Z" fill="#F7D399" stroke="${STROKE}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M16 35 L32 17 L48 35 Z" fill="#FFF4DC"/>
      <path d="M10 38 Q16 34 21 38 Q27 42 32 38 Q38 34 43 38 Q49 42 54 38 V43 H10 Z" fill="#59B251" stroke="${STROKE}" stroke-width="2.1" stroke-linejoin="round"/>
      <rect x="12" y="42.5" width="40" height="5" rx="2.5" fill="#EB4F4F" stroke="${STROKE}" stroke-width="1.8"/>
      <rect x="11" y="47" width="42" height="6.5" rx="3" fill="#E8AE62" stroke="${STROKE}" stroke-width="2.4"/>
      <circle cx="32" cy="25" r="2.2" fill="#D98B32"/>
    </svg>`,

    salad: `<svg class="cb-tile-svg" viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="54" rx="19" ry="4" fill="rgba(74,49,35,0.16)"/>
      <circle cx="22" cy="28" r="10.5" fill="#58AB4E" stroke="${STROKE}" stroke-width="2.2"/>
      <circle cx="42" cy="28" r="10.5" fill="#6BC25E" stroke="${STROKE}" stroke-width="2.2"/>
      <circle cx="32" cy="23" r="10" fill="#82D46E" stroke="${STROKE}" stroke-width="2.2"/>
      <circle cx="24" cy="27" r="4.4" fill="#EB444E" stroke="${STROKE}" stroke-width="1.5"/>
      <circle cx="40" cy="29" r="4.2" fill="#FFD43B" stroke="${STROKE}" stroke-width="1.5"/>
      <circle cx="32" cy="21" r="3.4" fill="#FF8787" stroke="${STROKE}" stroke-width="1.4"/>
      <path d="M11 33 H53 C51 47 43 53 32 53 C21 53 13 47 11 33 Z" fill="#D99B62" stroke="${STROKE}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M16 38 H48" stroke="#FFF4DF" stroke-width="2.2" stroke-linecap="round" opacity="0.65"/>
    </svg>`,

    lemon_ade: `<svg class="cb-tile-svg" viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="55" rx="13" ry="3.5" fill="rgba(74,49,35,0.15)"/>
      <path d="M38 7 L34 25" stroke="#4C9F4E" stroke-width="3.8" stroke-linecap="round"/>
      <path d="M19 19 H45 L41.5 52 Q41 55 37.5 55 H26.5 Q23 55 22.5 52 Z" fill="#FFE65B" stroke="${STROKE}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M21 25 H43" stroke="#FFF9D2" stroke-width="3" stroke-linecap="round"/>
      <circle cx="32" cy="37" r="9.5" fill="#FFF7BA" stroke="#C99212" stroke-width="2.2"/>
      <path d="M32 28 V46 M23 37 H41 M26 31 L38 43 M38 31 L26 43" stroke="#D9A31E" stroke-width="1.5"/>
      <path d="M20 19 C15 14 17 9 23 11 C25 14 23 18 20 19 Z" fill="#5CB85C" stroke="${STROKE}" stroke-width="1.8"/>
      <circle cx="26" cy="27" r="1.8" fill="#FFF"/>
      <circle cx="39" cy="46" r="1.6" fill="#FFF"/>
    </svg>`,

    // 마령고구마 (선명한 자주·자홍색 껍질 통고구마 + 반으로 갈라진 달콤한 황금 군고구마 속살 & 모락모락 김)
    croissant: `<svg class="cb-tile-svg" viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="33" cy="55" rx="21.5" ry="3.8" fill="rgba(74,49,35,0.16)"/>
      <path d="M29 14 C27 10.5 31 8.5 29 5" fill="none" stroke="#F08C00" stroke-width="2.1" stroke-linecap="round" opacity="0.82"/>
      <path d="M37 16 C35 12.5 39 10.5 37 7" fill="none" stroke="#F59F00" stroke-width="2.1" stroke-linecap="round" opacity="0.78"/>
      <path d="M44 19 C42.5 16 45.5 14 44 11" fill="none" stroke="#FAB005" stroke-width="1.8" stroke-linecap="round" opacity="0.7"/>
      <g transform="rotate(-26 25 31)">
        <path d="M6 31 C8 22.5 16 19.5 25 19.5 C34 19.5 42 22.5 44 31 C42 39.5 34 42.5 25 42.5 C16 42.5 8 39.5 6 31 Z" fill="#A61E76" stroke="${STROKE}" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M12 27.5 Q24 22.5 37 27" fill="none" stroke="#E56BB8" stroke-width="2.5" stroke-linecap="round" opacity="0.78"/>
        <circle cx="17" cy="34" r="1.3" fill="#6E104C"/>
        <circle cx="28" cy="35.5" r="1.3" fill="#6E104C"/>
        <path d="M4 31 L7 29.5 L7 32.5 Z M46 31 L43 29.5 L43 32.5 Z" fill="#6E104C" stroke="${STROKE}" stroke-width="1.4" stroke-linejoin="round"/>
      </g>
      <g transform="rotate(8 38 41)">
        <path d="M20 41 C21.5 32.5 29 29 38.5 29 C48 29 55 33 56 41.5 C54.5 50 47.5 53.5 38 53.5 C28.5 53.5 21.5 49.5 20 41 Z" fill="#8C1863" stroke="${STROKE}" stroke-width="2.5" stroke-linejoin="round"/>
        <ellipse cx="38" cy="40.6" rx="14.5" ry="9.6" fill="#FFC914" stroke="#C92A82" stroke-width="1.8"/>
        <ellipse cx="38" cy="40.4" rx="11.5" ry="7.2" fill="#FFE066"/>
        <path d="M30 38.2 Q36 35 44 37.8" fill="none" stroke="#FFF9DB" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="45.5" cy="42.5" r="1.6" fill="#FFF3BF"/>
      </g>
    </svg>`,

    maisan: `<svg class="cb-tile-svg" viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="49" cy="15" r="7" fill="#FFD43B" stroke="#C98A00" stroke-width="1.8"/>
      <path d="M7 49 L21 15 Q24.5 9 28 15 L39 49 Z" fill="#528A5E" stroke="${STROKE}" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M26 49 L39 18 Q42.5 12 46 18 L57 49 Z" fill="#3C6F48" stroke="${STROKE}" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M19 24 L24.5 16 L28 24 Z" fill="#77B082" opacity="0.6"/>
      <path d="M38 26 L42.5 18 L46 26 Z" fill="#5B9468" opacity="0.55"/>
      <rect x="29" y="42" width="6" height="4" rx="1" fill="#D5C4A1" stroke="${STROKE}" stroke-width="1.4"/>
      <rect x="30.2" y="38.5" width="3.6" height="3.5" rx="0.8" fill="#E5D5B5" stroke="${STROKE}" stroke-width="1.3"/>
      <path d="M7 49 Q32 43 57 49 L57 54 H7 Z" fill="#82B86B" stroke="${STROKE}" stroke-width="2.2" stroke-linejoin="round"/>
    </svg>`,

    hongsam: `<svg class="cb-tile-svg" viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="57.5" rx="16" ry="3.2" fill="rgba(74,49,35,0.16)"/>
      <path d="M32 22 C22 12 11 12 9 19 C15 23 23 23 32 22 Z" fill="#58B552" stroke="${STROKE}" stroke-width="2.1" stroke-linejoin="round"/>
      <path d="M32 22 C42 12 53 12 55 19 C49 23 41 23 32 22 Z" fill="#3F993B" stroke="${STROKE}" stroke-width="2.1" stroke-linejoin="round"/>
      <path d="M32 21 V14" stroke="#3D8538" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="27" cy="14.5" r="3.2" fill="#E63946" stroke="${STROKE}" stroke-width="1.6"/>
      <circle cx="37" cy="14.5" r="3.2" fill="#E63946" stroke="${STROKE}" stroke-width="1.6"/>
      <circle cx="32" cy="11.2" r="4.1" fill="#F04452" stroke="${STROKE}" stroke-width="1.8"/>
      <circle cx="30.8" cy="9.9" r="1.1" fill="#FFD6DB"/>
      <path d="M20 36 C13 33 11 29 13 26.5 C15.2 24.5 19.5 28 22 32 Z" fill="#D95A36" stroke="${STROKE}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M44 36 C51 33 53 29 51 26.5 C48.8 24.5 44.5 28 42 32 Z" fill="#D95A36" stroke="${STROKE}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M25 46 C22.5 51 20 54.5 22.5 56.2 C25 57.5 28.5 54 30 48.5 Z" fill="#C94B2B" stroke="${STROKE}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M39 46 C41.5 51 44 54.5 41.5 56.2 C39 57.5 35.5 54 34 48.5 Z" fill="#C94B2B" stroke="${STROKE}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M32 20 C21.5 20 17.5 27.5 18.5 36.5 C19.5 44.5 24 49.5 32 49.5 C40 49.5 44.5 44.5 45.5 36.5 C46.5 27.5 42.5 20 32 20 Z" fill="#E0623B" stroke="${STROKE}" stroke-width="2.5" stroke-linejoin="round"/>
      <ellipse cx="32" cy="34.5" rx="10.5" ry="9.5" fill="#F29E72" opacity="0.45"/>
      <path d="M23 44 Q26 45.5 28 44.5 M36 44.5 Q38 45.5 41 44" fill="none" stroke="#A6381C" stroke-width="1.5" stroke-linecap="round"/>
      <circle cx="26.5" cy="32.5" r="2.8" fill="#2A1710"/>
      <circle cx="25.7" cy="31.5" r="1" fill="#FFFFFF"/>
      <circle cx="37.5" cy="32.5" r="2.8" fill="#2A1710"/>
      <circle cx="36.7" cy="31.5" r="1" fill="#FFFFFF"/>
      <ellipse cx="22.5" cy="36.8" rx="2.7" ry="1.7" fill="#FF92A8" opacity="0.78"/>
      <ellipse cx="41.5" cy="36.8" rx="2.7" ry="1.7" fill="#FF92A8" opacity="0.78"/>
      <path d="M28.2 37.2 Q32 42.2 35.8 37.2 Z" fill="#8C2318" stroke="${STROKE}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M29.8 39.2 Q32 41.2 34.2 39.2" fill="none" stroke="#FF8599" stroke-width="1.6" stroke-linecap="round"/>
    </svg>`,

    apple: `<svg class="cb-tile-svg" viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="55" rx="16" ry="3.6" fill="rgba(74,49,35,0.16)"/>
      <path d="M32 19 V9" stroke="#6B3F21" stroke-width="3.4" stroke-linecap="round"/>
      <path d="M32 13 C39 7 48 9 49 16 C42 19 36 17 32 13 Z" fill="#52AD50" stroke="${STROKE}" stroke-width="2" stroke-linejoin="round"/>
      <path d="M32 19 C22 14 12 22 12 34 C12 46 20 54 27 54 C29.5 54 31 52.8 32 52.8 C33 52.8 34.5 54 37 54 C44 54 52 46 52 34 C52 22 42 14 32 19 Z" fill="#E63946" stroke="${STROKE}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M20 26 C18 30 18 36 21 40" fill="none" stroke="rgba(255,255,255,0.6)" stroke-width="3.2" stroke-linecap="round"/>
    </svg>`,

    heukdwaeji: `<svg class="cb-tile-svg" viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="55" rx="17" ry="3.8" fill="rgba(74,49,35,0.16)"/>
      <polygon points="14,25 18,10 28,19" fill="#3E3A42" stroke="#1E1B21" stroke-width="2.4" stroke-linejoin="round"/>
      <polygon points="50,25 46,10 36,19" fill="#3E3A42" stroke="#1E1B21" stroke-width="2.4" stroke-linejoin="round"/>
      <circle cx="32" cy="35" r="18.5" fill="#4D4854" stroke="#1E1B21" stroke-width="2.6"/>
      <circle cx="24" cy="30" r="3" fill="#FFF"/>
      <circle cx="24.5" cy="30" r="1.4" fill="#1E1B21"/>
      <circle cx="40" cy="30" r="3" fill="#FFF"/>
      <circle cx="39.5" cy="30" r="1.4" fill="#1E1B21"/>
      <circle cx="19" cy="37" r="3" fill="#FF9EB5" opacity="0.5"/>
      <circle cx="45" cy="37" r="3" fill="#FF9EB5" opacity="0.5"/>
      <ellipse cx="32" cy="40" rx="9" ry="6.2" fill="#F7A8BA" stroke="#9C4D60" stroke-width="2"/>
      <circle cx="28.5" cy="40" r="1.9" fill="#592634"/>
      <circle cx="35.5" cy="40" r="1.9" fill="#592634"/>
    </svg>`,

    omija: `<svg class="cb-tile-svg" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 9 C35 14 34 19 32 23" fill="none" stroke="#3F823B" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M32 14 C41 9 49 13 48 20 C41 22 36 19 32 14 Z" fill="#5BB554" stroke="${STROKE}" stroke-width="1.9" stroke-linejoin="round"/>
      <circle cx="24" cy="27" r="6.4" fill="#D92158" stroke="${STROKE}" stroke-width="2"/>
      <circle cx="38" cy="27" r="6.4" fill="#EC366B" stroke="${STROKE}" stroke-width="2"/>
      <circle cx="20" cy="37" r="6.2" fill="#EC366B" stroke="${STROKE}" stroke-width="2"/>
      <circle cx="32" cy="36" r="6.5" fill="#D92158" stroke="${STROKE}" stroke-width="2"/>
      <circle cx="44" cy="37" r="6.2" fill="#C2184C" stroke="${STROKE}" stroke-width="2"/>
      <circle cx="26" cy="47" r="6" fill="#C2184C" stroke="${STROKE}" stroke-width="2"/>
      <circle cx="38" cy="47" r="6" fill="#EC366B" stroke="${STROKE}" stroke-width="2"/>
      <circle cx="22.5" cy="25" r="1.6" fill="#FFD6E4"/>
      <circle cx="36.5" cy="25" r="1.6" fill="#FFD6E4"/>
      <circle cx="30.5" cy="34" r="1.6" fill="#FFD6E4"/>
    </svg>`,

    yongdam: `<svg class="cb-tile-svg" viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="23" fill="#BEE7FA" stroke="${STROKE}" stroke-width="2.6"/>
      <circle cx="43" cy="19" r="4.5" fill="#FFE066"/>
      <path d="M10 35 Q22 21 35 33 T54 34 L54 39 H10 Z" fill="#5BA66B" stroke="#32663D" stroke-width="1.6"/>
      <path d="M10 37 C18 34 26 40 34 37 C42 34 48 39 54 37 A22 22 0 0 1 10 37 Z" fill="#2E8BC0" stroke="#1E5F85" stroke-width="1.6"/>
      <path d="M19 43 Q25 40 31 43 T43 43" fill="none" stroke="#E8F9FF" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M24 49 Q31 46.5 39 49" fill="none" stroke="#E8F9FF" stroke-width="2" stroke-linecap="round"/>
    </svg>`,

    unilam: `<svg class="cb-tile-svg" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M6 50 L19 14 L31 50 Z" fill="#6E7F78" stroke="${STROKE}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M33 50 L46 16 L58 50 Z" fill="#556860" stroke="${STROKE}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M16 24 Q32 30 48 24" fill="none" stroke="#D96B27" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M25 27 C29 34 23 41 27 52 H38 C34 41 40 34 35 27 Z" fill="#4FC3E0" stroke="#1E7B96" stroke-width="1.8"/>
      <path d="M12 52 Q32 46.5 52 52" fill="none" stroke="#228BA8" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M22 52 Q32 49.5 42 52" fill="none" stroke="#D8F8FF" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`,

    gotgam: `<svg class="cb-tile-svg" viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="54" rx="17" ry="3.8" fill="rgba(74,49,35,0.16)"/>
      <ellipse cx="32" cy="37" rx="19" ry="15.5" fill="#ED7424" stroke="${STROKE}" stroke-width="2.6"/>
      <ellipse cx="32" cy="39" rx="11.5" ry="7.5" fill="#FFF7EB" opacity="0.44"/>
      <line x1="32" y1="10" x2="32" y2="19" stroke="${STROKE}" stroke-width="3.4" stroke-linecap="round"/>
      <path d="M22 23 L32 16 L42 23 L37 28 L32 24.5 L27 28 Z" fill="#63462C" stroke="${STROKE}" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="24" cy="32" r="2.2" fill="#FFB36B"/>
    </svg>`,

    hipmangi: `<svg class="cb-tile-svg" viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="59" rx="18" ry="3.2" fill="rgba(45,48,58,0.16)"/>
      <path d="M23 46 H41 V58 H23 Z" fill="#FAF6EC" stroke="#22252E" stroke-width="1.8"/>
      <path d="M32 49.2 V55.5 M32 51.5 L29.4 55.2 M32 51.5 L34.6 55.2" stroke="#C85530" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M13 58 C13.5 49 17.5 45 25 45 L28 58 Z" fill="#4B678E" stroke="#202836" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M51 58 C50.5 49 46.5 45 39 45 L36 58 Z" fill="#4B678E" stroke="#202836" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M18 52 L22 50 M46 52 L42 50" stroke="#7896BF" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M22 22 C16.8 15 15 8 18 5 C21 5 25 11 26.2 19 Z" fill="#32353D" stroke="#1C1E24" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M21 18.8 C18.6 14 18 10 19.3 8.6 C21 9.8 22.8 13.2 23.4 17.8 Z" fill="#676A75"/>
      <path d="M42 22 C47.2 15 49 8 46 5 C43 5 39 11 37.8 19 Z" fill="#32353D" stroke="#1C1E24" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M43 18.8 C45.4 14 46 10 44.7 8.6 C43 9.8 41.2 13.2 40.6 17.8 Z" fill="#676A75"/>
      <ellipse cx="32" cy="31.5" rx="15.5" ry="15" fill="#353840" stroke="#1C1E24" stroke-width="2.4"/>
      <circle cx="32" cy="11.2" r="2.1" fill="#9C2A29" stroke="#1C1E24" stroke-width="1.4"/>
      <path d="M20 20.8 C20 13.2 25.5 11.2 32 11.2 C38.5 11.2 44 13.2 44 20.8 Z" fill="#C43C3A" stroke="#1C1E24" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M32 12.2 V18.8" stroke="#E86D6B" stroke-width="1.3" opacity="0.65"/>
      <path d="M16 21.8 Q32 16.4 48 21.8 Q32 19.6 16 21.8 Z" fill="#9E2928" stroke="#1C1E24" stroke-width="2" stroke-linejoin="round"/>
      <path d="M30.4 20.2 H33.6 L34.3 30.2 H29.7 Z" fill="#FFFFFF"/>
      <path d="M22.5 23.6 Q25.5 22.3 28.2 23.6 M35.8 23.6 Q38.5 22.3 41.5 23.6" fill="none" stroke="#16181D" stroke-width="1.8" stroke-linecap="round"/>
      <ellipse cx="25.8" cy="27.4" rx="2.7" ry="3.2" fill="#FFFFFF" stroke="#1C1E24" stroke-width="1.3"/>
      <circle cx="26.2" cy="27.6" r="1.5" fill="#16181D"/>
      <circle cx="25.4" cy="26.4" r="0.6" fill="#FFFFFF"/>
      <ellipse cx="38.2" cy="27.4" rx="2.7" ry="3.2" fill="#FFFFFF" stroke="#1C1E24" stroke-width="1.3"/>
      <circle cx="37.8" cy="27.6" r="1.5" fill="#16181D"/>
      <circle cx="37.1" cy="26.4" r="0.6" fill="#FFFFFF"/>
      <ellipse cx="32" cy="39" rx="13.2" ry="8.8" fill="#EFE8DA" stroke="#1C1E24" stroke-width="2.2"/>
      <ellipse cx="27.4" cy="36.2" rx="1.7" ry="1.2" transform="rotate(-14 27.4 36.2)" fill="#282A31"/>
      <ellipse cx="36.6" cy="36.2" rx="1.7" ry="1.2" transform="rotate(14 36.6 36.2)" fill="#282A31"/>
      <path d="M25.4 40.5 Q32 46.8 38.6 40.5 Q32 42 25.4 40.5 Z" fill="#C95252" stroke="#1C1E24" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M27.2 41.1 Q32 42.5 36.8 41.1" stroke="#FFFFFF" stroke-width="1.5" stroke-linecap="round"/>
    </svg>`,

    ppamangi: `<svg class="cb-tile-svg" viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="59" rx="18" ry="3.2" fill="rgba(120,25,25,0.16)"/>
      <path d="M18 44 L10 58 H54 L46 44 Z" fill="#23252C" stroke="#14151A" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M20 44 H44 L45.5 58 H18.5 Z" fill="#E32229" stroke="#591114" stroke-width="2.2" stroke-linejoin="round"/>
      <rect x="19.5" y="54" width="25" height="4" rx="1.2" fill="#FAD02C" stroke="#7A5A00" stroke-width="1.3"/>
      <ellipse cx="32" cy="49.5" rx="6.2" ry="4.2" fill="#172342" stroke="#0C1326" stroke-width="1.2"/>
      <path d="M29.4 47.4 V51.6 M34.6 47.4 V51.6 M29.4 49.5 H34.6" stroke="#F03238" stroke-width="1.7" stroke-linecap="round"/>
      <path d="M21 24 C15.5 16 14 7 17.5 4.5 C21 4.5 25 11.5 26 20.5 Z" fill="#E8242B" stroke="#591114" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M18.8 9 C19.8 11 21.5 14 22.2 18" fill="none" stroke="#FF7A7F" stroke-width="1.6" stroke-linecap="round" opacity="0.65"/>
      <path d="M43 24 C48.5 16 50 7 46.5 4.5 C43 4.5 39 11.5 38 20.5 Z" fill="#E8242B" stroke="#591114" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M45.2 9 C44.2 11 42.5 14 41.8 18" fill="none" stroke="#FF7A7F" stroke-width="1.6" stroke-linecap="round" opacity="0.65"/>
      <path d="M25.5 19.5 L24 11 L29 14.5 L32 9.5 L35 14.5 L40 11 L38.5 19.5 Z" fill="#FFE052" stroke="#8F5D00" stroke-width="2" stroke-linejoin="round"/>
      <line x1="26.5" y1="17.8" x2="37.5" y2="17.8" stroke="#FFF7C4" stroke-width="1.5" stroke-linecap="round"/>
      <ellipse cx="32" cy="30.5" rx="15" ry="13.5" fill="#E8242B" stroke="#591114" stroke-width="2.4"/>
      <path d="M30.2 19.5 Q32 19 33.8 19.5 L33.2 29.8 Q32 30.8 30.8 29.8 Z" fill="#FFFFFF"/>
      <path d="M22.4 28.5 Q25.2 24.4 27.9 28.5 M36.1 28.5 Q38.8 24.4 41.6 28.5" fill="none" stroke="#2B0B0C" stroke-width="2.4" stroke-linecap="round"/>
      <ellipse cx="32" cy="38.2" rx="14.5" ry="8.2" fill="#F02D34" stroke="#591114" stroke-width="2.3"/>
      <path d="M23 34.4 Q32 32.4 41 34.4" fill="none" stroke="#FF7D82" stroke-width="1.8" stroke-linecap="round" opacity="0.6"/>
      <ellipse cx="27.2" cy="38.2" rx="2.3" ry="1.4" transform="rotate(-12 27.2 38.2)" fill="#2B0B0C"/>
      <ellipse cx="36.8" cy="38.2" rx="2.3" ry="1.4" transform="rotate(12 36.8 38.2)" fill="#2B0B0C"/>
    </svg>`,

    // 동향수박 (짙은 초록 줄무늬 동그란 통수박 + 새빨간 삼각 수박 조각 & 검은 씨앗·상큼 하이라이트)
    coffee_vroom: `<svg class="cb-tile-svg" viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="33" cy="55.5" rx="22.5" ry="3.8" fill="rgba(74,49,35,0.16)"/>
      <path d="M24 11 C25 7.5 28.5 7 30 9.5" fill="none" stroke="#2B7A3B" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="25.5" cy="29" r="17.5" fill="#37A64B" stroke="${STROKE}" stroke-width="2.5"/>
      <path d="M15.5 15.5 C12.5 22 14.5 27 12.5 33 C14.5 37.5 14 40.5 16.5 43" fill="none" stroke="#145222" stroke-width="3" stroke-linecap="round"/>
      <path d="M23.5 12 C20.5 19.5 25 26.5 21.5 34.5 C24.5 39.5 22.5 43 24.5 46" fill="none" stroke="#145222" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M32 13.5 C29.5 20.5 34 27 31 34.5 C33.5 39 32 42.5 33.5 44.5" fill="none" stroke="#145222" stroke-width="3" stroke-linecap="round"/>
      <path d="M14.5 22 Q17 17.5 21.5 16" fill="none" stroke="rgba(255,255,255,0.62)" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M17 45.5 L40.5 20.5 L57.5 45.5 Q37.2 57.5 17 45.5 Z" fill="#248238" stroke="${STROKE}" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M20.2 44.2 L40.5 23.2 L54.4 44.2 Q37.3 53.6 20.2 44.2 Z" fill="#FFFDF6"/>
      <path d="M22.2 42.8 L40.5 25 L52.4 42.8 Q37.3 50.6 22.2 42.8 Z" fill="#F03347"/>
      <path d="M39.5 28.5 L33.5 35.5" fill="none" stroke="#FF99A5" stroke-width="2.4" stroke-linecap="round"/>
      <ellipse cx="39.5" cy="34.5" rx="1.35" ry="2.05" transform="rotate(-8 39.5 34.5)" fill="#1F171A"/>
      <ellipse cx="34.2" cy="39.8" rx="1.35" ry="2.05" transform="rotate(14 34.2 39.8)" fill="#1F171A"/>
      <ellipse cx="44.8" cy="39.8" rx="1.35" ry="2.05" transform="rotate(-18 44.8 39.8)" fill="#1F171A"/>
      <ellipse cx="39.5" cy="42.8" rx="1.35" ry="2.05" fill="#1F171A"/>
      <ellipse cx="29.5" cy="42.2" rx="1.2" ry="1.85" transform="rotate(22 29.5 42.2)" fill="#1F171A"/>
    </svg>`
  };

  // ==================== 2) 상단 재화 3종 & 하단 핵심 경영 6종 통일 SVG 아이콘 ====================
  const UI_ICONS = {
    // 상단 재화 3종
    bean: `<svg class="cb-ui-svg" viewBox="0 0 48 48" aria-hidden="true">
      <ellipse cx="24" cy="25" rx="15" ry="18" transform="rotate(-24 24 25)" fill="#7A4424" stroke="${STROKE}" stroke-width="3"/>
      <path d="M18 11 C22 19 20 28 29 38" fill="none" stroke="#3B2010" stroke-width="3" stroke-linecap="round"/>
      <path d="M16 17 C13 21 14 27 17 31" fill="none" stroke="#B6764A" stroke-width="2.4" stroke-linecap="round"/>
    </svg>`,

    gold: `<svg class="cb-ui-svg" viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="18" fill="#FFD43B" stroke="${STROKE}" stroke-width="3"/>
      <circle cx="24" cy="24" r="13" fill="#FFC020" stroke="#B87A00" stroke-width="2"/>
      <path d="M24 14 L27 20.5 L34 21.3 L28.8 26 L30.2 33 L24 29.5 L17.8 33 L19.2 26 L14 21.3 L21 20.5 Z" fill="#FFF7CC" stroke="#9C6500" stroke-width="1.5" stroke-linejoin="round"/>
    </svg>`,

    vibe: `<svg class="cb-ui-svg" viewBox="0 0 48 48" aria-hidden="true">
      <path d="M24 6 L28.2 18.8 L41 23 L28.2 27.2 L24 40 L19.8 27.2 L7 23 L19.8 18.8 Z" fill="#FFE066" stroke="${STROKE}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M37 8 L38.6 12.4 L43 14 L38.6 15.6 L37 20 L35.4 15.6 L31 14 L35.4 12.4 Z" fill="#FF9EB5" stroke="${STROKE}" stroke-width="1.8" stroke-linejoin="round"/>
      <circle cx="12" cy="36" r="3" fill="#8CE99A" stroke="${STROKE}" stroke-width="1.8"/>
    </svg>`,

    // 하단 6대 핵심 경영 아이콘
    nav_build: `<svg class="cb-ui-svg" viewBox="0 0 48 48" aria-hidden="true">
      <rect x="8" y="20" width="32" height="20" rx="4" fill="#FFD43B" stroke="${STROKE}" stroke-width="2.8"/>
      <path d="M6 21 L11 11 H37 L42 21 Z" fill="#E86A42" stroke="${STROKE}" stroke-width="2.8" stroke-linejoin="round"/>
      <path d="M16 11 L14 21 M24 11 V21 M32 11 L34 21" stroke="#FFF4DC" stroke-width="2.4"/>
      <rect x="14" y="26" width="11" height="9" rx="2" fill="#BCE8FC" stroke="${STROKE}" stroke-width="2"/>
      <rect x="29" y="26" width="7" height="14" rx="1.5" fill="#8F5A36" stroke="${STROKE}" stroke-width="2"/>
    </svg>`,

    nav_expand: `<svg class="cb-ui-svg" viewBox="0 0 48 48" aria-hidden="true">
      <polygon points="24,10 42,21 24,32 6,21" fill="#DFAB72" stroke="${STROKE}" stroke-width="2.8" stroke-linejoin="round"/>
      <polygon points="6,21 24,32 24,38 6,27" fill="#B57544" stroke="${STROKE}" stroke-width="2.4" stroke-linejoin="round"/>
      <polygon points="42,21 24,32 24,38 42,27" fill="#925A30" stroke="${STROKE}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M24 15 V27 M17 21 H31" stroke="#FFFDF7" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M21 17 L24 14 L27 17 M21 25 L24 28 L27 25" fill="none" stroke="#FFFDF7" stroke-width="2" stroke-linecap="round"/>
    </svg>`,

    nav_gacha: `<svg class="cb-ui-svg" viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="18" r="12" fill="#E6F6FF" stroke="${STROKE}" stroke-width="2.8"/>
      <circle cx="20" cy="19" r="4.2" fill="#FF85A2" stroke="${STROKE}" stroke-width="1.8"/>
      <circle cx="28" cy="18" r="4.2" fill="#FFD43B" stroke="${STROKE}" stroke-width="1.8"/>
      <circle cx="24" cy="13" r="3.8" fill="#8CE99A" stroke="${STROKE}" stroke-width="1.8"/>
      <rect x="11" y="27" width="26" height="15" rx="4.5" fill="#F06595" stroke="${STROKE}" stroke-width="2.8"/>
      <circle cx="24" cy="34.5" r="4" fill="#FFD43B" stroke="${STROKE}" stroke-width="2"/>
      <line x1="21" y1="34.5" x2="27" y2="34.5" stroke="${STROKE}" stroke-width="2" stroke-linecap="round"/>
    </svg>`,

    nav_furniture: `<svg class="cb-ui-svg" viewBox="0 0 48 48" aria-hidden="true">
      <path d="M8 21 C10 11 38 11 40 21 Z" fill="#FFD43B" stroke="${STROKE}" stroke-width="2.8" stroke-linejoin="round"/>
      <path d="M18 12.5 L16 21 M30 12.5 L32 21" stroke="#FFF8DC" stroke-width="2.2"/>
      <line x1="24" y1="21" x2="24" y2="41" stroke="${STROKE}" stroke-width="3" stroke-linecap="round"/>
      <rect x="13" y="30" width="22" height="5" rx="2.5" fill="#C98A54" stroke="${STROKE}" stroke-width="2.4"/>
      <path d="M17 41 H31" stroke="${STROKE}" stroke-width="3" stroke-linecap="round"/>
    </svg>`,

    nav_menu: `<svg class="cb-ui-svg" viewBox="0 0 48 48" aria-hidden="true">
      <path d="M18 11 Q20 8 18 5 M25 11 Q27 8 25 5 M31 11 Q33 8 31 5" fill="none" stroke="#C98A54" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M34 20 H38 C41 20 42.5 22 42.5 25 C42.5 28 41 30 38 30 H34" fill="none" stroke="${STROKE}" stroke-width="3" stroke-linecap="round"/>
      <path d="M11 17 H35 V28 C35 34.5 30 38 23 38 C16 38 11 34.5 11 28 Z" fill="#FFF4DF" stroke="${STROKE}" stroke-width="2.8" stroke-linejoin="round"/>
      <path d="M23 31 C19 28 18 24.5 20.5 23 C21.8 22.2 22.7 23.2 23 24.2 C23.3 23.2 24.2 22.2 25.5 23 C28 24.5 27 28 23 31 Z" fill="#E64980"/>
      <path d="M9 41 H37" stroke="${STROKE}" stroke-width="3" stroke-linecap="round"/>
    </svg>`,

    nav_ranking: `<svg class="cb-ui-svg" viewBox="0 0 48 48" aria-hidden="true">
      <path d="M14 14 H9 C9 21 12 24 16 24 M34 14 H39 C39 21 36 24 32 24" fill="none" stroke="${STROKE}" stroke-width="2.8" stroke-linecap="round"/>
      <path d="M14 10 H34 V21 C34 27 29.5 31 24 31 C18.5 31 14 27 14 21 Z" fill="#FFD43B" stroke="${STROKE}" stroke-width="2.8" stroke-linejoin="round"/>
      <line x1="24" y1="31" x2="24" y2="38" stroke="${STROKE}" stroke-width="3.2"/>
      <rect x="15" y="37" width="18" height="5" rx="2.5" fill="#D98A1A" stroke="${STROKE}" stroke-width="2.4"/>
      <path d="M24 15 L25.6 18.6 L29.5 19 L26.5 21.6 L27.4 25.4 L24 23.4 L20.6 25.4 L21.5 21.6 L18.5 19 L22.4 18.6 Z" fill="#FFF9DB"/>
    </svg>`,

    // 타일 특수 배지(황금/캡슐)
    badge_golden: `<svg class="cb-mini-svg" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 18 L5 8 L10 13 L12 6 L14 13 L19 8 L21 18 Z" fill="#FFD43B" stroke="${STROKE}" stroke-width="2" stroke-linejoin="round"/>
    </svg>`,

    badge_capsule: `<svg class="cb-mini-svg" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="#FF85A2" stroke="${STROKE}" stroke-width="2"/>
      <path d="M3 12 H21 A9 9 0 0 1 3 12 Z" fill="#FFFDF7" stroke="${STROKE}" stroke-width="1.8"/>
      <circle cx="12" cy="12" r="2.8" fill="#FFD43B" stroke="${STROKE}" stroke-width="1.6"/>
    </svg>`
  };

  // ==================== 3) 주간 뽑기 SSR · 한정판 구조물 레이어드 SVG 아트워크 ====================
  function getStructureArt(itemId, stars = 1) {
    const isMax = Number(stars) >= 5;
    const auraRing = isMax
      ? `<circle class="svg-aura-pulse" cx="70" cy="60" r="48" fill="none" stroke="#FFD43B" stroke-width="3.5" stroke-dasharray="8 6" opacity="0.85"/>`
      : '';
    const sparkles = `
      <g class="svg-sparkle-group">
        <path class="svg-spark s1" d="M22 24 L24 18 L26 24 L32 26 L26 28 L24 34 L22 28 L16 26 Z" fill="#FFE066"/>
        <path class="svg-spark s2" d="M114 22 L115.6 17 L117.2 22 L122 23.6 L117.2 25.2 L115.6 30 L114 25.2 L109 23.6 Z" fill="#FFF3BF"/>
        <circle class="svg-spark s3" cx="108" cy="46" r="2.6" fill="#FFD43B"/>
      </g>`;

    if (itemId === 'maisan_fountain') {
      return `<svg class="cb-struct-svg is-maisan-fountain" viewBox="0 0 140 120" aria-hidden="true">
        <defs>
          <radialGradient id="cbMfGlow" cx="50%" cy="48%" r="50%">
            <stop offset="0%" stop-color="#FFF3B0" stop-opacity="0.72"/>
            <stop offset="100%" stop-color="#FFF3B0" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="cbMfWater" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#9BE7FF"/>
            <stop offset="100%" stop-color="#38A3D1"/>
          </linearGradient>
        </defs>
        <circle cx="70" cy="58" r="52" fill="url(#cbMfGlow)"/>
        ${auraRing}
        <!-- 연못 그림자 및 돌 수조 베이스 -->
        <ellipse cx="70" cy="97" rx="52" ry="15" fill="rgba(74,49,35,0.18)"/>
        <path d="M20 84 C20 97 42 106 70 106 C98 106 120 97 120 84 V93 C120 105 98 113 70 113 C42 113 20 105 20 93 Z" fill="#9E8B78" stroke="${STROKE}" stroke-width="2.6"/>
        <ellipse cx="70" cy="84" rx="50" ry="16" fill="#C4B29D" stroke="${STROKE}" stroke-width="2.6"/>
        <ellipse cx="70" cy="84" rx="42" ry="12.2" fill="url(#cbMfWater)" stroke="#246E91" stroke-width="1.8"/>
        <!-- 잔잔한 물결 링 애니메이션 -->
        <ellipse class="svg-water-ripple" cx="70" cy="84" rx="28" ry="7.5" fill="none" stroke="#E8FAFF" stroke-width="1.8"/>
        <!-- 마이산 탑사 스타일 5단 돌탑 (돌 질감 레이어) -->
        <ellipse cx="70" cy="79" rx="22" ry="7" fill="#8C7B6B" stroke="${STROKE}" stroke-width="2.2"/>
        <path d="M51 77 L54 66 H86 L89 77 Z" fill="#A89684" stroke="${STROKE}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M56 66 L59 55 H81 L84 66 Z" fill="#B8A693" stroke="${STROKE}" stroke-width="2.1" stroke-linejoin="round"/>
        <path d="M60 55 L63 44 H77 L80 55 Z" fill="#C8B7A4" stroke="${STROKE}" stroke-width="2" stroke-linejoin="round"/>
        <path d="M64 44 L67 34 H73 L76 44 Z" fill="#D5C5B2" stroke="${STROKE}" stroke-width="1.9" stroke-linejoin="round"/>
        <!-- 돌탑 석재 디테일 선 -->
        <path d="M58 72 H82 M62 61 H78 M65 50 H75" stroke="#6E5D4E" stroke-width="1.4" stroke-linecap="round" stroke-dasharray="4 3"/>
        <!-- 정상 소원 황금 보주 -->
        <circle cx="70" cy="28" r="6" fill="#FFD43B" stroke="${STROKE}" stroke-width="2"/>
        <circle cx="68.3" cy="26.2" r="1.8" fill="#FFFDF5"/>
        <!-- 애니메이션 물줄기 4갈래 -->
        <path class="svg-water-stream" d="M67 32 C50 28 38 56 36 82" fill="none" stroke="#D2F5FF" stroke-width="2.8" stroke-linecap="round"/>
        <path class="svg-water-stream" d="M73 32 C90 28 102 56 104 82" fill="none" stroke="#D2F5FF" stroke-width="2.8" stroke-linecap="round"/>
        <path class="svg-water-stream s-alt" d="M65 48 C52 52 46 68 48 84" fill="none" stroke="#8CE0FF" stroke-width="2.2" stroke-linecap="round"/>
        <path class="svg-water-stream s-alt" d="M75 48 C88 52 94 68 92 84" fill="none" stroke="#8CE0FF" stroke-width="2.2" stroke-linecap="round"/>
        <!-- 연못 위 반짝이는 소원 동전 -->
        <circle cx="48" cy="87" r="2.6" fill="#FFD43B"/>
        <circle cx="91" cy="88" r="2.3" fill="#FFE066"/>
        ${sparkles}
      </svg>`;
    }

    if (itemId === 'golden_roaster') {
      return `<svg class="cb-struct-svg" viewBox="0 0 140 120" aria-hidden="true">
        <circle cx="70" cy="58" r="48" fill="rgba(255,212,59,0.22)"/>
        ${auraRing}
        <ellipse cx="70" cy="99" rx="44" ry="12" fill="rgba(74,49,35,0.18)"/>
        <rect x="34" y="64" width="72" height="32" rx="8" fill="#6E4427" stroke="${STROKE}" stroke-width="2.6"/>
        <rect x="44" y="34" width="52" height="36" rx="14" fill="#FFD43B" stroke="${STROKE}" stroke-width="2.8"/>
        <circle cx="70" cy="52" r="11" fill="#4A3123" stroke="#FFF3BF" stroke-width="2.4"/>
        <circle cx="70" cy="52" r="5" fill="#FF922B"/>
        <path d="M58 18 H82 L76 34 H64 Z" fill="#F0B429" stroke="${STROKE}" stroke-width="2.4" stroke-linejoin="round"/>
        <path class="svg-water-stream" d="M70 15 Q74 8 69 4" fill="none" stroke="#FFF4D2" stroke-width="3" stroke-linecap="round"/>
        ${sparkles}
      </svg>`;
    }

    if (itemId === 'golden_hipmangi') {
      return `<svg class="cb-struct-svg" viewBox="0 0 140 120" aria-hidden="true">
        <circle cx="70" cy="56" r="48" fill="rgba(255,224,102,0.28)"/>
        ${auraRing}
        <ellipse cx="70" cy="102" rx="40" ry="10" fill="rgba(74,49,35,0.18)"/>
        <rect x="42" y="84" width="56" height="16" rx="6" fill="#C9A875" stroke="${STROKE}" stroke-width="2.6"/>
        <path d="M52 40 C43 28 41 16 47 12 C52 12 58 22 60 35 Z" fill="#FFD43B" stroke="${STROKE}" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M88 40 C97 28 99 16 93 12 C88 12 82 22 80 35 Z" fill="#FFD43B" stroke="${STROKE}" stroke-width="2.6" stroke-linejoin="round"/>
        <ellipse cx="70" cy="56" rx="26" ry="25" fill="#FFD43B" stroke="${STROKE}" stroke-width="2.8"/>
        <path d="M50 38 C50 25 59 21 70 21 C81 21 90 25 90 38 Z" fill="#E6A100" stroke="${STROKE}" stroke-width="2.4"/>
        <path d="M44 39 Q70 31 96 39 Q70 36 44 39 Z" fill="#C98600" stroke="${STROKE}" stroke-width="2.2"/>
        <path d="M67 37 H73 L74 52 H66 Z" fill="#FFF9DB"/>
        <rect x="51" y="45" width="16" height="10" rx="3.5" fill="#2B2218"/>
        <rect x="73" y="45" width="16" height="10" rx="3.5" fill="#2B2218"/>
        <line x1="67" y1="49" x2="73" y2="49" stroke="#2B2218" stroke-width="3"/>
        <ellipse cx="70" cy="67" rx="20" ry="13" fill="#FFF3BF" stroke="${STROKE}" stroke-width="2.4"/>
        <ellipse cx="63" cy="63" rx="2.4" ry="1.6" fill="${STROKE}"/>
        <ellipse cx="77" cy="63" rx="2.4" ry="1.6" fill="${STROKE}"/>
        <path d="M61 70 Q70 76 79 70" fill="none" stroke="${STROKE}" stroke-width="2.8" stroke-linecap="round"/>
        ${sparkles}
      </svg>`;
    }

    if (itemId === 'yongdam_campfire') {
      return `<svg class="cb-struct-svg" viewBox="0 0 140 120" aria-hidden="true">
        <circle cx="70" cy="58" r="48" fill="rgba(255,146,43,0.2)"/>
        ${auraRing}
        <ellipse cx="70" cy="96" rx="46" ry="13" fill="rgba(74,49,35,0.18)"/>
        <ellipse cx="70" cy="88" rx="42" ry="12" fill="#8C7B6B" stroke="${STROKE}" stroke-width="2.4"/>
        <path d="M42 86 L96 72 M98 86 L44 72" stroke="#6B3F22" stroke-width="8" stroke-linecap="round"/>
        <path class="svg-flame-sway" d="M70 24 C56 44 48 56 54 74 C58 84 82 84 86 74 C92 56 84 44 70 24 Z" fill="#FF7B29" stroke="${STROKE}" stroke-width="2.4"/>
        <path class="svg-flame-sway" d="M70 42 C62 54 60 64 64 74 C67 79 73 79 76 74 C80 64 78 54 70 42 Z" fill="#FFE066"/>
        ${sparkles}
      </svg>`;
    }

    if (itemId === 'maisan_gold_bean_tower') {
      return `<svg class="cb-struct-svg" viewBox="0 0 140 120" aria-hidden="true">
        <circle cx="70" cy="58" r="50" fill="rgba(255,212,59,0.28)"/>
        ${auraRing}
        <ellipse cx="70" cy="100" rx="44" ry="12" fill="rgba(74,49,35,0.18)"/>
        <rect x="44" y="84" width="52" height="14" rx="5" fill="#8F5A36" stroke="${STROKE}" stroke-width="2.4"/>
        <path d="M52 84 L62 44 H78 L88 84 Z" fill="#F0B429" stroke="${STROKE}" stroke-width="2.6" stroke-linejoin="round"/>
        <ellipse cx="70" cy="34" rx="16" ry="19" transform="rotate(-18 70 34)" fill="#FFD43B" stroke="${STROKE}" stroke-width="2.8"/>
        <path d="M64 19 C68 28 66 37 75 47" fill="none" stroke="#8C5300" stroke-width="3" stroke-linecap="round"/>
        ${sparkles}
      </svg>`;
    }

    // 기타 SR / R 스페셜 구조물 폴백 (따뜻한 카페 랜드마크 메달리온)
    return `<svg class="cb-struct-svg" viewBox="0 0 140 120" aria-hidden="true">
      <circle cx="70" cy="58" r="46" fill="rgba(255,224,102,0.22)"/>
      ${auraRing}
      <ellipse cx="70" cy="96" rx="38" ry="11" fill="rgba(74,49,35,0.16)"/>
      <rect x="38" y="42" width="64" height="50" rx="12" fill="#FFF4DC" stroke="${STROKE}" stroke-width="2.8"/>
      <path d="M70 50 L74.5 60 L85 61.5 L77 69 L79 79.5 L70 74.5 L61 79.5 L63 69 L55 61.5 L65.5 60 Z" fill="#FFD43B" stroke="${STROKE}" stroke-width="2.2" stroke-linejoin="round"/>
      ${sparkles}
    </svg>`;
  }

  // ==================== 4) 마령 마이산점(남부마이산 탑사 뷰) 등 지역 랜드마크 레이어드 SVG ====================
  function getLandmarkMedallionSvg(branchId = 'maryeong') {
    if (branchId === 'maryeong') {
      return `<svg class="cb-landmark-svg" viewBox="0 0 120 48" aria-hidden="true">
        <defs>
          <linearGradient id="cbMrSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#DDF3FF"/>
            <stop offset="100%" stop-color="#FFF5D6"/>
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="116" height="44" rx="12" fill="url(#cbMrSky)" stroke="${STROKE}" stroke-width="2"/>
        <circle cx="96" cy="14" r="6" fill="#FFD43B"/>
        <!-- 암마이봉·수마이봉 쌍봉 -->
        <path d="M12 42 L31 11 Q35 6 39 11 L54 42 Z" fill="#528A5E" stroke="${STROKE}" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M40 42 L58 14 Q62 9 66 14 L82 42 Z" fill="#3B6E47" stroke="${STROKE}" stroke-width="1.8" stroke-linejoin="round"/>
        <!-- 탑사 돌탑 3기 -->
        <path d="M68 42 L70 30 H76 L78 42 Z" fill="#C9B79C" stroke="${STROKE}" stroke-width="1.4"/>
        <path d="M79 42 L80.5 33 H85.5 L87 42 Z" fill="#B5A186" stroke="${STROKE}" stroke-width="1.3"/>
        <circle cx="73" cy="27.5" r="2.2" fill="#FFD43B"/>
        <!-- 은은한 안개 & 초록 언덕 -->
        <path d="M6 42 Q60 35 114 42 V44 H6 Z" fill="#79B467"/>
        <path class="svg-spark s1" d="M22 14 L23 11 L24 14 L27 15 L24 16 L23 19 L22 16 L19 15 Z" fill="#FFF"/>
      </svg>`;
    }
    return `<svg class="cb-landmark-svg" viewBox="0 0 120 48" aria-hidden="true">
      <rect x="2" y="2" width="116" height="44" rx="12" fill="#E6F6EE" stroke="${STROKE}" stroke-width="2"/>
      <circle cx="98" cy="14" r="5.5" fill="#FFD43B"/>
      <path d="M10 42 Q34 14 62 34 T112 36 V44 H10 Z" fill="#5D9E6C" stroke="${STROKE}" stroke-width="1.6"/>
      <path d="M20 42 Q60 33 108 42" fill="none" stroke="#8CE99A" stroke-width="3" stroke-linecap="round"/>
    </svg>`;
  }

  // ==================== 공개 레지스트리 API (window.CBSvgAssets) ====================
  const SvgAssets = {
    TILE_SVGS,
    UI_ICONS,

    getTileSvg(tileId) {
      return TILE_SVGS[tileId] || '';
    },

    getIcon(iconKey) {
      return UI_ICONS[iconKey] || '';
    },

    getStructureArt(itemId, stars = 1) {
      return getStructureArt(itemId, stars);
    },

    getLandmarkMedallionSvg(branchId) {
      return getLandmarkMedallionSvg(branchId);
    },

    // DOM 내 [data-svg-icon="..."] 슬롯을 통일된 커스텀 SVG로 자동 치환
    hydrateIcons(root = document) {
      if (!root || !root.querySelectorAll) return;
      root.querySelectorAll('[data-svg-icon]').forEach((el) => {
        const key = el.getAttribute('data-svg-icon');
        const svg = UI_ICONS[key];
        if (svg) {
          el.innerHTML = svg;
          el.classList.add('has-svg-icon');
        }
      });
    }
  };

  global.CBSvgAssets = SvgAssets;
})(window);
