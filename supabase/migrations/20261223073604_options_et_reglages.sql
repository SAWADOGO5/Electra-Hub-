-- Options d'une publication (modifier, partager, épingler, commentaires, corbeille)
-- et réglages du compte enregistrés dans la base.

-- 1. Publications -----------------------------------------------------------------
alter table public.posts
  add column edited_at timestamptz,
  add column pinned_at timestamptz,
  add column trashed_at timestamptz,
  add column comments_from text not null default 'everyone' check (comments_from in ('everyone', 'followers', 'nobody')),
  add column shares_count integer not null default 0,
  -- Partage : « is_share » reste vrai si l'original disparaît, pour pouvoir le dire.
  add column is_share boolean not null default false,
  add column shared_post_id uuid references public.posts (id) on delete set null,
  add column link_url text check (char_length(link_url) <= 1000 and link_url like 'https://%'),
  add column link_title text,
  add column link_source text,
  add check (shared_post_id is null or is_share),
  add check (link_url is null or (not is_share and link_title is not null and link_source is not null));

create unique index posts_pinned_idx on public.posts (author_id) where pinned_at is not null;
create index posts_trashed_idx on public.posts (trashed_at) where trashed_at is not null;
create index posts_shared_idx on public.posts (shared_post_id) where shared_post_id is not null;

grant select (edited_at, pinned_at, trashed_at, comments_from, shares_count, is_share, shared_post_id, link_url, link_title, link_source)
  on public.posts to authenticated;
grant update (comments_from) on public.posts to authenticated;

drop trigger posts_suspended on public.posts;
create trigger posts_suspended before insert or update of visibility, comments_from, body on public.posts
  for each row execute function private.refuse_suspended();

-- L'unique règle de visibilité : une publication dans la corbeille n'existe que pour son auteur.
create function private.can_view(author uuid, visibility public.post_visibility, removed_at timestamptz, trashed_at timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select author = (select auth.uid())
    or (
      visibility <> 'private'
      and removed_at is null
      and trashed_at is null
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
revoke all on function private.can_view(uuid, public.post_visibility, timestamptz, timestamptz) from public;
grant execute on function private.can_view(uuid, public.post_visibility, timestamptz, timestamptz) to authenticated;
drop policy "voir les publications autorisées" on public.posts;
create policy "voir les publications autorisées" on public.posts for select to authenticated
  using (private.can_view(author_id, visibility, removed_at, trashed_at));

-- Visible par tout le monde, sur un compte public : condition pour être partagée.
create function private.is_public_post(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.posts p join public.profiles a on a.id = p.author_id
    where p.id = target and p.visibility = 'public' and p.removed_at is null and p.trashed_at is null
      and not a.is_private and not private.is_suspended(a.id)
  )
$$;
revoke all on function private.is_public_post(uuid) from public;

-- On ne paie pas pour mettre en avant le contenu de quelqu'un d'autre.
create or replace function private.can_sponsor(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_public_post(target)
    and exists (select 1 from public.posts where id = target and not is_share and link_url is null)
$$;

create or replace function public.next_sponsored() returns table (sponsorship_id uuid, post_id uuid)
language sql security definer set search_path = '' as $$
  select s.id, s.post_id
  from public.sponsorships s
  join public.posts p on p.id = s.post_id
  left join private.sponsored_views v on v.sponsorship_id = s.id and v.user_id = (select auth.uid())
  where s.status = 'active' and s.ends_at > now()
    and s.user_id <> (select auth.uid())
    and private.can_sponsor(p.id)
    and private.can_view(p.author_id, p.visibility, p.removed_at, p.trashed_at)
    and (s.country is null or s.country = (
      select me.country from public.profiles me join public.profile_private pp on pp.user_id = me.id
      where me.id = (select auth.uid()) and pp.ads_by_country))
  order by v.seen_at nulls first, random()
  limit 1
$$;

create or replace function public.record_sponsored_view(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  first_time boolean;
begin
  if not exists (
    select 1 from public.sponsorships s join public.posts p on p.id = s.post_id
    where s.id = p_id and s.status = 'active' and s.ends_at > now() and s.user_id <> auth.uid()
      and private.can_view(p.author_id, p.visibility, p.removed_at, p.trashed_at)
  ) then
    return;
  end if;
  insert into private.sponsored_views as v (sponsorship_id, user_id) values (p_id, auth.uid())
  on conflict (sponsorship_id, user_id) do update set seen_at = now()
  returning (xmax = 0) into first_time;
  if first_time then
    update public.sponsorships set reach = reach + 1 where id = p_id;
  end if;
end $$;
drop function private.can_view(uuid, public.post_visibility, timestamptz);

create or replace function public.feed(p_mode text default 'discover', p_before timestamptz default null, p_before_id uuid default null, p_limit integer default 10)
returns setof public.posts language sql stable set search_path = '' as $$
  select p.* from public.posts p
  where p.trashed_at is null
    and (p_before is null or (p.created_at, p.id) < (p_before, p_before_id))
    and case p_mode
      when 'following' then p.author_id = (select auth.uid()) or p.author_id in (
        select f.following_id from public.follows f
        where f.follower_id = (select auth.uid()) and f.status = 'accepted')
      else p.visibility = 'public'
    end
  order by p.created_at desc, p.id desc
  limit least(greatest(p_limit, 1), 30)
$$;

-- Original d'un partage : vide s'il a disparu ou si le lecteur n'a pas le droit de le voir (RLS).
create function public.original(public.posts) returns setof public.posts rows 1
language sql stable set search_path = '' as $$
  select o.* from public.posts o where o.id = $1.shared_post_id and o.trashed_at is null
$$;
revoke all on function public.original(public.posts) from public, anon;
grant execute on function public.original(public.posts) to authenticated;

-- 2. Qui peut commenter -------------------------------------------------------------
create function private.can_comment(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.posts p
    where p.id = target and p.trashed_at is null and (
      p.author_id = (select auth.uid())
      or p.comments_from = 'everyone'
      or (p.comments_from = 'followers' and exists (
        select 1 from public.follows f
        where f.follower_id = (select auth.uid()) and f.following_id = p.author_id and f.status = 'accepted'))
    )
  )
$$;
revoke all on function private.can_comment(uuid) from public;
grant execute on function private.can_comment(uuid) to authenticated;
create policy "respecter le choix de l'auteur" on public.comments as restrictive for insert to authenticated
  with check (private.can_comment(post_id));

create function public.can_comment(p public.posts) returns boolean
language sql stable set search_path = '' as $$ select private.can_comment(p.id) $$;
revoke all on function public.can_comment(public.posts) from public, anon;
grant execute on function public.can_comment(public.posts) to authenticated;

-- 3. Publier et partager --------------------------------------------------------------
drop function public.create_post(text, public.post_visibility, jsonb);
create function public.create_post(
  p_body text, p_visibility public.post_visibility, p_media jsonb default '[]',
  p_comments text default 'everyone', p_shared uuid default null, p_link text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  new_id uuid;
  item jsonb;
  idx integer := 0;
  original public.posts;
  article public.news;
begin
  if me is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = me and username is not null) then
    raise exception 'profile_incomplete' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_media) is distinct from 'array' or jsonb_array_length(p_media) > 4 then
    raise exception 'invalid_media' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_body, ''))) = 0 and jsonb_array_length(p_media) = 0 and p_shared is null and p_link is null then
    raise exception 'empty_post' using errcode = 'P0001';
  end if;
  if p_shared is not null then
    select * into original from public.posts where id = p_shared;
    -- Partager un partage renvoie toujours à l'original, pour ne pas l'attribuer à un autre.
    if original.is_share then
      select * into original from public.posts where id = original.shared_post_id;
    end if;
    if original.id is null or not private.is_public_post(original.id)
      or not private.can_view(original.author_id, original.visibility, original.removed_at, original.trashed_at) then
      raise exception 'not_shareable' using errcode = 'P0001';
    end if;
  elsif p_link is not null then
    -- Le titre et le média viennent de la base : personne ne peut inventer une actualité.
    select * into article from public.news where url = p_link;
    if article.url is null then
      raise exception 'news_gone' using errcode = 'P0001';
    end if;
  end if;
  perform private.enforce_rate_limit('post', 20, interval '1 hour');

  insert into public.posts (author_id, body, visibility, comments_from, is_share, shared_post_id, link_url, link_title, link_source)
  values (me, btrim(coalesce(p_body, '')), p_visibility, coalesce(p_comments, 'everyone'), original.id is not null, original.id,
    article.url, article.title, article.source)
  returning id into new_id;

  for item in select value from jsonb_array_elements(p_media) loop
    -- Le fichier doit exister et appartenir au membre.
    if not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'post-media' and o.name = item ->> 'path'
        and (storage.foldername(o.name))[1] = me::text
    ) then
      raise exception 'invalid_media' using errcode = 'P0001';
    end if;
    insert into public.post_media (post_id, position, path, width, height, alt)
    values (new_id, idx, item ->> 'path', (item ->> 'width')::integer, (item ->> 'height')::integer,
            coalesce(item ->> 'alt', ''));
    idx := idx + 1;
  end loop;
  return new_id;
end $$;
revoke all on function public.create_post(text, public.post_visibility, jsonb, text, uuid, text) from public, anon;
grant execute on function public.create_post(text, public.post_visibility, jsonb, text, uuid, text) to authenticated;

create function private.after_share() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  was integer := 0;
  is_now integer := 0;
begin
  if tg_op <> 'INSERT' then was := (old.shared_post_id is not null and old.removed_at is null and old.trashed_at is null)::integer; end if;
  if tg_op <> 'DELETE' then is_now := (new.shared_post_id is not null and new.removed_at is null and new.trashed_at is null)::integer; end if;
  if was <> is_now then
    update public.posts set shares_count = greatest(0, shares_count + is_now - was)
    where id = case when tg_op = 'DELETE' then old.shared_post_id else new.shared_post_id end;
  end if;
  -- L'auteur n'est prévenu que d'un partage qu'il peut ouvrir.
  if tg_op = 'INSERT' and is_now = 1 and private.is_public_post(new.id) then
    perform private.notify((select author_id from public.posts where id = new.shared_post_id), new.author_id, 'share', new.id);
  end if;
  return null;
end $$;
revoke all on function private.after_share() from public;
create trigger posts_share after insert or delete or update of removed_at, trashed_at on public.posts
  for each row execute function private.after_share();

-- 4. Modifier, épingler, corbeille ----------------------------------------------------
create function public.edit_post(p_id uuid, p_body text, p_visibility public.post_visibility, p_comments text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  p public.posts;
  new_body text := btrim(coalesce(p_body, ''));
begin
  select * into p from public.posts where id = p_id and author_id = me and trashed_at is null for update;
  if p.id is null then
    raise exception 'content_gone' using errcode = 'P0001';
  elsif p.removed_at is not null then
    raise exception 'post_removed' using errcode = 'P0001';
  elsif new_body = '' and not p.is_share and p.link_url is null
    and not exists (select 1 from public.post_media where post_id = p_id) then
    raise exception 'empty_post' using errcode = 'P0001';
  -- Une publicité est validée pour son texte : il ne change plus ensuite.
  elsif new_body <> p.body and exists (
    select 1 from public.sponsorships s
    where s.post_id = p_id and (s.status in ('pending', 'awaiting_payment') or (s.status = 'active' and s.ends_at > now()))
  ) then
    raise exception 'sponsored_locked' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('edit', 30, interval '10 minutes');
  update public.posts set body = new_body, visibility = p_visibility, comments_from = p_comments,
    edited_at = case when new_body <> p.body then now() else edited_at end
  where id = p_id;
end $$;

create function public.pin_post(p_id uuid, p_pinned boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.profiles where id = auth.uid() for update; -- un seul épinglage à la fois
  if not exists (select 1 from public.posts where id = p_id and author_id = auth.uid() and trashed_at is null and removed_at is null) then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
  update public.posts set pinned_at = null where author_id = auth.uid() and pinned_at is not null and (p_pinned or id = p_id);
  if p_pinned then
    update public.posts set pinned_at = now() where id = p_id;
  end if;
end $$;

create function public.trash_post(p_id uuid, p_trashed boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.posts set pinned_at = null, trashed_at = case when p_trashed then coalesce(trashed_at, now()) end
  where id = p_id and author_id = auth.uid();
  if not found then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
end $$;

revoke all on function public.edit_post(uuid, text, public.post_visibility, text), public.pin_post(uuid, boolean), public.trash_post(uuid, boolean) from public, anon;
grant execute on function public.edit_post(uuid, text, public.post_visibility, text), public.pin_post(uuid, boolean), public.trash_post(uuid, boolean) to authenticated;

create or replace function private.count_posts() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  was integer := 0;
  is_now integer := 0;
begin
  if tg_op <> 'INSERT' then was := (old.removed_at is null and old.trashed_at is null)::integer; end if;
  if tg_op <> 'DELETE' then is_now := (new.removed_at is null and new.trashed_at is null)::integer; end if;
  if was <> is_now then
    update public.profiles set posts_count = posts_count + is_now - was
    where id = case when tg_op = 'DELETE' then old.author_id else new.author_id end;
  end if;
  return null;
end $$;
drop trigger posts_count on public.posts;
create trigger posts_count after insert or delete or update of removed_at, trashed_at on public.posts
  for each row execute function private.count_posts();

-- Un texte modifié repasse par la détection automatique.
create or replace function private.report_automatically() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'listings' then
    if new.pending and not exists (select 1 from public.reports where listing_id = new.id and reporter_id is null and outcome is null) then
      insert into public.reports (listing_id, reason, details) values (new.id, 'illegal', 'Détection automatique');
    end if;
  elsif tg_table_name = 'posts' then
    if private.forbidden_level(new.body) is not null and private.seems_selling(new.body)
      and not exists (select 1 from public.reports where post_id = new.id and reporter_id is null and outcome is null) then
      insert into public.reports (post_id, reason, details) values (new.id, 'illegal', 'Détection automatique');
    end if;
  elsif tg_table_name = 'comments' then
    if private.forbidden_level(new.body) is not null and private.seems_selling(new.body) then
      insert into public.reports (comment_id, reason, details) values (new.id, 'illegal', 'Détection automatique');
    end if;
  elsif new.bio is distinct from old.bio and private.forbidden_level(new.bio) is not null and private.seems_selling(new.bio)
    and not exists (select 1 from public.reports where profile_id = new.id and reporter_id is null and outcome is null) then
    insert into public.reports (profile_id, reason, details) values (new.id, 'illegal', 'Détection automatique');
  end if;
  return null;
end $$;
create trigger posts_report_edit after update of body on public.posts
  for each row when (new.body is distinct from old.body) execute function private.report_automatically();

-- Le modérateur voit aussi ce qui est partagé, sinon un partage sans texte paraîtrait vide.
create function private.post_text(p public.posts) returns text
language sql stable security definer set search_path = '' as $$
  select concat_ws(E'\n', nullif(p.body, ''), 'Partage : ' || p.link_source || ', ' || p.link_title,
    (select 'Partage de @' || a.username || ' : ' || left(o.body, 500)
      from public.posts o join public.profiles a on a.id = o.author_id where o.id = p.shared_post_id and private.is_public_post(o.id)))
$$;
revoke all on function private.post_text(public.posts) from public;
do $$
declare
  source text := pg_get_functiondef('public.moderation_overview()'::regprocedure);
begin
  if position('coalesce(p.body, c.body' in source) = 0 then
    raise exception 'moderation_overview a changé';
  end if;
  execute replace(source, 'coalesce(p.body, c.body', 'coalesce(case when p.id is not null then private.post_text(p) end, c.body');
end $$;

-- 5. Vider la corbeille après 30 jours : la fonction « push » efface les photos, puis les lignes.
create function public.trash_due(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.check_push_secret(p_secret);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'paths',
      (select coalesce(jsonb_agg(m.path), '[]'::jsonb) from public.post_media m where m.post_id = p.id))), '[]'::jsonb)
    from (select id from public.posts where trashed_at < now() - interval '30 days' order by trashed_at limit 200) p);
end $$;
create function public.trash_purge(p_secret text, p_ids uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  total integer;
begin
  perform private.check_push_secret(p_secret);
  delete from public.posts where id = any (p_ids) and trashed_at < now() - interval '30 days';
  get diagnostics total = row_count;
  return total;
end $$;
revoke all on function public.trash_due(text), public.trash_purge(text, uuid[]) from public, anon, authenticated;
grant execute on function public.trash_due(text), public.trash_purge(text, uuid[]) to service_role;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('corbeille-vider', '41 2 * * *', $job$select private.push_call('{"purge": true}'::jsonb)$job$);
  end if;
end $$;

-- 6. Réglages du compte, les mêmes sur tous les appareils --------------------------------
alter table public.profile_private
  add column theme text not null default 'nuit' check (theme in ('nuit', 'ivoire')),
  add column text_size text not null default 'normal' check (text_size in ('normal', 'grand', 'tres-grand')),
  add column high_contrast boolean not null default false,
  add column reduce_motion boolean not null default false,
  add column data_saver boolean not null default false,
  add column sounds boolean not null default true,
  add column post_visibility public.post_visibility not null default 'public',
  add column post_comments text not null default 'everyone' check (post_comments in ('everyone', 'followers', 'nobody')),
  add column notify_reactions boolean not null default true,
  add column notify_comments boolean not null default true,
  add column notify_follows boolean not null default true,
  add column notify_shares boolean not null default true,
  add column notify_messages boolean not null default true;
grant select (theme, text_size, high_contrast, reduce_motion, data_saver, sounds, post_visibility, post_comments,
    notify_reactions, notify_comments, notify_follows, notify_shares, notify_messages),
  update (theme, text_size, high_contrast, reduce_motion, data_saver, sounds, post_visibility, post_comments,
    notify_reactions, notify_comments, notify_follows, notify_shares, notify_messages)
  on public.profile_private to authenticated;

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  (actor_id is not null and type in ('follow', 'follow_request', 'follow_accepted', 'reaction', 'comment', 'reply', 'share',
    'admin_ad', 'admin_payment', 'referral', 'review', 'review_reply'))
  or (actor_id is null and type in ('verified', 'verification_refused', 'unverified', 'sponsor_active', 'sponsor_refused',
    'sponsor_stopped', 'sponsor_to_pay', 'payment_missing')));

create or replace function private.notify(recipient uuid, actor uuid, kind text, post uuid default null, comment uuid default null)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, actor_id, type, post_id, comment_id)
  select recipient, actor, kind, post, comment
  where recipient <> actor and not exists (
    select 1 from public.profile_private c where c.user_id = recipient and case
      when kind = 'reaction' then not c.notify_reactions
      when kind in ('comment', 'reply') then not c.notify_comments
      when kind in ('follow', 'follow_request', 'follow_accepted') then not c.notify_follows
      when kind = 'share' then not c.notify_shares
      else false end)
  on conflict do nothing
$$;

-- 7. Appareils connectés -----------------------------------------------------------------
-- Un appareil déconnecté ne doit plus recevoir de notification.
alter table public.push_subscriptions add column session_id uuid references auth.sessions (id) on delete cascade;
create index push_subscriptions_session_idx on public.push_subscriptions (session_id);

create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_welcome boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  my_session uuid := (select id from auth.sessions where id = (auth.jwt() ->> 'session_id')::uuid and user_id = me);
  saved uuid;
begin
  if not exists (select 1 from public.push_subscriptions where endpoint = p_endpoint and user_id = me) or p_welcome then
    perform private.enforce_rate_limit('push', 20, interval '1 hour');
  end if;
  if my_session is null then
    return; -- appareil déjà déconnecté, dont le jeton n'a pas encore expiré
  end if;
  insert into public.push_subscriptions as s (user_id, endpoint, p256dh, auth, session_id) values (me, p_endpoint, p_p256dh, p_auth, my_session)
  on conflict (endpoint) do update set user_id = me, p256dh = excluded.p256dh, auth = excluded.auth, session_id = excluded.session_id
  returning s.id into saved;
  delete from public.push_subscriptions where id in (
    select id from public.push_subscriptions where user_id = me and id <> saved order by created_at desc offset 9
  );
  if p_welcome then
    perform private.push_call(jsonb_build_object('welcome', saved));
  end if;
end $$;

create function public.my_devices() returns table (id uuid, user_agent text, created_at timestamptz, last_at timestamptz, is_current boolean)
language sql stable security definer set search_path = '' as $$
  select s.id, s.user_agent, s.created_at, greatest(s.refreshed_at at time zone 'utc', s.created_at),
    s.id = (auth.jwt() ->> 'session_id')::uuid
  from auth.sessions s
  where s.user_id = auth.uid() and (s.not_after is null or s.not_after > now())
  order by 5 desc nulls last, 4 desc
  limit 50
$$;
-- Sans identifiant : tous les appareils sauf celui-ci.
create function public.disconnect_device(p_id uuid default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  mine uuid := (auth.jwt() ->> 'session_id')::uuid;
  total integer;
begin
  if auth.uid() is null or mine is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  delete from auth.sessions where user_id = auth.uid() and id <> mine and (p_id is null or id = p_id);
  get diagnostics total = row_count;
  -- Anciennes inscriptions sans session connue : l'appareil se réinscrit en rouvrant VELORA.
  delete from public.push_subscriptions where user_id = auth.uid() and session_id is null;
  return total;
end $$;
revoke all on function public.my_devices(), public.disconnect_device(uuid) from public, anon;
grant execute on function public.my_devices(), public.disconnect_device(uuid) to authenticated;

-- Messages : « notify_messages » coupe l'alerte du téléphone, pas la pastille.
do $$
declare
  source text := pg_get_functiondef('public.push_job(text, uuid, uuid, uuid)'::regprocedure);
begin
  if position('where s.user_id = any (recipients) or s.id = p_welcome' in source) = 0 then
    raise exception 'push_job a changé';
  end if;
  execute replace(source, 'where s.user_id = any (recipients) or s.id = p_welcome',
    'where s.id = p_welcome or (s.user_id = any (recipients) and (p_message is null or exists (
          select 1 from public.profile_private c where c.user_id = s.user_id and c.notify_messages)))');
end $$;
