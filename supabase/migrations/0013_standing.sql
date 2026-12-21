-- Standing with the Crown and the Brethren of the Coast, and the ranks that come with it.
-- Ranks are worked out here on the server from a log of deeds, so a captain can't simply claim one.
create table public.standing (
  captain uuid primary key references public.captains (id) on delete cascade,
  crown int not null default 0, breth int not null default 0,
  marques int not null default 0, contracts int not null default 0, escorts int not null default 0, pirates int not null default 0, prey int not null default 0,
  plunder bigint not null default 0, donated bigint not null default 0, fort boolean not null default false,
  crown_rank text not null default 'neutral', breth_rank text not null default 'deckhand',
  updated_at timestamptz not null default now());
create table public.feats (id bigserial primary key, captain uuid not null references public.captains (id) on delete cascade, kind text not null, n bigint not null default 0, at timestamptz not null default now());
create index feats_by on public.feats (captain, kind, at desc);
alter table public.standing enable row level security; alter table public.feats enable row level security;

create or replace function public.bw_ranks(s public.standing) returns text[] language plpgsql stable set search_path = '' as $$
declare clean boolean := not exists (select 1 from public.feats d where d.captain = s.captain and d.kind = 'prey' and d.at > now() - interval '7 days');
  cr text := 'neutral'; br text := 'deckhand'; begin
  if s.crown < 0 then cr := 'outlaw';
  elsif s.marques >= 3 then cr := 'ally';
    if s.contracts >= 10 and s.escorts >= 1 and clean then cr := 'commodore';
      if s.contracts >= 25 and s.donated >= 100000 and s.fort then cr := 'lord'; end if; end if; end if;
  if s.prey >= 5 then br := 'buccaneer'; if s.prey >= 20 and s.plunder >= 15000 then br := 'captain'; if s.prey >= 50 and s.plunder >= 75000 then br := 'pirate_lord'; end if; end if; end if;
  return array[cr, br]; end $$;

create or replace function public.bw_standing_view(s public.standing) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('crown', s.crown, 'breth', s.breth, 'marques', s.marques, 'contracts', s.contracts, 'escorts', s.escorts, 'pirates', s.pirates, 'prey', s.prey, 'plunder', s.plunder, 'donated', s.donated, 'fort', s.fort, 'crown_rank', s.crown_rank, 'breth_rank', s.breth_rank,
    'piracy_clear_at', (select max(d.at) + interval '7 days' from public.feats d where d.captain = s.captain and d.kind = 'prey')) $$;

create or replace function public.my_standing() returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); s public.standing; r text[]; begin
  insert into public.standing (captain) values (u) on conflict do nothing; select * into s from public.standing where captain = u;
  r := public.bw_ranks(s); if r[1] <> s.crown_rank or r[2] <> s.breth_rank then update public.standing set crown_rank = r[1], breth_rank = r[2], updated_at = now() where captain = u returning * into s; end if;
  return public.bw_standing_view(s); end $$;

-- Record one deed. Each kind is capped per hour (per day for the fort), so deeds can't be poured in.
create or replace function public.record_deed(p_kind text, p_n bigint default 0) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); s public.standing; cap int; win interval := interval '1 hour'; n bigint := greatest(0, coalesce(p_n, 0)); used int; old_d bigint; r text[]; begin
  cap := case p_kind when 'marque' then 6 when 'pirate' then 10 when 'escort' then 3 when 'prey' then 10 when 'donate' then 20 when 'fort' then 2 end;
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

-- Other captains' ranks, by name (for chat, the online list, ships and the leaderboards)
create or replace function public.ranks_of(p_names text[]) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(c.name, jsonb_build_array(s.crown_rank, s.breth_rank)), '{}') from public.captains c join public.standing s on s.captain = c.id
  where lower(c.name) = any (select lower(x) from unnest(p_names[1:60]) x) $$;

revoke execute on function public.bw_ranks(public.standing), public.bw_standing_view(public.standing), public.my_standing(), public.record_deed(text, bigint), public.ranks_of(text[]) from public, anon, authenticated;
grant execute on function public.my_standing(), public.record_deed(text, bigint) to authenticated;
grant execute on function public.ranks_of(text[]) to anon, authenticated;
