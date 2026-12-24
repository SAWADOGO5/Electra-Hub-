-- Retrait des messages anonymes, à la demande du propriétaire. Les statistiques restent.
select private.patch_function('public.moderation_count()', array[
  ['r.story_id, r.anonymous_id, r.profile_id', 'r.story_id, r.profile_id']]);
select private.patch_function('public.moderation_overview()', array[
  ['r.story_id, r.anonymous_id', 'r.story_id'],
  [' when o.anonymous_id is not null then ''anonymous''', ''],
  ['o.story_id, o.anonymous_id, o.profile_id)', 'o.story_id, o.profile_id)'],
  ['t.removed_at, x.removed_at)', 't.removed_at)'],
  ['t.body, x.body, a.bio)', 't.body, a.bio)'],
  ['
  left join public.anonymous_messages x on x.id = o.anonymous_id', ''],
  ['t.author_id, x.sender_id, o.profile_id)', 't.author_id, o.profile_id)'],
  ['
        or exists (select 1 from public.anonymous_messages x where x.id = l.target_id and x.removed_at is not null)', '']]);
select private.patch_function('public.moderate(text, uuid, text, text, integer)', array[
  ['  elsif p_kind = ''anonymous'' then
    select sender_id, left(body, 300) into member, excerpt from public.anonymous_messages where id = p_id for update;
', ''],
  ['    elsif p_kind = ''anonymous'' then
      update public.anonymous_messages set removed_at = case when p_action = ''restore'' then null else coalesce(removed_at, now()) end where id = p_id;
', ''],
  ['
      or (p_kind = ''anonymous'' and anonymous_id = p_id)', '']]);

drop policy "signaler un message anonyme reçu" on public.reports;
delete from public.reports where anonymous_id is not null;
alter table public.reports
  drop constraint reports_check,
  drop column anonymous_id,
  add constraint reports_check check (num_nonnulls(post_id, comment_id, profile_id, message_id, listing_id, review_id, story_id) = 1);

delete from public.notifications where type = 'anonymous';
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  (actor_id is not null and type in ('follow', 'follow_request', 'follow_accepted', 'reaction', 'comment', 'reply', 'share',
    'admin_ad', 'admin_payment', 'referral', 'review', 'review_reply'))
  or (actor_id is null and type in ('verified', 'verification_refused', 'unverified', 'sponsor_active', 'sponsor_refused',
    'sponsor_stopped', 'sponsor_to_pay', 'payment_missing')));

drop function public.send_anonymous(uuid, text), public.block_anonymous(uuid), public.my_anonymous_sent(),
  public.accepts_anonymous(public.posts), private.accepts_anonymous(public.posts);
drop table private.anonymous_blocks, public.anonymous_messages;
alter table public.profile_private drop column anonymous_messages;
