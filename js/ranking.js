// ============================================================================
// js/ranking.js — Supabase 간편 아이디(계정·클라우드 자동 저장) & 우리동네 랭킹전 통합 모듈
// - window.CBAccount : 3초 아이디 만들기 / 로그인 / SHA-256 PIN 해시 / 8초 쓰로틀 자동 저장
// - window.CBRanking : 진안군 11개 읍·면 3탭 실시간 랭킹 / TOP 5 대항전 / 하루 1회 카페 응원 RPC
// - 네트워크 오류 또는 키 미설정 시 로컬스토리지 & 연습 리그로 자동 폴백
// ============================================================================

(function (global) {
  'use strict';

  const CBConfig = global.CBConfig;
  const {
    GAME_CONFIG,
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    JINAN_REGIONS,
    PROFILE_REGIONS,
    BUILDING_STAGES,
    ALL_FURNITURE_MAP,
    SPECIAL_MAP,
    getCurrentWeekIndex,
    getKstWeekKey,
    getWeeklyPickupInfo
  } = global.CBConfig;
  const State = global.CBState;

  const CLOUD_SESSION_KEY = 'coffeebrew_cloud_session_v1';
  const LOCAL_BOARD_KEY = 'coffeebrew_local_ranking_v2';
  const LOGIN_GUARD_KEY = 'coffeebrew_login_guard_v1';
  const DEVICE_PRIMARY_KEY = 'coffeebrew_device_primary_account_v1';
  const VALID_PROFILE_REGIONS =
    Array.isArray(PROFILE_REGIONS) && PROFILE_REGIONS.length ? PROFILE_REGIONS : [...JINAN_REGIONS, '진안 방문객'];
  const RANKING_THROTTLE_MS = 5000;

  function getSafeDeviceUuid() {
    return State && typeof State.getDeviceUuid === 'function' ? State.getDeviceUuid() : '';
  }

  function isDeviceScoreAllowedForPlayer(playerId, periodType, periodKey) {
    const pid = String(playerId || '').trim().toLowerCase();
    if (!pid || pid.startsWith('guest_')) return { ok: true };
    try {
      const raw = localStorage.getItem(DEVICE_PRIMARY_KEY);
      const map = raw ? JSON.parse(raw) : {};
      const slotKey = `${periodType}:${periodKey}`;
      const existing = map && typeof map === 'object' ? map[slotKey] : '';
      if (existing && existing !== pid) {
        return {
          ok: false,
          primaryPlayerId: existing,
          reason: '이 기기에서는 이미 주력 계정으로 랭킹이 등록되어 있어요 (1기기 1계정 정책).'
        };
      }
      return { ok: true };
    } catch {
      return { ok: true };
    }
  }

  function claimDevicePrimaryForPlayer(playerId, periodType, periodKey) {
    const pid = String(playerId || '').trim().toLowerCase();
    if (!pid || pid.startsWith('guest_')) return;
    try {
      const raw = localStorage.getItem(DEVICE_PRIMARY_KEY);
      const map = raw && typeof JSON.parse(raw) === 'object' ? JSON.parse(raw) : {};
      const slotKey = `${periodType}:${periodKey}`;
      if (!map[slotKey]) {
        map[slotKey] = pid;
        localStorage.setItem(DEVICE_PRIMARY_KEY, JSON.stringify(map));
      }
    } catch {
      // ignore
    }
  }
  const AUTO_SAVE_INTERVAL_MS = 3500;
  const NETWORK_TIMEOUT_MS = 4500;
  const LOGIN_MAX_FAILS = 5;
  const LOGIN_LOCK_MS = 60 * 1000;

  // 네트워크 응답 지연 시 무한 대기를 방지하는 타임아웃 래퍼
  function withTimeout(promise, ms = NETWORK_TIMEOUT_MS) {
    let timer = null;
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('NETWORK_TIMEOUT')), ms);
    });
    return Promise.race([promise, timeoutPromise]).finally(() => {
      if (timer) clearTimeout(timer);
    });
  }

  // 무차별 대입(Brute-force) 방어: 5회 연속 로그인 실패 시 60초 쿨다운 잠금
  function readLoginGuardMap() {
    try {
      const raw = localStorage.getItem(LOGIN_GUARD_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore
    }
    return {};
  }

  function saveLoginGuardMap(map) {
    try {
      localStorage.setItem(LOGIN_GUARD_KEY, JSON.stringify(map));
    } catch {
      // ignore
    }
  }

  function getLoginCooldownInfo(rawId = '') {
    const now = Date.now();
    const key = String(rawId || '').replace(/\s+/g, '').toLowerCase() || '__global__';
    const map = readLoginGuardMap();
    const rec = map[key] || map.__global__ || null;
    if (!rec) return { locked: false, remainSec: 0, failCount: 0 };
    if (rec.lockUntil && now < rec.lockUntil) {
      return {
        locked: true,
        remainSec: Math.ceil((rec.lockUntil - now) / 1000),
        failCount: Number(rec.failCount) || LOGIN_MAX_FAILS
      };
    }
    return { locked: false, remainSec: 0, failCount: Number(rec.failCount) || 0 };
  }

  function recordLoginFailure(rawId = '') {
    const now = Date.now();
    const key = String(rawId || '').replace(/\s+/g, '').toLowerCase() || '__global__';
    const map = readLoginGuardMap();
    const cur = map[key] && (!map[key].lockUntil || now >= map[key].lockUntil)
      ? map[key]
      : { failCount: 0, lockUntil: 0 };
    const nextCount = (Number(cur.failCount) || 0) + 1;
    const locked = nextCount >= LOGIN_MAX_FAILS;
    const nextRec = {
      failCount: locked ? 0 : nextCount,
      lockUntil: locked ? now + LOGIN_LOCK_MS : 0
    };
    map[key] = nextRec;
    map.__global__ = nextRec;
    saveLoginGuardMap(map);
    return {
      locked,
      remainSec: locked ? Math.ceil(LOGIN_LOCK_MS / 1000) : 0,
      failCount: nextCount,
      remainingTries: Math.max(0, LOGIN_MAX_FAILS - nextCount)
    };
  }

  function clearLoginFailures(rawId = '') {
    const key = String(rawId || '').replace(/\s+/g, '').toLowerCase() || '__global__';
    const map = readLoginGuardMap();
    delete map[key];
    delete map.__global__;
    saveLoginGuardMap(map);
  }

  let sbClient = null;
  let lastRankingSyncAt = 0;
  let lastCloudSaveAt = 0;
  let autoSaveTimer = null;
  let session = null;
  const accountListeners = [];

  // 랭킹 보드 메모리 전용 캐시 (30초 TTL + in-flight Promise 중복 제거, localStorage 미사용)
  const BOARD_CACHE_TTL_MS = 30000;
  const boardCacheBySeason = {};
  const inFlightBoardBySeason = {};
  let resolvedRankingSelectCols = null;
  let useTownViewFallback = false;

  function clearBoardsMemoryCache() {
    Object.keys(boardCacheBySeason).forEach((k) => {
      delete boardCacheBySeason[k];
    });
  }

  // 월간 커피부릉 이벤트 동기화 & 30초 메모리 캐시
  let lastMonthlySyncAt = 0;
  const MONTHLY_CACHE_TTL_MS = 30000;
  const monthlyStandingsCache = {};
  const inFlightMonthlyByKey = {};

  function clearMonthlyMemoryCache() {
    Object.keys(monthlyStandingsCache).forEach((k) => {
      delete monthlyStandingsCache[k];
    });
  }

  function previousMonthKey(monthKey) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(monthKey || ''));
    if (!m) return '';
    const y = Number(m[1]);
    const mo = Number(m[2]);
    return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`;
  }

  async function syncMonthlySnapshot(options = {}) {
    const force = Boolean(options && options.force);
    const now = Date.now();
    if (!force && now - lastMonthlySyncAt < 20000) return { ok: true, skipped: true };
    if (!isSupabaseConfigured()) return { ok: false, offline: true };
    const client = getSupabaseClient();
    if (!client) return { ok: false, offline: true };

    const me = State.ensureMonthlyEvent();
    const sess = loadSession();
    const playerId = sess ? sess.user_id : State.getPlayerId();
    const prof = State.get().profile || {};
    // v119: 누적 상한 완전 해제 — 보류된 증가분(pendingDelta)을 상한 없이 전송
    const evMo = State.ensureScoreEvidence ? State.ensureScoreEvidence() : { moClears: 0, moPlaySec: 0 };
    const sentClears = evMo.moClears;
    const sentPlaySec = evMo.moPlaySec;
    const delta = Math.max(0, Math.round(me.pendingDelta || 0));
    const nickname = sess ? sess.nickname : (String(prof.nickname || '').trim().slice(0, 12) || '게스트 바리스타');
    const rawTown = sess ? sess.town : (prof.town || prof.region || '진안읍');
    const town = VALID_PROFILE_REGIONS.includes(rawTown) ? rawTown : '진안읍';
    const isVerified = State.isQrVerified ? State.isQrVerified() : Boolean(prof.isVerified);
    const deviceUuid = getSafeDeviceUuid();
    const monthKey = CBConfig.getKstMonthKey();

    if (delta > 0) {
      const devCheck = isDeviceScoreAllowedForPlayer(playerId, 'month', monthKey);
      if (!devCheck.ok) {
        return { ok: false, reason: 'device_account_limit', error: devCheck.reason };
      }
    }

    try {
      const myAvatar =
        global.CBAvatarConfig && typeof global.CBAvatarConfig.getEquippedConfig === 'function'
          ? global.CBAvatarConfig.getEquippedConfig()
          : null;
      const baseParams = {
        p_player_id: playerId,
        p_nickname: nickname,
        p_town: town,
        p_is_jinan_local: typeof me.isJinanLocal === 'boolean' ? me.isJinanLocal : (town !== '진안 방문객'),
        p_dispatch_place: me.dispatchPlace || '',
        p_dispatch_note: me.dispatchNote || '',
        p_score_delta: delta
      };
      let { data, error } = await withTimeout(
        client.rpc('upsert_monthly_coffeevroom', {
          ...baseParams,
          p_delivery_contact: me.deliveryContact || null,
          p_is_verified: isVerified,
          p_device_uuid: deviceUuid || null,
          p_play_duration_sec: sentPlaySec,
          p_cleared_stages: sentClears
        })
      );
      // 하위 호환 폴백: DB에 v114 RPC 시그니처가 아직 적용 전이면 기존 7파라미터로 재시도
      if (error && /function|signature|parameter|42883|pgrst202/i.test(String(error.message || error.code || ''))) {
        const fb = await withTimeout(client.rpc('upsert_monthly_coffeevroom', baseParams));
        data = fb.data;
        error = fb.error;
      }
      if (!error && myAvatar) {
        client
          .rpc('update_monthly_avatar_config', {
            p_player_id: playerId,
            p_avatar_config: myAvatar
          })
          .catch(() => {});
      }
      if (error) {
        console.warn('[Monthly] sync failed:', error.message);
        return { ok: false, error: error.message };
      }
      lastMonthlySyncAt = now;
      const payload = data || {};
      if (payload.ok) {
        if (delta > 0) claimDevicePrimaryForPlayer(playerId, 'month', monthKey);
        // 서버가 수락한 증거만큼 장부 차감 + 서버가 자른 양만큼만 차감 (재시도 시 중복 누적 방지)
        if (State.consumeScoreEvidence) State.consumeScoreEvidence('mo', sentClears, sentPlaySec);
        const applied = Math.max(0, Number(payload.applied_delta) || 0);
        me.pendingDelta = Math.max(0, (me.pendingDelta || 0) - applied);
        me.serverScore = Math.max(0, Number(payload.monthly_score) || 0);
        if (me.serverScore > me.monthlyScore) me.monthlyScore = me.serverScore;
        State.save();
        if (applied > 0 || force) {
          clearMonthlyMemoryCache();
        }
      } else if (payload.reason === 'device_account_limit') {
        return { ok: false, reason: 'device_account_limit', error: payload.error || '1기기 1계정 제한으로 점수가 반영되지 않았습니다.' };
      } else if (['too_fast', 'score_exceeds_max', 'time_mismatch', 'no_evidence', 'device_required'].includes(payload.reason)) {
        // 비정상 요청으로 판정: 무한 재시도를 막기 위해 보류 중인 증거·점수 증가분 초기화
        console.warn('[Monthly] server rejected score submit:', payload.reason);
        if (State.resetScoreEvidence) State.resetScoreEvidence();
        me.pendingDelta = 0;
        State.save();
        return { ok: false, reason: payload.reason, rejected: true };
      }
      return { ok: true, monthly: payload };
    } catch (err) {
      return { ok: false, offline: true, error: err && err.message };
    }
  }

  async function fetchMonthlyStandings(monthKey, options = {}) {
    const force = Boolean(options && options.force);
    const key = String(monthKey || CBConfig.getKstMonthKey());
    if (!force) {
      const cached = monthlyStandingsCache[key];
      if (cached && Date.now() - cached.fetchedAt < MONTHLY_CACHE_TTL_MS) {
        return cached.res;
      }
      if (inFlightMonthlyByKey[key]) {
        return inFlightMonthlyByKey[key];
      }
    }
    if (!isSupabaseConfigured()) return { ok: false, offline: true };
    const client = getSupabaseClient();
    if (!client) return { ok: false, offline: true };
    const sess = loadSession();

    const runner = (async () => {
      try {
        const { data, error } = await withTimeout(
          client.rpc('get_monthly_coffeevroom_standings', {
            p_month_key: monthKey || null,
            p_player_id: sess ? sess.user_id : State.getPlayerId()
          })
        );
        if (error) return { ok: false, error: error.message };
        const out = { ok: true, monthly: data };
        monthlyStandingsCache[key] = { fetchedAt: Date.now(), res: out };
        return out;
      } catch (err) {
        return { ok: false, offline: true, error: err && err.message };
      }
    })();

    inFlightMonthlyByKey[key] = runner;
    try {
      return await runner;
    } finally {
      if (inFlightMonthlyByKey[key] === runner) {
        delete inFlightMonthlyByKey[key];
      }
    }
  }

  // 월초 1회: 지난달 우승 확인 → 서버 토큰 발급. 오프라인이면 다음 접속으로 미룬다.
  async function checkMonthlyWinner(options = {}) {
    const me = State.ensureMonthlyEvent();
    const info = CBConfig.getKstMonthDayInfo();
    const targetMonth = me.prevMonthKey || previousMonthKey(info.monthKey);
    if (!targetMonth) return { ok: false, reason: 'no_prev_month' };
    if (!options.force && me.winnerCheckMonth === targetMonth) return { ok: false, reason: 'already_checked' };
    if (me.claimedWinMonths.includes(targetMonth)) return { ok: false, reason: 'already_claimed' };
    if (!isSupabaseConfigured()) return { ok: false, offline: true };
    const client = getSupabaseClient();
    if (!client) return { ok: false, offline: true };
    const sess = loadSession();
    const playerId = sess ? sess.user_id : (State.getPlayerId ? State.getPlayerId() : '');
    if (!playerId) return { ok: false, reason: 'guest' };
    try {
      const { data, error } = await withTimeout(
        client.rpc('claim_monthly_coffeevroom', {
          p_month_key: targetMonth,
          p_player_id: playerId
        })
      );
      me.winnerCheckMonth = targetMonth;
      if (error) {
        State.save();
        return { ok: false, error: error.message };
      }
      const payload = data || {};
      if (!payload.ok) {
        State.save();
        return { ok: false, reason: payload.reason || 'not_winner' };
      }
      me.pendingWin = {
        monthKey: payload.month_key || targetMonth,
        token: String(payload.token || ''),
        code: 'CB-' + (payload.month_key || targetMonth) + '-' + (payload.token || '')
      };
      me.claimedWinMonths = [...new Set([...(me.claimedWinMonths || []), targetMonth])].slice(-12);
      State.save();
      return { ok: true, win: me.pendingWin };
    } catch (err) {
      return { ok: false, offline: true, error: err && err.message };
    }
  }

  // 진안군 11개 읍·면 오프라인 연습 리그 시드 주민 (네트워크 단절 시 폴백용 · 인원 편차 반영)
  const SEED_RESIDENTS = [
    { town: '진안읍', names: ['마이산다람쥐', '진안시장라떼', '브루단골바리스타', '군청앞아메리카노', '고원로스터리'] },
    { town: '용담면', names: ['용담호수바리스타', '물안개드라이버', '용담댐노을'] },
    { town: '안천면', names: ['안천커피러버'] },
    { town: '동향면', names: ['동향수박바리스타'] },
    { town: '상전면', names: [] },
    { town: '백운면', names: ['백운고원사과왕', '덕태산구름'] },
    { town: '성수면', names: ['성수산약초장인', '마이산남부단골'] },
    { town: '마령면', names: ['마령면타코야끼', '활인동커피왕', '마령고원바람', '마령브런치러버'] },
    { town: '부귀면', names: ['부귀메타세콰이어', '모래재드라이브', '부귀편백숲', '부귀카페투어'] },
    { town: '정천면', names: ['정천면홍삼장인', '운장산호랑이'] },
    { town: '주천면', names: ['주천운일암물멍', '구봉산정상커피', '주천곶감장인'] }
  ];

  // ==================== Supabase 클라이언트 초기화 ====================
  function resolveSupabaseUrl(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed || /^YOUR_/i.test(trimmed) || trimmed.includes('여기에_')) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed.replace(/\/+$/, '');
    if (/^[a-z0-9-]+$/i.test(trimmed)) return `https://${trimmed}.supabase.co`;
    return '';
  }

  function isSupabaseConfigured() {
    const url = resolveSupabaseUrl(SUPABASE_URL);
    const key = String(SUPABASE_ANON_KEY || '').trim();
    return Boolean(url && key && !/^YOUR_/i.test(key) && !key.includes('여기에_'));
  }

  function getSupabaseClient() {
    if (sbClient) return sbClient;
    if (!isSupabaseConfigured()) return null;
    if (!global.supabase || typeof global.supabase.createClient !== 'function') return null;
    try {
      sbClient = global.supabase.createClient(resolveSupabaseUrl(SUPABASE_URL), String(SUPABASE_ANON_KEY).trim(), {
        auth: { persistSession: false, autoRefreshToken: false }
      });
      return sbClient;
    } catch {
      return null;
    }
  }

  // ==================== SHA-256 PIN 해시 (crypto.subtle + 비보안 HTTP 순수 JS 폴백) ====================
  function sha256PureJs(utf8Str) {
    const bytes = new TextEncoder().encode(utf8Str);
    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    let H0 = 0x6a09e667, H1 = 0xbb67ae85, H2 = 0x3c6ef372, H3 = 0xa54ff53a;
    let H4 = 0x510e527f, H5 = 0x9b05688c, H6 = 0x1f83d9ab, H7 = 0x5be0cd19;

    const bitLen = bytes.length * 8;
    const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
    const buf = new Uint8Array(paddedLen);
    buf.set(bytes);
    buf[bytes.length] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
    dv.setUint32(paddedLen - 4, bitLen >>> 0, false);

    const w = new Uint32Array(64);
    const rotr = (n, x) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < paddedLen; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
        const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let a = H0, b = H1, c = H2, d = H3, e = H4, f = H5, g = H6, h = H7;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
        const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      H0 = (H0 + a) >>> 0; H1 = (H1 + b) >>> 0; H2 = (H2 + c) >>> 0; H3 = (H3 + d) >>> 0;
      H4 = (H4 + e) >>> 0; H5 = (H5 + f) >>> 0; H6 = (H6 + g) >>> 0; H7 = (H7 + h) >>> 0;
    }
    return [H0, H1, H2, H3, H4, H5, H6, H7].map((v) => v.toString(16).padStart(8, '0')).join('');
  }

  async function hashPin(rawId, pin4) {
    const cleanId = String(rawId || '').replace(/\s+/g, '').toLowerCase();
    const cleanPin = String(pin4 || '').replace(/\D/g, '');
    const raw = `gowon3x3:${cleanId}:${cleanPin}`;
    try {
      if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
        const encoded = new TextEncoder().encode(raw);
        const digest = await crypto.subtle.digest('SHA-256', encoded);
        return Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
      }
    } catch {
      // 비보안 HTTP 컨텍스트에서는 순수 JS SHA-256으로 동일 해시 생성
    }
    return sha256PureJs(raw);
  }

  // ==================== 클라우드 계정 세션 관리 (평문 PIN 미저장!) ====================
  function loadSession() {
    if (session) return session;
    try {
      const raw = localStorage.getItem(CLOUD_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.user_id && parsed.pin_hash) {
          session = {
            user_id: String(parsed.user_id).trim().toLowerCase(),
            pin_hash: String(parsed.pin_hash),
            nickname: String(parsed.nickname || parsed.user_id).trim().slice(0, 12),
            town: VALID_PROFILE_REGIONS.includes(parsed.town) ? parsed.town : '진안읍',
            lastSavedAt: Number(parsed.lastSavedAt) || 0
          };
          return session;
        }
      }
    } catch {
      // ignore
    }
    return null;
  }

  function saveSession(nextSession) {
    session = nextSession;
    try {
      if (nextSession) {
        localStorage.setItem(CLOUD_SESSION_KEY, JSON.stringify(nextSession));
      } else {
        localStorage.removeItem(CLOUD_SESSION_KEY);
      }
    } catch {
      // ignore
    }
    notifyAccountChange();
  }

  function notifyAccountChange() {
    accountListeners.forEach((fn) => {
      try {
        fn(session);
      } catch {
        // ignore
      }
    });
  }

  function validateIdAndPin(rawId, rawPin) {
    // 모든 공백(띄어쓰기)은 에러 없이 자동 제거
    const nick = String(rawId || '').replace(/\s+/g, '');
    const cleanId = nick.toLowerCase();
    // PIN은 공백/비숫자 자동 제거 후 정확히 4자리 확인
    const pin = String(rawPin || '').replace(/\D/g, '');
    if (!/^[가-힣a-zA-Z0-9]{2,12}$/.test(nick)) {
      return {
        ok: false,
        reason: '아이디는 한글, 영문, 숫자 2~12자로 입력해주세요 (띄어쓰기는 자동으로 붙여집니다)'
      };
    }
    if (!/^\d{4}$/.test(pin)) {
      return { ok: false, reason: '간편 PIN은 숫자 4자리로 입력해 주세요!' };
    }
    return { ok: true, cleanId, nickname: nick, pin };
  }

  // ==================== 공개 계정 & 클라우드 자동 저장 서비스 (window.CBAccount) ====================
  const AccountService = {
    getSession() {
      return loadSession();
    },

    isLoggedIn() {
      return Boolean(loadSession());
    },

    getLoginCooldownInfo(rawId = '') {
      return getLoginCooldownInfo(rawId);
    },

    onChange(fn) {
      if (typeof fn === 'function') accountListeners.push(fn);
    },

    // 1) 3초 아이디 만들기: 현재 게스트 매장 데이터를 절대 초기화하지 않고 새 아이디에 그대로 귀속 업로드
    async register(rawId, rawPin, town) {
      const v = validateIdAndPin(rawId, rawPin);
      if (!v.ok) return v;

      const client = getSupabaseClient();
      if (!client) {
        return { ok: false, reason: '현재 오프라인 상태이거나 서버 연결 대기 중이에요. 잠시 후 다시 시도해 주세요.' };
      }

      const safeTown = VALID_PROFILE_REGIONS.includes(town) ? town : '진안읍';
      const pinHash = await hashPin(v.cleanId, v.pin);

      // 현재 게스트 데이터를 새 아이디에 그대로 귀속 준비 (초기화 없음!)
      const curState = State.get();
      const prevProf = curState.profile || {};
      const savePayload = {
        ...curState,
        player_id: v.cleanId,
        profile: {
          ...prevProf,
          nickname: v.nickname,
          region: safeTown,
          town: safeTown,
          registered: true
        },
        deckSnapshot: buildMyDeckSnapshot(),
        lastSavedAt: Date.now()
      };

      try {
        const { data, error } = await client.rpc('register_gowon_account', {
          p_user_id: v.cleanId,
          p_nickname: v.nickname,
          p_pin_hash: pinHash,
          p_town: safeTown,
          p_save_data: savePayload
        });

        if (error) {
          return { ok: false, reason: `가입 중 오류가 발생했어요 (${error.message})` };
        }
        if (!data || !data.ok) {
          return { ok: false, reason: (data && data.error) || '이미 사용 중인 아이디이거나 가입에 실패했어요.' };
        }

        // 로컬 상태에 새 계정 귀속 확정 & 세션 저장 (평문 PIN 미저장)
        curState.player_id = data.user_id;
        curState.profile = {
          nickname: data.nickname,
          region: data.town,
          town: data.town,
          registered: true
        };
        State.save();

        const now = Date.now();
        lastCloudSaveAt = now;
        saveSession({
          user_id: data.user_id,
          pin_hash: pinHash,
          nickname: data.nickname,
          town: data.town,
          lastSavedAt: now
        });

        // 즉시 우리동네 랭킹전にも 첫 등록
        await RankingService.syncMyScore({ force: true });
        return { ok: true, session: loadSession() };
      } catch {
        return { ok: false, reason: '네트워크 연결을 확인한 뒤 다시 시도해 주세요.' };
      }
    },

    // 2) 로그인 검증 단계 (SHA-256 해시 우선 검증 + 레거시 평문 자동 마이그레이션 + 5회 실패 60초 쿨다운)
    async verifyLogin(rawId, rawPin) {
      const v = validateIdAndPin(rawId, rawPin);
      if (!v.ok) return v;

      // 무차별 대입(Brute-force) 쿨다운 체크
      const cd = getLoginCooldownInfo(v.cleanId);
      if (cd.locked) {
        return {
          ok: false,
          locked: true,
          remainSec: cd.remainSec,
          reason: `보안을 위해 5회 연속 오입력되어 ${cd.remainSec}초 동안 로그인이 제한됩니다.`
        };
      }

      const client = getSupabaseClient();
      if (!client) {
        return { ok: false, reason: '현재 오프라인 상태이거나 서버 연결 대기 중이에요. 잠시 후 다시 시도해 주세요.' };
      }

      const pinHash = await hashPin(v.cleanId, v.pin);
      try {
        // 1차: SHA-256 해시만으로 검증 (평문 PIN 미전송, 3인자 시그니처 명시 호출)
        let { data, error } = await withTimeout(
          client.rpc('login_gowon_account', {
            p_user_id: v.cleanId,
            p_pin_hash: pinHash,
            p_legacy_pin: null
          })
        );
        if (error) {
          return { ok: false, reason: `로그인 중 오류가 발생했어요 (${error.message})` };
        }

        // 2차(하위 호환): 기존 평문 PIN 저장 레거시 계정 감지 시 자동 해시 마이그레이션 시도
        if ((!data || !data.ok) && data && typeof data.error === 'string' && data.error.includes('PIN')) {
          const legacyRes = await withTimeout(
            client.rpc('login_gowon_account', {
              p_user_id: v.cleanId,
              p_pin_hash: pinHash,
              p_legacy_pin: v.pin
            })
          );
          if (!legacyRes.error && legacyRes.data && legacyRes.data.ok) {
            data = legacyRes.data;
          }
        }

        if (!data || !data.ok) {
          const failInfo = recordLoginFailure(v.cleanId);
          if (failInfo.locked) {
            return {
              ok: false,
              locked: true,
              remainSec: failInfo.remainSec,
              reason: `PIN 5회 연속 오입력! 보안을 위해 ${failInfo.remainSec}초 후 다시 시도해 주세요.`
            };
          }
          const baseErr = (data && data.error) || '아이디 또는 PIN 4자리를 다시 확인해 주세요.';
          return {
            ok: false,
            remainingTries: failInfo.remainingTries,
            reason: `${baseErr} (남은 시도 ${failInfo.remainingTries}회)`
          };
        }

        clearLoginFailures(v.cleanId);
        return { ok: true, accountData: data, pinHash, migrated: Boolean(data.migrated) };
      } catch (err) {
        const isTimeout = err && err.message === 'NETWORK_TIMEOUT';
        return {
          ok: false,
          reason: isTimeout
            ? '서버 응답이 지연되고 있어요. 잠시 후 다시 시도해 주세요.'
            : '네트워크 연결을 확인한 뒤 다시 시도해 주세요.'
        };
      }
    },

    // 2-B) 확인 완료 후 클라우드 세이브 데이터를 로컬에 즉시 적용 & 세션 저장
    async commitLogin(accountData, pinHash) {
      const now = Date.now();
      const cloudSave = accountData && accountData.save_data && typeof accountData.save_data === 'object' ? accountData.save_data : null;
      const cloudTs = Number(cloudSave && cloudSave.lastSavedAt) || now;
      State.applyCloudSaveData(cloudSave, {
        user_id: accountData.user_id,
        nickname: accountData.nickname,
        town: accountData.town
      });
      lastCloudSaveAt = now;
      // 다른 기기 로그인 시 이전 게스트 증거 장부와 서버 경과 시간이 어긋나지 않도록 초기화
      if (State.resetScoreEvidence) State.resetScoreEvidence();
      saveSession({
        user_id: accountData.user_id,
        pin_hash: pinHash,
        nickname: accountData.nickname,
        town: accountData.town,
        lastSavedAt: cloudTs
      });
      await RankingService.syncMyScore({ force: true });
      return { ok: true, session: loadSession() };
    },

    // 3) 앱 재접속·탭 복귀 시 저장된 (user_id, pin_hash)로 조용히 자동 로그인 & 타 기기 최신 데이터 동기화
    async autoRestoreSession() {
      const sess = loadSession();
      if (!sess) return { ok: false, guest: true };

      // 로컬 상태 프로필/ID 동기화 보장
      const st = State.get();
      if (st.player_id !== sess.user_id) {
        st.player_id = sess.user_id;
        st.profile = { nickname: sess.nickname, region: sess.town, town: sess.town, registered: true };
        State.save();
      }

      const client = getSupabaseClient();
      if (!client) return { ok: true, offline: true, session: sess };

      try {
        const { data, error } = await withTimeout(
          client.rpc('login_gowon_account', {
            p_user_id: sess.user_id,
            p_pin_hash: sess.pin_hash,
            p_legacy_pin: null
          })
        );
        if (error || !data || !data.ok) {
          return { ok: false, offline: true, session: sess };
        }

        const cloudSave = data.save_data && typeof data.save_data === 'object' ? data.save_data : null;
        const cloudTs = Number(cloudSave && cloudSave.lastSavedAt) || 0;
        const sessCloudTs = Number(sess.lastSavedAt) || 0;
        const localTs = Number(st.lastSavedAt) || 0;
        let hydratedFromCloud = false;

        // 다른 기기(PC↔스마트폰)가 이 기기의 마지막 클라우드 동기화 이후 새로 저장했거나, 클라우드가 더 최신이면 무조건 클라우드 우선 반영!
        const cloudIsNewerThanDeviceSync = cloudTs > 0 && cloudTs > sessCloudTs + 1000;
        const cloudIsNewerThanLocal = cloudTs > localTs + 1500;
        if (cloudSave && Object.keys(cloudSave).length > 3 && (cloudIsNewerThanDeviceSync || cloudIsNewerThanLocal)) {
          State.applyCloudSaveData(cloudSave, {
            user_id: data.user_id,
            nickname: data.nickname,
            town: data.town
          });
          hydratedFromCloud = true;
        } else {
          st.player_id = data.user_id;
          st.profile = { nickname: data.nickname, region: data.town, town: data.town, registered: true };
          State.save();
        }

        saveSession({
          user_id: data.user_id,
          pin_hash: sess.pin_hash,
          nickname: data.nickname,
          town: data.town,
          lastSavedAt: Math.max(cloudTs, sessCloudTs)
        });
        return { ok: true, hydratedFromCloud, session: loadSession() };
      } catch {
        return { ok: true, offline: true, session: sess };
      }
    },

    // 4) 클라우드 세이브 업로드 (force: true 즉시 저장, 기본은 최소 3.5초 디바운스/쓰로틀링)
    async syncSave(options = {}) {
      const sess = loadSession();
      if (!sess) return { ok: false, guest: true };

      const force = Boolean(options && options.force);
      const now = Date.now();
      if (!force && now - lastCloudSaveAt < AUTO_SAVE_INTERVAL_MS) {
        this.scheduleAutoSave();
        return { ok: true, throttled: true };
      }

      if (autoSaveTimer) {
        clearTimeout(autoSaveTimer);
        autoSaveTimer = null;
      }

      const client = getSupabaseClient();
      if (!client) return { ok: false, offline: true };

      State.save();
      const savedTs = Date.now();
      const savePayload = {
        ...State.get(),
        player_id: sess.user_id,
        profile: {
          nickname: sess.nickname,
          region: sess.town,
          town: sess.town,
          registered: true
        },
        deckSnapshot: buildMyDeckSnapshot(),
        lastSavedAt: savedTs
      };

      lastCloudSaveAt = now;
      try {
        const { data, error } = await client.rpc('sync_gowon_save', {
          p_user_id: sess.user_id,
          p_pin_hash: sess.pin_hash,
          p_nickname: sess.nickname,
          p_town: sess.town,
          p_save_data: savePayload
        });
        if (error || !data || !data.ok) {
          return { ok: false, reason: (data && data.error) || (error && error.message) || '저장에 실패했어요.' };
        }
        saveSession({ ...sess, lastSavedAt: savedTs });
        // 매장 성장·스테이지 지표도 랭킹 테이블에 함께 반영
        RankingService.syncMyScore({ force });
        return { ok: true, online: true };
      } catch {
        return { ok: false, offline: true, reason: '오프라인 상태라 이 기기에만 임시 저장되었어요.' };
      }
    },

    // 4-B) 탭 전환·창 닫힘 시 마지막 플레이 데이터를 끊김 없이 서버로 즉시 전송 (fetch keepalive)
    syncSaveBeacon() {
      const sess = loadSession();
      if (!sess || !isSupabaseConfigured()) return false;
      const baseUrl = resolveSupabaseUrl(SUPABASE_URL);
      const apiKey = String(SUPABASE_ANON_KEY || '').trim();
      if (!baseUrl || !apiKey) return false;

      if (autoSaveTimer) {
        clearTimeout(autoSaveTimer);
        autoSaveTimer = null;
      }
      const savedTs = Date.now();
      const savePayload = {
        ...State.get(),
        player_id: sess.user_id,
        profile: {
          nickname: sess.nickname,
          region: sess.town,
          town: sess.town,
          registered: true
        },
        deckSnapshot: buildMyDeckSnapshot(),
        lastSavedAt: savedTs
      };
      lastCloudSaveAt = savedTs;
      saveSession({ ...sess, lastSavedAt: savedTs });

      try {
        fetch(`${baseUrl}/rest/v1/rpc/sync_gowon_save`, {
          method: 'POST',
          keepalive: true,
          headers: {
            'Content-Type': 'application/json',
            apikey: apiKey,
            Authorization: `Bearer ${apiKey}`
          },
          body: JSON.stringify({
            p_user_id: sess.user_id,
            p_pin_hash: sess.pin_hash,
            p_nickname: sess.nickname,
            p_town: sess.town,
            p_save_data: savePayload
          })
        }).catch(() => {});
        return true;
      } catch {
        return false;
      }
    },

    // 주요 게임 이벤트 발생 시 최소 8초 디바운스/쓰로틀링 자동 저장 예약
    scheduleAutoSave() {
      if (!loadSession()) return;
      const elapsed = Date.now() - lastCloudSaveAt;
      if (elapsed >= AUTO_SAVE_INTERVAL_MS) {
        this.syncSave({ force: false });
        return;
      }
      if (autoSaveTimer) return;
      const waitMs = Math.max(800, AUTO_SAVE_INTERVAL_MS - elapsed);
      autoSaveTimer = setTimeout(() => {
        autoSaveTimer = null;
        this.syncSave({ force: false });
      }, waitMs);
    },

    // 소속 읍·면 변경 (로그인 상태)
    async updateTown(newTown) {
      const sess = loadSession();
      if (!sess) return { ok: false, reason: '먼저 로그인해 주세요.' };
      if (!VALID_PROFILE_REGIONS.includes(newTown)) return { ok: false, reason: '올바른 진안군 읍·면 또는 방문객을 선택해 주세요.' };

      const st = State.get();
      const prevProf = st.profile || {};
      st.profile = { ...prevProf, nickname: sess.nickname, region: newTown, town: newTown, registered: true };
      State.save();
      saveSession({ ...sess, town: newTown });
      const res = await this.syncSave({ force: true });
      return { ok: true, synced: Boolean(res && res.ok), town: newTown };
    },

    logout() {
      if (autoSaveTimer) {
        clearTimeout(autoSaveTimer);
        autoSaveTimer = null;
      }
      saveSession(null);
      return { ok: true };
    }
  };

  // ==================== 랭킹 헬퍼 & 오프라인 폴백 ====================
  function getBuildStageLabel(buildLevel) {
    const idx = Math.max(0, Math.min(BUILDING_STAGES.length - 1, Number(buildLevel) || 0));
    const st = BUILDING_STAGES[idx];
    return st ? st.shortName : '기초 데크';
  }

  // ==================== 경량 데크 스냅샷 직렬화 & 폴백 레이아웃 합성 ====================
  function hashSeedStr(str) {
    let h = 2166136261;
    const s = String(str || 'jinan');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) % 100000;
  }

  function getNormalizedDeckSize(rawSize) {
    const allowed = [14, 18, 22, 26, 30];
    const n = Number(rawSize) || 14;
    let best = 14;
    for (let i = 0; i < allowed.length; i++) {
      if (n >= allowed[i]) best = allowed[i];
    }
    return best;
  }

  function buildMyDeckSnapshot() {
    const st = State.get();
    const m = State.getMetrics();
    const size = getNormalizedDeckSize(State.getGridSize ? State.getGridSize() : 14);
    const buildLv = Math.max(0, Math.min(6, Math.floor(Number(st.buildingStage) || 0)));
    const ms = State.getMasterStatus ? State.getMasterStatus() : null;
    const sf = State.getSecondFloorBuffs ? State.getSecondFloorBuffs() : null;
    const mainFp = State.getBuildingFootprint ? State.getBuildingFootprint('main') : { r: 1, c: Math.floor((size - 6) / 2) };

    const items = [];
    const placed = Array.isArray(st.placedFurniture) ? st.placedFurniture : [];
    for (let i = 0; i < placed.length && items.length < 90; i++) {
      const pf = placed[i];
      if (!pf || !pf.itemId || !ALL_FURNITURE_MAP[pf.itemId]) continue;
      const def = ALL_FURNITURE_MAP[pf.itemId];
      const entry = {
        id: pf.itemId,
        x: Math.max(0, Math.min(size - 1, Math.floor(Number(pf.c) || 0))),
        y: Math.max(0, Math.min(size - 1, Math.floor(Number(pf.r) || 0)))
      };
      if (def.isSpecial || def.isLimited) {
        const owned = State.getOwnedSpecial ? State.getOwnedSpecial(pf.itemId) : null;
        entry.star = owned ? Math.max(1, Math.min(5, Number(owned.stars) || 1)) : 1;
        const customNick = State.getSpecialDisplayName ? State.getSpecialDisplayName(pf.itemId) : def.name;
        if (customNick && customNick !== def.name) {
          entry.customName = String(customNick).slice(0, 14);
        }
      }
      items.push(entry);
    }

    return {
      v: 1,
      size,
      buildLv,
      mainPos: {
        r: Math.max(0, Math.min(size - 3, Math.floor(Number(mainFp.r) || 1))),
        c: Math.max(0, Math.min(size - 6, Math.floor(Number(mainFp.c) || Math.floor((size - 6) / 2))))
      },
      goldenAura: Boolean(ms && ms.isGoldenAuraActive),
      secondFloorMastered: Boolean(sf && sf.isMaster),
      items,
      signatureMenu: State.getRepresentativeSignatureMenu ? State.getRepresentativeSignatureMenu() : '☕ 진안 아메리카노',
      vibe: Math.max(10, Math.round(m.interiorScore || 10)),
      hearts: Math.max(0, Math.round(st.hearts || 0))
    };
  }

  function placeItemsSafelyOnGrid(candidates, size, mainPos) {
    const occ = new Set();
    const mark = (r, c, sr, sc) => {
      for (let dr = 0; dr < sr; dr++) {
        for (let dc = 0; dc < sc; dc++) {
          occ.add(`${r + dr},${c + dc}`);
        }
      }
    };
    const isFree = (r, c, sr, sc) => {
      if (r < 0 || c < 0 || r + sr > size || c + sc > size) return false;
      for (let dr = 0; dr < sr; dr++) {
        for (let dc = 0; dc < sc; dc++) {
          if (occ.has(`${r + dr},${c + dc}`)) return false;
        }
      }
      return true;
    };

    // 본채 본관(3x6) + 정면 픽업 통로(1줄 여유) 보호
    mark(mainPos.r, mainPos.c, 4, 6);
    // 전면 계단 입구 2x2 통로 보호
    mark(size - 2, Math.floor(size / 2) - 1, 2, 2);

    const placed = [];
    for (let i = 0; i < candidates.length; i++) {
      const cand = candidates[i];
      const def = ALL_FURNITURE_MAP[cand.id];
      if (!def) continue;
      const sr = def.spanR || 1;
      const sc = def.spanC || 1;
      const r0 = Math.max(0, Math.min(size - sr, Math.floor(cand.y)));
      const c0 = Math.max(0, Math.min(size - sc, Math.floor(cand.x)));

      let placedPos = null;
      if (isFree(r0, c0, sr, sc)) {
        placedPos = { r: r0, c: c0 };
      } else {
        // 가까운 빈 칸 자동 탐색
        outer: for (let rad = 1; rad <= 5; rad++) {
          for (let dr = -rad; dr <= rad; dr++) {
            for (let dc = -rad; dc <= rad; dc++) {
              if (isFree(r0 + dr, c0 + dc, sr, sc)) {
                placedPos = { r: r0 + dr, c: c0 + dc };
                break outer;
              }
            }
          }
        }
      }
      if (!placedPos) continue;
      if (!def.isFloorFlat) {
        mark(placedPos.r, placedPos.c, sr, sc);
      }
      const out = { id: cand.id, x: placedPos.c, y: placedPos.r };
      if (cand.star) out.star = Math.max(1, Math.min(5, Math.floor(cand.star)));
      if (cand.customName) out.customName = String(cand.customName).slice(0, 14);
      placed.push(out);
    }
    return placed;
  }

  function synthesizeFallbackDeckSnapshot(row) {
    const size = getNormalizedDeckSize(row && row.deck_size);
    const buildLv = Math.max(0, Math.min(6, Math.floor(Number(row && row.build_level) || 1)));
    const vibe = Math.max(10, Math.round(Number(row && row.cafe_vibe) || 120));
    const masterTier = Math.max(0, Math.floor(Number(row && row.master_tier) || 0));
    const mainPos = { r: 1, c: Math.max(1, Math.floor((size - 6) / 2)) };
    const seed = hashSeedStr((row && row.player_id) || (row && row.nickname) || 'jinan');
    const rPick = (off) => seededRand(seed + off);

    const candidates = [];
    // 분위기/등급에 따른 대표 한정판 구조물 1종 배치
    const specials = [
      { id: 'maisan_fountain', nick: '마이산 축복' },
      { id: 'golden_roaster', nick: '고원 황금 로스터' },
      { id: 'golden_hipmangi', nick: '행운의 힙망이' },
      { id: 'yongdam_campfire', nick: '호반 불멍 캠프' }
    ];
    if (vibe >= 220 || masterTier >= 2 || size >= 18) {
      const sp = specials[seed % specials.length];
      const stars = masterTier >= 4 ? 5 : masterTier >= 3 ? 4 : vibe >= 450 ? 3 : 2;
      candidates.push({
        id: sp.id,
        y: Math.min(size - 4, 6),
        x: Math.max(1, Math.floor(size * 0.65)),
        star: stars,
        customName: sp.nick
      });
    }

    // 데크 크기에 맞춘 조경·캠핑·포토존 중·대형 구조물 구성
    if (size >= 26) {
      candidates.push({ id: 'deco_zone_06', y: 6, x: 2 }); // 우드 퍼걸러
      candidates.push({ id: 'deco_zone_10', y: size - 5, x: size - 5 }); // 미니 커피부릉 포토 부스
    }
    if (size >= 22) {
      candidates.push({ id: 'deco_zone_04', y: size - 6, x: 2 }); // 캠핑 피크닉 존
      candidates.push({ id: 'deco_zone_08', y: 6, x: size - 5 }); // 버스킹 무대
    }
    if (size >= 18) {
      candidates.push({ id: 'deco_zone_05', y: Math.floor(size * 0.56), x: Math.floor(size * 0.44) }); // 불멍 화로대
      candidates.push({ id: 'deco_zone_09', y: 2, x: size - 3 }); // 힙망이 포토존
      candidates.push({ id: 'deco_zone_02', y: 1, x: 1 }); // 메타세콰이어 화단
    }

    // 기본 감성 좌석 및 소품
    candidates.push({ id: 'deco_zone_03', y: Math.floor(size * 0.52), x: 2 });
    candidates.push({ id: 'deco_zone_07', y: 5, x: Math.max(1, mainPos.c - 2) });
    candidates.push({ id: 'deco_zone_01', y: 2, x: 1 });
    candidates.push({ id: 'yellow_parasol', y: 6, x: Math.max(2, mainPos.c) });
    candidates.push({ id: 'yellow_parasol', y: 6, x: Math.min(size - 3, mainPos.c + 4) });
    candidates.push({ id: 'wood_table', y: Math.min(size - 3, 9), x: Math.max(2, mainPos.c + 1) });
    candidates.push({ id: 'wood_table', y: Math.min(size - 3, 9), x: Math.min(size - 3, mainPos.c + 3) });
    candidates.push({ id: 'planter_pot', y: 5, x: Math.min(size - 2, mainPos.c + 6) });
    if (rPick(9) > 0.35) {
      candidates.push({ id: 'maisan_frame', y: Math.min(size - 3, 8), x: 1 });
    }

    const sigMenus = [
      '☕ 진안 고원 아메리카노',
      '🍯 마이산 꿀라떼',
      '🍉 동향 수박 에이드',
      '🍠 정천 홍삼 카푸치노',
      '🍏 백운 사과 시나몬티'
    ];

    return {
      v: 1,
      size,
      buildLv,
      mainPos,
      goldenAura: masterTier >= 3,
      items: placeItemsSafelyOnGrid(candidates, size, mainPos),
      signatureMenu: sigMenus[seed % sigMenus.length],
      vibe,
      hearts: Math.max(0, Math.round(Number(row && row.likes_count) || 0)),
      isSynthesized: true
    };
  }

  function resolveCafeSnapshot(row) {
    if (!row) return synthesizeFallbackDeckSnapshot({});
    if (row.isMe) {
      const mine = buildMyDeckSnapshot();
      mine.hearts = Math.max(mine.hearts, Number(row.likes_count) || 0);
      return mine;
    }
    const raw = row.deck_snapshot;
    if (raw && typeof raw === 'object' && Array.isArray(raw.items) && raw.items.length > 0) {
      const size = getNormalizedDeckSize(raw.size || row.deck_size);
      const buildLv = Math.max(0, Math.min(6, Math.floor(Number(raw.buildLv ?? row.build_level) || 0)));
      const defMainC = Math.max(0, Math.floor((size - 6) / 2));
      const mainR = raw.mainPos && Number.isFinite(Number(raw.mainPos.r)) ? Number(raw.mainPos.r) : 1;
      const mainC = raw.mainPos && Number.isFinite(Number(raw.mainPos.c)) ? Number(raw.mainPos.c) : defMainC;
      const mainPos = {
        r: Math.max(0, Math.min(size - 3, Math.floor(mainR))),
        c: Math.max(0, Math.min(size - 6, Math.floor(mainC)))
      };
      const items = raw.items
        .filter((it) => it && it.id && ALL_FURNITURE_MAP[it.id])
        .slice(0, 90)
        .map((it) => {
          const out = {
            id: it.id,
            x: Math.max(0, Math.min(size - 1, Math.floor(Number(it.x ?? it.c) || 0))),
            y: Math.max(0, Math.min(size - 1, Math.floor(Number(it.y ?? it.r) || 0)))
          };
          if (it.star) out.star = Math.max(1, Math.min(5, Math.floor(Number(it.star) || 1)));
          if (it.customName) out.customName = String(it.customName).slice(0, 14);
          return out;
        });

      return {
        v: 1,
        size,
        buildLv,
        mainPos,
        goldenAura: Boolean(raw.goldenAura) || Number(row.master_tier || 0) >= 3,
        secondFloorMastered: Boolean(raw.secondFloorMastered),
        items,
        signatureMenu: String(raw.signatureMenu || '☕ 진안 아메리카노').slice(0, 24),
        vibe: Math.max(10, Math.round(Number(raw.vibe || row.cafe_vibe) || 10)),
        hearts: Math.max(0, Math.round(Number(row.likes_count ?? raw.hearts) || 0)),
        isSynthesized: false
      };
    }
    return synthesizeFallbackDeckSnapshot(row);
  }

  // 언제든 방문 구경 & 일일 응원 연습이 가능한 진안군 공식 NPC 시범 쇼케이스 카페 3곳
  function getNpcShowcaseCafes(weekKey) {
    const wk = weekKey || getKstWeekKey();
    const likesMap = readLocalLikesMap(wk);

    const showcaseDefs = [
      {
        player_id: 'npc_showcase_maryeong',
        nickname: '마이산탑사뷰맛집',
        town: '마령면',
        subtitle: '2층 루프탑 테라스 컨테이너 & 커피부릉 3대 편대를 갖춘 26×26 플래그십 정원',
        weekly_score: 3320,
        max_stage: 24,
        cafe_vibe: 2380,
        build_level: 6,
        secondFloorMastered: true,
        deck_size: 26,
        branch_count: 11,
        equip_total_lv: 25,
        master_tier: 4,
        baseLikes: 128,
        signatureMenu: '🍯 마이산 꿀바닐라 라떼',
        goldenAura: true,
        items: [
          { id: 'maisan_fountain', y: 7, x: 16, star: 5, customName: '탑사의 기적' },
          { id: 'golden_roaster', y: 7, x: 5, star: 5, customName: '마령 골드 로스터' },
          { id: 'deco_zone_06', y: 12, x: 3 },
          { id: 'deco_zone_04', y: 18, x: 4 },
          { id: 'deco_zone_05', y: 14, x: 11 },
          { id: 'deco_zone_09', y: 12, x: 18 },
          { id: 'deco_zone_10', y: 19, x: 17 },
          { id: 'deco_zone_08', y: 19, x: 10 },
          { id: 'deco_zone_02', y: 1, x: 2 },
          { id: 'deco_zone_02', y: 1, x: 20 },
          { id: 'deco_zone_01', y: 5, x: 2 },
          { id: 'deco_zone_01', y: 5, x: 22 },
          { id: 'deco_zone_07', y: 5, x: 8 },
          { id: 'deco_zone_03', y: 10, x: 10 },
          { id: 'yellow_parasol', y: 8, x: 10 },
          { id: 'yellow_parasol', y: 8, x: 13 },
          { id: 'wood_table', y: 15, x: 15 },
          { id: 'planter_pot', y: 5, x: 16 }
        ]
      },
      {
        player_id: 'npc_showcase_yongdam',
        nickname: '호수캠핑로스터리',
        town: '용담면',
        subtitle: '용담호 물안개와 불멍 모닥불·듀얼 커피부릉을 담은 22×22 호반 로스터리',
        weekly_score: 2840,
        max_stage: 19,
        cafe_vibe: 1240,
        build_level: 5,
        deck_size: 22,
        branch_count: 8,
        equip_total_lv: 20,
        master_tier: 3,
        baseLikes: 94,
        signatureMenu: '☕ 용담 호반 핸드드립',
        goldenAura: true,
        items: [
          { id: 'yongdam_campfire', y: 7, x: 14, star: 4, customName: '호반 불멍 성지' },
          { id: 'deco_zone_04', y: 12, x: 3 },
          { id: 'deco_zone_05', y: 12, x: 9 },
          { id: 'deco_zone_07', y: 6, x: 5 },
          { id: 'deco_zone_03', y: 8, x: 8 },
          { id: 'deco_zone_02', y: 1, x: 2 },
          { id: 'deco_zone_02', y: 1, x: 16 },
          { id: 'deco_zone_01', y: 5, x: 2 },
          { id: 'deco_zone_09', y: 15, x: 15 },
          { id: 'yellow_parasol', y: 8, x: 11 },
          { id: 'wood_table', y: 16, x: 8 },
          { id: 'wood_table', y: 16, x: 11 },
          { id: 'planter_pot', y: 6, x: 16 }
        ]
      },
      {
        player_id: 'npc_showcase_jucheon',
        nickname: '운일암버스킹카페',
        town: '주천면',
        subtitle: '계곡 바람 속 통기타 버스킹과 황금 힙망이 포토존이 반겨주는 18×18 테라스',
        weekly_score: 2360,
        max_stage: 15,
        cafe_vibe: 860,
        build_level: 3,
        deck_size: 18,
        branch_count: 6,
        equip_total_lv: 15,
        master_tier: 2,
        baseLikes: 76,
        signatureMenu: '🍊 주천 곶감 시나몬 라떼',
        goldenAura: false,
        items: [
          { id: 'golden_hipmangi', y: 7, x: 13, star: 3, customName: '주천 골든 힙망' },
          { id: 'deco_zone_08', y: 10, x: 2 },
          { id: 'deco_zone_09', y: 12, x: 12 },
          { id: 'deco_zone_05', y: 7, x: 6 },
          { id: 'deco_zone_02', y: 1, x: 1 },
          { id: 'deco_zone_01', y: 5, x: 1 },
          { id: 'deco_zone_07', y: 5, x: 13 },
          { id: 'yellow_parasol', y: 11, x: 8 },
          { id: 'wood_table', y: 14, x: 6 },
          { id: 'planter_pot', y: 5, x: 11 }
        ]
      }
    ];

    return showcaseDefs.map((s) => {
      const mainPos = { r: 1, c: Math.max(1, Math.floor((s.deck_size - 6) / 2)) };
      const placed = placeItemsSafelyOnGrid(s.items, s.deck_size, mainPos);
      const likes = s.baseLikes + (likesMap[s.player_id] || 0);
      return {
        player_id: s.player_id,
        week_key: wk,
        nickname: s.nickname,
        town: s.town,
        subtitle: s.subtitle,
        weekly_score: s.weekly_score,
        max_stage: s.max_stage,
        cafe_vibe: s.cafe_vibe,
        build_level: s.build_level,
        deck_size: s.deck_size,
        branch_count: s.branch_count,
        equip_total_lv: s.equip_total_lv,
        master_tier: s.master_tier,
        likes_count: likes,
        isMe: false,
        isNpcShowcase: true,
        deck_snapshot: {
          v: 1,
          size: s.deck_size,
          buildLv: s.build_level,
          mainPos,
          goldenAura: s.goldenAura,
          secondFloorMastered: Boolean(s.secondFloorMastered),
          items: placed,
          signatureMenu: s.signatureMenu,
          vibe: s.cafe_vibe,
          hearts: likes,
          isSynthesized: false
        }
      };
    });
  }

  function buildMyRankingPayload() {
    const sess = loadSession();
    const st = State.get();
    const m = State.getMetrics();
    const wr = State.ensureWeeklyRecord();
    const prof = st.profile || { nickname: '', region: '진안읍', town: '진안읍' };
    const cleanNick = sess
      ? sess.nickname
      : (String(prof.nickname || '').trim().slice(0, 12) || '게스트 바리스타');
    const rawTown = sess ? sess.town : (prof.town || prof.region || '진안읍');
    const safeTown = VALID_PROFILE_REGIONS.includes(rawTown) ? rawTown : '진안읍';
    const me = State.ensureMonthlyEvent ? State.ensureMonthlyEvent() : {};
    const isVerified = State.isQrVerified ? State.isQrVerified() : Boolean(prof.isVerified);
    const deviceUuid = getSafeDeviceUuid();

    const fm = State.getFranchiseMetrics ? State.getFranchiseMetrics() : { openTotalCount: 1 };
    const ib = State.getInteriorBuffs ? State.getInteriorBuffs() : { totalLevel: 0 };
    const ms = State.getMasterStatus ? State.getMasterStatus() : { rankingMasterTier: 0 };

    const myAvatar =
      global.CBAvatarConfig && typeof global.CBAvatarConfig.getEquippedConfig === 'function'
        ? global.CBAvatarConfig.getEquippedConfig()
        : null;

    return {
      player_id: sess ? sess.user_id : State.getPlayerId(),
      week_key: wr.weekKey || getKstWeekKey(),
      nickname: cleanNick,
      town: safeTown,
      region: safeTown,
      target_place: String(me.dispatchPlace || '').trim().slice(0, 20),
      is_verified: Boolean(isVerified),
      device_uuid: deviceUuid || null,
      weekly_score: Math.max(0, Math.round(wr.weeklyScore || 0)),
      max_stage: Math.max(1, Number(st.highestStage) || Number(wr.bestStage) || 1),
      cafe_vibe: Math.max(10, Math.round(m.interiorScore || 10)),
      build_level: Math.max(0, Number(st.buildingStage) || 0),
      deck_size: Math.max(14, Number(State.getGridSize()) || 14),
      branch_count: Math.max(1, Math.min(11, Number(fm.openTotalCount) || 1)),
      equip_total_lv: Math.max(0, Math.min(25, Number(ib.totalLevel) || 0)),
      master_tier: Math.max(0, Number(ms.rankingMasterTier) || 0),
      deck_snapshot: buildMyDeckSnapshot(),
      avatar_config: myAvatar,
      updated_at: new Date().toISOString()
    };
  }

  function stripV114RankingCols(payload) {
    const { region, target_place, delivery_contact, is_verified, device_uuid, ...rest } = payload;
    void region;
    void target_place;
    void delivery_contact;
    void is_verified;
    void device_uuid;
    return rest;
  }

  function stripExtendedRankingCols(payload) {
    const { branch_count, equip_total_lv, master_tier, deck_snapshot, avatar_config, ...base } = stripV114RankingCols(payload);
    void branch_count;
    void equip_total_lv;
    void master_tier;
    void deck_snapshot;
    void avatar_config;
    return base;
  }

  function isMissingColumnError(err) {
    if (!err) return false;
    const msg = String(err.message || err.details || err.code || '').toLowerCase();
    return (
      msg.includes('column') ||
      msg.includes('42703') ||
      msg.includes('schema cache') ||
      msg.includes('branch_count') ||
      msg.includes('master_tier') ||
      msg.includes('deck_snapshot') ||
      msg.includes('avatar_config') ||
      msg.includes('target_place') ||
      msg.includes('is_verified') ||
      msg.includes('device_uuid') ||
      msg.includes('delivery_contact') ||
      msg.includes('region')
    );
  }

  function seededRand(seed) {
    const x = Math.sin(seed * 9301 + 49297) * 233280;
    return x - Math.floor(x);
  }

  function readLocalLikesMap(weekKey) {
    try {
      const raw = localStorage.getItem(LOCAL_BOARD_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.weekKey === weekKey && parsed.likesMap) {
          return parsed.likesMap;
        }
      }
    } catch {
      // ignore
    }
    return {};
  }

  function saveLocalLikesMap(weekKey, likesMap) {
    try {
      localStorage.setItem(LOCAL_BOARD_KEY, JSON.stringify({ weekKey, likesMap }));
    } catch {
      // ignore
    }
  }

  const TOWN_REPRESENTATIVE_CAP = 3;

  function getDefaultTownOrderIndex(town) {
    const idx = JINAN_REGIONS.indexOf(town);
    return idx >= 0 ? idx : 999;
  }

  // 11개 읍·면 순위 결정(Tie-breaker):
  // 1순위 Top 3 고정 평균(avg_score) ↓ -> 2순위 1위 에이스 개인 점수(ace_score) ↓ ->
  // 3순위 총 참여 바리스타 인원수(participant_count) ↓ -> 4순위 기본 진안군 읍·면 순
  function compareTownStandings(a, b) {
    if ((b.avg_score || 0) !== (a.avg_score || 0)) return (b.avg_score || 0) - (a.avg_score || 0);
    if ((b.ace_score || 0) !== (a.ace_score || 0)) return (b.ace_score || 0) - (a.ace_score || 0);
    if ((b.participant_count || 0) !== (a.participant_count || 0)) {
      return (b.participant_count || 0) - (a.participant_count || 0);
    }
    const orderDiff = getDefaultTownOrderIndex(a.town) - getDefaultTownOrderIndex(b.town);
    if (orderDiff !== 0) return orderDiff;
    return String(a.town || '').localeCompare(String(b.town || ''), 'ko');
  }

  // 참여 유저 목록으로부터 11개 읍·면 'Top 3 고정 평균(합산 ÷ 3)' 집계
  function computeTownStandingsFromRows(rows, myTown = '') {
    const townMap = new Map();
    JINAN_REGIONS.forEach((t) => townMap.set(t, []));

    (Array.isArray(rows) ? rows : []).forEach((r) => {
      if (!r || !townMap.has(r.town)) return;
      const score = Number(r.weekly_score) || 0;
      if (score <= 0) return;
      townMap.get(r.town).push(r);
    });

    return JINAN_REGIONS.map((town) => {
      const list = (townMap.get(town) || []).slice().sort((a, b) => {
        const sDiff = (Number(b.weekly_score) || 0) - (Number(a.weekly_score) || 0);
        if (sDiff !== 0) return sDiff;
        const stDiff = (Number(b.max_stage) || 0) - (Number(a.max_stage) || 0);
        if (stDiff !== 0) return stDiff;
        const upDiff = String(a.updated_at || '').localeCompare(String(b.updated_at || ''));
        if (upDiff !== 0) return upDiff;
        return String(a.player_id || '').localeCompare(String(b.player_id || ''));
      });

      const top3 = list.slice(0, TOWN_REPRESENTATIVE_CAP);
      const s1 = Number(top3[0] && top3[0].weekly_score) || 0;
      const s2 = Number(top3[1] && top3[1].weekly_score) || 0;
      const s3 = Number(top3[2] && top3[2].weekly_score) || 0;
      const avgScore = Math.round((s1 + s2 + s3) / TOWN_REPRESENTATIVE_CAP);
      const top5Score = list.slice(0, 5).reduce((acc, cur) => acc + (Number(cur.weekly_score) || 0), 0);
      const top3Nicknames = top3.map((x) => x.nickname || '익명 바리스타');
      const count = list.length;

      return {
        town,
        avg_score: avgScore,
        top3_avg_score: avgScore,
        ace_score: s1,
        top5_score: top5Score,
        participant_count: count,
        roster_filled: Math.min(TOWN_REPRESENTATIVE_CAP, count),
        roster_needed: Math.max(0, TOWN_REPRESENTATIVE_CAP - count),
        ace_nickname: top3Nicknames[0] || '도전자 대기 중',
        top3_nicknames: top3Nicknames,
        hasMe: Boolean(myTown && myTown === town)
      };
    }).sort(compareTownStandings);
  }

  // Supabase gowon_town_standings 뷰 결과를 클라이언트와 동일한 스키마·정렬로 정규화
  function normalizeAndSortTownStandings(viewRows, myTown = '') {
    const standingByTown = new Map();
    (Array.isArray(viewRows) ? viewRows : []).forEach((row) => {
      if (!row || !JINAN_REGIONS.includes(row.town)) return;
      const count = Math.max(0, Number(row.participant_count) || 0);
      const aceScore = Math.max(0, Number(row.ace_score) || 0);
      const avgScore = Math.max(0, Math.round(Number(row.top3_avg_score ?? row.avg_score) || 0));
      const rawNicks = Array.isArray(row.top3_nicknames)
        ? row.top3_nicknames.filter(Boolean).slice(0, TOWN_REPRESENTATIVE_CAP)
        : count > 0 && row.ace_nickname
          ? [row.ace_nickname]
          : [];
      standingByTown.set(row.town, {
        avg_score: avgScore,
        top3_avg_score: avgScore,
        ace_score: aceScore,
        top5_score: Math.max(0, Number(row.top5_score) || 0),
        participant_count: count,
        ace_nickname: count > 0 ? row.ace_nickname || rawNicks[0] || '도전자 대기 중' : '도전자 대기 중',
        top3_nicknames: rawNicks
      });
    });

    return JINAN_REGIONS.map((town) => {
      const found = standingByTown.get(town);
      const count = found ? found.participant_count : 0;
      const avgScore = found ? found.avg_score : 0;
      return {
        town,
        avg_score: avgScore,
        top3_avg_score: avgScore,
        ace_score: found ? found.ace_score : 0,
        top5_score: found ? found.top5_score : 0,
        participant_count: count,
        roster_filled: Math.min(TOWN_REPRESENTATIVE_CAP, count),
        roster_needed: Math.max(0, TOWN_REPRESENTATIVE_CAP - count),
        ace_nickname: found ? found.ace_nickname : '도전자 대기 중',
        top3_nicknames: found ? found.top3_nicknames : [],
        hasMe: Boolean(myTown && myTown === town)
      };
    }).sort(compareTownStandings);
  }

  function buildOfflineFallback(weekKey, weekIndex) {
    const myPayload = buildMyRankingPayload();
    const myId = myPayload.player_id;
    const likesMap = readLocalLikesMap(weekKey);
    const deckSizes = [14, 18, 22, 26, 30];
    const rows = [];
    let idx = 1;

    SEED_RESIDENTS.forEach((group, rIdx) => {
      group.names.forEach((name, nIdx) => {
        const s = weekIndex * 100 + rIdx * 13 + nIdx * 7 + 1;
        const r1 = seededRand(s);
        const r2 = seededRand(s + 31);
        const r3 = seededRand(s + 77);
        const pid = `ai_${weekKey}_${idx++}`;
        const maxStage = Math.min(18, Math.max(2, Math.round(3 + r1 * 12)));
        const weeklyScore = Math.round(900 + maxStage * 280 + r2 * 2400);
        const buildLevel = Math.min(4, Math.max(1, Math.round(1 + r3 * 3)));
        const deckSize = deckSizes[Math.min(4, Math.floor(r2 * 5))];
        const cafeVibe = Math.round(120 + buildLevel * 95 + r1 * 480);
        const baseLikes = Math.round(r3 * 18);

        rows.push({
          player_id: pid,
          week_key: weekKey,
          nickname: name,
          town: group.town,
          weekly_score: weeklyScore,
          max_stage: maxStage,
          cafe_vibe: cafeVibe,
          build_level: buildLevel,
          deck_size: deckSize,
          branch_count: Math.min(11, Math.max(1, Math.round(1 + r1 * 10))),
          equip_total_lv: Math.min(25, Math.max(0, Math.round(r2 * 25))),
          master_tier: r1 > 0.88 ? 4 : r1 > 0.72 ? 3 : r2 > 0.65 ? 2 : r3 > 0.5 ? 1 : 0,
          likes_count: baseLikes + (likesMap[pid] || 0),
          isMe: false
        });
      });
    });

    const myRow = {
      ...myPayload,
      likes_count: likesMap[myId] || 0,
      isMe: true
    };
    rows.push(myRow);

    const sortedAll = [...rows].sort((a, b) =>
      b.weekly_score !== a.weekly_score ? b.weekly_score - a.weekly_score : b.max_stage - a.max_stage
    );
    const individual = sortedAll.slice(0, 50);
    const myIndivIdx = sortedAll.findIndex((x) => x.isMe);

    const towns = computeTownStandingsFromRows(rows, myRow.town);

    const cafes = [...rows]
      .sort((a, b) => (b.cafe_vibe !== a.cafe_vibe ? b.cafe_vibe - a.cafe_vibe : b.likes_count - a.likes_count))
      .slice(0, 30);

    return {
      isOnline: false,
      isLoggedIn: AccountService.isLoggedIn(),
      weekKey,
      weekIndex,
      countdownText: getWeeklyPickupInfo().countdownText,
      individual,
      towns,
      cafes,
      showcases: getNpcShowcaseCafes(weekKey),
      myRow,
      myIndivRank: myIndivIdx >= 0 ? myIndivIdx + 1 : null,
      receivedNewLikes: 0
    };
  }

  // Supabase gowon_rankings CHECK 제약조건(v119: weekly_score 상한 완전 해제)과 동기화된 안전 클램핑 한계치
  const RANKING_DB_BOUNDS = {
    weekly_score: { min: 0, max: Number.MAX_SAFE_INTEGER },
    max_stage: { min: 1, max: 99999 },
    cafe_vibe: { min: 0, max: 10000000 },
    build_level: { min: 0, max: 20 },
    deck_size: { min: 14, max: 64 },
    branch_count: { min: 1, max: 30 },
    equip_total_lv: { min: 0, max: 200 },
    master_tier: { min: 0, max: 999 },
    likes_count: { min: 0, max: 10000000 }
  };

  function clampInt(val, min, max, fallback) {
    const n = Math.floor(Number(val));
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  // Supabase RPC/Upsert 호출 직전 모든 수치 필드를 DB CHECK 허용 범위 내로 안전하게 클램핑
  function sanitizeRankingPayload(payload) {
    if (!payload || typeof payload !== 'object') return payload;
    const rawDeck = clampInt(payload.deck_size, RANKING_DB_BOUNDS.deck_size.min, RANKING_DB_BOUNDS.deck_size.max, 14);
    const evenDeck = rawDeck % 2 === 0 ? rawDeck : Math.max(14, rawDeck - 1);
    const out = {
      ...payload,
      weekly_score: clampInt(payload.weekly_score, RANKING_DB_BOUNDS.weekly_score.min, RANKING_DB_BOUNDS.weekly_score.max, 0),
      max_stage: clampInt(payload.max_stage, RANKING_DB_BOUNDS.max_stage.min, RANKING_DB_BOUNDS.max_stage.max, 1),
      cafe_vibe: clampInt(payload.cafe_vibe, RANKING_DB_BOUNDS.cafe_vibe.min, RANKING_DB_BOUNDS.cafe_vibe.max, 10),
      build_level: clampInt(payload.build_level, RANKING_DB_BOUNDS.build_level.min, RANKING_DB_BOUNDS.build_level.max, 0),
      deck_size: evenDeck
    };
    if ('branch_count' in out) {
      out.branch_count = clampInt(out.branch_count, RANKING_DB_BOUNDS.branch_count.min, RANKING_DB_BOUNDS.branch_count.max, 1);
    }
    if ('equip_total_lv' in out) {
      out.equip_total_lv = clampInt(out.equip_total_lv, RANKING_DB_BOUNDS.equip_total_lv.min, RANKING_DB_BOUNDS.equip_total_lv.max, 0);
    }
    if ('master_tier' in out) {
      out.master_tier = clampInt(out.master_tier, RANKING_DB_BOUNDS.master_tier.min, RANKING_DB_BOUNDS.master_tier.max, 0);
    }
    if ('likes_count' in out) {
      out.likes_count = clampInt(out.likes_count, RANKING_DB_BOUNDS.likes_count.min, RANKING_DB_BOUNDS.likes_count.max, 0);
    }
    return out;
  }

  // 랭킹 업로드 전 클라이언트 이상치 검증(Sanity Check) 및 안전 직렬화
  function validateAndSanitizeRankingPayload(rawPayload, st) {
    if (!rawPayload || !st) return { ok: false, reason: 'invalid_state' };
    // 음수·비정상 재화/점수 변조 감지 시 업로드 차단
    if (
      !Number.isFinite(Number(st.gold)) ||
      Number(st.gold) < 0 ||
      !Number.isFinite(Number(st.beans)) ||
      Number(st.beans) < 0 ||
      Number(st.gold) > 9999999999 ||
      Number(st.beans) > 99999999
    ) {
      return { ok: false, reason: 'abnormal_currency' };
    }

    const baseSanitized = sanitizeRankingPayload(rawPayload);
    const maxStage = baseSanitized.max_stage;
    // v119: 주간 누적 점수 상한 완전 해제 (0 이상 무한대 허용)
    const safeWeeklyScore = Math.max(0, baseSanitized.weekly_score);

    const safeDeckSize = baseSanitized.deck_size;
    const safeBuildLv = baseSanitized.build_level;
    const safeVibe = Math.max(10, baseSanitized.cafe_vibe);
    const safeBranchCount = baseSanitized.branch_count ?? 1;
    const safeEquipLv = baseSanitized.equip_total_lv ?? 0;
    const safeMasterTier = baseSanitized.master_tier ?? 0;

    // 데크 스냅샷 내 좌표 범위 검증 (허용 범위 0 ~ size-1 외 좌표 필터링)
    let safeSnap = rawPayload.deck_snapshot;
    if (safeSnap && typeof safeSnap === 'object') {
      const rawSnapSize = clampInt(safeSnap.size, RANKING_DB_BOUNDS.deck_size.min, RANKING_DB_BOUNDS.deck_size.max, safeDeckSize);
      const snapSize = rawSnapSize % 2 === 0 ? rawSnapSize : safeDeckSize;
      const cleanItems = Array.isArray(safeSnap.items)
        ? safeSnap.items
            .filter((it) => {
              if (!it || !it.id || !ALL_FURNITURE_MAP[it.id]) return false;
              const x = Number(it.x);
              const y = Number(it.y);
              return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < snapSize && y >= 0 && y < snapSize;
            })
            .slice(0, 90)
        : [];
      safeSnap = {
        ...safeSnap,
        size: snapSize,
        buildLv: safeBuildLv,
        vibe: safeVibe,
        items: cleanItems
      };
    }

    const safeAvatar =
      rawPayload.avatar_config && typeof rawPayload.avatar_config === 'object'
        ? (global.CBAvatarConfig && typeof global.CBAvatarConfig.sanitizeAvatarConfig === 'function'
          ? global.CBAvatarConfig.sanitizeAvatarConfig(rawPayload.avatar_config)
          : rawPayload.avatar_config)
        : null;

    return {
      ok: true,
      payload: sanitizeRankingPayload({
        ...baseSanitized,
        weekly_score: safeWeeklyScore,
        max_stage: maxStage,
        cafe_vibe: safeVibe,
        build_level: safeBuildLv,
        deck_size: safeDeckSize,
        branch_count: safeBranchCount,
        equip_total_lv: safeEquipLv,
        master_tier: safeMasterTier,
        deck_snapshot: safeSnap,
        avatar_config: safeAvatar
      })
    };
  }

  // ==================== 공개 랭킹 서비스 (window.CBRanking) ====================
  const RankingService = {
    getBuildStageLabel,
    buildMyDeckSnapshot,
    resolveCafeSnapshot,
    getNpcShowcaseCafes,
    computeTownStandingsFromRows,
    compareTownStandings,

    // v119: 단판 플레이 시간 검증(>= 2.5초) + 서버 누적 합산(Increment) RPC
    async addVerifiedStageScore(opts = {}) {
      const stage = Math.max(1, Math.floor(Number(opts.stage) || 1));
      const gainedScore = Math.max(0, Math.round(Number(opts.gainedScore) || 0));
      const playDurationSec = Math.round(Math.max(0, Number(opts.playDurationSec) || 0) * 10) / 10;
      if (gainedScore <= 0) return { ok: false, reason: 'invalid_score' };

      const client = getSupabaseClient();
      if (!client) {
        return { ok: false, offline: true };
      }

      const rawPayload = buildMyRankingPayload();
      const payload = sanitizeRankingPayload(rawPayload);
      const sess = loadSession();
      const playerId = sess ? sess.user_id : State.getPlayerId();
      const weekKey = payload.week_key || getKstWeekKey();
      const monthKey = CBConfig.getKstMonthKey();
      const deviceUuid = getSafeDeviceUuid();

      if (sess) {
        const devCheckWk = isDeviceScoreAllowedForPlayer(playerId, 'week', weekKey);
        if (!devCheckWk.ok) {
          return { ok: false, reason: 'device_account_limit', error: devCheckWk.reason };
        }
      }
      const devCheckMo = isDeviceScoreAllowedForPlayer(playerId, 'month', monthKey);
      if (!devCheckMo.ok) {
        return { ok: false, reason: 'device_account_limit', error: devCheckMo.reason };
      }

      try {
        const { data, error } = await withTimeout(
          client.rpc('add_verified_stage_score', {
            p_player_id: playerId,
            p_week_key: weekKey,
            p_nickname: payload.nickname,
            p_region: payload.region || payload.town || '진안읍',
            p_stage: stage,
            p_gained_score: gainedScore,
            p_play_duration_sec: playDurationSec,
            p_device_uuid: deviceUuid || null,
            p_is_verified: Boolean(payload.is_verified),
            p_target_place: payload.target_place || '',
            p_cafe_vibe: payload.cafe_vibe,
            p_build_level: payload.build_level,
            p_deck_size: payload.deck_size,
            p_branch_count: payload.branch_count,
            p_equip_total_lv: payload.equip_total_lv,
            p_master_tier: payload.master_tier,
            p_deck_snapshot: payload.deck_snapshot || null,
            p_avatar_config: payload.avatar_config || null
          })
        );
        if (error) {
          console.warn('[Ranking] add_verified_stage_score failed:', error.message);
          return { ok: false, error: error.message };
        }
        if (!data || !data.ok) {
          const reason = (data && data.reason) || 'rejected';
          console.warn('[Ranking] stage score rejected:', reason);
          return { ok: false, reason, rejected: true, minSec: data && data.min_sec };
        }
        const srvWeekly = Number(data.weekly_score) || 0;
        const srvMonthly = Number(data.monthly_score) || 0;
        const wr = State.ensureWeeklyRecord ? State.ensureWeeklyRecord() : null;
        if (wr && sess && srvWeekly > 0) {
          wr.weeklyScore = Math.max(Number(wr.weeklyScore) || 0, srvWeekly);
        }
        const me = State.ensureMonthlyEvent ? State.ensureMonthlyEvent() : null;
        if (me) {
          if (srvMonthly > 0) {
            me.monthlyScore = Math.max(Number(me.monthlyScore) || 0, srvMonthly);
            me.serverScore = srvMonthly;
          }
          me.pendingDelta = Math.max(0, (Number(me.pendingDelta) || 0) - gainedScore);
        }
        if (State.consumeScoreEvidence) {
          State.consumeScoreEvidence('wk', 1, playDurationSec);
          State.consumeScoreEvidence('mo', 1, playDurationSec);
        }
        State.save();
        if (sess) claimDevicePrimaryForPlayer(playerId, 'week', weekKey);
        claimDevicePrimaryForPlayer(playerId, 'month', monthKey);
        clearBoardsMemoryCache();
        Object.keys(monthlyStandingsCache).forEach((k) => {
          delete monthlyStandingsCache[k];
        });
        return {
          ok: true,
          online: true,
          gainedScore,
          weeklyScore: srvWeekly,
          monthlyScore: srvMonthly
        };
      } catch (err) {
        console.warn('[Ranking] Network error on add_verified_stage_score:', err && err.message);
        return { ok: false, offline: true };
      }
    },

    // 로그인 유저 전용: user_id를 player_id로 사용해 gowon_rankings 자동 upsert (게스트는 조회만)
    async syncMyScore(options = {}) {
      const sess = loadSession();
      if (!sess) {
        syncMonthlySnapshot({ force: false }).catch(() => {});
        return { ok: false, guest: true };
      }

      const force = Boolean(options && options.force);
      const now = Date.now();
      if (!force && now - lastRankingSyncAt < RANKING_THROTTLE_MS) {
        return { ok: true, throttled: true };
      }

      const client = getSupabaseClient();
      if (!client) {
        return { ok: false, offline: true };
      }

      const rawPayload = buildMyRankingPayload();
      const check = validateAndSanitizeRankingPayload(rawPayload, State.get());
      if (!check.ok) {
        console.warn('[Ranking] Blocked abnormal payload upload:', check.reason);
        return { ok: false, error: '비정상 데이터가 감지되어 랭킹 업로드를 보류했습니다.' };
      }
      const payload = sanitizeRankingPayload(check.payload);
      const devCheck = isDeviceScoreAllowedForPlayer(payload.player_id, 'week', payload.week_key);
      if (!devCheck.ok) {
        return { ok: false, reason: 'device_account_limit', error: devCheck.reason };
      }
      lastRankingSyncAt = now;
      // 서버 검증 증거 (실제 플레이 시간 · 클리어 수)
      const evWk = State.ensureScoreEvidence ? State.ensureScoreEvidence() : { wkClears: 0, wkPlaySec: 0 };
      const sentClears = evWk.wkClears;
      const sentPlaySec = evWk.wkPlaySec;
      try {
        // 클라이언트의 gowon_rankings 직접 upsert 는 서버에서 차단됨 → 점수 검증 RPC 로만 제출
        const { data, error } = await withTimeout(
          client.rpc('submit_verified_score', {
            p_player_id: payload.player_id,
            p_week_key: payload.week_key,
            p_nickname: payload.nickname,
            p_region: payload.region || payload.town,
            // 클리어 증거가 없으면 점수는 0으로 보내 서버의 기존 기록을 유지하고 프로필·카페 정보만 갱신
            p_weekly_score: sentClears > 0 ? payload.weekly_score : 0,
            p_max_stage: payload.max_stage,
            p_cafe_vibe: payload.cafe_vibe,
            p_build_level: payload.build_level,
            p_deck_size: payload.deck_size,
            p_branch_count: payload.branch_count,
            p_equip_total_lv: payload.equip_total_lv,
            p_master_tier: payload.master_tier,
            p_deck_snapshot: payload.deck_snapshot || null,
            p_avatar_config: payload.avatar_config || null,
            p_target_place: payload.target_place || '',
            p_is_verified: Boolean(payload.is_verified),
            p_device_uuid: payload.device_uuid || null,
            p_play_duration_sec: sentPlaySec,
            p_cleared_stages: sentClears
          })
        );
        if (error) {
          console.warn('[Ranking] submit_verified_score failed:', error.message);
          return { ok: false, error: error.message };
        }
        if (!data || !data.ok) {
          const reason = (data && data.reason) || 'rejected';
          if (reason === 'device_account_limit') {
            return {
              ok: false,
              reason,
              error: '이 기기에서는 이미 주력 계정으로 이번 주 랭킹이 등록되어 있어요 (1기기 1계정 정책).'
            };
          }
          console.warn('[Ranking] server rejected score submit:', reason);
          if (['too_fast', 'score_exceeds_max', 'time_mismatch', 'no_evidence', 'device_required'].includes(reason)) {
            // 비정상 요청으로 판정: 무한 재시도 방지를 위해 보류 중인 증거 장부 초기화
            if (State.resetScoreEvidence) State.resetScoreEvidence();
          }
          return { ok: false, reason, rejected: true };
        }
        if (State.consumeScoreEvidence) State.consumeScoreEvidence('wk', sentClears, sentPlaySec);
        claimDevicePrimaryForPlayer(payload.player_id, 'week', payload.week_key);
        clearBoardsMemoryCache();
        syncMonthlySnapshot({ force: false }).catch(() => {});
        return { ok: true, online: true, payload };
      } catch (err) {
        console.warn('[Ranking] Network error on score submit:', err && err.message);
        return { ok: false, offline: true };
      }
    },

    // 단일 진입점: in-flight Promise 재사용 + 성공 결과 30초 메모리 TTL 캐시 ({ rankings, towns } 포함)
    async fetchBoards(options = {}) {
      const pickup = getWeeklyPickupInfo();
      const currentWeekKey = pickup.weekKey || getKstWeekKey();
      const weekIndex = pickup.weekIndex;
      const prevWeekKey = getKstWeekKey(Date.UTC(2023, 11, 31, 15, 0, 0) + (weekIndex - 1) * 604800000 + 1000);
      const season = options && options.season === 'prev' ? 'prev' : 'current';
      const force = Boolean(options && options.force);
      const weekKey = season === 'prev' ? prevWeekKey : currentWeekKey;
      const cacheKey = `${season}:${weekKey}`;

      if (!force) {
        const cached = boardCacheBySeason[cacheKey];
        if (cached && Date.now() - cached.fetchedAt < BOARD_CACHE_TTL_MS) {
          return cached.data;
        }
        if (inFlightBoardBySeason[cacheKey]) {
          return inFlightBoardBySeason[cacheKey];
        }
      }

      const runner = (async () => {
        const client = getSupabaseClient();
        if (!client) {
          const fb = buildOfflineFallback(weekKey, season === 'prev' ? weekIndex - 1 : weekIndex);
          return { ...fb, rankings: fb.individual, season, currentWeekKey, prevWeekKey };
        }

        const sess = loadSession();
        const myPayload = buildMyRankingPayload();
        const myId = myPayload.player_id;
        const BASE_COLS = 'player_id, week_key, nickname, town, weekly_score, max_stage, cafe_vibe, build_level, deck_size, likes_count';
        const EXT_COLS_NO_SNAP = `${BASE_COLS}, branch_count, equip_total_lv, master_tier`;
        const EXT_COLS = `${EXT_COLS_NO_SNAP}, deck_snapshot`;
        const EXT_COLS_AVATAR = `${EXT_COLS}, avatar_config`;
        const EXT_COLS_V114 = `${EXT_COLS_AVATAR}, region, target_place, is_verified`;
        const TOWN_EXT_COLS =
          'week_key, town, top5_score, participant_count, ace_nickname, top3_avg_score, ace_score, top3_nicknames';

        const selectCols = resolvedRankingSelectCols || EXT_COLS_V114;
        const weekKeysToFetch = season === 'current' && prevWeekKey !== weekKey ? [weekKey, prevWeekKey] : [weekKey];

        const runRankingsQuery = async (cols) =>
          client
            .from('gowon_rankings')
            .select(cols)
            .in('week_key', weekKeysToFetch)
            .order('weekly_score', { ascending: false })
            .order('max_stage', { ascending: false })
            .limit(250);

        try {
          let rankRes = await withTimeout(runRankingsQuery(selectCols));

          if (rankRes.error && isMissingColumnError(rankRes.error)) {
            if (selectCols === EXT_COLS_V114) {
              resolvedRankingSelectCols = EXT_COLS_AVATAR;
              rankRes = await withTimeout(runRankingsQuery(EXT_COLS_AVATAR));
            }
            if (rankRes.error && isMissingColumnError(rankRes.error)) {
              resolvedRankingSelectCols = EXT_COLS;
              rankRes = await withTimeout(runRankingsQuery(EXT_COLS));
            }
            if (rankRes.error && isMissingColumnError(rankRes.error)) {
              resolvedRankingSelectCols = EXT_COLS_NO_SNAP;
              rankRes = await withTimeout(runRankingsQuery(EXT_COLS_NO_SNAP));
            }
            if (rankRes.error && isMissingColumnError(rankRes.error)) {
              resolvedRankingSelectCols = BASE_COLS;
              rankRes = await withTimeout(runRankingsQuery(BASE_COLS));
            }
          }

          if (rankRes.error) {
            throw new Error(rankRes.error.message);
          }

          const normalizeRow = (r) => {
            const isMeRow = Boolean(sess && r.player_id === myId);
            const rawAv =
              r.avatar_config && typeof r.avatar_config === 'object'
                ? r.avatar_config
                : isMeRow && global.CBAvatarConfig && global.CBAvatarConfig.getEquippedConfig
                  ? global.CBAvatarConfig.getEquippedConfig()
                  : null;
            const rawRegion = r.region || r.town || '진안읍';
            const safeRegion = VALID_PROFILE_REGIONS.includes(rawRegion) ? rawRegion : '진안읍';
            return {
              player_id: r.player_id,
              week_key: r.week_key || weekKey,
              nickname: r.nickname || '익명 바리스타',
              town: safeRegion,
              region: safeRegion,
              target_place: typeof r.target_place === 'string' ? r.target_place.trim().slice(0, 20) : '',
              is_verified: Boolean(r.is_verified || (isMeRow && State.isQrVerified && State.isQrVerified())),
              weekly_score: Number(r.weekly_score) || 0,
              max_stage: Number(r.max_stage) || 1,
              cafe_vibe: Number(r.cafe_vibe) || 10,
              build_level: Number(r.build_level) || 0,
              deck_size: Number(r.deck_size) || 14,
              branch_count: Math.max(1, Math.min(11, Number(r.branch_count) || 1)),
              equip_total_lv: Math.max(0, Math.min(25, Number(r.equip_total_lv) || 0)),
              master_tier: Math.max(0, Number(r.master_tier) || 0),
              likes_count: Number(r.likes_count) || 0,
              deck_snapshot: r.deck_snapshot && typeof r.deck_snapshot === 'object' ? r.deck_snapshot : null,
              avatar_config: rawAv,
              isMe: isMeRow
            };
          };

          const allRows = (rankRes.data || []).map(normalizeRow);
          const targetWeekRows = allRows.filter((r) => r.week_key === weekKey);
          const prevWeekRows = season === 'current' ? allRows.filter((r) => r.week_key === prevWeekKey && r.weekly_score > 0) : [];

          // 1) 주간 개인전 (0점 제외, 점수→최고스테이지 내림차순 상위 50)
          const scoredTargetRows = targetWeekRows
            .filter((r) => r.weekly_score > 0)
            .sort((a, b) => (b.weekly_score !== a.weekly_score ? b.weekly_score - a.weekly_score : b.max_stage - a.max_stage));
          const individual = scoredTargetRows.slice(0, 50);

          // 2) 베스트 카페 (player_id 중복 제거, 이번 주 우선, 분위기→좋아요 순 상위 30)
          const cafeByPlayer = new Map();
          allRows.forEach((row) => {
            if (!row.player_id) return;
            const prev = cafeByPlayer.get(row.player_id);
            if (!prev) {
              cafeByPlayer.set(row.player_id, row);
              return;
            }
            const rowIsCurrent = row.week_key === currentWeekKey;
            const prevIsCurrent = prev.week_key === currentWeekKey;
            if (rowIsCurrent && !prevIsCurrent) {
              if (!row.deck_snapshot && prev.deck_snapshot) row.deck_snapshot = prev.deck_snapshot;
              if (prev.cafe_vibe > row.cafe_vibe) row.cafe_vibe = prev.cafe_vibe;
              cafeByPlayer.set(row.player_id, row);
            } else if (!prevIsCurrent && row.cafe_vibe > prev.cafe_vibe) {
              cafeByPlayer.set(row.player_id, row);
            }
          });
          const cafes = Array.from(cafeByPlayer.values())
            .sort((a, b) => (b.cafe_vibe !== a.cafe_vibe ? b.cafe_vibe - a.cafe_vibe : b.likes_count - a.likes_count))
            .slice(0, 30);

          const myTargetRow = sess ? targetWeekRows.find((r) => r.player_id === myId) : null;
          const myRow = myTargetRow
            ? myTargetRow
            : season === 'prev'
              ? { ...myPayload, week_key: prevWeekKey, weekly_score: 0, likes_count: 0, isMe: Boolean(sess) }
              : { ...myPayload, likes_count: 0, isMe: Boolean(sess) };

          let receivedNewLikes = 0;
          if (season === 'current' && sess && myRow && myRow.likes_count > 0 && State.syncReceivedNeighborLikes) {
            receivedNewLikes = State.syncReceivedNeighborLikes(currentWeekKey, myRow.likes_count);
          }

          let myIndivRank = null;
          if (sess && (Number(myRow.weekly_score) || 0) > 0) {
            const foundIdx = scoredTargetRows.findIndex((x) => x.isMe);
            if (foundIdx >= 0) myIndivRank = foundIdx + 1;
          }

          const stProf = State.get() && State.get().profile;
          const myTown =
            (sess && sess.town) ||
            (stProf && stProf.registered && (stProf.town || stProf.region)) ||
            '';

          const towns = computeTownStandingsFromRows(scoredTargetRows, myTown);

          let prevChampion = null;
          let prevTopTown = null;
          if (season === 'current' && individual.length === 0 && prevWeekRows.length > 0) {
            const sortedPrev = prevWeekRows
              .slice()
              .sort((a, b) => (b.weekly_score !== a.weekly_score ? b.weekly_score - a.weekly_score : b.max_stage - a.max_stage));
            const p0 = sortedPrev[0];
            prevChampion = {
              nickname: p0.nickname || '익명 바리스타',
              town: JINAN_REGIONS.includes(p0.town) ? p0.town : '진안읍',
              weekly_score: Number(p0.weekly_score) || 0,
              totalPlayers: sortedPrev.length
            };
            const prevTowns = computeTownStandingsFromRows(sortedPrev, myTown);
            if (prevTowns[0] && (prevTowns[0].avg_score || 0) > 0) {
              prevTopTown = prevTowns[0];
            }
          }

          const result = {
            isOnline: true,
            isLoggedIn: Boolean(sess),
            season,
            weekKey,
            currentWeekKey,
            prevWeekKey,
            weekIndex,
            countdownText: getWeeklyPickupInfo().countdownText,
            rankings: individual,
            individual,
            towns,
            cafes,
            showcases: getNpcShowcaseCafes(currentWeekKey),
            myRow,
            myIndivRank,
            receivedNewLikes,
            prevChampion,
            prevTopTown
          };

          boardCacheBySeason[cacheKey] = { fetchedAt: Date.now(), data: result };
          return result;
        } catch (err) {
          console.warn('[Ranking] Falling back to offline practice league:', err && err.message);
          const fb = buildOfflineFallback(weekKey, season === 'prev' ? weekIndex - 1 : weekIndex);
          return { ...fb, rankings: fb.individual, season, currentWeekKey, prevWeekKey };
        }
      })();

      inFlightBoardBySeason[cacheKey] = runner;
      try {
        return await runner;
      } finally {
        if (inFlightBoardBySeason[cacheKey] === runner) {
          delete inFlightBoardBySeason[cacheKey];
        }
      }
    },

    // 하위 호환 래퍼: 모든 기존 loadBoards 호출을 단일 진입점 fetchBoards로 통합
    async loadBoards(options = {}) {
      return this.fetchBoards(options);
    },

    // 이웃 카페 [💗 응원하기(♥)] — KST 하루 최대 5회 / 같은 카페 1회 제한 + 즉시 보상(500G + 원두 3개, 5회 올클리어 +1,000G)
    async likeCafe(targetPlayerId, targetWeekKey) {
      const sess = loadSession();
      const myId = sess ? sess.user_id : State.getPlayerId();
      if (!targetPlayerId) return { ok: false, reason: '대상 카페를 찾을 수 없어요.' };
      if (targetPlayerId === myId) {
        return { ok: false, reason: '내 카페에는 직접 응원할 수 없어요! 이웃 카페를 응원해 주세요 ☕' };
      }

      const canCheck = State.canCheerCafeToday
        ? State.canCheerCafeToday(targetPlayerId)
        : { ok: !State.hasLikedCafeToday(targetPlayerId), reason: '오늘은 이미 응원한 카페예요! 내일 다시 응원해 주세요 ♥' };
      if (!canCheck.ok) {
        return { ok: false, reason: canCheck.reason };
      }

      const weekKey = targetWeekKey || getKstWeekKey();
      const client = getSupabaseClient();
      const isLocalTarget =
        String(targetPlayerId).startsWith('ai_') || String(targetPlayerId).startsWith('npc_showcase_');

      let online = false;
      if (client && !isLocalTarget) {
        try {
          const { error } = await client.rpc('increment_cafe_like', {
            target_player_id: targetPlayerId,
            target_week_key: weekKey
          });
          if (error) {
            // 서버 RPC 권한/네트워크 일시 장애 시에도 응원 흐름이 깨지지 않도록 경고 후 안전 로컬 처리
            console.warn('[Ranking] increment_cafe_like failed:', error.message);
          } else {
            online = true;
          }
        } catch (err) {
          console.warn('[Ranking] increment_cafe_like network error:', err && err.message);
        }
      }

      if (!online) {
        const likesMap = readLocalLikesMap(weekKey);
        likesMap[targetPlayerId] = (likesMap[targetPlayerId] || 0) + 1;
        saveLocalLikesMap(weekKey, likesMap);
      }

      const rewardRes = State.recordCafeCheerReward
        ? State.recordCafeCheerReward(targetPlayerId)
        : { ok: true, goldGain: 500, beansGain: 3, allClearBonus: 0, totalGoldGain: 500, used: 1, max: 5, remaining: 4 };
      if (!rewardRes.ok) {
        return { ok: false, reason: rewardRes.reason };
      }

      return {
        ok: true,
        online,
        goldGain: rewardRes.goldGain,
        beansGain: rewardRes.beansGain,
        allClearBonus: rewardRes.allClearBonus,
        totalGoldGain: rewardRes.totalGoldGain,
        used: rewardRes.used,
        max: rewardRes.max,
        remaining: rewardRes.remaining
      };
    }
  };

  async function saveDispatchRegistration({ region, targetPlace, deliveryContact }) {
    const safeRegion = VALID_PROFILE_REGIONS.includes(region) ? region : '진안읍';
    const cleanPlace = String(targetPlace || '').trim().slice(0, 20);
    const cleanContact = String(deliveryContact || '').trim().slice(0, 40);

    const localRes = State.setMonthlyDispatchInfo({
      region: safeRegion,
      targetPlace: cleanPlace,
      deliveryContact: cleanContact
    });
    if (!localRes || !localRes.ok) {
      return { ok: false, reason: (localRes && localRes.reason) || '출장지 정보를 확인해 주세요.' };
    }

    const sess = loadSession();
    if (sess && sess.town !== safeRegion) {
      await AccountService.updateTown(safeRegion).catch(() => {});
    }

    if (!isSupabaseConfigured()) {
      return { ok: true, offline: true, region: safeRegion, targetPlace: cleanPlace };
    }
    const client = getSupabaseClient();
    if (!client) {
      return { ok: true, offline: true, region: safeRegion, targetPlace: cleanPlace };
    }

    const prof = State.get().profile || {};
    const playerId = sess ? sess.user_id : State.getPlayerId();
    const nickname = sess ? sess.nickname : (String(prof.nickname || '').trim().slice(0, 12) || '게스트 바리스타');
    const isVerified = State.isQrVerified ? State.isQrVerified() : Boolean(prof.isVerified);
    const deviceUuid = getSafeDeviceUuid();
    const weekKey = getKstWeekKey();

    try {
      const { data, error } = await withTimeout(
        client.rpc('save_dispatch_registration', {
          p_player_id: playerId,
          p_week_key: weekKey,
          p_nickname: nickname,
          p_region: safeRegion,
          p_target_place: cleanPlace,
          p_delivery_contact: cleanContact,
          p_is_verified: isVerified,
          p_device_uuid: deviceUuid || null
        })
      );
      if (error || (data && data.ok === false)) {
        // 짧은 아이디(2~3글자) 구버전 RPC 제약 또는 RPC 미적용 DB 폴백: upsert_monthly_coffeevroom 으로 출장지·지역 저장
        const fb = await syncMonthlySnapshot({ force: true }).catch(() => null);
        clearMonthlyMemoryCache();
        clearBoardsMemoryCache();
        if (fb && fb.ok) {
          return { ok: true, fallback: true, region: safeRegion, targetPlace: cleanPlace };
        }
        return {
          ok: false,
          reason: (data && (data.error || data.reason)) || (error && error.message) || '출장지 저장에 실패했습니다.'
        };
      }
      clearMonthlyMemoryCache();
      clearBoardsMemoryCache();
      return { ok: true, online: true, region: safeRegion, targetPlace: cleanPlace, data };
    } catch {
      return { ok: true, offline: true, region: safeRegion, targetPlace: cleanPlace };
    }
  }

  // ==================== 7일 출석부 · 쿠폰 · 매장 QR 진안인증 RPC 래퍼 ====================
  async function callRpcSafe(name, params) {
    if (!isSupabaseConfigured()) return { ok: false, offline: true };
    const client = getSupabaseClient();
    if (!client) return { ok: false, offline: true };
    try {
      const { data, error } = await withTimeout(client.rpc(name, params));
      if (error) return { ok: false, error: error.message, rpcError: true };
      return data && typeof data === 'object' ? data : { ok: false, error: 'empty' };
    } catch (err) {
      return { ok: false, offline: true, error: err && err.message };
    }
  }

  function getMyIdentityForRpc() {
    const sess = loadSession();
    const prof = State.get().profile || {};
    const rawRegion = sess ? sess.town : (prof.town || prof.region || '진안읍');
    return {
      playerId: sess ? sess.user_id : State.getPlayerId(),
      nickname: sess ? sess.nickname : (String(prof.nickname || '').trim().slice(0, 12) || '게스트 바리스타'),
      region: VALID_PROFILE_REGIONS.includes(rawRegion) ? rawRegion : '진안읍',
      deviceUuid: getSafeDeviceUuid()
    };
  }

  RankingService.claimAttendance = async function claimAttendance() {
    const me = getMyIdentityForRpc();
    return callRpcSafe('claim_attendance', {
      p_device_uuid: me.deviceUuid,
      p_player_id: me.playerId,
      p_nickname: me.nickname,
      p_region: me.region
    });
  };

  RankingService.getAttendanceStatus = async function getAttendanceStatus() {
    return callRpcSafe('get_attendance_status', { p_device_uuid: getSafeDeviceUuid() });
  };

  RankingService.getMyCoupons = async function getMyCoupons(nickname, region) {
    return callRpcSafe('get_my_coupons', {
      p_device_uuid: getSafeDeviceUuid(),
      p_nickname: nickname ? String(nickname).trim().slice(0, 12) : null,
      p_region: region || null
    });
  };

  RankingService.useCoupon = async function useCoupon(couponId, storeName) {
    return callRpcSafe('use_coupon', {
      p_coupon_id: couponId,
      p_store: storeName || null,
      p_device_uuid: getSafeDeviceUuid()
    });
  };

  RankingService.markStoreVerified = async function markStoreVerified() {
    const me = getMyIdentityForRpc();
    return callRpcSafe('mark_store_verified', { p_player_id: me.playerId, p_device_uuid: me.deviceUuid });
  };

  RankingService.syncMonthlySnapshot = syncMonthlySnapshot;
  RankingService.fetchMonthlyStandings = fetchMonthlyStandings;
  RankingService.checkMonthlyWinner = checkMonthlyWinner;
  RankingService.saveDispatchRegistration = saveDispatchRegistration;
  AccountService.getSupabaseClient = getSupabaseClient;
  AccountService.getSessionUser = AccountService.getSession;
  global.CBAccount = AccountService;
  global.CBRanking = RankingService;
})(window);
