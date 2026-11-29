-- Omnisoft Gym — 20: μηνύματα & ειδοποιήσεις
-- 1) Συνομιλία αθλητή ↔ γυμναστηρίου (ένα νήμα ανά μέλος) και ανακοινώσεις του προσωπικού (σε όλους / τμήμα / επιλεγμένους)
-- 2) Υποστήριξη: ιδιοκτήτες ↔ διαχείριση πλατφόρμας (προτάσεις, προβλήματα, ερωτήσεις)
-- 3) Push ειδοποιήσεις (Web Push): συνδρομές συσκευών ανά χρήστη
-- Οι εγγραφές γίνονται μόνο μέσω RPC· οι πίνακες έχουν μόνο δικαίωμα ανάγνωσης με RLS.

-- ---------- 1) Μηνύματα γυμναστηρίου ----------
create table if not exists public.gym_threads (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  member_id uuid not null references public.gym_members(id) on delete cascade,
  last_at timestamptz not null default now(),
  last_body text,
  created_at timestamptz not null default now(),
  unique (gym_id, member_id)
);
create table if not exists public.gym_messages (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  thread_id uuid references public.gym_threads(id) on delete cascade,   -- κενό = ανακοίνωση
  sender_user uuid default auth.uid(),
  sender_member uuid references public.gym_members(id) on delete set null,
  sender_name text,
  from_staff boolean not null default false,
  title text,
  body text not null check (length(body) between 1 and 4000),
  audience text,                                                       -- περιγραφή παραληπτών ανακοίνωσης
  created_at timestamptz not null default now()
);
create index if not exists gym_messages_thread_idx on public.gym_messages (thread_id, created_at);
create index if not exists gym_messages_gym_idx on public.gym_messages (gym_id, created_at desc);
create table if not exists public.msg_inbox (
  message_id uuid not null references public.gym_messages(id) on delete cascade,
  member_id uuid not null references public.gym_members(id) on delete cascade,
  read_at timestamptz,
  primary key (message_id, member_id)
);
create index if not exists msg_inbox_member_idx on public.msg_inbox (member_id) where read_at is null;

-- Το μέλος του τρέχοντος χρήστη σε ένα γυμναστήριο
create or replace function public.my_member_id(p_gym uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select id from gym_members where gym_id = p_gym and user_id = auth.uid() and status = 'active' limit 1
$$;

alter table public.gym_threads enable row level security;
alter table public.gym_messages enable row level security;
alter table public.msg_inbox enable row level security;
drop policy if exists gt_select on public.gym_threads;
create policy gt_select on public.gym_threads for select to authenticated
  using (public.is_gym_staff(gym_id) or public.is_me(member_id));
-- (βοηθητικές security definer για να μην αλληλοκαλούνται οι πολιτικές RLS)
create or replace function public.msg_for_me(p_msg uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from msg_inbox i join gym_members gm on gm.id = i.member_id
                 where i.message_id = p_msg and gm.user_id = auth.uid())
$$;
create or replace function public.msg_gym_staff(p_msg uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from gym_messages m where m.id = p_msg and public.is_gym_staff(m.gym_id))
$$;
create or replace function public.thread_is_mine(p_thread uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from gym_threads t join gym_members gm on gm.id = t.member_id where t.id = p_thread and gm.user_id = auth.uid())
$$;
drop policy if exists gm_select on public.gym_messages;
create policy gm_select on public.gym_messages for select to authenticated
  using (public.is_gym_staff(gym_id) or (thread_id is not null and public.thread_is_mine(thread_id)) or public.msg_for_me(id));
drop policy if exists mi_select on public.msg_inbox;
create policy mi_select on public.msg_inbox for select to authenticated
  using (public.is_me(member_id) or public.msg_gym_staff(message_id));
grant select on public.gym_threads, public.gym_messages, public.msg_inbox to authenticated;

-- Ανακοίνωση από το προσωπικό
-- p_target: 'athletes' (όλοι οι αθλητές) · 'all' (όλα τα μέλη) · 'session' (όσοι έχουν κλείσει την ώρα) · 'members' (επιλεγμένα)
create or replace function public.send_announcement(p_gym uuid, p_body text, p_title text default null,
  p_target text default 'athletes', p_session uuid default null, p_members uuid[] default null)
returns json language plpgsql security definer set search_path = public as $$
declare v_me gym_members%rowtype; v_id uuid; v_aud text; v_n int;
begin
  if not public.is_gym_staff(p_gym) then raise exception 'Μόνο για το προσωπικό'; end if;
  select * into v_me from gym_members where id = public.my_member_id(p_gym);
  v_aud := case p_target
    when 'all' then 'Όλα τα μέλη'
    when 'session' then (select ct.name || ' · ' || to_char(s.starts_at at time zone 'Europe/Athens', 'DD/MM HH24:MI')
                         from class_sessions s join class_types ct on ct.id = s.class_type_id where s.id = p_session and s.gym_id = p_gym)
    when 'members' then 'Επιλεγμένα μέλη'
    else 'Όλοι οι αθλητές' end;
  if v_aud is null then raise exception 'Η ώρα δεν βρέθηκε'; end if;
  insert into gym_messages (gym_id, sender_member, sender_name, from_staff, title, body, audience)
  values (p_gym, v_me.id, v_me.full_name, true, nullif(trim(p_title), ''), trim(p_body), v_aud) returning id into v_id;
  insert into msg_inbox (message_id, member_id)
  select v_id, m.id from gym_members m
  where m.gym_id = p_gym and m.status = 'active' and m.id is distinct from v_me.id
    and case p_target
      when 'all' then true
      when 'session' then exists (select 1 from bookings b where b.session_id = p_session and b.member_id = m.id and b.status in ('booked', 'attended'))
      when 'members' then m.id = any (coalesce(p_members, '{}'))
      else m.is_athlete end
  on conflict do nothing;
  get diagnostics v_n = row_count;
  return json_build_object('message_id', v_id, 'recipients', v_n);
end $$;

-- Μήνυμα σε συνομιλία. Αθλητής → στο γυμναστήριο (το βλέπει όλο το προσωπικό). Προσωπικό → στο μέλος p_member.
create or replace function public.send_thread_message(p_gym uuid, p_body text, p_member uuid default null)
returns json language plpgsql security definer set search_path = public as $$
declare v_me gym_members%rowtype; v_staff boolean := public.is_gym_staff(p_gym); v_target uuid; v_thread uuid; v_id uuid;
begin
  select * into v_me from gym_members where id = public.my_member_id(p_gym);
  if v_me.id is null and not v_staff then raise exception 'Χωρίς πρόσβαση'; end if;
  if v_staff and p_member is not null and p_member is distinct from v_me.id then v_target := p_member;
  else v_target := v_me.id; end if;
  if not exists (select 1 from gym_members where id = v_target and gym_id = p_gym) then raise exception 'Το μέλος δεν βρέθηκε'; end if;
  insert into gym_threads (gym_id, member_id) values (p_gym, v_target)
    on conflict (gym_id, member_id) do update set last_at = now() returning id into v_thread;
  insert into gym_messages (gym_id, thread_id, sender_member, sender_name, from_staff, body)
  values (p_gym, v_thread, v_me.id, coalesce(v_me.full_name, 'Γυμναστήριο'), v_target <> coalesce(v_me.id, '00000000-0000-0000-0000-000000000000'::uuid), trim(p_body))
  returning id into v_id;
  update gym_threads set last_at = now(), last_body = left(trim(p_body), 200) where id = v_thread;
  if v_target <> coalesce(v_me.id, '00000000-0000-0000-0000-000000000000'::uuid) then
    insert into msg_inbox (message_id, member_id) values (v_id, v_target) on conflict do nothing;        -- προς το μέλος
  else
    insert into msg_inbox (message_id, member_id)                                                       -- προς το προσωπικό
    select v_id, m.id from gym_members m where m.gym_id = p_gym and m.status = 'active' and (m.is_owner or m.is_coach) and m.id <> v_target
    on conflict do nothing;
  end if;
  return json_build_object('message_id', v_id, 'thread_id', v_thread);
end $$;

-- Σήμανση ως αναγνωσμένα (ένα νήμα, μία ανακοίνωση ή όλες οι ανακοινώσεις)
create or replace function public.mark_read(p_gym uuid, p_thread uuid default null, p_message uuid default null, p_announcements boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.my_member_id(p_gym);
begin
  if v_me is null then return; end if;
  update msg_inbox i set read_at = now() from gym_messages m
  where i.message_id = m.id and i.member_id = v_me and i.read_at is null and m.gym_id = p_gym
    and ((p_thread is not null and m.thread_id = p_thread) or (p_message is not null and m.id = p_message)
         or (p_announcements and m.thread_id is null));
end $$;

-- ---------- 2) Υποστήριξη (ιδιοκτήτες ↔ διαχείριση) ----------
create table if not exists public.support_threads (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  created_by uuid default auth.uid(),
  kind text not null default 'question' check (kind in ('idea', 'problem', 'question')),
  subject text not null check (length(subject) between 1 and 200),
  status text not null default 'open' check (status in ('open', 'closed')),
  last_at timestamptz not null default now(),
  last_body text,
  admin_unread boolean not null default true,
  owner_unread boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.support_threads(id) on delete cascade,
  sender uuid default auth.uid(),
  sender_name text,
  from_admin boolean not null default false,
  body text not null check (length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists support_messages_thread_idx on public.support_messages (thread_id, created_at);
alter table public.support_threads enable row level security;
alter table public.support_messages enable row level security;
drop policy if exists st_select on public.support_threads;
create policy st_select on public.support_threads for select to authenticated
  using (public.is_platform_admin() or public.is_gym_owner(gym_id));
drop policy if exists sm_select on public.support_messages;
create policy sm_select on public.support_messages for select to authenticated
  using (exists (select 1 from support_threads t where t.id = thread_id and (public.is_platform_admin() or public.is_gym_owner(t.gym_id))));
grant select on public.support_threads, public.support_messages to authenticated;

create or replace function public.support_new(p_gym uuid, p_kind text, p_subject text, p_body text)
returns json language plpgsql security definer set search_path = public as $$
declare v_t uuid; v_m uuid; v_name text;
begin
  if not public.is_gym_owner(p_gym) then raise exception 'Μόνο για ιδιοκτήτες'; end if;
  select full_name into v_name from gym_members where id = public.my_member_id(p_gym);
  insert into support_threads (gym_id, kind, subject, last_body) values (p_gym, p_kind, trim(p_subject), left(trim(p_body), 200)) returning id into v_t;
  insert into support_messages (thread_id, sender_name, body) values (v_t, v_name, trim(p_body)) returning id into v_m;
  return json_build_object('thread_id', v_t, 'message_id', v_m);
end $$;

create or replace function public.support_reply(p_thread uuid, p_body text)
returns json language plpgsql security definer set search_path = public as $$
declare t support_threads%rowtype; v_admin boolean := public.is_platform_admin(); v_m uuid; v_name text;
begin
  select * into t from support_threads where id = p_thread;
  if t.id is null or not (v_admin or public.is_gym_owner(t.gym_id)) then raise exception 'Χωρίς πρόσβαση'; end if;
  v_name := case when v_admin and not public.is_gym_owner(t.gym_id) then 'Omnisoft'
                 else (select full_name from gym_members where id = public.my_member_id(t.gym_id)) end;
  insert into support_messages (thread_id, sender_name, from_admin, body)
  values (p_thread, v_name, v_admin and not public.is_gym_owner(t.gym_id), trim(p_body)) returning id into v_m;
  update support_threads set last_at = now(), last_body = left(trim(p_body), 200), status = 'open',
    admin_unread = not (v_admin and not public.is_gym_owner(t.gym_id)), owner_unread = (v_admin and not public.is_gym_owner(t.gym_id))
  where id = p_thread;
  return json_build_object('thread_id', p_thread, 'message_id', v_m);
end $$;

create or replace function public.support_update(p_thread uuid, p_status text default null, p_read boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare t support_threads%rowtype; v_admin boolean := public.is_platform_admin();
begin
  select * into t from support_threads where id = p_thread;
  if t.id is null or not (v_admin or public.is_gym_owner(t.gym_id)) then raise exception 'Χωρίς πρόσβαση'; end if;
  update support_threads set status = coalesce(p_status, status),
    admin_unread = case when p_read and v_admin then false else admin_unread end,
    owner_unread = case when p_read and public.is_gym_owner(t.gym_id) then false else owner_unread end
  where id = p_thread;
end $$;

-- Αδιάβαστα για το καμπανάκι/μενού
create or replace function public.unread_counts(p_gym uuid default null)
returns json language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := case when p_gym is null then null else public.my_member_id(p_gym) end;
begin
  return json_build_object(
    'threads', (select count(*) from msg_inbox i join gym_messages m on m.id = i.message_id
                where i.member_id = v_me and i.read_at is null and m.thread_id is not null),
    'announcements', (select count(*) from msg_inbox i join gym_messages m on m.id = i.message_id
                      where i.member_id = v_me and i.read_at is null and m.thread_id is null),
    'support', case when p_gym is not null and public.is_gym_owner(p_gym)
                    then (select count(*) from support_threads where gym_id = p_gym and owner_unread) else 0 end,
    'admin_support', case when public.is_platform_admin() then (select count(*) from support_threads where admin_unread) else 0 end);
end $$;

-- ---------- 3) Push ειδοποιήσεις ----------
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists ps_own on public.push_subscriptions;
create policy ps_own on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
grant select on public.push_subscriptions to authenticated;

create or replace function public.save_push_sub(p_endpoint text, p_p256dh text, p_auth text, p_ua text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Απαιτείται σύνδεση'; end if;
  insert into push_subscriptions (endpoint, user_id, p256dh, auth, user_agent) values (p_endpoint, auth.uid(), p_p256dh, p_auth, p_ua)
  on conflict (endpoint) do update set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent, created_at = now();
end $$;
create or replace function public.delete_push_sub(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from push_subscriptions where endpoint = p_endpoint and user_id = auth.uid()
$$;

-- Δικαιώματα RPC
revoke execute on function public.my_member_id(uuid), public.send_announcement(uuid, text, text, text, uuid, uuid[]),
  public.send_thread_message(uuid, text, uuid), public.mark_read(uuid, uuid, uuid, boolean),
  public.support_new(uuid, text, text, text), public.support_reply(uuid, text), public.support_update(uuid, text, boolean),
  public.unread_counts(uuid), public.save_push_sub(text, text, text, text), public.delete_push_sub(text) from public, anon;
grant execute on function public.my_member_id(uuid), public.send_announcement(uuid, text, text, text, uuid, uuid[]),
  public.send_thread_message(uuid, text, uuid), public.mark_read(uuid, uuid, uuid, boolean),
  public.support_new(uuid, text, text, text), public.support_reply(uuid, text), public.support_update(uuid, text, boolean),
  public.unread_counts(uuid), public.save_push_sub(text, text, text, text), public.delete_push_sub(text) to authenticated;

-- ---------- Κλειδιά Web Push (VAPID) ----------
-- Φυλάσσονται σε ιδιωτικό schema που δεν εκτίθεται στο API· τα διαβάζει μόνο η Edge Function «push» (service role).
-- Οι τιμές ΔΕΝ μπαίνουν στο repo· εισάγονται μία φορά απευθείας στη βάση (vapid_public, vapid_private, vapid_subject).
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;
create table if not exists private.app_secrets (name text primary key, value text not null);
revoke all on private.app_secrets from public, anon, authenticated;
grant select on private.app_secrets to service_role;
create or replace function public.get_push_config()
returns json language sql stable security definer set search_path = private as $$
  select json_object_agg(name, value) from private.app_secrets where name like 'vapid_%'
$$;
revoke execute on function public.get_push_config() from public, anon, authenticated;
grant execute on function public.get_push_config() to service_role;
