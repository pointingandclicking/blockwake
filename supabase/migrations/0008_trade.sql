-- The captains' market: offers to sell or buy planks, iron, canvas and fire shot. Whatever is on offer is held here until it's traded or taken back.
create table public.offers (
  id bigint generated always as identity primary key,
  captain uuid not null references public.captains (id) on delete cascade,
  kind text not null check (kind in ('sell', 'buy')),
  good text not null check (good in ('planks', 'iron', 'cloth', 'shot')),
  qty int not null check (qty between 1 and 2000),
  price int not null check (price between 1 and 100), -- gold each
  at timestamptz not null default now()
);
create index offers_captain on public.offers (captain);
-- Gold and goods waiting for a captain whose offer was taken
create table public.trade_dues (captain uuid not null references public.captains (id) on delete cascade, what text not null check (what in ('gold', 'planks', 'iron', 'cloth', 'shot')), n bigint not null check (n > 0), primary key (captain, what));
alter table public.offers enable row level security; alter table public.trade_dues enable row level security;
revoke all on public.offers, public.trade_dues from anon, authenticated;

create function public.trades() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(q), '[]') from (select o.id, o.kind, o.good, o.qty, o.price, c.name, c.tag, i.isle, coalesce(o.captain = auth.uid(), false) as mine
    from public.offers o join public.captains c on c.id = o.captain left join public.isles i on i.owner = o.captain order by o.good, o.kind, case when o.kind = 'sell' then o.price else -o.price end, o.at limit 200) q $$;

create function public.trade_post(p_kind text, p_good text, p_qty int, p_price int) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); k bigint; c public.captains; fresh boolean; begin
  if p_kind is null or p_kind not in ('sell', 'buy') or p_good is null or p_good not in ('planks', 'iron', 'cloth', 'shot') then raise exception 'Nobody trades in that'; end if;
  if p_qty is null or p_qty not between 1 and 2000 then raise exception 'Offers are for 1 to 2,000 at a time'; end if;
  if p_price is null or p_price not between 1 and 100 then raise exception 'Prices are 1 to 100 gold each'; end if;
  select * into c from public.captains where id = u for update; if (select count(*) from public.offers where captain = u) >= 6 then raise exception 'You can have six offers up at once. Take one down first.'; end if;
  fresh := not exists (select 1 from public.offers where captain = u and at > now() - interval '2 minutes');
  insert into public.offers (captain, kind, good, qty, price) values (u, p_kind, p_good, p_qty, p_price) returning id into k;
  perform realtime.send(jsonb_build_object('t', 'new', 'loud', fresh, 'tag', c.tag, 'name', c.name, 'kind', p_kind, 'good', p_good, 'qty', p_qty, 'price', p_price), 'trade', 'sea', true); return k; end $$;

create function public.bw_owe(p_captain uuid, p_what text, p_n bigint) returns void language sql security definer set search_path = '' as $$
  insert into public.trade_dues as d (captain, what, n) select p_captain, p_what, p_n where p_n > 0 on conflict (captain, what) do update set n = d.n + excluded.n $$;

-- Take some or all of an offer. The seller pays one gold in twenty to the harbour, unless the buyer came to their island for it.
create function public.trade_fill(p_id bigint, p_qty int, p_price int, p_home boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); o public.offers; n int; g bigint; net bigint; t uuid; who text; begin
  select * into o from public.offers where id = p_id for update; if o.id is null then raise exception 'That offer has gone'; end if;
  if o.captain = u then raise exception 'That''s your own offer'; end if; if p_price is distinct from o.price then raise exception 'The price has changed'; end if;
  if p_qty is null or p_qty < 1 then raise exception 'How many?'; end if; n := least(p_qty, o.qty); g := n::bigint * o.price;
  net := case when o.kind = 'sell' and coalesce(p_home, false) and exists (select 1 from public.isles where owner = o.captain) then g else g - floor(g / 20.0)::bigint end;
  if o.kind = 'sell' then perform public.bw_owe(o.captain, 'gold', net); else perform public.bw_owe(o.captain, o.good, n); end if;
  if n = o.qty then delete from public.offers where id = o.id; else update public.offers set qty = qty - n where id = o.id; end if;
  select tag into t from public.captains where id = o.captain; select name into who from public.captains where id = u;
  perform realtime.send(jsonb_build_object('t', 'done', 'tag', t, 'name', who, 'kind', o.kind, 'good', o.good, 'qty', n, 'price', o.price), 'trade', 'sea', true);
  return jsonb_build_object('kind', o.kind, 'good', o.good, 'qty', n, 'gold', case when o.kind = 'sell' then g else net end); end $$;

-- Take your own offer down. Returns what was left of it, so it can go back in your hold or your purse
create function public.trade_cancel(p_id bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); o public.offers; begin
  delete from public.offers where id = p_id and captain = u returning * into o; if o.id is null then raise exception 'That offer has gone'; end if;
  return case when o.kind = 'sell' then jsonb_build_object(o.good, o.qty) else jsonb_build_object('gold', o.qty::bigint * o.price) end; end $$;

create function public.trade_collect() returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); r jsonb; begin
  with d as (delete from public.trade_dues where captain = u returning what, n) select coalesce(jsonb_object_agg(what, n), '{}') into r from d; return r; end $$;

revoke execute on function public.trades(), public.trade_post(text, text, int, int), public.bw_owe(uuid, text, bigint), public.trade_fill(bigint, int, int, boolean), public.trade_cancel(bigint), public.trade_collect() from public, anon, authenticated;
grant execute on function public.trades() to anon, authenticated;
grant execute on function public.trade_post(text, text, int, int), public.trade_fill(bigint, int, int, boolean), public.trade_cancel(bigint), public.trade_collect() to authenticated;
