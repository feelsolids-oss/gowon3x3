// ============================================================================
// js/main.js — 앱 초기화, 탭 전환, 모달 UI, 가이드 퀘스트, 날아가는 재화 연결
// ============================================================================

(function () {
  'use strict';

  const CBConfig = window.CBConfig;
  const {
    GAME_CONFIG,
    BUILDING_STAGES,
    DECK_ZONES,
    FURNITURE_CATALOG,
    FURNITURE_MAP,
    WEEKLY_GACHA_POOL,
    SPECIAL_ITEMS_LIST,
    ALL_FURNITURE_MAP,
    JINAN_REGIONS,
    PROFILE_REGIONS,
    getWeeklyPickupInfo,
    MENU_CATALOG,
    INTERIOR_EQUIPMENTS,
    FLOOR2_EQUIPMENTS,
    SECOND_FLOOR_ITEMS,
    TERRACE_FLOOR_THEMES,
    TERRACE_RAILING_THEMES,
    TERRACE_DECORS,
    FRANCHISE_TIERS,
    FRANCHISE_SLOT_DEFS,
    FRANCHISE_THEMES,
    FRANCHISE_BRANCHES,
    FRANCHISE_BRANCH_MAP,
    getFranchiseUpgradeCost,
    getFranchiseSlotCost,
    getSignatureResearchCost,
    MASTER_ACHIEVEMENTS,
    getHonorDonationCost,
    QUEST_LIST,
    formatKoreanGold,
    getBulkBeanCost,
    getStageSpec
  } = window.CBConfig;

  const AudioFX = window.CBAudio;
  const State = window.CBState;
  const Account = window.CBAccount;
  const Ranking = window.CBRanking;
  const Puzzle = window.CBPuzzle;
  const Cafe = window.CBCafe;
  const Interior = window.CBInterior;
  const Landmarks = window.CBLandmarks;
  const FranchiseView = window.CBFranchiseView;
  const Lounge = window.CBLounge;
  const Events = window.CBEventManager;
  const SeasonTheme = window.CBSeasonTheme;

  const $ = (id) => document.getElementById(id);

  // 현장 미니 이벤트 모듈(js/events.js)에 main.js UI 헬퍼 주입 (함수 선언 호이스팅으로 안전)
  Events.init({
    showToast,
    flyRewards,
    syncHud,
    formatBoostMmSs,
    launchGoldenConfetti,
    openModal,
    closeModal,
    switchTab,
    getCafe: () => Cafe
  });

  let activeTab = 'cafe';
  let cafeSpaceTab = 'deck'; // 'deck' | 'interior' | 'franchise'
  let selectedFranchiseId = 'maryeong';
  let menuModalTab = 'roast'; // 'roast' | 'signature'
  let furnitureModalTab = 'shop'; // 'shop' | 'special'
  let furnitureShopFilter = 'all'; // 'all' | 'seating' | 'zone' | 'landscape' | 'signature'
  let gachaModalTab = 'pull'; // 'pull' | 'stamp'
  let rankingModalTab = 'indiv'; // 'indiv' | 'monthly'
  let monthlySubTab = 'board'; // 'board' | 'log'
  let rankingSeasonView = 'current'; // 'current' | 'prev'
  let accountModalTab = 'register'; // 'register' | 'login'
  let pendingCloudLogin = null;
  let cachedRankingData = null;
  let deferredInstallPrompt = null;
  let gachaSpinning = false;
  let confettiRaf = null;
  let inTitleScreen = true;
  let enteringGame = false;
  let titleArtRaf = null;
  let activeConfirmState = null;
  let currentVisitedCafe = null;
  let heartsTooltipTimer = null;
  let neighborStructTooltipTimer = null;
  let activeOfflineReceiptPreview = null;
  let lastUnlockState = null;
  let earlyModalDoneCb = null;
  let tutorialRuntimeStep = 0; // 0: 비활성, 1: Step1 소개, 2: Step2 규칙, 3: Step3 첫 매칭 코칭, 35: 첫 클리어 후 매장 복귀 대기, 4: Step4 매장 성장 연결
  let guideSlideIdx = 0;
  let guidePausedPuzzle = false;
  const UI_SOCIAL_COLLAPSED_KEY = 'coffeebrew_ui_social_collapsed_v1';
  let socialChipsCollapsed = (() => {
    try {
      return localStorage.getItem(UI_SOCIAL_COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  })();

  function isPuzzleInProgress() {
    return (
      activeTab === 'puzzle' &&
      !inTitleScreen &&
      Boolean(Puzzle && Puzzle.board && Puzzle.board.remainingTiles > 0)
    );
  }

  function closeConfirmModal(runCancel = false) {
    const cur = activeConfirmState;
    activeConfirmState = null;
    const el = $('appConfirmModal');
    if (el) el.classList.add('hidden');
    syncCanvasPowerState();
    if (cur && cur.resumePuzzleOnCancel && runCancel && activeTab === 'puzzle' && Puzzle && Puzzle.board && Puzzle.board.remainingTiles > 0) {
      Puzzle.setPaused(false);
    }
    if (cur && runCancel && typeof cur.onCancel === 'function') {
      cur.onCancel();
    }
  }

  function openConfirmModal(opts = {}) {
    const modal = $('appConfirmModal');
    if (!modal) {
      if (typeof opts.onConfirm === 'function') opts.onConfirm();
      return;
    }
    const wasRunningPuzzle = Boolean(
      opts.pausePuzzle && Puzzle && Puzzle.board && !Puzzle.paused && Puzzle.board.remainingTiles > 0
    );
    if (wasRunningPuzzle) {
      Puzzle.setPaused(true);
    }

    activeConfirmState = {
      onConfirm: opts.onConfirm || null,
      onCancel: opts.onCancel || null,
      resumePuzzleOnCancel: wasRunningPuzzle
    };

    if ($('appConfirmIcon')) $('appConfirmIcon').textContent = opts.icon || '⚠️';
    if ($('appConfirmTitle')) $('appConfirmTitle').textContent = opts.title || '정말 종료하시겠어요?';
    if ($('appConfirmDesc')) {
      $('appConfirmDesc').textContent = opts.message || '진행 중인 내용은 저장되지 않을 수 있습니다.';
    }
    if ($('appConfirmCancelBtn')) $('appConfirmCancelBtn').textContent = opts.cancelText || '취소';
    if ($('appConfirmOkBtn')) {
      $('appConfirmOkBtn').textContent = opts.okText || '확인';
      $('appConfirmOkBtn').classList.toggle('is-danger', Boolean(opts.danger));
    }

    modal.classList.remove('hidden');
    syncCanvasPowerState();
  }

  // ==================== HUD 높이 CSS 변수 동기화 & 토스트 (최대 2개 · 2.4초 · 조작부 겹침 방어) ====================
  const TOAST_MAX_VISIBLE = 2;
  const TOAST_DURATION_MS = 2400;
  const TOAST_FADE_MS = 220;
  const TOAST_GUARD_SELECTORS = [
    '.cafe-action-grid',
    '.cafe-bottom-controls',
    '.bottom-nav',
    '#puzzleBackCafeBtn',
    '.mode-toggle',
    '#stageSelect'
  ];

  function syncHudHeightVar() {
    const hud = document.querySelector('.top-hud');
    if (hud && hud.offsetHeight > 0) {
      document.documentElement.style.setProperty('--hud-h', `${hud.offsetHeight}px`);
    }
  }

  function rectsIntersect(a, b) {
    return (
      a.width > 0 &&
      a.height > 0 &&
      b.width > 0 &&
      b.height > 0 &&
      a.left < b.right &&
      a.right > b.left &&
      a.top < b.bottom &&
      a.bottom > b.top
    );
  }

  function enforceToastSafePosition(stack) {
    if (!stack) return;
    stack.classList.remove('is-toast-fallback-top');
    const sr = stack.getBoundingClientRect();
    if (sr.width <= 0 || sr.height <= 0) return;

    for (let i = 0; i < TOAST_GUARD_SELECTORS.length; i++) {
      const el = document.querySelector(TOAST_GUARD_SELECTORS[i]);
      if (!el || el.closest('.hidden')) continue;
      const cs = window.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const er = el.getBoundingClientRect();
      if (rectsIntersect(sr, er)) {
        stack.classList.add('is-toast-fallback-top');
        return;
      }
    }
  }

  function removeToastNode(node) {
    if (!node) return;
    if (node._fadeTimer) clearTimeout(node._fadeTimer);
    if (node._removeTimer) clearTimeout(node._removeTimer);
    node._fadeTimer = null;
    node._removeTimer = null;
    if (node.parentNode) node.remove();
  }

  function showToast(msg) {
    const stack = $('toastStack');
    if (!stack) return;

    if (!document.body.classList.contains('is-puzzle-mode')) {
      syncHudHeightVar();
    }

    // 동시 표시 최대 2개 유지: 3번째가 오면 가장 오래된 토스트 즉시 제거
    while (stack.children.length >= TOAST_MAX_VISIBLE) {
      removeToastNode(stack.firstElementChild);
    }

    const node = document.createElement('div');
    node.className = 'toast';
    node.textContent = msg;
    node.style.opacity = '1';
    stack.appendChild(node);

    // 토스트 생성 직후 1회 교차 검사(겹치면 화면 최상단 safe-area+4px로 강제 이동)
    enforceToastSafePosition(stack);

    node._fadeTimer = setTimeout(() => {
      node.style.transition = `opacity ${TOAST_FADE_MS}ms ease`;
      node.style.opacity = '0';
    }, Math.max(0, TOAST_DURATION_MS - TOAST_FADE_MS));

    node._removeTimer = setTimeout(() => {
      removeToastNode(node);
    }, TOAST_DURATION_MS);
  }

  function popChip(el) {
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
    setTimeout(() => el.classList.remove('pop'), 200);
  }

  function flyRewards(beans, gold) {
    const layer = $('flyLayer');
    const sx = window.innerWidth / 2;
    const sy = window.innerHeight * 0.5;

    const send = (emoji, targetEl, count, delay) => {
      const r = targetEl ? targetEl.getBoundingClientRect() : { width: 0, height: 0, left: 0, top: 0 };
      const isVisibleTarget = r.width > 0 && r.height > 0;
      const ex = isVisibleTarget ? r.left + r.width / 2 : window.innerWidth / 2;
      const ey = isVisibleTarget ? r.top + r.height / 2 : 24;
      for (let i = 0; i < count; i++) {
        const tok = document.createElement('div');
        tok.className = 'fly-tok';
        tok.textContent = emoji;
        const jx = (Math.random() - 0.5) * 80;
        const jy = (Math.random() - 0.5) * 50;
        tok.style.left = `${sx + jx}px`;
        tok.style.top = `${sy + jy}px`;
        layer.appendChild(tok);
        const anim = tok.animate(
          [
            { transform: 'translate(-50%,-50%) scale(0.75)', opacity: 0.9 },
            { transform: `translate(${(ex - sx) * 0.5}px, ${(ey - sy) * 0.35 - 36}px) scale(1.2)`, opacity: 1, offset: 0.45 },
            { transform: `translate(${ex - (sx + jx)}px, ${ey - (sy + jy)}px) scale(0.5)`, opacity: 0.2 }
          ],
          { duration: 680 + i * 50, delay: delay + i * 40, easing: 'cubic-bezier(0.22,0.85,0.36,1)', fill: 'forwards' }
        );
        anim.onfinish = () => {
          tok.remove();
          if (i === count - 1 && isVisibleTarget) popChip(targetEl);
        };
      }
    };

    if (beans > 0) send('🫘', $('chipBeans'), 5, 0);
    if (gold > 0) send('🪙', $('chipGold'), 6, 100);
  }

  // ==================== HUD & 가이드 퀘스트 & 커피부릉 상태 ====================
  function canAffordNextBuilding() {
    const st = State.get();
    const next = BUILDING_STAGES[st.buildingStage + 1];
    return Boolean(next && st.beans >= next.beanCost && st.gold >= next.goldCost);
  }

  let pendingCafeLevelUpInfo = null;

  function showCafeLevelUpModal(info) {
    if (!info || !info.leveledUp) return;
    pendingCafeLevelUpInfo = info;
    if (AudioFX && AudioFX.build) AudioFX.build();
    if (info.jumped) {
      showToast(`🎉 Lv.${info.newLevel}까지 한 번에 상승!`);
    }
    if ($('cafeLvUpBadge')) $('cafeLvUpBadge').textContent = `🎉 Lv.${info.newLevel}`;
    if ($('cafeLvUpTitle')) $('cafeLvUpTitle').textContent = info.cafeLevel.title;
    if ($('cafeLvUpNext')) {
      $('cafeLvUpNext').textContent = info.nextCafeLevel
        ? `다음 목표: Lv.${info.nextCafeLevel.level} (vibe ${info.interiorScore.toLocaleString()} / ${info.nextCafeLevel.minScore.toLocaleString()})`
        : '🏆 진안고원 최고 레벨 달성!';
    }

    const rewardsCfg = window.CBConfig && window.CBConfig.CAFE_LEVEL_REWARDS ? window.CBConfig.CAFE_LEVEL_REWARDS : {};
    const unclaimed = Array.isArray(info.unclaimedLevels) ? info.unclaimedLevels : [];
    const rwBox = $('cafeLvUpRewardBox');
    const rwTxt = $('cafeLvUpRewardText');
    const claimBtn = $('cafeLvUpClaimBtn');
    if (rwBox && rwTxt && claimBtn) {
      if (unclaimed.length > 0) {
        const labels = unclaimed.map((lv) => (rewardsCfg[lv] ? `Lv.${lv}: ${rewardsCfg[lv].label}` : '')).filter(Boolean);
        rwTxt.textContent = labels.join(' · ');
        claimBtn.disabled = false;
        claimBtn.textContent = '🎁 보상 받기';
        rwBox.classList.remove('hidden');
      } else {
        rwBox.classList.add('hidden');
      }
    }
    openModal('cafeLevelUpModal');
  }

  function syncHud() {
    const st = State.get();
    const m = State.getMetrics();
    const stageNum = Puzzle.board ? Puzzle.board.stageNum : st.currentStage;
    const spec = getStageSpec(stageNum);

    const kingSuffix = st.claimedCafeLevelRewards && st.claimedCafeLevelRewards[15] ? ' · 👑커피왕' : '';
    $('hudCafeSubtitle').textContent = `${m.cafeLevel.title}${kingSuffix} · 진안군`;
    $('hudStageTxt').textContent = spec.isEndless ? `Stage ${stageNum} · 무한` : `Stage ${stageNum}`;
    $('hudMultTxt').textContent = `${spec.rewardMultiplier}x`;
    $('hudStageChip').classList.toggle('is-endless', spec.isEndless);

    $('hudBeans').textContent = Math.floor(st.beans).toLocaleString();
    $('hudGold').textContent = `${Math.floor(st.gold).toLocaleString()}G`;
    $('hudScore').textContent = m.interiorScore.toLocaleString();
    $('hudLvShort').textContent = `Lv.${m.cafeLevel.level}`;
    const vibePill = $('hudScore') && ($('hudScore').closest('.res-chip, .res-pill, .res-col') || $('hudScore').parentElement);
    if (vibePill) {
      vibePill.title = m.nextCafeLevel
        ? `다음 Lv.${m.nextCafeLevel.level}까지 vibe ${m.interiorScore.toLocaleString()} / ${m.nextCafeLevel.minScore.toLocaleString()}`
        : '최고 레벨';
    }
    $('muteBtn').textContent = st.muted ? '🔇' : '🔊';
    syncHudAvatarBadge();

    // 매장정보 모달 카페 레벨 & 진행바 동기화
    if ($('cafeInfoLevelTitle')) {
      const cleanName = m.cafeLevel.title.replace(/^Lv\.\d+\s*/, '');
      $('cafeInfoLevelTitle').textContent = `카페 레벨 Lv.${m.cafeLevel.level} · ${cleanName}`;
    }
    if ($('cafeInfoLevelProgressText') && $('cafeInfoLevelBarFill')) {
      if (m.nextCafeLevel) {
        const curMin = m.cafeLevel.minScore || 0;
        const nextMin = m.nextCafeLevel.minScore || curMin + 1;
        const pct = Math.max(4, Math.min(100, Math.round(((m.interiorScore - curMin) / Math.max(1, nextMin - curMin)) * 100)));
        $('cafeInfoLevelProgressText').textContent = `vibe ${m.interiorScore.toLocaleString()} / ${nextMin.toLocaleString()}`;
        $('cafeInfoLevelBarFill').style.width = `${pct}%`;
      } else {
        $('cafeInfoLevelProgressText').textContent = `최고 레벨 (vibe ${m.interiorScore.toLocaleString()})`;
        $('cafeInfoLevelBarFill').style.width = '100%';
      }
    }

    if (!inTitleScreen && State.checkCafeLevelUp) {
      const lvInfo = State.checkCafeLevelUp();
      if (lvInfo && lvInfo.leveledUp) {
        showCafeLevelUpModal(lvInfo);
      }
    }

    // 매장 상태 데이터 (📊 매장정보 팝업 내부 스펙 & 알림 점 동기화)
    const deckSpec = State.getDeckSpec();
    const nextDeck = State.getNextDeckSpec();
    if ($('buildingStageShort')) $('buildingStageShort').textContent = m.bStage.shortName;
    if ($('deckSizeText')) $('deckSizeText').textContent = `${deckSpec.gridSize}×${deckSpec.gridSize}`;
    if ($('cafeSeatsText')) $('cafeSeatsText').textContent = `${m.maxGuests}명`;
    if ($('cafeTipText')) $('cafeTipText').textContent = `${Math.round(m.tipChance * 100)}%`;
    if ($('cafeHeartsText')) $('cafeHeartsText').textContent = st.hearts.toLocaleString();
    const ds = m.deckSynergy || (State.getDeckSynergyStatus ? State.getDeckSynergyStatus() : null);
    if (ds && $('deckSynergyText') && $('deckSynergyBtn')) {
      const hasAnyBonus = ds.activeSetCount > 0 || Boolean(ds.diversityTier);
      $('deckSynergyText').textContent =
        ds.vibeBonus > 0 ? `세트 ${ds.activeSetCount}/${ds.totalSets} (+${ds.vibeBonus}✨)` : `세트 ${ds.activeSetCount}/${ds.totalSets}`;
      $('deckSynergyBtn').classList.toggle('is-active', hasAnyBonus);
      $('deckSynergyBtn').classList.toggle('has-warn', ds.diminishedItems.length > 0 && !hasAnyBonus);
    }
    const rb = m.regularBuffs || (State.getRegularGuestBuffs ? State.getRegularGuestBuffs() : null);
    if (rb && $('regularsCountText') && $('openRegularsModalBtn')) {
      $('regularsCountText').textContent = `단골 ${rb.discoveredCount}/${rb.totalCount}`;
      $('openRegularsModalBtn').classList.toggle('is-active', rb.maxStarCount > 0);
    }
    syncOfflineReceiptButton();
    syncCafeInfoButtonAlert(ds, rb);
    Events.syncUrgentOrderUI();
    syncEarlyLobbyUI();
    syncAttendanceBanner();
    syncJinanEncyclopediaBanner();
    // 메뉴 모달이 열려 있을 때 실시간 재고 차감을 즉시 반영
    const menuModalEl = $('menuModal');
    if (menuModalEl && !menuModalEl.classList.contains('hidden')) {
      const menusNow = (State.get() && State.get().menus) || {};
      menuModalEl.querySelectorAll('[data-menu-stock]').forEach((tag) => {
        const mid = tag.getAttribute('data-menu-stock');
        if (mid && menusNow[mid]) {
          tag.textContent = `재고 ${(Number(menusNow[mid].stock) || 0).toLocaleString()}잔`;
        }
      });
    }
    applyProgressiveDisclosure(!inTitleScreen);

    // 건축 가능 & 땅 확장 가능 & 일일 미션(+가이드 목표) 수령 가능 & 명예 전당 수령 가능 배지 + 황금 플래그십 오라
    const buildReady = canAffordNextBuilding();
    const expandReady = Boolean(nextDeck && st.gold >= nextDeck.cost);
    const activeQuest = State.getActiveQuest();
    const questReady = Boolean(activeQuest && activeQuest.completed);
    const dailyReady = State.hasClaimableDailyMission() || questReady;
    const ms = m.masterStatus || (State.getMasterStatus ? State.getMasterStatus() : null);

    $('buildReadyBadge').classList.toggle('hidden', !buildReady);
    if ($('expandReadyBadge')) $('expandReadyBadge').classList.toggle('hidden', !expandReady);
    if ($('dailyMissionDot')) $('dailyMissionDot').classList.toggle('hidden', !dailyReady);
    if ($('hallReadyDot') && ms) $('hallReadyDot').classList.toggle('hidden', !ms.hasClaimable);
    if ($('navBuildDot')) $('navBuildDot').classList.toggle('hidden', !(buildReady || expandReady));
    if ($('puzzleBackUpDot')) $('puzzleBackUpDot').classList.toggle('hidden', !(buildReady || expandReady));
    if ($('navStagePill')) {
      $('navStagePill').textContent = spec.isEndless ? `Stage ${stageNum} · 무한` : `Stage ${stageNum}`;
    }

    const titleBadge = $('hudTitleBadge');
    if (titleBadge && ms) {
      if (ms.highestTitle) {
        titleBadge.textContent = ms.highestTitle.label;
        titleBadge.className = `hud-title-badge ${ms.highestTitle.cls}`;
      } else {
        titleBadge.className = 'hud-title-badge hidden';
      }
    }
    if (ms) {
      document.body.classList.toggle('has-golden-aura', Boolean(ms.isGoldenAuraActive));
    }

    syncQuestBar();
    Events.syncTruckBar();
    Events.syncRoastMiniUI();
    syncCafeSpaceTabs();
  }

  let seenRegularDiscoveredCount = null;
  let seenActiveSetCount = null;

  function syncCafeInfoButtonAlert(dsArg, rbArg) {
    const infoBtn = $('openCafeInfoBtn');
    const infoDot = $('cafeInfoDot');
    if (!infoBtn || !infoDot) return;

    const ds = dsArg || (State.getDeckSynergyStatus ? State.getDeckSynergyStatus() : null);
    const rb = rbArg || (State.getRegularGuestBuffs ? State.getRegularGuestBuffs() : null);
    const curSetCnt = ds ? Number(ds.activeSetCount) || 0 : 0;
    const curRegCnt = rb ? Number(rb.discoveredCount) || 0 : 0;

    if (seenActiveSetCount === null) seenActiveSetCount = curSetCnt;
    if (seenRegularDiscoveredCount === null) seenRegularDiscoveredCount = curRegCnt;

    const hasNewSetOrReg = curSetCnt > seenActiveSetCount || curRegCnt > seenRegularDiscoveredCount;
    const recReady = Boolean(
      State.getOfflineElapsedInfo && State.getOfflineElapsedInfo(Date.now()).eligible
    );
    const showAlert = Boolean(recReady || hasNewSetOrReg);

    infoDot.classList.toggle('hidden', !showAlert);
    infoBtn.classList.toggle('is-alert', showAlert);
  }

  function acknowledgeCafeInfoAlerts() {
    const ds = State.getDeckSynergyStatus ? State.getDeckSynergyStatus() : null;
    const rb = State.getRegularGuestBuffs ? State.getRegularGuestBuffs() : null;
    if (ds) seenActiveSetCount = Number(ds.activeSetCount) || 0;
    if (rb) seenRegularDiscoveredCount = Number(rb.discoveredCount) || 0;
    syncCafeInfoButtonAlert(ds, rb);
  }

  function syncQuestBar() {
    const q = State.getActiveQuest();
    const st = State.get();
    const totalQuests = Array.isArray(QUEST_LIST) ? QUEST_LIST.length : 0;
    const claimedCnt = st && st.claimedQuests ? Object.keys(st.claimedQuests).filter((k) => st.claimedQuests[k]).length : 0;

    const box = $('guideQuestModalBox');
    const stepEl = $('questProgressStep');
    const titleEl = $('questTitle');
    const hintEl = $('questHintText');
    const rewardEl = $('questRewardText');
    const claimBtn = $('claimGuideQuestBtn');

    if (!q) {
      if (box) {
        box.classList.remove('is-ready');
        box.classList.add('is-all-done');
      }
      if (stepEl) stepEl.textContent = totalQuests > 0 ? `완료 (${totalQuests}/${totalQuests})` : '올클리어';
      if (titleEl) titleEl.textContent = '🎉 모든 가이드 목표 달성 완료!';
      if (hintEl) hintEl.textContent = '초보 바리스타 가이드를 모두 마스터하셨어요! 무한 모드와 11개 읍·면 랭킹전에 도전해 보세요.';
      if (rewardEl) rewardEl.textContent = '✨ 가이드 보상 전체 수령 완료';
      if (claimBtn) {
        claimBtn.disabled = true;
        claimBtn.textContent = '✅ 달성 완료';
      }
      return;
    }

    if (box) {
      box.classList.toggle('is-ready', Boolean(q.completed));
      box.classList.remove('is-all-done');
    }
    if (stepEl) {
      stepEl.textContent = totalQuests > 0 ? `단계 ${Math.min(totalQuests, claimedCnt + 1)} / ${totalQuests}` : '진행 중';
    }
    if (titleEl) titleEl.textContent = q.title;
    if (hintEl) hintEl.textContent = `💡 ${q.hint}`;
    if (rewardEl) rewardEl.textContent = `보상: 🫘 +${q.rewardBeans} · 🪙 +${q.rewardGold.toLocaleString()}G`;
    if (claimBtn) {
      claimBtn.disabled = false;
      claimBtn.classList.toggle('alt', !q.completed);
      claimBtn.textContent = q.completed ? '🎁 목표 보상 받기!' : '💡 진행 방법 안내';
    }
  }

  function handleGuideQuestAction() {
    const q = State.getActiveQuest();
    if (!q) return;
    if (q.completed) {
      const st = State.get();
      st.claimedQuests[q.id] = true;
      st.beans += q.rewardBeans;
      st.gold += q.rewardGold;
      State.save({ immediate: true });
      AudioFX.coin();
      flyRewards(q.rewardBeans, q.rewardGold);
      showToast(`🎁 가이드 목표 보상! 🫘 +${q.rewardBeans} · 🪙 +${q.rewardGold.toLocaleString()}G`);
      syncHud();
      renderDailyMissionModal();
      if (Account) Account.scheduleAutoSave();
    } else {
      AudioFX.click();
      showToast(`💡 ${q.hint}`);
    }
  }

  function formatBoostMmSs(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function triggerUnlockPop(el) {
    if (!el) return;
    el.classList.remove('unlock-pop');
    void el.offsetWidth;
    el.classList.add('unlock-pop');
    setTimeout(() => el.classList.remove('unlock-pop'), 980);
  }

  // ==================== 🌱 전 세대 맞춤형 초반(Stage 1~5) 단계적 로비 오픈 ====================
  // Stage 5 클리어 전까지는 [사천성 게임 시작]과 [내 아바타]만 노출 → Stage 5 클리어 시 닉네임·소속 읍면 설정과 함께 전체 메뉴 오픈
  function isEarlyLobbyLockedNow() {
    return Boolean(State && typeof State.isEarlyLobbyLocked === 'function' && State.isEarlyLobbyLocked());
  }

  function syncEarlyLobbyUI() {
    document.body.classList.toggle('is-early-lobby', isEarlyLobbyLockedNow());
  }

  function celebrateLobbyUnlock() {
    if (State.unlockLobby) State.unlockLobby();
    syncEarlyLobbyUI();
    if (State.getUnlockState) lastUnlockState = State.getUnlockState();
    syncHud();
    ['cafeActionGrid', 'highlandLoungeBar', 'openMonthlyEventBtn', 'cafeSpaceTabs'].forEach((id) => triggerUnlockPop($(id)));
    if (AudioFX.gachaSsrFanfare) AudioFX.gachaSsrFanfare();
    else AudioFX.coin();
    launchGoldenConfetti();
    showToast('🎉 전체 메뉴가 열렸어요! 건축·메뉴·뽑기·랭킹까지 마음껏 즐겨보세요!');
    if (Account) Account.scheduleAutoSave();
  }

  function openEarlyGiftModal(onDone) {
    const res = State.claimEarlyGift ? State.claimEarlyGift() : { ok: false };
    if (!res || !res.ok) {
      if (typeof onDone === 'function') onDone();
      return;
    }
    const AvCfg = window.CBAvatarConfig;
    const AvR = window.CBAvatarRenderer;
    const avEl = $('earlyGiftAvatar');
    if (avEl && AvR && AvCfg && typeof AvR.renderAvatarHtml === 'function') {
      avEl.innerHTML = AvR.renderAvatarHtml(AvCfg.getEquippedConfig(), { mode: 'stage', size: 150 });
    }
    const itemsEl = $('earlyGiftItems');
    if (itemsEl && AvCfg) {
      itemsEl.innerHTML = [res.gift.hairId, res.gift.petId]
        .map((pid) => AvCfg.getPartById(pid))
        .filter(Boolean)
        .map((part) => {
          const img = part.imgSrc
            ? `<img src="${escapeHtml(part.imgSrc)}" alt="" loading="lazy" decoding="async" />`
            : '<span aria-hidden="true">🎁</span>';
          return `<div class="early-gift-item">${img}<strong>${escapeHtml(part.name)}</strong></div>`;
        })
        .join('');
    }
    earlyModalDoneCb = typeof onDone === 'function' ? onDone : null;
    if (AudioFX.gachaSrPop) AudioFX.gachaSrPop();
    else AudioFX.coin();
    launchGoldenConfetti();
    openModal('earlyGiftModal');
    syncHud();
    if (Account) Account.scheduleAutoSave();
  }

  function openEarlyUnlockModal(onDone) {
    earlyModalDoneCb = typeof onDone === 'function' ? onDone : null;
    const prof = State.get().profile || {};
    if ($('earlyNickInput')) $('earlyNickInput').value = String(prof.nickname || '').slice(0, 12);
    fillTownSelect($('earlyRegionSelect'), (prof.town || prof.region) || '진안읍');
    openModal('earlyUnlockModal');
    setTimeout(() => {
      const inp = $('earlyNickInput');
      if (inp) inp.focus();
    }, 120);
  }

  function maybePromptEarlyUnlock() {
    if (inTitleScreen) return false;
    if (!State.needsEarlyUnlockPrompt || !State.needsEarlyUnlockPrompt()) return false;
    if (document.querySelector('.modal-backdrop:not(.hidden)')) return false;
    openEarlyUnlockModal(null);
    return true;
  }

  function bindEarlyPopups() {
    if ($('earlyGiftOkBtn')) {
      $('earlyGiftOkBtn').addEventListener('click', () => {
        AudioFX.click();
        closeModal('earlyGiftModal');
        const cb = earlyModalDoneCb;
        earlyModalDoneCb = null;
        if (cb) cb();
      });
    }
    if ($('earlyUnlockForm')) {
      $('earlyUnlockForm').addEventListener('submit', (ev) => {
        ev.preventDefault();
        const nick = $('earlyNickInput') ? $('earlyNickInput').value.trim() : '';
        const region = $('earlyRegionSelect') ? $('earlyRegionSelect').value : '진안읍';
        const res = State.updateProfile(nick, region);
        if (!res || !res.ok) {
          AudioFX.wrong();
          showToast((res && res.reason) || '이름을 1~12자로 입력해 주세요!');
          return;
        }
        closeModal('earlyUnlockModal');
        celebrateLobbyUnlock();
        const cb = earlyModalDoneCb;
        earlyModalDoneCb = null;
        if (cb) cb();
      });
    }
  }

  function applyProgressiveDisclosure(announce = false) {
    if (!State || typeof State.getUnlockState !== 'function') return;
    const u = State.getUnlockState();
    const prev = lastUnlockState;

    const toggleEl = (id, show) => {
      const el = $(id);
      if (el) el.classList.toggle('hidden', !show);
      return el;
    };

    // 1) 데크 상태 바 (핵심 지표 + 컬렉션·소셜 요약 칩)
    const seatsEl = toggleEl('statusTagSeats', u.deckBasicStats);
    const tipEl = toggleEl('statusTagTip', u.deckBasicStats);
    const heartsEl = toggleEl('cafeHeartsBtn', u.heartsChip);
    const synEl = toggleEl('deckSynergyBtn', u.synergyChip);
    const regEl = toggleEl('openRegularsModalBtn', u.regularsChip);
    const recEl = toggleEl('openOfflineReceiptBtn', u.receiptChip);

    const toggleChipsBtn = $('toggleSocialChipsBtn');
    const toggleChipsTxt = $('toggleSocialChipsTxt');
    const socialRow = $('deckSocialChipsRow');
    const socialDot = $('socialChipsDot');
    if (toggleChipsBtn) toggleChipsBtn.classList.toggle('hidden', !u.hasAnySocialChips);
    if (socialRow) {
      socialRow.classList.toggle('hidden', !u.hasAnySocialChips);
      socialRow.classList.toggle('is-collapsed', Boolean(u.hasAnySocialChips && socialChipsCollapsed));
    }
    if (toggleChipsBtn && toggleChipsTxt) {
      toggleChipsBtn.setAttribute('aria-expanded', String(!socialChipsCollapsed));
      toggleChipsTxt.textContent = socialChipsCollapsed ? '상세 ▾' : '상세 ▴';
    }
    if (socialDot && State.getOfflineElapsedInfo) {
      const recReady = Boolean(u.receiptChip && State.getOfflineElapsedInfo(Date.now()).eligible);
      socialDot.classList.toggle('hidden', !(socialChipsCollapsed && recReady));
    }

    // 2) 공간 전환 탭 (Tier 2+)
    const spaceTabsEl = toggleEl('cafeSpaceTabs', u.spaceTabs);
    if (!u.spaceTabs && cafeSpaceTab !== 'deck') {
      switchCafeSpaceTab('deck');
    }

    // 3) 하단 경영 버튼 6종 점진 해금 & 그리드 자동 균형
    const menuBtn = toggleEl('openMenuModalBtn', u.menu);
    const expandBtn = toggleEl('openExpandModalBtn', u.expand);
    const rankingBtn = toggleEl('openRankingModalBtn', u.ranking);
    const gachaBtn = toggleEl('openGachaModalBtn', u.gacha);
    const furnBtn = $('openFurnitureModalBtn');
    if (furnBtn) {
      furnBtn.classList.toggle('is-guided-highlight', Boolean(u.firstFurnGuide));
    }

    const actionGrid = $('cafeActionGrid');
    if (actionGrid) {
      const visibleCount = 2 + (u.menu ? 1 : 0) + (u.expand ? 1 : 0) + (u.ranking ? 1 : 0) + (u.gacha ? 1 : 0);
      actionGrid.classList.toggle('is-cols-2', visibleCount <= 2);
    }

    // 4) 새로 해금된 요소가 있을 때 부드러운 unlock-pop 애니메이션 + 짧은 축하 토스트!
    if (announce && prev && !inTitleScreen) {
      const newlyRevealed = [];
      if (!prev.menu && u.menu) newlyRevealed.push(menuBtn);
      if (!prev.expand && u.expand) newlyRevealed.push(expandBtn);
      if (!prev.ranking && u.ranking) newlyRevealed.push(rankingBtn);
      if (!prev.spaceTabs && u.spaceTabs) newlyRevealed.push(spaceTabsEl);
      if (!prev.gacha && u.gacha) newlyRevealed.push(gachaBtn);

      if (newlyRevealed.length > 0) {
        if (socialChipsCollapsed && (!prev.heartsChip && u.heartsChip || !prev.synergyChip && u.synergyChip)) {
          socialChipsCollapsed = false;
          if (socialRow) socialRow.classList.remove('is-collapsed');
          if (toggleChipsTxt) toggleChipsTxt.textContent = '상세 ▴';
        }
        newlyRevealed.forEach(triggerUnlockPop);
        if (u.tier > prev.tier) {
          if (AudioFX && AudioFX.gachaSrPop) AudioFX.gachaSrPop();
          if (u.tier === 1) {
            showToast('🎉 새 기능 해금! [☕ 메뉴]와 매장 좌석·만족도 지표가 열렸어요! 첫 가구도 놓아보세요 🪑');
          } else if (u.tier === 2) {
            showToast('🎉 새 기능 해금! [📐 땅 확장] · [🏆 동네 랭킹] · [♥ 응원] · [🧾 영수증]이 열렸어요!');
          } else if (u.tier >= 3) {
            showToast('🎉 모든 핵심 기능 오픈! [🎰 주간 뽑기] · [✨ 세트] · [👥 단골] · [📞 케이터링]이 열렸어요!');
          }
        }
      }
    }

    lastUnlockState = u;
  }

  function handleDispatchSupplyBoost() {
    const res = State.dispatchSupplyBoost();
    if (!res.ok) {
      AudioFX.wrong();
      showToast(res.reason);
      if (res.missing === 'beans') {
        showToast('💡 사천성 퍼즐에서 원두를 모으면 전 지점 로열티 +50%(1.5x) 보급 버프를 보낼 수 있어요!');
      }
      return;
    }
    AudioFX.gachaSsrFanfare();
    launchGoldenConfetti();
    flyRewards(0, res.instantGold);
    showToast(`📦 커피부릉이 ${res.openTotalCount}개 지점에 원두 보급 완료! 즉시 +${res.instantGold.toLocaleString()}G · 30분간 로열티 +50%(1.5x)!`);
    syncHud();
    Events.syncTruckBar();
    if (cafeSpaceTab === 'franchise') renderFranchisePanel(true);
    if (Account) Account.scheduleAutoSave();
  }

  // ==================== Phase 1·2·3: [외부 데크] <-> [내부 바 (1층/2층)] <-> [11개 읍·면 지점] 공간 전환 ====================
  let interiorFloorTab = 1;
  let interior2FSubTab = 'equip'; // 'equip' | 'decor'
  let lastInteriorRenderKey = '';
  let lastFranchiseRenderKey = '';

  function getInteriorRenderKey() {
    const st = State.get();
    const ib = State.getInteriorBuffs();
    const sf = State.getSecondFloorBuffs
      ? State.getSecondFloorBuffs()
      : { levels: {}, showNewBadge: false, activeFloor: 'wood_basic', activeRailing: 'iron_basic', themeOwnedCount: 2, decorOwnedCount: 0, decorPlacedCount: 0 };
    const flags1F = INTERIOR_EQUIPMENTS.map((eq) => {
      const lv = ib.levels[eq.id] || 0;
      const next = lv < 5 ? eq.levels[lv] : null;
      const gOk = next ? (st.gold >= next.goldCost ? 1 : 0) : 2;
      const bOk = next ? (st.beans >= next.beanCost ? 1 : 0) : 2;
      return `${lv}${gOk}${bOk}`;
    }).join('-');
    const eq2List = FLOOR2_EQUIPMENTS || SECOND_FLOOR_ITEMS || [];
    const flags2F = eq2List.map((it) => {
      const lv = (sf.levels && sf.levels[it.id]) || 0;
      const next = lv < 5 ? it.levels[lv] : null;
      const gOk = next ? (st.gold >= (next.goldCost || 0) ? 1 : 0) : 2;
      const bOk = next ? (st.beans >= (next.beanCost || 0) ? 1 : 0) : 2;
      return `${lv}${gOk}${bOk}`;
    }).join('-');
    const themeKey = `${sf.activeFloor}|${sf.activeRailing}|${sf.themeOwnedCount}|${sf.decorOwnedCount}|${sf.decorPlacedCount}|${Math.floor(st.gold / 10000)}`;
    return `${st.buildingStage}|F${interiorFloorTab}|M${interior2FSubTab}|${sf.showNewBadge ? 1 : 0}|${flags1F}|${flags2F}|${themeKey}`;
  }

  function switchInteriorFloor(floorNum) {
    const st = State.get();
    if (st.buildingStage < 2) {
      AudioFX.wrong();
      showToast('🏗️ 건축 2단계(옐로우 컨테이너)를 세우면 실내 바 & 2층 루프탑이 열립니다!');
      return;
    }
    AudioFX.click();
    interiorFloorTab = Number(floorNum) === 2 ? 2 : 1;
    if (interiorFloorTab === 2 && State.markSecondFloorSeen) {
      State.markSecondFloorSeen();
    }
    if (Interior && Interior.setFloor) {
      Interior.setFloor(interiorFloorTab);
    }
    lastInteriorRenderKey = '';
    renderInteriorPanel();
    syncCafeSpaceTabs(false);
  }

  function switchInterior2FSubTab(mode) {
    const next = mode === 'decor' ? 'decor' : 'equip';
    AudioFX.click();
    interior2FSubTab = next;
    lastInteriorRenderKey = '';
    renderInteriorPanel();
  }

  function getFranchiseRenderKey() {
    const st = State.get();
    const bs = State.getBranchState(selectedFranchiseId);
    const openFlags = FRANCHISE_BRANCHES.map((b) => State.getBranchState(b.id).tier).join('');
    return `${st.buildingStage}|${selectedFranchiseId}|${openFlags}|${bs.tier}.${bs.terraceLv}.${bs.pickupLv}.${bs.landmarkLv}.${bs.managerLv}.${bs.signatureLv}|${Math.floor(st.gold / 500)}|${Math.floor(st.beans / 10)}`;
  }

  function syncCafeSpaceTabs(forceRender = false) {
    const st = State.get();
    const unlocked = st.buildingStage >= 2;
    const deckBtn = $('spaceTabDeckBtn');
    const intBtn = $('spaceTabInteriorBtn');
    const frBtn = $('spaceTabFranchiseBtn');
    const lockBadge = $('interiorLockBadge');
    const intNewDot = $('interiorNewDot');
    const frLockBadge = $('franchiseLockBadge');
    const sf = State.getSecondFloorBuffs ? State.getSecondFloorBuffs() : null;

    if (lockBadge) lockBadge.classList.toggle('hidden', unlocked);
    if (intNewDot) intNewDot.classList.toggle('hidden', !(unlocked && sf && sf.showNewBadge));
    if (frLockBadge) frLockBadge.classList.toggle('hidden', unlocked);
    if (intBtn) intBtn.classList.toggle('is-locked', !unlocked);
    if (frBtn) frBtn.classList.toggle('is-locked', !unlocked);

    if (!unlocked && cafeSpaceTab !== 'deck') {
      cafeSpaceTab = 'deck';
    }

    const isDeck = cafeSpaceTab === 'deck';
    const isInterior = cafeSpaceTab === 'interior';
    const isFranchise = cafeSpaceTab === 'franchise';

    if (deckBtn) {
      deckBtn.classList.toggle('active', isDeck);
      deckBtn.setAttribute('aria-selected', String(isDeck));
    }
    if (intBtn) {
      intBtn.classList.toggle('active', isInterior);
      intBtn.setAttribute('aria-selected', String(isInterior));
    }
    if (frBtn) {
      frBtn.classList.toggle('active', isFranchise);
      frBtn.setAttribute('aria-selected', String(isFranchise));
    }
    if ($('cafeDeckPanel')) $('cafeDeckPanel').classList.toggle('hidden', !isDeck);
    if ($('cafeInteriorPanel')) $('cafeInteriorPanel').classList.toggle('hidden', !isInterior);
    if ($('cafeFranchisePanel')) $('cafeFranchisePanel').classList.toggle('hidden', !isFranchise);

    if (isInterior && unlocked) {
      const nextKey = getInteriorRenderKey();
      if (forceRender || nextKey !== lastInteriorRenderKey) {
        lastInteriorRenderKey = nextKey;
        renderInteriorPanel();
      }
    } else if (isFranchise && unlocked) {
      const nextKey = getFranchiseRenderKey();
      if (forceRender || nextKey !== lastFranchiseRenderKey) {
        lastFranchiseRenderKey = nextKey;
        renderFranchisePanel();
      } else {
        syncFranchiseVaultLive();
      }
    }
  }

  function switchCafeSpaceTab(space) {
    const st = State.get();
    if (space !== 'deck' && st.buildingStage < 2) {
      AudioFX.wrong();
      showToast('🏗️ 건축 2단계(옐로우 컨테이너)를 세우면 실내 바 & 11개 읍·면 지점이 열립니다!');
      return;
    }
    cafeSpaceTab = space;
    const isDeck = space === 'deck';
    if (!isDeck) {
      Cafe.setDecorateMode(false);
    }
    syncCafeSpaceTabs(true);
    // 선택된 탭 캔버스 1개만 활성화하고 나머지 2개는 requestAnimationFrame 일시정지
    syncCanvasPowerState();
  }

  function syncFranchiseVaultLive() {
    const vaultStatus = State.getRoyaltyVaultStatus
      ? State.getRoyaltyVaultStatus(Date.now())
      : { accrued: State.tickRoyaltyVault(Date.now()), cap: 30000, isFull: false };
    const accrued = vaultStatus.accrued;
    const vaultCap = vaultStatus.cap;
    const isFull = Boolean(vaultStatus.isFull);
    const fm = State.getFranchiseMetrics();
    const sup = State.getSupplyBoostInfo();
    const st = State.get();
    const hourlyRoyalty = fm.effectiveRoyaltyPerHour != null
      ? fm.effectiveRoyaltyPerHour
      : Math.round(fm.effectiveRoyaltyPerMin * 60);

    if ($('franchiseVaultFullDot')) {
      $('franchiseVaultFullDot').classList.toggle('hidden', !isFull);
    }
    if ($('franchiseOpenCountTxt')) {
      $('franchiseOpenCountTxt').textContent = `출점 현황 ${fm.openTotalCount} / ${FRANCHISE_BRANCHES.length}호점`;
    }
    if ($('franchiseRoyaltyRateTxt')) {
      $('franchiseRoyaltyRateTxt').textContent = `${hourlyRoyalty.toLocaleString()}G/시${fm.boostActive ? ' (1.5x!)' : ''}`;
    }
    if ($('franchiseVaultGoldTxt')) {
      $('franchiseVaultGoldTxt').textContent = `🪙 ${accrued.toLocaleString()}G / ${vaultCap.toLocaleString()}G${isFull ? ' (MAX)' : ''}`;
    }
    const fullBadge = $('franchiseVaultFullBadge');
    if (fullBadge) {
      fullBadge.classList.toggle('hidden', !isFull);
    }
    const vaultCard = document.querySelector('.franchise-vault-card');
    if (vaultCard) {
      vaultCard.classList.toggle('is-vault-full', isFull);
    }
    const boostBanner = $('franchiseBoostBanner');
    if (boostBanner) {
      boostBanner.classList.toggle('hidden', !fm.boostActive);
      if (fm.boostActive && $('franchiseBoostTimerTxt')) {
        $('franchiseBoostTimerTxt').textContent = formatBoostMmSs(fm.boostRemainMs);
      }
    }
    const collectBtn = $('collectRoyaltyBtn');
    if (collectBtn) {
      collectBtn.disabled = accrued <= 0;
      collectBtn.classList.toggle('is-vault-full-btn', isFull);
      collectBtn.textContent = isFull
        ? `🏦 정산 필요 (+${accrued.toLocaleString()}G)`
        : accrued > 0
          ? `💰 정산 (+${accrued.toLocaleString()}G)`
          : '💰 정산 대기';
    }
    const supBtn = $('franchiseSupplyBoostBtn');
    if (supBtn) {
      if (!sup.unlocked) {
        supBtn.disabled = true;
        supBtn.textContent = '🔒 2호점+ 보급';
      } else {
        supBtn.disabled = st.beans < sup.beanCost;
        supBtn.textContent = sup.boostActive
          ? `📦 보급 연장 (🫘${sup.beanCost})`
          : `📦 특별 보급 (🫘${sup.beanCost})`;
      }
    }
  }

  function handleUpgradeFranchiseSlot(branchId, slotId) {
    const res = State.upgradeFranchiseSlot(branchId, slotId);
    if (!res.ok) {
      AudioFX.wrong();
      showToast(res.reason);
      return;
    }
    AudioFX.buildFanfare();
    if (res.justOpened || res.justCompletedLandmark || res.newLv >= res.slotDef.maxLv) {
      AudioFX.gachaSsrFanfare();
      launchGoldenConfetti();
    }
    if (FranchiseView && FranchiseView.triggerPop) {
      FranchiseView.triggerPop(slotId, res.newLv);
    }
    const stCard = $('franchiseStageCard');
    if (stCard) stCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    if (res.justOpened) {
      showToast(`🎉 [${res.branch.branchName}] 첫 오픈! 핸드드립 부스 & 시그니처 [${res.branch.sig.icon} ${res.branch.sig.name}] 해금!`);
    } else if (res.justCompletedLandmark) {
      showToast(`👑 [${res.branch.branchName}] 랜드마크 완전 완공!! 황금 테두리 & 기본 로열티 +15% 보너스 점등!`);
    } else {
      showToast(`✨ [${res.branch.town}] ${res.slotDef.icon} ${res.slotDef.name} Lv.${res.newLv} 완료!`);
    }

    lastFranchiseRenderKey = '';
    syncHud();
    Events.syncTruckBar();
    renderFranchisePanel();
    if (Account) Account.scheduleAutoSave();
    if (Ranking) Ranking.syncMyScore({ force: false });
  }

  function renderFranchisePanel() {
    syncFranchiseVaultLive();

    const st = State.get();
    const fm = State.getFranchiseMetrics();
    const br = FRANCHISE_BRANCH_MAP[selectedFranchiseId] || FRANCHISE_BRANCHES[1];
    selectedFranchiseId = br.id;
    const bs = State.getBranchState(br.id);
    const theme = FRANCHISE_THEMES[br.id] || FRANCHISE_THEMES.maryeong;
    const isOpen = br.isHeadquarters || bs.tier >= 1;
    const isComplete = State.isBranchCompleteLandmark(br.id);

    // 1) 상단 11개 읍·면 가로 슬라이드 선택 칩
    const stripEl = $('franchiseTownStrip');
    if (stripEl) {
      stripEl.innerHTML = FRANCHISE_BRANCHES.map((item) => {
        const ibs = State.getBranchState(item.id);
        const itemOpen = item.isHeadquarters || ibs.tier >= 1;
        const itemComplete = State.isBranchCompleteLandmark(item.id);
        const ico = item.isHeadquarters ? '🏠' : itemComplete ? '👑' : itemOpen ? '🟢' : '🔒';
        const cls = [
          'fr-town-chip',
          item.id === selectedFranchiseId ? 'active' : '',
          itemComplete ? 'is-complete' : itemOpen ? 'is-open' : 'is-locked'
        ].join(' ');
        return `<button class="${cls}" type="button" role="tab" data-select-branch="${item.id}">${ico} ${item.town}</button>`;
      }).join('');

      stripEl.querySelectorAll('[data-select-branch]').forEach((btn) => {
        btn.addEventListener('click', () => {
          AudioFX.click();
          selectedFranchiseId = btn.getAttribute('data-select-branch');
          lastFranchiseRenderKey = '';
          renderFranchisePanel();
        });
      });
    }

    // 2) 중앙 쿼터뷰 데크 캔버스 & 뒤쪽 고밀도 SVG 랜드마크 배경 동기화 + 상단 오버레이 배지
    if (Landmarks && Landmarks.updateStageBackdrop) {
      Landmarks.updateStageBackdrop($('franchiseBackdropLayer'), br.id);
    }
    if ($('frLandmarkViewBadge') && Landmarks && Landmarks.getViewBadgeText) {
      $('frLandmarkViewBadge').textContent = Landmarks.getViewBadgeText(br.id);
    }
    if ($('frLandmarkMedallion') && window.CBSvgAssets && window.CBSvgAssets.getLandmarkMedallionSvg) {
      $('frLandmarkMedallion').innerHTML = window.CBSvgAssets.getLandmarkMedallionSvg(br.id);
    }
    if (FranchiseView && FranchiseView.setBranch) {
      FranchiseView.setBranch(br.id);
    }
    const stageCard = $('franchiseStageCard');
    if (stageCard) stageCard.classList.toggle('is-complete', !br.isHeadquarters && isComplete);

    const effPerMin = (fm.branchEffectiveRoyaltyMap && fm.branchEffectiveRoyaltyMap[br.id]) || fm.branchRoyaltyMap[br.id] || 0;
    if ($('frStageTitlePill')) {
      $('frStageTitlePill').textContent = br.isHeadquarters
        ? '1호점 · 진안읍 본점'
        : isOpen
          ? `${br.order}호점 · ${br.town} (+${effPerMin.toLocaleString()}G/분)`
          : `${br.order}호점 · ${br.branchName} (미개설)`;
    }
    if ($('frCompleteBadge')) {
      $('frCompleteBadge').classList.toggle('hidden', br.isHeadquarters || !isComplete);
    }
    const sigBtn = $('frStageSigBtn');
    if (sigBtn) {
      sigBtn.textContent = isOpen
        ? `${br.sig.icon} ${bs.signatureLv >= 10 ? '👑★10' : `★${bs.signatureLv}/10`}`
        : `🔒 ${br.sig.icon} 시그니처`;
    }

    // 미개설 지점 중앙 대형 첫 오픈 CTA 오버레이
    const openOverlay = $('frOpenCtaOverlay');
    const openSub = $('frOpenCtaSub');
    const openBtn = $('frOpenCtaBtn');
    if (openOverlay) {
      const showOpenCta = !br.isHeadquarters && !isOpen;
      openOverlay.classList.toggle('hidden', !showOpenCta);
      if (showOpenCta) {
        const check = State.canOpenFranchiseBranch(br.id);
        const cost = getFranchiseSlotCost(br.id, 'building', 1);
        const canAfford = st.gold >= cost.goldCost && st.beans >= cost.beanCost;
        if (openSub) {
          openSub.textContent = check.ok
            ? `📍 ${br.town} · ${br.landmark} (오픈 시 분당 +${br.baseRoyaltyPerMin.toLocaleString()}G/분 & 시그니처 해금!)`
            : check.reason;
        }
        if (openBtn) {
          openBtn.classList.toggle('is-locked', !check.ok || !canAfford);
          openBtn.textContent = check.ok
            ? `🏕️ ${br.town} 지점 첫 오픈 — 핸드드립 부스 세우기 (🪙 ${cost.goldCost.toLocaleString()}G + 🫘 ${cost.beanCost})`
            : check.reason;
        }
      }
    }

    // 3) 하단 선택 지점의 5개 고정 슬롯 업그레이드 카드 리스트
    const listEl = $('franchiseBranchList');
    if (!listEl) return;

    if (br.isHeadquarters) {
      listEl.innerHTML = `
        <article class="eq-card is-master">
          <div class="eq-top">
            <div class="eq-title-group">
              <div class="eq-ico-box">🏠</div>
              <div class="eq-title-text">
                <strong>진안읍 본점 (1호점) 직접 운영 중</strong>
                <small>본점은 외부 데크 자유 꾸미기와 실내 로스팅·바 5대 설비로 키울 수 있어요!</small>
              </div>
            </div>
          </div>
          <div class="eq-btn-row">
            <button class="lc-btn" type="button" data-hq-go="deck">🌳 외부 데크</button>
            <button class="lc-btn alt" type="button" data-hq-go="interior">🏠 내부 바</button>
            <button class="lc-btn alt" type="button" data-open-sig="jinan">${br.sig.icon} 시그니처 ★${bs.signatureLv}/10</button>
          </div>
        </article>`;

      listEl.querySelectorAll('[data-hq-go]').forEach((b) => {
        b.addEventListener('click', () => {
          AudioFX.click();
          switchCafeSpaceTab(b.getAttribute('data-hq-go'));
        });
      });
      listEl.querySelectorAll('[data-open-sig]').forEach((b) => {
        b.addEventListener('click', () => {
          AudioFX.click();
          openMenuModalAtTab('signature', 'jinan');
        });
      });
      return;
    }

    if (!isOpen) {
      const check = State.canOpenFranchiseBranch(br.id);
      const cost = getFranchiseSlotCost(br.id, 'building', 1);
      listEl.innerHTML = `
        <article class="eq-card">
          <div class="eq-top">
            <div class="eq-title-group">
              <div class="eq-ico-box">🏕️</div>
              <div class="eq-title-text">
                <strong>${br.order}호점 · ${br.branchName} 오픈 안내</strong>
                <small>📍 ${br.town} · ${br.landmark}</small>
              </div>
            </div>
            <span class="lc-tag">미개설</span>
          </div>
          <div class="eq-buff-box">
            <span>전용 시그니처: <strong>${br.sig.icon} ${br.sig.name}</strong></span>
            <span>전용 랜드마크: <strong>🗿 ${theme.landmarkName}</strong></span>
          </div>
          <div class="eq-btn-row">
            ${
              check.ok
                ? `<button class="lc-btn" type="button" data-upgrade-fr-slot="building">🏕️ 핸드드립 부스 세우기 (🪙 ${cost.goldCost.toLocaleString()}G + 🫘 ${cost.beanCost})</button>`
                : `<button class="lc-btn alt" type="button" data-jump-prev-branch="${check.prevBranch ? check.prevBranch.id : 'maryeong'}">➡️ 먼저 ${check.prevBranch ? check.prevBranch.town : '이전'} 지점으로 이동</button>`
            }
          </div>
        </article>`;

      listEl.querySelectorAll('[data-upgrade-fr-slot]').forEach((btn) => {
        btn.addEventListener('click', () => handleUpgradeFranchiseSlot(br.id, 'building'));
      });
      listEl.querySelectorAll('[data-jump-prev-branch]').forEach((btn) => {
        btn.addEventListener('click', () => {
          AudioFX.click();
          selectedFranchiseId = btn.getAttribute('data-jump-prev-branch');
          lastFranchiseRenderKey = '';
          renderFranchisePanel();
        });
      });
      return;
    }

    // 오픈된 지점: 5개 고정 슬롯 업그레이드 카드 + 완전 완공 배너 + 시그니처 바로가기
    const slotOrder = ['building', 'terrace', 'pickup', 'landmark', 'manager'];
    const completeBannerHtml = isComplete
      ? '<div class="fr-complete-banner">👑 랜드마크 완전 완공 달성! 이 지점 기본 로열티 +15% 합연산 보너스 & 황금 테두리 적용 중!</div>'
      : '';

    const cardsHtml = slotOrder.map((slotId) => {
      const sDef = FRANCHISE_SLOT_DEFS[slotId];
      const curLv = bs[sDef.field] || 0;
      const isMax = curLv >= sDef.maxLv;
      const curSpec = curLv > 0 ? sDef.tiers[curLv - 1] : null;
      const nextLv = !isMax ? curLv + 1 : null;
      const nextSpec = nextLv ? sDef.tiers[nextLv - 1] : null;
      const cost = nextLv ? getFranchiseSlotCost(br.id, slotId, nextLv) : null;
      const lackGold = cost ? st.gold < cost.goldCost : false;
      const lackBeans = cost ? st.beans < cost.beanCost : false;
      const canUp = Boolean(cost && !lackGold && !lackBeans);

      const curTitle =
        slotId === 'landmark' && curLv >= 3
          ? theme.landmarkName
          : (curSpec ? curSpec.title : '미설치 (Lv.0)');
      const nextTitle =
        slotId === 'landmark' && nextLv === 3
          ? theme.landmarkName
          : (nextSpec ? nextSpec.title : '');

      const dotsHtml = Array.from({ length: sDef.maxLv }, (_, idx) => {
        const filled = idx < curLv;
        return `<span class="eq-dot ${filled ? (isMax ? 'master' : 'filled') : ''}"></span>`;
      }).join('');

      let btnText = '';
      if (isMax) {
        btnText = `👑 Lv.${sDef.maxLv} 최고 단계 완료`;
      } else if (canUp) {
        btnText = `${curLv === 0 ? '🛠️ 설치' : `⬆️ Lv.${nextLv} 증축`} (🪙 ${cost.goldCost.toLocaleString()}G + 🫘 ${cost.beanCost.toLocaleString()})`;
      } else if (lackBeans) {
        btnText = `원두 ${(cost.beanCost - Math.floor(st.beans)).toLocaleString()}개 부족 (🪙 ${cost.goldCost.toLocaleString()}G + 🫘 ${cost.beanCost.toLocaleString()})`;
      } else {
        btnText = `골드 ${(cost.goldCost - Math.floor(st.gold)).toLocaleString()}G 부족 (🪙 ${cost.goldCost.toLocaleString()}G + 🫘 ${cost.beanCost.toLocaleString()})`;
      }

      return `
        <article id="frSlotCard_${slotId}" class="eq-card ${isMax ? 'is-master' : ''}">
          <div class="eq-top">
            <div class="eq-title-group">
              <div class="eq-ico-box">${sDef.icon}</div>
              <div class="eq-title-text">
                <strong>${sDef.name} · ${curTitle}</strong>
                <small>${curSpec ? curSpec.desc : `데크 고정 위치에 ${sDef.name}을(를) 세워 수익과 분위기를 높이세요!`}</small>
              </div>
            </div>
            <div class="eq-dots" aria-label="레벨 ${curLv} / ${sDef.maxLv}">${dotsHtml}</div>
          </div>
          <div class="eq-buff-box">
            <span>현재: <strong>${curSpec ? `✨+${curSpec.vibe}${curSpec.royaltyBonusPct > 0 ? ` · 로열티+${Math.round(curSpec.royaltyBonusPct * 100)}%` : ''}` : '미설치'}</strong></span>
            ${nextSpec ? `<span class="eq-buff-next">다음(Lv.${nextLv}): ${nextTitle}</span>` : '<span class="eq-buff-next">✨ 최고 성능 가동 중!</span>'}
          </div>
          <div class="eq-btn-row">
            <button
              class="lc-btn ${!isMax && !canUp ? 'eq-btn-shortage' : ''}"
              type="button"
              data-upgrade-fr-slot="${slotId}"
              ${isMax ? 'disabled' : ''}
            >${btnText}</button>
            ${lackBeans && !isMax ? '<button class="lc-btn alt" type="button" data-go-puzzle-fr="1" style="flex:0 0 auto;padding:7px 9px;">🧩 원두</button>' : ''}
          </div>
        </article>`;
    }).join('');

    const sigShortcutHtml = `
      <article class="eq-card">
        <div class="eq-top">
          <div class="eq-title-group">
            <div class="eq-ico-box">${br.sig.icon}</div>
            <div class="eq-title-text">
              <strong>${br.town} 시그니처 · ${br.sig.name} (★${bs.signatureLv}/10)</strong>
              <small>${br.sig.effectDesc}</small>
            </div>
          </div>
          <button class="lc-btn alt" type="button" data-open-sig="${br.id}" style="flex:0 0 auto;padding:6px 10px;">✨ 연구소</button>
        </div>
      </article>`;

    listEl.innerHTML = completeBannerHtml + cardsHtml + sigShortcutHtml;

    listEl.querySelectorAll('[data-upgrade-fr-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        handleUpgradeFranchiseSlot(br.id, btn.getAttribute('data-upgrade-fr-slot'));
      });
    });
    listEl.querySelectorAll('[data-open-sig]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AudioFX.click();
        openMenuModalAtTab('signature', br.id);
      });
    });
    listEl.querySelectorAll('[data-go-puzzle-fr]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AudioFX.click();
        switchTab('puzzle');
      });
    });
  }

  function renderInteriorPanel() {
    const st = State.get();
    const ib = State.getInteriorBuffs();
    const sf = State.getSecondFloorBuffs
      ? State.getSecondFloorBuffs()
      : {
          unlocked: st.buildingStage >= 2,
          levels: {},
          totalLevel: 0,
          maxTotalLevel: 50,
          equipTotalLevel: 0,
          equipMaxLevel: 50,
          equipVibeBonus: 0,
          themeVibeBonus: 0,
          decorVibeBonus: 0,
          decorOwnedCount: 0,
          decorPlacedCount: 0,
          decorTotalCount: 10,
          isEquipMaster: false,
          isDecorMaster: false,
          isMaster: false,
          showNewBadge: false,
          vibeBonus: 0,
          menuPriceBonusPct: 0,
          tipBonus: 0,
          puzzleBeanBonusPct: 0,
          puzzleBeanFlat: 0,
          extraSeats: 0,
          truckGoldBonusPct: 0,
          brunchSetChanceBonus: 0,
          activeFloor: 'wood_basic',
          activeRailing: 'iron_basic',
          ownedFloors: ['wood_basic'],
          ownedRailings: ['iron_basic'],
          ownedDecors: {},
          placedDecors: {}
        };

    if (interiorFloorTab === 2 && !sf.unlocked) {
      interiorFloorTab = 1;
    }
    if (Interior && Interior.setFloor) {
      Interior.setFloor(interiorFloorTab);
    }

    // 1) 최상단 1층 / 2층 전환 스위치 상태 동기화
    const f1Btn = $('interiorFloor1Btn');
    const f2Btn = $('interiorFloor2Btn');
    const f1Badge = $('interiorFloor1Badge');
    const f2Badge = $('interiorFloor2Badge');
    const mode2FTabs = $('interior2FModeTabs');
    const modeEquipBtn = $('interior2FModeEquipBtn');
    const modeDecorBtn = $('interior2FModeDecorBtn');
    const modeEquipBadge = $('interior2FEquipBadge');
    const modeDecorBadge = $('interior2FDecorBadge');
    const isFloor2 = interiorFloorTab === 2;

    if (f1Btn) {
      f1Btn.classList.toggle('active', !isFloor2);
      f1Btn.setAttribute('aria-selected', String(!isFloor2));
    }
    if (f1Badge) {
      f1Badge.textContent = ib.isMasterFlagship ? '👑 완공' : `${ib.totalLevel}/25`;
      f1Badge.className = `ifl-badge ${ib.isMasterFlagship ? 'is-master' : ''}`;
    }
    if (f2Btn) {
      f2Btn.classList.toggle('active', isFloor2);
      f2Btn.classList.remove('is-locked');
      f2Btn.setAttribute('aria-selected', String(isFloor2));
    }
    if (f2Badge) {
      if (sf.isEquipMaster && sf.isDecorMaster) {
        f2Badge.textContent = '👑 올마스터';
        f2Badge.className = 'ifl-badge is-master';
      } else if (sf.showNewBadge) {
        f2Badge.textContent = 'NEW';
        f2Badge.className = 'ifl-badge is-new';
      } else {
        f2Badge.textContent = `${sf.equipTotalLevel}/${sf.equipMaxLevel}`;
        f2Badge.className = `ifl-badge ${sf.isEquipMaster ? 'is-master' : ''}`;
      }
    }

    if (mode2FTabs) {
      mode2FTabs.classList.toggle('hidden', !isFloor2);
    }
    if (modeEquipBtn) {
      const isEqMode = interior2FSubTab === 'equip';
      modeEquipBtn.classList.toggle('active', isEqMode);
      modeEquipBtn.setAttribute('aria-selected', String(isEqMode));
    }
    if (modeDecorBtn) {
      const isDecMode = interior2FSubTab === 'decor';
      modeDecorBtn.classList.toggle('active', isDecMode);
      modeDecorBtn.setAttribute('aria-selected', String(isDecMode));
    }
    if (modeEquipBadge) {
      modeEquipBadge.textContent = sf.isEquipMaster ? '👑 완공' : `${sf.equipTotalLevel}/${sf.equipMaxLevel}`;
      modeEquipBadge.className = `ifl-badge ${sf.isEquipMaster ? 'is-master' : ''}`;
    }
    if (modeDecorBadge) {
      modeDecorBadge.textContent = sf.isDecorMaster ? '👑 10/10' : `${sf.decorOwnedCount}/${sf.decorTotalCount}`;
      modeDecorBadge.className = `ifl-badge ${sf.isDecorMaster ? 'is-master' : ''}`;
    }

    // 2) 룸 상단 캡슐 레벨 & 마스터 완공 배지
    const masterBadge = $('interiorMasterBadge');
    const totalEl = $('interiorTotalLvText');
    if (isFloor2) {
      if (totalEl) {
        totalEl.textContent = `🌤️ 2층 설비 ${sf.equipTotalLevel}/${sf.equipMaxLevel} · 테라스 ${sf.decorOwnedCount}/${sf.decorTotalCount}`;
      }
      if (masterBadge) {
        masterBadge.textContent = '👑 루프탑 마스터';
        masterBadge.classList.toggle('hidden', !(sf.isEquipMaster || sf.isDecorMaster));
      }
    } else {
      if (totalEl) totalEl.textContent = `🏠 1층 설비 Lv.${ib.totalLevel}/${ib.maxTotalLevel}`;
      if (masterBadge) {
        masterBadge.textContent = '👑 마스터';
        masterBadge.classList.toggle('hidden', !ib.isMasterFlagship);
      }
    }

    // 3) 1층 설비 + 2층 설비(10종) + 야외 테라스 테마·소품 통합 버프 요약 팝오버
    const summaryEl = $('interiorBuffSummaryText');
    if (summaryEl) {
      const totalBeanPct = Math.round(((ib.puzzleBeanBonusPct || 0) + (sf.puzzleBeanBonusPct || 0)) * 100);
      const totalDrinkPct = Math.round(((ib.drinkPriceBonusPct || 0) + (sf.menuPriceBonusPct || 0)) * 100);
      const totalVibe = (ib.vibeBonus || 0) + (sf.vibeBonus || 0);
      const totalTruckPct = Math.round(((ib.truckGoldBonusPct || 0) + (sf.truckGoldBonusPct || 0)) * 100);
      const totalBrunchPct = Math.round(((ib.brunchSetChance || 0) + (sf.brunchSetChanceBonus || 0)) * 100);
      const parts = [];
      if (totalBeanPct > 0 || sf.puzzleBeanFlat > 0) {
        parts.push(
          `🫘 사천성 원두 ${totalBeanPct > 0 ? `+${totalBeanPct}%` : ''}${sf.puzzleBeanFlat > 0 ? `${totalBeanPct > 0 ? ' · ' : ''}+${sf.puzzleBeanFlat}개` : ''}`
        );
      }
      if (ib.speedReductionPct > 0) parts.push(`⚡ 수익·회전 주기 -${Math.round(ib.speedReductionPct * 100)}%`);
      if (totalDrinkPct > 0) parts.push(`☕ 음료·브런치 단가 +${totalDrinkPct}%`);
      if (totalVibe > 0) {
        parts.push(
          `✨ 영구 분위기 +${totalVibe.toLocaleString()} (1층 +${ib.vibeBonus} · 2층설비 +${sf.equipVibeBonus + (sf.masterBonusVibe || 0)} · 테라스 +${sf.themeVibeBonus + sf.decorVibeBonus})`
        );
      }
      if (totalBrunchPct > 0) parts.push(`🥪 브런치 2배 +${totalBrunchPct}%`);
      if (totalTruckPct > 0) parts.push(`🚚 커피부릉 물류 +${totalTruckPct}%`);
      if (sf.tipBonus > 0) parts.push(`💛 손님 팁 확률 +${+(sf.tipBonus * 100).toFixed(1)}%`);
      if (sf.extraSeats > 0) parts.push(`🪑 루프탑 좌석 +${sf.extraSeats}석`);

      summaryEl.innerHTML =
        parts.length > 0
          ? parts.map((p) => `<span class="ibp-pill">${p}</span>`).join('')
          : '1층 설비(5종)·2층 설비(10종)·야외 테라스 테마와 소품을 꾸미면 원두 보상·단가·분위기가 합연산으로 강화됩니다!';
    }

    const listEl = $('interiorEquipList');
    if (!listEl) return;

    // 4-A) 2층 루프탑 & 야외 테라스 뷰
    if (isFloor2) {
      // [모드 1] ⚙️ 2층 설비 업그레이드 (1층 5종의 정확히 2배 = 10종 × 5레벨 = 총 50레벨)
      if (interior2FSubTab === 'equip') {
        const eq2List = FLOOR2_EQUIPMENTS || SECOND_FLOOR_ITEMS || [];
        const masterBannerHtml = sf.isEquipMaster
          ? `<div class="sf-master-banner">👑 <strong>2층 10대 설비(50레벨) 마스터 완공!</strong> 마스터 보너스 <strong>✨분위기 +150</strong> &amp; 외부 2층 난간 황금 반짝임 활성화!</div>`
          : `<div class="sf-sub-banner">⚙️ 1층 설비의 <strong>2배 규모(총 10종 · 50레벨)</strong> 스페셜티·브런치·루프탑 설비입니다! 업그레이드할 때마다 위쪽 2층 룸에 머신이 설치·진화하며 50레벨 완공 시 <strong>👑 마스터 보너스(✨+150)</strong>가 추가됩니다.</div>`;

        listEl.innerHTML =
          masterBannerHtml +
          eq2List
            .map((item) => {
              const lv = (sf.levels && sf.levels[item.id]) || 0;
              const isMax = lv >= 5;
              const curSpec = lv > 0 ? item.levels[lv - 1] : null;
              const nextSpec = !isMax ? item.levels[lv] : null;

              const needBeans = nextSpec ? nextSpec.beanCost || 0 : 0;
              const needGold = nextSpec ? nextSpec.goldCost || 0 : 0;
              const lackGold = nextSpec ? st.gold < needGold : false;
              const lackBeans = nextSpec ? st.beans < needBeans : false;
              const canUpgrade = Boolean(nextSpec && !lackGold && !lackBeans);

              const dotsHtml = [1, 2, 3, 4, 5]
                .map((n) => `<span class="eq-dot ${n <= lv ? (lv >= 5 ? 'master' : 'filled') : ''}"></span>`)
                .join('');

              const goldTxt = nextSpec ? formatKoreanGold(needGold) : '';
              const costLabel = nextSpec
                ? `🪙 ${goldTxt}${needBeans > 0 ? ` + 🫘 ${needBeans}` : ''}`
                : '';

              let btnText = '';
              if (isMax) {
                btnText = '👑 Lv.5 마스터 등급 완료';
              } else if (canUpgrade) {
                btnText = `${lv === 0 ? '🛠️ 설비 설치' : `⬆️ Lv.${lv + 1} 승급`} (${costLabel})`;
              } else if (lackGold && lackBeans) {
                btnText = `골드·원두 부족 (${costLabel})`;
              } else if (lackBeans) {
                btnText = `원두 ${needBeans - Math.floor(st.beans)}개 부족 (${costLabel})`;
              } else {
                btnText = `골드 부족 · 필요 ${costLabel}`;
              }

              return `
                <article id="eqCard_${item.id}" class="eq-card sf-card ${isMax ? 'is-master' : ''}">
                  <div class="eq-top">
                    <div class="eq-title-group">
                      <div class="eq-ico-box sf-ico-box">${item.icon}</div>
                      <div class="eq-title-text">
                        <strong>${item.name} · ${curSpec ? curSpec.title : '미설치 (Lv.0)'}</strong>
                        <small>${item.zoneName} · ${item.effectUnit}</small>
                      </div>
                    </div>
                    <div class="eq-dots" aria-label="레벨 ${lv} / 5">${dotsHtml}</div>
                  </div>
                  <div class="eq-buff-box">
                    <span>현재: <strong>${curSpec ? curSpec.label : '효과 없음'}</strong></span>
                    ${nextSpec ? `<span class="eq-buff-next">다음(Lv.${lv + 1}): ${nextSpec.title} (${nextSpec.label})</span>` : '<span class="eq-buff-next">✨ 최고 등급 완성!</span>'}
                  </div>
                  <div class="eq-btn-row">
                    <button
                      class="lc-btn ${!isMax && !canUpgrade ? 'eq-btn-shortage' : ''}"
                      data-upgrade-f2-eq="${item.id}"
                      ${isMax ? 'disabled' : ''}
                    >${btnText}</button>
                    ${lackBeans && !isMax ? '<button class="lc-btn alt" data-go-puzzle-beans="1" style="flex:0 0 auto;padding:7px 10px;">🧩 원두 모으기</button>' : ''}
                  </div>
                </article>`;
            })
            .join('');

        listEl.querySelectorAll('[data-upgrade-f2-eq]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const eqId = btn.getAttribute('data-upgrade-f2-eq');
            const res = State.upgradeFloor2Equipment(eqId);
            if (!res.ok) {
              AudioFX.wrong();
              showToast(res.reason);
              return;
            }
            AudioFX.buildFanfare();
            if (res.newLevel >= 5 || res.justMasteredAll) {
              AudioFX.gachaSsrFanfare();
              launchGoldenConfetti();
            }
            if (Interior && Interior.triggerPop) {
              Interior.triggerPop(eqId, res.newLevel);
            }
            const roomCard = $('interiorRoomCard');
            if (roomCard) {
              roomCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
            showToast(
              res.justMasteredAll
                ? '👑 축하합니다! 2층 10대 설비(50레벨) 올마스터 달성! ✨분위기 +150 보너스가 추가되었어요!'
                : `${res.equip.icon} [${res.tierSpec.title} (Lv.${res.newLevel})] 설치 완료! (${res.tierSpec.label})`
            );
            lastInteriorRenderKey = '';
            renderInteriorPanel();
            syncHud();
            if (Account) Account.scheduleAutoSave();
            if (Ranking) Ranking.syncMyScore({ force: false });
          });
        });

        listEl.querySelectorAll('[data-go-puzzle-beans]').forEach((btn) => {
          btn.addEventListener('click', () => {
            AudioFX.click();
            switchTab('puzzle');
          });
        });
        return;
      }

      // [모드 2] 🪴 야외 테라스 꾸미기 (카테고리 A: 베이스 테마 8종 + 카테고리 B: 감성 오브젝트 10종)
      const renderThemeCard = (category, t) => {
        const isFloor = category === 'floor';
        const isOwned = isFloor ? sf.ownedFloors.includes(t.id) : sf.ownedRailings.includes(t.id);
        const isActive = isFloor ? sf.activeFloor === t.id : sf.activeRailing === t.id;
        const canAfford = st.gold >= (t.goldCost || 0);

        let btnLabel = '';
        let btnClass = 'lc-btn tt-btn';
        if (isActive) {
          btnLabel = '✅ 현재 적용 중';
          btnClass += ' alt';
        } else if (isOwned) {
          btnLabel = '🎨 이 스타일 적용';
        } else if (canAfford) {
          btnLabel = `🪙 ${formatKoreanGold(t.goldCost)} 구매`;
        } else {
          btnLabel = `골드 부족 (${formatKoreanGold(t.goldCost)})`;
          btnClass += ' eq-btn-shortage';
        }

        return `
          <article class="terrace-theme-card ${isActive ? 'is-active' : ''}">
            <div class="tt-top">
              <div class="tt-ico">${t.icon}</div>
              <div class="tt-info">
                <strong>${t.name}</strong>
                <span class="tt-vibe">${t.vibe > 0 ? `✨ 영구 분위기 +${t.vibe}${isOwned ? ' (보유)' : ''}` : '기본 제공 테마'}</span>
              </div>
            </div>
            <button
              class="${btnClass}"
              data-terrace-theme-cat="${category}"
              data-terrace-theme-id="${t.id}"
              ${isActive ? 'disabled' : ''}
            >${btnLabel}</button>
          </article>`;
      };

      const floorThemesHtml = (TERRACE_FLOOR_THEMES || []).map((t) => renderThemeCard('floor', t)).join('');
      const railThemesHtml = (TERRACE_RAILING_THEMES || []).map((t) => renderThemeCard('railing', t)).join('');

      const decorsHtml = (TERRACE_DECORS || [])
        .map((d) => {
          const isOwned = Boolean(sf.ownedDecors && sf.ownedDecors[d.id]);
          const isPlaced = Boolean(sf.placedDecors && sf.placedDecors[d.id]);
          const canAfford = st.gold >= (d.goldCost || 0);

          return `
            <article id="decorCard_${d.id}" class="eq-card sf-card ${isOwned ? 'is-master' : ''}">
              <div class="eq-top">
                <div class="eq-title-group">
                  <div class="eq-ico-box sf-ico-box">${d.icon}</div>
                  <div class="eq-title-text">
                    <strong>${d.name}</strong>
                    <small>${d.desc}</small>
                  </div>
                </div>
                ${isOwned ? `<span class="decor-owned-pill">✨+${d.vibe} 적용</span>` : ''}
              </div>
              <div class="eq-buff-box">
                <span>보유 효과: <strong>✨ 매장 영구 분위기 +${d.vibe}</strong></span>
                <span class="eq-buff-next">${isOwned ? (isPlaced ? '🟢 루프탑 테라스에 배치 중' : '⚪ 보관 중 (영구 분위기 유지)') : `구매 가격: 🪙 ${d.goldCost.toLocaleString()}G (${formatKoreanGold(d.goldCost)})`}</span>
              </div>
              <div class="eq-btn-row">
                ${
                  isOwned
                    ? `<button class="lc-btn decor-toggle-btn ${isPlaced ? 'is-on' : 'is-off'}" data-toggle-terrace-decor="${d.id}">
                        ${isPlaced ? '🟢 배치 중 ON (눌러서 보관)' : '⚪ 보관 OFF (눌러서 배치)'}
                      </button>`
                    : `<button class="lc-btn ${!canAfford ? 'eq-btn-shortage' : ''}" data-buy-terrace-decor="${d.id}">
                        ${canAfford ? `🪴 구매 및 테라스 배치 (🪙 ${formatKoreanGold(d.goldCost)} · ✨+${d.vibe})` : `골드 부족 · 필요 🪙 ${formatKoreanGold(d.goldCost)} (✨+${d.vibe})`}
                      </button>`
                }
              </div>
            </article>`;
        })
        .join('');

      const totalTerraceVibe = (sf.themeVibeBonus || 0) + (sf.decorVibeBonus || 0);
      listEl.innerHTML = `
        <div class="sf-sub-banner">
          🪴 <strong>야외 테라스 꾸미기 누적 효과: ✨ 영구 분위기 +${totalTerraceVibe.toLocaleString()}</strong> (테마 +${sf.themeVibeBonus} · 감성 소품 +${sf.decorVibeBonus})<br/>
          보유한 테마와 소품의 분위기 점수는 스킨을 바꾸거나 보관(OFF)해도 영구 유지됩니다!
        </div>
        <div class="terrace-section-head">
          <span>🪵 카테고리 A-1 · 테라스 바닥재 테마 (4종)</span>
          <small>언제든 스타일 교체</small>
        </div>
        <div class="terrace-theme-grid">${floorThemesHtml}</div>
        <div class="terrace-section-head">
          <span>💡 카테고리 A-2 · 난간 &amp; 스트링 조명 테마 (4종)</span>
          <small>보유 분위기 누적</small>
        </div>
        <div class="terrace-theme-grid">${railThemesHtml}</div>
        <div class="terrace-section-head">
          <span>☂️ 카테고리 B · 야외 테라스 감성 소품 (10종)</span>
          <small>보유 ${sf.decorOwnedCount}/${sf.decorTotalCount} · 배치 ON/OFF</small>
        </div>
        ${decorsHtml}
      `;

      listEl.querySelectorAll('[data-terrace-theme-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cat = btn.getAttribute('data-terrace-theme-cat');
          const tid = btn.getAttribute('data-terrace-theme-id');
          const res = State.buyOrSelectTerraceTheme(cat, tid);
          if (!res.ok) {
            AudioFX.wrong();
            showToast(res.reason);
            return;
          }
          if (res.action === 'purchased') {
            AudioFX.gachaSsrFanfare();
            launchGoldenConfetti();
            if (Interior && Interior.triggerDecorPop) {
              Interior.triggerDecorPop(tid, `${res.theme.icon} ${res.theme.name}`, `영구 분위기 +${res.vibeGain}✨ 획득!`);
            }
            showToast(`${res.theme.icon} [${res.theme.name}] 구매 및 적용 완료! 매장 영구 분위기 ✨+${res.vibeGain} 상승!`);
          } else {
            AudioFX.click();
            showToast(`${res.theme.icon} 테라스 스타일을 [${res.theme.name}](으)로 교체했어요!`);
          }
          const roomCard = $('interiorRoomCard');
          if (roomCard) roomCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          lastInteriorRenderKey = '';
          renderInteriorPanel();
          syncHud();
          if (Account) Account.scheduleAutoSave();
          if (Ranking) Ranking.syncMyScore({ force: false });
        });
      });

      listEl.querySelectorAll('[data-buy-terrace-decor]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const did = btn.getAttribute('data-buy-terrace-decor');
          const res = State.buyTerraceDecor(did);
          if (!res.ok) {
            AudioFX.wrong();
            showToast(res.reason);
            return;
          }
          AudioFX.gachaSsrFanfare();
          launchGoldenConfetti();
          if (Interior && Interior.triggerDecorPop) {
            Interior.triggerDecorPop(did, `${res.decor.icon} ${res.decor.shortName || res.decor.name}`, `영구 분위기 +${res.vibeGain}✨ 합산!`);
          }
          const roomCard = $('interiorRoomCard');
          if (roomCard) roomCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          showToast(
            res.allDecorsOwned
              ? `👑 야외 테라스 감성 소품 10종 올컬렉션 달성! [${res.decor.name}] 배치 완료 (✨+${res.vibeGain})!`
              : `${res.decor.icon} [${res.decor.name}] 구매 완료! 루프탑 배치 & 매장 분위기 ✨+${res.vibeGain} 즉시 반영!`
          );
          lastInteriorRenderKey = '';
          renderInteriorPanel();
          syncHud();
          if (Account) Account.scheduleAutoSave();
          if (Ranking) Ranking.syncMyScore({ force: false });
        });
      });

      listEl.querySelectorAll('[data-toggle-terrace-decor]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const did = btn.getAttribute('data-toggle-terrace-decor');
          const res = State.toggleTerraceDecor(did);
          if (!res.ok) {
            AudioFX.wrong();
            showToast(res.reason);
            return;
          }
          AudioFX.click();
          if (res.placed && Interior && Interior.triggerDecorPop) {
            Interior.triggerDecorPop(did, `${res.decor.icon} ${res.decor.shortName || res.decor.name}`, '테라스에 다시 배치했어요!');
          }
          showToast(
            res.placed
              ? `${res.decor.icon} [${res.decor.name}] 야외 테라스 배치 ON!`
              : `${res.decor.icon} [${res.decor.name}] 보관함 OFF 전환! (영구 ✨분위기 보너스는 그대로 유지됩니다)`
          );
          lastInteriorRenderKey = '';
          renderInteriorPanel();
          syncHud();
          if (Account) Account.scheduleAutoSave();
        });
      });
      return;
    }

    // 4-B) 1층 메인 로스팅 바 5대 설비 관리 카드 리스트 (기존 Lv.0 / 25 100% 보존)
    listEl.innerHTML = INTERIOR_EQUIPMENTS.map((eq) => {
      const lv = ib.levels[eq.id] || 0;
      const isMax = lv >= 5;
      const curSpec = lv > 0 ? eq.levels[lv - 1] : null;
      const nextSpec = !isMax ? eq.levels[lv] : null;

      const lackGold = nextSpec ? st.gold < nextSpec.goldCost : false;
      const lackBeans = nextSpec ? st.beans < nextSpec.beanCost : false;
      const canUpgrade = Boolean(nextSpec && !lackGold && !lackBeans);

      const dotsHtml = [1, 2, 3, 4, 5]
        .map((n) => `<span class="eq-dot ${n <= lv ? (lv >= 5 ? 'master' : 'filled') : ''}"></span>`)
        .join('');

      let btnText = '';
      if (isMax) {
        btnText = '👑 Lv.5 마스터 등급 완료';
      } else if (canUpgrade) {
        btnText = `${lv === 0 ? '🛠️ 설치' : `⬆️ Lv.${lv + 1} 승급`} (🪙 ${nextSpec.goldCost.toLocaleString()}G + 🫘 ${nextSpec.beanCost})`;
      } else if (lackGold && lackBeans) {
        btnText = `골드·원두 부족 (🪙 ${nextSpec.goldCost.toLocaleString()}G + 🫘 ${nextSpec.beanCost})`;
      } else if (lackBeans) {
        btnText = `원두 ${nextSpec.beanCost - Math.floor(st.beans)}개 부족 (🪙 ${nextSpec.goldCost.toLocaleString()}G + 🫘 ${nextSpec.beanCost})`;
      } else {
        btnText = `골드 ${(nextSpec.goldCost - Math.floor(st.gold)).toLocaleString()}G 부족 (🪙 ${nextSpec.goldCost.toLocaleString()}G + 🫘 ${nextSpec.beanCost})`;
      }

      return `
        <article id="eqCard_${eq.id}" class="eq-card ${isMax ? 'is-master' : ''}">
          <div class="eq-top">
            <div class="eq-title-group">
              <div class="eq-ico-box">${eq.icon}</div>
              <div class="eq-title-text">
                <strong>${eq.name} · ${curSpec ? curSpec.title : '미설치 (Lv.0)'}</strong>
                <small>${eq.zoneName} · ${eq.effectUnit}</small>
              </div>
            </div>
            <div class="eq-dots" aria-label="레벨 ${lv} / 5">${dotsHtml}</div>
          </div>
          <div class="eq-buff-box">
            <span>현재: <strong>${curSpec ? curSpec.label : '효과 없음'}</strong></span>
            ${nextSpec ? `<span class="eq-buff-next">다음(Lv.${lv + 1}): ${nextSpec.title} (${nextSpec.label})</span>` : '<span class="eq-buff-next">✨ 최고 성능 발휘 중!</span>'}
          </div>
          <div class="eq-btn-row">
            <button
              class="lc-btn ${!isMax && !canUpgrade ? 'eq-btn-shortage' : ''}"
              data-upgrade-eq="${eq.id}"
              ${isMax ? 'disabled' : ''}
            >${btnText}</button>
            ${eq.id === 'roaster' ? '<button class="lc-btn alt" type="button" data-open-roast-mini="1" style="flex:0 0 auto;padding:7px 10px;">🔥 3초 로스팅 (+30🫘)</button>' : ''}
            ${lackBeans && !isMax ? '<button class="lc-btn alt" data-go-puzzle-beans="1" style="flex:0 0 auto;padding:7px 10px;">🧩 원두 모으기</button>' : ''}
          </div>
        </article>`;
    }).join('');

    listEl.querySelectorAll('[data-upgrade-eq]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const eqId = btn.getAttribute('data-upgrade-eq');
        const res = State.upgradeInteriorEquipment(eqId);
        if (!res.ok) {
          AudioFX.wrong();
          showToast(res.reason);
          if (res.missing === 'beans' || res.missing === 'both') {
            showToast('💡 오른쪽 [🧩 원두 모으기] 버튼으로 사천성에서 원두를 바로 모을 수 있어요!');
          }
          return;
        }

        AudioFX.buildFanfare();
        if (res.newLevel >= 5 || res.justMasteredAll) {
          AudioFX.gachaSsrFanfare();
          launchGoldenConfetti();
        }
        if (Interior && Interior.triggerPop) {
          Interior.triggerPop(eqId, res.newLevel);
        }
        const roomCard = $('interiorRoomCard');
        if (roomCard) {
          roomCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        showToast(
          res.justMasteredAll
            ? '✨ 축하합니다! 5대 설비 총합 25레벨 [마스터 로스터리 플래그십]을 완성했어요!'
            : `${res.equip.icon} [${res.tierSpec.title} (Lv.${res.newLevel})] 완성! (${res.tierSpec.label})`
        );
        renderInteriorPanel();
        syncHud();
        if (Account) Account.scheduleAutoSave();
        if (Ranking) Ranking.syncMyScore({ force: false });
      });
    });

    listEl.querySelectorAll('[data-go-puzzle-beans]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AudioFX.click();
        switchTab('puzzle');
      });
    });
    listEl.querySelectorAll('[data-open-roast-mini]').forEach((btn) => {
      btn.addEventListener('click', () => Events.openRoastMiniModal());
    });
    Events.syncRoastMiniUI();
  }

  function syncDeckLightsUi() {
    const btn = $('toggleDeckLightsBtn');
    if (!btn) return;
    const st = State.get();
    const isLit = st.deckLightsOn !== false;
    btn.classList.toggle('is-lit', isLit);
    btn.setAttribute('aria-pressed', String(isLit));
    btn.textContent = isLit ? '💡 조명 ON' : '🌙 조명 OFF';
  }

  function syncDecorateBanner() {
    syncDeckLightsUi();
    const banner = $('decorateBanner');
    const toggleBtn = $('toggleGridMoveBtn');
    banner.classList.toggle('hidden', !Cafe.decorateMode);
    toggleBtn.textContent = Cafe.decorateMode ? '✅ 이동 완료' : '📐 건물·가구 이동';

    const cycleGroup = $('decCycleGroup');
    const nudgeGroup = $('decNudgeGroup');
    const confirmBtn = $('decConfirmPlaceBtn');
    const cancelBtn = $('decCancelPlaceBtn');
    const removeBtn = $('decRemoveFurnBtn');

    if (Cafe.pendingBuyItemId) {
      const def = ALL_FURNITURE_MAP[Cafe.pendingBuyItemId];
      $('decorateHintText').textContent = `${def ? def.icon : '✨'} [${def ? def.name : '아이템'}] 드래그·빈칸 터치·방향키로 자리 잡고 [여기에 놓기]!`;
      if (cycleGroup) cycleGroup.classList.add('hidden');
      if (nudgeGroup) nudgeGroup.classList.remove('hidden');
      if (confirmBtn) confirmBtn.classList.remove('hidden');
      if (cancelBtn) cancelBtn.classList.remove('hidden');
      if (removeBtn) removeBtn.classList.add('hidden');
    } else if (Cafe.movingBuildingKey !== null) {
      const fp = State.getBuildingFootprint(Cafe.movingBuildingKey);
      $('decorateHintText').textContent = `🎯 [🏗️ ${fp ? fp.name : '본채'}] 선택됨 — 드래그·빈칸 터치·방향키로 이동 (옆 물건은 ◀▶)`;
      if (cycleGroup) cycleGroup.classList.remove('hidden');
      if (nudgeGroup) nudgeGroup.classList.remove('hidden');
      if (confirmBtn) confirmBtn.classList.add('hidden');
      if (cancelBtn) cancelBtn.classList.add('hidden');
      if (removeBtn) removeBtn.classList.add('hidden');
    } else if (Cafe.movingFurnUid !== null) {
      const pf = State.get().placedFurniture.find((p) => p.uid === Cafe.movingFurnUid);
      const def = pf ? ALL_FURNITURE_MAP[pf.itemId] : null;
      $('decorateHintText').textContent = `🎯 [${def ? `${def.icon} ${def.name}` : '가구'}] 선택됨 — 드래그·빈칸 터치·방향키로 이동!`;
      if (cycleGroup) cycleGroup.classList.remove('hidden');
      if (nudgeGroup) nudgeGroup.classList.remove('hidden');
      if (confirmBtn) confirmBtn.classList.add('hidden');
      if (cancelBtn) cancelBtn.classList.add('hidden');
      if (removeBtn) {
        removeBtn.classList.remove('hidden');
        removeBtn.textContent = def && def.isSpecial ? '📦 보관함' : '🧹 정리';
      }
    } else {
      $('decorateHintText').textContent = '👆 건물·가구를 직접 터치하거나 [◀ 이전 / 다음 ▶]으로 골라 옮기세요!';
      if (cycleGroup) cycleGroup.classList.remove('hidden');
      if (nudgeGroup) nudgeGroup.classList.add('hidden');
      if (confirmBtn) confirmBtn.classList.add('hidden');
      if (cancelBtn) cancelBtn.classList.add('hidden');
      if (removeBtn) removeBtn.classList.add('hidden');
    }
  }

  function renderStageSelect() {
    const st = State.get();
    const maxS = Math.max(1, st.highestStage);
    const curS = Puzzle.board ? Puzzle.board.stageNum : st.currentStage;
    const opts = [];
    for (let s = 1; s <= maxS; s++) {
      const sp = getStageSpec(s);
      const txt = `Stage ${s}`;
      const fullLabel = sp.isEndless ? `Stage ${s} 무한` : `Stage ${s} (${sp.cols}×${sp.rows})`;
      opts.push(`<option value="${s}" title="${fullLabel}" ${s === curS ? 'selected' : ''}>${txt}</option>`);
    }
    const sel = $('stageSelect');
    if (sel) {
      sel.innerHTML = opts.join('');
      const curSpec = getStageSpec(curS);
      sel.title = curSpec.isEndless ? `Stage ${curS} 무한` : `Stage ${curS} (${curSpec.cols}×${curSpec.rows})`;
    }
  }

  // ==================== 탭 전환 (사천성 진입 시 게임 집중 모드: 상단 HUD 숨김 & 스크롤 잠금) ====================
  function switchTab(tab) {
    activeTab = tab;
    const isCafe = tab === 'cafe';
    document.documentElement.classList.toggle('is-puzzle-mode', !isCafe);
    document.body.classList.toggle('is-puzzle-mode', !isCafe);
    const vp = document.querySelector('.app-viewport');
    if (vp) vp.classList.toggle('is-puzzle-mode', !isCafe);

    $('viewCafe').classList.toggle('active', isCafe);
    $('viewPuzzle').classList.toggle('active', !isCafe);
    if ($('tabCafeBtn')) {
      $('tabCafeBtn').classList.toggle('active', isCafe);
      $('tabCafeBtn').setAttribute('aria-selected', String(isCafe));
    }
    if ($('tabPuzzleBtn')) {
      $('tabPuzzleBtn').classList.toggle('active', !isCafe);
      $('tabPuzzleBtn').setAttribute('aria-selected', String(!isCafe));
    }

    if (!isCafe) {
      window.scrollTo(0, 0);
    }
    if (AudioFX && AudioFX.setBgmTrack) {
      AudioFX.setBgmTrack(inTitleScreen ? 'welcome' : (isCafe ? 'cafe' : 'puzzle'));
    }

    syncCanvasPowerState();
    Puzzle.setPaused(isCafe);
    if (!isCafe) {
      renderStageSelect();
      requestAnimationFrame(() => {
        if (Puzzle.board) Puzzle.fitBoardSize();
      });
    }
    syncHud();

    // 퍼즐 직행으로 보류된 오프라인 영수증: 카페 복귀 시 표시
    if (isCafe && window.__deferOfflineReceipt && !inTitleScreen) {
      window.__deferOfflineReceipt = false;
      setTimeout(() => checkAndShowOfflineReceipt(), 300);
    }

    // 첫 3분 3단계 원클릭 가이드: 탭 전환 직후 현재 화면에 맞는 화살표 코칭으로 즉시 갱신
    refreshOnboardingGuide();
  }

  // ==================== 비활성 캔버스 rAF 절전 컨트롤러 ====================
  function hasBlockingModalOpen() {
    return Boolean(document.querySelector('.modal-backdrop:not(.hidden)'));
  }

  function syncCanvasPowerState() {
    const docHidden = typeof document !== 'undefined' && Boolean(document.hidden);
    const modalOpen = hasBlockingModalOpen();
    if (window.CBAvatarRenderer && typeof window.CBAvatarRenderer.setPaused === 'function') {
      const avatarModalOpen = Boolean($('avatarCustomModal') && !$('avatarCustomModal').classList.contains('hidden'));
      window.CBAvatarRenderer.setPaused(docHidden || (activeTab !== 'cafe' && !avatarModalOpen));
    }

    if (SeasonTheme) {
      if (docHidden) SeasonTheme.pause();
      else SeasonTheme.resume();
    }

    if (inTitleScreen) {
      Cafe.pause();
      if (Interior) Interior.pause();
      if (FranchiseView) FranchiseView.pause();
      if (docHidden || modalOpen) {
        stopTitleArtLoop();
      } else if (!titleArtRaf) {
        startTitleArtLoop();
      }
      return;
    }

    const canRunCafeCanvas = !docHidden && !modalOpen && activeTab === 'cafe';
    if (!canRunCafeCanvas) {
      Cafe.pause();
      if (Interior) Interior.pause();
      if (FranchiseView) FranchiseView.pause();
      return;
    }

    if (cafeSpaceTab === 'deck') Cafe.resume();
    else Cafe.pause();

    if (Interior) {
      if (cafeSpaceTab === 'interior') Interior.resume();
      else Interior.pause();
    }

    if (FranchiseView) {
      if (cafeSpaceTab === 'franchise') FranchiseView.resume();
      else FranchiseView.pause();
    }
  }

  // ==================== 모달 오픈/클로즈 & 렌더 ====================
  function openModal(id) {
    $(id).classList.remove('hidden');
    syncCanvasPowerState();
    refreshOnboardingGuide();
  }
  function closeModal(id) {
    if (id === 'neighborVisitModal' && Cafe && typeof Cafe.stopNeighborPreview === 'function') {
      Cafe.stopNeighborPreview();
    }
    if (id === 'roastMiniModal') {
      Events.stopRoastMiniLoop();
    }
    if (id === 'gameGuideModal') {
      if (guidePausedPuzzle && activeTab === 'puzzle' && !inTitleScreen && Puzzle && Puzzle.board && Puzzle.board.remainingTiles > 0) {
        Puzzle.setPaused(false);
      }
      guidePausedPuzzle = false;
    }
    $(id).classList.add('hidden');
    syncCanvasPowerState();
    refreshOnboardingGuide();
  }

  // ==================== 초보자 4단계 인터랙티브 튜토리얼 & [📖 게임 방법] 가이드북 ====================
  function clearTutorialVisuals() {
    if ($('tutorialModal')) $('tutorialModal').classList.add('hidden');
    syncCanvasPowerState();
    if ($('puzzleTutorialCoachBar')) $('puzzleTutorialCoachBar').classList.add('hidden');
    if ($('tutorialStep4Overlay')) $('tutorialStep4Overlay').classList.add('hidden');
    if ($('hintBtn')) $('hintBtn').classList.remove('tutorial-pulse-hint');
    if ($('clearGoCafeBtn')) $('clearGoCafeBtn').classList.remove('tutorial-pulse-cta');
    ['chipBeans', 'chipGold', 'cafeActionGrid'].forEach((id) => {
      const el = $(id);
      if (el) el.classList.remove('tutorial-spotlight-elevated');
    });
    if (Puzzle && typeof Puzzle.stopTutorialFirstPairCoach === 'function') {
      Puzzle.stopTutorialFirstPairCoach();
    }
  }

  function openTutorialStep(step) {
    if (State.get().tutorialCompleted) {
      tutorialRuntimeStep = 0;
      clearTutorialVisuals();
      return;
    }

    if (step === 1) {
      clearTutorialVisuals();
      tutorialRuntimeStep = 1;
      if ($('tutorialStepBadge')) $('tutorialStepBadge').textContent = 'STEP 1 / 4 · 첫 출근 환영!';
      if ($('tutorialStep1Pane')) $('tutorialStep1Pane').classList.remove('hidden');
      if ($('tutorialStep2Pane')) $('tutorialStep2Pane').classList.add('hidden');
      if ($('tutorialModal')) $('tutorialModal').classList.remove('hidden');
      syncCanvasPowerState();
      return;
    }

    if (step === 2) {
      tutorialRuntimeStep = 2;
      if ($('tutorialStepBadge')) $('tutorialStepBadge').textContent = 'STEP 2 / 4 · 10초 사천성 규칙';
      if ($('tutorialStep1Pane')) $('tutorialStep1Pane').classList.add('hidden');
      if ($('tutorialStep2Pane')) $('tutorialStep2Pane').classList.remove('hidden');
      if ($('tutorialModal')) $('tutorialModal').classList.remove('hidden');
      syncCanvasPowerState();
      return;
    }

    if (step === 3) {
      tutorialRuntimeStep = 3;
      if ($('tutorialModal')) $('tutorialModal').classList.add('hidden');
      switchTab('puzzle');
      Puzzle.setPaused(false);
      Puzzle.startStage(1);
      // 글자 설명 없이 손가락 터치 가이드 애니메이션만 표시 (텍스트 코칭 바는 열지 않음)
      if (Puzzle && typeof Puzzle.activateTutorialFirstPairCoach === 'function') {
        Puzzle.activateTutorialFirstPairCoach();
      }
      return;
    }

    if (step === 4) {
      clearTutorialVisuals();
      tutorialRuntimeStep = 4;
      if (cafeSpaceTab !== 'deck') {
        switchCafeSpaceTab('deck');
      }
      ['chipBeans', 'chipGold', 'cafeActionGrid'].forEach((id) => {
        const el = $(id);
        if (el) el.classList.add('tutorial-spotlight-elevated');
      });
      if ($('tutorialStep4Overlay')) $('tutorialStep4Overlay').classList.remove('hidden');
    }
  }

  function maybeStartOnboardingTutorial() {
    if (inTitleScreen) return;
    const st = State.get();
    if (!st || st.tutorialCompleted) {
      if (tutorialRuntimeStep > 0) {
        tutorialRuntimeStep = 0;
        clearTutorialVisuals();
      }
      return;
    }
    if (tutorialRuntimeStep === 0) {
      // 구 4단계 설명 모달 대신 '첫 3분 3단계 원클릭 화살표 가이드'로 압축 진행
      refreshOnboardingGuide();
    }
  }

  function skipOnboardingTutorial() {
    AudioFX.click();
    tutorialRuntimeStep = 0;
    clearTutorialVisuals();
    if (State.completeTutorial) State.completeTutorial();
    refreshOnboardingGuide();
    if (Account) Account.scheduleAutoSave();
    showToast('☕ 튜토리얼을 건너뛰었어요! ⚙️ 설정의 [📖 게임 방법]에서 언제든 다시 볼 수 있어요.');
  }

  function finishOnboardingTutorial() {
    if (AudioFX.gachaSsrFanfare) AudioFX.gachaSsrFanfare();
    else AudioFX.coin();
    tutorialRuntimeStep = 0;
    clearTutorialVisuals();
    if (State.completeTutorial) State.completeTutorial();
    if (Account) Account.scheduleAutoSave();
    launchGoldenConfetti();
    showToast('🚀 커피브루 정식 영업 시작! 사천성으로 원두와 골드를 모아 매장을 키워보세요!');
  }

  // ==================== 🧭 첫 3분 3단계 원클릭 화살표 가이드 ====================
  // ① 사천성 1판 클리어 → ② 원두 로스팅(메뉴) → ③ 본채 1단계 건축
  // - 진행도는 CBState.onboardingStep(0~2, 완료 99)에 저장되며 기존 tutorialCompleted 세이브와 완전 호환
  // - 말풍선은 .app-viewport 폭 안으로 clamp 되어 360px 화면에서도 잘리지 않고, 퍼즐 보드 위에는 띄우지 않음
  const ONBOARD_DONE_STEP = 99;
  let onboardCoachEl = null;
  let onboardGlowTarget = null;
  let onboardRenderKey = '';
  let onboardScrollKey = '';
  let onboardActions = {};
  let onboardRaf = 0;

  function isOnboardingActive() {
    if (inTitleScreen || !State || typeof State.getOnboardingStep !== 'function') return false;
    return !State.get().tutorialCompleted && State.getOnboardingStep() < ONBOARD_DONE_STEP;
  }

  function getVisibleOnboardEl(selector) {
    const el = typeof selector === 'string' ? document.querySelector(selector) : selector;
    if (!el || el.closest('.hidden')) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    return el;
  }

  function ensureOnboardCoachEl() {
    if (onboardCoachEl) return onboardCoachEl;
    const el = document.createElement('div');
    el.id = 'onboardCoach';
    el.className = 'onboard-coach';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ob-act]');
      if (!btn) return;
      const fn = onboardActions[btn.getAttribute('data-ob-act')];
      if (typeof fn === 'function') fn();
    });
    document.body.appendChild(el);
    onboardCoachEl = el;
    return el;
  }

  function setOnboardGlow(target) {
    if (onboardGlowTarget === target) return;
    if (onboardGlowTarget) onboardGlowTarget.classList.remove('onboard-target-glow');
    onboardGlowTarget = target || null;
    if (onboardGlowTarget) onboardGlowTarget.classList.add('onboard-target-glow');
  }

  function hideOnboardCoach() {
    setOnboardGlow(null);
    onboardRenderKey = '';
    onboardScrollKey = '';
    if (onboardCoachEl) onboardCoachEl.classList.remove('is-on');
  }

  function completeOnboardingGuide() {
    tutorialRuntimeStep = 0;
    if (State.completeTutorial) State.completeTutorial();
    hideOnboardCoach();
    document.body.classList.remove('is-onboarding');
    if (AudioFX.gachaSsrFanfare) AudioFX.gachaSsrFanfare();
    else AudioFX.coin();
    launchGoldenConfetti();
    showToast('🎉 첫 3분 가이드 완료! 이제 꾸미기·땅 확장·주간 뽑기까지 마음껏 즐겨보세요!');
    if (Account) Account.scheduleAutoSave();
  }

  // 저장된 진행도로부터 단계를 자동 승급 (이미 해낸 단계는 건너뜀)
  function advanceOnboardingProgress() {
    const st = State.get();
    let step = State.getOnboardingStep();
    if (step === 0 && ((Number(st.clearedStages) || 0) >= 1 || (Number(st.highestStage) || 1) > 1)) {
      step = State.setOnboardingStep(1);
      applyProgressiveDisclosure(false); // 첫 클리어 직후 [메뉴] 버튼이 확실히 보이도록 해금 상태 즉시 반영
      showToast('🎉 ① 사천성 클리어! 원두와 골드를 받았어요. 이제 원두를 볶아 볼까요?');
    }
    if (step === 1 && (Number(st.totalRoasts) || 0) >= 1) {
      step = State.setOnboardingStep(2);
      showToast('☕ ② 로스팅 완료! 재고가 있으면 판매가가 2배예요. 마지막은 건축!');
    }
    if (step === 2 && (Number(st.buildingStage) || 0) >= 1) {
      completeOnboardingGuide();
      return ONBOARD_DONE_STEP;
    }
    return step;
  }

  function buildOnboardPlan(step) {
    const st = State.get();
    const openIds = Array.from(document.querySelectorAll('.modal-backdrop:not(.hidden)')).map((m) => m.id);
    const onlyModal = (id) => openIds.length === 1 && openIds[0] === id;
    const inCafeDeck = activeTab === 'cafe' && cafeSpaceTab === 'deck';
    const skip = () => skipOnboardingTutorial();
    const goPuzzle = () => {
      AudioFX.click();
      closeModal('buildModal');
      closeModal('menuModal');
      switchTab('puzzle');
    };
    const goDeck = () => {
      AudioFX.click();
      switchCafeSpaceTab('deck');
    };

    // 퍼즐 클리어 결과창: 매장 복귀 버튼을 화살표로 안내 (step 1·2)
    if (step >= 1 && onlyModal('clearModal')) {
      const t = getVisibleOnboardEl('#clearGoCafeBtn');
      if (!t) return null;
      return {
        key: `${step}:clear`,
        compact: true,
        target: t,
        title: step === 1 ? '② 매장으로 가서 원두를 볶아요!' : '③ 매장으로 가서 건축해요!',
        actions: {}
      };
    }

    // 데크 외 공간(내부 바·지점)에 있으면 데크 복귀 안내
    if (activeTab === 'cafe' && cafeSpaceTab !== 'deck' && openIds.length === 0) {
      return {
        key: `${step}:deckback`,
        compact: false,
        target: getVisibleOnboardEl('#spaceTabDeckBtn'),
        step,
        title: '먼저 [데크] 화면으로 돌아와요',
        desc: '첫 3분 가이드는 데크 화면에서 진행돼요.',
        primary: '🌳 데크로 가기',
        actions: { primary: goDeck, skip }
      };
    }

    if (step === 0) {
      if (openIds.length > 0 || !inCafeDeck) return null;
      return {
        key: '0:cafe',
        compact: false,
        target: getVisibleOnboardEl('#tabPuzzleBtn'),
        step,
        title: '① 사천성 1판만 깨 볼까요?',
        desc: '같은 그림 2개를 이으면 사라져요. 한 판만 클리어하면 원두와 골드가 들어와요!',
        primary: '🧩 지금 시작',
        secondary: '규칙 보기',
        actions: {
          primary: () => {
            AudioFX.click();
            openTutorialStep(3);
          },
          secondary: () => {
            AudioFX.click();
            openTutorialStep(2);
          },
          skip
        }
      };
    }

    if (step === 1) {
      if (onlyModal('menuModal')) {
        if (menuModalTab !== 'roast') {
          const tab = getVisibleOnboardEl('#menuTabRoastBtn');
          if (!tab) return null;
          return { key: '1:menu-tab', compact: true, target: tab, title: '👆 [로스팅] 탭을 눌러요', actions: {} };
        }
        const btn = getVisibleOnboardEl('#menuShopList [data-roast-menu]:not([disabled])');
        if (!btn) return null;
        return { key: '1:menu-roast', compact: true, target: btn, scroll: true, title: '👆 눌러서 +8잔 로스팅!', actions: {} };
      }
      if (openIds.length > 0 || !inCafeDeck) return null;
      const roastNeed = 15;
      if (st.beans < roastNeed) {
        return {
          key: '1:cafe-beans',
          compact: false,
          target: getVisibleOnboardEl('#tabPuzzleBtn'),
          step,
          title: '② 원두가 조금 모자라요',
          desc: `로스팅에는 🫘${roastNeed}개가 필요해요. 사천성을 한 판 더 깨면 모여요!`,
          primary: '🧩 사천성 가기',
          actions: { primary: goPuzzle, skip }
        };
      }
      return {
        key: '1:cafe',
        compact: false,
        target: getVisibleOnboardEl('#openMenuModalBtn'),
        step,
        title: '② 원두를 볶아 커피 재고 만들기',
        desc: '[메뉴]에서 아메리카노 +8잔을 볶아 두면 판매 가격이 2배가 돼요! (🫘15 사용)',
        primary: '☕ 메뉴 열기',
        actions: {
          primary: () => {
            AudioFX.click();
            renderMenuModal();
            openModal('menuModal');
          },
          skip
        }
      };
    }

    // step === 2 : 본채 1단계 건축
    const b1 = BUILDING_STAGES[1];
    if (onlyModal('buildModal')) {
      const buildBtn = getVisibleOnboardEl('#buildStageList [data-build-stage="1"]');
      if (buildBtn && !buildBtn.disabled) {
        return { key: '2:build-btn', compact: true, target: buildBtn, scroll: true, title: '👆 눌러서 건축 시작!', actions: {} };
      }
      const closeBtn = getVisibleOnboardEl('#buildModal [data-close-modal="buildModal"]');
      if (!closeBtn) return null;
      return { key: '2:build-short', compact: true, target: closeBtn, title: '자금이 모자라요! 닫고 사천성 1판 더', actions: {} };
    }
    if (openIds.length > 0 || !inCafeDeck) return null;
    if (b1 && (st.beans < b1.beanCost || st.gold < b1.goldCost)) {
      return {
        key: '2:cafe-short',
        compact: false,
        target: getVisibleOnboardEl('#tabPuzzleBtn'),
        step,
        title: '③ 건축 자금을 모아요',
        desc: `🫘${b1.beanCost} · 🪙${b1.goldCost}G 가 필요해요. (보유 🫘${Math.floor(st.beans)} · 🪙${Math.floor(st.gold)}G) 사천성을 한 판 더!`,
        primary: '🧩 사천성 가기',
        actions: { primary: goPuzzle, skip }
      };
    }
    return {
      key: '2:cafe',
      compact: false,
      target: getVisibleOnboardEl('#openBuildModalBtn'),
      step,
      title: '③ 본채 1단계 건축하기',
      desc: '[건축]에서 미니 브루 컨테이너를 지으면 나만의 첫 가게가 완성돼요!',
      primary: '🏗️ 건축 열기',
      actions: {
        primary: () => {
          AudioFX.click();
          renderBuildModal();
          openModal('buildModal');
        },
        skip
      }
    };
  }

  function renderOnboardCoach(plan) {
    const el = ensureOnboardCoachEl();
    onboardActions = plan.actions || {};
    if (onboardRenderKey !== plan.key) {
      onboardRenderKey = plan.key;
      el.className = `onboard-coach${plan.compact ? ' is-compact' : ''}`;
      if (plan.compact) {
        el.innerHTML = `<div class="oc-title">${plan.title}</div><span class="oc-finger" aria-hidden="true"></span>`;
      } else {
        const dots = [0, 1, 2].map((i) => `<i class="oc-dot${i < plan.step ? ' is-done' : ''}${i === plan.step ? ' is-now' : ''}"></i>`).join('');
        el.innerHTML = `
          <div class="oc-head"><span class="oc-badge">첫 3분 가이드 ${plan.step + 1}/3</span><span class="oc-dots" aria-hidden="true">${dots}</span><button type="button" class="oc-skip" data-ob-act="skip">건너뛰기</button></div>
          <div class="oc-title">${plan.title}</div>
          <p class="oc-desc">${plan.desc}</p>
          <div class="oc-actions">
            <button type="button" class="oc-btn is-primary" data-ob-act="primary">${plan.primary}</button>
            ${plan.secondary ? `<button type="button" class="oc-btn" data-ob-act="secondary">${plan.secondary}</button>` : ''}
          </div>
          <span class="oc-finger" aria-hidden="true"></span>`;
      }
    }
    el.classList.add('is-on');
    setOnboardGlow(plan.target);

    if (plan.target && plan.scroll && onboardScrollKey !== plan.key) {
      onboardScrollKey = plan.key;
      try {
        plan.target.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } catch (_) {
        plan.target.scrollIntoView();
      }
    }
    positionOnboardCoach(el, plan);
  }

  // 말풍선을 대상 버튼 위(공간 부족 시 아래)에 배치하고 .app-viewport 폭 안으로 clamp (360px 잘림 방지)
  function positionOnboardCoach(el, plan) {
    const vpEl = document.querySelector('.app-viewport');
    const vp = vpEl ? vpEl.getBoundingClientRect() : { left: 0, right: window.innerWidth, width: window.innerWidth };
    const margin = 8;
    const width = Math.max(220, Math.min(vp.width - margin * 2, plan.compact ? 250 : 330));
    el.style.width = `${width}px`;
    const h = el.offsetHeight;
    const vh = window.innerHeight;
    const fingerRoom = 34;

    if (!plan.target) {
      const hud = document.querySelector('.top-hud');
      const hudBottom = hud && !hud.closest('.hidden') ? hud.getBoundingClientRect().bottom : 56;
      el.style.left = `${Math.round(vp.left + (vp.width - width) / 2)}px`;
      el.style.top = `${Math.round(Math.min(vh - h - margin, hudBottom + 8))}px`;
      el.dataset.pos = 'none';
      return;
    }

    const tr = plan.target.getBoundingClientRect();
    const cx = tr.left + tr.width / 2;
    const left = Math.max(vp.left + margin, Math.min(cx - width / 2, vp.right - margin - width));
    const aboveTop = tr.top - h - fingerRoom;
    const placeAbove = aboveTop >= 52;
    let top = placeAbove ? aboveTop : tr.bottom + fingerRoom;
    top = Math.max(margin, Math.min(top, vh - h - margin));
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
    el.dataset.pos = placeAbove ? 'above' : 'below';
    const fingerX = Math.max(22, Math.min(cx - left, width - 22));
    el.style.setProperty('--oc-finger-x', `${Math.round(fingerX)}px`);
  }

  function refreshOnboardingGuide() {
    if (!State || typeof State.getOnboardingStep !== 'function') return;
    // 초반(Stage 1~5) 단계적 로비 오픈 중에는 글자 위주 3단계 가이드를 숨기고 [사천성 시작] 버튼에만 집중
    if (isEarlyLobbyLockedNow()) {
      document.body.classList.remove('is-onboarding');
      hideOnboardCoach();
      return;
    }
    const active = isOnboardingActive();
    document.body.classList.toggle('is-onboarding', active);
    if (!active) {
      hideOnboardCoach();
      return;
    }
    const step = advanceOnboardingProgress();
    if (step >= ONBOARD_DONE_STEP) return;
    const plan = buildOnboardPlan(step);
    if (!plan) {
      hideOnboardCoach();
      return;
    }
    renderOnboardCoach(plan);
  }

  function scheduleOnboardingRefresh() {
    if (onboardRaf) return;
    onboardRaf = requestAnimationFrame(() => {
      onboardRaf = 0;
      refreshOnboardingGuide();
    });
  }

  setInterval(refreshOnboardingGuide, 600);
  window.addEventListener('resize', () => {
    syncHudHeightVar();
    scheduleOnboardingRefresh();
  });
  window.addEventListener('orientationchange', syncHudHeightVar);
  document.addEventListener('scroll', scheduleOnboardingRefresh, true);

  function setGuideSlide(idx) {
    const safeIdx = Math.max(0, Math.min(2, Number(idx) || 0));
    guideSlideIdx = safeIdx;
    document.querySelectorAll('#gameGuideModal .guide-tab-btn').forEach((btn) => {
      const active = Number(btn.dataset.guideSlide) === safeIdx;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('#gameGuideModal .guide-slide-pane').forEach((pane) => {
      const active = Number(pane.dataset.guidePane) === safeIdx;
      pane.classList.toggle('hidden', !active);
    });
    const prevBtn = $('guidePrevBtn');
    const nextBtn = $('guideNextBtn');
    if (prevBtn) {
      prevBtn.disabled = safeIdx === 0;
    }
    if (nextBtn) {
      nextBtn.textContent = safeIdx >= 2 ? '확인했어요! ☕' : '다음 ▶';
    }
  }

  function openGameGuideModal(initialSlide = 0) {
    const modal = $('gameGuideModal');
    if (!modal) return;
    const wasRunningPuzzle = Boolean(
      activeTab === 'puzzle' &&
      !inTitleScreen &&
      Puzzle &&
      Puzzle.board &&
      !Puzzle.paused &&
      Puzzle.board.remainingTiles > 0
    );
    if (wasRunningPuzzle) {
      Puzzle.setPaused(true);
      guidePausedPuzzle = true;
    }
    setGuideSlide(initialSlide);
    modal.classList.remove('hidden');
    syncCanvasPowerState();
  }

  function closeGameGuideModal() {
    closeModal('gameGuideModal');
  }

  // 1) 데크 7단계 건축 모달 (Stage 0 -> Stage 6: 푸드트럭 3대 & 2층 루프탑 테라스 컨테이너)
  function renderBuildModal() {
    const st = State.get();
    const totalStages = BUILDING_STAGES.length;
    $('buildStageList').innerHTML = BUILDING_STAGES.map((b) => {
      const isDone = st.buildingStage >= b.stage;
      const isNext = st.buildingStage + 1 === b.stage;
      const canAfford = isNext && st.beans >= b.beanCost && st.gold >= b.goldCost;
      const stepNum = b.stage + 1;
      const vibeTxt =
        b.stage >= 5
          ? `분위기 +${b.stepVibeGain}✨ 추가 (누적 +${b.interiorBonus}✨) · 기본 수용 ${b.maxSeatsBase}명`
          : `분위기 +${b.interiorBonus}✨ · 기본 수용 ${b.maxSeatsBase}명`;
      const costTxt =
        b.beanCost > 0
          ? `🫘 ${b.beanCost.toLocaleString()} + 🪙 ${b.goldCost.toLocaleString()}G`
          : `🪙 ${b.goldCost.toLocaleString()}G (${formatKoreanGold(b.goldCost)})`;

      return `
        <article class="list-card ${isDone ? 'done' : isNext ? '' : 'locked'} ${b.stage >= 5 ? 'build-flagship-card' : ''}">
          <div class="lc-top">
            <span class="lc-title">[${stepNum}/${totalStages}단계] ${b.name}</span>
            <span class="lc-tag ${isDone ? 'ok' : ''}">${isDone ? '완공' : isNext ? '다음 건축' : '잠금'}</span>
          </div>
          <p class="lc-desc">${b.desc}</p>
          ${b.buffSummary ? `<div class="build-buff-pill">✨ ${b.buffSummary}</div>` : ''}
          <div class="lc-meta">${vibeTxt}</div>
          ${
            isNext
              ? `<div class="lc-btn-row">
                   <button class="lc-btn" data-build-stage="${b.stage}" ${canAfford ? '' : 'disabled'}>
                     🏗️ ${b.stage >= 5 ? '증축 시작' : '건축 시작'} (${costTxt})
                   </button>
                 </div>`
              : ''
          }
        </article>`;
    }).join('');

    $('buildStageList').querySelectorAll('[data-build-stage]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetStage = Number(btn.getAttribute('data-build-stage'));
        const b = BUILDING_STAGES[targetStage];
        const s = State.get();
        if (s.buildingStage + 1 !== targetStage) return;
        if (s.beans < b.beanCost || s.gold < b.goldCost) {
          showToast('원두 또는 골드가 부족해요!');
          return;
        }
        s.beans -= b.beanCost;
        s.gold -= b.goldCost;
        s.buildingStage = targetStage;
        if (targetStage === 6) {
          s.secondFloorSeenUnlock = false;
        }
        State.save({ immediate: true });

        closeModal('buildModal');
        switchTab('cafe');
        if (targetStage >= 5) {
          AudioFX.gachaSsrFanfare();
          launchGoldenConfetti();
        } else {
          AudioFX.buildFanfare();
        }
        Cafe.triggerBuildBounce();
        const card = $('deckCanvasCard');
        card.classList.remove('building-thump');
        void card.offsetWidth;
        card.classList.add('building-thump');
        if (targetStage === 6) {
          showToast('🎉 [7/7단계] 2층 루프탑 컨테이너 & 트럭 3대 완성! [🏠 내부 바 → 🌤️ 2층 테라스 라운지]가 해금되었어요!');
        } else if (targetStage === 5) {
          showToast('🚚 [6/7단계] 커피부릉 듀얼 스테이션 완성! 2호 브런치 서포트카가 합류했어요!');
        } else {
          showToast(`🏗️ 쿵! [${b.name}] 완공을 축하합니다!`);
        }
        syncHud();
        Events.syncTruckBar();
      Events.syncRoastMiniUI();
        if (Account) Account.scheduleAutoSave();
        if (Ranking) Ranking.syncMyScore({ force: false });
      });
    });
  }

  // 1-B) 골드 기반 데크 부지 확장 모달 (Lv.1: 14x14 ~ Lv.5: 30x30)
  function renderExpandModal() {
    const st = State.get();
    const listEl = $('expandStageList');
    if (!listEl) return;

    listEl.innerHTML = GAME_CONFIG.DECK_EXPANSIONS.map((d) => {
      const isDone = st.deckLevel >= d.level;
      const isNext = st.deckLevel + 1 === d.level;
      const canAfford = isNext && st.gold >= d.cost;

      return `
        <article class="list-card ${isDone ? 'done' : isNext ? '' : 'locked'}">
          <div class="lc-top">
            <span class="lc-title">Lv.${d.level} · ${d.gridSize}×${d.gridSize} 우드 데크</span>
            <span class="lc-tag ${isDone ? 'ok' : ''}">${isDone ? (st.deckLevel === d.level ? '현재 크기' : '확장 완료') : isNext ? '다음 확장' : '잠금'}</span>
          </div>
          <p class="lc-desc">${d.desc}</p>
          <div class="lc-meta">부지 면적 ${d.gridSize * d.gridSize}칸 · 권장 카메라 배율 ${Math.round(d.defaultZoom * 100)}%${d.cost > 0 ? ` · 골드 전용 ${d.cost.toLocaleString()}G` : ' · 기본 제공'}</div>
          ${
            isNext
              ? `<div class="lc-btn-row">
                   <button class="lc-btn" data-expand-level="${d.level}" ${canAfford ? '' : 'disabled'}>
                     📐 ${d.gridSize}×${d.gridSize}로 땅 확장 (🪙 ${d.cost.toLocaleString()}G)
                   </button>
                 </div>`
              : ''
          }
        </article>`;
    }).join('');

    listEl.querySelectorAll('[data-expand-level]').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeModal('expandModal');
        switchTab('cafe');
        Cafe.tryExpandDeck();
        syncHud();
        if (Account) Account.scheduleAutoSave();
      });
    });
  }

  // ==================== SSR 당첨 전체 화면 황금 폭죽 컨페티 ====================
  function launchGoldenConfetti() {
    const canvas = $('confettiCanvas');
    if (!canvas) return;
    canvas.classList.remove('hidden');
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');

    const colors = ['#FFD43B', '#FFE885', '#FF7BA9', '#FFFDF7', '#FFA94D', '#74C0FC'];
    const parts = Array.from({ length: 105 }, () => {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * 1.45;
      const spd = 280 + Math.random() * 440;
      return {
        x: w * (0.2 + Math.random() * 0.6),
        y: h * 0.68,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 120,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 10,
        sw: 7 + Math.random() * 7,
        sh: 4 + Math.random() * 4,
        color: colors[Math.floor(Math.random() * colors.length)]
      };
    });

    const start = performance.now();
    const duration = 2600;
    let prev = start;

    if (confettiRaf) cancelAnimationFrame(confettiRaf);
    const frame = (now) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const t = (now - start) / duration;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      parts.forEach((p) => {
        p.vy += 680 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vRot * dt;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - 0.65) / 0.35);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.sw / 2, -p.sh / 2, p.sw, p.sh);
        ctx.restore();
      });
      ctx.restore();

      if (t < 1) {
        confettiRaf = requestAnimationFrame(frame);
      } else {
        canvas.classList.add('hidden');
        confettiRaf = null;
      }
    };
    confettiRaf = requestAnimationFrame(frame);
  }

  function renderStarString(stars) {
    const filled = Math.max(0, Math.min(5, Number(stars) || 0));
    return '★'.repeat(filled) + '☆'.repeat(5 - filled);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // 주간 한정판(SSR) 전용 [칭호] 닉네임 ★N 네임플레이트 HTML 빌더 (모달·결과·보관함 공용)
  function renderNameplateBadgeHtml(item, stars = 1, compact = false) {
    if (!item || !item.isLimited) return '';
    const stCount = Math.max(1, Math.min(5, Number(stars) || 1));
    const isMax = stCount >= 5;
    const title = escapeHtml(item.titleTag || '한정SSR');
    const nick = escapeHtml(State.getSpecialDisplayName(item.id) || item.nickname || item.shortName);
    const crown = isMax ? '👑 ' : '';
    const color = item.badgeColor || '#D97706';
    return `
      <span class="nameplate-badge ${compact ? 'compact' : ''} ${isMax ? 'is-max-star' : ''}">
        <span class="np-title" style="background:${color}">${title}</span>
        <span class="np-name">${crown}${nick}</span>
        <span class="np-star">★${stCount}</span>
      </span>`;
  }

  let inspectingSpecialId = null;

  function openSpecialInspectModal(itemId, openRenameImmediately = false) {
    const item = ALL_FURNITURE_MAP[itemId];
    if (!item || !item.isLimited) return;
    inspectingSpecialId = itemId;
    const owned = State.getOwnedSpecial(itemId);
    const stars = owned ? owned.stars : 1;
    const mult = owned ? owned.multiplier : 1.0;

    $('inspectModalTitle').textContent = `${item.icon} ${item.name}`;
    $('inspectSpecialNameplate').innerHTML = renderNameplateBadgeHtml(item, stars, false);
    $('inspectSpecialStars').innerHTML = owned
      ? `<span class="star-badge-gold">${renderStarString(stars)}</span> · 보유 ${owned.count}개 · 효과 <strong>${mult}x</strong>${stars >= 5 ? ' (👑 만렙 황금 오라!)' : ''}`
      : '주간 한정 SSR 구조물';
    $('inspectSpecialBuff').textContent = `${item.buffLabel} — ${item.desc}`;

    const renameBox = $('inspectRenameBox');
    const input = $('inspectNicknameInput');
    input.value = (owned && owned.customNickname) || '';
    input.placeholder = `${item.nickname || item.shortName} (최대 10자)`;
    renameBox.classList.toggle('hidden', !openRenameImmediately);

    openModal('specialInspectModal');
    Cafe.renderSpecialPreview($('inspectSpecialCanvas'), itemId, stars);
    if (openRenameImmediately) {
      setTimeout(() => input.focus(), 60);
    }
  }

  // ==================== 주간 한정 캡슐 가챠 & 스탬프 교환소 ====================
  function syncGachaCountdown() {
    const el = $('gachaCountdownText');
    if (el) {
      const info = getWeeklyPickupInfo();
      el.textContent = info.countdownText;
    }
    const dailyEl = $('gachaDailyStatusNote');
    const gm = $('gachaModal');
    if (dailyEl && gm && !gm.classList.contains('hidden')) {
      const prevDateKey = State.get().gachaDaily && State.get().gachaDaily.dateKey;
      const pricing = State.getGachaPricingInfo();
      if (prevDateKey && State.get().gachaDaily && State.get().gachaDaily.dateKey !== prevDateKey) {
        renderGachaModal();
        return;
      }
      dailyEl.textContent =
        `오늘 골드 뽑기 ${pricing.goldPulls}/${pricing.dailyGoldPullLimit}뽑 · 무료권 ${pricing.freeTickets}장 · ${pricing.resetAtText} 후 초기화`;
    }
  }

  function setGachaTab(tab) {
    gachaModalTab = tab;
    const isPull = tab === 'pull';
    $('gachaTabPullBtn').classList.toggle('active', isPull);
    $('gachaTabStampBtn').classList.toggle('active', !isPull);
    $('gachaPullView').classList.toggle('hidden', !isPull);
    $('gachaStampView').classList.toggle('hidden', isPull);
    if (!isPull) renderStampShop();
  }

  function renderGachaModal() {
    const st = State.get();
    const gs = st.gachaState;
    const cfg = GAME_CONFIG.GACHA;
    const pickup = getWeeklyPickupInfo();
    const item = pickup.item;
    const owned = State.getOwnedSpecial(item.id);

    syncGachaCountdown();

    $('gachaWeekLabel').textContent =
      item.id === 'statue_week2_dahee'
        ? '🏆 2주차 챔피언 기념 한정 SSR · 3.5%'
        : item.id === 'champion_boss_dahee'
          ? '👑 지난주 1위 기념 한정 SSR · 3.5%'
          : `Week ${pickup.poolIndex + 1} 픽업 한정 SSR · 3.5%`;
    $('gachaPickupName').textContent = `${item.name} (${item.spanR}×${item.spanC})`;
    $('gachaPickupNameplate').innerHTML = renderNameplateBadgeHtml(item, owned ? owned.stars : 1, true);
    $('gachaPickupBuff').textContent = item.buffLabel;
    $('gachaPickupOwned').innerHTML = owned
      ? `<span class="star-badge-gold">${renderStarString(owned.stars)}</span> 보유 중 (${owned.count}개 · 효과 <strong>${owned.multiplier}x</strong>${owned.nextThreshold ? ` · 다음 성급 ${owned.count}/${owned.nextThreshold}` : ' · MAX 황금 오라!'})`
      : '미보유 · 첫 획득 시 ★1 해금 → 중복 시 ★5(2.5배 + 황금 오라) 승급!';
    $('gachaPickupStarTag').textContent = owned ? `★${owned.stars} 보유` : 'SSR 한정';

    // 픽업 구조물 프리뷰: 전용 스프라이트 구조물은 고해상도 누끼 캔버스로, 기본 구조물은 레이어드 SVG로 렌더
    const pickupSvgWrap = $('gachaPickupSvgWrap');
    const pickupCanvas = $('gachaPickupCanvas');
    if (!item.useCanvasPickupPreview && pickupSvgWrap && window.CBSvgAssets && window.CBSvgAssets.getStructureArt) {
      pickupSvgWrap.innerHTML = window.CBSvgAssets.getStructureArt(item.id, owned ? owned.stars : 1);
      pickupSvgWrap.classList.remove('hidden');
      if (pickupCanvas) pickupCanvas.classList.add('hidden');
    } else if (pickupCanvas) {
      if (pickupSvgWrap) pickupSvgWrap.classList.add('hidden');
      pickupCanvas.classList.remove('hidden');
      Cafe.renderSpecialPreview(pickupCanvas, item.id, owned ? owned.stars : 1);
    }

    const remainPity = Math.max(1, cfg.pityLimit - gs.pityCount);
    const pricing = State.getGachaPricingInfo();
    const freeTix = pricing.freeTickets;
    const pieces = Math.max(0, Math.floor(Number(st.gachaStampPiece) || 0));
    const perStamp = cfg.stampPiecesPerStamp || 5;
    const piecePct = Math.min(100, Math.round((pieces / perStamp) * 100));

    $('gachaPityText').innerHTML = `🎯 확정 획득까지 <strong>${remainPity}회</strong> (${gs.pityCount}/${cfg.pityLimit})`;
    $('gachaPityFill').style.width = `${Math.min(100, (gs.pityCount / cfg.pityLimit) * 100)}%`;
    $('gachaMyGold').textContent = freeTix > 0
      ? `🎟️${freeTix}장 · ${Math.floor(st.gold).toLocaleString()}G`
      : `${Math.floor(st.gold).toLocaleString()}G`;
    $('gachaStampPill').textContent = gs.stamps;
    if ($('gachaPullStampCount')) $('gachaPullStampCount').textContent = `${gs.stamps}개`;
    if ($('gachaPullPieceText')) $('gachaPullPieceText').textContent = `🔸 스탬프 조각 (${pieces} / ${perStamp})`;
    if ($('gachaPullPieceFill')) $('gachaPullPieceFill').style.width = `${piecePct}%`;

    // 1) 1회 뽑기 버튼 (무료 뽑기권 최우선 차감, 레벨 연동 단가)
    const pull1Btn = $('gachaPull1Btn');
    const isOneLimitReached = pricing.goldPullsLeft < 1;
    pull1Btn.classList.toggle('gacha-btn-free', freeTix > 0);
    if ($('gachaPull1Label')) {
      $('gachaPull1Label').textContent = freeTix > 0
        ? '🎟️ 무료 1회 뽑기'
        : isOneLimitReached
          ? '한도 소진 (1회)'
          : '🎰 1회 뽑기';
    }
    if ($('gachaPull1Cost')) {
      $('gachaPull1Cost').textContent = freeTix > 0
        ? `(보유 ${freeTix}장)`
        : `🪙 ${pricing.singleCost.toLocaleString()}G`;
    }

    // 2) 10회 연속 뽑기 버튼 (주간 첫 10회 20,000G 특가 / 레벨 연동 10연차 / 무료권 10연차 / 일일 20뽑 한도)
    const pull10Btn = $('gachaPull10Btn');
    const isTenLimitReached = pricing.goldPullsLeft < 10 || pricing.isDailyLimitReached;
    const isSpecial = pricing.isWeeklySpecialAvailable && !isTenLimitReached && freeTix <= 0;
    pull10Btn.classList.toggle('gacha-btn-special', isSpecial);
    pull10Btn.classList.toggle('gacha-btn-free', freeTix > 0);
    if ($('gachaPull10Badge')) $('gachaPull10Badge').classList.toggle('hidden', !isSpecial);

    const pull10LabelEl = $('gachaPull10Label');
    const pull10SubEl = $('gachaPull10Sub');
    if (isTenLimitReached) {
      if (pull10LabelEl) pull10LabelEl.textContent = '한도 소진 · 무료권으로 뽑기';
      if (pull10SubEl) {
        pull10SubEl.textContent = freeTix > 0
          ? `(무료권 1장 사용 · 보유 ${freeTix}장)`
          : '(내일 00시 한도 초기화)';
      }
    } else if (freeTix > 0) {
      if (pull10LabelEl) pull10LabelEl.textContent = '🎟️ 무료 10회 연속 뽑기';
      if (pull10SubEl) pull10SubEl.textContent = `(무료권 1장 · 보유 ${freeTix}장 · SR+ 확정)`;
    } else {
      if (pull10LabelEl) pull10LabelEl.textContent = '✨ 10회 연속 뽑기';
      if (pull10SubEl) {
        pull10SubEl.textContent = pricing.isWeeklySpecialAvailable
          ? '(주 1회 한정 · SR+ 확정)'
          : '(10%↓ · SR+ 확정)';
      }
    }

    if ($('gachaPull10Cost')) {
      if (freeTix > 0) {
        $('gachaPull10Cost').innerHTML =
          `🎟️ 무료권 1장 <small class="gacha-next-cost">기준 🪙 ${pricing.tenCost.toLocaleString()}G</small>`;
      } else if (pricing.isWeeklySpecialAvailable) {
        $('gachaPull10Cost').innerHTML =
          `<del class="gacha-strike">${pricing.tenRegularCost.toLocaleString()}G</del> 🪙 ${pricing.tenCost.toLocaleString()}G <small class="gacha-next-cost">다음 ${pricing.tenCostNext.toLocaleString()}G</small>`;
      } else {
        $('gachaPull10Cost').innerHTML =
          `🪙 ${pricing.tenCost.toLocaleString()}G <small class="gacha-next-cost">다음 ${pricing.tenCostNext.toLocaleString()}G</small>`;
      }
    }

    if ($('gachaLevelPriceNote')) {
      $('gachaLevelPriceNote').textContent = `카페 Lv.${pricing.level} 기준 단가`;
    }
    if ($('gachaDailyStatusNote')) {
      $('gachaDailyStatusNote').textContent =
        `오늘 골드 뽑기 ${pricing.goldPulls}/${pricing.dailyGoldPullLimit}뽑 · 무료권 ${freeTix}장 · ${pricing.resetAtText} 후 초기화`;
    }
    if ($('gachaLimitReasonNote')) {
      const showLimitReason = isTenLimitReached && freeTix <= 0;
      $('gachaLimitReasonNote').classList.toggle('hidden', !showLimitReason);
    }
    if ($('gachaWeeklySpecialNote')) {
      $('gachaWeeklySpecialNote').classList.toggle('hidden', pricing.isWeeklySpecialAvailable);
    }

    // 한도 도달 시 무료권이 있으면 티켓 결제 활성, 무료권도 없으면 비활성
    pull1Btn.disabled =
      gachaSpinning || (freeTix <= 0 && (isOneLimitReached || st.gold < pricing.singleCost));
    pull10Btn.disabled =
      gachaSpinning || (freeTix <= 0 && (isTenLimitReached || st.gold < pricing.tenCost));

    setGachaTab(gachaModalTab);
  }

  function runGachaPull(times) {
    if (gachaSpinning) return;
    const res = State.pullGacha(times);
    if (!res.ok) {
      AudioFX.wrong();
      showToast(res.reason);
      return;
    }

    // 주간 특가 사용 및 가챠 결과 즉시 클라우드 자동 저장 예약 (중복 악용 방지)
    if (Account) Account.scheduleAutoSave();

    gachaSpinning = true;
    const machine = $('capsuleMachine');
    machine.classList.add('is-spinning');
    $('gachaPull1Btn').disabled = true;
    $('gachaPull10Btn').disabled = true;
    $('gachaResultArea').classList.add('hidden');
    AudioFX.gachaRoll();
    syncHud();

    setTimeout(() => {
      gachaSpinning = false;
      machine.classList.remove('is-spinning');
      renderGachaModal();
      syncHud();

      if (res.hasSsr) {
        AudioFX.gachaSsrFanfare();
        launchGoldenConfetti();
        showToast('🎉 대박!! 이번 주 한정 SSR 구조물 당첨!! ✨ 한정판 보관함에서 배치해 보세요!');
      } else if (res.hasSr) {
        AudioFX.gachaSrPop();
        showToast('✨ 희귀 SR 보상을 획득했어요!');
      } else {
        AudioFX.coin();
      }

      $('gachaResultTitle').textContent =
        res.count === 10
          ? (res.hasSsr ? '🌟 10회 뽑기 결과 — 한정 SSR 대박 당첨!' : '🎉 10회 연속 뽑기 결과!')
          : (res.hasSsr ? '🌟 한정 SSR 당첨!' : '🎁 캡슐 개봉 결과!');

      const grid = $('gachaResultGrid');
      grid.innerHTML = res.results
        .map((entry, idx) => {
          const it = entry.item;
          const isSpecialPreview = Boolean(it.isSpecial);
          const nameplateHtml = it.isLimited
            ? `<div class="card-nameplate-slot">${renderNameplateBadgeHtml(it, entry.newStars || 1, true)}</div>`
            : `<strong class="gacha-slot-name">${it.shortName || it.name}</strong>`;
          return `
            <div class="gacha-slot rarity-${entry.rarity}" style="animation-delay: ${idx * 85}ms">
              <div class="gacha-slot-ico">
                ${isSpecialPreview ? `<canvas data-slot-preview="${it.id}" data-slot-stars="${entry.newStars || 1}" width="54" height="50"></canvas>` : it.icon}
              </div>
              <div class="gacha-slot-meta">
                <span class="gacha-rarity-pill ${entry.rarity}">${entry.rarity}</span>
                ${nameplateHtml}
                <span class="gacha-slot-sub">${entry.detailText}</span>
              </div>
            </div>`;
        })
        .join('');

      // 결과 카드 안의 한정판/가구 미니 캔버스 프리뷰 즉시 렌더
      grid.querySelectorAll('canvas[data-slot-preview]').forEach((cv) => {
        Cafe.renderSpecialPreview(
          cv,
          cv.getAttribute('data-slot-preview'),
          Number(cv.getAttribute('data-slot-stars')) || 1
        );
      });

      $('gachaResultArea').classList.remove('hidden');
      $('gachaResultArea').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      if (Account) Account.scheduleAutoSave();
    }, 860);
  }

  function renderStampShop() {
    const st = State.get();
    const gs = st.gachaState;
    const cfg = GAME_CONFIG.GACHA;
    const cost = cfg.stampExchangeCost;
    const honorCost = cfg.honorStampExchangeCost || 10;
    const honorVibe = cfg.honorStampVibeBonus || 30;
    const plaqueLv = Math.max(0, Math.floor(Number(st.gachaHonorPlaqueLv) || 0));
    const pieces = Math.max(0, Math.floor(Number(st.gachaStampPiece) || 0));
    const perStamp = cfg.stampPiecesPerStamp || 5;
    const pickupId = getWeeklyPickupInfo().item.id;

    $('stampCountBig').textContent = `${gs.stamps}개`;
    $('gachaStampPill').textContent = gs.stamps;
    if ($('stampPieceShopText')) $('stampPieceShopText').textContent = `🔸 스탬프 조각 (${pieces} / ${perStamp})`;
    if ($('stampPieceShopFill')) $('stampPieceShopFill').style.width = `${Math.min(100, Math.round((pieces / perStamp) * 100))}%`;

    const ssrCardsHtml = WEEKLY_GACHA_POOL.map((item) => {
      const owned = State.getOwnedSpecial(item.id);
      const isMax = Boolean(owned && owned.stars >= 5);
      const canBuy = !isMax && gs.stamps >= cost;
      const isThisWeek = item.id === pickupId;

      return `
        <article class="list-card ${isMax ? 'done' : ''}">
          <div class="special-card-row">
            <div class="special-thumb-box">
              <canvas data-stamp-preview="${item.id}" data-stamp-stars="${owned ? owned.stars : 1}" width="84" height="76"></canvas>
            </div>
            <div style="flex:1;min-width:0;">
              <div class="lc-top">
                <span class="lc-title">${item.name}</span>
                <span class="lc-tag ${isThisWeek ? 'ok' : ''}">${isThisWeek ? '이번 주' : '복각 SSR'}</span>
              </div>
              <div class="card-nameplate-slot">${renderNameplateBadgeHtml(item, owned ? owned.stars : 1, true)}</div>
              <p class="lc-desc">${item.buffLabel}</p>
              <div class="lc-meta">${owned ? `<span class="star-badge-gold">${renderStarString(owned.stars)}</span> 보유 (${owned.count}개 · ${owned.multiplier}x)` : '미보유 · 명함 교환 시 즉시 ★1 해금'}</div>
            </div>
          </div>
          <div class="lc-btn-row">
            <button class="lc-btn" data-exchange-stamp="${item.id}" ${canBuy ? '' : 'disabled'}>
              ${isMax ? '🌟 ★5 만렙 달성 완료!' : `🏅 황금 스탬프 ${cost}개로 교환`}
            </button>
          </div>
        </article>`;
    }).join('');

    const canHonor = gs.stamps >= honorCost;
    const honorCardHtml = `
      <article class="list-card stamp-honor-card">
        <div class="lc-top">
          <span class="lc-title">✨ 진안고원 명예 로스터리 현판 강화</span>
          <span class="lc-tag ok">무한 교환 · Lv.${plaqueLv}</span>
        </div>
        <p class="lc-desc">복각 SSR을 모두 졸업한 오너님도 황금 스탬프를 모아 매장 영구 분위기와 명예 후원 배지를 끝없이 높일 수 있어요!</p>
        <div class="lc-meta">누적 영구 보너스: <strong>✨ 분위기 +${plaqueLv * honorVibe}</strong> · 명예 랭킹 배지 +${plaqueLv}단</div>
        <div class="lc-btn-row">
          <button class="lc-btn" type="button" data-exchange-stamp-honor="1" ${canHonor ? '' : 'disabled'}>
            🏅 황금 스탬프 ${honorCost}개로 교환 (✨ 영구 분위기 +${honorVibe} &amp; 명예 강화)
          </button>
        </div>
      </article>`;

    $('stampShopList').innerHTML = ssrCardsHtml + honorCardHtml;

    $('stampShopList').querySelectorAll('canvas[data-stamp-preview]').forEach((cv) => {
      Cafe.renderSpecialPreview(
        cv,
        cv.getAttribute('data-stamp-preview'),
        Number(cv.getAttribute('data-stamp-stars')) || 1
      );
    });

    $('stampShopList').querySelectorAll('[data-exchange-stamp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.getAttribute('data-exchange-stamp');
        const res = State.exchangeStampForSpecial(sid);
        if (!res.ok) {
          AudioFX.wrong();
          showToast(res.reason);
          return;
        }
        AudioFX.gachaSsrFanfare();
        launchGoldenConfetti();
        showToast(`🏅 스탬프 교환 완료! [${res.item.name}] ★${res.grant.newStars} 획득!`);
        renderGachaModal();
        renderStampShop();
        syncHud();
        if (Account) Account.scheduleAutoSave();
      });
    });

    $('stampShopList').querySelectorAll('[data-exchange-stamp-honor]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = State.exchangeStampForHonor();
        if (!res.ok) {
          AudioFX.wrong();
          showToast(res.reason);
          return;
        }
        AudioFX.gachaSsrFanfare();
        launchGoldenConfetti();
        showToast(`✨ 명예 로스터리 현판 Lv.${res.newLv} 달성! 매장 영구 분위기 +${res.vibeGain} 상승!`);
        renderGachaModal();
        renderStampShop();
        syncHud();
        if (Account) Account.scheduleAutoSave();
        if (Ranking) Ranking.syncMyScore({ force: false });
      });
    });
  }

  // 2) 꾸미기 상점 & ✨ 한정판 보관함 듀얼 탭 모달
  function setFurnitureModalTab(tab) {
    furnitureModalTab = tab;
    $('furnTabShopBtn').classList.toggle('active', tab === 'shop');
    $('furnTabSpecialBtn').classList.toggle('active', tab === 'special');
    renderFurnitureModal();
  }

  function renderFurnitureModal() {
    const st = State.get();
    const ownedSpecialCount = Object.keys((st.gachaState && st.gachaState.ownedSpecials) || {}).length;
    if ($('specialOwnedBadge')) $('specialOwnedBadge').textContent = ownedSpecialCount;

    const filterBarEl = $('furnitureFilterBar');
    if (furnitureModalTab === 'special') {
      if (filterBarEl) filterBarEl.classList.add('hidden');
      $('furnitureModalDesc').textContent =
        '주간 뽑기·스탬프 교환소에서 획득한 한정판 구조물 보관함입니다! 넓어진 데크에 자유롭게 배치·회수해 보세요.';

      const ownedItems = SPECIAL_ITEMS_LIST.filter((sp) => Boolean(State.getOwnedSpecial(sp.id)));
      if (ownedItems.length === 0) {
        $('furnitureShopList').innerHTML = `
          <article class="list-card">
            <div class="lc-top">
              <span class="lc-title">✨ 보유 중인 한정판 구조물이 아직 없어요</span>
            </div>
            <p class="lc-desc">하단 [🎰 주간 뽑기]에서 이번 주 한정 SSR 구조물과 희귀 SR 가구를 뽑아보세요!</p>
            <div class="lc-btn-row">
              <button class="lc-btn" id="emptyGoGachaBtn">🎰 주간 럭키 캡슐 뽑기 가기</button>
            </div>
          </article>`;
        const goBtn = $('emptyGoGachaBtn');
        if (goBtn) {
          goBtn.addEventListener('click', () => {
            closeModal('furnitureModal');
            AudioFX.click();
            renderGachaModal();
            openModal('gachaModal');
          });
        }
        return;
      }

      $('furnitureShopList').innerHTML = ownedItems.map((sp) => {
        const owned = State.getOwnedSpecial(sp.id);
        const placedList = st.placedFurniture.filter((p) => p.itemId === sp.id);
        const placedCount = placedList.length;
        const limit = sp.isLimited ? (sp.maxPlaceCount || 1) : Math.min(sp.maxPlaceCount || 3, owned.count);
        const canPlaceMore = placedCount < limit;
        const sizeTxt = `${sp.spanR || 1}×${sp.spanC || 1}`;
        const multTxt = `${owned.multiplier}x`;

        return `
          <article class="list-card ${placedCount > 0 ? 'done' : ''}">
            <div class="special-card-row">
              <div class="special-thumb-box">
                <canvas data-storage-preview="${sp.id}" data-storage-stars="${owned.stars}" width="84" height="76"></canvas>
              </div>
              <div style="flex:1;min-width:0;">
                <div class="lc-top">
                  <span class="lc-title">${sp.name}</span>
                  <span class="lc-tag ${placedCount > 0 ? 'ok' : ''}">${sp.rarity} · ${sizeTxt}</span>
                </div>
                ${sp.isLimited ? `<div class="card-nameplate-slot">${renderNameplateBadgeHtml(sp, owned.stars, true)}</div>` : ''}
                <div class="lc-meta">
                  <span class="star-badge-gold">${renderStarString(owned.stars)}</span>
                  (${owned.count}개 · 버프 <strong>${multTxt}</strong>${owned.stars >= 5 ? ' · ✨황금 오라!' : ''})
                </div>
                <p class="lc-desc">${sp.buffLabel}</p>
                <p class="lc-desc">배치 현황: ${placedCount}/${limit}개</p>
              </div>
            </div>
            <div class="lc-btn-row">
              <button class="lc-btn" data-place-special="${sp.id}" ${canPlaceMore ? '' : 'disabled'}>
                ${canPlaceMore ? '🟩 데크에 배치 (무료)' : '✅ 배치 중'}
              </button>
              ${
                sp.isLimited
                  ? `<button class="lc-btn alt" data-rename-special="${sp.id}">✏️ 애칭</button>`
                  : ''
              }
              ${
                placedCount > 0
                  ? `<button class="lc-btn alt" data-recall-uid="${placedList[placedList.length - 1].uid}">📦 회수</button>`
                  : ''
              }
            </div>
          </article>`;
      }).join('');

      $('furnitureShopList').querySelectorAll('canvas[data-storage-preview]').forEach((cv) => {
        Cafe.renderSpecialPreview(
          cv,
          cv.getAttribute('data-storage-preview'),
          Number(cv.getAttribute('data-storage-stars')) || 1
        );
      });

      $('furnitureShopList').querySelectorAll('[data-place-special]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const sid = btn.getAttribute('data-place-special');
          closeModal('furnitureModal');
          switchTab('cafe');
          Cafe.startPlaceNewFurniture(sid);
          AudioFX.click();
          showToast('✨ 데크 위 미리보기를 드래그하거나 [✅ 여기에 놓기]를 눌러 배치하세요!');
        });
      });

      $('furnitureShopList').querySelectorAll('[data-rename-special]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const sid = btn.getAttribute('data-rename-special');
          AudioFX.click();
          openSpecialInspectModal(sid, true);
        });
      });

      $('furnitureShopList').querySelectorAll('[data-recall-uid]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const uid = Number(btn.getAttribute('data-recall-uid'));
          if (State.recallPlacedFurniture(uid)) {
            AudioFX.click();
            renderFurnitureModal();
            syncHud();
            showToast('📦 한정판 구조물을 보관함으로 회수했어요!');
          }
        });
      });
      return;
    }

    const curGrid = State.getGridSize();
    $('furnitureModalDesc').textContent = `현재 데크 ${curGrid}×${curGrid} · 원하는 가구를 골라 데크 어디든 자유롭게 배치하세요! (땅을 넓힐수록 대형 존 해금)`;
    const filterDefs = [
      { id: 'all', label: '전체' },
      { id: 'seating', label: '좌석·테이블' },
      { id: 'zone', label: '대형 존(Zone)' },
      { id: 'landscape', label: '조경·울타리' },
      { id: 'signature', label: '포토·시그니처' }
    ];
    const filteredItems = FURNITURE_CATALOG.filter((f) => {
      if (furnitureShopFilter === 'all') return true;
      return f.shopCat === furnitureShopFilter;
    });

    // 해금된 구조물을 위쪽에, 데크 확장/건축 미해금 구조물은 하단에 깔끔하게 정렬
    const sortedItems = [...filteredItems].sort((a, b) => {
      const aDeckOk = !a.reqDeckGrid || curGrid >= a.reqDeckGrid;
      const bDeckOk = !b.reqDeckGrid || curGrid >= b.reqDeckGrid;
      const aUnlocked = st.buildingStage >= a.reqStage && aDeckOk;
      const bUnlocked = st.buildingStage >= b.reqStage && bDeckOk;
      if (aUnlocked !== bUnlocked) return aUnlocked ? -1 : 1;
      if (!aDeckOk && !bDeckOk) return (a.reqDeckGrid || 14) - (b.reqDeckGrid || 14);
      return 0;
    });

    const filterChipsHtml = filterDefs
      .map(
        (fd) => `
      <button type="button" class="furn-filter-chip ${furnitureShopFilter === fd.id ? 'active' : ''}" role="tab" aria-selected="${furnitureShopFilter === fd.id ? 'true' : 'false'}" data-furn-filter="${fd.id}">
        ${fd.label}
      </button>`
      )
      .join('');

    const cardsHtml = sortedItems.map((f) => {
      const deckUnlocked = !f.reqDeckGrid || curGrid >= f.reqDeckGrid;
      const stageUnlocked = st.buildingStage >= f.reqStage;
      const unlocked = deckUnlocked && stageUnlocked;
      const ownedCount = st.placedFurniture.filter((p) => p.itemId === f.id).length;
      const reachedMax = Boolean(f.maxCount && ownedCount >= f.maxCount);
      const canAfford = unlocked && !reachedMax && st.beans >= f.beanCost && st.gold >= f.goldCost;
      const sr = f.spanR || 1;
      const sc = f.spanC || 1;
      const sizeTxt = `${sr}×${sc}`;
      const isLarge = sr * sc >= 4;
      const countBadge = f.maxCount ? `${ownedCount}/${f.maxCount}개` : `배치 ${ownedCount}개`;
      const isSmallDiminishing = !f.isSpecial && !f.exemptDiminishing && sr === 1 && sc === 1 && ownedCount >= 10;

      const btnLabel = !deckUnlocked
        ? `🔒 데크 ${f.reqDeckGrid}×${f.reqDeckGrid} 확장 시 해금`
        : !stageUnlocked
          ? `🔒 ${f.reqStage}차 건축 후 해금`
          : reachedMax
            ? `✅ 최대 배치 완료 (${f.maxCount}개)`
            : `구매 후 데크 배치 (🫘 ${f.beanCost} + 🪙 ${f.goldCost.toLocaleString()}G)`;

      const statPills = [
        `<span class="furn-stat-pill is-vibe">✨ 분위기 +${f.interiorScore}</span>`,
        f.seats ? `<span class="furn-stat-pill is-seat">🪑 좌석 +${f.seats}명</span>` : '',
        f.salesBonus ? `<span class="furn-stat-pill is-gold">💰 단가 +${f.salesBonus}G</span>` : '',
        f.tipBonus ? `<span class="furn-stat-pill">💛 팁 +${Math.round(f.tipBonus * 100)}%</span>` : '',
        f.spawnSpeedBonusMs ? `<span class="furn-stat-pill">⚡ 방문속도 UP</span>` : '',
        f.effectTag ? `<span class="furn-stat-pill is-fx">${f.effectTag}</span>` : (f.isPhotoZone ? `<span class="furn-stat-pill is-fx">📸 2배 팁</span>` : '')
      ].filter(Boolean).join('');

      return `
        <article class="list-card ${unlocked ? (reachedMax ? 'done' : '') : 'locked'} ${f.id.startsWith('deco_zone_') ? 'is-new-deco' : ''}">
          <div class="lc-top">
            <span class="lc-title">${f.icon} ${f.name}</span>
            <div class="furn-badge-group">
              <span class="furn-size-badge ${isLarge ? 'is-large' : ''}">📐 ${sizeTxt}</span>
              ${f.themeLabel ? `<span class="furn-theme-badge">${f.themeLabel}</span>` : ''}
              <span class="lc-tag ${reachedMax ? 'ok' : ''}">${countBadge}</span>
            </div>
          </div>
          ${!deckUnlocked ? `<div class="furn-lock-badge">🔒 데크 ${f.reqDeckGrid}×${f.reqDeckGrid} 확장 시 해금 (현재 ${curGrid}×${curGrid})</div>` : ''}
          <p class="lc-desc">${f.desc}</p>
          <div class="furn-stat-row">${statPills}</div>
          ${isSmallDiminishing ? `<div class="furn-dim-note">⚠️ 동일 1×1 가구 10개 초과 배치 시, 11개째부터 분위기(✨) 효율이 50%로 감소합니다.</div>` : ''}
          ${!stageUnlocked ? `<div class="lc-desc">🏗️ ${f.reqStage}차 건축 후 해금</div>` : ''}
          <div class="lc-btn-row">
            <button class="lc-btn" data-place-furn="${f.id}" ${canAfford ? '' : 'disabled'}>
              ${btnLabel}
            </button>
          </div>
        </article>`;
    }).join('');

    if (filterBarEl) {
      filterBarEl.classList.remove('hidden');
      filterBarEl.innerHTML = filterChipsHtml;
    }
    $('furnitureShopList').innerHTML = filterBarEl
      ? cardsHtml
      : `<div class="furn-filter-bar" role="tablist" aria-label="가구 상점 카테고리 필터">${filterChipsHtml}</div>${cardsHtml}`;

    const filterScope = filterBarEl || $('furnitureShopList');
    filterScope.querySelectorAll('[data-furn-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        furnitureShopFilter = btn.getAttribute('data-furn-filter') || 'all';
        AudioFX.click();
        renderFurnitureModal();
        if ($('furnitureShopList')) $('furnitureShopList').scrollTop = 0;
      });
    });

    $('furnitureShopList').querySelectorAll('[data-place-furn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fid = btn.getAttribute('data-place-furn');
        closeModal('furnitureModal');
        switchTab('cafe');
        Cafe.startPlaceNewFurniture(fid);
        AudioFX.click();
        showToast('✨ 데크 위 미리보기를 드래그하거나 [✅ 여기에 놓기]를 눌러 배치하세요!');
      });
    });
  }

  // ==================== 데크 테마 시너지 & 도배 방지 밸런스 요약 모달 ====================
  function renderDeckSynergyModal() {
    if (!$('deckSynergyList') || !State.getDeckSynergyStatus) return;
    const ds = State.getDeckSynergyStatus();
    const activeParts = [];
    if (ds.vibeBonus > 0) activeParts.push(`✨분위기 +${ds.vibeBonus}`);
    if (ds.tipBonus > 0) activeParts.push(`💛팁 확률 +${Math.round(ds.tipBonus * 100)}%`);
    if (ds.tipPayoutMult > 0) activeParts.push(`🪙팁 보너스 +${Math.round(ds.tipPayoutMult * 100)}%`);
    if (ds.drinkPriceBonusPct > 0) activeParts.push(`☕음료 단가 +${Math.round(ds.drinkPriceBonusPct * 100)}%`);

    if ($('deckSynergySummaryDesc')) {
      $('deckSynergySummaryDesc').textContent = activeParts.length
        ? `현재 적용 중인 데크 시너지 보너스: ${activeParts.join(' · ')}`
        : '서로 다른 중·대형 구조물(2×2 이상)을 조합해 데크에 배치하면 영구 세트 보너스가 활성화됩니다!';
    }

    const setCardsHtml = ds.sets
      .map(
        (s) => `
      <article class="list-card ${s.active ? 'done' : ''}">
        <div class="lc-top">
          <span class="lc-title">${s.icon} ${s.name}</span>
          <span class="lc-tag ${s.active ? 'ok' : ''}">${s.active ? '✅ 시너지 발동 중!' : `${s.ownedCount}/${s.totalReq} 배치`}</span>
        </div>
        <div class="furn-stat-row">
          ${s.itemStates
            .map(
              (it) => `<span class="furn-stat-pill ${it.placed ? 'is-seat' : ''}">${it.placed ? '✅' : '⬜'} ${it.icon} ${it.name}</span>`
            )
            .join('')}
        </div>
        <div class="lc-meta">세트 효과: ${s.bonusLabel}</div>
      </article>`
      )
      .join('');

    const divCardHtml = `
      <article class="list-card ${ds.diversityTier ? 'done' : ''}">
        <div class="lc-top">
          <span class="lc-title">🌟 중·대형(2×2+) 구조물 컬렉터</span>
          <span class="lc-tag ${ds.diversityTier ? 'ok' : ''}">현재 ${ds.distinctLargeCount}종 배치</span>
        </div>
        <p class="lc-desc">
          서로 다른 2×2 이상 중·대형 구조물을 다양하게 배치할수록 영구 컬렉션 보너스가 누적됩니다!
        </p>
        <div class="lc-meta">
          ${
            ds.diversityTier
              ? `✅ 적용 중: ✨분위기 +${ds.diversityTier.vibeBonus} · 💛팁 +${Math.round(ds.diversityTier.tipBonus * 100)}%`
              : '3종 이상 배치 시 ✨분위기 +25 · 💛팁 +2% (5종 이상 시 ✨+65 · 💛+4%)'
          }
          ${ds.nextDiversityTier ? ` · 다음 목표: ${ds.nextDiversityTier.minTypes}종` : ''}
        </div>
      </article>`;

    const dimCardHtml = `
      <article class="list-card">
        <div class="lc-top">
          <span class="lc-title">⚖️ 소형 가구 다양성 밸런스</span>
          <span class="lc-tag ${ds.diminishedItems.length === 0 ? 'ok' : ''}">${ds.diminishedItems.length === 0 ? '✅ 100% 효율' : `${ds.diminishedItems.length}종 점감 중`}</span>
        </div>
        <p class="lc-desc">
          동일한 1×1 일반 가구를 10개 초과해 배치하면 11개째부터 분위기(✨) 추가 효율이 50%로 감소합니다.
          <strong>(단, 울타리·화단·화분·잔디 매트 등 조경류와 주간 한정판 구조물은 점감 제외!)</strong>
        </p>
        ${
          ds.diminishedItems.length > 0
            ? `<div class="furn-stat-row">${ds.diminishedItems
                .map((d) => `<span class="furn-stat-pill is-fx">${d.icon} ${d.name} ${d.count}개 (초과 ${d.reducedCopies}개 50%)</span>`)
                .join('')}</div>`
            : `<div class="lc-meta">현재 모든 배치 가구가 100% 최대 효율로 작동 중입니다!</div>`
        }
      </article>`;

    $('deckSynergyList').innerHTML = setCardsHtml + divCardHtml + dimCardHtml;
  }

  // ==================== 진안 특색 단골 손님 8종 도감 모달 ====================
  function renderRegularsModal() {
    if (!$('regularsCodexList') || !State.getRegularGuestCodex) return;
    const list = State.getRegularGuestCodex();
    const rb = State.getRegularGuestBuffs();

    const activeBuffTexts = [];
    if (rb.drinkPricePct > 0) activeBuffTexts.push(`☕ 음료 단가 +${Math.round(rb.drinkPricePct * 100)}%`);
    if (rb.tipBonus > 0) activeBuffTexts.push(`💛 팁 확률 +${Math.round(rb.tipBonus * 100)}%`);
    if (rb.vibeBonus > 0) activeBuffTexts.push(`✨ 분위기 +${rb.vibeBonus}`);
    if (rb.idleGoldBonus > 0) activeBuffTexts.push(`🪙 방치 매출 +${rb.idleGoldBonus}G`);
    if (rb.puzzleBeanFlat > 0) activeBuffTexts.push(`🫘 퍼즐 원두 +${rb.puzzleBeanFlat}개`);

    if ($('regularsSummaryCard')) {
      $('regularsSummaryCard').innerHTML = `
        <div class="reg-sum-row">
          <span>발견 단골 <strong>${rb.discoveredCount} / ${rb.totalCount}종</strong></span>
          <span>★3 친밀도 달성 <strong>${rb.maxStarCount} / ${rb.totalCount}종</strong></span>
        </div>
        <div class="reg-sum-buffs">
          ${
            activeBuffTexts.length > 0
              ? `✅ 적용 중인 영구 보너스: ${activeBuffTexts.join(' · ')}`
              : '💡 데크 위 손님 머리 위 반짝이는 배지(💛 팁! / 🫘 원두 선물! / 📸 포토 칭찬!)를 터치하면 친밀도가 빠르게 올라 ★3 영구 보너스가 열립니다!'
          }
        </div>`;
    }

    $('regularsCodexList').innerHTML = list
      .map((rg) => {
        if (!rg.discovered) {
          return `
            <article class="list-card regular-card locked">
              <div class="regular-card-head">
                <div class="regular-avatar is-silhouette" aria-hidden="true">${rg.icon}</div>
                <div class="regular-info-col">
                  <div class="lc-top">
                    <span class="lc-title">??? (미발견 단골)</span>
                    <span class="lc-tag">${rg.eligibleNow ? '✨ 조건 충족! 곧 방문' : '🔒 미발견'}</span>
                  </div>
                  <p class="lc-desc">🔍 등장 힌트: ${rg.conditionHint}</p>
                  <div class="regular-passive-pill is-locked">★3 영구 보너스: ${rg.passiveLabel}</div>
                </div>
              </div>
            </article>`;
        }

        const starsStr = '★'.repeat(rg.star) + '☆'.repeat(3 - rg.star);
        const pct = rg.nextThreshold ? Math.min(100, Math.round((rg.exp / rg.nextThreshold) * 100)) : 100;
        const quote = (rg.quotes && rg.quotes[0]) || '';
        return `
          <article class="list-card regular-card ${rg.passiveActive ? 'done' : ''}" style="border-left: 4px solid ${rg.accentColor};">
            <div class="regular-card-head">
              <div class="regular-avatar" style="background: ${rg.accentColor}20; border-color: ${rg.accentColor};">${rg.icon}</div>
              <div class="regular-info-col">
                <div class="lc-top">
                  <span class="lc-title">${rg.name}</span>
                  <span class="lc-tag ${rg.passiveActive ? 'ok' : ''}">${starsStr} · 방문 ${rg.visits}회</span>
                </div>
                <p class="regular-quote">“${quote}”</p>
                <div class="regular-affinity-row">
                  <span>친밀도 ${rg.star >= 3 ? 'MAX' : `${rg.exp}/${rg.nextThreshold}`}</span>
                  <div class="regular-bar-track"><div class="regular-bar-fill" style="width:${pct}%"></div></div>
                </div>
                <div class="regular-passive-pill ${rg.passiveActive ? 'is-active' : ''}">
                  ${rg.passiveActive ? '✅ 적용 중' : '🔒 ★3 달성 시'}: ${rg.passiveLabel}
                </div>
              </div>
            </div>
          </article>`;
      })
      .join('');
  }

  // ==================== 🧾 부재중 본점 매출 영수증 (POS 마감 정산서) UI & 연동 ====================
  let offlineReceiptBusy = false;

  function formatAwayDuration(totalMinutes) {
    const mins = Math.max(1, Math.floor(totalMinutes));
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0 && m > 0) return `${h}시간 ${m}분`;
    if (h > 0) return `${h}시간`;
    return `${m}분`;
  }

  function syncOfflineBoostBadge() {
    const badge = $('puzzleOfflineBoostBadge');
    if (!badge) return;
    const r = State.get().pendingOfflineReceipt;
    const active = Boolean(r && r.status === 'openrun_boost');
    badge.classList.toggle('hidden', !active);
    if (active) {
      const boostedGold = Math.round((r.totalGold * 1.3) / 10) * 10;
      badge.textContent = `🧾 본점 정산 +30% 오픈런 도전 중! 클리어 시 🪙 +${boostedGold.toLocaleString()}G (실패해도 기본 100% 지급)`;
    }
  }

  function syncOfflineReceiptButton() {
    const btn = $('openOfflineReceiptBtn');
    const txt = $('offlineReceiptBtnText');
    const sub = $('cafeInfoReceiptSub');
    if (!State.getOfflineElapsedInfo) return;
    const info = State.getOfflineElapsedInfo(Date.now());
    const ready = Boolean(info.eligible);
    if (btn) btn.classList.toggle('is-ready', ready);
    if (txt) txt.textContent = ready ? '정산 가능!' : '영수증 보기';
    if (sub) {
      sub.textContent = ready
        ? '✨ 누적된 부재중 매출 정산금을 지금 바로 수령할 수 있어요!'
        : '5분~8시간 누적 마감 정산 및 1시간 영업 시뮬레이션';
    }
    syncCafeInfoButtonAlert();
  }

  function renderOfflineReceiptModal(receipt) {
    if (!receipt) return;
    const isPreview = Boolean(receipt.isPreview);
    activeOfflineReceiptPreview = isPreview ? receipt : null;

    if ($('offlineReceiptStamp')) {
      $('offlineReceiptStamp').classList.add('hidden');
      $('offlineReceiptStamp').classList.remove('is-slam');
      $('offlineReceiptStamp').textContent = isPreview ? '[체험 완료]' : '[정산 완료]';
    }
    if ($('posPreviewBanner')) {
      $('posPreviewBanner').classList.toggle('hidden', !isPreview);
    }
    const cappedTag = receipt.minutes >= 480 ? ' · 최대 8시간 상한' : '';
    if ($('posAwayTimeText')) {
      $('posAwayTimeText').textContent = isPreview
        ? `시뮬레이션 영업 시간: ${formatAwayDuration(receipt.minutes)} (실제 정산은 5분~8시간 누적)`
        : `영업 시간: ${formatAwayDuration(receipt.minutes)}${cappedTag}`;
    }
    if ($('posGuestsVal')) $('posGuestsVal').textContent = `총 ${receipt.guestCount.toLocaleString()}명 방문`;
    if ($('posDrinkLabel')) {
      $('posDrinkLabel').textContent =
        receipt.stockConsumed > 0
          ? `아메리카노 & 시그니처 판매 (재고 ${receipt.stockConsumed}잔)`
          : '아메리카노 & 시그니처 판매';
    }
    if ($('posDrinkVal')) $('posDrinkVal').textContent = `+ ${receipt.drinkSalesGold.toLocaleString()}G`;
    if ($('posBrunchVal')) $('posBrunchVal').textContent = `+ ${receipt.brunchDeckGold.toLocaleString()}G`;
    if ($('posFacilityVal')) $('posFacilityVal').textContent = `+ ${receipt.facilityRegularGold.toLocaleString()}G`;
    if ($('posGiftVal')) {
      const parts = [];
      if (receipt.giftBeans > 0) parts.push(`🫘 원두 +${receipt.giftBeans}개`);
      if (receipt.giftHearts > 0) parts.push(`♥ +${receipt.giftHearts}`);
      $('posGiftVal').textContent = parts.length ? parts.join(' / ') : '♥ +1';
    }
    if ($('posTotalGoldVal')) $('posTotalGoldVal').textContent = `🪙 ${receipt.totalGold.toLocaleString()}G`;

    const boostedGold = Math.round((receipt.totalGold * 1.3) / 10) * 10;
    if ($('offlineClaimNormalBtn')) {
      $('offlineClaimNormalBtn').textContent = isPreview
        ? '🧪 [정산 완료] 도장 연출 테스트하고 닫기'
        : '🪙 정산금 금고에 넣기 (수령)';
    }
    if ($('offlineBoostOpenRunBtn')) {
      $('offlineBoostOpenRunBtn').textContent = isPreview
        ? `🧩 실전에서는 오픈런 1판 시 +30% (🪙 ${boostedGold.toLocaleString()}G) 수령!`
        : `🧩 오픈런 1판 뛰고 +30% (🪙 ${boostedGold.toLocaleString()}G) 받기!`;
    }
  }

  function openOfflineReceiptManualOrPreview() {
    if (!State.evaluateOfflineReceipt) return;
    // 5분 이상 누적된 실제 정산금이 있거나 미수령 영수증이 있으면 실제 정산 창을 바로 오픈!
    const realReceipt = State.evaluateOfflineReceipt(Date.now());
    if (realReceipt) {
      if (realReceipt.status === 'openrun_boost') {
        settleOfflineBoostFallback('이전 정산 이어받기');
        return;
      }
      renderOfflineReceiptModal(realReceipt);
      openModal('offlineReceiptModal');
      return;
    }
    // 아직 5분 미만일 때는 1시간 영업 시뮬레이션 미리보기(어뷰징 방지 · 실제 재화 미지급)
    const preview = State.buildOfflineReceiptPreview ? State.buildOfflineReceiptPreview(60) : null;
    if (!preview) return;
    renderOfflineReceiptModal(preview);
    openModal('offlineReceiptModal');
  }

  function settleOfflineBoostFallback(reason = '') {
    const st = State.get();
    if (!st.pendingOfflineReceipt || st.pendingOfflineReceipt.status !== 'openrun_boost') return false;
    const res = State.claimOfflineReceipt(false);
    if (!res || !res.ok) return false;
    syncOfflineBoostBadge();
    syncHud();
    flyRewards(res.giftBeans, res.finalGold);
    if (Account) Account.scheduleAutoSave();
    showToast(
      `🧾 ${reason ? `${reason} — ` : ''}기본 마감 정산금 🪙 +${res.finalGold.toLocaleString()}G${res.giftBeans ? ` · 🫘 +${res.giftBeans}` : ''}${res.giftHearts ? ` · ♥ +${res.giftHearts}` : ''} 안전 수령 완료!`
    );
    return true;
  }

  function checkAndShowOfflineReceipt(preEvaluatedReceipt = null) {
    if (inTitleScreen || !State.evaluateOfflineReceipt) return;
    const receipt = preEvaluatedReceipt || State.evaluateOfflineReceipt(Date.now());
    syncOfflineReceiptButton();
    if (!receipt) return;
    if (receipt.status === 'openrun_boost') {
      // 이전 세션에서 오픈런 도전 중 중단된 경우 기본 정산금 100% 안전 지급
      settleOfflineBoostFallback('이전 정산 이어받기');
      return;
    }
    renderOfflineReceiptModal(receipt);
    openModal('offlineReceiptModal');
  }

  // ==================== 매일 접속 일일 바리스타 미션 3종 모달 ====================
  function renderDailyMissionModal() {
    syncQuestBar();
    const dm = State.ensureDailyMissions();
    $('dailyMissionDateSub').textContent = `${dm.dateKey} (KST 매일 자정 초기화) · 3종 모두 달성 시 주간 가챠 무료 1회 뽑기권!`;

    $('dailyMissionList').innerHTML = dm.missions
      .map((m) => {
        const done = m.progress >= m.target;
        const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
        return `
          <article class="list-card ${m.claimed ? 'done' : ''}">
            <div class="lc-top">
              <span class="lc-title">${m.title}</span>
              <span class="lc-tag ${done ? 'ok' : ''}">${m.progress} / ${m.target}</span>
            </div>
            <div class="bar-track" style="height:8px;margin:2px 0;">
              <div class="bar-fill timer-fill" style="width:${pct}%"></div>
            </div>
            <div class="lc-meta">보상: ${m.reward.label}</div>
            <div class="lc-btn-row">
              <button class="lc-btn" data-claim-daily="${m.id}" ${done && !m.claimed ? '' : 'disabled'}>
                ${m.claimed ? '✅ 보상 수령 완료' : done ? `🎁 보상 받기 (${m.reward.label})` : `진행 중 (${pct}%)`}
              </button>
            </div>
          </article>`;
      })
      .join('');

    $('dailyMissionList').querySelectorAll('[data-claim-daily]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mid = btn.getAttribute('data-claim-daily');
        const res = State.claimDailyMission(mid);
        if (!res.ok) {
          AudioFX.wrong();
          showToast(res.reason);
          return;
        }
        AudioFX.coin();
        if (res.reward.type === 'beans') flyRewards(res.reward.amount, 0);
        else if (res.reward.type === 'gold') flyRewards(0, res.reward.amount);
        showToast(`🎁 일일 미션 보상 획득! ${res.reward.label}`);
        renderDailyMissionModal();
        syncHud();
        Puzzle.updateUI();
        if (Account) Account.scheduleAutoSave();
      });
    });

    const allDone = dm.missions.every((m) => m.progress >= m.target);
    const allBtn = $('claimDailyAllClearBtn');
    allBtn.disabled = !allDone || dm.allClearClaimed;
    allBtn.textContent = dm.allClearClaimed
      ? '✅ 오늘의 무료 1회 뽑기권 수령 완료!'
      : allDone
        ? '🎁 일일 완료 보상 받기 (🎟️ 주간 가챠 무료 1회권!)'
        : `미션 ${dm.missions.filter((m) => m.progress >= m.target).length}/3 완료 시 해금`;
  }

  // 3) 원두 로스팅 재고 · 11개 읍·면 시그니처 연구소 · 진안고원 원두 도매 경매장 3탭 모달
  let beanMarketBusy = false;

  function buildBeanMarketCardHtml() {
    const bm = State.getBeanMarketStatus(Date.now());
    const fmt = (g) => (typeof formatKoreanGold === 'function' ? formatKoreanGold(g) : `${g.toLocaleString()}G`);
    const sub1 = bm.canAfford1
      ? `${bm.nextOrder}회차 단가 · 터치 시 원두 +${bm.beansPerPack}개 입고`
      : `골드가 부족해요 (보유 ${fmt(bm.gold)})`;
    const sub5 = bm.canAfford5
      ? `${bm.nextOrder}~${bm.nextOrder + bm.bulkPacks - 1}회차 개별 복리 합산가`
      : `골드가 부족해요 (필요 ${fmt(bm.cost5)})`;
    const sub10 = bm.canAfford10
      ? `${bm.nextOrder}~${bm.nextOrder + bm.megaPacks - 1}회차 컨테이너 개별 복리 합산가`
      : `골드가 부족해요 (필요 ${fmt(bm.cost10)})`;

    return `
      <section class="bean-market-card" aria-label="진안고원 원두 도매 경매장">
        <div class="bm-status-head">
          <span class="bm-tier-badge is-${bm.tierKey}">${bm.tierBadge}</span>
          <div class="bm-reset-timer">
            <span>⏰ 단가 초기화(00시 KST)까지 남은 시간</span>
            <strong data-bm-timer="1">${bm.countdownText}</strong>
          </div>
        </div>

        <div class="bm-wallet-row">
          <div class="bm-wallet-pill">
            <span>🫘 보유 원두</span>
            <strong data-bm-my-beans="1">${bm.beans.toLocaleString()}개</strong>
          </div>
          <div class="bm-wallet-pill">
            <span>🪙 보유 골드</span>
            <strong data-bm-my-gold="1">${fmt(bm.gold)}</strong>
          </div>
        </div>

        <div class="bm-buy-actions">
          <button type="button" class="bm-buy-btn" data-buy-bean-packs="1" ${bm.canAfford1 ? '' : 'disabled'}>
            <span class="bm-btn-main">🫘 생두 1포대 매입 (+${bm.beansPerPack}개) · 🪙 ${fmt(bm.cost1)}</span>
            <span class="bm-btn-sub">${sub1}</span>
          </button>
          <button type="button" class="bm-buy-btn is-bulk" data-buy-bean-packs="${bm.bulkPacks}" ${bm.canAfford5 ? '' : 'disabled'}>
            <span class="bm-btn-main">📦 5포대 묶음 입찰 (+${bm.bulkBeans}개) · 🪙 ${fmt(bm.cost5)}</span>
            <span class="bm-btn-sub">${sub5}</span>
          </button>
          <button type="button" class="bm-buy-btn is-mega" data-buy-bean-packs="${bm.megaPacks}" ${bm.canAfford10 ? '' : 'disabled'}>
            <span class="bm-btn-main">🚛 10포대 컨테이너 통매입 (+${bm.megaBeans}개) · 🪙 ${fmt(bm.cost10)}</span>
            <span class="bm-btn-sub">${sub10}</span>
          </button>
        </div>

        <div class="bm-tier-table" aria-label="회차별 복리 할증 단가 안내">
          <span>🟢 1~2회: <strong>5천G / 1.2만G</strong></span>
          <span>🟡 3~5회: <strong>2.5만 / 5만 / 10만G</strong></span>
          <span>🟠 6~8회: <strong>16.5만 ~ 44.9만G</strong></span>
          <span>🔥 6회차+: <strong>회당 ×1.65 무상한 복리</strong></span>
        </div>

        <p class="bm-guide-note">
          💡 1포대당 원두 <strong>+25개</strong>가 입고되며, 당일 매입할수록 1.65배 복리 할증 후 매일 밤 12시(KST)에 <strong>5,000G</strong>로 초기화됩니다!
        </p>

        <button type="button" class="bm-puzzle-shortcut-btn" data-bm-go-puzzle="1">
          🧩 사천성 퍼즐 플레이하고 무료 원두 수급하기
        </button>
      </section>`;
  }

  function animateBeanMarketCountUp(containerEl, fromVal, toVal) {
    if (!containerEl) return;
    const targetEl = containerEl.querySelector('[data-bm-my-beans]');
    if (!targetEl) return;
    targetEl.classList.add('is-pop');
    const start = performance.now();
    const dur = 280;
    const step = (now) => {
      const p = Math.min(1, (now - start) / dur);
      const cur = Math.round(fromVal + (toVal - fromVal) * (1 - Math.pow(1 - p, 2)));
      targetEl.textContent = `${cur.toLocaleString()}개`;
      if (p < 1) {
        requestAnimationFrame(step);
      } else {
        setTimeout(() => targetEl.classList.remove('is-pop'), 140);
      }
    };
    requestAnimationFrame(step);
  }

  function bindBeanMarketEvents(containerEl) {
    if (!containerEl) return;
    containerEl.querySelectorAll('[data-buy-bean-packs]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const packs = Number(btn.getAttribute('data-buy-bean-packs')) || 1;
        handleBuyBeanMarket(packs);
      });
    });
    containerEl.querySelectorAll('[data-bm-go-puzzle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AudioFX.click();
        closeModal('beanMarketModal');
        closeModal('menuModal');
        switchTab('puzzle');
      });
    });
  }

  function renderBeanMarketViews(prevBeans = null, nextBeans = null) {
    const html = buildBeanMarketCardHtml();
    const mounts = [$('quickBeanMarketMount'), $('menuBeanMarketMount')];
    mounts.forEach((el) => {
      if (!el) return;
      el.innerHTML = html;
      bindBeanMarketEvents(el);
      if (prevBeans !== null && nextBeans !== null && nextBeans > prevBeans) {
        animateBeanMarketCountUp(el, prevBeans, nextBeans);
      }
    });
  }

  function executeBuyBeanMarket(packs = 1) {
    if (beanMarketBusy) return;
    beanMarketBusy = true;
    try {
      const fmt = (g) => (typeof formatKoreanGold === 'function' ? formatKoreanGold(g) : `${g.toLocaleString()}G`);
      const prevBeans = Math.floor(Number(State.get().beans) || 0);
      const res = State.buyBeanMarketPacks(packs);
      if (!res || !res.ok) {
        AudioFX.wrong();
        showToast((res && res.reason) || '골드가 부족해요!');
        renderBeanMarketViews();
        return;
      }

      AudioFX.coin();
      flyRewards(res.addedBeans, 0);
      syncHud();
      Events.syncTruckBar();
      Events.syncRoastMiniUI();
      Events.syncUrgentOrderUI();
      renderBeanMarketViews(prevBeans, res.beans);

      const uoModal = $('urgentOrderModal');
      if (uoModal && !uoModal.classList.contains('hidden')) {
        Events.renderUrgentOrderModal();
      }
      const buildModal = $('buildModal');
      if (buildModal && !buildModal.classList.contains('hidden')) {
        renderBuildModal();
      }
      const furnModal = $('furnitureModal');
      if (furnModal && !furnModal.classList.contains('hidden')) {
        renderFurnitureModal();
      }
      if (cafeSpaceTab === 'franchise') {
        lastFranchiseRenderKey = '';
        renderFranchisePanel();
      }
      if (Account) Account.scheduleAutoSave();

      showToast(
        `🫘 원두 +${res.addedBeans}개 도매 매입 완료! (-${fmt(res.totalCost)} · 오늘 누적 ${res.newCount}포대)`
      );
    } finally {
      beanMarketBusy = false;
    }
  }

  function handleBuyBeanMarket(packs = 1) {
    if (beanMarketBusy) return;
    const bm = State.getBeanMarketStatus(Date.now());
    const safePacks = Number(packs) === bm.megaPacks ? bm.megaPacks : Number(packs) === bm.bulkPacks ? bm.bulkPacks : 1;
    const estCost = typeof getBulkBeanCost === 'function'
      ? getBulkBeanCost(bm.count, safePacks)
      : (safePacks === bm.megaPacks ? bm.cost10 : safePacks === bm.bulkPacks ? bm.cost5 : bm.cost1);
    const fmt = (g) => (typeof formatKoreanGold === 'function' ? formatKoreanGold(g) : `${g.toLocaleString()}G`);

    // 1회 결제액 1,000,000G 이상 고액 입찰 시 오터치 방지 확인 팝업 표시!
    if (estCost >= (bm.confirmThreshold || 1000000) && bm.gold >= estCost) {
      AudioFX.click();
      const totalBeans = safePacks * bm.beansPerPack;
      openConfirmModal({
        icon: '🚛',
        title: '고액 원두 경매 입찰 확인',
        message: `생두 ${safePacks}포대(+${totalBeans}개) 매입에 총 🪙 ${fmt(estCost)} (${estCost.toLocaleString()}G)가 사용됩니다. 입찰을 진행할까요?`,
        cancelText: '취소',
        okText: `🪙 ${fmt(estCost)} 입찰`,
        onConfirm: () => executeBuyBeanMarket(safePacks)
      });
      return;
    }
    executeBuyBeanMarket(safePacks);
  }

  function openBeanMarketQuickModal() {
    AudioFX.click();
    const menuModal = $('menuModal');
    if (menuModal && !menuModal.classList.contains('hidden')) {
      setMenuModalTab('market');
      return;
    }
    renderBeanMarketViews();
    openModal('beanMarketModal');
  }

  function tickBeanMarketTimers() {
    const quickOpen = $('beanMarketModal') && !$('beanMarketModal').classList.contains('hidden');
    const menuMarketOpen =
      $('menuModal') && !$('menuModal').classList.contains('hidden') && menuModalTab === 'market';
    if (!quickOpen && !menuMarketOpen) return;

    const didReset = State.ensureBeanMarketDaily ? State.ensureBeanMarketDaily(Date.now()) : false;
    if (didReset) {
      renderBeanMarketViews();
      showToast('🌅 밤 12시(KST)가 지나 원두 도매 경매 단가가 5,000G 특가로 초기화되었어요!');
      return;
    }
    const bm = State.getBeanMarketStatus(Date.now());
    document.querySelectorAll('[data-bm-timer]').forEach((el) => {
      el.textContent = bm.countdownText;
    });
  }

  function setMenuModalTab(tab) {
    menuModalTab = tab === 'signature' ? 'signature' : tab === 'market' ? 'market' : 'roast';
    const isRoast = menuModalTab === 'roast';
    const isSig = menuModalTab === 'signature';
    const isMarket = menuModalTab === 'market';
    if ($('menuTabRoastBtn')) $('menuTabRoastBtn').classList.toggle('active', isRoast);
    if ($('menuTabSignatureBtn')) $('menuTabSignatureBtn').classList.toggle('active', isSig);
    if ($('menuTabMarketBtn')) $('menuTabMarketBtn').classList.toggle('active', isMarket);
    if ($('menuRoastPanel')) $('menuRoastPanel').classList.toggle('hidden', !isRoast);
    if ($('menuSignaturePanel')) $('menuSignaturePanel').classList.toggle('hidden', !isSig);
    if ($('menuMarketPanel')) $('menuMarketPanel').classList.toggle('hidden', !isMarket);
    if (isRoast) renderMenuRoastList();
    else if (isSig) renderSignatureLab();
    else renderBeanMarketViews();
  }

  function openMenuModalAtTab(tab = 'roast', focusBranchId = null) {
    setMenuModalTab(tab);
    openModal('menuModal');
    if (tab === 'signature' && focusBranchId) {
      setTimeout(() => {
        const el = document.getElementById(`sigCard_${focusBranchId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.classList.add('is-highlighted');
          setTimeout(() => el.classList.remove('is-highlighted'), 1600);
        }
      }, 80);
    }
  }

  function renderMenuModal() {
    if (menuModalTab === 'signature') renderSignatureLab();
    else if (menuModalTab === 'market') renderBeanMarketViews();
    else renderMenuRoastList();
  }

  function renderSignatureLab() {
    const st = State.get();
    const sb = State.getSignatureBuffs();

    if ($('sigTotalStarsTxt')) {
      $('sigTotalStarsTxt').textContent = `✨ 시그니처 마스터리 총 ★${sb.totalStars} / ${sb.maxStars} · MASTER ${sb.masterCount}/11`;
    }
    if ($('sigSummaryDesc')) {
      $('sigSummaryDesc').textContent = `해금 레시피 ${sb.unlockedCount}/11종 · 보유 원두 🫘 ${Math.floor(st.beans).toLocaleString()} · 골드 🪙 ${Math.floor(st.gold).toLocaleString()}G`;
    }

    const listEl = $('signatureRecipeList');
    if (!listEl) return;

    listEl.innerHTML = FRANCHISE_BRANCHES.map((br) => {
      const bs = State.getBranchState(br.id);
      const isUnlocked = br.isHeadquarters || bs.tier >= 1;
      const lv = bs.signatureLv;
      const isMaster = lv >= 10;
      const isSilver = lv >= 5 && lv < 10;

      if (!isUnlocked) {
        return `
          <article id="sigCard_${br.id}" class="sig-card is-locked" data-goto-franchise="${br.id}">
            <div class="sig-top">
              <div class="sig-left">
                <div class="sig-ico-box">${br.sig.icon}</div>
                <div class="sig-title-box">
                  <strong>${br.sig.name}</strong>
                  <small>📍 ${br.town} 전용 · ${br.sig.effectDesc}</small>
                </div>
              </div>
              <span class="sig-rank-emblem locked">🔒 [${br.town} 지점] 오픈 시 해금</span>
            </div>
          </article>`;
      }

      const starsHtml = Array.from({ length: 10 }, (_, idx) => {
        const filled = idx < lv;
        return `<span class="sig-star ${filled ? (isMaster ? 'master' : 'on') : ''}">★</span>`;
      }).join('');

      const emblemHtml = isMaster
        ? '<span class="sig-rank-emblem master">👑 MASTER RECIPE</span>'
        : isSilver
          ? `<span class="sig-rank-emblem silver">🥈 실버 ★${lv}/10</span>`
          : `<span class="sig-rank-emblem">${lv === 0 ? 'Lv.0 미연구' : `★${lv} / 10`}</span>`;

      const nextLv = !isMaster ? lv + 1 : null;
      const cost = nextLv ? getSignatureResearchCost(br.id, nextLv) : null;
      const lackBeans = cost ? st.beans < cost.beanCost : false;
      const lackGold = cost ? st.gold < cost.goldCost : false;
      const canUp = Boolean(cost && !lackBeans && !lackGold);

      const btnText = isMaster
        ? '👑 ★10 MASTER RECIPE 완성!'
        : canUp
          ? `${lv === 0 ? '🔬 ★1 첫 연구' : `⬆️ ★${nextLv} 연구 승급`} (🫘 ${cost.beanCost.toLocaleString()} + 🪙 ${cost.goldCost.toLocaleString()}G)`
          : lackBeans && lackGold
            ? `원두·골드 부족 (🫘 ${cost.beanCost.toLocaleString()} + 🪙 ${cost.goldCost.toLocaleString()}G)`
            : lackBeans
              ? `원두 ${(cost.beanCost - Math.floor(st.beans)).toLocaleString()}개 부족 (🫘 ${cost.beanCost.toLocaleString()} + 🪙 ${cost.goldCost.toLocaleString()}G)`
              : `골드 ${(cost.goldCost - Math.floor(st.gold)).toLocaleString()}G 부족 (🫘 ${cost.beanCost.toLocaleString()} + 🪙 ${cost.goldCost.toLocaleString()}G)`;

      return `
        <article id="sigCard_${br.id}" class="sig-card ${isMaster ? 'is-master' : isSilver ? 'is-silver' : ''}">
          <div class="sig-top">
            <div class="sig-left">
              <div class="sig-ico-box">${br.sig.icon}</div>
              <div class="sig-title-box">
                <strong>${br.sig.name}</strong>
                <small>📍 ${br.town} · ${br.branchName}</small>
              </div>
            </div>
            ${emblemHtml}
          </div>
          <div class="sig-stars-bar" aria-label="별 등급 ${lv} / 10">${starsHtml}</div>
          <div class="sig-effect-box">
            <span>현재: <strong>${lv > 0 ? br.sig.formatEffect(lv) : '미연구 (효과 없음)'}</strong></span>
            ${nextLv ? `<span class="eq-buff-next">다음(★${nextLv}): ${br.sig.formatEffect(nextLv)}</span>` : '<span class="eq-buff-next">✨ 마스터 레시피 최고 효율!</span>'}
          </div>
          <div class="eq-btn-row">
            <button
              class="lc-btn ${!isMaster && !canUp ? 'eq-btn-shortage' : ''}"
              type="button"
              data-upgrade-sig="${br.id}"
              ${isMaster ? 'disabled' : ''}
            >${btnText}</button>
            ${lackBeans && !isMaster ? '<button class="lc-btn alt" type="button" data-go-market-sig="1" style="flex:0 0 auto;padding:7px 8px;">🪙 도매</button><button class="lc-btn alt" type="button" data-go-puzzle-sig="1" style="flex:0 0 auto;padding:7px 8px;">🧩 퍼즐</button>' : ''}
          </div>
        </article>`;
    }).join('');

    listEl.querySelectorAll('[data-goto-franchise]').forEach((card) => {
      card.addEventListener('click', () => {
        const bid = card.getAttribute('data-goto-franchise');
        const br = FRANCHISE_BRANCH_MAP[bid];
        AudioFX.click();
        closeModal('menuModal');
        switchTab('cafe');
        if (State.get().buildingStage < 2) {
          showToast('🏗️ 먼저 본점 건축 2단계(옐로우 컨테이너)를 세우면 11개 읍·면 지점이 열려요!');
        } else {
          selectedFranchiseId = bid;
          switchCafeSpaceTab('franchise');
          showToast(`🗺️ [${br ? br.town : ''} 지점]을 오픈하면 전용 시그니처 연구가 해금돼요!`);
        }
      });
    });

    listEl.querySelectorAll('[data-upgrade-sig]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bid = btn.getAttribute('data-upgrade-sig');
        const res = State.upgradeSignatureMenu(bid);
        if (!res.ok) {
          AudioFX.wrong();
          showToast(res.reason);
          return;
        }
        AudioFX.buildFanfare();
        if (res.justSilver || res.justMaster) {
          AudioFX.gachaSsrFanfare();
          launchGoldenConfetti();
        }
        showToast(
          res.justMaster
            ? `👑 [${res.branch.sig.icon} ${res.branch.sig.name}] ★10 MASTER RECIPE 완성!!`
            : res.justSilver
              ? `🥈 [${res.branch.sig.name}] ★5 실버 등급 달성! (${res.branch.sig.formatEffect(res.newLv)})`
              : `✨ [${res.branch.sig.name}] ★${res.newLv} 연구 완료! (${res.branch.sig.formatEffect(res.newLv)})`
        );
        lastFranchiseRenderKey = '';
        syncHud();
        Events.syncTruckBar();
      Events.syncRoastMiniUI();
        renderSignatureLab();
        if (cafeSpaceTab === 'franchise') renderFranchisePanel();
        if (Account) Account.scheduleAutoSave();
        if (Ranking) Ranking.syncMyScore({ force: false });
      });
    });

    listEl.querySelectorAll('[data-go-market-sig]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AudioFX.click();
        setMenuModalTab('market');
      });
    });

    listEl.querySelectorAll('[data-go-puzzle-sig]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AudioFX.click();
        closeModal('menuModal');
        switchTab('puzzle');
      });
    });
  }

  function renderMenuRoastList() {
    const st = State.get();
    $('menuShopList').innerHTML = MENU_CATALOG.map((m) => {
      const ms = st.menus[m.id];
      const stageOk = st.buildingStage >= m.reqStage;
      const unitNormal = State.getMenuUnitPrice(m.id, false);
      const unitDouble = State.getMenuUnitPrice(m.id, true);
      const upCost = Math.round(m.upgradeGoldBase * Math.pow(1.45, ms.level - 1));
      const iconUrl = State.TileAtlas && m.tileId ? State.TileAtlas.getDataUrl(m.tileId) : '';
      const iconHtml = iconUrl
        ? `<img src="${iconUrl}" alt="${m.shortName}" class="menu-icon-img" loading="lazy" decoding="async" />`
        : `<span class="menu-icon-emoji">${m.icon}</span>`;

      if (!ms.unlocked) {
        const canUnlock = stageOk && st.gold >= m.unlockGold;
        return `
          <article class="list-card ${stageOk ? '' : 'locked'}">
            <div class="lc-top">
              <span class="lc-title lc-title-with-icon">${iconHtml}<span>${m.name}</span></span>
              <span class="lc-tag">미해금</span>
            </div>
            <p class="lc-desc">${m.desc}</p>
            <div class="lc-btn-row">
              <button class="lc-btn" data-unlock-menu="${m.id}" ${canUnlock ? '' : 'disabled'}>
                ${stageOk ? `메뉴 해금 (🪙 ${m.unlockGold}G)` : `🔒 ${m.reqStage}차 건축 후 해금`}
              </button>
            </div>
          </article>`;
      }

      const beansBase = m.roastBeans;
      const beans50 = Math.round((m.roastBeans * 50) / m.batchStock);
      const beans100 = Math.round((m.roastBeans * 100) / m.batchStock);
      const upCostTxt = upCost >= 100000 ? formatKoreanGold(upCost) : `${upCost.toLocaleString()}G`;

      return `
        <article class="list-card done">
          <div class="lc-top">
            <span class="lc-title lc-title-with-icon">${iconHtml}<span>${m.name} (Lv.${ms.level})</span></span>
            <span class="lc-tag ok" data-menu-stock="${m.id}">재고 ${ms.stock.toLocaleString()}잔</span>
          </div>
          <p class="lc-desc">${m.desc}</p>
          <div class="lc-meta">기본 판매 ${unitNormal.toLocaleString()}G → 재고 보유 시 <strong>2배 (${unitDouble.toLocaleString()}G)</strong></div>
          <div class="menu-roast-choices" role="group" aria-label="${m.name} 재고 로스팅 수량 선택">
            <button
              class="lc-btn menu-roast-opt"
              type="button"
              data-roast-menu="${m.id}"
              data-roast-cups="${m.batchStock}"
              data-roast-beans="${beansBase}"
              ${st.beans >= beansBase ? '' : 'disabled'}
            >
              <span class="mro-cups">+${m.batchStock}잔</span>
              <small class="mro-cost">🫘 ${beansBase}</small>
            </button>
            <button
              class="lc-btn menu-roast-opt is-bulk-50"
              type="button"
              data-roast-menu="${m.id}"
              data-roast-cups="50"
              data-roast-beans="${beans50}"
              ${st.beans >= beans50 ? '' : 'disabled'}
            >
              <span class="mro-cups">+50잔</span>
              <small class="mro-cost">🫘 ${beans50.toLocaleString()}</small>
            </button>
            <button
              class="lc-btn menu-roast-opt is-bulk-100"
              type="button"
              data-roast-menu="${m.id}"
              data-roast-cups="100"
              data-roast-beans="${beans100}"
              ${st.beans >= beans100 ? '' : 'disabled'}
            >
              <span class="mro-cups">+100잔</span>
              <small class="mro-cost">🫘 ${beans100.toLocaleString()}</small>
            </button>
          </div>
          <div class="lc-btn-row menu-upgrade-row">
            <button class="lc-btn alt" type="button" data-upgrade-menu="${m.id}" ${st.gold >= upCost ? '' : 'disabled'}>
              ⬆️ 레시피 UP (🪙 ${upCostTxt})
            </button>
          </div>
        </article>`;
    }).join('');

    $('menuShopList').querySelectorAll('[data-unlock-menu]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-unlock-menu');
        const m = MENU_CATALOG.find((x) => x.id === id);
        const s = State.get();
        if (s.gold < m.unlockGold) return;
        s.gold -= m.unlockGold;
        s.menus[id].unlocked = true;
        s.menus[id].stock = 3;
        State.save({ immediate: true });
        AudioFX.coin();
        renderMenuModal();
        syncHud();
        if (Account) Account.scheduleAutoSave();
        showToast(`${m.icon} [${m.name}] 메뉴를 해금했어요! (첫 재고 3잔 포함)`);
      });
    });

    $('menuShopList').querySelectorAll('[data-roast-menu]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-roast-menu');
        const m = MENU_CATALOG.find((x) => x.id === id);
        if (!m) return;
        const cups = Math.max(1, Math.round(Number(btn.getAttribute('data-roast-cups')) || m.batchStock));
        const beanCost = Math.max(1, Math.round(Number(btn.getAttribute('data-roast-beans')) || m.roastBeans));
        const s = State.get();
        if (s.beans < beanCost) return;
        s.beans -= beanCost;
        s.menus[id].stock += cups;
        s.totalRoasts += 1;
        State.save({ immediate: true });
        AudioFX.coin();
        renderMenuModal();
        syncHud();
        if (Account) Account.scheduleAutoSave();
        showToast(`☕ ${m.shortName} +${cups}잔 준비 완료! (현재 재고 ${s.menus[id].stock.toLocaleString()}잔 · 판매가 2배)`);
      });
    });

    $('menuShopList').querySelectorAll('[data-upgrade-menu]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-upgrade-menu');
        const m = MENU_CATALOG.find((x) => x.id === id);
        const s = State.get();
        const ms = s.menus[id];
        const upCost = Math.round(m.upgradeGoldBase * Math.pow(1.45, ms.level - 1));
        if (s.gold < upCost) return;
        s.gold -= upCost;
        ms.level += 1;
        State.save({ immediate: true });
        AudioFX.coin();
        renderMenuModal();
        syncHud();
        showToast(`✨ ${m.shortName} 레시피 Lv.${ms.level} 달성!`);
      });
    });
  }

  // ==================== 4) 간편 아이디 · 클라우드 자동 저장 & 3탭 진안군 주간 랭킹전 ====================
  const VALID_PROFILE_REGIONS =
    Array.isArray(PROFILE_REGIONS) && PROFILE_REGIONS.length ? PROFILE_REGIONS : [...JINAN_REGIONS, '진안 방문객'];

  function verifiedBadgeHtml(isVerified) {
    return isVerified
      ? '<span class="jinan-verified-badge" title="진안 오프라인 매장 QR 인증 완료">📍진안인증</span>'
      : '';
  }

  function fillTownSelect(selEl, selectedTown = '진안읍') {
    if (!selEl) return;
    selEl.innerHTML = VALID_PROFILE_REGIONS.map((r) => `<option value="${r}">${r}</option>`).join('');
    selEl.value = VALID_PROFILE_REGIONS.includes(selectedTown) ? selectedTown : '진안읍';
  }

  function initRegionSelectOptions() {
    const sess = Account ? Account.getSession() : null;
    const st = State.get();
    const curTown = (sess && sess.town) || (st.profile && (st.profile.town || st.profile.region)) || '진안읍';
    fillTownSelect($('accRegTownSelect'), curTown);
    fillTownSelect($('accountTownChangeSelect'), curTown);
    fillTownSelect($('dispatchRegionSelect'), curTown);
  }

  function formatKstTimeShort(ms) {
    if (!ms) return '클라우드 자동 저장 연결됨';
    const d = new Date(ms + 9 * 60 * 60 * 1000);
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const mm = String(d.getUTCMinutes()).padStart(2, '0');
    return `마지막 클라우드 저장: 오늘 ${hh}:${mm} (자동 저장 ON)`;
  }

  function syncAccountUI() {
    const sess = Account ? Account.getSession() : null;
    const loggedIn = Boolean(sess);

    // 1) 상단 헤더 아이콘 배지
    const dot = $('hudAccountDot');
    if (dot) dot.classList.toggle('hidden', !loggedIn);
    const topBtn = $('openAccountModalBtn');
    if (topBtn) {
      topBtn.title = loggedIn
        ? `🟢 [${sess.town}] ${sess.nickname}님 (클라우드 자동 저장됨)`
        : '☁️ 게스트 플레이 중 · 아이디 만들고 카페 영구 보관하기';
    }

    // 2) 랭킹 모달 내 프로필 상태 바
    const rankTxt = $('rankingMyProfileTxt');
    const rankSyncBtn = $('rankingSyncNowBtn');
    const rankEditBtn = $('rankingEditProfileBtn');
    if (rankTxt) {
      rankTxt.textContent = loggedIn
        ? `🟢 [${sess.town}] ${sess.nickname}님 (☁️ 자동 저장됨)`
        : '☁️ 게스트 플레이 중 · 아이디 만들고 랭킹에 참여하세요!';
    }
    if (rankSyncBtn) rankSyncBtn.classList.toggle('hidden', !loggedIn);
    if (rankEditBtn) {
      rankEditBtn.textContent = loggedIn ? '👤 계정/읍면' : '✨ 아이디 만들기';
    }

    // 3) 설정 모달 내 계정 카드
    const setCard = $('settingsAccountCard');
    const setTag = $('settingsAccountTag');
    const setDesc = $('settingsAccountDesc');
    const setSaveBtn = $('settingsCloudSaveBtn');
    const setOpenBtn = $('settingsOpenAccountBtn');
    if (setCard) setCard.classList.toggle('done', loggedIn);
    if (setTag) {
      setTag.textContent = loggedIn ? '☁️ 자동 저장됨' : '게스트';
      setTag.classList.toggle('ok', loggedIn);
    }
    if (setDesc) {
      setDesc.textContent = loggedIn
        ? `🟢 [${sess.town}] ${sess.nickname}님으로 로그인 중! 주요 활동마다 클라우드에 자동 저장됩니다.`
        : '☁️ 게스트 플레이 중 · 3초 만에 아이디를 만들고 내 카페를 클라우드에 영구 보관하세요!';
    }
    if (setSaveBtn) setSaveBtn.classList.toggle('hidden', !loggedIn);
    if (setOpenBtn) {
      setOpenBtn.textContent = loggedIn ? '🚪 로그아웃 / 계정 전환' : '✨ 아이디 만들고 영구 보관하기';
      setOpenBtn.classList.toggle('alt', loggedIn);
    }

    // 4) 계정 모달 내부 상태 전환
    const inBox = $('accountLoggedInBox');
    const authArea = $('accountAuthArea');
    if (inBox) inBox.classList.toggle('hidden', !loggedIn);
    if (authArea) authArea.classList.toggle('hidden', loggedIn);
    if (loggedIn) {
      if ($('accountLoggedInBadge')) {
        $('accountLoggedInBadge').textContent = `🟢 [${sess.town}] ${sess.nickname}님 (☁️ 자동 저장됨)`;
      }
      if ($('accountLastSavedText')) {
        $('accountLastSavedText').textContent = formatKstTimeShort(sess.lastSavedAt);
      }
      fillTownSelect($('accountTownChangeSelect'), sess.town);
    }

    // 5) 풀스크린 오프닝 타이틀(로비) 계정 상태 카드 & 버튼 동기화
    syncTitleScreenUI();
  }

  // ==================== 4-B) 풀스크린 오프닝 타이틀(로비) & 이번 주 1등 읍·면 전광판 ====================
  function syncTitleScreenUI() {
    const sess = Account ? Account.getSession() : null;
    const loggedIn = Boolean(sess);
    const st = State.get();
    const m = State.getMetrics();

    const inArea = $('titleLoggedInArea');
    const guestArea = $('titleGuestArea');
    if (inArea) inArea.classList.toggle('hidden', !loggedIn);
    if (guestArea) guestArea.classList.toggle('hidden', loggedIn);

    if (loggedIn) {
      const wEl = $('titleWelcomeText');
      if (wEl) wEl.textContent = `🟢 [${sess.town}] ${sess.nickname} 바리스타님 환영합니다!`;
      const sumEl = $('titleCafeSummaryText');
      if (sumEl) {
        sumEl.textContent =
          `${m.bStage.shortName} · 최고 Stage ${st.highestStage} · 🪙 ${Math.floor(st.gold).toLocaleString()}G · ☁️ 자동 저장됨`;
      }
    } else {
      const gBtnTxt = $('titleGuestBtnText');
      if (gBtnTxt) {
        gBtnTxt.textContent = State.hasMeaningfulGuestProgress()
          ? `🌿 게스트 매장 이어하기 (Stage ${st.highestStage})`
          : '🌿 아이디 없이 게스트로 바로 시작';
      }
    }
  }

  function applyTitleTickerFromRankingData(data) {
    const badge = $('titleServerBadge');
    const tickerTxt = $('titleTownTickerText');
    if (!data || !data.isOnline) {
      if (badge) {
        badge.textContent = '🌿 로컬 플레이 중 (자동 저장 활성화)';
        badge.classList.remove('is-online');
      }
      if (tickerTxt) {
        tickerTxt.textContent = '☕ 진안군 11개 읍·면 바리스타 오픈 준비 중!';
      }
      return;
    }
    if (badge) {
      badge.textContent = '🟢 진안군 실시간 서버';
      badge.classList.add('is-online');
    }
    if (tickerTxt) {
      const top = data.towns && data.towns[0];
      const topAvg = top ? Number(top.avg_score ?? top.top3_avg_score) || 0 : 0;
      if (top && topAvg > 0 && (top.participant_count || 0) > 0) {
        tickerTxt.innerHTML =
          `이번 주 1등 읍·면: <strong>${escapeHtml(top.town)}</strong> (평균 ${topAvg.toLocaleString()}점 · 에이스 ${escapeHtml(top.ace_nickname)})`;
      } else if (data.prevTopTown && (data.prevTopTown.avg_score || 0) > 0) {
        tickerTxt.innerHTML =
          `👑 지난주 우승: <strong>${escapeHtml(data.prevTopTown.town)}</strong> (평균 ${Number(data.prevTopTown.avg_score).toLocaleString()}점) · 새 주간 리그 오픈!`;
      } else {
        tickerTxt.textContent = '이번 주 1등 읍·면 대기 중 · 첫 대표 바리스타에 도전하세요!';
      }
    }
  }

  async function refreshTitleLiveStatus(force = false) {
    try {
      const data = await Ranking.fetchBoards({ force: Boolean(force) });
      cachedRankingData = data;
      applyTitleTickerFromRankingData(data);
    } catch {
      applyTitleTickerFromRankingData(null);
    }
  }

  function startTitleArtLoop() {
    if (titleArtRaf) cancelAnimationFrame(titleArtRaf);
    const canvas = $('titleArtCanvas');
    if (!canvas) return;
    const step = (ts) => {
      if (!inTitleScreen) {
        titleArtRaf = null;
        return;
      }
      Cafe.renderTitleScene(canvas, ts);
      titleArtRaf = requestAnimationFrame(step);
    };
    titleArtRaf = requestAnimationFrame(step);
  }

  function stopTitleArtLoop() {
    if (titleArtRaf) {
      cancelAnimationFrame(titleArtRaf);
      titleArtRaf = null;
    }
  }

  function syncTitleBgmPill() {
    const pill = $('titleBgmPill');
    const txt = $('titleBgmPillText');
    if (!pill || !txt || !AudioFX || !AudioFX.getBgmState) return;
    const b = AudioFX.getBgmState();
    const ico = pill.querySelector('.tbp-ico');
    pill.classList.remove('is-waiting', 'is-playing', 'is-muted');
    if (b.muted || !b.enabled) {
      pill.classList.add('is-muted');
      if (ico) ico.textContent = '🔇';
      txt.textContent = '웰컴 음악 꺼짐';
    } else if (b.playing) {
      pill.classList.add('is-playing');
      if (ico) ico.textContent = '🎶';
      txt.textContent = '웰컴 음악 재생 중';
    } else {
      pill.classList.add('is-waiting');
      if (ico) ico.textContent = '🎵';
      txt.textContent = '웰컴 음악 듣기';
    }
  }

  async function enterGameFromTitle(syncCloudFirst = false) {
    if (enteringGame || !inTitleScreen) return;
    enteringGame = true;
    if (AudioFX && AudioFX.doorBell) AudioFX.doorBell();
    else AudioFX.click();

    const overlay = $('titleEnteringOverlay');
    const titleEl = $('title-screen');
    if ($('titleEnteringText')) {
      $('titleEnteringText').textContent = '진안군 매장 문을 여는 중...';
    }
    if (overlay) overlay.classList.remove('hidden');

    const minDelay = new Promise((r) => setTimeout(r, 460));
    let restoreRes = null;
    if (syncCloudFirst && Account && Account.isLoggedIn()) {
      restoreRes = await Promise.all([minDelay, Account.autoRestoreSession()]).then((arr) => arr[1]);
    } else {
      await minDelay;
    }

    if (restoreRes && restoreRes.ok && restoreRes.hydratedFromCloud) {
      hydrateGameAfterCloudLoad();
    }

    // 인게임 진입 시 현재 진행도 해금 스냅샷 선동기화 (기존 유저에게는 해금 알림 스팸 방지)
    if (State.getUnlockState) lastUnlockState = State.getUnlockState();

    // [중요] 어떤 자동 저장/활동 갱신보다 먼저 오프라인 경과 시간 판정 및 영수증 생성을 수행!
    const preEvaluatedReceipt = State.evaluateOfflineReceipt
      ? State.evaluateOfflineReceipt(Date.now())
      : null;

    if (titleEl) titleEl.classList.add('is-fading-out');
    setTimeout(() => {
      inTitleScreen = false;
      enteringGame = false;
      stopTitleArtLoop();
      if (overlay) overlay.classList.add('hidden');
      if (titleEl) {
        titleEl.classList.add('hidden');
        titleEl.classList.remove('is-fading-out');
      }
      document.body.classList.remove('is-title-open');
      // 인게임 진입 순간부터 카페 루프 안전 활성화 (사천성은 탭 진입 전까지 일시정지 유지)
      Cafe.setLobbyPaused(false);
      switchTab('cafe');
      Cafe.resetCameraView(true);
      syncHud();
      // Stage 5는 이미 클리어했지만 닉네임·소속 설정 전에 종료한 경우 → 전체 메뉴 오픈 팝업 이어서 표시
      if (maybePromptEarlyUnlock()) return;
      // 오늘 이미 사천성을 클리어했는데 오프라인 등으로 도장을 못 찍었다면 재시도
      setTimeout(maybeClaimAttendance, 1500);
      if (preEvaluatedReceipt) {
        // 월간 공지가 1순위: 공지를 먼저 띄우고 영수증은 보류(공지 종료 시 이어서 표시)
        setTimeout(() => {
          window.__deferOfflineReceipt = true;
          if (!maybeOpenMonthlyEventNotice()) {
            window.__deferOfflineReceipt = false;
            checkAndShowOfflineReceipt(preEvaluatedReceipt);
          }
        }, 320);
      } else if (!State.get().tutorialCompleted) {
        setTimeout(() => maybeStartOnboardingTutorial(), 260);
      } else {
        setTimeout(() => maybeOpenMonthlyEventNotice(), 400);
      }
    }, 380);
  }

  async function returnToTitleScreen() {
    AudioFX.click();
    closeModal('settingsModal');

    // 현재 진행도 로컬 + 클라우드 즉시 안전 저장 (마지막 활동 시각을 먼저 기록 후 로비 대기 모드로 잠금)
    if (State.touchLastActiveAt) State.touchLastActiveAt(Date.now(), false, true);
    State.save({ immediate: true });
    if (State.setOfflineSessionArmed) State.setOfflineSessionArmed(false);
    if (Account && Account.isLoggedIn()) {
      Account.syncSave({ force: true });
    }

    // 사천성 및 매장 타이머 완전 일시정지 (뒤에서 시간초과 방지)
    inTitleScreen = true;
    enteringGame = false;
    Puzzle.setPaused(true);
    if (AudioFX && AudioFX.setBgmTrack) AudioFX.setBgmTrack('welcome');
    syncTitleBgmPill();
    Cafe.setLobbyPaused(true);
    syncCanvasPowerState();
    document.documentElement.classList.remove('is-puzzle-mode');
    document.body.classList.remove('is-puzzle-mode');
    const vp = document.querySelector('.app-viewport');
    if (vp) vp.classList.remove('is-puzzle-mode');

    const titleEl = $('title-screen');
    if (titleEl) {
      titleEl.classList.remove('hidden', 'is-fading-out');
    }
    document.body.classList.add('is-title-open');
    syncTitleScreenUI();
    startTitleArtLoop();
    refreshTitleLiveStatus();
    setTimeout(maybeShowMonthlyWinner, 1200);
    showToast('🏠 안전하게 저장하고 오프닝 로비로 나왔어요!');
  }

  function setAccountTab(tab) {
    accountModalTab = tab;
    const isReg = tab === 'register';
    $('accTabRegisterBtn').classList.toggle('active', isReg);
    $('accTabLoginBtn').classList.toggle('active', !isReg);
    $('accRegisterPanel').classList.toggle('hidden', !isReg);
    $('accLoginPanel').classList.toggle('hidden', isReg);
  }

  function openAccountModal(defaultTab = 'register') {
    initRegionSelectOptions();
    syncAccountUI();
    setAccountTab(defaultTab);
    syncLoginCooldownUi();
    openModal('accountModal');
  }

  async function handleManualCloudSave() {
    if (!Account || !Account.isLoggedIn()) {
      openAccountModal('register');
      return;
    }
    AudioFX.click();
    const res = await Account.syncSave({ force: true });
    if (res && res.ok) {
      AudioFX.coin();
      syncAccountUI();
      showToast('☁️ 내 카페가 안전하게 클라우드에 저장되었습니다!');
    } else {
      AudioFX.wrong();
      showToast((res && res.reason) || '클라우드 저장에 실패했어요. 잠시 후 다시 시도해 주세요.');
    }
  }

  function hydrateGameAfterCloudLoad() {
    if (State.getUnlockState) lastUnlockState = State.getUnlockState();
    if (State.get().tutorialCompleted) {
      tutorialRuntimeStep = 0;
      clearTutorialVisuals();
    }
    AudioFX.setMuted(State.get().muted);
    Cafe.resetCameraView(true);
    Cafe.syncGuestsToLayout();
    renderStageSelect();
    syncHud();
    syncDecorateBanner();
    syncAccountUI();
    syncGachaCountdown();
    syncRankingCountdownNow();
    syncMonthlyBannerDday();
    if (!$('rankingModal').classList.contains('hidden')) {
      refreshRankingBoards(true);
    }
    if (inTitleScreen) {
      refreshTitleLiveStatus(true);
    }
  }

  async function handleRegisterAccount() {
    const idInput = $('accRegIdInput');
    const pinInput = $('accRegPinInput');
    const idVal = idInput.value.replace(/\s+/g, '');
    const pinVal = pinInput.value.replace(/\D/g, '').slice(0, 4);
    idInput.value = idVal;
    pinInput.value = pinVal;
    const townVal = $('accRegTownSelect').value;
    const btn = $('accRegSubmitBtn');
    btn.disabled = true;
    btn.textContent = '☁️ 아이디 생성 & 저장 중...';

    const res = await Account.register(idVal, pinVal, townVal);
    btn.disabled = false;
    btn.textContent = '✨ 아이디 만들고 클라우드에 보관하기';

    if (!res.ok) {
      AudioFX.wrong();
      showToast(res.reason);
      return;
    }

    pinInput.value = '';
    AudioFX.gachaSsrFanfare();
    launchGoldenConfetti();
    syncAccountUI();
    syncHud();
    closeModal('accountModal');
    showToast(`🎉 [${res.session.town}] ${res.session.nickname}님 환영해요! 현재 카페가 클라우드에 영구 보관되었어요!`);
    if (!$('rankingModal').classList.contains('hidden')) {
      refreshRankingBoards(true);
    }
    if (inTitleScreen) {
      refreshTitleLiveStatus(true);
    }
  }

  let loginCooldownTimer = null;
  function syncLoginCooldownUi() {
    const btn = $('accLoginSubmitBtn');
    const idInput = $('accLoginIdInput');
    if (!btn || !Account || typeof Account.getLoginCooldownInfo !== 'function') return false;
    const cd = Account.getLoginCooldownInfo(idInput ? idInput.value : '');
    if (cd.locked) {
      btn.disabled = true;
      btn.textContent = `🔒 보안 잠금 중 (${cd.remainSec}초 후 재시도)`;
      if (!loginCooldownTimer) {
        loginCooldownTimer = setInterval(() => {
          const stillLocked = syncLoginCooldownUi();
          if (!stillLocked && loginCooldownTimer) {
            clearInterval(loginCooldownTimer);
            loginCooldownTimer = null;
          }
        }, 1000);
      }
      return true;
    }
    btn.disabled = false;
    btn.textContent = '🔑 로그인하고 내 카페 불러오기';
    return false;
  }

  async function handleLoginAccount() {
    const idInput = $('accLoginIdInput');
    const pinInput = $('accLoginPinInput');
    const idVal = idInput.value.replace(/\s+/g, '');
    const pinVal = pinInput.value.replace(/\D/g, '').slice(0, 4);
    idInput.value = idVal;
    pinInput.value = pinVal;

    if (syncLoginCooldownUi()) {
      const cd = Account.getLoginCooldownInfo(idVal);
      AudioFX.wrong();
      showToast(`🔒 보안을 위해 ${cd.remainSec}초 후에 다시 로그인해 주세요.`);
      return;
    }

    const btn = $('accLoginSubmitBtn');
    btn.disabled = true;
    btn.textContent = '🔑 클라우드 확인 중...';

    const res = await Account.verifyLogin(idVal, pinVal);
    if (!syncLoginCooldownUi()) {
      btn.disabled = false;
      btn.textContent = '🔑 로그인하고 내 카페 불러오기';
    }

    if (!res.ok) {
      AudioFX.wrong();
      showToast(res.reason);
      if (res.locked) syncLoginCooldownUi();
      return;
    }

    pinInput.value = '';
    const isSameCurrent = Account.getSession() && Account.getSession().user_id === res.accountData.user_id;

    // 로그인 전 게스트가 2단계 이상(또는 건축/가구 배치) 진행한 경우 교체 확인 팝업 표시
    if (!isSameCurrent && State.hasMeaningfulGuestProgress()) {
      pendingCloudLogin = { accountData: res.accountData, pinHash: res.pinHash };
      $('cloudOverwriteTitle').textContent = `[${res.accountData.nickname}]님 카페 불러오기`;
      $('cloudOverwriteDesc').textContent =
        `클라우드에 저장된 [${res.accountData.nickname}]님의 카페 데이터를 불러올까요? (현재 기기의 임시 진행 데이터는 교체됩니다)`;
      openModal('cloudOverwriteModal');
      return;
    }

    await finishCloudLogin(res.accountData, res.pinHash);
  }

  async function finishCloudLogin(accountData, pinHash) {
    await Account.commitLogin(accountData, pinHash);
    AudioFX.buildFanfare();
    closeModal('cloudOverwriteModal');
    closeModal('accountModal');
    hydrateGameAfterCloudLoad();
    showToast(`☁️ [${accountData.town}] ${accountData.nickname}님의 카페를 안전하게 불러왔어요!`);
  }

  function syncRankingProfileUI() {
    syncAccountUI();
  }

  function syncRankingCountdownNow() {
    const el = $('rankingCountdownText');
    if (el) el.textContent = getWeeklyPickupInfo().countdownText;
  }

  function setRankingTab(tab, reloadRemote = false) {
    const safeTab = tab === 'monthly' ? 'monthly' : 'indiv';
    rankingModalTab = safeTab;
    if ($('rankTabIndivBtn')) $('rankTabIndivBtn').classList.toggle('active', safeTab === 'indiv');
    if ($('rankTabMonthlyBtn')) $('rankTabMonthlyBtn').classList.toggle('active', safeTab === 'monthly');
    if ($('monthlySubTabs')) $('monthlySubTabs').classList.toggle('hidden', safeTab !== 'monthly');
    if (safeTab === 'monthly') {
      if ($('rankingTabDesc')) {
        $('rankingTabDesc').textContent = CBConfig.MONTHLY_EVENT_CONFIG.resetNote;
      }
      if ($('rankingMyFooter')) $('rankingMyFooter').classList.add('hidden');
      if (reloadRemote) refreshMonthlyView();
      return;
    }
    if (reloadRemote) {
      refreshRankingBoards(false);
    } else if (cachedRankingData) {
      drawRankingList(cachedRankingData);
    }
  }

  function medalBadgeHtml(idx) {
    if (idx === 0) return '<span class="rank-medal top1">🥇 1위</span>';
    if (idx === 1) return '<span class="rank-medal top2">🥈 2위</span>';
    if (idx === 2) return '<span class="rank-medal top3">🥉 3위</span>';
    return `<span class="rank-medal">#${idx + 1}</span>`;
  }

  function rankingMasterBadgeHtml(masterTier) {
    const t = Number(masterTier) || 0;
    if (t >= 4) {
      const honorExtra = t > 4 ? ` · 🌟명예 ${t - 4}` : '';
      return `<span class="rank-master-badge tier-4">💎고원 레전드${honorExtra}</span>`;
    }
    if (t === 3) return '<span class="rank-master-badge tier-3">👑진안 커피왕</span>';
    if (t === 2) return '<span class="rank-master-badge tier-2">☕명장</span>';
    if (t === 1) return '<span class="rank-master-badge tier-1">🥉개척자</span>';
    return '';
  }

  function rankingBranchPillHtml(branchCount) {
    const bc = Math.max(1, Math.min(11, Number(branchCount) || 1));
    return `<span class="rank-branch-pill">🏘️ ${bc}/11호점</span>`;
  }

  function drawRankingList(data) {
    const el = $('rankingContent');
    const footerEl = $('rankingMyFooter');
    if (!el) return;

    const isPrevSeason = data.season === 'prev';
    const curWk = data.currentWeekKey || data.weekKey;
    const prevWk = data.prevWeekKey || '';

    const modeBadge = $('rankingModeLabel');
    if (modeBadge) {
      modeBadge.textContent = data.isOnline
        ? isPrevSeason && rankingModalTab !== 'cafe'
          ? `👑 지난주 최종 기록 (${data.weekKey})`
          : `🟢 진안군 실시간 리그 (${curWk})`
        : '오프라인 연습 리그 (연동 대기)';
      modeBadge.classList.toggle('is-online', Boolean(data.isOnline));
      modeBadge.classList.toggle('is-offline', !data.isOnline);
    }
    syncRankingCountdownNow();

    const formatWeekChip = (wk) => {
      const m = String(wk || '').match(/W\d+/i);
      return m ? m[0].toUpperCase() : String(wk || '');
    };

    const buildSeasonSwitchHtml = () => {
      if (!prevWk) return '';
      const curChip = formatWeekChip(curWk);
      const prevChip = formatWeekChip(prevWk);
      return `
        <div class="rank-season-switch" role="group" aria-label="주간 랭킹 시즌 선택">
          <button type="button" class="rank-season-btn ${!isPrevSeason ? 'active' : ''}" data-rank-season="current" title="이번 주 실시간 (${escapeHtml(curWk)})" aria-label="이번 주 실시간 (${escapeHtml(curWk)})">
            <span>🔥 이번 주</span><span class="rank-week-chip">${escapeHtml(curChip)}</span>
          </button>
          <button type="button" class="rank-season-btn ${isPrevSeason ? 'active' : ''}" data-rank-season="prev" title="지난주 결과 (${escapeHtml(prevWk)})" aria-label="지난주 결과 (${escapeHtml(prevWk)})">
            <span>👑 지난주</span><span class="rank-week-chip">${escapeHtml(prevChip)}</span>
          </button>
        </div>`;
    };

    const bindSeasonSwitchEvents = () => {
      el.querySelectorAll('[data-rank-season]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const nextSeason = btn.getAttribute('data-rank-season') === 'prev' ? 'prev' : 'current';
          if (nextSeason === rankingSeasonView && data.season === nextSeason) return;
          AudioFX.click();
          rankingSeasonView = nextSeason;
          el.innerHTML = '<article class="list-card"><p class="lc-desc">순위 기록을 불러오는 중...</p></article>';
          await refreshRankingBoards(false);
        });
      });
    };

    if (rankingModalTab === 'indiv') {
      $('rankingTabDesc').textContent = isPrevSeason
        ? `👑 지난주(${data.weekKey}) 진안고원 사천성 최종 개인 순위 TOP 50 명예 기록입니다!`
        : '매주 월요일 00시(KST) 초기화! 플레이한 만큼 상한 없이 누적되는 주간 개인전 순위입니다.';
      const seasonBarHtml = buildSeasonSwitchHtml();
      const weeklyPerkBannerHtml = `
        <div class="rank-weekly-perk-banner">
          <span class="rwp-ico" aria-hidden="true">👑</span>
          <span class="rwp-txt">이번 주 1등 특전: 다음 주 럭키 캡슐 <strong>한정 SSR 동상 모델</strong>로 선정!</span>
        </div>`;

      if (!data.individual || data.individual.length === 0) {
        const prevChampLine = data.prevChampion && !isPrevSeason
          ? `<div class="rank-prev-champ-pill">👑 지난주(${escapeHtml(prevWk)}) 개인 1위: <strong>[${escapeHtml(data.prevChampion.town)}] ${escapeHtml(data.prevChampion.nickname)}</strong> (${data.prevChampion.weekly_score.toLocaleString()}점 · 총 ${data.prevChampion.totalPlayers}명 참여)</div>`
          : '';
        el.innerHTML = `
          ${seasonBarHtml}
          ${weeklyPerkBannerHtml}
          <article class="list-card rank-new-week-card">
            <div class="lc-top">
              <span class="lc-title">${isPrevSeason ? '📋 지난주 기록 없음' : `🌅 새 주간 시즌(${escapeHtml(curWk)}) 시작!`}</span>
              ${!isPrevSeason ? '<span class="lc-tag ok">월요일 00시 초기화</span>' : ''}
            </div>
            <p class="lc-desc">
              ${
                isPrevSeason
                  ? '지난주 집계된 사천성 점수 기록이 없습니다.'
                  : '월요일 00시 정각에 새로운 주간 랭킹이 열렸어요! <strong>사천성 퍼즐을 1판 클리어</strong>하면 이번 주 첫 1위로 바로 등록됩니다 🏆'
              }
            </p>
            ${prevChampLine}
            ${
              !isPrevSeason && prevWk
                ? `<div class="lc-btn-row" style="margin-top:8px;">
                     <button type="button" class="lc-btn alt" data-rank-season="prev">👑 지난주(${escapeHtml(prevWk)}) 최종 순위 보기</button>
                   </div>`
                : ''
            }
          </article>`;
        bindSeasonSwitchEvents();
      } else {
        const cheerSt = State.getDailyCheerStatus ? State.getDailyCheerStatus() : { used: 0, max: 5, remaining: 5 };
        const AvR = window.CBAvatarRenderer;
        const buildRowAvatarHtml = (r, sizePx = 44, modeName = 'mini') =>
          AvR && typeof AvR.renderAvatarHtml === 'function'
            ? AvR.renderAvatarHtml(r.avatar_config, {
                mode: modeName,
                size: sizePx,
                seed: r.player_id || r.nickname || 'jinan'
              })
            : '';
        const buildRowTitleBadgeHtml = (r) =>
          AvR && typeof AvR.renderTitleBadgeHtml === 'function'
            ? AvR.renderTitleBadgeHtml(r.avatar_config, r.player_id || r.nickname || 'jinan')
            : '';

        // TOP 3 커스텀 아바타 시상대 (2위 좌 · 1위 중앙 · 3위 우)
        const topSlots = [
          { rank: 2, cls: 'is-2nd', label: '2nd', sz: 54, idx: 1, row: data.individual[1] || null },
          { rank: 1, cls: 'is-1st', label: '👑 1st', sz: 64, idx: 0, row: data.individual[0] || null },
          { rank: 3, cls: 'is-3rd', label: '3rd', sz: 52, idx: 2, row: data.individual[2] || null }
        ];
        const podiumHtml =
          data.individual.length > 0
            ? `<div class="rank-avatar-podium" aria-label="주간 TOP 3 바리스타 시상대">
                ${topSlots
                  .map((sl) => {
                    if (!sl.row) {
                      return `<div class="rap-col ${sl.cls}">
                        <span class="rap-medal-tag">${sl.label}</span>
                        <div class="rap-card-base"><span class="rap-nick">도전자 대기</span><span class="rap-score">-</span></div>
                      </div>`;
                    }
                    return `<div class="rap-col ${sl.cls}" data-visit-list="indiv" data-visit-idx="${sl.idx}" role="button" tabindex="0" title="${escapeHtml(sl.row.nickname)}님 카페 구경하기">
                      <span class="rap-medal-tag">${sl.label}</span>
                      ${buildRowAvatarHtml(sl.row, sl.sz, 'podium')}
                      <div class="rap-card-base">
                        <span class="rap-town-badge">[${escapeHtml(sl.row.region || sl.row.town || '진안읍')}]</span>
                        ${buildRowTitleBadgeHtml(sl.row)}
                        <span class="rap-nick">${escapeHtml(sl.row.nickname)}${sl.row.isMe ? ' (나)' : ''}${verifiedBadgeHtml(sl.row.is_verified)}</span>
                        <span class="rap-score">${sl.row.weekly_score.toLocaleString()}점</span>
                      </div>
                    </div>`;
                  })
                  .join('')}
              </div>`
            : '';

        const rowsHtml = data.individual
          .map((row, idx) => {
            const likedToday = State.hasLikedCafeToday ? State.hasLikedCafeToday(row.player_id) : false;
            const isOutOfCheers = !row.isMe && !likedToday && cheerSt.remaining <= 0;
            const cheerBtnHtml = row.isMe
              ? ''
              : `<button class="rank-like-btn ${likedToday ? 'liked' : ''}" type="button" data-like-player="${escapeHtml(row.player_id)}" data-like-week="${escapeHtml(row.week_key || curWk)}" ${likedToday || isOutOfCheers ? 'disabled' : ''}>${likedToday ? '💗 완료' : isOutOfCheers ? '🔒 마감' : `💗 응원${row.likes_count > 0 ? ` ${row.likes_count}` : ''}`}</button>`;
            return `
              <article class="list-card ${row.isMe ? 'done' : ''} ${(row.master_tier || 0) >= 3 ? 'is-master-gold' : ''}">
                <div class="rank-row-with-avatar">
                  ${buildRowAvatarHtml(row, 44, 'mini')}
                  <div class="rank-row-body">
                    <div class="lc-top">
                      <span class="lc-title rank-title-line">${medalBadgeHtml(idx)}${rankingMasterBadgeHtml(row.master_tier)}<span class="rank-town-pill">[${escapeHtml(row.region || row.town)}]</span><strong>${escapeHtml(row.nickname)}${row.isMe ? ' (나)' : ''}</strong>${verifiedBadgeHtml(row.is_verified)}${buildRowTitleBadgeHtml(row)}${rankingBranchPillHtml(row.branch_count)}</span>
                      <span class="lc-tag ${row.isMe ? 'ok' : ''}">${row.weekly_score.toLocaleString()}점</span>
                    </div>
                    <div class="rank-indiv-bottom">
                      <span class="lc-desc">최고 Stage <strong>${row.max_stage}</strong>${row.max_stage > 10 ? ' (무한)' : ''} · 데크 ${row.deck_size}×${row.deck_size}${row.equip_total_lv ? ` · 실내 Lv.${row.equip_total_lv}/25` : ''}</span>
                      <div class="rank-indiv-actions">
                        <button class="rank-visit-btn ${row.isMe ? 'is-me' : ''}" type="button" data-visit-list="indiv" data-visit-idx="${idx}">${row.isMe ? '🏡 내 카페' : '🏡 구경하기'}</button>
                        ${cheerBtnHtml}
                      </div>
                    </div>
                  </div>
                </div>
              </article>`;
          })
          .join('');

        el.innerHTML = `${seasonBarHtml}${weeklyPerkBannerHtml}${podiumHtml}${rowsHtml}`;
        bindSeasonSwitchEvents();

        el.querySelectorAll('[data-visit-list="indiv"]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.getAttribute('data-visit-idx'));
            const row = data.individual[idx];
            if (row) {
              AudioFX.click();
              openNeighborVisitModal(row);
            }
          });
        });

        el.querySelectorAll('[data-like-player]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const targetId = btn.getAttribute('data-like-player');
            const targetWeek = btn.getAttribute('data-like-week');
            btn.disabled = true;
            const res = await Ranking.likeCafe(targetId, targetWeek);
            if (!res.ok) {
              AudioFX.wrong();
              showToast(res.reason);
              drawRankingList(cachedRankingData);
              return;
            }
            if (res.allClearBonus > 0) AudioFX.fanfare();
            else AudioFX.coin();
            incrementCachedLikes(targetId);
            syncUI();
            if (Account) Account.scheduleAutoSave();
            drawRankingList(cachedRankingData);
            if (res.allClearBonus > 0) {
              showToast(`🎉 오늘의 응원 5/5 올클리어! 🪙 +${res.totalGoldGain.toLocaleString()}G (보너스 +1,000G) · 🫘 원두 +${res.beansGain}개!`);
            } else {
              showToast(`💗 이웃 카페 응원 완료! 🪙 +${res.goldGain}G · 🫘 원두 +${res.beansGain}개 지급 (${res.used}/${res.max})`);
            }
          });
        });
      }

      // 목록 하단 고정 바: 내 미니 아바타 + 순위/점수 + 나만의 아바타 꾸미기 버튼
      if (footerEl) {
        const myAvHtml =
          window.CBAvatarRenderer && window.CBAvatarConfig
            ? window.CBAvatarRenderer.renderAvatarHtml(window.CBAvatarConfig.getEquippedConfig(), {
                mode: 'mini',
                size: 38
              })
            : '';
        if (Account && Account.isLoggedIn() && data.myRow) {
          const myScore = Number(data.myRow.weekly_score) || 0;
          const rankTxt = isPrevSeason
            ? (data.myIndivRank ? `지난주 ${data.myIndivRank}위` : '지난주 미참여')
            : (myScore > 0 && data.myIndivRank ? `내 순위 ${data.myIndivRank}위` : '첫 도전 대기');
          footerEl.innerHTML = `
            <div class="rank-footer-avatar-row">
              ${myAvHtml}
              <span><strong>${rankTxt}</strong> · [${escapeHtml(data.myRow.town)}] ${escapeHtml(data.myRow.nickname)} (${myScore.toLocaleString()}점)</span>
            </div>
            <button id="footerOpenAvatarBtn" class="btn-xs-cream" type="button">🧥 아바타 꾸미기</button>
          `;
        } else {
          footerEl.innerHTML = `
            <div class="rank-footer-avatar-row">
              ${myAvHtml}
              <span>☁️ 게스트 조회 중</span>
            </div>
            <div style="display:flex;gap:5px;flex-shrink:0;">
              <button id="footerOpenAvatarBtn" class="btn-xs-cream" type="button">🧥 아바타 꾸미기</button>
              <button id="footerOpenAccountBtn" class="btn-xs-cream" type="button">✨ 가입</button>
            </div>
          `;
          const fBtn = footerEl.querySelector('#footerOpenAccountBtn');
          if (fBtn) {
            fBtn.addEventListener('click', () => {
              AudioFX.click();
              openAccountModal('register');
            });
          }
        }
        const avFooterBtn = footerEl.querySelector('#footerOpenAvatarBtn');
        if (avFooterBtn) {
          avFooterBtn.addEventListener('click', () => {
            AudioFX.click();
            openAvatarCustomModal();
          });
        }
        footerEl.classList.remove('hidden');
      }
    }
  }

  function incrementCachedLikes(targetPlayerId) {
    if (!cachedRankingData || !targetPlayerId) return;
    const bump = (arr) => {
      if (!Array.isArray(arr)) return;
      arr.forEach((row) => {
        if (row && row.player_id === targetPlayerId) {
          row.likes_count = (Number(row.likes_count) || 0) + 1;
          if (row.deck_snapshot && typeof row.deck_snapshot === 'object') {
            row.deck_snapshot.hearts = row.likes_count;
          }
        }
      });
    };
    bump(cachedRankingData.cafes);
    bump(cachedRankingData.individual);
    bump(cachedRankingData.showcases);
  }

  function updateNeighborCheerButton() {
    const btn = $('neighborCheerBtn');
    if (!btn || !currentVisitedCafe) return;
    const { row } = currentVisitedCafe;
    const st = State.getDailyCheerStatus
      ? State.getDailyCheerStatus()
      : { remaining: 5, max: 5, used: 0 };

    if (row.isMe) {
      btn.disabled = true;
      btn.textContent = '🏠 내 카페 미리보기 (응원 불가)';
      return;
    }
    if (State.hasLikedCafeToday(row.player_id)) {
      btn.disabled = true;
      btn.textContent = `💗 오늘 응원 완료! (남은 횟수: ${st.remaining}/${st.max})`;
      return;
    }
    if (st.remaining <= 0) {
      btn.disabled = true;
      btn.textContent = `✨ 오늘의 응원 ${st.max}/${st.max} 모두 완료! (내일 00시 초기화)`;
      return;
    }
    btn.disabled = false;
    btn.textContent = `💗 멋져요! 응원하기 (오늘 남은 횟수: ${st.remaining}/${st.max})`;
  }

  function hideNeighborStructTooltip() {
    if (neighborStructTooltipTimer) {
      clearTimeout(neighborStructTooltipTimer);
      neighborStructTooltipTimer = null;
    }
    const tt = $('neighborStructTooltip');
    if (tt) tt.classList.add('hidden');
  }

  function showNeighborStructTooltip(hit) {
    const tt = $('neighborStructTooltip');
    if (!tt) return;
    if (!hit) {
      hideNeighborStructTooltip();
      return;
    }
    AudioFX.click();
    const def = hit.def || {};
    const isLimited = Boolean(hit.isLimited);
    const titleTag = isLimited && def.titleTag ? `[${escapeHtml(def.titleTag)}] ` : '';
    const starBadge = isLimited ? `<span class="nv-tt-star">${hit.star >= 5 ? '👑 ' : ''}★${hit.star}</span>` : '';
    const subDesc = isLimited
      ? escapeHtml(def.desc || `${def.name} 한정판 구조물`)
      : escapeHtml(def.desc || `${def.icon || '🪑'} 데크 꾸미기 구조물`);

    tt.innerHTML = `
      <div class="nv-tt-head">
        <span>${titleTag}${escapeHtml(hit.displayName || def.name || '구조물')}</span>
        ${starBadge}
      </div>
      <div class="nv-tt-desc">${subDesc}</div>
    `;
    tt.style.left = `${hit.xPct}%`;
    tt.style.top = `${hit.yPct}%`;
    tt.classList.remove('hidden');

    if (neighborStructTooltipTimer) clearTimeout(neighborStructTooltipTimer);
    neighborStructTooltipTimer = setTimeout(() => {
      tt.classList.add('hidden');
      neighborStructTooltipTimer = null;
    }, 4000);
  }

  function openNeighborVisitModal(row) {
    if (!row) return;
    const snapshot = Ranking.resolveCafeSnapshot(row);
    currentVisitedCafe = { row, snapshot };
    hideNeighborStructTooltip();

    const headerEl = $('neighborVisitHeader');
    const titleEl = $('neighborVisitTitle');
    const tagEl = $('neighborVisitTag');
    const subEl = $('neighborVisitSub');

    if (titleEl) {
      titleEl.textContent = `🏘️ [${row.town}] ${row.nickname}님의 커피브루`;
    }
    const hasGoldenAura = Boolean(snapshot.goldenAura) || Number(row.master_tier || 0) >= 3;
    if (headerEl) {
      headerEl.classList.toggle('is-golden-aura', hasGoldenAura);
    }
    if (tagEl) {
      if (row.isMe) {
        tagEl.textContent = '🏠 내 카페 미리보기';
        tagEl.classList.remove('hidden');
      } else if (row.isNpcShowcase) {
        tagEl.textContent = '✨ 진안 시범 쇼케이스';
        tagEl.classList.remove('hidden');
      } else if (hasGoldenAura) {
        tagEl.textContent = '👑 황금 플래그십';
        tagEl.classList.remove('hidden');
      } else {
        tagEl.classList.add('hidden');
      }
    }
    if (subEl) {
      subEl.textContent = row.subtitle
        ? row.subtitle
        : snapshot.isSynthesized
          ? '건축 단계와 분위기 점수를 바탕으로 재현된 이웃 매장 미리보기 (읽기 전용)'
          : '이웃 바리스타가 직접 꾸민 최신 데크 미리보기 (읽기 전용 · 내 매장 안전 유지)';
    }

    if ($('neighborVibeVal')) $('neighborVibeVal').textContent = (snapshot.vibe || row.cafe_vibe || 0).toLocaleString();
    if ($('neighborHeartsVal')) $('neighborHeartsVal').textContent = (row.likes_count || 0).toLocaleString();
    if ($('neighborDeckSizeVal')) $('neighborDeckSizeVal').textContent = `${snapshot.size}×${snapshot.size}`;
    if ($('neighborSigMenuVal')) $('neighborSigMenuVal').textContent = snapshot.signatureMenu || '☕ 진안 아메리카노';

    updateNeighborCheerButton();
    openModal('neighborVisitModal');

    // 모달 표시 직후 레이아웃이 잡힌 상태에서 읽기 전용 프리뷰 캔버스 시작
    requestAnimationFrame(() => {
      const canvasEl = $('neighborCafeCanvas');
      if (canvasEl && currentVisitedCafe && Cafe && typeof Cafe.startNeighborPreview === 'function') {
        Cafe.startNeighborPreview(
          canvasEl,
          snapshot,
          { town: row.town, nickname: row.nickname },
          (hit) => showNeighborStructTooltip(hit)
        );
      }
    });
  }

  function closeNeighborVisitModal(closeRankingToo = false) {
    if (Cafe && typeof Cafe.stopNeighborPreview === 'function') {
      Cafe.stopNeighborPreview();
    }
    hideNeighborStructTooltip();
    currentVisitedCafe = null;
    closeModal('neighborVisitModal');
    if (closeRankingToo) {
      closeModal('rankingModal');
    }
  }

  async function handleNeighborCheerClick() {
    if (!currentVisitedCafe) return;
    const { row } = currentVisitedCafe;
    const btn = $('neighborCheerBtn');
    if (btn) btn.disabled = true;

    const res = await Ranking.likeCafe(row.player_id, row.week_key);
    if (!res.ok) {
      AudioFX.wrong();
      showToast(res.reason);
      updateNeighborCheerButton();
      return;
    }

    if (Cafe && typeof Cafe.spawnNeighborCheerHearts === 'function') {
      Cafe.spawnNeighborCheerHearts();
    }
    if (res.allClearBonus > 0) {
      AudioFX.fanfare();
    } else {
      AudioFX.coin();
    }

    row.likes_count = (Number(row.likes_count) || 0) + 1;
    incrementCachedLikes(row.player_id);
    if ($('neighborHeartsVal')) $('neighborHeartsVal').textContent = row.likes_count.toLocaleString();
    updateNeighborCheerButton();
    if (cachedRankingData) drawRankingList(cachedRankingData);
    syncUI();
    if (Account) Account.scheduleAutoSave();

    if (res.allClearBonus > 0) {
      showToast(`🎉 오늘의 응원 5/5 올클리어! 🪙 +${res.totalGoldGain.toLocaleString()}G (올클리어 보너스 +1,000G) · 🫘 원두 +${res.beansGain}개!`);
    } else {
      showToast(`💗 [${row.town}] ${row.nickname}님 카페 응원 완료! 🪙 +${res.goldGain}G · 🫘 원두 +${res.beansGain}개 (${res.used}/${res.max})`);
    }
  }

  async function refreshRankingBoards(forceSync = false) {
    syncRankingCountdownNow();
    if (Account && Account.isLoggedIn()) {
      try {
        await Ranking.syncMyScore({ force: forceSync });
      } catch (err) {
        console.warn('[Ranking] syncMyScore error ignored during board refresh:', err && err.message);
      }
    }
    try {
      cachedRankingData = await Ranking.fetchBoards({ season: rankingSeasonView, force: Boolean(forceSync) });
    } catch (err) {
      console.warn('[Ranking] fetchBoards error:', err && err.message);
      cachedRankingData = null;
    }
    if (cachedRankingData && rankingSeasonView === 'current') {
      applyTitleTickerFromRankingData(cachedRankingData);
    }
    if (cachedRankingData && cachedRankingData.receivedNewLikes > 0) {
      syncUI();
      showToast(`💗 이웃 바리스타들에게 응원 하트 ♥ +${cachedRankingData.receivedNewLikes}개를 받았어요!`);
    }
    if (cachedRankingData) {
      drawRankingList(cachedRankingData);
    } else if ($('rankingContent')) {
      $('rankingContent').innerHTML = '<article class="list-card"><p class="lc-desc">랭킹을 불러오지 못했습니다. 상단 [새로고침]을 눌러 다시 시도해 주세요.</p></article>';
    }
  }

  async function renderRankingModal() {
    initRegionSelectOptions();
    syncAccountUI();
    syncRankingCountdownNow();
    if (rankingModalTab === 'monthly') {
      if ($('rankingMyFooter')) $('rankingMyFooter').classList.add('hidden');
      await refreshMonthlyView();
      return;
    }
    if ($('monthlySubTabs')) $('monthlySubTabs').classList.add('hidden');
    $('rankingContent').innerHTML = '<article class="list-card"><p class="lc-desc">진안군 실시간 순위를 불러오는 중...</p></article>';
    if ($('rankingMyFooter')) $('rankingMyFooter').classList.add('hidden');
    await refreshRankingBoards(false);
  }

  // ==================== 4-M) 월간 커피부릉 이벤트 (순위 · 출동 일지 · 우승 소환권 QR) ====================
  function syncMonthlyBannerDday() {
    const mdInfo = CBConfig.getKstMonthDayInfo();
    const mdEl = $('monthlyBannerDday');
    if (mdEl) mdEl.textContent = mdInfo.remainDays === 0 ? 'D-DAY' : 'D-' + mdInfo.remainDays;
  }

  async function refreshMonthlyView(options = {}) {
    const info = CBConfig.getKstMonthDayInfo();
    const box = $('rankingContent');
    if (!$('rankingModal') || $('rankingModal').classList.contains('hidden')) return;
    if (rankingModalTab !== 'monthly') return;

    if ($('rankingTabDesc')) {
      $('rankingTabDesc').textContent = CBConfig.MONTHLY_EVENT_CONFIG.resetNote;
    }

    if (monthlySubTab === 'log') {
      $('monthlySubTabs').classList.remove('hidden');
      $('monthlyBoardTabBtn').classList.toggle('active', false);
      $('monthlyLogTabBtn').classList.toggle('active', true);
      box.innerHTML = renderMonthlyLogCards();
      return;
    }

    $('monthlySubTabs').classList.remove('hidden');
    $('monthlyBoardTabBtn').classList.toggle('active', true);
    $('monthlyLogTabBtn').classList.toggle('active', false);
    box.innerHTML = '<div class="monthly-loading">순위를 불러오는 중...</div>';

    const me = State.getMonthlyEvent();
    const force = Boolean(options && options.force);
    const res = await window.CBRanking.fetchMonthlyStandings(info.monthKey, { force });
    const rows = res && res.ok && res.monthly ? res.monthly.rows || [] : [];
    const myRank = res && res.ok && res.monthly ? res.monthly.my_rank : null;
    const total = res && res.ok && res.monthly ? res.monthly.total_players || 0 : 0;
    box.innerHTML = renderMonthlyBoard(info, rows, myRank, total, me);
    bindMonthlyForm();
    if (window.CBRanking.syncMonthlySnapshot && ((me.pendingDelta || 0) > 0 || force)) {
      window.CBRanking.syncMonthlySnapshot({ force }).catch(() => {});
    }
  }

  function renderMonthlyBoard(info, rows, myRank, total, me) {
    const cfg = CBConfig.MONTHLY_EVENT_CONFIG;
    const dday = info.remainDays === 0 ? 'D-DAY' : 'D-' + info.remainDays;
    const ruleList = cfg.rules.map(function (r) { return '<li>' + r + '</li>'; }).join('');
    const rowHtml = rows.length
      ? rows.slice(0, cfg.boardSize).map(function (r) {
          const miniAv =
            window.CBAvatarRenderer && typeof window.CBAvatarRenderer.renderAvatarHtml === 'function'
              ? window.CBAvatarRenderer.renderAvatarHtml(r.avatar_config, {
                  mode: 'mini',
                  size: 36,
                  seed: r.nickname || 'jinan'
                })
              : '';
          const rowRegion = r.region || r.town || '진안읍';
          const rowPlace = r.target_place || r.dispatch_place || '';
          return '<div class="monthly-row' + (r.is_me ? ' is-me' : '') + '">'
            + '<span class="monthly-rank">' + r.rank_no + '</span>'
            + '<span class="monthly-who monthly-who-wrap">' + miniAv + '<span><span class="monthly-town-pill">[' + escapeHtml(rowRegion) + ']</span><strong>' + escapeHtml(r.nickname) + '</strong>' + verifiedBadgeHtml(r.is_verified)
            + '</span></span>'
            + '<span class="monthly-wish">' + (rowPlace ? '📍 ' + escapeHtml(rowPlace) : '희망지 미입력')
            + '<small>' + escapeHtml(r.dispatch_note || '') + '</small></span>'
            + '<span class="monthly-score">' + Number(r.monthly_score || 0).toLocaleString() + '</span>'
            + '</div>';
        }).join('')
      : '<div class="monthly-empty">아직 이번 달 기록이 없습니다. 사천성을 한 판 클리어하면 점수가 쌓입니다.</div>';

    const head =
      '<div class="monthly-head-box">'
      + '<div class="monthly-dday">' + dday + '<small>' + info.monthKey + ' · 남은 ' + info.remainDays + '일</small></div>'
      + '<p class="monthly-sub">' + cfg.subtitle + '<br><small>' + cfg.resetNote + '</small></p>'
      + '</div>'
      + '<ul class="monthly-rules">' + ruleList + '</ul>'
      + '<div class="monthly-board-head"><span>순위</span><span>바리스타</span><span>희망지 · 사연</span><span>점수</span></div>'
      + '<div class="monthly-board">' + rowHtml + '</div>';

    const helpRows = (cfg.scoreHelp || []).map(function (line) { return '<li>' + line + '</li>'; }).join('');
    const helpBox = '<details class="monthly-help"><summary>점수는 어떻게 계산되나요?</summary><ul>' + helpRows + '</ul></details>';

    const myLine = (myRank ? '내 순위 <strong>' + myRank + '위</strong> / ' : '')
      + '참가 ' + total + '명 · 이번 달 ' + Number(me.monthlyScore || 0).toLocaleString() + '점';

    const localChecked = me.isJinanLocal === true ? 'checked' : '';
    const remoteChecked = me.isJinanLocal === false ? 'checked' : '';

    const form =
      '<div class="monthly-form" style="text-align:center;">'
      + '<div class="monthly-form-title">🚚 내 출장지 · 비공개 연락처 등록</div>'
      + '<p class="monthly-form-warn" style="margin-bottom:10px;">현재 등록된 출장지: <strong>' + escapeHtml(me.dispatchPlace ? '📍 ' + me.dispatchPlace : '미등록') + '</strong>'
      + (me.deliveryContact ? ' · 연락처 🔒 저장됨' : '') + '</p>'
      + '<button id="monthlyOpenDispatchModalBtn" type="button" class="dispatch-btn-save" style="width:100%;min-height:46px;">🚚 내 출장지 등록 / 수정하기</button>'
      + '<p class="monthly-disclaimer" style="margin-top:8px;">' + cfg.disclaimer + '</p>'
      + '</div>';

    return head + helpBox + '<div class="monthly-my-line">' + myLine + '</div>' + form;
  }

  function renderMonthlyLogCards() {
    const logs = Array.isArray(CBConfig.COFFEE_VROOM_DISPATCH_LOGS) ? CBConfig.COFFEE_VROOM_DISPATCH_LOGS : [];
    if (!logs.length) return '<div class="monthly-empty">아직 출동 일지가 없습니다.</div>';
    return logs.map(function (log) {
      const photos = (log.photos || []).map(function (p) {
        return '<img class="monthly-log-photo" src="' + escapeHtml(p.src) + '" alt="' + escapeHtml(p.alt || '')
          + '" loading="lazy" decoding="async" onerror="this.style.display=\'none\'">';
      }).join('');
      return '<article class="monthly-log-card">'
        + '<header><strong>' + escapeHtml(log.title || '') + '</strong><small>' + escapeHtml(log.dateText || '') + '</small></header>'
        + '<p class="monthly-log-place">📍 ' + escapeHtml(log.place || '') + '</p>'
        + '<p class="monthly-log-body">' + escapeHtml(log.body || '') + '</p>'
        + photos
        + '<footer>우승자 ' + escapeHtml(log.winnerNickname || '') + '</footer>'
        + '</article>';
    }).join('');
  }

  function openDispatchRegisterModal() {
    initRegionSelectOptions();
    const me = State.ensureMonthlyEvent ? State.ensureMonthlyEvent() : {};
    const sess = Account ? Account.getSession() : null;
    const st = State.get();
    const curRegion = (sess && sess.town) || (st.profile && (st.profile.town || st.profile.region)) || '진안읍';
    const sel = $('dispatchRegionSelect');
    if (sel) {
      fillTownSelect(sel, curRegion);
    }
    const placeInput = $('dispatchTargetPlaceInput');
    if (placeInput) {
      placeInput.value = me.dispatchPlace || '';
    }
    const contactInput = $('dispatchContactInput');
    if (contactInput) {
      contactInput.value = me.deliveryContact || '';
    }
    const verBox = $('dispatchVerifiedNotice');
    if (verBox) {
      verBox.classList.toggle('hidden', !(State.isQrVerified && State.isQrVerified()));
    }
    openModal('dispatchRegisterModal');
  }

  function handleQrCheckinParam() {
    try {
      const params = new URLSearchParams(window.location.search || '');
      const raw = String(params.get('checkin') || '').trim().toLowerCase();
      if (raw !== 'brewlab' && raw !== 'coffeebrew') return;
      if (State && typeof State.markQrVerified === 'function') {
        const res = State.markQrVerified(raw);
        // 새로고침 시 중복 토스트 방지를 위해 URL 쿼리 파라미터만 깔끔하게 정리
        params.delete('checkin');
        const nextSearch = params.toString();
        const nextUrl = window.location.pathname + (nextSearch ? `?${nextSearch}` : '') + (window.location.hash || '');
        if (window.history && typeof window.history.replaceState === 'function') {
          window.history.replaceState(null, '', nextUrl);
        }
        setTimeout(() => {
          // 접속 즉시 쿠폰 팝업은 띄우지 않고, 환영 토스트만 표시
          showToast('📍 커피브루 진안 매장 인증이 완료되었습니다! (월간 커피부릉 출동 자격 획득)');
        }, 600);
        // DB(rankings.is_verified)에도 즉시 인증 반영 (행이 아직 없으면 다음 점수 동기화 때 is_verified=true 로 저장)
        if (Ranking && Ranking.markStoreVerified) Ranking.markStoreVerified().catch(() => {});
        if (Ranking && Ranking.syncMyScore) Ranking.syncMyScore({ force: true }).catch(() => {});
        if (Ranking && Ranking.syncMonthlySnapshot) Ranking.syncMonthlySnapshot({ force: true }).catch(() => {});
      }
    } catch {
      // ignore URL parsing errors
    }
  }

  // ==================== 📅 7일 출석부 (사천성 1판 클리어 연동) ====================
  let attendanceInFlight = false;

  function getAttendanceRewardList() {
    return Array.isArray(CBConfig.ATTENDANCE_REWARDS) ? CBConfig.ATTENDANCE_REWARDS : [];
  }

  function syncAttendanceBanner() {
    const pill = $('attendanceBannerPill');
    const sub = $('attendanceBannerSub');
    if (!pill || !State.getAttendanceView) return;
    const v = State.getAttendanceView();
    pill.textContent = `${v.stampedDays}/7`;
    if (sub) {
      sub.textContent = v.claimedToday
        ? '오늘 도장 완료! 내일 또 만나요'
        : v.clearedToday
          ? '도장을 찍는 중이에요...'
          : '사천성 1판 클리어하면 오늘의 도장!';
    }
  }

  function fmtKstShort(isoOrMs) {
    const d = new Date(isoOrMs);
    if (Number.isNaN(d.getTime())) return '';
    const k = new Date(d.getTime() + 9 * 3600 * 1000);
    return `${k.getUTCMonth() + 1}/${k.getUTCDate()} ${String(k.getUTCHours()).padStart(2, '0')}:${String(k.getUTCMinutes()).padStart(2, '0')}`;
  }

  function renderAttendanceModal(opts = {}) {
    const rewards = getAttendanceRewardList();
    const v = State.getAttendanceView();
    const stamped = opts.justStampedDay ? Math.max(v.stampedDays, Number(opts.justStampedDay)) : v.stampedDays;
    const justDay = Number(opts.justStampedDay) || 0;
    const grid = $('attendanceGrid');
    if (grid) {
      grid.innerHTML = rewards
        .map((r) => {
          const done = r.day <= stamped;
          const isToday = justDay === r.day;
          const cls = ['att-cell', done ? 'is-done' : '', isToday ? 'is-today' : '', r.special ? 'is-special' : ''].filter(Boolean).join(' ');
          return `<div class="${cls}">
            <span class="att-day">${r.day}일 차</span>
            <span class="att-ico" aria-hidden="true">${r.ico}</span>
            <span class="att-lbl">${escapeHtml(r.label)}</span>
            ${done ? '<span class="att-stamp" aria-hidden="true">완료</span>' : ''}
          </div>`;
        })
        .join('');
    }
    const sub = $('attendanceSub');
    if (sub) {
      sub.textContent = v.claimedToday || justDay
        ? `오늘 도장 완료! (${stamped}/7)`
        : '사천성 1판을 클리어하면 오늘의 도장이 찍혀요!';
    }
    const todayBox = $('attendanceTodayBox');
    if (todayBox) {
      const rw = rewards.find((r) => r.day === justDay);
      if (rw) {
        todayBox.classList.remove('hidden');
        todayBox.innerHTML = `<strong>${justDay}일 차 도장 완료!</strong><span>${rw.ico} ${escapeHtml(rw.label)} ${rw.special ? '발급!' : '지급!'}</span>`;
      } else {
        todayBox.classList.add('hidden');
      }
    }
    const cBox = $('attendanceCouponBox');
    if (cBox) {
      const cp = opts.coupon || (justDay === 7 ? v.coupon : null);
      if (cp && cp.expires_at) {
        cBox.classList.remove('hidden');
        cBox.innerHTML = `<strong>☕ 아메리카노 대왕사이즈 무료 쿠폰 1매 발급!</strong>
          <span>유효기간: ${escapeHtml(fmtKstShort(cp.expires_at))} 까지 (발급일로부터 7일)</span>
          <small>매장 카운터의 [쿠폰 사용 QR]을 스캔해 직원 앞에서 사용하세요. 완주 다음 날부터 1일 차부터 새로 시작해요.</small>`;
      } else {
        cBox.classList.add('hidden');
      }
    }
  }

  async function openAttendanceModal(opts = {}) {
    renderAttendanceModal(opts);
    openModal('attendanceModal');
    if (!opts.justStampedDay && Ranking && Ranking.getAttendanceStatus) {
      const st = await Ranking.getAttendanceStatus();
      if (st && st.ok) {
        State.syncAttendanceFromServer(st);
        renderAttendanceModal(opts);
        syncAttendanceBanner();
      }
    }
  }

  // 오늘(KST) 사천성을 1판 이상 클리어했고 아직 도장을 못 찍었다면 서버에 출석 도장 요청 → 보상 지급 + 출석부 팝업
  async function maybeClaimAttendance() {
    if (attendanceInFlight || !State.getAttendanceView) return;
    const v = State.getAttendanceView();
    if (v.claimedToday || !v.clearedToday) return;
    attendanceInFlight = true;
    try {
      const res = await Ranking.claimAttendance();
      if (res && res.ok) {
        const applied = State.applyAttendanceResult(res);
        syncHud();
        syncAttendanceBanner();
        if (Account) Account.scheduleAutoSave();
        setTimeout(() => {
          if (AudioFX.gachaSsrFanfare) AudioFX.gachaSsrFanfare();
          else AudioFX.coin();
          launchGoldenConfetti();
          if (applied.reward && (applied.reward.beans || applied.reward.gold)) {
            flyRewards(applied.reward.beans || 0, applied.reward.gold || 0);
          }
          renderAttendanceModal({ justStampedDay: applied.day, coupon: res.coupon });
          openModal('attendanceModal');
        }, 1100);
      } else if (res && res.reason === 'already_claimed_today') {
        State.syncAttendanceFromServer({ ok: true, stamped_days: res.day_no, claimed_today: true });
        syncAttendanceBanner();
      }
      // 오프라인이면 조용히 보류 → 다음 접속·온라인 복귀 시 다시 시도
    } finally {
      attendanceInFlight = false;
    }
  }

  // ==================== 🎟️ 매장 쿠폰 사용 (?qr=use_coupon) ====================
  let couponClockTimer = null;
  let couponCache = [];
  let cachedCouponStoreName = '';

  function getCouponStoreName() {
    if (cachedCouponStoreName) return cachedCouponStoreName;
    const names = CBConfig.COUPON_STORE_NAMES || {};
    let key = '';
    try {
      key = String(new URLSearchParams(window.location.search || '').get('store') || '').trim().toLowerCase();
    } catch {
      key = '';
    }
    return names[key] || (key ? key.slice(0, 20) : names.default || '커피브루');
  }

  function renderCouponList(list, emptyMsg) {
    const el = $('couponList');
    if (!el) return;
    couponCache = Array.isArray(list) ? list : [];
    if (couponCache.length === 0) {
      el.innerHTML = `<div class="cpn-empty">${escapeHtml(emptyMsg || '사용 가능한 쿠폰이 없어요. 7일 출석부를 완주하면 쿠폰을 받아요!')}</div>`;
      return;
    }
    el.innerHTML = couponCache
      .map(
        (c) => `<article class="cpn-card">
          <div class="cpn-card-ico" aria-hidden="true">☕</div>
          <div class="cpn-card-body">
            <strong>아메리카노 대왕사이즈 무료</strong>
            <span>${escapeHtml(c.user_nickname || '')} · ${escapeHtml(c.region || '')}</span>
            <small>유효기간 ${escapeHtml(fmtKstShort(c.expires_at))} 까지</small>
          </div>
          <button type="button" class="cpn-use-btn" data-coupon-use="${escapeHtml(c.id)}">지금 바로 쿠폰 사용하기</button>
        </article>`
      )
      .join('');
    el.querySelectorAll('[data-coupon-use]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AudioFX.click();
        confirmUseCoupon(btn.getAttribute('data-coupon-use'));
      });
    });
  }

  async function loadCouponsForDevice() {
    const el = $('couponList');
    if (el) el.innerHTML = '<div class="cpn-empty">쿠폰을 불러오는 중...</div>';
    const res = await Ranking.getMyCoupons();
    if (res && res.ok) {
      renderCouponList(res.coupons);
    } else {
      renderCouponList([], '서버에 연결할 수 없어요. 인터넷 연결 후 다시 열어 주세요.');
    }
  }

  function fillCouponRegionSelect() {
    const sel = $('couponLookupRegion');
    if (!sel || sel.options.length > 0) return;
    sel.innerHTML = '<option value="">소속 읍·면 (선택 안 함)</option>' +
      VALID_PROFILE_REGIONS.map((r) => `<option value="${r}">${r}</option>`).join('');
  }

  async function openCouponUseModal() {
    if ($('couponStoreName')) $('couponStoreName').textContent = `📍 ${getCouponStoreName()}`;
    if ($('couponListView')) $('couponListView').classList.remove('hidden');
    if ($('couponReceiptView')) $('couponReceiptView').classList.add('hidden');
    fillCouponRegionSelect();
    openModal('couponUseModal');
    await loadCouponsForDevice();
  }

  function confirmUseCoupon(couponId) {
    openConfirmModal({
      icon: '🎟️',
      title: '쿠폰을 사용할까요?',
      message: '카운터 직원 앞에서 누르셨나요? 사용 처리 후 재사용이 불가합니다.',
      onConfirm: async () => {
        const store = getCouponStoreName();
        const res = await Ranking.useCoupon(couponId, store);
        if (res && res.ok) {
          const coupon = couponCache.find((c) => c.id === couponId) || {};
          showCouponReceipt({ ...res, user_nickname: res.user_nickname || coupon.user_nickname, used_store: res.used_store || store });
        } else {
          AudioFX.wrong();
          showToast(
            res && res.reason === 'not_available'
              ? '이미 사용했거나 기간이 지난 쿠폰이에요.'
              : '쿠폰 사용 처리에 실패했어요. 인터넷 연결을 확인해 주세요.'
          );
          loadCouponsForDevice();
        }
      }
    });
  }

  function stopCouponClock() {
    if (couponClockTimer) {
      clearInterval(couponClockTimer);
      couponClockTimer = null;
    }
  }

  function showCouponReceipt(info) {
    if ($('couponListView')) $('couponListView').classList.add('hidden');
    const view = $('couponReceiptView');
    if (view) {
      view.classList.remove('hidden', 'is-stamped');
      void view.offsetWidth;
      view.classList.add('is-stamped');
    }
    if ($('couponReceiptStore')) {
      const stName = info.used_store || getCouponStoreName();
      $('couponReceiptStore').textContent = `📍 ${stName} 인증 완료`;
    }
    if ($('couponReceiptNick')) $('couponReceiptNick').textContent = info.user_nickname ? `${info.user_nickname} 님` : '';
    if ($('couponReceiptDate')) {
      const d = info.used_at ? new Date(info.used_at) : new Date();
      const k = new Date(d.getTime() + 9 * 3600 * 1000);
      $('couponReceiptDate').textContent = `${k.getUTCFullYear()}.${String(k.getUTCMonth() + 1).padStart(2, '0')}.${String(k.getUTCDate()).padStart(2, '0')} 사용`;
    }
    const tick = () => {
      const k = new Date(Date.now() + 9 * 3600 * 1000);
      const clock = $('couponClock');
      if (clock) {
        clock.textContent = [k.getUTCHours(), k.getUTCMinutes(), k.getUTCSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
      }
    };
    stopCouponClock();
    tick();
    couponClockTimer = setInterval(tick, 1000);
    if (AudioFX.gachaSsrFanfare) AudioFX.gachaSsrFanfare();
    else AudioFX.coin();
  }

  function closeCouponUseModal() {
    stopCouponClock();
    closeModal('couponUseModal');
    // 닫은 뒤 새로고침해도 다시 열리지 않도록 ?qr= 파라미터 정리
    try {
      const params = new URLSearchParams(window.location.search || '');
      if (params.has('qr') || params.has('store')) {
        params.delete('qr');
        params.delete('store');
        const qs = params.toString();
        window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : '') + (window.location.hash || ''));
      }
    } catch {
      // ignore
    }
  }

  function handleCouponQrParam() {
    try {
      const params = new URLSearchParams(window.location.search || '');
      if (String(params.get('qr') || '').trim().toLowerCase() !== 'use_coupon') return;
      cachedCouponStoreName = getCouponStoreName();
      setTimeout(() => {
        openCouponUseModal();
        // 모달을 띄운 직후 ?qr= / ?store= 파라미터 정리 (새로고침 중복 오픈 방지)
        try {
          const p2 = new URLSearchParams(window.location.search || '');
          if (p2.has('qr') || p2.has('store')) {
            p2.delete('qr');
            p2.delete('store');
            const qs = p2.toString();
            if (window.history && typeof window.history.replaceState === 'function') {
              window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : '') + (window.location.hash || ''));
            }
          }
        } catch {
          // ignore
        }
      }, 300);
    } catch {
      // ignore
    }
  }

  function bindAttendanceAndCoupon() {
    if ($('openAttendanceBtn')) {
      $('openAttendanceBtn').addEventListener('click', () => {
        AudioFX.click();
        openAttendanceModal({});
      });
    }
    const closeAtt = () => {
      AudioFX.click();
      closeModal('attendanceModal');
    };
    if ($('attendanceCloseX')) $('attendanceCloseX').addEventListener('click', closeAtt);
    if ($('attendanceOkBtn')) $('attendanceOkBtn').addEventListener('click', closeAtt);
    if ($('attendanceMyCouponBtn')) {
      $('attendanceMyCouponBtn').addEventListener('click', () => {
        AudioFX.click();
        closeModal('attendanceModal');
        openCouponUseModal();
      });
    }
    if ($('couponCloseX')) {
      $('couponCloseX').addEventListener('click', () => {
        AudioFX.click();
        closeCouponUseModal();
      });
    }
    if ($('couponLookupForm')) {
      $('couponLookupForm').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const nick = $('couponLookupNick') ? $('couponLookupNick').value.trim() : '';
        const region = $('couponLookupRegion') ? $('couponLookupRegion').value : '';
        if (!nick) {
          showToast('닉네임을 입력해 주세요');
          return;
        }
        const btn = $('couponLookupBtn');
        if (btn) btn.disabled = true;
        const res = await Ranking.getMyCoupons(nick, region);
        if (btn) btn.disabled = false;
        if (res && res.ok) {
          renderCouponList(res.coupons, `'${nick}' 닉네임으로 사용 가능한 쿠폰을 찾지 못했어요. 닉네임·읍면을 확인해 주세요.`);
          AudioFX.click();
        } else {
          AudioFX.wrong();
          showToast('서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.');
        }
      });
    }
  }

  // ==================== 📖 진안고원 명소·특산물 도감 (11개 읍·면 로컬 스토리텔링) ====================
  let jinanEncFilter = 'all';

  function syncJinanEncyclopediaBanner() {
    const pill = $('jinanEncBannerPill');
    const sub = $('jinanEncBannerSub');
    if (!pill || !State.getJinanEncyclopediaStatus) return;
    const stEnc = State.getJinanEncyclopediaStatus();
    if (stEnc.unclaimedCount > 0) {
      pill.textContent = `🎁 ${stEnc.unclaimedCount}건`;
      pill.classList.add('has-unclaimed');
      if (sub) sub.textContent = `새로 발견한 진안 이야기 ${stEnc.unclaimedCount}건의 보상을 받으세요!`;
    } else {
      pill.textContent = `${stEnc.discoveredCount}/${stEnc.totalCount}`;
      pill.classList.remove('has-unclaimed');
      if (sub) {
        sub.textContent =
          stEnc.discoveredCount >= stEnc.totalCount
            ? '진안군 11개 읍·면 명소·특산물 도감 올클리어 완료!'
            : '사천성 패를 맞춰 11개 읍·면 이야기 & 보상 해금!';
      }
    }
  }

  function renderJinanEncyclopediaModal() {
    if (!State.getJinanEncyclopediaStatus) return;
    const stEnc = State.getJinanEncyclopediaStatus();
    const pct = stEnc.totalCount > 0 ? Math.round((stEnc.discoveredCount / stEnc.totalCount) * 100) : 0;
    if ($('jinanEncProgressText')) {
      $('jinanEncProgressText').innerHTML = `발견한 진안 이야기 <strong>${stEnc.discoveredCount} / ${stEnc.totalCount}</strong> (${pct}%)`;
    }
    if ($('jinanEncBarFill')) $('jinanEncBarFill').style.width = `${pct}%`;
    const unc = $('jinanEncUnclaimedPill');
    if (unc) {
      if (stEnc.unclaimedCount > 0) {
        unc.textContent = `🎁 미수령 보상 ${stEnc.unclaimedCount}건`;
        unc.classList.remove('hidden');
      } else {
        unc.classList.add('hidden');
      }
    }

    const grid = $('jinanEncGrid');
    if (!grid) return;
    const tileMap = CBConfig.TILE_MAP || {};
    const filtered =
      jinanEncFilter === 'all'
        ? stEnc.items
        : stEnc.items.filter((it) => it.category === jinanEncFilter);

    grid.innerHTML = filtered
      .map((item) => {
        const tile = tileMap[item.id] || { bg: '#FFF7E8', border: '#C9B393', svg: '🌿' };
        const isClaimable = item.unlocked && !item.rewardClaimed;
        const mapUrl = `https://map.naver.com/p/search/${encodeURIComponent(item.mapQuery || ('전북 진안군 ' + item.title))}`;
        const cardCls = `jinan-enc-card${item.unlocked ? '' : ' is-locked'}${isClaimable ? ' is-claimable' : ''}`;
        const descHtml = item.unlocked
          ? `<p class="jinan-enc-desc">${escapeHtml(item.detail || item.tagline)}</p>`
          : `<p class="jinan-enc-desc">사천성에서 <strong>${escapeHtml(item.title)}</strong> 패를 1쌍 맞추면 진안 이야기와 보상이 열립니다!</p>`;
        const actionHtml = item.unlocked
          ? `<div class="jinan-enc-actions">
              ${
                isClaimable
                  ? `<button type="button" class="jinan-enc-claim-btn" data-enc-claim="${escapeHtml(item.id)}">🎁 발견 보상 받기 (🫘+${item.rewardBeans} · 🪙+${item.rewardGold.toLocaleString()}G)</button>`
                  : ''
              }
              <a class="jinan-enc-map-link" href="${mapUrl}" target="_blank" rel="noopener noreferrer">📍 네이버 지도에서 보기 ↗</a>
            </div>`
          : '';

        return `<article class="${cardCls}">
          <div class="jinan-enc-card-top">
            <div class="jinan-enc-icon" style="background:${tile.bg};border-color:${tile.border}">${tile.svg || '🌿'}</div>
            <div class="jinan-enc-meta">
              <span class="jinan-enc-town">${escapeHtml(item.town)}</span>
              <h3 class="jinan-enc-title">${item.unlocked ? escapeHtml(item.title) : '???'}</h3>
              <div class="jinan-enc-count">${item.unlocked ? `누적 ${item.matchCount.toLocaleString()}쌍 매칭` : `${escapeHtml(item.categoryLabel)} · 미발견`}</div>
            </div>
          </div>
          ${descHtml}
          ${actionHtml}
        </article>`;
      })
      .join('');

    grid.querySelectorAll('[data-enc-claim]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-enc-claim');
        if (!id || !State.claimJinanEncyclopediaReward) return;
        const res = State.claimJinanEncyclopediaReward(id);
        if (res && res.ok) {
          AudioFX.coin();
          flyRewards(res.beans, res.gold);
          syncHud();
          syncJinanEncyclopediaBanner();
          renderJinanEncyclopediaModal();
          if (Account) Account.scheduleAutoSave();
          showToast(`📖 [${res.entry.title}] 도감 발견 보상! 🫘 +${res.beans} · 🪙 +${res.gold.toLocaleString()}G`);
        } else {
          AudioFX.wrong();
          showToast((res && res.reason) || '보상을 수령할 수 없습니다.');
        }
      });
    });
  }

  function openJinanEncyclopediaModal() {
    renderJinanEncyclopediaModal();
    openModal('jinanEncyclopediaModal');
  }

  function bindJinanEncyclopedia() {
    const openBtn = $('openJinanEncyclopediaBtn');
    if (openBtn) {
      openBtn.addEventListener('click', () => {
        AudioFX.click();
        openJinanEncyclopediaModal();
      });
    }
    const closeBtn = $('jinanEncCloseBtn');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        AudioFX.click();
        closeModal('jinanEncyclopediaModal');
      });
    }
    const filterRow = $('jinanEncFilterRow');
    if (filterRow) {
      filterRow.querySelectorAll('[data-enc-cat]').forEach((tab) => {
        tab.addEventListener('click', () => {
          AudioFX.click();
          jinanEncFilter = tab.getAttribute('data-enc-cat') || 'all';
          filterRow.querySelectorAll('[data-enc-cat]').forEach((t) => {
            t.classList.toggle('is-active', t === tab);
          });
          renderJinanEncyclopediaModal();
        });
      });
    }
  }

  function bindMonthlyForm() {
    const openBtn = $('monthlyOpenDispatchModalBtn');
    if (openBtn) {
      openBtn.addEventListener('click', () => {
        AudioFX.click();
        openDispatchRegisterModal();
      });
    }
  }

  const NOTICE_HIDE_DATE_KEY = 'coffeebrew_monthly_notice_hide_date';

  function closeMonthlyNoticeModal(opts) {
    const toPuzzle = Boolean(opts && opts.toPuzzle);
    const chk = $('monthlyNoticeHideTodayChk');
    if (chk && chk.checked) {
      try {
        localStorage.setItem(NOTICE_HIDE_DATE_KEY, CBConfig.getKstDateKey());
      } catch {
        // ignore storage quota error
      }
    }
    closeModal('monthlyNoticeModal');
    // 보류된 오프라인 정산 영수증 이어 띄우기 (퍼즐 직행 시에는 퍼즐 종료 후 카페 복귀 때 표시)
    if (window.__deferOfflineReceipt && !toPuzzle) {
      window.__deferOfflineReceipt = false;
      setTimeout(() => checkAndShowOfflineReceipt(), 200);
    }
  }

  // 반환값: 공지 팝업을 실제로 열었으면 true
  function maybeOpenMonthlyEventNotice() {
    if (inTitleScreen) return false;
    if (isEarlyLobbyLockedNow()) return false;
    if (!State.get().tutorialCompleted) return false;
    if (document.querySelector('.modal-backdrop:not(.hidden)')) return false;
    const me = State.getMonthlyEvent ? State.getMonthlyEvent() : null;
    if (me && me.pendingWin && me.pendingWin.code) return false;
    try {
      const hiddenDate = localStorage.getItem(NOTICE_HIDE_DATE_KEY);
      if (hiddenDate && hiddenDate === CBConfig.getKstDateKey()) return false;
    } catch {
      // ignore
    }
    openMonthlyEventNoticeModal();
    return true;
  }

  function buildMonthlyMedalSvg(rank) {
    if (rank === 1) {
      return `<svg class="mn-medal-svg is-gold" viewBox="0 0 72 56" width="56" height="44" aria-hidden="true">
        <path d="M18,36 Q8,28 12,16 M18,36 Q12,30 15,20 M54,36 Q64,28 60,16 M54,36 Q60,30 57,20" fill="none" stroke="#d97706" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M23,11 H49 V24 Q49,36 36,38 Q23,36 23,24 Z" fill="url(#mnGoldG)" stroke="#5c2d0c" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M23,15 H16 Q15,25 23,26 M49,15 H56 Q57,25 49,26" fill="none" stroke="#b45309" stroke-width="2.6" stroke-linecap="round"/>
        <rect x="32" y="38" width="8" height="7" fill="#d97706" stroke="#5c2d0c" stroke-width="2"/>
        <rect x="24" y="45" width="24" height="7" rx="2.5" fill="#6b3410" stroke="#3b1a06" stroke-width="2"/>
        <polygon points="36,16 38.2,21 43.5,21.5 39.4,25 40.6,30.2 36,27.4 31.4,30.2 32.6,25 28.5,21.5 33.8,21" fill="#fff9db" stroke="#8a4b08" stroke-width="1"/>
        <defs><linearGradient id="mnGoldG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff3a1"/><stop offset="55%" stop-color="#fab005"/><stop offset="100%" stop-color="#d97706"/></linearGradient></defs>
      </svg>`;
    }
    const isSilver = rank === 2;
    const fill1 = isSilver ? '#f1f5f9' : '#f3c69f';
    const fill2 = isSilver ? '#94a3b8' : '#b86228';
    const rib1 = isSilver ? '#3b82f6' : '#c2410c';
    const rib2 = isSilver ? '#1d4ed8' : '#9a3412';
    const stroke = isSilver ? '#334155' : '#5c2a0c';
    return `<svg class="mn-medal-svg ${isSilver ? 'is-silver' : 'is-bronze'}" viewBox="0 0 56 58" width="44" height="46" aria-hidden="true">
      <polygon points="18,34 11,54 20,48 26,55 28,36" fill="${rib1}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>
      <polygon points="38,34 45,54 36,48 30,55 28,36" fill="${rib2}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>
      <circle cx="28" cy="24" r="18" fill="${fill2}" stroke="${stroke}" stroke-width="2.2"/>
      <circle cx="28" cy="24" r="13.5" fill="${fill1}" stroke="${stroke}" stroke-width="1.6"/>
      <text x="28" y="30" text-anchor="middle" font-size="18" font-weight="900" fill="${stroke}">${rank}</text>
    </svg>`;
  }

  function buildMonthlyRewardIconHtml(rank) {
    if (rank === 1) {
      return `<img class="mn-reward-truck-img" src="assets/special_coffeebureung_truck.webp" alt="" aria-hidden="true" loading="lazy" decoding="async" />`;
    }
    return `<svg class="mn-reward-ticket-svg" viewBox="0 0 46 24" width="38" height="20" aria-hidden="true">
      <rect x="2" y="4" width="28" height="16" rx="3" fill="#ffd43b" stroke="#5c2d0c" stroke-width="1.8" transform="rotate(-8 16 12)"/>
      <polygon points="15,8 16.5,11 19.8,11.3 17.3,13.4 18,16.5 15,14.8 12,16.5 12.7,13.4 10.2,11.3 13.5,11" fill="#fff9db"/>
      <ellipse cx="34" cy="14" rx="5.5" ry="7" fill="#6f4518" stroke="#3b1d0a" stroke-width="1.6" transform="rotate(18 34 14)"/>
      <ellipse cx="39" cy="16" rx="4.5" ry="6" fill="#8b5a2b" stroke="#3b1d0a" stroke-width="1.5" transform="rotate(-14 39 16)"/>
    </svg>`;
  }

  function renderMonthlyNoticePodiumHtml(rows, isOffline) {
    const slots = [
      { rank: 2, cls: 'is-rank2', badgeCls: 'is-silver', reward: '럭키 가챠 10회권<br />+ 원두 500개', row: rows[1] || null },
      { rank: 1, cls: 'is-rank1', badgeCls: 'is-gold', reward: '🚚 실제 커피차<br />출동 확정 대기!', row: rows[0] || null },
      { rank: 3, cls: 'is-rank3', badgeCls: 'is-bronze', reward: '럭키 가챠 5회권<br />+ 원두 300개', row: rows[2] || null }
    ];
    return slots
      .map((s) => {
        const r = s.row;
        const scoreNum = r ? Number(r.monthly_score || 0) : 0;
        const hasEntry = Boolean(r && scoreNum > 0);
        const regionName = r ? escapeHtml(r.region || r.town || '진안읍') : '';
        const targetPlace = r ? escapeHtml((r.target_place || r.dispatch_place || '').trim()) : '';
        const nick = r ? escapeHtml(r.nickname || '바리스타') : '';
        const verHtml = r && r.is_verified ? verifiedBadgeHtml(true) : '';
        let nameplateHtml = '';
        if (hasEntry) {
          nameplateHtml = `<span class="mn-slot-l1">[${s.rank}위] ${regionName}</span><span class="mn-slot-l2">${nick}${verHtml}</span>${targetPlace ? `<span class="mn-slot-place">📍 ${targetPlace}</span>` : ''}`;
        } else {
          nameplateHtml = `<span class="mn-slot-l1">[${s.rank}위] ${isOffline ? '오프라인' : '도전자 모집'}</span>`;
        }
        const scoreTxt = hasEntry ? `${scoreNum.toLocaleString()}점` : '첫 도전 대기!';
        return `
          <div class="mn-podium-col ${s.cls}">
            <div class="mn-trophy-badge" aria-hidden="true">${buildMonthlyMedalSvg(s.rank)}</div>
            <div class="mn-pedestal">
              <div class="mn-slot-badge ${s.badgeCls}">${nameplateHtml}</div>
              <div class="mn-slot-score">${scoreTxt}</div>
              <div class="mn-reward-box">
                ${buildMonthlyRewardIconHtml(s.rank)}
                <div class="mn-slot-reward ${s.rank === 1 ? 'is-gold-reward' : ''}">${s.reward}</div>
              </div>
            </div>
          </div>`;
      })
      .join('');
  }

  async function openMonthlyEventNoticeModal() {
    const modal = $('monthlyNoticeModal');
    if (!modal) return;
    const info = CBConfig.getKstMonthDayInfo();
    const ddayLabel = info.remainDays === 0 ? 'D-DAY' : `D-${info.remainDays}`;
    const timerEl = $('monthlyNoticeTimerText');
    if (timerEl) {
      timerEl.textContent = `⏱️ 남은 시간: ${ddayLabel} (매월 말일 24:00 마감!)`;
    }
    const chk = $('monthlyNoticeHideTodayChk');
    if (chk) chk.checked = false;

    const podiumEl = $('monthlyNoticePodium');
    if (podiumEl) {
      podiumEl.innerHTML = renderMonthlyNoticePodiumHtml([], false);
    }
    openModal('monthlyNoticeModal');

    try {
      const res = window.CBRanking && window.CBRanking.fetchMonthlyStandings
        ? await window.CBRanking.fetchMonthlyStandings(info.monthKey)
        : { ok: false, offline: true };
      if (!podiumEl) return;
      if (!res || !res.ok || !res.monthly) {
        podiumEl.innerHTML = renderMonthlyNoticePodiumHtml([], true);
        return;
      }
      const rows = (res.monthly.rows || []).slice(0, 3);
      podiumEl.innerHTML = renderMonthlyNoticePodiumHtml(rows, false);
    } catch {
      if (podiumEl) {
        podiumEl.innerHTML = renderMonthlyNoticePodiumHtml([], true);
      }
    }
  }

  async function maybeShowMonthlyWinner() {
    if (!$('rankingModal') || !$('rankingModal').classList.contains('hidden')) return;
    if (document.querySelector('.modal-backdrop:not(.hidden)')) return;
    const curMe = State.getMonthlyEvent ? State.getMonthlyEvent() : null;
    let win = curMe && curMe.pendingWin && curMe.pendingWin.code ? curMe.pendingWin : null;
    if (!win && window.CBRanking && window.CBRanking.checkMonthlyWinner) {
      const res = await window.CBRanking.checkMonthlyWinner();
      if (res && res.ok && res.win) win = res.win;
    }
    if (!win || !win.code) return;
    const canvas = $('monthlyWinnerQr');
    if (canvas && window.CBQr && typeof window.CBQr.renderToCanvas === 'function') {
      window.CBQr.renderToCanvas(canvas, win.code, { size: 220, quiet: 3, fg: '#1F1711', bg: '#FFFFFF' });
    }
    if ($('monthlyWinnerCode')) $('monthlyWinnerCode').textContent = win.code;
    if ($('monthlyWinnerDesc')) {
      $('monthlyWinnerDesc').textContent = win.monthKey + ' 우승을 축하합니다! 커피부릉 커피트럭 출장 대상자로 선정되었습니다.';
    }
    openModal('monthlyWinnerModal');
  }

  // ==================== 5) 내 카페 자랑하기 폴라로이드 포토카드 캡처 & 공유 ====================
  async function handleCapturePhotoCard() {
    AudioFX.click();
    const st = State.get();
    const m = State.getMetrics();
    const deckSize = State.getGridSize();
    const ownerName = (st.profile && st.profile.nickname) || '바리스타';
    const regionName = (st.profile && st.profile.region) || '진안읍';

    const deckCard = $('deckCanvasCard');
    if (deckCard) deckCard.classList.add('is-capturing-photo');
    let photoCanvas = null;
    try {
      photoCanvas = Cafe.capturePhotoCardCanvas(ownerName, m.cafeLevel.title, deckSize, regionName);
    } finally {
      if (deckCard) deckCard.classList.remove('is-capturing-photo');
    }
    const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
    const stamp = `${kst.getUTCFullYear()}${String(kst.getUTCMonth() + 1).padStart(2, '0')}${String(kst.getUTCDate()).padStart(2, '0')}`;
    const fileName = `coffeebrew_cafe_${stamp}.png`;

    photoCanvas.toBlob(async (blob) => {
      if (!blob) {
        showToast('포토카드 생성에 실패했어요. 다시 시도해 주세요.');
        return;
      }

      // 모바일 Web Share API 지원 시 카카오톡/메시지 바로 공유
      try {
        const file = new File([blob], fileName, { type: 'image/png' });
        if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: `진안고원사천성 — ${ownerName}님의 커피브루 (${m.cafeLevel.title})`,
            text: `☕ 커피브루 & 진안고원 사천성! 내 ${deckSize}×${deckSize} 카페를 구경해 보세요!`,
            files: [file]
          });
          showToast('📸 포토카드를 공유했어요!');
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }

      // PC 및 미지원 브라우저: 고화질 PNG 즉시 다운로드
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      AudioFX.coin();
      showToast('📸 폴라로이드 포토카드를 고화질 PNG로 저장했어요!');
    }, 'image/png');
  }

  // ==================== 6) 설정 · PWA 앱 설치 · 세이브 코드 백업/복구 ====================
  function isStandalonePwa() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  }

  function isIosDevice() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent);
  }

  function syncSeasonUI() {
    if (!SeasonTheme || typeof SeasonTheme.getActiveSeason !== 'function') return;
    const s = SeasonTheme.getActiveSeason();
    const tagEl = $('settingsSeasonActiveTag');
    if (tagEl) {
      tagEl.textContent = s.effectsOff
        ? '🚫 효과 꺼짐'
        : s.isPreview
          ? `미리보기 · ${s.icon} ${s.name}`
          : `🟢 ${s.kstMonth}월 자동 (${s.icon} ${s.name})`;
    }
    const descEl = $('settingsSeasonDesc');
    if (descEl) {
      descEl.textContent = s.effectsOff
        ? `배경 색감·파티클 효과를 껐습니다(저사양 절전). ${s.kstMonth}월 시즌 보너스([${s.bonusTileNames.join(' · ')}] ${s.buffShort})는 유지돼요.`
        : `${s.icon} ${s.name} (${s.monthsLabel} · ${s.title}) — [${s.bonusTileNames.join(' · ')}] 매칭 시 ${s.buffShort}!`;
    }
    // 매장정보 모달 상단 계절 요약 바 동기화
    if ($('jinanWeatherIcon')) $('jinanWeatherIcon').textContent = s.icon;
    if ($('jinanWeatherText')) {
      $('jinanWeatherText').textContent = `${s.icon} ${s.kstMonth}월 ${s.name} · ${s.title}`;
    }
    if ($('cafeInfoWeatherDetail')) {
      $('cafeInfoWeatherDetail').textContent = `시즌 버프: [${s.bonusTileNames.join(' · ')}] 맞추면 ${s.buffShort}!`;
    }
    const prevTag = $('jinanWeatherPreviewTag');
    if (prevTag) {
      if (s.effectsOff) {
        prevTag.textContent = '효과 꺼짐';
        prevTag.classList.remove('hidden');
      } else if (s.isPreview) {
        prevTag.textContent = `미리보기`;
        prevTag.classList.remove('hidden');
      } else {
        prevTag.textContent = '';
        prevTag.classList.add('hidden');
      }
    }
    document.querySelectorAll('.season-mode-btn[data-season-preview]').forEach((btn) => {
      const m = btn.getAttribute('data-season-preview');
      btn.classList.toggle('active', m === s.previewMode);
    });
    if (Puzzle && typeof Puzzle.syncSeasonBanner === 'function') {
      Puzzle.syncSeasonBanner();
    }
  }

  // ==================== Phase 4: 마스터 명예 전당 & 무한 명예 후원 ====================
  function renderHallOfFameModal() {
    const st = State.get();
    const ms = State.getMasterStatus();

    const titleEl = $('hofTitlePill');
    if (titleEl) {
      titleEl.textContent = ms.highestTitle
        ? `${ms.highestTitle.label}${ms.honorLv > 0 ? ` · 🌟나눔 Lv.${ms.honorLv}` : ''}`
        : '🌱 진안고원 도전자';
    }
    const subEl = $('hofHeroSub');
    if (subEl) {
      subEl.textContent = `운영 지점 ${ms.openTotalCount}/11 · Lv.3 랜드마크 ${ms.landmarkLv3Count}/11 · 누적 명예 분위기 보너스 +${ms.permanentVibeBonus}✨`;
    }

    const listEl = $('hofAchievementList');
    if (listEl) {
      listEl.innerHTML = ms.achievements
        .map((a) => {
          const stateCls = a.claimed ? 'is-claimed' : a.canClaim ? 'is-claimable' : '';
          const statusTag = a.claimed
            ? '<span class="lc-tag ok">✅ 수령 완료</span>'
            : a.canClaim
              ? '<span class="lc-tag" style="background:#ffd43b;color:#361e0c;">🎁 수령 가능!</span>'
              : `<span class="lc-tag">${a.pct}%</span>`;

          const btnHtml = a.claimed
            ? '<button class="lc-btn alt" type="button" disabled>✅ 마스터 보상 적용 중</button>'
            : a.canClaim
              ? `<button class="lc-btn" type="button" data-claim-master="${a.id}">🎁 ${a.medal} 마스터 보상 수령하기!</button>`
              : `<button class="lc-btn eq-btn-shortage" type="button" disabled>진행 중 (${a.progressText})</button>`;

          return `
            <article class="hof-card ${stateCls}">
              <div class="lc-top">
                <span class="lc-title">${a.medal} ${a.title}</span>
                ${statusTag}
              </div>
              <p class="lc-desc">조건: ${a.condText} (<strong>${a.progressText}</strong>)</p>
              <div class="hof-progress-track">
                <div class="hof-progress-fill" style="width:${a.pct}%"></div>
              </div>
              <div class="hof-reward-line">🎁 보상: ${a.rewardText}</div>
              <div class="eq-btn-row">${btnHtml}</div>
            </article>`;
        })
        .join('');

      listEl.querySelectorAll('[data-claim-master]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const achId = btn.getAttribute('data-claim-master');
          const res = State.claimMasterReward(achId);
          if (!res.ok) {
            AudioFX.wrong();
            showToast(res.reason);
            return;
          }
          AudioFX.gachaSsrFanfare();
          launchGoldenConfetti();
          renderHallOfFameModal();
          syncHud();
          if (cafeSpaceTab === 'franchise') renderFranchisePanel();
          if (Account) Account.scheduleAutoSave();
          if (Ranking) Ranking.syncMyScore({ force: true });

          if (res.isCoffeeKingCelebration) {
            openModal('coffeeKingCelebrationModal');
          } else {
            showToast(`👑 [${res.achievement.title}] 보상 수령 완료! ${res.achievement.rewardText}`);
          }
        });
      });
    }

    // 하단: 무한 명예 후원 (커피부릉 진안군 이웃사랑 나눔 출동)
    const honorSec = $('honorDonationSection');
    const honorTitle = $('honorLvTitle');
    const honorTag = $('honorVibeTotalTag');
    const honorDesc = $('honorDesc');
    const honorBtn = $('donateHonorBtn');

    if (honorSec) honorSec.classList.toggle('is-locked', !ms.honorUnlocked);
    if (honorTitle) honorTitle.textContent = `🚐 커피부릉 진안군 이웃사랑 나눔 출동 (Lv.${ms.honorLv})`;
    if (honorTag) honorTag.textContent = `영구 ✨ +${ms.honorLv * 25}`;

    const nextCost = getHonorDonationCost(ms.honorLv + 1);
    if (honorDesc) {
      honorDesc.innerHTML = ms.honorUnlocked
        ? `다음 Lv.${ms.honorLv + 1} 나눔 출동 보상: <strong>영구 ✨분위기 +${nextCost.vibeGain}</strong> &amp; <strong>🏅 황금 스탬프 +${nextCost.stampReward}개</strong>! (끝없이 베스트 카페 1위에 도전하세요)`
        : `🔒 <strong>본점 4차 최종 완공 + 11개 전 지점 오픈</strong>(또는 그랜드 마스터) 달성 시 남는 골드와 원두로 무한 명예 나눔을 출동시킬 수 있어요!`;
    }
    if (honorBtn) {
      if (!ms.honorUnlocked) {
        honorBtn.disabled = true;
        honorBtn.textContent = '🔒 본점 최종 완공 + 11개 지점 오픈 시 해금';
        honorBtn.classList.add('eq-btn-shortage');
      } else {
        const canAfford = st.gold >= nextCost.goldCost && st.beans >= nextCost.beanCost;
        honorBtn.disabled = false;
        honorBtn.classList.toggle('eq-btn-shortage', !canAfford);
        honorBtn.textContent = `🚐 Lv.${ms.honorLv + 1} 나눔 출동 (🪙 ${nextCost.goldCost.toLocaleString()}G + 🫘 ${nextCost.beanCost.toLocaleString()})`;
      }
    }
  }

  function renderSettingsModal() {
    syncAccountUI();
    syncSeasonUI();
    const st = State.get();
    const ms = State.getMasterStatus ? State.getMasterStatus() : null;
    const sndBtn = $('settingsSoundToggleBtn');
    if (sndBtn) {
      sndBtn.textContent = st.muted ? '꺼짐 (OFF)' : '켜짐 (ON)';
    }
    const motionBtn = $('settingsMotionToggleBtn');
    if (motionBtn) {
      motionBtn.textContent = State.isMotionFxOn && !State.isMotionFxOn() ? '꺼짐 (OFF)' : '켜짐 (ON)';
    }
    const bgmBtn = $('settingsBgmToggleBtn');
    const bgmSlider = $('settingsBgmVolSlider');
    const bgmVal = $('settingsBgmVolVal');
    const bgmDesc = $('settingsBgmTrackDesc');
    const bgmOn = st.bgmEnabled !== false;
    const bgmPct = Math.round((Number.isFinite(Number(st.bgmVolume)) ? Number(st.bgmVolume) : 0.55) * 100);
    if (bgmBtn) {
      bgmBtn.textContent = st.muted ? '음소거 중' : bgmOn ? '켜짐 (ON)' : '꺼짐 (OFF)';
    }
    if (bgmSlider) {
      bgmSlider.value = String(bgmPct);
      bgmSlider.disabled = !bgmOn || Boolean(st.muted);
    }
    if (bgmVal) {
      bgmVal.textContent = `${bgmPct}%`;
    }
    if (bgmDesc && AudioFX && AudioFX.getBgmState) {
      const bSt = AudioFX.getBgmState();
      bgmDesc.textContent = `현재 트랙: ${bSt.trackTitle} · 100% 자체 작곡 오리지널 BGM`;
    }
    const auraBtn = $('settingsAuraToggleBtn');
    const auraDesc = $('settingsAuraDesc');
    if (auraBtn && ms) {
      auraBtn.disabled = !ms.isGoldenAuraUnlocked;
      auraBtn.textContent = !ms.isGoldenAuraUnlocked
        ? '🔒 커피왕 해금'
        : ms.isGoldenAuraActive
          ? '켜짐 (✨ON)'
          : '꺼짐 (OFF)';
    }
    if (auraDesc && ms) {
      auraDesc.textContent = ms.isGoldenAuraUnlocked
        ? '✨ 진안 11개 읍·면 커피왕 특전! 본점 건물 간판과 상단 헤더의 황금 플래그십 오라를 켜고 끌 수 있어요.'
        : '🥇 진안 11개 읍·면 커피왕(11개 전 지점 Lv.3 완공) 달성 시 황금 플래그십 오라가 해금됩니다.';
    }
    const instBtn = $('installAppBtn');
    if (instBtn) {
      instBtn.textContent = isStandalonePwa() ? '✅ 앱 설치 완료 (실행 중)' : '📲 홈 화면에 앱 설치';
      instBtn.disabled = isStandalonePwa();
    }
    const backBtn = $('backToTitleBtn');
    if (backBtn) {
      backBtn.disabled = inTitleScreen;
      backBtn.textContent = inTitleScreen ? '🏠 현재 타이틀 로비 화면입니다' : '🏠 타이틀 화면으로 나가기';
    }
  }

  const PUBLIC_SHARE_URL = 'https://feelsolids-oss.github.io/gowon3x3/';

  function getPublicShareUrl() {
    try {
      const host = String(location.hostname || '').toLowerCase();
      if (location.protocol === 'https:' && host && host !== 'localhost' && host !== '127.0.0.1') {
        const cleanPath = location.pathname.replace(/index\.html$/i, '');
        return `${location.origin}${cleanPath}`;
      }
    } catch {
      // ignore
    }
    return PUBLIC_SHARE_URL;
  }

  function detectInstallEnv() {
    const ua = navigator.userAgent || '';
    const isIpadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
    const isIos = /iphone|ipad|ipod/i.test(ua) || isIpadOs;
    const isAndroid = /android/i.test(ua);
    const isSamsung = /SamsungBrowser/i.test(ua);
    const isInApp = /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\/|wv\)/i.test(ua);
    const isStandalone = isStandalonePwa();
    const canNativePrompt = Boolean(deferredInstallPrompt);
    return { isIos, isAndroid, isSamsung, isInApp, isStandalone, canNativePrompt };
  }

  function renderSmartInstallModal() {
    const env = detectInstallEnv();
    const badge = $('installDeviceBadge');
    const oneTouchBox = $('installOneTouchBox');
    const inAppBox = $('installInAppBox');
    const tipBanner = $('installTipBanner');
    const galaxySec = $('installGalaxySection');
    const iphoneSec = $('installIphoneSection');
    const arrowEl = $('installArrowHint');
    const arrowText = $('installArrowText');
    const arrowGlyph = $('installArrowGlyph');

    if (badge) {
      if (env.isStandalone) badge.textContent = '✅ 이미 홈 화면 앱으로 실행 중';
      else if (env.isInApp) badge.textContent = '💬 인앱 브라우저 감지 · 외부 브라우저 열기 필요';
      else if (env.canNativePrompt) badge.textContent = env.isAndroid ? '🤖 갤럭시 · 원터치 바로 설치 지원!' : '💻 원터치 바로 설치 지원!';
      else if (env.isIos) badge.textContent = '🍎 아이폰 Safari 감지됨';
      else if (env.isSamsung) badge.textContent = '🤖 갤럭시 삼성 인터넷 감지됨';
      else if (env.isAndroid) badge.textContent = '🤖 갤럭시(안드로이드) 크롬 감지됨';
      else badge.textContent = '💻 PC / 모바일 웹 브라우저 안내';
    }

    if (oneTouchBox) oneTouchBox.classList.toggle('hidden', !env.canNativePrompt || env.isStandalone);
    if (inAppBox) inAppBox.classList.toggle('hidden', !env.isInApp || env.isStandalone);
    if (tipBanner) tipBanner.classList.toggle('hidden', env.isInApp || env.canNativePrompt);

    if (galaxySec && iphoneSec) {
      galaxySec.classList.remove('is-primary-os', 'is-secondary-os');
      iphoneSec.classList.remove('is-primary-os', 'is-secondary-os');
      if (env.isIos) {
        iphoneSec.classList.add('is-primary-os');
        galaxySec.classList.add('is-secondary-os');
      } else if (env.isAndroid) {
        galaxySec.classList.add('is-primary-os');
        iphoneSec.classList.add('is-secondary-os');
      }
    }

    if (arrowEl && arrowText && arrowGlyph) {
      arrowEl.classList.remove('pos-bottom-center', 'pos-top-right', 'pos-bottom-right');
      if (env.isStandalone || env.canNativePrompt) {
        arrowEl.classList.add('hidden');
      } else if (env.isInApp) {
        arrowEl.classList.remove('hidden');
        arrowEl.classList.add('pos-top-right');
        arrowText.textContent = '오른쪽 위 [⋮] → 다른 브라우저로 열기';
        arrowGlyph.textContent = '↗️';
      } else if (env.isIos) {
        arrowEl.classList.remove('hidden');
        arrowEl.classList.add('pos-bottom-center');
        arrowText.textContent = '화면 맨 아래 [공유 ⬆️] 버튼을 눌러주세요!';
        arrowGlyph.textContent = '⬇️';
      } else if (env.isSamsung) {
        arrowEl.classList.remove('hidden');
        arrowEl.classList.add('pos-bottom-right');
        arrowText.textContent = '오른쪽 아래 [☰] → 현재 페이지 추가';
        arrowGlyph.textContent = '↘️';
      } else if (env.isAndroid) {
        arrowEl.classList.remove('hidden');
        arrowEl.classList.add('pos-top-right');
        arrowText.textContent = '오른쪽 위 [⋮] → 앱 설치';
        arrowGlyph.textContent = '↗️';
      } else {
        arrowEl.classList.add('hidden');
      }
    }
  }

  function openSmartInstallModal() {
    renderSmartInstallModal();
    openModal('iosInstallModal');
  }

  async function triggerNativeOneTouchInstall() {
    if (!deferredInstallPrompt) {
      renderSmartInstallModal();
      showToast('📲 브라우저 메뉴에서 [앱 설치] 또는 [홈 화면에 추가]를 선택해 주세요!');
      return false;
    }
    try {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      if (choice && choice.outcome === 'accepted') {
        closeModal('iosInstallModal');
        showToast('🎉 진안고원사천성 앱 설치가 완료되었어요! 홈 화면에서 바로 실행하세요.');
      }
      renderSettingsModal();
      renderSmartInstallModal();
      return Boolean(choice && choice.outcome === 'accepted');
    } catch {
      renderSmartInstallModal();
      return false;
    }
  }

  function openInExternalBrowser() {
    const url = getPublicShareUrl();
    const env = detectInstallEnv();
    if (env.isAndroid) {
      const bare = url.replace(/^https?:\/\//i, '');
      location.href = `intent://${bare}#Intent;scheme=https;package=com.android.chrome;end`;
      setTimeout(() => copyTextToClipboard(url, '📋 크롬 실행이 안 되면 복사된 주소를 크롬에 붙여넣어 주세요!'), 900);
      return;
    }
    copyTextToClipboard(url, '📋 주소를 복사했어요! Safari(사파리) 주소창에 붙여넣어 열어주세요.');
  }

  async function copyTextToClipboard(text, okMsg = '📋 주소를 클립보드에 복사했어요!') {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        showToast(okMsg);
        return true;
      }
    } catch {
      // fallback below
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast(okMsg);
      return true;
    } catch {
      showToast('복사에 실패했어요. 주소를 길게 눌러 복사해 주세요.');
      return false;
    }
  }

  function openShareQrModal() {
    AudioFX.click();
    const url = getPublicShareUrl();
    const urlEl = $('shareUrlText');
    if (urlEl) urlEl.textContent = url;
    const canvas = $('shareQrCanvas');
    if (canvas && window.CBQr && window.CBQr.renderToCanvas) {
      window.CBQr.renderToCanvas(canvas, url, { size: 220, quiet: 4, fg: '#1F1711', bg: '#FFFFFF' });
    }
    openModal('shareQrModal');
  }

  async function handleNativeUrlShare() {
    AudioFX.click();
    const url = getPublicShareUrl();
    const sharePayload = {
      title: '☕ 진안고원사천성 — 커피브루 카페 키우기',
      text: '초등학생부터 어른까지! 사천성 퍼즐로 원두를 모아 진안군 카페를 키워보세요 ☕',
      url
    };
    if (navigator.share) {
      try {
        await navigator.share(sharePayload);
        showToast('📤 주소를 공유했어요! 옆 사람에게는 화면의 QR 코드도 보여주세요!');
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    await copyTextToClipboard(url, '📋 게임 주소를 복사했어요! 카톡·문자에 붙여넣거나 화면의 QR을 보여주세요!');
  }

  function downloadQrSharePoster() {
    AudioFX.click();
    const url = getPublicShareUrl();
    if (!window.CBQr || !window.CBQr.buildSharePosterCanvas) {
      showToast('QR 생성 모듈을 불러오지 못했어요.');
      return;
    }
    const poster = window.CBQr.buildSharePosterCanvas(url);
    poster.toBlob((blob) => {
      if (!blob) {
        showToast('QR 카드 생성에 실패했어요.');
        return;
      }
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = 'jinan_gowon_sichuan_qr.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
      AudioFX.coin();
      showToast('💾 스캔 가능한 진안고원사천성 QR 카드를 저장했어요!');
    }, 'image/png');
  }

  async function handleInstallAppClick() {
    AudioFX.click();
    if (isStandalonePwa()) {
      showToast('✅ 이미 홈 화면 앱으로 설치되어 실행 중이에요!');
      return;
    }
    if (deferredInstallPrompt) {
      await triggerNativeOneTouchInstall();
      return;
    }
    closeModal('settingsModal');
    openSmartInstallModal();
  }

  function registerPwaServiceWorker() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      renderSmartInstallModal();
      renderSettingsModal();
    });
    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      closeModal('iosInstallModal');
      renderSettingsModal();
      showToast('🎉 진안고원사천성 앱이 홈 화면에 설치되었어요!');
    });
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      navigator.serviceWorker
        .register('./sw.js?v=81', { updateViaCache: 'none' })
        .then((reg) => {
          reg.update().catch(() => {});
        })
        .catch(() => {});
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController) return;
        try {
          if (!sessionStorage.getItem('cb_sw_reloaded_v81')) {
            sessionStorage.setItem('cb_sw_reloaded_v81', '1');
            window.location.reload();
          }
        } catch {
          // ignore
        }
      });
    }
  }

  // ==================== 4-N) 나만의 아바타 꾸미기 & 8색 헤어 팔레트 & 파트너 펫 부티크 ====================
  let avatarActiveTab = 'hair'; // 'hair' | 'outfit' | 'pet' | 'frame' | 'title'
  let avatarDraftConfig = null;
  let avatarStageZoomed = false;

  function syncHudAvatarBadge() {
    const slot = $('hudAvatarMiniSlot');
    if (!slot || !window.CBAvatarConfig || !window.CBAvatarRenderer) return;
    const eq = window.CBAvatarConfig.getEquippedConfig();
    slot.innerHTML = window.CBAvatarRenderer.renderAvatarHtml(eq, {
      mode: 'mini',
      size: 40
    });
  }

  function renderAvatarStagePreview() {
    const AvCfg = window.CBAvatarConfig;
    const AvR = window.CBAvatarRenderer;
    if (!AvCfg || !AvR) return;
    const cfg = avatarDraftConfig || AvCfg.getEquippedConfig();
    const stageEl = $('avatarStagePreview');
    if (stageEl) {
      stageEl.innerHTML = AvR.renderAvatarHtml(cfg, {
        mode: 'stage',
        size: 158,
        zoomed: avatarStageZoomed
      });
    }
    const titleChip = $('avatarStageTitleChip');
    if (titleChip) {
      const tPart = AvCfg.getTitlePart(cfg);
      titleChip.textContent = tPart ? (tPart.badgeText || tPart.name) : '새내기 바리스타';
    }
    const zoomLbl = $('avatarZoomBtnLbl');
    if (zoomLbl) {
      zoomLbl.textContent = avatarStageZoomed ? '전신보기' : '확대보기';
    }
  }

  function renderAvatarCustomModal() {
    const AvCfg = window.CBAvatarConfig;
    const AvR = window.CBAvatarRenderer;
    if (!AvCfg || !AvR) return;
    if (!avatarDraftConfig) {
      avatarDraftConfig = AvCfg.getEquippedConfig();
    }
    const st = State.get();
    if ($('avatarModalBeans')) $('avatarModalBeans').textContent = Math.floor(Number(st.beans) || 0).toLocaleString();
    if ($('avatarModalGold')) $('avatarModalGold').textContent = Math.floor(Number(st.gold) || 0).toLocaleString();

    const cntInfo = AvCfg.getOwnedCountInfo();
    if ($('avatarOwnedCounter')) {
      $('avatarOwnedCounter').textContent = `획득한 파츠: ${cntInfo.ownedCount} / ${cntInfo.totalCount}`;
    }

    if ($('avatarCategoryTabs')) {
      $('avatarCategoryTabs').querySelectorAll('[data-av-tab]').forEach((btn) => {
        const isAct = btn.getAttribute('data-av-tab') === avatarActiveTab;
        btn.classList.toggle('active', isAct);
        btn.setAttribute('aria-selected', String(isAct));
      });
    }

    renderAvatarStagePreview();

    // [머리] 탭 전용: 8색상 헤어 컬러 팔레트 바 + 4종 얼굴 표정 선택 바 노출
    const isHairTab = avatarActiveTab === 'hair';
    const palWrap = $('avatarHairPaletteWrap');
    const faceWrap = $('avatarFaceQuickWrap');
    if (palWrap) palWrap.classList.toggle('hidden', !isHairTab);
    if (faceWrap) faceWrap.classList.toggle('hidden', !isHairTab);

    if (isHairTab && $('avatarHairColorList')) {
      const curHex = AvCfg.normalizeHairColor(avatarDraftConfig.hairColor);
      $('avatarHairColorList').innerHTML = AvCfg.HAIR_COLORS.map((c) => {
        const sel = c.hex.toUpperCase() === curHex;
        return `<button type="button" class="av-color-swatch ${sel ? 'is-selected' : ''}" data-av-hair-hex="${escapeHtml(c.hex)}" role="radio" aria-checked="${sel}" aria-label="헤어 컬러 ${escapeHtml(c.name)}" title="${escapeHtml(c.name)}">
          <span class="av-color-swatch-dot" style="--swatch-hex:${escapeHtml(c.hex)};">${sel ? '✓' : ''}</span>
        </button>`;
      }).join('');

      $('avatarHairColorList').querySelectorAll('[data-av-hair-hex]').forEach((swBtn) => {
        swBtn.addEventListener('click', () => {
          const nextHex = swBtn.getAttribute('data-av-hair-hex');
          if (!nextHex) return;
          AudioFX.click();
          avatarDraftConfig.hairColor = AvCfg.normalizeHairColor(nextHex);
          renderAvatarCustomModal();
        });
      });
    }

    if (isHairTab && $('avatarFaceChipList')) {
      $('avatarFaceChipList').innerHTML = (AvCfg.AVATAR_PARTS.face || [])
        .map((fp) => {
          const owned = AvCfg.isPartOwned(fp.id);
          const eq = avatarDraftConfig.face === fp.id;
          const label = owned ? fp.name : `${fp.name} (🪙${fp.costGold.toLocaleString()})`;
          return `<button type="button" class="av-face-chip ${eq ? 'is-equipped' : ''}" data-av-part-id="${escapeHtml(fp.id)}">${escapeHtml(label)}</button>`;
        })
        .join('');

      $('avatarFaceChipList').querySelectorAll('[data-av-part-id]').forEach((fBtn) => {
        fBtn.addEventListener('click', () => handleAvatarPartCardClick(fBtn.getAttribute('data-av-part-id')));
      });
    }

    // [펫] 탭 전용: 현재 선택된 파트너 펫의 진안군 설화 유래 1줄 스토리 표시
    const petLoreBar = $('avatarPetLoreBar');
    if (petLoreBar) {
      const isPetTab = avatarActiveTab === 'pet';
      petLoreBar.classList.toggle('hidden', !isPetTab);
      if (isPetTab) {
        const curPet = AvCfg.getPartById(avatarDraftConfig.pet);
        if (curPet && curPet.id !== 'pet_none') {
          petLoreBar.innerHTML = `<span class="av-pet-lore-tag">📜 진안 설화</span><strong>${escapeHtml(curPet.name)}</strong> — ${escapeHtml(curPet.desc || '')}`;
        } else {
          petLoreBar.innerHTML = '<span class="av-pet-lore-tag">🐾 파트너 펫</span>진안군 설화·전설 속 귀여운 파트너 펫을 선택해 함께해요!';
        }
      }
    }

    // 선택된 카테고리 파츠 카드 그리드 (썸네일에도 현재 선택 헤어 컬러 실시간 반영!)
    const gridEl = $('avatarPartsGrid');
    if (!gridEl) return;
    const list = AvCfg.AVATAR_PARTS[avatarActiveTab] || [];
    gridEl.innerHTML = list
      .map((part) => {
        const owned = AvCfg.isPartOwned(part.id);
        const equipped = avatarDraftConfig[avatarActiveTab] === part.id;
        const stars = '⭐'.repeat(Math.max(1, Math.min(4, Number(part.rarityStars) || 1)));
        const badgeHtml = equipped
          ? '<span class="av-part-badge is-on">착용중</span>'
          : owned
            ? ''
            : `<span class="av-part-badge is-price">🪙 ${Number(part.costGold || 0).toLocaleString()}</span>`;
        const thumbHtml = AvR.renderPartThumbnailHtml(part, avatarDraftConfig.hairColor);
        return `<button type="button" class="av-part-card ${equipped ? 'is-equipped' : ''} ${!owned ? 'is-locked' : ''}" data-av-part-id="${escapeHtml(part.id)}" title="${escapeHtml(part.desc || part.name)}">
          ${badgeHtml}
          <div class="av-part-thumb">${thumbHtml}</div>
          <div class="av-part-stars" aria-hidden="true">${stars}</div>
          <div class="av-part-name">${escapeHtml(part.name)}</div>
        </button>`;
      })
      .join('');

    gridEl.querySelectorAll('[data-av-part-id]').forEach((cardBtn) => {
      cardBtn.addEventListener('click', () => handleAvatarPartCardClick(cardBtn.getAttribute('data-av-part-id')));
    });
  }

  function applyAvatarDraftSelection(part) {
    if (!part || !avatarDraftConfig) return;
    if (part.category === 'hair') {
      if (part.hasHat) {
        if (!avatarDraftConfig.baseHair) {
          avatarDraftConfig.baseHair = 'hair_neat_brown';
        }
      } else {
        avatarDraftConfig.baseHair = part.id;
      }
      avatarDraftConfig.hair = part.id;
      return;
    }
    avatarDraftConfig[part.category] = part.id;
  }

  function handleAvatarPartCardClick(partId) {
    const AvCfg = window.CBAvatarConfig;
    if (!AvCfg || !partId) return;
    const part = AvCfg.getPartById(partId);
    if (!part) return;

    if (!AvCfg.isPartOwned(partId)) {
      const buyRes = AvCfg.buyAvatarPart(partId);
      if (!buyRes.ok) {
        AudioFX.wrong();
        showToast(buyRes.reason);
        return;
      }
      AudioFX.coin();
      applyAvatarDraftSelection(part);
      AvCfg.setEquippedConfig(avatarDraftConfig, true);
      syncHud();
      renderAvatarCustomModal();
      showToast(`🎉 [${part.name}] 구매 및 착용 완료!`);
      return;
    }

    AudioFX.click();
    applyAvatarDraftSelection(part);
    renderAvatarCustomModal();
  }

  function openAvatarCustomModal() {
    if (!window.CBAvatarConfig) return;
    avatarDraftConfig = window.CBAvatarConfig.getEquippedConfig();
    avatarStageZoomed = false;
    openModal('avatarCustomModal');
    renderAvatarCustomModal();
  }

  // ==================== 이벤트 연결 & 부트스트랩 ====================
  function bindEvents() {
    const handleReturnToCafe = () => {
      AudioFX.click();
      if (isPuzzleInProgress()) {
        openConfirmModal({
          icon: '🧩',
          title: '커피브루 매장으로 나가시겠어요?',
          message: '현재 스테이지를 진행 중입니다. 매장으로 이동하면 타이머가 일시정지됩니다. 정말 나가시겠어요?',
          cancelText: '취소',
          okText: '매장으로 이동',
          pausePuzzle: true,
          onConfirm: () => {
            settleOfflineBoostFallback('오픈런 중단');
            switchTab('cafe');
          }
        });
        return;
      }
      switchTab('cafe');
    };
    if ($('tabCafeBtn')) {
      $('tabCafeBtn').addEventListener('click', handleReturnToCafe);
    }
    if ($('puzzleBackCafeBtn')) {
      $('puzzleBackCafeBtn').addEventListener('click', handleReturnToCafe);
    }
    if ($('tabPuzzleBtn')) {
      $('tabPuzzleBtn').addEventListener('click', () => { AudioFX.click(); switchTab('puzzle'); });
    }
    if ($('goPuzzleBigBtn')) {
      $('goPuzzleBigBtn').addEventListener('click', () => { AudioFX.click(); switchTab('puzzle'); });
    }
    if ($('hudStageChip')) {
      $('hudStageChip').addEventListener('click', () => { AudioFX.click(); switchTab('puzzle'); });
      $('hudStageChip').addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          AudioFX.click();
          switchTab('puzzle');
        }
      });
    }
    $('spaceTabDeckBtn').addEventListener('click', () => { AudioFX.click(); switchCafeSpaceTab('deck'); });
    $('spaceTabInteriorBtn').addEventListener('click', () => { switchCafeSpaceTab('interior'); });
    if ($('spaceTabFranchiseBtn')) {
      $('spaceTabFranchiseBtn').addEventListener('click', () => { switchCafeSpaceTab('franchise'); });
    }
    if ($('collectRoyaltyBtn')) {
      $('collectRoyaltyBtn').addEventListener('click', () => {
        const res = State.collectRoyaltyVault();
        if (!res.ok) {
          AudioFX.wrong();
          showToast(res.reason);
          return;
        }
        AudioFX.coin();
        flyRewards(0, res.collected);
        showToast(`💰 진안군 프랜차이즈 로열티 +${res.collected.toLocaleString()}G 정산 완료!`);
        syncHud();
        syncFranchiseVaultLive();
        if (Account) Account.scheduleAutoSave();
      });
    }
    if ($('franchiseSupplyBoostBtn')) {
      $('franchiseSupplyBoostBtn').addEventListener('click', () => handleDispatchSupplyBoost());
    }
    if ($('frOpenCtaBtn')) {
      $('frOpenCtaBtn').addEventListener('click', () => handleUpgradeFranchiseSlot(selectedFranchiseId, 'building'));
    }
    if ($('frStageSigBtn')) {
      $('frStageSigBtn').addEventListener('click', () => {
        AudioFX.click();
        openMenuModalAtTab('signature', selectedFranchiseId);
      });
    }
    if ($('menuTabRoastBtn')) {
      $('menuTabRoastBtn').addEventListener('click', () => { AudioFX.click(); setMenuModalTab('roast'); });
    }
    if ($('menuTabSignatureBtn')) {
      $('menuTabSignatureBtn').addEventListener('click', () => { AudioFX.click(); setMenuModalTab('signature'); });
    }
    if ($('menuTabMarketBtn')) {
      $('menuTabMarketBtn').addEventListener('click', () => { AudioFX.click(); setMenuModalTab('market'); });
    }
    if ($('chipBeans')) {
      $('chipBeans').addEventListener('click', () => openBeanMarketQuickModal());
      $('chipBeans').addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          openBeanMarketQuickModal();
        }
      });
    }
    setInterval(tickBeanMarketTimers, 1000);

    $('muteBtn').addEventListener('click', () => {
      const st = State.get();
      st.muted = !st.muted;
      AudioFX.setMuted(st.muted);
      State.save();
      syncHud();
      if (!st.muted) {
        AudioFX.click();
        if (AudioFX.unlockAndStartBgm) AudioFX.unlockAndStartBgm();
      }
    });

    // 가이드 목표 보상 수령 / 힌트 안내 버튼 (📋 일일 미션 모달 내부 최상단 통합)
    if ($('claimGuideQuestBtn')) {
      $('claimGuideQuestBtn').addEventListener('click', () => handleGuideQuestAction());
    }
    if ($('cafeLvUpClaimBtn')) {
      $('cafeLvUpClaimBtn').addEventListener('click', () => {
        if (!pendingCafeLevelUpInfo || !Array.isArray(pendingCafeLevelUpInfo.unclaimedLevels)) return;
        let claimedAny = false;
        const labels = [];
        pendingCafeLevelUpInfo.unclaimedLevels.forEach((lv) => {
          const r = State.claimCafeLevelReward(lv);
          if (r && r.ok) {
            claimedAny = true;
            if (r.reward && r.reward.label) labels.push(r.reward.label);
          }
        });
        if (claimedAny) {
          AudioFX.coin();
          $('cafeLvUpClaimBtn').disabled = true;
          $('cafeLvUpClaimBtn').textContent = '✅ 수령 완료';
          showToast(`🎁 레벨업 보상 수령! ${labels.join(' · ')}`);
          syncHud();
          if (Account) Account.scheduleAutoSave();
        }
      });
    }
    if ($('cafeLvUpContinueBtn')) {
      $('cafeLvUpContinueBtn').addEventListener('click', () => {
        AudioFX.click();
        closeModal('cafeLevelUpModal');
      });
    }

    if ($('openCafeInfoBtn')) {
      $('openCafeInfoBtn').addEventListener('click', () => {
        AudioFX.click();
        syncHud();
        syncSeasonUI();
        acknowledgeCafeInfoAlerts();
        openModal('cafeInfoModal');
      });
    }
    if ($('cafeInfoWeatherSetBtn')) {
      $('cafeInfoWeatherSetBtn').addEventListener('click', () => {
        AudioFX.click();
        closeModal('cafeInfoModal');
        renderSettingsModal();
        openModal('settingsModal');
      });
    }

    // 매장 액션 모달 오픈 & 주간 가챠 & 카메라 원터치 컨트롤
    $('openDailyMissionBtn').addEventListener('click', () => {
      AudioFX.click();
      renderDailyMissionModal();
      openModal('dailyMissionModal');
    });
    const openHall = () => {
      AudioFX.click();
      renderHallOfFameModal();
      openModal('hallOfFameModal');
    };
    if ($('openHallOfFameBtn')) $('openHallOfFameBtn').addEventListener('click', openHall);
    if ($('franchiseOpenHallBtn')) $('franchiseOpenHallBtn').addEventListener('click', openHall);
    if ($('donateHonorBtn')) {
      $('donateHonorBtn').addEventListener('click', () => {
        const res = State.donateHonorCharity();
        if (!res.ok) {
          AudioFX.wrong();
          showToast(res.reason);
          return;
        }
        AudioFX.gachaSsrFanfare();
        launchGoldenConfetti();
        showToast(`🚐 진안군 이웃사랑 나눔 Lv.${res.newLv} 달성! ✨분위기 +${res.vibeGain} · 🏅 황금 스탬프 +${res.stampReward}개!`);
        renderHallOfFameModal();
        syncHud();
        if (Account) Account.scheduleAutoSave();
        if (Ranking) Ranking.syncMyScore({ force: false });
      });
    }
    if ($('kingGoStorageBtn')) {
      $('kingGoStorageBtn').addEventListener('click', () => {
        AudioFX.click();
        closeModal('coffeeKingCelebrationModal');
        closeModal('hallOfFameModal');
        switchTab('cafe');
        switchCafeSpaceTab('deck');
        setFurnitureModalTab('special');
        openModal('furnitureModal');
      });
    }
    if ($('settingsAuraToggleBtn')) {
      $('settingsAuraToggleBtn').addEventListener('click', () => {
        const on = State.toggleGoldenAura();
        AudioFX.click();
        syncHud();
        renderSettingsModal();
        showToast(on ? '✨ 황금 플래그십 오라를 켰어요!' : '✨ 황금 플래그십 오라를 잠시 껐어요.');
      });
    }
    $('claimDailyAllClearBtn').addEventListener('click', () => {
      const res = State.claimDailyAllClear();
      if (!res.ok) {
        AudioFX.wrong();
        showToast(res.reason);
        return;
      }
      AudioFX.gachaSsrFanfare();
      launchGoldenConfetti();
      showToast(`🎟️ 일일 올클리어 보너스! 주간 가챠 무료 1회 뽑기권 획득 (보유 ${res.freePullTickets}장)`);
      renderDailyMissionModal();
      syncHud();
      if (Account) Account.scheduleAutoSave();
    });

    $('openBuildModalBtn').addEventListener('click', () => { AudioFX.click(); renderBuildModal(); openModal('buildModal'); });
    $('openExpandModalBtn').addEventListener('click', () => { AudioFX.click(); renderExpandModal(); openModal('expandModal'); });
    $('openGachaModalBtn').addEventListener('click', () => {
      AudioFX.click();
      gachaModalTab = 'pull';
      $('gachaResultArea').classList.add('hidden');
      renderGachaModal();
      openModal('gachaModal');
    });
    $('openFurnitureModalBtn').addEventListener('click', () => { AudioFX.click(); renderFurnitureModal(); openModal('furnitureModal'); });
    if ($('deckSynergyBtn')) {
      $('deckSynergyBtn').addEventListener('click', () => {
        AudioFX.click();
        closeModal('cafeInfoModal');
        renderDeckSynergyModal();
        openModal('deckSynergyModal');
      });
    }
    if ($('openRegularsModalBtn')) {
      $('openRegularsModalBtn').addEventListener('click', () => {
        AudioFX.click();
        closeModal('cafeInfoModal');
        renderRegularsModal();
        openModal('regularsModal');
      });
    }

    // 📞 돌발 케이터링 & 긴급 커피차 납품 콜 배지 · 주문서 모달 이벤트 (js/events.js)
    Events.bindUrgentUI();

    // 🧾 부재중 본점 매출 영수증(POS 마감 정산서) 수령, +30% 오픈런 보너스 & 1시간 시뮬레이션 미리보기
    if ($('openOfflineReceiptBtn')) {
      $('openOfflineReceiptBtn').addEventListener('click', () => {
        AudioFX.click();
        closeModal('cafeInfoModal');
        openOfflineReceiptManualOrPreview();
      });
    }
    if ($('settingsPreviewReceiptBtn')) {
      $('settingsPreviewReceiptBtn').addEventListener('click', () => {
        AudioFX.click();
        closeModal('settingsModal');
        openOfflineReceiptManualOrPreview();
      });
    }
    if ($('offlineReceiptModal')) {
      $('offlineReceiptModal').addEventListener('click', (ev) => {
        if (ev.target === $('offlineReceiptModal') && activeOfflineReceiptPreview && !offlineReceiptBusy) {
          AudioFX.click();
          activeOfflineReceiptPreview = null;
          closeModal('offlineReceiptModal');
        }
      });
    }
    if ($('offlineClaimNormalBtn')) {
      $('offlineClaimNormalBtn').addEventListener('click', () => {
        if (offlineReceiptBusy) return;
        if (activeOfflineReceiptPreview) {
          offlineReceiptBusy = true;
          AudioFX.coin();
          setTimeout(() => AudioFX.buildFanfare(), 110);
          const stamp = $('offlineReceiptStamp');
          if (stamp) {
            stamp.classList.remove('hidden', 'is-slam');
            void stamp.offsetWidth;
            stamp.classList.add('is-slam');
          }
          setTimeout(() => {
            offlineReceiptBusy = false;
            activeOfflineReceiptPreview = null;
            closeModal('offlineReceiptModal');
            showToast('🧪 1시간 영업 영수증 미리보기 완료! 실제로 5분 이상 부재 후 재접속하면 정산금이 입금됩니다 🧾');
          }, 760);
          return;
        }
        const res = State.claimOfflineReceipt(false);
        if (!res || !res.ok) {
          closeModal('offlineReceiptModal');
          return;
        }
        offlineReceiptBusy = true;
        AudioFX.coin();
        setTimeout(() => AudioFX.buildFanfare(), 110);
        const stamp = $('offlineReceiptStamp');
        if (stamp) {
          stamp.classList.remove('hidden', 'is-slam');
          void stamp.offsetWidth;
          stamp.classList.add('is-slam');
        }
        setTimeout(() => {
          offlineReceiptBusy = false;
          closeModal('offlineReceiptModal');
          syncOfflineBoostBadge();
          syncHud();
          flyRewards(res.giftBeans, res.finalGold);
          if (Account) Account.scheduleAutoSave();
          showToast(
            `🧾 본점 마감 정산 완료! 🪙 +${res.finalGold.toLocaleString()}G${res.giftBeans ? ` · 🫘 +${res.giftBeans}` : ''}${res.giftHearts ? ` · ♥ +${res.giftHearts}` : ''} 금고 입금!`
          );
        }, 760);
      });
    }
    if ($('offlineBoostOpenRunBtn')) {
      $('offlineBoostOpenRunBtn').addEventListener('click', () => {
        if (offlineReceiptBusy) return;
        if (activeOfflineReceiptPreview) {
          AudioFX.click();
          activeOfflineReceiptPreview = null;
          closeModal('offlineReceiptModal');
          showToast('💡 5분 이상 부재 후 실제 영수증이 도착하면 [오픈런 1판 +30%] 도전을 바로 시작할 수 있어요!');
          return;
        }
        const res = State.startOfflineReceiptOpenRunBoost();
        if (!res || !res.ok) {
          closeModal('offlineReceiptModal');
          return;
        }
        AudioFX.click();
        const st = State.get();
        st.puzzleMode = 'openRun';
        State.save();
        closeModal('offlineReceiptModal');
        syncOfflineBoostBadge();
        switchTab('puzzle');
        Puzzle.startStage(st.currentStage);
        showToast('🔥 오픈런 1판 클리어 시 마감 정산금 +30% 보너스! (실패해도 기본 100% 안전 지급)');
      });
    }
    $('openMenuModalBtn').addEventListener('click', () => { AudioFX.click(); renderMenuModal(); openModal('menuModal'); });
    $('openRankingModalBtn').addEventListener('click', () => { AudioFX.click(); renderRankingModal(); openModal('rankingModal'); });

    if ($('toggleSocialChipsBtn')) {
      $('toggleSocialChipsBtn').addEventListener('click', () => {
        AudioFX.click();
        socialChipsCollapsed = !socialChipsCollapsed;
        try {
          localStorage.setItem(UI_SOCIAL_COLLAPSED_KEY, socialChipsCollapsed ? '1' : '0');
        } catch {
          // ignore
        }
        applyProgressiveDisclosure(false);
      });
    }

    // 매장 상단 ♥ 응원 하트 배지 클릭 안내 툴팁
    if ($('cafeHeartsBtn')) {
      $('cafeHeartsBtn').addEventListener('click', (ev) => {
        ev.stopPropagation();
        AudioFX.click();
        const tip = $('cafeHeartsTooltip');
        if (!tip) return;
        const willOpen = tip.classList.contains('hidden');
        tip.classList.toggle('hidden', !willOpen);
        if (heartsTooltipTimer) {
          clearTimeout(heartsTooltipTimer);
          heartsTooltipTimer = null;
        }
        if (willOpen) {
          heartsTooltipTimer = setTimeout(() => {
            tip.classList.add('hidden');
            heartsTooltipTimer = null;
          }, 4800);
        }
      });
      document.addEventListener('click', (ev) => {
        const tip = $('cafeHeartsTooltip');
        const btn = $('cafeHeartsBtn');
        if (!tip || tip.classList.contains('hidden')) return;
        if (tip.contains(ev.target) || (btn && btn.contains(ev.target))) return;
        tip.classList.add('hidden');
        if (heartsTooltipTimer) {
          clearTimeout(heartsTooltipTimer);
          heartsTooltipTimer = null;
        }
      });
    }

    // 이웃 카페 방문(읽기 전용 미리보기) 모달 버튼 & 배경 클릭 닫기
    if ($('neighborCheerBtn')) {
      $('neighborCheerBtn').addEventListener('click', () => {
        handleNeighborCheerClick();
      });
    }
    if ($('neighborVisitCloseBtn')) {
      $('neighborVisitCloseBtn').addEventListener('click', () => {
        AudioFX.click();
        closeNeighborVisitModal(false);
      });
    }
    if ($('neighborBackToMyCafeBtn')) {
      $('neighborBackToMyCafeBtn').addEventListener('click', () => {
        AudioFX.click();
        closeNeighborVisitModal(true);
      });
    }
    if ($('neighborVisitModal')) {
      $('neighborVisitModal').addEventListener('click', (ev) => {
        if (ev.target === $('neighborVisitModal')) {
          AudioFX.click();
          closeNeighborVisitModal(false);
        }
      });
    }

    // 진안군 실시간 날씨 배지 & 설정 모달 날씨 체험 모드 스위치
    if ($('toggleInteriorBuffBtn')) {
      $('toggleInteriorBuffBtn').addEventListener('click', () => {
        AudioFX.click();
        const pop = $('interiorBuffPopover');
        if (pop) pop.classList.toggle('hidden');
      });
    }
    if ($('interiorFloor1Btn')) {
      $('interiorFloor1Btn').addEventListener('click', () => switchInteriorFloor(1));
    }
    if ($('interiorFloor2Btn')) {
      $('interiorFloor2Btn').addEventListener('click', () => switchInteriorFloor(2));
    }
    if ($('interior2FModeEquipBtn')) {
      $('interior2FModeEquipBtn').addEventListener('click', () => switchInterior2FSubTab('equip'));
    }
    if ($('interior2FModeDecorBtn')) {
      $('interior2FModeDecorBtn').addEventListener('click', () => switchInterior2FSubTab('decor'));
    }
    if ($('closeInteriorBuffBtn')) {
      $('closeInteriorBuffBtn').addEventListener('click', () => {
        AudioFX.click();
        const pop = $('interiorBuffPopover');
        if (pop) pop.classList.add('hidden');
      });
    }

    if ($('jinanWeatherBadge')) {
      $('jinanWeatherBadge').addEventListener('click', () => {
        AudioFX.click();
        renderSettingsModal();
        openModal('settingsModal');
      });
    }
    document.querySelectorAll('.season-mode-btn[data-season-preview]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!SeasonTheme) return;
        const mode = btn.getAttribute('data-season-preview') || 'auto';
        AudioFX.click();
        const s = SeasonTheme.setPreviewMode(mode);
        // 아직 한 패도 맞추지 않은 새 보드 상태면 해당 계절 보너스 패가 즉시 포함되도록 보드 재구성
        if (Puzzle && Puzzle.board && Puzzle.board.remainingTiles === Puzzle.board.totalTiles) {
          Puzzle.startStage(Puzzle.board.stageNum);
        }
        syncSeasonUI();
        showToast(
          mode === 'off'
            ? '🚫 계절 배경·파티클 효과를 껐어요 (저사양 기기 최적화 모드)'
            : mode === 'auto'
              ? `🗓️ 현재 월(${s.kstMonth}월) 자동 계절 테마(${s.icon} ${s.name})로 전환했어요!`
              : `${s.icon} [${s.name} · ${s.title}] 계절 효과 적용! (${s.buffShort})`
        );
      });
    });

    // 꾸미기 모달 탭 전환 (일반 상점 / ✨ 한정판 보관함)
    $('furnTabShopBtn').addEventListener('click', () => { AudioFX.click(); setFurnitureModalTab('shop'); });
    $('furnTabSpecialBtn').addEventListener('click', () => { AudioFX.click(); setFurnitureModalTab('special'); });

    // 주간 가챠 탭·뽑기·보관함 바로가기
    $('gachaTabPullBtn').addEventListener('click', () => { AudioFX.click(); setGachaTab('pull'); });
    $('gachaTabStampBtn').addEventListener('click', () => { AudioFX.click(); setGachaTab('stamp'); });
    $('gachaPull1Btn').addEventListener('click', () => runGachaPull(1));
    $('gachaPull10Btn').addEventListener('click', () => runGachaPull(10));
    $('gachaGoStorageBtn').addEventListener('click', () => {
      AudioFX.click();
      closeModal('gachaModal');
      setFurnitureModalTab('special');
      openModal('furnitureModal');
    });

    // 한정판 구조물 정보 & 애칭 변경 팝업 이벤트
    $('inspectToggleRenameBtn').addEventListener('click', () => {
      AudioFX.click();
      const box = $('inspectRenameBox');
      box.classList.toggle('hidden');
      if (!box.classList.contains('hidden')) {
        $('inspectNicknameInput').focus();
      }
    });
    const saveInspectNickname = () => {
      if (!inspectingSpecialId) return;
      const val = $('inspectNicknameInput').value;
      const res = State.setSpecialCustomNickname(inspectingSpecialId, val);
      if (!res.ok) {
        AudioFX.wrong();
        showToast(res.reason);
        return;
      }
      AudioFX.coin();
      openSpecialInspectModal(inspectingSpecialId, false);
      if (!$('furnitureModal').classList.contains('hidden')) renderFurnitureModal();
      if (!$('gachaModal').classList.contains('hidden')) renderGachaModal();
      showToast(res.isReset ? `✨ 기본 이름 [${res.nickname}](으)로 복원했어요!` : `✏️ 애칭을 [${res.nickname}](으)로 바꿨어요!`);
    };
    $('inspectSaveNickBtn').addEventListener('click', saveInspectNickname);
    $('inspectNicknameInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') saveInspectNickname();
    });
    $('inspectResetNickBtn').addEventListener('click', () => {
      if (!inspectingSpecialId) return;
      $('inspectNicknameInput').value = '';
      saveInspectNickname();
    });

    $('camZoomInBtn').addEventListener('click', () => { AudioFX.click(); Cafe.zoomIn(); });
    $('camZoomOutBtn').addEventListener('click', () => { AudioFX.click(); Cafe.zoomOut(); });
    $('camResetBtn').addEventListener('click', () => { AudioFX.click(); Cafe.resetCameraView(false); });
    $('capturePhotoBtn').addEventListener('click', () => handleCapturePhotoCard());

    // 진안군 3탭 랭킹 & 간편 아이디 연동 (미로그인 시 랭킹 등록 -> 간편 아이디 만들기 모달 즉시 오픈)
    $('rankTabIndivBtn').addEventListener('click', () => { AudioFX.click(); setRankingTab('indiv', true); });
    if ($('rankTabMonthlyBtn')) {
      $('rankTabMonthlyBtn').addEventListener('click', () => {
        AudioFX.click();
        setRankingTab('monthly', true);
      });
    }
    if ($('monthlyBoardTabBtn')) {
      $('monthlyBoardTabBtn').addEventListener('click', () => {
        AudioFX.click();
        monthlySubTab = 'board';
        refreshMonthlyView();
      });
    }
    if ($('monthlyLogTabBtn')) {
      $('monthlyLogTabBtn').addEventListener('click', () => {
        AudioFX.click();
        monthlySubTab = 'log';
        refreshMonthlyView();
      });
    }
    if ($('openMonthlyEventBtn')) {
      $('openMonthlyEventBtn').addEventListener('click', () => {
        AudioFX.click();
        setRankingTab('monthly', false);
        openModal('rankingModal');
        renderRankingModal();
      });
    }
    if ($('monthlyCopyCodeBtn')) {
      $('monthlyCopyCodeBtn').addEventListener('click', async () => {
        const code = $('monthlyWinnerCode').textContent || '';
        try {
          await navigator.clipboard.writeText(code);
          showToast('인증코드를 복사했습니다');
        } catch {
          const ta = document.createElement('textarea');
          ta.value = code;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
          showToast('인증코드를 복사했습니다');
        }
      });
    }
    if ($('monthlyWinnerCloseBtn')) {
      $('monthlyWinnerCloseBtn').addEventListener('click', () => {
        closeModal('monthlyWinnerModal');
        const me = State.ensureMonthlyEvent();
        me.pendingWin = null;
        State.save();
      });
    }
    if ($('monthlyNoticeCloseBtn')) {
      $('monthlyNoticeCloseBtn').addEventListener('click', () => {
        AudioFX.click();
        closeMonthlyNoticeModal();
      });
    }
    if ($('monthlyNoticeCloseX')) {
      $('monthlyNoticeCloseX').addEventListener('click', () => {
        AudioFX.click();
        closeMonthlyNoticeModal();
      });
    }

    // ==================== 나만의 아바타 꾸미기 모달 바인딩 ====================
    ['openAvatarModalHudBtn', 'openAvatarProfileTextBtn', 'titleAvatarOpenBtn', 'rankingOpenAvatarBtn', 'earlyAvatarBtn'].forEach((btnId) => {
      const elBtn = $(btnId);
      if (!elBtn) return;
      elBtn.addEventListener('click', () => {
        AudioFX.click();
        openAvatarCustomModal();
      });
      if (btnId === 'openAvatarProfileTextBtn') {
        elBtn.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            AudioFX.click();
            openAvatarCustomModal();
          }
        });
      }
    });
    if ($('avatarModalBackBtn')) {
      $('avatarModalBackBtn').addEventListener('click', () => {
        AudioFX.click();
        closeModal('avatarCustomModal');
      });
    }
    if ($('avatarToggleZoomBtn')) {
      $('avatarToggleZoomBtn').addEventListener('click', () => {
        AudioFX.click();
        avatarStageZoomed = !avatarStageZoomed;
        renderAvatarStagePreview();
      });
    }
    if ($('avatarRandomBtn')) {
      $('avatarRandomBtn').addEventListener('click', () => {
        if (!window.CBAvatarConfig) return;
        AudioFX.click();
        avatarDraftConfig = window.CBAvatarConfig.buildRandomOwnedConfig();
        renderAvatarCustomModal();
        showToast('🔀 보유 중인 아바타 파츠와 헤어 컬러를 랜덤 조합했어요!');
      });
    }
    if ($('avatarSaveApplyBtn')) {
      $('avatarSaveApplyBtn').addEventListener('click', async () => {
        if (!window.CBAvatarConfig) return;
        AudioFX.coin();
        window.CBAvatarConfig.setEquippedConfig(avatarDraftConfig, true);
        syncHudAvatarBadge();
        closeModal('avatarCustomModal');
        showToast('✨ 나만의 아바타와 파트너 펫을 저장했어요!');
        if (Account && Account.isLoggedIn && Account.isLoggedIn()) {
          Account.scheduleAutoSave();
          if (Ranking && Ranking.syncMyScore) {
            await Ranking.syncMyScore({ force: true });
          }
        } else if (Ranking && Ranking.syncMonthlySnapshot) {
          Ranking.syncMonthlySnapshot({ force: true }).catch(() => {});
        }
        if ($('rankingModal') && !$('rankingModal').classList.contains('hidden')) {
          renderRankingModal();
        }
      });
    }
    if ($('avatarCategoryTabs')) {
      $('avatarCategoryTabs').querySelectorAll('[data-av-tab]').forEach((tabBtn) => {
        tabBtn.addEventListener('click', () => {
          const nextTab = tabBtn.getAttribute('data-av-tab') || 'hair';
          if (avatarActiveTab === nextTab) return;
          AudioFX.click();
          avatarActiveTab = nextTab;
          renderAvatarCustomModal();
        });
      });
    }
    if ($('monthlyNoticeGoRankBtn')) {
      $('monthlyNoticeGoRankBtn').addEventListener('click', () => {
        AudioFX.click();
        closeMonthlyNoticeModal();
        openDispatchRegisterModal();
      });
    }
    if ($('dispatchRegCloseBtn')) {
      $('dispatchRegCloseBtn').addEventListener('click', () => {
        AudioFX.click();
        closeModal('dispatchRegisterModal');
      });
    }
    if ($('dispatchRegCancelBtn')) {
      $('dispatchRegCancelBtn').addEventListener('click', () => {
        AudioFX.click();
        closeModal('dispatchRegisterModal');
      });
    }
    if ($('dispatchRegisterForm')) {
      $('dispatchRegisterForm').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const region = $('dispatchRegionSelect') ? $('dispatchRegionSelect').value : '진안읍';
        const targetPlace = $('dispatchTargetPlaceInput') ? $('dispatchTargetPlaceInput').value.trim() : '';
        const deliveryContact = $('dispatchContactInput') ? $('dispatchContactInput').value.trim() : '';
        if (!targetPlace) {
          showToast('희망 출장지명을 입력해 주세요! (예: 성수면 대성길 마을회관)');
          return;
        }
        const submitBtn = $('dispatchRegSubmitBtn');
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = '저장 중...';
        }
        try {
          const res =
            Ranking && typeof Ranking.saveDispatchRegistration === 'function'
              ? await Ranking.saveDispatchRegistration({ region, targetPlace, deliveryContact })
              : State.setMonthlyDispatchInfo({ region, targetPlace, deliveryContact });
          if (!res || !res.ok) {
            if (AudioFX && AudioFX.wrong) AudioFX.wrong();
            showToast((res && res.reason) || '저장에 실패했습니다.');
            return;
          }
          if (AudioFX && AudioFX.coin) AudioFX.coin();
          closeModal('dispatchRegisterModal');
          syncAccountUI();
          initRegionSelectOptions();
          showToast(`🚚 [${region}] 📍 ${targetPlace} 출장지 등록 완료!`);
          if ($('rankingModal') && !$('rankingModal').classList.contains('hidden') && rankingModalTab === 'monthly') {
            refreshMonthlyView({ force: true });
          }
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = '🚚 출장지 등록 저장';
          }
        }
      });
    }
    if ($('monthlyNoticeGoPuzzleBtn')) {
      $('monthlyNoticeGoPuzzleBtn').addEventListener('click', () => {
        AudioFX.click();
        closeMonthlyNoticeModal({ toPuzzle: true });
        switchTab('puzzle');
      });
    }
    $('rankingRefreshBtn').addEventListener('click', async () => {
      AudioFX.click();
      const btn = $('rankingRefreshBtn');
      btn.disabled = true;
      btn.textContent = '🔄 갱신 중...';
      if (rankingModalTab === 'monthly') {
        await refreshMonthlyView({ force: true });
      } else {
        await refreshRankingBoards(true);
      }
      btn.disabled = false;
      btn.textContent = '🔄 새로고침';
      showToast('🔄 최신 진안군 랭킹을 불러왔어요!');
    });
    $('rankingSyncNowBtn').addEventListener('click', () => handleManualCloudSave());
    $('rankingEditProfileBtn').addEventListener('click', () => {
      AudioFX.click();
      openAccountModal('register');
    });

    // 간편 아이디 / 로그인 & 클라우드 자동 저장 이벤트
    $('openAccountModalBtn').addEventListener('click', () => {
      AudioFX.click();
      openAccountModal('register');
    });
    $('accTabRegisterBtn').addEventListener('click', () => { AudioFX.click(); setAccountTab('register'); });
    $('accTabLoginBtn').addEventListener('click', () => { AudioFX.click(); setAccountTab('login'); });
    $('accRegSubmitBtn').addEventListener('click', () => handleRegisterAccount());
    $('accLoginSubmitBtn').addEventListener('click', () => handleLoginAccount());

    // 아이디 입력창: 스마트폰 한글 IME 조합(isComposing) 방해 없이 blur 시점에만 공백 자동 제거
    [$('accRegIdInput'), $('accLoginIdInput')].forEach((el) => {
      if (!el) return;
      let composing = false;
      el.addEventListener('compositionstart', () => { composing = true; });
      el.addEventListener('compositionend', () => { composing = false; });
      el.addEventListener('blur', (e) => {
        if (composing || e.isComposing) return;
        el.value = el.value.replace(/\s+/g, '').slice(0, 12);
      });
    });

    // 4자리 PIN 입력창: 공백 및 비숫자 입력 시 숫자만 남기도록 보정
    [$('accRegPinInput'), $('accLoginPinInput')].forEach((el) => {
      if (!el) return;
      const sanitizePin = () => {
        const digits = el.value.replace(/\D/g, '').slice(0, 4);
        if (el.value !== digits) el.value = digits;
      };
      el.addEventListener('input', sanitizePin);
      el.addEventListener('blur', sanitizePin);
    });

    $('accRegPinInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleRegisterAccount();
    });
    $('accLoginPinInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleLoginAccount();
    });
    $('accountSyncNowBtn').addEventListener('click', () => handleManualCloudSave());
    $('accountSaveTownBtn').addEventListener('click', async () => {
      const nextTown = $('accountTownChangeSelect').value;
      const res = await Account.updateTown(nextTown);
      if (!res.ok) {
        AudioFX.wrong();
        showToast(res.reason);
        return;
      }
      AudioFX.coin();
      syncAccountUI();
      showToast(`🏘️ 소속이 [${res.town}](으)로 변경되어 클라우드에 반영되었어요!`);
      if (!$('rankingModal').classList.contains('hidden')) refreshRankingBoards(true);
    });
    $('accountLogoutBtn').addEventListener('click', () => {
      AudioFX.click();
      openConfirmModal({
        icon: '🚪',
        title: '정말 로그아웃하시겠어요?',
        message: '현재 계정 연결이 해제되며, 다른 아이디로 로그인하거나 새 아이디를 만들 수 있습니다.',
        cancelText: '취소',
        okText: '확인',
        danger: true,
        onConfirm: () => {
          Account.logout();
          syncAccountUI();
          setAccountTab('login');
          showToast('🚪 로그아웃했어요. 다른 아이디로 로그인하거나 새 아이디를 만들 수 있어요.');
          if (!$('rankingModal').classList.contains('hidden')) refreshRankingBoards(false);
        }
      });
    });
    $('confirmCloudOverwriteBtn').addEventListener('click', async () => {
      if (!pendingCloudLogin) return;
      const { accountData, pinHash } = pendingCloudLogin;
      pendingCloudLogin = null;
      await finishCloudLogin(accountData, pinHash);
    });

    // 오프닝 타이틀(로비) 버튼 이벤트
    $('titleRankingBtn').addEventListener('click', () => {
      AudioFX.click();
      renderRankingModal();
      openModal('rankingModal');
    });
    $('titleTownTicker').addEventListener('click', () => {
      AudioFX.click();
      setRankingTab('indiv', false);
      renderRankingModal();
      openModal('rankingModal');
    });
    if ($('titleShareBtn')) {
      $('titleShareBtn').addEventListener('click', () => openShareQrModal());
    }
    $('titleInstallBtn').addEventListener('click', () => handleInstallAppClick());
    $('titleSettingsBtn').addEventListener('click', () => {
      AudioFX.click();
      renderSettingsModal();
      openModal('settingsModal');
    });
    if ($('titleBgmPill')) {
      $('titleBgmPill').addEventListener('click', (ev) => {
        ev.stopPropagation();
        const st = State.get();
        const b = AudioFX.getBgmState ? AudioFX.getBgmState() : { enabled: true, muted: false, playing: false, needsGesture: true };
        if (b.muted || !b.enabled) {
          st.muted = false;
          st.bgmEnabled = true;
          AudioFX.setMuted(false);
          if (AudioFX.setBgmEnabled) AudioFX.setBgmEnabled(true);
          if (AudioFX.unlockAndStartBgm) AudioFX.unlockAndStartBgm('welcome');
          State.save();
          showToast('🎶 오프닝 웰컴 음악이 흘러나와요!');
        } else if (b.needsGesture || !b.playing) {
          if (AudioFX.unlockAndStartBgm) AudioFX.unlockAndStartBgm('welcome');
          showToast('🎶 진안고원 웰컴 음악을 재생했어요!');
        } else {
          st.bgmEnabled = false;
          if (AudioFX.setBgmEnabled) AudioFX.setBgmEnabled(false);
          State.save();
          showToast('🔇 웰컴 음악을 잠시 껐어요 (다시 누르면 켜집니다)');
        }
        syncTitleBgmPill();
      });
    }
    $('titleSwitchAccountBtn').addEventListener('click', () => {
      AudioFX.click();
      openAccountModal('login');
    });
    $('titleEnterLoggedInBtn').addEventListener('click', () => enterGameFromTitle(true));
    $('titleStartAccountBtn').addEventListener('click', () => {
      AudioFX.click();
      openAccountModal('register');
    });
    $('titleStartGuestBtn').addEventListener('click', () => enterGameFromTitle(false));
    $('backToTitleBtn').addEventListener('click', () => {
      AudioFX.click();
      openConfirmModal({
        icon: '🏠',
        title: '타이틀 화면으로 나가시겠어요?',
        message: '현재 카페 진행도를 안전하게 저장한 뒤 오프닝 타이틀 로비로 이동합니다.',
        cancelText: '취소',
        okText: '확인',
        onConfirm: () => returnToTitleScreen()
      });
    });

    // 공통 2차 확인 모달 버튼 & 배경 클릭 바인딩
    if ($('appConfirmCancelBtn')) {
      $('appConfirmCancelBtn').addEventListener('click', () => {
        AudioFX.click();
        closeConfirmModal(true);
      });
    }
    if ($('appConfirmOkBtn')) {
      $('appConfirmOkBtn').addEventListener('click', () => {
        AudioFX.click();
        const cur = activeConfirmState;
        closeConfirmModal(false);
        if (cur && typeof cur.onConfirm === 'function') cur.onConfirm();
      });
    }
    if ($('appConfirmModal')) {
      $('appConfirmModal').addEventListener('click', (e) => {
        if (e.target === $('appConfirmModal')) {
          AudioFX.click();
          closeConfirmModal(true);
        }
      });
    }

    // 설정 모달 · 클라우드 계정 · PWA 설치 · 사운드 · 세이브 코드 백업/복구
    $('openSettingsModalBtn').addEventListener('click', () => {
      AudioFX.click();
      renderSettingsModal();
      openModal('settingsModal');
    });
    $('settingsCloudSaveBtn').addEventListener('click', () => handleManualCloudSave());
    $('settingsOpenAccountBtn').addEventListener('click', () => {
      AudioFX.click();
      closeModal('settingsModal');
      openAccountModal('register');
    });
    if ($('settingsOpenGuideBtn')) {
      $('settingsOpenGuideBtn').addEventListener('click', () => {
        AudioFX.click();
        closeModal('settingsModal');
        openGameGuideModal(0);
      });
    }
    if ($('puzzleHelpBtn')) {
      $('puzzleHelpBtn').addEventListener('click', () => {
        AudioFX.click();
        openGameGuideModal(1);
      });
    }
    if ($('closeGameGuideBtn')) {
      $('closeGameGuideBtn').addEventListener('click', () => {
        AudioFX.click();
        closeGameGuideModal();
      });
    }
    if ($('gameGuideModal')) {
      $('gameGuideModal').addEventListener('click', (e) => {
        if (e.target === $('gameGuideModal')) {
          AudioFX.click();
          closeGameGuideModal();
        }
      });
    }
    document.querySelectorAll('#gameGuideModal .guide-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        AudioFX.click();
        setGuideSlide(Number(btn.dataset.guideSlide) || 0);
      });
    });
    if ($('guidePrevBtn')) {
      $('guidePrevBtn').addEventListener('click', () => {
        AudioFX.click();
        setGuideSlide(Math.max(0, guideSlideIdx - 1));
      });
    }
    if ($('guideNextBtn')) {
      $('guideNextBtn').addEventListener('click', () => {
        AudioFX.click();
        if (guideSlideIdx >= 2) {
          closeGameGuideModal();
        } else {
          setGuideSlide(guideSlideIdx + 1);
        }
      });
    }
    if ($('tutorialSkipBtn')) {
      $('tutorialSkipBtn').addEventListener('click', () => skipOnboardingTutorial());
    }
    if ($('puzzleTutorialSkipBtn')) {
      $('puzzleTutorialSkipBtn').addEventListener('click', () => skipOnboardingTutorial());
    }
    if ($('tutorialStep4SkipBtn')) {
      $('tutorialStep4SkipBtn').addEventListener('click', () => skipOnboardingTutorial());
    }
    if ($('tutorialToStep2Btn')) {
      $('tutorialToStep2Btn').addEventListener('click', () => {
        AudioFX.click();
        openTutorialStep(2);
      });
    }
    if ($('tutorialStartPuzzleBtn')) {
      $('tutorialStartPuzzleBtn').addEventListener('click', () => {
        AudioFX.click();
        openTutorialStep(3);
      });
    }
    if ($('tutorialFinishBtn')) {
      $('tutorialFinishBtn').addEventListener('click', () => finishOnboardingTutorial());
    }
    $('installAppBtn').addEventListener('click', () => handleInstallAppClick());
    $('openInstallGuideBtn').addEventListener('click', () => {
      AudioFX.click();
      closeModal('settingsModal');
      openSmartInstallModal();
    });
    if ($('settingsShareQrBtn')) {
      $('settingsShareQrBtn').addEventListener('click', () => {
        closeModal('settingsModal');
        openShareQrModal();
      });
    }
    if ($('installOneTouchBtn')) {
      $('installOneTouchBtn').addEventListener('click', () => triggerNativeOneTouchInstall());
    }
    if ($('installOpenExternalBtn')) {
      $('installOpenExternalBtn').addEventListener('click', () => openInExternalBrowser());
    }
    if ($('installCopyLinkBtn')) {
      $('installCopyLinkBtn').addEventListener('click', () => copyTextToClipboard(getPublicShareUrl()));
    }
    if ($('installOpenQrBtn')) {
      $('installOpenQrBtn').addEventListener('click', () => {
        closeModal('iosInstallModal');
        openShareQrModal();
      });
    }
    if ($('shareNativeBtn')) {
      $('shareNativeBtn').addEventListener('click', () => handleNativeUrlShare());
    }
    if ($('shareCopyUrlBtn')) {
      $('shareCopyUrlBtn').addEventListener('click', () => copyTextToClipboard(getPublicShareUrl()));
    }
    if ($('shareSaveQrBtn')) {
      $('shareSaveQrBtn').addEventListener('click', () => downloadQrSharePoster());
    }
    $('settingsSoundToggleBtn').addEventListener('click', () => {
      const st = State.get();
      st.muted = !st.muted;
      AudioFX.setMuted(st.muted);
      State.save();
      syncHud();
      renderSettingsModal();
      if (!st.muted) {
        AudioFX.click();
        if (AudioFX.unlockAndStartBgm) AudioFX.unlockAndStartBgm();
      }
    });
    if ($('settingsMotionToggleBtn')) {
      $('settingsMotionToggleBtn').addEventListener('click', () => {
        const next = !(State.isMotionFxOn && State.isMotionFxOn());
        State.setMotionFx(next);
        renderSettingsModal();
        AudioFX.click();
        showToast(next ? '📳 화면 흔들림·진동 효과를 켰어요' : '🛑 화면 흔들림·진동 효과를 껐어요 (눈이 편안해요)');
      });
    }
    if ($('settingsBgmToggleBtn')) {
      $('settingsBgmToggleBtn').addEventListener('click', () => {
        const st = State.get();
        st.bgmEnabled = st.bgmEnabled === false ? true : false;
        if (st.bgmEnabled && st.muted) {
          st.muted = false;
          AudioFX.setMuted(false);
        }
        if (AudioFX.setBgmEnabled) AudioFX.setBgmEnabled(st.bgmEnabled);
        if (st.bgmEnabled && AudioFX.unlockAndStartBgm) AudioFX.unlockAndStartBgm();
        State.save();
        syncHud();
        renderSettingsModal();
        AudioFX.click();
        showToast(st.bgmEnabled ? '🎵 오리지널 카페 배경음악(BGM)을 켰어요!' : '🔇 배경음악(BGM)을 껐어요 (효과음은 유지됩니다)');
      });
    }
    if ($('settingsBgmVolSlider')) {
      $('settingsBgmVolSlider').addEventListener('input', (ev) => {
        const pct = Math.max(0, Math.min(100, Number(ev.target.value) || 0));
        const vol = pct / 100;
        const st = State.get();
        st.bgmVolume = vol;
        if (AudioFX.setBgmVolume) AudioFX.setBgmVolume(vol);
        if ($('settingsBgmVolVal')) $('settingsBgmVolVal').textContent = `${pct}%`;
      });
      $('settingsBgmVolSlider').addEventListener('change', () => {
        State.save();
      });
    }
    $('copyBackupBtn').addEventListener('click', async () => {
      const code = State.exportBackupCode();
      const ta = $('backupCodeTextarea');
      ta.value = code;
      ta.select();
      try {
        await navigator.clipboard.writeText(code);
        AudioFX.coin();
        showToast('💾 내 카페 백업 코드가 클립보드에 복사되었어요! 안전한 곳에 보관해 두세요.');
      } catch {
        AudioFX.click();
        showToast('💾 아래 칸에 백업 코드가 생성되었어요! 길게 눌러 복사해 주세요.');
      }
    });
    $('importBackupBtn').addEventListener('click', () => {
      const raw = $('backupCodeTextarea').value;
      const res = State.importBackupCode(raw);
      if (!res.ok) {
        AudioFX.wrong();
        showToast(res.reason);
        return;
      }
      AudioFX.buildFanfare();
      if (State.getUnlockState) lastUnlockState = State.getUnlockState();
      if (State.get().tutorialCompleted) {
        tutorialRuntimeStep = 0;
        clearTutorialVisuals();
      }
      AudioFX.setMuted(State.get().muted);
      Cafe.resetCameraView(true);
      Cafe.syncGuestsToLayout();
      renderStageSelect();
      syncHud();
      renderSettingsModal();
      closeModal('settingsModal');
      showToast('📂 백업 코드에서 내 카페 데이터를 100% 복원했어요!');
    });

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AudioFX.click();
        closeModal(btn.getAttribute('data-close-modal'));
      });
    });

    $('toggleGridMoveBtn').addEventListener('click', () => {
      AudioFX.click();
      if (Cafe.decorateMode && Cafe.pendingBuyItemId) {
        openConfirmModal({
          icon: '📦',
          title: '신규 가구 배치를 취소할까요?',
          message: '아직 놓지 않은 신규 가구 배치를 취소하고 꾸미기 모드를 종료합니다.',
          cancelText: '계속 배치',
          okText: '배치 취소',
          onConfirm: () => Cafe.setDecorateMode(false)
        });
        return;
      }
      Cafe.setDecorateMode(!Cafe.decorateMode);
    });
    $('autoArrangeBtn').addEventListener('click', () => {
      Cafe.autoArrangeBuildings();
    });
    $('exitDecorateBtn').addEventListener('click', () => {
      AudioFX.click();
      if (Cafe.pendingBuyItemId) {
        openConfirmModal({
          icon: '📦',
          title: '신규 가구 배치를 취소할까요?',
          message: '아직 놓지 않은 신규 가구 배치를 취소하고 꾸미기 모드를 종료합니다.',
          cancelText: '계속 배치',
          okText: '배치 취소',
          onConfirm: () => Cafe.setDecorateMode(false)
        });
        return;
      }
      Cafe.setDecorateMode(false);
    });
    if ($('decPrevTargetBtn')) {
      $('decPrevTargetBtn').addEventListener('click', () => Cafe.cycleDecorateSelection(-1));
    }
    if ($('decNextTargetBtn')) {
      $('decNextTargetBtn').addEventListener('click', () => Cafe.cycleDecorateSelection(1));
    }
    document.querySelectorAll('[data-dec-nudge]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [dr, dc] = (btn.getAttribute('data-dec-nudge') || '0,0').split(',').map(Number);
        Cafe.nudgeDecorateSelection(dr, dc);
      });
    });
    if ($('decConfirmPlaceBtn')) {
      $('decConfirmPlaceBtn').addEventListener('click', () => Cafe.confirmPendingPlacement());
    }
    if ($('decCancelPlaceBtn')) {
      $('decCancelPlaceBtn').addEventListener('click', () => {
        AudioFX.click();
        Cafe.clearDecorateSelection();
        showToast('신규 가구 배치를 취소했어요.');
      });
    }
    if ($('decRemoveFurnBtn')) {
      $('decRemoveFurnBtn').addEventListener('click', () => Cafe.removeSelectedFurniture());
    }
    if ($('toggleDeckLightsBtn')) {
      $('toggleDeckLightsBtn').addEventListener('click', () => {
        const st = State.get();
        st.deckLightsOn = !(st.deckLightsOn !== false);
        State.save();
        AudioFX.click();
        syncDeckLightsUi();
        showToast(
          st.deckLightsOn
            ? '💡 데크 테두리 등불과 알전구 조명을 켰어요! 아늑한 카페 감성 ON!'
            : '🌙 데크 조명을 잠시 껐어요. 다시 누르면 언제든 켜집니다!'
        );
      });
    }
    // 🚚 커피부릉 출동 · 🔥 3초 로스팅 미니게임 버튼 이벤트 (js/events.js)
    Events.bindTruckRoastUI();
    if ($('dispatchSupplyBoostBtn')) {
      $('dispatchSupplyBoostBtn').addEventListener('click', () => handleDispatchSupplyBoost());
    }

    // 퍼즐 모드 전환 & 스테이지 선택 & 보조 도구
    $('modeRelaxBtn').addEventListener('click', () => {
      const st = State.get();
      if (st.puzzleMode === 'relax') return;
      const doSwitchRelax = () => {
        settleOfflineBoostFallback('여유 모드 전환');
        st.puzzleMode = 'relax';
        State.save();
        AudioFX.click();
        if (activeTab === 'puzzle' && !inTitleScreen) {
          Puzzle.isLocked = false;
          Puzzle.setPaused(false);
        }
        Puzzle.updateUI();
        showToast('🌿 여유 모드: 제한 시간 없이 편안하게 즐기세요 (기본 보상 1.0x)');
      };
      if (isPuzzleInProgress() && (Puzzle.board.remainingTiles < Puzzle.board.totalTiles || (st.pendingOfflineReceipt && st.pendingOfflineReceipt.status === 'openrun_boost'))) {
        AudioFX.click();
        openConfirmModal({
          icon: '🌿',
          title: '여유 모드로 전환하시겠어요?',
          message: st.pendingOfflineReceipt && st.pendingOfflineReceipt.status === 'openrun_boost'
            ? '오픈런 +30% 도전이 종료되고 기본 마감 정산금 100%가 바로 지급됩니다.'
            : '제한 시간 없는 여유 모드로 전환합니다.',
          cancelText: '취소',
          okText: '전환하기',
          pausePuzzle: true,
          onConfirm: doSwitchRelax
        });
        return;
      }
      doSwitchRelax();
    });
    $('modeOpenRunBtn').addEventListener('click', () => {
      const st = State.get();
      if (st.puzzleMode === 'openRun') return;
      const doSwitch = () => {
        st.puzzleMode = 'openRun';
        State.save();
        AudioFX.click();
        if (activeTab === 'puzzle' && !inTitleScreen) {
          Puzzle.setPaused(false);
        }
        Puzzle.startStage(Puzzle.board ? Puzzle.board.stageNum : st.currentStage);
        showToast('🔥 오픈런 모드: 시간 보너스 + 총 보상 1.35배!');
      };
      if (isPuzzleInProgress() && Puzzle.board.remainingTiles < Puzzle.board.totalTiles) {
        AudioFX.click();
        openConfirmModal({
          icon: '🔥',
          title: '오픈런 모드로 전환하시겠어요?',
          message: '진행 중인 현재 스테이지가 처음부터 다시 시작됩니다.',
          cancelText: '취소',
          okText: '확인',
          pausePuzzle: true,
          onConfirm: doSwitch
        });
        return;
      }
      doSwitch();
    });

    $('stageSelect').addEventListener('change', () => {
      const target = Number($('stageSelect').value) || 1;
      const prevStage = Puzzle.board ? Puzzle.board.stageNum : State.get().currentStage;
      if (isPuzzleInProgress() && target !== prevStage && Puzzle.board.remainingTiles < Puzzle.board.totalTiles) {
        AudioFX.click();
        openConfirmModal({
          icon: '🧩',
          title: `Stage ${target}(으)로 이동하시겠어요?`,
          message: '진행 중인 현재 스테이지 내용은 저장되지 않습니다.',
          cancelText: '취소',
          okText: '확인',
          pausePuzzle: true,
          onConfirm: () => {
            if (activeTab === 'puzzle' && !inTitleScreen) Puzzle.setPaused(false);
            Puzzle.startStage(target);
          },
          onCancel: () => {
            $('stageSelect').value = String(prevStage);
          }
        });
        return;
      }
      AudioFX.click();
      if (activeTab === 'puzzle' && !inTitleScreen) Puzzle.setPaused(false);
      Puzzle.startStage(target);
    });

    $('hintBtn').addEventListener('click', () => Puzzle.useHint());
    $('shuffleBtn').addEventListener('click', () => Puzzle.useShuffle());
    $('restartPuzzleBtn').addEventListener('click', () => {
      AudioFX.click();
      openConfirmModal({
        icon: '↻',
        title: '현재 스테이지를 다시 시작할까요?',
        message: '진행 중인 내용은 저장되지 않으며, 콤보와 남은 패가 초기화됩니다.',
        cancelText: '취소',
        okText: '확인',
        danger: true,
        pausePuzzle: true,
        onConfirm: () => {
          settleOfflineBoostFallback('스테이지 재시작');
          Puzzle.setPaused(false);
          Puzzle.startStage(Puzzle.board ? Puzzle.board.stageNum : State.get().currentStage);
        }
      });
    });

    // 클리어 / 무한 해금 / 시간초과 모달 버튼
    $('clearGoCafeBtn').addEventListener('click', () => {
      closeModal('clearModal');
      Puzzle.board = null;
      AudioFX.click();
      switchTab('cafe');
    });
    $('clearNextStageBtn').addEventListener('click', () => {
      closeModal('clearModal');
      AudioFX.click();
      Puzzle.setPaused(false);
      Puzzle.startStage(State.get().currentStage);
    });
    $('startEndlessNowBtn').addEventListener('click', () => {
      closeModal('endlessModal');
      AudioFX.click();
      Puzzle.setPaused(false);
      Puzzle.startStage(GAME_CONFIG.basicStageCount + 1);
    });
    $('endlessGoCafeBtn').addEventListener('click', () => {
      closeModal('endlessModal');
      Puzzle.board = null;
      AudioFX.click();
      switchTab('cafe');
    });
    $('retryAfterTimeoutBtn').addEventListener('click', () => {
      closeModal('timeoutModal');
      AudioFX.click();
      Puzzle.setPaused(false);
      Puzzle.startStage(Puzzle.board ? Puzzle.board.stageNum : State.get().currentStage);
    });
    $('switchRelaxAfterTimeoutBtn').addEventListener('click', () => {
      closeModal('timeoutModal');
      const st = State.get();
      st.puzzleMode = 'relax';
      State.save();
      AudioFX.click();
      Puzzle.setPaused(false);
      Puzzle.updateUI();
      showToast('🌿 여유 모드로 전환했어요! 이어서 마무리해 보세요.');
    });
  }

  function init() {
    syncHudHeightVar();
    const st = State.load();
    if (State.consumeRecoveryNotice && State.consumeRecoveryNotice() === 'restored_from_backup') {
      setTimeout(() => showToast('이전 저장본으로 복구했어요'), 550);
    }
    AudioFX.setMuted(st.muted);
    if (AudioFX.setBgmEnabled) AudioFX.setBgmEnabled(st.bgmEnabled !== false);
    if (AudioFX.setBgmVolume) {
      AudioFX.setBgmVolume(Number.isFinite(Number(st.bgmVolume)) ? Number(st.bgmVolume) : 0.55);
    }

    if (AudioFX.onBgmStateChange) {
      AudioFX.onBgmStateChange(() => {
        syncTitleBgmPill();
      });
    }

    // 오프닝 화면 웰컴 음악 자동재생 즉시 시도 + 브라우저 정책 차단 시 첫 터치 즉시 시작
    if (AudioFX.tryAutoplayBgm) {
      AudioFX.tryAutoplayBgm('welcome');
    }
    syncTitleBgmPill();

    const bootBgmOnFirstGesture = (ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('#titleBgmPill')) {
        return;
      }
      if (AudioFX && AudioFX.unlockAndStartBgm) {
        AudioFX.unlockAndStartBgm(inTitleScreen ? 'welcome' : (activeTab === 'puzzle' ? 'puzzle' : 'cafe'));
      }
      syncTitleBgmPill();
      window.removeEventListener('pointerdown', bootBgmOnFirstGesture);
      window.removeEventListener('touchstart', bootBgmOnFirstGesture);
      window.removeEventListener('keydown', bootBgmOnFirstGesture);
    };
    window.addEventListener('pointerdown', bootBgmOnFirstGesture, { passive: true });
    window.addEventListener('touchstart', bootBgmOnFirstGesture, { passive: true });
    window.addEventListener('keydown', bootBgmOnFirstGesture, { passive: true });

    // 2x2 퍼즐 아이콘 스프라이트 시트 사전 로드 & 메뉴 모달 자동 갱신 연결
    if (State.TileAtlas) {
      State.TileAtlas.preloadAll();
      State.TileAtlas.onUpdate(() => {
        const menuModal = $('menuModal');
        if (menuModal && !menuModal.classList.contains('hidden')) {
          renderMenuModal();
        }
      });
    }

    // 오프라인 방치 수익 정산 (로그인 유저는 클라우드 최신 동기화 덮어쓰기 방지를 위해 게스트일 때만 init에서 선적용)
    const isLoggedInOnBoot = Boolean(Account && Account.isLoggedIn && Account.isLoggedIn());
    const awaySec = Math.floor((Date.now() - (st.lastSavedAt || Date.now())) / 1000);
    if (!isLoggedInOnBoot && awaySec >= 30) {
      const m = State.getMetrics();
      const bonus = Math.min(800, Math.max(10, Math.round((awaySec / 10) * (2 + m.interiorScore * 0.04))));
      st.gold += bonus;
      State.save();
      showToast(`☕ 자리를 비운 사이 카페 기본 매출 +${bonus}G가 모였어요!`);
    }

    Cafe.init($('cafeCanvas'), {
      onToast: showToast,
      onHudSync: syncHud,
      onStateChanged: () => {
        syncHud();
        syncDecorateBanner();
        if (Account) Account.scheduleAutoSave();
      },
      onDecorateChange: syncDecorateBanner,
      onExpandSignClick: () => {
        const nextSpec = State.getNextDeckSpec();
        if (!nextSpec) return;
        if (State.get().gold >= nextSpec.cost) {
          Cafe.tryExpandDeck();
          syncHud();
          if (Account) Account.scheduleAutoSave();
        } else {
          AudioFX.click();
          renderExpandModal();
          openModal('expandModal');
          showToast(`🪙 ${nextSpec.gridSize}×${nextSpec.gridSize} 확장에 ${nextSpec.cost.toLocaleString()}G가 필요해요!`);
        }
      },
      onSpecialInspect: (pf, def) => {
        AudioFX.click();
        openSpecialInspectModal(def.id, false);
        void pf;
      },
      onTruckInstantReward: Events.onTruckInstantReward,
      onOpenTruckModal: Events.onOpenTruckModal,
      onSurpriseBeans: (beans, variant) => Events.handleSurpriseBeans(beans, variant, '깜짝 터치 스팟')
    });

    Puzzle.init(
      {
        boardViewport: $('boardViewport'),
        boardStageInner: $('boardStageInner'),
        tileGrid: $('tileGrid'),
        fxCanvas: $('puzzleFxCanvas'),
        stageBadge: $('puzzleStageBadge'),
        gimmickBadge: $('puzzleGimmickBadge'),
        seasonBuffBanner: $('puzzleSeasonBuffBanner'),
        feverBanner: $('feverBanner'),
        stageName: $('puzzleStageName'),
        stageSpec: $('puzzleStageSpec'),
        remainText: $('puzzleRemainText'),
        comboText: $('puzzleComboText'),
        timerBarWrap: $('timerBarWrap'),
        timerText: $('puzzleTimerText'),
        timerBarFill: $('timerBarFill'),
        comboBarFill: $('comboBarFill'),
        hintCount: $('hintCount'),
        hintBtn: $('hintBtn'),
        shuffleCount: $('shuffleCount'),
        modeRelaxBtn: $('modeRelaxBtn'),
        modeOpenRunBtn: $('modeOpenRunBtn')
      },
      {
        onToast: showToast,
        onHudSync: syncHud,
        onTutorialFirstMatch: () => {
          if ($('puzzleTutorialCoachBar')) $('puzzleTutorialCoachBar').classList.add('hidden');
          if (!State.get().tutorialCompleted && !isEarlyLobbyLockedNow()) {
            tutorialRuntimeStep = 35;
            showToast('🎉 참 잘했어요! 남은 블록을 모두 맞추면 골드와 원두를 받아요!');
            const hb = $('hintBtn');
            if (hb) {
              hb.classList.add('tutorial-pulse-hint');
              setTimeout(() => hb.classList.remove('tutorial-pulse-hint'), 3600);
            }
          }
        },
        onGoldenBonus: (bonusGold) => {
          flyRewards(0, bonusGold);
        },
        onCapsuleBonus: () => {
          // 럭키 캡슐 획득 시 황금 스탬프(🏅)가 화면 상단으로 날아가는 연출
          const layer = $('flyLayer');
          const tok = document.createElement('div');
          tok.className = 'fly-tok';
          tok.textContent = '🏅';
          const sx = window.innerWidth / 2;
          const sy = window.innerHeight * 0.55;
          const targetRect = $('chipGold').getBoundingClientRect();
          const hasTarget = targetRect.width > 0 && targetRect.height > 0;
          const ex = hasTarget ? targetRect.left : sx;
          const ey = hasTarget ? targetRect.top : 24;
          tok.style.left = `${sx}px`;
          tok.style.top = `${sy}px`;
          layer.appendChild(tok);
          const anim = tok.animate(
            [
              { transform: 'translate(-50%,-50%) scale(0.9)', opacity: 1 },
              { transform: `translate(${(ex - sx) * 0.4}px, -90px) scale(1.5)`, opacity: 1, offset: 0.5 },
              { transform: `translate(${ex - sx}px, ${ey - sy}px) scale(0.6)`, opacity: 0.2 }
            ],
            { duration: 760, easing: 'cubic-bezier(0.22,0.85,0.36,1)', fill: 'forwards' }
          );
          anim.onfinish = () => tok.remove();
        },
        onStageReady: (board, ddaActive) => {
          renderStageSelect();
          syncHud();
          if (ddaActive) {
            showToast(`💛 연속 도전을 응원해요! 이번 판 제한 시간 +${GAME_CONFIG.ddaBonusSec}초 보너스 적용!`);
          }
          void board;
        },
        onTimeout: (stageNum, fails) => {
          const nextDda = fails >= GAME_CONFIG.ddaFailThreshold;
          $('timeoutDesc').textContent = nextDda
            ? `2회 연속 시간 초과로 다음 도전에는 제한 시간 +${GAME_CONFIG.ddaBonusSec}초 보너스가 자동 적용됩니다!`
            : '다시 도전하거나 시간 제한 없는 여유 모드로 편하게 즐겨보세요.';
          openModal('timeoutModal');
          settleOfflineBoostFallback('오픈런 시간 초과');
          void stageNum;
        },
        onClear: (res) => {
          renderStageSelect();
          syncHud();
          flyRewards(res.totalBeans, res.totalGold);
          if (Account) Account.scheduleAutoSave();
          if (Ranking && typeof Ranking.addVerifiedStageScore === 'function') {
            Ranking.addVerifiedStageScore({
              stage: res.clearedStage,
              gainedScore: res.runScore,
              playDurationSec: res.playDurationSec
            })
              .then((sr) => {
                if (sr && sr.ok) {
                  syncHud();
                } else if (sr && sr.reason === 'too_fast') {
                  showToast('⏱️ 너무 빠른 클리어(2.5초 미만)는 랭킹 점수에 반영되지 않습니다.');
                }
              })
              .catch(() => {});
          } else if (Ranking) {
            Ranking.syncMyScore({ force: false });
          }
          // 오늘(KST) 첫 클리어 → 7일 출석부 도장 활성화 (서버가 기기당 1일 1회 중복 방지)
          setTimeout(maybeClaimAttendance, 900);

          // 🧾 본점 마감 정산금 +30% 오픈런 보너스 도전 성공 시 1.3배 즉시 지급!
          const pendingPos = State.get().pendingOfflineReceipt;
          if (pendingPos && pendingPos.status === 'openrun_boost') {
            const boostRes = State.claimOfflineReceipt(Boolean(res.isOpenRun));
            if (boostRes && boostRes.ok) {
              syncOfflineBoostBadge();
              syncHud();
              setTimeout(() => {
                flyRewards(boostRes.giftBeans, boostRes.finalGold);
                if (boostRes.boosted) launchGoldenConfetti();
                showToast(
                  boostRes.boosted
                    ? `🧾 오픈런 +30% 마감 정산 대성공! 🪙 +${boostRes.finalGold.toLocaleString()}G (보너스 +${boostRes.bonusGold.toLocaleString()}G) 지급!`
                    : `🧾 기본 마감 정산금 🪙 +${boostRes.finalGold.toLocaleString()}G 안전 지급 완료!`
                );
              }, 420);
              if (Account) Account.scheduleAutoSave();
            }
          }

          // 🚚 사천성 제조 모드 케이터링 주문이 대기 중이면 1판 클리어 즉시 원두 소모 0으로 자동 납품 완료!
          Events.onPuzzleStageCleared();

          if (res.justUnlockedEndless) {
            showToast(`🎉 10단계 보상 획득! 🫘 +${res.totalBeans} · 🪙 +${res.totalGold}G`);
            setTimeout(() => openModal('endlessModal'), 360);
            return;
          }

          $('clearTitle').textContent = res.spec.isEndless
            ? `Stage ${res.clearedStage} · 무한 완료!`
            : `Stage ${res.clearedStage} 완료!`;
          const runScoreTxt = Number.isFinite(res.runScore)
            ? ` · +${res.runScore.toLocaleString()}점 획득 (누적 ${(res.newWeeklyTotal || res.runScore).toLocaleString()}점)`
            : '';
          $('clearSub').textContent = `"${res.spec.name}" · ${res.isOpenRun ? '오픈런 1.35x' : '여유 1.0x'} · 스테이지 ${res.spec.rewardMultiplier}x${runScoreTxt}`;
          $('rwBase').textContent = `🫘 +${res.baseBeans} · 🪙 +${res.baseGold}G`;
          $('rwTime').textContent = res.isOpenRun
            ? `🫘 +${res.timeBeans} · 🪙 +${res.timeGold}G`
            : '여유 모드 (시간 제한 없음)';
          $('rwCombo').textContent = `🪙 +${res.comboGold}G (최대 x${res.maxCombo})`;
          const roasterTxt = res.roasterBonusBeans > 0 ? ` (🔥로스터 +${res.roasterBonusBeans})` : '';
          const weatherTxt = res.weatherBonusBeans > 0 ? ` (❄️설경 +${res.weatherBonusBeans})` : '';
          const sigTxt = res.sigBonusBeans > 0 ? ` (🧊시그니처 +${res.sigBonusBeans})` : '';
          const masterGoldTxt = res.masterGoldBonus > 0 ? ` (🥈명장 +${res.masterGoldBonus}G)` : '';
          $('rwTotal').textContent = `🫘 +${res.totalBeans}${roasterTxt}${weatherTxt}${sigTxt} · 🪙 +${res.totalGold}G${masterGoldTxt}`;
          if (!State.get().tutorialCompleted) {
            tutorialRuntimeStep = 35;
            if ($('puzzleTutorialCoachBar')) $('puzzleTutorialCoachBar').classList.add('hidden');
            if ($('clearGoCafeBtn')) $('clearGoCafeBtn').classList.add('tutorial-pulse-cta');
          } else if ($('clearGoCafeBtn')) {
            $('clearGoCafeBtn').classList.remove('tutorial-pulse-cta');
          }
          setTimeout(() => {
            const showClearNow = () => openModal('clearModal');
            const stLock = isEarlyLobbyLockedNow();
            const stNow = State.get();
            if (stLock && res.clearedStage >= 3 && res.clearedStage <= 5 && stNow.earlyGiftClaimed !== true) {
              // Stage 3 클리어: 첫 아바타·펫 선물 (이후 Stage 5 클리어 시 전체 메뉴 오픈)
              openEarlyGiftModal(res.clearedStage >= 5 ? () => openEarlyUnlockModal(showClearNow) : showClearNow);
            } else if (stLock && res.clearedStage >= 5) {
              openEarlyUnlockModal(showClearNow);
            } else {
              showClearNow();
            }
          }, 340);
        }
      }
    );

    bindEvents();
    bindEarlyPopups();
    bindAttendanceAndCoupon();
    bindJinanEncyclopedia();
    if (Interior && Interior.init) {
      Interior.init($('interiorRoomCanvas'), {
        onEmptyPinTap: (eqId, def) => {
          AudioFX.click();
          if (interiorFloorTab === 2 && interior2FSubTab !== 'equip') {
            interior2FSubTab = 'equip';
            lastInteriorRenderKey = '';
            renderInteriorPanel();
          }
          const card = document.getElementById(`eqCard_${eqId}`);
          if (card) {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            card.classList.remove('is-highlighted');
            void card.offsetWidth;
            card.classList.add('is-highlighted');
            setTimeout(() => card.classList.remove('is-highlighted'), 1800);
          }
          showToast(`🛠️ [${def.name}] 카드로 이동했어요! 아래에서 바로 설치해 보세요!`);
        },
        onEquipTap: () => {
          AudioFX.click();
        },
        onDecorTap: (decorId) => {
          AudioFX.click();
          if (interiorFloorTab === 2 && interior2FSubTab === 'decor') {
            const card = document.getElementById(`decorCard_${decorId}`);
            if (card) {
              card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              card.classList.remove('is-highlighted');
              void card.offsetWidth;
              card.classList.add('is-highlighted');
              setTimeout(() => card.classList.remove('is-highlighted'), 1500);
            }
          }
        },
        onSurpriseBeans: (beans, variant) =>
          Events.handleSurpriseBeans(beans, variant, '루프탑 테라스 깜짝 스팟')
      });
    }
    if (Lounge && Lounge.init) {
      Lounge.init({
        onToast: showToast,
        onRequestAccountModal: () => {
          AudioFX.click();
          openAccountModal('register');
        }
      });
    }
    if (FranchiseView && FranchiseView.init) {
      FranchiseView.init($('franchiseDeckCanvas'), {
        onEmptyPinTap: (slotId, sDef) => {
          AudioFX.click();
          const card = document.getElementById(`frSlotCard_${slotId}`);
          if (card) {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            card.classList.remove('is-highlighted');
            void card.offsetWidth;
            card.classList.add('is-highlighted');
            setTimeout(() => card.classList.remove('is-highlighted'), 1800);
          }
          showToast(`🛠️ [${sDef.name}] 카드로 이동했어요! 아래에서 바로 설치해 보세요!`);
        },
        onSlotTap: (slotId) => {
          AudioFX.click();
          const card = document.getElementById(`frSlotCard_${slotId}`);
          if (card) {
            card.classList.remove('is-highlighted');
            void card.offsetWidth;
            card.classList.add('is-highlighted');
            setTimeout(() => card.classList.remove('is-highlighted'), 1200);
          }
        }
      });
    }
    if (SeasonTheme && SeasonTheme.init) {
      SeasonTheme.init($('season-particle-canvas'));
      SeasonTheme.onChange(() => {
        syncSeasonUI();
      });
      syncSeasonUI();
    }
    registerPwaServiceWorker();
    if (window.CBSvgAssets && window.CBSvgAssets.hydrateIcons) {
      window.CBSvgAssets.hydrateIcons(document);
    }
    initMobilePullToRefreshGuard();
    initMobileBackButtonGuard();
    handleQrCheckinParam();
    handleCouponQrParam();
    initRegionSelectOptions();
    renderStageSelect();
    syncHud();
    syncDecorateBanner();
    syncAccountUI();
    // 최초 로드 직후 주간 픽업/랭킹 KST 카운트다운 즉시 렌더링 (0일 00:00:00 초기 노출 제거)
    syncGachaCountdown();
    syncRankingCountdownNow();
    syncMonthlyBannerDday();

    // 오프라인 -> 온라인 복구 시 조용히 클라우드 계정·랭킹·날씨 재동기화
    window.addEventListener('online', () => {
      maybeClaimAttendance();
      if (Account && Account.isLoggedIn()) {
        Account.autoRestoreSession().then(() => {
          syncAccountUI();
          Ranking.syncMyScore({ force: false });
        });
      }
      refreshTitleLiveStatus();
    });

    // 최초 실행 시 오프닝 타이틀(로비)에서 안전 대기 (인게임·퍼즐 타이머 일시정지)
    Cafe.setLobbyPaused(true);
    Puzzle.setPaused(true);
    syncCanvasPowerState();
    refreshTitleLiveStatus();
    setTimeout(maybeShowMonthlyWinner, 1200);

    if (Account) {
      Account.onChange(syncAccountUI);
      Account.autoRestoreSession().then((res) => {
        syncAccountUI();
        if (res && res.ok && res.hydratedFromCloud) {
          hydrateGameAfterCloudLoad();
        }
        refreshTitleLiveStatus();
      });
    }

    // 커피부릉 쿨타임 · 프랜차이즈 로열티 금고 · 주간 가챠/랭킹 KST 카운트다운 1초마다 갱신
    // 탭 이탈/복귀 및 창 닫힘(visibilitychange / pagehide / beforeunload) 시
    // 1) 예약된 쓰로틀 저장 즉시 플러시 + 마지막 활동 시각 기록 + 클라우드 즉시 전송(keepalive)
    // 2) 비활성 시 모든 배경 캔버스 rAF 루프 일시정지 후 복귀 시 활성 탭 1개만 즉시 재개!
    const recordLeaveTimestamp = () => {
      if (State.flushSave) State.flushSave();
      if (!inTitleScreen && State.touchLastActiveAt) {
        State.touchLastActiveAt(Date.now(), true);
      }
      if (!inTitleScreen && Account && Account.isLoggedIn && Account.isLoggedIn() && Account.syncSaveBeacon) {
        Account.syncSaveBeacon();
      }
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        recordLeaveTimestamp();
        if (AudioFX && AudioFX.pauseBgmForVisibility) AudioFX.pauseBgmForVisibility();
        syncCanvasPowerState();
      } else {
        if (AudioFX && AudioFX.resumeBgmFromVisibility) AudioFX.resumeBgmFromVisibility();
        if (Account && Account.isLoggedIn && Account.isLoggedIn()) {
          Account.autoRestoreSession().then((res) => {
            syncAccountUI();
            if (res && res.ok && res.hydratedFromCloud) {
              hydrateGameAfterCloudLoad();
              showToast('☁️ 다른 기기에서 진행한 최신 카페 데이터를 불러왔어요!');
            }
          });
        }
        if (!inTitleScreen) {
          checkAndShowOfflineReceipt();
        }
        syncCanvasPowerState();
      }
    });
    window.addEventListener('pagehide', recordLeaveTimestamp);
    window.addEventListener('beforeunload', recordLeaveTimestamp);

    let lastTrackedWeekKey = getWeeklyPickupInfo().weekKey;
    let activeTouchTick = 0;
    let monthlyBannerTick = 0;
    setInterval(() => {
      // 사천성 퍼즐 플레이 중이나 모달을 열어둔 상태에서도 백그라운드 매장 영업(재고 소진 + 2배 매출) 지속
      if (!inTitleScreen && !document.hidden && Cafe.tickBackgroundPassive) {
        Cafe.tickBackgroundPassive(1000);
      }
      monthlyBannerTick += 1;
      if (monthlyBannerTick >= 60) {
        monthlyBannerTick = 0;
        syncMonthlyBannerDday();
      }
      const vSt = State.getRoyaltyVaultStatus ? State.getRoyaltyVaultStatus(Date.now()) : null;
      if (!vSt) State.tickRoyaltyVault(Date.now());
      if (vSt && $('franchiseVaultFullDot')) {
        $('franchiseVaultFullDot').classList.toggle('hidden', !vSt.isFull);
      }
      Events.syncTruckBar();
      Events.syncRoastMiniUI();
      if (!inTitleScreen && !document.hidden && State.touchLastActiveAt) {
        activeTouchTick += 1;
        if (activeTouchTick >= 30) {
          activeTouchTick = 0;
          State.touchLastActiveAt(Date.now(), false);
        }
      }
      if (!inTitleScreen) Events.tickUrgentOrder(activeTab === 'cafe');
      if (cafeSpaceTab === 'franchise' && activeTab === 'cafe' && !inTitleScreen) {
        syncFranchiseVaultLive();
      }
      const curPickup = getWeeklyPickupInfo();
      const weekRolledOver = curPickup.weekKey !== lastTrackedWeekKey;
      if (weekRolledOver) {
        lastTrackedWeekKey = curPickup.weekKey;
      }
      const gm = $('gachaModal');
      if (gm && !gm.classList.contains('hidden')) {
        if (weekRolledOver) renderGachaModal();
        else syncGachaCountdown();
      } else if (weekRolledOver) {
        syncGachaCountdown();
      }
      const rm = $('rankingModal');
      if (rm && !rm.classList.contains('hidden')) {
        const el = $('rankingCountdownText');
        if (el) el.textContent = curPickup.countdownText;
      }
    }, 1000);
  }

  // ==================== 스마트폰 당겨서 새로고침(Pull-to-Refresh) 차단 ====================
  // CSS overscroll-behavior-y: none으로 네이티브 당겨서 새로고침만 차단하고,
  // 일반 위·아래 스크롤(하단 메뉴 슬라이드)은 100% 부드럽게 유지합니다.
  function initMobilePullToRefreshGuard() {
    // JS touchmove.preventDefault()는 scrollY===0에서 아래 메뉴로 슬라이드할 때
    // 미세한 첫 터치 흔들림으로 스크롤 전체를 잠글 수 있어 CSS overscroll-behavior-y: none에만 위임합니다.
  }

  // ==================== 스마트폰 하드웨어/제스처 뒤로가기 방어 & 귀여운 종료 확인 ====================
  function initMobileBackButtonGuard() {
    if (!window.history || typeof window.history.pushState !== 'function') return;

    let backGuardArmed = false;
    let allowRealExit = false;

    const armBackGuard = () => {
      if (allowRealExit || backGuardArmed) return;
      try {
        window.history.pushState({ cbBackGuard: true, ts: Date.now() }, '', window.location.href);
        backGuardArmed = true;
      } catch {
        // ignore
      }
    };

    // 초기 진입 시 1차 가드 적재 + 크롬 안드로이드 사용자 제스처(User Activation) 이후 보장
    armBackGuard();
    const ensureGuardOnGesture = () => {
      if (!allowRealExit && !backGuardArmed) {
        armBackGuard();
      }
    };
    window.addEventListener('pointerdown', ensureGuardOnGesture, { passive: true });
    window.addEventListener('touchstart', ensureGuardOnGesture, { passive: true });

    const DISMISSIBLE_MODALS = [
      'monthlyNoticeModal',
      'monthlyWinnerModal',
      'gameGuideModal',
      'cafeInfoModal',
      'roastMiniModal',
      'loungeChatModal',
      'truckLogisticsModal',
      'accountModal',
      'shareQrModal',
      'iosInstallModal',
      'photoCardModal',
      'coffeeKingCelebrationModal',
      'hallOfFameModal',
      'urgentOrderModal',
      'regularsModal',
      'rankingModal',
      'gachaModal',
      'furnitureModal',
      'beanMarketModal',
      'menuModal',
      'buildModal',
      'expandModal',
      'questModal',
      'dailyMissionModal',
      'settingsModal'
    ];

    window.addEventListener('popstate', () => {
      if (allowRealExit) return;

      // 다음 뒤로가기도 계속 잡을 수 있도록 즉시 가드 재장전
      backGuardArmed = false;
      armBackGuard();

      // 1) 이미 2차 확인 모달이 열려 있으면 [취소]로 부드럽게 닫기
      if (activeConfirmState) {
        AudioFX.click();
        closeConfirmModal(true);
        return;
      }

      // 2) 이웃 카페 미리보기 모달 / 영수증 시뮬레이션 미리보기 모달 닫기
      const nvModal = $('neighborVisitModal');
      if (nvModal && !nvModal.classList.contains('hidden')) {
        AudioFX.click();
        closeNeighborVisitModal(false);
        return;
      }
      const offModal = $('offlineReceiptModal');
      if (offModal && !offModal.classList.contains('hidden') && activeOfflineReceiptPreview) {
        AudioFX.click();
        activeOfflineReceiptPreview = null;
        closeModal('offlineReceiptModal');
        return;
      }

      // 3) 열려 있는 일반 모달이 있으면 최상단 모달부터 닫기
      for (let i = 0; i < DISMISSIBLE_MODALS.length; i++) {
        const mid = DISMISSIBLE_MODALS[i];
        const mEl = $(mid);
        if (mEl && !mEl.classList.contains('hidden')) {
          AudioFX.click();
          closeModal(mid);
          return;
        }
      }

      // 4) 말풍선/팝오버 닫기
      const heartTip = $('cafeHeartsTooltip');
      if (heartTip && !heartTip.classList.contains('hidden')) {
        heartTip.classList.add('hidden');
        return;
      }
      const intPop = $('interiorBuffPopover');
      if (intPop && !intPop.classList.contains('hidden')) {
        intPop.classList.add('hidden');
        return;
      }

      // 5) 가구 꾸미기(배치) 모드 중이면 모드 종료
      if (Cafe && Cafe.decorateMode) {
        AudioFX.click();
        Cafe.setDecorateMode(false);
        syncDecorateBanner();
        showToast('🪑 가구 꾸미기 모드를 마쳤어요!');
        return;
      }

      // 6) 사천성 퍼즐 진행 중이면 타이머 일시정지 후 매장으로 나가기 확인
      if (isPuzzleInProgress()) {
        AudioFX.click();
        openConfirmModal({
          icon: '🧩☕',
          title: '퍼즐을 멈추고 매장으로 갈까요?',
          message: '진행 중인 사천성 판이 잠시 중단돼요!\n계속 플레이하시려면 [취소]를 눌러주세요.',
          cancelText: '취소 (계속하기)',
          okText: '매장으로 가기',
          pausePuzzle: true,
          danger: true,
          onConfirm: () => {
            AudioFX.click();
            settleOfflineBoostFallback('매장으로 이동');
            switchTab('cafe');
          }
        });
        return;
      }

      // 7) 본점 매장 또는 타이틀 화면에서 뒤로가기 -> 귀여운 2차 종료 확인 팝업!
      AudioFX.click();
      openConfirmModal({
        icon: '☕💛',
        title: '잠깐! 커피브루를 닫으실 건가요?',
        message: '바리스타 부부와 진안 단골 손님들이 기다리고 있어요!\n지금까지 진행한 매장을 저장하고 종료할까요?',
        cancelText: '취소 (더 놀기)',
        okText: '종료하기',
        danger: true,
        onCancel: () => {
          AudioFX.click();
          showToast('☕ 돌아오신 걸 환영해요! 오늘도 향긋한 하루 보내세요!');
        },
        onConfirm: () => {
          try {
            if (State && State.touchLastActiveAt) State.touchLastActiveAt(Date.now(), true);
            else if (State && State.save) State.save();
            if (Account && Account.isLoggedIn()) Account.syncSave({ force: true });
          } catch {
            // ignore
          }
          allowRealExit = true;
          setTimeout(() => {
            try {
              if (window.history.length > 2) {
                window.history.go(-2);
              } else {
                window.history.back();
              }
            } catch {
              // ignore
            }
            setTimeout(() => {
              try {
                window.close();
              } catch {
                // ignore
              }
              // 브라우저 정책상 탭 직접 닫기가 막힌 경우 친절히 저장 완료 안내
              allowRealExit = false;
              armBackGuard();
              showToast('💾 안전하게 저장 완료! 이제 홈 버튼이나 뒤로가기로 앱을 닫으셔도 돼요 ☕');
            }, 260);
          }, 80);
        }
      });
    });
  }

  init();
})();
