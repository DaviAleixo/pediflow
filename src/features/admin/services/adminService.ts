import { supabase } from '@/services/supabase/client'
import type { Database } from '@/types/database.types'

export type AppointmentStatus =
  | 'pending'
  | 'confirmed'
  | 'rescheduled'
  | 'cancelled'
  | 'completed'
  | 'no_show'

export type AvailabilityRuleRow = Database['public']['Tables']['availability_rules']['Row']
export type AvailabilityBlockRow = Database['public']['Tables']['availability_blocks']['Row']
export type ClinicRow = Database['public']['Tables']['clinics']['Row']
export type ClinicInsuranceRow = Database['public']['Tables']['clinic_insurances']['Row']

export interface AdminAppointmentItem {
  id: string
  clinic_id: string
  starts_at: string
  ends_at: string
  status: AppointmentStatus
  consultation_type: string
  insurance_name: string | null
  reason: string | null
  protocol: string
  source: string
  admin_notes: string | null
  lgpd_consent_at: string | null
  lgpd_terms_version: string | null
  created_at: string
  patient: {
    id: string
    full_name: string
    birth_date: string
  } | null
  guardian: {
    id: string
    full_name: string
    phone_whatsapp: string
  } | null
}

export interface PatientWithHistory {
  id: string
  full_name: string
  birth_date: string
  created_at: string
  guardian: {
    id: string
    full_name: string
    phone_whatsapp: string
  } | null
  appointments: Array<{
    id: string
    starts_at: string
    ends_at: string
    status: AppointmentStatus
    protocol: string
  }>
}

export async function fetchClinicAppointments(
  clinicId: string,
  options?: {
    status?: AppointmentStatus | 'all'
    startIso?: string
    endIso?: string
  },
): Promise<AdminAppointmentItem[]> {
  let query = supabase
    .from('appointments')
    .select(
      'id, clinic_id, starts_at, ends_at, status, consultation_type, insurance_name, reason, protocol, source, admin_notes, lgpd_consent_at, lgpd_terms_version, created_at, patient:patients(id, full_name, birth_date), guardian:guardians(id, full_name, phone_whatsapp)',
    )
    .eq('clinic_id', clinicId)
    .order('starts_at', { ascending: true })

  if (options?.status && options.status !== 'all') {
    query = query.eq('status', options.status)
  }
  if (options?.startIso) {
    query = query.gte('starts_at', options.startIso)
  }
  if (options?.endIso) {
    query = query.lte('starts_at', options.endIso)
  }

  const { data, error } = await query
  if (error) throw new Error('Não foi possível carregar os agendamentos.')

  return (data ?? []).map((row) => ({
    ...row,
    status: row.status as AppointmentStatus,
    patient: Array.isArray(row.patient) ? (row.patient[0] ?? null) : row.patient,
    guardian: Array.isArray(row.guardian) ? (row.guardian[0] ?? null) : row.guardian,
  }))
}

export interface PaginatedAppointmentsResult {
  items: AdminAppointmentItem[]
  totalCount: number
}

export async function fetchClinicAppointmentsPage(
  clinicId: string,
  options: {
    status?: AppointmentStatus | 'all'
    cutoffIso?: string
    endIso?: string
    search?: string
    page: number
    pageSize: number
  },
): Promise<PaginatedAppointmentsResult> {
  const { data, error } = await supabase.rpc('get_clinic_appointments_page', {
    p_clinic_id: clinicId,
    p_status: options.status ?? 'all',
    p_cutoff_at: options.cutoffIso ?? undefined,
    p_end_at: options.endIso ?? undefined,
    p_search: options.search?.trim() || undefined,
    p_page: options.page,
    p_page_size: options.pageSize,
  })

  if (error) {
    throw new Error('Não foi possível carregar os agendamentos.')
  }

  const rows = data ?? []
  const totalCount = rows[0]?.total_count ? Number(rows[0].total_count) : 0

  const items: AdminAppointmentItem[] = rows.map((row) => ({
    id: row.id,
    clinic_id: row.clinic_id,
    starts_at: row.starts_at,
    ends_at: row.ends_at,
    status: row.status as AppointmentStatus,
    consultation_type: row.consultation_type,
    insurance_name: row.insurance_name,
    reason: row.reason,
    protocol: row.protocol,
    source: row.source,
    admin_notes: row.admin_notes,
    lgpd_consent_at: row.lgpd_consent_at,
    lgpd_terms_version: row.lgpd_terms_version,
    created_at: row.created_at,
    patient: row.patient_id
      ? {
          id: row.patient_id,
          full_name: row.patient_full_name,
          birth_date: row.patient_birth_date,
        }
      : null,
    guardian: row.guardian_id
      ? {
          id: row.guardian_id,
          full_name: row.guardian_full_name,
          phone_whatsapp: row.guardian_phone_whatsapp,
        }
      : null,
  }))

  return { items, totalCount }
}

export interface PaginatedPatientsResult {
  items: PatientWithHistory[]
  totalCount: number
}

export async function fetchPatientsWithHistoryPage(
  clinicId: string,
  options: {
    search?: string
    page: number
    pageSize: number
  },
): Promise<PaginatedPatientsResult> {
  const { data, error } = await supabase.rpc('get_clinic_patients_page', {
    p_clinic_id: clinicId,
    p_search: options.search?.trim() || undefined,
    p_page: options.page,
    p_page_size: options.pageSize,
  })

  if (error) {
    throw new Error('Não foi possível carregar os pacientes.')
  }

  const rows = data ?? []
  const totalCount = rows[0]?.total_count ? Number(rows[0].total_count) : 0

  const items: PatientWithHistory[] = rows.map((row) => ({
    id: row.id,
    full_name: row.full_name,
    birth_date: row.birth_date,
    created_at: row.created_at,
    guardian: row.guardian_id
      ? {
          id: row.guardian_id,
          full_name: row.guardian_full_name,
          phone_whatsapp: row.guardian_phone_whatsapp,
        }
      : null,
    appointments: Array.isArray(row.appointments)
      ? (row.appointments as PatientWithHistory['appointments'])
      : [],
  }))

  return { items, totalCount }
}

export interface ReportAppointmentRow {
  id: string
  protocol: string
  starts_at: string
  ends_at: string
  status: AppointmentStatus
  insurance_name: string | null
  reason: string | null
  lgpd_consent_at: string | null
  lgpd_terms_version: string | null
  patient_full_name: string | null
  patient_birth_date: string | null
  guardian_phone_whatsapp: string | null
}

export interface PaginatedReportsResult {
  items: ReportAppointmentRow[]
  summary: {
    total: number
    completed: number
    confirmed: number
    pending: number
    cancelled: number
    noShow: number
  }
}

export async function fetchClinicReportsPage(
  clinicId: string,
  options: {
    startIso: string
    endIso: string
    page: number
    pageSize: number
  },
): Promise<PaginatedReportsResult> {
  const { data, error } = await supabase.rpc('get_clinic_reports_page', {
    p_clinic_id: clinicId,
    p_start_at: options.startIso,
    p_end_at: options.endIso,
    p_page: options.page,
    p_page_size: options.pageSize,
  })

  if (error) {
    throw new Error('Não foi possível carregar o relatório.')
  }

  const rows = data ?? []
  const first = rows[0]

  return {
    items: rows.map((row) => ({
      id: row.id,
      protocol: row.protocol,
      starts_at: row.starts_at,
      ends_at: row.ends_at,
      status: row.status as AppointmentStatus,
      insurance_name: row.insurance_name,
      reason: row.reason,
      lgpd_consent_at: row.lgpd_consent_at,
      lgpd_terms_version: row.lgpd_terms_version,
      patient_full_name: row.patient_full_name,
      patient_birth_date: row.patient_birth_date,
      guardian_phone_whatsapp: row.guardian_phone_whatsapp,
    })),
    summary: {
      total: first ? Number(first.total_count) : 0,
      completed: first ? Number(first.completed_count) : 0,
      confirmed: first ? Number(first.confirmed_count) : 0,
      pending: first ? Number(first.pending_count) : 0,
      cancelled: first ? Number(first.cancelled_count) : 0,
      noShow: first ? Number(first.no_show_count) : 0,
    },
  }
}

export type WaitlistStatus = 'waiting' | 'contacted' | 'scheduled' | 'cancelled'
export type WaitlistPreferredPeriod = 'any' | 'morning' | 'afternoon'

export interface WaitlistEntryRow {
  id: string
  clinic_id: string
  patient_name: string
  patient_birth_date: string
  guardian_phone: string
  insurance_name: string
  preferred_period: WaitlistPreferredPeriod
  reason: string | null
  status: WaitlistStatus
  lgpd_consent_at: string
  lgpd_terms_version: string
  appointment_id: string | null
  created_at: string
}

export interface PaginatedWaitlistResult {
  items: WaitlistEntryRow[]
  totalCount: number
}

export async function fetchClinicWaitlistPage(
  clinicId: string,
  options: {
    status?: WaitlistStatus | 'all'
    search?: string
    page: number
    pageSize: number
  },
): Promise<PaginatedWaitlistResult> {
  const { data, error } = await supabase.rpc('get_clinic_waitlist_page', {
    p_clinic_id: clinicId,
    p_status: options.status ?? 'all',
    p_search: options.search?.trim() || undefined,
    p_page: options.page,
    p_page_size: options.pageSize,
  })

  if (error) {
    throw new Error('Não foi possível carregar a fila de espera.')
  }

  const rows = data ?? []
  const totalCount = rows[0]?.total_count ? Number(rows[0].total_count) : 0

  return {
    items: rows.map((row) => ({
      id: row.id,
      clinic_id: row.clinic_id,
      patient_name: row.patient_name,
      patient_birth_date: row.patient_birth_date,
      guardian_phone: row.guardian_phone,
      insurance_name: row.insurance_name,
      preferred_period: row.preferred_period as WaitlistPreferredPeriod,
      reason: row.reason,
      status: row.status as WaitlistStatus,
      lgpd_consent_at: row.lgpd_consent_at,
      lgpd_terms_version: row.lgpd_terms_version,
      appointment_id: row.appointment_id,
      created_at: row.created_at,
    })),
    totalCount,
  }
}

export async function updateWaitlistStatus(waitlistId: string, status: WaitlistStatus) {
  const { error } = await supabase
    .from('waitlist_entries')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', waitlistId)

  if (error) {
    throw new Error(error.message || 'Erro ao atualizar status na fila de espera.')
  }
}

export interface MatchingWaitlistEntry {
  id: string
  patient_name: string
  patient_birth_date: string
  guardian_phone: string
  insurance_name: string
  preferred_period: WaitlistPreferredPeriod
  status: WaitlistStatus
  created_at: string
}

export async function fetchMatchingWaitlistForSlot(
  clinicId: string,
  slotStart: string,
): Promise<MatchingWaitlistEntry[]> {
  const { data, error } = await supabase.rpc('get_matching_waitlist_for_slot', {
    p_clinic_id: clinicId,
    p_slot_start: slotStart,
  })

  if (error) {
    throw new Error('Erro ao consultar pacientes compatíveis na fila de espera.')
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    patient_name: row.patient_name,
    patient_birth_date: row.patient_birth_date,
    guardian_phone: row.guardian_phone,
    insurance_name: row.insurance_name,
    preferred_period: row.preferred_period as WaitlistPreferredPeriod,
    status: row.status as WaitlistStatus,
    created_at: row.created_at,
  }))
}

export async function convertWaitlistToAppointment(waitlistId: string, slotStart: string) {
  const { data, error } = await supabase.rpc('convert_waitlist_to_appointment', {
    p_waitlist_id: waitlistId,
    p_slot_start: slotStart,
  })

  if (error) {
    throw new Error(error.message || 'Não foi possível encaixar o paciente neste horário.')
  }

  return data?.[0] ?? null
}

export async function updateAppointmentStatus(
  appointmentId: string,
  status: AppointmentStatus,
  adminNotes?: string,
) {
  const payload: Database['public']['Tables']['appointments']['Update'] = { status }
  if (adminNotes !== undefined) {
    payload.admin_notes = adminNotes
  }

  const { error } = await supabase.from('appointments').update(payload).eq('id', appointmentId)
  if (error) throw new Error(error.message || 'Não foi possível atualizar o status.')
}

export async function rescheduleAppointment(appointmentId: string, newStartsAt: string) {
  const { data, error } = await supabase.rpc('reschedule_appointment', {
    p_appointment_id: appointmentId,
    p_new_starts_at: newStartsAt,
  })
  if (error) throw new Error(error.message || 'Não foi possível reagendar a consulta.')
  return data?.[0] ?? null
}

export async function fetchPatientsWithHistory(clinicId: string): Promise<PatientWithHistory[]> {
  const { data, error } = await supabase
    .from('patients')
    .select(
      'id, full_name, birth_date, created_at, guardian:guardians(id, full_name, phone_whatsapp), appointments(id, starts_at, ends_at, status, protocol)',
    )
    .eq('clinic_id', clinicId)
    .order('full_name', { ascending: true })

  if (error) throw new Error('Não foi possível carregar os pacientes.')

  return (data ?? []).map((row) => ({
    id: row.id,
    full_name: row.full_name,
    birth_date: row.birth_date,
    created_at: row.created_at,
    guardian: Array.isArray(row.guardian) ? (row.guardian[0] ?? null) : row.guardian,
    appointments: (row.appointments ?? [])
      .map((a) => ({ ...a, status: a.status as AppointmentStatus }))
      .sort((a, b) => new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime()),
  }))
}

export async function fetchAvailabilityData(clinicId: string) {
  const [rulesRes, blocksRes] = await Promise.all([
    supabase
      .from('availability_rules')
      .select('*')
      .eq('clinic_id', clinicId)
      .order('day_of_week', { ascending: true }),
    supabase
      .from('availability_blocks')
      .select('*')
      .eq('clinic_id', clinicId)
      .order('starts_at', { ascending: true }),
  ])

  if (rulesRes.error) throw new Error('Não foi possível carregar os horários semanais.')
  if (blocksRes.error) throw new Error('Não foi possível carregar os bloqueios.')

  return {
    rules: rulesRes.data ?? [],
    blocks: blocksRes.data ?? [],
  }
}

export interface AvailabilityRuleInput {
  day_of_week: number
  start_time: string
  end_time: string
  break_start: string | null
  break_end: string | null
  is_active: boolean
  max_daily_appointments: number | null
}

export async function saveClinicAvailability(params: {
  clinicId: string
  slotDurationMinutes: number
  minAdvanceHours: number
  maxAdvanceDays: number
  rules: AvailabilityRuleInput[]
}) {
  const { error } = await supabase.rpc('save_clinic_availability', {
    p_clinic_id: params.clinicId,
    p_slot_duration_minutes: params.slotDurationMinutes,
    p_min_advance_hours: params.minAdvanceHours,
    p_max_advance_days: params.maxAdvanceDays,
    p_rules: params.rules.map((r) => ({ ...r })),
  })

  if (error) throw new Error(error.message || 'Erro ao salvar disponibilidade.')
}

export async function countConflictingAppointments(
  clinicId: string,
  startsAt: string,
  endsAt: string,
): Promise<number> {
  const { data, error } = await supabase.rpc('count_conflicting_appointments_for_block', {
    p_clinic_id: clinicId,
    p_starts_at: startsAt,
    p_ends_at: endsAt,
  })
  if (error) throw new Error('Erro ao verificar conflitos de agenda.')
  return data ?? 0
}

export async function createDayBlock(clinicId: string, date: string, reason?: string) {
  const { data, error } = await supabase.rpc('create_clinic_day_block', {
    p_clinic_id: clinicId,
    p_date: date,
    p_reason: reason?.trim() || undefined,
  })
  if (error) throw new Error(error.message || 'Erro ao bloquear dia.')
  return data
}

export async function deleteAvailabilityBlock(blockId: string) {
  const { error } = await supabase.from('availability_blocks').delete().eq('id', blockId)
  if (error) throw new Error(error.message || 'Erro ao remover bloqueio.')
}

export async function updateClinicSettings(
  clinicId: string,
  payload: Database['public']['Tables']['clinics']['Update'],
) {
  const { error } = await supabase.from('clinics').update(payload).eq('id', clinicId)
  if (error) throw new Error(error.message || 'Erro ao atualizar configurações.')
}

export async function fetchClinicInsurances(clinicId: string): Promise<ClinicInsuranceRow[]> {
  const { data, error } = await supabase
    .from('clinic_insurances')
    .select('*')
    .eq('clinic_id', clinicId)
    .order('name', { ascending: true })

  if (error) throw new Error('Não foi possível carregar os convênios.')
  return data ?? []
}

export interface ClinicInsuranceInput {
  name: string
  is_active: boolean
  allowed_days: number[]
}

export async function saveClinicInsurances(clinicId: string, items: ClinicInsuranceInput[]) {
  const cleaned = items
    .map((item) => ({
      clinic_id: clinicId,
      name: item.name.trim(),
      is_active: item.is_active,
      allowed_days: Array.from(new Set(item.allowed_days)).sort((a, b) => a - b),
    }))
    .filter((item) => item.name.length > 0)

  const { error: deleteError } = await supabase
    .from('clinic_insurances')
    .delete()
    .eq('clinic_id', clinicId)

  if (deleteError) throw new Error(deleteError.message || 'Erro ao atualizar convênios.')

  if (cleaned.length > 0) {
    const { error: insertError } = await supabase.from('clinic_insurances').insert(cleaned)
    if (insertError) throw new Error(insertError.message || 'Erro ao salvar convênios.')
  }
}
