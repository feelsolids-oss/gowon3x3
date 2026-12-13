-- 월간 커피부릉 이벤트: 월간 집계 / 당첨 인증
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.gowon_monthly_entries (
  month_key text not null check (month_key ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  player_id text not null check (char_length(player_id) between 4 and 64),
  nickname text not null default '게스트 바리스타' check (char_length(nickname) between 1 and 12),
  town text not null default '진안읍' check (char_length(town) <= 12),
  is_jinan_local boolean,
  dispatch_place text not null default '' check (char_length(dispatch_place) <= 25),
  dispatch_note text not null default '' check (char_length(dispatch_note) <= 35),
  is_reviewed boolean not null default false,
  monthly_score bigint not null default 0 check (monthly_score >= 0 and monthly_score <= 400000),
  day_key date not null default ((now() at time zone 'Asia/Seoul')::date),
  day_added bigint not null default 0 check (day_added >= 0 and day_added <= 10000),
  updated_at timestamptz not null default now(),
  primary key (month_key, player_id)
);

alter table public.gowon_monthly_entries
  drop constraint if exists chk_monthly_note_no_phone;
alter table public.gowon_monthly_entries
  add constraint chk_monthly_note_no_phone
  check (dispatch_note !~ '[0-9]{2,4}-?[0-9]{3,4}-?[0-9]{4}');

create index if not exists idx_monthly_entries_board
  on public.gowon_monthly_entries (month_key, monthly_score desc, updated_at asc, player_id asc);

create table if not exists public.gowon_monthly_claims (
  month_key text not null,
  player_id text not null,
  token text not null unique check (char_length(token) between 8 and 16),
  issued_at timestamptz not null default now(),
  redeemed_at timestamptz,
  primary key (month_key, player_id)
);

-- 직접 접근 차단: anon/authenticated는 테이블 권한 없음, RPC만 허용
alter table public.gowon_monthly_entries enable row level security;
alter table public.gowon_monthly_claims enable row level security;
revoke all on public.gowon_monthly_entries from anon, authenticated;
revoke all on public.gowon_monthly_claims from anon, authenticated;
grant all on public.gowon_monthly_entries to service_role;
grant all on public.gowon_monthly_claims to service_role;

-- 월간 점수 증가분 반영 (서버가 월 키·하루 상한·월 상한을 강제)
create or replace function public.upsert_monthly_coffeevroom(
  p_player_id text,
  p_nickname text,
  p_town text,
  p_is_jinan_local boolean,
  p_dispatch_place text,
  p_dispatch_note text,
  p_score_delta bigint
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_month text := to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM');
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_delta bigint := greatest(0, least(10000, coalesce(p_score_delta, 0)));
  v_allowed bigint;
  v_score bigint;
  v_day_added bigint;
  v_row public.gowon_monthly_entries;
begin
  if p_player_id is null or char_length(p_player_id) < 4 then
    return jsonb_build_object('ok', false, 'reason', 'bad_player_id');
  end if;

  -- 경합 안전: 없으면 0점으로 먼저 만들고 잠근다
  insert into public.gowon_monthly_entries (month_key, player_id)
  values (v_month, p_player_id)
  on conflict (month_key, player_id) do nothing;

  select * into v_row from public.gowon_monthly_entries
    where month_key = v_month and player_id = p_player_id
    for update;

  if v_row.day_key <> v_today then
    v_allowed := v_delta;
    v_day_added := v_delta;
  else
    v_allowed := greatest(0, least(v_delta, 10000 - v_row.day_added));
    v_day_added := v_row.day_added + v_allowed;
  end if;

  v_score := least(400000, v_row.monthly_score + v_allowed);

  update public.gowon_monthly_entries set
    nickname = left(coalesce(nullif(btrim(p_nickname), ''), v_row.nickname), 12),
    town = left(coalesce(nullif(btrim(p_town), ''), v_row.town), 12),
    is_jinan_local = coalesce(p_is_jinan_local, v_row.is_jinan_local),
    dispatch_place = case when coalesce(btrim(p_dispatch_place), '') = '' then v_row.dispatch_place
                          else left(btrim(p_dispatch_place), 25) end,
    dispatch_note = case when coalesce(btrim(p_dispatch_note), '') = '' then v_row.dispatch_note
                         else left(btrim(p_dispatch_note), 35) end,
    is_reviewed = case when coalesce(btrim(p_dispatch_note), '') = '' then v_row.is_reviewed
                       when coalesce(btrim(p_dispatch_note), '') <> v_row.dispatch_note then false
                       else v_row.is_reviewed end,
    monthly_score = v_score,
    day_key = v_today,
    day_added = v_day_added,
    updated_at = now()
  where month_key = v_month and player_id = p_player_id;

  return jsonb_build_object(
    'ok', true,
    'month_key', v_month,
    'monthly_score', v_score,
    'day_added', v_day_added,
    'applied_delta', v_allowed
  );
end;
$$;

-- 상위 20명 + 내 순위 조회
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

-- 우승자 인증 토큰 발급 (본인 + 2개월 쿨타임 검사)
create or replace function public.claim_monthly_coffeevroom(
  p_month_key text,
  p_player_id text
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_winner text;
  v_token text;
  v_existing public.gowon_monthly_claims;
  v_base_date date;
  v_prev1 text;
  v_prev2 text;
begin
  if p_player_id is null or char_length(p_player_id) < 4 then
    return jsonb_build_object('ok', false, 'reason', 'bad_player_id');
  end if;
  if p_month_key is null or p_month_key !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    return jsonb_build_object('ok', false, 'reason', 'bad_month_key');
  end if;

  v_base_date := to_date(p_month_key || '-01', 'YYYY-MM-DD');
  v_prev1 := to_char(v_base_date - interval '1 month', 'YYYY-MM');
  v_prev2 := to_char(v_base_date - interval '2 month', 'YYYY-MM');

  -- 2개월 명예 감독관 쿨타임
  if exists (
    select 1 from (
      select distinct on (month_key) month_key, player_id
      from public.gowon_monthly_entries
      where month_key in (v_prev1, v_prev2)
      order by month_key, monthly_score desc, updated_at asc, player_id asc
    ) w
    where w.player_id = p_player_id
  ) then
    return jsonb_build_object('ok', false, 'reason', 'cooldown');
  end if;

  select player_id into v_winner
  from public.gowon_monthly_entries
  where month_key = p_month_key
  order by monthly_score desc, updated_at asc, player_id asc
  limit 1;

  if v_winner is null or v_winner <> p_player_id then
    return jsonb_build_object('ok', false, 'reason', 'not_winner');
  end if;

  select * into v_existing from public.gowon_monthly_claims
    where month_key = p_month_key and player_id = p_player_id;

  if found then
    return jsonb_build_object('ok', true, 'token', v_existing.token, 'month_key', p_month_key, 'reused', true);
  end if;

  v_token := upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 10));
  insert into public.gowon_monthly_claims (month_key, player_id, token)
  values (p_month_key, p_player_id, v_token);

  return jsonb_build_object('ok', true, 'token', v_token, 'month_key', p_month_key, 'reused', false);
end;
$$;

revoke all on function public.upsert_monthly_coffeevroom(text, text, text, boolean, text, text, bigint) from public;
revoke all on function public.get_monthly_coffeevroom_standings(text, text) from public;
revoke all on function public.claim_monthly_coffeevroom(text, text) from public;
grant execute on function public.upsert_monthly_coffeevroom(text, text, text, boolean, text, text, bigint) to anon, authenticated;
grant execute on function public.get_monthly_coffeevroom_standings(text, text) to anon, authenticated;
grant execute on function public.claim_monthly_coffeevroom(text, text) to anon, authenticated;
