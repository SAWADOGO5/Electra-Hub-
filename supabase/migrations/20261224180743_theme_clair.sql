-- Thème clair (blanc et bleu) pour tous par défaut ; le noir et or devient le « mode sombre », au choix.
alter table public.profile_private drop constraint profile_private_theme_check;
alter table public.profile_private alter column theme set default 'clair';
update public.profile_private set theme = 'clair';
alter table public.profile_private add constraint profile_private_theme_check check (theme in ('clair', 'sombre'));
