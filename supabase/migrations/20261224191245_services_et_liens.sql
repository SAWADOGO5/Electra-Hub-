-- Présentation d'un profil ou d'une page : compétences, services et liens.
-- Un service ou un lien est {"label": "...", "url": "..."} ; l'adresse d'un service peut être vide.

create function private.valid_skills(value text[]) returns boolean
language sql immutable set search_path = ''
as $$
  select cardinality(value) <= 10 and (array_ndims(value) is null or array_ndims(value) = 1)
    and not exists (select 1 from unnest(value) s where s is null or char_length(s) not between 1 and 40 or s <> btrim(s))
$$;

create function private.valid_entries(value jsonb, url_required boolean) returns boolean
language plpgsql immutable set search_path = ''
as $$
declare
  e jsonb;
begin
  if jsonb_typeof(value) <> 'array' or jsonb_array_length(value) > 10 then
    return false;
  end if;
  for e in select * from jsonb_array_elements(value) loop
    if jsonb_typeof(e) <> 'object' or jsonb_typeof(e -> 'label') is distinct from 'string' or jsonb_typeof(e -> 'url') is distinct from 'string'
      or (select count(*) from jsonb_object_keys(e)) <> 2
      or char_length(e ->> 'label') not between 1 and 60 or e ->> 'label' <> btrim(e ->> 'label')
      or char_length(e ->> 'url') > 300 or not (e ->> 'url' ~ '^https?://[^\s]+$' or (e ->> 'url' = '' and not url_required)) then
      return false;
    end if;
  end loop;
  return true;
end $$;

-- Tout ce que le membre a écrit, pour la modération.
create function private.about(bio text, skills text[], services jsonb, links jsonb) returns text
language sql immutable set search_path = ''
as $$
  select concat_ws(E'\n', nullif(bio, ''), nullif(array_to_string(skills, ', '), ''),
    (select string_agg(btrim(concat_ws(' ', e ->> 'label', e ->> 'url')), E'\n') from jsonb_array_elements(services || links) e))
$$;
revoke all on function private.valid_skills(text[]), private.valid_entries(jsonb, boolean), private.about(text, text[], jsonb, jsonb) from public, anon;
grant execute on function private.valid_skills(text[]), private.valid_entries(jsonb, boolean) to authenticated, service_role;

alter table public.profiles
  add column skills text[] not null default '{}' check (private.valid_skills(skills)),
  add column services jsonb not null default '[]' check (private.valid_entries(services, false)),
  add column links jsonb not null default '[]' check (private.valid_entries(links, true));
alter table public.pages
  add column country text check (country ~ '^[A-Z]{2}$'),
  add column language text check (language ~ '^[a-z]{2}$'),
  add column skills text[] not null default '{}' check (private.valid_skills(skills)),
  add column services jsonb not null default '[]' check (private.valid_entries(services, false)),
  add column links jsonb not null default '[]' check (private.valid_entries(links, true));

grant select (skills, services, links), update (skills, services, links) on public.profiles to authenticated;
grant insert (country, language, skills, services, links), update (country, language, skills, services, links) on public.pages to authenticated;

-- Les mêmes contrôles que pour la présentation : compte suspendu, limite de modifications, détection automatique.
drop trigger profiles_suspended on public.profiles;
create trigger profiles_suspended before update of username, display_name, bio, avatar_path, cover_path, country, language, is_private, skills, services, links
  on public.profiles for each row execute function private.refuse_suspended();
drop trigger profiles_report on public.profiles;
create trigger profiles_report after update of bio, skills, services, links on public.profiles
  for each row execute function private.report_automatically();
drop trigger pages_suspended on public.pages;
create trigger pages_suspended before insert or update of name, category, bio, avatar_path, cover_path, country, language, skills, services, links
  on public.pages for each row execute function private.refuse_suspended();
drop trigger pages_edit_rate on public.pages;
create trigger pages_edit_rate before update of name, category, bio, avatar_path, cover_path, country, language, skills, services, links
  on public.pages for each row execute function private.rate_limit_trigger('page_edit', '60', '1 hour');
drop trigger pages_report on public.pages;
create trigger pages_report after insert or update of name, bio, skills, services, links on public.pages
  for each row execute function private.report_page();

select private.patch_function('private.report_automatically()', array[
  ['new.bio is distinct from old.bio and private.forbidden_level(new.bio) is not null and private.seems_selling(new.bio)',
   'private.about(new.bio, new.skills, new.services, new.links) is distinct from private.about(old.bio, old.skills, old.services, old.links)
    and private.forbidden_level(private.about(new.bio, new.skills, new.services, new.links)) is not null
    and private.seems_selling(private.about(new.bio, new.skills, new.services, new.links))']]);
select private.patch_function('private.report_page()', array[
  ['new.bio', 'private.about(new.bio, new.skills, new.services, new.links)']]);
select private.patch_function('public.moderation_overview()', array[
  ['g.bio', 'private.about(g.bio, g.skills, g.services, g.links)'],
  ['a.bio', 'private.about(a.bio, a.skills, a.services, a.links)']]);
select private.patch_function('public.moderate(text,uuid,text,text,integer)', array[
  ['left(name || E''\n'' || bio, 300)', 'left(name || E''\n'' || private.about(bio, skills, services, links), 300)'],
  ['left(bio, 300)', 'left(private.about(bio, skills, services, links), 300)']]);
