-- =============================================================================
-- VELORA : boutiques du Marché.
--  · Une boutique est une page (« pages ») qui vend. Une seule par membre.
--  · Elle s'ouvre avec un mois gratuit, puis un abonnement d'un mois ou d'un an,
--    payé comme une publicité et validé par l'administrateur.
--  · Sans abonnement en cours, ses produits sont cachés : rien n'est effacé.
--    La page, les petites annonces et l'achat restent gratuits.
--  · Vente en gros (quantité minimale, prix par quantité), stock, et revente :
--    un produit repris chez un fournisseur qui expédie lui-même.
--  · Les commandes sont payées directement au vendeur. VELORA ne touche pas l'argent.
-- =============================================================================

-- 1. La boutique ----------------------------------------------------------------
alter table public.pages
  add column is_shop boolean not null default false,
  add column city text not null default '' check (char_length(city) <= 60),
  add column address text not null default '' check (char_length(address) <= 160),
  add column hours text not null default '' check (char_length(hours) <= 120),
  add column delivery text not null default '' check (char_length(delivery) <= 500);
create unique index pages_one_shop_idx on public.pages (owner_id) where is_shop;
grant update (city, address, hours, delivery) on public.pages to authenticated;

create function private.shop_text(p public.pages) returns text
language sql immutable set search_path = ''
as $$ select concat_ws(E'\n', nullif(private.about(p.bio, p.skills, p.services, p.links), ''), nullif(p.city, ''), nullif(p.address, ''), nullif(p.hours, ''), nullif(p.delivery, '')) $$;
revoke all on function private.shop_text(public.pages) from public;
select private.patch_function('private.report_page()', array[['private.about(new.bio, new.skills, new.services, new.links)', 'private.shop_text(new)']]);
drop trigger pages_report on public.pages;
create trigger pages_report after insert or update of name, bio, skills, services, links, city, address, hours, delivery on public.pages
  for each row execute function private.report_page();
drop trigger pages_suspended on public.pages;
create trigger pages_suspended before insert or update of name, category, bio, avatar_path, cover_path, country, language, skills, services, links, city, address, hours, delivery
  on public.pages for each row execute function private.refuse_suspended();
drop trigger pages_edit_rate on public.pages;
create trigger pages_edit_rate before update of name, category, bio, avatar_path, cover_path, country, language, skills, services, links, city, address, hours, delivery
  on public.pages for each row execute function private.rate_limit_trigger('page_edit', '60', '1 hour');

-- 2. L'abonnement ---------------------------------------------------------------
alter table private.ad_payment_settings
  add column shop_month integer check (shop_month between 100 and 1000000),
  add column shop_year integer check (shop_year between 100 and 1000000),
  add constraint shop_both_prices check ((shop_month is null) = (shop_year is null)),
  add constraint shop_payable check (shop_month is null or (holder <> '' and coalesce(orange_number, moov_number, wave_number) is not null));

create table public.shop_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  plan text not null check (plan in ('trial', 'month', 'year')),
  amount integer check (amount > 0),
  status text not null check (status in ('awaiting_payment', 'active')),
  note text not null default '' check (char_length(note) <= 300),
  starts_at timestamptz,
  ends_at timestamptz,
  reminded_at timestamptz,
  created_at timestamptz not null default now(),
  check ((plan = 'trial') = (amount is null)),
  check (status <> 'active' or (starts_at is not null and ends_at > starts_at))
);
create index shop_subscriptions_user_idx on public.shop_subscriptions (user_id, ends_at desc);
create unique index shop_subscriptions_trial_idx on public.shop_subscriptions (user_id) where plan = 'trial';
create unique index shop_subscriptions_open_idx on public.shop_subscriptions (user_id) where status = 'awaiting_payment';
alter table public.shop_subscriptions enable row level security;
revoke all on public.shop_subscriptions from anon, authenticated;
grant select on public.shop_subscriptions to authenticated;
create policy "voir ses abonnements de boutique" on public.shop_subscriptions for select to authenticated using (user_id = (select auth.uid()));

-- L'équipe tient sa boutique sans se payer elle-même.
create function private.shop_open(p_owner uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.shop_subscriptions s where s.user_id = p_owner and s.status = 'active' and s.ends_at > now())
    or exists (select 1 from public.user_roles r where r.user_id = p_owner and r.role = 'admin')
$$;
revoke all on function private.shop_open(uuid) from public;
grant execute on function private.shop_open(uuid) to authenticated;

create function public.is_shop_open(p_owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select private.shop_open(p_owner) $$;

create function public.shop_prices() returns jsonb
language sql stable security definer set search_path = ''
as $$ select case when shop_month is not null then jsonb_build_object('month', shop_month, 'year', shop_year) end from private.ad_payment_settings $$;

-- Ouvre la boutique sur une page existante, ou en crée une. Le premier mois est offert une seule fois.
create function public.open_shop(p_page uuid, p_shop jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  row_in public.pages := jsonb_populate_record(null::public.pages, p_shop);
  shop uuid;
begin
  perform private.require_market_member();
  perform pg_advisory_xact_lock(hashtextextended(me::text, 2));
  if exists (select 1 from public.pages where owner_id = me and is_shop) then
    raise exception 'shop_exists' using errcode = 'P0001';
  elsif not private.is_admin() and not exists (select 1 from private.ad_payment_settings where shop_month is not null) then
    raise exception 'shop_closed' using errcode = 'P0001';
  elsif not private.takes_requests(me) then
    raise exception 'requests_off' using errcode = 'P0001';
  end if;
  if p_page is null then
    insert into public.pages (owner_id, name, category, bio, country, is_shop, city, address, hours, delivery)
    values (me, btrim(row_in.name), 'shop', btrim(coalesce(row_in.bio, '')), row_in.country, true, btrim(coalesce(row_in.city, '')),
      btrim(coalesce(row_in.address, '')), btrim(coalesce(row_in.hours, '')), btrim(coalesce(row_in.delivery, '')))
    returning id into shop;
  else
    update public.pages set is_shop = true, city = btrim(coalesce(row_in.city, '')), address = btrim(coalesce(row_in.address, '')),
      hours = btrim(coalesce(row_in.hours, '')), delivery = btrim(coalesce(row_in.delivery, ''))
    where id = p_page and owner_id = me and removed_at is null returning id into shop;
    if shop is null then
      raise exception 'page_gone' using errcode = 'P0001';
    end if;
  end if;
  if not private.is_admin() then
    insert into public.shop_subscriptions (user_id, plan, status, starts_at, ends_at) values (me, 'trial', 'active', now(), now() + interval '1 month')
    on conflict (user_id) where plan = 'trial' do nothing;
  end if;
  return shop;
end $$;

-- Choisir une durée. Changer d'avis avant de payer remplace le choix précédent.
create function public.request_shop_plan(p_plan text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  price integer;
begin
  perform private.require_market_member();
  perform pg_advisory_xact_lock(hashtextextended(me::text, 2));
  if not exists (select 1 from public.pages where owner_id = me and is_shop) then
    raise exception 'page_gone' using errcode = 'P0001';
  end if;
  select case p_plan when 'month' then shop_month when 'year' then shop_year end into price from private.ad_payment_settings;
  if price is null then
    raise exception 'shop_closed' using errcode = 'P0001';
  elsif exists (select 1 from public.ad_payments a join public.shop_subscriptions s on s.id = a.subscription_id where s.user_id = me and a.status = 'submitted') then
    raise exception 'payment_in_review' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('shop_plan', 20, interval '1 day');
  delete from public.shop_subscriptions where user_id = me and status = 'awaiting_payment';
  insert into public.shop_subscriptions (user_id, plan, amount, status) values (me, p_plan, price, 'awaiting_payment');
end $$;

-- Paiement : le même parcours que la publicité et le badge.
alter table public.ad_payments
  add column subscription_id uuid references public.shop_subscriptions (id) on delete set null,
  drop constraint ad_payments_one_target,
  add constraint ad_payments_one_target check (num_nonnulls(sponsorship_id, verification_id, subscription_id) <= 1);
create index ad_payments_subscription_idx on public.ad_payments (subscription_id);
create unique index ad_payments_open_shop_idx on public.ad_payments (subscription_id) where status = 'submitted';
grant select (subscription_id) on public.ad_payments to authenticated;

select private.patch_function('public.payment_details(uuid)', array[[
  'r.status = ''awaiting_payment'')', 'r.status = ''awaiting_payment'')
    or exists (select 1 from public.shop_subscriptions b where b.id = p_id and b.user_id = (select auth.uid()) and b.status = ''awaiting_payment'')']]);
select private.patch_function('public.submit_ad_payment(uuid,text,text,text,text,text,text)', array[
  ['  r public.verification_requests;', '  r public.verification_requests;
  b public.shop_subscriptions;'],
  ['  if s.id is null and r.id is null then', '  if s.id is null and r.id is null then
    select * into b from public.shop_subscriptions where id = p_id and user_id = me and status = ''awaiting_payment'' for update;
  end if;
  if s.id is null and r.id is null and b.id is null then'],
  ['or verification_id = r.id)', 'or verification_id = r.id or subscription_id = b.id)'],
  ['(sponsorship_id, verification_id, user_id', '(sponsorship_id, verification_id, subscription_id, user_id'],
  ['(s.id, r.id, me, coalesce(s.amount, r.amount)', '(s.id, r.id, b.id, me, coalesce(s.amount, r.amount, b.amount)']]);
drop policy "velora envoyer sa preuve de paiement" on storage.objects;
create policy "velora envoyer sa preuve de paiement" on storage.objects for insert to authenticated with check (
  bucket_id = 'payment-proofs' and (storage.foldername(name))[1] = (select auth.uid())::text
  and (exists (select 1 from public.sponsorships s where s.user_id = (select auth.uid()) and s.status = 'awaiting_payment')
    or exists (select 1 from public.verification_requests r where r.user_id = (select auth.uid()) and r.status = 'awaiting_payment')
    or exists (select 1 from public.shop_subscriptions b where b.user_id = (select auth.uid()) and b.status = 'awaiting_payment'))
);

create function private.decide_shop_payment(p_payment uuid, p_received boolean, p_note text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  pay public.ad_payments;
  b public.shop_subscriptions;
  from_day timestamptz;
begin
  select s.* into b from public.shop_subscriptions s join public.ad_payments a on a.subscription_id = s.id where a.id = p_payment for update of s;
  select * into pay from public.ad_payments where id = p_payment for update;
  if pay.id is null or pay.status <> 'submitted' or b.id is null or b.status <> 'awaiting_payment' or p_received is null then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
  update public.ad_payments set status = case when p_received then 'confirmed' else 'rejected' end, decided_at = now() where id = pay.id;
  -- Payer en avance ajoute au temps restant.
  select greatest(max(ends_at), now()) into from_day from public.shop_subscriptions where user_id = b.user_id and status = 'active';
  from_day := coalesce(from_day, now());
  update public.shop_subscriptions set note = coalesce(btrim(p_note), ''),
    status = case when p_received then 'active' else status end,
    starts_at = case when p_received then from_day end,
    ends_at = case when p_received then from_day + case b.plan when 'year' then interval '1 year' else interval '1 month' end end
  where id = b.id;
  perform private.notify_system(b.user_id, case when p_received then 'shop_active' else 'shop_payment_missing' end);
  insert into private.moderation_log (moderator_id, member_id, kind, target_id, action, excerpt)
  values (auth.uid(), b.user_id, 'profile', b.user_id, case when p_received then 'payment_received' else 'payment_missing' end,
    pay.operator || ' ' || pay.reference || ' : ' || pay.amount || ' FCFA');
end $$;
select private.patch_function('public.decide_ad_payment(uuid,boolean,text)', array[[
  '  -- Toujours la publicité d''abord', '  if exists (select 1 from public.ad_payments where id = p_payment and subscription_id is not null) then
    perform private.decide_shop_payment(p_payment, p_received, p_note);
    return;
  end if;
  -- Toujours la publicité d''abord']]);

drop function public.save_payment_settings(boolean, text, text, text, jsonb, text, text, text, integer);
create function public.save_payment_settings(
  p_enabled boolean, p_holder text, p_orange text, p_moov text, p_prices jsonb,
  p_orange_code text default '*144*2*1*NUMERO*MONTANT#', p_moov_code text default '*555#', p_wave text default '', p_badge integer default null,
  p_shop_month integer default null, p_shop_year integer default null
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_moderator' using errcode = '42501';
  end if;
  delete from private.ad_prices where true;
  insert into private.ad_prices (days, amount)
  select e.key::smallint, e.value::integer from jsonb_each_text(p_prices) e;
  if p_enabled and (select count(*) from private.ad_prices) <> 5 then
    raise exception 'invalid_action' using errcode = 'P0001';
  end if;
  update private.ad_payment_settings
  set enabled = p_enabled, holder = btrim(p_holder), orange_number = nullif(p_orange, ''), moov_number = nullif(p_moov, ''),
    orange_code = p_orange_code, moov_code = p_moov_code, wave_number = nullif(p_wave, ''), badge_price = p_badge,
    shop_month = p_shop_month, shop_year = p_shop_year
  where id;
end $$;
select private.patch_function('public.admin_payment_settings()', array[
  ['''badge_price'', c.badge_price,', '''badge_price'', c.badge_price, ''shop_month'', c.shop_month, ''shop_year'', c.shop_year,'],
  ['''badge'', y.verification_id is not null,', '''badge'', y.verification_id is not null, ''shop'', y.subscription_id is not null,']]);
select private.patch_function('public.admin_requests()', array[[
  '''ads'', (select', '''shops'', (select coalesce(jsonb_agg(jsonb_build_object(''id'', b.id, ''plan'', b.plan, ''amount'', b.amount, ''person'', private.person(b.user_id),
        ''page'', (select jsonb_build_object(''id'', g.id, ''name'', g.name) from public.pages g where g.owner_id = b.user_id and g.is_shop),
        ''payment'', jsonb_build_object(''id'', y.id, ''operator'', y.operator, ''reference'', y.reference, ''created_at'', y.created_at,
          ''first_name'', y.payer_first_name, ''last_name'', y.payer_last_name, ''phone'', y.payer_phone, ''proof'', y.proof_path)
      ) order by y.created_at), ''[]''::jsonb)
      from public.shop_subscriptions b join public.ad_payments y on y.subscription_id = b.id and y.status = ''submitted''),
    ''ads'', (select']]);
select private.patch_function('public.moderation_count()', array[['or verification_id is not null)', 'or verification_id is not null or subscription_id is not null)']]);

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  (actor_id is not null and type in ('follow', 'follow_request', 'follow_accepted', 'reaction', 'comment', 'reply', 'share',
    'admin_ad', 'admin_payment', 'admin_badge', 'admin_shop', 'referral', 'review', 'review_reply', 'order_new', 'order_received', 'order_update', 'order_cancelled'))
  or (actor_id is null and type in ('verified', 'verification_refused', 'unverified', 'badge_ending', 'badge_ended', 'sponsor_active', 'sponsor_refused',
    'sponsor_stopped', 'sponsor_to_pay', 'payment_missing', 'shop_active', 'shop_payment_missing', 'shop_ending', 'shop_ended'))
);
create function private.alert_shop() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.status = old.status then
    return null;
  end if;
  delete from public.notifications n where n.actor_id = new.user_id and n.type = 'admin_shop';
  if new.status = 'submitted' and new.user_id is not null then
    insert into public.notifications (user_id, actor_id, type)
    select r.user_id, new.user_id, 'admin_shop' from public.user_roles r where r.role = 'admin' and r.user_id <> new.user_id
    on conflict do nothing;
  end if;
  return null;
end $$;
create trigger shop_payment_alert after insert or update of status on public.ad_payments
  for each row when (new.subscription_id is not null) execute function private.alert_shop();

-- 3. Les produits ---------------------------------------------------------------
create function private.valid_tiers(tiers jsonb, price bigint, min_quantity integer) returns boolean
language plpgsql immutable set search_path = ''
as $$
declare
  t jsonb;
  last_quantity bigint := min_quantity;
  last_price bigint := price;
begin
  if jsonb_typeof(tiers) <> 'array' or jsonb_array_length(tiers) > 3 then
    return false;
  end if;
  for t in select * from jsonb_array_elements(tiers) loop
    if jsonb_typeof(t) <> 'object' or (select count(*) from jsonb_object_keys(t)) <> 2
      or coalesce(t ->> 'quantity', '') !~ '^[0-9]{1,6}$' or coalesce(t ->> 'price', '') !~ '^[0-9]{1,10}$' then
      return false;
    elsif (t ->> 'quantity')::bigint <= last_quantity or (t ->> 'price')::bigint >= last_price or (t ->> 'price')::bigint < 1 then
      return false;
    end if;
    last_quantity := (t ->> 'quantity')::bigint;
    last_price := (t ->> 'price')::bigint;
  end loop;
  return true;
end $$;
alter table public.listings
  add column page_id uuid references public.pages (id) on delete cascade,
  add column stock integer check (stock between 0 and 1000000), -- vide : non suivi
  add column min_quantity integer not null default 1 check (min_quantity between 1 and 100000),
  add column tiers jsonb not null default '[]',
  add column resale boolean not null default false,
  add column source_id uuid references public.listings (id) on delete cascade,
  add constraint listings_tiers_check check (private.valid_tiers(tiers, price, min_quantity)),
  add constraint listings_shop_only check (page_id is not null or (stock is null and min_quantity = 1 and tiers = '[]' and not resale and source_id is null)),
  add constraint listings_resold check (source_id is null or (stock is null and not resale));
create index listings_page_idx on public.listings (page_id, created_at desc) where page_id is not null;
create index listings_source_idx on public.listings (source_id) where source_id is not null;
create unique index listings_resold_once_idx on public.listings (page_id, source_id) where source_id is not null;
grant select (page_id, stock, min_quantity, tiers, resale, source_id) on public.listings to authenticated;
-- Un produit repris montre les photos du fournisseur.
alter table public.listing_media drop constraint listing_media_path_key;
create index listing_media_path_idx on public.listing_media (path);

-- Boutique ouverte, et pour un produit repris : fournisseur qui le vend toujours.
create function private.listing_open(p_page uuid, p_seller uuid, p_source uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_page is null or (private.shop_open(p_seller) and (p_source is null or exists (
    select 1 from public.listings s where s.id = p_source and s.resale and s.sold_at is null and s.removed_at is null
      and private.shop_open(s.seller_id) and not private.is_suspended(s.seller_id))))
$$;
revoke all on function private.listing_open(uuid, uuid, uuid) from public;
grant execute on function private.listing_open(uuid, uuid, uuid) to authenticated;
alter policy "voir les annonces" on public.listings using (
  seller_id = (select auth.uid()) or (removed_at is null and not private.is_suspended(seller_id) and not private.is_blocked(seller_id)
    and private.listing_open(page_id, seller_id, source_id)));
select private.patch_function('public.contact_seller(uuid,text)', array[[
  'and not private.is_suspended(seller_id);', 'and not private.is_suspended(seller_id) and private.listing_open(page_id, seller_id, source_id);']]);
select private.patch_function('public.seller_summary(uuid)', array[[
  'l.removed_at is null)', 'l.removed_at is null and private.listing_open(l.page_id, l.seller_id, l.source_id))']]);

create or replace function public.save_listing(p_id uuid, p_listing jsonb, p_media jsonb default '[]'::jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  row_in public.listings := jsonb_populate_record(null::public.listings, p_listing);
  known public.listings;
  shop uuid;
  saved uuid;
begin
  perform private.require_market_member();
  if p_id is not null then
    select * into known from public.listings where id = p_id and seller_id = me for update;
    if known.id is null then
      raise exception 'content_gone' using errcode = 'P0001';
    end if;
    shop := known.page_id;
  elsif row_in.page_id is not null then
    select id into shop from public.pages where id = row_in.page_id and owner_id = me and is_shop and removed_at is null;
    if shop is null then
      raise exception 'page_gone' using errcode = 'P0001';
    elsif not private.shop_open(me) then
      raise exception 'shop_expired' using errcode = 'P0001';
    end if;
  end if;
  -- Une petite annonce n'a ni stock ni prix de gros ; un produit repris dépend du stock du fournisseur.
  row_in.min_quantity := case when shop is null then 1 else coalesce(row_in.min_quantity, 1) end;
  row_in.tiers := case when shop is null then '[]' else coalesce(row_in.tiers, '[]') end;
  row_in.stock := case when shop is not null and known.source_id is null then row_in.stock end;
  row_in.resale := shop is not null and known.source_id is null and coalesce(row_in.resale, false);
  if known.source_id is not null and row_in.min_quantity < (select min_quantity from public.listings where id = known.source_id) then
    raise exception 'below_supplier_minimum' using errcode = 'P0001';
  end if;
  if p_id is not null then
    update public.listings set title = btrim(row_in.title), description = btrim(coalesce(row_in.description, '')), price = row_in.price,
      currency = case when known.source_id is null then row_in.currency else known.currency end, category = row_in.category, condition = row_in.condition,
      country = row_in.country, city = btrim(row_in.city),
      stock = row_in.stock, min_quantity = row_in.min_quantity, tiers = row_in.tiers, resale = row_in.resale
    where id = p_id;
    return p_id;
  end if;
  if not private.takes_requests(me) then
    raise exception 'requests_off' using errcode = 'P0001';
  elsif jsonb_typeof(p_media) is distinct from 'array' or jsonb_array_length(p_media) not between 1 and 4 or exists (
    select 1 from jsonb_array_elements(p_media) item where not exists (
      select 1 from storage.objects o where o.bucket_id = 'post-media' and o.name = item ->> 'path'
        and (storage.foldername(o.name))[1] = me::text)
      or exists (select 1 from public.listing_media m where m.path = item ->> 'path')
  ) or (select count(distinct item ->> 'path') from jsonb_array_elements(p_media) item) <> jsonb_array_length(p_media) then
    raise exception 'invalid_media' using errcode = 'P0001';
  end if;
  if shop is null then
    perform private.enforce_rate_limit('listing', 20, interval '1 day');
  else
    perform private.enforce_rate_limit('product', 100, interval '1 day');
  end if;
  insert into public.listings (seller_id, title, description, price, currency, category, condition, country, city, page_id, stock, min_quantity, tiers, resale)
  values (me, btrim(row_in.title), btrim(coalesce(row_in.description, '')), row_in.price, row_in.currency, row_in.category,
    row_in.condition, row_in.country, btrim(row_in.city), shop, row_in.stock, row_in.min_quantity, row_in.tiers, row_in.resale)
  returning id into saved;
  insert into public.listing_media (listing_id, position, path, width, height)
  select saved, n - 1, item ->> 'path', (item ->> 'width')::integer, (item ->> 'height')::integer
  from jsonb_array_elements(p_media) with ordinality x (item, n);
  return saved;
end $$;

-- Reprendre le produit d'un fournisseur dans sa boutique, à son propre prix.
create function public.resell_listing(p_source uuid, p_price bigint) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  s public.listings;
  shop uuid;
  saved uuid;
begin
  perform private.require_market_member();
  select id into shop from public.pages where owner_id = me and is_shop and removed_at is null;
  if shop is null or not private.shop_open(me) then
    raise exception 'shop_expired' using errcode = 'P0001';
  end if;
  select * into s from public.listings where id = p_source and resale and sold_at is null and removed_at is null and seller_id <> me
    and not private.is_blocked(seller_id) and not private.is_suspended(seller_id) and private.listing_open(page_id, seller_id, source_id);
  if s.id is null then
    raise exception 'content_gone' using errcode = 'P0001';
  elsif exists (select 1 from public.listings where page_id = shop and source_id = s.id) then
    raise exception 'already_resold' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('product', 100, interval '1 day');
  insert into public.listings (seller_id, title, description, price, currency, category, condition, country, city, page_id, min_quantity, source_id)
  values (me, s.title, s.description, p_price, s.currency, s.category, s.condition, s.country, s.city, shop, s.min_quantity, s.id)
  returning id into saved;
  insert into public.listing_media (listing_id, position, path, width, height)
  select saved, position, path, width, height from public.listing_media where listing_id = s.id;
  return saved;
end $$;

drop function public.market_listings(text, text, text, uuid, timestamptz, uuid);
create function public.market_listings(p_query text default '', p_category text default null, p_country text default null, p_seller uuid default null,
  p_before timestamptz default null, p_before_id uuid default null, p_page uuid default null, p_kind text default null) returns setof public.listings
language sql stable set search_path = ''
as $$
  select l.* from public.listings l
  where (p_seller is null or l.seller_id = p_seller)
    and (p_page is null or l.page_id = p_page)
    and (l.sold_at is null or p_seller = (select auth.uid()))
    and (l.removed_at is null or p_seller = (select auth.uid()))
    and (p_seller = (select auth.uid()) or private.listing_open(l.page_id, l.seller_id, l.source_id))
    and (p_category is null or l.category = p_category)
    and (p_country is null or l.country = p_country)
    and (p_kind is null or (p_kind = 'gros' and (l.min_quantity > 1 or l.tiers <> '[]')) or (p_kind = 'revente' and l.resale))
    and not exists (select 1 from regexp_split_to_table(private.normalize(btrim(left(p_query, 80))), '\s+') word
      where strpos(l.search_text, word) = 0)
    and (p_before is null or (l.created_at, l.id) < (p_before, p_before_id))
  order by l.created_at desc, l.id desc limit 20
$$;

create function public.market_shops(p_query text default '', p_country text default null) returns setof public.pages
language sql stable set search_path = ''
as $$
  select p.* from public.pages p
  where p.is_shop and p.removed_at is null and private.shop_open(p.owner_id)
    and (p_country is null or p.country = p_country)
    and not exists (select 1 from regexp_split_to_table(private.normalize(btrim(left(p_query, 80))), '\s+') word
      where strpos(p.search_text || ' ' || private.normalize(p.city), word) = 0)
  order by p.followers_count desc, p.created_at desc, p.id limit 50
$$;

-- Modération : retirer une boutique retire ses produits, la rétablir rend les mêmes.
select private.patch_function('public.moderate(text, uuid, text, text, integer)', array[
  ['      update public.pages set removed_at = null where id = p_id;', '      update public.listings set removed_at = null where page_id = p_id and removed_at = (select g.removed_at from public.pages g where g.id = p_id);
      update public.pages set removed_at = null where id = p_id;'],
  ['where page_id = p_id and removed_at is null;', 'where page_id = p_id and removed_at is null;
      update public.listings set removed_at = (select g.removed_at from public.pages g where g.id = p_id) where page_id = p_id and removed_at is null;']]);
select private.patch_function('public.moderation_overview()', array[[
  'private.about(g.bio, g.skills, g.services, g.links)', 'private.shop_text(g)']]);

-- 4. Panier et commandes ----------------------------------------------------------
create table public.cart_items (
  user_id uuid not null references public.profiles (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  quantity integer not null check (quantity between 1 and 100000),
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);
create index cart_items_listing_idx on public.cart_items (listing_id);
alter table public.cart_items enable row level security;
revoke all on public.cart_items from anon, authenticated;
grant select on public.cart_items to authenticated;
create policy "voir son panier" on public.cart_items for select to authenticated using (user_id = (select auth.uid()));

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity (start with 1001),
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  page_id uuid references public.pages (id) on delete set null,
  shop_name text not null,
  currency text not null,
  total bigint not null check (total >= 0),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'shipped', 'delivered', 'refused', 'cancelled')),
  -- Effacés 90 jours après la fin de la commande.
  recipient text not null check (char_length(recipient) <= 80),
  phone text not null check (char_length(phone) <= 20),
  address text not null check (char_length(address) <= 300),
  note text not null default '' check (char_length(note) <= 500),
  answer text not null default '' check (char_length(answer) <= 300),
  parent_id uuid references public.orders (id) on delete set null, -- commande d'un client, transmise au fournisseur
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz,
  check (buyer_id <> seller_id)
);
create index orders_buyer_idx on public.orders (buyer_id, created_at desc);
create index orders_seller_idx on public.orders (seller_id, created_at desc);
create index orders_page_idx on public.orders (page_id);
create index orders_parent_idx on public.orders (parent_id);
create table public.order_items (
  order_id uuid not null references public.orders (id) on delete cascade,
  position smallint not null,
  listing_id uuid references public.listings (id) on delete set null,
  source_id uuid references public.listings (id) on delete set null,
  title text not null,
  quantity integer not null check (quantity > 0),
  unit_price bigint not null check (unit_price >= 0),
  primary key (order_id, position)
);
create index order_items_listing_idx on public.order_items (listing_id);
create index order_items_source_idx on public.order_items (source_id);
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
revoke all on public.orders, public.order_items from anon, authenticated;
grant select on public.orders, public.order_items to authenticated;
create policy "voir ses commandes" on public.orders for select to authenticated using ((select auth.uid()) in (buyer_id, seller_id));
create policy "voir le détail de ses commandes" on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

create function private.unit_price(l public.listings, p_quantity integer) returns bigint
language sql immutable set search_path = ''
as $$ select coalesce((select min((t ->> 'price')::bigint) from jsonb_array_elements(l.tiers) t where (t ->> 'quantity')::integer <= p_quantity), l.price) $$;

-- Une notification par commande : la précédente du même membre est remplacée.
create function private.notify_order(recipient uuid, kind text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if private.is_blocked(recipient) then
    return;
  end if;
  delete from public.notifications where user_id = recipient and actor_id = auth.uid() and type = kind;
  perform private.notify(recipient, auth.uid(), kind);
end $$;

-- Quantité zéro : retirer du panier.
create function public.set_cart(p_listing uuid, p_quantity integer) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_market_member();
  if p_quantity = 0 then
    delete from public.cart_items where user_id = auth.uid() and listing_id = p_listing;
    return;
  end if;
  perform private.enforce_rate_limit('cart', 300, interval '1 hour');
  if not exists (select 1 from public.listings where id = p_listing and page_id is not null and seller_id <> auth.uid() and sold_at is null and removed_at is null
    and not private.is_blocked(seller_id) and not private.is_suspended(seller_id) and private.listing_open(page_id, seller_id, source_id)) then
    raise exception 'content_gone' using errcode = 'P0001';
  elsif (select count(*) from public.cart_items where user_id = auth.uid()) >= 50 then
    raise exception 'cart_full' using errcode = 'P0001';
  end if;
  insert into public.cart_items (user_id, listing_id, quantity) values (auth.uid(), p_listing, p_quantity)
  on conflict (user_id, listing_id) do update set quantity = excluded.quantity;
end $$;

-- « p_items » : [{listing, quantity}]. Tout vient d'une seule boutique, dans une seule monnaie.
create function private.create_order(p_items jsonb, p_recipient text, p_phone text, p_address text, p_note text, p_total bigint, p_parent uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  l public.listings;
  shop public.pages;
  item record;
  saved uuid;
  sum_ bigint := 0;
  place smallint := 0;
  stock_left integer;
  money text;
begin
  if btrim(coalesce(p_recipient, '')) = '' or btrim(coalesce(p_phone, '')) = '' or btrim(coalesce(p_address, '')) = '' then
    raise exception 'delivery_missing' using errcode = 'P0001';
  end if;
  for item in select (e ->> 'listing')::uuid as id, (e ->> 'quantity')::integer as quantity from jsonb_array_elements(p_items) e order by 1 loop
    select * into l from public.listings where id = item.id and page_id is not null and seller_id <> me and sold_at is null and removed_at is null
      and not private.is_blocked(seller_id) and not private.is_suspended(seller_id) and private.listing_open(page_id, seller_id, source_id) for share;
    if l.id is null then
      raise exception 'product_gone' using errcode = 'P0001';
    end if;
    if saved is null then
      select * into shop from public.pages where id = l.page_id;
      money := l.currency;
      insert into public.orders (buyer_id, seller_id, page_id, shop_name, currency, total, recipient, phone, address, note, parent_id)
      values (me, l.seller_id, l.page_id, shop.name, money, 0, btrim(p_recipient), btrim(p_phone), btrim(p_address), btrim(coalesce(p_note, '')), p_parent)
      returning id into saved;
    elsif l.page_id <> shop.id or l.currency <> money then
      raise exception 'invalid_action' using errcode = 'P0001';
    end if;
    select stock into stock_left from public.listings where id = coalesce(l.source_id, l.id);
    if item.quantity < greatest(l.min_quantity, (select min_quantity from public.listings where id = l.source_id)) then
      raise exception 'below_minimum' using errcode = 'P0001';
    elsif stock_left < item.quantity then
      raise exception 'out_of_stock' using errcode = 'P0001';
    end if;
    insert into public.order_items (order_id, position, listing_id, source_id, title, quantity, unit_price)
    values (saved, place, l.id, l.source_id, l.title, item.quantity, private.unit_price(l, item.quantity));
    sum_ := sum_ + item.quantity * private.unit_price(l, item.quantity);
    place := place + 1;
  end loop;
  if saved is null then
    raise exception 'content_gone' using errcode = 'P0001';
  elsif p_total is not null and p_total <> sum_ then
    raise exception 'price_changed' using errcode = 'P0001';
  end if;
  update public.orders set total = sum_ where id = saved;
  insert into public.market_contacts (buyer_id, seller_id, listing_id, title)
  select me, shop.owner_id, i.listing_id, i.title from public.order_items i where i.order_id = saved and i.position = 0
  on conflict (buyer_id, seller_id) do update set listing_id = excluded.listing_id, title = excluded.title;
  perform private.notify_order(shop.owner_id, 'order_new');
  return saved;
end $$;

-- « p_total » est le montant que l'acheteur a vu : un prix changé entre-temps arrête la commande.
create function public.place_order(p_listings uuid[], p_recipient text, p_phone text, p_address text, p_note text, p_total bigint) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  items jsonb;
  saved uuid;
begin
  perform private.require_market_member();
  perform private.enforce_rate_limit('order', 30, interval '1 day');
  -- Le verrou évite deux commandes sur un double appui.
  with mine as (select listing_id, quantity from public.cart_items where user_id = auth.uid() and listing_id = any (p_listings) for update)
  select jsonb_agg(jsonb_build_object('listing', listing_id, 'quantity', quantity)) into items from mine;
  if items is null or jsonb_array_length(items) <> (select count(distinct x) from unnest(p_listings) x) or p_total is null then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
  saved := private.create_order(items, p_recipient, p_phone, p_address, p_note, p_total, null);
  delete from public.cart_items where user_id = auth.uid() and listing_id = any (p_listings);
  return saved;
end $$;

-- Le revendeur commande chez ses fournisseurs, avec l'adresse de son client. Renvoie le nombre de commandes envoyées.
create function public.forward_order(p_id uuid) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  o public.orders;
  group_ record;
  sent integer := 0;
begin
  perform private.require_market_member();
  select * into o from public.orders where id = p_id and seller_id = auth.uid() and status = 'accepted' for update;
  if o.id is null then
    raise exception 'content_gone' using errcode = 'P0001';
  elsif exists (select 1 from public.orders where parent_id = o.id and status not in ('refused', 'cancelled')) then
    raise exception 'already_forwarded' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('order', 30, interval '1 day');
  for group_ in
    select s.page_id, s.currency, jsonb_agg(jsonb_build_object('listing', s.id, 'quantity', i.quantity)) as items
    from public.order_items i join public.listings s on s.id = i.source_id where i.order_id = o.id group by s.page_id, s.currency
  loop
    perform private.create_order(group_.items, o.recipient, o.phone, o.address, 'À expédier directement à mon client. Commande n° ' || o.number, null, o.id);
    sent := sent + 1;
  end loop;
  if sent = 0 then
    raise exception 'product_gone' using errcode = 'P0001';
  end if;
  return sent;
end $$;

create function public.update_order(p_id uuid, p_status text, p_answer text default '') returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  o public.orders;
  item record;
begin
  if private.is_suspended(me) then
    raise exception 'suspended' using errcode = 'P0001';
  end if;
  select * into o from public.orders where id = p_id and me in (buyer_id, seller_id) for update;
  if o.id is null or p_status is null or not (
    (me = o.seller_id and ((o.status = 'pending' and p_status in ('accepted', 'refused')) or (o.status = 'accepted' and p_status in ('shipped', 'cancelled'))))
    or (me = o.buyer_id and ((o.status = 'pending' and p_status = 'cancelled') or (o.status in ('accepted', 'shipped') and p_status = 'delivered')))
  ) then
    raise exception 'order_changed' using errcode = 'P0001';
  end if;
  -- Le stock baisse quand le vendeur accepte, et revient s'il annule ensuite.
  if p_status = 'accepted' or (o.status = 'accepted' and p_status = 'cancelled') then
    for item in select listing_id, quantity from public.order_items where order_id = o.id and listing_id is not null order by listing_id loop
      if p_status = 'accepted' and exists (select 1 from public.listings where id = item.listing_id and stock < item.quantity) then
        raise exception 'out_of_stock' using errcode = 'P0001';
      end if;
      update public.listings set stock = least(1000000, stock + case p_status when 'accepted' then -item.quantity else item.quantity end)
      where id = item.listing_id and stock is not null;
    end loop;
  end if;
  update public.orders set status = p_status, updated_at = now(), answer = case when me = seller_id and btrim(coalesce(p_answer, '')) <> '' then btrim(p_answer) else answer end,
    closed_at = case when p_status in ('refused', 'cancelled', 'delivered') then now() end
  where id = o.id;
  perform private.notify_order(case when me = o.seller_id then o.buyer_id else o.seller_id end,
    case when me = o.seller_id then 'order_update' when p_status = 'cancelled' then 'order_cancelled' else 'order_received' end);
end $$;

create function public.my_orders(p_selling boolean, p_before bigint default null) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'number', o.number, 'status', o.status, 'created_at', o.created_at, 'updated_at', o.updated_at,
      'page_id', o.page_id, 'shop_name', o.shop_name, 'currency', o.currency, 'total', o.total,
      'recipient', o.recipient, 'phone', o.phone, 'address', o.address, 'note', o.note, 'answer', o.answer,
      'person', private.person(case when p_selling then o.buyer_id else o.seller_id end),
      'forwarded', p_selling and exists (select 1 from public.orders c where c.parent_id = o.id and c.status not in ('refused', 'cancelled')),
      'items', (select jsonb_agg(jsonb_build_object('listing_id', i.listing_id, 'title', i.title, 'quantity', i.quantity, 'unit_price', i.unit_price,
          'photo', (select m.path from public.listing_media m where m.listing_id = i.listing_id and m.position = 0),
          'supplier_price', case when p_selling and s.id is not null then private.unit_price(s, i.quantity) end) order by i.position)
        from public.order_items i left join public.listings s on s.id = i.source_id where i.order_id = o.id)
    ) order by o.number desc), '[]'::jsonb)
  from (select * from public.orders
    where case when p_selling then seller_id else buyer_id end = auth.uid() and (p_before is null or number < p_before)
    order by number desc limit 20) o
$$;

-- Une commande acceptée ouvre l'avis, comme une réponse du vendeur.
create or replace function private.seller_answered(k public.market_contacts) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.conversations c join public.messages m on m.conversation_id = c.id
    where c.user_a = least(k.buyer_id, k.seller_id) and c.user_b = greatest(k.buyer_id, k.seller_id)
      and m.author_id = k.seller_id and m.created_at > k.created_at)
  or exists (select 1 from public.orders o where o.buyer_id = k.buyer_id and o.seller_id = k.seller_id and o.status in ('accepted', 'shipped', 'delivered'))
$$;

-- 5. Chaque heure -------------------------------------------------------------------
create function public.shop_maintenance() returns void
language plpgsql security definer set search_path = ''
as $$
declare
  member uuid;
begin
  -- « reminded_at » suit la dernière période : rappel une semaine avant, puis avis de fin.
  for member in
    update public.shop_subscriptions s set reminded_at = now()
    where s.status = 'active' and s.ends_at <= now() + interval '7 days' and (s.reminded_at is null or (s.reminded_at < s.ends_at and s.ends_at <= now()))
      and not exists (select 1 from public.shop_subscriptions o where o.user_id = s.user_id and o.status = 'active' and o.ends_at > s.ends_at)
    returning s.user_id
  loop
    perform private.notify_system(member, case when private.shop_open(member) then 'shop_ending' else 'shop_ended' end);
  end loop;
  update public.orders set recipient = '', phone = '', address = '', note = ''
  where closed_at < now() - interval '90 days' and (recipient <> '' or phone <> '' or address <> '' or note <> '');
end $$;
do $do$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('boutiques-entretien', '37 * * * *', 'select public.shop_maintenance()');
  end if;
end $do$;

-- 6. Droits ---------------------------------------------------------------------------
revoke all on function private.decide_shop_payment(uuid, boolean, text), private.alert_shop(), private.valid_tiers(jsonb, bigint, integer),
  private.unit_price(public.listings, integer), private.notify_order(uuid, text),
  private.create_order(jsonb, text, text, text, text, bigint, uuid) from public;
grant execute on function private.valid_tiers(jsonb, bigint, integer) to service_role;
revoke all on function public.shop_maintenance() from public, anon, authenticated;
grant execute on function public.shop_maintenance() to service_role;
revoke all on function public.is_shop_open(uuid), public.shop_prices(), public.open_shop(uuid, jsonb), public.request_shop_plan(text),
  public.save_payment_settings(boolean, text, text, text, jsonb, text, text, text, integer, integer, integer), public.resell_listing(uuid, bigint),
  public.market_listings(text, text, text, uuid, timestamptz, uuid, uuid, text), public.market_shops(text, text), public.set_cart(uuid, integer),
  public.place_order(uuid[], text, text, text, text, bigint), public.forward_order(uuid), public.update_order(uuid, text, text), public.my_orders(boolean, bigint) from public, anon;
grant execute on function public.is_shop_open(uuid), public.shop_prices(), public.open_shop(uuid, jsonb), public.request_shop_plan(text),
  public.save_payment_settings(boolean, text, text, text, jsonb, text, text, text, integer, integer, integer), public.resell_listing(uuid, bigint),
  public.market_listings(text, text, text, uuid, timestamptz, uuid, uuid, text), public.market_shops(text, text), public.set_cart(uuid, integer),
  public.place_order(uuid[], text, text, text, text, bigint), public.forward_order(uuid), public.update_order(uuid, text, text), public.my_orders(boolean, bigint) to authenticated;
