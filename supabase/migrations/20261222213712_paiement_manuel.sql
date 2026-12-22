-- =============================================================================
-- VELORA : paiement manuel des publicités (Orange Money, Moov Money).
--  · Désactivé par défaut : sans réglage, une publicité reste gratuite.
--  · L'argent ne passe jamais par VELORA. Le membre paie depuis son téléphone,
--    indique le numéro de la transaction, et l'administrateur vérifie sur le sien.
--  · Le prix est figé au moment de la demande ; on ne paie qu'après acceptation.
-- =============================================================================

create table private.ad_payment_settings (
  id boolean primary key default true check (id), -- une seule ligne
  enabled boolean not null default false,
  holder text not null default '' check (char_length(holder) <= 80),
  orange_number text check (orange_number ~ '^[0-9]{8}$'),
  moov_number text check (moov_number ~ '^[0-9]{8}$'),
  check (not enabled or (holder <> '' and coalesce(orange_number, moov_number) is not null))
);
insert into private.ad_payment_settings default values;
create table private.ad_prices (
  days smallint primary key check (days in (1, 3, 7, 14, 30)),
  amount integer not null check (amount between 100 and 1000000) -- FCFA
);
alter table private.ad_payment_settings enable row level security;
alter table private.ad_prices enable row level security;

alter table public.sponsorships add column amount integer check (amount > 0); -- vide = gratuite
alter table public.sponsorships drop constraint sponsorships_status_check;
alter table public.sponsorships add constraint sponsorships_status_check
  check (status in ('pending', 'awaiting_payment', 'active', 'refused', 'stopped'));

-- Trace comptable : elle reste, sans le nom du membre, si le compte ou la publicité est supprimé.
create table public.ad_payments (
  id uuid primary key default gen_random_uuid(),
  sponsorship_id uuid references public.sponsorships (id) on delete set null,
  user_id uuid references public.profiles (id) on delete set null,
  amount integer not null check (amount > 0),
  operator text not null check (operator in ('orange', 'moov')),
  reference text not null check (reference ~ '^[A-Z0-9.-]{6,40}$'),
  status text not null default 'submitted' check (status in ('submitted', 'confirmed', 'rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
-- Un même numéro de transaction ne paie pas deux publicités.
create unique index ad_payments_reference_idx on public.ad_payments (operator, reference) where status <> 'rejected';
create unique index ad_payments_open_idx on public.ad_payments (sponsorship_id) where status = 'submitted';
create index ad_payments_sponsorship_idx on public.ad_payments (sponsorship_id);
create index ad_payments_user_idx on public.ad_payments (user_id);
alter table public.ad_payments enable row level security;
create policy "voir ses paiements" on public.ad_payments for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.ad_payments from anon, authenticated;
grant select on public.ad_payments to authenticated;

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  (actor_id is not null and type in ('follow', 'follow_request', 'follow_accepted', 'reaction', 'comment', 'reply'))
  or (actor_id is null and type in ('verified', 'verification_refused', 'unverified', 'sponsor_active', 'sponsor_refused',
    'sponsor_stopped', 'sponsor_to_pay', 'payment_missing'))
);

-- -----------------------------------------------------------------------------
-- Côté membre
-- -----------------------------------------------------------------------------
-- {"1": 500, "3": 1200, ...} ou null quand les publicités sont gratuites.
create function public.ad_prices() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_object_agg(p.days, p.amount) from private.ad_prices p
  where (select s.enabled from private.ad_payment_settings s)
$$;

create or replace function public.request_sponsorship(p_post uuid, p_country text, p_days integer) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  price integer;
begin
  if private.is_suspended(me) then
    raise exception 'suspended' using errcode = 'P0001';
  elsif not exists (select 1 from public.posts where id = p_post and author_id = me) or not private.can_sponsor(p_post) then
    raise exception 'not_sponsorable' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  if exists (
    select 1 from public.sponsorships s
    where s.post_id = p_post and (s.status in ('pending', 'awaiting_payment') or (s.status = 'active' and s.ends_at > now()))
  ) then
    raise exception 'already_requested' using errcode = 'P0001';
  end if;
  if (select enabled from private.ad_payment_settings) then
    select amount into price from private.ad_prices where days = p_days;
    if price is null then
      raise exception 'invalid_action' using errcode = 'P0001';
    end if;
  end if;
  perform private.enforce_rate_limit('sponsorship', 5, interval '1 day');
  insert into public.sponsorships (post_id, user_id, country, days, amount) values (p_post, me, p_country, p_days, price);
end $$;

create or replace function public.cancel_sponsorship(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  s public.sponsorships;
begin
  select * into s from public.sponsorships where id = p_id and user_id = auth.uid() for update;
  if s.id is null or not (s.status in ('pending', 'awaiting_payment') or (s.status = 'active' and s.ends_at > now())) then
    raise exception 'content_gone' using errcode = 'P0001';
  elsif exists (select 1 from public.ad_payments where sponsorship_id = p_id and status = 'submitted') then
    raise exception 'payment_in_review' using errcode = 'P0001';
  end if;
  update public.sponsorships set status = 'stopped', ends_at = least(ends_at, now()) where id = p_id;
end $$;

-- Où payer : visible seulement par l'annonceur dont la demande est acceptée.
create function public.payment_details(p_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('holder', c.holder, 'orange', c.orange_number, 'moov', c.moov_number)
  from public.sponsorships s cross join private.ad_payment_settings c
  where s.id = p_id and s.user_id = (select auth.uid()) and s.status = 'awaiting_payment'
$$;

create function public.submit_ad_payment(p_id uuid, p_operator text, p_reference text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  s public.sponsorships;
begin
  select * into s from public.sponsorships where id = p_id and user_id = auth.uid() for update;
  if s.id is null or s.status <> 'awaiting_payment' then
    raise exception 'content_gone' using errcode = 'P0001';
  elsif exists (select 1 from public.ad_payments where sponsorship_id = p_id and status = 'submitted') then
    raise exception 'payment_in_review' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('ad_payment', 10, interval '1 day');
  begin
    insert into public.ad_payments (sponsorship_id, user_id, amount, operator, reference)
    values (s.id, s.user_id, s.amount, p_operator, upper(btrim(p_reference)));
  exception when unique_violation then
    raise exception 'reference_used' using errcode = 'P0001';
  end;
end $$;

-- -----------------------------------------------------------------------------
-- Côté administrateur
-- -----------------------------------------------------------------------------
create function public.admin_payment_settings() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_moderator' using errcode = '42501';
  end if;
  return (select jsonb_build_object('enabled', c.enabled, 'holder', c.holder, 'orange', c.orange_number, 'moov', c.moov_number,
      'prices', (select coalesce(jsonb_object_agg(p.days, p.amount), '{}'::jsonb) from private.ad_prices p),
      'payments', (select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'amount', y.amount, 'operator', y.operator,
          'reference', y.reference, 'status', y.status, 'created_at', y.created_at, 'username', y.username) order by y.created_at desc), '[]'::jsonb)
        from (select a.*, u.username from public.ad_payments a left join public.profiles u on u.id = a.user_id
          order by a.created_at desc limit 100) y))
    from private.ad_payment_settings c);
end $$;

create function public.save_payment_settings(p_enabled boolean, p_holder text, p_orange text, p_moov text, p_prices jsonb) returns void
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
  set enabled = p_enabled, holder = btrim(p_holder), orange_number = nullif(p_orange, ''), moov_number = nullif(p_moov, '')
  where id;
end $$;

create or replace function public.decide_sponsorship(p_id uuid, p_action text, p_note text default '') returns void
language plpgsql security definer set search_path = ''
as $$
declare
  s public.sponsorships;
  to_pay boolean;
  note_text text := coalesce(btrim(p_note), '');
begin
  if not private.is_admin() then
    raise exception 'not_moderator' using errcode = '42501';
  end if;
  select * into s from public.sponsorships where id = p_id for update;
  if s.id is null
    or (p_action = 'approve' and s.status <> 'pending')
    or (p_action = 'refuse' and s.status not in ('pending', 'awaiting_payment'))
    or (p_action = 'stop' and (s.status <> 'active' or s.ends_at <= now())) then
    raise exception 'content_gone' using errcode = 'P0001';
  elsif p_action is null or p_action not in ('approve', 'refuse', 'stop') then
    raise exception 'invalid_action' using errcode = 'P0001';
  elsif p_action = 'approve' and not private.can_sponsor(s.post_id) then
    raise exception 'not_sponsorable' using errcode = 'P0001';
  end if;
  to_pay := p_action = 'approve' and s.amount is not null;
  if p_action = 'refuse' then
    update public.ad_payments set status = 'rejected', decided_at = now() where sponsorship_id = p_id and status = 'submitted';
  end if;
  update public.sponsorships set
    status = case when to_pay then 'awaiting_payment' when p_action = 'approve' then 'active' when p_action = 'refuse' then 'refused' else 'stopped' end,
    note = note_text,
    starts_at = case when p_action = 'approve' and not to_pay then now() else starts_at end,
    ends_at = case when p_action = 'approve' and not to_pay then now() + make_interval(days => s.days) when p_action = 'stop' then now() else ends_at end
  where id = p_id;
  perform private.notify_system(s.user_id,
    case when to_pay then 'sponsor_to_pay' when p_action = 'approve' then 'sponsor_active' when p_action = 'refuse' then 'sponsor_refused' else 'sponsor_stopped' end,
    s.post_id);
  insert into private.moderation_log (moderator_id, member_id, kind, target_id, action, excerpt)
  values (auth.uid(), s.user_id, 'post', s.post_id,
    case when to_pay then 'accept_sponsor' when p_action = 'approve' then 'sponsor' when p_action = 'refuse' then 'refuse_sponsor' else 'stop_sponsor' end, note_text);
end $$;

-- L'administrateur a regardé son téléphone : l'argent est arrivé, ou non.
create function public.decide_ad_payment(p_payment uuid, p_received boolean, p_note text default '') returns void
language plpgsql security definer set search_path = ''
as $$
declare
  pay public.ad_payments;
  s public.sponsorships;
begin
  if not private.is_admin() then
    raise exception 'not_moderator' using errcode = '42501';
  end if;
  -- Toujours la publicité d'abord : même ordre de verrouillage partout.
  select sp.* into s from public.sponsorships sp join public.ad_payments a on a.sponsorship_id = sp.id where a.id = p_payment for update of sp;
  select * into pay from public.ad_payments where id = p_payment for update;
  if pay.id is null or pay.status <> 'submitted' or s.id is null or s.status <> 'awaiting_payment' or p_received is null then
    raise exception 'content_gone' using errcode = 'P0001';
  elsif p_received and not private.can_sponsor(s.post_id) then
    raise exception 'not_sponsorable' using errcode = 'P0001';
  end if;
  update public.ad_payments set status = case when p_received then 'confirmed' else 'rejected' end, decided_at = now() where id = pay.id;
  update public.sponsorships set note = coalesce(btrim(p_note), ''),
    status = case when p_received then 'active' else status end,
    starts_at = case when p_received then now() end,
    ends_at = case when p_received then now() + make_interval(days => s.days) end
  where id = s.id;
  perform private.notify_system(s.user_id, case when p_received then 'sponsor_active' else 'payment_missing' end, s.post_id);
  insert into private.moderation_log (moderator_id, member_id, kind, target_id, action, excerpt)
  values (auth.uid(), s.user_id, 'post', s.post_id, case when p_received then 'payment_received' else 'payment_missing' end,
    pay.operator || ' ' || pay.reference || ' : ' || pay.amount || ' FCFA');
end $$;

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
    + (select count(*) from public.ad_payments where status = 'submitted' and sponsorship_id is not null)
  )::integer else 0 end
$$;

create or replace function public.admin_requests() returns jsonb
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
        'id', s.id, 'post_id', s.post_id, 'status', s.status, 'country', s.country, 'days', s.days, 'amount', s.amount,
        'created_at', s.created_at, 'ends_at', s.ends_at, 'reach', s.reach, 'person', private.person(s.user_id),
        'body', p.body, 'allowed', private.can_sponsor(p.id),
        'payment', case when s.payment_id is not null then jsonb_build_object('id', s.payment_id, 'operator', s.operator, 'reference', s.reference, 'created_at', s.paid_on) end,
        'media', coalesce((select jsonb_agg(jsonb_build_object('path', m.path, 'width', m.width, 'height', m.height, 'alt', m.alt) order by m.position)
          from public.post_media m where m.post_id = p.id), '[]'::jsonb)
      ) order by s.rank, s.created_at), '[]'::jsonb)
      from (
        select a.*, y.id as payment_id, y.operator, y.reference, y.created_at as paid_on,
          case when y.id is not null then 0 when a.status = 'pending' then 1 when a.status = 'awaiting_payment' then 2 else 3 end as rank
        from public.sponsorships a
        left join public.ad_payments y on y.sponsorship_id = a.id and y.status = 'submitted'
        where a.status in ('pending', 'awaiting_payment') or (a.status = 'active' and a.ends_at > now())
        order by rank, a.created_at limit 100) s
      join public.posts p on p.id = s.post_id)
  );
end $$;

revoke execute on function public.ad_prices(), public.payment_details(uuid), public.submit_ad_payment(uuid, text, text),
  public.admin_payment_settings(), public.save_payment_settings(boolean, text, text, text, jsonb),
  public.decide_ad_payment(uuid, boolean, text) from public, anon;
grant execute on function public.ad_prices(), public.payment_details(uuid), public.submit_ad_payment(uuid, text, text),
  public.admin_payment_settings(), public.save_payment_settings(boolean, text, text, text, jsonb),
  public.decide_ad_payment(uuid, boolean, text) to authenticated;
