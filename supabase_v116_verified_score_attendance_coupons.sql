-- ============================================================================
-- supabase_v116_verified_score_attendance_coupons.sql
-- 1) 랭킹 치트 방지: gowon_rankings 직접 쓰기 차단 + submit_verified_score RPC(서버 검증)
--    월간 upsert_monthly_coffeevroom 에도 플레이 시간·클리어 수·기기 검증 추가
-- 2) 7일 출석부(gowon_attendance_claims) : 1기기(device_uuid) 1일 1회 서버 중복 방지
-- 3) 7일 차 아메리카노 대왕사이즈 쿠폰(user_coupons) 발급 / 조회 / 사용
-- 4) 매장 QR 진안인증(mark_store_verified)
-- 모든 구문은 재실행해도 안전합니다 (IF NOT EXISTS / CREATE OR REPLACE).
-- ============================================================================

-- ---------------------------------------------------------------- 0) 컬럼
ALTER TABLE public.gowon_rankings
  ADD COLUMN IF NOT EXISTS last_submit_at timestamptz;
ALTER TABLE public.gowon_monthly_entries
  ADD COLUMN IF NOT EXISTS last_submit_at timestamptz;

-- ---------------------------------------------------------------- 1) 주간 랭킹 서버 검증 RPC
-- 검증 규칙
--  · 스테이지당 최소 3초: play_duration_sec >= 3 * cleared_stages
--  · 이론상 최대 1판 점수 4,000 초과 차단 (400+160*10 + 시간보너스 ≤640 + 콤보 ≤1,200 = 3,840)
--  · 점수 상승은 cleared_stages >= 1 증거가 있을 때만 허용
--  · 보고된 플레이 시간은 마지막 제출 이후 실제 경과 시간(+120초 여유)을 넘을 수 없음
--  · device_uuid 당 같은 주(week_key)에는 주력 1계정만 허용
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
  c_min_sec_per_stage constant integer := 3;
  c_max_run_score constant integer := 4000;
  v_dev text := nullif(left(btrim(coalesce(p_device_uuid, '')), 64), '');
  v_clear integer := greatest(0, least(500, coalesce(p_cleared_stages, 0)));
  v_play integer := greatest(0, coalesce(p_play_duration_sec, 0));
  v_in_score integer := greatest(0, coalesce(p_weekly_score, 0));
  v_region text;
  v_row public.gowon_rankings;
  v_found boolean := false;
  v_conflict text;
  v_max_stage integer;
  v_deck integer;
  v_snapshot jsonb := p_deck_snapshot;
  v_avatar jsonb := p_avatar_config;
BEGIN
  IF p_player_id IS NULL OR char_length(btrim(p_player_id)) < 2 OR char_length(p_player_id) > 64 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'bad_player_id');
  END IF;
  IF p_week_key IS NULL OR p_week_key !~ '^\d{4}-W\d{2}$' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'bad_week_key');
  END IF;
  IF v_in_score > c_max_run_score THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'score_exceeds_max');
  END IF;
  IF v_clear > 0 AND v_play < c_min_sec_per_stage * v_clear THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'too_fast');
  END IF;
  IF v_in_score > 0 AND (v_dev IS NULL OR char_length(v_dev) < 8) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'device_required');
  END IF;

  v_region := CASE WHEN p_region = ANY (ARRAY[
      '진안읍','용담면','안천면','동향면','상전면','백운면',
      '성수면','마령면','부귀면','정천면','주천면','진안 방문객'
    ]::text[]) THEN p_region ELSE '진안읍' END;

  SELECT * INTO v_row FROM public.gowon_rankings
   WHERE player_id = p_player_id AND week_key = p_week_key
   FOR UPDATE;
  v_found := FOUND;

  IF v_found THEN
    IF v_row.last_submit_at IS NOT NULL
       AND v_play > extract(epoch FROM (now() - v_row.last_submit_at)) + 120 THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'time_mismatch');
    END IF;
    IF v_in_score > coalesce(v_row.weekly_score, 0) AND v_clear < 1 THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'no_evidence');
    END IF;
  ELSIF v_in_score > 0 AND v_clear < 1 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'no_evidence');
  END IF;

  -- 1기기 1주력계정 (같은 주 · 같은 device_uuid 의 다른 계정이 이미 있으면 차단)
  IF v_dev IS NOT NULL THEN
    SELECT r.player_id INTO v_conflict
      FROM public.gowon_rankings r
     WHERE r.week_key = p_week_key AND r.device_uuid = v_dev AND r.player_id <> p_player_id
       AND r.player_id NOT LIKE 'guest_%'
     LIMIT 1;
    IF v_conflict IS NOT NULL THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'device_account_limit');
    END IF;
  END IF;

  v_max_stage := greatest(1, least(9999, coalesce(p_max_stage, 1)));
  IF v_found THEN
    v_max_stage := least(v_max_stage, greatest(coalesce(v_row.max_stage, 1), 1) + v_clear + 1);
    v_max_stage := greatest(v_max_stage, coalesce(v_row.max_stage, 1));
  END IF;
  v_deck := CASE WHEN p_deck_size = ANY (ARRAY[14, 18, 22, 26, 30]) THEN p_deck_size ELSE 14 END;
  IF v_snapshot IS NOT NULL AND pg_column_size(v_snapshot) > 200000 THEN v_snapshot := NULL; END IF;
  IF v_avatar IS NOT NULL AND pg_column_size(v_avatar) > 20000 THEN v_avatar := NULL; END IF;

  INSERT INTO public.gowon_rankings AS r (
    player_id, week_key, nickname, town, region, weekly_score, max_stage, cafe_vibe, build_level,
    deck_size, branch_count, equip_total_lv, master_tier, deck_snapshot, avatar_config,
    target_place, is_verified, device_uuid, last_submit_at, updated_at
  ) VALUES (
    p_player_id, p_week_key,
    left(coalesce(nullif(btrim(p_nickname), ''), '익명 바리스타'), 12),
    v_region, v_region, v_in_score, v_max_stage,
    greatest(0, least(200000, coalesce(p_cafe_vibe, 10))),
    greatest(0, least(6, coalesce(p_build_level, 0))),
    v_deck,
    greatest(1, least(11, coalesce(p_branch_count, 1))),
    greatest(0, least(40, coalesce(p_equip_total_lv, 0))),
    greatest(0, least(99, coalesce(p_master_tier, 0))),
    coalesce(v_snapshot, '{}'::jsonb), v_avatar,
    left(coalesce(p_target_place, ''), 20), coalesce(p_is_verified, false), v_dev, now(), now()
  )
  ON CONFLICT (player_id, week_key) DO UPDATE SET
    nickname = EXCLUDED.nickname,
    town = EXCLUDED.town,
    region = EXCLUDED.region,
    weekly_score = greatest(coalesce(r.weekly_score, 0), EXCLUDED.weekly_score),
    max_stage = EXCLUDED.max_stage,
    cafe_vibe = EXCLUDED.cafe_vibe,
    build_level = EXCLUDED.build_level,
    deck_size = EXCLUDED.deck_size,
    branch_count = EXCLUDED.branch_count,
    equip_total_lv = EXCLUDED.equip_total_lv,
    master_tier = EXCLUDED.master_tier,
    deck_snapshot = coalesce(v_snapshot, r.deck_snapshot),
    avatar_config = coalesce(EXCLUDED.avatar_config, r.avatar_config),
    target_place = CASE WHEN EXCLUDED.target_place = '' THEN r.target_place ELSE EXCLUDED.target_place END,
    is_verified = (coalesce(r.is_verified, false) OR EXCLUDED.is_verified),
    device_uuid = coalesce(EXCLUDED.device_uuid, r.device_uuid),
    last_submit_at = now(),
    updated_at = now();

  RETURN jsonb_build_object('ok', true, 'week_key', p_week_key,
    'weekly_score', (SELECT weekly_score FROM public.gowon_rankings WHERE player_id = p_player_id AND week_key = p_week_key));
END;
$$;

-- 클라이언트가 gowon_rankings 를 직접 INSERT/UPDATE 하지 못하도록 차단 (조회는 기존 컬럼 GRANT 유지)
DROP POLICY IF EXISTS "랭킹 점수 갱신" ON public.gowon_rankings;
DROP POLICY IF EXISTS "랭킹 신규 등록" ON public.gowon_rankings;
REVOKE INSERT, UPDATE, DELETE ON public.gowon_rankings FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------- 2) 월간 랭킹 서버 검증 강화
DROP FUNCTION IF EXISTS public.upsert_monthly_coffeevroom(text, text, text, boolean, text, text, bigint, text, boolean, text);

CREATE OR REPLACE FUNCTION public.upsert_monthly_coffeevroom(
  p_player_id text,
  p_nickname text,
  p_town text,
  p_is_jinan_local boolean,
  p_dispatch_place text,
  p_dispatch_note text,
  p_score_delta bigint,
  p_delivery_contact text DEFAULT NULL,
  p_is_verified boolean DEFAULT NULL,
  p_device_uuid text DEFAULT NULL,
  p_play_duration_sec integer DEFAULT 0,
  p_cleared_stages integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions', 'pg_temp'
AS $$
DECLARE
  c_min_sec_per_stage constant integer := 3;
  c_max_run_score constant integer := 4000;
  v_month text := to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM');
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_delta bigint := greatest(0, least(10000, coalesce(p_score_delta, 0)));
  v_clear integer := greatest(0, least(500, coalesce(p_cleared_stages, 0)));
  v_play integer := greatest(0, coalesce(p_play_duration_sec, 0));
  v_clean_dev text := nullif(left(btrim(coalesce(p_device_uuid, '')), 64), '');
  v_clean_town text := left(coalesce(nullif(btrim(p_town), ''), '진안읍'), 12);
  v_clean_place text := left(btrim(coalesce(p_dispatch_place, '')), 25);
  v_clean_contact text := left(btrim(coalesce(p_delivery_contact, '')), 40);
  v_conflict_pid text;
  v_allowed bigint;
  v_score bigint;
  v_day_added bigint;
  v_row public.gowon_monthly_entries;
BEGIN
  IF p_player_id IS NULL OR char_length(p_player_id) < 4 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'bad_player_id');
  END IF;

  IF v_clear > 0 AND v_play < c_min_sec_per_stage * v_clear THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'too_fast');
  END IF;

  IF v_delta > 0 THEN
    IF v_clean_dev IS NULL OR char_length(v_clean_dev) < 8 THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'device_required');
    END IF;
    IF v_clear < 1 THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'no_evidence');
    END IF;
    IF v_delta > v_clear::bigint * c_max_run_score THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'score_exceeds_max');
    END IF;
  END IF;

  -- 1기기 1주력계정: 같은 달 같은 기기에서 다른 계정이 이미 점수를 올렸다면 차단
  IF v_clean_dev IS NOT NULL AND char_length(v_clean_dev) >= 8 THEN
    SELECT m.player_id INTO v_conflict_pid
      FROM public.gowon_monthly_entries m
     WHERE m.month_key = v_month AND m.device_uuid = v_clean_dev
       AND m.player_id <> p_player_id AND m.player_id NOT LIKE 'guest_%' AND m.monthly_score > 0
     LIMIT 1;
    IF v_conflict_pid IS NOT NULL AND v_delta > 0 THEN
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

  IF v_row.last_submit_at IS NOT NULL
     AND v_play > extract(epoch FROM (now() - v_row.last_submit_at)) + 120 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'time_mismatch');
  END IF;

  IF v_row.day_key <> v_today THEN
    v_allowed := v_delta;
    v_day_added := v_delta;
  ELSE
    v_allowed := greatest(0, least(v_delta, 10000 - v_row.day_added));
    v_day_added := v_row.day_added + v_allowed;
  END IF;

  v_score := least(400000, v_row.monthly_score + v_allowed);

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

  RETURN jsonb_build_object('ok', true, 'month_key', v_month, 'monthly_score', v_score,
                            'day_added', v_day_added, 'applied_delta', v_allowed);
END;
$$;

-- ---------------------------------------------------------------- 3) 쿠폰 테이블
CREATE TABLE IF NOT EXISTS public.user_coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_nickname text NOT NULL,
  region text NOT NULL DEFAULT '진안읍',
  device_uuid text NOT NULL,
  player_id text,
  coupon_type text NOT NULL DEFAULT 'MEGA_AMERICANO' CHECK (coupon_type IN ('MEGA_AMERICANO')),
  status text NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE', 'USED', 'EXPIRED')),
  issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  used_at timestamptz,
  used_store text
);
CREATE INDEX IF NOT EXISTS idx_user_coupons_device ON public.user_coupons (device_uuid, status);
CREATE INDEX IF NOT EXISTS idx_user_coupons_nick ON public.user_coupons (lower(user_nickname), status);
ALTER TABLE public.user_coupons ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_coupons FROM PUBLIC, anon, authenticated;

-- 7일 출석부 (기기별 하루 1회 서버 중복 방지)
CREATE TABLE IF NOT EXISTS public.gowon_attendance_claims (
  device_uuid text NOT NULL,
  kst_date date NOT NULL,
  cycle_no integer NOT NULL DEFAULT 1,
  day_no integer NOT NULL CHECK (day_no BETWEEN 1 AND 7),
  player_id text,
  nickname text,
  region text,
  coupon_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (device_uuid, kst_date)
);
ALTER TABLE public.gowon_attendance_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gowon_attendance_claims FROM PUBLIC, anon, authenticated;

-- 출석 현황 조회 (도장 찍기 없이)
CREATE OR REPLACE FUNCTION public.get_attendance_status(p_device_uuid text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_dev text := nullif(left(btrim(coalesce(p_device_uuid, '')), 64), '');
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_last public.gowon_attendance_claims;
BEGIN
  IF v_dev IS NULL OR char_length(v_dev) < 8 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'device_required');
  END IF;
  SELECT * INTO v_last FROM public.gowon_attendance_claims
   WHERE device_uuid = v_dev ORDER BY kst_date DESC LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', true, 'stamped_days', 0, 'claimed_today', false, 'cycle_no', 1);
  END IF;
  IF v_last.kst_date = v_today THEN
    RETURN jsonb_build_object('ok', true, 'stamped_days', v_last.day_no, 'claimed_today', true, 'cycle_no', v_last.cycle_no);
  END IF;
  RETURN jsonb_build_object('ok', true,
    'stamped_days', CASE WHEN v_last.day_no >= 7 THEN 0 ELSE v_last.day_no END,
    'claimed_today', false,
    'cycle_no', CASE WHEN v_last.day_no >= 7 THEN v_last.cycle_no + 1 ELSE v_last.cycle_no END);
END;
$$;

-- 오늘의 출석 도장 (사천성 1판 클리어 직후 호출). 7일 차에는 쿠폰도 함께 발급
CREATE OR REPLACE FUNCTION public.claim_attendance(
  p_device_uuid text,
  p_player_id text,
  p_nickname text,
  p_region text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_dev text := nullif(left(btrim(coalesce(p_device_uuid, '')), 64), '');
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_last public.gowon_attendance_claims;
  v_next integer;
  v_cycle integer;
  v_nick text := left(coalesce(nullif(btrim(p_nickname), ''), '게스트 바리스타'), 12);
  v_region text := left(coalesce(nullif(btrim(p_region), ''), '진안읍'), 12);
  v_coupon_id uuid := NULL;
  v_coupon jsonb := NULL;
  v_issued timestamptz;
  v_expires timestamptz;
BEGIN
  IF v_dev IS NULL OR char_length(v_dev) < 8 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'device_required');
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('att:' || v_dev));

  SELECT * INTO v_last FROM public.gowon_attendance_claims
   WHERE device_uuid = v_dev ORDER BY kst_date DESC LIMIT 1;

  IF FOUND AND v_last.kst_date = v_today THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_claimed_today', 'day_no', v_last.day_no);
  END IF;

  IF NOT FOUND THEN
    v_next := 1; v_cycle := 1;
  ELSIF v_last.day_no >= 7 THEN
    v_next := 1; v_cycle := v_last.cycle_no + 1;
  ELSE
    v_next := v_last.day_no + 1; v_cycle := v_last.cycle_no;
  END IF;

  IF v_next = 7 THEN
    INSERT INTO public.user_coupons (user_nickname, region, device_uuid, player_id, coupon_type)
    VALUES (v_nick, v_region, v_dev, left(p_player_id, 64), 'MEGA_AMERICANO')
    RETURNING id, issued_at, expires_at INTO v_coupon_id, v_issued, v_expires;
    v_coupon := jsonb_build_object('id', v_coupon_id, 'coupon_type', 'MEGA_AMERICANO',
                                   'issued_at', v_issued, 'expires_at', v_expires);
  END IF;

  INSERT INTO public.gowon_attendance_claims
    (device_uuid, kst_date, cycle_no, day_no, player_id, nickname, region, coupon_id)
  VALUES (v_dev, v_today, v_cycle, v_next, left(p_player_id, 64), v_nick, v_region, v_coupon_id);

  RETURN jsonb_build_object('ok', true, 'day_no', v_next, 'cycle_no', v_cycle, 'coupon', v_coupon);
END;
$$;

-- 내 쿠폰 조회: 기기 기준 + (선택) 닉네임/읍·면 기준
CREATE OR REPLACE FUNCTION public.get_my_coupons(
  p_device_uuid text,
  p_nickname text DEFAULT NULL,
  p_region text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_dev text := nullif(left(btrim(coalesce(p_device_uuid, '')), 64), '');
  v_nick text := nullif(btrim(coalesce(p_nickname, '')), '');
  v_region text := nullif(btrim(coalesce(p_region, '')), '');
  v_rows jsonb;
BEGIN
  UPDATE public.user_coupons SET status = 'EXPIRED'
   WHERE status = 'AVAILABLE' AND expires_at <= now();

  SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.expires_at), '[]'::jsonb) INTO v_rows
  FROM (
    SELECT id, user_nickname, region, coupon_type, status, issued_at, expires_at
      FROM public.user_coupons
     WHERE status = 'AVAILABLE' AND expires_at > now()
       AND (
         (v_dev IS NOT NULL AND device_uuid = v_dev)
         OR (v_nick IS NOT NULL AND lower(user_nickname) = lower(v_nick)
             AND (v_region IS NULL OR region = v_region))
       )
     ORDER BY expires_at
     LIMIT 5
  ) t;

  RETURN jsonb_build_object('ok', true, 'coupons', v_rows);
END;
$$;

-- 쿠폰 사용 처리 (원자적: AVAILABLE → USED 한 번만 성공)
CREATE OR REPLACE FUNCTION public.use_coupon(
  p_coupon_id uuid,
  p_store text DEFAULT NULL,
  p_device_uuid text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_store text := left(coalesce(nullif(btrim(p_store), ''), '커피브루 진안 매장'), 40);
  v_row public.user_coupons;
BEGIN
  UPDATE public.user_coupons
     SET status = 'USED', used_at = now(), used_store = v_store
   WHERE id = p_coupon_id AND status = 'AVAILABLE' AND expires_at > now()
   RETURNING * INTO v_row;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_available');
  END IF;
  RETURN jsonb_build_object('ok', true, 'coupon_id', v_row.id, 'used_at', v_row.used_at,
                            'used_store', v_row.used_store, 'user_nickname', v_row.user_nickname);
END;
$$;

-- ---------------------------------------------------------------- 4) 매장 QR 진안인증 (rankings.is_verified 즉시 true)
CREATE OR REPLACE FUNCTION public.mark_store_verified(p_player_id text, p_device_uuid text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_a integer := 0;
  v_b integer := 0;
BEGIN
  IF p_player_id IS NULL OR char_length(p_player_id) < 2 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'bad_player_id');
  END IF;
  UPDATE public.gowon_rankings SET is_verified = true WHERE player_id = p_player_id AND is_verified = false;
  GET DIAGNOSTICS v_a = ROW_COUNT;
  UPDATE public.gowon_monthly_entries SET is_verified = true WHERE player_id = p_player_id AND is_verified = false;
  GET DIAGNOSTICS v_b = ROW_COUNT;
  RETURN jsonb_build_object('ok', true, 'rankings_updated', v_a, 'monthly_updated', v_b);
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_verified_score(text, text, text, text, integer, integer, integer, integer, integer, integer, integer, integer, jsonb, jsonb, text, boolean, text, integer, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_monthly_coffeevroom(text, text, text, boolean, text, text, bigint, text, boolean, text, integer, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_attendance_status(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_attendance(text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_coupons(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.use_coupon(uuid, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_store_verified(text, text) TO anon, authenticated;
