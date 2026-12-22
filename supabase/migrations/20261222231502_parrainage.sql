-- =============================================================================
-- VELORA : parrainage. Un filleul qui publie pour la première fois rapporte à
-- son parrain un jour de publicité offert. Aucun argent n'est versé.
--  · Seule la base crée les parrainages et les jours : rien à falsifier.
--  · Les jours forment un registre (gains et dépenses) ; le solde est leur somme.
--  · 30 filleuls récompensés au maximum par période de 30 jours.
-- =============================================================================

-- Code stable : il ne change pas si le membre change de nom d'utilisateur.
alter table public.profile_private add column invite_code text not null unique
  default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);

create table public.referrals (
  referred_id uuid primary key references public.profiles (id) on delete cascade,
  referrer_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  validated_at timestamptz, -- vide = le filleul n'a pas encore publié
  check (referred_id <> referrer_id)
);
create index referrals_referrer_idx on public.referrals (referrer_id, created_at desc);

create table public.ad_day_entries (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  days smallint not null check (days <> 0),
  reason text not null check (reason in ('referral', 'ad', 'refund')),
  created_at timestamptz not null default now()
);
create index ad_day_entries_user_idx on public.ad_day_entries (user_id, id);

alter table public.referrals enable row level security;
alter table public.ad_day_entries enable row level security;
create policy "voir ses parrainages" on public.referrals for select to authenticated
  using ((select auth.uid()) in (referrer_id, referred_id));
create policy "voir ses jours offerts" on public.ad_day_entries for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.referrals, public.ad_day_entries from anon, authenticated;
grant select on public.referrals, public.ad_day_entries to authenticated;

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  (actor_id is not null and type in ('follow', 'follow_request', 'follow_accepted', 'reaction', 'comment', 'reply',
    'admin_ad', 'admin_payment', 'referral'))
  or (actor_id is null and type in ('verified', 'verification_refused', 'unverified', 'sponsor_active', 'sponsor_refused',
    'sponsor_stopped', 'sponsor_to_pay', 'payment_missing'))
);

-- Appelée une fois, à la fin de l'inscription. Un code inconnu ne bloque rien.
create function public.accept_invitation(p_code text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  referrer uuid;
begin
  select user_id into referrer from public.profile_private where invite_code = p_code;
  if referrer is null or referrer = me or private.is_blocked(referrer) or private.is_suspended(referrer)
    or not exists (select 1 from public.profiles where id = me and username is not null and created_at > now() - interval '30 days')
    or exists (select 1 from public.posts where author_id = me) then
    return false;
  end if;
  insert into public.referrals (referred_id, referrer_id) values (me, referrer) on conflict do nothing;
  return found;
end $$;

-- Première publication du filleul : le parrain est récompensé.
create function private.reward_referrer() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  r public.referrals;
begin
  if new.visibility = 'private' then
    return null;
  end if;
  select * into r from public.referrals where referred_id = new.author_id and validated_at is null for update;
  if r.referred_id is null or private.is_suspended(r.referrer_id) then
    return null;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(r.referrer_id::text, 2));
  if (select count(*) from public.referrals where referrer_id = r.referrer_id and validated_at > now() - interval '30 days') >= 30 then
    return null; -- une prochaine publication pourra compter
  end if;
  update public.referrals set validated_at = now() where referred_id = r.referred_id;
  insert into public.ad_day_entries (user_id, days, reason) values (r.referrer_id, 1, 'referral');
  insert into public.notifications (user_id, actor_id, type) values (r.referrer_id, r.referred_id, 'referral') on conflict do nothing;
  return null;
end $$;
create trigger posts_reward_referrer after insert on public.posts
  for each row execute function private.reward_referrer();

-- -----------------------------------------------------------------------------
-- Payer une publicité avec ses jours offerts
-- -----------------------------------------------------------------------------
alter table public.sponsorships add column free_days smallint not null default 0 check (free_days >= 0);

create function public.free_ad_days() returns integer
language sql stable security invoker set search_path = ''
as $$ select coalesce(sum(days), 0)::integer from public.ad_day_entries $$;

drop function public.request_sponsorship(uuid, text, integer);
create function public.request_sponsorship(p_post uuid, p_country text, p_days integer, p_use_free boolean default false) returns void
language plpgsql security definer set search_path = ''
as $$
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
  insert into public.sponsorships (post_id, user_id, country, days, amount, free_days)
  values (p_post, me, p_country, p_days, price, free);
  if free > 0 then
    insert into public.ad_day_entries (user_id, days, reason) values (me, -free, 'ad');
  end if;
end $$;

-- Refusée, annulée ou supprimée avant d'avoir commencé : les jours sont rendus.
create function private.refund_free_days() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.status = 'pending' and old.free_days > 0
    and (tg_op = 'DELETE' or new.status in ('refused', 'stopped'))
    and exists (select 1 from public.profiles where id = old.user_id) then
    insert into public.ad_day_entries (user_id, days, reason) values (old.user_id, old.free_days, 'refund');
  end if;
  return null;
end $$;
create trigger sponsorships_refund after update of status or delete on public.sponsorships
  for each row execute function private.refund_free_days();

revoke execute on function private.reward_referrer(), private.refund_free_days() from public;
revoke execute on function public.free_ad_days(), public.accept_invitation(text), public.request_sponsorship(uuid, text, integer, boolean) from public, anon;
grant execute on function public.free_ad_days(), public.accept_invitation(text), public.request_sponsorship(uuid, text, integer, boolean) to authenticated;
