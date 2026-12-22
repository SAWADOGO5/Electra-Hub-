-- =============================================================================
-- VELORA · Socle (phases 1 à 3) : profils, abonnements, publications,
-- réactions, commentaires, blocages, signalements, fichiers.
--
-- Principes de sécurité :
--  1. Row Level Security sur TOUTES les tables.
--  2. Aucun droit pour les visiteurs non connectés (rôle « anon »).
--  3. Droits par colonne : un membre ne peut pas modifier lui-même son badge
--     « vérifié », son type de compte ou ses compteurs.
--  4. Les fonctions internes vivent dans le schéma « private », que l'API
--     Supabase n'expose pas.
-- =============================================================================

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- Par défaut Supabase ouvre les nouvelles tables à tous les rôles : on ferme,
-- puis on n'ouvre que le strict nécessaire.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges in schema private revoke execute on functions from public;

-- -----------------------------------------------------------------------------
-- Types
-- -----------------------------------------------------------------------------
create type public.account_type as enum ('standard', 'creator', 'business');
create type public.app_role as enum ('moderator', 'admin');
create type public.follow_status as enum ('pending', 'accepted');
create type public.post_visibility as enum ('public', 'followers', 'private');
create type public.reaction_type as enum ('love', 'bravo', 'laugh', 'wow', 'sad');

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  -- Vide tant que le membre n'a pas terminé son inscription (/bienvenue).
  username text unique check (username ~ '^[a-z0-9](?:[a-z0-9_.]{1,28})[a-z0-9]$'),
  display_name text not null default '' check (char_length(display_name) <= 60),
  bio text not null default '' check (char_length(bio) <= 300),
  avatar_path text,
  cover_path text,
  country text check (country ~ '^[A-Z]{2}$'),
  language text not null default 'fr' check (language ~ '^[a-z]{2}$'),
  is_private boolean not null default false,
  account_type public.account_type not null default 'standard',
  is_verified boolean not null default false,
  followers_count integer not null default 0,
  following_count integer not null default 0,
  posts_count integer not null default 0,
  search_text text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Un membre ne peut référencer que des images rangées dans son propre dossier.
  check (avatar_path is null or avatar_path like id::text || '/%'),
  check (cover_path is null or cover_path like id::text || '/%')
);
create index profiles_search_idx on public.profiles
  using gin (search_text extensions.gin_trgm_ops);

-- Informations strictement personnelles, séparées du profil visible.
create table public.profile_private (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  birth_date date not null check (birth_date > date '1900-01-01')
);

-- Rôles d'administration. Aucune écriture possible depuis l'application.
create table public.user_roles (
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  status public.follow_status not null default 'accepted',
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
create index follows_following_idx on public.follows (following_id, status, created_at desc);

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 5000),
  visibility public.post_visibility not null default 'public',
  reactions_count integer not null default 0,
  comments_count integer not null default 0,
  created_at timestamptz not null default now()
);
create index posts_recent_idx on public.posts (created_at desc, id desc);
create index posts_author_idx on public.posts (author_id, created_at desc, id desc);

create table public.post_media (
  post_id uuid not null references public.posts (id) on delete cascade,
  position smallint not null check (position between 0 and 3),
  path text not null unique,
  width integer not null check (width between 1 and 10000),
  height integer not null check (height between 1 and 10000),
  alt text not null default '' check (char_length(alt) <= 300),
  primary key (post_id, position)
);

create table public.reactions (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  type public.reaction_type not null,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index reactions_user_idx on public.reactions (user_id);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  parent_id uuid references public.comments (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index comments_post_idx on public.comments (post_id, created_at, id);
create index comments_parent_idx on public.comments (parent_id);
create index comments_author_idx on public.comments (author_id);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid references public.posts (id) on delete cascade,
  comment_id uuid references public.comments (id) on delete cascade,
  profile_id uuid references public.profiles (id) on delete cascade,
  reason text not null check (reason in ('spam', 'harassment', 'hate', 'violence', 'nudity', 'scam', 'other')),
  details text not null default '' check (char_length(details) <= 1000),
  created_at timestamptz not null default now(),
  check (num_nonnulls(post_id, comment_id, profile_id) = 1),
  unique (reporter_id, post_id),
  unique (reporter_id, comment_id),
  unique (reporter_id, profile_id)
);
create index reports_post_idx on public.reports (post_id);
create index reports_comment_idx on public.reports (comment_id);
create index reports_profile_idx on public.reports (profile_id);

-- Compteurs anti-abus (invisibles depuis l'API).
create table private.rate_counters (
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null,
  window_start timestamptz not null,
  hits integer not null default 1,
  primary key (user_id, action)
);

-- -----------------------------------------------------------------------------
-- Fonctions internes
-- -----------------------------------------------------------------------------

-- Texte de recherche : minuscules, sans accents.
create function private.normalize(value text) returns text
language sql stable set search_path = ''
as $$ select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(value, ''))) $$;

-- Ai-je été bloqué par cette personne ?
create function private.blocked_by(target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.blocks
    where blocker_id = target and blocked_id = (select auth.uid())
  )
$$;

-- Y a-t-il un blocage, dans un sens ou dans l'autre ?
create function private.is_blocked(target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = target and blocked_id = (select auth.uid()))
       or (blocker_id = (select auth.uid()) and blocked_id = target)
  )
$$;

-- Règle unique de visibilité d'une publication, utilisée partout.
create function private.can_view(author uuid, visibility public.post_visibility) returns boolean
language sql stable security definer set search_path = ''
as $$
  select author = (select auth.uid())
    or (
      visibility <> 'private'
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

-- Refuse l'action au-delà de « max_hits » par fenêtre de temps.
create function private.enforce_rate_limit(action_name text, max_hits integer, period interval)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  current_hits integer;
begin
  if auth.uid() is null then
    return; -- opération interne (administration, migration)
  end if;
  insert into private.rate_counters as c (user_id, action, window_start)
  values (auth.uid(), action_name, now())
  on conflict (user_id, action) do update set
    hits = case when c.window_start < now() - period then 1 else c.hits + 1 end,
    window_start = case when c.window_start < now() - period then now() else c.window_start end
  returning hits into current_hits;
  if current_hits > max_hits then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
end $$;

create function private.rate_limit_trigger() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.enforce_rate_limit(tg_argv[0], tg_argv[1]::integer, tg_argv[2]::interval);
  return new;
end $$;

-- Crée un profil vide à l'inscription.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.before_profile_write() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.username is distinct from old.username then
    if new.username is null then
      raise exception 'username_required' using errcode = 'P0001';
    end if;
    -- Premier choix de nom : l'âge doit avoir été vérifié par complete_profile().
    if old.username is null and not exists (
      select 1 from public.profile_private pp where pp.user_id = new.id
    ) then
      raise exception 'profile_incomplete' using errcode = 'P0001';
    end if;
    if new.username in ('velora', 'admin', 'administrateur', 'support', 'aide', 'help', 'moderation',
                        'moderateur', 'securite', 'security', 'officiel', 'official', 'root', 'system') then
      raise exception 'username_reserved' using errcode = 'P0001';
    end if;
  end if;
  new.search_text := private.normalize(coalesce(new.username, '') || ' ' || new.display_name);
  new.updated_at := now();
  return new;
end $$;
create trigger profiles_before_write before update of username, display_name, bio, avatar_path, cover_path,
  country, language, is_private on public.profiles
  for each row execute function private.before_profile_write();

-- Un compte qui redevient public accepte automatiquement les demandes en attente.
create function private.after_privacy_change() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.follows set status = 'accepted'
  where following_id = new.id and status = 'pending';
  return null;
end $$;
create trigger profiles_after_privacy after update of is_private on public.profiles
  for each row when (old.is_private and not new.is_private)
  execute function private.after_privacy_change();

-- Le serveur, jamais le client, décide si l'abonnement est immédiat.
create function private.before_follow_insert() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  select case when p.is_private then 'pending' else 'accepted' end::public.follow_status
  into new.status from public.profiles p where p.id = new.following_id;
  new.created_at := now();
  return new;
end $$;
create trigger follows_before_insert before insert on public.follows
  for each row execute function private.before_follow_insert();

create function private.count_follows() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  was integer := 0;
  is_now integer := 0;
  r public.follows;
begin
  if tg_op <> 'INSERT' then was := (old.status = 'accepted')::integer; r := old; end if;
  if tg_op <> 'DELETE' then is_now := (new.status = 'accepted')::integer; r := new; end if;
  if was <> is_now then
    update public.profiles set followers_count = followers_count + is_now - was where id = r.following_id;
    update public.profiles set following_count = following_count + is_now - was where id = r.follower_id;
  end if;
  return null;
end $$;
create trigger follows_count after insert or update or delete on public.follows
  for each row execute function private.count_follows();

-- Bloquer quelqu'un rompt les abonnements dans les deux sens.
create function private.after_block() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.follows
  where (follower_id = new.blocker_id and following_id = new.blocked_id)
     or (follower_id = new.blocked_id and following_id = new.blocker_id);
  return null;
end $$;
create trigger blocks_after_insert after insert on public.blocks
  for each row execute function private.after_block();

create function private.count_posts() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.profiles set posts_count = posts_count + 1 where id = new.author_id;
  else
    update public.profiles set posts_count = posts_count - 1 where id = old.author_id;
  end if;
  return null;
end $$;
create trigger posts_count after insert or delete on public.posts
  for each row execute function private.count_posts();

create function private.count_reactions() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.posts set reactions_count = reactions_count + 1 where id = new.post_id;
  else
    update public.posts set reactions_count = reactions_count - 1 where id = old.post_id;
  end if;
  return null;
end $$;
create trigger reactions_count after insert or delete on public.reactions
  for each row execute function private.count_reactions();

create function private.count_comments() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.posts set comments_count = comments_count + 1 where id = new.post_id;
  else
    update public.posts set comments_count = comments_count - 1 where id = old.post_id;
  end if;
  return null;
end $$;
create trigger comments_count after insert or delete on public.comments
  for each row execute function private.count_comments();

-- Une réponse doit viser un commentaire de premier niveau de la même publication.
create function private.before_comment_insert() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.parent_id is not null and not exists (
    select 1 from public.comments c
    where c.id = new.parent_id and c.post_id = new.post_id and c.parent_id is null
  ) then
    raise exception 'invalid_parent' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger comments_before_insert before insert on public.comments
  for each row execute function private.before_comment_insert();

-- Limites anti-spam.
create trigger comments_rate before insert on public.comments
  for each row execute function private.rate_limit_trigger('comment', '60', '10 minutes');
create trigger reactions_rate before insert on public.reactions
  for each row execute function private.rate_limit_trigger('reaction', '300', '10 minutes');
create trigger follows_rate before insert on public.follows
  for each row execute function private.rate_limit_trigger('follow', '100', '1 hour');
create trigger reports_rate before insert on public.reports
  for each row execute function private.rate_limit_trigger('report', '30', '1 hour');

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.profile_private enable row level security;
alter table public.user_roles enable row level security;
alter table public.follows enable row level security;
alter table public.blocks enable row level security;
alter table public.posts enable row level security;
alter table public.post_media enable row level security;
alter table public.reactions enable row level security;
alter table public.comments enable row level security;
alter table public.reports enable row level security;
alter table private.rate_counters enable row level security;

create policy "profil visible sauf si bloqué" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (username is not null and not private.blocked_by(id)));
create policy "modifier son profil" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "lire ses infos privées" on public.profile_private for select to authenticated
  using (user_id = (select auth.uid()));

create policy "lire son rôle" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()));

create policy "voir ses abonnements" on public.follows for select to authenticated
  using ((select auth.uid()) in (follower_id, following_id));
create policy "s'abonner" on public.follows for insert to authenticated
  with check (follower_id = (select auth.uid()) and not private.is_blocked(following_id));
create policy "accepter une demande" on public.follows for update to authenticated
  using (following_id = (select auth.uid()))
  with check (following_id = (select auth.uid()) and status = 'accepted');
create policy "se désabonner ou retirer un abonné" on public.follows for delete to authenticated
  using ((select auth.uid()) in (follower_id, following_id));

create policy "voir ses blocages" on public.blocks for select to authenticated
  using (blocker_id = (select auth.uid()));
create policy "bloquer" on public.blocks for insert to authenticated
  with check (blocker_id = (select auth.uid()));
create policy "débloquer" on public.blocks for delete to authenticated
  using (blocker_id = (select auth.uid()));

create policy "voir les publications autorisées" on public.posts for select to authenticated
  using (private.can_view(author_id, visibility));
create policy "modifier la visibilité de sa publication" on public.posts for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
create policy "supprimer sa publication" on public.posts for delete to authenticated
  using (author_id = (select auth.uid()));

-- Les sous-requêtes ci-dessous repassent par la RLS de « posts ».
create policy "voir les médias des publications visibles" on public.post_media for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));

create policy "voir les réactions" on public.reactions for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));
create policy "réagir" on public.reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.posts p where p.id = post_id));
create policy "changer sa réaction" on public.reactions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "retirer sa réaction" on public.reactions for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "voir les commentaires" on public.comments for select to authenticated
  using (
    author_id = (select auth.uid())
    or (not private.is_blocked(author_id) and exists (select 1 from public.posts p where p.id = post_id))
  );
create policy "commenter" on public.comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (select 1 from public.posts p where p.id = post_id)
    and exists (select 1 from public.profiles me where me.id = author_id and me.username is not null)
  );
create policy "supprimer son commentaire ou modérer sa publication" on public.comments for delete to authenticated
  using (
    author_id = (select auth.uid())
    or exists (select 1 from public.posts p where p.id = post_id and p.author_id = (select auth.uid()))
  );

create policy "voir ses signalements" on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()));
create policy "signaler" on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- Droits (tables et colonnes)
-- -----------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;

grant select on public.profiles, public.profile_private, public.user_roles, public.follows,
  public.blocks, public.posts, public.post_media, public.reactions, public.comments,
  public.reports to authenticated;

grant update (username, display_name, bio, avatar_path, cover_path, country, language, is_private)
  on public.profiles to authenticated;
grant insert (follower_id, following_id) on public.follows to authenticated;
grant update (status) on public.follows to authenticated;
grant delete on public.follows to authenticated;
grant insert (blocker_id, blocked_id) on public.blocks to authenticated;
grant delete on public.blocks to authenticated;
grant update (visibility) on public.posts to authenticated;
grant delete on public.posts to authenticated;
grant insert (post_id, user_id, type) on public.reactions to authenticated;
grant update (type) on public.reactions to authenticated;
grant delete on public.reactions to authenticated;
grant insert (post_id, author_id, parent_id, body) on public.comments to authenticated;
grant delete on public.comments to authenticated;
grant insert (reporter_id, post_id, comment_id, profile_id, reason, details) on public.reports to authenticated;

grant execute on function private.normalize(text), private.blocked_by(uuid), private.is_blocked(uuid),
  private.can_view(uuid, public.post_visibility) to authenticated;

-- -----------------------------------------------------------------------------
-- Fonctions appelables par l'application
-- -----------------------------------------------------------------------------

-- Termine l'inscription. La date de naissance n'est enregistrée qu'une fois.
create function public.complete_profile(
  p_username text, p_display_name text, p_birth_date date, p_country text, p_language text
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_username is null then
    raise exception 'username_required' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_display_name, ''))) = 0 then
    raise exception 'display_name_required' using errcode = 'P0001';
  end if;
  if p_birth_date is null or p_birth_date > (current_date - interval '13 years') then
    raise exception 'too_young' using errcode = 'P0001';
  end if;
  insert into public.profile_private (user_id, birth_date) values (auth.uid(), p_birth_date)
    on conflict (user_id) do nothing;
  update public.profiles
  set username = p_username, display_name = btrim(p_display_name), country = p_country, language = p_language
  where id = auth.uid();
end $$;

-- Crée une publication et ses images en une seule opération indivisible.
create function public.create_post(
  p_body text, p_visibility public.post_visibility, p_media jsonb default '[]'
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  new_id uuid;
  item jsonb;
  idx integer := 0;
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
  if char_length(btrim(coalesce(p_body, ''))) = 0 and jsonb_array_length(p_media) = 0 then
    raise exception 'empty_post' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('post', 20, interval '1 hour');

  insert into public.posts (author_id, body, visibility)
  values (me, btrim(coalesce(p_body, '')), p_visibility) returning id into new_id;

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

-- Fil d'actualité, du plus récent au plus ancien. SECURITY INVOKER : la RLS
-- de « posts » s'applique, la fonction ne peut donc rien révéler d'interdit.
create function public.feed(
  p_mode text default 'discover', p_before timestamptz default null,
  p_before_id uuid default null, p_limit integer default 10
) returns setof public.posts
language sql stable security invoker set search_path = ''
as $$
  select p.* from public.posts p
  where (p_before is null or (p.created_at, p.id) < (p_before, p_before_id))
    and case p_mode
      when 'following' then p.author_id = (select auth.uid()) or p.author_id in (
        select f.following_id from public.follows f
        where f.follower_id = (select auth.uid()) and f.status = 'accepted')
      else p.visibility = 'public'
    end
  order by p.created_at desc, p.id desc
  limit least(greatest(p_limit, 1), 30)
$$;

-- Colonne calculée : la réaction du membre connecté (« select=...,my_reaction »).
create function public.my_reaction(p public.posts) returns public.reaction_type
language sql stable security invoker set search_path = ''
as $$
  select r.type from public.reactions r where r.post_id = p.id and r.user_id = (select auth.uid())
$$;

create function public.search_profiles(p_query text, p_offset integer default 0, p_limit integer default 20)
returns setof public.profiles
language sql stable security invoker set search_path = ''
as $$
  with q as (
    -- Les caractères spéciaux de LIKE sont neutralisés.
    select replace(replace(replace(private.normalize(btrim(p_query)), '\', '\\'), '%', '\%'), '_', '\_') as term
  )
  select p.* from public.profiles p, q
  where p.username is not null and char_length(q.term) > 0
    and p.search_text like '%' || q.term || '%'
  order by (p.search_text like q.term || '%') desc, p.followers_count desc, p.username
  limit least(greatest(p_limit, 1), 30) offset least(greatest(p_offset, 0), 1000)
$$;

-- Suppression définitive : effacer le compte efface en cascade toutes ses données.
-- Les fichiers sont supprimés juste avant par l'application (API Storage).
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.complete_profile(text, text, date, text, text),
  public.create_post(text, public.post_visibility, jsonb),
  public.feed(text, timestamptz, uuid, integer),
  public.my_reaction(public.posts),
  public.search_profiles(text, integer, integer),
  public.delete_my_account()
to authenticated;

-- -----------------------------------------------------------------------------
-- Fichiers (Supabase Storage)
-- « profile-images » : public (avatars, couvertures).
-- « post-media » : privé, l'accès suit la visibilité de la publication.
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('profile-images', 'profile-images', true, 2097152, array['image/jpeg', 'image/webp']),
  ('post-media', 'post-media', false, 5242880, array['image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "velora envoyer dans son dossier" on storage.objects for insert to authenticated
  with check (
    bucket_id in ('profile-images', 'post-media')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "velora supprimer ses fichiers" on storage.objects for delete to authenticated
  using (
    bucket_id in ('profile-images', 'post-media')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "velora lire les fichiers autorisés" on storage.objects for select to authenticated
  using (
    (bucket_id in ('profile-images', 'post-media')
      and (storage.foldername(name))[1] = (select auth.uid())::text)
    or (bucket_id = 'post-media'
      and exists (select 1 from public.post_media m where m.path = objects.name))
  );
