// ============================================================================
// js/events.js — 현장 미니 이벤트 통합 매니저 (window.CBEventManager)
// ----------------------------------------------------------------------------
// cafe.js / main.js 에서 분리된 4대 현장 미니 이벤트의 로직·타이머·UI 트리거를 전담합니다.
//   1) 🚚 커피부릉 60초 파견 & 귀환 보상
//   2) 📞 돌발 긴급 케이터링 콜 (urgentOrder 알림 · 주문서 모달 · 퍼즐 클리어 납품 연계)
//   3) 🔥 3초 원두 로스팅 타이밍 바 미니게임 (쿨타임 · 매장 버프)
//   4) 🐿️ 데크/테라스 깜짝 원두 터치 스팟
// - 세이브 구조(CBState / coffeebrew_tycoon_v1)와 state.js의 데이터 함수는 그대로 사용하며 변경하지 않습니다.
// - 렌더링(Canvas 트럭 애니메이션·스팟 드로잉)은 cafe.js 가 유지하고, 상태 변경·보상 지급·DOM UI 는 여기서 처리합니다.
// - main.js 전용 헬퍼(토스트/모달/HUD 등)는 init(deps)로 주입받습니다.
// ============================================================================

(function (global) {
  'use strict';

  const { GAME_CONFIG } = global.CBConfig;
  const State = global.CBState;
  const AudioFX = global.CBAudio;

  const $ = (id) => document.getElementById(id);

  // main.js 가 init() 시 주입하는 UI 헬퍼 (순환 의존 방지)
  let deps = {
    showToast: () => {},
    flyRewards: () => {},
    syncHud: () => {},
    formatBoostMmSs: (ms) => String(Math.max(0, Math.ceil(ms / 1000))),
    launchGoldenConfetti: () => {},
    openModal: (id) => {
      const el = $(id);
      if (el) el.classList.remove('hidden');
    },
    closeModal: (id) => {
      const el = $(id);
      if (el) el.classList.add('hidden');
    },
    switchTab: () => {},
    getCafe: () => global.CBCafe
  };

  function init(injected) {
    deps = Object.assign({}, deps, injected || {});
  }

  function scheduleAutoSave() {
    const Account = global.CBAccount;
    if (Account && typeof Account.scheduleAutoSave === 'function') Account.scheduleAutoSave();
  }

  function formatMmSs(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = String(Math.floor(s / 60)).padStart(2, '0');
    const r = String(s % 60).padStart(2, '0');
    return `${m}:${r}`;
  }

  // ==========================================================================
  // 1) 🚚 커피부릉 60초 파견 & 귀환 보상
  // ==========================================================================

  /**
   * 커피부릉 출동 (클릭 즉시 보상 정산 + 60초 쿨타임). 트럭 애니메이션 상태는 cafe 엔진이 보유합니다.
   * @param {object} cafe CBCafe 엔진 인스턴스
   */
  function dispatchCoffeeTruck(cafe) {
    const st = State.get();
    if (st.buildingStage < 4) {
      if (cafe.callbacks.onOpenTruckModal) {
        cafe.callbacks.onOpenTruckModal();
      } else {
        cafe.callbacks.onToast('최종 완공(4차 플래그십) 시 커피부릉 케이터링이 열립니다!');
      }
      return false;
    }
    const now = Date.now();
    if (st.truckDispatched && now < st.truckReadyAt) {
      if (cafe.callbacks.onOpenTruckModal) {
        cafe.callbacks.onOpenTruckModal();
      } else {
        const left = Math.ceil((st.truckReadyAt - now) / 1000);
        cafe.callbacks.onToast(`🚚 커피부릉이 진안군 케이터링 중이에요! (${left}초 후 귀환)`);
      }
      return false;
    }

    const targetTown = State.pickRandomOpenTown ? State.pickRandomOpenTown() : '진안읍';
    const rewardGold = State.getTruckRewardGold ? State.getTruckRewardGold() : GAME_CONFIG.truckRewardGold;
    const rewardBeans = GAME_CONFIG.truckRewardBeans || 0;

    // 클릭 즉시 출동 보상 정산 지급 + 쿨타임 진입!
    st.gold += rewardGold;
    st.beans += rewardBeans;
    st.truckDispatched = true;
    st.truckPreSettled = true;
    st.truckTargetTown = targetTown;
    st.truckReadyAt = now + GAME_CONFIG.truckCooldownSec * 1000;
    State.save();

    cafe.truckAnimPhase = 'departing';
    cafe.truckAnimStart = performance.now();
    AudioFX.stageClear();
    const base = cafe.getTruckBasePos();
    cafe.spawnFloat(base.x - 10, base.y - 36, `🚚 행사출발! +${rewardGold.toLocaleString()}G`, '#D96A14');
    const beanSuffix = rewardBeans > 0 ? ` · 🫘+${rewardBeans}` : '';
    cafe.callbacks.onToast(`🚚 커피부릉 진안군(${targetTown}) 행사 출동 완료! (+${rewardGold.toLocaleString()}G${beanSuffix})`);
    if (cafe.callbacks.onTruckInstantReward) {
      cafe.callbacks.onTruckInstantReward(rewardBeans, rewardGold);
    }
    if (cafe.callbacks.onStateChanged) cafe.callbacks.onStateChanged();
    return true;
  }

  /**
   * 쿨타임 종료 시 트럭 귀환 처리 (구버전 미정산 세이브만 귀환 시 1회 지급).
   */
  function completeTruckReturn(cafe, ts) {
    const st = State.get();
    const targetTown = st.truckTargetTown || (State.pickRandomOpenTown ? State.pickRandomOpenTown() : '진안읍');
    const wasPreSettled = Boolean(st.truckPreSettled);
    st.truckDispatched = false;
    st.truckPreSettled = false;
    st.truckReadyAt = 0;

    if (!wasPreSettled) {
      // 구버전 출동 중 세이브 하위 호환: 미정산 출동 건만 귀환 시 1회 지급
      const rewardGold = State.getTruckRewardGold ? State.getTruckRewardGold() : GAME_CONFIG.truckRewardGold;
      st.gold += rewardGold;
      st.beans += GAME_CONFIG.truckRewardBeans;
    }
    State.save();

    cafe.truckAnimPhase = 'returning';
    cafe.truckAnimStart = ts;
    AudioFX.coin();
    const base = cafe.getTruckBasePos();
    cafe.spawnFloat(base.x - 12, base.y - 38, `🚚 ${targetTown} 귀환 · 재출동 준비!`, '#2B8A3E');
    if (cafe.callbacks.onStateChanged) cafe.callbacks.onStateChanged();
  }

  function onTruckInstantReward(beans, gold) {
    deps.flyRewards(beans, gold);
    deps.syncHud();
    scheduleAutoSave();
  }

  function onOpenTruckModal() {
    AudioFX.click();
    syncTruckBar();
    syncRoastMiniUI();
    deps.openModal('truckLogisticsModal');
  }

  function syncTruckBar() {
    const st = State.get();
    const u = State.getUnlockState ? State.getUnlockState() : { truckLogistics: true };
    const fm = State.getFranchiseMetrics ? State.getFranchiseMetrics() : { openTotalCount: 1, boostActive: false, boostRemainMs: 0 };
    const sup = State.getSupplyBoostInfo ? State.getSupplyBoostInfo() : { unlocked: false, beanCost: 50, instantGold: 0, boostActive: false, boostRemainMs: 0 };
    const cateringUnlocked = st.buildingStage >= 4;
    const isVisible = Boolean(u.truckLogistics && (cateringUnlocked || sup.unlocked));

    const floatBtn = $('floatingTruckBtn');
    const floatTxt = $('floatingTruckText');
    const floatDot = $('floatingTruckDot');
    const now = Date.now();
    const isDispatched = Boolean(cateringUnlocked && st.truckDispatched && now < st.truckReadyAt);
    const isReadyToDispatch = Boolean(cateringUnlocked && !isDispatched);

    if (floatBtn) {
      floatBtn.classList.toggle('hidden', !isVisible);
      floatBtn.classList.toggle('is-ready', isReadyToDispatch);
      floatBtn.classList.toggle('is-cooldown', !isReadyToDispatch);
      floatBtn.classList.toggle('is-boosted', Boolean(sup.boostActive));
      if (floatDot) {
        floatDot.classList.toggle('hidden', !isReadyToDispatch);
      }
      if (floatTxt) {
        if (!cateringUnlocked) {
          floatTxt.textContent = sup.boostActive ? `📦 ${deps.formatBoostMmSs(sup.boostRemainMs)}` : '📦 특별보급';
        } else if (isDispatched) {
          floatTxt.textContent = `🚚 ${deps.formatBoostMmSs(st.truckReadyAt - now)}`;
        } else {
          floatTxt.textContent = '🚚 행사출발!';
        }
      }
    }

    const btn = $('dispatchTruckBtn');
    const supBtn = $('dispatchSupplyBoostBtn');
    const boostBadge = $('truckSupplyBoostBadge');
    const titleEl = $('truckBarTitle');
    const fleetTitle = $('truckFleetTierTitle');
    const fleetDesc = $('truckFleetBonusDesc');

    if (titleEl) {
      titleEl.textContent =
        st.buildingStage >= 6
          ? '🚚 커피부릉 트리오 편대 (3대)'
          : st.buildingStage === 5
            ? '🚚 커피부릉 듀얼 편대 (2대)'
            : '🚚 커피부릉 광역 물류';
    }
    if (fleetTitle && fleetDesc) {
      if (st.buildingStage >= 6) {
        fleetTitle.textContent = '👑 커피부릉 트리오 편대 (총 3대 운행)';
        fleetDesc.textContent = '출동 골드 +100% · 돌발 VIP 케이터링 보너스 +35% 적용 중!';
      } else if (st.buildingStage === 5) {
        fleetTitle.textContent = '⚡ 커피부릉 듀얼 편대 (총 2대 운행)';
        fleetDesc.textContent = '출동 골드 +45% 보너스 적용 중! (7단계 완공 시 3대 트리오 편대)';
      } else if (st.buildingStage >= 4) {
        fleetTitle.textContent = '🚚 커피부릉 1호차 운행 중';
        fleetDesc.textContent = '진안군 마을 축제 출동 가능! (6·7단계 증축 시 최대 3대 편대 확장)';
      } else {
        fleetTitle.textContent = '📦 지점 원두 보급 물류';
        fleetDesc.textContent = '본점 5차(Stage 4) 완공 시 커피부릉 출동 정산이 함께 열립니다!';
      }
    }

    if (boostBadge) {
      if (sup.boostActive) {
        boostBadge.textContent = `🔥 보급 1.5x · ${deps.formatBoostMmSs(sup.boostRemainMs)}`;
        boostBadge.classList.remove('hidden');
      } else {
        boostBadge.classList.add('hidden');
      }
    }

    const statusEl = $('truckStatusText');
    if (statusEl && btn) {
      if (!cateringUnlocked) {
        statusEl.textContent = '2호점+ 특별 보급 가능! (행사출발은 커피부릉 개방 시 활성화)';
        btn.disabled = true;
        btn.textContent = '🔒 커피부릉 필요';
      } else if (isDispatched) {
        const leftMmSs = deps.formatBoostMmSs(st.truckReadyAt - now);
        const town = st.truckTargetTown || '진안군';
        statusEl.textContent = `[${town}] 행사 출동 완료 · 다음 출동까지 ${leftMmSs}`;
        btn.disabled = true;
        btn.textContent = `🚚 ${leftMmSs}`;
      } else {
        const rewardGold = State.getTruckRewardGold ? State.getTruckRewardGold() : GAME_CONFIG.truckRewardGold;
        statusEl.textContent = `${fm.openTotalCount}개 지점 연동! 즉시 +${rewardGold.toLocaleString()}G +${GAME_CONFIG.truckRewardBeans}🫘`;
        btn.disabled = false;
        btn.textContent = `🚚 행사출발 (+${rewardGold.toLocaleString()}G)`;
      }
    }

    if (supBtn) {
      if (sup.unlocked) {
        supBtn.disabled = st.beans < sup.beanCost;
        supBtn.textContent = sup.boostActive
          ? `📦 보급 시간 연장 (🫘${sup.beanCost} · 즉시 +${sup.instantGold.toLocaleString()}G)`
          : `📦 특별 보급 실행 (🫘${sup.beanCost} · 즉시 +${sup.instantGold.toLocaleString()}G)`;
      } else {
        supBtn.disabled = true;
        supBtn.textContent = '🔒 11개 읍·면 지점 중 2호점 오픈 시 개방';
      }
    }
  }

  // ==========================================================================
  // 2) 🔥 3초 원두 로스팅 타이밍 바 미니게임 (2분 30초 쿨타임 · 최대 +30🫘)
  // ==========================================================================
  let roastMiniRaf = null;
  let roastNeedlePct = 50;
  let roastNeedleDir = 1;
  let roastLastFrameTs = 0;
  let roastRoundFinished = false;

  function syncRoastMiniUI() {
    if (!State.getRoastMiniStatus) return;
    const rs = State.getRoastMiniStatus(Date.now());
    const ready = Boolean(rs.ready);
    const cdText = deps.formatBoostMmSs(rs.remainMs);

    const fBtn = $('floatingRoastBtn');
    const fTxt = $('floatingRoastText');
    const fDot = $('floatingRoastDot');
    if (fBtn) {
      fBtn.classList.toggle('is-ready', ready);
      fBtn.classList.toggle('is-cooldown', !ready);
      if (fDot) fDot.classList.toggle('hidden', !ready);
      if (fTxt) fTxt.textContent = ready ? '🔥 로스팅 +30🫘' : `🔥 ${cdText}`;
    }

    const iBtn = $('interiorRoastMiniBtn');
    const iTxt = $('interiorRoastMiniText');
    const iDot = $('interiorRoastMiniDot');
    if (iBtn) {
      iBtn.classList.toggle('is-ready', ready);
      iBtn.classList.toggle('is-cooldown', !ready);
      if (iDot) iDot.classList.toggle('hidden', !ready);
      if (iTxt) iTxt.textContent = ready ? '🔥 3초 로스팅 +30🫘' : `🔥 예열 ${cdText}`;
    }

    document.querySelectorAll('[data-open-roast-mini]').forEach((cardBtn) => {
      cardBtn.textContent = ready ? '🔥 3초 로스팅 (+30🫘)' : `🔥 ${cdText}`;
    });
  }

  function stopRoastMiniLoop() {
    if (roastMiniRaf) {
      cancelAnimationFrame(roastMiniRaf);
      roastMiniRaf = null;
    }
  }

  function openRoastMiniModal() {
    if (!State.getRoastMiniStatus) return;
    const rs = State.getRoastMiniStatus(Date.now());
    if (!rs.ready) {
      AudioFX.click();
      deps.showToast(`🔥 로스터 드럼 예열 중이에요! (${deps.formatBoostMmSs(rs.remainMs)} 뒤 다시 볶을 수 있어요)`);
      return;
    }

    AudioFX.click();
    stopRoastMiniLoop();
    roastRoundFinished = false;
    roastNeedlePct = 10 + Math.random() * 20;
    roastNeedleDir = 1;
    roastLastFrameTs = performance.now();

    const needle = $('roastGaugeNeedle');
    const tempEl = $('roastTempReadout');
    const banner = $('roastResultBanner');
    const stopBtn = $('roastStopBtn');

    if (needle) needle.style.left = `${roastNeedlePct.toFixed(1)}%`;
    if (tempEl) tempEl.textContent = '🌡️ 196°C · 1차 크랙 진입 중!';
    if (banner) {
      banner.className = 'roast-result-banner';
      banner.innerHTML = '🎯 실패해도 최소 <strong>+15🫘 확정!</strong> 황금 구간(✨) 적중 시 <strong>+30🫘 &amp; 3분 매장 버프!</strong>';
    }
    if (stopBtn) {
      stopBtn.classList.remove('is-done');
      stopBtn.textContent = '🔥 지금 배출! (STOP)';
    }

    deps.openModal('roastMiniModal');

    const step = (ts) => {
      if (roastRoundFinished || $('roastMiniModal').classList.contains('hidden')) {
        roastMiniRaf = null;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (ts - roastLastFrameTs) / 1000));
      roastLastFrameTs = ts;
      // 왕복 약 1.65초 주기의 부드럽고 여유로운 바늘 이동 (중앙 30% 폭 황금 구간)
      roastNeedlePct += roastNeedleDir * 118 * dt;
      if (roastNeedlePct >= 98) {
        roastNeedlePct = 98;
        roastNeedleDir = -1;
      } else if (roastNeedlePct <= 2) {
        roastNeedlePct = 2;
        roastNeedleDir = 1;
      }

      if (needle) needle.style.left = `${roastNeedlePct.toFixed(1)}%`;
      if (tempEl) {
        const tempC = Math.round(175 + (roastNeedlePct / 100) * 48);
        const inGold = roastNeedlePct >= 35 && roastNeedlePct <= 65;
        tempEl.textContent = inGold
          ? `🌡️ ${tempC}°C · ✨ 1차 크랙 황금 타이밍!!`
          : `🌡️ ${tempC}°C · 로스팅 온도 상승 중`;
      }
      roastMiniRaf = requestAnimationFrame(step);
    };

    roastMiniRaf = requestAnimationFrame(step);
  }

  function handleRoastStopAction() {
    if (roastRoundFinished) {
      AudioFX.click();
      stopRoastMiniLoop();
      deps.closeModal('roastMiniModal');
      return;
    }

    stopRoastMiniLoop();
    roastRoundFinished = true;

    // 중앙 30% 폭(35%~65%) 황금 PERFECT / 좌우 GOOD(18%~35%, 65%~82%) / 외곽 MISS
    let grade = 'MISS';
    if (roastNeedlePct >= 35 && roastNeedlePct <= 65) {
      grade = 'PERFECT';
    } else if (roastNeedlePct >= 18 && roastNeedlePct <= 82) {
      grade = 'GOOD';
    }

    const res = State.completeRoastMiniGame(grade, Date.now());
    if (!res || !res.ok) {
      AudioFX.wrong();
      deps.showToast((res && res.reason) || '잠시 후 다시 시도해 주세요.');
      deps.closeModal('roastMiniModal');
      return;
    }

    const banner = $('roastResultBanner');
    const stopBtn = $('roastStopBtn');
    const tempEl = $('roastTempReadout');

    if (res.grade === 'PERFECT') {
      AudioFX.gachaSsrFanfare();
      deps.launchGoldenConfetti();
      if (tempEl) tempEl.textContent = '✨ PERFECT! 1차 크랙 황금 로스팅 대성공!';
      if (banner) {
        banner.className = 'roast-result-banner is-perfect';
        banner.innerHTML = '🔥 <strong>PERFECT 황금 로스팅!</strong> 신선한 원두 <strong>+30🫘</strong> &amp; 3분간 매장 속도·팁 버프 발동!';
      }
      deps.showToast('🔥 황금 로스팅 대성공! 원두 +30🫘 획득 & 3분간 매장 회전·팁 버프 발동!');
    } else if (res.grade === 'GOOD') {
      if (AudioFX.gachaSrPop) AudioFX.gachaSrPop();
      else AudioFX.coin();
      if (tempEl) tempEl.textContent = '☕ GOOD! 고소한 중배전 로스팅 완료!';
      if (banner) {
        banner.className = 'roast-result-banner is-good';
        banner.innerHTML = '☕ <strong>고소한 로스팅 성공!</strong> 신선한 원두 <strong>+25🫘</strong>를 수확했어요!';
      }
      deps.showToast('☕ 고소한 로스팅 완료! 원두 +25🫘를 수확했어요!');
    } else {
      AudioFX.coin();
      if (tempEl) tempEl.textContent = '💨 아차! 살짝 빗나갔지만 원두는 소중하니까요!';
      if (banner) {
        banner.className = 'roast-result-banner';
        banner.innerHTML = '💨 살짝 덜/더 볶았지만 <strong>원두 +15🫘</strong>를 알뜰하게 챙겼어요!';
      }
      deps.showToast('💨 아쉽지만 원두 +15🫘 확정 수확 완료!');
    }

    if (stopBtn) {
      stopBtn.classList.add('is-done');
      stopBtn.textContent = `✅ 원두 +${res.beansAdded}🫘 받기 완료 (닫기)`;
    }

    deps.flyRewards(res.beansAdded, 0);
    deps.syncHud();
    syncRoastMiniUI();
    scheduleAutoSave();
  }

  // ==========================================================================
  // 3) 📞 돌발 긴급 케이터링 콜 (urgentOrder)
  // ==========================================================================
  let urgentStampBusy = false;

  function syncUrgentOrderUI() {
    if (!State.getUrgentOrderInfo) return;
    const u = State.getUnlockState ? State.getUnlockState() : { urgentCatering: true };
    const banner = $('urgentOrderBanner');
    const puzzleBadge = $('puzzleCateringBadge');
    if (!u.urgentCatering) {
      if (banner) banner.classList.add('hidden');
      if (puzzleBadge) puzzleBadge.classList.add('hidden');
      return;
    }
    const info = State.getUrgentOrderInfo(Date.now());

    if (!info) {
      if (banner) banner.classList.add('hidden');
      if (puzzleBadge) puzzleBadge.classList.add('hidden');
      return;
    }

    const { order, template, remainSec } = info;
    const isPuzzleMode = order.status === 'accepted_puzzle';

    if (banner) {
      banner.classList.remove('hidden');
      banner.classList.toggle('is-vip', Boolean(order.isVip));
      banner.classList.toggle('is-manufacturing', isPuzzleMode);
      if ($('urgentOrderBannerText')) {
        $('urgentOrderBannerText').textContent = isPuzzleMode
          ? `🚚 케이터링 제조 중! (${template.client})`
          : order.isVip
            ? '👑 VIP 특별 케이터링 콜 도착!'
            : '긴급 케이터링 주문 도착!';
      }
      if ($('urgentOrderBannerTimer')) {
        $('urgentOrderBannerTimer').textContent = isPuzzleMode
          ? '퍼즐 1판 클리어 →'
          : `남은 시간 ${formatMmSs(remainSec)}`;
      }
    }

    if (puzzleBadge) {
      puzzleBadge.classList.toggle('hidden', !isPuzzleMode);
      if (isPuzzleMode) {
        puzzleBadge.textContent = `🚚 [${template.tag}] 제조 중! 이번 1판 클리어 시 자동 납품 (+${order.rewardGold.toLocaleString()}G · 원두 0!)`;
      }
    }

    const modal = $('urgentOrderModal');
    if (modal && !modal.classList.contains('hidden') && !urgentStampBusy) {
      if ($('uoModalTimer')) {
        $('uoModalTimer').textContent = isPuzzleMode ? '🧩 사천성 제조 진행 중' : `⏱️ ${formatMmSs(remainSec)}`;
      }
    }
  }

  function renderUrgentOrderModal() {
    if (!State.getUrgentOrderInfo) return;
    const info = State.getUrgentOrderInfo(Date.now());
    if (!info) {
      deps.closeModal('urgentOrderModal');
      deps.showToast('현재 진행 중인 긴급 케이터링 주문이 없어요.');
      return;
    }

    const st = State.get();
    const { order, template, remainSec } = info;
    const isPuzzleMode = order.status === 'accepted_puzzle';
    const cm = State.getCateringMilestoneBuff ? State.getCateringMilestoneBuff() : { count: 0, vibeBonus: 0, nextMilestone: null };

    if ($('urgentOrderStamp')) $('urgentOrderStamp').classList.add('hidden');
    if ($('urgentInvoiceCard')) $('urgentInvoiceCard').classList.toggle('is-vip', Boolean(order.isVip));
    if ($('uoTagBadge')) {
      $('uoTagBadge').textContent = order.isVip ? `👑 [${template.tag} · 보상 2배!]` : `[${template.tag}]`;
    }
    if ($('uoModalTimer')) {
      $('uoModalTimer').textContent = isPuzzleMode ? '🧩 사천성 제조 진행 중' : `⏱️ ${formatMmSs(remainSec)}`;
    }
    if ($('uoIcon')) $('uoIcon').textContent = template.icon;
    if ($('uoTitle')) $('uoTitle').textContent = template.title;
    if ($('uoClient')) $('uoClient').textContent = `주문자: ${template.client}`;

    if ($('uoRewardPreview')) {
      $('uoRewardPreview').innerHTML = `
        <span>🪙 <strong>+${order.rewardGold.toLocaleString()}G</strong></span>
        <span>♥ <strong>+${order.rewardHearts}</strong></span>
        <span>🎁 ${order.isVip ? '황금 스탬프/무료 뽑기권 초고확률!' : '스탬프·뽑기권 행운 보너스'}</span>`;
    }

    if ($('uoMilestoneBar')) {
      $('uoMilestoneBar').textContent = cm.nextMilestone
        ? `📦 누적 케이터링 완수 ${cm.count}회 (현재 ✨+${cm.vibeBonus}) · 다음 목표 ${cm.nextMilestone.count}회 달성 시 영구 ✨+${cm.nextMilestone.vibeBonus}!`
        : `🏆 누적 케이터링 완수 ${cm.count}회 · 최고 영구 보너스 ✨+${cm.vibeBonus} 적용 중!`;
    }

    const beansBtn = $('uoFulfillBeansBtn');
    const puzzleBtn = $('uoAcceptPuzzleBtn');
    if (beansBtn) {
      const canBeans = st.beans >= order.beanCost;
      beansBtn.disabled = isPuzzleMode || !canBeans;
      beansBtn.textContent = isPuzzleMode
        ? '🧩 현재 사천성 직접 제조 모드로 진행 중'
        : canBeans
          ? `🫘 보유 원두 ${order.beanCost}개로 즉시 납품`
          : `🫘 원두 부족 (필요 ${order.beanCost} / 보유 ${Math.floor(st.beans)})`;
    }
    if (puzzleBtn) {
      puzzleBtn.disabled = false;
      puzzleBtn.textContent = isPuzzleMode
        ? '🧩 사천성 퍼즐로 바로 가기 (1판 클리어 시 납품!)'
        : '🧩 사천성 1판 클리어하고 직접 제조 (원두 소모 0!)';
    }
  }

  function announceUrgentDeliveryResult(res) {
    if (!res || !res.ok) return;
    const extras = [];
    if (res.bonusStamp > 0) extras.push(`🏅 황금 스탬프 +${res.bonusStamp}`);
    if (res.bonusTicket > 0) extras.push(`🎟️ 무료 뽑기권 +${res.bonusTicket}`);
    const extraTxt = extras.length ? ` · ${extras.join(' ')}` : '';
    deps.showToast(
      `📞 납품 완료! "${res.template.thanks}" (+${res.rewardGold.toLocaleString()}G · ♥+${res.rewardHearts}${extraTxt})`
    );
    if (res.hitMilestone) {
      setTimeout(() => {
        deps.showToast(`🏆 케이터링 누적 ${res.hitMilestone.count}회 달성! 영구 ✨분위기 +${res.hitMilestone.vibeBonus} 적용!`);
      }, 900);
    }
    if (res.isVip) deps.launchGoldenConfetti();
    deps.flyRewards(0, res.rewardGold);
    deps.syncHud();
    syncUrgentOrderUI();
    scheduleAutoSave();
  }

  /**
   * 1초 주기 틱: 신규 주문 생성 판정 + 배지/모달 타이머 갱신
   * @param {boolean} isCafeTabActive 카페 탭이 활성화되어 알림 토스트를 띄울 수 있는지 여부
   */
  function tickUrgentOrder(isCafeTabActive) {
    if (!State.tickUrgentOrder) return;
    const uRes = State.tickUrgentOrder(Date.now(), false);
    if (uRes && uRes.spawned && isCafeTabActive) {
      AudioFX.coin();
      deps.showToast(
        uRes.order.isVip
          ? '👑 VIP 특별 케이터링 주문 콜 도착! 데크 아래 배지를 눌러 확인하세요!'
          : '📞 긴급 케이터링 주문 도착! 데크 아래 배지를 눌러 주문서를 확인하세요!'
      );
    }
    syncUrgentOrderUI();
  }

  /**
   * 사천성 1판 클리어 직후 호출: 제조 모드 주문 즉시 납품 또는 새 주문 생성 판정
   */
  function onPuzzleStageCleared() {
    const activeUrgent = State.getUrgentOrderInfo ? State.getUrgentOrderInfo(Date.now()) : null;
    if (activeUrgent && activeUrgent.order.status === 'accepted_puzzle') {
      const delivRes = State.fulfillUrgentOrder('puzzle');
      if (delivRes && delivRes.ok) {
        setTimeout(() => announceUrgentDeliveryResult(delivRes), 450);
      }
    } else if (State.tickUrgentOrder) {
      const spawned = State.tickUrgentOrder(Date.now(), true);
      if (spawned && spawned.spawned) {
        syncUrgentOrderUI();
      }
    }
  }

  function bindUrgentUI() {
    if ($('urgentOrderBanner')) {
      $('urgentOrderBanner').addEventListener('click', () => {
        AudioFX.click();
        renderUrgentOrderModal();
        deps.openModal('urgentOrderModal');
      });
    }
    if ($('uoFulfillBeansBtn')) {
      $('uoFulfillBeansBtn').addEventListener('click', () => {
        if (urgentStampBusy) return;
        const res = State.fulfillUrgentOrder('beans');
        if (!res.ok) {
          AudioFX.wrong();
          deps.showToast(res.reason);
          renderUrgentOrderModal();
          return;
        }
        urgentStampBusy = true;
        AudioFX.buildFanfare();
        const stamp = $('urgentOrderStamp');
        if (stamp) {
          stamp.classList.remove('hidden', 'is-slam');
          void stamp.offsetWidth;
          stamp.classList.add('is-slam');
        }
        setTimeout(() => {
          urgentStampBusy = false;
          deps.closeModal('urgentOrderModal');
          announceUrgentDeliveryResult(res);
        }, 780);
      });
    }
    if ($('uoAcceptPuzzleBtn')) {
      $('uoAcceptPuzzleBtn').addEventListener('click', () => {
        AudioFX.click();
        const info = State.getUrgentOrderInfo(Date.now());
        if (info && info.order.status === 'accepted_puzzle') {
          deps.closeModal('urgentOrderModal');
          deps.switchTab('puzzle');
          return;
        }
        const res = State.acceptUrgentOrderForPuzzle();
        if (!res.ok) {
          AudioFX.wrong();
          deps.showToast(res.reason);
          deps.closeModal('urgentOrderModal');
          syncUrgentOrderUI();
          return;
        }
        deps.closeModal('urgentOrderModal');
        syncUrgentOrderUI();
        deps.switchTab('puzzle');
        deps.showToast('🚚 케이터링 제조 시작! 사천성 1판을 클리어하면 원두 소모 없이 자동 납품됩니다!');
      });
    }
    if ($('uoDeclineBtn')) {
      $('uoDeclineBtn').addEventListener('click', () => {
        AudioFX.click();
        State.declineUrgentOrder();
        deps.closeModal('urgentOrderModal');
        syncUrgentOrderUI();
        deps.showToast('📞 이번 케이터링 주문을 정중히 거절했어요. 다음 콜을 기다려 주세요!');
      });
    }
  }

  // ==========================================================================
  // 4) 🐿️ 깜짝 원두 터치 스팟 (데크 / 2층 테라스)
  // ==========================================================================

  /**
   * 데크 위 스팟 탭 판정 성공 시 보상 지급 + 스파크 이펙트 (렌더 상태는 cafe 엔진 소유)
   * @param {object} cafe CBCafe 엔진 인스턴스
   */
  function claimSurpriseSpotTap(cafe) {
    if (!State.claimSurpriseBeanSpot) return false;
    const spotPos = cafe.surpriseSpotCenter || { x: 0, y: 0 };
    const res = State.claimSurpriseBeanSpot(Date.now());
    if (!res || !res.ok) return false;

    cafe.surpriseSpotWorldRect = null;
    AudioFX.stageClear();
    cafe.spawnFloat(spotPos.x, spotPos.y - 26, `🫘 원두 +${res.beansAdded}개!`, '#2B8A3E');
    for (let i = 0; i < 12; i++) {
      const ang = (Math.PI * 2 * i) / 12;
      cafe.expandSparks.push({
        x: spotPos.x + Math.cos(ang) * 8,
        y: spotPos.y - 12 + Math.sin(ang) * 6,
        vx: Math.cos(ang) * (36 + Math.random() * 28),
        vy: Math.sin(ang) * 28 - 34,
        life: 0,
        maxLife: 0.72,
        color: i % 2 === 0 ? '#FFD43B' : '#8C5225',
        size: 4.5
      });
    }
    if (cafe.callbacks.onSurpriseBeans) {
      cafe.callbacks.onSurpriseBeans(res.beansAdded, res.variant);
    } else if (cafe.callbacks.onToast && res.variant) {
      cafe.callbacks.onToast(res.variant.toast);
    }
    if (cafe.callbacks.onStateChanged) cafe.callbacks.onStateChanged();
    return true;
  }

  /**
   * 스팟 보상 수령 후 공통 UI 반영 (HUD·토스트·날아가는 재화·자동 저장)
   * @param {string} placeLabel 토스트 문구에 쓰일 장소 표기
   */
  function handleSurpriseBeans(beans, variant, placeLabel = '깜짝 터치 스팟') {
    if (AudioFX.gachaSrPop) AudioFX.gachaSrPop();
    else AudioFX.coin();
    deps.flyRewards(beans, 0);
    deps.syncHud();
    deps.showToast((variant && variant.toast) || `🐿️ ${placeLabel}에서 신선한 원두 +${beans}개를 획득했어요!`);
    scheduleAutoSave();
  }

  /** cafe.js 데크 렌더 루프에서 매 프레임 호출 — 스팟 생성/만료 타이머 */
  function tickSurpriseSpot() {
    if (State.tickSurpriseBeanSpot) {
      State.tickSurpriseBeanSpot(Date.now());
    }
  }

  // ==========================================================================
  // 공통 UI 이벤트 바인딩 (커피부릉 플로팅 / 로스팅 버튼 / 케이터링 배지)
  // ==========================================================================
  function bindTruckRoastUI() {
    if ($('floatingTruckBtn')) {
      $('floatingTruckBtn').addEventListener('click', () => {
        const st = State.get();
        const now = Date.now();
        if (st.buildingStage >= 4 && (!st.truckDispatched || now >= st.truckReadyAt)) {
          deps.getCafe().dispatchCoffeeTruck();
          syncTruckBar();
          syncRoastMiniUI();
        } else {
          AudioFX.click();
          syncTruckBar();
          syncRoastMiniUI();
          deps.openModal('truckLogisticsModal');
        }
      });
    }
    if ($('floatingRoastBtn')) {
      $('floatingRoastBtn').addEventListener('click', () => openRoastMiniModal());
    }
    if ($('interiorRoastMiniBtn')) {
      $('interiorRoastMiniBtn').addEventListener('click', () => openRoastMiniModal());
    }
    if ($('roastStopBtn')) {
      $('roastStopBtn').addEventListener('click', () => handleRoastStopAction());
    }
    if ($('dispatchTruckBtn')) {
      $('dispatchTruckBtn').addEventListener('click', () => {
        deps.getCafe().dispatchCoffeeTruck();
        syncTruckBar();
        syncRoastMiniUI();
      });
    }
  }

  global.CBEventManager = {
    init,
    // 커피부릉
    dispatchCoffeeTruck,
    completeTruckReturn,
    onTruckInstantReward,
    onOpenTruckModal,
    syncTruckBar,
    // 로스팅 미니게임
    syncRoastMiniUI,
    openRoastMiniModal,
    stopRoastMiniLoop,
    handleRoastStopAction,
    // 긴급 케이터링
    syncUrgentOrderUI,
    renderUrgentOrderModal,
    announceUrgentDeliveryResult,
    tickUrgentOrder,
    onPuzzleStageCleared,
    // 깜짝 원두 스팟
    claimSurpriseSpotTap,
    handleSurpriseBeans,
    tickSurpriseSpot,
    // 바인딩
    bindTruckRoastUI,
    bindUrgentUI
  };
})(window);
