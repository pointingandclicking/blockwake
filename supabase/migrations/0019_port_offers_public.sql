-- Port Meridian: every captain can see who has made offers to buy the port and for how much. Only the owner gets the
-- offer ids needed to accept or decline. This replaces port_info from 0018; nothing else changes.
create or replace function public.port_info() returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); p public.port; mine boolean; sold int; begin
  perform public.bw_port_sweep(); select * into p from public.port where id = 0; mine := u is not null and p.owner = u;
  select count(*) into sold from public.voyages where state = 'done' and paid > 0 and (collected_at at time zone 'America/New_York')::date = public.bw_today();
  return jsonb_build_object('owner', (select name from public.captains where id = p.owner), 'mine', mine, 'name', p.name, 'rent', p.rent, 'since', p.since,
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
