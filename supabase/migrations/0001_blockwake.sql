-- Blockwake: captains, cloud saves, crews, invites and leaderboards.
-- Browsers may only read their own rows directly. Every write goes through a checked function below.

create table public.captains (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (name ~ '^[A-Za-z0-9][A-Za-z0-9 _''-]{1,18}[A-Za-z0-9]$'),
  earned bigint not null default 0,
  sunk int not null default 0,
  week date not null default (date_trunc('week', now() at time zone 'utc'))::date,
  week_earned bigint not null default 0,
  scored_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create unique index captains_name on public.captains (lower(name));
create index captains_earned on public.captains (earned desc);

create table public.saves (
  id uuid primary key references public.captains (id) on delete cascade,
  data jsonb not null check (pg_column_size(data) < 200000),
  updated_at timestamptz not null default now()
);

create table public.crews (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name ~ '^[A-Za-z0-9][A-Za-z0-9 _''-]{1,22}[A-Za-z0-9]$'),
  leader uuid not null references public.captains (id),
  code text not null unique,
  earned bigint not null default 0,
  sunk int not null default 0,
  week date not null default (date_trunc('week', now() at time zone 'utc'))::date,
  week_earned bigint not null default 0,
  created_at timestamptz not null default now()
);
create unique index crews_name on public.crews (lower(name));
create index crews_earned on public.crews (earned desc);

create table public.crew_members (
  captain uuid primary key references public.captains (id) on delete cascade, -- one crew at a time
  crew uuid not null references public.crews (id) on delete cascade,
  earned bigint not null default 0,
  joined_at timestamptz not null default now()
);
create index crew_members_crew on public.crew_members (crew);

alter table public.captains enable row level security;
alter table public.saves enable row level security;
alter table public.crews enable row level security;
alter table public.crew_members enable row level security;
revoke all on public.captains, public.saves, public.crews, public.crew_members from anon, authenticated;
grant select on public.captains, public.saves to authenticated;
create policy "own captain" on public.captains for select to authenticated using (id = (select auth.uid()));
create policy "own save" on public.saves for select to authenticated using (id = (select auth.uid()));
-- crews and crew_members have no policy on purpose: invite codes must only come out through my_crew()

-- ---------- helpers (not callable by players) ----------
create function public.bw_me() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); begin
  if u is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from public.captains where id = u) then raise exception 'Pick a captain name first'; end if;
  return u; end $$;

create function public.bw_code() returns text language sql volatile set search_path = '' as $$
  -- 10 letters and digits with no look-alikes, from a secure source
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789X', 1 + (get_byte(b, i) & 31), 1), '')
  from (select decode(replace(gen_random_uuid()::text, '-', ''), 'hex') as b) s, unnest(array[0,1,2,3,4,5,9,10,11,12]) i $$;

-- Takes a captain out of a crew. Hands over command, or closes an empty crew.
create function public.bw_remove(p_captain uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c uuid; heir uuid; begin
  select crew into c from public.crew_members where captain = p_captain; if c is null then return; end if;
  perform 1 from public.crews where id = c for update;
  delete from public.crew_members where captain = p_captain;
  select captain into heir from public.crew_members where crew = c order by joined_at, captain limit 1;
  if heir is null then delete from public.crews where id = c;
  else update public.crews set leader = heir where id = c and leader = p_captain; end if; end $$;

-- ---------- captain ----------
create function public.set_captain(p_name text) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); n text := regexp_replace(trim(p_name), '\s+', ' ', 'g'); begin
  if u is null then raise exception 'Sign in first'; end if;
  if n !~ '^[A-Za-z0-9][A-Za-z0-9 _''-]{1,18}[A-Za-z0-9]$' then raise exception 'Names are 3 to 20 letters, numbers, spaces or dashes'; end if;
  insert into public.captains (id, name) values (u, n) on conflict (id) do update set name = excluded.name;
exception when unique_violation then raise exception 'That captain name is taken'; end $$;

create function public.save_game(p_data jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); begin
  if jsonb_typeof(p_data) <> 'object' then raise exception 'Bad save'; end if;
  insert into public.saves (id, data) values (u, p_data) on conflict (id) do update set data = excluded.data, updated_at = now(); end $$;

-- The game runs in the player's browser, so its totals can't be trusted. The client reports lifetime totals and
-- the server lets the score climb toward them no faster than good play could earn: 250 gold and 2 ships a minute,
-- counting at most 10 minutes per report. An honest windfall catches up over the next few reports.
create function public.report_score(p_earned bigint, p_sunk int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); c public.captains; mins numeric; g bigint; s int; w date := (date_trunc('week', now() at time zone 'utc'))::date; begin
  select * into c from public.captains where id = u for update;
  mins := least(10, extract(epoch from now() - c.scored_at) / 60);
  if mins >= 0.5 then
    g := greatest(0, least(coalesce(p_earned, 0) - c.earned, floor(mins * 250)::bigint));
    s := greatest(0, least(coalesce(p_sunk, 0) - c.sunk, ceil(mins * 2)::int));
    update public.captains set earned = earned + g, sunk = sunk + s, week = w, week_earned = case when week = w then week_earned else 0 end + g, scored_at = now() where id = u returning * into c;
    update public.crew_members set earned = earned + g where captain = u;
    update public.crews r set earned = r.earned + g, sunk = r.sunk + s, week = w, week_earned = case when r.week = w then r.week_earned else 0 end + g
      from public.crew_members m where m.captain = u and r.id = m.crew;
  end if;
  return jsonb_build_object('earned', c.earned, 'sunk', c.sunk); end $$;

create function public.delete_account() returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); begin
  if u is null then raise exception 'Sign in first'; end if;
  perform public.bw_remove(u); delete from auth.users where id = u; end $$;

-- ---------- crews ----------
create function public.create_crew(p_name text) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); n text := regexp_replace(trim(p_name), '\s+', ' ', 'g'); c uuid; begin
  if n !~ '^[A-Za-z0-9][A-Za-z0-9 _''-]{1,22}[A-Za-z0-9]$' then raise exception 'Crew names are 3 to 24 letters, numbers, spaces or dashes'; end if;
  if exists (select 1 from public.crew_members where captain = u) then raise exception 'Leave your current crew first'; end if;
  if exists (select 1 from public.crews where lower(name) = lower(n)) then raise exception 'That crew name is taken'; end if;
  insert into public.crews (name, leader, code) values (n, u, public.bw_code()) returning id into c;
  insert into public.crew_members (captain, crew) values (u, c); end $$;

create function public.join_crew(p_code text) returns text language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); c public.crews; begin
  select * into c from public.crews where code = upper(trim(p_code)) for update;
  if c.id is null then raise exception 'That invite no longer works. Ask for a new one.'; end if;
  if exists (select 1 from public.crew_members where captain = u and crew = c.id) then return c.name; end if;
  if exists (select 1 from public.crew_members where captain = u) then raise exception 'Leave your current crew first'; end if;
  if (select count(*) from public.crew_members where crew = c.id) >= 12 then raise exception 'That crew is full'; end if;
  insert into public.crew_members (captain, crew) values (u, c.id); return c.name; end $$;

create function public.leave_crew() returns void language plpgsql security definer set search_path = '' as $$
begin perform public.bw_remove(public.bw_me()); end $$;

create function public.kick_member(p_captain uuid) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); begin
  if p_captain = u or not exists (select 1 from public.crews c join public.crew_members m on m.crew = c.id where c.leader = u and m.captain = p_captain) then raise exception 'Only the crew leader can do that'; end if;
  perform public.bw_remove(p_captain); end $$;

create function public.new_invite() returns text language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); r text; begin
  update public.crews set code = public.bw_code() where leader = u returning code into r;
  if r is null then raise exception 'Only the crew leader can do that'; end if; return r; end $$;

create function public.my_crew() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := public.bw_me(); begin
  return (select jsonb_build_object('name', c.name, 'code', c.code, 'leader', c.leader = u, 'earned', c.earned, 'sunk', c.sunk,
    'rank', 1 + (select count(*) from public.crews o where o.earned > c.earned),
    'members', (select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'earned', x.earned, 'leader', p.id = c.leader, 'me', p.id = u) order by x.earned desc, x.joined_at)
      from public.crew_members x join public.captains p on p.id = x.captain where x.crew = c.id))
  from public.crew_members m join public.crews c on c.id = m.crew where m.captain = u); end $$;

-- ---------- leaderboards (public: names and scores only) ----------
create function public.leaderboards() returns jsonb language sql stable security definer set search_path = '' as $$
  with w as (select (date_trunc('week', now() at time zone 'utc'))::date as d)
  select jsonb_build_object(
    'crews', coalesce((select jsonb_agg(t) from (select c.name, c.earned, c.sunk, (select count(*) from public.crew_members m where m.crew = c.id) as members from public.crews c where c.earned > 0 order by c.earned desc, c.created_at limit 50) t), '[]'),
    'crewsWeek', coalesce((select jsonb_agg(t) from (select c.name, c.week_earned as earned, (select count(*) from public.crew_members m where m.crew = c.id) as members from public.crews c, w where c.week = w.d and c.week_earned > 0 order by c.week_earned desc, c.created_at limit 50) t), '[]'),
    'captains', coalesce((select jsonb_agg(t) from (select p.name, p.earned, p.sunk, c.name as crew from public.captains p left join public.crew_members m on m.captain = p.id left join public.crews c on c.id = m.crew where p.earned > 0 order by p.earned desc, p.created_at limit 50) t), '[]'),
    'captainsWeek', coalesce((select jsonb_agg(t) from (select p.name, p.week_earned as earned, c.name as crew from public.captains p cross join w left join public.crew_members m on m.captain = p.id left join public.crews c on c.id = m.crew where p.week = w.d and p.week_earned > 0 order by p.week_earned desc, p.created_at limit 50) t), '[]')) $$;

-- Nobody may call a function unless it is listed here
revoke execute on function public.bw_me(), public.bw_code(), public.bw_remove(uuid), public.set_captain(text), public.save_game(jsonb), public.report_score(bigint, int), public.delete_account(),
  public.create_crew(text), public.join_crew(text), public.leave_crew(), public.kick_member(uuid), public.new_invite(), public.my_crew(), public.leaderboards() from public, anon, authenticated;
grant execute on function public.set_captain(text), public.save_game(jsonb), public.report_score(bigint, int), public.delete_account(), public.create_crew(text), public.join_crew(text),
  public.leave_crew(), public.kick_member(uuid), public.new_invite(), public.my_crew(), public.leaderboards() to authenticated;
grant execute on function public.leaderboards() to anon;
