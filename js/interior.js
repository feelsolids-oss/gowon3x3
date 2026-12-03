// ============================================================================
// js/interior.js — 아이러브커피 감성 손그림 수채화 2.5D 실내 로스팅·바 룸 엔진
// (외부 데크 화풍과 100% 통일된 일러스트 배경 + 5대 설비 자동 누끼 스프라이트 합성 + 실시간 애니메이션)
// ============================================================================

(function (global) {
  'use strict';

  const { INTERIOR_EQUIPMENT_MAP } = global.CBConfig;
  const State = global.CBState;

  // 16:9 고해상도 논리 캔버스 (interior_room_base.jpg와 1:1 비율 매칭)
  const LOGICAL_W = 640;
  const LOGICAL_H = 360;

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

    // 설비 설치·승급 시 Pop 바운스 + 황금 별빛·향기 연기 폭죽 연출
    triggerPop(equipId, newLevel) {
      this.popAnims[equipId] = { t: 0 };
      const st = EQUIP_STATIONS.find((s) => s.id === equipId);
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

      const def = INTERIOR_EQUIPMENT_MAP[equipId];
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

      const def = INTERIOR_EQUIPMENT_MAP[best.id];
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

      Object.keys(this.popAnims).forEach((id) => {
        this.popAnims[id].t += dt * 1.9;
        if (this.popAnims[id].t >= 1) delete this.popAnims[id];
      });

      // 바리스타 말풍선 순환
      this.baristaSpeechTimer -= dt;
      if (this.baristaSpeechTimer <= 0) {
        this.baristaSpeechTimer = 4.6 + Math.random() * 2.2;
        this.baristaSpeakerIdx = (this.baristaSpeakerIdx + 1) % BARISTA_ANCHORS.length;
        if (ib.totalLevel === 0) {
          this.baristaSpeech = '빈 카운터에 설비를 놓아봐요! ✨';
        } else {
          this.baristaLineIdx = (this.baristaLineIdx + 1) % BARISTA_LINES.length;
          this.baristaSpeech = BARISTA_LINES[this.baristaLineIdx];
        }
      }

      // 손님 테이블 하트·골드 이펙트 생성 (설비 총합 레벨에 따라 활발!)
      this.guestTickAccum += dt;
      const interval = Math.max(1.1, 2.6 - ib.totalLevel * 0.055);
      if (this.guestTickAccum >= interval) {
        this.guestTickAccum = 0;
        const pick = GUEST_TABLE_ANCHORS[Math.floor(Math.random() * GUEST_TABLE_ANCHORS.length)];
        const isHeart = Math.random() < 0.62;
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

      const ib = State.getInteriorBuffs ? State.getInteriorBuffs() : { levels: {}, totalLevel: 0, isMasterFlagship: false };
      const ms = State.getMasterStatus ? State.getMasterStatus() : null;
      const wv = getWeatherVisual();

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
    }
  };

  global.CBInterior = InteriorRoom;
})(window);
