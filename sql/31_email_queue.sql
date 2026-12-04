-- 31 · Ουρά email για ανακοινώσεις σε όσους δεν έχουν συσκευή με ειδοποιήσεις.
-- Φεύγουν σταδιακά (pg_cron κάθε 10′, private.app_secrets 'email_batch' ανά γύρο, προεπιλογή 4 ≈ 24/ώρα) για να μένουμε
-- κάτω από το όριο email/ώρα του Supabase Auth (30) και να περισσεύουν email για εγγραφές/κωδικούς.
create table if not exists public.email_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  gym_name text not null,
  from_name text not null,
  body text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  attempts int not null default 0,
  last_error text
);
create index if not exists email_queue_pending_idx on public.email_queue (created_at) where sent_at is null;
alter table public.email_queue enable row level security;   -- μόνο service role

-- 04/12: όριο Supabase → 100/ώρα, batch → 12 (≈72/ώρα)
insert into private.app_secrets (name, value) select 'email_batch', '12'
where not exists (select 1 from private.app_secrets where name = 'email_batch');

create or replace function public.get_email_batch()
returns int language sql stable security definer set search_path = private as $$
  select coalesce((select value::int from private.app_secrets where name = 'email_batch'), 4)
$$;
revoke execute on function public.get_email_batch() from public, anon, authenticated;
grant execute on function public.get_email_batch() to service_role;

select cron.unschedule('email_queue_send') where exists (select 1 from cron.job where jobname = 'email_queue_send');
select cron.schedule('email_queue_send', '*/10 * * * *', $cron$
  select net.http_post(
    url := 'https://zxmjedbxvgunxkftkxjw.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select value from private.app_secrets where name = 'cron_key')),
    body := '{"cron":"emails"}'::jsonb)
  where exists (select 1 from public.email_queue where sent_at is null and attempts < 3)
$cron$);
