// ============================================================================
// js/state.js — localStorage 자동 저장/불러오기 및 게임 상태·지표 관리
// 저장 키: coffeebrew_tycoon_v1
// ============================================================================

(function (global) {
  'use strict';

  const {
    GAME_CONFIG,
    ASSET_PATHS,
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

    const fp = GAME_CONFIG.BUILDING_FOOTPRINTS;
    return {
      beans: GAME_CONFIG.startingBeans,
      gold: GAME_CONFIG.startingGold,
      hearts: 0,
      buildingStage: 0, // 0 ~ 4
      // 데크 부지 확장 단계 (1 ~ 5: 14x14 ~ 30x30)
      deckLevel: 1,
      // 본채·독채 건물 그리드 위치 (꾸미기 모드에서 재배치 가능)
      buildingPositions: {
        main: { r: fp.main.defaultR, c: fp.main.defaultC },
        hall: { r: fp.hall.defaultR, c: fp.hall.defaultC },
        leftCabin: { r: fp.leftCabin.defaultR, c: fp.leftCabin.defaultC }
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
      const maxDeckLv = GAME_CONFIG.DECK_EXPANSIONS.length;
      const migratedDeckLv = Math.max(1, Math.min(maxDeckLv, Number(parsed.deckLevel) || 1));
      const pPos = parsed.buildingPositions || {};
      const sanitizePos = (saved, fallback) => ({
        r: Number.isFinite(Number(saved && saved.r)) ? Number(saved.r) : fallback.r,
        c: Number.isFinite(Number(saved && saved.c)) ? Number(saved.c) : fallback.c
      });

      state = {
        ...def,
        ...parsed,
        deckLevel: migratedDeckLv,
        buildingPositions: {
          main: sanitizePos(pPos.main, def.buildingPositions.main),
          hall: sanitizePos(pPos.hall, def.buildingPositions.hall),
          leftCabin: sanitizePos(pPos.leftCabin, def.buildingPositions.leftCabin)
        },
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

      // 이미 확장된 데크(Lv.2+)인데 건물들이 기존 14x14 기본 좌표에 몰려 있으면 새 크기에 맞춰 자동 재배치
      const lv1Bld = GAME_CONFIG.DECK_EXPANSIONS[0].buildings;
      const bp = state.buildingPositions;
      const isStuckAtLv1 =
        state.deckLevel > 1 &&
        bp.main.r === lv1Bld.main.r && bp.main.c === lv1Bld.main.c &&
        bp.hall.r === lv1Bld.hall.r && bp.hall.c === lv1Bld.hall.c &&
        bp.leftCabin.r === lv1Bld.leftCabin.r && bp.leftCabin.c === lv1Bld.leftCabin.c;
      if (isStuckAtLv1) {
        applyRecommendedLayout(state.deckLevel, { ...lv1Bld.main });
        save();
      }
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
      main: { r: b.main.r, c: b.main.c },
      hall: { r: b.hall.r, c: b.hall.c },
      leftCabin: { r: b.leftCabin.r, c: b.leftCabin.c }
    };
  }

  // 확장된 데크 크기에 알맞게 본채·독채를 여유로운 ㄷ자 구도로 재배치하고 기존 가구도 겹침 없이 중앙 마당으로 자연 이동
  function applyRecommendedLayout(targetLevel = state.deckLevel, prevMainPos = null) {
    const prevMain = prevMainPos || { ...state.buildingPositions.main };
    const nextBld = getRecommendedBuildingPositions(targetLevel);
    const spec = getDeckSpec(targetLevel);
    const N = spec.gridSize;

    state.buildingPositions = nextBld;

    const dR = nextBld.main.r - prevMain.r;
    const dC = nextBld.main.c - prevMain.c;

    // 기존 배치 가구도 본채 이동량만큼 부드럽게 따라가며 건물·다른 가구와 겹치지 않는 가장 가까운 빈 칸으로 정렬
    const placed = state.placedFurniture;
    const oldList = placed.map((pf) => ({ ...pf }));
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

    oldList.forEach((pf) => {
      const def = FURNITURE_MAP[pf.itemId];
      const sr = (def && def.spanR) || 1;
      const sc = (def && def.spanC) || 1;
      const baseR = Math.max(1, Math.min(N - 1 - sr, pf.r + dR));
      const baseC = Math.max(1, Math.min(N - 1 - sc, pf.c + dC));

      let placedOk = false;
      for (let radius = 0; radius <= 12 && !placedOk; radius++) {
        for (let rr = baseR - radius; rr <= baseR + radius && !placedOk; rr++) {
          for (let cc = baseC - radius; cc <= baseC + radius && !placedOk; cc++) {
            if (rr < 1 || cc < 1 || rr + sr > N - 1 || cc + sc > N - 1) continue;
            if (overlapsAnyBuilding(rr, cc, sr, sc)) continue;
            if (overlapsPlaced(rr, cc, sr, sc)) continue;
            state.placedFurniture.push({ ...pf, r: rr, c: cc });
            placedOk = true;
          }
        }
      }
      if (!placedOk) {
        state.placedFurniture.push({ ...pf, r: baseR, c: baseC });
      }
    });

    return nextBld;
  }

  // 오직 게임머니(gold)만으로 데크 부지 확장 실행 + 확장 크기에 맞춘 본채·독채 자동 배치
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
    save();
    return { ok: true, prevSpec, nextSpec };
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
    const keys = ['leftCabin', 'hall', 'main'];
    for (const key of keys) {
      const fp = getBuildingFootprint(key);
      if (!fp || state.buildingStage < fp.reqStage) continue;
      if (r >= fp.r && r < fp.r + fp.spanR && c >= fp.c && c < fp.c + fp.spanC) {
        return fp;
      }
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

    // 다른 완공 건물과 겹침 검사
    const allKeys = ['main', 'hall', 'leftCabin'];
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

  // 특정 N×N 칸이 어느 구역에 속하는지 판별 (확장된 외곽 데크는 모두 자유 배치 광장)
  function getZoneAt(r, c) {
    const N = getGridSize();
    if (r < 0 || r >= N || c < 0 || c >= N) return null;

    for (const key of Object.keys(DECK_ZONES)) {
      const z = DECK_ZONES[key];
      if (r >= z.rMin && r <= z.rMax && c >= z.cMin && c <= z.cMax) {
        return z;
      }
    }

    // 확장된 데크(18x18~30x30) 또는 건물 이동 후 비워진 상단 데크 여백
    if (r >= 1 && r <= N - 2 && c >= 1 && c <= N - 2) {
      return {
        id: 'expanded',
        name: N > 14 ? '확장 데크 광장' : '데크 마당',
        rMin: 1,
        rMax: N - 2,
        cMin: 1,
        cMax: N - 2,
        reqStage: 0
      };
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
          return { ok: false, reason: '데크 배치 가능 구역(계단/난간 제외)을 선택하세요.' };
        }
        if (state.buildingStage < zone.reqStage) {
          return { ok: false, reason: `${zone.name}은(는) ${zone.reqStage}차 건축 후 열립니다.` };
        }
        if (zone.id !== 'expanded' && !def.allowedZones.includes(zone.id)) {
          const names = def.allowedZones.map((zid) => DECK_ZONES[zid].name).join(', ');
          return { ok: false, reason: `이 가구는 [${names}] 또는 확장 데크에 배치할 수 있어요.` };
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

  global.CBState = {
    load,
    save,
    get,
    getMetrics,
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
    getMenuUnitPrice,
    getActiveQuest,
    ImageCache,
    TileAtlas
  };
})(window);
