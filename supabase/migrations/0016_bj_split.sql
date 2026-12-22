-- Blackjack: splitting, like at a real table.
-- When your first two cards are the same value you can split them into two hands, putting up a second bet equal to the
-- first. Each hand gets a second card and is played in turn (hit, stand or double). Split aces get one card each and
-- stand. A 21 after a split is not a blackjack. One split per hand.
-- The vault sets aside two more bets when you split, so even two doubled winning hands can always be paid.

alter table public.hands add column mine2 int[], add column stake2 bigint not null default 0, add column act int not null default 1;

create or replace function public.bw_used(h public.hands) returns int[] language sql immutable set search_path = '' as $$
  select h.mine || coalesce(h.mine2, '{}') || h.dealer $$;
create or replace function public.bw_value(c int) returns int language sql immutable set search_path = '' as $$ select least(c % 13 + 1, 10) $$;

create or replace function public.bw_settle(h public.hands) returns jsonb language plpgsql security definer set search_path = '' as $$
declare sp boolean := h.mine2 is not null; m int := public.bw_total(h.mine); m2 int := case when sp then public.bw_total(h.mine2) end;
  natural_ boolean := not sp and m = 21 and cardinality(h.mine) = 2; d int; dn boolean; r text; r2 text; p1 bigint := 0; p2 bigint := 0; bal bigint; v bigint; begin
  if (m <= 21 and not natural_) or (sp and m2 <= 21) then while public.bw_total(h.dealer) < 17 loop h.dealer := h.dealer || public.bw_draw(public.bw_used(h)); end loop; end if;
  d := public.bw_total(h.dealer); dn := d = 21 and cardinality(h.dealer) = 2;
  r := case when m > 21 then 'bust' when natural_ and not dn then 'blackjack' when dn and not natural_ then 'lose' when d > 21 or m > d then 'win' when m = d then 'push' else 'lose' end;
  p1 := case r when 'blackjack' then floor(h.stake * 2.5) when 'win' then h.stake * 2 when 'push' then h.stake else 0 end;
  if sp then r2 := case when m2 > 21 then 'bust' when dn then 'lose' when d > 21 or m2 > d then 'win' when m2 = d then 'push' else 'lose' end;
    p2 := case r2 when 'win' then h.stake2 * 2 when 'push' then h.stake2 else 0 end; end if;
  delete from public.hands where captain = h.captain; update public.chips set balance = balance + p1 + p2 where captain = h.captain returning balance into bal;
  update public.casinos set vault = vault + h.reserve + h.stake + h.stake2 - p1 - p2, plays = plays + 1, taken = taken + h.stake + h.stake2 - p1 - p2, last_play = now() where id = h.casino returning vault into v;
  return jsonb_build_object('done', true, 'result', r, 'result2', r2, 'pays', p1 + p2, 'pays1', p1, 'pays2', p2, 'stake', h.stake + h.stake2, 'stake1', h.stake, 'stake2', h.stake2,
    'mine', to_jsonb(h.mine), 'mine2', to_jsonb(h.mine2), 'dealer', to_jsonb(h.dealer), 'total', m, 'total2', m2, 'dealerTotal', d, 'chips', bal,
    'limits', public.bw_limits(v, (select caps from public.casinos where id = h.casino))); end $$;

create or replace function public.bj_view(h public.hands) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('done', false, 'bet', h.bet, 'stake', h.stake, 'stake2', h.stake2, 'act', h.act, 'mine', to_jsonb(h.mine), 'mine2', to_jsonb(h.mine2), 'dealer', to_jsonb(h.dealer[1:1]),
    'total', public.bw_total(h.mine), 'total2', case when h.mine2 is not null then public.bw_total(h.mine2) end, 'chips', (select balance from public.chips where captain = h.captain)) $$;

create or replace function public.bw_expire(p_casino uuid) returns void language plpgsql security definer set search_path = '' as $$
declare h public.hands; begin for h in delete from public.hands where casino = p_casino and dealt_at < now() - interval '30 minutes' returning * loop
  update public.casinos set vault = vault + h.reserve + h.stake + h.stake2, taken = taken + h.stake + h.stake2, plays = plays + 1 where id = h.casino; end loop; end $$;

-- Move on from the hand being played: to the second hand after a split, or to the dealer
create or replace function public.bw_next(h public.hands) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if h.mine2 is not null and h.act = 1 then h.act := 2; if public.bw_total(h.mine2) >= 21 then return public.bw_settle(h); end if;
    update public.hands set mine = h.mine, mine2 = h.mine2, stake = h.stake, stake2 = h.stake2, reserve = h.reserve, act = h.act where captain = h.captain; return public.bj_view(h); end if;
  return public.bw_settle(h); end $$;

create or replace function public.bj_act(p_action text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); h public.hands; k uuid; bal bigint; two boolean; begin
  select casino into k from public.hands where captain = u; if k is null then raise exception 'You don''t have a hand. Deal a new one.'; end if;
  perform 1 from public.casinos where id = k for update; select * into h from public.hands where captain = u for update; if h.captain is null then raise exception 'You don''t have a hand. Deal a new one.'; end if;
  two := h.mine2 is not null and h.act = 2;
  if p_action = 'hit' then
    if two then h.mine2 := h.mine2 || public.bw_draw(public.bw_used(h)); else h.mine := h.mine || public.bw_draw(public.bw_used(h)); end if;
    update public.hands set mine = h.mine, mine2 = h.mine2 where captain = u;
    if public.bw_total(case when two then h.mine2 else h.mine end) >= 21 then return public.bw_next(h); end if; return public.bj_view(h);
  elsif p_action = 'stand' then return public.bw_next(h);
  elsif p_action = 'double' then
    if cardinality(case when two then h.mine2 else h.mine end) <> 2 then raise exception 'You can only double on your first two cards'; end if;
    update public.chips set balance = balance - h.bet where captain = u and balance >= h.bet returning balance into bal; if bal is null then raise exception 'Not enough chips to double'; end if;
    if two then h.stake2 := h.stake2 + h.bet; h.mine2 := h.mine2 || public.bw_draw(public.bw_used(h)); else h.stake := h.stake + h.bet; h.mine := h.mine || public.bw_draw(public.bw_used(h)); end if;
    return public.bw_next(h);
  elsif p_action = 'split' then
    if h.mine2 is not null then raise exception 'You can only split once'; end if;
    if cardinality(h.mine) <> 2 or public.bw_value(h.mine[1]) <> public.bw_value(h.mine[2]) then raise exception 'You can only split two cards of the same value'; end if;
    update public.casinos set vault = vault - h.bet * 2 where id = h.casino and vault >= h.bet * 2; if not found then raise exception 'This house can''t cover a split right now'; end if;
    update public.chips set balance = balance - h.bet where captain = u and balance >= h.bet returning balance into bal;
    if bal is null then update public.casinos set vault = vault + h.bet * 2 where id = h.casino; raise exception 'Not enough chips to split'; end if;
    h.mine2 := array[h.mine[2]]; h.mine := array[h.mine[1]]; h.mine := h.mine || public.bw_draw(public.bw_used(h)); h.mine2 := h.mine2 || public.bw_draw(public.bw_used(h));
    h.stake2 := h.bet; h.reserve := h.reserve + h.bet * 2; h.act := 1;
    if h.mine[1] % 13 = 0 then return public.bw_settle(h); end if;
    update public.hands set mine = h.mine, mine2 = h.mine2, stake2 = h.stake2, reserve = h.reserve, act = 1 where captain = u;
    if public.bw_total(h.mine) = 21 then return public.bw_next(h); end if; return public.bj_view(h);
  else raise exception 'Hit, stand, double or split'; end if; end $$;

revoke execute on function public.bw_used(public.hands), public.bw_value(int), public.bw_next(public.hands), public.bw_settle(public.hands), public.bj_view(public.hands), public.bw_expire(uuid) from public, anon, authenticated;
