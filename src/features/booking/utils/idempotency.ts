export interface BookingIdempotencyParams {
  clinicSlug: string
  slotStart: string
  patientName: string
  patientBirthDate: string
  guardianPhone: string
}

/**
 * Gera uma chave determinística de idempotência por tentativa de agendamento,
 * isolada por clínica (slug), horário, paciente e telefone do responsável.
 * Garante que cliques duplos, reenvios ou retentativas de rede retornem a mesma
 * reserva sem duplicar registros nem confundir empresas diferentes.
 */
export async function buildBookingIdempotencyKey(
  params: BookingIdempotencyParams,
): Promise<string> {
  const normalizedPayload = [
    params.clinicSlug.trim().toLowerCase(),
    new Date(params.slotStart).toISOString(),
    params.patientName.trim().toLowerCase().replace(/\s+/g, ' '),
    params.patientBirthDate.trim(),
    params.guardianPhone.replace(/\D/g, ''),
  ].join('|')

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(normalizedPayload)
    const digest = await crypto.subtle.digest('SHA-256', encoded)
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
    return `bk_${hex.slice(0, 32)}`
  }

  // Fallback determinístico caso WebCrypto não esteja disponível
  let hash = 2166136261
  for (let i = 0; i < normalizedPayload.length; i += 1) {
    hash ^= normalizedPayload.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return `bk_${(hash >>> 0).toString(16)}_${normalizedPayload.length}`
}
