-- 36: «Ενεργή έως» = μέχρι πότε είναι καλυμμένος ο αθλητής (συνεχόμενες προπληρωμένες συνδρομές)
--     + η ανανέωση ξεκινά την επομένη της τελευταίας λήξης, και όταν η παλιά συνδρομή δεν έχει δραστηριότητες

-- Ίδιες δραστηριότητες: ίδιο σύνολο, ή η μία από τις δύο χωρίς δραστηριότητες (= όλες)
create or replace function public.same_acts(a uuid[], b uuid[])
returns boolean language sql immutable set search_path = public as $$
  select coalesce(cardinality(a), 0) = 0 or coalesce(cardinality(b), 0) = 0 or (a @> b and b @> a)
$$;

-- Μέχρι πότε καλύπτεται ο αθλητής: από τη λήξη p_end, πάει στις επόμενες ενεργές χρονικές συνδρομές
-- που ξεκινούν το αργότερο την επομένη (χωρίς κενό), με ίδιες δραστηριότητες
create or replace function public.cover_until(p_member uuid, p_end date, p_acts uuid[] default null)
returns date language plpgsql stable security definer set search_path = public as $$
declare v date := p_end; n date;
begin
  if v is null then return null; end if;
  loop
    select max(end_date) into n from memberships
    where member_id = p_member and status = 'active' and kind = 'time'
      and start_date <= v + 1 and end_date > v and public.same_acts(activity_ids, p_acts);
    exit when n is null;
    v := n;
  end loop;
  return v;
end $$;
revoke execute on function public.cover_until(uuid, date, uuid[]) from public, anon;
grant execute on function public.cover_until(uuid, date, uuid[]) to authenticated;

-- Νέα συνδρομή / ανανέωση: έναρξη την επομένη της τελευταίας λήξης (ίδιο πακέτο ή ίδιες δραστηριότητες)
create or replace function public.new_membership(p_member uuid, p_plan uuid, p_start date default null,
  p_price numeric default null, p_paid numeric default 0, p_method text default 'cash', p_notes text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare pl membership_plans%rowtype; mem gym_members%rowtype; v_start date; v_end date; v_id uuid; v_last date;
begin
  select * into mem from gym_members where id = p_member;
  select * into pl from membership_plans where id = p_plan and gym_id = mem.gym_id;
  if pl.id is null or not public.is_gym_owner(mem.gym_id) then raise exception 'Μόνο ο ιδιοκτήτης'; end if;
  select max(end_date) into v_last from memberships where member_id = p_member and status in ('active', 'frozen') and kind = pl.kind
    and (plan_id = pl.id or public.same_acts(activity_ids, pl.activity_ids));
  v_start := coalesce(p_start, greatest(current_date, coalesce(v_last + 1, current_date)));
  v_end := case when pl.kind = 'time' then (v_start + make_interval(months => pl.months))::date - 1
                when pl.valid_days is not null then v_start + pl.valid_days - 1 end;
  insert into memberships (gym_id, member_id, plan_id, plan_name, kind, start_date, end_date, visits_total, price, notes, activity_ids, weekly_limit)
  values (mem.gym_id, p_member, pl.id, pl.name, pl.kind, v_start, v_end, pl.visits, coalesce(p_price, pl.price), p_notes,
          nullif(pl.activity_ids, '{}'), pl.weekly_limit)
  returning id into v_id;
  if coalesce(p_paid, 0) > 0 then
    insert into payments (gym_id, member_id, membership_id, amount, method) values (mem.gym_id, p_member, v_id, p_paid, p_method);
  end if;
  return v_id;
end $$;

-- Κατάσταση συνδρομών: end_date = «ενεργή έως» (με τις προπληρωμένες), και το «λήγει σύντομα» μετρά από εκεί
create or replace function public.sub_status(p_gym uuid)
returns table (member_id uuid, status text, plan_name text, end_date date, visits_left integer, has_debt boolean)
language sql stable security definer set search_path = public as $$
  with m as (select id from gym_members where gym_id = p_gym and is_athlete),
  cur as (
    select distinct on (s.member_id) s.*,
      case when s.kind = 'time' and s.status = 'active' then public.cover_until(s.member_id, s.end_date, s.activity_ids) else s.end_date end as until
    from memberships s
    where s.gym_id = p_gym and s.status <> 'cancelled'
    order by s.member_id, (s.id = public.valid_membership(s.member_id)) desc, s.start_date desc
  ),
  bal as (
    select x.member_id, sum(x.v) as b from (
      select member_id, price v from memberships where gym_id = p_gym and status <> 'cancelled'
      union all select member_id, -amount from payments where gym_id = p_gym) x group by x.member_id
  ),
  g as (select expiring_days from gyms where id = p_gym)
  select m.id,
    case
      when c.id is null then 'none'
      when c.status = 'frozen' then 'frozen'
      when public.valid_membership(m.id) is null then 'expired'
      when (c.until is not null and c.until <= current_date + (select expiring_days from g))
        or (c.kind = 'visits' and c.visits_total - c.visits_used <= 2) then 'expiring'
      else 'active' end,
    c.plan_name, c.until,
    case when c.kind = 'visits' then c.visits_total - c.visits_used end,
    coalesce(b.b, 0) > 0.009
  from m left join cur c on c.member_id = m.id left join bal b on b.member_id = m.id
  where public.is_gym_staff(p_gym)
$$;
