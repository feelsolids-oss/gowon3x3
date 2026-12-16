// ============================================================================
// js/puzzle.js — 진안군 테마 사천성(짝맞추기) 퍼즐 엔진 & Canvas 연결선 FX
// ============================================================================

(function (global) {
  'use strict';

  const {
    GAME_CONFIG,
    ASSET_PATHS,
    TILE_THEMES,
    TILE_MAP,
    DRINK_TILE_IDS,
    getStageSpec,
    getStageGimmick
  } = global.CBConfig;
  const AudioFX = global.CBAudio;
  const State = global.CBState;

  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // ==================== 1. 사천성 경로 탐색 & 얼음/중력 교착 방지 알고리즘 ====================
  // grid[r][c]: 0(빈칸) 또는 { id, isGolden, isCapsule, isFrozen }
  function findPath(grid, r1, c1, r2, c2) {
    if (r1 === r2 && c1 === c2) return null;
    if (!grid[r1] || !grid[r2]) return null;
    const t1 = grid[r1][c1];
    const t2 = grid[r2][c2];
    if (!t1 || !t2) return null;
    if (t1.isFrozen || t2.isFrozen) return null;
    if (t1.id !== t2.id) return null;

    const H = grid.length;
    const W = grid[0].length;
    const DR = [-1, 0, 1, 0];
    const DC = [0, 1, 0, -1];

    const best = Array.from({ length: H }, () =>
      Array.from({ length: W }, () => [9, 9, 9, 9])
    );
    const buckets = [[], [], []];

    for (let d = 0; d < 4; d++) {
      const nr = r1 + DR[d];
      const nc = c1 + DC[d];
      if (nr < 0 || nr >= H || nc < 0 || nc >= W) continue;
      if ((nr === r2 && nc === c2) || grid[nr][nc] === 0) {
        best[nr][nc][d] = 0;
        buckets[0].push({ r: nr, c: nc, dir: d, turns: 0, corners: [[r1, c1]] });
      }
    }

    for (let t = 0; t <= 2; t++) {
      const q = buckets[t];
      let head = 0;
      while (head < q.length) {
        const cur = q[head++];
        if (cur.turns > best[cur.r][cur.c][cur.dir]) continue;
        if (cur.r === r2 && cur.c === c2) {
          return [...cur.corners, [r2, c2]];
        }
        for (let nd = 0; nd < 4; nd++) {
          if ((nd + 2) % 4 === cur.dir) continue;
          const nt = nd === cur.dir ? cur.turns : cur.turns + 1;
          if (nt > 2) continue;
          const nr = cur.r + DR[nd];
          const nc = cur.c + DC[nd];
          if (nr < 0 || nr >= H || nc < 0 || nc >= W) continue;
          const isTarget = nr === r2 && nc === c2;
          if (!isTarget && grid[nr][nc] !== 0) continue;

          if (nt < best[nr][nc][nd]) {
            best[nr][nc][nd] = nt;
            const nextCorners = nd === cur.dir ? cur.corners : [...cur.corners, [cur.r, cur.c]];
            buckets[nt].push({ r: nr, c: nc, dir: nd, turns: nt, corners: nextCorners });
          }
        }
      }
    }
    return null;
  }

  function findValidPair(grid, feverMode = false) {
    const byType = new Map();
    for (let r = 1; r < grid.length - 1; r++) {
      for (let c = 1; c < grid[0].length - 1; c++) {
        const cell = grid[r][c];
        if (!cell || cell.isFrozen) continue;
        if (!byType.has(cell.id)) byType.set(cell.id, []);
        byType.get(cell.id).push([r, c]);
      }
    }
    // 1순위: 항상 실제 보드 최신 좌표 기준 0~2회 꺾임(findPath) 연결 가능 쌍 탐색
    for (const [, list] of byType.entries()) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const [r1, c1] = list[i];
          const [r2, c2] = list[j];
          const path = findPath(grid, r1, c1, r2, c2);
          if (path) return { a: [r1, c1], b: [r2, c2], path };
        }
      }
    }
    // 2순위: 피버 타임이 실제로 활성 중이고 일반 경로 쌍이 없을 때만 피버 직선 쌍 허용
    if (feverMode) {
      for (const [, list] of byType.entries()) {
        if (list.length >= 2) {
          const [r1, c1] = list[0];
          const [r2, c2] = list[1];
          return { a: [r1, c1], b: [r2, c2], path: [[r1, c1], [r2, c2]] };
        }
      }
    }
    return null;
  }

  function findHintPair(grid, feverMode = false) {
    return findValidPair(grid, feverMode);
  }

  /**
   * 튜토리얼 Step 3 전용: 인접(0꺾임) 또는 1꺾임의 가장 직관적인 첫 매칭 쌍 탐색
   */
  function findEasiestTutorialPair(grid) {
    const byType = new Map();
    for (let r = 1; r < grid.length - 1; r++) {
      for (let c = 1; c < grid[0].length - 1; c++) {
        const cell = grid[r][c];
        if (!cell || cell.isFrozen) continue;
        if (!byType.has(cell.id)) byType.set(cell.id, []);
        byType.get(cell.id).push([r, c]);
      }
    }
    let best = null;
    let bestScore = Infinity;
    for (const [, list] of byType.entries()) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const [r1, c1] = list[i];
          const [r2, c2] = list[j];
          const path = findPath(grid, r1, c1, r2, c2);
          if (!path) continue;
          const turns = Math.max(0, path.length - 2);
          const dist = Math.abs(r1 - r2) + Math.abs(c1 - c2);
          const score = turns * 100 + dist;
          if (score < bestScore) {
            bestScore = score;
            best = { a: [r1, c1], b: [r2, c2], path };
          }
        }
      }
    }
    return best;
  }

  /**
   * 남은 타일 재셔플 + 얼음 교착 해동 + 20회 실패 시 강제 인접 스왑 안전장치
   */
  function ensurePlayableShuffle(grid) {
    const coords = [];
    const tiles = [];
    for (let r = 1; r < grid.length - 1; r++) {
      for (let c = 1; c < grid[0].length - 1; c++) {
        if (grid[r][c] !== 0) {
          coords.push([r, c]);
          tiles.push(grid[r][c]);
        }
      }
    }
    if (coords.length <= 1) return false;

    // 남은 타일이 6장 이하이면 남은 얼음을 자동으로 모두 해동!
    if (coords.length <= 6) {
      tiles.forEach((t) => { t.isFrozen = false; });
    }

    for (let attempt = 0; attempt < 20; attempt++) {
      shuffleArray(tiles);
      coords.forEach(([r, c], idx) => {
        grid[r][c] = tiles[idx];
      });
      if (findValidPair(grid)) return true;
    }

    // 얼음 때문에 유효 쌍이 나오지 않으면 얼어있는 타일 1쌍 이상을 해동해 플레이 보장
    const frozenTiles = tiles.filter((t) => t.isFrozen);
    if (frozenTiles.length > 0) {
      frozenTiles.forEach((t) => { t.isFrozen = false; });
      if (findValidPair(grid)) return true;
    }

    // 최후 안전장치: 해동된 동일 타일 1쌍을 인접한 두 칸으로 강제 스왑
    const unfrozenCoords = coords.filter(([r, c]) => !grid[r][c].isFrozen);
    if (unfrozenCoords.length >= 2) {
      const [r0, c0] = unfrozenCoords[0];
      const targetTile = grid[r0][c0];
      let partnerCoord = null;
      for (let i = 1; i < unfrozenCoords.length; i++) {
        const [rr, cc] = unfrozenCoords[i];
        if (grid[rr][cc].id === targetTile.id) {
          partnerCoord = [rr, cc];
          break;
        }
      }
      if (partnerCoord) {
        const dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]];
        for (const [dr, dc] of dirs) {
          const nr = r0 + dr;
          const nc = c0 + dc;
          if (nr >= 1 && nr < grid.length - 1 && nc >= 1 && nc < grid[0].length - 1) {
            const [pr, pc] = partnerCoord;
            const tmp = grid[nr][nc];
            grid[nr][nc] = grid[pr][pc];
            grid[pr][pc] = tmp;
            if (findValidPair(grid)) return true;
          }
        }
      }
    }
    return !!findValidPair(grid);
  }

  function createBoard(stageNum) {
    const spec = getStageSpec(stageNum);
    const gimmick = getStageGimmick(stageNum);
    const gmCfg = GAME_CONFIG.PUZZLE_GIMMICKS;
    const { rows, cols, tileTypes } = spec;
    const totalTiles = rows * cols;
    const pairCount = totalTiles / 2;
    const typeCount = Math.min(tileTypes, TILE_THEMES.length, pairCount);
    // 현재 계절 보너스 패(1~2종)를 최우선 포함하고, 이어서 진안 대표 캐릭터 패(김정훈·김정효·힙망이·빠망이)를 우선 배정
    const seasonInfo =
      global.CBSeasonTheme && typeof global.CBSeasonTheme.getActiveSeason === 'function'
        ? global.CBSeasonTheme.getActiveSeason()
        : null;
    const seasonIds = seasonInfo && Array.isArray(seasonInfo.bonusTileIds) ? seasonInfo.bonusTileIds : [];
    const baseFeaturedIds = ['kim_junghoon', 'kim_junghyo', 'hipmangi', 'ppamangi'];
    const priorityIds = [...new Set([...seasonIds, ...baseFeaturedIds])];
    const priorityThemes = priorityIds.map((id) => TILE_MAP[id]).filter(Boolean);
    const otherThemes = shuffleArray(TILE_THEMES.filter((t) => !priorityIds.includes(t.id)));
    const chosen =
      typeCount >= priorityThemes.length
        ? shuffleArray([...priorityThemes, ...otherThemes.slice(0, typeCount - priorityThemes.length)])
        : shuffleArray([
            ...priorityThemes.slice(0, typeCount),
            ...otherThemes.slice(0, Math.max(0, typeCount - priorityThemes.length))
          ]).slice(0, typeCount);

    // 쌍 단위로 타일 객체 생성 -> 황금 타일 2쌍 & 럭키 캡슐 타일(50% 확률) & 얼음 타일(2~3쌍) 부여
    const pairs = [];
    for (let i = 0; i < pairCount; i++) {
      const t = chosen[i % chosen.length];
      pairs.push([
        { id: t.id, isGolden: false, isCapsule: false, isFrozen: false },
        { id: t.id, isGolden: false, isCapsule: false, isFrozen: false }
      ]);
    }

    const pairIndices = shuffleArray(pairs.map((_, i) => i));
    let cursor = 0;

    // 1) 황금 보너스 타일 쌍 (기본 2쌍)
    const goldenCount = Math.min(gmCfg.goldenPairsPerStage || 2, pairs.length);
    for (let k = 0; k < goldenCount && cursor < pairIndices.length; k++, cursor++) {
      const [a, b] = pairs[pairIndices[cursor]];
      a.isGolden = true;
      b.isGolden = true;
    }

    // 2) 럭키 캡슐 타일 쌍 (확률 50%, 1쌍)
    if (Math.random() < (gmCfg.capsulePairChance || 0.5) && cursor < pairIndices.length) {
      const [a, b] = pairs[pairIndices[cursor++]];
      a.isCapsule = true;
      b.isCapsule = true;
    }

    // 3) 얼음 스테이지: 튜토리얼(Stage 9)은 얼음 1쌍만 가볍게 체험, 무한 모드는 2~3쌍 동결
    if (gimmick.type === 'ice') {
      const isTutorialIce = stageNum <= GAME_CONFIG.basicStageCount;
      const minIce = isTutorialIce ? 1 : (gmCfg.icePairsMin || 2);
      const maxIce = isTutorialIce ? 1 : (gmCfg.icePairsMax || 3);
      const iceCount = Math.min(
        Math.max(1, Math.floor(pairCount / 4)),
        minIce + Math.floor(Math.random() * (maxIce - minIce + 1))
      );
      for (let k = 0; k < iceCount && cursor < pairIndices.length; k++, cursor++) {
        const [a, b] = pairs[pairIndices[cursor]];
        a.isFrozen = true;
        b.isFrozen = true;
      }
    }

    const pool = [];
    pairs.forEach(([a, b]) => pool.push(a, b));
    shuffleArray(pool);

    // (R+2) x (C+2), 빈칸은 0
    const grid = Array.from({ length: rows + 2 }, () => Array(cols + 2).fill(0));
    let idx = 0;
    for (let r = 1; r <= rows; r++) {
      for (let c = 1; c <= cols; c++) {
        grid[r][c] = pool[idx++];
      }
    }

    if (!findValidPair(grid)) {
      ensurePlayableShuffle(grid);
    }

    return {
      stageNum,
      spec,
      gimmick,
      rows,
      cols,
      grid,
      totalTiles,
      remainingTiles: totalTiles
    };
  }

  // ==================== 2. 퍼즐 컨트롤러 & 피버/중력/얼음/FX ====================
  const PuzzleController = {
    dom: null,
    callbacks: null,
    board: null,
    boardGeneration: 0,
    fxGeneration: 0,
    selected: null,
    isLocked: false,
    paused: true,
    hintsLeft: GAME_CONFIG.initialHints,
    shufflesLeft: GAME_CONFIG.initialShuffles,
    timeLimitSec: 120,
    timeLeftSec: 120,
    ddaActive: false,
    combo: 0,
    maxCombo: 1,
    comboExpiresAt: 0,
    // 7콤보 피버 타임 상태
    feverActive: false,
    feverUntil: 0,
    feverBonusGoldTotal: 0,
    tileW: 54,
    tileH: 58,
    tileGap: 5,
    fxRaf: null,
    tickHandle: null,

    init(domRefs, callbacks) {
      this.dom = domRefs;
      this.callbacks = callbacks;
      this.tickHandle = setInterval(() => this.onTick(), 100);
      if (State.TileAtlas) {
        State.TileAtlas.preloadAll();
        State.TileAtlas.onUpdate(() => this.refreshTileIcons());
      }
      window.addEventListener('resize', () => {
        if (this.board && !this.paused) this.fitBoardSize();
      });
    },

    refreshTileIcons() {
      if (!this.dom || !this.dom.tileGrid) return;
      if (global.CBSvgAssets && typeof global.CBSvgAssets.getTileSvg === 'function') return;
      if (!State.TileAtlas) return;
      this.dom.tileGrid.querySelectorAll('.tile-btn[data-tile-id]').forEach((btn) => {
        const id = btn.dataset.tileId;
        const dataUrl = State.TileAtlas.getDataUrl(id);
        if (!dataUrl) return;
        const artWrap = btn.querySelector('.tile-art');
        if (!artWrap || artWrap.dataset.atlasApplied === '1') return;
        const theme = TILE_MAP[id];
        artWrap.innerHTML = '';
        const imgEl = document.createElement('img');
        imgEl.decoding = 'async';
        imgEl.src = dataUrl;
        imgEl.alt = theme ? theme.name : id;
        imgEl.className = 'tile-png';
        artWrap.appendChild(imgEl);
        artWrap.dataset.atlasApplied = '1';
      });
    },

    setPaused(flag) {
      this.paused = flag;
      if (global.CBAudio && typeof global.CBAudio.setFeverTempo === 'function') {
        global.CBAudio.setFeverTempo(Boolean(!flag && this.feverActive));
      }
      if (!flag) {
        // 일시정지(로비·모달) 복귀 직후에는 무조작 자동 힌트 카운트를 새로 시작
        this.lastTouchAt = Date.now();
        this.lastMatchAt = Math.max(this.lastMatchAt || 0, this.lastTouchAt);
        if (!this.board) {
          this.startStage(State.get().currentStage);
        } else {
          this.fitBoardSize();
          if (this.tutorialCoachActive) {
            this.drawTutorialCoachPathLoop();
          }
        }
      }
    },

    startStage(stageNum) {
      const st = State.get();
      st.currentStage = stageNum;
      State.save();

      this.boardGeneration = (this.boardGeneration || 0) + 1;
      this.board = createBoard(stageNum);
      const spec = this.board.spec;

      // DDA 체크: 동일 스테이지 2회 연속 시간초과 시 +15초 보너스 자동 부여 (시간 제한 없는 초반 스테이지 제외)
      this.noTimer = Boolean(spec.noTimer);
      this.ddaActive =
        !this.noTimer &&
        st.puzzleMode === 'openRun' &&
        st.ddaStage === stageNum &&
        st.ddaConsecutiveFails >= GAME_CONFIG.ddaFailThreshold;

      const isTutorialStage = !spec.isEndless;
      this.timeLimitSec = this.noTimer ? 0 : spec.timeLimitSec + (this.ddaActive ? GAME_CONFIG.ddaBonusSec : 0);
      this.timeLeftSec = this.timeLimitSec;
      this.hintsLeft = isTutorialStage ? (GAME_CONFIG.tutorialHints || 5) : GAME_CONFIG.initialHints;
      this.shufflesLeft = isTutorialStage ? (GAME_CONFIG.tutorialShuffles || 3) : GAME_CONFIG.initialShuffles;
      this.lastMatchAt = Date.now();
      this.lastTouchAt = Date.now();
      this.stagePlaySec = 0;
      this.hintNudged = false;
      this.activeHint = null;
      this.tutorialCoachActive = false;
      if (this.dom && this.dom.hintBtn) this.dom.hintBtn.classList.remove('is-nudge');
      if (this.dom && this.dom.tileGrid) this.dom.tileGrid.classList.remove('has-hint-dim');
      this.selected = null;
      this.isLocked = false;
      this.combo = 0;
      this.feverCharge = 0;
      this.seasonScoreBonus = 0;
      this.seasonComboGoldBonus = 0;
      this.maxCombo = 1;
      this.comboExpiresAt = 0;
      this.feverActive = false;
      this.feverUntil = 0;
      this.feverBonusGoldTotal = 0;
      this.syncFeverVisual();

      this.clearFxCanvas();
      this.renderBoard();
      this.updateUI();
      // Stage 1: 글자 설명 없이 첫 번째 매칭 가능 쌍 위에 손가락 터치 가이드 애니메이션 표시
      if (stageNum === 1) {
        this.activateTutorialFirstPairCoach();
      }
      if (this.callbacks.onStageReady) this.callbacks.onStageReady(this.board, this.ddaActive);
    },

    syncFeverVisual() {
      if (this.dom && this.dom.boardViewport) {
        this.dom.boardViewport.classList.toggle('is-fever', this.feverActive);
      }
      if (this.dom && this.dom.feverBanner) {
        this.dom.feverBanner.classList.toggle('hidden', !this.feverActive);
        if (this.feverActive) {
          const left = Math.max(0, (this.feverUntil - Date.now()) / 1000).toFixed(1);
          this.dom.feverBanner.innerHTML = `<span class="fever-badge-main">🔥 FEVER x2! 🔥</span><small class="fever-badge-sub">${left}초</small>`;
        }
      }
      // 피버 중에는 BGM 템포를 경쾌하게 (종료·일시정지 시 원래 템포 복귀)
      if (global.CBAudio && typeof global.CBAudio.setFeverTempo === 'function') {
        global.CBAudio.setFeverTempo(Boolean(this.feverActive && !this.paused));
      }
    },

    // 화면 흔들림·진동 효과 (설정에서 OFF 가능)
    isMotionFxOn() {
      return !State.isMotionFxOn || State.isMotionFxOn();
    },

    vibrate(pattern) {
      if (!this.isMotionFxOn()) return;
      // 사용자가 화면을 한 번이라도 터치한 뒤에만 진동 (브라우저 차단 경고 방지)
      if (typeof navigator !== 'undefined' && navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
      } catch {
        // ignore
      }
    },

    shakeBoard(strong = false) {
      if (!this.isMotionFxOn() || !this.dom || !this.dom.boardViewport) return;
      const el = this.dom.boardViewport;
      el.classList.remove('fx-shake', 'fx-shake-strong');
      void el.offsetWidth;
      el.classList.add(strong ? 'fx-shake-strong' : 'fx-shake');
      clearTimeout(this._shakeTimer);
      this._shakeTimer = setTimeout(() => el.classList.remove('fx-shake', 'fx-shake-strong'), strong ? 420 : 260);
    },

    // 패 제거 순간 원두·별빛 파티클 (보드 위 DOM 파티클, 동시 최대 70개)
    spawnMatchParticles(btnList, combo = 1) {
      const host = this.dom && this.dom.boardStageInner;
      if (!host) return;
      const existing = host.querySelectorAll('.fx-particle').length;
      if (existing > 70) return;
      const hostRect = host.getBoundingClientRect();
      const perTile = Math.min(9, 5 + Math.floor(combo / 2));
      const glyphs = this.feverActive ? ['✨', '🫘', '⭐', '🔥'] : ['🫘', '✨', '🫘', '⭐'];
      btnList.forEach((btn) => {
        if (!btn) return;
        const r = btn.getBoundingClientRect();
        const cx = r.left - hostRect.left + r.width / 2;
        const cy = r.top - hostRect.top + r.height / 2;
        for (let i = 0; i < perTile; i++) {
          const p = document.createElement('span');
          p.className = 'fx-particle';
          p.textContent = glyphs[i % glyphs.length];
          const ang = (Math.PI * 2 * i) / perTile + Math.random() * 0.8;
          const dist = 26 + Math.random() * 38 + Math.min(combo, 10) * 2;
          p.style.left = `${cx}px`;
          p.style.top = `${cy}px`;
          p.style.setProperty('--dx', `${Math.cos(ang) * dist}px`);
          p.style.setProperty('--dy', `${Math.sin(ang) * dist - 14}px`);
          p.style.setProperty('--rot', `${Math.round(Math.random() * 280 - 140)}deg`);
          p.style.fontSize = `${Math.round(11 + Math.random() * 8)}px`;
          host.appendChild(p);
          setTimeout(() => p.remove(), 780);
        }
      });
    },

    // 계절 보너스 패 매칭 전용: 계절 파티클(꽃잎·물방울·단풍·눈송이) + '+3초!' / 'x1.5' 플로팅 팝업
    spawnSeasonBonusFx(btnList, season, popupLabel) {
      const host = this.dom && this.dom.boardStageInner;
      if (!host || !season) return;
      const hostRect = host.getBoundingClientRect();
      const glyphs = Array.isArray(season.fxGlyphs) && season.fxGlyphs.length ? season.fxGlyphs : [season.icon || '✨'];
      const validBtns = (btnList || []).filter(Boolean);
      validBtns.forEach((btn, idx) => {
        const r = btn.getBoundingClientRect();
        const cx = r.left - hostRect.left + r.width / 2;
        const cy = r.top - hostRect.top + r.height / 2;
        for (let i = 0; i < 5; i++) {
          const sp = document.createElement('span');
          sp.className = 'fx-particle is-season-fx';
          sp.textContent = glyphs[i % glyphs.length];
          const ang = (Math.PI * 2 * i) / 5 + Math.random() * 0.6;
          const dist = 30 + Math.random() * 34;
          sp.style.left = `${cx}px`;
          sp.style.top = `${cy}px`;
          sp.style.setProperty('--dx', `${Math.cos(ang) * dist}px`);
          sp.style.setProperty('--dy', `${Math.sin(ang) * dist - 18}px`);
          sp.style.setProperty('--rot', `${Math.round(Math.random() * 220 - 110)}deg`);
          sp.style.fontSize = `${Math.round(14 + Math.random() * 6)}px`;
          host.appendChild(sp);
          setTimeout(() => sp.remove(), 860);
        }
        // 두 번째(마지막 클릭한) 타일 자리에 선명한 팝업 텍스트('+3초!', 'x1.5' 등) 표시
        if (idx === validBtns.length - 1 && popupLabel) {
          const pop = document.createElement('span');
          pop.className = `season-match-pop is-${season.id || 'winter'}`;
          pop.textContent = popupLabel;
          pop.style.left = `${Math.max(46, Math.min(hostRect.width - 46, cx))}px`;
          pop.style.top = `${Math.max(20, cy - 6)}px`;
          host.appendChild(pop);
          setTimeout(() => pop.remove(), 980);
        }
      });
    },

    // 퍼즐 상단 '오늘의 계절 버프' 알약 배너 & 보드 내 시즌 패 강조 동기화
    syncSeasonBanner() {
      const bannerEl = this.dom && (this.dom.seasonBuffBanner || document.getElementById('puzzleSeasonBuffBanner'));
      const ST = global.CBSeasonTheme;
      if (!ST || typeof ST.getActiveSeason !== 'function') return;
      const s = ST.getActiveSeason();
      if (bannerEl) {
        bannerEl.dataset.season = s.id;
        const previewBadge = s.isPreview ? '<em class="psb-preview-tag">미리보기</em>' : '';
        bannerEl.innerHTML = `<span class="psb-text">${s.bannerText}</span>${previewBadge}`;
      }
      if (this.dom && this.dom.tileGrid) {
        this.dom.tileGrid.querySelectorAll('.tile-btn[data-tile-id]').forEach((btn) => {
          const isBonus = ST.isSeasonBonusTile(btn.dataset.tileId);
          btn.classList.toggle('is-season-bonus', isBonus);
          let tag = btn.querySelector('.tile-season-tag');
          const hasSpecial = btn.classList.contains('is-golden') || btn.classList.contains('is-capsule');
          if (isBonus && !hasSpecial) {
            if (!tag) {
              tag = document.createElement('span');
              tag.className = 'tile-season-tag';
              tag.setAttribute('aria-hidden', 'true');
              btn.appendChild(tag);
            }
            tag.textContent = s.icon;
          } else if (tag) {
            tag.remove();
          }
        });
      }
    },

    fitBoardSize() {
      if (!this.board) return;
      const isNarrow = window.innerWidth <= 430;
      // 초반(Stage 1~4) 소형 보드: 화면 컨테이너 크기에 비례해 패·일러스트·글씨를 크게 확대 (어린이·고령층 시인성)
      const isBig = Boolean(this.board.spec && this.board.spec.earlyBigTiles);
      this.tileGap = isNarrow ? (this.board.cols >= 6 ? 3 : 4) : (isBig ? 8 : 5);
      if (isBig && this.board.cols <= 5) this.tileGap = isNarrow ? 7 : 10;

      const vpEl = this.dom.boardViewport;
      const innerPad = isNarrow ? 12 : 16;
      const vpW = Math.min(vpEl.clientWidth || window.innerWidth - 12, isBig ? 640 : 520) - innerPad;
      const measuredH = vpEl.clientHeight > 140 ? vpEl.clientHeight - innerPad : Math.max(300, window.innerHeight - 190);
      const vpH = Math.max(200, measuredH);

      const baseCap = this.board.cols <= 4 ? 92 : this.board.cols === 5 ? 78 : 70;
      const maxCap = isBig ? (this.board.cols <= 4 ? 168 : this.board.cols === 5 ? 138 : 104) : baseCap;
      const byW = Math.floor((vpW - (this.board.cols - 1) * this.tileGap) / this.board.cols);
      const byH = Math.floor((vpH - (this.board.rows - 1) * this.tileGap) / this.board.rows);

      // 가로 폭을 최대한 활용해 6×8 무한 보드에서도 큼직한 타일 면적을 확보!
      this.tileW = Math.max(36, Math.min(maxCap, byW, Math.floor(byH * 1.06)));
      this.tileH = Math.max(40, Math.min(maxCap + 8, Math.round(this.tileW * 1.13), byH));

      const gridEl = this.dom.tileGrid;
      gridEl.style.setProperty('--tile-w', `${this.tileW}px`);
      gridEl.style.setProperty('--tile-h', `${this.tileH}px`);
      gridEl.style.setProperty('--tile-gap', `${this.tileGap}px`);
      // 타일 폭에 비례한 라벨 글자 크기 / 테두리 두께 (큰 타일일수록 글씨도 함께 확대)
      gridEl.style.setProperty('--tile-label-fs', `${Math.max(11, Math.min(26, Math.round(this.tileW * 0.17)))}px`);
      gridEl.style.setProperty('--tile-label-fs-long', `${Math.max(10, Math.min(22, Math.round(this.tileW * 0.14)))}px`);
      gridEl.classList.toggle('is-big-tiles', isBig && this.tileW >= 64);
      gridEl.style.gridTemplateColumns = `repeat(${this.board.cols}, ${this.tileW}px)`;
      this.resizeFxCanvas();
    },

    resizeFxCanvas() {
      const rect = this.dom.boardStageInner.getBoundingClientRect();
      const canvas = this.dom.fxCanvas;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
    },

    clearFxCanvas() {
      if (this.fxRaf) cancelAnimationFrame(this.fxRaf);
      const canvas = this.dom.fxCanvas;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    },

    renderBoard(animMap = null) {
      if (!this.board) return;
      this.fitBoardSize();
      const gridEl = this.dom.tileGrid;
      gridEl.innerHTML = '';

      for (let r = 1; r <= this.board.rows; r++) {
        for (let c = 1; c <= this.board.cols; c++) {
          const cell = document.createElement('div');
          cell.className = 'tile-cell';

          const tile = this.board.grid[r][c];
          if (tile) {
            const id = tile.id;
            const theme = TILE_MAP[id];
            const btn = document.createElement('button');
            btn.className = 'tile-btn';
            if (tile.isGolden) btn.classList.add('is-golden');
            if (tile.isCapsule) btn.classList.add('is-capsule');
            if (tile.isFrozen) btn.classList.add('is-frozen');
            btn.style.setProperty('--t-bg', theme.bg);
            btn.style.setProperty('--t-border', theme.border);
            btn.dataset.r = r;
            btn.dataset.c = c;
            btn.dataset.tileId = id;
            btn.setAttribute('aria-label', `${theme.name}${tile.isFrozen ? ' (얼음)' : ''}`);

            // 중력 이동 애니메이션 (아래/왼쪽으로 부드럽게 '툭!' 이동)
            if (animMap) {
              const delta = animMap.get(`${r},${c}`);
              if (delta && (delta.dx !== 0 || delta.dy !== 0)) {
                btn.style.setProperty('--shift-x', `${delta.dx * (this.tileW + this.tileGap)}px`);
                btn.style.setProperty('--shift-y', `${delta.dy * (this.tileH + this.tileGap)}px`);
                btn.classList.add('gravity-shift');
              }
            }

            // 1순위: 모듈형 고시인성 커스텀 SVG 벡터 일러스트(OS 편차 0%, 60fps 즉시 렌더) -> 2순위: 기본 내장 SVG
            const svgWrap = document.createElement('span');
            svgWrap.className = 'tile-art';
            const SvgLib = global.CBSvgAssets;
            const customSvg = SvgLib && typeof SvgLib.getTileSvg === 'function' ? SvgLib.getTileSvg(id) : '';

            if (customSvg) {
              svgWrap.innerHTML = customSvg;
            } else {
              svgWrap.innerHTML = theme.svg;
            }
            btn.appendChild(svgWrap);

            // 황금 / 럭키 캡슐 커스텀 SVG 미니 배지
            if (tile.isGolden) {
              const badge = document.createElement('span');
              badge.className = 'tile-special-badge golden-badge';
              const gSvg = SvgLib && SvgLib.getIcon ? SvgLib.getIcon('badge_golden') : '';
              if (gSvg) badge.innerHTML = gSvg;
              else badge.textContent = '👑';
              btn.appendChild(badge);
            } else if (tile.isCapsule) {
              const badge = document.createElement('span');
              badge.className = 'tile-special-badge capsule-badge';
              const cSvg = SvgLib && SvgLib.getIcon ? SvgLib.getIcon('badge_capsule') : '';
              if (cSvg) badge.innerHTML = cSvg;
              else badge.textContent = '🎰';
              btn.appendChild(badge);
            } else if (global.CBSeasonTheme && global.CBSeasonTheme.isSeasonBonusTile(id)) {
              const sTag = document.createElement('span');
              sTag.className = 'tile-season-tag';
              sTag.setAttribute('aria-hidden', 'true');
              sTag.textContent = global.CBSeasonTheme.getActiveSeason().icon;
              btn.appendChild(sTag);
            }
            if (global.CBSeasonTheme && global.CBSeasonTheme.isSeasonBonusTile(id)) {
              btn.classList.add('is-season-bonus');
            }

            // 반투명 하늘색 얼음 코팅 오버레이
            if (tile.isFrozen) {
              const ice = document.createElement('span');
              ice.className = 'tile-ice-overlay';
              ice.textContent = '❄️';
              btn.appendChild(ice);
            }

            const cap = document.createElement('span');
            cap.className = theme.shortName && theme.shortName.length >= 6 ? 'tile-label is-long-6' : 'tile-label';
            cap.textContent = theme.shortName;
            btn.appendChild(cap);

            // 스마트폰 0ms 즉각 터치 반응(pointerdown) + 미세 미끄러짐 씹힘 방지 + 키보드 접근성 click 폴백
            let lastPointerDownAt = 0;
            btn.addEventListener('pointerdown', (e) => {
              if (e.button && e.button !== 0) return;
              lastPointerDownAt = performance.now();
              e.preventDefault();
              this.onTileClick(r, c, btn);
            });
            btn.addEventListener('click', () => {
              if (performance.now() - lastPointerDownAt < 500) return;
              this.onTileClick(r, c, btn);
            });
            cell.appendChild(btn);
          }
          gridEl.appendChild(cell);
        }
      }
      requestAnimationFrame(() => {
        this.resizeFxCanvas();
        if (this.activeHint) {
          this.applyActiveHintDom(false, false);
        }
      });
    },

    getTileBtn(r, c) {
      return this.dom.tileGrid.querySelector(`.tile-btn[data-r="${r}"][data-c="${c}"]`);
    },

    releaseHintDim() {
      if (this.dom && this.dom.tileGrid) {
        this.dom.tileGrid.classList.remove('has-hint-dim');
      }
    },

    clearHints() {
      if (this.hintClearTimer) {
        clearTimeout(this.hintClearTimer);
        this.hintClearTimer = null;
      }
      this.activeHint = null;
      this.releaseHintDim();
      if (!this.dom || !this.dom.tileGrid) return;
      this.dom.tileGrid.querySelectorAll('.tile-btn.hinted, .tile-btn.hint-active').forEach((b) => {
        b.classList.remove('hinted', 'hint-active', 'is-auto-hint', 'is-tutorial-coach', 'hint-re-shake');
        const hb = b.querySelector('.tile-hint-badge');
        if (hb) hb.remove();
      });
    },

    // 현재 activeHint 타일 2장이 아직 보드 위에 살아 있고 연결 가능한지 재확인 (중력 이동 시 새 좌표까지 추적!)
    isActiveHintStillValid() {
      if (!this.board || !this.activeHint) return false;
      const { tileA, tileB } = this.activeHint;
      let posA = null;
      let posB = null;
      for (let r = 1; r <= this.board.rows; r++) {
        for (let c = 1; c <= this.board.cols; c++) {
          const cell = this.board.grid[r][c];
          if (!cell) continue;
          if (cell === tileA) posA = [r, c];
          else if (cell === tileB) posB = [r, c];
        }
      }
      if (!posA || !posB) {
        this.clearHints();
        return false;
      }
      const cA = this.board.grid[posA[0]][posA[1]];
      const cB = this.board.grid[posB[0]][posB[1]];
      if (!cA || !cB || cA.isFrozen || cB.isFrozen || cA.id !== cB.id) {
        this.clearHints();
        return false;
      }
      const [r1, c1] = posA;
      const [r2, c2] = posB;
      const isFeverNow = this.feverActive && Date.now() < this.feverUntil;
      const normalPath = findPath(this.board.grid, r1, c1, r2, c2);
      const path = normalPath || (isFeverNow ? [posA, posB] : null);
      if (!path) {
        this.clearHints();
        return false;
      }
      this.activeHint.a = posA;
      this.activeHint.b = posB;
      this.activeHint.path = path;
      return true;
    },

    applyActiveHintDom(withDim = false, withShake = false) {
      if (!this.dom || !this.dom.tileGrid) return;
      this.dom.tileGrid.querySelectorAll('.tile-btn.hinted').forEach((b) => {
        b.classList.remove('hinted', 'is-auto-hint', 'is-tutorial-coach', 'hint-re-shake');
        const hb = b.querySelector('.tile-hint-badge');
        if (hb) hb.remove();
      });

      if (!this.isActiveHintStillValid()) {
        this.releaseHintDim();
        return;
      }

      const { a, b, isManual, isTutorial } = this.activeHint;
      [a, b].forEach(([rr, cc]) => {
        const btn = this.getTileBtn(rr, cc);
        if (!btn) return;
        btn.classList.add('hinted', 'hint-active');
        btn.classList.toggle('is-auto-hint', !isManual && !isTutorial);
        btn.classList.toggle('is-tutorial-coach', Boolean(isTutorial));
        if (!btn.querySelector('.tile-hint-badge')) {
          const badge = document.createElement('span');
          badge.className = isTutorial ? 'tile-hint-badge is-tutorial-finger' : 'tile-hint-badge';
          badge.setAttribute('aria-hidden', 'true');
          badge.textContent = isTutorial ? '👆' : '💡';
          btn.appendChild(badge);
        }
        if (withShake) {
          btn.classList.remove('hint-re-shake');
          void btn.offsetWidth;
          btn.classList.add('hint-re-shake');
        }
      });

      this.dom.tileGrid.classList.toggle('has-hint-dim', Boolean(withDim && isManual));
    },

    // 얼음 해동 처리 (인접 4방향, 피버 중에는 대각선 포함 8방향 해동!)
    thawAdjacentIce(coordsPair, isFever) {
      const dirs = isFever
        ? [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]]
        : [[-1, 0], [1, 0], [0, -1], [0, 1]];
      const thawed = [];
      const seen = new Set();

      coordsPair.forEach(([r, c]) => {
        dirs.forEach(([dr, dc]) => {
          const nr = r + dr;
          const nc = c + dc;
          const key = `${nr},${nc}`;
          if (seen.has(key)) return;
          if (nr < 1 || nr > this.board.rows || nc < 1 || nc > this.board.cols) return;
          const cell = this.board.grid[nr][nc];
          if (cell && cell.isFrozen) {
            seen.add(key);
            cell.isFrozen = false;
            thawed.push([nr, nc]);
          }
        });
      });

      // 안전장치: 남은 타일이 6장 이하이면 모든 남은 얼음을 자동 해동
      if (this.board.remainingTiles <= 6) {
        for (let r = 1; r <= this.board.rows; r++) {
          for (let c = 1; c <= this.board.cols; c++) {
            const cell = this.board.grid[r][c];
            if (cell && cell.isFrozen) {
              cell.isFrozen = false;
              thawed.push([r, c]);
            }
          }
        }
      }

      if (thawed.length > 0) {
        AudioFX.iceShatter();
        thawed.forEach(([tr, tc]) => {
          const b = this.getTileBtn(tr, tc);
          if (b) {
            b.classList.remove('is-frozen');
            b.classList.add('ice-thaw-pop');
            const ov = b.querySelector('.tile-ice-overlay');
            if (ov) ov.remove();
            setTimeout(() => b.classList.remove('ice-thaw-pop'), 350);
          }
        });
      }
      return thawed;
    },

    // 중력 밀림 (아래로 / 왼쪽으로) 적용 후 이동량 맵 반환
    applyGravity(type) {
      const animMap = new Map();
      let moved = false;
      const { rows, cols, grid } = this.board;

      if (type === 'gravity_down') {
        for (let c = 1; c <= cols; c++) {
          let writeR = rows;
          for (let r = rows; r >= 1; r--) {
            if (grid[r][c] !== 0) {
              if (r !== writeR) {
                grid[writeR][c] = grid[r][c];
                grid[r][c] = 0;
                animMap.set(`${writeR},${c}`, { dx: 0, dy: r - writeR });
                moved = true;
              }
              writeR--;
            }
          }
        }
      } else if (type === 'gravity_left') {
        for (let r = 1; r <= rows; r++) {
          let writeC = 1;
          for (let c = 1; c <= cols; c++) {
            if (grid[r][c] !== 0) {
              if (c !== writeC) {
                grid[r][writeC] = grid[r][c];
                grid[r][c] = 0;
                animMap.set(`${r},${writeC}`, { dx: c - writeC, dy: 0 });
                moved = true;
              }
              writeC++;
            }
          }
        }
      }

      if (moved) AudioFX.gravityThud();
      return moved ? animMap : null;
    },

    onTileClick(r, c, btn) {
      if (this.isLocked || this.paused || !this.board) return;
      if (btn && btn.dataset.matched === '1') return;
      const clickedTile = this.board.grid[r][c];
      if (!clickedTile) return;
      // 무조작 자동 힌트 타이머 리셋 (패를 만질 때마다 5초 카운트 재시작)
      this.lastTouchAt = Date.now();
      const ah = this.activeHint;
      if (ah && !ah.isManual && !ah.isTutorial && clickedTile !== ah.tileA && clickedTile !== ah.tileB) {
        this.clearHints();
      }
      // 타일 터치 시 주변 디밍은 즉시 부드럽게 해제하되, 힌트 타일 2장의 발광 테두리·배지는 제거될 때까지 유지!
      this.releaseHintDim();

      // 얼음에 갇힌 타일은 직접 선택 불가
      if (clickedTile.isFrozen) {
        AudioFX.wrong();
        btn.classList.add('wrong');
        setTimeout(() => btn.classList.remove('wrong'), 260);
        if (this.callbacks.onToast) {
          this.callbacks.onToast('❄️ 얼음에 갇힌 타일이에요! 주변 타일을 맞춰 얼음을 먼저 녹여주세요.');
        }
        return;
      }

      if (this.selected && this.selected[0] === r && this.selected[1] === c) {
        btn.classList.remove('selected');
        this.selected = null;
        AudioFX.click();
        return;
      }

      if (!this.selected) {
        this.selected = [r, c];
        btn.classList.add('selected');
        AudioFX.click();
        return;
      }

      const [r1, c1] = this.selected;
      const tile1 = this.board.grid[r1][c1];
      const btn1 = this.getTileBtn(r1, c1);
      const isFeverNow = this.feverActive && Date.now() < this.feverUntil;

      // 피버 타임 6초 중에는 장애물이 가로막고 있어도 얼음이 아닌 같은 그림 2개면 무지개 번개로 즉시 매칭!
      let path = findPath(this.board.grid, r1, c1, r, c);
      let isFeverBypass = false;
      if (!path && isFeverNow && tile1 && !tile1.isFrozen && tile1.id === clickedTile.id) {
        path = [[r1, c1], [r, c]];
        isFeverBypass = true;
      }

      if (path) {
        const gType = this.board.gimmick.type;
        const isGravity = gType === 'gravity_down' || gType === 'gravity_left';

        // 논리 보드 즉시 반영 -> 일반 보드에서는 0ms 연속 터치(연타) 완전 허용!
        const matchedHintTile =
          this.activeHint &&
          (this.activeHint.tileA === tile1 ||
            this.activeHint.tileB === tile1 ||
            this.activeHint.tileA === clickedTile ||
            this.activeHint.tileB === clickedTile);
        this.board.grid[r1][c1] = 0;
        this.board.grid[r][c] = 0;
        this.board.remainingTiles -= 2;
        this.selected = null;
        this.lastMatchAt = Date.now();
        this.lastTouchAt = this.lastMatchAt;
        this.hintNudged = false;
        this.applyMatchTimeBonus();
        const wasTutorialFirstMatch = Boolean(this.tutorialCoachActive);
        if (wasTutorialFirstMatch) {
          this.tutorialCoachActive = false;
          this.clearHints();
        } else if (matchedHintTile) {
          this.clearHints();
        } else if (this.activeHint) {
          this.applyActiveHintDom(false, false);
        }
        if (this.dom && this.dom.hintBtn) this.dom.hintBtn.classList.remove('is-nudge');
        if (wasTutorialFirstMatch && this.callbacks && typeof this.callbacks.onTutorialFirstMatch === 'function') {
          this.callbacks.onTutorialFirstMatch();
        }

        if (btn1) {
          btn1.dataset.matched = '1';
          btn1.classList.add('is-matching');
        }
        btn.dataset.matched = '1';
        btn.classList.add('selected', 'is-matching');

        // 중력 보드 또는 마지막 쌍(클리어)일 때만 짧게 잠금
        this.isLocked = isGravity || this.board.remainingTiles <= 0;

        const gmCfg = GAME_CONFIG.PUZZLE_GIMMICKS;
        const now = Date.now();
        const wasComboAlive = now < this.comboExpiresAt || this.feverActive;
        this.combo = wasComboAlive ? this.combo + 1 : 1;
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        this.comboExpiresAt = now + this.board.spec.comboWindowMs;

        // 사계절 라이브옵스 보너스 패 판정 (봄: 점수 1.5x / 여름: 피버 2x 충전 / 가을: 콤보 1.5x / 겨울: 시간 +3초)
        const ST = global.CBSeasonTheme;
        const curSeason = ST && typeof ST.getActiveSeason === 'function' ? ST.getActiveSeason() : null;
        const isSeasonPair = Boolean(curSeason && Array.isArray(curSeason.bonusTileIds) && curSeason.bonusTileIds.includes(tile1.id));
        const feverStep = isSeasonPair && curSeason.buffType === 'fever_2x' ? 2 : 1;
        this.feverCharge = wasComboAlive ? (this.feverCharge || 0) + feverStep : feverStep;
        let seasonPopupLabel = '';

        const st = State.get();
        st.totalMatches += 1;
        if (this.combo > st.bestCombo) st.bestCombo = this.combo;

        if (isSeasonPair && curSeason) {
          if (curSeason.buffType === 'score_1_5x') {
            // 봄(진안벚꽃길): 패 매칭 점수 1.5배 보너스 (+60점 & +25G)
            this.seasonScoreBonus = (this.seasonScoreBonus || 0) + 60;
            st.gold += 25;
            seasonPopupLabel = '🌸 x1.5!';
          } else if (curSeason.buffType === 'fever_2x') {
            // 여름(운일암반일암·용담호): 피버 게이지 2배 충전 (피버 중이면 지속시간 +1.2초 연장)
            if (this.feverActive) {
              this.feverUntil = Math.min(now + 9000, this.feverUntil + 1200);
              seasonPopupLabel = '💧 피버 +1.2초!';
            } else {
              seasonPopupLabel = '💧 피버 x2!';
            }
          } else if (curSeason.buffType === 'combo_1_5x') {
            // 가을(진안홍삼·마이산): 콤보 점수 1.5배 보너스
            const cStep = Math.max(1, this.combo);
            this.seasonScoreBonus = (this.seasonScoreBonus || 0) + cStep * 30;
            this.seasonComboGoldBonus =
              (this.seasonComboGoldBonus || 0) + Math.max(8, Math.round(cStep * (GAME_CONFIG.comboBonusGoldPerStep || 12) * 0.5));
            seasonPopupLabel = '🍁 콤보 x1.5!';
          } else if (curSeason.buffType === 'time_plus_3') {
            // 겨울(마령고구마·정천곶감): 제한 시간 +3초 보너스 (무시간/여유 모드에서는 +25G + '+3초!' 연출)
            if (!this.noTimer && st.puzzleMode === 'openRun') {
              this.timeLeftSec = Math.min(this.timeLimitSec, this.timeLeftSec + 3);
              this.updateTimerBar();
              const wrap = this.dom && this.dom.timerBarWrap;
              if (wrap) {
                const tPop = document.createElement('span');
                tPop.className = 'time-bonus-float';
                tPop.textContent = '❄️+3초!';
                wrap.appendChild(tPop);
                setTimeout(() => tPop.remove(), 900);
              }
            } else {
              st.gold += 25;
            }
            seasonPopupLabel = '❄️ +3초!';
          }
        }

        // 7콤보(또는 여름 피버 2배 충전 게이지 7) 달성 시 6초간 FEVER TIME! 발동
        const feverThreshold = gmCfg.feverComboThreshold || 7;
        let justTriggeredFever = false;
        if (!this.feverActive && (this.combo >= feverThreshold || this.feverCharge >= feverThreshold)) {
          this.feverActive = true;
          this.feverUntil = now + (gmCfg.feverDurationSec || 6.0) * 1000;
          justTriggeredFever = true;
          this.syncFeverVisual();
          AudioFX.feverStart();
          State.recordMissionProgress('fever_trigger', 1);
          if (this.callbacks.onToast) {
            this.callbacks.onToast('🔥 FEVER TIME! 6초간 장애물 무시 직선 매칭 + 골드 2배!');
          }
        }

        // 피버 중 매칭 시 즉시 2배 보너스 골드 & 템포감 있는 피치 상승음
        if (this.feverActive) {
          const feverGold = Math.round((gmCfg.feverBaseMatchGold || 15) * (gmCfg.feverRewardMultiplier || 2.0));
          st.gold += feverGold;
          this.feverBonusGoldTotal += feverGold;
          if (!justTriggeredFever) AudioFX.match(this.combo + 3);
        } else {
          AudioFX.match(this.combo);
        }

        // 일일 미션: 커피/음료 타일 매칭 카운트
        if (DRINK_TILE_IDS.includes(tile1.id)) {
          const doneDrink = State.recordMissionProgress('drink_match', 1);
          if (doneDrink && this.callbacks.onToast) {
            this.callbacks.onToast(`📋 일일 미션 완료! [${doneDrink.title}] 보상을 받으세요!`);
          }
        }

        // 진안고원 명소·특산물 도감 해금 및 누적 매칭 카운트
        if (State.recordTileMatch) {
          const mRes = State.recordTileMatch(tile1.id);
          if (mRes && mRes.newlyDiscovered && mRes.entry && this.callbacks.onToast) {
            this.callbacks.onToast(`📖 새 진안 도감 발견! [${mRes.entry.title}] — 도감에서 보상을 받으세요!`);
          }
        }

        // 황금 타일 쌍 보너스 (+200G & 오픈런 +3초 & 코인 분수 연출)
        const isGoldenPair = Boolean(tile1.isGolden && clickedTile.isGolden);
        const isCapsulePair = Boolean(tile1.isCapsule && clickedTile.isCapsule);
        if (isGoldenPair) {
          const bonusG = Math.round((gmCfg.goldenBonusGold || 200) * (this.feverActive ? (gmCfg.feverRewardMultiplier || 2.0) : 1));
          st.gold += bonusG;
          if (st.puzzleMode === 'openRun') {
            this.timeLeftSec = Math.min(this.timeLimitSec, this.timeLeftSec + (gmCfg.goldenBonusTimeSec || 3));
          }
          AudioFX.goldenCoinBurst();
          State.recordMissionProgress('golden_match', 1);
          if (this.callbacks.onGoldenBonus) this.callbacks.onGoldenBonus(bonusG);
          if (this.callbacks.onToast) {
            this.callbacks.onToast(`👑 황금 타일 대박! 즉시 +${bonusG}G${st.puzzleMode === 'openRun' ? ` · ⏱️+${gmCfg.goldenBonusTimeSec || 3}초!` : '!'}`);
          }
        }

        // 럭키 캡슐 타일 쌍 보너스 (주간 가챠 황금 스탬프 +1개!)
        if (isCapsulePair) {
          st.gachaState.stamps = (st.gachaState.stamps || 0) + 1;
          AudioFX.gachaSrPop();
          if (this.callbacks.onCapsuleBonus) this.callbacks.onCapsuleBonus();
          if (this.callbacks.onToast) {
            this.callbacks.onToast(`🎰 럭키 캡슐 획득! 주간 가챠 황금 스탬프 +1개 (보유 ${st.gachaState.stamps}개)`);
          }
        }

        State.save();
        if (this.callbacks.onHudSync) this.callbacks.onHudSync();

        // 인접 얼음 즉시 해동 -> 녹은 타일도 딜레이 없이 바로 선택 가능!
        const thawedCoords = this.thawAdjacentIce([[r1, c1], [r, c]], this.feverActive);

        this.fxGeneration = (this.fxGeneration || 0) + 1;
        const fxGen = this.fxGeneration;
        this.drawConnectionFx(path, {
          rainbow: this.feverActive || isFeverBypass,
          coinFountain: isGoldenPair
        });
        // 타격감: 원두·별빛 파티클 + 계절 보너스 패 전용 파티클·팝업 + 보드 흔들림 + 진동
        this.spawnMatchParticles([btn1, btn], this.combo);
        if (isSeasonPair && curSeason) {
          this.spawnSeasonBonusFx([btn1, btn], curSeason, seasonPopupLabel || curSeason.popupText);
        }
        if (justTriggeredFever) {
          this.shakeBoard(true);
          this.vibrate([40, 40, 60]);
        } else if (this.combo >= 5 && this.combo % 5 === 0) {
          this.shakeBoard(false);
          this.vibrate(24);
        } else {
          this.vibrate(10);
        }
        this.updateUI();

        // 연결선 연출 후 두 타일 제거 (+ 중력 밀림 보드는 빠르게 착지 후 잠금 해제)
        const matchGen = this.boardGeneration;
        const popDelay = isGravity ? 130 : 165;
        const removeDelay = isGravity ? 95 : 120;
        setTimeout(() => {
          if (matchGen !== this.boardGeneration || !this.board) return;
          if (btn1) btn1.classList.add('matched');
          btn.classList.add('matched');

          setTimeout(() => {
            if (matchGen !== this.boardGeneration || !this.board) return;
            if (btn1 && btn1.parentNode) btn1.remove();
            if (btn && btn.parentNode) btn.remove();
            if (fxGen === this.fxGeneration) {
              this.clearFxCanvas();
              if (thawedCoords.length > 0) {
                this.drawIceShardFx(thawedCoords);
              }
            }

            if (this.board.remainingTiles <= 0) {
              this.isLocked = false;
              this.updateUI();
              this.handleStageClear();
              return;
            }

            if (isGravity) {
              const animMap = this.applyGravity(gType);
              if (animMap) {
                this.clearHints();
                this.renderBoard(animMap);
              }
              this.isLocked = false;
              this.updateUI();
            }

            // 유효 연결 쌍 재검사 (교착 시 셔플 차감 없이 무료 자동 셔플)
            const isFeverAfter = this.feverActive && Date.now() < this.feverUntil;
            if (!findValidPair(this.board.grid, isFeverAfter)) {
              this.clearHints();
              AudioFX.shuffle();
              ensurePlayableShuffle(this.board.grid);
              this.renderBoard();
              if (this.callbacks.onToast) {
                this.callbacks.onToast('🔀 맞출 수 있는 패가 없어 무료로 다시 섞었어요!');
              }
            }
          }, removeDelay);
        }, popDelay);
      } else {
        AudioFX.wrong();
        if (btn1) {
          btn1.classList.remove('selected');
          btn1.classList.add('wrong');
          setTimeout(() => btn1.classList.remove('wrong'), 280);
        }
        btn.classList.add('wrong');
        setTimeout(() => btn.classList.remove('wrong'), 280);

        if (!tile1 || tile1.id !== clickedTile.id) {
          this.selected = [r, c];
          btn.classList.add('selected');
        } else {
          this.selected = null;
        }
      }
    },

    gridCoordToFxPoint(r, c) {
      const stageRect = this.dom.boardStageInner.getBoundingClientRect();
      const gridRect = this.dom.tileGrid.getBoundingClientRect();
      const ox = gridRect.left - stageRect.left;
      const oy = gridRect.top - stageRect.top;
      const strideX = this.tileW + this.tileGap;
      const strideY = this.tileH + this.tileGap;
      let x;
      let y;
      if (c === 0) x = Math.max(3, ox - 4);
      else if (c === this.board.cols + 1) x = Math.min(stageRect.width - 3, ox + this.board.cols * strideX - this.tileGap + 4);
      else x = ox + (c - 1) * strideX + this.tileW / 2;

      if (r === 0) y = Math.max(3, oy - 4);
      else if (r === this.board.rows + 1) y = Math.min(stageRect.height - 3, oy + this.board.rows * strideY - this.tileGap + 4);
      else y = oy + (r - 1) * strideY + this.tileH / 2;
      return { x, y, stageW: stageRect.width, stageH: stageRect.height };
    },

    /**
     * 황금 연결선 / 피버 무지개 번개선 / 황금 코인 분수 파티클 렌더링
     */
    drawConnectionFx(coords, opts = {}) {
      this.resizeFxCanvas();
      const canvas = this.dom.fxCanvas;
      const ctx = canvas.getContext('2d');
      const dpr = window.devicePixelRatio || 1;
      const pts = coords.map(([r, c]) => this.gridCoordToFxPoint(r, c));
      const stageW = pts[0] ? pts[0].stageW : canvas.width;
      const stageH = pts[0] ? pts[0].stageH : canvas.height;

      const sparks = [];
      pts.forEach((p, idx) => {
        const isEnd = idx === 0 || idx === pts.length - 1;
        const count = opts.coinFountain && isEnd ? 14 : isEnd ? 8 : 4;
        for (let i = 0; i < count; i++) {
          const ang = opts.coinFountain
            ? -Math.PI / 2 + (Math.random() - 0.5) * 1.4
            : (Math.PI * 2 * i) / count + Math.random() * 0.4;
          const spd = opts.coinFountain ? 55 + Math.random() * 90 : 22 + Math.random() * 38;
          sparks.push({
            x: p.x,
            y: p.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            r: opts.coinFountain ? 4.2 : 2.5 + Math.random() * 2.5,
            isCoin: Boolean(opts.coinFountain)
          });
        }
      });

      const start = performance.now();
      const duration = opts.coinFountain ? 340 : 260;

      const renderFrame = (now) => {
        const t = Math.min(1, (now - start) / duration);
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, stageW, stageH);

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (opts.rainbow && pts.length === 2) {
          // 피버 타임 무지개 번개 직선 빔!
          const [a, b] = pts;
          const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
          grad.addColorStop(0, '#FF5E8A');
          grad.addColorStop(0.28, '#FFD43B');
          grad.addColorStop(0.55, '#63E6BE');
          grad.addColorStop(0.8, '#74C0FC');
          grad.addColorStop(1, '#DA77F2');

          ctx.shadowColor = 'rgba(255, 212, 59, 0.95)';
          ctx.shadowBlur = 16;
          ctx.strokeStyle = grad;
          ctx.lineWidth = 8.5;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          const steps = 6;
          for (let i = 1; i < steps; i++) {
            const frac = i / steps;
            const jitter = (Math.sin(now * 0.08 + i * 2.3) * 7) * (1 - t);
            ctx.lineTo(a.x + (b.x - a.x) * frac + jitter, a.y + (b.y - a.y) * frac - jitter * 0.7);
          }
          ctx.lineTo(b.x, b.y);
          ctx.stroke();

          ctx.shadowBlur = 0;
          ctx.strokeStyle = `rgba(255, 255, 255, ${1 - t * 0.3})`;
          ctx.lineWidth = 3;
          ctx.stroke();
        } else {
          // 기존 황금 연결선
          ctx.shadowColor = 'rgba(255, 196, 36, 0.95)';
          ctx.shadowBlur = 12;
          ctx.strokeStyle = `rgba(245, 168, 22, ${1 - t * 0.35})`;
          ctx.lineWidth = 7;
          ctx.beginPath();
          pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          ctx.stroke();

          ctx.shadowBlur = 0;
          ctx.strokeStyle = `rgba(255, 251, 224, ${1 - t * 0.25})`;
          ctx.lineWidth = 2.8;
          ctx.stroke();
        }

        // 반짝이 & 황금 코인 분수 파티클
        sparks.forEach((sp) => {
          const px = sp.x + sp.vx * t * 0.65;
          const py = sp.y + sp.vy * t * 0.65 + (sp.isCoin ? 120 * t * t : 0);
          ctx.fillStyle = sp.isCoin ? `rgba(255, 212, 59, ${1 - t * 0.7})` : `rgba(255, 225, 92, ${1 - t})`;
          ctx.beginPath();
          ctx.arc(px, py, sp.r * (1 - t * 0.35), 0, Math.PI * 2);
          ctx.fill();
          if (sp.isCoin) {
            ctx.strokeStyle = `rgba(148, 80, 16, ${1 - t * 0.7})`;
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }
        });

        ctx.restore();
        if (t < 1) {
          this.fxRaf = requestAnimationFrame(renderFrame);
        }
      };

      if (this.fxRaf) cancelAnimationFrame(this.fxRaf);
      this.fxRaf = requestAnimationFrame(renderFrame);
    },

    // 얼음 해동 '쨍그랑!' 파편 파티클 이펙트
    drawIceShardFx(coords) {
      this.resizeFxCanvas();
      const canvas = this.dom.fxCanvas;
      const ctx = canvas.getContext('2d');
      const dpr = window.devicePixelRatio || 1;
      const pts = coords.map(([r, c]) => this.gridCoordToFxPoint(r, c));
      if (pts.length === 0) return;
      const { stageW, stageH } = pts[0];

      const shards = [];
      pts.forEach((p) => {
        for (let i = 0; i < 10; i++) {
          const ang = (Math.PI * 2 * i) / 10 + Math.random() * 0.4;
          const spd = 34 + Math.random() * 52;
          shards.push({
            x: p.x,
            y: p.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 20,
            s: 4 + Math.random() * 4
          });
        }
      });

      const start = performance.now();
      const duration = 300;
      const frame = (now) => {
        const t = Math.min(1, (now - start) / duration);
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, stageW, stageH);
        shards.forEach((sh) => {
          const x = sh.x + sh.vx * t;
          const y = sh.y + sh.vy * t + 70 * t * t;
          ctx.fillStyle = `rgba(170, 234, 255, ${1 - t})`;
          ctx.strokeStyle = `rgba(255, 255, 255, ${1 - t})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(x, y - sh.s);
          ctx.lineTo(x + sh.s * 0.7, y);
          ctx.lineTo(x, y + sh.s);
          ctx.lineTo(x - sh.s * 0.7, y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        });
        ctx.restore();
        if (t < 1) {
          this.fxRaf = requestAnimationFrame(frame);
        }
      };
      if (this.fxRaf) cancelAnimationFrame(this.fxRaf);
      this.fxRaf = requestAnimationFrame(frame);
    },

    // 수동 💡 힌트 클릭 시 두 타일을 잇는 반투명 발광 점선 경로 미리보기 (1.85초간 부드럽게 표시)
    drawHintPathFx(coords) {
      if (!Array.isArray(coords) || coords.length < 2) return;
      this.resizeFxCanvas();
      const canvas = this.dom.fxCanvas;
      const ctx = canvas.getContext('2d');
      const dpr = window.devicePixelRatio || 1;
      const pts = coords.map(([r, c]) => this.gridCoordToFxPoint(r, c));
      const stageW = pts[0] ? pts[0].stageW : canvas.width;
      const stageH = pts[0] ? pts[0].stageH : canvas.height;

      this.fxGeneration = (this.fxGeneration || 0) + 1;
      const myFxGen = this.fxGeneration;
      const start = performance.now();
      const duration = 1850;

      const frame = (now) => {
        if (myFxGen !== this.fxGeneration || !this.board || this.paused) return;
        const elapsed = now - start;
        const t = Math.min(1, elapsed / duration);
        const fadeIn = Math.min(1, elapsed / 140);
        const fadeOut = t > 0.72 ? Math.max(0, 1 - (t - 0.72) / 0.28) : 1;
        const alpha = fadeIn * fadeOut;

        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, stageW, stageH);

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const dashOffset = -(elapsed * 0.042);

        // 1) 네온 시안 외곽 발광 점선
        ctx.shadowColor = `rgba(0, 229, 255, ${(0.95 * alpha).toFixed(3)})`;
        ctx.shadowBlur = 14;
        ctx.strokeStyle = `rgba(0, 229, 255, ${(0.88 * alpha).toFixed(3)})`;
        ctx.lineWidth = 6.5;
        ctx.setLineDash([9, 7]);
        ctx.lineDashOffset = dashOffset;
        ctx.beginPath();
        pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();

        // 2) 골드·화이트 중심 코어 점선
        ctx.shadowBlur = 0;
        ctx.strokeStyle = `rgba(255, 228, 115, ${(0.96 * alpha).toFixed(3)})`;
        ctx.lineWidth = 2.8;
        ctx.setLineDash([9, 7]);
        ctx.lineDashOffset = dashOffset;
        ctx.stroke();
        ctx.setLineDash([]);

        // 3) 꺾임 코너 포인트 & 양 끝 타일 타겟 링
        pts.forEach((p, idx) => {
          const isEnd = idx === 0 || idx === pts.length - 1;
          if (isEnd) {
            const pulseR = 9 + Math.sin(elapsed * 0.012) * 2.5;
            ctx.strokeStyle = `rgba(0, 229, 255, ${(0.85 * alpha).toFixed(3)})`;
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.arc(p.x, p.y, pulseR, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            ctx.fillStyle = `rgba(255, 213, 79, ${(0.92 * alpha).toFixed(3)})`;
            ctx.strokeStyle = `rgba(0, 184, 212, ${(0.9 * alpha).toFixed(3)})`;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        });

        ctx.restore();
        if (t < 1) {
          this.fxRaf = requestAnimationFrame(frame);
        } else if (myFxGen === this.fxGeneration) {
          this.clearFxCanvas();
        }
      };

      if (this.fxRaf) cancelAnimationFrame(this.fxRaf);
      this.fxRaf = requestAnimationFrame(frame);
    },

    // 튜토리얼 Step 3: Stage 1 첫 터치 실전 코칭 활성화 (발광 테두리 + 연결 점선 루프 + 👆 손가락 배지)
    activateTutorialFirstPairCoach() {
      if (!this.board || this.board.remainingTiles <= 0) {
        this.startStage(1);
      }
      const pair = findEasiestTutorialPair(this.board.grid) || findValidPair(this.board.grid, false);
      if (!pair) return false;
      const [r1, c1] = pair.a;
      const [r2, c2] = pair.b;
      this.tutorialCoachActive = true;
      this.activeHint = {
        tileA: this.board.grid[r1][c1],
        tileB: this.board.grid[r2][c2],
        a: pair.a,
        b: pair.b,
        path: pair.path,
        isManual: false,
        isTutorial: true
      };
      requestAnimationFrame(() => {
        if (!this.tutorialCoachActive) return;
        this.fitBoardSize();
        this.applyActiveHintDom(false, true);
        if (!this.paused) this.drawTutorialCoachPathLoop();
      });
      return true;
    },

    stopTutorialFirstPairCoach() {
      const wasActive = Boolean(this.tutorialCoachActive);
      this.tutorialCoachActive = false;
      if (wasActive) {
        this.clearHints();
        this.clearFxCanvas();
      }
    },

    drawTutorialCoachPathLoop() {
      if (!this.tutorialCoachActive || !this.isActiveHintStillValid()) return;
      this.resizeFxCanvas();
      const canvas = this.dom.fxCanvas;
      const ctx = canvas.getContext('2d');
      const dpr = window.devicePixelRatio || 1;

      this.fxGeneration = (this.fxGeneration || 0) + 1;
      const myFxGen = this.fxGeneration;
      const start = performance.now();

      const frame = (now) => {
        if (
          myFxGen !== this.fxGeneration ||
          !this.tutorialCoachActive ||
          this.paused ||
          !this.board ||
          !this.activeHint ||
          !Array.isArray(this.activeHint.path)
        ) {
          return;
        }
        const pts = this.activeHint.path.map(([r, c]) => this.gridCoordToFxPoint(r, c));
        const stageW = pts[0] ? pts[0].stageW : canvas.width;
        const stageH = pts[0] ? pts[0].stageH : canvas.height;
        const elapsed = now - start;
        const pulse = 0.78 + 0.22 * Math.sin(elapsed * 0.006);

        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, stageW, stageH);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const dashOffset = -(elapsed * 0.045);

        ctx.shadowColor = `rgba(0, 229, 255, ${(0.95 * pulse).toFixed(3)})`;
        ctx.shadowBlur = 14;
        ctx.strokeStyle = `rgba(0, 229, 255, ${(0.9 * pulse).toFixed(3)})`;
        ctx.lineWidth = 6.5;
        ctx.setLineDash([10, 7]);
        ctx.lineDashOffset = dashOffset;
        ctx.beginPath();
        pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = `rgba(255, 228, 115, ${(0.98 * pulse).toFixed(3)})`;
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 7]);
        ctx.lineDashOffset = dashOffset;
        ctx.stroke();
        ctx.setLineDash([]);

        pts.forEach((p, idx) => {
          const isEnd = idx === 0 || idx === pts.length - 1;
          if (isEnd) {
            const r = 10 + Math.sin(elapsed * 0.01) * 2.8;
            ctx.strokeStyle = 'rgba(255, 213, 79, 0.95)';
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
            ctx.stroke();
          }
        });

        ctx.restore();
        this.fxRaf = requestAnimationFrame(frame);
      };

      if (this.fxRaf) cancelAnimationFrame(this.fxRaf);
      this.fxRaf = requestAnimationFrame(frame);
    },

    useHint() {
      if (!this.board || this.paused || this.isLocked || this.board.remainingTiles <= 0) return;

      // 중복 클릭 시 횟수 낭비 방지 가드: 이미 보드에 유효한 힌트 쌍이 강조 중이면 차감 없이 재흔들림 & 점선 재표시!
      if (this.isActiveHintStillValid()) {
        this.activeHint.isManual = true;
        this.applyActiveHintDom(true, true);
        this.drawHintPathFx(this.activeHint.path);
        AudioFX.click();
        if (this.callbacks && this.callbacks.onToast) {
          this.callbacks.onToast('💡 반짝이는 두 타일을 차례대로 눌러 연결해 보세요!');
        }
        return;
      }

      const st = State.get();
      if (this.hintsLeft <= 0) {
        if (st.gachaState && st.gachaState.hintTickets > 0) {
          st.gachaState.hintTickets -= 1;
          State.save();
          this.callbacks.onToast(`💡 뽑기 힌트권 사용! (남은 티켓 ${st.gachaState.hintTickets}장)`);
        } else {
          if (st.gold < GAME_CONFIG.extraHintGoldCost) {
            this.callbacks.onToast(`추가 힌트는 ${GAME_CONFIG.extraHintGoldCost}G가 필요해요.`);
            return;
          }
          st.gold -= GAME_CONFIG.extraHintGoldCost;
          State.save();
          this.callbacks.onToast(`🪙 ${GAME_CONFIG.extraHintGoldCost}G로 힌트를 사용했어요!`);
        }
      } else {
        this.hintsLeft -= 1;
      }

      this.clearHints();
      const isFeverNow = this.feverActive && Date.now() < this.feverUntil;
      const pair = findHintPair(this.board.grid, isFeverNow);
      if (!pair) {
        this.clearHints();
        ensurePlayableShuffle(this.board.grid);
        this.renderBoard();
        this.callbacks.onToast('🔀 연결할 수 있는 패가 없어 자동으로 섞습니다!');
      } else {
        const [r1, c1] = pair.a;
        const [r2, c2] = pair.b;
        this.activeHint = {
          tileA: this.board.grid[r1][c1],
          tileB: this.board.grid[r2][c2],
          a: pair.a,
          b: pair.b,
          path: pair.path,
          isManual: true
        };
        this.applyActiveHintDom(true, false);
        this.drawHintPathFx(pair.path);
        AudioFX.click();
      }
      this.lastMatchAt = Date.now();
      this.hintNudged = false;
      if (this.dom && this.dom.hintBtn) this.dom.hintBtn.classList.remove('is-nudge');
      this.updateUI();
      if (this.callbacks.onHudSync) this.callbacks.onHudSync();
    },

    useShuffle() {
      if (!this.board || this.paused || this.isLocked || this.board.remainingTiles <= 2) return;
      const st = State.get();
      if (this.shufflesLeft <= 0) {
        if (st.gachaState && st.gachaState.shuffleTickets > 0) {
          st.gachaState.shuffleTickets -= 1;
          State.save();
          this.callbacks.onToast(`🔀 뽑기 패섞기권 사용! (남은 티켓 ${st.gachaState.shuffleTickets}장)`);
        } else {
          if (st.gold < GAME_CONFIG.extraShuffleGoldCost) {
            this.callbacks.onToast(`추가 섞기는 ${GAME_CONFIG.extraShuffleGoldCost}G가 필요해요.`);
            return;
          }
          st.gold -= GAME_CONFIG.extraShuffleGoldCost;
          State.save();
          this.callbacks.onToast(`🪙 ${GAME_CONFIG.extraShuffleGoldCost}G로 패를 섞었어요!`);
        }
      } else {
        this.shufflesLeft -= 1;
      }

      this.selected = null;
      this.clearHints();
      ensurePlayableShuffle(this.board.grid);
      this.renderBoard();
      AudioFX.shuffle();
      this.updateUI();
      if (this.callbacks.onHudSync) this.callbacks.onHudSync();
    },

    onTick() {
      if (!this.board || this.paused || this.board.remainingTiles <= 0) return;
      if (typeof document !== 'undefined' && document.hidden) return;

      // 서버 점수 검증용 실제 플레이 시간 누적 (일시정지·백그라운드 제외)
      this.stagePlaySec = (this.stagePlaySec || 0) + 0.1;

      const now = Date.now();
      // 피버 타임 6초 종료 판정 (무한 리셋 없이 깔끔하게 종료 후 다시 콤보 누적)
      if (this.feverActive) {
        if (now >= this.feverUntil) {
          this.feverActive = false;
          this.feverUntil = 0;
          this.isActiveHintStillValid();
          this.combo = 0;
          this.feverCharge = 0;
          this.comboExpiresAt = 0;
          this.syncFeverVisual();
          if (!findValidPair(this.board.grid, false)) {
            this.clearHints();
            AudioFX.shuffle();
            ensurePlayableShuffle(this.board.grid);
            this.renderBoard();
            if (this.callbacks.onToast) {
              this.callbacks.onToast('🔀 맞출 수 있는 패가 없어 무료로 다시 섞었어요!');
            }
          }
          this.updateUI();
        } else {
          const durMs = (GAME_CONFIG.PUZZLE_GIMMICKS.feverDurationSec || 6.0) * 1000;
          const pct = ((this.feverUntil - now) / durMs) * 100;
          this.dom.comboBarFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
          this.syncFeverVisual();
        }
      } else if (this.combo > 0 && now < this.comboExpiresAt) {
        const pct = ((this.comboExpiresAt - now) / this.board.spec.comboWindowMs) * 100;
        this.dom.comboBarFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      } else {
        this.combo = 0;
        this.feverCharge = 0;
        this.dom.comboBarFill.style.width = '0%';
      }

      // Stage 1~4 전 세대 배려: 5초간 아무 패도 터치하지 않으면 현재 연결 가능한 1쌍에 황금빛 반짝임(무료 자동 힌트) 점등
      const lastActAt = Math.max(this.lastMatchAt || 0, this.lastTouchAt || 0) || now;
      const idleMs = now - lastActAt;
      if (this.board.stageNum <= 4 && !this.selected && !this.activeHint && idleMs >= 5000) {
        const isFeverIdle = this.feverActive && Date.now() < this.feverUntil;
        const autoPair = findHintPair(this.board.grid, isFeverIdle);
        if (autoPair) {
          this.activeHint = {
            tileA: this.board.grid[autoPair.a[0]][autoPair.a[1]],
            tileB: this.board.grid[autoPair.b[0]][autoPair.b[1]],
            a: autoPair.a,
            b: autoPair.b,
            path: autoPair.path,
            isManual: false
          };
          this.applyActiveHintDom(false, false);
        }
      }

      // Stage 1~10 튜토리얼: 12초 이상 고민 중이면 힌트 버튼 은은하게 반짝여 안내
      if (!this.board.spec.isEndless && !this.hintNudged && this.hintsLeft > 0 && idleMs >= 12000) {
        this.hintNudged = true;
        if (this.dom && this.dom.hintBtn) this.dom.hintBtn.classList.add('is-nudge');
      }

      if (State.get().puzzleMode === 'openRun' && !this.noTimer) {
        this.timeLeftSec = Math.max(0, this.timeLeftSec - 0.1);
        this.updateTimerBar();
        if (this.timeLeftSec <= 0) {
          this.handleTimeout();
        }
      }
    },

    // Stage 4: 패 매칭 성공 시마다 시간 +N초 회복 (최대 제한 시간까지)
    applyMatchTimeBonus() {
      const spec = this.board && this.board.spec;
      const bonus = spec ? Number(spec.timeBonusPerMatchSec) || 0 : 0;
      if (bonus <= 0 || this.noTimer || State.get().puzzleMode !== 'openRun') return;
      this.timeLeftSec = Math.min(this.timeLimitSec, this.timeLeftSec + bonus);
      this.updateTimerBar();
      const wrap = this.dom && this.dom.timerBarWrap;
      if (!wrap) return;
      const pop = document.createElement('span');
      pop.className = 'time-bonus-float';
      pop.textContent = `+${bonus}초`;
      wrap.appendChild(pop);
      setTimeout(() => pop.remove(), 900);
    },

    updateTimerBar() {
      const isRelax = State.get().puzzleMode === 'relax';
      const isInfinite = isRelax || this.noTimer;
      this.dom.timerBarWrap.classList.toggle('disabled', isInfinite);
      if (isInfinite) {
        this.dom.timerText.textContent = this.noTimer ? '∞' : '∞ 여유';
        this.dom.timerBarFill.style.width = '100%';
        this.dom.timerBarFill.classList.remove('low');
        return;
      }
      const s = Math.ceil(this.timeLeftSec);
      const m = Math.floor(s / 60);
      const r = s % 60;
      this.dom.timerText.textContent = `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
      const pct = Math.max(0, Math.min(100, (this.timeLeftSec / this.timeLimitSec) * 100));
      this.dom.timerBarFill.style.width = `${pct}%`;
      this.dom.timerBarFill.classList.toggle('low', this.timeLeftSec <= 20);
    },

    updateUI() {
      if (!this.board) return;
      const st = State.get();
      const spec = this.board.spec;
      const isRelax = st.puzzleMode === 'relax';

      this.dom.stageBadge.textContent = spec.isEndless ? `Stage ${spec.stage}·무한` : `Stage ${spec.stage}`;
      this.dom.stageBadge.classList.toggle('is-endless', spec.isEndless);
      if (this.dom.gimmickBadge && this.board.gimmick) {
        this.dom.gimmickBadge.textContent = this.board.gimmick.badge;
        this.dom.gimmickBadge.dataset.gimmick = this.board.gimmick.type;
      }
      this.dom.stageName.textContent = spec.name;
      this.dom.stageSpec.textContent = `${spec.cols}×${spec.rows} · ${spec.tileTypes}종 · 배율 ${spec.rewardMultiplier}x${this.ddaActive ? ' (+15초!)' : ''}`;
      this.dom.remainText.textContent = `${this.board.remainingTiles}장`;
      this.dom.comboText.textContent = this.feverActive ? '🔥2x' : `x${Math.max(1, this.combo)}`;

      const hintTix = (st.gachaState && st.gachaState.hintTickets) || 0;
      const shufTix = (st.gachaState && st.gachaState.shuffleTickets) || 0;
      this.dom.hintCount.textContent =
        this.hintsLeft > 0 ? `${this.hintsLeft}회` : hintTix > 0 ? `🎟️${hintTix}장` : `${GAME_CONFIG.extraHintGoldCost}G`;
      this.dom.shuffleCount.textContent =
        this.shufflesLeft > 0 ? `${this.shufflesLeft}회` : shufTix > 0 ? `🎟️${shufTix}장` : `${GAME_CONFIG.extraShuffleGoldCost}G`;

      this.dom.modeRelaxBtn.classList.toggle('active', isRelax);
      this.dom.modeOpenRunBtn.classList.toggle('active', !isRelax);
      this.syncSeasonBanner();
      this.updateTimerBar();
    },

    handleTimeout() {
      this.paused = true;
      const st = State.get();
      if (st.ddaStage === this.board.stageNum) {
        st.ddaConsecutiveFails += 1;
      } else {
        st.ddaStage = this.board.stageNum;
        st.ddaConsecutiveFails = 1;
      }
      State.save({ immediate: true });
      AudioFX.wrong();
      if (this.callbacks.onTimeout) {
        this.callbacks.onTimeout(this.board.stageNum, st.ddaConsecutiveFails);
      }
    },

    handleStageClear() {
      this.paused = true;
      this.feverActive = false;
      this.feverUntil = 0;
      this.syncFeverVisual();
      this.dom.comboBarFill.style.width = '0%';
      AudioFX.stageClear();

      const st = State.get();
      const spec = this.board.spec;
      const isOpenRun = st.puzzleMode === 'openRun';
      const modeMult = isOpenRun ? GAME_CONFIG.openRunModeMultiplier : GAME_CONFIG.relaxModeMultiplier;
      const totalMult = spec.rewardMultiplier * modeMult;

      const baseBeans = Math.round(GAME_CONFIG.baseStageBeans * totalMult);
      const rawBaseGold = Math.round(GAME_CONFIG.baseStageGold * totalMult);
      const ms = State.getMasterStatus ? State.getMasterStatus() : { puzzleGoldBonusPct: 0 };
      const masterGoldBonus = ms.puzzleGoldBonusPct > 0 ? Math.round(rawBaseGold * ms.puzzleGoldBonusPct) : 0;
      const baseGold = rawBaseGold + masterGoldBonus;
      const timeBeans = isOpenRun
        ? Math.round(Math.floor(this.timeLeftSec / 10) * GAME_CONFIG.openRunTimeBonusBeansPer10Sec * spec.rewardMultiplier)
        : 0;
      const timeGold = isOpenRun
        ? Math.round(this.timeLeftSec * GAME_CONFIG.openRunTimeBonusGoldPerSec * spec.rewardMultiplier)
        : 0;
      const comboGold =
        Math.round(Math.max(0, this.maxCombo - 1) * GAME_CONFIG.comboBonusGoldPerStep * spec.rewardMultiplier) +
        Math.max(0, Math.round(this.seasonComboGoldBonus || 0));

      const rawBeans = baseBeans + timeBeans;
      const ib = State.getInteriorBuffs ? State.getInteriorBuffs() : { puzzleBeanBonusPct: 0 };
      const sf = State.getSecondFloorBuffs ? State.getSecondFloorBuffs() : { puzzleBeanBonusPct: 0, puzzleBeanFlat: 0 };
      const roasterBonusPct = (ib.puzzleBeanBonusPct || 0) + (sf.puzzleBeanBonusPct || 0);
      const roasterBonusBeans = roasterBonusPct > 0 ? Math.round(rawBeans * roasterBonusPct) : 0;
      const wb = (global.CBWeather && typeof global.CBWeather.getRealBuffs === 'function')
        ? global.CBWeather.getRealBuffs()
        : { puzzleBeanBonusPct: 0 };
      const weatherBeanBonusPct = wb.puzzleBeanBonusPct || 0;
      const weatherBonusBeans = weatherBeanBonusPct > 0 ? Math.round(rawBeans * weatherBeanBonusPct) : 0;
      const sb = State.getSignatureBuffs ? State.getSignatureBuffs() : { puzzleBeanBonusPct: 0 };
      const sigBeanBonusPct = sb.puzzleBeanBonusPct || 0;
      const sigBonusBeans = sigBeanBonusPct > 0 ? Math.round(rawBeans * sigBeanBonusPct) : 0;
      const rb = State.getRegularGuestBuffs ? State.getRegularGuestBuffs() : { puzzleBeanFlat: 0 };
      const regularFlatBeans = (rb.puzzleBeanFlat || 0) + (sf.puzzleBeanFlat || 0);
      const totalBeans = rawBeans + roasterBonusBeans + weatherBonusBeans + sigBonusBeans + regularFlatBeans;
      const totalGold = baseGold + timeGold + comboGold;

      const clearedStage = this.board.stageNum;
      const justUnlockedEndless = clearedStage === GAME_CONFIG.basicStageCount && !st.endlessUnlocked;

      st.beans += totalBeans;
      st.gold += totalGold;
      st.clearedStages += 1;
      // 서버 검증 증거(플레이 시간·클리어 수) 적립 + 오늘(KST) 클리어 기록 → 7일 출석부 도장 활성화 조건
      if (State.addScoreEvidence) State.addScoreEvidence(this.stagePlaySec);
      if (State.markClearedToday) State.markClearedToday();
      this.vibrate([22, 30, 22]);
      if (isOpenRun) st.openRunClears = (st.openRunClears || 0) + 1;
      st.ddaConsecutiveFails = 0; // 성공 시 DDA 실패 카운터 초기화
      st.currentStage = clearedStage + 1;
      if (st.currentStage > st.highestStage) st.highestStage = st.currentStage;
      if (justUnlockedEndless) st.endlessUnlocked = true;
      // v119: 총점 상한(Cap) 완전 해제 — 스테이지 배율에 비례해 끝없이 성장하는 단판 획득 점수 + 누적 합산
      const stageMultiplier = Math.max(1, Number(spec && spec.rewardMultiplier) || 1);
      const base = Math.round((400 + 160 * clearedStage) * stageMultiplier);
      const timeBonus = isOpenRun ? Math.round(Math.max(0, Math.round(this.timeLeftSec || 0)) * 4 * stageMultiplier) : 0;
      const comboBonus = Math.round(Math.max(0, Math.round(this.maxCombo || 0)) * 60 * stageMultiplier);
      const seasonScoreAdd = Math.round(Math.max(0, Math.round(this.seasonScoreBonus || 0)) * stageMultiplier);
      const runScore = Math.max(1, base + timeBonus + comboBonus + seasonScoreAdd);
      const playDurationSec = Math.round(Math.max(0, Number(this.stagePlaySec) || 0) * 10) / 10;
      const wrAfter = State.recordWeeklyPuzzleScore(clearedStage, runScore);
      const monthlyGain = State.recordMonthlyPuzzleScore
        ? State.recordMonthlyPuzzleScore(runScore)
        : { gained: runScore, monthlyScore: runScore };
      const isNewWeeklyBest = runScore > 0;
      State.recordMissionProgress('stage_clear', 1);
      State.save({ immediate: true });

      if (this.callbacks.onClear) {
        this.callbacks.onClear({
          clearedStage,
          spec,
          isOpenRun,
          baseBeans,
          baseGold,
          masterGoldBonus,
          timeBeans,
          timeGold,
          comboGold,
          maxCombo: this.maxCombo,
          roasterBonusBeans,
          roasterBonusPct,
          weatherBonusBeans,
          weatherBeanBonusPct,
          sigBonusBeans,
          sigBeanBonusPct,
          totalBeans,
          totalGold,
          justUnlockedEndless,
          runScore,
          playDurationSec,
          stageMultiplier,
          weeklyBaseScore: base,
          weeklyTimeBonus: timeBonus,
          weeklyComboBonus: comboBonus,
          newWeeklyTotal: wrAfter ? wrAfter.weeklyScore : runScore,
          newMonthlyTotal: monthlyGain ? monthlyGain.monthlyScore : runScore,
          isNewWeeklyBest,
          monthlyGain
        });
      }
    }
  };

  global.CBPuzzle = PuzzleController;
})(window);
