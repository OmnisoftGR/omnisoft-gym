-- 29 · Λογαριασμοί: πρόσκληση μέλους με email, κατάσταση λογαριασμού, σύνδεση με τηλέφωνο, αποχώρηση από σχολή

alter table public.gym_members add column if not exists invited_at timestamptz;

-- Κατάσταση λογαριασμού κάθε μέλους (μόνο προσωπικό): no_email · no_account · invited (πήρε πρόσκληση, δεν μπήκε ακόμα) · active
create or replace function public.member_accounts(p_gym uuid)
returns table (member_id uuid, state text, invited_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.id,
    case when m.email is null or m.email = '' then 'no_email'
         when m.user_id is null then 'no_account'
         when u.last_sign_in_at is null then 'invited'
         else 'active' end,
    m.invited_at
  from gym_members m left join auth.users u on u.id = m.user_id
  where m.gym_id = p_gym and public.is_gym_staff(p_gym)
$$;
revoke execute on function public.member_accounts(uuid) from public, anon;
grant execute on function public.member_accounts(uuid) to authenticated;

-- Σύνδεση με κινητό: βρίσκει το email του λογαριασμού (μόνο για την Edge Function «account»).
-- Συγκρίνει τα τελευταία 10 ψηφία. Αν το κινητό αντιστοιχεί σε περισσότερους από έναν λογαριασμούς, επιστρέφει όλους (η function αρνείται).
create or replace function public.phone_login_emails(p_phone text)
returns table (email text)
language sql stable security definer set search_path = public as $$
  select distinct u.email from gym_members m join auth.users u on u.id = m.user_id
  where m.status = 'active' and length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) >= 10
    and right(regexp_replace(coalesce(m.phone, ''), '\D', '', 'g'), 10) = right(regexp_replace(p_phone, '\D', '', 'g'), 10)
$$;
revoke execute on function public.phone_login_emails(text) from public, anon, authenticated;
grant execute on function public.phone_login_emails(text) to service_role;

-- Αποχώρηση αθλητή από σχολή (διακριτικά, από το Προφίλ → Λογαριασμός). Ενημερώνει τη σχολή με μήνυμα.
create or replace function public.leave_gym(p_gym uuid, p_reason text default null)
returns json language plpgsql security definer set search_path = public as $$
declare v_me gym_members%rowtype; r json;
begin
  select * into v_me from gym_members where id = public.my_member_id(p_gym);
  if v_me.id is null then raise exception 'Χωρίς πρόσβαση'; end if;
  if v_me.is_owner or v_me.is_coach then raise exception 'Οι ιδιοκτήτες και οι προπονητές δεν αποχωρούν από εδώ'; end if;
  r := public.send_thread_message(p_gym, '👋 Αποχώρησα από τη σχολή μέσω της εφαρμογής.' ||
         coalesce(E'\nΛόγος: ' || nullif(trim(p_reason), ''), ''));
  update gym_members set status = 'inactive' where id = v_me.id;
  return r;
end $$;
revoke execute on function public.leave_gym(uuid, text) from public, anon;
grant execute on function public.leave_gym(uuid, text) to authenticated;
