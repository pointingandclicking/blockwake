-- Live ships and chat.
-- Ships: each captain has one private realtime topic, 'ship:<tag>', that only they can send on, so nobody can pose as someone else.
-- Chat: the browser can't send chat itself. It calls say(), which checks, cleans and limits the message and then broadcasts it.
alter table public.captains add column tag uuid not null default gen_random_uuid(); -- public id; the account id itself is never shared
create unique index captains_tag on public.captains (tag);
alter table public.captains add column muted_until timestamptz;
alter table public.crews add column chat_key uuid not null default gen_random_uuid();
alter table public.presence add column x real, add column z real, add column ship text check (length(ship) <= 36000), add column ship_v text;

-- When someone leaves or is removed, the crew moves to a fresh private topic
create function public.bw_rekey() returns trigger language plpgsql security definer set search_path = '' as $$
begin update public.crews set chat_key = gen_random_uuid() where id = old.crew; return old; end $$;
create trigger crew_rekey after delete on public.crew_members for each row execute function public.bw_rekey();

create function public.bw_can_hear(p_topic text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.captains where id = auth.uid()) and (p_topic = 'sea' or p_topic ~ '^ship:[0-9a-f-]{36}$'
    or exists (select 1 from public.crew_members m join public.crews c on c.id = m.crew where m.captain = auth.uid() and p_topic = 'crew:' || c.chat_key)) $$;
create function public.bw_can_send(p_topic text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.captains where id = auth.uid() and p_topic = 'ship:' || tag) $$;
create policy "captains hear" on realtime.messages for select to authenticated using (extension = 'broadcast' and (select public.bw_can_hear((select realtime.topic()))));
create policy "captains steer their own ship" on realtime.messages for insert to authenticated with check (extension = 'broadcast' and (select public.bw_can_send((select realtime.topic()))));

-- Check in: where am I, and who else is out there? p_ship is only sent when the design changes.
create function public.sail(p_doing text, p_show boolean, p_x real, p_z real, p_ship text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); k uuid; t uuid; sv text; begin
  if p_ship is not null and (length(p_ship) > 36000 or p_ship !~ '^BW1\.[A-Za-z0-9_-]+$') then raise exception 'Bad ship'; end if;
  if abs(p_x) > 2000 or abs(p_z) > 2000 or p_x = 'NaN' or p_z = 'NaN' then p_x := null; p_z := null; end if;
  if not coalesce(p_show, false) then delete from public.presence where captain = u;
  else insert into public.presence as o (captain, doing, x, z, ship, ship_v) values (u, case when p_doing in ('port', 'sea', 'island', 'casino', 'kraken', 'build') then p_doing else 'sea' end, p_x, p_z, p_ship, left(md5(p_ship), 8))
    on conflict (captain) do update set doing = excluded.doing, x = excluded.x, z = excluded.z, ship = coalesce(excluded.ship, o.ship), ship_v = coalesce(excluded.ship_v, o.ship_v), seen_at = now(); end if;
  select ship_v into sv from public.presence where captain = u; select tag into t from public.captains where id = u; select crew into k from public.crew_members where captain = u;
  return jsonb_build_object('tag', t, 'v', sv, 'crew', (select 'crew:' || chat_key from public.crews where id = k), 'others', coalesce((select jsonb_agg(q) from (
    select p.tag, p.name, c.name as crew, coalesce(m.crew = k, false) as mate, o.doing, o.x, o.z, o.ship_v as v from public.presence o join public.captains p on p.id = o.captain left join public.crew_members m on m.captain = p.id left join public.crews c on c.id = m.crew
    where o.captain <> u and o.seen_at > now() - interval '70 seconds' order by coalesce(m.crew = k, false) desc, (o.x - p_x) ^ 2 + (o.z - p_z) ^ 2 nulls last limit 40) q), '[]')); end $$;

create function public.ship_of(p_tag uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform public.bw_me(); return (select jsonb_build_object('ship', o.ship, 'v', o.ship_v) from public.presence o join public.captains p on p.id = o.captain where p.tag = p_tag); end $$;

-- ---------- chat ----------
create table public.chat (
  id bigint generated always as identity primary key,
  captain uuid not null references public.captains (id) on delete cascade,
  crew uuid references public.crews (id) on delete cascade, -- null means everyone
  body text not null check (length(body) between 1 and 200),
  at timestamptz not null default now()
);
create index chat_at on public.chat (at desc); create index chat_captain on public.chat (captain, at desc); create index chat_crew on public.chat (crew, at desc);
create table public.reports (
  chat bigint not null, target uuid not null references public.captains (id) on delete cascade, reporter uuid not null references public.captains (id) on delete cascade,
  name text not null, body text not null, at timestamptz not null default now(), primary key (chat, reporter)
);
create index reports_target on public.reports (target, at desc); create index reports_reporter on public.reports (reporter, at desc);
alter table public.chat enable row level security; alter table public.reports enable row level security;
revoke all on public.chat, public.reports from anon, authenticated;

create function public.bw_clean(p_text text) returns text language sql stable security definer set search_path = '' as $$
  select string_agg(case when exists (select 1 from public.blocked_words w where position(w.word in regexp_replace(translate(lower(t), '0134578@$!', 'oieastbasi'), '[^a-z]', '', 'g')) > 0) then '****' else t end, ' ' order by i) from regexp_split_to_table(p_text, ' ') with ordinality r(t, i) $$;

create function public.say(p_body text, p_crew boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); c public.captains; k public.crews; m public.chat; b text; j jsonb; begin
  select * into c from public.captains where id = u for update;
  b := trim(regexp_replace(regexp_replace(coalesce(p_body, ''), '[[:cntrl:]\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]', ' ', 'g'), '\s+', ' ', 'g'));
  if b = '' then raise exception 'Type something first'; end if; if length(b) > 160 then raise exception 'Keep it under 160 characters'; end if;
  if c.muted_until > now() then raise exception 'You can''t chat for another % min', ceil(extract(epoch from c.muted_until - now()) / 60); end if;
  if b ~* '(https?:|www\.|discord\.gg|[a-z0-9-]+\.(com|net|org|gg|io|co|me|xyz|ru|tv|link)\y)' then raise exception 'Links aren''t allowed in chat'; end if;
  if exists (select 1 from public.chat where captain = u and at > now() - interval '1 second') or (select count(*) from public.chat where captain = u and at > now() - interval '30 seconds') >= 8 then raise exception 'Slow down a little'; end if;
  if p_crew then select r.* into k from public.crew_members x join public.crews r on r.id = x.crew where x.captain = u; if k.id is null then raise exception 'Join a crew first'; end if; end if;
  b := left(public.bw_clean(b), 200); insert into public.chat (captain, crew, body) values (u, k.id, b) returning * into m;
  if m.id % 50 = 0 then delete from public.chat where at < now() - interval '7 days'; end if;
  j := jsonb_build_object('id', m.id, 'tag', c.tag, 'name', c.name, 'body', b, 'crew', k.id is not null, 'at', m.at);
  perform realtime.send(j, 'chat', case when k.id is null then 'sea' else 'crew:' || k.chat_key end, true); return j; end $$;

-- What was said just before you arrived
create function public.chat_recent() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := public.bw_me(); k uuid; begin select crew into k from public.crew_members where captain = u;
  return coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'tag', p.tag, 'name', p.name, 'body', q.body, 'crew', q.crew is not null, 'at', q.at) order by q.id) from (
    (select * from public.chat where crew is null and at > now() - interval '30 minutes' order by id desc limit 25) union all (select * from public.chat where k is not null and crew = k and at > now() - interval '1 day' order by id desc limit 25)) q join public.captains p on p.id = q.captain), '[]'); end $$;

-- Three different captains reporting someone within a day mutes them for an hour. Read reports in the Table Editor.
create function public.report_chat(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); m public.chat; begin
  select * into m from public.chat where id = p_id and (crew is null or crew = (select crew from public.crew_members where captain = u)); if m.id is null then raise exception 'That message is gone'; end if;
  if m.captain = u then raise exception 'That''s your own message'; end if; if (select count(*) from public.reports where reporter = u and at > now() - interval '1 day') >= 20 then raise exception 'That''s enough reports for today'; end if;
  insert into public.reports (chat, target, reporter, name, body) values (m.id, m.captain, u, (select name from public.captains where id = m.captain), m.body) on conflict do nothing;
  if (select count(distinct reporter) from public.reports where target = m.captain and at > now() - interval '1 day') >= 3 then update public.captains set muted_until = greatest(coalesce(muted_until, now()), now() + interval '1 hour') where id = m.captain; end if; end $$;

revoke execute on function public.bw_rekey(), public.bw_can_hear(text), public.bw_can_send(text), public.sail(text, boolean, real, real, text), public.ship_of(uuid), public.bw_clean(text), public.say(text, boolean), public.chat_recent(), public.report_chat(bigint) from public, anon, authenticated;
grant execute on function public.bw_can_hear(text), public.bw_can_send(text), public.sail(text, boolean, real, real, text), public.ship_of(uuid), public.say(text, boolean), public.chat_recent(), public.report_chat(bigint) to authenticated;
