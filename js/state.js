// ============================================================================
// js/state.js — localStorage 자동 저장/불러오기 및 게임 상태·지표 관리
// 저장 키: coffeebrew_tycoon_v1
// ============================================================================

(function (global) {
  'use strict';

  const CBConfig = global.CBConfig;
  const {
    GAME_CONFIG,
    ASSET_PATHS,
    BUILDING_STAGES,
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
    SPECIAL_MAP,
    ALL_FURNITURE_MAP,
    getCurrentWeekIndex,
    getKstWeekKey,
    getWeeklyPickupInfo,
    getKstDateKey,
    getKstMidnightCountdown,
    BEAN_MARKET_CONFIG,
    getSingleBeanPackCost,
    getBulkBeanCost,
    createDailyMissionsForDate,
    JINAN_REGIONS,
    PROFILE_REGIONS,
    ATTENDANCE_REWARDS,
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
    FRANCHISE_BRANCHES,
    FRANCHISE_BRANCH_MAP,
    getFranchiseUpgradeCost,
    getFranchiseSlotCost,
    getSignatureResearchCost,
    MASTER_SPECIAL_ITEMS,
    MASTER_ACHIEVEMENTS,
    getHonorDonationCost,
    CAFE_LEVELS,
    QUEST_LIST,
    DECK_ZONES
  } = global.CBConfig;

  const CAFE_LIKES_KEY = 'coffeebrew_cafe_likes_v1';

  // 무로그인 고유 식별자 생성 (crypto.randomUUID 우선, 미지원 환경 랜덤 문자열 폴백)
  function generatePlayerId() {
    try {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
      }
    } catch {
      // fallback below
    }
    const rnd = () => Math.random().toString(16).slice(2, 10);
    return `cb-${Date.now().toString(36)}-${rnd()}-${rnd()}`;
  }

  function createDefaultState() {
    const menus = {};
    MENU_CATALOG.forEach((m) => {
      menus[m.id] = {
        unlocked: m.id === 'brew_americano',
        level: 1,
        stock: m.id === 'brew_americano' ? 4 : 0
      };
    });

    const fp = GAME_CONFIG.BUILDING_FOOTPRINTS;
    return {
      player_id: generatePlayerId(),
      beans: GAME_CONFIG.startingBeans,
      gold: GAME_CONFIG.startingGold,
      hearts: 0,
      buildingStage: 0, // 0 ~ 6 (7단계 건축)
      // 데크 부지 확장 단계 (1 ~ 5: 14x14 ~ 30x30)
      deckLevel: 1,
      // 본점 외부 데크 테두리 등불·알전구 조명 ON/OFF 상태 (기본 켜짐)
      deckLightsOn: true,
      // 후면 본채(노란 메인 컨테이너) 그리드 위치 (꾸미기 모드에서 자유 재배치 가능)
      buildingPositions: {
        main: { r: fp.main.defaultR, c: fp.main.defaultC }
      },
      // 데크 배치 가구: [{ uid, itemId, r, c }]
      placedFurniture: [],
      nextFurnUid: 1,
      menus,
      // 퍼즐 진행 및 기록
      currentStage: 1,
      highestStage: 1,
      clearedStages: 0,
      endlessUnlocked: false,
      puzzleMode: 'openRun', // 'relax' | 'openRun'
      bestCombo: 1,
      totalMatches: 0,
      totalGuestsServed: 0,
      totalRoasts: 0,
      // 연속 시간초과 실패 보정 (DDA)
      ddaStage: 1,
      ddaConsecutiveFails: 0,
      // 가이드 퀘스트 완료 기록
      claimedQuests: {},
      // Stage 4 커피부릉 60초 케이터링 파견 상태
      truckDispatched: false,
      truckReadyAt: 0,
      // 주간 한정 로테이션 럭키 캡슐 가챠 상태 (천장, 황금 스탬프, 보유 한정판 ★1~★5, 무료 뽑기권, 퍼즐 티켓, 주간 첫 10연차 특가)
      gachaState: {
        pityCount: 0,
        stamps: 0,
        totalPulls: 0,
        freePullTickets: 0,
        hintTickets: 0,
        shuffleTickets: 0,
        weeklySpecial10UsedWeek: '',
        ownedSpecials: {}
      },
      // R등급 ★5 만렙 중복 시 적립되는 스탬프 조각(5조각 = 황금 스탬프 +1 자동 전환) & 스탬프 명예 현판 강화 레벨
      gachaStampPiece: 0,
      gachaHonorPlaqueLv: 0,
      // KST 일일 골드 뽑기 상한·연속 할증 상태 (매일 00:00 KST 초기화)
      gachaDaily: {
        dateKey: getKstDateKey(),
        goldPulls: 0,
        tenBlocks: 0,
        ticketsEarned: 0
      },
      // 한국 표준시(KST) 매일 자정 갱신 일일 바리스타 미션 3종
      dailyMissions: {
        dateKey: getKstDateKey(),
        missions: createDailyMissionsForDate(getKstDateKey()),
        allClearClaimed: false
      },
      // 일일 할증형 진안고원 원두 도매 경매장 (매일 00:00 KST 단가 초기화)
      beanMarketDate: getKstDateKey(),
      beanMarketCount: 0,
      // 진안군 랭킹 프로필 & 주간 기록 (KST 월요일 00:00 week_key 자동 리셋)
      profile: {
        nickname: '',
        region: '진안읍',
        town: '진안읍',
        registered: false,
        isVerified: false,
        verifiedSource: '',
        verifiedAt: 0
      },
      weeklyRecord: {
        weekKey: getKstWeekKey(),
        weekIndex: getCurrentWeekIndex(),
        bestStage: 1,
        weeklyScore: 0,
        scoreMode: 'cumulative'
      },
      monthlyEvent: {
        monthKey: CBConfig.getKstMonthKey(),
        prevMonthKey: '',
        monthlyScore: 0,
        dailyBestDay: '',
        dailyBestScore: 0,
        serverScore: 0,
        pendingDelta: 0,
        isJinanLocal: null,
        dispatchPlace: '',
        dispatchNote: '',
        deliveryContact: '',
        claimedWinMonths: [],
        winnerCheckMonth: '',
        pendingWin: null
      },
      // 본점 내부 로스팅·바 5대 바리스타 설비 (Lv.0 미설치 -> Lv.1 ~ Lv.5)
      interiorEquipments: {
        roaster: 0,
        grinder: 0,
        machine: 0,
        brewing: 0,
        deli: 0
      },
      // 본점 [🏠 내부 바] 2층 루프탑 & 야외 테라스 전용 설비 10종 (1층 5종의 정확히 2배 · Lv.0 -> Lv.1~5, 총 50레벨)
      floor2Equipments: Object.fromEntries((FLOOR2_EQUIPMENTS || []).map((eq) => [eq.id, 0])),
      // 2층 야외 테라스 베이스 테마 스킨 (바닥재 4종 + 난간·조명 4종, 보유 시 영구 분위기 누적 + 자유 교체)
      terraceThemes: {
        ownedFloors: ['wood_basic'],
        activeFloor: 'wood_basic',
        ownedRailings: ['iron_basic'],
        activeRailing: 'iron_basic'
      },
      // 2층 야외 테라스 감성 꾸미기 오브젝트 10종 (보유 시 영구 분위기 합산 + 배치 ON/보관 OFF 토글)
      terraceDecors: {
        owned: {},
        placed: {}
      },
      // 하위 호환용 레거시 필드 보존
      secondFloorItems: {
        panorama_bar: 0,
        brunch_sofa: 0,
        siphon_lab: 0,
        rooftop_firepit: 0,
        tube_audio_neon: 0
      },
      secondFloorSeenUnlock: false,
      // Phase 2 & 3: 진안군 11개 읍·면 프랜차이즈 지점(5대 고정 슬롯) & 로컬 시그니처 마스터리 (★0~★10)
      franchises: Object.fromEntries(
        FRANCHISE_BRANCHES.map((b) => [
          b.id,
          {
            tier: b.isHeadquarters ? 1 : 0,
            terraceLv: 0,
            pickupLv: 0,
            landmarkLv: 0,
            managerLv: 1,
            signatureLv: 0
          }
        ])
      ),
      royaltyVault: {
        accruedGold: 0,
        lastTickAt: Date.now()
      },
      supplyBoostUntil: 0,
      // Phase 4: 마스터 명예 전당 업적 수령, 황금 플래그십 오라, 무한 명예 후원 레벨
      claimedMasterRewards: {},
      honorDonationLv: 0,
      goldenAuraEnabled: true,
      // 진안 특색 단골 손님 8종 도감(방문 기록·친밀도) 및 오픈런 클리어 이력
      regularGuests: {},
      openRunClears: 0,
      // 돌발 케이터링 & 긴급 커피차 납품 콜 (기존 커피부릉 쿨타임과 완전 독립)
      urgentOrder: null,
      urgentOrderNextAt: Date.now() + ((URGENT_CATERING_CONFIG && URGENT_CATERING_CONFIG.initialGraceMs) || 45000),
      cateringCount: 0,
      // 본점 오프라인 마감 정산 영수증 (최소 15분 ~ 최대 8시간, 기존 11개 지점 로열티와 완전 분리)
      lastActiveAt: Date.now(),
      pendingOfflineReceipt: null,
      // 이웃 카페 일일 하트(♥) 응원 상태 (KST 매일 00:00 초기화, 하루 최대 5회 / 카페당 1회)
      dailyCheer: {
        dateKey: getKstDateKey(),
        likedTargetsToday: [],
        allClearClaimed: false
      },
      // 주간 서버에서 이웃들에게 받은 하트 동기화 워터마크 (중복 가산 방지)
      syncedNeighborLikes: {
        weekKey: getKstWeekKey(),
        count: 0
      },
      // 실시간 라운지 말풍선 표시 설정 & 3초 로스팅 미니게임(쿨타임 2분 30초) & 깜짝 원두 터치 스팟(쿨타임 2분)
      chatBubbleEnabled: true,
      roastMiniNextAt: 0,
      roastBuffUntil: 0,
      surpriseSpotNextAt: 0,
      surpriseSpotActive: null,
      // 초보자 4단계 인터랙티브 튜토리얼 완료 여부 (기존 진행도가 있는 계정은 load()에서 자동 true 보호)
      tutorialCompleted: false,
      // 첫 3분 3단계 원클릭 가이드 진행도 (0: ①사천성 1판 / 1: ②원두 로스팅 / 2: ③본채 1단계 건축 / 99: 완료)
      onboardingStep: 0,
      // 전 세대 맞춤형 초반(Stage 1~5) 단계적 로비 오픈: Stage 5 클리어 시 전체 메뉴 해금 / Stage 3 클리어 첫 아바타·펫 선물 1회 지급
      lobbyUnlocked: false,
      earlyGiftClaimed: false,
      // 화면 흔들림·진동 효과 (어르신 시각 피로 배려용 ON/OFF)
      motionFx: true,
      // 서버 점수 검증용 증거 장부: 서버 반영 전까지 쌓인 클리어 수 / 실제 플레이 시간(초)
      scoreEvidence: { wkClears: 0, wkPlaySec: 0, moClears: 0, moPlaySec: 0 },
      // 7일 출석부 로컬 미러 (서버 gowon_attendance_claims 가 기준)
      attendance: { stampedDays: 0, lastClaimDate: '', clearedDate: '', cycleNo: 1, coupon: null },
      // 카페 레벨업 축하 감지 및 레벨별 1회성 보상 수령 기록 (레벨 자체는 분위기에서 파생)
      lastSeenCafeLevel: 1,
      claimedCafeLevelRewards: {},
      // 진안고원 명소·특산물 도감 (타일 매칭 누적 횟수 & 1회 발견 보상 수령 기록)
      tileMatchCounts: {},
      claimedJinanCards: {},
      // 나만의 아바타 꾸미기 클라우드 미러 스냅샷 (주 저장소는 localStorage 'gowon_avatar_state')
      avatarState: null,
      // 설정 & 오프라인 수익
      muted: false,
      bgmEnabled: true,
      bgmVolume: 0.55,
      lastSavedAt: Date.now()
    };
  }

  const BACKUP_STORAGE_KEY = `${GAME_CONFIG.storageKey}_bak`;
  let lastRecoveryStatus = null;
  let state = createDefaultState();

  function hydrateFromRaw(raw) {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Invalid save root object');
    }
    const def = createDefaultState();
      const maxDeckLv = GAME_CONFIG.DECK_EXPANSIONS.length;
      const migratedDeckLv = Math.max(1, Math.min(maxDeckLv, Number(parsed.deckLevel) || 1));
      const pPos = parsed.buildingPositions || {};
      const sanitizePos = (saved, fallback) => ({
        r: Number.isFinite(Number(saved && saved.r)) ? Number(saved.r) : fallback.r,
        c: Number.isFinite(Number(saved && saved.c)) ? Number(saved.c) : fallback.c
      });

      const pg = parsed.gachaState || {};
      const mergedGacha = {
        pityCount: Math.max(0, Number(pg.pityCount) || 0),
        stamps: Math.max(0, Number(pg.stamps) || 0),
        totalPulls: Math.max(0, Number(pg.totalPulls) || 0),
        freePullTickets: Math.max(0, Number(pg.freePullTickets) || 0),
        hintTickets: Math.max(0, Number(pg.hintTickets) || 0),
        shuffleTickets: Math.max(0, Number(pg.shuffleTickets) || 0),
        weeklySpecial10UsedWeek: typeof pg.weeklySpecial10UsedWeek === 'string' ? pg.weeklySpecial10UsedWeek : '',
        ownedSpecials: pg.ownedSpecials && typeof pg.ownedSpecials === 'object' ? { ...pg.ownedSpecials } : {}
      };

      const rawStampPiece = Math.max(0, Math.floor(Number(parsed.gachaStampPiece) || 0));
      const pieceCarryStamps = Math.floor(rawStampPiece / 5);
      const mergedStampPiece = rawStampPiece % 5;
      if (pieceCarryStamps > 0) {
        mergedGacha.stamps += pieceCarryStamps;
      }
      const mergedGachaHonorPlaqueLv = Math.max(0, Math.min(9999, Math.floor(Number(parsed.gachaHonorPlaqueLv) || 0)));

      const pme = parsed.monthlyEvent || {};
      const mergedMonthly = {
        monthKey: typeof pme.monthKey === 'string' && pme.monthKey ? pme.monthKey : def.monthlyEvent.monthKey,
        prevMonthKey: typeof pme.prevMonthKey === 'string' ? pme.prevMonthKey : '',
        monthlyScore: Math.max(0, Math.floor(Number(pme.monthlyScore) || 0)),
        dailyBestDay: typeof pme.dailyBestDay === 'string' ? pme.dailyBestDay : '',
        dailyBestScore: Math.max(0, Math.floor(Number(pme.dailyBestScore) || 0)),
        serverScore: Math.max(0, Math.floor(Number(pme.serverScore) || 0)),
        pendingDelta: Math.max(0, Math.floor(Number(pme.pendingDelta) || 0)),
        isJinanLocal: typeof pme.isJinanLocal === 'boolean' ? pme.isJinanLocal : null,
        dispatchPlace: String(pme.dispatchPlace || '').slice(0, 25),
        dispatchNote: String(pme.dispatchNote || '').slice(0, 35),
        claimedWinMonths: Array.isArray(pme.claimedWinMonths)
          ? pme.claimedWinMonths.filter((m) => typeof m === 'string').slice(-12)
          : [],
        winnerCheckMonth: typeof pme.winnerCheckMonth === 'string' ? pme.winnerCheckMonth : '',
        pendingWin: pme.pendingWin && typeof pme.pendingWin === 'object' ? pme.pendingWin : null
      };

      const todayKst = getKstDateKey();
      const pgd = parsed.gachaDaily && typeof parsed.gachaDaily === 'object' ? parsed.gachaDaily : null;
      const mergedGachaDaily =
        pgd && typeof pgd.dateKey === 'string' && pgd.dateKey === todayKst
          ? {
              dateKey: todayKst,
              goldPulls: Math.max(0, Math.floor(Number(pgd.goldPulls) || 0)),
              tenBlocks: Math.max(0, Math.floor(Number(pgd.tenBlocks) || 0)),
              ticketsEarned: Math.max(0, Math.floor(Number(pgd.ticketsEarned) || 0))
            }
          : {
              dateKey: todayKst,
              goldPulls: 0,
              tenBlocks: 0,
              ticketsEarned: 0
            };
      const pdm = parsed.dailyMissions;
      const mergedDaily =
        pdm && pdm.dateKey === todayKst && Array.isArray(pdm.missions) && pdm.missions.length === 3
          ? {
              dateKey: todayKst,
              missions: pdm.missions.map((m) => ({ ...m })),
              allClearClaimed: Boolean(pdm.allClearClaimed)
            }
          : {
              dateKey: todayKst,
              missions: createDailyMissionsForDate(todayKst),
              allClearClaimed: false
            };

      const curWeek = getCurrentWeekIndex();
      const curWeekKey = getKstWeekKey();
      const savedPlayerId =
        typeof parsed.player_id === 'string' && parsed.player_id.trim().length >= 2
          ? parsed.player_id.trim()
          : generatePlayerId();
      const validProfileRegions = Array.isArray(PROFILE_REGIONS) && PROFILE_REGIONS.length ? PROFILE_REGIONS : JINAN_REGIONS;
      const pp = parsed.profile || {};
      const rawTown = pp.town || pp.region || '진안읍';
      const safeTown = validProfileRegions.includes(rawTown) ? rawTown : '진안읍';
      const safeNick = typeof pp.nickname === 'string' ? pp.nickname.trim().slice(0, 12) : '';
      const mergedProfile = {
        nickname: safeNick,
        region: safeTown,
        town: safeTown,
        registered: Boolean(pp.registered && safeNick.length >= 1),
        isVerified: Boolean(pp.isVerified),
        verifiedSource: typeof pp.verifiedSource === 'string' ? pp.verifiedSource.slice(0, 24) : '',
        verifiedAt: Math.max(0, Number(pp.verifiedAt) || 0)
      };
      const pw = parsed.weeklyRecord || {};
      const sameWeek =
        (typeof pw.weekKey === 'string' && pw.weekKey === curWeekKey) ||
        (!pw.weekKey && Number(pw.weekIndex) === curWeek);
      const rawWeeklyScore = Math.max(0, Math.floor(Number(pw.weeklyScore) || 0));
      const mergedWeekly = sameWeek
        ? {
            weekKey: curWeekKey,
            weekIndex: curWeek,
            bestStage: Math.max(1, Number(pw.bestStage) || 1),
            weeklyScore: rawWeeklyScore,
            scoreMode: 'cumulative'
          }
        : {
            weekKey: curWeekKey,
            weekIndex: curWeek,
            bestStage: 1,
            weeklyScore: 0,
            scoreMode: 'cumulative'
          };

      const pie = (parsed.interiorEquipments && typeof parsed.interiorEquipments === 'object')
        ? parsed.interiorEquipments
        : {};
      const clampEqLv = (v) => Math.max(0, Math.min(5, Math.floor(Number(v) || 0)));
      const mergedInteriorEquipments = {
        roaster: clampEqLv(pie.roaster),
        grinder: clampEqLv(pie.grinder),
        machine: clampEqLv(pie.machine),
        brewing: clampEqLv(pie.brewing),
        deli: clampEqLv(pie.deli)
      };
      const psf = (parsed.secondFloorItems && typeof parsed.secondFloorItems === 'object')
        ? parsed.secondFloorItems
        : {};
      const clampSfLv = (v) => Math.max(0, Math.min(3, Math.floor(Number(v) || 0)));
      const mergedSecondFloorItems = {
        panorama_bar: clampSfLv(psf.panorama_bar),
        brunch_sofa: clampSfLv(psf.brunch_sofa),
        siphon_lab: clampSfLv(psf.siphon_lab),
        rooftop_firepit: clampSfLv(psf.rooftop_firepit),
        tube_audio_neon: clampSfLv(psf.tube_audio_neon)
      };

      // 2층 전용 10종 설비 병합 (기존 v72 secondFloorItems 데이터가 있으면 손실 없이 1:1 매핑 승계)
      const pf2 = (parsed.floor2Equipments && typeof parsed.floor2Equipments === 'object' && !Array.isArray(parsed.floor2Equipments))
        ? parsed.floor2Equipments
        : null;
      const legacy2FMap = {
        siphon_station: mergedSecondFloorItems.siphon_lab || 0,
        nitro_tap_bar: mergedSecondFloorItems.panorama_bar || 0,
        salad_prep_bar: mergedSecondFloorItems.brunch_sofa || 0,
        baking_oven: mergedSecondFloorItems.rooftop_firepit || 0,
        tube_hifi_system: mergedSecondFloorItems.tube_audio_neon || 0
      };
      const mergedFloor2Equipments = {};
      (FLOOR2_EQUIPMENTS || []).forEach((eq) => {
        const rawLv = pf2 && pf2[eq.id] != null ? pf2[eq.id] : (legacy2FMap[eq.id] || 0);
        mergedFloor2Equipments[eq.id] = clampEqLv(rawLv);
      });

      // 야외 테라스 베이스 테마 스킨 병합
      const ptt = (parsed.terraceThemes && typeof parsed.terraceThemes === 'object' && !Array.isArray(parsed.terraceThemes))
        ? parsed.terraceThemes
        : {};
      const validFloorIds = new Set((TERRACE_FLOOR_THEMES || []).map((t) => t.id));
      const validRailIds = new Set((TERRACE_RAILING_THEMES || []).map((t) => t.id));
      const mergedOwnedFloors = ['wood_basic'];
      if (Array.isArray(ptt.ownedFloors)) {
        ptt.ownedFloors.forEach((fid) => {
          if (validFloorIds.has(fid) && !mergedOwnedFloors.includes(fid)) mergedOwnedFloors.push(fid);
        });
      }
      const mergedOwnedRailings = ['iron_basic'];
      if (Array.isArray(ptt.ownedRailings)) {
        ptt.ownedRailings.forEach((rid) => {
          if (validRailIds.has(rid) && !mergedOwnedRailings.includes(rid)) mergedOwnedRailings.push(rid);
        });
      }
      const mergedActiveFloor = mergedOwnedFloors.includes(ptt.activeFloor) ? ptt.activeFloor : 'wood_basic';
      const mergedActiveRailing = mergedOwnedRailings.includes(ptt.activeRailing) ? ptt.activeRailing : 'iron_basic';
      const mergedTerraceThemes = {
        ownedFloors: mergedOwnedFloors,
        activeFloor: mergedActiveFloor,
        ownedRailings: mergedOwnedRailings,
        activeRailing: mergedActiveRailing
      };

      // 야외 테라스 감성 꾸미기 오브젝트 10종 병합
      const ptd = (parsed.terraceDecors && typeof parsed.terraceDecors === 'object' && !Array.isArray(parsed.terraceDecors))
        ? parsed.terraceDecors
        : {};
      const rawTdOwned = (ptd.owned && typeof ptd.owned === 'object') ? ptd.owned : {};
      const rawTdPlaced = (ptd.placed && typeof ptd.placed === 'object') ? ptd.placed : {};
      const mergedTdOwned = {};
      const mergedTdPlaced = {};
      (TERRACE_DECORS || []).forEach((dc) => {
        if (rawTdOwned[dc.id]) {
          mergedTdOwned[dc.id] = true;
          mergedTdPlaced[dc.id] = rawTdPlaced[dc.id] !== false;
        }
      });
      const mergedTerraceDecors = {
        owned: mergedTdOwned,
        placed: mergedTdPlaced
      };

      const mergedSecondFloorSeenUnlock = Boolean(parsed.secondFloorSeenUnlock);
      const maxBuildStageIdx = Math.max(4, (BUILDING_STAGES && BUILDING_STAGES.length ? BUILDING_STAGES.length - 1 : 6));
      const mergedBuildingStage = Math.max(0, Math.min(maxBuildStageIdx, Math.floor(Number(parsed.buildingStage) || 0)));
      const rawFr =
        parsed.franchises && typeof parsed.franchises === 'object' && !Array.isArray(parsed.franchises)
          ? parsed.franchises
          : {};
      const rawSigMap =
        parsed.signatureMenus && typeof parsed.signatureMenus === 'object' ? parsed.signatureMenus : {};
      const mergedFranchises = {};
      FRANCHISE_BRANCHES.forEach((br) => {
        const saved = rawFr[br.id] && typeof rawFr[br.id] === 'object' ? rawFr[br.id] : {};
        const fallbackSig = br.isHeadquarters
          ? Number(parsed.jinanSignatureLv || rawSigMap[br.id] || 0)
          : Number(rawSigMap[br.id] || 0);
        const safeTier = br.isHeadquarters
          ? 1
          : Math.max(0, Math.min(3, Math.floor(Number(saved.tier) || 0)));
        const safeTerraceLv = Math.max(0, Math.min(3, Math.floor(Number(saved.terraceLv) || 0)));
        const safePickupLv = Math.max(0, Math.min(3, Math.floor(Number(saved.pickupLv) || 0)));
        const safeLandmarkLv = Math.max(0, Math.min(3, Math.floor(Number(saved.landmarkLv) || 0)));
        const safeManagerLv = Math.max(1, Math.min(5, Math.floor(Number(saved.managerLv) || 1)));
        const safeSigLv = Math.max(
          0,
          Math.min(10, Math.floor(Number(saved.signatureLv != null ? saved.signatureLv : fallbackSig) || 0))
        );
        mergedFranchises[br.id] = {
          tier: safeTier,
          terraceLv: safeTerraceLv,
          pickupLv: safePickupLv,
          landmarkLv: safeLandmarkLv,
          managerLv: safeManagerLv,
          signatureLv: safeSigLv
        };
      });

      const rawVault = parsed.royaltyVault && typeof parsed.royaltyVault === 'object' ? parsed.royaltyVault : {};
      const mergedVault = {
        accruedGold: Math.max(0, Number(rawVault.accruedGold) || 0),
        lastTickAt: Number(rawVault.lastTickAt) > 0 ? Number(rawVault.lastTickAt) : Date.now()
      };
      const mergedSupplyBoostUntil = Math.max(0, Number(parsed.supplyBoostUntil) || 0);
      const mergedClaimedMaster =
        parsed.claimedMasterRewards && typeof parsed.claimedMasterRewards === 'object'
          ? { ...parsed.claimedMasterRewards }
          : {};
      const mergedHonorLv = Math.max(0, Math.floor(Number(parsed.honorDonationLv) || 0));
      const mergedGoldenAura = parsed.goldenAuraEnabled !== false;
      const rawRegs =
        parsed.regularGuests && typeof parsed.regularGuests === 'object' && !Array.isArray(parsed.regularGuests)
          ? parsed.regularGuests
          : {};
      const mergedRegularGuests = {};
      (REGULAR_GUEST_CATALOG || []).forEach((rg) => {
        const saved = rawRegs[rg.id];
        if (saved && typeof saved === 'object' && (saved.discovered || Number(saved.visits) > 0)) {
          mergedRegularGuests[rg.id] = {
            discovered: true,
            visits: Math.max(1, Math.floor(Number(saved.visits) || 1)),
            exp: Math.max(1, Math.floor(Number(saved.exp) || 1)),
            firstSeenAt: Number(saved.firstSeenAt) || Date.now()
          };
        }
      });
      const mergedOpenRunClears = Math.max(0, Math.floor(Number(parsed.openRunClears) || 0));
      const rawUrgent = parsed.urgentOrder;
      const mergedUrgentOrder =
        rawUrgent &&
        typeof rawUrgent === 'object' &&
        URGENT_CATERING_MAP &&
        URGENT_CATERING_MAP[rawUrgent.templateId] &&
        (rawUrgent.status === 'pending' || rawUrgent.status === 'accepted_puzzle')
          ? {
              uid: Number(rawUrgent.uid) || Date.now(),
              templateId: rawUrgent.templateId,
              status: rawUrgent.status,
              createdAt: Number(rawUrgent.createdAt) || Date.now(),
              expiresAt: Number(rawUrgent.expiresAt) || (Date.now() + 180000),
              beanCost: Math.max(15, Math.min(45, Math.floor(Number(rawUrgent.beanCost) || 20))),
              rewardGold: Math.max(300, Math.min(18000, Math.floor(Number(rawUrgent.rewardGold) || 800))),
              rewardHearts: Math.max(2, Math.floor(Number(rawUrgent.rewardHearts) || 3)),
              isVip: Boolean(rawUrgent.isVip),
              appliedStage6Bonus: Boolean(rawUrgent.appliedStage6Bonus)
            }
          : null;
      const maxUrgentCd = (URGENT_CATERING_CONFIG && URGENT_CATERING_CONFIG.maxCooldownMs) || 6 * 60 * 1000;
      const rawUrgentNext = Number(parsed.urgentOrderNextAt);
      const mergedUrgentNextAt =
        Number.isFinite(rawUrgentNext) && rawUrgentNext > 0
          ? Math.min(rawUrgentNext, Date.now() + maxUrgentCd)
          : Date.now() + ((URGENT_CATERING_CONFIG && URGENT_CATERING_CONFIG.initialGraceMs) || 45000);
      const mergedCateringCount = Math.max(0, Math.floor(Number(parsed.cateringCount) || 0));
      // 기존 세이브에 lastActiveAt이 없는 경우 오프라인 창을 바로 띄우지 않고 현재 시각으로 조용히 초기화!
      const rawLastActive = Number(parsed.lastActiveAt);
      const mergedLastActiveAt =
        Number.isFinite(rawLastActive) && rawLastActive > 1700000000000 ? rawLastActive : Date.now();
      const rawReceipt = parsed.pendingOfflineReceipt;
      const mergedPendingReceipt =
        rawReceipt &&
        typeof rawReceipt === 'object' &&
        Number(rawReceipt.totalGold) > 0 &&
        (rawReceipt.status === 'ready' || rawReceipt.status === 'openrun_boost')
          ? {
              uid: Number(rawReceipt.uid) || Date.now(),
              status: rawReceipt.status,
              minutes: Math.max(5, Math.min(480, Math.floor(Number(rawReceipt.minutes) || 5))),
              guestCount: Math.max(1, Math.floor(Number(rawReceipt.guestCount) || 5)),
              stockConsumed: Math.max(0, Math.floor(Number(rawReceipt.stockConsumed) || 0)),
              drinkSalesGold: Math.max(0, Math.min(70000, Math.floor(Number(rawReceipt.drinkSalesGold) || 0))),
              brunchDeckGold: Math.max(0, Math.min(35000, Math.floor(Number(rawReceipt.brunchDeckGold) || 0))),
              facilityRegularGold: Math.max(0, Math.min(35000, Math.floor(Number(rawReceipt.facilityRegularGold) || 0))),
              totalGold: Math.max(10, Math.min(115000, Math.floor(Number(rawReceipt.totalGold) || 10))),
              giftBeans: Math.max(0, Math.min(10, Math.floor(Number(rawReceipt.giftBeans) || 0))),
              giftHearts: Math.max(0, Math.min(5, Math.floor(Number(rawReceipt.giftHearts) || 0)))
            }
          : null;

      const rawCheer = parsed.dailyCheer;
      const legacyLikes = readTodayLikedSet();
      let mergedLikedToday = [];
      let mergedCheerAllClear = false;
      if (rawCheer && typeof rawCheer === 'object' && rawCheer.dateKey === todayKst) {
        mergedLikedToday = Array.isArray(rawCheer.likedTargetsToday)
          ? [...new Set(rawCheer.likedTargetsToday.map((id) => String(id)).filter(Boolean))]
          : [];
        mergedCheerAllClear = Boolean(rawCheer.allClearClaimed);
      }
      legacyLikes.forEach((id) => {
        if (!mergedLikedToday.includes(id)) mergedLikedToday.push(id);
      });
      const mergedDailyCheer = {
        dateKey: todayKst,
        likedTargetsToday: mergedLikedToday.slice(0, 10),
        allClearClaimed: mergedCheerAllClear
      };

      const rawSyncedLikes = parsed.syncedNeighborLikes;
      const mergedSyncedNeighborLikes =
        rawSyncedLikes && typeof rawSyncedLikes === 'object' && rawSyncedLikes.weekKey === curWeekKey
          ? { weekKey: curWeekKey, count: Math.max(0, Math.floor(Number(rawSyncedLikes.count) || 0)) }
          : { weekKey: curWeekKey, count: 0 };

      const hasExistingProgress = Boolean(
        (Number(parsed.highestStage) || 1) > 1 ||
        (Number(parsed.currentStage) || 1) > 1 ||
        (Number(parsed.clearedStages) || 0) > 0 ||
        (Number(parsed.totalMatches) || 0) > 0 ||
        mergedBuildingStage > 0 ||
        migratedDeckLv > 1 ||
        (Array.isArray(parsed.placedFurniture) && parsed.placedFurniture.length > 0) ||
        Object.values(mergedInteriorEquipments).some((v) => v > 0) ||
        Object.values(mergedFloor2Equipments).some((v) => v > 0) ||
        Object.keys(mergedTdOwned).length > 0
      );
      // 3단계 원클릭 가이드 진행도 마이그레이션 방어:
      //  - 이미 tutorialCompleted === true 인 기존 유저 / 진행 이력이 있는 구버전 세이브 -> 자동 완료(99)
      //  - 가이드 진행 중(onboardingStep 0~2) 세이브는 첫 클리어 이력이 있어도 완료 처리하지 않고 이어서 진행
      const rawOnboardingStep = Number(parsed.onboardingStep);
      const isOnboardingInProgress =
        parsed.tutorialCompleted !== true &&
        parsed.onboardingStep !== undefined &&
        parsed.onboardingStep !== null &&
        Number.isFinite(rawOnboardingStep) &&
        rawOnboardingStep >= 0 &&
        rawOnboardingStep < 3;
      const mergedTutorialCompleted = Boolean(
        parsed.tutorialCompleted === true || (hasExistingProgress && !isOnboardingInProgress)
      );
      const mergedOnboardingStep = mergedTutorialCompleted
        ? 99
        : Math.max(0, Math.min(2, Math.floor(rawOnboardingStep) || 0));

      // 단계적 로비 오픈 마이그레이션: 이미 건축·가구·가입 프로필 등 매장 운영 이력이 있는 기존 유저는 전체 메뉴 즉시 유지
      const mergedLobbyUnlocked = Boolean(
        parsed.lobbyUnlocked === true ||
        mergedBuildingStage > 0 ||
        migratedDeckLv > 1 ||
        (Array.isArray(parsed.placedFurniture) && parsed.placedFurniture.length > 0) ||
        mergedProfile.registered
      );

      state = {
        ...def,
        ...parsed,
        lobbyUnlocked: mergedLobbyUnlocked,
        earlyGiftClaimed: parsed.earlyGiftClaimed === true || mergedLobbyUnlocked,
        tutorialCompleted: mergedTutorialCompleted,
        onboardingStep: mergedOnboardingStep,
        player_id: savedPlayerId,
        buildingStage: mergedBuildingStage,
        deckLevel: migratedDeckLv,
        buildingPositions: {
          main: sanitizePos(pPos.main, def.buildingPositions.main)
        },
        gachaState: mergedGacha,
        dailyMissions: mergedDaily,
        profile: mergedProfile,
        weeklyRecord: mergedWeekly,
        interiorEquipments: mergedInteriorEquipments,
        floor2Equipments: mergedFloor2Equipments,
        terraceThemes: mergedTerraceThemes,
        terraceDecors: mergedTerraceDecors,
        secondFloorItems: mergedSecondFloorItems,
        secondFloorSeenUnlock: mergedSecondFloorSeenUnlock,
        franchises: mergedFranchises,
        royaltyVault: mergedVault,
        supplyBoostUntil: mergedSupplyBoostUntil,
        claimedMasterRewards: mergedClaimedMaster,
        honorDonationLv: mergedHonorLv,
        goldenAuraEnabled: mergedGoldenAura,
        regularGuests: mergedRegularGuests,
        openRunClears: mergedOpenRunClears,
        urgentOrder: mergedUrgentOrder,
        urgentOrderNextAt: mergedUrgentNextAt,
        cateringCount: mergedCateringCount,
        lastActiveAt: mergedLastActiveAt,
        pendingOfflineReceipt: mergedPendingReceipt,
        dailyCheer: mergedDailyCheer,
        syncedNeighborLikes: mergedSyncedNeighborLikes,
        gachaStampPiece: mergedStampPiece,
        gachaHonorPlaqueLv: mergedGachaHonorPlaqueLv,
        gachaDaily: mergedGachaDaily,
        monthlyEvent: mergedMonthly,
        beanMarketDate: todayKst,
        beanMarketCount:
          typeof parsed.beanMarketDate === 'string' &&
          parsed.beanMarketDate === todayKst &&
          Number.isFinite(Number(parsed.beanMarketCount)) &&
          Number(parsed.beanMarketCount) >= 0
            ? Math.min(999999, Math.floor(Number(parsed.beanMarketCount)))
            : 0,
        bgmEnabled: typeof parsed.bgmEnabled === 'boolean' ? parsed.bgmEnabled : true,
        deckLightsOn: typeof parsed.deckLightsOn === 'boolean' ? parsed.deckLightsOn : true,
        chatBubbleEnabled: typeof parsed.chatBubbleEnabled === 'boolean' ? parsed.chatBubbleEnabled : true,
        roastMiniNextAt: Math.max(0, Number(parsed.roastMiniNextAt) || 0),
        roastBuffUntil: Math.max(0, Number(parsed.roastBuffUntil) || 0),
        surpriseSpotNextAt: Math.max(0, Number(parsed.surpriseSpotNextAt) || 0),
        surpriseSpotActive:
          parsed.surpriseSpotActive &&
          typeof parsed.surpriseSpotActive === 'object' &&
          parsed.surpriseSpotActive.variantId
            ? {
                variantId: String(parsed.surpriseSpotActive.variantId),
                spawnedAt: Number(parsed.surpriseSpotActive.spawnedAt) || Date.now()
              }
            : null,
        bgmVolume:
          Number.isFinite(Number(parsed.bgmVolume)) && Number(parsed.bgmVolume) >= 0 && Number(parsed.bgmVolume) <= 1
            ? Number(parsed.bgmVolume)
            : 0.55,
        menus: { ...def.menus, ...(parsed.menus || {}) },
        claimedQuests: { ...(parsed.claimedQuests || {}) },
        placedFurniture: Array.isArray(parsed.placedFurniture) ? parsed.placedFurniture : []
      };
      MENU_CATALOG.forEach((m) => {
        if (!state.menus[m.id]) {
          state.menus[m.id] = { unlocked: m.id === 'brew_americano', level: 1, stock: 0 };
        }
      });
      if (state.highestStage < state.currentStage) state.highestStage = state.currentStage;
      if (state.highestStage > GAME_CONFIG.basicStageCount) state.endlessUnlocked = true;

      // 이미 확장된 데크(Lv.2+)인데 본채가 기존 14x14 기본 좌표에 있으면 새 크기에 맞춰 자동 재배치
      const lv1Main = GAME_CONFIG.DECK_EXPANSIONS[0].buildings.main;
      const bp = state.buildingPositions;
      const isStuckAtLv1 =
        state.deckLevel > 1 &&
        ((bp.main.r === lv1Main.r && bp.main.c === lv1Main.c) || (bp.main.r === 1 && bp.main.c === 3));
      if (isStuckAtLv1) {
        applyRecommendedLayout(state.deckLevel, { ...bp.main });
        save({ immediate: true });
      }
      // 기존 세이브에 lastSeenCafeLevel이 없으면 현재 계산된 레벨로 초기화 (업데이트 직후 축하 팝업 폭주 방지)
      const rawClaimedLv =
        parsed.claimedCafeLevelRewards && typeof parsed.claimedCafeLevelRewards === 'object'
          ? parsed.claimedCafeLevelRewards
          : {};
      state.claimedCafeLevelRewards = {};
      Object.keys(rawClaimedLv).forEach((k) => {
        if (rawClaimedLv[k]) state.claimedCafeLevelRewards[k] = true;
      });
      const rawTileMatches =
        parsed.tileMatchCounts && typeof parsed.tileMatchCounts === 'object' ? parsed.tileMatchCounts : {};
      state.tileMatchCounts = {};
      Object.keys(rawTileMatches).forEach((k) => {
        const n = Math.max(0, Math.floor(Number(rawTileMatches[k]) || 0));
        if (n > 0) state.tileMatchCounts[k] = n;
      });
      const rawClaimedJinan =
        parsed.claimedJinanCards && typeof parsed.claimedJinanCards === 'object' ? parsed.claimedJinanCards : {};
      state.claimedJinanCards = {};
      Object.keys(rawClaimedJinan).forEach((k) => {
        if (rawClaimedJinan[k]) state.claimedJinanCards[k] = true;
      });
      const parsedSeenLv = Math.floor(Number(parsed.lastSeenCafeLevel));
      if (Number.isFinite(parsedSeenLv) && parsedSeenLv >= 1) {
        state.lastSeenCafeLevel = Math.min(CAFE_LEVELS.length, parsedSeenLv);
      } else {
        const initMetrics = getMetrics({ ignoreDevCafeLv: true });
        state.lastSeenCafeLevel = initMetrics && initMetrics.cafeLevel ? initMetrics.cafeLevel.level : 1;
      }

      // 기존 세이브(구 수식)에 과다 적립된 로열티 금고가 있으면 새 6시간 최대 보관 한도(Max Cap)로 안전하게 클램핑
      if (state.royaltyVault) {
        const initVaultCap = getRoyaltyVaultCap();
        const curAccrued = Math.max(0, Number(state.royaltyVault.accruedGold) || 0);
        if (curAccrued > initVaultCap) {
          state.royaltyVault.accruedGold = initVaultCap;
          save({ immediate: true });
        }
      }
      state.avatarState =
        parsed.avatarState && typeof parsed.avatarState === 'object' ? parsed.avatarState : null;
      return state;
  }

  function load() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    saveDirty = false;
    lastRecoveryStatus = null;
    let raw = null;
    try {
      raw = localStorage.getItem(GAME_CONFIG.storageKey);
      if (!raw) {
        state = createDefaultState();
        return state;
      }
      return hydrateFromRaw(raw);
    } catch {
      // 1) 직전 정상 백업(coffeebrew_tycoon_v1_bak)에서 복구 시도
      try {
        const bakRaw = localStorage.getItem(BACKUP_STORAGE_KEY);
        if (bakRaw) {
          const recovered = hydrateFromRaw(bakRaw);
          try {
            localStorage.setItem(GAME_CONFIG.storageKey, JSON.stringify(recovered));
          } catch {
            // ignore quota error
          }
          lastRecoveryStatus = 'restored_from_backup';
          return recovered;
        }
      } catch {
        // 백업도 손상됨 → 2) 원문 보관 후 기본값 시작
      }

      if (typeof raw === 'string' && raw.length > 0) {
        try {
          localStorage.setItem(`${GAME_CONFIG.storageKey}_corrupt_${Date.now()}`, raw);
        } catch {
          // ignore quota error
        }
      }
      lastRecoveryStatus = 'corrupt_reset';
      state = createDefaultState();
      return state;
    }
  }

  function consumeRecoveryNotice() {
    const notice = lastRecoveryStatus;
    lastRecoveryStatus = null;
    return notice;
  }

  const SAVE_THROTTLE_MS = 2500;
  let saveTimer = null;
  let saveDirty = false;

  function commitSaveToDisk() {
    saveDirty = false;
    try {
      const prevRaw = localStorage.getItem(GAME_CONFIG.storageKey);
      const nextRaw = JSON.stringify(state);
      localStorage.setItem(GAME_CONFIG.storageKey, nextRaw);
      // 새 값이 정상 파싱될 때만 직전 정상 값을 로컬 전용 백업 키에 보관
      const verifyNext = JSON.parse(nextRaw);
      if (verifyNext && typeof verifyNext === 'object') {
        let validPrev = null;
        if (prevRaw) {
          try {
            const parsedPrev = JSON.parse(prevRaw);
            if (parsedPrev && typeof parsedPrev === 'object' && !Array.isArray(parsedPrev)) {
              validPrev = prevRaw;
            }
          } catch {
            validPrev = null;
          }
        }
        if (validPrev) {
          localStorage.setItem(BACKUP_STORAGE_KEY, validPrev);
        } else if (!localStorage.getItem(BACKUP_STORAGE_KEY)) {
          localStorage.setItem(BACKUP_STORAGE_KEY, nextRaw);
        }
      }
    } catch {
      // ignore quota error
    }
  }

  function flushSave() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (saveDirty) {
      commitSaveToDisk();
    }
  }

  function save(options) {
    const now = Date.now();
    state.lastSavedAt = now;
    if (offlineSessionArmed && (!state.lastActiveAt || now > state.lastActiveAt)) {
      state.lastActiveAt = now;
    }
    const isImmediate =
      options === true || Boolean(options && typeof options === 'object' && options.immediate);
    if (isImmediate) {
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      commitSaveToDisk();
      return;
    }
    saveDirty = true;
    if (!saveTimer) {
      saveTimer = setTimeout(() => {
        saveTimer = null;
        if (saveDirty) commitSaveToDisk();
      }, SAVE_THROTTLE_MS);
    }
  }

  if (typeof global.addEventListener === 'function') {
    global.addEventListener('beforeunload', flushSave);
    global.addEventListener('pagehide', flushSave);
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flushSave();
    });
  }

  function get() {
    return state;
  }

  // ==================== 주간 가챠 ★1~★5 성급·천장·스탬프 엔진 ====================
  function calcStarFromCount(count) {
    const th = GAME_CONFIG.GACHA.starThresholds; // [1, 2, 4, 7, 10]
    let stars = 0;
    for (let i = 0; i < th.length; i++) {
      if (count >= th[i]) stars = i + 1;
    }
    return stars;
  }

  function getNextStarThreshold(stars) {
    const th = GAME_CONFIG.GACHA.starThresholds;
    if (stars >= 5) return null;
    return th[stars] || null;
  }

  function getStarMultiplier(stars) {
    const mults = GAME_CONFIG.GACHA.starMultipliers;
    const idx = Math.max(0, Math.min(mults.length - 1, (Number(stars) || 1) - 1));
    return mults[idx];
  }

  function getOwnedSpecial(itemId) {
    const gs = state.gachaState || {};
    const entry = gs.ownedSpecials && gs.ownedSpecials[itemId];
    if (!entry || !entry.count) return null;
    const stars = Math.max(1, Math.min(5, entry.stars || calcStarFromCount(entry.count)));
    const customNickname = typeof entry.customNickname === 'string' ? entry.customNickname.trim() : '';
    return {
      count: entry.count,
      stars,
      customNickname,
      multiplier: getStarMultiplier(stars),
      nextThreshold: getNextStarThreshold(stars)
    };
  }

  function getSpecialDisplayName(itemId) {
    const def = SPECIAL_MAP[itemId];
    const owned = getOwnedSpecial(itemId);
    if (owned && owned.customNickname) return owned.customNickname;
    if (!def) return '';
    return def.nickname || def.shortName || def.name;
  }

  function setSpecialCustomNickname(itemId, rawName) {
    const gs = state.gachaState;
    if (!gs || !gs.ownedSpecials || !gs.ownedSpecials[itemId]) {
      return { ok: false, reason: '보유 중인 한정판 구조물만 애칭을 바꿀 수 있어요.' };
    }
    const cleaned = String(rawName || '').trim().slice(0, 10);
    gs.ownedSpecials[itemId].customNickname = cleaned;
    save();
    return { ok: true, nickname: getSpecialDisplayName(itemId), isReset: cleaned.length === 0 };
  }

  function grantSpecialCopy(item) {
    const gs = state.gachaState;
    const cfg = GAME_CONFIG.GACHA;
    const prev = gs.ownedSpecials[item.id];
    const prevCount = prev ? prev.count : 0;
    const prevStars = prev ? prev.stars : 0;
    const keepNickname = prev && typeof prev.customNickname === 'string' ? prev.customNickname : '';

    // ★5 만렙 중복 변환 규칙 일원화 (원두·골드 지급 없이 순수 스탬프/조각으로만 전환!)
    // - SSR ★5 중복: 황금 스탬프 +3개
    // - SR  ★5 중복: 황금 스탬프 +1개
    // - R   ★5 중복: 스탬프 조각 +1개 (5개 누적 시 자동으로 황금 스탬프 +1개 전환!)
    if (prevStars >= 5) {
      if (item.rarity === 'R') {
        const addPieces = cfg.maxStarRPieceReward || 1;
        const perStamp = cfg.stampPiecesPerStamp || 5;
        const totalPieces = Math.max(0, Math.floor(Number(state.gachaStampPiece) || 0)) + addPieces;
        const autoStamps = Math.floor(totalPieces / perStamp);
        state.gachaStampPiece = totalPieces % perStamp;
        if (autoStamps > 0) {
          gs.stamps += autoStamps;
        }
        return {
          isNew: false,
          prevStars: 5,
          newStars: 5,
          count: prevCount,
          upgradedStar: false,
          convertedStamps: autoStamps,
          convertedPieces: addPieces,
          currentPieces: state.gachaStampPiece,
          piecesPerStamp: perStamp
        };
      }

      const bonusStamps = item.rarity === 'SR'
        ? (cfg.maxStarSrStampReward || 1)
        : (cfg.maxStarSsrStampReward || 3);
      gs.stamps += bonusStamps;
      return {
        isNew: false,
        prevStars: 5,
        newStars: 5,
        count: prevCount,
        upgradedStar: false,
        convertedStamps: bonusStamps,
        convertedPieces: 0,
        currentPieces: Math.max(0, Math.floor(Number(state.gachaStampPiece) || 0)),
        piecesPerStamp: cfg.stampPiecesPerStamp || 5
      };
    }

    const newCount = prevCount + 1;
    const newStars = calcStarFromCount(newCount);
    gs.ownedSpecials[item.id] = { count: newCount, stars: newStars, customNickname: keepNickname };
    return {
      isNew: prevCount === 0,
      prevStars,
      newStars,
      count: newCount,
      upgradedStar: prevStars > 0 && newStars > prevStars,
      convertedStamps: 0,
      convertedPieces: 0,
      currentPieces: Math.max(0, Math.floor(Number(state.gachaStampPiece) || 0)),
      piecesPerStamp: cfg.stampPiecesPerStamp || 5
    };
  }

  function ensureGachaDaily(nowMs = Date.now()) {
    const today = getKstDateKey(nowMs);
    const cur = state.gachaDaily;
    if (!cur || typeof cur !== 'object' || cur.dateKey !== today) {
      state.gachaDaily = {
        dateKey: today,
        goldPulls: 0,
        tenBlocks: 0,
        ticketsEarned: 0
      };
      save();
    } else {
      cur.goldPulls = Math.max(0, Math.floor(Number(cur.goldPulls) || 0));
      cur.tenBlocks = Math.max(0, Math.floor(Number(cur.tenBlocks) || 0));
      cur.ticketsEarned = Math.max(0, Math.floor(Number(cur.ticketsEarned) || 0));
    }
    return state.gachaDaily;
  }

  function resolveGachaUnitCostByLevel(level) {
    const cfg = GAME_CONFIG.GACHA;
    const tiers = Array.isArray(cfg.levelPriceTiers) && cfg.levelPriceTiers.length > 0
      ? cfg.levelPriceTiers
      : [{ fromLevel: 1, unitCost: cfg.singleCost || 5000 }];
    let unitCost = tiers[0].unitCost;
    for (let i = 0; i < tiers.length; i += 1) {
      if (level >= tiers[i].fromLevel) {
        unitCost = tiers[i].unitCost;
      }
    }
    return unitCost;
  }

  // KST 월요일 00:00 주차 키 기준 주간 첫 10연차 특가 및 카페 레벨 연동 가격·일일 한도 조회
  function getGachaPricingInfo() {
    const cfg = GAME_CONFIG.GACHA;
    const gs = state.gachaState || {};
    const gd = ensureGachaDaily();
    const m = getMetrics();
    const level = m && m.cafeLevel ? m.cafeLevel.level : 1;
    const unitCost = resolveGachaUnitCostByLevel(level);

    const weekKey = getKstWeekKey();
    const isWeeklySpecialAvailable = cfg.weeklySpecialKeep !== false && gs.weeklySpecial10UsedWeek !== weekKey;
    const secondMultBase = cfg.secondBuyMultiplier || 1.6;
    const tenDiscount = cfg.tenDiscount || 0.9;
    const singleMarkup = cfg.singleMarkup || 1.15;
    const dailyLimit = cfg.dailyGoldPullLimit || 20;

    const mult = Math.pow(secondMultBase, gd.tenBlocks);
    const normalTenCost = Math.round(unitCost * 10 * tenDiscount * mult);
    const singleCost = Math.round(unitCost * singleMarkup * mult);
    const tenRegularCost = Math.round(unitCost * 10);
    const specialTenCost = cfg.weeklySpecialTenCost || 20000;
    // 주간 특가 시에는 배수(mult) 미적용(20,000G 유지), 특가 직후 다음 10연차는 현재 tenBlocks 기준 레벨 단가 적용
    const tenCost = isWeeklySpecialAvailable ? specialTenCost : normalTenCost;
    const nextBlocks = isWeeklySpecialAvailable ? gd.tenBlocks : gd.tenBlocks + 1;
    const nextMult = Math.pow(secondMultBase, nextBlocks);
    const tenCostNext = Math.round(unitCost * 10 * tenDiscount * nextMult);

    const freeTickets = Math.max(0, Math.floor(Number(gs.freePullTickets) || 0));
    const goldPullsLeft = Math.max(0, dailyLimit - gd.goldPulls);
    const isDailyLimitReached = goldPullsLeft <= 0;
    const canUseTicketForTen = freeTickets > 0;
    const resetAtText = getKstMidnightCountdown().text;

    return {
      weekKey,
      isWeeklySpecialAvailable,
      level,
      unitCost,
      singleCost,
      tenRegularCost,
      normalTenCost,
      specialTenCost,
      tenCost,
      tenCostNext,
      freeTickets,
      goldPulls: gd.goldPulls,
      tenBlocks: gd.tenBlocks,
      dailyGoldPullLimit: dailyLimit,
      goldPullsLeft,
      canUseTicketForTen,
      isDailyLimitReached,
      resetAtText
    };
  }

  function pullGacha(times = 1) {
    const cfg = GAME_CONFIG.GACHA;
    const count = times === 10 ? 10 : 1;
    const gs = state.gachaState;
    const gd = ensureGachaDaily();
    const pricing = getGachaPricingInfo();
    const dailyLimit = cfg.dailyGoldPullLimit || 20;
    const useFreeTicket = pricing.freeTickets > 0;
    const usedWeeklySpecial = !useFreeTicket && count === 10 && pricing.isWeeklySpecialAvailable;
    const cost = useFreeTicket ? 0 : (count === 10 ? pricing.tenCost : pricing.singleCost);

    if (!useFreeTicket) {
      if (gd.goldPulls + count > dailyLimit) {
        return {
          ok: false,
          limitReached: true,
          reason: `오늘 골드 뽑기 한도(${dailyLimit}뽑)를 다 썼어요. 무료 뽑기권을 쓰거나 내일 다시 오세요.`
        };
      }
      if (state.gold < cost) {
        return {
          ok: false,
          reason: `골드가 부족해요! (필요: ${cost.toLocaleString()}G / 보유: ${Math.floor(state.gold).toLocaleString()}G)`
        };
      }
    }

    if (useFreeTicket) {
      gs.freePullTickets -= 1;
    } else {
      state.gold -= cost;
      gd.goldPulls += count;
      if (count === 10 && !usedWeeklySpecial) {
        gd.tenBlocks += 1;
      }
      if (usedWeeklySpecial) {
        gs.weeklySpecial10UsedWeek = pricing.weekKey;
      }
    }
    const pickupInfo = getWeeklyPickupInfo();
    const pickupSsr = pickupInfo.item;
    const results = [];
    let gotSrOrHigher = false;
    let hasSsr = false;
    let hasSr = false;

    for (let i = 0; i < count; i++) {
      gs.pityCount += 1;
      gs.totalPulls += 1;

      let rarity = 'R';
      if (gs.pityCount >= cfg.pityLimit) {
        rarity = 'SSR';
      } else {
        const roll = Math.random();
        if (roll < cfg.ssrRate) {
          rarity = 'SSR';
        } else if (roll < cfg.ssrRate + cfg.srRate) {
          rarity = 'SR';
        } else if (count === 10 && i === count - 1 && !gotSrOrHigher) {
          // 10회 연속 뽑기 시 희귀 SR 이상 1개 확정
          rarity = 'SR';
        }
      }

      if (rarity === 'SSR') {
        gotSrOrHigher = true;
        hasSsr = true;
        gs.pityCount = 0;
        const grant = grantSpecialCopy(pickupSsr);
        results.push({
          rarity: 'SSR',
          item: pickupSsr,
          ...grant,
          detailText: grant.convertedStamps
            ? `★5 만렙 중복 → 황금 스탬프 +${grant.convertedStamps}개!`
            : grant.isNew
              ? `NEW! ★1 해금 (한정판 보관함 지급)`
              : grant.upgradedStar
                ? `★${grant.prevStars} → ★${grant.newStars} 성급 돌파! (효과 ${getStarMultiplier(grant.newStars)}x)`
                : `조각 합산 (${grant.count}개 · 현재 ★${grant.newStars})`
        });
      } else if (rarity === 'SR') {
        gotSrOrHigher = true;
        hasSr = true;
        const srPool = COMMON_GACHA_POOL.SR;
        const item = srPool[Math.floor(Math.random() * srPool.length)];
        if (item.rewardType === 'recipe_boost') {
          const unlockedMenus = MENU_CATALOG.filter((m) => state.menus[m.id] && state.menus[m.id].unlocked);
          const targetMenu = unlockedMenus[Math.floor(Math.random() * unlockedMenus.length)] || MENU_CATALOG[0];
          state.menus[targetMenu.id].level += 1;
          results.push({
            rarity: 'SR',
            item,
            detailText: `[${targetMenu.shortName}] 레시피 Lv.${state.menus[targetMenu.id].level} 상승!`
          });
        } else {
          const grant = grantSpecialCopy(item);
          results.push({
            rarity: 'SR',
            item,
            ...grant,
            detailText: grant.convertedStamps
              ? `★5 만렙 중복 → 황금 스탬프 +${grant.convertedStamps}개!`
              : grant.isNew
                ? `NEW! ★1 획득 (한정판 보관함)`
                : grant.upgradedStar
                  ? `★${grant.prevStars} → ★${grant.newStars} 돌파!`
                  : `보유 ${grant.count}개 (★${grant.newStars})`
          });
        }
      } else {
        const rPool = COMMON_GACHA_POOL.R;
        const item = rPool[Math.floor(Math.random() * rPool.length)];
        if (item.rewardType === 'hint_ticket') {
          gs.hintTickets += item.amount;
          results.push({ rarity: 'R', item, detailText: `사천성 힌트권 +1 (보유 ${gs.hintTickets}장)` });
        } else if (item.rewardType === 'shuffle_ticket') {
          gs.shuffleTickets += item.amount;
          results.push({ rarity: 'R', item, detailText: `사천성 패섞기권 +1 (보유 ${gs.shuffleTickets}장)` });
        } else {
          const grant = grantSpecialCopy(item);
          let rDetail = '';
          if (grant.convertedPieces) {
            rDetail = grant.convertedStamps > 0
              ? `★5 중복 → 🔸조각 완성! 🏅황금 스탬프 +${grant.convertedStamps}개!`
              : `★5 중복 → 🔸스탬프 조각 +1 (${grant.currentPieces}/${grant.piecesPerStamp})`;
          } else if (grant.isNew) {
            rDetail = `NEW! ★1 획득 (한정판 보관함)`;
          } else if (grant.upgradedStar) {
            rDetail = `★${grant.prevStars} → ★${grant.newStars} 돌파!`;
          } else {
            rDetail = `보유 ${grant.count}개 (★${grant.newStars})`;
          }
          results.push({
            rarity: 'R',
            item,
            ...grant,
            detailText: rDetail
          });
        }
      }
    }

    save({ immediate: true });
    return {
      ok: true,
      cost,
      usedFreeTicket: useFreeTicket,
      usedWeeklySpecial,
      count,
      results,
      hasSsr,
      hasSr,
      pityCount: gs.pityCount,
      stamps: gs.stamps
    };
  }

  // ==================== KST 일일 바리스타 미션 3종 시스템 ====================
  function ensureDailyMissions() {
    const today = getKstDateKey();
    if (!state.dailyMissions || state.dailyMissions.dateKey !== today || !Array.isArray(state.dailyMissions.missions)) {
      state.dailyMissions = {
        dateKey: today,
        missions: createDailyMissionsForDate(today),
        allClearClaimed: false
      };
      save();
    }
    return state.dailyMissions;
  }

  function recordMissionProgress(metric, delta = 1) {
    const dm = ensureDailyMissions();
    let changed = false;
    let newlyCompleted = null;
    dm.missions.forEach((m) => {
      if (m.metric !== metric) return;
      const before = m.progress;
      if (before >= m.target) return;
      m.progress = Math.min(m.target, before + delta);
      changed = true;
      if (before < m.target && m.progress >= m.target) {
        newlyCompleted = m;
      }
    });
    if (changed) save();
    return newlyCompleted;
  }

  function claimDailyMission(missionId) {
    const dm = ensureDailyMissions();
    const m = dm.missions.find((x) => x.id === missionId);
    if (!m) return { ok: false, reason: '존재하지 않는 미션입니다.' };
    if (m.claimed) return { ok: false, reason: '이미 보상을 수령한 미션이에요.' };
    if (m.progress < m.target) return { ok: false, reason: '아직 미션 목표를 달성하지 못했어요.' };

    m.claimed = true;
    const rw = m.reward;
    if (rw.type === 'beans') state.beans += rw.amount;
    else if (rw.type === 'gold') state.gold += rw.amount;
    else if (rw.type === 'hint_ticket') state.gachaState.hintTickets += rw.amount;
    save({ immediate: true });
    return { ok: true, mission: m, reward: rw };
  }

  function claimDailyAllClear() {
    const dm = ensureDailyMissions();
    if (dm.allClearClaimed) return { ok: false, reason: '오늘의 올클리어 보상을 이미 받았어요!' };
    const allDone = dm.missions.every((m) => m.progress >= m.target);
    if (!allDone) return { ok: false, reason: '오늘의 미션 3개를 모두 달성해야 받을 수 있어요!' };

    dm.allClearClaimed = true;
    state.gachaState.freePullTickets = (state.gachaState.freePullTickets || 0) + 1;
    const gd = ensureGachaDaily();
    gd.ticketsEarned = (gd.ticketsEarned || 0) + 1;
    save({ immediate: true });
    return { ok: true, freePullTickets: state.gachaState.freePullTickets };
  }

  function hasClaimableDailyMission() {
    const dm = ensureDailyMissions();
    if (dm.missions.some((m) => m.progress >= m.target && !m.claimed)) return true;
    if (!dm.allClearClaimed && dm.missions.every((m) => m.progress >= m.target)) return true;
    return false;
  }

  // ==================== 랭킹 고유 ID · 기기 UUID · QR 매장 인증 · 프로필 · 주간 점수 · 일일 응원 · 세이브 백업 ====================
  const DEVICE_UUID_KEY = 'coffeebrew_device_uuid_v1';

  function getDeviceUuid() {
    try {
      const saved = localStorage.getItem(DEVICE_UUID_KEY);
      if (saved && saved.trim().length >= 8) return saved.trim().slice(0, 64);
    } catch {
      // ignore
    }
    let nextId = '';
    try {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        nextId = crypto.randomUUID();
      }
    } catch {
      // ignore
    }
    if (!nextId) {
      nextId = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 10)}`;
    }
    try {
      localStorage.setItem(DEVICE_UUID_KEY, nextId);
    } catch {
      // ignore
    }
    return nextId;
  }

  function isQrVerified() {
    return Boolean(state && state.profile && state.profile.isVerified);
  }

  function markQrVerified(source = 'brewlab') {
    if (!state.profile || typeof state.profile !== 'object') {
      state.profile = { nickname: '', region: '진안읍', town: '진안읍', registered: false };
    }
    const already = Boolean(state.profile.isVerified);
    state.profile.isVerified = true;
    state.profile.verifiedSource = String(source || 'brewlab').trim().slice(0, 24);
    if (!state.profile.verifiedAt) state.profile.verifiedAt = Date.now();
    save({ immediate: true });
    return { ok: true, newlyVerified: !already, source: state.profile.verifiedSource };
  }

  function getPlayerId() {
    if (!state.player_id || typeof state.player_id !== 'string' || state.player_id.trim().length < 2) {
      state.player_id = generatePlayerId();
      save();
    }
    return state.player_id;
  }

  function hasMeaningfulGuestProgress() {
    return Boolean(
      state.highestStage >= 2 ||
      state.clearedStages >= 1 ||
      state.buildingStage >= 1 ||
      (Array.isArray(state.placedFurniture) && state.placedFurniture.length > 0)
    );
  }

  function applyCloudSaveData(cloudSaveObj, accountMeta = {}) {
    const validRegions = Array.isArray(PROFILE_REGIONS) && PROFILE_REGIONS.length ? PROFILE_REGIONS : JINAN_REGIONS;
    const prevVerified = Boolean(state && state.profile && state.profile.isVerified);
    const prevVerifiedSource = (state && state.profile && state.profile.verifiedSource) || '';
    const prevVerifiedAt = (state && state.profile && state.profile.verifiedAt) || 0;
    const base =
      cloudSaveObj && typeof cloudSaveObj === 'object' && Object.keys(cloudSaveObj).length > 0
        ? { ...cloudSaveObj }
        : { ...state };
    const cleanId = String(accountMeta.user_id || base.player_id || getPlayerId()).trim().toLowerCase();
    const cleanTown = validRegions.includes(accountMeta.town)
      ? accountMeta.town
      : (base.profile && validRegions.includes(base.profile.town || base.profile.region)
          ? (base.profile.town || base.profile.region)
          : '진안읍');
    const cleanNick = String(
      accountMeta.nickname || (base.profile && base.profile.nickname) || cleanId
    ).trim().slice(0, 12);

    base.player_id = cleanId;
    base.profile = {
      nickname: cleanNick,
      region: cleanTown,
      town: cleanTown,
      registered: true,
      isVerified: Boolean((base.profile && base.profile.isVerified) || prevVerified),
      verifiedSource: (base.profile && base.profile.verifiedSource) || prevVerifiedSource,
      verifiedAt: Math.max(Number(base.profile && base.profile.verifiedAt) || 0, prevVerifiedAt)
    };
    localStorage.setItem(GAME_CONFIG.storageKey, JSON.stringify(base));
    load();
    if (global.CBAvatarConfig && typeof global.CBAvatarConfig.loadAvatarState === 'function') {
      global.CBAvatarConfig.loadAvatarState();
    }
    save({ immediate: true });
    return state;
  }

  function ensureWeeklyRecord() {
    const curWeek = getCurrentWeekIndex();
    const curWeekKey = getKstWeekKey();
    if (!state.weeklyRecord || state.weeklyRecord.weekKey !== curWeekKey) {
      // 주간 시즌 키가 바뀌면 주간 랭킹 점수만 0으로 초기화 (매장·건물·골드·원두·최고스테이지는 절대 유지!)
      state.weeklyRecord = { weekKey: curWeekKey, weekIndex: curWeek, bestStage: 1, weeklyScore: 0, scoreMode: 'cumulative' };
      save();
    } else if (state.weeklyRecord.scoreMode !== 'cumulative') {
      // 무제한 누적 합산 체계(v119)로 전환 (기존 점수 보존)
      state.weeklyRecord.weeklyScore = Math.max(0, Math.floor(Number(state.weeklyRecord.weeklyScore) || 0));
      state.weeklyRecord.scoreMode = 'cumulative';
      save();
    }
    return state.weeklyRecord;
  }

  function updateProfile(nickname, region) {
    const validRegions = Array.isArray(PROFILE_REGIONS) && PROFILE_REGIONS.length ? PROFILE_REGIONS : JINAN_REGIONS;
    const cleanNick = String(nickname || '').trim().slice(0, 12);
    if (cleanNick.length < 1) {
      return { ok: false, reason: '닉네임을 1~12자로 입력해 주세요!' };
    }
    const cleanTown = validRegions.includes(region) ? region : '진안읍';
    const prev = state.profile || {};
    state.profile = {
      ...prev,
      nickname: cleanNick,
      region: cleanTown,
      town: cleanTown,
      registered: true
    };
    getPlayerId();
    save();
    return { ok: true, profile: state.profile, player_id: state.player_id };
  }

  function recordWeeklyPuzzleScore(stageNum, runScore) {
    const wr = ensureWeeklyRecord();
    const safeRun = Math.max(0, Math.round(Number(runScore) || 0));
    // v119: 상한 없는 무제한 누적 합산 (플레이하는 만큼 끝없이 상승)
    wr.weeklyScore = Math.max(0, Math.floor(Number(wr.weeklyScore) || 0)) + safeRun;
    wr.scoreMode = 'cumulative';
    if (stageNum > wr.bestStage) wr.bestStage = stageNum;
    save({ immediate: true });
    return wr;
  }

  function ensureMonthlyEvent() {
    if (!state.monthlyEvent || typeof state.monthlyEvent !== 'object') {
      state.monthlyEvent = createDefaultState().monthlyEvent;
    }
    const me = state.monthlyEvent;
    const curMonth = CBConfig.getKstMonthKey();
    if (me.monthKey !== curMonth) {
      // 월 롤오버: 점수만 초기화, 사연·지역 설정은 유지
      me.prevMonthKey = me.monthKey || '';
      me.monthKey = curMonth;
      me.monthlyScore = 0;
      me.dailyBestDay = '';
      me.dailyBestScore = 0;
      me.serverScore = 0;
      me.pendingDelta = 0;
      save();
    }
    return me;
  }

  // v119: 상한 없는 월간 누적 점수 합산 (매 판 획득 점수 즉시 누적)
  function recordMonthlyPuzzleScore(runScore) {
    const me = ensureMonthlyEvent();
    const safeRun = Math.max(0, Math.round(Number(runScore) || 0));
    if (safeRun <= 0) {
      return { gained: 0, monthlyScore: me.monthlyScore };
    }
    const today = CBConfig.getKstDateKey();
    if (me.dailyBestDay !== today) {
      me.dailyBestDay = today;
      me.dailyBestScore = 0;
    }
    me.dailyBestScore = Math.max(me.dailyBestScore || 0, safeRun);
    me.monthlyScore = Math.max(0, Math.floor(Number(me.monthlyScore) || 0)) + safeRun;
    me.pendingDelta = Math.max(0, Math.floor(Number(me.pendingDelta) || 0)) + safeRun;
    save({ immediate: true });
    return { gained: safeRun, monthlyScore: me.monthlyScore };
  }

  function setMonthlyDispatchInfo(raw) {
    const me = ensureMonthlyEvent();
    const src = raw && typeof raw === 'object' ? raw : {};
    const validRegions = Array.isArray(PROFILE_REGIONS) && PROFILE_REGIONS.length ? PROFILE_REGIONS : JINAN_REGIONS;
    const placeRaw = src.targetPlace !== undefined ? src.targetPlace : src.dispatchPlace;
    const place = String(placeRaw || '').trim().slice(0, 20);
    const note = src.dispatchNote !== undefined ? String(src.dispatchNote || '').trim().slice(0, 35) : (me.dispatchNote || '');
    const contact = src.deliveryContact !== undefined ? String(src.deliveryContact || '').trim().slice(0, 40) : (me.deliveryContact || '');
    if (place && /[0-9]{2,4}-?[0-9]{3,4}-?[0-9]{4}/.test(place)) {
      return { ok: false, reason: '출장지에는 전화번호를 적을 수 없습니다. 연락처 칸에 입력해 주세요.' };
    }
    if (note && /[0-9]{2,4}-?[0-9]{3,4}-?[0-9]{4}/.test(note)) {
      return { ok: false, reason: '사연에는 전화번호를 적을 수 없습니다.' };
    }
    if (src.region && validRegions.includes(src.region)) {
      if (!state.profile || typeof state.profile !== 'object') {
        state.profile = { nickname: '', region: src.region, town: src.region, registered: false };
      } else {
        state.profile.region = src.region;
        state.profile.town = src.region;
      }
      me.isJinanLocal = src.region !== '진안 방문객';
    } else if (typeof src.isJinanLocal === 'boolean') {
      me.isJinanLocal = src.isJinanLocal;
    }
    me.dispatchPlace = place;
    me.dispatchNote = note;
    if (src.deliveryContact !== undefined) {
      me.deliveryContact = contact;
    }
    save({ immediate: true });
    return { ok: true, monthlyEvent: { ...me } };
  }

  function getMonthlyEvent() {
    return { ...ensureMonthlyEvent() };
  }

  // ==================== 이웃 카페 일일 하트(♥) 응원 (KST 00:00 초기화, 하루 최대 5회 / 카페당 1회) ====================
  const DAILY_CHEER_MAX = 5;
  const CHEER_REWARD_GOLD = 500;
  const CHEER_REWARD_BEANS = 3;
  const CHEER_ALLCLEAR_GOLD = 1000;

  function readTodayLikedSet() {
    const today = getKstDateKey();
    try {
      const raw = localStorage.getItem(CAFE_LIKES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.dateKey === today && Array.isArray(parsed.ids)) {
          return new Set(parsed.ids.map((id) => String(id)));
        }
      }
    } catch {
      // ignore
    }
    return new Set();
  }

  function ensureDailyCheer() {
    const today = getKstDateKey();
    if (!state.dailyCheer || state.dailyCheer.dateKey !== today) {
      state.dailyCheer = {
        dateKey: today,
        likedTargetsToday: [],
        allClearClaimed: false
      };
    }
    if (!Array.isArray(state.dailyCheer.likedTargetsToday)) {
      state.dailyCheer.likedTargetsToday = [];
    }
    // 로컬 CAFE_LIKES_KEY와 병합해 중복 응원 차단 일관성 유지
    const legacySet = readTodayLikedSet();
    legacySet.forEach((id) => {
      if (!state.dailyCheer.likedTargetsToday.includes(id)) {
        state.dailyCheer.likedTargetsToday.push(id);
      }
    });
    return state.dailyCheer;
  }

  function getDailyCheerStatus() {
    const dc = ensureDailyCheer();
    const used = Math.min(DAILY_CHEER_MAX, dc.likedTargetsToday.length);
    return {
      dateKey: dc.dateKey,
      used,
      max: DAILY_CHEER_MAX,
      remaining: Math.max(0, DAILY_CHEER_MAX - used),
      likedTargetsToday: [...dc.likedTargetsToday],
      allClearClaimed: Boolean(dc.allClearClaimed)
    };
  }

  function hasLikedCafeToday(targetPlayerId) {
    if (!targetPlayerId) return false;
    const key = String(targetPlayerId);
    const dc = ensureDailyCheer();
    return dc.likedTargetsToday.includes(key) || readTodayLikedSet().has(key);
  }

  function canCheerCafeToday(targetPlayerId) {
    if (!targetPlayerId) return { ok: false, reason: '대상 카페를 찾을 수 없어요.' };
    const status = getDailyCheerStatus();
    if (hasLikedCafeToday(targetPlayerId)) {
      return { ok: false, reason: '오늘은 이미 응원한 카페예요! 내일 다시 응원해 주세요 ♥', remaining: status.remaining };
    }
    if (status.remaining <= 0) {
      return {
        ok: false,
        reason: `오늘의 응원 횟수(${DAILY_CHEER_MAX}/${DAILY_CHEER_MAX})를 모두 사용했어요! 내일 자정(KST)에 초기화됩니다.`,
        remaining: 0
      };
    }
    return { ok: true, remaining: status.remaining };
  }

  function markCafeLikedToday(targetPlayerId) {
    if (!targetPlayerId) return;
    const key = String(targetPlayerId);
    const today = getKstDateKey();
    const dc = ensureDailyCheer();
    if (!dc.likedTargetsToday.includes(key)) {
      dc.likedTargetsToday.push(key);
    }
    const set = readTodayLikedSet();
    set.add(key);
    try {
      localStorage.setItem(CAFE_LIKES_KEY, JSON.stringify({ dateKey: today, ids: [...set] }));
    } catch {
      // ignore
    }
  }

  function recordCafeCheerReward(targetPlayerId) {
    const key = String(targetPlayerId || '');
    if (!key) return { ok: false, reason: '대상 카페를 찾을 수 없어요.' };
    const dc = ensureDailyCheer();
    if (dc.likedTargetsToday.includes(key)) {
      return { ok: false, reason: '오늘은 이미 응원한 카페예요!' };
    }
    if (dc.likedTargetsToday.length >= DAILY_CHEER_MAX) {
      return { ok: false, reason: '오늘의 응원 횟수(5/5)를 모두 사용했어요!' };
    }

    markCafeLikedToday(key);
    state.gold += CHEER_REWARD_GOLD;
    state.beans += CHEER_REWARD_BEANS;

    let allClearBonus = 0;
    if (dc.likedTargetsToday.length >= DAILY_CHEER_MAX && !dc.allClearClaimed) {
      dc.allClearClaimed = true;
      allClearBonus = CHEER_ALLCLEAR_GOLD;
      state.gold += allClearBonus;
    }

    save();
    const nextStatus = getDailyCheerStatus();
    return {
      ok: true,
      goldGain: CHEER_REWARD_GOLD,
      beansGain: CHEER_REWARD_BEANS,
      allClearBonus,
      totalGoldGain: CHEER_REWARD_GOLD + allClearBonus,
      used: nextStatus.used,
      max: nextStatus.max,
      remaining: nextStatus.remaining
    };
  }

  function syncReceivedNeighborLikes(weekKey, remoteLikesCount) {
    const wk = String(weekKey || getKstWeekKey());
    const count = Math.max(0, Math.floor(Number(remoteLikesCount) || 0));
    if (!state.syncedNeighborLikes || state.syncedNeighborLikes.weekKey !== wk) {
      state.syncedNeighborLikes = { weekKey: wk, count: 0 };
    }
    const prev = Math.max(0, Number(state.syncedNeighborLikes.count) || 0);
    if (count > prev) {
      const delta = Math.min(200, count - prev);
      state.syncedNeighborLikes.count = count;
      state.hearts = (Number(state.hearts) || 0) + delta;
      save();
      return delta;
    }
    return 0;
  }

  function getRepresentativeSignatureMenu() {
    let best = MENU_CATALOG[0];
    let bestScore = -1;
    MENU_CATALOG.forEach((m, idx) => {
      const ms = state.menus && state.menus[m.id];
      if (!ms || !ms.unlocked) return;
      const score = (Number(ms.level) || 1) * 10 + idx * 3;
      if (score >= bestScore) {
        bestScore = score;
        best = m;
      }
    });
    return best ? `${best.icon || '☕'} ${best.name}` : '☕ 진안 아메리카노';
  }

  function getInteriorRankingScore() {
    const m = getMetrics();
    const owned = (state.gachaState && state.gachaState.ownedSpecials) || {};
    let specialStarPts = 0;
    Object.keys(owned).forEach((id) => {
      const def = SPECIAL_MAP[id];
      const info = getOwnedSpecial(id);
      if (!info) return;
      const weight = def && def.isLimited ? 320 : 90;
      specialStarPts += info.stars * weight;
    });
    return m.cafeLevel.level * 250 + m.interiorScore * 10 + specialStarPts + (state.deckLevel - 1) * 180;
  }

  // ==================== 백업 코드 무결성 강화 (GW1.<솔트 서명>.<Base64> + 구버전 CB1- 하위 호환) ====================
  const BACKUP_SIGN_SALT = 'gowon3x3::jinan-coffeebrew::integrity-v1::9f7a2c';

  function fnv1aHex(str) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
  }

  // 솔트 결합 이중 라운드 64-bit 서명 해시 (임의 숫자 변조 시 즉시 불일치 차단)
  function signBackupPayload(jsonStr) {
    const saltedA = `${BACKUP_SIGN_SALT}|A|${jsonStr.length}|${jsonStr}`;
    const saltedB = `${jsonStr}|B|${BACKUP_SIGN_SALT}|${jsonStr.length ^ 0x5a5a}`;
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < saltedA.length; i++) {
      const ch = saltedA.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193);
      h1 = (h1 << 7) | (h1 >>> 25);
    }
    for (let i = 0; i < saltedB.length; i++) {
      const ch = saltedB.charCodeAt(i);
      h2 = Math.imul(h2 ^ ch, 0x85ebca6b);
      h2 ^= h2 >>> 13;
      h2 = Math.imul(h2, 0xc2b2ae35);
    }
    // 2차 교차 혼합
    const mix1 = (h1 ^ Math.imul(h2, 0x27d4eb2d)) >>> 0;
    const mix2 = (h2 ^ Math.imul(h1, 0x165667b1)) >>> 0;
    return mix1.toString(16).padStart(8, '0') + mix2.toString(16).padStart(8, '0');
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function base64ToUtf8(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function validateRestoredBackupData(dataObj) {
    if (!dataObj || typeof dataObj !== 'object') return false;
    const gold = Number(dataObj.gold ?? 0);
    const beans = Number(dataObj.beans ?? 0);
    const bStage = Number(dataObj.buildingStage ?? 0);
    const deckLv = Number(dataObj.deckLevel ?? 1);
    const highest = Number(dataObj.highestStage ?? 1);
    const maxBStage = Math.max(4, (BUILDING_STAGES && BUILDING_STAGES.length ? BUILDING_STAGES.length - 1 : 6));
    if (!Number.isFinite(gold) || gold < 0 || gold > 9999999999) return false;
    if (!Number.isFinite(beans) || beans < 0 || beans > 99999999) return false;
    if (!Number.isFinite(bStage) || bStage < 0 || bStage > maxBStage) return false;
    if (!Number.isFinite(deckLv) || deckLv < 1 || deckLv > 5) return false;
    if (!Number.isFinite(highest) || highest < 1 || highest > 9999) return false;
    if (typeof dataObj.secondFloorItems !== 'undefined') {
      if (!dataObj.secondFloorItems || typeof dataObj.secondFloorItems !== 'object' || Array.isArray(dataObj.secondFloorItems)) {
        return false;
      }
      for (const k of Object.keys(dataObj.secondFloorItems)) {
        const v = Number(dataObj.secondFloorItems[k]);
        if (!Number.isFinite(v) || v < 0 || v > 5) return false;
      }
    }
    if (typeof dataObj.floor2Equipments !== 'undefined') {
      if (!dataObj.floor2Equipments || typeof dataObj.floor2Equipments !== 'object' || Array.isArray(dataObj.floor2Equipments)) {
        return false;
      }
      for (const k of Object.keys(dataObj.floor2Equipments)) {
        const v = Number(dataObj.floor2Equipments[k]);
        if (!Number.isFinite(v) || v < 0 || v > 5) return false;
      }
    }
    if (typeof dataObj.terraceThemes !== 'undefined') {
      if (!dataObj.terraceThemes || typeof dataObj.terraceThemes !== 'object' || Array.isArray(dataObj.terraceThemes)) {
        return false;
      }
    }
    if (typeof dataObj.terraceDecors !== 'undefined') {
      if (!dataObj.terraceDecors || typeof dataObj.terraceDecors !== 'object' || Array.isArray(dataObj.terraceDecors)) {
        return false;
      }
    }
    if (typeof dataObj.beanMarketCount !== 'undefined') {
      const bmc = Number(dataObj.beanMarketCount);
      if (!Number.isFinite(bmc) || bmc < 0 || bmc > 999999) return false;
    }
    if (typeof dataObj.gachaStampPiece !== 'undefined') {
      const sp = Number(dataObj.gachaStampPiece);
      if (!Number.isFinite(sp) || sp < 0 || sp > 999999) return false;
    }
    return true;
  }

  function exportBackupCode() {
    const validRegions = Array.isArray(PROFILE_REGIONS) && PROFILE_REGIONS.length ? PROFILE_REGIONS : JINAN_REGIONS;
    const pid = getPlayerId();
    const prof = state.profile || { nickname: '', region: '진안읍', town: '진안읍' };
    const town = validRegions.includes(prof.town || prof.region) ? (prof.town || prof.region) : '진안읍';
    save();
    const payload = {
      v: 3,
      savedAt: Date.now(),
      player_id: pid,
      nickname: prof.nickname || '',
      town,
      data: state
    };
    const jsonStr = JSON.stringify(payload);
    const sig = signBackupPayload(jsonStr);
    const b64 = utf8ToBase64(jsonStr);
    return `GW1.${sig}.${b64}`;
  }

  function importBackupCode(rawCode) {
    const TAMPER_MSG = '변조되었거나 손상된 백업 코드입니다.';
    try {
      const trimmed = String(rawCode || '').trim().replace(/\s+/g, '');
      let jsonStr = '';

      if (trimmed.startsWith('GW1.')) {
        // 신규 강화 포맷: GW1.<16-hex salted signature>.<base64>
        const parts = trimmed.split('.');
        if (parts.length !== 3 || !/^[0-9a-f]{16}$/i.test(parts[1])) {
          return { ok: false, reason: TAMPER_MSG };
        }
        const expectedSig = parts[1].toLowerCase();
        jsonStr = base64ToUtf8(parts[2]);
        const actualSig = signBackupPayload(jsonStr);
        if (actualSig !== expectedSig) {
          return { ok: false, reason: TAMPER_MSG };
        }
      } else if (trimmed.startsWith('CB1-')) {
        // 레거시 하위 호환 파서 (구버전 v1.0 CB1-... 정상 백업 코드 복구 지원)
        const parts = trimmed.split('-');
        if (parts.length < 3 || !/^[0-9a-f]{8}$/i.test(parts[1])) {
          return { ok: false, reason: TAMPER_MSG };
        }
        const expectedChk = parts[1].toLowerCase();
        const b64 = parts.slice(2).join('-');
        jsonStr = base64ToUtf8(b64);
        const actualChk = fnv1aHex(jsonStr);
        if (actualChk !== expectedChk) {
          return { ok: false, reason: TAMPER_MSG };
        }
      } else {
        return { ok: false, reason: '올바른 커피브루 백업 코드(GW1... 또는 구버전 CB1-...) 형식이 아니에요.' };
      }

      const parsed = JSON.parse(jsonStr);
      if (!parsed || !parsed.data || typeof parsed.data !== 'object' || !validateRestoredBackupData(parsed.data)) {
        return { ok: false, reason: TAMPER_MSG };
      }

      // 최상위 랭킹 계정 정보(player_id, nickname, town) 병합 -> 기기 이전 후에도 동일 랭킹 계정 유지
      const restored = { ...parsed.data };
      if (typeof parsed.player_id === 'string' && parsed.player_id.trim().length >= 2) {
        restored.player_id = parsed.player_id.trim();
      }
      if (parsed.nickname || parsed.town) {
        const validRegions = Array.isArray(PROFILE_REGIONS) && PROFILE_REGIONS.length ? PROFILE_REGIONS : JINAN_REGIONS;
        const oldProf = restored.profile || {};
        const t = validRegions.includes(parsed.town || oldProf.town || oldProf.region)
          ? (parsed.town || oldProf.town || oldProf.region)
          : '진안읍';
        const n = String(parsed.nickname || oldProf.nickname || '').trim().slice(0, 12);
        restored.profile = {
          ...oldProf,
          nickname: n,
          region: t,
          town: t,
          registered: Boolean(n.length >= 1)
        };
      }
      localStorage.setItem(GAME_CONFIG.storageKey, JSON.stringify(restored));
      load();
      return { ok: true, state };
    } catch {
      return { ok: false, reason: TAMPER_MSG };
    }
  }

  function exchangeStampForSpecial(specialId) {
    const cfg = GAME_CONFIG.GACHA;
    const item = WEEKLY_GACHA_POOL.find((x) => x.id === specialId);
    if (!item) return { ok: false, reason: '존재하지 않는 한정 구조물입니다.' };
    if (state.gachaState.stamps < cfg.stampExchangeCost) {
      return {
        ok: false,
        reason: `황금 스탬프가 부족해요! (필요: ${cfg.stampExchangeCost}개 / 보유: ${state.gachaState.stamps}개)`
      };
    }
    const existing = getOwnedSpecial(specialId);
    if (existing && existing.stars >= 5) {
      return { ok: false, reason: '이미 ★5 만렙을 달성한 구조물입니다!' };
    }
    state.gachaState.stamps -= cfg.stampExchangeCost;
    const grant = grantSpecialCopy(item);
    save({ immediate: true });
    return { ok: true, item, grant };
  }

  // 스탬프 교환소 졸업자용 영구 명예 보상 무한 교환 (황금 스탬프 10개 -> ✨영구 분위기 +30 & 명예 후원 배지 강화, 원두 지급 없음)
  function exchangeStampForHonor() {
    const cfg = GAME_CONFIG.GACHA;
    const cost = cfg.honorStampExchangeCost || 10;
    const vibeGain = cfg.honorStampVibeBonus || 30;
    if (state.gachaState.stamps < cost) {
      return {
        ok: false,
        reason: `황금 스탬프가 부족해요! (필요: ${cost}개 / 보유: ${state.gachaState.stamps}개)`
      };
    }
    state.gachaState.stamps -= cost;
    state.gachaHonorPlaqueLv = Math.max(0, Math.floor(Number(state.gachaHonorPlaqueLv) || 0)) + 1;
    save({ immediate: true });
    return {
      ok: true,
      cost,
      vibeGain,
      newLv: state.gachaHonorPlaqueLv,
      totalVibeBonus: state.gachaHonorPlaqueLv * vibeGain,
      remainStamps: state.gachaState.stamps
    };
  }

  function recallPlacedFurniture(uid) {
    const idx = state.placedFurniture.findIndex((p) => p.uid === uid);
    if (idx < 0) return false;
    state.placedFurniture.splice(idx, 1);
    save();
    return true;
  }

  function removePlacedFurniture(uid) {
    const idx = state.placedFurniture.findIndex((p) => p.uid === uid);
    if (idx < 0) return { ok: false };
    const pf = state.placedFurniture[idx];
    const def = ALL_FURNITURE_MAP[pf.itemId];
    state.placedFurniture.splice(idx, 1);
    if (def && def.isSpecial) {
      save();
      return { ok: true, isSpecial: true, def, refundBeans: 0, refundGold: 0 };
    }
    const refundBeans = def && def.beanCost ? Math.round(def.beanCost * 0.8) : 0;
    const refundGold = def && def.goldCost ? Math.round(def.goldCost * 0.8) : 0;
    state.beans += refundBeans;
    state.gold += refundGold;
    save();
    return { ok: true, isSpecial: false, def, refundBeans, refundGold };
  }

  // ==================== 일일 할증형 진안고원 원두 도매 경매장 (00:00 KST 단가 초기화) ====================
  function ensureBeanMarketDaily(nowMs = Date.now()) {
    const todayKey = getKstDateKey(nowMs);
    const curCount = Number(state.beanMarketCount);
    const validCount = Number.isFinite(curCount) && curCount >= 0 ? Math.min(999999, Math.floor(curCount)) : 0;
    if (state.beanMarketDate !== todayKey) {
      state.beanMarketDate = todayKey;
      state.beanMarketCount = 0;
      save();
      return true;
    }
    if (state.beanMarketCount !== validCount) {
      state.beanMarketCount = validCount;
      save();
    }
    return false;
  }

  function getBeanMarketStatus(nowMs = Date.now()) {
    ensureBeanMarketDaily(nowMs);
    const c = BEAN_MARKET_CONFIG;
    const count = Math.max(0, Math.floor(Number(state.beanMarketCount) || 0));
    const nextOrder = count + 1;
    const cost1 = getBulkBeanCost(count, 1);
    const cost5 = getBulkBeanCost(count, c.bulkPackCount);
    const megaPacks = c.megaPackCount || 10;
    const cost10 = getBulkBeanCost(count, megaPacks);
    const countdown = getKstMidnightCountdown(nowMs);
    const curGold = Math.max(0, Math.floor(Number(state.gold) || 0));
    const curBeans = Math.max(0, Math.floor(Number(state.beans) || 0));

    let tierKey = 'retail';
    let tierBadge = `🟢 초반 소매 구간 (${nextOrder}회차 · 1포대 +${c.beansPerPack}개)`;
    if (nextOrder >= 9) {
      tierKey = 'whale';
      tierBadge = `🔥 큰손 복리 경매 구간 (오늘 ${count}포대 매입 · 1.65배 할증 중)`;
    } else if (nextOrder >= 6) {
      tierKey = 'premium';
      tierBadge = `🟠 복리 경매 할증 구간 (오늘 ${count}포대 매입 · 회당 ×1.65)`;
    } else if (nextOrder >= 3) {
      tierKey = 'wholesale';
      tierBadge = `🟡 일반 도매 구간 (오늘 ${count}포대 매입 · 1포대 +${c.beansPerPack}개)`;
    }

    return {
      dateKey: state.beanMarketDate,
      count,
      nextOrder,
      beansPerPack: c.beansPerPack,
      bulkPacks: c.bulkPackCount,
      bulkBeans: c.beansPerPack * c.bulkPackCount,
      megaPacks,
      megaBeans: c.beansPerPack * megaPacks,
      cost1,
      cost5,
      cost10,
      canAfford1: curGold >= cost1,
      canAfford5: curGold >= cost5,
      canAfford10: curGold >= cost10,
      confirmThreshold: c.confirmGoldThreshold || 1000000,
      tierKey,
      tierBadge,
      countdownText: countdown.text,
      gold: curGold,
      beans: curBeans
    };
  }

  function buyBeanMarketPacks(packs = 1) {
    ensureBeanMarketDaily(Date.now());
    const c = BEAN_MARKET_CONFIG;
    const nPacks = Number(packs);
    const megaPacks = c.megaPackCount || 10;
    const safePacks = nPacks === megaPacks ? megaPacks : nPacks === c.bulkPackCount ? c.bulkPackCount : 1;
    const curCount = Math.max(0, Math.floor(Number(state.beanMarketCount) || 0));
    const totalCost = getBulkBeanCost(curCount, safePacks);
    const curGold = Number(state.gold) || 0;

    if (!Number.isFinite(totalCost) || totalCost <= 0) {
      return { ok: false, reason: '유효하지 않은 경매 단가입니다.' };
    }
    if (curGold < totalCost) {
      return {
        ok: false,
        reason: `골드가 부족해요! (필요 🪙 ${formatKoreanGold(totalCost)} / 보유 🪙 ${formatKoreanGold(curGold)})`
      };
    }

    const addedBeans = safePacks * c.beansPerPack;
    state.gold = Math.max(0, Math.round(curGold - totalCost));
    state.beans = Math.max(0, Math.round((Number(state.beans) || 0) + addedBeans));
    state.beanMarketDate = getKstDateKey();
    state.beanMarketCount = curCount + safePacks;
    save({ immediate: true });

    return {
      ok: true,
      packs: safePacks,
      addedBeans,
      totalCost,
      newCount: state.beanMarketCount,
      beans: state.beans,
      gold: state.gold
    };
  }

  // ==================== Phase 1: 실내 5대 바리스타 설비 버프 & 업그레이드 ====================
  function getInteriorBuffs() {
    const eq = state.interiorEquipments || { roaster: 0, grinder: 0, machine: 0, brewing: 0, deli: 0 };
    const lvOf = (id) => Math.max(0, Math.min(5, Math.floor(Number(eq[id]) || 0)));
    const specOf = (id, lv) => {
      const def = INTERIOR_EQUIPMENT_MAP[id];
      return def && lv > 0 ? def.levels[lv - 1] : null;
    };

    const rLv = lvOf('roaster');
    const gLv = lvOf('grinder');
    const mLv = lvOf('machine');
    const bLv = lvOf('brewing');
    const dLv = lvOf('deli');

    const totalLevel = rLv + gLv + mLv + bLv + dLv;
    const dSpec = specOf('deli', dLv);

    return {
      levels: { roaster: rLv, grinder: gLv, machine: mLv, brewing: bLv, deli: dLv },
      totalLevel,
      maxTotalLevel: 25,
      isMasterFlagship: totalLevel >= 25,
      puzzleBeanBonusPct: specOf('roaster', rLv) ? specOf('roaster', rLv).value : 0,
      speedReductionPct: specOf('grinder', gLv) ? specOf('grinder', gLv).value : 0,
      drinkPriceBonusPct: specOf('machine', mLv) ? specOf('machine', mLv).value : 0,
      vibeBonus: specOf('brewing', bLv) ? specOf('brewing', bLv).value : 0,
      brunchSetChance: dSpec ? dSpec.value : 0,
      truckGoldBonusPct: dSpec ? (dSpec.truckBonus || dLv * 0.1) : 0
    };
  }

  function upgradeInteriorEquipment(equipId) {
    const def = INTERIOR_EQUIPMENT_MAP[equipId];
    if (!def) return { ok: false, reason: '알 수 없는 설비입니다.' };
    if (state.buildingStage < 2) {
      return { ok: false, reason: '건축 2단계(옐로우 컨테이너) 완공 후 실내 설비를 설치할 수 있어요!' };
    }
    if (!state.interiorEquipments) {
      state.interiorEquipments = { roaster: 0, grinder: 0, machine: 0, brewing: 0, deli: 0 };
    }
    const curLv = Math.max(0, Math.min(5, Math.floor(Number(state.interiorEquipments[equipId]) || 0)));
    if (curLv >= 5) {
      return { ok: false, reason: '이미 Lv.5 최고 마스터 등급이에요!' };
    }

    const nextSpec = def.levels[curLv];
    const lackGold = state.gold < nextSpec.goldCost;
    const lackBeans = state.beans < nextSpec.beanCost;
    if (lackGold || lackBeans) {
      const missing = lackGold && lackBeans ? 'both' : lackBeans ? 'beans' : 'gold';
      const needTxt =
        missing === 'both'
          ? `골드(${nextSpec.goldCost.toLocaleString()}G)와 원두(${nextSpec.beanCost}개)가 모두 부족해요!`
          : missing === 'beans'
            ? `원두가 ${nextSpec.beanCost - Math.floor(state.beans)}개 부족해요! 사천성 퍼즐에서 원두를 모아보세요!`
            : `골드가 ${(nextSpec.goldCost - Math.floor(state.gold)).toLocaleString()}G 부족해요!`;
      return { ok: false, missing, reason: needTxt, nextSpec };
    }

    state.gold -= nextSpec.goldCost;
    state.beans -= nextSpec.beanCost;
    state.interiorEquipments[equipId] = curLv + 1;
    save({ immediate: true });
    const buffs = getInteriorBuffs();
    return {
      ok: true,
      equip: def,
      newLevel: curLv + 1,
      tierSpec: nextSpec,
      justMasteredAll: buffs.isMasterFlagship
    };
  }

  // ==================== 본점 [🏠 내부 바] 2층 루프탑 & 야외 테라스 통합 버프·업그레이드·꾸미기 ====================
  function ensureSecondFloorContainers() {
    if (!state.floor2Equipments || typeof state.floor2Equipments !== 'object' || Array.isArray(state.floor2Equipments)) {
      state.floor2Equipments = Object.fromEntries((FLOOR2_EQUIPMENTS || []).map((eq) => [eq.id, 0]));
    }
    if (!state.terraceThemes || typeof state.terraceThemes !== 'object' || Array.isArray(state.terraceThemes)) {
      state.terraceThemes = {
        ownedFloors: ['wood_basic'],
        activeFloor: 'wood_basic',
        ownedRailings: ['iron_basic'],
        activeRailing: 'iron_basic'
      };
    }
    if (!Array.isArray(state.terraceThemes.ownedFloors) || !state.terraceThemes.ownedFloors.includes('wood_basic')) {
      state.terraceThemes.ownedFloors = ['wood_basic', ...(Array.isArray(state.terraceThemes.ownedFloors) ? state.terraceThemes.ownedFloors : [])];
    }
    if (!Array.isArray(state.terraceThemes.ownedRailings) || !state.terraceThemes.ownedRailings.includes('iron_basic')) {
      state.terraceThemes.ownedRailings = ['iron_basic', ...(Array.isArray(state.terraceThemes.ownedRailings) ? state.terraceThemes.ownedRailings : [])];
    }
    if (!state.terraceThemes.ownedFloors.includes(state.terraceThemes.activeFloor)) {
      state.terraceThemes.activeFloor = 'wood_basic';
    }
    if (!state.terraceThemes.ownedRailings.includes(state.terraceThemes.activeRailing)) {
      state.terraceThemes.activeRailing = 'iron_basic';
    }
    if (!state.terraceDecors || typeof state.terraceDecors !== 'object' || Array.isArray(state.terraceDecors)) {
      state.terraceDecors = { owned: {}, placed: {} };
    }
    if (!state.terraceDecors.owned || typeof state.terraceDecors.owned !== 'object') {
      state.terraceDecors.owned = {};
    }
    if (!state.terraceDecors.placed || typeof state.terraceDecors.placed !== 'object') {
      state.terraceDecors.placed = {};
    }
  }

  function getSecondFloorBuffs() {
    ensureSecondFloorContainers();
    // 내부 바(건축 2단계 이상)가 열린 모든 계정에서 2층 루프탑 & 야외 테라스 즉시 개방!
    const unlocked = (Number(state.buildingStage) || 0) >= 2;
    const eqRaw = state.floor2Equipments || {};
    const tt = state.terraceThemes;
    const td = state.terraceDecors;

    const levels = {};
    let equipTotalLevel = 0;
    let equipVibeBonus = 0;
    let menuPriceBonusPct = 0;
    let tipBonus = 0;
    let puzzleBeanBonusPct = 0;
    let puzzleBeanFlat = 0;
    let extraSeats = 0;
    let truckGoldBonusPct = 0;
    let brunchSetChanceBonus = 0;

    (FLOOR2_EQUIPMENTS || []).forEach((def) => {
      const lv = Math.max(0, Math.min(5, Math.floor(Number(eqRaw[def.id]) || 0)));
      levels[def.id] = lv;
      equipTotalLevel += lv;
      if (unlocked && lv > 0) {
        const spec = def.levels[lv - 1];
        if (spec) {
          equipVibeBonus += spec.vibe || 0;
          menuPriceBonusPct += spec.menuPricePct || 0;
          tipBonus += spec.tipBonus || 0;
          puzzleBeanBonusPct += spec.puzzleBeanPct || 0;
          puzzleBeanFlat += spec.puzzleBeanFlat || 0;
          extraSeats += spec.extraSeats || 0;
          truckGoldBonusPct += spec.truckBonusPct || 0;
          brunchSetChanceBonus += spec.brunchChance || 0;
        }
      }
    });

    // 카테고리 A: 보유한 모든 테라스 바닥재 & 난간·조명 테마의 영구 분위기 누적 합산
    let themeVibeBonus = 0;
    let themeOwnedCount = 0;
    (TERRACE_FLOOR_THEMES || []).forEach((t) => {
      if (tt.ownedFloors.includes(t.id)) {
        themeOwnedCount += 1;
        if (unlocked) themeVibeBonus += t.vibe || 0;
      }
    });
    (TERRACE_RAILING_THEMES || []).forEach((t) => {
      if (tt.ownedRailings.includes(t.id)) {
        themeOwnedCount += 1;
        if (unlocked) themeVibeBonus += t.vibe || 0;
      }
    });

    // 카테고리 B: 구매한 모든 야외 테라스 감성 소품의 영구 분위기 합산 (배치 OFF 보관 상태에서도 보너스 100% 유지!)
    let decorVibeBonus = 0;
    let decorOwnedCount = 0;
    let decorPlacedCount = 0;
    const ownedDecors = {};
    const placedDecors = {};
    (TERRACE_DECORS || []).forEach((d) => {
      const isOwned = Boolean(td.owned[d.id]);
      const isPlaced = isOwned && td.placed[d.id] !== false;
      ownedDecors[d.id] = isOwned;
      placedDecors[d.id] = isPlaced;
      if (isOwned) {
        decorOwnedCount += 1;
        if (isPlaced) decorPlacedCount += 1;
        if (unlocked) decorVibeBonus += d.vibe || 0;
      }
    });

    const equipMaxLevel = (FLOOR2_EQUIPMENTS ? FLOOR2_EQUIPMENTS.length : 10) * 5; // 50레벨
    const decorTotalCount = TERRACE_DECORS ? TERRACE_DECORS.length : 10;
    const themeTotalCount = (TERRACE_FLOOR_THEMES ? TERRACE_FLOOR_THEMES.length : 4) + (TERRACE_RAILING_THEMES ? TERRACE_RAILING_THEMES.length : 4);
    const isEquipMaster = unlocked && equipTotalLevel >= equipMaxLevel;
    const isDecorMaster = unlocked && decorOwnedCount >= decorTotalCount;
    const isMaster = isEquipMaster;

    let vibeBonus = equipVibeBonus + themeVibeBonus + decorVibeBonus;
    if (isEquipMaster) {
      vibeBonus += SECOND_FLOOR_MASTER_VIBE_BONUS || 150;
    }

    return {
      unlocked,
      levels,
      totalLevel: equipTotalLevel,
      maxTotalLevel: equipMaxLevel,
      equipTotalLevel,
      equipMaxLevel,
      equipVibeBonus,
      themeVibeBonus,
      decorVibeBonus,
      themeOwnedCount,
      themeTotalCount,
      decorOwnedCount,
      decorPlacedCount,
      decorTotalCount,
      isEquipMaster,
      isDecorMaster,
      isMaster,
      masterBonusVibe: isEquipMaster ? (SECOND_FLOOR_MASTER_VIBE_BONUS || 150) : 0,
      showNewBadge: Boolean(unlocked && !state.secondFloorSeenUnlock && equipTotalLevel === 0 && decorOwnedCount === 0),
      vibeBonus,
      menuPriceBonusPct,
      tipBonus,
      puzzleBeanBonusPct,
      puzzleBeanFlat,
      extraSeats,
      truckGoldBonusPct,
      brunchSetChanceBonus,
      activeFloor: tt.activeFloor || 'wood_basic',
      activeRailing: tt.activeRailing || 'iron_basic',
      ownedFloors: [...tt.ownedFloors],
      ownedRailings: [...tt.ownedRailings],
      ownedDecors,
      placedDecors
    };
  }

  function markSecondFloorSeen() {
    if (!state.secondFloorSeenUnlock && (Number(state.buildingStage) || 0) >= 2) {
      state.secondFloorSeenUnlock = true;
      save();
    }
  }

  function upgradeFloor2Equipment(equipId) {
    const def = FLOOR2_EQUIPMENT_MAP && FLOOR2_EQUIPMENT_MAP[equipId];
    if (!def) return { ok: false, reason: '존재하지 않는 2층 설비입니다.' };
    if ((Number(state.buildingStage) || 0) < 2) {
      return {
        ok: false,
        locked: true,
        reason: '🏗️ 건축 2단계(옐로우 컨테이너) 완공 후 2층 설비를 설치할 수 있어요!'
      };
    }
    ensureSecondFloorContainers();
    const curLv = Math.max(0, Math.min(5, Math.floor(Number(state.floor2Equipments[equipId]) || 0)));
    if (curLv >= 5) {
      return { ok: false, reason: '이미 Lv.5 최고 마스터 등급으로 완공된 설비예요!' };
    }

    const prevBuffs = getSecondFloorBuffs();
    const nextSpec = def.levels[curLv];
    const needGold = nextSpec.goldCost || 0;
    const needBeans = nextSpec.beanCost || 0;
    const lackGold = state.gold < needGold;
    const lackBeans = state.beans < needBeans;
    if (lackGold || lackBeans) {
      const missing = lackGold && lackBeans ? 'both' : lackBeans ? 'beans' : 'gold';
      const reason =
        missing === 'both'
          ? `골드(${needGold.toLocaleString()}G)와 원두(${needBeans}개)가 부족해요!`
          : lackBeans
            ? `원두가 ${needBeans - Math.floor(state.beans)}개 부족해요! 사천성 퍼즐이나 도매상에서 원두를 준비해 보세요!`
            : `골드가 ${(needGold - Math.floor(state.gold)).toLocaleString()}G 부족해요!`;
      return { ok: false, missing, reason, nextSpec };
    }

    state.gold -= needGold;
    state.beans -= needBeans;
    state.floor2Equipments[equipId] = curLv + 1;
    state.secondFloorSeenUnlock = true;
    save({ immediate: true });

    const afterBuffs = getSecondFloorBuffs();
    return {
      ok: true,
      equip: def,
      item: def,
      newLevel: curLv + 1,
      tierSpec: nextSpec,
      justMasteredAll: !prevBuffs.isEquipMaster && afterBuffs.isEquipMaster
    };
  }

  // 하위 호환 별칭
  const upgradeSecondFloorItem = upgradeFloor2Equipment;

  function buyOrSelectTerraceTheme(category, themeId) {
    if ((Number(state.buildingStage) || 0) < 2) {
      return { ok: false, reason: '건축 2단계 이상에서 2층 테라스 테마를 변경할 수 있어요!' };
    }
    ensureSecondFloorContainers();
    const isFloor = category === 'floor';
    const map = isFloor ? TERRACE_FLOOR_THEME_MAP : TERRACE_RAILING_THEME_MAP;
    const def = map && map[themeId];
    if (!def) return { ok: false, reason: '존재하지 않는 테라스 테마입니다.' };

    const ownedArr = isFloor ? state.terraceThemes.ownedFloors : state.terraceThemes.ownedRailings;
    const alreadyOwned = ownedArr.includes(themeId);

    if (alreadyOwned) {
      if (isFloor) state.terraceThemes.activeFloor = themeId;
      else state.terraceThemes.activeRailing = themeId;
      state.secondFloorSeenUnlock = true;
      save({ immediate: true });
      return { ok: true, action: 'selected', category, theme: def };
    }

    const cost = def.goldCost || 0;
    if (state.gold < cost) {
      return {
        ok: false,
        missing: 'gold',
        reason: `골드가 ${(cost - Math.floor(state.gold)).toLocaleString()}G 부족해요! (필요: ${cost.toLocaleString()}G)`
      };
    }

    state.gold -= cost;
    ownedArr.push(themeId);
    if (isFloor) state.terraceThemes.activeFloor = themeId;
    else state.terraceThemes.activeRailing = themeId;
    state.secondFloorSeenUnlock = true;
    save({ immediate: true });
    return { ok: true, action: 'purchased', category, theme: def, vibeGain: def.vibe || 0 };
  }

  function buyTerraceDecor(decorId) {
    if ((Number(state.buildingStage) || 0) < 2) {
      return { ok: false, reason: '건축 2단계 이상에서 야외 테라스를 꾸밀 수 있어요!' };
    }
    ensureSecondFloorContainers();
    const def = TERRACE_DECOR_MAP && TERRACE_DECOR_MAP[decorId];
    if (!def) return { ok: false, reason: '존재하지 않는 테라스 소품입니다.' };
    if (state.terraceDecors.owned[decorId]) {
      return { ok: false, reason: '이미 보유 중인 테라스 소품이에요!' };
    }

    const cost = def.goldCost || 0;
    if (state.gold < cost) {
      return {
        ok: false,
        missing: 'gold',
        reason: `골드가 ${(cost - Math.floor(state.gold)).toLocaleString()}G 부족해요! (필요: ${cost.toLocaleString()}G)`
      };
    }

    state.gold -= cost;
    state.terraceDecors.owned[decorId] = true;
    state.terraceDecors.placed[decorId] = true;
    state.secondFloorSeenUnlock = true;
    save({ immediate: true });

    const afterBuffs = getSecondFloorBuffs();
    return {
      ok: true,
      decor: def,
      vibeGain: def.vibe || 0,
      placed: true,
      allDecorsOwned: afterBuffs.isDecorMaster
    };
  }

  function toggleTerraceDecor(decorId) {
    ensureSecondFloorContainers();
    const def = TERRACE_DECOR_MAP && TERRACE_DECOR_MAP[decorId];
    if (!def || !state.terraceDecors.owned[decorId]) {
      return { ok: false, reason: '먼저 해당 테라스 소품을 구매해 주세요!' };
    }
    const nextPlaced = state.terraceDecors.placed[decorId] === false;
    state.terraceDecors.placed[decorId] = nextPlaced;
    save();
    return { ok: true, decor: def, placed: nextPlaced };
  }

  function getWeatherBuffs() {
    if (global.CBWeather && typeof global.CBWeather.getRealBuffs === 'function') {
      return global.CBWeather.getRealBuffs();
    }
    return {
      mode: 'CLEAR',
      puzzleBeanBonusPct: 0,
      drinkPriceBonusPct: 0,
      vibeBonus: 0,
      truckGoldBonusPct: 0
    };
  }

  // ==================== Phase 2 & 3: 11개 읍·면 프랜차이즈 지점 · 시그니처 마스터리 · 커피부릉 광역 보급 ====================
  function getBranchState(branchId) {
    const br = FRANCHISE_BRANCH_MAP[branchId];
    if (!br) return { tier: 0, terraceLv: 0, pickupLv: 0, landmarkLv: 0, managerLv: 1, signatureLv: 0 };
    if (!state.franchises || typeof state.franchises !== 'object') state.franchises = {};
    if (!state.franchises[branchId]) {
      state.franchises[branchId] = {
        tier: br.isHeadquarters ? 1 : 0,
        terraceLv: 0,
        pickupLv: 0,
        landmarkLv: 0,
        managerLv: 1,
        signatureLv: 0
      };
    }
    const entry = state.franchises[branchId];
    entry.tier = br.isHeadquarters ? 1 : Math.max(0, Math.min(3, Math.floor(Number(entry.tier) || 0)));
    entry.terraceLv = Math.max(0, Math.min(3, Math.floor(Number(entry.terraceLv) || 0)));
    entry.pickupLv = Math.max(0, Math.min(3, Math.floor(Number(entry.pickupLv) || 0)));
    entry.landmarkLv = Math.max(0, Math.min(3, Math.floor(Number(entry.landmarkLv) || 0)));
    entry.managerLv = Math.max(1, Math.min(5, Math.floor(Number(entry.managerLv) || 1)));
    entry.signatureLv = Math.max(0, Math.min(10, Math.floor(Number(entry.signatureLv) || 0)));
    return entry;
  }

  function isBranchCompleteLandmark(branchId) {
    const br = FRANCHISE_BRANCH_MAP[branchId];
    if (!br) return false;
    if (br.isHeadquarters) return state.buildingStage >= 3;
    const bs = getBranchState(branchId);
    return bs.tier >= 3 && bs.terraceLv >= 3 && bs.pickupLv >= 3 && bs.landmarkLv >= 3;
  }

  function canOpenFranchiseBranch(branchId) {
    const br = FRANCHISE_BRANCH_MAP[branchId];
    if (!br) return { ok: false, reason: '존재하지 않는 지점입니다.' };
    if (br.isHeadquarters) return { ok: true, alreadyOpen: true };
    if (state.buildingStage < 2) {
      return { ok: false, reason: '본점 건축 2단계(옐로우 컨테이너) 완공 후 지점을 오픈할 수 있어요!' };
    }
    const bs = getBranchState(branchId);
    if (bs.tier >= 1) return { ok: true, alreadyOpen: true };

    // 이전 호점을 오픈해야 다음 호점 오픈 활성화!
    const prevBranch = FRANCHISE_BRANCHES.find((b) => b.order === br.order - 1);
    if (prevBranch && !prevBranch.isHeadquarters) {
      const prevBs = getBranchState(prevBranch.id);
      if (prevBs.tier < 1) {
        return {
          ok: false,
          prevBranch,
          reason: `🔒 먼저 ${prevBranch.order}호점 [${prevBranch.town}] 지점을 오픈해야 열립니다!`
        };
      }
    }
    return { ok: true, alreadyOpen: false };
  }

  function getSignatureBuffs() {
    let drinkPriceBonusPct = 0;
    let globalRoyaltyBonusPct = 0;
    let vibeBonus = 0;
    let speedBonusPct = 0;
    let truckGoldBonusPct = 0;
    let puzzleBeanBonusPct = 0;
    let brunchSetChanceBonus = 0;
    let totalStars = 0;
    let masterCount = 0;
    let unlockedCount = 0;
    const branchRoyaltyBonusMap = {};

    FRANCHISE_BRANCHES.forEach((br) => {
      const bs = getBranchState(br.id);
      const isUnlocked = br.isHeadquarters || bs.tier >= 1;
      if (isUnlocked) unlockedCount += 1;
      const lv = bs.signatureLv;
      totalStars += lv;
      if (lv >= 10) masterCount += 1;
      branchRoyaltyBonusMap[br.id] = lv * (br.sig.branchRoyaltyPerLv || 0);

      if (lv > 0) {
        const t = br.sig.globalEffectType;
        const val = lv * br.sig.globalEffectPerLv;
        if (t === 'drinkPrice') drinkPriceBonusPct += val;
        else if (t === 'globalRoyalty') globalRoyaltyBonusPct += val;
        else if (t === 'vibe') vibeBonus += val;
        else if (t === 'speed') speedBonusPct += val;
        else if (t === 'truckGold') truckGoldBonusPct += val;
        else if (t === 'puzzleBeans') puzzleBeanBonusPct += val;
        else if (t === 'brunchChance') brunchSetChanceBonus += val;
      }
    });

    return {
      drinkPriceBonusPct,
      globalRoyaltyBonusPct,
      vibeBonus,
      speedBonusPct,
      truckGoldBonusPct,
      puzzleBeanBonusPct,
      brunchSetChanceBonus,
      branchRoyaltyBonusMap,
      totalStars,
      maxStars: FRANCHISE_BRANCHES.length * 10,
      masterCount,
      unlockedCount
    };
  }

  // ==================== 로열티 합연산 밸런스(100만G/시 기준) & 5시간 금고 상한(Vault Cap) 상수 ====================
  const SUPPLY_BOOST_MULT = 1.5;              // 전 지점 원두 보급 버프: 최종 로열티 1.5x (+50%)
  const SUPPLY_BOOST_BONUS_PCT = 0.50;
  const LANDMARK_COMPLETE_BONUS_PCT = 0.15;   // 지점 5대 슬롯 완전 완공 시 기본 로열티 +15% 합연산
  const GRAND_MASTER_ROYALTY_PCT = 0.15;      // 그랜드 마스터 달성 시 기본 로열티 +15% 합연산
  const ROYALTY_VAULT_MAX_HOURS = 5;          // 최대 5시간 분량까지만 금고 누적 인정
  const ROYALTY_VAULT_MIN_CAP = 50000;        // 금고 최소 보장 보관 한도 (50,000G)
  const ROYALTY_VAULT_HARD_CAP = 7500000;     // 풀마스터 포함 금고 절대 하드캡 (7,500,000G)

  function getFranchiseMetrics(nowMs = Date.now()) {
    const sb = getSignatureBuffs();
    const ib = getInteriorBuffs();
    const rb = getRegularGuestBuffs();
    const bStage = BUILDING_STAGES[state.buildingStage] || BUILDING_STAGES[0];
    let openTotalCount = 0;
    let openExtraCount = 0;
    let pureRoyaltyPerMin = 0;
    let normalRoyaltyPerMin = 0;
    let boostedRoyaltyPerMin = 0;
    let franchiseVibeBonus = 0;
    const openTownNames = [];
    const branchRoyaltyMap = {};
    const branchEffectiveRoyaltyMap = {};
    const openBranchCalcList = [];

    const boostUntil = Math.max(0, Number(state.supplyBoostUntil) || 0);
    const boostActive = boostUntil > nowMs;
    const boostRemainMs = boostActive ? boostUntil - nowMs : 0;
    const gmBonusPct = (state.claimedMasterRewards && state.claimedMasterRewards.m4_grand_master)
      ? GRAND_MASTER_ROYALTY_PCT
      : 0;

    // 1차 패스: 오픈 지점 확인 + 지점 자체 슬롯 합연산 보너스 & 지점 분위기 합산
    FRANCHISE_BRANCHES.forEach((br) => {
      const bs = getBranchState(br.id);
      const isOpen = br.isHeadquarters || bs.tier >= 1;
      if (!isOpen) {
        branchRoyaltyMap[br.id] = 0;
        branchEffectiveRoyaltyMap[br.id] = 0;
        return;
      }
      openTotalCount += 1;
      openTownNames.push(br.town);
      if (br.isHeadquarters) {
        branchRoyaltyMap[br.id] = 0;
        branchEffectiveRoyaltyMap[br.id] = 0;
        return;
      }
      openExtraCount += 1;
      const tSpec = FRANCHISE_TIERS[Math.max(0, Math.min(FRANCHISE_TIERS.length - 1, bs.tier - 1))];
      const terSpec = bs.terraceLv > 0 ? FRANCHISE_SLOT_DEFS.terrace.tiers[bs.terraceLv - 1] : null;
      const pickSpec = bs.pickupLv > 0 ? FRANCHISE_SLOT_DEFS.pickup.tiers[bs.pickupLv - 1] : null;
      const landSpec = bs.landmarkLv > 0 ? FRANCHISE_SLOT_DEFS.landmark.tiers[bs.landmarkLv - 1] : null;
      const mgrSpec = FRANCHISE_SLOT_DEFS.manager.tiers[Math.max(0, Math.min(4, bs.managerLv - 1))];
      const isComplete = isBranchCompleteLandmark(br.id);

      const slotAddPct =
        (tSpec.royaltyBonusPct || 0) +
        (terSpec ? terSpec.royaltyBonusPct : 0) +
        (pickSpec ? pickSpec.royaltyBonusPct : 0) +
        (landSpec ? landSpec.royaltyBonusPct : 0) +
        (mgrSpec ? mgrSpec.royaltyBonusPct : 0);
      const completeAddPct = isComplete ? LANDMARK_COMPLETE_BONUS_PCT : 0;

      franchiseVibeBonus +=
        tSpec.vibeBonus +
        (terSpec ? terSpec.vibe : 0) +
        (pickSpec ? pickSpec.vibe : 0) +
        (landSpec ? landSpec.vibe : 0) +
        (mgrSpec ? mgrSpec.vibe : 0) +
        (isComplete ? 45 : 0);

      openBranchCalcList.push({ br, slotAddPct, completeAddPct });
    });

    // 본점 시너지 합연산 보너스 (분위기 Lv.1~6 최대 +10% + 실내바 Lv.0~25 최대 +8% + 단골 ★3 최대 +4% = 최대 +22%)
    let furnScoreApprox = 0;
    if (Array.isArray(state.placedFurniture)) {
      state.placedFurniture.forEach((pf) => {
        const def = ALL_FURNITURE_MAP[pf.itemId];
        if (def) furnScoreApprox += def.interiorScore || 0;
      });
    }
    const approxTotalVibe = bStage.interiorBonus + ib.vibeBonus + sb.vibeBonus + franchiseVibeBonus + rb.vibeBonus + furnScoreApprox;
    let cafeLvNum = 1;
    CAFE_LEVELS.forEach((lvObj) => {
      if (approxTotalVibe >= lvObj.minScore) cafeLvNum = lvObj.level;
    });
    const hqSynergyAddPct =
      Math.min(0.10, Math.max(0, cafeLvNum - 1) * 0.02) +
      (ib.totalLevel || 0) * 0.0032 +
      (rb.maxStarCount || 0) * 0.005;

    // 2차 패스: 모든 내부·본점·시그니처·마스터 보너스를 순수 합연산으로 계산하고, 원두 보급은 최종 1.5x 적용!
    openBranchCalcList.forEach(({ br, slotAddPct, completeAddPct }) => {
      const branchSigPct = sb.branchRoyaltyBonusMap[br.id] || 0;
      const totalAddPct =
        slotAddPct +
        completeAddPct +
        hqSynergyAddPct +
        branchSigPct +
        sb.globalRoyaltyBonusPct +
        gmBonusPct;

      const branchPure = br.baseRoyaltyPerMin * (1 + slotAddPct + completeAddPct);
      const brNormal = Math.round(br.baseRoyaltyPerMin * (1 + totalAddPct));
      const brBoosted = Math.round(brNormal * SUPPLY_BOOST_MULT);
      const brEffective = boostActive ? brBoosted : brNormal;

      pureRoyaltyPerMin += branchPure;
      normalRoyaltyPerMin += brNormal;
      boostedRoyaltyPerMin += brBoosted;
      branchRoyaltyMap[br.id] = brNormal;
      branchEffectiveRoyaltyMap[br.id] = brEffective;
    });

    const normalHourly = Math.round(normalRoyaltyPerMin * 60);
    const boostedHourly = Math.round(boostedRoyaltyPerMin * 60);
    const effectiveRoyaltyPerMin = boostActive ? boostedRoyaltyPerMin : normalRoyaltyPerMin;
    const effectiveRoyaltyPerHour = boostActive ? boostedHourly : normalHourly;
    const vaultCap = Math.min(
      ROYALTY_VAULT_HARD_CAP,
      Math.max(ROYALTY_VAULT_MIN_CAP, Math.round(effectiveRoyaltyPerHour * ROYALTY_VAULT_MAX_HOURS))
    );

    return {
      openTotalCount,
      openExtraCount,
      openBranchesCount: openExtraCount,
      openTownNames,
      pureRoyaltyPerMin: Math.round(pureRoyaltyPerMin),
      pureRoyaltyPerHour: Math.round(pureRoyaltyPerMin * 60),
      baseRoyaltyPerMin: normalRoyaltyPerMin,
      normalRoyaltyPerMin,
      normalRoyaltyPerHour: normalHourly,
      boostedRoyaltyPerMin,
      boostedRoyaltyPerHour: boostedHourly,
      effectiveRoyaltyPerMin,
      effectiveRoyaltyPerHour,
      branchRoyaltyMap,
      branchEffectiveRoyaltyMap,
      franchiseVibeBonus,
      hqSynergyAddPct,
      boostActive,
      boostUntil,
      boostRemainMs,
      boostMult: boostActive ? SUPPLY_BOOST_MULT : 1.0,
      supplyBoostBonusPct: SUPPLY_BOOST_BONUS_PCT,
      grandMasterRoyaltyBonusPct: gmBonusPct,
      vaultCap,
      vaultMaxHours: ROYALTY_VAULT_MAX_HOURS
    };
  }

  function getRoyaltyVaultCap(fm = null) {
    const m = fm || getFranchiseMetrics();
    return m.vaultCap;
  }

  function tickRoyaltyVault(nowMs = Date.now()) {
    if (!state.royaltyVault || typeof state.royaltyVault !== 'object') {
      state.royaltyVault = { accruedGold: 0, lastTickAt: nowMs };
    }
    const fm = getFranchiseMetrics(nowMs);
    const vaultCap = fm.vaultCap;
    const prevAccrued = Math.min(vaultCap, Math.max(0, Number(state.royaltyVault.accruedGold) || 0));
    state.royaltyVault.accruedGold = prevAccrued;

    const last = Number(state.royaltyVault.lastTickAt) || nowMs;
    if (nowMs <= last) {
      state.royaltyVault.lastTickAt = nowMs;
      return Math.floor(state.royaltyVault.accruedGold || 0);
    }

    if (fm.normalRoyaltyPerMin > 0 && prevAccrued < vaultCap) {
      const boostUntil = Math.max(0, Number(state.supplyBoostUntil) || 0);
      // 부스트 만료 시점을 기준으로 +50% 보급 구간과 일반 구간을 정밀 분리 정산!
      let boostedMs = 0;
      let normalMs = 0;
      if (boostUntil > last) {
        boostedMs = Math.min(nowMs, boostUntil) - last;
        normalMs = Math.max(0, nowMs - boostUntil);
      } else {
        normalMs = nowMs - last;
      }
      const maxElapsedMs = ROYALTY_VAULT_MAX_HOURS * 60 * 60 * 1000; // 최대 6시간분 적립 인정
      const totalMs = boostedMs + normalMs;
      const scale = totalMs > maxElapsedMs ? maxElapsedMs / totalMs : 1;
      const gained =
        ((boostedMs * scale) / 60000) * fm.boostedRoyaltyPerMin +
        ((normalMs * scale) / 60000) * fm.normalRoyaltyPerMin;
      state.royaltyVault.accruedGold = Math.min(vaultCap, prevAccrued + gained);
    }
    state.royaltyVault.lastTickAt = nowMs;
    return Math.floor(state.royaltyVault.accruedGold || 0);
  }

  function getRoyaltyVaultStatus(nowMs = Date.now()) {
    const accrued = tickRoyaltyVault(nowMs);
    const fm = getFranchiseMetrics(nowMs);
    const cap = fm.vaultCap;
    const isFull = fm.openExtraCount > 0 && accrued >= cap;
    return {
      accrued,
      cap,
      maxHours: ROYALTY_VAULT_MAX_HOURS,
      isFull,
      fillPct: cap > 0 ? Math.min(100, Math.round((accrued / cap) * 100)) : 0
    };
  }

  function collectRoyaltyVault() {
    const accrued = tickRoyaltyVault(Date.now());
    if (accrued <= 0) {
      return { ok: false, reason: '아직 정산할 로열티 수익이 모이지 않았어요!' };
    }
    state.gold += accrued;
    state.royaltyVault.accruedGold = Math.max(0, (state.royaltyVault.accruedGold || 0) - accrued);
    save({ immediate: true });
    return { ok: true, collected: accrued };
  }

  function upgradeFranchiseSlot(branchId, slotId) {
    const br = FRANCHISE_BRANCH_MAP[branchId];
    const sDef = FRANCHISE_SLOT_DEFS[slotId];
    if (!br || !sDef) return { ok: false, reason: '존재하지 않는 지점 시설입니다.' };
    if (br.isHeadquarters) return { ok: false, reason: '진안읍 본점은 외부 데크·내부 바 탭에서 관리해요!' };

    const bs = getBranchState(branchId);
    if (slotId === 'building' && bs.tier === 0) {
      const openCheck = canOpenFranchiseBranch(branchId);
      if (!openCheck.ok) return { ok: false, locked: true, reason: openCheck.reason };
    } else if (bs.tier < 1) {
      return { ok: false, locked: true, reason: `먼저 [${br.town}] 지점 첫 오픈(핸드드립 부스)을 완료해 주세요!` };
    }

    const curLv = bs[sDef.field] || 0;
    if (curLv >= sDef.maxLv) {
      return { ok: false, reason: `이미 [${sDef.name}] 최고 등급(Lv.${sDef.maxLv})을 달성했어요!` };
    }

    tickRoyaltyVault(Date.now());
    const nextLv = curLv + 1;
    const cost = getFranchiseSlotCost(branchId, slotId, nextLv);
    const lackGold = state.gold < cost.goldCost;
    const lackBeans = state.beans < cost.beanCost;
    if (lackGold || lackBeans) {
      const missing = lackGold && lackBeans ? 'both' : lackBeans ? 'beans' : 'gold';
      const reason =
        missing === 'both'
          ? `골드(${cost.goldCost.toLocaleString()}G)와 원두(${cost.beanCost.toLocaleString()}개)가 모두 부족해요!`
          : missing === 'beans'
            ? `원두가 ${(cost.beanCost - Math.floor(state.beans)).toLocaleString()}개 부족해요! 사천성에서 원두를 모아보세요!`
            : `골드가 ${(cost.goldCost - Math.floor(state.gold)).toLocaleString()}G 부족해요!`;
      return { ok: false, missing, reason, cost };
    }

    const wasComplete = isBranchCompleteLandmark(branchId);
    state.gold -= cost.goldCost;
    state.beans -= cost.beanCost;
    bs[sDef.field] = nextLv;
    save({ immediate: true });

    const nowComplete = isBranchCompleteLandmark(branchId);
    const tierSpec = sDef.tiers[nextLv - 1] || null;
    return {
      ok: true,
      branch: br,
      slotId,
      slotDef: sDef,
      newLv: nextLv,
      newTier: slotId === 'building' ? nextLv : bs.tier,
      justOpened: slotId === 'building' && nextLv === 1,
      justCompletedLandmark: !wasComplete && nowComplete,
      tierSpec
    };
  }

  function upgradeFranchiseBranch(branchId) {
    return upgradeFranchiseSlot(branchId, 'building');
  }

  function upgradeSignatureMenu(branchId) {
    const br = FRANCHISE_BRANCH_MAP[branchId];
    if (!br) return { ok: false, reason: '존재하지 않는 시그니처 메뉴입니다.' };
    const bs = getBranchState(branchId);
    if (!br.isHeadquarters && bs.tier < 1) {
      return { ok: false, locked: true, reason: `🔒 [${br.town} 지점]을 먼저 오픈하면 연구가 해금돼요!` };
    }
    if (bs.signatureLv >= 10) {
      return { ok: false, reason: '👑 이미 ★10 MASTER RECIPE를 완성했어요!' };
    }

    tickRoyaltyVault(Date.now());
    const nextLv = bs.signatureLv + 1;
    const cost = getSignatureResearchCost(branchId, nextLv);
    const lackBeans = state.beans < cost.beanCost;
    const lackGold = state.gold < cost.goldCost;
    if (lackBeans || lackGold) {
      const missing = lackBeans && lackGold ? 'both' : lackBeans ? 'beans' : 'gold';
      const reason =
        missing === 'both'
          ? `원두(${cost.beanCost}개)와 골드(${cost.goldCost.toLocaleString()}G)가 부족해요!`
          : missing === 'beans'
            ? `원두가 ${cost.beanCost - Math.floor(state.beans)}개 부족해요! 사천성 퍼즐에서 원두를 모아보세요!`
            : `골드가 ${(cost.goldCost - Math.floor(state.gold)).toLocaleString()}G 부족해요!`;
      return { ok: false, missing, reason, cost };
    }

    state.beans -= cost.beanCost;
    state.gold -= cost.goldCost;
    bs.signatureLv = nextLv;
    save({ immediate: true });
    return {
      ok: true,
      branch: br,
      newLv: nextLv,
      justSilver: nextLv === 5,
      justMaster: nextLv === 10,
      cost
    };
  }

  function getTruckRewardGold() {
    const bStage = BUILDING_STAGES[state.buildingStage] || BUILDING_STAGES[0];
    const ib = getInteriorBuffs();
    const sf = getSecondFloorBuffs();
    const wb = getWeatherBuffs();
    const sb = getSignatureBuffs();
    const fm = getFranchiseMetrics();
    // 모든 보너스 순수 합연산 적용 + 완만한 지역 시너지 (곱연산 폭증 차단, 6·7단계 및 2층 물류 보너스 반영)
    const addPct =
      fm.openExtraCount * 0.12 +
      (bStage.truckRewardBonusPct || 0) +
      ib.truckGoldBonusPct +
      sf.truckGoldBonusPct +
      wb.truckGoldBonusPct +
      sb.truckGoldBonusPct;
    const baseScaled = Math.round(GAME_CONFIG.truckRewardGold * (1 + addPct));
    const regionalSynergy = Math.round(fm.pureRoyaltyPerMin * 0.75);
    return Math.min(5200, baseScaled + regionalSynergy);
  }

  function pickRandomOpenTown() {
    const fm = getFranchiseMetrics();
    if (fm.openTownNames.length === 0) return '진안읍';
    // 추가 지점이 열려 있으면 가급적 지점 지역명을 생생하게 노출!
    const pool = fm.openTownNames.length > 1
      ? fm.openTownNames.filter((t) => t !== '진안읍')
      : fm.openTownNames;
    return pool[Math.floor(Math.random() * pool.length)] || '진안읍';
  }

  function getSupplyBoostInfo(nowMs = Date.now()) {
    const fm = getFranchiseMetrics(nowMs);
    const unlocked = fm.openTotalCount >= 2;
    const beanCost = fm.openTotalCount * 20;
    const instantGold = Math.min(5000, Math.round(getTruckRewardGold() * 0.8 + fm.pureRoyaltyPerMin * 2.5));
    return {
      unlocked,
      openTotalCount: fm.openTotalCount,
      beanCost,
      instantGold,
      boostBonusPct: SUPPLY_BOOST_BONUS_PCT,
      boostActive: fm.boostActive,
      boostRemainMs: fm.boostRemainMs,
      boostUntil: fm.boostUntil
    };
  }

  function dispatchSupplyBoost() {
    const now = Date.now();
    tickRoyaltyVault(now);
    const info = getSupplyBoostInfo(now);
    if (!info.unlocked) {
      return { ok: false, reason: '2호점 이상 오픈하면 [📦 전 지점 특별 보급]을 보낼 수 있어요!' };
    }
    if (state.beans < info.beanCost) {
      return {
        ok: false,
        missing: 'beans',
        reason: `보급용 원두가 ${info.beanCost - Math.floor(state.beans)}개 부족해요! (필요: 🫘 ${info.beanCost}개)`
      };
    }

    state.beans -= info.beanCost;
    state.gold += info.instantGold;
    const baseTime = Math.max(now, Number(state.supplyBoostUntil) || 0);
    const maxCap = now + 60 * 60 * 1000; // 연속 보급 시 최대 60분까지 누적 허용
    state.supplyBoostUntil = Math.min(maxCap, baseTime + 30 * 60 * 1000);
    save({ immediate: true });
    return {
      ok: true,
      beanCost: info.beanCost,
      instantGold: info.instantGold,
      openTotalCount: info.openTotalCount,
      boostUntil: state.supplyBoostUntil
    };
  }

  // ==================== Phase 4: 마스터 업적 · 명예 전당 · 황금 오라 · 무한 명예 후원 ====================
  function getMasterStatus() {
    const ib = getInteriorBuffs();
    const sb = getSignatureBuffs();
    const claimed = state.claimedMasterRewards && typeof state.claimedMasterRewards === 'object'
      ? state.claimedMasterRewards
      : {};

    let openTotalCount = 0;
    let landmarkLv3Count = 0;
    FRANCHISE_BRANCHES.forEach((br) => {
      const bs = getBranchState(br.id);
      const isOpen = br.isHeadquarters || bs.tier >= 1;
      if (isOpen) openTotalCount += 1;
      const isLv3 = br.isHeadquarters ? state.buildingStage >= 3 : bs.tier >= 3;
      if (isLv3) landmarkLv3Count += 1;
    });

    const m1Done = openTotalCount >= 5;
    const m2Done = ib.totalLevel >= 25;
    const m3Done = landmarkLv3Count >= 11;
    const m4Done = m3Done && sb.masterCount >= 11;

    const progressMap = {
      m1_pioneer: { cur: Math.min(5, openTotalCount), target: 5, text: `${openTotalCount} / 5개 읍·면 오픈`, achieved: m1Done },
      m2_roaster_master: { cur: Math.min(25, ib.totalLevel), target: 25, text: `실내 설비 Lv.${ib.totalLevel} / 25`, achieved: m2Done },
      m3_coffee_king: { cur: Math.min(11, landmarkLv3Count), target: 11, text: `Lv.3 완공 ${landmarkLv3Count} / 11개 지점`, achieved: m3Done },
      m4_grand_master: {
        cur: Math.min(22, landmarkLv3Count + sb.masterCount),
        target: 22,
        text: `지점 Lv.3 (${landmarkLv3Count}/11) · 시그니처 ★10 (${sb.masterCount}/11)`,
        achieved: m4Done
      }
    };

    let achievedTier = 0;
    let claimedTier = 0;
    let hasClaimable = false;

    const achievements = MASTER_ACHIEVEMENTS.map((def) => {
      const p = progressMap[def.id];
      const isClaimed = Boolean(claimed[def.id]);
      if (p.achieved && def.tier > achievedTier) achievedTier = def.tier;
      if (isClaimed && def.tier > claimedTier) claimedTier = def.tier;
      const canClaim = Boolean(p.achieved && !isClaimed);
      if (canClaim) hasClaimable = true;
      return {
        ...def,
        cur: p.cur,
        target: p.target,
        pct: Math.min(100, Math.round((p.cur / p.target) * 100)),
        progressText: p.text,
        achieved: p.achieved,
        claimed: isClaimed,
        canClaim
      };
    });

    const honorLv = Math.max(0, Math.floor(Number(state.honorDonationLv) || 0));
    const plaqueLv = Math.max(0, Math.floor(Number(state.gachaHonorPlaqueLv) || 0));
    const plaqueVibePerLv = (GAME_CONFIG.GACHA && GAME_CONFIG.GACHA.honorStampVibeBonus) || 30;
    // 그랜드 마스터 달성 OR (본점 최종 완공 Stage 4 + 11개 전 지점 오픈) 시 무한 나눔 출동 개방
    const honorUnlocked = Boolean(m4Done || (state.buildingStage >= 4 && openTotalCount >= 11));
    const highestTier = Math.max(claimedTier, achievedTier);

    const titleMap = {
      1: { tier: 1, label: '🥉개척자', cls: 'title-pioneer' },
      2: { tier: 2, label: '☕명장', cls: 'title-artisan' },
      3: { tier: 3, label: '👑진안 커피왕', cls: 'title-king' },
      4: { tier: 4, label: '💎고원 레전드', cls: 'title-legend' }
    };
    const highestTitle = titleMap[highestTier] || null;

    const isNeonSignUnlocked = Boolean(claimed.m2_roaster_master);
    const isGoldenAuraUnlocked = Boolean(claimed.m3_coffee_king);
    const isGoldenAuraActive = Boolean(isGoldenAuraUnlocked && state.goldenAuraEnabled !== false);
    const puzzleGoldBonusPct = claimed.m2_roaster_master ? 0.15 : 0;
    const permanentVibeBonus = (claimed.m1_pioneer ? 120 : 0) + honorLv * 25 + plaqueLv * plaqueVibePerLv;
    const grandMasterRoyaltyBonusPct = claimed.m4_grand_master ? GRAND_MASTER_ROYALTY_PCT : 0;
    const totalHonorRankBonus = honorLv + plaqueLv;
    // 랭킹 전송용 통합 master_tier: 0~4(기본 업적 등급) + 명예 후원·스탬프 명예 현판 레벨 반영
    const rankingMasterTier = totalHonorRankBonus > 0 ? Math.max(4, highestTier) + totalHonorRankBonus : highestTier;

    return {
      achievements,
      achievedTier,
      claimedTier,
      highestTier,
      rankingMasterTier,
      hasClaimable,
      highestTitle,
      isNeonSignUnlocked,
      isGoldenAuraUnlocked,
      isGoldenAuraActive,
      puzzleGoldBonusPct,
      permanentVibeBonus,
      grandMasterRoyaltyBonusPct,
      honorUnlocked,
      honorLv,
      openTotalCount,
      landmarkLv3Count
    };
  }

  function claimMasterReward(achId) {
    const status = getMasterStatus();
    const target = status.achievements.find((a) => a.id === achId);
    if (!target) return { ok: false, reason: '알 수 없는 업적입니다.' };
    if (target.claimed) return { ok: false, reason: '이미 보상을 수령한 마스터 업적이에요!' };
    if (!target.achieved) return { ok: false, reason: '아직 달성 조건을 충족하지 못했어요!' };

    if (!state.claimedMasterRewards || typeof state.claimedMasterRewards !== 'object') {
      state.claimedMasterRewards = {};
    }
    state.claimedMasterRewards[achId] = true;

    let grantedSpecial = null;
    if (target.rewardSpecialId && SPECIAL_MAP[target.rewardSpecialId]) {
      const itemDef = SPECIAL_MAP[target.rewardSpecialId];
      grantSpecialCopy(itemDef);
      grantedSpecial = itemDef;
    }
    if (achId === 'm3_coffee_king') {
      state.goldenAuraEnabled = true;
    }

    save({ immediate: true });
    return {
      ok: true,
      achievement: target,
      grantedSpecial,
      isCoffeeKingCelebration: achId === 'm3_coffee_king'
    };
  }

  function toggleGoldenAura() {
    state.goldenAuraEnabled = !(state.goldenAuraEnabled !== false);
    save();
    return state.goldenAuraEnabled;
  }

  function donateHonorCharity() {
    const ms = getMasterStatus();
    if (!ms.honorUnlocked) {
      return {
        ok: false,
        reason: '본점 4차 최종 완공 + 11개 전 지점 오픈(또는 그랜드 마스터) 시 무한 나눔 출동이 열립니다!'
      };
    }
    const nextLv = ms.honorLv + 1;
    const cost = getHonorDonationCost(nextLv);
    const lackGold = state.gold < cost.goldCost;
    const lackBeans = state.beans < cost.beanCost;
    if (lackGold || lackBeans) {
      const missing = lackGold && lackBeans ? 'both' : lackBeans ? 'beans' : 'gold';
      const reason =
        missing === 'both'
          ? `골드(${cost.goldCost.toLocaleString()}G)와 원두(${cost.beanCost.toLocaleString()}개)가 부족해요!`
          : missing === 'beans'
            ? `원두가 ${(cost.beanCost - Math.floor(state.beans)).toLocaleString()}개 부족해요!`
            : `골드가 ${(cost.goldCost - Math.floor(state.gold)).toLocaleString()}G 부족해요!`;
      return { ok: false, missing, reason, cost };
    }

    state.gold -= cost.goldCost;
    state.beans -= cost.beanCost;
    state.honorDonationLv = nextLv;
    state.gachaState.stamps = (state.gachaState.stamps || 0) + cost.stampReward;
    save({ immediate: true });
    return {
      ok: true,
      newLv: nextLv,
      stampReward: cost.stampReward,
      vibeGain: cost.vibeGain,
      totalStamps: state.gachaState.stamps
    };
  }

  // 현재 인테리어 점수, 카페 레벨, 팁 확률, 스폰 간격, 추가 객단가 등 파생 지표 계산 (한정판 ★1~★5 + 실내 설비 + 실시간 날씨 + 프랜차이즈/시그니처 + 마스터 명예 반영)
  // 데크 테마 컬렉션 시너지 & 1×1 소형 가구 도배 방지(11개째부터 50% 점감) 상태 계산
  function getDeckSynergyStatus() {
    const counts = {};
    const largeSet = new Set();
    state.placedFurniture.forEach((pf) => {
      counts[pf.itemId] = (counts[pf.itemId] || 0) + 1;
      const def = ALL_FURNITURE_MAP[pf.itemId];
      if (def) {
        const sr = def.spanR || 1;
        const sc = def.spanC || 1;
        if (sr * sc >= 4) largeSet.add(pf.itemId);
      }
    });

    let vibeBonus = 0;
    let tipBonus = 0;
    let tipPayoutMult = 0;
    let heartBonus = 0;
    let drinkPriceBonusPct = 0;

    const sets = (DECK_THEME_SYNERGIES || []).map((s) => {
      const itemStates = s.reqItems.map((id) => {
        const def = ALL_FURNITURE_MAP[id];
        return {
          id,
          name: def ? def.name : id,
          icon: def ? def.icon : '✨',
          placed: (counts[id] || 0) > 0
        };
      });
      const ownedCount = itemStates.filter((x) => x.placed).length;
      const active = ownedCount >= s.reqItems.length;
      if (active) {
        vibeBonus += s.vibeBonus || 0;
        tipBonus += s.tipBonus || 0;
        tipPayoutMult += s.tipPayoutMult || 0;
        heartBonus += s.heartBonus || 0;
        drinkPriceBonusPct += s.drinkPriceBonusPct || 0;
      }
      return {
        ...s,
        itemStates,
        ownedCount,
        totalReq: s.reqItems.length,
        active
      };
    });

    const distinctLargeCount = largeSet.size;
    let diversityTier = null;
    let nextDiversityTier = null;
    const tiers = DECK_DIVERSITY_TIERS || [];
    for (let i = 0; i < tiers.length; i++) {
      if (distinctLargeCount >= tiers[i].minTypes) {
        diversityTier = tiers[i];
      } else if (!nextDiversityTier) {
        nextDiversityTier = tiers[i];
      }
    }
    if (diversityTier) {
      vibeBonus += diversityTier.vibeBonus || 0;
      tipBonus += diversityTier.tipBonus || 0;
    }

    // 1×1 일반 비조경 가구 10개 초과 배치 감지 (울타리·조경·주간 한정판 제외)
    const diminishedItems = [];
    Object.keys(counts).forEach((id) => {
      const cnt = counts[id];
      if (cnt <= 10) return;
      const def = ALL_FURNITURE_MAP[id];
      if (!def || def.isSpecial || def.exemptDiminishing) return;
      const sr = def.spanR || 1;
      const sc = def.spanC || 1;
      if (sr === 1 && sc === 1) {
        diminishedItems.push({
          id,
          name: def.name,
          icon: def.icon || '🪑',
          count: cnt,
          reducedCopies: cnt - 10
        });
      }
    });

    const activeSetCount = sets.filter((s) => s.active).length;
    return {
      sets,
      activeSetCount,
      totalSets: sets.length,
      distinctLargeCount,
      diversityTier,
      nextDiversityTier,
      vibeBonus,
      tipBonus,
      tipPayoutMult,
      heartBonus,
      drinkPriceBonusPct,
      diminishedItems
    };
  }

  // ==================== 진안 특색 단골 손님 8종 도감 & 친밀도(★1~★3) 영구 보너스 ====================
  function calcRegularStar(exp = 0) {
    const th = REGULAR_AFFINITY_THRESHOLDS || [1, 8, 20];
    let star = 0;
    for (let i = 0; i < th.length; i++) {
      if (exp >= th[i]) star = i + 1;
    }
    return star;
  }

  function getRegularNextThreshold(star = 0) {
    const th = REGULAR_AFFINITY_THRESHOLDS || [1, 8, 20];
    return star < th.length ? th[star] : null;
  }

  function getRegularGuestBuffs() {
    const regs = state.regularGuests || {};
    let discoveredCount = 0;
    let maxStarCount = 0;
    let drinkPricePct = 0;
    let tipBonus = 0;
    let vibeBonus = 0;
    let idleGoldBonus = 0;
    let puzzleBeanFlat = 0;

    (REGULAR_GUEST_CATALOG || []).forEach((def) => {
      const rec = regs[def.id];
      if (!rec || !rec.discovered) return;
      discoveredCount += 1;
      const star = calcRegularStar(rec.exp || 0);
      if (star >= 3) {
        maxStarCount += 1;
        const p = def.passive || {};
        drinkPricePct += p.drinkPricePct || 0;
        tipBonus += p.tipBonus || 0;
        vibeBonus += p.vibeBonus || 0;
        idleGoldBonus += p.idleGoldBonus || 0;
        puzzleBeanFlat += p.puzzleBeanFlat || 0;
      }
    });

    return {
      discoveredCount,
      totalCount: (REGULAR_GUEST_CATALOG || []).length,
      maxStarCount,
      drinkPricePct,
      tipBonus,
      vibeBonus,
      idleGoldBonus,
      puzzleBeanFlat
    };
  }

  function getEligibleRegularGuests() {
    const m = getMetrics();
    const cafeLv = (m.cafeLevel && m.cafeLevel.level) || 1;
    const placedIds = new Set(state.placedFurniture.map((p) => p.itemId));
    let furnSeatsTotal = 0;
    let hasLimitedPlaced = false;
    state.placedFurniture.forEach((pf) => {
      const def = ALL_FURNITURE_MAP[pf.itemId];
      if (!def) return;
      if (def.seats) furnSeatsTotal += def.seats;
      if (def.isSpecial) hasLimitedPlaced = true;
    });
    const openBranchesCount =
      (m.franchiseMetrics &&
        (m.franchiseMetrics.openExtraCount != null
          ? m.franchiseMetrics.openExtraCount
          : m.franchiseMetrics.openBranchesCount)) ||
      0;
    const hasOpenRunClear = (state.openRunClears || 0) > 0 || (state.clearedStages || 0) >= 3;
    const regs = state.regularGuests || {};

    const eligible = [];
    (REGULAR_GUEST_CATALOG || []).forEach((def) => {
      let weight = 0;
      if (def.id === 'maisan_hiker') {
        weight = 14;
      } else if (def.id === 'yongdam_rider') {
        if (cafeLv >= 2) weight = 12;
      } else if (def.id === 'highland_camper') {
        const hasBoost = (def.boostItems || []).some((id) => placedIds.has(id));
        weight = hasBoost ? 22 : (cafeLv >= 2 ? 4 : 0);
      } else if (def.id === 'jeongcheon_elder') {
        if (furnSeatsTotal >= 4) weight = 13;
      } else if (def.id === 'jinan_worker') {
        if (hasOpenRunClear || cafeLv >= 3) weight = 12;
      } else if (def.id === 'unilam_writer') {
        const hasBoost = (def.boostItems || []).some((id) => placedIds.has(id));
        weight = hasBoost ? 22 : (cafeLv >= 2 ? 4 : 0);
      } else if (def.id === 'young_farmer') {
        if (openBranchesCount >= 1) weight = 14;
      } else if (def.id === 'coffee_critic') {
        if (cafeLv >= 5 || hasLimitedPlaced) weight = 7; // 희귀 등장
      }
      if (weight > 0) {
        const isDiscovered = Boolean(regs[def.id] && regs[def.id].discovered);
        eligible.push({ def, weight: isDiscovered ? weight : Math.round(weight * 3.2), undiscovered: !isDiscovered });
      }
    });
    return eligible;
  }

  function recordRegularGuestVisit(guestId) {
    const def = REGULAR_GUEST_MAP && REGULAR_GUEST_MAP[guestId];
    if (!def) return null;
    if (!state.regularGuests || typeof state.regularGuests !== 'object') {
      state.regularGuests = {};
    }
    const prev = state.regularGuests[guestId];
    const isFirstDiscovery = !prev || !prev.discovered;
    const prevStar = prev ? calcRegularStar(prev.exp || 0) : 0;
    const nextRec = prev
      ? {
          ...prev,
          discovered: true,
          visits: (prev.visits || 0) + 1,
          exp: (prev.exp || 0) + 1
        }
      : {
          discovered: true,
          visits: 1,
          exp: 1,
          firstSeenAt: Date.now()
        };
    state.regularGuests[guestId] = nextRec;
    const newStar = calcRegularStar(nextRec.exp);
    save();
    return {
      isFirstDiscovery,
      prevStar,
      newStar,
      starUp: newStar > prevStar && !isFirstDiscovery,
      rec: nextRec,
      def
    };
  }

  function claimRegularGuestGift(guestId, giftType = 'tip') {
    const m = getMetrics();
    const lv = (m.cafeLevel && m.cafeLevel.level) || 1;
    let gold = 0;
    let beans = 0;
    let hearts = 1;

    if (giftType === 'beans') {
      beans = Math.min(3, 1 + Math.floor(lv / 4) + (Math.random() < 0.35 ? 1 : 0));
      gold = Math.round(45 + lv * 18);
      hearts = 1;
    } else if (giftType === 'photo') {
      gold = Math.round(90 + lv * 32 + (m.salesBonus || 0) * 0.6);
      hearts = 2;
      if (Math.random() < 0.35) beans = 1;
    } else {
      // 'tip'
      gold = Math.round(110 + lv * 38 + (m.salesBonus || 0) * 0.7);
      hearts = 1;
    }

    state.gold += gold;
    state.beans += beans;
    state.hearts += hearts;

    let def = null;
    let prevStar = 0;
    let newStar = 0;
    let rec = null;
    if (guestId && REGULAR_GUEST_MAP && REGULAR_GUEST_MAP[guestId]) {
      def = REGULAR_GUEST_MAP[guestId];
      if (!state.regularGuests) state.regularGuests = {};
      const prev = state.regularGuests[guestId];
      prevStar = prev ? calcRegularStar(prev.exp || 0) : 0;
      rec = prev
        ? { ...prev, discovered: true, visits: Math.max(1, prev.visits || 1), exp: (prev.exp || 0) + 3 }
        : { discovered: true, visits: 1, exp: 3, firstSeenAt: Date.now() };
      state.regularGuests[guestId] = rec;
      newStar = calcRegularStar(rec.exp);
    }

    save();
    return {
      gold,
      beans,
      hearts,
      giftType,
      def,
      rec,
      prevStar,
      newStar,
      starUp: Boolean(def && newStar > prevStar)
    };
  }

  function getRegularGuestCodex() {
    const regs = state.regularGuests || {};
    const eligibleIds = new Set(getEligibleRegularGuests().map((e) => e.def.id));
    return (REGULAR_GUEST_CATALOG || []).map((def) => {
      const rec = regs[def.id];
      const discovered = Boolean(rec && rec.discovered);
      const visits = discovered ? (rec.visits || 1) : 0;
      const exp = discovered ? (rec.exp || 1) : 0;
      const star = discovered ? calcRegularStar(exp) : 0;
      const nextThreshold = getRegularNextThreshold(star);
      return {
        ...def,
        discovered,
        visits,
        exp,
        star,
        nextThreshold,
        passiveActive: star >= 3,
        eligibleNow: eligibleIds.has(def.id)
      };
    });
  }

  // ==================== 돌발 케이터링 & 긴급 커피차 납품 콜 시스템 ====================
  function getCateringMilestoneBuff() {
    const count = Math.max(0, Math.floor(Number(state.cateringCount) || 0));
    const list = CATERING_MILESTONES || [];
    let vibeBonus = 0;
    let currentMilestone = null;
    let nextMilestone = null;
    for (let i = 0; i < list.length; i++) {
      if (count >= list[i].count) {
        vibeBonus = list[i].vibeBonus;
        currentMilestone = list[i];
      } else if (!nextMilestone) {
        nextMilestone = list[i];
      }
    }
    return { count, vibeBonus, currentMilestone, nextMilestone };
  }

  function scheduleNextUrgentOrder(now = Date.now()) {
    const cfg = URGENT_CATERING_CONFIG || { minCooldownMs: 240000, maxCooldownMs: 360000 };
    const span = Math.max(10000, (cfg.maxCooldownMs || 360000) - (cfg.minCooldownMs || 240000));
    state.urgentOrderNextAt = now + (cfg.minCooldownMs || 240000) + Math.floor(Math.random() * span);
  }

  function createUrgentOrderNow(now = Date.now()) {
    const orders = URGENT_CATERING_ORDERS || [];
    if (!orders.length) return null;
    const totalW = orders.reduce((acc, o) => acc + (o.weight || 10), 0);
    let roll = Math.random() * totalW;
    let tpl = orders[0];
    for (let i = 0; i < orders.length; i++) {
      roll -= orders[i].weight || 10;
      if (roll <= 0) {
        tpl = orders[i];
        break;
      }
    }

    const m = getMetrics();
    const bStage = BUILDING_STAGES[state.buildingStage] || BUILDING_STAGES[0];
    const urgentAddPct = bStage.urgentCateringBonusPct || 0;
    const cafeLv = (m.cafeLevel && m.cafeLevel.level) || 1;
    const stg = Math.max(1, Number(state.highestStage) || 1);
    const truckBase = typeof getTruckRewardGold === 'function' ? getTruckRewardGold() : (GAME_CONFIG.truckRewardGold || 420);
    const lvAnchor = Math.max(truckBase, 420 + cafeLv * 240 + Math.min(20, stg) * 65);
    const rewardGold = Math.min(18000, Math.round((lvAnchor * (tpl.goldMult || 1.75) * (1 + urgentAddPct)) / 10) * 10);

    // 보유 원두로 즉시 납품 시 필요한 원두 (15 ~ 45개 범위 내 자연 스케일링)
    const rawBeans = 15 + Math.floor(cafeLv * 2.2) + Math.floor(Math.min(15, stg) * 0.8) + (tpl.isVip ? 8 : 0);
    const beanCost = Math.max(15, Math.min(45, rawBeans));
    const offerMs = (URGENT_CATERING_CONFIG && URGENT_CATERING_CONFIG.offerDurationMs) || 180000;

    const order = {
      uid: now,
      templateId: tpl.id,
      status: 'pending',
      createdAt: now,
      expiresAt: now + offerMs,
      beanCost,
      rewardGold,
      rewardHearts: tpl.hearts || 3,
      isVip: Boolean(tpl.isVip),
      appliedStage6Bonus: urgentAddPct > 0
    };
    state.urgentOrder = order;
    save();
    return { order, template: tpl };
  }

  function getUrgentOrderInfo(now = Date.now()) {
    const uo = state.urgentOrder;
    if (!uo) return null;
    const tpl = URGENT_CATERING_MAP && URGENT_CATERING_MAP[uo.templateId];
    if (!tpl) return null;
    const bStage = BUILDING_STAGES[state.buildingStage] || BUILDING_STAGES[0];
    const urgentAddPct = bStage.urgentCateringBonusPct || 0;
    const effectiveRewardGold =
      !uo.appliedStage6Bonus && urgentAddPct > 0
        ? Math.min(18000, Math.round((uo.rewardGold * (1 + urgentAddPct)) / 10) * 10)
        : uo.rewardGold;
    const remainMs = uo.status === 'pending' ? Math.max(0, uo.expiresAt - now) : 0;
    return {
      order: { ...uo, rewardGold: effectiveRewardGold },
      template: tpl,
      remainMs,
      remainSec: Math.ceil(remainMs / 1000)
    };
  }

  function tickUrgentOrder(now = Date.now(), fromPuzzleClear = false) {
    // Tier 3(Stage 3 클리어) 미만 신규 유저 화면에서는 돌발 케이터링이 뜨지 않도록 방어
    if (!getUnlockState().urgentCatering) {
      return { locked: true };
    }
    const cfg = URGENT_CATERING_CONFIG || { puzzleClearTriggerChance: 0.45 };
    const uo = state.urgentOrder;

    // 수락 전(pending) 주문 제한시간(3분) 만료 체크
    if (uo && uo.status === 'pending' && now >= uo.expiresAt) {
      state.urgentOrder = null;
      scheduleNextUrgentOrder(now);
      save();
      return { expired: true };
    }
    if (state.urgentOrder) return { active: true };

    const nextAt = Number(state.urgentOrderNextAt) || 0;
    const dueByTimer = now >= nextAt;
    const dueByPuzzle =
      Boolean(fromPuzzleClear) &&
      now >= nextAt - 150000 &&
      Math.random() < (cfg.puzzleClearTriggerChance || 0.45);

    if (dueByTimer || dueByPuzzle) {
      const created = createUrgentOrderNow(now);
      if (created) return { spawned: true, ...created };
    }
    return { idle: true };
  }

  function acceptUrgentOrderForPuzzle() {
    const info = getUrgentOrderInfo(Date.now());
    if (!info) return { ok: false, reason: '진행 가능한 긴급 케이터링 주문이 없어요.' };
    if (info.order.status === 'pending' && info.remainMs <= 0) {
      state.urgentOrder = null;
      scheduleNextUrgentOrder(Date.now());
      save();
      return { ok: false, reason: '주문 대기 시간이 만료되었어요. 다음 콜을 기다려 주세요!' };
    }
    state.urgentOrder.status = 'accepted_puzzle';
    save();
    return { ok: true, order: state.urgentOrder, template: info.template };
  }

  function fulfillUrgentOrder(mode = 'beans') {
    const info = getUrgentOrderInfo(Date.now());
    if (!info) return { ok: false, reason: '진행 중인 케이터링 주문이 없어요.' };
    const { order, template, remainMs } = info;

    if (mode === 'beans') {
      if (order.status === 'pending' && remainMs <= 0) {
        state.urgentOrder = null;
        scheduleNextUrgentOrder(Date.now());
        save();
        return { ok: false, reason: '주문 대기 시간이 만료되었어요!' };
      }
      if (state.beans < order.beanCost) {
        return {
          ok: false,
          reason: `원두가 부족해요! (필요: 🫘 ${order.beanCost} / 보유: 🫘 ${Math.floor(state.beans)})`
        };
      }
      state.beans -= order.beanCost;
    } else if (mode === 'puzzle') {
      if (order.status !== 'accepted_puzzle') {
        return { ok: false, reason: '사천성 제조 모드로 수락된 주문이 아닙니다.' };
      }
    }

    const prevCount = Math.max(0, Math.floor(Number(state.cateringCount) || 0));
    state.gold += order.rewardGold;
    state.hearts += order.rewardHearts;
    state.cateringCount = prevCount + 1;

    // 행운 보너스 (황금 스탬프 +1 또는 주간 가챠 무료 뽑기권 +1 · VIP 높은 확률!)
    let bonusStamp = 0;
    let bonusTicket = 0;
    const luckRoll = Math.random();
    if (order.isVip) {
      if (luckRoll < 0.28) {
        bonusTicket = 1;
        state.gachaState.freePullTickets = (state.gachaState.freePullTickets || 0) + 1;
      } else if (luckRoll < 0.85) {
        bonusStamp = 1;
        state.gachaState.stamps = (state.gachaState.stamps || 0) + 1;
      }
    } else {
      if (luckRoll < 0.12) {
        bonusTicket = 1;
        state.gachaState.freePullTickets = (state.gachaState.freePullTickets || 0) + 1;
      } else if (luckRoll < 0.34) {
        bonusStamp = 1;
        state.gachaState.stamps = (state.gachaState.stamps || 0) + 1;
      }
    }

    const hitMilestone = (CATERING_MILESTONES || []).find((ms) => ms.count === state.cateringCount) || null;
    state.urgentOrder = null;
    scheduleNextUrgentOrder(Date.now());
    save();

    return {
      ok: true,
      mode,
      template,
      rewardGold: order.rewardGold,
      rewardHearts: order.rewardHearts,
      beanSpent: mode === 'beans' ? order.beanCost : 0,
      bonusStamp,
      bonusTicket,
      isVip: order.isVip,
      cateringCount: state.cateringCount,
      hitMilestone
    };
  }

  function declineUrgentOrder() {
    state.urgentOrder = null;
    scheduleNextUrgentOrder(Date.now());
    save();
    return { ok: true };
  }

  // ==================== 🧾 부재중 본점 매출 영수증 (최소 5분 ~ 최대 8시간 + 1시간 미리보기 시뮬레이션) ====================
  const OFFLINE_MIN_MS = 5 * 60 * 1000;    // 최소 5분 부재 시 발동
  const OFFLINE_MAX_MIN = 480;             // 최대 8시간(480분) 누적 인정
  let offlineSessionArmed = false;         // 오프라인 정산 판정 완료 전 lastActiveAt 덮어쓰기 원천 차단!

  function setOfflineSessionArmed(armed = true) {
    offlineSessionArmed = Boolean(armed);
  }

  function touchLastActiveAt(now = Date.now(), persist = false, force = false) {
    if (!Number.isFinite(now) || now <= 0) return;
    if (!offlineSessionArmed && !force) return;
    if (!state.lastActiveAt || now > state.lastActiveAt) {
      state.lastActiveAt = now;
    }
    if (persist) save({ immediate: true });
  }

  function getOfflineElapsedInfo(now = Date.now()) {
    if (state.pendingOfflineReceipt && state.pendingOfflineReceipt.totalGold > 0) {
      return {
        hasPending: true,
        eligible: true,
        elapsedMs: (state.pendingOfflineReceipt.minutes || 5) * 60000,
        minMs: OFFLINE_MIN_MS,
        remainingMs: 0
      };
    }
    const prev = Number(state.lastActiveAt);
    const elapsedMs = Number.isFinite(prev) && prev > 1700000000000 && now > prev ? now - prev : 0;
    return {
      hasPending: false,
      eligible: elapsedMs >= OFFLINE_MIN_MS,
      elapsedMs,
      minMs: OFFLINE_MIN_MS,
      remainingMs: Math.max(0, OFFLINE_MIN_MS - elapsedMs)
    };
  }

  function computeOfflineReceiptData(minutes, consumeStock = true, now = Date.now()) {
    const safeMin = Math.max(5, Math.min(OFFLINE_MAX_MIN, Math.floor(minutes)));
    const m = getMetrics();
    const bStage = Math.max(0, Number(state.buildingStage) || 0);
    const cafeLv = Math.max(1, (m.cafeLevel && m.cafeLevel.level) || 1);
    const seats = Math.max(1, Number(m.maxGuests) || 1);
    const ib = m.interiorBuffs || {};
    const rb = m.regularBuffs || {};
    const regularCount = rb.discoveredCount || 0;

    // 직접 플레이 효율의 약 25~35% 수준의 차분한 오프라인 분당 손님 & 매출 산정
    const guestsPerMin = Math.min(2.2, 0.22 + bStage * 0.14 + Math.min(28, seats) * 0.032 + Math.min(12, cafeLv) * 0.045);
    const guestCount = Math.max(2, Math.round(safeMin * guestsPerMin));

    // 일일 원두 재고 소모 반영 (보유 재고가 있는 메뉴를 우선 소모하고 2배 판매가 반영! 미리보기 시뮬레이션에서는 미차감)
    const stockedMenus = MENU_CATALOG
      .filter((mc) => state.menus[mc.id] && state.menus[mc.id].unlocked && (state.menus[mc.id].stock || 0) > 0)
      .sort((a, b) => getMenuUnitPrice(b.id, true) - getMenuUnitPrice(a.id, true));
    const totalStock = stockedMenus.reduce((acc, mc) => acc + (state.menus[mc.id].stock || 0), 0);
    const stockToConsume = Math.min(totalStock, guestCount);
    let consumedStockRevenue = 0;
    let remainingTake = stockToConsume;
    for (let i = 0; i < stockedMenus.length && remainingTake > 0; i++) {
      const mc = stockedMenus[i];
      const mState = state.menus[mc.id];
      const take = Math.min(mState.stock || 0, remainingTake);
      if (take > 0) {
        if (consumeStock) {
          mState.stock = Math.max(0, (mState.stock || 0) - take);
        }
        // 재고 사용 시 기본 단가의 2배 정산 (오프라인 캡 적용)
        const baseUnit = Math.min(420, getMenuUnitPrice(mc.id, false));
        consumedStockRevenue += take * baseUnit * 2 * 0.28;
        remainingTake -= take;
      }
    }

    // 1) 아메리카노 & 시그니처 기본 판매 (재고 소모분은 2배 단가, 미소모분은 기본 단가)
    const rawDrinkUnit = getMenuUnitPrice('brew_americano', false);
    const cappedDrinkUnit = Math.min(260, rawDrinkUnit);
    const baseDrinkPerGuest = Math.max(10, cappedDrinkUnit * 0.28);
    const unstockedGuests = Math.max(0, guestCount - stockToConsume);
    const drinkSalesGold = Math.max(40, Math.round(unstockedGuests * baseDrinkPerGuest + consumedStockRevenue));

    // 2) 브런치 & 데크 좌석 회전 보너스
    const brunchDeckGold = Math.max(
      20,
      Math.round(
        guestCount *
          (2.8 + bStage * 1.6 + Math.min(28, seats) * 0.42) *
          (1 + (ib.brunchSetChance || 0) * 0.45)
      )
    );

    // 3) 내부 설비 & 단골 팁 보너스 (정천면 단골 어르신 오프라인 보너스 포함)
    const facilityMult = (ib.drinkPriceBonusPct || 0) * 0.35 + (ib.speedReductionPct || 0) * 0.3;
    const regularTipMult = regularCount * 0.03 + Math.min(0.88, m.tipChance || 0.12) * 0.25;
    const regularFlatBonus = Math.round((rb.offlineGoldBonus || 0) * (safeMin / 5));
    const facilityRegularGold = Math.max(
      10,
      Math.round((drinkSalesGold + brunchDeckGold) * (0.14 + facilityMult + regularTipMult) + regularFlatBonus)
    );

    // 4) 완만한 소프트캡 + 8시간 풀 누적 최대 상한 적용
    // - 8시간 기준 기본 정산 소프트캡 75,000G 초과분 점감, 최대 115,000G 하드캡 (오픈런 +30% 성공 시에도 최대 149,500G <= 150,000G!)
    const timeRatio = safeMin / OFFLINE_MAX_MIN;
    const progMax8h = Math.min(115000, 18000 + cafeLv * 7500 + bStage * 9500 + Math.min(28, seats) * 450);
    const softThreshold = Math.round(progMax8h * 0.72 * timeRatio + 1200);
    const hardCapGold = Math.round(progMax8h * timeRatio + 1500);
    const rawTotal = drinkSalesGold + brunchDeckGold + facilityRegularGold;
    let adjustedTotal = rawTotal;
    if (adjustedTotal > softThreshold) {
      adjustedTotal = softThreshold + Math.round(Math.pow(adjustedTotal - softThreshold, 0.72) * 8);
    }
    adjustedTotal = Math.min(hardCapGold, adjustedTotal);
    const scale = rawTotal > 0 && adjustedTotal < rawTotal ? adjustedTotal / rawTotal : 1;

    const finalDrink = Math.round((drinkSalesGold * scale) / 10) * 10;
    const finalBrunch = Math.round((brunchDeckGold * scale) / 10) * 10;
    const finalFac = Math.round((facilityRegularGold * scale) / 10) * 10;
    const totalGold = Math.max(80, finalDrink + finalBrunch + finalFac);

    // 단골 손님이 두고 간 선물 (원두 2~10개, 하트 1~3개)
    const beanBase = Math.floor(safeMin / 48) + Math.floor(regularCount / 2);
    const giftBeans = safeMin >= 30 || regularCount >= 1
      ? Math.max(2, Math.min(10, 2 + beanBase))
      : 2;
    const giftHearts = safeMin >= 240 ? 3 : safeMin >= 60 ? 2 : 1;

    return {
      uid: now,
      status: consumeStock ? 'ready' : 'preview',
      isPreview: !consumeStock,
      minutes: safeMin,
      guestCount,
      stockConsumed: stockToConsume,
      drinkSalesGold: finalDrink,
      brunchDeckGold: finalBrunch,
      facilityRegularGold: finalFac,
      totalGold,
      giftBeans,
      giftHearts
    };
  }

  function buildOfflineReceiptPreview(simMinutes = 60) {
    return computeOfflineReceiptData(simMinutes, false, Date.now());
  }

  function evaluateOfflineReceipt(now = Date.now()) {
    // 이미 생성된 미수령 영수증이 있으면 중복 생성 없이 그대로 반환 (보상 유실 방지)
    if (state.pendingOfflineReceipt && state.pendingOfflineReceipt.totalGold > 0) {
      offlineSessionArmed = true;
      return state.pendingOfflineReceipt;
    }

    const prev = Number(state.lastActiveAt);
    // 시계 역행(음수 시간차) 또는 초기값 미존재 시 조용히 현재 시각으로 동기화
    if (!Number.isFinite(prev) || prev <= 1700000000000 || now <= prev) {
      state.lastActiveAt = now;
      offlineSessionArmed = true;
      save();
      return null;
    }

    const elapsedMs = now - prev;
    if (elapsedMs < OFFLINE_MIN_MS) {
      // 5분 미만 짧은 이탈은 팝업 없이 조용히 활동 시각 갱신
      state.lastActiveAt = now;
      offlineSessionArmed = true;
      save();
      return null;
    }

    // 최대 8시간(480분) 상한 적용 (기기 시계 앞당기기 어뷰징 방어)
    const minutes = Math.min(OFFLINE_MAX_MIN, Math.floor(elapsedMs / 60000));
    const receipt = computeOfflineReceiptData(minutes, true, now);

    state.pendingOfflineReceipt = receipt;
    state.lastActiveAt = now;
    offlineSessionArmed = true;
    save();
    return receipt;
  }

  function startOfflineReceiptOpenRunBoost() {
    if (!state.pendingOfflineReceipt) return { ok: false };
    state.pendingOfflineReceipt.status = 'openrun_boost';
    state.lastActiveAt = Date.now();
    save({ immediate: true });
    return { ok: true, receipt: state.pendingOfflineReceipt };
  }

  function claimOfflineReceipt(boosted = false) {
    const r = state.pendingOfflineReceipt;
    if (!r) return { ok: false };
    const finalGold = boosted ? Math.round((r.totalGold * 1.3) / 10) * 10 : r.totalGold;
    const bonusGold = Math.max(0, finalGold - r.totalGold);

    state.gold += finalGold;
    state.beans += r.giftBeans || 0;
    state.hearts += r.giftHearts || 0;
    state.pendingOfflineReceipt = null;
    state.lastActiveAt = Date.now();
    save({ immediate: true });

    return {
      ok: true,
      receipt: r,
      boosted: Boolean(boosted),
      finalGold,
      bonusGold,
      giftBeans: r.giftBeans || 0,
      giftHearts: r.giftHearts || 0
    };
  }

  // ==================== 점진적 UI 해금(Progressive Disclosure) 파생 계산 헬퍼 ====================
  // 기존 세이브 스키마(로컬/클라우드)를 전혀 건드리지 않고 진행도 필드로부터 파생 계산!
  function getUnlockState(saveData = null) {
    const s = saveData && typeof saveData === 'object' ? saveData : state;
    const highestStage = Math.max(1, Number(s.highestStage) || 1);
    const clearedStages = Math.max(Number(s.clearedStages) || 0, highestStage - 1);
    const buildingStage = Math.max(0, Number(s.buildingStage) || 0);
    const deckLevel = Math.max(1, Number(s.deckLevel) || 1);
    const furnCount = Array.isArray(s.placedFurniture) ? s.placedFurniture.length : 0;

    // 카페 레벨 파생 (saveData가 현재 state일 때는 getMetrics 활용, 외부 객체면 buildingStage 기반 추정)
    let cafeLv = 1;
    if (s === state) {
      const m = getMetrics();
      cafeLv = (m && m.cafeLevel && m.cafeLevel.level) || 1;
    } else {
      cafeLv = buildingStage >= 2 ? 2 : 1;
    }

    // 기존 유저(이미 Stage 4 이상이거나 건축 Lv.2 / 땅 확장 / 가구 3개 이상)는 모든 UI 즉시 노출
    const isVeteran =
      highestStage >= 4 ||
      clearedStages >= 3 ||
      buildingStage >= 2 ||
      deckLevel >= 2 ||
      furnCount >= 3;

    const t1 = isVeteran || clearedStages >= 1 || buildingStage >= 1 || furnCount >= 1;
    const t2 = isVeteran || clearedStages >= 2 || cafeLv >= 2 || buildingStage >= 2 || deckLevel >= 2;
    const t3 = isVeteran || clearedStages >= 3 || highestStage >= 4;

    const tier = t3 ? 3 : t2 ? 2 : t1 ? 1 : 0;

    return {
      tier,
      isVeteran,
      // Tier 1 (Stage 1 클리어 직후)
      menu: t1,
      deckBasicStats: t1,
      firstFurnGuide: t1 && !isVeteran && furnCount === 0,
      // Tier 2 (Stage 2 클리어 또는 카페 Lv.2 달성)
      expand: t2,
      ranking: t2,
      heartsChip: t2,
      receiptChip: t2,
      spaceTabs: t2,
      // Tier 3 (Stage 3 클리어)
      gacha: t3,
      truckLogistics: t3,
      urgentCatering: t3,
      synergyChip: t3,
      regularsChip: t3,
      hasAnySocialChips: Boolean(t2 || t3)
    };
  }

  function getMetrics(opts) {
    const bStage = BUILDING_STAGES[state.buildingStage] || BUILDING_STAGES[0];
    const ib = getInteriorBuffs();
    const sf = getSecondFloorBuffs();
    const wb = getWeatherBuffs();
    const sb = getSignatureBuffs();
    const fm = getFranchiseMetrics();
    const ms = getMasterStatus();
    const ds = getDeckSynergyStatus();
    const rb = getRegularGuestBuffs();
    const cm = getCateringMilestoneBuff();
    let interiorScore =
      bStage.interiorBonus +
      ib.vibeBonus +
      sf.vibeBonus +
      (wb.vibeBonus || 0) +
      sb.vibeBonus +
      fm.franchiseVibeBonus +
      ms.permanentVibeBonus +
      ds.vibeBonus +
      rb.vibeBonus +
      cm.vibeBonus;
    const roBuffActive = Number(state.roastBuffUntil || 0) > Date.now();
    let tipChance = GAME_CONFIG.baseTipChance + ds.tipBonus + rb.tipBonus + sf.tipBonus + (roBuffActive ? 0.05 : 0);
    let extraSeats = sf.extraSeats || 0;
    let salesBonus = 0;
    let spawnSpeedBonusMs = 0;
    let idleGoldBonus = rb.idleGoldBonus || 0;
    let extraDropGold = 0;

    // 1×1 일반 비조경 가구 동일 품목 11개째부터 분위기(✨) 효율 50% 점감 적용 (조경/울타리 & 한정판 제외)
    const placedSeen = {};
    state.placedFurniture.forEach((pf) => {
      const def = ALL_FURNITURE_MAP[pf.itemId];
      if (!def) return;
      placedSeen[pf.itemId] = (placedSeen[pf.itemId] || 0) + 1;
      const copyIdx = placedSeen[pf.itemId];
      const sr = def.spanR || 1;
      const sc = def.spanC || 1;
      const isDiminished =
        !def.isSpecial && !def.exemptDiminishing && sr === 1 && sc === 1 && copyIdx > 10;

      const owned = def.isSpecial ? getOwnedSpecial(pf.itemId) : null;
      const mult = owned ? owned.multiplier : 1.0;
      const vibeEfficiency = isDiminished ? 0.5 : 1.0;

      interiorScore += Math.round((def.interiorScore || 0) * mult * vibeEfficiency);
      tipChance += (def.tipBonus || 0) * mult;
      extraSeats += def.seats || 0;
      salesBonus += Math.round((def.salesBonus || 0) * mult);
      spawnSpeedBonusMs += Math.round((def.spawnSpeedBonusMs || 0) * mult);
      idleGoldBonus += Math.round((def.idleGoldBonus || 0) * mult);
      extraDropGold += Math.round((def.extraDropGold || 0) * mult);
    });

    // ♥ 하트 경험치도 인테리어 점수에 소량 가산 (10하트당 +1점)
    interiorScore += Math.floor((state.hearts || 0) / 10);

    // [개발용 오버라이드] URL ?vibe=N 지정 시 세이브 미반영으로 분위기 점수 시뮬레이션
    try {
      const qVibe = global.location && global.location.search ? new URLSearchParams(global.location.search).get('vibe') : null;
      if (qVibe !== null && qVibe !== '') {
        const parsedVibe = Number(qVibe);
        if (Number.isFinite(parsedVibe) && parsedVibe >= 0) {
          interiorScore = Math.floor(parsedVibe);
        }
      }
    } catch {
      // ignore
    }

    let cafeLevel = CAFE_LEVELS[0];
    let nextCafeLevel = null;
    for (let i = 0; i < CAFE_LEVELS.length; i++) {
      if (interiorScore >= CAFE_LEVELS[i].minScore) {
        cafeLevel = CAFE_LEVELS[i];
        nextCafeLevel = CAFE_LEVELS[i + 1] || null;
      }
    }

    // [개발용 오버라이드] URL ?cafeLv=N 지정 시 세이브 미반영으로 카페 레벨 시뮬레이션 (가챠 가격 검증용)
    if (!opts || !opts.ignoreDevCafeLv) {
      try {
        const qLv = global.location && global.location.search ? new URLSearchParams(global.location.search).get('cafeLv') : null;
        if (qLv !== null && qLv !== '') {
          const parsedLv = Math.floor(Number(qLv));
          if (Number.isFinite(parsedLv) && parsedLv >= 1) {
            const idx = Math.min(CAFE_LEVELS.length - 1, Math.max(0, parsedLv - 1));
            cafeLevel = CAFE_LEVELS[idx];
            nextCafeLevel = CAFE_LEVELS[idx + 1] || null;
          }
        }
      } catch {
        // ignore
      }
    }

    // 분위기 점수 + 입간판/황금 힙망이 + 실내 그라인더 + 용담면 시그니처 + 황금 로스팅 3분 버프 반영
    const totalSpeedPct = Math.min(0.60, ib.speedReductionPct + sb.speedBonusPct + (roBuffActive ? 0.12 : 0));
    const rawSpawnMs = Math.max(
      GAME_CONFIG.minGuestSpawnMs - 450,
      Math.round(GAME_CONFIG.baseGuestSpawnMs - interiorScore * 3.5 - spawnSpeedBonusMs)
    );
    const guestSpawnMs = Math.max(760, Math.round(rawSpawnMs * (1 - totalSpeedPct)));
    const idleIntervalMs = Math.max(1900, Math.round(GAME_CONFIG.idleTickMs * (1 - totalSpeedPct)));

    const maxGuests = bStage.maxSeatsBase + extraSeats;
    const unlockedZones = new Set(bStage.unlockedZones);

    return {
      bStage,
      interiorScore,
      cafeLevel,
      nextCafeLevel,
      tipChance: Math.min(0.88, tipChance),
      guestSpawnMs,
      idleIntervalMs,
      maxGuests,
      salesBonus,
      idleGoldBonus,
      extraDropGold,
      interiorBuffs: {
        ...ib,
        brunchSetChance: Math.min(0.85, ib.brunchSetChance + sb.brunchSetChanceBonus + (sf.brunchSetChanceBonus || 0))
      },
      secondFloorBuffs: sf,
      hqBuildBuffs: {
        truckCount: bStage.truckCount || 0,
        truckRewardBonusPct: bStage.truckRewardBonusPct || 0,
        hqMenuPriceBonusPct: bStage.hqMenuPriceBonusPct || 0,
        urgentCateringBonusPct: bStage.urgentCateringBonusPct || 0,
        unlockSecondFloor: Boolean(bStage.unlockSecondFloor)
      },
      weatherBuffs: wb,
      signatureBuffs: sb,
      franchiseMetrics: fm,
      masterStatus: ms,
      deckSynergy: ds,
      regularBuffs: rb,
      cateringMilestone: cm,
      unlockedZones
    };
  }

  // 데크 부지 확장 단계 정보 조회 (Lv.1: 14x14 ~ Lv.5: 30x30)
  function getDeckSpec(level = state.deckLevel) {
    const list = GAME_CONFIG.DECK_EXPANSIONS;
    const idx = Math.max(0, Math.min(list.length - 1, (Number(level) || 1) - 1));
    return list[idx];
  }

  function getNextDeckSpec() {
    const list = GAME_CONFIG.DECK_EXPANSIONS;
    const nextIdx = (Number(state.deckLevel) || 1);
    return nextIdx < list.length ? list[nextIdx] : null;
  }

  function getGridSize() {
    return getDeckSpec().gridSize;
  }

  function getRecommendedBuildingPositions(level = state.deckLevel) {
    const spec = getDeckSpec(level);
    const b = spec.buildings || GAME_CONFIG.DECK_EXPANSIONS[0].buildings;
    return {
      main: { r: b.main.r, c: b.main.c }
    };
  }

  // 확장된 데크 크기에 알맞게 본채를 중앙 뒤편에 두고 대형 존(3×3/2×3)->울타리/조경->중형->소형 순으로 동선 방해 없이 자동 정렬
  function applyRecommendedLayout(targetLevel = state.deckLevel, prevMainPos = null) {
    const nextBld = getRecommendedBuildingPositions(targetLevel);
    const spec = getDeckSpec(targetLevel);
    const N = spec.gridSize;
    void prevMainPos;

    state.buildingPositions = nextBld;

    const mainFp = GAME_CONFIG.BUILDING_FOOTPRINTS.main;
    const mainR = nextBld.main.r;
    const mainC = nextBld.main.c;
    const mainBottom = mainR + mainFp.spanR;
    const mainCenterC = mainC + Math.floor(mainFp.spanC / 2);

    const oldList = state.placedFurniture.map((pf) => ({ ...pf }));
    state.placedFurniture = [];

    const overlapsAnyBuilding = (r, c, sr, sc) => {
      for (let dr = 0; dr < sr; dr++) {
        for (let dc = 0; dc < sc; dc++) {
          if (findBuildingAtCell(r + dr, c + dc)) return true;
        }
      }
      return false;
    };

    const overlapsPlaced = (r, c, sr, sc) => {
      for (let dr = 0; dr < sr; dr++) {
        for (let dc = 0; dc < sc; dc++) {
          if (findPlacedAtCell(r + dr, c + dc)) return true;
        }
      }
      return false;
    };

    // 본채 정면 출입구 동선(2칸 폭, 2칸 깊이) 보호
    const blocksMainEntrance = (r, c, sr, sc) => {
      const entR1 = mainBottom;
      const entR2 = mainBottom + 1;
      const entC1 = mainCenterC - 1;
      const entC2 = mainCenterC + 1;
      return !(r + sr - 1 < entR1 || r > entR2 || c + sc - 1 < entC1 || c > entC2);
    };

    const tryPlaceAt = (pf, rr, cc, sr, sc, respectAisle = true) => {
      if (rr < 1 || cc < 1 || rr + sr > N - 1 || cc + sc > N - 1) return false;
      if (overlapsAnyBuilding(rr, cc, sr, sc)) return false;
      if (overlapsPlaced(rr, cc, sr, sc)) return false;
      if (respectAisle && blocksMainEntrance(rr, cc, sr, sc)) return false;
      state.placedFurniture.push({ ...pf, r: rr, c: cc });
      return true;
    };

    // 1) 대형 존(3×3, 2×3) -> 2) 울타리/조경 경계 -> 3) 중형(2×2) -> 4) 소형(1×1/2×1) 우선순위 정렬
    const getPriority = (pf) => {
      const def = ALL_FURNITURE_MAP[pf.itemId] || {};
      const area = (def.spanR || 1) * (def.spanC || 1);
      if (area >= 6) return 1;
      if (def.shopCat === 'landscape' && !def.isFloorFlat) return 2;
      if (area >= 4) return 3;
      return 4;
    };
    const sortedList = [...oldList].sort((a, b) => {
      const pa = getPriority(a);
      const pb = getPriority(b);
      if (pa !== pb) return pa - pb;
      const da = ALL_FURNITURE_MAP[a.itemId] || {};
      const db = ALL_FURNITURE_MAP[b.itemId] || {};
      return ((db.spanR || 1) * (db.spanC || 1)) - ((da.spanR || 1) * (da.spanC || 1));
    });

    sortedList.forEach((pf) => {
      const def = ALL_FURNITURE_MAP[pf.itemId] || {};
      const sr = def.spanR || 1;
      const sc = def.spanC || 1;
      const prio = getPriority(pf);
      let placedOk = false;

      // 그룹 1: 대형 존(3×3, 2×3) -> 북쪽/서쪽/동쪽 가장자리 날개 구역 우선 배치
      if (prio === 1) {
        const candidates = [];
        // 서쪽 날개 (위->아래) & 북쪽 좌우 날개 & 동쪽 날개
        for (let rr = 1; rr <= N - 1 - sr; rr += 1) {
          candidates.push([rr, 1]);
          candidates.push([rr, Math.max(1, N - 1 - sc)]);
        }
        for (let cc = 1; cc <= N - 1 - sc; cc += 1) {
          candidates.push([1, cc]);
        }
        for (let i = 0; i < candidates.length && !placedOk; i++) {
          placedOk = tryPlaceAt(pf, candidates[i][0], candidates[i][1], sr, sc, true);
        }
      } else if (prio === 2) {
        // 그룹 2: 울타리/메타세콰이어 화단 -> 외곽 경계선(좌/우/하단) 따라 깔끔하게 정렬
        const edgeSpots = [];
        for (let cc = 1; cc <= N - 1 - sc; cc += sc) {
          edgeSpots.push([N - 1 - sr, cc]);
          edgeSpots.push([1, cc]);
        }
        for (let rr = 1; rr <= N - 1 - sr; rr += sr) {
          edgeSpots.push([rr, 1]);
          edgeSpots.push([rr, N - 1 - sc]);
        }
        for (let i = 0; i < edgeSpots.length && !placedOk; i++) {
          placedOk = tryPlaceAt(pf, edgeSpots[i][0], edgeSpots[i][1], sr, sc, true);
        }
      } else if (prio === 3) {
        // 그룹 3: 중형 2×2 테이블·화로·포토존 -> 중앙 마당 여유 간격 배치
        for (let rr = Math.min(N - 1 - sr, mainBottom + 2); rr <= N - 1 - sr && !placedOk; rr += 2) {
          for (let cc = 2; cc <= N - 2 - sc && !placedOk; cc += 2) {
            placedOk = tryPlaceAt(pf, rr, cc, sr, sc, true);
          }
        }
      }

      // 4) 소형 가구 및 잔여 항목: 동선을 가리지 않는 빈 칸부터 탐색 -> 마지막에 전체 빈 칸 폴백
      if (!placedOk) {
        for (let rr = Math.max(1, mainBottom + 1); rr <= N - 1 - sr && !placedOk; rr++) {
          for (let cc = 1; cc <= N - 1 - sc && !placedOk; cc++) {
            placedOk = tryPlaceAt(pf, rr, cc, sr, sc, true);
          }
        }
      }
      if (!placedOk) {
        for (let rr = 1; rr <= N - 1 - sr && !placedOk; rr++) {
          for (let cc = 1; cc <= N - 1 - sc && !placedOk; cc++) {
            placedOk = tryPlaceAt(pf, rr, cc, sr, sc, false);
          }
        }
      }
      if (!placedOk) {
        const fbR = Math.max(1, Math.min(N - 1 - sr, pf.r));
        const fbC = Math.max(1, Math.min(N - 1 - sc, pf.c));
        state.placedFurniture.push({ ...pf, r: fbR, c: fbC });
      }
    });

    return nextBld;
  }

  // 오직 게임머니(gold)만으로 데크 부지 확장 실행 + 확장 크기에 맞춘 본채·가구 자동 배치 + 신규 해금 구조물 반환
  function expandDeck() {
    const prevSpec = getDeckSpec();
    const nextSpec = getNextDeckSpec();
    if (!nextSpec) {
      return { ok: false, reason: '이미 최고 단계(30×30) 플래그십 대지까지 모두 확장했어요!' };
    }
    if (state.gold < nextSpec.cost) {
      return {
        ok: false,
        reason: `골드가 부족해요! (필요: ${nextSpec.cost.toLocaleString()}G / 보유: ${Math.floor(state.gold).toLocaleString()}G)`
      };
    }
    const prevMain = { ...state.buildingPositions.main };
    state.gold -= nextSpec.cost;
    state.deckLevel = nextSpec.level;
    applyRecommendedLayout(nextSpec.level, prevMain);
    save({ immediate: true });
    const newlyUnlockedItems = (FURNITURE_CATALOG || []).filter(
      (f) => f.reqDeckGrid && f.reqDeckGrid > prevSpec.gridSize && f.reqDeckGrid <= nextSpec.gridSize
    );
    return { ok: true, prevSpec, nextSpec, newlyUnlockedItems };
  }

  // 본채·독채 건물 현재 점유 영역(footprint) 반환
  function getBuildingFootprint(key) {
    const def = GAME_CONFIG.BUILDING_FOOTPRINTS[key];
    if (!def) return null;
    const pos = (state.buildingPositions && state.buildingPositions[key]) || { r: def.defaultR, c: def.defaultC };
    return {
      key: def.key,
      name: def.name,
      reqStage: def.reqStage,
      r: pos.r,
      c: pos.c,
      spanR: def.spanR,
      spanC: def.spanC
    };
  }

  function findBuildingAtCell(r, c) {
    const fp = getBuildingFootprint('main');
    if (!fp || state.buildingStage < fp.reqStage) return null;
    if (r >= fp.r && r < fp.r + fp.spanR && c >= fp.c && c < fp.c + fp.spanC) {
      return fp;
    }
    return null;
  }

  function canPlaceBuildingAt(key, r, c) {
    const fp = getBuildingFootprint(key);
    if (!fp) return { ok: false, reason: '알 수 없는 건물입니다.' };
    if (state.buildingStage < fp.reqStage) {
      return { ok: false, reason: `${fp.reqStage}차 건축 후 배치할 수 있어요.` };
    }

    const N = getGridSize();
    // 계단 앞 1칸 여백(N - 1) 유지하며 데크 내부 배치 검사
    if (r < 0 || c < 0 || r + fp.spanR > N - 1 || c + fp.spanC > N - 1) {
      return { ok: false, reason: `데크 안쪽(${N}×${N}, 전면 계단 제외)에 배치해 주세요.` };
    }

    // 다른 완공 건물과 겹침 검사 (현재 본채 단일 구조)
    const allKeys = ['main'];
    for (const otherKey of allKeys) {
      if (otherKey === key) continue;
      const other = getBuildingFootprint(otherKey);
      if (!other || state.buildingStage < other.reqStage) continue;
      const overlapR = r < other.r + other.spanR && r + fp.spanR > other.r;
      const overlapC = c < other.c + other.spanC && c + fp.spanC > other.c;
      if (overlapR && overlapC) {
        return { ok: false, reason: `[${other.name}]과(와) 겹치지 않는 빈 곳에 놓아주세요.` };
      }
    }

    // 배치된 가구와 겹침 검사
    for (let dr = 0; dr < fp.spanR; dr++) {
      for (let dc = 0; dc < fp.spanC; dc++) {
        if (findPlacedAtCell(r + dr, c + dc)) {
          return { ok: false, reason: '가구와 겹치는 칸입니다. 가구를 먼저 옮겨주세요.' };
        }
      }
    }

    return { ok: true, fp };
  }

  // 데크 안쪽 배치 가능 영역 판별 (초기 구역 제한 완전 제거 -> 전체 데크 자유 배치)
  function getZoneAt(r, c) {
    const N = getGridSize();
    if (r < 1 || r > N - 2 || c < 1 || c > N - 2) return null;
    return {
      id: 'deck',
      name: '야외 데크',
      rMin: 1,
      rMax: N - 2,
      cMin: 1,
      cMax: N - 2,
      reqStage: 0
    };
  }

  // 특정 칸 (r, c)를 점유하고 있는 가구/한정 구조물 찾기 (2x2 지원)
  function findPlacedAtCell(r, c, ignoreUid = null) {
    return state.placedFurniture.find((pf) => {
      if (pf.uid === ignoreUid) return false;
      const def = ALL_FURNITURE_MAP[pf.itemId];
      const sr = (def && def.spanR) || 1;
      const sc = (def && def.spanC) || 1;
      return r >= pf.r && r < pf.r + sr && c >= pf.c && c < pf.c + sc;
    }) || null;
  }

  // 해당 칸에 특정 가구 또는 한정판 구조물(1x1 또는 2x2)을 배치/이동 가능한지 검사
  function canPlaceFurnitureAt(itemId, r, c, ignoreUid = null) {
    const def = ALL_FURNITURE_MAP[itemId];
    if (!def) return { ok: false, reason: '존재하지 않는 가구입니다.' };

    // 한정판 보관함 구조물 배치 시 보유 여부 및 최대 배치 수량 검사
    if (ignoreUid === null && def.isSpecial) {
      const owned = getOwnedSpecial(itemId);
      if (!owned) {
        return { ok: false, reason: '먼저 주간 뽑기에서 획득해야 배치할 수 있어요.' };
      }
      const placedCount = state.placedFurniture.filter((p) => p.itemId === itemId).length;
      const limit = def.isLimited ? (def.maxPlaceCount || 1) : Math.min(def.maxPlaceCount || 3, owned.count);
      if (placedCount >= limit) {
        return { ok: false, reason: `${def.name}은(는) 데크에 최대 ${limit}개까지 배치할 수 있어요.` };
      }
    } else if (ignoreUid === null && def.reqDeckGrid && getGridSize() < def.reqDeckGrid) {
      return {
        ok: false,
        reason: `🔒 데크 ${def.reqDeckGrid}×${def.reqDeckGrid} 확장 시 해금되는 구조물이에요!`
      };
    } else if (ignoreUid === null && def.maxCount) {
      // 일반 가구 신규 구매 시 최대 배치 개수(maxCount) 검사
      const ownedCount = state.placedFurniture.filter((p) => p.itemId === itemId).length;
      if (ownedCount >= def.maxCount) {
        return { ok: false, reason: `${def.name}은(는) 최대 ${def.maxCount}개까지 배치할 수 있어요.` };
      }
    }

    if (ignoreUid === null && !def.isSpecial && def.reqStage && state.buildingStage < def.reqStage) {
      return { ok: false, reason: `🔒 ${def.reqStage}차 건축 후 배치할 수 있어요.` };
    }

    const N = getGridSize();
    const sr = def.spanR || 1;
    const sc = def.spanC || 1;
    let primaryZone = null;

    for (let dr = 0; dr < sr; dr++) {
      for (let dc = 0; dc < sc; dc++) {
        const cr = r + dr;
        const cc = c + dc;
        if (cr < 0 || cr >= N || cc < 0 || cc >= N) {
          return { ok: false, reason: `${sr}×${sc} 크기가 데크 밖으로 벗어납니다.` };
        }
        const zone = getZoneAt(cr, cc);
        if (!zone) {
          return { ok: false, reason: '데크 안쪽(테두리 난간·계단 제외)에 배치해 주세요.' };
        }
        if (findPlacedAtCell(cr, cc, ignoreUid)) {
          return { ok: false, reason: '이미 다른 가구와 겹치는 칸입니다.' };
        }
        const bld = findBuildingAtCell(cr, cc);
        if (bld) {
          return { ok: false, reason: `[${bld.name}] 자리에는 가구를 겹쳐 놓을 수 없어요.` };
        }
        if (!primaryZone) primaryZone = zone;
      }
    }
    return { ok: true, zone: primaryZone };
  }

  // 메뉴 키(ID / name / shortName)를 일관된 메뉴 ID로 정규화
  function resolveMenuId(menuKey) {
    if (!menuKey) return MENU_CATALOG[0].id;
    const raw = typeof menuKey === 'object' ? (menuKey.id || menuKey.name || menuKey.shortName) : String(menuKey);
    const key = String(raw || '').trim();
    if (MENU_MAP[key]) return key;
    const found = MENU_CATALOG.find((m) => m.id === key || m.name === key || m.shortName === key);
    return found ? found.id : MENU_CATALOG[0].id;
  }

  // 메뉴 판매 단가 계산 (레시피 레벨 + 실내 에스프레소 머신 & 진안군 비날씨 & 진안읍 시그니처 블렌드 단가 보너스 + 재고 유무 2배)
  const DRINK_MENU_IDS = new Set(['brew_americano', 'creamy_latte', 'lemon_ade', 'jinan_hongsam_latte']);
  function getMenuUnitPrice(menuId, hasStock) {
    const resolvedId = resolveMenuId(menuId);
    const def = MENU_MAP[resolvedId] || MENU_CATALOG[0];
    const st = state.menus[resolvedId] || { level: 1, stock: 0 };
    const m = getMetrics();
    const interiorDrinkPct = m.interiorBuffs ? m.interiorBuffs.drinkPriceBonusPct : 0;
    const weatherDrinkPct = m.weatherBuffs ? m.weatherBuffs.drinkPriceBonusPct : 0;
    const sigDrinkPct = m.signatureBuffs ? m.signatureBuffs.drinkPriceBonusPct : 0;
    const deckSynergyDrinkPct = m.deckSynergy ? m.deckSynergy.drinkPriceBonusPct : 0;
    const regularDrinkPct = m.regularBuffs ? m.regularBuffs.drinkPricePct : 0;
    const hqBuildMenuPct = m.hqBuildBuffs ? m.hqBuildBuffs.hqMenuPriceBonusPct : 0;
    const sfMenuPct = m.secondFloorBuffs ? m.secondFloorBuffs.menuPriceBonusPct : 0;
    const menuAddPct = DRINK_MENU_IDS.has(def.id)
      ? interiorDrinkPct + weatherDrinkPct + sigDrinkPct + deckSynergyDrinkPct + regularDrinkPct + hqBuildMenuPct + sfMenuPct
      : hqBuildMenuPct + sfMenuPct;
    const recipeScaled = Math.round(def.basePrice * (1 + menuAddPct) * (1 + (st.level - 1) * 0.25));
    const base = recipeScaled + Math.round(m.salesBonus * 0.5);
    return hasStock ? base * 2 : base;
  }

  // 메뉴 재고 조회 + 차감 + 2배 판매가 계산 통합 헬퍼
  function consumeMenuStock(menuKey, qty = 1) {
    const menuId = resolveMenuId(menuKey);
    const takeQty = Math.max(1, Math.floor(Number(qty) || 1));
    if (!state.menus[menuId]) {
      state.menus[menuId] = { unlocked: menuId === 'brew_americano', level: 1, stock: 0 };
    }
    const mSt = state.menus[menuId];
    const curStock = Math.max(0, Math.floor(Number(mSt.stock) || 0));
    const soldQty = Math.min(curStock, takeQty);
    const hadStock = soldQty > 0;
    if (hadStock) {
      mSt.stock = curStock - soldQty;
    }
    const unitPrice = getMenuUnitPrice(menuId, hadStock);
    return {
      menuId,
      hadStock,
      soldQty,
      unitPrice,
      totalPrice: unitPrice * Math.max(1, soldQty),
      remainingStock: mSt.stock
    };
  }

  // 자동(유휴) 판매 시 재고가 남아 있는 해금 메뉴를 우선 차감해 2배 단가 정산
  function consumeAnyStockedMenu(qty = 1) {
    const stocked = MENU_CATALOG.filter(
      (m) => state.menus[m.id] && state.menus[m.id].unlocked && (Number(state.menus[m.id].stock) || 0) >= 1
    );
    if (!stocked.length) return null;
    const pick = stocked[Math.floor(Math.random() * stocked.length)];
    return consumeMenuStock(pick.id, qty);
  }

  // 현재 진행 중인 첫 번째 미수령 가이드 퀘스트 반환
  function getActiveQuest() {
    for (const q of QUEST_LIST) {
      if (!state.claimedQuests[q.id]) {
        return {
          ...q,
          completed: Boolean(q.check(state))
        };
      }
    }
    return null;
  }

  // 하이브리드 이미지 캐시 (파일 로드 성공 시 Image 객체, 실패 시 null로 표시해 깨진 이미지 0%)
  const ImageCache = {
    map: new Map(),
    get(path) {
      if (!path) return null;
      if (this.map.has(path)) {
        const entry = this.map.get(path);
        return entry.ok ? entry.img : null;
      }
      const img = new Image();
      const entry = { img, ok: false };
      this.map.set(path, entry);
      img.onload = () => {
        entry.ok = true;
      };
      img.onerror = () => {
        entry.ok = false;
      };
      img.src = path;
      return null;
    }
  };

  // 2x2 퍼즐 아이콘 스프라이트 시트 자동 분할 & 흰 배경 투명화 & Auto-Center Crop 캐시
  function extractQuadrantAutoCenter(img, sx, sy, sw, sh, outSize) {
    const qW = Math.max(1, Math.floor(sw));
    const qH = Math.max(1, Math.floor(sh));
    const work = document.createElement('canvas');
    work.width = qW;
    work.height = qH;
    const wctx = work.getContext('2d', { willReadFrequently: true });
    wctx.drawImage(img, sx, sy, sw, sh, 0, 0, qW, qH);

    let minX = qW;
    let minY = qH;
    let maxX = -1;
    let maxY = -1;

    try {
      const imgData = wctx.getImageData(0, 0, qW, qH);
      const data = imgData.data;
      const visited = new Uint8Array(qW * qH);
      const queue = new Int32Array(qW * qH);
      let head = 0;
      let tail = 0;

      // 외곽에서 연결된 밝은 흰색(#FAFAFA / 근접 흰색) 배경 픽셀만 투명화 (내부 라떼거품·유리 하이라이트 보존)
      const isBgWhite = (idx) => {
        const p = idx * 4;
        const a = data[p + 3];
        if (a < 24) return true;
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
        const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
        return r >= 242 && g >= 242 && b >= 242 && (maxC - minC) <= 18;
      };

      const pushIfBg = (x, y) => {
        const idx = y * qW + x;
        if (visited[idx]) return;
        if (isBgWhite(idx)) {
          visited[idx] = 1;
          queue[tail++] = idx;
        }
      };

      for (let x = 0; x < qW; x++) {
        pushIfBg(x, 0);
        pushIfBg(x, qH - 1);
      }
      for (let y = 1; y < qH - 1; y++) {
        pushIfBg(0, y);
        pushIfBg(qW - 1, y);
      }

      while (head < tail) {
        const idx = queue[head++];
        data[idx * 4 + 3] = 0;
        const x = idx % qW;
        const y = (idx - x) / qW;
        if (x > 0) pushIfBg(x - 1, y);
        if (x + 1 < qW) pushIfBg(x + 1, y);
        if (y > 0) pushIfBg(x, y - 1);
        if (y + 1 < qH) pushIfBg(x, y + 1);
      }

      // 1px 외곽 안티앨리어싱 흰 테두리 부드럽게 정리
      for (let y = 1; y < qH - 1; y++) {
        for (let x = 1; x < qW - 1; x++) {
          const idx = y * qW + x;
          if (visited[idx]) continue;
          if (
            visited[idx - 1] ||
            visited[idx + 1] ||
            visited[idx - qW] ||
            visited[idx + qW]
          ) {
            const p = idx * 4;
            const r = data[p];
            const g = data[p + 1];
            const b = data[p + 2];
            const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
            const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
            if (r >= 224 && g >= 224 && b >= 224 && (maxC - minC) <= 22) {
              data[p + 3] = Math.round(data[p + 3] * 0.25);
            }
          }
        }
      }

      wctx.putImageData(imgData, 0, 0);

      // 실제 그림 픽셀의 타이트 바운딩 박스 계산 (Auto-Center Crop)
      for (let y = 0; y < qH; y++) {
        for (let x = 0; x < qW; x++) {
          if (data[(y * qW + x) * 4 + 3] > 28) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
    } catch {
      minX = 0;
      minY = 0;
      maxX = qW - 1;
      maxY = qH - 1;
    }

    if (maxX < minX || maxY < minY) {
      minX = 0;
      minY = 0;
      maxX = qW - 1;
      maxY = qH - 1;
    }

    const cropW = maxX - minX + 1;
    const cropH = maxY - minY + 1;
    const out = document.createElement('canvas');
    out.width = outSize;
    out.height = outSize;
    const octx = out.getContext('2d');
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';

    const pad = Math.round(outSize * 0.05);
    const maxDraw = outSize - pad * 2;
    const scale = Math.min(maxDraw / cropW, maxDraw / cropH);
    const dw = Math.round(cropW * scale);
    const dh = Math.round(cropH * scale);
    const dx = Math.round((outSize - dw) / 2);
    const dy = Math.round((outSize - dh) / 2);

    octx.drawImage(work, minX, minY, cropW, cropH, dx, dy, dw, dh);

    let dataUrl = '';
    try {
      dataUrl = out.toDataURL('image/png');
    } catch {
      dataUrl = '';
    }
    return { canvas: out, dataUrl };
  }

  const TileAtlas = {
    entries: new Map(), // tileId -> { canvas, dataUrl }
    listeners: new Set(),
    started: false,

    onUpdate(cb) {
      if (typeof cb === 'function') this.listeners.add(cb);
    },

    notify() {
      this.listeners.forEach((cb) => {
        try {
          cb();
        } catch {
          // ignore subscriber error
        }
      });
    },

    preloadAll() {
      if (this.started) return;
      this.started = true;
      const sheets = (ASSET_PATHS && ASSET_PATHS.tileSheets) || [];
      sheets.forEach((sheet) => {
        const img = new Image();
        img.onload = () => {
          const halfW = img.naturalWidth / 2;
          const halfH = img.naturalHeight / 2;
          // 사분면 순서: 0=좌상, 1=우상, 2=좌하, 3=우하
          const quads = [
            { sx: 0, sy: 0, sw: halfW, sh: halfH },
            { sx: halfW, sy: 0, sw: img.naturalWidth - halfW, sh: halfH },
            { sx: 0, sy: halfH, sw: halfW, sh: img.naturalHeight - halfH },
            { sx: halfW, sy: halfH, sw: img.naturalWidth - halfW, sh: img.naturalHeight - halfH }
          ];
          sheet.ids.forEach((tileId, idx) => {
            const q = quads[idx];
            if (!q || !tileId) return;
            const extracted = extractQuadrantAutoCenter(img, q.sx, q.sy, q.sw, q.sh, 128);
            this.entries.set(tileId, extracted);
          });
          this.notify();
        };
        img.onerror = () => {
          // 시트 로드 실패 시 기존 내장 SVG 폴백 유지
        };
        img.src = sheet.path;
      });
    },

    getCanvas(tileId) {
      if (!tileId) return null;
      if (!this.started) this.preloadAll();
      const entry = this.entries.get(tileId);
      return entry ? entry.canvas : null;
    },

    getDataUrl(tileId) {
      if (!tileId) return '';
      if (!this.started) this.preloadAll();
      const entry = this.entries.get(tileId);
      return entry ? entry.dataUrl : '';
    }
  };

  // ==================== 🔥 3초 원두 로스팅 타이밍 바 (쿨타임 2분 30초 · PERFECT +30🫘) & 🐿️ 깜짝 터치 스팟 (쿨타임 2분 · 확정 +30🫘) ====================
  const ROAST_MINI_COOLDOWN_MS = 150 * 1000; // 2분 30초
  const ROAST_BUFF_DURATION_MS = 180 * 1000; // 3분 버프
  const SURPRISE_SPOT_COOLDOWN_MS = 120 * 1000; // 수확 시점부터 2분(120초)

  const SURPRISE_SPOT_VARIANTS = {
    golden_squirrel: {
      id: 'golden_squirrel',
      icon: '🐿️',
      name: '진안고원 황금 다람쥐',
      toast: '🐿️ 고원 다람쥐가 스페셜티 원두 +30개를 선물했어요!'
    },
    mountain_bird: {
      id: 'mountain_bird',
      icon: '🐦',
      name: '스페셜티 원두 보따리 산새',
      toast: '🐦 스페셜티 원두 보따리 산새가 원두 +30개를 물어다 주었어요!'
    },
    snowman: {
      id: 'snowman',
      icon: '❄️',
      name: '원두 품은 눈사람',
      toast: '❄️ 원두 품은 눈사람에게서 향긋한 원두 +30개를 수확했어요!'
    },
    acorn_basket: {
      id: 'acorn_basket',
      icon: '🍂',
      name: '고원 도토리·원두 바구니',
      toast: '🍂 고원 도토리·원두 바구니에서 스페셜티 원두 +30개를 수확했어요!'
    },
    star_pouch: {
      id: 'star_pouch',
      icon: '🌠',
      name: '별빛 원두 주머니',
      toast: '🌠 진안 별밤 별빛 원두 주머니에서 원두 +30개를 선물받았어요!'
    }
  };

  function toggleChatBubbleEnabled() {
    state.chatBubbleEnabled = !(state.chatBubbleEnabled !== false);
    save();
    return state.chatBubbleEnabled;
  }

  function getRoastMiniStatus(now = Date.now()) {
    const nextAt = Math.max(0, Number(state.roastMiniNextAt) || 0);
    const safeNextAt = nextAt > now + ROAST_MINI_COOLDOWN_MS * 2 ? now + ROAST_MINI_COOLDOWN_MS : nextAt;
    const remainMs = Math.max(0, safeNextAt - now);
    const buffUntil = Math.max(0, Number(state.roastBuffUntil) || 0);
    const buffRemainMs = Math.max(0, buffUntil - now);
    return {
      ready: remainMs <= 0,
      remainMs,
      remainSec: Math.ceil(remainMs / 1000),
      cooldownMs: ROAST_MINI_COOLDOWN_MS,
      buffActive: buffRemainMs > 0,
      buffRemainMs,
      buffRemainSec: Math.ceil(buffRemainMs / 1000)
    };
  }

  function completeRoastMiniGame(grade = 'PERFECT', now = Date.now()) {
    const stInfo = getRoastMiniStatus(now);
    if (!stInfo.ready) {
      return {
        ok: false,
        reason: `로스터 예열 중이에요! (${stInfo.remainSec}초 후 다시 볶을 수 있어요)`
      };
    }
    const norm = grade === 'PERFECT' ? 'PERFECT' : grade === 'GOOD' ? 'GOOD' : 'MISS';
    const beansAdded = norm === 'PERFECT' ? 30 : norm === 'GOOD' ? 25 : 15;
    state.beans = Math.max(0, Math.round((Number(state.beans) || 0) + beansAdded));
    state.roastMiniNextAt = now + ROAST_MINI_COOLDOWN_MS;
    let buffApplied = false;
    if (norm === 'PERFECT') {
      state.roastBuffUntil = now + ROAST_BUFF_DURATION_MS;
      buffApplied = true;
    }
    save({ immediate: true });
    return {
      ok: true,
      grade: norm,
      beansAdded,
      totalBeans: state.beans,
      buffApplied,
      nextReadyAt: state.roastMiniNextAt
    };
  }

  function pickWeatherSurpriseVariant() {
    const wv = global.CBWeather && typeof global.CBWeather.getVisualState === 'function'
      ? global.CBWeather.getVisualState()
      : { weather: 'CLEAR', timePhase: 'day' };
    if (wv.weather === 'SNOW') return SURPRISE_SPOT_VARIANTS.snowman;
    if (wv.weather === 'RAIN') return SURPRISE_SPOT_VARIANTS.acorn_basket;
    if (wv.timePhase === 'night') return SURPRISE_SPOT_VARIANTS.star_pouch;
    return Math.random() < 0.55
      ? SURPRISE_SPOT_VARIANTS.golden_squirrel
      : SURPRISE_SPOT_VARIANTS.mountain_bird;
  }

  function getSurpriseBeanSpot() {
    const act = state.surpriseSpotActive;
    if (!act || !act.variantId) return null;
    const variant = SURPRISE_SPOT_VARIANTS[act.variantId] || SURPRISE_SPOT_VARIANTS.golden_squirrel;
    return {
      active: true,
      beansReward: 30,
      spawnedAt: act.spawnedAt || Date.now(),
      variant
    };
  }

  function tickSurpriseBeanSpot(now = Date.now()) {
    if (state.surpriseSpotActive && state.surpriseSpotActive.variantId) {
      return { active: true, spawned: false, spot: getSurpriseBeanSpot() };
    }
    let nextAt = Math.max(0, Number(state.surpriseSpotNextAt) || 0);
    if (nextAt > now + SURPRISE_SPOT_COOLDOWN_MS * 2) {
      nextAt = now + SURPRISE_SPOT_COOLDOWN_MS;
      state.surpriseSpotNextAt = nextAt;
    }
    if (now >= nextAt) {
      const picked = pickWeatherSurpriseVariant();
      state.surpriseSpotActive = {
        variantId: picked.id,
        spawnedAt: now
      };
      save();
      return { active: true, spawned: true, spot: getSurpriseBeanSpot() };
    }
    return {
      active: false,
      spawned: false,
      remainMs: Math.max(0, nextAt - now),
      remainSec: Math.ceil(Math.max(0, nextAt - now) / 1000)
    };
  }

  function claimSurpriseBeanSpot(now = Date.now()) {
    const cur = getSurpriseBeanSpot();
    if (!cur) {
      return { ok: false, reason: '이미 수확한 깜짝 스팟이에요!' };
    }
    const beansAdded = 30;
    state.beans = Math.max(0, Math.round((Number(state.beans) || 0) + beansAdded));
    state.surpriseSpotActive = null;
    state.surpriseSpotNextAt = now + SURPRISE_SPOT_COOLDOWN_MS;
    save({ immediate: true });
    return {
      ok: true,
      beansAdded,
      totalBeans: state.beans,
      variant: cur.variant,
      nextAt: state.surpriseSpotNextAt
    };
  }

  global.CBState = {
    load,
    save,
    flushSave,
    get,
    getUnlockState,
    getMetrics,
    getInteriorBuffs,
    getWeatherBuffs,
    getBranchState,
    isBranchCompleteLandmark,
    canOpenFranchiseBranch,
    getSignatureBuffs,
    getFranchiseMetrics,
    getRoyaltyVaultCap,
    getRoyaltyVaultStatus,
    tickRoyaltyVault,
    collectRoyaltyVault,
    upgradeFranchiseBranch,
    upgradeFranchiseSlot,
    upgradeSignatureMenu,
    getSupplyBoostInfo,
    dispatchSupplyBoost,
    pickRandomOpenTown,
    getMasterStatus,
    getDeckSynergyStatus,
    getRegularGuestBuffs,
    getEligibleRegularGuests,
    recordRegularGuestVisit,
    claimRegularGuestGift,
    getRegularGuestCodex,
    getCateringMilestoneBuff,
    getUrgentOrderInfo,
    tickUrgentOrder,
    acceptUrgentOrderForPuzzle,
    fulfillUrgentOrder,
    declineUrgentOrder,
    setOfflineSessionArmed,
    getOfflineElapsedInfo,
    buildOfflineReceiptPreview,
    touchLastActiveAt,
    evaluateOfflineReceipt,
    startOfflineReceiptOpenRunBoost,
    claimOfflineReceipt,
    claimMasterReward,
    toggleGoldenAura,
    donateHonorCharity,
    upgradeInteriorEquipment,
    getSecondFloorBuffs,
    markSecondFloorSeen,
    upgradeFloor2Equipment,
    upgradeSecondFloorItem,
    buyOrSelectTerraceTheme,
    buyTerraceDecor,
    toggleTerraceDecor,
    getTruckRewardGold,
    getDeckSpec,
    getNextDeckSpec,
    getGridSize,
    getRecommendedBuildingPositions,
    applyRecommendedLayout,
    expandDeck,
    getBuildingFootprint,
    findBuildingAtCell,
    canPlaceBuildingAt,
    getZoneAt,
    findPlacedAtCell,
    canPlaceFurnitureAt,
    resolveMenuId,
    getMenuUnitPrice,
    consumeMenuStock,
    consumeAnyStockedMenu,
    getActiveQuest,
    calcStarFromCount,
    getNextStarThreshold,
    getStarMultiplier,
    getOwnedSpecial,
    getSpecialDisplayName,
    setSpecialCustomNickname,
    ensureGachaDaily,
    getGachaPricingInfo,
    pullGacha,
    exchangeStampForSpecial,
    exchangeStampForHonor,
    recallPlacedFurniture,
    removePlacedFurniture,
    ensureBeanMarketDaily,
    getBeanMarketStatus,
    buyBeanMarketPacks,
    toggleChatBubbleEnabled,
    getRoastMiniStatus,
    completeRoastMiniGame,
    getSurpriseBeanSpot,
    tickSurpriseBeanSpot,
    claimSurpriseBeanSpot,
    ensureDailyMissions,
    recordMissionProgress,
    claimDailyMission,
    claimDailyAllClear,
    hasClaimableDailyMission,
    getPlayerId,
    hasMeaningfulGuestProgress,
    // ==================== 서버 점수 검증 증거 장부 ====================
    ensureScoreEvidence() {
      const ev = state.scoreEvidence && typeof state.scoreEvidence === 'object' ? state.scoreEvidence : {};
      state.scoreEvidence = {
        wkClears: Math.max(0, Math.min(500, Math.floor(Number(ev.wkClears) || 0))),
        wkPlaySec: Math.max(0, Math.floor(Number(ev.wkPlaySec) || 0)),
        moClears: Math.max(0, Math.min(500, Math.floor(Number(ev.moClears) || 0))),
        moPlaySec: Math.max(0, Math.floor(Number(ev.moPlaySec) || 0))
      };
      return state.scoreEvidence;
    },
    // 스테이지 1판 클리어 시 호출: 실제 플레이 시간(초)과 클리어 1회를 주간·월간 장부에 함께 적립
    addScoreEvidence(playSec) {
      const ev = this.ensureScoreEvidence();
      const sec = Math.max(1, Math.min(3600, Math.round(Number(playSec) || 0)));
      ev.wkClears = Math.min(500, ev.wkClears + 1);
      ev.moClears = Math.min(500, ev.moClears + 1);
      ev.wkPlaySec += sec;
      ev.moPlaySec += sec;
      save();
      return { ...ev };
    },
    // kind: 'wk' | 'mo' — 서버가 수락한 만큼만 차감
    consumeScoreEvidence(kind, clears, playSec) {
      const ev = this.ensureScoreEvidence();
      const k = kind === 'mo' ? 'mo' : 'wk';
      ev[`${k}Clears`] = Math.max(0, ev[`${k}Clears`] - Math.max(0, Math.floor(Number(clears) || 0)));
      ev[`${k}PlaySec`] = Math.max(0, ev[`${k}PlaySec`] - Math.max(0, Math.floor(Number(playSec) || 0)));
      if (ev[`${k}Clears`] === 0) ev[`${k}PlaySec`] = 0;
      save();
    },
    resetScoreEvidence() {
      state.scoreEvidence = { wkClears: 0, wkPlaySec: 0, moClears: 0, moPlaySec: 0 };
      save();
    },
    // ==================== 화면 흔들림·진동 효과 ON/OFF ====================
    isMotionFxOn() {
      return state.motionFx !== false;
    },
    setMotionFx(flag) {
      state.motionFx = Boolean(flag);
      save();
      return state.motionFx;
    },
    // ==================== 7일 출석부 (로컬 미러) ====================
    ensureAttendance() {
      const a = state.attendance && typeof state.attendance === 'object' ? state.attendance : {};
      state.attendance = {
        stampedDays: Math.max(0, Math.min(7, Math.floor(Number(a.stampedDays) || 0))),
        lastClaimDate: typeof a.lastClaimDate === 'string' ? a.lastClaimDate : '',
        clearedDate: typeof a.clearedDate === 'string' ? a.clearedDate : '',
        cycleNo: Math.max(1, Math.floor(Number(a.cycleNo) || 1)),
        coupon: a.coupon && typeof a.coupon === 'object' ? a.coupon : null
      };
      return state.attendance;
    },
    // 오늘(KST) 사천성 1판 이상 클리어 기록 (출석 도장 활성화 조건)
    markClearedToday() {
      const a = this.ensureAttendance();
      a.clearedDate = getKstDateKey();
      save();
      return a;
    },
    // 화면에 보여 줄 현재 도장 개수 (완주 다음 날부터는 0 → 새 출석부)
    getAttendanceView() {
      const a = this.ensureAttendance();
      const today = getKstDateKey();
      const claimedToday = a.lastClaimDate === today;
      const shown = !claimedToday && a.stampedDays >= 7 ? 0 : a.stampedDays;
      return { stampedDays: shown, claimedToday, clearedToday: a.clearedDate === today, coupon: a.coupon };
    },
    // 서버가 승인한 출석 결과를 로컬 상태에 반영 + 보상 지급
    applyAttendanceResult(res) {
      const a = this.ensureAttendance();
      const day = Math.max(1, Math.min(7, Math.floor(Number(res && res.day_no) || 1)));
      const reward = (ATTENDANCE_REWARDS || []).find((r) => r.day === day) || null;
      a.stampedDays = day;
      a.lastClaimDate = getKstDateKey();
      a.cycleNo = Math.max(1, Math.floor(Number(res && res.cycle_no) || a.cycleNo));
      if (res && res.coupon) a.coupon = res.coupon;
      if (reward && !(res && res.noReward)) {
        if (reward.beans) state.beans = (Number(state.beans) || 0) + reward.beans;
        if (reward.gold) state.gold = (Number(state.gold) || 0) + reward.gold;
        if (!state.gachaState) state.gachaState = {};
        const gs = state.gachaState;
        if (reward.hintTickets) gs.hintTickets = (Number(gs.hintTickets) || 0) + reward.hintTickets;
        if (reward.shuffleTickets) gs.shuffleTickets = (Number(gs.shuffleTickets) || 0) + reward.shuffleTickets;
        if (reward.freePullTickets) gs.freePullTickets = (Number(gs.freePullTickets) || 0) + reward.freePullTickets;
      }
      save({ immediate: true });
      return { day, reward };
    },
    syncAttendanceFromServer(st) {
      if (!st || !st.ok) return;
      const a = this.ensureAttendance();
      const today = getKstDateKey();
      a.stampedDays = Math.max(0, Math.min(7, Math.floor(Number(st.stamped_days) || 0)));
      if (st.claimed_today) a.lastClaimDate = today;
      a.cycleNo = Math.max(1, Math.floor(Number(st.cycle_no) || 1));
      save();
    },
    completeTutorial() {
      state.tutorialCompleted = true;
      state.onboardingStep = 99;
      save({ immediate: true });
      return true;
    },
    // 전 세대 맞춤형 초반(Stage 1~5): Stage 5 클리어 전까지는 [사천성 시작]·[내 아바타]만 노출하는 단계적 로비
    isEarlyLobbyLocked() {
      if (state.lobbyUnlocked === true) return false;
      const prof = state.profile || {};
      if (prof.registered || (Number(state.buildingStage) || 0) > 0) return false;
      return true;
    },
    // Stage 5를 이미 클리어했지만 아직 닉네임·소속 설정으로 전체 메뉴를 열지 않은 경우(앱 재접속 등)
    needsEarlyUnlockPrompt() {
      if (!this.isEarlyLobbyLocked()) return false;
      return (Number(state.clearedStages) || 0) >= 5 || (Number(state.highestStage) || 1) >= 6;
    },
    unlockLobby() {
      if (state.lobbyUnlocked === true) return false;
      state.lobbyUnlocked = true;
      state.earlyGiftClaimed = true;
      save({ immediate: true });
      return true;
    },
    // Stage 3 클리어 첫 아바타·펫 선물(1회): 기본 헤어 1종 + 파트너 펫 1종을 무료 지급하고 자동 장착
    claimEarlyGift() {
      if (state.earlyGiftClaimed === true) return { ok: false, already: true };
      state.earlyGiftClaimed = true;
      const AvCfg = global.CBAvatarConfig;
      const gift = { hairId: 'hair_fluffy_wave', petId: 'pet_mini_hipmangi' };
      if (AvCfg && typeof AvCfg.grantAvatarPart === 'function') {
        AvCfg.grantAvatarPart(gift.hairId, { equip: true });
        AvCfg.grantAvatarPart(gift.petId, { equip: true });
      }
      save({ immediate: true });
      return { ok: true, gift };
    },
    getOnboardingStep() {
      if (state.tutorialCompleted === true) return 99;
      const n = Math.floor(Number(state.onboardingStep));
      return Number.isFinite(n) && n >= 0 ? Math.min(n, 99) : 0;
    },
    setOnboardingStep(step) {
      const n = Math.max(0, Math.min(99, Math.floor(Number(step)) || 0));
      if (state.onboardingStep === n) return n;
      state.onboardingStep = n;
      save();
      return n;
    },
    applyCloudSaveData,
    consumeRecoveryNotice,
    checkCafeLevelUp() {
      // [개발용 오버라이드] ?cafeLv=N 사용 중에는 세이브(lastSeenCafeLevel)에 반영하지 않음
      try {
        if (global.location && global.location.search && new URLSearchParams(global.location.search).has('cafeLv')) {
          const devM = getMetrics();
          const devLv = devM && devM.cafeLevel ? devM.cafeLevel.level : 1;
          return { leveledUp: false, prevLevel: devLv, newLevel: devLv };
        }
      } catch {
        // ignore
      }
      const m = getMetrics();
      const curLv = m && m.cafeLevel ? m.cafeLevel.level : 1;
      const prevLv = Math.max(1, Math.floor(Number(state.lastSeenCafeLevel) || 1));
      if (curLv <= prevLv) {
        return { leveledUp: false, prevLevel: prevLv, newLevel: curLv };
      }
      state.lastSeenCafeLevel = curLv;
      save();
      const rewardsCfg = global.CBConfig && global.CBConfig.CAFE_LEVEL_REWARDS ? global.CBConfig.CAFE_LEVEL_REWARDS : {};
      const claimed = state.claimedCafeLevelRewards || {};
      const unclaimedLevels = [];
      for (let lv = prevLv + 1; lv <= curLv; lv += 1) {
        if (rewardsCfg[lv] && !claimed[lv]) unclaimedLevels.push(lv);
      }
      return {
        leveledUp: true,
        prevLevel: prevLv,
        newLevel: curLv,
        jumped: curLv - prevLv > 1,
        cafeLevel: m.cafeLevel,
        nextCafeLevel: m.nextCafeLevel,
        interiorScore: m.interiorScore,
        unclaimedLevels
      };
    },
    claimCafeLevelReward(level) {
      const lv = Math.floor(Number(level) || 0);
      const rewardsCfg = global.CBConfig && global.CBConfig.CAFE_LEVEL_REWARDS ? global.CBConfig.CAFE_LEVEL_REWARDS : {};
      const rw = rewardsCfg[lv];
      if (!rw) return { ok: false, reason: '보상 정보가 없습니다.' };
      if (!state.claimedCafeLevelRewards || typeof state.claimedCafeLevelRewards !== 'object') {
        state.claimedCafeLevelRewards = {};
      }
      if (state.claimedCafeLevelRewards[lv]) {
        return { ok: false, alreadyClaimed: true, reason: '이미 수령한 보상입니다.' };
      }
      if (rw.gold) state.gold = (Number(state.gold) || 0) + rw.gold;
      if (rw.beans) state.beans = (Number(state.beans) || 0) + rw.beans;
      if (rw.freePullTickets && state.gachaState) {
        state.gachaState.freePullTickets = (Number(state.gachaState.freePullTickets) || 0) + rw.freePullTickets;
      }
      state.claimedCafeLevelRewards[lv] = true;
      save({ immediate: true });
      return { ok: true, level: lv, reward: rw };
    },
    recordTileMatch(tileId) {
      if (!tileId) return { newlyDiscovered: false, count: 0 };
      if (!state.tileMatchCounts || typeof state.tileMatchCounts !== 'object') {
        state.tileMatchCounts = {};
      }
      const prev = Math.max(0, Math.floor(Number(state.tileMatchCounts[tileId]) || 0));
      const next = prev + 1;
      state.tileMatchCounts[tileId] = next;
      const encMap = global.CBConfig && global.CBConfig.JINAN_ENCYCLOPEDIA_MAP ? global.CBConfig.JINAN_ENCYCLOPEDIA_MAP : {};
      const entry = encMap[tileId] || null;
      const newlyDiscovered = Boolean(entry && prev === 0);
      save();
      return { newlyDiscovered, count: next, entry };
    },
    getJinanEncyclopediaStatus() {
      const list = (global.CBConfig && global.CBConfig.JINAN_ENCYCLOPEDIA) || [];
      const counts = state.tileMatchCounts && typeof state.tileMatchCounts === 'object' ? state.tileMatchCounts : {};
      const claimed = state.claimedJinanCards && typeof state.claimedJinanCards === 'object' ? state.claimedJinanCards : {};
      let discoveredCount = 0;
      let unclaimedCount = 0;
      const items = list.map((entry) => {
        const matchCount = Math.max(0, Math.floor(Number(counts[entry.id]) || 0));
        const unlocked = matchCount > 0;
        const rewardClaimed = Boolean(claimed[entry.id]);
        if (unlocked) discoveredCount += 1;
        if (unlocked && !rewardClaimed) unclaimedCount += 1;
        return { ...entry, matchCount, unlocked, rewardClaimed };
      });
      return {
        totalCount: list.length,
        discoveredCount,
        unclaimedCount,
        items
      };
    },
    claimJinanEncyclopediaReward(entryId) {
      const encMap = global.CBConfig && global.CBConfig.JINAN_ENCYCLOPEDIA_MAP ? global.CBConfig.JINAN_ENCYCLOPEDIA_MAP : {};
      const entry = encMap[entryId];
      if (!entry) return { ok: false, reason: '도감 항목을 찾을 수 없습니다.' };
      const counts = state.tileMatchCounts || {};
      if ((Number(counts[entryId]) || 0) <= 0) {
        return { ok: false, reason: '사천성에서 먼저 해당 패를 맞춰 발견해 주세요!' };
      }
      if (!state.claimedJinanCards || typeof state.claimedJinanCards !== 'object') {
        state.claimedJinanCards = {};
      }
      if (state.claimedJinanCards[entryId]) {
        return { ok: false, alreadyClaimed: true, reason: '이미 발견 보상을 수령했습니다.' };
      }
      const beans = Number(entry.rewardBeans) || 50;
      const gold = Number(entry.rewardGold) || 2500;
      state.beans = (Number(state.beans) || 0) + beans;
      state.gold = (Number(state.gold) || 0) + gold;
      state.claimedJinanCards[entryId] = true;
      save({ immediate: true });
      return { ok: true, entry, beans, gold };
    },
    ensureWeeklyRecord,
    getDeviceUuid,
    isQrVerified,
    markQrVerified,
    updateProfile,
    recordWeeklyPuzzleScore,
    ensureMonthlyEvent,
    recordMonthlyPuzzleScore,
    setMonthlyDispatchInfo,
    getMonthlyEvent,
    getDailyCheerStatus,
    hasLikedCafeToday,
    canCheerCafeToday,
    markCafeLikedToday,
    recordCafeCheerReward,
    syncReceivedNeighborLikes,
    getRepresentativeSignatureMenu,
    getInteriorRankingScore,
    exportBackupCode,
    importBackupCode,
    ImageCache,
    TileAtlas
  };
})(window);
