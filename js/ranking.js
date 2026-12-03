// ============================================================================
// js/ranking.js — Supabase 간편 아이디(계정·클라우드 자동 저장) & 우리동네 랭킹전 통합 모듈
// - window.CBAccount : 3초 아이디 만들기 / 로그인 / SHA-256 PIN 해시 / 8초 쓰로틀 자동 저장
// - window.CBRanking : 진안군 11개 읍·면 3탭 실시간 랭킹 / TOP 5 대항전 / 하루 1회 카페 응원 RPC
// - 네트워크 오류 또는 키 미설정 시 로컬스토리지 & 연습 리그로 자동 폴백
// ============================================================================

(function (global) {
  'use strict';

  const {
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    JINAN_REGIONS,
    BUILDING_STAGES,
    getCurrentWeekIndex,
    getKstWeekKey,
    getWeeklyPickupInfo
  } = global.CBConfig;
  const State = global.CBState;

  const CLOUD_SESSION_KEY = 'coffeebrew_cloud_session_v1';
  const LOCAL_BOARD_KEY = 'coffeebrew_local_ranking_v2';
  const RANKING_THROTTLE_MS = 5000;
  const AUTO_SAVE_INTERVAL_MS = 8000;

  let sbClient = null;
  let lastRankingSyncAt = 0;
  let lastCloudSaveAt = 0;
  let autoSaveTimer = null;
  let session = null;
  const accountListeners = [];

  // 진안군 11개 읍·면 오프라인 연습 리그 시드 주민 (네트워크 단절 시 폴백용)
  const SEED_RESIDENTS = [
    { town: '진안읍', names: ['마이산다람쥐', '진안시장라떼', '브루단골바리스타', '군청앞아메리카노'] },
    { town: '용담면', names: ['용담호수바리스타', '물안개드라이버', '용담댐노을', '호반드립장인'] },
    { town: '안천면', names: ['안천커피러버', '구량천산책러', '안천고원아침', '시골카페매니아'] },
    { town: '동향면', names: ['동향수박바리스타', '천반산등산객', '동향솔바람', '수박청마스터'] },
    { town: '상전면', names: ['상전호반산책', '금강물빛카페', '상전원두헌터', '호수뷰힐링'] },
    { town: '백운면', names: ['백운고원사과왕', '덕태산구름', '백운꿀사과라떼', '산골로스터'] },
    { town: '성수면', names: ['성수산약초장인', '마이산남부단골', '성수편백향기', '솔잎아메리카노'] },
    { town: '마령면', names: ['마령면타코야끼', '활인동커피왕', '마령고원바람', '마령브런치러버'] },
    { town: '부귀면', names: ['부귀메타세콰이어', '모래재드라이브', '부귀편백숲', '부귀카페투어'] },
    { town: '정천면', names: ['정천면홍삼장인', '운장산호랑이', '정천홍삼라떼', '계곡물소리'] },
    { town: '주천면', names: ['주천운일암물멍', '구봉산정상커피', '주천곶감장인', '운일암캠퍼'] }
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
            town: JINAN_REGIONS.includes(parsed.town) ? parsed.town : '진안읍',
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

      const safeTown = JINAN_REGIONS.includes(town) ? town : '진안읍';
      const pinHash = await hashPin(v.cleanId, v.pin);

      // 현재 게스트 데이터를 새 아이디에 그대로 귀속 준비 (초기화 없음!)
      const curState = State.get();
      const savePayload = {
        ...curState,
        player_id: v.cleanId,
        profile: {
          nickname: v.nickname,
          region: safeTown,
          town: safeTown,
          registered: true
        },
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

    // 2) 로그인 검증 단계 (클라우드 데이터 미리 조회 -> UI에서 게스트 덮어쓰기 확인 후 commitLogin 호출)
    async verifyLogin(rawId, rawPin) {
      const v = validateIdAndPin(rawId, rawPin);
      if (!v.ok) return v;

      const client = getSupabaseClient();
      if (!client) {
        return { ok: false, reason: '현재 오프라인 상태이거나 서버 연결 대기 중이에요. 잠시 후 다시 시도해 주세요.' };
      }

      const pinHash = await hashPin(v.cleanId, v.pin);
      try {
        const { data, error } = await client.rpc('login_gowon_account', {
          p_user_id: v.cleanId,
          p_pin_hash: pinHash
        });
        if (error) {
          return { ok: false, reason: `로그인 중 오류가 발생했어요 (${error.message})` };
        }
        if (!data || !data.ok) {
          return { ok: false, reason: (data && data.error) || '아이디 또는 PIN 4자리를 다시 확인해 주세요.' };
        }
        return { ok: true, accountData: data, pinHash };
      } catch {
        return { ok: false, reason: '네트워크 연결을 확인한 뒤 다시 시도해 주세요.' };
      }
    },

    // 2-B) 확인 완료 후 클라우드 세이브 데이터를 로컬에 즉시 적용 & 세션 저장
    async commitLogin(accountData, pinHash) {
      const now = Date.now();
      State.applyCloudSaveData(accountData.save_data, {
        user_id: accountData.user_id,
        nickname: accountData.nickname,
        town: accountData.town
      });
      lastCloudSaveAt = now;
      saveSession({
        user_id: accountData.user_id,
        pin_hash: pinHash,
        nickname: accountData.nickname,
        town: accountData.town,
        lastSavedAt: now
      });
      await RankingService.syncMyScore({ force: true });
      return { ok: true, session: loadSession() };
    },

    // 3) 앱 재접속 시 저장된 (user_id, pin_hash)로 조용히 자동 로그인 & 최신 데이터 동기화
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
        const { data, error } = await client.rpc('login_gowon_account', {
          p_user_id: sess.user_id,
          p_pin_hash: sess.pin_hash
        });
        if (error || !data || !data.ok) {
          return { ok: false, offline: true, session: sess };
        }

        const cloudSave = data.save_data && typeof data.save_data === 'object' ? data.save_data : null;
        const cloudTs = Number(cloudSave && cloudSave.lastSavedAt) || 0;
        const localTs = Number(st.lastSavedAt) || 0;
        let hydratedFromCloud = false;

        if (cloudSave && Object.keys(cloudSave).length > 3 && cloudTs > localTs + 3000) {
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
          lastSavedAt: Math.max(cloudTs, localTs, Date.now())
        });
        return { ok: true, hydratedFromCloud, session: loadSession() };
      } catch {
        return { ok: true, offline: true, session: sess };
      }
    },

    // 4) 클라우드 세이브 업로드 (force: true 즉시 저장, 기본은 최소 8초 디바운스/쓰로틀링)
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
      const savePayload = {
        ...State.get(),
        player_id: sess.user_id,
        profile: {
          nickname: sess.nickname,
          region: sess.town,
          town: sess.town,
          registered: true
        },
        lastSavedAt: Date.now()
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
        saveSession({ ...sess, lastSavedAt: Date.now() });
        // 매장 성장·스테이지 지표도 랭킹 테이블에 함께 반영
        RankingService.syncMyScore({ force });
        return { ok: true, online: true };
      } catch {
        return { ok: false, offline: true, reason: '오프라인 상태라 이 기기에만 임시 저장되었어요.' };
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
      if (!JINAN_REGIONS.includes(newTown)) return { ok: false, reason: '올바른 진안군 읍·면을 선택해 주세요.' };

      const st = State.get();
      st.profile = { nickname: sess.nickname, region: newTown, town: newTown, registered: true };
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
    const safeTown = JINAN_REGIONS.includes(rawTown) ? rawTown : '진안읍';

    const fm = State.getFranchiseMetrics ? State.getFranchiseMetrics() : { openTotalCount: 1 };
    const ib = State.getInteriorBuffs ? State.getInteriorBuffs() : { totalLevel: 0 };
    const ms = State.getMasterStatus ? State.getMasterStatus() : { rankingMasterTier: 0 };

    return {
      player_id: sess ? sess.user_id : State.getPlayerId(),
      week_key: wr.weekKey || getKstWeekKey(),
      nickname: cleanNick,
      town: safeTown,
      weekly_score: Math.min(10000000, Math.max(0, Math.round(wr.weeklyScore || 0))),
      max_stage: Math.max(1, Number(st.highestStage) || Number(wr.bestStage) || 1),
      cafe_vibe: Math.max(10, Math.round(m.interiorScore || 10)),
      build_level: Math.max(0, Number(st.buildingStage) || 0),
      deck_size: Math.max(14, Number(State.getGridSize()) || 14),
      branch_count: Math.max(1, Math.min(11, Number(fm.openTotalCount) || 1)),
      equip_total_lv: Math.max(0, Math.min(25, Number(ib.totalLevel) || 0)),
      master_tier: Math.max(0, Number(ms.rankingMasterTier) || 0),
      updated_at: new Date().toISOString()
    };
  }

  function stripExtendedRankingCols(payload) {
    const { branch_count, equip_total_lv, master_tier, ...base } = payload;
    void branch_count;
    void equip_total_lv;
    void master_tier;
    return base;
  }

  function isMissingColumnError(err) {
    if (!err) return false;
    const msg = String(err.message || err.details || err.code || '').toLowerCase();
    return msg.includes('column') || msg.includes('42703') || msg.includes('schema cache') || msg.includes('branch_count') || msg.includes('master_tier');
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

    const townMap = new Map();
    JINAN_REGIONS.forEach((t) => townMap.set(t, []));
    rows.forEach((r) => {
      if (townMap.has(r.town)) townMap.get(r.town).push(r);
    });
    const towns = JINAN_REGIONS.map((town) => {
      const list = (townMap.get(town) || []).sort((a, b) => b.weekly_score - a.weekly_score);
      const top5 = list.slice(0, 5);
      const top5Score = top5.reduce((acc, cur) => acc + (cur.weekly_score || 0), 0);
      return {
        town,
        top5_score: top5Score,
        participant_count: list.length,
        ace_nickname: top5[0] ? top5[0].nickname : '도전자 대기 중',
        hasMe: myRow.town === town
      };
    }).sort((a, b) =>
      b.top5_score !== a.top5_score ? b.top5_score - a.top5_score : b.participant_count - a.participant_count
    );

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
      myRow,
      myIndivRank: myIndivIdx >= 0 ? myIndivIdx + 1 : null
    };
  }

  // ==================== 공개 랭킹 서비스 (window.CBRanking) ====================
  const RankingService = {
    getBuildStageLabel,

    // 로그인 유저 전용: user_id를 player_id로 사용해 gowon_rankings 자동 upsert (게스트는 조회만)
    async syncMyScore(options = {}) {
      const sess = loadSession();
      if (!sess) {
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

      const payload = buildMyRankingPayload();
      lastRankingSyncAt = now;
      try {
        let { error } = await client
          .from('gowon_rankings')
          .upsert(payload, { onConflict: 'player_id,week_key' });
        // 안전 폴백: DB에 아직 branch_count/equip_total_lv/master_tier 컬럼이 없으면 기본 컬럼만으로 즉시 재시도!
        if (error && isMissingColumnError(error)) {
          const fallbackPayload = stripExtendedRankingCols(payload);
          const retry = await client
            .from('gowon_rankings')
            .upsert(fallbackPayload, { onConflict: 'player_id,week_key' });
          error = retry.error;
        }
        if (error) {
          console.warn('[Ranking] Supabase upsert failed:', error.message);
          return { ok: false, error: error.message };
        }
        return { ok: true, online: true, payload };
      } catch (err) {
        console.warn('[Ranking] Network error on upsert:', err && err.message);
        return { ok: false, offline: true };
      }
    },

    // 3개 리더보드 실시간 조회 (로그인·게스트 모두 조회 가능, 확장 컬럼 미존재 시 자동 기본 컬럼 재시도)
    async loadBoards() {
      const pickup = getWeeklyPickupInfo();
      const weekKey = pickup.weekKey || getKstWeekKey();
      const weekIndex = pickup.weekIndex;
      const client = getSupabaseClient();

      if (!client) {
        return buildOfflineFallback(weekKey, weekIndex);
      }

      const sess = loadSession();
      const myPayload = buildMyRankingPayload();
      const myId = myPayload.player_id;
      const BASE_COLS = 'player_id, week_key, nickname, town, weekly_score, max_stage, cafe_vibe, build_level, deck_size, likes_count';
      const EXT_COLS = `${BASE_COLS}, branch_count, equip_total_lv, master_tier`;

      const fetchBoardsWithCols = async (selectCols) => {
        const queries = [
          client
            .from('gowon_rankings')
            .select(selectCols)
            .eq('week_key', weekKey)
            .order('weekly_score', { ascending: false })
            .order('max_stage', { ascending: false })
            .limit(50),
          client
            .from('gowon_town_standings')
            .select('week_key, town, top5_score, participant_count, ace_nickname')
            .eq('week_key', weekKey),
          client
            .from('gowon_rankings')
            .select(selectCols)
            .eq('week_key', weekKey)
            .order('cafe_vibe', { ascending: false })
            .order('likes_count', { ascending: false })
            .limit(30)
        ];

        if (sess) {
          queries.push(
            client
              .from('gowon_rankings')
              .select(selectCols)
              .eq('week_key', weekKey)
              .eq('player_id', myId)
              .maybeSingle()
          );
        }
        return Promise.all(queries);
      };

      try {
        let [indivRes, townRes, cafeRes, myRes] = await fetchBoardsWithCols(EXT_COLS);
        if ((indivRes.error && isMissingColumnError(indivRes.error)) || (cafeRes.error && isMissingColumnError(cafeRes.error))) {
          [indivRes, townRes, cafeRes, myRes] = await fetchBoardsWithCols(BASE_COLS);
        }

        if (indivRes.error || townRes.error || cafeRes.error) {
          throw new Error((indivRes.error || townRes.error || cafeRes.error).message);
        }

        const normalizeRow = (r) => ({
          player_id: r.player_id,
          week_key: r.week_key || weekKey,
          nickname: r.nickname || '익명 바리스타',
          town: JINAN_REGIONS.includes(r.town) ? r.town : '진안읍',
          weekly_score: Number(r.weekly_score) || 0,
          max_stage: Number(r.max_stage) || 1,
          cafe_vibe: Number(r.cafe_vibe) || 10,
          build_level: Number(r.build_level) || 0,
          deck_size: Number(r.deck_size) || 14,
          branch_count: Math.max(1, Math.min(11, Number(r.branch_count) || 1)),
          equip_total_lv: Math.max(0, Math.min(25, Number(r.equip_total_lv) || 0)),
          master_tier: Math.max(0, Number(r.master_tier) || 0),
          likes_count: Number(r.likes_count) || 0,
          isMe: Boolean(sess && r.player_id === myId)
        });

        const individual = (indivRes.data || []).map(normalizeRow);
        const cafes = (cafeRes.data || []).map(normalizeRow);
        const myRow =
          sess && myRes && myRes.data
            ? normalizeRow(myRes.data)
            : { ...myPayload, likes_count: 0, isMe: Boolean(sess) };

        let myIndivRank = null;
        if (sess) {
          const foundIdx = individual.findIndex((x) => x.isMe);
          if (foundIdx >= 0) {
            myIndivRank = foundIdx + 1;
          } else if (myRes && myRes.data) {
            const rankCountRes = await client
              .from('gowon_rankings')
              .select('player_id', { count: 'exact', head: true })
              .eq('week_key', weekKey)
              .gt('weekly_score', myRow.weekly_score);
            if (!rankCountRes.error && typeof rankCountRes.count === 'number') {
              myIndivRank = rankCountRes.count + 1;
            }
          }
        }

        const standingByTown = new Map();
        (townRes.data || []).forEach((row) => {
          standingByTown.set(row.town, {
            town: row.town,
            top5_score: Number(row.top5_score) || 0,
            participant_count: Number(row.participant_count) || 0,
            ace_nickname: row.ace_nickname || '도전자 대기 중'
          });
        });

        const towns = JINAN_REGIONS.map((town) => {
          const found = standingByTown.get(town);
          return {
            town,
            top5_score: found ? found.top5_score : 0,
            participant_count: found ? found.participant_count : 0,
            ace_nickname: found && found.participant_count > 0 ? found.ace_nickname : '도전자 대기 중',
            hasMe: Boolean(sess && sess.town === town)
          };
        }).sort((a, b) =>
          b.top5_score !== a.top5_score ? b.top5_score - a.top5_score : b.participant_count - a.participant_count
        );

        return {
          isOnline: true,
          isLoggedIn: Boolean(sess),
          weekKey,
          weekIndex,
          countdownText: getWeeklyPickupInfo().countdownText,
          individual,
          towns,
          cafes,
          myRow,
          myIndivRank
        };
      } catch (err) {
        console.warn('[Ranking] Falling back to offline practice league:', err && err.message);
        return buildOfflineFallback(weekKey, weekIndex);
      }
    },

    // 베스트 카페 [♥ 응원] RPC 호출 (하루 1회/카페 제한)
    async likeCafe(targetPlayerId, targetWeekKey) {
      const sess = loadSession();
      const myId = sess ? sess.user_id : State.getPlayerId();
      if (!targetPlayerId) return { ok: false, reason: '대상 카페를 찾을 수 없어요.' };
      if (targetPlayerId === myId) {
        return { ok: false, reason: '내 카페에는 직접 응원할 수 없어요! 이웃 카페를 응원해 주세요 ☕' };
      }
      if (State.hasLikedCafeToday(targetPlayerId)) {
        return { ok: false, reason: '오늘은 이미 응원한 카페예요! 내일 다시 응원해 주세요 ♥' };
      }

      const weekKey = targetWeekKey || getKstWeekKey();
      const client = getSupabaseClient();

      if (client && !String(targetPlayerId).startsWith('ai_')) {
        try {
          const { error } = await client.rpc('increment_cafe_like', {
            target_player_id: targetPlayerId,
            target_week_key: weekKey
          });
          if (error) {
            return { ok: false, reason: `응원 전송에 실패했어요 (${error.message})` };
          }
          State.markCafeLikedToday(targetPlayerId);
          return { ok: true, online: true };
        } catch {
          return { ok: false, reason: '네트워크 연결을 확인한 뒤 다시 응원해 주세요.' };
        }
      }

      const likesMap = readLocalLikesMap(weekKey);
      likesMap[targetPlayerId] = (likesMap[targetPlayerId] || 0) + 1;
      saveLocalLikesMap(weekKey, likesMap);
      State.markCafeLikedToday(targetPlayerId);
      return { ok: true, online: false };
    }
  };

  global.CBAccount = AccountService;
  global.CBRanking = RankingService;
})(window);
