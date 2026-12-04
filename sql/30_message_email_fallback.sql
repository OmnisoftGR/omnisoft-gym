-- 30 · Email για νέο μήνυμα συνομιλίας σε όσους δεν έχουν συσκευή με ειδοποιήσεις (μία φορά ανά συνομιλία ανά 2 ώρες)
-- Το στέλνει η Edge Function «push» μέσω Supabase Auth (πρότυπο Magic Link με notify_*), άρα από το SMTP της εφαρμογής.
create table if not exists public.msg_email_log (
  user_id uuid not null,
  thread_id uuid not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, thread_id)
);
alter table public.msg_email_log enable row level security;   -- μόνο service role
