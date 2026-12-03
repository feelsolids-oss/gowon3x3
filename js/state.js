// ============================================================================
// js/state.js — localStorage 자동 저장/불러오기 및 게임 상태·지표 관리
// 저장 키: coffeebrew_tycoon_v1
// ============================================================================

(function (global) {
  'use strict';

  const {
    GAME_CONFIG,
    BUILDING_STAGES,
    FURNITURE_MAP,
    MENU_CATALOG,
    MENU_MAP,
    CAFE_LEVELS,
    QUEST_LIST,
    DECK_ZONES
  } = global.CBConfig;

  function createDefaultState() {
    const menus = {};
    MENU_CATALOG.forEach((m) => {
      menus[m.id] = {
        unlocked: m.id === 'brew_americano',
        level: 1,
        stock: m.id === 'brew_americano' ? 4 : 0
      };
    });

    return {
      beans: GAME_CONFIG.startingBeans,
      gold: GAME_CONFIG.startingGold,
      hearts: 0,
      buildingStage: 0, // 0 ~ 4
      // 14x14 데크 배치 가구: [{ uid, itemId, r, c }]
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
      // 설정 & 오프라인 수익
      muted: false,
      lastSavedAt: Date.now()
    };
  }

  let state = createDefaultState();

  function load() {
    try {
      const raw = localStorage.getItem(GAME_CONFIG.storageKey);
      if (!raw) {
        state = createDefaultState();
        return state;
      }
      const parsed = JSON.parse(raw);
      const def = createDefaultState();
      state = {
        ...def,
        ...parsed,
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
      return state;
    } catch {
      state = createDefaultState();
      return state;
    }
  }

  function save() {
    state.lastSavedAt = Date.now();
    try {
      localStorage.setItem(GAME_CONFIG.storageKey, JSON.stringify(state));
    } catch {
      // ignore quota error
    }
  }

  function get() {
    return state;
  }

  // 현재 인테리어 점수, 카페 레벨, 팁 확률, 스폰 간격, 추가 객단가 등 파생 지표 계산
  function getMetrics() {
    const bStage = BUILDING_STAGES[state.buildingStage] || BUILDING_STAGES[0];
    let interiorScore = bStage.interiorBonus;
    let tipChance = GAME_CONFIG.baseTipChance;
    let extraSeats = 0;
    let salesBonus = 0;
    let spawnSpeedBonusMs = 0;

    state.placedFurniture.forEach((pf) => {
      const def = FURNITURE_MAP[pf.itemId];
      if (!def) return;
      interiorScore += def.interiorScore;
      tipChance += def.tipBonus || 0;
      extraSeats += def.seats || 0;
      salesBonus += def.salesBonus || 0;
      spawnSpeedBonusMs += def.spawnSpeedBonusMs || 0;
    });

    // ♥ 하트 경험치도 인테리어 점수에 소량 가산 (10하트당 +1점)
    interiorScore += Math.floor((state.hearts || 0) / 10);

    let cafeLevel = CAFE_LEVELS[0];
    let nextCafeLevel = null;
    for (let i = 0; i < CAFE_LEVELS.length; i++) {
      if (interiorScore >= CAFE_LEVELS[i].minScore) {
        cafeLevel = CAFE_LEVELS[i];
        nextCafeLevel = CAFE_LEVELS[i + 1] || null;
      }
    }

    // 분위기 점수 + 메뉴 입간판 보너스만큼 손님 방문 주기 단축
    const guestSpawnMs = Math.max(
      GAME_CONFIG.minGuestSpawnMs,
      Math.round(GAME_CONFIG.baseGuestSpawnMs - interiorScore * 3.5 - spawnSpeedBonusMs)
    );

    const maxGuests = bStage.maxSeatsBase + extraSeats;
    const unlockedZones = new Set(bStage.unlockedZones);

    return {
      bStage,
      interiorScore,
      cafeLevel,
      nextCafeLevel,
      tipChance: Math.min(0.8, tipChance),
      guestSpawnMs,
      maxGuests,
      salesBonus,
      unlockedZones
    };
  }

  // 특정 14x14 칸이 어느 구역에 속하는지 판별
  function getZoneAt(r, c) {
    for (const key of Object.keys(DECK_ZONES)) {
      const z = DECK_ZONES[key];
      if (r >= z.rMin && r <= z.rMax && c >= z.cMin && c <= z.cMax) {
        return z;
      }
    }
    return null;
  }

  // 특정 칸 (r, c)를 점유하고 있는 가구 찾기 (2x2 가구 지원)
  function findPlacedAtCell(r, c, ignoreUid = null) {
    return state.placedFurniture.find((pf) => {
      if (pf.uid === ignoreUid) return false;
      const def = FURNITURE_MAP[pf.itemId];
      const sr = (def && def.spanR) || 1;
      const sc = (def && def.spanC) || 1;
      return r >= pf.r && r < pf.r + sr && c >= pf.c && c < pf.c + sc;
    }) || null;
  }

  // 해당 칸에 특정 가구(1x1 또는 2x2)를 배치/이동 가능한지 검사
  function canPlaceFurnitureAt(itemId, r, c, ignoreUid = null) {
    const def = FURNITURE_MAP[itemId];
    if (!def) return { ok: false, reason: '존재하지 않는 가구입니다.' };

    // 신규 구매 시 최대 배치 개수(maxCount) 검사
    if (ignoreUid === null && def.maxCount) {
      const ownedCount = state.placedFurniture.filter((p) => p.itemId === itemId).length;
      if (ownedCount >= def.maxCount) {
        return { ok: false, reason: `${def.name}은(는) 최대 ${def.maxCount}개까지 배치할 수 있어요.` };
      }
    }

    const sr = def.spanR || 1;
    const sc = def.spanC || 1;
    let primaryZone = null;

    for (let dr = 0; dr < sr; dr++) {
      for (let dc = 0; dc < sc; dc++) {
        const cr = r + dr;
        const cc = c + dc;
        if (cr < 0 || cr >= GAME_CONFIG.gridRows || cc < 0 || cc >= GAME_CONFIG.gridCols) {
          return { ok: false, reason: `${sr}×${sc} 크기가 데크 밖으로 벗어납니다.` };
        }
        const zone = getZoneAt(cr, cc);
        if (!zone) {
          return { ok: false, reason: '데크 배치 가능 구역(계단/난간 제외)을 선택하세요.' };
        }
        if (state.buildingStage < zone.reqStage) {
          return { ok: false, reason: `${zone.name}은(는) ${zone.reqStage}차 건축 후 열립니다.` };
        }
        if (!def.allowedZones.includes(zone.id)) {
          const names = def.allowedZones.map((zid) => DECK_ZONES[zid].name).join(', ');
          return { ok: false, reason: `이 가구는 [${names}]에 배치할 수 있어요.` };
        }
        if (findPlacedAtCell(cr, cc, ignoreUid)) {
          return { ok: false, reason: '이미 다른 가구와 겹치는 칸입니다.' };
        }
        if (!primaryZone) primaryZone = zone;
      }
    }
    return { ok: true, zone: primaryZone };
  }

  // 메뉴 판매 단가 계산 (레시피 레벨 + 설비 보너스 + 재고 유무 2배)
  function getMenuUnitPrice(menuId, hasStock) {
    const def = MENU_MAP[menuId] || MENU_CATALOG[0];
    const st = state.menus[menuId] || { level: 1, stock: 0 };
    const m = getMetrics();
    const recipeScaled = Math.round(def.basePrice * (1 + (st.level - 1) * 0.25));
    const base = recipeScaled + Math.round(m.salesBonus * 0.5);
    return hasStock ? base * 2 : base;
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

  global.CBState = {
    load,
    save,
    get,
    getMetrics,
    getZoneAt,
    findPlacedAtCell,
    canPlaceFurnitureAt,
    getMenuUnitPrice,
    getActiveQuest,
    ImageCache
  };
})(window);
