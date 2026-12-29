import { useEffect, useState, type InputHTMLAttributes } from 'react'
import { CheckCircle2, Globe, Loader2, XCircle } from 'lucide-react'
import { Input } from '@/components/ui/Input'
import { supabase } from '@/services/supabase/client'

export interface SlugInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string
  value: string
  excludeClinicId?: string
  error?: string
  onAvailabilityChange?: (available: boolean | null) => void
}

export function SlugInput({
  label = 'Slug público',
  value,
  excludeClinicId,
  error,
  onAvailabilityChange,
  ...props
}: SlugInputProps) {
  const [status, setStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle')

  useEffect(() => {
    const clean = value.trim().toLowerCase()
    if (!clean || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(clean)) {
      setStatus('idle')
      onAvailabilityChange?.(null)
      return
    }

    let active = true
    setStatus('checking')

    const timer = window.setTimeout(async () => {
      const { data, error: rpcError } = await supabase.rpc('is_slug_available', {
        p_slug: clean,
        p_exclude_clinic_id: excludeClinicId || undefined,
      })

      if (!active) return
      if (rpcError) {
        setStatus('idle')
        onAvailabilityChange?.(null)
        return
      }

      const ok = Boolean(data)
      setStatus(ok ? 'available' : 'taken')
      onAvailabilityChange?.(ok)
    }, 350)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [value, excludeClinicId, onAvailabilityChange])

  const rightIcon =
    status === 'checking' ? (
      <Loader2 className="h-4 w-4 animate-spin text-text-muted" />
    ) : status === 'available' ? (
      <CheckCircle2 className="h-4 w-4 text-success" />
    ) : status === 'taken' ? (
      <XCircle className="h-4 w-4 text-error" />
    ) : null

  const derivedError =
    error || (status === 'taken' ? 'Este slug já está em uso ou é reservado. Escolha outro.' : undefined)

  const hint =
    status === 'available'
      ? `Link disponível: /${value.trim().toLowerCase()}`
      : 'Endereço público: /seu-slug (apenas letras minúsculas, números e hífens)'

  return (
    <Input
      label={label}
      type="text"
      leftIcon={<Globe className="h-4 w-4" />}
      rightIcon={rightIcon}
      value={value}
      error={derivedError}
      hint={hint}
      {...props}
    />
  )
}
