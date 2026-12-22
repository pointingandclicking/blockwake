-- Port Meridian, the commercial port beside the mainland.
-- One captain owns it at a time. Anyone can make a buy offer; the offered gold is held here (it was taken from the
-- buyer's purse) until the owner accepts or declines, or until 48 hours pass, when it is handed back. Gold owed to a
-- captain (refunds, sale money, earnings) waits in port_credits until their game collects it.
-- Island owners buy cargo ships, which run cargo from their island to the port. Each run pays the port's berth rent up
-- front; when it is sold to the mainland the port takes a 10% duty. Rent and duty build up in the port's till for the
-- owner to collect. Cargo at sea can be raided by other captains, or by pirates if left unguarded; a navy escort or
-- port guards cut the risk. The Crown's daily order pays the owner 25,000 once eight cargoes have been sold in a day.

create table public.port (
  id int primary key check (id = 0),
  owner uuid references public.captains (id) on delete set null,
  name text not null default 'Port Meridian' check (char_length(name) between 3 and 28),
  rent int not null default 300 check (rent between 0 and 3000),
  since timestamptz, till bigint not null default 0, guards_until timestamptz, order_paid date);
insert into public.port (id) values (0);
create table public.port_offers (
  id bigserial primary key, buyer uuid not null unique references public.captains (id) on delete cascade,
  amount bigint not null check (amount between 100000 and 100000000), made_at timestamptz not null default now());
create table public.port_credits (captain uuid primary key references public.captains (id) on delete cascade, amount bigint not null default 0, why text);
create table public.cargo_ships (
  id bigserial primary key, owner uuid not null references public.captains (id) on delete cascade,
  kind text not null check (kind in ('sloop', 'brig', 'heavy')), name text not null check (char_length(name) between 1 and 24),
  bought_at timestamptz not null default now());
create index cargo_ships_by on public.cargo_ships (owner);
create table public.voyages (
  id bigserial primary key, ship bigint not null references public.cargo_ships (id) on delete cascade,
  owner uuid not null references public.captains (id) on delete cascade, isle int not null default 0,
  self boolean not null default false, escort boolean not null default false, value int not null, rent int not null default 0,
  left_at timestamptz not null default now(), arrive_at timestamptz not null,
  state text not null default 'sailing' check (state in ('sailing', 'raided', 'done')),
  raided_by uuid references public.captains (id) on delete set null, raided_at timestamptz, defended boolean not null default false, risk_done boolean not null default false,
  paid bigint, collected_at timestamptz);
create unique index voyages_one_per_ship on public.voyages (ship) where state <> 'done';
create index voyages_sailing on public.voyages (arrive_at) where state = 'sailing';
create index voyages_done on public.voyages (collected_at) where state = 'done';
alter table public.port enable row level security; alter table public.port_offers enable row level security; alter table public.port_credits enable row level security;
alter table public.cargo_ships enable row level security; alter table public.voyages enable row level security;

create or replace function public.bw_credit(u uuid, n bigint, w text) returns void language sql security definer set search_path = '' as $$
  insert into public.port_credits (captain, amount, why) values (u, greatest(n, 0), w)
  on conflict (captain) do update set amount = public.port_credits.amount + greatest(excluded.amount, 0), why = excluded.why $$;
create or replace function public.bw_today() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'America/New_York')::date $$;
create or replace function public.bw_port_sweep() returns void language plpgsql security definer set search_path = '' as $$
declare o record; begin
  for o in delete from public.port_offers where made_at < now() - interval '48 hours' returning buyer, amount loop
    perform public.bw_credit(o.buyer, o.amount, 'offer_expired'); end loop; end $$;
create or replace function public.bw_cargo(k text) returns int[] language sql immutable set search_path = '' as $$
  -- value, minutes at sea, price
  select case k when 'sloop' then array[1600, 20, 8000] when 'brig' then array[4200, 35, 22000] when 'heavy' then array[10000, 60, 55000] end $$;

-- Everything the port panel and the chart need
create or replace function public.port_info() returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); p public.port; mine boolean; sold int; begin
  perform public.bw_port_sweep(); select * into p from public.port where id = 0; mine := u is not null and p.owner = u;
  select count(*) into sold from public.voyages where state = 'done' and paid > 0 and (collected_at at time zone 'America/New_York')::date = public.bw_today();
  return jsonb_build_object('owner', (select name from public.captains where id = p.owner), 'mine', mine, 'name', p.name, 'rent', p.rent, 'since', p.since,
    'guards_until', p.guards_until, 'till', case when mine then p.till end, 'sold_today', sold, 'order_need', 8, 'order_paid', p.order_paid = public.bw_today(),
    'offers', case when mine then coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'buyer', c.name, 'amount', o.amount, 'made_at', o.made_at) order by o.amount desc)
      from public.port_offers o join public.captains c on c.id = o.buyer), '[]') end,
    'top_offer', (select max(amount) from public.port_offers),
    'my_offer', (select amount from public.port_offers where buyer = u),
    'credits', coalesce((select amount from public.port_credits where captain = u), 0),
    'ships', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'kind', s.kind, 'name', s.name,
      'voyage', (select jsonb_build_object('id', v.id, 'state', v.state, 'left_at', v.left_at, 'arrive_at', v.arrive_at, 'value', v.value, 'self', v.self, 'escort', v.escort, 'defended', v.defended, 'isle', v.isle)
        from public.voyages v where v.ship = s.id and v.state <> 'done')) order by s.id) from public.cargo_ships s where s.owner = u), '[]'),
    'sea', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'owner', c.name, 'kind', s.kind, 'name', s.name, 'isle', v.isle, 'left_at', v.left_at, 'arrive_at', v.arrive_at, 'escort', v.escort, 'mine', v.owner = u, 'value', v.value))
      from (select * from public.voyages where state = 'sailing' and arrive_at > now() and not self order by arrive_at limit 60) v join public.cargo_ships s on s.id = v.ship join public.captains c on c.id = v.owner), '[]'),
    'now', now()); end $$;

-- Buy the port when nobody owns it (the price came out of your purse)
create or replace function public.port_buy() returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); n bigint; begin
  update public.port set owner = u, since = now(), till = 0, guards_until = null where id = 0 and owner is null;
  if not found then raise exception 'Port Meridian already has an owner. You can make them an offer.'; end if;
  delete from public.port_offers where buyer = u returning amount into n; if n is not null then perform public.bw_credit(u, n, 'offer_withdrawn'); end if;
  return public.port_info(); end $$;

-- Make an offer to buy it from its owner; the gold is held until they answer
create or replace function public.port_offer(p_amount bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); p public.port; begin
  select * into p from public.port where id = 0;
  if p.owner is null then raise exception 'Nobody owns it. You can buy it outright.'; end if;
  if p.owner = u then raise exception 'It’s already yours'; end if;
  if p_amount < 100000 then raise exception 'The smallest offer is 100,000 gold'; end if;
  if exists (select 1 from public.port_offers where buyer = u) then raise exception 'You already have an offer in. Withdraw it first to make a new one.'; end if;
  insert into public.port_offers (buyer, amount) values (u, p_amount); return public.port_info(); end $$;

create or replace function public.port_offer_cancel() returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); n bigint; begin
  delete from public.port_offers where buyer = u returning amount into n; if n is not null then perform public.bw_credit(u, n, 'offer_withdrawn'); end if;
  return public.port_info(); end $$;

-- The owner accepts or declines an offer. Accepting hands over the port; the seller gets the offer and the till
create or replace function public.port_answer(p_id bigint, p_accept boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); p public.port; o public.port_offers; begin
  select * into p from public.port where id = 0 for update; if p.owner is distinct from u then raise exception 'Only the owner can answer offers'; end if;
  delete from public.port_offers where id = p_id returning * into o; if o.id is null then raise exception 'That offer has gone'; end if;
  if p_accept then
    perform public.bw_credit(u, o.amount + p.till, 'port_sold');
    update public.port set owner = o.buyer, since = now(), till = 0, guards_until = null where id = 0;
  else perform public.bw_credit(o.buyer, o.amount, 'offer_declined'); end if;
  return public.port_info(); end $$;

create or replace function public.port_set(p_name text, p_rent int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); begin
  if p_rent < 0 or p_rent > 3000 then raise exception 'Berth rent must be between 0 and 3,000 gold a run'; end if;
  if char_length(btrim(p_name)) not between 3 and 28 then raise exception 'The name needs 3 to 28 letters'; end if;
  update public.port set name = btrim(p_name), rent = p_rent where id = 0 and owner = u; if not found then raise exception 'Only the owner can change that'; end if;
  return public.port_info(); end $$;

-- Hire port guards (400 gold an hour, paid from the owner's purse), up to a week ahead
create or replace function public.port_guards(p_hours int) returns timestamptz language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); t timestamptz; begin
  if p_hours < 1 or p_hours > 168 then raise exception 'Between 1 and 168 hours'; end if;
  update public.port set guards_until = least(now() + interval '7 days', greatest(now(), coalesce(guards_until, now())) + make_interval(hours => p_hours))
    where id = 0 and owner = u returning guards_until into t;
  if t is null then raise exception 'Only the owner can hire guards'; end if; return t; end $$;

create or replace function public.port_collect() returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); n bigint; begin
  select till into n from public.port where id = 0 and owner = u for update;
  if n is null then raise exception 'Only the owner can empty the till'; end if; update public.port set till = 0 where id = 0; return n; end $$;

-- The Crown's daily order: eight cargoes sold through the port today
create or replace function public.port_order() returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); sold int; begin
  select count(*) into sold from public.voyages where state = 'done' and paid > 0 and (collected_at at time zone 'America/New_York')::date = public.bw_today();
  if sold < 8 then raise exception 'The Crown’s order needs 8 cargoes sold today. So far: %', sold; end if;
  update public.port set order_paid = public.bw_today() where id = 0 and owner = u and order_paid is distinct from public.bw_today();
  if not found then raise exception 'Only the owner can claim it, once a day'; end if; return 25000; end $$;

create or replace function public.port_credit_take() returns bigint language plpgsql security definer set search_path = '' as $$
declare n bigint; begin delete from public.port_credits where captain = public.bw_me() returning amount into n; return coalesce(n, 0); end $$;

-- Cargo ships (the price came out of your purse). Selling one back returns half its price
create or replace function public.cargo_buy(p_kind text, p_name text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); begin
  if public.bw_cargo(p_kind) is null then raise exception 'No such ship'; end if;
  if (select count(*) from public.cargo_ships where owner = u) >= 6 then raise exception 'You can keep at most 6 cargo ships'; end if;
  insert into public.cargo_ships (owner, kind, name) values (u, p_kind, left(coalesce(nullif(btrim(p_name), ''), 'Merchantman'), 24)); return public.port_info(); end $$;
create or replace function public.cargo_sell(p_ship bigint) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); k text; begin
  if exists (select 1 from public.voyages where ship = p_ship and state <> 'done') then raise exception 'Bring her home first: she’s on a run'; end if;
  delete from public.cargo_ships where id = p_ship and owner = u returning kind into k; if k is null then raise exception 'Not your ship'; end if;
  return (public.bw_cargo(k))[3] / 2; end $$;

-- Send a ship on a run from your island. p_self: you sail it yourself for double pay (it can be sold after two minutes).
-- p_escort: you paid for a navy escort, so pirates won't touch it while you're away
create or replace function public.voyage_start(p_ship bigint, p_isle int, p_self boolean, p_escort boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); s public.cargo_ships; c int[]; p public.port; v public.voyages; begin
  select * into s from public.cargo_ships where id = p_ship and owner = u; if s.id is null then raise exception 'Not your ship'; end if;
  if exists (select 1 from public.voyages where ship = p_ship and state <> 'done') then raise exception 'She’s already on a run'; end if;
  if p_self and exists (select 1 from public.voyages where owner = u and self and state <> 'done') then raise exception 'You can sail only one cargo yourself at a time'; end if;
  if p_self and (select count(*) from public.voyages where owner = u and self and left_at > now() - interval '1 day') >= 6 then raise exception 'You’ve sailed 6 cargoes yourself today. Send the rest on their own.'; end if;
  c := public.bw_cargo(s.kind); select * into p from public.port where id = 0 for update;
  insert into public.voyages (ship, owner, isle, self, escort, value, rent, arrive_at)
    values (p_ship, u, greatest(0, least(p_isle, 99)), p_self, p_escort and not p_self, c[1], case when p.owner is null then 0 else p.rent end,
      now() + case when p_self then interval '2 minutes' else make_interval(mins => c[2]) end) returning * into v;
  if p.owner is not null then update public.port set till = till + p.rent where id = 0; end if;
  return jsonb_build_object('id', v.id, 'rent', v.rent, 'value', v.value, 'arrive_at', v.arrive_at, 'now', now()); end $$;

-- A captain caught another captain's cargo ship at sea and took her cargo: half its value
create or replace function public.voyage_raid(p_id bigint) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); v public.voyages; begin
  if (select count(*) from public.voyages where raided_by = u and raided_at > now() - interval '1 hour') >= 4 then raise exception 'Your crew needs a rest from raiding: at most 4 cargoes an hour'; end if;
  select * into v from public.voyages where id = p_id for update;
  if v.id is null or v.state <> 'sailing' or v.arrive_at <= now() or v.self then raise exception 'She’s already in port'; end if;
  if v.owner = u then raise exception 'That’s your own ship'; end if;
  update public.voyages set state = 'raided', raided_by = u, raided_at = now() where id = p_id; return v.value / 2; end $$;

-- Pirates went for your cargo while you were watching: you beat them off, or you didn't
create or replace function public.voyage_defend(p_id bigint, p_won boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.voyages set risk_done = true, defended = p_won, state = case when p_won then state else 'raided' end
    where id = p_id and owner = public.bw_me() and state = 'sailing' and not risk_done; end $$;

-- Sell a cargo that has reached port. Unguarded runs nobody watched may have been hit by pirates on the way
create or replace function public.voyage_collect(p_id bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); v public.voyages; p public.port; gross bigint; duty bigint := 0; hit boolean := false; begin
  select * into v from public.voyages where id = p_id and owner = u and state <> 'done' for update; if v.id is null then raise exception 'No such run'; end if;
  if v.state = 'sailing' and v.arrive_at > now() then raise exception 'She hasn’t reached port yet'; end if;
  select * into p from public.port where id = 0 for update;
  if v.state = 'sailing' and not v.risk_done and not v.self and not v.escort then
    hit := random() < case when p.guards_until > v.left_at then .05 else .12 end; end if;
  if v.state = 'raided' or hit then
    gross := case when v.raided_by is null then v.value * 2 / 5 else 0 end; -- pirates leave some behind, captains don't
    update public.voyages set state = 'done', paid = 0, collected_at = now() where id = p_id;
    return jsonb_build_object('raided', true, 'by', (select name from public.captains where id = v.raided_by), 'paid', gross, 'duty', 0); end if;
  gross := v.value * (case when v.self then 2 else 1 end) * (case when v.defended then 11 else 10 end) / 10;
  if p.owner is not null then duty := gross / 10; update public.port set till = till + duty where id = 0; end if;
  update public.voyages set state = 'done', paid = gross - duty, collected_at = now() where id = p_id;
  return jsonb_build_object('raided', false, 'paid', gross - duty, 'duty', duty); end $$;

revoke execute on function public.bw_credit(uuid, bigint, text), public.bw_today(), public.bw_port_sweep(), public.bw_cargo(text), public.port_info(), public.port_buy(),
  public.port_offer(bigint), public.port_offer_cancel(), public.port_answer(bigint, boolean), public.port_set(text, int), public.port_guards(int), public.port_collect(),
  public.port_order(), public.port_credit_take(), public.cargo_buy(text, text), public.cargo_sell(bigint), public.voyage_start(bigint, int, boolean, boolean),
  public.voyage_raid(bigint), public.voyage_defend(bigint, boolean), public.voyage_collect(bigint) from public, anon, authenticated;
grant execute on function public.port_info() to anon, authenticated;
grant execute on function public.port_buy(), public.port_offer(bigint), public.port_offer_cancel(), public.port_answer(bigint, boolean), public.port_set(text, int),
  public.port_guards(int), public.port_collect(), public.port_order(), public.port_credit_take(), public.cargo_buy(text, text), public.cargo_sell(bigint),
  public.voyage_start(bigint, int, boolean, boolean), public.voyage_raid(bigint), public.voyage_defend(bigint, boolean), public.voyage_collect(bigint) to authenticated;
