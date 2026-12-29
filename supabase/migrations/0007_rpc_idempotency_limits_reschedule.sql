-- PediFlow SaaS — Fase 04: Limites Diários, Idempotência, Reagendamento e Auditoria de Disponibilidade

-- 1. Atualizar get_available_slots para considerar status 'rescheduled' e max_daily_appointments
create or replace function public.get_available_slots(p_clinic_slug text, p_date date)
returns table (
  slot_start timestamptz,
  slot_end timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_clinic public.clinics%rowtype;
  v_rule public.availability_rules%rowtype;
  v_dow smallint;
  v_cursor timestamptz;
  v_end_ts timestamptz;
  v_break_start_ts timestamptz;
  v_break_end_ts timestamptz;
  v_slot_end timestamptz;
  v_min_allowed timestamptz;
  v_max_allowed date;
  v_day_start timestamptz;
  v_day_end timestamptz;
  v_daily_count integer;
begin
  select * into v_clinic
  from public.clinics
  where slug = lower(trim(p_slug := p_clinic_slug))
    and active = true
  limit 1;

  if not found then
    return;
  end if;

  v_max_allowed := ((now() at time zone v_clinic.timezone)::date + v_clinic.max_advance_days);
  if p_date < (now() at time zone v_clinic.timezone)::date or p_date > v_max_allowed then
    return;
  end if;

  v_dow := extract(dow from p_date)::smallint;

  select * into v_rule
  from public.availability_rules
  where clinic_id = v_clinic.id
    and day_of_week = v_dow
    and is_active = true
  limit 1;

  if not found then
    return;
  end if;

  -- Verificar limite diário de agendamentos ativos (se configurado)
  if v_rule.max_daily_appointments is not null then
    v_day_start := (p_date::timestamp) at time zone v_clinic.timezone;
    v_day_end := ((p_date + 1)::timestamp) at time zone v_clinic.timezone;

    select count(*) into v_daily_count
    from public.appointments a
    where a.clinic_id = v_clinic.id
      and a.status in ('pending', 'confirmed', 'rescheduled')
      and a.starts_at >= v_day_start
      and a.starts_at < v_day_end;

    if v_daily_count >= v_rule.max_daily_appointments then
      return;
    end if;
  end if;

  v_cursor := (p_date::timestamp + v_rule.start_time) at time zone v_clinic.timezone;
  v_end_ts := (p_date::timestamp + v_rule.end_time) at time zone v_clinic.timezone;

  if v_rule.break_start is not null and v_rule.break_end is not null then
    v_break_start_ts := (p_date::timestamp + v_rule.break_start) at time zone v_clinic.timezone;
    v_break_end_ts := (p_date::timestamp + v_rule.break_end) at time zone v_clinic.timezone;
  end if;

  v_min_allowed := now() + make_interval(hours => v_clinic.min_advance_hours);

  while v_cursor + make_interval(mins => v_clinic.slot_duration_minutes) <= v_end_ts loop
    v_slot_end := v_cursor + make_interval(mins => v_clinic.slot_duration_minutes);

    if v_cursor >= v_min_allowed then
      if v_break_start_ts is null or not (v_cursor < v_break_end_ts and v_slot_end > v_break_start_ts) then
        if not exists (
          select 1
          from public.availability_blocks b
          where b.clinic_id = v_clinic.id
            and b.starts_at < v_slot_end
            and b.ends_at > v_cursor
        ) and not exists (
          select 1
          from public.appointments a
          where a.clinic_id = v_clinic.id
            and a.status in ('pending', 'confirmed', 'rescheduled')
            and a.starts_at < v_slot_end
            and a.ends_at > v_cursor
        ) then
          slot_start := v_cursor;
          slot_end := v_slot_end;
          return next;
        end if;
      end if;
    end if;

    v_cursor := v_slot_end;
  end loop;
end;
$$;

-- 2. Atualizar create_public_appointment_request com suporte a idempotency_key
drop function if exists public.create_public_appointment_request(text, timestamptz, text, text, date, text, text, text, text, boolean);

create or replace function public.create_public_appointment_request(
  p_clinic_slug text,
  p_slot_start timestamptz,
  p_guardian_phone text,
  p_patient_name text,
  p_patient_birth_date date,
  p_guardian_name text default null,
  p_guardian_email text default null,
  p_consultation_type text default 'Consulta pediátrica',
  p_reason text default null,
  p_lgpd_consent boolean default false,
  p_idempotency_key text default null
)
returns table (
  appointment_id uuid,
  protocol text,
  starts_at timestamptz,
  ends_at timestamptz,
  status text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clinic public.clinics%rowtype;
  v_existing public.appointments%rowtype;
  v_slot_end timestamptz;
  v_local_date date;
  v_slot_valid boolean;
  v_clean_phone text;
  v_resolved_guardian_name text;
  v_clean_idem text;
  v_guardian_id uuid;
  v_patient_id uuid;
  v_appointment_id uuid;
  v_protocol text;
begin
  if coalesce(p_lgpd_consent, false) is false then
    raise exception 'É obrigatório aceitar o termo de privacidade (LGPD) para prosseguir.';
  end if;

  if length(trim(coalesce(p_patient_name, ''))) < 3 then
    raise exception 'Informe o nome completo da criança.';
  end if;

  if p_patient_birth_date is null or p_patient_birth_date > current_date then
    raise exception 'Data de nascimento inválida.';
  end if;

  v_clean_phone := regexp_replace(coalesce(p_guardian_phone, ''), '\D', '', 'g');
  if length(v_clean_phone) < 10 or length(v_clean_phone) > 11 then
    raise exception 'Telefone/WhatsApp inválido.';
  end if;

  select * into v_clinic
  from public.clinics
  where slug = lower(trim(p_clinic_slug))
    and active = true
  limit 1;

  if not found then
    raise exception 'Clínica não encontrada ou inativa.';
  end if;

  v_clean_idem := nullif(trim(coalesce(p_idempotency_key, '')), '');

  -- Proteção contra reenvio/idempotência
  if v_clean_idem is not null then
    select * into v_existing
    from public.appointments a
    where a.clinic_id = v_clinic.id
      and a.idempotency_key = v_clean_idem
    limit 1;

    if found then
      appointment_id := v_existing.id;
      protocol := v_existing.protocol;
      starts_at := v_existing.starts_at;
      ends_at := v_existing.ends_at;
      status := v_existing.status;
      return next;
      return;
    end if;
  end if;

  v_resolved_guardian_name := coalesce(nullif(trim(coalesce(p_guardian_name, '')), ''), 'Responsável');
  v_local_date := (p_slot_start at time zone v_clinic.timezone)::date;
  v_slot_end := p_slot_start + make_interval(mins => v_clinic.slot_duration_minutes);

  select exists (
    select 1
    from public.get_available_slots(v_clinic.slug, v_local_date) s
    where s.slot_start = p_slot_start
      and s.slot_end = v_slot_end
  ) into v_slot_valid;

  if not v_slot_valid then
    raise exception 'O horário selecionado não está mais disponível. Escolha outro horário.';
  end if;

  insert into public.guardians (clinic_id, full_name, phone_whatsapp, email, lgpd_consent_at)
  values (
    v_clinic.id,
    v_resolved_guardian_name,
    v_clean_phone,
    nullif(trim(coalesce(p_guardian_email, '')), ''),
    now()
  )
  on conflict (clinic_id, phone_whatsapp) do update
    set full_name = case
          when excluded.full_name <> 'Responsável' then excluded.full_name
          else public.guardians.full_name
        end,
        email = coalesce(excluded.email, public.guardians.email),
        lgpd_consent_at = excluded.lgpd_consent_at
  returning id into v_guardian_id;

  select p.id into v_patient_id
  from public.patients p
  where p.clinic_id = v_clinic.id
    and p.guardian_id = v_guardian_id
    and lower(trim(p.full_name)) = lower(trim(p_patient_name))
    and p.birth_date = p_patient_birth_date
  limit 1;

  if v_patient_id is null then
    insert into public.patients (clinic_id, guardian_id, full_name, birth_date)
    values (v_clinic.id, v_guardian_id, trim(p_patient_name), p_patient_birth_date)
    returning id into v_patient_id;
  end if;

  v_protocol := 'PF-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  begin
    insert into public.appointments (
      clinic_id,
      patient_id,
      guardian_id,
      starts_at,
      ends_at,
      status,
      consultation_type,
      reason,
      protocol,
      source,
      idempotency_key
    )
    values (
      v_clinic.id,
      v_patient_id,
      v_guardian_id,
      p_slot_start,
      v_slot_end,
      'pending',
      coalesce(nullif(trim(p_consultation_type), ''), 'Consulta pediátrica'),
      nullif(trim(coalesce(p_reason, '')), ''),
      v_protocol,
      'public',
      v_clean_idem
    )
    returning id into v_appointment_id;
  exception
    when exclusion_violation then
      raise exception 'Este horário acabou de ser reservado. Por favor, selecione outro horário.';
  end;

  appointment_id := v_appointment_id;
  protocol := v_protocol;
  starts_at := p_slot_start;
  ends_at := v_slot_end;
  status := 'pending';
  return next;
end;
$$;

grant execute on function public.create_public_appointment_request(text, timestamptz, text, text, date, text, text, text, text, boolean, text) to anon, authenticated;

-- 3. RPC Autenticada: Reagendamento atômico sem duplicidade
create or replace function public.reschedule_appointment(
  p_appointment_id uuid,
  p_new_starts_at timestamptz
)
returns table (
  appointment_id uuid,
  starts_at timestamptz,
  ends_at timestamptz,
  status text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_appt public.appointments%rowtype;
  v_clinic public.clinics%rowtype;
  v_new_ends_at timestamptz;
begin
  select * into v_appt
  from public.appointments a
  where a.id = p_appointment_id
  limit 1;

  if not found then
    raise exception 'Agendamento não encontrado.';
  end if;

  if not public.has_tenant_access(v_appt.clinic_id) then
    raise exception 'Sem permissão para alterar este agendamento.';
  end if;

  select * into v_clinic
  from public.clinics c
  where c.id = v_appt.clinic_id
    and c.active = true
  limit 1;

  if not found then
    raise exception 'Clínica inativa ou não encontrada.';
  end if;

  v_new_ends_at := p_new_starts_at + make_interval(mins => v_clinic.slot_duration_minutes);

  if exists (
    select 1
    from public.availability_blocks b
    where b.clinic_id = v_clinic.id
      and b.starts_at < v_new_ends_at
      and b.ends_at > p_new_starts_at
  ) then
    raise exception 'O novo horário possui um bloqueio administrativo.';
  end if;

  begin
    update public.appointments
    set starts_at = p_new_starts_at,
        ends_at = v_new_ends_at,
        status = 'rescheduled'
    where id = v_appt.id;
  exception
    when exclusion_violation then
      raise exception 'Já existe outro agendamento ativo neste horário.';
  end;

  appointment_id := v_appt.id;
  starts_at := p_new_starts_at;
  ends_at := v_new_ends_at;
  status := 'rescheduled';
  return next;
end;
$$;

revoke all on function public.reschedule_appointment(uuid, timestamptz) from public, anon;
grant execute on function public.reschedule_appointment(uuid, timestamptz) to authenticated;

-- 4. Auditoria de alterações em disponibilidade (regras e bloqueios)
create or replace function public.log_availability_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clinic_id uuid;
  v_entity_id uuid;
begin
  v_clinic_id := coalesce(new.clinic_id, old.clinic_id);
  v_entity_id := coalesce(new.id, old.id);

  insert into public.audit_logs (clinic_id, actor_id, action, entity, entity_id, metadata)
  values (
    v_clinic_id,
    (select auth.uid()),
    tg_table_name || '.' || lower(tg_op),
    tg_table_name,
    v_entity_id,
    jsonb_build_object('op', tg_op)
  );

  return coalesce(new, old);
end;
$$;

revoke all on function public.log_availability_audit() from public, anon, authenticated;

create trigger trg_availability_rules_audit
  after insert or update or delete on public.availability_rules
  for each row execute function public.log_availability_audit();

create trigger trg_availability_blocks_audit
  after insert or update or delete on public.availability_blocks
  for each row execute function public.log_availability_audit();
