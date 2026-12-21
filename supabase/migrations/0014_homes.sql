-- Homes: eight Crown estates beside the castle at Port Sovereign (plots 0 to 7, Lords only, 15,000 gold a day in land tax)
-- and eight pirate hideouts on stilts in the Rookery lagoon (plots 8 to 15, Pirate Lords only, no tax but raided).
-- One home per captain. Gold kept in a home's vault or stash is held here, out of reach of the navy, the bank and thieves.
create table public.homes (
  plot int primary key check (plot between 0 and 15),
  owner uuid unique references public.captains (id) on delete set null,
  bought_at timestamptz, paid_through timestamptz, guards_until timestamptz, last_raid timestamptz,
  vault bigint not null default 0 check (vault >= 0),
  deco text not null default '' check (length(deco) <= 6000 and deco ~ '^[0-9,;-]*$'));
insert into public.homes (plot) select g from generate_series(0, 15) g;
create table public.home_refunds (captain uuid primary key references public.captains (id) on delete cascade, amount bigint not null default 0);
alter table public.homes enable row level security; alter table public.home_refunds enable row level security;

-- Estates three days or more behind on tax go back to the Crown; the owner gets a third of the price and their vault back next time they sign in
create or replace function public.bw_home_sweep() returns void language plpgsql security definer set search_path = '' as $$
declare h public.homes; begin
  for h in select * from public.homes where plot < 8 and owner is not null and paid_through < now() - interval '3 days' for update loop
    insert into public.home_refunds (captain, amount) values (h.owner, 250000 + h.vault) on conflict (captain) do update set amount = public.home_refunds.amount + excluded.amount;
    update public.homes set owner = null, bought_at = null, paid_through = null, guards_until = null, last_raid = null, vault = 0, deco = '' where plot = h.plot; end loop; end $$;

create or replace function public.homes_list() returns jsonb language plpgsql security definer set search_path = '' as $$
begin perform public.bw_home_sweep();
  return coalesce((select jsonb_agg(jsonb_build_object('plot', h.plot, 'owner', c.name, 'deco', h.deco) order by h.plot) from public.homes h left join public.captains c on c.id = h.owner), '[]'); end $$;

-- Your own home: also settles any raids on a hideout while you were away, and pays out any refund
create or replace function public.my_home() returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); h public.homes; refund bigint := 0; lost bigint := 0; raids int := 0; d int; begin
  perform public.bw_home_sweep();
  delete from public.home_refunds where captain = u returning amount into refund;
  select * into h from public.homes where owner = u for update;
  if h.plot >= 8 and h.last_raid < now() - interval '1 day' then
    for d in 1 .. least(14, floor(extract(epoch from now() - h.last_raid) / 86400)::int) loop
      if random() < (case when h.guards_until > h.last_raid + (d || ' days')::interval then .25 else .5 end) then raids := raids + 1; lost := lost + (h.vault - lost) / 10; end if; end loop;
    update public.homes set vault = vault - lost, last_raid = now() where plot = h.plot returning * into h; end if;
  return jsonb_build_object('plot', h.plot, 'vault', coalesce(h.vault, 0), 'paid_through', h.paid_through, 'guards_until', h.guards_until, 'last_raid', h.last_raid, 'deco', coalesce(h.deco, ''), 'refund', coalesce(refund, 0), 'raids', raids, 'raid_lost', lost, 'now', now()); end $$;

create or replace function public.buy_home(p_plot int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); s public.standing; begin
  perform public.bw_home_sweep();
  if exists (select 1 from public.homes where owner = u) then raise exception 'You already have a home. A captain can only keep one.'; end if;
  select * into s from public.standing where captain = u;
  if p_plot between 0 and 7 and coalesce(s.crown_rank, '') <> 'lord' then raise exception 'Only Lords of Valemont may buy an estate beside the castle'; end if;
  if p_plot between 8 and 15 and coalesce(s.breth_rank, '') <> 'pirate_lord' then raise exception 'Only Pirate Lords may claim a hideout in the Rookery'; end if;
  update public.homes set owner = u, bought_at = now(), paid_through = case when p_plot < 8 then now() + interval '1 day' end, last_raid = now(), vault = 0, deco = '' where plot = p_plot and owner is null;
  if not found then raise exception 'That home is already taken'; end if;
  return public.my_home(); end $$;

-- Pay land tax for whole days owed: from the vault first, then up to p_purse from the purse (the game takes that from your gold)
create or replace function public.home_settle(p_purse bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); h public.homes; due int; days int; from_v bigint; from_p bigint; begin
  select * into h from public.homes where owner = u and plot < 8 for update; if h.plot is null then raise exception 'You have no estate'; end if;
  due := greatest(0, ceil(extract(epoch from now() - h.paid_through) / 86400)::int);
  if due = 0 then return jsonb_build_object('days', 0, 'from_vault', 0, 'from_purse', 0, 'behind', 0, 'paid_through', h.paid_through); end if;
  days := least(due, (h.vault + greatest(0, coalesce(p_purse, 0))) / 15000)::int;
  from_v := least(h.vault, days * 15000::bigint); from_p := days * 15000::bigint - from_v;
  update public.homes set vault = vault - from_v, paid_through = paid_through + (days || ' days')::interval where plot = h.plot returning * into h;
  return jsonb_build_object('days', days, 'from_vault', from_v, 'from_purse', from_p, 'behind', due - days, 'paid_through', h.paid_through); end $$;

-- Put gold in (positive) or take it out (negative)
create or replace function public.home_vault(p_delta bigint) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); v bigint; begin
  if p_delta is null or p_delta = 0 or abs(p_delta) > 5000000 then raise exception 'Choose an amount'; end if;
  update public.homes set vault = vault + p_delta where owner = u and vault + p_delta >= 0 and vault + p_delta <= 50000000 returning vault into v;
  if v is null then raise exception 'The vault can’t do that'; end if; return v; end $$;

create or replace function public.home_guards(p_days int) returns timestamptz language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); t timestamptz; begin
  if p_days is null or p_days < 1 or p_days > 14 then raise exception 'Hire guards for 1 to 14 days'; end if;
  update public.homes set guards_until = greatest(now(), coalesce(guards_until, now())) + (p_days || ' days')::interval where owner = u and plot >= 8 returning guards_until into t;
  if t is null then raise exception 'You have no hideout'; end if; return t; end $$;

-- A raid you were there for: win and you keep it all, lose and the raiders take a tenth of the stash
create or replace function public.home_raid(p_won boolean) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); h public.homes; lost bigint := 0; begin
  select * into h from public.homes where owner = u and plot >= 8 for update; if h.plot is null then raise exception 'You have no hideout'; end if;
  if h.last_raid > now() - interval '20 hours' then raise exception 'No raid is due'; end if;
  if not p_won then lost := h.vault / 10; end if; update public.homes set vault = vault - lost, last_raid = now() where plot = h.plot; return lost; end $$;

create or replace function public.home_deco(p_deco text) returns void language plpgsql security definer set search_path = '' as $$
begin update public.homes set deco = coalesce(p_deco, '') where owner = public.bw_me(); end $$;

create or replace function public.leave_home() returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); v bigint; begin
  select vault into v from public.homes where owner = u for update; if v is null then raise exception 'You have no home'; end if;
  update public.homes set owner = null, bought_at = null, paid_through = null, guards_until = null, last_raid = null, vault = 0, deco = '' where owner = u;
  return v; end $$; -- the vault comes back to you

revoke execute on function public.bw_home_sweep(), public.homes_list(), public.my_home(), public.buy_home(int), public.home_settle(bigint), public.home_vault(bigint), public.home_guards(int), public.home_raid(boolean), public.home_deco(text), public.leave_home() from public, anon, authenticated;
grant execute on function public.homes_list() to anon, authenticated;
grant execute on function public.my_home(), public.buy_home(int), public.home_settle(bigint), public.home_vault(bigint), public.home_guards(int), public.home_raid(boolean), public.home_deco(text), public.leave_home() to authenticated;
