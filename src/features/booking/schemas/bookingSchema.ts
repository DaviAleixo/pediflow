import { z } from 'zod'
import { isValidCpf } from '@/utils/cpf'

export const publicBookingSchema = z.object({
  patientName: z
    .string()
    .trim()
    .min(3, 'Informe o nome completo do paciente (mínimo 3 caracteres).')
    .max(120, 'Nome muito longo.'),
  patientCpf: z
    .string()
    .min(1, 'Informe o CPF do paciente.')
    .refine((val) => isValidCpf(val), 'Informe um CPF válido com 11 dígitos.'),
  patientBirthDate: z
    .string()
    .min(1, 'Informe a data de nascimento do paciente.')
    .refine((val) => {
      const parsed = new Date(`${val}T00:00:00`)
      if (Number.isNaN(parsed.getTime())) return false
      const today = new Date()
      today.setHours(23, 59, 59, 999)
      return parsed <= today
    }, 'A data de nascimento não pode ser futura.'),
  guardianPhone: z
    .string()
    .min(1, 'Informe o telefone/WhatsApp do responsável.')
    .refine((val) => {
      const digits = val.replace(/\D/g, '')
      return digits.length === 10 || digits.length === 11
    }, 'Informe um telefone/WhatsApp válido com DDD.'),
  slotStart: z.string().min(1, 'Selecione um horário disponível.'),
  insuranceName: z
    .string()
    .trim()
    .min(2, 'Informe o convênio ou plano de saúde.')
    .max(120, 'Máximo de 120 caracteres.'),
  reason: z.string().trim().max(300, 'Máximo de 300 caracteres.').optional(),
  lgpdConsent: z.boolean().refine((val) => val === true, {
    message: 'É necessário concordar com o uso dos dados para agendamento (LGPD).',
  }),
})

export type PublicBookingFormValues = z.infer<typeof publicBookingSchema>
