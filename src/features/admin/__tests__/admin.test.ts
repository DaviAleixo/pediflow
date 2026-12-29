import { describe, expect, it } from 'vitest'
import { canTransitionTo } from '@/features/admin/components/appointmentStatus'
import { buildCsvContent } from '@/features/admin/utils/exportCsv'
import { buildWhatsAppLink } from '@/services/whatsapp/whatsappLink'
import { formatBrazilianCrm } from '@/utils/crm'
import { formatCep, formatStructuredAddress } from '@/utils/cep'

describe('canTransitionTo', () => {
  it('permite confirmar ou cancelar um agendamento pendente', () => {
    expect(canTransitionTo('pending', 'confirmed')).toBe(true)
    expect(canTransitionTo('pending', 'cancelled')).toBe(true)
    expect(canTransitionTo('pending', 'completed')).toBe(false)
  })

  it('permite marcar confirmado como realizado, não compareceu, reagendado ou cancelado', () => {
    expect(canTransitionTo('confirmed', 'completed')).toBe(true)
    expect(canTransitionTo('confirmed', 'no_show')).toBe(true)
    expect(canTransitionTo('confirmed', 'rescheduled')).toBe(true)
    expect(canTransitionTo('confirmed', 'cancelled')).toBe(true)
  })

  it('bloqueia alterações após status terminal', () => {
    expect(canTransitionTo('cancelled', 'confirmed')).toBe(false)
    expect(canTransitionTo('completed', 'cancelled')).toBe(false)
    expect(canTransitionTo('no_show', 'confirmed')).toBe(false)
  })
})

describe('buildWhatsAppLink', () => {
  it('normaliza telefone brasileiro com DDI 55 e mensagem contextual', () => {
    const link = buildWhatsAppLink('(11) 98765-4321')
    expect(link).toContain('https://wa.me/5511987654321?text=')
  })

  it('retorna null para telefone ausente ou inválido', () => {
    expect(buildWhatsAppLink(null)).toBeNull()
    expect(buildWhatsAppLink('123')).toBeNull()
  })
})

describe('formatBrazilianCrm', () => {
  it('formata UF e número no padrão CRM-UF 123456', () => {
    expect(formatBrazilianCrm('mg123456')).toBe('CRM-MG 123456')
    expect(formatBrazilianCrm('CRM-SP 98765')).toBe('CRM-SP 98765')
  })

  it('limpa o campo quando não há letras nem dígitos', () => {
    expect(formatBrazilianCrm('CRM-')).toBe('')
    expect(formatBrazilianCrm('')).toBe('')
  })
})

describe('CEP e endereço estruturado', () => {
  it('aplica máscara de CEP 00000-000', () => {
    expect(formatCep('30130005')).toBe('30130-005')
  })

  it('formata endereço completo profissional', () => {
    const formatted = formatStructuredAddress({
      cep: '30130005',
      street: 'Av. Afonso Pena',
      number: '1500',
      complement: 'Sala 302',
      neighborhood: 'Centro',
      city: 'Belo Horizonte',
      state: 'mg',
    })
    expect(formatted).toBe(
      'Av. Afonso Pena, 1500, Sala 302 • Centro, Belo Horizonte - MG • CEP 30130-005',
    )
  })
})

describe('buildCsvContent', () => {
  it('gera CSV com BOM UTF-8, separador ponto-e-vírgula e escape de aspas', () => {
    const csv = buildCsvContent(['Paciente', 'Obs'], [['Ana "Lú"', 'Sem febre']])
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toContain('"Paciente";"Obs"')
    expect(csv).toContain('"Ana ""Lú""";"Sem febre"')
  })
})
