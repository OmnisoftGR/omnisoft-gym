-- 34 · Λογότυπο σχολής: ανέβασμα από το κινητό στο bucket photos, φάκελος <gym_id>/brand/ (μόνο ιδιοκτήτης)
create or replace function public.can_edit_gym_file(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from gyms g where g.id::text = split_part(p_name, '/', 1)
    and ((split_part(p_name, '/', 2) = 'products' and public.is_gym_staff(g.id))
      or (split_part(p_name, '/', 2) = 'brand' and public.is_gym_owner(g.id))));
$$;
