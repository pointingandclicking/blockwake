-- Shorter raid timers for a small group: an island that loses a raid is shielded for 2 hours (not 8), a failed raid
-- still gives 30 minutes, and a captain can raid the same captain again after 2 hours (not 8). Shields already
-- running are cut to 2 hours from when that raid ended.
do $$ declare f text; d text; n text; begin
  foreach f in array array['public.raid_start(int)', 'public.raid_end(uuid, int, bigint, bigint)', 'public.raid_scout(int)'] loop
    d := pg_get_functiondef(f::regprocedure); n := replace(d, '''8 hours''', '''2 hours''');
    if n = d then raise exception '% not changed', f; end if; execute n; end loop; end $$;
update public.isles i set shield_until = r.ended_at + interval '2 hours'
  from (select defender, max(ended_at) ended_at from public.raids where stars > 0 group by defender) r
  where i.owner = r.defender and i.shield_until > r.ended_at + interval '2 hours';
do $$ declare d text; n text; begin d := pg_get_functiondef('public.raid_start(int)'::regprocedure); n := replace(d, 'less than 8 hours ago', 'less than 2 hours ago'); if n = d then raise exception 'not changed'; end if; execute n; end $$;
