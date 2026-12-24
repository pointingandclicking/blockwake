-- Count up to 20 prizes and 20 pirates sunk an hour (was 10). Extra deeds wait in the player's log and count later.
create or replace function public.record_deed(p_kind text, p_n bigint default 0) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); s public.standing; cap int; win interval := interval '1 hour'; n bigint := greatest(0, coalesce(p_n, 0)); used int; old_d bigint; r text[]; begin
  cap := case p_kind when 'marque' then 6 when 'pirate' then 20 when 'escort' then 3 when 'prey' then 20 when 'donate' then 20 when 'fort' then 2 end;
  if cap is null then raise exception 'Unknown deed'; end if; if p_kind = 'fort' then win := interval '1 day'; end if;
  select count(*) into used from public.feats where captain = u and kind = p_kind and at > now() - win; if used >= cap then raise exception 'That has been counted enough for now. Try again later.'; end if;
  if p_kind = 'prey' then n := least(n, 20000); elsif p_kind = 'donate' then if n < 1000 then raise exception 'The Crown takes donations of 1,000 gold or more'; end if; n := least(n, 500000); else n := 0; end if;
  insert into public.standing (captain) values (u) on conflict do nothing; select * into s from public.standing where captain = u for update; old_d := s.donated;
  insert into public.feats (captain, kind, n) values (u, p_kind, n);
  if p_kind = 'marque' then update public.standing set crown = crown + 3, breth = breth - 2, marques = marques + 1, contracts = contracts + 1 where captain = u returning * into s;
  elsif p_kind = 'pirate' then update public.standing set crown = crown + 1, pirates = pirates + 1 where captain = u returning * into s;
  elsif p_kind = 'escort' then update public.standing set crown = crown + 4, escorts = escorts + 1, contracts = contracts + 1 where captain = u returning * into s;
  elsif p_kind = 'prey' then update public.standing set breth = breth + 2, crown = crown - 3, prey = prey + 1, plunder = plunder + n where captain = u returning * into s;
  elsif p_kind = 'donate' then update public.standing set donated = donated + n, crown = crown + ((donated + n) / 10000 - donated / 10000)::int where captain = u returning * into s;
  else update public.standing set fort = true, crown = crown + 2 where captain = u returning * into s; end if;
  r := public.bw_ranks(s); update public.standing set crown_rank = r[1], breth_rank = r[2], updated_at = now() where captain = u returning * into s;
  return public.bw_standing_view(s); end $$;
