// ============================================================================
// 마음속 작은 카페 — 메인 게임 컨트롤러
// ============================================================================

(function () {
  'use strict';

  const STORAGE_KEY = 'jinan_cafe_sichuan_v1';
  const { CAFE_SLOTS, SLOT_MAP, GUEST_QUOTES, PRESET_FRIENDS, calcTotalCharm, calcTotalLevel, getGradeInfo, renderCafeScene } = window.CafeArt;
  const { TILE_MAP, createBoard, findPath, findAnyValidPair, shuffleRemaining } = window.SichuanEngine;

  // ---------- 사운드 합성기 (외부 파일 없이 Web Audio API로 따뜻한 카페 효과음 생성) ----------
  const Sound = {
    ctx: null,
    enabled: true,
    ensure() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },
    tone(freq, duration, type = 'sine', vol = 0.08, delay = 0) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    },
    click() {
      this.tone(420, 0.06, 'triangle', 0.07);
    },
    match(combo) {
      const base = 523.25 * Math.pow(1.06, Math.min(combo - 1, 10));
      this.tone(base, 0.14, 'sine', 0.09, 0);
      this.tone(base * 1.25, 0.18, 'triangle', 0.08, 0.055);
    },
    wrong() {
      this.tone(210, 0.12, 'sawtooth', 0.04, 0);
      this.tone(175, 0.14, 'sawtooth', 0.035, 0.06);
    },
    upgrade() {
      this.tone(523.25, 0.15, 'triangle', 0.09, 0);
      this.tone(659.25, 0.16, 'triangle', 0.09, 0.08);
      this.tone(783.99, 0.24, 'sine', 0.1, 0.16);
      this.tone(1046.5, 0.32, 'sine', 0.09, 0.24);
    },
    coin() {
      this.tone(987.77, 0.1, 'sine', 0.08, 0);
      this.tone(1318.5, 0.18, 'sine', 0.08, 0.07);
    },
    clear() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        this.tone(f, 0.28, 'triangle', 0.09, idx * 0.09);
      });
    }
  };

  // ---------- 기본 플레이어 상태 ----------
  function createDefaultState() {
    const slots = {};
    CAFE_SLOTS.forEach((s) => {
      slots[s.id] = { level: 0, style: s.styles[0].id };
    });
    // 첫 오픈 선물: 커피바 Lv.1이 기본으로 열려 있어 아기자기하게 시작
    slots.bar.level = 1;

    return {
      cafeName: '진안고원 작은 카페',
      motto: '마이산 바람과 홍삼라떼 향이 머무는 진안고원 쉼터 ☕',
      coins: 95,
      hearts: 3,
      hints: 3,
      shuffles: 2,
      stage: 1,
      clearedStages: 0,
      tipJar: 15,
      lastTipTick: Date.now(),
      soundEnabled: true,
      slots,
      cheeredFriends: {},
      friendGuestbooks: {},
      myGuestbook: [
        { author: '진안읍 첫 단골', text: '오픈 축하드려요! 마이산 보며 마시는 홍삼라떼 최고예요 ☕', time: '오픈 날' },
        { author: '진안 아기 흑돼지', text: '꿀꿀~ 따뜻한 방석이 생기면 마스코트로 놀러올게요 🐷', time: '방금 전' }
      ]
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      const def = createDefaultState();
      const merged = { ...def, ...parsed, slots: { ...def.slots, ...(parsed.slots || {}) } };
      // 방어적 슬롯 보정
      CAFE_SLOTS.forEach((s) => {
        if (!merged.slots[s.id]) {
          merged.slots[s.id] = { level: 0, style: s.styles[0].id };
        }
      });
      return merged;
    } catch {
      return createDefaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }

  // ---------- 전역 런타임 상태 ----------
  let state = loadState();
  Sound.enabled = state.soundEnabled !== false;

  let activeTab = 'cafe';
  let selectedSlotId = 'wall';
  let visitingFriend = null; // null이면 내 카페, 객체면 방문 중인 지인 카페

  // 사천성 런타임 상태
  let boardState = null;
  let selectedCell = null; // [r, c]
  let hintedPair = null;
  let isAnimatingMatch = false;
  let combo = 0;
  let maxCombo = 1;
  let comboExpiresAt = 0;
  let bonusRemainingSec = 0;
  let puzzleTickTimer = null;
  let tileSizePx = 62;
  let gridGapPx = 6;

  // ---------- DOM 참조 ----------
  const $ = (id) => document.getElementById(id);
  const el = {
    cafeNameDisplay: $('cafeNameDisplay'),
    cafeGradeBadge: $('cafeGradeBadge'),
    charmScore: $('charmScore'),
    coinDisplay: $('coinDisplay'),
    heartDisplay: $('heartDisplay'),
    soundToggleBtn: $('soundToggleBtn'),
    editCafeNameBtn: $('editCafeNameBtn'),

    tabCafe: $('tabCafe'),
    tabPuzzle: $('tabPuzzle'),
    tabFriends: $('tabFriends'),
    upgradeReadyBadge: $('upgradeReadyBadge'),
    stageMiniBadge: $('stageMiniBadge'),

    viewCafe: $('viewCafe'),
    viewPuzzle: $('viewPuzzle'),
    viewFriends: $('viewFriends'),

    visitBanner: $('visitBanner'),
    visitOwnerTitle: $('visitOwnerTitle'),
    visitWelcomeMsg: $('visitWelcomeMsg'),
    cheerFriendBtn: $('cheerFriendBtn'),
    leaveVisitBtn: $('leaveVisitBtn'),

    cafeMottoText: $('cafeMottoText'),
    tipJarBtn: $('tipJarBtn'),
    tipJarAmount: $('tipJarAmount'),
    shareCafeBtn: $('shareCafeBtn'),
    cafeSceneContainer: $('cafeSceneContainer'),
    guestBubble: $('guestBubble'),
    sceneFloatLayer: $('sceneFloatLayer'),
    nextGradeLabel: $('nextGradeLabel'),
    gradeProgressText: $('gradeProgressText'),
    gradeProgressFill: $('gradeProgressFill'),
    myCafeCtaBar: $('myCafeCtaBar'),
    goPuzzleFromCafeBtn: $('goPuzzleFromCafeBtn'),
    visitGuestbookBox: $('visitGuestbookBox'),
    visitGuestbookList: $('visitGuestbookList'),
    visitGuestbookForm: $('visitGuestbookForm'),
    guestbookInput: $('guestbookInput'),

    upgradePanel: $('upgradePanel'),
    totalLevelChip: $('totalLevelChip'),
    slotInspector: $('slotInspector'),
    slotList: $('slotList'),

    puzzleStageTitle: $('puzzleStageTitle'),
    puzzleBoardName: $('puzzleBoardName'),
    tilesRemainingText: $('tilesRemainingText'),
    comboText: $('comboText'),
    bonusTimerText: $('bonusTimerText'),
    expectedRewardText: $('expectedRewardText'),
    hintBtn: $('hintBtn'),
    shuffleBtn: $('shuffleBtn'),
    restartStageBtn: $('restartStageBtn'),
    hintCountBadge: $('hintCountBadge'),
    shuffleCountBadge: $('shuffleCountBadge'),
    comboBarFill: $('comboBarFill'),
    boardContainer: $('boardContainer'),
    tileGrid: $('tileGrid'),
    pathOverlay: $('pathOverlay'),
    clearedCountDisplay: $('clearedCountDisplay'),

    copyInviteLinkBtn: $('copyInviteLinkBtn'),
    editMottoBtn: $('editMottoBtn'),
    invitePreviewBox: $('invitePreviewBox'),
    inviteLinkInput: $('inviteLinkInput'),
    socialGradeText: $('socialGradeText'),
    socialHeartsText: $('socialHeartsText'),
    socialNotesCount: $('socialNotesCount'),
    friendsList: $('friendsList'),
    myGuestbookList: $('myGuestbookList'),

    clearModal: $('clearModal'),
    clearModalTitle: $('clearModalTitle'),
    clearModalSub: $('clearModalSub'),
    rwBase: $('rwBase'),
    rwCombo: $('rwCombo'),
    rwSpeed: $('rwSpeed'),
    rwTotal: $('rwTotal'),
    rwUpgradeCallout: $('rwUpgradeCallout'),
    modalGoCafeBtn: $('modalGoCafeBtn'),
    modalNextStageBtn: $('modalNextStageBtn'),

    profileModal: $('profileModal'),
    cafeNameInput: $('cafeNameInput'),
    cafeMottoInput: $('cafeMottoInput'),
    saveProfileBtn: $('saveProfileBtn'),
    cancelProfileBtn: $('cancelProfileBtn'),

    toastContainer: $('toastContainer')
  };

  // ---------- 토스트 & 플로팅 텍스트 ----------
  function showToast(msg) {
    const node = document.createElement('div');
    node.className = 'toast';
    node.textContent = msg;
    el.toastContainer.appendChild(node);
    setTimeout(() => {
      node.style.opacity = '0';
      node.style.transition = 'opacity 0.25s ease';
      setTimeout(() => node.remove(), 260);
    }, 2200);
  }

  function spawnSceneFloat(text, xPct = 50, yPct = 45) {
    const pop = document.createElement('div');
    pop.className = 'float-pop';
    pop.textContent = text;
    pop.style.left = `${xPct}%`;
    pop.style.top = `${yPct}%`;
    el.sceneFloatLayer.appendChild(pop);
    setTimeout(() => pop.remove(), 1300);
  }

  // ---------- 공통 HUD 업데이트 ----------
  function hasAffordableUpgrade() {
    return CAFE_SLOTS.some((slot) => {
      const curLvl = state.slots[slot.id].level;
      return curLvl < 5 && state.coins >= slot.costs[curLvl];
    });
  }

  function updateHud() {
    const charm = calcTotalCharm(state.slots);
    const { current } = getGradeInfo(charm);

    el.cafeNameDisplay.textContent = state.cafeName;
    el.cafeGradeBadge.textContent = current.title;
    el.charmScore.textContent = charm;
    el.coinDisplay.textContent = state.coins.toLocaleString();
    el.heartDisplay.textContent = state.hearts;
    el.soundToggleBtn.textContent = Sound.enabled ? '🔊' : '🔇';
    el.stageMiniBadge.textContent = `${state.stage}단계`;
    el.clearedCountDisplay.textContent = state.clearedStages;

    el.upgradeReadyBadge.classList.toggle('hidden', !hasAffordableUpgrade());
    el.tipJarAmount.textContent = `+${state.tipJar}`;
    el.tipJarBtn.classList.toggle('has-tips', state.tipJar > 0);
  }

  // ---------- 탭 전환 ----------
  function switchTab(tab) {
    activeTab = tab;
    const tabs = [
      ['cafe', el.tabCafe, el.viewCafe],
      ['puzzle', el.tabPuzzle, el.viewPuzzle],
      ['friends', el.tabFriends, el.viewFriends]
    ];
    tabs.forEach(([key, btn, sec]) => {
      const isActive = key === tab;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
      sec.classList.toggle('active', isActive);
    });

    if (tab === 'cafe') {
      renderCafeView();
    } else if (tab === 'puzzle') {
      if (!boardState) {
        startStage(state.stage);
      } else {
        fitBoardSizing();
      }
    } else if (tab === 'friends') {
      renderFriendsView();
    }
  }

  // ==================== 1. 내 카페 공간 & 방문 모드 ====================

  function renderCafeView() {
    const isVisit = Boolean(visitingFriend);
    const activeSlots = isVisit ? visitingFriend.slots : state.slots;
    const activeName = isVisit ? visitingFriend.owner : state.cafeName;
    const activeMotto = isVisit ? visitingFriend.motto : state.motto;

    el.visitBanner.classList.toggle('hidden', !isVisit);
    el.myCafeCtaBar.classList.toggle('hidden', isVisit);
    el.visitGuestbookBox.classList.toggle('hidden', !isVisit);
    el.upgradePanel.classList.toggle('hidden', isVisit);
    el.tipJarBtn.classList.toggle('hidden', isVisit);
    el.shareCafeBtn.classList.toggle('hidden', isVisit);

    if (isVisit) {
      el.visitOwnerTitle.textContent = visitingFriend.owner;
      el.visitWelcomeMsg.textContent = visitingFriend.motto;
      const alreadyCheered = Boolean(state.cheeredFriends[visitingFriend.id]);
      el.cheerFriendBtn.disabled = alreadyCheered;
      el.cheerFriendBtn.textContent = alreadyCheered
        ? '❤️ 오늘 응원 완료!'
        : '❤️ 응원 & 코인·힌트 받기';
      renderVisitGuestbook();
    }

    el.cafeMottoText.textContent = activeMotto;

    // SVG 디오라마 렌더링
    el.cafeSceneContainer.innerHTML = renderCafeScene(
      activeSlots,
      activeName,
      isVisit ? null : selectedSlotId,
      !isVisit
    );

    // SVG 핫스팟 클릭 바인딩
    if (!isVisit) {
      el.cafeSceneContainer.querySelectorAll('[data-slot-id]').forEach((node) => {
        node.addEventListener('click', (e) => {
          e.stopPropagation();
          selectedSlotId = node.getAttribute('data-slot-id');
          Sound.click();
          renderCafeView();
        });
      });
    }

    // 등급 진행 바
    const charm = calcTotalCharm(activeSlots);
    const { current, next } = getGradeInfo(charm);
    if (next) {
      const span = next.minCharm - current.minCharm;
      const pct = Math.min(100, Math.max(0, Math.round(((charm - current.minCharm) / span) * 100)));
      el.nextGradeLabel.textContent = `다음 등급: ${next.title}`;
      el.gradeProgressText.textContent = `${charm} / ${next.minCharm} ✨`;
      el.gradeProgressFill.style.width = `${pct}%`;
    } else {
      el.nextGradeLabel.textContent = `최고 등급 달성: ${current.title} 🎉`;
      el.gradeProgressText.textContent = `${charm} ✨ MAX`;
      el.gradeProgressFill.style.width = '100%';
    }

    if (!isVisit) {
      renderUpgradePanel();
    }
    updateHud();
  }

  function renderUpgradePanel() {
    const totalLv = calcTotalLevel(state.slots);
    el.totalLevelChip.textContent = `총 Lv.${totalLv} / ${CAFE_SLOTS.length * 5}`;

    const slot = SLOT_MAP[selectedSlotId] || CAFE_SLOTS[0];
    const st = state.slots[slot.id];
    const isMax = st.level >= 5;
    const nextCost = isMax ? 0 : slot.costs[st.level];
    const canAfford = !isMax && state.coins >= nextCost;
    const curCharm = st.level > 0 ? slot.charms[st.level - 1] : 0;
    const nextCharm = isMax ? curCharm : slot.charms[st.level];
    const charmDiff = nextCharm - curCharm;

    // 스타일 선택 칩 (Lv.1 이상이면 무료로 자유롭게 분위기 변경 가능)
    const stylesHtml = slot.styles
      .map((styleObj) => {
        const isCur = st.style === styleObj.id;
        return `
          <button
            class="style-chip ${isCur ? 'active' : ''}"
            data-style-pick="${styleObj.id}"
            ${st.level === 0 ? 'disabled title="Lv.1을 열면 스타일을 바꿀 수 있어요"' : ''}
          >
            <span class="style-swatch" style="background:${styleObj.swatch}"></span>
            <span>${styleObj.name}</span>
          </button>`;
      })
      .join('');

    el.slotInspector.innerHTML = `
      <div class="inspector-top">
        <div class="inspector-title">
          <span>${slot.icon}</span>
          <span>${slot.name}</span>
        </div>
        <span class="lvl-badge">Lv.${st.level} / 5</span>
      </div>
      <p class="inspector-desc">${slot.desc}</p>
      <div class="inspector-next">
        <div><strong>현재:</strong> ${slot.tierNames[st.level]} (${curCharm}✨)</div>
        ${
          isMax
            ? '<div style="color:#4b7a57;margin-top:3px;"><strong>✨ 최고 단계 완성!</strong> 3가지 테마를 자유롭게 바꿔보세요.</div>'
            : `<div style="color:#945122;margin-top:3px;"><strong>다음 단계:</strong> ${slot.tierNames[st.level + 1]} (+${charmDiff}✨)</div>`
        }
      </div>
      <div class="style-picker">${stylesHtml}</div>
      <div class="inspector-actions">
        ${
          isMax
            ? '<button class="btn btn-sage" disabled>✨ 마스터 완료</button>'
            : `<button id="doUpgradeBtn" class="btn ${canAfford ? 'btn-primary' : 'btn-outline'}" ${canAfford ? '' : 'disabled'}>
                 ${canAfford ? `✨ Lv.${st.level + 1} 업그레이드 (🪙 ${nextCost})` : `🪙 ${nextCost} 필요 (사천성으로 모으기)`}
               </button>`
        }
      </div>
    `;

    // 스타일 변경 클릭
    el.slotInspector.querySelectorAll('[data-style-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = btn.getAttribute('data-style-pick');
        state.slots[slot.id].style = picked;
        Sound.click();
        saveState();
        renderCafeView();
        showToast(`${slot.name} 분위기를 변경했어요!`);
      });
    });

    // 업그레이드 버튼 클릭
    const upBtn = $('doUpgradeBtn');
    if (upBtn) {
      upBtn.addEventListener('click', () => performUpgrade(slot.id));
    }

    // 8개 슬롯 카드 목록
    el.slotList.innerHTML = CAFE_SLOTS.map((s) => {
      const sst = state.slots[s.id];
      const max = sst.level >= 5;
      const cost = max ? 0 : s.costs[sst.level];
      const afford = !max && state.coins >= cost;
      return `
        <button class="slot-card ${s.id === selectedSlotId ? 'active' : ''}" data-select-slot="${s.id}">
          <div class="slot-card-top">
            <span>${s.icon} ${s.name}</span>
            <span>Lv.${sst.level}</span>
          </div>
          <div class="slot-card-meta">
            <span>${max ? 'MAX ✨' : `🪙 ${cost}`}</span>
            ${afford ? '<span class="can-afford-dot">UP 가능!</span>' : `<span>${sst.level > 0 ? s.charms[sst.level - 1] + '✨' : '미설치'}</span>`}
          </div>
        </button>`;
    }).join('');

    el.slotList.querySelectorAll('[data-select-slot]').forEach((card) => {
      card.addEventListener('click', () => {
        selectedSlotId = card.getAttribute('data-select-slot');
        Sound.click();
        renderCafeView();
      });
    });
  }

  function performUpgrade(slotId) {
    const slot = SLOT_MAP[slotId];
    const st = state.slots[slotId];
    if (st.level >= 5) return;
    const cost = slot.costs[st.level];
    if (state.coins < cost) {
      showToast('고원 코인이 조금 부족해요. 마이산 사천성 한 판 더 즐겨보세요!');
      return;
    }

    const beforeGrade = getGradeInfo(calcTotalCharm(state.slots)).current.level;
    const prevCharm = st.level > 0 ? slot.charms[st.level - 1] : 0;

    state.coins -= cost;
    st.level += 1;

    const newCharm = slot.charms[st.level - 1];
    const gainedCharm = newCharm - prevCharm;
    const afterGradeObj = getGradeInfo(calcTotalCharm(state.slots)).current;

    Sound.upgrade();
    saveState();
    renderCafeView();

    spawnSceneFloat(`+${gainedCharm} ✨ ${slot.name} Lv.${st.level}!`, 50, 38);
    if (afterGradeObj.level > beforeGrade) {
      showToast(`🎉 축하합니다! 카페 등급이 [${afterGradeObj.title}]로 올랐어요!`);
    } else {
      showToast(`${slot.icon} ${slot.tierNames[st.level]} 완성!`);
    }
  }

  // ---------- 단골 팁통 (시간과 정성에 따른 소소한 패시브 보상) ----------
  function tickTipJar() {
    const now = Date.now();
    const elapsedSec = Math.floor((now - (state.lastTipTick || now)) / 1000);
    if (elapsedSec >= 12) {
      const charm = calcTotalCharm(state.slots);
      const ratePerTick = Math.max(1, Math.floor(1 + charm / 90));
      const ticks = Math.min(20, Math.floor(elapsedSec / 12));
      const maxJar = 60 + Math.floor(charm / 4);
      state.tipJar = Math.min(maxJar, state.tipJar + ticks * ratePerTick);
      state.lastTipTick = now;
      saveState();
      updateHud();
    }
  }

  function collectTips() {
    if (state.tipJar <= 0) {
      showToast('아직 모인 단골 팁이 없어요. 카페를 꾸미면 팁이 더 빨리 모여요!');
      return;
    }
    const amt = state.tipJar;
    state.coins += amt;
    state.tipJar = 0;
    state.lastTipTick = Date.now();
    Sound.coin();
    saveState();
    updateHud();
    renderCafeView();
    spawnSceneFloat(`+🪙 ${amt} 단골 팁!`, 68, 52);
    showToast(`단골 손님들이 남긴 팁 🪙 ${amt}을 받았어요!`);
  }

  // ---------- 손님 말풍선 로테이션 ----------
  function rotateGuestBubble() {
    if (activeTab !== 'cafe') return;
    const activeSlots = visitingFriend ? visitingFriend.slots : state.slots;
    const charm = calcTotalCharm(activeSlots);
    if (charm < 25) {
      el.guestBubble.classList.add('hidden');
      return;
    }
    const quote = GUEST_QUOTES[Math.floor(Math.random() * GUEST_QUOTES.length)];
    el.guestBubble.textContent = `💬 "${quote}"`;
    el.guestBubble.classList.remove('hidden');
  }

  // ==================== 2. 사천성 퍼즐 컨트롤러 ====================

  function startStage(stageNum) {
    clearInterval(puzzleTickTimer);
    boardState = createBoard(stageNum);
    selectedCell = null;
    hintedPair = null;
    isAnimatingMatch = false;
    combo = 0;
    maxCombo = 1;
    comboExpiresAt = 0;
    bonusRemainingSec = boardState.config.targetSec;

    el.puzzleStageTitle.textContent = `Stage ${stageNum}`;
    el.puzzleBoardName.textContent = boardState.config.name;
    el.comboBarFill.style.width = '0%';
    el.clearModal.classList.add('hidden');

    renderPuzzleBoard();
    updatePuzzleStats();

    puzzleTickTimer = setInterval(onPuzzleTick, 120);
  }

  function fitBoardSizing() {
    if (!boardState) return;
    const maxW = Math.min(window.innerWidth - 68, 760);
    const cols = boardState.cols;
    gridGapPx = window.innerWidth <= 600 ? 4 : 6;
    const computed = Math.floor((maxW - (cols - 1) * gridGapPx - 24) / cols);
    tileSizePx = Math.max(38, Math.min(72, computed));

    el.tileGrid.style.setProperty('--tile-size', `${tileSizePx}px`);
    el.tileGrid.style.gridTemplateColumns = `repeat(${cols}, ${tileSizePx}px)`;
    el.tileGrid.style.gap = `${gridGapPx}px`;
  }

  function renderPuzzleBoard() {
    if (!boardState) return;
    fitBoardSizing();
    el.tileGrid.innerHTML = '';
    el.pathOverlay.innerHTML = '';

    for (let r = 1; r <= boardState.rows; r++) {
      for (let c = 1; c <= boardState.cols; c++) {
        const cellDiv = document.createElement('div');
        cellDiv.className = 'tile-cell';
        cellDiv.dataset.r = r;
        cellDiv.dataset.c = c;

        const tileId = boardState.grid[r][c];
        if (tileId) {
          const tileDef = TILE_MAP[tileId];
          const btn = document.createElement('button');
          btn.className = 'tile-btn';
          btn.style.background = tileDef.bg;
          btn.dataset.r = r;
          btn.dataset.c = c;
          btn.setAttribute('aria-label', tileDef.name);
          btn.innerHTML = `${tileDef.svg}<span class="tile-mini-tag">${tileDef.name.slice(0, 4)}</span>`;
          btn.addEventListener('click', () => handleTileClick(r, c, btn));
          cellDiv.appendChild(btn);
        }

        el.tileGrid.appendChild(cellDiv);
      }
    }
  }

  function getTileButton(r, c) {
    return el.tileGrid.querySelector(`.tile-btn[data-r="${r}"][data-c="${c}"]`);
  }

  function clearHints() {
    hintedPair = null;
    el.tileGrid.querySelectorAll('.tile-btn.hinted').forEach((b) => b.classList.remove('hinted'));
  }

  function handleTileClick(r, c, btn) {
    if (isAnimatingMatch) return;
    if (!boardState || !boardState.grid[r][c]) return;

    clearHints();

    // 같은 타일 다시 클릭하면 선택 해제
    if (selectedCell && selectedCell[0] === r && selectedCell[1] === c) {
      btn.classList.remove('selected');
      selectedCell = null;
      Sound.click();
      return;
    }

    // 첫 번째 타일 선택
    if (!selectedCell) {
      selectedCell = [r, c];
      btn.classList.add('selected');
      Sound.click();
      return;
    }

    const [r1, c1] = selectedCell;
    const btn1 = getTileButton(r1, c1);

    // 같은 그림인지 & 최대 2번 꺾기 경로가 있는지 확인
    const path = findPath(boardState.grid, r1, c1, r, c);
    if (path) {
      isAnimatingMatch = true;
      btn.classList.add('selected');

      // 콤보 갱신 (4.8초 안에 연속 매치)
      const now = Date.now();
      if (now < comboExpiresAt) {
        combo += 1;
      } else {
        combo = 1;
      }
      maxCombo = Math.max(maxCombo, combo);
      comboExpiresAt = now + 4800;

      Sound.match(combo);
      drawConnectionPath(path);

      setTimeout(() => {
        boardState.grid[r1][c1] = null;
        boardState.grid[r][c] = null;
        boardState.remainingTiles -= 2;

        if (btn1) btn1.classList.add('matched');
        btn.classList.add('matched');
        selectedCell = null;

        setTimeout(() => {
          if (btn1) btn1.remove();
          btn.remove();
          el.pathOverlay.innerHTML = '';
          isAnimatingMatch = false;
          updatePuzzleStats();

          if (boardState.remainingTiles <= 0) {
            onStageClear();
          } else if (!findAnyValidPair(boardState.grid)) {
            // 막힘 자동 감지 -> 무료 재배치
            shuffleRemaining(boardState.grid);
            renderPuzzleBoard();
            showToast('🔀 더 이상 이을 곳이 없어 무료로 타일을 재배치했어요!');
          }
        }, 180);
      }, 210);
    } else {
      // 연결 불가: 살짝 흔들림 후 새로 누른 타일로 자연스럽게 선택 전환 (편의성 업!)
      Sound.wrong();
      if (btn1) {
        btn1.classList.remove('selected');
        btn1.classList.add('wrong');
        setTimeout(() => btn1.classList.remove('wrong'), 300);
      }
      btn.classList.add('wrong');
      setTimeout(() => btn.classList.remove('wrong'), 300);

      // 같은 종류가 아니라면 새 타일을 바로 선택 상태로 넘겨 손가락 클릭 수 절약
      if (boardState.grid[r1][c1] !== boardState.grid[r][c]) {
        selectedCell = [r, c];
        btn.classList.add('selected');
      } else {
        selectedCell = null;
      }
    }
  }

  /**
   * 외곽 패딩 좌표(0..rows+1, 0..cols+1)를 pathOverlay 픽셀 좌표로 변환해 선 그리기
   */
  function drawConnectionPath(coords) {
    const cRect = el.boardContainer.getBoundingClientRect();
    const gRect = el.tileGrid.getBoundingClientRect();
    const ox = gRect.left - cRect.left;
    const oy = gRect.top - cRect.top;
    const stride = tileSizePx + gridGapPx;

    const toPoint = ([r, c]) => {
      let x;
      let y;
      if (c === 0) x = Math.max(6, ox - 9);
      else if (c === boardState.cols + 1) x = ox + boardState.cols * stride - gridGapPx + 9;
      else x = ox + (c - 1) * stride + tileSizePx / 2;

      if (r === 0) y = Math.max(6, oy - 9);
      else if (r === boardState.rows + 1) y = oy + boardState.rows * stride - gridGapPx + 9;
      else y = oy + (r - 1) * stride + tileSizePx / 2;

      return `${x.toFixed(1)},${y.toFixed(1)}`;
    };

    const pts = coords.map(toPoint).join(' ');
    el.pathOverlay.setAttribute('viewBox', `0 0 ${cRect.width} ${cRect.height}`);
    el.pathOverlay.innerHTML = `
      <polyline class="match-line" points="${pts}" />
      <polyline class="match-line-inner" points="${pts}" />
    `;
  }

  function onPuzzleTick() {
    if (!boardState || activeTab !== 'puzzle' || boardState.remainingTiles <= 0) return;

    const now = Date.now();
    // 콤보 게이지
    if (combo > 0 && now < comboExpiresAt) {
      const pct = ((comboExpiresAt - now) / 4800) * 100;
      el.comboBarFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    } else {
      combo = 0;
      el.comboBarFill.style.width = '0%';
    }

    // 스피드 보너스 타이머 (0이 되어도 실패하지 않고 여유 플레이 유지)
    if (bonusRemainingSec > 0) {
      bonusRemainingSec = Math.max(0, bonusRemainingSec - 0.12);
    }
    updatePuzzleStats();
  }

  function formatSec(sec) {
    const s = Math.ceil(sec);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function updatePuzzleStats() {
    if (!boardState) return;
    el.tilesRemainingText.textContent = boardState.remainingTiles;
    el.comboText.textContent = `x${Math.max(1, combo)}`;
    el.bonusTimerText.textContent = bonusRemainingSec > 0 ? formatSec(bonusRemainingSec) : '여유 모드';
    const estBonus = Math.min(40, Math.max(0, (maxCombo - 1) * 4)) + (bonusRemainingSec > 0 ? Math.ceil(bonusRemainingSec / 6) : 0);
    el.expectedRewardText.textContent = `🪙 ${boardState.config.baseReward + estBonus}`;
    el.hintCountBadge.textContent = state.hints;
    el.shuffleCountBadge.textContent = state.shuffles;
  }

  function useHint() {
    if (!boardState || boardState.remainingTiles <= 0) return;
    if (state.hints <= 0) {
      if (state.coins >= 15) {
        state.coins -= 15;
        showToast('코인 15개로 힌트를 사용했어요!');
      } else {
        showToast('힌트가 부족해요! 지인 카페에 놀러가 응원하면 무료 힌트를 받아요.');
        return;
      }
    } else {
      state.hints -= 1;
    }

    const pair = findAnyValidPair(boardState.grid);
    if (!pair) {
      shuffleRemaining(boardState.grid);
      renderPuzzleBoard();
      showToast('연결 가능한 쌍이 없어 새로 섞어드렸어요!');
    } else {
      clearHints();
      hintedPair = pair;
      const b1 = getTileButton(pair.a[0], pair.a[1]);
      const b2 = getTileButton(pair.b[0], pair.b[1]);
      if (b1) b1.classList.add('hinted');
      if (b2) b2.classList.add('hinted');
      Sound.click();
    }
    saveState();
    updateHud();
    updatePuzzleStats();
  }

  function useShuffle() {
    if (!boardState || boardState.remainingTiles <= 2) return;
    if (state.shuffles <= 0) {
      if (state.coins >= 20) {
        state.coins -= 20;
        showToast('코인 20개로 타일을 섞었어요!');
      } else {
        showToast('섞기 횟수가 부족해요!');
        return;
      }
    } else {
      state.shuffles -= 1;
    }

    selectedCell = null;
    clearHints();
    shuffleRemaining(boardState.grid);
    renderPuzzleBoard();
    Sound.click();
    saveState();
    updateHud();
    updatePuzzleStats();
    showToast('🔀 남은 진안 특산물 타일을 산뜻하게 섞었어요!');
  }

  function onStageClear() {
    clearInterval(puzzleTickTimer);
    Sound.clear();

    const base = boardState.config.baseReward;
    const comboBonus = Math.min(50, Math.max(0, (maxCombo - 1) * 5));
    const speedBonus = bonusRemainingSec > 0 ? Math.min(45, Math.max(8, Math.ceil(bonusRemainingSec / 4))) : 0;
    const total = base + comboBonus + speedBonus;

    state.coins += total;
    state.clearedStages += 1;
    state.stage += 1;
    // 매 2판 클리어마다 힌트 1개 소소한 보너스
    if (state.clearedStages % 2 === 0) {
      state.hints += 1;
    }
    saveState();
    updateHud();

    el.clearModalTitle.textContent = `Stage ${boardState.stageNum} 진안 영업 완료!`;
    el.clearModalSub.textContent = `"${boardState.config.name}" 여정을 멋지게 마쳤어요.`;
    el.rwBase.textContent = `+${base} 🪙`;
    el.rwCombo.textContent = `+${comboBonus} 🪙 (최대 x${maxCombo})`;
    el.rwSpeed.textContent = speedBonus > 0 ? `+${speedBonus} 🪙` : '+0 🪙 (여유 완료)';
    el.rwTotal.textContent = `+${total} 🪙`;
    el.rwUpgradeCallout.classList.toggle('hidden', !hasAffordableUpgrade());

    el.clearModal.classList.remove('hidden');
  }

  // ==================== 3. 지인 초대 & 놀러가기 ====================

  function buildInviteUrl() {
    const payload = {
      o: state.cafeName,
      m: state.motto,
      h: state.hearts,
      s: CAFE_SLOTS.map((slot) => [state.slots[slot.id].level, state.slots[slot.id].style])
    };
    const json = JSON.stringify(payload);
    const encoded = btoa(unescape(encodeURIComponent(json)));
    const base = window.location.href.split('#')[0];
    return `${base}#visit=${encoded}`;
  }

  function tryLoadVisitFromHash() {
    const hash = window.location.hash || '';
    if (!hash.startsWith('#visit=')) return;
    try {
      const encoded = hash.slice('#visit='.length);
      const json = decodeURIComponent(escape(atob(encoded)));
      const data = JSON.parse(json);
      const slots = {};
      CAFE_SLOTS.forEach((slot, idx) => {
        const pair = (data.s && data.s[idx]) || [0, slot.styles[0].id];
        slots[slot.id] = {
          level: Math.max(0, Math.min(5, Number(pair[0]) || 0)),
          style: pair[1] || slot.styles[0].id
        };
      });
      visitingFriend = {
        id: `shared_${encoded.slice(0, 12)}`,
        owner: data.o || '지인의 작은 카페',
        motto: data.m || '놀러 와 주셔서 고마워요 ☕',
        hearts: data.h || 5,
        slots,
        guestbook: [{ author: '안내', text: '공유 초대장으로 놀러온 지인의 카페입니다!', time: '방금' }]
      };
      switchTab('cafe');
      showToast(`💌 "${visitingFriend.owner}"에 놀러왔어요!`);
    } catch {
      // ignore invalid hash
    }
  }

  function copyInviteLink() {
    const url = buildInviteUrl();
    el.inviteLinkInput.value = url;
    el.invitePreviewBox.classList.remove('hidden');

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(
        () => showToast('🔗 내 카페 초대 링크를 복사했어요! 지인에게 보내보세요.'),
        () => showToast('아래 초대 링크를 길게 눌러 복사해 보세요!')
      );
    } else {
      el.inviteLinkInput.select();
      showToast('초대 링크가 생성되었어요! 복사해서 공유해 보세요.');
    }
  }

  function renderFriendsView() {
    const charm = calcTotalCharm(state.slots);
    const { current } = getGradeInfo(charm);

    el.socialGradeText.textContent = current.title;
    el.socialHeartsText.textContent = `${state.hearts} ❤️`;
    el.socialNotesCount.textContent = `${state.myGuestbook.length}개`;

    el.friendsList.innerHTML = PRESET_FRIENDS.map((f) => {
      const fCharm = calcTotalCharm(f.slots);
      const fGrade = getGradeInfo(fCharm).current.title;
      const cheered = Boolean(state.cheeredFriends[f.id]);
      return `
        <article class="friend-card">
          <div>
            <div class="friend-card-head">
              <div class="friend-avatar">${f.avatar}</div>
              <div>
                <div class="friend-name">${f.owner}</div>
                <div class="friend-meta">${fGrade} · 매력 ${fCharm}✨</div>
              </div>
            </div>
            <p class="friend-quote" style="margin-top:10px;">"${f.motto}"</p>
          </div>
          <button class="btn ${cheered ? 'btn-outline' : 'btn-primary'} btn-sm" data-visit-friend="${f.id}">
            ${cheered ? '🏡 다시 구경가기' : '🚪 놀러가기 (+코인·힌트)'}
          </button>
        </article>`;
    }).join('');

    el.friendsList.querySelectorAll('[data-visit-friend]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fid = btn.getAttribute('data-visit-friend');
        const found = PRESET_FRIENDS.find((x) => x.id === fid);
        if (!found) return;
        visitingFriend = found;
        Sound.click();
        switchTab('cafe');
        showToast(`🚪 ${found.owner}에 놀러왔어요!`);
      });
    });

    el.myGuestbookList.innerHTML = state.myGuestbook
      .map(
        (n) => `
        <div class="guestbook-item">
          <div><span class="guestbook-author">${escapeHtml(n.author)}</span>${escapeHtml(n.text)}</div>
          <span class="guestbook-time">${escapeHtml(n.time)}</span>
        </div>`
      )
      .join('');
  }

  function renderVisitGuestbook() {
    if (!visitingFriend) return;
    const extra = state.friendGuestbooks[visitingFriend.id] || [];
    const list = [...extra, ...(visitingFriend.guestbook || [])];
    el.visitGuestbookList.innerHTML = list
      .map(
        (n) => `
        <div class="guestbook-item">
          <div><span class="guestbook-author">${escapeHtml(n.author)}</span>${escapeHtml(n.text)}</div>
          <span class="guestbook-time">${escapeHtml(n.time)}</span>
        </div>`
      )
      .join('');
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ==================== 이벤트 바인딩 ====================
  function bindEvents() {
    el.tabCafe.addEventListener('click', () => {
      Sound.click();
      switchTab('cafe');
    });
    el.tabPuzzle.addEventListener('click', () => {
      Sound.click();
      switchTab('puzzle');
    });
    el.tabFriends.addEventListener('click', () => {
      Sound.click();
      switchTab('friends');
    });

    el.soundToggleBtn.addEventListener('click', () => {
      Sound.enabled = !Sound.enabled;
      state.soundEnabled = Sound.enabled;
      saveState();
      updateHud();
      if (Sound.enabled) Sound.click();
    });

    el.goPuzzleFromCafeBtn.addEventListener('click', () => {
      Sound.click();
      switchTab('puzzle');
    });

    el.tipJarBtn.addEventListener('click', collectTips);
    el.shareCafeBtn.addEventListener('click', () => {
      Sound.click();
      switchTab('friends');
      copyInviteLink();
    });
    el.copyInviteLinkBtn.addEventListener('click', copyInviteLink);

    // 프로필(카페 이름/문구) 수정 모달
    const openProfileModal = () => {
      el.cafeNameInput.value = state.cafeName;
      el.cafeMottoInput.value = state.motto;
      el.profileModal.classList.remove('hidden');
    };
    el.editCafeNameBtn.addEventListener('click', openProfileModal);
    el.editMottoBtn.addEventListener('click', openProfileModal);
    el.cancelProfileBtn.addEventListener('click', () => el.profileModal.classList.add('hidden'));
    el.saveProfileBtn.addEventListener('click', () => {
      const name = el.cafeNameInput.value.trim();
      const motto = el.cafeMottoInput.value.trim();
      if (name) state.cafeName = name;
      if (motto) state.motto = motto;
      saveState();
      el.profileModal.classList.add('hidden');
      renderCafeView();
      showToast('☕ 카페 간판과 인사말을 저장했어요!');
    });

    // 방문 모드 액션
    el.leaveVisitBtn.addEventListener('click', () => {
      visitingFriend = null;
      if (window.location.hash.startsWith('#visit=')) {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      Sound.click();
      renderCafeView();
      showToast('🏡 내 카페로 돌아왔어요!');
    });

    el.cheerFriendBtn.addEventListener('click', () => {
      if (!visitingFriend || state.cheeredFriends[visitingFriend.id]) return;
      state.cheeredFriends[visitingFriend.id] = true;
      state.coins += 30;
      state.hints += 1;
      state.hearts += 1;
      Sound.upgrade();
      saveState();
      renderCafeView();
      spawnSceneFloat('❤️ +30🪙 +1💡', 50, 42);
      showToast('❤️ 지인 카페를 응원했어요! (+30 코인, +1 힌트)');
    });

    el.visitGuestbookForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!visitingFriend) return;
      const text = el.guestbookInput.value.trim();
      if (!text) return;
      if (!state.friendGuestbooks[visitingFriend.id]) {
        state.friendGuestbooks[visitingFriend.id] = [];
      }
      state.friendGuestbooks[visitingFriend.id].unshift({
        author: state.cafeName,
        text,
        time: '방금 전'
      });
      el.guestbookInput.value = '';
      Sound.click();
      saveState();
      renderVisitGuestbook();
      showToast('📖 따뜻한 방명록을 남겼어요!');
    });

    // 사천성 도구
    el.hintBtn.addEventListener('click', useHint);
    el.shuffleBtn.addEventListener('click', useShuffle);
    el.restartStageBtn.addEventListener('click', () => {
      Sound.click();
      startStage(state.stage);
      showToast('현재 스테이지를 처음부터 다시 시작합니다.');
    });

    // 스테이지 클리어 모달
    el.modalGoCafeBtn.addEventListener('click', () => {
      el.clearModal.classList.add('hidden');
      visitingFriend = null;
      boardState = null;
      switchTab('cafe');
    });
    el.modalNextStageBtn.addEventListener('click', () => {
      el.clearModal.classList.add('hidden');
      startStage(state.stage);
    });

    window.addEventListener('resize', () => {
      if (activeTab === 'puzzle') fitBoardSizing();
    });
    window.addEventListener('hashchange', tryLoadVisitFromHash);
  }

  // ==================== 초기화 ====================
  function init() {
    bindEvents();
    tickTipJar();
    updateHud();
    renderCafeView();
    tryLoadVisitFromHash();

    setInterval(tickTipJar, 6000);
    setInterval(rotateGuestBubble, 5200);
    setTimeout(rotateGuestBubble, 1500);
  }

  init();
})();
