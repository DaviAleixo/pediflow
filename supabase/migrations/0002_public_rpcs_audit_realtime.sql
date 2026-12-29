-- PediFlow SaaS — Fase 03: RPCs Públicas Seguras, Auditoria e Realtime

-- 1. Auditoria automática de agendamentos e configurações da clínica
create or replace function public.log_appointment_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action text;
  v_meta jsonb;
begin
  if (tg_op = 'INSERT') then
    v_action := 'appointment.created';
    v_meta := jsonb_build_object(
      'status', new.status,
      'source', new.source,
      'starts_at', new.starts_at
    );
    insert into public.audit_logs (clinic_id, actor_id, action, entity, entity_id, metadata)
    values (new.clinic_id, (select auth.uid()), v_action, 'appointments', new.id, v_meta);
    return new;
  elsif (tg_op = 'UPDATE') then
    if (old.status is distinct from new.status or old.starts_at is distinct from new.starts_at or old.ends_at is distinct from new.ends_at) then
      v_action := 'appointment.updated';
      v_meta := jsonb_build_object(
        'old_status', old.status,
        'new_status', new.status,
        'old_starts_at', old.starts_at,
        'new_starts_at', new.starts_at
      );
      insert into public.audit_logs (clinic_id, actor_id, action, entity, entity_id, metadata)
      values (new.clinic_id, (select auth.uid()), v_action, 'appointments', new.id, v_meta);
    end if;
    return new;
  elsif (tg_op = 'DELETE') then
    insert into public.audit_logs (clinic_id, actor_id, action, entity, entity_id, metadata)
    values (
      old.clinic_id,
      (select auth.uid()),
      'appointment.deleted',
      'appointments',
      old.id,
      jsonb_build_object('status', old.status, 'starts_at', old.starts_at)
    );
    return old;
  end if;
  return null;
end;
$$;

create trigger trg_appointments_audit
  after insert or update or delete on public.appointments
  for each row execute function public.log_appointment_audit();

create or replace function public.log_clinic_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (tg_op = 'UPDATE') then
    insert into public.audit_logs (clinic_id, actor_id, action, entity, entity_id, metadata)
    values (
      new.id,
      (select auth.uid()),
      'clinic.updated',
      'clinics',
      new.id,
      jsonb_build_object(
        'slot_duration_minutes', new.slot_duration_minutes,
        'active', new.active
      )
    );
  end if;
  return new;
end;
$$;

create trigger trg_clinics_audit
  after update on public.clinics
  for each row execute function public.log_clinic_audit();

-- 2. RPC Pública: Perfil público da clínica (sem dados privados/owner_id)
create or replace function public.get_public_clinic_profile(p_slug text)
returns table (
  id uuid,
  slug text,
  display_name text,
  specialty text,
  crm text,
  address text,
  logo_url text,
  timezone text,
  slot_duration_minutes integer,
  min_advance_hours integer,
  max_advance_days integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id,
    c.slug,
    c.display_name,
    c.specialty,
    c.crm,
    c.address,
    c.logo_url,
    c.timezone,
    c.slot_duration_minutes,
    c.min_advance_hours,
    c.max_advance_days
  from public.clinics c
  where c.slug = lower(trim(p_slug))
    and c.active = true
  limit 1;
$$;

-- 3. RPC Pública: Cálculo de horários livres no servidor (zero vazamento de dados de pacientes)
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
begin
  select * into v_clinic
  from public.clinics
  where slug = lower(trim(p_clinic_slug))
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
            and a.status in ('pending', 'confirmed')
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

-- 4. RPC Pública: Criação validada de solicitação de consulta
create or replace function public.create_public_appointment_request(
  p_clinic_slug text,
  p_slot_start timestamptz,
  p_guardian_name text,
  p_guardian_phone text,
  p_guardian_email text,
  p_patient_name text,
  p_patient_birth_date date,
  p_consultation_type text default 'Consulta pediátrica',
  p_reason text default null,
  p_lgpd_consent boolean default false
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
  v_slot_end timestamptz;
  v_local_date date;
  v_slot_valid boolean;
  v_clean_phone text;
  v_guardian_id uuid;
  v_patient_id uuid;
  v_appointment_id uuid;
  v_protocol text;
begin
  if coalesce(p_lgpd_consent, false) is false then
    raise exception 'É obrigatório aceitar o termo de privacidade (LGPD) para prosseguir.';
  end if;

  if length(trim(coalesce(p_guardian_name, ''))) < 2 then
    raise exception 'Informe o nome completo do responsável.';
  end if;

  if length(trim(coalesce(p_patient_name, ''))) < 2 then
    raise exception 'Informe o nome da criança.';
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
    trim(p_guardian_name),
    v_clean_phone,
    nullif(trim(coalesce(p_guardian_email, '')), ''),
    now()
  )
  on conflict (clinic_id, phone_whatsapp) do update
    set full_name = excluded.full_name,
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
      source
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
      'public'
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

grant execute on function public.get_public_clinic_profile(text) to anon, authenticated;
grant execute on function public.get_available_slots(text, date) to anon, authenticated;
grant execute on function public.create_public_appointment_request(text, timestamptz, text, text, text, text, date, text, text, boolean) to anon, authenticated;

-- 5. Habilitar Realtime para agenda administrativa
alter publication supabase_realtime add table public.appointments;
alter publication supabase_realtime add table public.availability_blocks;
