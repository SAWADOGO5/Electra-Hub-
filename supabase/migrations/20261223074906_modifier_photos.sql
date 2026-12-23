-- Modifier les photos d'une publication : retirer, ajouter, décrire.
-- « p_media » absent : les photos ne changent pas. Sinon, c'est la nouvelle liste complète.
-- Renvoie les fichiers qui ne servent plus, à effacer du stockage.
drop function public.edit_post(uuid, text, public.post_visibility, text);
create function public.edit_post(p_id uuid, p_body text, p_visibility public.post_visibility, p_comments text, p_media jsonb default null)
returns text[] language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  p public.posts;
  new_body text := btrim(coalesce(p_body, ''));
  old_paths text[];
  new_paths text[];
  changed boolean;
begin
  select * into p from public.posts where id = p_id and author_id = me and trashed_at is null for update;
  if p.id is null then
    raise exception 'content_gone' using errcode = 'P0001';
  elsif p.removed_at is not null then
    raise exception 'post_removed' using errcode = 'P0001';
  end if;

  old_paths := array(select path from public.post_media where post_id = p_id order by position);
  if p_media is null then
    new_paths := old_paths;
  else
    if jsonb_typeof(p_media) <> 'array' or jsonb_array_length(p_media) > 4 then
      raise exception 'invalid_media' using errcode = 'P0001';
    end if;
    new_paths := array(select m.value ->> 'path' from jsonb_array_elements(p_media) with ordinality m order by m.ordinality);
    -- Une nouvelle photo doit exister, appartenir au membre et ne pas servir à une autre publication.
    if (select count(distinct x) from unnest(new_paths) x) <> cardinality(new_paths) or exists (
      select 1 from unnest(new_paths) x where x <> all (old_paths) and (
        not exists (
          select 1 from storage.objects o
          where o.bucket_id = 'post-media' and o.name = x and (storage.foldername(o.name))[1] = me::text)
        or exists (select 1 from public.post_media where path = x))
    ) then
      raise exception 'invalid_media' using errcode = 'P0001';
    end if;
  end if;
  changed := new_body <> p.body or new_paths <> old_paths;

  if new_body = '' and cardinality(new_paths) = 0 and not p.is_share and p.link_url is null then
    raise exception 'empty_post' using errcode = 'P0001';
  -- Une publicité est validée pour son texte et ses photos : ils ne changent plus ensuite.
  elsif changed and exists (
    select 1 from public.sponsorships s
    where s.post_id = p_id and (s.status in ('pending', 'awaiting_payment') or (s.status = 'active' and s.ends_at > now()))
  ) then
    raise exception 'sponsored_locked' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('edit', 30, interval '10 minutes');

  update public.posts set body = new_body, visibility = p_visibility, comments_from = p_comments,
    edited_at = case when changed then now() else edited_at end
  where id = p_id;
  if p_media is null then
    return '{}';
  end if;
  delete from public.post_media where post_id = p_id;
  insert into public.post_media (post_id, position, path, width, height, alt)
  select p_id, m.ordinality - 1, m.value ->> 'path', (m.value ->> 'width')::integer, (m.value ->> 'height')::integer, coalesce(m.value ->> 'alt', '')
  from jsonb_array_elements(p_media) with ordinality m;
  return array(select x from unnest(old_paths) x
    where x <> all (new_paths) and not exists (select 1 from public.listing_media l where l.path = x));
end $$;
revoke all on function public.edit_post(uuid, text, public.post_visibility, text, jsonb) from public, anon;
grant execute on function public.edit_post(uuid, text, public.post_visibility, text, jsonb) to authenticated;
