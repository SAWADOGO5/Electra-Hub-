-- Tableau « Statistiques » du profil (p_page vide) ou d'une de ses pages : seulement des nombres, pour l'auteur.
create function public.my_stats(p_page uuid default null) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with mine as (
    select p.id, p.body, p.created_at, p.reactions_count, p.comments_count, p.shares_count
    from public.posts p
    where p.author_id = (select auth.uid()) and p.page_id is not distinct from p_page and p.trashed_at is null and p.removed_at is null
  ), recent as (
    select m.*, (select count(*) from public.post_views v where v.post_id = m.id) as views
    from mine m order by m.created_at desc, m.id desc limit 20
  )
  select jsonb_build_object(
    'people', (select count(distinct v.viewer_id) from public.post_views v join mine m on m.id = v.post_id where v.seen_at > now() - interval '28 days'),
    'followers', case when p_page is null then (select followers_count from public.profiles where id = (select auth.uid()))
      else (select followers_count from public.pages where id = p_page) end,
    'new_followers', case when p_page is null
      then (select count(*) from public.follows where following_id = (select auth.uid()) and status = 'accepted' and created_at > now() - interval '28 days')
      else (select count(*) from public.page_followers where page_id = p_page and created_at > now() - interval '28 days') end,
    'posts', (select count(*) from mine),
    'views', (select count(*) from public.post_views v join mine m on m.id = v.post_id),
    'reactions', (select coalesce(sum(reactions_count), 0) from mine),
    'comments', (select coalesce(sum(comments_count), 0) from mine),
    'shares', (select coalesce(sum(shares_count), 0) from mine),
    'saves', (select count(*) from public.saves s join mine m on m.id = s.post_id),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'body', left(r.body, 80), 'created_at', r.created_at, 'views', r.views,
      'reactions', r.reactions_count, 'comments', r.comments_count, 'shares', r.shares_count) order by r.created_at desc, r.id desc), '[]') from recent r))
  where (select auth.uid()) is not null
    and (p_page is null or exists (select 1 from public.pages g where g.id = p_page and g.owner_id = (select auth.uid())))
$$;
revoke all on function public.my_stats(uuid) from public, anon;
grant execute on function public.my_stats(uuid) to authenticated;
