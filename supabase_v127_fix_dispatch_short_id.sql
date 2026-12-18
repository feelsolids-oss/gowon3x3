-- ============================================================================
-- supabase_v127_fix_dispatch_short_id.sql
-- 2~3글자 아이디(예: 다희, 홍이홍)도 save_dispatch_registration 으로 출장지 등록 가능하도록 수정
-- ============================================================================

CREATE OR REPLACE FUNCTION public.save_dispatch_registration(
  p_player_id text,
  p_week_key text,
  p_nickname text,
  p_region text,
  p_target_place text,
  p_delivery_contact text,
  p_is_verified boolean DEFAULT false,
  p_device_uuid text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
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
  IF p_player_id IS NULL OR char_length(btrim(p_player_id)) < 1 THEN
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
$function$;
