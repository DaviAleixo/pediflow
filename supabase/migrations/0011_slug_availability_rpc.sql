-- PediFlow SaaS — Verificação em tempo real de disponibilidade de slug (com lista de rotas reservadas)

create or replace function public.is_slug_available(
  p_slug text,
  p_exclude_clinic_id uuid default null
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_clean text := lower(trim(coalesce(p_slug, '')));
begin
  if v_clean !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    return false;
  end if;

  if v_clean in ('admin', 'superadmin', 'preview', 'login', 'onboarding', 'api', 'auth') then
    return false;
  end if;

  return not exists (
    select 1
    from public.clinics c
    where c.slug = v_clean
      and (p_exclude_clinic_id is null or c.id <> p_exclude_clinic_id)
  );
end;
$$;

grant execute on function public.is_slug_available(text, uuid) to anon, authenticated;
