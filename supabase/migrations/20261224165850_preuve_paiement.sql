-- =============================================================================
-- VELORA : code de paiement, Wave, identité du payeur et capture d'écran.
--  · La capture est dans un dossier privé : seuls le payeur et l'administrateur la voient.
--  · Compte supprimé : nom, numéro et capture disparaissent ; le montant reste pour la comptabilité.
-- =============================================================================

-- Code à composer. NUMERO et MONTANT sont remplacés au moment de payer.
alter table private.ad_payment_settings
  add column orange_code text not null default '*144*2*1*NUMERO*MONTANT#' check (orange_code ~ '^\*[0-9]{3}(\*([0-9]{1,10}|NUMERO|MONTANT))*#$'),
  add column moov_code text not null default '*555#' check (moov_code ~ '^\*[0-9]{3}(\*([0-9]{1,10}|NUMERO|MONTANT))*#$'),
  add column wave_number text check (wave_number ~ '^[0-9]{8}$'), -- se paie dans l'application Wave, sans code
  drop constraint ad_payment_settings_check,
  add constraint ad_payment_settings_check
    check (not enabled or (holder <> '' and coalesce(orange_number, moov_number, wave_number) is not null));
alter table public.ad_payments drop constraint ad_payments_operator_check;
alter table public.ad_payments add constraint ad_payments_operator_check check (operator in ('orange', 'moov', 'wave'));

-- Vides pour les paiements déclarés avant cette version.
alter table public.ad_payments
  add column payer_first_name text check (char_length(btrim(payer_first_name)) between 1 and 60),
  add column payer_last_name text check (char_length(btrim(payer_last_name)) between 1 and 60),
  add column payer_phone text check (payer_phone ~ '^[0-9]{8}$'),
  add column proof_path text unique;

create function private.forget_payer() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.user_id is null then
    new.payer_first_name := null;
    new.payer_last_name := null;
    new.payer_phone := null;
    new.proof_path := null; -- le fichier est effacé par le nettoyage de la nuit
  end if;
  return new;
end $$;
revoke all on function private.forget_payer() from public;
create trigger forget_payer before update of user_id on public.ad_payments
  for each row execute function private.forget_payer();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('payment-proofs', 'payment-proofs', false, 5242880, array['image/jpeg', 'image/webp'])
on conflict (id) do nothing;
-- Envoi possible seulement par un membre qui a une publicité à payer. Pas de droit d'effacer : c'est une preuve.
create policy "velora envoyer sa preuve de paiement" on storage.objects for insert to authenticated
  with check (bucket_id = 'payment-proofs' and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.sponsorships s where s.user_id = (select auth.uid()) and s.status = 'awaiting_payment'));
grant execute on function private.is_admin() to authenticated;
create policy "velora lire les preuves de paiement" on storage.objects for select to authenticated
  using (bucket_id = 'payment-proofs' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_admin())));

create or replace function public.payment_details(p_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('holder', c.holder, 'orange', c.orange_number, 'moov', c.moov_number, 'wave', c.wave_number,
    'orange_code', c.orange_code, 'moov_code', c.moov_code)
  from public.sponsorships s cross join private.ad_payment_settings c
  where s.id = p_id and s.user_id = (select auth.uid()) and s.status = 'awaiting_payment'
$$;

-- L'ancienne version permettait de déclarer un paiement sans preuve.
drop function public.submit_ad_payment(uuid, text, text);
create function public.submit_ad_payment(p_id uuid, p_operator text, p_reference text,
  p_first_name text, p_last_name text, p_phone text, p_proof text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  s public.sponsorships;
begin
  select * into s from public.sponsorships where id = p_id and user_id = me for update;
  if s.id is null or s.status <> 'awaiting_payment' then
    raise exception 'content_gone' using errcode = 'P0001';
  elsif exists (select 1 from public.ad_payments where sponsorship_id = p_id and status = 'submitted') then
    raise exception 'payment_in_review' using errcode = 'P0001';
  elsif coalesce(btrim(p_first_name), '') = '' or coalesce(btrim(p_last_name), '') = '' or p_phone is null
    or not exists (select 1 from storage.objects o where o.bucket_id = 'payment-proofs' and o.name = p_proof
      and (storage.foldername(o.name))[1] = me::text) then
    raise exception 'proof_missing' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('ad_payment', 10, interval '1 day');
  begin
    insert into public.ad_payments (sponsorship_id, user_id, amount, operator, reference, payer_first_name, payer_last_name, payer_phone, proof_path)
    values (s.id, s.user_id, s.amount, p_operator, upper(btrim(p_reference)), btrim(p_first_name), btrim(p_last_name), p_phone, p_proof);
  exception when unique_violation then
    raise exception 'reference_used' using errcode = 'P0001';
  end;
end $$;

create or replace function public.admin_payment_settings() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_moderator' using errcode = '42501';
  end if;
  return (select jsonb_build_object('enabled', c.enabled, 'holder', c.holder, 'orange', c.orange_number, 'moov', c.moov_number, 'wave', c.wave_number,
      'orange_code', c.orange_code, 'moov_code', c.moov_code,
      'prices', (select coalesce(jsonb_object_agg(p.days, p.amount), '{}'::jsonb) from private.ad_prices p),
      'payments', (select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'amount', y.amount, 'operator', y.operator,
          'reference', y.reference, 'status', y.status, 'created_at', y.created_at, 'username', y.username,
          'first_name', y.payer_first_name, 'last_name', y.payer_last_name, 'phone', y.payer_phone, 'proof', y.proof_path) order by y.created_at desc), '[]'::jsonb)
        from (select a.*, u.username from public.ad_payments a left join public.profiles u on u.id = a.user_id
          order by a.created_at desc limit 100) y))
    from private.ad_payment_settings c);
end $$;

drop function public.save_payment_settings(boolean, text, text, text, jsonb);
create function public.save_payment_settings(p_enabled boolean, p_holder text, p_orange text, p_moov text, p_prices jsonb,
  p_orange_code text default '*144*2*1*NUMERO*MONTANT#', p_moov_code text default '*555#', p_wave text default '') returns void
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
    orange_code = p_orange_code, moov_code = p_moov_code, wave_number = nullif(p_wave, '')
  where id;
end $$;

CREATE OR REPLACE FUNCTION public.admin_requests()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
        'payment', case when s.payment_id is not null then jsonb_build_object('id', s.payment_id, 'operator', s.operator, 'reference', s.reference, 'created_at', s.paid_on,
          'first_name', s.payer_first_name, 'last_name', s.payer_last_name, 'phone', s.payer_phone, 'proof', s.proof_path) end,
        'media', coalesce((select jsonb_agg(jsonb_build_object('path', m.path, 'width', m.width, 'height', m.height, 'alt', m.alt) order by m.position)
          from public.post_media m where m.post_id = p.id), '[]'::jsonb)
      ) order by s.rank, s.created_at), '[]'::jsonb)
      from (
        select a.*, y.id as payment_id, y.operator, y.reference, y.created_at as paid_on,
          y.payer_first_name, y.payer_last_name, y.payer_phone, y.proof_path,
          case when y.id is not null then 0 when a.status = 'pending' then 1 when a.status = 'awaiting_payment' then 2 else 3 end as rank
        from public.sponsorships a
        left join public.ad_payments y on y.sponsorship_id = a.id and y.status = 'submitted'
        where a.status in ('pending', 'awaiting_payment') or (a.status = 'active' and a.ends_at > now())
        order by rank, a.created_at limit 100) s
      join public.posts p on p.id = s.post_id)
  );
end $function$
;

CREATE OR REPLACE FUNCTION public.media_cleanup(p_secret text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.check_push_secret(p_secret);
  delete from public.stories s where s.expires_at < now()
    and not exists (select 1 from public.reports r where r.story_id = s.id and r.outcome is null);
  return (select coalesce(jsonb_object_agg(f.bucket_id, f.names), '{}'::jsonb) from (
    select o.bucket_id, jsonb_agg(o.name) as names from (
      select o.bucket_id, o.name from storage.objects o
      where o.bucket_id in ('post-media', 'post-videos', 'payment-proofs') and o.created_at < now() - interval '1 day'
        and not exists (select 1 from public.post_media where o.name in (path, video_path))
        and not exists (select 1 from public.listing_media where path = o.name)
        and not exists (select 1 from public.comments where media_path = o.name)
        and not exists (select 1 from public.stories where media_path = o.name)
        and not exists (select 1 from public.ad_payments where proof_path = o.name)
      order by o.created_at limit 500) o
    group by o.bucket_id) f);
end $function$
;

revoke all on function public.submit_ad_payment(uuid, text, text, text, text, text, text),
  public.save_payment_settings(boolean, text, text, text, jsonb, text, text, text) from public, anon;
grant execute on function public.submit_ad_payment(uuid, text, text, text, text, text, text),
  public.save_payment_settings(boolean, text, text, text, jsonb, text, text, text) to authenticated;
