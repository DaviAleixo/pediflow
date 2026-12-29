import { useState, type ChangeEvent } from 'react'
import { Loader2, MapPin, Search } from 'lucide-react'
import { Alert, Button, Input } from '@/components/ui'
import {
  formatCep,
  formatStructuredAddress,
  lookupViaCep,
  type StructuredAddress,
} from '@/utils/cep'

interface AddressSectionProps {
  title?: string
  currentAddress: string
  onAddressChange: (formattedAddress: string) => void
}

export function AddressSection({
  title = 'Endereço do consultório (CEP)',
  currentAddress,
  onAddressChange,
}: AddressSectionProps) {
  const [fields, setFields] = useState<StructuredAddress>({
    cep: '',
    street: '',
    number: '',
    complement: '',
    neighborhood: '',
    city: '',
    state: '',
  })
  const [searching, setSearching] = useState(false)
  const [cepError, setCepError] = useState<string | null>(null)

  function updateField(patch: Partial<StructuredAddress>) {
    setFields((prev) => {
      const next = { ...prev, ...patch }
      const formatted = formatStructuredAddress(next)
      if (formatted) {
        onAddressChange(formatted)
      }
      return next
    })
  }

  async function handleLookup(rawCep: string) {
    const digits = rawCep.replace(/\D/g, '')
    if (digits.length !== 8) return

    setSearching(true)
    setCepError(null)
    try {
      const found = await lookupViaCep(digits)
      if (!found) {
        setCepError('CEP não encontrado. Preencha os campos manualmente.')
        return
      }
      updateField({
        cep: formatCep(digits),
        street: found.street,
        neighborhood: found.neighborhood,
        city: found.city,
        state: found.state,
      })
    } catch (err) {
      setCepError(err instanceof Error ? err.message : 'Erro ao buscar CEP.')
    } finally {
      setSearching(false)
    }
  }

  function handleCepChange(e: ChangeEvent<HTMLInputElement>) {
    const formatted = formatCep(e.target.value)
    setCepError(null)
    updateField({ cep: formatted })
    if (formatted.replace(/\D/g, '').length === 8) {
      void handleLookup(formatted)
    }
  }

  return (
    <div className="space-y-4 rounded-xl border border-border bg-surface-muted/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-primary-dark" aria-hidden="true" />
          <p className="text-sm font-medium text-text-main">{title}</p>
        </div>
        {currentAddress && (
          <span className="text-xs text-text-secondary">{currentAddress}</span>
        )}
      </div>

      {cepError && <Alert variant="warning">{cepError}</Alert>}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="sm:col-span-4">
          <Input
            label="CEP"
            placeholder="00000-000"
            inputMode="numeric"
            value={fields.cep}
            onChange={handleCepChange}
            rightElement={
              searching ? (
                <Loader2 className="h-4 w-4 animate-spin text-primary-dark" />
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Buscar CEP"
                  onClick={() => void handleLookup(fields.cep)}
                >
                  <Search className="h-3.5 w-3.5" />
                </Button>
              )
            }
          />
        </div>

        <div className="sm:col-span-6">
          <Input
            label="Logradouro (Rua / Av.)"
            placeholder="Av. Afonso Pena"
            value={fields.street}
            onChange={(e) => updateField({ street: e.target.value })}
          />
        </div>

        <div className="sm:col-span-2">
          <Input
            label="Número"
            placeholder="1500"
            value={fields.number}
            onChange={(e) => updateField({ number: e.target.value })}
          />
        </div>

        <div className="sm:col-span-4">
          <Input
            label="Complemento"
            placeholder="Sala 302"
            value={fields.complement}
            onChange={(e) => updateField({ complement: e.target.value })}
          />
        </div>

        <div className="sm:col-span-4">
          <Input
            label="Bairro"
            placeholder="Centro"
            value={fields.neighborhood}
            onChange={(e) => updateField({ neighborhood: e.target.value })}
          />
        </div>

        <div className="sm:col-span-3">
          <Input
            label="Cidade"
            placeholder="Belo Horizonte"
            value={fields.city}
            onChange={(e) => updateField({ city: e.target.value })}
          />
        </div>

        <div className="sm:col-span-1">
          <Input
            label="UF"
            placeholder="MG"
            maxLength={2}
            value={fields.state}
            onChange={(e) => updateField({ state: e.target.value.toUpperCase() })}
          />
        </div>
      </div>
    </div>
  )
}
