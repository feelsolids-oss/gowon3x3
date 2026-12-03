// ============================================================================
// js/franchise.js — 11개 읍·면 지점 전용 2.5D 쿼터뷰 고정 슬롯 데크 캔버스 엔진
// (자유 드래그·땅확장 없음 / 본점 손그림 화풍 100% 통일 / 5개 고정 구역 단계별 진화)
// ============================================================================

(function (global) {
  'use strict';

  const { FRANCHISE_BRANCH_MAP, FRANCHISE_SLOT_DEFS, FRANCHISE_THEMES } = global.CBConfig;
  const State = global.CBState;

  const LOGICAL_W = 640;
  const LOGICAL_H = 360;
  const VP_CX = LOGICAL_W / 2;
  const VP_CY = LOGICAL_H / 2;

  // 고정 5개 슬롯 좌표 (정통 2:1 우드 데크 cx=320, cy=228, hw=216, hh=108 내부 100% 안착 + 하단 기둥·석축 여유 확보)
  const DECK = { cx: 320, cy: 228, hw: 216, hh: 108 };
  const SLOT_POS = {
    landmark: { x: 192, y: 240, hitR: 42 },
    building: { x: 320, y: 234, hitR: 54 },
    manager:  { x: 320, y: 258, hitR: 26 },
    pickup:   { x: 448, y: 240, hitR: 42 },
    terrace:  { x: 320, y: 294, hitR: 48 }
  };

  // 읍·면별 데크 하단 자연 지반 타입 (물가 바위 / 마이산 화강암 석축 / 숲속 이끼 바위·수풀)
  const TOWN_FOUNDATION_KIND = {
    yongdam: 'water',
    jucheon: 'water',
    jeongcheon: 'water',
    donghyang: 'water',
    sangjeon: 'water',
    baegun: 'water',
    jinan: 'stone',
    maryeong: 'stone',
    bugwi: 'forest',
    seongsu: 'forest',
    ancheon: 'forest'
  };

  // 본점 외부 손그림 스프라이트 재활용 (외부·내부·지점 화풍 100% 통일!)
  const SPRITE_PATHS = {
    b1: 'assets/building_stage1_mini.png',
    b2: 'assets/building_stage2_yellow.png',
    b3: 'assets/building_stage3_hall.png',
    parasol: 'assets/prop_yellow_parasol.png',
    menuSign: 'assets/prop_menu_plants.png',
    truck: 'assets/special_coffeebureung_truck.png',
    fountain: 'assets/special_maisan_fountain.png',
    baristaF: 'assets/char_barista_wife.png',
    baristaM: 'assets/char_barista_husband.png'
  };

  function buildCutout(img) {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const maxDim = 360;
    const sc = Math.min(1, maxDim / Math.max(w, h));
    const cw = Math.max(1, Math.round(w * sc));
    const ch = Math.max(1, Math.round(h * sc));

    const work = document.createElement('canvas');
    work.width = cw;
    work.height = ch;
    const wctx = work.getContext('2d', { willReadFrequently: true });
    wctx.drawImage(img, 0, 0, cw, ch);

    let minX = cw;
    let minY = ch;
    let maxX = -1;
    let maxY = -1;

    try {
      const imgData = wctx.getImageData(0, 0, cw, ch);
      const data = imgData.data;
      const visited = new Uint8Array(cw * ch);
      const queue = new Int32Array(cw * ch);
      let head = 0;
      let tail = 0;

      const isBg = (idx) => {
        const p = idx * 4;
        if (data[p + 3] < 24) return true;
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
        const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
        return r >= 238 && g >= 238 && b >= 238 && (maxC - minC) <= 20;
      };

      const pushIfBg = (x, y) => {
        const idx = y * cw + x;
        if (visited[idx]) return;
        if (isBg(idx)) {
          visited[idx] = 1;
          queue[tail++] = idx;
        }
      };

      for (let x = 0; x < cw; x++) {
        pushIfBg(x, 0);
        pushIfBg(x, ch - 1);
      }
      for (let y = 1; y < ch - 1; y++) {
        pushIfBg(0, y);
        pushIfBg(cw - 1, y);
      }

      while (head < tail) {
        const idx = queue[head++];
        data[idx * 4 + 3] = 0;
        const x = idx % cw;
        const y = (idx - x) / cw;
        if (x > 0) pushIfBg(x - 1, y);
        if (x + 1 < cw) pushIfBg(x + 1, y);
        if (y > 0) pushIfBg(x, y - 1);
        if (y + 1 < ch) pushIfBg(x, y + 1);
      }

      wctx.putImageData(imgData, 0, 0);

      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          if (data[(y * cw + x) * 4 + 3] > 28) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
    } catch {
      return work;
    }

    if (maxX < minX || maxY < minY) return work;
    const out = document.createElement('canvas');
    out.width = maxX - minX + 1;
    out.height = maxY - minY + 1;
    out.getContext('2d').drawImage(work, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
    return out;
  }

  function drawRoundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function getWeatherVisual() {
    if (global.CBWeather && typeof global.CBWeather.getVisualState === 'function') {
      return global.CBWeather.getVisualState();
    }
    return { enabled: true, weather: 'CLEAR', timePhase: 'day', isPreview: false };
  }

  const FranchiseView = {
    canvas: null,
    ctx: null,
    callbacks: {},
    active: false,
    rafId: null,
    lastTs: 0,
    selectedBranchId: 'maryeong',
    prevBranchId: null,
    bgFade: 1,

    // 데크·배경 일체형 월드 카메라 (드래그 팬 & 줌 시 배경이 데크와 함께 100% 고정 이동)
    camX: VP_CX,
    camY: VP_CY,
    targetCamX: VP_CX,
    targetCamY: VP_CY,
    zoom: 1,
    targetZoom: 1,
    panDrag: null,
    activePointers: new Map(),
    pinchState: null,
    lastTapTs: 0,

    sprites: {},
    popAnims: {},
    floatEffects: [],
    inspectBubble: null,
    hitZones: [],
    effectAccum: 0,

    init(canvasEl, callbacks = {}) {
      this.canvas = canvasEl;
      if (!canvasEl) return;
      this.ctx = canvasEl.getContext('2d');
      this.callbacks = callbacks || {};

      Object.keys(SPRITE_PATHS).forEach((k) => {
        const img = new Image();
        img.onload = () => {
          this.sprites[k] = buildCutout(img);
        };
        img.src = SPRITE_PATHS[k];
      });

      canvasEl.addEventListener('pointerdown', (e) => this.handlePointerDown(e));
      canvasEl.addEventListener('pointermove', (e) => this.handlePointerMove(e));
      canvasEl.addEventListener('pointerup', (e) => this.handlePointerUp(e));
      canvasEl.addEventListener('pointercancel', (e) => this.handlePointerUp(e));
      canvasEl.addEventListener(
        'wheel',
        (e) => {
          if (!this.active) return;
          e.preventDefault();
          const delta = e.deltaY < 0 ? 0.1 : -0.1;
          const clamped = this.clampCamera(this.targetCamX, this.targetCamY, this.targetZoom + delta);
          this.targetZoom = clamped.zoom;
          this.targetCamX = clamped.x;
          this.targetCamY = clamped.y;
        },
        { passive: false }
      );
      window.addEventListener('resize', () => {
        if (this.active) this.resizeCanvas();
      });
      this.resizeCanvas();
    },

    clampCamera(x, y, zoom) {
      const z = Math.max(0.84, Math.min(1.48, zoom));
      const maxPanX = 115 + (z - 0.84) * 90;
      const maxPanY = 64 + (z - 0.84) * 58;
      return {
        x: Math.max(VP_CX - maxPanX, Math.min(VP_CX + maxPanX, x)),
        y: Math.max(VP_CY - maxPanY, Math.min(VP_CY + maxPanY, y)),
        zoom: z
      };
    },

    resetCamera(instant = false) {
      this.targetCamX = VP_CX;
      this.targetCamY = VP_CY;
      this.targetZoom = 1;
      if (instant) {
        this.camX = VP_CX;
        this.camY = VP_CY;
        this.zoom = 1;
      }
    },

    clientToWorld(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return { lx: VP_CX, ly: VP_CY, wx: VP_CX, wy: VP_CY };
      const lx = ((clientX - rect.left) / rect.width) * LOGICAL_W;
      const ly = ((clientY - rect.top) / rect.height) * LOGICAL_H;
      const z = this.zoom || 1;
      return {
        lx,
        ly,
        wx: (lx - VP_CX) / z + this.camX,
        wy: (ly - VP_CY) / z + this.camY
      };
    },

    setBranch(branchId) {
      if (FRANCHISE_BRANCH_MAP[branchId]) {
        if (this.selectedBranchId !== branchId) {
          this.prevBranchId = this.selectedBranchId;
          this.bgFade = 0;
          this.resetCamera(false);
        }
        this.selectedBranchId = branchId;
        this.inspectBubble = null;
        this.popAnims = {};
      }
    },

    resizeCanvas() {
      if (!this.canvas) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const tw = Math.round(LOGICAL_W * dpr);
      const th = Math.round(LOGICAL_H * dpr);
      if (this.canvas.width !== tw || this.canvas.height !== th) {
        this.canvas.width = tw;
        this.canvas.height = th;
      }
    },

    setActive(isActive) {
      const next = Boolean(isActive);
      if (this.active === next) return;
      this.active = next;
      if (next) {
        this.resizeCanvas();
        this.lastTs = performance.now();
        const loop = (ts) => {
          if (!this.active) {
            this.rafId = null;
            return;
          }
          const dt = Math.min(0.06, Math.max(0.001, (ts - this.lastTs) / 1000));
          this.lastTs = ts;
          this.update(dt, ts);
          this.render(ts);
          this.rafId = requestAnimationFrame(loop);
        };
        this.rafId = requestAnimationFrame(loop);
      } else if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    },

    triggerPop(slotId, newLv) {
      this.popAnims[slotId] = { t: 0 };
      const pos = SLOT_POS[slotId] || SLOT_POS.building;
      for (let i = 0; i < 18; i++) {
        const ang = (Math.PI * 2 * i) / 18 + (Math.random() - 0.5) * 0.25;
        const spd = 28 + Math.random() * 48;
        this.floatEffects.push({
          x: pos.x + (Math.random() - 0.5) * 20,
          y: pos.y - 26 + (Math.random() - 0.5) * 14,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 24,
          life: 0,
          maxLife: 0.78 + Math.random() * 0.38,
          kind: i % 3 === 0 ? 'smoke' : 'sparkle',
          color: i % 2 === 0 ? '#ffd43b' : '#fff5c0',
          size: i % 3 === 0 ? 7 + Math.random() * 4 : 4.5 + Math.random() * 3.5
        });
      }

      const sDef = FRANCHISE_SLOT_DEFS[slotId];
      const spec = sDef && newLv > 0 ? sDef.tiers[newLv - 1] : null;
      if (sDef && spec) {
        this.inspectBubble = {
          text: `${sDef.icon} Lv.${newLv} ${spec.title}`,
          x: pos.x,
          y: Math.max(52, pos.y - 68),
          untilTs: performance.now() + 3400
        };
      }
    },

    handlePointerDown(e) {
      if (!this.canvas) return;
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {}
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.activePointers.size === 2) {
        const pts = Array.from(this.activePointers.values());
        this.panDrag = null;
        this.pinchState = {
          startDist: Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)),
          startMidX: (pts[0].x + pts[1].x) / 2,
          startMidY: (pts[0].y + pts[1].y) / 2,
          startZoom: this.zoom,
          startCamX: this.camX,
          startCamY: this.camY
        };
        return;
      }

      this.panDrag = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startCamX: this.camX,
        startCamY: this.camY,
        moved: false
      };
    },

    handlePointerMove(e) {
      if (!this.canvas || !this.activePointers.has(e.pointerId)) return;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      if (this.pinchState && this.activePointers.size >= 2) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        const nextZoom = this.pinchState.startZoom * (dist / this.pinchState.startDist);
        const dxLog = ((midX - this.pinchState.startMidX) / rect.width) * LOGICAL_W;
        const dyLog = ((midY - this.pinchState.startMidY) / rect.height) * LOGICAL_H;
        const clamped = this.clampCamera(
          this.pinchState.startCamX - dxLog / Math.max(0.8, nextZoom),
          this.pinchState.startCamY - dyLog / Math.max(0.8, nextZoom),
          nextZoom
        );
        this.zoom = clamped.zoom;
        this.targetZoom = clamped.zoom;
        this.camX = clamped.x;
        this.camY = clamped.y;
        this.targetCamX = clamped.x;
        this.targetCamY = clamped.y;
        return;
      }

      if (this.panDrag && this.panDrag.pointerId === e.pointerId) {
        const dxPx = e.clientX - this.panDrag.startX;
        const dyPx = e.clientY - this.panDrag.startY;
        if (!this.panDrag.moved && Math.hypot(dxPx, dyPx) > 7) {
          this.panDrag.moved = true;
        }
        if (this.panDrag.moved) {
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
      }
    },

    handlePointerUp(e) {
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size < 2) {
        this.pinchState = null;
      }
      if (!this.panDrag || this.panDrag.pointerId !== e.pointerId) return;
      const wasMoved = this.panDrag.moved;
      this.panDrag = null;
      if (wasMoved) return;

      this.handleCanvasTap(e.clientX, e.clientY);
    },

    handleCanvasTap(clientX, clientY) {
      if (!this.canvas) return;
      const { wx, wy } = this.clientToWorld(clientX, clientY);

      let best = null;
      let bestDist = Infinity;
      for (const hz of this.hitZones) {
        const d = Math.hypot(wx - hz.x, wy - hz.y);
        if (d <= hz.r && d < bestDist) {
          best = hz;
          bestDist = d;
        }
      }

      if (!best) {
        const now = performance.now();
        if (now - this.lastTapTs < 320) {
          this.resetCamera(false);
        }
        this.lastTapTs = now;
        this.inspectBubble = null;
        return;
      }

      const sDef = FRANCHISE_SLOT_DEFS[best.slotId];
      if (!sDef) return;

      if (best.lv === 0) {
        this.inspectBubble = null;
        if (this.callbacks.onEmptyPinTap) this.callbacks.onEmptyPinTap(best.slotId, sDef);
      } else {
        const spec = sDef.tiers[Math.max(0, best.lv - 1)];
        const br = FRANCHISE_BRANCH_MAP[this.selectedBranchId];
        const th = FRANCHISE_THEMES[this.selectedBranchId];
        const title =
          best.slotId === 'landmark' && best.lv >= 3 && th
            ? th.landmarkName
            : (spec ? spec.title : sDef.name);
        this.inspectBubble = {
          text: `${sDef.icon} ${br ? br.town : ''} Lv.${best.lv} · ${title}`,
          x: best.x,
          y: Math.max(52, best.y - 36),
          untilTs: performance.now() + 3400
        };
        if (this.callbacks.onSlotTap) this.callbacks.onSlotTap(best.slotId, sDef, best.lv);
      }
    },

    update(dt, ts) {
      // 부드러운 카메라 보간 + 읍·면 전환 크로스페이드
      const lerp = Math.min(1, dt * 11);
      this.camX += (this.targetCamX - this.camX) * lerp;
      this.camY += (this.targetCamY - this.camY) * lerp;
      this.zoom += (this.targetZoom - this.zoom) * lerp;

      if (this.bgFade < 1) {
        this.bgFade = Math.min(1, this.bgFade + dt * 2.8);
        if (this.bgFade >= 1) this.prevBranchId = null;
      }

      Object.keys(this.popAnims).forEach((k) => {
        this.popAnims[k].t += dt * 1.9;
        if (this.popAnims[k].t >= 1) delete this.popAnims[k];
      });

      const br = FRANCHISE_BRANCH_MAP[this.selectedBranchId];
      const bs = State.getBranchState(this.selectedBranchId);
      const isOpen = br && (br.isHeadquarters || bs.tier >= 1);

      this.effectAccum += dt;
      if (isOpen && this.effectAccum >= Math.max(1.0, 2.5 - (bs.managerLv + bs.terraceLv) * 0.2)) {
        this.effectAccum = 0;
        // 바리스타 추출 하트/골드
        const mp = SLOT_POS.manager;
        const isHeart = Math.random() < 0.55;
        this.floatEffects.push({
          x: mp.x + (Math.random() - 0.5) * 26,
          y: mp.y - 32,
          vx: (Math.random() - 0.5) * 10,
          vy: -22 - Math.random() * 10,
          life: 0,
          maxLife: 1.4,
          kind: isHeart ? 'heart' : 'coin',
          color: isHeart ? '#ff6b8b' : '#ffd43b',
          size: 11
        });
        // 테라스 손님 하트
        if (bs.terraceLv >= 1) {
          const tp = SLOT_POS.terrace;
          this.floatEffects.push({
            x: tp.x + (Math.random() - 0.5) * 90,
            y: tp.y - 20,
            vx: (Math.random() - 0.5) * 8,
            vy: -18 - Math.random() * 8,
            life: 0,
            maxLife: 1.45,
            kind: 'heart',
            color: '#ff6b8b',
            size: 11
          });
        }
        // Lv.3 랜드마크 손님 사진 찰칵 플래시!
        if (bs.landmarkLv >= 3 && Math.random() < 0.5) {
          const lp = SLOT_POS.landmark;
          this.floatEffects.push({
            x: lp.x + 12,
            y: lp.y - 42,
            vx: 0,
            vy: -16,
            life: 0,
            maxLife: 1.1,
            kind: 'camera',
            color: '#fff',
            size: 13
          });
        }
      }

      if (this.inspectBubble && ts > this.inspectBubble.untilTs) {
        this.inspectBubble = null;
      }

      for (let i = this.floatEffects.length - 1; i >= 0; i--) {
        const fx = this.floatEffects[i];
        fx.life += dt;
        if (fx.life >= fx.maxLife) {
          this.floatEffects.splice(i, 1);
          continue;
        }
        fx.x += fx.vx * dt;
        fx.y += fx.vy * dt;
        if (fx.kind === 'sparkle') fx.vy += 44 * dt;
      }
    },

    getPopScale(slotId) {
      const pop = this.popAnims[slotId];
      if (!pop) return { sx: 1, sy: 1 };
      const t = pop.t;
      const b = 1 + Math.sin(t * Math.PI * 2.5) * (1 - t) * 0.34;
      return { sx: b, sy: 2 - b * 0.92 };
    },

    render(ts) {
      const ctx = this.ctx;
      if (!ctx) return;
      const dpr = this.canvas.width / LOGICAL_W;
      ctx.save();
      ctx.scale(dpr, dpr);

      const br = FRANCHISE_BRANCH_MAP[this.selectedBranchId] || FRANCHISE_BRANCH_MAP.maryeong;
      const theme = FRANCHISE_THEMES[br.id] || FRANCHISE_THEMES.maryeong;
      const bs = State.getBranchState(br.id);
      const isOpen = br.isHeadquarters || bs.tier >= 1;
      const isComplete = State.isBranchCompleteLandmark(br.id);
      const wv = getWeatherVisual();

      // 1) 화면 클리어 후 데크·배경 일체형 월드 카메라 변환 적용 (드래그/줌 시 배경이 데크와 100% 함께 이동!)
      ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

      ctx.save();
      ctx.translate(VP_CX, VP_CY);
      ctx.scale(this.zoom, this.zoom);
      ctx.translate(-this.camX, -this.camY);

      // 1.5) 11개 읍·면 손그림 일러스트 배경 (데크 월드 좌표에 100% 고정 + 크로스페이드 전환)
      const Landmarks = global.CBLandmarks;
      const bgX = -110;
      const bgY = -58;
      const bgW = 860;
      const bgH = 465;
      if (Landmarks && typeof Landmarks.drawTownBackdropImage === 'function') {
        if (this.prevBranchId && this.bgFade < 1) {
          Landmarks.drawTownBackdropImage(ctx, this.prevBranchId, bgX, bgY, bgW, bgH, wv, ts, {
            extendWorld: true
          });
          Landmarks.drawTownBackdropImage(ctx, br.id, bgX, bgY, bgW, bgH, wv, ts, {
            extendWorld: true,
            alpha: this.bgFade
          });
        } else {
          Landmarks.drawTownBackdropImage(ctx, br.id, bgX, bgY, bgW, bgH, wv, ts, {
            extendWorld: true
          });
        }
      } else {
        this.drawTownBackdrop(ctx, theme, wv, ts);
      }

      // 2) 배경 지형에 자연스럽게 안착되는 원목 기둥·자연석 기초 + 2:1 우드 데크 + 뒷편 조명 스트링 라이트
      this.drawDeckFoundation(ctx, br.id, isOpen, wv, ts);
      this.drawBranchWoodDeck(ctx, isOpen, isComplete, wv, ts);
      this.drawDeckPerimeterBack(ctx, isOpen, isComplete, bs.terraceLv >= 3, wv, ts);

      // 3) 본점(진안읍) 선택 시에는 본점 실제 건축 단계를 아름답게 미리보기
      this.hitZones = [];
      if (br.isHeadquarters) {
        const st = State.get();
        this.drawHqPreview(ctx, st.buildingStage, ts);
      } else if (!isOpen) {
        // 미개설 지점: 비어있는 우드 데크 터 + 수풀 & 자연 풍경만 깔끔히 표시
        this.drawEmptyLotBushes(ctx, ts);
      } else {
        // 4) 5개 고정 슬롯 (뒤 -> 앞 아이소메트릭 깊이 순)
        this.drawLandmarkSlot(ctx, br, theme, bs.landmarkLv, ts);
        this.drawBuildingSlot(ctx, bs.tier, wv, ts);
        this.drawManagerSlot(ctx, br.order, bs.managerLv, ts);
        this.drawPickupSlot(ctx, bs.pickupLv, ts);
        this.drawTerraceSlot(ctx, bs.terraceLv, wv, ts);
      }

      // 4.5) 전경(앞쪽 좌·우 테두리) 따뜻한 우드 랜턴 기둥 (입체 깊이감 + 임팩트 있는 조명 연출!)
      this.drawDeckPerimeterFront(ctx, isOpen, isComplete, bs.terraceLv >= 3, wv, ts);

      // 5) 파티클 & 말풍선 (월드 좌표 연동)
      this.drawFloatEffects(ctx);
      if (this.inspectBubble) this.drawInspectBubble(ctx, this.inspectBubble);

      ctx.restore();
      ctx.restore();
    },

    // ==================== 1. 읍·면별 자연 배경 (KST 시간·날씨 연동) ====================
    drawTownBackdrop(ctx, theme, wv, ts) {
      const sky = ctx.createLinearGradient(0, 0, 0, 210);
      if (wv.timePhase === 'night') {
        sky.addColorStop(0, '#182142');
        sky.addColorStop(0.65, '#2f3d6e');
        sky.addColorStop(1, '#4c5784');
      } else if (wv.timePhase === 'sunset' || theme.bgType === 'sunset') {
        sky.addColorStop(0, '#4f4478');
        sky.addColorStop(0.55, '#eb8a65');
        sky.addColorStop(1, '#ffd98a');
      } else if (wv.weather === 'RAIN') {
        sky.addColorStop(0, '#6a8298');
        sky.addColorStop(0.65, '#9db3c6');
        sky.addColorStop(1, '#c8d7e4');
      } else if (wv.weather === 'SNOW') {
        sky.addColorStop(0, '#96bce0');
        sky.addColorStop(0.65, '#d5e8fa');
        sky.addColorStop(1, '#f3f9ff');
      } else {
        sky.addColorStop(0, '#86c5f4');
        sky.addColorStop(0.58, theme.skyTint || '#d8f0ff');
        sky.addColorStop(1, '#fff6df');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // 밤하늘 별빛
      if (wv.timePhase === 'night') {
        for (let i = 0; i < 24; i++) {
          const sx = (i * 73 + 29) % LOGICAL_W;
          const sy = (i * 31 + 14) % 115;
          const tw = 0.4 + 0.6 * Math.sin(ts * 0.003 + i * 1.3);
          ctx.fillStyle = `rgba(255, 248, 198, ${tw.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, i % 3 === 0 ? 1.8 : 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 먼 산맥 & 지점별 고유 자연 지형
      const h1 = wv.timePhase === 'night' ? '#24314a' : (wv.weather === 'SNOW' ? '#95b2cc' : theme.hill1);
      const h2 = wv.timePhase === 'night' ? '#1d2b3b' : (wv.weather === 'SNOW' ? '#d4e6f7' : theme.hill2);

      if (theme.bgType === 'maisan') {
        // 마이산 암마이봉 & 수마이봉 쌍봉!
        ctx.fillStyle = h1;
        ctx.beginPath();
        ctx.moveTo(0, 178);
        ctx.lineTo(100, 130);
        ctx.quadraticCurveTo(160, 56, 200, 118);
        ctx.lineTo(240, 128);
        ctx.quadraticCurveTo(300, 38, 354, 120);
        ctx.quadraticCurveTo(465, 108, 640, 146);
        ctx.lineTo(640, 360);
        ctx.lineTo(0, 360);
        ctx.closePath();
        ctx.fill();
      } else {
        // 부드러운 진안고원 능선
        ctx.fillStyle = h1;
        ctx.beginPath();
        ctx.moveTo(0, 155);
        ctx.quadraticCurveTo(150, 88, 310, 132);
        ctx.quadraticCurveTo(480, 78, 640, 142);
        ctx.lineTo(640, 360);
        ctx.lineTo(0, 360);
        ctx.closePath();
        ctx.fill();
      }

      // 호수 / 계곡 / 벚꽃 / 편백숲 특화 자연 요소
      if (theme.bgType === 'lake') {
        // 반짝이는 용담호·금강 호수 물가
        ctx.fillStyle = wv.timePhase === 'night' ? '#274269' : '#6cb9de';
        ctx.fillRect(0, 150, LOGICAL_W, 82);
        for (let i = 0; i < 16; i++) {
          const rx = ((i * 53 + ts * 0.012) % (LOGICAL_W - 40)) + 20;
          const ry = 160 + (i % 4) * 14;
          ctx.fillStyle = 'rgba(255, 250, 210, 0.58)';
          ctx.fillRect(rx, ry, 18 + (i % 3) * 8, 2);
        }
      } else if (theme.bgType === 'valley') {
        // 운일암·데미샘 계곡 바위 & 청정 물길
        ctx.fillStyle = wv.timePhase === 'night' ? '#214854' : '#66c7be';
        ctx.beginPath();
        ctx.moveTo(0, 170);
        ctx.quadraticCurveTo(320, 145, 640, 186);
        ctx.lineTo(640, 240);
        ctx.lineTo(0, 240);
        ctx.closePath();
        ctx.fill();
        // 계곡 둥근 화강암 바위들
        [68, 128, 515, 578].forEach((bx, idx) => {
          ctx.fillStyle = '#8b969c';
          ctx.beginPath();
          ctx.ellipse(bx, 178 + (idx % 2) * 10, 26, 14, 0, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // 앞쪽 푸른 잔디·언덕 베이스
      ctx.fillStyle = h2;
      ctx.beginPath();
      ctx.moveTo(0, 198);
      ctx.quadraticCurveTo(320, 168, 640, 198);
      ctx.lineTo(640, 360);
      ctx.lineTo(0, 360);
      ctx.closePath();
      ctx.fill();

      // 부귀면 벚꽃 언덕 나무 & 흩날리는 분홍 꽃잎
      if (theme.bgType === 'blossom') {
        [62, 118, 535, 592].forEach((tx, idx) => {
          ctx.fillStyle = '#734b30';
          ctx.fillRect(tx - 4, 152, 8, 28);
          ctx.fillStyle = idx % 2 === 0 ? '#ffb3d1' : '#ffc8df';
          ctx.beginPath();
          ctx.arc(tx, 144, 22, 0, Math.PI * 2);
          ctx.arc(tx - 14, 150, 14, 0, Math.PI * 2);
          ctx.arc(tx + 14, 150, 14, 0, Math.PI * 2);
          ctx.fill();
        });
        for (let i = 0; i < 12; i++) {
          const px = (i * 61 + ts * 0.025) % LOGICAL_W;
          const py = (i * 29 + ts * 0.018) % 210;
          ctx.fillStyle = 'rgba(255, 185, 215, 0.85)';
          ctx.beginPath();
          ctx.ellipse(px, py, 3.2, 1.8, 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (theme.bgType === 'pine') {
        // 정천·성수 울창한 편백·소나무 열
        [44, 86, 126, 518, 558, 598].forEach((tx, i) => {
          const ty = 176 + (i % 2) * 8;
          ctx.fillStyle = '#2d5a3f';
          ctx.beginPath();
          ctx.moveTo(tx, ty - 44);
          ctx.lineTo(tx - 18, ty);
          ctx.lineTo(tx + 18, ty);
          ctx.closePath();
          ctx.fill();
        });
      }
    },

    // ==================== 2A. 배경과 하나처럼 녹아드는 원목 파일링·자연석 기초 ====================
    drawDeckFoundation(ctx, branchId, isOpen, wv, ts) {
      const { cx, cy, hw, hh } = DECK;
      const kind = TOWN_FOUNDATION_KIND[branchId] || 'stone';
      const isNight = wv && wv.timePhase === 'night';
      const isSunset = wv && wv.timePhase === 'sunset';

      ctx.save();

      // 1) 데크 아래 지형 접지 그림자 (물가/초원/암반에 자연스럽게 밀착)
      const ambGrad = ctx.createRadialGradient(cx, cy + hh * 0.38, 30, cx, cy + hh * 0.48, hw * 1.18);
      ambGrad.addColorStop(0, isNight ? 'rgba(10, 16, 30, 0.62)' : 'rgba(28, 36, 28, 0.36)');
      ambGrad.addColorStop(0.7, isNight ? 'rgba(10, 18, 34, 0.34)' : 'rgba(28, 36, 28, 0.16)');
      ambGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = ambGrad;
      ctx.beginPath();
      ctx.ellipse(cx, cy + hh * 0.42, hw * 1.12, hh * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2) 앞쪽 좌하·우하 테두리를 따라 세워진 튼튼한 원목 말뚝 기둥(7개) & 가로 보강 목재
      const pilingPts = [
        { x: cx - hw + 6, y: cy + 8, h: 17 },
        { x: cx - hw * 0.66, y: cy + hh * 0.34 + 8, h: 18 },
        { x: cx - hw * 0.33, y: cy + hh * 0.67 + 8, h: 19 },
        { x: cx, y: cy + hh + 8, h: 20 },
        { x: cx + hw * 0.33, y: cy + hh * 0.67 + 8, h: 19 },
        { x: cx + hw * 0.66, y: cy + hh * 0.34 + 8, h: 18 },
        { x: cx + hw - 6, y: cy + 8, h: 17 }
      ];

      // 말뚝 뒤쪽 하단 보강 목재 빔
      ctx.strokeStyle = isNight ? '#3a2414' : '#57361a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(pilingPts[0].x, pilingPts[0].y + 9);
      ctx.lineTo(pilingPts[3].x, pilingPts[3].y + 10);
      ctx.lineTo(pilingPts[6].x, pilingPts[6].y + 9);
      ctx.stroke();

      // 3) 읍·면 지형에 맞춘 자연석 석축 / 물가 바위 / 숲속 이끼 바위 군락
      const rockColorMain =
        kind === 'water'
          ? (isNight ? '#3a4c5e' : '#6f818f')
          : kind === 'forest'
            ? (isNight ? '#384b3e' : '#6d7c68')
            : (isNight ? '#4d4745' : '#8d8174');
      const rockColorHi =
        kind === 'water'
          ? (isNight ? '#587188' : '#96aab8')
          : kind === 'forest'
            ? (isNight ? '#4f6954' : '#8ea184')
            : (isNight ? '#6e6560' : '#b2a495');

      const rocks = [
        { x: cx - hw + 10, y: cy + 22, rx: 22, ry: 10 },
        { x: cx - hw * 0.72, y: cy + hh * 0.31 + 24, rx: 25, ry: 11 },
        { x: cx - hw * 0.42, y: cy + hh * 0.62 + 24, rx: 24, ry: 11 },
        { x: cx - hw * 0.16, y: cy + hh * 0.87 + 23, rx: 22, ry: 10 },
        { x: cx + 2, y: cy + hh + 24, rx: 24, ry: 10 },
        { x: cx + hw * 0.22, y: cy + hh * 0.84 + 23, rx: 23, ry: 10 },
        { x: cx + hw * 0.48, y: cy + hh * 0.58 + 24, rx: 25, ry: 11 },
        { x: cx + hw * 0.75, y: cy + hh * 0.28 + 23, rx: 23, ry: 10 },
        { x: cx + hw - 10, y: cy + 21, rx: 21, ry: 10 }
      ];

      rocks.forEach((r, idx) => {
        ctx.fillStyle = idx % 2 === 0 ? rockColorMain : rockColorHi;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, r.rx, r.ry, (idx % 3 - 1) * 0.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isNight ? '#1d2430' : '#3d332a';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // 바위 상단 은은한 하이라이트 (밤엔 데크 조명 반사빛!)
        ctx.fillStyle = isOpen && (isNight || isSunset)
          ? 'rgba(255, 214, 130, 0.22)'
          : 'rgba(255, 255, 255, 0.18)';
        ctx.beginPath();
        ctx.ellipse(r.x - r.rx * 0.18, r.y - r.ry * 0.32, r.rx * 0.45, r.ry * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
      });

      // 원목 말뚝 기둥 본체 (바위 위로 단단히 꽂힌 형태)
      pilingPts.forEach((p) => {
        ctx.fillStyle = isNight ? '#5c391d' : '#855329';
        ctx.fillRect(p.x - 4, p.y, 4.5, p.h);
        ctx.fillStyle = isNight ? '#3d2411' : '#5e391a';
        ctx.fillRect(p.x + 0.5, p.y, 3.5, p.h);
        ctx.strokeStyle = '#2f1a0d';
        ctx.lineWidth = 1.3;
        ctx.strokeRect(p.x - 4, p.y, 8, p.h);
      });

      // 4) 지형 특화 디테일: 물가 윤슬 & 조명 수면 반사 / 숲속 덤불
      if (kind === 'water') {
        const wave = Math.sin(ts * 0.0024) * 4;
        ctx.strokeStyle = isNight ? 'rgba(150, 205, 255, 0.32)' : 'rgba(235, 250, 255, 0.55)';
        ctx.lineWidth = 1.5;
        [
          { x: cx - hw * 0.78, y: cy + 36, len: 28 },
          { x: cx - hw * 0.35, y: cy + hh * 0.72 + 34, len: 34 },
          { x: cx + hw * 0.32, y: cy + hh * 0.72 + 34, len: 32 },
          { x: cx + hw * 0.74, y: cy + 35, len: 26 }
        ].forEach((w, idx) => {
          ctx.beginPath();
          ctx.moveTo(w.x - w.len / 2 + wave * (idx % 2 ? -0.6 : 0.6), w.y);
          ctx.lineTo(w.x + w.len / 2 + wave * (idx % 2 ? -0.6 : 0.6), w.y);
          ctx.stroke();
        });
        // 야간/노을 물 위 따뜻한 황금 조명 반사
        if (isOpen && (isNight || isSunset)) {
          pilingPts.forEach((p, idx) => {
            if (idx % 2 !== 0) return;
            const g = 0.2 + 0.12 * Math.sin(ts * 0.004 + idx);
            ctx.fillStyle = `rgba(255, 212, 110, ${g.toFixed(2)})`;
            ctx.beginPath();
            ctx.ellipse(p.x, p.y + p.h + 7, 13, 3.2, 0, 0, Math.PI * 2);
            ctx.fill();
          });
        }
      } else {
        // 숲/산악 지점: 바위 틈 사이 아기자기한 초록 수풀 & 이끼 덤불
        const bushColor = isNight ? '#274a34' : '#4a8544';
        const bushHi = isNight ? '#386346' : '#68a85c';
        [
          { x: cx - hw + 2, y: cy + 16, r: 9 },
          { x: cx - hw * 0.54, y: cy + hh * 0.48 + 20, r: 10 },
          { x: cx + hw * 0.54, y: cy + hh * 0.48 + 20, r: 10 },
          { x: cx + hw - 2, y: cy + 16, r: 9 }
        ].forEach((b) => {
          ctx.fillStyle = bushColor;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.arc(b.x - 7, b.y + 3, b.r * 0.72, 0, Math.PI * 2);
          ctx.arc(b.x + 7, b.y + 3, b.r * 0.72, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = bushHi;
          ctx.beginPath();
          ctx.arc(b.x - 2, b.y - 2, b.r * 0.55, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      ctx.restore();
    },

    // ==================== 2B. 정통 2:1 아이소메트릭 고정 우드 데크 ====================
    drawBranchWoodDeck(ctx, isOpen, isComplete, wv, ts) {
      const { cx, cy, hw, hh } = DECK;
      const isNight = wv && wv.timePhase === 'night';
      const isSunset = wv && wv.timePhase === 'sunset';

      ctx.save();

      // 데크 측면 좌하 & 우하 원목 프레임 (두께 11px)
      ctx.fillStyle = isNight ? '#6e4624' : '#9a6534';
      ctx.beginPath();
      ctx.moveTo(cx - hw, cy);
      ctx.lineTo(cx, cy + hh);
      ctx.lineTo(cx, cy + hh + 11);
      ctx.lineTo(cx - hw, cy + 11);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#3b2415';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = isNight ? '#523217' : '#7e4f25';
      ctx.beginPath();
      ctx.moveTo(cx + hw, cy);
      ctx.lineTo(cx, cy + hh);
      ctx.lineTo(cx, cy + hh + 11);
      ctx.lineTo(cx + hw, cy + 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 데크 상판 따뜻한 오크 우드 마름모 (정통 2:1 비율)
      ctx.beginPath();
      ctx.moveTo(cx, cy - hh);
      ctx.lineTo(cx + hw, cy);
      ctx.lineTo(cx, cy + hh);
      ctx.lineTo(cx - hw, cy);
      ctx.closePath();
      const deckGrad = ctx.createLinearGradient(cx, cy - hh, cx, cy + hh);
      if (isNight) {
        deckGrad.addColorStop(0, isOpen ? '#c8a374' : '#9d876a');
        deckGrad.addColorStop(1, isOpen ? '#a67b4b' : '#826b4e');
      } else {
        deckGrad.addColorStop(0, isOpen ? '#edd3a7' : '#d8c29e');
        deckGrad.addColorStop(1, isOpen ? '#d6a96e' : '#c0a378');
      }
      ctx.fillStyle = deckGrad;
      ctx.fill();

      // 나무 마루 결 라인 + 중앙 따뜻한 스포트라이트 웜 글로우
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = isNight ? 'rgba(64, 38, 16, 0.28)' : 'rgba(110, 68, 30, 0.22)';
      ctx.lineWidth = 1;
      for (let i = -10; i <= 10; i++) {
        const off = i * 21;
        ctx.beginPath();
        ctx.moveTo(cx - hw + off, cy - hh);
        ctx.lineTo(cx + hw + off, cy + hh);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(110, 68, 30, 0.1)';
      for (let i = -8; i <= 8; i++) {
        const off = i * 32;
        ctx.beginPath();
        ctx.moveTo(cx + hw + off, cy - hh);
        ctx.lineTo(cx - hw + off, cy + hh);
        ctx.stroke();
      }

      // 영업 중인 매장 중앙에 퍼지는 따뜻한 조명 스포트라이트 (임팩트 있는 카페 분위기!)
      if (isOpen) {
        const spotAlpha = isNight ? 0.34 : isSunset ? 0.24 : 0.16;
        const spot = ctx.createRadialGradient(cx, cy + 8, 12, cx, cy + 8, hw * 0.88);
        spot.addColorStop(0, `rgba(255, 232, 162, ${spotAlpha})`);
        spot.addColorStop(0.55, `rgba(255, 206, 118, ${(spotAlpha * 0.48).toFixed(2)})`);
        spot.addColorStop(1, 'rgba(255, 190, 90, 0)');
        ctx.fillStyle = spot;
        ctx.fillRect(cx - hw, cy - hh, hw * 2, hh * 2);
      }
      ctx.restore();

      // 외곽 테두리 (👑 랜드마크 완전 완공 시 황금 빛 테두리!)
      ctx.beginPath();
      ctx.moveTo(cx, cy - hh);
      ctx.lineTo(cx + hw, cy);
      ctx.lineTo(cx, cy + hh);
      ctx.lineTo(cx - hw, cy);
      ctx.closePath();
      if (isComplete) {
        ctx.shadowColor = '#ffd43b';
        ctx.shadowBlur = 14 + Math.sin(ts * 0.005) * 4;
        ctx.strokeStyle = '#ffd43b';
        ctx.lineWidth = 3.2;
      } else {
        ctx.strokeStyle = '#4e311a';
        ctx.lineWidth = 2.2;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // 앞쪽 입구 계단 2단
      ctx.fillStyle = isNight ? '#9e6f3d' : '#c89252';
      ctx.beginPath();
      ctx.moveTo(cx - 22, cy + hh - 4);
      ctx.lineTo(cx + 22, cy + hh - 4);
      ctx.lineTo(cx + 27, cy + hh + 11);
      ctx.lineTo(cx - 27, cy + hh + 11);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#3b2415';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.restore();
    },

    // 개별 원목 랜턴 기둥 헬퍼 (따뜻한 등불 빛망울 + 바닥 반사광)
    drawLanternPost(ctx, x, y, height, isLit, isBright, glowBoost, seed, ts) {
      ctx.save();
      // 바닥 접지 그림자
      ctx.fillStyle = 'rgba(42, 24, 12, 0.32)';
      ctx.beginPath();
      ctx.ellipse(x, y + 1, 6.5, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      // 원목 기둥 본체
      ctx.fillStyle = '#6c4220';
      ctx.fillRect(x - 3, y - height, 6, height);
      ctx.fillStyle = '#925e32';
      ctx.fillRect(x - 3, y - height, 2.2, height);
      ctx.strokeStyle = '#2f1a0d';
      ctx.lineWidth = 1.3;
      ctx.strokeRect(x - 3, y - height, 6, height);

      // 상단 랜턴 하우징 + 갓
      const lx = x;
      const ly = y - height - 4;
      ctx.fillStyle = isLit ? '#fff4b8' : '#b8a995';
      ctx.fillRect(lx - 3.5, ly - 3, 7, 6.5);
      ctx.strokeStyle = '#2f1a0d';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(lx - 3.5, ly - 3, 7, 6.5);

      ctx.fillStyle = '#3c2414';
      ctx.beginPath();
      ctx.moveTo(lx - 6, ly - 3);
      ctx.lineTo(lx, ly - 7);
      ctx.lineTo(lx + 6, ly - 3);
      ctx.closePath();
      ctx.fill();

      if (isLit) {
        const pulse = 0.82 + 0.18 * Math.sin(ts * 0.0042 + seed * 1.15);
        const rOuter = (isBright ? 24 : 18) * glowBoost;
        const halo = ctx.createRadialGradient(lx, ly, 1.5, lx, ly, rOuter);
        halo.addColorStop(0, `rgba(255, 248, 192, ${(0.92 * pulse).toFixed(2)})`);
        halo.addColorStop(0.35, `rgba(255, 214, 102, ${(0.48 * pulse).toFixed(2)})`);
        halo.addColorStop(1, 'rgba(255, 190, 60, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(lx, ly, rOuter, 0, Math.PI * 2);
        ctx.fill();

        // 데크 바닥으로 떨어지는 은은한 조명 풀
        const pool = ctx.createRadialGradient(x, y + 1, 2, x, y + 1, 18 * glowBoost);
        pool.addColorStop(0, `rgba(255, 224, 128, ${(0.34 * pulse).toFixed(2)})`);
        pool.addColorStop(1, 'rgba(255, 200, 90, 0)');
        ctx.fillStyle = pool;
        ctx.beginPath();
        ctx.ellipse(x, y + 1, 18 * glowBoost, 9 * glowBoost, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },

    // ==================== 2C. 뒷편 테두리 조명 기둥 + 알전구 스트링 라이트 (건물 뒤쪽 깊이) ====================
    drawDeckPerimeterBack(ctx, isOpen, isComplete, hasExtraLights, wv, ts) {
      const { cx, cy, hw, hh } = DECK;
      const isNight = wv && wv.timePhase === 'night';
      const isSunset = wv && wv.timePhase === 'sunset';
      const glowBoost = isNight ? 1.25 : isSunset ? 1.05 : 0.78;
      const postH = 33;

      // 뒷편 좌·우 테두리를 감싸는 7개 원목 랜턴 기둥
      const backPosts = [
        { x: cx - hw + 10, y: cy - 2 },
        { x: cx - hw * 0.67, y: cy - hh * 0.33 - 1 },
        { x: cx - hw * 0.33, y: cy - hh * 0.67 },
        { x: cx, y: cy - hh + 4 },
        { x: cx + hw * 0.33, y: cy - hh * 0.67 },
        { x: cx + hw * 0.67, y: cy - hh * 0.33 - 1 },
        { x: cx + hw - 10, y: cy - 2 }
      ];

      ctx.save();

      // 기둥 사이 로프 난간 + 따뜻한 알전구 스트링 라이트 (영업 중이면 기본 점등 -> 임팩트 극대화!)
      for (let i = 0; i < backPosts.length - 1; i++) {
        const a = backPosts[i];
        const b = backPosts[i + 1];
        const mx = (a.x + b.x) / 2;
        const myTop = (a.y + b.y) / 2 - postH + 10;

        // 낮은 목재 로프 난간
        ctx.strokeStyle = 'rgba(72, 44, 22, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y - 11);
        ctx.lineTo(b.x, b.y - 11);
        ctx.stroke();

        if (!isOpen) continue;

        // 상단 스트링 라이트 와이어
        ctx.strokeStyle = '#3b2414';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y - postH - 2);
        ctx.quadraticCurveTo(mx, myTop, b.x, b.y - postH - 2);
        ctx.stroke();

        // 매달린 따뜻한 알전구 (구간당 4~5개)
        const bulbs = hasExtraLights || isComplete ? 5 : 4;
        for (let k = 1; k <= bulbs; k++) {
          const t = k / (bulbs + 1);
          const bx = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * mx + t * t * b.x;
          const by =
            (1 - t) * (1 - t) * (a.y - postH - 2) +
            2 * (1 - t) * t * myTop +
            t * t * (b.y - postH - 2);
          const tw = 0.75 + 0.25 * Math.sin(ts * 0.0052 + i * 1.9 + k * 0.9);
          const brR = (hasExtraLights || isComplete ? 12.5 : 10) * glowBoost;
          const rad = ctx.createRadialGradient(bx, by + 1.5, 1, bx, by + 1.5, brR);
          rad.addColorStop(0, `rgba(255, 248, 188, ${(0.95 * tw).toFixed(2)})`);
          rad.addColorStop(0.42, `rgba(255, 210, 92, ${(0.45 * tw).toFixed(2)})`);
          rad.addColorStop(1, 'rgba(255, 186, 52, 0)');
          ctx.fillStyle = rad;
          ctx.beginPath();
          ctx.arc(bx, by + 1.5, brR, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#fff9cc';
          ctx.beginPath();
          ctx.arc(bx, by + 1.5, hasExtraLights || isComplete ? 2.5 : 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 뒷편 랜턴 기둥 7개 본체
      backPosts.forEach((p, idx) => {
        this.drawLanternPost(ctx, p.x, p.y, postH, isOpen, hasExtraLights || isComplete, glowBoost, idx, ts);
      });

      ctx.restore();
    },

    // ==================== 2D. 앞쪽 좌·우 테두리 전경 랜턴 기둥 (입체 깊이 + 사방 조명 완성!) ====================
    drawDeckPerimeterFront(ctx, isOpen, isComplete, hasExtraLights, wv, ts) {
      const { cx, cy, hw, hh } = DECK;
      const isNight = wv && wv.timePhase === 'night';
      const isSunset = wv && wv.timePhase === 'sunset';
      const glowBoost = isNight ? 1.22 : isSunset ? 1.02 : 0.74;
      const postH = 22;

      // 앞쪽 좌측 3개 + 우측 3개 (정중앙 입구 계단은 시원하게 개방!)
      const leftPosts = [
        { x: cx - hw * 0.67, y: cy + hh * 0.33 - 1 },
        { x: cx - hw * 0.36, y: cy + hh * 0.64 - 1 },
        { x: cx - 32, y: cy + hh - 16 }
      ];
      const rightPosts = [
        { x: cx + 32, y: cy + hh - 16 },
        { x: cx + hw * 0.36, y: cy + hh * 0.64 - 1 },
        { x: cx + hw * 0.67, y: cy + hh * 0.33 - 1 }
      ];

      ctx.save();

      // 좌·우 앞쪽 낮은 목재 로프 연결선
      const drawFrontRail = (pts, outerX, outerY) => {
        ctx.strokeStyle = 'rgba(72, 44, 22, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(outerX, outerY - 10);
        pts.forEach((p) => ctx.lineTo(p.x, p.y - 10));
        ctx.stroke();
      };
      drawFrontRail(leftPosts, cx - hw + 10, cy - 2);
      drawFrontRail([...rightPosts].reverse(), cx + hw - 10, cy - 2);

      // 앞쪽 전경 랜턴 볼라드 기둥들
      leftPosts.forEach((p, idx) => {
        this.drawLanternPost(ctx, p.x, p.y, postH, isOpen, hasExtraLights || isComplete, glowBoost, 10 + idx, ts);
      });
      rightPosts.forEach((p, idx) => {
        this.drawLanternPost(ctx, p.x, p.y, postH, isOpen, hasExtraLights || isComplete, glowBoost, 20 + idx, ts);
      });

      ctx.restore();
    },

    drawEmptyLotBushes(ctx, ts) {
      const sway = Math.sin(ts * 0.0025) * 2;
      [
        { x: 172, y: 246, r: 15 },
        { x: 468, y: 246, r: 15 },
        { x: 256, y: 286, r: 11 },
        { x: 384, y: 286, r: 11 }
      ].forEach((b) => {
        ctx.fillStyle = '#5c9c58';
        ctx.beginPath();
        ctx.arc(b.x + sway, b.y, b.r, 0, Math.PI * 2);
        ctx.arc(b.x - 10 + sway, b.y + 4, b.r * 0.72, 0, Math.PI * 2);
        ctx.arc(b.x + 10 + sway, b.y + 4, b.r * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#3b5e38';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      });
    },

    drawHqPreview(ctx, buildingStage, ts) {
      const key = buildingStage >= 3 ? 'b3' : buildingStage >= 2 ? 'b2' : 'b1';
      const shW = buildingStage >= 3 ? 64 : buildingStage >= 2 ? 54 : 44;
      const shH = shW * 0.5;
      // 정통 2:1 마름모 접지 그림자
      ctx.save();
      ctx.fillStyle = 'rgba(54, 32, 16, 0.25)';
      ctx.beginPath();
      ctx.moveTo(320, 238);
      ctx.lineTo(320 + shW, 238 - shH);
      ctx.lineTo(320, 238 - shH * 2);
      ctx.lineTo(320 - shW, 238 - shH);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      const dx = buildingStage === 2 ? -4 : 0;
      const w = buildingStage >= 3 ? 144 : buildingStage >= 2 ? 124 : 98;
      const h = buildingStage >= 3 ? 108 : buildingStage >= 2 ? 100 : 90;
      this.drawSpriteAnchored(ctx, key, 320 + dx, 238, w, h);
      this.drawSpriteAnchored(ctx, 'parasol', 268, 290, 48, 48);
      this.drawSpriteAnchored(ctx, 'parasol', 372, 290, 48, 48);
      if (buildingStage >= 4) {
        this.drawSpriteAnchored(ctx, 'truck', 448, 244, 86, 82);
      }
      const bob = Math.sin(ts * 0.004) * 2;
      this.drawSpriteAnchored(ctx, 'baristaF', 320, 258 + bob, 34, 42);
    },

    drawSpriteAnchored(ctx, key, x, y, maxW, maxH) {
      const sp = this.sprites[key];
      if (!sp) return false;
      const asp = sp.width / sp.height;
      let rw = maxW;
      let rh = rw / asp;
      if (rh > maxH) {
        rh = maxH;
        rw = rh * asp;
      }
      ctx.drawImage(sp, x - rw / 2, y - rh, rw, rh);
      return true;
    },

    drawPin(ctx, x, y, label, ts) {
      const bob = Math.sin(ts * 0.0042 + x * 0.03) * 3.5;
      ctx.save();
      ctx.translate(x, y);
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(112, 68, 28, 0.62)';
      ctx.fillStyle = 'rgba(255, 232, 152, 0.28)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 24, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      const py = -22 + bob;
      ctx.font = '900 9.5px "Noto Sans KR", sans-serif';
      const bw = Math.max(66, ctx.measureText(label).width + 16);
      const bh = 21;
      drawRoundRect(ctx, -bw / 2, py - bh / 2, bw, bh, 10.5);
      ctx.fillStyle = 'rgba(255, 251, 236, 0.96)';
      ctx.fill();
      ctx.strokeStyle = '#b9721e';
      ctx.lineWidth = 1.7;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-4, py + bh / 2 - 1);
      ctx.lineTo(4, py + bh / 2 - 1);
      ctx.lineTo(0, py + bh / 2 + 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#5c3310';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, py + 0.5);
      ctx.restore();
    },

    // ==================== 5개 고정 슬롯 렌더러 ====================
    // 1) 중앙 안쪽: 지점 본채 건물 (tier 1 -> 3, 정통 2:1 우드 데크 중앙 뒤편에 사방 여유를 두고 100% 안착!)
    drawBuildingSlot(ctx, tier, wv, ts) {
      const p = SLOT_POS.building;
      this.hitZones.push({ slotId: 'building', x: p.x, y: p.y - 42, r: p.hitR, lv: tier });
      const { sx, sy } = this.getPopScale('building');

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(sx, sy);

      // 정통 2:1 우드 데크와 기울기(0.5)가 100% 일치하는 접지 그림자
      const shW = tier >= 3 ? 66 : tier >= 2 ? 56 : 44;
      const shH = shW * 0.5;
      ctx.fillStyle = 'rgba(54, 32, 16, 0.28)';
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(shW, 6 - shH);
      ctx.lineTo(0, 6 - shH * 2);
      ctx.lineTo(-shW, 6 - shH);
      ctx.closePath();
      ctx.fill();

      // Lv.2+ 야간/비 따뜻한 창문 후광
      if (tier >= 2 && (wv.timePhase === 'night' || wv.weather === 'RAIN')) {
        const glow = ctx.createRadialGradient(0, -38, 8, 0, -38, 74);
        glow.addColorStop(0, 'rgba(255, 224, 120, 0.42)');
        glow.addColorStop(1, 'rgba(255, 200, 80, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, -38, 74, 0, Math.PI * 2);
        ctx.fill();
      }

      const key = tier >= 3 ? 'b3' : tier >= 2 ? 'b2' : 'b1';
      const w = tier >= 3 ? 148 : tier >= 2 ? 128 : 100;
      const h = tier >= 3 ? 112 : tier >= 2 ? 104 : 92;
      const dx = tier === 2 ? -4 : 0;
      const dy = tier >= 3 ? 4 : tier === 2 ? 4 : 2;
      this.drawSpriteAnchored(ctx, key, dx, dy, w, h);

      // 레벨 배지 (건물 하단 앞쪽)
      this.drawLevelPill(ctx, 0, 10, tier >= 3 ? '👑본채 Lv.3' : `본채 Lv.${tier}`, tier >= 3);
      ctx.restore();
      void ts;
    },

    // 2) 앞마당: 야외 테라스 존 (terraceLv 0 -> 3)
    drawTerraceSlot(ctx, lv, wv, ts) {
      const p = SLOT_POS.terrace;
      this.hitZones.push({ slotId: 'terrace', x: p.x, y: p.y - 16, r: p.hitR, lv });
      if (lv === 0) {
        this.drawPin(ctx, p.x, p.y, '+ 테라스 설치', ts);
        return;
      }

      const { sx, sy } = this.getPopScale('terrace');
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(sx, sy);

      if (lv === 1) {
        // 원형 우드 테이블 2세트 + 착석 손님 2명 (데크 앞마당 안쪽 정렬)
        [-40, 40].forEach((tx, idx) => {
          this.drawCuteBistroSet(ctx, tx, -2, true, idx, ts);
        });
      } else {
        // Lv.2~3: 노란 파라솔 테이블 4세트 + 북적이는 손님 (2:1 데크 앞마당 마름모 안쪽 정밀 배치)
        const coords = [
          { x: -50, y: -12 },
          { x: 50, y: -12 },
          { x: -24, y: 8 },
          { x: 24, y: 8 }
        ];
        coords.forEach((c, idx) => {
          this.drawSpriteAnchored(ctx, 'parasol', c.x, c.y + 4, 48, 48);
          if (idx < (lv >= 3 ? 4 : 2)) {
            this.drawMiniGuest(ctx, c.x + (idx % 2 === 0 ? -12 : 12), c.y, idx, ts);
          }
        });
      }

      this.drawLevelPill(ctx, 0, 20, lv >= 3 ? '✨테라스 Lv.3' : `테라스 Lv.${lv}`, lv >= 3);
      ctx.restore();
      void wv;
    },

    drawCuteBistroSet(ctx, x, y, withGuest, seed, ts) {
      ctx.fillStyle = 'rgba(54, 32, 16, 0.2)';
      ctx.beginPath();
      ctx.ellipse(x, y + 2, 18, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5c3b20';
      ctx.fillRect(x - 2, y - 14, 4, 15);
      ctx.fillStyle = '#fff5e0';
      ctx.beginPath();
      ctx.ellipse(x, y - 15, 16, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4a3123';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      if (withGuest) this.drawMiniGuest(ctx, x - 16, y - 2, seed, ts);
    },

    drawMiniGuest(ctx, x, y, seed, ts) {
      const nod = Math.sin(ts * 0.004 + seed * 1.7) * 1.3;
      const tops = ['#ff8a80', '#64b5f6', '#aed581', '#ffd54f'];
      ctx.fillStyle = tops[seed % tops.length];
      drawRoundRect(ctx, x - 6, y - 15, 12, 13, 4);
      ctx.fill();
      ctx.strokeStyle = '#3c271a';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#ffe0bd';
      ctx.beginPath();
      ctx.arc(x, y - 21 + nod, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4a2e1d';
      ctx.beginPath();
      ctx.arc(x, y - 23 + nod, 6.8, Math.PI, Math.PI * 2);
      ctx.fill();
    },

    // 3) 우측: 픽업 & 커피부릉 스테이션 (pickupLv 0 -> 3)
    drawPickupSlot(ctx, lv, ts) {
      const p = SLOT_POS.pickup;
      this.hitZones.push({ slotId: 'pickup', x: p.x, y: p.y - 24, r: p.hitR, lv });
      if (lv === 0) {
        this.drawPin(ctx, p.x, p.y, '+ 픽업존 설치', ts);
        return;
      }

      const { sx, sy } = this.getPopScale('pickup');
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(sx, sy);

      if (lv === 1) {
        // 나무 입간판 + 대기 벤치
        this.drawSpriteAnchored(ctx, 'menuSign', -14, 4, 48, 56);
        ctx.fillStyle = '#c48a4c';
        drawRoundRect(ctx, 8, -14, 32, 10, 3);
        ctx.fill();
        ctx.strokeStyle = '#4a3123';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillRect(11, -4, 4, 7);
        ctx.fillRect(32, -4, 4, 7);
      } else if (lv === 2) {
        // 입간판 + 주문 키오스크 + 디저트 배너
        this.drawSpriteAnchored(ctx, 'menuSign', -24, 6, 46, 54);
        // 키오스크 스탠드
        ctx.fillStyle = '#2f3542';
        drawRoundRect(ctx, -4, -44, 22, 46, 4);
        ctx.fill();
        ctx.strokeStyle = '#1e222b';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#74c0fc';
        ctx.fillRect(0, -38, 14, 20);
        // 디저트 배너
        ctx.fillStyle = '#ffe066';
        drawRoundRect(ctx, 22, -32, 16, 28, 3);
        ctx.fill();
        ctx.strokeStyle = '#4a3123';
        ctx.stroke();
      } else {
        // Lv.3: 미니 커피부릉 트럭 + 환영 아치!
        ctx.strokeStyle = '#8b5a2b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(4, -26, 38, Math.PI, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffd43b';
        drawRoundRect(ctx, -20, -68, 48, 13, 6);
        ctx.fill();
        ctx.strokeStyle = '#4a3123';
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.fillStyle = '#361e0c';
        ctx.font = '900 7.5px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('WELCOME', 4, -59);

        this.drawSpriteAnchored(ctx, 'truck', 6, 12, 114, 108);
      }

      this.drawLevelPill(ctx, 0, 14, lv >= 3 ? '🚚픽업 Lv.3' : `픽업 Lv.${lv}`, lv >= 3);
      ctx.restore();
    },

    // 4) 좌측: 우리 면 랜드마크 포토존 (landmarkLv 0 -> 3)
    drawLandmarkSlot(ctx, br, theme, lv, ts) {
      const p = SLOT_POS.landmark;
      this.hitZones.push({ slotId: 'landmark', x: p.x, y: p.y - 26, r: p.hitR, lv });
      if (lv === 0) {
        this.drawPin(ctx, p.x, p.y, '+ 포토존 설치', ts);
        return;
      }

      const { sx, sy } = this.getPopScale('landmark');
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(sx, sy);

      // Lv.1+ 기본 꽃밭 베이스
      ctx.fillStyle = '#6db35d';
      ctx.beginPath();
      ctx.ellipse(0, 0, 34, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3f6b36';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      [-18, -6, 8, 20].forEach((fx, i) => {
        ctx.fillStyle = i % 2 === 0 ? '#ff8fb1' : '#ffe066';
        ctx.beginPath();
        ctx.arc(fx, -2 + (i % 2) * 4, 3.5, 0, Math.PI * 2);
        ctx.fill();
      });

      if (lv === 1) {
        // 계절 꽃밭 + 아담한 조경 나무
        ctx.fillStyle = '#7a4f2b';
        ctx.fillRect(-3, -32, 6, 30);
        ctx.fillStyle = '#57a855';
        ctx.beginPath();
        ctx.arc(0, -38, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#335c32';
        ctx.stroke();
      } else if (lv === 2) {
        // 감성 포토존 벤치 + 지점 현판
        ctx.fillStyle = '#c48748';
        drawRoundRect(ctx, -20, -18, 40, 12, 3);
        ctx.fill();
        ctx.strokeStyle = '#4a3123';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // 지점 현판
        ctx.fillStyle = '#fff5dc';
        drawRoundRect(ctx, -24, -44, 48, 18, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#4a3123';
        ctx.font = '900 8.5px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${br.town}점`, 0, -32);
      } else {
        // Lv.3: 읍·면별 전용 랜드마크 상징물!
        this.drawTownLandmarkSymbol(ctx, theme.landmarkKind, ts);
      }

      this.drawLevelPill(ctx, 0, 14, lv >= 3 ? `🗿${theme.landmarkName.slice(0, 7)}` : `포토존 Lv.${lv}`, lv >= 3);
      ctx.restore();
    },

    drawTownLandmarkSymbol(ctx, kind, ts) {
      if (kind === 'pagoda') {
        if (!this.drawSpriteAnchored(ctx, 'fountain', 0, 6, 86, 88)) {
          ctx.fillStyle = '#b0a292';
          ctx.fillRect(-12, -52, 24, 52);
        }
      } else if (kind === 'blossom') {
        // 거대 벚꽃나무
        ctx.fillStyle = '#6c4529';
        ctx.fillRect(-6, -40, 12, 40);
        ctx.fillStyle = '#ffadc9';
        ctx.beginPath();
        ctx.arc(0, -52, 26, 0, Math.PI * 2);
        ctx.arc(-18, -42, 16, 0, Math.PI * 2);
        ctx.arc(18, -42, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#733e50';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else if (kind === 'waterwheel') {
        // 돌아가는 계곡 물레방아!
        ctx.fillStyle = '#62c4ba';
        ctx.beginPath();
        ctx.ellipse(0, 2, 28, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.translate(0, -28);
        ctx.rotate(ts * 0.0016);
        ctx.strokeStyle = '#7a4b25';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI * i) / 3;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * -22, Math.sin(a) * -22);
          ctx.lineTo(Math.cos(a) * 22, Math.sin(a) * 22);
          ctx.stroke();
        }
        ctx.restore();
      } else if (kind === 'pavilion') {
        // 전통 소나무 정자
        ctx.fillStyle = '#8b5a2b';
        ctx.fillRect(-20, -34, 4, 34);
        ctx.fillRect(16, -34, 4, 34);
        ctx.fillStyle = '#40534c';
        ctx.beginPath();
        ctx.moveTo(-30, -32);
        ctx.lineTo(0, -56);
        ctx.lineTo(30, -32);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#25312c';
        ctx.stroke();
      } else if (kind === 'watermelon') {
        // 동향 청정 수박 조형물
        ctx.fillStyle = '#2f9e44';
        ctx.beginPath();
        ctx.arc(0, -24, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1b4d24';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.strokeStyle = '#1b5e20';
        ctx.lineWidth = 3;
        [-10, 0, 10].forEach((ox) => {
          ctx.beginPath();
          ctx.moveTo(ox, -44);
          ctx.quadraticCurveTo(ox * 1.4, -24, ox, -4);
          ctx.stroke();
        });
      } else if (kind === 'lighthouse') {
        // 금강 호반 미니 등대
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(-12, 0);
        ctx.lineTo(-7, -50);
        ctx.lineTo(7, -50);
        ctx.lineTo(12, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#3c271a';
        ctx.stroke();
        ctx.fillStyle = '#e03131';
        ctx.fillRect(-9, -34, 18, 9);
        ctx.fillRect(-10, -16, 20, 8);
        ctx.fillStyle = '#ffe066';
        ctx.beginPath();
        ctx.arc(0, -56, 7, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 용담 전망덱 / 성수 기념비 / 백운 샘터 / 안천 골든 아치
        const isGold = kind === 'gold_arch';
        ctx.strokeStyle = isGold ? '#e6a800' : '#4a7c92';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, -18, 24, Math.PI, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = isGold ? '#ffd43b' : '#fff5dc';
        ctx.beginPath();
        ctx.arc(0, -44, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#4a3123';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    },

    // 5) 부스/매장 앞: 전담 바리스타 (managerLv 1 -> 5)
    drawManagerSlot(ctx, order, lv, ts) {
      const p = SLOT_POS.manager;
      this.hitZones.push({ slotId: 'manager', x: p.x, y: p.y - 22, r: p.hitR, lv });
      const { sx, sy } = this.getPopScale('manager');
      const bob = Math.sin(ts * 0.0055) * 2.2;
      const key = order % 2 === 0 ? 'baristaF' : 'baristaM';
      const spec = FRANCHISE_SLOT_DEFS.manager.tiers[Math.max(0, Math.min(4, lv - 1))];

      ctx.save();
      ctx.translate(p.x, p.y + bob);
      ctx.scale(sx, sy);

      if (lv >= 4) {
        const rad = ctx.createRadialGradient(0, -24, 4, 0, -24, 30);
        rad.addColorStop(0, 'rgba(255, 224, 102, 0.45)');
        rad.addColorStop(1, 'rgba(255, 224, 102, 0)');
        ctx.fillStyle = rad;
        ctx.beginPath();
        ctx.arc(0, -24, 30, 0, Math.PI * 2);
        ctx.fill();
      }

      this.drawSpriteAnchored(ctx, key, 0, 2, 40, 50);

      // 머리 위 직급 배지
      const badge = spec ? spec.badge : `Lv.${lv}`;
      ctx.font = '900 8px "Noto Sans KR", sans-serif';
      const bw = ctx.measureText(badge).width + 10;
      drawRoundRect(ctx, -bw / 2, -62, bw, 13, 6.5);
      ctx.fillStyle = lv >= 5 ? '#ffd43b' : 'rgba(46, 28, 16, 0.88)';
      ctx.fill();
      ctx.fillStyle = lv >= 5 ? '#361e0c' : '#ffe8a3';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badge, 0, -55.3);

      ctx.restore();
    },

    drawLevelPill(ctx, x, y, txt, isMax) {
      ctx.font = '900 8.5px "Noto Sans KR", sans-serif';
      const tw = ctx.measureText(txt).width + 10;
      drawRoundRect(ctx, x - tw / 2, y - 6.5, tw, 13, 6.5);
      ctx.fillStyle = isMax ? '#ffd43b' : 'rgba(46, 28, 16, 0.84)';
      ctx.fill();
      ctx.strokeStyle = isMax ? '#8c4b00' : 'rgba(255, 240, 210, 0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = isMax ? '#361e0c' : '#fff5dc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, x, y + 0.2);
    },

    drawFloatEffects(ctx) {
      this.floatEffects.forEach((fx) => {
        const p = fx.life / fx.maxLife;
        const alpha = p < 0.2 ? p / 0.2 : Math.max(0, 1 - (p - 0.2) / 0.8);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(fx.x, fx.y);

        if (fx.kind === 'heart') {
          ctx.fillStyle = fx.color;
          ctx.font = '900 13px "Noto Sans KR", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('♥', 0, 0);
        } else if (fx.kind === 'coin') {
          ctx.fillStyle = '#ffd43b';
          ctx.beginPath();
          ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#8c5200';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = '#6b3a00';
          ctx.font = '900 7px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('G', 0, 0.5);
        } else if (fx.kind === 'camera') {
          ctx.font = '900 12px "Noto Sans KR", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('📸 찰칵!', 0, 0);
        } else if (fx.kind === 'smoke') {
          ctx.fillStyle = 'rgba(255, 250, 238, 0.82)';
          ctx.beginPath();
          ctx.arc(0, 0, fx.size * (0.7 + p * 0.6), 0, Math.PI * 2);
          ctx.fill();
        } else {
          const s = fx.size * (1 - p * 0.4);
          ctx.fillStyle = fx.color;
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.lineTo(s * 0.35, -s * 0.35);
          ctx.lineTo(s, 0);
          ctx.lineTo(s * 0.35, s * 0.35);
          ctx.lineTo(0, s);
          ctx.lineTo(-s * 0.35, s * 0.35);
          ctx.lineTo(-s, 0);
          ctx.lineTo(-s * 0.35, -s * 0.35);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      });
    },

    drawInspectBubble(ctx, bub) {
      ctx.save();
      ctx.font = '900 10.5px "Noto Sans KR", sans-serif';
      const tw = Math.min(LOGICAL_W - 36, ctx.measureText(bub.text).width + 22);
      const bh = 26;
      const bx = Math.max(tw / 2 + 12, Math.min(LOGICAL_W - tw / 2 - 12, bub.x));
      const by = Math.max(50, bub.y);

      drawRoundRect(ctx, bx - tw / 2, by - bh / 2, tw, bh, 13);
      ctx.fillStyle = 'rgba(42, 26, 16, 0.94)';
      ctx.fill();
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = '#fff5d6';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(bub.text, bx, by + 0.5);
      ctx.restore();
    }
  };

  global.CBFranchiseView = FranchiseView;
})(window);
