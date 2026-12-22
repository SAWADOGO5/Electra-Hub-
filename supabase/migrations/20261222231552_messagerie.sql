-- =============================================================================
-- VELORA : messages privés entre deux membres (texte et photos).
--  · Seuls les deux participants lisent la conversation ; un blocage ou une
--    suspension la ferme des deux côtés.
--  · Un inconnu n'envoie qu'UN texte, sans photo : la suite attend l'accord du
--    destinataire. Moins de 18 ans : seules les personnes suivies peuvent écrire.
--  · Toute écriture passe par une fonction, jamais directement par les tables.
--  · Un modérateur ne lit que le message signalé, pas la conversation.
--  · Les messages ne sont pas chiffrés de bout en bout : l'application le dit.
-- =============================================================================

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  requested_by uuid not null,
  accepted_at timestamptz, -- vide = demande en attente
  declined_at timestamptz,
  a_read_at timestamptz not null default '-infinity',
  b_read_at timestamptz not null default '-infinity',
  last_message_at timestamptz not null default clock_timestamp(),
  created_at timestamptz not null default now(),
  check (user_a < user_b and requested_by in (user_a, user_b)),
  unique (user_a, user_b)
);
create index conversations_b_idx on public.conversations (user_b);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 2000),
  media_path text,
  media_width integer check (media_width between 1 and 10000),
  media_height integer check (media_height between 1 and 10000),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  deleted_at timestamptz, -- supprimé par son auteur : le contenu est effacé
  removed_at timestamptz, -- retiré par la modération
  check (media_path is null or media_path like author_id::text || '/%'),
  check (num_nonnulls(media_path, media_width, media_height) in (0, 3)),
  check (body <> '' or media_path is not null or deleted_at is not null)
);
create index messages_recent_idx on public.messages (conversation_id, created_at desc, id desc);
create index messages_updated_idx on public.messages (conversation_id, updated_at);
create index messages_author_idx on public.messages (author_id);
create unique index messages_media_idx on public.messages (media_path) where media_path is not null;

-- Le membre peut couper les messages des personnes qu'il ne suit pas.
alter table public.profile_private add column message_requests boolean not null default true;
grant update (message_requests) on public.profile_private to authenticated;

-- Suis-je l'un des deux participants d'une conversation encore ouverte ?
create function private.in_conversation(p_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.conversations c,
      lateral (select case when c.user_a = (select auth.uid()) then c.user_b else c.user_a end as id) o
    where c.id = p_id and (select auth.uid()) in (c.user_a, c.user_b)
      and not private.is_blocked(o.id) and not private.is_suspended(o.id) and not private.is_suspended((select auth.uid()))
  )
$$;
revoke execute on function private.in_conversation(uuid) from public;
grant execute on function private.in_conversation(uuid) to authenticated;

alter table public.conversations enable row level security; -- lue uniquement par les fonctions ci-dessous
alter table public.messages enable row level security;
create policy "lire les messages de ses conversations" on public.messages for select to authenticated
  using ((removed_at is null or author_id = (select auth.uid())) and private.in_conversation(conversation_id));
revoke all on public.conversations, public.messages from anon, authenticated;
grant select on public.messages to authenticated;

-- -----------------------------------------------------------------------------
-- Photos : fichier privé, lisible par qui peut lire le message
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('message-media', 'message-media', false, 5242880, array['image/jpeg', 'image/webp'])
on conflict (id) do nothing;
create policy "velora envoyer ses photos de message" on storage.objects for insert to authenticated
  with check (bucket_id = 'message-media' and (storage.foldername(name))[1] = (select auth.uid())::text
    and not private.is_suspended((select auth.uid())));
create policy "velora supprimer ses photos de message" on storage.objects for delete to authenticated
  using (bucket_id = 'message-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "velora lire les photos de ses messages" on storage.objects for select to authenticated
  using (bucket_id = 'message-media' and ((storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.messages m where m.media_path = objects.name)));

-- -----------------------------------------------------------------------------
-- Lire
-- -----------------------------------------------------------------------------
-- Liste des conversations, la plus récente d'abord. « request » = demande reçue, à accepter ou refuser.
create function public.my_conversations() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'person', private.person(c.other), 'request', c.accepted_at is null and c.requested_by = c.other,
      'last', jsonb_build_object('body', left(m.body, 120), 'photo', m.media_path is not null, 'deleted', m.deleted_at is not null,
        'mine', m.author_id = c.me, 'created_at', m.created_at),
      'unread', exists (select 1 from public.messages u where u.conversation_id = c.id and u.author_id = c.other
        and u.created_at > c.my_read_at and u.deleted_at is null and u.removed_at is null)
    ) order by c.last_message_at desc), '[]'::jsonb)
  from (
    select k.*, me, case when k.user_a = me then k.user_b else k.user_a end as other,
      case when k.user_a = me then k.a_read_at else k.b_read_at end as my_read_at
    from public.conversations k, (select auth.uid() as me) x
    where me in (k.user_a, k.user_b) and private.in_conversation(k.id)
      and (k.declined_at is null or k.requested_by = me)
    order by k.last_message_at desc limit 100
  ) c
  cross join lateral (
    select * from public.messages n
    where n.conversation_id = c.id and (n.removed_at is null or n.author_id = c.me)
    order by n.created_at desc, n.id desc limit 1
  ) m
$$;

create function public.unread_conversations() returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer
  from public.conversations k, (select auth.uid() as me) x
  where me in (k.user_a, k.user_b) and (k.declined_at is null or k.requested_by = me)
    and exists (select 1 from public.messages u where u.conversation_id = k.id and u.author_id <> me
      and u.created_at > case when k.user_a = me then k.a_read_at else k.b_read_at end
      and u.deleted_at is null and u.removed_at is null)
    and private.in_conversation(k.id)
$$;

-- Ce membre m'autorise-t-il à lui écrire sans accord préalable (il me suit) ?
create function private.follows_me(p_user uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.follows where follower_id = p_user and following_id = auth.uid() and status = 'accepted')
$$;
-- Accepte-t-il les demandes d'inconnus ? Jamais avant 18 ans.
create function private.takes_requests(p_user uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profile_private
    where user_id = p_user and message_requests and birth_date <= current_date - interval '18 years')
$$;
revoke execute on function private.follows_me(uuid), private.takes_requests(uuid) from public;

-- État de ma conversation avec un membre, même si elle n'existe pas encore.
-- write : « yes », « request » (un seul texte), « waiting » (en attente d'accord), « no ».
create function public.conversation_with(p_user uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', c.id,
    'request', coalesce(c.accepted_at is null and c.requested_by = p_user, false),
    'write', case
      when p_user = auth.uid() or private.is_blocked(p_user) or private.is_suspended(p_user) then 'no'
      when c.accepted_at is not null or c.requested_by = p_user or private.follows_me(p_user) then 'yes'
      when c.id is not null then 'waiting'
      when private.takes_requests(p_user) then 'request'
      else 'no' end)
  from (select 1) one left join public.conversations c
    on c.user_a = least(auth.uid(), p_user) and c.user_b = greatest(auth.uid(), p_user)
$$;

-- À appeler quand la conversation est à l'écran : marque comme lu et renvoie les nouveautés.
create function public.sync_conversation(p_id uuid, p_since timestamptz default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  c public.conversations;
  latest timestamptz;
begin
  if not private.in_conversation(p_id) then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
  select max(created_at) into latest from public.messages where conversation_id = p_id;
  update public.conversations set
    a_read_at = case when user_a = me then greatest(a_read_at, latest) else a_read_at end,
    b_read_at = case when user_b = me then greatest(b_read_at, latest) else b_read_at end
  where id = p_id and case when user_a = me then a_read_at else b_read_at end < latest;
  select * into c from public.conversations where id = p_id;
  return jsonb_build_object(
    'accepted', c.accepted_at is not null,
    'read_at', case when c.accepted_at is not null then nullif(case when c.user_a = me then c.b_read_at else c.a_read_at end, '-infinity') end,
    -- Cinq secondes de recouvrement : un message validé en retard n'est pas oublié.
    'messages', case when p_since is null then '[]'::jsonb else (select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at, m.id), '[]'::jsonb)
      from (select n.id, n.author_id, n.body, n.media_path, n.media_width, n.media_height, n.created_at, n.updated_at, n.deleted_at, n.removed_at
        from public.messages n where n.conversation_id = p_id and n.updated_at > p_since - interval '5 seconds'
          and (n.removed_at is null or n.author_id = me) order by n.updated_at limit 100) m) end);
end $$;

-- -----------------------------------------------------------------------------
-- Écrire
-- -----------------------------------------------------------------------------
-- Une réponse vaut acceptation.
create function public.send_message(p_to uuid, p_body text, p_media jsonb default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  c public.conversations;
  m public.messages;
  content text := btrim(coalesce(p_body, ''));
  known boolean;
begin
  if not exists (select 1 from public.profiles where id = me and username is not null) then
    raise exception 'profile_incomplete' using errcode = 'P0001';
  elsif private.is_suspended(me) then
    raise exception 'suspended' using errcode = 'P0001';
  elsif p_to = me or not exists (select 1 from public.profiles where id = p_to and username is not null)
    or private.is_blocked(p_to) or private.is_suspended(p_to) then
    raise exception 'cannot_write' using errcode = 'P0001';
  elsif content = '' and p_media is null then
    raise exception 'empty_post' using errcode = 'P0001';
  elsif p_media is not null and not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'message-media' and o.name = p_media ->> 'path' and (storage.foldername(o.name))[1] = me::text
  ) then
    raise exception 'invalid_media' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('message', 60, interval '1 minute');

  known := private.follows_me(p_to);
  select * into c from public.conversations where user_a = least(me, p_to) and user_b = greatest(me, p_to) for update;
  if c.id is null then
    if not known and not private.takes_requests(p_to) then
      raise exception 'no_requests' using errcode = 'P0001';
    end if;
    perform private.enforce_rate_limit('conversation', 20, interval '1 day');
    insert into public.conversations (user_a, user_b, requested_by) values (least(me, p_to), greatest(me, p_to), me)
    on conflict (user_a, user_b) do nothing;
    select * into c from public.conversations where user_a = least(me, p_to) and user_b = greatest(me, p_to) for update;
  end if;
  if c.accepted_at is null then
    if known or c.requested_by <> me then
      update public.conversations set accepted_at = now(), declined_at = null where id = c.id;
    elsif exists (select 1 from public.messages where conversation_id = c.id) then
      raise exception 'request_waiting' using errcode = 'P0001';
    elsif p_media is not null then
      raise exception 'request_text_only' using errcode = 'P0001';
    end if;
  end if;

  insert into public.messages (conversation_id, author_id, body, media_path, media_width, media_height)
  values (c.id, me, content, p_media ->> 'path', (p_media ->> 'width')::integer, (p_media ->> 'height')::integer)
  returning * into m;
  update public.conversations set last_message_at = m.created_at,
    a_read_at = case when user_a = me then m.created_at else a_read_at end,
    b_read_at = case when user_b = me then m.created_at else b_read_at end
  where id = c.id;
  if exists (select 1 from public.push_subscriptions where user_id = p_to) then
    perform private.push_call(jsonb_build_object('message', m.id));
  end if;
  return to_jsonb(m);
end $$;

-- Refuser ne prévient pas l'expéditeur, qui reste limité à son unique texte.
create function public.answer_message_request(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.in_conversation(p_id) then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
  update public.conversations set
    accepted_at = case when p_accept then now() end, declined_at = case when p_accept then null else now() end
  where id = p_id and accepted_at is null and requested_by <> auth.uid();
  if not found then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
end $$;

-- Efface le contenu pour les deux personnes. Renvoie la photo à supprimer du stockage.
create function public.delete_message(p_id uuid) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  file text;
begin
  select media_path into file from public.messages where id = p_id and author_id = auth.uid() and deleted_at is null for update;
  if not found then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
  update public.messages set body = '', media_path = null, media_width = null, media_height = null,
    deleted_at = now(), updated_at = clock_timestamp() where id = p_id;
  return file;
end $$;

revoke execute on function public.my_conversations(), public.unread_conversations(), public.conversation_with(uuid),
  public.sync_conversation(uuid, timestamptz), public.send_message(uuid, text, jsonb),
  public.answer_message_request(uuid, boolean), public.delete_message(uuid) from public, anon;
grant execute on function public.my_conversations(), public.unread_conversations(), public.conversation_with(uuid),
  public.sync_conversation(uuid, timestamptz), public.send_message(uuid, text, jsonb),
  public.answer_message_request(uuid, boolean), public.delete_message(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Notifications du téléphone : le nom, jamais le texte du message
-- -----------------------------------------------------------------------------
drop function public.push_job(text, uuid, uuid);
create function public.push_job(p_secret text, p_notification uuid default null, p_welcome uuid default null, p_message uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  recipient uuid;
  actor uuid;
  kind text;
  post uuid;
begin
  perform private.check_push_secret(p_secret);
  if p_message is not null then
    select m.author_id, case when c.user_a = m.author_id then c.user_b else c.user_a end,
      case when c.accepted_at is null then 'message_request' else 'message' end
    into actor, recipient, kind
    from public.messages m join public.conversations c on c.id = m.conversation_id where m.id = p_message;
  else
    select n.actor_id, n.user_id, n.type, n.post_id into actor, recipient, kind, post
    from public.notifications n where n.id = p_notification;
  end if;
  return (select jsonb_build_object(
      'public_key', c.public_key, 'private_key', c.private_key,
      'notification', case when kind is not null then jsonb_build_object(
        'type', kind, 'post_id', post,
        'actor', (select jsonb_build_object('username', p.username, 'display_name', p.display_name) from public.profiles p where p.id = actor)
      ) end,
      'devices', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
        from public.push_subscriptions s where s.user_id = recipient or s.id = p_welcome)
    ) from private.push_config c);
end $$;
revoke execute on function public.push_job(text, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.push_job(text, uuid, uuid, uuid) to service_role;

-- -----------------------------------------------------------------------------
-- Modération : un message signalé, et lui seul
-- -----------------------------------------------------------------------------
alter table public.reports add column message_id uuid references public.messages (id) on delete cascade;
alter table public.reports drop constraint reports_check;
alter table public.reports add constraint reports_check check (num_nonnulls(post_id, comment_id, profile_id, message_id) = 1);
alter table public.reports add constraint reports_reporter_message_key unique (reporter_id, message_id);
create index reports_message_idx on public.reports (message_id);
grant insert (message_id) on public.reports to authenticated;

drop policy "signaler" on public.reports;
create policy "signaler" on public.reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and (post_id is null or exists (select 1 from public.posts p where p.id = post_id))
    and (comment_id is null or exists (select 1 from public.comments c where c.id = comment_id))
    and (profile_id is null or exists (select 1 from public.profiles m where m.id = profile_id))
    and (message_id is null or exists (select 1 from public.messages d
      where d.id = message_id and d.author_id <> (select auth.uid()) and d.deleted_at is null))
  );

create function private.is_reported_message_file(file text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.messages m join public.reports r on r.message_id = m.id where m.media_path = file)
$$;
revoke execute on function private.is_reported_message_file(text) from public;
grant execute on function private.is_reported_message_file(text) to authenticated;
create policy "velora modérateur lire les photos de message signalées" on storage.objects for select to authenticated
  using (bucket_id = 'message-media' and (select private.is_moderator()) and private.is_reported_message_file(name));

create or replace function public.moderation_count() returns integer
language sql stable security definer set search_path = ''
as $$
  select case when private.is_moderator() then (
    select count(distinct coalesce(r.post_id, r.comment_id, r.message_id, r.profile_id))::integer
    from public.reports r where r.outcome is null
  ) else 0 end
  + case when private.is_admin() then (
    (select count(*) from public.verification_requests where status = 'pending')
    + (select count(*) from public.sponsorships where status = 'pending')
    + (select count(*) from public.ad_payments where status = 'submitted' and sponsorship_id is not null)
  )::integer else 0 end
$$;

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
    select r.post_id, r.comment_id, r.profile_id, r.message_id, count(*) as total,
      min(r.created_at) as first_at, array_agg(r.reason) as reasons
    from public.reports r where r.outcome is null
    group by r.post_id, r.comment_id, r.profile_id, r.message_id
    order by count(*) desc, min(r.created_at)
    limit 50
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'kind', case when o.post_id is not null then 'post' when o.comment_id is not null then 'comment'
      when o.message_id is not null then 'message' else 'profile' end,
    'id', coalesce(o.post_id, o.comment_id, o.message_id, o.profile_id),
    'reasons', o.reasons,
    'first_at', o.first_at,
    'removed', coalesce(p.removed_at, c.removed_at, d.removed_at) is not null,
    'body', coalesce(p.body, c.body, d.body, a.bio),
    'media', case when d.media_path is not null then jsonb_build_array(jsonb_build_object('path', d.media_path, 'width', d.media_width, 'height', d.media_height, 'alt', ''))
      else coalesce((
      select jsonb_agg(jsonb_build_object('path', m.path, 'width', m.width, 'height', m.height, 'alt', m.alt) order by m.position)
      from public.post_media m where m.post_id = o.post_id), '[]'::jsonb) end,
    'author', jsonb_build_object('id', a.id, 'username', a.username, 'display_name', a.display_name,
      'avatar_path', a.avatar_path, 'is_verified', a.is_verified),
    'author_suspended', private.is_suspended(a.id),
    'author_removed', (select count(*) from private.moderation_log l where l.member_id = a.id and l.action in ('remove', 'suspend'))
  ) order by o.total desc, o.first_at), '[]'::jsonb)
  into queue
  from open_reports o
  left join public.posts p on p.id = o.post_id
  left join public.comments c on c.id = o.comment_id
  left join public.messages d on d.id = o.message_id
  join public.profiles a on a.id = coalesce(p.author_id, c.author_id, d.author_id, o.profile_id);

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
        or exists (select 1 from public.messages d where d.id = l.target_id and d.removed_at is not null))
  ) order by l.id desc), '[]'::jsonb)
  into history
  from (select * from private.moderation_log order by id desc limit 50) l
  join public.profiles m on m.id = l.member_id
  left join public.profiles w on w.id = l.moderator_id;

  return jsonb_build_object('queue', queue, 'suspended', suspended, 'history', history);
end $$;

create or replace function public.moderate(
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
  elsif p_kind = 'message' then
    select author_id, left(body, 300) into member, excerpt from public.messages where id = p_id for update;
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
    elsif p_kind = 'message' then
      update public.messages set updated_at = clock_timestamp(),
        removed_at = case when p_action = 'restore' then null else coalesce(removed_at, now()) end where id = p_id;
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
      or (p_kind = 'message' and message_id = p_id)
      or (p_kind = 'profile' and profile_id = p_id));
  end if;
  insert into private.moderation_log (moderator_id, member_id, kind, target_id, action, reason, until, excerpt)
  values (me, member, p_kind, p_id, p_action, p_reason, ends, coalesce(excerpt, ''));
end $$;
