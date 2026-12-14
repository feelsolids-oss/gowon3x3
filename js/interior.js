// ============================================================================
// js/interior.js — 아이러브커피 감성 손그림 수채화 2.5D 실내 로스팅·바(1층) & 루프탑 테라스(2층) 엔진
// (1층·2층 100% 통일된 손그림 수채화 일러스트 배경 + 설비·테라스 소품 자동 누끼 스프라이트 합성 + 실시간 애니메이션)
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

  // 16:9 고해상도 논리 캔버스 (interior_room_base.jpg & interior_2f_base.jpg와 1:1 비율 매칭)
  const LOGICAL_W = 640;
  const LOGICAL_H = 360;
  const ASSET_VER = '20261209d';

  // ==================== 1층 5대 바리스타 설비 배치 앵커 ====================
  const EQUIP_STATIONS = [
    {
      id: 'brewing',
      zoneLabel: '브루잉 & 콜드브루 바',
      spritePath: 'assets/interior_eq_brewing.webp',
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
      spritePath: 'assets/interior_eq_grinder.webp',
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
      spritePath: 'assets/interior_eq_espresso.webp',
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
      spritePath: 'assets/interior_eq_roaster.webp',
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
      spritePath: 'assets/interior_eq_deli.webp',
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

  // ==================== 2층 전용 10대 설비 수채화 스프라이트 스테이션 (interior_2f_base.webp 정밀 매칭) ====================
  const FLOOR2_STATIONS = [
    {
      id: 'aging_cellar',
      zoneLabel: '원두 셀러',
      spritePath: 'assets/f2_eq_cellar.webp',
      x: 358,
      y: 146,
      baseW: 66,
      baseH: 76,
      flipX: false,
      hitR: 28,
      steamOffset: null
    },
    {
      id: 'salad_prep_bar',
      zoneLabel: '콜드 프렙 바',
      spritePath: 'assets/f2_eq_prep.webp',
      x: 204,
      y: 168,
      baseW: 78,
      baseH: 72,
      flipX: true,
      hitR: 30,
      steamOffset: null
    },
    {
      id: 'siphon_station',
      zoneLabel: '골드 사이폰 바',
      spritePath: 'assets/f2_eq_siphon.webp',
      x: 310,
      y: 178,
      baseW: 62,
      baseH: 62,
      flipX: false,
      hitR: 28,
      steamOffset: { x: 0, y: -52 }
    },
    {
      id: 'baking_oven',
      zoneLabel: '컨벡션 오븐',
      spritePath: 'assets/f2_eq_oven.webp',
      x: 144,
      y: 204,
      baseW: 72,
      baseH: 76,
      flipX: false,
      hitR: 30,
      steamOffset: { x: 4, y: -62 }
    },
    {
      id: 'coldbrew_tower',
      zoneLabel: '콜드브루 타워',
      spritePath: 'assets/f2_eq_coldbrew.webp',
      x: 242,
      y: 204,
      baseW: 62,
      baseH: 66,
      flipX: true,
      hitR: 28,
      steamOffset: null
    },
    {
      id: 'nitro_tap_bar',
      zoneLabel: '루프탑 나이트로 바',
      spritePath: 'assets/f2_eq_nitro.webp',
      x: 444,
      y: 190,
      baseW: 70,
      baseH: 66,
      flipX: false,
      hitR: 30,
      steamOffset: null
    },
    {
      id: 'pourover_robot',
      zoneLabel: '푸어오버 로봇',
      spritePath: 'assets/f2_eq_pourover.webp',
      x: 366,
      y: 210,
      baseW: 64,
      baseH: 62,
      flipX: false,
      hitR: 28,
      steamOffset: { x: -4, y: -46 }
    },
    {
      id: 'hongsam_ade_machine',
      zoneLabel: '홍삼·에이드기',
      spritePath: 'assets/f2_eq_ade.webp',
      x: 416,
      y: 242,
      baseW: 64,
      baseH: 62,
      flipX: false,
      hitR: 28,
      steamOffset: null
    },
    {
      id: 'gelato_showcase',
      zoneLabel: '젤라또 쇼케이스',
      spritePath: 'assets/f2_eq_gelato.webp',
      x: 466,
      y: 284,
      baseW: 80,
      baseH: 76,
      flipX: false,
      hitR: 34,
      steamOffset: null
    },
    {
      id: 'tube_hifi_system',
      zoneLabel: '진공관 사운드',
      spritePath: 'assets/f2_eq_hifi.webp',
      x: 170,
      y: 340,
      baseW: 80,
      baseH: 74,
      flipX: false,
      hitR: 32,
      steamOffset: null,
      musicNote: true
    }
  ];

  // ==================== 2층 야외 테라스 감성 소품 10종 수채화 스프라이트 스팟 ====================
  const TERRACE_DECOR_SPOTS = [
    {
      id: 'maisan_telescope',
      spritePath: 'assets/f2_dec_telescope.webp',
      x: 486,
      y: 126,
      baseW: 64,
      baseH: 64,
      flipX: false,
      hitR: 26
    },
    {
      id: 'gold_neon_arch',
      spritePath: 'assets/f2_dec_arch.webp',
      x: 432,
      y: 146,
      baseW: 74,
      baseH: 76,
      flipX: false,
      hitR: 28
    },
    {
      id: 'season_tree_pot',
      spritePath: 'assets/f2_dec_tree.webp',
      x: 546,
      y: 154,
      baseW: 68,
      baseH: 68,
      flipX: false,
      hitR: 28
    },
    {
      id: 'pagoda_fountain',
      spritePath: 'assets/f2_dec_fountain.webp',
      x: 604,
      y: 184,
      baseW: 62,
      baseH: 54,
      flipX: false,
      hitR: 26
    },
    {
      id: 'parasol_rattan',
      spritePath: 'assets/f2_dec_parasol.webp',
      x: 508,
      y: 202,
      baseW: 86,
      baseH: 86,
      flipX: false,
      hitR: 32
    },
    {
      id: 'golden_bureung',
      spritePath: 'assets/f2_dec_bureung.webp',
      x: 592,
      y: 236,
      baseW: 70,
      baseH: 70,
      flipX: false,
      hitR: 28
    },
    {
      id: 'ethanol_firepit',
      spritePath: 'assets/f2_dec_firepit.webp',
      x: 528,
      y: 254,
      baseW: 76,
      baseH: 70,
      flipX: false,
      hitR: 30
    },
    {
      id: 'wildflower_bed',
      spritePath: 'assets/f2_dec_flowerbed.webp',
      x: 568,
      y: 294,
      baseW: 76,
      baseH: 56,
      flipX: false,
      hitR: 28
    },
    {
      id: 'cloud_sunbed',
      spritePath: 'assets/f2_dec_sunbed.webp',
      x: 352,
      y: 340,
      baseW: 80,
      baseH: 70,
      flipX: false,
      hitR: 32
    },
    {
      id: 'egg_swing_chair',
      spritePath: 'assets/f2_dec_swing.webp',
      x: 422,
      y: 344,
      baseW: 70,
      baseH: 76,
      flipX: false,
      hitR: 30
    }
  ];

  // 1층 홀 테이블 손님 머리 위 좌표
  const GUEST_TABLE_ANCHORS = [
    { x: 84, y: 264 },
    { x: 262, y: 276 },
    { x: 362, y: 294 }
  ];

  // 2층 홀 & 루프탑 테이블 손님 머리 위 좌표
  const GUEST_ANCHORS_2F = [
    { x: 262, y: 280 },
    { x: 506, y: 176 },
    { x: 522, y: 228 },
    { x: 428, y: 310 }
  ];

  // 1층·2층 일러스트 속 2명의 바리스타 위치 (말풍선 번갈아 표시)
  const BARISTA_ANCHORS = [
    { x: 300, y: 110 },
    { x: 404, y: 150 }
  ];

  const BARISTA_ANCHORS_2F = [
    { x: 298, y: 108 },
    { x: 404, y: 156 }
  ];

  // 1층 가랜드 전구 & 펜던트 조명 발광 좌표
  const FAIRY_BULBS = [
    { x: 375, y: 8 }, { x: 404, y: 20 }, { x: 432, y: 31 },
    { x: 460, y: 45 }, { x: 488, y: 61 }, { x: 516, y: 78 },
    { x: 544, y: 96 }, { x: 568, y: 116 }, { x: 580, y: 132 }
  ];

  // 2층 우드월 가랜드 전구 & 펜던트 조명 발광 좌표
  const FAIRY_BULBS_2F = [
    { x: 350, y: 8 }, { x: 366, y: 14 }, { x: 382, y: 22 },
    { x: 348, y: 36 }, { x: 348, y: 62 }, { x: 348, y: 88 }
  ];

  const PENDANTS = [
    { x: 154, y: 108 },
    { x: 258, y: 55 }
  ];

  const PENDANTS_2F = [
    { x: 153, y: 102 },
    { x: 257, y: 48 }
  ];

  const BARISTA_LINES = [
    '신선한 원두 볶는 중! ☕',
    '진안고원 스페셜티 한 잔~ ✨',
    '고소한 크레마가 듬뿍! 💛',
    '마이산 풍경과 향긋한 커피!',
    '브런치랑 커피 환상 궁합! 🥪'
  ];

  const SECOND_FLOOR_LINES = [
    '계단 올라오면 마이산 뷰 루프탑! 🏔️',
    '폴딩도어 너머 바람이 상쾌해요 🌤️',
    '워터드립과 골드 사이폰 향기 솔솔~ ☕',
    '갓 구운 크루아상과 수제 젤라또! 🥐',
    '불멍 보며 마시는 나이트로 콜드브루 🔥',
    '진공관 음악 흐르는 2층 테라스 맛집 🎶'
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

      // 외곽에서 연결된 밝은 흰 배경만 투명화 (내부 하얀 커피잔·마블·크림 파라솔·빈백은 100% 보존!)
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

    // 일러스트 에셋 캐시 (1층 + 2층 배경 및 25종 수채화 누끼 스프라이트)
    bgImg: null,
    bgReady: false,
    bg2FImg: null,
    bg2FReady: false,
    spriteMap: {}, // { [id]: HTMLCanvasElement }
    lazy2FLoaded: false,

    // 애니메이션 상태
    baristaSpeech: '신선한 원두 볶는 중! ☕',
    baristaSpeechTimer: 4.5,
    baristaSpeakerIdx: 0,
    baristaLineIdx: 0,
    floatEffects: [],
    popAnims: {},
    inspectBubble: null,
    liveLoungeBubble: null,
    hitZones: [],
    guestTickAccum: 0,
    surpriseTickAccum: 0,

    init(canvasEl, callbacks = {}) {
      this.canvas = canvasEl;
      if (!canvasEl) return;
      this.ctx = canvasEl.getContext('2d');
      this.callbacks = callbacks || {};

      // 실내 1F/2F 고용량 에셋은 실제 실내 바 탭 진입 시점에 지연 로드(초기 부팅 부하 단축)

      canvasEl.addEventListener('pointerdown', (e) => this.handlePointerDown(e));
      window.addEventListener('resize', () => {
        if (this.active) this.resizeCanvas();
      });
      this.resizeCanvas();
    },

    preloadAssets() {
      this.ensure1FAssetsLoaded();
    },

    ensure1FAssetsLoaded() {
      if (this.lazy1FLoaded) return;
      this.lazy1FLoaded = true;

      // 1) 1층 손그림 아이소메트릭 실내 배경 + 5대 설비 지연 로드
      const bg = new Image();
      bg.decoding = 'async';
      bg.onload = () => {
        this.bgImg = bg;
        this.bgReady = true;
      };
      bg.src = `assets/interior_room_base.webp?v=${ASSET_VER}`;

      EQUIP_STATIONS.forEach((st) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          this.spriteMap[st.id] = buildCutoutCanvas(img);
        };
        img.src = `${st.spritePath}?v=${ASSET_VER}`;
      });
    },

    ensure2FSpritesLoaded() {
      if (this.lazy2FLoaded) return;
      this.lazy2FLoaded = true;

      const bg2 = new Image();
      bg2.decoding = 'async';
      bg2.onload = () => {
        this.bg2FImg = bg2;
        this.bg2FReady = true;
      };
      bg2.src = `assets/interior_2f_base.webp?v=${ASSET_VER}`;

      [...FLOOR2_STATIONS, ...TERRACE_DECOR_SPOTS].forEach((item) => {
        if (!item.spritePath) return;
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          this.spriteMap[item.id] = buildCutoutCanvas(img);
        };
        img.src = `${item.spritePath}?v=${ASSET_VER}`;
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
      if (this.active === next && Boolean(this.rafId) === next) return;
      this.active = next;
      if (next) {
        this.ensure1FAssetsLoaded();
        if (this.currentFloor === 2) {
          this.ensure2FSpritesLoaded();
        }
        this.resizeCanvas();
        this.lastTs = performance.now();
        if (!this.rafId) {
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
        }
      } else if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    },

    pause() {
      this.setActive(false);
    },

    resume() {
      this.setActive(true);
    },

    setFloor(floorNum) {
      const next = Number(floorNum) === 2 ? 2 : 1;
      if (next === 2) {
        this.ensure2FSpritesLoaded();
      }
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

    // 설비(1층·2층) 설치·승급 시 Pop 바운스 + 황금 별빛·향기 연기 폭죽 연출
    triggerPop(equipId, newLevel) {
      this.popAnims[equipId] = { t: 0 };
      const map2F = FLOOR2_EQUIPMENT_MAP || SECOND_FLOOR_ITEM_MAP;
      const is2F = this.currentFloor === 2 && map2F && map2F[equipId];
      const st = is2F
        ? FLOOR2_STATIONS.find((s) => s.id === equipId)
        : EQUIP_STATIONS.find((s) => s.id === equipId);
      if (!st) return;
      const px = st.x;
      const py = st.y - st.baseH * 0.42;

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
      const px = spot ? spot.x : 512;
      const py = spot ? spot.y - spot.baseH * 0.42 : 196;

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
        if (d <= hz.r && (hz.kind === 'surprise_spot' || d < bestDist)) {
          best = hz;
          bestDist = d;
          if (hz.kind === 'surprise_spot') break;
        }
      }

      if (!best) {
        this.inspectBubble = null;
        return;
      }

      if (best.kind === 'surprise_spot' && State.claimSurpriseBeanSpot) {
        const res = State.claimSurpriseBeanSpot();
        if (res && res.ok) {
          for (let i = 0; i < 20; i++) {
            const ang = (Math.PI * 2 * i) / 20 + (Math.random() - 0.5) * 0.25;
            const spd = 34 + Math.random() * 54;
            this.floatEffects.push({
              x: best.x + (Math.random() - 0.5) * 16,
              y: best.y - 12,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 32,
              life: 0,
              maxLife: 0.85 + Math.random() * 0.35,
              kind: i % 3 === 0 ? 'coin' : 'sparkle',
              color: i % 2 === 0 ? '#ffd43b' : '#b07239',
              size: 6 + Math.random() * 4
            });
          }
          if (this.callbacks.onSurpriseBeans) {
            this.callbacks.onSurpriseBeans(res.beansAdded, res.variant);
          }
        }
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

      this.baristaSpeechTimer -= dt;
      if (this.baristaSpeechTimer <= 0) {
        this.baristaSpeechTimer = 4.6 + Math.random() * 2.2;
        this.baristaSpeakerIdx = (this.baristaSpeakerIdx + 1) % 2;
        if (is2F) {
          if ((sf.totalLevel || 0) === 0 && (sf.decorOwnedCount || 0) === 0) {
            this.baristaSpeech = '2층 카운터와 루프탑 테라스를 꾸며봐요! 🌤️';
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
      const activeTotalLv = is2F ? (sf.totalLevel || 0) * 0.55 + (sf.decorOwnedCount || 0) * 1.6 : ib.totalLevel;
      const interval = Math.max(1.05, 2.6 - activeTotalLv * 0.045);
      if (this.guestTickAccum >= interval) {
        this.guestTickAccum = 0;
        const pool = is2F ? GUEST_ANCHORS_2F : GUEST_TABLE_ANCHORS;
        const pick = pool[Math.floor(Math.random() * pool.length)];
        const isHeart = Math.random() < 0.65;
        this.floatEffects.push({
          x: pick.x + (Math.random() - 0.5) * 28,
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
      if (this.liveLoungeBubble && ts - this.liveLoungeBubble.startTs >= this.liveLoungeBubble.durationMs) {
        this.liveLoungeBubble = null;
      }

      this.surpriseTickAccum += dt;
      if (this.surpriseTickAccum >= 1.0) {
        this.surpriseTickAccum = 0;
        if (State.tickSurpriseBeanSpot) {
          State.tickSurpriseBeanSpot(Date.now());
        }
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

      // 1. 1층 손그림 수채화 실내 룸 배경 일러스트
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
      this.drawAtmosphereAndLights(
        ctx,
        ts,
        wv,
        Boolean((ms && ms.isNeonSignUnlocked) || ib.isMasterFlagship),
        FAIRY_BULBS,
        PENDANTS
      );

      // 3. 1층 5대 설비 스테이션 (Lv.0 [+ 설치] 핀 <-> Lv.1~5 손그림 누끼 스프라이트 합성)
      this.hitZones = [];
      const sorted = [...EQUIP_STATIONS].sort((a, b) => a.drawOrder - b.drawOrder);
      sorted.forEach((st) => {
        const lv = (ib.levels && ib.levels[st.id]) || 0;
        this.drawEquipmentStation(ctx, st, lv, ts, false);
      });

      // 4. 떠다니는 하트·골드·별빛 파티클
      this.drawFloatEffects(ctx);

      // 5. 바리스타 말풍선 & 실시간 라운지 말풍선 & 터치한 설비 등급 말풍선
      this.drawBaristaSpeech(ctx, ts, BARISTA_ANCHORS);
      this.drawLiveLoungeBubble(ctx, ts, false);
      if (this.inspectBubble) {
        this.drawInspectBubble(ctx, this.inspectBubble);
      }

      ctx.restore();
    },

    // ==================== 2층 루프탑 & 야외 테라스 손그림 수채화 렌더러 ====================
    renderSecondFloor(ctx, ts, wv, sf) {
      this.ensure2FSpritesLoaded();
      const levels = (sf && sf.levels) || {};
      const placedDecors = (sf && sf.placedDecors) || {};
      const activeFloor = (sf && sf.activeFloor) || 'wood_basic';
      const activeRailing = (sf && sf.activeRailing) || 'iron_basic';
      const isNight = Boolean(wv && wv.timePhase === 'night');
      const isRain = Boolean(wv && wv.weather === 'RAIN');
      const isSnow = Boolean(wv && wv.weather === 'SNOW');

      // 1. 1층과 100% 동일 화풍의 손그림 수채화 2층 실내 라운지 & 개방형 루프탑 테라스 베이스 일러스트
      if (this.bg2FReady && this.bg2FImg) {
        ctx.drawImage(this.bg2FImg, 0, 0, LOGICAL_W, LOGICAL_H);
      } else {
        ctx.fillStyle = '#e7cfa9';
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        ctx.fillStyle = '#5c3c24';
        ctx.font = '800 13px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🌤️ 2층 루프탑 & 야외 테라스 불러오는 중...', LOGICAL_W / 2, LOGICAL_H / 2);
      }

      // 2. 카테고리 A: 야외 테라스 바닥재 테마 스킨 (수채화 질감 폴리곤 오버레이) & 난간·조명 테마
      this.draw2FTerraceFloorThemeOverlay(ctx, activeFloor);
      this.draw2FTerraceRailingThemeOverlay(ctx, ts, activeRailing, isNight);

      // 3. 실시간 진안군 날씨(비·함박눈·별빛 야간) & 실내 가랜드·펜던트 조명 연출
      this.draw2FWeatherAndSkyFx(ctx, ts, { isNight, isRain, isSnow });
      this.drawAtmosphereAndLights(
        ctx,
        ts,
        wv,
        Boolean(sf && (sf.isEquipMaster || sf.isDecorMaster)),
        FAIRY_BULBS_2F,
        PENDANTS_2F
      );

      // 4. 깊이(y좌표) 정렬로 2층 전용 10대 설비 + 야외 테라스 감성 소품 10종 수채화 누끼 스프라이트 합성!
      this.hitZones = [];
      const renderItems = [];

      FLOOR2_STATIONS.forEach((st) => {
        const lv = levels[st.id] || 0;
        renderItems.push({
          sortY: st.y,
          draw: () => {
            this.drawEquipmentStation(ctx, st, lv, ts, true);
          }
        });
      });

      TERRACE_DECOR_SPOTS.forEach((spot) => {
        if (!placedDecors[spot.id]) return;
        renderItems.push({
          sortY: spot.y + (spot.id === 'gold_neon_arch' ? -8 : 0),
          draw: () => {
            this.drawTerraceDecorSprite(ctx, spot, ts, isNight);
          }
        });
      });

      renderItems.sort((a, b) => a.sortY - b.sortY);
      renderItems.forEach((it) => it.draw());

      // 4.5. 2층 야외 루프탑 테라스 깜짝 터치 스팟 (🐿️ +30🫘 확정)
      this.drawSurpriseBeanSpotOn2FTerrace(ctx, ts);

      // 5. 떠다니는 하트·골드·별빛 파티클 + 바리스타 말풍선 + 실시간 라운지 말풍선 + 터치 정보 말풍선
      this.drawFloatEffects(ctx);
      this.drawBaristaSpeech(ctx, ts, BARISTA_ANCHORS_2F);
      this.drawLiveLoungeBubble(ctx, ts, true);
      if (this.inspectBubble) {
        this.drawInspectBubble(ctx, this.inspectBubble);
      }
    },

    // 2층 우측 야외 루프탑 테라스 바닥재 테마 오버레이 (interior_2f_base.jpg 테라스 데크 영역에 정밀 클리핑)
    draw2FTerraceFloorThemeOverlay(ctx, activeFloor) {
      if (!activeFloor || activeFloor === 'wood_basic') return;

      // interior_2f_base.jpg 내 개방형 야외 루프탑 우드 데크 정확한 외곽 다각형
      const deckPoly = [
        { x: 428, y: 165 },
        { x: 448, y: 86 },
        { x: 640, y: 192 },
        { x: 640, y: 239 },
        { x: 589, y: 267 }
      ];

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(deckPoly[0].x, deckPoly[0].y);
      for (let i = 1; i < deckPoly.length; i++) {
        ctx.lineTo(deckPoly[i].x, deckPoly[i].y);
      }
      ctx.closePath();
      ctx.clip();

      if (activeFloor === 'white_marble') {
        // 화이트 마블 타일 테라스 (수채화 아이보리 워시 + 아이소메트릭 마블 타일 줄눈 & 골드 결)
        const grad = ctx.createLinearGradient(430, 90, 635, 260);
        grad.addColorStop(0, 'rgba(252, 249, 242, 0.84)');
        grad.addColorStop(0.6, 'rgba(242, 236, 226, 0.84)');
        grad.addColorStop(1, 'rgba(228, 220, 208, 0.84)');
        ctx.fillStyle = grad;
        ctx.fillRect(420, 80, 225, 195);

        ctx.strokeStyle = 'rgba(116, 102, 88, 0.36)';
        ctx.lineWidth = 1.1;
        for (let k = -4; k <= 10; k++) {
          ctx.beginPath();
          ctx.moveTo(430 + k * 24, 82);
          ctx.lineTo(350 + k * 24, 228);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(426, 92 + k * 18);
          ctx.lineTo(644, 212 + k * 18);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(204, 174, 106, 0.38)';
        ctx.lineWidth = 1.2;
        [
          [462, 126, 512, 148],
          [524, 168, 582, 196],
          [495, 204, 558, 232]
        ].forEach(([x1, y1, x2, y2]) => {
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.quadraticCurveTo((x1 + x2) / 2 + 6, (y1 + y2) / 2 - 4, x2, y2);
          ctx.stroke();
        });
      } else if (activeFloor === 'basalt_lawn') {
        // 진안 고원 현무암 & 잔디 가든 데크 (파스텔 수채화 잔디 + 손그림 현무암 디딤석)
        const grad = ctx.createLinearGradient(430, 90, 635, 260);
        grad.addColorStop(0, 'rgba(126, 176, 108, 0.78)');
        grad.addColorStop(0.6, 'rgba(104, 156, 88, 0.78)');
        grad.addColorStop(1, 'rgba(86, 138, 74, 0.80)');
        ctx.fillStyle = grad;
        ctx.fillRect(420, 80, 225, 195);

        const stones = [
          { x: 462, y: 146, rx: 14, ry: 7.5 },
          { x: 492, y: 164, rx: 15, ry: 8 },
          { x: 524, y: 182, rx: 14, ry: 7.5 },
          { x: 558, y: 202, rx: 16, ry: 8.5 },
          { x: 590, y: 222, rx: 15, ry: 8 },
          { x: 544, y: 148, rx: 13, ry: 7 }
        ];
        stones.forEach((st) => {
          ctx.fillStyle = '#5B626A';
          ctx.strokeStyle = '#3B2B20';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.ellipse(st.x, st.y, st.rx, st.ry, 0.12, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
      } else if (activeFloor === 'royal_teak') {
        // 헤링본 로얄 티크 우드 데크 (깊은 로얄 티크 수채화 톤 + 헤링본 우드결 + 골드 보더)
        ctx.fillStyle = 'rgba(128, 64, 24, 0.34)';
        ctx.fillRect(420, 80, 225, 195);

        ctx.strokeStyle = 'rgba(64, 32, 12, 0.34)';
        ctx.lineWidth = 1.05;
        for (let row = 0; row < 9; row++) {
          for (let col = 0; col < 10; col++) {
            const bx = 434 + col * 22;
            const by = 92 + row * 20 + (col % 2) * 5;
            ctx.beginPath();
            ctx.moveTo(bx - 8, by);
            ctx.lineTo(bx, by - 5);
            ctx.lineTo(bx + 8, by);
            ctx.stroke();
          }
        }
        ctx.strokeStyle = 'rgba(255, 214, 92, 0.72)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }

      // 실내↔테라스 경계 턱 라인 깔끔 복원
      ctx.strokeStyle = '#3B2B20';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(428, 165);
      ctx.lineTo(589, 267);
      ctx.stroke();
      ctx.restore();
    },

    // 2층 야외 테라스 난간 & 스트링 조명 테마 스킨 오버레이 (interior_2f_base.jpg 난간 라인 (448,52)->(640,158) 정밀 매칭)
    draw2FTerraceRailingThemeOverlay(ctx, ts, activeRailing, isNight) {
      if (!activeRailing || activeRailing === 'iron_basic') return;

      const x0 = 448;
      const y0 = 52;
      const x1 = 638;
      const y1 = 158;
      const glowBoost = isNight ? 1.35 : 0.98;

      ctx.save();
      if (activeRailing === 'glass_gold' || activeRailing === 'crystal_star') {
        // 통유리 스카이뷰 패널 + 샴페인 골드 LED 상·하단 라인
        ctx.fillStyle = activeRailing === 'crystal_star'
          ? 'rgba(255, 246, 208, 0.24)'
          : 'rgba(195, 238, 255, 0.28)';
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x1, y1 + 32);
        ctx.lineTo(x0, y0 + 32);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#FFD43B';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.moveTo(x0, y0 + 31);
        ctx.lineTo(x1, y1 + 31);
        ctx.stroke();
      }

      if (activeRailing === 'warm_garland' || activeRailing === 'crystal_star') {
        // 1) 난간을 따라 드리워진 아이비 가랜드 / 크리스탈 알전구
        const count = 9;
        for (let i = 0; i <= count; i++) {
          const t = i / count;
          const bx = x0 + (x1 - x0) * t;
          const by = y0 + (y1 - y0) * t + 5 + Math.sin(t * Math.PI * 4) * 2.5;
          if (activeRailing === 'warm_garland') {
            ctx.fillStyle = '#40916C';
            ctx.beginPath();
            ctx.arc(bx - 3, by - 2, 3.2, 0, Math.PI * 2);
            ctx.arc(bx + 3, by - 1, 2.8, 0, Math.PI * 2);
            ctx.fill();
          }
          const pulse = (0.62 + 0.38 * Math.sin(ts * 0.0042 + i * 0.9)) * glowBoost;
          const r = activeRailing === 'crystal_star' ? 14 : 11;
          const rad = ctx.createRadialGradient(bx, by, 1, bx, by, r);
          rad.addColorStop(0, `rgba(255, 246, 185, ${Math.min(0.95, 0.62 * pulse).toFixed(2)})`);
          rad.addColorStop(1, 'rgba(255, 212, 92, 0)');
          ctx.fillStyle = rad;
          ctx.beginPath();
          ctx.arc(bx, by, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFDF0';
          ctx.beginPath();
          ctx.arc(bx, by, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }

        // 2) 폴딩도어 상단(426, 12)에서 루프탑 하늘(634, 68)로 이어지는 로맨틱 루프탑 상공 스트링 조명!
        const ax = 426;
        const ay = 12;
        const cx = 532;
        const cy = 58;
        const bxEnd = 636;
        const byEnd = 42;
        ctx.strokeStyle = 'rgba(68, 44, 28, 0.72)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(cx, cy, bxEnd, byEnd);
        ctx.stroke();

        const skyBulbs = activeRailing === 'crystal_star' ? 9 : 7;
        for (let b = 1; b <= skyBulbs; b++) {
          const t = b / (skyBulbs + 1);
          const lx = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * cx + t * t * bxEnd;
          const ly = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * cy + t * t * byEnd + 2.5;
          const pulse = (0.6 + 0.4 * Math.sin(ts * 0.0038 + b * 1.2)) * glowBoost;
          const rad = ctx.createRadialGradient(lx, ly, 1, lx, ly, 14);
          rad.addColorStop(0, `rgba(255, 246, 190, ${Math.min(0.95, 0.64 * pulse).toFixed(2)})`);
          rad.addColorStop(1, 'rgba(255, 214, 96, 0)');
          ctx.fillStyle = rad;
          ctx.beginPath();
          ctx.arc(lx, ly, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFDF4';
          ctx.beginPath();
          ctx.arc(lx, ly, 2.4, 0, Math.PI * 2);
          ctx.fill();

          if (activeRailing === 'crystal_star' && b % 2 === 0) {
            ctx.fillStyle = '#FFE885';
            ctx.beginPath();
            ctx.moveTo(lx, ly + 4);
            ctx.lineTo(lx + 2.5, ly + 8);
            ctx.lineTo(lx, ly + 12);
            ctx.lineTo(lx - 2.5, ly + 8);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
      ctx.restore();
    },

    // 2층 창밖 & 루프탑 상공 실시간 진안 날씨 파티클 (비·함박눈·별빛)
    draw2FWeatherAndSkyFx(ctx, ts, env) {
      const { isNight, isRain, isSnow } = env;
      ctx.save();
      if (isNight) {
        for (let i = 0; i < 16; i++) {
          const sx = (i < 6) ? (18 + i * 32) : (438 + ((i * 29) % 192));
          const sy = 8 + ((i * 23) % 64);
          const tw = 0.35 + 0.65 * Math.sin(ts * 0.0032 + i * 1.4);
          ctx.fillStyle = `rgba(255, 250, 218, ${tw.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, i % 3 === 0 ? 1.9 : 1.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (isRain) {
        ctx.strokeStyle = 'rgba(215, 238, 255, 0.58)';
        ctx.lineWidth = 1.2;
        for (let i = 0; i < 22; i++) {
          const rx = 434 + ((i * 31 + ts * 0.12) % 200);
          const ry = 6 + ((i * 43 + ts * 0.34) % 195);
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 4.5, ry + 11);
          ctx.stroke();
        }
      } else if (isSnow) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
        for (let i = 0; i < 22; i++) {
          const sx = 434 + ((i * 37 + Math.sin(ts * 0.0016 + i) * 10) % 200);
          const sy = 6 + ((i * 41 + ts * 0.05) % 198);
          ctx.beginPath();
          ctx.arc(sx, sy, (i % 2) + 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    },

    drawAtmosphereAndLights(ctx, ts, wv, neonOn, bulbsList, pendantsList) {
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

      const glowBoost = wv.timePhase === 'night' || wv.weather === 'RAIN' ? 1.35 : 0.95;
      (bulbsList || FAIRY_BULBS).forEach((b, idx) => {
        const pulse = (0.55 + 0.45 * Math.sin(ts * 0.0032 + idx * 0.9)) * glowBoost;
        const rad = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, 14);
        rad.addColorStop(0, `rgba(255, 245, 175, ${Math.min(0.85, 0.52 * pulse).toFixed(2)})`);
        rad.addColorStop(1, 'rgba(255, 220, 110, 0)');
        ctx.fillStyle = rad;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 14, 0, Math.PI * 2);
        ctx.fill();
      });

      (pendantsList || PENDANTS).forEach((p, idx) => {
        const pulse = 0.8 + 0.2 * Math.sin(ts * 0.0025 + idx);
        const rad = ctx.createRadialGradient(p.x, p.y + 4, 2, p.x, p.y + 24, 52);
        rad.addColorStop(0, `rgba(255, 236, 158, ${(0.34 * pulse * glowBoost).toFixed(2)})`);
        rad.addColorStop(1, 'rgba(255, 214, 110, 0)');
        ctx.fillStyle = rad;
        ctx.beginPath();
        ctx.arc(p.x, p.y + 24, 52, 0, Math.PI * 2);
        ctx.fill();
      });

      if (neonOn) {
        const nx = this.currentFloor === 2 ? 382 : 462;
        const ny = this.currentFloor === 2 ? 68 : 88;
        const nPulse = 0.72 + 0.28 * Math.sin(ts * 0.005);
        const nGrad = ctx.createRadialGradient(nx, ny, 10, nx, ny, 96);
        nGrad.addColorStop(0, `rgba(255, 224, 102, ${(0.32 * nPulse).toFixed(2)})`);
        nGrad.addColorStop(1, 'rgba(255, 184, 40, 0)');
        ctx.fillStyle = nGrad;
        ctx.beginPath();
        ctx.arc(nx, ny, 96, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },

    // 1층·2층 공용 손그림 누끼 설비 스테이션 렌더링 (1층과 100% 동일한 그림자·스케일·오라·레벨 배지!)
    drawEquipmentStation(ctx, st, lv, ts, isCompact2F = false) {
      this.hitZones.push({
        kind: 'equip',
        id: st.id,
        x: st.x,
        y: st.y - (lv === 0 ? 18 : st.baseH * 0.42),
        r: st.hitR,
        lv
      });

      if (lv === 0) {
        this.drawEmptySlotPin(ctx, st, ts, isCompact2F);
        return;
      }

      const lvScales = isCompact2F
        ? [0, 0.82, 0.88, 0.94, 1.0, 1.06]
        : [0, 0.78, 0.86, 0.94, 1.01, 1.07];
      const lvScale = lvScales[Math.min(5, Math.max(1, lv))];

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
      ctx.ellipse(0, -4, drawW * 0.36, Math.max(7, drawH * 0.12), 0, 0, Math.PI * 2);
      ctx.fill();

      // Lv.5 마스터 황금 오라 후광
      if (lv >= 5) {
        const pulse = 0.28 + 0.16 * Math.sin(ts * 0.005 + st.x);
        const rad = ctx.createRadialGradient(0, -drawH * 0.44, 6, 0, -drawH * 0.44, drawW * 0.58);
        rad.addColorStop(0, `rgba(255, 224, 102, ${pulse.toFixed(2)})`);
        rad.addColorStop(1, 'rgba(255, 224, 102, 0)');
        ctx.fillStyle = rad;
        ctx.beginPath();
        ctx.arc(0, -drawH * 0.44, drawW * 0.58, 0, Math.PI * 2);
        ctx.fill();
      }

      // 손그림 수채화 누끼 스프라이트 렌더
      const cutout = this.spriteMap[st.id];
      if (cutout) {
        const aspect = cutout.width / cutout.height;
        let rw = drawW;
        let rh = drawW / aspect;
        if (rh > drawH * 1.14) {
          rh = drawH * 1.14;
          rw = rh * aspect;
        }
        ctx.save();
        if (st.flipX) ctx.scale(-1, 1);
        ctx.drawImage(cutout, -rw / 2, -rh, rw, rh);
        ctx.restore();
      }

      // 살아 숨 쉬는 장비별 스팀/음표/반짝임 이펙트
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
      if (st.musicNote) {
        const nPh = (ts * 0.00085) % 1;
        ctx.save();
        ctx.globalAlpha = Math.sin(nPh * Math.PI) * 0.9;
        ctx.fillStyle = lv >= 5 ? '#ffd43b' : '#5c3310';
        ctx.font = '900 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('♫', Math.sin(nPh * 5) * 9, -drawH * 0.85 - nPh * 18);
        ctx.restore();
      }
      if (lv >= 5) {
        for (let i = 0; i < 2; i++) {
          const ph = ((ts * 0.0009 + i * 0.5) % 1);
          const sx = (i === 0 ? -1 : 1) * drawW * 0.34;
          const sy = -drawH * 0.3 - ph * 26;
          const sz = 4.2 * Math.sin(ph * Math.PI);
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

      // 1층과 100% 동일한 레벨 미니 캡슐
      const pillTxt = lv >= 5 ? '👑Lv.5' : `Lv.${lv}`;
      ctx.font = isCompact2F ? '900 8px "Noto Sans KR", sans-serif' : '900 8.5px "Noto Sans KR", sans-serif';
      const tw = ctx.measureText(pillTxt).width + (isCompact2F ? 9 : 10);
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

    // 2층 야외 테라스 감성 소품 10종 손그림 수채화 누끼 스프라이트 + 생동감 이펙트
    drawTerraceDecorSprite(ctx, spot, ts, isNight) {
      this.hitZones.push({
        kind: 'decor',
        id: spot.id,
        x: spot.x,
        y: spot.y - spot.baseH * 0.42,
        r: spot.hitR,
        lv: 1
      });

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

      // 접지 부드러운 그림자
      ctx.fillStyle = 'rgba(54, 32, 16, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, -3, spot.baseW * 0.36, Math.max(7, spot.baseH * 0.12), 0, 0, Math.PI * 2);
      ctx.fill();

      // 소품별 따뜻한 조명 오라 (불멍 파이어핏 / 골드 네온 아치 / 황금 커피부릉)
      if (spot.id === 'ethanol_firepit') {
        const fPulse = 0.72 + 0.28 * Math.sin(ts * 0.012);
        const fR = isNight ? 48 : 34;
        const rad = ctx.createRadialGradient(2, -spot.baseH * 0.34, 3, 2, -spot.baseH * 0.34, fR);
        rad.addColorStop(0, `rgba(255, 168, 48, ${(isNight ? 0.62 : 0.38 * fPulse).toFixed(2)})`);
        rad.addColorStop(1, 'rgba(255, 110, 20, 0)');
        ctx.fillStyle = rad;
        ctx.beginPath();
        ctx.arc(2, -spot.baseH * 0.34, fR, 0, Math.PI * 2);
        ctx.fill();
      } else if (spot.id === 'gold_neon_arch' || spot.id === 'golden_bureung') {
        const gPulse = 0.68 + 0.32 * Math.sin(ts * 0.005 + spot.x);
        const rad = ctx.createRadialGradient(0, -spot.baseH * 0.5, 4, 0, -spot.baseH * 0.5, 42);
        rad.addColorStop(0, `rgba(255, 224, 96, ${(0.38 * gPulse).toFixed(2)})`);
        rad.addColorStop(1, 'rgba(255, 196, 40, 0)');
        ctx.fillStyle = rad;
        ctx.beginPath();
        ctx.arc(0, -spot.baseH * 0.5, 42, 0, Math.PI * 2);
        ctx.fill();
      }

      const cutout = this.spriteMap[spot.id];
      if (cutout) {
        const aspect = cutout.width / cutout.height;
        let rw = spot.baseW;
        let rh = spot.baseW / aspect;
        if (rh > spot.baseH * 1.15) {
          rh = spot.baseH * 1.15;
          rw = rh * aspect;
        }
        ctx.save();
        if (spot.id === 'egg_swing_chair') {
          // 스윙체어 살랑살랑 흔들림 연출
          ctx.translate(0, -rh * 0.92);
          ctx.rotate(Math.sin(ts * 0.0026) * 0.032);
          ctx.translate(0, rh * 0.92);
        }
        if (spot.flipX) ctx.scale(-1, 1);
        ctx.drawImage(cutout, -rw / 2, -rh, rw, rh);
        ctx.restore();
      }

      // 불멍 불티 / 황금 커피부릉 반짝임 / 벚꽃잎 디테일
      if (spot.id === 'ethanol_firepit') {
        for (let i = 0; i < 3; i++) {
          const ph = ((ts * 0.0014 + i * 0.33) % 1);
          const ex = 2 + Math.sin(ts * 0.008 + i * 2) * 5;
          const ey = -spot.baseH * 0.34 - ph * 20;
          ctx.fillStyle = `rgba(255, 216, 82, ${(1 - ph).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(ex, ey, 1.8 * (1 - ph * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (spot.id === 'golden_bureung') {
        for (let i = 0; i < 2; i++) {
          const ph = ((ts * 0.001 + i * 0.5) % 1);
          const sx = (i === 0 ? -1 : 1) * 20;
          const sy = -spot.baseH * 0.45 - ph * 22;
          const sz = 4.2 * Math.sin(ph * Math.PI);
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

      ctx.restore();
    },

    drawEmptySlotPin(ctx, st, ts, isCompact2F = false) {
      const bob = Math.sin(ts * 0.0042 + st.x * 0.05) * (isCompact2F ? 2.8 : 3.5);

      ctx.save();
      ctx.translate(st.x, st.y - 6);
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(122, 74, 32, 0.65)';
      ctx.fillStyle = 'rgba(255, 232, 152, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, isCompact2F ? 16 : 22, isCompact2F ? 7.5 : 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      const py = (isCompact2F ? -18 : -22) + bob;
      const bw = isCompact2F ? 42 : 48;
      const bh = isCompact2F ? 17 : 20;
      drawRoundRect(ctx, -bw / 2, py - bh / 2, bw, bh, bh / 2);
      ctx.fillStyle = 'rgba(255, 251, 236, 0.95)';
      ctx.fill();
      ctx.strokeStyle = '#b9721e';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-3.5, py + bh / 2 - 1);
      ctx.lineTo(3.5, py + bh / 2 - 1);
      ctx.lineTo(0, py + bh / 2 + 4.5);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 251, 236, 0.95)';
      ctx.fill();
      ctx.strokeStyle = '#b9721e';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      ctx.fillStyle = '#5c3310';
      ctx.font = isCompact2F ? '900 8.5px "Noto Sans KR", sans-serif' : '900 9.5px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+ 설치', 0, py + 0.5);

      ctx.font = isCompact2F ? '800 7.2px "Noto Sans KR", sans-serif' : '800 8px "Noto Sans KR", sans-serif';
      const zw = ctx.measureText(st.zoneLabel).width + (isCompact2F ? 8 : 10);
      drawRoundRect(ctx, -zw / 2, 6, zw, 12, 6);
      ctx.fillStyle = 'rgba(42, 26, 16, 0.74)';
      ctx.fill();
      ctx.fillStyle = '#fff3d2';
      ctx.fillText(st.zoneLabel, 0, 12.2);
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

    drawBaristaSpeech(ctx, ts, anchors = BARISTA_ANCHORS) {
      if (this.inspectBubble || !this.baristaSpeech) return;
      const anchor = anchors[this.baristaSpeakerIdx] || anchors[0];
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

    showLiveLoungeBubble(badgeLabel, nickname, messageText, isNpc = false) {
      if (State.get && State.get().chatBubbleEnabled === false) return;
      const cleanMsg = String(messageText || '').trim().slice(0, 35);
      if (!cleanMsg) return;
      const prefix = badgeLabel ? `[${badgeLabel}] ` : '';
      const nick = String(nickname || '이웃').trim().slice(0, 12);
      const fullText = `${prefix}${nick}: ${cleanMsg}`;

      const anchors1F = [...GUEST_TABLE_ANCHORS, ...BARISTA_ANCHORS];
      const anchors2F = [...GUEST_ANCHORS_2F, ...BARISTA_ANCHORS_2F];
      const a1 = anchors1F[Math.floor(Math.random() * anchors1F.length)];
      const a2 = anchors2F[Math.floor(Math.random() * anchors2F.length)];

      this.liveLoungeBubble = {
        text: fullText,
        isNpc: Boolean(isNpc),
        pos1F: { x: a1.x, y: Math.max(54, a1.y - 26) },
        pos2F: { x: a2.x, y: Math.max(54, a2.y - 28) },
        startTs: performance.now(),
        durationMs: 6000
      };
    },

    drawLiveLoungeBubble(ctx, ts, is2F = false) {
      const b = this.liveLoungeBubble;
      if (!b || (State.get && State.get().chatBubbleEnabled === false)) return;
      const elapsed = ts - b.startTs;
      if (elapsed >= b.durationMs) {
        this.liveLoungeBubble = null;
        return;
      }
      const remain = b.durationMs - elapsed;
      const alpha = elapsed < 220 ? elapsed / 220 : remain < 520 ? Math.max(0, remain / 520) : 1;
      const pos = is2F ? b.pos2F : b.pos1F;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '900 10px "Noto Sans KR", sans-serif';
      const tw = Math.min(286, Math.max(96, Math.ceil(ctx.measureText(b.text).width) + 22));
      const bh = 25;
      const bx = Math.max(tw / 2 + 12, Math.min(LOGICAL_W - tw / 2 - 12, pos.x));
      const by = Math.max(46, pos.y + Math.sin(ts * 0.0045) * 1.8);

      drawRoundRect(ctx, bx - tw / 2, by - bh / 2, tw, bh, 12);
      ctx.fillStyle = 'rgba(255, 252, 236, 0.98)';
      ctx.fill();
      ctx.strokeStyle = b.isNpc ? '#2B8A3E' : '#E67700';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#3B2314';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.text, bx, by + 0.5, tw - 14);
      ctx.restore();
    },

    drawSurpriseBeanSpotOn2FTerrace(ctx, ts) {
      if (!State.getSurpriseBeanSpot) return;
      const spot = State.getSurpriseBeanSpot();
      if (!spot || !spot.active || !spot.variant) return;

      const sx = 556;
      const sy = 216;
      const hop = Math.abs(Math.sin(ts * 0.0052)) * 5.2;
      const pulse = 0.65 + 0.35 * Math.sin(ts * 0.006);

      this.hitZones.unshift({
        kind: 'surprise_spot',
        id: spot.variant.id,
        x: sx,
        y: sy - 16,
        r: 36
      });

      ctx.save();
      ctx.translate(sx, sy);

      const rad = ctx.createRadialGradient(0, 0, 3, 0, 0, 28);
      rad.addColorStop(0, `rgba(255, 220, 88, ${(0.6 * pulse).toFixed(2)})`);
      rad.addColorStop(1, 'rgba(255, 196, 40, 0)');
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 26, 14, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#F59F00';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, 17 + pulse * 3, 9 + pulse * 1.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#FFF9DB';
      ctx.strokeStyle = '#4A2C17';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -14 - hop, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '18px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(spot.variant.icon, 0, -13 - hop);

      const by = -41 - hop * 0.7;
      const bw = 64;
      const bh = 21;
      drawRoundRect(ctx, -bw / 2, by - bh / 2, bw, bh, 10.5);
      ctx.fillStyle = '#FFD43B';
      ctx.fill();
      ctx.strokeStyle = '#5C3306';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#2B1608';
      ctx.font = '900 10.5px "Noto Sans KR", sans-serif';
      ctx.fillText('✨🫘+30', 0, by + 0.6);
      ctx.restore();
    }
  };

  global.CBInterior = InteriorRoom;
})(window);
