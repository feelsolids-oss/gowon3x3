-- ============================================================================
-- supabase_security_hardening.sql
-- 진안고원사천성 (gowon3x3) 백엔드 보안 강화 및 이상치 방어 SQL 레퍼런스
-- (Supabase 프로젝트 jetqghsrndiwfblbjmpn 에 이미 마이그레이션 적용 완료)
-- ============================================================================

-- 1) login_gowon_account: 구버전 2인자 오버로드 제거 + SHA-256 검증 + 기존 4자리 평문 계정 자동 해시 마이그레이션
DROP FUNCTION IF EXISTS public.login_gowon_account(text, text);

CREATE OR REPLACE FUNCTION public.login_gowon_account(
  p_user_id text,
  p_pin_hash text,
  p_legacy_pin text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
declare
  clean_id text := lower(btrim(p_user_id));
  acc record;
  migrated boolean := false;
begin
  select user_id, nickname, town, save_data, pin_hash
  into acc
  from public.gowon_accounts
  where user_id = clean_id;

  if not found then
    return jsonb_build_object('ok', false, 'error', '존재하지 않는 아이디입니다.');
  end if;

  if acc.pin_hash = p_pin_hash then
    null;
  elsif p_legacy_pin is not null
    and acc.pin_hash ~ '^\d{4}$'
    and acc.pin_hash = p_legacy_pin
    and char_length(p_pin_hash) = 64
  then
    update public.gowon_accounts
    set pin_hash = p_pin_hash, updated_at = now()
    where user_id = clean_id;
    migrated := true;
  else
    return jsonb_build_object('ok', false, 'error', 'PIN 번호 4자리가 일치하지 않습니다.');
  end if;

  return jsonb_build_object(
    'ok', true,
    'migrated', migrated,
    'user_id', acc.user_id,
    'nickname', acc.nickname,
    'town', acc.town,
    'save_data', acc.save_data
  );
end;
$function$;

-- 2) gowon_rankings 이상치 방지 DB CHECK 제약조건
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_gowon_deck_size_valid') THEN
    ALTER TABLE public.gowon_rankings
      ADD CONSTRAINT chk_gowon_deck_size_valid CHECK (deck_size IN (14, 18, 22, 26, 30));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_gowon_build_level_range') THEN
    ALTER TABLE public.gowon_rankings
      ADD CONSTRAINT chk_gowon_build_level_range CHECK (build_level >= 0 AND build_level <= 4);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_gowon_cafe_vibe_range') THEN
    ALTER TABLE public.gowon_rankings
      ADD CONSTRAINT chk_gowon_cafe_vibe_range CHECK (cafe_vibe >= 0 AND cafe_vibe <= 200000);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_gowon_max_stage_range') THEN
    ALTER TABLE public.gowon_rankings
      ADD CONSTRAINT chk_gowon_max_stage_range CHECK (max_stage >= 1 AND max_stage <= 9999);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_gowon_branch_count_range') THEN
    ALTER TABLE public.gowon_rankings
      ADD CONSTRAINT chk_gowon_branch_count_range CHECK (branch_count >= 1 AND branch_count <= 11);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_gowon_equip_lv_range') THEN
    ALTER TABLE public.gowon_rankings
      ADD CONSTRAINT chk_gowon_equip_lv_range CHECK (equip_total_lv >= 0 AND equip_total_lv <= 25);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_gowon_likes_nonneg') THEN
    ALTER TABLE public.gowon_rankings
      ADD CONSTRAINT chk_gowon_likes_nonneg CHECK (likes_count >= 0 AND likes_count <= 1000000);
  END IF;
END $$;

-- 3) SECURITY DEFINER RPC search_path 고정 (함수 하이재킹 방어)
ALTER FUNCTION public.register_gowon_account(text, text, text, text, jsonb)
  SET search_path = public, pg_temp;
ALTER FUNCTION public.sync_gowon_save(text, text, text, text, jsonb)
  SET search_path = public, pg_temp;
ALTER FUNCTION public.increment_cafe_like(text, text)
  SET search_path = public, pg_temp;
