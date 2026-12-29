-- PediFlow SaaS — RPC atômica para salvar parâmetros da agenda e os 7 dias da semana em uma única transação

create or replace function public.save_clinic_availability(
  p_clinic_id uuid,
  p_slot_duration_minutes integer,
  p_min_advance_hours integer,
  p_max_advance_days integer,
  p_rules jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_dow smallint;
  v_active boolean;
  v_start time;
  v_end time;
  v_break_start time;
  v_break_end time;
  v_limit integer;
begin
  if not public.has_tenant_access(p_clinic_id, array['owner', 'admin']) then
    raise exception 'Sem permissão para alterar a disponibilidade desta clínica.';
  end if;

  update public.clinics
  set slot_duration_minutes = p_slot_duration_minutes,
      min_advance_hours = p_min_advance_hours,
      max_advance_days = p_max_advance_days
  where id = p_clinic_id;

  for v_item in select * from jsonb_array_elements(p_rules) loop
    v_dow := (v_item->>'day_of_week')::smallint;
    v_active := coalesce((v_item->>'is_active')::boolean, false);
    v_start := coalesce(nullif(v_item->>'start_time', ''), '09:00')::time;
    v_end := coalesce(nullif(v_item->>'end_time', ''), '18:00')::time;

    if v_active then
      v_break_start := nullif(v_item->>'break_start', '')::time;
      v_break_end := nullif(v_item->>'break_end', '')::time;
    else
      v_break_start := null;
      v_break_end := null;
    end if;

    v_limit := nullif(v_item->>'max_daily_appointments', '')::integer;

    insert into public.availability_rules (
      clinic_id,
      day_of_week,
      is_active,
      start_time,
      end_time,
      break_start,
      break_end,
      max_daily_appointments
    )
    values (
      p_clinic_id,
      v_dow,
      v_active,
      v_start,
      v_end,
      v_break_start,
      v_break_end,
      v_limit
    )
    on conflict (clinic_id, day_of_week) do update set
      is_active = excluded.is_active,
      start_time = excluded.start_time,
      end_time = excluded.end_time,
      break_start = excluded.break_start,
      break_end = excluded.break_end,
      max_daily_appointments = excluded.max_daily_appointments;
  end loop;
end;
$$;

revoke all on function public.save_clinic_availability(uuid, integer, integer, integer, jsonb) from public, anon;
grant execute on function public.save_clinic_availability(uuid, integer, integer, integer, jsonb) to authenticated;
