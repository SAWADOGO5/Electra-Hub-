-- Commentaires vocaux et stories (photo ou texte, visibles 24 heures).

-- Change une fonction existante sans la recopier ; s'arrête si elle n'est plus celle attendue.
create function private.patch_function(target regprocedure, changes text[]) returns void
language plpgsql set search_path = '' as $$
declare
  source text := pg_get_functiondef(target);
begin
  for i in 1 .. array_length(changes, 1) loop
    if position(changes[i][1] in source) = 0 then
      raise exception '% a changé : %', target, changes[i][1];
    end if;
    source := replace(source, changes[i][1], changes[i][2]);
  end loop;
  execute source;
end $$;
revoke all on function private.patch_function(regprocedure, text[]) from public;

-- 1. Commentaires vocaux ---------------------------------------------------------------
update storage.buckets set allowed_mime_types = array['image/jpeg', 'image/webp', 'audio/webm', 'audio/mp4'] where id = 'post-media';

alter table public.comments
  alter column body set default '',
  add column media_path text unique,
  add column media_seconds smallint check (media_seconds between 1 and 60),
  drop constraint comments_body_check,
  add constraint comments_body_check check (
    (media_path is null and media_seconds is null and char_length(btrim(body)) between 1 and 2000)
    or (media_path is not null and media_seconds is not null and body = ''));
grant select (media_path, media_seconds), insert (media_path, media_seconds) on public.comments to authenticated;

create function private.check_comment_voice() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.media_path !~ '\.(webm|m4a)$' or not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'post-media' and o.name = new.media_path and (storage.foldername(o.name))[1] = new.author_id::text
  ) then
    raise exception 'invalid_media' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function private.check_comment_voice() from public;
create trigger comments_voice before insert on public.comments
  for each row when (new.media_path is not null) execute function private.check_comment_voice();

-- La visibilité du commentaire décide de celle du fichier.
create policy "velora écouter les commentaires vocaux" on storage.objects for select to authenticated
  using (bucket_id = 'post-media' and exists (select 1 from public.comments c where c.media_path = objects.name));

-- 2. Stories ---------------------------------------------------------------------------
create table public.stories (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  visibility public.post_visibility not null check (visibility <> 'private'),
  body text not null default '' check (char_length(body) <= 300),
  -- Couleur de fond d'une story écrite ; vide pour une photo.
  color text check (color in ('gold', 'emerald', 'sapphire', 'ruby', 'amethyst', 'amber', 'turquoise')),
  media_path text unique,
  media_width integer check (media_width between 1 and 10000),
  media_height integer check (media_height between 1 and 10000),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  removed_at timestamptz,
  check ((media_path is not null and media_width is not null and media_height is not null and color is null)
    or (media_path is null and media_width is null and media_height is null and color is not null and btrim(body) <> ''))
);
create index stories_author_idx on public.stories (author_id, created_at);
create index stories_expires_idx on public.stories (expires_at);

create table public.story_views (
  story_id uuid not null references public.stories (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);
create index story_views_viewer_idx on public.story_views (viewer_id);

alter table public.stories enable row level security;
alter table public.story_views enable row level security;
revoke all on public.stories, public.story_views from anon, authenticated;
grant select, delete on public.stories to authenticated;
grant select on public.story_views to authenticated;
grant all on public.stories, public.story_views to service_role;

create policy "voir les stories du jour" on public.stories for select to authenticated
  using (expires_at > now() and private.can_view(author_id, visibility, removed_at, null));
create policy "supprimer sa story" on public.stories for delete to authenticated
  using (author_id = (select auth.uid()));
-- L'auteur sait qui a vu sa story ; chacun retrouve ce qu'il a vu.
create policy "vues de ses stories, et les siennes" on public.story_views for select to authenticated
  using (viewer_id = (select auth.uid())
    or exists (select 1 from public.stories s where s.id = story_id and s.author_id = (select auth.uid())));

create trigger stories_suspended before insert on public.stories
  for each row execute function private.refuse_suspended();

create policy "velora voir les photos des stories" on storage.objects for select to authenticated
  using (bucket_id = 'post-media' and exists (select 1 from public.stories s where s.media_path = objects.name));

create function public.create_story(p_body text, p_visibility public.post_visibility, p_color text default null, p_media jsonb default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  new_id uuid;
begin
  if me is null then
    raise exception 'not_authenticated' using errcode = '42501';
  elsif not exists (select 1 from public.profiles where id = me and username is not null) then
    raise exception 'profile_incomplete' using errcode = 'P0001';
  elsif p_media is null and btrim(coalesce(p_body, '')) = '' then
    raise exception 'empty_post' using errcode = 'P0001';
  elsif p_media is not null and (coalesce(p_media ->> 'path', '') !~ '\.(webp|jpg)$' or not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'post-media' and o.name = p_media ->> 'path' and (storage.foldername(o.name))[1] = me::text
  )) then
    raise exception 'invalid_media' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('story', 20, interval '1 day');
  insert into public.stories (author_id, visibility, body, color, media_path, media_width, media_height)
  values (me, p_visibility, btrim(coalesce(p_body, '')), case when p_media is null then coalesce(p_color, 'gold') end,
    p_media ->> 'path', (p_media ->> 'width')::integer, (p_media ->> 'height')::integer)
  returning id into new_id;
  return new_id;
end $$;

create function public.see_story(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.story_views (story_id, viewer_id)
  select s.id, (select auth.uid()) from public.stories s
  where s.id = p_id and s.author_id <> (select auth.uid()) and s.expires_at > now()
    and private.can_view(s.author_id, s.visibility, s.removed_at, null)
  on conflict do nothing
$$;

-- Une ligne par auteur : soi-même, puis les stories pas encore vues, les abonnements d'abord.
create function public.story_bar() returns table (
  id uuid, username text, display_name text, avatar_path text, is_verified boolean, unseen boolean
) language sql stable set search_path = '' as $$
  select a.id, a.username::text, a.display_name, a.avatar_path, a.is_verified, b.unseen
  from (
    select s.author_id, max(s.created_at) as latest,
      s.author_id <> (select auth.uid()) and bool_or(not exists (
        select 1 from public.story_views v where v.story_id = s.id and v.viewer_id = (select auth.uid()))) as unseen
    from public.stories s group by s.author_id
  ) b join public.profiles a on a.id = b.author_id
  order by a.id = (select auth.uid()) desc, b.unseen desc,
    exists (select 1 from public.follows f where f.follower_id = (select auth.uid()) and f.following_id = a.id and f.status = 'accepted') desc,
    b.latest desc
  limit 40
$$;
revoke all on function public.create_story(text, public.post_visibility, text, jsonb), public.see_story(uuid), public.story_bar() from public, anon;
grant execute on function public.create_story(text, public.post_visibility, text, jsonb), public.see_story(uuid), public.story_bar() to authenticated;

-- 3. Signalement et modération -----------------------------------------------------------
alter table public.reports
  add column story_id uuid references public.stories (id) on delete cascade,
  drop constraint reports_check,
  add constraint reports_check check (num_nonnulls(post_id, comment_id, profile_id, message_id, listing_id, review_id, story_id) = 1),
  add constraint reports_reporter_story_key unique (reporter_id, story_id);
create index reports_story_idx on public.reports (story_id);
grant select (story_id), insert (story_id) on public.reports to authenticated;
drop policy "signaler" on public.reports;
create policy "signaler" on public.reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and (post_id is null or exists (select 1 from public.posts p where p.id = post_id))
    and (comment_id is null or exists (select 1 from public.comments c where c.id = comment_id))
    and (profile_id is null or exists (select 1 from public.profiles m where m.id = profile_id))
    and (message_id is null or exists (select 1 from public.messages d
      where d.id = message_id and d.author_id <> (select auth.uid()) and d.deleted_at is null and d.event is null))
    and (listing_id is null or exists (select 1 from public.listings l where l.id = listing_id and l.seller_id <> (select auth.uid())))
    and (review_id is null or exists (select 1 from public.reviews v where v.id = review_id and v.author_id <> (select auth.uid())))
    and (story_id is null or exists (select 1 from public.stories s where s.id = story_id and s.author_id <> (select auth.uid())))
  );

create function private.report_story() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.forbidden_level(new.body) is not null and private.seems_selling(new.body) then
    insert into public.reports (story_id, reason, details) values (new.id, 'illegal', 'Détection automatique');
  end if;
  return null;
end $$;
revoke all on function private.report_story() from public;
create trigger stories_report after insert on public.stories for each row execute function private.report_story();

create or replace function private.is_reported_file(file text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.post_media m join public.reports r on r.post_id = m.post_id where m.path = file)
    or exists (select 1 from public.listing_media m join public.reports r on r.listing_id = m.listing_id where m.path = file)
    or exists (select 1 from public.comments c join public.reports r on r.comment_id = c.id where c.media_path = file)
    or exists (select 1 from public.stories s join public.reports r on r.story_id = s.id where s.media_path = file)
$$;

select private.patch_function('public.moderation_count()', array[
  ['r.review_id, r.profile_id', 'r.review_id, r.story_id, r.profile_id']]);
select private.patch_function('public.moderation_overview()', array[
  ['r.listing_id, r.review_id, count(*)', 'r.listing_id, r.review_id, r.story_id, count(*)'],
  ['r.message_id, r.listing_id, r.review_id
', 'r.message_id, r.listing_id, r.review_id, r.story_id
'],
  ['then ''review'' else', 'then ''review'' when o.story_id is not null then ''story'' else'],
  ['o.review_id, o.profile_id)', 'o.review_id, o.story_id, o.profile_id)'],
  ['l.removed_at, v.removed_at)', 'l.removed_at, v.removed_at, t.removed_at)'],
  ['private.review_text(v), a.bio)', 'private.review_text(v), t.body, a.bio)'],
  ['from public.listing_media where listing_id = o.listing_id) m',
   'from public.listing_media where listing_id = o.listing_id
        union all select c.media_path, null, null, '''', 0 where c.media_path is not null
        union all select t.media_path, t.media_width, t.media_height, '''', 0 where t.media_path is not null) m'],
  ['left join public.reviews v on v.id = o.review_id', 'left join public.reviews v on v.id = o.review_id
  left join public.stories t on t.id = o.story_id'],
  ['v.author_id, o.profile_id)', 'v.author_id, t.author_id, o.profile_id)'],
  ['or exists (select 1 from public.reviews v where v.id = l.target_id and v.removed_at is not null)',
   'or exists (select 1 from public.reviews v where v.id = l.target_id and v.removed_at is not null)
        or exists (select 1 from public.stories s where s.id = l.target_id and s.removed_at is not null)']]);
select private.patch_function('public.moderate(text, uuid, text, text, integer)', array[
  ['  elsif p_kind = ''profile'' then
    select id', '  elsif p_kind = ''story'' then
    select author_id, body into member, excerpt from public.stories where id = p_id for update;
  elsif p_kind = ''profile'' then
    select id'],
  ['    elsif p_kind = ''review'' then
      update', '    elsif p_kind = ''story'' then
      update public.stories set removed_at = case when p_action = ''restore'' then null else coalesce(removed_at, now()) end where id = p_id;
    elsif p_kind = ''review'' then
      update'],
  ['or (p_kind = ''review'' and review_id = p_id)', 'or (p_kind = ''review'' and review_id = p_id)
      or (p_kind = ''story'' and story_id = p_id)']]);

-- 4. Nettoyage de chaque nuit ---------------------------------------------------------------
-- Efface les stories passées (sauf signalement à traiter), puis liste les fichiers qui ne servent plus à rien.
-- IMPORTANT : toute nouvelle table qui utilise « post-media » doit être ajoutée ici, sinon ses fichiers seraient effacés.
create function public.media_cleanup(p_secret text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_push_secret(p_secret);
  delete from public.stories s where s.expires_at < now()
    and not exists (select 1 from public.reports r where r.story_id = s.id and r.outcome is null);
  return (select coalesce(jsonb_agg(o.name), '[]'::jsonb) from (
    select o.name from storage.objects o
    where o.bucket_id = 'post-media' and o.created_at < now() - interval '1 day'
      and not exists (select 1 from public.post_media where path = o.name)
      and not exists (select 1 from public.listing_media where path = o.name)
      and not exists (select 1 from public.comments where media_path = o.name)
      and not exists (select 1 from public.stories where media_path = o.name)
    order by o.created_at limit 500) o);
end $$;
revoke all on function public.media_cleanup(text) from public, anon, authenticated;
grant execute on function public.media_cleanup(text) to service_role;
