/**
 * Aplica máscara brasileira de registro médico: CRM-UF 123456.
 */
export function formatBrazilianCrm(value: string): string {
  const withoutPrefix = value.replace(/^\s*crm[\s-]*/i, '')
  const letters = withoutPrefix.replace(/[^a-zA-Z]/g, '').slice(0, 2).toUpperCase()
  const digits = withoutPrefix.replace(/\D/g, '').slice(0, 7)

  if (!letters && !digits) return ''
  if (letters && digits) return `CRM-${letters} ${digits}`
  if (letters) return `CRM-${letters}`
  return `CRM ${digits}`
}
