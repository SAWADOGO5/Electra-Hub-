-- =============================================================================
-- VELORA : messages vocaux, de 3 minutes au plus. Mêmes règles que les photos :
-- fichier privé, jamais dans une première demande, lisible par les participants
-- et, si le message est signalé, par la modération.
-- =============================================================================

update storage.buckets set allowed_mime_types = array['image/jpeg', 'image/webp', 'audio/webm', 'audio/mp4'] where id = 'message-media';

alter table public.messages add column media_seconds smallint check (media_seconds between 1 and 180);
alter table public.messages drop constraint messages_check1;
-- Une photo a une taille, un message vocal a une durée.
alter table public.messages add constraint messages_media_check check (
  (media_path is null and num_nonnulls(media_width, media_height, media_seconds) = 0)
  or (media_path is not null and num_nonnulls(media_width, media_height) = 2 and media_seconds is null)
  or (media_path is not null and num_nonnulls(media_width, media_height) = 0 and media_seconds is not null)
);

create or replace function public.my_conversations() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'person', private.person(c.other), 'request', c.accepted_at is null and c.requested_by = c.other,
      'last', jsonb_build_object('body', left(m.body, 120), 'photo', m.media_width is not null, 'voice', m.media_seconds is not null, 'deleted', m.deleted_at is not null,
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

create or replace function public.sync_conversation(p_id uuid, p_since timestamptz default null) returns jsonb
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
      from (select n.id, n.author_id, n.body, n.media_path, n.media_width, n.media_height, n.media_seconds, n.created_at, n.updated_at, n.deleted_at, n.removed_at
        from public.messages n where n.conversation_id = p_id and n.updated_at > p_since - interval '5 seconds'
          and (n.removed_at is null or n.author_id = me) order by n.updated_at limit 100) m) end);
end $$;

create or replace function public.send_message(p_to uuid, p_body text, p_media jsonb default null) returns jsonb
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
      and o.name ~ case when p_media ? 'seconds' then '\.(webm|m4a)$' else '\.(webp|jpg)$' end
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

  insert into public.messages (conversation_id, author_id, body, media_path, media_width, media_height, media_seconds)
  values (c.id, me, content, p_media ->> 'path', (p_media ->> 'width')::integer, (p_media ->> 'height')::integer,
    (p_media ->> 'seconds')::smallint)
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

create or replace function public.delete_message(p_id uuid) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  file text;
begin
  select media_path into file from public.messages where id = p_id and author_id = auth.uid() and deleted_at is null for update;
  if not found then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
  update public.messages set body = '', media_path = null, media_width = null, media_height = null, media_seconds = null,
    deleted_at = now(), updated_at = clock_timestamp() where id = p_id;
  return file;
end $$;
