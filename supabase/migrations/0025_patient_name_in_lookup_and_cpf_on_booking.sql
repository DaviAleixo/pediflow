-- PediFlow SaaS — Exibir nome do paciente na consulta pública e tornar CPF obrigatório no agendamento

-- 1. Coluna CPF em patients
alter table public.patients
  add column if not exists cpf text;

-- 2. Atualizar consultas públicas por protocolo/nome para incluir patient_name
drop function if exists public.get_public_appointment_by_protocol(text, text);
create or replace function public.get_public_appointment_by_protocol(
  p_protocol text,
  p_clinic_slug text default null
)
returns table (
  protocol text,
  patient_name text,
  status text,
  starts_at timestamptz,
  ends_at timestamptz,
  consultation_type text,
  clinic_name text,
  clinic_slug text,
  can_cancel boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_protocol text := upper(trim(coalesce(p_protocol, '')));
  v_slug text := nullif(lower(trim(coalesce(p_clinic_slug, ''))), '');
begin
  if v_protocol = '' then
    raise exception 'Informe o código do protocolo.';
  end if;

  return query
  select
    a.protocol,
    p.full_name as patient_name,
    a.status,
    a.starts_at,
    a.ends_at,
    a.consultation_type,
    c.display_name as clinic_name,
    c.slug as clinic_slug,
    (a.status in ('pending', 'confirmed', 'rescheduled') and a.starts_at > now()) as can_cancel
  from public.appointments a
  join public.clinics c on c.id = a.clinic_id
  join public.patients p on p.id = a.patient_id
  where upper(a.protocol) = v_protocol
    and c.active = true
    and (v_slug is null or c.slug = v_slug)
  limit 1;
end;
$$;

revoke all on function public.get_public_appointment_by_protocol(text, text) from public;
grant execute on function public.get_public_appointment_by_protocol(text, text) to anon, authenticated;

drop function if exists public.search_public_appointments(text, text);
create or replace function public.search_public_appointments(
  p_query text,
  p_clinic_slug text default null
)
returns table (
  protocol text,
  patient_name text,
  status text,
  starts_at timestamptz,
  ends_at timestamptz,
  consultation_type text,
  clinic_name text,
  clinic_slug text,
  can_cancel boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_raw text := trim(coalesce(p_query, ''));
  v_upper text := upper(v_raw);
  v_slug text := nullif(lower(trim(coalesce(p_clinic_slug, ''))), '');
begin
  if v_raw = '' then
    raise exception 'Informe o protocolo ou o nome do paciente.';
  end if;

  if v_upper !~ '^PF-' and length(v_raw) < 3 then
    raise exception 'Digite pelo menos 3 letras para pesquisar pelo nome.';
  end if;

  return query
  select
    a.protocol,
    p.full_name as patient_name,
    a.status,
    a.starts_at,
    a.ends_at,
    a.consultation_type,
    c.display_name as clinic_name,
    c.slug as clinic_slug,
    (a.status in ('pending', 'confirmed', 'rescheduled') and a.starts_at > now()) as can_cancel
  from public.appointments a
  join public.clinics c on c.id = a.clinic_id
  join public.patients p on p.id = a.patient_id
  where c.active = true
    and (v_slug is null or c.slug = v_slug)
    and (
      upper(a.protocol) = v_upper
      or p.full_name ilike ('%' || v_raw || '%')
    )
  order by a.starts_at desc
  limit 10;
end;
$$;

revoke all on function public.search_public_appointments(text, text) from public;
grant execute on function public.search_public_appointments(text, text) to anon, authenticated;

drop function if exists public.cancel_public_appointment_by_protocol(text, text);
create or replace function public.cancel_public_appointment_by_protocol(
  p_protocol text,
  p_clinic_slug text default null
)
returns table (
  protocol text,
  patient_name text,
  status text,
  starts_at timestamptz,
  ends_at timestamptz,
  consultation_type text,
  clinic_name text,
  clinic_slug text,
  can_cancel boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_protocol text := upper(trim(coalesce(p_protocol, '')));
  v_slug text := nullif(lower(trim(coalesce(p_clinic_slug, ''))), '');
  v_appt record;
begin
  if v_protocol = '' then
    raise exception 'Informe o código do protocolo.';
  end if;

  select
    a.id,
    a.clinic_id,
    a.protocol,
    p.full_name as patient_name,
    a.status,
    a.starts_at,
    a.ends_at,
    a.consultation_type,
    c.display_name as clinic_name,
    c.slug as clinic_slug
  into v_appt
  from public.appointments a
  join public.clinics c on c.id = a.clinic_id
  join public.patients p on p.id = a.patient_id
  where upper(a.protocol) = v_protocol
    and c.active = true
    and (v_slug is null or c.slug = v_slug)
  for update of a;

  if not found then
    raise exception 'Agendamento não encontrado para o protocolo informado.';
  end if;

  if v_appt.status = 'cancelled' then
    raise exception 'Este agendamento já está cancelado.';
  end if;

  if v_appt.status not in ('pending', 'confirmed', 'rescheduled') then
    raise exception 'Não é possível cancelar um agendamento já finalizado.';
  end if;

  if v_appt.starts_at <= now() then
    raise exception 'Não é possível cancelar um agendamento cujo horário já passou.';
  end if;

  update public.appointments
  set status = 'cancelled',
      updated_at = now()
  where id = v_appt.id;

  insert into public.audit_logs (clinic_id, actor_id, action, entity, entity_id, metadata)
  values (
    v_appt.clinic_id,
    null,
    'public_cancelled',
    'appointment',
    v_appt.id,
    jsonb_build_object('protocol', v_appt.protocol, 'source', 'public_protocol')
  );

  return query
  select
    v_appt.protocol,
    v_appt.patient_name,
    'cancelled'::text as status,
    v_appt.starts_at,
    v_appt.ends_at,
    v_appt.consultation_type,
    v_appt.clinic_name,
    v_appt.clinic_slug,
    false as can_cancel;
end;
$$;

revoke all on function public.cancel_public_appointment_by_protocol(text, text) from public;
grant execute on function public.cancel_public_appointment_by_protocol(text, text) to anon, authenticated;

-- 3. Atualizar create_public_appointment_request para exigir e salvar CPF do paciente
drop function if exists public.create_public_appointment_request(text, timestamptz, text, text, date, text, text, text, text, boolean, text, text, text);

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
  p_idempotency_key text default null,
  p_insurance_name text default null,
  p_lgpd_terms_version text default '2026-12-v1',
  p_patient_cpf text default null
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
  v_clean_cpf text;
  v_resolved_guardian_name text;
  v_clean_idem text;
  v_clean_insurance text;
  v_clean_terms_version text;
  v_consent_ts timestamptz;
  v_guardian_id uuid;
  v_patient_id uuid;
  v_appointment_id uuid;
  v_protocol text;
begin
  if coalesce(p_lgpd_consent, false) is false then
    raise exception 'É obrigatório aceitar o termo de privacidade (LGPD) para prosseguir.';
  end if;

  v_clean_insurance := nullif(trim(coalesce(p_insurance_name, '')), '');
  if v_clean_insurance is null or length(v_clean_insurance) < 2 then
    raise exception 'Informe o convênio ou plano de saúde para prosseguir.';
  end if;

  if length(trim(coalesce(p_patient_name, ''))) < 3 then
    raise exception 'Informe o nome completo do paciente.';
  end if;

  v_clean_cpf := regexp_replace(coalesce(p_patient_cpf, ''), '\D', '', 'g');
  if length(v_clean_cpf) <> 11 then
    raise exception 'Informe um CPF válido com 11 dígitos.';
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
  v_clean_terms_version := coalesce(nullif(trim(coalesce(p_lgpd_terms_version, '')), ''), '2026-12-v1');
  v_consent_ts := now();
  v_local_date := (p_slot_start at time zone v_clinic.timezone)::date;
  v_slot_end := p_slot_start + make_interval(mins => v_clinic.slot_duration_minutes);

  select exists (
    select 1
    from public.get_available_slots(v_clinic.slug, v_local_date, v_clean_insurance) s
    where s.slot_start = p_slot_start
      and s.slot_end = v_slot_end
  ) into v_slot_valid;

  if not v_slot_valid then
    raise exception 'O horário selecionado não está mais disponível para este convênio. Escolha outro horário.';
  end if;

  insert into public.guardians (clinic_id, full_name, phone_whatsapp, email, lgpd_consent_at)
  values (
    v_clinic.id,
    v_resolved_guardian_name,
    v_clean_phone,
    nullif(trim(coalesce(p_guardian_email, '')), ''),
    v_consent_ts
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
    insert into public.patients (clinic_id, guardian_id, full_name, birth_date, cpf)
    values (v_clinic.id, v_guardian_id, trim(p_patient_name), p_patient_birth_date, v_clean_cpf)
    returning id into v_patient_id;
  else
    update public.patients
    set cpf = coalesce(v_clean_cpf, cpf),
        updated_at = now()
    where id = v_patient_id;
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
      idempotency_key,
      insurance_name,
      lgpd_consent_at,
      lgpd_terms_version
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
      v_clean_idem,
      v_clean_insurance,
      v_consent_ts,
      v_clean_terms_version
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

revoke all on function public.create_public_appointment_request(text, timestamptz, text, text, date, text, text, text, text, boolean, text, text, text, text) from public;
grant execute on function public.create_public_appointment_request(text, timestamptz, text, text, date, text, text, text, text, boolean, text, text, text, text) to anon, authenticated;
