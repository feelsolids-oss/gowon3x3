// ============================================================================
// 커피브루 키우기 × 진안군 사천성 — 마스터 설정 및 데이터 카탈로그
// ----------------------------------------------------------------------------
// [유지보수 가이드]
// 1. 밸런스/시간/보상/손님 주기 변경 -> GAME_CONFIG 만 수정하세요.
// 2. 타일 이미지를 PNG로 교체 -> TILE_THEMES 항목의 imageUrl 에 경로를 넣으세요.
//    예: imageUrl: 'assets/tiles/maisan.png' (null이면 내장 SVG 자동 표시)
// 3. 시즌 가구/설비 추가 -> CAFE_ITEMS 배열에 season: 'spring_picnic' 등으로 항목 추가!
// ============================================================================

(function (global) {
  'use strict';

  // 1. 게임 전역 밸런스 설정 (한곳에서 즉시 조정)
  const GAME_CONFIG = {
    storageKey: 'coffeebrew_jinan_v2',

    // 사천성 퍼즐 설정 (6열 x 8행 = 48타일, 외곽 1칸 빈 테두리 자동 포함)
    puzzleCols: 6,
    puzzleRows: 8,
    puzzleTimeLimitSec: 180,      // 스테이지 제한 시간 (초)
    comboWindowMs: 3500,          // 연속 제거 콤보 인정 시간 (3.5초)
    initialHints: 3,              // 스테이지당 기본 힌트 횟수
    initialShuffles: 2,           // 스테이지당 기본 패 섞기 횟수

    // 보상 배율 및 기본 보상
    rewardMultiplier: {
      beans: 1.0,                 // 원두 획득 전체 배율
      gold: 1.0,                  // 골드 획득 전체 배율
      stageBaseBeans: 35,         // 스테이지 기본 원두 보상
      stageBaseGold: 120,         // 스테이지 기본 골드 보상
      stageStepBeans: 6,          // 스테이지 상승당 추가 원두
      stageStepGold: 25,          // 스테이지 상승당 추가 골드
      timeBonusBeansPer10Sec: 2,  // 남은 10초당 추가 원두
      timeBonusGoldPerSec: 1.5,   // 남은 1초당 추가 골드
      comboBonusGold: 10,         // 최대 콤보당 추가 골드
      matchBeanChance: 0.35       // 콤보 매치 시 소량 원두 드롭 확률
    },

    // 카페 타이쿤 운영 설정
    guestVisitIntervalMs: 3600,   // 새 손님 방문 시도 주기 (ms)
    guestServeDurationMs: 2400,   // 주문 후 자동 제조·서빙 소요 시간 (ms)
    guestStayAfterServeMs: 3200,  // 서빙 완료 후 자리 머무는 시간 (ms)
    idleIncomeIntervalMs: 5000,   // 방치 기본 매출 적립 주기 (5초)
    baseTipChance: 0.12,          // 기본 팁 발생 확률 (12%)
    tipBonusRatio: 0.5,           // 팁 당첨 시 추가 골드 비율 (+50%)

    // 시작 재화
    startingBeans: 25,
    startingGold: 150
  };

  // 2. 시즌 메타 정의 (추후 시즌 업데이트 시 여기에 시즌을 추가하고 CAFE_ITEMS에 항목만 넣으면 됨)
  const SEASONS = [
    { id: 'basic', name: '기본 스페셜티', badge: '상시' }
    // { id: 'spring_picnic', name: '봄 마이산 피크닉', badge: '봄 시즌' },
    // { id: 'winter_christmas', name: '겨울 고원 크리스마스', badge: '겨울 시즌' }
  ];

  // 3. 진안군 테마 사천성 타일 12종 (imageUrl에 PNG 경로 입력 시 SVG 대신 즉시 이미지로 교체)
  const TILE_THEMES = [
    {
      id: 'americano',
      name: '아메리카노',
      shortName: '아메리카노',
      bg: '#F4EAE0',
      border: '#C69F7D',
      imageUrl: null,
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M20 20h24l-3.5 32h-17L20 20z" fill="#6B3E24" stroke="#3D2112" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M20 20c0-5.5 5.4-9 12-9s12 3.5 12 9" fill="#E6F4FA" stroke="#5B8EA8" stroke-width="2.2"/>
        <rect x="25" y="26" width="6" height="6" rx="1.5" fill="#DFF1FA" opacity="0.88"/>
        <rect x="34" y="31" width="6" height="6" rx="1.5" fill="#DFF1FA" opacity="0.88"/>
        <path d="M35 7l-2 20" stroke="#2D6A8A" stroke-width="3.2" stroke-linecap="round"/>
      </svg>`
    },
    {
      id: 'latte',
      name: '카페라떼',
      shortName: '카페라떼',
      bg: '#FDEEE2',
      border: '#D4A17A',
      imageUrl: null,
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <circle cx="31" cy="34" r="19.5" fill="#F6DEC5" stroke="#9C6238" stroke-width="3.2"/>
        <circle cx="31" cy="34" r="14.5" fill="#BA7B4A"/>
        <path d="M31 43 C22 36 20 29 25 26 C28 24.5 30 27 31 29 C32 27 34 24.5 37 26 C42 29 40 36 31 43Z" fill="#FFF9F0"/>
        <path d="M50 30h4c2 0 3.5 1.5 3.5 4s-1.5 4-3.5 4h-4" fill="none" stroke="#9C6238" stroke-width="3.2" stroke-linecap="round"/>
      </svg>`
    },
    {
      id: 'sandwich',
      name: '샌드위치',
      shortName: '샌드위치',
      bg: '#FFF6DE',
      border: '#D9AE62',
      imageUrl: null,
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M10 42 L32 15 L54 42 Z" fill="#F2C88B" stroke="#9E6A2E" stroke-width="2.5" stroke-linejoin="round"/>
        <rect x="12" y="42" width="40" height="5" rx="2" fill="#63A854"/>
        <rect x="13" y="46" width="38" height="4" rx="2" fill="#E85858"/>
        <rect x="12" y="49" width="40" height="5" rx="2.5" fill="#E8B872" stroke="#9E6A2E" stroke-width="2"/>
        <circle cx="32" cy="31" r="4" fill="#FFF2B8" opacity="0.7"/>
      </svg>`
    },
    {
      id: 'salad',
      name: '샐러드',
      shortName: '샐러드',
      bg: '#EAF8E8',
      border: '#78B074',
      imageUrl: null,
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <circle cx="24" cy="29" r="10" fill="#64AD5B" stroke="#3B7534" stroke-width="2"/>
        <circle cx="39" cy="28" r="10" fill="#7AC46A" stroke="#3B7534" stroke-width="2"/>
        <circle cx="32" cy="24" r="9" fill="#89D177" stroke="#3B7534" stroke-width="2"/>
        <circle cx="25" cy="27" r="4" fill="#EB4B55"/>
        <circle cx="39" cy="29" r="3.8" fill="#F5C74C"/>
        <path d="M12 35h40c-2 12-10 18-20 18S14 47 12 35z" fill="#FFF8EE" stroke="#9E7B58" stroke-width="2.5"/>
      </svg>`
    },
    {
      id: 'croissant',
      name: '크루아상',
      shortName: '크루아상',
      bg: '#FFF4D6',
      border: '#D99E48',
      imageUrl: null,
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M11 41c2-11 11-21 21-21s19 10 21 21c1 4-3 7-7 5-5-2-9-3-14-3s-9 1-14 3c-4 2-8-1-7-5z" fill="#E59A3E" stroke="#995814" stroke-width="2.5"/>
        <path d="M23 23c2 6 2 14 0 19M41 23c-2 6-2 14 0 19M32 20v23" stroke="#B56A1B" stroke-width="2.4" stroke-linecap="round"/>
      </svg>`
    },
    {
      id: 'maisan',
      name: '마이산',
      shortName: '마이산',
      bg: '#E7F3FA',
      border: '#6EA3C4',
      imageUrl: null,
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <circle cx="48" cy="16" r="6.5" fill="#FFD66B"/>
        <path d="M7 48 L22 18 Q25 13 28 18 L38 48 Z" fill="#5B8A66" stroke="#31543A" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M26 48 L40 20 Q43 15 46 20 L57 48 Z" fill="#467350" stroke="#28472F" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M9 48 Q32 42 55 48 L57 53 H7 Z" fill="#81AD75"/>
      </svg>`
    },
    {
      id: 'hongsam',
      name: '진안 홍삼',
      shortName: '진안홍삼',
      bg: '#FFF0E6',
      border: '#D67B5A',
      imageUrl: null,
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M32 22 C24 14 16 14 14 20 C19 22 25 22 32 22Z" fill="#5D9958"/>
        <path d="M32 22 C40 14 48 14 50 20 C45 22 39 22 32 22Z" fill="#4B8547"/>
        <circle cx="32" cy="14" r="3.5" fill="#E04343"/>
        <path d="M27 24 C25 33 24 39 20 49 M37 24 C39 33 40 39 44 49" stroke="#B84B32" stroke-width="5.2" stroke-linecap="round" fill="none"/>
        <ellipse cx="32" cy="31" rx="8" ry="10" fill="#CC563B" stroke="#852E1A" stroke-width="2"/>
      </svg>`
    },
    {
      id: 'heukdwaeji',
      name: '흑돼지',
      shortName: '흑돼지',
      bg: '#F3EDF7',
      border: '#9C88AD',
      imageUrl: null,
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <polygon points="15,24 19,11 28,19" fill="#3E3B42" stroke="#222026" stroke-width="2"/>
        <polygon points="49,24 45,11 36,19" fill="#3E3B42" stroke="#222026" stroke-width="2"/>
        <circle cx="32" cy="35" r="18" fill="#4A464F" stroke="#222026" stroke-width="2.4"/>
        <circle cx="25" cy="31" r="2.3" fill="#FFF"/>
        <circle cx="39" cy="31" r="2.3" fill="#FFF"/>
        <ellipse cx="32" cy="40" rx="8.5" ry="6" fill="#F2A7B5" stroke="#B86B7B" stroke-width="1.8"/>
        <circle cx="29" cy="40" r="1.6" fill="#6E3B47"/>
        <circle cx="35" cy="40" r="1.6" fill="#6E3B47"/>
      </svg>`
    },
    {
      id: 'apple',
      name: '진안고원 사과',
      shortName: '고원사과',
      bg: '#FFECEF',
      border: '#DE7C86',
      imageUrl: null,
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M32 18c-8-4-18 2-18 14 0 12 8 21 15 21 2 0 3-1 3-1s1 1 3 1c7 0 15-9 15-21 0-12-10-18-18-14z" fill="#E3444B" stroke="#962328" stroke-width="2.4"/>
        <path d="M32 18 V10" stroke="#6E4427" stroke-width="3" stroke-linecap="round"/>
        <path d="M32 13 C38 8 45 10 46 15 C40 17 35 16 32 13Z" fill="#5CA357"/>
        <ellipse cx="23" cy="28" rx="3.2" ry="5.5" fill="#FF9AA0" opacity="0.72" transform="rotate(-15 23 28)"/>
      </svg>`
    },
    {
      id: 'omija',
      name: '오미자',
      shortName: '오미자',
      bg: '#FFEBF3',
      border: '#D97398',
      imageUrl: null,
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M32 11 C36 16 34 22 32 24" fill="none" stroke="#4D8547" stroke-width="3" stroke-linecap="round"/>
        <path d="M32 15 C41 11 48 15 47 21 C41 22 36 20 32 15Z" fill="#5CA357"/>
        <circle cx="25" cy="27" r="6.5" fill="#D92B5A" stroke="#8C1737" stroke-width="1.8"/>
        <circle cx="38" cy="27" r="6.5" fill="#E63968" stroke="#8C1737" stroke-width="1.8"/>
        <circle cx="22" cy="37" r="6.2" fill="#E63968" stroke="#8C1737" stroke-width="1.8"/>
        <circle cx="32" cy="36" r="6.5" fill="#D92B5A" stroke="#8C1737" stroke-width="1.8"/>
        <circle cx="42" cy="37" r="6.2" fill="#C92250" stroke="#8C1737" stroke-width="1.8"/>
        <circle cx="27" cy="46" r="6" fill="#C92250" stroke="#8C1737" stroke-width="1.8"/>
        <circle cx="37" cy="46" r="6" fill="#E63968" stroke="#8C1737" stroke-width="1.8"/>
      </svg>`
    },
    {
      id: 'yongdam',
      name: '용담호',
      shortName: '용담호',
      bg: '#E6F6FA',
      border: '#5BA3C2',
      imageUrl: null,
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <circle cx="32" cy="32" r="22" fill="#BCE3F5" stroke="#4C8EB3" stroke-width="2.4"/>
        <path d="M12 35 Q24 23 36 35 T52 35" fill="#69A874"/>
        <path d="M11 38 C18 35 26 41 34 38 C42 35 48 40 53 38 L50 47 A20 20 0 0 1 14 47 Z" fill="#4191BF"/>
        <path d="M20 44 Q26 41 32 44 T44 44" fill="none" stroke="#E8F8FF" stroke-width="2.2" stroke-linecap="round"/>
      </svg>`
    },
    {
      id: 'metasequoia',
      name: '메타세쿼이아길',
      shortName: '메타길',
      bg: '#EDF7E6',
      border: '#7BA663',
      imageUrl: null,
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M22 52 L30 33 H34 L42 52 Z" fill="#D9B791"/>
        <polygon points="16,46 24,14 32,46" fill="#4D8A4E" stroke="#2D572E" stroke-width="2" stroke-linejoin="round"/>
        <rect x="22" y="45" width="4" height="7" fill="#7A4F30"/>
        <polygon points="32,46 40,14 48,46" fill="#609E56" stroke="#2D572E" stroke-width="2" stroke-linejoin="round"/>
        <rect x="38" y="45" width="4" height="7" fill="#7A4F30"/>
        <line x1="32" y1="36" x2="32" y2="50" stroke="#FFF7EB" stroke-width="1.6" stroke-dasharray="3 3"/>
      </svg>`
    }
  ];

  const TILE_MAP = Object.fromEntries(TILE_THEMES.map((t) => [t.id, t]));

  // 4. '커피브루 키우기' 설비 및 인테리어 소품 데이터 배열
  //    - category: 'facility' (Lv.1~5 강화형) | 'prop' (즉시 배치 소품형)
  //    - season: 'basic' (향후 'spring_picnic', 'winter_christmas' 등 확장 전용 필드)
  //    - imageUrl: null (향후 PNG 이미지 경로 지정 시 즉시 교체 가능)
  const CAFE_ITEMS = [
    // ---------- 핵심 설비 (Lv.1 ~ Lv.5) ----------
    {
      id: 'coffee_bar',
      category: 'facility',
      season: 'basic',
      name: '커피머신 & 브루잉 바',
      icon: '☕',
      maxLevel: 5,
      defaultLevel: 1,
      imageUrl: null,
      desc: '스페셜티 에스프레소와 핸드드립 커피 판매 수익을 높입니다.',
      // 각 레벨별 [골드 비용, 원두 비용, 손님당 커피 수익, 분당 기본 매출, 인테리어 점수, 단계명]
      levels: [
        { gold: 0,    beans: 0,  coffeePrice: 18, idlePerMin: 24, score: 20,  label: 'Lv.1 핸드드립 스타터 바' },
        { gold: 120,  beans: 15, coffeePrice: 28, idlePerMin: 42, score: 45,  label: 'Lv.2 1구 에스프레소 머신' },
        { gold: 280,  beans: 35, coffeePrice: 42, idlePerMin: 68, score: 80,  label: 'Lv.3 2구 스페셜티 머신 & 그라인더' },
        { gold: 520,  beans: 60, coffeePrice: 60, idlePerMin: 105, score: 125, label: 'Lv.4 진안고원 로스터리 바' },
        { gold: 880,  beans: 95, coffeePrice: 85, idlePerMin: 155, score: 190, label: 'Lv.5 커피브루 시그니처 마스터 바' }
      ]
    },
    {
      id: 'brunch_showcase',
      category: 'facility',
      season: 'basic',
      name: '샌드위치·샐러드 쇼케이스',
      icon: '🥪',
      maxLevel: 5,
      defaultLevel: 0,
      imageUrl: null,
      desc: '해금 시 샌드위치·샐러드·크루아상 브런치 주문이 열리고 추가 매출이 발생합니다.',
      levels: [
        { gold: 110,  beans: 15, brunchBonus: 22, idlePerMin: 18, score: 25,  label: 'Lv.1 유리 돔 크루아상 트레이' },
        { gold: 240,  beans: 30, brunchBonus: 36, idlePerMin: 36, score: 55,  label: 'Lv.2 수제 샌드위치 쇼케이스' },
        { gold: 430,  beans: 50, brunchBonus: 54, idlePerMin: 60, score: 95,  label: 'Lv.3 신선 고원 샐러드 & 브런치 바' },
        { gold: 700,  beans: 75, brunchBonus: 78, idlePerMin: 95, score: 145, label: 'Lv.4 2단 스페셜티 베이커리 진열장' },
        { gold: 1080, beans: 110, brunchBonus: 110, idlePerMin: 145, score: 215, label: 'Lv.5 진안고원 시그니처 브런치 바' }
      ]
    },
    {
      id: 'seating_set',
      category: 'facility',
      season: 'basic',
      name: '테이블 & 의자 세트',
      icon: '🪑',
      maxLevel: 5,
      defaultLevel: 1,
      imageUrl: null,
      desc: '최대 수용 손님 수를 늘리고 아늑한 10평형 매장 분위기 점수를 올립니다.',
      levels: [
        { gold: 0,    beans: 0,  maxGuests: 2, idlePerMin: 12, score: 20,  label: 'Lv.1 아담한 원목 2인석' },
        { gold: 140,  beans: 15, maxGuests: 3, idlePerMin: 26, score: 50,  label: 'Lv.2 창가 바 스툴 추가 (3석)' },
        { gold: 310,  beans: 35, maxGuests: 4, idlePerMin: 46, score: 90,  label: 'Lv.3 우드 2테이블 세트 (4석)' },
        { gold: 560,  beans: 60, maxGuests: 5, idlePerMin: 74, score: 140, label: 'Lv.4 푹신한 라탄 소파석 (5석)' },
        { gold: 920,  beans: 95, maxGuests: 6, idlePerMin: 112, score: 210, label: 'Lv.5 10평형 완전체 감성 라운지 (6석)' }
      ]
    },

    // ---------- 매장 인테리어 소품 (구매 시 즉시 배치 + 팁 확률 증가) ----------
    {
      id: 'prop_plant',
      category: 'prop',
      season: 'basic',
      name: '진안 편백 & 몬스테라 화분',
      icon: '🌿',
      maxLevel: 1,
      defaultLevel: 0,
      imageUrl: null,
      goldCost: 90,
      beanCost: 10,
      score: 35,
      tipChanceBonus: 0.08,
      desc: '매장 구석에 싱그러운 초록 화분을 놓아 팁 확률을 +8% 높입니다.'
    },
    {
      id: 'prop_maisan_frame',
      category: 'prop',
      season: 'basic',
      name: '마이산 수채화 액자',
      icon: '🖼️',
      maxLevel: 1,
      defaultLevel: 0,
      imageUrl: null,
      goldCost: 160,
      beanCost: 20,
      score: 55,
      tipChanceBonus: 0.10,
      desc: '진안 마이산 암마이봉·수마이봉 액자를 벽에 걸어 팁 확률을 +10% 높입니다.'
    },
    {
      id: 'prop_sign',
      category: 'prop',
      season: 'basic',
      name: '커피브루 우드 간판 & 메뉴판',
      icon: '🪧',
      maxLevel: 1,
      defaultLevel: 0,
      imageUrl: null,
      goldCost: 240,
      beanCost: 30,
      score: 75,
      tipChanceBonus: 0.12,
      desc: '따뜻한 COFFEE BREW 우드 간판과 메뉴보드로 팁 확률을 +12% 높입니다.'
    },
    {
      id: 'prop_lighting',
      category: 'prop',
      season: 'basic',
      name: '따뜻한 펜던트 & 페어리 조명',
      icon: '💡',
      maxLevel: 1,
      defaultLevel: 0,
      imageUrl: null,
      goldCost: 320,
      beanCost: 40,
      score: 95,
      tipChanceBonus: 0.12,
      desc: '아늑한 은은한 조명으로 매장 분위기를 살리고 팁 확률을 +12% 높입니다.'
    },
    {
      id: 'prop_lp_shelf',
      category: 'prop',
      season: 'basic',
      name: 'LP 턴테이블 & 마이산 돌탑 선반',
      icon: '🎵',
      maxLevel: 1,
      defaultLevel: 0,
      imageUrl: null,
      goldCost: 450,
      beanCost: 55,
      score: 120,
      tipChanceBonus: 0.15,
      desc: '감성 LP와 마이산 미니 돌탑 오브제로 팁 확률을 +15% 높입니다.'
    }
  ];

  const ITEM_MAP = Object.fromEntries(CAFE_ITEMS.map((item) => [item.id, item]));

  // 카페 레벨 기준 (인테리어 점수 누적에 따라 상승)
  const CAFE_LEVELS = [
    { level: 1, title: 'Lv.1 첫 오픈 10평 카페', minScore: 0 },
    { level: 2, title: 'Lv.2 진안읍 단골 카페', minScore: 90 },
    { level: 3, title: 'Lv.3 마이산 길목 브런치 카페', minScore: 220 },
    { level: 4, title: 'Lv.4 용담호 드라이브 명소', minScore: 400 },
    { level: 5, title: 'Lv.5 진안고원 스페셜티 1등', minScore: 630 },
    { level: 6, title: 'Lv.6 모두의 커피브루 명가', minScore: 900 }
  ];

  // 퍼즐 스테이지 이름 순환 (진안군 명소 여정)
  const PUZZLE_STAGES = [
    '마이산 벚꽃길 오픈 타임',
    '진안읍 아침 원두 로스팅',
    '용담호 물안개 드라이브',
    '메타세쿼이아길 오후 티타임',
    '진안고원 사과·오미자 수확제',
    '마이산 탑사 황금빛 노을'
  ];

  global.CoffeeBrewData = {
    GAME_CONFIG,
    SEASONS,
    TILE_THEMES,
    TILE_MAP,
    CAFE_ITEMS,
    ITEM_MAP,
    CAFE_LEVELS,
    PUZZLE_STAGES
  };
})(window);
