-- 28 · Διορθώσεις από τον έλεγχο ασφάλειας/ταχύτητας του Supabase (advisors, 04/12/2026)

-- pg_net εκτός του public schema (οι συναρτήσεις του μένουν στο net.*)
drop extension if exists pg_net;
create extension if not exists pg_net with schema extensions;

-- Βοηθητικές συναρτήσεις των RLS: δεν χρειάζεται να τις καλεί ανώνυμος χρήστης
revoke execute on function public.msg_for_me(uuid), public.msg_gym_staff(uuid), public.thread_is_mine(uuid) from anon;

-- RLS: το auth.uid() υπολογίζεται μία φορά ανά ερώτημα και όχι ανά γραμμή
alter policy admins_self on public.platform_admins using (user_id = (select auth.uid()));
alter policy gyms_select on public.gyms using (is_platform_admin() or created_by = (select auth.uid()) or is_gym_member(id));
alter policy members_delete on public.gym_members using (is_gym_owner(gym_id) and user_id is distinct from (select auth.uid()));
alter policy members_select on public.gym_members using (is_platform_admin() or is_gym_staff(gym_id) or user_id = (select auth.uid()) or (is_coach and is_gym_member(gym_id)));

-- Indexes για τα ερωτήματα που τρέχουν συχνά (Σήμερα, Μέλη, Ταμείο, Τμήματα)
create index if not exists attendance_gym_time_idx on public.attendance (gym_id, checked_in_at);
create index if not exists attendance_class_type_idx on public.attendance (class_type_id);
create index if not exists attendance_membership_idx on public.attendance (membership_id);
create index if not exists memberships_gym_idx on public.memberships (gym_id);
create index if not exists memberships_plan_idx on public.memberships (plan_id);
create index if not exists payments_membership_idx on public.payments (membership_id);
create index if not exists programs_gym_idx on public.programs (gym_id);
create index if not exists programs_source_idx on public.programs (source_program_id);
create index if not exists programs_class_type_idx on public.programs (class_type_id);
create index if not exists workout_sessions_gym_day_idx on public.workout_sessions (gym_id, performed_on);
create index if not exists workout_sets_pex_idx on public.workout_sets (program_exercise_id);
create index if not exists program_exercises_exercise_idx on public.program_exercises (exercise_id);
create index if not exists class_types_gym_idx on public.class_types (gym_id);
create index if not exists class_slots_gym_idx on public.class_slots (gym_id);
create index if not exists class_slots_type_idx on public.class_slots (class_type_id);
create index if not exists class_sessions_slot_idx on public.class_sessions (slot_id);
create index if not exists membership_plans_gym_idx on public.membership_plans (gym_id);
create index if not exists bookings_gym_idx on public.bookings (gym_id);
create index if not exists gym_members_coach_idx on public.gym_members (coach_id);
create index if not exists gym_threads_member_idx on public.gym_threads (member_id);
