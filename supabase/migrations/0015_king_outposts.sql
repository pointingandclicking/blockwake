-- The Pirate King and fights over the outposts.
-- The King: each week (Monday to Monday, Eastern time) the Pirate Lord with the most plunder becomes Pirate King for the
-- following week. Plunder is the 'prey' deeds already logged in feats. The King is crowned lazily, the first time anyone
-- looks at the board after the week turns. A Lord who sinks the King collects a 50,000 gold bounty, once per King per week.
-- Outposts: Saltmarsh Post (0) and Driftwood Wharf (1) can be held by a captain of the Crown or the Brethren. A claim is
-- started, held for at least 80 seconds, then finished; a fresh holder is protected for two hours. Holders collect
-- 1,000 gold an hour in tolls, at most a day's worth at a time.

create table public.kings (
  week date primary key,
  captain uuid references public.captains (id) on delete set null,
  plunder bigint not null default 0,
  crowned_at timestamptz not null default now());
create table public.king_bounties (week date not null, hunter uuid not null references public.captains (id) on delete cascade, primary key (week, hunter));
create table public.outposts (
  id int primary key check (id between 0 and 1),
  holder uuid references public.captains (id) on delete set null,
  side text check (side in ('crown', 'brethren')),
  since timestamptz, protected_until timestamptz, toll_at timestamptz,
  contested_by uuid references public.captains (id) on delete set null, contested_at timestamptz);
insert into public.outposts (id) values (0), (1);
alter table public.kings enable row level security; alter table public.king_bounties enable row level security; alter table public.outposts enable row level security;

create or replace function public.bw_week(t timestamptz) returns date language sql immutable set search_path = '' as $$
  select (date_trunc('week', t at time zone 'America/New_York'))::date $$;
create or replace function public.bw_week_at(d date) returns timestamptz language sql immutable set search_path = '' as $$
  select (d::timestamp) at time zone 'America/New_York' $$;

-- Crown this week's King from last week's plunder, if nobody has yet
create or replace function public.bw_crown() returns void language plpgsql security definer set search_path = '' as $$
declare w date := public.bw_week(now()); begin
  if exists (select 1 from public.kings where week = w) then return; end if;
  insert into public.kings (week, captain, plunder)
    select w, f.captain, sum(f.n) from public.feats f join public.standing s on s.captain = f.captain
    where f.kind = 'prey' and f.at >= public.bw_week_at(w - 7) and f.at < public.bw_week_at(w) and s.breth_rank = 'pirate_lord'
    group by f.captain having sum(f.n) > 0 order by sum(f.n) desc limit 1
  on conflict (week) do nothing;
  insert into public.kings (week) values (w) on conflict (week) do nothing; end $$;

create or replace function public.bw_king() returns uuid language sql stable security definer set search_path = '' as $$
  select captain from public.kings where week = public.bw_week(now()) $$;

-- The plunder board: the King, this week's top ten, and your own plunder this week
create or replace function public.pirate_board() returns jsonb language plpgsql security definer set search_path = '' as $$
declare w date; u uuid := auth.uid(); begin
  perform public.bw_crown(); w := public.bw_week(now());
  return jsonb_build_object(
    'king', (select c.name from public.kings k join public.captains c on c.id = k.captain where k.week = w),
    'king_plunder', (select plunder from public.kings where week = w),
    'resets', public.bw_week_at(w + 7), 'now', now(),
    'top', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'plunder', p) order by p desc) from (
      select c.name, sum(f.n) p from public.feats f join public.captains c on c.id = f.captain
      where f.kind = 'prey' and f.at >= public.bw_week_at(w) group by c.name having sum(f.n) > 0 order by sum(f.n) desc limit 10) t), '[]'),
    'mine', coalesce((select sum(n) from public.feats where captain = u and kind = 'prey' and at >= public.bw_week_at(w)), 0)); end $$;

-- A Lord sank the King: 50,000 gold and Crown standing, once per Lord per week
create or replace function public.king_bounty(p_name text) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); s public.standing; k uuid; w date; begin
  perform public.bw_crown(); w := public.bw_week(now()); k := public.bw_king();
  select * into s from public.standing where captain = u;
  if s.crown_rank is distinct from 'lord' then raise exception 'Only a Lord of Valemont can claim the Crown’s bounty on the King'; end if;
  if k is null or k = u or not exists (select 1 from public.captains where id = k and name = p_name) then raise exception 'That captain isn’t the Pirate King'; end if;
  insert into public.king_bounties (week, hunter) values (w, u) on conflict do nothing;
  if not found then raise exception 'You’ve already claimed the bounty on this King'; end if;
  update public.standing set crown = crown + 10 where captain = u returning * into s;
  update public.standing set crown_rank = (public.bw_ranks(s))[1] where captain = u;
  return 50000; end $$;

-- Your hideout is never raided while you're King (this replaces my_home and home_raid from 0014)
create or replace function public.my_home() returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); h public.homes; refund bigint := 0; lost bigint := 0; raids int := 0; d int; king boolean; begin
  perform public.bw_home_sweep(); perform public.bw_crown(); king := public.bw_king() = u;
  delete from public.home_refunds where captain = u returning amount into refund;
  select * into h from public.homes where owner = u for update;
  if h.plot >= 8 and h.last_raid < now() - interval '1 day' then
    if not king then
      for d in 1 .. least(14, floor(extract(epoch from now() - h.last_raid) / 86400)::int) loop
        if random() < (case when h.guards_until > h.last_raid + (d || ' days')::interval then .25 else .5 end) then raids := raids + 1; lost := lost + (h.vault - lost) / 10; end if; end loop; end if;
    update public.homes set vault = vault - lost, last_raid = now() where plot = h.plot returning * into h; end if;
  return jsonb_build_object('plot', h.plot, 'vault', coalesce(h.vault, 0), 'paid_through', h.paid_through, 'guards_until', h.guards_until, 'last_raid', h.last_raid, 'deco', coalesce(h.deco, ''), 'refund', coalesce(refund, 0), 'raids', raids, 'raid_lost', lost, 'now', now()); end $$;
create or replace function public.home_raid(p_won boolean) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); h public.homes; lost bigint := 0; begin
  select * into h from public.homes where owner = u and plot >= 8 for update; if h.plot is null then raise exception 'You don’t have a hideout'; end if;
  if h.last_raid > now() - interval '20 hours' then raise exception 'No raid is due'; end if;
  if not p_won and public.bw_king() is distinct from u then lost := h.vault / 10; end if;
  update public.homes set vault = vault - lost, last_raid = now() where plot = h.plot; return lost; end $$;

-- Outposts
create or replace function public.outposts_list() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'holder', c.name, 'side', o.side, 'since', o.since, 'protected_until', o.protected_until,
    'contested_by', case when o.contested_at > now() - interval '10 minutes' then x.name end, 'contested_at', o.contested_at, 'now', now()) order by o.id), '[]')
  from public.outposts o left join public.captains c on c.id = o.holder left join public.captains x on x.id = o.contested_by $$;

create or replace function public.bw_side_ok(u uuid, p_side text) returns boolean language sql stable security definer set search_path = '' as $$
  select case p_side when 'crown' then s.crown_rank in ('commodore', 'lord') when 'brethren' then s.breth_rank in ('captain', 'pirate_lord') else false end
  from public.standing s where s.captain = u $$;

-- Start a claim: you must be eligible, the post must be out of protection, and you can hold only one
create or replace function public.outpost_start(p_id int, p_side text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); o public.outposts; begin
  if not coalesce(public.bw_side_ok(u, p_side), false) then raise exception 'You need to be a Brethren Captain or a Crown Commodore, or higher, to claim an outpost'; end if;
  select * into o from public.outposts where id = p_id for update; if o.id is null then raise exception 'No such outpost'; end if;
  if o.holder = u then raise exception 'You already hold it'; end if;
  if exists (select 1 from public.outposts where holder = u) then raise exception 'You already hold an outpost. A captain can hold only one.'; end if;
  if o.protected_until > now() then raise exception 'Newly taken. It can be claimed again in % minutes', ceil(extract(epoch from o.protected_until - now()) / 60); end if;
  if o.holder is not null and o.side = p_side then raise exception 'Your own side already holds it'; end if;
  update public.outposts set contested_by = u, contested_at = now() where id = p_id;
  return jsonb_build_object('ok', true, 'now', now()); end $$;

-- Finish a claim you started at least 80 seconds ago (and no more than 10 minutes ago)
create or replace function public.outpost_claim(p_id int, p_side text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); o public.outposts; begin
  if not coalesce(public.bw_side_ok(u, p_side), false) then raise exception 'Your rank no longer allows it'; end if;
  select * into o from public.outposts where id = p_id for update;
  if o.contested_by is distinct from u or o.contested_at < now() - interval '10 minutes' then raise exception 'Start the claim first'; end if;
  if o.contested_at > now() - interval '80 seconds' then raise exception 'Hold on a little longer'; end if;
  if o.protected_until > now() or exists (select 1 from public.outposts where holder = u) then raise exception 'You can’t take it now'; end if;
  update public.outposts set holder = u, side = p_side, since = now(), protected_until = now() + interval '2 hours', toll_at = now(), contested_by = null, contested_at = null where id = p_id;
  update public.standing set crown = crown + case when p_side = 'crown' then 3 else 0 end, breth = breth + case when p_side = 'brethren' then 3 else 0 end where captain = u;
  return public.outposts_list(); end $$;

-- Collect tolls: 1,000 gold an hour since you last collected, at most 24,000
create or replace function public.outpost_toll(p_id int) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); o public.outposts; n bigint; begin
  select * into o from public.outposts where id = p_id and holder = u for update; if o.id is null then raise exception 'You don’t hold it'; end if;
  n := least(24000, floor(extract(epoch from now() - o.toll_at) / 3.6))::bigint; update public.outposts set toll_at = now() where id = p_id; return n; end $$;

create or replace function public.outpost_leave(p_id int) returns void language plpgsql security definer set search_path = '' as $$
begin update public.outposts set holder = null, side = null, since = null, protected_until = null, toll_at = null where id = p_id and holder = public.bw_me(); end $$;

revoke execute on function public.bw_week(timestamptz), public.bw_week_at(date), public.bw_crown(), public.bw_king(), public.pirate_board(), public.king_bounty(text), public.outposts_list(), public.bw_side_ok(uuid, text), public.outpost_start(int, text), public.outpost_claim(int, text), public.outpost_toll(int), public.outpost_leave(int) from public, anon, authenticated;
grant execute on function public.pirate_board(), public.outposts_list() to anon, authenticated;
grant execute on function public.king_bounty(text), public.outpost_start(int, text), public.outpost_claim(int, text), public.outpost_toll(int), public.outpost_leave(int) to authenticated;
