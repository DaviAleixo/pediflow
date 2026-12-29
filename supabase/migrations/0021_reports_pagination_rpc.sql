-- Paginação e totalizadores server-side para a tela de Relatórios

create or replace function public.get_clinic_reports_page(
  p_clinic_id uuid,
  p_start_at timestamptz,
  p_end_at timestamptz,
  p_page integer default 1,
  p_page_size integer default 15
)
returns table (
  id uuid,
  protocol text,
  starts_at timestamptz,
  ends_at timestamptz,
  status text,
  insurance_name text,
  reason text,
  lgpd_consent_at timestamptz,
  lgpd_terms_version text,
  patient_full_name text,
  patient_birth_date date,
  guardian_phone_whatsapp text,
  total_count bigint,
  completed_count bigint,
  confirmed_count bigint,
  pending_count bigint,
  cancelled_count bigint,
  no_show_count bigint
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
begin
  if not public.has_tenant_access(p_clinic_id, array['owner', 'admin', 'staff']) then
    raise exception 'Sem permissão para consultar relatórios desta clínica.';
  end if;

  return query
  select
    a.id,
    a.protocol,
    a.starts_at,
    a.ends_at,
    a.status,
    a.insurance_name,
    a.reason,
    a.lgpd_consent_at,
    a.lgpd_terms_version,
    p.full_name as patient_full_name,
    p.birth_date as patient_birth_date,
    g.phone_whatsapp as guardian_phone_whatsapp,
    count(*) over() as total_count,
    count(*) filter (where a.status = 'completed') over() as completed_count,
    count(*) filter (where a.status in ('confirmed', 'rescheduled')) over() as confirmed_count,
    count(*) filter (where a.status = 'pending') over() as pending_count,
    count(*) filter (where a.status = 'cancelled') over() as cancelled_count,
    count(*) filter (where a.status = 'no_show') over() as no_show_count
  from public.appointments a
  left join public.patients p on p.id = a.patient_id
  left join public.guardians g on g.id = a.guardian_id
  where a.clinic_id = p_clinic_id
    and a.starts_at >= p_start_at
    and a.starts_at <= p_end_at
  order by a.starts_at asc
  limit v_page_size
  offset v_offset;
end;
$$;

grant execute on function public.get_clinic_reports_page(uuid, timestamptz, timestamptz, integer, integer) to authenticated;
