// ============================================================================
// js/interior.js — 아이러브커피 감성 손그림 수채화 2.5D 실내 로스팅·바 룸 엔진
// (외부 데크 화풍과 100% 통일된 일러스트 배경 + 5대 설비 자동 누끼 스프라이트 합성 + 실시간 애니메이션)
// ============================================================================

(function (global) {
  'use strict';

  const { INTERIOR_EQUIPMENT_MAP, SECOND_FLOOR_ITEM_MAP } = global.CBConfig;
  const State = global.CBState;

  // 16:9 고해상도 논리 캔버스 (interior_room_base.jpg와 1:1 비율 매칭)
  const LOGICAL_W = 640;
  const LOGICAL_H = 360;

  // 2층 테라스 라운지 5대 꾸미기·설비 슬롯 앵커 (640x360 파노라마 단면도 룸 좌표)
  const SECOND_FLOOR_STATIONS = [
    { id: 'panorama_bar',    zoneLabel: '통창 스카이 바',   x: 204, y: 208, hitR: 48, drawOrder: 1 },
    { id: 'tube_audio_neon', zoneLabel: '오디오 & 네온월',  x: 74,  y: 186, hitR: 42, drawOrder: 2 },
    { id: 'siphon_lab',      zoneLabel: '사이폰·더치 바',   x: 332, y: 248, hitR: 44, drawOrder: 3 },
    { id: 'brunch_sofa',     zoneLabel: '가든 소파존',      x: 112, y: 298, hitR: 48, drawOrder: 4 },
    { id: 'rooftop_firepit', zoneLabel: '루프탑 불멍 데크', x: 516, y: 286, hitR: 52, drawOrder: 5 }
  ];

  const SECOND_FLOOR_LINES = [
    '마이산 능선이 한눈에 보여요! 🏔️',
    '루프탑 바람에 커피 향 솔솔~ ☕',
    '사이폰으로 내린 진안 스페셜티! ✨',
    '불멍 보며 마시는 따뜻한 라떼 🔥',
    '진공관 음악과 노을 맛집이네요 🎶'
  ];

  // 5대 설비 배치 앵커 (640x360 일러스트 카운터·바닥 정밀 좌표, anchor = 하단 중앙)
  const EQUIP_STATIONS = [
    {
      id: 'brewing',
      zoneLabel: '브루잉 & 콜드브루 바',
      spritePath: 'assets/interior_eq_brewing.jpg',
      x: 492,
      y: 204,
      baseW: 152,
      baseH: 114,
      flipX: false,
      hitR: 46,
      drawOrder: 1,
      steamOffset: { x: -34, y: -74 }
    },
    {
      id: 'grinder',
      zoneLabel: '그라인더',
      spritePath: 'assets/interior_eq_grinder.jpg',
      x: 246,
      y: 186,
      baseW: 72,
      baseH: 72,
      flipX: false,
      hitR: 34,
      drawOrder: 2,
      steamOffset: null
    },
    {
      id: 'machine',
      zoneLabel: '에스프레소 바',
      spritePath: 'assets/interior_eq_espresso.jpg',
      x: 368,
      y: 222,
      baseW: 96,
      baseH: 96,
      flipX: false,
      hitR: 44,
      drawOrder: 3,
      steamOffset: { x: 26, y: -48 }
    },
    {
      id: 'roaster',
      zoneLabel: '브루랩스 로스팅존',
      spritePath: 'assets/interior_eq_roaster.jpg',
      x: 152,
      y: 244,
      baseW: 118,
      baseH: 118,
      flipX: false,
      hitR: 50,
      drawOrder: 4,
      steamOffset: { x: -28, y: -102 }
    },
    {
      id: 'deli',
      zoneLabel: '델리 & 쇼케이스',
      spritePath: 'assets/interior_eq_deli.jpg',
      x: 454,
      y: 278,
      baseW: 94,
      baseH: 94,
      flipX: false,
      hitR: 44,
      drawOrder: 5,
      steamOffset: null
    }
  ];

  // 일러스트 속 3개 홀 테이블 손님 머리 위 좌표 (하트·골드 이펙트 발사점)
  const GUEST_TABLE_ANCHORS = [
    { x: 84, y: 264 },
    { x: 262, y: 276 },
    { x: 362, y: 294 }
  ];

  // 일러스트 속 2명의 바리스타 위치 (말풍선 번갈아 표시)
  const BARISTA_ANCHORS = [
    { x: 300, y: 110 },
    { x: 404, y: 150 }
  ];

  // 우측 벽 가랜드 전구 & 천장 펜던트 조명 발광 좌표
  const FAIRY_BULBS = [
    { x: 375, y: 8 }, { x: 404, y: 20 }, { x: 432, y: 31 },
    { x: 460, y: 45 }, { x: 488, y: 61 }, { x: 516, y: 78 },
    { x: 544, y: 96 }, { x: 568, y: 116 }, { x: 580, y: 132 }
  ];

  const PENDANTS = [
    { x: 154, y: 108 },
    { x: 258, y: 55 }
  ];

  const BARISTA_LINES = [
    '신선한 원두 볶는 중! ☕',
    '진안고원 스페셜티 한 잔~ ✨',
    '고소한 크레마가 듬뿍! 💛',
    '마이산 풍경과 향긋한 커피!',
    '브런치랑 커피 환상 궁합! 🥪'
  ];

  // ==================== 외곽 흰 배경(#FFFFFF) Flood-Fill 투명화 + 자동 크롭 ====================
  function buildCutoutCanvas(img) {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const maxDim = 420;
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

      // 외곽에서 연결된 밝은 흰 배경만 투명화 (내부 하얀 커피잔·접시·크림 바디는 100% 보존!)
      const isBgWhite = (idx) => {
        const p = idx * 4;
        if (data[p + 3] < 24) return true;
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
        const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
        return r >= 232 && g >= 232 && b >= 232 && (maxC - minC) <= 24;
      };

      const pushIfBg = (x, y) => {
        const idx = y * cw + x;
        if (visited[idx]) return;
        if (isBgWhite(idx)) {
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

      // 1px 외곽 안티앨리어싱 흰 테두리 부드럽게 정리
      for (let y = 1; y < ch - 1; y++) {
        for (let x = 1; x < cw - 1; x++) {
          const idx = y * cw + x;
          if (visited[idx]) continue;
          if (visited[idx - 1] || visited[idx + 1] || visited[idx - cw] || visited[idx + cw]) {
            const p = idx * 4;
            const r = data[p];
            const g = data[p + 1];
            const b = data[p + 2];
            const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
            const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
            if (r >= 210 && g >= 210 && b >= 210 && (maxC - minC) <= 28) {
              data[p + 3] = Math.round(data[p + 3] * 0.2);
            }
          }
        }
      }

      wctx.putImageData(imgData, 0, 0);

      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          if (data[(y * cw + x) * 4 + 3] > 32) {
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
      maxX = cw - 1;
      maxY = ch - 1;
    }

    if (maxX < minX || maxY < minY) {
      return work;
    }

    const cropW = maxX - minX + 1;
    const cropH = maxY - minY + 1;
    const out = document.createElement('canvas');
    out.width = cropW;
    out.height = cropH;
    const octx = out.getContext('2d');
    octx.drawImage(work, minX, minY, cropW, cropH, 0, 0, cropW, cropH);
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
    return { enabled: true, weather: 'CLEAR', timePhase: 'sunset', isPreview: false };
  }

  const InteriorRoom = {
    canvas: null,
    ctx: null,
    callbacks: {},
    active: false,
    currentFloor: 1,
    rafId: null,
    lastTs: 0,

    // 일러스트 에셋 캐시
    bgImg: null,
    bgReady: false,
    spriteMap: {}, // { [id]: HTMLCanvasElement }

    // 애니메이션 상태
    baristaSpeech: '신선한 원두 볶는 중! ☕',
    baristaSpeechTimer: 4.5,
    baristaSpeakerIdx: 0,
    baristaLineIdx: 0,
    floatEffects: [],
    popAnims: {},
    inspectBubble: null,
    hitZones: [],
    guestTickAccum: 0,

    init(canvasEl, callbacks = {}) {
      this.canvas = canvasEl;
      if (!canvasEl) return;
      this.ctx = canvasEl.getContext('2d');
      this.callbacks = callbacks || {};

      this.preloadAssets();

      canvasEl.addEventListener('pointerdown', (e) => this.handlePointerDown(e));
      window.addEventListener('resize', () => {
        if (this.active) this.resizeCanvas();
      });
      this.resizeCanvas();
    },

    preloadAssets() {
      // 1) 손그림 아이소메트릭 실내 배경 로드
      const bg = new Image();
      bg.onload = () => {
        this.bgImg = bg;
        this.bgReady = true;
      };
      bg.src = 'assets/interior_room_base.jpg?v=20261203u';

      // 2) 5대 설비 일러스트 로드 & 자동 흰 배경 투명화 누끼 캐싱
      EQUIP_STATIONS.forEach((st) => {
        const img = new Image();
        img.onload = () => {
          this.spriteMap[st.id] = buildCutoutCanvas(img);
        };
        img.src = `${st.spritePath}?v=20261203u`;
      });
    },

    resizeCanvas() {
      if (!this.canvas) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.round(LOGICAL_W * dpr);
      const targetH = Math.round(LOGICAL_H * dpr);
      if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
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

    setFloor(floorNum) {
      const next = Number(floorNum) === 2 ? 2 : 1;
      if (this.currentFloor !== next) {
        this.currentFloor = next;
        this.inspectBubble = null;
        this.floatEffects = [];
        this.hitZones = [];
      }
    },

    getFloor() {
      return this.currentFloor || 1;
    },

    // 설비·2층 라운지 설치·승급 시 Pop 바운스 + 황금 별빛·향기 연기 폭죽 연출
    triggerPop(equipId, newLevel) {
      this.popAnims[equipId] = { t: 0 };
      const is2F = this.currentFloor === 2 && SECOND_FLOOR_ITEM_MAP && SECOND_FLOOR_ITEM_MAP[equipId];
      const st = is2F
        ? SECOND_FLOOR_STATIONS.find((s) => s.id === equipId)
        : EQUIP_STATIONS.find((s) => s.id === equipId);
      if (!st) return;
      const px = st.x;
      const py = is2F ? st.y - 26 : st.y - st.baseH * 0.42;

      for (let i = 0; i < 18; i++) {
        const ang = (Math.PI * 2 * i) / 18 + (Math.random() - 0.5) * 0.25;
        const spd = 30 + Math.random() * 48;
        this.floatEffects.push({
          x: px + (Math.random() - 0.5) * 18,
          y: py + (Math.random() - 0.5) * 14,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 26,
          life: 0,
          maxLife: 0.78 + Math.random() * 0.42,
          kind: i % 3 === 0 ? 'smoke' : 'sparkle',
          color: i % 2 === 0 ? '#ffd43b' : '#fff5c0',
          size: i % 3 === 0 ? 7 + Math.random() * 5 : 4.5 + Math.random() * 3.5
        });
      }

      const def = is2F ? SECOND_FLOOR_ITEM_MAP[equipId] : INTERIOR_EQUIPMENT_MAP[equipId];
      const spec = def && newLevel > 0 ? def.levels[newLevel - 1] : null;
      if (def && spec) {
        this.inspectBubble = {
          equipId,
          title: `Lv.${newLevel} ${spec.title}`,
          label: spec.label,
          x: px,
          y: Math.max(54, py - 38),
          untilTs: performance.now() + 3800
        };
      }
    },

    handlePointerDown(e) {
      if (!this.canvas || !this.hitZones.length) return;
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const lx = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
      const ly = ((e.clientY - rect.top) / rect.height) * LOGICAL_H;

      let best = null;
      let bestDist = Infinity;
      for (const hz of this.hitZones) {
        const d = Math.hypot(lx - hz.x, ly - hz.y);
        if (d <= hz.r && d < bestDist) {
          best = hz;
          bestDist = d;
        }
      }

      if (!best) {
        this.inspectBubble = null;
        return;
      }

      const def =
        this.currentFloor === 2 && SECOND_FLOOR_ITEM_MAP && SECOND_FLOOR_ITEM_MAP[best.id]
          ? SECOND_FLOOR_ITEM_MAP[best.id]
          : INTERIOR_EQUIPMENT_MAP[best.id];
      if (!def) return;

      if (best.lv === 0) {
        this.inspectBubble = null;
        if (this.callbacks.onEmptyPinTap) {
          this.callbacks.onEmptyPinTap(best.id, def);
        }
      } else {
        const spec = def.levels[best.lv - 1];
        this.inspectBubble = {
          equipId: best.id,
          title: `Lv.${best.lv} ${spec.title}`,
          label: spec.label,
          x: best.x,
          y: Math.max(54, best.y - 34),
          untilTs: performance.now() + 3800
        };
        if (this.callbacks.onEquipTap) {
          this.callbacks.onEquipTap(best.id, def, best.lv, spec);
        }
      }
    },

    update(dt, ts) {
      const ib = State.getInteriorBuffs ? State.getInteriorBuffs() : { levels: {}, totalLevel: 0 };
      const sf = State.getSecondFloorBuffs ? State.getSecondFloorBuffs() : { levels: {}, totalLevel: 0 };
      const is2F = this.currentFloor === 2;

      Object.keys(this.popAnims).forEach((id) => {
        this.popAnims[id].t += dt * 1.9;
        if (this.popAnims[id].t >= 1) delete this.popAnims[id];
      });

      // 바리스타/루프탑 손님 말풍선 순환
      this.baristaSpeechTimer -= dt;
      if (this.baristaSpeechTimer <= 0) {
        this.baristaSpeechTimer = 4.6 + Math.random() * 2.2;
        this.baristaSpeakerIdx = (this.baristaSpeakerIdx + 1) % BARISTA_ANCHORS.length;
        if (is2F) {
          if (sf.totalLevel === 0) {
            this.baristaSpeech = '2층 창가와 루프탑을 꾸며봐요! 🌤️';
          } else {
            this.baristaLineIdx = (this.baristaLineIdx + 1) % SECOND_FLOOR_LINES.length;
            this.baristaSpeech = SECOND_FLOOR_LINES[this.baristaLineIdx];
          }
        } else if (ib.totalLevel === 0) {
          this.baristaSpeech = '빈 카운터에 설비를 놓아봐요! ✨';
        } else {
          this.baristaLineIdx = (this.baristaLineIdx + 1) % BARISTA_LINES.length;
          this.baristaSpeech = BARISTA_LINES[this.baristaLineIdx];
        }
      }

      // 손님 테이블 하트·골드 이펙트 생성
      this.guestTickAccum += dt;
      const activeTotalLv = is2F ? sf.totalLevel * 1.6 : ib.totalLevel;
      const interval = Math.max(1.1, 2.6 - activeTotalLv * 0.055);
      if (this.guestTickAccum >= interval) {
        this.guestTickAccum = 0;
        const anchors2F = [
          { x: 118, y: 266 },
          { x: 222, y: 186 },
          { x: 514, y: 252 }
        ];
        const pool = is2F ? anchors2F : GUEST_TABLE_ANCHORS;
        const pick = pool[Math.floor(Math.random() * pool.length)];
        const isHeart = Math.random() < 0.64;
        this.floatEffects.push({
          x: pick.x + (Math.random() - 0.5) * 32,
          y: pick.y,
          vx: (Math.random() - 0.5) * 8,
          vy: -20 - Math.random() * 10,
          life: 0,
          maxLife: 1.5,
          kind: isHeart ? 'heart' : 'coin',
          color: isHeart ? '#ff6b8b' : '#ffd43b',
          size: 12
        });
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
        if (fx.kind === 'sparkle') fx.vy += 45 * dt;
      }
    },

    // ==================== 메인 렌더 ====================
    render(ts) {
      const ctx = this.ctx;
      if (!ctx) return;
      const dpr = this.canvas.width / LOGICAL_W;
      ctx.save();
      ctx.scale(dpr, dpr);

      const wv = getWeatherVisual();
      if (this.currentFloor === 2) {
        const sf = State.getSecondFloorBuffs
          ? State.getSecondFloorBuffs()
          : { levels: {}, totalLevel: 0, isMaster: false };
        this.renderSecondFloor(ctx, ts, wv, sf);
        ctx.restore();
        return;
      }

      const ib = State.getInteriorBuffs ? State.getInteriorBuffs() : { levels: {}, totalLevel: 0, isMasterFlagship: false };
      const ms = State.getMasterStatus ? State.getMasterStatus() : null;

      // 1. 손그림 수채화 실내 룸 배경 일러스트
      if (this.bgReady && this.bgImg) {
        ctx.drawImage(this.bgImg, 0, 0, LOGICAL_W, LOGICAL_H);
      } else {
        ctx.fillStyle = '#e7cfa9';
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        ctx.fillStyle = '#5c3c24';
        ctx.font = '800 13px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('☕ 실내 로스팅·바 불러오는 중...', LOGICAL_W / 2, LOGICAL_H / 2);
      }

      // 2. 시간대/날씨 분위기 조명 오버레이 + 가랜드 전구·펜던트 반짝임 + 로스터리 명장 황금 네온
      this.drawAtmosphereAndLights(ctx, ts, wv, Boolean((ms && ms.isNeonSignUnlocked) || ib.isMasterFlagship));

      // 3. 5대 설비 스테이션 (Lv.0 [+ 설치] 핀 <-> Lv.1~5 손그림 누끼 스프라이트 합성)
      this.hitZones = [];
      const sorted = [...EQUIP_STATIONS].sort((a, b) => a.drawOrder - b.drawOrder);
      sorted.forEach((st) => {
        const lv = (ib.levels && ib.levels[st.id]) || 0;
        this.drawEquipmentStation(ctx, st, lv, ts);
      });

      // 4. 떠다니는 하트·골드·별빛 파티클
      this.drawFloatEffects(ctx);

      // 5. 바리스타 말풍선 & 터치한 설비 등급 말풍선
      this.drawBaristaSpeech(ctx, ts);
      if (this.inspectBubble) {
        this.drawInspectBubble(ctx, this.inspectBubble);
      }

      ctx.restore();
    },

    drawAtmosphereAndLights(ctx, ts, wv, neonOn) {
      // 시간대·날씨에 따른 은은한 분위기 색감 틴트
      ctx.save();
      if (wv.timePhase === 'day' || wv.timePhase === 'morning') {
        ctx.fillStyle = 'rgba(255, 244, 210, 0.12)';
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      } else if (wv.timePhase === 'night') {
        ctx.fillStyle = 'rgba(18, 26, 58, 0.16)';
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      } else if (wv.weather === 'RAIN') {
        ctx.fillStyle = 'rgba(42, 68, 96, 0.14)';
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      } else if (wv.weather === 'SNOW') {
        ctx.fillStyle = 'rgba(220, 238, 255, 0.10)';
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      }

      // 가랜드 전구 은은한 반짝임
      const glowBoost = wv.timePhase === 'night' || wv.weather === 'RAIN' ? 1.35 : 0.95;
      FAIRY_BULBS.forEach((b, idx) => {
        const pulse = (0.55 + 0.45 * Math.sin(ts * 0.0032 + idx * 0.9)) * glowBoost;
        const rad = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, 14);
        rad.addColorStop(0, `rgba(255, 245, 175, ${Math.min(0.85, 0.52 * pulse).toFixed(2)})`);
        rad.addColorStop(1, 'rgba(255, 220, 110, 0)');
        ctx.fillStyle = rad;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 14, 0, Math.PI * 2);
        ctx.fill();
      });

      // 천장 펜던트 조명 따뜻한 빛 무리
      PENDANTS.forEach((p, idx) => {
        const pulse = 0.8 + 0.2 * Math.sin(ts * 0.0025 + idx);
        const rad = ctx.createRadialGradient(p.x, p.y + 4, 2, p.x, p.y + 24, 52);
        rad.addColorStop(0, `rgba(255, 236, 158, ${(0.34 * pulse * glowBoost).toFixed(2)})`);
        rad.addColorStop(1, 'rgba(255, 214, 110, 0)');
        ctx.fillStyle = rad;
        ctx.beginPath();
        ctx.arc(p.x, p.y + 24, 52, 0, Math.PI * 2);
        ctx.fill();
      });

      // Phase 4: 🥈 로스터리 명장 달성 시 우측 벽 칠판 주위 황금 네온 후광!
      if (neonOn) {
        const nPulse = 0.72 + 0.28 * Math.sin(ts * 0.005);
        const nGrad = ctx.createRadialGradient(462, 88, 12, 462, 88, 108);
        nGrad.addColorStop(0, `rgba(255, 224, 102, ${(0.34 * nPulse).toFixed(2)})`);
        nGrad.addColorStop(1, 'rgba(255, 184, 40, 0)');
        ctx.fillStyle = nGrad;
        ctx.beginPath();
        ctx.arc(462, 88, 108, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },

    drawEquipmentStation(ctx, st, lv, ts) {
      // 터치 히트 영역 등록
      this.hitZones.push({
        id: st.id,
        x: st.x,
        y: st.y - (lv === 0 ? 18 : st.baseH * 0.42),
        r: st.hitR,
        lv
      });

      if (lv === 0) {
        this.drawEmptySlotPin(ctx, st, ts);
        return;
      }

      // 레벨별 성장 스케일 (Lv.1 아담 -> Lv.5 풀사이즈 위엄)
      const lvScales = [0, 0.78, 0.86, 0.94, 1.01, 1.07];
      const lvScale = lvScales[Math.min(5, Math.max(1, lv))];

      // Pop 애니메이션 탄성 스케일
      let popX = 1;
      let popY = 1;
      const pop = this.popAnims[st.id];
      if (pop) {
        const t = pop.t;
        const bounce = 1 + Math.sin(t * Math.PI * 2.5) * (1 - t) * 0.34;
        popX = bounce;
        popY = 2 - bounce * 0.92;
      }

      const drawW = st.baseW * lvScale;
      const drawH = st.baseH * lvScale;

      ctx.save();
      ctx.translate(st.x, st.y);
      ctx.scale(popX, popY);

      // 접지 부드러운 그림자
      ctx.fillStyle = 'rgba(54, 32, 16, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, -4, drawW * 0.36, Math.max(8, drawH * 0.12), 0, 0, Math.PI * 2);
      ctx.fill();

      // Lv.5 마스터 황금 오라 후광
      if (lv >= 5) {
        const pulse = 0.28 + 0.16 * Math.sin(ts * 0.005 + st.x);
        const rad = ctx.createRadialGradient(0, -drawH * 0.44, 6, 0, -drawH * 0.44, drawW * 0.56);
        rad.addColorStop(0, `rgba(255, 224, 102, ${pulse.toFixed(2)})`);
        rad.addColorStop(1, 'rgba(255, 224, 102, 0)');
        ctx.fillStyle = rad;
        ctx.beginPath();
        ctx.arc(0, -drawH * 0.44, drawW * 0.56, 0, Math.PI * 2);
        ctx.fill();
      }

      // 손그림 누끼 스프라이트 렌더
      const cutout = this.spriteMap[st.id];
      if (cutout) {
        const aspect = cutout.width / cutout.height;
        let rw = drawW;
        let rh = drawW / aspect;
        if (rh > drawH * 1.12) {
          rh = drawH * 1.12;
          rw = rh * aspect;
        }
        ctx.save();
        if (st.flipX) ctx.scale(-1, 1);
        ctx.drawImage(cutout, -rw / 2, -rh, rw, rh);
        ctx.restore();
      }

      // 살아 숨 쉬는 장비별 스팀/향기/반짝임 이펙트
      if (st.steamOffset && lv >= 2) {
        const puffs = lv >= 4 ? 3 : 2;
        this.drawSteamPuffs(
          ctx,
          st.steamOffset.x * lvScale,
          st.steamOffset.y * lvScale,
          ts,
          puffs,
          'rgba(255, 250, 240, 0.78)'
        );
      }
      if (lv >= 5) {
        // Lv.5 황금 별빛 반짝임 2개
        for (let i = 0; i < 2; i++) {
          const ph = ((ts * 0.0009 + i * 0.5) % 1);
          const sx = (i === 0 ? -1 : 1) * drawW * 0.34;
          const sy = -drawH * 0.3 - ph * 28;
          const sz = 4.5 * Math.sin(ph * Math.PI);
          if (sz > 0.6) {
            ctx.fillStyle = '#ffe066';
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
        }
      }

      // 깔끔한 설비명 + 레벨 미니 라벨 (장비 아래)
      const pillTxt = lv >= 5 ? `👑Lv.5` : `Lv.${lv}`;
      ctx.font = '900 8.5px "Noto Sans KR", sans-serif';
      const tw = ctx.measureText(pillTxt).width + 10;
      drawRoundRect(ctx, -tw / 2, -3, tw, 13, 6.5);
      ctx.fillStyle = lv >= 5 ? '#ffd43b' : 'rgba(54, 32, 18, 0.86)';
      ctx.fill();
      ctx.strokeStyle = lv >= 5 ? '#8c4b00' : 'rgba(255, 240, 210, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = lv >= 5 ? '#361e0c' : '#fff5dc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pillTxt, 0, 3.6);

      ctx.restore();
    },

    // Lv.0 미설치: 빈 카운터 위 점선 가이드 + 살랑거리는 [+ 설치] 말풍선 핀
    drawEmptySlotPin(ctx, st, ts) {
      const bob = Math.sin(ts * 0.0042 + st.x * 0.05) * 3.5;

      ctx.save();
      ctx.translate(st.x, st.y - 6);
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(122, 74, 32, 0.65)';
      ctx.fillStyle = 'rgba(255, 232, 152, 0.28)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      const py = -22 + bob;
      const label = '+ 설치';
      const bw = 48;
      const bh = 20;
      drawRoundRect(ctx, -bw / 2, py - bh / 2, bw, bh, 10);
      ctx.fillStyle = 'rgba(255, 251, 236, 0.95)';
      ctx.fill();
      ctx.strokeStyle = '#b9721e';
      ctx.lineWidth = 1.7;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-4, py + bh / 2 - 1);
      ctx.lineTo(4, py + bh / 2 - 1);
      ctx.lineTo(0, py + bh / 2 + 5);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 251, 236, 0.95)';
      ctx.fill();
      ctx.strokeStyle = '#b9721e';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = '#5c3310';
      ctx.font = '900 9.5px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, py + 0.5);

      // 아래에 작은 존 이름 표기
      ctx.font = '800 8px "Noto Sans KR", sans-serif';
      const zw = ctx.measureText(st.zoneLabel).width + 10;
      drawRoundRect(ctx, -zw / 2, 7, zw, 13, 6);
      ctx.fillStyle = 'rgba(42, 26, 16, 0.72)';
      ctx.fill();
      ctx.fillStyle = '#fff3d2';
      ctx.fillText(st.zoneLabel, 0, 13.7);
      ctx.restore();
    },

    drawSteamPuffs(ctx, x, y, ts, count, color) {
      for (let i = 0; i < count; i++) {
        const phase = ((ts * 0.00085 + i / count) % 1);
        const py = y - phase * 26;
        const px = x + Math.sin(phase * 5 + i) * 4;
        const alpha = Math.sin(phase * Math.PI);
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha * 0.78);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px, py, 2.8 + phase * 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    },

    drawFloatEffects(ctx) {
      this.floatEffects.forEach((fx) => {
        const p = fx.life / fx.maxLife;
        const alpha = p < 0.2 ? p / 0.2 : Math.max(0, 1 - (p - 0.2) / 0.8);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(fx.x, fx.y);

        if (fx.kind === 'heart') {
          // 귀여운 말풍선 속 분홍 하트 (첨부 참고 이미지 감성!)
          ctx.fillStyle = 'rgba(255, 252, 244, 0.92)';
          ctx.beginPath();
          ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#6c492d';
          ctx.lineWidth = 1.1;
          ctx.stroke();
          ctx.fillStyle = fx.color;
          ctx.font = '900 10px "Noto Sans KR", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('♥', 0, 0.5);
        } else if (fx.kind === 'coin') {
          ctx.fillStyle = '#ffd43b';
          ctx.beginPath();
          ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#8c5200';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = '#6b3a00';
          ctx.font = '900 7.5px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('G', 0, 0.5);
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

    drawBaristaSpeech(ctx, ts) {
      if (this.inspectBubble || !this.baristaSpeech) return;
      const anchor = BARISTA_ANCHORS[this.baristaSpeakerIdx] || BARISTA_ANCHORS[0];
      const bob = Math.sin(ts * 0.004) * 1.6;
      const bx = Math.max(96, Math.min(LOGICAL_W - 96, anchor.x));
      const by = Math.max(48, anchor.y + bob);

      ctx.save();
      ctx.font = '800 9.5px "Noto Sans KR", sans-serif';
      const tw = ctx.measureText(this.baristaSpeech).width + 16;
      const bh = 21;

      drawRoundRect(ctx, bx - tw / 2, by - bh / 2, tw, bh, 10.5);
      ctx.fillStyle = 'rgba(255, 252, 242, 0.94)';
      ctx.fill();
      ctx.strokeStyle = '#6c492d';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = '#3c2414';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.baristaSpeech, bx, by + 0.5);
      ctx.restore();
    },

    drawInspectBubble(ctx, bub) {
      const text = `${bub.title} · ${bub.label}`;
      ctx.save();
      ctx.font = '900 10.5px "Noto Sans KR", sans-serif';
      const tw = Math.min(LOGICAL_W - 36, ctx.measureText(text).width + 24);
      const bh = 28;
      const bx = Math.max(tw / 2 + 12, Math.min(LOGICAL_W - tw / 2 - 12, bub.x));
      const by = Math.max(52, bub.y);

      drawRoundRect(ctx, bx - tw / 2, by - bh / 2, tw, bh, 14);
      ctx.fillStyle = 'rgba(42, 26, 16, 0.94)';
      ctx.fill();
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = '#fff5d6';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx, by + 0.5);
      ctx.restore();
    },

    // ==================== 2층 테라스 라운지 & 마이산 파노라마 단면도 뷰 (640x360) ====================
    renderSecondFloor(ctx, ts, wv, sf) {
      const OUTLINE = '#4A3123';
      const isNight = wv && wv.timePhase === 'night';
      const isSunset = wv && wv.timePhase === 'sunset';
      const isRain = wv && wv.weather === 'RAIN';
      const isSnow = wv && wv.weather === 'SNOW';
      const levels = (sf && sf.levels) || {};

      // 1) 창밖 & 야외 루프탑 파노라마 진안 마이산 하늘 배경 (실시간 시간대·날씨 100% 동기화!)
      const skyGrad = ctx.createLinearGradient(0, 0, 0, 232);
      if (isNight) {
        skyGrad.addColorStop(0, '#162044');
        skyGrad.addColorStop(0.55, '#273669');
        skyGrad.addColorStop(1, '#445282');
      } else if (isRain) {
        skyGrad.addColorStop(0, '#5C738A');
        skyGrad.addColorStop(0.6, '#849BB0');
        skyGrad.addColorStop(1, '#B8C8D6');
      } else if (isSnow) {
        skyGrad.addColorStop(0, '#9EC0DF');
        skyGrad.addColorStop(0.6, '#CBE0F2');
        skyGrad.addColorStop(1, '#EFF7FF');
      } else if (isSunset) {
        skyGrad.addColorStop(0, '#5D6FA8');
        skyGrad.addColorStop(0.48, '#E58D6B');
        skyGrad.addColorStop(1, '#FFE0A3');
      } else {
        skyGrad.addColorStop(0, '#78C2F4');
        skyGrad.addColorStop(0.58, '#B8E5FC');
        skyGrad.addColorStop(1, '#FFF7DE');
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // 밤하늘 별빛 & 초승달 / 낮 해님
      if (isNight) {
        for (let i = 0; i < 18; i++) {
          const sx = (118 + i * 29) % 520 + 100;
          const sy = 16 + ((i * 37) % 88);
          const tw = 0.45 + 0.55 * Math.sin(ts * 0.003 + i * 1.4);
          ctx.fillStyle = `rgba(255, 250, 210, ${tw.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, (i % 3 === 0 ? 2.1 : 1.4), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#FFF3B0';
        ctx.beginPath();
        ctx.arc(566, 56, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1E2B58';
        ctx.beginPath();
        ctx.arc(572, 52, 13, 0, Math.PI * 2);
        ctx.fill();
      } else if (!isRain) {
        ctx.fillStyle = isSunset ? 'rgba(255, 206, 112, 0.85)' : 'rgba(255, 244, 176, 0.88)';
        ctx.beginPath();
        ctx.arc(552, 62, 18, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2) 멀리 펼쳐지는 진안고원 능선 & 쌍봉 마이산(암마이봉·수마이봉) 실루엣
      ctx.fillStyle = isNight ? '#2C3B59' : isRain ? '#6C8090' : '#90B89E';
      ctx.beginPath();
      ctx.moveTo(90, 212);
      ctx.quadraticCurveTo(185, 138, 285, 176);
      ctx.quadraticCurveTo(390, 128, 510, 168);
      ctx.quadraticCurveTo(585, 142, 640, 166);
      ctx.lineTo(640, 228);
      ctx.lineTo(90, 228);
      ctx.closePath();
      ctx.fill();

      // 마이산 암마이봉(좌) · 수마이봉(우) 귀 모양 쌍봉!
      const drawMaisanPeak = (px, baseY, peakW, peakH, colorMain, colorShade) => {
        ctx.fillStyle = colorMain;
        ctx.strokeStyle = isNight ? '#1B253A' : '#3F5848';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(px - peakW * 0.52, baseY);
        ctx.quadraticCurveTo(px - peakW * 0.36, baseY - peakH * 0.88, px - 4, baseY - peakH);
        ctx.quadraticCurveTo(px + peakW * 0.34, baseY - peakH * 0.92, px + peakW * 0.5, baseY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = colorShade;
        ctx.beginPath();
        ctx.moveTo(px - 2, baseY - peakH);
        ctx.quadraticCurveTo(px + peakW * 0.32, baseY - peakH * 0.9, px + peakW * 0.48, baseY);
        ctx.lineTo(px + 4, baseY);
        ctx.closePath();
        ctx.fill();

        if (isSnow) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
          ctx.beginPath();
          ctx.moveTo(px - peakW * 0.24, baseY - peakH * 0.68);
          ctx.quadraticCurveTo(px - 3, baseY - peakH - 2, px + peakW * 0.22, baseY - peakH * 0.66);
          ctx.quadraticCurveTo(px, baseY - peakH * 0.56, px - peakW * 0.24, baseY - peakH * 0.68);
          ctx.fill();
        }
      };
      const mMain = isNight ? '#394B68' : isRain ? '#5D727A' : '#6A9476';
      const mShade = isNight ? 'rgba(18, 26, 44, 0.35)' : 'rgba(42, 68, 52, 0.24)';
      drawMaisanPeak(256, 198, 76, 98, mMain, mShade);
      drawMaisanPeak(324, 198, 70, 90, mMain, mShade);
      // 호수·숲 안개 띠
      ctx.fillStyle = isNight ? 'rgba(180, 205, 255, 0.12)' : 'rgba(255, 252, 242, 0.44)';
      ctx.fillRect(100, 184, 540, 24);

      // 창밖 실시간 빗방울 / 함박눈 연출
      if (isRain) {
        ctx.strokeStyle = 'rgba(215, 238, 255, 0.62)';
        ctx.lineWidth = 1.3;
        for (let i = 0; i < 26; i++) {
          const rx = ((i * 37 + ts * 0.14) % 530) + 105;
          const ry = ((i * 53 + ts * 0.36) % 190) + 12;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 5, ry + 12);
          ctx.stroke();
        }
      } else if (isSnow) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
        for (let i = 0; i < 24; i++) {
          const sx = ((i * 41 + Math.sin(ts * 0.0015 + i) * 14) % 530) + 105;
          const sy = ((i * 47 + ts * 0.055) % 192) + 10;
          ctx.beginPath();
          ctx.arc(sx, sy, (i % 3) + 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3) 2층 실내 컨테이너 스페셜티 라운지 구조물 (좌~중앙 x=0..402) + 우측 야외 루프탑 테라스 (x=402..640)
      // 3-A. 실내 좌측 따뜻한 컨테이너 벽면 & 상단 노란 천장 빔
      ctx.fillStyle = '#F6E7CE';
      ctx.fillRect(0, 38, 118, 202);
      ctx.fillStyle = '#EBD3AE';
      for (let x = 14; x < 114; x += 18) {
        ctx.fillRect(x, 42, 3, 194);
      }

      // 실내 천장 차콜·옐로우 컨테이너 프레임
      ctx.fillStyle = '#343741';
      ctx.fillRect(0, 0, 412, 42);
      ctx.fillStyle = '#FFD23F';
      ctx.fillRect(0, 36, 412, 8);
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 44);
      ctx.lineTo(412, 44);
      ctx.stroke();

      // 파노라마 통창 외곽 프레임 (x=118..396, y=44..206)
      const panLv = levels.panorama_bar || 0;
      ctx.strokeStyle = '#2E3139';
      ctx.lineWidth = 6;
      ctx.strokeRect(118, 46, 278, 158);
      // 폴딩도어 상태: Lv.0~1 기본 창살, Lv.2+ 아코디언 폴딩도어가 좌우로 활짝 접혀 개방감 극대화!
      if (panLv <= 1) {
        ctx.lineWidth = 3.5;
        [210, 302].forEach((wx) => {
          ctx.beginPath();
          ctx.moveTo(wx, 46);
          ctx.lineTo(wx, 204);
          ctx.stroke();
        });
      } else {
        // 접힌 폴딩도어 리프(좌·우 끝)
        ctx.fillStyle = 'rgba(44, 48, 56, 0.86)';
        ctx.fillRect(121, 48, 16, 154);
        ctx.fillRect(377, 48, 16, 154);
        if (panLv >= 3) {
          ctx.strokeStyle = '#F5B82E';
          ctx.lineWidth = 2;
          ctx.strokeRect(118, 46, 278, 158);
        }
      }

      // 실내 오크 원목 바닥 (y=236..360, x=0..406)
      const inFloorGrad = ctx.createLinearGradient(0, 236, 0, 360);
      inFloorGrad.addColorStop(0, '#E2B684');
      inFloorGrad.addColorStop(1, '#C9935B');
      ctx.fillStyle = inFloorGrad;
      ctx.fillRect(0, 236, 406, 124);
      ctx.fillStyle = '#F2DEC1';
      ctx.fillRect(0, 204, 406, 34);
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 236);
      ctx.lineTo(406, 236);
      ctx.stroke();

      // 실내↔야외 테라스 경계 슬라이딩 폴딩 기둥 (x=402)
      ctx.fillStyle = '#2D3038';
      ctx.fillRect(398, 36, 12, 324);

      // 3-B. 우측 야외 우드 루프탑 테라스 데크 & 유리/철제 안전 난간 (x=410..640)
      const deckGrad = ctx.createLinearGradient(410, 224, 410, 360);
      deckGrad.addColorStop(0, '#D99B5E');
      deckGrad.addColorStop(1, '#B8773D');
      ctx.fillStyle = deckGrad;
      ctx.fillRect(410, 228, 230, 132);
      ctx.strokeStyle = 'rgba(92, 52, 24, 0.35)';
      ctx.lineWidth = 1.2;
      for (let py = 244; py < 358; py += 16) {
        ctx.beginPath();
        ctx.moveTo(410, py);
        ctx.lineTo(640, py);
        ctx.stroke();
      }

      // 루프탑 강화유리 & 철제 안전 난간 (y=184..228)
      ctx.fillStyle = sf.isMaster ? 'rgba(255, 243, 186, 0.42)' : 'rgba(205, 241, 252, 0.42)';
      ctx.fillRect(412, 186, 224, 42);
      ctx.strokeStyle = sf.isMaster ? '#D98A00' : '#2C2F37';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(410, 186);
      ctx.lineTo(638, 186);
      ctx.moveTo(410, 228);
      ctx.lineTo(638, 228);
      ctx.stroke();
      [416, 488, 560, 632].forEach((rx) => {
        ctx.beginPath();
        ctx.moveTo(rx, 184);
        ctx.lineTo(rx, 230);
        ctx.stroke();
      });

      // 야외 루프탑 스트링 알전구 가랜드
      ctx.strokeStyle = '#3B281B';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(410, 48);
      ctx.quadraticCurveTo(525, 86, 634, 54);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(634, 52);
      ctx.lineTo(634, 186);
      ctx.stroke();
      for (let b = 1; b <= 7; b++) {
        const t = b / 8;
        const bx = (1 - t) * (1 - t) * 410 + 2 * (1 - t) * t * 525 + t * t * 634;
        const by = (1 - t) * (1 - t) * 48 + 2 * (1 - t) * t * 86 + t * t * 54 + 3;
        const glow = 0.55 + 0.4 * Math.sin(ts * 0.004 + b);
        const rad = ctx.createRadialGradient(bx, by, 1, bx, by, 14);
        rad.addColorStop(0, `rgba(255, 242, 168, ${glow.toFixed(2)})`);
        rad.addColorStop(1, 'rgba(255, 214, 90, 0)');
        ctx.fillStyle = rad;
        ctx.beginPath();
        ctx.arc(bx, by, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFF9DB';
        ctx.beginPath();
        ctx.arc(bx, by, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // 실내 천장 펜던트 조명 2개
      [196, 332].forEach((px, idx) => {
        ctx.strokeStyle = '#2B2E36';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(px, 42);
        ctx.lineTo(px, 68);
        ctx.stroke();
        ctx.fillStyle = '#FFE066';
        ctx.strokeStyle = OUTLINE;
        ctx.beginPath();
        ctx.arc(px, 72, 7, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        const pGlow = ctx.createRadialGradient(px, 78, 2, px, 88, 42);
        pGlow.addColorStop(0, `rgba(255, 236, 156, ${(0.32 + 0.08 * Math.sin(ts * 0.003 + idx)).toFixed(2)})`);
        pGlow.addColorStop(1, 'rgba(255, 214, 102, 0)');
        ctx.fillStyle = pGlow;
        ctx.beginPath();
        ctx.arc(px, 88, 42, 0, Math.PI * 2);
        ctx.fill();
      });

      // 4) 5개 2층 전용 꾸미기·설비 슬롯 렌더링 (Lv.0 빈 슬롯 핀 -> Lv.1~3 진화!)
      this.hitZones = [];
      const sorted = [...SECOND_FLOOR_STATIONS].sort((a, b) => a.drawOrder - b.drawOrder);
      sorted.forEach((st) => {
        const lv = levels[st.id] || 0;
        this.hitZones.push({
          id: st.id,
          x: st.x,
          y: st.y - (lv === 0 ? 18 : 24),
          r: st.hitR,
          lv
        });
        if (lv === 0) {
          this.drawEmptySlotPin(ctx, st, ts);
        } else {
          this.drawSecondFloorZone(ctx, st, lv, ts);
        }
      });

      // 5) 👑 2층 루프탑 15레벨 마스터 완공 시 테라스 황금 별빛 축하 연출
      if (sf && sf.isMaster) {
        for (let k = 0; k < 6; k++) {
          const ph = ((ts * 0.001 + k * 0.17) % 1);
          const sx = 430 + k * 38;
          const sy = 186 - ph * 18;
          const sz = 4.2 * Math.sin(ph * Math.PI);
          if (sz > 0.6) {
            ctx.fillStyle = '#FFE066';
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
        }
      }

      // 6) 하트·골드·연기 파티클 + 말풍선 오버레이
      this.drawFloatEffects(ctx);
      if (!this.inspectBubble && this.baristaSpeech) {
        const bob = Math.sin(ts * 0.004) * 1.6;
        const bx = 312;
        const by = 118 + bob;
        ctx.save();
        ctx.font = '800 9.5px "Noto Sans KR", sans-serif';
        const tw = ctx.measureText(this.baristaSpeech).width + 16;
        drawRoundRect(ctx, bx - tw / 2, by - 10.5, tw, 21, 10.5);
        ctx.fillStyle = 'rgba(255, 252, 242, 0.95)';
        ctx.fill();
        ctx.strokeStyle = '#6c492d';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#3c2414';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this.baristaSpeech, bx, by + 0.5);
        ctx.restore();
      }
      if (this.inspectBubble) {
        this.drawInspectBubble(ctx, this.inspectBubble);
      }
    },

    drawSecondFloorZone(ctx, st, lv, ts) {
      const OUTLINE = '#4A3123';
      let popX = 1;
      let popY = 1;
      const pop = this.popAnims[st.id];
      if (pop) {
        const bounce = 1 + Math.sin(pop.t * Math.PI * 2.5) * (1 - pop.t) * 0.32;
        popX = bounce;
        popY = 2 - bounce * 0.92;
      }

      ctx.save();
      ctx.translate(st.x, st.y);
      ctx.scale(popX, popY);

      if (st.id === 'panorama_bar') {
        // 🪟 마이산 파노라마 폴딩도어 & 통창 바 테이블
        drawRoundRect(ctx, -76, -16, 152, 12, 5);
        ctx.fillStyle = lv >= 3 ? '#F5B82E' : '#C98A4B';
        ctx.fill();
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        if (lv >= 3) {
          // 황금빛 스카이 바 하단 간접 LED 광택
          ctx.fillStyle = 'rgba(255, 224, 102, 0.42)';
          ctx.fillRect(-72, -4, 144, 7);
        }

        // 바 스툴 2~3개
        const stools = lv === 1 ? [-36, 36] : [-48, 0, 48];
        stools.forEach((sx) => {
          ctx.strokeStyle = '#33363E';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(sx, 2);
          ctx.lineTo(sx, 24);
          ctx.moveTo(sx - 6, 24);
          ctx.lineTo(sx + 6, 24);
          ctx.stroke();
          drawRoundRect(ctx, sx - 10, -4, 20, 7, 3.5);
          ctx.fillStyle = lv >= 3 ? '#FFE066' : '#8C5830';
          ctx.fill();
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        });

        // 창가 바 커피잔 & 미니 꽃병
        [-24, 22].forEach((cx) => {
          ctx.fillStyle = '#FFFDF7';
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.roundRect(cx - 4, -25, 8, 9, 2);
          ctx.fill();
          ctx.stroke();
        });

        // Lv.2+ 마이산 감상 창가 손님
        if (lv >= 2) {
          const bob = Math.sin(ts * 0.0036) * 1.2;
          ctx.fillStyle = '#74C0FC';
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(-9, -24 + bob, 18, 19, 6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FFE2C8';
          ctx.beginPath();
          ctx.arc(0, -33 + bob, 8.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#4A3222';
          ctx.beginPath();
          ctx.arc(0, -35 + bob, 8.8, Math.PI, Math.PI * 2);
          ctx.fill();
        }
      } else if (st.id === 'brunch_sofa') {
        // 🛋️ 브루레이어스 2층 브런치 소파 & 플랜테리어 존
        ctx.fillStyle = 'rgba(64, 40, 20, 0.18)';
        ctx.beginPath();
        ctx.ellipse(0, 6, 58, 13, 0, 0, Math.PI * 2);
        ctx.fill();

        if (lv >= 2) {
          // 감성 패브릭/벨벳 라운지 소파
          drawRoundRect(ctx, -52, -32, 104, 28, 10);
          ctx.fillStyle = lv >= 3 ? '#D8F3DC' : '#FFF3D6';
          ctx.fill();
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.8;
          ctx.stroke();
          // 쿠션 2개
          [-26, 26].forEach((cx) => {
            drawRoundRect(ctx, cx - 10, -26, 20, 14, 5);
            ctx.fillStyle = lv >= 3 ? '#FFD43B' : '#FFC9C9';
            ctx.fill();
            ctx.stroke();
          });
        }

        // 원목 브런치 테이블 & 크루아상 플레이트
        drawRoundRect(ctx, -28, -12, 56, 12, 6);
        ctx.fillStyle = '#C98A4B';
        ctx.fill();
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = '#FFFDF7';
        ctx.beginPath();
        ctx.ellipse(0, -13, 12, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#E59A3E';
        ctx.beginPath();
        ctx.arc(0, -14, 4.2, 0, Math.PI * 2);
        ctx.fill();

        // Lv.3 온실 플랜테리어 화분 좌우 배치
        if (lv >= 2) {
          const plantXs = lv >= 3 ? [-60, 60] : [-58];
          plantXs.forEach((px) => {
            ctx.fillStyle = '#C97A40';
            ctx.strokeStyle = OUTLINE;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.roundRect(px - 8, -14, 16, 16, 3);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#2F9E44';
            ctx.beginPath();
            ctx.arc(px, -24, 11, 0, Math.PI * 2);
            ctx.arc(px - 7, -19, 7, 0, Math.PI * 2);
            ctx.arc(px + 7, -19, 7, 0, Math.PI * 2);
            ctx.fill();
          });
        }
      } else if (st.id === 'siphon_lab') {
        // ⚗️ 스페셜티 사이폰 & 콜드브루 타워 연구대
        // 스페셜티 바리스타 스태프
        const bBob = Math.sin(ts * 0.004) * 1.2;
        ctx.fillStyle = '#3B2820';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-28, -50 + bBob, 20, 24, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFE2C8';
        ctx.beginPath();
        ctx.arc(-18, -60 + bBob, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 연구대 우드&브라스 바 카운터
        drawRoundRect(ctx, -46, -28, 92, 30, 7);
        ctx.fillStyle = lv >= 3 ? '#3A2B22' : '#7A4E2D';
        ctx.fill();
        ctx.strokeStyle = lv >= 3 ? '#FFD43B' : OUTLINE;
        ctx.lineWidth = 2;
        ctx.stroke();

        if (lv === 1) {
          // 핸드드립 스탠드 & 동포트
          ctx.strokeStyle = '#C98A4B';
          ctx.lineWidth = 2.2;
          ctx.strokeRect(-14, -46, 28, 18);
          ctx.fillStyle = '#FFFDF7';
          ctx.beginPath();
          ctx.arc(0, -40, 5, 0, Math.PI * 2);
          ctx.fill();
        } else if (lv === 2) {
          // 더치 워터드립 유리 타워 2기
          [-16, 16].forEach((tx, idx) => {
            ctx.strokeStyle = '#5C3D24';
            ctx.lineWidth = 2.2;
            ctx.strokeRect(tx - 8, -64, 16, 36);
            ctx.fillStyle = 'rgba(165, 224, 245, 0.78)';
            ctx.fillRect(tx - 5, -60, 10, 11);
            ctx.fillStyle = '#6B3E24';
            ctx.fillRect(tx - 5, -39, 10, 9);
            const dropY = -48 + (((ts * 0.015 + idx * 5) % 9));
            ctx.beginPath();
            ctx.arc(tx, dropY, 1.8, 0, Math.PI * 2);
            ctx.fill();
          });
        } else {
          // Lv.3 골드 사이폰 브루잉 3구 연구 바 + 알코올 램프 불꽃!
          [-22, 0, 22].forEach((sx, idx) => {
            ctx.strokeStyle = '#F5B82E';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(sx, -28);
            ctx.lineTo(sx, -58);
            ctx.stroke();
            // 하단 알코올 램프 불꽃
            const fl = 0.7 + 0.3 * Math.sin(ts * 0.014 + idx * 2);
            ctx.fillStyle = `rgba(255, 146, 43, ${fl.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(sx, -32, 3.6, 0, Math.PI * 2);
            ctx.fill();
            // 상·하 유리 볼
            ctx.fillStyle = 'rgba(255, 245, 220, 0.85)';
            ctx.strokeStyle = '#D99B16';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(sx, -41, 5.5, 0, Math.PI * 2);
            ctx.arc(sx, -53, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#7A3E18';
            ctx.beginPath();
            ctx.arc(sx, -52, 4, 0, Math.PI);
            ctx.fill();
          });
          this.drawSteamPuffs(ctx, 0, -64, ts, 3, 'rgba(255, 248, 225, 0.82)');
        }
      } else if (st.id === 'rooftop_firepit') {
        // 🔥 루프탑 테라스 불멍 파이어핏 & 파라솔 좌석
        ctx.fillStyle = 'rgba(54, 30, 12, 0.24)';
        ctx.beginPath();
        ctx.ellipse(0, 6, 62, 13, 0, 0, Math.PI * 2);
        ctx.fill();

        // 좌·우 우드 캠핑 체어
        [-42, 42].forEach((cx) => {
          drawRoundRect(ctx, cx - 13, -24, 26, 22, 6);
          ctx.fillStyle = '#FFF5DC';
          ctx.fill();
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        });

        // Lv.2+ 화이트 대형 루프탑 파라솔 + 루프탑 손님
        if (lv >= 2) {
          ctx.strokeStyle = '#4A3123';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(28, -4);
          ctx.lineTo(28, -68);
          ctx.stroke();

          ctx.fillStyle = '#FFFDF7';
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(28, -78);
          ctx.quadraticCurveTo(72, -68, 74, -52);
          ctx.quadraticCurveTo(28, -46, -18, -52);
          ctx.quadraticCurveTo(-16, -68, 28, -78);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // 루프탑 힐링 손님
          const gBob = Math.sin(ts * 0.0035 + 1) * 1.2;
          ctx.fillStyle = '#FFA94D';
          ctx.beginPath();
          ctx.roundRect(-49, -30 + gBob, 15, 16, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FFE2C8';
          ctx.beginPath();
          ctx.arc(-41.5, -38 + gBob, 7.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Lv.3 감성 불멍 파이어핏 화로 & 일렁이는 모닥불 불꽃!
        if (lv >= 3) {
          const fireGlow = ctx.createRadialGradient(0, -14, 3, 0, -14, 42);
          fireGlow.addColorStop(0, 'rgba(255, 168, 52, 0.55)');
          fireGlow.addColorStop(1, 'rgba(255, 120, 20, 0)');
          ctx.fillStyle = fireGlow;
          ctx.beginPath();
          ctx.arc(0, -14, 42, 0, Math.PI * 2);
          ctx.fill();

          drawRoundRect(ctx, -20, -10, 40, 14, 7);
          ctx.fillStyle = '#343741';
          ctx.fill();
          ctx.strokeStyle = '#FFD43B';
          ctx.lineWidth = 1.6;
          ctx.stroke();

          const fH = 15 + Math.sin(ts * 0.016) * 3.5;
          ctx.fillStyle = '#FF6B35';
          ctx.beginPath();
          ctx.moveTo(-11, -9);
          ctx.quadraticCurveTo(0, -9 - fH * 1.3, 11, -9);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#FFD43B';
          ctx.beginPath();
          ctx.moveTo(-6, -9);
          ctx.quadraticCurveTo(0, -9 - fH * 0.85, 6, -9);
          ctx.closePath();
          ctx.fill();
        } else {
          // Lv.1~2 미니 우드 티테이블
          drawRoundRect(ctx, -16, -10, 32, 10, 4);
          ctx.fillStyle = '#C98A4B';
          ctx.fill();
          ctx.strokeStyle = OUTLINE;
          ctx.stroke();
        }
      } else if (st.id === 'tube_audio_neon') {
        // 🎶 빈티지 진공관 오디오 & 네온 포토존
        // 원목 오디오 콘솔 스탠드
        drawRoundRect(ctx, -34, -22, 68, 26, 6);
        ctx.fillStyle = '#6B4224';
        ctx.fill();
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // 북쉘프/혼 스피커
        [-22, 22].forEach((sx) => {
          drawRoundRect(ctx, sx - 8, -38, 16, 16, 3);
          ctx.fillStyle = '#2E3138';
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FFD43B';
          ctx.beginPath();
          ctx.arc(sx, -30, 4, 0, Math.PI * 2);
          ctx.fill();
        });

        if (lv >= 2) {
          // 회전하는 LP 턴테이블
          ctx.fillStyle = '#1E2026';
          ctx.beginPath();
          ctx.ellipse(0, -26, 11, 5.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FF6B6B';
          ctx.beginPath();
          ctx.arc(0, -26, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }

        if (lv >= 3) {
          // 진공관 앰프 주황 불빛 + 벽면 시그니처 네온 포토존 ('☕ COFFEE BREW')
          const nPulse = 0.75 + 0.25 * Math.sin(ts * 0.006);
          const nGlow = ctx.createRadialGradient(0, -74, 4, 0, -74, 52);
          nGlow.addColorStop(0, `rgba(255, 107, 181, ${(0.42 * nPulse).toFixed(2)})`);
          nGlow.addColorStop(1, 'rgba(255, 212, 59, 0)');
          ctx.fillStyle = nGlow;
          ctx.beginPath();
          ctx.arc(0, -74, 52, 0, Math.PI * 2);
          ctx.fill();

          drawRoundRect(ctx, -40, -88, 80, 26, 9);
          ctx.fillStyle = '#281E2D';
          ctx.fill();
          ctx.strokeStyle = '#FF75B5';
          ctx.lineWidth = 2.2;
          ctx.stroke();
          ctx.fillStyle = '#FFE066';
          ctx.font = '900 8.5px "Noto Sans KR", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('☕ BREW 2F ✨', 0, -75);
        }

        // 둥실 떠오르는 음표(♪/♫) 애니메이션
        const notePhase = (ts * 0.0008) % 1;
        ctx.save();
        ctx.globalAlpha = Math.sin(notePhase * Math.PI);
        ctx.fillStyle = lv >= 3 ? '#FF4D94' : '#7A3E18';
        ctx.font = '900 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(lv >= 2 ? '♫' : '♪', Math.sin(notePhase * 5) * 10, -44 - notePhase * 22);
        ctx.restore();
      }

      // 하단 레벨 캡슐 라벨 (👑Lv.3 마스터 강조)
      const pillTxt = lv >= 3 ? '👑Lv.3' : `Lv.${lv}`;
      ctx.font = '900 8.5px "Noto Sans KR", sans-serif';
      const tw = ctx.measureText(pillTxt).width + 10;
      drawRoundRect(ctx, -tw / 2, 7, tw, 13, 6.5);
      ctx.fillStyle = lv >= 3 ? '#ffd43b' : 'rgba(54, 32, 18, 0.86)';
      ctx.fill();
      ctx.strokeStyle = lv >= 3 ? '#8c4b00' : 'rgba(255, 240, 210, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = lv >= 3 ? '#361e0c' : '#fff5dc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pillTxt, 0, 13.6);

      ctx.restore();
    }
  };

  global.CBInterior = InteriorRoom;
})(window);
