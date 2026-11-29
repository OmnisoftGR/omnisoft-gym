-- Omnisoft Gym — 19: εγγραφή αθλητή με QR του γυμναστηρίου
-- Κάθε γυμναστήριο έχει κωδικό εγγραφής. Ο σύνδεσμος/QR ανοίγει την εφαρμογή με ?join=<κωδικός>:
-- ο αθλητής φτιάχνει λογαριασμό (ή συνδέεται) και γίνεται αυτόματα μέλος (αθλητής) του γυμναστηρίου.

alter table public.gyms add column if not exists join_code text;
alter table public.gyms add column if not exists join_enabled boolean not null default true;
update public.gyms set join_code = substr(md5(random()::text || clock_timestamp()::text || id::text), 1, 10) where join_code is null;
alter table public.gyms alter column join_code set default substr(md5(random()::text || clock_timestamp()::text), 1, 10);
create unique index if not exists gyms_join_code_key on public.gyms (join_code);

-- Δημόσια πληροφορία για την οθόνη εγγραφής: μόνο όνομα, λογότυπο, χρώμα
create or replace function public.gym_join_info(p_code text)
returns table (gym_name text, logo_url text, primary_color text)
language sql stable security definer set search_path = public as $$
  select g.name, g.logo_url, g.primary_color from gyms g
  where g.join_code = p_code and g.join_enabled and g.status = 'active'
$$;
revoke execute on function public.gym_join_info(text) from public;
grant execute on function public.gym_join_info(text) to anon, authenticated;

-- Ο συνδεδεμένος χρήστης γίνεται αθλητής του γυμναστηρίου (αν είναι ήδη μέλος, απλώς επιστρέφει)
create or replace function public.join_gym(p_code text, p_full_name text default null, p_phone text default null)
returns json language plpgsql security definer set search_path = public as $$
declare g gyms%rowtype; u auth.users%rowtype; v_id uuid; v_name text;
begin
  if auth.uid() is null then raise exception 'Απαιτείται σύνδεση'; end if;
  select * into g from gyms where join_code = p_code and join_enabled and status = 'active';
  if g.id is null then raise exception 'Ο σύνδεσμος εγγραφής δεν ισχύει πια. Ζητήστε νέο από το γυμναστήριο.'; end if;
  select * into u from auth.users where id = auth.uid();
  select id into v_id from gym_members where gym_id = g.id and (user_id = u.id or email = lower(u.email)) limit 1;
  if v_id is not null then
    update gym_members set status = 'active' where id = v_id and status <> 'active';
    return json_build_object('gym_id', g.id, 'gym_name', g.name, 'member_id', v_id, 'new', false);
  end if;
  v_name := coalesce(nullif(trim(p_full_name), ''), nullif(trim(u.raw_user_meta_data->>'full_name'), ''), split_part(u.email, '@', 1));
  insert into gym_members (gym_id, email, full_name, phone, is_athlete)
  values (g.id, lower(u.email), v_name, coalesce(nullif(trim(p_phone), ''), nullif(trim(u.raw_user_meta_data->>'phone'), '')), true)
  returning id into v_id;
  return json_build_object('gym_id', g.id, 'gym_name', g.name, 'member_id', v_id, 'new', true);
end $$;
revoke execute on function public.join_gym(text, text, text) from public, anon;
grant execute on function public.join_gym(text, text, text) to authenticated;

-- Νέος κωδικός (ο παλιός σύνδεσμος/QR σταματά να ισχύει) — μόνο ο ιδιοκτήτης
create or replace function public.rotate_join_code(p_gym uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if not public.is_gym_owner(p_gym) and not public.is_platform_admin() then raise exception 'Μόνο ο ιδιοκτήτης'; end if;
  v := substr(md5(random()::text || clock_timestamp()::text || p_gym::text), 1, 10);
  update gyms set join_code = v where id = p_gym;
  return v;
end $$;
revoke execute on function public.rotate_join_code(uuid) from public, anon;
grant execute on function public.rotate_join_code(uuid) to authenticated;
