// ============================================================================
// js/cafe.js — 14m×14m 우드 데크 5단계 건축 · 그리드 배치 · 손님 AI 엔진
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

  // 논리 캔버스 좌표계 (560 x 560)
  const LOGICAL_W = 560;
  const LOGICAL_H = 560;
  const DECK_LEFT = 28;
  const DECK_TOP = 84;
  const CELL_W = 36; // 14 * 36 = 504 (28..532)
  const CELL_H = 28; // 14 * 28 = 392 (84..476)

  const GUEST_PRESETS = [
    { role: '어린이',   hair: '#4A3327', shirt: '#F09459', skin: '#FCE1CA', size: 0.88 },
    { role: '직장인',   hair: '#2A2930', shirt: '#547391', skin: '#F9DAC0', size: 1.0 },
    { role: '어르신',   hair: '#C7C3BE', shirt: '#7C9473', skin: '#F7D7BC', size: 0.98 },
    { role: '등산객',   hair: '#3E2B22', shirt: '#D15B5B', skin: '#F7D5B8', size: 1.02 },
    { role: '카페손님', hair: '#5E3B26', shirt: '#D98CA0', skin: '#FDE3CE', size: 0.96 }
  ];

  const CafeEngine = {
    canvas: null,
    ctx: null,
    callbacks: null,
    rafId: null,
    lastTs: 0,
    active: true,

    // 꾸미기(그리드 배치/이동) 모드 상태
    decorateMode: false,
    pendingBuyItemId: null,   // 새로 구매해서 배치 대기 중인 가구 ID
    movingFurnUid: null,      // 기존 가구 이동 중인 uid
    hoverCell: null,          // { r, c }

    // 건물 '쿵!' 착지 바운스 애니메이션 상태
    buildBounceStart: 0,
    buildDust: [],

    // 커피부릉 트럭 주행 애니메이션 상태
    truckAnimStart: 0,
    truckX: 72,

    // 실시간 손님 AI & 플로팅 이펙트
    guests: [],
    guestSeq: 1,
    nextSpawnAt: 0,
    floats: [],
    idleHandle: null,

    init(canvasEl, callbacks) {
      this.canvas = canvasEl;
      this.ctx = canvasEl.getContext('2d');
      this.callbacks = callbacks || {};

      this.resizeCanvas();
      window.addEventListener('resize', () => this.resizeCanvas());

      // 캔버스 터치/클릭 이벤트 (그리드 배치, 가구 이동, 커피부릉 파견)
      this.canvas.addEventListener('click', (e) => this.handleCanvasClick(e));
      this.canvas.addEventListener('mousemove', (e) => this.handlePointerMove(e));
      this.canvas.addEventListener('mouseleave', () => { this.hoverCell = null; });

      // 기본 방치 매출 루프
      this.idleHandle = setInterval(() => this.tickIdleRevenue(), GAME_CONFIG.idleTickMs);

      this.nextSpawnAt = performance.now() + 900;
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
      const parentW = this.canvas.parentElement ? this.canvas.parentElement.clientWidth : 480;
      const size = Math.max(280, Math.min(520, parentW));
      const dpr = window.devicePixelRatio || 1;
      this.canvas.width = Math.round(size * dpr);
      this.canvas.height = Math.round(size * dpr);
      this.canvas.style.width = `${size}px`;
      this.canvas.style.height = `${size}px`;
    },

    // 화면 클릭 좌표 -> 논리 560x560 및 14x14 그리드 변환
    clientToLogical(e) {
      const rect = this.canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
      const y = ((e.clientY - rect.top) / rect.height) * LOGICAL_H;
      const c = Math.floor((x - DECK_LEFT) / CELL_W);
      const r = Math.floor((y - DECK_TOP) / CELL_H);
      return { x, y, r, c };
    },

    handlePointerMove(e) {
      if (!this.decorateMode) {
        this.hoverCell = null;
        return;
      }
      const { r, c } = this.clientToLogical(e);
      if (r >= 0 && r < 14 && c >= 0 && c < 14) {
        this.hoverCell = { r, c };
      } else {
        this.hoverCell = null;
      }
    },

    // 꾸미기 모드 토글 및 배치 준비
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

    cancelPendingAction() {
      this.pendingBuyItemId = null;
      this.movingFurnUid = null;
      if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
    },

    // 건물 '쿵!' 착지 애니메이션 트리거
    triggerBuildBounce() {
      this.buildBounceStart = performance.now();
      this.buildDust = [];
      for (let i = 0; i < 16; i++) {
        this.buildDust.push({
          x: 120 + Math.random() * 320,
          y: 190 + Math.random() * 40,
          vx: (Math.random() - 0.5) * 90,
          vy: -15 - Math.random() * 45,
          r: 5 + Math.random() * 8
        });
      }
    },

    // Stage 4 커피부릉 케이터링 파견
    dispatchCoffeeTruck() {
      const st = State.get();
      if (st.buildingStage < 4) {
        this.callbacks.onToast('최종 완공(4차 플래그십) 시 커피부릉 케이터링이 열립니다!');
        return false;
      }
      const now = Date.now();
      if (now < st.truckReadyAt) {
        const left = Math.ceil((st.truckReadyAt - now) / 1000);
        this.callbacks.onToast(`🚚 커피부릉 출동 준비 중 (${left}초 남음)`);
        return false;
      }

      st.truckReadyAt = now + GAME_CONFIG.truckCooldownSec * 1000;
      st.gold += GAME_CONFIG.truckRewardGold;
      st.beans += GAME_CONFIG.truckRewardBeans;
      State.save();

      this.truckAnimStart = performance.now();
      AudioFX.coin();
      this.spawnFloat(280, 515, `🚚 +${GAME_CONFIG.truckRewardGold}G +${GAME_CONFIG.truckRewardBeans}🫘`, '#E07A16');
      this.callbacks.onToast(`🚚 커피부릉 진안군 출동 완료! +${GAME_CONFIG.truckRewardGold}G, 원두 +${GAME_CONFIG.truckRewardBeans}`);
      if (this.callbacks.onStateChanged) this.callbacks.onStateChanged();
      return true;
    },

    handleCanvasClick(e) {
      const { x, y, r, c } = this.clientToLogical(e);
      const st = State.get();

      // 도로변 커피부릉 트럭 클릭 체크 (y > 505)
      if (!this.decorateMode && st.buildingStage >= 4 && y >= 500) {
        this.dispatchCoffeeTruck();
        return;
      }

      if (!this.decorateMode) return;
      if (r < 0 || r >= 14 || c < 0 || c >= 14) return;

      // 1) 신규 가구 구매 후 배치
      if (this.pendingBuyItemId) {
        const itemDef = FURNITURE_MAP[this.pendingBuyItemId];
        const check = State.canPlaceFurnitureAt(this.pendingBuyItemId, r, c);
        if (!check.ok) {
          AudioFX.wrong();
          this.callbacks.onToast(check.reason);
          return;
        }
        if (st.beans < itemDef.beanCost || st.gold < itemDef.goldCost) {
          AudioFX.wrong();
          this.callbacks.onToast('원두 또는 골드가 부족해요!');
          return;
        }
        st.beans -= itemDef.beanCost;
        st.gold -= itemDef.goldCost;
        st.placedFurniture.push({
          uid: st.nextFurnUid++,
          itemId: itemDef.id,
          r,
          c
        });
        State.save();
        AudioFX.coin();
        const pt = this.gridCenter(r, c);
        this.spawnFloat(pt.x, pt.y - 12, `${itemDef.icon} 배치! +${itemDef.interiorScore}✨`, '#3B7D4E');
        this.pendingBuyItemId = null;
        this.callbacks.onToast(`${itemDef.name}을(를) [${check.zone.name}]에 배치했어요!`);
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

      // 3) 기존 가구 선택(이동 시작)
      const hit = st.placedFurniture.find((p) => p.r === r && p.c === c);
      if (hit) {
        this.movingFurnUid = hit.uid;
        AudioFX.click();
        const def = FURNITURE_MAP[hit.itemId];
        this.callbacks.onToast(`${def.name} 선택됨 — 이동할 빈 칸을 눌러주세요!`);
        if (this.callbacks.onDecorateChange) this.callbacks.onDecorateChange();
      }
    },

    gridCenter(r, c) {
      return {
        x: DECK_LEFT + (c + 0.5) * CELL_W,
        y: DECK_TOP + (r + 0.5) * CELL_H
      };
    },

    spawnFloat(x, y, text, color = '#945016') {
      this.floats.push({ x, y, text, color, life: 0, maxLife: 1.45 });
    },

    // ==================== 방치 기본 매출 ====================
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
      // 재고가 있는 메뉴를 우선 주문해 2배 매출 보상 체감!
      const pool = stocked.length > 0 ? stocked : unlocked;
      const picked = pool[Math.floor(Math.random() * pool.length)] || MENU_CATALOG[0];
      return picked;
    },

    findAvailableSeat() {
      const st = State.get();
      const usedKeys = new Set(
        this.guests.filter((g) => g.seatTarget).map((g) => `${g.seatTarget.r},${g.seatTarget.c}`)
      );

      // 배치된 좌석 가구(노란 파라솔 / 원목 테이블) 우선 탐색
      const seatFurns = st.placedFurniture.filter((pf) => {
        const def = FURNITURE_MAP[pf.itemId];
        return def && def.seats > 0;
      });
      for (const pf of seatFurns) {
        const k = `${pf.r},${pf.c}`;
        if (!usedKeys.has(k)) {
          return { r: pf.r, c: pf.c };
        }
      }

      // Stage 3 이상이면 우측 블랙 홀 기본 좌석 2곳 제공
      if (st.buildingStage >= 3) {
        const hallSpots = [{ r: 6, c: 10 }, { r: 9, c: 11 }];
        for (const sp of hallSpots) {
          if (!usedKeys.has(`${sp.r},${sp.c}`)) return sp;
        }
      }
      return null;
    },

    spawnGuest() {
      const m = State.getMetrics();
      if (this.guests.length >= m.maxGuests) return;

      const look = GUEST_PRESETS[Math.floor(Math.random() * GUEST_PRESETS.length)];
      const menu = this.pickMenuForGuest();
      const startC = 6 + (Math.random() - 0.5) * 1.4;

      this.guests.push({
        uid: this.guestSeq++,
        look,
        menu,
        r: 14.3,
        c: startC,
        state: 'entering_stairs', // entering_stairs -> to_counter -> ordering -> to_seat -> drinking -> exiting_stairs
        stateTimer: 0,
        orderC: 5.2 + Math.random() * 3.6,
        seatTarget: null,
        bubbleText: ''
      });
    },

    completeGuestSale(guest) {
      const st = State.get();
      const m = State.getMetrics();
      const menuSt = st.menus[guest.menu.id] || { stock: 0, level: 1 };
      const hadStock = menuSt.stock > 0;
      if (hadStock) {
        menuSt.stock -= 1;
      }
      let earned = State.getMenuUnitPrice(guest.menu.id, hadStock);
      const isTip = Math.random() < m.tipChance;
      if (isTip) {
        earned = Math.round(earned * (1 + GAME_CONFIG.tipBonusRatio));
      }
      const heartsGain = isTip ? 3 : 1;

      st.gold += earned;
      st.hearts += heartsGain;
      st.totalGuestsServed += 1;
      State.save();

      const pt = this.gridCenter(guest.r, guest.c);
      const label = isTip
        ? `+${earned}G 팁! ♥+${heartsGain}`
        : hadStock
          ? `+${earned}G (2배!) ♥+${heartsGain}`
          : `+${earned}G ♥+${heartsGain}`;
      this.spawnFloat(pt.x, pt.y - 20, label, isTip ? '#D96B16' : '#3C7A4A');
      if (this.active) AudioFX.coin();
      if (this.callbacks.onHudSync) this.callbacks.onHudSync();
    },

    moveToward(guest, tr, tc, dt) {
      const dr = tr - guest.r;
      const dc = tc - guest.c;
      const dist = Math.hypot(dr, dc);
      const step = GAME_CONFIG.guestWalkSpeed * dt;
      if (dist <= step) {
        guest.r = tr;
        guest.c = tc;
        return true;
      }
      guest.r += (dr / dist) * step;
      guest.c += (dc / dist) * step;
      return false;
    },

    update(dt, ts) {
      const m = State.getMetrics();

      if (ts >= this.nextSpawnAt) {
        this.spawnGuest();
        this.nextSpawnAt = ts + m.guestSpawnMs;
      }

      // 커피부릉 주행 애니메이션
      if (this.truckAnimStart > 0) {
        const t = (ts - this.truckAnimStart) / 2200;
        if (t >= 1) {
          this.truckAnimStart = 0;
          this.truckX = 72;
        } else {
          this.truckX = 72 + Math.sin(t * Math.PI) * 380;
        }
      }

      // 손님 AI 업데이트
      for (let i = this.guests.length - 1; i >= 0; i--) {
        const g = this.guests[i];
        if (g.state === 'entering_stairs') {
          if (this.moveToward(g, 11.6, 6.5, dt)) {
            g.state = 'to_counter';
          }
        } else if (g.state === 'to_counter') {
          if (this.moveToward(g, 5.1, g.orderC, dt)) {
            g.state = 'ordering';
            g.stateTimer = 0;
            g.bubbleText = `${g.menu.icon} ${g.menu.shortName}`;
          }
        } else if (g.state === 'ordering') {
          g.stateTimer += dt * 1000;
          if (g.stateTimer >= 1350) {
            const seat = this.findAvailableSeat();
            if (seat) {
              g.seatTarget = seat;
              g.state = 'to_seat';
              g.bubbleText = g.menu.icon;
            } else {
              // 테이크아웃 즉시 정산 후 퇴장
              this.completeGuestSale(g);
              g.bubbleText = '💛 감사해요!';
              g.state = 'exiting_stairs';
            }
          }
        } else if (g.state === 'to_seat') {
          if (this.moveToward(g, g.seatTarget.r, g.seatTarget.c, dt)) {
            g.state = 'drinking';
            g.stateTimer = 0;
            g.bubbleText = `${g.menu.icon} 힐링 중`;
          }
        } else if (g.state === 'drinking') {
          g.stateTimer += dt * 1000;
          if (g.stateTimer >= GAME_CONFIG.guestDrinkDurationMs) {
            this.completeGuestSale(g);
            g.seatTarget = null;
            g.bubbleText = '♥ 또 올게요!';
            g.state = 'exiting_stairs';
          }
        } else if (g.state === 'exiting_stairs') {
          if (g.r < 11.6) {
            this.moveToward(g, 11.8, 6.5, dt);
          } else if (this.moveToward(g, 14.6, 6.5, dt)) {
            this.guests.splice(i, 1);
          }
        }
      }

      // 플로팅 텍스트 업데이트
      for (let i = this.floats.length - 1; i >= 0; i--) {
        const f = this.floats[i];
        f.life += dt;
        f.y -= 28 * dt;
        if (f.life >= f.maxLife) this.floats.splice(i, 1);
      }
    },

    // ==================== 14m×14m 캔버스 렌더링 ====================
    render(ts) {
      const ctx = this.ctx;
      const dpr = window.devicePixelRatio || 1;
      const scale = this.canvas.width / LOGICAL_W;
      ctx.save();
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

      const st = State.get();
      const bStage = st.buildingStage;

      // 1. 진안고원 배경 하늘 & 마이산 쌍봉 실루엣
      this.drawJinanSky(ctx);

      // 2. 14m x 14m 우드 데크 (하이브리드: deck_base.jpg 또는 절차적 나무판자 결)
      this.drawWoodDeck(ctx);

      // 3. 꾸미기 모드 시 14x14 격자 및 구역 가이드
      if (this.decorateMode) {
        this.drawDecorateGrid(ctx, bStage);
      }

      // 4. 건축 단계별 컨테이너 건물 (+ '쿵!' 착지 바운스)
      this.drawBuildings(ctx, bStage, ts);

      // 5. 배치된 가구 & 설비 (14x14 격자 스냅)
      this.drawPlacedFurniture(ctx, st.placedFurniture);

      // 6. 손님 캐릭터 AI & 말풍선 (y좌표 정렬로 자연스러운 깊이감)
      const sortedGuests = [...this.guests].sort((a, b) => a.r - b.r);
      sortedGuests.forEach((g) => this.drawGuest(ctx, g, ts));

      // 7. 전면 좌우 검정 철제 난간, 중앙 2단 계단, Stage 4 힙망이 입간판 & 스트링 라이트
      this.drawFrontRailingsAndStairs(ctx, bStage, ts);

      // 8. 도로변 & Stage 4 커피부릉 트럭
      this.drawRoadAndTruck(ctx, bStage, ts);

      // 9. 플로팅 매출/하트 텍스트
      this.drawFloats(ctx);

      ctx.restore();
      void dpr;
    },

    drawJinanSky(ctx) {
      const sky = ctx.createLinearGradient(0, 0, 0, 96);
      sky.addColorStop(0, '#BCE2F7');
      sky.addColorStop(1, '#FAF1E2');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, LOGICAL_W, 96);

      // 따뜻한 아침 해
      ctx.fillStyle = '#FFE48C';
      ctx.beginPath();
      ctx.arc(496, 30, 16, 0, Math.PI * 2);
      ctx.fill();

      // 멀리 보이는 진안 마이산 쌍봉 실루엣
      ctx.fillStyle = '#7AA384';
      ctx.beginPath();
      ctx.moveTo(40, 88);
      ctx.lineTo(106, 26);
      ctx.quadraticCurveTo(116, 17, 126, 26);
      ctx.lineTo(168, 88);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#628C6C';
      ctx.beginPath();
      ctx.moveTo(132, 88);
      ctx.lineTo(192, 31);
      ctx.quadraticCurveTo(202, 22, 212, 31);
      ctx.lineTo(268, 88);
      ctx.closePath();
      ctx.fill();

      // 고원 초록 숲 능선
      ctx.fillStyle = '#89B07F';
      ctx.beginPath();
      ctx.moveTo(0, 88);
      ctx.quadraticCurveTo(150, 62, 300, 82);
      ctx.quadraticCurveTo(430, 60, 560, 84);
      ctx.lineTo(560, 94);
      ctx.lineTo(0, 94);
      ctx.closePath();
      ctx.fill();
    },

    drawWoodDeck(ctx) {
      const deckW = CELL_W * 14;
      const deckH = CELL_H * 14;

      // 데크 하단 3D 두께감
      ctx.fillStyle = '#7D5131';
      ctx.fillRect(DECK_LEFT - 4, DECK_TOP + deckH, deckW + 8, 12);

      // 하이브리드 이미지 로더: assets/deck_base.jpg가 있으면 우선 적용
      const deckImg = State.ImageCache.get(ASSET_PATHS.deckBase);
      if (deckImg) {
        ctx.drawImage(deckImg, DECK_LEFT, DECK_TOP, deckW, deckH);
      } else {
        // 따뜻한 우드 데크 + 나무판자 결(Plank 라인)
        const grad = ctx.createLinearGradient(0, DECK_TOP, 0, DECK_TOP + deckH);
        grad.addColorStop(0, '#DFBE96');
        grad.addColorStop(1, '#CCA274');
        ctx.fillStyle = grad;
        ctx.fillRect(DECK_LEFT, DECK_TOP, deckW, deckH);

        // 가로 판자 라인
        ctx.strokeStyle = 'rgba(110, 68, 36, 0.24)';
        ctx.lineWidth = 1.2;
        for (let i = 0; i <= 28; i++) {
          const py = DECK_TOP + (deckH / 28) * i;
          ctx.beginPath();
          ctx.moveTo(DECK_LEFT, py);
          ctx.lineTo(DECK_LEFT + deckW, py);
          ctx.stroke();
        }
        // 판자 세로 이음매
        ctx.strokeStyle = 'rgba(110, 68, 36, 0.14)';
        for (let r = 0; r < 14; r++) {
          const offset = (r % 2) * 44;
          for (let x = DECK_LEFT + 60 + offset; x < DECK_LEFT + deckW - 20; x += 110) {
            ctx.beginPath();
            ctx.moveTo(x, DECK_TOP + r * CELL_H);
            ctx.lineTo(x, DECK_TOP + (r + 1) * CELL_H);
            ctx.stroke();
          }
        }
      }

      // 좌/우측 측면 검정 철제 난간
      ctx.strokeStyle = '#25262A';
      ctx.lineWidth = 4;
      ctx.strokeRect(DECK_LEFT, DECK_TOP, deckW, deckH);

      // 14m × 14m 치수 표식 (은은하게)
      ctx.fillStyle = 'rgba(84, 52, 28, 0.45)';
      ctx.font = 'bold 10px "Noto Sans KR", sans-serif';
      ctx.fillText('14m × 14m WOOD DECK', DECK_LEFT + 8, DECK_TOP + deckH - 8);
    },

    drawDecorateGrid(ctx, bStage) {
      // 4개 구역 하이라이트
      Object.values(DECK_ZONES).forEach((z) => {
        const unlocked = bStage >= z.reqStage;
        const x = DECK_LEFT + z.cMin * CELL_W;
        const y = DECK_TOP + z.rMin * CELL_H;
        const w = (z.cMax - z.cMin + 1) * CELL_W;
        const h = (z.rMax - z.rMin + 1) * CELL_H;

        ctx.fillStyle = unlocked ? 'rgba(92, 168, 108, 0.16)' : 'rgba(50, 42, 38, 0.28)';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = unlocked ? 'rgba(58, 128, 72, 0.65)' : 'rgba(80, 70, 66, 0.5)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(x, y, w, h);

        ctx.fillStyle = unlocked ? '#24522E' : '#FFF';
        ctx.font = 'bold 10.5px "Noto Sans KR", sans-serif';
        ctx.fillText(unlocked ? z.name : `🔒 ${z.name} (${z.reqStage}차)`, x + 6, y + 14);
      });

      // 14x14 논리 그리드 선
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 0.8;
      for (let c = 1; c < 14; c++) {
        const x = DECK_LEFT + c * CELL_W;
        ctx.beginPath();
        ctx.moveTo(x, DECK_TOP);
        ctx.lineTo(x, DECK_TOP + 14 * CELL_H);
        ctx.stroke();
      }
      for (let r = 1; r < 14; r++) {
        const y = DECK_TOP + r * CELL_H;
        ctx.beginPath();
        ctx.moveTo(DECK_LEFT, y);
        ctx.lineTo(DECK_LEFT + 14 * CELL_W, y);
        ctx.stroke();
      }

      // 호버 셀 미리보기
      if (this.hoverCell) {
        const { r, c } = this.hoverCell;
        let ok = true;
        if (this.pendingBuyItemId) {
          ok = State.canPlaceFurnitureAt(this.pendingBuyItemId, r, c).ok;
        } else if (this.movingFurnUid !== null) {
          const item = State.get().placedFurniture.find((p) => p.uid === this.movingFurnUid);
          if (item) ok = State.canPlaceFurnitureAt(item.itemId, r, c, item.uid).ok;
        }
        ctx.fillStyle = ok ? 'rgba(72, 189, 98, 0.42)' : 'rgba(224, 72, 72, 0.42)';
        ctx.fillRect(DECK_LEFT + c * CELL_W, DECK_TOP + r * CELL_H, CELL_W, CELL_H);
      }
    },

    drawBuildings(ctx, bStage, ts) {
      // '쿵!' 착지 바운스 오프셋 계산
      let dropY = 0;
      if (this.buildBounceStart > 0) {
        const t = (ts - this.buildBounceStart) / 680;
        if (t >= 1) {
          this.buildBounceStart = 0;
        } else if (t < 0.35) {
          const p = t / 0.35;
          dropY = -78 * (1 - p * p);
        } else {
          const bt = (t - 0.35) / 0.65;
          dropY = -Math.abs(Math.sin(bt * Math.PI * 2)) * 16 * (1 - bt);
        }
      }

      ctx.save();
      ctx.translate(0, dropY);

      // 하이브리드 빌딩 PNG가 존재하면 바로 렌더링
      const bImg = State.ImageCache.get(ASSET_PATHS.buildings[bStage]);
      if (bImg) {
        ctx.drawImage(bImg, DECK_LEFT + 20, DECK_TOP - 16, CELL_W * 13, CELL_H * 5.2);
        ctx.restore();
        return;
      }

      if (bStage === 0) {
        // Stage 0: 소박한 임시 핸드드립 가판대
        const sx = DECK_LEFT + 5 * CELL_W;
        const sy = DECK_TOP + 2 * CELL_H;
        ctx.fillStyle = '#9C6B43';
        ctx.fillRect(sx, sy + 24, CELL_W * 4, 34);
        ctx.fillStyle = '#FFF6E8';
        ctx.fillRect(sx - 6, sy + 18, CELL_W * 4 + 12, 9);
        // 작은 천막 지붕
        ctx.fillStyle = '#D99B4E';
        ctx.beginPath();
        ctx.moveTo(sx - 8, sy + 2);
        ctx.lineTo(sx + CELL_W * 4 + 8, sy + 2);
        ctx.lineTo(sx + CELL_W * 4 + 2, sy + 16);
        ctx.lineTo(sx - 2, sy + 16);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#4A2E1B';
        ctx.font = 'bold 10px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('임시 핸드드립 가판대', sx + CELL_W * 2, sy + 44);
        ctx.textAlign = 'left';
      } else if (bStage === 1) {
        // Stage 1: 미니 브루 컨테이너 부스
        const x = DECK_LEFT + 4 * CELL_W;
        const y = DECK_TOP + 0.6 * CELL_H;
        const w = CELL_W * 6;
        const h = CELL_H * 3.6;
        ctx.fillStyle = '#E5D3B3';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = '#323438';
        ctx.lineWidth = 3;
        ctx.strokeRect(x, y, w, h);
        // 컨테이너 주름 라인
        ctx.strokeStyle = 'rgba(0,0,0,0.08)';
        ctx.lineWidth = 2;
        for (let vx = x + 16; vx < x + w - 8; vx += 16) {
          ctx.beginPath(); ctx.moveTo(vx, y + 4); ctx.lineTo(vx, y + h - 4); ctx.stroke();
        }
        // 테이크아웃 주문 창구
        ctx.fillStyle = '#2B2E33';
        ctx.fillRect(x + 34, y + 28, w - 68, 44);
        ctx.fillStyle = '#FFF7E8';
        ctx.fillRect(x + 40, y + 34, w - 80, 32);
        ctx.fillStyle = '#323438';
        ctx.font = 'bold 11px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('MINI BREW CONTAINER', x + w / 2, y + 18);
        ctx.fillStyle = '#8C5226';
        ctx.fillText('☕ 주문 창구 OPEN', x + w / 2, y + 54);
        ctx.textAlign = 'left';
      } else {
        // Stage 2+: 시그니처 옐로우 메인 컨테이너 (노란 외벽 + 블랙 프레임 슬라이딩 통유리 + BREWCOFFEE Lab 간판)
        const x = DECK_LEFT + 2.2 * CELL_W;
        const y = DECK_TOP + 0.3 * CELL_H;
        const w = CELL_W * 8.6;
        const h = CELL_H * 4.0;

        // 노란 외벽
        ctx.fillStyle = '#F5C63B';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = '#23252A';
        ctx.lineWidth = 3.5;
        ctx.strokeRect(x, y, w, h);

        // 골판 주름 디테일
        ctx.strokeStyle = 'rgba(130, 92, 12, 0.16)';
        ctx.lineWidth = 2;
        for (let vx = x + 14; vx < x + w - 8; vx += 14) {
          ctx.beginPath(); ctx.moveTo(vx, y + 3); ctx.lineTo(vx, y + h - 3); ctx.stroke();
        }

        // 상단 BREWCOFFEE Lab 간판
        ctx.fillStyle = '#212328';
        ctx.fillRect(x + 48, y - 18, w - 96, 24);
        ctx.fillStyle = '#FFE07A';
        ctx.font = '800 12.5px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('BREWCOFFEE Lab', x + w / 2, y - 2);

        // 블랙 프레임 슬라이딩 통유리창
        const wx = x + 28;
        const wy = y + 26;
        const ww = w - 56;
        const wh = 62;
        ctx.fillStyle = '#222429';
        ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
        const glassGrad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        glassGrad.addColorStop(0, '#FFF4DF');
        glassGrad.addColorStop(1, '#E6D2B8');
        ctx.fillStyle = glassGrad;
        ctx.fillRect(wx, wy, ww, wh);
        // 슬라이딩 유리창 세로 블랙 프레임
        ctx.fillStyle = '#222429';
        ctx.fillRect(wx + ww * 0.33, wy, 4, wh);
        ctx.fillRect(wx + ww * 0.66, wy, 4, wh);
        // 창 안쪽 바리스타 실루엣 & 주문바
        ctx.fillStyle = '#6B4226';
        ctx.fillRect(wx, wy + wh - 16, ww, 16);
        ctx.fillStyle = '#3B281E';
        ctx.beginPath();
        ctx.arc(wx + ww * 0.5, wy + 26, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#527E5D';
        ctx.fillRect(wx + ww * 0.5 - 10, wy + 35, 20, 14);
        ctx.textAlign = 'left';
      }

      // Stage 3+: 우측 블랙 통유리 대형 실내 홀 컨테이너 동
      if (bStage >= 3) {
        const hx = DECK_LEFT + 9.0 * CELL_W;
        const hy = DECK_TOP + 4.6 * CELL_H;
        const hw = CELL_W * 4.5;
        const hh = CELL_H * 6.8;

        ctx.fillStyle = '#2A2C32';
        ctx.fillRect(hx, hy, hw, hh);
        ctx.strokeStyle = '#141619';
        ctx.lineWidth = 3;
        ctx.strokeRect(hx, hy, hw, hh);

        // 대형 통유리 (따뜻한 실내 조명)
        const hallGrad = ctx.createLinearGradient(hx, hy, hx, hy + hh);
        hallGrad.addColorStop(0, 'rgba(255, 241, 212, 0.88)');
        hallGrad.addColorStop(1, 'rgba(235, 208, 174, 0.82)');
        ctx.fillStyle = hallGrad;
        ctx.fillRect(hx + 8, hy + 20, hw - 16, hh - 28);

        // 블랙 멀리언 프레임
        ctx.strokeStyle = '#2A2C32';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(hx + 8, hy + 20, (hw - 16) / 2, hh - 28);

        ctx.fillStyle = '#FFE49E';
        ctx.font = 'bold 9.5px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('BLACK HALL · DELI', hx + hw / 2, hy + 13);
        ctx.textAlign = 'left';
      }

      ctx.restore();

      // 착지 먼지 파티클
      if (this.buildBounceStart > 0) {
        const t = (ts - this.buildBounceStart) / 680;
        if (t > 0.3 && t < 1) {
          const dt = (t - 0.3) / 0.7;
          ctx.fillStyle = `rgba(255, 245, 224, ${(1 - dt) * 0.75})`;
          this.buildDust.forEach((d) => {
            ctx.beginPath();
            ctx.arc(d.x + d.vx * dt, d.y + d.vy * dt, d.r * (1 - dt * 0.4), 0, Math.PI * 2);
            ctx.fill();
          });
        }
      }
    },

    drawPlacedFurniture(ctx, list) {
      list.forEach((pf) => {
        const def = FURNITURE_MAP[pf.itemId];
        if (!def) return;
        const pt = this.gridCenter(pf.r, pf.c);
        const isMoving = this.movingFurnUid === pf.uid;

        ctx.save();
        if (isMoving) {
          ctx.shadowColor = '#F5B82E';
          ctx.shadowBlur = 12;
        }

        // 하이브리드 가구 PNG 확인
        const img = State.ImageCache.get(ASSET_PATHS.furniture[pf.itemId]);
        if (img) {
          ctx.drawImage(img, pt.x - 18, pt.y - 18, 36, 36);
        } else {
          // 내장 고퀄리티 가구 벡터 일러스트
          this.drawFurnitureVector(ctx, pf.itemId, pt.x, pt.y);
        }

        if (isMoving) {
          ctx.strokeStyle = '#F5B82E';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(DECK_LEFT + pf.c * CELL_W + 1, DECK_TOP + pf.r * CELL_H + 1, CELL_W - 2, CELL_H - 2);
        }
        ctx.restore();
      });
    },

    drawFurnitureVector(ctx, itemId, x, y) {
      // 부드러운 바닥 그림자
      ctx.fillStyle = 'rgba(54, 34, 18, 0.22)';
      ctx.beginPath();
      ctx.ellipse(x, y + 10, 14, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      if (itemId === 'yellow_parasol') {
        // 시그니처 노란 파라솔 테이블 세트
        ctx.fillStyle = '#8C5A34';
        ctx.fillRect(x - 1.5, y - 4, 3, 15);
        ctx.fillStyle = '#F7C93B';
        ctx.strokeStyle = '#996D12';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x, y - 4, 16, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 작은 의자 2개
        ctx.fillStyle = '#FFF5E1';
        ctx.fillRect(x - 15, y + 4, 6, 6);
        ctx.fillRect(x + 9, y + 4, 6, 6);
      } else if (itemId === 'planter_pot') {
        ctx.fillStyle = '#C4734B';
        ctx.fillRect(x - 7, y + 1, 14, 10);
        ctx.fillStyle = '#4B8A55';
        ctx.beginPath(); ctx.arc(x, y - 4, 10, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#73B375';
        ctx.beginPath(); ctx.arc(x - 5, y - 2, 6, 0, Math.PI * 2); ctx.fill();
      } else if (itemId === 'wood_table') {
        ctx.fillStyle = '#B87C46';
        ctx.strokeStyle = '#5E391B';
        ctx.lineWidth = 1.5;
        ctx.fillRect(x - 13, y - 4, 26, 12);
        ctx.strokeRect(x - 13, y - 4, 26, 12);
        ctx.fillStyle = '#EAD2B5';
        ctx.fillRect(x - 16, y - 1, 4, 7);
        ctx.fillRect(x + 12, y - 1, 4, 7);
      } else if (itemId === 'deli_showcase') {
        ctx.fillStyle = '#E8F4FA';
        ctx.strokeStyle = '#474A52';
        ctx.lineWidth = 1.8;
        ctx.fillRect(x - 15, y - 9, 30, 18);
        ctx.strokeRect(x - 15, y - 9, 30, 18);
        ctx.fillStyle = '#E59A3E';
        ctx.fillRect(x - 11, y - 2, 8, 5);
        ctx.fillStyle = '#64AD5B';
        ctx.fillRect(x + 1, y - 2, 9, 5);
      } else if (itemId === 'espresso_machine' || itemId === 'brew_bar') {
        ctx.fillStyle = '#3C3E45';
        ctx.fillRect(x - 12, y - 9, 24, 18);
        ctx.fillStyle = '#F5C43D';
        ctx.fillRect(x - 8, y - 5, 16, 5);
        ctx.fillStyle = '#FFF';
        ctx.fillRect(x - 6, y + 3, 5, 4);
        ctx.fillRect(x + 2, y + 3, 5, 4);
      } else if (itemId === 'maisan_frame') {
        ctx.fillStyle = '#FFF9F0';
        ctx.strokeStyle = '#7A4F2F';
        ctx.lineWidth = 2;
        ctx.fillRect(x - 12, y - 10, 24, 18);
        ctx.strokeRect(x - 12, y - 10, 24, 18);
        ctx.fillStyle = '#5B8A66';
        ctx.beginPath(); ctx.moveTo(x - 9, y + 5); ctx.lineTo(x - 2, y - 5); ctx.lineTo(x + 3, y + 5); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x - 1, y + 5); ctx.lineTo(x + 5, y - 4); ctx.lineTo(x + 10, y + 5); ctx.fill();
      } else {
        // stand_sign 등
        ctx.fillStyle = '#3B2B23';
        ctx.strokeStyle = '#C99563';
        ctx.lineWidth = 2;
        ctx.fillRect(x - 9, y - 10, 18, 20);
        ctx.strokeRect(x - 9, y - 10, 18, 20);
        ctx.fillStyle = '#FFE082';
        ctx.fillRect(x - 5, y - 5, 10, 3);
        ctx.fillRect(x - 5, y + 1, 10, 2);
      }
    },

    drawGuest(ctx, g, ts) {
      const pt = this.gridCenter(g.r, g.c);
      const bob = g.state === 'drinking' || g.state === 'ordering' ? 0 : Math.abs(Math.sin(ts * 0.012 + g.uid)) * 3;
      const sc = g.look.size;

      ctx.save();
      ctx.translate(pt.x, pt.y - bob);
      ctx.scale(sc, sc);

      // 그림자
      ctx.fillStyle = 'rgba(42, 26, 16, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 11, 9, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 몸통
      ctx.fillStyle = g.look.shirt;
      ctx.strokeStyle = '#3B281E';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-8, -2, 16, 13, 5);
      ctx.fill();
      ctx.stroke();

      // 머리
      ctx.fillStyle = g.look.skin;
      ctx.beginPath();
      ctx.arc(0, -9, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 머리카락
      ctx.fillStyle = g.look.hair;
      ctx.beginPath();
      ctx.arc(0, -11, 8.5, Math.PI, 0);
      ctx.fill();

      // 눈
      ctx.fillStyle = '#2B1B12';
      ctx.beginPath();
      ctx.arc(-3, -8.5, 1.2, 0, Math.PI * 2);
      ctx.arc(3, -8.5, 1.2, 0, Math.PI * 2);
      ctx.fill();

      // 주문/음용 말풍선
      if (g.bubbleText) {
        ctx.font = 'bold 9.5px "Noto Sans KR", sans-serif';
        const tw = ctx.measureText(g.bubbleText).width + 12;
        ctx.fillStyle = 'rgba(255, 253, 248, 0.95)';
        ctx.strokeStyle = '#CFAF89';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(-tw / 2, -37, tw, 17, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#362217';
        ctx.textAlign = 'center';
        ctx.fillText(g.bubbleText, 0, -25.5);
        ctx.textAlign = 'left';
      }

      ctx.restore();
    },

    drawFrontRailingsAndStairs(ctx, bStage, ts) {
      const deckY = DECK_TOP + CELL_H * 14;
      const stairX = DECK_LEFT + 5 * CELL_W;
      const stairW = CELL_W * 4;

      // 전면 좌·우 검정 철제 난간 (중앙 계단 구간은 개방)
      ctx.fillStyle = '#222429';
      // 좌측 난간
      ctx.fillRect(DECK_LEFT, deckY - 12, CELL_W * 5, 4);
      for (let x = DECK_LEFT; x <= stairX; x += 18) {
        ctx.fillRect(x, deckY - 12, 3, 14);
      }
      // 우측 난간
      ctx.fillRect(stairX + stairW, deckY - 12, CELL_W * 5, 4);
      for (let x = stairX + stairW; x <= DECK_LEFT + CELL_W * 14; x += 18) {
        ctx.fillRect(x, deckY - 12, 3, 14);
      }

      // 전면 중앙 2단 나무 계단
      ctx.fillStyle = '#C99B6B';
      ctx.strokeStyle = '#6E4524';
      ctx.lineWidth = 1.8;
      ctx.fillRect(stairX, deckY, stairW, 13);
      ctx.strokeRect(stairX, deckY, stairW, 13);
      ctx.fillStyle = '#B88757';
      ctx.fillRect(stairX - 6, deckY + 13, stairW + 12, 14);
      ctx.strokeRect(stairX - 6, deckY + 13, stairW + 12, 14);

      // Stage 4: 전면 계단 옆 '힙망이' 포토존 입간판 & 전체 스트링 라이트
      if (bStage >= 4) {
        // 힙망이 포토존 입간판
        const hx = stairX + stairW + 32;
        const hy = deckY - 26;
        const mascotImg = State.ImageCache.get(ASSET_PATHS.mascot);
        if (mascotImg) {
          ctx.drawImage(mascotImg, hx - 20, hy - 20, 40, 46);
        } else {
          ctx.fillStyle = '#FFD966';
          ctx.strokeStyle = '#7D4E10';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(hx, hy, 15, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // 선글라스
          ctx.fillStyle = '#1E1F22';
          ctx.fillRect(hx - 10, hy - 5, 8, 5);
          ctx.fillRect(hx + 2, hy - 5, 8, 5);
          ctx.fillRect(hx - 2, hy - 3, 4, 2);
          ctx.fillStyle = '#3B2418';
          ctx.font = 'bold 8.5px "Noto Sans KR", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('힙망이 존', hx, hy + 24);
          ctx.textAlign = 'left';
        }

        // 데크 전체를 잇는 감성 스트링 라이트
        ctx.strokeStyle = 'rgba(54, 38, 28, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(DECK_LEFT + 6, DECK_TOP + 18);
        ctx.quadraticCurveTo(280, DECK_TOP + 62, DECK_LEFT + CELL_W * 14 - 6, DECK_TOP + 18);
        ctx.stroke();

        const glowAlpha = 0.72 + Math.sin(ts * 0.005) * 0.25;
        for (let i = 1; i <= 11; i++) {
          const t = i / 12;
          const bx = DECK_LEFT + 6 + (CELL_W * 14 - 12) * t;
          const by = DECK_TOP + 18 + Math.sin(t * Math.PI) * 26;
          ctx.fillStyle = `rgba(255, 232, 130, ${glowAlpha})`;
          ctx.beginPath();
          ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },

    drawRoadAndTruck(ctx, bStage) {
      // 데크 앞 도로변
      ctx.fillStyle = '#62666E';
      ctx.fillRect(0, 504, LOGICAL_W, 56);
      ctx.strokeStyle = '#E8D57C';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([16, 14]);
      ctx.beginPath();
      ctx.moveTo(0, 534);
      ctx.lineTo(LOGICAL_W, 534);
      ctx.stroke();
      ctx.setLineDash([]);

      // Stage 4: 도로변 모바일 커피트럭 '커피부릉'
      if (bStage >= 4) {
        const tx = this.truckX;
        const ty = 508;
        const truckImg = State.ImageCache.get(ASSET_PATHS.truck);
        if (truckImg) {
          ctx.drawImage(truckImg, tx, ty - 6, 88, 46);
        } else {
          ctx.fillStyle = '#F5C43D';
          ctx.strokeStyle = '#593B0E';
          ctx.lineWidth = 2;
          ctx.fillRect(tx, ty, 56, 32);
          ctx.strokeRect(tx, ty, 56, 32);
          // 운전석
          ctx.fillStyle = '#2B2D33';
          ctx.fillRect(tx + 56, ty + 8, 22, 24);
          ctx.fillStyle = '#BCE3F5';
          ctx.fillRect(tx + 60, ty + 12, 14, 10);
          // 바퀴
          ctx.fillStyle = '#1E1F22';
          ctx.beginPath(); ctx.arc(tx + 14, ty + 34, 7, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(tx + 64, ty + 34, 7, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#2B1B12';
          ctx.font = 'bold 9.5px "Noto Sans KR", sans-serif';
          ctx.fillText('커피부릉', tx + 8, ty + 19);
        }
      }
    },

    drawFloats(ctx) {
      this.floats.forEach((f) => {
        const alpha = Math.max(0, 1 - f.life / f.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '800 12px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        const tw = ctx.measureText(f.text).width + 14;
        ctx.fillStyle = 'rgba(255, 252, 242, 0.94)';
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(f.x - tw / 2, f.y - 13, tw, 20, 10);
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
