-- PediFlow SaaS — Suporte a múltiplos locais de atendimento (endereços adicionais por CEP)

alter table public.clinics
  add column if not exists additional_addresses jsonb not null default '[]'::jsonb;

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
  success_message text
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
    c.success_message
  from public.clinics c
  where c.slug = lower(trim(p_slug))
    and c.active = true
  limit 1;
$$;

grant execute on function public.get_public_clinic_profile(text) to anon, authenticated;
