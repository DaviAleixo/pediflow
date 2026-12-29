-- Fila de espera multi-tenant configurável por clínica

alter table public.clinics
  add column if not exists waitlist_enabled boolean not null default false;

drop function if exists public.get_public_clinic_profile(text);

create or replace function public.get_public_clinic_profile(p_slug text)
returns table (
  id uuid,
  slug text,
  display_name text,
  specialty text,
  crm text,
  address text,
  additional_addresses jsonb,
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
  success_message text,
  waitlist_enabled boolean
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
    c.additional_addresses,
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
    c.success_message,
    c.waitlist_enabled
  from public.clinics c
  where c.slug = lower(trim(p_slug))
    and c.active = true
  limit 1;
$$;

grant execute on function public.get_public_clinic_profile(text) to anon, authenticated;

create table if not exists public.waitlist_entries (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_name text not null,
  patient_birth_date date not null,
  guardian_phone text not null,
  insurance_name text not null,
  preferred_period text not null default 'any' check (preferred_period in ('any', 'morning', 'afternoon')),
  reason text,
  status text not null default 'waiting' check (status in ('waiting', 'contacted', 'scheduled', 'cancelled')),
  lgpd_consent_at timestamptz not null,
  lgpd_terms_version text not null,
  appointment_id uuid references public.appointments(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_waitlist_clinic_status_created
  on public.waitlist_entries (clinic_id, status, created_at asc);

alter table public.waitlist_entries enable row level security;

drop policy if exists waitlist_select on public.waitlist_entries;
create policy waitlist_select on public.waitlist_entries
  for select to authenticated
  using (public.has_tenant_access(clinic_id, array['owner', 'admin', 'staff']));

drop policy if exists waitlist_insert on public.waitlist_entries;
create policy waitlist_insert on public.waitlist_entries
  for insert to authenticated
  with check (public.has_tenant_access(clinic_id, array['owner', 'admin', 'staff']));

drop policy if exists waitlist_update on public.waitlist_entries;
create policy waitlist_update on public.waitlist_entries
  for update to authenticated
  using (public.has_tenant_access(clinic_id, array['owner', 'admin', 'staff']))
  with check (public.has_tenant_access(clinic_id, array['owner', 'admin', 'staff']));

drop policy if exists waitlist_delete on public.waitlist_entries;
create policy waitlist_delete on public.waitlist_entries
  for delete to authenticated
  using (public.has_tenant_access(clinic_id, array['owner', 'admin', 'staff']));

-- Entrada pública controlada na fila de espera
create or replace function public.create_public_waitlist_entry(
  p_clinic_slug text,
  p_patient_name text,
  p_patient_birth_date date,
  p_guardian_phone text,
  p_insurance_name text,
  p_preferred_period text default 'any',
  p_reason text default null,
  p_lgpd_consent boolean default false,
  p_lgpd_terms_version text default '2026-12-v1'
)
returns table (
  waitlist_id uuid,
  status text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clinic public.clinics%rowtype;
  v_existing public.waitlist_entries%rowtype;
  v_clean_phone text;
  v_clean_insurance text;
  v_clean_period text;
  v_clean_terms text;
  v_inserted public.waitlist_entries%rowtype;
begin
  if coalesce(p_lgpd_consent, false) is false then
    raise exception 'É obrigatório aceitar o termo de privacidade (LGPD) para prosseguir.';
  end if;

  v_clean_insurance := nullif(trim(coalesce(p_insurance_name, '')), '');
  if v_clean_insurance is null or length(v_clean_insurance) < 2 then
    raise exception 'Informe o convênio ou plano de saúde para entrar na fila.';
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

  v_clean_period := case
    when p_preferred_period in ('morning', 'afternoon', 'any') then p_preferred_period
    else 'any'
  end;

  v_clean_terms := coalesce(nullif(trim(coalesce(p_lgpd_terms_version, '')), ''), '2026-12-v1');

  select * into v_clinic
  from public.clinics
  where slug = lower(trim(p_clinic_slug))
    and active = true
  limit 1;

  if not found then
    raise exception 'Clínica não encontrada ou inativa.';
  end if;

  if v_clinic.waitlist_enabled is false then
    raise exception 'A fila de espera não está habilitada para esta clínica.';
  end if;

  -- Evita duplicidade ativa na fila para o mesmo paciente e telefone
  select * into v_existing
  from public.waitlist_entries w
  where w.clinic_id = v_clinic.id
    and w.guardian_phone = v_clean_phone
    and lower(trim(w.patient_name)) = lower(trim(p_patient_name))
    and w.status in ('waiting', 'contacted')
  limit 1;

  if found then
    waitlist_id := v_existing.id;
    status := v_existing.status;
    created_at := v_existing.created_at;
    return next;
    return;
  end if;

  insert into public.waitlist_entries (
    clinic_id,
    patient_name,
    patient_birth_date,
    guardian_phone,
    insurance_name,
    preferred_period,
    reason,
    status,
    lgpd_consent_at,
    lgpd_terms_version
  )
  values (
    v_clinic.id,
    trim(p_patient_name),
    p_patient_birth_date,
    v_clean_phone,
    v_clean_insurance,
    v_clean_period,
    nullif(trim(coalesce(p_reason, '')), ''),
    'waiting',
    now(),
    v_clean_terms
  )
  returning * into v_inserted;

  waitlist_id := v_inserted.id;
  status := v_inserted.status;
  created_at := v_inserted.created_at;
  return next;
end;
$$;

grant execute on function public.create_public_waitlist_entry(text, text, date, text, text, text, text, boolean, text) to anon, authenticated;

-- Listagem paginada server-side da fila de espera
create or replace function public.get_clinic_waitlist_page(
  p_clinic_id uuid,
  p_status text default 'all',
  p_search text default null,
  p_page integer default 1,
  p_page_size integer default 15
)
returns table (
  id uuid,
  clinic_id uuid,
  patient_name text,
  patient_birth_date date,
  guardian_phone text,
  insurance_name text,
  preferred_period text,
  reason text,
  status text,
  lgpd_consent_at timestamptz,
  lgpd_terms_version text,
  appointment_id uuid,
  created_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_page_size integer := least(greatest(coalesce(p_page_size, 15), 1), 100);
  v_offset integer := (v_page - 1) * v_page_size;
  v_search text := nullif(trim(coalesce(p_search, '')), '');
  v_search_digits text := regexp_replace(coalesce(p_search, ''), '\D', '', 'g');
  v_status text := nullif(trim(coalesce(p_status, 'all')), '');
begin
  if not public.has_tenant_access(p_clinic_id, array['owner', 'admin', 'staff']) then
    raise exception 'Sem permissão para consultar a fila de espera desta clínica.';
  end if;

  return query
  select
    w.id,
    w.clinic_id,
    w.patient_name,
    w.patient_birth_date,
    w.guardian_phone,
    w.insurance_name,
    w.preferred_period,
    w.reason,
    w.status,
    w.lgpd_consent_at,
    w.lgpd_terms_version,
    w.appointment_id,
    w.created_at,
    count(*) over() as total_count
  from public.waitlist_entries w
  where w.clinic_id = p_clinic_id
    and (v_status is null or v_status = 'all' or w.status = v_status)
    and (
      v_search is null
      or w.patient_name ilike '%' || v_search || '%'
      or w.insurance_name ilike '%' || v_search || '%'
      or (length(v_search_digits) > 0 and w.guardian_phone like '%' || v_search_digits || '%')
    )
  order by
    case when w.status in ('waiting', 'contacted') then 0 else 1 end asc,
    w.created_at asc
  limit v_page_size
  offset v_offset;
end;
$$;

grant execute on function public.get_clinic_waitlist_page(uuid, text, text, integer, integer) to authenticated;

-- Buscar pacientes da fila compatíveis com um horário liberado
create or replace function public.get_matching_waitlist_for_slot(
  p_clinic_id uuid,
  p_slot_start timestamptz
)
returns table (
  id uuid,
  patient_name text,
  patient_birth_date date,
  guardian_phone text,
  insurance_name text,
  preferred_period text,
  status text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_clinic public.clinics%rowtype;
  v_dow smallint;
  v_hour integer;
  v_slot_period text;
  v_has_insurances boolean;
begin
  if not public.has_tenant_access(p_clinic_id, array['owner', 'admin', 'staff']) then
    raise exception 'Sem permissão para consultar a fila de espera desta clínica.';
  end if;

  select * into v_clinic
  from public.clinics
  where id = p_clinic_id
  limit 1;

  if not found then
    return;
  end if;

  v_dow := extract(dow from (p_slot_start at time zone v_clinic.timezone)::date)::smallint;
  v_hour := extract(hour from (p_slot_start at time zone v_clinic.timezone))::integer;
  v_slot_period := case when v_hour < 12 then 'morning' else 'afternoon' end;

  select exists (
    select 1 from public.clinic_insurances ci
    where ci.clinic_id = p_clinic_id and ci.is_active = true
  ) into v_has_insurances;

  return query
  select
    w.id,
    w.patient_name,
    w.patient_birth_date,
    w.guardian_phone,
    w.insurance_name,
    w.preferred_period,
    w.status,
    w.created_at
  from public.waitlist_entries w
  where w.clinic_id = p_clinic_id
    and w.status in ('waiting', 'contacted')
    and (
      not v_has_insurances
      or exists (
        select 1
        from public.clinic_insurances ci
        where ci.clinic_id = p_clinic_id
          and ci.is_active = true
          and lower(trim(ci.name)) = lower(trim(w.insurance_name))
          and v_dow = any(ci.allowed_days)
      )
    )
  order by
    case
      when w.preferred_period = v_slot_period then 0
      when w.preferred_period = 'any' then 1
      else 2
    end asc,
    w.created_at asc
  limit 10;
end;
$$;

grant execute on function public.get_matching_waitlist_for_slot(uuid, timestamptz) to authenticated;

-- Converter paciente da fila de espera diretamente em agendamento confirmado
create or replace function public.convert_waitlist_to_appointment(
  p_waitlist_id uuid,
  p_slot_start timestamptz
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
  v_entry public.waitlist_entries%rowtype;
  v_clinic public.clinics%rowtype;
  v_local_date date;
  v_slot_end timestamptz;
  v_slot_valid boolean;
  v_guardian_id uuid;
  v_patient_id uuid;
  v_appointment_id uuid;
  v_protocol text;
begin
  select * into v_entry
  from public.waitlist_entries w
  where w.id = p_waitlist_id
  limit 1;

  if not found then
    raise exception 'Registro da fila de espera não encontrado.';
  end if;

  if not public.has_tenant_access(v_entry.clinic_id, array['owner', 'admin', 'staff']) then
    raise exception 'Sem permissão para encaixar paciente nesta clínica.';
  end if;

  if v_entry.status not in ('waiting', 'contacted') then
    raise exception 'Este paciente da fila já foi agendado ou cancelado.';
  end if;

  select * into v_clinic
  from public.clinics
  where id = v_entry.clinic_id
    and active = true
  limit 1;

  if not found then
    raise exception 'Clínica não encontrada ou inativa.';
  end if;

  v_local_date := (p_slot_start at time zone v_clinic.timezone)::date;
  v_slot_end := p_slot_start + make_interval(mins => v_clinic.slot_duration_minutes);

  select exists (
    select 1
    from public.get_available_slots(v_clinic.slug, v_local_date, v_entry.insurance_name) s
    where s.slot_start = p_slot_start
      and s.slot_end = v_slot_end
  ) into v_slot_valid;

  if not v_slot_valid then
    raise exception 'Este horário não está disponível ou não é compatível com o convênio do paciente.';
  end if;

  insert into public.guardians (clinic_id, full_name, phone_whatsapp, lgpd_consent_at)
  values (
    v_clinic.id,
    'Responsável',
    v_entry.guardian_phone,
    v_entry.lgpd_consent_at
  )
  on conflict (clinic_id, phone_whatsapp) do update
    set lgpd_consent_at = excluded.lgpd_consent_at
  returning id into v_guardian_id;

  select p.id into v_patient_id
  from public.patients p
  where p.clinic_id = v_clinic.id
    and p.guardian_id = v_guardian_id
    and lower(trim(p.full_name)) = lower(trim(v_entry.patient_name))
    and p.birth_date = v_entry.patient_birth_date
  limit 1;

  if v_patient_id is null then
    insert into public.patients (clinic_id, guardian_id, full_name, birth_date)
    values (v_clinic.id, v_guardian_id, trim(v_entry.patient_name), v_entry.patient_birth_date)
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
      'confirmed',
      'Consulta pediátrica',
      v_entry.reason,
      v_protocol,
      'admin',
      v_entry.insurance_name,
      v_entry.lgpd_consent_at,
      v_entry.lgpd_terms_version
    )
    returning id into v_appointment_id;
  exception
    when exclusion_violation then
      raise exception 'Este horário acabou de ser ocupado por outro agendamento.';
  end;

  update public.waitlist_entries
  set status = 'scheduled',
      appointment_id = v_appointment_id,
      updated_at = now()
  where id = v_entry.id;

  appointment_id := v_appointment_id;
  protocol := v_protocol;
  starts_at := p_slot_start;
  ends_at := v_slot_end;
  status := 'confirmed';
  return next;
end;
$$;

grant execute on function public.convert_waitlist_to_appointment(uuid, timestamptz) to authenticated;
