-- =============================================================================
-- VELORA : groupes de discussion, et recherche d'une personne par son numéro.
-- Groupes
--  · Mêmes messages que les conversations à deux (texte, photos, voix), donc
--    mêmes règles de fichiers, de suppression et de signalement.
--  · On n'ajoute que des personnes qui nous suivent ou avec qui une conversation
--    est acceptée. Les autres rejoignent d'elles-mêmes, avec le lien du groupe,
--    à partir de 18 ans.
--  · Un nouveau membre ne voit que les messages envoyés après son arrivée.
--  · Un membre bloqué reste dans le groupe, mais chacun cesse de voir l'autre écrire.
-- Numéro
--  · Facultatif, réservé aux adultes, jamais affiché : il faut déjà le connaître
--    en entier. Il n'est PAS vérifié par SMS, l'application le dit.
-- =============================================================================

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  description text not null default '' check (char_length(description) <= 300),
  photo_path text, -- fichier public de « profile-images », dans le dossier de qui l'a envoyé
  admins_only boolean not null default false,
  invite_code text unique, -- vide = lien désactivé
  removed uuid[] not null default '{}', -- retirés par un administrateur : le lien ne marche plus pour eux
  last_message_at timestamptz not null default clock_timestamp(),
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  is_admin boolean not null default false,
  added_by uuid references public.profiles (id) on delete set null,
  muted boolean not null default false,
  joined_at timestamptz not null default clock_timestamp(),
  read_at timestamptz, -- vide = jamais ouvert
  primary key (group_id, user_id)
);
create index group_members_user_idx on public.group_members (user_id);
create index group_members_added_by_idx on public.group_members (added_by);

alter table public.groups enable row level security; -- lus uniquement par les fonctions ci-dessous
alter table public.group_members enable row level security;
revoke all on public.groups, public.group_members from anon, authenticated;
-- Pour l'export de ses données.
create policy "voir ses propres groupes" on public.group_members for select to authenticated using (user_id = (select auth.uid()));
grant select on public.group_members to authenticated;

-- -----------------------------------------------------------------------------
-- Un message appartient à une conversation OU à un groupe
-- -----------------------------------------------------------------------------
alter table public.messages alter column conversation_id drop not null;
alter table public.messages add column group_id uuid references public.groups (id) on delete cascade;
-- Annonce du groupe ; l'auteur est la personne concernée.
alter table public.messages add column event text check (event in ('created', 'joined', 'left', 'removed'));
alter table public.messages add constraint messages_place_check
  check (num_nonnulls(conversation_id, group_id) = 1 and (event is null or (group_id is not null and body = '' and media_path is null)));
alter table public.messages drop constraint messages_check2;
alter table public.messages add constraint messages_content_check
  check (body <> '' or media_path is not null or deleted_at is not null or event is not null);
create index messages_group_recent_idx on public.messages (group_id, created_at desc, id desc) where group_id is not null;
create index messages_group_updated_idx on public.messages (group_id, updated_at) where group_id is not null;

-- Puis-je lire, dans ce groupe, un message de cet auteur envoyé à ce moment ?
create function private.sees_in_group(p_group uuid, p_author uuid, p_at timestamptz) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.group_members m
      where m.group_id = p_group and m.user_id = (select auth.uid()) and m.joined_at <= p_at)
    and not private.is_suspended((select auth.uid()))
    and (p_author = (select auth.uid()) or (not private.is_blocked(p_author) and not private.is_suspended(p_author)))
$$;
create function private.in_group(p_group uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.group_members where group_id = p_group and user_id = (select auth.uid()))
    and not private.is_suspended((select auth.uid()))
$$;
revoke execute on function private.sees_in_group(uuid, uuid, timestamptz), private.in_group(uuid) from public;
grant execute on function private.sees_in_group(uuid, uuid, timestamptz) to authenticated;

drop policy "lire les messages de ses conversations" on public.messages;
create policy "lire les messages de ses conversations et groupes" on public.messages for select to authenticated
  using ((removed_at is null or author_id = (select auth.uid()))
    and case when group_id is null then private.in_conversation(conversation_id) else private.sees_in_group(group_id, author_id, created_at) end);

-- Une annonce ne se signale pas.
drop policy "signaler" on public.reports;
create policy "signaler" on public.reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and (post_id is null or exists (select 1 from public.posts p where p.id = post_id))
    and (comment_id is null or exists (select 1 from public.comments c where c.id = comment_id))
    and (profile_id is null or exists (select 1 from public.profiles m where m.id = profile_id))
    and (message_id is null or exists (select 1 from public.messages d
      where d.id = message_id and d.author_id <> (select auth.uid()) and d.deleted_at is null and d.event is null))
  );

create or replace function public.delete_message(p_id uuid) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  file text;
begin
  select media_path into file from public.messages
  where id = p_id and author_id = auth.uid() and deleted_at is null and event is null for update;
  if not found then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
  update public.messages set body = '', media_path = null, media_width = null, media_height = null, media_seconds = null,
    deleted_at = now(), updated_at = clock_timestamp() where id = p_id;
  return file;
end $$;

-- -----------------------------------------------------------------------------
-- Vie du groupe
-- -----------------------------------------------------------------------------
create function private.group_event(p_group uuid, p_user uuid, p_event text) returns uuid
language sql security definer set search_path = ''
as $$
  update public.groups set last_message_at = clock_timestamp() where id = p_group;
  insert into public.messages (group_id, author_id, event) select id, p_user, p_event from public.groups where id = p_group returning id;
$$;

-- Verrouille le groupe et vérifie que je l'administre.
create function private.lock_group_as_admin(p_group uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.groups where id = p_group for update;
  if not private.in_group(p_group) then
    raise exception 'content_gone' using errcode = 'P0001';
  elsif not (select is_admin from public.group_members where group_id = p_group and user_id = auth.uid()) then
    raise exception 'group_admin_only' using errcode = 'P0001';
  end if;
end $$;

-- Départ, quelle qu'en soit la cause (compte supprimé compris) : un groupe garde
-- toujours un administrateur, et disparaît quand il est vide.
create function private.after_group_departure() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.groups where id = old.group_id for update;
  if not found then
    return null;
  elsif not exists (select 1 from public.group_members where group_id = old.group_id) then
    delete from public.groups where id = old.group_id;
    return null;
  end if;
  if not exists (select 1 from public.group_members where group_id = old.group_id and is_admin) then
    update public.group_members set is_admin = true
    where group_id = old.group_id and user_id = (select user_id from public.group_members where group_id = old.group_id order by joined_at, user_id limit 1);
  end if;
  -- La photo était dans le dossier d'un compte qui n'existe plus.
  update public.groups set photo_path = null where id = old.group_id and photo_path like old.user_id::text || '/%'
    and not exists (select 1 from public.profiles where id = old.user_id);
  return null;
end $$;
create trigger group_members_departure after delete on public.group_members
  for each row execute function private.after_group_departure();

-- Cette personne accepte-t-elle que je l'ajoute ? Elle me suit, ou nous nous écrivons déjà.
create function private.can_add_to_group(p_user uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_user <> auth.uid()
    and exists (select 1 from public.profiles where id = p_user and username is not null)
    and not private.is_blocked(p_user) and not private.is_suspended(p_user)
    and (private.follows_me(p_user) or exists (select 1 from public.conversations
      where user_a = least(auth.uid(), p_user) and user_b = greatest(auth.uid(), p_user) and accepted_at is not null))
$$;

create function private.insert_group_members(p_group uuid, p_users uuid[]) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  person uuid;
  announce uuid;
begin
  for person in select distinct u from unnest(p_users) u
    where not exists (select 1 from public.group_members where group_id = p_group and user_id = u)
  loop
    if not private.can_add_to_group(person) then
      raise exception 'cannot_add' using errcode = 'P0001';
    end if;
    perform private.enforce_rate_limit('group_add', 200, interval '1 day');
    insert into public.group_members (group_id, user_id, added_by) values (p_group, person, auth.uid());
    announce := private.group_event(p_group, person, 'joined');
    if exists (select 1 from public.push_subscriptions where user_id = person) then
      perform private.push_call(jsonb_build_object('message', announce));
    end if;
  end loop;
  update public.groups set removed = array(select r from unnest(removed) r where r <> all (p_users)) where id = p_group;
  if (select count(*) from public.group_members where group_id = p_group) > 100 then
    raise exception 'group_full' using errcode = 'P0001';
  end if;
end $$;

create function public.create_group(p_name text, p_users uuid[]) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  new_id uuid;
begin
  if not exists (select 1 from public.profiles where id = me and username is not null) then
    raise exception 'profile_incomplete' using errcode = 'P0001';
  elsif private.is_suspended(me) then
    raise exception 'suspended' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('group', 10, interval '1 day');
  insert into public.groups (name) values (btrim(p_name)) returning id into new_id;
  insert into public.group_members (group_id, user_id, is_admin, read_at) values (new_id, me, true, now());
  perform private.group_event(new_id, me, 'created');
  perform private.insert_group_members(new_id, coalesce(p_users, '{}'));
  return new_id;
end $$;

create function public.add_group_members(p_id uuid, p_users uuid[]) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.lock_group_as_admin(p_id);
  perform private.insert_group_members(p_id, coalesce(p_users, '{}'));
end $$;

create function public.update_group(p_id uuid, p_name text, p_description text, p_admins_only boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.lock_group_as_admin(p_id);
  update public.groups set name = btrim(p_name), description = btrim(p_description), admins_only = p_admins_only where id = p_id;
end $$;

-- Renvoie l'ancienne photo, à supprimer du stockage si elle est à moi.
create function public.set_group_photo(p_id uuid, p_path text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  old text;
begin
  perform private.lock_group_as_admin(p_id);
  if not exists (select 1 from storage.objects o
    where o.bucket_id = 'profile-images' and o.name = p_path and (storage.foldername(o.name))[1] = auth.uid()::text)
    or exists (select 1 from public.profiles where id = auth.uid() and p_path in (avatar_path, cover_path)) then
    raise exception 'invalid_media' using errcode = 'P0001';
  end if;
  select photo_path into old from public.groups where id = p_id;
  update public.groups set photo_path = p_path where id = p_id;
  return old;
end $$;

create function public.set_group_admin(p_id uuid, p_user uuid, p_admin boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.lock_group_as_admin(p_id);
  update public.group_members set is_admin = p_admin where group_id = p_id and user_id = p_user;
  if not found then
    raise exception 'content_gone' using errcode = 'P0001';
  elsif not exists (select 1 from public.group_members where group_id = p_id and is_admin) then
    raise exception 'last_admin' using errcode = 'P0001';
  end if;
end $$;

-- Soi-même : quitter. Un autre : le retirer, réservé aux administrateurs.
create function public.remove_group_member(p_id uuid, p_user uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_user = auth.uid() then
    perform 1 from public.groups where id = p_id for update;
  else
    perform private.lock_group_as_admin(p_id);
  end if;
  delete from public.group_members where group_id = p_id and user_id = p_user;
  if not found then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
  perform private.group_event(p_id, p_user, case when p_user = auth.uid() then 'left' else 'removed' end);
  if p_user <> auth.uid() then
    update public.groups set removed = array_append(array_remove(removed, p_user), p_user) where id = p_id;
  end if;
end $$;

create function public.mute_group(p_id uuid, p_muted boolean) returns void
language sql security definer set search_path = ''
as $$ update public.group_members set muted = p_muted where group_id = p_id and user_id = auth.uid() $$;

-- Crée un nouveau lien (l'ancien cesse de marcher) ou le désactive.
create function public.set_group_link(p_id uuid, p_on boolean) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  code text := case when p_on then replace(gen_random_uuid()::text, '-', '') end;
begin
  perform private.lock_group_as_admin(p_id);
  update public.groups set invite_code = code where id = p_id;
  return code;
end $$;

create function public.group_by_link(p_code text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', g.id, 'name', g.name, 'description', g.description, 'photo_path', g.photo_path,
    'members', (select count(*) from public.group_members where group_id = g.id), 'member', private.in_group(g.id))
  from public.groups g where g.invite_code = p_code and not (auth.uid() = any (g.removed))
$$;

create function public.join_group(p_code text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  g public.groups;
begin
  if private.is_suspended(me) then
    raise exception 'suspended' using errcode = 'P0001';
  elsif not exists (select 1 from public.profiles where id = me and username is not null) then
    raise exception 'profile_incomplete' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('group_join', 30, interval '1 day');
  select * into g from public.groups where invite_code = p_code for update;
  if g.id is null or me = any (g.removed) then
    raise exception 'link_off' using errcode = 'P0001';
  elsif exists (select 1 from public.group_members where group_id = g.id and user_id = me) then
    return g.id;
  elsif not exists (select 1 from public.profile_private where user_id = me and birth_date <= current_date - interval '18 years') then
    raise exception 'adults_only' using errcode = 'P0001';
  elsif (select count(*) from public.group_members where group_id = g.id) >= 100 then
    raise exception 'group_full' using errcode = 'P0001';
  end if;
  insert into public.group_members (group_id, user_id, read_at) values (g.id, me, now());
  perform private.group_event(g.id, me, 'joined');
  return g.id;
end $$;

-- -----------------------------------------------------------------------------
-- Lire
-- -----------------------------------------------------------------------------
create function private.group_unread(m public.group_members) returns boolean
language sql stable security definer set search_path = ''
as $$
  select m.read_at is null or exists (
    select 1 from public.messages u where u.group_id = m.group_id and u.created_at > greatest(m.read_at, m.joined_at)
      and u.author_id <> m.user_id and u.event is null and u.deleted_at is null and u.removed_at is null
      and not private.is_blocked(u.author_id) and not private.is_suspended(u.author_id))
$$;

create function public.my_groups() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', g.id, 'name', g.name, 'photo_path', g.photo_path, 'unread', private.group_unread(m), 'muted', m.muted,
      'at', coalesce(l.created_at, m.joined_at),
      'last', case when l.id is not null then jsonb_build_object('body', left(l.body, 120), 'photo', l.media_width is not null,
        'voice', l.media_seconds is not null, 'deleted', l.deleted_at is not null, 'event', l.event, 'mine', l.author_id = m.user_id,
        'author', (select display_name from public.profiles where id = l.author_id), 'created_at', l.created_at) end
    ) order by coalesce(l.created_at, m.joined_at) desc), '[]'::jsonb)
  from public.group_members m
  join public.groups g on g.id = m.group_id
  left join lateral (
    select * from public.messages n
    where n.group_id = g.id and (n.removed_at is null or n.author_id = m.user_id) and private.sees_in_group(g.id, n.author_id, n.created_at)
    order by n.created_at desc, n.id desc limit 1
  ) l on true
  where m.user_id = auth.uid() and not private.is_suspended(auth.uid())
$$;

create or replace function public.unread_conversations() returns integer
language sql stable security definer set search_path = ''
as $$
  select ((select count(*)
    from public.conversations k, (select auth.uid() as me) x
    where me in (k.user_a, k.user_b) and (k.declined_at is null or k.requested_by = me)
      and exists (select 1 from public.messages u where u.conversation_id = k.id and u.author_id <> me
        and u.created_at > case when k.user_a = me then k.a_read_at else k.b_read_at end
        and u.deleted_at is null and u.removed_at is null)
      and private.in_conversation(k.id))
  -- Un groupe en sourdine reste marqué dans la liste, mais n'appelle pas.
  + (select count(*) from public.group_members m where m.user_id = auth.uid() and not m.muted and private.group_unread(m)))::integer
$$;

create function public.group_details(p_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', g.id, 'name', g.name, 'description', g.description, 'photo_path', g.photo_path,
    'admins_only', g.admins_only, 'admin', m.is_admin, 'muted', m.muted,
    'invite_code', case when m.is_admin then g.invite_code end,
    'members', (select jsonb_agg(jsonb_build_object('person', private.person(o.user_id), 'admin', o.is_admin)
      order by o.is_admin desc, o.joined_at) from public.group_members o where o.group_id = g.id))
  from public.groups g join public.group_members m on m.group_id = g.id and m.user_id = auth.uid()
  where g.id = p_id and not private.is_suspended(auth.uid())
$$;

-- Les personnes que je peux ajouter, au groupe donné ou à un nouveau.
create function public.group_candidates(p_id uuid default null) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(private.person(c.id) order by c.display_name), '[]'::jsonb)
  from (
    select p.id, p.display_name from public.profiles p
    where p.id in (
        select follower_id from public.follows where following_id = auth.uid() and status = 'accepted'
        union select case when user_a = auth.uid() then user_b else user_a end from public.conversations
          where auth.uid() in (user_a, user_b) and accepted_at is not null)
      and private.can_add_to_group(p.id)
      and not exists (select 1 from public.group_members m where m.group_id = p_id and m.user_id = p.id)
    order by p.display_name limit 300
  ) c
$$;

create function public.sync_group(p_id uuid, p_since timestamptz) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  mine public.group_members;
  latest timestamptz;
begin
  if not private.in_group(p_id) then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
  select * into mine from public.group_members where group_id = p_id and user_id = me;
  select max(created_at) into latest from public.messages where group_id = p_id;
  update public.group_members set read_at = greatest(read_at, latest)
  where group_id = p_id and user_id = me and (read_at is null or read_at < latest);
  return jsonb_build_object(
    'can_write', mine.is_admin or not (select admins_only from public.groups where id = p_id),
    'messages', (select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at, m.id), '[]'::jsonb)
      from (select n.id, n.author_id, n.body, n.media_path, n.media_width, n.media_height, n.media_seconds, n.event,
          n.created_at, n.updated_at, n.deleted_at, n.removed_at, private.person(n.author_id) as author
        from public.messages n where n.group_id = p_id and n.updated_at > p_since - interval '5 seconds'
          and (n.removed_at is null or n.author_id = me) and private.sees_in_group(p_id, n.author_id, n.created_at)
        order by n.updated_at limit 100) m));
end $$;

-- -----------------------------------------------------------------------------
-- Écrire
-- -----------------------------------------------------------------------------
create function public.send_group_message(p_group uuid, p_body text, p_media jsonb default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  mine public.group_members;
  m public.messages;
  content text := btrim(coalesce(p_body, ''));
begin
  if private.is_suspended(me) then
    raise exception 'suspended' using errcode = 'P0001';
  end if;
  select * into mine from public.group_members where group_id = p_group and user_id = me;
  if mine.user_id is null then
    raise exception 'content_gone' using errcode = 'P0001';
  elsif not mine.is_admin and (select admins_only from public.groups where id = p_group) then
    raise exception 'group_read_only' using errcode = 'P0001';
  elsif content = '' and p_media is null then
    raise exception 'empty_post' using errcode = 'P0001';
  elsif p_media is not null and not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'message-media' and o.name = p_media ->> 'path' and (storage.foldername(o.name))[1] = me::text
      and o.name ~ case when p_media ? 'seconds' then '\.(webm|m4a)$' else '\.(webp|jpg)$' end
  ) then
    raise exception 'invalid_media' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('message', 60, interval '1 minute');
  insert into public.messages (group_id, author_id, body, media_path, media_width, media_height, media_seconds)
  values (p_group, me, content, p_media ->> 'path', (p_media ->> 'width')::integer, (p_media ->> 'height')::integer,
    (p_media ->> 'seconds')::smallint)
  returning * into m;
  update public.groups set last_message_at = m.created_at where id = p_group;
  update public.group_members set read_at = m.created_at where group_id = p_group and user_id = me;
  if exists (select 1 from public.group_members g join public.push_subscriptions s on s.user_id = g.user_id
    where g.group_id = p_group and g.user_id <> me and not g.muted) then
    perform private.push_call(jsonb_build_object('message', m.id));
  end if;
  return to_jsonb(m);
end $$;

-- Notifications du téléphone : le nom de la personne et du groupe, jamais le texte.
create or replace function public.push_job(p_secret text, p_notification uuid default null, p_welcome uuid default null, p_message uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  recipients uuid[];
  actor uuid;
  kind text;
  post uuid;
  m public.messages;
begin
  perform private.check_push_secret(p_secret);
  if p_message is not null then
    select * into m from public.messages where id = p_message;
    if m.event = 'joined' then
      kind := 'group_added';
      recipients := array[m.author_id];
      select added_by into actor from public.group_members where group_id = m.group_id and user_id = m.author_id;
    elsif m.group_id is not null then
      kind := 'group_message';
      actor := m.author_id;
      select array_agg(g.user_id) into recipients from public.group_members g
      where g.group_id = m.group_id and g.user_id <> m.author_id and not g.muted
        and not exists (select 1 from public.blocks b where (b.blocker_id = g.user_id and b.blocked_id = m.author_id)
          or (b.blocker_id = m.author_id and b.blocked_id = g.user_id));
    else
      select m.author_id, array[case when c.user_a = m.author_id then c.user_b else c.user_a end],
        case when c.accepted_at is null then 'message_request' else 'message' end
      into actor, recipients, kind
      from public.conversations c where c.id = m.conversation_id;
    end if;
  else
    select n.actor_id, array[n.user_id], n.type, n.post_id into actor, recipients, kind, post
    from public.notifications n where n.id = p_notification;
  end if;
  return (select jsonb_build_object(
      'public_key', c.public_key, 'private_key', c.private_key,
      'notification', case when kind is not null then jsonb_build_object(
        'type', kind, 'post_id', post,
        'actor', (select jsonb_build_object('username', p.username, 'display_name', p.display_name) from public.profiles p where p.id = actor),
        'group', (select jsonb_build_object('id', g.id, 'name', g.name) from public.groups g where g.id = m.group_id)
      ) end,
      'devices', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
        from public.push_subscriptions s where s.user_id = any (recipients) or s.id = p_welcome)
    ) from private.push_config c);
end $$;

-- -----------------------------------------------------------------------------
-- Numéro de téléphone
-- -----------------------------------------------------------------------------
-- Pas unique : sans SMS, rien ne prouve à qui il est. Refuser un doublon révélerait
-- qu'il est déjà enregistré et bloquerait son vrai propriétaire.
alter table public.profile_private add column phone text check (phone ~ '^\+[1-9][0-9]{6,14}$');
create index profile_private_phone_idx on public.profile_private (phone) where phone is not null;

create function public.set_phone(p_phone text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_phone is not null then
    if private.is_suspended(auth.uid()) then
      raise exception 'suspended' using errcode = 'P0001';
    elsif not exists (select 1 from public.profile_private where user_id = auth.uid() and birth_date <= current_date - interval '18 years') then
      raise exception 'adults_only' using errcode = 'P0001';
    end if;
    perform private.enforce_rate_limit('phone', 5, interval '1 day');
  end if;
  update public.profile_private set phone = p_phone where user_id = auth.uid();
end $$;

-- Numéro complet uniquement, et 40 recherches par jour : impossible de dresser un annuaire.
create function public.find_by_phone(p_phone text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  if private.is_suspended(auth.uid()) then
    raise exception 'suspended' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('find_phone', 40, interval '1 day');
  return (select coalesce(jsonb_agg(private.person(x.user_id)), '[]'::jsonb) from (
    select pp.user_id from public.profile_private pp join public.profiles p on p.id = pp.user_id
    where pp.phone = p_phone and pp.user_id <> auth.uid() and p.username is not null
      and not private.is_blocked(pp.user_id) and not private.is_suspended(pp.user_id)
    order by p.is_verified desc, p.created_at limit 5) x);
end $$;

revoke execute on function private.group_event(uuid, uuid, text), private.lock_group_as_admin(uuid), private.after_group_departure(),
  private.can_add_to_group(uuid), private.insert_group_members(uuid, uuid[]), private.group_unread(public.group_members) from public;
revoke execute on function public.create_group(text, uuid[]), public.add_group_members(uuid, uuid[]), public.update_group(uuid, text, text, boolean),
  public.set_group_photo(uuid, text), public.set_group_admin(uuid, uuid, boolean), public.remove_group_member(uuid, uuid),
  public.mute_group(uuid, boolean), public.set_group_link(uuid, boolean), public.group_by_link(text), public.join_group(text),
  public.my_groups(), public.group_details(uuid), public.group_candidates(uuid), public.sync_group(uuid, timestamptz),
  public.send_group_message(uuid, text, jsonb), public.set_phone(text), public.find_by_phone(text) from public, anon;
grant execute on function public.create_group(text, uuid[]), public.add_group_members(uuid, uuid[]), public.update_group(uuid, text, text, boolean),
  public.set_group_photo(uuid, text), public.set_group_admin(uuid, uuid, boolean), public.remove_group_member(uuid, uuid),
  public.mute_group(uuid, boolean), public.set_group_link(uuid, boolean), public.group_by_link(text), public.join_group(text),
  public.my_groups(), public.group_details(uuid), public.group_candidates(uuid), public.sync_group(uuid, timestamptz),
  public.send_group_message(uuid, text, jsonb), public.set_phone(text), public.find_by_phone(text) to authenticated;
