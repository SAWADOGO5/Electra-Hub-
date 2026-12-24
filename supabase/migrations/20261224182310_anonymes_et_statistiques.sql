-- VELORA : messages anonymes à l'auteur d'une publication, et statistiques de ses publications.

-- 1. Vues : une par personne et par publication ------------------------------------------
create table public.post_views (
  post_id uuid not null references public.posts (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (post_id, viewer_id)
);
create index post_views_viewer_idx on public.post_views (viewer_id);
alter table public.post_views enable row level security;
revoke all on public.post_views from anon, authenticated;
grant select on public.post_views to authenticated;
grant all on public.post_views to service_role;
-- L'auteur ne voit qu'un nombre (post_stats), jamais la liste des personnes.
create policy "ce que j'ai vu" on public.post_views for select to authenticated using (viewer_id = (select auth.uid()));

create function public.record_post_views(p_ids uuid[]) returns void
language sql security definer set search_path = '' as $$
  insert into public.post_views (post_id, viewer_id)
  select p.id, (select auth.uid()) from public.posts p
  where p.id = any (p_ids[1:50]) and p.author_id <> (select auth.uid())
    and private.can_view(p.author_id, p.visibility, p.removed_at, p.trashed_at)
  on conflict do nothing
$$;

create function public.post_stats(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'views', (select count(*) from public.post_views where post_id = p.id),
    'reactions', p.reactions_count, 'comments', p.comments_count, 'shares', p.shares_count,
    'saves', (select count(*) from public.saves where post_id = p.id))
  from public.posts p where p.id = p_id and p.author_id = (select auth.uid())
$$;

-- 2. Messages anonymes ---------------------------------------------------------------------
-- L'expéditeur est conservé pour la modération. Aucun droit de lecture sur « sender_id » :
-- le destinataire ne peut ni le lire, ni filtrer avec.
alter table public.profile_private add column anonymous_messages boolean not null default true;
grant select (anonymous_messages), update (anonymous_messages) on public.profile_private to authenticated;

create table public.anonymous_messages (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  check (sender_id <> recipient_id)
);
create index anonymous_messages_recipient_idx on public.anonymous_messages (recipient_id, created_at desc);
create index anonymous_messages_sender_idx on public.anonymous_messages (sender_id);
create index anonymous_messages_post_idx on public.anonymous_messages (post_id);
alter table public.anonymous_messages enable row level security;
revoke all on public.anonymous_messages from anon, authenticated;
grant select (id, post_id, recipient_id, body, created_at), delete on public.anonymous_messages to authenticated;
grant all on public.anonymous_messages to service_role;
create policy "lire les messages anonymes reçus" on public.anonymous_messages for select to authenticated
  using (recipient_id = (select auth.uid()) and removed_at is null);
create policy "supprimer un message anonyme reçu" on public.anonymous_messages for delete to authenticated
  using (recipient_id = (select auth.uid()));
create trigger anonymous_messages_suspended before insert on public.anonymous_messages
  for each row execute function private.refuse_suspended();

-- Blocage sans révéler le nom : à part des blocages ordinaires, dont la liste est visible.
create table private.anonymous_blocks (
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  primary key (recipient_id, sender_id)
);
create index anonymous_blocks_sender_idx on private.anonymous_blocks (sender_id);

create function private.accepts_anonymous(p public.posts) returns boolean
language sql stable security definer set search_path = '' as $$
  select p.author_id <> (select auth.uid())
    and private.can_view(p.author_id, p.visibility, p.removed_at, p.trashed_at)
    and exists (select 1 from public.profile_private c where c.user_id = p.author_id and c.anonymous_messages)
$$;
create function public.accepts_anonymous(p public.posts) returns boolean
language sql stable set search_path = '' as $$ select private.accepts_anonymous(p) $$;

create function public.send_anonymous(p_post uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  p public.posts;
begin
  if me is null then
    raise exception 'not_authenticated' using errcode = '42501';
  elsif not exists (select 1 from public.profiles where id = me and username is not null) then
    raise exception 'profile_incomplete' using errcode = 'P0001';
  end if;
  select * into p from public.posts where id = p_post;
  if p.id is null or not private.accepts_anonymous(p) then
    raise exception 'no_anonymous' using errcode = 'P0001';
  end if;
  if private.is_suspended(me) then
    raise exception 'suspended' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('anonymous', 10, interval '1 day');
  if (select count(*) from public.anonymous_messages where sender_id = me and post_id = p_post) >= 3 then
    raise exception 'anonymous_limit' using errcode = 'P0001';
  end if;
  -- Personne bloquée : même réponse que d'habitude, mais rien n'est remis.
  if exists (select 1 from private.anonymous_blocks where recipient_id = p.author_id and sender_id = me) then
    return;
  end if;
  insert into public.anonymous_messages (post_id, recipient_id, sender_id, body) values (p_post, p.author_id, me, btrim(p_body));
  -- Une seule alerte à la fois par publication, sans nom.
  delete from public.notifications where user_id = p.author_id and type = 'anonymous' and post_id = p_post and read_at is not null;
  insert into public.notifications (user_id, type, post_id) values (p.author_id, 'anonymous', p_post) on conflict do nothing;
end $$;

create function public.block_anonymous(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  who uuid;
begin
  select sender_id into who from public.anonymous_messages where id = p_id and recipient_id = auth.uid();
  if who is null then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
  insert into private.anonymous_blocks (recipient_id, sender_id) values (auth.uid(), who) on conflict do nothing;
end $$;

-- Pour « Télécharger mes données » : ce que j'ai écrit anonymement.
create function public.my_anonymous_sent() returns table (post_id uuid, body text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.post_id, a.body, a.created_at from public.anonymous_messages a where a.sender_id = (select auth.uid()) order by a.created_at, a.id
$$;

revoke all on function private.accepts_anonymous(public.posts) from public;
grant execute on function private.accepts_anonymous(public.posts) to authenticated;
revoke all on function public.record_post_views(uuid[]), public.post_stats(uuid), public.accepts_anonymous(public.posts),
  public.send_anonymous(uuid, text), public.block_anonymous(uuid), public.my_anonymous_sent() from public, anon;
grant execute on function public.record_post_views(uuid[]), public.post_stats(uuid), public.accepts_anonymous(public.posts),
  public.send_anonymous(uuid, text), public.block_anonymous(uuid), public.my_anonymous_sent() to authenticated;

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  (actor_id is not null and type in ('follow', 'follow_request', 'follow_accepted', 'reaction', 'comment', 'reply', 'share',
    'admin_ad', 'admin_payment', 'referral', 'review', 'review_reply'))
  or (actor_id is null and type in ('verified', 'verification_refused', 'unverified', 'sponsor_active', 'sponsor_refused',
    'sponsor_stopped', 'sponsor_to_pay', 'payment_missing', 'anonymous')));

-- 3. Signalement et modération -----------------------------------------------------------
alter table public.reports
  add column anonymous_id uuid references public.anonymous_messages (id) on delete cascade,
  drop constraint reports_check,
  add constraint reports_check check (num_nonnulls(post_id, comment_id, profile_id, message_id, listing_id, review_id, story_id, anonymous_id) = 1),
  add constraint reports_reporter_anonymous_key unique (reporter_id, anonymous_id);
create index reports_anonymous_idx on public.reports (anonymous_id);
grant select (anonymous_id), insert (anonymous_id) on public.reports to authenticated;
-- S'ajoute à la règle « signaler » : seul le destinataire signale un message anonyme.
create policy "signaler un message anonyme reçu" on public.reports as restrictive for insert to authenticated
  with check (anonymous_id is null or exists (select 1 from public.anonymous_messages a where a.id = anonymous_id));

select private.patch_function('public.moderation_count()', array[
  ['r.review_id, r.story_id, r.profile_id', 'r.review_id, r.story_id, r.anonymous_id, r.profile_id']]);
select private.patch_function('public.moderation_overview()', array[
  ['r.review_id, r.story_id, count(*)', 'r.review_id, r.story_id, r.anonymous_id, count(*)'],
  ['r.review_id, r.story_id
', 'r.review_id, r.story_id, r.anonymous_id
'],
  ['then ''story'' else', 'then ''story'' when o.anonymous_id is not null then ''anonymous'' else'],
  ['o.story_id, o.profile_id)', 'o.story_id, o.anonymous_id, o.profile_id)'],
  ['v.removed_at, t.removed_at)', 'v.removed_at, t.removed_at, x.removed_at)'],
  ['t.body, a.bio)', 't.body, x.body, a.bio)'],
  ['left join public.stories t on t.id = o.story_id', 'left join public.stories t on t.id = o.story_id
  left join public.anonymous_messages x on x.id = o.anonymous_id'],
  ['t.author_id, o.profile_id)', 't.author_id, x.sender_id, o.profile_id)'],
  ['or exists (select 1 from public.stories s where s.id = l.target_id and s.removed_at is not null)',
   'or exists (select 1 from public.stories s where s.id = l.target_id and s.removed_at is not null)
        or exists (select 1 from public.anonymous_messages x where x.id = l.target_id and x.removed_at is not null)']]);
select private.patch_function('public.moderate(text, uuid, text, text, integer)', array[
  ['  elsif p_kind = ''profile'' then
    select id', '  elsif p_kind = ''anonymous'' then
    select sender_id, left(body, 300) into member, excerpt from public.anonymous_messages where id = p_id for update;
  elsif p_kind = ''profile'' then
    select id'],
  ['    elsif p_kind = ''review'' then
      update', '    elsif p_kind = ''anonymous'' then
      update public.anonymous_messages set removed_at = case when p_action = ''restore'' then null else coalesce(removed_at, now()) end where id = p_id;
    elsif p_kind = ''review'' then
      update'],
  ['or (p_kind = ''story'' and story_id = p_id)', 'or (p_kind = ''story'' and story_id = p_id)
      or (p_kind = ''anonymous'' and anonymous_id = p_id)']]);
