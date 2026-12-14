// ============================================================================
// js/weather.js — 진안군 리얼타임 시간(KST)·날씨(Open-Meteo) 연동 & 고시인성 Canvas 오버레이
// - 전북 진안군 좌표(35.7917, 127.4248) 20분 localStorage 캐싱
// - 실제 버프는 100% 실시간 진안 날씨 기준 / 설정 체험 모드는 시각 연출만 즉시 전환
// ============================================================================

(function (global) {
  'use strict';

  const WEATHER_CACHE_KEY = 'coffeebrew_jinan_weather_v2';
  const WEATHER_PREVIEW_KEY = 'coffeebrew_weather_preview_v1';
  const CACHE_TTL_MS = 30 * 60 * 1000; // 30분 캐시
  const FETCH_TIMEOUT_MS = 4000; // 기상 API 4초 타임아웃
  const JINAN_LAT = 35.7917;
  const JINAN_LON = 127.4248;
  const OPEN_METEO_URL =
    'https://api.open-meteo.com/v1/forecast?latitude=35.7917&longitude=127.4248&current=temperature_2m,weather_code,is_day&daily=sunrise,sunset&forecast_days=1&timezone=Asia%2FSeoul';

  const WEATHER_META = {
    SNOW: {
      code: 'SNOW',
      icon: '❄️',
      name: '함박눈',
      buffShort: '원두 +10%',
      buffDetail: '설경 보너스 · 사천성 클리어 원두 +10%'
    },
    RAIN: {
      code: 'RAIN',
      icon: '🌧️',
      name: '시원한 비',
      buffShort: '음료 +10%',
      buffDetail: '빗소리 드립 타임 · 매장 음료 단가 +10%'
    },
    FOG_CLOUD: {
      code: 'FOG_CLOUD',
      icon: '🌫️',
      name: '고원 운해',
      buffShort: '분위기 +15',
      buffDetail: '고원 운해 감성 · 매장 분위기 +15✨'
    },
    CLEAR: {
      code: 'CLEAR',
      icon: '☀️',
      name: '화창한 고원',
      buffShort: '커피부릉 +10%',
      buffDetail: '나들이 호황 · 커피부릉 골드 +10%'
    }
  };

  // WMO 기상 코드 -> 확실한 체감형 4대 모드 통합 판정 (약한 눈/이슬비도 풍성하게 통합!)
  function mapWmoCodeToMode(wmo) {
    const code = Number(wmo);
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'SNOW';
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || (code >= 95 && code <= 99)) return 'RAIN';
    if (code === 3 || code === 45 || code === 48) return 'FOG_CLOUD';
    return 'CLEAR';
  }

  // 전북 진안군(35.79°N, 127.42°E) 계절별 실제 천문 일출·일몰 시각(분 단위, KST) 계산
  // - 겨울(12월): 일출 ~07:25 / 일몰 ~17:15 -> 17:40 이후 완전 야간(night) 전환!
  // - 여름(6월): 일출 ~05:13 / 일몰 ~19:50 -> 20:15 이후 야간 전환!
  function getJinanSunTimesMinutes(nowMs = Date.now()) {
    const kst = new Date(nowMs + 9 * 60 * 60 * 1000);
    const yearStart = Date.UTC(kst.getUTCFullYear(), 0, 0);
    const doy = Math.max(1, Math.min(366, Math.floor((kst.getTime() - yearStart) / 86400000)));
    const rad = Math.PI / 180;
    const gamma = ((2 * Math.PI) / 365) * (doy - 1);
    const eqTimeMin =
      229.18 *
      (0.000075 +
        0.001868 * Math.cos(gamma) -
        0.032077 * Math.sin(gamma) -
        0.014615 * Math.cos(2 * gamma) -
        0.040849 * Math.sin(2 * gamma));
    const declRad =
      0.006918 -
      0.399912 * Math.cos(gamma) +
      0.070257 * Math.sin(gamma) -
      0.006758 * Math.cos(2 * gamma) +
      0.000907 * Math.sin(2 * gamma);
    const latRad = JINAN_LAT * rad;
    const zenithRad = 90.833 * rad;
    const cosH = Math.max(
      -1,
      Math.min(
        1,
        (Math.cos(zenithRad) - Math.sin(latRad) * Math.sin(declRad)) /
          (Math.cos(latRad) * Math.cos(declRad))
      )
    );
    const haDeg = Math.acos(cosH) / rad;
    const solarNoonMin = 720 - 4 * JINAN_LON - eqTimeMin + 9 * 60;
    const sunriseMin = Math.round(solarNoonMin - haDeg * 4);
    const sunsetMin = Math.round(solarNoonMin + haDeg * 4);
    return { sunriseMin, sunsetMin };
  }

  function parseIsoKstMinutes(isoStr) {
    if (!isoStr || typeof isoStr !== 'string') return null;
    const m = isoStr.match(/T(\d{2}):(\d{2})/);
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
  }

  function getKstHour(nowMs = Date.now()) {
    const kst = new Date(nowMs + 9 * 60 * 60 * 1000);
    return kst.getUTCHours();
  }

  function getKstMinutesOfDay(nowMs = Date.now()) {
    const kst = new Date(nowMs + 9 * 60 * 60 * 1000);
    return kst.getUTCHours() * 60 + kst.getUTCMinutes();
  }

  function getKstTimePhase(nowMs = Date.now()) {
    const curMin = getKstMinutesOfDay(nowMs);
    const astro = getJinanSunTimesMinutes(nowMs);
    const sunriseMin = Number.isFinite(realWeather && realWeather.sunriseMin)
      ? realWeather.sunriseMin
      : astro.sunriseMin;
    const sunsetMin = Number.isFinite(realWeather && realWeather.sunsetMin)
      ? realWeather.sunsetMin
      : astro.sunsetMin;

    // 일출 25분 전(여명) ~ 일출 후 95분: 아침
    if (curMin >= sunriseMin - 25 && curMin < sunriseMin + 95) return 'morning';
    // 일출 후 95분 ~ 일몰 35분 전: 낮
    if (curMin >= sunriseMin + 95 && curMin < sunsetMin - 35) return 'day';
    // 일몰 35분 전 ~ 일몰 후 24분(박명 종료 직전): 노을
    if (curMin >= sunsetMin - 35 && curMin < sunsetMin + 24) return 'sunset';
    // 일몰 24분 이후 ~ 다음날 여명 전: 완전한 밤!
    return 'night';
  }

  // 통신 실패 시 계절/시간 기반 안전한 진안고원 기본 기상값
  function buildSeasonalFallback(nowMs = Date.now()) {
    const kst = new Date(nowMs + 9 * 60 * 60 * 1000);
    const month = kst.getUTCMonth() + 1;
    let temp = 14;
    if (month === 12 || month <= 2) temp = -1;
    else if (month >= 3 && month <= 5) temp = 13;
    else if (month >= 6 && month <= 8) temp = 25;
    else temp = 15;
    return {
      mode: 'CLEAR',
      temperature: temp,
      weatherCode: 0,
      fetchedAt: nowMs,
      isLive: false
    };
  }

  let realWeather = buildSeasonalFallback();
  let previewMode = 'live'; // 'live' | 'snow' | 'rain' | 'night' | 'off'
  const listeners = [];

  // 캔버스 파티클 상태
  let overlayCanvas = null;
  let overlayCtx = null;
  let rafId = null;
  let lastTs = 0;
  let snowFlakes = [];
  let rainDrops = [];
  let rainSplashes = [];
  let fogBands = [];
  let nightStars = [];
  let lastParticleWeather = '';

  function loadSavedPreview() {
    try {
      const saved = localStorage.getItem(WEATHER_PREVIEW_KEY);
      if (saved && ['live', 'snow', 'rain', 'night', 'off'].includes(saved)) {
        previewMode = saved;
      }
    } catch {
      // ignore
    }
  }

  function loadCachedWeather() {
    try {
      const raw = localStorage.getItem(WEATHER_CACHE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      const age = Date.now() - (Number(parsed && parsed.fetchedAt) || 0);
      if (parsed && parsed.mode && Number.isFinite(Number(parsed.temperature)) && parsed.isLive && age >= 0 && age < CACHE_TTL_MS) {
        realWeather = {
          mode: WEATHER_META[parsed.mode] ? parsed.mode : 'CLEAR',
          temperature: Math.round(Number(parsed.temperature)),
          weatherCode: Number(parsed.weatherCode) || 0,
          sunriseMin: Number.isFinite(Number(parsed.sunriseMin)) ? Number(parsed.sunriseMin) : null,
          sunsetMin: Number.isFinite(Number(parsed.sunsetMin)) ? Number(parsed.sunsetMin) : null,
          fetchedAt: Number(parsed.fetchedAt) || 0,
          isLive: true
        };
        return true;
      }
    } catch {
      // ignore
    }
    realWeather = buildSeasonalFallback();
    return false;
  }

  function saveCachedWeather(data) {
    try {
      localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(data));
    } catch {
      // ignore
    }
  }

  function notifyListeners() {
    applyBodyClasses();
    listeners.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore
      }
    });
  }

  // 시각 연출용 현재 상태 (체험 모드 반영)
  function getVisualState() {
    const kstPhase = getKstTimePhase();
    if (previewMode === 'off') {
      return { enabled: false, weather: 'CLEAR', timePhase: kstPhase, isPreview: true, previewMode };
    }
    if (previewMode === 'snow') {
      return { enabled: true, weather: 'SNOW', timePhase: kstPhase === 'night' ? 'night' : 'day', isPreview: true, previewMode };
    }
    if (previewMode === 'rain') {
      return { enabled: true, weather: 'RAIN', timePhase: kstPhase === 'night' ? 'night' : 'day', isPreview: true, previewMode };
    }
    if (previewMode === 'night') {
      return { enabled: true, weather: 'CLEAR', timePhase: 'night', isPreview: true, previewMode };
    }
    return {
      enabled: true,
      weather: realWeather.mode,
      timePhase: kstPhase,
      isPreview: false,
      previewMode: 'live'
    };
  }

  // 공정성을 위해 버프 수치는 실시간 진안군 기상 검증(또는 30분 이내 유효 캐시) 성공 시에만 적용!
  function getRealBuffs() {
    const mode = realWeather.mode || 'CLEAR';
    const live = Boolean(realWeather.isLive);
    return {
      mode,
      isLive: live,
      puzzleBeanBonusPct: live && mode === 'SNOW' ? 0.10 : 0,
      drinkPriceBonusPct: live && mode === 'RAIN' ? 0.10 : 0,
      vibeBonus: live && mode === 'FOG_CLOUD' ? 15 : 0,
      truckGoldBonusPct: live && mode === 'CLEAR' ? 0.10 : 0
    };
  }

  function getBadgeInfo() {
    const mode = realWeather.mode || 'CLEAR';
    const base = WEATHER_META[mode] || WEATHER_META.CLEAR;
    const phase = getKstTimePhase();
    const live = Boolean(realWeather.isLive);
    const phaseMeta = {
      morning: { icon: '🌅', name: '아침 고원' },
      day: { icon: '☀️', name: '화창한 고원' },
      sunset: { icon: '🌇', name: '노을 고원' },
      night: { icon: '🌙', name: '별빛 야간' }
    }[phase] || { icon: '☀️', name: '화창한 고원' };

    const icon = !live
      ? phaseMeta.icon
      : mode === 'CLEAR'
        ? phaseMeta.icon
        : phase === 'night'
          ? `${base.icon}`
          : base.icon;
    const name = !live
      ? phaseMeta.name
      : mode === 'CLEAR'
        ? phaseMeta.name
        : phase === 'night'
          ? `${base.name} · 야간`
          : base.name;
    const tempTxt = `${realWeather.temperature}°C`;
    const previewLabels = { snow: '❄️ 함박눈 체험', rain: '🌧️ 빗소리 체험', night: '🌙 별밤 체험', off: '효과 끔' };
    const buffShort = live ? base.buffShort : '기본 날씨 · 버프 대기';
    const buffDetail = live ? base.buffDetail : '실시간 기상 연결 대기 중 (KST 계절 기본 연출 적용 · 버프 미적용)';

    return {
      icon,
      name,
      tempTxt,
      buffShort,
      buffDetail,
      isLive: live,
      previewMode,
      previewTag: previewMode !== 'live' ? previewLabels[previewMode] : '',
      text: live
        ? `📍 진안 현재 ${icon} ${tempTxt} · ${name} (${buffShort})`
        : `📍 진안 고원 ${icon} ${tempTxt} · ${name} (${buffShort})`
    };
  }

  function applyBodyClasses() {
    if (!document.body) return;
    const vs = getVisualState();
    const b = document.body.classList;
    b.remove(
      'weather-snow', 'weather-rain', 'weather-fog', 'weather-clear', 'weather-off',
      'time-morning', 'time-day', 'time-sunset', 'time-night'
    );
    if (!vs.enabled) {
      b.add('weather-off');
    } else {
      if (vs.weather === 'SNOW') b.add('weather-snow');
      else if (vs.weather === 'RAIN') b.add('weather-rain');
      else if (vs.weather === 'FOG_CLOUD') b.add('weather-fog');
      else b.add('weather-clear');
    }
    b.add(`time-${vs.timePhase}`);
  }

  // ==================== 고시인성 풀스크린 Canvas 파티클 엔진 ====================
  function resizeOverlay() {
    if (!overlayCanvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (overlayCanvas.width !== Math.round(w * dpr) || overlayCanvas.height !== Math.round(h * dpr)) {
      overlayCanvas.width = Math.round(w * dpr);
      overlayCanvas.height = Math.round(h * dpr);
      overlayCanvas.style.width = `${w}px`;
      overlayCanvas.style.height = `${h}px`;
    }
  }

  function initParticles(weather, w, h) {
    lastParticleWeather = weather;
    snowFlakes = [];
    rainDrops = [];
    rainSplashes = [];
    fogBands = [];
    nightStars = [];

    if (weather === 'SNOW') {
      // 원경(42) + 중경(45) + 근경 함박눈/육각눈꽃(28) = 총 115개 고시인성!
      for (let i = 0; i < 115; i++) {
        const layer = i < 42 ? 0 : i < 87 ? 1 : 2;
        snowFlakes.push({
          x: Math.random() * (w + 80) - 40,
          y: Math.random() * h,
          layer,
          r: layer === 0 ? 1.8 + Math.random() * 1.4 : layer === 1 ? 3.2 + Math.random() * 2.2 : 5.4 + Math.random() * 3.2,
          vy: layer === 0 ? 28 + Math.random() * 18 : layer === 1 ? 48 + Math.random() * 26 : 68 + Math.random() * 34,
          vx: -(12 + layer * 10 + Math.random() * 14),
          swayAmp: 12 + layer * 11,
          swayFreq: 0.9 + Math.random() * 1.1,
          phase: Math.random() * Math.PI * 2,
          isCrystal: layer === 2 && i % 3 === 0,
          alpha: layer === 0 ? 0.62 : layer === 1 ? 0.85 : 0.96
        });
      }
    } else if (weather === 'RAIN') {
      // 선명한 사선 빗줄기 125줄 + 하단 빗방울 물파문
      for (let i = 0; i < 125; i++) {
        const fast = i % 3 === 0;
        rainDrops.push({
          x: Math.random() * (w + 180) - 40,
          y: Math.random() * h,
          len: fast ? 22 + Math.random() * 14 : 13 + Math.random() * 10,
          vy: fast ? 620 + Math.random() * 200 : 440 + Math.random() * 160,
          vx: fast ? -135 : -95,
          lw: fast ? 1.85 : 1.25,
          alpha: fast ? 0.68 : 0.44
        });
      }
    } else if (weather === 'FOG_CLOUD') {
      for (let i = 0; i < 7; i++) {
        fogBands.push({
          x: Math.random() * w,
          y: h * (0.14 + i * 0.12),
          rx: 150 + Math.random() * 180,
          ry: 38 + Math.random() * 32,
          vx: (i % 2 === 0 ? 1 : -1) * (10 + Math.random() * 12),
          alpha: 0.14 + Math.random() * 0.12
        });
      }
    }

    // 야간 반짝임 별빛 풀 (CLEAR/야간 공통)
    for (let i = 0; i < 42; i++) {
      nightStars.push({
        x: Math.random() * w,
        y: Math.random() * (h * 0.42),
        r: 1.0 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2,
        speed: 1.6 + Math.random() * 2.4
      });
    }
  }

  function drawCrystalFlake(ctx, x, y, r, rot, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.lineTo(r, 0);
      ctx.stroke();
    }
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.9})`;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  let overlayActive = true;

  function renderOverlayFrame(ts) {
    if (!overlayActive) {
      rafId = null;
      return;
    }
    rafId = requestAnimationFrame(renderOverlayFrame);
    if (!overlayCanvas || !overlayCtx) return;

    const dt = Math.min(0.05, Math.max(0.004, (ts - lastTs) / 1000));
    lastTs = ts;

    resizeOverlay();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = overlayCanvas.width / dpr;
    const h = overlayCanvas.height / dpr;
    const ctx = overlayCtx;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const vs = getVisualState();
    if (!vs.enabled) {
      ctx.restore();
      return;
    }

    // 사천성 집중 모드 중에는 패 시인성 보호를 위해 은은하게 18%로 자동 감쇠
    const isPuzzle = document.body.classList.contains('is-puzzle-mode');
    if (isPuzzle) {
      ctx.globalAlpha = 0.18;
    }

    if (lastParticleWeather !== vs.weather || (vs.weather === 'SNOW' && snowFlakes.length === 0) || (vs.weather === 'RAIN' && rainDrops.length === 0)) {
      initParticles(vs.weather, w, h);
    }

    // 1) ❄️ 진안고원 함박눈 (원경·중경·근경 + 육각 눈꽃)
    if (vs.weather === 'SNOW') {
      const tSec = ts * 0.001;
      for (let i = 0; i < snowFlakes.length; i++) {
        const f = snowFlakes[i];
        f.y += f.vy * dt;
        f.x += (f.vx + Math.sin(tSec * f.swayFreq + f.phase) * f.swayAmp) * dt;
        if (f.y > h + 16) {
          f.y = -14;
          f.x = Math.random() * (w + 100);
        }
        if (f.x < -30) f.x = w + 24;
        if (f.x > w + 40) f.x = -20;

        if (f.isCrystal) {
          drawCrystalFlake(ctx, f.x, f.y, f.r, tSec * 0.6 + f.phase, f.alpha);
        } else {
          // 뽀얀 후광 + 선명한 흰 눈송이 코어
          ctx.fillStyle = `rgba(220, 240, 255, ${f.alpha * 0.32})`;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r * 1.65, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 2) 🌧️ 시원한 빗줄기 + 하단 빗방울 물파문(Splash ring)
    if (vs.weather === 'RAIN') {
      ctx.lineCap = 'round';
      for (let i = 0; i < rainDrops.length; i++) {
        const d = rainDrops[i];
        d.x += d.vx * dt;
        d.y += d.vy * dt;

        if (d.y > h - 18) {
          if (rainSplashes.length < 28 && Math.random() < 0.34) {
            rainSplashes.push({
              x: d.x,
              y: h - 14 - Math.random() * (h * 0.26),
              r: 2,
              maxR: 11 + Math.random() * 9,
              life: 0,
              maxLife: 0.38 + Math.random() * 0.2
            });
          }
          d.y = -24 - Math.random() * 40;
          d.x = Math.random() * (w + 180);
        }
        if (d.x < -40) d.x = w + 60;

        ctx.strokeStyle = `rgba(195, 232, 255, ${d.alpha})`;
        ctx.lineWidth = d.lw;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.vx * 0.032, d.y - d.len);
        ctx.stroke();
      }

      // 톡톡 튀어 오르는 동그란 빗방울 물파문
      for (let i = rainSplashes.length - 1; i >= 0; i--) {
        const sp = rainSplashes[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          rainSplashes.splice(i, 1);
          continue;
        }
        const p = sp.life / sp.maxLife;
        const rad = 2 + p * sp.maxR;
        ctx.strokeStyle = `rgba(220, 242, 255, ${(1 - p) * 0.72})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, rad, rad * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 3) 🌫️ 고원 운해/흐림: 부드러운 안개 띠 유영
    if (vs.weather === 'FOG_CLOUD') {
      for (let i = 0; i < fogBands.length; i++) {
        const fb = fogBands[i];
        fb.x += fb.vx * dt;
        if (fb.x > w + fb.rx) fb.x = -fb.rx;
        if (fb.x < -fb.rx) fb.x = w + fb.rx;
        const grad = ctx.createRadialGradient(fb.x, fb.y, 10, fb.x, fb.y, fb.rx);
        grad.addColorStop(0, `rgba(244, 249, 252, ${fb.alpha})`);
        grad.addColorStop(1, 'rgba(244, 249, 252, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(fb.x, fb.y, fb.rx, fb.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4) ☀️ 맑은 낮: 상단 따뜻한 햇살 광원 / 🌙 밤: 총총한 별빛 깜빡임
    if (vs.weather === 'CLEAR' && vs.timePhase === 'day' && !isPuzzle) {
      const sunGrad = ctx.createRadialGradient(w * 0.16, 0, 10, w * 0.16, 0, Math.min(w * 0.72, 340));
      sunGrad.addColorStop(0, 'rgba(255, 244, 180, 0.28)');
      sunGrad.addColorStop(0.5, 'rgba(255, 224, 130, 0.10)');
      sunGrad.addColorStop(1, 'rgba(255, 224, 130, 0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, w, h * 0.45);
    } else if (vs.timePhase === 'night' && vs.weather !== 'RAIN' && !isPuzzle) {
      const tSec = ts * 0.001;
      for (let i = 0; i < nightStars.length; i++) {
        const st = nightStars[i];
        const a = 0.25 + (0.5 + 0.5 * Math.sin(tSec * st.speed + st.phase)) * 0.65;
        ctx.fillStyle = `rgba(255, 250, 215, ${a})`;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  // ==================== 공개 기상 서비스 (window.CBWeather) ====================
  const WeatherService = {
    init(canvasEl) {
      loadSavedPreview();
      const cacheFresh = loadCachedWeather();
      overlayCanvas = canvasEl || document.getElementById('jinan-weather-canvas');
      if (overlayCanvas) {
        overlayCtx = overlayCanvas.getContext('2d');
        resizeOverlay();
        window.addEventListener('resize', () => {
          resizeOverlay();
          if (overlayCanvas) {
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            initParticles(getVisualState().weather, overlayCanvas.width / dpr, overlayCanvas.height / dpr);
          }
        });
        lastTs = performance.now();
        if (!rafId) rafId = requestAnimationFrame(renderOverlayFrame);
      }

      applyBodyClasses();
      if (!cacheFresh) {
        this.fetchLiveWeather();
      }

      // 30분마다 진안군 실시간 기상 재조회, 1분마다 KST 시간대(아침/낮/노을/밤) 자동 동기화, 온라인 복귀 시 자동 갱신
      setInterval(() => this.fetchLiveWeather(), CACHE_TTL_MS);
      setInterval(() => notifyListeners(), 60 * 1000);
      window.addEventListener('online', () => {
        if (!realWeather.isLive || Date.now() - (realWeather.fetchedAt || 0) >= CACHE_TTL_MS) {
          this.fetchLiveWeather();
        }
      });
    },

    async fetchLiveWeather() {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS) : null;
      try {
        const res = await fetch(OPEN_METEO_URL, {
          cache: 'no-store',
          signal: controller ? controller.signal : undefined
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        const cur = json && json.current;
        if (!cur || typeof cur.weather_code === 'undefined') throw new Error('Invalid payload');

        const sunriseIso = json && json.daily && Array.isArray(json.daily.sunrise) ? json.daily.sunrise[0] : null;
        const sunsetIso = json && json.daily && Array.isArray(json.daily.sunset) ? json.daily.sunset[0] : null;

        realWeather = {
          mode: mapWmoCodeToMode(cur.weather_code),
          temperature: Math.round(Number(cur.temperature_2m) || 0),
          weatherCode: Number(cur.weather_code) || 0,
          sunriseMin: parseIsoKstMinutes(sunriseIso),
          sunsetMin: parseIsoKstMinutes(sunsetIso),
          fetchedAt: Date.now(),
          isLive: true
        };
        saveCachedWeather(realWeather);
        notifyListeners();
        return realWeather;
      } catch {
        // 통신 실패·타임아웃 시 30분 이내 유효 캐시가 없으면 KST 계절·시간대 기본값으로 안전 전환
        if (!loadCachedWeather()) {
          realWeather = buildSeasonalFallback();
        }
        notifyListeners();
        return realWeather;
      } finally {
        if (timer) clearTimeout(timer);
      }
    },

    setPreviewMode(mode) {
      if (!['live', 'snow', 'rain', 'night', 'off'].includes(mode)) return;
      previewMode = mode;
      try {
        localStorage.setItem(WEATHER_PREVIEW_KEY, mode);
      } catch {
        // ignore
      }
      if (overlayCanvas) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        initParticles(getVisualState().weather, overlayCanvas.width / dpr, overlayCanvas.height / dpr);
      }
      notifyListeners();
    },

    getPreviewMode() {
      return previewMode;
    },

    getRealWeather() {
      return { ...realWeather };
    },

    getRealBuffs,
    getVisualState,
    getBadgeInfo,
    getKstTimePhase,

    setActive(flag) {
      const next = Boolean(flag);
      if (overlayActive === next && Boolean(rafId) === next) return;
      overlayActive = next;
      if (next) {
        if (overlayCanvas && !rafId) {
          lastTs = performance.now();
          rafId = requestAnimationFrame(renderOverlayFrame);
        }
      } else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    },

    pause() {
      this.setActive(false);
    },

    resume() {
      this.setActive(true);
    },

    onChange(fn) {
      if (typeof fn === 'function') listeners.push(fn);
    }
  };

  global.CBWeather = WeatherService;
})(window);
