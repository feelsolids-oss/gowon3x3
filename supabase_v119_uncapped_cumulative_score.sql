-- ============================================================================
-- supabase_v119_uncapped_cumulative_score.sql
-- 총점 상한(Cap) 완전 해제 + 단판(1게임) 플레이 시간 검증(>= 2.5초) + 서버 누적 합산 RPC
-- 모든 구문은 재실행해도 안전합니다 (IF EXISTS / CREATE OR REPLACE).
-- ============================================================================

-- 1) gowon_rankings / gowon_monthly_entries 점수 상한 CHECK 제약조건 완전 제거 (0 이상 무한 누적 허용)
ALTER TABLE public.gowon_rankings
  DROP CONSTRAINT IF EXISTS gowon_rankings_weekly_score_check;
ALTER TABLE public.gowon_rankings
  ADD CONSTRAINT gowon_rankings_weekly_score_check
  CHECK (weekly_score >= 0);

ALTER TABLE public.gowon_monthly_entries
  DROP CONSTRAINT IF EXISTS gowon_monthly_entries_monthly_score_check;
ALTER TABLE public.gowon_monthly_entries
  ADD CONSTRAINT gowon_monthly_entries_monthly_score_check
  CHECK (monthly_score >= 0);

ALTER TABLE public.gowon_monthly_entries
  DROP CONSTRAINT IF EXISTS gowon_monthly_entries_day_added_check;
ALTER TABLE public.gowon_monthly_entries
  ADD CONSTRAINT gowon_monthly_entries_day_added_check
  CHECK (day_added >= 0);

-- 2) 단판 검증 + 서버 누적 합산 RPC (add_verified_stage_score)
--    - 검증 기준: 오직 1판 플레이 시간 2.5초 미만의 비정상 매크로 클리어만 차단
--    - 정상 플레이 시간(>= 2.5초)이면 점수 크기 상한 없이 주간·월간 누적 점수에 실시간 합산
--    - 1기기 1주력계정(device_uuid) 어뷰징 방지 유지
CREATE OR REPLACE FUNCTION public.add_verified_stage_score(
  p_player_id text,
  p_week_key text,
  p_nickname text,
  p_region text,
  p_stage integer,
  p_gained_score bigint,
  p_play_duration_sec numeric,
  p_device_uuid text DEFAULT NULL,
  p_is_verified boolean DEFAULT false,
  p_target_place text DEFAULT '',
  p_cafe_vibe integer DEFAULT 10,
  p_build_level integer DEFAULT 0,
  p_deck_size integer DEFAULT 14,
  p_branch_count integer DEFAULT 1,
  p_equip_total_lv integer DEFAULT 0,
  p_master_tier integer DEFAULT 0,
  p_deck_snapshot jsonb DEFAULT NULL,
  p_avatar_config jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions', 'pg_temp'
AS $$
DECLARE
  c_min_clear_sec constant numeric := 2.5;
  v_month text := to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM');
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_gain bigint := coalesce(p_gained_score, 0);
  v_stage integer := greatest(1, least(9999, coalesce(p_stage, 1)));
  v_dev text := nullif(left(btrim(coalesce(p_device_uuid, '')), 64), '');
  v_nick text := left(coalesce(nullif(btrim(p_nickname), ''), '게스트 바리스타'), 12);
  v_region text;
  v_place text := left(btrim(coalesce(p_target_place, '')), 20);
  v_deck integer;
  v_snapshot jsonb := p_deck_snapshot;
  v_avatar jsonb := p_avatar_config;
  v_conflict text;
  v_new_weekly bigint := 0;
  v_new_monthly bigint := 0;
  v_is_guest boolean := false;
BEGIN
  IF p_player_id IS NULL OR char_length(btrim(p_player_id)) < 2 OR char_length(p_player_id) > 64 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'bad_player_id');
  END IF;

  IF v_gain <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_score');
  END IF;

  -- 유일한 치트 차단 규칙: 1판 클리어 시간 2.5초 미만의 비정상 기계적 매크로 차단
  IF p_play_duration_sec IS NULL OR p_play_duration_sec < c_min_clear_sec THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'too_fast', 'min_sec', c_min_clear_sec);
  END IF;

  v_is_guest := (p_player_id LIKE 'guest_%');
  v_region := CASE WHEN p_region = ANY (ARRAY[
      '진안읍','용담면','안천면','동향면','상전면','백운면',
      '성수면','마령면','부귀면','정천면','주천면','진안 방문객'
    ]::text[]) THEN p_region ELSE '진안읍' END;
  v_deck := CASE WHEN p_deck_size = ANY (ARRAY[14, 18, 22, 26, 30]) THEN p_deck_size ELSE 14 END;
  IF v_snapshot IS NOT NULL AND pg_column_size(v_snapshot) > 200000 THEN v_snapshot := NULL; END IF;
  IF v_avatar IS NOT NULL AND pg_column_size(v_avatar) > 20000 THEN v_avatar := NULL; END IF;

  -- 1) 주간 랭킹(gowon_rankings) 서버 누적 합산 (로그인 계정 전용)
  IF NOT v_is_guest AND p_week_key IS NOT NULL AND p_week_key ~ '^\d{4}-W\d{2}$' THEN
    IF v_dev IS NOT NULL AND char_length(v_dev) >= 8 THEN
      SELECT r.player_id INTO v_conflict
        FROM public.gowon_rankings r
       WHERE r.week_key = p_week_key AND r.device_uuid = v_dev
         AND r.player_id <> p_player_id AND r.player_id NOT LIKE 'guest_%'
       LIMIT 1;
      IF v_conflict IS NOT NULL THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'device_account_limit');
      END IF;
    END IF;

    INSERT INTO public.gowon_rankings AS r (
      player_id, week_key, nickname, town, region, weekly_score, max_stage,
      cafe_vibe, build_level, deck_size, branch_count, equip_total_lv, master_tier,
      deck_snapshot, avatar_config, target_place, is_verified, device_uuid, last_submit_at, updated_at
    ) VALUES (
      p_player_id, p_week_key, v_nick, v_region, v_region, v_gain, v_stage,
      greatest(0, least(200000, coalesce(p_cafe_vibe, 10))),
      greatest(0, least(6, coalesce(p_build_level, 0))),
      v_deck,
      greatest(1, least(11, coalesce(p_branch_count, 1))),
      greatest(0, least(40, coalesce(p_equip_total_lv, 0))),
      greatest(0, least(99, coalesce(p_master_tier, 0))),
      coalesce(v_snapshot, '{}'::jsonb), v_avatar, v_place,
      coalesce(p_is_verified, false), v_dev, now(), now()
    )
    ON CONFLICT (player_id, week_key) DO UPDATE SET
      nickname = EXCLUDED.nickname,
      town = EXCLUDED.town,
      region = EXCLUDED.region,
      weekly_score = COALESCE(r.weekly_score, 0) + v_gain,
      max_stage = GREATEST(COALESCE(r.max_stage, 1), v_stage),
      cafe_vibe = EXCLUDED.cafe_vibe,
      build_level = EXCLUDED.build_level,
      deck_size = EXCLUDED.deck_size,
      branch_count = EXCLUDED.branch_count,
      equip_total_lv = EXCLUDED.equip_total_lv,
      master_tier = EXCLUDED.master_tier,
      deck_snapshot = COALESCE(v_snapshot, r.deck_snapshot),
      avatar_config = COALESCE(EXCLUDED.avatar_config, r.avatar_config),
      target_place = CASE WHEN EXCLUDED.target_place = '' THEN r.target_place ELSE EXCLUDED.target_place END,
      is_verified = (COALESCE(r.is_verified, false) OR EXCLUDED.is_verified),
      device_uuid = COALESCE(EXCLUDED.device_uuid, r.device_uuid),
      last_submit_at = now(),
      updated_at = now()
    RETURNING weekly_score INTO v_new_weekly;
  END IF;

  -- 2) 월간 커피부릉(gowon_monthly_entries) 서버 누적 합산 (상한 없음!)
  IF v_dev IS NOT NULL AND char_length(v_dev) >= 8 THEN
    SELECT m.player_id INTO v_conflict
      FROM public.gowon_monthly_entries m
     WHERE m.month_key = v_month AND m.device_uuid = v_dev
       AND m.player_id <> p_player_id AND m.player_id NOT LIKE 'guest_%' AND m.monthly_score > 0
     LIMIT 1;
    IF v_conflict IS NOT NULL THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'device_account_limit');
    END IF;
  END IF;

  INSERT INTO public.gowon_monthly_entries AS m (
    month_key, player_id, nickname, town, region, is_jinan_local,
    dispatch_place, target_place, is_verified, device_uuid,
    monthly_score, day_key, day_added, avatar_config, last_submit_at, updated_at
  ) VALUES (
    v_month, p_player_id, v_nick, v_region, v_region, (v_region <> '진안 방문객'),
    v_place, v_place, coalesce(p_is_verified, false), v_dev,
    v_gain, v_today, v_gain, v_avatar, now(), now()
  )
  ON CONFLICT (month_key, player_id) DO UPDATE SET
    nickname = EXCLUDED.nickname,
    town = EXCLUDED.town,
    region = EXCLUDED.region,
    is_jinan_local = EXCLUDED.is_jinan_local,
    dispatch_place = CASE WHEN EXCLUDED.dispatch_place = '' THEN m.dispatch_place ELSE EXCLUDED.dispatch_place END,
    target_place = CASE WHEN EXCLUDED.target_place = '' THEN m.target_place ELSE EXCLUDED.target_place END,
    is_verified = (COALESCE(m.is_verified, false) OR EXCLUDED.is_verified),
    device_uuid = COALESCE(EXCLUDED.device_uuid, m.device_uuid),
    monthly_score = COALESCE(m.monthly_score, 0) + v_gain,
    day_key = v_today,
    day_added = CASE WHEN m.day_key = v_today THEN COALESCE(m.day_added, 0) + v_gain ELSE v_gain END,
    avatar_config = COALESCE(EXCLUDED.avatar_config, m.avatar_config),
    last_submit_at = now(),
    updated_at = now()
  RETURNING monthly_score INTO v_new_monthly;

  RETURN jsonb_build_object(
    'ok', true,
    'gained_score', v_gain,
    'week_key', p_week_key,
    'month_key', v_month,
    'weekly_score', v_new_weekly,
    'monthly_score', v_new_monthly
  );
END;
$$;

-- 3) 프로필·매장 정보 동기화용 submit_verified_score 도 점수 상한 제거 (기존 누적 점수 보존)
CREATE OR REPLACE FUNCTION public.submit_verified_score(
  p_player_id text,
  p_week_key text,
  p_nickname text,
  p_region text,
  p_weekly_score integer,
  p_max_stage integer,
  p_cafe_vibe integer,
  p_build_level integer,
  p_deck_size integer,
  p_branch_count integer,
  p_equip_total_lv integer,
  p_master_tier integer,
  p_deck_snapshot jsonb,
  p_avatar_config jsonb,
  p_target_place text,
  p_is_verified boolean,
  p_device_uuid text,
  p_play_duration_sec integer,
  p_cleared_stages integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_dev text := nullif(left(btrim(coalesce(p_device_uuid, '')), 64), '');
  v_region text;
  v_deck integer;
  v_snapshot jsonb := p_deck_snapshot;
  v_avatar jsonb := p_avatar_config;
  v_conflict text;
BEGIN
  IF p_player_id IS NULL OR char_length(btrim(p_player_id)) < 2 OR char_length(p_player_id) > 64 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'bad_player_id');
  END IF;
  IF p_week_key IS NULL OR p_week_key !~ '^\d{4}-W\d{2}$' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'bad_week_key');
  END IF;

  v_region := CASE WHEN p_region = ANY (ARRAY[
      '진안읍','용담면','안천면','동향면','상전면','백운면',
      '성수면','마령면','부귀면','정천면','주천면','진안 방문객'
    ]::text[]) THEN p_region ELSE '진안읍' END;
  v_deck := CASE WHEN p_deck_size = ANY (ARRAY[14, 18, 22, 26, 30]) THEN p_deck_size ELSE 14 END;
  IF v_snapshot IS NOT NULL AND pg_column_size(v_snapshot) > 200000 THEN v_snapshot := NULL; END IF;
  IF v_avatar IS NOT NULL AND pg_column_size(v_avatar) > 20000 THEN v_avatar := NULL; END IF;

  IF v_dev IS NOT NULL AND char_length(v_dev) >= 8 THEN
    SELECT r.player_id INTO v_conflict
      FROM public.gowon_rankings r
     WHERE r.week_key = p_week_key AND r.device_uuid = v_dev
       AND r.player_id <> p_player_id AND r.player_id NOT LIKE 'guest_%'
     LIMIT 1;
    IF v_conflict IS NOT NULL THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'device_account_limit');
    END IF;
  END IF;

  -- 점수 덮어쓰기 금지: 기존 누적 점수(r.weekly_score)를 유지하고 매장·프로필 정보만 안전 동기화
  INSERT INTO public.gowon_rankings AS r (
    player_id, week_key, nickname, town, region, weekly_score, max_stage, cafe_vibe, build_level,
    deck_size, branch_count, equip_total_lv, master_tier, deck_snapshot, avatar_config,
    target_place, is_verified, device_uuid, updated_at
  ) VALUES (
    p_player_id, p_week_key,
    left(coalesce(nullif(btrim(p_nickname), ''), '익명 바리스타'), 12),
    v_region, v_region, 0,
    greatest(1, least(9999, coalesce(p_max_stage, 1))),
    greatest(0, least(200000, coalesce(p_cafe_vibe, 10))),
    greatest(0, least(6, coalesce(p_build_level, 0))),
    v_deck,
    greatest(1, least(11, coalesce(p_branch_count, 1))),
    greatest(0, least(40, coalesce(p_equip_total_lv, 0))),
    greatest(0, least(99, coalesce(p_master_tier, 0))),
    coalesce(v_snapshot, '{}'::jsonb), v_avatar,
    left(coalesce(p_target_place, ''), 20), coalesce(p_is_verified, false), v_dev, now()
  )
  ON CONFLICT (player_id, week_key) DO UPDATE SET
    nickname = EXCLUDED.nickname,
    town = EXCLUDED.town,
    region = EXCLUDED.region,
    max_stage = GREATEST(COALESCE(r.max_stage, 1), EXCLUDED.max_stage),
    cafe_vibe = EXCLUDED.cafe_vibe,
    build_level = EXCLUDED.build_level,
    deck_size = EXCLUDED.deck_size,
    branch_count = EXCLUDED.branch_count,
    equip_total_lv = EXCLUDED.equip_total_lv,
    master_tier = EXCLUDED.master_tier,
    deck_snapshot = COALESCE(v_snapshot, r.deck_snapshot),
    avatar_config = COALESCE(EXCLUDED.avatar_config, r.avatar_config),
    target_place = CASE WHEN EXCLUDED.target_place = '' THEN r.target_place ELSE EXCLUDED.target_place END,
    is_verified = (COALESCE(r.is_verified, false) OR EXCLUDED.is_verified),
    device_uuid = COALESCE(EXCLUDED.device_uuid, r.device_uuid),
    updated_at = now();

  RETURN jsonb_build_object(
    'ok', true,
    'week_key', p_week_key,
    'weekly_score', (SELECT weekly_score FROM public.gowon_rankings WHERE player_id = p_player_id AND week_key = p_week_key)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.add_verified_stage_score(text, text, text, text, integer, bigint, numeric, text, boolean, text, integer, integer, integer, integer, integer, integer, jsonb, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_verified_score(text, text, text, text, integer, integer, integer, integer, integer, integer, integer, integer, jsonb, jsonb, text, boolean, text, integer, integer) TO anon, authenticated;
