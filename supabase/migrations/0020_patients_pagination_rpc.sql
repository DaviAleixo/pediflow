-- Paginação server-side para a tela de Pacientes com busca e histórico agregado no backend

create or replace function public.get_clinic_patients_page(
  p_clinic_id uuid,
  p_search text default null,
  p_page integer default 1,
  p_page_size integer default 15
)
returns table (
  id uuid,
  full_name text,
  birth_date date,
  created_at timestamptz,
  guardian_id uuid,
  guardian_full_name text,
  guardian_phone_whatsapp text,
  appointments jsonb,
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
begin
  if not public.has_tenant_access(p_clinic_id, array['owner', 'admin', 'staff']) then
    raise exception 'Sem permissão para consultar pacientes desta clínica.';
  end if;

  return query
  select
    p.id,
    p.full_name,
    p.birth_date,
    p.created_at,
    g.id as guardian_id,
    g.full_name as guardian_full_name,
    g.phone_whatsapp as guardian_phone_whatsapp,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', a.id,
            'starts_at', a.starts_at,
            'ends_at', a.ends_at,
            'status', a.status,
            'protocol', a.protocol
          )
          order by a.starts_at desc
        )
        from public.appointments a
        where a.patient_id = p.id
          and a.clinic_id = p_clinic_id
      ),
      '[]'::jsonb
    ) as appointments,
    count(*) over() as total_count
  from public.patients p
  left join public.guardians g on g.id = p.guardian_id
  where p.clinic_id = p_clinic_id
    and (
      v_search is null
      or p.full_name ilike '%' || v_search || '%'
      or (length(v_search_digits) > 0 and g.phone_whatsapp like '%' || v_search_digits || '%')
    )
  order by p.full_name asc
  limit v_page_size
  offset v_offset;
end;
$$;

grant execute on function public.get_clinic_patients_page(uuid, text, integer, integer) to authenticated;
