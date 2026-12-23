-- =============================================================================
-- VELORA : actualités.
--  · Toutes les 15 minutes, la base lit la liste publique d'articles du projet
--    GDELT et garde les titres de médias connus : titre, adresse, média, date.
--    Ni photo, ni extrait, ni article copié. Rien sur les membres n'est envoyé.
--  · Personne ne peut écrire dans cette table depuis l'application.
-- =============================================================================

create table private.news_media (
  domain text primary key,
  name text not null,
  -- Sujet d'un titre qui ne parle ni de football ni de sport ; vide = ce titre est ignoré.
  topic text check (topic in ('football', 'sport', 'afrique', 'une')),
  -- Partie francophone d'un site en plusieurs langues.
  path text not null default '/'
);
alter table private.news_media enable row level security;

insert into private.news_media (domain, name, topic, path) values
  ('footmercato.net', 'Foot Mercato', 'football', '/'),
  ('foot-national.com', 'Foot National', 'football', '/'),
  ('foot01.com', 'Foot01', 'football', '/'),
  ('dzfoot.com', 'DZfoot', 'football', '/'),
  ('maxifoot.fr', 'Maxifoot', 'football', '/'),
  ('afrik-foot.com', 'Afrik-Foot', 'football', '/'),
  ('onzemondial.com', 'Onze Mondial', 'football', '/'),
  ('lequipe.fr', 'L''Équipe', 'sport', '/'),
  ('eurosport.fr', 'Eurosport', 'sport', '/'),
  ('lefaso.net', 'Lefaso.net', 'afrique', '/'),
  ('burkina24.com', 'Burkina24', 'afrique', '/'),
  ('sidwaya.info', 'Sidwaya', 'afrique', '/'),
  ('wakatsera.com', 'Wakat Séra', 'afrique', '/'),
  ('fr.allafrica.com', 'allAfrica', 'afrique', '/'),
  ('jeuneafrique.com', 'Jeune Afrique', 'afrique', '/'),
  ('pressafrik.com', 'PressAfrik', 'afrique', '/'),
  ('lesoleil.sn', 'Le Soleil', 'afrique', '/'),
  ('seneweb.com', 'Seneweb', 'afrique', '/'),
  ('cameroon-tribune.cm', 'Cameroon Tribune', 'afrique', '/'),
  ('lanouvelletribune.info', 'La Nouvelle Tribune', 'afrique', '/'),
  ('radiookapi.net', 'Radio Okapi', 'afrique', '/'),
  ('financialafrik.com', 'Financial Afrik', 'afrique', '/'),
  ('fratmat.info', 'Fraternité Matin', 'afrique', '/'),
  ('maliweb.net', 'Maliweb', 'afrique', '/'),
  ('actuniger.com', 'ActuNiger', 'afrique', '/'),
  ('apanews.net', 'APA News', 'afrique', '/'),
  ('tsa-algerie.com', 'TSA', 'afrique', '/'),
  ('lapresse.tn', 'La Presse de Tunisie', 'afrique', '/'),
  ('rfi.fr', 'RFI', 'une', '/fr/'),
  ('france24.com', 'France 24', 'une', '/fr/'),
  ('bbc.com', 'BBC Afrique', 'une', '/afrique/'),
  ('fr.euronews.com', 'Euronews', 'une', '/'),
  ('tv5monde.com', 'TV5 Monde', 'une', '/'),
  ('franceinfo.fr', 'Franceinfo', 'une', '/'),
  ('lemonde.fr', 'Le Monde', 'une', '/'),
  ('la-croix.com', 'La Croix', 'une', '/'),
  ('letemps.ch', 'Le Temps', 'une', '/'),
  ('rtbf.be', 'RTBF', 'une', '/'),
  ('ledevoir.com', 'Le Devoir', 'une', '/'),
  ('bfmtv.com', 'BFM / RMC', null, '/'),
  ('20minutes.fr', '20 Minutes', null, '/'),
  ('leparisien.fr', 'Le Parisien', null, '/'),
  ('lefigaro.fr', 'Le Figaro', null, '/'),
  ('ouest-france.fr', 'Ouest-France', null, '/'),
  ('sudouest.fr', 'Sud Ouest', null, '/'),
  ('ladepeche.fr', 'La Dépêche', null, '/'),
  ('laprovence.com', 'La Provence', null, '/');

create table public.news (
  url text primary key check (char_length(url) <= 1000 and url like 'https://%'),
  title text not null check (char_length(title) between 15 and 300),
  source text not null,
  topic text not null check (topic in ('football', 'sport', 'afrique', 'une')),
  published_at timestamptz not null
);
create index news_topic_idx on public.news (topic, published_at desc);
alter table public.news enable row level security;
create policy "lire les actualités" on public.news for select to authenticated using (true);
revoke all on public.news from anon, authenticated;
grant select on public.news to authenticated;

create function private.news_text(p text) returns text
language sql immutable set search_path = ''
as $$
  select btrim(regexp_replace(regexp_replace(
    -- « &amp; » en dernier, pour ne jamais décoder deux fois.
    replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(p, '<![CDATA[', ''), ']]>', ''),
      '&lt;', '<'), '&gt;', '>'), '&quot;', '"'), '&#39;', ''''), '&#x27;', ''''), '&#039;', ''''), '&apos;', ''''), '&amp;', '&'),
    '[[:cntrl:]\u200b-\u200f\u202a-\u202e\u2060\ufeff]', '', 'g'), '\s+', ' ', 'g'))
$$;

-- Enlève le nom du site à la fin : « … - Le Temps », « … | Financial Afrik ».
create function private.news_title(p text) returns text
language sql immutable set search_path = ''
as $$
  select regexp_replace(p, '( [-|] (rtbf actus|financial afrik|le temps|la croix|rfi|france 24|afrique|bbc news afrique|bbc afrique|jeuneafrique\.com|jeune afrique|euronews|tv5monde|l.équipe|eurosport|le parisien|le figaro|ouest-france|le devoir|le soleil|lefaso\.net|burkina24.*))+$', '', 'i')
$$;

create function private.news_topic(p_title text, p_path text, p_default text) returns text
language sql immutable set search_path = ''
as $$
  select case
    when p_default = 'football' then 'football'
    when p_title ~* '\m(rugby|tennis|basket|basketball|nba|handball|cyclisme|athlétisme|boxe|judo|volley|natation|biathlon|ski alpin|hockey|mma|ufc|motogp|formule 1|f1|jeux olympiques|marathon|xv de france|top 14|pro d2|roland-garros)\M'
      or p_path ~* '/(rugby|tennis|basket|handball|cyclisme|athletisme|boxe|judo|volley|natation|ski|hockey|formule-1)[/-]' then 'sport'
    when p_title ~* '\m(football|foot|footballeur|footballeurs|ligue 1|ligue 2|ligue des champions|ligue europa|coupe du monde|coupe de france|mercato|ballon d.or|psg|real madrid|barça|premier league|liga|bundesliga|serie a|fifa|uefa|caf|chan|can 20\d\d|étalons|lions de la teranga|didier deschamps|mbappé)\M'
      or p_path ~* '/(football|foot)[/-]' then 'football'
    when p_default = 'sport' or p_path ~* '/sports?/' or p_title ~* '\m(sport|sports|sportif|sportifs|sportive)\M' then 'sport'
    when p_default = 'une' and p_title ~* '\m(afrique|africain|africains|africaine|africaines|sahel|burkina|ouagadougou|mali|bamako|niger|niamey|sénégal|dakar|côte d.ivoire|abidjan|togo|bénin|ghana|nigeria|guinée|cameroun|gabon|tchad|congo|rdc|kinshasa|rwanda|burundi|kenya|éthiopie|soudan|algérie|maroc|tunisie|libye|égypte|madagascar|mauritanie)\M' then 'afrique'
    else p_default
  end
$$;

-- Lit la liste sans lui faire confiance : https, média connu, titre et date corrects.
-- Réservée au serveur (et aux tests) : ni visiteur, ni membre.
create function public.news_import(p_feed text) returns integer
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
      -- Pages d'accueil, émissions et directs : ce ne sont pas des articles.
      and char_length(i.url) > char_length(h.host) + 20
      and i.title !~* '(podcast|replay|les plus lus|écouter|en direct|newsletter|horoscope| GMT( |$)|programme tv)'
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

-- Deux temps : demander la liste, puis lire la réponse deux minutes plus tard.
create table private.news_state (id boolean primary key default true check (id), request_id bigint);
insert into private.news_state default values;
alter table private.news_state enable row level security;

create function private.news_ask() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update private.news_state set request_id = net.http_get(
    url := 'https://storage.googleapis.com/data.gdeltproject.org/gdeltv3/gal/feed.rss', timeout_milliseconds := 60000) where id;
end $$;

create function private.news_read() returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  feed text;
begin
  select r.content into feed from net._http_response r join private.news_state s on s.request_id = r.id where r.status_code = 200;
  if feed is null then
    raise warning 'actualités : pas de réponse';
    return 0;
  end if;
  return public.news_import(feed);
end $$;
revoke execute on function private.news_text(text), private.news_title(text), private.news_topic(text, text, text), private.news_ask(), private.news_read() from public;
revoke execute on function public.news_import(text) from public, anon, authenticated;
grant execute on function public.news_import(text) to service_role;

do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') and exists (select 1 from pg_extension where extname = 'pg_net') then
    create extension if not exists pg_cron;
    perform cron.schedule('actualites-demander', '5,20,35,50 * * * *', 'select private.news_ask()');
    perform cron.schedule('actualites-lire', '7,22,37,52 * * * *', 'select private.news_read()');
  end if;
end $$;
