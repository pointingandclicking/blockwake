-- Casino owners can top their vault up by 50,000 a day (was 5,000), and it holds up to 500,000 (was 50,000). Players can see how much a house has left.
create or replace function public.bw_limits(p_vault bigint) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('dice', public.bw_limit(p_vault, 2.3), 'seven', public.bw_limit(p_vault, 5.7), 'wheel', public.bw_limit(p_vault, 2), 'gold', public.bw_limit(p_vault, 35), 'slots', public.bw_limit(p_vault, 40), 'cards', public.bw_limit(p_vault, 3), 'vault', p_vault) $$;
create or replace function public.fund_casino(p_amount bigint) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); c public.casinos; begin
  select * into c from public.casinos where owner = u for update; if c.id is null then raise exception 'You don''t have a casino yet'; end if;
  if c.fund_day <> current_date then c.funded := 0; end if;
  if p_amount is null or p_amount < 50 then raise exception 'Put in at least 50 gold'; end if;
  if c.funded + p_amount > 50000 then raise exception 'You can put in % more gold today', 50000 - c.funded; end if;
  if c.vault + p_amount > 500000 then raise exception 'The vault is full'; end if;
  update public.casinos set vault = vault + p_amount, fund_day = current_date, funded = c.funded + p_amount where id = c.id returning vault into c.vault; return c.vault; end $$;
