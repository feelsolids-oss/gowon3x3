// ============================================================================
// js/interior.js — 아이러브커피 감성 손그림 수채화 2.5D 실내 로스팅·바 룸 엔진
// (외부 데크 화풍과 100% 통일된 일러스트 배경 + 5대 설비 자동 누끼 스프라이트 합성 + 실시간 애니메이션)
// ============================================================================

(function (global) {
  'use strict';

  const {
    INTERIOR_EQUIPMENT_MAP,
    FLOOR2_EQUIPMENT_MAP,
    SECOND_FLOOR_ITEM_MAP,
    TERRACE_DECOR_MAP
  } = global.CBConfig;
  const State = global.CBState;

  // 16:9 고해상도 논리 캔버스 (interior_room_base.jpg와 1:1 비율 매칭)
  const LOGICAL_W = 640;
  const LOGICAL_H = 360;

  // ==================== 2층 2.5D 아이소메트릭 투영 좌표계 (1층 interior_room_base.jpg 시점 100% 계승) ====================
  // u(0..10): 좌하단 방향 (실내 안쪽 -> 계단·브런치 홀)
  // v(0..10): 우하단 방향 (0..4.6 실내 스페셜티 라운지 | 4.6 폴딩도어 | 4.6..10 개방형 야외 루프탑 테라스)
  // z: 수직 높이 (+위쪽)
  const ISO_O = { x: 298, y: 86 };
  const ISO_U = { x: -25.8, y: 13.2 };
  const ISO_V = { x: 29.2, y: 13.2 };
  const FOLDING_V = 4.65;

  function isoPt(u, v, z = 0) {
    return {
      x: ISO_O.x + u * ISO_U.x + v * ISO_V.x,
      y: ISO_O.y + u * ISO_U.y + v * ISO_V.y - z
    };
  }

  // 2층 전용 10대 설비 아이소메트릭 스테이션 (1층 5종의 정확히 2배 규모 · 겹침 제로 검증 좌표)
  const FLOOR2_STATIONS = [
    { id: 'aging_cellar',        zoneLabel: '원두 셀러',       u: 0.25, v: 1.15, z: 28, hitR: 26 },
    { id: 'siphon_station',      zoneLabel: '사이폰 바',       u: 1.35, v: 2.55, z: 18, hitR: 26 },
    { id: 'coldbrew_tower',      zoneLabel: '콜드브루 타워',   u: 0.75, v: 4.05, z: 18, hitR: 26 },
    { id: 'baking_oven',         zoneLabel: '컨벡션 오븐',     u: 2.75, v: 0.45, z: 10, hitR: 26 },
    { id: 'pourover_robot',      zoneLabel: '푸어오버 로봇',   u: 3.55, v: 2.55, z: 18, hitR: 26 },
    { id: 'salad_prep_bar',      zoneLabel: '콜드 프렙 바',    u: 5.45, v: 0.55, z: 6,  hitR: 26 },
    { id: 'hongsam_ade_machine', zoneLabel: '홍삼·착즙기',     u: 5.65, v: 2.55, z: 18, hitR: 26 },
    { id: 'gelato_showcase',     zoneLabel: '젤라또 쇼케이스', u: 7.15, v: 3.85, z: 2,  hitR: 28 },
    { id: 'tube_hifi_system',    zoneLabel: '진공관 사운드',   u: 9.35, v: 2.95, z: 4,  hitR: 28 },
    { id: 'nitro_tap_bar',       zoneLabel: '나이트로 탭 바',  u: 1.55, v: 5.65, z: 4,  hitR: 28 }
  ].map((s) => {
    const p = isoPt(s.u, s.v, s.z);
    return { ...s, x: p.x, y: p.y, depth: s.u + s.v };
  });

  // 야외 테라스 감성 꾸미기 오브젝트 10종 아이소메트릭 배치 좌표 (v = 5.0 .. 9.6 루프탑 야외 존)
  const TERRACE_DECOR_SPOTS = [
    { id: 'gold_neon_arch',   u: 4.35, v: 5.05 },
    { id: 'maisan_telescope', u: 0.85, v: 7.55 },
    { id: 'season_tree_pot',  u: 0.85, v: 9.55 },
    { id: 'parasol_rattan',   u: 3.35, v: 6.95 },
    { id: 'golden_bureung',   u: 2.85, v: 9.25 },
    { id: 'pagoda_fountain',  u: 6.05, v: 5.95 },
    { id: 'ethanol_firepit',  u: 5.35, v: 8.35 },
    { id: 'cloud_sunbed',     u: 8.25, v: 6.25 },
    { id: 'egg_swing_chair',  u: 7.35, v: 9.15 },
    { id: 'wildflower_bed',   u: 9.55, v: 7.95 }
  ].map((d) => {
    const p = isoPt(d.u, d.v, 0);
    return { ...d, x: p.x, y: p.y, depth: d.u + d.v };
  });

  const SECOND_FLOOR_STATIONS = FLOOR2_STATIONS;

  const SECOND_FLOOR_LINES = [
    '계단 올라오니 마이산 쌍봉이 한눈에! 🏔️',
    '폴딩도어 너머 루프탑 바람이 상쾌해요 🌤️',
    '워터드립과 골드 사이폰 향기가 가득~ ☕',
    '갓 구운 크루아상과 수제 젤라또 어때요? 🥐',
    '불멍 보며 마시는 나이트로 콜드브루 🔥',
    '진공관 음악 흐르는 2층 테라스 맛집! 🎶'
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
      const map2F = FLOOR2_EQUIPMENT_MAP || SECOND_FLOOR_ITEM_MAP;
      const is2F = this.currentFloor === 2 && map2F && map2F[equipId];
      const st = is2F
        ? FLOOR2_STATIONS.find((s) => s.id === equipId)
        : EQUIP_STATIONS.find((s) => s.id === equipId);
      if (!st) return;
      const px = st.x;
      const py = is2F ? st.y - 22 : st.y - st.baseH * 0.42;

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

      const def = is2F ? map2F[equipId] : INTERIOR_EQUIPMENT_MAP[equipId];
      const spec = def && newLevel > 0 ? def.levels[newLevel - 1] : null;
      if (def && spec) {
        this.inspectBubble = {
          equipId,
          title: `Lv.${newLevel} ${spec.title}`,
          label: spec.label,
          x: px,
          y: Math.max(54, py - 34),
          untilTs: performance.now() + 3800
        };
      }
    },

    // 야외 테라스 테마·감성 소품 구매/배치 시 축하 반짝임 연출
    triggerDecorPop(targetId, customTitle, customLabel) {
      this.popAnims[targetId] = { t: 0 };
      const spot = TERRACE_DECOR_SPOTS.find((d) => d.id === targetId);
      const px = spot ? spot.x : 445;
      const py = spot ? spot.y - 20 : 235;

      for (let i = 0; i < 20; i++) {
        const ang = (Math.PI * 2 * i) / 20 + (Math.random() - 0.5) * 0.25;
        const spd = 32 + Math.random() * 52;
        this.floatEffects.push({
          x: px + (Math.random() - 0.5) * 22,
          y: py + (Math.random() - 0.5) * 14,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 28,
          life: 0,
          maxLife: 0.85 + Math.random() * 0.4,
          kind: i % 4 === 0 ? 'heart' : 'sparkle',
          color: i % 2 === 0 ? '#ffd43b' : '#ff85a1',
          size: 5 + Math.random() * 3.5
        });
      }

      if (customTitle) {
        this.inspectBubble = {
          equipId: targetId,
          title: customTitle,
          label: customLabel || '영구 분위기 적용 완료!',
          x: px,
          y: Math.max(54, py - 32),
          untilTs: performance.now() + 3600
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

      if (best.kind === 'decor' && TERRACE_DECOR_MAP && TERRACE_DECOR_MAP[best.id]) {
        const dDef = TERRACE_DECOR_MAP[best.id];
        this.inspectBubble = {
          equipId: best.id,
          title: `${dDef.icon} ${dDef.shortName || dDef.name}`,
          label: `영구 분위기 +${dDef.vibe}✨`,
          x: best.x,
          y: Math.max(54, best.y - 30),
          untilTs: performance.now() + 3400
        };
        if (this.callbacks.onDecorTap) {
          this.callbacks.onDecorTap(best.id, dDef);
        }
        return;
      }

      const map2F = FLOOR2_EQUIPMENT_MAP || SECOND_FLOOR_ITEM_MAP;
      const def =
        this.currentFloor === 2 && map2F && map2F[best.id]
          ? map2F[best.id]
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
      const sf = State.getSecondFloorBuffs ? State.getSecondFloorBuffs() : { levels: {}, totalLevel: 0, decorOwnedCount: 0 };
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
          if ((sf.totalLevel || 0) === 0 && (sf.decorOwnedCount || 0) === 0) {
            this.baristaSpeech = '2층 설비와 루프탑 테라스를 꾸며봐요! 🌤️';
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
      const activeTotalLv = is2F ? (sf.totalLevel || 0) * 0.6 + (sf.decorOwnedCount || 0) * 1.5 : ib.totalLevel;
      const interval = Math.max(1.05, 2.6 - activeTotalLv * 0.045);
      if (this.guestTickAccum >= interval) {
        this.guestTickAccum = 0;
        const anchors2F = [
          isoPt(7.6, 2.1, 28),
          isoPt(3.5, 7.0, 32),
          isoPt(5.1, 8.5, 28),
          isoPt(7.4, 8.8, 34)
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

    // ==================== 2층 루프탑 & 야외 테라스 2.5D 아이소메트릭 렌더러 (1층 화풍 100% 계승) ====================
    fillIsoPoly(ctx, pts, fillStyle, strokeStyle = '#4A3123', lineWidth = 1.4) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.closePath();
      if (fillStyle) {
        ctx.fillStyle = fillStyle;
        ctx.fill();
      }
      if (strokeStyle && lineWidth > 0) {
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    },

    drawIsoPrism(ctx, u0, v0, u1, v1, z0, z1, topCol, leftCol, rightCol, strokeCol = '#4A3123', lw = 1.35) {
      const t00 = isoPt(u0, v0, z1);
      const t10 = isoPt(u1, v0, z1);
      const t11 = isoPt(u1, v1, z1);
      const t01 = isoPt(u0, v1, z1);
      const b10 = isoPt(u1, v0, z0);
      const b11 = isoPt(u1, v1, z0);
      const b01 = isoPt(u0, v1, z0);

      // 좌하단 면 (u = u1 면)
      this.fillIsoPoly(ctx, [t10, t11, b11, b10], leftCol, strokeCol, lw);
      // 우하단 면 (v = v1 면)
      this.fillIsoPoly(ctx, [t01, t11, b11, b01], rightCol, strokeCol, lw);
      // 상판 (z = z1 면)
      this.fillIsoPoly(ctx, [t00, t01, t11, t10], topCol, strokeCol, lw);
    },

    // 1층 interior_room_base.jpg와 동일한 손그림 수채화 아기자기 바리스타·손님 캐릭터
    drawChibiChar(ctx, x, y, opts = {}) {
      const {
        shirt = '#FFF5E4',
        apron = null,
        hair = '#4A3222',
        hairStyle = 'round',
        facingRight = true,
        hasCup = false,
        bob = 0,
        scale = 1
      } = opts;
      const OUTLINE = '#4A3123';
      const dir = facingRight ? 1 : -1;

      ctx.save();
      ctx.translate(x, y + bob);
      ctx.scale(scale, scale);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // 발밑 그림자
      ctx.fillStyle = 'rgba(54, 32, 16, 0.2)';
      ctx.beginPath();
      ctx.ellipse(0, 2, 10, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // 상체
      drawRoundRect(ctx, -8.5, -18, 17, 17, 6.5);
      ctx.fillStyle = shirt;
      ctx.fill();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.45;
      ctx.stroke();

      // 바리스타 에이프런 (1층 바리스타 시그니처 브라운 앞치마)
      if (apron) {
        drawRoundRect(ctx, -6.2, -14.5, 12.4, 13, 4);
        ctx.fillStyle = apron;
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFE066';
        ctx.fillRect(-3.5, -11, 5, 2.2);
      }

      // 둥근 얼굴
      ctx.fillStyle = '#FFE4CC';
      ctx.beginPath();
      ctx.arc(0, -26.5, 8.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 헤어스타일
      ctx.fillStyle = hair;
      if (hairStyle === 'bun') {
        ctx.beginPath();
        ctx.arc(-dir * 5.5, -35, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, -28.4, 8.9, Math.PI * 0.92, Math.PI * 2.08);
      ctx.quadraticCurveTo(8.5, -24, 7.6, -22);
      ctx.quadraticCurveTo(0, -27.5, -7.6, -22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 볼터치 + 눈 + 미소
      ctx.fillStyle = 'rgba(255, 135, 135, 0.55)';
      ctx.beginPath();
      ctx.arc(-4.2 + dir * 1.1, -24.6, 1.9, 0, Math.PI * 2);
      ctx.arc(4.2 + dir * 1.1, -24.6, 1.9, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#362115';
      ctx.beginPath();
      ctx.arc(-2.4 + dir * 1.1, -26.2, 1.05, 0, Math.PI * 2);
      ctx.arc(2.8 + dir * 1.1, -26.2, 1.05, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#5C3824';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.arc(0.3 + dir * 1.1, -24.3, 1.9, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();

      // 손에 든 따뜻한 커피잔
      if (hasCup) {
        const cx = dir * 8.2;
        const cy = -11.5;
        drawRoundRect(ctx, cx - 3.2, cy - 4, 6.4, 7, 2);
        ctx.fillStyle = '#FFFDF7';
        ctx.fill();
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#7A4421';
        ctx.fillRect(cx - 2.1, cy - 2.8, 4.2, 1.8);
      }

      ctx.restore();
    },

    renderSecondFloor(ctx, ts, wv, sf) {
      const OUTLINE = '#4A3123';
      const isNight = Boolean(wv && wv.timePhase === 'night');
      const isSunset = Boolean(wv && wv.timePhase === 'sunset');
      const isRain = Boolean(wv && wv.weather === 'RAIN');
      const isSnow = Boolean(wv && wv.weather === 'SNOW');
      const levels = (sf && sf.levels) || {};
      const placedDecors = (sf && sf.placedDecors) || {};
      const activeFloor = (sf && sf.activeFloor) || 'wood_basic';
      const activeRailing = (sf && sf.activeRailing) || 'iron_basic';

      // 1) 파노라마 하늘 & 진안 마이산 암마이봉·수마이봉·돌탑 + 실시간 날씨 배경
      this.draw2FSkyAndMaisan(ctx, ts, { isNight, isSunset, isRain, isSnow });

      // 2) 2.5D 아이소메트릭 2층 바닥(실내 헤링본 + 계단실 | 야외 테라스 테마 스킨) & 벽면·통창
      this.draw2FRoomStructure(ctx, ts, {
        isNight,
        isSunset,
        isRain,
        isSnow,
        activeFloor,
        activeRailing,
        isMaster: Boolean(sf && sf.isMaster)
      });

      // 3) 2층 실내 L자 스페셜티 카운터 바 & 기본 브런치 홀 손님·바리스타
      this.draw2FIndoorCountersAndCast(ctx, ts);

      // 4) 깊이 정렬(u + v Painter's Algorithm)로 폴딩도어·10대 설비·10종 테라스 오브젝트 입체 렌더링
      this.hitZones = [];
      const renderQueue = [];

      // 폴딩도어 (v = FOLDING_V 경계 프레임)
      renderQueue.push({
        depth: FOLDING_V + 4.8,
        draw: () => this.draw2FFoldingDoors(ctx, ts, isNight)
      });

      // 2층 전용 10대 설비 스테이션
      FLOOR2_STATIONS.forEach((st) => {
        const lv = levels[st.id] || 0;
        renderQueue.push({
          depth: st.depth + (st.z > 10 ? 0.35 : 0),
          draw: () => {
            this.hitZones.push({
              kind: 'equip',
              id: st.id,
              x: st.x,
              y: st.y - (lv === 0 ? 14 : 18),
              r: st.hitR,
              lv
            });
            if (lv === 0) {
              this.drawEmptySlotPin2F(ctx, st, ts);
            } else {
              this.drawFloor2Equipment(ctx, st, lv, ts);
            }
          }
        });
      });

      // 야외 테라스 감성 꾸미기 오브젝트 10종 (구매 & [배치 중 ON] 상태일 때 렌더링)
      TERRACE_DECOR_SPOTS.forEach((spot) => {
        if (!placedDecors[spot.id]) return;
        renderQueue.push({
          depth: spot.depth + 0.15,
          draw: () => {
            this.hitZones.push({
              kind: 'decor',
              id: spot.id,
              x: spot.x,
              y: spot.y - 18,
              r: 28,
              lv: 1
            });
            this.drawTerraceDecorObject(ctx, spot, ts, isNight);
          }
        });
      });

      renderQueue.sort((a, b) => a.depth - b.depth);
      renderQueue.forEach((item) => item.draw());

      // 5) 테라스 우하단 전면 안전 난간 & 상단 가랜드 조명 (전경 레이어)
      this.draw2FFrontTerraceRailingAndLights(ctx, ts, activeRailing, isNight);

      // 6) 시간대 색감 틴트 & 마스터 별빛 + 하트·골드 파티클 + 말풍선
      if (isNight) {
        ctx.fillStyle = 'rgba(18, 26, 58, 0.10)';
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      } else if (isSunset) {
        ctx.fillStyle = 'rgba(255, 196, 128, 0.08)';
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      }

      if (sf && (sf.isEquipMaster || sf.isDecorMaster)) {
        for (let k = 0; k < 7; k++) {
          const ph = ((ts * 0.00095 + k * 0.15) % 1);
          const sx = 360 + k * 38;
          const sy = 148 - ph * 22 + (k % 2) * 18;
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

      this.drawFloatEffects(ctx);
      if (!this.inspectBubble && this.baristaSpeech) {
        const bob = Math.sin(ts * 0.004) * 1.5;
        const bAnchor = isoPt(2.6, 2.0, 48);
        const bx = bAnchor.x;
        const by = Math.max(48, bAnchor.y + bob);
        ctx.save();
        ctx.font = '800 9.5px "Noto Sans KR", sans-serif';
        const tw = ctx.measureText(this.baristaSpeech).width + 16;
        drawRoundRect(ctx, bx - tw / 2, by - 10.5, tw, 21, 10.5);
        ctx.fillStyle = 'rgba(255, 252, 242, 0.95)';
        ctx.fill();
        ctx.strokeStyle = OUTLINE;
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

    draw2FSkyAndMaisan(ctx, ts, env) {
      const { isNight, isSunset, isRain, isSnow } = env;
      const skyGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      if (isNight) {
        skyGrad.addColorStop(0, '#182349');
        skyGrad.addColorStop(0.46, '#2C3C70');
        skyGrad.addColorStop(0.75, '#4A5785');
        skyGrad.addColorStop(1, '#2D3C38');
      } else if (isRain) {
        skyGrad.addColorStop(0, '#587086');
        skyGrad.addColorStop(0.5, '#8299AD');
        skyGrad.addColorStop(0.8, '#B7C8D4');
        skyGrad.addColorStop(1, '#58725E');
      } else if (isSnow) {
        skyGrad.addColorStop(0, '#8EB4D8');
        skyGrad.addColorStop(0.5, '#C4DCF0');
        skyGrad.addColorStop(0.8, '#F0F7FF');
        skyGrad.addColorStop(1, '#DCE8EE');
      } else if (isSunset) {
        // 1층 interior_room_base.jpg의 파스텔 보라·피치 노을 톤과 완벽 호응!
        skyGrad.addColorStop(0, '#6B7DAA');
        skyGrad.addColorStop(0.38, '#C896A8');
        skyGrad.addColorStop(0.68, '#F6C19E');
        skyGrad.addColorStop(1, '#79966E');
      } else {
        skyGrad.addColorStop(0, '#6DBAF0');
        skyGrad.addColorStop(0.48, '#B3E0FC');
        skyGrad.addColorStop(0.76, '#FFF5DC');
        skyGrad.addColorStop(1, '#7EA46E');
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // 별빛 & 초승달 / 따스한 해님과 구름
      if (isNight || isSunset) {
        const starCount = isNight ? 28 : 12;
        for (let i = 0; i < starCount; i++) {
          const sx = (i * 53 + 24) % 620 + 10;
          const sy = 10 + ((i * 29) % (isNight ? 115 : 58));
          const tw = (0.4 + 0.6 * Math.sin(ts * 0.003 + i * 1.3)) * (isNight ? 1 : 0.65);
          ctx.fillStyle = `rgba(255, 250, 220, ${tw.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, i % 3 === 0 ? 1.9 : 1.2, 0, Math.PI * 2);
          ctx.fill();
        }
        if (isNight) {
          ctx.fillStyle = '#FFF3B0';
          ctx.beginPath();
          ctx.arc(582, 42, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#202E5C';
          ctx.beginPath();
          ctx.arc(588, 38, 12, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (!isNight && !isRain) {
        const sunX = 566;
        const sunY = isSunset ? 82 : 46;
        const sRad = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 48);
        sRad.addColorStop(0, isSunset ? 'rgba(255, 224, 150, 0.92)' : 'rgba(255, 250, 200, 0.95)');
        sRad.addColorStop(1, 'rgba(255, 220, 140, 0)');
        ctx.fillStyle = sRad;
        ctx.beginPath();
        ctx.arc(sunX, sunY, 48, 0, Math.PI * 2);
        ctx.fill();
      }

      // 원경 진안고원 산맥 능선
      ctx.fillStyle = isNight ? '#2B3B58' : isRain ? '#667D89' : isSnow ? '#9CB6C9' : '#7D9B8C';
      ctx.beginPath();
      ctx.moveTo(0, 195);
      ctx.quadraticCurveTo(95, 132, 210, 162);
      ctx.quadraticCurveTo(340, 118, 455, 148);
      ctx.quadraticCurveTo(555, 108, 640, 145);
      ctx.lineTo(640, 360);
      ctx.lineTo(0, 360);
      ctx.closePath();
      ctx.fill();

      // 진안 마이산 암마이봉(좌) · 수마이봉(우) 실루엣 (야외 루프탑 너머 우상단 파노라마 조망!)
      const drawMaisanEar = (px, baseY, pw, ph) => {
        ctx.save();
        ctx.fillStyle = isNight ? '#344766' : isRain ? '#586F78' : isSnow ? '#8CA8BC' : '#668878';
        ctx.strokeStyle = isNight ? '#1D283D' : '#43584E';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px - pw * 0.54, baseY);
        ctx.quadraticCurveTo(px - pw * 0.36, baseY - ph * 0.92, px - 3, baseY - ph);
        ctx.quadraticCurveTo(px + pw * 0.35, baseY - ph * 0.92, px + pw * 0.52, baseY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 입체 음영
        ctx.fillStyle = isNight ? 'rgba(14, 22, 40, 0.36)' : 'rgba(42, 62, 52, 0.22)';
        ctx.beginPath();
        ctx.moveTo(px - 2, baseY - ph);
        ctx.quadraticCurveTo(px + pw * 0.34, baseY - ph * 0.9, px + pw * 0.5, baseY);
        ctx.lineTo(px + 4, baseY);
        ctx.closePath();
        ctx.fill();

        if (isSnow) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
          ctx.beginPath();
          ctx.moveTo(px - pw * 0.25, baseY - ph * 0.68);
          ctx.quadraticCurveTo(px - 2, baseY - ph - 2, px + pw * 0.23, baseY - ph * 0.66);
          ctx.quadraticCurveTo(px, baseY - ph * 0.56, px - pw * 0.25, baseY - ph * 0.68);
          ctx.fill();
        }
        ctx.restore();
      };
      drawMaisanEar(472, 162, 78, 102);
      drawMaisanEar(538, 164, 72, 92);

      // 좌측 통창 너머 아련한 봉우리 & 마이산 돌탑 실루엣 (1층 일러스트 좌측 뷰 계승)
      drawMaisanEar(126, 168, 66, 82);
      const drawDistantPagoda = (gx, gy, sc) => {
        ctx.save();
        ctx.translate(gx, gy);
        ctx.scale(sc, sc);
        ctx.fillStyle = isNight ? '#5C6478' : '#B8ACA0';
        ctx.strokeStyle = '#4A3F37';
        ctx.lineWidth = 1.2;
        for (let tier = 0; tier < 5; tier++) {
          const w = 22 - tier * 3.4;
          const y = -tier * 6.5;
          drawRoundRect(ctx, -w / 2, y - 6, w, 6.2, 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(-2, -32);
        ctx.lineTo(0, -40);
        ctx.lineTo(2, -32);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      };
      drawDistantPagoda(84, 174, 0.78);
      drawDistantPagoda(506, 162, 0.72);

      // 주변 고원 숲 언덕 & 잔디 경사면 (1층 우하단 초록 언덕 감성 계승)
      ctx.fillStyle = isNight ? '#263A34' : isSnow ? '#D5E4EC' : '#6E9163';
      ctx.beginPath();
      ctx.moveTo(0, 198);
      ctx.quadraticCurveTo(160, 168, 320, 186);
      ctx.quadraticCurveTo(490, 156, 640, 182);
      ctx.lineTo(640, 360);
      ctx.lineTo(0, 360);
      ctx.closePath();
      ctx.fill();

      // 실시간 비 / 함박눈 파티클 (배경 하늘 & 루프탑 바깥)
      if (isRain) {
        ctx.strokeStyle = 'rgba(215, 238, 255, 0.62)';
        ctx.lineWidth = 1.25;
        for (let i = 0; i < 32; i++) {
          const rx = ((i * 41 + ts * 0.14) % 630) + 5;
          const ry = ((i * 53 + ts * 0.38) % 240) + 4;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 5, ry + 12);
          ctx.stroke();
        }
      } else if (isSnow) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        for (let i = 0; i < 30; i++) {
          const sx = ((i * 43 + Math.sin(ts * 0.0016 + i) * 14) % 630) + 5;
          const sy = ((i * 49 + ts * 0.055) % 245) + 4;
          ctx.beginPath();
          ctx.arc(sx, sy, (i % 3) + 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },

    draw2FRoomStructure(ctx, ts, opts) {
      const OUTLINE = '#4A3123';
      const { isNight, activeFloor, activeRailing } = opts;

      // A. 2층 전체 컨테이너·데크 하단 슬래브 두께 (옐로우&블랙 컨테이너 철골 프레임)
      const c00 = isoPt(0, 0, 0);
      const c10 = isoPt(10, 0, 0);
      const c11 = isoPt(10, 10, 0);
      const c01 = isoPt(0, 10, 0);
      const b10 = isoPt(10, 0, -11);
      const b11 = isoPt(10, 10, -11);
      const b01 = isoPt(0, 10, -11);

      this.fillIsoPoly(ctx, [c10, c11, b11, b10], '#343842', OUTLINE, 1.8);
      this.fillIsoPoly(ctx, [c01, c11, b11, b01], '#272A32', OUTLINE, 1.8);
      // 시그니처 옐로우 컨테이너 포인트 라인
      const y10 = isoPt(10, 0, -4.5);
      const y11 = isoPt(10, 10, -4.5);
      const y01 = isoPt(0, 10, -4.5);
      ctx.strokeStyle = '#FFD23F';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(y10.x, y10.y);
      ctx.lineTo(y11.x, y11.y);
      ctx.lineTo(y01.x, y01.y);
      ctx.stroke();

      // B. 좌~중앙 안쪽: 2층 실내 스페셜티 & 브런치 라운지 바닥 (v = 0 .. FOLDING_V, 1층과 동일한 헤링본 원목 마루!)
      const in00 = isoPt(0, 0, 0);
      const in10 = isoPt(10, 0, 0);
      const in1F = isoPt(10, FOLDING_V, 0);
      const in0F = isoPt(0, FOLDING_V, 0);
      const inGrad = ctx.createLinearGradient(in00.x, in00.y, in1F.x, in1F.y);
      inGrad.addColorStop(0, '#DFAB76');
      inGrad.addColorStop(0.55, '#CE955E');
      inGrad.addColorStop(1, '#BC824C');
      this.fillIsoPoly(ctx, [in00, in0F, in1F, in10], inGrad, OUTLINE, 1.6);

      // 실내 헤링본 우드 결 디테일
      ctx.save();
      ctx.strokeStyle = 'rgba(92, 54, 26, 0.24)';
      ctx.lineWidth = 1;
      for (let u = 1; u <= 9; u++) {
        const pA = isoPt(u, 0, 0);
        const pB = isoPt(u, FOLDING_V, 0);
        ctx.beginPath();
        ctx.moveTo(pA.x, pA.y);
        ctx.lineTo(pB.x, pB.y);
        ctx.stroke();
      }
      for (let v = 0.8; v < FOLDING_V; v += 0.95) {
        for (let u = 0; u < 10; u++) {
          const m1 = isoPt(u, v, 0);
          const m2 = isoPt(u + 0.5, v + ((u % 2 === 0) ? 0.35 : -0.35), 0);
          const m3 = isoPt(u + 1, v, 0);
          ctx.beginPath();
          ctx.moveTo(m1.x, m1.y);
          ctx.lineTo(m2.x, m2.y);
          ctx.lineTo(m3.x, m3.y);
          ctx.stroke();
        }
      }
      ctx.restore();

      // C. 1층에서 올라오는 실내 원목 계단 & 철제·원목 안전 난간 (u = 7.45..9.65, v = 0.3..1.95)
      this.draw2FStairwellFrom1F(ctx, ts);

      // D. 우~전면: 폴딩도어 너머 개방형 우드 루프탑 야외 테라스 바닥 (v = FOLDING_V .. 10, 테마 스킨 4종 반영!)
      this.draw2FTerraceFloorSkin(ctx, activeFloor);

      // E. 좌상단 실내 컨테이너 파노라마 통유리창 벽면 (v = 0, u = 0 .. 10, z = 0 .. 82)
      const WALL_H = 82;
      // u = 6.8 .. 10 따뜻한 원목 벽면 (계단 옆)
      this.fillIsoPoly(
        ctx,
        [isoPt(6.8, 0, WALL_H), isoPt(10, 0, WALL_H), isoPt(10, 0, 0), isoPt(6.8, 0, 0)],
        '#E6C08E',
        OUTLINE,
        1.7
      );
      ctx.strokeStyle = 'rgba(104, 64, 34, 0.32)';
      ctx.lineWidth = 1;
      for (let u = 7.3; u < 9.9; u += 0.55) {
        const wTop = isoPt(u, 0, WALL_H);
        const wBot = isoPt(u, 0, 0);
        ctx.beginPath();
        ctx.moveTo(wTop.x, wTop.y);
        ctx.lineTo(wBot.x, wBot.y);
        ctx.stroke();
      }

      // u = 0 .. 6.8 블랙 철골 파노라마 통유리창 (1층 좌측 통창과 100% 동일 시그니처 프레임!)
      this.fillIsoPoly(
        ctx,
        [isoPt(0, 0, WALL_H), isoPt(6.8, 0, WALL_H), isoPt(6.8, 0, 0), isoPt(0, 0, 0)],
        isNight ? 'rgba(190, 215, 255, 0.14)' : 'rgba(255, 255, 255, 0.18)',
        '#2C3038',
        3.2
      );
      // 창문 가로 상단 트랜섬 바 & 세로 창살
      ctx.strokeStyle = '#2C3038';
      ctx.lineWidth = 2.6;
      const trA = isoPt(0, 0, WALL_H - 18);
      const trB = isoPt(6.8, 0, WALL_H - 18);
      ctx.beginPath();
      ctx.moveTo(trA.x, trA.y);
      ctx.lineTo(trB.x, trB.y);
      ctx.stroke();
      [1.35, 2.7, 4.05, 5.4, 6.8].forEach((wu) => {
        const pTop = isoPt(wu, 0, WALL_H);
        const pBot = isoPt(wu, 0, 0);
        ctx.beginPath();
        ctx.moveTo(pTop.x, pTop.y);
        ctx.lineTo(pBot.x, pBot.y);
        ctx.stroke();
      });

      // F. 우상단 실내 원목 벽면 & 칠판 메뉴보드 2개 + 알전구 가랜드 (u = 0, v = 0 .. FOLDING_V, z = 0 .. 82)
      const rwGrad = ctx.createLinearGradient(isoPt(0, 0, WALL_H).x, 10, isoPt(0, FOLDING_V, 0).x, 160);
      rwGrad.addColorStop(0, '#ECC99B');
      rwGrad.addColorStop(1, '#D8AE79');
      this.fillIsoPoly(
        ctx,
        [isoPt(0, 0, WALL_H), isoPt(0, FOLDING_V, WALL_H), isoPt(0, FOLDING_V, 0), isoPt(0, 0, 0)],
        rwGrad,
        OUTLINE,
        1.8
      );
      ctx.strokeStyle = 'rgba(104, 64, 34, 0.28)';
      ctx.lineWidth = 1;
      for (let v = 0.55; v < FOLDING_V; v += 0.55) {
        const pT = isoPt(0, v, WALL_H);
        const pB = isoPt(0, v, 0);
        ctx.beginPath();
        ctx.moveTo(pT.x, pT.y);
        ctx.lineTo(pB.x, pB.y);
        ctx.stroke();
      }

      // 1층과 동일한 감성 칠판 메뉴판 2개 (v = 1.85..3.0, v = 3.15..4.3)
      [
        { v0: 1.85, v1: 3.0, txt: '2F SPECIALTY' },
        { v0: 3.18, v1: 4.35, txt: 'ROOFTOP BRUNCH' }
      ].forEach((bd) => {
        this.fillIsoPoly(
          ctx,
          [isoPt(0, bd.v0, 68), isoPt(0, bd.v1, 68), isoPt(0, bd.v1, 40), isoPt(0, bd.v0, 40)],
          '#383D3B',
          '#6B4423',
          2.2
        );
        const mid = isoPt(0, (bd.v0 + bd.v1) / 2, 54);
        ctx.save();
        ctx.translate(mid.x, mid.y);
        ctx.transform(1, 0.44, 0, 1, 0, 0);
        ctx.fillStyle = 'rgba(255, 248, 225, 0.86)';
        ctx.font = '800 5.6px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(bd.txt, 0, -2);
        ctx.fillText('☕  🥐  🍨', 0, 6);
        ctx.restore();
      });

      // 실내 상단 옐로우&블랙 컨테이너 보강 철골 빔
      ctx.strokeStyle = '#FFD23F';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      const tbL = isoPt(10, 0, WALL_H);
      const tbC = isoPt(0, 0, WALL_H);
      const tbR = isoPt(0, FOLDING_V, WALL_H);
      ctx.moveTo(tbL.x, tbL.y);
      ctx.lineTo(tbC.x, tbC.y);
      ctx.lineTo(tbR.x, tbR.y);
      ctx.stroke();

      // 실내 벽면 알전구 스트링 + 좌측 창가 빈티지 펜던트 조명 2개 (1층과 100% 통일!)
      const glowBoost = isNight ? 1.35 : 0.95;
      for (let i = 0; i <= 5; i++) {
        const bp = isoPt(0, 0.45 + i * 0.78, WALL_H - 6 - (i % 2) * 3);
        const pulse = (0.6 + 0.4 * Math.sin(ts * 0.0036 + i)) * glowBoost;
        const rad = ctx.createRadialGradient(bp.x, bp.y, 1, bp.x, bp.y, 12);
        rad.addColorStop(0, `rgba(255, 244, 175, ${Math.min(0.9, 0.55 * pulse).toFixed(2)})`);
        rad.addColorStop(1, 'rgba(255, 215, 100, 0)');
        ctx.fillStyle = rad;
        ctx.beginPath();
        ctx.arc(bp.x, bp.y, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFF9DB';
        ctx.beginPath();
        ctx.arc(bp.x, bp.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      [2.1, 4.8].forEach((pu, idx) => {
        const topP = isoPt(pu, 0.15, WALL_H);
        const shadeP = isoPt(pu, 0.15, WALL_H - 22);
        ctx.strokeStyle = '#2C3038';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(topP.x, topP.y);
        ctx.lineTo(shadeP.x, shadeP.y);
        ctx.stroke();
        ctx.fillStyle = '#3F4E46';
        ctx.strokeStyle = OUTLINE;
        ctx.beginPath();
        ctx.arc(shadeP.x, shadeP.y + 4, 7.5, Math.PI, Math.PI * 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        const pRad = ctx.createRadialGradient(shadeP.x, shadeP.y + 8, 2, shadeP.x, shadeP.y + 20, 36);
        pRad.addColorStop(0, `rgba(255, 238, 162, ${(0.34 * glowBoost + 0.06 * Math.sin(ts * 0.003 + idx)).toFixed(2)})`);
        pRad.addColorStop(1, 'rgba(255, 214, 102, 0)');
        ctx.fillStyle = pRad;
        ctx.beginPath();
        ctx.arc(shadeP.x, shadeP.y + 20, 36, 0, Math.PI * 2);
        ctx.fill();
      });

      // G. 야외 테라스 후면(마이산 방향 u = 0, v = FOLDING_V .. 10) 난간 스킨
      this.draw2FBackTerraceRailing(ctx, ts, activeRailing, isNight);
    },

    draw2FStairwellFrom1F(ctx) {
      const OUTLINE = '#4A3123';
      const u0 = 7.45;
      const u1 = 9.65;
      const v0 = 0.28;
      const v1 = 1.92;

      // 계단 개구부 어두운 깊이감 + 1층에서 올라오는 따스한 조명빛
      const s00 = isoPt(u0, v0, 0);
      const s01 = isoPt(u0, v1, 0);
      const s11 = isoPt(u1, v1, 0);
      const s10 = isoPt(u1, v0, 0);
      const stGrad = ctx.createLinearGradient(s00.x, s00.y, s11.x, s11.y);
      stGrad.addColorStop(0, '#6E4726');
      stGrad.addColorStop(0.6, '#432915');
      stGrad.addColorStop(1, '#9C6634');
      this.fillIsoPoly(ctx, [s00, s01, s11, s10], stGrad, OUTLINE, 1.7);

      // 1층으로 내려가는 원목 계단 디딤판 5단
      for (let i = 0; i < 5; i++) {
        const suA = u0 + i * 0.42;
        const suB = suA + 0.38;
        const dz = -i * 3.4;
        this.fillIsoPoly(
          ctx,
          [isoPt(suA, v0 + 0.08, dz), isoPt(suA, v1 - 0.08, dz), isoPt(suB, v1 - 0.08, dz), isoPt(suB, v0 + 0.08, dz)],
          i % 2 === 0 ? '#DF9E5E' : '#C98749',
          OUTLINE,
          1.1
        );
      }

      // 1층에서 올라오는 따뜻한 은은한 빛
      const glowC = isoPt(9.0, 1.1, -6);
      const sGlow = ctx.createRadialGradient(glowC.x, glowC.y, 2, glowC.x, glowC.y, 28);
      sGlow.addColorStop(0, 'rgba(255, 224, 130, 0.52)');
      sGlow.addColorStop(1, 'rgba(255, 196, 90, 0)');
      ctx.fillStyle = sGlow;
      ctx.beginPath();
      ctx.arc(glowC.x, glowC.y, 28, 0, Math.PI * 2);
      ctx.fill();

      // 계단실 ㄷ자 블랙 철제 & 원목 손잡이 난간 (u0변 + v1변)
      const railH = 20;
      const drawRailSeg = (ra, rb, posts = 4) => {
        for (let k = 0; k <= posts; k++) {
          const t = k / posts;
          const pu = ra.u + (rb.u - ra.u) * t;
          const pv = ra.v + (rb.v - ra.v) * t;
          const pB = isoPt(pu, pv, 0);
          const pT = isoPt(pu, pv, railH);
          ctx.strokeStyle = '#2F333D';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(pB.x, pB.y);
          ctx.lineTo(pT.x, pT.y);
          ctx.stroke();
        }
        const mA = isoPt(ra.u, ra.v, railH * 0.52);
        const mB = isoPt(rb.u, rb.v, railH * 0.52);
        ctx.strokeStyle = '#2F333D';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(mA.x, mA.y);
        ctx.lineTo(mB.x, mB.y);
        ctx.stroke();

        const tA = isoPt(ra.u, ra.v, railH);
        const tB = isoPt(rb.u, rb.v, railH);
        ctx.strokeStyle = '#8C5225';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(tA.x, tA.y);
        ctx.lineTo(tB.x, tB.y);
        ctx.stroke();
      };
      drawRailSeg({ u: u0, v: v0 }, { u: u0, v: v1 }, 3);
      drawRailSeg({ u: u0, v: v1 }, { u: u1 - 0.55, v: v1 }, 3);
    },

    draw2FTerraceFloorSkin(ctx, activeFloor) {
      const OUTLINE = '#4A3123';
      const t00 = isoPt(0, FOLDING_V, 0);
      const t01 = isoPt(0, 10, 0);
      const t11 = isoPt(10, 10, 0);
      const t10 = isoPt(10, FOLDING_V, 0);

      if (activeFloor === 'white_marble') {
        // 화이트 마블 타일 테라스
        const mGrad = ctx.createLinearGradient(t00.x, t00.y, t11.x, t11.y);
        mGrad.addColorStop(0, '#FCFBF7');
        mGrad.addColorStop(0.55, '#F2EEE6');
        mGrad.addColorStop(1, '#E5DFD3');
        this.fillIsoPoly(ctx, [t00, t01, t11, t10], mGrad, OUTLINE, 1.6);

        ctx.strokeStyle = 'rgba(150, 142, 128, 0.38)';
        ctx.lineWidth = 1;
        for (let u = 1; u <= 9; u++) {
          const a = isoPt(u, FOLDING_V, 0);
          const b = isoPt(u, 10, 0);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        for (let v = 5.5; v < 10; v += 0.9) {
          const a = isoPt(0, v, 0);
          const b = isoPt(10, v, 0);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        // 은은한 골드·그레이 마블 비앙코 결
        ctx.strokeStyle = 'rgba(205, 180, 120, 0.35)';
        ctx.lineWidth = 1.1;
        [
          [1.2, 5.4, 2.8, 6.6],
          [4.2, 6.2, 6.1, 7.5],
          [6.8, 7.8, 8.6, 9.1],
          [2.2, 8.1, 3.9, 9.4]
        ].forEach(([uA, vA, uB, vB]) => {
          const pA = isoPt(uA, vA, 0);
          const pB = isoPt(uB, vB, 0);
          ctx.beginPath();
          ctx.moveTo(pA.x, pA.y);
          ctx.quadraticCurveTo((pA.x + pB.x) / 2 + 6, (pA.y + pB.y) / 2 - 3, pB.x, pB.y);
          ctx.stroke();
        });
      } else if (activeFloor === 'basalt_lawn') {
        // 진안 고원 현무암 & 잔디 가든 데크
        const gGrad = ctx.createLinearGradient(t00.x, t00.y, t11.x, t11.y);
        gGrad.addColorStop(0, '#7BB668');
        gGrad.addColorStop(0.6, '#65A155');
        gGrad.addColorStop(1, '#528B46');
        this.fillIsoPoly(ctx, [t00, t01, t11, t10], gGrad, OUTLINE, 1.6);

        // 현무암 징검다리 판석 패스
        const stones = [
          [2.0, 5.4], [3.2, 6.0], [4.5, 6.5], [5.8, 7.1],
          [4.2, 7.8], [2.6, 8.2], [6.8, 8.0], [7.8, 8.8], [1.6, 6.8], [8.5, 6.9]
        ];
        stones.forEach(([su, sv]) => {
          this.fillIsoPoly(
            ctx,
            [isoPt(su - 0.42, sv - 0.32, 0.5), isoPt(su - 0.36, sv + 0.36, 0.5), isoPt(su + 0.42, sv + 0.32, 0.5), isoPt(su + 0.36, sv - 0.36, 0.5)],
            '#545B64',
            '#2E3338',
            1.2
          );
        });
        // 잔디 결 터치
        ctx.strokeStyle = 'rgba(225, 250, 195, 0.45)';
        ctx.lineWidth = 1.1;
        for (let i = 0; i < 16; i++) {
          const gu = 0.8 + ((i * 2.3) % 8.6);
          const gv = 5.1 + ((i * 1.7) % 4.4);
          const gp = isoPt(gu, gv, 0);
          ctx.beginPath();
          ctx.moveTo(gp.x - 2, gp.y);
          ctx.lineTo(gp.x - 3, gp.y - 4);
          ctx.moveTo(gp.x + 1, gp.y);
          ctx.lineTo(gp.x + 3, gp.y - 4);
          ctx.stroke();
        }
      } else if (activeFloor === 'royal_teak') {
        // 헤링본 로얄 티크 우드 데크 + 골드 브라스 몰딩
        const rGrad = ctx.createLinearGradient(t00.x, t00.y, t11.x, t11.y);
        rGrad.addColorStop(0, '#B9723B');
        rGrad.addColorStop(0.5, '#9F5C2C');
        rGrad.addColorStop(1, '#854A20');
        this.fillIsoPoly(ctx, [t00, t01, t11, t10], rGrad, '#D99B16', 2.2);

        ctx.strokeStyle = 'rgba(56, 26, 10, 0.36)';
        ctx.lineWidth = 1.05;
        for (let v = 5.2; v < 9.9; v += 0.85) {
          for (let u = 0; u < 10; u++) {
            const p1 = isoPt(u, v, 0);
            const p2 = isoPt(u + 0.5, v + ((u % 2 === 0) ? 0.38 : -0.38), 0);
            const p3 = isoPt(u + 1, v, 0);
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.lineTo(p3.x, p3.y);
            ctx.stroke();
          }
        }
        // 골드 인레이 보더 라인
        this.fillIsoPoly(
          ctx,
          [isoPt(0.35, FOLDING_V + 0.25, 0), isoPt(0.35, 9.7, 0), isoPt(9.65, 9.7, 0), isoPt(9.65, FOLDING_V + 0.25, 0)],
          null,
          'rgba(255, 216, 92, 0.65)',
          1.4
        );
      } else {
        // 기본 원목 데크 (1층 외부 테라스 데크와 100% 통일된 따뜻한 원목 플랭크!)
        const wGrad = ctx.createLinearGradient(t00.x, t00.y, t11.x, t11.y);
        wGrad.addColorStop(0, '#DBA168');
        wGrad.addColorStop(0.55, '#C88B52');
        wGrad.addColorStop(1, '#B3763F');
        this.fillIsoPoly(ctx, [t00, t01, t11, t10], wGrad, OUTLINE, 1.6);

        ctx.strokeStyle = 'rgba(84, 48, 22, 0.30)';
        ctx.lineWidth = 1;
        for (let v = FOLDING_V + 0.55; v < 10; v += 0.62) {
          const a = isoPt(0, v, 0);
          const b = isoPt(10, v, 0);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    },

    drawRailingRun(ctx, ts, startUV, endUV, activeRailing, isNight, segments = 6) {
      const railH = 25;
      const isGlass = activeRailing === 'glass_gold';
      const isCrystal = activeRailing === 'crystal_star';
      const isGarland = activeRailing === 'warm_garland';

      if (isGlass || isCrystal) {
        const p0 = isoPt(startUV.u, startUV.v, railH);
        const p1 = isoPt(endUV.u, endUV.v, railH);
        const p2 = isoPt(endUV.u, endUV.v, 2);
        const p3 = isoPt(startUV.u, startUV.v, 2);
        this.fillIsoPoly(
          ctx,
          [p0, p1, p2, p3],
          isCrystal ? 'rgba(255, 245, 205, 0.26)' : 'rgba(198, 240, 255, 0.32)',
          isCrystal ? '#E6B422' : '#F5B82E',
          1.6
        );
      }

      const postColor = isGlass || isCrystal ? '#D99B16' : '#2E323C';
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const u = startUV.u + (endUV.u - startUV.u) * t;
        const v = startUV.v + (endUV.v - startUV.v) * t;
        const b = isoPt(u, v, 0);
        const tp = isoPt(u, v, railH);
        ctx.strokeStyle = postColor;
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(tp.x, tp.y);
        ctx.stroke();
      }

      // 상·중간 가로 바
      [railH, railH * 0.52].forEach((zh, idx) => {
        if (isGlass && idx === 1) return;
        const a = isoPt(startUV.u, startUV.v, zh);
        const b = isoPt(endUV.u, endUV.v, zh);
        ctx.strokeStyle = idx === 0 && (isGlass || isCrystal) ? '#FFD43B' : postColor;
        ctx.lineWidth = idx === 0 ? 2.8 : 1.5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      });

      // 가랜드/골드라인/크리스탈 조명 연출
      if (isGarland || isCrystal) {
        const bulbs = segments * 2;
        for (let i = 1; i < bulbs; i++) {
          const t = i / bulbs;
          const u = startUV.u + (endUV.u - startUV.u) * t;
          const v = startUV.v + (endUV.v - startUV.v) * t;
          const sag = Math.sin(t * Math.PI) * 3;
          const bp = isoPt(u, v, railH - 3 - sag);
          if (isGarland) {
            ctx.fillStyle = '#3B873E';
            ctx.beginPath();
            ctx.arc(bp.x, bp.y - 1.5, 2.8, 0, Math.PI * 2);
            ctx.fill();
          }
          const pulse = (0.62 + 0.38 * Math.sin(ts * 0.0045 + i * 1.1)) * (isNight ? 1.3 : 1);
          const rad = ctx.createRadialGradient(bp.x, bp.y, 0.8, bp.x, bp.y, isCrystal ? 13 : 10);
          rad.addColorStop(0, isCrystal ? `rgba(255, 248, 205, ${Math.min(0.95, 0.68 * pulse).toFixed(2)})` : `rgba(255, 238, 160, ${Math.min(0.9, 0.58 * pulse).toFixed(2)})`);
          rad.addColorStop(1, 'rgba(255, 210, 90, 0)');
          ctx.fillStyle = rad;
          ctx.beginPath();
          ctx.arc(bp.x, bp.y, isCrystal ? 13 : 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFDF2';
          ctx.beginPath();
          ctx.arc(bp.x, bp.y, isCrystal ? 2.4 : 2.0, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (isGlass) {
        // 골드 LED 라인 은은한 발광
        const a = isoPt(startUV.u, startUV.v, 3);
        const b = isoPt(endUV.u, endUV.v, 3);
        ctx.save();
        ctx.strokeStyle = isNight ? 'rgba(255, 224, 102, 0.88)' : 'rgba(255, 214, 70, 0.65)';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
      }
    },

    draw2FBackTerraceRailing(ctx, ts, activeRailing, isNight) {
      // 후면 마이산 조망 난간 (u = 0, v = FOLDING_V .. 10)
      this.drawRailingRun(ctx, ts, { u: 0, v: FOLDING_V }, { u: 0, v: 10 }, activeRailing, isNight, 6);

      // 우측 코너 루프탑 조명 폴대 & 상공 스트링 가랜드 (야간·테마 무드 극대화!)
      const poleBase = isoPt(0.1, 9.85, 0);
      const poleTop = isoPt(0.1, 9.85, 76);
      const wallAnchor = isoPt(0.1, FOLDING_V, 80);
      ctx.strokeStyle = activeRailing === 'crystal_star' || activeRailing === 'glass_gold' ? '#C99018' : '#2C3038';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(poleBase.x, poleBase.y);
      ctx.lineTo(poleTop.x, poleTop.y);
      ctx.stroke();

      // 상공 가랜드 와이어
      const midX = (wallAnchor.x + poleTop.x) / 2;
      const midY = (wallAnchor.y + poleTop.y) / 2 + 16;
      ctx.strokeStyle = 'rgba(58, 38, 24, 0.72)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(wallAnchor.x, wallAnchor.y);
      ctx.quadraticCurveTo(midX, midY, poleTop.x, poleTop.y);
      ctx.stroke();

      const bulbCount = activeRailing === 'crystal_star' ? 9 : 7;
      for (let i = 1; i <= bulbCount; i++) {
        const t = i / (bulbCount + 1);
        const bx = (1 - t) * (1 - t) * wallAnchor.x + 2 * (1 - t) * t * midX + t * t * poleTop.x;
        const by = (1 - t) * (1 - t) * wallAnchor.y + 2 * (1 - t) * t * midY + t * t * poleTop.y + 2;
        const pulse = (0.58 + 0.42 * Math.sin(ts * 0.004 + i)) * (isNight ? 1.35 : 0.95);
        const rad = ctx.createRadialGradient(bx, by, 1, bx, by, 13);
        rad.addColorStop(0, `rgba(255, 244, 178, ${Math.min(0.92, 0.56 * pulse).toFixed(2)})`);
        rad.addColorStop(1, 'rgba(255, 214, 96, 0)');
        ctx.fillStyle = rad;
        ctx.beginPath();
        ctx.arc(bx, by, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFBEA';
        ctx.beginPath();
        ctx.arc(bx, by, 2.3, 0, Math.PI * 2);
        ctx.fill();
        if (activeRailing === 'crystal_star' && i % 2 === 0) {
          // 샴페인 크리스탈 드롭 팬던트
          ctx.fillStyle = '#FFF3BF';
          ctx.beginPath();
          ctx.moveTo(bx, by + 3);
          ctx.lineTo(bx + 2.6, by + 7);
          ctx.lineTo(bx, by + 11);
          ctx.lineTo(bx - 2.6, by + 7);
          ctx.closePath();
          ctx.fill();
        }
      }
    },

    draw2FFrontTerraceRailingAndLights(ctx, ts, activeRailing, isNight) {
      // 우하단 외곽 난간 (v = 10, u = 0 .. 10)
      this.drawRailingRun(ctx, ts, { u: 0, v: 10 }, { u: 10, v: 10 }, activeRailing, isNight, 8);
    },

    draw2FIndoorCountersAndCast(ctx, ts) {
      const OUTLINE = '#4A3123';
      // 1층 L자 원목&차콜 카운터를 그대로 계승한 2층 스페셜티·브런치 바!
      // 백바 캐비닛 (u = 0.25..1.1, v = 1.9..4.35, z = 0..17)
      this.drawIsoPrism(ctx, 0.25, 1.9, 1.15, 4.35, 0, 17, '#DF9F5C', '#3F434B', '#32363D', OUTLINE, 1.4);
      // 전면 L자 메인 스페셜티 바 (u = 1.15..6.15, v = 2.15..2.95, z = 0..18)
      this.drawIsoPrism(ctx, 1.15, 2.15, 6.15, 2.95, 0, 18, '#E7AA68', '#C8894B', '#B6773C', OUTLINE, 1.5);
      // 우측 브루잉 연장 바 (u = 0.55..1.35, v = 2.95..4.35, z = 0..18)
      this.drawIsoPrism(ctx, 0.55, 2.95, 1.35, 4.35, 0, 18, '#E7AA68', '#C8894B', '#B6773C', OUTLINE, 1.5);

      // 2층 전담 바리스타 (브라운 앞치마 착용, 1층과 동일 화풍!)
      const barPos1 = isoPt(2.55, 1.78, 0);
      this.drawChibiChar(ctx, barPos1.x, barPos1.y, {
        shirt: '#FFFDF7',
        apron: '#5C3D28',
        hair: '#3E271B',
        hairStyle: 'bun',
        facingRight: true,
        bob: Math.sin(ts * 0.0038) * 1.1,
        scale: 0.94
      });

      const barPos2 = isoPt(4.65, 1.78, 0);
      this.drawChibiChar(ctx, barPos2.x, barPos2.y, {
        shirt: '#FFF8EB',
        apron: '#5C3D28',
        hair: '#4A3426',
        hairStyle: 'round',
        facingRight: true,
        bob: Math.sin(ts * 0.0038 + 1.6) * 1.1,
        scale: 0.92
      });

      // 실내 브런치 원형 원목 테이블 & 담소 나누는 손님 1팀 (u = 8.2, v = 3.85 부근과 겹치지 않게 u = 4.65, v = 3.85 배치)
      const tblP = isoPt(4.55, 3.85, 0);
      // 의자 & 손님
      this.drawChibiChar(ctx, tblP.x - 16, tblP.y + 2, {
        shirt: '#F7C6B8',
        hair: '#4B3222',
        hairStyle: 'round',
        facingRight: true,
        hasCup: true,
        bob: Math.sin(ts * 0.0032 + 0.5) * 0.9,
        scale: 0.88
      });
      ctx.fillStyle = '#4A3525';
      ctx.fillRect(tblP.x - 2, tblP.y - 10, 4, 11);
      ctx.fillStyle = '#D99B5E';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(tblP.x, tblP.y - 11, 16, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 테이블 위 브런치 플레이트 & 커피잔
      ctx.fillStyle = '#FFFDF7';
      ctx.beginPath();
      ctx.ellipse(tblP.x + 3, tblP.y - 12, 5.5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E59A3E';
      ctx.beginPath();
      ctx.arc(tblP.x + 3, tblP.y - 13, 2.5, 0, Math.PI * 2);
      ctx.fill();
    },

    draw2FFoldingDoors(ctx, ts, isNight) {
      // v = FOLDING_V 선상을 가로지르는 블랙&옐로우 컨테이너 폴딩도어 상단 프레임 + 좌·우로 활짝 접힌 통유리 폴딩도어!
      const H = 78;
      const pStart = isoPt(0, FOLDING_V, H);
      const pEnd = isoPt(10, FOLDING_V, H);

      // 좌·우 끝 기둥
      [0.08, 9.92].forEach((uCol) => {
        const b = isoPt(uCol, FOLDING_V, 0);
        const t = isoPt(uCol, FOLDING_V, H + 4);
        ctx.strokeStyle = '#2B2E36';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(t.x, t.y);
        ctx.stroke();
      });

      // 접힌 아코디언 유리문 묶음 (우상단 측 u = 0.12..1.25 / 좌하단 측 u = 8.75..9.88)
      const drawFoldedStack = (uStart, dirSign) => {
        for (let i = 0; i < 3; i++) {
          const ua = uStart + dirSign * i * 0.34;
          const ub = ua + dirSign * 0.30;
          const vOff = (i % 2 === 0 ? -0.22 : 0.22);
          this.fillIsoPoly(
            ctx,
            [
              isoPt(ua, FOLDING_V, H - 3),
              isoPt(ub, FOLDING_V + vOff, H - 3),
              isoPt(ub, FOLDING_V + vOff, 2),
              isoPt(ua, FOLDING_V, 2)
            ],
            isNight ? 'rgba(195, 228, 255, 0.28)' : 'rgba(220, 245, 255, 0.38)',
            '#2F333C',
            1.8
          );
        }
      };
      drawFoldedStack(0.14, 1);
      drawFoldedStack(9.86, -1);

      // 상단 폴딩도어 레일 빔 (시그니처 블랙 + 옐로우 라인)
      ctx.strokeStyle = '#2B2E36';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(pStart.x, pStart.y);
      ctx.lineTo(pEnd.x, pEnd.y);
      ctx.stroke();

      ctx.strokeStyle = '#FFD23F';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pStart.x, pStart.y - 3);
      ctx.lineTo(pEnd.x, pEnd.y - 3);
      ctx.stroke();

      void ts;
    },

    drawEmptySlotPin2F(ctx, st, ts) {
      const bob = Math.sin(ts * 0.0044 + st.x * 0.05) * 3;
      ctx.save();
      ctx.translate(st.x, st.y);
      ctx.setLineDash([3, 2.5]);
      ctx.strokeStyle = 'rgba(122, 74, 32, 0.68)';
      ctx.fillStyle = 'rgba(255, 232, 152, 0.30)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 16, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      const py = -17 + bob;
      drawRoundRect(ctx, -21, py - 8.5, 42, 17, 8.5);
      ctx.fillStyle = 'rgba(255, 251, 236, 0.96)';
      ctx.fill();
      ctx.strokeStyle = '#b9721e';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#5c3310';
      ctx.font = '900 8.5px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+ 설치', 0, py + 0.5);

      ctx.font = '800 7.2px "Noto Sans KR", sans-serif';
      const zw = ctx.measureText(st.zoneLabel).width + 8;
      drawRoundRect(ctx, -zw / 2, 5, zw, 11.5, 5.5);
      ctx.fillStyle = 'rgba(42, 26, 16, 0.74)';
      ctx.fill();
      ctx.fillStyle = '#fff3d2';
      ctx.fillText(st.zoneLabel, 0, 10.8);
      ctx.restore();
    },

    // ==================== 2층 전용 10대 설비(Lv.1~5) 2.5D 아이소메트릭 렌더링 ====================
    drawFloor2Equipment(ctx, st, lv, ts) {
      const OUTLINE = '#4A3123';
      const isGold = lv >= 5;
      const isPro = lv >= 3;
      const sc = 0.86 + lv * 0.04;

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
      ctx.scale(popX * sc, popY * sc);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Lv.5 마스터 황금 오라
      if (isGold) {
        const pulse = 0.28 + 0.14 * Math.sin(ts * 0.005 + st.x);
        const rad = ctx.createRadialGradient(0, -18, 4, 0, -18, 30);
        rad.addColorStop(0, `rgba(255, 224, 102, ${pulse.toFixed(2)})`);
        rad.addColorStop(1, 'rgba(255, 224, 102, 0)');
        ctx.fillStyle = rad;
        ctx.beginPath();
        ctx.arc(0, -18, 30, 0, Math.PI * 2);
        ctx.fill();
      }

      const frameCol = isGold ? '#E6A817' : isPro ? '#B87A3D' : '#6C492D';
      const bodyDark = isGold ? '#3C2D1E' : '#353942';

      if (st.id === 'coldbrew_tower') {
        // ① 스페셜티 콜드브루 워터드립 타워
        const cols = lv >= 3 ? [-10, 0, 10] : lv >= 2 ? [-6, 6] : [0];
        drawRoundRect(ctx, -16, -6, 32, 7, 3);
        ctx.fillStyle = frameCol;
        ctx.fill();
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        cols.forEach((cx, idx) => {
          ctx.strokeStyle = frameCol;
          ctx.lineWidth = 1.6;
          ctx.strokeRect(cx - 4, -36, 8, 30);
          ctx.fillStyle = 'rgba(175, 232, 252, 0.85)';
          ctx.fillRect(cx - 3, -34, 6, 9);
          ctx.fillStyle = '#6B3A1E';
          ctx.fillRect(cx - 3, -15, 6, 8);
          const dy = -23 + (((ts * 0.014 + idx * 3) % 7));
          ctx.beginPath();
          ctx.arc(cx, dy, 1.4, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (st.id === 'siphon_station') {
        // ② 골드 사이폰 브루잉 스테이션
        const bulbs = lv >= 5 ? [-12, -6, 0, 6, 12] : lv >= 3 ? [-9, 0, 9] : lv >= 2 ? [-5, 5] : [0];
        drawRoundRect(ctx, -18, -7, 36, 8, 3.5);
        ctx.fillStyle = bodyDark;
        ctx.fill();
        ctx.strokeStyle = frameCol;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        bulbs.forEach((bx, idx) => {
          const fl = 0.65 + 0.35 * Math.sin(ts * 0.015 + idx);
          ctx.fillStyle = `rgba(255, 130, 45, ${fl.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(bx, -9, 2.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 248, 228, 0.88)';
          ctx.strokeStyle = frameCol;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(bx, -16, 3.6, 0, Math.PI * 2);
          ctx.arc(bx, -25, 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#7A3E18';
          ctx.beginPath();
          ctx.arc(bx, -24.5, 2.7, 0, Math.PI);
          ctx.fill();
        });
        if (lv >= 2) this.drawSteamPuffs(ctx, 0, -31, ts, 2, 'rgba(255, 248, 230, 0.78)');
      } else if (st.id === 'baking_oven') {
        // ③ 브루레이어스 컨벡션 베이킹 오븐
        const decks = lv >= 3 ? 2 : 1;
        const h = decks === 2 ? 32 : 22;
        drawRoundRect(ctx, -20, -h, 40, h, 5);
        ctx.fillStyle = isGold ? '#463525' : '#434852';
        ctx.fill();
        ctx.strokeStyle = isGold ? '#FFD43B' : OUTLINE;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        for (let d = 0; d < decks; d++) {
          const wy = -h + 5 + d * 13;
          drawRoundRect(ctx, -14, wy, 22, 9, 2.5);
          const warm = 0.75 + 0.25 * Math.sin(ts * 0.008 + d);
          ctx.fillStyle = `rgba(255, 188, 76, ${warm.toFixed(2)})`;
          ctx.fill();
          ctx.stroke();
          // 노릇하게 구워지는 크루아상 실루엣
          ctx.fillStyle = '#C97222';
          ctx.beginPath();
          ctx.arc(-7, wy + 5.5, 2.5, Math.PI, Math.PI * 2);
          ctx.arc(1, wy + 5.5, 2.5, Math.PI, Math.PI * 2);
          ctx.fill();
        }
        if (lv >= 2) this.drawSteamPuffs(ctx, 0, -h - 4, ts, 2, 'rgba(255, 244, 214, 0.75)');
      } else if (st.id === 'salad_prep_bar') {
        // ④ 수제 샌드위치 & 샐러드 콜드 프렙 바
        drawRoundRect(ctx, -22, -18, 44, 19, 4);
        ctx.fillStyle = '#E8EEF2';
        ctx.fill();
        ctx.strokeStyle = frameCol;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // 신선 채소·토마토·리코타 바트
        const cols = ['#51CF66', '#FF6B6B', '#FFF9DB', '#94D82D'];
        cols.forEach((c, idx) => {
          ctx.fillStyle = c;
          ctx.fillRect(-17 + idx * 9, -16, 7.2, 5.5);
        });
        // 스니즈 가드 유리
        ctx.fillStyle = 'rgba(205, 242, 255, 0.45)';
        ctx.strokeStyle = frameCol;
        ctx.lineWidth = 1.1;
        ctx.strokeRect(-20, -27, 40, 9);
        ctx.fillRect(-20, -27, 40, 9);
      } else if (st.id === 'hongsam_ade_machine') {
        // ⑤ 진안 홍삼·생과일 착즙 & 에이드 머신
        drawRoundRect(ctx, -16, -10, 32, 11, 3.5);
        ctx.fillStyle = bodyDark;
        ctx.fill();
        ctx.strokeStyle = frameCol;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        const tanks = lv >= 3 ? [
          { x: -9, col: '#D9480F' }, // 진안 홍삼·오미자
          { x: 0,  col: '#FF922B' }, // 고원 사과·시트러스
          { x: 9,  col: '#FFD43B' }  // 레몬 스파클링
        ] : [
          { x: -5.5, col: '#D9480F' },
          { x: 5.5,  col: '#FFD43B' }
        ];
        tanks.forEach((tk, idx) => {
          drawRoundRect(ctx, tk.x - 4, -27, 8, 17, 3);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
          ctx.fill();
          ctx.strokeStyle = frameCol;
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = tk.col;
          const wave = Math.sin(ts * 0.006 + idx) * 1.2;
          ctx.fillRect(tk.x - 3, -21 + wave, 6, 10 - wave);
        });
      } else if (st.id === 'gelato_showcase') {
        // ⑥ 수제 젤라또 & 디저트 쇼케이스
        drawRoundRect(ctx, -24, -15, 48, 16, 4.5);
        ctx.fillStyle = isGold ? '#FFF3BF' : '#FFF8EC';
        ctx.fill();
        ctx.strokeStyle = frameCol;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // 커브드 유리 돔
        ctx.fillStyle = 'rgba(215, 245, 255, 0.55)';
        ctx.beginPath();
        ctx.moveTo(-23, -15);
        ctx.quadraticCurveTo(0, -34, 23, -15);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 알록달록 젤라또 스쿱 진열
        const scoops = ['#FF8787', '#FFF3BF', '#69DB7C', '#D0BFFF', '#FFA94D'];
        scoops.forEach((scCol, idx) => {
          ctx.fillStyle = scCol;
          ctx.beginPath();
          ctx.arc(-15 + idx * 7.5, -16.5, 3.6, Math.PI, Math.PI * 2);
          ctx.fill();
        });
      } else if (st.id === 'nitro_tap_bar') {
        // ⑦ 루프탑 나이트로(질소) 커피 탭 바
        drawRoundRect(ctx, -22, -18, 44, 20, 5);
        ctx.fillStyle = isGold ? '#42301E' : '#6B4423';
        ctx.fill();
        ctx.strokeStyle = frameCol;
        ctx.lineWidth = 1.7;
        ctx.stroke();
        // 드래프트 타워 & 탭 핸들
        const taps = lv >= 4 ? [-10, -3.3, 3.3, 10] : lv >= 2 ? [-6, 6] : [0];
        drawRoundRect(ctx, -14, -33, 28, 15, 4);
        ctx.fillStyle = isGold ? '#FFD43B' : '#ADB5BD';
        ctx.fill();
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.3;
        ctx.stroke();
        taps.forEach((tx) => {
          ctx.strokeStyle = '#2B2E36';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(tx, -33);
          ctx.lineTo(tx, -40);
          ctx.stroke();
        });
      } else if (st.id === 'pourover_robot') {
        // ⑧ 자동 핸드드립 푸어오버 로봇 바
        drawRoundRect(ctx, -18, -7, 36, 8, 3);
        ctx.fillStyle = bodyDark;
        ctx.fill();
        ctx.strokeStyle = frameCol;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // 정밀 스파이럴 이동 로봇 암
        const sweep = Math.sin(ts * 0.005) * 6;
        ctx.strokeStyle = isGold ? '#FFD43B' : '#CED4DA';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-12, -7);
        ctx.lineTo(-12, -28);
        ctx.lineTo(sweep, -28);
        ctx.stroke();
        // 드리퍼 & 나선 물줄기
        ctx.strokeStyle = 'rgba(130, 210, 255, 0.85)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(sweep, -26);
        ctx.lineTo(sweep, -17);
        ctx.stroke();
        ctx.fillStyle = '#FFFDF7';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, -13, 4.5, 0, Math.PI);
        ctx.fill();
        ctx.stroke();
      } else if (st.id === 'aging_cellar') {
        // ⑨ 스페셜티 원두 에이징 숙성 셀러
        drawRoundRect(ctx, -18, -32, 36, 33, 4);
        ctx.fillStyle = '#4A2F1D';
        ctx.fill();
        ctx.strokeStyle = frameCol;
        ctx.lineWidth = 1.7;
        ctx.stroke();
        // 항온 조명 유리창 & 숙성 오크 배럴/자루
        drawRoundRect(ctx, -14, -28, 28, 24, 2.5);
        ctx.fillStyle = 'rgba(255, 216, 138, 0.34)';
        ctx.fill();
        ctx.stroke();
        for (let r = 0; r < 2; r++) {
          for (let c = -1; c <= 1; c++) {
            ctx.fillStyle = isGold ? '#F5B82E' : '#9C6634';
            ctx.beginPath();
            ctx.arc(c * 8, -22 + r * 10, 3.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (st.id === 'tube_hifi_system') {
        // ⑩ 진공관 하이파이 사운드 & 로스터리 시스템
        drawRoundRect(ctx, -22, -18, 44, 19, 4);
        ctx.fillStyle = '#6B4224';
        ctx.fill();
        ctx.strokeStyle = frameCol;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // 좌·우 하이파이 혼/우드 스피커
        [-15, 15].forEach((sx) => {
          drawRoundRect(ctx, sx - 6, -33, 12, 15, 2.5);
          ctx.fillStyle = '#2B2E36';
          ctx.fill();
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = '#FFD43B';
          ctx.beginPath();
          ctx.arc(sx, -25.5, 3.2, 0, Math.PI * 2);
          ctx.fill();
        });
        // 주황빛 진공관 앰프 발광 & 둥실 음표
        for (let t = -1; t <= 1; t++) {
          ctx.fillStyle = '#FF922B';
          ctx.beginPath();
          ctx.arc(t * 4, -22, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
        const nPh = (ts * 0.0009) % 1;
        ctx.save();
        ctx.globalAlpha = Math.sin(nPh * Math.PI);
        ctx.fillStyle = isGold ? '#FFD43B' : '#7A3E18';
        ctx.font = '900 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('♫', Math.sin(nPh * 5) * 8, -36 - nPh * 16);
        ctx.restore();
      }

      // 설비 하단 레벨 미니 캡슐
      const pillTxt = isGold ? '👑Lv.5' : `Lv.${lv}`;
      ctx.font = '900 7.8px "Noto Sans KR", sans-serif';
      const tw = ctx.measureText(pillTxt).width + 9;
      drawRoundRect(ctx, -tw / 2, 2, tw, 12, 6);
      ctx.fillStyle = isGold ? '#ffd43b' : 'rgba(54, 32, 18, 0.86)';
      ctx.fill();
      ctx.strokeStyle = isGold ? '#8c4b00' : 'rgba(255, 240, 210, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = isGold ? '#361e0c' : '#fff5dc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pillTxt, 0, 8.2);

      ctx.restore();
    },

    // ==================== 카테고리 B: 야외 테라스 감성 꾸미기 오브젝트 10종 & 손님 연출 ====================
    drawTerraceDecorObject(ctx, spot, ts, isNight) {
      const OUTLINE = '#4A3123';
      let popX = 1;
      let popY = 1;
      const pop = this.popAnims[spot.id];
      if (pop) {
        const bounce = 1 + Math.sin(pop.t * Math.PI * 2.5) * (1 - pop.t) * 0.34;
        popX = bounce;
        popY = 2 - bounce * 0.92;
      }

      ctx.save();
      ctx.translate(spot.x, spot.y);
      ctx.scale(popX, popY);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      if (spot.id === 'parasol_rattan') {
        // ☂️ 크림 대형 캔버스 파라솔 & 라탄 테이블 세트 + 커피 마시는 손님 2명
        ctx.fillStyle = 'rgba(54, 32, 16, 0.22)';
        ctx.beginPath();
        ctx.ellipse(0, 3, 28, 12, 0, 0, Math.PI * 2);
        ctx.fill();

        this.drawChibiChar(ctx, -17, 1, {
          shirt: '#FFE066',
          hair: '#4A3222',
          hairStyle: 'bun',
          facingRight: true,
          hasCup: true,
          bob: Math.sin(ts * 0.0035) * 1,
          scale: 0.84
        });
        this.drawChibiChar(ctx, 17, 3, {
          shirt: '#A5D8FF',
          hair: '#3B281E',
          hairStyle: 'round',
          facingRight: false,
          hasCup: true,
          bob: Math.sin(ts * 0.0035 + 1.4) * 1,
          scale: 0.84
        });

        // 라탄 원형 테이블
        ctx.fillStyle = '#C98A4B';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.4;
        ctx.fillRect(-2, -10, 4, 11);
        ctx.beginPath();
        ctx.ellipse(0, -11, 14, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 대형 크림 파라솔
        ctx.strokeStyle = '#5C3D24';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(0, -48);
        ctx.stroke();

        ctx.fillStyle = '#FFF9E8';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -56);
        ctx.quadraticCurveTo(32, -48, 34, -36);
        ctx.quadraticCurveTo(0, -31, -34, -36);
        ctx.quadraticCurveTo(-32, -48, 0, -56);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (spot.id === 'wildflower_bed') {
        // 🌿 진안 야생화 & 유칼립투스 플랜테리어 화단
        drawRoundRect(ctx, -28, -11, 56, 14, 5);
        ctx.fillStyle = '#B8733E';
        ctx.fill();
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        [-18, -8, 2, 12, 20].forEach((fx, i) => {
          const sway = Math.sin(ts * 0.003 + i) * 1.4;
          ctx.fillStyle = i % 2 === 0 ? '#40916C' : '#52B788';
          ctx.beginPath();
          ctx.arc(fx + sway, -16, 7.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.1;
          ctx.stroke();
          ctx.fillStyle = ['#FFD43B', '#FF8787', '#FFFDF7', '#E599F7', '#FFA94D'][i];
          ctx.beginPath();
          ctx.arc(fx + sway, -19, 2.6, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (spot.id === 'cloud_sunbed') {
        // 🛋️ 루프탑 구름 빈백 & 우드 선베드 존 + 힐링 손님
        this.fillIsoPoly(
          ctx,
          [{ x: -24, y: -2 }, { x: 4, y: -12 }, { x: 24, y: -2 }, { x: -4, y: 8 }],
          '#C98A4B',
          OUTLINE,
          1.4
        );
        // 폭신한 구름 빈백 쿠션
        ctx.fillStyle = '#FFFDF9';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(-4, -9, 17, 10, -0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        this.drawChibiChar(ctx, -4, -5, {
          shirt: '#FFD8A8',
          hair: '#4A3222',
          hairStyle: 'round',
          facingRight: true,
          bob: Math.sin(ts * 0.0028) * 0.8,
          scale: 0.82
        });
      } else if (spot.id === 'ethanol_firepit') {
        // 🔥 감성 불멍 에탄올 파이어핏(화로대) 라운지 + 실시간 불꽃 애니메이션!
        const glowR = isNight ? 48 : 34;
        const fGlow = ctx.createRadialGradient(0, -12, 3, 0, -12, glowR);
        fGlow.addColorStop(0, isNight ? 'rgba(255, 166, 48, 0.72)' : 'rgba(255, 166, 48, 0.45)');
        fGlow.addColorStop(1, 'rgba(255, 110, 20, 0)');
        ctx.fillStyle = fGlow;
        ctx.beginPath();
        ctx.arc(0, -12, glowR, 0, Math.PI * 2);
        ctx.fill();

        // 주변 라운지 스툴 & 불멍 손님
        this.drawChibiChar(ctx, -21, -2, {
          shirt: '#FFC9C9',
          hair: '#3E271B',
          hairStyle: 'bun',
          facingRight: true,
          hasCup: true,
          bob: Math.sin(ts * 0.0032) * 0.9,
          scale: 0.82
        });

        drawRoundRect(ctx, -16, -9, 32, 12, 5);
        ctx.fillStyle = '#343842';
        ctx.fill();
        ctx.strokeStyle = '#FFD43B';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // 일렁이는 3겹 에탄올 불꽃
        for (let f = -1; f <= 1; f++) {
          const fh = 13 + Math.sin(ts * 0.017 + f * 1.9) * 3.8;
          const fx = f * 5.5 + Math.sin(ts * 0.011 + f) * 1.2;
          ctx.fillStyle = '#FF6B35';
          ctx.beginPath();
          ctx.moveTo(fx - 5, -8);
          ctx.quadraticCurveTo(fx, -8 - fh * 1.25, fx + 5, -8);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#FFE066';
          ctx.beginPath();
          ctx.moveTo(fx - 2.6, -8);
          ctx.quadraticCurveTo(fx, -8 - fh * 0.8, fx + 2.6, -8);
          ctx.closePath();
          ctx.fill();
        }
      } else if (spot.id === 'maisan_telescope') {
        // 🔭 마이산 전망 황동 망원경 & 포토존 벤치
        drawRoundRect(ctx, -22, -8, 22, 9, 3);
        ctx.fillStyle = '#B8773D';
        ctx.fill();
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // 삼각대 & 황동 경통 (마이산 방향 우상단 지향!)
        ctx.strokeStyle = '#4A3123';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(10, -22); ctx.lineTo(4, -2);
        ctx.moveTo(10, -22); ctx.lineTo(16, -2);
        ctx.moveTo(10, -22); ctx.lineTo(10, 0);
        ctx.stroke();
        ctx.save();
        ctx.translate(10, -24);
        ctx.rotate(-0.42);
        drawRoundRect(ctx, -9, -3.2, 20, 6.4, 2.5);
        ctx.fillStyle = '#F5B82E';
        ctx.fill();
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.restore();
      } else if (spot.id === 'season_tree_pot') {
        // 🌸 계절 감성 루프탑 벚꽃/단풍 나무 조경 화분
        drawRoundRect(ctx, -11, -13, 22, 15, 4);
        ctx.fillStyle = '#9C5B2E';
        ctx.fill();
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.strokeStyle = '#5C3A21';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(0, -13);
        ctx.lineTo(0, -34);
        ctx.stroke();
        const blossoms = [
          { x: 0, y: -44, r: 13, c: '#FFDEEB' },
          { x: -11, y: -37, r: 10, c: '#FCC2D7' },
          { x: 11, y: -37, r: 10, c: '#FFD8A8' },
          { x: 0, y: -34, r: 10, c: '#FAA2C1' }
        ];
        blossoms.forEach((b) => {
          ctx.fillStyle = b.c;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        });
      } else if (spot.id === 'egg_swing_chair') {
        // 🪑 우드 라탄 에그 스윙체어(흔들의자) 포토존 (살랑살랑 스윙 애니메이션!)
        ctx.strokeStyle = '#3B281B';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(0, 1, 15, 6, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, 1);
        ctx.quadraticCurveTo(-16, -32, 0, -48);
        ctx.stroke();

        const swing = Math.sin(ts * 0.0032) * 0.10;
        ctx.save();
        ctx.translate(0, -46);
        ctx.rotate(swing);
        ctx.strokeStyle = '#8C5830';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, 11);
        ctx.stroke();

        ctx.fillStyle = '#E6A96B';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, 25, 13, 16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFF5E4';
        ctx.beginPath();
        ctx.ellipse(0, 27, 9.5, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        // 에그체어 탑승 손님 얼굴
        ctx.fillStyle = '#FFE4CC';
        ctx.beginPath();
        ctx.arc(0, 23, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#4A3222';
        ctx.beginPath();
        ctx.arc(0, 21.5, 6.4, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (spot.id === 'gold_neon_arch') {
        // ✨ 커피브루 시그니처 골드 네온사인 아치
        const nPulse = 0.72 + 0.28 * Math.sin(ts * 0.0055);
        const aGlow = ctx.createRadialGradient(0, -34, 4, 0, -34, 42);
        aGlow.addColorStop(0, `rgba(255, 224, 102, ${(0.48 * nPulse).toFixed(2)})`);
        aGlow.addColorStop(1, 'rgba(255, 196, 50, 0)');
        ctx.fillStyle = aGlow;
        ctx.beginPath();
        ctx.arc(0, -34, 42, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#F5B82E';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(-22, 2);
        ctx.lineTo(-22, -32);
        ctx.arc(0, -32, 22, Math.PI, Math.PI * 2);
        ctx.lineTo(22, 2);
        ctx.stroke();

        drawRoundRect(ctx, -28, -46, 56, 15, 7.5);
        ctx.fillStyle = '#2B2118';
        ctx.fill();
        ctx.strokeStyle = '#FFE066';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = '#FFE885';
        ctx.font = '900 7.2px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✨COFFEE BREW✨', 0, -38.2);
      } else if (spot.id === 'pagoda_fountain') {
        // ⛲ 미니 돌탑 수경 분수 & 이끼 테라리움
        ctx.fillStyle = '#5C6773';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0, -3, 21, 10.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#74C0FC';
        ctx.beginPath();
        ctx.ellipse(0, -4.5, 17, 7.8, 0, 0, Math.PI * 2);
        ctx.fill();
        // 초록 이끼 & 마이산 미니 돌탑
        ctx.fillStyle = '#52B788';
        ctx.beginPath();
        ctx.arc(-9, -6, 4.2, 0, Math.PI * 2);
        ctx.arc(10, -5, 3.6, 0, Math.PI * 2);
        ctx.fill();
        for (let t = 0; t < 4; t++) {
          drawRoundRect(ctx, -(8 - t * 1.5), -9 - t * 5.2, (8 - t * 1.5) * 2, 5, 2);
          ctx.fillStyle = '#ADB5BD';
          ctx.fill();
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
        // 분수 물방울 파동
        const rip = ((ts * 0.0014) % 1);
        ctx.strokeStyle = `rgba(255, 255, 255, ${(1 - rip).toFixed(2)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(0, -4.5, 5 + rip * 10, 2 + rip * 4, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (spot.id === 'golden_bureung') {
        // 👑 황금 커피부릉 루프탑 랜드마크 조형물 (24K 순금 미니 트럭 + 대리석 좌대!)
        const gPulse = 0.35 + 0.2 * Math.sin(ts * 0.005);
        const rad = ctx.createRadialGradient(0, -22, 4, 0, -22, 36);
        rad.addColorStop(0, `rgba(255, 224, 92, ${gPulse.toFixed(2)})`);
        rad.addColorStop(1, 'rgba(255, 196, 30, 0)');
        ctx.fillStyle = rad;
        ctx.beginPath();
        ctx.arc(0, -22, 36, 0, Math.PI * 2);
        ctx.fill();

        // 화이트 마블 좌대
        drawRoundRect(ctx, -22, -9, 44, 12, 4);
        ctx.fillStyle = '#F8F6F0';
        ctx.fill();
        ctx.strokeStyle = '#D99B16';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // 24K 황금 커피부릉 트럭 본체
        drawRoundRect(ctx, -17, -27, 24, 17, 4);
        ctx.fillStyle = '#FFD43B';
        ctx.fill();
        ctx.strokeStyle = '#7C4D00';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        drawRoundRect(ctx, 5, -22, 11, 12, 3);
        ctx.fillStyle = '#FCC419';
        ctx.fill();
        ctx.stroke();
        // 바퀴 2개 & 왕관 엠블럼
        [-9, 10].forEach((wx) => {
          ctx.fillStyle = '#343A40';
          ctx.beginPath();
          ctx.arc(wx, -9.5, 3.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFE066';
          ctx.beginPath();
          ctx.arc(wx, -9.5, 1.6, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.font = '900 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('👑', -5, -30);
      }

      ctx.restore();
    }
  };

  global.CBInterior = InteriorRoom;
})(window);
