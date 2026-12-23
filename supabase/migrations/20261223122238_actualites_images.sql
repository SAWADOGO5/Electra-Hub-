-- Images des actualités : l'image que le média prévoit lui-même pour les partages de son article.
-- VELORA garde seulement son adresse ; la vignette est préparée à la demande par /actualites/image.

alter table private.news_media add column images boolean not null default true; -- « false » si un média demande le retrait
alter table public.news
  add column image text check (char_length(image) <= 1000 and image ~ '^https://[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}/\S+$'),
  add column image_checked boolean not null default false;

-- Les minutes de parution dont les images restent à chercher : trois au plus à chaque passage.
create function public.news_images_due(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.check_push_secret(p_secret);
  return (select coalesce(jsonb_agg(jsonb_build_object('minute', to_char(d.published_at at time zone 'UTC', 'YYYYMMDDHH24MISS'), 'urls', d.urls)), '[]'::jsonb)
    from (select published_at, jsonb_agg(url) as urls from public.news
      where not image_checked and published_at > now() - interval '1 day'
      group by published_at order by count(*) desc, published_at desc limit 3) d);
end $$;

create function public.news_images_save(p_secret text, p_items jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  saved integer;
begin
  perform private.check_push_secret(p_secret);
  update public.news n set image_checked = true, image = case
      when i.image ~ '^https://[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}/\S+$' and char_length(i.image) <= 1000
        and i.image !~* '(logo|favicon|default|placeholder|avatar)' and i.image !~* '\.(svg|gif)($|\?)'
        -- Une image commune à plusieurs articles est l'emblème du site, pas une photo.
        and not exists (select 1 from public.news o where o.image = i.image and o.url <> n.url)
        and (select count(*) from jsonb_array_elements(p_items) x where x ->> 'image' = i.image) = 1
        and not exists (select 1 from private.news_media m where m.name = n.source and not m.images)
      then i.image end
  from (select value ->> 'url' as url, value ->> 'image' as image from jsonb_array_elements(p_items)) i
  where n.url = i.url and not n.image_checked;
  select count(*) into saved from public.news n join jsonb_array_elements(p_items) i on i.value ->> 'url' = n.url where n.image is not null;
  return saved;
end $$;
revoke all on function public.news_images_due(text), public.news_images_save(text, jsonb) from public, anon, authenticated;
grant execute on function public.news_images_due(text), public.news_images_save(text, jsonb) to service_role;

-- Les images sont demandées juste après les titres.
create or replace function private.news_read() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  feed text;
  added integer;
begin
  select r.content into feed from net._http_response r join private.news_state s on s.request_id = r.id where r.status_code = 200;
  if feed is null then
    raise warning 'actualités : pas de réponse';
    return 0;
  end if;
  added := public.news_import(feed);
  perform private.push_call('{"images": true}'::jsonb);
  return added;
end $$;
