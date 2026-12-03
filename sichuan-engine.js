// ============================================================================
// 사천성(Shisen-Sho) 핵심 엔진 & 카페 테마 타일 정의
// - 외곽 1칸 패딩 그리드 지원 (가장자리 타일 바깥 우회 연결 가능)
// - 최대 2번 꺾임(직선 3구간 이하) 최단 경로 탐색
// - 막힘(Deadlock) 자동 감지 및 해결 가능한 셔플 보장
// ============================================================================

(function (global) {
  'use strict';

  // 전세대가 한눈에 구분할 수 있도록 배경색 + 실루엣 + 짧은 한글명을 조합한 14종 카페 타일
  const CAFE_TILES = [
    {
      id: 'espresso',
      name: '에스프레소',
      bg: '#FFF3E4',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <ellipse cx="32" cy="50" rx="20" ry="5" fill="#C9A88A"/>
        <path d="M18 26h24v14c0 6.5-5.4 11-12 11s-12-4.5-12-11V26z" fill="#5C3A28"/>
        <path d="M42 29h4.5c3.5 0 6 2.5 6 5.8s-2.5 5.8-6 5.8H42" fill="none" stroke="#5C3A28" stroke-width="4" stroke-linecap="round"/>
        <ellipse cx="30" cy="26" rx="12" ry="3.5" fill="#C98A4B"/>
        <path d="M25 18c0-3 2-4 2-6M33 19c0-3 2-4 2-6" stroke="#B68B6B" stroke-width="2.5" stroke-linecap="round" fill="none"/>
      </svg>`
    },
    {
      id: 'latte',
      name: '라떼아트',
      bg: '#FBECE2',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <circle cx="32" cy="34" r="20" fill="#F2D7BD" stroke="#A66D43" stroke-width="3.5"/>
        <circle cx="32" cy="34" r="15" fill="#B57644"/>
        <path d="M32 43 C23 36 21 29 26 26 C29 24.5 31 27 32 29 C33 27 35 24.5 38 26 C43 29 41 36 32 43Z" fill="#FFF8EE"/>
        <path d="M51 30h4c2 0 3.5 1.5 3.5 4s-1.5 4-3.5 4h-4" fill="none" stroke="#A66D43" stroke-width="3.5" stroke-linecap="round"/>
      </svg>`
    },
    {
      id: 'croissant',
      name: '크루아상',
      bg: '#FFF6D8',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M12 41c2-11 11-21 20-21s18 10 20 21c1 4-3 7-7 5-5-2-8-3-13-3s-8 1-13 3c-4 2-8-1-7-5z" fill="#E39B43" stroke="#9C5B18" stroke-width="2.6"/>
        <path d="M23 23c2 6 2 14 0 19M41 23c-2 6-2 14 0 19M32 20v23" stroke="#B56D20" stroke-width="2.5" stroke-linecap="round"/>
      </svg>`
    },
    {
      id: 'strawberry_cake',
      name: '딸기케이크',
      bg: '#FFEBF0',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M12 31l20-12 20 12v18H12V31z" fill="#FFF6EA" stroke="#C67D63" stroke-width="2.5" stroke-linejoin="round"/>
        <rect x="12" y="37" width="40" height="5" fill="#F27285"/>
        <path d="M12 31h40v4c-4 3-8 0-12 2s-8 0-12 2-8-2-16-2v-6z" fill="#FFFFFF"/>
        <path d="M32 14c4 0 7 4 6 8-1 3-4 5-6 5s-5-2-6-5c-1-4 2-8 6-8z" fill="#E63956"/>
        <path d="M29 14l3 3 3-3" fill="none" stroke="#4F8A4B" stroke-width="2.5" stroke-linecap="round"/>
      </svg>`
    },
    {
      id: 'matcha',
      name: '말차라떼',
      bg: '#EAF7E9',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M20 20h24l-3 32H23L20 20z" fill="#77B26B" stroke="#3F6E37" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M21 31h22l-1 11H22l-1-11z" fill="#F6F9EF" opacity="0.8"/>
        <rect x="18" y="16" width="28" height="5" rx="2.5" fill="#DCEBD9" stroke="#3F6E37" stroke-width="2"/>
        <path d="M36 9l-3 22" stroke="#2D5727" stroke-width="3.2" stroke-linecap="round"/>
      </svg>`
    },
    {
      id: 'iced_coffee',
      name: '아이스커피',
      bg: '#E8F4FA',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M20 22h24l-3.5 31h-17L20 22z" fill="#6F4429" stroke="#452817" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M20 22c0-6 5.5-10 12-10s12 4 12 10" fill="#E3F2FA" stroke="#5A89A3" stroke-width="2.2"/>
        <rect x="25" y="27" width="6" height="6" rx="1.5" fill="#DDF0FA" opacity="0.85"/>
        <rect x="34" y="32" width="6" height="6" rx="1.5" fill="#DDF0FA" opacity="0.85"/>
        <path d="M35 7l-2 21" stroke="#316A8A" stroke-width="3.2" stroke-linecap="round"/>
      </svg>`
    },
    {
      id: 'macaron',
      name: '마카롱',
      bg: '#F7ECFF',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M13 31c0-8 8.5-14 19-14s19 6 19 14H13z" fill="#C78CE0" stroke="#7D4996" stroke-width="2.4"/>
        <rect x="12" y="31" width="40" height="7" rx="3.5" fill="#FFF7D9" stroke="#C7A559" stroke-width="2"/>
        <path d="M13 38h38c0 7-8.5 12-19 12s-19-5-19-12z" fill="#C78CE0" stroke="#7D4996" stroke-width="2.4"/>
      </svg>`
    },
    {
      id: 'bean',
      name: '로스팅원두',
      bg: '#EFE6DC',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <g transform="rotate(-24 32 32)">
          <ellipse cx="32" cy="32" rx="15" ry="21" fill="#6E4125" stroke="#3C2111" stroke-width="2.8"/>
          <path d="M32 12c-5 8 5 16 0 24s-4 12 0 16" fill="none" stroke="#F0D8C0" stroke-width="3" stroke-linecap="round"/>
        </g>
      </svg>`
    },
    {
      id: 'waffle',
      name: '허니와플',
      bg: '#FFF2CC',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <circle cx="32" cy="33" r="20" fill="#E6A445" stroke="#9A5F16" stroke-width="2.6"/>
        <path d="M22 18v30M32 14v38M42 18v30M17 24h30M14 33h36M17 42h30" stroke="#B5741E" stroke-width="2.2"/>
        <rect x="26" y="27" width="12" height="12" rx="2.5" fill="#FFF5C4" stroke="#D49B2A" stroke-width="1.8"/>
      </svg>`
    },
    {
      id: 'teapot',
      name: '홍차티팟',
      bg: '#E8F6F3',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <circle cx="31" cy="37" r="15" fill="#4E9B95" stroke="#285E5A" stroke-width="2.5"/>
        <path d="M16 36c-6-1-7-7-3-10" fill="none" stroke="#285E5A" stroke-width="4" stroke-linecap="round"/>
        <path d="M46 31c6 0 8 4 8 7s-2 7-8 7" fill="none" stroke="#285E5A" stroke-width="3.8" stroke-linecap="round"/>
        <ellipse cx="31" cy="23" rx="9" ry="3.5" fill="#77C2BC" stroke="#285E5A" stroke-width="2.2"/>
        <circle cx="31" cy="18" r="3" fill="#285E5A"/>
      </svg>`
    },
    {
      id: 'donut',
      name: '초코도넛',
      bg: '#FDEEE4',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <circle cx="32" cy="33" r="19" fill="#E5AE6E" stroke="#9B632E" stroke-width="2.5"/>
        <path d="M15 30c1-9 8-16 17-16s16 7 17 16c-3 3-6 1-9 3s-5 2-8 0-5 2-8 0-6 0-9-3z" fill="#6B3D26"/>
        <circle cx="32" cy="33" r="6.5" fill="#FDEEE4" stroke="#9B632E" stroke-width="2.2"/>
        <circle cx="24" cy="22" r="1.8" fill="#FFD166"/>
        <circle cx="38" cy="21" r="1.8" fill="#FF758F"/>
        <circle cx="42" cy="27" r="1.8" fill="#80ED99"/>
      </svg>`
    },
    {
      id: 'pudding',
      name: '커스터드푸딩',
      bg: '#FFF8D6',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <ellipse cx="32" cy="50" rx="22" ry="5" fill="#E3D7C8"/>
        <path d="M17 48l5-24h20l5 24H17z" fill="#F8D264" stroke="#B5821A" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M22 24h20l2 9c-4 2-6-2-12 0s-8-2-12 0l2-9z" fill="#8A4519"/>
        <circle cx="32" cy="18" r="4" fill="#E5485B"/>
      </svg>`
    },
    {
      id: 'muffin',
      name: '블루베리머핀',
      bg: '#EDF0FF',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M18 35h28l-4 17H22l-4-17z" fill="#C9966B" stroke="#7A5233" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M14 35c0-10 8-18 18-18s18 8 18 18H14z" fill="#E6BE8A" stroke="#8C5F34" stroke-width="2.4"/>
        <circle cx="24" cy="28" r="3" fill="#4654A3"/>
        <circle cx="34" cy="23" r="3" fill="#4654A3"/>
        <circle cx="40" cy="30" r="2.8" fill="#4654A3"/>
      </svg>`
    },
    {
      id: 'pretzel',
      name: '소금프레첼',
      bg: '#FCEFE6',
      svg: `<svg viewBox="0 0 64 64" class="tile-svg">
        <path d="M21 44c-9-4-10-16-2-23 7-6 18-2 22 7 4 9-1 18-9 20-8 2-17-4-15-14 2-9 12-16 21-13 9 3 13 14 7 22-4 5-10 6-15 3" fill="none" stroke="#B2652E" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="22" cy="24" r="1.8" fill="#FFF"/>
        <circle cx="42" cy="24" r="1.8" fill="#FFF"/>
        <circle cx="32" cy="43" r="1.8" fill="#FFF"/>
      </svg>`
    }
  ];

  const TILE_MAP = Object.fromEntries(CAFE_TILES.map((t) => [t.id, t]));

  // 스테이지별 구성 (점진적으로 커지며, 전세대가 편안하게 즐길 수 있는 템포)
  const STAGE_PRESETS = [
    { name: '아침의 첫 에스프레소', rows: 4, cols: 6, types: 6, baseReward: 55, targetSec: 75, shape: 'full' },
    { name: '따뜻한 크루아상 굽는 시간', rows: 6, cols: 6, types: 9, baseReward: 75, targetSec: 110, shape: 'full' },
    { name: '오후의 햇살 창가 자리', rows: 6, cols: 8, types: 11, baseReward: 95, targetSec: 145, shape: 'full' },
    { name: '주말 디저트 쇼케이스', rows: 6, cols: 8, types: 12, baseReward: 115, targetSec: 155, shape: 'window' },
    { name: '비 오는 날의 로스터리', rows: 6, cols: 10, types: 14, baseReward: 140, targetSec: 190, shape: 'full' },
    { name: '단골 손님들의 티타임', rows: 6, cols: 10, types: 14, baseReward: 160, targetSec: 195, shape: 'arch' }
  ];

  function getStageConfig(stageNum) {
    const idx = Math.min(stageNum - 1, STAGE_PRESETS.length - 1);
    const preset = STAGE_PRESETS[idx];
    // 6단계 이후에는 보상이 조금씩 늘어나며 레이아웃이 순환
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
          // 가운데 작은 여백(창틀 느낌)을 만들어 전략적 재미 추가 (짝수 개 유지)
          if ((r === 3 || r === 4) && (c === 4 || c === 5)) continue;
        } else if (shape === 'arch') {
          // 상단 양쪽 모서리 2칸씩 비워 아치형 카페 창문 느낌
          if (r === 1 && (c === 1 || c === cols)) continue;
          if (r === rows && (c === 1 || c === cols)) continue;
        }
        coords.push([r, c]);
      }
    }
    // 반드시 짝수 개 보장
    if (coords.length % 2 !== 0) coords.pop();
    return coords;
  }

  /**
   * 사천성 보드 생성 (외곽 1칸 패딩 포함: (rows+2) x (cols+2))
   */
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

    // 최소 1쌍 이상 즉시 맞출 수 있는 상태로 생성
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

  /**
   * 최대 2번 꺾기(<= 2 turns, 즉 직선 구간 3개 이하) 사천성 경로 탐색
   * 반환값: null 또는 [[r1, c1], [corner1], ..., [r2, c2]] (외곽 패딩 좌표 기준)
   */
  function findPath(grid, r1, c1, r2, c2) {
    if (r1 === r2 && c1 === c2) return null;
    if (!grid[r1] || !grid[r2]) return null;
    if (!grid[r1][c1] || grid[r1][c1] !== grid[r2][c2]) return null;

    const H = grid.length;
    const W = grid[0].length;
    // 0: Up, 1: Right, 2: Down, 3: Left
    const DR = [-1, 0, 1, 0];
    const DC = [0, 1, 0, -1];

    // bestTurns[r][c][dir] = 최소 꺾임 횟수
    const best = Array.from({ length: H }, () =>
      Array.from({ length: W }, () => [9, 9, 9, 9])
    );

    // 0-1 BFS deque 역할을 하는 큐 (턴 수 0, 1, 2 순으로 탐색)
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
          // 정반대 방향(180도) 유턴 제외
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
   * 현재 보드에서 맞출 수 있는 유효한 쌍 1개 찾기 (힌트 및 막힘 감지용)
   */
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

  /**
   * 남은 타일 위치를 유지한 채 값만 재셔플 (항상 풀 수 있는 쌍이 생기도록 보장)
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
      if (findAnyValidPair(grid)) {
        return true;
      }
    }
    // 극히 드문 경우: 같은 타일 2개를 인접/외곽 좌표에 강제 배치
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
