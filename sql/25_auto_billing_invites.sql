-- Omnisoft Gym — 25: αυτόματη έναρξη χρέωσης μετά τον δωρεάν μήνα, email πρόσκλησης φίλου, χωρίς όριο αθλητών

-- ---------- Πρόσκληση φίλου με email (Edge Function invite-school) ----------
alter table public.gym_referrals add column if not exists invited_at timestamptz;

-- ---------- Αυτόματη έναρξη χρέωσης ----------
-- Όταν τελειώσει ο δωρεάν μήνας (plan trial, paid_until), η σχολή περνά αυτόματα σε χρέωση (plan basic)
-- με έναρξη συνδρομής την ημέρα λήξης του δωρεάν μήνα. Σχολές με χρέωση χωρίς ημερομηνία έναρξης
-- (π.χ. δώρο «εισαγωγή δεδομένων») παίρνουν την ημέρα ενεργοποίησης. Τρέχει κάθε μέρα 00:05 UTC.
create or replace function public.auto_start_billing()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update gyms set plan = 'basic', bill_start = coalesce(bill_start, paid_until), paid_until = null
  where plan = 'trial' and status = 'active' and paid_until is not null and paid_until <= public.local_day(now());
  get diagnostics n = row_count;
  update gyms set bill_start = coalesce(approved_at::date, created_at::date)
  where plan = 'basic' and status = 'active' and bill_start is null;
  return n;
end $$;
revoke all on function public.auto_start_billing() from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.schedule('auto_start_billing', '5 0 * * *', 'select public.auto_start_billing()');

-- ---------- Demo Gym: «Δωρεάν», ποτέ χρέωση ----------
update public.gyms set plan = 'free', paid_until = null where id = '3944e4da-c52d-4c43-83cf-4bd97798c8b3';

-- ---------- Χωρίς όριο αθλητών (πρακτικά: 100.000) ----------
update public.gyms set max_athletes = 100000 where max_athletes < 100000;
alter table public.gyms alter column max_athletes set default 100000;
update public.platform_settings set default_max_athletes = 100000 where id = 1;
