// ============================================================================
// 진안군 테마 6x8 사천성(Shisen-Sho) 퍼즐 엔진
// - GAME_CONFIG.puzzleCols (6) x GAME_CONFIG.puzzleRows (8) = 48타일
// - 바깥 테두리 1칸 빈 공간 포함 -> (rows+2) x (cols+2) 그리드에서 최대 2번 꺾기 연결
// - 막힘(Deadlock) 자동 감지 및 해결 가능한 셔플 보장
// ============================================================================

(function (global) {
  'use strict';

  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /**
   * 단계별 사천성 보드 생성 (4x6 -> 6x6 -> 6x8, 외곽 1칸 패딩 포함)
   */
  function createBoard(stageNum) {
    const { TILE_THEMES, getStageSpec } = global.CoffeeBrewData;
    const spec = getStageSpec(stageNum);
    const cols = spec.cols;
    const rows = spec.rows;
    const totalTiles = cols * rows;
    const pairCount = totalTiles / 2;

    // 단계별 그림 종류 수(6종 ~ 최대 16종)만큼 선택해 짝 구성
    const typeCount = Math.min(spec.tileTypes, TILE_THEMES.length, pairCount);
    const chosenThemes = shuffleArray([...TILE_THEMES]).slice(0, typeCount);

    const pool = [];
    for (let i = 0; i < pairCount; i++) {
      const tile = chosenThemes[i % chosenThemes.length];
      pool.push(tile.id, tile.id);
    }

    const grid = Array.from({ length: rows + 2 }, () => Array(cols + 2).fill(null));

    // 즉시 연결 가능한 짝이 최소 1쌍 이상 있는 보드 생성
    for (let attempt = 0; attempt < 30; attempt++) {
      shuffleArray(pool);
      let idx = 0;
      for (let r = 1; r <= rows; r++) {
        for (let c = 1; c <= cols; c++) {
          grid[r][c] = pool[idx++];
        }
      }
      if (findAnyValidPair(grid)) break;
    }

    return {
      stageNum: spec.stage,
      stageName: spec.name,
      spec,
      rows,
      cols,
      grid,
      totalTiles,
      remainingTiles: totalTiles
    };
  }

  /**
   * 최대 2번 꺾기(<= 2 turns, 직선 3구간 이하) 최단 경로 탐색
   * 반환값: null 또는 [[r1,c1], [corner1], ..., [r2,c2]]
   */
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
      if ((nr === r2 && nc === c2) || grid[nr][nc] === null) {
        best[nr][nc][d] = 0;
        buckets[0].push({
          r: nr,
          c: nc,
          dir: d,
          turns: 0,
          corners: [[r1, c1]]
        });
      }
    }

    for (let t = 0; t <= 2; t++) {
      const queue = buckets[t];
      let head = 0;
      while (head < queue.length) {
        const cur = queue[head++];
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
          if (!isTarget && grid[nr][nc] !== null) continue;

          if (nt < best[nr][nc][nd]) {
            best[nr][nc][nd] = nt;
            const nextCorners =
              nd === cur.dir ? cur.corners : [...cur.corners, [cur.r, cur.c]];
            buckets[nt].push({
              r: nr,
              c: nc,
              dir: nd,
              turns: nt,
              corners: nextCorners
            });
          }
        }
      }
    }

    return null;
  }

  /**
   * 현재 보드에서 연결 가능한 쌍 1개 탐색 (힌트 및 막힘 감지용)
   */
  function findAnyValidPair(grid) {
    const byType = new Map();
    for (let r = 1; r < grid.length - 1; r++) {
      for (let c = 1; c < grid[0].length - 1; c++) {
        const id = grid[r][c];
        if (!id) continue;
        if (!byType.has(id)) byType.set(id, []);
        byType.get(id).push([r, c]);
      }
    }

    for (const [, list] of byType.entries()) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const [r1, c1] = list[i];
          const [r2, c2] = list[j];
          const path = findPath(grid, r1, c1, r2, c2);
          if (path) {
            return { a: [r1, c1], b: [r2, c2], path };
          }
        }
      }
    }
    return null;
  }

  /**
   * 남은 타일 위치는 유지한 채 패만 재셔플 (유효한 쌍이 반드시 생기도록 보장)
   */
  function shuffleRemaining(grid) {
    const coords = [];
    const values = [];
    for (let r = 1; r < grid.length - 1; r++) {
      for (let c = 1; c < grid[0].length - 1; c++) {
        if (grid[r][c] !== null) {
          coords.push([r, c]);
          values.push(grid[r][c]);
        }
      }
    }
    if (coords.length <= 2) return true;

    for (let attempt = 0; attempt < 40; attempt++) {
      shuffleArray(values);
      coords.forEach(([r, c], idx) => {
        grid[r][c] = values[idx];
      });
      if (findAnyValidPair(grid)) return true;
    }

    // 드문 경우: 같은 타일 2장을 인접 위치에 강제 배치
    const first = values[0];
    const matchIdx = values.indexOf(first, 1);
    if (matchIdx > 0) {
      [values[1], values[matchIdx]] = [values[matchIdx], values[1]];
      coords.forEach(([r, c], idx) => {
        grid[r][c] = values[idx];
      });
    }
    return !!findAnyValidPair(grid);
  }

  global.SichuanEngine = {
    createBoard,
    findPath,
    findAnyValidPair,
    shuffleRemaining
  };
})(window);
