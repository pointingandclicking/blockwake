-- Casinos on player islands, strongboxes in transit, and wrecks anyone can loot.
-- Everything here is in-game gold. It cannot be bought with or turned into real money.

create table public.casinos (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null unique references public.captains (id) on delete cascade,
  name text not null check (name ~ '^[A-Za-z0-9][A-Za-z0-9 _''-]{1,22}[A-Za-z0-9]$'),
  isle int not null check (isle between 1 and 12),
  built text[] not null default '{}' check (cardinality(built) <= 20),
  vault bigint not null default 0 check (vault >= 0),
  is_open boolean not null default true,
  plays bigint not null default 0,
  taken bigint not null default 0,
  fund_day date not null default current_date,
  funded bigint not null default 0,
  last_play timestamptz
);
create table public.chips (
  captain uuid primary key references public.captains (id) on delete cascade,
  balance bigint not null default 0 check (balance >= 0),
  day date not null default current_date,
  bought bigint not null default 0
);
create table public.hauls ( -- a strongbox on its way from a casino to the bank
  owner uuid primary key references public.captains (id) on delete cascade,
  amount bigint not null check (amount > 0),
  session uuid not null,
  started_at timestamptz not null default now()
);
create table public.wrecks ( -- a strongbox that went down with its ship
  id uuid primary key default gen_random_uuid(),
  owner uuid references public.captains (id) on delete set null,
  amount bigint not null check (amount > 0),
  x real not null, z real not null,
  created_at timestamptz not null default now()
);
create index wrecks_owner on public.wrecks (owner);
create table public.news (
  id bigint generated always as identity primary key,
  captain uuid not null references public.captains (id) on delete cascade,
  body text not null, created_at timestamptz not null default now()
);
create index news_captain on public.news (captain, id desc);
alter table public.casinos enable row level security; alter table public.chips enable row level security; alter table public.hauls enable row level security;
alter table public.wrecks enable row level security; alter table public.news enable row level security;
revoke all on public.casinos, public.chips, public.hauls, public.wrecks, public.news from anon, authenticated; -- functions only

-- whole number from 0 to n-1, from a secure source
create function public.bw_rand(n int) returns int language sql volatile set search_path = '' as $$
  select ((get_byte(b, 0)::bigint << 24 | get_byte(b, 1)::bigint << 16 | get_byte(b, 2)::bigint << 8 | get_byte(b, 3)::bigint) % n)::int
  from (select decode(replace(gen_random_uuid()::text, '-', ''), 'hex') as b) s $$;
-- Biggest win beyond the stake, per game. Bets are limited so the vault can always pay.
create function public.bw_limit(p_vault bigint, p_mult numeric) returns bigint language sql immutable set search_path = '' as $$ select least(500, floor(p_vault / (p_mult - 1)))::bigint $$;
create function public.bw_limits(p_vault bigint) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('dice', public.bw_limit(p_vault, 2.3), 'seven', public.bw_limit(p_vault, 5.7), 'wheel', public.bw_limit(p_vault, 2), 'gold', public.bw_limit(p_vault, 35), 'slots', public.bw_limit(p_vault, 40)) $$;

-- ---------- owning a casino ----------
create function public.open_casino(p_name text, p_isle int, p_built text[]) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); n text := regexp_replace(trim(p_name), '\s+', ' ', 'g'); begin
  if n !~ '^[A-Za-z0-9][A-Za-z0-9 _''-]{1,22}[A-Za-z0-9]$' then raise exception 'Casino names are 3 to 24 letters, numbers, spaces or dashes'; end if;
  if exists (select 1 from unnest(p_built) b where b is null or b !~ '^[a-z]{2,12}$') then raise exception 'Bad island'; end if;
  insert into public.casinos (owner, name, isle, built) values (u, n, p_isle, p_built) on conflict (owner) do update set name = excluded.name, isle = excluded.isle, built = excluded.built; end $$;

create function public.set_casino_open(p_open boolean) returns void language plpgsql security definer set search_path = '' as $$
begin update public.casinos set is_open = coalesce(p_open, false) where owner = public.bw_me(); end $$;

create function public.fund_casino(p_amount bigint) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); c public.casinos; begin
  select * into c from public.casinos where owner = u for update; if c.id is null then raise exception 'You don''t have a casino yet'; end if;
  if c.fund_day <> current_date then c.funded := 0; end if;
  if p_amount is null or p_amount < 50 then raise exception 'Put in at least 50 gold'; end if;
  if c.funded + p_amount > 5000 then raise exception 'You can put in % more gold today', 5000 - c.funded; end if;
  if c.vault + p_amount > 50000 then raise exception 'The vault is full'; end if;
  update public.casinos set vault = vault + p_amount, fund_day = current_date, funded = c.funded + p_amount where id = c.id returning vault into c.vault; return c.vault; end $$;

create function public.my_casino() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := public.bw_me(); begin
  return (select jsonb_build_object('name', c.name, 'vault', c.vault, 'open', c.is_open, 'plays', c.plays, 'taken', c.taken, 'limits', public.bw_limits(c.vault),
    'haul', (select h.amount from public.hauls h where h.owner = u),
    'news', coalesce((select jsonb_agg(body) from (select body from public.news where captain = u order by id desc limit 6) n), '[]')) from public.casinos c where c.owner = u); end $$;

-- ---------- the strongbox run ----------
create function public.load_haul(p_amount bigint, p_session uuid) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); begin
  if p_amount is null or p_amount < 1 or p_session is null then raise exception 'Nothing to load'; end if;
  if exists (select 1 from public.hauls where owner = u) then raise exception 'You already have a strongbox out. Bank it first.'; end if;
  update public.casinos set vault = vault - p_amount where owner = u and vault >= p_amount; if not found then raise exception 'The vault doesn''t hold that much'; end if;
  insert into public.hauls (owner, amount, session) values (u, p_amount, p_session); return p_amount; end $$;

create function public.bank_haul(p_session uuid) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); a bigint; begin
  if exists (select 1 from public.hauls where owner = u and session = p_session and started_at > now() - interval '12 seconds') then raise exception 'Too soon to have sailed that far'; end if;
  delete from public.hauls where owner = u and session = p_session returning amount into a; return coalesce(a, 0); end $$;

-- Reloading or being towed puts the strongbox back in the vault: no shortcuts to the bank
create function public.return_haul() returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); a bigint; begin
  delete from public.hauls where owner = u returning amount into a; if a is not null then update public.casinos set vault = vault + a where owner = u; end if; return coalesce(a, 0); end $$;

create function public.lose_haul(p_session uuid, p_x real, p_z real) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); a bigint; begin
  if not coalesce(p_x between -900 and 900 and p_z between -900 and 900, false) then raise exception 'Bad position'; end if;
  delete from public.hauls where owner = u and session = p_session returning amount into a; if a is null then return; end if;
  insert into public.wrecks (owner, amount, x, z) values (u, a, p_x, p_z); end $$;

create function public.list_wrecks() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := public.bw_me(); begin
  return coalesce((select jsonb_agg(t) from (select w.id, w.amount, w.x, w.z, w.owner is not distinct from u as mine, coalesce(p.name, 'a lost captain') as captain
    from public.wrecks w left join public.captains p on p.id = w.owner where w.created_at > now() - interval '2 days' order by w.owner is not distinct from u desc, w.created_at desc limit 8) t), '[]'); end $$;

create function public.claim_wreck(p_id uuid) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); w public.wrecks; begin
  delete from public.wrecks where id = p_id and created_at > now() - interval '2 days' returning * into w; if w.id is null then return 0; end if;
  if w.owner is not null and w.owner <> u then insert into public.news (captain, body) select w.owner, p.name || ' took your sunken strongbox with ' || w.amount || ' gold in it' from public.captains p where p.id = u; end if;
  return w.amount; end $$;

-- ---------- playing ----------
create function public.list_casinos() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := public.bw_me(); begin
  return coalesce((select jsonb_agg(t) from (select c.id, c.name, p.name as captain, c.isle, c.built, c.plays, public.bw_limits(c.vault) as limits
    from public.casinos c join public.captains p on p.id = c.owner where c.is_open and c.owner <> u and c.vault >= 50 order by c.last_play desc nulls last, c.vault desc limit 30) t), '[]'); end $$;

create function public.my_chips() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := public.bw_me(); begin
  return coalesce((select jsonb_build_object('chips', balance, 'left', 3000 - case when day = current_date then bought else 0 end) from public.chips where captain = u), '{"chips":0,"left":3000}'); end $$;

create function public.buy_chips(p_amount bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); c public.chips; begin
  if p_amount is null or p_amount < 1 then raise exception 'Choose how many chips'; end if;
  insert into public.chips (captain) values (u) on conflict do nothing; select * into c from public.chips where captain = u for update;
  if c.day <> current_date then c.bought := 0; end if;
  if c.bought + p_amount > 3000 then raise exception 'You can buy % more chips today. Come back tomorrow for more.', 3000 - c.bought; end if;
  update public.chips set balance = balance + p_amount, day = current_date, bought = c.bought + p_amount where captain = u; return public.my_chips(); end $$;

create function public.cash_out() returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); a bigint; begin select balance into a from public.chips where captain = u for update; update public.chips set balance = 0 where captain = u; return coalesce(a, 0); end $$;

-- The roll happens here, never in the browser. dice: under / over / seven. wheel: red / black / gold. slots: no pick.
create function public.play(p_casino uuid, p_game text, p_bet bigint, p_pick text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); c public.casinos; bal bigint; mult numeric; won boolean := false; pays bigint := 0; r int[]; col text; begin
  select * into c from public.casinos where id = p_casino for update; if c.id is null or not c.is_open then raise exception 'That casino is closed'; end if;
  if c.owner = u then raise exception 'You can''t play at your own tables'; end if;
  mult := case when p_game = 'dice' and p_pick in ('under', 'over') then 2.3 when p_game = 'dice' and p_pick = 'seven' then 5.7 when p_game = 'wheel' and p_pick in ('red', 'black') then 2 when p_game = 'wheel' and p_pick = 'gold' then 35 when p_game = 'slots' then 40 end;
  if mult is null then raise exception 'Pick something to bet on'; end if;
  if p_bet is null or p_bet < 5 then raise exception 'The smallest bet is 5'; end if;
  if p_bet > public.bw_limit(c.vault, mult) then raise exception 'The most this house can cover on that bet is %', public.bw_limit(c.vault, mult); end if;
  update public.chips set balance = balance - p_bet where captain = u and balance >= p_bet returning balance into bal; if bal is null then raise exception 'Not enough chips'; end if;
  if p_game = 'dice' then r := array[1 + public.bw_rand(6), 1 + public.bw_rand(6)]; won := case p_pick when 'under' then r[1] + r[2] < 7 when 'over' then r[1] + r[2] > 7 else r[1] + r[2] = 7 end;
  elsif p_game = 'wheel' then r := array[public.bw_rand(37)]; col := case when r[1] = 0 then 'gold' when r[1] % 2 = 1 then 'red' else 'black' end; won := col = p_pick;
  else r := array[public.bw_rand(6), public.bw_rand(6), public.bw_rand(6)];
    if r[1] = r[2] and r[2] = r[3] then mult := case when r[1] = 0 then 40 else 15 end; won := true; elsif r[1] = r[2] or r[2] = r[3] or r[1] = r[3] then mult := 1; won := true; end if; end if;
  if won then pays := floor(p_bet * mult); end if;
  update public.chips set balance = balance + pays where captain = u returning balance into bal;
  update public.casinos set vault = vault + p_bet - pays, plays = plays + 1, taken = taken + p_bet - pays, last_play = now() where id = c.id returning * into c;
  return jsonb_build_object('roll', to_jsonb(r), 'won', won, 'pays', pays, 'chips', bal, 'limits', public.bw_limits(c.vault)); end $$;

revoke execute on function public.bw_rand(int), public.bw_limit(bigint, numeric), public.bw_limits(bigint), public.open_casino(text, int, text[]), public.set_casino_open(boolean), public.fund_casino(bigint), public.my_casino(), public.load_haul(bigint, uuid),
  public.bank_haul(uuid), public.return_haul(), public.lose_haul(uuid, real, real), public.list_wrecks(), public.claim_wreck(uuid), public.list_casinos(), public.my_chips(), public.buy_chips(bigint), public.cash_out(), public.play(uuid, text, bigint, text) from public, anon, authenticated;
grant execute on function public.open_casino(text, int, text[]), public.set_casino_open(boolean), public.fund_casino(bigint), public.my_casino(), public.load_haul(bigint, uuid), public.bank_haul(uuid), public.return_haul(),
  public.lose_haul(uuid, real, real), public.list_wrecks(), public.claim_wreck(uuid), public.list_casinos(), public.my_chips(), public.buy_chips(bigint), public.cash_out(), public.play(uuid, text, bigint, text) to authenticated;
