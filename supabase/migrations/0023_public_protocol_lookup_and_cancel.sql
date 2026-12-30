-- PediFlow SaaS — Consulta pública e cancelamento de agendamento por protocolo (LGPD-safe)
-- Retorna apenas situação, data/horário, tipo de consulta e nome da clínica (sem dados pessoais).

create or replace function public.get_public_appointment_by_protocol(
  p_protocol text,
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
  v_protocol text := upper(trim(coalesce(p_protocol, '')));
  v_slug text := nullif(lower(trim(coalesce(p_clinic_slug, ''))), '');
begin
  if v_protocol = '' then
    raise exception 'Informe o código do protocolo.';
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
  where upper(a.protocol) = v_protocol
    and c.active = true
    and (v_slug is null or c.slug = v_slug)
  limit 1;
end;
$$;

revoke all on function public.get_public_appointment_by_protocol(text, text) from public;
grant execute on function public.get_public_appointment_by_protocol(text, text) to anon, authenticated;

create or replace function public.cancel_public_appointment_by_protocol(
  p_protocol text,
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
  v_protocol text := upper(trim(coalesce(p_protocol, '')));
  v_slug text := nullif(lower(trim(coalesce(p_clinic_slug, ''))), '');
  v_appt record;
begin
  if v_protocol = '' then
    raise exception 'Informe o código do protocolo.';
  end if;

  select
    a.id,
    a.clinic_id,
    a.protocol,
    a.status,
    a.starts_at,
    a.ends_at,
    a.consultation_type,
    c.display_name as clinic_name,
    c.slug as clinic_slug
  into v_appt
  from public.appointments a
  join public.clinics c on c.id = a.clinic_id
  where upper(a.protocol) = v_protocol
    and c.active = true
    and (v_slug is null or c.slug = v_slug)
  for update of a;

  if not found then
    raise exception 'Agendamento não encontrado para o protocolo informado.';
  end if;

  if v_appt.status = 'cancelled' then
    raise exception 'Este agendamento já está cancelado.';
  end if;

  if v_appt.status not in ('pending', 'confirmed', 'rescheduled') then
    raise exception 'Não é possível cancelar um agendamento já finalizado.';
  end if;

  if v_appt.starts_at <= now() then
    raise exception 'Não é possível cancelar um agendamento cujo horário já passou.';
  end if;

  update public.appointments
  set status = 'cancelled',
      updated_at = now()
  where id = v_appt.id;

  insert into public.audit_logs (clinic_id, actor_id, action, entity, entity_id, metadata)
  values (
    v_appt.clinic_id,
    null,
    'public_cancelled',
    'appointment',
    v_appt.id,
    jsonb_build_object('protocol', v_appt.protocol, 'source', 'public_protocol')
  );

  return query
  select
    v_appt.protocol,
    'cancelled'::text as status,
    v_appt.starts_at,
    v_appt.ends_at,
    v_appt.consultation_type,
    v_appt.clinic_name,
    v_appt.clinic_slug,
    false as can_cancel;
end;
$$;

revoke all on function public.cancel_public_appointment_by_protocol(text, text) from public;
grant execute on function public.cancel_public_appointment_by_protocol(text, text) to anon, authenticated;
