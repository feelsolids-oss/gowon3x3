// ============================================================================
// js/puzzle.js — 진안군 테마 사천성(짝맞추기) 퍼즐 엔진 & Canvas 연결선 FX
// ============================================================================

(function (global) {
  'use strict';

  const { GAME_CONFIG, ASSET_PATHS, TILE_THEMES, TILE_MAP, getStageSpec } = global.CBConfig;
  const AudioFX = global.CBAudio;
  const State = global.CBState;

  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // ==================== 1. 순수 사천성 알고리즘 (외곽 1칸 패딩: 0 = 빈칸) ====================
  function findPath(grid, r1, c1, r2, c2) {
    if (r1 === r2 && c1 === c2) return null;
    if (!grid[r1] || !grid[r2]) return null;
    if (!grid[r1][c1] || grid[r1][c1] !== grid[r2][c2]) return null;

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

  function findValidPair(grid) {
    const byType = new Map();
    for (let r = 1; r < grid.length - 1; r++) {
      for (let c = 1; c < grid[0].length - 1; c++) {
        const val = grid[r][c];
        if (!val) continue;
        if (!byType.has(val)) byType.set(val, []);
        byType.get(val).push([r, c]);
      }
    }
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
    return null;
  }

  /**
   * 남은 타일 재셔플 + 20회 실패 시 강제 인접 스왑 안전장치
   */
  function ensurePlayableShuffle(grid) {
    const coords = [];
    const values = [];
    for (let r = 1; r < grid.length - 1; r++) {
      for (let c = 1; c < grid[0].length - 1; c++) {
        if (grid[r][c] !== 0) {
          coords.push([r, c]);
          values.push(grid[r][c]);
        }
      }
    }
    if (coords.length <= 1) return false;

    for (let attempt = 0; attempt < 20; attempt++) {
      shuffleArray(values);
      coords.forEach(([r, c], idx) => {
        grid[r][c] = values[idx];
      });
      if (findValidPair(grid)) return true;
    }

    // 안전장치: 남은 동일 타일 1쌍을 인접한 두 칸(또는 빈칸 인접)으로 강제 스왑
    const [r0, c0] = coords[0];
    const targetVal = grid[r0][c0];
    let partnerCoord = null;
    for (let i = 1; i < coords.length; i++) {
      const [rr, cc] = coords[i];
      if (grid[rr][cc] === targetVal) {
        partnerCoord = [rr, cc];
        break;
      }
    }
    if (partnerCoord) {
      // r0,c0의 상하좌우 중 유효한 보드 내부 칸 하나를 찾아 스왑
      const dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]];
      for (const [dr, dc] of dirs) {
        const nr = r0 + dr;
        const nc = c0 + dc;
        if (nr >= 1 && nr < grid.length - 1 && nc >= 1 && nc < grid[0].length - 1) {
          const [pr, pc] = partnerCoord;
          const tmp = grid[nr][nc];
          grid[nr][nc] = targetVal;
          grid[pr][pc] = tmp;
          if (findValidPair(grid)) return true;
        }
      }
    }
    return !!findValidPair(grid);
  }

  function createBoard(stageNum) {
    const spec = getStageSpec(stageNum);
    const { rows, cols, tileTypes } = spec;
    const totalTiles = rows * cols;
    const pairCount = totalTiles / 2;
    const typeCount = Math.min(tileTypes, TILE_THEMES.length, pairCount);
    const chosen = shuffleArray([...TILE_THEMES]).slice(0, typeCount);

    const pool = [];
    for (let i = 0; i < pairCount; i++) {
      const t = chosen[i % chosen.length];
      pool.push(t.id, t.id);
    }

    // (R+2) x (C+2), 빈칸은 0
    const grid = Array.from({ length: rows + 2 }, () => Array(cols + 2).fill(0));
    shuffleArray(pool);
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
      rows,
      cols,
      grid,
      totalTiles,
      remainingTiles: totalTiles
    };
  }

  // ==================== 2. 퍼즐 컨트롤러 & Canvas 연결선/파티클 ====================
  const PuzzleController = {
    dom: null,
    callbacks: null,
    board: null,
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
      if (!this.dom || !this.dom.tileGrid || !State.TileAtlas) return;
      this.dom.tileGrid.querySelectorAll('.tile-btn[data-tile-id]').forEach((btn) => {
        const id = btn.dataset.tileId;
        const dataUrl = State.TileAtlas.getDataUrl(id);
        if (!dataUrl) return;
        const artWrap = btn.querySelector('.tile-art');
        if (!artWrap || artWrap.dataset.atlasApplied === '1') return;
        const theme = TILE_MAP[id];
        artWrap.innerHTML = '';
        const imgEl = document.createElement('img');
        imgEl.src = dataUrl;
        imgEl.alt = theme ? theme.name : id;
        imgEl.className = 'tile-png';
        artWrap.appendChild(imgEl);
        artWrap.dataset.atlasApplied = '1';
      });
    },

    setPaused(flag) {
      this.paused = flag;
      if (!flag) {
        if (!this.board) {
          this.startStage(State.get().currentStage);
        } else {
          this.fitBoardSize();
        }
      }
    },

    startStage(stageNum) {
      const st = State.get();
      st.currentStage = stageNum;
      State.save();

      this.board = createBoard(stageNum);
      const spec = this.board.spec;

      // DDA 체크: 동일 스테이지 2회 연속 시간초과 시 +15초 보너스 자동 부여
      this.ddaActive =
        st.puzzleMode === 'openRun' &&
        st.ddaStage === stageNum &&
        st.ddaConsecutiveFails >= GAME_CONFIG.ddaFailThreshold;

      this.timeLimitSec = spec.timeLimitSec + (this.ddaActive ? GAME_CONFIG.ddaBonusSec : 0);
      this.timeLeftSec = this.timeLimitSec;
      this.hintsLeft = GAME_CONFIG.initialHints;
      this.shufflesLeft = GAME_CONFIG.initialShuffles;
      this.selected = null;
      this.isLocked = false;
      this.combo = 0;
      this.maxCombo = 1;
      this.comboExpiresAt = 0;

      this.clearFxCanvas();
      this.renderBoard();
      this.updateUI();
      if (this.callbacks.onStageReady) this.callbacks.onStageReady(this.board, this.ddaActive);
    },

    fitBoardSize() {
      if (!this.board) return;
      const isNarrow = window.innerWidth <= 420;
      this.tileGap = isNarrow ? 4 : 5;

      const vpW = Math.min(this.dom.boardViewport.clientWidth || window.innerWidth - 24, 488) - 22;
      const vpH = Math.max(320, window.innerHeight - 365);

      const maxCap = this.board.cols <= 4 ? 86 : 68;
      const byW = Math.floor((vpW - (this.board.cols - 1) * this.tileGap) / this.board.cols);
      const byH = Math.floor((vpH - (this.board.rows - 1) * this.tileGap) / this.board.rows);

      this.tileW = Math.max(40, Math.min(maxCap, byW, Math.floor(byH * 0.94)));
      this.tileH = Math.max(44, Math.min(maxCap + 6, Math.round(this.tileW * 1.08), byH));

      const gridEl = this.dom.tileGrid;
      gridEl.style.setProperty('--tile-w', `${this.tileW}px`);
      gridEl.style.setProperty('--tile-h', `${this.tileH}px`);
      gridEl.style.setProperty('--tile-gap', `${this.tileGap}px`);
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

    renderBoard() {
      if (!this.board) return;
      this.fitBoardSize();
      const gridEl = this.dom.tileGrid;
      gridEl.innerHTML = '';

      for (let r = 1; r <= this.board.rows; r++) {
        for (let c = 1; c <= this.board.cols; c++) {
          const cell = document.createElement('div');
          cell.className = 'tile-cell';

          const id = this.board.grid[r][c];
          if (id) {
            const theme = TILE_MAP[id];
            const btn = document.createElement('button');
            btn.className = 'tile-btn';
            btn.style.setProperty('--t-bg', theme.bg);
            btn.style.setProperty('--t-border', theme.border);
            btn.dataset.r = r;
            btn.dataset.c = c;
            btn.dataset.tileId = id;
            btn.setAttribute('aria-label', theme.name);

            // 2x2 스프라이트 시트 추출 아이콘(1순위) -> 개별 PNG(2순위) -> 내장 SVG(폴백, 깨진 이미지 0%)
            const svgWrap = document.createElement('span');
            svgWrap.className = 'tile-art';
            const atlasUrl = State.TileAtlas ? State.TileAtlas.getDataUrl(id) : '';
            const pngPath = ASSET_PATHS.tiles[id];
            const cachedImg = !atlasUrl ? State.ImageCache.get(pngPath) : null;

            if (atlasUrl) {
              const imgEl = document.createElement('img');
              imgEl.src = atlasUrl;
              imgEl.alt = theme.name;
              imgEl.className = 'tile-png';
              svgWrap.appendChild(imgEl);
              svgWrap.dataset.atlasApplied = '1';
            } else if (cachedImg) {
              const imgEl = document.createElement('img');
              imgEl.src = cachedImg.src;
              imgEl.alt = theme.name;
              imgEl.className = 'tile-png';
              svgWrap.appendChild(imgEl);
            } else {
              svgWrap.innerHTML = theme.svg;
            }
            btn.appendChild(svgWrap);

            const cap = document.createElement('span');
            cap.className = 'tile-label';
            cap.textContent = theme.shortName;
            btn.appendChild(cap);

            btn.addEventListener('click', () => this.onTileClick(r, c, btn));
            cell.appendChild(btn);
          }
          gridEl.appendChild(cell);
        }
      }
      requestAnimationFrame(() => this.resizeFxCanvas());
    },

    getTileBtn(r, c) {
      return this.dom.tileGrid.querySelector(`.tile-btn[data-r="${r}"][data-c="${c}"]`);
    },

    clearHints() {
      this.dom.tileGrid.querySelectorAll('.tile-btn.hinted').forEach((b) => b.classList.remove('hinted'));
    },

    onTileClick(r, c, btn) {
      if (this.isLocked || this.paused || !this.board || !this.board.grid[r][c]) return;
      this.clearHints();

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
      const btn1 = this.getTileBtn(r1, c1);
      const path = findPath(this.board.grid, r1, c1, r, c);

      if (path) {
        this.isLocked = true;
        btn.classList.add('selected');

        const now = Date.now();
        this.combo = now < this.comboExpiresAt ? this.combo + 1 : 1;
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        this.comboExpiresAt = now + this.board.spec.comboWindowMs;

        const st = State.get();
        st.totalMatches += 1;
        if (this.combo > st.bestCombo) st.bestCombo = this.combo;

        AudioFX.match(this.combo);
        this.drawGoldenConnectionFx(path);

        // 0.22초 동안 황금 연결선과 반짝이 파티클 표시 후 두 타일 축소 제거
        setTimeout(() => {
          this.board.grid[r1][c1] = 0;
          this.board.grid[r][c] = 0;
          this.board.remainingTiles -= 2;

          if (btn1) btn1.classList.add('matched');
          btn.classList.add('matched');
          this.selected = null;

          setTimeout(() => {
            if (btn1) btn1.remove();
            btn.remove();
            this.clearFxCanvas();
            this.isLocked = false;
            this.updateUI();

            if (this.board.remainingTiles <= 0) {
              this.handleStageClear();
            } else if (!findValidPair(this.board.grid)) {
              AudioFX.shuffle();
              ensurePlayableShuffle(this.board.grid);
              this.renderBoard();
              if (this.callbacks.onToast) {
                this.callbacks.onToast('🔀 연결할 수 있는 패가 없어 자동으로 섞습니다!');
              }
            }
          }, 170);
        }, 220);
      } else {
        AudioFX.wrong();
        if (btn1) {
          btn1.classList.remove('selected');
          btn1.classList.add('wrong');
          setTimeout(() => btn1.classList.remove('wrong'), 280);
        }
        btn.classList.add('wrong');
        setTimeout(() => btn.classList.remove('wrong'), 280);

        if (this.board.grid[r1][c1] !== this.board.grid[r][c]) {
          this.selected = [r, c];
          btn.classList.add('selected');
        } else {
          this.selected = null;
        }
      }
    },

    /**
     * Canvas에 꺾이는 꼭짓점 좌표를 따라 밝은 황금색 연결선 + 반짝이 파티클 렌더링
     */
    drawGoldenConnectionFx(coords) {
      this.resizeFxCanvas();
      const canvas = this.dom.fxCanvas;
      const ctx = canvas.getContext('2d');
      const dpr = window.devicePixelRatio || 1;
      const stageRect = this.dom.boardStageInner.getBoundingClientRect();
      const gridRect = this.dom.tileGrid.getBoundingClientRect();
      const ox = gridRect.left - stageRect.left;
      const oy = gridRect.top - stageRect.top;
      const strideX = this.tileW + this.tileGap;
      const strideY = this.tileH + this.tileGap;

      const pts = coords.map(([r, c]) => {
        let x;
        let y;
        if (c === 0) x = Math.max(5, ox - 7);
        else if (c === this.board.cols + 1) x = ox + this.board.cols * strideX - this.tileGap + 7;
        else x = ox + (c - 1) * strideX + this.tileW / 2;

        if (r === 0) y = Math.max(5, oy - 7);
        else if (r === this.board.rows + 1) y = oy + this.board.rows * strideY - this.tileGap + 7;
        else y = oy + (r - 1) * strideY + this.tileH / 2;
        return { x, y };
      });

      // 두 끝점 및 꺾이는 꼭짓점에 반짝이 파티클 생성
      const sparks = [];
      pts.forEach((p, idx) => {
        const count = idx === 0 || idx === pts.length - 1 ? 8 : 4;
        for (let i = 0; i < count; i++) {
          const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
          const spd = 22 + Math.random() * 38;
          sparks.push({ x: p.x, y: p.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: 2.5 + Math.random() * 2.5 });
        }
      });

      const start = performance.now();
      const duration = 260;

      const renderFrame = (now) => {
        const t = Math.min(1, (now - start) / duration);
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, stageRect.width, stageRect.height);

        // 외곽 황금 글로우 라인
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.shadowColor = 'rgba(255, 196, 36, 0.95)';
        ctx.shadowBlur = 12;
        ctx.strokeStyle = `rgba(245, 168, 22, ${1 - t * 0.35})`;
        ctx.lineWidth = 7;
        ctx.beginPath();
        pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();

        // 내부 밝은 크림 골드 코어 라인
        ctx.shadowBlur = 0;
        ctx.strokeStyle = `rgba(255, 251, 224, ${1 - t * 0.25})`;
        ctx.lineWidth = 2.8;
        ctx.stroke();

        // 반짝이 파티클
        sparks.forEach((sp) => {
          const px = sp.x + sp.vx * t * 0.55;
          const py = sp.y + sp.vy * t * 0.55;
          ctx.fillStyle = `rgba(255, 225, 92, ${1 - t})`;
          ctx.beginPath();
          ctx.arc(px, py, sp.r * (1 - t * 0.5), 0, Math.PI * 2);
          ctx.fill();
        });

        ctx.restore();
        if (t < 1) {
          this.fxRaf = requestAnimationFrame(renderFrame);
        }
      };

      if (this.fxRaf) cancelAnimationFrame(this.fxRaf);
      this.fxRaf = requestAnimationFrame(renderFrame);
    },

    useHint() {
      if (!this.board || this.paused || this.isLocked || this.board.remainingTiles <= 0) return;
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

      const pair = findValidPair(this.board.grid);
      if (!pair) {
        ensurePlayableShuffle(this.board.grid);
        this.renderBoard();
        this.callbacks.onToast('🔀 연결할 수 있는 패가 없어 자동으로 섞습니다!');
      } else {
        this.clearHints();
        const b1 = this.getTileBtn(pair.a[0], pair.a[1]);
        const b2 = this.getTileBtn(pair.b[0], pair.b[1]);
        if (b1) b1.classList.add('hinted');
        if (b2) b2.classList.add('hinted');
        AudioFX.click();
      }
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

      const now = Date.now();
      if (this.combo > 0 && now < this.comboExpiresAt) {
        const pct = ((this.comboExpiresAt - now) / this.board.spec.comboWindowMs) * 100;
        this.dom.comboBarFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      } else {
        this.combo = 0;
        this.dom.comboBarFill.style.width = '0%';
      }

      if (State.get().puzzleMode === 'openRun') {
        this.timeLeftSec = Math.max(0, this.timeLeftSec - 0.1);
        this.updateTimerBar();
        if (this.timeLeftSec <= 0) {
          this.handleTimeout();
        }
      }
    },

    updateTimerBar() {
      const isRelax = State.get().puzzleMode === 'relax';
      this.dom.timerBarWrap.classList.toggle('disabled', isRelax);
      if (isRelax) {
        this.dom.timerText.textContent = '∞ 여유';
        this.dom.timerBarFill.style.width = '100%';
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

      this.dom.stageBadge.textContent = spec.isEndless ? `Stage ${spec.stage} · 무한` : `Stage ${spec.stage}`;
      this.dom.stageBadge.classList.toggle('is-endless', spec.isEndless);
      this.dom.stageName.textContent = spec.name;
      this.dom.stageSpec.textContent = `${spec.cols}×${spec.rows} · ${spec.tileTypes}종 · 콤보 ${(spec.comboWindowMs / 1000).toFixed(1)}초 · 배율 ${spec.rewardMultiplier}x${this.ddaActive ? ' (+15초 보정!)' : ''}`;
      this.dom.remainText.textContent = `${this.board.remainingTiles}장`;
      this.dom.comboText.textContent = `x${Math.max(1, this.combo)}`;

      const hintTix = (st.gachaState && st.gachaState.hintTickets) || 0;
      const shufTix = (st.gachaState && st.gachaState.shuffleTickets) || 0;
      this.dom.hintCount.textContent =
        this.hintsLeft > 0 ? `${this.hintsLeft}회` : hintTix > 0 ? `🎟️${hintTix}장` : `${GAME_CONFIG.extraHintGoldCost}G`;
      this.dom.shuffleCount.textContent =
        this.shufflesLeft > 0 ? `${this.shufflesLeft}회` : shufTix > 0 ? `🎟️${shufTix}장` : `${GAME_CONFIG.extraShuffleGoldCost}G`;

      this.dom.modeRelaxBtn.classList.toggle('active', isRelax);
      this.dom.modeOpenRunBtn.classList.toggle('active', !isRelax);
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
      State.save();
      AudioFX.wrong();
      if (this.callbacks.onTimeout) {
        this.callbacks.onTimeout(this.board.stageNum, st.ddaConsecutiveFails);
      }
    },

    handleStageClear() {
      this.paused = true;
      this.dom.comboBarFill.style.width = '0%';
      AudioFX.stageClear();

      const st = State.get();
      const spec = this.board.spec;
      const isOpenRun = st.puzzleMode === 'openRun';
      const modeMult = isOpenRun ? GAME_CONFIG.openRunModeMultiplier : GAME_CONFIG.relaxModeMultiplier;
      const totalMult = spec.rewardMultiplier * modeMult;

      const baseBeans = Math.round(GAME_CONFIG.baseStageBeans * totalMult);
      const baseGold = Math.round(GAME_CONFIG.baseStageGold * totalMult);
      const timeBeans = isOpenRun
        ? Math.round(Math.floor(this.timeLeftSec / 10) * GAME_CONFIG.openRunTimeBonusBeansPer10Sec * spec.rewardMultiplier)
        : 0;
      const timeGold = isOpenRun
        ? Math.round(this.timeLeftSec * GAME_CONFIG.openRunTimeBonusGoldPerSec * spec.rewardMultiplier)
        : 0;
      const comboGold = Math.round(Math.max(0, this.maxCombo - 1) * GAME_CONFIG.comboBonusGoldPerStep * spec.rewardMultiplier);

      const totalBeans = baseBeans + timeBeans;
      const totalGold = baseGold + timeGold + comboGold;

      const clearedStage = this.board.stageNum;
      const justUnlockedEndless = clearedStage === GAME_CONFIG.basicStageCount && !st.endlessUnlocked;

      st.beans += totalBeans;
      st.gold += totalGold;
      st.clearedStages += 1;
      st.ddaConsecutiveFails = 0; // 성공 시 DDA 실패 카운터 초기화
      st.currentStage = clearedStage + 1;
      if (st.currentStage > st.highestStage) st.highestStage = st.currentStage;
      if (justUnlockedEndless) st.endlessUnlocked = true;
      State.save();

      if (this.callbacks.onClear) {
        this.callbacks.onClear({
          clearedStage,
          spec,
          isOpenRun,
          baseBeans,
          baseGold,
          timeBeans,
          timeGold,
          comboGold,
          maxCombo: this.maxCombo,
          totalBeans,
          totalGold,
          justUnlockedEndless
        });
      }
    }
  };

  global.CBPuzzle = PuzzleController;
})(window);
