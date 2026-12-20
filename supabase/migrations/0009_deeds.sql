-- Selling islands. A captain can put theirs up for sale, buildings, decorations and all, or hand it back to the bank.
create table public.deeds (
  owner uuid primary key references public.captains (id) on delete cascade,
  price int not null check (price between 1000 and 500000),
  lvl int not null default 1 check (lvl between 1 and 3), -- how far the island's works has been expanded
  at timestamptz not null default now(),
  sold_at timestamptz, buyer text -- set once it's sold, and cleared away when the seller has heard about it
);
alter table public.deeds enable row level security;
revoke all on public.deeds from anon, authenticated;

create function public.deeds() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('isle', i.isle, 'price', d.price, 'built', i.built, 'title', i.title, 'name', p.name, 'tag', p.tag, 'mine', coalesce(d.owner = auth.uid(), false)) order by d.price), '[]')
  from public.deeds d join public.isles i on i.owner = d.owner join public.captains p on p.id = d.owner where d.sold_at is null $$;

create function public.deed_post(p_price int, p_lvl int default 1) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); c public.captains; k int; begin
  if p_price is null or p_price not between 1000 and 500000 then raise exception 'Ask for 1,000 to 500,000 gold'; end if;
  perform pg_advisory_xact_lock(727101); select isle into k from public.isles where owner = u; if k is null then raise exception 'You don''t own an island'; end if;
  insert into public.deeds (owner, price, lvl) values (u, p_price, least(3, greatest(1, coalesce(p_lvl, 1)))) on conflict (owner) do update set price = excluded.price, lvl = excluded.lvl, at = now() where deeds.sold_at is null;
  select * into c from public.captains where id = u; perform realtime.send(jsonb_build_object('t', 'new', 'isle', k, 'tag', c.tag, 'name', c.name, 'price', p_price), 'deed', 'sea', true); end $$;

create function public.deed_cancel() returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); begin perform pg_advisory_xact_lock(727101); delete from public.deeds where owner = u and sold_at is null; if not found then raise exception 'It''s already been sold, or it wasn''t for sale'; end if; end $$;

-- Buying: the island and everything on it changes hands, and the seller is owed the price less one gold in twenty. Gold left in a casino's vault goes back to the seller.
create function public.deed_buy(p_isle int, p_price int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); d public.deeds; r public.isles; c public.captains; t uuid; v bigint; begin
  perform pg_advisory_xact_lock(727101); select * into r from public.isles where isle = p_isle; select * into d from public.deeds where owner = r.owner and sold_at is null;
  if d.owner is null then raise exception 'That island isn''t for sale any more'; end if; if d.owner = u then raise exception 'That''s your own island'; end if; if p_price is distinct from d.price then raise exception 'The price has changed'; end if;
  if exists (select 1 from public.isles where owner = u) then raise exception 'You can only own one island. Sell yours first.'; end if; if exists (select 1 from public.deeds where owner = u) then raise exception 'Your last sale is still being settled. Try again in a minute.'; end if;
  select vault into v from public.casinos where owner = d.owner for update; update public.casinos set is_open = false, vault = 0 where owner = d.owner;
  update public.isles set owner = u, guest = 0, flag = null, party_at = null, claimed_at = now(), seen_at = now() where owner = d.owner returning * into r;
  select * into c from public.captains where id = u; select tag into t from public.captains where id = d.owner; update public.deeds set sold_at = now(), buyer = c.name where owner = d.owner;
  perform public.bw_owe(d.owner, 'gold', d.price - floor(d.price / 20.0)::bigint + coalesce(v, 0));
  perform realtime.send(jsonb_build_object('t', 'sold', 'isle', p_isle, 'tag', t, 'name', c.name, 'by', c.tag, 'price', d.price), 'deed', 'sea', true);
  return jsonb_build_object('isle', r.isle, 'built', r.built, 'lvl', d.lvl); end $$;

-- Give it back to the bank. The island is free for anyone straight away
create function public.deed_drop() returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); k int; t uuid; begin
  perform pg_advisory_xact_lock(727101); if exists (select 1 from public.deeds where owner = u and sold_at is not null) then raise exception 'Your island was sold'; end if;
  if exists (select 1 from public.casinos where owner = u and is_open and vault > 0) and exists (select 1 from public.isles where owner = u and 'casino' = any (built)) then raise exception 'Empty your casino''s vault first'; end if;
  delete from public.deeds where owner = u; update public.casinos set is_open = false where owner = u; delete from public.isles where owner = u returning isle into k; if k is null then return; end if;
  select tag into t from public.captains where id = u; perform realtime.send(jsonb_build_object('t', 'free', 'isle', k, 'tag', t), 'deed', 'sea', true); end $$;

-- What became of an island you put up for sale. The second call clears it away, so nothing is lost if the first answer never arrives
create function public.deed_sold(p_done boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); d public.deeds; begin
  select * into d from public.deeds where owner = u and sold_at is not null; if d.owner is null then return null; end if; if p_done then delete from public.deeds where owner = u and sold_at is not null; end if;
  return jsonb_build_object('price', d.price, 'buyer', d.buyer); end $$;

-- As before, except that a game that hasn't heard about the sale yet can't claim a new island with the old buildings
create or replace function public.isle_claim(p_isle int, p_built text[], p_guest int, p_else int[] default null, p_flag text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); r public.isles; h uuid; n text; t uuid; pick int; fresh boolean := false; was text; begin
  if p_isle is null or p_isle not between 1 and 40 then raise exception 'No such island'; end if;
  if coalesce(cardinality(p_built), 0) > 20 or exists (select 1 from unnest(p_built) b where b is null or b !~ '^[a-z]{2,12}$') then raise exception 'Bad buildings'; end if;
  if p_flag !~ '^[a-z0-9.-]{1,120}$' then raise exception 'Bad flag'; end if;
  perform pg_advisory_xact_lock(727101); if exists (select 1 from public.deeds where owner = u and sold_at is not null) then raise exception 'Your island was sold'; end if; select * into r from public.isles where owner = u;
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

revoke execute on function public.deeds(), public.deed_post(int, int), public.deed_cancel(), public.deed_buy(int, int), public.deed_drop(), public.deed_sold(boolean) from public, anon, authenticated;
grant execute on function public.deeds() to anon, authenticated;
grant execute on function public.deed_post(int, int), public.deed_cancel(), public.deed_buy(int, int), public.deed_drop(), public.deed_sold(boolean) to authenticated;
