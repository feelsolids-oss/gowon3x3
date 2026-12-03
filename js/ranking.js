// ============================================================================
// js/ranking.js — 진안군 11개 읍·면 주간 대항전 & 하이브리드 온라인 랭킹 어댑터
// - GAME_CONFIG.RANKING_API.endpointUrl 입력 시 Firebase / Supabase / GAS 즉시 전환
// - 미연동 시 localStorage + 진안 11개 읍·면 AI 주민 시드 데이터로 즉시 풍성하게 동작
// ============================================================================

(function (global) {
  'use strict';

  const { GAME_CONFIG, JINAN_REGIONS, getCurrentWeekIndex, getWeeklyPickupInfo } = global.CBConfig;
  const State = global.CBState;

  const LOCAL_BOARD_KEY = 'coffeebrew_local_ranking_v1';

  // 진안군 11개 읍·면 + 타지역 손님 생동감 있는 주민 시드 (주차별 변동 시드 적용)
  const SEED_RESIDENTS = [
    { region: '진안읍', names: ['마이산다람쥐', '진안시장라떼', '브루단골바리스타', '군청앞아메리카노'] },
    { region: '용담면', names: ['용담호수바리스타', '물안개드라이버', '용담댐노을', '호반드립장인'] },
    { region: '안천면', names: ['안천커피러버', '구량천산책러', '안천고원아침', '시골카페매니아'] },
    { region: '동향면', names: ['동향수박바리스타', '천반산등산객', '동향솔바람', '수박청마스터'] },
    { region: '상전면', names: ['상전호반산책', '금강물빛카페', '상전원두헌터', '호수뷰힐링'] },
    { region: '백운면', names: ['백운고원사과왕', '덕태산구름', '백운꿀사과라떼', '산골로스터'] },
    { region: '성수면', names: ['성수산약초장인', '마이산남부단골', '성수편백향기', '솔잎아메리카노'] },
    { region: '마령면', names: ['마령면타코야끼', '활인동커피왕', '마령고원바람', '마령브런치러버'] },
    { region: '부귀면', names: ['부귀메타세콰이어', '모래재드라이브', '부귀편백숲', '부귀카페투어'] },
    { region: '정천면', names: ['정천면홍삼장인', '운장산호랑이', '정천홍삼라떼', '계곡물소리'] },
    { region: '주천면', names: ['주천운일암물멍', '구봉산정상커피', '주천곶감장인', '운일암캠퍼'] },
    { region: '타지역 손님', names: ['전주주말나들이', '대전마이산여행', '광주커피순례', '서울힐링캠퍼'] }
  ];

  // 결정적 의사난수 (같은 주에는 주민 점수가 일관되고, 매주 월요일마다 새롭게 갱신)
  function seededRand(seed) {
    let x = Math.sin(seed * 9301 + 49297) * 233280;
    return x - Math.floor(x);
  }

  function buildSeedEntries(weekIndex) {
    const entries = [];
    let idx = 1;
    SEED_RESIDENTS.forEach((group, rIdx) => {
      group.names.forEach((name, nIdx) => {
        const s = weekIndex * 100 + rIdx * 13 + nIdx * 7 + 1;
        const r1 = seededRand(s);
        const r2 = seededRand(s + 31);
        const r3 = seededRand(s + 77);

        const bestStage = Math.min(18, Math.max(2, Math.round(3 + r1 * 12)));
        const weeklyScore = Math.round(900 + bestStage * 280 + r2 * 2400);
        const cafeLevel = Math.min(7, Math.max(2, Math.round(2 + r3 * 4.5)));
        const interiorScore = Math.round(120 + cafeLevel * 95 + r1 * 480);
        const specialStars = Math.round(r2 * 8);
        const cafeScore = cafeLevel * 250 + interiorScore * 10 + specialStars * 320;

        entries.push({
          id: `ai_${weekIndex}_${idx++}`,
          nickname: name,
          region: group.region,
          bestStage,
          weeklyScore,
          cafeLevel,
          interiorScore,
          specialStars,
          cafeScore,
          isAi: true,
          isMe: false
        });
      });
    });
    return entries;
  }

  function buildMyEntry() {
    const st = State.get();
    const m = State.getMetrics();
    const wr = State.ensureWeeklyRecord();
    const owned = (st.gachaState && st.gachaState.ownedSpecials) || {};
    let specialStars = 0;
    Object.keys(owned).forEach((id) => {
      const info = State.getOwnedSpecial(id);
      if (info) specialStars += info.stars;
    });

    const nick = (st.profile && st.profile.nickname) || '내 커피브루 (나)';
    const region = (st.profile && st.profile.region) || '진안읍';

    return {
      id: 'me_local',
      nickname: nick,
      region,
      bestStage: Math.max(wr.bestStage, st.highestStage > 1 ? wr.bestStage : 1),
      weeklyScore: wr.weeklyScore,
      cafeLevel: m.cafeLevel.level,
      interiorScore: m.interiorScore,
      specialStars,
      cafeScore: State.getInteriorRankingScore(),
      isAi: false,
      isMe: true
    };
  }

  // ==================== 어댑터 1: 로컬 저장소 + 진안군 시드 주민 ====================
  const LocalRankingAdapter = {
    async fetchAll(weekIndex) {
      let extraLocal = [];
      try {
        const raw = localStorage.getItem(LOCAL_BOARD_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.weekIndex === weekIndex && Array.isArray(parsed.entries)) {
            extraLocal = parsed.entries;
          }
        }
      } catch {
        // ignore storage parse error
      }
      const seeds = buildSeedEntries(weekIndex);
      const me = buildMyEntry();
      const filteredExtra = extraLocal.filter((e) => e.id !== 'me_local');
      return [...seeds, ...filteredExtra, me];
    },

    async submitMe(weekIndex, entry) {
      try {
        localStorage.setItem(
          LOCAL_BOARD_KEY,
          JSON.stringify({ weekIndex, updatedAt: Date.now(), entries: [entry] })
        );
      } catch {
        // ignore
      }
      return { ok: true, mode: 'local' };
    }
  };

  // ==================== 어댑터 2: 외부 온라인 DB (Firebase / Supabase / GAS) ====================
  const RemoteRankingAdapter = {
    isConfigured() {
      const api = GAME_CONFIG.RANKING_API || {};
      return Boolean(api.endpointUrl && String(api.endpointUrl).trim().length > 5);
    },

    async fetchAll(weekIndex) {
      const api = GAME_CONFIG.RANKING_API;
      const headers = { Accept: 'application/json' };
      if (api.apiKey) {
        headers.apikey = api.apiKey;
        headers.Authorization = `Bearer ${api.apiKey}`;
      }
      const sep = api.endpointUrl.includes('?') ? '&' : '?';
      const url = `${api.endpointUrl}${sep}week=${weekIndex}`;
      const res = await fetch(url, { method: 'GET', headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const rawList = Array.isArray(json) ? json : Object.values(json || {});
      const me = buildMyEntry();
      const normalized = rawList
        .filter((x) => x && x.nickname)
        .map((x) => ({
          ...x,
          isMe: x.nickname === me.nickname && x.region === me.region
        }));
      if (!normalized.some((x) => x.isMe)) normalized.push(me);
      return normalized;
    },

    async submitMe(weekIndex, entry) {
      const api = GAME_CONFIG.RANKING_API;
      const headers = { 'Content-Type': 'application/json' };
      if (api.apiKey) {
        headers.apikey = api.apiKey;
        headers.Authorization = `Bearer ${api.apiKey}`;
      }
      const res = await fetch(api.endpointUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ weekIndex, ...entry })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { ok: true, mode: api.provider || 'remote' };
    }
  };

  // ==================== 공개 랭킹 서비스 ====================
  const RankingService = {
    async loadBoards() {
      const weekIndex = getCurrentWeekIndex();
      const pickup = getWeeklyPickupInfo();
      let entries;
      let isOnline = false;

      if (RemoteRankingAdapter.isConfigured()) {
        try {
          entries = await RemoteRankingAdapter.fetchAll(weekIndex);
          isOnline = true;
        } catch {
          entries = await LocalRankingAdapter.fetchAll(weekIndex);
        }
      } else {
        entries = await LocalRankingAdapter.fetchAll(weekIndex);
      }

      // 1) 주간 사천성 개인전 (점수 -> 최고 스테이지 내림차순)
      const individual = [...entries].sort((a, b) =>
        b.weeklyScore !== a.weeklyScore ? b.weeklyScore - a.weeklyScore : b.bestStage - a.bestStage
      );

      // 2) 진안 11개 읍·면 대항전 (인구 편차 공정 보정: 각 읍·면 상위 5명 점수 합산!)
      const regionMap = new Map();
      JINAN_REGIONS.forEach((r) => regionMap.set(r, []));
      entries.forEach((e) => {
        const reg = JINAN_REGIONS.includes(e.region) ? e.region : '타지역 손님';
        regionMap.get(reg).push(e);
      });

      const regions = JINAN_REGIONS.map((regionName) => {
        const list = regionMap.get(regionName) || [];
        const sorted = [...list].sort((a, b) => b.weeklyScore - a.weeklyScore);
        const top5 = sorted.slice(0, 5);
        const top5Sum = top5.reduce((acc, cur) => acc + (cur.weeklyScore || 0), 0);
        const ace = top5[0] || null;
        const hasMe = list.some((x) => x.isMe);
        return {
          region: regionName,
          top5Sum,
          topCount: top5.length,
          memberCount: list.length,
          aceName: ace ? ace.nickname : '-',
          hasMe
        };
      }).sort((a, b) => b.top5Sum - a.top5Sum);

      // 3) 베스트 카페 인테리어 순위
      const cafes = [...entries].sort((a, b) => b.cafeScore - a.cafeScore);

      return {
        weekIndex,
        countdownText: pickup.countdownText,
        isOnline,
        individual,
        regions,
        cafes,
        myEntry: buildMyEntry()
      };
    },

    async syncMyScore() {
      const weekIndex = getCurrentWeekIndex();
      const me = buildMyEntry();
      await LocalRankingAdapter.submitMe(weekIndex, me);
      if (RemoteRankingAdapter.isConfigured()) {
        try {
          await RemoteRankingAdapter.submitMe(weekIndex, me);
        } catch {
          // 오프라인 실패 시 로컬 유지
        }
      }
    }
  };

  global.CBRanking = RankingService;
})(window);
