-- =============================================================================
-- VELORA : le Marché. Annonces, contact du vendeur, avis.
--  · Vendre et contacter un vendeur : 18 ans ou plus.
--  · VELORA ne reçoit pas l'argent des ventes et ne vérifie pas l'achat.
--  · Un avis exige d'avoir écrit au vendeur depuis une annonce ET que le vendeur
--    ait répondu. Un seul avis par acheteur et par vendeur.
--  · Le vendeur ne peut pas effacer un avis : ni en bloquant l'acheteur, ni en
--    supprimant l'annonce. Il peut y répondre une fois, ou le signaler.
--  · « Payé, jamais reçu » prévient aussi la modération.
-- =============================================================================

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 80),
  description text not null default '' check (char_length(description) <= 2000),
  price bigint not null check (price between 0 and 1000000000), -- 0 = gratuit
  currency text not null check (currency in ('XOF', 'XAF', 'GNF', 'NGN', 'GHS', 'MAD', 'EUR', 'USD', 'CAD')),
  category text not null check (category in ('electronics', 'fashion', 'home', 'vehicles', 'food', 'farming', 'housing', 'services', 'other')),
  condition text check (condition in ('new', 'used')), -- vide = sans objet
  country text not null check (country ~ '^[A-Z]{2}$'),
  city text not null check (char_length(btrim(city)) between 2 and 60),
  sold_at timestamptz,
  removed_at timestamptz,
  search_text text not null default '',
  created_at timestamptz not null default now()
);
create index listings_recent_idx on public.listings (created_at desc, id desc) where sold_at is null and removed_at is null;
create index listings_seller_idx on public.listings (seller_id, created_at desc);

create table public.listing_media (
  listing_id uuid not null references public.listings (id) on delete cascade,
  position smallint not null check (position between 0 and 3),
  path text not null unique,
  width integer not null check (width between 1 and 10000),
  height integer not null check (height between 1 and 10000),
  primary key (listing_id, position)
);

-- Qui a écrit à quel vendeur depuis une annonce : le droit de laisser un avis.
create table public.market_contacts (
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  listing_id uuid references public.listings (id) on delete set null,
  title text not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key (buyer_id, seller_id)
);
create index market_contacts_seller_idx on public.market_contacts (seller_id);
create index market_contacts_listing_idx on public.market_contacts (listing_id);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  title text not null, -- l'annonce concernée, conservée même si elle est supprimée
  rating smallint not null check (rating between 1 and 5),
  received boolean not null, -- faux = « payé, jamais reçu »
  body text not null default '' check (char_length(body) <= 1000),
  reply text check (char_length(btrim(reply)) between 1 and 1000),
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (author_id, seller_id),
  check (author_id <> seller_id),
  check (received or rating = 1)
);
create index reviews_seller_idx on public.reviews (seller_id, created_at desc);

create function private.listing_search() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.search_text := private.normalize(new.title || ' ' || new.city || ' ' || new.description);
  return new;
end $$;
create trigger listings_search before insert or update of title, city, description on public.listings
  for each row execute function private.listing_search();

-- -----------------------------------------------------------------------------
-- Qui voit quoi
-- -----------------------------------------------------------------------------
alter table public.listings enable row level security;
alter table public.listing_media enable row level security;
alter table public.market_contacts enable row level security;
alter table public.reviews enable row level security;
revoke all on public.listings, public.listing_media, public.market_contacts, public.reviews from anon, authenticated;
grant select on public.listings, public.listing_media, public.market_contacts, public.reviews to authenticated;
grant delete on public.listings to authenticated;

create policy "voir les annonces" on public.listings for select to authenticated
  using (seller_id = (select auth.uid())
    or (removed_at is null and not private.is_suspended(seller_id) and not private.is_blocked(seller_id)));
create policy "supprimer ses annonces" on public.listings for delete to authenticated
  using (seller_id = (select auth.uid()));
create policy "voir les photos des annonces visibles" on public.listing_media for select to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id));
create policy "voir ses propres contacts" on public.market_contacts for select to authenticated
  using (buyer_id = (select auth.uid()));
-- Le vendeur lit tous les avis reçus, pour pouvoir répondre, même d'une personne bloquée.
create policy "voir les avis" on public.reviews for select to authenticated
  using (author_id = (select auth.uid())
    or (removed_at is null and not private.is_suspended(author_id)
      and (seller_id = (select auth.uid()) or (not private.is_blocked(author_id) and not private.is_blocked(seller_id)))));

create policy "velora lire les photos du marché" on storage.objects for select to authenticated
  using (bucket_id = 'post-media' and exists (select 1 from public.listing_media m where m.path = objects.name));

-- -----------------------------------------------------------------------------
-- Vendre
-- -----------------------------------------------------------------------------
create function private.require_market_member() returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and username is not null) then
    raise exception 'profile_incomplete' using errcode = 'P0001';
  elsif private.is_suspended(auth.uid()) then
    raise exception 'suspended' using errcode = 'P0001';
  elsif not exists (select 1 from public.profile_private where user_id = auth.uid() and birth_date <= current_date - interval '18 years') then
    raise exception 'adults_only' using errcode = 'P0001';
  end if;
end $$;

-- p_id vide = nouvelle annonce. Les photos ne se changent pas ensuite.
create function public.save_listing(p_id uuid, p_listing jsonb, p_media jsonb default '[]') returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  row_in public.listings := jsonb_populate_record(null::public.listings, p_listing);
  saved uuid;
begin
  perform private.require_market_member();
  if p_id is not null then
    update public.listings set title = btrim(row_in.title), description = btrim(coalesce(row_in.description, '')), price = row_in.price,
      currency = row_in.currency, category = row_in.category, condition = row_in.condition, country = row_in.country, city = btrim(row_in.city)
    where id = p_id and seller_id = me returning id into saved;
    if saved is null then
      raise exception 'content_gone' using errcode = 'P0001';
    end if;
    return saved;
  end if;

  if not private.takes_requests(me) then
    raise exception 'requests_off' using errcode = 'P0001';
  elsif jsonb_typeof(p_media) is distinct from 'array' or jsonb_array_length(p_media) not between 1 and 4 or exists (
    select 1 from jsonb_array_elements(p_media) item where not exists (
      select 1 from storage.objects o where o.bucket_id = 'post-media' and o.name = item ->> 'path'
        and (storage.foldername(o.name))[1] = me::text)
  ) then
    raise exception 'invalid_media' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('listing', 20, interval '1 day');
  insert into public.listings (seller_id, title, description, price, currency, category, condition, country, city)
  values (me, btrim(row_in.title), btrim(coalesce(row_in.description, '')), row_in.price, row_in.currency, row_in.category,
    row_in.condition, row_in.country, btrim(row_in.city))
  returning id into saved;
  insert into public.listing_media (listing_id, position, path, width, height)
  select saved, n - 1, item ->> 'path', (item ->> 'width')::integer, (item ->> 'height')::integer
  from jsonb_array_elements(p_media) with ordinality x (item, n);
  return saved;
end $$;

create function public.set_listing_sold(p_id uuid, p_sold boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if private.is_suspended(auth.uid()) then
    raise exception 'suspended' using errcode = 'P0001';
  end if;
  update public.listings set sold_at = case when p_sold then now() end where id = p_id and seller_id = auth.uid();
  if not found then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- Lire
-- -----------------------------------------------------------------------------
create function public.seller_summary(p_seller uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'since', p.created_at,
    'listings', (select count(*) from public.listings l where l.seller_id = p.id and l.sold_at is null and l.removed_at is null),
    'reviews', r.total, 'average', r.average, 'not_received', r.missing)
  from public.profiles p, lateral (
    select count(*) as total, round(avg(v.rating), 1) as average, count(*) filter (where not v.received) as missing
    from public.reviews v where v.seller_id = p.id and v.removed_at is null and not private.is_suspended(v.author_id)) r
  where p.id = p_seller and (p.id = auth.uid() or (not private.is_blocked(p.id) and not private.is_suspended(p.id)))
$$;

-- p_seller vide = tout le Marché, sans les articles vendus. Exécutée avec les droits du membre : la RLS s'applique.
create function public.market_listings(p_query text default '', p_category text default null, p_country text default null,
  p_seller uuid default null, p_before timestamptz default null, p_before_id uuid default null) returns setof public.listings
language sql stable security invoker set search_path = ''
as $$
  select l.* from public.listings l
  where (p_seller is null or l.seller_id = p_seller)
    and (l.sold_at is null or p_seller = (select auth.uid()))
    and (l.removed_at is null or p_seller = (select auth.uid()))
    and (p_category is null or l.category = p_category)
    and (p_country is null or l.country = p_country)
    and not exists (select 1 from regexp_split_to_table(private.normalize(btrim(left(p_query, 80))), '\s+') word
      where strpos(l.search_text, word) = 0)
    and (p_before is null or (l.created_at, l.id) < (p_before, p_before_id))
  order by l.created_at desc, l.id desc limit 20
$$;

-- -----------------------------------------------------------------------------
-- Contacter le vendeur
-- -----------------------------------------------------------------------------
create function public.contact_seller(p_listing uuid, p_body text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  l public.listings;
begin
  perform private.require_market_member();
  select * into l from public.listings where id = p_listing and sold_at is null and removed_at is null
    and seller_id <> auth.uid() and not private.is_blocked(seller_id) and not private.is_suspended(seller_id);
  if l.id is null then
    raise exception 'content_gone' using errcode = 'P0001';
  elsif btrim(coalesce(p_body, '')) = '' then
    raise exception 'empty_post' using errcode = 'P0001';
  end if;
  -- Avant le message : la réponse du vendeur est toujours plus récente que le contact.
  insert into public.market_contacts (buyer_id, seller_id, listing_id, title) values (auth.uid(), l.seller_id, l.id, l.title)
  on conflict (buyer_id, seller_id) do update set listing_id = excluded.listing_id, title = excluded.title;
  perform public.send_message(l.seller_id, 'À propos de votre annonce « ' || l.title || ' » : ' || btrim(p_body));
end $$;

-- -----------------------------------------------------------------------------
-- Avis
-- -----------------------------------------------------------------------------
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  (actor_id is not null and type in ('follow', 'follow_request', 'follow_accepted', 'reaction', 'comment', 'reply',
    'admin_ad', 'admin_payment', 'referral', 'review', 'review_reply'))
  or (actor_id is null and type in ('verified', 'verification_refused', 'unverified', 'sponsor_active', 'sponsor_refused',
    'sponsor_stopped', 'sponsor_to_pay', 'payment_missing'))
);

-- Le vendeur a-t-il répondu depuis le contact ? Les messages effacés comptent.
create function private.seller_answered(k public.market_contacts) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.conversations c join public.messages m on m.conversation_id = c.id
    where c.user_a = least(k.buyer_id, k.seller_id) and c.user_b = greatest(k.buyer_id, k.seller_id)
      and m.author_id = k.seller_id and m.created_at > k.created_at)
$$;

create function public.save_review(p_seller uuid, p_rating integer, p_received boolean, p_body text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  k public.market_contacts;
  known boolean;
begin
  if private.is_suspended(me) then
    raise exception 'suspended' using errcode = 'P0001';
  end if;
  select * into k from public.market_contacts where buyer_id = me and seller_id = p_seller;
  if k.buyer_id is null or not private.seller_answered(k) then
    raise exception 'cannot_review' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('review', 20, interval '1 day');
  known := exists (select 1 from public.reviews where author_id = me and seller_id = p_seller);
  -- Un avis retiré par la modération le reste. La réponse portait sur l'ancien texte.
  insert into public.reviews (seller_id, author_id, title, rating, received, body)
  values (p_seller, me, k.title, case when p_received then p_rating else 1 end, p_received, btrim(coalesce(p_body, '')))
  on conflict (author_id, seller_id) do update set title = excluded.title, rating = excluded.rating, received = excluded.received,
    body = excluded.body, reply = null, created_at = now();
  if not p_received then
    insert into public.reports (reporter_id, profile_id, reason, details) values (me, p_seller, 'scam', 'Avis : payé, jamais reçu')
    on conflict (reporter_id, profile_id) do nothing;
  end if;
  if not known and not private.is_blocked(p_seller) then
    perform private.notify(p_seller, me, 'review');
  end if;
end $$;

create function public.delete_review(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.reviews where id = p_id and author_id = auth.uid() and removed_at is null;
  if not found then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
end $$;

create function public.reply_review(p_id uuid, p_reply text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  author uuid;
begin
  if private.is_suspended(auth.uid()) then
    raise exception 'suspended' using errcode = 'P0001';
  end if;
  update public.reviews set reply = btrim(p_reply) where id = p_id and seller_id = auth.uid() and removed_at is null and reply is null
  returning author_id into author;
  if author is null then
    raise exception 'content_gone' using errcode = 'P0001';
  elsif not private.is_blocked(author) then
    perform private.notify(author, auth.uid(), 'review_reply');
  end if;
end $$;

-- Mes contacts sur le Marché, avec le droit de laisser un avis, même si le vendeur m'a bloqué.
create function public.my_market_contacts() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('seller', private.person(k.seller_id), 'title', k.title, 'created_at', k.created_at,
      'answered', private.seller_answered(k), 'review', case when r.id is not null then jsonb_build_object('id', r.id, 'rating', r.rating,
        'received', r.received, 'body', r.body, 'reply', r.reply, 'removed', r.removed_at is not null) end)
    order by k.created_at desc), '[]'::jsonb)
  from (select * from public.market_contacts where buyer_id = auth.uid() order by created_at desc limit 100) k
  left join public.reviews r on r.author_id = k.buyer_id and r.seller_id = k.seller_id
$$;

-- -----------------------------------------------------------------------------
-- Modération : une annonce ou un avis signalé
-- -----------------------------------------------------------------------------
alter table public.reports add column listing_id uuid references public.listings (id) on delete cascade;
alter table public.reports add column review_id uuid references public.reviews (id) on delete cascade;
alter table public.reports drop constraint reports_check;
alter table public.reports add constraint reports_check
  check (num_nonnulls(post_id, comment_id, profile_id, message_id, listing_id, review_id) = 1);
alter table public.reports add constraint reports_reporter_listing_key unique (reporter_id, listing_id);
alter table public.reports add constraint reports_reporter_review_key unique (reporter_id, review_id);
create index reports_listing_idx on public.reports (listing_id);
create index reports_review_idx on public.reports (review_id);
grant insert (listing_id, review_id) on public.reports to authenticated;

drop policy "signaler" on public.reports;
create policy "signaler" on public.reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and (post_id is null or exists (select 1 from public.posts p where p.id = post_id))
    and (comment_id is null or exists (select 1 from public.comments c where c.id = comment_id))
    and (profile_id is null or exists (select 1 from public.profiles m where m.id = profile_id))
    and (message_id is null or exists (select 1 from public.messages d
      where d.id = message_id and d.author_id <> (select auth.uid()) and d.deleted_at is null and d.event is null))
    and (listing_id is null or exists (select 1 from public.listings l where l.id = listing_id and l.seller_id <> (select auth.uid())))
    and (review_id is null or exists (select 1 from public.reviews v where v.id = review_id and v.author_id <> (select auth.uid())))
  );

create or replace function private.is_reported_file(file text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.post_media m join public.reports r on r.post_id = m.post_id where m.path = file)
    or exists (select 1 from public.listing_media m join public.reports r on r.listing_id = m.listing_id where m.path = file)
$$;

create function private.review_text(v public.reviews) returns text
language sql immutable set search_path = ''
as $$ select case when v.received then v.rating || '/5' else 'Payé, jamais reçu' end || ' : ' || v.title || E'\n' || v.body $$;

create or replace function public.moderation_count() returns integer
language sql stable security definer set search_path = ''
as $$
  select case when private.is_moderator() then (
    select count(distinct coalesce(r.post_id, r.comment_id, r.message_id, r.listing_id, r.review_id, r.profile_id))::integer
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
    select r.post_id, r.comment_id, r.profile_id, r.message_id, r.listing_id, r.review_id, count(*) as total,
      min(r.created_at) as first_at, array_agg(r.reason) as reasons
    from public.reports r where r.outcome is null
    group by r.post_id, r.comment_id, r.profile_id, r.message_id, r.listing_id, r.review_id
    order by count(*) desc, min(r.created_at)
    limit 50
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'kind', case when o.post_id is not null then 'post' when o.comment_id is not null then 'comment'
      when o.message_id is not null then 'message' when o.listing_id is not null then 'listing'
      when o.review_id is not null then 'review' else 'profile' end,
    'id', coalesce(o.post_id, o.comment_id, o.message_id, o.listing_id, o.review_id, o.profile_id),
    'reasons', o.reasons,
    'first_at', o.first_at,
    'removed', coalesce(p.removed_at, c.removed_at, d.removed_at, l.removed_at, v.removed_at) is not null,
    'body', coalesce(p.body, c.body, d.body, l.title || E'\n' || l.price || ' ' || l.currency || ', ' || l.city || E'\n' || l.description,
      private.review_text(v), a.bio),
    'media', case when d.media_path is not null then jsonb_build_array(jsonb_build_object('path', d.media_path, 'width', d.media_width, 'height', d.media_height, 'alt', ''))
      else coalesce((
      select jsonb_agg(jsonb_build_object('path', m.path, 'width', m.width, 'height', m.height, 'alt', m.alt) order by m.position)
      from (select path, width, height, alt, position from public.post_media where post_id = o.post_id
        union all select path, width, height, '', position from public.listing_media where listing_id = o.listing_id) m), '[]'::jsonb) end,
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
  left join public.listings l on l.id = o.listing_id
  left join public.reviews v on v.id = o.review_id
  join public.profiles a on a.id = coalesce(p.author_id, c.author_id, d.author_id, l.seller_id, v.author_id, o.profile_id);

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
        or exists (select 1 from public.messages d where d.id = l.target_id and d.removed_at is not null)
        or exists (select 1 from public.listings a where a.id = l.target_id and a.removed_at is not null)
        or exists (select 1 from public.reviews v where v.id = l.target_id and v.removed_at is not null))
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
  elsif p_kind = 'listing' then
    select seller_id, title into member, excerpt from public.listings where id = p_id for update;
  elsif p_kind = 'review' then
    select author_id, left(private.review_text(v), 300) into member, excerpt from public.reviews v where id = p_id for update;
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
    elsif p_kind = 'listing' then
      update public.listings set removed_at = case when p_action = 'restore' then null else coalesce(removed_at, now()) end where id = p_id;
    elsif p_kind = 'review' then
      update public.reviews set removed_at = case when p_action = 'restore' then null else coalesce(removed_at, now()) end where id = p_id;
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
      or (p_kind = 'listing' and listing_id = p_id)
      or (p_kind = 'review' and review_id = p_id)
      or (p_kind = 'profile' and profile_id = p_id));
  end if;
  insert into private.moderation_log (moderator_id, member_id, kind, target_id, action, reason, until, excerpt)
  values (me, member, p_kind, p_id, p_action, p_reason, ends, coalesce(excerpt, ''));
end $$;

revoke execute on function private.listing_search(), private.require_market_member(), private.seller_answered(public.market_contacts),
  private.review_text(public.reviews) from public;
revoke execute on function public.save_listing(uuid, jsonb, jsonb), public.set_listing_sold(uuid, boolean), public.seller_summary(uuid),
  public.market_listings(text, text, text, uuid, timestamptz, uuid), public.contact_seller(uuid, text),
  public.save_review(uuid, integer, boolean, text), public.delete_review(uuid), public.reply_review(uuid, text),
  public.my_market_contacts() from public, anon;
grant execute on function public.save_listing(uuid, jsonb, jsonb), public.set_listing_sold(uuid, boolean), public.seller_summary(uuid),
  public.market_listings(text, text, text, uuid, timestamptz, uuid), public.contact_seller(uuid, text),
  public.save_review(uuid, integer, boolean, text), public.delete_review(uuid), public.reply_review(uuid, text),
  public.my_market_contacts() to authenticated;
