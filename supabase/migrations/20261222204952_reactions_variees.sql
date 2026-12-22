-- =============================================================================
-- VELORA : plus de réactions, et leur détail sous chaque publication.
-- « add value » ajoute sans toucher aux réactions déjà données.
-- =============================================================================
alter type public.reaction_type add value if not exists 'like';
alter type public.reaction_type add value if not exists 'care';
alter type public.reaction_type add value if not exists 'fire';
alter type public.reaction_type add value if not exists 'party';
alter type public.reaction_type add value if not exists 'thanks';
alter type public.reaction_type add value if not exists 'support';
alter type public.reaction_type add value if not exists 'angry';

-- Colonne calculée : {"love": 3, "fire": 1}. Des totaux, jamais les noms.
create function public.reaction_counts(p public.posts) returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select coalesce(jsonb_object_agg(t.type, t.total), '{}'::jsonb)
  from (select r.type, count(*) as total from public.reactions r where r.post_id = p.id group by r.type) t
$$;
revoke execute on function public.reaction_counts(public.posts) from public, anon;
grant execute on function public.reaction_counts(public.posts) to authenticated;
