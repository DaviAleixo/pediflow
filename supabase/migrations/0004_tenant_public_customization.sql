-- PediFlow SaaS — Fase 03: Personalização Visual por Tenant, Convênio e RPCs Públicas de Agendamento

-- 1. Campos de identidade visual e regras públicas por tenant em clinics
alter table public.clinics
  add column if not exists primary_color text not null default '#B87B78',
  add column if not exists secondary_color text not null default '#D9C3B8',
  add column if not exists welcome_message text,
  add column if not exists insurance_info text,
  add column if not exists closed_agenda_message text not null default 'No momento não há horários disponíveis para agendamento online.',
  add column if not exists success_message text not null default 'Sua solicitação de agendamento foi registrada com sucesso! Nossa equipe entrará em contato pelo WhatsApp informado para confirmar sua consulta.';

-- 2. Atualizar RPC get_public_clinic_profile para retornar personalização e regras públicas
drop function if exists public.get_public_clinic_profile(text);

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
  max_advance_days integer,
  primary_color text,
  secondary_color text,
  welcome_message text,
  insurance_info text,
  closed_agenda_message text,
  success_message text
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
    c.max_advance_days,
    c.primary_color,
    c.secondary_color,
    c.welcome_message,
    c.insurance_info,
    c.closed_agenda_message,
    c.success_message
  from public.clinics c
  where c.slug = lower(trim(p_slug))
    and c.active = true
  limit 1;
$$;

-- 3. RPC Pública: Listar apenas as datas que possuem ao menos 1 horário livre no intervalo
create or replace function public.get_available_dates(
  p_clinic_slug text,
  p_start_date date,
  p_end_date date
)
returns table (
  available_date date
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_clinic public.clinics%rowtype;
  v_today date;
  v_max_date date;
  v_from date;
  v_to date;
  v_day date;
begin
  select * into v_clinic
  from public.clinics
  where slug = lower(trim(p_clinic_slug))
    and active = true
  limit 1;

  if not found then
    return;
  end if;

  v_today := (now() at time zone v_clinic.timezone)::date;
  v_max_date := v_today + v_clinic.max_advance_days;

  v_from := greatest(coalesce(p_start_date, v_today), v_today);
  v_to := least(coalesce(p_end_date, v_max_date), v_max_date);

  if v_from > v_to then
    return;
  end if;

  v_day := v_from;
  while v_day <= v_to loop
    if exists (
      select 1
      from public.get_available_slots(v_clinic.slug, v_day)
      limit 1
    ) then
      available_date := v_day;
      return next;
    end if;
    v_day := v_day + 1;
  end loop;
end;
$$;

-- 4. Atualizar RPC create_public_appointment_request:
--    - Dados mínimos no fluxo inicial (nome da criança, data de nascimento, telefone do responsável)
--    - p_guardian_name e p_guardian_email opcionais
--    - Reserva atômica com status 'pending' e proteção contra double booking
drop function if exists public.create_public_appointment_request(text, timestamptz, text, text, text, text, date, text, text, boolean);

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
  v_resolved_guardian_name text;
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

  v_resolved_guardian_name := coalesce(nullif(trim(coalesce(p_guardian_name, '')), ''), 'Responsável');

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
grant execute on function public.get_available_dates(text, date, date) to anon, authenticated;
grant execute on function public.create_public_appointment_request(text, timestamptz, text, text, date, text, text, text, text, boolean) to anon, authenticated;
