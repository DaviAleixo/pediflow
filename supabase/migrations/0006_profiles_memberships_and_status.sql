-- PediFlow SaaS — Fase 04: Profiles, Tenant Memberships, Limite Diário, Status Reagendado e RLS Granular

-- 1. Tabela profiles (usuários autenticados — separada de pacientes)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

create policy "profiles_self_select" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy "profiles_self_insert" on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()));

create policy "profiles_self_update" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

grant select, insert, update on public.profiles to authenticated;

-- 2. Tabela tenant_memberships (vínculo usuário <-> tenant com papel e desativação sem excluir histórico)
create table if not exists public.tenant_memberships (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'admin', 'staff')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tenant_memberships_unique_user unique (clinic_id, user_id)
);

create index if not exists idx_tenant_memberships_user_active
  on public.tenant_memberships(user_id, clinic_id)
  where is_active = true;

create trigger trg_tenant_memberships_updated_at before update on public.tenant_memberships
  for each row execute function public.set_updated_at();

-- Backfill seguro caso já existam clínicas cadastradas
insert into public.tenant_memberships (clinic_id, user_id, role, is_active)
select c.id, c.owner_id, 'owner', true
from public.clinics c
on conflict (clinic_id, user_id) do nothing;

-- Trigger para criar membership de owner automaticamente ao criar uma clínica
create or replace function public.create_owner_membership_on_clinic_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.tenant_memberships (clinic_id, user_id, role, is_active)
  values (new.id, new.owner_id, 'owner', true)
  on conflict (clinic_id, user_id) do update
    set role = 'owner', is_active = true;
  return new;
end;
$$;

revoke all on function public.create_owner_membership_on_clinic_insert() from public, anon, authenticated;

create trigger trg_clinics_create_owner_membership
  after insert on public.clinics
  for each row execute function public.create_owner_membership_on_clinic_insert();

-- 3. Função centralizada de autorização por tenant e papel ativo
create or replace function public.has_tenant_access(
  p_clinic_id uuid,
  p_roles text[] default array['owner', 'admin', 'staff']
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tenant_memberships tm
    where tm.clinic_id = p_clinic_id
      and tm.user_id = (select auth.uid())
      and tm.is_active = true
      and tm.role = any(p_roles)
  );
$$;

revoke all on function public.has_tenant_access(uuid, text[]) from public, anon;
grant execute on function public.has_tenant_access(uuid, text[]) to authenticated;

alter table public.tenant_memberships enable row level security;

create policy "memberships_select" on public.tenant_memberships
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.has_tenant_access(clinic_id, array['owner', 'admin'])
  );

create policy "memberships_owner_insert" on public.tenant_memberships
  for insert to authenticated
  with check (public.has_tenant_access(clinic_id, array['owner']));

create policy "memberships_owner_update" on public.tenant_memberships
  for update to authenticated
  using (public.has_tenant_access(clinic_id, array['owner']))
  with check (public.has_tenant_access(clinic_id, array['owner']));

create policy "memberships_owner_delete" on public.tenant_memberships
  for delete to authenticated
  using (public.has_tenant_access(clinic_id, array['owner']));

grant select, insert, update, delete on public.tenant_memberships to authenticated;

-- 4. Atualizar políticas RLS existentes para usar has_tenant_access por operação
drop policy if exists "clinics_owner_select" on public.clinics;
drop policy if exists "clinics_owner_update" on public.clinics;
drop policy if exists "clinics_owner_delete" on public.clinics;

create policy "clinics_member_select" on public.clinics
  for select to authenticated
  using (public.has_tenant_access(id));

create policy "clinics_admin_update" on public.clinics
  for update to authenticated
  using (public.has_tenant_access(id, array['owner', 'admin']))
  with check (public.has_tenant_access(id, array['owner', 'admin']));

create policy "clinics_owner_delete" on public.clinics
  for delete to authenticated
  using (public.has_tenant_access(id, array['owner']));

drop policy if exists "availability_rules_owner_all" on public.availability_rules;
create policy "availability_rules_select" on public.availability_rules
  for select to authenticated using (public.has_tenant_access(clinic_id));
create policy "availability_rules_insert" on public.availability_rules
  for insert to authenticated with check (public.has_tenant_access(clinic_id, array['owner', 'admin']));
create policy "availability_rules_update" on public.availability_rules
  for update to authenticated
  using (public.has_tenant_access(clinic_id, array['owner', 'admin']))
  with check (public.has_tenant_access(clinic_id, array['owner', 'admin']));
create policy "availability_rules_delete" on public.availability_rules
  for delete to authenticated using (public.has_tenant_access(clinic_id, array['owner', 'admin']));

drop policy if exists "availability_blocks_owner_all" on public.availability_blocks;
create policy "availability_blocks_select" on public.availability_blocks
  for select to authenticated using (public.has_tenant_access(clinic_id));
create policy "availability_blocks_insert" on public.availability_blocks
  for insert to authenticated with check (public.has_tenant_access(clinic_id, array['owner', 'admin']));
create policy "availability_blocks_update" on public.availability_blocks
  for update to authenticated
  using (public.has_tenant_access(clinic_id, array['owner', 'admin']))
  with check (public.has_tenant_access(clinic_id, array['owner', 'admin']));
create policy "availability_blocks_delete" on public.availability_blocks
  for delete to authenticated using (public.has_tenant_access(clinic_id, array['owner', 'admin']));

drop policy if exists "guardians_owner_all" on public.guardians;
create policy "guardians_select" on public.guardians
  for select to authenticated using (public.has_tenant_access(clinic_id));
create policy "guardians_insert" on public.guardians
  for insert to authenticated with check (public.has_tenant_access(clinic_id));
create policy "guardians_update" on public.guardians
  for update to authenticated
  using (public.has_tenant_access(clinic_id))
  with check (public.has_tenant_access(clinic_id));
create policy "guardians_delete" on public.guardians
  for delete to authenticated using (public.has_tenant_access(clinic_id, array['owner', 'admin']));

drop policy if exists "patients_owner_all" on public.patients;
create policy "patients_select" on public.patients
  for select to authenticated using (public.has_tenant_access(clinic_id));
create policy "patients_insert" on public.patients
  for insert to authenticated with check (public.has_tenant_access(clinic_id));
create policy "patients_update" on public.patients
  for update to authenticated
  using (public.has_tenant_access(clinic_id))
  with check (public.has_tenant_access(clinic_id));
create policy "patients_delete" on public.patients
  for delete to authenticated using (public.has_tenant_access(clinic_id, array['owner', 'admin']));

drop policy if exists "appointments_owner_all" on public.appointments;
create policy "appointments_select" on public.appointments
  for select to authenticated using (public.has_tenant_access(clinic_id));
create policy "appointments_insert" on public.appointments
  for insert to authenticated with check (public.has_tenant_access(clinic_id));
create policy "appointments_update" on public.appointments
  for update to authenticated
  using (public.has_tenant_access(clinic_id))
  with check (public.has_tenant_access(clinic_id));
create policy "appointments_delete" on public.appointments
  for delete to authenticated using (public.has_tenant_access(clinic_id, array['owner', 'admin']));

drop policy if exists "audit_logs_owner_select" on public.audit_logs;
create policy "audit_logs_admin_select" on public.audit_logs
  for select to authenticated
  using (public.has_tenant_access(clinic_id, array['owner', 'admin']));

-- 5. Limite diário em availability_rules
alter table public.availability_rules
  add column if not exists max_daily_appointments integer
  check (max_daily_appointments is null or max_daily_appointments > 0);

-- 6. Status 'rescheduled' e idempotency_key em appointments
alter table public.appointments
  add column if not exists idempotency_key text;

create unique index if not exists idx_appointments_clinic_idempotency
  on public.appointments(clinic_id, idempotency_key)
  where idempotency_key is not null;

alter table public.appointments
  drop constraint if exists appointments_status_check;

alter table public.appointments
  add constraint appointments_status_check
  check (status in ('pending', 'confirmed', 'rescheduled', 'cancelled', 'completed', 'no_show'));

alter table public.appointments
  drop constraint if exists appointments_no_overlap;

alter table public.appointments
  add constraint appointments_no_overlap exclude using gist (
    clinic_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('pending', 'confirmed', 'rescheduled'));
