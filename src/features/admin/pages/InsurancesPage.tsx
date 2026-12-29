import { useCallback, useEffect, useMemo, useState } from 'react'
import { CheckSquare, Plus, Save, Search, ShieldCheck } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  useToast,
} from '@/components/ui'
import { ALL_WEEKDAYS, DEFAULT_INSURANCES, WEEKDAY_OPTIONS } from '@/constants/insurances'
import { AdminShell } from '@/features/admin/components/AdminShell'
import {
  fetchAvailabilityData,
  fetchClinicInsurances,
  saveClinicInsurances,
  type ClinicInsuranceInput,
} from '@/features/admin/services/adminService'
import { useAuth } from '@/features/auth/AuthContext'

function buildInitialItems(
  savedRows: Array<{ name: string; is_active: boolean; allowed_days: number[] }>,
): ClinicInsuranceInput[] {
  const byName = new Map(
    savedRows.map((row) => [row.name.trim().toLowerCase(), row]),
  )

  const defaultItems: ClinicInsuranceInput[] = DEFAULT_INSURANCES.map((name) => {
    const existing = byName.get(name.toLowerCase())
    if (existing) {
      return {
        name: existing.name,
        is_active: existing.is_active,
        allowed_days: existing.allowed_days.length > 0 ? existing.allowed_days : [...ALL_WEEKDAYS],
      }
    }
    return {
      name,
      is_active: false,
      allowed_days: [...ALL_WEEKDAYS],
    }
  })

  const defaultSet = new Set(DEFAULT_INSURANCES.map((n) => n.toLowerCase()))
  const customItems: ClinicInsuranceInput[] = savedRows
    .filter((row) => !defaultSet.has(row.name.trim().toLowerCase()))
    .map((row) => ({
      name: row.name,
      is_active: row.is_active,
      allowed_days: row.allowed_days.length > 0 ? row.allowed_days : [...ALL_WEEKDAYS],
    }))

  return [...defaultItems, ...customItems]
}

export function InsurancesPage() {
  const { activeClinic } = useAuth()
  const { showToast } = useToast()

  const [items, setItems] = useState<ClinicInsuranceInput[]>(() => buildInitialItems([]))
  const [activeClinicDays, setActiveClinicDays] = useState<number[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [customName, setCustomName] = useState('')

  const loadInsurances = useCallback(async () => {
    if (!activeClinic) return
    setLoading(true)
    setError(null)
    try {
      const [data, availability] = await Promise.all([
        fetchClinicInsurances(activeClinic.id),
        fetchAvailabilityData(activeClinic.id),
      ])
      setItems(buildInitialItems(data))
      setActiveClinicDays(
        availability.rules.filter((r) => r.is_active).map((r) => r.day_of_week),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar convênios.')
    } finally {
      setLoading(false)
    }
  }, [activeClinic])

  useEffect(() => {
    void loadInsurances()
  }, [loadInsurances])

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    if (!q) return items
    return items.filter((item) => item.name.toLowerCase().includes(q))
  }, [items, searchTerm])

  const activeCount = useMemo(
    () => items.filter((item) => item.is_active).length,
    [items],
  )

  const toggleInsurance = (name: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.name === name
          ? {
              ...item,
              is_active: !item.is_active,
              allowed_days:
                item.allowed_days.length > 0 ? item.allowed_days : [...ALL_WEEKDAYS],
            }
          : item,
      ),
    )
  }

  const toggleDay = (name: string, day: number) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.name !== name) return item
        const exists = item.allowed_days.includes(day)
        const nextDays = exists
          ? item.allowed_days.filter((d) => d !== day)
          : [...item.allowed_days, day].sort((a, b) => a - b)
        return { ...item, allowed_days: nextDays }
      }),
    )
  }

  const setAllDays = (name: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.name === name ? { ...item, allowed_days: [...ALL_WEEKDAYS] } : item,
      ),
    )
  }

  const handleToggleAllVisible = () => {
    const allChecked = filteredItems.length > 0 && filteredItems.every((i) => i.is_active)
    const visibleNames = new Set(filteredItems.map((i) => i.name))
    setItems((prev) =>
      prev.map((item) =>
        visibleNames.has(item.name) ? { ...item, is_active: !allChecked } : item,
      ),
    )
  }

  const handleAddCustom = () => {
    const trimmed = customName.trim()
    if (!trimmed) return
    const exists = items.some((i) => i.name.toLowerCase() === trimmed.toLowerCase())
    if (exists) {
      showToast({ title: 'Este convênio já está na lista.', variant: 'warning' })
      return
    }
    setItems((prev) => [
      ...prev,
      {
        name: trimmed,
        is_active: true,
        allowed_days: [...ALL_WEEKDAYS],
      },
    ])
    setCustomName('')
  }

  const handleSave = async () => {
    if (!activeClinic) return
    const invalidActive = items.find(
      (item) => item.is_active && item.allowed_days.length === 0,
    )
    if (invalidActive) {
      showToast({
        title: 'Selecione os dias da semana',
        description: `Selecione pelo menos um dia da semana para o convênio "${invalidActive.name}".`,
        variant: 'warning',
      })
      return
    }

    setSaving(true)
    try {
      await saveClinicInsurances(activeClinic.id, items)
      showToast({
        title: 'Convênios salvos',
        description: 'Convênios e dias de atendimento atualizados com sucesso.',
        variant: 'success',
      })
    } catch (err) {
      showToast({
        title: 'Erro ao salvar convênios',
        description: err instanceof Error ? err.message : 'Tente novamente.',
        variant: 'error',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <AdminShell
      pageTitle="Convênios"
      pageSubtitle="Escolha quais convênios sua clínica atende e defina os dias da semana permitidos para cada um."
      headerActions={
        <Button onClick={() => void handleSave()} disabled={saving || loading}>
          <Save className="h-4 w-4" />
          {saving ? 'Salvando...' : 'Salvar convênios'}
        </Button>
      }
    >
      <div className="space-y-6">
        {error ? <Alert variant="error">{error}</Alert> : null}

        <Alert variant="info">
          Marque os convênios aceitos pela clínica e escolha um ou mais dias da semana para cada
          um. O calendário público libera todas as datas compatíveis dentro do horizonte configurado
          em Disponibilidade{' '}
          {activeClinicDays.length > 0 ? (
            <>
              (dias ativos na clínica:{' '}
              <strong>
                {WEEKDAY_OPTIONS.filter((d) => activeClinicDays.includes(d.value))
                  .map((d) => d.short)
                  .join(', ')}
              </strong>
              ).
            </>
          ) : (
            '(configure os dias ativos na aba Disponibilidade).'
          )}
        </Alert>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Lista de convênios</CardTitle>
                <CardDescription>
                  {activeCount} convênio(s) ativo(s) de {items.length} cadastrado(s).
                </CardDescription>
              </div>
              <Button variant="ghost" size="sm" onClick={handleToggleAllVisible}>
                <CheckSquare className="h-4 w-4" />
                {filteredItems.length > 0 && filteredItems.every((i) => i.is_active)
                  ? 'Desmarcar visíveis'
                  : 'Marcar visíveis'}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-[1fr_auto]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar convênio na lista..."
                  className="w-full rounded-xl border border-border-subtle bg-surface-white py-2.5 pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <div className="flex items-center gap-2">
                <Input
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Adicionar outro convênio..."
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleAddCustom()
                    }
                  }}
                />
                <Button type="button" variant="secondary" onClick={handleAddCustom}>
                  <Plus className="h-4 w-4" />
                  Adicionar
                </Button>
              </div>
            </div>

            {loading ? (
              <div className="space-y-3 py-4">
                {[1, 2, 3, 4].map((idx) => (
                  <div key={idx} className="h-14 animate-pulse rounded-xl bg-surface-warm" />
                ))}
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border-subtle p-6 text-center text-sm text-text-secondary">
                Nenhum convênio encontrado para "{searchTerm}".
              </div>
            ) : (
              <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-white">
                {filteredItems.map((item) => {
                  const allSelected = item.allowed_days.length === ALL_WEEKDAYS.length
                  const inactiveSelectedDays =
                    activeClinicDays.length > 0
                      ? WEEKDAY_OPTIONS.filter(
                          (d) =>
                            item.allowed_days.includes(d.value) &&
                            !activeClinicDays.includes(d.value),
                        ).map((d) => d.short)
                      : []
                  const daySummary = allSelected
                    ? 'Todos os dias da semana'
                    : item.allowed_days.length === 0
                      ? 'Nenhum dia selecionado'
                      : `Somente: ${WEEKDAY_OPTIONS.filter((d) =>
                          item.allowed_days.includes(d.value),
                        )
                          .map((d) => d.short)
                          .join(', ')}`

                  return (
                    <div
                      key={item.name}
                      className={`flex flex-col gap-3 px-4 py-3.5 transition-colors lg:flex-row lg:items-center lg:justify-between ${
                        item.is_active ? 'bg-surface-white' : 'bg-surface-cream/40'
                      }`}
                    >
                      <label className="flex cursor-pointer items-center gap-3">
                        <input
                          type="checkbox"
                          checked={item.is_active}
                          onChange={() => toggleInsurance(item.name)}
                          className="h-4 w-4 rounded border-border-strong text-primary focus:ring-primary"
                        />
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`text-sm font-medium ${
                              item.is_active ? 'text-text-primary' : 'text-text-muted'
                            }`}
                          >
                            {item.name}
                          </span>
                          {item.is_active ? (
                            <Badge variant="confirmed">Ativo</Badge>
                          ) : (
                            <Badge variant="neutral">Inativo</Badge>
                          )}
                        </div>
                      </label>

                      {item.is_active ? (
                        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                          <div className="flex flex-wrap items-center gap-1">
                            {WEEKDAY_OPTIONS.map((day) => {
                              const selected = item.allowed_days.includes(day.value)
                              return (
                                <button
                                  key={day.value}
                                  type="button"
                                  title={day.label}
                                  onClick={() => toggleDay(item.name, day.value)}
                                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                                    selected
                                      ? 'bg-primary text-white shadow-sm'
                                      : 'border border-border-subtle bg-surface-cream text-text-secondary hover:bg-surface-warm'
                                  }`}
                                >
                                  {day.short}
                                </button>
                              )
                            })}
                          </div>
                          {!allSelected ? (
                            <button
                              type="button"
                              onClick={() => setAllDays(item.name)}
                              className="text-left text-xs font-medium text-primary hover:underline"
                            >
                              Todos os dias
                            </button>
                          ) : null}
                          <span className="text-xs text-text-muted sm:min-w-[140px] sm:text-right">
                            {daySummary}
                          </span>
                          {inactiveSelectedDays.length > 0 && !allSelected ? (
                            <span className="text-[11px] font-medium text-warning">
                              (Desativado em Disponibilidade: {inactiveSelectedDays.join(', ')})
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="flex items-center gap-1.5 text-xs text-text-muted">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Marque para ativar e escolher os dias
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  )
}
