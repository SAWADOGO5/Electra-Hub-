-- =============================================================================
-- VELORA : demandes de devis du Marché.
--  · Un membre adulte écrit ce qu'il cherche. C'est gratuit, visible 30 jours.
--  · Seule une boutique ouverte peut répondre, avec un seul devis par demande.
--  · Un devis n'est vu que par l'acheteur et par la boutique qui l'envoie.
--  · Accepter un devis crée une commande ordinaire, au prix du devis.
-- =============================================================================

create table public.quote_requests (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 80),
  description text not null default '' check (char_length(description) <= 2000),
  quantity integer not null default 1 check (quantity between 1 and 100000),
  budget bigint check (budget between 1 and 1000000000), -- pour le tout ; vide : non précisé
  -- Mêmes listes que « listings ».
  currency text not null check (currency in ('XOF', 'XAF', 'GNF', 'NGN', 'GHS', 'MAD', 'EUR', 'USD', 'CAD')),
  category text not null check (category in ('electronics', 'fashion', 'home', 'vehicles', 'food', 'farming', 'housing', 'services', 'other')),
  country text not null check (country ~ '^[A-Z]{2}$'),
  city text not null check (char_length(btrim(city)) between 2 and 60),
  search_text text not null default '',
  pending boolean not null default false, -- cachée en attendant la modération
  removed_at timestamptz,
  closed_at timestamptz,
  expires_at timestamptz not null default now() + interval '30 days',
  created_at timestamptz not null default now()
);
create index quote_requests_recent_idx on public.quote_requests (created_at desc, id desc) where closed_at is null and removed_at is null;
create index quote_requests_buyer_idx on public.quote_requests (buyer_id, created_at desc);

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.quote_requests (id) on delete cascade,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  page_id uuid not null references public.pages (id) on delete cascade,
  price bigint not null check (price between 1 and 1000000000), -- par pièce, dans la monnaie de la demande
  message text not null check (char_length(btrim(message)) between 1 and 1000),
  ordered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (request_id, seller_id)
);
create index quotes_seller_idx on public.quotes (seller_id, created_at desc);
create index quotes_page_idx on public.quotes (page_id);

-- La lecture passe par « quote_board » ; ces droits servent à l'export et à la suppression.
alter table public.quote_requests enable row level security;
alter table public.quotes enable row level security;
revoke all on public.quote_requests, public.quotes from anon, authenticated;
grant select, delete on public.quote_requests, public.quotes to authenticated;
create policy "voir ses demandes de devis" on public.quote_requests for select to authenticated using (buyer_id = (select auth.uid()));
create policy "supprimer ses demandes de devis" on public.quote_requests for delete to authenticated using (buyer_id = (select auth.uid()));
create policy "voir ses devis" on public.quotes for select to authenticated using (seller_id = (select auth.uid()));
create policy "retirer ses devis" on public.quotes for delete to authenticated using (seller_id = (select auth.uid()));

-- 1. Produits interdits : même règle que les annonces -----------------------------
create trigger quote_requests_filter before insert or update of title, description on public.quote_requests
  for each row execute function private.listing_filter();
create trigger quote_requests_search before insert or update of title, city, description on public.quote_requests
  for each row execute function private.listing_search();

-- 2. Signalements et modération ----------------------------------------------------
alter table public.reports
  add column request_id uuid references public.quote_requests (id) on delete cascade,
  drop constraint reports_check,
  add constraint reports_check check (num_nonnulls(post_id, comment_id, profile_id, message_id, listing_id, review_id, story_id, page_id, request_id) = 1),
  add constraint reports_reporter_request_key unique (reporter_id, request_id);
create index reports_request_idx on public.reports (request_id);
grant select (request_id), insert (request_id) on public.reports to authenticated;

create function private.report_request() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.pending then
    insert into public.reports (request_id, reason, details) values (new.id, 'illegal', 'Détection automatique');
  end if;
  return null;
end $$;
create trigger quote_requests_report after insert on public.quote_requests for each row execute function private.report_request();

create function private.settle_request() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.quote_requests set pending = false, removed_at = case when new.outcome = 'dismissed' then null else removed_at end
  where id = new.request_id and pending;
  return null;
end $$;
create trigger reports_settle_request after update of outcome on public.reports
  for each row when (new.request_id is not null and new.outcome is not null) execute function private.settle_request();

-- Une demande que tout membre peut lire.
create function private.request_open(r public.quote_requests) returns boolean
language sql stable security definer set search_path = ''
as $$
  select r.closed_at is null and r.removed_at is null and r.expires_at > now()
    and not private.is_suspended(r.buyer_id) and not private.is_blocked(r.buyer_id)
$$;
create function private.can_report_request(p_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.quote_requests r where r.id = p_id and r.buyer_id <> auth.uid() and private.request_open(r)) $$;
create policy "signaler une demande de devis visible" on public.reports as restrictive for insert to authenticated
  with check (request_id is null or private.can_report_request(request_id));

select private.patch_function('public.moderate(text, uuid, text, text, integer)', array[
  ['  elsif p_kind = ''profile'' then', '  elsif p_kind = ''request'' then
    select buyer_id, title into member, excerpt from public.quote_requests where id = p_id for update;
  elsif p_kind = ''profile'' then'],
  ['    elsif p_kind = ''story'' then
      update', '    elsif p_kind = ''request'' then
      update public.quote_requests set removed_at = case when p_action = ''restore'' then null else coalesce(removed_at, now()) end where id = p_id;
    elsif p_kind = ''story'' then
      update'],
  ['      or (p_kind = ''page'' and page_id = p_id)', '      or (p_kind = ''page'' and page_id = p_id)
      or (p_kind = ''request'' and request_id = p_id)']]);
select private.patch_function('public.moderation_overview()', array[
  ['r.story_id, r.page_id', 'r.story_id, r.page_id, r.request_id'],
  ['then ''page'' else', 'then ''page'' when o.request_id is not null then ''request'' else'],
  ['o.story_id, o.page_id, o.profile_id)', 'o.story_id, o.page_id, o.request_id, o.profile_id)'],
  ['t.removed_at, g.removed_at)', 't.removed_at, g.removed_at, q.removed_at)'],
  ['g.name || E''\n'' || private.shop_text(g),', 'g.name || E''\n'' || private.shop_text(g), q.title || E''\n'' || q.quantity || '' × , '' || q.city || E''\n'' || q.description,'],
  ['  left join public.pages g on g.id = o.page_id', '  left join public.pages g on g.id = o.page_id
  left join public.quote_requests q on q.id = o.request_id'],
  ['g.owner_id, o.profile_id)', 'g.owner_id, q.buyer_id, o.profile_id)'],
  ['        or exists (select 1 from public.reviews v', '        or exists (select 1 from public.quote_requests q where q.id = l.target_id and q.removed_at is not null)
        or exists (select 1 from public.reviews v']]);

-- 3. Notifications -------------------------------------------------------------------
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  (actor_id is not null and type in ('follow', 'follow_request', 'follow_accepted', 'reaction', 'comment', 'reply', 'share',
    'admin_ad', 'admin_payment', 'admin_badge', 'admin_shop', 'referral', 'review', 'review_reply', 'order_new', 'order_received', 'order_update', 'order_cancelled',
    'quote_request', 'quote_new'))
  or (actor_id is null and type in ('verified', 'verification_refused', 'unverified', 'badge_ending', 'badge_ended', 'sponsor_active', 'sponsor_refused',
    'sponsor_stopped', 'sponsor_to_pay', 'payment_missing', 'shop_active', 'shop_payment_missing', 'shop_ending', 'shop_ended'))
);

-- 4. Actions ----------------------------------------------------------------------------
create function public.request_quote(p_request jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  row_in public.quote_requests := jsonb_populate_record(null::public.quote_requests, p_request);
  saved public.quote_requests;
  shop uuid;
begin
  perform private.require_market_member();
  perform private.enforce_rate_limit('quote_request', 5, interval '1 day');
  insert into public.quote_requests (buyer_id, title, description, quantity, budget, currency, category, country, city)
  values (me, btrim(row_in.title), btrim(coalesce(row_in.description, '')), coalesce(row_in.quantity, 1), row_in.budget, row_in.currency,
    row_in.category, row_in.country, btrim(row_in.city))
  returning * into saved;
  -- Prévenir les boutiques ouvertes qui vendent dans cette catégorie, celles du pays d'abord.
  if saved.removed_at is null then
    for shop in
      select l.seller_id from public.listings l
      where l.page_id is not null and l.category = saved.category and l.seller_id <> me and l.sold_at is null and l.removed_at is null
        and private.listing_open(l.page_id, l.seller_id, l.source_id) and not private.is_suspended(l.seller_id)
      group by l.seller_id order by bool_or(l.country = saved.country) desc, max(l.created_at) desc limit 30
    loop
      perform private.notify_order(shop, 'quote_request');
    end loop;
  end if;
  return saved.id;
end $$;

-- Fermer sa demande, ou la rouvrir pour 30 jours.
create function public.set_quote_request_open(p_id uuid, p_open boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_market_member();
  update public.quote_requests set closed_at = case when p_open then null else coalesce(closed_at, now()) end,
    expires_at = case when p_open then now() + interval '30 days' else expires_at end
  where id = p_id and buyer_id = auth.uid() and removed_at is null and p_open is not null;
  if not found then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
end $$;

-- Envoyer son devis, ou le changer tant que la demande est ouverte.
create function public.send_quote(p_request uuid, p_price bigint, p_message text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  r public.quote_requests;
  shop uuid;
begin
  perform private.require_market_member();
  select id into shop from public.pages where owner_id = me and is_shop and removed_at is null;
  if shop is null or not private.shop_open(me) then
    raise exception 'shop_expired' using errcode = 'P0001';
  elsif not private.takes_requests(me) then
    raise exception 'requests_off' using errcode = 'P0001';
  end if;
  -- Le verrou évite qu'un prix change pendant que l'acheteur commande.
  select * into r from public.quote_requests where id = p_request and buyer_id <> me for update;
  if r.id is null or not private.request_open(r) then
    raise exception 'request_closed' using errcode = 'P0001';
  elsif private.forbidden_level(p_message) = 'block' then
    raise exception 'forbidden_item' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('quote', 60, interval '1 day');
  insert into public.quotes (request_id, seller_id, page_id, price, message) values (r.id, me, shop, p_price, btrim(p_message))
  on conflict (request_id, seller_id) do update set page_id = excluded.page_id, price = excluded.price, message = excluded.message, updated_at = now();
  perform private.notify_order(r.buyer_id, 'quote_new');
end $$;

-- « p_total » est le montant que l'acheteur a vu. La boutique confirme ensuite la commande, comme les autres.
create function public.accept_quote(p_quote uuid, p_recipient text, p_phone text, p_address text, p_note text, p_total bigint) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  r public.quote_requests;
  q public.quotes;
  saved uuid;
begin
  perform private.require_market_member();
  if btrim(coalesce(p_recipient, '')) = '' or btrim(coalesce(p_phone, '')) = '' or btrim(coalesce(p_address, '')) = '' then
    raise exception 'delivery_missing' using errcode = 'P0001';
  end if;
  select x.* into r from public.quote_requests x join public.quotes y on y.request_id = x.id where y.id = p_quote and x.buyer_id = me for update of x;
  select * into q from public.quotes where id = p_quote for update;
  if r.id is null or q.id is null or private.is_blocked(q.seller_id) or private.is_suspended(q.seller_id) or not private.shop_open(q.seller_id)
    or not exists (select 1 from public.pages where id = q.page_id and removed_at is null) then
    raise exception 'content_gone' using errcode = 'P0001';
  elsif not private.request_open(r) then
    raise exception 'request_closed' using errcode = 'P0001';
  elsif p_total is distinct from r.quantity * q.price then
    raise exception 'price_changed' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('order', 30, interval '1 day');
  insert into public.orders (buyer_id, seller_id, page_id, shop_name, currency, total, recipient, phone, address, note)
  select me, q.seller_id, g.id, g.name, r.currency, p_total, btrim(p_recipient), btrim(p_phone), btrim(p_address), btrim(coalesce(p_note, ''))
  from public.pages g where g.id = q.page_id
  returning id into saved;
  insert into public.order_items (order_id, position, title, quantity, unit_price) values (saved, 0, r.title, r.quantity, q.price);
  update public.quotes set ordered_at = now() where id = q.id;
  update public.quote_requests set closed_at = now() where id = r.id;
  insert into public.market_contacts (buyer_id, seller_id, title) values (me, q.seller_id, r.title)
  on conflict (buyer_id, seller_id) do update set listing_id = null, title = excluded.title;
  perform private.notify_order(q.seller_id, 'order_new');
  return saved;
end $$;

-- 5. Lecture --------------------------------------------------------------------------------
-- « p_view » : open (demandes des autres), mine (les miennes), sent (où j'ai envoyé un devis), one (une seule, « p_id »).
create function public.quote_board(p_view text, p_id uuid default null, p_query text default '', p_category text default null, p_country text default null,
  p_before timestamptz default null) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'description', r.description, 'quantity', r.quantity, 'budget', r.budget,
      'currency', r.currency, 'category', r.category, 'country', r.country, 'city', r.city, 'created_at', r.created_at, 'expires_at', r.expires_at,
      'status', case when r.pending then 'pending' when r.removed_at is not null then 'removed' when r.closed_at is not null then 'closed'
        when r.expires_at <= now() then 'expired' else 'open' end,
      'person', private.person(r.buyer_id),
      -- L'acheteur lit tous les devis ; une boutique ne lit que le sien.
      'quotes', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'price', q.price, 'message', q.message, 'updated_at', q.updated_at, 'ordered', q.ordered_at is not null,
          'person', private.person(q.seller_id), 'shop', jsonb_build_object('id', g.id, 'name', g.name, 'avatar_path', g.avatar_path),
          'summary', public.seller_summary(q.seller_id)) order by q.price, q.created_at), '[]'::jsonb)
        from public.quotes q join public.pages g on g.id = q.page_id
        where q.request_id = r.id and (q.seller_id = auth.uid() or (r.buyer_id = auth.uid() and not private.is_blocked(q.seller_id)
          and not private.is_suspended(q.seller_id) and (q.ordered_at is not null or (g.removed_at is null and private.shop_open(q.seller_id))))))
    ) order by r.created_at desc, r.id), '[]'::jsonb)
  from (select x.* from public.quote_requests x
    where auth.uid() is not null and (p_before is null or x.created_at < p_before) and case p_view
      when 'mine' then x.buyer_id = auth.uid()
      when 'open' then x.buyer_id <> auth.uid() and private.request_open(x) and (p_category is null or x.category = p_category) and (p_country is null or x.country = p_country)
        and not exists (select 1 from regexp_split_to_table(private.normalize(btrim(left(p_query, 80))), '\s+') word where strpos(x.search_text, word) = 0)
      when 'sent' then x.removed_at is null and not private.is_blocked(x.buyer_id) and exists (select 1 from public.quotes q where q.request_id = x.id and q.seller_id = auth.uid())
      when 'one' then x.id = p_id and (x.buyer_id = auth.uid() or private.request_open(x)
        or (x.removed_at is null and not private.is_blocked(x.buyer_id) and exists (select 1 from public.quotes q where q.request_id = x.id and q.seller_id = auth.uid())))
      else false end
    order by x.created_at desc, x.id limit 20) r
$$;

-- 6. Chaque heure : une demande finie depuis 90 jours est effacée avec ses devis.
select private.patch_function('public.shop_maintenance()', array[[
  '  update public.orders set recipient', '  delete from public.quote_requests where coalesce(closed_at, expires_at) < now() - interval ''90 days'';
  update public.orders set recipient']]);

-- 7. Droits
revoke all on function private.report_request(), private.settle_request(), private.request_open(public.quote_requests), private.can_report_request(uuid) from public;
grant execute on function private.can_report_request(uuid) to authenticated;
revoke all on function public.request_quote(jsonb), public.set_quote_request_open(uuid, boolean), public.send_quote(uuid, bigint, text),
  public.accept_quote(uuid, text, text, text, text, bigint), public.quote_board(text, uuid, text, text, text, timestamptz) from public, anon;
grant execute on function public.request_quote(jsonb), public.set_quote_request_open(uuid, boolean), public.send_quote(uuid, bigint, text),
  public.accept_quote(uuid, text, text, text, text, bigint), public.quote_board(text, uuid, text, text, text, timestamptz) to authenticated;
