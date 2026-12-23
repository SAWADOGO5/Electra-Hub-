-- VELORA est réservé aux personnes de 18 ans ou plus (13 ans auparavant).
create or replace function public.complete_profile(
  p_username text, p_display_name text, p_birth_date date, p_country text, p_language text
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_username is null then
    raise exception 'username_required' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_display_name, ''))) = 0 then
    raise exception 'display_name_required' using errcode = 'P0001';
  end if;
  if p_birth_date is null or p_birth_date > (current_date - interval '18 years') then
    raise exception 'too_young' using errcode = 'P0001';
  end if;
  insert into public.profile_private (user_id, birth_date) values (auth.uid(), p_birth_date)
    on conflict (user_id) do nothing;
  update public.profiles
  set username = p_username, display_name = btrim(p_display_name), country = p_country, language = p_language
  where id = auth.uid();
end $$;
