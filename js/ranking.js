// ============================================================================
// js/ranking.js — Supabase 클라우드 실시간 진안군 11개 읍·면 랭킹전 & 오프라인 폴백
// - @supabase/supabase-js@2 CDN 기반 실시간 조회 / upsert(5초 쓰로틀링) / RPC 응원
// - 키 미설정('YOUR_...') 또는 네트워크 장애 시 로컬 연습 리그로 자동 폴백
// ============================================================================

(function (global) {
  'use strict';

  const {
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    JINAN_REGIONS,
    BUILDING_STAGES,
    getCurrentWeekIndex,
    getKstWeekKey,
    getWeeklyPickupInfo
  } = global.CBConfig;
  const State = global.CBState;

  const LOCAL_BOARD_KEY = 'coffeebrew_local_ranking_v2';
  const SYNC_THROTTLE_MS = 5000;

  let sbClient = null;
  let lastRemoteSyncAt = 0;

  // 진안군 11개 읍·면 오프라인 연습 리그 시드 주민 (네트워크 미연동 시 자연스러운 폴백)
  const SEED_RESIDENTS = [
    { town: '진안읍', names: ['마이산다람쥐', '진안시장라떼', '브루단골바리스타', '군청앞아메리카노'] },
    { town: '용담면', names: ['용담호수바리스타', '물안개드라이버', '용담댐노을', '호반드립장인'] },
    { town: '안천면', names: ['안천커피러버', '구량천산책러', '안천고원아침', '시골카페매니아'] },
    { town: '동향면', names: ['동향수박바리스타', '천반산등산객', '동향솔바람', '수박청마스터'] },
    { town: '상전면', names: ['상전호반산책', '금강물빛카페', '상전원두헌터', '호수뷰힐링'] },
    { town: '백운면', names: ['백운고원사과왕', '덕태산구름', '백운꿀사과라떼', '산골로스터'] },
    { town: '성수면', names: ['성수산약초장인', '마이산남부단골', '성수편백향기', '솔잎아메리카노'] },
    { town: '마령면', names: ['마령면타코야끼', '활인동커피왕', '마령고원바람', '마령브런치러버'] },
    { town: '부귀면', names: ['부귀메타세콰이어', '모래재드라이브', '부귀편백숲', '부귀카페투어'] },
    { town: '정천면', names: ['정천면홍삼장인', '운장산호랑이', '정천홍삼라떼', '계곡물소리'] },
    { town: '주천면', names: ['주천운일암물멍', '구봉산정상커피', '주천곶감장인', '운일암캠퍼'] }
  ];

  function resolveSupabaseUrl(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed || /^YOUR_/i.test(trimmed)) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed.replace(/\/+$/, '');
    // 프로젝트 Ref만 입력해도 자동으로 https://<ref>.supabase.co 로 정규화
    if (/^[a-z0-9-]+$/i.test(trimmed)) return `https://${trimmed}.supabase.co`;
    return '';
  }

  function isSupabaseConfigured() {
    const url = resolveSupabaseUrl(SUPABASE_URL);
    const key = String(SUPABASE_ANON_KEY || '').trim();
    return Boolean(url && key && !/^YOUR_/i.test(key));
  }

  function getSupabaseClient() {
    if (sbClient) return sbClient;
    if (!isSupabaseConfigured()) return null;
    if (!global.supabase || typeof global.supabase.createClient !== 'function') return null;
    try {
      sbClient = global.supabase.createClient(resolveSupabaseUrl(SUPABASE_URL), String(SUPABASE_ANON_KEY).trim(), {
        auth: { persistSession: false, autoRefreshToken: false }
      });
      return sbClient;
    } catch {
      return null;
    }
  }

  function getBuildStageLabel(buildLevel) {
    const idx = Math.max(0, Math.min(BUILDING_STAGES.length - 1, Number(buildLevel) || 0));
    const st = BUILDING_STAGES[idx];
    return st ? st.shortName : '기초 데크';
  }

  // 내 현재 상태 -> gowon_rankings 레코드 정규화
  function buildMyPayload() {
    const st = State.get();
    const m = State.getMetrics();
    const wr = State.ensureWeeklyRecord();
    const prof = st.profile || { nickname: '', region: '진안읍', town: '진안읍', registered: false };
    const cleanNick = String(prof.nickname || '').trim().slice(0, 12);
    const rawTown = prof.town || prof.region || '진안읍';
    const safeTown = JINAN_REGIONS.includes(rawTown) ? rawTown : '진안읍';

    return {
      player_id: State.getPlayerId(),
      week_key: wr.weekKey || getKstWeekKey(),
      nickname: cleanNick || '익명 바리스타',
      town: safeTown,
      weekly_score: Math.min(10000000, Math.max(0, Math.round(wr.weeklyScore || 0))),
      max_stage: Math.max(1, Number(st.highestStage) || Number(wr.bestStage) || 1),
      cafe_vibe: Math.max(10, Math.round(m.interiorScore || 10)),
      build_level: Math.max(0, Number(st.buildingStage) || 0),
      deck_size: Math.max(14, Number(State.getGridSize()) || 14),
      updated_at: new Date().toISOString()
    };
  }

  function seededRand(seed) {
    const x = Math.sin(seed * 9301 + 49297) * 233280;
    return x - Math.floor(x);
  }

  function readLocalLikesMap(weekKey) {
    try {
      const raw = localStorage.getItem(LOCAL_BOARD_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.weekKey === weekKey && parsed.likesMap) {
          return parsed.likesMap;
        }
      }
    } catch {
      // ignore
    }
    return {};
  }

  function saveLocalLikesMap(weekKey, likesMap) {
    try {
      localStorage.setItem(LOCAL_BOARD_KEY, JSON.stringify({ weekKey, likesMap }));
    } catch {
      // ignore
    }
  }

  function buildOfflineFallback(weekKey, weekIndex) {
    const myPayload = buildMyPayload();
    const myId = myPayload.player_id;
    const likesMap = readLocalLikesMap(weekKey);
    const deckSizes = [14, 18, 22, 26, 30];
    const rows = [];
    let idx = 1;

    SEED_RESIDENTS.forEach((group, rIdx) => {
      group.names.forEach((name, nIdx) => {
        const s = weekIndex * 100 + rIdx * 13 + nIdx * 7 + 1;
        const r1 = seededRand(s);
        const r2 = seededRand(s + 31);
        const r3 = seededRand(s + 77);
        const pid = `ai_${weekKey}_${idx++}`;
        const maxStage = Math.min(18, Math.max(2, Math.round(3 + r1 * 12)));
        const weeklyScore = Math.round(900 + maxStage * 280 + r2 * 2400);
        const buildLevel = Math.min(4, Math.max(1, Math.round(1 + r3 * 3)));
        const deckSize = deckSizes[Math.min(4, Math.floor(r2 * 5))];
        const cafeVibe = Math.round(120 + buildLevel * 95 + r1 * 480);
        const baseLikes = Math.round(r3 * 18);

        rows.push({
          player_id: pid,
          week_key: weekKey,
          nickname: name,
          town: group.town,
          weekly_score: weeklyScore,
          max_stage: maxStage,
          cafe_vibe: cafeVibe,
          build_level: buildLevel,
          deck_size: deckSize,
          likes_count: baseLikes + (likesMap[pid] || 0),
          isMe: false
        });
      });
    });

    const myRow = {
      ...myPayload,
      likes_count: likesMap[myId] || 0,
      isMe: true
    };
    rows.push(myRow);

    const individual = [...rows]
      .sort((a, b) => (b.weekly_score !== a.weekly_score ? b.weekly_score - a.weekly_score : b.max_stage - a.max_stage))
      .slice(0, 50);

    const myIndivIdx = rows
      .slice()
      .sort((a, b) => (b.weekly_score !== a.weekly_score ? b.weekly_score - a.weekly_score : b.max_stage - a.max_stage))
      .findIndex((x) => x.isMe);

    // 11개 읍·면별 상위 5인 합산
    const townMap = new Map();
    JINAN_REGIONS.forEach((t) => townMap.set(t, []));
    rows.forEach((r) => {
      if (townMap.has(r.town)) townMap.get(r.town).push(r);
    });
    const towns = JINAN_REGIONS.map((town) => {
      const list = (townMap.get(town) || []).sort((a, b) => b.weekly_score - a.weekly_score);
      const top5 = list.slice(0, 5);
      const top5Score = top5.reduce((acc, cur) => acc + (cur.weekly_score || 0), 0);
      return {
        town,
        top5_score: top5Score,
        participant_count: list.length,
        ace_nickname: top5[0] ? top5[0].nickname : '도전자 대기 중',
        hasMe: myRow.town === town
      };
    }).sort((a, b) => (b.top5_score !== a.top5_score ? b.top5_score - a.top5_score : b.participant_count - a.participant_count));

    const cafes = [...rows]
      .sort((a, b) => (b.cafe_vibe !== a.cafe_vibe ? b.cafe_vibe - a.cafe_vibe : b.likes_count - a.likes_count))
      .slice(0, 30);

    return {
      isOnline: false,
      weekKey,
      weekIndex,
      countdownText: getWeeklyPickupInfo().countdownText,
      individual,
      towns,
      cafes,
      myRow,
      myIndivRank: myIndivIdx >= 0 ? myIndivIdx + 1 : null
    };
  }

  // ==================== 공개 랭킹 서비스 ====================
  const RankingService = {
    getBuildStageLabel,

    // 프로필 저장(force: true) 및 스테이지 클리어(최소 5초 쓰로틀링) 시 자동 upsert
    async syncMyScore(options = {}) {
      const force = Boolean(options && options.force);
      const now = Date.now();
      if (!force && now - lastRemoteSyncAt < SYNC_THROTTLE_MS) {
        return { ok: true, throttled: true };
      }

      const client = getSupabaseClient();
      if (!client) {
        return { ok: false, offline: true };
      }

      const payload = buildMyPayload();
      lastRemoteSyncAt = now;
      try {
        const { error } = await client
          .from('gowon_rankings')
          .upsert(payload, { onConflict: 'player_id,week_key' });
        if (error) {
          console.warn('[Ranking] Supabase upsert failed:', error.message);
          return { ok: false, error: error.message };
        }
        return { ok: true, online: true, payload };
      } catch (err) {
        console.warn('[Ranking] Network error on upsert:', err && err.message);
        return { ok: false, offline: true };
      }
    },

    // 3개 리더보드 실시간 조회 (실패 시 오프라인 연습 리그로 자동 폴백)
    async loadBoards() {
      const pickup = getWeeklyPickupInfo();
      const weekKey = pickup.weekKey || getKstWeekKey();
      const weekIndex = pickup.weekIndex;
      const client = getSupabaseClient();

      if (!client) {
        return buildOfflineFallback(weekKey, weekIndex);
      }

      const myPayload = buildMyPayload();
      const myId = myPayload.player_id;

      try {
        const [indivRes, townRes, cafeRes, myRes] = await Promise.all([
          client
            .from('gowon_rankings')
            .select('player_id, week_key, nickname, town, weekly_score, max_stage, cafe_vibe, build_level, deck_size, likes_count')
            .eq('week_key', weekKey)
            .order('weekly_score', { ascending: false })
            .order('max_stage', { ascending: false })
            .limit(50),
          client
            .from('gowon_town_standings')
            .select('week_key, town, top5_score, participant_count, ace_nickname')
            .eq('week_key', weekKey),
          client
            .from('gowon_rankings')
            .select('player_id, week_key, nickname, town, weekly_score, max_stage, cafe_vibe, build_level, deck_size, likes_count')
            .eq('week_key', weekKey)
            .order('cafe_vibe', { ascending: false })
            .order('likes_count', { ascending: false })
            .limit(30),
          client
            .from('gowon_rankings')
            .select('player_id, week_key, nickname, town, weekly_score, max_stage, cafe_vibe, build_level, deck_size, likes_count')
            .eq('week_key', weekKey)
            .eq('player_id', myId)
            .maybeSingle()
        ]);

        if (indivRes.error || townRes.error || cafeRes.error) {
          throw new Error((indivRes.error || townRes.error || cafeRes.error).message);
        }

        const normalizeRow = (r) => ({
          player_id: r.player_id,
          week_key: r.week_key || weekKey,
          nickname: r.nickname || '익명 바리스타',
          town: JINAN_REGIONS.includes(r.town) ? r.town : '진안읍',
          weekly_score: Number(r.weekly_score) || 0,
          max_stage: Number(r.max_stage) || 1,
          cafe_vibe: Number(r.cafe_vibe) || 10,
          build_level: Number(r.build_level) || 0,
          deck_size: Number(r.deck_size) || 14,
          likes_count: Number(r.likes_count) || 0,
          isMe: r.player_id === myId
        });

        const individual = (indivRes.data || []).map(normalizeRow);
        const cafes = (cafeRes.data || []).map(normalizeRow);
        const myRow = myRes && myRes.data ? normalizeRow(myRes.data) : { ...myPayload, likes_count: 0, isMe: true };

        // 내 개인 순위 계산 (상위 50위 안이면 바로 인덱스, 밖이면 나보다 점수 높은 인원 수 조회)
        let myIndivRank = null;
        const foundIdx = individual.findIndex((x) => x.isMe);
        if (foundIdx >= 0) {
          myIndivRank = foundIdx + 1;
        } else if (myRes && myRes.data) {
          const rankCountRes = await client
            .from('gowon_rankings')
            .select('player_id', { count: 'exact', head: true })
            .eq('week_key', weekKey)
            .gt('weekly_score', myRow.weekly_score);
          if (!rankCountRes.error && typeof rankCountRes.count === 'number') {
            myIndivRank = rankCountRes.count + 1;
          }
        }

        // 11개 읍·면 병합: 참여자가 0명인 읍·면도 빠짐없이 11개 전체 표시
        const standingByTown = new Map();
        (townRes.data || []).forEach((row) => {
          standingByTown.set(row.town, {
            town: row.town,
            top5_score: Number(row.top5_score) || 0,
            participant_count: Number(row.participant_count) || 0,
            ace_nickname: row.ace_nickname || '도전자 대기 중'
          });
        });

        const towns = JINAN_REGIONS.map((town) => {
          const found = standingByTown.get(town);
          return {
            town,
            top5_score: found ? found.top5_score : 0,
            participant_count: found ? found.participant_count : 0,
            ace_nickname: found && found.participant_count > 0 ? found.ace_nickname : '도전자 대기 중',
            hasMe: myRow.town === town
          };
        }).sort((a, b) =>
          b.top5_score !== a.top5_score ? b.top5_score - a.top5_score : b.participant_count - a.participant_count
        );

        return {
          isOnline: true,
          weekKey,
          weekIndex,
          countdownText: getWeeklyPickupInfo().countdownText,
          individual,
          towns,
          cafes,
          myRow,
          myIndivRank
        };
      } catch (err) {
        console.warn('[Ranking] Falling back to offline practice league:', err && err.message);
        return buildOfflineFallback(weekKey, weekIndex);
      }
    },

    // 베스트 카페 [♥ 응원] RPC 호출 (하루 1회/카페 제한)
    async likeCafe(targetPlayerId, targetWeekKey) {
      const myId = State.getPlayerId();
      if (!targetPlayerId) return { ok: false, reason: '대상 카페를 찾을 수 없어요.' };
      if (targetPlayerId === myId) {
        return { ok: false, reason: '내 카페에는 직접 응원할 수 없어요! 이웃 카페를 응원해 주세요 ☕' };
      }
      if (State.hasLikedCafeToday(targetPlayerId)) {
        return { ok: false, reason: '오늘은 이미 응원한 카페예요! 내일 다시 응원해 주세요 ♥' };
      }

      const weekKey = targetWeekKey || getKstWeekKey();
      const client = getSupabaseClient();

      if (client && !String(targetPlayerId).startsWith('ai_')) {
        try {
          const { error } = await client.rpc('increment_cafe_like', {
            target_player_id: targetPlayerId,
            target_week_key: weekKey
          });
          if (error) {
            return { ok: false, reason: `응원 전송에 실패했어요 (${error.message})` };
          }
          State.markCafeLikedToday(targetPlayerId);
          return { ok: true, online: true };
        } catch {
          return { ok: false, reason: '네트워크 연결을 확인한 뒤 다시 응원해 주세요.' };
        }
      }

      // 오프라인 연습 리그 폴백 응원
      const likesMap = readLocalLikesMap(weekKey);
      likesMap[targetPlayerId] = (likesMap[targetPlayerId] || 0) + 1;
      saveLocalLikesMap(weekKey, likesMap);
      State.markCafeLikedToday(targetPlayerId);
      return { ok: true, online: false };
    }
  };

  global.CBRanking = RankingService;
})(window);
