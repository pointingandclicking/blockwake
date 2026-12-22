-- Island layouts: where each building stands, which way it faces and its level, so other captains see your island the
-- way you arranged it. Text like "mill:40.52.1.2,farm:58.50.0.1" (cell i, cell j, turn 0-3, level 1-3), at most 20 entries.

alter table public.isles add column layout text not null default '' constraint isles_layout check (length(layout) <= 600 and layout ~ '^([a-z]{2,12}:[0-9]{1,3}\.[0-9]{1,3}\.[0-3]\.[1-3])?(,[a-z]{2,12}:[0-9]{1,3}\.[0-9]{1,3}\.[0-3]\.[1-3]){0,19}$');

create or replace function public.isle_layout(p_layout text) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.bw_me(); r public.isles; g uuid; begin
  if p_layout is null or length(p_layout) > 600 or p_layout !~ '^([a-z]{2,12}:[0-9]{1,3}\.[0-9]{1,3}\.[0-3]\.[1-3])?(,[a-z]{2,12}:[0-9]{1,3}\.[0-9]{1,3}\.[0-3]\.[1-3]){0,19}$' then raise exception 'Bad layout'; end if;
  select * into r from public.isles where owner = u for update; if r.owner is null then raise exception 'You need an island first'; end if;
  if r.layout = p_layout then return; end if;
  update public.isles set layout = p_layout, rev = rev + 1 where owner = u returning * into r;
  select tag into g from public.captains where id = u; perform realtime.send(jsonb_build_object('isle', r.isle, 'tag', g, 'rev', r.rev), 'dress', 'sea', true); end $$;

create or replace function public.isle_view(p_isle int) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('isle', i.isle, 'tag', p.tag, 'deco', i.deco, 'rev', i.rev, 'title', i.title, 'skin', i.skin, 'track', i.track, 'worth', i.worth, 'layout', i.layout,
    'likes', (select count(*) from public.isle_book b where b.owner = i.owner and b.liked), 'visits', (select count(*) from public.isle_book b where b.owner = i.owner),
    'liked', coalesce((select b.liked from public.isle_book b where b.owner = i.owner and b.guest = auth.uid()), false),
    'book', coalesce((select jsonb_agg(jsonb_build_object('name', q.name, 'stamp', q.stamp, 'liked', q.liked, 'ago', floor(extract(epoch from now() - q.at))::int) order by q.at desc) from (select g.name, b.stamp, b.liked, b.at from public.isle_book b join public.captains g on g.id = b.guest where b.owner = i.owner order by b.at desc limit 12) q), '[]'))
  from public.isles i join public.captains p on p.id = i.owner where i.isle = p_isle $$;

revoke execute on function public.isle_layout(text) from public, anon, authenticated;
grant execute on function public.isle_layout(text) to authenticated;
