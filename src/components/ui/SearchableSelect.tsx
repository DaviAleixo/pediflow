import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { cn } from '@/utils/cn'

export interface SearchableSelectProps {
  label?: string
  hint?: string
  error?: string
  placeholder?: string
  searchPlaceholder?: string
  emptyMessage?: string
  options: readonly string[]
  value?: string
  onChange: (value: string) => void
  required?: boolean
  disabled?: boolean
  className?: string
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export function SearchableSelect({
  label,
  hint,
  error,
  placeholder = 'Selecione uma opção',
  searchPlaceholder = 'Pesquisar...',
  emptyMessage = 'Nenhum resultado encontrado.',
  options,
  value = '',
  onChange,
  required,
  disabled,
  className,
}: SearchableSelectProps) {
  const inputId = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    searchRef.current?.focus()

    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const filtered = useMemo(() => {
    const q = normalizeText(query)
    if (!q) return options
    return options.filter((opt) => normalizeText(opt).includes(q))
  }, [options, query])

  return (
    <div ref={containerRef} className={cn('relative flex flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-text-main">
          {label}
          {required && <span className="ml-1 text-primary-dark" aria-hidden="true">*</span>}
        </label>
      )}

      <button
        id={inputId}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (disabled) return
          setQuery('')
          setOpen((prev) => !prev)
        }}
        className={cn(
          'flex h-11 w-full items-center justify-between rounded-xl border bg-surface px-3.5 text-left text-sm transition-colors duration-150 cursor-pointer',
          'focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary',
          'disabled:cursor-not-allowed disabled:bg-bg-secondary disabled:text-text-muted',
          error ? 'border-error' : 'border-border hover:border-border-strong',
        )}
      >
        <span className={cn('truncate', value ? 'text-text-main' : 'text-text-muted')}>
          {value || placeholder}
        </span>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-text-muted transition-transform duration-150',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 top-full z-50 mt-1.5 w-full overflow-hidden rounded-xl border border-border bg-surface shadow-elevated"
        >
          <div className="border-b border-border/70 p-2">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-text-muted" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="h-9 w-full rounded-lg border border-border bg-surface-muted/60 pl-8 pr-3 text-sm text-text-main placeholder:text-text-muted focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-text-secondary">{emptyMessage}</p>
            ) : (
              filtered.map((opt) => {
                const isSelected = opt === value
                return (
                  <button
                    key={opt}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(opt)
                      setOpen(false)
                    }}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors cursor-pointer',
                      isSelected
                        ? 'bg-primary-light/70 font-medium text-primary-dark'
                        : 'text-text-main hover:bg-bg-secondary',
                    )}
                  >
                    <span className="truncate">{opt}</span>
                    {isSelected && <Check className="h-4 w-4 shrink-0 text-primary-dark" />}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}

      {error ? (
        <p role="alert" className="text-xs text-error">
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-text-secondary">{hint}</p>
      )}
    </div>
  )
}
