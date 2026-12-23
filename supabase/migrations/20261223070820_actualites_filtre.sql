-- Filtre des actualités : ni paris, ni faire-part, ni page d'accueil, ni vieil article remis en ligne.
create function private.news_wanted(p_title text, p_url text) returns boolean
language sql stable set search_path = ''
as $$
  select p_title !~* '(podcast|replay|les plus lus|écouter|en direct|newsletter|horoscope| GMT( |$)|programme tv|code promo|bonus|pronostic|paris sportif|casino|bookmaker|1xbet|betclic|faire-part|avis de décès|nécrologie|remerciements|in memoriam)'
    and p_url !~* '/(author|auteur|tag|tags|category|categorie|page|emissions?|code-promo[^/]*|bookmakers?|paris-sportifs?)(/|$)'
    -- Un article a un long nom ou un numéro ; une rubrique, non.
    and p_url ~ '(/[^/]+-[^/]+-[^/]+-[^/]+/?$|\d{5,}|/articles/[a-z0-9]{10,}$)'
    -- L'année écrite dans l'adresse doit être celle de la publication.
    and coalesce(substring(p_url from '[/-](20[0-4]\d)(?:/|\d{4}(?:\D|$))')::integer, extract(year from now())) >= extract(year from now() - interval '4 days')
$$;
revoke execute on function private.news_wanted(text, text) from public;

create or replace function public.news_import(p_feed text) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  added integer;
begin
  with items as (
    select private.news_title(private.news_text(substring(m[1] from '<title>(.*?)</title>'))) as title,
      private.news_text(substring(m[1] from '<link>(.*?)</link>')) as url,
      substring(m[1] from '<pubDate>(\d{1,2} [A-Z][a-z]{2} \d{4} \d\d:\d\d:\d\d \+0000)</pubDate>') as at
    from regexp_matches(p_feed, '<item>(.*?)</item>', 'g') m
  ), known as (
    select i.url, media.name, i.at::timestamptz as at, i.title,
      private.news_topic(i.title, '/' || split_part(i.url, '/', 4) || '/' || split_part(i.url, '/', 5) || '/', media.topic) as topic
    from items i
    cross join lateral (select substring(i.url from '^https://([a-z0-9.-]+)/') as host) h
    cross join lateral (
      select n.* from private.news_media n
      where (h.host = n.domain or right(h.host, char_length(n.domain) + 1) = '.' || n.domain)
        and starts_with(substring(i.url from '^https://[^/]+(/.*)$'), n.path)
      order by char_length(n.domain) desc limit 1
    ) media
    where char_length(i.url) <= 1000 and i.url !~ '\s' and char_length(i.title) between 15 and 300 and i.at is not null
      and private.news_wanted(i.title, i.url)
  )
  insert into public.news (url, title, source, topic, published_at)
  select distinct on (k.title) k.url, k.title, k.name, k.topic, least(k.at, now())
  from known k
  where k.topic is not null and k.at > now() - interval '3 days'
    and not exists (select 1 from public.news o where o.title = k.title)
  on conflict (url) do nothing;
  get diagnostics added = row_count;
  delete from public.news where published_at < now() - interval '3 days';
  return added;
end $$;

-- Ses anciens articles reviennent avec la date du jour, sans que l'adresse permette de le voir.
delete from private.news_media where domain = 'jeuneafrique.com';
delete from public.news where source = 'Jeune Afrique' or not private.news_wanted(title, url);
