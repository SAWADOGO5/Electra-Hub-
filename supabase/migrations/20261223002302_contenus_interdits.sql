-- =============================================================================
-- VELORA : produits et services interdits.
--  · Annonce avec un terme sans ambiguïté (cocaïne, faux passeport…) : refusée.
--  · Annonce avec un terme à vérifier (médicament, fusil, pari…) : cachée et
--    signalée ; elle paraît seulement si la modération l'autorise.
--  · Publication, commentaire ou présentation qui semble VENDRE un tel produit :
--    signalé automatiquement. En parler reste permis (information, prévention).
--  · Les messages privés ne sont jamais analysés.
-- Un filtre de mots ne voit ni les photos ni un langage codé : les signalements
-- des membres et la modération restent indispensables.
-- =============================================================================

alter table public.reports drop constraint reports_reason_check;
alter table public.reports add constraint reports_reason_check
  check (reason in ('spam', 'harassment', 'hate', 'violence', 'nudity', 'scam', 'illegal', 'other'));
alter table public.suspensions drop constraint suspensions_reason_check;
alter table public.suspensions add constraint suspensions_reason_check
  check (reason in ('spam', 'harassment', 'hate', 'violence', 'nudity', 'scam', 'illegal', 'other'));
-- Vide = signalement automatique. Un membre ne peut toujours signaler qu'en son nom (RLS).
alter table public.reports alter column reporter_id drop not null;

-- Annonce cachée en attendant la décision de la modération.
alter table public.listings add column pending boolean not null default false;

-- 'block' = refusé, 'check' = à vérifier, vide = rien trouvé.
create function private.forbidden_level(value text) returns text
language plpgsql stable set search_path = ''
as $$
declare
  plain text := private.normalize(value);
  form text;
  found text;
begin
  -- Deux lectures : le texte tel quel, puis les chiffres mis pour des lettres (« c0caine »).
  foreach form in array array[plain, translate(plain, '01345@$', 'oieasas')] loop
    form := regexp_replace(form, '[^a-z0-9]+', ' ', 'g');
    -- « c.o.c.a.i.n.e » : les lettres isolées sont recollées.
    form := regexp_replace(form, '(?<=\m[a-z0-9]) (?=[a-z0-9]\M)', '', 'g');
    -- Un pays et une couleur, pas un trafic.
    form := regexp_replace(form, 'cote d ivoire|(couleur|blanc|robe|tissu|theme) ivoire', ' ', 'g');
    if form ~ ('\m(' ||
      -- Drogues et médicaments détournés
      'cocaine|cannabis|marijuana|hashish|haschich|haschisch|ecstasy|mdma|methamphetamines?|crystal meth|lsd|tramadol|tramol|fentanyl|'
      'ketamine|chanvre indien|captagon|champignons? hallucinogenes?|rivotril|codeine|cytotec|misoprostol|pilules? abortives?|'
      -- Armes
      'kalachnikovs?|kalashnikovs?|ak ?47|armes? a feu|firearms?|fusils? d assaut|fusils? de chasse|munitions|explosifs|'
      'grenades? (offensives?|explosives?|militaires?)|'
      -- Faux documents, argent facile, comptes volés
      'faux (passeports?|papiers|visas?|permis|diplomes?|certificats?|documents?)|fausses? cartes? d identite|'
      'fake (passports?|ids?|visas?|money|documents?)|billets noirs|wash wash|multiplication d argent|doublez votre argent|'
      '(cartes?|comptes?) (bancaires? )?(pirate|hacke|vole|clone)e?s?|'
      -- Espèces protégées, êtres humains, sexe
      'ivoire d elephants?|defenses? d elephants?|cornes? de rhinoceros|ecailles? de pangolins?|peaux? de (leopards?|lions?|guepards?|pantheres?)|'
      'organes humains|ossements humains|cranes? humains?|rein a vendre|vends? (mon|un) rein|'
      'prostitu(ee?s?|tion)|escort girls?|services? sexuels?|massages? (erotiques?|sexuels?)|pornograph[a-z]*' || ')\M') then
      return 'block';
    elsif form ~ ('\m(' ||
      'drogues?|drugs?|heroine|opium|weed|cbd|crack|stupefiants?|medicaments?|antibiotiques?|viagra|cialis|diazepam|valium|somniferes?|'
      'hormones?|produits? eclaircissants?|hydroquinone|mercure|cyanure|'
      'armes?|fusils?|pistolets?|revolvers?|munition|explosif|dynamite|guns?|machettes?|poignards?|'
      'faux billets?|fausse monnaie|contrefacons?|counterfeit|repliques?|vole(e|s|es)?|stolen|tombee? du camion|'
      'ivoire|pangolins?|perroquets?|escortes?|erotiques?|sextoys?|'
      'pirate[rsz]?|piratage|hack[a-z]*|cartes? bancaires?|cvv|comptes? (facebook|whatsapp|tiktok|instagram)|'
      'prets? d argent|prets? entre particuliers|credits? rapides?|investissements?|forex|gains? garantis?|paris? sportifs?|'
      '1xbet|melbet|casinos?|loteries?' || ')\M') then
      found := 'check';
    end if;
  end loop;
  return found;
end $$;

-- Le texte propose-t-il de vendre, ou donne-t-il un moyen de commander ?
create function private.seems_selling(value text) returns boolean
language sql stable set search_path = ''
as $$
  select private.normalize(value) ~ ('\m(vends|vendons|a vendre|en vente|dispo|disponibles?|livraison|livrons|commandez|en gros|for sale|i sell|'
    'whatsapp|telegram|fcfa|cfa)\M|\d{2}([ .-]?\d{2}){3}')
$$;

-- -----------------------------------------------------------------------------
-- Annonces
-- -----------------------------------------------------------------------------
create function private.listing_filter() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  level text;
begin
  -- Changer le prix ou la ville d'une annonce déjà autorisée ne la cache pas de nouveau.
  if tg_op = 'UPDATE' and (new.title, new.description) is not distinct from (old.title, old.description) then
    return new;
  end if;
  level := private.forbidden_level(new.title || ' ' || new.description);
  if level = 'block' then
    raise exception 'forbidden_item' using errcode = 'P0001';
  elsif level = 'check' and new.removed_at is null then
    new.pending := true;
    new.removed_at := now();
  end if;
  return new;
end $$;
create trigger listings_filter before insert or update of title, description on public.listings
  for each row execute function private.listing_filter();

-- Signalement sans auteur, une seule fois tant qu'il n'est pas traité.
create function private.report_automatically() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'listings' then
    if new.pending and not exists (select 1 from public.reports where listing_id = new.id and reporter_id is null and outcome is null) then
      insert into public.reports (listing_id, reason, details) values (new.id, 'illegal', 'Détection automatique');
    end if;
  elsif tg_table_name = 'posts' then
    if private.forbidden_level(new.body) is not null and private.seems_selling(new.body) then
      insert into public.reports (post_id, reason, details) values (new.id, 'illegal', 'Détection automatique');
    end if;
  elsif tg_table_name = 'comments' then
    if private.forbidden_level(new.body) is not null and private.seems_selling(new.body) then
      insert into public.reports (comment_id, reason, details) values (new.id, 'illegal', 'Détection automatique');
    end if;
  elsif new.bio is distinct from old.bio and private.forbidden_level(new.bio) is not null and private.seems_selling(new.bio)
    and not exists (select 1 from public.reports where profile_id = new.id and reporter_id is null and outcome is null) then
    insert into public.reports (profile_id, reason, details) values (new.id, 'illegal', 'Détection automatique');
  end if;
  return null;
end $$;
create trigger listings_report after insert or update of title, description on public.listings
  for each row execute function private.report_automatically();
create trigger posts_report after insert on public.posts
  for each row execute function private.report_automatically();
create trigger comments_report after insert on public.comments
  for each row execute function private.report_automatically();
create trigger profiles_report after update of bio on public.profiles
  for each row execute function private.report_automatically();

-- La décision de la modération règle l'attente : « rien à signaler » publie l'annonce.
create function private.settle_pending() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.listings set pending = false, removed_at = case when new.outcome = 'dismissed' then null else removed_at end
  where id = new.listing_id and pending;
  return null;
end $$;
create trigger reports_settle after update of outcome on public.reports
  for each row when (new.listing_id is not null and new.outcome is not null) execute function private.settle_pending();

revoke execute on function private.forbidden_level(text), private.seems_selling(text), private.listing_filter(),
  private.report_automatically(), private.settle_pending() from public;
