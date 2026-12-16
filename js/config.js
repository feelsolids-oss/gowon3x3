// ============================================================================
// js/config.js — 커피브루 키우기 × 진안군 사천성 순수 데이터 및 밸런스 설정
// ----------------------------------------------------------------------------
// 모든 밸런스 수치(시간, 보상량, 건축비, 가구 가격, 손님 스폰 간격 등)를
// 이 파일 상단에서 숫자만 수정하면 게임 전체에 즉시 반영됩니다.
// ============================================================================

(function (global) {
  'use strict';

  // ============================================================================
  // Supabase 무료 클라우드 DB 실시간 랭킹 설정 (키만 교체하면 즉시 전환 가능)
  // - 전체 URL('https://xxxx.supabase.co') 또는 프로젝트 Ref('xxxx') 모두 자동 인식
  // - 미입력('YOUR_...') 또는 오프라인 시 로컬 연습 리그로 자동 폴백
  // ============================================================================
  const SUPABASE_URL = 'https://jetqghsrndiwfblbjmpn.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_pfPeazAYnxEbq-mHGhzKmw_6UKKQk4K';

  const GAME_CONFIG = {
    storageKey: 'coffeebrew_tycoon_v1',

    // 14m x 14m 기본 데크 및 골드 단계별 부지 확장 (Lv.1 ~ Lv.5)
    gridCols: 14,
    gridRows: 14,
    DECK_EXPANSIONS: [
      {
        level: 1, gridSize: 14, cost: 0, defaultZoom: 1.0, desc: '기본 14×14 야외 우드 데크',
        buildings: { main: { r: 1, c: 4 } }
      },
      {
        level: 2, gridSize: 18, cost: 1500, defaultZoom: 0.85, desc: '야외 테라스 공간 확장',
        buildings: { main: { r: 1, c: 6 } }
      },
      {
        level: 3, gridSize: 22, cost: 4000, defaultZoom: 0.72, desc: '야외 광장 데크 확장',
        buildings: { main: { r: 2, c: 8 } }
      },
      {
        level: 4, gridSize: 26, cost: 9000, defaultZoom: 0.62, desc: '대형 야외 브런치 가든 확장',
        buildings: { main: { r: 2, c: 10 } }
      },
      {
        level: 5, gridSize: 30, cost: 18000, defaultZoom: 0.54, desc: '진안 야외 플래그십 대지 완성',
        buildings: { main: { r: 2, c: 12 } }
      }
    ],
    cameraMinZoom: 0.45,
    cameraMaxZoom: 1.45,
    // 후면 본채(노란 메인 컨테이너) 단일 본채 구성 — 양쪽 독채 없이 데크 전역 야외 다이닝 개방!
    BUILDING_FOOTPRINTS: {
      main: { key: 'main', name: '본채 (노란 메인 컨테이너)', reqStage: 1, defaultR: 1, defaultC: 4, spanR: 3, spanC: 6 }
    },

    // 시작 재화 (1단계 1판 클리어 시 즉시 Stage 1 미니 컨테이너 건축 가능)
    startingBeans: 15,
    startingGold: 80,

    // 퍼즐 스테이지 & 무한 모드 설정 (1~10단계: 초등 저학년 맞춤형 튜토리얼 / 11단계~: 무한 모드 연착륙)
    basicStageCount: 10,
    endlessCols: 6,
    endlessRows: 8,
    endlessMaxTileTypes: 16,
    endlessMinTimeSec: 65,
    endlessTimeDropPerStage: 4,
    endlessComboWindowMs: 3000,
    endlessBaseMultiplier: 1.75,
    endlessMultiplierStep: 0.15,

    // 전 세대 2트랙 모드 배율
    relaxModeMultiplier: 1.0,
    openRunModeMultiplier: 1.35,

    // 퍼즐 기본 보상 (1단계 1.0x 기준: 약 원두 60개 + 골드 300G)
    baseStageBeans: 60,
    baseStageGold: 300,
    openRunTimeBonusGoldPerSec: 1.5,
    openRunTimeBonusBeansPer10Sec: 2,
    comboBonusGoldPerStep: 12,

    // 보조 아이템 (1~10단계 튜토리얼: 힌트 5회·셔플 3회 / 11단계+ 무한: 힌트 3회·셔플 2회)
    tutorialHints: 5,
    tutorialShuffles: 3,
    initialHints: 3,
    initialShuffles: 2,
    extraHintGoldCost: 80,
    extraShuffleGoldCost: 100,

    // 연속 실패 보정 (DDA: 동일 스테이지 2회 연속 시간초과 시 다음 도전 +15초)
    ddaFailThreshold: 2,
    ddaBonusSec: 15,

    // 카페 운영 & 손님 AI 밸런스
    baseGuestSpawnMs: 4200,         // 기본 손님 스폰 간격 (인테리어 점수로 단축)
    minGuestSpawnMs: 1700,          // 최단 손님 스폰 간격
    guestWalkSpeed: 3.4,            // 초당 이동 칸수
    guestDrinkDurationMs: 3400,     // 착석 후 커피 음용 시간
    baseTipChance: 0.12,            // 기본 팁 확률
    tipBonusRatio: 0.5,             // 팁 당첨 시 추가 수익 비율
    outdoorDiningBonusRatio: 0.25,  // 야외 좌석 가구 착석 식사 시 추가 단가 보너스 (+25%)
    idleTickMs: 5000,               // 방치 기본 매출 정산 주기
    idleBaseGoldPerTick: 6,         // 기본 아메리카노 방치 매출
    hipmangiPhotoChance: 0.45,      // 힙망이 포토존 앞에서 손님이 멈춰 '📸 찰칵!' 찍을 확률
    wifeBrunchOrderMs: 920,         // Stage 3 사모님 합류 시 주문 처리 시간 (기본 1350ms -> 920ms 단축)
    wifeBrunchBonusGold: 18,        // Stage 3 사모님 합류 시 브런치/델리 추가 단가 보너스
    truckCooldownSec: 60,           // Stage 4 커피부릉 케이터링 왕복 시간(초, 테스트용 60초)
    truckRewardGold: 480,           // 커피부릉 귀환 보너스 골드
    truckRewardBeans: 45,           // 커피부릉 귀환 보너스 원두

    // 주간 한정 로테이션 럭키 캡슐 가챠 (오직 게임머니 골드 전용 · 주간 첫 10연차 60% 특가)
    GACHA: {
      singleCost: 5000,
      tenBaseCost: 50000,           // 10회 정가 (취소선 표기용)
      tenCost: 45000,               // 일반 10회 연속 뽑기 (10% 상시 할인 + SR+ 확정)
      weeklySpecialTenCost: 20000,  // 이번 주 첫 10회 연속 뽑기 60% 특가 (KST 월요일 00:00 초기화)
      levelPriceTiers: [
        { fromLevel: 1,  unitCost: 5000 },
        { fromLevel: 4,  unitCost: 12000 },
        { fromLevel: 7,  unitCost: 30000 },
        { fromLevel: 10, unitCost: 70000 },
        { fromLevel: 13, unitCost: 150000 }
      ],
      tenDiscount: 0.9,
      singleMarkup: 1.15,
      dailyGoldPullLimit: 20,
      secondBuyMultiplier: 1.6,
      weeklySpecialKeep: true,
      ssrRate: 0.035,               // 이번 주 한정 SSR 3.5%
      srRate: 0.165,                // 희귀 SR 16.5%
      rRate: 0.80,                  // 일반 R 80.0%
      pityLimit: 30,                // 30회 천장 100% 확정
      starThresholds: [1, 2, 4, 7, 10], // ★1(1) -> ★2(2) -> ★3(4) -> ★4(7) -> ★5(10)
      starMultipliers: [1.0, 1.35, 1.7, 2.1, 2.5], // 성급별 고유 버프 배율 (최대 2.5배)
      maxStarSsrStampReward: 3,     // SSR ★5 만렙 중복 획득 시 지급 황금 스탬프 (+3개)
      maxStarSrStampReward: 1,      // SR ★5 만렙 중복 획득 시 지급 황금 스탬프 (+1개)
      maxStarRPieceReward: 1,       // R ★5 만렙 중복 획득 시 지급 스탬프 조각 (+1조각)
      stampPiecesPerStamp: 5,       // 스탬프 조각 5개 달성 시 황금 스탬프 +1개 자동 전환
      stampExchangeCost: 15,        // 스탬프 교환소 복각 SSR 교환 비용
      honorStampExchangeCost: 10,   // 스탬프 교환소 무한 명예 보상 교환 비용 (황금 스탬프 10개)
      honorStampVibeBonus: 30       // 명예 보상 1회 교환당 영구 ✨분위기 +30 & 명예 후원 배지 강화
    },

    // 사천성 퍼즐 기믹 & 피버 타임 중앙 밸런스 설정
    PUZZLE_GIMMICKS: {
      feverComboThreshold: 7,       // 7콤보 달성 시 피버 타임 발동
      feverDurationSec: 6.0,        // 피버 타임 유지 시간 (초)
      feverRewardMultiplier: 2.0,   // 피버 중 매칭 골드/점수 배율
      feverBaseMatchGold: 15,       // 피버 중 1쌍 매칭당 기본 보너스 골드 (2배 = +30G)
      goldenPairsPerStage: 2,       // 판당 등장하는 황금 보너스 타일 쌍 수
      goldenBonusGold: 200,         // 황금 쌍 제거 시 즉시 추가 골드
      goldenBonusTimeSec: 3,        // 황금 쌍 제거 시 오픈런 모드 추가 시간(초)
      capsulePairChance: 0.5,       // 판당 럭키 캡슐 타일 쌍 등장 확률
      icePairsMin: 2,               // 얼음 스테이지 최소 얼음 쌍
      icePairsMax: 3                // 얼음 스테이지 최대 얼음 쌍
    },

    // 하이브리드 온라인 랭킹 연동 설정 (URL만 입력하면 즉시 실시간 랭킹 전환)
    RANKING_API: {
      provider: 'local',            // 'local' | 'firebase' | 'supabase' | 'gas'
      endpointUrl: '',              // 예: 'https://your-project.firebaseio.com/rankings.json' 또는 Apps Script / Supabase URL
      apiKey: ''                    // Supabase 등 인증 키 필요 시 입력
    }
  };

  // 하이브리드 이미지 에셋 경로 (파일이 없거나 onerror 시 자동 내장 벡터로 대체)
  const ASSET_PATHS = {
    deckBase: 'assets/deck_iso_base.webp',
    buildings: {
      stage1Mini: 'assets/building_stage1_mini.webp',
      stage2Yellow: 'assets/building_stage2_yellow.webp',
      stage3Hall: 'assets/building_stage3_hall.webp',
      1: 'assets/building_stage1_mini.webp',
      2: 'assets/building_stage2_yellow.webp',
      3: 'assets/building_stage3_hall.webp'
    },
    characters: {
      baristaHusband: 'assets/char_barista_husband.webp',
      baristaWife: 'assets/char_barista_wife.webp',
      customersYoung: 'assets/char_customers_young.webp',
      customersLocal: 'assets/char_customers_local.webp'
    },
    truck: 'assets/special_coffeebureung_truck.webp',
    mascot: 'assets/prop_hipmangi_standee.webp',
    furniture: {
      yellow_parasol: 'assets/prop_yellow_parasol.webp',
      stand_sign: 'assets/prop_menu_plants.webp',
      hipmangi_standee: 'assets/prop_hipmangi_standee.webp'
    },
    // 주간 한정 SSR & 가챠 스페셜 구조물 하이브리드 이미지 경로 (없으면 고퀄리티 Canvas 커스텀 일러스트 자동 사용)
    specials: {
      maisan_fountain: 'assets/special_maisan_fountain.webp',
      golden_roaster: 'assets/special_golden_roaster.webp',
      golden_hipmangi: 'assets/special_golden_hipmangi.webp',
      champion_boss_dahee: 'assets/special_champion_dahee.webp',
      statue_week2_dahee: './assets/statue_week2_dahee.webp',
      yongdam_campfire: 'assets/special_yongdam_campfire.webp'
    },
    tileSheets: [
      { path: 'assets/tiles_sheet_1.webp', ids: ['menu_americano', 'latte', 'sandwich', 'salad'] },
      { path: 'assets/tiles_sheet_2.webp', ids: ['lemon_ade', null, 'maisan', 'hongsam'] },
      { path: 'assets/tiles_sheet_3.webp', ids: ['apple', 'heukdwaeji', 'omija', 'yongdam'] },
      { path: 'assets/tiles_sheet_4.webp', ids: ['unilam', 'gotgam', 'hipmangi', null] }
    ],
    tiles: {
      americano: 'assets/tile_jucheon_pyogo.webp',
      omija: 'assets/tile_ancheon_podo.webp',
      hipmangi: 'assets/tile_seongsu_makgeolli.webp'
    }
  };

  // 진안군 & 커피브루 사천성 타일 16종
  // (카테고리별 파스텔 틴트: 음료=크림옐로우, 브런치=연살구, 진안 자연=연민트·하늘, 특산물·캐릭터=연분홍·연라벤더)
  const TILE_THEMES = [
    {
      id: 'americano', name: '주천표고', shortName: '주천표고', bg: '#FDF3E7', border: '#B07246',
      svg: `<svg viewBox="0 0 64 64"><image href="assets/tile_jucheon_pyogo.webp" x="1.5" y="1.5" width="61" height="61" preserveAspectRatio="xMidYMid meet"/></svg>`
    },
    {
      id: 'jinan_cherry', name: '진안 벚꽃길', shortName: '진안벚꽃길', bg: '#FFEBF2', border: '#E87CA4',
      svg: `<svg viewBox="0 0 64 64"><rect x="6" y="8" width="52" height="47" rx="11" fill="#FFF1F6" stroke="#4A3123" stroke-width="2.2"/><path d="M14 54 L28 37 H36 L50 54 Z" fill="#8C7E8A"/><circle cx="16" cy="24" r="10" fill="#FF9EC4"/><circle cx="48" cy="24" r="10" fill="#FF9EC4"/><circle cx="32" cy="16" r="10" fill="#FFB8D4"/></svg>`
    },
    {
      id: 'kim_junghoon', name: '진안초 김정훈', shortName: '김정훈', bg: '#E5F6FF', border: '#4A9ED9',
      svg: `<svg viewBox="0 0 64 64"><path d="M13 58 C13.5 47 19 42.5 32 42.5 C45 42.5 50.5 47 51 58 Z" fill="#3B9AE1" stroke="#4A3123" stroke-width="2.3"/><circle cx="32" cy="29.5" r="15" fill="#FFE1C4" stroke="#4A3123" stroke-width="2.3"/><path d="M16.5 29 C16 17 22.5 11.5 32 11.5 C41.5 11.5 48 17 47.5 29 Z" fill="#3B2820"/><circle cx="26" cy="30.5" r="2.5" fill="#2A1B14"/><circle cx="38" cy="30.5" r="2.5" fill="#2A1B14"/><path d="M27.2 35.5 Q32 41 36.8 35.5 Z" fill="#D9535F"/></svg>`
    },
    {
      id: 'bugwi_meta', name: '부귀메타세콰이어길', shortName: '부귀메타길', bg: '#E6F6E8', border: '#4D9A62',
      svg: `<svg viewBox="0 0 64 64"><rect x="6" y="8" width="52" height="47" rx="11" fill="#DCF2FF" stroke="#4A3123" stroke-width="2.2"/><path d="M13 54 L28 36 H36 L51 54 Z" fill="#66707A"/><path d="M8 44 L15 11 L22 44 Z M42 44 L49 11 L56 44 Z" fill="#2E7D47" stroke="#4A3123" stroke-width="2"/></svg>`
    },
    {
      id: 'kim_junghyo', name: '진안초 김정효', shortName: '김정효', bg: '#FFF0F5', border: '#E86FA0',
      svg: `<svg viewBox="0 0 64 64"><circle cx="13.5" cy="28" r="7" fill="#4A2E20" stroke="#4A3123" stroke-width="2.1"/><circle cx="50.5" cy="28" r="7" fill="#4A2E20" stroke="#4A3123" stroke-width="2.1"/><path d="M14 58 C14.5 47 20 42.5 32 42.5 C44 42.5 49.5 47 50 58 Z" fill="#FF7AA8" stroke="#4A3123" stroke-width="2.3"/><circle cx="32" cy="29.5" r="15" fill="#FFE2C8" stroke="#4A3123" stroke-width="2.3"/><path d="M17 28.5 C17 16.5 23 11.5 32 11.5 C41 11.5 47 16.5 47 28.5 Z" fill="#4A2E20"/><circle cx="17.5" cy="22.5" r="3.2" fill="#FFD43B"/><circle cx="46.5" cy="22.5" r="3.2" fill="#FFD43B"/><circle cx="26" cy="30.5" r="2.5" fill="#2A1B14"/><circle cx="38" cy="30.5" r="2.5" fill="#2A1B14"/><path d="M27.8 35.8 Q32 40.4 36.2 35.8" fill="none" stroke="#4A3123" stroke-width="2.1" stroke-linecap="round"/></svg>`
    },
    {
      id: 'croissant', name: '마령고구마', shortName: '마령고구마', bg: '#FCEEFF', border: '#A64AC9',
      svg: `<svg viewBox="0 0 64 64"><ellipse cx="33" cy="54" rx="21" ry="3.8" fill="rgba(74,49,35,0.16)"/><path d="M27 14 Q25 10 28 6 M35 16 Q33 11 36 7" fill="none" stroke="#D97706" stroke-width="2" stroke-linecap="round" opacity="0.72"/><g transform="rotate(-24 26 32)"><ellipse cx="26" cy="32" rx="18" ry="10.5" fill="#A6267A" stroke="#4A3123" stroke-width="2.4"/><path d="M10 32 Q26 24 42 32" fill="none" stroke="#D65DB1" stroke-width="2.2" stroke-linecap="round" opacity="0.65"/></g><ellipse cx="38" cy="41" rx="15.5" ry="11.5" transform="rotate(10 38 41)" fill="#8E1D68" stroke="#4A3123" stroke-width="2.4"/><ellipse cx="38" cy="40.5" rx="12.6" ry="9" transform="rotate(10 38 40.5)" fill="#FFD43B" stroke="#E69F00" stroke-width="1.4"/><ellipse cx="36" cy="38.5" rx="5.5" ry="3.2" transform="rotate(10 36 38.5)" fill="#FFF3BF" opacity="0.85"/></svg>`
    },
    {
      id: 'maisan', name: '마이산', shortName: '마이산', bg: '#E6F7EE', border: '#65A880',
      svg: `<svg viewBox="0 0 64 64"><circle cx="48" cy="16" r="6.5" fill="#FFD66B"/><path d="M7 48 L22 18 Q25 13 28 18 L38 48 Z" fill="#5B8A66" stroke="#31543A" stroke-width="2.2" stroke-linejoin="round"/><path d="M26 48 L40 20 Q43 15 46 20 L57 48 Z" fill="#467350" stroke="#28472F" stroke-width="2.2" stroke-linejoin="round"/><path d="M9 48 Q32 42 55 48 L57 53 H7 Z" fill="#81AD75"/></svg>`
    },
    {
      id: 'hongsam', name: '진안홍삼', shortName: '진안홍삼', bg: '#FFF2E6', border: '#D96E48',
      svg: `<svg viewBox="0 0 64 64"><path d="M32 22 C22 12 11 12 9 19 C15 23 23 23 32 22 Z" fill="#58B552" stroke="#4A3123" stroke-width="2"/><path d="M32 22 C42 12 53 12 55 19 C49 23 41 23 32 22 Z" fill="#3F993B" stroke="#4A3123" stroke-width="2"/><circle cx="32" cy="11.5" r="4" fill="#F04452" stroke="#4A3123" stroke-width="1.8"/><path d="M32 20 C21.5 20 17.5 27.5 18.5 36.5 C19.5 44.5 24 49.5 32 49.5 C40 49.5 44.5 44.5 45.5 36.5 C46.5 27.5 42.5 20 32 20 Z" fill="#E0623B" stroke="#4A3123" stroke-width="2.4"/><circle cx="26.5" cy="32.5" r="2.6" fill="#2A1710"/><circle cx="37.5" cy="32.5" r="2.6" fill="#2A1710"/><path d="M28.2 37.2 Q32 42 35.8 37.2 Z" fill="#8C2318"/></svg>`
    },
    {
      id: 'apple', name: '고원사과', shortName: '고원사과', bg: '#FFE8EC', border: '#E07585',
      svg: `<svg viewBox="0 0 64 64"><path d="M32 18c-8-4-18 2-18 14 0 12 8 21 15 21 2 0 3-1 3-1s1 1 3 1c7 0 15-9 15-21 0-12-10-18-18-14z" fill="#E3444B" stroke="#962328" stroke-width="2.4"/><path d="M32 18 V10" stroke="#6E4427" stroke-width="3" stroke-linecap="round"/><path d="M32 13 C38 8 45 10 46 15 C40 17 35 16 32 13Z" fill="#5CA357"/></svg>`
    },
    {
      id: 'heukdwaeji', name: '마이돈흑돼지', shortName: '마이돈흑돼지', bg: '#F4ECFA', border: '#9D86B2',
      svg: `<svg viewBox="0 0 64 64"><polygon points="15,24 19,11 28,19" fill="#3E3B42" stroke="#222026" stroke-width="2"/><polygon points="49,24 45,11 36,19" fill="#3E3B42" stroke="#222026" stroke-width="2"/><circle cx="32" cy="35" r="18" fill="#4A464F" stroke="#222026" stroke-width="2.4"/><circle cx="25" cy="31" r="2.3" fill="#FFF"/><circle cx="39" cy="31" r="2.3" fill="#FFF"/><ellipse cx="32" cy="40" rx="8.5" ry="6" fill="#F2A7B5" stroke="#B86B7B" stroke-width="1.8"/><circle cx="29" cy="40" r="1.6" fill="#6E3B47"/><circle cx="35" cy="40" r="1.6" fill="#6E3B47"/></svg>`
    },
    {
      id: 'omija', name: '안천포도', shortName: '안천포도', bg: '#F6ECFF', border: '#8446C4',
      svg: `<svg viewBox="0 0 64 64"><image href="assets/tile_ancheon_podo.webp" x="1.5" y="1.5" width="61" height="61" preserveAspectRatio="xMidYMid meet"/></svg>`
    },
    {
      id: 'yongdam', name: '용담호', shortName: '용담호', bg: '#E4F5FC', border: '#5BA3C8',
      svg: `<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="22" fill="#BCE3F5" stroke="#4C8EB3" stroke-width="2.4"/><path d="M12 35 Q24 23 36 35 T52 35" fill="#69A874"/><path d="M11 38 C18 35 26 41 34 38 C42 35 48 40 53 38 L50 47 A20 20 0 0 1 14 47 Z" fill="#4191BF"/><path d="M20 44 Q26 41 32 44 T44 44" fill="none" stroke="#E8F8FF" stroke-width="2.2" stroke-linecap="round"/></svg>`
    },
    {
      id: 'unilam', name: '운일암반일암', shortName: '운일암반일암', bg: '#E3F7F4', border: '#55ABA2',
      svg: `<svg viewBox="0 0 64 64"><path d="M6 48 L18 16 L30 48 Z" fill="#6A7E78" stroke="#3E4E4A" stroke-width="2"/><path d="M34 48 L47 18 L58 48 Z" fill="#586C66" stroke="#354540" stroke-width="2"/><path d="M26 24 C30 32 24 40 28 52 H38 C34 40 40 32 34 24 Z" fill="#64C4DE"/><path d="M14 51 Q32 46 50 51" fill="none" stroke="#2F8BA8" stroke-width="4" stroke-linecap="round"/></svg>`
    },
    {
      id: 'gotgam', name: '정천곶감', shortName: '정천곶감', bg: '#FFF0DF', border: '#DC8540',
      svg: `<svg viewBox="0 0 64 64"><ellipse cx="32" cy="36" rx="18" ry="15" fill="#E8772E" stroke="#9C4512" stroke-width="2.4"/><ellipse cx="32" cy="38" rx="10" ry="7" fill="#FFF7EB" opacity="0.32"/><path d="M23 23 L32 17 L41 23 L36 27 L32 24 L28 27 Z" fill="#5D442C" stroke="#3B2918" stroke-width="1.6"/><line x1="32" y1="11" x2="32" y2="18" stroke="#5D442C" stroke-width="3" stroke-linecap="round"/></svg>`
    },
    {
      id: 'hipmangi', name: '성수막걸리', shortName: '성수막걸리', bg: '#F2F8EE', border: '#6A9955',
      svg: `<svg viewBox="0 0 64 64"><image href="assets/tile_seongsu_makgeolli.webp" x="1.5" y="1.5" width="61" height="61" preserveAspectRatio="xMidYMid meet"/></svg>`
    },
    {
      id: 'ppamangi', name: '빠망이', shortName: '빠망이', bg: '#FFF2DC', border: '#E0524C',
      svg: `<svg viewBox="0 0 64 64"><path d="M18 44 L10 58 H54 L46 44 Z" fill="#23252C" stroke="#14151A" stroke-width="2"/><path d="M20 44 H44 L45.5 58 H18.5 Z" fill="#E32229" stroke="#591114" stroke-width="2"/><rect x="19.5" y="54" width="25" height="4" fill="#FAD02C"/><path d="M21 24 C15.5 16 14 7 17.5 4.5 C21 4.5 25 11.5 26 20.5 Z M43 24 C48.5 16 50 7 46.5 4.5 C43 4.5 39 11.5 38 20.5 Z" fill="#E8242B" stroke="#591114" stroke-width="2.1"/><path d="M25.5 19.5 L24 11 L29 14.5 L32 9.5 L35 14.5 L40 11 L38.5 19.5 Z" fill="#FFE052" stroke="#8F5D00" stroke-width="1.8"/><ellipse cx="32" cy="30.5" rx="15" ry="13.5" fill="#E8242B" stroke="#591114" stroke-width="2.3"/><rect x="30.3" y="19.5" width="3.4" height="10" rx="1.4" fill="#FFF"/><path d="M22.5 28.5 Q25.2 24.5 27.9 28.5 M36.1 28.5 Q38.8 24.5 41.5 28.5" fill="none" stroke="#2B0B0C" stroke-width="2.3" stroke-linecap="round"/><ellipse cx="32" cy="38.2" rx="14.5" ry="8.2" fill="#F02D34" stroke="#591114" stroke-width="2.2"/><ellipse cx="27.2" cy="38.2" rx="2.2" ry="1.3" fill="#2B0B0C"/><ellipse cx="36.8" cy="38.2" rx="2.2" ry="1.3" fill="#2B0B0C"/></svg>`
    },
    {
      id: 'coffee_vroom', name: '동향수박', shortName: '동향수박', bg: '#E8FBF0', border: '#2B9348',
      svg: `<svg viewBox="0 0 64 64"><ellipse cx="33" cy="55" rx="22" ry="3.8" fill="rgba(74,49,35,0.16)"/><circle cx="26" cy="29" r="17.5" fill="#2D9348" stroke="#4A3123" stroke-width="2.4"/><path d="M18 14 C15 22 17 35 20 44 M26 12 C23 21 28 36 25 46 M34 14 C31 22 36 35 33 44" fill="none" stroke="#154D23" stroke-width="2.8" stroke-linecap="round"/><path d="M18 46 L40 22 L56 46 Q37 56 18 46 Z" fill="#2B9348" stroke="#4A3123" stroke-width="2.4" stroke-linejoin="round"/><path d="M21 44.5 L40 24.5 L53 44.5 Q37 52.5 21 44.5 Z" fill="#FFFDF5"/><path d="M23 43 L40 26.5 L51 43 Q37 49.5 23 43 Z" fill="#F03E4E"/><circle cx="36" cy="37" r="1.5" fill="#211A1D"/><circle cx="41" cy="35" r="1.5" fill="#211A1D"/><circle cx="44" cy="40" r="1.5" fill="#211A1D"/><circle cx="33" cy="42" r="1.5" fill="#211A1D"/></svg>`
    }
  ];

  const TILE_MAP = Object.fromEntries(TILE_THEMES.map((t) => [t.id, t]));

  // 진안고원 명소·특산물·마스코트 도감 (진안군 11개 읍·면 전역 커버)
  const JINAN_ENCYCLOPEDIA = [
    {
      id: 'maisan',
      title: '마이산',
      category: 'landmark',
      categoryLabel: '명소',
      town: '진안읍·마령면',
      tagline: '두 봉우리가 말의 귀를 닮은 세계 유일의 역고드름·돌탑 명산',
      detail: '암마이봉과 숫마이봉이 나란히 솟아 있으며, 탑사의 80여 개 돌탑과 신비로운 겨울 역고드름으로 유명한 진안의 상징입니다.',
      mapQuery: '전북 진안군 마이산도립공원',
      rewardBeans: 60,
      rewardGold: 3000
    },
    {
      id: 'yongdam',
      title: '용담호',
      category: 'landmark',
      categoryLabel: '명소',
      town: '용담면·상전면·안천면',
      tagline: '물안개와 윤슬이 어우러지는 진안고원의 푸른 호수 드라이브 명소',
      detail: '금강 상류를 품은 청정 인공호수로, 호수를 따라 이어지는 드라이브 코스와 용담호 사진문화관이 사계절 여행객을 반깁니다.',
      mapQuery: '전북 진안군 용담호',
      rewardBeans: 60,
      rewardGold: 3000
    },
    {
      id: 'unilam',
      title: '운일암반일암',
      category: 'landmark',
      categoryLabel: '명소',
      town: '주천면',
      tagline: '깎아지른 기암절벽과 맑은 계곡물이 흐르는 여름 최고의 힐링 피서지',
      detail: '구름만 날아들고 하루 중 반나절만 해가 비친다 하여 이름 붙은 대불천 계곡으로, 구름다리와 기암괴석이 장관을 이룹니다.',
      mapQuery: '전북 진안군 운일암반일암',
      rewardBeans: 60,
      rewardGold: 3000
    },
    {
      id: 'bugwi_meta',
      title: '부귀 메타세쿼이아길',
      category: 'landmark',
      categoryLabel: '명소',
      town: '부귀면',
      tagline: '사계절 영화·CF 촬영지로 사랑받는 초록빛 숲 터널 드라이브 코스',
      detail: '모래재로 이어지는 약 1.5km 구간의 메타세쿼이아 가로수길로, 봄 신록부터 가을 단풍·겨울 설경까지 빼어난 풍경을 자랑합니다.',
      mapQuery: '전북 진안군 부귀 메타세쿼이아길',
      rewardBeans: 60,
      rewardGold: 3000
    },
    {
      id: 'jinan_cherry',
      title: '진안 마이산 벚꽃길',
      category: 'landmark',
      categoryLabel: '명소',
      town: '진안읍·마령면',
      tagline: '남부보다 늦게 피어 4월 중순까지 흩날리는 고원의 꽃비 명소',
      detail: '진안고원의 서늘한 기후 덕분에 전국에서 가장 늦게 만개하는 벚꽃 터널로, 마이산 남부주차장에서 탑사까지 장관이 펼쳐집니다.',
      mapQuery: '전북 진안군 마이산 남부 벚꽃길',
      rewardBeans: 60,
      rewardGold: 3000
    },
    {
      id: 'hongsam',
      title: '진안홍삼',
      category: 'specialty',
      categoryLabel: '특산물',
      town: '진안읍',
      tagline: '대한민국 유일 홍삼특구 진안고원에서 자란 명품 6년근 홍삼',
      detail: '해발 400m 청정 고원의 큰 일교차 속에서 자라 사포닌 함량이 풍부하며, 매년 가을 진안홍삼축제가 열립니다.',
      mapQuery: '전북 진안군 진안홍삼스파',
      rewardBeans: 60,
      rewardGold: 3000
    },
    {
      id: 'apple',
      title: '진안 고원사과',
      category: 'specialty',
      categoryLabel: '특산물',
      town: '백운면·동향면',
      tagline: '일교차가 큰 해발 400m 고원에서 키워 아삭하고 당도가 뛰어난 사과',
      detail: '섬진강 발원지 데미샘 자락의 맑은 물과 풍부한 일조량 덕분에 과육이 단단하고 꿀이 꽉 찬 진안의 대표 과일입니다.',
      mapQuery: '전북 진안군 백운면',
      rewardBeans: 50,
      rewardGold: 2500
    },
    {
      id: 'heukdwaeji',
      title: '마이돈 흑돼지',
      category: 'specialty',
      categoryLabel: '특산물',
      town: '진안읍·성수면',
      tagline: '청정 진안고원에서 자라 쫄깃하고 깊은 풍미를 자랑하는 대표 먹거리',
      detail: '진안고원의 깨끗한 자연환경에서 사육해 육질이 탄탄하고 고소한 맛이 일품인 진안의 대표 별미입니다.',
      mapQuery: '전북 진안군 진안고원시장',
      rewardBeans: 50,
      rewardGold: 2500
    },
    {
      id: 'croissant',
      title: '마령고구마',
      category: 'specialty',
      categoryLabel: '특산물',
      town: '마령면',
      tagline: '황토밭과 큰 일교차가 빚어낸 달콤하고 포슬포슬한 진안의 명물',
      detail: '배수가 잘되는 마령면 황토밭에서 재배해 겨울철 군고구마로 구우면 꿀처럼 달콤한 풍미가 가득 퍼집니다.',
      mapQuery: '전북 진안군 마령면',
      rewardBeans: 50,
      rewardGold: 2500
    },
    {
      id: 'gotgam',
      title: '정천곶감',
      category: 'specialty',
      categoryLabel: '특산물',
      town: '정천면',
      tagline: '차가운 고원 바람으로 말려 쫀득하고 깊은 단맛이 살아있는 별미',
      detail: '용담호 인근 정천면의 청량한 겨울 바람에 자연 건조해 부드럽고 쫀득한 식감을 자랑하는 전통 특산물입니다.',
      mapQuery: '전북 진안군 정천면',
      rewardBeans: 50,
      rewardGold: 2500
    },
    {
      id: 'americano',
      title: '주천표고',
      category: 'specialty',
      categoryLabel: '특산물',
      town: '주천면',
      tagline: '운장산 자락 맑은 공기와 참나무에서 자라 향이 진한 표고버섯',
      detail: '큰 일교차 덕분에 갓이 두껍고 쫄깃하며 은은한 숲 향기가 진하게 살아있어 전국 미식가들이 찾는 특산물입니다.',
      mapQuery: '전북 진안군 주천면',
      rewardBeans: 50,
      rewardGold: 2500
    },
    {
      id: 'omija',
      title: '안천포도',
      category: 'specialty',
      categoryLabel: '특산물',
      town: '안천면',
      tagline: '용담호 인근 청정 고원에서 재배해 알이 굵고 새콤달콤한 명품 포도',
      detail: '낮에는 따사로운 햇볕, 밤에는 선선한 고원 바람을 맞고 자라 당도와 향이 뛰어난 여름철 인기 특산물입니다.',
      mapQuery: '전북 진안군 안천면',
      rewardBeans: 50,
      rewardGold: 2500
    },
    {
      id: 'hipmangi',
      title: '성수막걸리',
      category: 'specialty',
      categoryLabel: '특산물',
      town: '성수면',
      tagline: '맑은 고원 암반수와 전통 방식으로 빚어 깔끔하고 부드러운 진안의 맛',
      detail: '성수면의 깨끗한 물과 정성으로 빚어내 목넘김이 산뜻하고 구수한 진안의 대표 전통주입니다.',
      mapQuery: '전북 진안군 성수면',
      rewardBeans: 50,
      rewardGold: 2500
    },
    {
      id: 'coffee_vroom',
      title: '동향수박',
      category: 'specialty',
      categoryLabel: '특산물',
      town: '동향면',
      tagline: '진안 고원의 서늘한 밤기온 덕분에 아삭함과 당도가 일품인 여름 수박',
      detail: '해발 고도가 높은 동향면에서 재배해 과육이 아삭하고 당도가 높아 매년 여름 동향수박축제로도 사랑받습니다.',
      mapQuery: '전북 진안군 동향면',
      rewardBeans: 50,
      rewardGold: 2500
    },
    {
      id: 'ppamangi',
      title: '진안군 마스코트 빠망이',
      category: 'mascot',
      categoryLabel: '마스코트',
      town: '진안군 전역',
      tagline: '마이산의 정기를 품고 진안을 알리는 활기찬 홍보대사',
      detail: '말의 귀를 닮은 마이산 전설에서 태어난 진안군 캐릭터로, 진안의 명소와 축제를 즐겁게 안내합니다.',
      mapQuery: '전북 진안군청',
      rewardBeans: 70,
      rewardGold: 3500
    }
  ];
  const JINAN_ENCYCLOPEDIA_MAP = Object.fromEntries(JINAN_ENCYCLOPEDIA.map((item) => [item.id, item]));

  // 1~10단계 전 세대(어린이 ~ 70대 이상) 맞춤형 초반 밸런스 테이블 (전체 타일 수 행×열은 항상 짝수 유지)
  //  - Stage 1~3: 제한 시간 없음(noTimer) / Stage 4: 120초 + 매칭 성공 시마다 +5초 회복 / Stage 5: 6×8 표준 진입
  //  - earlyBigTiles: 보드 행·열이 작은 초반 스테이지는 화면 폭에 비례해 패·일러스트·글씨를 크게 확대
  const STAGE_PRESETS = [
    { stage: 1,  name: '14m 데크 첫 오픈',           cols: 4, rows: 4, tileTypes: 4,  timeLimitSec: 0,   noTimer: true,  earlyBigTiles: true, comboWindowMs: 6500, rewardMultiplier: 1.0  },
    { stage: 2,  name: '마이산 아침 원두 로스팅',    cols: 4, rows: 5, tileTypes: 5,  timeLimitSec: 0,   noTimer: true,  earlyBigTiles: true, comboWindowMs: 6500, rewardMultiplier: 1.05 },
    { stage: 3,  name: '진안읍 첫 손님 맞이',        cols: 5, rows: 6, tileTypes: 6,  timeLimitSec: 0,   noTimer: true,  earlyBigTiles: true, comboWindowMs: 6000, rewardMultiplier: 1.1  },
    { stage: 4,  name: '노란 파라솔 테라스 오픈',    cols: 6, rows: 6, tileTypes: 8,  timeLimitSec: 120, timeBonusPerMatchSec: 5, earlyBigTiles: true, comboWindowMs: 5800, rewardMultiplier: 1.15 },
    { stage: 5,  name: '용담호 물안개 드라이브',     cols: 6, rows: 8, tileTypes: 10, timeLimitSec: 150, comboWindowMs: 5500, rewardMultiplier: 1.2  },
    { stage: 6,  name: '수제청 브런치 피크타임',     cols: 6, rows: 8, tileTypes: 10, timeLimitSec: 150, comboWindowMs: 5200, rewardMultiplier: 1.25 },
    { stage: 7,  name: '운일암반일암 계곡 나들이',   cols: 6, rows: 8, tileTypes: 11, timeLimitSec: 145, comboWindowMs: 5000, rewardMultiplier: 1.35 },
    { stage: 8,  name: '진안고원 사과·곶감 장터',    cols: 6, rows: 8, tileTypes: 11, timeLimitSec: 140, comboWindowMs: 5000, rewardMultiplier: 1.45 },
    { stage: 9,  name: '힙망이와 주말 카페 만석',    cols: 6, rows: 8, tileTypes: 12, timeLimitSec: 135, comboWindowMs: 4800, rewardMultiplier: 1.55 },
    { stage: 10, name: 'BREWCOFFEE Lab 졸업전',      cols: 6, rows: 8, tileTypes: 12, timeLimitSec: 130, comboWindowMs: 4800, rewardMultiplier: 1.6  }
  ];

  // 7단계 건축 로드맵 (Stage 0 -> Stage 6: 단층 기초 데크 ~ 푸드트럭 3대 편대 & 2층 루프탑 테라스 컨테이너 플래그십)
  const BUILDING_STAGES = [
    {
      stage: 0,
      name: '기초 부지 (14m×14m 우드 데크)',
      shortName: '기초 데크',
      beanCost: 0,
      goldCost: 0,
      interiorBonus: 10,
      stepVibeGain: 10,
      maxSeatsBase: 1,
      truckCount: 0,
      truckRewardBonusPct: 0,
      hqMenuPriceBonusPct: 0,
      urgentCateringBonusPct: 0,
      unlockSecondFloor: false,
      unlockedZones: ['plaza'],
      desc: '전면 중앙 계단과 14m×14m 우드 데크, 소박한 임시 핸드드립 가판대로 첫 손님을 맞이합니다.'
    },
    {
      stage: 1,
      name: '1차 건축 — 미니 브루 컨테이너',
      shortName: '미니 컨테이너',
      beanCost: 50,
      goldCost: 250,
      interiorBonus: 40,
      stepVibeGain: 30,
      maxSeatsBase: 2,
      truckCount: 0,
      truckRewardBonusPct: 0,
      hqMenuPriceBonusPct: 0,
      urgentCateringBonusPct: 0,
      unlockSecondFloor: false,
      unlockedZones: ['plaza', 'counter'],
      desc: '데크 후면에 아담한 미니 컨테이너 부스가 쿵! 내려앉으며 테이크아웃 창구와 카운터존이 열립니다.'
    },
    {
      stage: 2,
      name: '2차 증축 — 시그니처 옐로우 컨테이너 & 테라스',
      shortName: '옐로우 컨테이너',
      beanCost: 180,
      goldCost: 1100,
      interiorBonus: 110,
      stepVibeGain: 70,
      maxSeatsBase: 4,
      truckCount: 0,
      truckRewardBonusPct: 0,
      hqMenuPriceBonusPct: 0,
      urgentCateringBonusPct: 0,
      unlockSecondFloor: false,
      unlockedZones: ['plaza', 'counter', 'terrace'],
      desc: '노란 외벽·블랙 통유리·BREWCOFFEE Lab 간판 메인동 완공! 좌측 노란 파라솔 테라스와 [🏠 내부 바]가 열립니다.'
    },
    {
      stage: 3,
      name: '3차 확장 — 부부 바리스타 브런치 바 & 야외 가든',
      shortName: '야외 브런치 가든',
      beanCost: 340,
      goldCost: 2600,
      interiorBonus: 220,
      stepVibeGain: 110,
      maxSeatsBase: 6,
      truckCount: 0,
      truckRewardBonusPct: 0,
      hqMenuPriceBonusPct: 0,
      urgentCateringBonusPct: 0,
      unlockSecondFloor: false,
      unlockedZones: ['plaza', 'counter', 'terrace', 'hall'],
      desc: '사모님 바리스타가 본채에 합류해 브런치·수제청을 직접 서빙! 우측 야외 가든존까지 전면 개방됩니다.'
    },
    {
      stage: 4,
      name: '4차 완공 — 진안 야외 플래그십 가든 & 커피부릉 1호차',
      shortName: '야외 플래그십',
      beanCost: 560,
      goldCost: 5200,
      interiorBonus: 400,
      stepVibeGain: 180,
      maxSeatsBase: 9,
      truckCount: 1,
      truckRewardBonusPct: 0,
      hqMenuPriceBonusPct: 0,
      urgentCateringBonusPct: 0,
      unlockSecondFloor: false,
      unlockedZones: ['plaza', 'counter', 'terrace', 'hall'],
      desc: '야외 데크 전체를 비추는 감성 스트링 라이트, 힙망이 포토존, 그리고 진안군 케이터링 트럭 [커피부릉 1호차]가 해금됩니다!'
    },
    {
      stage: 5,
      name: '6단계 증축 — 커피부릉 듀얼 스테이션 (푸드트럭 2대)',
      shortName: '듀얼 커피부릉',
      beanCost: 0,
      goldCost: 1500000,
      interiorBonus: 480,
      stepVibeGain: 80,
      maxSeatsBase: 11,
      truckCount: 2,
      truckRewardBonusPct: 0.35,
      hqMenuPriceBonusPct: 0.15,
      urgentCateringBonusPct: 0,
      unlockSecondFloor: false,
      buffSummary: '푸드트럭 2대 편성 · 분위기 +80✨ · 물류 출동 +35% · 본점 음료/브런치 단가 +15%',
      unlockedZones: ['plaza', 'counter', 'terrace', 'hall'],
      desc: '그린 어닝·샌드위치 사인의 [2호 브루레이어스 서포트카]가 추가 배치되어 광역 물류 보상(+35%)과 본점 메뉴 단가(+15%)가 상승합니다!'
    },
    {
      stage: 6,
      name: '7단계 최종 증축 — 2층 테라스 컨테이너 플래그십 & 트리오 허브',
      shortName: '2층 루프탑 플래그십',
      beanCost: 0,
      goldCost: 3500000,
      interiorBonus: 660,
      stepVibeGain: 180,
      maxSeatsBase: 14,
      truckCount: 3,
      truckRewardBonusPct: 0.80,
      hqMenuPriceBonusPct: 0.15,
      urgentCateringBonusPct: 0.25,
      unlockSecondFloor: true,
      buffSummary: '2층 루프탑 컨테이너 & 트럭 3대 완성 · 분위기 +180✨ · 물류 추가 +45%(누적 +80%) · 긴급 케이터링 +25% · [🏠 내부 바 2층 라운지] 해금!',
      unlockedZones: ['plaza', 'counter', 'terrace', 'hall'],
      desc: '본채가 외부 철제 계단과 마이산 뷰 우드 루프탑 테라스를 갖춘 복층(2층) 컨테이너 플래그십으로 대변신! [3호 스페셜티 플래그십 커피차] 합류 및 [🏠 내부 바 → 🌤️ 2층 테라스 라운지] 공간이 해금됩니다!'
    }
  ];

  // 데크 논리 구역 (전 구역 탁 트인 야외 다이닝 & 테라스 공간)
  const DECK_ZONES = {
    counter: { id: 'counter', name: '후면 메인동 앞',  rMin: 4, rMax: 5,  cMin: 3,  cMax: 10, reqStage: 1 },
    terrace: { id: 'terrace', name: '좌측 테라스존',   rMin: 6, rMax: 12, cMin: 1,  cMax: 4,  reqStage: 2 },
    plaza:   { id: 'plaza',   name: '중앙 야외 마당',  rMin: 6, rMax: 12, cMin: 5,  cMax: 8,  reqStage: 0 },
    hall:    { id: 'hall',    name: '우측 야외 가든존', rMin: 6, rMax: 12, cMin: 9,  cMax: 12, reqStage: 3 }
  };

  // 가구 & 설비 카탈로그 (season: 'basic' / shopCat: 'seating'|'zone'|'landscape'|'signature')
  const FURNITURE_CATALOG = [
    {
      id: 'outdoor_bench',
      name: '마이산 뷰 원목 벤치',
      icon: '🪵',
      season: 'basic',
      shopCat: 'seating',
      spanR: 1,
      spanC: 1,
      maxCount: 10,
      allowedZones: ['plaza', 'terrace', 'hall', 'counter'],
      reqStage: 0,
      beanCost: 30,
      goldCost: 160,
      interiorScore: 26,
      tipBonus: 0.05,
      seats: 1,
      salesBonus: 6,
      desc: '1×1 야외 식사 좌석! 데크 어디에나 놓기 좋고, 앉아 마시는 손님은 야외 다이닝 +25% 보너스를 줍니다.'
    },
    {
      id: 'planter_pot',
      name: '진안 편백 화분',
      icon: '🌿',
      season: 'basic',
      shopCat: 'landscape',
      exemptDiminishing: true,
      allowedZones: ['plaza', 'terrace', 'hall', 'counter'],
      reqStage: 0,
      beanCost: 35,
      goldCost: 180,
      interiorScore: 22,
      tipBonus: 0.05,
      seats: 0,
      salesBonus: 0,
      desc: '어디에나 어울리는 싱그러운 편백 화분. 팁 확률과 분위기 점수가 오릅니다. (조경류: 연속 배치 점감 제외)'
    },
    {
      id: 'stand_sign',
      name: '메뉴 입간판 & 화분',
      icon: '🪧',
      season: 'basic',
      shopCat: 'signature',
      spanR: 1,
      spanC: 1,
      allowedZones: ['plaza', 'terrace', 'counter', 'hall'],
      reqStage: 0,
      beanCost: 40,
      goldCost: 200,
      interiorScore: 15,
      tipBonus: 0.04,
      spawnSpeedBonusMs: 220,
      seats: 0,
      salesBonus: 4,
      desc: '1×1 타일 점유. 계단 입구나 컨테이너 주변 자유 배치! 인테리어 +15 및 손님 방문 속도가 빨라집니다.'
    },
    {
      id: 'hipmangi_standee',
      name: '힙망이 포토존 입간판',
      icon: '📸',
      season: 'basic',
      shopCat: 'signature',
      spanR: 1,
      spanC: 1,
      maxCount: 3,
      allowedZones: ['plaza', 'terrace', 'counter'],
      reqStage: 1,
      beanCost: 55,
      goldCost: 290,
      interiorScore: 45,
      tipBonus: 0.08,
      seats: 0,
      salesBonus: 0,
      isPhotoZone: true,
      desc: '1×1 타일 점유. 지나가는 손님이 멈춰 서서 "📸 찰칵!" 포즈를 취하며 분홍 하트와 2배 팁 골드를 드롭합니다!'
    },
    {
      id: 'brew_bar',
      name: '스페셜티 브루잉 바',
      icon: '🫖',
      season: 'basic',
      shopCat: 'signature',
      spanR: 1,
      spanC: 1,
      allowedZones: ['counter', 'plaza'],
      reqStage: 1,
      beanCost: 65,
      goldCost: 360,
      interiorScore: 40,
      tipBonus: 0.05,
      seats: 0,
      salesBonus: 14,
      desc: '정성껏 원두를 내리는 핸드드립 바. 모든 음료 판매 단가가 +14G 상승합니다.'
    },
    {
      id: 'camping_chair_set',
      name: '진안 감성 캠핑 테이블 세트',
      icon: '⛺',
      season: 'basic',
      shopCat: 'seating',
      spanR: 2,
      spanC: 2,
      maxCount: 10,
      allowedZones: ['terrace', 'plaza', 'hall'],
      reqStage: 1,
      beanCost: 55,
      goldCost: 300,
      interiorScore: 44,
      tipBonus: 0.09,
      seats: 2,
      salesBonus: 14,
      desc: '2×2 야외 캠핑 식사존! 캠핑 체어 2석에서 손님들이 커피·브런치를 즐기며 야외 다이닝 +25% 보너스!'
    },
    {
      id: 'yellow_parasol',
      name: '노란 파라솔 테이블 세트',
      icon: '⛱️',
      season: 'basic',
      shopCat: 'seating',
      spanR: 2,
      spanC: 2,
      maxCount: 12,
      allowedZones: ['terrace', 'plaza', 'hall'],
      reqStage: 1,
      beanCost: 65,
      goldCost: 340,
      interiorScore: 48,
      tipBonus: 0.08,
      seats: 2,
      salesBonus: 14,
      desc: '2×2 대표 야외 테라스 좌석 (최대 12세트)! 배치할 때마다 야외 착석 +2명, 판매 단가 +14G & 야외 식사 +25%!'
    },
    {
      id: 'espresso_machine',
      name: '하이엔드 에스프레소 머신',
      icon: '☕',
      season: 'basic',
      shopCat: 'signature',
      allowedZones: ['counter'],
      reqStage: 2,
      beanCost: 95,
      goldCost: 580,
      interiorScore: 60,
      tipBonus: 0.06,
      seats: 0,
      salesBonus: 24,
      desc: '2구 스페셜티 머신. 커피 판매 단가가 +24G 크게 증가합니다.'
    },
    {
      id: 'maisan_frame',
      name: '진안 마이산 수채화 액자',
      icon: '🖼️',
      season: 'basic',
      shopCat: 'signature',
      allowedZones: ['counter', 'hall'],
      reqStage: 1,
      beanCost: 55,
      goldCost: 280,
      interiorScore: 36,
      tipBonus: 0.08,
      seats: 0,
      salesBonus: 0,
      desc: '마이산 암마이봉·수마이봉 작품 액자. 팁 확률이 +8% 상승합니다.'
    },
    {
      id: 'wood_table',
      name: '야외 원목 4인 피크닉 테이블',
      icon: '🪑',
      season: 'basic',
      shopCat: 'seating',
      allowedZones: ['hall', 'plaza', 'terrace'],
      reqStage: 2,
      beanCost: 90,
      goldCost: 520,
      interiorScore: 68,
      tipBonus: 0.07,
      seats: 3,
      salesBonus: 16,
      desc: '가족·단체 손님이 야외에서 브런치를 함께 즐기는 원목 피크닉 테이블! 동시 야외 착석 +3명!'
    },
    {
      id: 'deli_showcase',
      name: '야외 브런치·샐러드 쇼케이스',
      icon: '🥪',
      season: 'basic',
      shopCat: 'signature',
      allowedZones: ['hall', 'counter', 'plaza'],
      reqStage: 3,
      beanCost: 130,
      goldCost: 780,
      interiorScore: 85,
      tipBonus: 0.08,
      seats: 0,
      salesBonus: 32,
      desc: '브런치·수제청 진열 쇼케이스! 야외 브런치 판매 단가가 대폭 상승합니다.'
    },

    // ==================== 30×30 대형 데크 조경·캠핑·포토존 신규 구조물 10종 (데크 확장 단계별 해금) ====================
    // [조경 & 경계선 테마]
    {
      id: 'deco_zone_01',
      name: '스트링 라이트 우드 펜스',
      icon: '💡',
      season: 'basic',
      shopCat: 'landscape',
      exemptDiminishing: true,
      theme: 'landscape',
      themeLabel: '🌿 조경·울타리',
      spanR: 1,
      spanC: 2,
      maxCount: 16,
      allowedZones: ['plaza', 'terrace', 'hall', 'counter'],
      reqStage: 0,
      reqDeckGrid: 14,
      beanCost: 65,
      goldCost: 420,
      interiorScore: 56,
      tipBonus: 0.06,
      seats: 0,
      salesBonus: 8,
      effectTag: '💡 야간 발광',
      desc: '1×2 원목 울타리에 따뜻한 알전구 줄이 연결된 감성 경계선! 노을·밤·비 날씨엔 은은한 황금빛으로 빛납니다.'
    },
    {
      id: 'deco_zone_02',
      name: '진안 메타세콰이어 화단',
      icon: '🌲',
      season: 'basic',
      shopCat: 'landscape',
      exemptDiminishing: true,
      theme: 'landscape',
      themeLabel: '🌿 조경·울타리',
      spanR: 1,
      spanC: 2,
      maxCount: 16,
      allowedZones: ['plaza', 'terrace', 'hall', 'counter'],
      reqStage: 0,
      reqDeckGrid: 18,
      beanCost: 70,
      goldCost: 460,
      interiorScore: 62,
      tipBonus: 0.07,
      spawnSpeedBonusMs: 140,
      seats: 0,
      salesBonus: 6,
      effectTag: '🌲 설경 연동',
      desc: '1×2 원목 플랜터에 풍성하게 심은 진안 메타세콰이어 미니 가로수 화단! 데크에 푸릇한 숲 볼륨감을 더해줍니다.'
    },
    {
      id: 'deco_zone_03',
      name: '인조잔디 피크닉 매트',
      icon: '🟩',
      season: 'basic',
      shopCat: 'landscape',
      exemptDiminishing: true,
      theme: 'landscape',
      themeLabel: '🌿 조경·울타리',
      spanR: 2,
      spanC: 2,
      maxCount: 12,
      allowedZones: ['plaza', 'terrace', 'hall', 'counter'],
      reqStage: 0,
      reqDeckGrid: 14,
      beanCost: 85,
      goldCost: 620,
      interiorScore: 98,
      tipBonus: 0.08,
      seats: 0,
      salesBonus: 12,
      isFloorFlat: true,
      effectTag: '🧺 바닥 러그',
      desc: '2×2 우드 데크 위 싱그러운 포인트를 주는 초록 잔디 러그와 체크 피크닉 매트·미니 화분 세트!'
    },

    // [캠핑 & 라운지 존 테마 (대형)]
    {
      id: 'deco_zone_04',
      name: '고원 감성 캠핑 피크닉 존',
      icon: '⛺',
      season: 'basic',
      shopCat: 'zone',
      theme: 'camping',
      themeLabel: '⛺ 대형 존',
      spanR: 3,
      spanC: 3,
      maxCount: 6,
      allowedZones: ['plaza', 'terrace', 'hall'],
      reqStage: 1,
      reqDeckGrid: 22,
      beanCost: 165,
      goldCost: 1850,
      interiorScore: 245,
      tipBonus: 0.14,
      seats: 3,
      salesBonus: 34,
      effectTag: '🏮 캠핑 세트',
      desc: '3×3 대형 캠핑 피크닉 라운지! 베이지 미니 타프 아래 우드 롤테이블·로우 체어·감성 랜턴에서 손님 3명이 힐링합니다.'
    },
    {
      id: 'deco_zone_05',
      name: '불멍 화로대 & 통나무 스툴',
      icon: '🔥',
      season: 'basic',
      shopCat: 'zone',
      theme: 'camping',
      themeLabel: '⛺ 대형 존',
      spanR: 2,
      spanC: 2,
      maxCount: 8,
      allowedZones: ['plaza', 'terrace', 'hall'],
      reqStage: 1,
      reqDeckGrid: 18,
      beanCost: 115,
      goldCost: 980,
      interiorScore: 126,
      tipBonus: 0.11,
      seats: 2,
      salesBonus: 22,
      effectTag: '🔥 모닥불·세트',
      desc: '2×2 타닥타닥 모닥불 불꽃과 불티 파티클이 피어오르는 야외 화로 라운지! 통나무 스툴 2석 착석 & 캠핑 세트 연동!'
    },
    {
      id: 'deco_zone_06',
      name: '우드 퍼걸러 평상 쉼터',
      icon: '🏡',
      season: 'basic',
      shopCat: 'zone',
      theme: 'camping',
      themeLabel: '⛺ 대형 존',
      spanR: 3,
      spanC: 3,
      maxCount: 6,
      allowedZones: ['plaza', 'terrace', 'hall'],
      reqStage: 1,
      reqDeckGrid: 26,
      beanCost: 195,
      goldCost: 2400,
      interiorScore: 278,
      tipBonus: 0.15,
      seats: 4,
      salesBonus: 42,
      effectTag: '✨ 대형 4인석',
      desc: '3×3 지붕형 원목 파고라와 아늑한 패브릭 쿠션 평상! 단체 손님 4명이 편안하게 쉬어가며 단가와 분위기가 대폭 상승합니다.'
    },

    // [포토존 & 시그니처 오브제 테마]
    {
      id: 'deco_zone_07',
      name: '로스터리 원두 오크통 진열대',
      icon: '🛢️',
      season: 'basic',
      shopCat: 'signature',
      theme: 'signature',
      themeLabel: '📸 포토·시그니처',
      spanR: 2,
      spanC: 1,
      maxCount: 10,
      allowedZones: ['plaza', 'terrace', 'hall', 'counter'],
      reqStage: 0,
      reqDeckGrid: 14,
      beanCost: 75,
      goldCost: 540,
      interiorScore: 68,
      tipBonus: 0.07,
      seats: 0,
      salesBonus: 18,
      effectTag: '☕ 단가 +18G',
      desc: '2×1 빈티지 오크통 2개와 원두가 가득 담긴 황마 자루, 클래식 핸드밀 장식으로 로스터리 감성을 채워줍니다.'
    },
    {
      id: 'deco_zone_08',
      name: '통기타 버스킹 미니 무대',
      icon: '🎸',
      season: 'basic',
      shopCat: 'signature',
      theme: 'signature',
      themeLabel: '📸 포토·시그니처',
      spanR: 2,
      spanC: 3,
      maxCount: 4,
      allowedZones: ['plaza', 'terrace', 'hall'],
      reqStage: 1,
      reqDeckGrid: 22,
      beanCost: 145,
      goldCost: 1550,
      interiorScore: 186,
      tipBonus: 0.13,
      spawnSpeedBonusMs: 280,
      seats: 0,
      salesBonus: 26,
      isMusicStage: true,
      effectTag: '🎵 핫플 세트',
      desc: '2×3 원목 무대 단상과 어쿠스틱 기타·빈티지 앰프·스탠드 마이크! 손님이 멈춰 음표(🎵)와 하트를 띄우며 팁을 줍니다.'
    },
    {
      id: 'deco_zone_09',
      name: '힙망이 시그니처 포토존',
      icon: '📸',
      season: 'basic',
      shopCat: 'signature',
      theme: 'signature',
      themeLabel: '📸 포토·시그니처',
      spanR: 2,
      spanC: 2,
      maxCount: 4,
      allowedZones: ['plaza', 'terrace', 'hall', 'counter'],
      reqStage: 1,
      reqDeckGrid: 18,
      beanCost: 135,
      goldCost: 1380,
      interiorScore: 142,
      tipBonus: 0.12,
      seats: 0,
      salesBonus: 16,
      isPhotoZone: true,
      effectTag: '📸 핫플 세트',
      desc: '2×2 귀여운 마스코트 "힙망이" 대형 스태추와 포토 스팟 안내판! 손님들이 멈춰 찰칵 포즈와 하트·음표·2배 팁을 남깁니다.'
    },
    {
      id: 'deco_zone_10',
      name: '미니 커피부릉 포토 부스',
      icon: '🚐',
      season: 'basic',
      shopCat: 'signature',
      theme: 'signature',
      themeLabel: '📸 포토·시그니처',
      spanR: 2,
      spanC: 3,
      maxCount: 4,
      allowedZones: ['plaza', 'terrace', 'hall'],
      reqStage: 1,
      reqDeckGrid: 26,
      beanCost: 175,
      goldCost: 2100,
      interiorScore: 210,
      tipBonus: 0.14,
      seats: 0,
      salesBonus: 38,
      isPhotoZone: true,
      effectTag: '🚐 핫플 세트',
      desc: '2×3 본점 데크에 세워두는 옐로우·크림 톤 미니 트레일러 픽업 오브제 & 입간판! 야간 내부 조명 점등 + 2배 포토 팁!'
    }
  ];

  // 데크 테마 컬렉션 세트 보너스 (서로 다른 중·대형 구조물 조합 시 영구 시너지 활성화)
  const DECK_THEME_SYNERGIES = [
    {
      id: 'camping_healing',
      name: '캠핑 & 힐링 세트',
      icon: '⛺',
      reqItems: ['deco_zone_04', 'deco_zone_05'],
      vibeBonus: 30,
      tipBonus: 0.04,
      tipPayoutMult: 0.06,
      heartBonus: 1,
      drinkPriceBonusPct: 0,
      bonusLabel: '✨분위기 +30 · 💛팁 확률 +4% & 체류 만족도 UP'
    },
    {
      id: 'jinan_hotplace',
      name: '진안 핫플레이스 세트',
      icon: '📸',
      reqItems: ['deco_zone_08', 'deco_zone_09', 'deco_zone_10'],
      vibeBonus: 60,
      tipBonus: 0,
      tipPayoutMult: 0,
      heartBonus: 0,
      drinkPriceBonusPct: 0.05,
      bonusLabel: '✨분위기 +60 · ☕매장 음료 판매 단가 +5%'
    }
  ];

  // 서로 다른 2×2 이상 중·대형 구조물 다양성 컬렉션 보너스
  const DECK_DIVERSITY_TIERS = [
    { minTypes: 3, vibeBonus: 25, tipBonus: 0.02, label: '서로 다른 중·대형(2×2+) 구조물 3종 이상: ✨분위기 +25 · 💛팁 +2%' },
    { minTypes: 5, vibeBonus: 65, tipBonus: 0.04, label: '서로 다른 중·대형(2×2+) 구조물 5종 이상: ✨분위기 +65 · 💛팁 +4%' }
  ];

  // ==================== 진안 특색 단골 손님 8종 도감 & 친밀도(★1~★3) 영구 보너스 ====================
  const REGULAR_AFFINITY_THRESHOLDS = [1, 8, 20]; // ★1(첫 발견) -> ★2(8점) -> ★3(20점 만렙 보너스 해금)
  const REGULAR_GUEST_CATALOG = [
    {
      id: 'maisan_hiker',
      name: '마이산 등산객',
      icon: '🏔️',
      baseSprite: 'hiker',
      accessory: 'hiker_cap',
      accentColor: '#2E8B57',
      conditionHint: '기본 등장 (언제나 매장을 찾는 마이산 단골)',
      quotes: [
        '탑사 올라가기 전에 아이스 아메리카노 한 잔!',
        '암마이봉 보고 내려오니 커피 향이 꿀이네요!',
        '데크 바람이 시원해서 쉬어가기 딱 좋아요!'
      ],
      passive: { drinkPricePct: 0.02 },
      passiveLabel: '☕ 매장 음료 판매 단가 +2%'
    },
    {
      id: 'yongdam_rider',
      name: '용담호 라이더',
      icon: '🏍️',
      baseSprite: 'young_woman',
      accessory: 'rider_helmet',
      accentColor: '#2B6CB0',
      conditionHint: '카페 분위기 Lv.2 이상 달성 시 등장',
      quotes: [
        '용담호 한 바퀴 돌고 마시는 커피가 최고지~',
        '호반 드라이브 코스에 여기 꼭 들러야 해!',
        '시원한 라떼 한 잔 마시고 다시 달립니다!'
      ],
      passive: { tipBonus: 0.02 },
      passiveLabel: '💛 손님 팁 확률 +2%'
    },
    {
      id: 'highland_camper',
      name: '진안고원 캠퍼',
      icon: '⛺',
      baseSprite: 'hiker',
      accessory: 'camper_vest',
      accentColor: '#B7791F',
      boostItems: ['deco_zone_04', 'deco_zone_05', 'yongdam_campfire', 'camping_chair_set'],
      conditionHint: '캠핑 피크닉 존 또는 불멍 화로대 배치 시 자주 등장!',
      quotes: [
        '불멍하면서 원두 향 맡으니 힐링된다!',
        '타프 아래서 마시니 캠핑장 온 기분이에요~',
        '진안고원 공기에 핸드드립 조합은 반칙이죠!'
      ],
      passive: { vibeBonus: 25 },
      passiveLabel: '✨ 매장 영구 분위기 +25'
    },
    {
      id: 'jeongcheon_elder',
      name: '정천면 단골 어르신',
      icon: '🎩',
      baseSprite: 'senior',
      accessory: 'elder_fedora',
      accentColor: '#8B5E3C',
      conditionHint: '일반 좌석 4개 이상(야외 착석 +4명) 배치 시 등장',
      quotes: [
        '이 집 커피가 구수하니 속이 아주 편해~',
        '의자가 편해서 동네 친구들이랑 자주 오지.',
        '진안에서 제일 정겨운 사랑방이야!'
      ],
      passive: { idleGoldBonus: 15 },
      passiveLabel: '🪙 방치 매출 정산 +15G'
    },
    {
      id: 'jinan_worker',
      name: '진안읍 직장인',
      icon: '💼',
      baseSprite: 'young_woman',
      accessory: 'worker_badge',
      accentColor: '#3182CE',
      conditionHint: '오픈런 클리어 이력 보유 또는 분위기 Lv.3 이상 시 등장',
      quotes: [
        '점심시간 커피 수혈 완료! 오후도 파이팅!',
        '회의 전엔 무조건 커피브루 라떼죠!',
        '오늘도 빠르게 한 잔 충전하고 갑니다~'
      ],
      passive: { drinkPricePct: 0.02 },
      passiveLabel: '☕ 매장 음료 판매 단가 +2%'
    },
    {
      id: 'unilam_writer',
      name: '운일암반일암 여행작가',
      icon: '📸',
      baseSprite: 'young_woman',
      accessory: 'writer_camera',
      accentColor: '#D53F8C',
      boostItems: ['deco_zone_09', 'deco_zone_08', 'deco_zone_10', 'hipmangi_standee', 'golden_hipmangi'],
      conditionHint: '힙망이 포토존 또는 버스킹 미니 무대 배치 시 자주 등장!',
      quotes: [
        '여기가 진안 핫플이네! 사진 백 장 찍어야지 📸',
        '버스킹 선율이랑 커피 조합이 기사감이에요!',
        '감성 데크 풍경 꼭 에세이에 실어야겠어요!'
      ],
      passive: { tipBonus: 0.02, vibeBonus: 15 },
      passiveLabel: '💛 팁 확률 +2% · ✨ 분위기 +15'
    },
    {
      id: 'young_farmer',
      name: '고원 청년 농부',
      icon: '🌾',
      baseSprite: 'kid',
      accessory: 'farmer_straw',
      accentColor: '#38A169',
      conditionHint: '11개 지점 중 2호점 이상 오픈 시 등장',
      quotes: [
        '새참 대신 시원한 시그니처 라떼 한 잔이요!',
        '진안 로컬 메뉴가 이렇게 맛있다니 놀랐어요!',
        '지점까지 내셨다면서요? 진안의 자랑이에요!'
      ],
      passive: { puzzleBeanFlat: 1 },
      passiveLabel: '🫘 사천성 클리어 원두 +1개'
    },
    {
      id: 'coffee_critic',
      name: '미식가 커피 평론가',
      icon: '🧐',
      baseSprite: 'senior',
      accessory: 'critic_suit',
      accentColor: '#6B46C1',
      isRare: true,
      conditionHint: '분위기 Lv.5 이상 또는 한정판 구조물 1개 이상 배치 시 희귀 등장',
      quotes: [
        '원두 밸런스와 데크 동선이 훌륭하군요. 만점입니다!',
        '진안고원 최고의 스페셜티 카페라 해도 과언이 아니군.',
        '이 로스팅 향미… 별 다섯 개를 드리지요!'
      ],
      passive: { drinkPricePct: 0.03, puzzleBeanFlat: 1 },
      passiveLabel: '☕ 음료 단가 +3% · 🫘 원두 +1개'
    }
  ];

  const REGULAR_GUEST_MAP = Object.fromEntries(REGULAR_GUEST_CATALOG.map((r) => [r.id, r]));

  // ==================== 돌발 케이터링 & 긴급 커피차 납품 콜 (6종 테마 + 누적 영구 보너스) ====================
  const URGENT_CATERING_CONFIG = {
    initialGraceMs: 45 * 1000,      // 첫 진입 후 45초 뒤 첫 콜 가능
    minCooldownMs: 4 * 60 * 1000,   // 4분
    maxCooldownMs: 6 * 60 * 1000,   // 6분
    offerDurationMs: 3 * 60 * 1000, // 수락 전 대기 제한시간 3분
    puzzleClearTriggerChance: 0.45  // 사천성 클리어 직후 콜 도착 보너스 확률
  };

  const URGENT_CATERING_ORDERS = [
    {
      id: 'county_breakfast',
      tag: '브루레이어스 케이터링',
      title: '진안군청 조찬 회의 샌드위치 & 아메리카노 30세트',
      icon: '🥪',
      client: '진안군청 기획담당관',
      isVip: false,
      weight: 20,
      goldMult: 1.65,
      hearts: 3,
      thanks: '아침 회의가 샌드위치와 커피 덕분에 아주 화기애애했어요! 감사합니다!'
    },
    {
      id: 'maisan_picnic',
      tag: '브루레이어스 케이터링',
      title: '마이산 봄·가을 소풍 수제 샐러드 & 클럽 샌드위치 도시락',
      icon: '🥗',
      client: '마이산 생태체험단',
      isVip: false,
      weight: 20,
      goldMult: 1.8,
      hearts: 3,
      thanks: '마이산 풍경 보면서 먹는 수제 도시락이 진짜 일품이었어요!'
    },
    {
      id: 'school_bookconcert',
      tag: '커피부릉 긴급 출동',
      title: '관내 초등학교 북콘서트 응원 음료 & 디카페인 세트',
      icon: '📚',
      client: '진안초 학부모회',
      isVip: false,
      weight: 20,
      goldMult: 1.7,
      hearts: 4,
      thanks: '아이들과 선생님 모두 환호했어요! 따뜻한 응원 감사드립니다!'
    },
    {
      id: 'hongsam_festival',
      tag: '커피부릉 긴급 출동',
      title: '진안홍삼축제 현장 스태프 아이스 라떼 50잔 긴급 수혈',
      icon: '🔥',
      client: '진안홍삼축제 운영본부',
      isVip: false,
      weight: 18,
      goldMult: 2.05,
      hearts: 4,
      thanks: '축제 현장 스태프들 피로가 싹 풀렸어요! 커피부릉 최고입니다!'
    },
    {
      id: 'yongdam_photo_club',
      tag: '브루레이어스 케이터링',
      title: '용담호 출사 동호회 통밀 샌드위치 & 생과일주스 박스',
      icon: '📷',
      client: '용담호 풍경 출사단',
      isVip: false,
      weight: 20,
      goldMult: 1.85,
      hearts: 3,
      thanks: '물안개 찍고 먹는 통밀 샌드위치와 주스가 정말 상큼했어요!'
    },
    {
      id: 'vip_sports_day',
      tag: 'VIP 특별 케이터링',
      title: '진안고원 체육대회 전 부서 커피차 & 브런치 풀패키지',
      icon: '👑',
      client: '진안군 체육회 VIP',
      isVip: true,
      weight: 12,
      goldMult: 3.6,
      hearts: 5,
      thanks: '전 부서가 극찬한 완벽한 VIP 케이터링이었습니다! 다음에도 꼭 부탁해요!'
    }
  ];

  const URGENT_CATERING_MAP = Object.fromEntries(URGENT_CATERING_ORDERS.map((o) => [o.id, o]));

  // 누적 케이터링 완수 횟수 영구 분위기 보너스 (10회 / 30회 / 50회)
  const CATERING_MILESTONES = [
    { count: 10, vibeBonus: 20, label: '누적 10회 납품 달성: 영구 ✨분위기 +20' },
    { count: 30, vibeBonus: 55, label: '누적 30회 납품 달성: 영구 ✨분위기 +55' },
    { count: 50, vibeBonus: 100, label: '누적 50회 납품 달성: 영구 ✨분위기 +100' }
  ];

  const FURNITURE_MAP = Object.fromEntries(FURNITURE_CATALOG.map((f) => [f.id, f]));

  // ==================== 주간 한정 로테이션 럭키 캡슐 가챠 풀 (항목 추가 시 자동 순환 확장) ====================
  const WEEKLY_GACHA_POOL = [
    {
      id: 'maisan_fountain',
      weekOrder: 0,
      rarity: 'SSR',
      isLimited: true,
      isSpecial: true,
      titleTag: '소원명당',
      nickname: '마이산 물줄기',
      badgeColor: '#12B886',
      name: '마이산 소원 돌탑 분수대',
      shortName: '마이산 분수대',
      icon: '⛲',
      spanR: 2,
      spanC: 2,
      maxPlaceCount: 1,
      allowedZones: ['plaza', 'terrace', 'hall', 'counter', 'expanded'],
      reqStage: 0,
      interiorScore: 140,
      tipBonus: 0.14,
      salesBonus: 12,
      seats: 0,
      accent: '#12B886',
      buffLabel: '손님 팁 확률 +14% · 분위기 +140✨ · 단가 +12G',
      desc: '마이산 탑사의 신비로운 돌탑을 본뜬 에메랄드 소원 분수대! 손님들의 팁 확률이 대폭 상승합니다.'
    },
    {
      id: 'golden_roaster',
      weekOrder: 1,
      rarity: 'SSR',
      isLimited: true,
      isSpecial: true,
      titleTag: '원두장인',
      nickname: '황금종 로스터',
      badgeColor: '#D97706',
      name: '황금 클래식 로스터기',
      shortName: '황금 로스터기',
      icon: '⚙️',
      spanR: 2,
      spanC: 2,
      maxPlaceCount: 1,
      allowedZones: ['plaza', 'terrace', 'hall', 'counter', 'expanded'],
      reqStage: 0,
      interiorScore: 150,
      tipBonus: 0.05,
      salesBonus: 36,
      idleGoldBonus: 22,
      seats: 0,
      accent: '#D97706',
      buffLabel: '메뉴 단가 +36G · 방치 수익 +22G/틱 · 분위기 +150✨',
      desc: '진안고원 스페셜티 원두를 황금 드럼으로 볶아내는 마스터 로스터기! 판매 단가와 방치 수익이 급상승합니다.'
    },
    {
      id: 'golden_hipmangi',
      weekOrder: 2,
      rarity: 'SSR',
      isLimited: true,
      isSpecial: true,
      titleTag: '진안슈퍼스타',
      nickname: '골드 힙망이',
      badgeColor: '#7C3AED',
      name: '황금 힙망이 트로피 동상',
      shortName: '황금 힙망이',
      icon: '🏆',
      spanR: 1,
      spanC: 1,
      maxPlaceCount: 1,
      allowedZones: ['plaza', 'terrace', 'hall', 'counter', 'expanded'],
      reqStage: 0,
      interiorScore: 135,
      tipBonus: 0.08,
      spawnSpeedBonusMs: 420,
      isPhotoZone: true,
      photoTipMult: 1.5,
      seats: 0,
      accent: '#7C3AED',
      buffLabel: '손님 방문 속도 대폭 단축 · 황금 포토존 1.5배 보너스',
      desc: '선글라스를 낀 24K 황금 힙망이 기념 동상! 손님 방문이 훨씬 빨라지고 촬영 시 황금 포토 팁이 터집니다.'
    },
    {
      id: 'champion_boss_dahee',
      weekOrder: 3,
      rarity: 'SSR',
      isLimited: true,
      isSpecial: true,
      useCanvasPickupPreview: true,
      titleTag: '주간챔피언',
      nickname: '챔피언 다희상',
      badgeColor: '#B45309',
      name: '주간 1위 카페사장 기념 동상',
      shortName: '챔피언 사장님 동상',
      icon: '👑',
      spanR: 2,
      spanC: 2,
      maxPlaceCount: 1,
      allowedZones: ['plaza', 'terrace', 'hall', 'counter', 'expanded'],
      reqStage: 0,
      interiorScore: 240,
      tipBonus: 0.10,
      salesBonus: 32,
      extraDropGold: 30,
      isPhotoZone: true,
      photoTipMult: 1.6,
      seats: 0,
      accent: '#B45309',
      buffLabel: '분위기 +240✨ · 단가 +32G · 팁 +10% · 챔피언 포토존 1.6배',
      desc: '지난주 우리동네 랭킹전 1위 카페 사장님(다희)을 기념해 제작된 특별 동상! 시크한 노르딕 니트와 황금 트로피 포토존으로 손님 팁과 매장 품격이 크게 상승합니다.'
    },
    {
      id: 'yongdam_campfire',
      weekOrder: 4,
      rarity: 'SSR',
      isLimited: true,
      isSpecial: true,
      titleTag: '감성캠퍼',
      nickname: '용담호 불멍왕',
      badgeColor: '#EA580C',
      name: '용담호 감성 불멍 화로존',
      shortName: '용담호 불멍존',
      icon: '🔥',
      spanR: 2,
      spanC: 2,
      maxPlaceCount: 1,
      allowedZones: ['plaza', 'terrace', 'hall', 'counter', 'expanded'],
      reqStage: 0,
      interiorScore: 220,
      tipBonus: 0.08,
      extraDropGold: 28,
      seats: 3,
      accent: '#EA580C',
      buffLabel: '분위기 +220✨ · 야외 착석 +3명 · 손님마다 추가 +28G 드롭',
      desc: '용담호 물안개를 바라보며 타닥타닥 불멍을 즐기는 감성 화로존! 인테리어 점수와 추가 골드 드롭이 폭발합니다.'
    },
    {
      id: 'statue_week2_dahee',
      weekOrder: 5,
      rarity: 'SSR',
      isLimited: true,
      isSpecial: true,
      useCanvasPickupPreview: true,
      imagePath: './assets/statue_week2_dahee.webp',
      titleTag: '2주챔피언',
      nickname: '2주차 다희상',
      badgeColor: '#B45309',
      name: '2주차 챔피언 동상 다희',
      shortName: '2주차 다희 동상',
      icon: '🏆',
      spanR: 2,
      spanC: 2,
      maxPlaceCount: 1,
      allowedZones: ['plaza', 'terrace', 'hall', 'counter', 'expanded'],
      reqStage: 0,
      interiorScore: 240,
      tipBonus: 0.10,
      salesBonus: 32,
      extraDropGold: 30,
      isPhotoZone: true,
      photoTipMult: 1.6,
      seats: 0,
      accent: '#B45309',
      tapSpeech: "🏆 2주차 진안 챔피언 '다희'님 기념 동상!",
      buffLabel: '분위기 +240✨ · 단가 +32G · 팁 +10% · 챔피언 포토존 1.6배',
      desc: "2주차 진안 랭킹전 챔피언 '다희'님을 기념해 제작된 황금 커피잔 동상! 월계관 대리석 단상 포토존으로 손님 팁과 매장 분위기가 크게 상승합니다."
    }
  ];

  // 상시 하위 보상 풀 (SR 희귀 16.5% / R 일반 80.0%)
  const COMMON_GACHA_POOL = {
    SR: [
      {
        id: 'sr_oak_sofa',
        rarity: 'SR',
        rewardType: 'furniture',
        isSpecial: true,
        name: '프리미엄 호두나무 소파석',
        shortName: '호두나무 소파',
        icon: '🛋️',
        spanR: 2,
        spanC: 2,
        maxPlaceCount: 3,
        allowedZones: ['plaza', 'terrace', 'hall', 'counter', 'expanded'],
        reqStage: 0,
        interiorScore: 75,
        tipBonus: 0.06,
        salesBonus: 14,
        seats: 2,
        accent: '#9B6CF0',
        buffLabel: '착석 +2명 · 분위기 +75✨ · 단가 +14G',
        desc: '고급 원목과 크림 쿠션으로 만든 희귀 SR 라운지 소파! 한정판 보관함에서 바로 배치할 수 있어요.'
      },
      {
        id: 'sr_neon_sign',
        rarity: 'SR',
        rewardType: 'furniture',
        isSpecial: true,
        name: 'BREW 감성 네온사인 스탠드',
        shortName: '브루 네온사인',
        icon: '💡',
        spanR: 1,
        spanC: 1,
        maxPlaceCount: 3,
        allowedZones: ['plaza', 'terrace', 'hall', 'counter', 'expanded'],
        reqStage: 0,
        interiorScore: 68,
        tipBonus: 0.07,
        spawnSpeedBonusMs: 180,
        seats: 0,
        accent: '#E062A8',
        buffLabel: '분위기 +68✨ · 팁 +7% · 방문 속도 UP',
        desc: '밤에도 은은하게 빛나는 커피브루 감성 네온사인! 손님 발길을 끌어당깁니다.'
      },
      {
        id: 'sr_recipe_card',
        rarity: 'SR',
        rewardType: 'recipe_boost',
        name: '스페셜 메뉴 단가 강화 카드',
        shortName: '레시피 강화 카드',
        icon: '📜',
        accent: '#7D6BF2',
        buffLabel: '해금된 메뉴 레시피 즉시 Lv.+1 강화!',
        desc: '바리스타 비법 노트! 보유 중인 메뉴 1종의 레시피 레벨이 즉시 +1 올라 판매 단가가 영구 상승합니다.'
      }
    ],
    R: [
      {
        id: 'r_mini_pot',
        rarity: 'R',
        rewardType: 'furniture',
        isSpecial: true,
        name: '미니 도자기 편백 화분',
        shortName: '미니 편백 화분',
        icon: '🪴',
        spanR: 1,
        spanC: 1,
        maxPlaceCount: 5,
        allowedZones: ['plaza', 'terrace', 'hall', 'counter', 'expanded'],
        reqStage: 0,
        interiorScore: 26,
        tipBonus: 0.03,
        seats: 0,
        accent: '#63B374',
        buffLabel: '분위기 +26✨ · 팁 +3% (한정판 보관함)',
        desc: '아기자기한 크림 도자기 미니 화분! 보관함에서 데크 빈 곳에 예쁘게 장식해 보세요.'
      },
      {
        id: 'r_wood_lantern',
        rarity: 'R',
        rewardType: 'furniture',
        isSpecial: true,
        name: '고원 원목 무드 등불',
        shortName: '원목 무드 등불',
        icon: '🏮',
        spanR: 1,
        spanC: 1,
        maxPlaceCount: 5,
        allowedZones: ['plaza', 'terrace', 'hall', 'counter', 'expanded'],
        reqStage: 0,
        interiorScore: 28,
        tipBonus: 0.03,
        seats: 0,
        accent: '#E09F3E',
        buffLabel: '분위기 +28✨ · 팁 +3% (한정판 보관함)',
        desc: '은은한 호박빛 불빛이 감도는 진안 삼나무 무드 등불! ★5 이후 중복 시 스탬프 조각이 적립됩니다.'
      },
      {
        id: 'r_herb_planter',
        rarity: 'R',
        rewardType: 'furniture',
        isSpecial: true,
        name: '로즈마리 향기 화단',
        shortName: '향기 허브 화단',
        icon: '🌿',
        spanR: 1,
        spanC: 1,
        maxPlaceCount: 5,
        allowedZones: ['plaza', 'terrace', 'hall', 'counter', 'expanded'],
        reqStage: 0,
        interiorScore: 30,
        salesBonus: 4,
        seats: 0,
        accent: '#4D9078',
        buffLabel: '분위기 +30✨ · 단가 +4G (한정판 보관함)',
        desc: '산뜻한 허브 향기가 퍼지는 미니 원목 화단! ★5 이후 중복 시 스탬프 조각이 적립됩니다.'
      },
      {
        id: 'r_hint_ticket',
        rarity: 'R',
        rewardType: 'hint_ticket',
        amount: 1,
        name: '사천성 힌트 +1권',
        shortName: '힌트 +1권',
        icon: '💡',
        accent: '#E8B325',
        buffLabel: '사천성 무료 힌트 티켓 +1장',
        desc: '사천성 퍼즐에서 기본 힌트 소진 시 골드 대신 자동 사용되는 힌트 이용권입니다.'
      },
      {
        id: 'r_shuffle_ticket',
        rarity: 'R',
        rewardType: 'shuffle_ticket',
        amount: 1,
        name: '사천성 패섞기 +1권',
        shortName: '패섞기 +1권',
        icon: '🔀',
        accent: '#4FA886',
        buffLabel: '사천성 무료 패섞기 티켓 +1장',
        desc: '사천성 퍼즐에서 기본 패섞기 소진 시 골드 대신 자동 사용되는 셔플 이용권입니다.'
      }
    ]
  };

  // Phase 4: 마스터 명예 전당 전용 전설 조형물 (한정판 보관함·배치·애칭 시스템과 100% 호환)
  const MASTER_SPECIAL_ITEMS = [
    {
      id: 'maisan_gold_bean_tower',
      rarity: 'SSR',
      isLimited: true,
      isSpecial: true,
      isMasterReward: true,
      titleTag: '로컬개척자',
      nickname: '황금 원두 석탑',
      badgeColor: '#C2820A',
      name: '마이산 황금 원두 석탑',
      shortName: '황금 원두 석탑',
      icon: '🗿',
      spanR: 1,
      spanC: 1,
      maxPlaceCount: 1,
      allowedZones: ['plaza', 'terrace', 'hall', 'counter', 'expanded'],
      reqStage: 0,
      interiorScore: 120,
      tipBonus: 0.06,
      salesBonus: 20,
      seats: 0,
      accent: '#C2820A',
      buffLabel: '데크 배치 시 ✨분위기 +120 · 팁 +6% · 단가 +20G',
      desc: '진안 로컬 개척자 달성 기념 특별 조형물! 마이산 탑사 돌탑 꼭대기에 24K 황금 원두가 빛납니다.'
    },
    {
      id: 'golden_vroom_trophy',
      rarity: 'SSR',
      isLimited: true,
      isSpecial: true,
      isMasterReward: true,
      titleTag: '진안커피왕',
      nickname: '황금 커피부릉',
      badgeColor: '#D97706',
      name: '황금 커피부릉 마스터 트로피',
      shortName: '황금 커피부릉',
      icon: '🏆',
      spanR: 2,
      spanC: 2,
      maxPlaceCount: 1,
      allowedZones: ['plaza', 'terrace', 'hall', 'counter', 'expanded'],
      reqStage: 0,
      interiorScore: 500,
      tipBonus: 0.12,
      salesBonus: 50,
      extraDropGold: 45,
      seats: 0,
      accent: '#D97706',
      buffLabel: '데크 배치 시 ✨분위기 +500 · 황금 파티클 · 손님당 +45G',
      desc: '진안 11개 읍·면 커피왕만을 위한 2×2 전설 조형물! 대리석 좌대 위 24K 황금 커피부릉에서 찬란한 빛이 쏟아집니다.'
    }
  ];

  // Phase 4: 4단계 진안고원 마스터 업적 & 명예 전당 정의
  const MASTER_ACHIEVEMENTS = [
    {
      id: 'm1_pioneer',
      tier: 1,
      medal: '🥉',
      title: '진안 로컬 개척자',
      badgeLabel: '🥉개척자',
      condText: '프랜차이즈 5개 읍·면 이상 오픈 (본점 포함)',
      rewardText: '🗿 마이산 황금 원두 석탑 지급 + 영구 ✨분위기 +120',
      rewardSpecialId: 'maisan_gold_bean_tower',
      vibeBonus: 120
    },
    {
      id: 'm2_roaster_master',
      tier: 2,
      medal: '🥈',
      title: '브루랩스 로스터리 명장',
      badgeLabel: '☕명장',
      condText: '본점 실내 5대 설비 총합 Lv.25 (전부 Lv.5) 달성',
      rewardText: '실내 바 황금 네온 간판 + 사천성 클리어 기본 골드 +15% 영구',
      puzzleGoldBonusPct: 0.15
    },
    {
      id: 'm3_coffee_king',
      tier: 3,
      medal: '🥇',
      title: '진안 11개 읍·면 커피왕',
      badgeLabel: '👑진안 커피왕',
      condText: '11개 전 읍·면 지점 모두 Lv.3 랜드마크 완공',
      rewardText: '✨ 황금 플래그십 오라 + 🏆 2×2 황금 커피부릉 마스터 트로피 + 칭호',
      rewardSpecialId: 'golden_vroom_trophy'
    },
    {
      id: 'm4_grand_master',
      tier: 4,
      medal: '💎',
      title: '진안고원 그랜드 마스터',
      badgeLabel: '💎고원 레전드',
      condText: '11개 전 지점 Lv.3 완공 AND 11종 시그니처 전부 ★10 마스터',
      rewardText: '전 지점 기본 로열티 영구 +15% + 전설 칭호 [💎고원 레전드]',
      royaltyBonusPct: 0.15
    }
  ];

  function getHonorDonationCost(nextLv) {
    const lv = Math.max(1, Math.floor(Number(nextLv) || 1));
    return {
      goldCost: Math.round(50000 * Math.pow(1.22, lv - 1)),
      beanCost: Math.round(120 + (lv - 1) * 45),
      stampReward: lv % 5 === 0 ? 5 : 2,
      vibeGain: 25
    };
  }

  // 전체 가구·스페셜 구조물 통합 조회 맵
  const SPECIAL_ITEMS_LIST = [
    ...WEEKLY_GACHA_POOL,
    ...MASTER_SPECIAL_ITEMS,
    ...COMMON_GACHA_POOL.SR.filter((x) => x.isSpecial),
    ...COMMON_GACHA_POOL.R.filter((x) => x.isSpecial)
  ];
  const SPECIAL_MAP = Object.fromEntries(SPECIAL_ITEMS_LIST.map((s) => [s.id, s]));
  const ALL_FURNITURE_MAP = { ...FURNITURE_MAP, ...SPECIAL_MAP };

  // 한국 표준시(KST, 월요일 00:00 기준) 주차 인덱스 계산 (기준: 2024-01-01 00:00:00 KST = 월요일)
  const KST_MONDAY_EPOCH_UTC = Date.UTC(2023, 11, 31, 15, 0, 0);
  const WEEK_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

  function getCurrentWeekIndex(nowMs = Date.now()) {
    return Math.floor((nowMs - KST_MONDAY_EPOCH_UTC) / WEEK_DURATION_MS);
  }

  // 브라우저 타임존과 무관하게 항상 KST(UTC+9) 매주 월요일 00:00:00 기준 주차 키(예: '2026-W49') 반환
  function getKstWeekKey(nowMs = Date.now()) {
    const kst = new Date(nowMs + 9 * 60 * 60 * 1000);
    const utcDay = kst.getUTCDay(); // 0=일, 1=월 ... 6=토
    const isoDay = utcDay === 0 ? 7 : utcDay;
    const thursday = new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate() + (4 - isoDay)));
    const isoYear = thursday.getUTCFullYear();
    const yearStart = new Date(Date.UTC(isoYear, 0, 1));
    const weekNo = Math.ceil((((thursday - yearStart) / 86400000) + 1) / 7);
    return `${isoYear}-W${String(weekNo).padStart(2, '0')}`;
  }

  // 특정 주차 특별 기념 SSR 픽업 고정 매핑 (해당 주차에는 지정 SSR이 확정 픽업되며, 이후에도 주간 풀 & 스탬프 교환소에서 영구 순환)
  const SPECIAL_WEEK_PICKUP_MAP = {
    '2026-W50': 'champion_boss_dahee',
    '2026-W51': 'statue_week2_dahee'
  };

  function getWeeklyPickupInfo(nowMs = Date.now()) {
    const safeNow = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
    let weekIndex = getCurrentWeekIndex(safeNow);
    let nextResetUtc = KST_MONDAY_EPOCH_UTC + (weekIndex + 1) * WEEK_DURATION_MS;
    // 자정(00:00:00 KST) 정각 경계에서 00:00:00 또는 음수에 멈추지 않고 즉시 다음 주기로 롤오버!
    if (nextResetUtc - safeNow <= 1000) {
      weekIndex += 1;
      nextResetUtc = KST_MONDAY_EPOCH_UTC + (weekIndex + 1) * WEEK_DURATION_MS;
    }
    const weekKey = getKstWeekKey(KST_MONDAY_EPOCH_UTC + weekIndex * WEEK_DURATION_MS + 1000);
    const len = WEEKLY_GACHA_POOL.length;
    let poolIndex = ((weekIndex % len) + len) % len;
    const pinnedId = SPECIAL_WEEK_PICKUP_MAP[weekKey];
    if (pinnedId) {
      const pinnedIdx = WEEKLY_GACHA_POOL.findIndex((it) => it.id === pinnedId);
      if (pinnedIdx >= 0) poolIndex = pinnedIdx;
    }
    const remainMs = Math.max(1000, nextResetUtc - safeNow);
    const totalSec = Math.ceil(remainMs / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const countdownText = `${days}일 ${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    return {
      weekIndex,
      weekKey,
      poolIndex,
      item: WEEKLY_GACHA_POOL[poolIndex],
      remainMs,
      countdownText
    };
  }

  // 카페 메뉴 카탈로그 (원두로 재고 로스팅/제조 -> 재고 있을 때 판매 단가 2배!)
  const MENU_CATALOG = [
    {
      id: 'brew_americano',
      tileId: 'menu_americano',
      name: '브루 클래식 아메리카노',
      shortName: '아메리카노',
      icon: '☕',
      reqStage: 0,
      unlockGold: 0,
      roastBeans: 15,
      batchStock: 8,
      basePrice: 24,
      upgradeGoldBase: 160,
      desc: '진안고원 물로 내린 깔끔한 기본 커피. 재고가 없어도 기본 단가로 자동 판매됩니다.'
    },
    {
      id: 'creamy_latte',
      tileId: 'latte',
      name: '고소 카페라떼',
      shortName: '카페라떼',
      icon: '🥛',
      reqStage: 1,
      unlockGold: 180,
      roastBeans: 20,
      batchStock: 8,
      basePrice: 34,
      upgradeGoldBase: 240,
      desc: '부드러운 우유 거품과 에스프레소의 조화. 재고 보유 시 2배 매출!'
    },
    {
      id: 'lemon_ade',
      tileId: 'lemon_ade',
      name: '수제청 레몬·자몽 에이드',
      shortName: '수제청에이드',
      icon: '🍋',
      reqStage: 2,
      unlockGold: 360,
      roastBeans: 25,
      batchStock: 8,
      basePrice: 46,
      upgradeGoldBase: 360,
      desc: '노란 파라솔 테라스에서 가장 인기 있는 상큼한 수제청 에이드.'
    },
    {
      id: 'club_sandwich',
      tileId: 'sandwich',
      name: '신선 클럽 샌드위치',
      shortName: '샌드위치',
      icon: '🥪',
      reqStage: 3,
      unlockGold: 620,
      roastBeans: 32,
      batchStock: 6,
      basePrice: 68,
      upgradeGoldBase: 520,
      desc: '우측 블랙 홀 브런치존 대표 메뉴. 객단가를 크게 끌어올립니다.'
    },
    {
      id: 'ricotta_salad',
      tileId: 'salad',
      name: '고원 리코타 샐러드',
      shortName: '리코타샐러드',
      icon: '🥗',
      reqStage: 3,
      unlockGold: 820,
      roastBeans: 35,
      batchStock: 6,
      basePrice: 76,
      upgradeGoldBase: 640,
      desc: '진안고원 채소와 수제 리코타 치즈가 어우러진 건강 브런치.'
    },
    {
      id: 'jinan_hongsam_latte',
      tileId: 'hongsam',
      name: '진안 홍삼 라떼 (특선)',
      shortName: '진안홍삼라떼',
      icon: '🫖',
      reqStage: 4,
      unlockGold: 1200,
      roastBeans: 45,
      batchStock: 6,
      basePrice: 110,
      upgradeGoldBase: 900,
      desc: '진안군 특산 홍삼청과 스페셜티 원두의 시그니처 최고급 메뉴!'
    }
  ];

  const MENU_MAP = Object.fromEntries(MENU_CATALOG.map((m) => [m.id, m]));

  // ==================== Phase 1: 본점 내부 로스팅·바 5대 바리스타 설비 (Lv.0 -> Lv.1~5) ====================
  const INTERIOR_EQUIPMENTS = [
    {
      id: 'roaster',
      name: '로스터기',
      zoneName: '브루랩스 로스팅존',
      icon: '🔥',
      effectUnit: '사천성 클리어 원두',
      levels: [
        { lv: 1, title: '수망 로스터',           goldCost: 2000,   beanCost: 22,  value: 0.10, label: '원두 보상 +10%' },
        { lv: 2, title: '소형 샘플 로스터',       goldCost: 7200,   beanCost: 65,  value: 0.20, label: '원두 보상 +20%' },
        { lv: 3, title: '반열풍식 로스터',        goldCost: 20000,  beanCost: 150, value: 0.32, label: '원두 보상 +32%' },
        { lv: 4, title: '스마트 프로파일 로스터',  goldCost: 52000,  beanCost: 320, value: 0.45, label: '원두 보상 +45%' },
        { lv: 5, title: '하이엔드 대형 로스터',    goldCost: 120000, beanCost: 700, value: 0.60, label: '원두 보상 +60%' }
      ],
      desc: '사천성 스테이지 클리어 시 획득하는 원두(🫘) 수량이 크게 증가합니다.'
    },
    {
      id: 'grinder',
      name: '그라인더',
      zoneName: '그라인딩 스테이션',
      icon: '⚙️',
      effectUnit: '매장 회전·수익 주기',
      levels: [
        { lv: 1, title: '클래식 핸드밀',           goldCost: 1800,   beanCost: 20,  value: 0.05, label: '회전·수익 주기 -5%' },
        { lv: 2, title: '전동 코니컬 그라인더',     goldCost: 6500,   beanCost: 60,  value: 0.10, label: '회전·수익 주기 -10%' },
        { lv: 3, title: '상업용 플랫버 그라인더',   goldCost: 18000,  beanCost: 140, value: 0.16, label: '회전·수익 주기 -16%' },
        { lv: 4, title: '트윈 도징 그라인더',       goldCost: 48000,  beanCost: 300, value: 0.23, label: '회전·수익 주기 -23%' },
        { lv: 5, title: '하이엔드 싱글도징',        goldCost: 110000, beanCost: 650, value: 0.30, label: '회전·수익 주기 -30%' }
      ],
      desc: '자동 손님 회전과 매장 기본 골드 수익 발생 주기를 빠르게 단축합니다.'
    },
    {
      id: 'machine',
      name: '에스프레소 머신',
      zoneName: '에스프레소 바',
      icon: '☕',
      effectUnit: '음료 기본 단가',
      levels: [
        { lv: 1, title: '클래식 모카포트',             goldCost: 2500,   beanCost: 30,  value: 0.15, label: '음료 판매 단가 +15%' },
        { lv: 2, title: '가정용 반자동 머신',           goldCost: 9000,   beanCost: 80,  value: 0.30, label: '음료 판매 단가 +30%' },
        { lv: 3, title: '1그룹 상업용 머신',            goldCost: 25000,  beanCost: 180, value: 0.50, label: '음료 판매 단가 +50%' },
        { lv: 4, title: '2그룹 듀얼보일러',             goldCost: 65000,  beanCost: 400, value: 0.75, label: '음료 판매 단가 +75%' },
        { lv: 5, title: '3그룹 하이엔드 멀티보일러',    goldCost: 150000, beanCost: 850, value: 1.00, label: '음료 판매 단가 +100%' }
      ],
      desc: '매장 커피·음료 메뉴의 기본 판매 단가를 대폭 끌어올립니다.'
    },
    {
      id: 'brewing',
      name: '브루잉 & 콜드브루 바',
      zoneName: '브루잉 존',
      icon: '🫖',
      effectUnit: '매장 분위기 점수',
      levels: [
        { lv: 1, title: '핸드드립 세트',           goldCost: 2100,   beanCost: 24,  value: 15,  label: '분위기 +15✨ 영구' },
        { lv: 2, title: '더치 워터드립 타워',       goldCost: 7600,   beanCost: 68,  value: 35,  label: '분위기 +35✨ 영구' },
        { lv: 3, title: '사이폰 브루잉 바',         goldCost: 21000,  beanCost: 155, value: 65,  label: '분위기 +65✨ 영구' },
        { lv: 4, title: '자동 푸어오버 머신',       goldCost: 55000,  beanCost: 340, value: 100, label: '분위기 +100✨ 영구' },
        { lv: 5, title: '나이트로(질소) 커피 탭',   goldCost: 128000, beanCost: 740, value: 150, label: '분위기 +150✨ 영구' }
      ],
      desc: '매장 ✨ 분위기 점수를 영구 추가해 베스트 카페 랭킹과 손님 방문을 높입니다.'
    },
    {
      id: 'deli',
      name: '델리 & 쇼케이스',
      zoneName: '브런치 존',
      icon: '🥪',
      effectUnit: '세트 2배 · 커피부릉',
      levels: [
        { lv: 1, title: '미니 토스터',                 goldCost: 2300,   beanCost: 26,  value: 0.08, truckBonus: 0.10, label: '브런치 2배 +8% · 트럭 +10%' },
        { lv: 2, title: '샌드위치 파니니 프레스',       goldCost: 8200,   beanCost: 74,  value: 0.15, truckBonus: 0.20, label: '브런치 2배 +15% · 트럭 +20%' },
        { lv: 3, title: '2단 오픈 쇼케이스',            goldCost: 23000,  beanCost: 165, value: 0.22, truckBonus: 0.30, label: '브런치 2배 +22% · 트럭 +30%' },
        { lv: 4, title: '샐러드·샌드위치 콜드바',       goldCost: 60000,  beanCost: 360, value: 0.30, truckBonus: 0.40, label: '브런치 2배 +30% · 트럭 +40%' },
        { lv: 5, title: '수제 케이터링 풀 키친',        goldCost: 138000, beanCost: 790, value: 0.40, truckBonus: 0.50, label: '브런치 2배 +40% · 트럭 +50%' }
      ],
      desc: '손님 방문 시 브런치 세트(수익 2배) 확률이 오르고, [🚚 커피부릉] 출동 보상이 레벨당 +10% 늘어납니다.'
    }
  ];

  const INTERIOR_EQUIPMENT_MAP = Object.fromEntries(INTERIOR_EQUIPMENTS.map((e) => [e.id, e]));

  // ==================== 본점 [🏠 내부 바] 2층 루프탑 & 야외 테라스 확장 데이터 ====================
  // 1) 2층 전용 설비: 1층 설비(N=5종, 25레벨)의 정확히 2배 규모 (2N=10종 × 5레벨 = 총 50레벨)
  //    모든 수익·단가·원두·분위기·물류 보너스는 기존 합연산 풀에 합산되며, 11개 지점 시간당 로열티와 완전 분리!
  const SECOND_FLOOR_MASTER_VIBE_BONUS = 150;
  const FLOOR2_EQUIPMENTS = [
    {
      id: 'coldbrew_tower',
      name: '스페셜티 콜드브루 워터드립 타워',
      shortName: '콜드브루 타워',
      zoneName: '2층 브루잉 바',
      icon: '💧',
      effectUnit: '사천성 원두 · 분위기',
      levels: [
        { lv: 1, title: '유리 싱글 워터드립',           goldCost: 300000,  beanCost: 0,   puzzleBeanPct: 0.04, vibe: 15,  label: '원두 보상 +4% · 분위기 +15✨' },
        { lv: 2, title: '브라스 트윈 더치 타워',         goldCost: 550000,  beanCost: 0,   puzzleBeanPct: 0.08, vibe: 32,  label: '원두 보상 +8% · 분위기 +32✨' },
        { lv: 3, title: '3구 크리스탈 콜드브루 타워',    goldCost: 950000,  beanCost: 0,   puzzleBeanPct: 0.13, vibe: 52,  label: '원두 보상 +13% · 분위기 +52✨' },
        { lv: 4, title: '진안 약수 항온 워터드립',       goldCost: 1500000, beanCost: 40,  puzzleBeanPct: 0.19, vibe: 78,  label: '원두 보상 +19% · 분위기 +78✨' },
        { lv: 5, title: '24K 골드 마스터 워터드립 타워', goldCost: 2300000, beanCost: 90,  puzzleBeanPct: 0.26, vibe: 110, label: '원두 보상 +26% · 분위기 +110✨' }
      ],
      desc: '한 방울씩 정성껏 추출되는 스페셜티 워터드립 타워로 사천성 원두 수급량과 라운지 품격을 높입니다.'
    },
    {
      id: 'siphon_station',
      name: '골드 사이폰 브루잉 스테이션',
      shortName: '사이폰 스테이션',
      zoneName: '2층 브루잉 바',
      icon: '⚗️',
      effectUnit: '음료·브런치 단가 · 분위기',
      levels: [
        { lv: 1, title: '싱글 알코올 램프 사이폰',       goldCost: 320000,  beanCost: 0,   menuPricePct: 0.04, vibe: 16,  label: '본점 단가 +4% · 분위기 +16✨' },
        { lv: 2, title: '할로겐 2구 사이폰 바',          goldCost: 580000,  beanCost: 0,   menuPricePct: 0.09, vibe: 34,  label: '본점 단가 +9% · 분위기 +34✨' },
        { lv: 3, title: '골드 프레임 3구 사이폰',        goldCost: 1000000, beanCost: 0,   menuPricePct: 0.15, vibe: 55,  label: '본점 단가 +15% · 분위기 +55✨' },
        { lv: 4, title: '스마트 빔 히터 사이폰 랩',      goldCost: 1600000, beanCost: 45,  menuPricePct: 0.22, vibe: 82,  label: '본점 단가 +22% · 분위기 +82✨' },
        { lv: 5, title: '로얄 골드 5구 사이폰 스테이션', goldCost: 2400000, beanCost: 95,  menuPricePct: 0.30, vibe: 115, label: '본점 단가 +30% · 분위기 +115✨' }
      ],
      desc: '붉은 할로겐 불빛과 진공 추출 퍼포먼스로 본점 음료·브런치 판매 단가를 끌어올립니다.'
    },
    {
      id: 'baking_oven',
      name: '브루레이어스 컨벡션 베이킹 오븐',
      shortName: '컨벡션 베이킹 오븐',
      zoneName: '2층 브런치 키친',
      icon: '🥐',
      effectUnit: '단가 · 브런치 2배 · 분위기',
      levels: [
        { lv: 1, title: '미니 데크 베이킹 오븐',         goldCost: 350000,  beanCost: 0,   menuPricePct: 0.05, brunchChance: 0.02, vibe: 18,  label: '단가 +5% · 브런치 2배 +2% · +18✨' },
        { lv: 2, title: '스팀 컨벡션 크루아상 오븐',     goldCost: 620000,  beanCost: 0,   menuPricePct: 0.10, brunchChance: 0.04, vibe: 36,  label: '단가 +10% · 브런치 2배 +4% · +36✨' },
        { lv: 3, title: '2단 브루레이어스 아티장 오븐',  goldCost: 1050000, beanCost: 0,   menuPricePct: 0.16, brunchChance: 0.06, vibe: 58,  label: '단가 +16% · 브런치 2배 +6% · +58✨' },
        { lv: 4, title: '스톤 데크 유러피언 오븐',       goldCost: 1700000, beanCost: 50,  menuPricePct: 0.23, brunchChance: 0.08, vibe: 85,  label: '단가 +23% · 브런치 2배 +8% · +85✨' },
        { lv: 5, title: '마스터 골드 컨벡션 베이커리 덱', goldCost: 2500000, beanCost: 100, menuPricePct: 0.32, brunchChance: 0.10, vibe: 120, label: '단가 +32% · 브런치 2배 +10% · +120✨' }
      ],
      desc: '갓 구운 버터 크루아상 향기로 본점 단가와 브런치 세트 2배 주문 확률을 높입니다.'
    },
    {
      id: 'salad_prep_bar',
      name: '수제 샌드위치 & 샐러드 콜드 프렙 바',
      shortName: '샌드위치·샐러드 바',
      zoneName: '2층 브런치 키친',
      icon: '🥗',
      effectUnit: '손님 팁 확률 · 분위기',
      levels: [
        { lv: 1, title: '신선 채소 콜드 바트',           goldCost: 340000,  beanCost: 0,   tipBonus: 0.015, vibe: 18,  label: '손님 팁 +1.5% · 분위기 +18✨' },
        { lv: 2, title: '진안 고원 샐러드 프렙 테이블',  goldCost: 600000,  beanCost: 0,   tipBonus: 0.030, vibe: 38,  label: '손님 팁 +3% · 분위기 +38✨' },
        { lv: 3, title: '리코타 & 파니니 콜드 스테이션', goldCost: 1020000, beanCost: 0,   tipBonus: 0.045, vibe: 62,  label: '손님 팁 +4.5% · 분위기 +62✨' },
        { lv: 4, title: '글래스 가드 셰프 프렙 바',      goldCost: 1650000, beanCost: 45,  tipBonus: 0.065, vibe: 90,  label: '손님 팁 +6.5% · 분위기 +90✨' },
        { lv: 5, title: '시그니처 올가닉 브런치 프렙 바', goldCost: 2450000, beanCost: 95,  tipBonus: 0.090, vibe: 125, label: '손님 팁 +9% · 분위기 +125✨' }
      ],
      desc: '진안 고원 신선 채소와 리코타 브런치 플레이팅으로 손님 만족도와 팁 확률을 높입니다.'
    },
    {
      id: 'hongsam_ade_machine',
      name: '진안 홍삼·생과일 착즙 & 에이드 머신',
      shortName: '홍삼·생과일 에이드기',
      zoneName: '2층 라운지 카운터',
      icon: '🍹',
      effectUnit: '단가 · 커피부릉 물류',
      levels: [
        { lv: 1, title: '저속 생과일 착즙기',            goldCost: 380000,  beanCost: 0,   menuPricePct: 0.05, truckBonusPct: 0.05, vibe: 20,  label: '단가 +5% · 물류 +5% · +20✨' },
        { lv: 2, title: '진안 오미자·사과 스파클링 탭',  goldCost: 680000,  beanCost: 0,   menuPricePct: 0.10, truckBonusPct: 0.10, vibe: 40,  label: '단가 +10% · 물류 +10% · +40✨' },
        { lv: 3, title: '홍삼청 블렌딩 에이드 디스펜서', goldCost: 1150000, beanCost: 0,   menuPricePct: 0.16, truckBonusPct: 0.16, vibe: 65,  label: '단가 +16% · 물류 +16% · +65✨' },
        { lv: 4, title: '트윈 쿨링 수제청 탄산 스테이션', goldCost: 1800000, beanCost: 50,  menuPricePct: 0.23, truckBonusPct: 0.23, vibe: 95,  label: '단가 +23% · 물류 +23% · +95✨' },
        { lv: 5, title: '골든 진안 홍삼·생과일 엘릭서 바', goldCost: 2650000, beanCost: 110, menuPricePct: 0.32, truckBonusPct: 0.30, vibe: 130, label: '단가 +32% · 물류 +30% · +130✨' }
      ],
      desc: '진안 특산 홍삼청·오미자·고원 사과 착즙 음료로 매장 단가와 커피부릉 케이터링 보상을 강화합니다.'
    },
    {
      id: 'gelato_showcase',
      name: '수제 젤라또 & 디저트 쇼케이스',
      shortName: '젤라또 쇼케이스',
      zoneName: '2층 라운지 홀',
      icon: '🍨',
      effectUnit: '분위기 · 손님 팁 확률',
      levels: [
        { lv: 1, title: '미니 마카롱·타르트 진열장',          goldCost: 400000,  beanCost: 0,   vibe: 25,  tipBonus: 0.015, label: '분위기 +25✨ · 손님 팁 +1.5%' },
        { lv: 2, title: '6구 수제 젤라또 쇼케이스',           goldCost: 720000,  beanCost: 0,   vibe: 52,  tipBonus: 0.030, label: '분위기 +52✨ · 손님 팁 +3%' },
        { lv: 3, title: '커브드 글래스 디저트 부티크',        goldCost: 1200000, beanCost: 0,   vibe: 85,  tipBonus: 0.045, label: '분위기 +85✨ · 손님 팁 +4.5%' },
        { lv: 4, title: '12구 장인 젤라또 쇼케이스',          goldCost: 1900000, beanCost: 55,  vibe: 125, tipBonus: 0.065, label: '분위기 +125✨ · 손님 팁 +6.5%' },
        { lv: 5, title: '골드 프레임 파티세리 쇼케이스',      goldCost: 2750000, beanCost: 115, vibe: 175, tipBonus: 0.090, label: '분위기 +175✨ · 손님 팁 +9%' }
      ],
      desc: '알록달록한 수제 젤라또와 타르트 쇼케이스로 실내 라운지의 달콤한 분위기와 팁을 높입니다.'
    },
    {
      id: 'nitro_tap_bar',
      name: '루프탑 나이트로(질소) 커피 탭 바',
      shortName: '루프탑 나이트로 탭 바',
      zoneName: '야외 루프탑 바',
      icon: '🍺',
      effectUnit: '단가 · 수용 좌석 · 분위기',
      levels: [
        { lv: 1, title: '싱글 나이트로 콜드브루 탭',      goldCost: 420000,  beanCost: 0,   menuPricePct: 0.05, extraSeats: 1, vibe: 22,  label: '단가 +5% · 좌석 +1석 · +22✨' },
        { lv: 2, title: '더블 크레마 캐스케이드 탭',      goldCost: 760000,  beanCost: 0,   menuPricePct: 0.11, extraSeats: 2, vibe: 45,  label: '단가 +11% · 좌석 +2석 · +45✨' },
        { lv: 3, title: '테라스 오크 배럴 나이트로 바',   goldCost: 1280000, beanCost: 0,   menuPricePct: 0.18, extraSeats: 3, vibe: 72,  label: '단가 +18% · 좌석 +3석 · +72✨' },
        { lv: 4, title: '칠링 브라스 4구 드래프트 바',    goldCost: 2000000, beanCost: 60,  menuPricePct: 0.26, extraSeats: 4, vibe: 105, label: '단가 +26% · 좌석 +4석 · +105✨' },
        { lv: 5, title: '황금 루프탑 시그니처 드래프트 바', goldCost: 2850000, beanCost: 120, menuPricePct: 0.35, extraSeats: 6, vibe: 145, label: '단가 +35% · 좌석 +6석 · +145✨' }
      ],
      desc: '야외 루프탑 폴딩도어 옆에서 부드러운 거품의 나이트로 커피를 따라주며 좌석과 단가를 확장합니다.'
    },
    {
      id: 'pourover_robot',
      name: '자동 핸드드립 푸어오버 로봇 바',
      shortName: '푸어오버 로봇 바',
      zoneName: '2층 스페셜티 바',
      icon: '🤖',
      effectUnit: '판당 추가 원두 · 원두%',
      levels: [
        { lv: 1, title: '1축 정밀 스파이럴 드립 암',        goldCost: 450000,  beanCost: 0,   puzzleBeanFlat: 1, puzzleBeanPct: 0.03, vibe: 22,  label: '판당 +1원두 · 원두 +3% · +22✨' },
        { lv: 2, title: '듀얼 노즐 스마트 푸어오버',        goldCost: 820000,  beanCost: 0,   puzzleBeanFlat: 2, puzzleBeanPct: 0.06, vibe: 46,  label: '판당 +2원두 · 원두 +6% · +46✨' },
        { lv: 3, title: '바리스타 모션 복제 로봇 암',       goldCost: 1380000, beanCost: 0,   puzzleBeanFlat: 3, puzzleBeanPct: 0.10, vibe: 75,  label: '판당 +3원두 · 원두 +10% · +75✨' },
        { lv: 4, title: '트윈 레일 AI 핸드드립 스테이션',   goldCost: 2150000, beanCost: 65,  puzzleBeanFlat: 5, puzzleBeanPct: 0.15, vibe: 110, label: '판당 +5원두 · 원두 +15% · +110✨' },
        { lv: 5, title: '골드 마에스트로 듀얼 로봇 바',     goldCost: 2900000, beanCost: 130, puzzleBeanFlat: 7, puzzleBeanPct: 0.20, vibe: 150, label: '판당 +7원두 · 원두 +20% · +150✨' }
      ],
      desc: '정교한 나선형 물줄기를 재현하는 로봇 드립 바로 사천성 클리어 원두 획득량을 탄탄하게 늘립니다.'
    },
    {
      id: 'aging_cellar',
      name: '스페셜티 원두 에이징 숙성 셀러',
      shortName: '원두 에이징 셀러',
      zoneName: '2층 우드 벽면 셀러',
      icon: '🍷',
      effectUnit: '사천성 원두 · 분위기',
      levels: [
        { lv: 1, title: '오크 원두 보관 캐비닛',            goldCost: 480000,  beanCost: 0,   puzzleBeanPct: 0.04, vibe: 26,  label: '원두 보상 +4% · 분위기 +26✨' },
        { lv: 2, title: '항온항습 생두 에이징 룸',          goldCost: 860000,  beanCost: 0,   puzzleBeanPct: 0.08, vibe: 55,  label: '원두 보상 +8% · 분위기 +55✨' },
        { lv: 3, title: '배럴 에이징 리저브 원두 셀러',     goldCost: 1450000, beanCost: 0,   puzzleBeanPct: 0.13, vibe: 90,  label: '원두 보상 +13% · 분위기 +90✨' },
        { lv: 4, title: '글래스 월 리저브 빈 볼트',         goldCost: 2250000, beanCost: 70,  puzzleBeanPct: 0.19, vibe: 130, label: '원두 보상 +19% · 분위기 +130✨' },
        { lv: 5, title: '진안고원 그랑크뤼 마스터 셀러',    goldCost: 2950000, beanCost: 140, puzzleBeanPct: 0.26, vibe: 180, label: '원두 보상 +26% · 분위기 +180✨' }
      ],
      desc: '최적의 온·습도로 스페셜티 원두를 숙성시키는 벽면 셀러로 원두 가치와 분위기를 끌어올립니다.'
    },
    {
      id: 'tube_hifi_system',
      name: '진공관 하이파이 사운드 & 로스터리 시스템',
      shortName: '진공관 하이파이 시스템',
      zoneName: '계단 옆 사운드 존',
      icon: '🎶',
      effectUnit: '분위기 · 커피부릉 물류',
      levels: [
        { lv: 1, title: '원목 북쉘프 스피커 & 샘플러',      goldCost: 500000,  beanCost: 0,   vibe: 30,  truckBonusPct: 0.05, label: '분위기 +30✨ · 물류 +5%' },
        { lv: 2, title: '아날로그 LP 턴테이블 부스',        goldCost: 900000,  beanCost: 0,   vibe: 62,  truckBonusPct: 0.10, label: '분위기 +62✨ · 물류 +10%' },
        { lv: 3, title: '웜글로우 진공관 앰프 & 아로마 랙', goldCost: 1500000, beanCost: 0,   vibe: 100, truckBonusPct: 0.16, label: '분위기 +100✨ · 물류 +16%' },
        { lv: 4, title: '우드 혼 스피커 하이파이 월',       goldCost: 2350000, beanCost: 75,  vibe: 145, truckBonusPct: 0.23, label: '분위기 +145✨ · 물류 +23%' },
        { lv: 5, title: '골드 진공관 마스터 사운드 시스템', goldCost: 3000000, beanCost: 150, vibe: 200, truckBonusPct: 0.30, label: '분위기 +200✨ · 물류 +30%' }
      ],
      desc: '계단 옆 라운지를 감싸는 따뜻한 진공관 선율과 아로마 로스팅으로 매장 분위기와 물류 보상을 높입니다.'
    }
  ];

  const FLOOR2_EQUIPMENT_MAP = Object.fromEntries(FLOOR2_EQUIPMENTS.map((e) => [e.id, e]));
  // 하위 호환 별칭 유지
  const SECOND_FLOOR_ITEMS = FLOOR2_EQUIPMENTS;
  const SECOND_FLOOR_ITEM_MAP = FLOOR2_EQUIPMENT_MAP;

  // 2) 카테고리 A — 야외 테라스 베이스 테마 스킨 (보유 시 영구 분위기 누적 + 언제든 외형 교체 가능)
  const TERRACE_FLOOR_THEMES = [
    {
      id: 'wood_basic',
      name: '기본 원목 데크',
      icon: '🪵',
      goldCost: 0,
      vibe: 0,
      isDefault: true,
      desc: '1층 카페와 자연스럽게 이어지는 따뜻한 오크 원목 루프탑 데크입니다.'
    },
    {
      id: 'white_marble',
      name: '화이트 마블 타일 테라스',
      icon: '⬜',
      goldCost: 800000,
      vibe: 60,
      isDefault: false,
      desc: '은은한 골드·그레이 마블 결이 빛나는 모던 화이트 호텔형 루프탑 타일입니다.'
    },
    {
      id: 'basalt_lawn',
      name: '진안 고원 현무암 & 잔디 가든 데크',
      icon: '🌿',
      goldCost: 1800000,
      vibe: 120,
      isDefault: false,
      desc: '싱그러운 초록 잔디 위에 진안 고원 현무암 판석을 수놓은 힐링 가든 테라스입니다.'
    },
    {
      id: 'royal_teak',
      name: '헤링본 로얄 티크 우드 데크',
      icon: '✨',
      goldCost: 3500000,
      vibe: 220,
      isDefault: false,
      desc: '1층 헤링본 원목 마루를 최고급 로얄 티크와 브라스 몰딩으로 격상한 명품 데크입니다.'
    }
  ];

  const TERRACE_RAILING_THEMES = [
    {
      id: 'iron_basic',
      name: '기본 철제 난간',
      icon: '⬛',
      goldCost: 0,
      vibe: 0,
      isDefault: true,
      desc: '시그니처 블랙 컨테이너 프레임과 통일된 튼튼한 루프탑 철제 안전 난간입니다.'
    },
    {
      id: 'warm_garland',
      name: '웜화이트 알전구 가랜드 난간',
      icon: '💡',
      goldCost: 700000,
      vibe: 50,
      isDefault: false,
      desc: '초록 아이비 덩굴과 따뜻한 웜화이트 에디슨 알전구가 난간을 따라 포근히 빛납니다.'
    },
    {
      id: 'glass_gold',
      name: '통유리 스카이뷰 & 골드 라인 조명',
      icon: '🪟',
      goldCost: 1600000,
      vibe: 110,
      isDefault: false,
      desc: '마이산 풍경이 막힘없이 펼쳐지는 강화 통유리와 골드 LED 라인 바 난간입니다.'
    },
    {
      id: 'crystal_star',
      name: '별빛 샴페인 크리스탈 루프탑 조명',
      icon: '💎',
      goldCost: 3200000,
      vibe: 200,
      isDefault: false,
      desc: '샴페인 골드 난간과 영롱한 크리스탈 별빛 가랜드가 루프탑 하늘을 수놓습니다.'
    }
  ];

  const TERRACE_FLOOR_THEME_MAP = Object.fromEntries(TERRACE_FLOOR_THEMES.map((t) => [t.id, t]));
  const TERRACE_RAILING_THEME_MAP = Object.fromEntries(TERRACE_RAILING_THEMES.map((t) => [t.id, t]));

  // 3) 카테고리 B — 야외 테라스 감성 꾸미기 오브젝트 10종 (구매 시 영구 ✨분위기 즉시 합산 + ON/OFF 노출 토글)
  const TERRACE_DECORS = [
    {
      id: 'parasol_rattan',
      name: '크림 대형 캔버스 파라솔 & 라탄 테이블 세트',
      shortName: '크림 파라솔 & 라탄석',
      icon: '☂️',
      goldCost: 500000,
      vibe: 45,
      desc: '따스한 햇살을 가려주는 크림색 캔버스 파라솔과 라탄 테이블에서 손님이 커피를 즐깁니다.'
    },
    {
      id: 'wildflower_bed',
      name: '진안 야생화 & 유칼립투스 플랜테리어 화단',
      shortName: '야생화·유칼립투스 화단',
      icon: '🌿',
      goldCost: 650000,
      vibe: 55,
      desc: '향긋한 유칼립투스와 진안 고원 야생화가 테라스 가장자리를 싱그럽게 채웁니다.'
    },
    {
      id: 'cloud_sunbed',
      name: '루프탑 구름 빈백 & 우드 선베드 존',
      shortName: '구름 빈백 & 선베드',
      icon: '🛋️',
      goldCost: 950000,
      vibe: 80,
      desc: '폭신한 아이보리 구름 빈백과 원목 선베드에서 손님이 마이산 구름을 바라보며 힐링합니다.'
    },
    {
      id: 'ethanol_firepit',
      name: '감성 불멍 에탄올 파이어핏(화로대) 라운지',
      shortName: '불멍 에탄올 파이어핏',
      icon: '🔥',
      goldCost: 1500000,
      vibe: 120,
      desc: '일렁이는 따뜻한 불꽃 애니메이션과 라운지 소파가 어우러진 감성 불멍 명소입니다.'
    },
    {
      id: 'maisan_telescope',
      name: '마이산 전망 황동 망원경 & 포토존 벤치',
      shortName: '마이산 황동 망원경',
      icon: '🔭',
      goldCost: 1800000,
      vibe: 140,
      desc: '클래식 황동 망원경으로 암마이봉·수마이봉과 밤하늘 별자리를 감상하는 전망 포토존입니다.'
    },
    {
      id: 'season_tree_pot',
      name: '계절 감성 루프탑 벚꽃/단풍 나무 조경 화분',
      shortName: '벚꽃·단풍 루프탑 화분',
      icon: '🌸',
      goldCost: 2200000,
      vibe: 170,
      desc: '살랑이는 분홍 꽃잎과 따뜻한 단풍 색감이 어우러진 대형 원목 조경수 화분입니다.'
    },
    {
      id: 'egg_swing_chair',
      name: '우드 라탄 에그 스윙체어(흔들의자) 포토존',
      shortName: '라탄 에그 스윙체어',
      icon: '🪑',
      goldCost: 2500000,
      vibe: 190,
      desc: '부드럽게 흔들리는 우드 라탄 에그 체어와 폭신한 쿠션이 인기 만점 인생샷을 남깁니다.'
    },
    {
      id: 'gold_neon_arch',
      name: '커피브루 시그니처 골드 네온사인 아치',
      shortName: '골드 네온사인 아치',
      icon: '✨',
      goldCost: 3000000,
      vibe: 230,
      desc: 'BREW ROOFTOP 골드 네온사인이 밤낮으로 은은한 황금빛 아우라를 비추는 시그니처 아치입니다.'
    },
    {
      id: 'pagoda_fountain',
      name: '미니 돌탑 수경 분수 & 이끼 테라리움',
      shortName: '미니 돌탑 수경 분수',
      icon: '⛲',
      goldCost: 4000000,
      vibe: 300,
      desc: '마이산 돌탑을 모티브로 한 청량한 수경 분수와 초록 이끼 테라리움이 물결을 일으킵니다.'
    },
    {
      id: 'golden_bureung',
      name: '황금 커피부릉 루프탑 랜드마크 조형물',
      shortName: '황금 커피부릉 조형물',
      icon: '👑',
      goldCost: 5000000,
      vibe: 400,
      desc: '커피브루 최고 명예의 상징! 대리석 좌대 위에서 찬란히 빛나는 24K 황금 커피부릉 조형물입니다.'
    }
  ];

  const TERRACE_DECOR_MAP = Object.fromEntries(TERRACE_DECORS.map((d) => [d.id, d]));

  // ==================== Phase 2 & 3: 진안군 11개 읍·면 프랜차이즈 지점 & 5대 고정 슬롯 & 시그니처 마스터리 ====================
  // 지점 본채 3단계 진화 (합연산 보너스: Lv.1 +0% -> Lv.2 +20% -> Lv.3 +45%)
  const FRANCHISE_TIERS = [
    { tier: 1, label: '원목 핸드드립 부스', royaltyBonusPct: 0, royaltyMult: 1.0, costMult: 1.0, vibeBonus: 14 },
    { tier: 2, label: '옐로우 컨테이너 매장', royaltyBonusPct: 0.20, royaltyMult: 1.20, costMult: 2.1, vibeBonus: 32 },
    { tier: 3, label: '블랙 통유리 플래그십', royaltyBonusPct: 0.45, royaltyMult: 1.45, costMult: 4.2, vibeBonus: 58 }
  ];

  // 지점 5개 고정 슬롯 스펙 (모든 슬롯 보너스는 지점 기본 로열티 기준 합연산 적용: 풀업 합산 +120%)
  const FRANCHISE_SLOT_DEFS = {
    building: {
      id: 'building',
      field: 'tier',
      icon: '⛺',
      name: '지점 본채 건물',
      pinLabel: '+ 지점 오픈',
      minLv: 1,
      maxLv: 3,
      tiers: [
        { lv: 1, title: '원목 핸드드립 야외 부스', desc: '소박하고 귀여운 원목 핸드드립 부스와 간이 파라솔', royaltyBonusPct: 0, vibe: 14 },
        { lv: 2, title: '시그니처 옐로우 컨테이너', desc: '따뜻한 창문 조명이 켜진 옐로우 컨테이너 매장', royaltyBonusPct: 0.20, vibe: 32 },
        { lv: 3, title: '블랙 통유리 플래그십 홀', desc: '블랙 통유리 홀 + 루프탑 간판 대형 플래그십 완성', royaltyBonusPct: 0.45, vibe: 58 }
      ]
    },
    terrace: {
      id: 'terrace',
      field: 'terraceLv',
      icon: '🪑',
      name: '야외 테라스 존',
      pinLabel: '+ 테라스 설치',
      minLv: 0,
      maxLv: 3,
      tiers: [
        { lv: 1, title: '우드 원형 테이블 2세트', desc: '데크 앞마당에 원형 테이블과 첫 손님 착석 시작', royaltyBonusPct: 0.06, vibe: 10 },
        { lv: 2, title: '노란 파라솔 4세트 & 화분', desc: '파라솔 테이블 4세트와 싱그러운 화분 울타리', royaltyBonusPct: 0.12, vibe: 24 },
        { lv: 3, title: '알전구 감성 풀 테라스', desc: '따뜻한 스트링 라이트 점등 & 북적이는 야외 테라스', royaltyBonusPct: 0.18, vibe: 42 }
      ]
    },
    pickup: {
      id: 'pickup',
      field: 'pickupLv',
      icon: '🚚',
      name: '픽업 & 커피부릉 존',
      pinLabel: '+ 픽업존 설치',
      minLv: 0,
      maxLv: 3,
      tiers: [
        { lv: 1, title: '나무 입간판 & 대기 벤치', desc: '귀여운 메뉴 입간판과 테이크아웃 대기 벤치', royaltyBonusPct: 0.05, vibe: 8 },
        { lv: 2, title: '전용 키오스크 & 디저트 배너', desc: '빠른 주문 키오스크와 감성 디저트 배너 추가', royaltyBonusPct: 0.11, vibe: 20 },
        { lv: 3, title: '미니 커피부릉 & 환영 아치', desc: '우측 주차 존에 미니 커피부릉 트럭과 환영 아치 완비', royaltyBonusPct: 0.17, vibe: 38 }
      ]
    },
    landmark: {
      id: 'landmark',
      field: 'landmarkLv',
      icon: '🗿',
      name: '우리 면 랜드마크 포토존',
      pinLabel: '+ 포토존 설치',
      minLv: 0,
      maxLv: 3,
      tiers: [
        { lv: 1, title: '계절 꽃밭 & 나무 조경', desc: '데크 좌측을 감싸는 사계절 꽃밭과 나무 조경', royaltyBonusPct: 0.06, vibe: 12 },
        { lv: 2, title: '감성 포토 벤치 & 지점 현판', desc: '인증샷 포토존 벤치와 우리 면 지점 현판 설치', royaltyBonusPct: 0.13, vibe: 26 },
        { lv: 3, title: '우리 면 전용 랜드마크 상징물', desc: '지역 대표 랜드마크 완공 & 손님 찰칵 포토 이펙트!', royaltyBonusPct: 0.20, vibe: 50 }
      ]
    },
    manager: {
      id: 'manager',
      field: 'managerLv',
      icon: '👩‍🍳',
      name: '전담 바리스타 교육',
      pinLabel: '바리스타',
      minLv: 1,
      maxLv: 5,
      tiers: [
        { lv: 1, title: '견습 바리스타', badge: '견습', desc: '정성껏 핸드드립을 내리는 첫 지점 바리스타', royaltyBonusPct: 0, vibe: 4 },
        { lv: 2, title: '숙련 바리스타', badge: '숙련', desc: '안정적인 추출로 단골 손님 만족도 상승', royaltyBonusPct: 0.05, vibe: 10 },
        { lv: 3, title: '지점 점장 바리스타', badge: '점장', desc: '매장 운영 노하우로 지점 로열티 향상', royaltyBonusPct: 0.10, vibe: 18 },
        { lv: 4, title: '수석 로스터 바리스타', badge: '수석', desc: '최상급 원두 블렌딩으로 황금 팁과 하트 상승', royaltyBonusPct: 0.15, vibe: 28 },
        { lv: 5, title: '👑 마스터 지점장', badge: '👑마스터', desc: '지역 최고 명장 바리스타! 안정적인 최상위 로열티', royaltyBonusPct: 0.20, vibe: 42 }
      ]
    }
  };

  // 11개 읍·면별 자연 배경 테마 & Lv.3 전용 랜드마크 상징물
  const FRANCHISE_THEMES = {
    jinan:      { bgType: 'maisan',   skyTint: '#ffd9a0', hill1: '#4d7c6f', hill2: '#699b6a', landmarkName: '마이산 본점 원두 탑',     landmarkKind: 'pagoda' },
    maryeong:   { bgType: 'maisan',   skyTint: '#ffd6a5', hill1: '#4e786c', hill2: '#6a9668', landmarkName: '마이산 돌탑 분수',       landmarkKind: 'pagoda' },
    bugwi:      { bgType: 'blossom',  skyTint: '#ffd6e7', hill1: '#6c8c68', hill2: '#95b87a', landmarkName: '메타세쿼이아 벚꽃나무',  landmarkKind: 'blossom' },
    yongdam:    { bgType: 'lake',     skyTint: '#b8e4ff', hill1: '#4a7a92', hill2: '#5f9eb8', landmarkName: '용담호 윤슬 전망덱',     landmarkKind: 'lake_deck' },
    jucheon:    { bgType: 'valley',   skyTint: '#c9f0e2', hill1: '#4c7b67', hill2: '#5f9a82', landmarkName: '운일암 계곡 물레방아',   landmarkKind: 'waterwheel' },
    jeongcheon: { bgType: 'pine',     skyTint: '#d6efd2', hill1: '#35664b', hill2: '#4d825f', landmarkName: '학동 소나무 정자',       landmarkKind: 'pavilion' },
    seongsu:    { bgType: 'pine',     skyTint: '#ffe3b3', hill1: '#3e6b4f', hill2: '#5a875e', landmarkName: '성수산 왕의숲 기념비',   landmarkKind: 'monument' },
    baegun:     { bgType: 'valley',   skyTint: '#d0f2ec', hill1: '#3f7668', hill2: '#5da083', landmarkName: '데미샘 맑은 샘터',       landmarkKind: 'spring' },
    donghyang:  { bgType: 'meadow',   skyTint: '#fff0b8', hill1: '#5d8e52', hill2: '#7fb062', landmarkName: '구량천 청정 수박 조형물', landmarkKind: 'watermelon' },
    sangjeon:   { bgType: 'lake',     skyTint: '#cde7ff', hill1: '#4e7d94', hill2: '#6aa3b5', landmarkName: '금강 호반 등대',         landmarkKind: 'lighthouse' },
    ancheon:    { bgType: 'sunset',   skyTint: '#ffc694', hill1: '#59587a', hill2: '#7a728c', landmarkName: '골든 리저브 아치',       landmarkKind: 'gold_arch' }
  };

  // 시그니처 연구 ★1~★10 계단식 비용 배율 (시간당 100만G 경제 규모 & 원두 도매장 밸런스에 맞춘 곡선)
  const SIGNATURE_BEAN_CURVE = [1.0, 1.5, 2.2, 3.1, 4.3, 5.9, 8.2, 11.4, 15.8, 21.5];
  const SIGNATURE_GOLD_CURVE = [1.0, 1.8, 3.0, 4.8, 7.5, 11.5, 17.5, 26.0, 38.0, 56.0];

  // 11개 읍·면 프랜차이즈 분당 로열티 정밀 밸런싱:
  // - 현재 완공 스펙(11지점 완공 + 분위기 Lv.6 + 실내바 + 단골 + 시그니처 ★1):
  //   · 보급 OFF: 2호점 +624G/분 ~ 11호점 +1,612G/분 (전체 11,210G/분 = 672,600G/시)
  //   · 보급 1.5x ON: 전체 16,815G/분 = 1,008,900G/시 (약 100만G/시 정밀 수렴!)
  // - 시그니처 ★110 올마스터 + 그랜드마스터 최종 상한:
  //   · 보급 OFF: 약 907,500G/시 / 보급 1.5x ON: 약 1,361,200G/시 (130만~150만G/시 구간 수렴!)
  const FRANCHISE_BRANCHES = [
    {
      id: 'jinan',
      order: 1,
      town: '진안읍',
      branchName: '진안읍 본점 (1호점)',
      landmark: '커피브루 본점 데크 · 로스터리 랩',
      isHeadquarters: true,
      openGold: 0,
      openBeans: 0,
      baseRoyaltyPerMin: 0,
      sig: {
        name: '고원 시그니처 블렌드',
        icon: '☕',
        baseBeans: 25,
        baseGold: 1500,
        branchRoyaltyPerLv: 0,
        globalEffectType: 'drinkPrice',
        globalEffectPerLv: 0.08,
        effectDesc: '본점 기본 음료 판매 단가 레벨당 +8% (★10 시 +80%)',
        formatEffect: (lv) => `본점 음료 단가 +${lv * 8}%`
      }
    },
    {
      id: 'maryeong',
      order: 2,
      town: '마령면',
      branchName: '마령 마이산점 (2호점)',
      landmark: '마이산 남부 탑사 입구',
      isHeadquarters: false,
      openGold: 6000,
      openBeans: 30,
      baseRoyaltyPerMin: 235,
      sig: {
        name: '마이산 홍삼 크림라떼',
        icon: '🍯',
        baseBeans: 28,
        baseGold: 2200,
        branchRoyaltyPerLv: 0.025,
        globalEffectType: 'globalRoyalty',
        globalEffectPerLv: 0.015,
        effectDesc: '마령점 로열티 +2.5%/Lv & 전 지점 로열티 +1.5%/Lv (합연산)',
        formatEffect: (lv) => `마령점 +${+(lv * 2.5).toFixed(1)}% · 전 지점 +${+(lv * 1.5).toFixed(1)}%`
      }
    },
    {
      id: 'bugwi',
      order: 3,
      town: '부귀면',
      branchName: '부귀 메타세쿼이아점 (3호점)',
      landmark: '모래재 메타세쿼이아 길',
      isHeadquarters: false,
      openGold: 14000,
      openBeans: 50,
      baseRoyaltyPerMin: 270,
      sig: {
        name: '메타세쿼이아 벚꽃 피치티',
        icon: '🌸',
        baseBeans: 31,
        baseGold: 2600,
        branchRoyaltyPerLv: 0.025,
        globalEffectType: 'vibe',
        globalEffectPerLv: 5,
        effectDesc: '부귀점 로열티 +2.5%/Lv & 매장 ✨분위기 +5/Lv',
        formatEffect: (lv) => `부귀점 +${+(lv * 2.5).toFixed(1)}% · ✨분위기 +${lv * 5}`
      }
    },
    {
      id: 'yongdam',
      order: 4,
      town: '용담면',
      branchName: '용담호 윤슬점 (4호점)',
      landmark: '용담호 드라이브 전망대',
      isHeadquarters: false,
      openGold: 28000,
      openBeans: 75,
      baseRoyaltyPerMin: 310,
      sig: {
        name: '용담호 윤슬 수제청 레몬에이드',
        icon: '🍋',
        baseBeans: 34,
        baseGold: 3000,
        branchRoyaltyPerLv: 0.025,
        globalEffectType: 'speed',
        globalEffectPerLv: 0.02,
        effectDesc: '용담점 로열티 +2.5%/Lv & 본점 손님 회전 속도 +2%/Lv',
        formatEffect: (lv) => `용담점 +${+(lv * 2.5).toFixed(1)}% · 회전 속도 +${lv * 2}%`
      }
    },
    {
      id: 'jucheon',
      order: 5,
      town: '주천면',
      branchName: '주천 운일암점 (5호점)',
      landmark: '운일암 반일암 계곡',
      isHeadquarters: false,
      openGold: 52000,
      openBeans: 110,
      baseRoyaltyPerMin: 355,
      sig: {
        name: '운일암 계곡 생수박 주스',
        icon: '🍉',
        baseBeans: 37,
        baseGold: 3500,
        branchRoyaltyPerLv: 0.025,
        globalEffectType: 'truckGold',
        globalEffectPerLv: 0.04,
        effectDesc: '주천점 로열티 +2.5%/Lv & 커피부릉 출동 골드 +4%/Lv',
        formatEffect: (lv) => `주천점 +${+(lv * 2.5).toFixed(1)}% · 커피부릉 +${lv * 4}%`
      }
    },
    {
      id: 'jeongcheon',
      order: 6,
      town: '정천면',
      branchName: '정천 학동숲점 (6호점)',
      landmark: '학동 생태 숲속 산책로',
      isHeadquarters: false,
      openGold: 90000,
      openBeans: 150,
      baseRoyaltyPerMin: 405,
      sig: {
        name: '학동 숲속 고원 콜드브루',
        icon: '🧊',
        baseBeans: 40,
        baseGold: 4000,
        branchRoyaltyPerLv: 0.025,
        globalEffectType: 'puzzleBeans',
        globalEffectPerLv: 0.02,
        effectDesc: '정천점 로열티 +2.5%/Lv & 사천성 클리어 원두 +2%/Lv',
        formatEffect: (lv) => `정천점 +${+(lv * 2.5).toFixed(1)}% · 사천성 원두 +${lv * 2}%`
      }
    },
    {
      id: 'seongsu',
      order: 7,
      town: '성수면',
      branchName: '성수 외궁점 (7호점)',
      landmark: '성수산 왕의 숲 외궁길',
      isHeadquarters: false,
      openGold: 145000,
      openBeans: 200,
      baseRoyaltyPerMin: 450,
      sig: {
        name: '외궁 고소한 흑임자 슈페너',
        icon: '🌾',
        baseBeans: 43,
        baseGold: 4600,
        branchRoyaltyPerLv: 0.025,
        globalEffectType: 'globalRoyalty',
        globalEffectPerLv: 0.02,
        effectDesc: '성수점 로열티 +2.5%/Lv & 전 지점 로열티 +2%/Lv (합연산)',
        formatEffect: (lv) => `성수점 +${+(lv * 2.5).toFixed(1)}% · 전 지점 +${lv * 2}%`
      }
    },
    {
      id: 'baegun',
      order: 8,
      town: '백운면',
      branchName: '백운 데미샘점 (8호점)',
      landmark: '섬진강 발원지 데미샘 자연휴양림',
      isHeadquarters: false,
      openGold: 220000,
      openBeans: 260,
      baseRoyaltyPerMin: 490,
      sig: {
        name: '데미샘 애플 캐모마일 티',
        icon: '🍎',
        baseBeans: 46,
        baseGold: 5200,
        branchRoyaltyPerLv: 0.025,
        globalEffectType: 'vibe',
        globalEffectPerLv: 10,
        effectDesc: '백운점 로열티 +2.5%/Lv & 매장 ✨분위기 +10/Lv',
        formatEffect: (lv) => `백운점 +${+(lv * 2.5).toFixed(1)}% · ✨분위기 +${lv * 10}`
      }
    },
    {
      id: 'donghyang',
      order: 9,
      town: '동향면',
      branchName: '동향 구량천점 (9호점)',
      landmark: '구량천 수박·청정 계곡길',
      isHeadquarters: false,
      openGold: 320000,
      openBeans: 330,
      baseRoyaltyPerMin: 530,
      sig: {
        name: '구량천 진한 수제 핫초코',
        icon: '🍫',
        baseBeans: 49,
        baseGold: 5800,
        branchRoyaltyPerLv: 0.025,
        globalEffectType: 'brunchChance',
        globalEffectPerLv: 0.02,
        effectDesc: '동향점 로열티 +2.5%/Lv & 실내 브런치 세트 확률 +2%/Lv',
        formatEffect: (lv) => `동향점 +${+(lv * 2.5).toFixed(1)}% · 브런치 2배 +${lv * 2}%`
      }
    },
    {
      id: 'sangjeon',
      order: 10,
      town: '상전면',
      branchName: '상전 호반점 (10호점)',
      landmark: '금강 상류 호반 드라이브',
      isHeadquarters: false,
      openGold: 450000,
      openBeans: 410,
      baseRoyaltyPerMin: 570,
      sig: {
        name: '호반 수제 샌드위치 케이터링 박스',
        icon: '🥪',
        baseBeans: 52,
        baseGold: 6500,
        branchRoyaltyPerLv: 0.025,
        globalEffectType: 'truckGold',
        globalEffectPerLv: 0.06,
        effectDesc: '상전점 로열티 +2.5%/Lv & 커피부릉 출동 골드 +6%/Lv',
        formatEffect: (lv) => `상전점 +${+(lv * 2.5).toFixed(1)}% · 커피부릉 +${lv * 6}%`
      }
    },
    {
      id: 'ancheon',
      order: 11,
      town: '안천면',
      branchName: '안천 리저브점 (11호점)',
      landmark: '용담댐 최상류 진안고원 리저브',
      isHeadquarters: false,
      openGold: 620000,
      openBeans: 500,
      baseRoyaltyPerMin: 605,
      sig: {
        name: '진안고원 골든 리저브 드립',
        icon: '👑',
        baseBeans: 56,
        baseGold: 7200,
        branchRoyaltyPerLv: 0.035,
        globalEffectType: 'globalRoyalty',
        globalEffectPerLv: 0.025,
        effectDesc: '안천점 로열티 +3.5%/Lv & 전 지점 로열티 +2.5%/Lv (합연산)',
        formatEffect: (lv) => `안천점 +${+(lv * 3.5).toFixed(1)}% · 전 지점 +${+(lv * 2.5).toFixed(1)}%`
      }
    }
  ];

  const FRANCHISE_BRANCH_MAP = Object.fromEntries(FRANCHISE_BRANCHES.map((b) => [b.id, b]));

  function getFranchiseUpgradeCost(branchId, nextTier) {
    const br = FRANCHISE_BRANCH_MAP[branchId];
    const tSpec = FRANCHISE_TIERS[Math.max(0, Math.min(FRANCHISE_TIERS.length - 1, nextTier - 1))];
    if (!br || !tSpec || br.isHeadquarters) return { goldCost: 0, beanCost: 0 };
    return {
      goldCost: Math.round(br.openGold * tSpec.costMult),
      beanCost: Math.round(br.openBeans * (1 + (nextTier - 1) * 0.72))
    };
  }

  // 지점 고정 서브 슬롯(terrace/pickup/landmark/manager) 비용 — 100만G/시 경제 규모에 맞춰 단계별 배분!
  function getFranchiseSlotCost(branchId, slotId, nextLv) {
    const br = FRANCHISE_BRANCH_MAP[branchId];
    if (!br || br.isHeadquarters) return { goldCost: 0, beanCost: 0 };
    if (slotId === 'building') return getFranchiseUpgradeCost(branchId, nextLv);

    const slotScaleMap = {
      terrace:  { g: [0.40, 0.95, 2.05], b: [0.38, 0.80, 1.45] },
      pickup:   { g: [0.45, 1.08, 2.30], b: [0.40, 0.85, 1.55] },
      landmark: { g: [0.52, 1.22, 2.60], b: [0.45, 0.95, 1.70] },
      manager:  { g: [0, 0.36, 0.85, 1.75, 3.15], b: [0, 0.32, 0.70, 1.25, 2.05] }
    };
    const curve = slotScaleMap[slotId];
    if (!curve) return { goldCost: 0, beanCost: 0 };
    const idx = Math.max(0, Math.min(curve.g.length - 1, nextLv - 1));
    return {
      goldCost: Math.max(500, Math.round(br.openGold * curve.g[idx])),
      beanCost: Math.max(10, Math.round(br.openBeans * curve.b[idx]))
    };
  }

  function getSignatureResearchCost(branchId, nextLv) {
    const br = FRANCHISE_BRANCH_MAP[branchId];
    if (!br || nextLv < 1 || nextLv > 10) return { beanCost: 0, goldCost: 0 };
    const idx = nextLv - 1;
    return {
      beanCost: Math.round(br.sig.baseBeans * SIGNATURE_BEAN_CURVE[idx]),
      goldCost: Math.round(br.sig.baseGold * SIGNATURE_GOLD_CURVE[idx])
    };
  }

  // 상단 가이드 퀘스트 (어르신·아이도 단계별로 따라갈 수 있게 안내)
  const QUEST_LIST = [
    {
      id: 'q1_puzzle1',
      title: '사천성 1단계 클리어하기',
      hint: '하단 [사천성 퍼즐] 탭에서 1단계를 1판 완료해 원두와 골드를 모아보세요.',
      rewardBeans: 20,
      rewardGold: 100,
      check: (st) => st.clearedStages >= 1
    },
    {
      id: 'q2_build1',
      title: '1차 미니 브루 컨테이너 세우기',
      hint: '매장 상단 [🏗️ 건축] 버튼을 눌러 첫 컨테이너를 데크에 올려보세요!',
      rewardBeans: 25,
      rewardGold: 150,
      check: (st) => st.buildingStage >= 1
    },
    {
      id: 'q3_roast',
      title: '원두로 메뉴 재고 준비하기',
      hint: '[☕ 메뉴] 버튼에서 아메리카노 재고를 로스팅해 판매 단가 2배를 경험하세요.',
      rewardBeans: 25,
      rewardGold: 180,
      check: (st) => st.totalRoasts >= 1
    },
    {
      id: 'q4_place_furn',
      title: '데크에 가구·소품 1개 배치하기',
      hint: '[🪑 꾸미기] 버튼으로 화분이나 입간판을 구매해 14×14 데크에 직접 놓아보세요.',
      rewardBeans: 35,
      rewardGold: 220,
      check: (st) => st.placedFurniture.length >= 1
    },
    {
      id: 'q5_build2',
      title: '2차 시그니처 옐로우 컨테이너 증축',
      hint: 'BREWCOFFEE Lab 간판이 달린 노란 메인 컨테이너와 좌측 테라스를 열어보세요!',
      rewardBeans: 50,
      rewardGold: 400,
      check: (st) => st.buildingStage >= 2
    },
    {
      id: 'q6_parasol',
      title: '노란 파라솔 테이블 세트 배치하기',
      hint: '좌측 야외 테라스존에 [노란 파라솔 테이블 세트]를 배치해 야외 손님을 맞으세요.',
      rewardBeans: 55,
      rewardGold: 450,
      check: (st) => st.placedFurniture.some((p) => p.itemId === 'yellow_parasol')
    },
    {
      id: 'q7_build3',
      title: '3차 우측 블랙 통유리 홀 신축하기',
      hint: '브런치·샐러드존과 실내 홀 좌석이 열리는 3차 신축에 도전해 보세요!',
      rewardBeans: 80,
      rewardGold: 700,
      check: (st) => st.buildingStage >= 3
    },
    {
      id: 'q8_build4',
      title: '최종 플래그십 & 커피부릉 기지 완공',
      hint: '힙망이 포토존과 도로변 커피부릉 케이터링 트럭까지 최종 완공하세요!',
      rewardBeans: 120,
      rewardGold: 1200,
      check: (st) => st.buildingStage >= 4
    },
    {
      id: 'q9_stage10',
      title: '사천성 10단계 돌파 & 무한 모드 개방',
      hint: '10단계를 클리어해 진안고원 무한 모드를 열어보세요!',
      rewardBeans: 150,
      rewardGold: 1500,
      check: (st) => st.endlessUnlocked
    }
  ];

  const CAFE_LEVELS = [
    { level: 1, title: 'Lv.1 데크 스타터', minScore: 0 },
    { level: 2, title: 'Lv.2 진안읍 루키 카페', minScore: 70 },
    { level: 3, title: 'Lv.3 마이산 테라스 명소', minScore: 180 },
    { level: 4, title: 'Lv.4 용담호 브런치 카페', minScore: 340 },
    { level: 5, title: 'Lv.5 BREWCOFFEE 플래그십', minScore: 560 },
    { level: 6, title: 'Lv.6 진안고원 전설의 카페', minScore: 820 },
    { level: 7, title: 'Lv.7 마이산 바람길 카페', minScore: 1000 },
    { level: 8, title: 'Lv.8 정천 곶감 다락방', minScore: 1400 },
    { level: 9, title: 'Lv.9 용담호 물빛 라운지', minScore: 1900 },
    { level: 10, title: 'Lv.10 주천 표고 숲정원', minScore: 2600 },
    { level: 11, title: 'Lv.11 성수 막걸리 골목', minScore: 3500 },
    { level: 12, title: 'Lv.12 백운 노을 마당', minScore: 4800 },
    { level: 13, title: 'Lv.13 안천 포도밭 테라스', minScore: 6500 },
    { level: 14, title: 'Lv.14 운일암 바위정원', minScore: 9000 },
    { level: 15, title: 'Lv.15 진안고원 커피왕좌', minScore: 13000 }
  ];

  const CAFE_LEVEL_REWARDS = {
    7: { gold: 3000, label: '🪙 골드 +3,000G' },
    8: { beans: 40, label: '🫘 원두 +40개' },
    9: { freePullTickets: 1, label: '🎟️ 무료 가챠권 +1장' },
    10: { gold: 10000, label: '🪙 골드 +10,000G' },
    11: { freePullTickets: 1, label: '🎟️ 무료 가챠권 +1장' },
    12: { beans: 200, label: '🫘 원두 +200개' },
    13: { gold: 40000, label: '🪙 골드 +40,000G' },
    14: { freePullTickets: 2, label: '🎟️ 무료 가챠권 +2장' },
    15: { gold: 100000, titleBadge: '👑커피왕', label: '👑 칭호 [진안고원 커피왕] + 🪙 골드 +100,000G' }
  };

  function getStageSpec(stageNum) {
    if (stageNum <= GAME_CONFIG.basicStageCount) {
      const idx = Math.max(0, Math.min(stageNum - 1, STAGE_PRESETS.length - 1));
      return { ...STAGE_PRESETS[idx], stage: stageNum, isEndless: false };
    }
    const step = stageNum - GAME_CONFIG.basicStageCount;
    // 초반(Stage 5)부터 이미 6×8 표준 보드이므로 무한 모드(11단계~)도 6×8로 매끄럽게 이어짐
    const endlessRows = GAME_CONFIG.endlessRows;
    const endlessTypes = Math.min(GAME_CONFIG.endlessMaxTileTypes, TILE_THEMES.length, 10 + step);
    const endlessTime = Math.max(GAME_CONFIG.endlessMinTimeSec, 124 - step * GAME_CONFIG.endlessTimeDropPerStage);
    const endlessCombo = Math.max(GAME_CONFIG.endlessComboWindowMs, 4600 - step * 150);
    return {
      stage: stageNum,
      name: `진안고원 무한 챌린지 #${step}`,
      cols: GAME_CONFIG.endlessCols,
      rows: endlessRows,
      tileTypes: endlessTypes,
      timeLimitSec: endlessTime,
      comboWindowMs: endlessCombo,
      rewardMultiplier: Math.round((GAME_CONFIG.endlessBaseMultiplier + step * GAME_CONFIG.endlessMultiplierStep) * 100) / 100,
      isEndless: true
    };
  }

  // 스테이지별 사천성 보드 기믹 결정
  // 1~6 & 10단계: 기본 보드(튜토리얼) / 7·8·9단계: 3대 기믹 각 1회 가볍게 맛보기 / 11단계~: 무한 순환
  function getStageGimmick(stageNum) {
    const s = Math.max(1, Number(stageNum) || 1);
    if (s <= 6) {
      return { type: 'normal', badge: '🌱 튜토리얼 기본 보드', desc: '초보자·어린이 적응용 기본 사천성 보드' };
    }
    if (s === 7) {
      return { type: 'gravity_down', badge: '⬇️ 아래 중력 체험', desc: '타일이 터지면 위쪽 타일이 아래로 툭! 내려앉아요' };
    }
    if (s === 8) {
      return { type: 'gravity_left', badge: '⬅️ 왼쪽 밀착 체험', desc: '타일이 터지면 오른쪽 타일이 왼쪽으로 밀착돼요' };
    }
    if (s === 9) {
      return { type: 'ice', badge: '❄️ 얼음 해동 체험', desc: '얼음 1쌍만 등장! 주변 타일을 맞추면 쨍그랑 녹아요' };
    }
    if (s === 10) {
      return { type: 'normal', badge: '🎓 튜토리얼 졸업전', desc: '6×6 기본 보드로 튜토리얼을 멋지게 졸업해 봐요!' };
    }
    if (s % 3 === 1) {
      return { type: 'gravity_down', badge: '⬇️ 아래로 중력 밀림', desc: '타일이 터지면 위쪽 타일이 아래로 툭! 내려앉아요' };
    }
    if (s % 3 === 2) {
      return { type: 'gravity_left', badge: '⬅️ 왼쪽으로 밀착', desc: '타일이 터지면 오른쪽 타일이 왼쪽으로 밀착돼요' };
    }
    return { type: 'ice', badge: '❄️ 얼음 해동', desc: '주변 타일을 맞추면 얼음이 쨍그랑 녹아 선택 가능해져요' };
  }

  // 음료/특산 계열 타일 ID (일일 미션 판별용)
  const DRINK_TILE_IDS = ['americano', 'latte', 'lemon_ade', 'hongsam', 'omija', 'hipmangi'];

  // 한국 표준시(KST) 기준 오늘 날짜 문자열 YYYY-MM-DD 반환 (매일 자정 자동 초기화)
  function getKstDateKey(nowMs = Date.now()) {
    const kst = new Date(nowMs + 9 * 60 * 60 * 1000);
    const y = kst.getUTCFullYear();
    const m = String(kst.getUTCMonth() + 1).padStart(2, '0');
    const d = String(kst.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getKstMonthKey(nowMs = Date.now()) {
    const kst = new Date(nowMs + 9 * 60 * 60 * 1000);
    return kst.getUTCFullYear() + '-' + String(kst.getUTCMonth() + 1).padStart(2, '0');
  }

  // 이번 달 남은 일수(D-Day) 계산: KST 기준
  function getKstMonthDayInfo(nowMs = Date.now()) {
    const kst = new Date(nowMs + 9 * 60 * 60 * 1000);
    const y = kst.getUTCFullYear();
    const m = kst.getUTCMonth();
    const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const day = kst.getUTCDate();
    return { monthKey: getKstMonthKey(nowMs), day, lastDay, remainDays: lastDay - day };
  }

  const MONTHLY_EVENT_CONFIG = {
    title: '월간 커피부릉이 간다!',
    subtitle: '매달 1등에게 커피브루 커피트럭이 직접 찾아갑니다',
    resetNote: '매월 1일 00:00(KST) 초기화 · 하루 최고 기록 1회만 반영',
    dailyCapPerDay: 10000,
    monthlyScoreCap: 400000,
    boardSize: 10,
    cooldownMonths: 2,
    honorTitle: '🚚 명예 감독관',
    rules: [
      '진안군 관내(1읍 10면) 1위: 커피부릉 커피트럭이 희망 출장지로 직접 방문합니다.',
      '타지역 1위: 고향사랑기부제 답례품 세트로 대체 증정합니다.',
      '월간 우승자는 2개월간 명예 감독관이 되며, 그 기간에는 순위 대상에서 제외됩니다.',
      '점수는 하루 최고 기록 1회만 반영됩니다. 몰아치기보다 매일 조금씩이 이깁니다.',
      '11개 읍·면 대표(각 면 1위)에게는 별도 답례품과 칭호가 지급됩니다.'
    ],
    disclaimer: '희망 출장지와 사연은 이벤트 운영 목적으로만 사용하며, 우승자 발표 시에만 공개됩니다. 참가 시 수집·이용에 동의한 것으로 봅니다.',
    scoreHelp: [
      '한 판 점수 = 400 + (스테이지 x 160, 최대 10단계) + 남은 시간 x 4(오픈런만) + 콤보 x 60(최대 20콤보)',
      '주간 순위 = 이번 주 최고 한 판 점수 (최대 10,000)',
      '월간 순위 = 날마다 최고 한 판만 인정하고 한 달 동안 그 점수를 더합니다 (하루 최대 10,000, 월 최대 400,000)',
      '예시: 12/7에 2,340점, 12/8에 1,980점, 12/9에 2,100점이면 월간 누적은 6,420점입니다.'
    ]
  };

  const COFFEE_VROOM_DISPATCH_LOGS = [
    {
      id: 'dispatch-2026-11-jinan',
      monthKey: '2026-11',
      title: '11월 우승자 · 진안읍 중앙로',
      place: '진안읍 중앙로 상가 앞',
      dateText: '2026-11-08 오후 2시',
      winnerNickname: '고원의바리스타',
      body: '첫 출동이었습니다. 90잔을 준비했고 2시간 만에 모두 나갔습니다. 현장에서 게임 닉네임을 말씀해 주신 손님들이 가장 반가웠습니다.',
      photos: [
        { src: 'assets/dispatch/2026-11-jinan-01.jpg', alt: '진안읍 중앙로 출동 현장' }
      ]
    }
  ];

  // KST 매일 밤 12시(00:00:00) 단가 초기화까지 남은 시간 HH:MM:SS 반환
  function getKstMidnightCountdown(nowMs = Date.now()) {
    const safeNow = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const kstMs = safeNow + 9 * 60 * 60 * 1000;
    const elapsedTodayMs = ((kstMs % dayMs) + dayMs) % dayMs;
    const remainMs = Math.max(1000, dayMs - elapsedTodayMs);
    const totalSec = Math.ceil(remainMs / 1000);
    const hh = String(Math.floor(totalSec / 3600)).padStart(2, '0');
    const mm = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
    const ss = String(totalSec % 60).padStart(2, '0');
    return { remainMs, totalSec, text: `${hh}:${mm}:${ss}` };
  }

  // 일일 복리 할증형 진안고원 원두 도매 경매장 밸런스 상수 & 가격 계산 공식 (1포대 +25개 · 1.65배 무상한 복리)
  const BEAN_MARKET_CONFIG = {
    beansPerPack: 25,
    bulkPackCount: 5,
    megaPackCount: 10,
    confirmGoldThreshold: 1000000,
    stepPrices: [5000, 12000, 25000, 50000, 100000], // 1~5회차 단가 (합산 192,000G -> 125개)
    compoundBaseOrder: 5,
    compoundBaseGold: 100000,
    compoundFactor: 1.65 // 6회차 이상: Math.round((100000 * 1.65^(n-5)) / 1000) * 1000 (상한 없음)
  };

  // n번째 포대(1부터 시작, n = beanMarketCount + 1)의 1포대(+25원두) 단가 계산 (상한선 없음)
  function getSingleBeanPackCost(orderNum = 1) {
    const c = BEAN_MARKET_CONFIG;
    const n = Math.max(1, Math.floor(Number(orderNum) || 1));
    if (n <= c.stepPrices.length) {
      return c.stepPrices[n - 1];
    }
    return Math.round((c.compoundBaseGold * Math.pow(c.compoundFactor, n - c.compoundBaseOrder)) / 1000) * 1000;
  }

  // 묶음 일괄 구매 합산 가격: currentCount + 1회차 ~ currentCount + packs회차까지 개별 단가 정확 합산
  function getBulkBeanCost(currentCount = 0, packs = 5) {
    const base = Math.max(0, Math.floor(Number(currentCount) || 0));
    const totalPacks = Math.max(1, Math.floor(Number(packs) || 1));
    let sum = 0;
    for (let i = 1; i <= totalPacks; i++) {
      sum += getSingleBeanPackCost(base + i);
    }
    return sum;
  }

  // 100만G 이상 한국식 금액 단위 포맷 (예: 1,078,000 -> "107.8만G", 12,230,000 -> "1,223만G", 150,000,000 -> "1억 5,000만G")
  function formatKoreanGold(goldAmount) {
    const g = Math.max(0, Math.round(Number(goldAmount) || 0));
    if (g < 1000000) {
      return `${g.toLocaleString()}G`;
    }
    if (g >= 100000000) {
      const eok = Math.floor(g / 100000000);
      const remMan = Math.round((g % 100000000) / 10000);
      if (remMan >= 10000) {
        return `${(eok + 1).toLocaleString()}억G`;
      }
      return remMan > 0
        ? `${eok.toLocaleString()}억 ${remMan.toLocaleString()}만G`
        : `${eok.toLocaleString()}억G`;
    }
    const man = g / 10000;
    if (man >= 1000) {
      return `${Math.round(man).toLocaleString()}만G`;
    }
    const rounded1 = Math.round(man * 10) / 10;
    return Number.isInteger(rounded1)
      ? `${rounded1.toLocaleString()}만G`
      : `${rounded1.toFixed(1)}만G`;
  }

  // 날짜별 일일 바리스타 미션 3종 생성
  function createDailyMissionsForDate(dateKey) {
    const dayNum = Number(String(dateKey || '2026-01-01').replace(/-/g, '')) || 1;
    const thirdMission =
      dayNum % 2 === 0
        ? {
            id: 'dm_fever_2',
            title: '🔥 피버 타임 2회 발동시키기',
            metric: 'fever_trigger',
            target: 2,
            progress: 0,
            claimed: false,
            reward: { type: 'hint_ticket', amount: 2, label: '💡 사천성 힌트 +2권' }
          }
        : {
            id: 'dm_golden_3',
            title: '👑 황금 타일 3쌍 획득하기',
            metric: 'golden_match',
            target: 3,
            progress: 0,
            claimed: false,
            reward: { type: 'hint_ticket', amount: 2, label: '💡 사천성 힌트 +2권' }
          };

    return [
      {
        id: 'dm_clear_3',
        title: '🧩 사천성 퍼즐 3판 클리어하기',
        metric: 'stage_clear',
        target: 3,
        progress: 0,
        claimed: false,
        reward: { type: 'beans', amount: 100, label: '🫘 원두 100개' }
      },
      {
        id: 'dm_drink_20',
        title: '☕ 커피·음료 타일 20쌍 맞추기',
        metric: 'drink_match',
        target: 20,
        progress: 0,
        claimed: false,
        reward: { type: 'gold', amount: 1000, label: '🪙 1,000G' }
      },
      thirdMission
    ];
  }

  // 진안군 11개 읍·면 행정구역 목록 (읍·면 대항전 및 11개 지점 기준)
  const JINAN_REGIONS = [
    '진안읍',
    '용담면',
    '안천면',
    '동향면',
    '상전면',
    '백운면',
    '성수면',
    '마령면',
    '부귀면',
    '정천면',
    '주천면'
  ];

  // 유저 프로필·출장지 선택용 소속 목록 (진안군 11개 읍·면 + 관외 방문객용 '진안 방문객')
  const PROFILE_REGIONS = [...JINAN_REGIONS, '진안 방문객'];

  // 7일 출석부 보상 (사천성 1판 클리어 시 오늘의 도장 · 1일 1회 · 7일 차 완주 시 아메리카노 대왕사이즈 무료 쿠폰)
  const ATTENDANCE_REWARDS = [
    { day: 1, ico: '🫘', label: '원두 300개', beans: 300 },
    { day: 2, ico: '🪙', label: '골드 30,000G', gold: 30000 },
    { day: 3, ico: '💡', label: '힌트 +2회권', hintTickets: 2 },
    { day: 4, ico: '🫘', label: '원두 500개', beans: 500 },
    { day: 5, ico: '🎟️', label: '무료 뽑기권 1장', freePullTickets: 1 },
    { day: 6, ico: '🪙', label: '골드 80,000G + 패 섞기 +2회권', gold: 80000, shuffleTickets: 2 },
    { day: 7, ico: '☕', label: '아메리카노 대왕사이즈 무료 쿠폰', coupon: 'MEGA_AMERICANO', special: true }
  ];

  // 쿠폰 사용 QR (?qr=use_coupon&store=...) 인증 매장명
  const COUPON_STORE_NAMES = {
    brewlab: '커피브루 브루랩',
    coffeebrew: '커피브루 진안 본점',
    default: '커피브루 진안 매장'
  };

  global.CBConfig = {
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    GAME_CONFIG,
    ASSET_PATHS,
    TILE_THEMES,
    TILE_MAP,
    STAGE_PRESETS,
    BUILDING_STAGES,
    DECK_ZONES,
    FURNITURE_CATALOG,
    FURNITURE_MAP,
    DECK_THEME_SYNERGIES,
    DECK_DIVERSITY_TIERS,
    REGULAR_AFFINITY_THRESHOLDS,
    REGULAR_GUEST_CATALOG,
    REGULAR_GUEST_MAP,
    URGENT_CATERING_CONFIG,
    URGENT_CATERING_ORDERS,
    URGENT_CATERING_MAP,
    CATERING_MILESTONES,
    WEEKLY_GACHA_POOL,
    COMMON_GACHA_POOL,
    SPECIAL_ITEMS_LIST,
    SPECIAL_MAP,
    ALL_FURNITURE_MAP,
    getCurrentWeekIndex,
    getKstWeekKey,
    getWeeklyPickupInfo,
    getStageGimmick,
    DRINK_TILE_IDS,
    getKstDateKey,
    getKstMidnightCountdown,
    BEAN_MARKET_CONFIG,
    getSingleBeanPackCost,
    getBulkBeanCost,
    formatKoreanGold,
    createDailyMissionsForDate,
    JINAN_REGIONS,
    PROFILE_REGIONS,
    ATTENDANCE_REWARDS,
    COUPON_STORE_NAMES,
    MENU_CATALOG,
    MENU_MAP,
    INTERIOR_EQUIPMENTS,
    INTERIOR_EQUIPMENT_MAP,
    SECOND_FLOOR_MASTER_VIBE_BONUS,
    FLOOR2_EQUIPMENTS,
    FLOOR2_EQUIPMENT_MAP,
    SECOND_FLOOR_ITEMS,
    SECOND_FLOOR_ITEM_MAP,
    TERRACE_FLOOR_THEMES,
    TERRACE_FLOOR_THEME_MAP,
    TERRACE_RAILING_THEMES,
    TERRACE_RAILING_THEME_MAP,
    TERRACE_DECORS,
    TERRACE_DECOR_MAP,
    FRANCHISE_TIERS,
    FRANCHISE_SLOT_DEFS,
    FRANCHISE_THEMES,
    FRANCHISE_BRANCHES,
    FRANCHISE_BRANCH_MAP,
    getFranchiseUpgradeCost,
    getFranchiseSlotCost,
    getSignatureResearchCost,
    MASTER_SPECIAL_ITEMS,
    MASTER_ACHIEVEMENTS,
    getHonorDonationCost,
    QUEST_LIST,
    CAFE_LEVELS,
    CAFE_LEVEL_REWARDS,
    getKstMonthKey,
    getKstMonthDayInfo,
    MONTHLY_EVENT_CONFIG,
    COFFEE_VROOM_DISPATCH_LOGS,
    JINAN_ENCYCLOPEDIA,
    JINAN_ENCYCLOPEDIA_MAP,
    getStageSpec
  };
})(window);
