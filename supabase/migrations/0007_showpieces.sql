-- Islands worth visiting: saved decorations, a name and look, likes, a guest book, parties, and three relics of which only one exists.
alter table public.isles add column title text, add column deco text not null default '', add column skin int not null default 0, add column track int not null default 0, add column worth int not null default 0, add column rev int not null default 0, add column party_at timestamptz;
alter table public.isles add constraint isles_title check (title ~ '^[A-Za-z0-9][A-Za-z0-9 _''-]{1,20}[A-Za-z0-9]$'), add constraint isles_deco check (length(deco) <= 4000 and deco ~ '^[0-9,;-]*$'), add constraint isles_look check (skin between 0 and 40 and track between 0 and 40 and worth between 0 and 9999999);

-- One row per visitor and island: the stamp they left in the guest book, and whether they liked it
create table public.isle_book (
  owner uuid not null references public.captains (id) on delete cascade,
  guest uuid not null references public.captains (id) on delete cascade,
  stamp int not null check (stamp between 0 and 11),
  liked boolean not null default false,
  at timestamptz not null default now(),
  primary key (owner, guest), check (owner <> guest)
);
create index isle_book_guest on public.isle_book (guest);
create table public.relics (
  k text primary key check (k ~ '^[a-z]{2,12}$'),
  price bigint not null check (price > 0), -- what it last changed hands for, or what it costs when nobody has it
  owner uuid references public.captains (id) on delete set null,
  since timestamptz not null default now()
);
create index relics_owner on public.relics (owner);
insert into public.relics (k, price) values ('crown', 25000), ('moonstone', 50000), ('kraken', 100000);
-- Gold owed to a captain whose relic was bought out from under them
create table public.relic_dues (captain uuid primary key references public.captains (id) on delete cascade, gold bigint not null check (gold >= 0));
alter table public.isle_book enable row level security; alter table public.relics enable row level security; alter table public.relic_dues enable row level security;
revoke all on public.isle_book, public.relics, public.relic_dues from anon, authenticated;

create or replace function public.isles() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('isle', i.isle, 'tag', p.tag, 'name', p.name, 'crew', c.name, 'built', i.built, 'guest', i.guest, 'flag', i.flag, 'mine', i.owner = auth.uid(),
    'mate', coalesce(m.crew = (select crew from public.crew_members where captain = auth.uid()), false), 'title', i.title, 'skin', i.skin, 'track', i.track, 'worth', i.worth, 'rev', i.rev,
    'likes', (select count(*) from public.isle_book b where b.owner = i.owner and b.liked), 'party', greatest(0, ceil(extract(epoch from i.party_at + interval '10 minutes' - now())))::int,
    'on', exists (select 1 from public.presence o where o.captain = i.owner and o.seen_at > now() - interval '70 seconds')) order by i.isle), '[]')
  from public.isles i join public.captains p on p.id = i.owner left join public.crew_members m on m.captain = p.id left join public.crews c on c.id = m.crew $$;

-- Everything needed to show one island: decorations, and the last names in the guest book
create function public.isle_view(p_isle int) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('isle', i.isle, 'tag', p.tag, 'deco', i.deco, 'rev', i.rev, 'title', i.title, 'skin', i.skin, 'track', i.track, 'worth', i.worth,
    'likes', (select count(*) from public.isle_book b where b.owner = i.owner and b.liked), 'visits', (select count(*) from public.isle_book b where b.owner = i.owner),
    'liked', coalesce((select b.liked from public.isle_book b where b.owner = i.owner and b.guest = auth.uid()), false),
    'book', coalesce((select jsonb_agg(jsonb_build_object('name', q.name, 'stamp', q.stamp, 'liked', q.liked, 'ago', floor(extract(epoch from now() - q.at))::int) order by q.at desc) from (select g.name, b.stamp, b.liked, b.at from public.isle_book b join public.captains g on g.id = b.guest where b.owner = i.owner order by b.at desc limit 12) q), '[]'))
  from public.isles i join public.captains p on p.id = i.owner where i.isle = p_isle $$;

-- Save how your island looks
create function public.isle_dress(p_deco text, p_title text, p_skin int, p_track int, p_worth int) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); r public.isles; t text := nullif(trim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g')), ''); g uuid; begin
  select * into r from public.isles where owner = u for update; if r.owner is null then raise exception 'You need an island first'; end if;
  if p_deco is null or length(p_deco) > 4000 or p_deco !~ '^[0-9,;-]*$' then raise exception 'Bad decorations'; end if;
  if t is not null and t !~ '^[A-Za-z0-9][A-Za-z0-9 _''-]{1,20}[A-Za-z0-9]$' then raise exception 'Island names are 3 to 22 letters and numbers'; end if;
  if t is not null and public.bw_clean(t) <> t or t is not null and public.bw_clean(replace(t, ' ', '')) <> replace(t, ' ', '') then raise exception 'Please pick a different name'; end if;
  if (r.deco, r.title, r.skin, r.track, r.worth) is not distinct from (p_deco, t, p_skin, p_track, p_worth) then return; end if;
  update public.isles set deco = p_deco, title = t, skin = least(40, greatest(0, coalesce(p_skin, 0))), track = least(40, greatest(0, coalesce(p_track, 0))), worth = least(9999999, greatest(0, coalesce(p_worth, 0))), rev = rev + 1 where owner = u returning * into r;
  select tag into g from public.captains where id = u; perform realtime.send(jsonb_build_object('isle', r.isle, 'tag', g, 'rev', r.rev), 'dress', 'sea', true); end $$;

-- Sign the guest book. Signing again changes your stamp or your like
create function public.isle_sign(p_isle int, p_stamp int, p_like boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); r public.isles; n text; begin
  select * into r from public.isles where isle = p_isle; if r.owner is null then raise exception 'Nobody lives there'; end if; if r.owner = u then raise exception 'That''s your own guest book'; end if;
  if r.guest = 2 or r.guest = 1 and not exists (select 1 from public.crew_members a join public.crew_members b on b.crew = a.crew where a.captain = u and b.captain = r.owner) then raise exception 'They''re not taking visitors'; end if;
  insert into public.isle_book as b (owner, guest, stamp, liked) values (r.owner, u, least(11, greatest(0, coalesce(p_stamp, 0))), coalesce(p_like, false)) on conflict (owner, guest) do update set stamp = excluded.stamp, liked = excluded.liked, at = case when b.at < now() - interval '1 hour' then now() else b.at end;
  select name into n from public.captains where id = u; perform realtime.send(jsonb_build_object('isle', p_isle, 'name', n, 'liked', coalesce(p_like, false)), 'signed', 'sea', true); return public.isle_view(p_isle); end $$;

-- Invite everyone online. Ten minutes long, at most one every half hour
create function public.isle_party() returns int language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); r public.isles; c public.captains; begin
  select * into r from public.isles where owner = u for update; if r.owner is null then raise exception 'You need an island first'; end if;
  if r.party_at > now() - interval '30 minutes' then raise exception 'Your next party can start in % min', ceil(extract(epoch from r.party_at + interval '30 minutes' - now()) / 60); end if;
  select * into c from public.captains where id = u; if c.muted_until > now() then raise exception 'You can''t invite people for a while'; end if;
  update public.isles set party_at = now(), guest = 0 where owner = u; perform realtime.send(jsonb_build_object('isle', r.isle, 'tag', c.tag, 'name', c.name, 'title', r.title, 'left', 600), 'party', 'sea', true); return 600; end $$;

create function public.relics() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_agg(jsonb_build_object('k', r.k, 'price', case when r.owner is null then r.price else ceil(r.price * 1.25)::bigint end, 'tag', c.tag, 'name', c.name, 'mine', coalesce(r.owner = auth.uid(), false), 'isle', i.isle, 'days', floor(extract(epoch from now() - r.since) / 86400)::int) order by r.price)
  from public.relics r left join public.captains c on c.id = r.owner left join public.isles i on i.owner = r.owner $$;
-- Buy a relic. If someone has it they can't refuse, but it costs a quarter more than they paid, and they get their gold back.
create function public.relic_take(p_k text, p_pay bigint) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); r public.relics; c bigint; n text; o text; t uuid; begin
  if not exists (select 1 from public.isles where owner = u) then raise exception 'You need an island to keep it on'; end if;
  select * into r from public.relics where k = p_k for update; if r.k is null then raise exception 'No such relic'; end if; if r.owner = u then raise exception 'It''s already yours'; end if;
  c := case when r.owner is null then r.price else ceil(r.price * 1.25) end; if p_pay is distinct from c then raise exception 'The price has changed to % gold', c; end if;
  if r.owner is not null then
    if r.since > now() - interval '1 hour' then raise exception 'It only just changed hands. Try again in % min', ceil(extract(epoch from r.since + interval '1 hour' - now()) / 60); end if;
    insert into public.relic_dues as d (captain, gold) values (r.owner, r.price) on conflict (captain) do update set gold = d.gold + excluded.gold; select name, tag into o, t from public.captains where id = r.owner; end if;
  update public.relics set owner = u, price = c, since = now() where k = p_k; select name into n from public.captains where id = u;
  perform realtime.send(jsonb_build_object('k', p_k, 'name', n, 'from', o, 'tag', t, 'price', c), 'relic', 'sea', true); return c; end $$;
create function public.relic_collect() returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); g bigint; begin delete from public.relic_dues where captain = u returning gold into g; return coalesce(g, 0); end $$;

revoke execute on function public.isle_view(int), public.isle_dress(text, text, int, int, int), public.isle_sign(int, int, boolean), public.isle_party(), public.relics(), public.relic_take(text, bigint), public.relic_collect() from public, anon, authenticated;
grant execute on function public.isle_view(int), public.relics() to anon, authenticated;
grant execute on function public.isle_dress(text, text, int, int, int), public.isle_sign(int, int, boolean), public.isle_party(), public.relic_take(text, bigint), public.relic_collect() to authenticated;
