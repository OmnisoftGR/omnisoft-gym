-- 22: Αυτόματη παρουσία ανά τμήμα · εκπρόθεσμες ακυρώσεις · τύπος μέτρησης ανά άσκηση προγράμματος
--     · προγράμματα μαθήματος (ομαδικά) για προβολή σε οθόνη

-- ---------- Τύπος μέτρησης ανά άσκηση προγράμματος (κενό = της άσκησης) ----------
alter table public.program_exercises add column if not exists metric text
  check (metric in ('reps_weight','reps','time'));

create or replace function public.suggest_progression(p_athlete uuid)
returns table (program_exercise_id uuid, program_day text, exercise_name text, sets int,
               reps_min int, reps_max int, last_date date, last_weight numeric, last_reps text,
               suggested_weight numeric, status text, reason text)
language plpgsql stable set search_path = public as $$
declare
  r record; v_last date; v_w numeric; v_allmax boolean; v_nsets int; v_fails int; v_days int;
begin
  for r in
    select pe.id, pe.exercise_id, pe.sets, pe.reps_min, pe.reps_max, pe.target_weight, pe.auto_progress,
           pr.name as day_name, e.name as ex_name, coalesce(pe.metric, e.metric_type) as metric_type,
           coalesce(nullif(pe.increment_kg, 0), nullif(e.increment_kg, 0), 2.5) as inc
    from programs pr
    join program_days d on d.program_id = pr.id
    join program_exercises pe on pe.program_day_id = d.id
    join exercises e on e.id = pe.exercise_id
    where pr.athlete_id = p_athlete and pr.active
    order by d.day_no, pe.sort_order
  loop
    program_exercise_id := r.id; program_day := r.day_name; exercise_name := r.ex_name;
    sets := r.sets; reps_min := r.reps_min; reps_max := r.reps_max;
    select ws.performed_on into v_last
    from workout_sessions ws join workout_sets s on s.session_id = ws.id
    where ws.athlete_id = p_athlete and s.exercise_id = r.exercise_id
    order by ws.performed_on desc limit 1;
    last_date := v_last;
    if v_last is not null then
      select max(s.weight), bool_and(s.reps >= coalesce(r.reps_max, r.reps_min, 0)), count(*),
             string_agg(coalesce(s.reps::text, s.seconds || '″'), '-' order by s.set_no)
        into v_w, v_allmax, v_nsets, last_reps
      from workout_sessions ws join workout_sets s on s.session_id = ws.id
      where ws.athlete_id = p_athlete and s.exercise_id = r.exercise_id and ws.performed_on = v_last;
    else
      v_w := null; last_reps := null;
    end if;
    last_weight := v_w;
    if r.metric_type <> 'reps_weight' or (v_w is null and r.target_weight is null) then
      suggested_weight := r.target_weight; status := case when v_last is null then 'new' else 'hold' end;
      reason := case when r.metric_type = 'time' then 'Στόχος χρόνου του προγράμματος' else 'Όπως στο πρόγραμμα' end;
    elsif not r.auto_progress then
      suggested_weight := coalesce(r.target_weight, v_w); status := 'fixed';
      reason := 'Σταθερά κιλά από τον προπονητή';
    elsif v_last is null then
      suggested_weight := r.target_weight; status := 'new';
      reason := 'Πρώτη φορά: κιλά του προγράμματος';
    else
      v_days := current_date - v_last;
      select count(*) into v_fails from (
        select x.failed, sum(case when x.failed then 0 else 1 end) over (order by x.d desc) as grp
        from (select ws.performed_on d, min(s.reps) < coalesce(r.reps_min, 0) as failed
              from workout_sessions ws join workout_sets s on s.session_id = ws.id
              where ws.athlete_id = p_athlete and s.exercise_id = r.exercise_id
              group by ws.performed_on) x) y where y.grp = 0;
      if v_days > 21 then
        suggested_weight := (round(v_w * 0.9 / r.inc) * r.inc)::numeric(6,1); status := 'deload';
        reason := format('Απουσία %s ημερών: λίγο πιο ελαφριά', v_days);
      elsif v_days > 10 then
        suggested_weight := v_w; status := 'hold'; reason := 'Μετά από διάλειμμα: ίδια κιλά';
      elsif v_fails >= 2 then
        suggested_weight := greatest(v_w - r.inc, 0); status := 'decrease';
        reason := format('Δύο φορές κάτω από %s επαναλήψεις: −%s κ.', r.reps_min, r.inc::float);
      elsif v_allmax and v_nsets >= r.sets then
        suggested_weight := v_w + r.inc; status := 'increase';
        reason := format('Έβγαλες όλα τα σετ: +%s κ.', r.inc::float);
      else
        suggested_weight := v_w; status := 'hold'; reason := 'Ίδια κιλά, +1 επανάληψη';
      end if;
    end if;
    return next;
  end loop;
end $$;

-- ---------- Ρυθμίσεις ----------
-- Τμήμα με αυτόματη παρουσία: όποιος κλείνει θέση μετράει ότι ήρθε (χρεώνεται η επίσκεψη)
alter table public.class_types add column if not exists auto_attend boolean not null default false;
-- Δωρεάν εκπρόθεσμες ακυρώσεις ανά μήνα (μετά χρεώνεται επίσκεψη)
alter table public.gyms add column if not exists free_late_cancels int not null default 0 check (free_late_cancels between 0 and 31);
alter table public.bookings add column if not exists late_cancel boolean not null default false;   -- ακυρώθηκε μετά το όριο ωρών
alter table public.bookings add column if not exists charged boolean not null default false;       -- χρεώθηκε επίσκεψη παρά την ακύρωση

alter table public.attendance drop constraint if exists attendance_method_check;
alter table public.attendance add constraint attendance_method_check
  check (method in ('manual','rfid','qr','nfc','workout','class','auto','late_cancel'));

-- Παρουσία που ανήκει σε μια κράτηση (ίδιο μέλος, ίδια δραστηριότητα, ίδια ημέρα)
create or replace function public._booking_attendance(b bookings, s class_sessions) returns uuid
language sql stable security definer set search_path = public as $$
  select a.id from attendance a
  where a.member_id = b.member_id and a.class_type_id = s.class_type_id
    and public.local_day(a.checked_in_at) = public.local_day(s.starts_at)
  order by a.checked_in_at limit 1;
$$;

-- ---------- Κράτηση (όπως 17) + αυτόματη παρουσία ----------
create or replace function public.book_session(p_session uuid, p_member uuid default null)
returns json language plpgsql security definer set search_path = public as $$
declare s class_sessions%rowtype; g gyms%rowtype; ct class_types%rowtype; v_member uuid; v_staff boolean; v_taken int;
        v_status text; v_id uuid; v_day date; v_ms uuid; v_lim int; b bookings%rowtype;
begin
  select * into s from class_sessions where id = p_session;
  if s.id is null or s.cancelled then raise exception 'Η ώρα δεν είναι διαθέσιμη'; end if;
  select * into g from gyms where id = s.gym_id;
  select * into ct from class_types where id = s.class_type_id;
  v_staff := public.is_gym_staff(s.gym_id);
  if p_member is not null and v_staff then
    v_member := p_member;
  else
    select id into v_member from gym_members where gym_id = s.gym_id and user_id = auth.uid() and status = 'active' limit 1;
  end if;
  if v_member is null then raise exception 'Χωρίς πρόσβαση'; end if;
  if not v_staff then
    v_day := public.local_day(s.starts_at);
    if s.starts_at < now() then raise exception 'Η ώρα έχει περάσει'; end if;
    if s.starts_at > now() + make_interval(days => g.book_ahead_days + 1) then
      raise exception 'Κρατήσεις έως % ημέρες μπροστά', g.book_ahead_days; end if;
    if g.booking_requires_sub then
      v_ms := public.valid_membership_for(v_member, v_day, s.class_type_id);
      if v_ms is null then
        if public.valid_membership(v_member, v_day) is not null then
          raise exception 'Η συνδρομή σας δεν καλύπτει: %', ct.name; end if;
        raise exception 'Χρειάζεται ενεργή συνδρομή για κράτηση';
      end if;
      select weekly_limit into v_lim from memberships where id = v_ms;
      if v_lim is not null and public.week_used(v_member, v_ms, v_day, p_session) >= v_lim then
        raise exception 'Έχετε κλείσει ήδη % φορές αυτή την εβδομάδα (όριο πακέτου)', v_lim; end if;
    end if;
  end if;
  perform 1 from class_sessions where id = p_session for update;
  select count(*) into v_taken from bookings where session_id = p_session and status in ('booked','attended') and member_id <> v_member;
  if v_taken >= s.capacity and not v_staff then raise exception 'Η ώρα είναι γεμάτη'; end if;
  v_status := 'booked';
  insert into bookings (gym_id, session_id, member_id, status)
  values (s.gym_id, p_session, v_member, v_status)
  on conflict (session_id, member_id) do update
    set status = case when bookings.status in ('booked','attended') then bookings.status else excluded.status end,
        late_cancel = false, charged = false, updated_at = now()
  returning * into b;
  -- Αυτόματη παρουσία: η κράτηση μετράει ως «ήρθε»
  if ct.auto_attend and b.status = 'booked' then
    update bookings set status = 'attended', updated_at = now() where id = b.id;
    if public._booking_attendance(b, s) is null then
      insert into attendance (gym_id, member_id, method, class_type_id, checked_in_at)
      values (s.gym_id, b.member_id, 'auto', s.class_type_id, s.starts_at);
    end if;
    b.status := 'attended';
  end if;
  return json_build_object('booking_id', b.id, 'status', b.status);
end $$;

-- ---------- Ακύρωση ----------
-- Εκπρόθεσμες ακυρώσεις του μέλους στον τρέχοντα μήνα που δεν χρεώθηκαν
create or replace function public._free_late_used(p_member uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from bookings
  where member_id = p_member and late_cancel and not charged
    and date_trunc('month', updated_at at time zone 'Europe/Athens') = date_trunc('month', now() at time zone 'Europe/Athens');
$$;

-- Πριν την ακύρωση: είναι εκπρόθεσμη; θα χρεωθεί;
create or replace function public.cancel_info(p_booking uuid)
returns json language plpgsql stable security definer set search_path = public as $$
declare b bookings%rowtype; s class_sessions%rowtype; g gyms%rowtype; v_late boolean; v_used int;
begin
  select * into b from bookings where id = p_booking;
  if b.id is null or not (public.is_gym_staff(b.gym_id) or public.is_me(b.member_id)) then raise exception 'Χωρίς πρόσβαση'; end if;
  select * into s from class_sessions where id = b.session_id;
  select * into g from gyms where id = b.gym_id;
  v_late := s.starts_at - now() < make_interval(hours => g.cancel_hours);
  v_used := public._free_late_used(b.member_id);
  return json_build_object('late', v_late, 'hours', g.cancel_hours, 'free_total', g.free_late_cancels,
    'free_left', greatest(g.free_late_cancels - v_used, 0),
    'charge', v_late and v_used >= g.free_late_cancels);
end $$;

-- p_charge: μόνο για το προσωπικό (null = χωρίς χρέωση). Για τον αθλητή αποφασίζει ο κανόνας του γυμναστηρίου.
drop function if exists public.cancel_booking(uuid);
create or replace function public.cancel_booking(p_booking uuid, p_charge boolean default null)
returns json language plpgsql security definer set search_path = public as $$
declare b bookings%rowtype; s class_sessions%rowtype; g gyms%rowtype; v_late boolean; v_charge boolean; v_att uuid;
begin
  select * into b from bookings where id = p_booking;
  if b.id is null then raise exception 'Δεν βρέθηκε η κράτηση'; end if;
  select * into s from class_sessions where id = b.session_id;
  select * into g from gyms where id = b.gym_id;
  v_late := s.starts_at - now() < make_interval(hours => g.cancel_hours);
  if public.is_gym_staff(b.gym_id) then
    v_charge := coalesce(p_charge, false);
  else
    if not public.is_me(b.member_id) then raise exception 'Χωρίς πρόσβαση'; end if;
    if s.starts_at < now() then raise exception 'Η ώρα έχει ήδη ξεκινήσει'; end if;
    v_charge := v_late and public._free_late_used(b.member_id) >= g.free_late_cancels;
  end if;
  update bookings set status = 'cancelled', late_cancel = v_late, charged = v_charge, updated_at = now() where id = b.id;
  v_att := public._booking_attendance(b, s);
  if v_charge then
    -- Χρεώνεται επίσκεψη: κρατάμε (ή γράφουμε) παρουσία
    if v_att is null then
      insert into attendance (gym_id, member_id, method, class_type_id, checked_in_at)
      values (b.gym_id, b.member_id, 'late_cancel', s.class_type_id, s.starts_at);
    else
      update attendance set method = 'late_cancel' where id = v_att and method in ('auto','class');
    end if;
  elsif v_att is not null then
    -- Δωρεάν: σβήνει η αυτόματη παρουσία (επιστρέφει η επίσκεψη). Παρουσία από προπόνηση/check-in μένει.
    delete from attendance where id = v_att and method in ('auto','class','late_cancel');
  end if;
  return json_build_object('ok', true, 'late', v_late, 'charged', v_charge);
end $$;
revoke execute on function public.cancel_booking(uuid, boolean), public.cancel_info(uuid), public._free_late_used(uuid),
  public._booking_attendance(bookings, class_sessions) from public, anon;
grant execute on function public.cancel_booking(uuid, boolean), public.cancel_info(uuid) to authenticated;

-- ---------- Προγράμματα μαθήματος (ομαδικά, για οθόνη) ----------
create table if not exists public.class_plans (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  class_type_id uuid references public.class_types(id) on delete set null,
  session_id uuid references public.class_sessions(id) on delete set null,   -- συγκεκριμένο μάθημα· κενό = πρότυπο
  name text not null,
  rounds int not null default 1 check (rounds between 1 and 50),
  round_rest int not null default 0 check (round_rest between 0 and 1800),     -- δευτ. ανάμεσα στους γύρους
  created_by uuid references public.gym_members(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists class_plans_gym on public.class_plans (gym_id);
create unique index if not exists class_plans_session on public.class_plans (session_id) where session_id is not null;

create table if not exists public.class_plan_items (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  plan_id uuid not null references public.class_plans(id) on delete cascade,
  sort_order int not null default 1,
  exercise_id uuid references public.exercises(id) on delete set null,
  title text not null,
  mode text not null default 'time' check (mode in ('time','reps')),
  seconds int check (seconds between 1 and 7200),
  reps int check (reps between 1 and 1000),
  sets int not null default 1 check (sets between 1 and 50),
  rest_sec int not null default 0 check (rest_sec between 0 and 1800),         -- ξεκούραση μετά από κάθε σετ
  notes text
);
create index if not exists class_plan_items_plan on public.class_plan_items (plan_id, sort_order);

alter table public.class_plans enable row level security;
alter table public.class_plan_items enable row level security;
drop policy if exists class_plans_select on public.class_plans;
drop policy if exists class_plans_write on public.class_plans;
drop policy if exists class_plan_items_select on public.class_plan_items;
drop policy if exists class_plan_items_write on public.class_plan_items;
create policy class_plans_select on public.class_plans for select to authenticated using (public.is_gym_member(gym_id));
create policy class_plans_write on public.class_plans for all to authenticated
  using (public.is_gym_staff(gym_id)) with check (public.is_gym_staff(gym_id));
create policy class_plan_items_select on public.class_plan_items for select to authenticated using (public.is_gym_member(gym_id));
create policy class_plan_items_write on public.class_plan_items for all to authenticated
  using (public.is_gym_staff(gym_id)) with check (public.is_gym_staff(gym_id));
grant select, insert, update, delete on public.class_plans, public.class_plan_items to authenticated;
