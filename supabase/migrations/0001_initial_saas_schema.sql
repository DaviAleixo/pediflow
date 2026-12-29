-- PediFlow SaaS — Fase 03: Schema Inicial, Constraints e RLS
-- Segurança: RLS habilitado em 100% das tabelas; zero acesso público direto a dados de pacientes/responsáveis.

create extension if not exists btree_gist;

-- 1. Clínicas / Profissionais (Tenants SaaS)
create table if not exists public.clinics (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  slug text not null unique,
  display_name text not null,
  specialty text not null default 'Pediatria',
  crm text,
  phone_whatsapp text,
  address text,
  logo_url text,
  timezone text not null default 'America/Sao_Paulo',
  slot_duration_minutes integer not null default 30 check (slot_duration_minutes between 10 and 180),
  min_advance_hours integer not null default 2 check (min_advance_hours >= 0 and min_advance_hours <= 168),
  max_advance_days integer not null default 60 check (max_advance_days between 1 and 365),
  whatsapp_template text not null default 'Olá {responsavel}, sua consulta para {paciente} com {profissional} está {status} para o dia {data} às {hora}.',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clinics_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')
);

create index if not exists idx_clinics_owner_id on public.clinics(owner_id);

-- 2. Regras de Disponibilidade Semanal
create table if not exists public.availability_rules (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  start_time time not null,
  end_time time not null,
  break_start time,
  break_end time,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint availability_rules_time_order check (start_time < end_time),
  constraint availability_rules_break_order check (
    (break_start is null and break_end is null) or
    (break_start is not null and break_end is not null and break_start < break_end and break_start >= start_time and break_end <= end_time)
  ),
  constraint availability_rules_unique_day unique (clinic_id, day_of_week)
);

-- 3. Bloqueios Pontuais / Feriados
create table if not exists public.availability_blocks (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text,
  all_day boolean not null default false,
  created_at timestamptz not null default now(),
  constraint availability_blocks_order check (starts_at < ends_at)
);

create index if not exists idx_availability_blocks_clinic_range on public.availability_blocks(clinic_id, starts_at, ends_at);

-- 4. Responsáveis Legais (LGPD)
create table if not exists public.guardians (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  full_name text not null,
  phone_whatsapp text not null,
  email text,
  lgpd_consent_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint guardians_unique_phone_per_clinic unique (clinic_id, phone_whatsapp)
);

create index if not exists idx_guardians_clinic_id on public.guardians(clinic_id);

-- 5. Pacientes (Crianças)
create table if not exists public.patients (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  guardian_id uuid not null references public.guardians(id) on delete cascade,
  full_name text not null,
  birth_date date not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_patients_clinic_id on public.patients(clinic_id);
create index if not exists idx_patients_guardian_id on public.patients(guardian_id);

-- 6. Agendamentos
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete restrict,
  guardian_id uuid not null references public.guardians(id) on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'cancelled', 'completed', 'no_show')),
  consultation_type text not null default 'Consulta pediátrica',
  reason text,
  protocol text not null unique,
  source text not null default 'public' check (source in ('public', 'admin')),
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint appointments_time_order check (starts_at < ends_at),
  constraint appointments_no_overlap exclude using gist (
    clinic_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('pending', 'confirmed'))
);

create index if not exists idx_appointments_clinic_starts on public.appointments(clinic_id, starts_at);
create index if not exists idx_appointments_clinic_status on public.appointments(clinic_id, status);

-- 7. Logs de Auditoria Administrativa
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_clinic_created on public.audit_logs(clinic_id, created_at desc);

-- Trigger genérico de updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_clinics_updated_at before update on public.clinics
  for each row execute function public.set_updated_at();
create trigger trg_availability_rules_updated_at before update on public.availability_rules
  for each row execute function public.set_updated_at();
create trigger trg_guardians_updated_at before update on public.guardians
  for each row execute function public.set_updated_at();
create trigger trg_patients_updated_at before update on public.patients
  for each row execute function public.set_updated_at();
create trigger trg_appointments_updated_at before update on public.appointments
  for each row execute function public.set_updated_at();

-- Helper seguro para verificar posse da clínica
create or replace function public.is_clinic_owner(p_clinic_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.clinics c
    where c.id = p_clinic_id
      and c.owner_id = (select auth.uid())
  );
$$;

-- Habilitar RLS em todas as tabelas
alter table public.clinics enable row level security;
alter table public.availability_rules enable row level security;
alter table public.availability_blocks enable row level security;
alter table public.guardians enable row level security;
alter table public.patients enable row level security;
alter table public.appointments enable row level security;
alter table public.audit_logs enable row level security;

-- Políticas RLS: clinics
create policy "clinics_owner_select" on public.clinics
  for select to authenticated
  using (owner_id = (select auth.uid()));

create policy "clinics_owner_insert" on public.clinics
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy "clinics_owner_update" on public.clinics
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "clinics_owner_delete" on public.clinics
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Políticas RLS: availability_rules
create policy "availability_rules_owner_all" on public.availability_rules
  for all to authenticated
  using (public.is_clinic_owner(clinic_id))
  with check (public.is_clinic_owner(clinic_id));

-- Políticas RLS: availability_blocks
create policy "availability_blocks_owner_all" on public.availability_blocks
  for all to authenticated
  using (public.is_clinic_owner(clinic_id))
  with check (public.is_clinic_owner(clinic_id));

-- Políticas RLS: guardians (somente dono autenticado)
create policy "guardians_owner_all" on public.guardians
  for all to authenticated
  using (public.is_clinic_owner(clinic_id))
  with check (public.is_clinic_owner(clinic_id));

-- Políticas RLS: patients (somente dono autenticado)
create policy "patients_owner_all" on public.patients
  for all to authenticated
  using (public.is_clinic_owner(clinic_id))
  with check (public.is_clinic_owner(clinic_id));

-- Políticas RLS: appointments (somente dono autenticado)
create policy "appointments_owner_all" on public.appointments
  for all to authenticated
  using (public.is_clinic_owner(clinic_id))
  with check (public.is_clinic_owner(clinic_id));

-- Políticas RLS: audit_logs (leitura apenas pelo dono; escrita via triggers)
create policy "audit_logs_owner_select" on public.audit_logs
  for select to authenticated
  using (public.is_clinic_owner(clinic_id));
