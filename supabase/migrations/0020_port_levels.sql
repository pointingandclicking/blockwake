-- Port Meridian upgrades. The owner can raise the port to level 2 (400,000 gold) and level 3 (900,000 gold), paid from
-- their purse. Level 2: 12% duty, 40,000 Crown order, a fifth berth. Level 3: 15% duty, 60,000 order, and permanent port
-- guards (pirates hit 3% of unescorted runs instead of 12%). The level stays with the port when it is sold.
alter table public.port add column level int not null default 1 check (level between 1 and 3);
create or replace function public.port_info() returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); p public.port; mine boolean; sold int; begin
  perform public.bw_port_sweep(); select * into p from public.port where id = 0; mine := u is not null and p.owner = u;
  select count(*) into sold from public.voyages where state = 'done' and paid > 0 and (collected_at at time zone 'America/New_York')::date = public.bw_today();
  return jsonb_build_object('owner', (select name from public.captains where id = p.owner), 'mine', mine, 'name', p.name, 'rent', p.rent, 'level', p.level, 'since', p.since,
    'guards_until', p.guards_until, 'till', case when mine then p.till end, 'sold_today', sold, 'order_need', 8, 'order_paid', p.order_paid = public.bw_today(),
    'offers', coalesce((select jsonb_agg(jsonb_build_object('id', case when mine then o.id end, 'buyer', c.name, 'amount', o.amount, 'made_at', o.made_at, 'me', o.buyer = u) order by o.amount desc)
      from public.port_offers o join public.captains c on c.id = o.buyer), '[]'),
    'top_offer', (select max(amount) from public.port_offers),
    'my_offer', (select amount from public.port_offers where buyer = u),
    'credits', coalesce((select amount from public.port_credits where captain = u), 0),
    'ships', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'kind', s.kind, 'name', s.name,
      'voyage', (select jsonb_build_object('id', v.id, 'state', v.state, 'left_at', v.left_at, 'arrive_at', v.arrive_at, 'value', v.value, 'self', v.self, 'escort', v.escort, 'defended', v.defended, 'isle', v.isle)
        from public.voyages v where v.ship = s.id and v.state <> 'done')) order by s.id) from public.cargo_ships s where s.owner = u), '[]'),
    'sea', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'owner', c.name, 'kind', s.kind, 'name', s.name, 'isle', v.isle, 'left_at', v.left_at, 'arrive_at', v.arrive_at, 'escort', v.escort, 'mine', v.owner = u, 'value', v.value))
      from (select * from public.voyages where state = 'sailing' and arrive_at > now() and not self order by arrive_at limit 60) v join public.cargo_ships s on s.id = v.ship join public.captains c on c.id = v.owner), '[]'),
    'now', now()); end $$;
create or replace function public.port_order() returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); sold int; p_lv int; begin
  select level into p_lv from public.port where id = 0;
  select count(*) into sold from public.voyages where state = 'done' and paid > 0 and (collected_at at time zone 'America/New_York')::date = public.bw_today();
  if sold < 8 then raise exception 'The Crown’s order needs 8 cargoes sold today. So far: %', sold; end if;
  update public.port set order_paid = public.bw_today() where id = 0 and owner = u and order_paid is distinct from public.bw_today();
  if not found then raise exception 'Only the owner can claim it, once a day'; end if; return case p_lv when 3 then 60000 when 2 then 40000 else 25000 end; end $$;
create or replace function public.voyage_collect(p_id bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); v public.voyages; p public.port; gross bigint; duty bigint := 0; hit boolean := false; begin
  select * into v from public.voyages where id = p_id and owner = u and state <> 'done' for update; if v.id is null then raise exception 'No such run'; end if;
  if v.state = 'sailing' and v.arrive_at > now() then raise exception 'She hasn’t reached port yet'; end if;
  select * into p from public.port where id = 0 for update;
  if v.state = 'sailing' and not v.risk_done and not v.self and not v.escort then
    hit := random() < case when p.level >= 3 or p.guards_until > v.left_at then (case when p.level >= 3 then .03 else .05 end) else .12 end; end if;
  if v.state = 'raided' or hit then
    gross := case when v.raided_by is null then v.value * 2 / 5 else 0 end; -- pirates leave some behind, captains don't
    update public.voyages set state = 'done', paid = 0, collected_at = now() where id = p_id;
    return jsonb_build_object('raided', true, 'by', (select name from public.captains where id = v.raided_by), 'paid', gross, 'duty', 0); end if;
  gross := v.value * (case when v.self then 2 else 1 end) * (case when v.defended then 11 else 10 end) / 10;
  if p.owner is not null then duty := gross * (case p.level when 3 then 15 when 2 then 12 else 10 end) / 100; update public.port set till = till + duty where id = 0; end if;
  update public.voyages set state = 'done', paid = gross - duty, collected_at = now() where id = p_id;
  return jsonb_build_object('raided', false, 'paid', gross - duty, 'duty', duty); end $$;
create or replace function public.port_upgrade() returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); n int; begin
  update public.port set level = level + 1 where id = 0 and owner = u and level < 3 returning level into n;
  if n is null then raise exception 'Only the owner can upgrade the port, up to level 3'; end if; return public.port_info(); end $$;
revoke execute on function public.port_upgrade() from public, anon, authenticated;
grant execute on function public.port_upgrade() to authenticated;
