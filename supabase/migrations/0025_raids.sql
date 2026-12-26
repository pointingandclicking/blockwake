-- Raids on other captains' islands, and room for defence buildings in an island's list.
-- Buildings: names may now carry a number (cannon1, pal3), and an island can list up to 48 of them; layouts likewise.
-- Raids: a captain starts a raid on an island, pays for powder and provisions up front (500 gold plus 120 per building
-- on the target, kept by the game), and has eight minutes to finish it. The island's owner reports how much gold sits
-- in their island stores; a raid can carry off at most 40% of it. Stars decide how much of what was grabbed is kept:
-- none 0%, one 50%, two 75%, three 100%. A raid with no stars takes nothing, and a quarter of the raider's outlay
-- washes ashore for the defender. A raided island gets an 8-hour shield (30 minutes after a failed raid), and the same
-- captain can't raid the same island again for 8 hours. Losses and gains wait on the island until its owner next
-- checks in, which also shows them the raid report.

do $do$ declare d text; n text; begin
  d := pg_get_functiondef('public.isle_claim(int, text[], int, int[], text)'::regprocedure);
  n := replace(replace(d, 'coalesce(cardinality(p_built), 0) > 20', 'coalesce(cardinality(p_built), 0) > 48'), $q$b !~ '^[a-z]{2,12}$'$q$, $q$b !~ '^[a-z][a-z0-9]{1,11}$'$q$);
  if n = d then raise exception 'isle_claim not changed'; end if; execute n;
  d := pg_get_functiondef('public.isle_layout(text)'::regprocedure);
  n := replace(replace(replace(d, 'length(p_layout) > 600', 'length(p_layout) > 1600'), '[a-z]{2,12}:', '[a-z][a-z0-9]{1,11}:'), '{0,19}$', '{0,47}$');
  if n = d then raise exception 'isle_layout not changed'; end if; execute n;
end $do$;

alter table public.isles drop constraint if exists isles_built_check, drop constraint if exists isles_layout;
alter table public.isles add constraint isles_built_check check (cardinality(built) <= 48 and length(array_to_string(built, ',')) <= 600),
  add constraint isles_layout check (length(layout) <= 1600 and layout ~ '^([a-z][a-z0-9]{1,11}:[0-9]{1,3}\.[0-9]{1,3}\.[0-3]\.[1-3])?(,[a-z][a-z0-9]{1,11}:[0-9]{1,3}\.[0-9]{1,3}\.[0-3]\.[1-3]){0,47}$');
alter table public.isles add column if not exists stores bigint not null default 0, add column if not exists shield_until timestamptz,
  add column if not exists owed_loss bigint not null default 0, add column if not exists owed_gain bigint not null default 0, add column if not exists raids_seen timestamptz not null default now();
create table public.raids (
  id uuid primary key default gen_random_uuid(),
  attacker uuid not null references public.captains (id) on delete cascade,
  defender uuid not null references public.captains (id) on delete cascade,
  isle int not null, cost bigint not null, stores bigint not null,
  started_at timestamptz not null default now(), ended_at timestamptz,
  stars int, loot bigint, result text);
create index raids_defender on public.raids (defender, ended_at desc);
create index raids_pair on public.raids (attacker, defender, started_at desc);
alter table public.raids enable row level security;

-- the island's owner says how much is in their stores, and collects what raids did while they were away
create or replace function public.isle_store(p_bank bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); r public.isles; seen timestamptz; out_ jsonb; begin
  select * into r from public.isles where owner = u for update; if r.owner is null then return jsonb_build_object('loss', 0, 'gain', 0, 'raids', '[]'::jsonb); end if;
  seen := r.raids_seen;
  update public.isles set stores = least(5000000, greatest(0, coalesce(p_bank, 0))), owed_loss = 0, owed_gain = 0, raids_seen = now() where owner = u;
  select coalesce(jsonb_agg(jsonb_build_object('by', c.name, 'stars', x.stars, 'loot', x.loot, 'result', x.result, 'at', x.ended_at) order by x.ended_at), '[]'::jsonb) into out_
    from public.raids x join public.captains c on c.id = x.attacker where x.defender = u and x.ended_at > seen;
  return jsonb_build_object('loss', r.owed_loss, 'gain', r.owed_gain, 'raids', out_, 'shield', r.shield_until); end $$;

create or replace function public.raid_start(p_isle int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); r public.isles; c bigint; id_ uuid; begin
  select * into r from public.isles where isle = p_isle for update; if r.owner is null then raise exception 'Nobody owns that island'; end if;
  if r.owner = u then raise exception 'That’s your own island'; end if;
  if r.shield_until > now() then raise exception 'That island is shielded for another % minutes', ceil(extract(epoch from r.shield_until - now()) / 60); end if;
  if exists (select 1 from public.raids where isle = p_isle and ended_at is null and started_at > now() - interval '8 minutes') then raise exception 'Someone else is raiding that island right now'; end if;
  if exists (select 1 from public.raids where attacker = u and ended_at is null and started_at > now() - interval '8 minutes') then raise exception 'You’re already on a raid'; end if;
  if exists (select 1 from public.raids where attacker = u and defender = r.owner and started_at > now() - interval '8 hours') then raise exception 'You raided this captain less than 8 hours ago'; end if;
  c := 500 + 120 * coalesce(cardinality(r.built), 0);
  insert into public.raids (attacker, defender, isle, cost, stores) values (u, r.owner, p_isle, c, r.stores) returning id into id_;
  return jsonb_build_object('id', id_, 'cost', c, 'stores', r.stores, 'cap', floor(r.stores * .4)::bigint); end $$;

create or replace function public.raid_end(p_raid uuid, p_stars int, p_loot bigint, p_dropped bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); x public.raids; s int := least(3, greatest(0, coalesce(p_stars, 0))); cap bigint; got bigint; gain bigint := 0; begin
  select * into x from public.raids where id = p_raid and attacker = u for update; if x.id is null then raise exception 'No such raid'; end if;
  if x.ended_at is not null then raise exception 'That raid is over'; end if;
  if now() - x.started_at > interval '12 minutes' then s := 0; end if;
  cap := floor(least(x.stores, (select stores from public.isles where owner = x.defender)) * .4);
  got := floor(least(greatest(coalesce(p_loot, 0), 0), cap) * (case s when 0 then 0 when 1 then .5 when 2 then .75 else 1 end))::bigint;
  if s = 0 then gain := floor(x.cost * .25)::bigint; end if;
  update public.isles set stores = greatest(0, stores - got), owed_loss = owed_loss + got, owed_gain = owed_gain + gain,
    shield_until = greatest(coalesce(shield_until, now()), now() + case when s > 0 then interval '8 hours' else interval '30 minutes' end) where owner = x.defender;
  update public.raids set ended_at = now(), stars = s, loot = got, result = case when s = 0 then 'failed' else 'won' end where id = p_raid;
  return jsonb_build_object('loot', got, 'stars', s, 'salvage', gain); end $$;

create or replace function public.raid_log() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(q order by q->>'at' desc), '[]'::jsonb) from (
    select jsonb_build_object('by', a.name, 'on', d.name, 'mine', x.attacker = auth.uid(), 'stars', x.stars, 'loot', x.loot, 'result', x.result, 'at', x.ended_at) q
    from public.raids x join public.captains a on a.id = x.attacker join public.captains d on d.id = x.defender
    where (x.attacker = auth.uid() or x.defender = auth.uid()) and x.ended_at > now() - interval '3 days' order by x.ended_at desc limit 20) t $$;

-- a quick look before you commit: shield, stores worth raiding, and the price
create or replace function public.raid_scout(p_isle int) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('shield', r.shield_until, 'cap', floor(r.stores * .4)::bigint, 'cost', 500 + 120 * coalesce(cardinality(r.built), 0),
    'busy', exists (select 1 from public.raids where isle = p_isle and ended_at is null and started_at > now() - interval '8 minutes'),
    'cool', (select max(started_at) + interval '8 hours' from public.raids where attacker = auth.uid() and defender = r.owner and started_at > now() - interval '8 hours'))
  from public.isles r where r.isle = p_isle $$;

revoke execute on function public.isle_store(bigint), public.raid_start(int), public.raid_end(uuid, int, bigint, bigint), public.raid_log(), public.raid_scout(int) from public, anon;
grant execute on function public.isle_store(bigint), public.raid_start(int), public.raid_end(uuid, int, bigint, bigint), public.raid_log(), public.raid_scout(int) to authenticated;
