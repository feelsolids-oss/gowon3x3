// ============================================================================
// 진안고원 마이산 사천성(Shisen-Sho) 핵심 엔진 & 진안군 특화 타일 14종
// - 외곽 1칸 패딩 그리드 지원 (가장자리 타일 바깥 우회 연결 가능)
// - 최대 2번 꺾임(직선 3구간 이하) 최단 경로 탐색
// - 막힘(Deadlock) 자동 감지 및 해결 가능한 셔플 보장
// ============================================================================

(function (global) {
  'use strict';

  // 전북특별자치도 진안군 대표 명소·특산물·고원 카페 메뉴 14종 타일
  const CAFE_TILES = [
    {
      id: 'maisan',
      name: '마이산',
      bg: '#E8F4FA',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <circle cx="48" cy="16" r="7" fill="#FFD56B"/>
        <path d="M6 48 L22 18 Q25 14 28 18 L38 48 Z" fill="#5D8766" stroke="#36573E" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M26 48 L40 20 Q43 16 46 20 L58 48 Z" fill="#4B7554" stroke="#2D4A33" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M10 48 Q32 42 54 48 L58 53 H6 Z" fill="#7EA874"/>
      </svg>`
    },
    {
      id: 'tapsa',
      name: '탑사돌탑',
      bg: '#F3ECE4',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <ellipse cx="32" cy="51" rx="20" ry="5" fill="#C4B6A6"/>
        <rect x="17" y="42" width="30" height="8" rx="4" fill="#8C8076" stroke="#574D45" stroke-width="2"/>
        <rect x="20" y="33" width="24" height="8" rx="4" fill="#9E9287" stroke="#574D45" stroke-width="2"/>
        <rect x="23" y="24" width="18" height="8" rx="4" fill="#8A7E74" stroke="#574D45" stroke-width="2"/>
        <rect x="26" y="16" width="12" height="7" rx="3.5" fill="#A69A8F" stroke="#574D45" stroke-width="2"/>
        <circle cx="32" cy="12" r="4" fill="#786C63" stroke="#574D45" stroke-width="1.8"/>
      </svg>`
    },
    {
      id: 'hongsam',
      name: '진안홍삼',
      bg: '#FFF0E6',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M32 22 C24 14 16 14 14 20 C19 22 25 22 32 22Z" fill="#5D9958"/>
        <path d="M32 22 C40 14 48 14 50 20 C45 22 39 22 32 22Z" fill="#4D8749"/>
        <circle cx="32" cy="14" r="3.5" fill="#E04646"/>
        <path d="M27 23 C25 32 24 38 20 49 M37 23 C39 32 40 38 44 49" stroke="#B84B32" stroke-width="5.5" stroke-linecap="round" fill="none"/>
        <ellipse cx="32" cy="31" rx="8" ry="10" fill="#C9563A" stroke="#85301D" stroke-width="2"/>
        <path d="M26 30h12M27 35h10" stroke="#85301D" stroke-width="1.5" opacity="0.6"/>
      </svg>`
    },
    {
      id: 'hongsam_latte',
      name: '홍삼라떼',
      bg: '#FBECE2',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <ellipse cx="31" cy="50" rx="19" ry="4.5" fill="#D4B294"/>
        <path d="M17 25h24v14c0 6.5-5.4 11-12 11s-12-4.5-12-11V25z" fill="#A94F35" stroke="#6E2E1C" stroke-width="2.2"/>
        <path d="M41 28h4.5c3.5 0 6 2.4 6 5.5s-2.5 5.5-6 5.5H41" fill="none" stroke="#6E2E1C" stroke-width="3.8" stroke-linecap="round"/>
        <ellipse cx="29" cy="25" rx="12" ry="3.8" fill="#F2D7B6"/>
        <path d="M29 27 C25 24 25 22 29 24 C33 22 33 24 29 27Z" fill="#C9563A"/>
        <path d="M24 17c0-3 2-4 2-6M33 17c0-3 2-4 2-6" stroke="#B87654" stroke-width="2.4" stroke-linecap="round" fill="none"/>
      </svg>`
    },
    {
      id: 'heukdwaeji',
      name: '진안흑돼지',
      bg: '#F3EEF5',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <polygon points="15,24 19,11 28,19" fill="#3E3B42" stroke="#222026" stroke-width="2"/>
        <polygon points="49,24 45,11 36,19" fill="#3E3B42" stroke="#222026" stroke-width="2"/>
        <circle cx="32" cy="35" r="18" fill="#4A464F" stroke="#222026" stroke-width="2.4"/>
        <circle cx="25" cy="31" r="2.4" fill="#FFF"/>
        <circle cx="39" cy="31" r="2.4" fill="#FFF"/>
        <ellipse cx="32" cy="40" rx="8.5" ry="6" fill="#F2A7B5" stroke="#B86B7B" stroke-width="1.8"/>
        <circle cx="29" cy="40" r="1.7" fill="#6E3B47"/>
        <circle cx="35" cy="40" r="1.7" fill="#6E3B47"/>
      </svg>`
    },
    {
      id: 'apple',
      name: '고원사과',
      bg: '#FFECEE',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M32 18c-8-4-18 2-18 14 0 12 8 21 15 21 2 0 3-1 3-1s1 1 3 1c7 0 15-9 15-21 0-12-10-18-18-14z" fill="#E3444B" stroke="#962328" stroke-width="2.4"/>
        <path d="M32 18 V10" stroke="#6E4427" stroke-width="3" stroke-linecap="round"/>
        <path d="M32 13 C38 8 45 10 46 15 C40 17 35 16 32 13Z" fill="#5CA357"/>
        <ellipse cx="23" cy="28" rx="3.5" ry="6" fill="#FF9AA0" opacity="0.7" transform="rotate(-15 23 28)"/>
      </svg>`
    },
    {
      id: 'watermelon',
      name: '고원수박',
      bg: '#EBF9EC',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M10 38 A22 22 0 0 0 54 38 L32 14 Z" fill="#469650" stroke="#296331" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M14 37 A18 18 0 0 0 50 37 L32 17 Z" fill="#F4F9E9"/>
        <path d="M17 36 A15 15 0 0 0 47 36 L32 19 Z" fill="#EF5664"/>
        <circle cx="28" cy="30" r="1.8" fill="#2D2322"/>
        <circle cx="36" cy="30" r="1.8" fill="#2D2322"/>
        <circle cx="32" cy="37" r="1.8" fill="#2D2322"/>
        <circle cx="24" cy="36" r="1.6" fill="#2D2322"/>
        <circle cx="40" cy="36" r="1.6" fill="#2D2322"/>
      </svg>`
    },
    {
      id: 'shiitake',
      name: '표고버섯',
      bg: '#F4EAE0',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M25 36h14l-2 16H27l-2-16z" fill="#F2DEC6" stroke="#9B7957" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M11 36 C11 20 20 14 32 14 C44 14 53 20 53 36 Z" fill="#8C593B" stroke="#52311D" stroke-width="2.4"/>
        <path d="M26 24 L38 24 M32 18 L32 30" stroke="#F8E7D2" stroke-width="3.2" stroke-linecap="round"/>
      </svg>`
    },
    {
      id: 'chili',
      name: '진안고추',
      bg: '#FFF1E8',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M40 16 C44 11 49 11 51 14" fill="none" stroke="#4D8A47" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M39 17 C45 20 46 31 39 40 C32 48 21 52 13 49 C18 44 24 39 27 32 C30 24 32 17 39 17 Z" fill="#E03838" stroke="#8F1D1D" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M35 17 C37 15 41 16 42 19 L37 22 Z" fill="#52944B"/>
        <path d="M35 25 C34 31 30 37 24 42" fill="none" stroke="#FF9B9B" stroke-width="2.4" stroke-linecap="round" opacity="0.7"/>
      </svg>`
    },
    {
      id: 'cherry_blossom',
      name: '마이산벚꽃',
      bg: '#FFF0F5',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <g transform="translate(32,32)">
          <ellipse cx="0" cy="-14" rx="7.5" ry="11" fill="#F9B5C8" stroke="#D17490" stroke-width="1.8"/>
          <ellipse cx="0" cy="-14" rx="7.5" ry="11" fill="#F9B5C8" stroke="#D17490" stroke-width="1.8" transform="rotate(72)"/>
          <ellipse cx="0" cy="-14" rx="7.5" ry="11" fill="#F9B5C8" stroke="#D17490" stroke-width="1.8" transform="rotate(144)"/>
          <ellipse cx="0" cy="-14" rx="7.5" ry="11" fill="#F9B5C8" stroke="#D17490" stroke-width="1.8" transform="rotate(216)"/>
          <ellipse cx="0" cy="-14" rx="7.5" ry="11" fill="#F9B5C8" stroke="#D17490" stroke-width="1.8" transform="rotate(288)"/>
          <circle cx="0" cy="0" r="6" fill="#FFE082" stroke="#D69A28" stroke-width="1.6"/>
        </g>
      </svg>`
    },
    {
      id: 'yongdam',
      name: '용담호',
      bg: '#E6F5FA',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <circle cx="32" cy="32" r="22" fill="#BCE3F5" stroke="#5393B8" stroke-width="2.4"/>
        <path d="M12 36 Q24 24 36 36 T52 36" fill="#6AA875"/>
        <path d="M11 38 C18 35 26 41 34 38 C42 35 48 40 53 38 L50 47 A20 20 0 0 1 14 47 Z" fill="#4696C2"/>
        <path d="M20 44 Q26 41 32 44 T44 44" fill="none" stroke="#E8F8FF" stroke-width="2.2" stroke-linecap="round"/>
      </svg>`
    },
    {
      id: 'gubongsan',
      name: '구봉산다리',
      bg: '#FFF4E2',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M6 49 L19 20 L31 49 Z" fill="#8C6D58" stroke="#523E31" stroke-width="2"/>
        <path d="M33 49 L45 18 L58 49 Z" fill="#785B48" stroke="#453328" stroke-width="2"/>
        <path d="M17 28 Q32 38 47 28" fill="none" stroke="#D94B43" stroke-width="4" stroke-linecap="round"/>
        <line x1="25" y1="32" x2="25" y2="26" stroke="#D94B43" stroke-width="1.8"/>
        <line x1="32" y1="33" x2="32" y2="27" stroke="#D94B43" stroke-width="1.8"/>
        <line x1="39" y1="32" x2="39" y2="26" stroke="#D94B43" stroke-width="1.8"/>
      </svg>`
    },
    {
      id: 'deodeok',
      name: '진안더덕',
      bg: '#F2EDFF',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M23 19 C23 12 32 10 35 16 C30 20 26 21 23 19Z" fill="#9A72CF"/>
        <path d="M41 19 C41 12 32 10 29 16 C34 20 38 21 41 19Z" fill="#7D54B5"/>
        <path d="M32 20 C24 22 22 33 26 43 C28 48 31 52 32 54 C33 52 36 48 38 43 C42 33 40 22 32 20 Z" fill="#DFBE8E" stroke="#8C6A3D" stroke-width="2.2"/>
        <path d="M26 29h12M26 35h12M28 41h8" stroke="#A68251" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`
    },
    {
      id: 'honey_tea',
      name: '진안꿀차',
      bg: '#FFF9D8',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <rect x="19" y="23" width="26" height="26" rx="7" fill="#F5B83D" stroke="#A36B14" stroke-width="2.4"/>
        <rect x="22" y="16" width="20" height="7" rx="3" fill="#FFF3D1" stroke="#A36B14" stroke-width="2"/>
        <polygon points="32,29 38,32.5 38,39.5 32,43 26,39.5 26,32.5" fill="#FFE285" stroke="#B87A14" stroke-width="1.8"/>
        <path d="M26 12 Q28 9 30 12M35 12 Q37 9 39 12" fill="none" stroke="#C98A2B" stroke-width="2" stroke-linecap="round"/>
      </svg>`
    }
  ];

  const TILE_MAP = Object.fromEntries(CAFE_TILES.map((t) => [t.id, t]));

  // 진안군 명소 여정 스테이지 구성
  const STAGE_PRESETS = [
    { name: '마이산 벚꽃길의 아침', rows: 4, cols: 6, types: 6, baseReward: 55, targetSec: 75, shape: 'full' },
    { name: '진안읍 로터리 시장 나들이', rows: 6, cols: 6, types: 9, baseReward: 75, targetSec: 110, shape: 'full' },
    { name: '용담호 물안개 드라이브', rows: 6, cols: 8, types: 11, baseReward: 95, targetSec: 145, shape: 'full' },
    { name: '마이산 탑사 천지탑 돌탑길', rows: 6, cols: 8, types: 12, baseReward: 115, targetSec: 155, shape: 'window' },
    { name: '구봉산 구름다리 단풍 산책', rows: 6, cols: 10, types: 14, baseReward: 140, targetSec: 190, shape: 'full' },
    { name: '운일암반일암 계곡 티타임', rows: 6, cols: 10, types: 14, baseReward: 160, targetSec: 195, shape: 'arch' }
  ];

  function getStageConfig(stageNum) {
    const idx = Math.min(stageNum - 1, STAGE_PRESETS.length - 1);
    const preset = STAGE_PRESETS[idx];
    if (stageNum > STAGE_PRESETS.length) {
      const cycle = STAGE_PRESETS[(stageNum - 1) % STAGE_PRESETS.length];
      return {
        ...cycle,
        rows: Math.max(6, cycle.rows),
        cols: Math.max(8, cycle.cols),
        types: Math.min(CAFE_TILES.length, Math.max(12, cycle.types)),
        baseReward: 150 + (stageNum - STAGE_PRESETS.length) * 15,
        targetSec: 185
      };
    }
    return { ...preset };
  }

  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function getActiveCoords(rows, cols, shape) {
    const coords = [];
    for (let r = 1; r <= rows; r++) {
      for (let c = 1; c <= cols; c++) {
        if (shape === 'window') {
          if ((r === 3 || r === 4) && (c === 4 || c === 5)) continue;
        } else if (shape === 'arch') {
          if (r === 1 && (c === 1 || c === cols)) continue;
          if (r === rows && (c === 1 || c === cols)) continue;
        }
        coords.push([r, c]);
      }
    }
    if (coords.length % 2 !== 0) coords.pop();
    return coords;
  }

  function createBoard(stageNum) {
    const config = getStageConfig(stageNum);
    const { rows, cols, types, shape } = config;
    const coords = getActiveCoords(rows, cols, shape);
    const pairCount = coords.length / 2;

    const chosenTypes = shuffleArray([...CAFE_TILES]).slice(0, Math.min(types, CAFE_TILES.length));
    const pool = [];
    for (let i = 0; i < pairCount; i++) {
      const tile = chosenTypes[i % chosenTypes.length];
      pool.push(tile.id, tile.id);
    }

    const grid = Array.from({ length: rows + 2 }, () => Array(cols + 2).fill(null));

    for (let attempt = 0; attempt < 25; attempt++) {
      shuffleArray(pool);
      for (let r = 0; r < rows + 2; r++) {
        for (let c = 0; c < cols + 2; c++) {
          grid[r][c] = null;
        }
      }
      coords.forEach(([r, c], idx) => {
        grid[r][c] = pool[idx];
      });
      if (findAnyValidPair(grid)) {
        break;
      }
    }

    return {
      stageNum,
      config,
      rows,
      cols,
      grid,
      totalTiles: coords.length,
      remainingTiles: coords.length
    };
  }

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

  function findAnyValidPair(grid) {
    const positionsByType = new Map();
    for (let r = 1; r < grid.length - 1; r++) {
      for (let c = 1; c < grid[0].length - 1; c++) {
        const id = grid[r][c];
        if (!id) continue;
        if (!positionsByType.has(id)) positionsByType.set(id, []);
        positionsByType.get(id).push([r, c]);
      }
    }

    for (const [, list] of positionsByType.entries()) {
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
      if (findAnyValidPair(grid)) {
        return true;
      }
    }
    const firstVal = values[0];
    const matchIdx = values.indexOf(firstVal, 1);
    if (matchIdx > 0) {
      [values[1], values[matchIdx]] = [values[matchIdx], values[1]];
      coords.forEach(([r, c], idx) => {
        grid[r][c] = values[idx];
      });
    }
    return !!findAnyValidPair(grid);
  }

  global.SichuanEngine = {
    CAFE_TILES,
    TILE_MAP,
    getStageConfig,
    createBoard,
    findPath,
    findAnyValidPair,
    shuffleRemaining
  };
})(window);
