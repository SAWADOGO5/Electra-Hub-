-- Réels : une publication dont la seule image est l'aperçu d'une vidéo de 60 secondes au plus.
-- J'aime, commentaires, partages, corbeille, visibilité et modération sont ceux des publications.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-videos', 'post-videos', false, 26214400, array['video/mp4', 'video/webm'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

alter table public.post_media
  add column video_path text unique,
  add column video_seconds smallint check (video_seconds between 1 and 60),
  add constraint post_media_video_check check (num_nonnulls(video_path, video_seconds) in (0, 2));
grant select (video_path, video_seconds) on public.post_media to authenticated;

-- La place est comptée : 10 vidéos par membre et par jour, même sans les publier.
create function private.can_upload_video() returns boolean
language sql stable security definer set search_path = '' as $$
  select not private.is_suspended((select auth.uid())) and (
    select count(*) from storage.objects o
    where o.bucket_id = 'post-videos' and (storage.foldername(o.name))[1] = (select auth.uid())::text
      and o.created_at > now() - interval '1 day') < 10
$$;
revoke all on function private.can_upload_video() from public;
grant execute on function private.can_upload_video() to authenticated;

create policy "velora envoyer ses vidéos" on storage.objects for insert to authenticated
  with check (bucket_id = 'post-videos' and (storage.foldername(name))[1] = (select auth.uid())::text and private.can_upload_video());
create policy "velora supprimer ses vidéos" on storage.objects for delete to authenticated
  using (bucket_id = 'post-videos' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- La visibilité de la publication décide de celle de la vidéo.
create policy "velora lire les vidéos" on storage.objects for select to authenticated
  using (bucket_id = 'post-videos' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.post_media m where m.video_path = objects.name)
    or ((select private.is_moderator()) and private.is_reported_file(name))));

select private.patch_function('private.is_reported_file(text)', array[
  ['where m.path = file)
    or exists (select 1 from public.listing_media', 'where file in (m.path, m.video_path))
    or exists (select 1 from public.listing_media']]);

select private.patch_function('public.create_post(text, public.post_visibility, jsonb, text, uuid, text)', array[
  ['    insert into public.post_media (post_id, position, path, width, height, alt)', '    if item ? ''video'' then
      if jsonb_array_length(p_media) <> 1 or original.id is not null or article.url is not null
        or coalesce(item ->> ''video'', '''') !~ ''\.(mp4|webm)$'' or not exists (
          select 1 from storage.objects o
          where o.bucket_id = ''post-videos'' and o.name = item ->> ''video'' and (storage.foldername(o.name))[1] = me::text
        ) or exists (select 1 from public.post_media where video_path = item ->> ''video'') then
        raise exception ''invalid_media'' using errcode = ''P0001'';
      end if;
    end if;
    insert into public.post_media (post_id, position, path, width, height, alt, video_path, video_seconds)'],
  ['coalesce(item ->> ''alt'', ''''));', 'coalesce(item ->> ''alt'', ''''), item ->> ''video'', (item ->> ''seconds'')::smallint);']]);

-- Le texte d'un réel se modifie, pas sa vidéo.
select private.patch_function('public.edit_post(uuid, text, public.post_visibility, text, jsonb)', array[
  ['    if jsonb_typeof(p_media) <> ''array''', '    if exists (select 1 from public.post_media where post_id = p_id and video_path is not null) or jsonb_typeof(p_media) <> ''array''']]);

select private.patch_function('public.feed(text, timestamptz, uuid, integer)', array[
  ['      else p.visibility', '      when ''reels'' then p.visibility <> ''private'' and exists (
        select 1 from public.post_media m where m.post_id = p.id and m.video_path is not null)
      else p.visibility']]);

select private.patch_function('public.moderation_overview()', array[
  ['        union all select c.media_path, null', '        union all select video_path, width, height, ''Vidéo'', 9 from public.post_media where post_id = o.post_id and video_path is not null
        union all select c.media_path, null']]);

drop function public.media_cleanup(text);
-- Efface les stories passées (sauf signalement à traiter), puis liste, par espace, les fichiers qui ne servent plus à rien.
-- IMPORTANT : toute nouvelle table qui utilise ces espaces doit être ajoutée ici, sinon ses fichiers seraient effacés.
create function public.media_cleanup(p_secret text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_push_secret(p_secret);
  delete from public.stories s where s.expires_at < now()
    and not exists (select 1 from public.reports r where r.story_id = s.id and r.outcome is null);
  return (select coalesce(jsonb_object_agg(f.bucket_id, f.names), '{}'::jsonb) from (
    select o.bucket_id, jsonb_agg(o.name) as names from (
      select o.bucket_id, o.name from storage.objects o
      where o.bucket_id in ('post-media', 'post-videos') and o.created_at < now() - interval '1 day'
        and not exists (select 1 from public.post_media where o.name in (path, video_path))
        and not exists (select 1 from public.listing_media where path = o.name)
        and not exists (select 1 from public.comments where media_path = o.name)
        and not exists (select 1 from public.stories where media_path = o.name)
      order by o.created_at limit 500) o
    group by o.bucket_id) f);
end $$;
revoke all on function public.media_cleanup(text) from public, anon, authenticated;
grant execute on function public.media_cleanup(text) to service_role;
