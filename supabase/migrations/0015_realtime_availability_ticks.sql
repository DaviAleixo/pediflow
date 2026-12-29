-- PediFlow SaaS — Sinalizador público em tempo real (zero dados pessoais / LGPD)
-- Notifica visitantes públicos instantaneamente quando horários mudam por reserva, cancelamento, reagendamento ou bloqueio.

create table if not exists public.clinic_availability_ticks (
  clinic_id uuid primary key references public.clinics(id) on delete cascade,
  updated_at timestamptz not null default now()
);

alter table public.clinic_availability_ticks enable row level security;

create policy "availability_ticks_public_read" on public.clinic_availability_ticks
  for select to anon, authenticated
  using (true);

grant select on public.clinic_availability_ticks to anon, authenticated;

-- Backfill para clínicas já existentes
insert into public.clinic_availability_ticks (clinic_id, updated_at)
select id, now() from public.clinics
on conflict (clinic_id) do nothing;

create or replace function public.bump_clinic_availability_tick()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clinic_id uuid;
begin
  if tg_table_name = 'clinics' then
    v_clinic_id := coalesce(new.id, old.id);
  else
    v_clinic_id := coalesce(new.clinic_id, old.clinic_id);
  end if;

  if v_clinic_id is not null then
    insert into public.clinic_availability_ticks (clinic_id, updated_at)
    values (v_clinic_id, now())
    on conflict (clinic_id) do update set updated_at = now();
  end if;

  return coalesce(new, old);
end;
$$;

revoke all on function public.bump_clinic_availability_tick() from public, anon, authenticated;

create trigger trg_appointments_tick
  after insert or update or delete on public.appointments
  for each row execute function public.bump_clinic_availability_tick();

create trigger trg_availability_rules_tick
  after insert or update or delete on public.availability_rules
  for each row execute function public.bump_clinic_availability_tick();

create trigger trg_availability_blocks_tick
  after insert or update or delete on public.availability_blocks
  for each row execute function public.bump_clinic_availability_tick();

create trigger trg_clinics_tick
  after insert or update of slot_duration_minutes, min_advance_hours, max_advance_days, active, account_status on public.clinics
  for each row execute function public.bump_clinic_availability_tick();

alter publication supabase_realtime add table public.clinic_availability_ticks;
