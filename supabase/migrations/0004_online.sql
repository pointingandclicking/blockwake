-- Who's online, and a filter for the names everyone can see.
-- The list is public, so it holds only what a captain already shows on the leaderboards, plus one of a few fixed activities.
create table public.presence (
  captain uuid primary key references public.captains (id) on delete cascade,
  doing text not null check (doing in ('port', 'sea', 'island', 'casino', 'kraken', 'build')),
  seen_at timestamptz not null default now()
);
create index presence_seen on public.presence (seen_at desc);
alter table public.presence enable row level security;
revoke all on public.presence from anon, authenticated;

-- Called about once a minute while playing. p_show false takes you off the list at once.
create function public.beat(p_doing text, p_show boolean) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); begin
  if not coalesce(p_show, false) then delete from public.presence where captain = u; return; end if;
  insert into public.presence (captain, doing) values (u, case when p_doing in ('port', 'sea', 'island', 'casino', 'kraken', 'build') then p_doing else 'sea' end)
    on conflict (captain) do update set doing = excluded.doing, seen_at = now() where presence.seen_at < now() - interval '5 seconds'; end $$;

create function public.who_online() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('count', (select count(*) from public.presence where seen_at > now() - interval '150 seconds'),
    'captains', coalesce((select jsonb_agg(t) from (select p.name, c.name as crew, o.doing from public.presence o join public.captains p on p.id = o.captain left join public.crew_members m on m.captain = p.id left join public.crews c on c.id = m.crew
      where o.seen_at > now() - interval '150 seconds' order by p.earned desc, p.name limit 30) t), '[]')) $$;

-- Captain, crew and casino names are public, so block slurs and the worst swearing. Add words with: insert into public.blocked_words values ('word');
create table public.blocked_words (word text primary key check (word ~ '^[a-z]{3,}$'));
alter table public.blocked_words enable row level security;
revoke all on public.blocked_words from anon, authenticated;
insert into public.blocked_words (word) values ('fuck'), ('cunt'), ('nigger'), ('nigga'), ('faggot'), ('retard'), ('whore'), ('porn'), ('hitler'), ('nazi'), ('kike'), ('tranny'), ('wetback'), ('rapist'), ('pedophile'), ('shit'), ('bitch');
create function public.bw_name_ok() returns trigger language plpgsql security definer set search_path = '' as $$
declare n text := regexp_replace(translate(lower(new.name), '0134578', 'oieastb'), '[^a-z]', '', 'g'); begin
  if exists (select 1 from public.blocked_words w where position(w.word in n) > 0) then raise exception 'Please pick a different name'; end if; return new; end $$;
create trigger captains_name_ok before insert or update of name on public.captains for each row execute function public.bw_name_ok();
create trigger crews_name_ok before insert or update of name on public.crews for each row execute function public.bw_name_ok();
create trigger casinos_name_ok before insert or update of name on public.casinos for each row execute function public.bw_name_ok();

revoke execute on function public.beat(text, boolean), public.who_online(), public.bw_name_ok() from public, anon, authenticated;
grant execute on function public.beat(text, boolean) to authenticated;
grant execute on function public.who_online() to anon, authenticated;
