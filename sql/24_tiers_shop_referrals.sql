-- Omnisoft Gym — 24: πακέτα εφαρμογής (Μικρό/Μεσαίο/Pro), διακόπτες δυνατοτήτων,
--                    βιτρίνα προϊόντων, συστάσεις σχολής σε σχολή, νέα τιμολόγηση

-- =====================================================================
-- 1) Πακέτο εφαρμογής (tier) και διακόπτες δυνατοτήτων
-- =====================================================================
-- tier: τι περιλαμβάνει η συνδρομή. plan (trial/basic/free): αν χρεώνεται.
alter table public.gyms add column if not exists tier text not null default 'pro'
  check (tier in ('small', 'medium', 'pro'));
-- Ο ιδιοκτήτης απενεργοποιεί δυνατότητες του πακέτου του: {"shop": false, ...}
alter table public.gyms add column if not exists features jsonb not null default '{}'::jsonb;
-- Δώρο εγγραφής: 1 μήνας δωρεάν ή δωρεάν εισαγωγή δεδομένων
alter table public.gyms add column if not exists welcome_offer text check (welcome_offer in ('month', 'import'));
-- Κωδικός σύστασης (σύνδεσμος πρόσκλησης άλλης σχολής)
alter table public.gyms add column if not exists ref_code text;
update public.gyms set ref_code = upper(substr(md5(random()::text || clock_timestamp()::text || id::text), 1, 8)) where ref_code is null;
alter table public.gyms alter column ref_code set default upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
create unique index if not exists gyms_ref_code_key on public.gyms (ref_code);

-- Υπάρχοντα: Fit or Fight = Μεσαίο με πάγιο 15 € (τιμή πρώτου πελάτη) · Demo Gym = Pro
update public.gyms set tier = 'medium', bill_min_fee = coalesce(bill_min_fee, 15) where id = '14899d3f-fa53-4e47-8b95-3590bef76603';
update public.gyms set tier = 'pro' where id = '3944e4da-c52d-4c43-83cf-4bd97798c8b3';

-- Τιμές πλατφόρμας: πάγιο ανά πακέτο, φθίνουσα χρέωση ανά αθλητή, χωρίς ανώτατο όριο
alter table public.platform_settings add column if not exists fee_small numeric(8,2) not null default 19;
alter table public.platform_settings add column if not exists fee_medium numeric(8,2) not null default 29;
alter table public.platform_settings add column if not exists fee_pro numeric(8,2) not null default 49;
alter table public.platform_settings add column if not exists per_athlete_2 numeric(6,2) not null default 0.70;  -- από τον 51ο
alter table public.platform_settings add column if not exists tier1_upto int not null default 50;
update public.platform_settings set bill_per_athlete = 0.90, bill_included = 0, bill_cap = 0 where id = 1;

-- Ο ιδιοκτήτης δεν αλλάζει πακέτο/χρέωση/σύσταση (αλλάζει μόνο τους διακόπτες)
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
          or new.primary_color is distinct from old.primary_color or new.secondary_color is distinct from old.secondary_color
          or new.tier is distinct from old.tier or new.welcome_offer is distinct from old.welcome_offer
          or new.ref_code is distinct from old.ref_code) then
    raise exception 'Αυτά τα στοιχεία αλλάζουν μόνο από τη διαχείριση';
  end if;
  return new;
end $$;

-- Η εφαρμογή χρειάζεται πακέτο και διακόπτες για να δείξει τα σωστά μενού
drop function if exists public.my_memberships();
create function public.my_memberships()
returns table (member_id uuid, gym_id uuid, gym_name text, gym_status text, primary_color text, secondary_color text,
               logo_url text, full_name text, is_owner boolean, is_coach boolean, is_athlete boolean, tier text, features jsonb)
language sql stable security definer set search_path = public as $$
  select m.id, g.id, g.name, g.status, g.primary_color, g.secondary_color, g.logo_url,
         m.full_name, m.is_owner, m.is_coach, m.is_athlete, g.tier, g.features
  from gym_members m join gyms g on g.id = m.gym_id
  where m.user_id = auth.uid() and m.status = 'active'
  order by g.name
$$;
revoke execute on function public.my_memberships() from public, anon;
grant execute on function public.my_memberships() to authenticated;

-- Όριο προσωπικού: Μικρό = μόνο ο ιδιοκτήτης (one man show) · Μεσαίο = έως 5 προπονητές · Pro = χωρίς όριο
create or replace function public.tg_staff_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_tier text; v_cnt int;
begin
  if new.status = 'active' and new.is_coach and not new.is_owner
     and (tg_op = 'INSERT' or not old.is_coach or old.is_owner or old.status <> 'active') then
    select tier into v_tier from gyms where id = new.gym_id;
    if v_tier = 'small' then
      raise exception 'Το Μικρό πακέτο έχει μόνο τον λογαριασμό του ιδιοκτήτη. Για προπονητές χρειάζεται το Μεσαίο πακέτο.';
    elsif v_tier = 'medium' then
      select count(*) into v_cnt from gym_members
        where gym_id = new.gym_id and status = 'active' and is_coach and not is_owner and id <> new.id;
      if v_cnt >= 5 then raise exception 'Το Μεσαίο πακέτο έχει έως 5 προπονητές. Για περισσότερους χρειάζεται το Pro.'; end if;
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.tg_staff_limit() from public, anon, authenticated;
drop trigger if exists trg_staff_limit on public.gym_members;
create trigger trg_staff_limit before insert or update on public.gym_members
  for each row execute function public.tg_staff_limit();

-- Τιμές για την οθόνη εγγραφής σχολής
create or replace function public.app_prices()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object('small', fee_small, 'medium', fee_medium, 'pro', fee_pro,
                           'per_athlete', bill_per_athlete, 'per_athlete_2', per_athlete_2, 'tier1_upto', tier1_upto,
                           'trial_days', default_trial_days)
  from platform_settings where id = 1
$$;
revoke execute on function public.app_prices() from public;
grant execute on function public.app_prices() to anon, authenticated;

-- =====================================================================
-- 2) Βιτρίνα προϊόντων (μόνο προβολή, χωρίς αγορά)
-- =====================================================================
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  description text,
  price numeric(8,2),
  photo_url text,
  stock int check (stock is null or stock >= 0),   -- κενό = δεν παρακολουθείται
  active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists products_gym_idx on public.products (gym_id, sort_order);
alter table public.products enable row level security;
drop policy if exists products_select on public.products;
create policy products_select on public.products for select to authenticated
  using (public.is_gym_staff(gym_id) or (active and public.is_gym_member(gym_id)) or public.is_platform_admin());
drop policy if exists products_write on public.products;
create policy products_write on public.products for all to authenticated
  using (public.is_gym_staff(gym_id)) with check (public.is_gym_staff(gym_id));
grant select, insert, update, delete on public.products to authenticated;

-- Φωτογραφίες προϊόντων: <gym_id>/products/<τυχαίο>.jpg στο bucket photos — μόνο το προσωπικό
create or replace function public.can_edit_gym_file(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select split_part(p_name, '/', 2) = 'products'
     and exists (select 1 from gyms g where g.id::text = split_part(p_name, '/', 1) and public.is_gym_staff(g.id));
$$;
revoke all on function public.can_edit_gym_file(text) from public, anon;
grant execute on function public.can_edit_gym_file(text) to authenticated;
drop policy if exists photos_products_insert on storage.objects;
drop policy if exists photos_products_update on storage.objects;
drop policy if exists photos_products_delete on storage.objects;
create policy photos_products_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and public.can_edit_gym_file(name));
create policy photos_products_update on storage.objects for update to authenticated
  using (bucket_id = 'photos' and public.can_edit_gym_file(name));
create policy photos_products_delete on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and public.can_edit_gym_file(name));

-- =====================================================================
-- 3) Συστάσεις σχολής σε σχολή
-- =====================================================================
-- Ο ιδιοκτήτης γράφει το email του φίλου (Ρυθμίσεις → Οι φίλοι μου) ή του στέλνει τον σύνδεσμο ?ref=<κωδικός>.
-- Σύνδεση: όταν ο φίλος γραφτεί ως ιδιοκτήτης με αυτό το email ή από τον σύνδεσμο. Αν ο φίλος γράφτηκε πρώτα,
-- το email μετράει μόνο για σχολές που γράφτηκαν τις τελευταίες 30 ημέρες. Μία σχολή έχει έναν μόνο συστήσαντα:
-- όποιος την έγραψε πρώτος.
-- Δώρο: όταν η νέα σχολή ολοκληρώσει τον πρώτο πληρωμένο μήνα (bill_start + 1 μήνας), ο συστήσας παίρνει
-- την επόμενη περίοδό του με πάγιο 0 € (η χρέωση ανά αθλητή μένει). Κάθε σχολή = 1 μήνας.
create table if not exists public.gym_referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_gym uuid not null references public.gyms(id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  referred_gym uuid references public.gyms(id) on delete set null,
  linked_at timestamptz,
  unique (referrer_gym, email)
);
create unique index if not exists gym_referrals_referred_key on public.gym_referrals (referred_gym) where referred_gym is not null;
alter table public.gym_referrals enable row level security;
drop policy if exists gr_select on public.gym_referrals;
create policy gr_select on public.gym_referrals for select to authenticated
  using (public.is_gym_owner(referrer_gym) or public.is_platform_admin());
grant select on public.gym_referrals to authenticated;

-- Email ιδιοκτήτη(ών) μιας σχολής
create or replace function public.gym_owner_emails(p_gym uuid)
returns setof text language sql stable security definer set search_path = public as $$
  select distinct lower(m.email) from gym_members m where m.gym_id = p_gym and m.is_owner and m.email is not null
$$;
revoke all on function public.gym_owner_emails(uuid) from public, anon, authenticated;

-- Σύνδεση νέας σχολής με τον συστήσαντα (μετά την εγγραφή της)
create or replace function public.link_referral(p_gym uuid, p_ref text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_ref uuid;
begin
  if exists (select 1 from gym_referrals where referred_gym = p_gym) then return; end if;
  -- 1) Κάποιος έγραψε το email του ιδιοκτήτη (πρώτος κερδίζει)
  select r.id into v_id from gym_referrals r
  where r.referred_gym is null and r.referrer_gym <> p_gym
    and r.email in (select public.gym_owner_emails(p_gym))
  order by r.created_at limit 1;
  if v_id is not null then
    update gym_referrals set referred_gym = p_gym, linked_at = now() where id = v_id; return;
  end if;
  -- 2) Ήρθε από σύνδεσμο πρόσκλησης
  if nullif(trim(p_ref), '') is not null then
    select id into v_ref from gyms where ref_code = upper(trim(p_ref)) and id <> p_gym and status = 'active';
    if v_ref is not null then
      insert into gym_referrals (referrer_gym, email, created_by, referred_gym, linked_at)
      values (v_ref, coalesce((select e from public.gym_owner_emails(p_gym) e limit 1), 'σύνδεσμος:' || p_gym), null, p_gym, now())
      on conflict (referrer_gym, email) do update set referred_gym = excluded.referred_gym, linked_at = now()
        where gym_referrals.referred_gym is null;
    end if;
  end if;
end $$;
revoke all on function public.link_referral(uuid, text) from public, anon, authenticated;

-- Ο ιδιοκτήτης προσθέτει φίλο (email). Επιστρέφει τον σύνδεσμο πρόσκλησης.
create or replace function public.add_referral(p_gym uuid, p_email text)
returns json language plpgsql security definer set search_path = public as $$
declare v_email text := lower(trim(p_email)); v_id uuid; v_g gyms%rowtype; v_match uuid; v_name text;
begin
  if not public.is_gym_owner(p_gym) then raise exception 'Μόνο ο ιδιοκτήτης'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Μη έγκυρο email'; end if;
  if v_email in (select public.gym_owner_emails(p_gym)) then raise exception 'Αυτό είναι το δικό σας email'; end if;
  select * into v_g from gyms where id = p_gym;
  insert into gym_referrals (referrer_gym, email) values (p_gym, v_email)
  on conflict (referrer_gym, email) do nothing returning id into v_id;
  if v_id is null then raise exception 'Έχετε ήδη προσθέσει αυτό το email'; end if;
  -- Ο φίλος έχει ήδη γραφτεί; Μετράει αν η σχολή του είναι νέα (έως 30 ημέρες) και δεν την έχει συστήσει άλλος.
  select g.id, g.name into v_match, v_name from gyms g
  where g.id <> p_gym and g.created_at >= now() - interval '30 days'
    and v_email in (select public.gym_owner_emails(g.id))
    and not exists (select 1 from gym_referrals r where r.referred_gym = g.id)
  order by g.created_at desc limit 1;
  if v_match is not null then
    update gym_referrals set referred_gym = v_match, linked_at = now() where id = v_id;
  end if;
  return json_build_object('id', v_id, 'ref_code', v_g.ref_code, 'gym_name', v_g.name, 'linked', v_match is not null, 'friend_gym', v_name);
end $$;
revoke execute on function public.add_referral(uuid, text) from public, anon;
grant execute on function public.add_referral(uuid, text) to authenticated;

create or replace function public.remove_referral(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r gym_referrals%rowtype;
begin
  select * into r from gym_referrals where id = p_id;
  if r.id is null or not (public.is_gym_owner(r.referrer_gym) or public.is_platform_admin()) then raise exception 'Δεν επιτρέπεται'; end if;
  if r.referred_gym is not null and not public.is_platform_admin() then raise exception 'Ο φίλος έχει ήδη γραφτεί'; end if;
  delete from gym_referrals where id = p_id;
end $$;
revoke execute on function public.remove_referral(uuid) from public, anon;
grant execute on function public.remove_referral(uuid) to authenticated;

-- Ημερομηνία που κερδίζεται ο δωρεάν μήνας: τέλος του πρώτου πληρωμένου μήνα της νέας σχολής
create or replace function public.referral_earned_on(p_gym uuid)
returns date language sql stable security definer set search_path = public as $$
  select (g.bill_start + interval '1 month')::date from gyms g
  where g.id = p_gym and g.plan = 'basic' and g.status = 'active' and g.bill_start is not null
$$;
revoke all on function public.referral_earned_on(uuid) from public, anon, authenticated;

-- Περίοδοι του συστήσαντα με πάγιο 0 €: κάθε κερδισμένος μήνας πάει στην πρώτη ελεύθερη περίοδο
-- που ξεκινά μετά την ημέρα που κερδήθηκε (και μετά την έναρξη χρέωσης του συστήσαντα).
create or replace function public.referral_free_periods(p_gym uuid)
returns table (period_from date, referred_gym uuid, earned_on date)
language plpgsql stable security definer set search_path = public as $$
declare g gyms%rowtype; v_anchor date; v_last int := -1; v_k int; r record;
begin
  select * into g from gyms where id = p_gym;
  if g.id is null then return; end if;
  v_anchor := coalesce(g.bill_start, g.approved_at::date, g.created_at::date);
  for r in
    select x.referred_gym as rg, public.referral_earned_on(x.referred_gym) as e
    from gym_referrals x where x.referrer_gym = p_gym and x.referred_gym is not null
      and public.referral_earned_on(x.referred_gym) <= public.local_day(now())
    order by 2, x.linked_at
  loop
    v_k := 0;
    while (v_anchor + make_interval(months => v_k))::date < greatest(r.e, coalesce(g.bill_start, r.e)) loop v_k := v_k + 1; end loop;
    v_k := greatest(v_k, v_last + 1); v_last := v_k;
    period_from := (v_anchor + make_interval(months => v_k))::date; referred_gym := r.rg; earned_on := r.e;
    return next;
  end loop;
end $$;
revoke all on function public.referral_free_periods(uuid) from public, anon, authenticated;

-- Λίστα «Οι φίλοι μου» με κατάσταση
create or replace function public.my_referrals(p_gym uuid)
returns table (id uuid, email text, created_at timestamptz, friend_gym text, status text, free_period date)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_gym_owner(p_gym) or public.is_platform_admin()) then raise exception 'Χωρίς πρόσβαση'; end if;
  return query
  select r.id, case when r.email like 'σύνδεσμος:%' then null else r.email end, r.created_at, g.name,
         case when r.referred_gym is null then 'waiting'
              when f.period_from is not null then 'earned'
              else 'joined' end,
         f.period_from
  from gym_referrals r
  left join gyms g on g.id = r.referred_gym
  left join public.referral_free_periods(p_gym) f on f.referred_gym = r.referred_gym
  where r.referrer_gym = p_gym
  order by r.created_at desc;
end $$;
revoke execute on function public.my_referrals(uuid) from public, anon;
grant execute on function public.my_referrals(uuid) to authenticated;

-- Δημόσια πληροφορία για τον σύνδεσμο πρόσκλησης
create or replace function public.gym_ref_info(p_code text)
returns table (gym_name text, logo_url text, primary_color text)
language sql stable security definer set search_path = public as $$
  select g.name, g.logo_url, g.primary_color from gyms g where g.ref_code = upper(trim(p_code)) and g.status = 'active'
$$;
revoke execute on function public.gym_ref_info(text) from public;
grant execute on function public.gym_ref_info(text) to anon, authenticated;

-- Διαχείριση: χειροκίνητη σύνδεση (π.χ. ο φίλος γράφτηκε με άλλο email)
create or replace function public.admin_set_referrer(p_gym uuid, p_referrer uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Μόνο για τη διαχείριση'; end if;
  delete from gym_referrals where referred_gym = p_gym;
  if p_referrer is not null and p_referrer <> p_gym then
    insert into gym_referrals (referrer_gym, email, created_by, referred_gym, linked_at)
    values (p_referrer, coalesce((select e from public.gym_owner_emails(p_gym) e limit 1), 'σύνδεσμος:' || p_gym), auth.uid(), p_gym, now())
    on conflict (referrer_gym, email) do update set referred_gym = excluded.referred_gym, linked_at = now();
  end if;
end $$;
revoke execute on function public.admin_set_referrer(uuid, uuid) from public, anon;
grant execute on function public.admin_set_referrer(uuid, uuid) to authenticated;

-- =====================================================================
-- 4) Εγγραφή σχολής με πακέτο, δώρο εγγραφής και σύσταση
-- =====================================================================
drop function if exists public.register_gym(text, text, text, text);
create or replace function public.register_gym(p_gym_name text, p_owner_name text,
                                               p_city text default null, p_phone text default null,
                                               p_tier text default 'medium', p_welcome text default 'month', p_ref text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_gym uuid; v_email text; d platform_settings%rowtype; v_tier text; v_welcome text;
begin
  if auth.uid() is null then raise exception 'Απαιτείται σύνδεση'; end if;
  select * into d from platform_settings where id = 1;
  if not d.allow_gym_signup then raise exception 'Οι νέες εγγραφές γυμναστηρίων είναι προσωρινά κλειστές'; end if;
  if (select count(*) from gyms where created_by = auth.uid() and status = 'pending') >= 2 then
    raise exception 'Υπάρχει ήδη αίτηση σε αναμονή';
  end if;
  v_tier := case when p_tier in ('small', 'medium', 'pro') then p_tier else 'medium' end;
  v_welcome := case when p_welcome = 'import' then 'import' else 'month' end;
  select email into v_email from auth.users where id = auth.uid();
  -- 1 μήνας δωρεάν = δοκιμαστικό · εισαγωγή δεδομένων = με χρέωση από την ενεργοποίηση
  insert into gyms (name, city, phone, created_by, plan, max_athletes, paid_until, primary_color, secondary_color, tier, welcome_offer)
    values (trim(p_gym_name), p_city, p_phone, auth.uid(),
            case when v_welcome = 'month' then 'trial' else 'basic' end, d.default_max_athletes,
            case when v_welcome = 'month' then current_date + d.default_trial_days end,
            d.default_primary_color, d.default_secondary_color, v_tier, v_welcome)
    returning id into v_gym;
  perform set_config('app.registering_gym', 'on', true);
  insert into gym_members (gym_id, user_id, email, full_name, phone, is_owner, is_coach)
    values (v_gym, auth.uid(), lower(v_email), trim(p_owner_name), p_phone, true, true);
  perform set_config('app.registering_gym', 'off', true);
  perform public.link_referral(v_gym, p_ref);
  return v_gym;
end $$;
revoke execute on function public.register_gym(text, text, text, text, text, text, text) from public, anon;
grant execute on function public.register_gym(text, text, text, text, text, text, text) to authenticated;

-- Έγκριση: ο δωρεάν μήνας μετράει από την ενεργοποίηση · με χρέωση = έναρξη συνδρομής την ημέρα έγκρισης
create or replace function public.approve_gym(p_gym uuid, p_active boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare d platform_settings%rowtype;
begin
  if not public.is_platform_admin() then raise exception 'Μόνο για τη διαχείριση'; end if;
  select * into d from platform_settings where id = 1;
  update gyms set status = case when p_active then 'active' else 'suspended' end,
                  paid_until = case when p_active and approved_at is null and plan = 'trial'
                                    then greatest(coalesce(paid_until, current_date), current_date + d.default_trial_days) else paid_until end,
                  bill_start = case when p_active and approved_at is null and plan = 'basic' then coalesce(bill_start, current_date) else bill_start end,
                  approved_at = case when p_active then coalesce(approved_at, now()) else approved_at end
  where id = p_gym;
end $$;

-- Νέα σχολή από τη διαχείριση: πακέτο και σύνδεση σύστασης με το email
drop function if exists public.admin_create_gym(text, text, text, text, text, text);
create or replace function public.admin_create_gym(p_name text, p_owner_name text, p_owner_email text, p_city text default null,
                                                   p_phone text default null, p_plan text default null, p_tier text default 'medium')
returns uuid language plpgsql security definer set search_path = public as $$
declare v_gym uuid; d platform_settings%rowtype; v_plan text;
begin
  if not public.is_platform_admin() then raise exception 'Μόνο για τη διαχείριση'; end if;
  if coalesce(trim(p_name), '') = '' or coalesce(trim(p_owner_email), '') = '' then raise exception 'Συμπληρώστε όνομα και email ιδιοκτήτη'; end if;
  select * into d from platform_settings where id = 1;
  v_plan := coalesce(nullif(p_plan, ''), d.default_plan);
  insert into gyms (name, city, phone, email, status, approved_at, created_by, plan, max_athletes, paid_until, primary_color, secondary_color, tier, bill_start)
    values (trim(p_name), nullif(trim(p_city), ''), nullif(trim(p_phone), ''), lower(trim(p_owner_email)), 'active', now(), auth.uid(),
            v_plan, d.default_max_athletes, case when v_plan = 'trial' then current_date + d.default_trial_days end,
            d.default_primary_color, d.default_secondary_color,
            case when p_tier in ('small', 'medium', 'pro') then p_tier else 'medium' end,
            case when v_plan = 'basic' then current_date end)
    returning id into v_gym;
  insert into gym_members (gym_id, email, full_name, phone, is_owner, is_coach)
    values (v_gym, lower(trim(p_owner_email)), coalesce(nullif(trim(p_owner_name), ''), trim(p_owner_email)), nullif(trim(p_phone), ''), true, true);
  perform public.link_referral(v_gym, null);
  return v_gym;
end $$;
revoke execute on function public.admin_create_gym(text, text, text, text, text, text, text) from public, anon;
grant execute on function public.admin_create_gym(text, text, text, text, text, text, text) to authenticated;

-- =====================================================================
-- 5) Χρέωση: πάγιο ανά πακέτο + φθίνουσα χρέωση ανά ενεργό αθλητή, δωρεάν πάγιο από σύσταση
-- =====================================================================
drop function if exists public.billing_period(date, uuid);
create function public.billing_period(p_ref date default null, p_gym uuid default null)
returns table (gym_id uuid, gym_name text, plan text, status text, period_from date, period_to date,
               active_athletes int, min_fee numeric, included int, per_athlete numeric, cap numeric,
               extra_athletes int, gross numeric, amount numeric,
               tier text, base_fee numeric, per_athlete_2 numeric, tier1_upto int, athletes_fee numeric,
               referral_free boolean, over_tier2 boolean)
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
    select g1.id, g1.name, g1.plan, g1.status, g1.pf, g1.pt, g1.tier, coalesce(act.n, 0) as n,
           coalesce(g1.bill_min_fee, case g1.tier when 'small' then ps.fee_small when 'pro' then ps.fee_pro else ps.fee_medium end) as bf,
           coalesce(g1.bill_included, ps.bill_included) as inc,
           coalesce(g1.bill_per_athlete, ps.bill_per_athlete) as pa1,
           case when g1.bill_per_athlete is not null then g1.bill_per_athlete else ps.per_athlete_2 end as pa2,
           ps.tier1_upto as t1,
           coalesce(g1.bill_cap, ps.bill_cap) as cp,
           exists (select 1 from public.referral_free_periods(g1.id) f where f.period_from = g1.pf) as rf
    from g1 left join act on act.id = g1.id),
  c2 as (
    select c.*, greatest(0, c.n - c.inc) as ex,
           case when c.rf then 0::numeric else c.bf end as mf,
           round(least(greatest(0, c.n - c.inc), c.t1) * c.pa1 + greatest(0, greatest(0, c.n - c.inc) - c.t1) * c.pa2, 2) as af
    from calc c)
  select c.id, c.name, c.plan, c.status, c.pf, c.pt, c.n, c.mf, c.inc, c.pa1, c.cp, c.ex,
         round(c.mf + c.af, 2),
         case when c.plan in ('trial', 'free') then 0::numeric
              when c.cp > 0 then round(least(c.mf + c.af, c.cp), 2)
              else round(c.mf + c.af, 2) end,
         c.tier, c.bf, c.pa2, c.t1, c.af, c.rf, c.ex > 150
  from c2 c order by c.name;
end $$;
revoke execute on function public.billing_period(date, uuid) from public, anon;
grant execute on function public.billing_period(date, uuid) to authenticated;
