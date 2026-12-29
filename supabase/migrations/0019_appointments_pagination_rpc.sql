-- Paginação server-side para a tela de Agendamentos com corte de meia-noite e busca no backend

create or replace function public.get_clinic_appointments_page(
  p_clinic_id uuid,
  p_status text default 'all',
  p_cutoff_at timestamptz default null,
  p_end_at timestamptz default null,
  p_search text default null,
  p_page integer default 1,
  p_page_size integer default 15
)
returns table (
  id uuid,
  clinic_id uuid,
  starts_at timestamptz,
  ends_at timestamptz,
  status text,
  consultation_type text,
  insurance_name text,
  reason text,
  protocol text,
  source text,
  admin_notes text,
  lgpd_consent_at timestamptz,
  lgpd_terms_version text,
  created_at timestamptz,
  patient_id uuid,
  patient_full_name text,
  patient_birth_date date,
  guardian_id uuid,
  guardian_full_name text,
  guardian_phone_whatsapp text,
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
    raise exception 'Sem permissão para consultar agendamentos desta clínica.';
  end if;

  return query
  select
    a.id,
    a.clinic_id,
    a.starts_at,
    a.ends_at,
    a.status,
    a.consultation_type,
    a.insurance_name,
    a.reason,
    a.protocol,
    a.source,
    a.admin_notes,
    a.lgpd_consent_at,
    a.lgpd_terms_version,
    a.created_at,
    p.id as patient_id,
    p.full_name as patient_full_name,
    p.birth_date as patient_birth_date,
    g.id as guardian_id,
    g.full_name as guardian_full_name,
    g.phone_whatsapp as guardian_phone_whatsapp,
    count(*) over() as total_count
  from public.appointments a
  left join public.patients p on p.id = a.patient_id
  left join public.guardians g on g.id = a.guardian_id
  where a.clinic_id = p_clinic_id
    and (v_status is null or v_status = 'all' or a.status = v_status)
    and (
      p_cutoff_at is null
      or a.status in ('pending', 'rescheduled')
      or a.starts_at >= p_cutoff_at
    )
    and (p_end_at is null or a.starts_at <= p_end_at)
    and (
      v_search is null
      or p.full_name ilike '%' || v_search || '%'
      or (length(v_search_digits) > 0 and g.phone_whatsapp like '%' || v_search_digits || '%')
    )
  order by a.starts_at asc
  limit v_page_size
  offset v_offset;
end;
$$;

grant execute on function public.get_clinic_appointments_page(uuid, text, timestamptz, timestamptz, text, integer, integer) to authenticated;
