-- ============================================================================
-- supabase_v114_region_dispatch_verify.sql
-- 진안군 11개 읍·면 + 진안 방문객 소속 태그, 출장지 등록(비공개 연락처),
-- 오프라인 매장 QR 인증(is_verified), 1기기 1주력계정(device_uuid) 어뷰징 방지
-- ============================================================================

-- 1) gowon_accounts / gowon_rankings 소속 읍·면 CHECK 제약조건에 '진안 방문객' 추가
ALTER TABLE public.gowon_accounts
  DROP CONSTRAINT IF EXISTS gowon_accounts_town_check;
ALTER TABLE public.gowon_accounts
  ADD CONSTRAINT gowon_accounts_town_check
  CHECK (town = ANY (ARRAY[
    '진안읍','용담면','안천면','동향면','상전면','백운면',
    '성수면','마령면','부귀면','정천면','주천면','진안 방문객'
  ]::text[]));

ALTER TABLE public.gowon_rankings
  DROP CONSTRAINT IF EXISTS gowon_rankings_town_check;
ALTER TABLE public.gowon_rankings
  ADD CONSTRAINT gowon_rankings_town_check
  CHECK (town = ANY (ARRAY[
    '진안읍','용담면','안천면','동향면','상전면','백운면',
    '성수면','마령면','부귀면','정천면','주천면','진안 방문객'
  ]::text[]));

-- 2) gowon_rankings 컬럼 확장 (region, target_place, delivery_contact, is_verified, device_uuid)
ALTER TABLE public.gowon_rankings
  ADD COLUMN IF NOT EXISTS region text NOT NULL DEFAULT '진안읍',
  ADD COLUMN IF NOT EXISTS target_place text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS delivery_contact text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS device_uuid text;

UPDATE public.gowon_rankings
SET region = town
WHERE region IS DISTINCT FROM town;

ALTER TABLE public.gowon_rankings
  DROP CONSTRAINT IF EXISTS chk_gowon_rankings_region;
ALTER TABLE public.gowon_rankings
  ADD CONSTRAINT chk_gowon_rankings_region
  CHECK (region = ANY (ARRAY[
    '진안읍','용담면','안천면','동향면','상전면','백운면',
    '성수면','마령면','부귀면','정천면','주천면','진안 방문객'
  ]::text[]));

ALTER TABLE public.gowon_rankings
  DROP CONSTRAINT IF EXISTS chk_gowon_rankings_target_place;
ALTER TABLE public.gowon_rankings
  ADD CONSTRAINT chk_gowon_rankings_target_place
  CHECK (char_length(target_place) <= 25);

ALTER TABLE public.gowon_rankings
  DROP CONSTRAINT IF EXISTS chk_gowon_rankings_delivery_contact;
ALTER TABLE public.gowon_rankings
  ADD CONSTRAINT chk_gowon_rankings_delivery_contact
  CHECK (char_length(delivery_contact) <= 40);

ALTER TABLE public.gowon_rankings
  DROP CONSTRAINT IF EXISTS chk_gowon_rankings_device_uuid;
ALTER TABLE public.gowon_rankings
  ADD CONSTRAINT chk_gowon_rankings_device_uuid
  CHECK (device_uuid IS NULL OR (char_length(device_uuid) >= 8 AND char_length(device_uuid) <= 64));

CREATE INDEX IF NOT EXISTS idx_gowon_rankings_week_device
  ON public.gowon_rankings (week_key, device_uuid)
  WHERE device_uuid IS NOT NULL AND device_uuid <> '';

-- 개인정보 보호: 테이블 전체 SELECT 권한을 회수하고 delivery_contact·device_uuid를 제외한 공개 컬럼만 SELECT 허용
REVOKE SELECT ON public.gowon_rankings FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  player_id, week_key, nickname, town, region, target_place, is_verified,
  weekly_score, max_stage, cafe_vibe, build_level, deck_size, likes_count,
  updated_at, branch_count, equip_total_lv, master_tier, deck_snapshot, avatar_config
) ON public.gowon_rankings TO anon, authenticated;

-- 1기기 1주력계정 어뷰징 방지 트리거 (주간 랭킹)
CREATE OR REPLACE FUNCTION public.trg_gowon_rankings_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_conflict_pid text;
BEGIN
  IF NEW.region IS NULL OR btrim(NEW.region) = '' THEN
    NEW.region := COALESCE(NULLIF(btrim(NEW.town), ''), '진안읍');
  END IF;
  IF NEW.town IS NULL OR btrim(NEW.town) = '' THEN
    NEW.town := NEW.region;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF COALESCE(btrim(NEW.delivery_contact), '') = '' AND COALESCE(btrim(OLD.delivery_contact), '') <> '' THEN
      NEW.delivery_contact := OLD.delivery_contact;
    END IF;
    IF OLD.is_verified = true THEN
      NEW.is_verified := true;
    END IF;
    IF COALESCE(btrim(NEW.target_place), '') = '' AND COALESCE(btrim(OLD.target_place), '') <> '' THEN
      NEW.target_place := OLD.target_place;
    END IF;
  END IF;

  IF NEW.device_uuid IS NOT NULL AND btrim(NEW.device_uuid) <> '' THEN
    SELECT r.player_id INTO v_conflict_pid
    FROM public.gowon_rankings r
    WHERE r.week_key = NEW.week_key
      AND r.device_uuid = NEW.device_uuid
      AND r.player_id <> NEW.player_id
      AND r.player_id NOT LIKE 'guest_%'
    LIMIT 1;

    IF v_conflict_pid IS NOT NULL THEN
      RAISE EXCEPTION 'DEVICE_ACCOUNT_LIMIT: 이 기기에서는 이미 주력 계정으로 이번 주 랭킹이 등록되어 있습니다.'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_gowon_rankings_guard ON public.gowon_rankings;
CREATE TRIGGER trg_gowon_rankings_guard
  BEFORE INSERT OR UPDATE ON public.gowon_rankings
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_gowon_rankings_guard();

-- 3) gowon_monthly_entries 컬럼 확장
ALTER TABLE public.gowon_monthly_entries
  ADD COLUMN IF NOT EXISTS region text NOT NULL DEFAULT '진안읍',
  ADD COLUMN IF NOT EXISTS target_place text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS delivery_contact text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS device_uuid text;

UPDATE public.gowon_monthly_entries
SET
  region = COALESCE(NULLIF(btrim(town), ''), '진안읍'),
  target_place = COALESCE(dispatch_place, '')
WHERE region IS DISTINCT FROM COALESCE(NULLIF(btrim(town), ''), '진안읍')
   OR target_place IS DISTINCT FROM COALESCE(dispatch_place, '');

CREATE INDEX IF NOT EXISTS idx_gowon_monthly_device
  ON public.gowon_monthly_entries (month_key, device_uuid)
  WHERE device_uuid IS NOT NULL AND device_uuid <> '';

-- 4) upsert_monthly_coffeevroom RPC 업데이트 (하위 호환 + 연락처/인증/기기제한)
DROP FUNCTION IF EXISTS public.upsert_monthly_coffeevroom(text, text, text, boolean, text, text, bigint);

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
  p_device_uuid text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions', 'pg_temp'
AS $$
DECLARE
  v_month text := to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM');
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_delta bigint := greatest(0, least(10000, coalesce(p_score_delta, 0)));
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

  IF v_clean_dev IS NOT NULL AND char_length(v_clean_dev) >= 8 THEN
    SELECT m.player_id INTO v_conflict_pid
    FROM public.gowon_monthly_entries m
    WHERE m.month_key = v_month
      AND m.device_uuid = v_clean_dev
      AND m.player_id <> p_player_id
      AND m.player_id NOT LIKE 'guest_%'
      AND m.monthly_score > 0
    LIMIT 1;

    IF v_conflict_pid IS NOT NULL AND v_delta > 0 THEN
      RETURN jsonb_build_object(
        'ok', false,
        'reason', 'device_account_limit',
        'error', '이 기기에서는 이미 주력 계정으로 이번 달 랭킹이 등록되어 있습니다 (1기기 1계정 정책).'
      );
    END IF;
  END IF;

  INSERT INTO public.gowon_monthly_entries (month_key, player_id)
  VALUES (v_month, p_player_id)
  ON CONFLICT (month_key, player_id) DO NOTHING;

  SELECT * INTO v_row
  FROM public.gowon_monthly_entries
  WHERE month_key = v_month AND player_id = p_player_id
  FOR UPDATE;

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
    updated_at = now()
  WHERE month_key = v_month AND player_id = p_player_id;

  RETURN jsonb_build_object(
    'ok', true,
    'month_key', v_month,
    'monthly_score', v_score,
    'day_added', v_day_added,
    'applied_delta', v_allowed
  );
END;
$$;

-- 5) get_monthly_coffeevroom_standings RPC 업데이트 (delivery_contact·device_uuid 절대 미노출)
CREATE OR REPLACE FUNCTION public.get_monthly_coffeevroom_standings(
  p_month_key text DEFAULT NULL::text,
  p_player_id text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions', 'pg_temp'
AS $$
DECLARE
  v_month text := coalesce(nullif(btrim(p_month_key), ''), to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM'));
  v_rows jsonb;
  v_my_rank integer;
  v_my_score bigint;
  v_my_has_contact boolean := false;
  v_my_target_place text := '';
  v_total integer;
BEGIN
  SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.rank_no), '[]'::jsonb)
    INTO v_rows
  FROM (
    SELECT rank() OVER (ORDER BY monthly_score DESC, updated_at ASC, player_id ASC) AS rank_no,
           nickname,
           coalesce(nullif(btrim(region), ''), town, '진안읍') AS region,
           coalesce(nullif(btrim(town), ''), region, '진안읍') AS town,
           coalesce(is_jinan_local, true) AS is_jinan_local,
           coalesce(nullif(btrim(target_place), ''), dispatch_place, '') AS target_place,
           coalesce(nullif(btrim(dispatch_place), ''), target_place, '') AS dispatch_place,
           CASE WHEN is_reviewed THEN dispatch_note ELSE '' END AS dispatch_note,
           coalesce(is_verified, false) AS is_verified,
           monthly_score,
           avatar_config,
           (player_id = p_player_id) AS is_me
    FROM public.gowon_monthly_entries
    WHERE month_key = v_month
    ORDER BY monthly_score DESC, updated_at ASC, player_id ASC
    LIMIT 20
  ) t;

  SELECT x.rank_no, x.monthly_score, (coalesce(btrim(x.delivery_contact), '') <> ''), coalesce(nullif(btrim(x.target_place), ''), x.dispatch_place, '')
    INTO v_my_rank, v_my_score, v_my_has_contact, v_my_target_place
  FROM (
    SELECT player_id, monthly_score, delivery_contact, target_place, dispatch_place,
           rank() OVER (ORDER BY monthly_score DESC, updated_at ASC, player_id ASC) AS rank_no
    FROM public.gowon_monthly_entries
    WHERE month_key = v_month
  ) x
  WHERE x.player_id = p_player_id;

  SELECT count(*) INTO v_total FROM public.gowon_monthly_entries WHERE month_key = v_month;

  RETURN jsonb_build_object(
    'ok', true,
    'month_key', v_month,
    'rows', v_rows,
    'my_rank', v_my_rank,
    'my_score', coalesce(v_my_score, 0),
    'my_has_contact', coalesce(v_my_has_contact, false),
    'my_target_place', coalesce(v_my_target_place, ''),
    'total_players', v_total
  );
END;
$$;

-- 6) 전용 출장지 등록 RPC (비공개 delivery_contact 안전 저장)
CREATE OR REPLACE FUNCTION public.save_dispatch_registration(
  p_player_id text,
  p_week_key text,
  p_nickname text,
  p_region text,
  p_target_place text,
  p_delivery_contact text,
  p_is_verified boolean DEFAULT false,
  p_device_uuid text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions', 'pg_temp'
AS $$
DECLARE
  v_month text := to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM');
  v_clean_region text := CASE
    WHEN p_region = ANY (ARRAY[
      '진안읍','용담면','안천면','동향면','상전면','백운면',
      '성수면','마령면','부귀면','정천면','주천면','진안 방문객'
    ]::text[]) THEN p_region
    ELSE '진안읍'
  END;
  v_clean_nick text := left(coalesce(nullif(btrim(p_nickname), ''), '게스트 바리스타'), 12);
  v_clean_place text := left(btrim(coalesce(p_target_place, '')), 20);
  v_clean_contact text := left(btrim(coalesce(p_delivery_contact, '')), 40);
  v_clean_dev text := nullif(left(btrim(coalesce(p_device_uuid, '')), 64), '');
BEGIN
  IF p_player_id IS NULL OR char_length(p_player_id) < 4 THEN
    RETURN jsonb_build_object('ok', false, 'error', '유효한 플레이어 정보가 없습니다.');
  END IF;

  INSERT INTO public.gowon_monthly_entries (
    month_key, player_id, nickname, town, region, is_jinan_local,
    dispatch_place, target_place, delivery_contact, is_verified, device_uuid, updated_at
  )
  VALUES (
    v_month, p_player_id, v_clean_nick, v_clean_region, v_clean_region, (v_clean_region <> '진안 방문객'),
    v_clean_place, v_clean_place, v_clean_contact, coalesce(p_is_verified, false), v_clean_dev, now()
  )
  ON CONFLICT (month_key, player_id) DO UPDATE SET
    nickname = EXCLUDED.nickname,
    town = EXCLUDED.town,
    region = EXCLUDED.region,
    is_jinan_local = EXCLUDED.is_jinan_local,
    dispatch_place = CASE WHEN EXCLUDED.dispatch_place = '' THEN public.gowon_monthly_entries.dispatch_place ELSE EXCLUDED.dispatch_place END,
    target_place = CASE WHEN EXCLUDED.target_place = '' THEN public.gowon_monthly_entries.target_place ELSE EXCLUDED.target_place END,
    delivery_contact = CASE WHEN EXCLUDED.delivery_contact = '' THEN public.gowon_monthly_entries.delivery_contact ELSE EXCLUDED.delivery_contact END,
    is_verified = (coalesce(public.gowon_monthly_entries.is_verified, false) OR EXCLUDED.is_verified),
    device_uuid = coalesce(EXCLUDED.device_uuid, public.gowon_monthly_entries.device_uuid),
    updated_at = now();

  IF p_week_key IS NOT NULL AND btrim(p_week_key) <> '' THEN
    UPDATE public.gowon_rankings SET
      town = v_clean_region,
      region = v_clean_region,
      target_place = CASE WHEN v_clean_place = '' THEN target_place ELSE v_clean_place END,
      delivery_contact = CASE WHEN v_clean_contact = '' THEN delivery_contact ELSE v_clean_contact END,
      is_verified = (coalesce(is_verified, false) OR coalesce(p_is_verified, false)),
      device_uuid = coalesce(v_clean_dev, device_uuid),
      updated_at = now()
    WHERE player_id = p_player_id AND week_key = p_week_key;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'region', v_clean_region,
    'target_place', v_clean_place,
    'has_contact', (v_clean_contact <> '')
  );
END;
$$;
