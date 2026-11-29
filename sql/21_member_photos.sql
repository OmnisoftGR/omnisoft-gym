-- 21: Φωτογραφία μέλους (Supabase Storage, bucket "photos")
alter table public.gym_members add column if not exists photo_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = excluded.allowed_mime_types;

-- Διαδρομή: <gym_id>/<member_id>/<τυχαίο>.jpg — ανεβάζει ο ίδιος ο αθλητής ή το προσωπικό του γυμναστηρίου
create or replace function public.can_edit_member_photo(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from gym_members m
    where m.gym_id::text = split_part(p_name, '/', 1) and m.id::text = split_part(p_name, '/', 2)
      and (m.user_id = auth.uid() or is_gym_staff(m.gym_id)));
$$;
revoke all on function public.can_edit_member_photo(text) from public, anon;
grant execute on function public.can_edit_member_photo(text) to authenticated;

drop policy if exists photos_insert on storage.objects;
drop policy if exists photos_update on storage.objects;
drop policy if exists photos_delete on storage.objects;
create policy photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and public.can_edit_member_photo(name));
create policy photos_update on storage.objects for update to authenticated
  using (bucket_id = 'photos' and public.can_edit_member_photo(name));
create policy photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and public.can_edit_member_photo(name));

create or replace function public.set_member_photo(p_member uuid, p_url text)
returns void language plpgsql security definer set search_path = public as $$
declare m gym_members;
begin
  select * into m from gym_members where id = p_member;
  if m.id is null or not (m.user_id = auth.uid() or is_gym_staff(m.gym_id)) then raise exception 'Δεν επιτρέπεται'; end if;
  if p_url is not null and p_url !~ ('^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/photos/' || m.gym_id || '/' || m.id || '/') then
    raise exception 'Μη έγκυρη φωτογραφία'; end if;
  update gym_members set photo_url = p_url where id = p_member;
end $$;
revoke all on function public.set_member_photo(uuid, text) from public, anon;
grant execute on function public.set_member_photo(uuid, text) to authenticated;
