-- 23: Αξιολόγηση προπόνησης από τον αθλητή (πώς ήταν, ετικέτες, πόνος, σχόλιο) και ανά άσκηση
alter table public.workout_sessions add column if not exists feel smallint check (feel between 1 and 5);   -- 1 πολύ εύκολη … 5 πολύ δύσκολη
alter table public.workout_sessions add column if not exists tags text[];          -- pain, tired, energy
alter table public.workout_sessions add column if not exists pain_areas text[];    -- ώμος, μέση, γόνατο…
alter table public.workout_sessions add column if not exists ex_feedback jsonb;    -- { "<exercise_id>": "easy" | "hard" | "pain" }
create index if not exists workout_sessions_pain on public.workout_sessions using gin (tags);

-- Προτάσεις κιλών: πόνος στην άσκηση → χωρίς αύξηση (όπως 22 + έλεγχος ex_feedback)
create or replace function public.suggest_progression(p_athlete uuid)
returns table (program_exercise_id uuid, program_day text, exercise_name text, sets int,
               reps_min int, reps_max int, last_date date, last_weight numeric, last_reps text,
               suggested_weight numeric, status text, reason text)
language plpgsql stable set search_path = public as $$
declare
  r record; v_last date; v_fb text; v_w numeric; v_allmax boolean; v_nsets int; v_fails int; v_days int;
begin
  for r in
    select pe.id, pe.exercise_id, pe.sets, pe.reps_min, pe.reps_max, pe.target_weight, pe.auto_progress,
           pr.name as day_name, e.name as ex_name, coalesce(pe.metric, e.metric_type) as metric_type,
           coalesce(nullif(pe.increment_kg, 0), nullif(e.increment_kg, 0), 2.5) as inc
    from programs pr
    join program_days d on d.program_id = pr.id
    join program_exercises pe on pe.program_day_id = d.id
    join exercises e on e.id = pe.exercise_id
    where pr.athlete_id = p_athlete and pr.active
    order by d.day_no, pe.sort_order
  loop
    program_exercise_id := r.id; program_day := r.day_name; exercise_name := r.ex_name;
    sets := r.sets; reps_min := r.reps_min; reps_max := r.reps_max;
    select ws.performed_on into v_last
    from workout_sessions ws join workout_sets s on s.session_id = ws.id
    where ws.athlete_id = p_athlete and s.exercise_id = r.exercise_id
    order by ws.performed_on desc limit 1;
    last_date := v_last;
    -- Πόνος στην άσκηση την τελευταία φορά → καμία αύξηση
    select ws.ex_feedback ->> r.exercise_id::text into v_fb from workout_sessions ws
    where ws.athlete_id = p_athlete and ws.performed_on = v_last and ws.ex_feedback ? r.exercise_id::text limit 1;
    if v_last is not null then
      select max(s.weight), bool_and(s.reps >= coalesce(r.reps_max, r.reps_min, 0)), count(*),
             string_agg(coalesce(s.reps::text, s.seconds || '″'), '-' order by s.set_no)
        into v_w, v_allmax, v_nsets, last_reps
      from workout_sessions ws join workout_sets s on s.session_id = ws.id
      where ws.athlete_id = p_athlete and s.exercise_id = r.exercise_id and ws.performed_on = v_last;
    else
      v_w := null; last_reps := null;
    end if;
    last_weight := v_w;
    if r.metric_type <> 'reps_weight' or (v_w is null and r.target_weight is null) then
      suggested_weight := r.target_weight; status := case when v_last is null then 'new' else 'hold' end;
      reason := case when r.metric_type = 'time' then 'Στόχος χρόνου του προγράμματος' else 'Όπως στο πρόγραμμα' end;
    elsif not r.auto_progress then
      suggested_weight := coalesce(r.target_weight, v_w); status := 'fixed';
      reason := 'Σταθερά κιλά από τον προπονητή';
    elsif v_fb = 'pain' then
      suggested_weight := coalesce(v_w, r.target_weight); status := 'pain';
      reason := 'Ανέφερες πόνο την τελευταία φορά: ίδια κιλά';
    elsif v_last is null then
      suggested_weight := r.target_weight; status := 'new';
      reason := 'Πρώτη φορά: κιλά του προγράμματος';
    else
      v_days := current_date - v_last;
      select count(*) into v_fails from (
        select x.failed, sum(case when x.failed then 0 else 1 end) over (order by x.d desc) as grp
        from (select ws.performed_on d, min(s.reps) < coalesce(r.reps_min, 0) as failed
              from workout_sessions ws join workout_sets s on s.session_id = ws.id
              where ws.athlete_id = p_athlete and s.exercise_id = r.exercise_id
              group by ws.performed_on) x) y where y.grp = 0;
      if v_days > 21 then
        suggested_weight := (round(v_w * 0.9 / r.inc) * r.inc)::numeric(6,1); status := 'deload';
        reason := format('Απουσία %s ημερών: λίγο πιο ελαφριά', v_days);
      elsif v_days > 10 then
        suggested_weight := v_w; status := 'hold'; reason := 'Μετά από διάλειμμα: ίδια κιλά';
      elsif v_fails >= 2 then
        suggested_weight := greatest(v_w - r.inc, 0); status := 'decrease';
        reason := format('Δύο φορές κάτω από %s επαναλήψεις: −%s κ.', r.reps_min, r.inc::float);
      elsif v_allmax and v_nsets >= r.sets then
        suggested_weight := v_w + r.inc; status := 'increase';
        reason := format('Έβγαλες όλα τα σετ: +%s κ.', r.inc::float);
      else
        suggested_weight := v_w; status := 'hold'; reason := 'Ίδια κιλά, +1 επανάληψη';
      end if;
    end if;
    return next;
  end loop;
end $$;

