-- PediFlow SaaS — Concessão explícita de privilégios para role authenticated (protegida por RLS)
-- A role anon permanece sem privilégios diretos em nenhuma tabela.

grant select, insert, update, delete on
  public.clinics,
  public.availability_rules,
  public.availability_blocks,
  public.guardians,
  public.patients,
  public.appointments
to authenticated;

grant select on public.audit_logs to authenticated;
