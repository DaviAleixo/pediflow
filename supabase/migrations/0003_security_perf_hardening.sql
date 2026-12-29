-- PediFlow SaaS — Fase 03: Hardening de Segurança e Índices de Performance

-- 1. Restringir execução direta de funções internas de trigger e helper RLS
revoke all on function public.log_appointment_audit() from public, anon, authenticated;
revoke all on function public.log_clinic_audit() from public, anon, authenticated;
revoke all on function public.is_clinic_owner(uuid) from public, anon;
grant execute on function public.is_clinic_owner(uuid) to authenticated;

-- 2. Índices de cobertura para chaves estrangeiras
create index if not exists idx_appointments_patient_id on public.appointments(patient_id);
create index if not exists idx_appointments_guardian_id on public.appointments(guardian_id);
create index if not exists idx_audit_logs_actor_id on public.audit_logs(actor_id);

-- 3. Mover extensão btree_gist para schema extensions (se existir)
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'extensions') then
    alter extension btree_gist set schema extensions;
  end if;
end $$;
