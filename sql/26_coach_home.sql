-- 26 · Νέα αρχική προπονητή («Σήμερα») με μία κλήση, ρυθμιζόμενα όρια, γενέθλια, οδηγός πρώτων βημάτων

-- Όρια ανά σχολή (Ρυθμίσεις)
alter table public.gyms add column if not exists away_days int not null default 10;      -- «χάνεται» μετά από τόσες ημέρες απουσίας
alter table public.gyms add column if not exists program_weeks int not null default 4;   -- «παλιό πρόγραμμα» μετά από τόσες εβδομάδες
-- Ημερομηνία γέννησης (για τα γενέθλια)· το birth_year μένει για συμβατότητα
alter table public.gym_members add column if not exists birth_date date;

-- Το προφίλ του αθλητή με ημερομηνία γέννησης
drop function if exists public.update_my_profile(uuid, text, text, integer, integer, text, text);
create or replace function public.update_my_profile(p_member uuid, p_full_name text, p_phone text, p_birth_year integer,
  p_height_cm integer, p_goal text, p_athlete_notes text, p_birth_date date default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_me(p_member) then raise exception 'not allowed'; end if;
  update gym_members set
    full_name = coalesce(nullif(trim(p_full_name), ''), full_name),
    phone = nullif(trim(p_phone), ''),
    birth_date = p_birth_date,
    birth_year = coalesce(extract(year from p_birth_date)::int, p_birth_year),
    height_cm = p_height_cm,
    goal = nullif(trim(p_goal), ''),
    athlete_notes = nullif(trim(p_athlete_notes), '')
  where id = p_member;
end $$;
revoke execute on function public.update_my_profile(uuid, text, text, integer, integer, text, text, date) from public, anon;
grant execute on function public.update_my_profile(uuid, text, text, integer, integer, text, text, date) to authenticated;

-- Όλα τα δεδομένα της «Σήμερα» σε μία κλήση. Τρέχει με τα δικαιώματα του χρήστη (RLS).
-- Τα «Δυσκολεύονται» (athlete_flags) έρχονται χωριστά γιατί είναι το πιο αργό κομμάτι.
create or replace function public.coach_home(p_gym uuid)
returns json language plpgsql set search_path = public as $$
declare
  d date := public.local_day(now());
  d0 timestamptz := (public.local_day(now())::timestamp at time zone 'Europe/Athens');
  own boolean := public.is_gym_owner(p_gym);
  g record; r json;
begin
  if not public.is_gym_staff(p_gym) then raise exception 'Χωρίς πρόσβαση'; end if;
  select coalesce(away_days, 10) away_days, coalesce(expiring_days, 7) expiring_days, coalesce(program_weeks, 4) program_weeks,
         logo_url, phone, address into g from gyms where id = p_gym;

  with ses as materialized (select * from public.sessions_for(p_gym, d, d + 6)),
  ath as (select athlete_id, full_name, days_absent, active_programs, to_renew, programs
               from v_athlete_status where gym_id = p_gym),
  -- Επόμενο τμήμα ανά δραστηριότητα (επόμενες 7 ημέρες) με τις κρατήσεις του
  nxt as (select distinct on (s.class_type_id) s.* from ses s
          where not s.cancelled and s.ends_at > now() and (s.kind = 'group' or s.booked > 0)
          order by s.class_type_id, s.starts_at),
  bal as (select x.member_id, sum(x.v) b from (
            select member_id, price v from memberships where gym_id = p_gym and status <> 'cancelled'
            union all select member_id, -amount from payments where gym_id = p_gym) x group by x.member_id)
  select json_build_object(
    'settings', json_build_object('away_days', g.away_days, 'expiring_days', g.expiring_days, 'program_weeks', g.program_weeks),
    'rows', coalesce((select json_agg(a order by a.full_name) from ath a), '[]'),
    'subs', coalesce((select json_agg(s) from public.sub_status(p_gym) s), '[]'),
    'debts', case when own then coalesce((select json_agg(json_build_object('member_id', b.member_id, 'amount', round(b.b, 2)))
               from bal b join gym_members m on m.id = b.member_id and m.status = 'active' where b.b > 0.009), '[]') end,
    'today', coalesce((select json_agg(s order by s.starts_at) from ses s
               where public.local_day(s.starts_at) = d and not s.cancelled and (s.booked > 0 or s.kind = 'group')), '[]'),
    'next', coalesce((select json_agg(json_build_object('ses', row_to_json(n), 'people',
               coalesce((select json_agg(json_build_object('member_id', b.member_id, 'name', m.full_name, 'status', b.status) order by m.full_name)
                 from bookings b join gym_members m on m.id = b.member_id
                 where b.session_id = n.session_id and b.status in ('booked', 'attended', 'no_show')), '[]')) order by n.starts_at) from nxt n), '[]'),
    -- Πληρότητα 7 ημερών ανά δραστηριότητα (μόνο ομαδικά)
    'week', coalesce((select json_agg(w order by w.name) from (
               select s.class_type_id, s.name, s.color, count(*)::int n, sum(s.booked)::int booked, sum(s.capacity)::int capacity,
                 count(*) filter (where s.booked >= s.capacity)::int full_n, count(*) filter (where s.booked = 0)::int empty_n
               from ses s where not s.cancelled and s.kind = 'group' and s.capacity > 0 group by 1, 2, 3) w), '[]'),
    'came', (select count(distinct member_id)::int from attendance where gym_id = p_gym and checked_in_at >= d0 and checked_in_at < d0 + interval '1 day'),
    'income', case when own then (select coalesce(sum(amount), 0) from payments where gym_id = p_gym and paid_on >= date_trunc('month', d)::date) end,
    'prog_att', coalesce((select json_agg(distinct a.member_id) from attendance a join class_types ct on ct.id = a.class_type_id
               where a.gym_id = p_gym and ct.has_program and a.checked_in_at >= now() - interval '28 days'), '[]'),
    'old_prog', coalesce((select json_agg(json_build_object('athlete_id', p.athlete_id, 'since', p.since)) from (
               select athlete_id, max(coalesce(start_date, created_at::date)) since from programs
               where gym_id = p_gym and active and athlete_id is not null group by athlete_id) p
               where p.since < d - g.program_weeks * 7), '[]'),
    -- Αξιολογήσεις 7 ημερών: πόνος, πολύ δύσκολη, κούραση (η πιο πρόσφατη ανά αθλητή)
    'feedback', coalesce((select json_agg(f order by f.performed_on desc) from (
               select distinct on (w.athlete_id) w.athlete_id, w.performed_on, w.feel, w.tags, w.pain_areas, w.notes
               from workout_sessions w join gym_members m on m.id = w.athlete_id and m.status = 'active'
               where w.gym_id = p_gym and w.performed_on >= d - 7
                 and (w.feel >= 5 or w.tags && array['pain', 'tired'])
               order by w.athlete_id, w.performed_on desc, w.created_at desc) f), '[]'),
    'birthdays', coalesce((select json_agg(json_build_object('member_id', m.id, 'name', m.full_name, 'in_days', k,
               'age', extract(year from age(d + k, m.birth_date))::int) order by k, m.full_name)
               from gym_members m cross join generate_series(0, 6) k
               where m.gym_id = p_gym and m.status = 'active' and m.birth_date is not null
                 and to_char(m.birth_date, 'MMDD') = to_char(d + k, 'MMDD')), '[]'),
    -- Οδηγός πρώτων βημάτων (μόνο ιδιοκτήτης)
    'setup', case when own then json_build_object(
               'info', g.phone is not null or g.address is not null or g.logo_url is not null,
               'activities', exists (select 1 from class_types where gym_id = p_gym and active),
               'slots', exists (select 1 from class_slots where gym_id = p_gym),
               'plans', exists (select 1 from membership_plans where gym_id = p_gym),
               'athletes', (select count(*)::int from gym_members where gym_id = p_gym and is_athlete and not is_owner and not is_coach and status = 'active'),
               'linked', (select count(*)::int from gym_members where gym_id = p_gym and is_athlete and not is_owner and not is_coach and user_id is not null),
               'first_att', exists (select 1 from attendance where gym_id = p_gym)) end
  ) into r;
  return r;
end $$;
revoke execute on function public.coach_home(uuid) from public, anon;
grant execute on function public.coach_home(uuid) to authenticated;
