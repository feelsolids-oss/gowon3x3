// ============================================================================
// js/lounge.js — 💬 고원 실시간 라운지 (Supabase Realtime Presence/Broadcast + 비속어 필터 + NPC 스몰토크)
// ============================================================================

(function (global) {
  'use strict';

  const State = global.CBState;

  const CHANNEL_NAME = 'gowon-live-lounge';
  const MAX_MSG_LEN = 35;
  const SEND_COOLDOWN_MS = 5000;
  const MAX_HISTORY = 30;
  const NPC_QUIET_INTERVAL_MS = 45000;
  const MUTED_STORAGE_KEY = 'coffeebrew_muted_chat_v1';
  const GUEST_TAG_KEY = 'coffeebrew_guest_tag_v1';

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

  // 한적할 때 카페에 생기를 불어넣는 진안 단골 손님 NPC 대사 (26종)
  const NPC_SMALL_TALK_POOL = [
    { name: '마령 할머니', line: '오늘 마이산 바람 참 시원하구먼유~ ☕' },
    { name: '마이산 등산객', line: '암마이봉 찍고 내려와서 마시는 아아가 최고!' },
    { name: '고원 청년농부', line: '아침 이슬 맞은 진안 사과 따다 들렀어요 🍎' },
    { name: '용담호 사진작가', line: '용담호 물안개 찍고 따뜻한 드립 한 잔 중 📸' },
    { name: '진안 한의사', line: '홍삼 라떼 거품이 보약처럼 쫀쫀하네요 ✨' },
    { name: '부귀 벚꽃연인', line: '2층 루프탑 테라스 뷰가 진짜 그림 같아요 🌸' },
    { name: '백운 제빵사', line: '갓 볶은 원두 향기가 골목까지 솔솔 나요!' },
    { name: '성수 단골이웃', line: '사천성 한 판 깨고 마시는 커피가 제일 달쥬~' },
    { name: '주천 캠핑족', line: '운일암반일암 계곡 물소리만큼 청량한 에이드!' },
    { name: '정천 산책객', line: '편백숲 걷고 와서 크루아상 하나 포장해 가요 🥐' },
    { name: '동향 이웃사촌', line: '고원 일교차가 크니 따뜻한 라떼 챙겨 드세요!' },
    { name: '안천 라이더', line: '커피부릉 트럭 노란색이 멀리서도 반갑네요 🚚' },
    { name: '상전 과수원지기', line: '올해 진안 고원 햇살이 좋아 원두 맛도 깊어유!' },
    { name: '진안읍 바리스타팬', line: '1차 크랙 딱 맞춘 황금 로스팅 향기 대박 🔥' },
    { name: '마령 석탑해설사', line: '비바람에도 흔들림 없는 마이산 돌탑 기운 받아가세요!' },
    { name: '용담 별밤지기', line: '밤하늘 별 보며 테라스 불멍하니 힐링 그 자체 🌠' },
    { name: '부귀 메타길산책러', line: '메타세쿼이아 길 걷다 커피 생각나서 달려왔어요 🌲' },
    { name: '진안 시장상인', line: '고원 장날 인심처럼 샷도 푸짐하게 내려주시네!' },
    { name: '백운 도예가', line: '따뜻한 도자기 머그잔에 담긴 핸드드립 최고예요 ☕' },
    { name: '성수 독서모임', line: '진공관 스피커 음악 소리에 마음이 포근해져요 🎶' },
    { name: '주천 별빛캠퍼', line: '오늘도 우리 읍·면 사천성 랭킹 화이팅입니다 🔥' },
    { name: '정천 숲해설가', line: '다람쥐도 원두 고소한 냄새 맡고 테라스에 놀러 왔네요 🐿️' },
    { name: '마령 찐빵장인', line: '따끈한 디저트에 아메리카노 한 모금이면 세상 부러울 게 없쥬!' },
    { name: '용담 둘레길러너', line: '호수 한 바퀴 뛰고 마시는 나이트로 콜드브루 꿀맛!' },
    { name: '안천 천문대팬', line: '고원 공기가 맑아서 커피 향이 더 선명하게 퍼져요 ✨' },
    { name: '진안고원 여행객', line: '컨테이너 카페 감성이 너무 예뻐서 사진 백 장 찍었어요 📸' }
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

  function formatTimeHHMM(ts) {
    try {
      const d = new Date(ts || Date.now());
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `${hh}:${mm}`;
    } catch {
      return '';
    }
  }

  const Lounge = {
    initialized: false,
    callbacks: {},
    guestTag: loadGuestTag(),
    mutedMap: loadMutedMap(),
    messages: [],
    onlineCount: 1,
    channel: null,
    channelSubscribed: false,
    lastSendAt: 0,
    recentSentTexts: [],
    lastLiveChatAt: 0,
    npcCursor: Math.floor(Math.random() * NPC_SMALL_TALK_POOL.length),
    selectedMuteTarget: null,
    tickTimer: null,

    init(callbacks = {}) {
      if (this.initialized) return;
      this.initialized = true;
      this.callbacks = callbacks || {};
      this.lastLiveChatAt = Date.now();

      this.bindDom();
      this.seedInitialWelcomeMessages();
      this.syncBubbleToggleUI();
      this.syncIdentityHintUI();
      this.renderTicker();
      this.renderModalMessages();

      this.connectRealtime();

      if (global.CBAccount && typeof global.CBAccount.onChange === 'function') {
        global.CBAccount.onChange(() => {
          const me = this.getSenderIdentity();
          this.messages.forEach((m) => {
            if (m.isSelf) {
              m.senderId = me.senderId;
              m.badge = me.badge;
              m.nickname = me.nickname;
            }
          });
          this.syncIdentityHintUI();
          this.renderTicker();
          this.renderModalMessages();
          this.trackPresence();
        });
      }

      this.tickTimer = setInterval(() => this.onSecondTick(), 1000);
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

      return {
        senderId: String(playerId),
        badge: '여행객',
        nickname: this.guestTag,
        isGuest: true
      };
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
          this.renderModalMessages();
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
          this.renderModalMessages();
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
      if (this.callbacks.onModalOpen) this.callbacks.onModalOpen();
    },

    closeModal() {
      const modal = document.getElementById('loungeChatModal');
      if (!modal) return;
      modal.classList.add('hidden');
      this.selectedMuteTarget = null;
      this.syncMuteActionBar();
    },

    seedInitialWelcomeMessages() {
      const p1 = NPC_SMALL_TALK_POOL[this.npcCursor % NPC_SMALL_TALK_POOL.length];
      const p2 = NPC_SMALL_TALK_POOL[(this.npcCursor + 7) % NPC_SMALL_TALK_POOL.length];
      this.npcCursor = (this.npcCursor + 2) % NPC_SMALL_TALK_POOL.length;
      const now = Date.now();

      this.messages.push(
        {
          id: `npc_init_1_${now}`,
          senderId: 'npc_regular',
          badge: '🌿 단골',
          nickname: p1.name,
          text: p1.line,
          isNpc: true,
          isSelf: false,
          ts: now - 22000
        },
        {
          id: `npc_init_2_${now}`,
          senderId: 'npc_regular',
          badge: '🌿 단골',
          nickname: p2.name,
          text: p2.line,
          isNpc: true,
          isSelf: false,
          ts: now - 5000
        }
      );
    },

    connectRealtime() {
      try {
        const sb =
          global.CBAccount && typeof global.CBAccount.getSupabaseClient === 'function'
            ? global.CBAccount.getSupabaseClient()
            : null;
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

        ch.on('broadcast', { event: 'chat_msg' }, (payload) => {
          const data = payload && payload.payload ? payload.payload : null;
          if (!data || !data.text) return;
          const myId = this.getSenderIdentity().senderId;
          if (data.senderId && data.senderId === myId) return;
          if (data.senderId && this.mutedMap[data.senderId]) return;

          const checked = profanityFilter(String(data.text).slice(0, MAX_MSG_LEN));
          if (!checked.ok) return;

          const msg = {
            id: String(data.id || `live_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
            senderId: String(data.senderId || 'guest'),
            badge: String(data.badge || data.town || '여행객').slice(0, 8),
            nickname: String(data.nickname || '이웃').slice(0, 12),
            text: checked.text,
            isNpc: false,
            isSelf: false,
            ts: Number(data.ts) || Date.now()
          };
          this.lastLiveChatAt = Date.now();
          this.appendMessage(msg, true);
        });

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
      const msg = {
        id: `self_${now}_${Math.random().toString(36).slice(2, 6)}`,
        senderId: me.senderId,
        badge: me.badge,
        nickname: me.nickname,
        text,
        isNpc: false,
        isSelf: true,
        ts: now
      };

      this.lastSendAt = now;
      this.lastLiveChatAt = now;
      this.recentSentTexts.push(text);
      if (this.recentSentTexts.length > 4) this.recentSentTexts.shift();

      this.appendMessage(msg, true);
      this.syncCooldownButtonUI();

      if (this.channel && this.channelSubscribed) {
        try {
          this.channel.send({
            type: 'broadcast',
            event: 'chat_msg',
            payload: {
              id: msg.id,
              senderId: msg.senderId,
              badge: msg.badge,
              town: msg.badge,
              nickname: msg.nickname,
              text: msg.text,
              ts: msg.ts
            }
          });
        } catch {
          // local message already shown cleanly
        }
      }

      return true;
    },

    appendMessage(msg, popDeckBubble = true) {
      this.messages.push(msg);
      if (this.messages.length > MAX_HISTORY) {
        this.messages.splice(0, this.messages.length - MAX_HISTORY);
      }

      this.renderTicker();
      this.renderModalMessages(true);

      if (popDeckBubble && (!State || State.get().chatBubbleEnabled !== false)) {
        if (global.CBCafe && typeof global.CBCafe.showLiveLoungeBubble === 'function') {
          global.CBCafe.showLiveLoungeBubble(msg.badge, msg.nickname, msg.text, Boolean(msg.isNpc));
        }
        if (global.CBInterior && typeof global.CBInterior.showLiveLoungeBubble === 'function') {
          global.CBInterior.showLiveLoungeBubble(msg.badge, msg.nickname, msg.text, Boolean(msg.isNpc));
        }
      }
    },

    spawnNpcSmallTalk() {
      const pick = NPC_SMALL_TALK_POOL[this.npcCursor % NPC_SMALL_TALK_POOL.length];
      this.npcCursor = (this.npcCursor + 1) % NPC_SMALL_TALK_POOL.length;
      const now = Date.now();
      this.lastLiveChatAt = now;

      this.appendMessage(
        {
          id: `npc_${now}_${this.npcCursor}`,
          senderId: 'npc_regular',
          badge: '🌿 단골',
          nickname: pick.name,
          text: pick.line,
          isNpc: true,
          isSelf: false,
          ts: now
        },
        true
      );
    },

    onSecondTick() {
      this.syncCooldownButtonUI();
      const now = Date.now();
      if (now - this.lastLiveChatAt >= NPC_QUIET_INTERVAL_MS) {
        this.spawnNpcSmallTalk();
      }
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
      return this.messages.filter((m) => m.isNpc || m.isSelf || !this.mutedMap[m.senderId]);
    },

    renderTicker() {
      const box = document.getElementById('loungeTickerBox');
      if (!box) return;
      const visible = this.getVisibleMessages();
      const recent = visible.slice(-2);
      box.innerHTML = '';

      if (!recent.length) {
        const empty = document.createElement('div');
        empty.className = 'lounge-ticker-line';
        empty.textContent = '☕ 진안고원 이웃 바리스타님께 첫 인사를 건네보세요!';
        box.appendChild(empty);
        return;
      }

      recent.forEach((m) => {
        const row = document.createElement('div');
        row.className = 'lounge-ticker-line';
        const badgeSpan = document.createElement('span');
        badgeSpan.className = `lt-badge ${m.isNpc ? 'is-npc' : m.badge === '여행객' ? 'is-guest' : 'is-town'}`;
        badgeSpan.textContent = `[${m.badge}]`;

        const nickSpan = document.createElement('strong');
        nickSpan.className = 'lt-nick';
        nickSpan.textContent = `${m.nickname}:`;

        const txtSpan = document.createElement('span');
        txtSpan.className = 'lt-text';
        txtSpan.textContent = m.text;

        row.appendChild(badgeSpan);
        row.appendChild(nickSpan);
        row.appendChild(txtSpan);
        box.appendChild(row);
      });
    },

    renderModalMessages(scrollToBottom = false) {
      const listEl = document.getElementById('loungeMsgList');
      if (!listEl) return;
      const visible = this.getVisibleMessages();
      listEl.innerHTML = '';

      visible.forEach((m) => {
        const item = document.createElement('div');
        item.className = `lounge-msg-item${m.isSelf ? ' is-self' : ''}${m.isNpc ? ' is-npc' : ''}`;

        const meta = document.createElement('div');
        meta.className = 'lounge-msg-meta';

        const authorBtn = document.createElement('button');
        authorBtn.type = 'button';
        authorBtn.className = `lounge-author-btn ${m.isNpc ? 'is-npc' : m.badge === '여행객' ? 'is-guest' : 'is-town'}`;
        authorBtn.textContent = `[${m.badge}] ${m.nickname}`;

        if (!m.isSelf && !m.isNpc && m.senderId) {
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
        timeSpan.textContent = formatTimeHHMM(m.ts);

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
  global.CBLounge = Lounge;
})(window);
