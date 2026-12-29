export interface StructuredAddress {
  cep: string
  street: string
  number: string
  complement: string
  neighborhood: string
  city: string
  state: string
}

export function formatCep(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8)
  if (digits.length <= 5) return digits
  return `${digits.slice(0, 5)}-${digits.slice(5)}`
}

export async function lookupViaCep(cep: string): Promise<{
  street: string
  neighborhood: string
  city: string
  state: string
} | null> {
  const digits = cep.replace(/\D/g, '')
  if (digits.length !== 8) return null

  const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`)
  if (!response.ok) {
    throw new Error('Não foi possível consultar o CEP.')
  }

  const data = (await response.json()) as {
    erro?: boolean
    logradouro?: string
    bairro?: string
    localidade?: string
    uf?: string
  }

  if (data.erro) return null

  return {
    street: data.logradouro ?? '',
    neighborhood: data.bairro ?? '',
    city: data.localidade ?? '',
    state: data.uf ?? '',
  }
}

export function formatStructuredAddress(addr: StructuredAddress): string {
  const mainPart = [addr.street.trim(), addr.number.trim(), addr.complement.trim()]
    .filter(Boolean)
    .join(', ')

  const cityState =
    addr.city.trim() && addr.state.trim()
      ? `${addr.city.trim()} - ${addr.state.trim().toUpperCase()}`
      : addr.city.trim() || addr.state.trim().toUpperCase()

  const regionPart = [addr.neighborhood.trim(), cityState].filter(Boolean).join(', ')
  const cepPart = addr.cep.replace(/\D/g, '').length === 8 ? `CEP ${formatCep(addr.cep)}` : ''

  return [mainPart, regionPart, cepPart].filter(Boolean).join(' • ')
}
