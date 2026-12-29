/**
 * Monta link direto wa.me com número brasileiro normalizado e mensagem contextualizada,
 * sem expor dados pessoais desnecessários na URL.
 */
export function buildWhatsAppLink(phone: string | null | undefined, customMessage?: string): string | null {
  if (!phone) return null
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 10) return null

  const normalized = digits.startsWith('55') && digits.length >= 12 ? digits : `55${digits}`
  const message =
    customMessage?.trim() ||
    'Olá! Estamos entrando em contato sobre a solicitação de agendamento da consulta.'

  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`
}
