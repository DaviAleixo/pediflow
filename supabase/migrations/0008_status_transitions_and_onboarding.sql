-- PediFlow SaaS — Fase 05: Validação de Transição de Status, Onboarding e Verificação de Conflitos

-- 1. Validação estrita de transições de status em appointments
create or replace function public.validate_appointment_status_transition()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.status = new.status then
    return new;
  end if;

  if old.status = 'pending' and new.status in ('confirmed', 'rescheduled', 'cancelled') then
    return new;
  elsif old.status = 'confirmed' and new.status in ('rescheduled', 'cancelled', 'completed', 'no_show') then
    return new;
  elsif old.status = 'rescheduled' and new.status in ('confirmed', 'rescheduled', 'cancelled', 'completed', 'no_show') then
    return new;
  end if;

  raise exception 'Transição de status inválida: não é permitido alterar de "%" para "%".', old.status, new.status;
end;
$$;

drop trigger if exists trg_appointments_validate_status on public.appointments;
create trigger trg_appointments_validate_status
  before update of status on public.appointments
  for each row execute function public.validate_appointment_status_transition();

-- 2. RPC Autenticada: Onboarding de nova clínica/profissional no SaaS
create or replace function public.create_clinic_onboarding(
  p_display_name text,
  p_slug text,
  p_specialty text default 'Pediatria',
  p_crm text default null,
  p_phone_whatsapp text default null,
  p_insurance_info text default null,
  p_primary_color text default '#B87B78',
  p_secondary_color text default '#D9C3B8'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_clean_slug text;
  v_clinic_id uuid;
  v_dow smallint;
begin
  if v_user_id is null then
    raise exception 'Usuário não autenticado.';
  end if;

  v_clean_slug := lower(trim(coalesce(p_slug, '')));
  if v_clean_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    raise exception 'Slug inválido. Use apenas letras minúsculas, números e hífens.';
  end if;

  if length(trim(coalesce(p_display_name, ''))) < 3 then
    raise exception 'Informe o nome do profissional ou clínica.';
  end if;

  insert into public.profiles (id, full_name)
  values (v_user_id, trim(p_display_name))
  on conflict (id) do nothing;

  insert into public.clinics (
    owner_id,
    slug,
    display_name,
    specialty,
    crm,
    phone_whatsapp,
    insurance_info,
    primary_color,
    secondary_color
  )
  values (
    v_user_id,
    v_clean_slug,
    trim(p_display_name),
    coalesce(nullif(trim(p_specialty), ''), 'Pediatria'),
    nullif(trim(coalesce(p_crm, '')), ''),
    nullif(regexp_replace(coalesce(p_phone_whatsapp, ''), '\D', '', 'g'), ''),
    nullif(trim(coalesce(p_insurance_info, '')), ''),
    coalesce(nullif(trim(p_primary_color), ''), '#B87B78'),
    coalesce(nullif(trim(p_secondary_color), ''), '#D9C3B8')
  )
  returning id into v_clinic_id;

  -- Regras iniciais padrão (Segunda a Sexta, 09:00 às 18:00 com intervalo 12:00-13:00)
  for v_dow in 1..5 loop
    insert into public.availability_rules (
      clinic_id,
      day_of_week,
      start_time,
      end_time,
      break_start,
      break_end,
      is_active
    )
    values (
      v_clinic_id,
      v_dow,
      '09:00',
      '18:00',
      '12:00',
      '13:00',
      true
    );
  end loop;

  return v_clinic_id;
end;
$$;

revoke all on function public.create_clinic_onboarding(text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.create_clinic_onboarding(text, text, text, text, text, text, text, text) to authenticated;

-- 3. RPC Autenticada: Contar agendamentos ativos afetados por bloqueio
create or replace function public.count_conflicting_appointments_for_block(
  p_clinic_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not public.has_tenant_access(p_clinic_id, array['owner', 'admin']) then
    raise exception 'Sem permissão para consultar conflitos desta clínica.';
  end if;

  select count(*)::integer into v_count
  from public.appointments a
  where a.clinic_id = p_clinic_id
    and a.status in ('pending', 'confirmed', 'rescheduled')
    and a.starts_at < p_ends_at
    and a.ends_at > p_starts_at;

  return v_count;
end;
$$;

revoke all on function public.count_conflicting_appointments_for_block(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.count_conflicting_appointments_for_block(uuid, timestamptz, timestamptz) to authenticated;
