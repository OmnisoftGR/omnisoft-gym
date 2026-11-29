-- Omnisoft Gym — 18: προετοιμασία για το πρώτο πραγματικό γυμναστήριο
-- 1) Αφαίρεση «ύφους λεκτικών» (σοβαρό / τσαχπινιάρικο): μένει μόνο το κανονικό κείμενο
-- 2) Χρέωση ανά περίοδο συνδρομής (από την ημέρα έναρξης), με ανώτατο όριο
-- 3) Αποδοχή πολιτικής απορρήτου (GDPR) ανά χρήστη

-- ---------- 1) Ύφος λεκτικών: καταργείται ----------
create or replace function public.tg_gym_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_platform_admin()
     and (new.status is distinct from old.status or new.approved_at is distinct from old.approved_at
          or new.plan is distinct from old.plan or new.max_athletes is distinct from old.max_athletes
          or new.paid_until is distinct from old.paid_until or new.admin_notes is distinct from old.admin_notes
          or new.bill_min_fee is distinct from old.bill_min_fee or new.bill_included is distinct from old.bill_included
          or new.bill_per_athlete is distinct from old.bill_per_athlete or new.bill_cap is distinct from old.bill_cap
          or new.bill_start is distinct from old.bill_start
          or new.primary_color is distinct from old.primary_color or new.secondary_color is distinct from old.secondary_color) then
    raise exception 'Αυτά τα στοιχεία αλλάζουν μόνο από τη διαχείριση';
  end if;
  return new;
end $$;

-- ---------- 2) Χρέωση ----------
alter table public.platform_settings add column if not exists bill_cap numeric(8,2) not null default 129;
alter table public.gyms add column if not exists bill_cap numeric(8,2);     -- κενό = τιμή πλατφόρμας, 0 = χωρίς όριο
alter table public.gyms add column if not exists bill_start date;           -- έναρξη συνδρομής· κενό = ημέρα έγκρισης

-- (η στήλη tone φεύγει αφού το trigger δεν την αναφέρει πια)
alter table public.gyms drop column if exists tone;

-- Νέες προεπιλογές πλατφόρμας: 15 € πάγιο + 0,90 € ανά ενεργό αθλητή, όριο 129 €
update public.platform_settings set bill_min_fee = 15, bill_included = 0, bill_per_athlete = 0.90, bill_cap = 129 where id = 1;
alter table public.platform_settings alter column bill_min_fee set default 15;
alter table public.platform_settings alter column bill_included set default 0;
alter table public.platform_settings alter column bill_per_athlete set default 0.90;

drop function if exists public.billing_month(date, uuid);

-- Περίοδος χρέωσης που περιέχει την ημέρα p_ref, για κάθε γυμναστήριο.
-- Περίοδος = από την ημέρα έναρξης της συνδρομής, ανά μήνα (π.χ. 12/1 – 11/2).
-- Ενεργός αθλητής = τουλάχιστον μία παρουσία μέσα στην περίοδο (και η προπόνηση γράφει παρουσία).
-- Ποσό = πάγιο + (ενεργοί − περιλαμβανόμενοι) × τιμή, έως το ανώτατο όριο. Δοκιμαστικό/Δωρεάν = 0.
create or replace function public.billing_period(p_ref date default null, p_gym uuid default null)
returns table (gym_id uuid, gym_name text, plan text, status text, period_from date, period_to date,
               active_athletes int, min_fee numeric, included int, per_athlete numeric, cap numeric,
               extra_athletes int, gross numeric, amount numeric)
language plpgsql stable security definer set search_path = public as $$
declare ps platform_settings%rowtype; v_ref date := coalesce(p_ref, public.local_day(now()));
begin
  if not public.is_platform_admin() and (p_gym is null or not public.is_gym_owner(p_gym)) then
    raise exception 'Χωρίς πρόσβαση'; end if;
  select * into ps from platform_settings where id = 1;
  return query
  with g0 as (
    select g.*, coalesce(g.bill_start, g.approved_at::date, g.created_at::date) as anchor
    from gyms g where (p_gym is null or g.id = p_gym) and g.status <> 'pending'),
  g1 as (
    select g0.*, (g0.anchor + make_interval(months => n.k))::date as pf, (g0.anchor + make_interval(months => n.k + 1))::date as pt
    from g0, lateral (select greatest(0, (extract(year from age(v_ref, g0.anchor)) * 12 + extract(month from age(v_ref, g0.anchor)))::int) as k) n),
  act as (
    select g1.id, count(distinct a.member_id)::int as n
    from g1 join attendance a on a.gym_id = g1.id
      and public.local_day(a.checked_in_at) >= g1.pf and public.local_day(a.checked_in_at) < g1.pt
    join gym_members m on m.id = a.member_id and m.is_athlete
    group by g1.id),
  calc as (
    select g1.id, g1.name, g1.plan, g1.status, g1.pf, g1.pt, coalesce(act.n, 0) as n,
           coalesce(g1.bill_min_fee, ps.bill_min_fee) as mf, coalesce(g1.bill_included, ps.bill_included) as inc,
           coalesce(g1.bill_per_athlete, ps.bill_per_athlete) as pa, coalesce(g1.bill_cap, ps.bill_cap) as cp
    from g1 left join act on act.id = g1.id)
  select c.id, c.name, c.plan, c.status, c.pf, c.pt, c.n, c.mf, c.inc, c.pa, c.cp,
         greatest(0, c.n - c.inc),
         round(c.mf + greatest(0, c.n - c.inc) * c.pa, 2),
         case when c.plan in ('trial', 'free') then 0::numeric
              when c.cp > 0 then round(least(c.mf + greatest(0, c.n - c.inc) * c.pa, c.cp), 2)
              else round(c.mf + greatest(0, c.n - c.inc) * c.pa, 2) end
  from calc c order by c.name;
end $$;
revoke execute on function public.billing_period(date, uuid) from public, anon;
grant execute on function public.billing_period(date, uuid) to authenticated;

-- ---------- 3) Πολιτική απορρήτου ----------
create table if not exists public.user_consents (
  user_id uuid primary key references auth.users(id) on delete cascade,
  privacy_version text not null,
  accepted_at timestamptz not null default now()
);
alter table public.user_consents enable row level security;
drop policy if exists uc_select on public.user_consents;
create policy uc_select on public.user_consents for select to authenticated
  using (user_id = (select auth.uid()) or public.is_platform_admin());
grant select on public.user_consents to authenticated;

create or replace function public.accept_privacy(p_version text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Απαιτείται σύνδεση'; end if;
  insert into user_consents (user_id, privacy_version, accepted_at) values (auth.uid(), p_version, now())
  on conflict (user_id) do update set privacy_version = excluded.privacy_version, accepted_at = now();
end $$;
revoke execute on function public.accept_privacy(text) from public, anon;
grant execute on function public.accept_privacy(text) to authenticated;

-- ---------- Μικρές διορθώσεις ασφαλείας ----------
revoke execute on function public.tg_bw_gym() from public, anon, authenticated;
alter function public.local_day set search_path = public;
alter function public.covers set search_path = public;
