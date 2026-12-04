-- 27 · Push στον αθλητή πριν λήξει η συνδρομή του
-- Κάθε πρωί (pg_cron) καλείται η Edge Function «push» με { cron: 'expiring' } και κλειδί x-cron-key.
-- Χρονική συνδρομή: όταν λήγει σε ≤3 ημέρες · πακέτο επισκέψεων: όταν μένει 1 επίσκεψη. Μία φορά ανά συνδρομή.

create extension if not exists pg_net;

create table if not exists public.sub_reminders (
  membership_id uuid not null references public.memberships(id) on delete cascade,
  kind text not null,                       -- 'end3' (λήγει σε 3 ημέρες) · 'v1' (1 επίσκεψη)
  sent_at timestamptz not null default now(),
  primary key (membership_id, kind)
);
alter table public.sub_reminders enable row level security;   -- κανένα policy: μόνο service role

-- Κλειδί για την κλήση από το pg_cron (μένει στο ιδιωτικό schema)
insert into private.app_secrets (name, value)
select 'cron_key', encode(extensions.gen_random_bytes(24), 'hex')
where not exists (select 1 from private.app_secrets where name = 'cron_key');

create or replace function public.get_cron_key()
returns text language sql stable security definer set search_path = private as $$
  select value from private.app_secrets where name = 'cron_key'
$$;
revoke execute on function public.get_cron_key() from public, anon, authenticated;
grant execute on function public.get_cron_key() to service_role;

-- Βρίσκει όσους πρέπει να ειδοποιηθούν σήμερα και τους σημειώνει (για να μη σταλεί δεύτερη φορά)
create or replace function public.expiring_reminders()
returns table (user_id uuid, gym_name text, plan_name text, kind text, end_date date)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare d date := public.local_day(now());
begin
  return query
  with cand as (
    select m.user_id, g.name gym_name, s.plan_name, s.id ms_id, s.end_date,
           case when s.kind = 'visits' and s.visits_total - s.visits_used = 1 then 'v1'
                when s.end_date between d and d + 3 then 'end3' end kind
    from memberships s
    join gym_members m on m.id = s.member_id and m.status = 'active' and m.user_id is not null
    join gyms g on g.id = s.gym_id and g.status = 'active'
    where s.status = 'active' and s.start_date <= d
      and ((s.end_date between d and d + 3) or (s.kind = 'visits' and s.visits_total - s.visits_used = 1))
      -- όχι αν έχει ήδη ανανεώσει (νεότερη συνδρομή)
      and not exists (select 1 from memberships n where n.member_id = s.member_id and n.id <> s.id
                      and n.status <> 'cancelled' and n.start_date > s.start_date)
  ), ins as (
    insert into sub_reminders (membership_id, kind)
    select c.ms_id, c.kind from cand c where c.kind is not null
    on conflict do nothing
    returning membership_id, sub_reminders.kind
  )
  select c.user_id, c.gym_name, c.plan_name, c.kind, c.end_date
  from cand c join ins i on i.membership_id = c.ms_id and i.kind = c.kind;
end $$;
revoke execute on function public.expiring_reminders() from public, anon, authenticated;
grant execute on function public.expiring_reminders() to service_role;

-- Κάθε μέρα 07:00 UTC (09:00 ώρα Ελλάδας τον χειμώνα, 10:00 το καλοκαίρι)
select cron.unschedule('sub_expiring_push') where exists (select 1 from cron.job where jobname = 'sub_expiring_push');
select cron.schedule('sub_expiring_push', '0 7 * * *', $cron$
  select net.http_post(
    url := 'https://zxmjedbxvgunxkftkxjw.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select value from private.app_secrets where name = 'cron_key')),
    body := '{"cron":"expiring"}'::jsonb)
$cron$);
