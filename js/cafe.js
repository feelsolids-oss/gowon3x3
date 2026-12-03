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
    FURNITURE_MAP,
    MENU_CATALOG
  } = global.CBConfig;

  const AudioFX = global.CBAudio;
  const State = global.CBState;

  // 2:1 아이소메트릭 논리 캔버스 좌표계 (반응형 스케일링)
  const LOGICAL_W = 680;
  const LOGICAL_H = 540;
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

  // ==================== 2:1 아이소메트릭 좌표 변환 ====================
  function gridToIso(row, col) {
    return {
      x: CENTER_X + (col - row) * (TILE_W / 2),
      y: ORIGIN_Y + (col + row) * (TILE_H / 2)
    };
  }

  function isoToGrid(screenX, screenY) {
    const dx = screenX - CENTER_X;
    const dy = screenY - ORIGIN_Y;
    const col = Math.floor((dx / (TILE_W / 2) + dy / (TILE_H / 2)) / 2);
    const row = Math.floor((dy / (TILE_H / 2) - dx / (TILE_W / 2)) / 2);
    return { row, col };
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

    // 꾸미기 모드 상태
    decorateMode: false,
    pendingBuyItemId: null,
    movingFurnUid: null,
    hoverCell: null,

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

      // 저장된 커피부릉 파견 상태 복원
      const initSt = State.get();
      if (initSt.truckDispatched && Date.now() < initSt.truckReadyAt) {
        this.truckAnimPhase = 'away';
      }

      this.resizeCanvas();
      window.addEventListener('resize', () => this.resizeCanvas());

      this.canvas.addEventListener('click', (e) => this.handleCanvasClick(e));
      this.canvas.addEventListener('mousemove', (e) => this.handlePointerMove(e));
      this.canvas.addEventListener('touchmove', (e) => {
        if (!this.decorateMode || !e.touches[0]) return;
        this.handlePointerMove(e.touches[0]);
      }, { passive: true });
      this.canvas.addEventListener('mouseleave', () => { this.hoverCell = null; });

      this.idleHandle = setInterval(() => this.tickIdleRevenue(), GAME_CONFIG.idleTickMs);
      this.nextSpawnAt = performance.now() + 700;
      this.lastTs = performance.now();

      const loop = (ts) => {
        const dt = Math.min(0.08, (ts - this.lastTs) / 1000);
        this.lastTs = ts;
        this.update(dt, ts);
        if (this.active) this.render(ts);
        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    },

    setActive(flag) {
      this.active = flag;
      if (flag) this.resizeCanvas();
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

    clientToLogical(e) {
      const rect = this.canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
      const y = ((e.clientY - rect.top) / rect.height) * LOGICAL_H;
      const { row, col } = isoToGrid(x, y);
      return { x, y, r: row, c: col };
    },

    handlePointerMove(e) {
      if (!this.decorateMode) {
        this.hoverCell = null;
        return;
      }
      const { r, c } = this.clientToLogical(e);
      this.hoverCell = r >= 0 && r < 14 && c >= 0 && c < 14 ? { r, c } : null;
    },

    setDecorateMode(flag) {
      this.decorateMode = Boolean(flag);
      if (!this.decorateMode) {
        this.pendingBuyItemId = null;
        this.movingFurnUid = null;
      }
      if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
    },

    startPlaceNewFurniture(itemId) {
      this.decorateMode = true;
      this.movingFurnUid = null;
      this.pendingBuyItemId = itemId;
      if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
    },

    triggerBuildBounce() {
      this.buildBounceStart = performance.now();
      this.buildDust = [];
      const anchor = gridToIso(3.5, 5.5);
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

    dispatchCoffeeTruck() {
      const st = State.get();
      if (st.buildingStage < 4) {
        this.callbacks.onToast('최종 완공(4차 플래그십) 시 커피부릉 케이터링이 열립니다!');
        return false;
      }
      const now = Date.now();
      if (st.truckDispatched && now < st.truckReadyAt) {
        const left = Math.ceil((st.truckReadyAt - now) / 1000);
        this.callbacks.onToast(`🚚 커피부릉이 진안군 케이터링 중이에요! (${left}초 후 귀환)`);
        return false;
      }

      st.truckDispatched = true;
      st.truckReadyAt = now + GAME_CONFIG.truckCooldownSec * 1000;
      State.save();

      this.truckAnimPhase = 'departing';
      this.truckAnimStart = performance.now();
      AudioFX.shuffle();
      this.spawnFloat(515, 400, `🚚 부릉부릉! 진안군 출동!`, '#D97214');
      this.callbacks.onToast(`🚚 커피부릉 출발! ${GAME_CONFIG.truckCooldownSec}초 후 보너스를 싣고 돌아옵니다.`);
      if (this.callbacks.onStateChanged) this.callbacks.onStateChanged();
      return true;
    },

    completeTruckReturn(ts) {
      const st = State.get();
      st.truckDispatched = false;
      st.truckReadyAt = 0;
      st.gold += GAME_CONFIG.truckRewardGold;
      st.beans += GAME_CONFIG.truckRewardBeans;
      State.save();

      this.truckAnimPhase = 'returning';
      this.truckAnimStart = ts;
      AudioFX.stageClear();
      this.spawnFloat(510, 395, `🎉 케이터링 완료! +${GAME_CONFIG.truckRewardGold}G +${GAME_CONFIG.truckRewardBeans}🫘`, '#D96A14');
      this.callbacks.onToast(`🚚 커피부릉 귀환! 케이터링 보너스 +${GAME_CONFIG.truckRewardGold}G, 원두 +${GAME_CONFIG.truckRewardBeans}!`);
      if (this.callbacks.onStateChanged) this.callbacks.onStateChanged();
    },

    handleCanvasClick(e) {
      const { x, y, r, c } = this.clientToLogical(e);
      const st = State.get();

      // 우측 도로변 주차된 커피부릉 트럭 & [🚚 커피부릉 출동!] 말풍선 클릭 감지
      if (!this.decorateMode && st.buildingStage >= 4 && x > 435 && x < 630 && y > 335 && y < 525) {
        this.dispatchCoffeeTruck();
        return;
      }

      if (!this.decorateMode) return;
      if (r < 0 || r >= 14 || c < 0 || c >= 14) return;

      // 1) 신규 가구 구매 & 배치
      if (this.pendingBuyItemId) {
        const def = FURNITURE_MAP[this.pendingBuyItemId];
        const check = State.canPlaceFurnitureAt(this.pendingBuyItemId, r, c);
        if (!check.ok) {
          AudioFX.wrong();
          this.callbacks.onToast(check.reason);
          return;
        }
        if (st.beans < def.beanCost || st.gold < def.goldCost) {
          AudioFX.wrong();
          this.callbacks.onToast('원두 또는 골드가 부족해요!');
          return;
        }
        st.beans -= def.beanCost;
        st.gold -= def.goldCost;
        st.placedFurniture.push({ uid: st.nextFurnUid++, itemId: def.id, r, c });
        State.save();
        AudioFX.coin();
        const sr = def.spanR || 1;
        const sc = def.spanC || 1;
        const pt = gridToIso(r + sr / 2, c + sc / 2);
        this.spawnFloat(pt.x, pt.y - 24, `${def.icon} +${def.interiorScore}✨`, '#3B7D4E');
        this.pendingBuyItemId = null;
        this.callbacks.onToast(`${def.name}을(를) [${check.zone.name}]에 배치했어요!`);
        if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
        if (this.callbacks.onStateChanged) this.callbacks.onStateChanged();
        return;
      }

      // 2) 기존 가구 이동 확정
      if (this.movingFurnUid !== null) {
        const target = st.placedFurniture.find((p) => p.uid === this.movingFurnUid);
        if (!target) {
          this.movingFurnUid = null;
          return;
        }
        if (target.r === r && target.c === c) {
          this.movingFurnUid = null;
          AudioFX.click();
          if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
          return;
        }
        const check = State.canPlaceFurnitureAt(target.itemId, r, c, target.uid);
        if (!check.ok) {
          AudioFX.wrong();
          this.callbacks.onToast(check.reason);
          return;
        }
        target.r = r;
        target.c = c;
        State.save();
        AudioFX.click();
        this.movingFurnUid = null;
        this.callbacks.onToast('가구를 새 위치로 이동했어요!');
        if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
        return;
      }

      // 3) 기존 가구 선택 (2x2 가구 어느 칸을 눌러도 선택됨)
      const hit = State.findPlacedAtCell(r, c);
      if (hit) {
        this.movingFurnUid = hit.uid;
        AudioFX.click();
        const def = FURNITURE_MAP[hit.itemId];
        this.callbacks.onToast(`${def.name} 선택됨 — 연두색 마름모 칸을 눌러 이동하세요!`);
        if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
      }
    },

    spawnFloat(x, y, text, color = '#945016') {
      this.floats.push({ x, y, text, color, life: 0, maxLife: 1.55 });
    },

    tickIdleRevenue() {
      const st = State.get();
      const m = State.getMetrics();
      const gain = GAME_CONFIG.idleBaseGoldPerTick + Math.round(m.interiorScore * 0.08) + st.buildingStage * 4;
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

      // 배치된 좌석 가구 (2x2 노란 파라솔 = 2석, 원목 테이블 = 2석)
      const seatFurns = st.placedFurniture.filter((pf) => {
        const def = FURNITURE_MAP[pf.itemId];
        return def && def.seats > 0;
      });
      for (const pf of seatFurns) {
        const def = FURNITURE_MAP[pf.itemId];
        const sr = def.spanR || 1;
        const sc = def.spanC || 1;
        const slots =
          sr >= 2
            ? [
                { r: pf.r + 0.55, c: pf.c + 0.45, key: `${pf.uid}_a` },
                { r: pf.r + 1.15, c: pf.c + 1.15, key: `${pf.uid}_b` }
              ]
            : [
                { r: pf.r + 0.1, c: pf.c + 0.1, key: `${pf.uid}_a` },
                { r: pf.r + 0.45, c: pf.c + 0.45, key: `${pf.uid}_b` }
              ];
        for (const sl of slots) {
          if (!used.has(sl.key)) return sl;
        }
      }

      // Stage 3 우측 블랙 홀 기본 좌석 & Stage 4 좌측 브루커피연구소 내부 좌석
      if (st.buildingStage >= 3) {
        const hallSpots = [
          { r: 6.2, c: 10.2, key: 'hall1' },
          { r: 8.6, c: 10.6, key: 'hall2' }
        ];
        if (st.buildingStage >= 4) {
          hallSpots.push(
            { r: 7.8, c: 2.6, key: 'lab1' },
            { r: 9.5, c: 2.8, key: 'lab2' }
          );
        }
        for (const sp of hallSpots) {
          if (!used.has(sp.key)) return sp;
        }
      }
      return null;
    },

    spawnGuest() {
      const m = State.getMetrics();
      if (this.guests.length >= m.maxGuests) return;
      const look = CHIBI_GUESTS[Math.floor(Math.random() * CHIBI_GUESTS.length)];
      const menu = this.pickMenuForGuest();

      // 전면 2단 계단 (row=14.6, col=7.5~9.5)으로 중앙 마당을 따라 입장
      this.guests.push({
        uid: this.guestSeq++,
        look,
        menu,
        r: 14.9,
        c: 8.2 + (Math.random() - 0.5) * 1.1,
        facing: 1, // 화면 가로 이동 방향 (+1=오른쪽, -1=왼쪽)
        state: 'entering_stairs',
        stateTimer: 0,
        orderC: 5.2 + Math.random() * 2.6,
        seatTarget: null,
        bubbleIcon: '',
        bubbleSub: '',
        photoChecked: false,
        resumeState: ''
      });
    },

    // 힙망이 포토존 근처를 지날 때 '📸 찰칵!' 특수 효과 트리거 검사
    tryTriggerHipmangiPhoto(g) {
      if (g.photoChecked) return false;
      const st = State.get();
      const photoZones = st.placedFurniture
        .filter((pf) => pf.itemId === 'hipmangi_standee')
        .map((pf) => ({ r: pf.r, c: pf.c }));
      if (st.buildingStage >= 4) {
        photoZones.push({ r: 12.6, c: 11.4 });
      }
      if (photoZones.length === 0) return false;

      const near = photoZones.find((pz) => Math.hypot(g.r - pz.r, g.c - pz.c) <= 2.5);
      if (!near) return false;

      g.photoChecked = true;
      if (Math.random() > GAME_CONFIG.hipmangiPhotoChance) return false;

      g.resumeState = g.state;
      g.state = 'photo_pose';
      g.stateTimer = 0;
      g.bubbleIcon = '📸';
      g.bubbleSub = '찰칵!';

      // 2배 팁 골드 + 분홍 하트 즉시 드롭!
      const tipGold = State.getMenuUnitPrice(g.menu.id, true);
      const heartBonus = 4;
      st.gold += tipGold;
      st.hearts += heartBonus;
      State.save();

      const pt = gridToIso(g.r + 0.5, g.c + 0.5);
      this.photoFlashes.push({ x: pt.x, y: pt.y - 22, life: 0, maxLife: 0.45 });
      this.spawnFloat(pt.x, pt.y - 46, `📸 +${tipGold}G 2배 팁! ♥+${heartBonus}`, '#E04878');
      if (this.active) AudioFX.coin();
      if (this.callbacks.onHudSync) this.callbacks.onHudSync();
      return true;
    },

    completeGuestSale(guest) {
      const st = State.get();
      const m = State.getMetrics();
      const menuSt = st.menus[guest.menu.id] || { stock: 0, level: 1 };
      const hadStock = menuSt.stock > 0;
      if (hadStock) menuSt.stock -= 1;

      let earned = State.getMenuUnitPrice(guest.menu.id, hadStock);
      // Stage 3 사모님 합류 시 브런치/델리 메뉴(샌드위치·샐러드·수제청) 추가 단가 보너스
      const isBrunchMenu = ['club_sandwich', 'ricotta_salad', 'lemon_ade'].includes(guest.menu.id);
      if (st.buildingStage >= 3 && isBrunchMenu) {
        earned += GAME_CONFIG.wifeBrunchBonusGold;
        this.wifeActiveUntil = performance.now() + 1800;
      }
      const isTip = Math.random() < m.tipChance;
      if (isTip) earned = Math.round(earned * (1 + GAME_CONFIG.tipBonusRatio));
      const heartsGain = isTip ? 3 : 1;

      st.gold += earned;
      st.hearts += heartsGain;
      st.totalGuestsServed += 1;
      State.save();

      const pt = gridToIso(guest.r + 0.5, guest.c + 0.5);
      const txt = isTip ? `🪙+${earned}G 팁! ♥+${heartsGain}` : `🪙+${earned}G ♥+${heartsGain}`;
      this.spawnFloat(pt.x, pt.y - 42, txt, isTip ? '#D96A14' : '#D64F7B');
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
      if (ts >= this.nextSpawnAt) {
        this.spawnGuest();
        this.nextSpawnAt = ts + m.guestSpawnMs;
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
          if (this.moveToward(g, 11.4, 7.2, dt)) {
            g.state = 'to_counter';
          }
        } else if (g.state === 'to_counter') {
          if (this.tryTriggerHipmangiPhoto(g)) continue;
          if (this.moveToward(g, 5.1, g.orderC, dt)) {
            g.state = 'ordering';
            g.stateTimer = 0;
            g.bubbleIcon = g.menu.icon;
            g.bubbleSub = g.menu.shortName;
            // 손님 주문 시 커피 담당 대표(남편 바리스타) & 브런치 담당 사모님 반응 트리거!
            this.husbandActiveUntil = ts + 1500;
            if (st.buildingStage >= 3 && ['club_sandwich', 'ricotta_salad', 'lemon_ade'].includes(g.menu.id)) {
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
            g.bubbleIcon = g.menu.icon;
            g.bubbleSub = '힐링';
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
          if (g.r < 11.6) {
            if (this.tryTriggerHipmangiPhoto(g)) continue;
            this.moveToward(g, 11.8, 7.6, dt);
          } else if (this.moveToward(g, 15.2, 8.6, dt)) {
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

      // 1. 참고 일러스트 감성의 민트 하늘 -> 따뜻한 크림 파스텔 배경
      this.drawPastelBackdrop(ctx);

      // 2. 14x14 아이소메트릭 우드 데크 + 14px 입체 옆면 + 전면 2단 계단
      this.drawIsometricDeckAndStairs(ctx);

      // 3. [꾸미기 모드] 반투명 흰색 마름모 가이드 선 & 연두/분홍 하이라이트
      if (this.decorateMode) {
        this.drawIsoDecorateOverlay(ctx, bStage);
      }

      // 4. Painter's Algorithm 깊이 정렬 큐 (depth = row + col 오름차순)
      const queue = [];

      // (A) 뒤쪽 정면 중앙 건물 (Stage 0~2+: 노란 메인 컨테이너 'BREWCOFFEE Lab')
      queue.push({
        depth: 2.8 + 5.8,
        sub: 0,
        draw: () => this.drawRearBuilding(ctx, bStage, ts)
      });

      // (B) Stage 4: 좌측 날개 블랙 독채 ('브루커피연구소 7-9' — 실제 사진 ㄷ자 좌측 동!)
      if (bStage >= 4) {
        queue.push({
          depth: 8.6 + 2.4,
          sub: 1,
          draw: () => this.drawLeftBlackCabin(ctx, ts)
        });
      }

      // (C) Stage 3+: 우측 날개 블랙 통유리 독채 홀 (실제 사진 ㄷ자 우측 동!)
      if (bStage >= 3) {
        queue.push({
          depth: 6.2 + 11.4,
          sub: 1,
          draw: () => this.drawRightBlackHall(ctx, ts)
        });
      }

      // (D) 바리스타 부부 스태프 배치
      // Stage 1+: 노란 컨테이너 픽업 창구 앞 커피 담당 대표 (남편 바리스타)
      if (bStage >= 1) {
        queue.push({
          depth: 4.5 + 5.3,
          sub: 2,
          draw: () => this.drawChibiBarista(ctx, 4.5, 5.3, ts)
        });
      }
      // Stage 3+: 우측 블랙 통유리 홀 입구 브런치·델리 담당 사모님 (아내 바리스타)
      if (bStage >= 3) {
        queue.push({
          depth: 6.9 + 9.1,
          sub: 2,
          draw: () => this.drawBaristaWife(ctx, 6.9, 9.1, ts)
        });
      }

      // (D) Stage 2+ 아기자기한 기본 꽃화분 데코 (건물 입구 & 계단 옆)
      if (bStage >= 2) {
        queue.push({ depth: 4.2 + 8.1, sub: 2, draw: () => this.drawMiniFlowerPot(ctx, 4.2, 8.1, '#F6A6B2') });
        queue.push({ depth: 11.8 + 11.6, sub: 2, draw: () => this.drawMiniFlowerPot(ctx, 11.8, 11.6, '#F59B6E') });
      }

      // (E) 플레이어가 배치한 14x14 가구·설비 (1x1 및 2x2 중심 깊이 정렬)
      st.placedFurniture.forEach((pf) => {
        const def = FURNITURE_MAP[pf.itemId];
        const sr = (def && def.spanR) || 1;
        const sc = (def && def.spanC) || 1;
        queue.push({
          depth: (pf.r + sr - 0.5) + (pf.c + sc - 0.5),
          sub: 3,
          draw: () => this.drawIsoFurniture(ctx, pf)
        });
      });

      // (F) 이동/착석 중인 2등신 치비 손님들
      this.guests.forEach((g) => {
        queue.push({
          depth: g.r + g.c + 0.6,
          sub: 4,
          draw: () => this.drawChibiGuest(ctx, g, ts)
        });
      });

      // (G) 좌측 앞쪽 검정 철제 난간 (deck_iso_base.png에 이미 난간이 그려져 있으면 중복 생략)
      if (!SpriteLoader.get(ASSET_PATHS.deckBase)) {
        queue.push({
          depth: 13.8 + 3.5,
          sub: 5,
          draw: () => this.drawLeftBlackRailing(ctx)
        });
      }

      // (H) Stage 4 계단 옆 '힙망이' 포토존 입간판
      if (bStage >= 4) {
        queue.push({
          depth: 13.4 + 12.2,
          sub: 6,
          draw: () => this.drawHipmangiStandee(ctx, 13.2, 12.2)
        });
      }

      // Painter's Algorithm 정렬 및 실행 (뒤쪽 북서 -> 앞쪽 남동 순서)
      queue.sort((a, b) => (a.depth !== b.depth ? a.depth - b.depth : a.sub - b.sub));
      queue.forEach((item) => item.draw());

      // 5. Stage 4 데크 상공 감성 스트링 라이트 (최상위 레이어)
      if (bStage >= 4) {
        this.drawStringLights(ctx, ts);
      }

      // 6. Stage 4 정면 계단 아래 도로변 모바일 커피트럭 '커피부릉' & 말풍선 버튼
      if (bStage >= 4) {
        this.drawCoffeeVroomTruck(ctx, ts);
      }

      // 7. 힙망이 카메라 플래시 이펙트 & 건물 착지 먼지 & 플로팅 코인/하트
      this.drawPhotoFlashes(ctx);
      this.drawBuildDust(ctx, ts);
      this.drawFloats(ctx);

      ctx.restore();
    },

    drawPastelBackdrop(ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      grad.addColorStop(0, '#D2EFF2');
      grad.addColorStop(0.42, '#EAF7F1');
      grad.addColorStop(1, '#FFF5E4');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // 멀리 은은하게 비치는 진안 마이산 실루엣
      ctx.save();
      ctx.fillStyle = 'rgba(130, 178, 152, 0.2)';
      ctx.beginPath();
      ctx.moveTo(42, 220);
      ctx.lineTo(122, 112);
      ctx.quadraticCurveTo(135, 98, 148, 112);
      ctx.lineTo(205, 220);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(160, 220);
      ctx.lineTo(226, 124);
      ctx.quadraticCurveTo(238, 110, 250, 124);
      ctx.lineTo(318, 220);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    },

    drawIsometricDeckAndStairs(ctx) {
      // 하이브리드 1순위: assets/deck_iso_base.png (누끼+트림 완료된 14x14 쿼터뷰 데크)
      const deckSprite = SpriteLoader.get(ASSET_PATHS.deckBase);
      if (deckSprite) {
        const targetW = 626;
        const targetH = Math.round((deckSprite.height / deckSprite.width) * targetW);
        const drawX = Math.round((LOGICAL_W - targetW) / 2);
        const drawY = Math.round(ORIGIN_Y + 320 - targetH);
        ctx.drawImage(deckSprite, drawX, drawY, targetW, targetH);
        return;
      }

      const pTop = gridToIso(0, 0);
      const pRight = gridToIso(0, 14);
      const pBot = gridToIso(14, 14);
      const pLeft = gridToIso(14, 0);

      // 부드러운 전체 데크 바닥 그림자
      ctx.save();
      ctx.fillStyle = 'rgba(130, 92, 58, 0.16)';
      ctx.beginPath();
      ctx.moveTo(pTop.x, pTop.y + 18);
      ctx.lineTo(pRight.x + 8, pRight.y + 22);
      ctx.lineTo(pBot.x, pBot.y + 28);
      ctx.lineTo(pLeft.x - 8, pLeft.y + 22);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 데크 입체 옆면 (SW 좌하 면 14px)
      ctx.fillStyle = '#B87B4B';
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
      ctx.fillStyle = '#9F653A';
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
      for (let i = 1; i < 14; i++) {
        const sw = gridToIso(14, i);
        ctx.beginPath(); ctx.moveTo(sw.x, sw.y); ctx.lineTo(sw.x, sw.y + DECK_DEPTH_PX); ctx.stroke();
        const se = gridToIso(i, 14);
        ctx.beginPath(); ctx.moveTo(se.x, se.y); ctx.lineTo(se.x, se.y + DECK_DEPTH_PX); ctx.stroke();
      }

      // 데크 윗면 (폴백 절차적 오크/메이플 나무판자 마름모)
      ctx.save();
      traceDiamond(ctx, 0, 0, 14, 14);
      ctx.clip();

      const woodGrad = ctx.createLinearGradient(pTop.x, pTop.y, pBot.x, pBot.y);
      woodGrad.addColorStop(0, '#E9C494');
      woodGrad.addColorStop(0.5, '#E2B681');
      woodGrad.addColorStop(1, '#D5A26B');
      ctx.fillStyle = woodGrad;
      ctx.fillRect(pLeft.x, pTop.y, pRight.x - pLeft.x, pBot.y - pTop.y);

      ctx.strokeStyle = 'rgba(122, 74, 38, 0.25)';
      ctx.lineWidth = 1.15;
      for (let r = 0.5; r < 14; r += 0.5) {
        const a = gridToIso(r, 0);
        const b = gridToIso(r, 14);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(122, 74, 38, 0.16)';
      for (let r = 0; r < 14; r++) {
        for (let c = (r % 2) + 2; c < 14; c += 3) {
          const a = gridToIso(r, c);
          const b = gridToIso(r + 0.5, c);
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }
      ctx.restore();

      // 데크 테두리 둥근 에스프레소 외곽선
      traceDiamond(ctx, 0, 0, 14, 14);
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // 전면 중앙 2단 나무 계단
      const stairColor = { top: '#E3B682', left: '#BD804F', right: '#A3683C', strokeWidth: 2 };
      drawIsoBox(ctx, 14, 7.6, 1.5, 4.0, 5, stairColor);
      drawIsoBox(ctx, 14, 7.6, 0.78, 4.0, 10, stairColor);
    },

    drawIsoDecorateOverlay(ctx, bStage) {
      // 구역별 반투명 가이드
      Object.values(DECK_ZONES).forEach((z) => {
        const unlocked = bStage >= z.reqStage;
        const sr = z.rMax - z.rMin + 1;
        const sc = z.cMax - z.cMin + 1;
        traceDiamond(ctx, z.rMin, z.cMin, sr, sc);
        ctx.fillStyle = unlocked ? 'rgba(139, 224, 152, 0.22)' : 'rgba(90, 74, 68, 0.26)';
        ctx.fill();
        ctx.strokeStyle = unlocked ? 'rgba(65, 148, 82, 0.65)' : 'rgba(90, 74, 68, 0.5)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        const mid = gridToIso((z.rMin + z.rMax + 1) / 2, (z.cMin + z.cMax + 1) / 2);
        ctx.fillStyle = unlocked ? '#24592F' : '#FFFDF7';
        ctx.font = '800 10.5px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(unlocked ? z.name : `🔒 ${z.name}`, mid.x, mid.y + 4);
        ctx.textAlign = 'left';
      });

      // 반투명 흰색 14×14 마름모 가이드 선
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.lineWidth = 0.9;
      for (let i = 1; i < 14; i++) {
        const a = gridToIso(i, 0);
        const b = gridToIso(i, 14);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        const c = gridToIso(0, i);
        const d = gridToIso(14, i);
        ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.stroke();
      }

      // 마우스/터치 호버 마름모 하이라이트 (1x1 또는 2x2 크기 자동 반영, 배치 가능=연두, 불가=분홍)
      if (this.hoverCell) {
        const { r, c } = this.hoverCell;
        let valid = true;
        let spanR = 1;
        let spanC = 1;
        if (this.pendingBuyItemId) {
          const def = FURNITURE_MAP[this.pendingBuyItemId];
          spanR = (def && def.spanR) || 1;
          spanC = (def && def.spanC) || 1;
          valid = State.canPlaceFurnitureAt(this.pendingBuyItemId, r, c).ok;
        } else if (this.movingFurnUid !== null) {
          const item = State.get().placedFurniture.find((p) => p.uid === this.movingFurnUid);
          if (item) {
            const def = FURNITURE_MAP[item.itemId];
            spanR = (def && def.spanR) || 1;
            spanC = (def && def.spanC) || 1;
            valid = State.canPlaceFurnitureAt(item.itemId, r, c, item.uid).ok;
          }
        } else {
          const z = State.getZoneAt(r, c);
          valid = Boolean(z && bStage >= z.reqStage);
        }

        traceDiamond(ctx, r, c, spanR, spanC);
        ctx.fillStyle = valid ? 'rgba(126, 224, 138, 0.62)' : 'rgba(247, 138, 162, 0.62)';
        ctx.fill();
        ctx.strokeStyle = valid ? '#2F8A44' : '#C93A5C';
        ctx.lineWidth = 2.2;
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

    // Stage 0~2+ 후면 건물 (Stage 0 빈 데크 -> Stage 1 미니 부스 -> Stage 2+ 시그니처 옐로우 컨테이너)
    drawRearBuilding(ctx, bStage, ts) {
      // Stage 0: deck_iso_base.png가 로드되었으면 빈 우드 데크만 깔끔하게 표시
      if (bStage === 0 && SpriteLoader.get(ASSET_PATHS.deckBase)) {
        return;
      }

      const bounce = this.getBuildBounceTransform(ts);
      const anchor = bStage === 1 ? gridToIso(2.7, 5.6) : gridToIso(2.9, 5.7);

      ctx.save();
      ctx.translate(anchor.x, anchor.y + bounce.dy);
      ctx.scale(bounce.sx, bounce.sy);
      ctx.translate(-anchor.x, -anchor.y);

      // 하이브리드 1순위: Stage 1 미니 컨테이너 PNG / Stage 2+ 옐로우 메인 컨테이너 PNG
      if (bStage === 1) {
        const miniSprite = SpriteLoader.get(ASSET_PATHS.buildings.stage1Mini);
        if (miniSprite) {
          const w = 178;
          const h = Math.round((miniSprite.height / miniSprite.width) * w);
          // 데크 뒤편 중앙 기준점에 발바닥 기준으로 안착
          ctx.drawImage(miniSprite, Math.round(anchor.x - w * 0.5), Math.round(anchor.y - h * 0.84), w, h);
          ctx.restore();
          return;
        }
      } else if (bStage >= 2) {
        const yellowSprite = SpriteLoader.get(ASSET_PATHS.buildings.stage2Yellow);
        if (yellowSprite) {
          const w = 252;
          const h = Math.round((yellowSprite.height / yellowSprite.width) * w);
          // 실제 브루커피연구소 ㄷ자 배치를 위해 뒤쪽 중앙에 깔끔하게 정렬
          ctx.drawImage(yellowSprite, Math.round(anchor.x - w * 0.48), Math.round(anchor.y - h * 0.80), w, h);
          ctx.restore();
          return;
        }
      }

      if (bStage === 0) {
        // Stage 0: 귀퉁이 미니 핸드드립 가판대 + 지붕 위 '커피브루' 미니 간판
        drawIsoBox(ctx, 2.2, 4.0, 1.5, 2.8, 26, {
          top: '#FFF6E6',
          left: '#C78954',
          right: '#A86E3E'
        });
        drawIsoBox(ctx, 2.0, 3.8, 1.8, 3.2, 7, {
          top: '#FFD447',
          left: '#F2B824',
          right: '#D99E18'
        });
        this.drawRooftopSignboard(ctx, 3.55, 4.15, 6.65, 29, 20, '커피브루', 11);
      } else if (bStage === 1) {
        // Stage 1: 아담한 소형 크림·옐로우 컨테이너 부스 + 지붕 위 '커피브루' 간판
        const r = 1.3;
        const c = 3.2;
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
        const r = 0.6;
        const c = 1.6;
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

        // 상단 입체 크림 간판 ('커피브루')
        this.drawRooftopSignboard(ctx, r + sr - 0.25, c + 0.75, c + sc - 0.75, H, 28, '커피브루', 15);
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

    // Stage 4: 실제 사진 좌측 철제 난간 안쪽 [브루커피연구소 7-9] 블랙 통유리 독채 (내부 테이블 투시!)
    drawLeftBlackCabin(ctx, ts) {
      const bounce = this.getBuildBounceTransform(ts);
      const anchor = gridToIso(8.6, 2.4);

      ctx.save();
      ctx.translate(anchor.x, anchor.y + bounce.dy);
      ctx.scale(bounce.sx, bounce.sy);
      ctx.translate(-anchor.x, -anchor.y);

      const r = 6.2;
      const c = 0.7;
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

    // Stage 3+: 실제 사진 우측 날개(중앙 마당을 마주보는 우측 구역) 블랙 통유리 독채 홀
    drawRightBlackHall(ctx, ts) {
      const bounce = this.getBuildBounceTransform(ts);
      const anchor = gridToIso(6.0, 11.4);

      ctx.save();
      ctx.translate(anchor.x, anchor.y + bounce.dy);
      ctx.scale(bounce.sx, bounce.sy);
      ctx.translate(-anchor.x, -anchor.y);

      // 하이브리드 1순위: assets/building_stage3_hall.png (우측 날개에 중앙 마당 비워두고 밀착)
      const hallSprite = SpriteLoader.get(ASSET_PATHS.buildings.stage3Hall);
      if (hallSprite) {
        const w = 192;
        const h = Math.round((hallSprite.height / hallSprite.width) * w);
        ctx.drawImage(hallSprite, Math.round(anchor.x - w * 0.42), Math.round(anchor.y - h * 0.72), w, h);
        ctx.restore();
        return;
      }

      const r = 3.2;
      const c = 8.8;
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

    // 좌측 앞쪽 검정 철제 난간 (참고 일러스트처럼 금색 기둥 캡 포함)
    drawLeftBlackRailing(ctx) {
      const drawRailSegment = (p1, p2, posts) => {
        // 상단 & 중단 가로 바
        ctx.strokeStyle = '#2E3036';
        ctx.lineWidth = 4.2;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y - 26); ctx.lineTo(p2.x, p2.y - 26); ctx.stroke();
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y - 14); ctx.lineTo(p2.x, p2.y - 14); ctx.stroke();

        // 수직 기둥 + 금색 장식 캡
        for (let i = 0; i <= posts; i++) {
          const t = i / posts;
          const px = p1.x + (p2.x - p1.x) * t;
          const py = p1.y + (p2.y - p1.y) * t;
          ctx.strokeStyle = '#26282E';
          ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py - 29); ctx.stroke();
          ctx.fillStyle = '#F2C94C';
          ctx.beginPath(); ctx.arc(px, py - 30, 2.6, 0, Math.PI * 2); ctx.fill();
        }
      };

      // 좌측 앞면 난간 (row=14, col=0..7.4)
      drawRailSegment(gridToIso(14, 0.1), gridToIso(14, 7.3), 4);
      // 좌측 측면 난간 일부 (col=0, row=7.5..14)
      drawRailSegment(gridToIso(7.5, 0.1), gridToIso(14, 0.1), 3);
    },

    // 아기자기한 배치 가구 아이소메트릭 미니어처 렌더링 (Step 2 PNG 스프라이트 + 2x2 지원)
    drawIsoFurniture(ctx, pf) {
      const def = FURNITURE_MAP[pf.itemId];
      const sr = (def && def.spanR) || 1;
      const sc = (def && def.spanC) || 1;
      const pt = gridToIso(pf.r + sr / 2, pf.c + sc / 2);
      const isMoving = this.movingFurnUid === pf.uid;

      ctx.save();
      if (isMoving) {
        ctx.shadowColor = '#FFD43B';
        ctx.shadowBlur = 14;
      }

      // 하이브리드 PNG 스프라이트 지원 (자동 누끼 전처리 포함)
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
        drawChair(-14, 2);
        drawChair(14, -2);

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
      } else if (id === 'planter_pot') {
        this.drawMiniFlowerPot(ctx, pf.r + 0.5, pf.c + 0.5, '#72B877', true);
      } else if (id === 'wood_table') {
        drawIsoBox(ctx, pf.r + 0.15, pf.c + 0.15, 0.72, 0.72, 13, {
          top: '#E0AC74',
          left: '#BD834B',
          right: '#A16B38',
          strokeWidth: 1.8
        });
        // 위 작은 커피잔 2개
        ctx.fillStyle = '#FFFDF7';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(pt.x - 4, pt.y - 13, 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(pt.x + 5, pt.y - 11, 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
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

    // Stage 1+ 커피 담당 대표 (char_barista_husband.png) — 주문 시 통통 바운스 + ☕ 이펙트
    drawChibiBarista(ctx, row, col, ts) {
      const pt = gridToIso(row, col);
      const isActive = ts < this.husbandActiveUntil;
      const bob = isActive ? Math.abs(Math.sin(ts * 0.02)) * 5.5 : Math.sin(ts * 0.005) * 1.4;
      const sprite = SpriteLoader.get(ASSET_PATHS.characters.baristaHusband);

      ctx.save();
      ctx.translate(pt.x, pt.y);

      // 발밑 타원 그림자
      ctx.fillStyle = 'rgba(74, 49, 35, 0.24)';
      ctx.beginPath(); ctx.ellipse(0, 2, 13, 5.5, 0, 0, Math.PI * 2); ctx.fill();

      ctx.save();
      ctx.translate(0, -bob);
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
        ctx.fillStyle = '#FFFDF7';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(-24, floatY, 48, 21, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = OUTLINE;
        ctx.font = '900 11px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('☕ 추출!', 0, floatY + 14.5);
        ctx.textAlign = 'left';
      }
      ctx.restore();
    },

    // Stage 3+ 브런치·델리 담당 사모님 (char_barista_wife.png) — 우측 블랙 홀 입구 합류
    drawBaristaWife(ctx, row, col, ts) {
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

      // 브런치 주문 처리 중 반짝 이펙트 말풍선
      if (isActive) {
        const floatY = -60 - Math.abs(Math.sin(ts * 0.015)) * 4;
        ctx.fillStyle = '#FFF4C7';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(-28, floatY, 56, 21, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = OUTLINE;
        ctx.font = '900 10.5px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🥪 브런치!', 0, floatY + 14.5);
        ctx.textAlign = 'left';
      }
      ctx.restore();
    },

    // Step 3 손님 4종 (young_woman / kid / hiker / senior) — Bobbing + 가로 반전 + 그림자
    drawChibiGuest(ctx, g, ts) {
      const pt = gridToIso(g.r + 0.5, g.c + 0.5);
      const isWalking = g.state !== 'drinking' && g.state !== 'ordering' && g.state !== 'photo_pose';
      const bob = isWalking ? Math.abs(Math.sin(ts * 0.014 + g.uid)) * 4.5 : 0;
      const look = g.look;
      const sprite = SpriteLoader.getNamed(look.spriteKey);

      ctx.save();
      ctx.translate(pt.x, pt.y);

      // 발밑 반투명 타원 그림자
      ctx.fillStyle = 'rgba(74, 49, 35, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, 2, 11.5 - bob * 0.35, 4.8 - bob * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();

      // 캐릭터 본체 (상하 바운스 + 이동 방향에 따른 자연스러운 가로 반전)
      ctx.save();
      ctx.translate(0, -bob);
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
      ctx.restore();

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

    // Stage 4 노란 컨테이너 ↔ 블랙 홀을 잇는 따뜻한 전구 스트링 라이트
    drawStringLights(ctx, ts) {
      const p1 = gridToIso(3.5, 7.6);
      const p2 = gridToIso(4.6, 10.6);
      const p3 = gridToIso(1.6, 8.2);
      const glow = 0.78 + Math.sin(ts * 0.006) * 0.22;

      const drawStrand = (ax, ay, bx, by, sag) => {
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + sag, bx, by);
        ctx.stroke();

        for (let i = 1; i <= 5; i++) {
          const t = i / 6;
          const x = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * ((ax + bx) / 2) + t * t * bx;
          const y = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * ((ay + by) / 2 + sag) + t * t * by;
          ctx.fillStyle = `rgba(255, 240, 150, ${glow})`;
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(x, y + 2, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      };

      drawStrand(p1.x, p1.y - 84, p2.x, p2.y - 72, 20);
      drawStrand(p3.x, p3.y - 84, p2.x + 12, p2.y - 74, 24);
    },

    // Stage 4 우측 도로 조금 뒤쪽에 주차 -> 앞방향(↙)으로 출발·귀환하는 '커피부릉' 트럭
    drawCoffeeVroomTruck(ctx, ts) {
      const st = State.get();
      // 우측 도로 뒤쪽 대기 위치 (앞방향 ↙으로 시원하게 주행할 공간 확보)
      const baseX = 528;
      const baseY = 434;

      // 출동 중(화면 밖)일 때는 도로 위에 귀환 카운트다운 말풍선 표시
      if (this.truckAnimPhase === 'away') {
        const left = Math.max(0, Math.ceil((st.truckReadyAt - Date.now()) / 1000));
        ctx.save();
        ctx.fillStyle = '#FFFDF7';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(baseX - 84, baseY - 22, 168, 26, 13);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = OUTLINE;
        ctx.font = '800 11px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`🚚 케이터링 중 (${left}초 후 귀환)`, baseX, baseY - 5);
        ctx.restore();
        return;
      }

      // 트럭 앞유리가 바라보는 정면 방향(↙, 2:1 아이소메트릭 도로 각도: dx=-1, dy=+0.5)으로 전진!
      const dx = -this.truckOffset;
      const dy = this.truckOffset * 0.5;
      const tx = baseX + dx;
      const ty = baseY + dy + this.truckRumble;
      const truckImg = SpriteLoader.get(ASSET_PATHS.truck);

      ctx.save();
      ctx.translate(tx, ty);

      // 출발 시 트럭 뒤쪽(우상단 배기구)에서 부릉부릉 구름 효과
      if (this.truckAnimPhase === 'departing') {
        const puff = (ts % 360) / 360;
        ctx.fillStyle = `rgba(255, 250, 236, ${0.88 - puff * 0.82})`;
        ctx.beginPath();
        ctx.arc(46 + puff * 28, -10 - puff * 14, 7 + puff * 6, 0, Math.PI * 2);
        ctx.fill();
      }

      if (truckImg) {
        const w = 122;
        const h = Math.round((truckImg.height / truckImg.width) * w);
        ctx.drawImage(truckImg, Math.round(-w * 0.5), Math.round(-h * 0.68), w, h);
      } else {
        ctx.fillStyle = 'rgba(74,49,35,0.22)';
        ctx.beginPath(); ctx.ellipse(0, 14, 42, 13, -0.25, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#FFD43B';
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
        ctx.fillStyle = OUTLINE;
        ctx.font = '900 10px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('☕ 커피부릉', -10, -4);
      }

      // 주차 대기 상태일 때 트럭 위 [🚚 커피부릉 출동!] 말풍선 버튼 표시
      if (this.truckAnimPhase === 'parked' && !st.truckDispatched) {
        const bob = Math.sin(ts * 0.006) * 2.5;
        ctx.translate(0, -76 + bob);
        ctx.fillStyle = '#FFD43B';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(-64, -14, 128, 26, 13);
        ctx.fill();
        ctx.stroke();
        // 꼬리
        ctx.beginPath();
        ctx.moveTo(-5, 12); ctx.lineTo(0, 18); ctx.lineTo(5, 12);
        ctx.fillStyle = '#FFD43B';
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = OUTLINE;
        ctx.font = '900 11.5px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🚚 커피부릉 출동!', 0, 3);
      }
      ctx.restore();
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
    }
  };

  global.CBCafe = CafeEngine;
})(window);
