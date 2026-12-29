import { supabase } from '@/services/supabase/client'
import type { Database } from '@/types/database.types'

export type PublicClinicProfile =
  Database['public']['Functions']['get_public_clinic_profile']['Returns'][number]

export type PublicClinicInsurance =
  Database['public']['Functions']['get_public_clinic_insurances']['Returns'][number]

export type AvailableSlot =
  Database['public']['Functions']['get_available_slots']['Returns'][number]

export type PublicAppointmentConfirmation =
  Database['public']['Functions']['create_public_appointment_request']['Returns'][number]

export async function fetchPublicClinicProfile(slug: string): Promise<PublicClinicProfile | null> {
  const normalizedSlug = slug.trim().toLowerCase()
  if (!normalizedSlug) return null

  const { data, error } = await supabase.rpc('get_public_clinic_profile', {
    p_slug: normalizedSlug,
  })

  if (error) {
    throw new Error('Não foi possível carregar os dados da clínica.')
  }

  return data?.[0] ?? null
}

export async function fetchPublicClinicInsurances(
  slug: string,
): Promise<PublicClinicInsurance[]> {
  const normalizedSlug = slug.trim().toLowerCase()
  if (!normalizedSlug) return []

  const { data, error } = await supabase.rpc('get_public_clinic_insurances', {
    p_slug: normalizedSlug,
  })

  if (error) {
    return []
  }

  return data ?? []
}

export async function fetchAvailableDates(
  slug: string,
  startDate: string,
  endDate: string,
  insuranceName?: string,
): Promise<string[]> {
  const { data, error } = await supabase.rpc('get_available_dates', {
    p_clinic_slug: slug.trim().toLowerCase(),
    p_start_date: startDate,
    p_end_date: endDate,
    p_insurance_name: insuranceName?.trim() || undefined,
  })

  if (error) {
    throw new Error('Não foi possível consultar as datas disponíveis.')
  }

  return (data ?? []).map((row) => row.available_date)
}

export async function fetchAvailableSlots(
  slug: string,
  date: string,
  insuranceName?: string,
): Promise<AvailableSlot[]> {
  const { data, error } = await supabase.rpc('get_available_slots', {
    p_clinic_slug: slug.trim().toLowerCase(),
    p_date: date,
    p_insurance_name: insuranceName?.trim() || undefined,
  })

  if (error) {
    throw new Error('Não foi possível consultar os horários disponíveis.')
  }

  return data ?? []
}

export interface SubmitPublicBookingInput {
  clinicSlug: string
  slotStart: string
  patientName: string
  patientBirthDate: string
  guardianPhone: string
  insuranceName?: string
  reason?: string
  lgpdConsent: boolean
  lgpdTermsVersion?: string
  idempotencyKey?: string
}

export async function submitPublicBookingRequest(
  input: SubmitPublicBookingInput,
): Promise<PublicAppointmentConfirmation> {
  const { data, error } = await supabase.rpc('create_public_appointment_request', {
    p_clinic_slug: input.clinicSlug.trim().toLowerCase(),
    p_slot_start: input.slotStart,
    p_guardian_phone: input.guardianPhone,
    p_patient_name: input.patientName,
    p_patient_birth_date: input.patientBirthDate,
    p_insurance_name: input.insuranceName?.trim() || undefined,
    p_reason: input.reason?.trim() || undefined,
    p_lgpd_consent: input.lgpdConsent,
    p_lgpd_terms_version: input.lgpdTermsVersion?.trim() || undefined,
    p_idempotency_key: input.idempotencyKey,
  })

  if (error) {
    throw new Error(error.message || 'Não foi possível registrar sua solicitação de agendamento.')
  }

  const created = data?.[0]
  if (!created) {
    throw new Error('Resposta inesperada ao registrar o agendamento.')
  }

  return created
}

export interface SubmitPublicWaitlistInput {
  clinicSlug: string
  patientName: string
  patientBirthDate: string
  guardianPhone: string
  insuranceName: string
  preferredPeriod: 'any' | 'morning' | 'afternoon'
  reason?: string
  lgpdConsent: boolean
  lgpdTermsVersion?: string
}

export async function submitPublicWaitlistEntry(input: SubmitPublicWaitlistInput) {
  const { data, error } = await supabase.rpc('create_public_waitlist_entry', {
    p_clinic_slug: input.clinicSlug.trim().toLowerCase(),
    p_patient_name: input.patientName,
    p_patient_birth_date: input.patientBirthDate,
    p_guardian_phone: input.guardianPhone,
    p_insurance_name: input.insuranceName.trim(),
    p_preferred_period: input.preferredPeriod,
    p_reason: input.reason?.trim() || undefined,
    p_lgpd_consent: input.lgpdConsent,
    p_lgpd_terms_version: input.lgpdTermsVersion?.trim() || undefined,
  })

  if (error) {
    throw new Error(error.message || 'Não foi possível registrar sua entrada na fila de espera.')
  }

  return data?.[0] ?? null
}
