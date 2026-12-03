// ============================================================================
// js/main.js — 앱 초기화, 탭 전환, 모달 UI, 가이드 퀘스트, 날아가는 재화 연결
// ============================================================================

(function () {
  'use strict';

  const {
    GAME_CONFIG,
    BUILDING_STAGES,
    DECK_ZONES,
    FURNITURE_CATALOG,
    FURNITURE_MAP,
    MENU_CATALOG,
    getStageSpec
  } = window.CBConfig;

  const AudioFX = window.CBAudio;
  const State = window.CBState;
  const Puzzle = window.CBPuzzle;
  const Cafe = window.CBCafe;

  const $ = (id) => document.getElementById(id);

  let activeTab = 'cafe';

  // ==================== 토스트 & 날아가는 재화 ====================
  function showToast(msg) {
    const stack = $('toastStack');
    const div = document.createElement('div');
    div.className = 'toast';
    div.textContent = msg;
    stack.appendChild(div);
    setTimeout(() => {
      div.style.opacity = '0';
      div.style.transition = 'opacity 0.25s ease';
      setTimeout(() => div.remove(), 260);
    }, 2300);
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
      const r = targetEl.getBoundingClientRect();
      const ex = r.left + r.width / 2;
      const ey = r.top + r.height / 2;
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
          if (i === count - 1) popChip(targetEl);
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

  function syncHud() {
    const st = State.get();
    const m = State.getMetrics();
    const stageNum = Puzzle.board ? Puzzle.board.stageNum : st.currentStage;
    const spec = getStageSpec(stageNum);

    $('hudCafeSubtitle').textContent = `${m.cafeLevel.title} · 진안군`;
    $('hudStageTxt').textContent = spec.isEndless ? `Stage ${stageNum} · 무한` : `Stage ${stageNum}`;
    $('hudMultTxt').textContent = `${spec.rewardMultiplier}x`;
    $('hudStageChip').classList.toggle('is-endless', spec.isEndless);

    $('hudBeans').textContent = Math.floor(st.beans).toLocaleString();
    $('hudGold').textContent = `${Math.floor(st.gold).toLocaleString()}G`;
    $('hudScore').textContent = m.interiorScore;
    $('hudLvShort').textContent = `Lv.${m.cafeLevel.level}`;
    $('muteBtn').textContent = st.muted ? '🔇' : '🔊';

    // 매장 상태 바
    const deckSpec = State.getDeckSpec();
    const nextDeck = State.getNextDeckSpec();
    $('buildingStageShort').textContent = m.bStage.shortName;
    if ($('deckSizeText')) $('deckSizeText').textContent = `${deckSpec.gridSize}×${deckSpec.gridSize}`;
    $('cafeSeatsText').textContent = `${m.maxGuests}명`;
    $('cafeTipText').textContent = `${Math.round(m.tipChance * 100)}%`;
    $('cafeHeartsText').textContent = st.hearts;

    // 건축 가능 & 땅 확장 가능 배지
    const buildReady = canAffordNextBuilding();
    const expandReady = Boolean(nextDeck && st.gold >= nextDeck.cost);
    $('buildReadyBadge').classList.toggle('hidden', !buildReady);
    if ($('expandReadyBadge')) $('expandReadyBadge').classList.toggle('hidden', !expandReady);
    $('navBuildDot').classList.toggle('hidden', !(buildReady || expandReady));
    $('navStagePill').textContent = spec.isEndless ? `${stageNum}·무한` : `${stageNum}단계`;

    syncQuestBar();
    syncTruckBar();
  }

  function syncQuestBar() {
    const q = State.getActiveQuest();
    const bar = $('questBar');
    if (!q) {
      $('questTitle').textContent = '🎉 모든 가이드 목표 달성! 무한 모드로 기록을 세워보세요';
      $('questActionPill').textContent = '완료';
      bar.classList.remove('ready');
      return;
    }
    $('questTitle').textContent = q.title;
    $('questActionPill').textContent = q.completed ? `보상 받기!` : '안내 보기';
    bar.classList.toggle('ready', q.completed);
  }

  function syncTruckBar() {
    const st = State.get();
    const bar = $('truckBar');
    const isUnlocked = st.buildingStage >= 4;
    bar.classList.toggle('hidden', !isUnlocked);
    if (!isUnlocked) return;

    const now = Date.now();
    const btn = $('dispatchTruckBtn');
    if (st.truckDispatched && now < st.truckReadyAt) {
      const left = Math.ceil((st.truckReadyAt - now) / 1000);
      $('truckStatusText').textContent = `진안군 케이터링 중! (${left}초 후 보너스 싣고 귀환)`;
      btn.disabled = true;
      btn.textContent = `🚚 ${left}초`;
    } else {
      $('truckStatusText').textContent = `클릭 시 ${GAME_CONFIG.truckCooldownSec}초 후 +${GAME_CONFIG.truckRewardGold}G +${GAME_CONFIG.truckRewardBeans}🫘 귀환!`;
      btn.disabled = false;
      btn.textContent = `🚚 출동!`;
    }
  }

  function syncDecorateBanner() {
    const banner = $('decorateBanner');
    const toggleBtn = $('toggleGridMoveBtn');
    banner.classList.toggle('hidden', !Cafe.decorateMode);
    toggleBtn.textContent = Cafe.decorateMode ? '✅ 이동 완료' : '📐 건물·가구 이동';

    if (Cafe.pendingBuyItemId) {
      const def = FURNITURE_MAP[Cafe.pendingBuyItemId];
      $('decorateHintText').textContent = `${def.icon} [${def.name}] 배치할 초록 칸을 터치하세요!`;
    } else if (Cafe.movingBuildingKey !== null) {
      const fp = State.getBuildingFootprint(Cafe.movingBuildingKey);
      $('decorateHintText').textContent = `🏗️ [${fp ? fp.name : '건물'}] 옮길 초록 칸을 터치하거나 드래그하세요!`;
    } else if (Cafe.movingFurnUid !== null) {
      $('decorateHintText').textContent = '✨ 선택한 가구를 옮길 빈 초록 칸을 터치하거나 드래그하세요!';
    } else {
      $('decorateHintText').textContent = '🟩 가구 또는 본채·독채 건물을 눌러/드래그해 자유롭게 옮기세요!';
    }
  }

  function renderStageSelect() {
    const st = State.get();
    const maxS = Math.max(1, st.highestStage);
    const curS = Puzzle.board ? Puzzle.board.stageNum : st.currentStage;
    const opts = [];
    for (let s = 1; s <= maxS; s++) {
      const sp = getStageSpec(s);
      const txt = sp.isEndless
        ? `Stage ${s} · 무한 (${sp.rewardMultiplier}x)`
        : `Stage ${s} (${sp.cols}×${sp.rows} · ${sp.tileTypes}종)`;
      opts.push(`<option value="${s}" ${s === curS ? 'selected' : ''}>${txt}</option>`);
    }
    $('stageSelect').innerHTML = opts.join('');
  }

  // ==================== 탭 전환 ====================
  function switchTab(tab) {
    activeTab = tab;
    const isCafe = tab === 'cafe';
    $('viewCafe').classList.toggle('active', isCafe);
    $('viewPuzzle').classList.toggle('active', !isCafe);
    $('tabCafeBtn').classList.toggle('active', isCafe);
    $('tabPuzzleBtn').classList.toggle('active', !isCafe);
    $('tabCafeBtn').setAttribute('aria-selected', String(isCafe));
    $('tabPuzzleBtn').setAttribute('aria-selected', String(!isCafe));

    Cafe.setActive(isCafe);
    Puzzle.setPaused(isCafe);
    if (!isCafe) {
      renderStageSelect();
    }
    syncHud();
  }

  // ==================== 모달 오픈/클로즈 & 렌더 ====================
  function openModal(id) {
    $(id).classList.remove('hidden');
  }
  function closeModal(id) {
    $(id).classList.add('hidden');
  }

  // 1) 건축 5단계 모달
  function renderBuildModal() {
    const st = State.get();
    $('buildStageList').innerHTML = BUILDING_STAGES.map((b) => {
      const isDone = st.buildingStage >= b.stage;
      const isNext = st.buildingStage + 1 === b.stage;
      const canAfford = isNext && st.beans >= b.beanCost && st.gold >= b.goldCost;
      const zonesLabel = b.unlockedZones.map((zid) => DECK_ZONES[zid].name).join(' · ');

      return `
        <article class="list-card ${isDone ? 'done' : isNext ? '' : 'locked'}">
          <div class="lc-top">
            <span class="lc-title">Stage ${b.stage}. ${b.name}</span>
            <span class="lc-tag ${isDone ? 'ok' : ''}">${isDone ? '완공' : isNext ? '다음 건축' : '잠금'}</span>
          </div>
          <p class="lc-desc">${b.desc}</p>
          <div class="lc-meta">분위기 +${b.interiorBonus}✨ · 기본 수용 ${b.maxSeatsBase}명 · 구역: ${zonesLabel}</div>
          ${
            isNext
              ? `<div class="lc-btn-row">
                   <button class="lc-btn" data-build-stage="${b.stage}" ${canAfford ? '' : 'disabled'}>
                     🏗️ 건축 시작 (🫘 ${b.beanCost} + 🪙 ${b.goldCost}G)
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
        State.save();

        closeModal('buildModal');
        switchTab('cafe');
        AudioFX.buildFanfare();
        Cafe.triggerBuildBounce();
        const card = $('deckCanvasCard');
        card.classList.remove('building-thump');
        void card.offsetWidth;
        card.classList.add('building-thump');
        showToast(`🏗️ 쿵! [${b.name}] 완공을 축하합니다!`);
        syncHud();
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
      });
    });
  }

  // 2) 꾸미기 상점 모달 (구매 후 데크 직접 배치, 2x2 및 maxCount 표시)
  function renderFurnitureModal() {
    const st = State.get();
    $('furnitureShopList').innerHTML = FURNITURE_CATALOG.map((f) => {
      const unlocked = st.buildingStage >= f.reqStage;
      const ownedCount = st.placedFurniture.filter((p) => p.itemId === f.id).length;
      const reachedMax = Boolean(f.maxCount && ownedCount >= f.maxCount);
      const canAfford = unlocked && !reachedMax && st.beans >= f.beanCost && st.gold >= f.goldCost;
      const zoneNames = f.allowedZones.map((zid) => DECK_ZONES[zid].name).join(', ');
      const sizeTxt = `${f.spanR || 1}×${f.spanC || 1}`;
      const countBadge = f.maxCount ? `${ownedCount}/${f.maxCount}개` : `배치 ${ownedCount}개`;

      const btnLabel = !unlocked
        ? `🔒 ${f.reqStage}차 건축 후 해금`
        : reachedMax
          ? `✅ 최대 배치 완료 (${f.maxCount}개)`
          : `구매 후 데크 배치 (🫘 ${f.beanCost} + 🪙 ${f.goldCost}G)`;

      return `
        <article class="list-card ${unlocked ? (reachedMax ? 'done' : '') : 'locked'}">
          <div class="lc-top">
            <span class="lc-title">${f.icon} ${f.name}</span>
            <span class="lc-tag ${reachedMax ? 'ok' : ''}">${sizeTxt} · ${countBadge}</span>
          </div>
          <p class="lc-desc">${f.desc}</p>
          <div class="lc-meta">분위기 +${f.interiorScore}✨ · 팁 +${Math.round((f.tipBonus || 0) * 100)}%${f.seats ? ` · 착석 +${f.seats}명` : ''}${f.salesBonus ? ` · 단가 +${f.salesBonus}G` : ''}${f.spawnSpeedBonusMs ? ' · 방문속도 UP' : ''}${f.isPhotoZone ? ' · 📸 2배 팁' : ''}</div>
          <div class="lc-desc">배치 구역: ${zoneNames}${unlocked ? '' : ` (🏗️ ${f.reqStage}차 건축 필요)`}</div>
          <div class="lc-btn-row">
            <button class="lc-btn" data-place-furn="${f.id}" ${canAfford ? '' : 'disabled'}>
              ${btnLabel}
            </button>
          </div>
        </article>`;
    }).join('');

    $('furnitureShopList').querySelectorAll('[data-place-furn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fid = btn.getAttribute('data-place-furn');
        closeModal('furnitureModal');
        switchTab('cafe');
        Cafe.startPlaceNewFurniture(fid);
        AudioFX.click();
        showToast('🟩 데크의 초록 구역 칸을 눌러 가구를 놓아보세요!');
      });
    });
  }

  // 3) 원두 로스팅 & 메뉴 모달 (퍼즐 2x2 시트 추출 아이콘 재사용)
  function renderMenuModal() {
    const st = State.get();
    $('menuShopList').innerHTML = MENU_CATALOG.map((m) => {
      const ms = st.menus[m.id];
      const stageOk = st.buildingStage >= m.reqStage;
      const unitNormal = State.getMenuUnitPrice(m.id, false);
      const unitDouble = State.getMenuUnitPrice(m.id, true);
      const upCost = Math.round(m.upgradeGoldBase * Math.pow(1.45, ms.level - 1));
      const iconUrl = State.TileAtlas && m.tileId ? State.TileAtlas.getDataUrl(m.tileId) : '';
      const iconHtml = iconUrl
        ? `<img src="${iconUrl}" alt="${m.shortName}" class="menu-icon-img" />`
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

      return `
        <article class="list-card done">
          <div class="lc-top">
            <span class="lc-title lc-title-with-icon">${iconHtml}<span>${m.name} (Lv.${ms.level})</span></span>
            <span class="lc-tag ok">재고 ${ms.stock}잔</span>
          </div>
          <p class="lc-desc">${m.desc}</p>
          <div class="lc-meta">기본 판매 ${unitNormal}G → 재고 보유 시 <strong>2배 (${unitDouble}G)</strong></div>
          <div class="lc-btn-row">
            <button class="lc-btn" data-roast-menu="${m.id}" ${st.beans >= m.roastBeans ? '' : 'disabled'}>
              🫘 ${m.roastBeans} 로스팅 (+${m.batchStock}잔)
            </button>
            <button class="lc-btn alt" data-upgrade-menu="${m.id}" ${st.gold >= upCost ? '' : 'disabled'}>
              레시피 UP (🪙 ${upCost}G)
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
        State.save();
        AudioFX.coin();
        renderMenuModal();
        syncHud();
        showToast(`${m.icon} [${m.name}] 메뉴를 해금했어요! (첫 재고 3잔 포함)`);
      });
    });

    $('menuShopList').querySelectorAll('[data-roast-menu]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-roast-menu');
        const m = MENU_CATALOG.find((x) => x.id === id);
        const s = State.get();
        if (s.beans < m.roastBeans) return;
        s.beans -= m.roastBeans;
        s.menus[id].stock += m.batchStock;
        s.totalRoasts += 1;
        State.save();
        AudioFX.coin();
        renderMenuModal();
        syncHud();
        showToast(`☕ ${m.shortName} ${m.batchStock}잔 준비 완료! (판매가 2배 적용)`);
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
        State.save();
        AudioFX.coin();
        renderMenuModal();
        syncHud();
        showToast(`✨ ${m.shortName} 레시피 Lv.${ms.level} 달성!`);
      });
    });
  }

  // 4) 기록 & 진안군 랭킹 모달
  function renderRankingModal() {
    const st = State.get();
    const m = State.getMetrics();
    const myRankScore = m.interiorScore * 10 + st.highestStage * 120 + st.totalGuestsServed * 5;

    const board = [
      { name: '마이산 정상 로스터리', stage: 14, score: 6200 },
      { name: '용담호 노을 브런치', stage: 11, score: 4400 },
      { name: '진안읍 홍삼 다방', stage: 7, score: 2500 },
      { name: '운일암 벚꽃 테라스', stage: 4, score: 1150 },
      { name: '내 커피브루 매장 (나)', stage: st.highestStage, score: myRankScore, isMe: true }
    ].sort((a, b) => b.score - a.score);

    $('rankingContent').innerHTML = `
      <article class="list-card done">
        <div class="lc-top">
          <span class="lc-title">📊 내 커피브루 경영 기록</span>
          <span class="lc-tag ok">${m.cafeLevel.title}</span>
        </div>
        <div class="lc-meta">최고 스테이지: Stage ${st.highestStage}${st.endlessUnlocked ? ' (무한 해금!)' : ''} · 최대 콤보: x${st.bestCombo}</div>
        <div class="lc-desc">누적 접대 손님 ${st.totalGuestsServed}명 · 퍼즐 클리어 ${st.clearedStages}판 · 배치 가구 ${st.placedFurniture.length}개 · ♥ ${st.hearts}</div>
      </article>
      ${board
        .map(
          (row, idx) => `
          <article class="list-card ${row.isMe ? 'done' : ''}">
            <div class="lc-top">
              <span class="lc-title">#${idx + 1} ${row.name}</span>
              <span class="lc-tag ${row.isMe ? 'ok' : ''}">${row.score.toLocaleString()}점</span>
            </div>
            <div class="lc-desc">도달 스테이지: Stage ${row.stage}${row.stage > 10 ? ' · 무한' : ''}</div>
          </article>`
        )
        .join('')}
    `;
  }

  // ==================== 이벤트 연결 & 부트스트랩 ====================
  function bindEvents() {
    $('tabCafeBtn').addEventListener('click', () => { AudioFX.click(); switchTab('cafe'); });
    $('tabPuzzleBtn').addEventListener('click', () => { AudioFX.click(); switchTab('puzzle'); });
    $('goPuzzleBigBtn').addEventListener('click', () => { AudioFX.click(); switchTab('puzzle'); });

    $('muteBtn').addEventListener('click', () => {
      const st = State.get();
      st.muted = !st.muted;
      AudioFX.setMuted(st.muted);
      State.save();
      syncHud();
      if (!st.muted) AudioFX.click();
    });

    // 가이드 퀘스트 바 클릭 -> 완료 시 보상 지급, 미완료 시 안내 토스트
    $('questBar').addEventListener('click', () => {
      const q = State.getActiveQuest();
      if (!q) return;
      if (q.completed) {
        const st = State.get();
        st.claimedQuests[q.id] = true;
        st.beans += q.rewardBeans;
        st.gold += q.rewardGold;
        State.save();
        AudioFX.coin();
        flyRewards(q.rewardBeans, q.rewardGold);
        showToast(`🎁 목표 달성 보상! 🫘 +${q.rewardBeans} · 🪙 +${q.rewardGold}G`);
        syncHud();
      } else {
        AudioFX.click();
        showToast(`💡 ${q.hint}`);
      }
    });

    // 매장 액션 모달 오픈 & 카메라 원터치 컨트롤
    $('openBuildModalBtn').addEventListener('click', () => { AudioFX.click(); renderBuildModal(); openModal('buildModal'); });
    $('openExpandModalBtn').addEventListener('click', () => { AudioFX.click(); renderExpandModal(); openModal('expandModal'); });
    $('openFurnitureModalBtn').addEventListener('click', () => { AudioFX.click(); renderFurnitureModal(); openModal('furnitureModal'); });
    $('openMenuModalBtn').addEventListener('click', () => { AudioFX.click(); renderMenuModal(); openModal('menuModal'); });
    $('openRankingModalBtn').addEventListener('click', () => { AudioFX.click(); renderRankingModal(); openModal('rankingModal'); });

    $('camZoomInBtn').addEventListener('click', () => { AudioFX.click(); Cafe.zoomIn(); });
    $('camZoomOutBtn').addEventListener('click', () => { AudioFX.click(); Cafe.zoomOut(); });
    $('camResetBtn').addEventListener('click', () => { AudioFX.click(); Cafe.resetCameraView(false); });

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AudioFX.click();
        closeModal(btn.getAttribute('data-close-modal'));
      });
    });

    $('toggleGridMoveBtn').addEventListener('click', () => {
      AudioFX.click();
      Cafe.setDecorateMode(!Cafe.decorateMode);
    });
    $('autoArrangeBtn').addEventListener('click', () => {
      Cafe.autoArrangeBuildings();
    });
    $('exitDecorateBtn').addEventListener('click', () => {
      AudioFX.click();
      Cafe.setDecorateMode(false);
    });
    $('dispatchTruckBtn').addEventListener('click', () => Cafe.dispatchCoffeeTruck());

    // 퍼즐 모드 전환 & 스테이지 선택 & 보조 도구
    $('modeRelaxBtn').addEventListener('click', () => {
      const st = State.get();
      if (st.puzzleMode === 'relax') return;
      st.puzzleMode = 'relax';
      State.save();
      AudioFX.click();
      Puzzle.updateUI();
      showToast('🌿 여유 모드: 제한 시간 없이 편안하게 즐기세요 (기본 보상 1.0x)');
    });
    $('modeOpenRunBtn').addEventListener('click', () => {
      const st = State.get();
      if (st.puzzleMode === 'openRun') return;
      st.puzzleMode = 'openRun';
      State.save();
      AudioFX.click();
      Puzzle.startStage(Puzzle.board ? Puzzle.board.stageNum : st.currentStage);
      showToast('🔥 오픈런 모드: 시간 보너스 + 총 보상 1.35배!');
    });

    $('stageSelect').addEventListener('change', () => {
      const target = Number($('stageSelect').value) || 1;
      AudioFX.click();
      Puzzle.startStage(target);
    });

    $('hintBtn').addEventListener('click', () => Puzzle.useHint());
    $('shuffleBtn').addEventListener('click', () => Puzzle.useShuffle());
    $('restartPuzzleBtn').addEventListener('click', () => {
      AudioFX.click();
      Puzzle.startStage(Puzzle.board ? Puzzle.board.stageNum : State.get().currentStage);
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
    const st = State.load();
    AudioFX.setMuted(st.muted);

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

    // 오프라인 방치 수익 정산
    const awaySec = Math.floor((Date.now() - (st.lastSavedAt || Date.now())) / 1000);
    if (awaySec >= 30) {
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
      },
      onDecorateChange: syncDecorateBanner,
      onExpandSignClick: () => {
        const nextSpec = State.getNextDeckSpec();
        if (!nextSpec) return;
        if (State.get().gold >= nextSpec.cost) {
          Cafe.tryExpandDeck();
          syncHud();
        } else {
          AudioFX.click();
          renderExpandModal();
          openModal('expandModal');
          showToast(`🪙 ${nextSpec.gridSize}×${nextSpec.gridSize} 확장에 ${nextSpec.cost.toLocaleString()}G가 필요해요!`);
        }
      }
    });

    Puzzle.init(
      {
        boardViewport: $('boardViewport'),
        boardStageInner: $('boardStageInner'),
        tileGrid: $('tileGrid'),
        fxCanvas: $('puzzleFxCanvas'),
        stageBadge: $('puzzleStageBadge'),
        stageName: $('puzzleStageName'),
        stageSpec: $('puzzleStageSpec'),
        remainText: $('puzzleRemainText'),
        comboText: $('puzzleComboText'),
        timerBarWrap: $('timerBarWrap'),
        timerText: $('puzzleTimerText'),
        timerBarFill: $('timerBarFill'),
        comboBarFill: $('comboBarFill'),
        hintCount: $('hintCount'),
        shuffleCount: $('shuffleCount'),
        modeRelaxBtn: $('modeRelaxBtn'),
        modeOpenRunBtn: $('modeOpenRunBtn')
      },
      {
        onToast: showToast,
        onHudSync: syncHud,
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
          void stageNum;
        },
        onClear: (res) => {
          renderStageSelect();
          syncHud();
          flyRewards(res.totalBeans, res.totalGold);

          if (res.justUnlockedEndless) {
            showToast(`🎉 10단계 보상 획득! 🫘 +${res.totalBeans} · 🪙 +${res.totalGold}G`);
            setTimeout(() => openModal('endlessModal'), 360);
            return;
          }

          $('clearTitle').textContent = res.spec.isEndless
            ? `Stage ${res.clearedStage} · 무한 완료!`
            : `Stage ${res.clearedStage} 완료!`;
          $('clearSub').textContent = `"${res.spec.name}" · ${res.isOpenRun ? '오픈런 1.35x' : '여유 1.0x'} · 스테이지 ${res.spec.rewardMultiplier}x`;
          $('rwBase').textContent = `🫘 +${res.baseBeans} · 🪙 +${res.baseGold}G`;
          $('rwTime').textContent = res.isOpenRun
            ? `🫘 +${res.timeBeans} · 🪙 +${res.timeGold}G`
            : '여유 모드 (시간 제한 없음)';
          $('rwCombo').textContent = `🪙 +${res.comboGold}G (최대 x${res.maxCombo})`;
          $('rwTotal').textContent = `🫘 +${res.totalBeans} · 🪙 +${res.totalGold}G`;
          setTimeout(() => openModal('clearModal'), 340);
        }
      }
    );

    bindEvents();
    renderStageSelect();
    syncHud();
    syncDecorateBanner();

    // 커피부릉 쿨타임 1초마다 UI 갱신
    setInterval(syncTruckBar, 1000);
  }

  init();
})();
