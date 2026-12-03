// ============================================================================
// 커피브루 키우기 × 진안군 사천성 — 마스터 설정 및 데이터 카탈로그
// ----------------------------------------------------------------------------
// [유지보수 가이드]
// 1. 밸런스/무한모드 전환 기준/최소 제한시간/최대 그림 종류 -> GAME_CONFIG 수정
// 2. 1~10단계 스테이지 난이도 곡선 -> STAGE_PRESETS 배열 수정
// 3. 타일 이미지를 PNG로 교체 -> TILE_THEMES 항목의 imageUrl 에 경로 입력
// 4. 시즌 가구/설비 추가 -> CAFE_ITEMS 배열에 season: 'spring_picnic' 등으로 항목 추가
// ============================================================================

(function (global) {
  'use strict';

  // 1. 게임 전역 밸런스 설정 (한곳에서 즉시 조정)
  const GAME_CONFIG = {
    storageKey: 'coffeebrew_jinan_v2',

    // 스테이지 & 무한 모드 규칙 (요청 기준 분리)
    basicStageCount: 10,          // 기본 스테이지 수 (10단계 클리어 후 11단계부터 무한 모드)
    endlessCols: 6,               // 무한 모드 보드 가로 칸수 (6x8 고정)
    endlessRows: 8,               // 무한 모드 보드 세로 칸수
    endlessStartTimeSec: 83,      // 무한 모드 첫 단계(11단계) 제한 시간 (초)
    endlessTimeDropPerStage: 2,   // 무한 모드 단계당 감소 시간 (초)
    endlessMinTimeSec: 65,        // 무한 모드 최소 제한 시간 하한선 (초)
    endlessMaxTileTypes: 16,      // 무한 모드 최대 그림 종류 수
    endlessComboWindowMs: 3000,   // 무한 모드 콤보 유지 시간 (3.0초)
    endlessBaseMultiplier: 2.5,   // 무한 모드 기준 보상 배율 (10단계 기준 2.5x)
    endlessMultiplierStep: 0.15,  // 무한 모드 단계당 추가 보상 배율

    // 퍼즐 도구 기본 횟수
    initialHints: 3,              // 스테이지당 기본 힌트 횟수
    initialShuffles: 2,           // 스테이지당 기본 패 섞기 횟수

    // 보상 기본값 및 배율
    rewardMultiplier: {
      beans: 1.0,                 // 원두 획득 전역 배율
      gold: 1.0,                  // 골드 획득 전역 배율
      stageBaseBeans: 24,         // 1.0배 기준 스테이지 기본 원두
      stageBaseGold: 90,          // 1.0배 기준 스테이지 기본 골드
      timeBonusBeansPer10Sec: 2,  // 타임어택 남은 10초당 원두
      timeBonusGoldPerSec: 1.2,   // 타임어택 남은 1초당 골드
      comboBonusGold: 8,          // 최대 콤보당 추가 골드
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

  // 2. 1~10단계 점진적 기본 스테이지 프리셋
  //    4x6(24타일) -> 6x6(36타일) -> 6x8(48타일)
  //    그림 6종 -> 15종 | 제한시간 120초 -> 85초 | 콤보 4.5초 -> 3.0초 | 배율 1.0배 -> 2.5배
  const STAGE_PRESETS = [
    { stage: 1,  name: '진안읍 첫 오픈 워밍업',      cols: 4, rows: 6, tileTypes: 6,  timeLimitSec: 120, comboWindowMs: 4500, rewardMultiplier: 1.00 },
    { stage: 2,  name: '마이산 벚꽃길 아침 산책',    cols: 4, rows: 6, tileTypes: 8,  timeLimitSec: 115, comboWindowMs: 4300, rewardMultiplier: 1.15 },
    { stage: 3,  name: '향긋한 원두 로스팅 타임',    cols: 4, rows: 6, tileTypes: 10, timeLimitSec: 110, comboWindowMs: 4100, rewardMultiplier: 1.30 },
    { stage: 4,  name: '진안읍 로터리 브런치 주문',  cols: 6, rows: 6, tileTypes: 10, timeLimitSec: 108, comboWindowMs: 3900, rewardMultiplier: 1.45 },
    { stage: 5,  name: '용담호 물안개 드라이브',     cols: 6, rows: 6, tileTypes: 12, timeLimitSec: 104, comboWindowMs: 3750, rewardMultiplier: 1.60 },
    { stage: 6,  name: '메타세쿼이아길 오후 티타임', cols: 6, rows: 6, tileTypes: 13, timeLimitSec: 100, comboWindowMs: 3600, rewardMultiplier: 1.80 },
    { stage: 7,  name: '마이산 탑사 천지탑 여정',    cols: 6, rows: 8, tileTypes: 12, timeLimitSec: 96,  comboWindowMs: 3450, rewardMultiplier: 1.95 },
    { stage: 8,  name: '구봉산 구름다리 단풍 산책',  cols: 6, rows: 8, tileTypes: 13, timeLimitSec: 92,  comboWindowMs: 3300, rewardMultiplier: 2.15 },
    { stage: 9,  name: '진안고원 사과·오미자 축제',  cols: 6, rows: 8, tileTypes: 14, timeLimitSec: 88,  comboWindowMs: 3150, rewardMultiplier: 2.30 },
    { stage: 10, name: '진안고원 마스터 바리스타전', cols: 6, rows: 8, tileTypes: 15, timeLimitSec: 85,  comboWindowMs: 3000, rewardMultiplier: 2.50 }
  ];

  // 무한 모드 스테이지 이름 순환
  const ENDLESS_STAGE_NAMES = [
    '무한 고원 스페셜티 러시',
    '마이산 새벽 안개 로스팅',
    '용담호 별빛 카페 영업',
    '구봉산 정상 힐링 브루잉',
    '진안고원 사계절 축제'
  ];

  // 3. 시즌 메타 정의 (추후 시즌 업데이트 시 항목 추가만으로 확장)
  const SEASONS = [
    { id: 'basic', name: '기본 스페셜티', badge: '상시' }
    // { id: 'spring_picnic', name: '봄 마이산 피크닉', badge: '봄 시즌' },
    // { id: 'winter_christmas', name: '겨울 고원 크리스마스', badge: '겨울 시즌' }
  ];

  // 4. 진안군 테마 사천성 타일 16종 (기본 12종 + 고난도/무한모드용 진안 특화 4종)
  //    imageUrl에 PNG 경로 입력 시 SVG 대신 즉시 이미지로 교체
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
    },
    // --- 13~16번: 후반 스테이지 및 무한 모드(최대 16종)용 진안군 특화 타일 ---
    {
      id: 'tapsa',
      name: '마이산 탑사',
      shortName: '탑사돌탑',
      bg: '#EFEBE6',
      border: '#9C8E80',
      imageUrl: null,
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <ellipse cx="32" cy="51" rx="20" ry="5" fill="#C4B6A6"/>
        <rect x="17" y="42" width="30" height="8" rx="4" fill="#8C8076" stroke="#574D45" stroke-width="2"/>
        <rect x="20" y="33" width="24" height="8" rx="4" fill="#9E9287" stroke="#574D45" stroke-width="2"/>
        <rect x="23" y="24" width="18" height="8" rx="4" fill="#8A7E74" stroke="#574D45" stroke-width="2"/>
        <rect x="26" y="16" width="12" height="7" rx="3.5" fill="#A69A8F" stroke="#574D45" stroke-width="2"/>
        <circle cx="32" cy="12" r="4" fill="#786C63" stroke="#574D45" stroke-width="1.8"/>
      </svg>`
    },
    {
      id: 'gubongsan',
      name: '구봉산 구름다리',
      shortName: '구봉산',
      bg: '#FFF2E0',
      border: '#D98C5F',
      imageUrl: null,
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M6 49 L19 20 L31 49 Z" fill="#8C6D58" stroke="#523E31" stroke-width="2"/>
        <path d="M33 49 L45 18 L58 49 Z" fill="#785B48" stroke="#453328" stroke-width="2"/>
        <path d="M17 28 Q32 38 47 28" fill="none" stroke="#D94B43" stroke-width="4" stroke-linecap="round"/>
        <line x1="25" y1="32" x2="25" y2="26" stroke="#D94B43" stroke-width="1.8"/>
        <line x1="32" y1="33" x2="32" y2="27" stroke="#D94B43" stroke-width="1.8"/>
        <line x1="39" y1="32" x2="39" y2="26" stroke="#D94B43" stroke-width="1.8"/>
      </svg>`
    },
    {
      id: 'shiitake',
      name: '진안 표고버섯',
      shortName: '진안표고',
      bg: '#F4EBE0',
      border: '#B38964',
      imageUrl: null,
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M25 36h14l-2 16H27l-2-16z" fill="#F2DEC6" stroke="#9B7957" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M11 36 C11 20 20 14 32 14 C44 14 53 20 53 36 Z" fill="#8C593B" stroke="#52311D" stroke-width="2.4"/>
        <path d="M26 24 L38 24 M32 18 L32 30" stroke="#F8E7D2" stroke-width="3.2" stroke-linecap="round"/>
      </svg>`
    },
    {
      id: 'honey_tea',
      name: '진안 야생화꿀차',
      shortName: '진안꿀차',
      bg: '#FFF9D6',
      border: '#DFB145',
      imageUrl: null,
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <rect x="19" y="23" width="26" height="26" rx="7" fill="#F5B83D" stroke="#A36B14" stroke-width="2.4"/>
        <rect x="22" y="16" width="20" height="7" rx="3" fill="#FFF3D1" stroke="#A36B14" stroke-width="2"/>
        <polygon points="32,29 38,32.5 38,39.5 32,43 26,39.5 26,32.5" fill="#FFE285" stroke="#B87A14" stroke-width="1.8"/>
        <path d="M26 12 Q28 9 30 12M35 12 Q37 9 39 12" fill="none" stroke="#C98A2B" stroke-width="2" stroke-linecap="round"/>
      </svg>`
    }
  ];

  const TILE_MAP = Object.fromEntries(TILE_THEMES.map((t) => [t.id, t]));

  // 5. '커피브루 키우기' 설비 및 인테리어 소품 데이터 배열
  const CAFE_ITEMS = [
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
      levels: [
        { gold: 0,    beans: 0,   coffeePrice: 18, idlePerMin: 24,  score: 20,  label: 'Lv.1 핸드드립 스타터 바' },
        { gold: 120,  beans: 15,  coffeePrice: 28, idlePerMin: 42,  score: 45,  label: 'Lv.2 1구 에스프레소 머신' },
        { gold: 280,  beans: 35,  coffeePrice: 42, idlePerMin: 68,  score: 80,  label: 'Lv.3 2구 스페셜티 머신 & 그라인더' },
        { gold: 520,  beans: 60,  coffeePrice: 60, idlePerMin: 105, score: 125, label: 'Lv.4 진안고원 로스터리 바' },
        { gold: 880,  beans: 95,  coffeePrice: 85, idlePerMin: 155, score: 190, label: 'Lv.5 커피브루 시그니처 마스터 바' }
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
        { gold: 110,  beans: 15,  brunchBonus: 22,  idlePerMin: 18,  score: 25,  label: 'Lv.1 유리 돔 크루아상 트레이' },
        { gold: 240,  beans: 30,  brunchBonus: 36,  idlePerMin: 36,  score: 55,  label: 'Lv.2 수제 샌드위치 쇼케이스' },
        { gold: 430,  beans: 50,  brunchBonus: 54,  idlePerMin: 60,  score: 95,  label: 'Lv.3 신선 고원 샐러드 & 브런치 바' },
        { gold: 700,  beans: 75,  brunchBonus: 78,  idlePerMin: 95,  score: 145, label: 'Lv.4 2단 스페셜티 베이커리 진열장' },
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
        { gold: 0,    beans: 0,  maxGuests: 2, idlePerMin: 12,  score: 20,  label: 'Lv.1 아담한 원목 2인석' },
        { gold: 140,  beans: 15, maxGuests: 3, idlePerMin: 26,  score: 50,  label: 'Lv.2 창가 바 스툴 추가 (3석)' },
        { gold: 310,  beans: 35, maxGuests: 4, idlePerMin: 46,  score: 90,  label: 'Lv.3 우드 2테이블 세트 (4석)' },
        { gold: 560,  beans: 60, maxGuests: 5, idlePerMin: 74,  score: 140, label: 'Lv.4 푹신한 라탄 소파석 (5석)' },
        { gold: 920,  beans: 95, maxGuests: 6, idlePerMin: 112, score: 210, label: 'Lv.5 10평형 완전체 감성 라운지 (6석)' }
      ]
    },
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

  const CAFE_LEVELS = [
    { level: 1, title: 'Lv.1 첫 오픈 10평 카페', minScore: 0 },
    { level: 2, title: 'Lv.2 진안읍 단골 카페', minScore: 90 },
    { level: 3, title: 'Lv.3 마이산 길목 브런치 카페', minScore: 220 },
    { level: 4, title: 'Lv.4 용담호 드라이브 명소', minScore: 400 },
    { level: 5, title: 'Lv.5 진안고원 스페셜티 1등', minScore: 630 },
    { level: 6, title: 'Lv.6 모두의 커피브루 명가', minScore: 900 }
  ];

  /**
   * 단계 번호(1~10 기본, 11+ 무한 모드)에 맞는 스테이지 스펙 반환
   */
  function getStageSpec(stageNum) {
    const basicLimit = GAME_CONFIG.basicStageCount;
    if (stageNum <= basicLimit) {
      const idx = Math.max(0, Math.min(stageNum - 1, STAGE_PRESETS.length - 1));
      const p = STAGE_PRESETS[idx];
      return {
        ...p,
        stage: stageNum,
        isEndless: false
      };
    }

    // 11단계 이상: 무한 모드
    const endlessStep = stageNum - basicLimit; // 11단계 -> 1, 12단계 -> 2 ...
    const timeLimitSec = Math.max(
      GAME_CONFIG.endlessMinTimeSec,
      GAME_CONFIG.endlessStartTimeSec - (endlessStep - 1) * GAME_CONFIG.endlessTimeDropPerStage
    );
    const tileTypes = Math.min(GAME_CONFIG.endlessMaxTileTypes, TILE_THEMES.length);
    const rewardMultiplier =
      Math.round((GAME_CONFIG.endlessBaseMultiplier + endlessStep * GAME_CONFIG.endlessMultiplierStep) * 100) / 100;
    const name = ENDLESS_STAGE_NAMES[(endlessStep - 1) % ENDLESS_STAGE_NAMES.length];

    return {
      stage: stageNum,
      name,
      cols: GAME_CONFIG.endlessCols,
      rows: GAME_CONFIG.endlessRows,
      tileTypes,
      timeLimitSec,
      comboWindowMs: GAME_CONFIG.endlessComboWindowMs,
      rewardMultiplier,
      isEndless: true
    };
  }

  global.CoffeeBrewData = {
    GAME_CONFIG,
    STAGE_PRESETS,
    ENDLESS_STAGE_NAMES,
    SEASONS,
    TILE_THEMES,
    TILE_MAP,
    CAFE_ITEMS,
    ITEM_MAP,
    CAFE_LEVELS,
    getStageSpec
  };
})(window);
