-- Holdings: places on the chart that a crew can take and hold for gold.
-- Two lighthouses on the trade lanes, a sea fort, and two fishing grounds. A crew (or a captain with no crew, as a crew
-- of one) takes one by starting a claim and finishing it at least 75 seconds later, within 15 minutes. A fresh holder is
-- protected for 30 minutes. A crew can hold at most 3 places.
-- Income: each place pays its rate an hour, split between the crew's active members (those who've scored in the last
-- two days, plus whoever is collecting). It only pays while somebody from the crew has visited it in the last 24 hours,
-- and each collection covers at most the last 24 hours.

create table public.holdings (
  id int primary key check (id between 0 and 7),
  kind text not null check (kind in ('lighthouse', 'fort', 'fishing')),
  crew uuid references public.crews (id) on delete set null,
  solo uuid references public.captains (id) on delete set null,
  since timestamptz, protected_until timestamptz, tended_at timestamptz,
  contested_by uuid references public.captains (id) on delete set null, contested_at timestamptz);
insert into public.holdings (id, kind) values (0, 'lighthouse'), (1, 'lighthouse'), (2, 'fort'), (3, 'fishing'), (4, 'fishing');
create table public.holding_pay (
  captain uuid not null references public.captains (id) on delete cascade,
  holding int not null references public.holdings (id) on delete cascade,
  at timestamptz not null default now(),
  primary key (captain, holding));
alter table public.holdings enable row level security; alter table public.holding_pay enable row level security;

create or replace function public.bw_hrate(k text) returns int language sql immutable set search_path = '' as $$
  select case k when 'lighthouse' then 600 when 'fort' then 1500 when 'fishing' then 450 else 0 end $$;
create or replace function public.bw_crew_of(u uuid) returns uuid language sql stable security definer set search_path = '' as $$
  select crew from public.crew_members where captain = u limit 1 $$;
-- is this holding held by u's crew (or by u alone)?
create or replace function public.bw_holds(h public.holdings, u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select u is not null and ((h.crew is not null and h.crew = public.bw_crew_of(u)) or (h.solo is not null and h.solo = u)) $$;
create or replace function public.bw_held_by(u uuid) returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.holdings h where public.bw_holds(h, u) $$;

create or replace function public.holdings_list() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', h.id, 'kind', h.kind, 'rate', public.bw_hrate(h.kind),
    'owner', coalesce(cr.name, ca.name), 'crew', h.crew is not null, 'mine', public.bw_holds(h, auth.uid()),
    'since', h.since, 'protected', h.protected_until, 'tended', h.tended_at,
    'paying', h.tended_at is not null and h.tended_at > now() - interval '24 hours',
    'claimer', case when h.contested_at > now() - interval '15 minutes' then cx.name end,
    'claim_at', case when h.contested_at > now() - interval '15 minutes' then h.contested_at end) order by h.id), '[]'::jsonb)
  from public.holdings h left join public.crews cr on cr.id = h.crew left join public.captains ca on ca.id = h.solo left join public.captains cx on cx.id = h.contested_by $$;

create or replace function public.holding_start(p_id int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); h public.holdings; begin
  select * into h from public.holdings where id = p_id for update; if h.id is null then raise exception 'No such place'; end if;
  if public.bw_holds(h, u) then raise exception 'Your crew already holds it'; end if;
  if h.protected_until > now() then raise exception 'It was taken recently. It is protected for another % minutes', ceil(extract(epoch from h.protected_until - now()) / 60); end if;
  if public.bw_held_by(u) >= 3 then raise exception 'Your crew already holds 3 places, the most a crew can hold'; end if;
  if h.contested_by is not null and h.contested_by <> u and h.contested_at > now() - interval '4 minutes' then raise exception 'Someone else is claiming it right now'; end if;
  update public.holdings set contested_by = u, contested_at = now() where id = p_id;
  return public.holdings_list(); end $$;

create or replace function public.holding_claim(p_id int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); h public.holdings; c uuid := public.bw_crew_of(u); begin
  select * into h from public.holdings where id = p_id for update; if h.id is null then raise exception 'No such place'; end if;
  if h.contested_by is distinct from u then raise exception 'Your claim was lost'; end if;
  if now() - h.contested_at < interval '75 seconds' then raise exception 'Hold it a little longer'; end if;
  if now() - h.contested_at > interval '15 minutes' then raise exception 'The claim took too long'; end if;
  if public.bw_holds(h, u) or h.protected_until > now() or public.bw_held_by(u) >= 3 then raise exception 'You can’t take it now'; end if;
  update public.holdings set crew = c, solo = case when c is null then u end, since = now(), protected_until = now() + interval '30 minutes', tended_at = now(), contested_by = null, contested_at = null where id = p_id;
  delete from public.holding_pay where holding = p_id;
  return public.holdings_list(); end $$;

-- a visit by one of the crew keeps the place paying for another 24 hours
create or replace function public.holding_tend(p_id int) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); h public.holdings; begin
  select * into h from public.holdings where id = p_id; if h.id is null or not public.bw_holds(h, u) then return; end if;
  update public.holdings set tended_at = now() where id = p_id and (tended_at is null or tended_at < now() - interval '5 minutes'); end $$;

-- your share of what your crew's places have earned since you last collected
create or replace function public.holding_collect() returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); h public.holdings; n int; t0 timestamptz; t1 timestamptz; total bigint := 0; begin
  for h in select * from public.holdings x where public.bw_holds(x, u) for update loop
    n := case when h.crew is null then 1 else greatest(1, (select count(*) from public.crew_members m join public.captains c on c.id = m.captain where m.crew = h.crew and (c.scored_at > now() - interval '48 hours' or c.id = u))) end;
    t0 := greatest(coalesce((select at from public.holding_pay where captain = u and holding = h.id), h.since), h.since, now() - interval '24 hours');
    t1 := least(now(), h.tended_at + interval '24 hours');
    if t1 > t0 then total := total + floor(extract(epoch from t1 - t0) / 3600 * public.bw_hrate(h.kind) / n)::bigint; end if;
    insert into public.holding_pay (captain, holding, at) values (u, h.id, now()) on conflict (captain, holding) do update set at = now();
  end loop;
  return total; end $$;

create or replace function public.holding_leave(p_id int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); h public.holdings; begin
  select * into h from public.holdings where id = p_id for update; if h.id is null or not public.bw_holds(h, u) then raise exception 'Your crew doesn’t hold it'; end if;
  update public.holdings set crew = null, solo = null, since = null, protected_until = null, tended_at = null where id = p_id;
  delete from public.holding_pay where holding = p_id; return public.holdings_list(); end $$;

revoke execute on function public.bw_hrate(text), public.bw_crew_of(uuid), public.bw_holds(public.holdings, uuid), public.bw_held_by(uuid), public.holdings_list(), public.holding_start(int), public.holding_claim(int), public.holding_tend(int), public.holding_collect(), public.holding_leave(int) from public, anon, authenticated;
grant execute on function public.holdings_list() to anon, authenticated;
grant execute on function public.holding_start(int), public.holding_claim(int), public.holding_tend(int), public.holding_collect(), public.holding_leave(int) to authenticated;
