-- PediFlow SaaS — Fase 06: SuperAdmin Global, Planos Preparatórios, Auditoria Global e Ciclo de Vida de Tenants

-- 1. Tabela de administradores globais (independente de tenant_memberships)
create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'superadmin' check (role in ('superadmin', 'support')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.platform_admins enable row level security;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.platform_admins pa
    where pa.user_id = (select auth.uid())
      and pa.is_active = true
  );
$$;

revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

-- Somente leitura para administradores globais; promoção não é permitida via API cliente
create policy "platform_admins_read" on public.platform_admins
  for select to authenticated
  using (public.is_platform_admin());

grant select on public.platform_admins to authenticated;

-- 2. Estrutura preparatória de planos
create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  status text not null default 'active' check (status in ('active', 'inactive')),
  max_users integer check (max_users is null or max_users > 0),
  max_monthly_appointments integer check (max_monthly_appointments is null or max_monthly_appointments > 0),
  features jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_plans_updated_at before update on public.plans
  for each row execute function public.set_updated_at();

alter table public.plans enable row level security;

create policy "plans_superadmin_all" on public.plans
  for all to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

grant select, insert, update, delete on public.plans to authenticated;

-- 3. Configurações globais do PediFlow (singleton id = 1)
create table if not exists public.platform_settings (
  id integer primary key default 1 check (id = 1),
  product_name text not null default 'PediFlow',
  logo_url text,
  institutional_info text,
  default_timezone text not null default 'America/Sao_Paulo',
  allow_public_signup boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.platform_settings (id, product_name)
values (1, 'PediFlow')
on conflict (id) do nothing;

create trigger trg_platform_settings_updated_at before update on public.platform_settings
  for each row execute function public.set_updated_at();

alter table public.platform_settings enable row level security;

create policy "platform_settings_superadmin_all" on public.platform_settings
  for all to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

grant select, insert, update on public.platform_settings to authenticated;

-- 4. Evolução não-destrutiva de clinics: account_status, status_reason e plan_id
alter table public.clinics
  add column if not exists account_status text not null default 'active'
    check (account_status in ('active', 'onboarding', 'suspended', 'closed')),
  add column if not exists status_reason text,
  add column if not exists plan_id uuid references public.plans(id) on delete set null;

create index if not exists idx_clinics_plan_id on public.clinics(plan_id);
create index if not exists idx_clinics_account_status on public.clinics(account_status);

-- Atualizar has_tenant_access para bloquear acesso administrativo se tenant estiver suspenso ou encerrado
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
    join public.clinics c on c.id = tm.clinic_id
    where tm.clinic_id = p_clinic_id
      and tm.user_id = (select auth.uid())
      and tm.is_active = true
      and tm.role = any(p_roles)
      and c.account_status in ('active', 'onboarding')
  );
$$;

-- 5. Auditoria administrativa global (imutável via cliente)
create table if not exists public.platform_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_clinic_id uuid references public.clinics(id) on delete set null,
  target_user_id uuid,
  reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_platform_audit_created on public.platform_audit_logs(created_at desc);
create index if not exists idx_platform_audit_clinic on public.platform_audit_logs(target_clinic_id);

alter table public.platform_audit_logs enable row level security;

create policy "platform_audit_superadmin_select" on public.platform_audit_logs
  for select to authenticated
  using (public.is_platform_admin());

grant select on public.platform_audit_logs to authenticated;

-- 6. RPCs Privilegiadas do SuperAdmin

create or replace function public.sa_get_dashboard_metrics()
returns table (
  total_clinics bigint,
  active_clinics bigint,
  onboarding_clinics bigint,
  suspended_clinics bigint,
  closed_clinics bigint,
  total_admin_users bigint,
  total_appointments bigint,
  month_appointments bigint,
  new_clinics_30d bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado: privilégio SuperAdmin obrigatório.';
  end if;

  return query
  select
    (select count(*) from public.clinics),
    (select count(*) from public.clinics where account_status = 'active'),
    (select count(*) from public.clinics where account_status = 'onboarding'),
    (select count(*) from public.clinics where account_status = 'suspended'),
    (select count(*) from public.clinics where account_status = 'closed'),
    (select count(distinct user_id) from public.tenant_memberships where is_active = true),
    (select count(*) from public.appointments),
    (select count(*) from public.appointments where date_trunc('month', created_at) = date_trunc('month', now())),
    (select count(*) from public.clinics where created_at >= now() - interval '30 days');
end;
$$;

create or replace function public.sa_list_tenants()
returns table (
  id uuid,
  display_name text,
  slug text,
  specialty text,
  phone_whatsapp text,
  account_status text,
  status_reason text,
  plan_id uuid,
  plan_name text,
  users_count bigint,
  appointments_count bigint,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado: privilégio SuperAdmin obrigatório.';
  end if;

  return query
  select
    c.id,
    c.display_name,
    c.slug,
    c.specialty,
    c.phone_whatsapp,
    c.account_status,
    c.status_reason,
    c.plan_id,
    p.name as plan_name,
    (select count(*) from public.tenant_memberships tm where tm.clinic_id = c.id and tm.is_active = true) as users_count,
    (select count(*) from public.appointments a where a.clinic_id = c.id) as appointments_count,
    c.created_at
  from public.clinics c
  left join public.plans p on p.id = c.plan_id
  order by c.created_at desc;
end;
$$;

create or replace function public.sa_create_tenant(
  p_display_name text,
  p_slug text,
  p_owner_email text,
  p_specialty text default 'Pediatria',
  p_phone_whatsapp text default null,
  p_plan_id uuid default null,
  p_account_status text default 'onboarding'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := (select auth.uid());
  v_clean_slug text;
  v_owner_id uuid;
  v_clinic_id uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado: privilégio SuperAdmin obrigatório.';
  end if;

  if p_account_status not in ('active', 'onboarding', 'suspended', 'closed') then
    raise exception 'Status de conta inválido.';
  end if;

  v_clean_slug := lower(trim(coalesce(p_slug, '')));
  if v_clean_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    raise exception 'Slug inválido. Use apenas letras minúsculas, números e hífens.';
  end if;

  if exists (select 1 from public.clinics where slug = v_clean_slug) then
    raise exception 'O slug "%" já está em uso por outro cliente.', v_clean_slug;
  end if;

  select u.id into v_owner_id
  from auth.users u
  where lower(u.email) = lower(trim(coalesce(p_owner_email, '')))
  limit 1;

  if v_owner_id is null then
    raise exception 'Nenhum usuário cadastrado no Supabase Auth com o e-mail informado.';
  end if;

  insert into public.clinics (
    owner_id,
    slug,
    display_name,
    specialty,
    phone_whatsapp,
    plan_id,
    account_status,
    active
  )
  values (
    v_owner_id,
    v_clean_slug,
    trim(p_display_name),
    coalesce(nullif(trim(p_specialty), ''), 'Pediatria'),
    nullif(regexp_replace(coalesce(p_phone_whatsapp, ''), '\D', '', 'g'), ''),
    p_plan_id,
    p_account_status,
    p_account_status in ('active', 'onboarding')
  )
  returning id into v_clinic_id;

  insert into public.platform_audit_logs (actor_id, action, target_clinic_id, target_user_id, metadata)
  values (
    v_actor_id,
    'tenant.created',
    v_clinic_id,
    v_owner_id,
    jsonb_build_object('slug', v_clean_slug, 'status', p_account_status)
  );

  return v_clinic_id;
end;
$$;

create or replace function public.sa_update_tenant(
  p_clinic_id uuid,
  p_display_name text,
  p_slug text,
  p_phone_whatsapp text default null,
  p_plan_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := (select auth.uid());
  v_clean_slug text;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado: privilégio SuperAdmin obrigatório.';
  end if;

  v_clean_slug := lower(trim(coalesce(p_slug, '')));
  if v_clean_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    raise exception 'Slug inválido.';
  end if;

  if exists (select 1 from public.clinics where slug = v_clean_slug and id <> p_clinic_id) then
    raise exception 'O slug "%" já pertence a outro cliente.', v_clean_slug;
  end if;

  update public.clinics
  set display_name = trim(p_display_name),
      slug = v_clean_slug,
      phone_whatsapp = nullif(regexp_replace(coalesce(p_phone_whatsapp, ''), '\D', '', 'g'), ''),
      plan_id = p_plan_id
  where id = p_clinic_id;

  insert into public.platform_audit_logs (actor_id, action, target_clinic_id, metadata)
  values (
    v_actor_id,
    'tenant.updated',
    p_clinic_id,
    jsonb_build_object('slug', v_clean_slug, 'plan_id', p_plan_id)
  );
end;
$$;

create or replace function public.sa_change_tenant_status(
  p_clinic_id uuid,
  p_new_status text,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := (select auth.uid());
  v_old_status text;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado: privilégio SuperAdmin obrigatório.';
  end if;

  if p_new_status not in ('active', 'onboarding', 'suspended', 'closed') then
    raise exception 'Status inválido.';
  end if;

  select account_status into v_old_status
  from public.clinics
  where id = p_clinic_id;

  if not found then
    raise exception 'Tenant não encontrado.';
  end if;

  update public.clinics
  set account_status = p_new_status,
      status_reason = nullif(trim(coalesce(p_reason, '')), ''),
      active = (p_new_status in ('active', 'onboarding'))
  where id = p_clinic_id;

  insert into public.platform_audit_logs (actor_id, action, target_clinic_id, reason, metadata)
  values (
    v_actor_id,
    'tenant.status_changed',
    p_clinic_id,
    nullif(trim(coalesce(p_reason, '')), ''),
    jsonb_build_object('old_status', v_old_status, 'new_status', p_new_status)
  );
end;
$$;

create or replace function public.sa_list_users()
returns table (
  user_id uuid,
  email text,
  full_name text,
  membership_id uuid,
  clinic_id uuid,
  clinic_name text,
  role text,
  is_active boolean,
  user_created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado: privilégio SuperAdmin obrigatório.';
  end if;

  return query
  select
    u.id as user_id,
    u.email::text,
    p.full_name,
    tm.id as membership_id,
    tm.clinic_id,
    c.display_name as clinic_name,
    tm.role,
    tm.is_active,
    u.created_at as user_created_at
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join public.tenant_memberships tm on tm.user_id = u.id
  left join public.clinics c on c.id = tm.clinic_id
  order by u.created_at desc;
end;
$$;

create or replace function public.sa_revoke_membership(
  p_membership_id uuid,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := (select auth.uid());
  v_tm public.tenant_memberships%rowtype;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado: privilégio SuperAdmin obrigatório.';
  end if;

  select * into v_tm from public.tenant_memberships where id = p_membership_id;
  if not found then
    raise exception 'Vínculo não encontrado.';
  end if;

  update public.tenant_memberships
  set is_active = false
  where id = p_membership_id;

  insert into public.platform_audit_logs (actor_id, action, target_clinic_id, target_user_id, reason)
  values (v_actor_id, 'membership.revoked', v_tm.clinic_id, v_tm.user_id, nullif(trim(coalesce(p_reason, '')), ''));
end;
$$;

create or replace function public.sa_check_platform_health()
returns table (
  db_ok boolean,
  checked_at timestamptz,
  recent_audit_events_24h bigint,
  active_clinics bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado: privilégio SuperAdmin obrigatório.';
  end if;

  return query
  select
    true as db_ok,
    now() as checked_at,
    (select count(*) from public.platform_audit_logs where created_at >= now() - interval '24 hours'),
    (select count(*) from public.clinics where account_status = 'active');
end;
$$;

revoke all on function public.sa_get_dashboard_metrics() from public, anon;
revoke all on function public.sa_list_tenants() from public, anon;
revoke all on function public.sa_create_tenant(text, text, text, text, text, uuid, text) from public, anon;
revoke all on function public.sa_update_tenant(uuid, text, text, text, uuid) from public, anon;
revoke all on function public.sa_change_tenant_status(uuid, text, text) from public, anon;
revoke all on function public.sa_list_users() from public, anon;
revoke all on function public.sa_revoke_membership(uuid, text) from public, anon;
revoke all on function public.sa_check_platform_health() from public, anon;

grant execute on function public.sa_get_dashboard_metrics() to authenticated;
grant execute on function public.sa_list_tenants() to authenticated;
grant execute on function public.sa_create_tenant(text, text, text, text, text, uuid, text) to authenticated;
grant execute on function public.sa_update_tenant(uuid, text, text, text, uuid) to authenticated;
grant execute on function public.sa_change_tenant_status(uuid, text, text) to authenticated;
grant execute on function public.sa_list_users() to authenticated;
grant execute on function public.sa_revoke_membership(uuid, text) to authenticated;
grant execute on function public.sa_check_platform_health() to authenticated;
