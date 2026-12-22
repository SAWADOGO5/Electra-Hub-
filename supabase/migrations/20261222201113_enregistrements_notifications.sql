-- =============================================================================
-- VELORA : publications enregistrées et notifications.
--  · Un enregistrement est privé : ni l'auteur ni les autres membres ne le voient.
--  · Seule la base crée des notifications (triggers). Le destinataire peut les
--    lire et les marquer comme lues, rien d'autre.
--  · Une notification disparaît si l'action est annulée, ou si son contenu ou
--    son auteur n'est plus visible pour le destinataire.
-- =============================================================================

create table public.saves (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index saves_recent_idx on public.saves (user_id, created_at desc, post_id desc);
create index saves_post_idx on public.saves (post_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in ('follow', 'follow_request', 'follow_accepted', 'reaction', 'comment', 'reply')),
  post_id uuid references public.posts (id) on delete cascade,
  comment_id uuid references public.comments (id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz, -- vide = non lue
  check (user_id <> actor_id)
);
-- Une même action ne notifie qu'une fois.
create unique index notifications_once_idx on public.notifications
  (user_id, actor_id, type, post_id, comment_id) nulls not distinct;
create index notifications_recent_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
create index notifications_actor_idx on public.notifications (actor_id);
create index notifications_post_idx on public.notifications (post_id);
create index notifications_comment_idx on public.notifications (comment_id);

alter table public.saves enable row level security;
alter table public.notifications enable row level security;

create policy "voir ses enregistrements" on public.saves for select to authenticated
  using (user_id = (select auth.uid()));
create policy "enregistrer une publication visible" on public.saves for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.posts p where p.id = post_id));
create policy "retirer un enregistrement" on public.saves for delete to authenticated
  using (user_id = (select auth.uid()));

-- Les sous-requêtes repassent par la RLS de chaque table.
create policy "voir ses notifications" on public.notifications for select to authenticated
  using (
    user_id = (select auth.uid())
    and not private.is_blocked(actor_id)
    and not private.is_suspended(actor_id)
    and (post_id is null or exists (select 1 from public.posts p where p.id = post_id))
    and (comment_id is null or exists (select 1 from public.comments c where c.id = comment_id))
  );
create policy "marquer ses notifications comme lues" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.saves, public.notifications from anon, authenticated;
grant select, delete on public.saves to authenticated;
grant insert (user_id, post_id) on public.saves to authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create trigger saves_rate before insert on public.saves
  for each row execute function private.rate_limit_trigger('save', '300', '10 minutes');
create trigger saves_suspended before insert on public.saves
  for each row execute function private.refuse_suspended();

-- -----------------------------------------------------------------------------
-- Création des notifications
-- -----------------------------------------------------------------------------
create function private.notify(recipient uuid, actor uuid, kind text, post uuid default null, comment uuid default null)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.notifications (user_id, actor_id, type, post_id, comment_id)
  select recipient, actor, kind, post, comment where recipient <> actor
  on conflict do nothing
$$;

create function private.notify_follow() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.notify(new.following_id, new.follower_id,
      case when new.status = 'pending' then 'follow_request' else 'follow' end);
  elsif tg_op = 'UPDATE' then
    if old.status = 'pending' and new.status = 'accepted' then
      delete from public.notifications
      where user_id = new.following_id and actor_id = new.follower_id and type = 'follow_request';
      perform private.notify(new.follower_id, new.following_id, 'follow_accepted');
    end if;
  else
    delete from public.notifications
    where (user_id = old.following_id and actor_id = old.follower_id and type in ('follow', 'follow_request'))
       or (user_id = old.follower_id and actor_id = old.following_id and type = 'follow_accepted');
  end if;
  return null;
end $$;
create trigger follows_notify after insert or update or delete on public.follows
  for each row execute function private.notify_follow();

create function private.notify_reaction() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.notify((select author_id from public.posts where id = new.post_id), new.user_id, 'reaction', new.post_id);
  else
    delete from public.notifications where post_id = old.post_id and actor_id = old.user_id and type = 'reaction';
  end if;
  return null;
end $$;
create trigger reactions_notify after insert or delete on public.reactions
  for each row execute function private.notify_reaction();

-- Une réponse prévient l'auteur du commentaire, puis l'auteur de la publication si ce n'est pas la même personne.
create function private.notify_comment() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  post_author uuid := (select author_id from public.posts where id = new.post_id);
  parent_author uuid := (select author_id from public.comments where id = new.parent_id);
begin
  if parent_author is not null then
    perform private.notify(parent_author, new.author_id, 'reply', new.post_id, new.id);
  end if;
  if post_author is distinct from parent_author then
    perform private.notify(post_author, new.author_id, 'comment', new.post_id, new.id);
  end if;
  return null;
end $$;
create trigger comments_notify after insert on public.comments
  for each row execute function private.notify_comment();

revoke execute on function private.notify(uuid, uuid, text, uuid, uuid), private.notify_follow(),
  private.notify_reaction(), private.notify_comment() from public;

-- Colonne calculée : le membre connecté a-t-il enregistré cette publication ?
create function public.is_saved(p public.posts) returns boolean
language sql stable security invoker set search_path = ''
as $$
  select exists (select 1 from public.saves s where s.post_id = p.id and s.user_id = (select auth.uid()))
$$;
revoke execute on function public.is_saved(public.posts) from public, anon;
grant execute on function public.is_saved(public.posts) to authenticated;
