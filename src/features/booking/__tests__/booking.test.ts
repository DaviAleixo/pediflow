import { describe, expect, it } from 'vitest'
import { publicBookingSchema } from '@/features/booking/schemas/bookingSchema'
import { buildBookingIdempotencyKey } from '@/features/booking/utils/idempotency'
import { formatBrazilianPhone } from '@/utils/phone'

describe('publicBookingSchema', () => {
  const validPayload = {
    patientName: 'Lucas Oliveira',
    patientCpf: '529.982.247-25',
    patientBirthDate: '2022-05-14',
    guardianPhone: '(11) 98765-4321',
    slotStart: '2026-12-10T12:00:00.000Z',
    insuranceName: 'Unimed',
    lgpdConsent: true,
  }

  it('aceita solicitação válida com os campos mínimos obrigatórios', () => {
    const result = publicBookingSchema.safeParse(validPayload)
    expect(result.success).toBe(true)
  })

  it('rejeita data de nascimento no futuro', () => {
    const result = publicBookingSchema.safeParse({
      ...validPayload,
      patientBirthDate: '2099-01-01',
    })
    expect(result.success).toBe(false)
  })

  it('rejeita telefone inválido sem DDD completo', () => {
    const result = publicBookingSchema.safeParse({
      ...validPayload,
      guardianPhone: '98765-4321',
    })
    expect(result.success).toBe(false)
  })

  it('exige consentimento LGPD explícito', () => {
    const result = publicBookingSchema.safeParse({
      ...validPayload,
      lgpdConsent: false,
    })
    expect(result.success).toBe(false)
  })

  it('exige convênio ou plano de saúde', () => {
    const result = publicBookingSchema.safeParse({
      ...validPayload,
      insuranceName: '   ',
    })
    expect(result.success).toBe(false)
  })

  it('rejeita CPF inválido ou vazio', () => {
    expect(
      publicBookingSchema.safeParse({ ...validPayload, patientCpf: '' }).success,
    ).toBe(false)
    expect(
      publicBookingSchema.safeParse({ ...validPayload, patientCpf: '111.111.111-11' }).success,
    ).toBe(false)
  })
})

describe('formatBrazilianPhone', () => {
  it('formata celular com 11 dígitos', () => {
    expect(formatBrazilianPhone('11987654321')).toBe('(11) 98765-4321')
  })

  it('formata telefone fixo com 10 dígitos', () => {
    expect(formatBrazilianPhone('1132654321')).toBe('(11) 3265-4321')
  })
})

describe('buildBookingIdempotencyKey', () => {
  const baseInput = {
    clinicSlug: 'clinica-alfa',
    slotStart: '2026-12-22T12:00:00.000Z',
    patientName: 'Lucas Oliveira',
    patientBirthDate: '2022-05-14',
    guardianPhone: '(11) 98765-4321',
  }

  it('gera a mesma chave para reenvios equivalentes na mesma clínica', async () => {
    const key1 = await buildBookingIdempotencyKey(baseInput)
    const key2 = await buildBookingIdempotencyKey({
      ...baseInput,
      clinicSlug: ' CLINICA-ALFA ',
      patientName: '  lucas   oliveira ',
      guardianPhone: '11987654321',
    })

    expect(key1).toBe(key2)
    expect(key1).toMatch(/^bk_/)
  })

  it('gera chaves distintas para empresas diferentes com o mesmo paciente e horário', async () => {
    const keyA = await buildBookingIdempotencyKey(baseInput)
    const keyB = await buildBookingIdempotencyKey({
      ...baseInput,
      clinicSlug: 'clinica-beta',
    })

    expect(keyA).not.toBe(keyB)
  })
})
