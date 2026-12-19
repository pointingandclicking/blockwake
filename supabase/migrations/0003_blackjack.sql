-- Blackjack, dealt by the server. The house stands on 17, blackjack pays 3 to 2, double on your first two cards.
-- When a hand starts, the most it could win is set aside from the vault, so every hand can always be paid.
create table public.hands (
  captain uuid primary key references public.captains (id) on delete cascade,
  casino uuid not null references public.casinos (id) on delete cascade,
  bet bigint not null check (bet > 0),
  stake bigint not null,
  reserve bigint not null,
  mine int[] not null, dealer int[] not null,
  dealt_at timestamptz not null default now()
);
create index hands_casino on public.hands (casino);
alter table public.hands enable row level security;
revoke all on public.hands from anon, authenticated;

-- cards are 0 to 51: rank is card % 13 (0 is the ace), suit is card / 13
create function public.bw_draw(p_used int[]) returns int language plpgsql volatile set search_path = '' as $$
declare c int; begin loop c := public.bw_rand(52); exit when not c = any (p_used); end loop; return c; end $$;
create function public.bw_total(p_cards int[]) returns int language sql immutable set search_path = '' as $$
  select (case when bool_or(c % 13 = 0) and sum(least(c % 13 + 1, 10)) <= 11 then sum(least(c % 13 + 1, 10)) + 10 else sum(least(c % 13 + 1, 10)) end)::int from unnest(p_cards) c $$;

-- Plays out the dealer, pays up and clears the hand
create function public.bw_settle(h public.hands) returns jsonb language plpgsql security definer set search_path = '' as $$
declare m int := public.bw_total(h.mine); d int; natural_ boolean := m = 21 and cardinality(h.mine) = 2; pays bigint; r text; bal bigint; v bigint; begin
  if m <= 21 and not natural_ then while public.bw_total(h.dealer) < 17 loop h.dealer := h.dealer || public.bw_draw(h.mine || h.dealer); end loop; end if; d := public.bw_total(h.dealer);
  if m > 21 then r := 'bust'; pays := 0; elsif natural_ and not (d = 21 and cardinality(h.dealer) = 2) then r := 'blackjack'; pays := floor(h.stake * 2.5); elsif d = 21 and cardinality(h.dealer) = 2 and not natural_ then r := 'lose'; pays := 0;
  elsif d > 21 or m > d then r := 'win'; pays := h.stake * 2; elsif m = d then r := 'push'; pays := h.stake; else r := 'lose'; pays := 0; end if;
  delete from public.hands where captain = h.captain; update public.chips set balance = balance + pays where captain = h.captain returning balance into bal;
  update public.casinos set vault = vault + h.reserve + h.stake - pays, plays = plays + 1, taken = taken + h.stake - pays, last_play = now() where id = h.casino returning vault into v;
  return jsonb_build_object('done', true, 'result', r, 'pays', pays, 'stake', h.stake, 'mine', to_jsonb(h.mine), 'dealer', to_jsonb(h.dealer), 'total', m, 'dealerTotal', d, 'chips', bal, 'limits', public.bw_limits(v)); end $$;

create or replace function public.bw_limits(p_vault bigint) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('dice', public.bw_limit(p_vault, 2.3), 'seven', public.bw_limit(p_vault, 5.7), 'wheel', public.bw_limit(p_vault, 2), 'gold', public.bw_limit(p_vault, 35), 'slots', public.bw_limit(p_vault, 40), 'cards', public.bw_limit(p_vault, 3)) $$;

create function public.bj_view(h public.hands) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('done', false, 'bet', h.bet, 'stake', h.stake, 'mine', to_jsonb(h.mine), 'dealer', to_jsonb(h.dealer[1:1]), 'total', public.bw_total(h.mine), 'chips', (select balance from public.chips where captain = h.captain)) $$;

-- Hands left for half an hour are forfeit, so nobody can lock up a vault
create function public.bw_expire(p_casino uuid) returns void language plpgsql security definer set search_path = '' as $$
declare h public.hands; begin for h in delete from public.hands where casino = p_casino and dealt_at < now() - interval '30 minutes' returning * loop update public.casinos set vault = vault + h.reserve + h.stake, taken = taken + h.stake, plays = plays + 1 where id = h.casino; end loop; end $$;

create function public.bj_deal(p_casino uuid, p_bet bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); c public.casinos; h public.hands; a int; b int; x int; y int; bal bigint; begin
  select * into c from public.casinos where id = p_casino for update; if c.id is null or not c.is_open then raise exception 'That casino is closed'; end if;
  if c.owner = u then raise exception 'You can''t play at your own tables'; end if;
  perform public.bw_expire(c.id); select * into c from public.casinos where id = p_casino;
  if exists (select 1 from public.hands where captain = u) then raise exception 'Finish the hand you''re in first'; end if;
  if p_bet is null or p_bet < 5 then raise exception 'The smallest bet is 5'; end if;
  if p_bet > public.bw_limit(c.vault, 3) then raise exception 'The most this house can cover on that bet is %', public.bw_limit(c.vault, 3); end if;
  update public.chips set balance = balance - p_bet where captain = u and balance >= p_bet returning balance into bal; if bal is null then raise exception 'Not enough chips'; end if;
  a := public.bw_draw('{}'); x := public.bw_draw(array[a]); b := public.bw_draw(array[a, x]); y := public.bw_draw(array[a, x, b]);
  update public.casinos set vault = vault - p_bet * 2 where id = c.id;
  insert into public.hands (captain, casino, bet, stake, reserve, mine, dealer) values (u, c.id, p_bet, p_bet, p_bet * 2, array[a, b], array[x, y]) returning * into h;
  if public.bw_total(h.mine) = 21 then return public.bw_settle(h); end if; return public.bj_view(h); end $$;

create function public.bj_act(p_action text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); h public.hands; k uuid; bal bigint; begin
  select casino into k from public.hands where captain = u; if k is null then raise exception 'You don''t have a hand. Deal a new one.'; end if;
  perform 1 from public.casinos where id = k for update; select * into h from public.hands where captain = u for update; if h.captain is null then raise exception 'You don''t have a hand. Deal a new one.'; end if;
  if p_action = 'hit' then h.mine := h.mine || public.bw_draw(h.mine || h.dealer); update public.hands set mine = h.mine where captain = u; if public.bw_total(h.mine) >= 21 then return public.bw_settle(h); end if; return public.bj_view(h);
  elsif p_action = 'stand' then return public.bw_settle(h);
  elsif p_action = 'double' then if cardinality(h.mine) <> 2 then raise exception 'You can only double on your first two cards'; end if;
    update public.chips set balance = balance - h.bet where captain = u and balance >= h.bet returning balance into bal; if bal is null then raise exception 'Not enough chips to double'; end if;
    h.stake := h.bet * 2; h.mine := h.mine || public.bw_draw(h.mine || h.dealer); return public.bw_settle(h);
  else raise exception 'Hit, stand or double'; end if; end $$;

create function public.bj_open() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := public.bw_me(); h public.hands; begin select * into h from public.hands where captain = u; if h.captain is null then return null; end if; return public.bj_view(h) || jsonb_build_object('casino', h.casino); end $$;

revoke execute on function public.bw_draw(int[]), public.bw_total(int[]), public.bw_settle(public.hands), public.bj_view(public.hands), public.bw_expire(uuid), public.bj_deal(uuid, bigint), public.bj_act(text), public.bj_open() from public, anon, authenticated;
grant execute on function public.bj_deal(uuid, bigint), public.bj_act(text), public.bj_open() to authenticated;
