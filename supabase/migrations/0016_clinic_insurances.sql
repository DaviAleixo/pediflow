-- PediFlow SaaS — Gestão de Convênios por Clínica e Restrição por Dia da Semana

create table if not exists public.clinic_insurances (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  name text not null,
  is_active boolean not null default true,
  allowed_days smallint[] not null default array[0,1,2,3,4,5,6]::smallint[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clinic_insurances_unique_name unique (clinic_id, name)
);

create index if not exists idx_clinic_insurances_clinic on public.clinic_insurances(clinic_id);

create trigger trg_clinic_insurances_updated_at before update on public.clinic_insurances
  for each row execute function public.set_updated_at();

create trigger trg_clinic_insurances_tick
  after insert or update or delete on public.clinic_insurances
  for each row execute function public.bump_clinic_availability_tick();

alter table public.clinic_insurances enable row level security;

create policy "clinic_insurances_select" on public.clinic_insurances
  for select to authenticated using (public.has_tenant_access(clinic_id));
create policy "clinic_insurances_insert" on public.clinic_insurances
  for insert to authenticated with check (public.has_tenant_access(clinic_id, array['owner', 'admin']));
create policy "clinic_insurances_update" on public.clinic_insurances
  for update to authenticated
  using (public.has_tenant_access(clinic_id, array['owner', 'admin']))
  with check (public.has_tenant_access(clinic_id, array['owner', 'admin']));
create policy "clinic_insurances_delete" on public.clinic_insurances
  for delete to authenticated using (public.has_tenant_access(clinic_id, array['owner', 'admin']));

grant select, insert, update, delete on public.clinic_insurances to authenticated;

-- Coluna insurance_name em appointments
alter table public.appointments
  add column if not exists insurance_name text;

-- RPC pública: listar convênios ativos da clínica
create or replace function public.get_public_clinic_insurances(p_slug text)
returns table (
  id uuid,
  name text,
  allowed_days smallint[]
)
language sql
stable
security definer
set search_path = ''
as $$
  select ci.id, ci.name, ci.allowed_days
  from public.clinic_insurances ci
  join public.clinics c on c.id = ci.clinic_id
  where c.slug = lower(trim(p_slug))
    and c.active = true
    and ci.is_active = true
  order by ci.name asc;
$$;

grant execute on function public.get_public_clinic_insurances(text) to anon, authenticated;

-- Atualizar get_available_slots para filtrar por dia permitido do convênio (quando informado)
drop function if exists public.get_available_slots(text, date);

create or replace function public.get_available_slots(
  p_clinic_slug text,
  p_date date,
  p_insurance_name text default null
)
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
  v_has_insurances boolean;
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

  -- Se a clínica tem convênios configurados e um convênio foi informado, valida dia permitido
  if nullif(trim(coalesce(p_insurance_name, '')), '') is not null then
    select exists (
      select 1 from public.clinic_insurances ci
      where ci.clinic_id = v_clinic.id and ci.is_active = true
    ) into v_has_insurances;

    if v_has_insurances then
      if not exists (
        select 1
        from public.clinic_insurances ci
        where ci.clinic_id = v_clinic.id
          and ci.is_active = true
          and lower(trim(ci.name)) = lower(trim(p_insurance_name))
          and v_dow = any(ci.allowed_days)
      ) then
        return;
      end if;
    end if;
  end if;

  select * into v_rule
  from public.availability_rules
  where clinic_id = v_clinic.id
    and day_of_week = v_dow
    and is_active = true
  limit 1;

  if not found then
    return;
  end if;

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

grant execute on function public.get_available_slots(text, date, text) to anon, authenticated;

-- Atualizar get_available_dates para aceitar p_insurance_name opcional
drop function if exists public.get_available_dates(text, date, date);

create or replace function public.get_available_dates(
  p_clinic_slug text,
  p_start_date date,
  p_end_date date,
  p_insurance_name text default null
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
      from public.get_available_slots(v_clinic.slug, v_day, p_insurance_name)
      limit 1
    ) then
      available_date := v_day;
      return next;
    end if;
    v_day := v_day + 1;
  end loop;
end;
$$;

grant execute on function public.get_available_dates(text, date, date, text) to anon, authenticated;

-- Atualizar create_public_appointment_request para validar e salvar p_insurance_name
drop function if exists public.create_public_appointment_request(text, timestamptz, text, text, date, text, text, text, text, boolean, text);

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
  p_insurance_name text default null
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
  v_guardian_id uuid;
  v_patient_id uuid;
  v_appointment_id uuid;
  v_protocol text;
begin
  if coalesce(p_lgpd_consent, false) is false then
    raise exception 'É obrigatório aceitar o termo de privacidade (LGPD) para prosseguir.';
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
  v_clean_insurance := nullif(trim(coalesce(p_insurance_name, '')), '');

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
      idempotency_key,
      insurance_name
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
      v_clean_insurance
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

grant execute on function public.create_public_appointment_request(text, timestamptz, text, text, date, text, text, text, text, boolean, text, text) to anon, authenticated;
