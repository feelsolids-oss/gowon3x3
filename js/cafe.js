// ============================================================================
// js/cafe.js — 《아이러브커피》풍 2D 쿼터뷰(2:1 아이소메트릭) 14×14 우드 데크 엔진
// - gridToIso(row, col) / isoToGrid(screenX, screenY) (tileW=44, tileH=22 기준)
// - 매 프레임 Painter's Algorithm (depth = row + col 오름차순) 원근 렌더링
// - 5단계 둥근 미니어처 건축 + '쿵' 스케일 바운스 + 2등신 치비 손님 AI
// ============================================================================

(function (global) {
  'use strict';

  const {
    GAME_CONFIG,
    ASSET_PATHS,
    DECK_ZONES,
    ALL_FURNITURE_MAP: FURNITURE_MAP,
    MENU_CATALOG
  } = global.CBConfig;

  const AudioFX = global.CBAudio;
  const State = global.CBState;

  // 2:1 아이소메트릭 논리 캔버스 좌표계 (반응형 스케일링 + 카메라 줌/팬 지원)
  const LOGICAL_W = 680;
  const LOGICAL_H = 540;
  const VP_CX = LOGICAL_W / 2;
  const VP_CY = LOGICAL_H / 2;
  const TILE_W = 44;
  const TILE_H = 22;
  const CENTER_X = 340;
  const ORIGIN_Y = 178;
  const DECK_DEPTH_PX = 14;
  const OUTLINE = '#4A3123';

  // Step 3 손님 4종 (2인 합본 이미지에서 좌/우 50% 자동 분할 등록)
  // naturalFacing: 원본 일러스트가 자연스럽게 바라보는 가로 방향 (+1=오른쪽, -1=왼쪽)
  const CHIBI_GUESTS = [
    { id: 'young_woman', role: '단발 여성',     spriteKey: 'young_woman', naturalFacing: 1,  targetH: 48, hair: '#6B4634', shirt: '#F699A8', skin: '#FFE4CE', bobHair: true },
    { id: 'kid',         role: '어린이 손님',   spriteKey: 'kid',         naturalFacing: -1, targetH: 40, hair: '#3B3230', shirt: '#FFF0A8', skin: '#FFE4CE', backpack: '#F07A7A' },
    { id: 'hiker',       role: '마이산 등산객', spriteKey: 'hiker',       naturalFacing: 1,  targetH: 50, hair: '#453126', shirt: '#E57A5C', skin: '#FAD6B8', hat: '#C7A27C', backpack: '#558B62' },
    { id: 'senior',      role: '동네 어르신',   spriteKey: 'senior',      naturalFacing: -1, targetH: 48, hair: '#D6D2CE', shirt: '#B58457', skin: '#F9DAC0' }
  ];

  // ==================== 하이브리드 스프라이트 로더 (흰 배경 자동 투명화 전처리 포함) ====================
  // - JPG 또는 누끼 전 흰 배경(#FAFAFA 이상 밝은 외곽 픽셀)을 외곽 플러드필(BFS)로 자동 투명화
  // - 건물 내부의 크림 간판·하얀 컵·유리 반사는 손상 없이 보존
  // - 1px 소프트 안티앨리어싱 페더링 + 비투명 영역 자동 트림(Bounding Box Crop)
  const SpriteLoader = {
    cache: new Map(),
    namedSprites: new Map(),

    /**
     * 로드된 이미지(또는 분할된 오프스크린 캔버스)에서 외곽 흰색 배경(#FAFAFA 이상)을 투명 처리하고 여백을 트림
     */
    preprocessWhiteKey(img, whiteThreshold = 244) {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h) return img;

      try {
        const off = document.createElement('canvas');
        off.width = w;
        off.height = h;
        const octx = off.getContext('2d', { willReadFrequently: true });
        octx.drawImage(img, 0, 0);

        const imgData = octx.getImageData(0, 0, w, h);
        const data = imgData.data;
        const total = w * h;
        const visited = new Uint8Array(total);
        const isBg = new Uint8Array(total);
        const queue = new Int32Array(total);
        let qHead = 0;
        let qTail = 0;

        const isNearWhite = (pIdx) => {
          const i = pIdx * 4;
          const a = data[i + 3];
          if (a < 16) return true;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          // #FAFAFA(250) 및 JPG 미세 압축 노이즈(242~255)까지 부드럽게 외곽 배경으로 인식
          return r >= whiteThreshold && g >= whiteThreshold && b >= whiteThreshold && Math.max(r, g, b) - Math.min(r, g, b) <= 14;
        };

        const enqueue = (x, y) => {
          const idx = y * w + x;
          if (visited[idx]) return;
          visited[idx] = 1;
          if (isNearWhite(idx)) {
            isBg[idx] = 1;
            queue[qTail++] = idx;
          }
        };

        // 4면 외곽 테두리에서 플러드필 시작
        for (let x = 0; x < w; x++) {
          enqueue(x, 0);
          enqueue(x, h - 1);
        }
        for (let y = 1; y < h - 1; y++) {
          enqueue(0, y);
          enqueue(w - 1, y);
        }

        while (qHead < qTail) {
          const idx = queue[qHead++];
          const x = idx % w;
          const y = (idx - x) / w;
          if (x > 0) enqueue(x - 1, y);
          if (x < w - 1) enqueue(x + 1, y);
          if (y > 0) enqueue(x, y - 1);
          if (y < h - 1) enqueue(x, y + 1);
        }

        // 1차: 외곽 배경 픽셀 완전 투명화
        for (let idx = 0; idx < total; idx++) {
          if (isBg[idx]) {
            data[idx * 4 + 3] = 0;
          }
        }

        // 2차: 배경과 맞닿은 1px 경계 프린지 부드럽게 페더링 + 실제 불투명 바운딩 박스 계산
        let minX = w;
        let minY = h;
        let maxX = 0;
        let maxY = 0;

        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = y * w + x;
            if (isBg[idx]) continue;
            const i = idx * 4;
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];

            const touchesBg =
              (x > 0 && isBg[idx - 1]) ||
              (x < w - 1 && isBg[idx + 1]) ||
              (y > 0 && isBg[idx - w]) ||
              (y < h - 1 && isBg[idx + w]);

            if (touchesBg && r >= 225 && g >= 225 && b >= 225) {
              const lum = (r + g + b) / 3;
              const fade = Math.max(0, Math.min(1, (250 - lum) / 28));
              data[i + 3] = Math.round(data[i + 3] * fade);
            }

            if (data[i + 3] > 24) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }

        octx.putImageData(imgData, 0, 0);

        if (maxX <= minX || maxY <= minY) return off;

        const pad = 2;
        const cx = Math.max(0, minX - pad);
        const cy = Math.max(0, minY - pad);
        const cw = Math.min(w - cx, maxX - minX + 1 + pad * 2);
        const ch = Math.min(h - cy, maxY - minY + 1 + pad * 2);

        const trimmed = document.createElement('canvas');
        trimmed.width = cw;
        trimmed.height = ch;
        trimmed.getContext('2d').drawImage(off, cx, cy, cw, ch, 0, 0, cw, ch);
        return trimmed;
      } catch {
        // file:// 보안 제한 등 예외 시 원본 이미지 그대로 안전 폴백
        return img;
      }
    },

    get(path) {
      if (!path) return null;
      if (this.cache.has(path)) {
        const entry = this.cache.get(path);
        return entry.ok ? entry.canvas : null;
      }
      const entry = { ok: false, canvas: null };
      this.cache.set(path, entry);
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        entry.canvas = this.preprocessWhiteKey(img, 244);
        entry.ok = true;
      };
      img.onerror = () => {
        entry.ok = false;
      };
      img.src = path;
      return null;
    },

    /**
     * 2인 합본 이미지(좌 0~50%, 우 50~100%)를 오프스크린 Canvas에서 절반씩 분할 + 흰 배경 자동 투명화 후 등록
     */
    loadSplitPair(path, leftKey, rightKey) {
      if (!path || this.namedSprites.has(leftKey)) return;
      this.namedSprites.set(leftKey, null);
      this.namedSprites.set(rightKey, null);

      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const halfW = Math.floor(w / 2);
        if (halfW <= 0 || h <= 0) return;

        const sliceHalf = (sx, sw) => {
          const c = document.createElement('canvas');
          c.width = sw;
          c.height = h;
          c.getContext('2d').drawImage(img, sx, 0, sw, h, 0, 0, sw, h);
          return this.preprocessWhiteKey(c, 244);
        };

        this.namedSprites.set(leftKey, sliceHalf(0, halfW));
        this.namedSprites.set(rightKey, sliceHalf(halfW, w - halfW));
      };
      img.src = path;
    },

    getNamed(key) {
      return this.namedSprites.get(key) || null;
    }
  };

  // ==================== 2:1 아이소메트릭 좌표 변환 (카메라 역변환 포함) ====================
  function gridToIso(row, col) {
    return {
      x: CENTER_X + (col - row) * (TILE_W / 2),
      y: ORIGIN_Y + (col + row) * (TILE_H / 2)
    };
  }

  function worldToGrid(wx, wy) {
    const dx = wx - CENTER_X;
    const dy = wy - ORIGIN_Y;
    const col = Math.floor((dx / (TILE_W / 2) + dy / (TILE_H / 2)) / 2);
    const row = Math.floor((dy / (TILE_H / 2) - dx / (TILE_W / 2)) / 2);
    return { row, col };
  }

  // 논리 캔버스 좌표(screenX, screenY) -> 현재 카메라(camX, camY, zoom) 역변환 -> 타일(row, col)
  function isoToGrid(screenX, screenY) {
    const z = CafeEngine.zoom || 1;
    const wx = (screenX - VP_CX) / z + CafeEngine.camX;
    const wy = (screenY - VP_CY) / z + CafeEngine.camY;
    return worldToGrid(wx, wy);
  }

  // 마름모 타일 폴리곤 헬퍼
  function traceDiamond(ctx, row, col, spanR = 1, spanC = 1) {
    const pTop = gridToIso(row, col);
    const pRight = gridToIso(row, col + spanC);
    const pBot = gridToIso(row + spanR, col + spanC);
    const pLeft = gridToIso(row + spanR, col);
    ctx.beginPath();
    ctx.moveTo(pTop.x, pTop.y);
    ctx.lineTo(pRight.x, pRight.y);
    ctx.lineTo(pBot.x, pBot.y);
    ctx.lineTo(pLeft.x, pLeft.y);
    ctx.closePath();
  }

  // 아이소메트릭 직육면체 그리기 헬퍼 (상판, 좌하 앞면, 우하 옆면)
  function drawIsoBox(ctx, r, c, spanR, spanC, height, colors) {
    const pTop = gridToIso(r, c);
    const pRight = gridToIso(r, c + spanC);
    const pBot = gridToIso(r + spanR, c + spanC);
    const pLeft = gridToIso(r + spanR, c);

    // 좌하 앞면 (SW facing: pLeft -> pBot)
    ctx.fillStyle = colors.left;
    ctx.beginPath();
    ctx.moveTo(pLeft.x, pLeft.y - height);
    ctx.lineTo(pBot.x, pBot.y - height);
    ctx.lineTo(pBot.x, pBot.y);
    ctx.lineTo(pLeft.x, pLeft.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = colors.strokeWidth || 2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 우하 옆면 (SE facing: pBot -> pRight)
    ctx.fillStyle = colors.right;
    ctx.beginPath();
    ctx.moveTo(pBot.x, pBot.y - height);
    ctx.lineTo(pRight.x, pRight.y - height);
    ctx.lineTo(pRight.x, pRight.y);
    ctx.lineTo(pBot.x, pBot.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 상판 (Top roof)
    ctx.fillStyle = colors.top;
    ctx.beginPath();
    ctx.moveTo(pTop.x, pTop.y - height);
    ctx.lineTo(pRight.x, pRight.y - height);
    ctx.lineTo(pBot.x, pBot.y - height);
    ctx.lineTo(pLeft.x, pLeft.y - height);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    return { pTop, pRight, pBot, pLeft };
  }

  const CafeEngine = {
    canvas: null,
    ctx: null,
    callbacks: null,
    rafId: null,
    lastTs: 0,
    active: true,

    // 카메라 줌 & 팬 상태 (0.45x ~ 1.45x, 부드러운 lerp)
    camX: CENTER_X,
    camY: VP_CY,
    targetCamX: CENTER_X,
    targetCamY: VP_CY,
    zoom: 1.0,
    targetZoom: 1.0,
    overviewLocked: true, // '🏠 한눈에' 전체보기 상태에서는 카메라 드래그 팬 잠금!
    panDrag: null,
    pinchState: null,
    objectDrag: null,
    lastTouchEndAt: 0,

    // 꾸미기 모드 상태 (가구 + 본채 건물 정밀 선택 · 실시간 미리보기 · 자석 스냅 · 순환 전환)
    decorateMode: false,
    pendingBuyItemId: null,
    movingFurnUid: null,
    movingBuildingKey: null,
    hoverCell: null,
    previewCell: null,
    lastPickCycle: null,

    // 데크 확장 물결 애니메이션 & 반짝이 파티클 & 클릭 가능한 나무 팻말 / 한정판 이름표 히트박스
    expandAnim: null,
    expandSparks: [],
    expandSignWorldRect: null,
    specialNameplateHits: [],
    guestGiftHits: [],
    nextChatBubbleAt: 0,
    nextGuestGiftAt: 0,

    // 건물 '쿵!' 스케일 바운스 애니메이션
    buildBounceStart: 0,
    buildDust: [],

    // Stage 4 커피부릉 트럭 주행 상태 ('parked' | 'departing' | 'away' | 'returning')
    truckAnimPhase: 'parked',
    truckAnimStart: 0,
    truckOffset: 0,
    truckRumble: 0,
    photoFlashes: [],

    // 바리스타 부부 반응 애니메이션 타이머
    husbandActiveUntil: 0,
    wifeActiveUntil: 0,

    // 손님 AI & 플로팅 이펙트
    guests: [],
    guestSeq: 1,
    nextSpawnAt: 0,
    floats: [],
    idleHandle: null,

    gridToIso,
    isoToGrid,

    // ==================== 동적 데크 & 건물 기준 좌표 헬퍼 ====================
    getStairSpan(N = State.getGridSize()) {
      const start = Math.max(4, Math.round(N * 0.52));
      const width = 4.0;
      return { start, width, center: start + width * 0.5 };
    },

    getMainAnchors() {
      const baseFp = this._previewOverride && this._previewOverride.mainFp
        ? this._previewOverride.mainFp
        : State.getBuildingFootprint('main');
      const fp =
        !this._previewOverride &&
        this.decorateMode &&
        this.movingBuildingKey === 'main' &&
        this.objectDrag &&
        this.objectDrag.moved &&
        this.previewCell
          ? { ...baseFp, r: this.previewCell.r, c: this.previewCell.c }
          : baseFp;
      const r = fp.r;
      const c = fp.c;
      return {
        fp,
        anchor: gridToIso(r + 1.9, c + 2.7),
        miniAnchor: gridToIso(r + 1.7, c + 2.6),
        baristaR: r + 3.5,
        baristaC: c + 2.1,
        wifeR: r + 3.5,
        wifeC: c + 4.2,
        orderR: r + 4.2,
        orderCMin: c + 1.8,
        orderCMax: c + 5.0,
        depth: (r + 1.8) + (c + 2.8)
      };
    },

    getTruckBasePos(N = State.getGridSize()) {
      return gridToIso(N * 0.54, N + 1.85);
    },

    // 단계별 커피부릉 편대 배치 슬롯 (4단계=1대, 5단계=2대, 6단계=3대 · 뒤쪽 ↗ -> 앞쪽 ↙ 원근 순서)
    getTruckConvoySlots(bStage, N = State.getGridSize()) {
      const count = bStage >= 6 ? 3 : bStage === 5 ? 2 : bStage >= 4 ? 1 : 0;
      if (count <= 0) return [];
      if (count === 1) {
        return [{ variant: 1, pos: gridToIso(N * 0.54, N + 1.85), w: 120, isLead: true }];
      }
      if (count === 2) {
        return [
          { variant: 2, pos: gridToIso(N * 0.34, N + 1.90), w: 108, isLead: false },
          { variant: 1, pos: gridToIso(N * 0.68, N + 1.90), w: 112, isLead: true }
        ];
      }
      return [
        { variant: 3, pos: gridToIso(N * 0.22, N + 1.92), w: 102, isLead: false },
        { variant: 2, pos: gridToIso(N * 0.51, N + 1.92), w: 104, isLead: false },
        { variant: 1, pos: gridToIso(N * 0.80, N + 1.92), w: 106, isLead: true }
      ];
    },

    // ==================== 카메라 제어 (줌 / 팬 / 바운더리 클램핑) ====================
    getDefaultCamera(gridSize = State.getGridSize()) {
      const spec =
        GAME_CONFIG.DECK_EXPANSIONS.find((d) => d.gridSize === gridSize) ||
        State.getDeckSpec();
      return {
        x: CENTER_X,
        y: VP_CY + (gridSize - 14) * (TILE_H / 2),
        zoom: spec.defaultZoom
      };
    },

    clampCamera(x, y, zoom) {
      const minZ = GAME_CONFIG.cameraMinZoom || 0.45;
      const maxZ = GAME_CONFIG.cameraMaxZoom || 1.45;
      const z = Math.max(minZ, Math.min(maxZ, zoom));
      const N = State.getGridSize();
      const maxPanX = N * (TILE_W / 2) * 0.68 + 85;
      const minY = ORIGIN_Y - 98;
      const maxY = ORIGIN_Y + N * TILE_H + 75;
      return {
        x: Math.max(CENTER_X - maxPanX, Math.min(CENTER_X + maxPanX, x)),
        y: Math.max(minY, Math.min(maxY, y)),
        zoom: z
      };
    },

    syncOverviewLockUi() {
      if (this.canvas) {
        const lockCanvas = Boolean(this.overviewLocked && !this.decorateMode);
        this.canvas.classList.toggle('is-overview-locked', lockCanvas);
      }
      const btn = document.getElementById('camResetBtn');
      if (btn) {
        btn.classList.toggle('is-overview-active', Boolean(this.overviewLocked));
      }
    },

    resetCameraView(instant = false) {
      const def = this.getDefaultCamera();
      this.overviewLocked = true;
      this.targetCamX = def.x;
      this.targetCamY = def.y;
      this.targetZoom = def.zoom;
      if (instant) {
        this.camX = def.x;
        this.camY = def.y;
        this.zoom = def.zoom;
      }
      this.syncOverviewLockUi();
    },

    zoomIn() {
      const c = this.clampCamera(this.targetCamX, this.targetCamY, this.targetZoom + 0.16);
      this.targetZoom = c.zoom;
      this.overviewLocked = false;
      this.syncOverviewLockUi();
    },

    zoomOut() {
      const def = this.getDefaultCamera();
      const nextZ = this.targetZoom - 0.16;
      if (nextZ <= def.zoom + 0.02) {
        this.resetCameraView(false);
        return;
      }
      const c = this.clampCamera(this.targetCamX, this.targetCamY, nextZ);
      this.targetZoom = c.zoom;
      this.overviewLocked = false;
      this.syncOverviewLockUi();
    },

    screenToWorld(sx, sy) {
      const z = this.zoom || 1;
      return {
        x: (sx - VP_CX) / z + this.camX,
        y: (sy - VP_CY) / z + this.camY
      };
    },

    clientToLogical(e) {
      const rect = this.canvas.getBoundingClientRect();
      const sx = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
      const sy = ((e.clientY - rect.top) / rect.height) * LOGICAL_H;
      const world = this.screenToWorld(sx, sy);
      const { row, col } = isoToGrid(sx, sy);
      return { sx, sy, x: world.x, y: world.y, r: row, c: col };
    },

    init(canvasEl, callbacks) {
      this.canvas = canvasEl;
      this.ctx = canvasEl.getContext('2d');
      this.callbacks = callbacks || {};

      // 핵심 쿼터뷰 에셋(Step 1 & Step 2) 즉시 프리로드 + 흰 배경 자동 투명화 전처리
      SpriteLoader.get(ASSET_PATHS.deckBase);
      SpriteLoader.get(ASSET_PATHS.buildings.stage1Mini);
      SpriteLoader.get(ASSET_PATHS.buildings.stage2Yellow);
      SpriteLoader.get(ASSET_PATHS.buildings.stage3Hall);
      SpriteLoader.get(ASSET_PATHS.furniture.yellow_parasol);
      SpriteLoader.get(ASSET_PATHS.furniture.stand_sign);
      SpriteLoader.get(ASSET_PATHS.furniture.hipmangi_standee);
      SpriteLoader.get(ASSET_PATHS.truck);

      // Step 3 캐릭터 에셋 프리로드 + 2인 합본 좌/우 50% 자동 분할 등록
      SpriteLoader.get(ASSET_PATHS.characters.baristaHusband);
      SpriteLoader.get(ASSET_PATHS.characters.baristaWife);
      SpriteLoader.loadSplitPair(ASSET_PATHS.characters.customersYoung, 'young_woman', 'kid');
      SpriteLoader.loadSplitPair(ASSET_PATHS.characters.customersLocal, 'hiker', 'senior');

      // 주간 한정 SSR 5종 에셋은 실제 배치·렌더링 시점(SpriteLoader.get)에 온디맨드 지연 로드

      // 현재 데크 크기에 맞는 기본 카메라 세팅
      this.resetCameraView(true);

      // 저장된 커피부릉 파견 상태 복원
      const initSt = State.get();
      if (initSt.truckDispatched && Date.now() < initSt.truckReadyAt) {
        this.truckAnimPhase = 'away';
      }

      this.resizeCanvas();
      window.addEventListener('resize', () => {
        if (this.active) this.resizeCanvas();
      });

      this.bindViewportInputs();

      this.idleElapsedMs = 0;
      this.nextSpawnAt = performance.now() + 700;
      this.lastTs = performance.now();
      this.rafId = null;

      this._loopFn = (ts) => {
        if (!this.active || this.lobbyPaused) {
          this.rafId = null;
          return;
        }
        const dt = Math.min(0.08, Math.max(0.001, (ts - this.lastTs) / 1000));
        this.lastTs = ts;
        this.update(dt, ts);
        this.render(ts);
        this.rafId = requestAnimationFrame(this._loopFn);
      };
      this._syncLoop();
    },

    bindViewportInputs() {
      const c = this.canvas;

      // PC 마우스 휠 줌 (0.45x ~ 1.45x · 한눈에 고정 상태에서 아래로 스크롤할 때는 페이지 세로 스크롤 허용!)
      c.addEventListener('wheel', (e) => {
        if (this.overviewLocked && !this.decorateMode && e.deltaY > 0) {
          return;
        }
        e.preventDefault();
        const def = this.getDefaultCamera();
        const delta = e.deltaY < 0 ? 0.11 : -0.11;
        const clamped = this.clampCamera(this.targetCamX, this.targetCamY, this.targetZoom + delta);
        if (clamped.zoom <= def.zoom + 0.02) {
          this.resetCameraView(false);
        } else {
          this.targetZoom = clamped.zoom;
          this.overviewLocked = false;
          this.syncOverviewLockUi();
        }
      }, { passive: false });

      // 마우스 드래그 팬 & 꾸미기 건물/가구 드래그 이동
      c.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        if (performance.now() - this.lastTouchEndAt < 450) return;
        this.onPointerDown(e.clientX, e.clientY);
      });

      window.addEventListener('mousemove', (e) => {
        if (this.panDrag || this.objectDrag) {
          this.onPointerMove(e.clientX, e.clientY);
        } else if (this.decorateMode) {
          const rect = c.getBoundingClientRect();
          if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
            this.updateHoverFromClient(e.clientX, e.clientY);
          }
        }
      });

      window.addEventListener('mouseup', (e) => {
        if (this.panDrag || this.objectDrag) {
          this.onPointerUp(e.clientX, e.clientY);
        }
      });

      c.addEventListener('mouseleave', () => {
        if (!this.objectDrag) this.hoverCell = null;
      });

      // 모바일 터치: 1손가락 팬/배치 드래그, 2손가락 핀치 줌
      c.addEventListener('touchstart', (e) => {
        if (e.touches.length === 2) {
          e.preventDefault();
          this.panDrag = null;
          this.objectDrag = null;
          const [t1, t2] = [e.touches[0], e.touches[1]];
          this.pinchState = {
            dist: Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY),
            midX: (t1.clientX + t2.clientX) / 2,
            midY: (t1.clientY + t2.clientY) / 2,
            startZoom: this.zoom,
            startCamX: this.camX,
            startCamY: this.camY
          };
          return;
        }
        if (e.touches.length === 1) {
          // '한눈에' 고정 + 꾸미기 모드가 아닐 때는 세로 페이지 스크롤을 방해하지 않고 탭만 감지!
          if (!this.overviewLocked || this.decorateMode) {
            e.preventDefault();
          }
          const t = e.touches[0];
          this.onPointerDown(t.clientX, t.clientY);
        }
      }, { passive: false });

      c.addEventListener('touchmove', (e) => {
        if (e.touches.length === 2 && this.pinchState) {
          e.preventDefault();
          const [t1, t2] = [e.touches[0], e.touches[1]];
          const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
          const midX = (t1.clientX + t2.clientX) / 2;
          const midY = (t1.clientY + t2.clientY) / 2;
          const ratio = dist / Math.max(12, this.pinchState.dist);
          const rect = c.getBoundingClientRect();
          const dxLog = ((midX - this.pinchState.midX) / rect.width) * LOGICAL_W;
          const dyLog = ((midY - this.pinchState.midY) / rect.height) * LOGICAL_H;
          const nextZoom = this.pinchState.startZoom * ratio;
          const def = this.getDefaultCamera();
          if (nextZoom <= def.zoom + 0.02) {
            this.resetCameraView(false);
            return;
          }
          const clamped = this.clampCamera(
            this.pinchState.startCamX - dxLog / Math.max(0.45, nextZoom),
            this.pinchState.startCamY - dyLog / Math.max(0.45, nextZoom),
            nextZoom
          );
          this.overviewLocked = false;
          this.syncOverviewLockUi();
          this.zoom = clamped.zoom;
          this.targetZoom = clamped.zoom;
          this.camX = clamped.x;
          this.camY = clamped.y;
          this.targetCamX = clamped.x;
          this.targetCamY = clamped.y;
          return;
        }
        if (e.touches.length === 1 && (this.panDrag || this.objectDrag)) {
          if (this.objectDrag || (this.panDrag && !this.panDrag.locked)) {
            e.preventDefault();
          }
          const t = e.touches[0];
          this.onPointerMove(t.clientX, t.clientY);
        }
      }, { passive: false });

      c.addEventListener('touchend', (e) => {
        this.lastTouchEndAt = performance.now();
        if (this.pinchState) {
          if (e.touches.length < 2) this.pinchState = null;
          return;
        }
        if (e.changedTouches && e.changedTouches[0] && (this.panDrag || this.objectDrag)) {
          const t = e.changedTouches[0];
          this.onPointerUp(t.clientX, t.clientY);
        }
      }, { passive: false });

      c.addEventListener('touchcancel', () => {
        this.panDrag = null;
        this.objectDrag = null;
        this.pinchState = null;
      });
    },

    updateHoverFromClient(clientX, clientY) {
      const N = State.getGridSize();
      const { r, c } = this.clientToLogical({ clientX, clientY });
      this.hoverCell = r >= 0 && r < N && c >= 0 && c < N ? { r, c } : null;
    },

    getActiveDecorateSelection() {
      if (!this.decorateMode) return null;
      if (this.pendingBuyItemId) {
        const def = FURNITURE_MAP[this.pendingBuyItemId];
        if (!def) return null;
        return {
          type: 'buy',
          itemId: def.id,
          name: def.name,
          icon: def.icon || '✨',
          spanR: def.spanR || 1,
          spanC: def.spanC || 1,
          isSpecial: Boolean(def.isSpecial)
        };
      }
      if (this.movingBuildingKey !== null) {
        const fp = State.getBuildingFootprint(this.movingBuildingKey);
        if (!fp) return null;
        return {
          type: 'building',
          key: fp.key,
          name: fp.name,
          icon: '🏗️',
          r: fp.r,
          c: fp.c,
          spanR: fp.spanR,
          spanC: fp.spanC
        };
      }
      if (this.movingFurnUid !== null) {
        const pf = State.get().placedFurniture.find((p) => p.uid === this.movingFurnUid);
        if (!pf) return null;
        const def = FURNITURE_MAP[pf.itemId] || {};
        return {
          type: 'furniture',
          uid: pf.uid,
          itemId: pf.itemId,
          name: def.name || '가구',
          icon: def.icon || '🪑',
          r: pf.r,
          c: pf.c,
          spanR: def.spanR || 1,
          spanC: def.spanC || 1,
          isSpecial: Boolean(def.isSpecial)
        };
      }
      return null;
    },

    canPlaceActiveAt(r, c, sel = this.getActiveDecorateSelection()) {
      if (!sel) return { ok: false, reason: '선택된 항목이 없습니다.' };
      if (sel.type === 'buy') return State.canPlaceFurnitureAt(sel.itemId, r, c);
      if (sel.type === 'building') return State.canPlaceBuildingAt(sel.key, r, c);
      return State.canPlaceFurnitureAt(sel.itemId, r, c, sel.uid);
    },

    findNearestValidSpot(targetR, targetC, maxRadius = 2, sel = this.getActiveDecorateSelection()) {
      if (!sel) return null;
      const N = State.getGridSize();
      const minCoord = sel.type === 'building' ? 0 : 1;
      const maxR = Math.max(minCoord, N - 1 - sel.spanR);
      const maxC = Math.max(minCoord, N - 1 - sel.spanC);
      const baseR = Math.max(minCoord, Math.min(maxR, Math.round(targetR)));
      const baseC = Math.max(minCoord, Math.min(maxC, Math.round(targetC)));

      const direct = this.canPlaceActiveAt(baseR, baseC, sel);
      if (direct.ok) return { r: baseR, c: baseC, check: direct };

      for (let rad = 1; rad <= maxRadius; rad++) {
        const ring = [];
        for (let dr = -rad; dr <= rad; dr++) {
          for (let dc = -rad; dc <= rad; dc++) {
            if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
            const nr = baseR + dr;
            const nc = baseC + dc;
            if (nr < minCoord || nr > maxR || nc < minCoord || nc > maxC) continue;
            ring.push({ r: nr, c: nc, d2: dr * dr + dc * dc });
          }
        }
        ring.sort((a, b) => a.d2 - b.d2);
        for (const cand of ring) {
          const chk = this.canPlaceActiveAt(cand.r, cand.c, sel);
          if (chk.ok) return { r: cand.r, c: cand.c, check: chk };
        }
      }
      return null;
    },

    // 다닥다닥 붙어 있는 가구·건물도 스프라이트 몸통 + 바닥 타일 + 앞뒤 원근 깊이로 정확히 잡아내는 후보 탐색
    getDecorateHitCandidates(wx, wy, r, c) {
      const st = State.get();
      const candidates = [];

      st.placedFurniture.forEach((pf) => {
        const def = FURNITURE_MAP[pf.itemId] || {};
        const sr = def.spanR || 1;
        const sc = def.spanC || 1;
        const pt = gridToIso(pf.r + sr / 2, pf.c + sc / 2);
        const inCell = r >= pf.r && r < pf.r + sr && c >= pf.c && c < pf.c + sc;
        const halfW = Math.max(25, (sr + sc) * 14 + 9);
        const topH = sr >= 3 ? 94 : sr >= 2 ? 74 : 52;
        const botH = (sr + sc) * 6 + 11;
        const inSprite =
          wx >= pt.x - halfW &&
          wx <= pt.x + halfW &&
          wy >= pt.y - topH &&
          wy <= pt.y + botH;

        if (inCell || inSprite) {
          const cx = pt.x;
          const cy = pt.y - topH * 0.36;
          const distScore = Math.hypot((wx - cx) / halfW, (wy - cy) / ((topH + botH) * 0.5));
          const depth = pf.r + pf.c + (sr + sc) * 0.5;
          const score = distScore - (inCell ? 0.34 : 0) - depth * 0.016;
          candidates.push({
            kind: 'furniture',
            uid: pf.uid,
            name: def.name || '가구',
            icon: def.icon || '🪑',
            r: pf.r,
            c: pf.c,
            spanR: sr,
            spanC: sc,
            inCell,
            depth,
            score
          });
        }
      });

      const fp = State.getBuildingFootprint('main');
      if (fp && st.buildingStage >= fp.reqStage) {
        const ma = this.getMainAnchors();
        const bAnchor = st.buildingStage === 1 ? ma.miniAnchor : ma.anchor;
        const inCell = r >= fp.r && r < fp.r + fp.spanR && c >= fp.c && c < fp.c + fp.spanC;
        const halfW = st.buildingStage === 1 ? 90 : 128;
        const topH = st.buildingStage >= 6 ? 222 : st.buildingStage === 1 ? 116 : 156;
        const botH = 38;
        const inSprite =
          wx >= bAnchor.x - halfW &&
          wx <= bAnchor.x + halfW &&
          wy >= bAnchor.y - topH &&
          wy <= bAnchor.y + botH;

        if (inCell || inSprite) {
          const cx = bAnchor.x;
          const cy = bAnchor.y - topH * 0.42;
          const distScore = Math.hypot((wx - cx) / halfW, (wy - cy) / ((topH + botH) * 0.5));
          const depth = fp.r + fp.c + (fp.spanR + fp.spanC) * 0.45;
          const score = distScore - (inCell ? 0.26 : 0) - depth * 0.012;
          candidates.push({
            kind: 'building',
            key: fp.key,
            name: fp.name,
            icon: '🏗️',
            r: fp.r,
            c: fp.c,
            spanR: fp.spanR,
            spanC: fp.spanC,
            inCell,
            depth,
            score
          });
        }
      }

      candidates.sort((a, b) => a.score - b.score);
      return candidates;
    },

    isCandidateSelected(cand) {
      if (!cand) return false;
      if (cand.kind === 'building') return this.movingBuildingKey === cand.key;
      return this.movingFurnUid === cand.uid;
    },

    selectDecorateCandidate(cand, showToast = false) {
      if (!cand) return;
      this.decorateMode = true;
      this.pendingBuyItemId = null;
      this.movingBuildingKey = cand.kind === 'building' ? cand.key : null;
      this.movingFurnUid = cand.kind === 'furniture' ? cand.uid : null;
      this.previewCell = { r: cand.r, c: cand.c };
      this.hoverCell = { r: cand.r, c: cand.c };
      AudioFX.click();
      if (showToast && this.callbacks.onToast) {
        this.callbacks.onToast(`${cand.icon} [${cand.name}] 선택됨 — 드래그·빈칸 터치 또는 1칸 방향키로 옮기세요!`);
      }
      if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
    },

    clearDecorateSelection() {
      this.pendingBuyItemId = null;
      this.movingFurnUid = null;
      this.movingBuildingKey = null;
      this.previewCell = null;
      this.objectDrag = null;
      if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
    },

    // 붙어있는 물건도 버튼 하나로 순서대로 잡을 수 있는 ◀ 이전 / 다음 ▶ 순환 선택
    cycleDecorateSelection(step = 1) {
      if (!this.decorateMode) this.setDecorateMode(true);
      const st = State.get();
      const list = [];
      const fp = State.getBuildingFootprint('main');
      if (fp && st.buildingStage >= fp.reqStage) {
        list.push({
          kind: 'building',
          key: fp.key,
          name: fp.name,
          icon: '🏗️',
          r: fp.r,
          c: fp.c,
          spanR: fp.spanR,
          spanC: fp.spanC
        });
      }
      const sortedFurn = [...st.placedFurniture].sort((a, b) => (a.r + a.c) - (b.r + b.c) || a.c - b.c);
      sortedFurn.forEach((pf) => {
        const def = FURNITURE_MAP[pf.itemId] || {};
        list.push({
          kind: 'furniture',
          uid: pf.uid,
          name: def.name || '가구',
          icon: def.icon || '🪑',
          r: pf.r,
          c: pf.c,
          spanR: def.spanR || 1,
          spanC: def.spanC || 1
        });
      });
      if (list.length === 0) {
        if (this.callbacks.onToast) this.callbacks.onToast('데크에 이동할 건물이나 가구가 아직 없어요!');
        return;
      }
      const curIdx = list.findIndex((it) => this.isCandidateSelected(it));
      const nextIdx = curIdx < 0 ? 0 : (curIdx + step + list.length) % list.length;
      const target = list[nextIdx];
      this.selectDecorateCandidate(target, false);
      if (!this.overviewLocked) {
        const pt = gridToIso(target.r + target.spanR / 2, target.c + target.spanC / 2);
        const clamped = this.clampCamera(pt.x, pt.y - 24, this.targetZoom);
        this.targetCamX = clamped.x;
        this.targetCamY = clamped.y;
      }
    },

    // 1칸 미세 방향 이동 (바로 옆 1칸이 다른 소형 가구로 막혀 있으면 최대 4칸 이내 다음 빈칸으로 스마트 점프!)
    nudgeDecorateSelection(dr, dc) {
      const sel = this.getActiveDecorateSelection();
      if (!sel) {
        this.cycleDecorateSelection(1);
        return false;
      }
      const curR = sel.type === 'buy' && this.previewCell ? this.previewCell.r : sel.r;
      const curC = sel.type === 'buy' && this.previewCell ? this.previewCell.c : sel.c;
      const N = State.getGridSize();
      const minCoord = sel.type === 'building' ? 0 : 1;
      const maxR = Math.max(minCoord, N - 1 - sel.spanR);
      const maxC = Math.max(minCoord, N - 1 - sel.spanC);

      let chosen = null;
      for (let step = 1; step <= 4; step++) {
        const nr = curR + dr * step;
        const nc = curC + dc * step;
        if (nr < minCoord || nr > maxR || nc < minCoord || nc > maxC) break;
        if (this.canPlaceActiveAt(nr, nc, sel).ok) {
          chosen = { r: nr, c: nc };
          break;
        }
      }
      if (!chosen) {
        const snap = this.findNearestValidSpot(curR + dr, curC + dc, 2, sel);
        if (snap && (snap.r !== curR || snap.c !== curC)) {
          chosen = { r: snap.r, c: snap.c };
        }
      }
      if (!chosen) {
        AudioFX.wrong();
        if (this.callbacks.onToast) this.callbacks.onToast('그 방향으로는 빈자리가 없어요!');
        return false;
      }

      if (sel.type === 'buy') {
        this.previewCell = { r: chosen.r, c: chosen.c };
        this.hoverCell = { r: chosen.r, c: chosen.c };
        AudioFX.click();
        if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
        return true;
      }
      return this.handleDecorateDrop(chosen.r, chosen.c, { keepSelection: true, silentToast: true });
    },

    confirmPendingPlacement() {
      if (!this.pendingBuyItemId) return false;
      const cell = this.previewCell || this.hoverCell;
      if (!cell) {
        const spot = this.findNearestValidSpot(Math.floor(State.getGridSize() / 2), Math.floor(State.getGridSize() / 2), 20);
        if (!spot) return false;
        return this.handleDecorateDrop(spot.r, spot.c);
      }
      return this.handleDecorateDrop(cell.r, cell.c);
    },

    removeSelectedFurniture() {
      if (this.movingFurnUid === null) return false;
      const pf = State.get().placedFurniture.find((p) => p.uid === this.movingFurnUid);
      if (!pf) {
        this.clearDecorateSelection();
        return false;
      }
      const def = FURNITURE_MAP[pf.itemId] || {};
      const pt = gridToIso(pf.r + (def.spanR || 1) / 2, pf.c + (def.spanC || 1) / 2);
      const res = State.removePlacedFurniture
        ? State.removePlacedFurniture(this.movingFurnUid)
        : { ok: State.recallPlacedFurniture(this.movingFurnUid), isSpecial: Boolean(def.isSpecial), def, refundBeans: 0, refundGold: 0 };
      if (!res || !res.ok) return false;

      this.movingFurnUid = null;
      this.previewCell = null;
      this.syncGuestsToLayout();
      AudioFX.click();
      if (res.isSpecial) {
        this.spawnFloat(pt.x, pt.y - 24, '📦 보관함 회수!', '#2B7A4B');
        if (this.callbacks.onToast) this.callbacks.onToast(`📦 [${def.name}]을(를) 한정판 보관함으로 회수했어요!`);
      } else {
        this.spawnFloat(pt.x, pt.y - 24, `🧹 정리 (+${res.refundGold}G)`, '#8A5A2B');
        if (this.callbacks.onToast) {
          this.callbacks.onToast(`🧹 [${def.name}] 철거 완료! (🫘 +${res.refundBeans} · 🪙 +${res.refundGold.toLocaleString()}G 환급)`);
        }
      }
      if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
      if (this.callbacks.onHudSync) this.callbacks.onHudSync();
      if (this.callbacks.onStateChanged) this.callbacks.onStateChanged();
      return true;
    },

    onPointerDown(clientX, clientY) {
      const info = this.clientToLogical({ clientX, clientY });
      const N = State.getGridSize();

      if (this.decorateMode) {
        this.hoverCell = info.r >= 0 && info.r < N && info.c >= 0 && info.c < N ? { r: info.r, c: info.c } : null;

        // 1) 신규 가구 구매/배치 미리보기 중: 드래그로 위치 조절 또는 탭으로 이동/확정
        if (this.pendingBuyItemId) {
          const sel = this.getActiveDecorateSelection();
          const sr = sel ? sel.spanR : 1;
          const sc = sel ? sel.spanC : 1;
          const pv = this.previewCell || { r: Math.max(1, info.r), c: Math.max(1, info.c) };
          const onPreview =
            info.r >= pv.r - 1 &&
            info.r <= pv.r + sr &&
            info.c >= pv.c - 1 &&
            info.c <= pv.c + sc;
          this.objectDrag = {
            mode: 'buy',
            startX: clientX,
            startY: clientY,
            grabOffsetR: onPreview ? info.r - pv.r : Math.floor(sr / 2),
            grabOffsetC: onPreview ? info.c - pv.c : Math.floor(sc / 2),
            tappedExactPreview:
              info.r >= pv.r && info.r < pv.r + sr && info.c >= pv.c && info.c < pv.c + sc,
            moved: false
          };
          return;
        }

        // 2) 기존 가구·건물 정밀 터치 탐색 (스프라이트 몸통 + 바닥 타일 + 겹침 순환 지원)
        const candidates = this.getDecorateHitCandidates(info.x, info.y, info.r, info.c);
        if (candidates.length > 0) {
          const selectedInHits = candidates.find((cand) => this.isCandidateSelected(cand));
          const activeCand = selectedInHits || candidates[0];
          const wasAlreadySelected = Boolean(selectedInHits);
          if (!wasAlreadySelected) {
            this.movingBuildingKey = activeCand.kind === 'building' ? activeCand.key : null;
            this.movingFurnUid = activeCand.kind === 'furniture' ? activeCand.uid : null;
            this.previewCell = { r: activeCand.r, c: activeCand.c };
            if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
          } else {
            this.previewCell = { r: activeCand.r, c: activeCand.c };
          }
          this.objectDrag = {
            mode: activeCand.kind,
            cand: activeCand,
            candidates,
            wasAlreadySelected,
            startX: clientX,
            startY: clientY,
            grabOffsetR: info.r - activeCand.r,
            grabOffsetC: info.c - activeCand.c,
            worldX: info.x,
            worldY: info.y,
            moved: false
          };
          return;
        }

        // 3) 빈 데크를 터치한 경우: 한눈에 잠금 상태에서 선택 항목이 있으면 드래그 이동 지원, 확대 상태면 팬/탭 겸용
        if (this.overviewLocked && (this.movingFurnUid !== null || this.movingBuildingKey !== null)) {
          const sel = this.getActiveDecorateSelection();
          this.objectDrag = {
            mode: sel ? sel.type : 'furniture',
            emptyDeckDrag: true,
            startX: clientX,
            startY: clientY,
            grabOffsetR: sel ? Math.floor(sel.spanR / 2) : 0,
            grabOffsetC: sel ? Math.floor(sel.spanC / 2) : 0,
            moved: false
          };
          return;
        }
      }

      // 그 외 영역 드래그 -> 카메라 팬 ('🏠 한눈에' 전체보기 상태에서는 카메라 이동 잠금, 단 탭 판정은 유지!)
      this.panDrag = {
        startX: clientX,
        startY: clientY,
        startCamX: this.camX,
        startCamY: this.camY,
        locked: Boolean(this.overviewLocked),
        moved: false
      };
    },

    onPointerMove(clientX, clientY) {
      if (this.objectDrag) {
        const dist = Math.hypot(clientX - this.objectDrag.startX, clientY - this.objectDrag.startY);
        if (dist > 10) this.objectDrag.moved = true;
        const info = this.clientToLogical({ clientX, clientY });
        const N = State.getGridSize();
        const sel = this.getActiveDecorateSelection();
        if (sel) {
          const minCoord = sel.type === 'building' ? 0 : 1;
          const maxR = Math.max(minCoord, N - 1 - sel.spanR);
          const maxC = Math.max(minCoord, N - 1 - sel.spanC);
          let nextR = Math.max(minCoord, Math.min(maxR, info.r - (this.objectDrag.grabOffsetR || 0)));
          let nextC = Math.max(minCoord, Math.min(maxC, info.c - (this.objectDrag.grabOffsetC || 0)));
          // 드래그 중 살짝 막힌 경계를 지날 때 반경 1칸 내 빈칸이 있으면 부드럽게 자석 스냅!
          const snap = this.findNearestValidSpot(nextR, nextC, 1, sel);
          if (snap) {
            nextR = snap.r;
            nextC = snap.c;
          }
          this.previewCell = { r: nextR, c: nextC };
          this.hoverCell = { r: nextR, c: nextC };
        } else {
          this.updateHoverFromClient(clientX, clientY);
        }
        return;
      }

      if (this.panDrag) {
        const dxPx = clientX - this.panDrag.startX;
        const dyPx = clientY - this.panDrag.startY;
        if (Math.hypot(dxPx, dyPx) > 14) this.panDrag.moved = true;
        // '🏠 한눈에' 보기 상태에서는 드래그 카메라 패닝 완전 잠금!
        if (this.panDrag.locked || !this.panDrag.moved) return;

        const rect = this.canvas.getBoundingClientRect();
        const dxLog = (dxPx / rect.width) * LOGICAL_W;
        const dyLog = (dyPx / rect.height) * LOGICAL_H;
        const clamped = this.clampCamera(
          this.panDrag.startCamX - dxLog / this.zoom,
          this.panDrag.startCamY - dyLog / this.zoom,
          this.zoom
        );
        this.camX = clamped.x;
        this.camY = clamped.y;
        this.targetCamX = clamped.x;
        this.targetCamY = clamped.y;
      }
    },

    onPointerUp(clientX, clientY) {
      if (this.objectDrag) {
        const drag = this.objectDrag;
        this.objectDrag = null;
        const info = this.clientToLogical({ clientX, clientY });
        const sel = this.getActiveDecorateSelection();

        // (A) 드래그로 새 칸까지 끌어다 놓은 경우
        if (drag.moved) {
          const targetCell = this.previewCell || {
            r: info.r - (drag.grabOffsetR || 0),
            c: info.c - (drag.grabOffsetC || 0)
          };
          if (drag.mode === 'buy') {
            const snap = this.findNearestValidSpot(targetCell.r, targetCell.c, 2, sel);
            if (snap) {
              this.previewCell = { r: snap.r, c: snap.c };
              this.hoverCell = { r: snap.r, c: snap.c };
            }
            AudioFX.click();
            if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
            return;
          }
          const snap = this.findNearestValidSpot(targetCell.r, targetCell.c, 2, sel);
          if (snap) {
            this.handleDecorateDrop(snap.r, snap.c, { keepSelection: true });
          } else {
            if (sel) this.previewCell = { r: sel.r, c: sel.c };
            AudioFX.wrong();
            if (this.callbacks.onToast) this.callbacks.onToast('그 자리 주변에는 놓을 빈 공간이 없어요!');
            if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
          }
          return;
        }

        // (B) 신규 구매 미리보기 상태에서 짧게 탭한 경우
        if (drag.mode === 'buy') {
          if (drag.tappedExactPreview && this.previewCell) {
            this.handleDecorateDrop(this.previewCell.r, this.previewCell.c);
            return;
          }
          const centeredR = info.r - Math.floor((sel ? sel.spanR : 1) / 2);
          const centeredC = info.c - Math.floor((sel ? sel.spanC : 1) / 2);
          const snap = this.findNearestValidSpot(centeredR, centeredC, 2, sel);
          if (snap) {
            this.previewCell = { r: snap.r, c: snap.c };
            this.hoverCell = { r: snap.r, c: snap.c };
            AudioFX.click();
            if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
          } else {
            AudioFX.wrong();
            if (this.callbacks.onToast) this.callbacks.onToast('빈 데크 자리를 터치해 주세요!');
          }
          return;
        }

        // (C) 빈 데크를 짧게 탭한 경우 -> 선택된 가구·건물을 해당 지점으로 즉시 이동!
        if (drag.emptyDeckDrag && sel) {
          const centeredR = info.r - Math.floor(sel.spanR / 2);
          const centeredC = info.c - Math.floor(sel.spanC / 2);
          const snap = this.findNearestValidSpot(centeredR, centeredC, 2, sel);
          if (snap) {
            this.handleDecorateDrop(snap.r, snap.c, { keepSelection: true });
          } else {
            AudioFX.wrong();
            if (this.callbacks.onToast) this.callbacks.onToast('다른 가구·건물과 겹치지 않는 빈 곳을 눌러주세요!');
          }
          return;
        }

        // (D) 가구·건물 위를 짧게 탭한 경우 -> 1순위로 찍힌 물건으로 즉시 선택 전환, 이미 선택된 겹침 지점이면 다음 후보로 순환!
        if (drag.candidates && drag.candidates.length > 0) {
          const topCand = drag.candidates[0];
          if (!this.isCandidateSelected(topCand)) {
            this.selectDecorateCandidate(topCand, true);
            this.lastPickCycle = { x: drag.worldX, y: drag.worldY, idx: 0, ts: performance.now() };
          } else if (drag.wasAlreadySelected && drag.candidates.length > 1) {
            const curIdx = drag.candidates.findIndex((cnd) => this.isCandidateSelected(cnd));
            const nextCand = drag.candidates[(curIdx + 1) % drag.candidates.length];
            this.selectDecorateCandidate(nextCand, true);
            this.lastPickCycle = { x: drag.worldX, y: drag.worldY, idx: (curIdx + 1) % drag.candidates.length, ts: performance.now() };
          } else {
            AudioFX.click();
            if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
          }
          return;
        }
        return;
      }

      if (this.panDrag) {
        const wasMoved = this.panDrag.moved;
        this.panDrag = null;
        if (!wasMoved) {
          this.handleCanvasTap(clientX, clientY);
        }
      }
    },

    _syncLoop() {
      if (!this._loopFn) return;
      const shouldRun = Boolean(this.active && !this.lobbyPaused);
      if (shouldRun) {
        if (!this.rafId) {
          const nowTs = performance.now();
          this.lastTs = nowTs;
          if (!this.nextSpawnAt || this.nextSpawnAt < nowTs) {
            this.nextSpawnAt = nowTs + 600;
          }
          this.rafId = requestAnimationFrame(this._loopFn);
        }
      } else if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    },

    setActive(flag) {
      const next = Boolean(flag);
      this.active = next;
      if (next) this.resizeCanvas();
      this._syncLoop();
    },

    pause() {
      this.setActive(false);
    },

    resume() {
      this.setActive(true);
    },

    resizeCanvas() {
      if (!this.canvas) return;
      const parentW = this.canvas.parentElement ? this.canvas.parentElement.clientWidth : 490;
      const w = Math.max(290, Math.min(520, parentW));
      const h = Math.round(w * (LOGICAL_H / LOGICAL_W));
      const dpr = window.devicePixelRatio || 1;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
    },

    setDecorateMode(flag) {
      this.decorateMode = Boolean(flag);
      if (!this.decorateMode) {
        this.pendingBuyItemId = null;
        this.movingFurnUid = null;
        this.movingBuildingKey = null;
        this.previewCell = null;
        this.hoverCell = null;
        this.objectDrag = null;
      }
      if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
      this.syncOverviewLockUi();
    },

    startPlaceNewFurniture(itemId) {
      this.decorateMode = true;
      this.movingFurnUid = null;
      this.movingBuildingKey = null;
      this.objectDrag = null;
      this.syncOverviewLockUi();
      this.pendingBuyItemId = itemId;
      const N = State.getGridSize();
      const ma = this.getMainAnchors();
      const prefR = Math.min(N - 3, Math.max(2, (ma && ma.fp ? ma.fp.r + ma.fp.spanR + 1 : Math.floor(N * 0.52))));
      const prefC = Math.floor(N * 0.45);
      const sel = this.getActiveDecorateSelection();
      const spot = sel ? this.findNearestValidSpot(prefR, prefC, N, sel) : null;
      this.previewCell = spot ? { r: spot.r, c: spot.c } : { r: Math.max(1, prefR), c: Math.max(1, prefC) };
      this.hoverCell = { ...this.previewCell };
      if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
    },

    triggerBuildBounce(anchorPoint = null) {
      this.buildBounceStart = performance.now();
      this.buildDust = [];
      const anchor = anchorPoint || this.getMainAnchors().anchor;
      for (let i = 0; i < 16; i++) {
        const ang = (Math.PI * 2 * i) / 16;
        this.buildDust.push({
          x: anchor.x + Math.cos(ang) * 40,
          y: anchor.y + Math.sin(ang) * 18,
          vx: Math.cos(ang) * (45 + Math.random() * 45),
          vy: Math.sin(ang) * 20 - 20,
          r: 6 + Math.random() * 7
        });
      }
    },

    // 골드 지불 데크 부지 확장 실행 + 물결 착지 애니메이션 + 반짝이 + 부드러운 카메라 줌아웃
    tryExpandDeck() {
      const res = State.expandDeck();
      if (!res.ok) {
        AudioFX.wrong();
        if (this.callbacks.onToast) this.callbacks.onToast(res.reason);
        return false;
      }
      this.triggerDeckExpandFx(res.prevSpec.gridSize, res.nextSpec, res.newlyUnlockedItems || []);
      return true;
    },

    triggerDeckExpandFx(prevSize, nextSpec, newlyUnlockedItems = []) {
      const newSize = nextSpec.gridSize;
      const now = performance.now();
      this.expandAnim = {
        start: now,
        prevSize,
        newSize,
        duration: 1200
      };

      // 외곽 확장 타일 전역에 반짝이 파티클 생성
      this.expandSparks = [];
      for (let i = 0; i < 42; i++) {
        const onRightBand = i % 2 === 0;
        const r = onRightBand ? Math.random() * newSize : prevSize + Math.random() * (newSize - prevSize);
        const c = onRightBand ? prevSize + Math.random() * (newSize - prevSize) : Math.random() * prevSize;
        const pt = gridToIso(r, c);
        this.expandSparks.push({
          x: pt.x,
          y: pt.y - 10,
          vx: (Math.random() - 0.5) * 44,
          vy: -38 - Math.random() * 52,
          size: 4 + Math.random() * 5,
          life: 0,
          maxLife: 0.9 + Math.random() * 0.55,
          color: i % 3 === 0 ? '#FFE266' : i % 3 === 1 ? '#FFFDF7' : '#8BE8A0'
        });
      }

      // 부드럽게(lerp) 넓어진 데크 전체가 한눈에 들어오도록 줌아웃 & 중앙 정렬 + 한눈에 잠금
      const targetCam = this.getDefaultCamera(newSize);
      this.overviewLocked = true;
      this.targetCamX = targetCam.x;
      this.targetCamY = targetCam.y;
      this.targetZoom = nextSpec.defaultZoom;
      this.syncOverviewLockUi();

      // 건물 새 위치로 부드럽게 안착 & 손님 동선 즉시 동기화
      this.syncGuestsToLayout();
      this.triggerBuildBounce(this.getMainAnchors().anchor);

      AudioFX.buildFanfare();
      const midPt = gridToIso(newSize * 0.65, newSize * 0.65);
      this.spawnFloat(midPt.x, midPt.y - 24, `✨ ${newSize}×${newSize} 데크 확장 완료!`, '#2B7A4B');
      if (this.callbacks.onToast) {
        if (newlyUnlockedItems && newlyUnlockedItems.length > 0) {
          const names = newlyUnlockedItems.map((it) => `${it.icon} ${it.name}`).join(' · ');
          this.callbacks.onToast(`🎉 ${newSize}×${newSize} 확장 완료! 신규 구조물 해금: ${names}`);
        } else {
          this.callbacks.onToast(`🎉 데크가 넓어졌습니다! (${newSize}x${newSize}) — 건물들도 넓어진 땅에 맞춰 자리 잡았어요!`);
        }
      }
      if (this.callbacks.onStateChanged) this.callbacks.onStateChanged();
    },

    syncGuestsToLayout() {
      const ma = this.getMainAnchors();
      this.guests.forEach((g) => {
        g.orderC = ma.orderCMin + Math.random() * (ma.orderCMax - ma.orderCMin);
        if (g.state === 'to_seat' || g.state === 'drinking') {
          g.seatTarget = this.findAvailableSeat();
          if (!g.seatTarget) {
            g.state = 'exiting_stairs';
          }
        }
      });
    },

    autoArrangeBuildings() {
      const prevMain = { ...State.get().buildingPositions.main };
      State.applyRecommendedLayout(State.get().deckLevel, prevMain);
      State.save();
      this.movingBuildingKey = null;
      this.movingFurnUid = null;
      this.syncGuestsToLayout();
      const ma = this.getMainAnchors();
      this.triggerBuildBounce(ma.anchor);
      AudioFX.buildFanfare();
      const N = State.getGridSize();
      this.spawnFloat(ma.anchor.x, ma.anchor.y - 44, `✨ ${N}×${N} 야외 데크 정렬 완료!`, '#2B7A4B');
      if (this.callbacks.onToast) {
        this.callbacks.onToast(`✨ ${N}×${N} 야외 데크 중앙 뒤편에 본채를 깔끔하게 정렬했어요!`);
      }
      if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
      if (this.callbacks.onStateChanged) this.callbacks.onStateChanged();
    },

    // 커피부릉 출동 로직은 js/events.js (CBEventManager)로 이관됨 — 트럭 애니메이션 상태는 이 엔진이 유지
    dispatchCoffeeTruck() {
      return global.CBEventManager.dispatchCoffeeTruck(this);
    },

    completeTruckReturn(ts) {
      global.CBEventManager.completeTruckReturn(this, ts);
    },

    clearAllSpeechBubbles() {
      if (Array.isArray(this.guests)) {
        this.guests.forEach((gg) => {
          gg.chatBubble = null;
        });
      }
      this.liveCounterBubble = null;
    },

    wrapBubbleLines(ctx, text, maxInnerW, maxLines = 2) {
      const clean = String(text || '').replace(/\s+/g, ' ').trim();
      if (!clean) return [''];
      if (ctx.measureText(clean).width <= maxInnerW) return [clean];
      const lines = [];
      let cur = '';
      for (let i = 0; i < clean.length; i += 1) {
        const ch = clean[i];
        const test = cur + ch;
        if (ctx.measureText(test).width <= maxInnerW || cur.length === 0) {
          cur = test;
        } else {
          lines.push(cur);
          cur = ch === ' ' ? '' : ch;
          if (lines.length === maxLines - 1) {
            let tail = cur + clean.slice(i + 1);
            if (ctx.measureText(tail).width > maxInnerW) {
              while (tail.length > 1 && ctx.measureText(`${tail}…`).width > maxInnerW) {
                tail = tail.slice(0, -1);
              }
              tail = `${tail.trimEnd()}…`;
            }
            lines.push(tail);
            return lines;
          }
        }
      }
      if (cur) lines.push(cur);
      return lines.slice(0, maxLines);
    },

    getSignAvoidanceWorldRect() {
      const ma = this.getMainAnchors();
      const ax = ma && ma.anchor ? ma.anchor.x : 0;
      const ay = ma && ma.anchor ? ma.anchor.y : 0;
      // 본채 전면 'BREWCOFFEE' 간판 영역 (Stage 0~6 공통 안전 보호 박스)
      return {
        x1: ax - 64,
        y1: ay - 168,
        x2: ax + 68,
        y2: ay - 88
      };
    },

    computeSafeBubblePlacement(ctx, worldCenterX, worldTopY, cw, ch, localOriginX = 0) {
      let wx = worldCenterX;
      const sign = this.getSignAvoidanceWorldRect();
      const overlapsSign =
        wx + cw / 2 > sign.x1 &&
        wx - cw / 2 < sign.x2 &&
        worldTopY + ch > sign.y1 &&
        worldTopY < sign.y2;

      if (overlapsSign) {
        const pushLeft = sign.x1 - cw / 2 - 8;
        const pushRight = sign.x2 + cw / 2 + 8;
        wx = Math.abs(worldCenterX - pushLeft) <= Math.abs(worldCenterX - pushRight) ? pushLeft : pushRight;
      }

      // 360px 화면 밖으로 나가지 않도록 현재 캔버스 변환 행렬 기준 좌우 클램프
      let localX = wx - localOriginX;
      if (this.canvas && typeof ctx.getTransform === 'function') {
        const m = ctx.getTransform();
        const scaleX = Math.abs(m.a) || 1;
        const marginPx = 8 * (window.devicePixelRatio || 1);
        const minLocalX = (marginPx - m.e) / scaleX + cw / 2;
        const maxLocalX = (this.canvas.width - marginPx - m.e) / scaleX - cw / 2;
        if (minLocalX <= maxLocalX) {
          localX = Math.max(minLocalX, Math.min(maxLocalX, localX));
        }
      }
      return localX;
    },

    // 실시간 라운지 채팅 수신/발신 시 데크 손님(또는 본채 카운터) 머리 위 2.5초 말풍선 (동시 1개 제한)
    showLiveLoungeBubble(badgeLabel, nickname, messageText, isNpc = false) {
      const st = State.get();
      if (st.chatBubbleEnabled === false) return;
      const cleanMsg = String(messageText || '').trim();
      if (!cleanMsg) return;
      const prefix = badgeLabel ? `[${badgeLabel}] ${nickname}: ` : `${nickname}: `;
      const fullTxt = `${prefix}${cleanMsg}`;
      const nowTs = performance.now();

      this.clearAllSpeechBubbles();

      const candidates = this.guests.filter(
        (gg) => !gg.giftBadge && gg.state !== 'entering_stairs' && gg.state !== 'exiting_stairs'
      );
      const pool = candidates.length > 0 ? candidates : this.guests;
      if (pool.length > 0) {
        const picked = pool[Math.floor(Math.random() * pool.length)];
        picked.chatBubble = {
          text: fullTxt,
          startTs: nowTs,
          durationMs: 2500,
          isLiveChat: true,
          isNpc: Boolean(isNpc)
        };
      } else {
        this.liveCounterBubble = {
          text: fullTxt,
          startTs: nowTs,
          durationMs: 2500,
          isNpc: Boolean(isNpc)
        };
      }
    },

    // 깜짝 원두 터치 스팟 보상 로직은 js/events.js (CBEventManager)로 이관됨
    claimSurpriseSpotTap() {
      return global.CBEventManager.claimSurpriseSpotTap(this);
    },

    handleCanvasTap(clientX, clientY) {
      const { sx, sy, x, y, r, c } = this.clientToLogical({ clientX, clientY });
      const st = State.get();

      // 0-A) 데크 위 살아있는 [🐿️ 깜짝 터치 스팟 (원두 +30개 확정)] 클릭 최우선 판정!
      if (!this.decorateMode && this.surpriseSpotWorldRect) {
        const sp = this.surpriseSpotWorldRect;
        if (x >= sp.x1 && x <= sp.x2 && y >= sp.y1 && y <= sp.y2) {
          this.claimSurpriseSpotTap();
          return;
        }
      }

      // 0) 일반 감상 모드에서만: 손님 머리 위 반짝이는 터치 보상 배지(💛 팁! / 🫘 원두 선물! / 📸 포토 칭찬!) 클릭 판정
      // (건물·가구 이동 모드일 때는 100% 차단해 가구 드래그를 방해하지 않음!)
      if (!this.decorateMode && this.guestGiftHits && this.guestGiftHits.length > 0) {
        const hit = this.guestGiftHits.find(
          (h) => x >= h.x1 && x <= h.x2 && y >= h.y1 && y <= h.y2
        );
        if (hit && hit.guest && hit.guest.giftBadge) {
          this.claimGuestGiftTap(hit.guest);
          return;
        }
      }

      // 1) 데크 외곽 [➕ 땅 확장] 나무 팻말 클릭 판정 (월드 좌표 기준 -> 줌/팬 완벽 동기화)
      if (!this.decorateMode && this.expandSignWorldRect) {
        const sr = this.expandSignWorldRect;
        if (x >= sr.x1 && x <= sr.x2 && y >= sr.y1 && y <= sr.y2) {
          if (this.callbacks.onExpandSignClick) {
            this.callbacks.onExpandSignClick();
          } else {
            this.tryExpandDeck();
          }
          return;
        }
      }

      // 2) Stage 4~6 커피부릉 트럭 편대(1~3대) & [🚚 커피부릉 출동!] 말풍선 클릭 판정 (월드 좌표 기준)
      if (!this.decorateMode && st.buildingStage >= 4) {
        const slots = this.getTruckConvoySlots(st.buildingStage, State.getGridSize());
        const hitSlot = slots.find(
          (sl) => x > sl.pos.x - 86 && x < sl.pos.x + 90 && y > sl.pos.y - 102 && y < sl.pos.y + 78
        );
        if (hitSlot) {
          this.dispatchCoffeeTruck();
          return;
        }
      }

      // 3) 평상시 데크 위 한정판 SSR 구조물 또는 전용 닉네임 배지 클릭 -> 말풍선 반응 & 정보/[✏️ 애칭 바꾸기] 팝업
      if (!this.decorateMode) {
        if (this.specialNameplateHits && this.specialNameplateHits.length > 0) {
          const plateHit = this.specialNameplateHits.find(
            (h) => sx >= h.x1 && sx <= h.x2 && sy >= h.y1 && sy <= h.y2
          );
          if (plateHit && this.callbacks.onSpecialInspect) {
            this.callbacks.onSpecialInspect(plateHit.pf, plateHit.def);
            return;
          }
        }
        const N = State.getGridSize();
        let hitFurn = r >= 0 && r < N && c >= 0 && c < N ? State.findPlacedAtCell(r, c) : null;
        if (!hitFurn && Array.isArray(st.placedFurniture)) {
          // 2.5D 동상 상단 본체(발판 위 캐릭터 영역) 탭도 정확히 감지
          for (let i = st.placedFurniture.length - 1; i >= 0; i--) {
            const pfCand = st.placedFurniture[i];
            const defCand = FURNITURE_MAP[pfCand.itemId];
            if (!defCand || !defCand.tapSpeech) continue;
            const sr = defCand.spanR || 1;
            const sc = defCand.spanC || 1;
            const pt = gridToIso(pfCand.r + sr / 2, pfCand.c + sc / 2);
            if (x >= pt.x - 36 && x <= pt.x + 36 && y >= pt.y - 98 && y <= pt.y + 18) {
              hitFurn = pfCand;
              break;
            }
          }
        }
        if (hitFurn) {
          const def = FURNITURE_MAP[hitFurn.itemId];
          if (def && def.tapSpeech) {
            const nowTs = performance.now();
            const curB = this.structureTapBubble;
            const alreadyShowingSame =
              curB && curB.uid === hitFurn.uid && nowTs - curB.startTs < curB.durationMs;
            if (!alreadyShowingSame) {
              if (AudioFX && AudioFX.click) AudioFX.click();
              const sr = def.spanR || 1;
              const sc = def.spanC || 1;
              const pt = gridToIso(hitFurn.r + sr / 2, hitFurn.c + sc / 2);
              this.structureTapBubble = {
                uid: hitFurn.uid,
                itemId: hitFurn.itemId,
                x: pt.x,
                y: pt.y,
                text: def.tapSpeech,
                startTs: nowTs,
                durationMs: 3000
              };
              return;
            }
          }
          if (def && def.isLimited && this.callbacks.onSpecialInspect) {
            this.callbacks.onSpecialInspect(hitFurn, def);
            return;
          }
        }
        return;
      }

      const sel = this.getActiveDecorateSelection();
      if (sel) {
        const centeredR = r - Math.floor(sel.spanR / 2);
        const centeredC = c - Math.floor(sel.spanC / 2);
        const snap = this.findNearestValidSpot(centeredR, centeredC, 2, sel);
        if (snap) {
          if (sel.type === 'buy') {
            if (this.previewCell && this.previewCell.r === snap.r && this.previewCell.c === snap.c) {
              this.handleDecorateDrop(snap.r, snap.c);
            } else {
              this.previewCell = { r: snap.r, c: snap.c };
              this.hoverCell = { r: snap.r, c: snap.c };
              AudioFX.click();
              if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
            }
          } else {
            this.handleDecorateDrop(snap.r, snap.c, { keepSelection: true });
          }
          return;
        }
      }
      this.handleDecorateDrop(r, c);
    },

    handleDecorateDrop(r, c, opts = {}) {
      const keepSelection = Boolean(opts.keepSelection);
      const silentToast = Boolean(opts.silentToast);
      const st = State.get();
      const N = State.getGridSize();
      if (r < 0 || r >= N || c < 0 || c >= N) return false;

      // 1) 신규 가구 구매 & 배치 또는 한정판 보관함에서 무료 배치
      if (this.pendingBuyItemId) {
        const def = FURNITURE_MAP[this.pendingBuyItemId];
        const check = State.canPlaceFurnitureAt(this.pendingBuyItemId, r, c);
        if (!check.ok) {
          AudioFX.wrong();
          this.callbacks.onToast(check.reason);
          return false;
        }
        if (!def.isSpecial) {
          if (st.beans < def.beanCost || st.gold < def.goldCost) {
            AudioFX.wrong();
            this.callbacks.onToast('원두 또는 골드가 부족해요!');
            return false;
          }
          st.beans -= def.beanCost;
          st.gold -= def.goldCost;
        }
        const newUid = st.nextFurnUid++;
        st.placedFurniture.push({ uid: newUid, itemId: def.id, r, c });
        State.save({ immediate: true });
        AudioFX.coin();
        const sr = def.spanR || 1;
        const sc = def.spanC || 1;
        const pt = gridToIso(r + sr / 2, c + sc / 2);
        const owned = def.isSpecial ? State.getOwnedSpecial(def.id) : null;
        const mult = owned ? owned.multiplier : 1;
        const scoreShow = Math.round((def.interiorScore || 0) * mult);
        this.spawnFloat(pt.x, pt.y - 24, `${def.icon} ${owned ? `★${owned.stars} ` : ''}+${scoreShow}✨`, def.isLimited ? '#C98500' : '#3B7D4E');
        this.pendingBuyItemId = null;
        this.movingFurnUid = newUid;
        this.previewCell = { r, c };
        this.callbacks.onToast(`✅ ${def.name} 배치를 완료했어요! (방향키나 드래그로 미세 조정 가능)`);
        if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
        if (this.callbacks.onStateChanged) this.callbacks.onStateChanged();
        return true;
      }

      // 2) 본채 건물 위치 이동 확정 (스태프 & 손님 동선 자동 동기화)
      if (this.movingBuildingKey !== null) {
        const key = this.movingBuildingKey;
        const fp = State.getBuildingFootprint(key);
        if (!fp) {
          this.movingBuildingKey = null;
          this.previewCell = null;
          return false;
        }
        if (fp.r === r && fp.c === c) {
          if (!keepSelection) {
            this.movingBuildingKey = null;
            this.previewCell = null;
          }
          AudioFX.click();
          if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
          return true;
        }
        const check = State.canPlaceBuildingAt(key, r, c);
        if (!check.ok) {
          AudioFX.wrong();
          this.callbacks.onToast(check.reason);
          return false;
        }
        st.buildingPositions[key] = { r, c };
        State.save();
        if (silentToast) {
          AudioFX.click();
        } else {
          AudioFX.buildFanfare();
        }
        if (!keepSelection) {
          this.movingBuildingKey = null;
          this.previewCell = null;
        } else {
          this.previewCell = { r, c };
          this.hoverCell = { r, c };
        }
        const centerPt = gridToIso(r + fp.spanR / 2, c + fp.spanC / 2);
        if (!silentToast) {
          this.triggerBuildBounce(centerPt);
          this.spawnFloat(centerPt.x, centerPt.y - 36, `🏗️ ${fp.name} 이동!`, '#3B7D4E');
        }
        if (key === 'main') {
          const ma = this.getMainAnchors();
          this.guests.forEach((g) => {
            g.orderC = ma.orderCMin + Math.random() * (ma.orderCMax - ma.orderCMin);
          });
        }
        if (!silentToast) {
          this.callbacks.onToast(`🏗️ [${fp.name}] 위치를 옮겼어요!`);
        }
        if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
        return true;
      }

      // 3) 기존 가구 이동 확정
      if (this.movingFurnUid !== null) {
        const target = st.placedFurniture.find((p) => p.uid === this.movingFurnUid);
        if (!target) {
          this.movingFurnUid = null;
          this.previewCell = null;
          return false;
        }
        if (target.r === r && target.c === c) {
          if (!keepSelection) {
            this.movingFurnUid = null;
            this.previewCell = null;
          }
          AudioFX.click();
          if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
          return true;
        }
        const check = State.canPlaceFurnitureAt(target.itemId, r, c, target.uid);
        if (!check.ok) {
          AudioFX.wrong();
          this.callbacks.onToast(check.reason);
          return false;
        }
        target.r = r;
        target.c = c;
        State.save();
        this.syncGuestsToLayout();
        AudioFX.click();
        if (!keepSelection) {
          this.movingFurnUid = null;
          this.previewCell = null;
        } else {
          this.previewCell = { r, c };
          this.hoverCell = { r, c };
        }
        if (!silentToast) {
          const def = FURNITURE_MAP[target.itemId];
          this.callbacks.onToast(`✨ ${def ? def.name : '가구'} 위치를 옮겼어요!`);
        }
        if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
        return true;
      }

      // 4) 기존 가구 또는 건물 선택
      const hitFurn = State.findPlacedAtCell(r, c);
      if (hitFurn) {
        this.movingFurnUid = hitFurn.uid;
        this.previewCell = { r: hitFurn.r, c: hitFurn.c };
        AudioFX.click();
        const def = FURNITURE_MAP[hitFurn.itemId];
        this.callbacks.onToast(`${def.name} 선택됨 — 드래그·빈칸 터치·방향키로 이동하세요!`);
        if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
        return true;
      }

      const hitBld = State.findBuildingAtCell(r, c);
      if (hitBld) {
        this.movingBuildingKey = hitBld.key;
        this.previewCell = { r: hitBld.r, c: hitBld.c };
        AudioFX.click();
        this.callbacks.onToast(`🏗️ [${hitBld.name}] 선택됨 — 드래그·빈칸 터치·방향키로 이동하세요!`);
        if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
        return true;
      }
      return false;
    },

    spawnFloat(x, y, text, color = '#945016') {
      this.floats.push({ x, y, text, color, life: 0, maxLife: 1.55 });
    },

    lobbyPaused: true,

    setLobbyPaused(flag) {
      this.lobbyPaused = Boolean(flag);
      if (!this.lobbyPaused) {
        this.lastTs = performance.now();
        this.nextSpawnAt = performance.now() + 900;
        if (this.active) this.resizeCanvas();
      }
      this._syncLoop();
    },

    tickBackgroundPassive(elapsedMs = 1000) {
      if (this.lobbyPaused || this.rafId) return;
      const m = State.getMetrics();
      this.idleElapsedMs = (this.idleElapsedMs || 0) + elapsedMs;
      const idleInterval = m.idleIntervalMs || GAME_CONFIG.idleTickMs;
      if (this.idleElapsedMs >= idleInterval) {
        this.idleElapsedMs -= idleInterval;
        this.tickIdleRevenue();
      }
    },

    tickIdleRevenue() {
      if (this.lobbyPaused) return;
      const st = State.get();
      const m = State.getMetrics();
      let gain = GAME_CONFIG.idleBaseGoldPerTick + Math.round(m.interiorScore * 0.08) + st.buildingStage * 4 + (m.idleGoldBonus || 0);
      if (State.consumeAnyStockedMenu) {
        const cupsPerTick = Math.max(1, Math.min(4, 1 + Math.floor((Number(st.buildingStage) || 0) / 2)));
        const autoSale = State.consumeAnyStockedMenu(cupsPerTick);
        if (autoSale && autoSale.hadStock) {
          gain += autoSale.totalPrice || autoSale.unitPrice;
        }
      }
      st.gold += gain;
      State.save();
      if (this.callbacks.onHudSync) this.callbacks.onHudSync();
    },

    // ==================== 손님 AI 상태 머신 ====================
    pickMenuForGuest() {
      const st = State.get();
      const unlocked = MENU_CATALOG.filter((m) => st.menus[m.id] && st.menus[m.id].unlocked);
      const stocked = unlocked.filter((m) => st.menus[m.id].stock > 0);
      const pool = stocked.length > 0 ? stocked : unlocked;
      return pool[Math.floor(Math.random() * pool.length)] || MENU_CATALOG[0];
    },

    findAvailableSeat() {
      const st = State.get();
      const used = new Set(
        this.guests.filter((g) => g.seatTarget).map((g) => g.seatTarget.key)
      );

      // 배치된 야외 식사 좌석 가구 우선 배정 (파라솔 2석 / 캠핑세트 2석 / 피크닉 테이블 3석 / 벤치 1석 / 불멍존 3석 / 소파 2석)
      const seatFurns = st.placedFurniture.filter((pf) => {
        const def = FURNITURE_MAP[pf.itemId];
        return def && def.seats > 0;
      });
      // 손님들이 여러 야외 테이블에 고루 흩어져 앉도록 랜덤 순서로 좌석 탐색
      const shuffledFurns = [...seatFurns].sort(() => Math.random() - 0.5);
      for (const pf of shuffledFurns) {
        const def = FURNITURE_MAP[pf.itemId];
        const sr = def.spanR || 1;
        const sc = def.spanC || 1;
        const furnCenterDepth = pf.r + pf.c + (sr + sc) * 0.5;
        let slots = [];
        // 참고: drawChibiGuest는 gridToIso(g.r + 0.5, g.c + 0.5)에 그리므로
        // 실제 의자 방석 월드 좌표(chairR, chairC)에서 -0.5를 보정한 정밀 착석 좌표를 배정!
        if (pf.itemId === 'yongdam_campfire') {
          slots = [
            { r: pf.r + 0.75, c: pf.c - 0.11, facing: 1,  renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_a`, isOutdoorFurn: true, mood: '불멍 힐링🔥' },
            { r: pf.r - 0.14, c: pf.c + 0.68, facing: -1, renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_b`, isOutdoorFurn: true, mood: '감성 캠핑🔥' },
            { r: pf.r + 0.79, c: pf.c + 1.56, facing: -1, renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_c`, isOutdoorFurn: true, mood: '야외 불멍🔥' }
          ];
        } else if (pf.itemId === 'deco_zone_04') {
          slots = [
            { r: pf.r + 0.38, c: pf.c + 0.27, facing: 1,  renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_a`, isOutdoorFurn: true, mood: '고원 캠핑⛺' },
            { r: pf.r + 1.61, c: pf.c + 1.51, facing: -1, renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_b`, isOutdoorFurn: true, mood: '감성 피크닉☕' },
            { r: pf.r + 0.45, c: pf.c + 1.65, facing: -1, renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_c`, isOutdoorFurn: true, mood: '바람 솔솔🌿' }
          ];
        } else if (pf.itemId === 'deco_zone_05') {
          slots = [
            { r: pf.r - 0.15, c: pf.c + 0.65, facing: -1, renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_a`, isOutdoorFurn: true, mood: '불멍 힐링🔥' },
            { r: pf.r + 0.85, c: pf.c - 0.15, facing: 1,  renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_b`, isOutdoorFurn: true, mood: '따뜻하다🔥' },
            { r: pf.r + 1.08, c: pf.c + 1.05, facing: -1, renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_c`, isOutdoorFurn: true, mood: '모닥불 온기🔥' }
          ];
        } else if (pf.itemId === 'deco_zone_06') {
          slots = [
            { r: pf.r + 0.22, c: pf.c + 0.22, facing: 1,  renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_a`, isOutdoorFurn: true, mood: '평상 꿀쉼터🏡' },
            { r: pf.r + 0.22, c: pf.c + 1.38, facing: -1, renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_b`, isOutdoorFurn: true, mood: '쿠션 푹신~' },
            { r: pf.r + 1.38, c: pf.c + 0.22, facing: 1,  renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_c`, isOutdoorFurn: true, mood: '퍼걸러 힐링🌿' },
            { r: pf.r + 1.38, c: pf.c + 1.38, facing: -1, renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_d`, isOutdoorFurn: true, mood: '수다 한잔☕' }
          ];
        } else if (pf.itemId === 'camping_chair_set') {
          // 좌측 올리브 체어(-23, +3) & 우측 베이지 체어(+23, -1) 방석 정중앙 착석
          slots = [
            { r: pf.r + 1.16, c: pf.c + 0.11, facing: 1,  renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_a`, isOutdoorFurn: true, mood: '캠핑 꿀맛⛺' },
            { r: pf.r - 0.02, c: pf.c + 1.02, facing: -1, renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_b`, isOutdoorFurn: true, mood: '바람 좋다~' }
          ];
        } else if (pf.itemId === 'yellow_parasol') {
          // prop_yellow_parasol.png 우측 상단 의자(+16, -8) & 우측 하단 의자(+12, +10) 방석 정중앙 착석 (테이블 가림 방지!)
          slots = [
            { r: pf.r - 0.14, c: pf.c + 0.59, facing: -1, renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_a`, isOutdoorFurn: true, mood: '야외 꿀맛☀️' },
            { r: pf.r + 0.68, c: pf.c + 1.22, facing: -1, renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_b`, isOutdoorFurn: true, mood: '테라스 힐링' }
          ];
        } else if (pf.itemId === 'sr_oak_sofa') {
          slots = [
            { r: pf.r + 0.72, c: pf.c + 0.28, facing: 1,  renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_a`, isOutdoorFurn: true, mood: '푹신 라운지🛋️' },
            { r: pf.r + 0.28, c: pf.c + 0.72, facing: -1, renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_b`, isOutdoorFurn: true, mood: '여유 한잔☕' }
          ];
        } else if (pf.itemId === 'wood_table') {
          // 뒤쪽 벤치(테이블 뒤 레이어) 1석 + 앞쪽 벤치(테이블 앞 레이어) 2석
          slots = [
            { r: pf.r - 0.45, c: pf.c + 0.0,  facing: 1,  renderFront: false, furnDepth: furnCenterDepth, key: `${pf.uid}_a`, isOutdoorFurn: true, mood: '브런치 최고!' },
            { r: pf.r + 0.46, c: pf.c - 0.18, facing: 1,  renderFront: true,  furnDepth: furnCenterDepth, key: `${pf.uid}_b`, isOutdoorFurn: true, mood: '야외 피크닉' },
            { r: pf.r + 0.46, c: pf.c + 0.22, facing: -1, renderFront: true,  furnDepth: furnCenterDepth, key: `${pf.uid}_c`, isOutdoorFurn: true, mood: '마이산 뷰🌿' }
          ];
        } else if (pf.itemId === 'outdoor_bench') {
          slots = [
            { r: pf.r - 0.02, c: pf.c + 0.0,  facing: 1,  renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_a`, isOutdoorFurn: true, mood: '마이산 뷰🌿' }
          ];
        } else if (sr >= 2) {
          slots = [
            { r: pf.r + 1.1,  c: pf.c + 0.15, facing: 1,  renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_a`, isOutdoorFurn: true, mood: '야외 힐링☀️' },
            { r: pf.r + 0.05, c: pf.c + 1.05, facing: -1, renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_b`, isOutdoorFurn: true, mood: '여유 한잔☕' }
          ];
        } else {
          slots = [
            { r: pf.r + 0.0,  c: pf.c + 0.0,  facing: 1,  renderFront: true, furnDepth: furnCenterDepth, key: `${pf.uid}_a`, isOutdoorFurn: true, mood: '야외 힐링☀️' }
          ];
        }
        for (const sl of slots) {
          if (!used.has(sl.key)) return sl;
        }
      }

      // 가구 좌석이 가득 찼을 때: Stage 2+ 야외 난간 전망대 & 가든 스탠딩 스팟 제공
      if (st.buildingStage >= 2) {
        const N = State.getGridSize();
        const railSpots = [
          { r: Math.min(N - 3, 7.2), c: 1.4, key: 'rail_view_1', isOutdoorFurn: false, mood: '마이산 뷰!' },
          { r: Math.min(N - 3, 10.2), c: 1.4, key: 'rail_view_2', isOutdoorFurn: false, mood: '바람 시원해' }
        ];
        if (st.buildingStage >= 3) {
          railSpots.push(
            { r: Math.min(N - 3, 7.5), c: N - 2.6, key: 'garden_view_1', isOutdoorFurn: false, mood: '가든 산책🌿' },
            { r: Math.min(N - 3, 10.0), c: N - 2.6, key: 'garden_view_2', isOutdoorFurn: false, mood: '커피 향 좋다' }
          );
        }
        for (const sp of railSpots) {
          if (!used.has(sp.key)) return sp;
        }
      }
      return null;
    },

    claimGuestGiftTap(guest) {
      if (!guest || !guest.giftBadge) return;
      const badge = guest.giftBadge;
      guest.giftBadge = null;
      const regId = guest.regularDef ? guest.regularDef.id : null;
      const res = State.claimRegularGuestGift
        ? State.claimRegularGuestGift(regId, badge.type)
        : null;
      if (!res) return;

      const pt = gridToIso(guest.r + 0.5, guest.c + 0.5);
      const parts = [];
      if (res.gold > 0) parts.push(`🪙+${res.gold.toLocaleString()}G`);
      if (res.beans > 0) parts.push(`🫘+${res.beans}`);
      if (res.hearts > 0) parts.push(`♥+${res.hearts}`);
      if (res.def) parts.push('친밀도 UP!');

      this.spawnFloat(pt.x, pt.y - 54, parts.join(' '), badge.type === 'beans' ? '#8A4B00' : badge.type === 'photo' ? '#D6336C' : '#D96A14');
      // 반짝이는 터치 스파크 이펙트
      for (let i = 0; i < 10; i++) {
        const ang = (Math.PI * 2 * i) / 10;
        this.expandSparks.push({
          x: pt.x,
          y: pt.y - 42,
          vx: Math.cos(ang) * (26 + Math.random() * 24),
          vy: Math.sin(ang) * (20 + Math.random() * 18) - 18,
          size: 3.5 + Math.random() * 2.5,
          life: 0,
          maxLife: 0.65 + Math.random() * 0.25,
          color: i % 2 === 0 ? '#FFD43B' : '#FF8FA3'
        });
      }
      if (this.active) AudioFX.coin();
      if (res.starUp && res.def && this.callbacks.onToast) {
        const starMsg =
          res.newStar >= 3
            ? `🌟 [${res.def.icon} ${res.def.name}] 친밀도 ★3 MAX 달성! 영구 보너스 활성화: ${res.def.passiveLabel}`
            : `✨ [${res.def.icon} ${res.def.name}] 친밀도 ★${res.newStar} 승급!`;
        this.callbacks.onToast(starMsg);
      }
      if (this.callbacks.onHudSync) this.callbacks.onHudSync();
      if (this.callbacks.onStateChanged) this.callbacks.onStateChanged();
    },

    pickStructureReactionText(guest) {
      const st = State.get();
      const placed = st.placedFurniture || [];
      let nearDef = null;
      let bestDist = 4.2;
      for (let i = 0; i < placed.length; i++) {
        const pf = placed[i];
        const def = FURNITURE_MAP[pf.itemId];
        if (!def) continue;
        const sr = def.spanR || 1;
        const sc = def.spanC || 1;
        if (sr * sc < 4 && !def.isSpecial && !def.isPhotoZone) continue;
        const d = Math.hypot(guest.r - (pf.r + sr / 2), guest.c - (pf.c + sc / 2));
        if (d < bestDist) {
          bestDist = d;
          nearDef = def;
        }
      }
      if (nearDef) {
        if (nearDef.id === 'deco_zone_04') return '타프 아래 캠핑 분위기 최고⛺';
        if (nearDef.id === 'deco_zone_05' || nearDef.id === 'yongdam_campfire') return '불멍 보니까 힐링된다~🔥';
        if (nearDef.id === 'deco_zone_06') return '원목 평상 쉼터 너무 아늑해🏡';
        if (nearDef.id === 'deco_zone_08') return '통기타 버스킹 선율 좋다♪';
        if (nearDef.id === 'deco_zone_09' || nearDef.id === 'hipmangi_standee') return '힙망이랑 인증샷 찍자📸';
        if (nearDef.id === 'deco_zone_10') return '미니 커피부릉 너무 귀여워🚐';
        if (nearDef.id === 'statue_week2_dahee') return "🏆 2주차 진안 챔피언 '다희'님 기념 동상!";
        if (nearDef.isSpecial) return `${nearDef.name} 진짜 멋지다✨`;
      }
      if (guest.regularDef && Array.isArray(guest.regularDef.quotes) && guest.regularDef.quotes.length) {
        const qs = guest.regularDef.quotes;
        return qs[Math.floor(Math.random() * qs.length)];
      }
      return null;
    },

    spawnGuest() {
      const m = State.getMetrics();
      if (this.guests.length >= m.maxGuests) return;

      // 약 62% 확률로 등장 조건을 만족한 단골 추첨 방문 (미발견 신규 해금 단골이 있을 때는 96% 우선 초청!)
      let regularDef = null;
      if (State.getEligibleRegularGuests) {
        const pool = State.getEligibleRegularGuests();
        const onDeckIds = new Set(this.guests.map((gg) => gg.regularDef && gg.regularDef.id).filter(Boolean));
        const hasUndiscovered = pool.some((e) => e.undiscovered && !onDeckIds.has(e.def.id));
        if (pool.length > 0 && (hasUndiscovered || Math.random() < 0.65)) {
          const prioritized = hasUndiscovered
            ? pool.filter((e) => e.undiscovered && !onDeckIds.has(e.def.id))
            : pool;
          const weighted = prioritized.map((e) => ({
            def: e.def,
            w: onDeckIds.has(e.def.id) ? Math.max(1, e.weight * 0.35) : e.weight
          }));
          const totalW = weighted.reduce((acc, x) => acc + x.w, 0);
          let roll = Math.random() * totalW;
          for (let i = 0; i < weighted.length; i++) {
            roll -= weighted[i].w;
            if (roll <= 0) {
              regularDef = weighted[i].def;
              break;
            }
          }
          if (!regularDef) regularDef = weighted[0].def;
        }
      }

      let look = CHIBI_GUESTS[Math.floor(Math.random() * CHIBI_GUESTS.length)];
      if (regularDef) {
        const matched = CHIBI_GUESTS.find((c) => c.id === regularDef.baseSprite);
        if (matched) look = matched;
        if (State.recordRegularGuestVisit) {
          const recRes = State.recordRegularGuestVisit(regularDef.id);
          if (recRes && recRes.isFirstDiscovery && this.callbacks.onToast) {
            this.callbacks.onToast(`📖 새 단골 손님 발견! [${regularDef.icon} ${regularDef.name}] 도감에 등록되었어요!`);
            if (this.callbacks.onHudSync) this.callbacks.onHudSync();
          } else if (recRes && recRes.starUp && this.callbacks.onToast) {
            const msg =
              recRes.newStar >= 3
                ? `🌟 [${regularDef.icon} ${regularDef.name}] 친밀도 ★3 달성! ${regularDef.passiveLabel}`
                : `✨ [${regularDef.icon} ${regularDef.name}] 친밀도 ★${recRes.newStar} 승급!`;
            this.callbacks.onToast(msg);
            if (this.callbacks.onHudSync) this.callbacks.onHudSync();
          }
        }
      }

      const menu = this.pickMenuForGuest();
      const N = State.getGridSize();
      const stair = this.getStairSpan(N);
      const ma = this.getMainAnchors();

      // 전면 2단 계단 중앙에서 입장 -> 현재 본채 주문 창구로 이동
      this.guests.push({
        uid: this.guestSeq++,
        look,
        regularDef,
        menu,
        r: N + 0.9,
        c: stair.center + (Math.random() - 0.5) * 1.4,
        facing: 1, // 화면 가로 이동 방향 (+1=오른쪽, -1=왼쪽)
        state: 'entering_stairs',
        stateTimer: 0,
        orderC: ma.orderCMin + Math.random() * (ma.orderCMax - ma.orderCMin),
        seatTarget: null,
        bubbleIcon: '',
        bubbleSub: '',
        chatBubble: null,
        giftBadge: null,
        photoChecked: false,
        resumeState: ''
      });
    },

    // 힙망이·시그니처 포토존 & 통기타 버스킹 무대 근처를 지날 때 '📸 찰칵! / 🎵 앙코르!' 특수 효과 트리거 검사
    tryTriggerHipmangiPhoto(g) {
      if (g.photoChecked) return false;
      const st = State.get();
      const N = State.getGridSize();
      const photoZones = st.placedFurniture
        .filter((pf) => {
          const def = FURNITURE_MAP[pf.itemId];
          return (
            pf.itemId === 'hipmangi_standee' ||
            pf.itemId === 'golden_hipmangi' ||
            (def && (def.isPhotoZone || def.isMusicStage))
          );
        })
        .map((pf) => {
          const def = FURNITURE_MAP[pf.itemId] || {};
          const sr = def.spanR || 1;
          const sc = def.spanC || 1;
          const isChampId = pf.itemId === 'champion_boss_dahee' || pf.itemId === 'statue_week2_dahee';
          return {
            r: pf.r + sr / 2,
            c: pf.c + sc / 2,
            isGolden: pf.itemId === 'golden_hipmangi' || isChampId,
            isChampionStatue: isChampId,
            championItemId: isChampId ? pf.itemId : null,
            isMusic: Boolean(def.isMusicStage),
            isHipmangiZone: pf.itemId === 'deco_zone_09',
            isMiniTruck: pf.itemId === 'deco_zone_10',
            radius: Math.max(sr, sc) >= 2 ? 3.2 : 2.5
          };
        });
      if (st.buildingStage >= 4) {
        photoZones.push({ r: N - 1.4, c: N - 1.8, isGolden: false, isMusic: false, radius: 2.5 });
      }
      if (photoZones.length === 0) return false;

      const near = photoZones.find((pz) => Math.hypot(g.r - pz.r, g.c - pz.c) <= (pz.isGolden ? 3.2 : pz.radius));
      if (!near) return false;

      g.photoChecked = true;
      const chance = near.isGolden
        ? Math.min(0.85, GAME_CONFIG.hipmangiPhotoChance + 0.2)
        : near.isHipmangiZone || near.isMusic
          ? Math.min(0.75, GAME_CONFIG.hipmangiPhotoChance + 0.14)
          : GAME_CONFIG.hipmangiPhotoChance;
      if (Math.random() > chance) return false;

      g.resumeState = g.state;
      g.state = 'photo_pose';
      g.stateTimer = 0;
      if (near.isChampionStatue) {
        g.bubbleIcon = '👑';
        g.bubbleSub = '챔피언샷!';
      } else if (near.isGolden) {
        g.bubbleIcon = '🏆';
        g.bubbleSub = '황금샷!';
      } else if (near.isMusic) {
        g.bubbleIcon = '🎵';
        g.bubbleSub = '버스킹 최고♥';
      } else if (near.isHipmangiZone) {
        g.bubbleIcon = '📸';
        g.bubbleSub = '힙망이♥♪';
      } else if (near.isMiniTruck) {
        g.bubbleIcon = '🚐';
        g.bubbleSub = '인생샷!';
      } else {
        g.bubbleIcon = '📸';
        g.bubbleSub = '찰칵!';
      }

      // 2배 팁 골드 (황금 힙망이는 성급 배율까지 추가 적용!) + 분홍 하트 즉시 드롭
      let tipGold = State.getMenuUnitPrice(g.menu.id, true);
      if (near.isChampionStatue) {
        const owned = State.getOwnedSpecial(near.championItemId || 'champion_boss_dahee');
        const mult = (owned ? owned.multiplier : 1.0) * 1.6;
        tipGold = Math.round(tipGold * mult);
      } else if (near.isGolden) {
        const owned = State.getOwnedSpecial('golden_hipmangi');
        const mult = (owned ? owned.multiplier : 1.0) * 1.5;
        tipGold = Math.round(tipGold * mult);
      } else if (near.isHipmangiZone || near.isMiniTruck) {
        tipGold = Math.round(tipGold * 1.15);
      }
      const heartBonus = near.isGolden ? 6 : near.isHipmangiZone || near.isMusic ? 5 : 4;
      st.gold += tipGold;
      st.hearts += heartBonus;
      State.save();

      const pt = gridToIso(g.r + 0.5, g.c + 0.5);
      this.photoFlashes.push({ x: pt.x, y: pt.y - 22, life: 0, maxLife: 0.48 });
      const floatMsg = near.isGolden
        ? `🏆 황금샷 +${tipGold}G! ♥+${heartBonus}`
        : near.isMusic
          ? `🎵 버스킹 감동 +${tipGold}G! ♥+${heartBonus}`
          : near.isHipmangiZone
            ? `📸 힙망이 인생샷 +${tipGold}G! ♥♪+${heartBonus}`
            : `📸 +${tipGold}G 2배 팁! ♥+${heartBonus}`;
      this.spawnFloat(
        pt.x,
        pt.y - 46,
        floatMsg,
        near.isGolden ? '#C98500' : near.isMusic ? '#6D4AFF' : '#E04878'
      );
      if (this.active) AudioFX.coin();
      if (this.callbacks.onHudSync) this.callbacks.onHudSync();
      return true;
    },

    completeGuestSale(guest) {
      const st = State.get();
      const m = State.getMetrics();
      const saleInfo = State.consumeMenuStock
        ? State.consumeMenuStock(guest.menu && (guest.menu.id || guest.menu.name || guest.menu), 1)
        : (() => {
            const id = guest.menu ? guest.menu.id : 'brew_americano';
            const menuSt = st.menus[id] || { stock: 0, level: 1 };
            const hadStock = menuSt.stock > 0;
            if (hadStock) menuSt.stock -= 1;
            return { menuId: id, hadStock, unitPrice: State.getMenuUnitPrice(id, hadStock) };
          })();
      const hadStock = saleInfo.hadStock;
      let earned = saleInfo.unitPrice;
      // Stage 3 사모님 합류 시 브런치/델리 메뉴(샌드위치·샐러드·수제청) 추가 단가 보너스
      const isBrunchMenu = ['club_sandwich', 'ricotta_salad', 'lemon_ade'].includes(saleInfo.menuId);
      if (st.buildingStage >= 3 && isBrunchMenu) {
        earned += GAME_CONFIG.wifeBrunchBonusGold;
        this.wifeActiveUntil = performance.now() + 1800;
      }
      // 야외 좌석 가구 착석 식사 보너스 (+25% 단가 + 하트 +1 추가!)
      const ateOutdoors = Boolean(guest.ateAtOutdoorFurn);
      if (ateOutdoors) {
        earned = Math.round(earned * (1 + (GAME_CONFIG.outdoorDiningBonusRatio || 0.25)));
      }
      // 실내 델리 & 쇼케이스: 브런치 세트 주문(수익 2배) 확률 발동!
      const brunchChance = (m.interiorBuffs && m.interiorBuffs.brunchSetChance) || 0;
      const isBrunchSet2x = brunchChance > 0 && Math.random() < brunchChance;
      if (isBrunchSet2x) {
        earned = Math.round(earned * 2);
      }
      const isTip = Math.random() < m.tipChance;
      const ds = m.deckSynergy || {};
      if (isTip) {
        const tipMult = 1 + GAME_CONFIG.tipBonusRatio + (ds.tipPayoutMult || 0);
        earned = Math.round(earned * tipMult);
      }
      // 용담호 감성 불멍 화로존 추가 골드 드롭 보너스
      const campBonus = m.extraDropGold || 0;
      earned += campBonus;
      const heartsGain =
        (isTip ? 3 : 1) +
        (ateOutdoors ? 1 : 0) +
        (isBrunchSet2x ? 1 : 0) +
        (isTip && ds.heartBonus ? ds.heartBonus : 0);

      st.gold += earned;
      st.hearts += heartsGain;
      st.totalGuestsServed += 1;
      State.save();

      const pt = gridToIso(guest.r + 0.5, guest.c + 0.5);
      const tag = `${hadStock ? '✨재고2x ' : ''}${isBrunchSet2x ? '🥪세트2x!' : ''}${ateOutdoors ? '☀️' : ''}${campBonus > 0 ? '🔥' : ''}`;
      const txt = isTip
        ? `🪙+${earned}G 팁!${tag} ♥+${heartsGain}`
        : `🪙+${earned}G${tag} ♥+${heartsGain}`;
      this.spawnFloat(pt.x, pt.y - 42, txt, isBrunchSet2x ? '#C2255C' : isTip ? '#D96A14' : (ateOutdoors ? '#2B8A3E' : '#D64F7B'));
      if (this.active) AudioFX.coin();
      if (this.callbacks.onHudSync) this.callbacks.onHudSync();
    },

    moveToward(g, tr, tc, dt) {
      const dr = tr - g.r;
      const dc = tc - g.c;
      const dist = Math.hypot(dr, dc);
      // 아이소메트릭 화면 X축 이동 방향: screenDx ~ (dc - dr)
      const screenDx = dc - dr;
      if (Math.abs(screenDx) > 0.02) {
        g.facing = screenDx >= 0 ? 1 : -1;
      }
      const step = GAME_CONFIG.guestWalkSpeed * dt;
      if (dist <= step) {
        g.r = tr;
        g.c = tc;
        return true;
      }
      g.r += (dr / dist) * step;
      g.c += (dc / dist) * step;
      return false;
    },

    update(dt, ts) {
      const st = State.get();
      const m = State.getMetrics();
      const N = State.getGridSize();
      const stair = this.getStairSpan(N);
      const ma = this.getMainAnchors();

      // 카메라 부드러운 줌/팬 보간(lerp) & 경계 클램핑
      if (!this.panDrag && !this.pinchState) {
        const lerp = Math.min(1, dt * 8.5);
        this.zoom += (this.targetZoom - this.zoom) * lerp;
        this.camX += (this.targetCamX - this.camX) * lerp;
        this.camY += (this.targetCamY - this.camY) * lerp;
        const cl = this.clampCamera(this.camX, this.camY, this.zoom);
        this.camX = cl.x;
        this.camY = cl.y;
        this.zoom = cl.zoom;
      }

      // 데크 확장 반짝이 파티클 업데이트
      for (let i = this.expandSparks.length - 1; i >= 0; i--) {
        const sp = this.expandSparks[i];
        sp.life += dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 65 * dt;
        if (sp.life >= sp.maxLife) this.expandSparks.splice(i, 1);
      }

      // 실내 그라인더 단축 주기에 맞춰 자동 방치 골드 수익 실시간 정산 (실내 바 뷰에서도 중단 없이 동작!)
      this.idleElapsedMs = (this.idleElapsedMs || 0) + dt * 1000;
      const idleInterval = m.idleIntervalMs || GAME_CONFIG.idleTickMs;
      if (this.idleElapsedMs >= idleInterval) {
        this.idleElapsedMs -= idleInterval;
        this.tickIdleRevenue();
      }

      if (ts >= this.nextSpawnAt) {
        this.spawnGuest();
        this.nextSpawnAt = ts + m.guestSpawnMs;
      }

      // 데크 깜짝 원두 터치 스팟(쿨타임 2분 · 미터치 시 대기 유지) 상태 갱신
      global.CBEventManager.tickSurpriseSpot();

      // 1) 손님 말풍선(구조물 반응 & 단골 대사) — 동시 최대 1개, 새 말풍선 시 기존 즉시 제거, 2.5초 유지
      if (!this.nextChatBubbleAt) this.nextChatBubbleAt = ts + 3200;
      if (ts >= this.nextChatBubbleAt) {
        this.nextChatBubbleAt = ts + 4200 + Math.random() * 2400;
        this.guests.forEach((gg) => {
          if (gg.chatBubble && ts - gg.chatBubble.startTs >= gg.chatBubble.durationMs) {
            gg.chatBubble = null;
          }
        });
        if (this.guests.length > 0) {
          const candidates = this.guests.filter(
            (gg) =>
              !gg.giftBadge &&
              gg.state !== 'entering_stairs' &&
              gg.state !== 'exiting_stairs'
          );
          if (candidates.length > 0) {
            const picked = candidates[Math.floor(Math.random() * candidates.length)];
            const text = this.pickStructureReactionText(picked);
            if (text) {
              this.clearAllSpeechBubbles();
              picked.chatBubble = { text, startTs: ts, durationMs: 2500 };
            }
          }
        }
      }

      // 2) 손님 터치 팁/원두 선물/포토 칭찬 배지 스폰 (25~40초 주기, 데크 내 최대 2명 유지)
      if (!this.nextGuestGiftAt) this.nextGuestGiftAt = ts + 11000;
      if (ts >= this.nextGuestGiftAt) {
        this.nextGuestGiftAt = ts + 25000 + Math.random() * 15000;
        let activeGifts = 0;
        this.guests.forEach((gg) => {
          if (gg.giftBadge && ts < gg.giftBadge.expiresAt) {
            activeGifts += 1;
          } else {
            gg.giftBadge = null;
          }
        });
        if (activeGifts < 2 && this.guests.length > 0) {
          const regPool = this.guests.filter(
            (gg) => gg.regularDef && !gg.giftBadge && gg.state !== 'exiting_stairs'
          );
          const anyPool = this.guests.filter(
            (gg) => !gg.giftBadge && gg.state !== 'exiting_stairs'
          );
          const targetPool = regPool.length > 0 ? regPool : anyPool;
          if (targetPool.length > 0) {
            const target = targetPool[Math.floor(Math.random() * targetPool.length)];
            const roll = Math.random();
            const giftSpec =
              roll < 0.45
                ? { type: 'tip', label: '💛 팁!' }
                : roll < 0.78
                  ? { type: 'beans', label: '🫘 원두 선물!' }
                  : { type: 'photo', label: '📸 포토 칭찬!' };
            target.giftBadge = { ...giftSpec, expiresAt: ts + 26000 };
          }
        }
      }

      // Stage 4 커피부릉 60초 전진(↙) 출동·귀환 방치형 보너스 상태 머신
      if (st.buildingStage >= 4) {
        if (this.truckAnimPhase === 'departing') {
          const t = (ts - this.truckAnimStart) / 2200;
          if (t >= 1) {
            this.truckAnimPhase = 'away';
            this.truckOffset = 580;
            this.truckRumble = 0;
          } else {
            this.truckRumble = Math.sin(ts * 0.06) * 2.0;
            // 살짝 부릉 시동 후 앞으로 가속 전진 (0 -> +580)
            const ease = t * t;
            this.truckOffset = ease * 580;
          }
        } else if (this.truckAnimPhase === 'away') {
          this.truckOffset = 580;
          this.truckRumble = 0;
          if (st.truckDispatched && Date.now() >= st.truckReadyAt) {
            this.completeTruckReturn(ts);
          }
        } else if (this.truckAnimPhase === 'returning') {
          const t = (ts - this.truckAnimStart) / 1800;
          if (t >= 1) {
            this.truckAnimPhase = 'parked';
            this.truckOffset = 0;
            this.truckRumble = 0;
          } else {
            // 우측 뒤편(-220)에서 앞모습 그대로 전진(↙)해 주차 위치(0)로 감속 정차
            const easeOut = 1 - Math.pow(1 - t, 3);
            this.truckOffset = -220 * (1 - easeOut);
            this.truckRumble = Math.sin(ts * 0.05) * 1.3 * (1 - t);
          }
        } else if (st.truckDispatched && Date.now() >= st.truckReadyAt) {
          this.completeTruckReturn(ts);
        }
      }

      for (let i = this.guests.length - 1; i >= 0; i--) {
        const g = this.guests[i];
        if (g.state === 'photo_pose') {
          g.stateTimer += dt * 1000;
          if (g.stateTimer >= 1200) {
            g.state = g.resumeState || 'to_counter';
            g.bubbleIcon = '';
            g.bubbleSub = '';
          }
        } else if (g.state === 'entering_stairs') {
          if (this.moveToward(g, N - 2.4, stair.center - 0.5, dt)) {
            g.state = 'to_counter';
          }
        } else if (g.state === 'to_counter') {
          if (this.tryTriggerHipmangiPhoto(g)) continue;
          if (this.moveToward(g, ma.orderR, g.orderC, dt)) {
            g.state = 'ordering';
            g.stateTimer = 0;
            g.bubbleIcon = g.menu.icon;
            g.bubbleSub = g.menu.shortName;
            // 손님 주문 시 커피 담당 대표(남편 바리스타) & 브런치/핸드드립 담당 사모님 반응 트리거!
            this.husbandActiveUntil = ts + 1500;
            if (st.buildingStage === 0 || (st.buildingStage >= 3 && ['club_sandwich', 'ricotta_salad', 'lemon_ade'].includes(g.menu.id))) {
              this.wifeActiveUntil = ts + 1600;
            }
          }
        } else if (g.state === 'ordering') {
          g.stateTimer += dt * 1000;
          const orderDur = st.buildingStage >= 3 ? GAME_CONFIG.wifeBrunchOrderMs : 1350;
          if (g.stateTimer >= orderDur) {
            const seat = this.findAvailableSeat();
            if (seat) {
              g.seatTarget = seat;
              g.state = 'to_seat';
              g.bubbleIcon = g.menu.icon;
              g.bubbleSub = '';
            } else {
              this.completeGuestSale(g);
              g.bubbleIcon = '♥';
              g.bubbleSub = '맛있어요';
              g.state = 'exiting_stairs';
            }
          }
        } else if (g.state === 'to_seat') {
          if (this.tryTriggerHipmangiPhoto(g)) continue;
          if (this.moveToward(g, g.seatTarget.r, g.seatTarget.c, dt)) {
            g.state = 'drinking';
            g.stateTimer = 0;
            if (g.seatTarget && g.seatTarget.facing) {
              g.facing = g.seatTarget.facing;
            }
            g.ateAtOutdoorFurn = Boolean(g.seatTarget && g.seatTarget.isOutdoorFurn);
            g.bubbleIcon = g.menu.icon;
            g.bubbleSub = (g.seatTarget && g.seatTarget.mood) || '야외 힐링☀️';
          }
        } else if (g.state === 'drinking') {
          g.stateTimer += dt * 1000;
          if (g.stateTimer >= GAME_CONFIG.guestDrinkDurationMs) {
            this.completeGuestSale(g);
            g.seatTarget = null;
            g.bubbleIcon = '♥';
            g.bubbleSub = '';
            g.state = 'exiting_stairs';
          }
        } else if (g.state === 'exiting_stairs') {
          if (g.r < N - 2.2) {
            if (this.tryTriggerHipmangiPhoto(g)) continue;
            this.moveToward(g, N - 2.0, stair.center - 0.3, dt);
          } else if (this.moveToward(g, N + 1.2, stair.center + 0.3, dt)) {
            this.guests.splice(i, 1);
          }
        }
      }

      for (let i = this.photoFlashes.length - 1; i >= 0; i--) {
        this.photoFlashes[i].life += dt;
        if (this.photoFlashes[i].life >= this.photoFlashes[i].maxLife) {
          this.photoFlashes.splice(i, 1);
        }
      }

      for (let i = this.floats.length - 1; i >= 0; i--) {
        const f = this.floats[i];
        f.life += dt;
        f.y -= 26 * dt;
        if (f.life >= f.maxLife) this.floats.splice(i, 1);
      }
    },

    // ==================== 아이소메트릭 메인 렌더링 ====================
    render(ts) {
      const ctx = this.ctx;
      const scale = this.canvas.width / LOGICAL_W;
      ctx.save();
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

      const st = State.get();
      const bStage = st.buildingStage;
      const N = State.getGridSize();

      // 1. 진안군 실시간 KST 시간대 & 날씨 베이스 하늘색 (극단 줌아웃 외곽 폴백용)
      this.drawPastelBackdrop(ctx, ts);

      // ===== 카메라 월드 변환 적용 (줌 & 팬 — 배경과 데크가 하나의 월드로 완전 고정!) =====
      ctx.save();
      ctx.translate(VP_CX, VP_CY);
      ctx.scale(this.zoom, this.zoom);
      ctx.translate(-this.camX, -this.camY);

      // 1.2. 플레이어 소속 읍·면 손그림 풍경 배경 (데크 월드 좌표에 100% 고정 -> 이동/줌 시 함께 이동!)
      this.guestGiftHits = [];
      this.drawWorldLockedTownBackdrop(ctx, N, ts);

      // 1.5. 다음 단계 확장 예정 부지 반투명 점선 마름모 가이드 (아이러브커피 스타일)
      this.drawNextExpansionGuide(ctx, N, ts);

      // 2. 동적 N×N 아이소메트릭 우드 데크 + 14px 입체 옆면 + 전면 중앙 2단 계단 (+ 확장 물결 애니)
      this.drawIsometricDeckAndStairs(ctx, N, ts);

      // 2.5. 진안군 날씨 지형 변화 (함박눈 데크 설경 프로스트 / 비 데크 빗방울 물파문)
      this.drawDeckWeatherTerrain(ctx, N, ts);

      // 2.7. 본점 데크 뒷편(북서·북동) 원목 난간 + 랜턴 기둥 + 따뜻한 알전구 스트링 라이트
      const isLit = this.isDeckLightsOn();
      this.drawDeckPerimeterBack(ctx, N, isLit, ts);

      // 3. [꾸미기 모드] 반투명 흰색 N×N 마름모 가이드 선 & 건물/가구 하이라이트
      if (this.decorateMode) {
        this.drawIsoDecorateOverlay(ctx, bStage, N);
      }

      // 4. Painter's Algorithm 깊이 정렬 큐 (depth = row + col 오름차순)
      const queue = [];
      const ma = this.getMainAnchors();

      // (A) Stage 0: 건축 전 아기자기한 야외 핸드드립 미니 부스 + 부부 바리스타 핸드드립 장면!
      if (bStage === 0) {
        const br = ma.fp.r + 1.5;
        const bc = ma.fp.c + 1.0;
        const bSr = 1.25;
        const bSc = 3.8;
        const boothBackDepth = (br - 0.35) + (bc + 1.4);
        const coupleDepth = (br + 0.15) + (bc + 1.6);
        const boothFrontDepth = (br + bSr + 0.15) + (bc + bSc * 0.55);

        // 1) 부스 뒤쪽 기둥 & 메뉴 칠판
        queue.push({
          depth: boothBackDepth,
          sub: 0,
          draw: () => this.drawStage0BoothBack(ctx, br, bc, bSr, bSc, ts)
        });
        // 2) 핸드드립 바 뒤에 나란히 서서 커피를 내리는 바리스타 부부 (남편 + 아내)
        queue.push({
          depth: coupleDepth,
          sub: 1,
          draw: () => {
            this.drawChibiBarista(ctx, br + 0.35, bc + 0.95, ts, true);
            this.drawBaristaWife(ctx, br + 0.35, bc + 2.55, ts, true);
          }
        });
        // 3) 원목 핸드드립 바 카운터 + 드립포트·드리퍼·커피 물줄기·김 + 노랑·크림 줄무늬 차양 지붕
        queue.push({
          depth: boothFrontDepth,
          sub: 2,
          draw: () => this.drawStage0BoothFront(ctx, br, bc, bSr, bSc, ts)
        });
      } else {
        // (A') Stage 1~4: 후면 본채 건물 (노란 메인 컨테이너 'BREWCOFFEE Lab')
        queue.push({
          depth: ma.depth,
          sub: 0,
          draw: () => this.drawRearBuilding(ctx, bStage, ts)
        });

        // (B) 바리스타 부부 스태프 배치 (본채 픽업 창구 앞 나란히 서빙!)
        // Stage 1+: 노란 컨테이너 픽업 창구 앞 커피 담당 대표 (남편 바리스타)
        if (bStage >= 1) {
          queue.push({
            depth: ma.baristaR + ma.baristaC,
            sub: 2,
            draw: () => this.drawChibiBarista(ctx, ma.baristaR, ma.baristaC, ts, false)
          });
        }
        // Stage 3+: 본채 우측 야외 브런치 서빙 바에 사모님(아내 바리스타) 합류!
        if (bStage >= 3) {
          queue.push({
            depth: ma.wifeR + ma.wifeC,
            sub: 2,
            draw: () => this.drawBaristaWife(ctx, ma.wifeR, ma.wifeC, ts, false)
          });
        }
      }

      // (D-2) Stage 2+ 아기자기한 기본 꽃화분 데코 (본채 입구 & 우측 계단 앞)
      if (bStage >= 2) {
        const p1r = ma.fp.r + 3.2;
        const p1c = ma.fp.c + 5.1;
        queue.push({ depth: p1r + p1c, sub: 2, draw: () => this.drawMiniFlowerPot(ctx, p1r, p1c, '#F6A6B2') });
        queue.push({ depth: (N - 2.2) + (N - 2.4), sub: 2, draw: () => this.drawMiniFlowerPot(ctx, N - 2.2, N - 2.4, '#F59B6E') });
      }

      // (E) 플레이어가 배치한 N×N 가구·설비 (드래그 이동 시 손가락 위치에 실시간 반영 + 신규 구매 미리보기 지원)
      st.placedFurniture.forEach((pf) => {
        const def = FURNITURE_MAP[pf.itemId];
        const sr = (def && def.spanR) || 1;
        const sc = (def && def.spanC) || 1;
        const isFlat = Boolean(def && def.isFloorFlat);
        const isDraggingThis =
          Boolean(this.decorateMode && this.movingFurnUid === pf.uid && this.objectDrag && this.objectDrag.moved && this.previewCell);
        const drawPf = isDraggingThis ? { ...pf, r: this.previewCell.r, c: this.previewCell.c } : pf;
        queue.push({
          depth: isFlat ? drawPf.r + drawPf.c - 0.5 : drawPf.r + drawPf.c + (sr + sc) * 0.5,
          sub: isFlat ? 0 : 3,
          draw: () => {
            if (isDraggingThis) {
              ctx.save();
              ctx.globalAlpha = 0.92;
              this.drawIsoFurniture(ctx, drawPf, ts);
              ctx.restore();
            } else {
              this.drawIsoFurniture(ctx, drawPf, ts);
            }
          }
        });
      });

      // (E-2) 신규 가구 배치 미리보기 (상점에서 고르자마자 데크 위에서 실제 모습을 보고 드래그·미세조정 가능!)
      if (this.decorateMode && this.pendingBuyItemId && this.previewCell) {
        const buyDef = FURNITURE_MAP[this.pendingBuyItemId];
        if (buyDef) {
          const bSr = buyDef.spanR || 1;
          const bSc = buyDef.spanC || 1;
          const pvR = this.previewCell.r;
          const pvC = this.previewCell.c;
          const isFlat = Boolean(buyDef.isFloorFlat);
          const floatBob = Math.sin(ts * 0.005) * 3;
          queue.push({
            depth: isFlat ? pvR + pvC - 0.45 : pvR + pvC + (bSr + bSc) * 0.5 + 0.05,
            sub: 4,
            draw: () => {
              ctx.save();
              ctx.globalAlpha = 0.88;
              ctx.translate(0, -4 + floatBob);
              this.drawIsoFurniture(ctx, { uid: -999, itemId: buyDef.id, r: pvR, c: pvC }, ts);
              ctx.restore();
            }
          });
        }
      }

      // (F) 이동/착석 중인 2등신 치비 손님들 (착석 시 해당 가구 기준 앞/뒤 의자 레이어 정밀 보장)
      this.guests.forEach((g) => {
        let gDepth = g.r + g.c + 1.0;
        let gSub = 4;
        if (g.state === 'drinking' && g.seatTarget && Number.isFinite(g.seatTarget.furnDepth)) {
          if (g.seatTarget.renderFront === false) {
            gDepth = g.seatTarget.furnDepth - 0.08;
            gSub = 2;
          } else {
            gDepth = g.seatTarget.furnDepth + 0.08 + (g.r + g.c) * 0.001;
            gSub = 4;
          }
        }
        queue.push({
          depth: gDepth,
          sub: gSub,
          draw: () => this.drawChibiGuest(ctx, g, ts)
        });
      });

      // (G) 앞쪽(남서 계단 좌우·남동) 원목 난간 & 등불 볼라드 기둥 (동적 데크 크기 자동 연동)
      queue.push({
        depth: N * 2 + 2.0,
        sub: 5,
        draw: () => this.drawDeckPerimeterFront(ctx, N, isLit, ts)
      });

      // (H) Stage 4 계단 옆 '힙망이' 포토존 입간판
      if (bStage >= 4) {
        queue.push({
          depth: (N - 0.6) + (N - 1.8),
          sub: 6,
          draw: () => this.drawHipmangiStandee(ctx, N - 0.8, N - 1.8)
        });
      }

      // Painter's Algorithm 정렬 및 실행 (뒤쪽 북서 -> 앞쪽 남동 순서)
      queue.sort((a, b) => (a.depth !== b.depth ? a.depth - b.depth : a.sub - b.sub));
      queue.forEach((item) => item.draw());

      // 5. 본채 처마 ↔ 좌·우 기둥을 잇는 아늑한 마당 알전구 스트링 라이트 (조명 스위치 연동)
      if (bStage >= 1 && (isLit || bStage >= 2)) {
        this.drawStringLights(ctx, ts, isLit);
      }

      // 5.5. 데크 가장자리 클릭 가능한 [➕ 땅 확장 (비용 G)] 나무 팻말 버튼
      this.drawExpandSignpost(ctx, N, ts);

      // 6. Stage 4 정면 계단 아래 도로변 모바일 커피트럭 '커피부릉' & 말풍선 버튼
      if (bStage >= 4) {
        this.drawCoffeeVroomTruck(ctx, ts);
      }

      // 6.2. 살아있는 데크 [🐿️ 깜짝 터치 스팟 (원두 +30개 확정)] & 본채 카운터 실시간 채팅 말풍선 & 기념 동상 터치 말풍선
      this.drawSurpriseBeanSpotOnDeck(ctx, N, ts);
      this.drawLiveCounterBubbleOnDeck(ctx, ts);
      this.drawStructureTapBubbleOnDeck(ctx, ts);

      // 6.5. 날씨별 지붕 적설(Snow-cap) & 야간/비 오는 날 따뜻한 창문·헤드라이트 조명 대비
      this.drawWeatherRoofAndLights(ctx, bStage, N, ts);

      // 7. 반짝이 파티클, 힙망이 카메라 플래시, 건물 착지 먼지, 플로팅 코인/하트
      this.drawExpandSparks(ctx);
      this.drawPhotoFlashes(ctx);
      this.drawBuildDust(ctx, ts);
      this.drawFloats(ctx);

      ctx.restore(); // 카메라 변환 종료

      // 8. 최상단 오버레이 패스: 주간 한정판(SSR) 전용 [칭호] 닉네임 ★N 네임플레이트 (가림 없음 & 줌아웃 최소 폰트 보정)
      this.drawSpecialNameplates(ctx, ts);

      ctx.restore();
    },

    // 주간 한정판(SSR) 구조물 하단 중앙 전용 네임플레이트(칭호 + 닉네임 + 성급 + ★5 무지개/순금 테두리 & 👑)
    drawSpecialNameplates(ctx, ts) {
      const st = State.get();
      this.specialNameplateHits = [];

      const placedSpecials = st.placedFurniture.filter((pf) => {
        const def = FURNITURE_MAP[pf.itemId];
        return Boolean(def && def.isLimited);
      });
      if (placedSpecials.length === 0) return;

      // 줌아웃(zoom < 0.7) 시에도 글씨가 뭉개지지 않도록 최소 11px 가독성 보정
      const fontSz = Math.max(11, Math.round(12 * Math.min(1.06, Math.max(0.92, this.zoom))));
      const tagFontSz = Math.max(9.5, fontSz - 1.5);
      const pillH = Math.round(fontSz + 11);

      placedSpecials.forEach((pf) => {
        const def = FURNITURE_MAP[pf.itemId];
        const owned = State.getOwnedSpecial(pf.itemId);
        const stars = owned ? owned.stars : 1;
        const isMax = stars >= 5;
        const sr = def.spanR || 1;
        const sc = def.spanC || 1;

        // 구조물 발밑 중앙 바로 아래 월드 좌표를 스크린 논리 좌표로 변환
        const footWorld = gridToIso(pf.r + sr * 0.68, pf.c + sc * 0.68);
        const sx = VP_CX + (footWorld.x - this.camX) * this.zoom;
        const sy = VP_CY + (footWorld.y - this.camY) * this.zoom + Math.max(10, 14 * this.zoom);

        // 화면 밖으로 완전히 벗어난 배지는 스킵
        if (sx < -120 || sx > LOGICAL_W + 120 || sy < -40 || sy > LOGICAL_H + 40) return;

        const titleText = def.titleTag || '한정SSR';
        const displayNick = State.getSpecialDisplayName(pf.itemId);
        const nameWithCrown = isMax ? `👑 ${displayNick}` : displayNick;
        const starText = `★${stars}`;

        ctx.save();
        ctx.font = `900 ${tagFontSz}px "Noto Sans KR", sans-serif`;
        const tagTextW = Math.ceil(ctx.measureText(titleText).width);
        const tagBoxW = tagTextW + 10;

        ctx.font = `900 ${fontSz}px "Noto Sans KR", sans-serif`;
        const nameW = Math.ceil(ctx.measureText(nameWithCrown).width);
        const starW = Math.ceil(ctx.measureText(starText).width);

        const padX = 8;
        const gap = 5;
        const totalW = padX + tagBoxW + gap + nameW + gap + starW + padX;
        const bx = Math.round(sx - totalW / 2);
        const by = Math.round(sy - pillH / 2);

        // 클릭 히트박스 저장
        this.specialNameplateHits.push({
          pf,
          def,
          x1: bx - 4,
          y1: by - 4,
          x2: bx + totalW + 4,
          y2: by + pillH + 4
        });

        // ★5 만렙 달성 시 황금/무지개 광택 글로우
        if (isMax) {
          ctx.shadowColor = 'rgba(255, 212, 59, 0.78)';
          ctx.shadowBlur = 10;
        } else {
          ctx.shadowColor = 'rgba(20, 12, 8, 0.35)';
          ctx.shadowBlur = 4;
          ctx.shadowOffsetY = 2;
        }

        // 반투명 다크 브라운 캡슐 배경
        ctx.fillStyle = 'rgba(35, 22, 15, 0.87)';
        ctx.beginPath();
        ctx.roundRect(bx, by, totalW, pillH, pillH / 2);
        ctx.fill();

        // 외곽선: 기본 황금(#FFD43B) / ★5 만렙 시 반짝이는 무지개·순금 광택 애니메이션!
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        if (isMax) {
          const hueShift = (ts * 0.09) % 360;
          const borderGrad = ctx.createLinearGradient(bx, by, bx + totalW, by + pillH);
          borderGrad.addColorStop(0, `hsl(${hueShift}, 95%, 68%)`);
          borderGrad.addColorStop(0.35, '#FFF5B8');
          borderGrad.addColorStop(0.65, '#FFD43B');
          borderGrad.addColorStop(1, `hsl(${(hueShift + 90) % 360}, 95%, 68%)`);
          ctx.strokeStyle = borderGrad;
          ctx.lineWidth = 2.4;
        } else {
          ctx.strokeStyle = '#FFD43B';
          ctx.lineWidth = 1.9;
        }
        ctx.stroke();

        // 1) 앞쪽 컬러 칭호 태그 ([소원명당] 등)
        const tagH = pillH - 6;
        const tagX = bx + padX - 2;
        const tagY = by + 3;
        ctx.fillStyle = def.badgeColor || '#D97706';
        ctx.beginPath();
        ctx.roundRect(tagX, tagY, tagBoxW, tagH, tagH / 2);
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `900 ${tagFontSz}px "Noto Sans KR", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(titleText, tagX + tagBoxW / 2, by + pillH / 2 + 0.5);

        // 2) 크림 화이트 닉네임 (+ ★5 왕관)
        const nameX = tagX + tagBoxW + gap;
        ctx.fillStyle = '#FFFDF7';
        ctx.font = `900 ${fontSz}px "Noto Sans KR", sans-serif`;
        ctx.textAlign = 'left';
        ctx.fillText(nameWithCrown, nameX, by + pillH / 2 + 0.5);

        // 3) 황금 별 등급 (★N)
        ctx.fillStyle = isMax ? '#FFF07C' : '#FFD43B';
        ctx.font = `900 ${fontSz - 0.5}px "Noto Sans KR", sans-serif`;
        ctx.fillText(starText, nameX + nameW + gap, by + pillH / 2 + 0.5);

        ctx.restore();
      });
    },

    getWeatherVisual() {
      if (global.CBWeather && typeof global.CBWeather.getVisualState === 'function') {
        return global.CBWeather.getVisualState();
      }
      return { enabled: true, weather: 'CLEAR', timePhase: 'day' };
    },

    drawPastelBackdrop(ctx, ts = 0) {
      const vs = this.getWeatherVisual();
      const weather = vs.enabled ? vs.weather : 'CLEAR';
      const phase = vs.enabled ? vs.timePhase : 'day';

      const grad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      let peakColor = 'rgba(130, 178, 152, 0.22)';

      if (weather === 'RAIN') {
        // 비 오는 날: 차분한 먹구름·청회색 톤 (따뜻한 카페 조명과 극적인 대비)
        grad.addColorStop(0, phase === 'night' ? '#212c3d' : '#586d82');
        grad.addColorStop(0.45, phase === 'night' ? '#324256' : '#859aad');
        grad.addColorStop(1, phase === 'night' ? '#495561' : '#c6d1d9');
        peakColor = phase === 'night' ? 'rgba(26, 36, 52, 0.52)' : 'rgba(72, 92, 112, 0.36)';
      } else if (weather === 'SNOW') {
        // 함박눈: 포근한 겨울 파스텔 설경 하늘
        grad.addColorStop(0, phase === 'night' ? '#253559' : '#c9dff4');
        grad.addColorStop(0.46, phase === 'night' ? '#3c5076' : '#e6f2fc');
        grad.addColorStop(1, phase === 'night' ? '#637694' : '#f7fbff');
        peakColor = phase === 'night' ? 'rgba(148, 176, 212, 0.34)' : 'rgba(148, 178, 206, 0.34)';
      } else if (weather === 'FOG_CLOUD') {
        // 고원 운해/흐림
        grad.addColorStop(0, '#c8d7df');
        grad.addColorStop(0.45, '#e2ebf0');
        grad.addColorStop(1, '#f4f6f7');
        peakColor = 'rgba(130, 154, 166, 0.28)';
      } else if (phase === 'night') {
        // 밤(19~06시): 짙은 남색 별밤 하늘
        grad.addColorStop(0, '#161e3e');
        grad.addColorStop(0.46, '#28345e');
        grad.addColorStop(1, '#444c69');
        peakColor = 'rgba(22, 30, 56, 0.55)';
      } else if (phase === 'sunset') {
        // 노을(17~19시): 진안고원 붉은 노을 그라데이션
        grad.addColorStop(0, '#5a3d6b');
        grad.addColorStop(0.38, '#d9785f');
        grad.addColorStop(0.72, '#f9be78');
        grad.addColorStop(1, '#fff0d4');
        peakColor = 'rgba(108, 60, 74, 0.34)';
      } else if (phase === 'morning') {
        // 아침(06~10시): 산뜻한 살구-민트 새벽빛
        grad.addColorStop(0, '#c6e8f5');
        grad.addColorStop(0.42, '#fbe7d3');
        grad.addColorStop(1, '#fff6e8');
        peakColor = 'rgba(140, 176, 162, 0.24)';
      } else {
        // 화창한 낮(10~17시)
        grad.addColorStop(0, '#cfeef5');
        grad.addColorStop(0.42, '#eaf7f1');
        grad.addColorStop(1, '#fff5e4');
      }

      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    },

    // 데크 월드 좌표에 100% 고정되는 파스텔 SNG 진안 읍·면 자연 배경 (팬/줌 시 데크와 일체 이동)
    drawWorldLockedTownBackdrop(ctx, N, ts = 0) {
      const Landmarks = global.CBLandmarks;
      if (!Landmarks || typeof Landmarks.drawTownBackdropImage !== 'function') return;

      const st = this._previewOverride ? null : State.get();
      const townKey =
        (this._previewOverride && this._previewOverride.town) ||
        (st && st.profile && (st.profile.town || st.profile.region)) ||
        '진안읍';
      const vs = this.getWeatherVisual();

      const deckHalfW = N * (TILE_W / 2);
      const deckBotY = ORIGIN_Y + N * TILE_H;
      const stair = this.getStairSpan(N);
      const stairPt = gridToIso(N + 1.1, stair.center);
      const bgW = Math.max(1140, deckHalfW * 2 + 560);
      const bgH = Math.round(bgW / 1.85);
      const bgX = CENTER_X - bgW / 2;
      const bgY = ORIGIN_Y - bgH * 0.43;

      Landmarks.drawTownBackdropImage(ctx, townKey, bgX, bgY, bgW, bgH, vs, ts, {
        extendWorld: true,
        isMainDeck: true,
        deckCenterX: CENTER_X,
        horizonY: ORIGIN_Y + 6,
        deckHalfW,
        deckBotY,
        stairX: stairPt.x,
        stairY: stairPt.y
      });
    },

    // 날씨별 데크 지형 디테일 (함박눈: 데크 테두리 설경 프로스트 / 비: 데크 바닥 빗방울 물파문)
    drawDeckWeatherTerrain(ctx, N, ts) {
      const vs = this.getWeatherVisual();
      if (!vs.enabled) return;

      if (vs.weather === 'SNOW') {
        ctx.save();
        // 데크 상판에 은은한 서리·눈빛 하이라이트
        traceDiamond(ctx, 0, 0, N, N);
        ctx.fillStyle = 'rgba(235, 246, 255, 0.22)';
        ctx.fill();

        // 데크 4면 외곽 테두리에 하얗게 눈이 소복이 쌓인 설경 프로스트(Snow-cap)
        const pTop = gridToIso(0, 0);
        const pRight = gridToIso(0, N);
        const pBot = gridToIso(N, N);
        const pLeft = gridToIso(N, 0);

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.lineWidth = 6.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(pTop.x, pTop.y);
        ctx.lineTo(pRight.x, pRight.y);
        ctx.lineTo(pBot.x, pBot.y);
        ctx.lineTo(pLeft.x, pLeft.y);
        ctx.closePath();
        ctx.stroke();

        // 데크 가장자리 소복한 눈더미 덩어리 포인트
        ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
        for (let i = 1; i < N; i += 2) {
          const e1 = gridToIso(0.25, i);
          const e2 = gridToIso(i, N - 0.25);
          const e3 = gridToIso(N - 0.25, i);
          ctx.beginPath(); ctx.ellipse(e1.x, e1.y, 12, 5.5, -0.22, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.ellipse(e2.x, e2.y, 11, 5, 0.24, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.ellipse(e3.x, e3.y, 11, 5, -0.22, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      } else if (vs.weather === 'RAIN') {
        ctx.save();
        // 비에 젖어 살짝 깊어진 데크 톤
        traceDiamond(ctx, 0, 0, N, N);
        ctx.fillStyle = 'rgba(32, 56, 78, 0.14)';
        ctx.fill();

        // 데크 바닥 위 동그란 빗방울 물파문(Splash ring) 14개 순환 점멸
        for (let i = 0; i < 14; i++) {
          const cycle = ((ts * 0.0017) + i * 0.29) % 1;
          const r = 1.2 + ((i * 3.7 + Math.floor((ts * 0.0017 + i * 0.29)) * 2.3) % (N - 2.2));
          const c = 1.2 + ((i * 5.3 + Math.floor((ts * 0.0017 + i * 0.29)) * 3.1) % (N - 2.2));
          const pt = gridToIso(r, c);
          const rad = 2.5 + cycle * 11;
          ctx.strokeStyle = `rgba(216, 240, 255, ${(1 - cycle) * 0.78})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(pt.x, pt.y, rad, rad * 0.48, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    },

    // 지붕 적설(Snow-cap) & 비 오는 날/야간 컨테이너 내부 조명·커피부릉 헤드라이트 점등
    drawWeatherRoofAndLights(ctx, bStage, N, ts) {
      const vs = this.getWeatherVisual();
      if (!vs.enabled) return;

      const ma = this.getMainAnchors();
      const fp = ma.fp;

      // ❄️ 함박눈: 컨테이너 본채 상단 지붕에 소복이 쌓인 흰 눈 덮개(Snow-cap)
      if (vs.weather === 'SNOW') {
        ctx.save();
        const roofH = bStage >= 6 ? 158 : bStage >= 2 ? 92 : bStage === 1 ? 68 : 74;
        const topC = gridToIso(fp.r + fp.spanR * 0.42, fp.c + fp.spanC * 0.52);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.strokeStyle = 'rgba(186, 214, 242, 0.9)';
        ctx.lineWidth = 1.6;
        const rw = bStage >= 2 ? 78 : 54;
        const rh = bStage >= 2 ? 22 : 16;
        ctx.beginPath();
        ctx.ellipse(topC.x, topC.y - roofH, rw, rh, 0.14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // 지붕 앞 처마 둥근 눈방울 3개
        [-rw * 0.55, 0, rw * 0.55].forEach((ox) => {
          ctx.beginPath();
          ctx.ellipse(topC.x + ox, topC.y - roofH + rh * 0.55, 16, 8, 0, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
      }

      // 🌙 밤 또는 🌧️ 비: 본채 컨테이너 창문에서 번지는 따뜻한 골드 조명 대비 + 커피부릉 헤드라이트!
      if (vs.timePhase === 'night' || vs.weather === 'RAIN') {
        const pulse = 0.88 + Math.sin(ts * 0.004) * 0.12;
        ctx.save();
        const winPt = gridToIso(fp.r + fp.spanR, fp.c + fp.spanC * 0.48);
        const glowR = vs.timePhase === 'night' ? 128 : 96;
        const g = ctx.createRadialGradient(winPt.x, winPt.y - 26, 8, winPt.x, winPt.y - 26, glowR);
        g.addColorStop(0, `rgba(255, 224, 118, ${0.42 * pulse})`);
        g.addColorStop(0.55, `rgba(255, 190, 72, ${0.18 * pulse})`);
        g.addColorStop(1, 'rgba(255, 190, 72, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(winPt.x, winPt.y - 26, glowR, 0, Math.PI * 2);
        ctx.fill();

        // 야간 Stage 4+ 커피부릉 트럭 편대 전방(↙) 황금 헤드라이트 빔 점등!
        if (vs.timePhase === 'night' && bStage >= 4 && this.truckAnimPhase !== 'away') {
          const slots = this.getTruckConvoySlots(bStage, N);
          slots.forEach((sl) => {
            const tx = sl.pos.x - this.truckOffset - 34;
            const ty = sl.pos.y + this.truckOffset * 0.5 + this.truckRumble + 8;
            const beam = ctx.createLinearGradient(tx, ty, tx - 86, ty + 44);
            beam.addColorStop(0, `rgba(255, 242, 160, ${0.58 * pulse})`);
            beam.addColorStop(1, 'rgba(255, 242, 160, 0)');
            ctx.fillStyle = beam;
            ctx.beginPath();
            ctx.moveTo(tx, ty - 6);
            ctx.lineTo(tx - 90, ty + 26);
            ctx.lineTo(tx - 72, ty + 54);
            ctx.lineTo(tx + 8, ty + 8);
            ctx.closePath();
            ctx.fill();
          });
        }
        ctx.restore();
      }

      // Phase 4: 진안 11개 읍·면 커피왕 달성 시 본점 건물 간판 위 [✨ 황금 플래그십 오라] 점등 (설정에서 ON/OFF)
      const ms = State.getMasterStatus ? State.getMasterStatus() : null;
      if (ms && ms.isGoldenAuraActive) {
        const fp = State.getBuildingFootprint('main');
        const centerPt = gridToIso(fp.r + fp.spanR * 0.5, fp.c + fp.spanC * 0.5);
        const auraY = centerPt.y - (bStage >= 6 ? 156 : bStage >= 2 ? 96 : 62);
        const pulse = 0.78 + 0.22 * Math.sin(ts * 0.004);

        ctx.save();
        const halo = ctx.createRadialGradient(centerPt.x, auraY, 8, centerPt.x, auraY, 108);
        halo.addColorStop(0, `rgba(255, 240, 145, ${(0.52 * pulse).toFixed(2)})`);
        halo.addColorStop(0.5, `rgba(255, 198, 56, ${(0.24 * pulse).toFixed(2)})`);
        halo.addColorStop(1, 'rgba(255, 198, 56, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(centerPt.x, auraY, 108, 0, Math.PI * 2);
        ctx.fill();

        // 상승하는 황금 반짝임 별빛 파티클 8개
        for (let i = 0; i < 8; i++) {
          const ph = ((ts * 0.00055 + i * 0.137) % 1);
          const sx = centerPt.x + Math.sin(i * 1.9 + ph * 4) * 54;
          const sy = auraY + 26 - ph * 64;
          const a = Math.sin(ph * Math.PI);
          const sz = 4 + (i % 3) * 1.8;
          ctx.fillStyle = `rgba(255, 236, 128, ${(a * 0.95).toFixed(2)})`;
          ctx.beginPath();
          ctx.moveTo(sx, sy - sz);
          ctx.lineTo(sx + sz * 0.35, sy - sz * 0.35);
          ctx.lineTo(sx + sz, sy);
          ctx.lineTo(sx + sz * 0.35, sy + sz * 0.35);
          ctx.lineTo(sx, sy + sz);
          ctx.lineTo(sx - sz * 0.35, sy + sz * 0.35);
          ctx.lineTo(sx - sz, sy);
          ctx.lineTo(sx - sz * 0.35, sy - sz * 0.35);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
      void N;
    },

    // 다음 단계로 넓어질 외곽 부지 반투명 점선 마름모 가이드
    drawNextExpansionGuide(ctx, N, ts) {
      const nextSpec = State.getNextDeckSpec();
      if (!nextSpec) return;
      const nextN = nextSpec.gridSize;
      const pulse = 0.22 + Math.sin(ts * 0.0035) * 0.06;

      ctx.save();
      traceDiamond(ctx, 0, 0, nextN, nextN);
      ctx.fillStyle = `rgba(255, 250, 232, ${pulse + 0.14})`;
      ctx.fill();

      // 확장 예정 외곽 점선 테두리
      ctx.setLineDash([9, 6]);
      ctx.strokeStyle = 'rgba(104, 78, 54, 0.55)';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // 확장 영역 내부 은은한 2칸 간격 점선 가이드
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = 'rgba(122, 92, 64, 0.22)';
      ctx.lineWidth = 1.1;
      for (let i = N; i < nextN; i += 2) {
        const a = gridToIso(i, 0);
        const b = gridToIso(i, nextN);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        const c = gridToIso(0, i);
        const d = gridToIso(nextN, i);
        ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.stroke();
      }
      ctx.setLineDash([]);

      // 확장 예정 치수 은은한 라벨
      const lblPt = gridToIso(nextN - 1.2, nextN - 2.2);
      ctx.fillStyle = 'rgba(92, 66, 44, 0.58)';
      ctx.font = '800 11px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`확장 예정 ${nextN}×${nextN}`, lblPt.x, lblPt.y + 4);
      ctx.restore();
    },

    // N×N 동적 오크 우드 데크 + 14px 입체 옆면 + 전면 중앙 2단 나무 계단 (+ 확장 물결 애니)
    drawOakDeckBlock(ctx, size) {
      const pTop = gridToIso(0, 0);
      const pRight = gridToIso(0, size);
      const pBot = gridToIso(size, size);
      const pLeft = gridToIso(size, 0);

      const vs = this.getWeatherVisual();
      const isNight = Boolean(vs && vs.enabled && vs.timePhase === 'night');
      const isSunset = Boolean(vs && vs.enabled && vs.timePhase === 'sunset');
      const isLit = this.isDeckLightsOn();

      // 부드러운 전체 데크 바닥 그림자
      ctx.save();
      ctx.fillStyle = isNight ? 'rgba(8, 12, 26, 0.42)' : 'rgba(130, 92, 58, 0.16)';
      ctx.beginPath();
      ctx.moveTo(pTop.x, pTop.y + 18);
      ctx.lineTo(pRight.x + 10, pRight.y + 22);
      ctx.lineTo(pBot.x, pBot.y + 28);
      ctx.lineTo(pLeft.x - 10, pLeft.y + 22);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 데크 입체 옆면 (SW 좌하 면 14px)
      ctx.fillStyle = isNight ? (isLit ? '#7E5332' : '#584131') : '#B87B4B';
      ctx.beginPath();
      ctx.moveTo(pLeft.x, pLeft.y);
      ctx.lineTo(pBot.x, pBot.y);
      ctx.lineTo(pBot.x, pBot.y + DECK_DEPTH_PX);
      ctx.lineTo(pLeft.x, pLeft.y + DECK_DEPTH_PX);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // 데크 입체 옆면 (SE 우하 면 14px)
      ctx.fillStyle = isNight ? (isLit ? '#664024' : '#463225') : '#9F653A';
      ctx.beginPath();
      ctx.moveTo(pBot.x, pBot.y);
      ctx.lineTo(pRight.x, pRight.y);
      ctx.lineTo(pRight.x, pRight.y + DECK_DEPTH_PX);
      ctx.lineTo(pBot.x, pBot.y + DECK_DEPTH_PX);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 옆면 세로 나무판자 결
      ctx.strokeStyle = 'rgba(74, 49, 35, 0.35)';
      ctx.lineWidth = 1.2;
      for (let i = 1; i < size; i++) {
        const sw = gridToIso(size, i);
        ctx.beginPath(); ctx.moveTo(sw.x, sw.y); ctx.lineTo(sw.x, sw.y + DECK_DEPTH_PX); ctx.stroke();
        const se = gridToIso(i, size);
        ctx.beginPath(); ctx.moveTo(se.x, se.y); ctx.lineTo(se.x, se.y + DECK_DEPTH_PX); ctx.stroke();
      }

      // 데크 윗면 (시간대·조명 ON/OFF에 맞춰 자연스럽게 어두워지는 우드 판자 마름모)
      ctx.save();
      traceDiamond(ctx, 0, 0, size, size);
      ctx.clip();

      const woodGrad = ctx.createLinearGradient(pTop.x, pTop.y, pBot.x, pBot.y);
      if (isNight) {
        if (isLit) {
          woodGrad.addColorStop(0, '#B58B60');
          woodGrad.addColorStop(0.5, '#9E744B');
          woodGrad.addColorStop(1, '#855E3A');
        } else {
          woodGrad.addColorStop(0, '#725C4C');
          woodGrad.addColorStop(0.5, '#604C3E');
          woodGrad.addColorStop(1, '#4F3E33');
        }
      } else if (isSunset) {
        woodGrad.addColorStop(0, '#E6B886');
        woodGrad.addColorStop(0.5, '#D9A671');
        woodGrad.addColorStop(1, '#C58E58');
      } else {
        woodGrad.addColorStop(0, '#ECC796');
        woodGrad.addColorStop(0.5, '#E2B681');
        woodGrad.addColorStop(1, '#D39E66');
      }
      ctx.fillStyle = woodGrad;
      ctx.fillRect(pLeft.x, pTop.y, pRight.x - pLeft.x, pBot.y - pTop.y);

      // 교대 판자 은은한 명암 줄무늬
      for (let r = 0; r < size; r += 1) {
        if (r % 2 === 0) {
          traceDiamond(ctx, r, 0, 0.5, size);
          ctx.fillStyle = isNight ? 'rgba(255, 236, 200, 0.06)' : 'rgba(255, 245, 224, 0.14)';
          ctx.fill();
        }
      }

      // 오크 우드 판자 결(Plank 라인)
      ctx.strokeStyle = isNight ? 'rgba(38, 22, 12, 0.34)' : 'rgba(122, 74, 38, 0.28)';
      ctx.lineWidth = 1.15;
      for (let r = 0.5; r < size; r += 0.5) {
        const a = gridToIso(r, 0);
        const b = gridToIso(r, size);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      // 어긋난 판자 세로 이음매
      ctx.strokeStyle = isNight ? 'rgba(38, 22, 12, 0.22)' : 'rgba(122, 74, 38, 0.18)';
      for (let r = 0; r < size; r++) {
        for (let c = (r % 2) + 2; c < size; c += 3) {
          const a = gridToIso(r, c);
          const b = gridToIso(r + 0.5, c);
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }
      // 조명 ON 상태일 때 데크 바닥을 감싸는 아늑한 황금빛 온기 & 테두리 림 하이라이트 (야간에 더욱 포근하게 강조!)
      if (isLit) {
        const mid = gridToIso(size * 0.5, size * 0.5);
        const warmR = Math.max(160, size * 18);
        const warmGrad = ctx.createRadialGradient(mid.x, mid.y, 16, mid.x, mid.y, warmR);
        warmGrad.addColorStop(0, isNight ? 'rgba(255, 224, 124, 0.32)' : 'rgba(255, 228, 138, 0.17)');
        warmGrad.addColorStop(0.65, isNight ? 'rgba(255, 198, 86, 0.18)' : 'rgba(255, 206, 102, 0.11)');
        warmGrad.addColorStop(1, 'rgba(255, 190, 80, 0.04)');
        ctx.fillStyle = warmGrad;
        ctx.fillRect(pLeft.x, pTop.y, pRight.x - pLeft.x, pBot.y - pTop.y);
      }
      ctx.restore();

      // 조명 ON 시 따뜻한 허니골드 데크 안쪽 몰딩 라인 (지점 데크와 통일감 부여!)
      if (isLit) {
        ctx.save();
        traceDiamond(ctx, 0.16, 0.16, size - 0.32, size - 0.32);
        ctx.strokeStyle = isNight ? 'rgba(255, 220, 108, 0.88)' : 'rgba(255, 218, 106, 0.72)';
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.restore();
      }

      // 데크 테두리 에스프레소 브라운 외곽선
      traceDiamond(ctx, 0, 0, size, size);
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.4;
      ctx.stroke();
    },

    drawIsometricDeckAndStairs(ctx, N, ts) {
      const stair = this.getStairSpan(N);

      // 확장 직후 물결 착지 애니메이션 진행 중
      if (this.expandAnim) {
        const elapsed = ts - this.expandAnim.start;
        if (elapsed >= this.expandAnim.duration) {
          this.expandAnim = null;
        } else {
          const prevN = this.expandAnim.prevSize;
          const newN = this.expandAnim.newSize;
          this.drawOakDeckBlock(ctx, prevN);

          // 새로 추가된 외곽 타일들이 위에서 '통통!' 물결치듯 내려앉음
          const tiles = [];
          for (let r = 0; r < newN; r++) {
            for (let c = 0; c < newN; c++) {
              if (r >= prevN || c >= prevN) tiles.push({ r, c });
            }
          }
          tiles.sort((a, b) => (a.r + a.c) - (b.r + b.c));

          const maxWave = Math.max(1, newN * 2 - prevN);
          tiles.forEach(({ r, c }) => {
            const delay = ((r + c - prevN * 0.5) / maxWave) * 520;
            const localT = (elapsed - delay) / 420;
            if (localT <= 0) return;
            const p = Math.min(1, localT);
            const dy =
              p < 0.62
                ? -56 * (1 - Math.pow(p / 0.62, 2))
                : -Math.abs(Math.sin(((p - 0.62) / 0.38) * Math.PI)) * 10 * (1 - p);

            const pTop = gridToIso(r, c);
            const pRight = gridToIso(r, c + 1);
            const pBot = gridToIso(r + 1, c + 1);
            const pLeft = gridToIso(r + 1, c);

            ctx.save();
            ctx.globalAlpha = Math.min(1, p * 1.6);
            ctx.translate(0, dy);

            // 타일 14px 입체 옆면
            ctx.fillStyle = '#B87B4B';
            ctx.beginPath();
            ctx.moveTo(pLeft.x, pLeft.y);
            ctx.lineTo(pBot.x, pBot.y);
            ctx.lineTo(pBot.x, pBot.y + DECK_DEPTH_PX);
            ctx.lineTo(pLeft.x, pLeft.y + DECK_DEPTH_PX);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = '#9F653A';
            ctx.beginPath();
            ctx.moveTo(pBot.x, pBot.y);
            ctx.lineTo(pRight.x, pRight.y);
            ctx.lineTo(pRight.x, pRight.y + DECK_DEPTH_PX);
            ctx.lineTo(pBot.x, pBot.y + DECK_DEPTH_PX);
            ctx.closePath();
            ctx.fill();

            // 오크 타일 윗면
            ctx.fillStyle = (r + c) % 2 === 0 ? '#E8BE8A' : '#DFB27A';
            ctx.beginPath();
            ctx.moveTo(pTop.x, pTop.y);
            ctx.lineTo(pRight.x, pRight.y);
            ctx.lineTo(pBot.x, pBot.y);
            ctx.lineTo(pLeft.x, pLeft.y);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = 'rgba(74, 49, 35, 0.45)';
            ctx.lineWidth = 1.1;
            ctx.stroke();
            ctx.restore();
          });

          // 전면 중앙 2단 계단
          const stairColor = { top: '#E3B682', left: '#BD804F', right: '#A3683C', strokeWidth: 2 };
          drawIsoBox(ctx, N, stair.start, 1.5, stair.width, 5, stairColor);
          drawIsoBox(ctx, N, stair.start, 0.78, stair.width, 10, stairColor);
          return;
        }
      }

      // 기본 상태: 동적 N×N 오크 우드 데크 전체 렌더링
      this.drawOakDeckBlock(ctx, N);

      // 전면 중앙 2단 나무 계단 (야간 조도 및 격자 크기 연동)
      const vs = this.getWeatherVisual();
      const isNight = Boolean(vs && vs.enabled && vs.timePhase === 'night');
      const isLit = this.isDeckLightsOn();
      const stairColor = isNight
        ? isLit
          ? { top: '#AF8559', left: '#875C35', right: '#6E4626', strokeWidth: 2 }
          : { top: '#705A4A', left: '#564234', right: '#443328', strokeWidth: 2 }
        : { top: '#E3B682', left: '#BD804F', right: '#A3683C', strokeWidth: 2 };
      drawIsoBox(ctx, N, stair.start, 1.5, stair.width, 5, stairColor);
      drawIsoBox(ctx, N, stair.start, 0.78, stair.width, 10, stairColor);
    },

    // 데크 앞쪽 가장자리에 띄우는 클릭 가능한 나무 팻말 [➕ 땅 확장 (비용 G)]
    drawExpandSignpost(ctx, N, ts) {
      const nextSpec = State.getNextDeckSpec();
      if (!nextSpec) {
        this.expandSignWorldRect = null;
        return;
      }

      const st = State.get();
      const affordable = st.gold >= nextSpec.cost;
      const stair = this.getStairSpan(N);
      const anchor = gridToIso(N + 1.55, Math.max(1.8, stair.start - 2.6));
      const bob = affordable ? Math.sin(ts * 0.0065) * 3 : 0;

      const bw = 136;
      const bh = 46;
      const sx = anchor.x - bw / 2;
      const sy = anchor.y - bh - 14 + bob;

      // 월드 좌표 클릭 히트박스 기록 (줌/팬 후에도 100% 정확 판정)
      this.expandSignWorldRect = {
        x1: sx - 8,
        y1: sy - 8,
        x2: sx + bw + 8,
        y2: anchor.y + 10
      };

      ctx.save();
      // 바닥 그림자
      ctx.fillStyle = 'rgba(74, 49, 35, 0.22)';
      ctx.beginPath();
      ctx.ellipse(anchor.x, anchor.y + 2, 34, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // 나무 팻말 다리 2개
      ctx.fillStyle = '#9C6235';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2;
      ctx.fillRect(anchor.x - 24, sy + bh - 2, 7, 18 - bob * 0.5);
      ctx.strokeRect(anchor.x - 24, sy + bh - 2, 7, 18 - bob * 0.5);
      ctx.fillRect(anchor.x + 17, sy + bh - 2, 7, 18 - bob * 0.5);
      ctx.strokeRect(anchor.x + 17, sy + bh - 2, 7, 18 - bob * 0.5);

      // 나무 팻말 본판
      ctx.fillStyle = affordable ? '#FFE169' : '#FFF7E4';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(sx, sy, bw, bh, 12);
      ctx.fill();
      ctx.stroke();

      // 내부 나무 프레임 라인
      ctx.strokeStyle = affordable ? '#C98A12' : '#CFA87A';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(sx + 4, sy + 4, bw - 8, bh - 8, 8);
      ctx.stroke();

      // 텍스트: ➕ 땅 확장 / 비용 G
      ctx.fillStyle = OUTLINE;
      ctx.font = '900 11.5px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`➕ 땅 확장 (${nextSpec.gridSize}×${nextSpec.gridSize})`, anchor.x, sy + 19);

      ctx.fillStyle = affordable ? '#266B3B' : '#965A38';
      ctx.font = '900 11px "Noto Sans KR", sans-serif';
      ctx.fillText(`🪙 ${nextSpec.cost.toLocaleString()}G${affordable ? ' · 가능!' : ''}`, anchor.x, sy + 36);
      ctx.restore();
    },

    drawExpandSparks(ctx) {
      this.expandSparks.forEach((sp) => {
        const a = Math.max(0, 1 - sp.life / sp.maxLife);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(sp.x, sp.y);
        ctx.fillStyle = sp.color;
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1;
        // 4각 반짝이 별
        const s = sp.size * (0.6 + a * 0.5);
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.quadraticCurveTo(0, 0, s, 0);
        ctx.quadraticCurveTo(0, 0, 0, s);
        ctx.quadraticCurveTo(0, 0, -s, 0);
        ctx.quadraticCurveTo(0, 0, 0, -s);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });
    },

    drawIsoDecorateOverlay(ctx, bStage, N) {
      // 1) 초기 초록 구역(좌측 테라스존·중앙 마당 등) 완전 제거 -> 전체 우드 데크 자유 배치 격자만 깔끔하게 표시
      ctx.save();
      traceDiamond(ctx, 1, 1, N - 2, N - 2);
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = 'rgba(110, 74, 42, 0.42)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();

      // 반투명 아이보리 N×N 마름모 격자 가이드 선 (배치 가능 안쪽 데크 1..N-1 중심)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = 0.8;
      for (let i = 1; i < N; i++) {
        const a = gridToIso(i, 1);
        const b = gridToIso(i, N - 1);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        const c = gridToIso(1, i);
        const d = gridToIso(N - 1, i);
        ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.stroke();
      }

      // 2) 붙어 있는 가구·건물의 바닥 경계가 한눈에 구분되도록 모든 배치 물건 바닥 테두리 표시
      const st = State.get();
      st.placedFurniture.forEach((pf) => {
        const def = FURNITURE_MAP[pf.itemId];
        const sr = (def && def.spanR) || 1;
        const sc = (def && def.spanC) || 1;
        const isSelected = this.movingFurnUid === pf.uid;
        traceDiamond(ctx, pf.r, pf.c, sr, sc);
        ctx.fillStyle = isSelected ? 'rgba(255, 212, 59, 0.48)' : 'rgba(255, 250, 235, 0.22)';
        ctx.fill();
        ctx.strokeStyle = isSelected ? '#D97706' : 'rgba(92, 61, 40, 0.48)';
        ctx.lineWidth = isSelected ? 2.8 : 1.25;
        ctx.stroke();
      });

      // 이동 가능한 완공 본채 건물 테두리 가이드 표시
      ['main'].forEach((key) => {
        const fp = State.getBuildingFootprint(key);
        if (!fp || bStage < fp.reqStage) return;
        const isSelected = this.movingBuildingKey === key;
        traceDiamond(ctx, fp.r, fp.c, fp.spanR, fp.spanC);
        ctx.fillStyle = isSelected ? 'rgba(255, 212, 59, 0.45)' : 'rgba(255, 232, 130, 0.18)';
        ctx.fill();
        ctx.save();
        if (!isSelected) ctx.setLineDash([5, 4]);
        ctx.strokeStyle = isSelected ? '#D97706' : 'rgba(160, 102, 18, 0.68)';
        ctx.lineWidth = isSelected ? 3.0 : 1.6;
        ctx.stroke();
        ctx.restore();
      });

      // 3) 현재 이동/신규 배치 후보 칸(previewCell 또는 hoverCell) 마름모 하이라이트
      const activeCell =
        (this.pendingBuyItemId || (this.objectDrag && this.objectDrag.moved)) && this.previewCell
          ? this.previewCell
          : this.hoverCell;
      if (activeCell) {
        const { r, c } = activeCell;
        let valid = true;
        let spanR = 1;
        let spanC = 1;
        const sel = this.getActiveDecorateSelection();
        if (sel) {
          spanR = sel.spanR;
          spanC = sel.spanC;
          valid = this.canPlaceActiveAt(r, c, sel).ok;
        } else {
          const z = State.getZoneAt(r, c);
          valid = Boolean(z);
        }

        traceDiamond(ctx, r, c, spanR, spanC);
        ctx.fillStyle = valid ? 'rgba(105, 219, 124, 0.58)' : 'rgba(255, 135, 162, 0.58)';
        ctx.fill();
        ctx.strokeStyle = valid ? '#2B8A3E' : '#C92A2A';
        ctx.lineWidth = 2.6;
        ctx.stroke();
      }
    },

    // '쿵!' 스케일 바운스 변형 계산
    getBuildBounceTransform(ts) {
      if (!this.buildBounceStart) return { dy: 0, sx: 1, sy: 1 };
      const t = (ts - this.buildBounceStart) / 650;
      if (t >= 1) {
        this.buildBounceStart = 0;
        return { dy: 0, sx: 1, sy: 1 };
      }
      if (t < 0.32) {
        const p = t / 0.32;
        return { dy: -68 * (1 - p * p), sx: 0.94 + 0.06 * p, sy: 1.08 - 0.08 * p };
      }
      const bt = (t - 0.32) / 0.68;
      const squash = Math.sin(bt * Math.PI * 2) * 0.12 * (1 - bt);
      return { dy: 0, sx: 1 + squash, sy: 1 - squash };
    },

    // Stage 0: 건축 전 아기자기한 야외 핸드드립 미니 부스 (뒤쪽 기둥 + 나무 백보드)
    drawStage0BoothBack(ctx, br, bc, sr, sc, ts) {
      const pBL = gridToIso(br, bc + 0.15);
      const pBR = gridToIso(br, bc + sc - 0.15);
      const roofH = 74;

      ctx.save();
      // 부스 바닥 발판 그림자
      traceDiamond(ctx, br - 0.25, bc - 0.2, sr + 0.65, sc + 0.45);
      ctx.fillStyle = 'rgba(74, 49, 35, 0.12)';
      ctx.fill();

      // 뒤쪽 좌/우 원목 기둥 2개
      const drawPost = (p) => {
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 6.2;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - roofH); ctx.stroke();
        ctx.strokeStyle = '#9C6639';
        ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - roofH); ctx.stroke();
      };
      drawPost(pBL);
      drawPost(pBR);

      // 뒤쪽 감성 우드 선반 횡목 & 매달린 작은 원두 장식
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(pBL.x, pBL.y - 54); ctx.lineTo(pBR.x, pBR.y - 54); ctx.stroke();
      ctx.strokeStyle = '#D99E62';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(pBL.x, pBL.y - 54); ctx.lineTo(pBR.x, pBR.y - 54); ctx.stroke();

      // 미니 전구 3개 반짝임
      const glow = 0.78 + Math.sin(ts * 0.006) * 0.22;
      for (let i = 1; i <= 3; i++) {
        const t = i / 4;
        const gx = pBL.x + (pBR.x - pBL.x) * t;
        const gy = pBL.y - 52 + (pBR.y - pBL.y) * t + 4;
        ctx.fillStyle = `rgba(255, 240, 148, ${glow})`;
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.arc(gx, gy, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    },

    // Stage 0: 핸드드립 바 카운터 + 구리 주전자·드리퍼·커피 물줄기·김 + 노랑/크림 줄무늬 차양 지붕
    drawStage0BoothFront(ctx, br, bc, sr, sc, ts) {
      const counterH = 22;
      const roofH = 74;

      ctx.save();
      // 1) 앞쪽 원목 핸드드립 바 카운터 본체 (부부 바리스타 허리 높이로 자연스럽게 앞을 감쌈!)
      drawIsoBox(ctx, br + 0.45, bc, sr - 0.35, sc, counterH, {
        top: '#F3C78F',
        left: '#D6995C',
        right: '#BA7E45',
        strokeWidth: 2.2
      });

      // 카운터 전면 원목 세로 패널 & 크림 간판 패치 ("HAND DRIP")
      const fL = gridToIso(br + 0.45 + (sr - 0.35), bc);
      const fR = gridToIso(br + 0.45 + (sr - 0.35), bc + sc);
      ctx.strokeStyle = 'rgba(74, 49, 35, 0.28)';
      ctx.lineWidth = 1.2;
      for (let i = 1; i < 6; i++) {
        const t = i / 6;
        const px = fL.x + (fR.x - fL.x) * t;
        const py = fL.y + (fR.y - fL.y) * t;
        ctx.beginPath(); ctx.moveTo(px, py - counterH + 2); ctx.lineTo(px, py - 2); ctx.stroke();
      }
      const midF = { x: (fL.x + fR.x) / 2, y: (fL.y + fR.y) / 2 - counterH * 0.5 };
      ctx.save();
      ctx.translate(midF.x, midF.y);
      ctx.fillStyle = '#FFFDF7';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.roundRect(-27, -7.5, 54, 15, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = OUTLINE;
      ctx.font = '900 8.5px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('☕ 핸드드립', 0, 3);
      ctx.restore();

      // 2) 카운터 상판 위 핸드드립 기구 & 실시간 드립 연출!
      // (a) 좌측: V60 드리퍼 + 유리 서버 + 기울여 붓는 구리 드립포트 + 떨어지는 커피 물줄기 + 김
      const dripPt = gridToIso(br + 0.9, bc + 1.15);
      const dx = dripPt.x;
      const dy = dripPt.y - counterH;
      const pourSway = Math.sin(ts * 0.0055) * 2.2;
      const steamP = (ts * 0.0032) % 1;

      // 유리 서버 & 진한 커피 액체
      ctx.fillStyle = '#E8F6FA';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(dx - 6.5, dy - 10, 13, 10, 3.5);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#6B3E24';
      ctx.beginPath();
      ctx.roundRect(dx - 5, dy - 5.5, 10, 4.8, 2);
      ctx.fill();

      // 드리퍼 (V60 흰색 세라믹 깔때기)
      ctx.fillStyle = '#FFFDF7';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(dx - 7, dy - 18);
      ctx.lineTo(dx + 7, dy - 18);
      ctx.lineTo(dx + 2.5, dy - 10);
      ctx.lineTo(dx - 2.5, dy - 10);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      // 드리퍼 안으로 천천히 떨어지는 따뜻한 물줄기(반짝임)
      ctx.strokeStyle = '#FFF7D6';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(dx - 4 + pourSway * 0.5, dy - 26);
      ctx.quadraticCurveTo(dx - 1, dy - 22, dx + pourSway * 0.3, dy - 17);
      ctx.stroke();

      // 기울여 커피를 내리는 구리 드립 주전자 (Gooseneck Kettle)
      ctx.save();
      ctx.translate(dx - 14 + pourSway * 0.4, dy - 27);
      ctx.rotate(0.32 + Math.sin(ts * 0.0055) * 0.08);
      ctx.fillStyle = '#C97A40';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-6, -5, 11, 10, 3);
      ctx.fill(); ctx.stroke();
      // 주전자 주둥이
      ctx.beginPath();
      ctx.moveTo(5, 1);
      ctx.quadraticCurveTo(10, -1, 11, -4);
      ctx.stroke();
      ctx.restore();

      // 피어오르는 커피 향기 김(스팀) 2가닥
      ctx.strokeStyle = `rgba(255, 253, 247, ${0.82 * (1 - steamP)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(dx + 1, dy - 20 - steamP * 11);
      ctx.quadraticCurveTo(dx + 4, dy - 24 - steamP * 11, dx + 1, dy - 28 - steamP * 11);
      ctx.stroke();

      // (b) 중앙~우측: 원두 캐니스터(갈색 원두통) + 크림 머그컵 2개 + 미니 화분
      const cupPt = gridToIso(br + 0.9, bc + 2.55);
      const cx = cupPt.x;
      const cy = cupPt.y - counterH;
      // 원두통
      ctx.fillStyle = '#7A4928';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.roundRect(cx - 12, cy - 12, 8.5, 11, 2.5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFD43B';
      ctx.fillRect(cx - 10.5, cy - 8, 5.5, 4);
      // 머그컵 2개
      const drawMug = (mx, my, col) => {
        ctx.fillStyle = col;
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.roundRect(mx - 3.5, my - 7, 7, 7, 2); ctx.fill(); ctx.stroke();
      };
      drawMug(cx + 1, cy - 1, '#FFFDF7');
      drawMug(cx + 10, cy + 1, '#FFE066');

      // 3) 앞쪽 얇은 원목 기둥 2개 + 머리 위 노랑·크림 줄무늬 차양 지붕 (부부 얼굴을 가리지 않게 높게!)
      const pFL = gridToIso(br + sr, bc + 0.15);
      const pFR = gridToIso(br + sr, bc + sc - 0.15);
      const pBL = gridToIso(br, bc + 0.15);
      const pBR = gridToIso(br, bc + sc - 0.15);

      const drawFrontPost = (p) => {
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.x, p.y - counterH + 2); ctx.lineTo(p.x, p.y - roofH + 8); ctx.stroke();
        ctx.strokeStyle = '#B57A45';
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(p.x, p.y - counterH + 2); ctx.lineTo(p.x, p.y - roofH + 8); ctx.stroke();
      };
      drawFrontPost(pFL);
      drawFrontPost(pFR);

      // 노랑 × 크림 줄무늬 스캘럽 차양 지붕
      const stripes = 6;
      for (let i = 0; i < stripes; i++) {
        const t1 = i / stripes;
        const t2 = (i + 1) / stripes;
        const b1 = { x: pBL.x + (pBR.x - pBL.x) * t1, y: pBL.y - roofH + (pBR.y - pBL.y) * t1 };
        const b2 = { x: pBL.x + (pBR.x - pBL.x) * t2, y: pBL.y - roofH + (pBR.y - pBL.y) * t2 };
        const f1 = { x: pFL.x + (pFR.x - pFL.x) * t1, y: pFL.y - roofH + 10 + (pFR.y - pFL.y) * t1 };
        const f2 = { x: pFL.x + (pFR.x - pFL.x) * t2, y: pFL.y - roofH + 10 + (pFR.y - pFL.y) * t2 };

        ctx.fillStyle = i % 2 === 0 ? '#FFD43B' : '#FFFDF7';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(b1.x, b1.y);
        ctx.lineTo(b2.x, b2.y);
        ctx.lineTo(f2.x, f2.y);
        ctx.quadraticCurveTo((f1.x + f2.x) / 2, (f1.y + f2.y) / 2 + 5.5, f1.x, f1.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // 차양 위 작은 'BREWCOFFEE' 나무 푯말
      const signX = (pBL.x + pBR.x) / 2;
      const signY = (pBL.y + pBR.y) / 2 - roofH - 9;
      ctx.fillStyle = '#FFFDF7';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.roundRect(signX - 38, signY - 9, 76, 18, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = OUTLINE;
      ctx.font = '900 9.5px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BREWCOFFEE', signX, signY + 3.5);
      ctx.restore();
    },

    // Stage 0~2+ 후면 본채 건물 (buildingPositions.main 좌표에 동적 연동!)
    drawRearBuilding(ctx, bStage, ts) {
      if (bStage === 0) return;

      const ma = this.getMainAnchors();
      const bounce = this._previewOverride ? { sx: 1, sy: 1, dy: 0 } : this.getBuildBounceTransform(ts);
      const isMoving = this._previewOverride ? false : this.movingBuildingKey === 'main';
      const anchor = bStage === 1 ? ma.miniAnchor : ma.anchor;

      ctx.save();
      if (isMoving) {
        ctx.shadowColor = '#FFD43B';
        ctx.shadowBlur = 18;
      }
      ctx.translate(anchor.x, anchor.y + bounce.dy + (isMoving ? -6 : 0));
      ctx.scale(bounce.sx, bounce.sy);
      ctx.translate(-anchor.x, -anchor.y);

      const isLit = this.isDeckLightsOn();
      const sfMastered = this._previewOverride
        ? Boolean(this._previewOverride.secondFloorMastered)
        : Boolean(State.getSecondFloorBuffs && State.getSecondFloorBuffs().isMaster);

      // 하이브리드 1순위: Stage 1 미니 컨테이너 PNG / Stage 2+ 옐로우 메인 컨테이너 PNG (+ Stage 6 복층 루프탑 확장!)
      if (bStage === 1) {
        const miniSprite = SpriteLoader.get(ASSET_PATHS.buildings.stage1Mini);
        if (miniSprite) {
          const w = 178;
          const h = Math.round((miniSprite.height / miniSprite.width) * w);
          ctx.drawImage(miniSprite, Math.round(anchor.x - w * 0.5), Math.round(anchor.y - h * 0.84), w, h);
          ctx.restore();
          return;
        }
      } else if (bStage >= 2) {
        const yellowSprite = SpriteLoader.get(ASSET_PATHS.buildings.stage2Yellow);
        if (yellowSprite) {
          const w = 252;
          const h = Math.round((yellowSprite.height / yellowSprite.width) * w);
          ctx.drawImage(yellowSprite, Math.round(anchor.x - w * 0.48), Math.round(anchor.y - h * 0.80), w, h);
          if (bStage >= 6) {
            this.drawSecondFloorRooftopExtension(ctx, anchor, ts, sfMastered, isLit);
          }
          ctx.restore();
          return;
        }
      }

      const offR = ma.fp.r - 1;
      const offC = ma.fp.c - 3;
      if (bStage === 1) {
        // Stage 1: 아담한 소형 크림·옐로우 컨테이너 부스 + 지붕 위 '커피브루' 간판
        const r = 1.3 + offR;
        const c = 3.2 + offC;
        const sr = 2.6;
        const sc = 4.2;
        const H = 66;
        drawIsoBox(ctx, r, c, sr, sc, H, {
          top: '#FFF2BD',
          left: '#FFE17D',
          right: '#F2C64D',
          strokeWidth: 2.3
        });
        // 테이크아웃 주문 창구
        const w1 = gridToIso(r + sr, c + 0.75);
        const w2 = gridToIso(r + sr, c + sc - 0.75);
        ctx.fillStyle = '#3B3D42';
        ctx.beginPath();
        ctx.moveTo(w1.x, w1.y - 46);
        ctx.lineTo(w2.x, w2.y - 46);
        ctx.lineTo(w2.x, w2.y - 16);
        ctx.lineTo(w1.x, w1.y - 16);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        ctx.fillStyle = '#FFF8EB';
        ctx.beginPath();
        ctx.moveTo(w1.x + 3.5, w1.y - 42);
        ctx.lineTo(w2.x - 3.5, w2.y - 42);
        ctx.lineTo(w2.x - 3.5, w2.y - 20);
        ctx.lineTo(w1.x + 3.5, w1.y - 20);
        ctx.closePath();
        ctx.fill();

        // 지붕 위 입체 크림 간판 ('커피브루')
        this.drawRooftopSignboard(ctx, r + sr - 0.2, c + 0.45, c + sc - 0.45, H, 24, '커피브루', 12.5);
      } else {
        // Stage 2+: 참고 일러스트 스타일의 시그니처 옐로우 메인 컨테이너 ('커피브루')
        const r = 0.6 + offR;
        const c = 1.6 + offC;
        const sr = 3.2;
        const sc = 6.6;
        const H = 88;

        drawIsoBox(ctx, r, c, sr, sc, H, {
          top: '#FFE26E',
          left: '#FFD23F',
          right: '#F0B624',
          strokeWidth: 2.5
        });

        // 지붕 컨테이너 리브(물결 주름선)
        ctx.strokeStyle = 'rgba(181, 125, 16, 0.35)';
        ctx.lineWidth = 1.6;
        for (let i = 0.6; i < sc; i += 0.65) {
          const a = gridToIso(r + 0.25, c + i);
          const b = gridToIso(r + sr - 0.25, c + i);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y - H);
          ctx.lineTo(b.x, b.y - H);
          ctx.stroke();
        }

        // 좌측 테이크아웃 창구 (에스프레소 머신 & 컵 보이는 블랙 프레임 창)
        const tw1 = gridToIso(r + sr, c + 0.45);
        const tw2 = gridToIso(r + sr, c + 3.1);
        ctx.fillStyle = '#34363B';
        ctx.beginPath();
        ctx.moveTo(tw1.x, tw1.y - 62);
        ctx.lineTo(tw2.x, tw2.y - 62);
        ctx.lineTo(tw2.x, tw2.y - 20);
        ctx.lineTo(tw1.x, tw1.y - 20);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2;
        ctx.stroke();

        // 창 안쪽 따뜻한 카페 내부 & 커피머신
        ctx.fillStyle = '#F7E7D0';
        ctx.beginPath();
        ctx.moveTo(tw1.x + 4, tw1.y - 57);
        ctx.lineTo(tw2.x - 4, tw2.y - 57);
        ctx.lineTo(tw2.x - 4, tw2.y - 24);
        ctx.lineTo(tw1.x + 4, tw1.y - 24);
        ctx.closePath();
        ctx.fill();
        const mx = (tw1.x + tw2.x) / 2 - 12;
        const my = (tw1.y + tw2.y) / 2 - 44;
        ctx.fillStyle = '#B8B0A6';
        ctx.fillRect(mx, my, 20, 14);
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.3;
        ctx.strokeRect(mx, my, 20, 14);
        // 픽업 우드 선반
        ctx.strokeStyle = '#C98E55';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(tw1.x + 2, tw1.y - 21);
        ctx.lineTo(tw2.x - 2, tw2.y - 21);
        ctx.stroke();

        // 우측 블랙 프레임 슬라이딩 통유리 출입문
        const dw1 = gridToIso(r + sr, c + 3.55);
        const dw2 = gridToIso(r + sr, c + 6.05);
        ctx.fillStyle = '#34363B';
        ctx.beginPath();
        ctx.moveTo(dw1.x, dw1.y - 66);
        ctx.lineTo(dw2.x, dw2.y - 66);
        ctx.lineTo(dw2.x, dw2.y - 2);
        ctx.lineTo(dw1.x, dw1.y - 2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#E8F3F5';
        ctx.beginPath();
        ctx.moveTo(dw1.x + 4, dw1.y - 61);
        ctx.lineTo(dw2.x - 4, dw2.y - 61);
        ctx.lineTo(dw2.x - 4, dw2.y - 5);
        ctx.lineTo(dw1.x + 4, dw1.y - 5);
        ctx.closePath();
        ctx.fill();
        const dm = gridToIso(r + sr, c + 4.8);
        ctx.strokeStyle = '#34363B';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(dm.x, dm.y - 62);
        ctx.lineTo(dm.x, dm.y - 3);
        ctx.stroke();

        // 차콜 어닝(차양막)
        const aw1 = gridToIso(r + sr, c + 0.1);
        const aw2 = gridToIso(r + sr, c + 6.4);
        ctx.fillStyle = '#3D3E44';
        ctx.beginPath();
        ctx.moveTo(aw1.x - 6, aw1.y - 72);
        ctx.lineTo(aw2.x + 4, aw2.y - 72);
        ctx.lineTo(aw2.x - 4, aw2.y - 61);
        ctx.lineTo(aw1.x - 14, aw1.y - 61);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        if (bStage >= 6) {
          this.drawSecondFloorRooftopExtension(ctx, anchor, ts, sfMastered, isLit);
        }
        // 상단 입체 크림 간판 ('커피브루') — 항상 전면 최상단에 선명하게 노출
        this.drawRooftopSignboard(ctx, r + sr - 0.25, c + 0.75, c + sc - 0.75, H, 28, '커피브루', 15);
      }

      ctx.restore();
    },

    // 7단계(stage >= 6) 본채 복층 변신: 2층 옐로우&블랙 컨테이너 라운지 + 우드 루프탑 테라스(유리/철제 난간·파라솔·알전구·손님) + 외부 철제 계단
    drawSecondFloorRooftopExtension(ctx, anchor, ts, isMastered = false, isLit = true) {
      const ax = anchor.x;
      const ay = anchor.y;
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // 1층 지붕 뒤편 평면 2:1 아이소메트릭 보간 헬퍼:
      // 전면 'BREWCOFFEE Lab' 간판(상단선 ax-27,ay-148 -> ax+36,ay-117)을 단 1px도 가리지 않도록
      // 1층 지붕 뒤쪽 절반(ax-8,ay-146 -> ax+68,ay-128)에 정밀 안착!
      const roofPt = (u, v, hUp = 0) => {
        const x = ax - 8 + u * 56 + v * 20;
        const y = ay - 146 + u * 28 - v * 10 - hUp;
        return { x, y };
      };

      // --- [1] 우측 절반(u = 0.52..1.02) 개방형 2층 우드 루프탑 테라스 바닥 데크 ---
      const td00 = roofPt(0.50, 0.02, 2);
      const td10 = roofPt(1.02, 0.02, 2);
      const td11 = roofPt(1.02, 0.98, 2);
      const td01 = roofPt(0.50, 0.98, 2);

      ctx.fillStyle = '#DCA165';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(td00.x, td00.y);
      ctx.lineTo(td10.x, td10.y);
      ctx.lineTo(td11.x, td11.y);
      ctx.lineTo(td01.x, td01.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 우드 테라스 결 플랭크 라인
      ctx.strokeStyle = 'rgba(110, 65, 32, 0.34)';
      ctx.lineWidth = 1.1;
      for (let s = 0.60; s < 0.98; s += 0.12) {
        const pA = roofPt(s, 0.05, 2);
        const pB = roofPt(s, 0.95, 2);
        ctx.beginPath();
        ctx.moveTo(pA.x, pA.y);
        ctx.lineTo(pB.x, pB.y);
        ctx.stroke();
      }

      // --- [2] 우측 외벽을 따라 내려오는 외부 매트블랙 철제 계단 ---
      const stTopA = roofPt(1.01, 0.36, 2);
      const stTopB = roofPt(1.01, 0.64, 2);
      const stBotA = { x: stTopA.x + 16, y: stTopA.y + 42 };
      const stBotB = { x: stTopB.x + 16, y: stTopB.y + 42 };

      // 철제 스트링어 프레임
      ctx.fillStyle = '#33363E';
      ctx.strokeStyle = '#1F2127';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(stTopA.x, stTopA.y);
      ctx.lineTo(stTopB.x, stTopB.y);
      ctx.lineTo(stBotB.x, stBotB.y);
      ctx.lineTo(stBotA.x, stBotA.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 계단 디딤판 6단 (우드+철제)
      for (let i = 1; i <= 6; i++) {
        const f = i / 7;
        const lx = stTopA.x + (stBotA.x - stTopA.x) * f;
        const ly = stTopA.y + (stBotA.y - stTopA.y) * f;
        const rx = stTopB.x + (stBotB.x - stTopB.x) * f;
        const ry = stTopB.y + (stBotB.y - stTopB.y) * f;
        ctx.strokeStyle = '#E0A96D';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(lx + 1, ly);
        ctx.lineTo(rx - 1, ry);
        ctx.stroke();
      }

      // 외부 계단 안전 난간 핸드레일
      ctx.strokeStyle = '#262930';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(stTopA.x, stTopA.y - 12);
      ctx.lineTo(stBotA.x, stBotA.y - 12);
      ctx.moveTo(stTopA.x, stTopA.y);
      ctx.lineTo(stTopA.x, stTopA.y - 12);
      ctx.moveTo((stTopA.x + stBotA.x) * 0.5, (stTopA.y + stBotA.y) * 0.5);
      ctx.lineTo((stTopA.x + stBotA.x) * 0.5, (stTopA.y + stBotA.y) * 0.5 - 12);
      ctx.moveTo(stBotA.x, stBotA.y);
      ctx.lineTo(stBotA.x, stBotA.y - 12);
      ctx.stroke();

      // --- [3] 좌측 절반(u = 0.00..0.54) 2층 시그니처 옐로우 & 매트블랙 복층 컨테이너 동 ---
      const H2 = 34;
      const bFL = roofPt(0.00, 0.04, 2);
      const bFR = roofPt(0.54, 0.04, 2);
      const bBR = roofPt(0.54, 0.96, 2);
      const bBL = roofPt(0.00, 0.96, 2);
      const tFL = roofPt(0.00, 0.04, 2 + H2);
      const tFR = roofPt(0.54, 0.04, 2 + H2);
      const tBR = roofPt(0.54, 0.96, 2 + H2);
      const tBL = roofPt(0.00, 0.96, 2 + H2);

      // 2층 우하 옆면 (테라스 쪽 폴딩도어 출입면 — 차콜 블랙 & 통유리)
      ctx.fillStyle = '#2F323B';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(bFR.x, bFR.y);
      ctx.lineTo(bBR.x, bBR.y);
      ctx.lineTo(tBR.x, tBR.y);
      ctx.lineTo(tFR.x, tFR.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 테라스 방향 통유리 출입창 (안쪽 따뜻한 라운지 불빛)
      const sdA = roofPt(0.54, 0.18, 5);
      const sdB = roofPt(0.54, 0.82, 5);
      const sdAT = roofPt(0.54, 0.18, H2 - 5);
      const sdBT = roofPt(0.54, 0.82, H2 - 5);
      ctx.fillStyle = '#FFECC2';
      ctx.beginPath();
      ctx.moveTo(sdA.x, sdA.y);
      ctx.lineTo(sdB.x, sdB.y);
      ctx.lineTo(sdBT.x, sdBT.y);
      ctx.lineTo(sdAT.x, sdAT.y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#23262E';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // 2층 좌하 정면 (시그니처 옐로우 프레임 + 블랙 파노라마 폴딩 통창)
      ctx.fillStyle = '#FFD23F';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(bFL.x, bFL.y);
      ctx.lineTo(bFR.x, bFR.y);
      ctx.lineTo(tFR.x, tFR.y);
      ctx.lineTo(tFL.x, tFL.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 정면 파노라마 폴딩도어 통창 프레임
      const fwA = roofPt(0.06, 0.04, 8);
      const fwB = roofPt(0.48, 0.04, 8);
      const fwAT = roofPt(0.06, 0.04, H2 - 6);
      const fwBT = roofPt(0.48, 0.04, H2 - 6);
      ctx.fillStyle = '#2A2D35';
      ctx.beginPath();
      ctx.moveTo(fwA.x, fwA.y);
      ctx.lineTo(fwB.x, fwB.y);
      ctx.lineTo(fwBT.x, fwBT.y);
      ctx.lineTo(fwAT.x, fwAT.y);
      ctx.closePath();
      ctx.fill();

      // 통창 내부 따뜻한 황금빛 라운지 & 골드 사이폰·펜던트 실루엣
      ctx.fillStyle = '#FFF3CF';
      ctx.beginPath();
      ctx.moveTo(fwA.x + 2.5, fwA.y - 2);
      ctx.lineTo(fwB.x - 2.5, fwB.y - 2);
      ctx.lineTo(fwBT.x - 2.5, fwBT.y + 2.5);
      ctx.lineTo(fwAT.x + 2.5, fwAT.y + 2.5);
      ctx.closePath();
      ctx.fill();

      // 폴딩도어 3분할 세로 창살
      ctx.strokeStyle = '#2A2D35';
      ctx.lineWidth = 1.7;
      [0.20, 0.34].forEach((uMid) => {
        const mBot = roofPt(uMid, 0.04, 8);
        const mTop = roofPt(uMid, 0.04, H2 - 6);
        ctx.beginPath();
        ctx.moveTo(mBot.x, mBot.y);
        ctx.lineTo(mTop.x, mTop.y);
        ctx.stroke();
      });

      // 2층 지붕 윗면 (옐로우 컨테이너 골강판 지붕)
      ctx.fillStyle = '#FFE474';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(tFL.x, tFL.y);
      ctx.lineTo(tFR.x, tFR.y);
      ctx.lineTo(tBR.x, tBR.y);
      ctx.lineTo(tBL.x, tBL.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(181, 125, 16, 0.36)';
      ctx.lineWidth = 1.3;
      for (let uRib = 0.09; uRib < 0.50; uRib += 0.10) {
        const r1 = roofPt(uRib, 0.14, 2 + H2);
        const r2 = roofPt(uRib, 0.88, 2 + H2);
        ctx.beginPath();
        ctx.moveTo(r1.x, r1.y);
        ctx.lineTo(r2.x, r2.y);
        ctx.stroke();
      }

      // 2층 옥상 마이산 뷰 루프탑 사인보드 ('☕ ROOFTOP 2F')
      const sb1 = roofPt(0.04, 0.10, 2 + H2);
      const sb2 = roofPt(0.50, 0.10, 2 + H2);
      const signH = 16;
      ctx.fillStyle = '#2D3038';
      ctx.strokeStyle = '#FFD43B';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(sb1.x, sb1.y - signH);
      ctx.lineTo(sb2.x, sb2.y - signH);
      ctx.lineTo(sb2.x, sb2.y);
      ctx.lineTo(sb1.x, sb1.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const signAng = Math.atan2(sb2.y - sb1.y, sb2.x - sb1.x);
      ctx.save();
      ctx.translate((sb1.x + sb2.x) * 0.5, (sb1.y + sb2.y) * 0.5 - signH * 0.5 + 0.5);
      ctx.rotate(signAng);
      ctx.fillStyle = '#FFE57F';
      ctx.font = '900 7.2px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ROOFTOP 2F', 0, 0, 27);
      ctx.restore();

      // --- [4] 2층 루프탑 테라스 위 파라솔 테이블 & 휴식 손님 연출 ---
      const seatPt = roofPt(0.76, 0.52, 2);
      // 원형 우드 테이블
      ctx.fillStyle = '#8C5830';
      ctx.fillRect(seatPt.x - 1.5, seatPt.y - 10, 3, 9);
      ctx.fillStyle = '#FFF5DC';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(seatPt.x, seatPt.y - 10, 10, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 루프탑 치비 손님 (마이산 풍경 감상하며 커피 한 잔)
      const guestBob = Math.sin(ts * 0.0038) * 1.0;
      const gx = seatPt.x - 10;
      const gy = seatPt.y - 6 + guestBob;
      ctx.fillStyle = '#F699A8';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(gx - 4.5, gy - 11, 9, 10, 3.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFE2C8';
      ctx.beginPath();
      ctx.arc(gx, gy - 16, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#5A3B2C';
      ctx.beginPath();
      ctx.arc(gx, gy - 17.5, 5.6, Math.PI, Math.PI * 2);
      ctx.fill();

      // 크림·옐로우 루프탑 파라솔
      ctx.strokeStyle = '#5C3D24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(seatPt.x + 2, seatPt.y - 10);
      ctx.lineTo(seatPt.x + 2, seatPt.y - 33);
      ctx.stroke();

      ctx.fillStyle = '#FFF8E1';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(seatPt.x + 2, seatPt.y - 38);
      ctx.quadraticCurveTo(seatPt.x + 19, seatPt.y - 33, seatPt.x + 20, seatPt.y - 25);
      ctx.quadraticCurveTo(seatPt.x + 2, seatPt.y - 22, seatPt.x - 16, seatPt.y - 25);
      ctx.quadraticCurveTo(seatPt.x - 15, seatPt.y - 33, seatPt.x + 2, seatPt.y - 38);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFD43B';
      ctx.beginPath();
      ctx.arc(seatPt.x + 2, seatPt.y - 38, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // --- [5] 2층 테라스 유리 & 매트블랙 철제 안전 난간 (전면 + 우측면) ---
      const railH = 14;
      const rP0 = roofPt(0.54, 0.04, 2);
      const rP1 = roofPt(1.01, 0.04, 2);
      const rP2 = roofPt(1.01, 0.38, 2);
      const rP3 = roofPt(1.01, 0.96, 2);

      // 강화유리 패널 (전면 & 우측면)
      ctx.fillStyle = isMastered ? 'rgba(255, 244, 190, 0.42)' : 'rgba(202, 239, 250, 0.44)';
      ctx.beginPath();
      ctx.moveTo(rP0.x, rP0.y);
      ctx.lineTo(rP1.x, rP1.y);
      ctx.lineTo(rP1.x, rP1.y - railH);
      ctx.lineTo(rP0.x, rP0.y - railH);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(rP1.x, rP1.y);
      ctx.lineTo(rP2.x, rP2.y);
      ctx.lineTo(rP2.x, rP2.y - railH);
      ctx.lineTo(rP1.x, rP1.y - railH);
      ctx.closePath();
      ctx.fill();

      // 상단 난간 바 & 철제 기둥
      ctx.strokeStyle = isMastered ? '#D98A00' : '#2C2F37';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(rP0.x, rP0.y - railH);
      ctx.lineTo(rP1.x, rP1.y - railH);
      ctx.lineTo(rP2.x, rP2.y - railH);
      ctx.moveTo(roofPt(1.01, 0.66, 2).x, roofPt(1.01, 0.66, 2).y - railH);
      ctx.lineTo(rP3.x, rP3.y - railH);
      ctx.stroke();

      [rP0, roofPt(0.77, 0.04, 2), rP1, rP2, rP3].forEach((pt) => {
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x, pt.y - railH - 2);
        ctx.stroke();
      });

      // --- [6] 2층 처마 ↔ 테라스 난간 기둥을 잇는 따뜻한 스트링 알전구 ---
      const slStart = roofPt(0.54, 0.08, H2 - 2);
      const slEnd = { x: rP1.x, y: rP1.y - railH - 12 };
      ctx.strokeStyle = '#3B281B';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(slStart.x, slStart.y);
      ctx.quadraticCurveTo((slStart.x + slEnd.x) * 0.5, (slStart.y + slEnd.y) * 0.5 + 9, slEnd.x, slEnd.y);
      ctx.stroke();
      // 코너 폴대
      ctx.beginPath();
      ctx.moveTo(rP1.x, rP1.y - railH);
      ctx.lineTo(slEnd.x, slEnd.y);
      ctx.stroke();

      for (let b = 1; b <= 5; b++) {
        const bt = b / 6;
        const mx = (slStart.x + slEnd.x) * 0.5;
        const my = (slStart.y + slEnd.y) * 0.5 + 9;
        const bx = (1 - bt) * (1 - bt) * slStart.x + 2 * (1 - bt) * bt * mx + bt * bt * slEnd.x;
        const by = (1 - bt) * (1 - bt) * slStart.y + 2 * (1 - bt) * bt * my + bt * bt * slEnd.y + 2;
        if (isLit) {
          const glowA = 0.55 + 0.35 * Math.sin(ts * 0.005 + b);
          ctx.fillStyle = `rgba(255, 232, 132, ${glowA.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(bx, by, 5.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = isLit ? '#FFF9DB' : '#D9D2C5';
        ctx.beginPath();
        ctx.arc(bx, by, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // --- [7] 👑 2층 루프탑 15레벨 마스터 완공 시 테라스 난간 은은한 황금 반짝임 연출! ---
      if (isMastered) {
        for (let k = 0; k < 5; k++) {
          const uPos = 0.58 + k * 0.105;
          const baseP = roofPt(uPos, 0.04, 2 + railH);
          const ph = ((ts * 0.0012 + k * 0.21) % 1);
          const alpha = Math.sin(ph * Math.PI);
          const sy = baseP.y - ph * 10;
          const sz = 2.6 + alpha * 2.2;
          ctx.fillStyle = `rgba(255, 226, 92, ${(0.88 * alpha).toFixed(2)})`;
          ctx.beginPath();
          ctx.moveTo(baseP.x, sy - sz);
          ctx.lineTo(baseP.x + sz * 0.35, sy - sz * 0.35);
          ctx.lineTo(baseP.x + sz, sy);
          ctx.lineTo(baseP.x + sz * 0.35, sy + sz * 0.35);
          ctx.lineTo(baseP.x, sy + sz);
          ctx.lineTo(baseP.x - sz * 0.35, sy + sz * 0.35);
          ctx.lineTo(baseP.x - sz, sy);
          ctx.lineTo(baseP.x - sz * 0.35, sy - sz * 0.35);
          ctx.closePath();
          ctx.fill();
        }
      }

      ctx.restore();
    },

    // 컨테이너 지붕 위에 얹히는 입체 아이소메트릭 크림 간판 헬퍼
    drawRooftopSignboard(ctx, rFront, cStart, cEnd, roofHeight, signH, label, fontSize) {
      const thickness = 0.26;
      const b1 = gridToIso(rFront, cStart);
      const b2 = gridToIso(rFront, cEnd);
      const t1 = gridToIso(rFront - thickness, cStart);
      const t2 = gridToIso(rFront - thickness, cEnd);

      // 간판 윗면 (두께)
      ctx.fillStyle = '#F5E7C6';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(t1.x, t1.y - roofHeight - signH);
      ctx.lineTo(t2.x, t2.y - roofHeight - signH);
      ctx.lineTo(b2.x, b2.y - roofHeight - signH);
      ctx.lineTo(b1.x, b1.y - roofHeight - signH);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 간판 우측 옆면 (두께)
      ctx.fillStyle = '#DEC9A0';
      ctx.beginPath();
      ctx.moveTo(b2.x, b2.y - roofHeight - signH);
      ctx.lineTo(t2.x, t2.y - roofHeight - signH);
      ctx.lineTo(t2.x, t2.y - roofHeight);
      ctx.lineTo(b2.x, b2.y - roofHeight);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 간판 정면 (크림 배경)
      ctx.fillStyle = '#FFF9E8';
      ctx.beginPath();
      ctx.moveTo(b1.x, b1.y - roofHeight - signH);
      ctx.lineTo(b2.x, b2.y - roofHeight - signH);
      ctx.lineTo(b2.x, b2.y - roofHeight);
      ctx.lineTo(b1.x, b1.y - roofHeight);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 아이소메트릭 각도에 정확히 맞춘 중앙 텍스트
      const angle = Math.atan2(b2.y - b1.y, b2.x - b1.x);
      ctx.save();
      ctx.translate((b1.x + b2.x) / 2, (b1.y + b2.y) / 2 - roofHeight - signH / 2 + 1);
      ctx.rotate(angle);
      ctx.fillStyle = OUTLINE;
      ctx.font = `900 ${fontSize}px "Noto Sans KR", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 0);
      ctx.restore();
    },

    // Stage 4: 실제 사진 좌측 철제 난간 안쪽 [브루커피연구소 7-9] 블랙 통유리 독채 (자유 이동 연동!)
    drawLeftBlackCabin(ctx, ts) {
      const la = this.getLeftCabinAnchors();
      const bounce = this.getBuildBounceTransform(ts);
      const isMoving = this.movingBuildingKey === 'leftCabin';
      const anchor = la.anchor;

      ctx.save();
      if (isMoving) {
        ctx.shadowColor = '#FFD43B';
        ctx.shadowBlur = 18;
      }
      ctx.translate(anchor.x, anchor.y + bounce.dy + (isMoving ? -6 : 0));
      ctx.scale(bounce.sx, bounce.sy);
      ctx.translate(-anchor.x, -anchor.y);

      const r = la.drawR;
      const c = la.drawC;
      const sr = 4.6;
      const sc = 3.2;
      const H = 72;

      // 둥근 감성의 매트 차콜/블랙 좌측 독채 본체
      drawIsoBox(ctx, r, c, sr, sc, H, {
        top: '#52565E',
        left: '#43474F',
        right: '#35383F',
        strokeWidth: 2.4
      });

      // --- 1. 전면 좌하 벽(철제 난간 쪽): 따뜻한 내부가 비치는 가로 창문 ---
      const fw1 = gridToIso(r + sr, c + 0.42);
      const fw2 = gridToIso(r + sr, c + sc - 0.42);
      ctx.fillStyle = '#2B2E35';
      ctx.beginPath();
      ctx.moveTo(fw1.x, fw1.y - 54);
      ctx.lineTo(fw2.x, fw2.y - 54);
      ctx.lineTo(fw2.x, fw2.y - 30);
      ctx.lineTo(fw1.x, fw1.y - 30);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // 전면 창 안쪽 따뜻한 실내 불빛 + 미니 테이블/펜던트 조명
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(fw1.x + 3, fw1.y - 51);
      ctx.lineTo(fw2.x - 3, fw2.y - 51);
      ctx.lineTo(fw2.x - 3, fw2.y - 33);
      ctx.lineTo(fw1.x + 3, fw1.y - 33);
      ctx.closePath();
      ctx.clip();

      const frontGlow = ctx.createLinearGradient(fw1.x, fw1.y - 52, fw2.x, fw2.y - 32);
      frontGlow.addColorStop(0, '#FFF1CE');
      frontGlow.addColorStop(1, '#E6BA86');
      ctx.fillStyle = frontGlow;
      ctx.fillRect(fw1.x, fw1.y - 55, fw2.x - fw1.x + 10, 46);

      // 창 안쪽 작은 펜던트 조명 2개 & 테이블 상판 실루엣
      const fMidX = (fw1.x + fw2.x) / 2;
      const fMidY = (fw1.y + fw2.y) / 2;
      ctx.fillStyle = '#FFF9D6';
      ctx.beginPath();
      ctx.arc(fMidX - 11, fMidY - 46, 3, 0, Math.PI * 2);
      ctx.arc(fMidX + 11, fMidY - 40, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#B87C46';
      ctx.fillRect(fMidX - 18, fMidY - 37, 14, 7);
      ctx.fillRect(fMidX + 4, fMidY - 31, 14, 7);
      // 유리 반사 하이라이트
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath();
      ctx.moveTo(fw1.x + 6, fw1.y - 51);
      ctx.lineTo(fw1.x + 18, fw1.y - 45);
      ctx.lineTo(fw1.x + 12, fw1.y - 31);
      ctx.lineTo(fw1.x + 2, fw1.y - 35);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 실제 사진 속 흰색 '브루커피연구소' 현판 (여백 넉넉하게) + 파란 '7-9' 주소판
      const sg1 = gridToIso(r + sr, c + 0.36);
      const sg2 = gridToIso(r + sr, c + sc - 0.56);
      ctx.fillStyle = '#FFFDF7';
      ctx.beginPath();
      ctx.moveTo(sg1.x, sg1.y - 25);
      ctx.lineTo(sg2.x, sg2.y - 25);
      ctx.lineTo(sg2.x, sg2.y - 11);
      ctx.lineTo(sg1.x, sg1.y - 11);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const sAng = Math.atan2(sg2.y - sg1.y, sg2.x - sg1.x);
      ctx.save();
      ctx.translate((sg1.x + sg2.x) / 2, (sg1.y + sg2.y) / 2 - 17.5);
      ctx.rotate(sAng);
      ctx.fillStyle = '#2B2522';
      ctx.font = '900 7.2px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('브루커피연구소', 0, 0);
      ctx.restore();

      // 파란 7-9 도로명 주소판
      const addrPt = gridToIso(r + sr, c + sc - 0.3);
      ctx.fillStyle = '#2A59A8';
      ctx.fillRect(addrPt.x - 6, addrPt.y - 13, 12, 9);
      ctx.fillStyle = '#FFF';
      ctx.font = 'bold 6px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('7-9', addrPt.x, addrPt.y - 6.5);
      ctx.textAlign = 'left';

      // --- 2. 우하 벽면(중앙 마당을 마주보는 면): 내부 테이블이 훤히 보이는 대형 통유리창! ---
      const rd1 = gridToIso(r + sr - 0.35, c + sc);
      const rd2 = gridToIso(r + 0.4, c + sc);

      // 블랙 외곽 창틀
      ctx.fillStyle = '#2A2D33';
      ctx.beginPath();
      ctx.moveTo(rd1.x, rd1.y - 62);
      ctx.lineTo(rd2.x, rd2.y - 62);
      ctx.lineTo(rd2.x, rd2.y - 3);
      ctx.lineTo(rd1.x, rd1.y - 3);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2;
      ctx.stroke();

      // 통유리 안쪽 실내 공간 클리핑 & 따뜻한 인테리어·테이블 2세트 그리기
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(rd1.x + 4, rd1.y - 58);
      ctx.lineTo(rd2.x - 4, rd2.y - 58);
      ctx.lineTo(rd2.x - 4, rd2.y - 6);
      ctx.lineTo(rd1.x + 4, rd1.y - 6);
      ctx.closePath();
      ctx.clip();

      // 실내 따뜻한 크림 벽면 & 밝은 오크 바닥
      const inGrad = ctx.createLinearGradient(rd1.x, rd1.y - 60, rd2.x, rd1.y);
      inGrad.addColorStop(0, '#FFF4DC');
      inGrad.addColorStop(0.55, '#F5DEC0');
      inGrad.addColorStop(1, '#DFB686');
      ctx.fillStyle = inGrad;
      ctx.fillRect(rd1.x, rd2.y - 64, rd2.x - rd1.x + 6, (rd1.y - rd2.y) + 64);

      // 실내 바닥 라인 (원목 마루 느낌)
      const fl1 = gridToIso(r + sr - 0.35, c + sc);
      const fl2 = gridToIso(r + 0.4, c + sc);
      ctx.fillStyle = '#D9A773';
      ctx.beginPath();
      ctx.moveTo(fl1.x, fl1.y - 18);
      ctx.lineTo(fl2.x, fl2.y - 18);
      ctx.lineTo(fl2.x, fl2.y - 3);
      ctx.lineTo(fl1.x, fl1.y - 3);
      ctx.closePath();
      ctx.fill();

      // 실내 테이블 + 의자 2세트 & 천장 펜던트 조명 2개
      const drawIndoorTableSet = (tFrac) => {
        const tx = rd1.x + (rd2.x - rd1.x) * tFrac;
        const ty = rd1.y + (rd2.y - rd1.y) * tFrac;

        // 천장 펜던트 조명
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(tx, ty - 58);
        ctx.lineTo(tx, ty - 46);
        ctx.stroke();
        ctx.fillStyle = '#FFE484';
        ctx.beginPath();
        ctx.arc(tx, ty - 44, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 의자 좌/우
        ctx.fillStyle = '#EAD2B5';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.roundRect(tx - 15, ty - 24, 7, 12, 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.roundRect(tx + 8, ty - 26, 7, 12, 2); ctx.fill(); ctx.stroke();

        // 원목 테이블 다리 & 상판
        ctx.strokeStyle = '#6B4224';
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(tx, ty - 21); ctx.lineTo(tx, ty - 11); ctx.stroke();
        ctx.fillStyle = '#C9894E';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(tx, ty - 22, 11, 5, -0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 테이블 위 작은 커피잔 2개
        ctx.fillStyle = '#FFFDF7';
        ctx.beginPath();
        ctx.arc(tx - 4, ty - 23, 2.3, 0, Math.PI * 2);
        ctx.arc(tx + 4, ty - 24, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      };

      drawIndoorTableSet(0.3);
      drawIndoorTableSet(0.72);

      // 은은한 통유리 반사광 (대각선 유리 광택)
      ctx.fillStyle = 'rgba(218, 244, 250, 0.22)';
      ctx.beginPath();
      ctx.moveTo(rd1.x + 12, rd1.y - 58);
      ctx.lineTo(rd1.x + 28, rd1.y - 66);
      ctx.lineTo(rd1.x + 18, rd1.y - 6);
      ctx.lineTo(rd1.x + 4, rd1.y - 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 통유리 중앙 블랙 세로 멀리언 프레임 (출입문 + 쇼윈도우 분할)
      const rm = gridToIso(r + sr * 0.5, c + sc);
      ctx.strokeStyle = '#2A2D33';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(rm.x, rm.y - 60);
      ctx.lineTo(rm.x, rm.y - 4);
      ctx.stroke();

      // 출입구 따뜻한 외벽 벽등
      ctx.fillStyle = '#FFE48C';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(rd1.x + 7, rd1.y - 55, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    },

    // Stage 3+: 우측 블랙 통유리 독채 홀 (buildingPositions.hall 좌표에 동적 연동!)
    drawRightBlackHall(ctx, ts) {
      const ha = this.getHallAnchors();
      const bounce = this.getBuildBounceTransform(ts);
      const isMoving = this.movingBuildingKey === 'hall';
      const anchor = ha.anchor;

      ctx.save();
      if (isMoving) {
        ctx.shadowColor = '#FFD43B';
        ctx.shadowBlur = 18;
      }
      ctx.translate(anchor.x, anchor.y + bounce.dy + (isMoving ? -6 : 0));
      ctx.scale(bounce.sx, bounce.sy);
      ctx.translate(-anchor.x, -anchor.y);

      // 하이브리드 1순위: assets/building_stage3_hall.webp
      const hallSprite = SpriteLoader.get(ASSET_PATHS.buildings.stage3Hall);
      if (hallSprite) {
        const w = 192;
        const h = Math.round((hallSprite.height / hallSprite.width) * w);
        ctx.drawImage(hallSprite, Math.round(anchor.x - w * 0.42), Math.round(anchor.y - h * 0.72), w, h);
        ctx.restore();
        return;
      }

      const r = ha.fp.r - 0.8;
      const c = ha.fp.c - 0.2;
      const sr = 5.4;
      const sc = 4.0;
      const H = 76;

      drawIsoBox(ctx, r, c, sr, sc, H, {
        top: '#4A4D55',
        left: '#3B3E45',
        right: '#2C2E34',
        strokeWidth: 2.5
      });

      // 좌하 앞면: 크림 테두리 통유리 출입문 + 양옆 따뜻한 벽등 2개
      const d1 = gridToIso(r + sr, c + 0.45);
      const d2 = gridToIso(r + sr, c + sc - 0.45);
      ctx.fillStyle = '#EFE6D5';
      ctx.beginPath();
      ctx.moveTo(d1.x, d1.y - 64);
      ctx.lineTo(d2.x, d2.y - 64);
      ctx.lineTo(d2.x, d2.y - 2);
      ctx.lineTo(d1.x, d1.y - 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // 따뜻한 실내 유리창 (내부 우드 소파 실루엣)
      ctx.fillStyle = 'rgba(232, 200, 158, 0.85)';
      ctx.beginPath();
      ctx.moveTo(d1.x + 6, d1.y - 54);
      ctx.lineTo(d2.x - 6, d2.y - 54);
      ctx.lineTo(d2.x - 6, d2.y - 4);
      ctx.lineTo(d1.x + 6, d1.y - 4);
      ctx.closePath();
      ctx.fill();
      // 따뜻한 벽등 2개
      ctx.fillStyle = '#FFE68A';
      ctx.beginPath(); ctx.arc(d1.x + 8, d1.y - 58, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(d2.x - 8, d2.y - 58, 3.5, 0, Math.PI * 2); ctx.fill();

      // 우하 옆면: 대형 통유리창 (내부 원목 테이블 보임)
      const sw1 = gridToIso(r + sr - 0.5, c + sc);
      const sw2 = gridToIso(r + 0.6, c + sc);
      ctx.fillStyle = '#E8CEAA';
      ctx.beginPath();
      ctx.moveTo(sw1.x, sw1.y - 54);
      ctx.lineTo(sw2.x, sw2.y - 54);
      ctx.lineTo(sw2.x, sw2.y - 12);
      ctx.lineTo(sw1.x, sw1.y - 12);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#25272C';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      // 유리 세로 멀리언
      const sm = gridToIso(r + sr / 2, c + sc);
      ctx.beginPath();
      ctx.moveTo(sm.x, sm.y - 54);
      ctx.lineTo(sm.x, sm.y - 12);
      ctx.stroke();

      ctx.restore();
    },

    isDeckLightsOn() {
      if (this._previewOverride) return true;
      const st = State.get();
      return st ? st.deckLightsOn !== false : true;
    },

    // 본점 테두리 개별 원목 랜턴 기둥 (따뜻한 등불 후광 + 데크 바닥 반사광 풀)
    drawMainLanternPost(ctx, x, y, height, isLit, glowBoost, seed, ts) {
      ctx.save();
      // 바닥 접지 그림자
      ctx.fillStyle = 'rgba(42, 24, 12, 0.3)';
      ctx.beginPath();
      ctx.ellipse(x, y + 1.5, 6.8, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // 데크 바닥에 퍼지는 따뜻한 조명 반사광 풀
      if (isLit) {
        const pulse = 0.84 + 0.16 * Math.sin(ts * 0.004 + seed * 1.17);
        const pool = ctx.createRadialGradient(x, y + 1, 2, x, y + 1, 21 * glowBoost);
        pool.addColorStop(0, `rgba(255, 224, 124, ${(0.38 * pulse).toFixed(2)})`);
        pool.addColorStop(0.55, `rgba(255, 198, 86, ${(0.16 * pulse).toFixed(2)})`);
        pool.addColorStop(1, 'rgba(255, 190, 72, 0)');
        ctx.fillStyle = pool;
        ctx.beginPath();
        ctx.ellipse(x, y + 1, 21 * glowBoost, 10.5 * glowBoost, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 원목 기둥 본체
      ctx.fillStyle = '#6C4220';
      ctx.fillRect(x - 3.2, y - height, 6.4, height);
      ctx.fillStyle = '#9A6336';
      ctx.fillRect(x - 3.2, y - height, 2.3, height);
      ctx.strokeStyle = '#2F1A0D';
      ctx.lineWidth = 1.35;
      ctx.strokeRect(x - 3.2, y - height, 6.4, height);

      // 상단 랜턴 유리 하우징 + 삼각 원목 갓
      const lx = x;
      const ly = y - height - 4.2;
      ctx.fillStyle = isLit ? '#FFF4B8' : '#C9BBA6';
      ctx.fillRect(lx - 3.8, ly - 3.4, 7.6, 7);
      ctx.strokeStyle = '#2F1A0D';
      ctx.lineWidth = 1.25;
      ctx.strokeRect(lx - 3.8, ly - 3.4, 7.6, 7);

      ctx.fillStyle = '#3C2414';
      ctx.beginPath();
      ctx.moveTo(lx - 6.4, ly - 3.4);
      ctx.lineTo(lx, ly - 7.8);
      ctx.lineTo(lx + 6.4, ly - 3.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 랜턴 주변 은은한 황금 빛망울
      if (isLit) {
        const pulse = 0.84 + 0.16 * Math.sin(ts * 0.004 + seed * 1.17);
        const rOuter = 23 * glowBoost;
        const halo = ctx.createRadialGradient(lx, ly, 1.5, lx, ly, rOuter);
        halo.addColorStop(0, `rgba(255, 250, 196, ${(0.94 * pulse).toFixed(2)})`);
        halo.addColorStop(0.36, `rgba(255, 214, 98, ${(0.48 * pulse).toFixed(2)})`);
        halo.addColorStop(1, 'rgba(255, 186, 52, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(lx, ly, rOuter, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },

    // 두 기둥 사이 아늑한 원목 2단 난간 바 헬퍼
    drawCozyWoodRailSpan(ctx, ax, ay, bx, by, topH, lowH, isLit) {
      ctx.save();
      ctx.lineCap = 'round';
      // 하단 보조 가로대
      ctx.strokeStyle = '#3B2313';
      ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(ax, ay - lowH); ctx.lineTo(bx, by - lowH); ctx.stroke();
      ctx.strokeStyle = '#9A6234';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(ax, ay - lowH); ctx.lineTo(bx, by - lowH); ctx.stroke();

      // 상단 메인 원목 핸드레일
      ctx.strokeStyle = '#3B2313';
      ctx.lineWidth = 4.4;
      ctx.beginPath(); ctx.moveTo(ax, ay - topH); ctx.lineTo(bx, by - topH); ctx.stroke();
      ctx.strokeStyle = isLit ? '#D69859' : '#B57842';
      ctx.lineWidth = 2.3;
      ctx.beginPath(); ctx.moveTo(ax, ay - topH); ctx.lineTo(bx, by - topH); ctx.stroke();
      ctx.restore();
    },

    // 뒷편(북서 col=0 · 북동 row=0) 원목 난간 + 랜턴 기둥 + 알전구 가랜드 (건물·가구 뒤쪽 깊이)
    drawDeckPerimeterBack(ctx, N = State.getGridSize(), isLit = true, ts = 0) {
      const wVis = this.getWeatherVisual();
      const isNight = wVis && wVis.enabled && wVis.timePhase === 'night';
      const isSunset = wVis && wVis.enabled && wVis.timePhase === 'sunset';
      const glowBoost = isNight ? 1.28 : isSunset ? 1.1 : 0.9;
      const postH = 36;
      const inset = 0.28;
      const segs = Math.max(3, Math.min(6, Math.round(N / 4.2)));

      // 좌측 코너(N, 0) -> 북쪽 꼭짓점(0, 0) -> 우측 코너(0, N) 순서로 연속 기둥 배열 생성
      const backPosts = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const r = (N - inset) * (1 - t) + inset * t;
        backPosts.push(gridToIso(r, inset));
      }
      for (let i = 1; i <= segs; i++) {
        const t = i / segs;
        const c = inset * (1 - t) + (N - inset) * t;
        backPosts.push(gridToIso(inset, c));
      }

      ctx.save();
      for (let i = 0; i < backPosts.length - 1; i++) {
        const a = backPosts[i];
        const b = backPosts[i + 1];
        this.drawCozyWoodRailSpan(ctx, a.x, a.y, b.x, b.y, 18, 9.5, isLit);

        // 기둥 상단을 잇는 감성 알전구 스트링 와이어
        const mx = (a.x + b.x) / 2;
        const myTop = (a.y + b.y) / 2 - postH + 10.5;
        ctx.strokeStyle = '#3B2414';
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y - postH - 2);
        ctx.quadraticCurveTo(mx, myTop, b.x, b.y - postH - 2);
        ctx.stroke();

        const bulbs = 5;
        for (let k = 1; k <= bulbs; k++) {
          const t = k / (bulbs + 1);
          const bx = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * mx + t * t * b.x;
          const by =
            (1 - t) * (1 - t) * (a.y - postH - 2) +
            2 * (1 - t) * t * myTop +
            t * t * (b.y - postH - 2);

          if (isLit) {
            const tw = 0.78 + 0.22 * Math.sin(ts * 0.005 + i * 1.7 + k * 0.95);
            const brR = 13 * glowBoost;
            const rad = ctx.createRadialGradient(bx, by + 1.6, 1, bx, by + 1.6, brR);
            rad.addColorStop(0, `rgba(255, 250, 192, ${(0.95 * tw).toFixed(2)})`);
            rad.addColorStop(0.42, `rgba(255, 210, 90, ${(0.46 * tw).toFixed(2)})`);
            rad.addColorStop(1, 'rgba(255, 186, 52, 0)');
            ctx.fillStyle = rad;
            ctx.beginPath();
            ctx.arc(bx, by + 1.6, brR, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#FFF9CF';
            ctx.beginPath();
            ctx.arc(bx, by + 1.6, 2.5, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = 'rgba(235, 226, 208, 0.8)';
            ctx.strokeStyle = 'rgba(74, 49, 35, 0.55)';
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.arc(bx, by + 1.6, 2.0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
      }

      backPosts.forEach((p, idx) => {
        this.drawMainLanternPost(ctx, p.x, p.y, postH, isLit, glowBoost, idx, ts);
      });
      ctx.restore();
    },

    // 앞쪽(남서 계단 좌·우 날개 및 남동 테두리) 원목 난간 + 전경 등불 볼라드 기둥
    drawDeckPerimeterFront(ctx, N = State.getGridSize(), isLit = true, ts = 0) {
      const wVis = this.getWeatherVisual();
      const isNight = wVis && wVis.enabled && wVis.timePhase === 'night';
      const isSunset = wVis && wVis.enabled && wVis.timePhase === 'sunset';
      const glowBoost = isNight ? 1.24 : isSunset ? 1.06 : 0.86;
      const postH = 25;
      const inset = 0.28;
      const stair = this.getStairSpan(N);

      const pLeftCorner = gridToIso(N - inset, inset);
      const pRightCorner = gridToIso(inset, N - inset);
      const pBotCorner = gridToIso(N - inset, N - inset);

      // 1) 남서 좌측 날개 (좌측 코너 -> 계단 좌측 입구 기둥)
      const leftEndCol = Math.max(inset + 1.2, stair.start - 0.32);
      const leftSegs = Math.max(2, Math.min(5, Math.round((leftEndCol - inset) / 3.8)));
      const swLeftPts = [];
      for (let i = 0; i <= leftSegs; i++) {
        const t = i / leftSegs;
        swLeftPts.push(gridToIso(N - inset, inset + (leftEndCol - inset) * t));
      }

      // 2) 남서 우측 날개 (계단 우측 입구 기둥 -> 하단 꼭짓점)
      const rightStartCol = Math.min(N - inset - 0.8, stair.start + stair.width + 0.32);
      const rightSpan = Math.max(0.6, (N - inset) - rightStartCol);
      const rightSegs = Math.max(1, Math.min(4, Math.round(rightSpan / 3.8)));
      const swRightPts = [];
      for (let i = 0; i <= rightSegs; i++) {
        const t = i / rightSegs;
        swRightPts.push(gridToIso(N - inset, rightStartCol + rightSpan * t));
      }

      // 3) 남동 테두리 (하단 꼭짓점 -> 우측 코너)
      const seSegs = Math.max(3, Math.min(6, Math.round(N / 4.2)));
      const sePts = [];
      for (let i = 0; i <= seSegs; i++) {
        const t = i / seSegs;
        sePts.push(gridToIso((N - inset) * (1 - t) + inset * t, N - inset));
      }

      ctx.save();
      const drawChainRails = (pts) => {
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          this.drawCozyWoodRailSpan(ctx, a.x, a.y, b.x, b.y, 15.5, 8, isLit);
          // 앞쪽 난간에도 은은한 꼬마전구 포인트 추가 (시야를 가리지 않도록 난간 상단 라인을 따라 배치)
          const bulbs = 3;
          for (let k = 1; k <= bulbs; k++) {
            const t = k / (bulbs + 1);
            const bx = a.x + (b.x - a.x) * t;
            const by = a.y + (b.y - a.y) * t - 15.5;
            if (isLit) {
              const tw = 0.8 + 0.2 * Math.sin(ts * 0.0048 + i * 1.5 + k * 1.1);
              const rad = ctx.createRadialGradient(bx, by, 0.8, bx, by, 8.5 * glowBoost);
              rad.addColorStop(0, `rgba(255, 248, 190, ${(0.88 * tw).toFixed(2)})`);
              rad.addColorStop(0.5, `rgba(255, 208, 88, ${(0.36 * tw).toFixed(2)})`);
              rad.addColorStop(1, 'rgba(255, 186, 52, 0)');
              ctx.fillStyle = rad;
              ctx.beginPath();
              ctx.arc(bx, by, 8.5 * glowBoost, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#FFF8C8';
              ctx.beginPath();
              ctx.arc(bx, by, 1.9, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      };

      drawChainRails([pLeftCorner, ...swLeftPts.slice(1)]);
      drawChainRails(swRightPts);
      drawChainRails([pBotCorner, ...sePts.slice(1, -1), pRightCorner]);

      // 좌·우 코너 기둥(이미 뒷편 패스에서 높게 그려짐)을 제외한 전경 볼라드 랜턴 기둥 렌더링
      const frontPosts = [
        ...swLeftPts.slice(1),
        ...swRightPts,
        ...sePts.slice(1, -1)
      ];
      frontPosts.forEach((p, idx) => {
        this.drawMainLanternPost(ctx, p.x, p.y, postH, isLit, glowBoost, 20 + idx, ts);
      });
      ctx.restore();
    },

    // ★5 만렙 달성 주간 한정 구조물 전용 상시 황금 오라 & 반짝이 별 이펙트
    drawFiveStarAura(ctx, cx, cy, radiusX, ts) {
      const pulse = 0.55 + Math.sin(ts * 0.0055) * 0.25;
      ctx.save();
      // 바닥 황금 빛무리
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, radiusX * 1.45);
      grad.addColorStop(0, `rgba(255, 224, 92, ${0.46 * pulse})`);
      grad.addColorStop(0.6, `rgba(255, 198, 42, ${0.22 * pulse})`);
      grad.addColorStop(1, 'rgba(255, 212, 59, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, radiusX * 1.45, radiusX * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      // 은은한 황금 링
      ctx.strokeStyle = `rgba(255, 212, 59, ${0.58 * pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, radiusX * 1.12, radiusX * 0.54, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 주변을 감도는 4각 황금 반짝이 별 6개
      for (let i = 0; i < 6; i++) {
        const ang = ts * 0.0018 + (Math.PI * 2 * i) / 6;
        const rise = ((ts * 0.028 + i * 19) % 44);
        const sx = cx + Math.cos(ang) * radiusX * 0.92;
        const sy = cy - 8 - rise + Math.sin(ang) * 8;
        const alpha = Math.sin((rise / 44) * Math.PI);
        const s = 3.2 + Math.sin(ts * 0.01 + i) * 1.2;
        ctx.globalAlpha = Math.max(0, alpha * 0.95);
        ctx.fillStyle = i % 2 === 0 ? '#FFF6B3' : '#FFD43B';
        ctx.beginPath();
        ctx.moveTo(sx, sy - s);
        ctx.quadraticCurveTo(sx, sy, sx + s, sy);
        ctx.quadraticCurveTo(sx, sy, sx, sy + s);
        ctx.quadraticCurveTo(sx, sy, sx - s, sy);
        ctx.quadraticCurveTo(sx, sy, sx, sy - s);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    },

    // 주간 한정 SSR 4종 + SR/R 가챠 구조물 고퀄리티 쿼터뷰 커스텀 일러스트 (데크 & 모달 프리뷰 공용)
    drawSpecialStructureArt(ctx, itemId, cx, cy, scale = 1, ts = 0, stars = 1) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);

      // ★5 달성 시 황금 오라 하단 레이어
      if (stars >= 5) {
        const rx = ['golden_hipmangi', 'sr_neon_sign', 'r_mini_pot', 'r_wood_lantern', 'r_herb_planter'].includes(itemId) ? 24 : 38;
        this.drawFiveStarAura(ctx, 0, 2, rx, ts);
      }

      // 하이브리드 PNG/WebP 자동 교체 지원 (ASSET_PATHS.specials에 이미지 추가 시 즉시 반영)
      const specialPath = ASSET_PATHS.specials && ASSET_PATHS.specials[itemId];
      const specialPng = specialPath ? SpriteLoader.get(specialPath) : null;
      if (specialPng) {
        if (itemId === 'statue_week2_dahee') {
          ctx.fillStyle = 'rgba(74, 49, 35, 0.24)';
          ctx.beginPath();
          ctx.ellipse(0, 6, 30, 14, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        const isSmall = itemId === 'golden_hipmangi' || itemId === 'sr_neon_sign' || itemId === 'r_mini_pot';
        const targetW =
          itemId === 'statue_week2_dahee'
            ? 56
            : itemId === 'champion_boss_dahee'
              ? 92
              : (isSmall ? 64 : 108);
        const targetH = Math.round((specialPng.height / specialPng.width) * targetW);
        const footY =
          itemId === 'statue_week2_dahee'
            ? 0.87
            : itemId === 'champion_boss_dahee'
              ? 0.81
              : 0.78;
        ctx.drawImage(specialPng, Math.round(-targetW / 2), Math.round(-targetH * footY), targetW, targetH);
        ctx.restore();
        return;
      }

      // 기본 그림자
      const isBig = ['maisan_fountain', 'golden_roaster', 'champion_boss_dahee', 'statue_week2_dahee', 'yongdam_campfire', 'sr_oak_sofa', 'golden_vroom_trophy'].includes(itemId);
      ctx.fillStyle = 'rgba(74, 49, 35, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, 4, isBig ? 34 : 18, isBig ? 16 : 8.5, 0, 0, Math.PI * 2);
      ctx.fill();

      if (itemId === 'maisan_fountain') {
        // Week 0: 마이산 소원 돌탑 분수대 (2x2) — 에메랄드 분수 + 쌍봉 돌탑 + 반짝이는 물줄기
        // 외곽 석조 수반
        ctx.fillStyle = '#C9BFA8';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.ellipse(0, 0, 34, 17, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#E3DAC6';
        ctx.beginPath(); ctx.ellipse(0, -6, 33, 16, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        // 에메랄드 수면 + 동심원 파문
        ctx.fillStyle = '#6BD4E8';
        ctx.beginPath(); ctx.ellipse(0, -6, 26, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        const ripple = (ts * 0.014) % 1;
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.75 * (1 - ripple)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.ellipse(0, -6, 10 + ripple * 14, 4.5 + ripple * 6, 0, 0, Math.PI * 2); ctx.stroke();

        // 마이산 탑사 스타일 돌탑 (5단 납작돌)
        const stones = [
          { y: -12, rx: 14, ry: 6.5, c: '#A69580' },
          { y: -19, rx: 11.5, ry: 5.5, c: '#B8A690' },
          { y: -26, rx: 9, ry: 4.5, c: '#9E8C76' },
          { y: -33, rx: 6.8, ry: 3.8, c: '#C2B29C' },
          { y: -39, rx: 4.5, ry: 3, c: '#D4C5AF' }
        ];
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.8;
        stones.forEach((st) => {
          ctx.fillStyle = st.c;
          ctx.beginPath(); ctx.ellipse(0, st.y, st.rx, st.ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        });

        // 양쪽 소원 물줄기 아치 + 반짝이 물방울
        ctx.strokeStyle = '#E8FCFF';
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(-2, -41); ctx.quadraticCurveTo(-18, -48, -17, -9); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(2, -41); ctx.quadraticCurveTo(18, -48, 17, -9); ctx.stroke();

        const spk = 0.6 + Math.sin(ts * 0.009) * 0.4;
        ctx.fillStyle = `rgba(255, 250, 196, ${spk})`;
        ctx.beginPath();
        ctx.arc(-14, -36, 2.6, 0, Math.PI * 2);
        ctx.arc(15, -34, 2.3, 0, Math.PI * 2);
        ctx.arc(0, -47, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (itemId === 'golden_roaster') {
        // Week 1: 황금 클래식 로스터기 (2x2) — 마호가니 받침 + 24K 황금 드럼 + 원두 호퍼 + 김 모락모락
        // 마호가니 원목 베이스
        ctx.fillStyle = '#6E3F24';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.roundRect(-28, -16, 56, 20, 6); ctx.fill(); ctx.stroke();
        // 전면 원형 냉각 트레이 & 볶인 원두
        ctx.fillStyle = '#D99F26';
        ctx.beginPath(); ctx.ellipse(-12, -2, 16, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#522C16';
        ctx.beginPath(); ctx.ellipse(-12, -3, 12, 5.5, 0, 0, Math.PI * 2); ctx.fill();

        // 황금 클래식 드럼 본체
        const gGrad = ctx.createLinearGradient(-16, -44, 24, -14);
        gGrad.addColorStop(0, '#FFF2A6');
        gGrad.addColorStop(0.45, '#F5BD26');
        gGrad.addColorStop(1, '#C47E0E');
        ctx.fillStyle = gGrad;
        ctx.beginPath(); ctx.roundRect(-14, -40, 36, 26, 9); ctx.fill(); ctx.stroke();

        // 드럼 전면 창 & 따뜻한 불꽃 불빛
        const flameGlow = 0.75 + Math.sin(ts * 0.012) * 0.25;
        ctx.fillStyle = `rgba(255, 134, 46, ${flameGlow})`;
        ctx.beginPath(); ctx.arc(-6, -26, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        // 상단 황금 원두 호퍼(깔때기) & 연통
        ctx.fillStyle = '#FFE066';
        ctx.beginPath();
        ctx.moveTo(-6, -54); ctx.lineTo(14, -54); ctx.lineTo(8, -40); ctx.lineTo(0, -40);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#3B3D42';
        ctx.beginPath(); ctx.roundRect(14, -58, 8, 22, 3); ctx.fill(); ctx.stroke();

        // 피어오르는 향긋한 로스팅 김
        const puff = (ts * 0.002) % 1;
        ctx.fillStyle = `rgba(255, 250, 232, ${0.8 * (1 - puff)})`;
        ctx.beginPath(); ctx.arc(18, -62 - puff * 14, 4 + puff * 4, 0, Math.PI * 2); ctx.fill();
      } else if (itemId === 'golden_hipmangi') {
        // Week 2: 황금 힙망이 트로피 동상 (1x1) — 대리석 받침대 + 24K 황금 힙망이 + 선글라스
        // 2단 대리석 & 골드 명판 받침
        ctx.fillStyle = '#F5EFE4';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(-16, -11, 32, 14, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFD43B';
        ctx.fillRect(-10, -7, 20, 5);
        ctx.strokeRect(-10, -7, 20, 5);

        // 24K 황금 힙망이 본체
        const hGrad = ctx.createLinearGradient(-12, -52, 14, -12);
        hGrad.addColorStop(0, '#FFF8BE');
        hGrad.addColorStop(0.5, '#FFD038');
        hGrad.addColorStop(1, '#C7850C');
        ctx.fillStyle = hGrad;
        ctx.beginPath(); ctx.roundRect(-11, -46, 22, 34, 11); ctx.fill(); ctx.stroke();
        // 팔 포즈
        ctx.beginPath(); ctx.ellipse(-13, -28, 5, 3, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(13, -30, 5, 3, 0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // 골드 캡 모자
        ctx.fillStyle = '#F2AC18';
        ctx.beginPath(); ctx.arc(0, -45, 9, Math.PI, 0); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(5, -45, 7, 2.5, 0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // 시그니처 블랙 선글라스
        ctx.fillStyle = '#22242A';
        ctx.beginPath(); ctx.roundRect(-9, -39, 8, 5.5, 2); ctx.roundRect(1, -39, 8, 5.5, 2); ctx.fill();
        ctx.fillRect(-1, -37.5, 2, 1.8);
        // 반짝이 광택
        const glint = 0.5 + Math.sin(ts * 0.01) * 0.5;
        ctx.fillStyle = `rgba(255, 255, 255, ${glint})`;
        ctx.beginPath(); ctx.arc(7, -49, 3, 0, Math.PI * 2); ctx.fill();
      } else if (itemId === 'statue_week2_dahee') {
        // 2주차 챔피언 동상 다희 폴백 벡터 (WebP 로드 전 즉시 표시용)
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2;
        ctx.fillStyle = '#F3ECE0';
        ctx.beginPath(); ctx.roundRect(-24, -12, 48, 16, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#EAB308';
        ctx.beginPath(); ctx.ellipse(0, -14, 17, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FACC15';
        ctx.beginPath(); ctx.roundRect(-10, -40, 20, 24, 6); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -52, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (itemId === 'champion_boss_dahee') {
        // 주간 1위 카페사장 기념 동상 폴백 벡터 (이미지 로드 전 즉시 표시용)
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2;
        // 우드 + 마블 2단 좌대
        ctx.fillStyle = '#9C6234';
        ctx.beginPath(); ctx.roundRect(-26, -10, 52, 14, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#F7F4EE';
        ctx.beginPath(); ctx.roundRect(-21, -16, 42, 12, 5); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#EAB308';
        ctx.strokeRect(-18, -13, 36, 6);
        ctx.strokeStyle = OUTLINE;
        // 노르딕 니트 바디 & 블랙 팬츠
        ctx.fillStyle = '#262930';
        ctx.beginPath(); ctx.roundRect(-8, -25, 6, 10, 2); ctx.roundRect(2, -25, 6, 10, 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#2F523A';
        ctx.beginPath(); ctx.roundRect(-13, -44, 26, 21, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(-11, -36, 22, 5);
        ctx.fillStyle = '#B93829';
        ctx.fillRect(-11, -39, 22, 3);
        // 화이트 카라
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath(); ctx.moveTo(-6, -44); ctx.lineTo(0, -39); ctx.lineTo(6, -44); ctx.closePath(); ctx.fill(); ctx.stroke();
        // 긴 웨이브 흑발 & 시크한 얼굴
        ctx.fillStyle = '#222428';
        ctx.beginPath(); ctx.roundRect(-17, -68, 34, 34, 15); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FCE7DC';
        ctx.beginPath(); ctx.arc(0, -54, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#222428';
        ctx.beginPath(); ctx.arc(-4.5, -53, 2, 0, Math.PI * 2); ctx.arc(4.5, -53, 2, 0, Math.PI * 2); ctx.fill();
        // 미니 황금 왕관
        ctx.fillStyle = '#FFD43B';
        ctx.beginPath();
        ctx.moveTo(4, -67); ctx.lineTo(7, -75); ctx.lineTo(10, -70); ctx.lineTo(14, -76); ctx.lineTo(15, -66);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if (itemId === 'yongdam_campfire') {
        // Week 3: 용담호 감성 불멍 화로존 (2x2) — 돌 화로 + 장작 + 일렁이는 불꽃 + 캠핑 의자 2개
        // 양옆 미니 원목 캠핑 스툴 2개
        const drawStool = (ox, oy) => {
          ctx.fillStyle = '#C98A50';
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.roundRect(ox - 8, oy - 7, 16, 10, 4); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#F7E7CE';
          ctx.beginPath(); ctx.ellipse(ox, oy - 7, 8, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        };
        drawStool(-26, -2);
        drawStool(26, -4);

        // 따뜻한 화로 불빛 반사
        const glow = 0.45 + Math.sin(ts * 0.014) * 0.15;
        ctx.fillStyle = `rgba(255, 146, 56, ${glow})`;
        ctx.beginPath(); ctx.ellipse(0, -2, 24, 11, 0, 0, Math.PI * 2); ctx.fill();

        // 둥근 조약돌 화로 테두리
        ctx.fillStyle = '#7D7974';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, -3, 18, 9.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#3B281E';
        ctx.beginPath(); ctx.ellipse(0, -5, 13, 6.5, 0, 0, Math.PI * 2); ctx.fill();

        // X자 장작
        ctx.strokeStyle = '#8C522B';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-9, -4); ctx.lineTo(9, -10); ctx.moveTo(9, -4); ctx.lineTo(-9, -10); ctx.stroke();

        // 일렁이는 3겹 불꽃
        const flick = Math.sin(ts * 0.018) * 3.5;
        ctx.fillStyle = '#F25C2A';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-10, -7);
        ctx.quadraticCurveTo(-11, -24, flick * 0.5, -34 + Math.abs(flick));
        ctx.quadraticCurveTo(11, -24, 10, -7);
        ctx.closePath();
        ctx.fill(); ctx.stroke();

        ctx.fillStyle = '#FFBE3B';
        ctx.beginPath();
        ctx.moveTo(-6, -7);
        ctx.quadraticCurveTo(-6, -18, -flick * 0.4, -25);
        ctx.quadraticCurveTo(6, -18, 6, -7);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#FFF9C9';
        ctx.beginPath(); ctx.arc(0, -11, 3.5, 0, Math.PI * 2); ctx.fill();

        // 떠오르는 불티
        const ember = (ts * 0.025) % 24;
        ctx.fillStyle = `rgba(255, 200, 72, ${1 - ember / 24})`;
        ctx.beginPath(); ctx.arc(-4 + Math.sin(ember * 0.4) * 5, -28 - ember, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(5 - Math.cos(ember * 0.4) * 4, -22 - ember * 0.8, 1.5, 0, Math.PI * 2); ctx.fill();
      } else if (itemId === 'maisan_gold_bean_tower') {
        // Phase 4: 마이산 황금 원두 석탑 (1x1)
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.9;
        // 3단 마이산 돌탑 베이스
        [
          { y: -4, rx: 16, ry: 7, col: '#9B8F82' },
          { y: -12, rx: 13, ry: 5.8, col: '#ACA092' },
          { y: -19, rx: 10, ry: 4.8, col: '#BDB1A3' },
          { y: -25, rx: 7.5, ry: 3.8, col: '#CFC3B4' }
        ].forEach((tier) => {
          ctx.fillStyle = tier.col;
          ctx.beginPath();
          ctx.ellipse(0, tier.y, tier.rx, tier.ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
        // 정상 24K 황금 원두 오브제
        const bob = Math.sin(ts * 0.004) * 2.2;
        ctx.fillStyle = '#FFD43B';
        ctx.beginPath();
        ctx.ellipse(0, -35 + bob, 7.5, 9.5, 0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#8C5200';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-1, -43 + bob);
        ctx.quadraticCurveTo(3, -35 + bob, -1, -27 + bob);
        ctx.stroke();
        // 반짝임
        const spA = 0.55 + 0.45 * Math.sin(ts * 0.008);
        ctx.fillStyle = `rgba(255, 250, 195, ${spA.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(9, -39 + bob, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (itemId === 'golden_vroom_trophy') {
        // Phase 4: 2x2 전설 조형물 [🏆 황금 커피부릉 마스터 트로피]
        ctx.strokeStyle = '#6B4200';
        ctx.lineWidth = 2;
        // 대리석 & 황금 2단 명예 좌대
        ctx.fillStyle = '#FFFDF5';
        ctx.beginPath();
        ctx.ellipse(0, 1, 34, 15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#F5B82E';
        ctx.beginPath();
        ctx.ellipse(0, -6, 28, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 24K 순금 커피부릉 트럭 본체
        const shimmer = 0.78 + 0.22 * Math.sin(ts * 0.006);
        const bodyGrad = ctx.createLinearGradient(-22, -40, 22, -10);
        bodyGrad.addColorStop(0, '#FFF5A8');
        bodyGrad.addColorStop(0.5, '#FFD43B');
        bodyGrad.addColorStop(1, '#E08E00');
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.roundRect(-21, -33, 30, 21, 5);
        ctx.fill();
        ctx.stroke();
        // 운전석 캡
        ctx.beginPath();
        ctx.roundRect(7, -27, 14, 15, 4);
        ctx.fill();
        ctx.stroke();
        // 황금 서빙 창 & 왕관 간판
        ctx.fillStyle = '#FFF9DB';
        ctx.fillRect(-16, -29, 18, 9);
        ctx.strokeRect(-16, -29, 18, 9);
        // 바퀴 2개
        ctx.fillStyle = '#4A2C00';
        ctx.beginPath();
        ctx.arc(-11, -11, 4.5, 0, Math.PI * 2);
        ctx.arc(13, -11, 4.5, 0, Math.PI * 2);
        ctx.fill();
        // 지붕 위 황금 왕관!
        ctx.fillStyle = '#FFE066';
        ctx.beginPath();
        ctx.moveTo(-12, -33);
        ctx.lineTo(-10, -44);
        ctx.lineTo(-4, -38);
        ctx.lineTo(1, -46);
        ctx.lineTo(6, -38);
        ctx.lineTo(10, -44);
        ctx.lineTo(10, -33);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 끊임없이 피어오르는 황금 반짝임 파티클!
        for (let i = 0; i < 6; i++) {
          const ph = ((ts * 0.0008 + i * 0.17) % 1);
          const px = Math.sin(i * 2.1 + ph * 4) * 26;
          const py = -16 - ph * 38;
          ctx.fillStyle = `rgba(255, 240, 130, ${(Math.sin(ph * Math.PI) * shimmer).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(px, py, 2.2 + (i % 2), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (itemId === 'sr_oak_sofa') {
        // SR: 프리미엄 호두나무 소파석 (2x2)
        ctx.fillStyle = '#7A4C2C';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(-26, -24, 52, 26, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFF5E1';
        ctx.beginPath(); ctx.roundRect(-22, -22, 44, 15, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFE3A8';
        ctx.beginPath(); ctx.roundRect(-19, -12, 18, 11, 4); ctx.roundRect(1, -12, 18, 11, 4); ctx.fill(); ctx.stroke();
      } else if (itemId === 'sr_neon_sign') {
        // SR: BREW 감성 네온사인 스탠드 (1x1)
        ctx.fillStyle = '#33353D';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(-15, -38, 30, 36, 6); ctx.fill(); ctx.stroke();
        const ng = 0.78 + Math.sin(ts * 0.008) * 0.22;
        ctx.strokeStyle = `rgba(255, 130, 198, ${ng})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.roundRect(-11, -33, 22, 16, 4); ctx.stroke();
        ctx.fillStyle = `rgba(255, 232, 110, ${ng})`;
        ctx.font = '900 8px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('BREW', 0, -22);
      } else if (itemId === 'r_wood_lantern') {
        // R: 고원 원목 무드 등불 (1x1)
        const lg = 0.8 + Math.sin(ts * 0.006) * 0.18;
        ctx.fillStyle = `rgba(255, 214, 102, ${0.28 * lg})`;
        ctx.beginPath(); ctx.ellipse(0, -14, 15, 13, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#6E472B';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.9;
        ctx.beginPath(); ctx.roundRect(-9, -6, 18, 6, 3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = `rgba(255, 236, 153, ${lg})`;
        ctx.beginPath(); ctx.roundRect(-8, -24, 16, 18, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#5C3A21';
        ctx.beginPath();
        ctx.moveTo(-11, -24); ctx.lineTo(0, -32); ctx.lineTo(11, -24); ctx.closePath();
        ctx.fill(); ctx.stroke();
      } else if (itemId === 'r_herb_planter') {
        // R: 로즈마리 향기 화단 (1x1)
        ctx.fillStyle = '#B07A4B';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.9;
        ctx.beginPath(); ctx.roundRect(-12, -13, 24, 14, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#439A67';
        ctx.beginPath(); ctx.arc(-6, -18, 6.5, 0, Math.PI * 2); ctx.arc(6, -18, 6.5, 0, Math.PI * 2); ctx.arc(0, -21, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#A7F3D0';
        ctx.beginPath(); ctx.arc(-2, -23, 2.5, 0, Math.PI * 2); ctx.arc(5, -19, 2.2, 0, Math.PI * 2); ctx.fill();
      } else {
        // R: 미니 도자기 편백 화분 (1x1)
        ctx.fillStyle = '#FFF3E0';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.9;
        ctx.beginPath(); ctx.roundRect(-9, -13, 18, 15, 5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#5EB870';
        ctx.beginPath(); ctx.arc(0, -20, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#8BE098';
        ctx.beginPath(); ctx.arc(-3, -23, 4.5, 0, Math.PI * 2); ctx.fill();
      }

      ctx.restore();
    },

    // 모달(가챠 픽업 배너, 결과 카드, 스탬프 교환소, 한정판 보관함)용 고화질 프리뷰 렌더러
    renderSpecialPreview(canvasEl, itemId, stars = 1) {
      if (!canvasEl) return;
      const drawOnce = () => {
        const ctx = canvasEl.getContext('2d');
        const w = canvasEl.width;
        const h = canvasEl.height;
        ctx.clearRect(0, 0, w, h);
        const isBig = ['maisan_fountain', 'golden_roaster', 'champion_boss_dahee', 'statue_week2_dahee', 'yongdam_campfire', 'sr_oak_sofa', 'golden_vroom_trophy'].includes(itemId);
        const sc =
          itemId === 'statue_week2_dahee'
            ? (Math.min(w, h) / 118)
            : itemId === 'champion_boss_dahee'
              ? (Math.min(w, h) / 96)
              : (isBig ? (w / 122) : (w / 78));
        const anchorY =
          itemId === 'statue_week2_dahee'
            ? h * 0.86
            : itemId === 'champion_boss_dahee'
              ? h * 0.81
              : h * 0.74;
        this.drawSpecialStructureArt(ctx, itemId, w / 2, anchorY, sc, performance.now(), stars);
      };
      drawOnce();
      // PNG/JPG 스프라이트가 막 로딩 중이라면 로드 직후 자동 갱신해 고화질 누끼 이미지 즉시 반영
      const specialPath = ASSET_PATHS.specials && ASSET_PATHS.specials[itemId];
      if (specialPath && !SpriteLoader.get(specialPath)) {
        setTimeout(drawOnce, 180);
        setTimeout(drawOnce, 520);
      }
    },

    // 아기자기한 배치 가구 & 주간 한정 구조물 아이소메트릭 렌더링 (PNG + 커스텀 Canvas 하이브리드)
    drawIsoFurniture(ctx, pf, ts = 0) {
      const def = FURNITURE_MAP[pf.itemId];
      const sr = (def && def.spanR) || 1;
      const sc = (def && def.spanC) || 1;
      const pt = gridToIso(pf.r + sr / 2, pf.c + sc / 2);
      const isMoving = this._previewOverride ? false : this.movingFurnUid === pf.uid;

      ctx.save();
      if (isMoving) {
        ctx.shadowColor = '#FFD43B';
        ctx.shadowBlur = 14;
      }

      // 신규 30×30 대형 조경·캠핑·포토존 구조물 10종 (deco_zone_01 ~ deco_zone_10) 전용 고밀도 2.5D 렌더러
      if (pf.itemId && pf.itemId.startsWith('deco_zone_')) {
        this.drawDecoZoneStructure(ctx, pf, pf.itemId, sr, sc, ts);
        ctx.restore();
        return;
      }

      // 주간 한정 SSR 및 가챠 스페셜 구조물 렌더링 (★5 황금 오라 포함!)
      if (def && def.isSpecial) {
        let stars = 1;
        if (this._previewOverride) {
          stars = Math.max(1, Math.min(5, Number(pf.star) || 1));
        } else {
          const owned = State.getOwnedSpecial(pf.itemId);
          stars = owned ? owned.stars : 1;
        }
        this.drawSpecialStructureArt(ctx, pf.itemId, pt.x, pt.y + 4, 1.0, ts, stars);
        ctx.restore();
        return;
      }

      // 일반 가구 하이브리드 PNG 스프라이트 지원 (자동 누끼 전처리 포함)
      const png = SpriteLoader.get(ASSET_PATHS.furniture[pf.itemId]);
      if (png) {
        let targetW = sr >= 2 ? 86 : 48;
        let footOffset = 0.84;
        if (pf.itemId === 'yellow_parasol') {
          targetW = 88;
          footOffset = 0.86;
        } else if (pf.itemId === 'stand_sign') {
          targetW = 48;
          footOffset = 0.84;
        } else if (pf.itemId === 'hipmangi_standee') {
          targetW = 54;
          footOffset = 0.84;
        }
        const targetH = Math.round((png.height / png.width) * targetW);
        ctx.drawImage(png, Math.round(pt.x - targetW / 2), Math.round(pt.y - targetH * footOffset), targetW, targetH);
        ctx.restore();
        return;
      }

      // 부드러운 타원형 바닥 그림자
      ctx.fillStyle = 'rgba(74, 49, 35, 0.22)';
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y + 3, 18, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();

      const id = pf.itemId;
      if (id === 'yellow_parasol') {
        // 참고 일러스트 스타일: 노란 원형 테이블 + 노란 의자 2개 + 스캘럽 노란 파라솔!
        // 좌/우 노란 의자
        const drawChair = (ox, oy) => {
          ctx.fillStyle = '#FFD43B';
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.roundRect(pt.x + ox - 5, pt.y + oy - 12, 10, 10, 3); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.ellipse(pt.x + ox, pt.y + oy, 6.5, 3.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        };
        drawChair(15, -6);
        drawChair(12, 10);

        // 원형 노란 테이블
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(pt.x, pt.y + 3); ctx.lineTo(pt.x, pt.y - 9); ctx.stroke();
        ctx.fillStyle = '#FFE066';
        ctx.beginPath(); ctx.ellipse(pt.x, pt.y - 10, 12, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        // 파라솔 기둥 & 둥글고 볼록한 노란 우산 지붕
        ctx.strokeStyle = '#5E4B41';
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(pt.x, pt.y - 11); ctx.lineTo(pt.x, pt.y - 38); ctx.stroke();

        ctx.fillStyle = '#FFD43B';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pt.x - 24, pt.y - 28);
        ctx.quadraticCurveTo(pt.x, pt.y - 54, pt.x + 24, pt.y - 28);
        ctx.quadraticCurveTo(pt.x + 12, pt.y - 21, pt.x, pt.y - 23);
        ctx.quadraticCurveTo(pt.x - 12, pt.y - 21, pt.x - 24, pt.y - 28);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 파스텔 하이라이트 & 파라솔 주름선
        ctx.strokeStyle = 'rgba(181, 125, 16, 0.45)';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(pt.x, pt.y - 42); ctx.lineTo(pt.x - 11, pt.y - 24); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(pt.x, pt.y - 42); ctx.lineTo(pt.x + 11, pt.y - 24); ctx.stroke();
        ctx.fillStyle = '#FFF3B0';
        ctx.beginPath(); ctx.arc(pt.x, pt.y - 42, 3, 0, Math.PI * 2); ctx.fill();
      } else if (id === 'outdoor_bench') {
        // 마이산 뷰 원목 야외 벤치 (1x1) + 쿠션 & 따뜻한 커피잔
        drawIsoBox(ctx, pf.r + 0.18, pf.c + 0.1, 0.45, 0.82, 8, {
          top: '#DFA469',
          left: '#BD8045',
          right: '#9E6633',
          strokeWidth: 1.7
        });
        // 벤치 등받이
        drawIsoBox(ctx, pf.r + 0.08, pf.c + 0.1, 0.14, 0.82, 16, {
          top: '#E5B278',
          left: '#C4874C',
          right: '#A86D38',
          strokeWidth: 1.6
        });
        // 작은 머스터드 방석 쿠션 & 커피잔
        ctx.fillStyle = '#FFE066';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.ellipse(pt.x - 5, pt.y - 7, 5.5, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFFDF7';
        ctx.beginPath(); ctx.arc(pt.x + 7, pt.y - 9, 2.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (id === 'camping_chair_set') {
        // 진안 감성 캠핑 테이블 세트 (2x2): 접이식 우드 캠핑 테이블 + 올리브/베이지 캠핑 의자 2개 + 미니 랜턴
        ctx.fillStyle = 'rgba(74, 49, 35, 0.18)';
        ctx.beginPath(); ctx.ellipse(pt.x, pt.y + 5, 30, 14, 0, 0, Math.PI * 2); ctx.fill();

        const drawCampChair = (ox, oy, fabric) => {
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.8;
          // X자 캠핑 의자 프레임 다리
          ctx.beginPath();
          ctx.moveTo(pt.x + ox - 7, pt.y + oy + 5);
          ctx.lineTo(pt.x + ox + 7, pt.y + oy - 4);
          ctx.moveTo(pt.x + ox + 7, pt.y + oy + 5);
          ctx.lineTo(pt.x + ox - 7, pt.y + oy - 4);
          ctx.stroke();
          // 등받이 + 좌석 패브릭
          ctx.fillStyle = fabric;
          ctx.beginPath(); ctx.roundRect(pt.x + ox - 8, pt.y + oy - 16, 16, 12, 4); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.ellipse(pt.x + ox, pt.y + oy - 3, 8.5, 4.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        };
        drawCampChair(-23, 3, '#7EA876');
        drawCampChair(23, -1, '#E9C893');

        // 중앙 롤 우드 캠핑 테이블
        drawIsoBox(ctx, pf.r + 0.55, pf.c + 0.55, 0.9, 0.9, 13, {
          top: '#E3AE72',
          left: '#BF8448',
          right: '#9E6833',
          strokeWidth: 1.9
        });
        // 테이블 위 따뜻한 미니 캠핑 랜턴 + 커피잔 2개
        ctx.fillStyle = '#FFE066';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.roundRect(pt.x - 3.5, pt.y - 23, 7, 10, 2.5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFFDF7';
        ctx.beginPath(); ctx.arc(pt.x - 10, pt.y - 13, 2.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(pt.x + 9, pt.y - 11, 2.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (id === 'planter_pot') {
        this.drawMiniFlowerPot(ctx, pf.r + 0.5, pf.c + 0.5, '#72B877', true);
      } else if (id === 'wood_table') {
        // 야외 원목 4인 피크닉 테이블 (양쪽 벤치 + 브런치 플레이트)
        drawIsoBox(ctx, pf.r + 0.02, pf.c + 0.14, 0.18, 0.74, 7, {
          top: '#D49A60', left: '#B37840', right: '#965F2E', strokeWidth: 1.4
        });
        drawIsoBox(ctx, pf.r + 0.82, pf.c + 0.14, 0.18, 0.74, 7, {
          top: '#D49A60', left: '#B37840', right: '#965F2E', strokeWidth: 1.4
        });
        drawIsoBox(ctx, pf.r + 0.22, pf.c + 0.1, 0.56, 0.82, 13, {
          top: '#E5B278',
          left: '#C2864B',
          right: '#A46D39',
          strokeWidth: 1.8
        });
        // 위 브런치 접시 & 커피잔 2개
        ctx.fillStyle = '#FFFDF7';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(pt.x, pt.y - 13, 5.2, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#8BE098';
        ctx.beginPath(); ctx.arc(pt.x, pt.y - 13.5, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#FFFDF7';
        ctx.beginPath(); ctx.arc(pt.x - 8, pt.y - 12, 2.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(pt.x + 8, pt.y - 10, 2.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (id === 'deli_showcase') {
        drawIsoBox(ctx, pf.r + 0.1, pf.c + 0.1, 0.8, 0.85, 22, {
          top: '#E8F7FA',
          left: '#D6EEF2',
          right: '#B7DAE0',
          strokeWidth: 1.9
        });
        ctx.fillStyle = '#E89B42';
        ctx.beginPath(); ctx.arc(pt.x - 5, pt.y - 12, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#6AB862';
        ctx.beginPath(); ctx.arc(pt.x + 4, pt.y - 10, 4, 0, Math.PI * 2); ctx.fill();
      } else if (id === 'espresso_machine' || id === 'brew_bar') {
        drawIsoBox(ctx, pf.r + 0.15, pf.c + 0.15, 0.72, 0.76, 20, {
          top: '#F7E7CE',
          left: '#5C4438',
          right: '#453229',
          strokeWidth: 1.8
        });
        ctx.fillStyle = '#FFD43B';
        ctx.beginPath(); ctx.arc(pt.x, pt.y - 20, 4.5, 0, Math.PI * 2); ctx.fill();
      } else if (id === 'maisan_frame') {
        // 이젤형 마이산 수채화 액자
        ctx.fillStyle = '#FFFDF7';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(pt.x - 14, pt.y - 30, 28, 22, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#CBEAF5';
        ctx.fillRect(pt.x - 11, pt.y - 27, 22, 16);
        ctx.fillStyle = '#5D9169';
        ctx.beginPath(); ctx.moveTo(pt.x - 10, pt.y - 11); ctx.lineTo(pt.x - 3, pt.y - 22); ctx.lineTo(pt.x + 3, pt.y - 11); ctx.fill();
        ctx.beginPath(); ctx.moveTo(pt.x - 1, pt.y - 11); ctx.lineTo(pt.x + 5, pt.y - 21); ctx.lineTo(pt.x + 11, pt.y - 11); ctx.fill();
      } else {
        // stand_sign: 참고 일러스트의 아기자기한 A형 칠판 입간판
        ctx.fillStyle = '#3B3532';
        ctx.strokeStyle = '#9E683B';
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.roundRect(pt.x - 11, pt.y - 27, 22, 24, 3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFE48C';
        ctx.fillRect(pt.x - 6, pt.y - 21, 12, 2.5);
        ctx.fillStyle = '#FFF';
        ctx.fillRect(pt.x - 6, pt.y - 15, 10, 2);
        ctx.fillRect(pt.x - 6, pt.y - 10, 8, 2);
      }

      ctx.restore();
    },

    // ==================== 30×30 대형 데크 조경·캠핑·포토존 신규 10종 고밀도 2.5D 렌더러 ====================
    drawDecoZoneStructure(ctx, pf, id, sr, sc, ts = 0) {
      const r = pf.r;
      const c = pf.c;
      const vs = this.getWeatherVisual();
      const weather = vs.enabled ? vs.weather : 'CLEAR';
      const phase = vs.enabled ? vs.timePhase : 'day';
      const isWarmLit = phase === 'night' || phase === 'sunset' || weather === 'RAIN';
      const isSnow = weather === 'SNOW';
      const center = gridToIso(r + sr / 2, c + sc / 2);

      // 공통 접지 그림자 (바닥 평면 러그 제외)
      if (id !== 'deco_zone_03') {
        ctx.save();
        traceDiamond(ctx, r + 0.06, c + 0.06, sr - 0.12, sc - 0.12);
        ctx.fillStyle = 'rgba(58, 36, 20, 0.18)';
        ctx.fill();
        ctx.restore();
      }

      // 1) 스트링 라이트 우드 펜스 (1×2)
      if (id === 'deco_zone_01') {
        const posts = [
          gridToIso(r + 0.5, c + 0.15),
          gridToIso(r + 0.5, c + 1.0),
          gridToIso(r + 0.5, c + 1.85)
        ];
        // 가로 원목 레일 2단
        [10, 19].forEach((hOff) => {
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 5.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(posts[0].x, posts[0].y - hOff);
          ctx.lineTo(posts[2].x, posts[2].y - hOff);
          ctx.stroke();

          ctx.strokeStyle = '#D99E62';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(posts[0].x, posts[0].y - hOff);
          ctx.lineTo(posts[2].x, posts[2].y - hOff);
          ctx.stroke();
        });

        // 3개 원목 기둥
        posts.forEach((p, idx) => {
          const ph = idx === 1 ? 34 : 36;
          ctx.fillStyle = 'rgba(54, 32, 16, 0.28)';
          ctx.beginPath();
          ctx.ellipse(p.x, p.y + 1, 6, 3, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#B87C44';
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(p.x - 3.5, p.y - ph, 7, ph, 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#E5B278';
          ctx.fillRect(p.x - 2.3, p.y - ph + 1, 2.2, ph - 2);
        });

        // 전구 스트링 와이어 + 따뜻한 알전구 (야간/노을/비 날씨엔 밝게 발광!)
        const glowBoost = phase === 'night' ? 1.35 : isWarmLit ? 1.1 : 0.72;
        for (let seg = 0; seg < 2; seg++) {
          const a = posts[seg];
          const b = posts[seg + 1];
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2 - 26;
          ctx.strokeStyle = '#3B2518';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y - 33);
          ctx.quadraticCurveTo(mx, my, b.x, b.y - 33);
          ctx.stroke();

          for (let k = 1; k <= 4; k++) {
            const t = k / 5;
            const bx = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * mx + t * t * b.x;
            const by = (1 - t) * (1 - t) * (a.y - 33) + 2 * (1 - t) * t * my + t * t * (b.y - 33);
            const tw = 0.78 + 0.22 * Math.sin(ts * 0.005 + seg * 2.1 + k * 0.9);
            const rHalo = (isWarmLit ? 11.5 : 7.5) * glowBoost;
            const halo = ctx.createRadialGradient(bx, by + 2, 1, bx, by + 2, rHalo);
            halo.addColorStop(0, `rgba(255, 248, 185, ${(0.95 * tw).toFixed(2)})`);
            halo.addColorStop(0.45, `rgba(255, 212, 92, ${(0.45 * tw).toFixed(2)})`);
            halo.addColorStop(1, 'rgba(255, 190, 50, 0)');
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(bx, by + 2, rHalo, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#FFF9C8';
            ctx.strokeStyle = '#8C5B1A';
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.arc(bx, by + 2, 2.3, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
        return;
      }

      // 2) 진안 메타세콰이어 화단 (1×2)
      if (id === 'deco_zone_02') {
        drawIsoBox(ctx, r + 0.14, c + 0.08, 0.72, 1.84, 11, {
          top: '#754D32',
          left: '#C6884E',
          right: '#A16834',
          strokeWidth: 1.7
        });
        // 화단 흙 & 테두리 목재
        traceDiamond(ctx, r + 0.22, c + 0.16, 0.56, 1.68);
        ctx.save();
        ctx.translate(0, -11);
        ctx.fillStyle = '#5B3D28';
        ctx.fill();
        ctx.restore();

        // 미니 메타세콰이어 가로수 3그루
        const trees = [
          { rr: r + 0.5, cc: c + 0.42, h: 36, w: 13 },
          { rr: r + 0.5, cc: c + 1.0, h: 46, w: 15.5 },
          { rr: r + 0.5, cc: c + 1.58, h: 38, w: 13.5 }
        ];
        trees.forEach((tr, idx) => {
          const tp = gridToIso(tr.rr, tr.cc);
          const sway = Math.sin(ts * 0.002 + idx * 1.4) * 1.2;
          // 기둥
          ctx.fillStyle = '#7A4C2C';
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.4;
          ctx.fillRect(tp.x - 2.5, tp.y - 20, 5, 11);
          ctx.strokeRect(tp.x - 2.5, tp.y - 20, 5, 11);
          // 3단 원뿔 수관
          const tiers = [
            { yOff: 18, h: tr.h * 0.48, w: tr.w, col: '#3B7A47' },
            { yOff: 28, h: tr.h * 0.44, w: tr.w * 0.82, col: '#4E9456' },
            { yOff: 38, h: tr.h * 0.36, w: tr.w * 0.58, col: '#69B368' }
          ];
          tiers.forEach((lv, ti) => {
            ctx.fillStyle = lv.col;
            ctx.beginPath();
            ctx.moveTo(tp.x + sway * (ti + 1) * 0.4, tp.y - lv.yOff - lv.h);
            ctx.lineTo(tp.x - lv.w, tp.y - lv.yOff);
            ctx.quadraticCurveTo(tp.x, tp.y - lv.yOff + 4, tp.x + lv.w, tp.y - lv.yOff);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          });
          // 함박눈 날씨 설경 포인트
          if (isSnow) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
            ctx.beginPath();
            ctx.moveTo(tp.x + sway * 1.2, tp.y - 38 - tr.h * 0.36);
            ctx.lineTo(tp.x - tr.w * 0.36, tp.y - 38 - tr.h * 0.14);
            ctx.quadraticCurveTo(tp.x, tp.y - 38 - tr.h * 0.08, tp.x + tr.w * 0.36, tp.y - 38 - tr.h * 0.14);
            ctx.closePath();
            ctx.fill();
          }
        });
        return;
      }

      // 3) 인조잔디 피크닉 매트 (2×2 바닥 러그 + 체크 담요 + 피크닉 바구니 + 미니 화분 2개)
      if (id === 'deco_zone_03') {
        traceDiamond(ctx, r + 0.05, c + 0.05, 1.9, 1.9);
        const turfG = ctx.createLinearGradient(center.x - 40, center.y - 22, center.x + 40, center.y + 22);
        turfG.addColorStop(0, isSnow ? '#A6C9B0' : '#7BC46E');
        turfG.addColorStop(1, isSnow ? '#8FB89A' : '#5EA853');
        ctx.fillStyle = turfG;
        ctx.fill();
        ctx.strokeStyle = '#3B6E35';
        ctx.lineWidth = 2;
        ctx.stroke();

        // 잔디 결 줄무늬
        ctx.save();
        traceDiamond(ctx, r + 0.05, c + 0.05, 1.9, 1.9);
        ctx.clip();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
        for (let i = 0; i < 4; i += 2) {
          traceDiamond(ctx, r + 0.05 + i * 0.48, c + 0.05, 0.48, 1.9);
          ctx.fill();
        }
        ctx.restore();

        // 아기자기한 크림-코랄 피크닉 매트
        traceDiamond(ctx, r + 0.48, c + 0.42, 1.05, 1.12);
        ctx.fillStyle = '#FFF5E1';
        ctx.fill();
        ctx.strokeStyle = '#D96B52';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // 체크 패턴 라인
        const pA = gridToIso(r + 0.48, c + 0.98);
        const pB = gridToIso(r + 1.53, c + 0.98);
        const pC = gridToIso(r + 1.0, c + 0.42);
        const pD = gridToIso(r + 1.0, c + 1.54);
        ctx.strokeStyle = 'rgba(229, 115, 92, 0.45)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(pA.x, pA.y); ctx.lineTo(pB.x, pB.y);
        ctx.moveTo(pC.x, pC.y); ctx.lineTo(pD.x, pD.y);
        ctx.stroke();

        // 라탄 피크닉 바구니 + 미니 화분 2개
        drawIsoBox(ctx, r + 0.72, c + 0.75, 0.42, 0.52, 8, {
          top: '#E0AC69', left: '#C28A48', right: '#A16E32', strokeWidth: 1.4
        });
        this.drawMiniFlowerPot(ctx, r + 0.32, c + 0.34, '#FF8FA3', false);
        this.drawMiniFlowerPot(ctx, r + 1.65, c + 1.65, '#FFD43B', false);
        return;
      }

      // 4) 고원 감성 캠핑 피크닉 존 (3×3 — 우드 롤테이블 + 로우 체어 2 + 베이지 미니 타프 + 감성 랜턴)
      if (id === 'deco_zone_04') {
        // 캠핑 그라운드 매트
        traceDiamond(ctx, r + 0.16, c + 0.16, 2.68, 2.68);
        ctx.fillStyle = '#E8D9BE';
        ctx.fill();
        ctx.strokeStyle = '#9C7E58';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // 로우 캠핑 체어 2개 (좌상 & 우하)
        const drawCampChair = (cr, cc, clothColor) => {
          drawIsoBox(ctx, cr, cc, 0.52, 0.58, 7, {
            top: clothColor, left: '#8E623B', right: '#6F4929', strokeWidth: 1.4
          });
          drawIsoBox(ctx, cr - 0.08, cc, 0.14, 0.58, 15, {
            top: clothColor, left: clothColor, right: '#A8967A', strokeWidth: 1.4
          });
        };
        drawCampChair(r + 0.62, c + 0.48, '#F4EAD2');
        drawCampChair(r + 1.85, c + 1.72, '#8CA884');

        // 중앙 우드 롤테이블 + 주전자·머그컵 2개
        drawIsoBox(ctx, r + 1.15, c + 1.05, 0.75, 0.95, 11, {
          top: '#E3AE72', left: '#BF8448', right: '#9C6631', strokeWidth: 1.6
        });
        const tblP = gridToIso(r + 1.5, c + 1.5);
        ctx.fillStyle = '#FFFDF7';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(tblP.x - 6, tblP.y - 13, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(tblP.x + 6, tblP.y - 11, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // 드립 주전자
        ctx.fillStyle = '#506470';
        ctx.beginPath(); ctx.roundRect(tblP.x - 2, tblP.y - 18, 6, 6, 2); ctx.fill(); ctx.stroke();

        // 타프 기둥 4개 + 베이지 미니 타프 캐노피 (아치형 천막)
        const pNW = gridToIso(r + 0.25, c + 0.25);
        const pNE = gridToIso(r + 0.25, c + 2.75);
        const pSE = gridToIso(r + 2.75, c + 2.75);
        const pSW = gridToIso(r + 2.75, c + 0.25);
        const ridgeTop = gridToIso(r + 1.45, c + 1.45);
        const tarpH = 44;

        // 기둥
        [pNW, pNE, pSW, pSE].forEach((p, idx) => {
          const ph = idx < 2 ? tarpH + 6 : tarpH - 4;
          ctx.strokeStyle = '#6B4423';
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - ph); ctx.stroke();
        });

        // 타프 천막 본체 (부드러운 베이지-크림 캔버스)
        ctx.fillStyle = 'rgba(246, 234, 206, 0.92)';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(pNW.x, pNW.y - tarpH - 6);
        ctx.quadraticCurveTo(ridgeTop.x, ridgeTop.y - tarpH - 18, pNE.x, pNE.y - tarpH - 6);
        ctx.quadraticCurveTo((pNE.x + pSE.x) / 2 - 4, (pNE.y + pSE.y) / 2 - tarpH + 6, pSE.x, pSE.y - tarpH + 4);
        ctx.quadraticCurveTo(ridgeTop.x, ridgeTop.y - tarpH - 8, pSW.x, pSW.y - tarpH + 4);
        ctx.quadraticCurveTo((pNW.x + pSW.x) / 2 + 4, (pNW.y + pSW.y) / 2 - tarpH + 6, pNW.x, pNW.y - tarpH - 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 타프 중앙 능선 라인 + 매달린 감성 랜턴
        ctx.strokeStyle = 'rgba(138, 104, 68, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(pNW.x, pNW.y - tarpH - 6);
        ctx.lineTo(pSE.x, pSE.y - tarpH + 4);
        ctx.stroke();

        const lx = ridgeTop.x + Math.sin(ts * 0.003) * 1.5;
        const ly = ridgeTop.y - tarpH + 4;
        ctx.strokeStyle = '#4A3123';
        ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.moveTo(ridgeTop.x, ridgeTop.y - tarpH - 8); ctx.lineTo(lx, ly); ctx.stroke();
        const lanGlow = ctx.createRadialGradient(lx, ly + 4, 2, lx, ly + 4, isWarmLit ? 26 : 14);
        lanGlow.addColorStop(0, 'rgba(255, 245, 175, 0.92)');
        lanGlow.addColorStop(0.5, 'rgba(255, 198, 84, 0.35)');
        lanGlow.addColorStop(1, 'rgba(255, 180, 40, 0)');
        ctx.fillStyle = lanGlow;
        ctx.beginPath(); ctx.arc(lx, ly + 4, isWarmLit ? 26 : 14, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#FFE484';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.roundRect(lx - 3.5, ly, 7, 8, 2); ctx.fill(); ctx.stroke();
        return;
      }

      // 5) 불멍 화로대 & 통나무 스툴 (2×2 — 모닥불 파티클·불빛 애니메이션 + 통나무 스툴 3개)
      if (id === 'deco_zone_05') {
        // 야간/노을 따뜻한 화로 바닥 불빛 풀
        const pulse = 0.84 + 0.16 * Math.sin(ts * 0.008);
        const fireR = isWarmLit ? 54 : 36;
        const fGlow = ctx.createRadialGradient(center.x, center.y - 4, 4, center.x, center.y - 4, fireR);
        fGlow.addColorStop(0, `rgba(255, 168, 56, ${(isWarmLit ? 0.55 : 0.28) * pulse})`);
        fGlow.addColorStop(0.6, `rgba(255, 118, 32, ${(isWarmLit ? 0.22 : 0.1) * pulse})`);
        fGlow.addColorStop(1, 'rgba(255, 90, 20, 0)');
        ctx.fillStyle = fGlow;
        ctx.beginPath(); ctx.ellipse(center.x, center.y - 2, fireR, fireR * 0.55, 0, 0, Math.PI * 2); ctx.fill();

        // 통나무 스툴 3개
        const drawLogStool = (lr, lc) => {
          const lp = gridToIso(lr, lc);
          ctx.fillStyle = '#7D4E2B';
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(lp.x - 7.5, lp.y - 10, 15, 11, 3);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#E8C594';
          ctx.beginPath();
          ctx.ellipse(lp.x, lp.y - 10, 7.5, 4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = 'rgba(130, 82, 42, 0.5)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(lp.x, lp.y - 10, 4, 2, 0, 0, Math.PI * 2);
          ctx.stroke();
        };
        drawLogStool(r + 0.35, c + 1.15);
        drawLogStool(r + 1.35, c + 0.35);
        drawLogStool(r + 1.58, c + 1.55);

        // 중앙 화강암 돌 화로대 링 + 장작
        ctx.fillStyle = '#7B8085';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 8; i++) {
          const ang = (Math.PI * 2 * i) / 8;
          const sx = center.x + Math.cos(ang) * 14;
          const sy = center.y + Math.sin(ang) * 7.5;
          ctx.beginPath(); ctx.ellipse(sx, sy, 5.2, 3.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
        // 교차 장작
        ctx.strokeStyle = '#543018';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(center.x - 9, center.y + 1); ctx.lineTo(center.x + 9, center.y - 4);
        ctx.moveTo(center.x - 8, center.y - 4); ctx.lineTo(center.x + 8, center.y + 1);
        ctx.stroke();

        // 애니메이션 일렁이는 모닥불 불꽃 3겹
        const sway1 = Math.sin(ts * 0.011) * 2.5;
        const sway2 = Math.cos(ts * 0.014) * 2.0;
        const fH = 21 + Math.sin(ts * 0.013) * 3;
        ctx.fillStyle = '#FF6B2B';
        ctx.beginPath();
        ctx.moveTo(center.x - 9, center.y - 1);
        ctx.quadraticCurveTo(center.x - 10, center.y - fH * 0.7, center.x + sway1, center.y - fH);
        ctx.quadraticCurveTo(center.x + 10, center.y - fH * 0.7, center.x + 9, center.y - 1);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#FFB627';
        ctx.beginPath();
        ctx.moveTo(center.x - 6, center.y - 1);
        ctx.quadraticCurveTo(center.x - 6, center.y - fH * 0.55, center.x + sway2, center.y - fH * 0.78);
        ctx.quadraticCurveTo(center.x + 6, center.y - fH * 0.55, center.x + 6, center.y - 1);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#FFF5B8';
        ctx.beginPath();
        ctx.ellipse(center.x, center.y - 5, 3.8, 5, 0, 0, Math.PI * 2);
        ctx.fill();

        // 위로 피어오르는 모닥불 불티 파티클 5개
        for (let i = 0; i < 5; i++) {
          const prog = ((ts * 0.00075 + i * 0.21) % 1);
          const ex = center.x + Math.sin(prog * 7 + i * 2.1) * 8;
          const ey = center.y - 14 - prog * 34;
          ctx.fillStyle = `rgba(255, 220, 110, ${(1 - prog).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(ex, ey, 1.8 * (1 - prog * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
        return;
      }

      // 6) 우드 퍼걸러 평상 쉼터 (3×3 — 지붕형 원목 파고라 + 패브릭 쿠션 평상 + 찻상)
      if (id === 'deco_zone_06') {
        // 원목 평상 단상
        drawIsoBox(ctx, r + 0.22, c + 0.22, 2.56, 2.56, 10, {
          top: '#E5B47C', left: '#BD8148', right: '#9B6532', strokeWidth: 1.8
        });
        // 패브릭 방석 쿠션 4개 + 중앙 원목 찻상
        const cushions = [
          { cr: r + 0.72, cc: c + 0.72, col: '#F5E7CF' },
          { cr: r + 0.72, cc: c + 1.88, col: '#E89B7C' },
          { cr: r + 1.88, cc: c + 0.72, col: '#E89B7C' },
          { cr: r + 1.88, cc: c + 1.88, col: '#F5E7CF' }
        ];
        cushions.forEach((cu) => {
          const cp = gridToIso(cu.cr, cu.cc);
          ctx.fillStyle = cu.col;
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(cp.x, cp.y - 11, 12, 6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
        // 중앙 낮은 원목 찻상
        drawIsoBox(ctx, r + 1.15, c + 1.15, 0.7, 0.7, 15, {
          top: '#B8763C', left: '#945B29', right: '#78481F', strokeWidth: 1.5
        });

        // 4개 모서리 원목 파고라 기둥
        const corners = [
          gridToIso(r + 0.28, c + 0.28),
          gridToIso(r + 0.28, c + 2.72),
          gridToIso(r + 2.72, c + 2.72),
          gridToIso(r + 2.72, c + 0.28)
        ];
        const postH = 54;
        corners.forEach((p) => {
          ctx.fillStyle = '#9E6230';
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.6;
          ctx.fillRect(p.x - 3.5, p.y - postH, 7, postH - 8);
          ctx.strokeRect(p.x - 3.5, p.y - postH, 7, postH - 8);
        });

        // 퍼걸러 상단 외곽 보 + 슬랫 지붕 서까래 6줄
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 6;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(corners[0].x, corners[0].y - postH);
        ctx.lineTo(corners[1].x, corners[1].y - postH);
        ctx.lineTo(corners[2].x, corners[2].y - postH);
        ctx.lineTo(corners[3].x, corners[3].y - postH);
        ctx.closePath();
        ctx.stroke();

        ctx.strokeStyle = '#C98A4E';
        ctx.lineWidth = 3.6;
        ctx.stroke();

        for (let k = 1; k <= 5; k++) {
          const t = k / 6;
          const aX = corners[0].x + (corners[3].x - corners[0].x) * t;
          const aY = corners[0].y + (corners[3].y - corners[0].y) * t - postH;
          const bX = corners[1].x + (corners[2].x - corners[1].x) * t;
          const bY = corners[1].y + (corners[2].y - corners[1].y) * t - postH;
          ctx.strokeStyle = '#8F5627';
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(aX, aY); ctx.lineTo(bX, bY); ctx.stroke();
        }
        // 야간/노을 퍼걸러 앞보 은은한 꼬마전구
        if (isWarmLit) {
          for (let k = 1; k <= 5; k++) {
            const t = k / 6;
            const bx = corners[3].x + (corners[2].x - corners[3].x) * t;
            const by = corners[3].y + (corners[2].y - corners[3].y) * t - postH + 3;
            const tw = 0.78 + 0.22 * Math.sin(ts * 0.005 + k);
            const g = ctx.createRadialGradient(bx, by, 1, bx, by, 10);
            g.addColorStop(0, `rgba(255, 245, 180, ${(0.9 * tw).toFixed(2)})`);
            g.addColorStop(1, 'rgba(255, 200, 80, 0)');
            ctx.fillStyle = g;
            ctx.beginPath(); ctx.arc(bx, by, 10, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#FFF7C2';
            ctx.beginPath(); ctx.arc(bx, by, 2, 0, Math.PI * 2); ctx.fill();
          }
        }
        return;
      }

      // 7) 로스터리 원두 오크통 진열대 (2×1 — 빈티지 오크통 2개 + 황마 원두 자루 + 핸드밀)
      if (id === 'deco_zone_07') {
        drawIsoBox(ctx, r + 0.08, c + 0.08, 1.84, 0.84, 5, {
          top: '#D49A62', left: '#AE753E', right: '#8C5B2C', strokeWidth: 1.5
        });
        const drawBarrel = (br, bc) => {
          const bp = gridToIso(br, bc);
          ctx.fillStyle = '#9C5E31';
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(bp.x - 10, bp.y - 25, 20, 22, 6);
          ctx.fill();
          ctx.stroke();
          // 철제 띠 2줄
          ctx.strokeStyle = '#3C3532';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(bp.x - 9.5, bp.y - 19); ctx.lineTo(bp.x + 9.5, bp.y - 19);
          ctx.moveTo(bp.x - 9.5, bp.y - 10); ctx.lineTo(bp.x + 9.5, bp.y - 10);
          ctx.stroke();
          // 오크통 상판
          ctx.fillStyle = '#C98A52';
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.ellipse(bp.x, bp.y - 24, 9.5, 4.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          return bp;
        };
        const b1 = drawBarrel(r + 0.52, c + 0.5);
        drawBarrel(r + 1.25, c + 0.48);

        // 첫 번째 오크통 위 클래식 황동 핸드밀
        ctx.fillStyle = '#7A4824';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.3;
        ctx.fillRect(b1.x - 4.5, b1.y - 31, 9, 7);
        ctx.strokeRect(b1.x - 4.5, b1.y - 31, 9, 7);
        ctx.fillStyle = '#E5B94E';
        ctx.beginPath(); ctx.arc(b1.x, b1.y - 32, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        // 앞쪽 황마 원두 자루 (갈색 원두 가득!)
        const sp = gridToIso(r + 1.66, c + 0.62);
        ctx.fillStyle = '#C9A875';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y - 10, 9, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#4B2B17';
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y - 17, 6.2, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      // 8) 통기타 버스킹 미니 무대 (2×3 — 우드 단상 + 어쿠스틱 기타 + 빈티지 앰프 + 스탠드 마이크 + 음표)
      if (id === 'deco_zone_08') {
        drawIsoBox(ctx, r + 0.12, c + 0.1, 1.76, 2.8, 12, {
          top: '#CFA06A', left: '#8E582C', right: '#6F421E', strokeWidth: 1.8
        });
        // 무대 앞쪽 따뜻한 풋라이트 4개
        for (let k = 0; k < 4; k++) {
          const fp = gridToIso(r + 1.84, c + 0.45 + k * 0.7);
          const lg = ctx.createRadialGradient(fp.x, fp.y - 12, 1, fp.x, fp.y - 12, isWarmLit ? 12 : 7);
          lg.addColorStop(0, 'rgba(255, 240, 165, 0.92)');
          lg.addColorStop(1, 'rgba(255, 196, 80, 0)');
          ctx.fillStyle = lg;
          ctx.beginPath(); ctx.arc(fp.x, fp.y - 12, isWarmLit ? 12 : 7, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#FFE484';
          ctx.beginPath(); ctx.arc(fp.x, fp.y - 12, 2.2, 0, Math.PI * 2); ctx.fill();
        }

        // 무대 뒷편 'LIVE' 간판 보드
        const bkL = gridToIso(r + 0.25, c + 0.65);
        const bkR = gridToIso(r + 0.25, c + 2.35);
        ctx.strokeStyle = '#4A3123';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bkL.x, bkL.y - 12); ctx.lineTo(bkL.x, bkL.y - 42);
        ctx.moveTo(bkR.x, bkR.y - 12); ctx.lineTo(bkR.x, bkR.y - 42);
        ctx.stroke();
        ctx.fillStyle = '#3B2820';
        ctx.strokeStyle = '#D99E5B';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bkL.x - 2, bkL.y - 42);
        ctx.lineTo(bkR.x + 2, bkR.y - 42);
        ctx.lineTo(bkR.x + 2, bkR.y - 26);
        ctx.lineTo(bkL.x - 2, bkL.y - 26);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 빈티지 트위드 기타 앰프 스피커 (우측 뒤)
        drawIsoBox(ctx, r + 0.55, c + 2.05, 0.55, 0.55, 19, {
          top: '#C78E48', left: '#A67236', right: '#855825', strokeWidth: 1.5
        });

        // 어쿠스틱 통기타 & 스탠드 (좌측)
        const gp = gridToIso(r + 0.95, c + 0.78);
        ctx.fillStyle = '#E0974A';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(gp.x, gp.y - 19, 6.5, 8.5, -0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#3B2416';
        ctx.beginPath(); ctx.arc(gp.x, gp.y - 20, 2.3, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#6B4223';
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(gp.x - 2, gp.y - 26); ctx.lineTo(gp.x - 6, gp.y - 41); ctx.stroke();

        // 중앙 스탠드 마이크
        const mp = gridToIso(r + 1.25, c + 1.48);
        ctx.strokeStyle = '#3A3A3A';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(mp.x, mp.y - 12); ctx.lineTo(mp.x, mp.y - 36); ctx.stroke();
        ctx.fillStyle = '#CFD6DC';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(mp.x, mp.y - 38, 3.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        // 떠다니는 애니메이션 음표 (♪ ♫)
        for (let i = 0; i < 2; i++) {
          const prog = ((ts * 0.00045 + i * 0.5) % 1);
          const nx = mp.x + (i === 0 ? -10 : 12) + Math.sin(prog * 5) * 4;
          const ny = mp.y - 42 - prog * 22;
          ctx.fillStyle = `rgba(255, 212, 59, ${(1 - prog).toFixed(2)})`;
          ctx.font = '900 12px "Noto Sans KR", sans-serif';
          ctx.fillText(i === 0 ? '♪' : '♫', nx, ny);
        }
        return;
      }

      // 9) 힙망이 시그니처 포토존 (2×2 — 대형 힙망이 스태추 + 포토 스팟 아치 & 안내판)
      if (id === 'deco_zone_09') {
        // 포토존 원목 단상 + 핑크 레드카펫 러그
        drawIsoBox(ctx, r + 0.15, c + 0.15, 1.7, 1.7, 6, {
          top: '#FCE3EA', left: '#D48A9E', right: '#B56D82', strokeWidth: 1.6
        });
        // 뒷편 꽃 장식 아치 프레임
        ctx.strokeStyle = '#8F5B34';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(center.x, center.y - 24, 24, Math.PI, Math.PI * 2);
        ctx.stroke();
        ['#FF8FA3', '#FFD43B', '#A3D977', '#FF8FA3'].forEach((fc, idx) => {
          const ang = Math.PI + (Math.PI * (idx + 0.5)) / 4;
          ctx.fillStyle = fc;
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(center.x + Math.cos(ang) * 24, center.y - 24 + Math.sin(ang) * 24, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });

        // 대형 힙망이 스태추 (기존 힙망이 PNG가 있으면 대형 스태추로, 없으면 커스텀 마스코트 드로잉!)
        const hipPng = SpriteLoader.get(ASSET_PATHS.furniture.hipmangi_standee);
        if (hipPng) {
          const tw = 56;
          const th = Math.round((hipPng.height / hipPng.width) * tw);
          ctx.drawImage(hipPng, Math.round(center.x - tw / 2), Math.round(center.y - th + 2), tw, th);
        } else {
          ctx.fillStyle = '#FFE394';
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.arc(center.x, center.y - 22, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#FF8FA3';
          ctx.beginPath(); ctx.arc(center.x - 6, center.y - 20, 2.5, 0, Math.PI * 2); ctx.arc(center.x + 6, center.y - 20, 2.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = OUTLINE;
          ctx.beginPath(); ctx.arc(center.x - 4, center.y - 24, 1.7, 0, Math.PI * 2); ctx.arc(center.x + 4, center.y - 24, 1.7, 0, Math.PI * 2); ctx.fill();
        }

        // 앞쪽 'PHOTO' 미니 안내판
        const sp = gridToIso(r + 1.65, c + 1.55);
        ctx.fillStyle = '#FFFDF7';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.roundRect(sp.x - 11, sp.y - 20, 22, 13, 3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#E04878';
        ctx.font = '900 7.5px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('PHOTO', sp.x, sp.y - 11);
        ctx.textAlign = 'left';

        // 반짝이는 하트/별 포인트
        const spk = 0.5 + 0.5 * Math.sin(ts * 0.006);
        ctx.fillStyle = `rgba(255, 110, 150, ${spk.toFixed(2)})`;
        ctx.font = '900 11px "Noto Sans KR", sans-serif';
        ctx.fillText('♥', center.x + 17, center.y - 40 - spk * 4);
        return;
      }

      // 10) 미니 커피부릉 포토 부스 (2×3 — 옐로우/크림 미니 트레일러 픽업 오브제 & 입간판)
      if (id === 'deco_zone_10') {
        // 트레일러 본체 하부 (옐로우)
        drawIsoBox(ctx, r + 0.22, c + 0.25, 1.38, 2.35, 18, {
          top: '#FFF7DF', left: '#FFD43B', right: '#E5B21E', strokeWidth: 1.9
        });
        // 상단 크림색 루프 캐빈 (하부 본체 위로 정확히 적층!)
        ctx.save();
        ctx.translate(0, -18);
        drawIsoBox(ctx, r + 0.28, c + 0.32, 1.26, 2.2, 10, {
          top: '#FFFDF7', left: '#FFF3D6', right: '#EAD6B0', strokeWidth: 1.7
        });
        ctx.restore();

        // 서빙 해치창 (야간/노을/비 날씨엔 내부 따뜻한 조명 점등 + 바닥 빛 퍼짐!)
        const wL = gridToIso(r + 1.62, c + 0.65);
        const wR = gridToIso(r + 1.62, c + 1.95);
        if (isWarmLit) {
          const wg = ctx.createRadialGradient((wL.x + wR.x) / 2, (wL.y + wR.y) / 2 - 4, 4, (wL.x + wR.x) / 2, (wL.y + wR.y) / 2 + 4, 34);
          wg.addColorStop(0, 'rgba(255, 232, 145, 0.52)');
          wg.addColorStop(1, 'rgba(255, 200, 80, 0)');
          ctx.fillStyle = wg;
          ctx.beginPath();
          ctx.ellipse((wL.x + wR.x) / 2, (wL.y + wR.y) / 2 + 2, 34, 16, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = isWarmLit ? '#FFE27A' : '#4E392C';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(wL.x, wL.y - 23);
        ctx.lineTo(wR.x, wR.y - 23);
        ctx.lineTo(wR.x, wR.y - 10);
        ctx.lineTo(wL.x, wL.y - 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 오픈 해치 줄무늬 어닝 차양
        ctx.fillStyle = '#FF9F2E';
        ctx.beginPath();
        ctx.moveTo(wL.x - 2, wL.y - 25);
        ctx.lineTo(wR.x + 2, wR.y - 25);
        ctx.lineTo(wR.x + 9, wR.y - 18);
        ctx.lineTo(wL.x + 5, wL.y - 18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 바퀴 2개 (앞면 하단)
        [gridToIso(r + 1.62, c + 0.85), gridToIso(r + 1.62, c + 1.95)].forEach((wp) => {
          ctx.fillStyle = '#332C2A';
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.ellipse(wp.x, wp.y - 2, 7.5, 5.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#FFF5D6';
          ctx.beginPath(); ctx.ellipse(wp.x, wp.y - 2, 3.2, 2.3, 0, 0, Math.PI * 2); ctx.fill();
        });

        // 루프탑 'BREW' 간판 + 앞쪽 미니 A형 입간판
        const roofC = gridToIso(r + 0.9, c + 1.4);
        ctx.fillStyle = '#4A3123';
        ctx.strokeStyle = '#FFD43B';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.roundRect(roofC.x - 22, roofC.y - 40, 44, 13, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFE484';
        ctx.font = '900 8px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('☕ VROOM', roofC.x, roofC.y - 31);
        ctx.textAlign = 'left';

        const signP = gridToIso(r + 1.72, c + 2.65);
        ctx.fillStyle = '#3B3532';
        ctx.strokeStyle = '#B57B45';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(signP.x - 7, signP.y - 18, 14, 16, 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFE48C';
        ctx.fillRect(signP.x - 4, signP.y - 13, 8, 2);
      }
    },

    drawMiniFlowerPot(ctx, row, col, flowerColor, big = false) {
      const pt = gridToIso(row, col);
      const s = big ? 1.25 : 0.9;
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.scale(s, s);
      ctx.fillStyle = '#D48A62';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-7, -10); ctx.lineTo(7, -10); ctx.lineTo(5, 1); ctx.lineTo(-5, 1);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      ctx.fillStyle = '#5CA364';
      ctx.beginPath(); ctx.arc(0, -15, 8.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = flowerColor;
      ctx.beginPath(); ctx.arc(-4, -18, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(4, -17, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -21, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    },

    // Stage 0+ 커피 담당 대표 (char_barista_husband.png) — 핸드드립 바 & 본채 주문 시 통통 바운스 + ☕ 이펙트
    drawChibiBarista(ctx, row, col, ts, isHandDripMode = false) {
      const pt = gridToIso(row, col);
      const isActive = ts < this.husbandActiveUntil;
      const bob = isActive
        ? Math.abs(Math.sin(ts * 0.02)) * 5.5
        : isHandDripMode
          ? Math.sin(ts * 0.0055) * 1.8
          : Math.sin(ts * 0.005) * 1.4;
      const tilt = isHandDripMode ? Math.sin(ts * 0.0055) * 0.05 : 0;
      const sprite = SpriteLoader.get(ASSET_PATHS.characters.baristaHusband);

      ctx.save();
      ctx.translate(pt.x, pt.y);

      // 발밑 타원 그림자
      ctx.fillStyle = 'rgba(74, 49, 35, 0.24)';
      ctx.beginPath(); ctx.ellipse(0, 2, 13, 5.5, 0, 0, Math.PI * 2); ctx.fill();

      ctx.save();
      ctx.translate(0, -bob);
      if (tilt) ctx.rotate(tilt);
      if (sprite) {
        const h = 52;
        const w = Math.round((sprite.width / sprite.height) * h);
        ctx.drawImage(sprite, Math.round(-w / 2), -h + 3, w, h);
      } else {
        ctx.fillStyle = '#FFFDF7';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.roundRect(-8, -16, 16, 16, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#8C5E3C';
        ctx.beginPath(); ctx.roundRect(-6, -13, 12, 13, 3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFE4CE';
        ctx.beginPath(); ctx.arc(0, -24, 11.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();

      // 주문 처리 중 커피 아이콘 이펙트 말풍선
      if (isActive) {
        const floatY = -62 - Math.abs(Math.sin(ts * 0.015)) * 4;
        const label = isHandDripMode ? '☕ 핸드드립!' : '☕ 추출!';
        const bw = isHandDripMode ? 62 : 48;
        ctx.fillStyle = '#FFFDF7';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(-bw / 2, floatY, bw, 21, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = OUTLINE;
        ctx.font = '900 10.5px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, 0, floatY + 14.5);
        ctx.textAlign = 'left';
      }
      ctx.restore();
    },

    // Stage 0 핸드드립 부스 & Stage 3+ 야외 브런치 담당 사모님 (char_barista_wife.png)
    drawBaristaWife(ctx, row, col, ts, isHandDripMode = false) {
      const pt = gridToIso(row, col);
      const isActive = ts < this.wifeActiveUntil;
      const bob = isActive ? Math.abs(Math.sin(ts * 0.022)) * 5.5 : Math.sin(ts * 0.005 + 1.5) * 1.4;
      const sprite = SpriteLoader.get(ASSET_PATHS.characters.baristaWife);

      ctx.save();
      ctx.translate(pt.x, pt.y);

      // 발밑 타원 그림자
      ctx.fillStyle = 'rgba(74, 49, 35, 0.24)';
      ctx.beginPath(); ctx.ellipse(0, 2, 13, 5.5, 0, 0, Math.PI * 2); ctx.fill();

      ctx.save();
      ctx.translate(0, -bob);
      if (sprite) {
        const h = 50;
        const w = Math.round((sprite.width / sprite.height) * h);
        ctx.drawImage(sprite, Math.round(-w / 2), -h + 3, w, h);
      } else {
        ctx.fillStyle = '#FFF7EB';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.roundRect(-8, -16, 16, 16, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFE4CE';
        ctx.beginPath(); ctx.arc(0, -24, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();

      // 주문 처리 중 반짝 이펙트 말풍선
      if (isActive) {
        const floatY = -60 - Math.abs(Math.sin(ts * 0.015)) * 4;
        const label = isHandDripMode ? '✨ 정성 한잔!' : '🥪 브런치!';
        const bw = isHandDripMode ? 64 : 56;
        ctx.fillStyle = '#FFF4C7';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(-bw / 2, floatY, bw, 21, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = OUTLINE;
        ctx.font = '900 10.5px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, 0, floatY + 14.5);
        ctx.textAlign = 'left';
      }
      ctx.restore();
    },

    // Step 3 손님 4종 (young_woman / kid / hiker / senior) — Bobbing + 착석 포즈 + 가로 반전 + 그림자
    drawChibiGuest(ctx, g, ts) {
      const pt = gridToIso(g.r + 0.5, g.c + 0.5);
      const isSeated = g.state === 'drinking' && Boolean(g.seatTarget && g.seatTarget.isOutdoorFurn);
      const isWalking = g.state !== 'drinking' && g.state !== 'ordering' && g.state !== 'photo_pose';
      const bob = isWalking ? Math.abs(Math.sin(ts * 0.014 + g.uid)) * 4.5 : 0;
      const seatLiftY = isSeated ? -6 + Math.sin(ts * 0.004 + g.uid) * 0.8 : 0;
      const look = g.look;
      const sprite = SpriteLoader.getNamed(look.spriteKey);

      ctx.save();
      ctx.translate(pt.x, pt.y);

      // 발밑 반투명 타원 그림자 (의자 착석 시 의자 밑 잔잔한 그림자)
      ctx.fillStyle = isSeated ? 'rgba(74, 49, 35, 0.14)' : 'rgba(74, 49, 35, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, isSeated ? 0 : 2, (isSeated ? 9 : 11.5) - bob * 0.35, (isSeated ? 3.6 : 4.8) - bob * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();

      // 캐릭터 본체 (착석 시 의자 방석 높이로 살며시 올리고 무릎 접은 아담한 착석 비율 연출)
      ctx.save();
      ctx.translate(0, -bob + seatLiftY);
      if (isSeated) ctx.scale(1, 0.92);
      if (sprite) {
        const needFlip = (g.facing || 1) !== (look.naturalFacing || 1);
        if (needFlip) ctx.scale(-1, 1);
        const h = look.targetH || 48;
        const w = Math.round((sprite.width / sprite.height) * h);
        ctx.drawImage(sprite, Math.round(-w / 2), -h + 3, w, h);
      } else {
        // 로드 전 폴백 벡터 치비
        if (look.backpack) {
          ctx.fillStyle = look.backpack;
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.roundRect(5, -16, 7, 12, 3); ctx.fill(); ctx.stroke();
        }
        ctx.fillStyle = look.shirt;
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.roundRect(-7.5, -15, 15, 14, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = look.skin;
        ctx.beginPath(); ctx.arc(0, -23, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = look.hair;
        ctx.beginPath(); ctx.arc(0, -25.5, 11, Math.PI * 0.95, Math.PI * 2.05); ctx.fill(); ctx.stroke();
        ctx.fillStyle = OUTLINE;
        ctx.beginPath(); ctx.arc(-3.6, -22.5, 1.4, 0, Math.PI * 2); ctx.arc(3.6, -22.5, 1.4, 0, Math.PI * 2); ctx.fill();
      }
      // 진안 특색 단골 손님 8종 전용 모자·소품 배리에이션 오버레이
      if (g.regularDef && g.regularDef.accessory) {
        this.drawRegularAccessory(ctx, g.regularDef.accessory, -(look.targetH || 48) + 6);
      }
      ctx.restore();

      // 야외 음용(drinking) 연출: 테이블 좌석 착석 시엔 공중 부양 접시 없이 테이블 방향 따뜻한 김만 솔솔, 스탠딩 뷰에선 미니 잔 표시
      if (g.state === 'drinking') {
        const steamPhase = (ts * 0.004 + g.uid) % 1;
        const dirX = (g.facing || 1) * (isSeated ? 9 : 13);
        ctx.save();
        if (!isSeated) {
          ctx.fillStyle = '#FFFDF7';
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(dirX, -10, 7.5, 4.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#A16236';
          ctx.beginPath();
          ctx.arc(dirX, -11, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        // 솔솔 올라오는 따뜻한 커피 김
        ctx.strokeStyle = `rgba(255, 253, 247, ${0.85 * (1 - steamPhase)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(dirX, -18 - steamPhase * 7);
        ctx.quadraticCurveTo(dirX + 2.5, -21 - steamPhase * 7, dirX + 0.5, -25 - steamPhase * 7);
        ctx.stroke();
        ctx.restore();
      }

      // 둥근 크림색 말풍선 (주문/음용 중에는 퍼즐 2x2 시트에서 추출한 고화질 메뉴 아이콘 재사용!)
      if (g.bubbleIcon) {
        const headTop = -(look.targetH || 48) - bob;
        const isMenuBubble =
          (g.state === 'ordering' || g.state === 'to_seat' || g.state === 'drinking') &&
          g.menu &&
          g.menu.tileId;
        const menuIconCanvas =
          isMenuBubble && State.TileAtlas ? State.TileAtlas.getCanvas(g.menu.tileId) : null;
        const hasSub = Boolean(g.bubbleSub);

        if (menuIconCanvas) {
          ctx.font = '800 10px "Noto Sans KR", sans-serif';
          const textW = hasSub ? Math.ceil(ctx.measureText(g.bubbleSub).width) : 0;
          const iconSz = hasSub ? 20 : 22;
          const bw = hasSub ? Math.max(66, iconSz + textW + 18) : 34;
          const bh = hasSub ? 26 : 28;
          const by = headTop - bh - 6;

          ctx.fillStyle = '#FFFDF7';
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.roundRect(-bw / 2, by, bw, bh, 12);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-3.5, by + bh); ctx.lineTo(0, by + bh + 5); ctx.lineTo(3.5, by + bh);
          ctx.fillStyle = '#FFFDF7';
          ctx.fill();
          ctx.stroke();

          if (hasSub) {
            const ix = -bw / 2 + 6;
            const iy = by + Math.round((bh - iconSz) / 2);
            ctx.drawImage(menuIconCanvas, ix, iy, iconSz, iconSz);
            ctx.fillStyle = OUTLINE;
            ctx.textAlign = 'left';
            ctx.fillText(g.bubbleSub, ix + iconSz + 4, by + 16.5);
          } else {
            ctx.drawImage(menuIconCanvas, -iconSz / 2, by + Math.round((bh - iconSz) / 2), iconSz, iconSz);
          }
        } else {
          const bw = hasSub ? 56 : 28;
          const bh = 22;
          const by = headTop - 26;
          ctx.fillStyle = '#FFFDF7';
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.roundRect(-bw / 2, by, bw, bh, 11);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-3, by + bh); ctx.lineTo(0, by + bh + 5); ctx.lineTo(3, by + bh);
          ctx.fillStyle = '#FFFDF7';
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = g.bubbleIcon === '♥' ? '#E55B82' : OUTLINE;
          ctx.font = '800 11px "Noto Sans KR", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(hasSub ? `${g.bubbleIcon} ${g.bubbleSub}` : g.bubbleIcon, 0, by + 15);
          ctx.textAlign = 'left';
        }
      }

      // A) 클릭 가능한 반짝이는 터치 보상 배지 (💛 팁! / 🫘 원두 선물! / 📸 포토 칭찬!)
      const headTopY = -(look.targetH || 48) - bob;
      if (g.giftBadge && ts < g.giftBadge.expiresAt) {
        const floatBob = Math.sin(ts * 0.008 + g.uid) * 3;
        ctx.font = '900 10px "Noto Sans KR", sans-serif';
        const gw = Math.max(58, Math.ceil(ctx.measureText(g.giftBadge.label).width) + 16);
        const gh = 22;
        const gy = headTopY - (g.bubbleIcon ? 54 : 28) + floatBob;

        ctx.save();
        ctx.shadowColor = g.giftBadge.type === 'photo' ? 'rgba(255, 107, 157, 0.75)' : 'rgba(255, 208, 40, 0.8)';
        ctx.shadowBlur = 10 + Math.sin(ts * 0.01) * 3;
        ctx.fillStyle =
          g.giftBadge.type === 'beans'
            ? '#FFE8A3'
            : g.giftBadge.type === 'photo'
              ? '#FFD6E7'
              : '#FFF08A';
        ctx.strokeStyle = '#5C3310';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-gw / 2, gy, gw, gh, 11);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;

        ctx.fillStyle = '#3B1E0A';
        ctx.textAlign = 'center';
        ctx.fillText(g.giftBadge.label, 0, gy + 14.5);
        ctx.textAlign = 'left';
        ctx.restore();

        // 일반 감상 모드 터치용 월드 히트박스 등록
        if (!this.decorateMode) {
          this.guestGiftHits.push({
            guest: g,
            x1: pt.x - gw / 2 - 8,
            y1: pt.y + gy - 8,
            x2: pt.x + gw / 2 + 8,
            y2: pt.y + gy + gh + 28
          });
        }
      } else if (g.chatBubble && ts - g.chatBubble.startTs < g.chatBubble.durationMs) {
        // B) 구조물 반응 & 실시간 라운지 채팅 말풍선 (동시 1개, 2.5초, 머리 위 12px, 최대 45vw, 2줄 클램프, 간판 회피 + 좌우 클램프)
        const elapsed = ts - g.chatBubble.startTs;
        const remain = g.chatBubble.durationMs - elapsed;
        const alpha = elapsed < 180 ? elapsed / 180 : remain < 420 ? Math.max(0, remain / 420) : 1;
        const isLive = Boolean(g.chatBubble.isLiveChat);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = isLive ? '900 9.6px "Noto Sans KR", sans-serif' : '800 9.4px "Noto Sans KR", sans-serif';
        const dpr = window.devicePixelRatio || 1;
        const m = typeof ctx.getTransform === 'function' ? ctx.getTransform() : { a: dpr, e: 0 };
        const cssScaleX = Math.max(0.25, Math.abs(m.a) / dpr);
        const maxCssW = Math.max(120, Math.min(230, (window.innerWidth || 360) * 0.45));
        const maxW = Math.max(96, Math.floor(maxCssW / cssScaleX));
        const lines = this.wrapBubbleLines(ctx, g.chatBubble.text, maxW - 18, 2);
        const widest = lines.reduce((acc, ln) => Math.max(acc, ctx.measureText(ln).width), 0);
        const cw = Math.min(maxW, Math.max(76, Math.ceil(widest) + 18));
        const lineH = 12.5;
        const ch = lines.length > 1 ? 10 + lineH * lines.length : 22;
        const cy = headTopY - 12 - ch;

        // 월드 기준 간판 회피 + 화면 좌우 클램프 적용 (ctx는 현재 pt.x, pt.y로 translate 상태)
        const bx = this.computeSafeBubblePlacement(ctx, pt.x, pt.y + cy, cw, ch, pt.x);

        ctx.fillStyle = isLive ? 'rgba(255, 252, 236, 0.98)' : 'rgba(255, 253, 245, 0.96)';
        ctx.strokeStyle = isLive
          ? (g.chatBubble.isNpc ? '#2B8A3E' : '#E67700')
          : (g.regularDef ? g.regularDef.accentColor : OUTLINE);
        ctx.lineWidth = isLive ? 2.0 : 1.7;
        ctx.beginPath();
        ctx.roundRect(bx - cw / 2, cy, cw, ch, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#3B2314';
        ctx.textAlign = 'center';
        if (lines.length === 1) {
          ctx.fillText(lines[0], bx, cy + 14.5, cw - 12);
        } else {
          ctx.fillText(lines[0], bx, cy + 13.5, cw - 12);
          ctx.fillText(lines[1], bx, cy + 13.5 + lineH, cw - 12);
        }
        ctx.textAlign = 'left';
        ctx.restore();
      }

      ctx.restore();
    },

    drawLiveCounterBubbleOnDeck(ctx, ts) {
      const b = this.liveCounterBubble;
      if (!b || ts - b.startTs >= b.durationMs) {
        this.liveCounterBubble = null;
        return;
      }
      if (State.get().chatBubbleEnabled === false) return;
      const ma = this.getMainAnchors();
      const anchor = ma.anchor;
      const elapsed = ts - b.startTs;
      const remain = b.durationMs - elapsed;
      const alpha = elapsed < 180 ? elapsed / 180 : remain < 420 ? Math.max(0, remain / 420) : 1;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '900 9.8px "Noto Sans KR", sans-serif';
      const dpr = window.devicePixelRatio || 1;
      const m = typeof ctx.getTransform === 'function' ? ctx.getTransform() : { a: dpr, e: 0 };
      const cssScaleX = Math.max(0.25, Math.abs(m.a) / dpr);
      const maxCssW = Math.max(120, Math.min(230, (window.innerWidth || 360) * 0.45));
      const maxW = Math.max(96, Math.floor(maxCssW / cssScaleX));
      const lines = this.wrapBubbleLines(ctx, b.text, maxW - 18, 2);
      const widest = lines.reduce((acc, ln) => Math.max(acc, ctx.measureText(ln).width), 0);
      const cw = Math.min(maxW, Math.max(82, Math.ceil(widest) + 18));
      const lineH = 12.5;
      const ch = lines.length > 1 ? 10 + lineH * lines.length : 23;
      const topY = anchor.y - 112 - ch - Math.sin(ts * 0.004) * 1.5;
      const bx = this.computeSafeBubblePlacement(ctx, anchor.x, topY, cw, ch);

      ctx.fillStyle = 'rgba(255, 252, 236, 0.98)';
      ctx.strokeStyle = b.isNpc ? '#2B8A3E' : '#E67700';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.roundRect(bx - cw / 2, topY, cw, ch, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#3B2314';
      ctx.textAlign = 'center';
      if (lines.length === 1) {
        ctx.fillText(lines[0], bx, topY + 15, cw - 12);
      } else {
        ctx.fillText(lines[0], bx, topY + 13.5, cw - 12);
        ctx.fillText(lines[1], bx, topY + 13.5 + lineH, cw - 12);
      }
        ctx.restore();
    },

    drawStructureTapBubbleOnDeck(ctx, ts) {
      const b = this.structureTapBubble;
      if (!b || ts - b.startTs >= b.durationMs) {
        this.structureTapBubble = null;
        return;
      }
      const elapsed = ts - b.startTs;
      const remain = b.durationMs - elapsed;
      const alpha = elapsed < 160 ? elapsed / 160 : remain < 380 ? Math.max(0, remain / 380) : 1;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '900 10.2px "Noto Sans KR", sans-serif';
      const dpr = window.devicePixelRatio || 1;
      const m = typeof ctx.getTransform === 'function' ? ctx.getTransform() : { a: dpr, e: 0 };
      const cssScaleX = Math.max(0.25, Math.abs(m.a) / dpr);
      const maxCssW = Math.max(150, Math.min(260, (window.innerWidth || 360) * 0.58));
      const maxW = Math.max(120, Math.floor(maxCssW / cssScaleX));
      const lines = this.wrapBubbleLines(ctx, b.text, maxW - 18, 2);
      const widest = lines.reduce((acc, ln) => Math.max(acc, ctx.measureText(ln).width), 0);
      const cw = Math.min(maxW, Math.max(96, Math.ceil(widest) + 18));
      const lineH = 13;
      const ch = lines.length > 1 ? 10 + lineH * lines.length : 24;
      const topY = b.y - 102 - ch - Math.sin(ts * 0.005) * 1.5;
      const bx = this.computeSafeBubblePlacement(ctx, b.x, topY, cw, ch);

      ctx.fillStyle = 'rgba(255, 251, 230, 0.98)';
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(bx - cw / 2, topY, cw, ch, 10);
      ctx.fill();
      ctx.stroke();

      // 하단 말풍선 꼬리
      const tailX = Math.max(bx - cw / 2 + 12, Math.min(bx + cw / 2 - 12, b.x));
      ctx.beginPath();
      ctx.moveTo(tailX - 5, topY + ch - 1);
      ctx.lineTo(tailX, topY + ch + 5);
      ctx.lineTo(tailX + 5, topY + ch - 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#3B2314';
      ctx.textAlign = 'center';
      if (lines.length === 1) {
        ctx.fillText(lines[0], bx, topY + 15.5, cw - 12);
      } else {
        ctx.fillText(lines[0], bx, topY + 13.5, cw - 12);
        ctx.fillText(lines[1], bx, topY + 13.5 + lineH, cw - 12);
      }
      ctx.restore();
    },

    drawSurpriseBeanSpotOnDeck(ctx, N, ts) {
      if (this.decorateMode || !State.getSurpriseBeanSpot) {
        this.surpriseSpotWorldRect = null;
        return;
      }
      const spot = State.getSurpriseBeanSpot();
      if (!spot || !spot.active || !spot.variant) {
        this.surpriseSpotWorldRect = null;
        return;
      }
      const stair = this.getStairSpan(N);
      const sr = Math.max(2.5, N - 1.35);
      const sc = Math.max(1.8, stair.start - 1.5);
      const pt = gridToIso(sr, sc);
      const hop = Math.abs(Math.sin(ts * 0.0052)) * 5.5;
      const pulse = 0.65 + 0.35 * Math.sin(ts * 0.006);

      this.surpriseSpotCenter = { x: pt.x, y: pt.y };
      this.surpriseSpotWorldRect = {
        x1: pt.x - 42,
        y1: pt.y - 68,
        x2: pt.x + 42,
        y2: pt.y + 18
      };

      ctx.save();
      ctx.translate(pt.x, pt.y);

      // 바닥 황금 원두 후광 링
      const rad = ctx.createRadialGradient(0, 0, 3, 0, 0, 30);
      rad.addColorStop(0, `rgba(255, 220, 88, ${(0.58 * pulse).toFixed(2)})`);
      rad.addColorStop(1, 'rgba(255, 196, 40, 0)');
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 28, 15, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#F59F00';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, 18 + pulse * 3, 9.5 + pulse * 1.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 귀여운 깜짝 방문객 캐릭터 & 원두 보따리
      ctx.fillStyle = '#FFF9DB';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -15 - hop, 14.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '19px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(spot.variant.icon, 0, -14 - hop);

      // 머리 위 고시인성 [✨ 🫘+30] 말풍선 배지
      const by = -43 - hop * 0.7;
      const bw = 64;
      const bh = 21;
      ctx.fillStyle = '#FFD43B';
      ctx.strokeStyle = '#5C3306';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-bw / 2, by - bh / 2, bw, bh, 10.5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#2B1608';
      ctx.font = '900 10.5px "Noto Sans KR", sans-serif';
      ctx.fillText('✨🫘+30', 0, by + 0.8);
      ctx.restore();
    },

    // 진안 특색 단골 손님 8종 전용 모자·소품 배리에이션 렌더러
    drawRegularAccessory(ctx, acc, headY) {
      ctx.save();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.4;
      if (acc === 'hiker_cap') {
        // 마이산 등산객: 초록 등산모 캡
        ctx.fillStyle = '#2E8B57';
        ctx.beginPath(); ctx.ellipse(0, headY + 4, 11, 4.5, 0, Math.PI, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#F4C430';
        ctx.fillRect(-7, headY + 2, 14, 2.5);
      } else if (acc === 'rider_helmet') {
        // 용담호 라이더: 블루 헬멧 + 오렌지 고글
        ctx.fillStyle = '#2B6CB0';
        ctx.beginPath(); ctx.arc(0, headY + 7, 11, Math.PI, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FF9F2E';
        ctx.beginPath(); ctx.roundRect(-7, headY + 3, 14, 4.5, 2); ctx.fill(); ctx.stroke();
      } else if (acc === 'camper_vest') {
        // 진안고원 캠퍼: 베이지 버킷햇 + 작은 황금 랜턴
        ctx.fillStyle = '#C9A265';
        ctx.beginPath(); ctx.ellipse(0, headY + 5, 13, 3.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFE066';
        ctx.beginPath(); ctx.arc(10, -11, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (acc === 'elder_fedora') {
        // 정천면 단골 어르신: 중절모
        ctx.fillStyle = '#7A5033';
        ctx.beginPath(); ctx.ellipse(0, headY + 5, 13, 3.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.roundRect(-7.5, headY - 2, 15, 7, 3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#F7E7CE';
        ctx.fillRect(-7.5, headY + 2.5, 15, 2);
      } else if (acc === 'worker_badge') {
        // 진안읍 직장인: 사원증 목걸이
        ctx.strokeStyle = '#3182CE';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(-4, -20); ctx.lineTo(0, -13); ctx.lineTo(4, -20); ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.1;
        ctx.fillRect(-3.5, -13, 7, 5);
        ctx.strokeRect(-3.5, -13, 7, 5);
      } else if (acc === 'writer_camera') {
        // 운일암반일암 여행작가: 베레모 + 목에 건 카메라
        ctx.fillStyle = '#D53F8C';
        ctx.beginPath(); ctx.ellipse(-1, headY + 3, 11, 5.2, -0.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#3B3532';
        ctx.beginPath(); ctx.roundRect(-5, -16, 10, 6.5, 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#A8E6FF';
        ctx.beginPath(); ctx.arc(0, -12.7, 2.2, 0, Math.PI * 2); ctx.fill();
      } else if (acc === 'farmer_straw') {
        // 고원 청년 농부: 노란 밀짚모자
        ctx.fillStyle = '#F6D55C';
        ctx.beginPath(); ctx.ellipse(0, headY + 5, 14, 4.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, headY + 4, 8, Math.PI, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#E04848';
        ctx.fillRect(-7.5, headY + 2.5, 15, 2);
      } else if (acc === 'critic_suit') {
        // 미식가 커피 평론가: 다크 실크햇 + 황금 시음 수첩
        ctx.fillStyle = '#342B42';
        ctx.beginPath(); ctx.ellipse(0, headY + 5, 12, 3.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillRect(-6.5, headY - 4, 13, 9);
        ctx.strokeRect(-6.5, headY - 4, 13, 9);
        ctx.fillStyle = '#FFD43B';
        ctx.fillRect(-6.5, headY + 2.5, 13, 2);
        ctx.fillRect(8, -17, 6.5, 8);
        ctx.strokeRect(8, -17, 6.5, 8);
      }
      ctx.restore();
    },

    // Stage 4 계단 옆 '힙망이' 포토존 입간판
    drawHipmangiStandee(ctx, row, col) {
      const pt = gridToIso(row, col);
      const mascotImg = SpriteLoader.get(ASSET_PATHS.mascot);
      ctx.save();
      ctx.translate(pt.x, pt.y);
      if (mascotImg) {
        ctx.drawImage(mascotImg, -20, -44, 40, 46);
      } else {
        ctx.fillStyle = 'rgba(74,49,35,0.22)';
        ctx.beginPath(); ctx.ellipse(0, 2, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#FFD95A';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, -18, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // 선글라스
        ctx.fillStyle = '#242529';
        ctx.beginPath(); ctx.roundRect(-11, -23, 9, 6, 2); ctx.roundRect(2, -23, 9, 6, 2); ctx.fill();
        ctx.fillRect(-2, -21, 4, 2);
        ctx.fillStyle = OUTLINE;
        ctx.font = '900 9px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('힙망이', 0, 12);
        ctx.textAlign = 'left';
      }
      ctx.restore();
    },

    // 본채 컨테이너 처마 ↔ 좌·우 테두리 랜턴 기둥을 잇는 아늑한 공중 스트링 라이트
    drawStringLights(ctx, ts, isLit = this.isDeckLightsOn()) {
      const ma = this.getMainAnchors();
      const N = (this._previewOverride && this._previewOverride.N) || State.getGridSize();
      const leftCornerTop = gridToIso(N - 0.28, 0.28);
      const rightCornerTop = gridToIso(0.28, N - 0.28);
      const pMainLeft = gridToIso(ma.fp.r + 2.5, ma.fp.c + 0.4);
      const pMainRight = gridToIso(ma.fp.r + 2.4, ma.fp.c + Math.max(3.6, ma.fp.spanC - 0.6));
      const wVis = this.getWeatherVisual();
      const glowBoost = wVis && wVis.enabled && wVis.timePhase === 'night' ? 1.22 : 0.92;

      const drawStrand = (ax, ay, bx, by, baseSag, seed) => {
        const dist = Math.hypot(bx - ax, by - ay);
        if (dist < 24) return;
        const sag = baseSag + Math.min(28, dist * 0.065);
        const bulbs = Math.max(5, Math.min(11, Math.round(dist / 30)));
        const mx = (ax + bx) / 2;
        const my = (ay + by) / 2 + sag;

        ctx.save();
        ctx.strokeStyle = 'rgba(59, 36, 20, 0.82)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(mx, my, bx, by);
        ctx.stroke();

        for (let i = 1; i <= bulbs; i++) {
          const t = i / (bulbs + 1);
          const x = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * mx + t * t * bx;
          const y = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * my + t * t * by;
          if (isLit) {
            const tw = 0.78 + Math.sin(ts * 0.0055 + seed + i * 0.85) * 0.22;
            const rHalo = 13.5 * glowBoost;
            const halo = ctx.createRadialGradient(x, y + 2, 1, x, y + 2, rHalo);
            halo.addColorStop(0, `rgba(255, 250, 194, ${(0.95 * tw).toFixed(2)})`);
            halo.addColorStop(0.42, `rgba(255, 212, 92, ${(0.45 * tw).toFixed(2)})`);
            halo.addColorStop(1, 'rgba(255, 186, 52, 0)');
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(x, y + 2, rHalo, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#FFF9CE';
            ctx.strokeStyle = 'rgba(74, 49, 35, 0.7)';
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.arc(x, y + 2, 2.9, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else {
            ctx.fillStyle = 'rgba(238, 228, 210, 0.78)';
            ctx.strokeStyle = 'rgba(74, 49, 35, 0.55)';
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.arc(x, y + 2, 2.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
        ctx.restore();
      };

      drawStrand(pMainLeft.x, pMainLeft.y - 74, leftCornerTop.x, leftCornerTop.y - 38, 16, 0.4);
      drawStrand(pMainRight.x, pMainRight.y - 76, rightCornerTop.x, rightCornerTop.y - 38, 18, 2.1);
    },

    // 개별 커피부릉 트럭 외형 렌더러:
    // variant 1 = 1호차 (클래식 크림·옐로우 커피부릉)
    // variant 2 = 2호차 (그린 어닝 · 샌드위치 브런치 사인 서포트카)
    // variant 3 = 3호차 (골드 루프랙 · 스페셜티 플래그십 커피차)
    drawSingleTruckVariant(ctx, variant, w, ts, isDeparting = false) {
      const truckImg = SpriteLoader.get(ASSET_PATHS.truck);
      const scale = w / 120;

      if (isDeparting) {
        const puff = (ts % 360) / 360;
        ctx.fillStyle = `rgba(255, 250, 236, ${0.88 - puff * 0.82})`;
        ctx.beginPath();
        ctx.arc((44 + puff * 26) * scale, (-10 - puff * 14) * scale, (6.5 + puff * 5.5) * scale, 0, Math.PI * 2);
        ctx.fill();
      }

      if (truckImg) {
        const h = Math.round((truckImg.height / truckImg.width) * w);
        ctx.drawImage(truckImg, Math.round(-w * 0.5), Math.round(-h * 0.68), w, h);
      } else {
        ctx.save();
        ctx.scale(scale, scale);
        ctx.fillStyle = 'rgba(74,49,35,0.22)';
        ctx.beginPath(); ctx.ellipse(0, 14, 42, 13, -0.25, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = variant === 3 ? '#32353D' : variant === 2 ? '#E8F7EC' : '#FFD43B';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.roundRect(-36, -24, 52, 32, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#3B3E45';
        ctx.beginPath(); ctx.roundRect(14, -14, 24, 22, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#C9ECF5';
        ctx.beginPath(); ctx.roundRect(18, -10, 16, 10, 3); ctx.fill();
        ctx.fillStyle = '#25262B';
        ctx.beginPath(); ctx.arc(-20, 10, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(22, 10, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.restore();
      }

      // 2호차 커스텀 포인트: 포레스트 그린 줄무늬 어닝 + 루프탑 샌드위치·브런치 사인보드 + 그린 범퍼 포인트
      if (variant === 2) {
        ctx.save();
        ctx.scale(scale, scale);
        // 측면 그린&크림 어닝 오버레이
        ctx.fillStyle = '#2F855A';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(8, -24);
        ctx.lineTo(44, -42);
        ctx.lineTo(52, -33);
        ctx.lineTo(16, -15);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 어닝 위 크림 스트라이프 2줄
        ctx.fillStyle = '#FFFDF5';
        [0.25, 0.65].forEach((f) => {
          const sx = 8 + 36 * f;
          const sy = -24 - 18 * f;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + 7, sy - 3.5);
          ctx.lineTo(sx + 15, sy + 5.5);
          ctx.lineTo(sx + 8, sy + 9);
          ctx.closePath();
          ctx.fill();
        });

        // 하단 세이지 그린 포인트 바
        ctx.strokeStyle = '#2F855A';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(8, 7);
        ctx.lineTo(43, -10);
        ctx.stroke();

        // 루프탑 샌드위치 사인 보드
        ctx.fillStyle = '#E6FCF0';
        ctx.strokeStyle = '#1E5638';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(-14, -67, 46, 18, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1B4332';
        ctx.font = '900 8.5px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🥪 2호 브런치', 9, -58);
        ctx.restore();
      } else if (variant === 3) {
        // 3호차 커스텀 포인트: 골드 루프랙 & 오크통 + 차콜·골드 어닝 + 👑 스페셜티 플래그십 사인
        ctx.save();
        ctx.scale(scale, scale);
        // 차콜&골드 프리미엄 어닝 오버레이
        ctx.fillStyle = '#2B2E36';
        ctx.strokeStyle = '#D99B16';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(8, -24);
        ctx.lineTo(44, -42);
        ctx.lineTo(52, -33);
        ctx.lineTo(16, -15);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 골드 루프랙 레일
        ctx.strokeStyle = '#F5B82E';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-16, -46);
        ctx.lineTo(22, -64);
        ctx.lineTo(36, -56);
        ctx.lineTo(-2, -38);
        ctx.closePath();
        ctx.stroke();

        // 루프탑 황금 스페셜티 사인보드
        ctx.fillStyle = '#2B2118';
        ctx.strokeStyle = '#FFD43B';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-17, -70, 54, 19, 9);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFE57F';
        ctx.font = '900 8.5px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('👑 3호 스페셜티', 10, -60.5);

        // 은은한 골드 별빛 포인트
        const spAlpha = 0.55 + 0.4 * Math.sin(ts * 0.006);
        ctx.fillStyle = `rgba(255, 226, 92, ${spAlpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(-21, -62, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    },

    // Stage 4~6 우측 도로변 주차 -> 앞방향(↙)으로 출발·귀환하는 '커피부릉' 1~3대 편대 렌더링
    drawCoffeeVroomTruck(ctx, ts, previewOpts = null) {
      const isPreview = Boolean(previewOpts);
      const st = isPreview ? null : State.get();
      const bStage = isPreview ? previewOpts.bStage : st.buildingStage;
      const N = isPreview ? previewOpts.N : State.getGridSize();
      const slots = this.getTruckConvoySlots(bStage, N);
      if (!slots.length) return;

      const leadBase = slots[slots.length - 1].pos;

      // 출동 중(화면 밖)일 때는 도로 위에 귀환 카운트다운 말풍선 표시
      if (!isPreview && this.truckAnimPhase === 'away') {
        const left = Math.max(0, Math.ceil((st.truckReadyAt - Date.now()) / 1000));
        const fleetLabel = slots.length >= 2 ? `커피부릉 ${slots.length}대 편대 출동 중` : '케이터링 중';
        ctx.save();
        ctx.fillStyle = '#FFFDF7';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(leadBase.x - 98, leadBase.y - 24, 196, 26, 13);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = OUTLINE;
        ctx.font = '800 10.5px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`🚚 ${fleetLabel} (${left}초 후 귀환)`, leadBase.x, leadBase.y - 7);
        ctx.restore();
        return;
      }

      const offset = isPreview ? 0 : this.truckOffset;
      const rumble = isPreview ? 0 : this.truckRumble;
      const dx = -offset;
      const dy = offset * 0.5;
      const isDeparting = !isPreview && this.truckAnimPhase === 'departing';

      // 뒤쪽 슬롯(3호 -> 2호 -> 1호)부터 순서대로 그려 겹침/잘림 없이 원근 정렬!
      slots.forEach((sl) => {
        const tx = sl.pos.x + dx;
        const ty = sl.pos.y + dy + rumble;
        ctx.save();
        ctx.translate(tx, ty);
        this.drawSingleTruckVariant(ctx, sl.variant, sl.w, ts, isDeparting);

        // 선두(1호차) 위에만 [🚚 커피부릉 출동!] 말풍선 버튼 표시 (시야 깔끔 유지)
        if (!isPreview && sl.isLead && this.truckAnimPhase === 'parked' && !st.truckDispatched) {
          const bob = Math.sin(ts * 0.006) * 2.5;
          const ctaTxt = slots.length >= 2 ? `🚚 커피부릉 ${slots.length}대 출동!` : '🚚 커피부릉 출동!';
          const pillW = slots.length >= 2 ? 142 : 128;
          ctx.translate(0, -76 + bob);
          ctx.fillStyle = '#FFD43B';
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.roundRect(-pillW / 2, -14, pillW, 26, 13);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-5, 12); ctx.lineTo(0, 18); ctx.lineTo(5, 12);
          ctx.fillStyle = '#FFD43B';
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = OUTLINE;
          ctx.font = '900 11px "Noto Sans KR", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(ctaTxt, 0, 3);
        }
        ctx.restore();
      });
    },

    drawPhotoFlashes(ctx) {
      this.photoFlashes.forEach((fl) => {
        const p = fl.life / fl.maxLife;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 248, 196, ${1 - p})`;
        ctx.fillStyle = `rgba(255, 255, 255, ${(1 - p) * 0.55})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, 10 + p * 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });
    },

    drawBuildDust(ctx, ts) {
      if (!this.buildBounceStart) return;
      const t = (ts - this.buildBounceStart) / 650;
      if (t <= 0.28 || t >= 1) return;
      const p = (t - 0.28) / 0.72;
      ctx.fillStyle = `rgba(255, 250, 236, ${(1 - p) * 0.85})`;
      this.buildDust.forEach((d) => {
        ctx.beginPath();
        ctx.arc(d.x + d.vx * p, d.y + d.vy * p, d.r * (1 - p * 0.4), 0, Math.PI * 2);
        ctx.fill();
      });
    },

    drawFloats(ctx) {
      this.floats.forEach((f) => {
        const a = Math.max(0, 1 - f.life / f.maxLife);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.font = '900 12.5px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        const tw = ctx.measureText(f.text).width + 16;
        ctx.fillStyle = '#FFFDF7';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(f.x - tw / 2, f.y - 14, tw, 22, 11);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y + 1);
        ctx.restore();
      });
    },

    // '내 카페 자랑하기' 크림색 폴라로이드 포토카드 합성 캔버스 생성 (네임플레이트·한정판 포함)
    capturePhotoCardCanvas(ownerName, cafeLevelTitle, deckSize, regionName) {
      // 최신 프레임 1회 즉시 렌더해 화면 누락 방지
      this.render(performance.now());

      const cardW = 800;
      const cardH = 880;
      const out = document.createElement('canvas');
      out.width = cardW;
      out.height = cardH;
      const ctx = out.getContext('2d');

      // 1. 따뜻한 크림 폴라로이드 배경
      const bgGrad = ctx.createLinearGradient(0, 0, 0, cardH);
      bgGrad.addColorStop(0, '#FFFDF7');
      bgGrad.addColorStop(1, '#FFF5E1');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, cardW, cardH);

      // 외곽 에스프레소 브라운 둥근 프레임
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.roundRect(14, 14, cardW - 28, cardH - 28, 30);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(217, 160, 56, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(26, 26, cardW - 52, cardH - 52, 22);
      ctx.stroke();

      // 2. 상단 폴라로이드 타이틀 ("OO님의 커피브루 (Lv.N)")
      const displayOwner = ownerName && ownerName.trim() ? ownerName.trim() : '바리스타';
      ctx.fillStyle = OUTLINE;
      ctx.font = '900 30px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`☕ ${displayOwner}님의 커피브루`, cardW / 2, 74);

      ctx.fillStyle = '#8A6042';
      ctx.font = '800 18px "Noto Sans KR", sans-serif';
      ctx.fillText(`${cafeLevelTitle} · ${deckSize}×${deckSize} 우드 데크 · 전북 진안군 ${regionName || '진안읍'}`, cardW / 2, 106);

      // 3. 중앙 카페 스냅샷 프레임 (현재 데크 + 건물 + 손님 + 한정판 닉네임 배지 모두 포함!)
      const snapX = 46;
      const snapY = 128;
      const snapW = cardW - 92;
      const snapH = Math.round(snapW * (LOGICAL_H / LOGICAL_W)); // 708 x 562

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(snapX, snapY, snapW, snapH, 22);
      ctx.clip();
      ctx.drawImage(this.canvas, snapX, snapY, snapW, snapH);
      ctx.restore();

      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.roundRect(snapX, snapY, snapW, snapH, 22);
      ctx.stroke();

      // 4. 하단 폴라로이드 여백 (날짜 + 공식 문구 + 커피브루 도장)
      const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
      const dateTxt = `${kst.getUTCFullYear()}.${String(kst.getUTCMonth() + 1).padStart(2, '0')}.${String(kst.getUTCDate()).padStart(2, '0')}`;
      const footY = snapY + snapH + 54;

      ctx.fillStyle = OUTLINE;
      ctx.font = '900 22px "Gowun Batang", "Noto Sans KR", serif';
      ctx.textAlign = 'left';
      ctx.fillText('커피브루 & 진안고원 사천성', 56, footY);

      ctx.fillStyle = '#7C5A43';
      ctx.font = '800 18px "Noto Sans KR", sans-serif';
      ctx.fillText(`📅 ${dateTxt}  |  coffeebrew.co.kr`, 56, footY + 34);

      // 우측 하단 감성 노란 원형 커피 스탬프
      ctx.save();
      ctx.translate(cardW - 102, footY + 12);
      ctx.rotate(-0.14);
      ctx.fillStyle = '#FFD43B';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = OUTLINE;
      ctx.font = '900 13px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('커피브루', 0, -5);
      ctx.font = '800 11px "Noto Sans KR", sans-serif';
      ctx.fillText('JINAN', 0, 13);
      ctx.restore();

      return out;
    },

    // ==================== 오프닝 타이틀(로비) 라이브 노을 카페 아트워크 렌더러 ====================
    // - 흰 배경 자동 투명화(SpriteLoader)가 적용된 실제 게임 에셋 조합으로 박스 깨짐 없이 감성 연출!
    renderTitleScene(canvasEl, ts = performance.now()) {
      if (!canvasEl) return;
      const rect = canvasEl.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvasEl.width !== targetW || canvasEl.height !== targetH) {
        canvasEl.width = targetW;
        canvasEl.height = targetH;
      }

      const ctx = canvasEl.getContext('2d');
      const W = 560;
      const H = 290;
      const scale = Math.min(targetW / W, targetH / H);
      const ox = (targetW - W * scale) / 2;
      const oy = (targetH - H * scale) / 2;

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.translate(ox, oy);
      ctx.scale(scale, scale);

      const cx = W * 0.45;
      const deckY = H * 0.67;

      // 1) 부드러운 노을 바닥 빛 반사
      const floorGlow = ctx.createRadialGradient(cx + 12, deckY + 10, 20, cx + 12, deckY + 10, 225);
      floorGlow.addColorStop(0, 'rgba(255, 212, 110, 0.36)');
      floorGlow.addColorStop(0.55, 'rgba(240, 152, 72, 0.14)');
      floorGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = floorGlow;
      ctx.beginPath();
      ctx.ellipse(cx + 12, deckY + 12, 230, 88, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2) 아이소메트릭 우드 데크 무대 (입체 옆면 + 오크 판자결)
      const dx = 152;
      const dy = 68;
      const dTop = { x: cx, y: deckY - dy };
      const dRight = { x: cx + dx, y: deckY };
      const dBot = { x: cx, y: deckY + dy };
      const dLeft = { x: cx - dx, y: deckY };
      const sideH = 14;

      // 좌/우 입체 옆면
      ctx.fillStyle = '#9D6238';
      ctx.strokeStyle = '#382012';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(dLeft.x, dLeft.y);
      ctx.lineTo(dBot.x, dBot.y);
      ctx.lineTo(dBot.x, dBot.y + sideH);
      ctx.lineTo(dLeft.x, dLeft.y + sideH);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#7E4B28';
      ctx.beginPath();
      ctx.moveTo(dBot.x, dBot.y);
      ctx.lineTo(dRight.x, dRight.y);
      ctx.lineTo(dRight.x, dRight.y + sideH);
      ctx.lineTo(dBot.x, dBot.y + sideH);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 우드 데크 상판
      const deckGrad = ctx.createLinearGradient(dTop.x, dTop.y, dBot.x, dBot.y);
      deckGrad.addColorStop(0, '#DFAB72');
      deckGrad.addColorStop(1, '#BE824C');
      ctx.fillStyle = deckGrad;
      ctx.beginPath();
      ctx.moveTo(dTop.x, dTop.y);
      ctx.lineTo(dRight.x, dRight.y);
      ctx.lineTo(dBot.x, dBot.y);
      ctx.lineTo(dLeft.x, dLeft.y);
      ctx.closePath();
      ctx.fill();

      // 우드 판자선
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(74, 42, 22, 0.25)';
      ctx.lineWidth = 1.2;
      for (let i = 1; i < 10; i++) {
        const t = i / 10;
        const ax = dTop.x + (dLeft.x - dTop.x) * t;
        const ay = dTop.y + (dLeft.y - dTop.y) * t;
        const bx = dRight.x + (dBot.x - dRight.x) * t;
        const by = dRight.y + (dBot.y - dRight.y) * t;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = '#382012';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(dTop.x, dTop.y);
      ctx.lineTo(dRight.x, dRight.y);
      ctx.lineTo(dBot.x, dBot.y);
      ctx.lineTo(dLeft.x, dLeft.y);
      ctx.closePath();
      ctx.stroke();

      // 3) 실제 투명화 게임 에셋 배치 (노란 메인 컨테이너 + 노란 파라솔 + 바리스타 부부 + 커피부릉 트럭)
      const yellowCafe = SpriteLoader.get(ASSET_PATHS.buildings.stage2Yellow);
      const parasol = SpriteLoader.get(ASSET_PATHS.furniture.yellow_parasol);
      const truck = SpriteLoader.get(ASSET_PATHS.truck);
      const husband = SpriteLoader.get(ASSET_PATHS.characters.baristaHusband);
      const wife = SpriteLoader.get(ASSET_PATHS.characters.baristaWife);

      // 따뜻한 카페 창문 조명 후광
      const cafeGlow = ctx.createRadialGradient(cx - 4, deckY - 56, 12, cx - 4, deckY - 56, 115);
      cafeGlow.addColorStop(0, 'rgba(255, 232, 130, 0.44)');
      cafeGlow.addColorStop(1, 'rgba(255, 212, 80, 0)');
      ctx.fillStyle = cafeGlow;
      ctx.beginPath();
      ctx.arc(cx - 4, deckY - 56, 115, 0, Math.PI * 2);
      ctx.fill();

      // 좌측·우측 우드 라이트 기둥
      const poleL = { x: dLeft.x + 18, y: dLeft.y - 4 };
      const poleR = { x: dRight.x - 16, y: dRight.y - 4 };
      [poleL, poleR].forEach((p) => {
        ctx.strokeStyle = '#382012';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 62); ctx.stroke();
        ctx.strokeStyle = '#8F5A36';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 62); ctx.stroke();
      });

      // 메인 노란 컨테이너 카페
      if (yellowCafe) {
        const cw = 212;
        const ch = Math.round((yellowCafe.height / yellowCafe.width) * cw);
        ctx.drawImage(yellowCafe, Math.round(cx - cw * 0.50), Math.round(deckY - ch * 0.84), cw, ch);
      }

      // 바리스타 부부 (부드럽게 까딱까딱 반기는 모션)
      const bob1 = Math.sin(ts * 0.0045) * 2.2;
      const bob2 = Math.sin(ts * 0.0045 + 1.4) * 2.2;
      if (husband) {
        const hh = 52;
        const hw = Math.round((husband.width / husband.height) * hh);
        ctx.drawImage(husband, Math.round(cx - 46 - hw / 2), Math.round(deckY + 12 - hh - bob1), hw, hh);
      }
      if (wife) {
        const wh = 50;
        const ww = Math.round((wife.width / wife.height) * wh);
        ctx.drawImage(wife, Math.round(cx + 16 - ww / 2), Math.round(deckY + 18 - wh - bob2), ww, wh);
      }

      // 야외 노란 파라솔 세트
      if (parasol) {
        const pw = 88;
        const ph = Math.round((parasol.height / parasol.width) * pw);
        ctx.drawImage(parasol, Math.round(cx - 92 - pw / 2), Math.round(deckY + 36 - ph * 0.84), pw, ph);
      }

      // 우측 도로변 모바일 커피트럭 '커피부릉' (살짝 부릉 리듬)
      if (truck) {
        const tw = 152;
        const th = Math.round((truck.height / truck.width) * tw);
        const rumble = Math.sin(ts * 0.008) * 1.1;
        ctx.drawImage(truck, Math.round(cx + 122), Math.round(deckY + 50 - th * 0.78 + rumble), tw, th);
      }

      // 4) 따뜻한 전구 스트링 라이트 (좌측 기둥 <-> 본채 지붕 <-> 우측 기둥)
      const lightGlow = 0.78 + Math.sin(ts * 0.005) * 0.22;
      const drawFairyStrand = (ax, ay, bx, by, sag) => {
        ctx.strokeStyle = 'rgba(56, 32, 18, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + sag, bx, by);
        ctx.stroke();
        for (let i = 1; i <= 6; i++) {
          const t = i / 7;
          const x = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * ((ax + bx) / 2) + t * t * bx;
          const y = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * ((ay + by) / 2 + sag) + t * t * by;
          ctx.fillStyle = `rgba(255, 224, 110, ${lightGlow * 0.38})`;
          ctx.beginPath(); ctx.arc(x, y + 2, 7.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = `rgba(255, 246, 178, ${lightGlow})`;
          ctx.beginPath(); ctx.arc(x, y + 2, 3.2, 0, Math.PI * 2); ctx.fill();
        }
      };
      drawFairyStrand(poleL.x, poleL.y - 58, cx - 72, deckY - 82, 16);
      drawFairyStrand(cx + 76, deckY - 82, poleR.x, poleR.y - 58, 16);

      // 5) 은은하게 떠오르는 커피 향기 김(스팀) + 황금 반딧불이 파티클
      for (let i = 0; i < 3; i++) {
        const sp = ((ts * 0.00055) + i * 0.33) % 1;
        const sx = cx - 18 + i * 16 + Math.sin(sp * Math.PI * 2) * 5;
        const sy = deckY - 96 - sp * 42;
        ctx.strokeStyle = `rgba(255, 248, 224, ${(1 - sp) * 0.42})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(sx + 4, sy - 7, sx - 2, sy - 14);
        ctx.stroke();
      }

      for (let i = 0; i < 16; i++) {
        const phase = (ts * 0.00042 + i * 0.27) % 1;
        const fx = 36 + ((i * 73) % (W - 72)) + Math.sin(ts * 0.0018 + i) * 14;
        const fy = H - 28 - phase * (H - 46);
        const alpha = Math.sin(phase * Math.PI) * 0.88;
        const r = 1.8 + (i % 3) * 0.9;
        ctx.fillStyle = `rgba(255, 226, 128, ${alpha * 0.35})`;
        ctx.beginPath(); ctx.arc(fx, fy, r * 3.1, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(255, 248, 195, ${alpha})`;
        ctx.beginPath(); ctx.arc(fx, fy, r, 0, Math.PI * 2); ctx.fill();
      }

      ctx.restore();
    },

    // ==================== 이웃 카페 읽기 전용 미리보기 뷰어 (내 세이브 State 절대 미변경!) ====================
    _previewOverride: null,
    _neighborPreview: null,

    startNeighborPreview(canvasEl, snapshot, meta = {}, onSelectStructure = null) {
      this.stopNeighborPreview();
      if (!canvasEl || !snapshot) return;

      const N = Math.max(14, Math.min(30, Number(snapshot.size) || 14));
      const buildLv = Math.max(0, Math.min(6, Number(snapshot.buildLv) || 0));
      const defMainC = Math.max(0, Math.floor((N - 6) / 2));
      const rawMainR = snapshot.mainPos && Number.isFinite(Number(snapshot.mainPos.r)) ? Number(snapshot.mainPos.r) : 1;
      const rawMainC = snapshot.mainPos && Number.isFinite(Number(snapshot.mainPos.c)) ? Number(snapshot.mainPos.c) : defMainC;
      const mainFp = {
        r: Math.max(0, Math.min(N - 3, Math.floor(rawMainR))),
        c: Math.max(0, Math.min(N - 6, Math.floor(rawMainC))),
        spanR: 3,
        spanC: 6
      };

      const placed = Array.isArray(snapshot.items)
        ? snapshot.items
            .filter((it) => it && it.id && FURNITURE_MAP[it.id])
            .map((it, idx) => ({
              uid: `nb_${idx}`,
              itemId: it.id,
              r: Math.max(0, Math.min(N - 1, Number(it.y ?? it.r) || 0)),
              c: Math.max(0, Math.min(N - 1, Number(it.x ?? it.c) || 0)),
              star: Math.max(1, Math.min(5, Number(it.star) || 1)),
              customName: it.customName ? String(it.customName).slice(0, 14) : ''
            }))
        : [];

      // 데크 위를 산책할 치비 손님 4~6명 생성 (완전 독립 시뮬레이션)
      const guestCount = N >= 26 ? 6 : N >= 22 ? 5 : 4;
      const pickStrollPoint = () => {
        for (let tries = 0; tries < 24; tries++) {
          const r = 4.2 + Math.random() * Math.max(2, N - 5.4);
          const c = 1.2 + Math.random() * Math.max(2, N - 2.4);
          if (
            r >= mainFp.r - 0.5 &&
            r <= mainFp.r + mainFp.spanR + 0.6 &&
            c >= mainFp.c - 0.5 &&
            c <= mainFp.c + mainFp.spanC + 0.5
          ) {
            continue;
          }
          return { r, c };
        }
        return { r: Math.min(N - 1.5, 6), c: Math.min(N - 1.5, 4) };
      };

      const guests = [];
      for (let i = 0; i < guestCount; i++) {
        const p0 = pickStrollPoint();
        const p1 = pickStrollPoint();
        const look = CHIBI_GUESTS[i % CHIBI_GUESTS.length];
        guests.push({
          uid: 9000 + i,
          r: p0.r,
          c: p0.c,
          targetR: p1.r,
          targetC: p1.c,
          state: 'walking',
          waitMs: 0,
          facing: 1,
          look,
          speed: 0.9 + (i % 3) * 0.22
        });
      }

      // 데크 크기에 맞춘 한눈에 보기 고정 카메라
      const zoomBySize = { 14: 0.94, 18: 0.78, 22: 0.65, 26: 0.56, 30: 0.49 };
      const camZoom = zoomBySize[N] || Math.max(0.47, Math.min(0.95, 13.4 / N));
      const camX = CENTER_X;
      const camY = ORIGIN_Y + N * (TILE_H / 2) + (N >= 22 ? 6 : 12);

      const handleClick = (ev) => {
        const np = this._neighborPreview;
        if (!np || typeof np.onSelectStructure !== 'function') return;
        const rect = canvasEl.getBoundingClientRect();
        if (rect.width < 10 || rect.height < 10) return;
        const lx = ((ev.clientX - rect.left) / rect.width) * LOGICAL_W;
        const ly = ((ev.clientY - rect.top) / rect.height) * LOGICAL_H;

        // 1순위: 한정판 구조물 네임플레이트 또는 한정판 구조물 본체 히트 판정
        let hit = np.specialHits.find((h) => lx >= h.x1 && lx <= h.x2 && ly >= h.y1 && ly <= h.y2);
        if (!hit) {
          hit = np.furnHits.find((h) => lx >= h.x1 && lx <= h.x2 && ly >= h.y1 && ly <= h.y2);
        }
        if (hit) {
          np.onSelectStructure({
            def: hit.def,
            item: hit.pf,
            isLimited: Boolean(hit.def && (hit.def.isLimited || hit.def.isSpecial)),
            displayName: hit.displayName,
            star: hit.pf.star || 1,
            xPct: Math.max(12, Math.min(88, (lx / LOGICAL_W) * 100)),
            yPct: Math.max(14, Math.min(82, (ly / LOGICAL_H) * 100))
          });
        } else {
          np.onSelectStructure(null);
        }
      };

      canvasEl.addEventListener('click', handleClick);

      this._neighborPreview = {
        canvas: canvasEl,
        ctx: canvasEl.getContext('2d'),
        snapshot,
        town: meta.town || '진안읍',
        goldenAura: Boolean(snapshot.goldenAura),
        secondFloorMastered: Boolean(snapshot.secondFloorMastered),
        N,
        buildLv,
        mainFp,
        placed,
        guests,
        pickStrollPoint,
        camX,
        camY,
        camZoom,
        specialHits: [],
        furnHits: [],
        hearts: [],
        onSelectStructure,
        handleClick,
        lastTs: performance.now(),
        rafId: null
      };

      const step = (ts) => {
        const np = this._neighborPreview;
        if (!np) return;
        const dt = Math.min(0.08, Math.max(0.008, (ts - np.lastTs) / 1000));
        np.lastTs = ts;
        this._updateNeighborPreview(np, dt);
        this._renderNeighborPreviewFrame(np, ts);
        np.rafId = requestAnimationFrame(step);
      };
      this._neighborPreview.rafId = requestAnimationFrame(step);
    },

    stopNeighborPreview() {
      const np = this._neighborPreview;
      if (!np) return;
      if (np.rafId) cancelAnimationFrame(np.rafId);
      if (np.canvas && np.handleClick) {
        np.canvas.removeEventListener('click', np.handleClick);
      }
      this._neighborPreview = null;
      this._previewOverride = null;
    },

    spawnNeighborCheerHearts() {
      const np = this._neighborPreview;
      if (!np) return;
      const icons = ['💗', '💖', '♥', '💕', '✨'];
      for (let i = 0; i < 22; i++) {
        np.hearts.push({
          x: LOGICAL_W * (0.2 + Math.random() * 0.6),
          y: LOGICAL_H * (0.55 + Math.random() * 0.25),
          vx: (Math.random() - 0.5) * 75,
          vy: -(95 + Math.random() * 115),
          size: 16 + Math.random() * 14,
          life: 1.0 + Math.random() * 0.55,
          maxLife: 1.55,
          icon: icons[i % icons.length]
        });
      }
    },

    _updateNeighborPreview(np, dt) {
      // 산책 손님 이동 시뮬레이션
      np.guests.forEach((g) => {
        if (g.waitMs > 0) {
          g.waitMs -= dt * 1000;
          if (g.waitMs <= 0) {
            const nxt = np.pickStrollPoint();
            g.targetR = nxt.r;
            g.targetC = nxt.c;
            g.state = 'walking';
          }
          return;
        }
        const dr = g.targetR - g.r;
        const dc = g.targetC - g.c;
        const dist = Math.hypot(dr, dc);
        if (dist < 0.14) {
          g.state = Math.random() < 0.45 ? 'photo_pose' : 'drinking';
          g.waitMs = 1500 + Math.random() * 2200;
          return;
        }
        const stepDist = g.speed * dt;
        const prevIso = gridToIso(g.r, g.c);
        g.r += (dr / dist) * stepDist;
        g.c += (dc / dist) * stepDist;
        const nextIso = gridToIso(g.r, g.c);
        if (Math.abs(nextIso.x - prevIso.x) > 0.05) {
          g.facing = nextIso.x >= prevIso.x ? 1 : -1;
        }
      });

      // 응원 핑크 하트 파티클 업데이트
      for (let i = np.hearts.length - 1; i >= 0; i--) {
        const h = np.hearts[i];
        h.x += h.vx * dt;
        h.y += h.vy * dt;
        h.vy += 32 * dt;
        h.life -= dt;
        if (h.life <= 0) np.hearts.splice(i, 1);
      }
    },

    _renderNeighborPreviewFrame(np, ts) {
      const canvasEl = np.canvas;
      const ctx = np.ctx;
      if (!canvasEl || !ctx) return;

      const rect = canvasEl.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvasEl.width !== targetW || canvasEl.height !== targetH) {
        canvasEl.width = targetW;
        canvasEl.height = targetH;
      }

      const scaleX = targetW / LOGICAL_W;
      const scaleY = targetH / LOGICAL_H;
      const scale = Math.min(scaleX, scaleY);
      const ox = (targetW - LOGICAL_W * scale) / 2;
      const oy = (targetH - LOGICAL_H * scale) / 2;

      this._previewOverride = {
        N: np.N,
        town: np.town,
        mainFp: np.mainFp,
        secondFloorMastered: Boolean(np.secondFloorMastered)
      };

      try {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.translate(ox, oy);
        ctx.scale(scale, scale);

        const N = np.N;
        const bStage = np.buildLv;

        // 1. 하늘 파스텔 배경
        this.drawPastelBackdrop(ctx, ts);

        // 2. 고정 한눈에 보기 카메라 적용
        ctx.save();
        ctx.translate(VP_CX, VP_CY);
        ctx.scale(np.camZoom, np.camZoom);
        ctx.translate(-np.camX, -np.camY);

        // 2.1. 이웃 소속 읍·면 손그림 배경
        this.drawWorldLockedTownBackdrop(ctx, N, ts);

        // 2.2. N×N 우드 데크 & 입체 옆면/계단 + 뒷편 원목 난간/랜턴/알전구
        this.drawIsometricDeckAndStairs(ctx, N, ts);
        this.drawDeckWeatherTerrain(ctx, N, ts);
        this.drawDeckPerimeterBack(ctx, N, true, ts);

        // 2.3. Painter's Algorithm 깊이 큐
        const queue = [];
        const ma = this.getMainAnchors();

        if (bStage === 0) {
          const br = ma.fp.r + 1.5;
          const bc = ma.fp.c + 1.0;
          const bSr = 1.25;
          const bSc = 3.8;
          queue.push({ depth: (br - 0.35) + (bc + 1.4), sub: 0, draw: () => this.drawStage0BoothBack(ctx, br, bc, bSr, bSc, ts) });
          queue.push({
            depth: (br + 0.15) + (bc + 1.6),
            sub: 1,
            draw: () => {
              this.drawChibiBarista(ctx, br + 0.35, bc + 0.95, ts, true);
              this.drawBaristaWife(ctx, br + 0.35, bc + 2.55, ts, true);
            }
          });
          queue.push({ depth: (br + bSr + 0.15) + (bc + bSc * 0.55), sub: 2, draw: () => this.drawStage0BoothFront(ctx, br, bc, bSr, bSc, ts) });
        } else {
          queue.push({ depth: ma.depth, sub: 0, draw: () => this.drawRearBuilding(ctx, bStage, ts) });
          if (bStage >= 1) {
            queue.push({ depth: ma.baristaR + ma.baristaC, sub: 2, draw: () => this.drawChibiBarista(ctx, ma.baristaR, ma.baristaC, ts, false) });
          }
          if (bStage >= 3) {
            queue.push({ depth: ma.wifeR + ma.wifeC, sub: 2, draw: () => this.drawBaristaWife(ctx, ma.wifeR, ma.wifeC, ts, false) });
          }
        }

        if (bStage >= 2) {
          const p1r = ma.fp.r + 3.2;
          const p1c = ma.fp.c + 5.1;
          queue.push({ depth: p1r + p1c, sub: 2, draw: () => this.drawMiniFlowerPot(ctx, p1r, p1c, '#F6A6B2') });
          queue.push({ depth: (N - 2.2) + (N - 2.4), sub: 2, draw: () => this.drawMiniFlowerPot(ctx, N - 2.2, N - 2.4, '#F59B6E') });
        }

        // 배치된 일반 가구 · 캠핑/포토존 대형 구조물 · 한정판 구조물
        np.furnHits = [];
        np.placed.forEach((pf) => {
          const def = FURNITURE_MAP[pf.itemId];
          if (!def) return;
          const sr = def.spanR || 1;
          const sc = def.spanC || 1;
          const isFlat = Boolean(def.isFloorFlat);
          queue.push({
            depth: isFlat ? pf.r + pf.c - 0.5 : pf.r + pf.c + (sr + sc) * 0.5,
            sub: isFlat ? 0 : 3,
            draw: () => this.drawIsoFurniture(ctx, pf, ts)
          });

          const cWorld = gridToIso(pf.r + sr / 2, pf.c + sc / 2);
          const sx = VP_CX + (cWorld.x - np.camX) * np.camZoom;
          const sy = VP_CY + (cWorld.y - np.camY) * np.camZoom;
          const halfW = Math.max(22, (sr + sc) * 12 * np.camZoom);
          const halfH = Math.max(20, (sr + sc) * 11 * np.camZoom);
          const hitObj = {
            pf,
            def,
            displayName: pf.customName || def.name,
            x1: sx - halfW,
            y1: sy - halfH * 1.4,
            x2: sx + halfW,
            y2: sy + halfH * 0.65
          };
          if (def.isLimited || def.isSpecial) {
            np.furnHits.unshift(hitObj);
          } else {
            np.furnHits.push(hitObj);
          }
        });

        // 산책 중인 치비 손님
        np.guests.forEach((g) => {
          queue.push({
            depth: g.r + g.c + 1.0,
            sub: 4,
            draw: () => this.drawChibiGuest(ctx, g, ts)
          });
        });

        queue.push({ depth: N * 2 + 2.0, sub: 5, draw: () => this.drawDeckPerimeterFront(ctx, N, true, ts) });
        if (bStage >= 4) {
          queue.push({ depth: (N - 0.6) + (N - 1.8), sub: 6, draw: () => this.drawHipmangiStandee(ctx, N - 0.8, N - 1.8) });
        }

        queue.sort((a, b) => (a.depth !== b.depth ? a.depth - b.depth : a.sub - b.sub));
        queue.forEach((item) => item.draw());

        // 공중 스트링 라이트 (이웃 방문 시에도 따뜻하게 점등)
        if (bStage >= 1) {
          this.drawStringLights(ctx, ts, true);
        }

        // 이웃 매장 커피부릉 트럭 편대(1~3대) 읽기 전용 표시
        if (bStage >= 4) {
          this.drawCoffeeVroomTruck(ctx, ts, { bStage, N });
        }

        // 황금 플래그십 오라 (보유 유저 시 본채 위 황금 후광 & 별빛)
        if (np.goldenAura) {
          const centerPt = gridToIso(np.mainFp.r + np.mainFp.spanR * 0.5, np.mainFp.c + np.mainFp.spanC * 0.5);
          const auraY = centerPt.y - (bStage >= 6 ? 156 : bStage >= 2 ? 96 : 62);
          const pulse = 0.78 + 0.22 * Math.sin(ts * 0.004);
          ctx.save();
          const halo = ctx.createRadialGradient(centerPt.x, auraY, 8, centerPt.x, auraY, 108);
          halo.addColorStop(0, `rgba(255, 240, 145, ${(0.55 * pulse).toFixed(2)})`);
          halo.addColorStop(0.5, `rgba(255, 198, 56, ${(0.26 * pulse).toFixed(2)})`);
          halo.addColorStop(1, 'rgba(255, 198, 56, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(centerPt.x, auraY, 108, 0, Math.PI * 2);
          ctx.fill();
          for (let i = 0; i < 8; i++) {
            const ph = (ts * 0.00055 + i * 0.137) % 1;
            const sx = centerPt.x + Math.sin(i * 1.9 + ph * 4) * 54;
            const sy = auraY + 26 - ph * 64;
            const a = Math.sin(ph * Math.PI);
            const sz = 4 + (i % 3) * 1.8;
            ctx.fillStyle = `rgba(255, 236, 128, ${(a * 0.95).toFixed(2)})`;
            ctx.beginPath();
            ctx.moveTo(sx, sy - sz);
            ctx.lineTo(sx + sz * 0.35, sy - sz * 0.35);
            ctx.lineTo(sx + sz, sy);
            ctx.lineTo(sx + sz * 0.35, sy + sz * 0.35);
            ctx.lineTo(sx, sy + sz);
            ctx.lineTo(sx - sz * 0.35, sy + sz * 0.35);
            ctx.lineTo(sx - sz, sy);
            ctx.lineTo(sx - sz * 0.35, sy - sz * 0.35);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
        }

        ctx.restore(); // 카메라 종료

        // 3. 한정판 구조물 전용 네임플레이트 오버레이 (애칭 + ★등급 + 클릭 히트박스)
        np.specialHits = [];
        const limitedList = np.placed.filter((pf) => {
          const def = FURNITURE_MAP[pf.itemId];
          return Boolean(def && (def.isLimited || def.isSpecial));
        });
        limitedList.forEach((pf) => {
          const def = FURNITURE_MAP[pf.itemId];
          const sr = def.spanR || 1;
          const sc = def.spanC || 1;
          const stars = Math.max(1, Math.min(5, Number(pf.star) || 1));
          const isMax = stars >= 5;
          const footWorld = gridToIso(pf.r + sr * 0.68, pf.c + sc * 0.68);
          const sx = VP_CX + (footWorld.x - np.camX) * np.camZoom;
          const sy = VP_CY + (footWorld.y - np.camY) * np.camZoom + 12;
          if (sx < -80 || sx > LOGICAL_W + 80 || sy < -30 || sy > LOGICAL_H + 30) return;

          const displayNick = pf.customName || def.name;
          const label = `${isMax ? '👑 ' : ''}${displayNick} ★${stars}`;
          ctx.save();
          ctx.font = '900 11.5px "Noto Sans KR", sans-serif';
          const tw = Math.ceil(ctx.measureText(label).width);
          const bw = tw + 18;
          const bh = 22;
          const bx = Math.round(sx - bw / 2);
          const by = Math.round(sy - bh / 2);

          np.specialHits.push({
            pf,
            def,
            displayName: displayNick,
            x1: bx - 6,
            y1: by - 28,
            x2: bx + bw + 6,
            y2: by + bh + 6
          });

          ctx.fillStyle = 'rgba(35, 22, 15, 0.88)';
          ctx.strokeStyle = isMax ? '#FFD43B' : '#F3C669';
          ctx.lineWidth = isMax ? 2 : 1.4;
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, bh, bh / 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = isMax ? '#FFE57F' : '#FFF8EA';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, sx, sy + 0.5);
          ctx.restore();
        });

        // 4. 응원하기 핑크빛 하트 파티클 연출
        if (np.hearts.length > 0) {
          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          np.hearts.forEach((h) => {
            const alpha = Math.max(0, Math.min(1, h.life / 0.85));
            ctx.globalAlpha = alpha;
            ctx.font = `900 ${Math.round(h.size)}px "Noto Sans KR", sans-serif`;
            ctx.fillText(h.icon, h.x, h.y);
          });
          ctx.restore();
        }

        ctx.restore();
      } finally {
        this._previewOverride = null;
      }
    }
  };

  global.CBCafe = CafeEngine;
})(window);
