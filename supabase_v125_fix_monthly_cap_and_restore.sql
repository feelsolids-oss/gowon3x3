-- ============================================================================
-- supabase_v125_fix_monthly_cap_and_restore.sql
-- 1) upsert_monthly_coffeevroom 내 구버전 400,000점 상한(LEAST(400000, ...)) 완전 제거
--    → 프로필·출장지 동기화 시 월간 누적 점수가 400,000점으로 깎이는 버그 영구 해결
-- 2) 구버전 400,000점 상한으로 깎였던 이번 달 유저 점수 자동 복구
-- ============================================================================

CREATE OR REPLACE FUNCTION public.upsert_monthly_coffeevroom(
  p_player_id text,
  p_nickname text,
  p_town text,
  p_is_jinan_local boolean,
  p_dispatch_place text,
  p_dispatch_note text,
  p_score_delta bigint,
  p_delivery_contact text DEFAULT NULL::text,
  p_is_verified boolean DEFAULT NULL::boolean,
  p_device_uuid text DEFAULT NULL::text,
  p_play_duration_sec integer DEFAULT 0,
  p_cleared_stages integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  v_month text := to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM');
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_delta bigint := greatest(0, coalesce(p_score_delta, 0));
  v_clean_dev text := nullif(left(btrim(coalesce(p_device_uuid, '')), 64), '');
  v_clean_town text := left(coalesce(nullif(btrim(p_town), ''), '진안읍'), 12);
  v_clean_place text := left(btrim(coalesce(p_dispatch_place, '')), 25);
  v_clean_contact text := left(btrim(coalesce(p_delivery_contact, '')), 40);
  v_conflict_pid text;
  v_score bigint;
  v_day_added bigint;
  v_row public.gowon_monthly_entries;
BEGIN
  IF p_player_id IS NULL OR char_length(p_player_id) < 2 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'bad_player_id');
  END IF;

  -- 1기기 1주력계정: 같은 달 같은 기기에서 다른 계정이 이미 점수를 올렸다면 점수 가산 차단
  IF v_delta > 0 AND v_clean_dev IS NOT NULL AND char_length(v_clean_dev) >= 8 THEN
    SELECT m.player_id INTO v_conflict_pid
      FROM public.gowon_monthly_entries m
     WHERE m.month_key = v_month AND m.device_uuid = v_clean_dev
       AND m.player_id <> p_player_id AND m.player_id NOT LIKE 'guest_%' AND m.monthly_score > 0
     LIMIT 1;
    IF v_conflict_pid IS NOT NULL THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'device_account_limit',
        'error', '이 기기에서는 이미 주력 계정으로 이번 달 랭킹이 등록되어 있습니다 (1기기 1계정 정책).');
    END IF;
  END IF;

  INSERT INTO public.gowon_monthly_entries (month_key, player_id)
  VALUES (v_month, p_player_id)
  ON CONFLICT (month_key, player_id) DO NOTHING;

  SELECT * INTO v_row FROM public.gowon_monthly_entries
   WHERE month_key = v_month AND player_id = p_player_id
   FOR UPDATE;

  IF v_row.day_key <> v_today THEN
    v_day_added := v_delta;
  ELSE
    v_day_added := coalesce(v_row.day_added, 0) + v_delta;
  END IF;

  -- v125: 상한(400,000점) 완전 제거 — 기존 점수를 절대 깎지 않고 그대로 보존·누적
  v_score := greatest(0, coalesce(v_row.monthly_score, 0) + v_delta);

  UPDATE public.gowon_monthly_entries SET
    nickname = left(coalesce(nullif(btrim(p_nickname), ''), v_row.nickname), 12),
    town = v_clean_town,
    region = v_clean_town,
    is_jinan_local = coalesce(p_is_jinan_local, v_clean_town <> '진안 방문객', v_row.is_jinan_local),
    dispatch_place = CASE WHEN v_clean_place = '' THEN v_row.dispatch_place ELSE v_clean_place END,
    target_place = CASE WHEN v_clean_place = '' THEN v_row.target_place ELSE v_clean_place END,
    delivery_contact = CASE WHEN v_clean_contact = '' THEN v_row.delivery_contact ELSE v_clean_contact END,
    is_verified = (coalesce(v_row.is_verified, false) OR coalesce(p_is_verified, false)),
    device_uuid = coalesce(v_clean_dev, v_row.device_uuid),
    dispatch_note = CASE WHEN coalesce(btrim(p_dispatch_note), '') = '' THEN v_row.dispatch_note
                         ELSE left(btrim(p_dispatch_note), 35) END,
    is_reviewed = CASE WHEN coalesce(btrim(p_dispatch_note), '') = '' THEN v_row.is_reviewed
                       WHEN coalesce(btrim(p_dispatch_note), '') <> v_row.dispatch_note THEN false
                       ELSE v_row.is_reviewed END,
    monthly_score = v_score,
    day_key = v_today,
    day_added = v_day_added,
    last_submit_at = now(),
    updated_at = now()
  WHERE month_key = v_month AND player_id = p_player_id;

  RETURN jsonb_build_object(
    'ok', true,
    'month_key', v_month,
    'monthly_score', v_score,
    'day_added', v_day_added,
    'applied_delta', v_delta
  );
END;
$function$;

-- 2) 이번 달 gowon_monthly_entries에서 400,000점 상한에 걸려 깎였던 점수 복구
--    (이번 주 gowon_rankings 점수가 더 높으면 최소 주간 점수 이상으로 즉시 복원)
UPDATE public.gowon_monthly_entries m
SET monthly_score = GREATEST(m.monthly_score, r.max_weekly),
    updated_at = now()
FROM (
  SELECT player_id, MAX(weekly_score) AS max_weekly
  FROM public.gowon_rankings
  WHERE updated_at >= date_trunc('month', now() AT TIME ZONE 'Asia/Seoul') AT TIME ZONE 'Asia/Seoul'
  GROUP BY player_id
) r
WHERE m.month_key = to_char(now() AT TIME ZONE 'Asia/Seoul', 'YYYY-MM')
  AND m.player_id = r.player_id
  AND m.monthly_score < r.max_weekly;
