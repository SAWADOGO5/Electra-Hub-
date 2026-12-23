-- Nouveau motif de signalement : exploitation ou mise en danger d'un enfant.
alter table public.reports drop constraint reports_reason_check;
alter table public.reports add constraint reports_reason_check
  check (reason in ('spam', 'harassment', 'hate', 'violence', 'nudity', 'child_safety', 'scam', 'illegal', 'other'));
alter table public.suspensions drop constraint suspensions_reason_check;
alter table public.suspensions add constraint suspensions_reason_check
  check (reason in ('spam', 'harassment', 'hate', 'violence', 'nudity', 'child_safety', 'scam', 'illegal', 'other'));

-- La sécurité des enfants passe avant tout le reste, même au-delà des 50 premiers signalements.
create or replace function public.moderation_overview() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  queue jsonb;
  suspended jsonb;
  history jsonb;
begin
  if not private.is_moderator() then
    raise exception 'not_moderator' using errcode = '42501';
  end if;

  with open_reports as (
    select r.post_id, r.comment_id, r.profile_id, r.message_id, r.listing_id, r.review_id, count(*) as total,
      min(r.created_at) as first_at, array_agg(r.reason) as reasons
    from public.reports r where r.outcome is null
    group by r.post_id, r.comment_id, r.profile_id, r.message_id, r.listing_id, r.review_id
    order by bool_or(r.reason = 'child_safety') desc, count(*) desc, min(r.created_at)
    limit 50
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'kind', case when o.post_id is not null then 'post' when o.comment_id is not null then 'comment'
      when o.message_id is not null then 'message' when o.listing_id is not null then 'listing'
      when o.review_id is not null then 'review' else 'profile' end,
    'id', coalesce(o.post_id, o.comment_id, o.message_id, o.listing_id, o.review_id, o.profile_id),
    'reasons', o.reasons,
    'first_at', o.first_at,
    'removed', coalesce(p.removed_at, c.removed_at, d.removed_at, l.removed_at, v.removed_at) is not null,
    'body', coalesce(p.body, c.body, d.body, l.title || E'\n' || l.price || ' ' || l.currency || ', ' || l.city || E'\n' || l.description,
      private.review_text(v), a.bio),
    'media', case when d.media_path is not null then jsonb_build_array(jsonb_build_object('path', d.media_path, 'width', d.media_width, 'height', d.media_height, 'alt', ''))
      else coalesce((
      select jsonb_agg(jsonb_build_object('path', m.path, 'width', m.width, 'height', m.height, 'alt', m.alt) order by m.position)
      from (select path, width, height, alt, position from public.post_media where post_id = o.post_id
        union all select path, width, height, '', position from public.listing_media where listing_id = o.listing_id) m), '[]'::jsonb) end,
    'author', jsonb_build_object('id', a.id, 'username', a.username, 'display_name', a.display_name,
      'avatar_path', a.avatar_path, 'is_verified', a.is_verified),
    'author_suspended', private.is_suspended(a.id),
    'author_removed', (select count(*) from private.moderation_log l where l.member_id = a.id and l.action in ('remove', 'suspend'))
  ) order by 'child_safety' = any(o.reasons) desc, o.total desc, o.first_at), '[]'::jsonb)
  into queue
  from open_reports o
  left join public.posts p on p.id = o.post_id
  left join public.comments c on c.id = o.comment_id
  left join public.messages d on d.id = o.message_id
  left join public.listings l on l.id = o.listing_id
  left join public.reviews v on v.id = o.review_id
  join public.profiles a on a.id = coalesce(p.author_id, c.author_id, d.author_id, l.seller_id, v.author_id, o.profile_id);

  select coalesce(jsonb_agg(jsonb_build_object(
    'reason', s.reason, 'until', s.until, 'created_at', s.created_at,
    'person', jsonb_build_object('id', a.id, 'username', a.username, 'display_name', a.display_name,
      'avatar_path', a.avatar_path, 'is_verified', a.is_verified)
  ) order by s.created_at desc), '[]'::jsonb)
  into suspended
  from public.suspensions s join public.profiles a on a.id = s.user_id
  where s.until is null or s.until > now();

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'kind', l.kind, 'target_id', l.target_id, 'action', l.action, 'reason', l.reason,
    'until', l.until, 'excerpt', l.excerpt, 'created_at', l.created_at,
    'member', m.username, 'moderator', w.username,
    -- « Rétablir » n'est proposé que sur la dernière décision, si le contenu est encore masqué.
    'can_restore', not exists (select 1 from private.moderation_log n where n.target_id = l.target_id and n.id > l.id)
      and (exists (select 1 from public.posts p where p.id = l.target_id and p.removed_at is not null)
        or exists (select 1 from public.comments c where c.id = l.target_id and c.removed_at is not null)
        or exists (select 1 from public.messages d where d.id = l.target_id and d.removed_at is not null)
        or exists (select 1 from public.listings a where a.id = l.target_id and a.removed_at is not null)
        or exists (select 1 from public.reviews v where v.id = l.target_id and v.removed_at is not null))
  ) order by l.id desc), '[]'::jsonb)
  into history
  from (select * from private.moderation_log order by id desc limit 50) l
  join public.profiles m on m.id = l.member_id
  left join public.profiles w on w.id = l.moderator_id;

  return jsonb_build_object('queue', queue, 'suspended', suspended, 'history', history);
end $$;
