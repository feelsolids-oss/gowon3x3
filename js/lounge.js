// ============================================================================
// js/lounge.js — 💬 고원 실시간 라운지
// - 실제 유저 채팅 전용 (가짜 AI / NPC 단골 자동 채팅 0%)
// - KST(한국 표준시) 날짜·시간 표시 (티커: MM/DD HH:mm · 모달: 📅 YYYY년 MM월 DD일 구분선 + MM/DD HH:mm)
// - Supabase DB(gowon_lounge_chats) + Realtime + 로컬스토리지 폴백으로 최신 100개 상시 유지
// ============================================================================

(function (global) {
  'use strict';

  const State = global.CBState;

  const CHANNEL_NAME = 'gowon-live-lounge';
  const CHAT_TABLE = 'gowon_lounge_chats';
  const MAX_MSG_LEN = 35;
  const SEND_COOLDOWN_MS = 5000;
  const MAX_CHAT_HISTORY = 100;
  const HISTORY_STORAGE_KEY = 'gowon_chat_history_v1';
  const MUTED_STORAGE_KEY = 'coffeebrew_muted_chat_v1';
  const GUEST_TAG_KEY = 'coffeebrew_guest_tag_v1';
  const EMPTY_LOUNGE_TEXT = '☕ 진안고원 실시간 라운지입니다. 첫 인사말을 남겨보세요!';

  const QUICK_CHIPS = [
    '☕ 모닝커피 한잔!',
    '🔥 우리 면 화이팅!',
    '🧩 사천성 손풀기 중',
    '🌸 테라스 놀러오세요',
    '👋 반가워요 이웃님!'
  ];

  // 강한 비속어·혐오·성적 표현 정규식 (공백/특수문자 우회 제거 후 검사)
  const BLOCKED_COMPACT_PATTERNS = [
    /시+발/, /씨+발/, /씨+바/, /시+바/, /ㅅㅂ/, /ㅆㅂ/, /썅/, /씹/,
    /병+신/, /ㅂㅅ/, /빙+신/, /지+랄/, /ㅈㄹ/,
    /개+새+끼/, /개+세+끼/, /새+끼/, /미+친+놈/, /미+친+년/, /미+친+새/,
    /꺼+져/, /닥+쳐/, /죽+어+버+려/, /뒤+져/, /디+져/,
    /좆/, /보+지/, /자+지/, /섹+스/, /성+폭/, /강+간/, /야+동/,
    /애+미/, /애+비/, /느+금/, /니+애+미/, /니+미/,
    /한+남/, /한+녀/, /틀+딱/, /급+식+충/, /맘+충/, /일+베/, /메+갈/, /워+마+드/,
    /찐+따/, /창+녀/, /걸+레+년/, /화+냥/, /병+머+금/,
    /fuck/i, /shit/i, /bitch/i, /asshole/i, /sex/i, /porn/i
  ];

  // 전화번호·연락처 노출 차단 정규식
  const PHONE_REGEX = /(?:01[016789]|02|0[3-6][1-5])[-\s._~]*\d{3,4}[-\s._~]*\d{4}/;

  // 가벼운 비속어 마스킹 (전송은 허용하되 ** 처리)
  const MILD_MASK_PATTERNS = [
    /바보/g,
    /멍청이/g,
    /짜증나/g,
    /똥개/g,
    /젠장/g
  ];

  function loadGuestTag() {
    try {
      const saved = localStorage.getItem(GUEST_TAG_KEY);
      if (saved && /^바리스타#\d{3}$/.test(saved)) return saved;
      const num = String(100 + Math.floor(Math.random() * 900));
      const tag = `바리스타#${num}`;
      localStorage.setItem(GUEST_TAG_KEY, tag);
      return tag;
    } catch {
      return '바리스타#777';
    }
  }

  function loadMutedMap() {
    try {
      const raw = localStorage.getItem(MUTED_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveMutedMap(map) {
    try {
      localStorage.setItem(MUTED_STORAGE_KEY, JSON.stringify(map || {}));
    } catch {
      // ignore storage quota errors
    }
  }

  function isLegacyNpcEntry(raw) {
    if (!raw || typeof raw !== 'object') return true;
    if (raw.isNpc === true) return true;
    const sid = String(raw.sender_id || raw.senderId || '');
    const id = String(raw.client_msg_id || raw.id || '');
    const badge = String(raw.badge || '');
    if (sid === 'npc_regular' || sid.startsWith('npc_')) return true;
    if (id.startsWith('npc_')) return true;
    if (badge.includes('단골')) return true;
    return false;
  }

  function parseTimestampMs(rawCreatedAt, rawTs) {
    if (typeof rawCreatedAt === 'string' && rawCreatedAt.trim()) {
      const parsed = Date.parse(rawCreatedAt);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    const numTs = Number(rawTs);
    if (Number.isFinite(numTs) && numTs > 0) return numTs;
    return Date.now();
  }

  // 기기 로컬 시간대에 관계없이 항상 한국 표준시(KST, UTC+9) 기준으로 날짜·시간 산출
  function getKstParts(isoOrTs) {
    const ms = typeof isoOrTs === 'number' ? isoOrTs : parseTimestampMs(isoOrTs, Date.now());
    const kst = new Date(ms + 9 * 60 * 60 * 1000);
    const yyyy = String(kst.getUTCFullYear());
    const mm = String(kst.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(kst.getUTCDate()).padStart(2, '0');
    const hh = String(kst.getUTCHours()).padStart(2, '0');
    const mi = String(kst.getUTCMinutes()).padStart(2, '0');
    return {
      dateKey: `${yyyy}-${mm}-${dd}`,
      dateChip: `📅 ${yyyy}년 ${mm}월 ${dd}일`,
      compactDateTime: `${mm}/${dd} ${hh}:${mi}`
    };
  }

  function profanityFilter(rawInput) {
    const trimmed = String(rawInput || '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();

    if (!trimmed) {
      return { ok: false, blocked: false, reason: '인사말을 입력해 주세요!' };
    }
    if (trimmed.length > MAX_MSG_LEN) {
      return {
        ok: false,
        blocked: false,
        reason: `메시지는 최대 ${MAX_MSG_LEN}자까지 보낼 수 있어요!`
      };
    }

    if (PHONE_REGEX.test(trimmed)) {
      return {
        ok: false,
        blocked: true,
        reason: '🌱 개인 연락처 보호와 따뜻한 라운지를 위해 전화번호는 입력할 수 없어요!'
      };
    }

    // 공백·특수문자·제로폭 문자를 제거한 압축 문자열로 우회 비속어 정밀 차단
    const compact = trimmed
      .toLowerCase()
      .replace(/[\s\u200B-\u200D\uFEFF.,!?~`'"@#$%^&*()_\-+={[}\]|\\:;<>/?0-9]/g, '');

    for (let i = 0; i < BLOCKED_COMPACT_PATTERNS.length; i++) {
      if (BLOCKED_COMPACT_PATTERNS[i].test(compact)) {
        return {
          ok: false,
          blocked: true,
          reason: '🌱 고운 말로 진안고원 카페를 따뜻하게 채워주세요!'
        };
      }
    }

    let cleaned = trimmed;
    for (let i = 0; i < MILD_MASK_PATTERNS.length; i++) {
      cleaned = cleaned.replace(MILD_MASK_PATTERNS[i], '**');
    }

    return { ok: true, text: cleaned };
  }

  function normalizeRecord(raw, mySenderId) {
    if (isLegacyNpcEntry(raw)) return null;
    const rawText = String(raw.message != null ? raw.message : (raw.text || '')).slice(0, MAX_MSG_LEN);
    const checked = profanityFilter(rawText);
    if (!checked.ok) return null;

    const ts = parseTimestampMs(raw.created_at || raw.createdAt, raw.ts);
    const createdAt = new Date(ts).toISOString();
    const senderId = String(raw.sender_id || raw.senderId || 'guest').slice(0, 80);
    const clientMsgId = String(
      raw.client_msg_id || raw.clientMsgId || raw.id || `msg_${ts}_${senderId.slice(0, 8)}`
    );
    const badge = String(raw.badge || raw.town || '여행객').trim().slice(0, 12) || '여행객';
    const nickname = String(raw.nickname || '이웃').trim().slice(0, 12) || '이웃';

    return {
      id: clientMsgId,
      dbId: raw.id && typeof raw.id === 'number' ? raw.id : null,
      clientMsgId,
      senderId,
      badge,
      nickname,
      text: checked.text,
      created_at: createdAt,
      ts,
      isSelf: Boolean(mySenderId && senderId === mySenderId)
    };
  }

  function loadLocalHistory(mySenderId) {
    try {
      // 구버전 혹시 모를 더미 캐시 정리 및 v1 히스토리 로드 (NPC 항목 완전 필터링)
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      const seen = new Set();
      const cleaned = [];
      arr.forEach((item) => {
        const norm = normalizeRecord(item, mySenderId);
        if (!norm || seen.has(norm.clientMsgId)) return;
        seen.add(norm.clientMsgId);
        cleaned.push(norm);
      });
      cleaned.sort((a, b) => a.ts - b.ts);
      const trimmed = cleaned.slice(-MAX_CHAT_HISTORY);
      if (trimmed.length !== arr.length) {
        saveLocalHistory(trimmed);
      }
      return trimmed;
    } catch {
      return [];
    }
  }

  function saveLocalHistory(messages) {
    try {
      const payload = (messages || []).slice(-MAX_CHAT_HISTORY).map((m) => ({
        client_msg_id: m.clientMsgId || m.id,
        sender_id: m.senderId,
        badge: m.badge,
        nickname: m.nickname,
        message: m.text,
        created_at: m.created_at || new Date(m.ts || Date.now()).toISOString(),
        ts: m.ts || Date.now()
      }));
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }

  const Lounge = {
    initialized: false,
    callbacks: {},
    guestTag: loadGuestTag(),
    mutedMap: loadMutedMap(),
    messages: [],
    seenIds: new Set(),
    onlineCount: 1,
    channel: null,
    channelSubscribed: false,
    lastSendAt: 0,
    recentSentTexts: [],
    selectedMuteTarget: null,
    tickTimer: null,

    init(callbacks = {}) {
      if (this.initialized) return;
      this.initialized = true;
      this.callbacks = callbacks || {};

      const me = this.getSenderIdentity();
      this.messages = loadLocalHistory(me.senderId);
      this.seenIds = new Set(this.messages.map((m) => m.clientMsgId));

      this.bindDom();
      this.syncBubbleToggleUI();
      this.syncIdentityHintUI();
      this.renderTicker();
      this.renderModalMessages(false);

      // 라운지 히스토리는 채팅 모달을 처음 열 때 1회만 조회하고, 실시간 갱신은 기존 Realtime 구독 재사용
      this.historyLoaded = false;
      this.historyPromise = null;
      this.connectRealtime();

      if (global.CBAccount && typeof global.CBAccount.onChange === 'function') {
        global.CBAccount.onChange(() => {
          const curMe = this.getSenderIdentity();
          this.messages.forEach((m) => {
            m.isSelf = Boolean(curMe.senderId && m.senderId === curMe.senderId);
          });
          this.syncIdentityHintUI();
          this.renderTicker();
          this.renderModalMessages(false);
          this.trackPresence();
        });
      }

      window.addEventListener('online', () => {
        if (this.historyLoaded) {
          this.fetchServerHistory({ force: true });
        }
      });

      this.tickTimer = setInterval(() => this.onSecondTick(), 1000);
    },

    getSupabase() {
      return global.CBAccount && typeof global.CBAccount.getSupabaseClient === 'function'
        ? global.CBAccount.getSupabaseClient()
        : null;
    },

    getSenderIdentity() {
      const st = State && State.get ? State.get() : {};
      const playerId = (State && State.getPlayerId && State.getPlayerId()) || st.player_id || st.playerId || this.guestTag;
      const sess =
        global.CBAccount && typeof global.CBAccount.getSession === 'function'
          ? global.CBAccount.getSession()
          : global.CBAccount && typeof global.CBAccount.getSessionUser === 'function'
            ? global.CBAccount.getSessionUser()
            : null;

      if (sess && (sess.nickname || sess.user_id)) {
        const profTown = st.profile && (st.profile.town || st.profile.region);
        return {
          senderId: String(sess.user_id || sess.userId || playerId),
          badge: String(sess.town || profTown || st.town || '진안읍'),
          nickname: String(sess.nickname || sess.user_id).trim().slice(0, 12),
          isGuest: false
        };
      }

      const profTown = st.profile && (st.profile.town || st.profile.region);
      return {
        senderId: String(playerId),
        badge: String(profTown || '진안 방문객'),
        nickname: (st.profile && st.profile.nickname) ? String(st.profile.nickname).trim().slice(0, 12) : this.guestTag,
        isGuest: true
      };
    },

    async fetchServerHistory(options = {}) {
      const force = Boolean(options && options.force);
      if (!force && this.historyLoaded) return;
      if (!force && this.historyPromise) return this.historyPromise;

      const sb = this.getSupabase();
      if (!sb || typeof sb.from !== 'function') return;

      const run = (async () => {
        try {
          const { data, error } = await sb
            .from(CHAT_TABLE)
            .select('id, client_msg_id, sender_id, badge, nickname, message, created_at')
            .order('created_at', { ascending: false })
            .limit(MAX_CHAT_HISTORY);

          if (error || !Array.isArray(data)) return;
          this.historyLoaded = true;

          const myId = this.getSenderIdentity().senderId;
          const mergedMap = new Map();

          // 로컬 폴백 메시지도 먼저 보존 후 서버 최신 100개와 병합(중복 제거)
          this.messages.forEach((m) => {
            if (m && m.clientMsgId && !isLegacyNpcEntry(m)) {
              mergedMap.set(m.clientMsgId, m);
            }
          });

        data
          .slice()
          .reverse()
          .forEach((row) => {
            const norm = normalizeRecord(row, myId);
            if (norm) {
              mergedMap.set(norm.clientMsgId, norm);
            }
          });

        const mergedList = Array.from(mergedMap.values())
          .sort((a, b) => a.ts - b.ts)
          .slice(-MAX_CHAT_HISTORY);

        this.messages = mergedList;
        this.seenIds = new Set(mergedList.map((m) => m.clientMsgId));
        saveLocalHistory(this.messages);

          this.renderTicker();
          const modal = document.getElementById('loungeChatModal');
          const isModalOpen = Boolean(modal && !modal.classList.contains('hidden'));
          this.renderModalMessages(isModalOpen);
        } catch {
          // 테이블 미생성 또는 오프라인 환경에서는 로컬스토리지 100개 백업으로 안전 동작
        }
      })();

      this.historyPromise = run;
      try {
        await run;
      } finally {
        if (this.historyPromise === run) this.historyPromise = null;
      }
    },

    bindDom() {
      const bubbleBtn = document.getElementById('loungeBubbleToggleBtn');
      if (bubbleBtn) {
        bubbleBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (State && State.toggleChatBubbleEnabled) {
            const on = State.toggleChatBubbleEnabled();
            this.syncBubbleToggleUI();
            this.toast(on ? '💬 데크 실시간 말풍선을 켰어요!' : '🙈 데크 실시간 말풍선을 숨겼어요.');
          }
        });
      }

      const loungeBar = document.getElementById('highlandLoungeBar');
      if (loungeBar) {
        loungeBar.addEventListener('click', (e) => {
          if (e.target && e.target.closest && e.target.closest('#loungeBubbleToggleBtn, #openLoungeModalBtn, #loungeTickerBox')) {
            return;
          }
          this.openModal();
        });
      }

      const openBtn = document.getElementById('openLoungeModalBtn');
      if (openBtn) {
        openBtn.addEventListener('click', () => this.openModal());
      }

      const tickerBox = document.getElementById('loungeTickerBox');
      if (tickerBox) {
        tickerBox.addEventListener('click', () => this.openModal());
      }

      const closeBtn = document.getElementById('closeLoungeModalBtn');
      if (closeBtn) {
        closeBtn.addEventListener('click', () => this.closeModal());
      }

      const modalBackdrop = document.getElementById('loungeChatModal');
      if (modalBackdrop) {
        modalBackdrop.addEventListener('click', (e) => {
          if (e.target === modalBackdrop) this.closeModal();
        });
      }

      const chipRow = document.getElementById('loungeQuickChips');
      if (chipRow) {
        chipRow.innerHTML = '';
        QUICK_CHIPS.forEach((chipText) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'lounge-chip-btn';
          btn.textContent = chipText;
          btn.addEventListener('click', () => {
            this.sendMessage(chipText);
          });
          chipRow.appendChild(btn);
        });
      }

      const form = document.getElementById('loungeChatForm');
      const input = document.getElementById('loungeChatInput');
      const charCount = document.getElementById('loungeCharCount');

      if (input && charCount) {
        input.addEventListener('input', () => {
          if (input.value.length > MAX_MSG_LEN) {
            input.value = input.value.slice(0, MAX_MSG_LEN);
          }
          charCount.textContent = `${input.value.length}/${MAX_MSG_LEN}`;
        });
      }

      if (form) {
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          if (!input) return;
          const ok = this.sendMessage(input.value);
          if (ok) {
            input.value = '';
            if (charCount) charCount.textContent = `0/${MAX_MSG_LEN}`;
          }
        });
      }

      const idHintBtn = document.getElementById('loungeGuestIdHint');
      if (idHintBtn) {
        idHintBtn.addEventListener('click', () => {
          this.closeModal();
          if (this.callbacks.onRequestAccountModal) {
            this.callbacks.onRequestAccountModal();
          }
        });
      }

      const confirmMuteBtn = document.getElementById('loungeConfirmMuteBtn');
      const cancelMuteBtn = document.getElementById('loungeCancelMuteBtn');
      const clearMutesBtn = document.getElementById('loungeClearMutesBtn');

      if (confirmMuteBtn) {
        confirmMuteBtn.addEventListener('click', () => {
          if (!this.selectedMuteTarget) return;
          const { senderId, nickname } = this.selectedMuteTarget;
          this.mutedMap[senderId] = { nickname, at: Date.now() };
          saveMutedMap(this.mutedMap);
          this.selectedMuteTarget = null;
          this.syncMuteActionBar();
          this.renderTicker();
          this.renderModalMessages(false);
          this.toast(`🙈 [${nickname}] 님의 채팅을 숨겼어요.`);
        });
      }

      if (cancelMuteBtn) {
        cancelMuteBtn.addEventListener('click', () => {
          this.selectedMuteTarget = null;
          this.syncMuteActionBar();
        });
      }

      if (clearMutesBtn) {
        clearMutesBtn.addEventListener('click', () => {
          this.mutedMap = {};
          saveMutedMap(this.mutedMap);
          this.selectedMuteTarget = null;
          this.syncMuteActionBar();
          this.renderTicker();
          this.renderModalMessages(false);
          this.toast('👁️ 숨긴 이웃 목록을 모두 해제했어요.');
        });
      }
    },

    openModal() {
      const modal = document.getElementById('loungeChatModal');
      if (!modal) return;
      this.syncIdentityHintUI();
      this.syncMuteActionBar();
      this.renderModalMessages(true);
      modal.classList.remove('hidden');
      this.fetchServerHistory();
      if (this.callbacks.onModalOpen) this.callbacks.onModalOpen();
    },

    closeModal() {
      const modal = document.getElementById('loungeChatModal');
      if (!modal) return;
      modal.classList.add('hidden');
      this.selectedMuteTarget = null;
      this.syncMuteActionBar();
    },

    handleIncomingPayload(rawPayload) {
      if (!rawPayload) return;
      const myId = this.getSenderIdentity().senderId;
      const norm = normalizeRecord(rawPayload, myId);
      if (!norm) return;
      if (this.seenIds.has(norm.clientMsgId)) return;
      const shouldPopBubble = !norm.isSelf && !this.mutedMap[norm.senderId];
      this.appendMessage(norm, shouldPopBubble);
    },

    connectRealtime() {
      try {
        const sb = this.getSupabase();
        if (!sb || typeof sb.channel !== 'function') {
          this.onlineCount = 1;
          this.syncOnlineUI();
          return;
        }

        const me = this.getSenderIdentity();
        const ch = sb.channel(CHANNEL_NAME, {
          config: {
            presence: { key: me.senderId },
            broadcast: { self: false }
          }
        });

        ch.on('presence', { event: 'sync' }, () => {
          try {
            const state = ch.presenceState() || {};
            const keys = Object.keys(state);
            this.onlineCount = Math.max(1, keys.length);
            this.syncOnlineUI();
          } catch {
            this.onlineCount = Math.max(1, this.onlineCount);
            this.syncOnlineUI();
          }
        });

        // 1) Broadcast 즉시 수신
        ch.on('broadcast', { event: 'chat_msg' }, (payload) => {
          const data = payload && payload.payload ? payload.payload : null;
          this.handleIncomingPayload(data);
        });

        // 2) Postgres DB INSERT 변경 실시간 수신 (client_msg_id로 중복 완벽 제거)
        ch.on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: CHAT_TABLE },
          (payload) => {
            if (payload && payload.new) {
              this.handleIncomingPayload(payload.new);
            }
          }
        );

        ch.subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            this.channelSubscribed = true;
            await this.trackPresence();
          } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            this.channelSubscribed = false;
            this.onlineCount = Math.max(1, this.onlineCount);
            this.syncOnlineUI();
          }
        });

        this.channel = ch;
      } catch {
        this.channelSubscribed = false;
        this.onlineCount = 1;
        this.syncOnlineUI();
      }
    },

    async trackPresence() {
      if (!this.channel || !this.channelSubscribed) return;
      try {
        const me = this.getSenderIdentity();
        await this.channel.track({
          senderId: me.senderId,
          town: me.badge,
          nickname: me.nickname,
          isGuest: me.isGuest,
          onlineAt: new Date().toISOString()
        });
      } catch {
        // graceful offline ignore
      }
    },

    sendMessage(rawInput) {
      const now = Date.now();
      const remainCd = SEND_COOLDOWN_MS - (now - this.lastSendAt);
      if (remainCd > 0) {
        const sec = Math.ceil(remainCd / 1000);
        this.toast(`⏳ 숨 고르기 중이에요! ${sec}초 뒤에 다시 보낼 수 있어요.`);
        return false;
      }

      const result = profanityFilter(rawInput);
      if (!result.ok) {
        this.toast(result.reason);
        return false;
      }

      const text = result.text;
      if (
        this.recentSentTexts.length >= 2 &&
        this.recentSentTexts[this.recentSentTexts.length - 1] === text &&
        this.recentSentTexts[this.recentSentTexts.length - 2] === text
      ) {
        this.toast('☕ 같은 인사는 조금 뒤에 다른 말과 함께 보내주세요!');
        return false;
      }

      const me = this.getSenderIdentity();
      const createdAt = new Date(now).toISOString();
      const clientMsgId = `msg_${now}_${Math.random().toString(36).slice(2, 8)}`;
      const msg = {
        id: clientMsgId,
        clientMsgId,
        senderId: me.senderId,
        badge: me.badge,
        nickname: me.nickname,
        text,
        created_at: createdAt,
        ts: now,
        isSelf: true
      };

      this.lastSendAt = now;
      this.recentSentTexts.push(text);
      if (this.recentSentTexts.length > 4) this.recentSentTexts.shift();

      this.appendMessage(msg, true);
      this.syncCooldownButtonUI();

      // 1) Realtime Broadcast 즉시 전파
      if (this.channel && this.channelSubscribed) {
        try {
          this.channel.send({
            type: 'broadcast',
            event: 'chat_msg',
            payload: {
              client_msg_id: msg.clientMsgId,
              id: msg.clientMsgId,
              senderId: msg.senderId,
              badge: msg.badge,
              town: msg.badge,
              nickname: msg.nickname,
              text: msg.text,
              created_at: msg.created_at,
              ts: msg.ts
            }
          });
        } catch {
          // local message already shown cleanly
        }
      }

      // 2) Supabase DB 영구 저장 (최신 100개 상시 보존)
      const sb = this.getSupabase();
      if (sb && typeof sb.from === 'function') {
        sb.from(CHAT_TABLE)
          .insert({
            client_msg_id: msg.clientMsgId,
            sender_id: msg.senderId,
            badge: msg.badge,
            nickname: msg.nickname,
            message: msg.text,
            created_at: msg.created_at
          })
          .then(() => {})
          .catch(() => {});
      }

      return true;
    },

    appendMessage(msg, popDeckBubble = true) {
      if (!msg || isLegacyNpcEntry(msg)) return;
      if (this.seenIds.has(msg.clientMsgId)) return;

      this.seenIds.add(msg.clientMsgId);
      this.messages.push(msg);
      this.messages.sort((a, b) => a.ts - b.ts);
      if (this.messages.length > MAX_CHAT_HISTORY) {
        const removed = this.messages.splice(0, this.messages.length - MAX_CHAT_HISTORY);
        removed.forEach((r) => {
          if (r && r.clientMsgId) this.seenIds.delete(r.clientMsgId);
        });
      }
      saveLocalHistory(this.messages);

      this.renderTicker();
      this.renderModalMessages(true);

      if (popDeckBubble && (!State || State.get().chatBubbleEnabled !== false)) {
        if (global.CBCafe && typeof global.CBCafe.showLiveLoungeBubble === 'function') {
          global.CBCafe.showLiveLoungeBubble(msg.badge, msg.nickname, msg.text, false);
        }
        if (global.CBInterior && typeof global.CBInterior.showLiveLoungeBubble === 'function') {
          global.CBInterior.showLiveLoungeBubble(msg.badge, msg.nickname, msg.text, false);
        }
      }
    },

    onSecondTick() {
      this.syncCooldownButtonUI();
    },

    syncOnlineUI() {
      const el = document.getElementById('loungeOnlineText');
      const modalEl = document.getElementById('loungeModalOnlineText');
      const n = Math.max(1, Number(this.onlineCount) || 1);
      const label = `🟢 고원 카페 ${n}명 영업 중`;
      if (el) el.textContent = label;
      if (modalEl) modalEl.textContent = label;
    },

    syncBubbleToggleUI() {
      const btn = document.getElementById('loungeBubbleToggleBtn');
      if (!btn) return;
      const enabled = !State || State.get().chatBubbleEnabled !== false;
      btn.textContent = enabled ? '💬 말풍선 ON' : '💬 말풍선 OFF';
      btn.classList.toggle('is-off', !enabled);
      btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    },

    syncIdentityHintUI() {
      const me = this.getSenderIdentity();
      const badgeEl = document.getElementById('loungeMyProfileBadge');
      const hintBtn = document.getElementById('loungeGuestIdHint');
      if (badgeEl) {
        badgeEl.textContent = `[${me.badge}] ${me.nickname}`;
        badgeEl.classList.toggle('is-town-member', !me.isGuest);
      }
      if (hintBtn) {
        hintBtn.classList.toggle('hidden', !me.isGuest);
      }
    },

    syncCooldownButtonUI() {
      const sendBtn = document.getElementById('loungeSendBtn');
      const chips = document.querySelectorAll('#loungeQuickChips .lounge-chip-btn');
      const remainMs = Math.max(0, SEND_COOLDOWN_MS - (Date.now() - this.lastSendAt));
      const inCd = remainMs > 0;
      const sec = Math.ceil(remainMs / 1000);

      if (sendBtn) {
        sendBtn.disabled = inCd;
        sendBtn.textContent = inCd ? `⏳ ${sec}초` : '전송';
      }
      chips.forEach((c) => {
        c.disabled = inCd;
      });
    },

    syncMuteActionBar() {
      const bar = document.getElementById('loungeMuteActionBar');
      const targetTxt = document.getElementById('loungeMuteTargetName');
      const clearBtn = document.getElementById('loungeClearMutesBtn');
      const mutedCount = Object.keys(this.mutedMap || {}).length;

      if (bar && targetTxt) {
        if (this.selectedMuteTarget) {
          targetTxt.textContent = `[${this.selectedMuteTarget.badge}] ${this.selectedMuteTarget.nickname}`;
          bar.classList.remove('hidden');
        } else {
          bar.classList.add('hidden');
        }
      }
      if (clearBtn) {
        clearBtn.classList.toggle('hidden', mutedCount === 0);
        clearBtn.textContent = `👁️ 숨김 해제 (${mutedCount})`;
      }
    },

    getVisibleMessages() {
      return this.messages.filter((m) => !isLegacyNpcEntry(m) && (m.isSelf || !this.mutedMap[m.senderId]));
    },

    renderTicker() {
      const box = document.getElementById('loungeTickerBox');
      if (!box) return;
      const visible = this.getVisibleMessages();
      const recent = visible.slice(-3);
      box.innerHTML = '';

      if (!recent.length) {
        const empty = document.createElement('div');
        empty.className = 'lounge-ticker-line is-empty';
        empty.textContent = EMPTY_LOUNGE_TEXT;
        box.appendChild(empty);
        return;
      }

      recent.forEach((m) => {
        const row = document.createElement('div');
        row.className = 'lounge-ticker-line';
        const fullMsg = `[${m.badge}] ${m.nickname}: ${m.text}`;
        row.title = fullMsg;
        row.setAttribute('aria-label', fullMsg);

        const mainWrap = document.createElement('div');
        mainWrap.className = 'lt-main';

        const badgeSpan = document.createElement('span');
        badgeSpan.className = `lt-badge ${m.badge === '여행객' ? 'is-guest' : 'is-town'}`;
        badgeSpan.textContent = `[${m.badge}]`;

        const nickSpan = document.createElement('strong');
        nickSpan.className = 'lt-nick';
        nickSpan.textContent = `${m.nickname}:`;

        const txtSpan = document.createElement('span');
        txtSpan.className = 'lt-text';
        txtSpan.textContent = m.text;

        mainWrap.appendChild(badgeSpan);
        mainWrap.appendChild(nickSpan);
        mainWrap.appendChild(txtSpan);

        const timeSpan = document.createElement('span');
        timeSpan.className = 'lt-time';
        timeSpan.textContent = getKstParts(m.created_at || m.ts).compactDateTime;

        row.appendChild(mainWrap);
        row.appendChild(timeSpan);
        box.appendChild(row);
      });
    },

    renderModalMessages(scrollToBottom = false) {
      const listEl = document.getElementById('loungeMsgList');
      if (!listEl) return;
      const visible = this.getVisibleMessages();
      listEl.innerHTML = '';

      if (!visible.length) {
        const empty = document.createElement('div');
        empty.className = 'lounge-empty-state';
        empty.textContent = EMPTY_LOUNGE_TEXT;
        listEl.appendChild(empty);
        this.syncMuteActionBar();
        return;
      }

      let lastDateKey = '';
      visible.forEach((m) => {
        const kst = getKstParts(m.created_at || m.ts);
        if (kst.dateKey !== lastDateKey) {
          lastDateKey = kst.dateKey;
          const divider = document.createElement('div');
          divider.className = 'lounge-date-divider';
          const chip = document.createElement('span');
          chip.className = 'lounge-date-chip';
          chip.textContent = kst.dateChip;
          divider.appendChild(chip);
          listEl.appendChild(divider);
        }

        const item = document.createElement('div');
        item.className = `lounge-msg-item${m.isSelf ? ' is-self' : ''}`;

        const meta = document.createElement('div');
        meta.className = 'lounge-msg-meta';

        const authorBtn = document.createElement('button');
        authorBtn.type = 'button';
        authorBtn.className = `lounge-author-btn ${m.badge === '여행객' ? 'is-guest' : 'is-town'}`;
        authorBtn.textContent = `[${m.badge}] ${m.nickname}`;

        if (!m.isSelf && m.senderId) {
          authorBtn.title = '터치하여 이 유저 채팅 숨기기';
          authorBtn.addEventListener('click', () => {
            this.selectedMuteTarget = {
              senderId: m.senderId,
              badge: m.badge,
              nickname: m.nickname
            };
            this.syncMuteActionBar();
          });
        } else {
          authorBtn.disabled = true;
        }

        const timeSpan = document.createElement('span');
        timeSpan.className = 'lounge-msg-time';
        timeSpan.textContent = kst.compactDateTime;

        meta.appendChild(authorBtn);
        meta.appendChild(timeSpan);

        const body = document.createElement('div');
        body.className = 'lounge-msg-body';
        body.textContent = m.text;

        item.appendChild(meta);
        item.appendChild(body);
        listEl.appendChild(item);
      });

      this.syncMuteActionBar();
      if (scrollToBottom) {
        listEl.scrollTop = listEl.scrollHeight;
      }
    },

    toast(msg) {
      if (this.callbacks && typeof this.callbacks.onToast === 'function') {
        this.callbacks.onToast(msg);
      }
    }
  };

  Lounge.profanityFilter = profanityFilter;
  Lounge.MAX_CHAT_HISTORY = MAX_CHAT_HISTORY;
  global.CBLounge = Lounge;
})(window);
