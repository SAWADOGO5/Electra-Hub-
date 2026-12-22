-- =============================================================================
-- VELORA : assistant d'aide. La base compte les questions pour maîtriser le
-- coût : 15 par heure et par membre, 500 par jour pour tout le site.
-- Le texte des questions et des réponses n'est jamais enregistré.
-- =============================================================================

create table private.assistant_days (
  day date primary key,
  questions integer not null default 1
);
alter table private.assistant_days enable row level security;

-- À appeler avant chaque question ; une erreur signifie « ne pas répondre ».
create function public.use_assistant() returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  total integer;
begin
  if not exists (select 1 from public.profiles where id = me and username is not null) then
    raise exception 'profile_incomplete' using errcode = 'P0001';
  end if;
  if private.is_suspended(me) then
    raise exception 'suspended' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('assistant', 15, interval '1 hour');
  insert into private.assistant_days as d (day) values (current_date)
  on conflict (day) do update set questions = d.questions + 1
  returning questions into total;
  if total > 500 then
    raise exception 'assistant_busy' using errcode = 'P0001';
  end if;
end $$;
revoke execute on function public.use_assistant() from public, anon, authenticated;
grant execute on function public.use_assistant() to authenticated;
