-- Casino owners can set their own smallest and biggest bet at each table. They can only go lower than what the vault covers, never higher.
alter table public.casinos add column if not exists caps jsonb not null default '{}';

-- The biggest bet a table takes: the vault's limit, lowered by the owner's own cap if they set one
create or replace function public.bw_cap(p_caps jsonb, p_game text, p_base bigint) returns bigint language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p_caps -> p_game) = 'array' then least(p_base, (p_caps -> p_game ->> 1)::bigint) else p_base end $$;
create or replace function public.bw_min(p_caps jsonb, p_game text) returns bigint language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p_caps -> p_game) = 'array' then greatest(5, (p_caps -> p_game ->> 0)::bigint) else 5 end $$;

create or replace function public.bw_limits(p_vault bigint, p_caps jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('dice', public.bw_cap(p_caps, 'dice', public.bw_limit(p_vault, 2.3)), 'seven', public.bw_cap(p_caps, 'dice', public.bw_limit(p_vault, 5.7)), 'wheel', public.bw_cap(p_caps, 'wheel', public.bw_limit(p_vault, 2)), 'gold', public.bw_cap(p_caps, 'wheel', public.bw_limit(p_vault, 35)), 'slots', public.bw_cap(p_caps, 'slots', public.bw_limit(p_vault, 40)), 'cards', public.bw_cap(p_caps, 'cards', public.bw_limit(p_vault, 3)), 'vault', p_vault,
    'min', jsonb_build_object('dice', public.bw_min(p_caps, 'dice'), 'wheel', public.bw_min(p_caps, 'wheel'), 'slots', public.bw_min(p_caps, 'slots'), 'cards', public.bw_min(p_caps, 'cards')), 'caps', p_caps) $$;

-- Owner sets the limits: {"dice":[min,max], "wheel":[min,max], "cards":[min,max], "slots":[min,max]}; a table left out goes back to the vault's limit
create or replace function public.set_table_limits(p_caps jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); out_ jsonb := '{}'; k text; lo bigint; hi bigint; begin
  if not exists (select 1 from public.casinos where owner = u) then raise exception 'You don''t have a casino yet'; end if;
  if p_caps is null or jsonb_typeof(p_caps) <> 'object' then raise exception 'Choose the table limits'; end if;
  foreach k in array array['dice', 'wheel', 'cards', 'slots'] loop
    if jsonb_typeof(p_caps -> k) = 'array' and jsonb_array_length(p_caps -> k) = 2 and jsonb_typeof(p_caps -> k -> 0) = 'number' and jsonb_typeof(p_caps -> k -> 1) = 'number' then
      lo := floor((p_caps -> k ->> 0)::numeric); hi := floor((p_caps -> k ->> 1)::numeric);
      lo := least(5000, greatest(5, lo)); hi := least(5000, greatest(lo, hi));
      out_ := out_ || jsonb_build_object(k, jsonb_build_array(lo, hi)); end if; end loop;
  update public.casinos set caps = out_ where owner = u; return public.my_casino(); end $$;

create or replace function public.my_casino() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := public.bw_me(); begin
  return (select jsonb_build_object('name', c.name, 'vault', c.vault, 'open', c.is_open, 'plays', c.plays, 'taken', c.taken, 'limits', public.bw_limits(c.vault, c.caps),
    'haul', (select h.amount from public.hauls h where h.owner = u),
    'news', coalesce((select jsonb_agg(body) from (select body from public.news where captain = u order by id desc limit 6) n), '[]')) from public.casinos c where c.owner = u); end $$;

create or replace function public.list_casinos() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := public.bw_me(); begin
  return coalesce((select jsonb_agg(t) from (select c.id, c.name, p.name as captain, c.isle, c.built, c.plays, public.bw_limits(c.vault, c.caps) as limits
    from public.casinos c join public.captains p on p.id = c.owner where c.is_open and c.owner <> u and c.vault >= 50 order by c.last_play desc nulls last, c.vault desc limit 30) t), '[]'); end $$;

create or replace function public.play(p_casino uuid, p_game text, p_bet bigint, p_pick text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); c public.casinos; bal bigint; mult numeric; won boolean := false; pays bigint := 0; r int[]; col text; begin
  select * into c from public.casinos where id = p_casino for update; if c.id is null or not c.is_open then raise exception 'That casino is closed'; end if;
  if c.owner = u then raise exception 'You can''t play at your own tables'; end if;
  mult := case when p_game = 'dice' and p_pick in ('under', 'over') then 2.3 when p_game = 'dice' and p_pick = 'seven' then 5.7 when p_game = 'wheel' and p_pick in ('red', 'black') then 2 when p_game = 'wheel' and p_pick = 'gold' then 35 when p_game = 'slots' then 40 end;
  if mult is null then raise exception 'Pick something to bet on'; end if;
  if p_bet is null or p_bet < public.bw_min(c.caps, p_game) then raise exception 'The smallest bet at this table is %', public.bw_min(c.caps, p_game); end if;
  if p_bet > public.bw_limit(c.vault, mult) then raise exception 'The most this house can cover on that bet is %', public.bw_limit(c.vault, mult); end if;
  if p_bet > public.bw_cap(c.caps, p_game, p_bet) then raise exception 'The most this table takes on that bet is %', public.bw_cap(c.caps, p_game, p_bet); end if;
  update public.chips set balance = balance - p_bet where captain = u and balance >= p_bet returning balance into bal; if bal is null then raise exception 'Not enough chips'; end if;
  if p_game = 'dice' then r := array[1 + public.bw_rand(6), 1 + public.bw_rand(6)]; won := case p_pick when 'under' then r[1] + r[2] < 7 when 'over' then r[1] + r[2] > 7 else r[1] + r[2] = 7 end;
  elsif p_game = 'wheel' then r := array[public.bw_rand(37)]; col := case when r[1] = 0 then 'gold' when r[1] % 2 = 1 then 'red' else 'black' end; won := col = p_pick;
  else r := array[public.bw_rand(6), public.bw_rand(6), public.bw_rand(6)];
    if r[1] = r[2] and r[2] = r[3] then mult := case when r[1] = 0 then 40 else 15 end; won := true; elsif r[1] = r[2] or r[2] = r[3] or r[1] = r[3] then mult := 1; won := true; end if; end if;
  if won then pays := floor(p_bet * mult); end if;
  update public.chips set balance = balance + pays where captain = u returning balance into bal;
  update public.casinos set vault = vault + p_bet - pays, plays = plays + 1, taken = taken + p_bet - pays, last_play = now() where id = c.id returning * into c;
  return jsonb_build_object('roll', to_jsonb(r), 'won', won, 'pays', pays, 'chips', bal, 'limits', public.bw_limits(c.vault, c.caps)); end $$;

create or replace function public.bj_deal(p_casino uuid, p_bet bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); c public.casinos; h public.hands; a int; b int; x int; y int; bal bigint; begin
  select * into c from public.casinos where id = p_casino for update; if c.id is null or not c.is_open then raise exception 'That casino is closed'; end if;
  if c.owner = u then raise exception 'You can''t play at your own tables'; end if;
  perform public.bw_expire(c.id); select * into c from public.casinos where id = p_casino;
  if exists (select 1 from public.hands where captain = u) then raise exception 'Finish the hand you''re in first'; end if;
  if p_bet is null or p_bet < public.bw_min(c.caps, 'cards') then raise exception 'The smallest bet at this table is %', public.bw_min(c.caps, 'cards'); end if;
  if p_bet > public.bw_limit(c.vault, 3) then raise exception 'The most this house can cover on that bet is %', public.bw_limit(c.vault, 3); end if;
  if p_bet > public.bw_cap(c.caps, 'cards', p_bet) then raise exception 'The most this table takes is %', public.bw_cap(c.caps, 'cards', p_bet); end if;
  update public.chips set balance = balance - p_bet where captain = u and balance >= p_bet returning balance into bal; if bal is null then raise exception 'Not enough chips'; end if;
  a := public.bw_draw('{}'); x := public.bw_draw(array[a]); b := public.bw_draw(array[a, x]); y := public.bw_draw(array[a, x, b]);
  update public.casinos set vault = vault - p_bet * 2 where id = c.id;
  insert into public.hands (captain, casino, bet, stake, reserve, mine, dealer) values (u, c.id, p_bet, p_bet, p_bet * 2, array[a, b], array[x, y]) returning * into h;
  if public.bw_total(h.mine) = 21 then return public.bw_settle(h); end if; return public.bj_view(h); end $$;

revoke execute on function public.bw_cap(jsonb, text, bigint), public.bw_min(jsonb, text), public.bw_limits(bigint, jsonb), public.set_table_limits(jsonb) from public, anon, authenticated;
grant execute on function public.set_table_limits(jsonb) to authenticated;
