-- ============================================================================
-- 진안고원사천성 (gowon3x3) — 11개 읍·면 랭킹전 'Top 3 고정 평균(÷3)' 뷰 마이그레이션 SQL
-- 적용 대상: Supabase Postgres (public.gowon_town_standings)
-- ============================================================================
-- [산출 규칙]
-- 1) 각 읍·면별 주간 득점자(weekly_score > 0)를 점수 내림차순 정렬
-- 2) 상위 최대 3명의 점수를 합산한 뒤 항상 고정 분모 3으로 나눈 반올림 정수 산출
--    -> 1명(9,000점) = 3,000점 / 2명(9,000+1,500점) = 3,500점 / 3명 이상 = 상위 3인 평균
-- 3) 기존 캐시 클라이언트 하위 호환을 위해 기존 1~5번 컬럼(top5_score 등) 순서를 유지하고
--    신규 컬럼(top3_avg_score, ace_score, top3_nicknames)을 뒤에 안전하게 추가합니다.
-- ============================================================================

CREATE OR REPLACE VIEW public.gowon_town_standings
WITH (security_invoker = true) AS
WITH ranked AS (
  SELECT
    r.week_key,
    r.town,
    r.nickname,
    r.weekly_score,
    row_number() OVER (
      PARTITION BY r.week_key, r.town
      ORDER BY r.weekly_score DESC, r.max_stage DESC, r.updated_at ASC, r.player_id ASC
    ) AS rn
  FROM public.gowon_rankings AS r
  WHERE r.weekly_score > 0
)
SELECT
  week_key,
  town,
  sum(CASE WHEN rn <= 5 THEN weekly_score ELSE 0::bigint END)::bigint AS top5_score,
  count(*)::integer AS participant_count,
  max(CASE WHEN rn = 1 THEN nickname ELSE NULL::text END) AS ace_nickname,
  round((sum(CASE WHEN rn <= 3 THEN weekly_score ELSE 0::bigint END)::numeric) / 3.0)::bigint AS top3_avg_score,
  coalesce(max(CASE WHEN rn = 1 THEN weekly_score ELSE NULL::bigint END), 0::bigint) AS ace_score,
  coalesce(array_agg(nickname ORDER BY rn) FILTER (WHERE rn <= 3), ARRAY[]::text[]) AS top3_nicknames
FROM ranked
GROUP BY week_key, town;

GRANT SELECT ON public.gowon_town_standings TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
