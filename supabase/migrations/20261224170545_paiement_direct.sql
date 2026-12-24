-- =============================================================================
-- VELORA : une publicité payante se paie dès la demande, avec une seule validation.
--  · L'administrateur vérifie en même temps la publicité et l'argent.
--  · S'il refuse une publicité déjà payée, le paiement passe « à rembourser »,
--    puis « remboursé » quand il a renvoyé l'argent depuis son téléphone.
-- =============================================================================
alter table public.ad_payments drop constraint ad_payments_status_check;
alter table public.ad_payments add constraint ad_payments_status_check
  check (status in ('submitted', 'confirmed', 'rejected', 'to_refund', 'refunded'));

CREATE OR REPLACE FUNCTION public.request_sponsorship(p_post uuid, p_country text, p_days integer, p_use_free boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me uuid := auth.uid();
  price integer;
  free integer := 0;
begin
  if private.is_suspended(me) then
    raise exception 'suspended' using errcode = 'P0001';
  elsif not exists (select 1 from public.posts where id = p_post and author_id = me) or not private.can_sponsor(p_post) then
    raise exception 'not_sponsorable' using errcode = 'P0001';
  end if;
  -- Une demande à la fois par membre : les mêmes jours ne servent pas deux fois.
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
    if p_use_free then
      if (select coalesce(sum(days), 0) from public.ad_day_entries where user_id = me) < p_days then
        raise exception 'not_enough_days' using errcode = 'P0001';
      end if;
      price := null;
      free := p_days;
    end if;
  end if;
  perform private.enforce_rate_limit('sponsorship', 5, interval '1 day');
  -- Payante : le membre paie tout de suite. Gratuite ou jours offerts : l'administrateur accepte d'abord.
  insert into public.sponsorships (post_id, user_id, country, days, amount, free_days, status)
  values (p_post, me, p_country, p_days, price, free, case when price is null then 'pending' else 'awaiting_payment' end);
  if free > 0 then
    insert into public.ad_day_entries (user_id, days, reason) values (me, -free, 'ad');
  end if;
end $function$;

CREATE OR REPLACE FUNCTION public.decide_sponsorship(p_id uuid, p_action text, p_note text DEFAULT ''::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    update public.ad_payments set status = 'to_refund', decided_at = now() where sponsorship_id = p_id and status = 'submitted';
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
end $function$;

create function public.mark_ad_refunded(p_payment uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  pay public.ad_payments;
begin
  if not private.is_admin() then
    raise exception 'not_moderator' using errcode = '42501';
  end if;
  update public.ad_payments set status = 'refunded', decided_at = now()
  where id = p_payment and status = 'to_refund' returning * into pay;
  if pay.id is null then
    raise exception 'content_gone' using errcode = 'P0001';
  end if;
  insert into private.moderation_log (moderator_id, member_id, kind, target_id, action, excerpt)
  select auth.uid(), pay.user_id, 'post', s.post_id, 'refunded', pay.operator || ' ' || pay.reference || ' : ' || pay.amount || ' FCFA'
  from public.sponsorships s where s.id = pay.sponsorship_id and pay.user_id is not null;
end $$;
revoke all on function public.mark_ad_refunded(uuid) from public, anon;
grant execute on function public.mark_ad_refunded(uuid) to authenticated;
