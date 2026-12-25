-- Produits favoris, et pages publiques des boutiques que Google peut lire.

-- 1. Favoris du Marché : chacun ne voit que les siens. ---------------------------------
create table public.listing_saves (
  user_id uuid not null references public.profiles (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);
create index listing_saves_recent_idx on public.listing_saves (user_id, created_at desc, listing_id desc);
create index listing_saves_listing_idx on public.listing_saves (listing_id);
alter table public.listing_saves enable row level security;
create policy "voir ses favoris" on public.listing_saves for select to authenticated using (user_id = (select auth.uid()));
-- « exists » passe par la RLS de « listings » : on ne garde qu'un article que l'on peut voir.
create policy "garder un article visible" on public.listing_saves for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.listings l where l.id = listing_id));
create policy "retirer un favori" on public.listing_saves for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.listing_saves from anon, authenticated;
grant select, delete on public.listing_saves to authenticated;
grant insert (user_id, listing_id) on public.listing_saves to authenticated;
create trigger listing_saves_rate before insert on public.listing_saves
  for each row execute function private.rate_limit_trigger('listing_save', '300', '10 minutes');
create trigger listing_saves_suspended before insert on public.listing_saves
  for each row execute function private.refuse_suspended();

-- 2. Boutique visible sur Internet : seulement si le vendeur l'a choisi. ----------------
alter table public.pages add column on_web boolean not null default false;
grant update (on_web) on public.pages to authenticated;
select private.patch_function('public.open_shop(uuid,jsonb)', array[
  ['is_shop, city, address, hours, delivery)', 'is_shop, city, address, hours, delivery, on_web)'],
  ['btrim(coalesce(row_in.hours, '''')), btrim(coalesce(row_in.delivery, '''')))', 'btrim(coalesce(row_in.hours, '''')), btrim(coalesce(row_in.delivery, '''')), coalesce(row_in.on_web, false))'],
  ['delivery = btrim(coalesce(row_in.delivery, ''''))', 'delivery = btrim(coalesce(row_in.delivery, '''')), on_web = coalesce(row_in.on_web, false)']]);

-- Seule règle de ce qu'un visiteur sans compte peut voir.
create function private.shop_on_web(p_shop uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.pages p where p.id = p_shop and p.is_shop and p.on_web and p.removed_at is null
    and not private.is_suspended(p.owner_id) and private.shop_open(p.owner_id))
$$;
create function private.listing_on_web(l public.listings) returns boolean
language sql stable security definer set search_path = ''
as $$
  select l.page_id is not null and l.sold_at is null and l.removed_at is null and not l.pending
    and private.shop_on_web(l.page_id) and private.listing_open(l.page_id, l.seller_id, l.source_id)
$$;
create function private.web_card(l public.listings) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', l.id, 'title', l.title, 'price', l.price, 'currency', l.currency, 'tiers', l.tiers, 'min_quantity', l.min_quantity,
    'stock', l.stock, 'city', l.city, 'photos', coalesce((select jsonb_agg(jsonb_build_object('path', m.path, 'width', m.width, 'height', m.height)
      order by m.position) from public.listing_media m where m.listing_id = l.id), '[]'))
$$;
revoke all on function private.shop_on_web(uuid), private.listing_on_web(public.listings), private.web_card(public.listings) from public, anon, authenticated;

-- Le propriétaire (nom, compte) n'est jamais renvoyé : seulement ce que la boutique affiche.
create function public.web_shop(p_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', p.id, 'name', p.name, 'bio', p.bio, 'avatar_path', p.avatar_path, 'country', p.country, 'city', p.city,
    'address', p.address, 'hours', p.hours, 'delivery', p.delivery,
    'products', coalesce((select jsonb_agg(private.web_card(x.l) order by (x.l).created_at desc) from
      (select l from public.listings l where l.page_id = p.id and private.listing_on_web(l) order by l.created_at desc limit 60) x), '[]'))
  from public.pages p where p.id = p_id and private.shop_on_web(p.id)
$$;
create function public.web_product(p_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select private.web_card(l) || jsonb_build_object('description', l.description, 'category', l.category, 'condition', l.condition, 'country', l.country,
    'shop', jsonb_build_object('id', p.id, 'name', p.name, 'avatar_path', p.avatar_path, 'delivery', p.delivery))
  from public.listings l join public.pages p on p.id = l.page_id where l.id = p_id and private.listing_on_web(l)
$$;
create function public.web_shops() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(s)), '[]') from
    (select p.id, p.name, p.bio, p.avatar_path, p.city, p.country from public.pages p where p.is_shop and p.on_web and private.shop_on_web(p.id)
     order by p.created_at desc limit 200) s
$$;
-- Pour le plan du site : les adresses que Google peut visiter.
create function public.web_index() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'shops', coalesce((select jsonb_agg(s.id) from (select p.id from public.pages p where p.is_shop and p.on_web and private.shop_on_web(p.id)
      order by p.created_at desc limit 5000) s), '[]'),
    'products', coalesce((select jsonb_agg(x.id) from (select l.id from public.listings l join public.pages p on p.id = l.page_id
      where p.on_web and private.listing_on_web(l) order by l.created_at desc limit 40000) x), '[]'))
$$;
create function public.is_web_photo(p_path text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.listing_media m join public.listings l on l.id = m.listing_id where m.path = p_path and private.listing_on_web(l))
$$;
revoke all on function public.web_shop(uuid), public.web_product(uuid), public.web_shops(), public.web_index(), public.is_web_photo(text) from public;
grant execute on function public.web_shop(uuid), public.web_product(uuid), public.web_shops(), public.web_index(), public.is_web_photo(text) to anon, authenticated;
create policy "velora photos des boutiques publiques" on storage.objects for select to anon
  using (bucket_id = 'post-media' and public.is_web_photo(name));
