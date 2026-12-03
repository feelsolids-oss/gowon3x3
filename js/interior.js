// ============================================================================
// js/interior.js — 아이러브커피 감성 2.5D 쿼터뷰(아이소메트릭) 실내 로스팅·바 룸 캔버스
// (헤링본 바닥 · 웨인스코팅 벽 · 마이산 창밖 날씨/시간 연동 · 5대 설비 Lv.0~Lv.5 외형 진화)
// ============================================================================

(function (global) {
  'use strict';

  const { INTERIOR_EQUIPMENTS, INTERIOR_EQUIPMENT_MAP } = global.CBConfig;
  const State = global.CBState;

  const LOGICAL_W = 640;
  const LOGICAL_H = 356;

  // 아이소메트릭 투영 상수 (좌벽 u축: 좌하향 / 우벽 v축: 우하향 / 높이 z축: 상향)
  const ORIGIN_X = 292;
  const ORIGIN_Y = 148;
  const TILE_X = 34;
  const TILE_Y = 17;

  function iso(u, v, z = 0) {
    return {
      x: ORIGIN_X + (v - u) * TILE_X,
      y: ORIGIN_Y + (v + u) * TILE_Y - z
    };
  }

  function isoPoly(ctx, pts) {
    ctx.beginPath();
    pts.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
  }

  // 입체 아이소메트릭 직육면체 그리기
  function drawIsoBox(ctx, u1, v1, u2, v2, z1, z2, colors, stroke = '#3c271a', lw = 1.4) {
    const t0 = iso(u1, v1, z2);
    const t1 = iso(u2, v1, z2);
    const t2 = iso(u2, v2, z2);
    const t3 = iso(u1, v2, z2);

    const b1 = iso(u2, v1, z1);
    const b2 = iso(u2, v2, z1);
    const b3 = iso(u1, v2, z1);

    // 좌측 앞면 (u = u2)
    isoPoly(ctx, [t1, t2, b2, b1]);
    ctx.fillStyle = colors.left;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
    }

    // 우측 앞면 (v = v2)
    isoPoly(ctx, [t2, t3, b3, b2]);
    ctx.fillStyle = colors.right;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
    }

    // 윗면 (z = z2)
    isoPoly(ctx, [t0, t1, t2, t3]);
    ctx.fillStyle = colors.top;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
    }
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

  // 5대 설비 고정 배치 좌표 (로스팅 코너 / 카운터 좌 / 중 / 우 / 전면 쇼케이스)
  const EQUIP_STATIONS = [
    { id: 'roaster', u: 4.55, v: 0.92, baseZ: 30, pinZ: 56, hitR: 46, drawOrder: 2 },
    { id: 'grinder', u: 1.55, v: 2.08, baseZ: 32, pinZ: 56, hitR: 34, drawOrder: 1 },
    { id: 'machine', u: 1.55, v: 3.62, baseZ: 32, pinZ: 62, hitR: 42, drawOrder: 1 },
    { id: 'brewing', u: 1.55, v: 5.18, baseZ: 32, pinZ: 58, hitR: 38, drawOrder: 1 },
    { id: 'deli',    u: 3.12, v: 5.45, baseZ: 32, pinZ: 60, hitR: 44, drawOrder: 3 }
  ];

  // 홀 원형 테이블 3세트 및 손님 좌석
  const HALL_TABLES = [
    { u: 4.9, v: 3.15, seats: [{ u: 4.25, v: 2.95, dir: 1 }, { u: 5.5, v: 3.4, dir: -1 }] },
    { u: 5.55, v: 5.35, seats: [{ u: 4.92, v: 5.12, dir: 1 }, { u: 6.15, v: 5.55, dir: -1 }] },
    { u: 3.45, v: 7.15, seats: [{ u: 2.85, v: 6.95, dir: 1 }] }
  ];

  const GUEST_PALETTES = [
    { hair: '#3b2416', top: '#ff8a80', cup: '#fff8e7', style: 'bob' },
    { hair: '#2c221e', top: '#64b5f6', cup: '#ffe082', style: 'short' },
    { hair: '#6d4c41', top: '#aed581', cup: '#fff3e0', style: 'bun' },
    { hair: '#4a2c2a', top: '#ffd54f', cup: '#f8bbd0', style: 'long' }
  ];

  const BARISTA_LINES = [
    '신선한 원두 볶는 중! ☕',
    '진안고원 스페셜티 한 잔~ ✨',
    '고소한 크레마가 듬뿍! 💛',
    '오늘도 향긋한 로스팅 바!',
    '브런치랑 커피 환상 궁합! 🥪'
  ];

  function getWeatherVisual() {
    if (global.CBWeather && typeof global.CBWeather.getVisualState === 'function') {
      return global.CBWeather.getVisualState();
    }
    return { enabled: true, weather: 'CLEAR', timePhase: 'day', isPreview: false };
  }

  const InteriorRoom = {
    canvas: null,
    ctx: null,
    callbacks: {},
    active: false,
    rafId: null,
    lastTs: 0,

    // 애니메이션 상태
    barista: {
      v: 3.5,
      targetV: 3.5,
      waitTimer: 1.6,
      facing: 1,
      speech: '신선한 원두 볶는 중! ☕',
      speechTimer: 4.2,
      lineIdx: 0
    },
    floatEffects: [], // { x, y, vx, vy, life, maxLife, kind: 'heart'|'coin'|'sparkle'|'smoke', color, size }
    popAnims: {},     // { [equipId]: { t: 0..1 } }
    inspectBubble: null, // { equipId, title, label, level, x, y, untilTs }
    hitZones: [],     // [{ id, x, y, r, lv }]
    guestTickAccum: 0,

    init(canvasEl, callbacks = {}) {
      this.canvas = canvasEl;
      if (!canvasEl) return;
      this.ctx = canvasEl.getContext('2d');
      this.callbacks = callbacks || {};

      canvasEl.addEventListener('pointerdown', (e) => this.handlePointerDown(e));
      window.addEventListener('resize', () => {
        if (this.active) this.resizeCanvas();
      });
      this.resizeCanvas();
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

    // 설비 설치/승급 시 해당 위치에 Pop 애니메이션 + 별빛·향기 파티클 폭죽 발사!
    triggerPop(equipId, newLevel) {
      this.popAnims[equipId] = { t: 0 };
      const st = EQUIP_STATIONS.find((s) => s.id === equipId);
      if (!st) return;
      const p = iso(st.u, st.v, st.baseZ + 18);

      // 반짝이는 황금 별빛 & 부드러운 향기 연기
      for (let i = 0; i < 16; i++) {
        const ang = (Math.PI * 2 * i) / 16 + (Math.random() - 0.5) * 0.25;
        const spd = 28 + Math.random() * 44;
        this.floatEffects.push({
          x: p.x + (Math.random() - 0.5) * 14,
          y: p.y + (Math.random() - 0.5) * 10,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 24,
          life: 0,
          maxLife: 0.72 + Math.random() * 0.42,
          kind: i % 3 === 0 ? 'smoke' : 'sparkle',
          color: i % 2 === 0 ? '#ffd43b' : '#fff5c0',
          size: i % 3 === 0 ? 7 + Math.random() * 5 : 4 + Math.random() * 3.5
        });
      }

      // 새로 설치/승급된 설비 머리 위 말풍선 자동 표시
      const def = INTERIOR_EQUIPMENT_MAP[equipId];
      const spec = def && newLevel > 0 ? def.levels[newLevel - 1] : null;
      if (def && spec) {
        this.inspectBubble = {
          equipId,
          title: `Lv.${newLevel} ${spec.title}`,
          label: spec.label,
          level: newLevel,
          x: p.x,
          y: p.y - 34,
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
        const dx = lx - hz.x;
        const dy = ly - hz.y;
        const d = Math.hypot(dx, dy);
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
          level: best.lv,
          x: best.x,
          y: best.y - 26,
          untilTs: performance.now() + 3800
        };
        if (this.callbacks.onEquipTap) {
          this.callbacks.onEquipTap(best.id, def, best.lv, spec);
        }
      }
    },

    update(dt, ts) {
      const ib = State.getInteriorBuffs ? State.getInteriorBuffs() : { levels: {}, totalLevel: 0 };

      // 1) Pop 스프링 애니메이션 진행
      Object.keys(this.popAnims).forEach((id) => {
        this.popAnims[id].t += dt * 1.9;
        if (this.popAnims[id].t >= 1) delete this.popAnims[id];
      });

      // 2) 바리스타 카운터 뒤 자연스러운 이동 + 말풍선 순환
      const b = this.barista;
      if (b.waitTimer > 0) {
        b.waitTimer -= dt;
        if (b.waitTimer <= 0) {
          const spots = [2.1, 3.0, 3.65, 4.45, 5.1];
          b.targetV = spots[Math.floor(Math.random() * spots.length)];
          b.facing = b.targetV >= b.v ? 1 : -1;
        }
      } else {
        const diff = b.targetV - b.v;
        if (Math.abs(diff) < 0.05) {
          b.v = b.targetV;
          b.waitTimer = 1.8 + Math.random() * 2.2;
        } else {
          b.v += Math.sign(diff) * dt * 1.15;
        }
      }

      b.speechTimer -= dt;
      if (b.speechTimer <= 0) {
        b.speechTimer = 4.6 + Math.random() * 2.4;
        if (ib.totalLevel === 0) {
          b.speech = '빈 카운터에 설비를 놓아봐요! ✨';
        } else {
          b.lineIdx = (b.lineIdx + 1) % BARISTA_LINES.length;
          b.speech = BARISTA_LINES[b.lineIdx];
        }
      }

      // 3) 손님 하트/골드 이펙트 주기적 생성 (설비 총합 레벨에 비례해 활기 상승)
      this.guestTickAccum += dt;
      const guestCount = this.getActiveGuestCount(ib.totalLevel);
      const spawnInterval = Math.max(1.3, 2.8 - guestCount * 0.35);
      if (this.guestTickAccum >= spawnInterval) {
        this.guestTickAccum = 0;
        const seats = this.getActiveGuestSeats(guestCount);
        if (seats.length > 0) {
          const pick = seats[Math.floor(Math.random() * seats.length)];
          const gp = iso(pick.u, pick.v, 36);
          const isHeart = Math.random() < 0.56;
          this.floatEffects.push({
            x: gp.x + (Math.random() - 0.5) * 10,
            y: gp.y,
            vx: (Math.random() - 0.5) * 8,
            vy: -20 - Math.random() * 10,
            life: 0,
            maxLife: 1.45,
            kind: isHeart ? 'heart' : 'coin',
            color: isHeart ? '#ff6b8b' : '#ffd43b',
            size: 11
          });
        }
      }

      // 4) 말풍선 만료 체크 & 파티클 이동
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

    getActiveGuestCount(totalLevel) {
      if (totalLevel >= 16) return 4;
      if (totalLevel >= 9) return 3;
      if (totalLevel >= 3) return 2;
      return 1;
    },

    getActiveGuestSeats(count) {
      const list = [];
      HALL_TABLES.forEach((tbl, ti) => {
        tbl.seats.forEach((s, si) => {
          list.push({ ...s, tableIdx: ti, seatIdx: si });
        });
      });
      return list.slice(0, Math.min(count, list.length));
    },

    // ==================== 메인 렌더 파이프라인 ====================
    render(ts) {
      const ctx = this.ctx;
      if (!ctx) return;
      const dpr = this.canvas.width / LOGICAL_W;
      ctx.save();
      ctx.scale(dpr, dpr);

      const ib = State.getInteriorBuffs ? State.getInteriorBuffs() : { levels: {}, totalLevel: 0, isMasterFlagship: false };
      const wv = getWeatherVisual();
      const isNight = wv.timePhase === 'night';
      const isRain = wv.weather === 'RAIN';
      const isSnow = wv.weather === 'SNOW';

      // 1. 실내 벽·바닥·창밖 진안 마이산 풍경
      this.drawRoomShell(ctx, ts, wv);

      // 2. 좌벽 BREW LABS 칠판 · 화분 선반 · 우벽 액자
      this.drawWallDecor(ctx, ts, ib);

      // 3. 바리스타 (카운터 뒤쪽 레이어!)
      this.drawBarista(ctx, ts, ib);

      // 4. ㄱ자 원목·대리석 메인 바 카운터 & 좌측 로스팅 코너 데스크
      this.drawCountersAndRoastDesk(ctx, ts, ib);

      // 5. 5대 설비 (Lv.0 점선+설치핀 / Lv.1~5 진화 장비 그래픽)
      this.hitZones = [];
      const sortedStations = [...EQUIP_STATIONS].sort((a, b) => a.drawOrder - b.drawOrder);
      sortedStations.forEach((st) => {
        const lv = (ib.levels && ib.levels[st.id]) || 0;
        this.drawEquipmentStation(ctx, st, lv, ts);
      });

      // 6. 앞쪽 홀 원형 테이블 3세트 & 앉아있는 손님 1~4명
      this.drawHallTablesAndGuests(ctx, ts, ib.totalLevel);

      // 7. 천장 펜던트 조명 & 따뜻한 빛 원뿔 (야간/비 오는 날 더욱 아늑하게)
      this.drawPendantLights(ctx, ts, isNight || isRain || isSnow, ib.isMasterFlagship);

      // 8. 떠다니는 하트·골드·별빛 파티클
      this.drawFloatEffects(ctx);

      // 9. 바리스타 말풍선 & 터치한 설비 등급 말풍선
      this.drawBaristaSpeech(ctx, ts);
      if (this.inspectBubble) {
        this.drawInspectBubble(ctx, this.inspectBubble);
      }

      ctx.restore();
    },

    // ==================== 1. 방 구조 + 헤링본 바닥 + 통유리창 마이산 풍경 ====================
    drawRoomShell(ctx, ts, wv) {
      const WALL_H = 148;
      const MAX_U = 10.5;
      const MAX_V = 11.2;

      // 전체 따뜻한 배경 베이스
      ctx.fillStyle = '#f5e7d0';
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // ----- 헤링본 우드 타일 바닥 -----
      const f0 = iso(0, 0, 0);
      const f1 = iso(MAX_U, 0, 0);
      const f2 = iso(MAX_U, MAX_V, 0);
      const f3 = iso(0, MAX_V, 0);
      isoPoly(ctx, [f0, f1, f2, f3]);
      ctx.fillStyle = '#e5bc86';
      ctx.fill();

      // 헤링본 우드 패턴 (대각선 직교 플랭크)
      ctx.save();
      isoPoly(ctx, [f0, f1, f2, f3]);
      ctx.clip();
      for (let u = 0; u < 10; u += 0.5) {
        for (let v = 0; v < 11; v += 0.5) {
          const checker = (Math.floor(u * 2) + Math.floor(v * 2)) % 2;
          const p0 = iso(u, v, 0);
          const p1 = iso(u + 0.5, v, 0);
          const p2 = iso(u + 0.5, v + 0.5, 0);
          const p3 = iso(u, v + 0.5, 0);
          isoPoly(ctx, [p0, p1, p2, p3]);
          ctx.fillStyle = checker === 0 ? '#e7be87' : '#d8aa70';
          ctx.fill();
          ctx.strokeStyle = 'rgba(128, 82, 42, 0.22)';
          ctx.lineWidth = 0.85;
          ctx.stroke();

          // 헤링본 대각 결선
          ctx.beginPath();
          if (checker === 0) {
            ctx.moveTo((p0.x + p1.x) / 2, (p0.y + p1.y) / 2);
            ctx.lineTo((p2.x + p3.x) / 2, (p2.y + p3.y) / 2);
          } else {
            ctx.moveTo((p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
            ctx.lineTo((p3.x + p0.x) / 2, (p3.y + p0.y) / 2);
          }
          ctx.strokeStyle = 'rgba(110, 68, 32, 0.16)';
          ctx.stroke();
        }
      }

      // 벽면 아래쪽 부드러운 코너 그림자
      const wallShadowL = [iso(0, 0, 0), iso(MAX_U, 0, 0), iso(MAX_U, 0.45, 0), iso(0, 0.45, 0)];
      isoPoly(ctx, wallShadowL);
      ctx.fillStyle = 'rgba(72, 42, 20, 0.14)';
      ctx.fill();
      const wallShadowR = [iso(0, 0, 0), iso(0, MAX_V, 0), iso(0.45, MAX_V, 0), iso(0.45, 0, 0)];
      isoPoly(ctx, wallShadowR);
      ctx.fillStyle = 'rgba(72, 42, 20, 0.12)';
      ctx.fill();
      ctx.restore();

      // ----- 왼쪽 벽 (v = 0, 따뜻한 라떼 크림 + 화이트·오크 웨인스코팅) -----
      const lw0 = iso(0, 0, 0);
      const lw1 = iso(MAX_U, 0, 0);
      const lw2 = iso(MAX_U, 0, WALL_H);
      const lw3 = iso(0, 0, WALL_H);
      isoPoly(ctx, [lw0, lw1, lw2, lw3]);
      const leftGrad = ctx.createLinearGradient(lw3.x, lw3.y, lw0.x, lw0.y);
      leftGrad.addColorStop(0, '#f5e6cc');
      leftGrad.addColorStop(1, '#ebd4b0');
      ctx.fillStyle = leftGrad;
      ctx.fill();

      // 왼쪽 벽 하단 웨인스코팅 (z = 0..42)
      const wnL0 = iso(0, 0, 0);
      const wnL1 = iso(MAX_U, 0, 0);
      const wnL2 = iso(MAX_U, 0, 42);
      const wnL3 = iso(0, 0, 42);
      isoPoly(ctx, [wnL0, wnL1, wnL2, wnL3]);
      ctx.fillStyle = '#fff9ee';
      ctx.fill();

      // 웨인스코팅 몰딩 패널 반복
      for (let u = 0.25; u < 8.5; u += 1.05) {
        const m0 = iso(u, 0, 8);
        const m1 = iso(u + 0.78, 0, 8);
        const m2 = iso(u + 0.78, 0, 34);
        const m3 = iso(u, 0, 34);
        isoPoly(ctx, [m0, m1, m2, m3]);
        ctx.fillStyle = '#f6ecd9';
        ctx.fill();
        ctx.strokeStyle = '#d4bc96';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      // 왼쪽 벽 허리 우드 몰딩 레일 & 걸레받이
      isoPoly(ctx, [iso(0, 0, 41), iso(MAX_U, 0, 41), iso(MAX_U, 0, 45), iso(0, 0, 45)]);
      ctx.fillStyle = '#b98249';
      ctx.fill();
      isoPoly(ctx, [iso(0, 0, 0), iso(MAX_U, 0, 0), iso(MAX_U, 0, 5), iso(0, 0, 5)]);
      ctx.fillStyle = '#8d5b30';
      ctx.fill();

      // ----- 오른쪽 벽 (u = 0, 밝은 크림 벽 + 진안 마이산 파노라마 통유리창) -----
      const rw0 = iso(0, 0, 0);
      const rw1 = iso(0, MAX_V, 0);
      const rw2 = iso(0, MAX_V, WALL_H);
      const rw3 = iso(0, 0, WALL_H);
      isoPoly(ctx, [rw0, rw1, rw2, rw3]);
      const rightGrad = ctx.createLinearGradient(rw3.x, rw3.y, rw0.x, rw0.y);
      rightGrad.addColorStop(0, '#fdf5e6');
      rightGrad.addColorStop(1, '#f3e3c6');
      ctx.fillStyle = rightGrad;
      ctx.fill();

      // 오른쪽 벽 하단 웨인스코팅
      isoPoly(ctx, [iso(0, 0, 0), iso(0, MAX_V, 0), iso(0, MAX_V, 42), iso(0, 0, 42)]);
      ctx.fillStyle = '#fffbf2';
      ctx.fill();
      for (let v = 0.25; v < 9.5; v += 1.05) {
        isoPoly(ctx, [iso(0, v, 8), iso(0, v + 0.78, 8), iso(0, v + 0.78, 34), iso(0, v, 34)]);
        ctx.fillStyle = '#f8f0e0';
        ctx.fill();
        ctx.strokeStyle = '#d9c3a0';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
      isoPoly(ctx, [iso(0, 0, 41), iso(0, MAX_V, 41), iso(0, MAX_V, 45), iso(0, 0, 45)]);
      ctx.fillStyle = '#c48d52';
      ctx.fill();
      isoPoly(ctx, [iso(0, 0, 0), iso(0, MAX_V, 0), iso(0, MAX_V, 5), iso(0, 0, 5)]);
      ctx.fillStyle = '#996537';
      ctx.fill();

      // 모서리 코너 라인
      ctx.beginPath();
      ctx.moveTo(lw0.x, lw0.y);
      ctx.lineTo(lw3.x, lw3.y);
      ctx.strokeStyle = '#c2a074';
      ctx.lineWidth = 2;
      ctx.stroke();

      // ----- 오른쪽 벽 대형 통유리창 + 진안 마이산 쌍봉 실루엣 + 날씨/시간 하늘 연동 -----
      this.drawMaisanWindow(ctx, ts, wv);
    },

    drawMaisanWindow(ctx, ts, wv) {
      const wV1 = 1.05;
      const wV2 = 7.45;
      const wZ1 = 44;
      const wZ2 = 128;

      const p0 = iso(0, wV1, wZ1);
      const p1 = iso(0, wV2, wZ1);
      const p2 = iso(0, wV2, wZ2);
      const p3 = iso(0, wV1, wZ2);

      // 창문 안쪽 창밖 풍경 클리핑
      ctx.save();
      isoPoly(ctx, [p0, p1, p2, p3]);
      ctx.clip();

      const minY = Math.min(p2.y, p3.y);
      const maxY = Math.max(p0.y, p1.y);
      const sky = ctx.createLinearGradient(p3.x, minY, p1.x, maxY);

      if (wv.timePhase === 'night') {
        sky.addColorStop(0, '#131b38');
        sky.addColorStop(0.6, '#26335e');
        sky.addColorStop(1, '#3e4a76');
      } else if (wv.timePhase === 'sunset') {
        sky.addColorStop(0, '#5d4a7e');
        sky.addColorStop(0.5, '#f08a5d');
        sky.addColorStop(1, '#ffd580');
      } else if (wv.weather === 'RAIN') {
        sky.addColorStop(0, '#5c728a');
        sky.addColorStop(0.65, '#8fa6bc');
        sky.addColorStop(1, '#b8cad9');
      } else if (wv.weather === 'SNOW') {
        sky.addColorStop(0, '#8db4d8');
        sky.addColorStop(0.6, '#cde2f5');
        sky.addColorStop(1, '#eef6fd');
      } else if (wv.weather === 'FOG_CLOUD') {
        sky.addColorStop(0, '#a3b5c7');
        sky.addColorStop(0.6, '#d3dfe9');
        sky.addColorStop(1, '#edf2f7');
      } else if (wv.timePhase === 'morning') {
        sky.addColorStop(0, '#85c6f2');
        sky.addColorStop(0.6, '#c7e9fb');
        sky.addColorStop(1, '#fff1d6');
      } else {
        sky.addColorStop(0, '#6bb8f0');
        sky.addColorStop(0.6, '#b7e2fa');
        sky.addColorStop(1, '#e8f6ff');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(p0.x - 10, minY - 10, p1.x - p0.x + 20, maxY - minY + 20);

      // 밤하늘 별 & 초승달 / 낮 구름
      if (wv.timePhase === 'night') {
        const starPts = [
          [2.0, 114], [2.9, 108], [3.8, 118], [4.7, 106], [5.8, 116], [6.6, 109], [2.4, 96], [5.2, 99]
        ];
        starPts.forEach(([sv, sz], idx) => {
          const sp = iso(0, sv, sz);
          const tw = 0.45 + 0.55 * Math.sin(ts * 0.003 + idx * 1.4);
          ctx.fillStyle = `rgba(255, 248, 198, ${tw.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, idx % 2 === 0 ? 1.8 : 1.2, 0, Math.PI * 2);
          ctx.fill();
        });
        const mp = iso(0, 6.2, 112);
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath();
        ctx.arc(mp.x, mp.y, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1d274b';
        ctx.beginPath();
        ctx.arc(mp.x + 3.2, mp.y - 1.5, 6.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const drift = ((ts * 0.00018) % 1) * 2.2;
        const c1 = iso(0, 1.8 + drift, 112);
        const c2 = iso(0, 4.8 + drift * 0.7, 108);
        ctx.fillStyle = wv.weather === 'RAIN' ? 'rgba(215, 226, 236, 0.7)' : 'rgba(255, 255, 255, 0.82)';
        [c1, c2].forEach((cp) => {
          ctx.beginPath();
          ctx.arc(cp.x, cp.y, 9, 0, Math.PI * 2);
          ctx.arc(cp.x + 10, cp.y - 2, 11, 0, Math.PI * 2);
          ctx.arc(cp.x + 21, cp.y + 1, 8, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // 진안 마이산 쌍봉 실루엣 (암마이봉 & 수마이봉)
      const mColor =
        wv.timePhase === 'night' ? '#243154'
        : wv.timePhase === 'sunset' ? '#584463'
        : wv.weather === 'SNOW' ? '#6c8aa8'
        : wv.weather === 'RAIN' ? '#516a7d'
        : '#5a8f7b';
      const hillColor =
        wv.timePhase === 'night' ? '#1c2a3a'
        : wv.weather === 'SNOW' ? '#d9eaf8'
        : '#76ab7e';

      const mBase0 = iso(0, 0.8, 44);
      const mPeak1 = iso(0, 2.75, 97);  // 수마이봉
      const mDip   = iso(0, 3.65, 72);
      const mPeak2 = iso(0, 4.7, 102);  // 암마이봉
      const mSlope = iso(0, 6.1, 66);
      const mBase1 = iso(0, 7.8, 44);

      ctx.beginPath();
      ctx.moveTo(mBase0.x, mBase0.y + 8);
      ctx.lineTo(iso(0, 1.7, 68).x, iso(0, 1.7, 68).y);
      ctx.quadraticCurveTo(mPeak1.x - 10, mPeak1.y - 4, mPeak1.x, mPeak1.y);
      ctx.quadraticCurveTo(mPeak1.x + 10, mPeak1.y + 2, mDip.x, mDip.y);
      ctx.quadraticCurveTo(mPeak2.x - 12, mPeak2.y - 6, mPeak2.x, mPeak2.y);
      ctx.quadraticCurveTo(mPeak2.x + 14, mPeak2.y + 5, mSlope.x, mSlope.y);
      ctx.lineTo(mBase1.x, mBase1.y + 8);
      ctx.closePath();
      ctx.fillStyle = mColor;
      ctx.fill();

      // 눈 오는 날 마이산 쌍봉 설경 하얀 봉우리!
      if (wv.weather === 'SNOW') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        [mPeak1, mPeak2].forEach((pk) => {
          ctx.beginPath();
          ctx.moveTo(pk.x, pk.y - 1);
          ctx.lineTo(pk.x - 13, pk.y + 13);
          ctx.lineTo(pk.x - 4, pk.y + 10);
          ctx.lineTo(pk.x + 2, pk.y + 14);
          ctx.lineTo(pk.x + 13, pk.y + 12);
          ctx.closePath();
          ctx.fill();
        });
      }

      // 앞쪽 고원 푸른 언덕
      ctx.beginPath();
      ctx.moveTo(mBase0.x, mBase0.y + 6);
      ctx.quadraticCurveTo(iso(0, 4.1, 63).x, iso(0, 4.1, 63).y, mBase1.x, mBase1.y + 6);
      ctx.lineTo(mBase1.x, mBase1.y + 30);
      ctx.lineTo(mBase0.x, mBase0.y + 30);
      ctx.closePath();
      ctx.fillStyle = hillColor;
      ctx.fill();

      // 창문 밖 눈/비 효과
      if (wv.weather === 'SNOW') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        for (let i = 0; i < 18; i++) {
          const fv = wV1 + ((i * 1.37 + ts * 0.0005) % (wV2 - wV1));
          const fz = wZ2 - ((i * 19 + ts * 0.028) % (wZ2 - wZ1));
          const sp = iso(0, fv, fz);
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 1.8 + (i % 2), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (wv.weather === 'RAIN') {
        ctx.strokeStyle = 'rgba(225, 240, 255, 0.72)';
        ctx.lineWidth = 1.2;
        for (let i = 0; i < 20; i++) {
          const rv = wV1 + ((i * 0.93) % (wV2 - wV1));
          const rz = wZ2 - ((i * 23 + ts * 0.14) % (wZ2 - wZ1));
          const rp = iso(0, rv, rz);
          ctx.beginPath();
          ctx.moveTo(rp.x, rp.y);
          ctx.lineTo(rp.x - 4, rp.y + 11);
          ctx.stroke();
        }
      }

      // 유리창 대각선 하이라이트 반사광
      ctx.fillStyle = 'rgba(255, 255, 255, 0.17)';
      isoPoly(ctx, [iso(0, 1.6, wZ2), iso(0, 2.35, wZ2), iso(0, 1.8, wZ1), iso(0, 1.1, wZ1)]);
      ctx.fill();
      isoPoly(ctx, [iso(0, 4.9, wZ2), iso(0, 5.4, wZ2), iso(0, 4.9, wZ1), iso(0, 4.4, wZ1)]);
      ctx.fill();

      ctx.restore();

      // 창틀 블랙 메탈 프레임 & 창살 (3분할 통유리)
      isoPoly(ctx, [p0, p1, p2, p3]);
      ctx.strokeStyle = '#33241c';
      ctx.lineWidth = 4.2;
      ctx.stroke();

      [3.15, 5.3].forEach((mv) => {
        const mb = iso(0, mv, wZ1);
        const mt = iso(0, mv, wZ2);
        ctx.beginPath();
        ctx.moveTo(mb.x, mb.y);
        ctx.lineTo(mt.x, mt.y);
        ctx.strokeStyle = '#33241c';
        ctx.lineWidth = 3;
        ctx.stroke();
      });

      // 창대 우드 선반 & 작은 다육이 화분
      drawIsoBox(ctx, 0, wV1 - 0.1, 0.25, wV2 + 0.1, wZ1 - 4, wZ1 + 1, {
        top: '#d49d62', left: '#a87039', right: '#bd8348'
      }, '#3c271a', 1.2);
      const pot = iso(0.12, 6.8, wZ1 + 3);
      ctx.fillStyle = '#d96b43';
      ctx.fillRect(pot.x - 4, pot.y - 5, 8, 6);
      ctx.fillStyle = '#4ea854';
      ctx.beginPath();
      ctx.arc(pot.x, pot.y - 7, 5, 0, Math.PI * 2);
      ctx.fill();
    },

    // ==================== 2. 좌측 벽면 데코 (BREW LABS 칠판 + 원목 화분 선반) ====================
    drawWallDecor(ctx, ts, ib) {
      // (A) BREW LABS 메뉴 칠판 (좌벽 u = 0.7..3.4, z = 62..118)
      const c0 = iso(0.65, 0.04, 62);
      const c1 = iso(3.35, 0.04, 62);
      const c2 = iso(3.35, 0.04, 118);
      const c3 = iso(0.65, 0.04, 118);

      // 칠판 그림자
      isoPoly(ctx, [
        { x: c0.x + 3, y: c0.y + 4 }, { x: c1.x + 3, y: c1.y + 4 },
        { x: c2.x + 3, y: c2.y + 4 }, { x: c3.x + 3, y: c3.y + 4 }
      ]);
      ctx.fillStyle = 'rgba(55, 32, 16, 0.2)';
      ctx.fill();

      // 칠판 원목 테두리 + 짙은 초크보드 (🥈 로스터리 명장 달성 시 황금 네온 간판 점등!)
      const ms = State.getMasterStatus ? State.getMasterStatus() : null;
      const neonOn = Boolean((ms && ms.isNeonSignUnlocked) || ib.isMasterFlagship);
      isoPoly(ctx, [c0, c1, c2, c3]);
      ctx.fillStyle = neonOn ? '#1d2128' : '#2b332d';
      ctx.fill();
      if (neonOn) {
        ctx.save();
        ctx.shadowColor = '#ffd43b';
        ctx.shadowBlur = 12 + Math.sin(ts * 0.006) * 4;
        ctx.strokeStyle = '#ffe066';
        ctx.lineWidth = 4.2;
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.strokeStyle = '#9e6836';
        ctx.lineWidth = 4;
        ctx.stroke();
      }

      // 칠판 안쪽 텍스트 (아이소메트릭 좌벽 기울기 투영!)
      ctx.save();
      const mid = iso(2.0, 0.06, 94);
      ctx.translate(mid.x, mid.y);
      ctx.transform(1, -0.5, 0, 1, 0, 0); // 좌벽 기울기 (-26.5도)
      ctx.textAlign = 'center';
      if (neonOn) {
        ctx.shadowColor = '#ffae00';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#fff3a1';
        ctx.font = '900 11.5px "Noto Sans KR", sans-serif';
        ctx.fillText('★ BREW LABS ★', 0, -7);
      } else {
        ctx.fillStyle = '#fff2c2';
        ctx.font = '900 11px "Noto Sans KR", sans-serif';
        ctx.fillText('BREW LABS', 0, -6);
      }

      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.font = '700 7px "Noto Sans KR", sans-serif';
      ctx.fillText('AMERICANO  ·  LATTE', 0, 7);
      ctx.fillText('JINAN ROASTERY', 0, 17);
      // 분필 구분선
      ctx.strokeStyle = 'rgba(255, 224, 102, 0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-34, -1);
      ctx.lineTo(34, -1);
      ctx.stroke();
      ctx.restore();

      // (B) 원목 화분 & 원두병 선반 (좌벽 u = 3.9..6.1, z = 74..79)
      drawIsoBox(ctx, 3.85, 0, 6.15, 0.42, 74, 78, {
        top: '#d7a168', left: '#9e6836', right: '#b87d44'
      }, '#3c271a', 1.2);

      // 선반 위 화분(늘어진 아이비 덩굴) + 유리 원두병 2개
      const pPlant = iso(4.28, 0.2, 79);
      ctx.fillStyle = '#c86a41';
      ctx.beginPath();
      ctx.moveTo(pPlant.x - 6, pPlant.y - 10);
      ctx.lineTo(pPlant.x + 6, pPlant.y - 10);
      ctx.lineTo(pPlant.x + 4, pPlant.y);
      ctx.lineTo(pPlant.x - 4, pPlant.y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#3c271a';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      // 초록 잎사귀 + 아래로 흐르는 덩굴
      ctx.fillStyle = '#4f9d53';
      ctx.beginPath();
      ctx.arc(pPlant.x - 3, pPlant.y - 12, 5.5, 0, Math.PI * 2);
      ctx.arc(pPlant.x + 4, pPlant.y - 13, 5, 0, Math.PI * 2);
      ctx.arc(pPlant.x, pPlant.y - 16, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3c7a40';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pPlant.x + 5, pPlant.y - 9);
      ctx.quadraticCurveTo(pPlant.x + 11, pPlant.y + 3, pPlant.x + 7 + Math.sin(ts * 0.002) * 1.5, pPlant.y + 13);
      ctx.stroke();

      // 원두 유리병 2개
      [5.05, 5.65].forEach((ju, idx) => {
        const jp = iso(ju, 0.22, 79);
        ctx.fillStyle = 'rgba(255, 250, 240, 0.85)';
        ctx.fillRect(jp.x - 4.5, jp.y - 12, 9, 12);
        ctx.fillStyle = idx === 0 ? '#5b361f' : '#7b4928';
        ctx.fillRect(jp.x - 3.5, jp.y - 7, 7, 6);
        ctx.fillStyle = '#c48b52';
        ctx.fillRect(jp.x - 5, jp.y - 14.5, 10, 3);
        ctx.strokeStyle = '#3c271a';
        ctx.lineWidth = 1;
        ctx.strokeRect(jp.x - 4.5, jp.y - 12, 9, 12);
      });
    },

    // ==================== 3. 바리스타 캐릭터 (카운터 안쪽) ====================
    drawBarista(ctx, ts, ib) {
      const b = this.barista;
      const walkBob = b.waitTimer > 0 ? Math.sin(ts * 0.005) * 1.2 : Math.abs(Math.sin(ts * 0.014)) * 3;
      const p = iso(0.75, b.v, 2 + walkBob);

      ctx.save();
      ctx.translate(p.x, p.y);

      // 바닥 그림자
      ctx.fillStyle = 'rgba(60, 35, 18, 0.2)';
      ctx.beginPath();
      ctx.ellipse(0, 2 - walkBob, 11, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 몸통 (크림 셔츠 + 진갈색 바리스타 앞치마)
      ctx.fillStyle = '#fff5e4';
      drawRoundRect(ctx, -9, -24, 18, 22, 6);
      ctx.fill();
      ctx.strokeStyle = '#3c271a';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 앞치마
      ctx.fillStyle = ib.isMasterFlagship ? '#2c221e' : '#6c472d';
      drawRoundRect(ctx, -7, -18, 14, 16, 3);
      ctx.fill();
      // 황금 앞치마 로고 점
      ctx.fillStyle = '#ffd43b';
      ctx.fillRect(-2.5, -13, 5, 3);

      // 오른손 (커피잔/드리퍼 들고 살랑살랑)
      const handWave = Math.sin(ts * 0.007) * 2.5;
      ctx.fillStyle = '#ffe0bd';
      ctx.beginPath();
      ctx.arc(9 * b.facing, -14 + handWave, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3c271a';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // 머리
      ctx.fillStyle = '#ffe0bd';
      ctx.beginPath();
      ctx.arc(0, -32, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3c271a';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 갈색 헤어 + 귀여운 바리스타 캡 모자
      ctx.fillStyle = '#4a2e1d';
      ctx.beginPath();
      ctx.arc(0, -34, 11, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill();
      ctx.fillStyle = '#f5c542';
      ctx.beginPath();
      ctx.ellipse(0, -40, 9.5, 4.5, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3c271a';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // 눈 & 볼터치 & 미소
      ctx.fillStyle = '#2c1810';
      ctx.beginPath();
      ctx.arc(-3.5 + b.facing, -31.5, 1.3, 0, Math.PI * 2);
      ctx.arc(3.5 + b.facing, -31.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 130, 140, 0.55)';
      ctx.beginPath();
      ctx.arc(-6 + b.facing, -29.2, 2.1, 0, Math.PI * 2);
      ctx.arc(6 + b.facing, -29.2, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5c3422';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(b.facing, -29, 2.4, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();

      ctx.restore();
    },

    // ==================== 4. ㄱ자 원목·대리석 메인 바 카운터 + 좌측 로스팅 데스크 ====================
    drawCountersAndRoastDesk(ctx, ts, ib) {
      // (A) 좌측 로스팅 코너 원목·스틸 데스크 (u = 3.55..5.65, v = 0.25..1.55)
      drawIsoBox(ctx, 3.55, 0.25, 5.65, 1.55, 0, 26, {
        top: '#8c5a32', left: '#5d3b22', right: '#70472a'
      }, '#352116', 1.5);
      // 데스크 상판 (오크 우드)
      drawIsoBox(ctx, 3.48, 0.2, 5.72, 1.62, 26, 30, {
        top: '#dca56b', left: '#a6713d', right: '#be854c'
      }, '#352116', 1.4);

      // 데스크 옆 마대 원두 자루 (진안 생두 자루)
      const sack = iso(6.05, 0.85, 0);
      ctx.save();
      ctx.translate(sack.x, sack.y);
      ctx.fillStyle = '#c8a16b';
      ctx.beginPath();
      ctx.ellipse(0, -10, 12, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4a3123';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#8b5e34';
      ctx.fillRect(-5, -24, 10, 4);
      ctx.fillStyle = '#5a3a1e';
      ctx.beginPath();
      ctx.ellipse(0, -24, 5, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // (B) 메인 바 카운터 본체 (ㄱ자 메인 윙: u = 1.1..2.05, v = 1.45..6.05)
      drawIsoBox(ctx, 1.1, 1.45, 2.05, 6.05, 0, 28, {
        top: '#d6a46e', left: '#9a6536', right: '#bd8349'
      }, '#3c271a', 1.6);

      // 전면 세로 우드 루버 장식선 (메인 윙 앞면 u = 2.05)
      for (let v = 1.75; v < 4.95; v += 0.35) {
        const sTop = iso(2.05, v, 27);
        const sBot = iso(2.05, v, 3);
        ctx.beginPath();
        ctx.moveTo(sTop.x, sTop.y);
        ctx.lineTo(sBot.x, sBot.y);
        ctx.strokeStyle = 'rgba(74, 42, 18, 0.32)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // 카운터 대리석 상판 (메인 윙)
      drawIsoBox(ctx, 1.02, 1.38, 2.12, 6.12, 28, 32, {
        top: '#fcf9f2', left: '#ddd3c3', right: '#ebe2d3'
      }, '#3c271a', 1.5);

      // (C) ㄱ자 전면 리턴 윙 (델리 & 쇼케이스 자리: u = 2.05..4.05, v = 4.92..6.05)
      drawIsoBox(ctx, 2.05, 4.92, 4.05, 6.05, 0, 28, {
        top: '#d6a46e', left: '#9a6536', right: '#c48a4f'
      }, '#3c271a', 1.6);

      // 리턴 윙 세로 루버선
      for (let u = 2.3; u < 3.95; u += 0.35) {
        const lTop = iso(u, 6.05, 27);
        const lBot = iso(u, 6.05, 3);
        ctx.beginPath();
        ctx.moveTo(lTop.x, lTop.y);
        ctx.lineTo(lBot.x, lBot.y);
        ctx.strokeStyle = 'rgba(74, 42, 18, 0.28)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // 리턴 윙 대리석 상판
      drawIsoBox(ctx, 2.02, 4.86, 4.12, 6.12, 28, 32, {
        top: '#fcf9f2', left: '#ddd3c3', right: '#ebe2d3'
      }, '#3c271a', 1.5);

      // 마스터 플래그십(Lv.25) 달성 시 카운터 하단 황금 무드 LED 스트립!
      if (ib.isMasterFlagship) {
        const g1 = iso(2.12, 1.45, 3);
        const g2 = iso(2.12, 4.9, 3);
        const g3 = iso(4.12, 4.9, 3);
        const g4 = iso(4.12, 6.12, 3);
        ctx.save();
        ctx.strokeStyle = `rgba(255, 212, 59, ${(0.65 + 0.3 * Math.sin(ts * 0.005)).toFixed(2)})`;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(g1.x, g1.y);
        ctx.lineTo(g2.x, g2.y);
        ctx.lineTo(g3.x, g3.y);
        ctx.lineTo(g4.x, g4.y);
        ctx.stroke();
        ctx.restore();
      }
    },

    // ==================== 5. 5대 설비 스테이션 (Lv.0 빈자리 핀 <-> Lv.1~5 진화 장비) ====================
    drawEquipmentStation(ctx, station, lv, ts) {
      const anchor = iso(station.u, station.v, station.baseZ);

      // 터치 히트 영역 등록
      this.hitZones.push({
        id: station.id,
        x: anchor.x,
        y: anchor.y - (lv === 0 ? 18 : 16),
        r: station.hitR,
        lv
      });

      if (lv === 0) {
        this.drawEmptySlotPin(ctx, station, ts);
        return;
      }

      // Pop 애니메이션 탄성 스케일
      let scaleX = 1;
      let scaleY = 1;
      const pop = this.popAnims[station.id];
      if (pop) {
        const t = pop.t;
        const bounce = 1 + Math.sin(t * Math.PI * 2.5) * (1 - t) * 0.36;
        scaleX = bounce;
        scaleY = 2 - bounce * 0.92;
      }

      ctx.save();
      ctx.translate(anchor.x, anchor.y);
      ctx.scale(scaleX, scaleY);

      // Lv.5 마스터 황금 오라 후광
      if (lv >= 5) {
        const pulse = 0.22 + 0.14 * Math.sin(ts * 0.005 + station.u);
        const rad = ctx.createRadialGradient(0, -14, 4, 0, -14, 34);
        rad.addColorStop(0, `rgba(255, 224, 102, ${pulse.toFixed(2)})`);
        rad.addColorStop(1, 'rgba(255, 224, 102, 0)');
        ctx.fillStyle = rad;
        ctx.beginPath();
        ctx.arc(0, -14, 34, 0, Math.PI * 2);
        ctx.fill();
      }

      // 설비별 Lv.1 / Lv.2~3 / Lv.4~5 입체 일러스트 드로잉
      if (station.id === 'roaster') this.drawRoasterGraphic(ctx, lv, ts);
      else if (station.id === 'grinder') this.drawGrinderGraphic(ctx, lv, ts);
      else if (station.id === 'machine') this.drawEspressoGraphic(ctx, lv, ts);
      else if (station.id === 'brewing') this.drawBrewingGraphic(ctx, lv, ts);
      else if (station.id === 'deli') this.drawDeliShowcaseGraphic(ctx, lv, ts);

      // 설치 완료 작은 레벨 뱃지 (장비 발치에 깔끔하게)
      const pillTxt = lv >= 5 ? '👑Lv.5' : `Lv.${lv}`;
      ctx.font = '900 8.5px "Noto Sans KR", sans-serif';
      const tw = ctx.measureText(pillTxt).width + 10;
      drawRoundRect(ctx, -tw / 2, 4, tw, 13, 6.5);
      ctx.fillStyle = lv >= 5 ? '#ffd43b' : 'rgba(54, 32, 18, 0.84)';
      ctx.fill();
      ctx.strokeStyle = lv >= 5 ? '#8c4b00' : 'rgba(255, 240, 210, 0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = lv >= 5 ? '#361e0c' : '#fff5dc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pillTxt, 0, 10.7);

      ctx.restore();
    },

    // Lv.0 빈자리: 카운터 위 점선 그림자 + 살랑거리는 [+ 설치] 말풍선 핀
    drawEmptySlotPin(ctx, station, ts) {
      const p = iso(station.u, station.v, station.baseZ + 1);
      const bob = Math.sin(ts * 0.004 + station.u * 1.4) * 3.5;

      // 1) 은은한 점선 설치 가이드 타원
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(130, 84, 42, 0.55)';
      ctx.fillStyle = 'rgba(255, 226, 138, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 20, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      // 2) 살랑거리는 [+ 설치] 말풍선 핀
      const py = -22 + bob;
      const bw = 48;
      const bh = 19;
      drawRoundRect(ctx, -bw / 2, py - bh / 2, bw, bh, 9.5);
      ctx.fillStyle = '#fff9e6';
      ctx.fill();
      ctx.strokeStyle = '#b9721e';
      ctx.lineWidth = 1.7;
      ctx.stroke();

      // 아래 꼬리 삼각형
      ctx.beginPath();
      ctx.moveTo(-4, py + bh / 2 - 1);
      ctx.lineTo(4, py + bh / 2 - 1);
      ctx.lineTo(0, py + bh / 2 + 5);
      ctx.closePath();
      ctx.fillStyle = '#fff9e6';
      ctx.fill();
      ctx.strokeStyle = '#b9721e';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = '#5c3310';
      ctx.font = '900 9.5px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+ 설치', 0, py + 0.5);
      ctx.restore();
    },

    // (1) 로스터기: Lv.1 수망 화로 -> Lv.2~3 드럼+연통 -> Lv.4~5 황동·블랙 대형 하이엔드 로스터
    drawRoasterGraphic(ctx, lv, ts) {
      // 바닥 그림자
      ctx.fillStyle = 'rgba(48, 28, 14, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 2, lv >= 4 ? 26 : 19, lv >= 4 ? 12 : 9, 0, 0, Math.PI * 2);
      ctx.fill();

      if (lv === 1) {
        // 작은 화로 + 푸른·주황 불꽃 + 구리 수망 로스터
        ctx.fillStyle = '#5c5552';
        drawRoundRect(ctx, -11, -11, 22, 12, 4);
        ctx.fill();
        ctx.strokeStyle = '#2d1c12';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // 작은 불꽃
        const fl = Math.sin(ts * 0.015) * 1.5;
        ctx.fillStyle = '#ff922b';
        ctx.beginPath();
        ctx.arc(0, -13, 5 + fl * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe066';
        ctx.beginPath();
        ctx.arc(0, -12, 2.5, 0, Math.PI * 2);
        ctx.fill();
        // 수망 로스터 팬 + 원목 손잡이
        ctx.fillStyle = '#c97b3e';
        ctx.beginPath();
        ctx.ellipse(0, -18, 12, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#3c2212';
        ctx.stroke();
        ctx.strokeStyle = '#7c4a24';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(11, -18);
        ctx.lineTo(22, -23);
        ctx.stroke();
      } else if (lv <= 3) {
        // 클래식 드럼 로스터기 + 연통 + 상단 호퍼 + 쿨링 트레이
        // 연통 (뒤쪽 위로 길게)
        ctx.fillStyle = '#3e4247';
        ctx.fillRect(6, -54, 7, 36);
        ctx.strokeStyle = '#241812';
        ctx.lineWidth = 1.3;
        ctx.strokeRect(6, -54, 7, 36);

        // 본체 하부 스탠드
        ctx.fillStyle = '#35383d';
        drawRoundRect(ctx, -16, -18, 30, 18, 4);
        ctx.fill();
        ctx.stroke();

        // 붉은/구리 원통 드럼
        ctx.fillStyle = lv === 3 ? '#b53f2e' : '#c76c35';
        drawRoundRect(ctx, -15, -31, 24, 15, 6);
        ctx.fill();
        ctx.stroke();

        // 상단 호퍼(생두 투입구)
        ctx.fillStyle = '#d9a441';
        ctx.beginPath();
        ctx.moveTo(-10, -42);
        ctx.lineTo(4, -42);
        ctx.lineTo(0, -31);
        ctx.lineTo(-6, -31);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 전면 원형 쿨링 트레이 (원두 가득!)
        ctx.fillStyle = '#d9dde2';
        ctx.beginPath();
        ctx.ellipse(-8, -6, 12, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#5c3419';
        ctx.beginPath();
        ctx.ellipse(-8, -7, 9, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        this.drawSteamPuffs(ctx, 9.5, -56, ts, 2, 'rgba(255, 248, 236, 0.65)');
      } else {
        // Lv.4~5: 황동·블랙 대형 하이엔드 로스터기 + 디지털 게이지 + 회전 쿨링 교반기 + 풍성한 로스팅 연기
        // 황동 링이 둘러진 대형 배기 연통
        ctx.fillStyle = '#252629';
        ctx.fillRect(8, -64, 9, 44);
        ctx.strokeStyle = '#181412';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(8, -64, 9, 44);
        ctx.fillStyle = '#e6b84c';
        ctx.fillRect(7, -50, 11, 3.5);
        ctx.fillRect(7, -34, 11, 3.5);

        // 대형 블랙 프레임 베이스
        ctx.fillStyle = '#222428';
        drawRoundRect(ctx, -21, -22, 38, 22, 5);
        ctx.fill();
        ctx.stroke();

        // 황동·블랙 메인 로스팅 드럼
        ctx.fillStyle = '#2e2b29';
        drawRoundRect(ctx, -19, -39, 30, 19, 7);
        ctx.fill();
        ctx.stroke();
        // 황동 전면 페이스플레이트
        ctx.fillStyle = '#e6b84c';
        ctx.beginPath();
        ctx.ellipse(-16, -29, 7, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 빛나는 디지털 프로파일 게이지 스크린
        ctx.fillStyle = '#14262e';
        ctx.fillRect(-4, -34, 12, 9);
        ctx.fillStyle = '#4ef2b8';
        ctx.fillRect(-2, -32, 8, 2);
        ctx.fillStyle = '#ffd43b';
        ctx.fillRect(-2, -28, 5, 2);

        // 대형 황동 원두 호퍼
        ctx.fillStyle = '#ebb844';
        ctx.beginPath();
        ctx.moveTo(-14, -53);
        ctx.lineTo(4, -53);
        ctx.lineTo(-1, -39);
        ctx.lineTo(-9, -39);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 전면 대형 쿨링 시브 + 회전하는 황금 교반 암
        ctx.fillStyle = '#e5e7eb';
        ctx.beginPath();
        ctx.ellipse(-10, -5, 15, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#4e2a14';
        ctx.beginPath();
        ctx.ellipse(-10, -6, 12, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();
        const rot = ts * 0.004;
        ctx.strokeStyle = '#ffd43b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-10 - Math.cos(rot) * 10, -6 - Math.sin(rot) * 4);
        ctx.lineTo(-10 + Math.cos(rot) * 10, -6 + Math.sin(rot) * 4);
        ctx.stroke();

        this.drawSteamPuffs(ctx, 12.5, -66, ts, 4, 'rgba(255, 246, 224, 0.78)');
      }
    },

    // (2) 그라인더: Lv.1 원목 핸드밀 -> Lv.2~3 호퍼 전동 그라인더 -> Lv.4~5 트윈호퍼 싱글도징 메탈 그라인더
    drawGrinderGraphic(ctx, lv, ts) {
      ctx.fillStyle = 'rgba(48, 28, 14, 0.18)';
      ctx.beginPath();
      ctx.ellipse(0, 2, lv >= 4 ? 16 : 12, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      if (lv === 1) {
        // 원목 핸드밀 + 황동 크랭크
        ctx.fillStyle = '#b87a40';
        drawRoundRect(ctx, -8, -14, 16, 14, 2.5);
        ctx.fill();
        ctx.strokeStyle = '#3c2212';
        ctx.lineWidth = 1.3;
        ctx.stroke();
        // 서랍 손잡이
        ctx.fillStyle = '#f2c94c';
        ctx.beginPath();
        ctx.arc(0, -6, 2, 0, Math.PI * 2);
        ctx.fill();
        // 상단 황동 호퍼
        ctx.fillStyle = '#e0a938';
        ctx.beginPath();
        ctx.arc(0, -14, 6.5, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // 돌아가는 핸들
        const ang = Math.sin(ts * 0.005) * 4;
        ctx.strokeStyle = '#3c2212';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -21);
        ctx.lineTo(7 + ang, -25);
        ctx.stroke();
        ctx.fillStyle = '#6e3f1c';
        ctx.beginPath();
        ctx.arc(7 + ang, -27, 2.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (lv <= 3) {
        // 상업용 전동 그라인더 + 원두 가득 투명 호퍼
        ctx.fillStyle = lv === 3 ? '#2c2f36' : '#c94a38';
        drawRoundRect(ctx, -9, -20, 18, 20, 4);
        ctx.fill();
        ctx.strokeStyle = '#241812';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // 투명 호퍼 + 내부 원두
        ctx.fillStyle = 'rgba(235, 248, 255, 0.78)';
        ctx.beginPath();
        ctx.moveTo(-9, -35);
        ctx.lineTo(9, -35);
        ctx.lineTo(5, -20);
        ctx.lineTo(-5, -20);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#532d14';
        ctx.beginPath();
        ctx.moveTo(-7, -27);
        ctx.lineTo(7, -27);
        ctx.lineTo(4.5, -20.5);
        ctx.lineTo(-4.5, -20.5);
        ctx.closePath();
        ctx.fill();
        // 뚜껑
        ctx.fillStyle = '#242424';
        ctx.fillRect(-10, -37, 20, 3);
      } else {
        // Lv.4~5: 트윈 호퍼 하이엔드 메탈 그라인더 + LED 도징 디스플레이
        ctx.fillStyle = '#d4d8df';
        drawRoundRect(ctx, -14, -22, 28, 22, 4);
        ctx.fill();
        ctx.strokeStyle = '#222428';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // 전면 다크 패널 + LED 표시
        ctx.fillStyle = '#1f2329';
        ctx.fillRect(-10, -17, 20, 10);
        ctx.fillStyle = '#38d9a9';
        ctx.fillRect(-7, -14, 6, 3);
        ctx.fillStyle = '#ffd43b';
        ctx.fillRect(1, -14, 6, 3);

        // 트윈 호퍼 2개 (원두 듬뿍!)
        [-6.5, 6.5].forEach((hx) => {
          ctx.fillStyle = 'rgba(236, 248, 255, 0.84)';
          ctx.beginPath();
          ctx.moveTo(hx - 5.5, -39);
          ctx.lineTo(hx + 5.5, -39);
          ctx.lineTo(hx + 3.5, -22);
          ctx.lineTo(hx - 3.5, -22);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#4b2610';
          ctx.beginPath();
          ctx.moveTo(hx - 4.5, -30);
          ctx.lineTo(hx + 4.5, -30);
          ctx.lineTo(hx + 3, -22.5);
          ctx.lineTo(hx - 3, -22.5);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#e6b84c';
          ctx.fillRect(hx - 6, -41, 12, 2.5);
        });
      }
    },

    // (3) 에스프레소 머신: Lv.1 모카포트 -> Lv.2~3 1그룹 머신 -> Lv.4~5 컵 쌓인 3그룹 멀티보일러 + 스팀
    drawEspressoGraphic(ctx, lv, ts) {
      ctx.fillStyle = 'rgba(48, 28, 14, 0.2)';
      ctx.beginPath();
      ctx.ellipse(0, 2, lv >= 4 ? 26 : 16, lv >= 4 ? 10 : 7, 0, 0, Math.PI * 2);
      ctx.fill();

      if (lv === 1) {
        // 귀여운 실버 모카포트 + 김 모락모락
        ctx.fillStyle = '#d9dfe6';
        ctx.beginPath();
        ctx.moveTo(-8, 0);
        ctx.lineTo(8, 0);
        ctx.lineTo(5.5, -10);
        ctx.lineTo(-5.5, -10);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#342217';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-5.5, -10);
        ctx.lineTo(5.5, -10);
        ctx.lineTo(8.5, -22);
        ctx.lineTo(-8.5, -22);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 뚜껑 & 손잡이
        ctx.fillStyle = '#2d2622';
        ctx.beginPath();
        ctx.arc(0, -24.5, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#2d2622';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(7, -19);
        ctx.quadraticCurveTo(14, -17, 11, -9);
        ctx.stroke();
        this.drawSteamPuffs(ctx, 0, -27, ts, 1, 'rgba(255,255,255,0.65)');
      } else if (lv <= 3) {
        // 1그룹 상업용 에스프레소 머신 (옐로우/크림 & 크롬)
        ctx.fillStyle = '#33363b';
        ctx.fillRect(-14, -4, 28, 5);
        ctx.fillStyle = lv === 3 ? '#f4c542' : '#f3e5cc';
        drawRoundRect(ctx, -14, -28, 28, 24, 4);
        ctx.fill();
        ctx.strokeStyle = '#2b1c14';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // 추출구 오목 공간
        ctx.fillStyle = '#494e56';
        ctx.fillRect(-10, -17, 20, 13);
        // 원형 압력계
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(7, -22, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // 포터필터 + 하얀 에스프레소 잔
        ctx.fillStyle = '#232323';
        ctx.fillRect(-4, -17, 8, 4);
        ctx.strokeStyle = '#232323';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, -15);
        ctx.lineTo(0, -9);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-3.5, -9, 7, 5);
        this.drawSteamPuffs(ctx, -10, -14, ts, 2, 'rgba(255,255,255,0.72)');
      } else {
        // Lv.4~5: 3그룹 하이엔드 멀티보일러 머신 + 상단 쌓인 커피잔 + 활기찬 스팀!
        // 드립 트레이
        ctx.fillStyle = '#cfd5dc';
        ctx.fillRect(-25, -4, 50, 5);
        ctx.strokeStyle = '#221814';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(-25, -4, 50, 5);

        // 하이엔드 블랙·골드 바디
        ctx.fillStyle = lv === 5 ? '#23262c' : '#3a414c';
        drawRoundRect(ctx, -24, -32, 48, 28, 5);
        ctx.fill();
        ctx.stroke();

        // 상단 황금 컵워머 난간
        ctx.strokeStyle = '#e6b84c';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(-22, -36, 44, 4);

        // 상단에 쌓인 하얀 도자기 커피잔들!
        [-14, -5, 4, 13].forEach((cx, i) => {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(cx - 3.2, -38, 6.4, 5.5);
          ctx.strokeStyle = '#4a3123';
          ctx.lineWidth = 0.9;
          ctx.strokeRect(cx - 3.2, -38, 6.4, 5.5);
          if (i < 2) {
            ctx.fillStyle = '#fff9eb';
            ctx.fillRect(cx - 2.8, -43.5, 5.6, 5);
            ctx.strokeRect(cx - 2.8, -43.5, 5.6, 5);
          }
        });

        // 추출 베이 & 3그룹 헤드 + 듀얼 압력계
        ctx.fillStyle = '#454a54';
        ctx.fillRect(-20, -20, 40, 16);
        [-12, 0, 12].forEach((gx) => {
          ctx.fillStyle = '#e6b84c';
          ctx.fillRect(gx - 3.5, -22, 7, 4.5);
          ctx.fillStyle = '#1b1b1b';
          ctx.fillRect(gx - 1.2, -18, 2.4, 5);
          // 컵 + 추출 중인 에스프레소 줄기
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(gx - 3, -9, 6, 5);
          ctx.fillStyle = '#6f3a18';
          ctx.fillRect(gx - 0.7, -13, 1.4, 4);
        });

        // 듀얼 압력계
        [-15, 15].forEach((dx) => {
          ctx.fillStyle = '#fffdf5';
          ctx.beginPath();
          ctx.arc(dx, -26.5, 3, 0, Math.PI * 2);
          ctx.fill();
        });

        // 스팀 완드에서 칙칙 피어오르는 스팀!
        this.drawSteamPuffs(ctx, 21, -16, ts, 4, 'rgba(255, 255, 255, 0.85)');
      }
    },

    // (4) 브루잉 & 콜드브루 바: Lv.1 핸드드립 -> Lv.2~3 물방울 떨어지는 더치타워 -> Lv.4~5 황금 나이트로 탭 스테이션
    drawBrewingGraphic(ctx, lv, ts) {
      ctx.fillStyle = 'rgba(48, 28, 14, 0.18)';
      ctx.beginPath();
      ctx.ellipse(0, 2, lv >= 4 ? 20 : 15, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      if (lv === 1) {
        // 원목 핸드드립 스탠드 + 유리 서버 + 드립포트
        ctx.fillStyle = '#b4793f';
        ctx.fillRect(-12, -2, 24, 3);
        ctx.fillRect(-10, -22, 3, 20);
        ctx.fillRect(-10, -22, 16, 3);
        // V60 드리퍼 + 유리 서버
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(-6, -24);
        ctx.lineTo(6, -24);
        ctx.lineTo(2, -16);
        ctx.lineTo(-2, -16);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#3c271a';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = 'rgba(230, 245, 255, 0.75)';
        ctx.beginPath();
        ctx.arc(0, -7, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#6f3c18';
        ctx.beginPath();
        ctx.arc(0, -5, 5, 0, Math.PI);
        ctx.fill();
      } else if (lv <= 3) {
        // 워터드립 더치커피 타워 + 유리관 속 똑똑 떨어지는 물방울!
        ctx.strokeStyle = '#754624';
        ctx.lineWidth = 2.6;
        ctx.strokeRect(-10, -42, 20, 42);
        // 상단 냉수 탱크
        ctx.fillStyle = 'rgba(210, 240, 255, 0.82)';
        ctx.beginPath();
        ctx.arc(0, -36, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#3c271a';
        ctx.lineWidth = 1.1;
        ctx.stroke();
        // 중앙 원두 필터 & 유리 코일
        ctx.fillStyle = '#5c3317';
        ctx.fillRect(-4.5, -26, 9, 8);
        ctx.strokeRect(-4.5, -26, 9, 8);
        // 떨어지는 커피 방울 애니메이션!
        const dropPhase = (ts * 0.0014) % 1;
        const dropY = -17 + dropPhase * 9;
        ctx.fillStyle = '#5b2e12';
        ctx.beginPath();
        ctx.arc(0, dropY, 1.8, 0, Math.PI * 2);
        ctx.fill();
        // 하단 황금빛 더치 카라페
        ctx.fillStyle = 'rgba(245, 250, 255, 0.8)';
        ctx.beginPath();
        ctx.arc(0, -7, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#7a3e14';
        ctx.beginPath();
        ctx.arc(0, -5.5, 5.8, 0, Math.PI);
        ctx.fill();
      } else {
        // Lv.4~5: 황금빛 나이트로(질소) 커피 추출 탭 + 자동 푸어오버 스테이션
        // 다크 대리석 베이스
        ctx.fillStyle = '#252930';
        drawRoundRect(ctx, -18, -8, 36, 9, 3);
        ctx.fill();
        ctx.strokeStyle = '#181412';
        ctx.lineWidth = 1.3;
        ctx.stroke();

        // 황금빛 T자형 나이트로 드래프트 타워
        ctx.fillStyle = '#e8b93f';
        ctx.fillRect(-3.5, -36, 7, 28);
        ctx.strokeRect(-3.5, -36, 7, 28);
        drawRoundRect(ctx, -16, -40, 32, 8, 3);
        ctx.fill();
        ctx.stroke();

        // 2개의 빛나는 나이트로 탭 핸들 + 추출 중인 크리미 나이트로 글라스
        const glow = 0.65 + 0.35 * Math.sin(ts * 0.006);
        [-9, 9].forEach((tx) => {
          ctx.fillStyle = '#241b16';
          ctx.fillRect(tx - 1.5, -47, 3, 9);
          ctx.fillStyle = `rgba(255, 224, 102, ${glow.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(tx, -48, 2.8, 0, Math.PI * 2);
          ctx.fill();
          // 나이트로 커피 글라스 (진한 다크브라운 + 상단 크리미 거품)
          ctx.fillStyle = '#3b1e0c';
          ctx.fillRect(tx - 3.5, -18, 7, 10);
          ctx.fillStyle = '#f5dfb8';
          ctx.fillRect(tx - 3.5, -19, 7, 3);
          ctx.strokeStyle = '#3c271a';
          ctx.lineWidth = 1;
          ctx.strokeRect(tx - 3.5, -19, 7, 11);
        });
      }
    },

    // (5) 델리 & 쇼케이스: Lv.1 미니 토스터 -> Lv.2~3 조명 2단 유리 쇼케이스 -> Lv.4~5 대형 브런치 풀 쇼케이스
    drawDeliShowcaseGraphic(ctx, lv, ts) {
      ctx.fillStyle = 'rgba(48, 28, 14, 0.2)';
      ctx.beginPath();
      ctx.ellipse(0, 3, lv >= 4 ? 27 : 20, lv >= 4 ? 12 : 9, 0, 0, Math.PI * 2);
      ctx.fill();

      if (lv === 1) {
        // 귀여운 레트로 옐로우 미니 토스터기 + 노릇한 토스트 2장
        ctx.fillStyle = '#e0a958';
        drawRoundRect(ctx, -9, -20, 8, 9, 2);
        ctx.fill();
        drawRoundRect(ctx, 1, -19, 8, 9, 2);
        ctx.fill();

        ctx.fillStyle = '#ffd452';
        drawRoundRect(ctx, -13, -15, 26, 16, 5);
        ctx.fill();
        ctx.strokeStyle = '#3c271a';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#4a3123';
        ctx.fillRect(9, -10, 2.5, 6);
      } else if (lv <= 3) {
        // 따뜻한 내부 조명이 켜진 2단 유리 쇼케이스 + 샌드위치·크루아상
        // 하단 우드 베이스
        ctx.fillStyle = '#a46c3a';
        drawRoundRect(ctx, -20, -8, 40, 9, 3);
        ctx.fill();
        ctx.strokeStyle = '#3c271a';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // 유리 케이스 내부 따뜻한 황금빛 배경
        const warmGlow = 0.34 + 0.08 * Math.sin(ts * 0.004);
        ctx.fillStyle = `rgba(255, 240, 195, ${warmGlow + 0.48})`;
        ctx.beginPath();
        ctx.moveTo(-19, -8);
        ctx.lineTo(-16, -32);
        ctx.lineTo(16, -32);
        ctx.lineTo(19, -8);
        ctx.closePath();
        ctx.fill();

        // 중간 선반
        ctx.strokeStyle = '#6c492d';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-17, -19);
        ctx.lineTo(17, -19);
        ctx.stroke();

        // 1단: 클럽 샌드위치 2개
        [-8, 6].forEach((sx) => {
          ctx.fillStyle = '#f3d299';
          ctx.beginPath();
          ctx.moveTo(sx - 5, -10);
          ctx.lineTo(sx + 5, -10);
          ctx.lineTo(sx, -17);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#66bb6a';
          ctx.fillRect(sx - 3.5, -13, 7, 1.8);
          ctx.fillStyle = '#ef5350';
          ctx.fillRect(sx - 2.5, -14.5, 5, 1.4);
        });
        // 2단: 골든 크루아상 2개
        [-7, 7].forEach((cx) => {
          ctx.fillStyle = '#d98c38';
          ctx.beginPath();
          ctx.ellipse(cx, -24, 5.5, 3.2, 0, 0, Math.PI * 2);
          ctx.fill();
        });

        // 유리 외곽 프레임 & 반사광
        ctx.strokeStyle = '#3c271a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-19, -8);
        ctx.lineTo(-16, -32);
        ctx.lineTo(16, -32);
        ctx.lineTo(19, -8);
        ctx.closePath();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-12, -29);
        ctx.lineTo(-15, -12);
        ctx.stroke();
      } else {
        // Lv.4~5: 대형 3단 브런치 풀 쇼케이스 (샌드위치·샐러드·도시락 듬뿍 + 상단 LED 바)
        ctx.fillStyle = '#2d2520';
        drawRoundRect(ctx, -26, -8, 52, 10, 3);
        ctx.fill();
        ctx.strokeStyle = '#1b1410';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // 황금 LED 조명 유리 케이스
        const grad = ctx.createLinearGradient(0, -40, 0, -8);
        grad.addColorStop(0, 'rgba(255, 245, 200, 0.92)');
        grad.addColorStop(1, 'rgba(255, 232, 175, 0.82)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(-25, -8);
        ctx.lineTo(-21, -40);
        ctx.lineTo(21, -40);
        ctx.lineTo(25, -8);
        ctx.closePath();
        ctx.fill();

        // 2개의 내부 유리 선반
        [-19, -30].forEach((sy) => {
          ctx.strokeStyle = '#8d643d';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(-22, sy);
          ctx.lineTo(22, sy);
          ctx.stroke();
        });

        // 하단(1단): 푸짐한 브런치 도시락 박스 3개
        [-13, 0, 13].forEach((bx, i) => {
          ctx.fillStyle = '#fffdf7';
          ctx.fillRect(bx - 5, -16, 10, 6);
          ctx.strokeStyle = '#6c492d';
          ctx.lineWidth = 0.9;
          ctx.strokeRect(bx - 5, -16, 10, 6);
          ctx.fillStyle = i === 1 ? '#ef5350' : '#66bb6a';
          ctx.fillRect(bx - 3.5, -15, 7, 3);
        });
        // 중단(2단): 리코타 샐러드 볼 3개
        [-13, 0, 13].forEach((sx) => {
          ctx.fillStyle = '#5cb85c';
          ctx.beginPath();
          ctx.arc(sx, -24, 4.5, Math.PI, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffd54f';
          ctx.beginPath();
          ctx.arc(sx + 1, -25.5, 1.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx - 4.5, -24, 9, 3.5);
        });
        // 상단(3단): 클럽 샌드위치 & 케이크
        [-11, 0, 11].forEach((cx, i) => {
          ctx.fillStyle = i === 1 ? '#f8bbd0' : '#f3d299';
          ctx.beginPath();
          ctx.moveTo(cx - 4.5, -31);
          ctx.lineTo(cx + 4.5, -31);
          ctx.lineTo(cx, -37.5);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#e53935';
          ctx.beginPath();
          ctx.arc(cx, -37.5, 1.5, 0, Math.PI * 2);
          ctx.fill();
        });

        // 황금 상단 LED 바 & 프레임
        ctx.fillStyle = '#ffe066';
        ctx.fillRect(-20, -40, 40, 2.5);
        ctx.strokeStyle = '#2c1e16';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(-25, -8);
        ctx.lineTo(-21, -40);
        ctx.lineTo(21, -40);
        ctx.lineTo(25, -8);
        ctx.closePath();
        ctx.stroke();
      }
    },

    drawSteamPuffs(ctx, x, y, ts, count, color) {
      for (let i = 0; i < count; i++) {
        const phase = ((ts * 0.0009 + i / count) % 1);
        const py = y - phase * 24;
        const px = x + Math.sin(phase * 5 + i) * 3.5;
        const alpha = Math.sin(phase * Math.PI);
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha * 0.8);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px, py, 2.5 + phase * 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    },

    // ==================== 6. 앞쪽 홀 원형 카페 테이블 3세트 & 앉아있는 손님 1~4명 ====================
    drawHallTablesAndGuests(ctx, ts, totalLevel) {
      const guestCount = this.getActiveGuestCount(totalLevel);
      const activeSeats = this.getActiveGuestSeats(guestCount);

      HALL_TABLES.forEach((tbl, ti) => {
        const tp = iso(tbl.u, tbl.v, 0);

        // 뒤쪽 좌석 손님 먼저 그리기 (테이블보다 뒤쪽에 위치)
        const backSeat = activeSeats.find((s) => s.tableIdx === ti && s.seatIdx === 0);
        if (backSeat) {
          this.drawSeatedGuest(ctx, backSeat, GUEST_PALETTES[ti % GUEST_PALETTES.length], ts, ti);
        }

        // 좌우 귀여운 원목 의자
        tbl.seats.forEach((s) => {
          const cp = iso(s.u, s.v, 0);
          ctx.fillStyle = '#9e6836';
          ctx.fillRect(cp.x - 6, cp.y - 10, 12, 4);
          ctx.fillRect(cp.x - 5, cp.y - 6, 2, 7);
          ctx.fillRect(cp.x + 3, cp.y - 6, 2, 7);
        });

        // 원형 카페 테이블 (철제 다리 + 크림 우드 상판)
        ctx.fillStyle = 'rgba(54, 32, 16, 0.2)';
        ctx.beginPath();
        ctx.ellipse(tp.x, tp.y + 1, 17, 8.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#332720';
        ctx.fillRect(tp.x - 2, tp.y - 18, 4, 18);
        ctx.beginPath();
        ctx.ellipse(tp.x, tp.y, 9, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // 상판 두께 + 윗면
        ctx.fillStyle = '#c28b52';
        ctx.beginPath();
        ctx.ellipse(tp.x, tp.y - 16, 18, 9.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff4e0';
        ctx.beginPath();
        ctx.ellipse(tp.x, tp.y - 19, 18, 9.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#4a3123';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // 테이블 위 커피잔 & 브런치 접시
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(tp.x - 8, tp.y - 24, 5.5, 4.5);
        ctx.strokeStyle = '#4a3123';
        ctx.lineWidth = 0.9;
        ctx.strokeRect(tp.x - 8, tp.y - 24, 5.5, 4.5);
        if (totalLevel >= 3) {
          ctx.fillStyle = '#fffdf7';
          ctx.beginPath();
          ctx.ellipse(tp.x + 6, tp.y - 20, 5.5, 3, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#e8a855';
          ctx.beginPath();
          ctx.arc(tp.x + 6, tp.y - 21, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // 앞쪽 좌석 손님 그리기
        const frontSeat = activeSeats.find((s) => s.tableIdx === ti && s.seatIdx === 1);
        if (frontSeat) {
          this.drawSeatedGuest(ctx, frontSeat, GUEST_PALETTES[(ti + 2) % GUEST_PALETTES.length], ts, ti + 2);
        }
      });
    },

    drawSeatedGuest(ctx, seat, pal, ts, seed) {
      const nod = Math.sin(ts * 0.0035 + seed * 1.9) * 1.4;
      const p = iso(seat.u, seat.v, 6);

      ctx.save();
      ctx.translate(p.x, p.y);

      // 상체
      ctx.fillStyle = pal.top;
      drawRoundRect(ctx, -7.5, -18, 15, 16, 5);
      ctx.fill();
      ctx.strokeStyle = '#3c271a';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // 머리
      ctx.fillStyle = '#ffe0bd';
      ctx.beginPath();
      ctx.arc(0, -25 + nod, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 헤어스타일
      ctx.fillStyle = pal.hair;
      ctx.beginPath();
      ctx.arc(0, -27 + nod, 8.9, Math.PI * 0.92, Math.PI * 2.08);
      ctx.fill();
      if (pal.style === 'bun') {
        ctx.beginPath();
        ctx.arc(0, -35 + nod, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // 눈 & 미소
      ctx.fillStyle = '#2c1810';
      ctx.beginPath();
      ctx.arc(-2.5 + seat.dir, -24.5 + nod, 1.1, 0, Math.PI * 2);
      ctx.arc(2.5 + seat.dir, -24.5 + nod, 1.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    },

    // ==================== 7. 천장 펜던트 조명 & 따뜻한 빛 원뿔 ====================
    drawPendantLights(ctx, ts, isCozyDark, isMaster) {
      const lamps = [
        { x: 182, y: 42 },
        { x: 318, y: 36 },
        { x: 454, y: 44 }
      ];
      const glowAlpha = isCozyDark ? 0.26 : 0.14;
      const sway = Math.sin(ts * 0.0018) * 1.6;

      lamps.forEach((lm, idx) => {
        const lx = lm.x + sway * (idx === 1 ? -1 : 1);
        const ly = lm.y;

        // 따뜻한 빛 원뿔
        const cone = ctx.createRadialGradient(lx, ly + 8, 4, lx, ly + 68, 92);
        cone.addColorStop(0, `rgba(255, 232, 150, ${(glowAlpha + 0.1).toFixed(2)})`);
        cone.addColorStop(0.5, `rgba(255, 214, 110, ${glowAlpha.toFixed(2)})`);
        cone.addColorStop(1, 'rgba(255, 214, 110, 0)');
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.moveTo(lx - 10, ly + 4);
        ctx.lineTo(lx + 10, ly + 4);
        ctx.lineTo(lx + 72, ly + 128);
        ctx.lineTo(lx - 72, ly + 128);
        ctx.closePath();
        ctx.fill();

        // 천장 전선
        ctx.strokeStyle = '#332218';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(lm.x, 0);
        ctx.lineTo(lx, ly - 6);
        ctx.stroke();

        // 황동/블랙 펜던트 갓
        ctx.fillStyle = isMaster ? '#e6b84c' : '#4a3123';
        ctx.beginPath();
        ctx.moveTo(lx - 13, ly + 5);
        ctx.quadraticCurveTo(lx, ly - 12, lx + 13, ly + 5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#24150d';
        ctx.lineWidth = 1.3;
        ctx.stroke();

        // 빛나는 에디슨 전구
        ctx.fillStyle = '#fff5b8';
        ctx.beginPath();
        ctx.arc(lx, ly + 6, 4.2, 0, Math.PI * 2);
        ctx.fill();
      });
    },

    // ==================== 8. 하트·골드·별빛 파티클 ====================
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
          ctx.strokeStyle = '#9c6200';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = '#7a4900';
          ctx.font = '900 7px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('G', 0, 0.5);
        } else if (fx.kind === 'smoke') {
          ctx.fillStyle = 'rgba(255, 250, 238, 0.82)';
          ctx.beginPath();
          ctx.arc(0, 0, fx.size * (0.7 + p * 0.6), 0, Math.PI * 2);
          ctx.fill();
        } else {
          // 4각 반짝 별빛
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

    // ==================== 9. 바리스타 말풍선 & 설비 터치 정보 말풍선 ====================
    drawBaristaSpeech(ctx, ts) {
      if (this.inspectBubble) return; // 설비 말풍선이 떠 있을 땐 겹치지 않게 양보
      const b = this.barista;
      if (!b.speech) return;
      const p = iso(0.75, b.v, 56);
      const bob = Math.sin(ts * 0.004) * 1.6;
      const bx = Math.max(92, Math.min(LOGICAL_W - 92, p.x));
      const by = Math.max(54, p.y + bob);

      ctx.save();
      ctx.font = '800 10px "Noto Sans KR", sans-serif';
      const tw = ctx.measureText(b.speech).width + 18;
      const bh = 22;

      drawRoundRect(ctx, bx - tw / 2, by - bh / 2, tw, bh, 11);
      ctx.fillStyle = 'rgba(255, 253, 245, 0.94)';
      ctx.fill();
      ctx.strokeStyle = '#6c492d';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = '#3c2414';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.speech, bx, by + 0.5);
      ctx.restore();
    },

    drawInspectBubble(ctx, bub) {
      const text = `${bub.title} · ${bub.label}`;
      ctx.save();
      ctx.font = '900 10.5px "Noto Sans KR", sans-serif';
      const tw = Math.min(LOGICAL_W - 36, ctx.measureText(text).width + 24);
      const bh = 28;
      const bx = Math.max(tw / 2 + 12, Math.min(LOGICAL_W - tw / 2 - 12, bub.x));
      const by = Math.max(54, bub.y);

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
