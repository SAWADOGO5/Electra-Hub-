-- =============================================================================
-- VELORA : badge de vérification et publications sponsorisées.
--  · Tout passe par des fonctions : le membre demande, l'administrateur décide.
--  · Aucune pièce d'identité n'est demandée ni conservée.
--  · Gratuit pendant l'essai. Le paiement viendra dans une migration séparée,
--    entre la demande et l'activation.
--  · Le pays d'un membre ne sert à choisir une publicité que s'il l'a accepté.
-- =============================================================================

create function private.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.user_roles r where r.user_id = (select auth.uid()) and r.role = 'admin')
    and not private.is_suspended((select auth.uid()))
$$;
revoke execute on function private.is_admin() from public;

create table public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  category text not null check (category in ('person', 'creator', 'business')),
  evidence text not null check (char_length(btrim(evidence)) between 20 and 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'refused')),
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index verification_pending_idx on public.verification_requests (user_id) where status = 'pending';
create index verification_user_idx on public.verification_requests (user_id, created_at desc);

create table public.sponsorships (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  country text check (country ~ '^[A-Z]{2}$'), -- vide = tous les pays
  days smallint not null check (days between 1 and 30),
  status text not null default 'pending' check (status in ('pending', 'active', 'refused', 'stopped')),
  note text not null default '' check (char_length(note) <= 300),
  starts_at timestamptz,
  ends_at timestamptz, -- une publicité « active » dont la date est passée est terminée
  reach integer not null default 0, -- nombre de personnes différentes
  created_at timestamptz not null default now()
);
create index sponsorships_post_idx on public.sponsorships (post_id);
create index sponsorships_user_idx on public.sponsorships (user_id, created_at desc);
create index sponsorships_open_idx on public.sponsorships (status, ends_at) where status in ('pending', 'active');

-- Qui a vu quoi : sert à compter chaque personne une fois, jamais montré à l'annonceur.
create table private.sponsored_views (
  sponsorship_id uuid not null references public.sponsorships (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (sponsorship_id, user_id)
);
create index sponsored_views_user_idx on private.sponsored_views (user_id);

alter table public.verification_requests enable row level security;
alter table public.sponsorships enable row level security;
alter table private.sponsored_views enable row level security;
create policy "voir ses demandes de vérification" on public.verification_requests for select to authenticated
  using (user_id = (select auth.uid()));
create policy "voir ses publicités" on public.sponsorships for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.verification_requests, public.sponsorships from anon, authenticated;
grant select on public.verification_requests, public.sponsorships to authenticated;

-- Accord pour les publicités de son pays : refusé par défaut.
alter table public.profile_private add column ads_by_country boolean not null default false;
create policy "changer son accord publicitaire" on public.profile_private for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant update (ads_by_country) on public.profile_private to authenticated;

-- Notifications de VELORA elle-même : sans auteur.
alter table public.notifications alter column actor_id drop not null;
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  (actor_id is not null and type in ('follow', 'follow_request', 'follow_accepted', 'reaction', 'comment', 'reply'))
  or (actor_id is null and type in ('verified', 'verification_refused', 'unverified', 'sponsor_active', 'sponsor_refused', 'sponsor_stopped'))
);
create function private.notify_system(recipient uuid, kind text, post uuid default null) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.notifications
  where user_id = recipient and actor_id is null and type = kind and post_id is not distinct from post;
  insert into public.notifications (user_id, type, post_id) values (recipient, kind, post);
end $$;
revoke execute on function private.notify_system(uuid, text, uuid) from public;

-- Le badge certifie un nom : changer de nom le retire.
create function private.unverify_on_rename() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.is_verified and (new.username is distinct from old.username or new.display_name is distinct from old.display_name) then
    new.is_verified := false;
    new.account_type := 'standard';
  end if;
  return new;
end $$;
revoke execute on function private.unverify_on_rename() from public;
create trigger profiles_unverify before update of username, display_name on public.profiles
  for each row execute function private.unverify_on_rename();

-- Une publication peut-elle être sponsorisée ? Règle relue à la demande, à l'activation et à l'affichage.
create function private.can_sponsor(target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.posts p join public.profiles a on a.id = p.author_id
    where p.id = target and p.visibility = 'public' and p.removed_at is null
      and not a.is_private and not private.is_suspended(a.id)
  )
$$;
revoke execute on function private.can_sponsor(uuid) from public;

-- -----------------------------------------------------------------------------
-- Côté membre
-- -----------------------------------------------------------------------------
create function public.request_verification(p_category text, p_evidence text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me public.profiles;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.username is null then
    raise exception 'profile_incomplete' using errcode = 'P0001';
  elsif private.is_suspended(me.id) then
    raise exception 'suspended' using errcode = 'P0001';
  elsif me.is_verified then
    raise exception 'already_verified' using errcode = 'P0001';
  elsif exists (select 1 from public.verification_requests where user_id = me.id and status = 'pending') then
    raise exception 'already_requested' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('verification', 3, interval '30 days');
  insert into public.verification_requests (user_id, category, evidence) values (me.id, p_category, btrim(p_evidence));
end $$;

create function public.request_sponsorship(p_post uuid, p_country text, p_days integer) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if private.is_suspended(me) then
    raise exception 'suspended' using errcode = 'P0001';
  elsif not exists (select 1 from public.posts where id = p_post and author_id = me) or not private.can_sponsor(p_post) then
    raise exception 'not_sponsorable' using errcode = 'P0001';
  end if;
  -- Un seul dépôt à la fois par membre : évite deux demandes simultanées.
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  if exists (
    select 1 from public.sponsorships s
    where s.post_id = p_post and (s.status = 'pending' or (s.status = 'active' and s.ends_at > now()))
  ) then
    raise exception 'already_requested' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('sponsorship', 5, interval '1 day');
  insert into public.sponsorships (post_id, user_id, country, days) values (p_post, me, p_country, p_days);
end $$;

-- L'annonceur peut annuler sa demande ou arrêter sa publicité.
create function public.cancel_sponsorship(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.sponsorships set status = 'stopped', ends_at = least(ends_at, now())
  where id = p_id and user_id = auth.uid() and (status = 'pending' or (status = 'active' and ends_at > now()));
  if not found then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
end $$;

-- La publicité à montrer dans le fil : jamais la sienne, ni celle d'un membre bloqué. Les moins vues d'abord.
create function public.next_sponsored() returns table (sponsorship_id uuid, post_id uuid)
language sql volatile security definer set search_path = ''
as $$
  select s.id, s.post_id
  from public.sponsorships s
  join public.posts p on p.id = s.post_id
  left join private.sponsored_views v on v.sponsorship_id = s.id and v.user_id = (select auth.uid())
  where s.status = 'active' and s.ends_at > now()
    and s.user_id <> (select auth.uid())
    and private.can_sponsor(p.id)
    and private.can_view(p.author_id, p.visibility, p.removed_at)
    and (s.country is null or s.country = (
      select me.country from public.profiles me join public.profile_private pp on pp.user_id = me.id
      where me.id = (select auth.uid()) and pp.ads_by_country))
  order by v.seen_at nulls first, random()
  limit 1
$$;

create function public.record_sponsored_view(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  first_time boolean;
begin
  if not exists (
    select 1 from public.sponsorships s join public.posts p on p.id = s.post_id
    where s.id = p_id and s.status = 'active' and s.ends_at > now() and s.user_id <> auth.uid()
      and private.can_view(p.author_id, p.visibility, p.removed_at)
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

-- -----------------------------------------------------------------------------
-- Côté administrateur
-- -----------------------------------------------------------------------------
create or replace function public.moderation_count() returns integer
language sql stable security definer set search_path = ''
as $$
  select case when private.is_moderator() then (
    select count(distinct coalesce(r.post_id, r.comment_id, r.profile_id))::integer
    from public.reports r where r.outcome is null
  ) else 0 end
  + case when private.is_admin() then (
    (select count(*) from public.verification_requests where status = 'pending')
    + (select count(*) from public.sponsorships where status = 'pending')
  )::integer else 0 end
$$;

create function private.person(target uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', id, 'username', username, 'display_name', display_name,
    'avatar_path', avatar_path, 'is_verified', is_verified)
  from public.profiles where id = target
$$;
revoke execute on function private.person(uuid) from public;

create function public.admin_requests() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_moderator' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'verifications', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', r.id, 'category', r.category, 'evidence', r.evidence, 'created_at', r.created_at,
        'person', private.person(r.user_id), 'member_since', (select created_at from public.profiles where id = r.user_id)
      ) order by r.created_at), '[]'::jsonb)
      from (select * from public.verification_requests where status = 'pending' order by created_at limit 50) r),
    'verified', (select coalesce(jsonb_agg(private.person(v.id) order by v.display_name), '[]'::jsonb)
      from (select id, display_name from public.profiles where is_verified order by display_name limit 200) v),
    'ads', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'post_id', s.post_id, 'status', s.status, 'country', s.country, 'days', s.days,
        'created_at', s.created_at, 'ends_at', s.ends_at, 'reach', s.reach, 'person', private.person(s.user_id),
        'body', p.body, 'allowed', private.can_sponsor(p.id),
        'media', coalesce((select jsonb_agg(jsonb_build_object('path', m.path, 'width', m.width, 'height', m.height, 'alt', m.alt) order by m.position)
          from public.post_media m where m.post_id = p.id), '[]'::jsonb)
      ) order by s.status desc, s.created_at), '[]'::jsonb)
      from (select * from public.sponsorships
        where status = 'pending' or (status = 'active' and ends_at > now())
        order by status desc, created_at limit 100) s
      join public.posts p on p.id = s.post_id)
  );
end $$;

create function public.decide_verification(p_id uuid, p_approve boolean, p_note text default '') returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r public.verification_requests;
begin
  if not private.is_admin() then
    raise exception 'not_moderator' using errcode = '42501';
  end if;
  update public.verification_requests
  set status = case when p_approve then 'approved' else 'refused' end, note = coalesce(btrim(p_note), ''), decided_at = now()
  where id = p_id and status = 'pending' returning * into r;
  if r.id is null then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
  if p_approve then
    update public.profiles set is_verified = true,
      account_type = (case r.category when 'person' then 'standard' else r.category end)::public.account_type
    where id = r.user_id;
  end if;
  perform private.notify_system(r.user_id, case when p_approve then 'verified' else 'verification_refused' end);
  insert into private.moderation_log (moderator_id, member_id, kind, target_id, action, excerpt)
  values (auth.uid(), r.user_id, 'profile', r.user_id, case when p_approve then 'verify' else 'refuse_verification' end, r.note);
end $$;

create function public.revoke_verification(p_user uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_moderator' using errcode = '42501';
  end if;
  update public.profiles set is_verified = false, account_type = 'standard' where id = p_user and is_verified;
  if not found then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
  perform private.notify_system(p_user, 'unverified');
  insert into private.moderation_log (moderator_id, member_id, kind, target_id, action)
  values (auth.uid(), p_user, 'profile', p_user, 'unverify');
end $$;

create function public.decide_sponsorship(p_id uuid, p_action text, p_note text default '') returns void
language plpgsql security definer set search_path = ''
as $$
declare
  s public.sponsorships;
begin
  if not private.is_admin() then
    raise exception 'not_moderator' using errcode = '42501';
  end if;
  select * into s from public.sponsorships where id = p_id for update;
  if s.id is null
    or (p_action in ('approve', 'refuse') and s.status <> 'pending')
    or (p_action = 'stop' and (s.status <> 'active' or s.ends_at <= now())) then
    raise exception 'content_gone' using errcode = 'P0001';
  elsif p_action is null or p_action not in ('approve', 'refuse', 'stop') then
    raise exception 'invalid_action' using errcode = 'P0001';
  elsif p_action = 'approve' and not private.can_sponsor(s.post_id) then
    raise exception 'not_sponsorable' using errcode = 'P0001';
  end if;
  update public.sponsorships set
    status = case p_action when 'approve' then 'active' when 'refuse' then 'refused' else 'stopped' end,
    note = coalesce(btrim(p_note), ''),
    starts_at = case when p_action = 'approve' then now() else starts_at end,
    ends_at = case p_action when 'approve' then now() + make_interval(days => s.days) when 'stop' then now() else ends_at end
  where id = p_id;
  perform private.notify_system(s.user_id,
    case p_action when 'approve' then 'sponsor_active' when 'refuse' then 'sponsor_refused' else 'sponsor_stopped' end, s.post_id);
  insert into private.moderation_log (moderator_id, member_id, kind, target_id, action, excerpt)
  values (auth.uid(), s.user_id, 'post', s.post_id,
    case p_action when 'approve' then 'sponsor' when 'refuse' then 'refuse_sponsor' else 'stop_sponsor' end, coalesce(btrim(p_note), ''));
end $$;

revoke execute on function public.request_verification(text, text), public.request_sponsorship(uuid, text, integer),
  public.cancel_sponsorship(uuid), public.next_sponsored(), public.record_sponsored_view(uuid), public.admin_requests(),
  public.decide_verification(uuid, boolean, text), public.revoke_verification(uuid),
  public.decide_sponsorship(uuid, text, text) from public, anon;
grant execute on function public.request_verification(text, text), public.request_sponsorship(uuid, text, integer),
  public.cancel_sponsorship(uuid), public.next_sponsored(), public.record_sponsored_view(uuid), public.admin_requests(),
  public.decide_verification(uuid, boolean, text), public.revoke_verification(uuid),
  public.decide_sponsorship(uuid, text, text) to authenticated;
