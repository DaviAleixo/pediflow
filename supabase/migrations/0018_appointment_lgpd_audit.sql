-- Auditoria jurídica LGPD por agendamento: data/hora e versão do termo aceito

alter table public.appointments
  add column if not exists lgpd_consent_at timestamptz,
  add column if not exists lgpd_terms_version text;

drop function if exists public.create_public_appointment_request(text, timestamptz, text, text, date, text, text, text, text, boolean, text, text);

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
  p_lgpd_terms_version text default '2026-12-v1'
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

grant execute on function public.create_public_appointment_request(text, timestamptz, text, text, date, text, text, text, text, boolean, text, text, text) to anon, authenticated;
