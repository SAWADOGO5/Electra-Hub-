-- =============================================================================
-- VELORA · Phase 3 bis : modération minimale.
--
-- Principes :
--  1. Un modérateur ne lit que les contenus SIGNALÉS, jamais le reste.
--  2. Un contenu retiré est masqué, pas effacé : une erreur se corrige.
--  3. Chaque décision est inscrite dans un journal que l'API n'expose pas.
--  4. Les rôles s'attribuent uniquement depuis Supabase (table user_roles).
-- =============================================================================

alter table public.posts add column removed_at timestamptz;
alter table public.comments add column removed_at timestamptz;
-- Vide = à traiter. L'auteur du signalement peut lire la suite donnée.
alter table public.reports
  add column outcome text check (outcome in ('dismissed', 'removed', 'suspended')),
  add column handled_at timestamptz;
create index reports_open_idx on public.reports (created_at) where outcome is null;

create table public.suspensions (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  reason text not null check (reason in ('spam', 'harassment', 'hate', 'violence', 'nudity', 'scam', 'other')),
  until timestamptz, -- vide = sans limite de durée
  created_at timestamptz not null default now()
);
alter table public.suspensions enable row level security;
create policy "lire sa suspension" on public.suspensions for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.suspensions from anon, authenticated;
grant select on public.suspensions to authenticated;

-- Journal. Effacé avec le compte concerné (droit à l'effacement).
create table private.moderation_log (
  id bigint generated always as identity primary key,
  moderator_id uuid references public.profiles (id) on delete set null,
  member_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  target_id uuid not null,
  action text not null,
  reason text,
  until timestamptz,
  excerpt text not null default '',
  created_at timestamptz not null default now()
);
create index moderation_log_member_idx on private.moderation_log (member_id);
create index moderation_log_moderator_idx on private.moderation_log (moderator_id);
create index moderation_log_target_idx on private.moderation_log (target_id, id);
alter table private.moderation_log enable row level security;

-- -----------------------------------------------------------------------------
-- Fonctions internes
-- -----------------------------------------------------------------------------
create function private.is_suspended(target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.suspensions s where s.user_id = target and (s.until is null or s.until > now())
  )
$$;

create function private.is_moderator() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.user_roles r where r.user_id = (select auth.uid()))
    and not private.is_suspended((select auth.uid()))
$$;

-- Photo jointe à une publication signalée ?
create function private.is_reported_file(file text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.post_media m join public.reports r on r.post_id = m.post_id where m.path = file
  )
$$;

-- Règle unique de visibilité : elle tient désormais compte du retrait et de la suspension.
create function private.can_view(author uuid, visibility public.post_visibility, removed_at timestamptz)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select author = (select auth.uid())
    or (
      visibility <> 'private'
      and removed_at is null
      and not private.is_suspended(author)
      and not private.is_blocked(author)
      and (
        (visibility = 'public'
          and not (select p.is_private from public.profiles p where p.id = author))
        or exists (
          select 1 from public.follows f
          where f.follower_id = (select auth.uid())
            and f.following_id = author
            and f.status = 'accepted'
        )
      )
    )
$$;

revoke execute on function private.is_suspended(uuid), private.is_moderator(), private.is_reported_file(text),
  private.can_view(uuid, public.post_visibility, timestamptz) from public;
grant execute on function private.is_suspended(uuid), private.is_moderator(), private.is_reported_file(text),
  private.can_view(uuid, public.post_visibility, timestamptz) to authenticated;

drop policy "voir les publications autorisées" on public.posts;
create policy "voir les publications autorisées" on public.posts for select to authenticated
  using (private.can_view(author_id, visibility, removed_at));
drop function private.can_view(uuid, public.post_visibility);

drop policy "profil visible sauf si bloqué" on public.profiles;
create policy "profil visible sauf si bloqué ou suspendu" on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (username is not null and not private.blocked_by(id) and not private.is_suspended(id))
  );

drop policy "voir les commentaires" on public.comments;
create policy "voir les commentaires" on public.comments for select to authenticated
  using (
    author_id = (select auth.uid())
    or (
      removed_at is null
      and not private.is_blocked(author_id)
      and not private.is_suspended(author_id)
      and exists (select 1 from public.posts p where p.id = post_id)
    )
  );

-- On ne signale que ce que l'on peut voir (un signalement montre le contenu au modérateur).
drop policy "signaler" on public.reports;
create policy "signaler" on public.reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and (post_id is null or exists (select 1 from public.posts p where p.id = post_id))
    and (comment_id is null or exists (select 1 from public.comments c where c.id = comment_id))
    and (profile_id is null or exists (select 1 from public.profiles m where m.id = profile_id))
  );

-- Un membre suspendu garde l'accès à ses données et peut supprimer son compte, rien de plus.
create function private.refuse_suspended() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if private.is_suspended(auth.uid()) then
    raise exception 'suspended' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function private.refuse_suspended() from public;
-- Colonnes précises : les compteurs doivent rester modifiables par les triggers internes.
create trigger posts_suspended before insert or update of visibility on public.posts
  for each row execute function private.refuse_suspended();
create trigger comments_suspended before insert on public.comments
  for each row execute function private.refuse_suspended();
create trigger reactions_suspended before insert or update on public.reactions
  for each row execute function private.refuse_suspended();
create trigger follows_suspended before insert or update on public.follows
  for each row execute function private.refuse_suspended();
create trigger reports_suspended before insert on public.reports
  for each row execute function private.refuse_suspended();
create trigger profiles_suspended before update of username, display_name, bio, avatar_path, cover_path,
  country, language, is_private on public.profiles
  for each row execute function private.refuse_suspended();

drop policy "velora envoyer dans son dossier" on storage.objects;
create policy "velora envoyer dans son dossier" on storage.objects for insert to authenticated
  with check (
    bucket_id in ('profile-images', 'post-media')
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not private.is_suspended((select auth.uid()))
  );
create policy "velora modérateur lire les photos signalées" on storage.objects for select to authenticated
  using (bucket_id = 'post-media' and (select private.is_moderator()) and private.is_reported_file(name));

-- Un contenu retiré ne compte plus ; le supprimer ensuite ne le décompte pas deux fois.
create or replace function private.count_posts() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  was integer := 0;
  is_now integer := 0;
begin
  if tg_op <> 'INSERT' then was := (old.removed_at is null)::integer; end if;
  if tg_op <> 'DELETE' then is_now := (new.removed_at is null)::integer; end if;
  if was <> is_now then
    update public.profiles set posts_count = posts_count + is_now - was
    where id = case when tg_op = 'DELETE' then old.author_id else new.author_id end;
  end if;
  return null;
end $$;
drop trigger posts_count on public.posts;
create trigger posts_count after insert or delete or update of removed_at on public.posts
  for each row execute function private.count_posts();

create or replace function private.count_comments() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  was integer := 0;
  is_now integer := 0;
begin
  if tg_op <> 'INSERT' then was := (old.removed_at is null)::integer; end if;
  if tg_op <> 'DELETE' then is_now := (new.removed_at is null)::integer; end if;
  if was <> is_now then
    update public.posts set comments_count = comments_count + is_now - was
    where id = case when tg_op = 'DELETE' then old.post_id else new.post_id end;
  end if;
  return null;
end $$;
drop trigger comments_count on public.comments;
create trigger comments_count after insert or delete or update of removed_at on public.comments
  for each row execute function private.count_comments();

-- -----------------------------------------------------------------------------
-- Fonctions appelables, réservées aux modérateurs
-- -----------------------------------------------------------------------------

-- Nombre de contenus à traiter (0 pour un membre ordinaire).
create function public.moderation_count() returns integer
language sql stable security definer set search_path = ''
as $$
  select case when private.is_moderator() then (
    select count(distinct coalesce(r.post_id, r.comment_id, r.profile_id))::integer
    from public.reports r where r.outcome is null
  ) else 0 end
$$;

-- Tout ce qu'affiche la page de modération, en une lecture.
-- L'identité de l'auteur d'un signalement n'est volontairement pas donnée.
create function public.moderation_overview() returns jsonb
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
    select r.post_id, r.comment_id, r.profile_id, count(*) as total,
      min(r.created_at) as first_at, array_agg(r.reason) as reasons
    from public.reports r where r.outcome is null
    group by r.post_id, r.comment_id, r.profile_id
    order by count(*) desc, min(r.created_at)
    limit 50
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'kind', case when o.post_id is not null then 'post' when o.comment_id is not null then 'comment' else 'profile' end,
    'id', coalesce(o.post_id, o.comment_id, o.profile_id),
    'reasons', o.reasons,
    'first_at', o.first_at,
    'removed', coalesce(p.removed_at, c.removed_at) is not null,
    'body', coalesce(p.body, c.body, a.bio),
    'media', coalesce((
      select jsonb_agg(jsonb_build_object('path', m.path, 'width', m.width, 'height', m.height, 'alt', m.alt) order by m.position)
      from public.post_media m where m.post_id = o.post_id), '[]'::jsonb),
    'author', jsonb_build_object('id', a.id, 'username', a.username, 'display_name', a.display_name,
      'avatar_path', a.avatar_path, 'is_verified', a.is_verified),
    'author_suspended', private.is_suspended(a.id),
    'author_removed', (select count(*) from private.moderation_log l where l.member_id = a.id and l.action in ('remove', 'suspend'))
  ) order by o.total desc, o.first_at), '[]'::jsonb)
  into queue
  from open_reports o
  left join public.posts p on p.id = o.post_id
  left join public.comments c on c.id = o.comment_id
  join public.profiles a on a.id = coalesce(p.author_id, c.author_id, o.profile_id);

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
        or exists (select 1 from public.comments c where c.id = l.target_id and c.removed_at is not null))
  ) order by l.id desc), '[]'::jsonb)
  into history
  from (select * from private.moderation_log order by id desc limit 50) l
  join public.profiles m on m.id = l.member_id
  left join public.profiles w on w.id = l.moderator_id;

  return jsonb_build_object('queue', queue, 'suspended', suspended, 'history', history);
end $$;

-- Applique une décision, ferme les signalements concernés et écrit le journal.
-- « suspend » sur une publication ou un commentaire retire aussi ce contenu.
create function public.moderate(
  p_kind text, p_id uuid, p_action text, p_reason text default null, p_days integer default null
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  member uuid;
  excerpt text;
  ends timestamptz;
begin
  if not private.is_moderator() then
    raise exception 'not_moderator' using errcode = '42501';
  end if;
  if p_kind = 'post' then
    select author_id, left(body, 300) into member, excerpt from public.posts where id = p_id for update;
  elsif p_kind = 'comment' then
    select author_id, left(body, 300) into member, excerpt from public.comments where id = p_id for update;
  elsif p_kind = 'profile' then
    select id, left(bio, 300) into member, excerpt from public.profiles where id = p_id;
  end if;
  if member is null then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
  if p_action is null
    or p_action not in ('dismiss', 'remove', 'restore', 'suspend', 'unsuspend')
    or (p_kind = 'profile' and p_action in ('remove', 'restore'))
    or (p_action in ('remove', 'suspend') and p_reason is null)
    or p_days not between 1 and 365 then
    raise exception 'invalid_action' using errcode = 'P0001';
  end if;
  -- Personne ne sanctionne un administrateur ; seul un administrateur sanctionne un modérateur.
  if p_action in ('remove', 'suspend') and (
    exists (select 1 from public.user_roles where user_id = member and role = 'admin')
    or (exists (select 1 from public.user_roles where user_id = member)
      and not exists (select 1 from public.user_roles where user_id = me and role = 'admin'))
  ) then
    raise exception 'protected_member' using errcode = 'P0001';
  end if;

  -- « Rien à signaler » ne touche pas au contenu ; « restore » le rend visible.
  if p_action in ('remove', 'suspend', 'restore') then
    if p_kind = 'post' then
      update public.posts set removed_at = case when p_action = 'restore' then null else coalesce(removed_at, now()) end where id = p_id;
    elsif p_kind = 'comment' then
      update public.comments set removed_at = case when p_action = 'restore' then null else coalesce(removed_at, now()) end where id = p_id;
    end if;
  end if;
  if p_action = 'suspend' then
    ends := now() + make_interval(days => p_days); -- vide si p_days est vide
    insert into public.suspensions (user_id, reason, until) values (member, p_reason, ends)
    on conflict (user_id) do update set reason = excluded.reason, until = excluded.until, created_at = now();
  elsif p_action = 'unsuspend' then
    delete from public.suspensions where user_id = member;
  end if;

  if p_action in ('dismiss', 'remove', 'suspend') then
    update public.reports set handled_at = now(),
      outcome = case p_action when 'dismiss' then 'dismissed' when 'remove' then 'removed' else 'suspended' end
    where outcome is null and (
      (p_kind = 'post' and post_id = p_id)
      or (p_kind = 'comment' and comment_id = p_id)
      or (p_kind = 'profile' and profile_id = p_id));
  end if;
  insert into private.moderation_log (moderator_id, member_id, kind, target_id, action, reason, until, excerpt)
  values (me, member, p_kind, p_id, p_action, p_reason, ends, coalesce(excerpt, ''));
end $$;

revoke execute on function public.moderation_count(), public.moderation_overview(),
  public.moderate(text, uuid, text, text, integer) from public, anon;
grant execute on function public.moderation_count(), public.moderation_overview(),
  public.moderate(text, uuid, text, text, integer) to authenticated;
