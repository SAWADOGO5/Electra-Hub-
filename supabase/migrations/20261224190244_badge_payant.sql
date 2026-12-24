-- =============================================================================
-- VELORA : le badge de vérification est payant, pour un an.
--  · Le prix est réglé par l'administrateur. Sans prix, les demandes sont fermées.
--  · Payer ne suffit pas : l'administrateur examine les preuves et l'argent en
--    même temps. S'il refuse, le paiement passe « à rembourser ».
--  · Le badge s'arrête à la fin de la période ; un rappel part 15 jours avant.
--  · Un changement de nom retire le badge : la nouvelle demande est gratuite
--    tant que la période déjà payée n'est pas finie.
-- =============================================================================

-- 1. Données ------------------------------------------------------------------
alter table private.ad_payment_settings add column badge_price integer check (badge_price between 100 and 1000000);
alter table private.ad_payment_settings add constraint badge_payable
  check (badge_price is null or (holder <> '' and coalesce(orange_number, moov_number, wave_number) is not null));

alter table public.verification_requests
  add column amount integer check (amount > 0),
  add column ends_at timestamptz,
  add column reminded_at timestamptz;
alter table public.verification_requests drop constraint verification_requests_status_check;
alter table public.verification_requests add constraint verification_requests_status_check
  check (status in ('pending', 'awaiting_payment', 'approved', 'refused'));
drop index public.verification_pending_idx;
create unique index verification_pending_idx on public.verification_requests (user_id) where status in ('pending', 'awaiting_payment');
grant select (amount, ends_at) on public.verification_requests to authenticated;

alter table public.ad_payments
  add column verification_id uuid references public.verification_requests (id) on delete set null,
  add constraint ad_payments_one_target check (sponsorship_id is null or verification_id is null);
create index ad_payments_verification_idx on public.ad_payments (verification_id);
create unique index ad_payments_open_badge_idx on public.ad_payments (verification_id) where status = 'submitted';
grant select (verification_id) on public.ad_payments to authenticated;

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  (actor_id is not null and type in ('follow', 'follow_request', 'follow_accepted', 'reaction', 'comment', 'reply', 'share',
    'admin_ad', 'admin_payment', 'admin_badge', 'referral', 'review', 'review_reply'))
  or (actor_id is null and type in ('verified', 'verification_refused', 'unverified', 'badge_ending', 'badge_ended', 'sponsor_active', 'sponsor_refused',
    'sponsor_stopped', 'sponsor_to_pay', 'payment_missing'))
);

-- 2. Demander, payer, annuler ---------------------------------------------------
create function public.badge_price() returns integer
language sql stable security definer set search_path = ''
as $$ select badge_price from private.ad_payment_settings $$;

create or replace function public.request_verification(p_category text, p_evidence text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me public.profiles;
  price integer;
  paid_until timestamptz;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.username is null then
    raise exception 'profile_incomplete' using errcode = 'P0001';
  elsif private.is_suspended(me.id) then
    raise exception 'suspended' using errcode = 'P0001';
  end if;
  -- Même verrou que les publicités : une demande à la fois par membre.
  perform pg_advisory_xact_lock(hashtextextended(me.id::text, 1));
  select max(ends_at) into paid_until from public.verification_requests where user_id = me.id and status = 'approved';
  if me.is_verified and (paid_until is null or paid_until > now() + interval '30 days') then
    raise exception 'already_verified' using errcode = 'P0001';
  elsif exists (select 1 from public.verification_requests where user_id = me.id and status in ('pending', 'awaiting_payment')) then
    raise exception 'already_requested' using errcode = 'P0001';
  end if;
  -- Gratuit : l'administrateur lui-même, ou une période déjà payée après un changement de nom.
  if not private.is_admin() and (me.is_verified or paid_until is null or paid_until <= now()) then
    select badge_price into price from private.ad_payment_settings;
    if price is null then
      raise exception 'badge_closed' using errcode = 'P0001';
    end if;
  end if;
  perform private.enforce_rate_limit('verification', 5, interval '30 days');
  insert into public.verification_requests (user_id, category, evidence, amount, status)
  values (me.id, p_category, btrim(p_evidence), price, case when price is null then 'pending' else 'awaiting_payment' end);
end $$;

create function public.cancel_verification(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.verification_requests where id = p_id and user_id = auth.uid() and status in ('pending', 'awaiting_payment') for update;
  if not found then
    raise exception 'content_gone' using errcode = 'P0001';
  elsif exists (select 1 from public.ad_payments where verification_id = p_id and status = 'submitted') then
    raise exception 'payment_in_review' using errcode = 'P0001';
  end if;
  delete from public.verification_requests where id = p_id;
end $$;

create or replace function public.payment_details(p_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('holder', c.holder, 'orange', c.orange_number, 'moov', c.moov_number, 'wave', c.wave_number,
    'orange_code', c.orange_code, 'moov_code', c.moov_code)
  from private.ad_payment_settings c
  where exists (select 1 from public.sponsorships s where s.id = p_id and s.user_id = (select auth.uid()) and s.status = 'awaiting_payment')
    or exists (select 1 from public.verification_requests r where r.id = p_id and r.user_id = (select auth.uid()) and r.status = 'awaiting_payment')
$$;

-- « p_id » est une publicité ou une demande de badge.
create or replace function public.submit_ad_payment(p_id uuid, p_operator text, p_reference text, p_first_name text, p_last_name text, p_phone text, p_proof text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  s public.sponsorships;
  r public.verification_requests;
begin
  select * into s from public.sponsorships where id = p_id and user_id = me and status = 'awaiting_payment' for update;
  if s.id is null then
    select * into r from public.verification_requests where id = p_id and user_id = me and status = 'awaiting_payment' for update;
  end if;
  if s.id is null and r.id is null then
    raise exception 'content_gone' using errcode = 'P0001';
  elsif exists (select 1 from public.ad_payments where (sponsorship_id = s.id or verification_id = r.id) and status = 'submitted') then
    raise exception 'payment_in_review' using errcode = 'P0001';
  elsif coalesce(btrim(p_first_name), '') = '' or coalesce(btrim(p_last_name), '') = '' or p_phone is null
    or not exists (select 1 from storage.objects o where o.bucket_id = 'payment-proofs' and o.name = p_proof
      and (storage.foldername(o.name))[1] = me::text) then
    raise exception 'proof_missing' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('ad_payment', 10, interval '1 day');
  begin
    insert into public.ad_payments (sponsorship_id, verification_id, user_id, amount, operator, reference, payer_first_name, payer_last_name, payer_phone, proof_path)
    values (s.id, r.id, me, coalesce(s.amount, r.amount), p_operator, upper(btrim(p_reference)), btrim(p_first_name), btrim(p_last_name), p_phone, p_proof);
  exception when unique_violation then
    raise exception 'reference_used' using errcode = 'P0001';
  end;
end $$;

drop policy "velora envoyer sa preuve de paiement" on storage.objects;
create policy "velora envoyer sa preuve de paiement" on storage.objects for insert to authenticated with check (
  bucket_id = 'payment-proofs' and (storage.foldername(name))[1] = (select auth.uid())::text
  and (exists (select 1 from public.sponsorships s where s.user_id = (select auth.uid()) and s.status = 'awaiting_payment')
    or exists (select 1 from public.verification_requests r where r.user_id = (select auth.uid()) and r.status = 'awaiting_payment'))
);

-- 3. Décider --------------------------------------------------------------------
create or replace function public.decide_verification(p_id uuid, p_approve boolean, p_note text default '') returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r public.verification_requests;
  paid_until timestamptz;
begin
  if not private.is_admin() then
    raise exception 'not_moderator' using errcode = '42501';
  end if;
  select * into r from public.verification_requests where id = p_id for update;
  if r.id is null or p_approve is null or not (r.status = 'pending' or (r.status = 'awaiting_payment' and not p_approve)) then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
  if p_approve then
    -- Sans paiement : la fin de la période déjà payée est gardée. Vide pour l'administrateur.
    select max(ends_at) into paid_until from public.verification_requests where user_id = r.user_id and status = 'approved' and ends_at > now();
    update public.profiles set is_verified = true,
      account_type = (case r.category when 'person' then 'standard' else r.category end)::public.account_type
    where id = r.user_id;
  else
    update public.ad_payments set status = 'to_refund', decided_at = now() where verification_id = p_id and status = 'submitted';
  end if;
  update public.verification_requests
  set status = case when p_approve then 'approved' else 'refused' end, note = coalesce(btrim(p_note), ''), decided_at = now(), ends_at = paid_until
  where id = p_id;
  perform private.notify_system(r.user_id, case when p_approve then 'verified' else 'verification_refused' end);
  insert into private.moderation_log (moderator_id, member_id, kind, target_id, action, excerpt)
  values (auth.uid(), r.user_id, 'profile', r.user_id, case when p_approve then 'verify' else 'refuse_verification' end, coalesce(btrim(p_note), ''));
end $$;

create function private.decide_badge_payment(p_payment uuid, p_received boolean, p_note text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  pay public.ad_payments;
  r public.verification_requests;
  paid_until timestamptz;
begin
  -- La demande d'abord, puis le paiement : même ordre de verrouillage partout.
  select v.* into r from public.verification_requests v join public.ad_payments a on a.verification_id = v.id where a.id = p_payment for update of v;
  select * into pay from public.ad_payments where id = p_payment for update;
  if pay.id is null or pay.status <> 'submitted' or r.id is null or r.status <> 'awaiting_payment' or p_received is null then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
  update public.ad_payments set status = case when p_received then 'confirmed' else 'rejected' end, decided_at = now() where id = pay.id;
  if p_received then
    -- Un renouvellement s'ajoute au temps restant.
    select max(ends_at) into paid_until from public.verification_requests where user_id = r.user_id and status = 'approved';
    update public.verification_requests
    set status = 'approved', note = coalesce(btrim(p_note), ''), decided_at = now(), ends_at = greatest(paid_until, now()) + interval '1 year'
    where id = r.id;
    update public.profiles set is_verified = true,
      account_type = (case r.category when 'person' then 'standard' else r.category end)::public.account_type
    where id = r.user_id;
  else
    update public.verification_requests set note = coalesce(btrim(p_note), '') where id = r.id;
  end if;
  perform private.notify_system(r.user_id, case when p_received then 'verified' else 'payment_missing' end);
  insert into private.moderation_log (moderator_id, member_id, kind, target_id, action, excerpt)
  values (auth.uid(), r.user_id, 'profile', r.user_id, case when p_received then 'payment_received' else 'payment_missing' end,
    pay.operator || ' ' || pay.reference || ' : ' || pay.amount || ' FCFA');
end $$;
revoke all on function private.decide_badge_payment(uuid, boolean, text) from public, anon, authenticated;

select private.patch_function('public.decide_ad_payment(uuid,boolean,text)', array[[
  '  -- Toujours la publicité d''abord',
  '  if exists (select 1 from public.ad_payments where id = p_payment and verification_id is not null) then
    perform private.decide_badge_payment(p_payment, p_received, p_note);
    return;
  end if;
  -- Toujours la publicité d''abord']]);

select private.patch_function('public.mark_ad_refunded(uuid)', array[[
  '  from public.sponsorships s where s.id = pay.sponsorship_id and pay.user_id is not null;',
  '  from public.sponsorships s where s.id = pay.sponsorship_id and pay.user_id is not null
  union all
  select auth.uid(), pay.user_id, ''profile'', pay.user_id, ''refunded'', pay.operator || '' '' || pay.reference || '' : '' || pay.amount || '' FCFA''
  where pay.verification_id is not null and pay.user_id is not null;']]);

-- Un badge retiré par l'administrateur met fin à la période payée.
select private.patch_function('public.revoke_verification(uuid)', array[[
  '  perform private.notify_system(p_user, ''unverified'');',
  '  update public.verification_requests set ends_at = now()
  where user_id = p_user and status = ''approved'' and (ends_at is null or ends_at > now());
  perform private.notify_system(p_user, ''unverified'');']]);

-- 4. Fin de période ---------------------------------------------------------------
create function public.end_badges() returns void
language plpgsql security definer set search_path = ''
as $$
declare
  member uuid;
begin
  for member in
    select p.id from public.profiles p
    where p.is_verified
      and exists (select 1 from public.verification_requests r where r.user_id = p.id and r.status = 'approved' and r.ends_at <= now())
      and not exists (select 1 from public.verification_requests r where r.user_id = p.id and r.status = 'approved' and (r.ends_at is null or r.ends_at > now()))
  loop
    update public.profiles set is_verified = false, account_type = 'standard' where id = member;
    perform private.notify_system(member, 'badge_ended');
  end loop;
  for member in
    update public.verification_requests r set reminded_at = now()
    from public.profiles p
    where p.id = r.user_id and p.is_verified and r.status = 'approved' and r.reminded_at is null
      and r.ends_at > now() and r.ends_at <= now() + interval '15 days'
      and not exists (select 1 from public.verification_requests o where o.user_id = r.user_id
        and (o.status in ('pending', 'awaiting_payment') or (o.status = 'approved' and (o.ends_at is null or o.ends_at > r.ends_at))))
    returning r.user_id
  loop
    perform private.notify_system(member, 'badge_ending');
  end loop;
end $$;
revoke all on function public.end_badges() from public, anon, authenticated;
grant execute on function public.end_badges() to service_role;
do $do$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('badges-terminer', '23 * * * *', 'select public.end_badges()');
  end if;
end $do$;

-- 5. Administrateur : réglages, demandes et alertes -----------------------------------
drop function public.save_payment_settings(boolean, text, text, text, jsonb, text, text, text);
create function public.save_payment_settings(
  p_enabled boolean, p_holder text, p_orange text, p_moov text, p_prices jsonb,
  p_orange_code text default '*144*2*1*NUMERO*MONTANT#', p_moov_code text default '*555#', p_wave text default '', p_badge integer default null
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
    orange_code = p_orange_code, moov_code = p_moov_code, wave_number = nullif(p_wave, ''), badge_price = p_badge
  where id;
end $$;

select private.patch_function('public.admin_payment_settings()', array[
  ['''orange_code'', c.orange_code,', '''badge_price'', c.badge_price, ''orange_code'', c.orange_code,'],
  ['jsonb_build_object(''id'', y.id,', 'jsonb_build_object(''id'', y.id, ''badge'', y.verification_id is not null,']
]);

select private.patch_function('public.admin_requests()', array[
  ['''evidence'', r.evidence, ''created_at'', r.created_at,',
   '''evidence'', r.evidence, ''created_at'', r.created_at, ''amount'', r.amount,
        ''renewal'', (select is_verified from public.profiles where id = r.user_id),
        ''payment'', (select jsonb_build_object(''id'', y.id, ''operator'', y.operator, ''reference'', y.reference, ''created_at'', y.created_at,
          ''first_name'', y.payer_first_name, ''last_name'', y.payer_last_name, ''phone'', y.payer_phone, ''proof'', y.proof_path)
          from public.ad_payments y where y.verification_id = r.id and y.status = ''submitted''),'],
  ['from (select * from public.verification_requests where status = ''pending'' order by created_at limit 50) r',
   'from (select * from public.verification_requests v where v.status = ''pending''
        or (v.status = ''awaiting_payment'' and exists (select 1 from public.ad_payments y where y.verification_id = v.id and y.status = ''submitted''))
        order by v.created_at limit 50) r']
]);

select private.patch_function('public.moderation_count()', array[[
  'where status = ''submitted'' and sponsorship_id is not null', 'where status = ''submitted'' and (sponsorship_id is not null or verification_id is not null)']]);

create function private.alert_badge() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  waiting boolean := new.status = case tg_table_name when 'ad_payments' then 'submitted' else 'pending' end;
begin
  if tg_op = 'UPDATE' and new.status = old.status then
    return null;
  end if;
  delete from public.notifications n where n.actor_id = new.user_id and n.type = 'admin_badge';
  if waiting and new.user_id is not null then
    insert into public.notifications (user_id, actor_id, type)
    select r.user_id, new.user_id, 'admin_badge' from public.user_roles r where r.role = 'admin' and r.user_id <> new.user_id
    on conflict do nothing;
  end if;
  return null;
end $$;
revoke all on function private.alert_badge() from public, anon, authenticated;
create trigger verification_alert after insert or update of status on public.verification_requests
  for each row execute function private.alert_badge();
create trigger badge_payment_alert after insert or update of status on public.ad_payments
  for each row when (new.verification_id is not null) execute function private.alert_badge();

revoke all on function public.badge_price(), public.cancel_verification(uuid),
  public.save_payment_settings(boolean, text, text, text, jsonb, text, text, text, integer) from public, anon;
grant execute on function public.badge_price(), public.cancel_verification(uuid),
  public.save_payment_settings(boolean, text, text, text, jsonb, text, text, text, integer) to authenticated;
