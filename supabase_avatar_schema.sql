-- ============================================================================
-- supabase_avatar_schema.sql — 나만의 아바타 꾸미기 & 파트너 펫 랭킹 연동 마이그레이션
-- (주간 랭킹 gowon_rankings 및 월간 커피부릉 gowon_monthly_entries에 avatar_config JSONB 추가)
-- ============================================================================

-- 1) 주간 랭킹 테이블(gowon_rankings) 및 월간 커피부릉(gowon_monthly_entries)에 avatar_config JSONB 컬럼 추가
alter table public.gowon_rankings
  add column if not exists avatar_config jsonb;

alter table public.gowon_monthly_entries
  add column if not exists avatar_config jsonb;

-- 2) 월간 아바타 스냅샷 갱신 전용 RPC (7인자 upsert_monthly_coffeevroom 하위 호환 100% 유지)
create or replace function public.update_monthly_avatar_config(
  p_player_id text,
  p_avatar_config jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_month text := to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM');
begin
  if p_player_id is null or char_length(p_player_id) < 4 then
    return jsonb_build_object('ok', false);
  end if;
  if p_avatar_config is null or jsonb_typeof(p_avatar_config) <> 'object' or pg_column_size(p_avatar_config) > 1024 then
    return jsonb_build_object('ok', false);
  end if;
  update public.gowon_monthly_entries
    set avatar_config = p_avatar_config
  where month_key = v_month and player_id = p_player_id;
  return jsonb_build_object('ok', true);
end;
$$;

-- 3) 월간 순위 조회 RPC에 avatar_config 반환 필드 포함
create or replace function public.get_monthly_coffeevroom_standings(
  p_month_key text default null,
  p_player_id text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_month text := coalesce(nullif(btrim(p_month_key), ''), to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM'));
  v_rows jsonb;
  v_my_rank integer;
  v_my_score bigint;
  v_total integer;
begin
  select coalesce(jsonb_agg(to_jsonb(t) order by t.rank_no), '[]'::jsonb)
    into v_rows
  from (
    select rank() over (order by monthly_score desc, updated_at asc, player_id asc) as rank_no,
           nickname,
           town,
           coalesce(is_jinan_local, true) as is_jinan_local,
           dispatch_place,
           case when is_reviewed then dispatch_note else '' end as dispatch_note,
           monthly_score,
           avatar_config,
           (player_id = p_player_id) as is_me
    from public.gowon_monthly_entries
    where month_key = v_month
    order by monthly_score desc, updated_at asc, player_id asc
    limit 20
  ) t;

  select x.rank_no, x.monthly_score into v_my_rank, v_my_score
  from (
    select player_id, monthly_score,
           rank() over (order by monthly_score desc, updated_at asc, player_id asc) as rank_no
    from public.gowon_monthly_entries
    where month_key = v_month
  ) x
  where x.player_id = p_player_id;

  select count(*) into v_total from public.gowon_monthly_entries where month_key = v_month;

  return jsonb_build_object(
    'ok', true,
    'month_key', v_month,
    'rows', v_rows,
    'my_rank', v_my_rank,
    'my_score', coalesce(v_my_score, 0),
    'total_players', v_total
  );
end;
$$;

grant execute on function public.update_monthly_avatar_config(text, jsonb) to anon, authenticated;
grant execute on function public.get_monthly_coffeevroom_standings(text, text) to anon, authenticated;
notify pgrst, 'reload schema';
