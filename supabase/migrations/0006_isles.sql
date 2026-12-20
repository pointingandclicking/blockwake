-- Who owns which island. One captain per island, one island per captain, and everyone can see the settlement on it.
create table public.isles (
  owner uuid primary key references public.captains (id) on delete cascade,
  isle int not null unique check (isle between 1 and 40),
  built text[] not null default '{}' check (cardinality(built) <= 20 and length(array_to_string(built, ',')) <= 240),
  guest int not null default 0 check (guest between 0 and 2), -- 0 everyone welcome, 1 crew, 2 nobody
  flag text check (flag ~ '^[a-z0-9.-]{1,120}$'), -- the owner's flag, flown over the island
  claimed_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
alter table public.isles enable row level security;
revoke all on public.isles from anon, authenticated;

create function public.isles() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('isle', i.isle, 'tag', p.tag, 'name', p.name, 'crew', c.name, 'built', i.built, 'guest', i.guest, 'flag', i.flag, 'mine', i.owner = auth.uid(),
    'mate', coalesce(m.crew = (select crew from public.crew_members where captain = auth.uid()), false)) order by i.isle), '[]')
  from public.isles i join public.captains p on p.id = i.owner left join public.crew_members m on m.captain = p.id left join public.crews c on c.id = m.crew $$;

-- Claim an island, or keep yours up to date. If you already hold one, that's the one you keep.
-- p_else: other islands to settle for, in order, when yours turns out to be someone else's. Without it you get told who has it.
-- An island whose owner hasn't played for 60 days can be claimed; their settlement finds a new home when they're back.
create function public.isle_claim(p_isle int, p_built text[], p_guest int, p_else int[] default null, p_flag text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); r public.isles; h uuid; n text; t uuid; pick int; fresh boolean := false; was text; begin
  if p_isle is null or p_isle not between 1 and 40 then raise exception 'No such island'; end if;
  if coalesce(cardinality(p_built), 0) > 20 or exists (select 1 from unnest(p_built) b where b is null or b !~ '^[a-z]{2,12}$') then raise exception 'Bad buildings'; end if;
  if p_flag !~ '^[a-z0-9.-]{1,120}$' then raise exception 'Bad flag'; end if;
  perform pg_advisory_xact_lock(727101); select * into r from public.isles where owner = u;
  select owner into h from public.isles where isle = p_isle and owner <> u and seen_at > now() - interval '60 days'; if h is not null then select name into n from public.captains where id = h; end if;
  if r.owner is not null then
    was := r.built::text || r.guest || coalesce(r.flag, ''); update public.isles set built = coalesce(p_built, '{}'), guest = least(2, greatest(0, coalesce(p_guest, 0))), flag = coalesce(p_flag, flag), seen_at = now() where owner = u returning * into r;
    fresh := was is distinct from r.built::text || r.guest || coalesce(r.flag, '');
  else
    if h is null then pick := p_isle; else
      if p_else is null then raise exception '% already owns that island', n; end if;
      select e into pick from unnest(p_else) with ordinality q(e, o) where e between 1 and 40 and not exists (select 1 from public.isles where isle = e and seen_at > now() - interval '60 days') order by o limit 1;
      if pick is null then return jsonb_build_object('isle', null, 'by', n); end if;
    end if;
    delete from public.isles where isle = pick; insert into public.isles (owner, isle, built, guest, flag) values (u, pick, coalesce(p_built, '{}'), least(2, greatest(0, coalesce(p_guest, 0))), p_flag) returning * into r; fresh := true;
  end if;
  if fresh then select name, tag into was, t from public.captains where id = u;
    perform realtime.send(jsonb_build_object('isle', r.isle, 'tag', t, 'name', was, 'built', r.built, 'guest', r.guest, 'flag', r.flag, 'crew', (select c.name from public.crew_members m join public.crews c on c.id = m.crew where m.captain = u)), 'isle', 'sea', true); end if;
  return jsonb_build_object('isle', r.isle, 'by', case when r.isle <> p_isle then n end); end $$;

revoke execute on function public.isles(), public.isle_claim(int, text[], int, int[], text) from public, anon, authenticated;
grant execute on function public.isles() to anon, authenticated;
grant execute on function public.isle_claim(int, text[], int, int[], text) to authenticated;

-- Ships can be built taller now, so the longest ship code is longer too
alter table public.presence drop constraint presence_ship_check;
alter table public.presence add constraint presence_ship_check check (length(ship) <= 44000);
create or replace function public.sail(p_doing text, p_show boolean, p_x real, p_z real, p_ship text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); k uuid; t uuid; sv text; begin
  if p_ship is not null and (length(p_ship) > 44000 or p_ship !~ '^BW1\.[A-Za-z0-9_-]+$') then raise exception 'Bad ship'; end if;
  if abs(p_x) > 2000 or abs(p_z) > 2000 or p_x = 'NaN' or p_z = 'NaN' then p_x := null; p_z := null; end if;
  if not coalesce(p_show, false) then delete from public.presence where captain = u;
  else insert into public.presence as o (captain, doing, x, z, ship, ship_v) values (u, case when p_doing in ('port', 'sea', 'island', 'casino', 'kraken', 'build') then p_doing else 'sea' end, p_x, p_z, p_ship, left(md5(p_ship), 8))
    on conflict (captain) do update set doing = excluded.doing, x = excluded.x, z = excluded.z, ship = coalesce(excluded.ship, o.ship), ship_v = coalesce(excluded.ship_v, o.ship_v), seen_at = now(); end if;
  select ship_v into sv from public.presence where captain = u; select tag into t from public.captains where id = u; select crew into k from public.crew_members where captain = u;
  return jsonb_build_object('tag', t, 'v', sv, 'crew', (select 'crew:' || chat_key from public.crews where id = k), 'others', coalesce((select jsonb_agg(q) from (
    select p.tag, p.name, c.name as crew, coalesce(m.crew = k, false) as mate, o.doing, o.x, o.z, o.ship_v as v from public.presence o join public.captains p on p.id = o.captain left join public.crew_members m on m.captain = p.id left join public.crews c on c.id = m.crew
    where o.captain <> u and o.seen_at > now() - interval '70 seconds' order by coalesce(m.crew = k, false) desc, (o.x - p_x) ^ 2 + (o.z - p_z) ^ 2 nulls last limit 40) q), '[]')); end $$;
