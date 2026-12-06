-- 33 · Νυχτερινό αντίγραφο ασφαλείας & push υπενθύμιση 1 ώρα πριν από την κράτηση

-- ---------- Αντίγραφο ασφαλείας ----------
-- Ιδιωτικό bucket: κανένα policy, μόνο το service role (Edge Function «backup») γράφει/διαβάζει.
insert into storage.buckets (id, name, public) values ('backups', 'backups', false)
on conflict (id) do nothing;

-- Όλοι οι πίνακες του public schema + βασικά στοιχεία λογαριασμών (χωρίς κωδικούς/μυστικά) σε ένα JSON
create or replace function public.backup_dump()
returns jsonb language plpgsql security definer set search_path = public as $$
declare t text; j json; r jsonb := '{}'::jsonb;
begin
  for t in select tablename from pg_tables where schemaname = 'public' order by tablename loop
    execute format('select coalesce(json_agg(x), ''[]'') from public.%I x', t) into j;
    r := r || jsonb_build_object(t, j);
  end loop;
  r := r || jsonb_build_object('auth_users', (select coalesce(json_agg(json_build_object('id', u.id, 'email', u.email, 'phone', u.phone,
         'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at, 'user_metadata', u.raw_user_meta_data)), '[]') from auth.users u));
  return jsonb_build_object('created_at', now(), 'version', 1, 'tables', r);
end $$;
revoke execute on function public.backup_dump() from public, anon, authenticated;
grant execute on function public.backup_dump() to service_role;

-- Κάθε νύχτα 01:30 UTC (03:30 ώρα Ελλάδας τον χειμώνα)
select cron.unschedule('db_backup') where exists (select 1 from cron.job where jobname = 'db_backup');
select cron.schedule('db_backup', '30 1 * * *', $cron$
  select net.http_post(
    url := 'https://zxmjedbxvgunxkftkxjw.supabase.co/functions/v1/backup',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select value from private.app_secrets where name = 'cron_key')),
    body := '{}'::jsonb, timeout_milliseconds := 60000)
$cron$);

-- ---------- Υπενθύμιση κράτησης ----------
create table if not exists public.class_reminders (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  sent_at timestamptz not null default now()
);
alter table public.class_reminders enable row level security;   -- κανένα policy: μόνο service role

-- Κρατήσεις που ξεκινούν σε 45–75 λεπτά και δεν έχουν ειδοποιηθεί· τις σημειώνει για να μη σταλούν δεύτερη φορά
create or replace function public.class_reminders_due()
returns table (user_id uuid, gym_name text, class_name text, starts_at timestamptz)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  return query
  with cand as (
    select b.id bid, m.user_id, g.name gym_name, ct.name class_name, cs.starts_at
    from bookings b
    join class_sessions cs on cs.id = b.session_id and not cs.cancelled
      and cs.starts_at >= now() + interval '45 minutes' and cs.starts_at < now() + interval '75 minutes'
    join class_types ct on ct.id = cs.class_type_id
    join gym_members m on m.id = b.member_id and m.status = 'active' and m.user_id is not null
    join gyms g on g.id = cs.gym_id and g.status = 'active' and coalesce((g.features ->> 'classes')::boolean, true)
    where b.status = 'booked'
  ), ins as (
    insert into class_reminders (booking_id) select c.bid from cand c
    on conflict do nothing returning booking_id
  )
  select c.user_id, c.gym_name, c.class_name, c.starts_at from cand c join ins i on i.booking_id = c.bid;
end $$;
revoke execute on function public.class_reminders_due() from public, anon, authenticated;
grant execute on function public.class_reminders_due() to service_role;

-- Κάθε 15 λεπτά, μόνο αν υπάρχει κράτηση στο παράθυρο (για να μην καλείται άσκοπα η Edge Function)
select cron.unschedule('class_reminder_push') where exists (select 1 from cron.job where jobname = 'class_reminder_push');
select cron.schedule('class_reminder_push', '*/15 * * * *', $cron$
  select net.http_post(
    url := 'https://zxmjedbxvgunxkftkxjw.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select value from private.app_secrets where name = 'cron_key')),
    body := '{"cron":"classes"}'::jsonb)
  where exists (select 1 from public.bookings b join public.class_sessions cs on cs.id = b.session_id
                where b.status = 'booked' and not cs.cancelled
                  and cs.starts_at >= now() + interval '45 minutes' and cs.starts_at < now() + interval '75 minutes'
                  and not exists (select 1 from public.class_reminders r where r.booking_id = b.id))
$cron$);
