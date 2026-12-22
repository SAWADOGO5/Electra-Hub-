-- =============================================================================
-- VELORA : l'administrateur est prévenu d'une demande de publicité et d'un
-- paiement à vérifier. L'alerte disparaît dès que la demande est traitée ou
-- annulée. Personne n'est alerté de ses propres demandes.
-- =============================================================================

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  (actor_id is not null and type in ('follow', 'follow_request', 'follow_accepted', 'reaction', 'comment', 'reply',
    'admin_ad', 'admin_payment'))
  or (actor_id is null and type in ('verified', 'verification_refused', 'unverified', 'sponsor_active', 'sponsor_refused',
    'sponsor_stopped', 'sponsor_to_pay', 'payment_missing'))
);

create function private.alert_admins() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  kind text := case tg_table_name when 'ad_payments' then 'admin_payment' else 'admin_ad' end;
  waiting boolean := new.status = case tg_table_name when 'ad_payments' then 'submitted' else 'pending' end;
  post uuid;
begin
  if tg_table_name = 'ad_payments' then
    select s.post_id into post from public.sponsorships s where s.id = new.sponsorship_id;
  else
    post := new.post_id;
  end if;
  if post is null then
    return null;
  end if;
  delete from public.notifications n where n.post_id = post and n.type = kind;
  if waiting and new.user_id is not null then
    insert into public.notifications (user_id, actor_id, type, post_id)
    select r.user_id, new.user_id, kind, post from public.user_roles r where r.role = 'admin' and r.user_id <> new.user_id
    on conflict do nothing;
  end if;
  return null;
end $$;
revoke execute on function private.alert_admins() from public;

create trigger sponsorships_alert after insert or update of status on public.sponsorships
  for each row execute function private.alert_admins();
create trigger ad_payments_alert after insert or update of status on public.ad_payments
  for each row execute function private.alert_admins();
