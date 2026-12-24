-- Casino owners can take the ceiling off a table: "No limit" means the biggest bet is whatever the vault can pay out,
-- with no 5,000 ceiling. Stored in casinos.caps as "free": ["dice", "cards", ...]. Chips are still bought at most 100,000 a day.
create or replace function public.bw_free(p_caps jsonb, p_game text) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(p_caps -> 'free') = 'array' and (p_caps -> 'free') ? p_game, false) $$;
create or replace function public.bw_lim(p_vault bigint, p_mult numeric, p_caps jsonb, p_game text) returns bigint language sql immutable set search_path = '' as $$
  select case when public.bw_free(p_caps, p_game) then greatest(0, floor(p_vault / (p_mult - 1)))::bigint else public.bw_limit(p_vault, p_mult) end $$;
create or replace function public.bw_cap(p_caps jsonb, p_game text, p_base bigint) returns bigint language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p_caps -> p_game) = 'array' and not public.bw_free(p_caps, p_game) then least(p_base, (p_caps -> p_game ->> 1)::bigint) else p_base end $$;

do $do$ declare d text; n text; begin
  -- bw_limits: each table's limit comes from bw_lim, so a free table drops the 5,000 ceiling
  d := pg_get_functiondef('public.bw_limits(bigint,jsonb)'::regprocedure);
  n := regexp_replace(d, $r$public\.bw_cap\(p_caps, '(\w+)', public\.bw_limit\(p_vault, ([0-9.]+)\)\)$r$, $r$public.bw_cap(p_caps, '\1', public.bw_lim(p_vault, \2, p_caps, '\1'))$r$, 'g');
  if n = d then raise exception 'bw_limits not changed'; end if; execute n;
  -- play: the house check uses bw_lim
  d := pg_get_functiondef('public.play(uuid,text,bigint,text)'::regprocedure);
  n := replace(d, 'public.bw_limit(c.vault, mult)', 'public.bw_lim(c.vault, mult, c.caps, p_game)');
  if n = d then raise exception 'play not changed'; end if; execute n;
  -- blackjack deal: same
  d := pg_get_functiondef('public.bj_deal(uuid,bigint)'::regprocedure);
  n := replace(d, 'public.bw_limit(c.vault, 3)', 'public.bw_lim(c.vault, 3, c.caps, ''cards'')');
  if n = d then raise exception 'bj_deal not changed'; end if; execute n;
  -- the owner's form: keep the list of free tables
  d := pg_get_functiondef('public.set_table_limits(jsonb)'::regprocedure);
  n := replace(d, 'update public.casinos set caps = out_ where owner = u;', 'if jsonb_typeof(p_caps -> ''free'') = ''array'' then out_ := out_ || jsonb_build_object(''free'', (select coalesce(jsonb_agg(distinct v), ''[]'') from jsonb_array_elements_text(p_caps -> ''free'') v where v in (''dice'', ''wheel'', ''cards'', ''slots''))); end if;
  update public.casinos set caps = out_ where owner = u;');
  if n = d then raise exception 'set_table_limits not changed'; end if; execute n;
end $do$;
