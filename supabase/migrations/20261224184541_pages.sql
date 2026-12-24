-- Pages : un membre publie au nom d'un commerce, d'un artiste, d'une association…
-- « author_id » reste le membre qui publie ; « page_id » dit au nom de quelle page.

create table public.pages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60 and name = btrim(name)),
  category text not null check (category in ('shop', 'food', 'creator', 'media', 'sport', 'association', 'education', 'service', 'company', 'community', 'other')),
  bio text not null default '' check (char_length(bio) <= 300),
  avatar_path text, -- fichier public de « profile-images », dans le dossier du propriétaire
  cover_path text,
  followers_count integer not null default 0,
  posts_count integer not null default 0,
  search_text text not null default '',
  removed_at timestamptz,
  created_at timestamptz not null default now()
);
create index pages_owner_idx on public.pages (owner_id);
create index pages_search_idx on public.pages using gin (search_text extensions.gin_trgm_ops);

create table public.page_followers (
  page_id uuid not null references public.pages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, page_id)
);
create index page_followers_page_idx on public.page_followers (page_id);

alter table public.pages enable row level security;
alter table public.page_followers enable row level security;
revoke all on public.pages, public.page_followers from anon, authenticated;
grant select on public.pages to authenticated;
grant insert (owner_id, name, category, bio) on public.pages to authenticated;
grant update (name, category, bio, avatar_path, cover_path) on public.pages to authenticated;
grant delete on public.pages to authenticated;
grant select, delete on public.page_followers to authenticated;
grant insert (page_id, user_id) on public.page_followers to authenticated;

create policy "voir les pages" on public.pages for select to authenticated
  using (owner_id = (select auth.uid()) or (removed_at is null and not private.is_suspended(owner_id) and not private.is_blocked(owner_id)));
create policy "créer sa page" on public.pages for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "modifier sa page" on public.pages for update to authenticated
  using (owner_id = (select auth.uid()) and removed_at is null) with check (owner_id = (select auth.uid()));
create policy "supprimer sa page" on public.pages for delete to authenticated using (owner_id = (select auth.uid()));

-- Chacun ne voit que ses propres abonnements ; la page n'affiche qu'un nombre.
create policy "voir ses abonnements aux pages" on public.page_followers for select to authenticated using (user_id = (select auth.uid()));
create policy "suivre une page" on public.page_followers for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.pages p where p.id = page_id and p.owner_id <> (select auth.uid())));
create policy "ne plus suivre une page" on public.page_followers for delete to authenticated using (user_id = (select auth.uid()));

create function private.before_page_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  file text;
begin
  if tg_op = 'INSERT' then
    -- Verrou : deux demandes au même instant ne dépassent pas la limite.
    perform 1 from public.profiles where id = new.owner_id and username is not null for update;
    if not found then
      raise exception 'profile_incomplete' using errcode = 'P0001';
    elsif (select count(*) from public.pages where owner_id = new.owner_id) >= 5 then
      raise exception 'too_many_pages' using errcode = 'P0001';
    end if;
  end if;
  new.search_text := private.normalize(new.name);
  -- Personne ne se fait passer pour l'équipe.
  if (tg_op = 'INSERT' or new.name <> old.name) and new.search_text ~ 'velora' and not private.is_admin() then
    raise exception 'name_reserved' using errcode = 'P0001';
  end if;
  foreach file in array array[new.avatar_path, new.cover_path] loop
    if file is not null and (tg_op = 'INSERT' or (file is distinct from old.avatar_path and file is distinct from old.cover_path)) and not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'profile-images' and o.name = file and (storage.foldername(o.name))[1] = new.owner_id::text
    ) then
      raise exception 'invalid_media' using errcode = 'P0001';
    end if;
  end loop;
  return new;
end $$;
create trigger pages_suspended before insert or update of name, category, bio, avatar_path, cover_path on public.pages
  for each row execute function private.refuse_suspended();
create trigger pages_before_write before insert or update of name, category, bio, avatar_path, cover_path on public.pages
  for each row execute function private.before_page_write();
create trigger pages_rate before insert on public.pages for each row execute function private.rate_limit_trigger('page', '10', '1 day');
create trigger pages_edit_rate before update of name, category, bio, avatar_path, cover_path on public.pages
  for each row execute function private.rate_limit_trigger('page_edit', '60', '1 hour');
create trigger page_followers_suspended before insert on public.page_followers for each row execute function private.refuse_suspended();
create trigger page_followers_rate before insert on public.page_followers for each row execute function private.rate_limit_trigger('follow', '100', '1 hour');

create function private.count_page_followers() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.pages set followers_count = greatest(0, followers_count + case tg_op when 'INSERT' then 1 else -1 end)
  where id = case tg_op when 'INSERT' then new.page_id else old.page_id end;
  return null;
end $$;
create trigger page_followers_count after insert or delete on public.page_followers for each row execute function private.count_page_followers();

-- Bloquer quelqu'un arrête aussi les abonnements entre leurs pages.
create function private.unfollow_pages_on_block() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.page_followers f using public.pages p
  where p.id = f.page_id and ((f.user_id = new.blocker_id and p.owner_id = new.blocked_id) or (f.user_id = new.blocked_id and p.owner_id = new.blocker_id));
  return null;
end $$;
create trigger blocks_unfollow_pages after insert on public.blocks for each row execute function private.unfollow_pages_on_block();
revoke all on function private.before_page_write(), private.count_page_followers(), private.unfollow_pages_on_block() from public;

create function public.search_pages(p_query text) returns setof public.pages
language sql stable set search_path = '' as $$
  with q as (
    select replace(replace(replace(private.normalize(btrim(p_query)), '\', '\\'), '%', '\%'), '_', '\_') as term
  )
  select p.* from public.pages p, q
  where char_length(q.term) > 0 and p.removed_at is null and p.search_text like '%' || q.term || '%'
  order by (p.search_text like q.term || '%') desc, p.followers_count desc, p.name, p.id
  limit 20
$$;
revoke all on function public.search_pages(text) from public, anon;
grant execute on function public.search_pages(text) to authenticated;

-- Publications d'une page ------------------------------------------------------
alter table public.posts
  add column page_id uuid references public.pages (id) on delete cascade,
  add constraint posts_page_public check (page_id is null or visibility = 'public');
create index posts_page_idx on public.posts (page_id, created_at desc, id desc) where page_id is not null;
grant select (page_id) on public.posts to authenticated;

-- Une page est publique, même si le compte de son propriétaire est privé.
create function private.can_view(author uuid, visibility public.post_visibility, removed_at timestamptz, trashed_at timestamptz, page uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.can_view(author, visibility, removed_at, trashed_at)
    or (page is not null and removed_at is null and trashed_at is null and not private.is_suspended(author) and not private.is_blocked(author))
$$;
revoke all on function private.can_view(uuid, public.post_visibility, timestamptz, timestamptz, uuid) from public;
grant execute on function private.can_view(uuid, public.post_visibility, timestamptz, timestamptz, uuid) to authenticated;
alter policy "voir les publications autorisées" on public.posts using (private.can_view(author_id, visibility, removed_at, trashed_at, page_id));

select private.patch_function('private.is_public_post(uuid)', array[['not a.is_private', '(p.page_id is not null or not a.is_private)']]);
select private.patch_function('public.record_post_views(uuid[])', array[['p.trashed_at)', 'p.trashed_at, p.page_id)']]);
select private.patch_function('public.next_sponsored()', array[['p.trashed_at)', 'p.trashed_at, p.page_id)']]);
select private.patch_function('public.record_sponsored_view(uuid)', array[['p.trashed_at)', 'p.trashed_at, p.page_id)']]);

-- « Mes abonnés » veut dire, pour une page, les abonnés de la page.
select private.patch_function('private.can_comment(uuid)', array[
  ['(p.comments_from = ''followers'' and exists (', '(p.comments_from = ''followers'' and p.page_id is not null and exists (
        select 1 from public.page_followers g where g.user_id = (select auth.uid()) and g.page_id = p.page_id))
      or (p.comments_from = ''followers'' and p.page_id is null and exists (']]);

-- Le nouveau paramètre crée une seconde fonction : l'ancienne est retirée ensuite.
select private.patch_function('public.create_post(text, public.post_visibility, jsonb, text, uuid, text)', array[
  ['p_link text DEFAULT NULL::text)', 'p_link text DEFAULT NULL::text, p_page uuid DEFAULT NULL::uuid)'],
  ['original.trashed_at)', 'original.trashed_at, original.page_id)'],
  ['  if jsonb_typeof(p_media) is distinct', '  if p_page is not null and not exists (select 1 from public.pages where id = p_page and owner_id = me and removed_at is null) then
    raise exception ''page_gone'' using errcode = ''P0001'';
  end if;
  if jsonb_typeof(p_media) is distinct'],
  ['link_title, link_source)', 'link_title, link_source, page_id)'],
  ['p_visibility, coalesce', 'case when p_page is null then p_visibility else ''public'' end, coalesce'],
  ['article.source)', 'article.source, p_page)']]);
drop function public.create_post(text, public.post_visibility, jsonb, text, uuid, text);
revoke all on function public.create_post(text, public.post_visibility, jsonb, text, uuid, text, uuid) from public, anon;
grant execute on function public.create_post(text, public.post_visibility, jsonb, text, uuid, text, uuid) to authenticated;

select private.patch_function('public.edit_post(uuid, text, public.post_visibility, text, jsonb)', array[
  ['visibility = p_visibility', 'visibility = case when p.page_id is null then p_visibility else ''public'' end']]);

select private.patch_function('public.feed(text, timestamptz, uuid, integer)', array[
  ['p.author_id = (select auth.uid()) or p.author_id in (', 'p.page_id in (select g.page_id from public.page_followers g where g.user_id = (select auth.uid()))
        or p.author_id = (select auth.uid()) or p.page_id is null and p.author_id in (']]);

-- Un épinglage pour le profil, et un pour chaque page.
drop index public.posts_pinned_idx;
create unique index posts_pinned_idx on public.posts (author_id, coalesce(page_id, author_id)) where pinned_at is not null;
select private.patch_function('public.pin_post(uuid, boolean)', array[
  ['pinned_at is not null and (p_pinned', 'pinned_at is not null
    and page_id is not distinct from (select page_id from public.posts where id = p_id) and (p_pinned']]);

select private.patch_function('private.count_posts()', array[
  ['if was <> is_now then', 'if was <> is_now and (case when tg_op = ''DELETE'' then old.page_id else new.page_id end) is not null then
    update public.pages set posts_count = greatest(0, posts_count + is_now - was)
    where id = case when tg_op = ''DELETE'' then old.page_id else new.page_id end;
  elsif was <> is_now then']]);

-- Modération -------------------------------------------------------------------
alter table public.reports
  add column page_id uuid references public.pages (id) on delete cascade,
  drop constraint reports_check,
  add constraint reports_check check (num_nonnulls(post_id, comment_id, profile_id, message_id, listing_id, review_id, story_id, page_id) = 1),
  add constraint reports_reporter_page_key unique (reporter_id, page_id);
create index reports_page_idx on public.reports (page_id);
grant select (page_id), insert (page_id) on public.reports to authenticated;
create policy "signaler une page visible" on public.reports as restrictive for insert to authenticated
  with check (page_id is null or exists (select 1 from public.pages p where p.id = page_id and p.owner_id <> (select auth.uid())));

create function private.report_page() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.forbidden_level(new.name || ' ' || new.bio) is not null and private.seems_selling(new.name || ' ' || new.bio)
    and not exists (select 1 from public.reports where page_id = new.id and reporter_id is null and outcome is null) then
    insert into public.reports (page_id, reason, details) values (new.id, 'illegal', 'Détection automatique');
  end if;
  return null;
end $$;
revoke all on function private.report_page() from public;
create trigger pages_report after insert or update of name, bio on public.pages for each row execute function private.report_page();

select private.patch_function('private.post_text(public.posts)', array[
  ['concat_ws(E''\n'', ', 'concat_ws(E''\n'', (select ''Page : '' || g.name from public.pages g where g.id = p.page_id), ']]);

select private.patch_function('public.moderation_count()', array[['r.story_id, r.profile_id', 'r.story_id, r.page_id, r.profile_id']]);

select private.patch_function('public.moderation_overview()', array[
  ['r.review_id, r.story_id', 'r.review_id, r.story_id, r.page_id'],
  ['when o.story_id is not null then ''story''', 'when o.story_id is not null then ''story'' when o.page_id is not null then ''page'''],
  ['o.review_id, o.story_id, o.profile_id', 'o.review_id, o.story_id, o.page_id, o.profile_id'],
  ['v.removed_at, t.removed_at)', 'v.removed_at, t.removed_at, g.removed_at)'],
  ['private.review_text(v), t.body, a.bio)', 'private.review_text(v), t.body, g.name || E''\n'' || g.bio, a.bio)'],
  ['where t.media_path is not null) m)', 'where t.media_path is not null
        union all select x.path, null, null, '''', x.place from (values (g.avatar_path, 0), (g.cover_path, 1)) x (path, place) where x.path is not null) m)'],
  ['left join public.stories t on t.id = o.story_id', 'left join public.stories t on t.id = o.story_id
  left join public.pages g on g.id = o.page_id'],
  ['v.author_id, t.author_id, o.profile_id', 'v.author_id, t.author_id, g.owner_id, o.profile_id'],
  ['s.id = l.target_id and s.removed_at is not null)', 's.id = l.target_id and s.removed_at is not null)
        or exists (select 1 from public.pages g where g.id = l.target_id and g.removed_at is not null)']]);

-- Retirer une page retire ses publications, à la même date : la rétablir rend celles-là, et pas les autres.
select private.patch_function('public.moderate(text, uuid, text, text, integer)', array[
  ['  elsif p_kind = ''profile'' then
    select id', '  elsif p_kind = ''page'' then
    select owner_id, left(name || E''\n'' || bio, 300) into member, excerpt from public.pages where id = p_id for update;
  elsif p_kind = ''profile'' then
    select id'],
  ['    elsif p_kind = ''review'' then
      update', '    elsif p_kind = ''page'' and p_action = ''restore'' then
      update public.posts set removed_at = null where page_id = p_id and removed_at = (select g.removed_at from public.pages g where g.id = p_id);
      update public.pages set removed_at = null where id = p_id;
    elsif p_kind = ''page'' then
      update public.pages set removed_at = coalesce(removed_at, now()) where id = p_id;
      update public.posts set removed_at = (select g.removed_at from public.pages g where g.id = p_id) where page_id = p_id and removed_at is null;
    elsif p_kind = ''review'' then
      update'],
  ['or (p_kind = ''profile'' and profile_id = p_id)', 'or (p_kind = ''page'' and page_id = p_id)
      or (p_kind = ''profile'' and profile_id = p_id)']]);
