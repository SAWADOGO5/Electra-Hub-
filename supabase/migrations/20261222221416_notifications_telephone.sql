-- =============================================================================
-- VELORA : notifications du téléphone, même quand l'application est fermée.
--  · Chaque nouvelle ligne de « notifications » prévient la fonction Supabase
--    « push », qui envoie un message chiffré aux appareils du destinataire.
--  · Les clés d'envoi sont créées par cette fonction à son premier appel et ne
--    sortent jamais d'ici : personne n'a à les copier.
--  · Tant que l'adresse de la fonction n'est pas réglée, rien n'est envoyé.
-- =============================================================================

do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
end $$;

create table private.push_config (
  id boolean primary key default true check (id), -- une seule ligne
  function_url text,
  hook_secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  public_key text,
  private_key text
);
insert into private.push_config default values;
alter table private.push_config enable row level security;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- Seuls les services d'envoi des navigateurs sont acceptés : notre serveur n'écrit nulle part ailleurs.
  endpoint text not null unique check (
    char_length(endpoint) <= 1000
    and endpoint ~ '^https://(fcm\.googleapis\.com|jmt[0-9]+\.google\.com|[a-z0-9-]+\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/'
  ),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id, created_at);
alter table public.push_subscriptions enable row level security;
create policy "voir ses appareils" on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.push_subscriptions from anon, authenticated;
grant select (user_id, endpoint, created_at) on public.push_subscriptions to authenticated;

-- Prévient la fonction « push ». Un envoi impossible ne bloque jamais l'action du membre.
create function private.push_call(p_body jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  c private.push_config;
begin
  select * into c from private.push_config;
  if c.function_url is null then
    return;
  end if;
  perform net.http_post(
    url := c.function_url,
    body := p_body,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-velora-hook', c.hook_secret),
    timeout_milliseconds := 15000
  );
exception when others then
  raise warning 'push indisponible : %', sqlerrm;
end $$;

create function private.push_notification() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.push_subscriptions where user_id = new.user_id) then
    perform private.push_call(jsonb_build_object('notification', new.id));
  end if;
  return null;
end $$;
create trigger notifications_push after insert on public.notifications
  for each row execute function private.push_notification();
revoke execute on function private.push_call(jsonb), private.push_notification() from public;

-- -----------------------------------------------------------------------------
-- Côté membre
-- -----------------------------------------------------------------------------
create function public.push_public_key() returns text
language sql stable security definer set search_path = ''
as $$
  select public_key from private.push_config where function_url is not null
$$;

-- Un téléphone appartient au dernier membre qui l'inscrit.
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_welcome boolean default false) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  saved uuid;
begin
  if not exists (select 1 from public.push_subscriptions where endpoint = p_endpoint and user_id = me) or p_welcome then
    perform private.enforce_rate_limit('push', 20, interval '1 hour');
  end if;
  insert into public.push_subscriptions as s (user_id, endpoint, p256dh, auth) values (me, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = me, p256dh = excluded.p256dh, auth = excluded.auth
  returning s.id into saved;
  delete from public.push_subscriptions where id in (
    select id from public.push_subscriptions where user_id = me and id <> saved order by created_at desc offset 9
  );
  if p_welcome then
    perform private.push_call(jsonb_build_object('welcome', saved));
  end if;
end $$;

-- Sans adresse : tous les appareils du membre (changement de mot de passe).
create function public.remove_push_subscription(p_endpoint text default null) returns void
language sql security definer set search_path = ''
as $$
  delete from public.push_subscriptions where user_id = auth.uid() and (p_endpoint is null or endpoint = p_endpoint)
$$;

-- -----------------------------------------------------------------------------
-- Côté fonction « push » : clé de service ET code secret partagé
-- -----------------------------------------------------------------------------
create function private.check_push_secret(p_secret text) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from private.push_config where hook_secret = p_secret) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end $$;
revoke execute on function private.check_push_secret(text) from public;

create function public.push_job(p_secret text, p_notification uuid default null, p_welcome uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  n public.notifications;
begin
  perform private.check_push_secret(p_secret);
  select * into n from public.notifications where id = p_notification;
  return (select jsonb_build_object(
      'public_key', c.public_key, 'private_key', c.private_key,
      'notification', case when n.id is not null then jsonb_build_object(
        'type', n.type, 'post_id', n.post_id,
        'actor', (select jsonb_build_object('username', p.username, 'display_name', p.display_name) from public.profiles p where p.id = n.actor_id)
      ) end,
      'devices', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
        from public.push_subscriptions s where s.user_id = n.user_id or s.id = p_welcome)
    ) from private.push_config c);
end $$;

-- Les clés s'écrivent une seule fois ; la première enregistrée l'emporte.
create function public.push_set_keys(p_secret text, p_public text, p_private text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.check_push_secret(p_secret);
  update private.push_config set public_key = p_public, private_key = p_private where public_key is null;
end $$;

-- Appareils qui n'existent plus, signalés par Google, Mozilla ou Apple.
create function public.push_forget(p_secret text, p_ids uuid[]) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.check_push_secret(p_secret);
  delete from public.push_subscriptions where id = any (p_ids);
end $$;

revoke execute on function public.push_public_key(), public.save_push_subscription(text, text, text, boolean),
  public.remove_push_subscription(text), public.push_job(text, uuid, uuid), public.push_set_keys(text, text, text),
  public.push_forget(text, uuid[]) from public, anon, authenticated;
grant execute on function public.push_public_key(), public.save_push_subscription(text, text, text, boolean),
  public.remove_push_subscription(text) to authenticated;
grant execute on function public.push_job(text, uuid, uuid), public.push_set_keys(text, text, text),
  public.push_forget(text, uuid[]) to service_role;
