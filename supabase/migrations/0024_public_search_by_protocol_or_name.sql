-- PediFlow SaaS — Busca pública de agendamento por protocolo ou nome do paciente (LGPD-safe)
-- Retorna apenas protocolo, situação, data/horário, tipo de atendimento e clínica (sem dados pessoais).

create or replace function public.search_public_appointments(
  p_query text,
  p_clinic_slug text default null
)
returns table (
  protocol text,
  status text,
  starts_at timestamptz,
  ends_at timestamptz,
  consultation_type text,
  clinic_name text,
  clinic_slug text,
  can_cancel boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_raw text := trim(coalesce(p_query, ''));
  v_upper text := upper(v_raw);
  v_slug text := nullif(lower(trim(coalesce(p_clinic_slug, ''))), '');
begin
  if v_raw = '' then
    raise exception 'Informe o protocolo ou o nome do paciente.';
  end if;

  if v_upper !~ '^PF-' and length(v_raw) < 3 then
    raise exception 'Digite pelo menos 3 letras para pesquisar pelo nome.';
  end if;

  return query
  select
    a.protocol,
    a.status,
    a.starts_at,
    a.ends_at,
    a.consultation_type,
    c.display_name as clinic_name,
    c.slug as clinic_slug,
    (a.status in ('pending', 'confirmed', 'rescheduled') and a.starts_at > now()) as can_cancel
  from public.appointments a
  join public.clinics c on c.id = a.clinic_id
  join public.patients p on p.id = a.patient_id
  where c.active = true
    and (v_slug is null or c.slug = v_slug)
    and (
      upper(a.protocol) = v_upper
      or p.full_name ilike ('%' || v_raw || '%')
    )
  order by a.starts_at desc
  limit 10;
end;
$$;

revoke all on function public.search_public_appointments(text, text) from public;
grant execute on function public.search_public_appointments(text, text) to anon, authenticated;
