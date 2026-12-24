-- Captains can buy up to 100,000 chips a day (was 25,000).
create or replace function public.my_chips() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := public.bw_me(); begin
  return coalesce((select jsonb_build_object('chips', balance, 'left', 100000 - case when day = current_date then bought else 0 end) from public.chips where captain = u), '{"chips":0,"left":100000}'); end $$;
create or replace function public.buy_chips(p_amount bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); c public.chips; begin
  if p_amount is null or p_amount < 1 then raise exception 'Choose how many chips'; end if;
  insert into public.chips (captain) values (u) on conflict do nothing; select * into c from public.chips where captain = u for update;
  if c.day <> current_date then c.bought := 0; end if;
  if c.bought + p_amount > 100000 then raise exception 'You can buy % more chips today. Come back tomorrow for more.', 100000 - c.bought; end if;
  update public.chips set balance = balance + p_amount, day = current_date, bought = c.bought + p_amount where captain = u; return public.my_chips(); end $$;
