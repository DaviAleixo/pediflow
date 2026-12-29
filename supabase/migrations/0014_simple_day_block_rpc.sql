-- PediFlow SaaS — RPC simples e exata para bloquear um dia inteiro no fuso horário da clínica

create or replace function public.create_clinic_day_block(
  p_clinic_id uuid,
  p_date date,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_starts_at timestamptz;
  v_ends_at timestamptz;
  v_block_id uuid;
begin
  if not public.has_tenant_access(p_clinic_id, array['owner', 'admin']) then
    raise exception 'Sem permissão para bloquear datas desta clínica.';
  end if;

  select timezone into v_tz
  from public.clinics
  where id = p_clinic_id;

  if v_tz is null then
    raise exception 'Clínica não encontrada.';
  end if;

  v_starts_at := (p_date::timestamp) at time zone v_tz;
  v_ends_at := ((p_date + 1)::timestamp) at time zone v_tz;

  insert into public.availability_blocks (clinic_id, starts_at, ends_at, reason, all_day)
  values (p_clinic_id, v_starts_at, v_ends_at, nullif(trim(coalesce(p_reason, '')), ''), true)
  returning id into v_block_id;

  return v_block_id;
end;
$$;

revoke all on function public.create_clinic_day_block(uuid, date, text) from public, anon;
grant execute on function public.create_clinic_day_block(uuid, date, text) to authenticated;
