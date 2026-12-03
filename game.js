// ============================================================================
// 커피브루 키우기 × 진안군 사천성 — 메인 게임 컨트롤러
// ============================================================================

(function () {
  'use strict';

  const {
    GAME_CONFIG,
    TILE_MAP,
    CAFE_ITEMS,
    ITEM_MAP,
    CAFE_LEVELS,
    getStageSpec
  } = window.CoffeeBrewData;

  const {
    createBoard,
    findPath,
    findAnyValidPair,
    shuffleRemaining
  } = window.SichuanEngine;

  const {
    SEAT_POSITIONS,
    GUEST_LOOKS,
    renderCafeBackdrop,
    renderGuestNode
  } = window.CafeScene;

  // ==================== 1. Web Audio API 경쾌한 카페 효과음 ====================
  const Sound = {
    ctx: null,
    enabled: true,
    ensure() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },
    tone(freq, dur, type = 'sine', vol = 0.08, delay = 0) {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    },
    select() {
      this.tone(440, 0.06, 'triangle', 0.07);
    },
    match(comboCount) {
      // 콤보가 이어질수록 경쾌하게 음정 상승
      const base = 523.25 * Math.pow(1.065, Math.min(comboCount - 1, 10));
      this.tone(base, 0.12, 'sine', 0.09, 0);
      this.tone(base * 1.25, 0.17, 'triangle', 0.08, 0.05);
    },
    wrong() {
      this.tone(215, 0.11, 'sawtooth', 0.035, 0);
      this.tone(175, 0.13, 'sawtooth', 0.03, 0.055);
    },
    coin() {
      this.tone(987.77, 0.08, 'sine', 0.06, 0);
      this.tone(1318.5, 0.14, 'sine', 0.06, 0.055);
    },
    upgrade() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this.tone(f, 0.22, 'triangle', 0.085, i * 0.07);
      });
    },
    clear() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        this.tone(f, 0.26, 'triangle', 0.09, i * 0.085);
      });
    }
  };

  // ==================== 2. 상태 관리 & localStorage 자동 저장 ====================
  function createDefaultState() {
    const owned = {};
    CAFE_ITEMS.forEach((item) => {
      owned[item.id] = item.defaultLevel || 0;
    });
    return {
      beans: GAME_CONFIG.startingBeans,
      gold: GAME_CONFIG.startingGold,
      stage: 1,
      highestUnlockedStage: 1,
      clearedStages: 0,
      puzzleMode: 'timeAttack', // 'timeAttack' | 'relax'
      endlessUnlocked: false,
      soundEnabled: true,
      owned,
      lastSavedAt: Date.now()
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(GAME_CONFIG.storageKey);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      const def = createDefaultState();
      const merged = {
        ...def,
        ...parsed,
        owned: { ...def.owned, ...(parsed.owned || {}) }
      };
      if (!merged.highestUnlockedStage || merged.highestUnlockedStage < merged.stage) {
        merged.highestUnlockedStage = merged.stage;
      }
      if (merged.highestUnlockedStage > GAME_CONFIG.basicStageCount) {
        merged.endlessUnlocked = true;
      }
      CAFE_ITEMS.forEach((item) => {
        if (typeof merged.owned[item.id] !== 'number') {
          merged.owned[item.id] = item.defaultLevel || 0;
        }
      });
      return merged;
    } catch {
      return createDefaultState();
    }
  }

  function saveState() {
    state.lastSavedAt = Date.now();
    try {
      localStorage.setItem(GAME_CONFIG.storageKey, JSON.stringify(state));
    } catch {
      // storage quota ignore
    }
  }

  let state = loadState();
  Sound.enabled = state.soundEnabled !== false;

  // 런타임 UI/게임 상태
  let activeTab = 'cafe';
  let activeShopCategory = 'facility'; // 'facility' | 'prop'
  let activeGuests = [];
  let guestUidSeq = 1;

  // 사천성 퍼즐 런타임
  let boardState = null;
  let selectedCell = null;
  let isAnimatingMatch = false;
  let stageHintsLeft = GAME_CONFIG.initialHints;
  let stageShufflesLeft = GAME_CONFIG.initialShuffles;
  let timeRemainingSec = 120;
  let comboCount = 0;
  let maxCombo = 1;
  let comboExpiresAt = 0;
  let puzzlePaused = false;
  let tileW = 54;
  let tileH = 58;
  let tileGap = 5;

  // ==================== 3. DOM 참조 ====================
  const $ = (id) => document.getElementById(id);
  const el = {
    cafeLevelLabel: $('cafeLevelLabel'),
    hudStagePill: $('hudStagePill'),
    hudStageBadge: $('hudStageBadge'),
    hudMultBadge: $('hudMultBadge'),
    soundToggleBtn: $('soundToggleBtn'),
    hudBeansChip: $('hudBeansChip'),
    hudGoldChip: $('hudGoldChip'),
    hudScoreChip: $('hudScoreChip'),
    hudBeansVal: $('hudBeansVal'),
    hudGoldVal: $('hudGoldVal'),
    hudScoreVal: $('hudScoreVal'),
    hudLevelShort: $('hudLevelShort'),

    viewCafe: $('viewCafe'),
    viewPuzzle: $('viewPuzzle'),

    idleRateText: $('idleRateText'),
    maxGuestsText: $('maxGuestsText'),
    tipChanceText: $('tipChanceText'),
    cafeBackdropLayer: $('cafeBackdropLayer'),
    guestActorsLayer: $('guestActorsLayer'),
    cafeFloatLayer: $('cafeFloatLayer'),
    nextLevelHint: $('nextLevelHint'),
    levelProgressVal: $('levelProgressVal'),
    levelProgressFill: $('levelProgressFill'),
    goPuzzleCtaBtn: $('goPuzzleCtaBtn'),
    goPuzzleCtaSub: $('goPuzzleCtaSub'),

    shopTabFacility: $('shopTabFacility'),
    shopTabProp: $('shopTabProp'),
    unlockedMenuSummary: $('unlockedMenuSummary'),
    cafeItemList: $('cafeItemList'),

    modeTimeAttackBtn: $('modeTimeAttackBtn'),
    modeRelaxBtn: $('modeRelaxBtn'),
    stageSelect: $('stageSelect'),
    puzzleStageBadge: $('puzzleStageBadge'),
    puzzleStageName: $('puzzleStageName'),
    puzzleSpecLine: $('puzzleSpecLine'),
    timerKpiBox: $('timerKpiBox'),
    timerKpiLabel: $('timerKpiLabel'),
    puzzleTimerVal: $('puzzleTimerVal'),
    puzzleRemainVal: $('puzzleRemainVal'),
    puzzleComboVal: $('puzzleComboVal'),
    comboMeterFill: $('comboMeterFill'),
    boardViewport: $('boardViewport'),
    boardStageInner: $('boardStageInner'),
    tileGrid: $('tileGrid'),
    pathOverlay: $('pathOverlay'),
    hintBtn: $('hintBtn'),
    shuffleBtn: $('shuffleBtn'),
    restartBtn: $('restartBtn'),
    hintCountText: $('hintCountText'),
    shuffleCountText: $('shuffleCountText'),

    navCafeBtn: $('navCafeBtn'),
    navPuzzleBtn: $('navPuzzleBtn'),
    navUpgradeDot: $('navUpgradeDot'),
    navStageTag: $('navStageTag'),

    clearModal: $('clearModal'),
    clearTitle: $('clearTitle'),
    clearSub: $('clearSub'),
    rwBaseText: $('rwBaseText'),
    rwTimeText: $('rwTimeText'),
    rwComboText: $('rwComboText'),
    rwTotalText: $('rwTotalText'),
    clearUpgradeAlert: $('clearUpgradeAlert'),
    modalGoCafeBtn: $('modalGoCafeBtn'),
    modalNextStageBtn: $('modalNextStageBtn'),

    timeoutModal: $('timeoutModal'),
    extendTimeBtn: $('extendTimeBtn'),
    switchRelaxFromTimeoutBtn: $('switchRelaxFromTimeoutBtn'),
    retryStageBtn: $('retryStageBtn'),

    endlessUnlockModal: $('endlessUnlockModal'),
    startEndlessBtn: $('startEndlessBtn'),
    endlessGoCafeBtn: $('endlessGoCafeBtn'),

    flyingRewardLayer: $('flyingRewardLayer'),
    toastContainer: $('toastContainer')
  };

  // ==================== 4. 파생 카페 지표 계산 ====================
  function getCafeMetrics() {
    const barLv = Math.max(1, state.owned.coffee_bar || 1);
    const brunchLv = state.owned.brunch_showcase || 0;
    const seatLv = Math.max(1, state.owned.seating_set || 1);

    const barStat = ITEM_MAP.coffee_bar.levels[barLv - 1];
    const brunchStat = brunchLv > 0 ? ITEM_MAP.brunch_showcase.levels[brunchLv - 1] : null;
    const seatStat = ITEM_MAP.seating_set.levels[seatLv - 1];

    let interiorScore = barStat.score + seatStat.score + (brunchStat ? brunchStat.score : 0);
    let tipChance = GAME_CONFIG.baseTipChance;

    CAFE_ITEMS.filter((i) => i.category === 'prop').forEach((prop) => {
      if ((state.owned[prop.id] || 0) > 0) {
        interiorScore += prop.score;
        tipChance += prop.tipChanceBonus;
      }
    });

    const idlePerMin = barStat.idlePerMin + seatStat.idlePerMin + (brunchStat ? brunchStat.idlePerMin : 0);
    const maxGuests = seatStat.maxGuests;
    const coffeePrice = barStat.coffeePrice;
    const brunchBonus = brunchStat ? brunchStat.brunchBonus : 0;

    // 해금된 판매 메뉴 목록
    const menus = [
      { id: 'americano', name: '아메리카노', icon: '☕', isBrunch: false },
      { id: 'latte', name: '카페라떼', icon: '🥛', isBrunch: false }
    ];
    if (brunchLv >= 1) menus.push({ id: 'croissant', name: '크루아상', icon: '🥐', isBrunch: true });
    if (brunchLv >= 2) menus.push({ id: 'sandwich', name: '샌드위치', icon: '🥪', isBrunch: true });
    if (brunchLv >= 3) menus.push({ id: 'salad', name: '샐러드', icon: '🥗', isBrunch: true });

    // 카페 레벨 판정
    let curLevel = CAFE_LEVELS[0];
    let nextLevel = null;
    for (let i = 0; i < CAFE_LEVELS.length; i++) {
      if (interiorScore >= CAFE_LEVELS[i].minScore) {
        curLevel = CAFE_LEVELS[i];
        nextLevel = CAFE_LEVELS[i + 1] || null;
      }
    }

    return {
      barLv,
      brunchLv,
      seatLv,
      coffeePrice,
      brunchBonus,
      maxGuests,
      idlePerMin,
      tipChance: Math.min(0.85, tipChance),
      interiorScore,
      menus,
      curLevel,
      nextLevel
    };
  }

  function getItemNextCost(item) {
    const curLv = state.owned[item.id] || 0;
    if (curLv >= item.maxLevel) return null;
    if (item.category === 'prop') {
      return { gold: item.goldCost, beans: item.beanCost };
    }
    const nextTier = item.levels[curLv];
    return { gold: nextTier.gold, beans: nextTier.beans };
  }

  function hasAnyAffordableItem() {
    return CAFE_ITEMS.some((item) => {
      const cost = getItemNextCost(item);
      return cost && state.gold >= cost.gold && state.beans >= cost.beans;
    });
  }

  // ==================== 5. HUD & 토스트 & 날아가는 재화 ====================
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

  function pulseHudChip(chipEl) {
    chipEl.classList.remove('pop');
    void chipEl.offsetWidth;
    chipEl.classList.add('pop');
    setTimeout(() => chipEl.classList.remove('pop'), 220);
  }

  function formatStageBadge(stageNum) {
    const spec = getStageSpec(stageNum);
    return spec.isEndless ? `Stage ${stageNum} · 무한` : `Stage ${stageNum}`;
  }

  function formatMultiplier(mult) {
    return `${Number(mult.toFixed(2))}x`;
  }

  function renderStageSelectOptions() {
    const maxStage = Math.max(1, state.highestUnlockedStage || state.stage);
    const options = [];
    for (let s = 1; s <= maxStage; s++) {
      const sp = getStageSpec(s);
      const label = sp.isEndless
        ? `Stage ${s} · 무한 (${sp.cols}×${sp.rows}, ${formatMultiplier(sp.rewardMultiplier)})`
        : `Stage ${s} (${sp.cols}×${sp.rows} · ${sp.tileTypes}종 · ${formatMultiplier(sp.rewardMultiplier)})`;
      options.push(`<option value="${s}" ${s === state.stage ? 'selected' : ''}>${label}</option>`);
    }
    el.stageSelect.innerHTML = options.join('');
  }

  function updateHud() {
    const m = getCafeMetrics();
    const activeStage = boardState ? boardState.stageNum : state.stage;
    const spec = getStageSpec(activeStage);

    el.cafeLevelLabel.textContent = `${m.curLevel.title} · 진안군`;
    el.hudStageBadge.textContent = formatStageBadge(activeStage);
    el.hudMultBadge.textContent = formatMultiplier(spec.rewardMultiplier);
    el.hudStagePill.classList.toggle('is-endless', spec.isEndless);

    el.hudBeansVal.textContent = Math.floor(state.beans).toLocaleString();
    el.hudGoldVal.textContent = Math.floor(state.gold).toLocaleString();
    el.hudScoreVal.textContent = m.interiorScore;
    el.hudLevelShort.textContent = `Lv.${m.curLevel.level}`;
    el.soundToggleBtn.textContent = Sound.enabled ? '🔊' : '🔇';

    el.navStageTag.textContent = spec.isEndless ? `${activeStage}·무한` : `${activeStage}단계`;
    el.navUpgradeDot.classList.toggle('hidden', !hasAnyAffordableItem());
    el.goPuzzleCtaSub.textContent = `${formatStageBadge(activeStage)} · 보상 ${formatMultiplier(spec.rewardMultiplier)} · ${spec.cols}×${spec.rows} (${spec.tileTypes}종)`;

    // 매장 메타 바
    el.idleRateText.textContent = `+${m.idlePerMin} 🪙`;
    el.maxGuestsText.textContent = `${m.maxGuests}명`;
    el.tipChanceText.textContent = `${Math.round(m.tipChance * 100)}%`;
    el.unlockedMenuSummary.textContent = `판매 메뉴: ${m.menus.map((x) => x.name).join(' · ')}`;

    if (m.nextLevel) {
      const span = m.nextLevel.minScore - m.curLevel.minScore;
      const pct = Math.max(0, Math.min(100, Math.round(((m.interiorScore - m.curLevel.minScore) / span) * 100)));
      el.nextLevelHint.textContent = `다음 등급: ${m.nextLevel.title}`;
      el.levelProgressVal.textContent = `${m.interiorScore} / ${m.nextLevel.minScore} ✨`;
      el.levelProgressFill.style.width = `${pct}%`;
    } else {
      el.nextLevelHint.textContent = `최고 등급 달성: ${m.curLevel.title} 🎉`;
      el.levelProgressVal.textContent = `${m.interiorScore} ✨ MAX`;
      el.levelProgressFill.style.width = '100%';
    }
  }

  function spawnCafeFloat(text, xPct, yPct, isTip = false) {
    const node = document.createElement('div');
    node.className = `cafe-float-pop ${isTip ? 'tip-pop' : ''}`;
    node.textContent = text;
    node.style.left = `${xPct}%`;
    node.style.top = `${yPct}%`;
    el.cafeFloatLayer.appendChild(node);
    setTimeout(() => node.remove(), 1400);
  }

  /**
   * 퍼즐 클리어 시 원두/골드 아이콘이 상단 HUD로 날아가는 연출
   */
  function launchFlyingRewards(beansCount, goldCount) {
    const startX = window.innerWidth / 2;
    const startY = window.innerHeight * 0.52;

    const flyToTarget = (emoji, targetEl, count, delayOffset) => {
      const rect = targetEl.getBoundingClientRect();
      const endX = rect.left + rect.width / 2;
      const endY = rect.top + rect.height / 2;

      for (let i = 0; i < count; i++) {
        const tok = document.createElement('div');
        tok.className = 'fly-token';
        tok.textContent = emoji;
        const jitterX = (Math.random() - 0.5) * 90;
        const jitterY = (Math.random() - 0.5) * 60;
        tok.style.left = `${startX + jitterX}px`;
        tok.style.top = `${startY + jitterY}px`;
        el.flyingRewardLayer.appendChild(tok);

        const anim = tok.animate(
          [
            { transform: 'translate(-50%, -50%) scale(0.7)', opacity: 0.9 },
            { transform: `translate(${(endX - startX) * 0.45}px, ${(endY - startY) * 0.35 - 40}px) scale(1.25)`, opacity: 1, offset: 0.45 },
            { transform: `translate(${endX - (startX + jitterX)}px, ${endY - (startY + jitterY)}px) scale(0.55)`, opacity: 0.2 }
          ],
          {
            duration: 720 + i * 55,
            delay: delayOffset + i * 45,
            easing: 'cubic-bezier(0.22, 0.85, 0.36, 1)',
            fill: 'forwards'
          }
        );

        anim.onfinish = () => {
          tok.remove();
          if (i === count - 1) pulseHudChip(targetEl);
        };
      }
    };

    if (beansCount > 0) flyToTarget('🫘', el.hudBeansChip, 6, 0);
    if (goldCount > 0) flyToTarget('🪙', el.hudGoldChip, 7, 120);
  }

  // ==================== 6. 하단 2개 메인 탭 전환 ====================
  function switchTab(tab) {
    activeTab = tab;
    const isCafe = tab === 'cafe';
    el.viewCafe.classList.toggle('active', isCafe);
    el.viewPuzzle.classList.toggle('active', !isCafe);
    el.navCafeBtn.classList.toggle('active', isCafe);
    el.navPuzzleBtn.classList.toggle('active', !isCafe);
    el.navCafeBtn.setAttribute('aria-selected', String(isCafe));
    el.navPuzzleBtn.setAttribute('aria-selected', String(!isCafe));

    if (isCafe) {
      puzzlePaused = true;
      renderCafeAll();
    } else {
      puzzlePaused = false;
      if (!boardState) {
        startPuzzleStage(state.stage);
      } else {
        fitPuzzleBoardSize();
      }
    }
  }

  // ==================== 7. 커피브루 매장 타이쿤 화면 & 상점 ====================
  function renderCafeAll() {
    el.cafeBackdropLayer.innerHTML = renderCafeBackdrop(state.owned);
    renderGuestActors();
    renderShopList();
    updateHud();
  }

  function renderGuestActors() {
    el.guestActorsLayer.innerHTML = activeGuests.map(renderGuestNode).join('');
  }

  function renderShopList() {
    const items = CAFE_ITEMS.filter((it) => it.category === activeShopCategory);
    el.cafeItemList.innerHTML = items
      .map((item) => {
        const curLv = state.owned[item.id] || 0;
        const isMax = curLv >= item.maxLevel;
        const cost = getItemNextCost(item);
        const canAfford = cost && state.gold >= cost.gold && state.beans >= cost.beans;

        let stageLabel = '';
        let effectLine = '';

        if (item.category === 'facility') {
          if (curLv === 0) {
            stageLabel = '미해금 · 지금 열 수 있어요';
            const nextTier = item.levels[0];
            effectLine = `해금 효과: 브런치 추가 수익 +${nextTier.brunchBonus}🪙 · 분당 +${nextTier.idlePerMin}🪙 · 인테리어 +${nextTier.score}✨`;
          } else {
            const curTier = item.levels[curLv - 1];
            stageLabel = curTier.label;
            if (isMax) {
              effectLine = `최고 단계 완성! (인테리어 ${curTier.score}✨)`;
            } else {
              const nextTier = item.levels[curLv];
              if (item.id === 'coffee_bar') {
                effectLine = `다음 강화: 잔당 ${curTier.coffeePrice}→${nextTier.coffeePrice}🪙 · 분당 +${nextTier.idlePerMin - curTier.idlePerMin}🪙`;
              } else if (item.id === 'brunch_showcase') {
                effectLine = `다음 강화: 브런치 +${curTier.brunchBonus}→+${nextTier.brunchBonus}🪙 · 분당 +${nextTier.idlePerMin - curTier.idlePerMin}🪙`;
              } else {
                effectLine = `다음 강화: 최대 손님 ${curTier.maxGuests}→${nextTier.maxGuests}명 · 인테리어 +${nextTier.score - curTier.score}✨`;
              }
            }
          }
        } else {
          stageLabel = isMax ? '매장 배치 완료 ✨' : '구매 즉시 매장 화면에 배치';
          effectLine = `효과: 팁 확률 +${Math.round(item.tipChanceBonus * 100)}% · 인테리어 점수 +${item.score}✨`;
        }

        const btnText = isMax
          ? item.category === 'prop'
            ? '✅ 매장에 배치 완료'
            : '✨ 최고 레벨 달성'
          : `${curLv === 0 ? '구매 및 배치' : `Lv.${curLv + 1} 강화`} (🪙 ${cost.gold} + 🫘 ${cost.beans})`;

        return `
          <article class="shop-item-card ${isMax ? 'owned-max' : ''}">
            <div class="item-head">
              <div class="item-title-wrap">
                <div class="item-icon-box">${item.icon}</div>
                <div>
                  <div class="item-name">${item.name}</div>
                  <div class="item-stage-lbl">${stageLabel}</div>
                </div>
              </div>
              <span class="item-lv-pill ${isMax ? 'done' : ''}">
                ${item.category === 'prop' ? (isMax ? '보유 중' : '소품') : `Lv.${curLv}/${item.maxLevel}`}
              </span>
            </div>
            <p class="item-desc">${item.desc}</p>
            <div class="item-effect-line">${effectLine}</div>
            <button
              class="item-buy-btn ${isMax ? 'completed' : ''}"
              data-buy-item="${item.id}"
              ${isMax || !canAfford ? 'disabled' : ''}
            >${btnText}</button>
          </article>`;
      })
      .join('');

    el.cafeItemList.querySelectorAll('[data-buy-item]').forEach((btn) => {
      btn.addEventListener('click', () => buyOrUpgradeItem(btn.getAttribute('data-buy-item')));
    });
  }

  function buyOrUpgradeItem(itemId) {
    const item = ITEM_MAP[itemId];
    if (!item) return;
    const cost = getItemNextCost(item);
    if (!cost) return;

    if (state.gold < cost.gold || state.beans < cost.beans) {
      showToast('골드 또는 원두가 부족해요! 사천성 퍼즐로 원두를 모아보세요.');
      return;
    }

    const prevLevel = getCafeMetrics().curLevel.level;
    state.gold -= cost.gold;
    state.beans -= cost.beans;
    state.owned[itemId] = (state.owned[itemId] || 0) + 1;

    const afterMetrics = getCafeMetrics();
    Sound.upgrade();
    saveState();
    renderCafeAll();
    pulseHudChip(el.hudScoreChip);

    spawnCafeFloat(`✨ ${item.name} UP!`, 50, 44, true);
    if (afterMetrics.curLevel.level > prevLevel) {
      showToast(`🎉 축하합니다! [${afterMetrics.curLevel.title}]로 승급했어요!`);
    } else {
      showToast(`${item.icon} ${item.name} 업그레이드 완료!`);
    }
  }

  // ---------- 실시간 손님 방문 & 자동 서빙 타이쿤 루프 ----------
  function trySpawnGuest() {
    const m = getCafeMetrics();
    if (activeGuests.length >= m.maxGuests) return;

    const occupiedSeats = new Set(activeGuests.map((g) => g.seatId));
    const availableSeats = SEAT_POSITIONS.filter(
      (s) => s.minLevel <= m.seatLv && !occupiedSeats.has(s.id)
    );
    if (availableSeats.length === 0) return;

    const pickedSeat = availableSeats[Math.floor(Math.random() * availableSeats.length)];
    const menu = m.menus[Math.floor(Math.random() * m.menus.length)];

    activeGuests.push({
      uid: guestUidSeq++,
      seatId: pickedSeat.id,
      lookIdx: Math.floor(Math.random() * GUEST_LOOKS.length),
      orderName: menu.name,
      orderIcon: menu.icon,
      isBrunch: menu.isBrunch,
      happyText: menu.isBrunch ? '꿀맛 브런치!' : '향긋해요!',
      status: 'ordering',
      progress: 0,
      createdAt: Date.now(),
      servedAt: 0
    });

    if (activeTab === 'cafe') {
      renderGuestActors();
    }
  }

  function tickCafeSimulation() {
    const now = Date.now();
    const m = getCafeMetrics();
    let changed = false;

    for (let i = activeGuests.length - 1; i >= 0; i--) {
      const g = activeGuests[i];
      if (g.status === 'ordering') {
        const elapsed = now - g.createdAt;
        g.progress = Math.min(1, elapsed / GAME_CONFIG.guestServeDurationMs);
        changed = true;

        if (g.progress >= 1) {
          g.status = 'served';
          g.servedAt = now;

          // 자동 서빙 완료 -> 매출 계산 + 팁 확률 적용
          let earned = m.coffeePrice + (g.isBrunch ? m.brunchBonus : 0);
          const gotTip = Math.random() < m.tipChance;
          if (gotTip) {
            earned = Math.round(earned * (1 + GAME_CONFIG.tipBonusRatio));
          }

          state.gold += earned;
          saveState();
          updateHud();
          renderShopList();

          if (activeTab === 'cafe') {
            const seat = SEAT_POSITIONS[g.seatId];
            spawnCafeFloat(
              gotTip ? `+🪙 ${earned} 팁! ✨` : `+🪙 ${earned}`,
              seat.x,
              Math.max(16, seat.y - 22),
              gotTip
            );
            pulseHudChip(el.hudGoldChip);
            Sound.coin();
          }
        }
      } else if (g.status === 'served') {
        if (now - g.servedAt >= GAME_CONFIG.guestStayAfterServeMs) {
          activeGuests.splice(i, 1);
          changed = true;
        }
      }
    }

    if (changed && activeTab === 'cafe') {
      renderGuestActors();
    }
  }

  function tickIdleIncome() {
    const m = getCafeMetrics();
    const goldGain = Math.max(1, Math.round((m.idlePerMin * (GAME_CONFIG.idleIncomeIntervalMs / 1000)) / 60));
    state.gold += goldGain;
    saveState();
    updateHud();
    if (activeTab === 'cafe') {
      renderShopList();
    }
  }

  function applyOfflineWelcomeIncome() {
    const elapsedSec = Math.floor((Date.now() - (state.lastSavedAt || Date.now())) / 1000);
    if (elapsedSec >= 30) {
      const m = getCafeMetrics();
      const cappedMin = Math.min(180, elapsedSec / 60);
      const earned = Math.max(5, Math.round(m.idlePerMin * cappedMin * 0.5));
      state.gold += earned;
      saveState();
      showToast(`☕ 자리를 비운 사이 카페 매출 🪙 ${earned.toLocaleString()}이 쌓였어요!`);
    }
  }

  // ==================== 8. 진안군 사천성 퍼즐 컨트롤러 ====================
  function syncModeButtons() {
    const isRelax = state.puzzleMode === 'relax';
    el.modeTimeAttackBtn.classList.toggle('active', !isRelax);
    el.modeRelaxBtn.classList.toggle('active', isRelax);
  }

  function startPuzzleStage(stageNum) {
    state.stage = stageNum;
    saveState();

    boardState = createBoard(stageNum);
    const spec = boardState.spec;

    selectedCell = null;
    isAnimatingMatch = false;
    stageHintsLeft = GAME_CONFIG.initialHints;
    stageShufflesLeft = GAME_CONFIG.initialShuffles;
    timeRemainingSec = spec.timeLimitSec;
    comboCount = 0;
    maxCombo = 1;
    comboExpiresAt = 0;
    puzzlePaused = activeTab !== 'puzzle';

    el.clearModal.classList.add('hidden');
    el.timeoutModal.classList.add('hidden');
    el.endlessUnlockModal.classList.add('hidden');

    el.puzzleStageBadge.textContent = formatStageBadge(stageNum);
    el.puzzleStageBadge.classList.toggle('is-endless', spec.isEndless);
    el.puzzleStageName.textContent = spec.name;
    el.puzzleSpecLine.textContent = `${spec.cols}×${spec.rows} · ${spec.tileTypes}종 · 콤보 ${(spec.comboWindowMs / 1000).toFixed(1)}초 · 보상 ${formatMultiplier(spec.rewardMultiplier)}`;
    el.comboMeterFill.style.width = '0%';

    syncModeButtons();
    renderStageSelectOptions();
    renderPuzzleBoard();
    updateHud();
    updatePuzzleHud();
  }

  function fitPuzzleBoardSize() {
    if (!boardState) return;
    const isNarrow = window.innerWidth <= 480;
    tileGap = isNarrow ? 5 : 6;

    const availW = Math.min(el.boardViewport.clientWidth || window.innerWidth - 30, 520) - 24;
    const availH = Math.max(340, window.innerHeight - 360);

    const wByWidth = Math.floor((availW - (boardState.cols - 1) * tileGap) / boardState.cols);
    const hByHeight = Math.floor((availH - (boardState.rows - 1) * tileGap) / boardState.rows);

    // 4x6 초반 스테이지는 큼직하고 시원하게, 6x8은 한 화면에 깔끔하게
    const maxCap = boardState.cols <= 4 ? 82 : 68;
    tileW = Math.max(40, Math.min(maxCap, wByWidth, Math.floor(hByHeight * 0.94)));
    tileH = Math.max(44, Math.min(maxCap + 4, Math.round(tileW * 1.07), hByHeight));

    el.tileGrid.style.setProperty('--tile-w', `${tileW}px`);
    el.tileGrid.style.setProperty('--tile-h', `${tileH}px`);
    el.tileGrid.style.setProperty('--tile-gap', `${tileGap}px`);
    el.tileGrid.style.gridTemplateColumns = `repeat(${boardState.cols}, ${tileW}px)`;
  }

  function renderPuzzleBoard() {
    if (!boardState) return;
    fitPuzzleBoardSize();
    el.tileGrid.innerHTML = '';
    el.pathOverlay.innerHTML = '';

    for (let r = 1; r <= boardState.rows; r++) {
      for (let c = 1; c <= boardState.cols; c++) {
        const slot = document.createElement('div');
        slot.className = 'tile-slot';
        slot.dataset.r = r;
        slot.dataset.c = c;

        const id = boardState.grid[r][c];
        if (id) {
          const theme = TILE_MAP[id];
          const btn = document.createElement('button');
          btn.className = 'tile-btn';
          btn.style.setProperty('--t-bg', theme.bg);
          btn.style.setProperty('--t-border', theme.border);
          btn.dataset.r = r;
          btn.dataset.c = c;
          btn.setAttribute('aria-label', theme.name);

          // imageUrl이 있으면 PNG 이미지로 즉시 교체, 없으면 내장 SVG
          const visualHtml = theme.imageUrl
            ? `<img src="${theme.imageUrl}" alt="${theme.name}" class="tile-png" />`
            : theme.svg;
          btn.innerHTML = `${visualHtml}<span class="tile-caption">${theme.shortName}</span>`;

          btn.addEventListener('click', () => handleTileClick(r, c, btn));
          slot.appendChild(btn);
        }
        el.tileGrid.appendChild(slot);
      }
    }
  }

  function getTileBtn(r, c) {
    return el.tileGrid.querySelector(`.tile-btn[data-r="${r}"][data-c="${c}"]`);
  }

  function clearHintHighlights() {
    el.tileGrid.querySelectorAll('.tile-btn.hinted').forEach((b) => b.classList.remove('hinted'));
  }

  function handleTileClick(r, c, btn) {
    if (isAnimatingMatch || puzzlePaused || !boardState || !boardState.grid[r][c]) return;
    clearHintHighlights();

    if (selectedCell && selectedCell[0] === r && selectedCell[1] === c) {
      btn.classList.remove('selected');
      selectedCell = null;
      Sound.select();
      return;
    }

    if (!selectedCell) {
      selectedCell = [r, c];
      btn.classList.add('selected');
      Sound.select();
      return;
    }

    const [r1, c1] = selectedCell;
    const btn1 = getTileBtn(r1, c1);
    const path = findPath(boardState.grid, r1, c1, r, c);

    if (path) {
      isAnimatingMatch = true;
      btn.classList.add('selected');

      const now = Date.now();
      if (now < comboExpiresAt) {
        comboCount += 1;
      } else {
        comboCount = 1;
      }
      maxCombo = Math.max(maxCombo, comboCount);
      comboExpiresAt = now + boardState.spec.comboWindowMs;

      // 연속 콤보 시 소량의 원두 즉시 보너스 드롭
      if (comboCount >= 2 && Math.random() < GAME_CONFIG.rewardMultiplier.matchBeanChance) {
        state.beans += 1;
        pulseHudChip(el.hudBeansChip);
      }

      Sound.match(comboCount);
      drawMatchPath(path);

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
          updateHud();
          updatePuzzleHud();

          if (boardState.remainingTiles <= 0) {
            onPuzzleStageClear();
          } else if (!findAnyValidPair(boardState.grid)) {
            shuffleRemaining(boardState.grid);
            renderPuzzleBoard();
            showToast('🔀 패를 자동으로 섞습니다!');
          }
        }, 160);
      }, 190);
    } else {
      Sound.wrong();
      if (btn1) {
        btn1.classList.remove('selected');
        btn1.classList.add('wrong');
        setTimeout(() => btn1.classList.remove('wrong'), 280);
      }
      btn.classList.add('wrong');
      setTimeout(() => btn.classList.remove('wrong'), 280);

      if (boardState.grid[r1][c1] !== boardState.grid[r][c]) {
        selectedCell = [r, c];
        btn.classList.add('selected');
      } else {
        selectedCell = null;
      }
    }
  }

  function drawMatchPath(coords) {
    const stageRect = el.boardStageInner.getBoundingClientRect();
    const gridRect = el.tileGrid.getBoundingClientRect();
    const ox = gridRect.left - stageRect.left;
    const oy = gridRect.top - stageRect.top;
    const strideX = tileW + tileGap;
    const strideY = tileH + tileGap;

    const toPt = ([r, c]) => {
      let x;
      let y;
      if (c === 0) x = Math.max(5, ox - 7);
      else if (c === boardState.cols + 1) x = ox + boardState.cols * strideX - tileGap + 7;
      else x = ox + (c - 1) * strideX + tileW / 2;

      if (r === 0) y = Math.max(5, oy - 7);
      else if (r === boardState.rows + 1) y = oy + boardState.rows * strideY - tileGap + 7;
      else y = oy + (r - 1) * strideY + tileH / 2;

      return `${x.toFixed(1)},${y.toFixed(1)}`;
    };

    const pts = coords.map(toPt).join(' ');
    el.pathOverlay.setAttribute('viewBox', `0 0 ${stageRect.width} ${stageRect.height}`);
    el.pathOverlay.innerHTML = `
      <polyline class="match-line" points="${pts}" />
      <polyline class="match-line-inner" points="${pts}" />
    `;
  }

  function formatTimer(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function updatePuzzleHud() {
    if (!boardState) return;
    const isRelax = state.puzzleMode === 'relax';
    el.timerKpiLabel.textContent = isRelax ? '여유 모드' : '남은 시간';
    el.puzzleTimerVal.textContent = isRelax ? '∞ 무제한' : formatTimer(timeRemainingSec);
    el.timerKpiBox.classList.toggle('relax-mode', isRelax);
    el.timerKpiBox.classList.toggle('warn', !isRelax && timeRemainingSec <= 20);
    el.puzzleRemainVal.textContent = boardState.remainingTiles;
    el.puzzleComboVal.textContent = `x${Math.max(1, comboCount)}`;

    el.hintCountText.textContent = `${stageHintsLeft}회`;
    el.shuffleCountText.textContent = `${stageShufflesLeft}회`;
    el.hintBtn.disabled = stageHintsLeft <= 0 || boardState.remainingTiles <= 0;
    el.shuffleBtn.disabled = stageShufflesLeft <= 0 || boardState.remainingTiles <= 2;
  }

  function tickPuzzleTimer() {
    if (!boardState || puzzlePaused || activeTab !== 'puzzle' || boardState.remainingTiles <= 0) return;

    const now = Date.now();
    const comboWin = boardState.spec.comboWindowMs;
    if (comboCount > 0 && now < comboExpiresAt) {
      const pct = ((comboExpiresAt - now) / comboWin) * 100;
      el.comboMeterFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    } else {
      comboCount = 0;
      el.comboMeterFill.style.width = '0%';
    }

    if (state.puzzleMode === 'timeAttack') {
      timeRemainingSec = Math.max(0, timeRemainingSec - 0.1);
      updatePuzzleHud();
      if (timeRemainingSec <= 0) {
        puzzlePaused = true;
        el.timeoutModal.classList.remove('hidden');
      }
    } else {
      updatePuzzleHud();
    }
  }

  function useHint() {
    if (!boardState || stageHintsLeft <= 0 || puzzlePaused) return;
    const pair = findAnyValidPair(boardState.grid);
    if (!pair) {
      shuffleRemaining(boardState.grid);
      renderPuzzleBoard();
      showToast('🔀 패를 자동으로 섞습니다!');
      return;
    }

    stageHintsLeft -= 1;
    clearHintHighlights();
    const b1 = getTileBtn(pair.a[0], pair.a[1]);
    const b2 = getTileBtn(pair.b[0], pair.b[1]);
    if (b1) b1.classList.add('hinted');
    if (b2) b2.classList.add('hinted');
    Sound.select();
    updatePuzzleHud();
  }

  function useShuffle() {
    if (!boardState || stageShufflesLeft <= 0 || puzzlePaused || boardState.remainingTiles <= 2) return;
    stageShufflesLeft -= 1;
    selectedCell = null;
    clearHintHighlights();
    shuffleRemaining(boardState.grid);
    renderPuzzleBoard();
    Sound.select();
    updatePuzzleHud();
    showToast('🔀 남은 패를 산뜻하게 섞었어요!');
  }

  function onPuzzleStageClear() {
    puzzlePaused = true;
    el.comboMeterFill.style.width = '0%';
    Sound.clear();

    const spec = boardState.spec;
    const rm = GAME_CONFIG.rewardMultiplier;
    const mult = spec.rewardMultiplier;
    const isRelax = state.puzzleMode === 'relax';

    const baseBeans = Math.round(rm.stageBaseBeans * mult * rm.beans);
    const baseGold = Math.round(rm.stageBaseGold * mult * rm.gold);

    const timeBeans = isRelax
      ? 0
      : Math.round(Math.floor(timeRemainingSec / 10) * rm.timeBonusBeansPer10Sec * mult * rm.beans);
    const timeGold = isRelax
      ? 0
      : Math.round(timeRemainingSec * rm.timeBonusGoldPerSec * mult * rm.gold);
    const comboGold = Math.round(Math.max(0, maxCombo - 1) * rm.comboBonusGold * mult * rm.gold);

    const totalBeans = baseBeans + timeBeans;
    const totalGold = baseGold + timeGold + comboGold;

    const clearedStage = boardState.stageNum;
    const justUnlockedEndless = clearedStage === GAME_CONFIG.basicStageCount && !state.endlessUnlocked;

    state.beans += totalBeans;
    state.gold += totalGold;
    state.clearedStages += 1;
    state.stage = clearedStage + 1;
    state.highestUnlockedStage = Math.max(state.highestUnlockedStage || 1, state.stage);
    if (justUnlockedEndless) {
      state.endlessUnlocked = true;
    }
    saveState();
    renderStageSelectOptions();
    updateHud();

    // 상단 HUD로 원두 & 골드 날아가는 연출!
    launchFlyingRewards(totalBeans, totalGold);

    if (justUnlockedEndless) {
      showToast(`🎉 10단계 보상 획득! 🫘 +${totalBeans} · 🪙 +${totalGold}`);
      setTimeout(() => {
        el.endlessUnlockModal.classList.remove('hidden');
      }, 360);
      return;
    }

    el.clearTitle.textContent = `${formatStageBadge(clearedStage)} 완료!`;
    el.clearSub.textContent = `"${spec.name}" · 보상 배율 ${formatMultiplier(mult)} 적용`;
    el.rwBaseText.textContent = `🫘 +${baseBeans} · 🪙 +${baseGold}`;
    el.rwTimeText.textContent = isRelax
      ? '여유 모드 (시간 제한 없음)'
      : `🫘 +${timeBeans} · 🪙 +${timeGold}`;
    el.rwComboText.textContent = `🪙 +${comboGold} (최대 x${maxCombo})`;
    el.rwTotalText.textContent = `🫘 +${totalBeans} · 🪙 +${totalGold}`;
    el.clearUpgradeAlert.classList.toggle('hidden', !hasAnyAffordableItem());
    el.modalNextStageBtn.textContent =
      state.stage > GAME_CONFIG.basicStageCount
        ? `🔥 ${formatStageBadge(state.stage)} 도전`
        : `🧩 Stage ${state.stage} 계속 도전`;

    setTimeout(() => {
      el.clearModal.classList.remove('hidden');
    }, 340);
  }

  // ==================== 9. 이벤트 바인딩 & 시작 ====================
  function bindEvents() {
    el.navCafeBtn.addEventListener('click', () => {
      Sound.select();
      switchTab('cafe');
    });
    el.navPuzzleBtn.addEventListener('click', () => {
      Sound.select();
      switchTab('puzzle');
    });
    el.goPuzzleCtaBtn.addEventListener('click', () => {
      Sound.select();
      switchTab('puzzle');
    });

    el.soundToggleBtn.addEventListener('click', () => {
      Sound.enabled = !Sound.enabled;
      state.soundEnabled = Sound.enabled;
      saveState();
      updateHud();
      if (Sound.enabled) Sound.select();
    });

    el.shopTabFacility.addEventListener('click', () => {
      activeShopCategory = 'facility';
      el.shopTabFacility.classList.add('active');
      el.shopTabProp.classList.remove('active');
      Sound.select();
      renderShopList();
    });
    el.shopTabProp.addEventListener('click', () => {
      activeShopCategory = 'prop';
      el.shopTabProp.classList.add('active');
      el.shopTabFacility.classList.remove('active');
      Sound.select();
      renderShopList();
    });

    el.modeTimeAttackBtn.addEventListener('click', () => {
      if (state.puzzleMode === 'timeAttack') return;
      state.puzzleMode = 'timeAttack';
      saveState();
      syncModeButtons();
      Sound.select();
      if (boardState) {
        timeRemainingSec = boardState.spec.timeLimitSec;
        updatePuzzleHud();
      }
      showToast('⏱️ 타임어택 모드: 빠르게 깰수록 시간 보너스가 쌓여요!');
    });

    el.modeRelaxBtn.addEventListener('click', () => {
      if (state.puzzleMode === 'relax') return;
      state.puzzleMode = 'relax';
      saveState();
      syncModeButtons();
      Sound.select();
      updatePuzzleHud();
      showToast('🌿 여유 모드: 시간제한 없이 느긋하게 즐겨보세요!');
    });

    el.stageSelect.addEventListener('change', () => {
      const picked = Number(el.stageSelect.value) || 1;
      Sound.select();
      startPuzzleStage(picked);
      showToast(`${formatStageBadge(picked)}로 이동했어요!`);
    });

    el.hintBtn.addEventListener('click', useHint);
    el.shuffleBtn.addEventListener('click', useShuffle);
    el.restartBtn.addEventListener('click', () => {
      Sound.select();
      startPuzzleStage(boardState ? boardState.stageNum : state.stage);
      showToast('현재 스테이지를 처음부터 다시 시작합니다.');
    });

    el.modalGoCafeBtn.addEventListener('click', () => {
      el.clearModal.classList.add('hidden');
      boardState = null;
      Sound.select();
      switchTab('cafe');
    });
    el.modalNextStageBtn.addEventListener('click', () => {
      el.clearModal.classList.add('hidden');
      Sound.select();
      startPuzzleStage(state.stage);
    });

    el.startEndlessBtn.addEventListener('click', () => {
      el.endlessUnlockModal.classList.add('hidden');
      Sound.select();
      startPuzzleStage(GAME_CONFIG.basicStageCount + 1);
    });
    el.endlessGoCafeBtn.addEventListener('click', () => {
      el.endlessUnlockModal.classList.add('hidden');
      boardState = null;
      Sound.select();
      switchTab('cafe');
    });

    el.extendTimeBtn.addEventListener('click', () => {
      el.timeoutModal.classList.add('hidden');
      timeRemainingSec = 60;
      puzzlePaused = false;
      Sound.select();
      updatePuzzleHud();
      showToast('⏱️ +60초 연장되었어요! 편하게 이어서 풀어보세요.');
    });
    el.switchRelaxFromTimeoutBtn.addEventListener('click', () => {
      el.timeoutModal.classList.add('hidden');
      state.puzzleMode = 'relax';
      puzzlePaused = false;
      saveState();
      syncModeButtons();
      Sound.select();
      updatePuzzleHud();
      showToast('🌿 여유 모드로 전환했어요! 이어서 느긋하게 풀어보세요.');
    });
    el.retryStageBtn.addEventListener('click', () => {
      el.timeoutModal.classList.add('hidden');
      Sound.select();
      startPuzzleStage(boardState ? boardState.stageNum : state.stage);
    });

    window.addEventListener('resize', () => {
      if (activeTab === 'puzzle') fitPuzzleBoardSize();
    });
  }

  function init() {
    bindEvents();
    applyOfflineWelcomeIncome();
    syncModeButtons();
    renderStageSelectOptions();
    renderCafeAll();

    // 첫 입장 시 활기찬 매장 분위기를 위해 손님 1명 즉시 입장
    setTimeout(trySpawnGuest, 600);
    setTimeout(trySpawnGuest, 1800);

    setInterval(trySpawnGuest, GAME_CONFIG.guestVisitIntervalMs);
    setInterval(tickCafeSimulation, 200);
    setInterval(tickIdleIncome, GAME_CONFIG.idleIncomeIntervalMs);
    setInterval(tickPuzzleTimer, 100);
  }

  init();
})();
