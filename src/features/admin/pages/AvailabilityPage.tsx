import { useCallback, useEffect, useState } from 'react'
import { addDays, format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  CalendarOff,
  CalendarRange,
  Clock,
  Copy,
  Plus,
  Save,
  Timer,
  Trash2,
  X,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DateInput,
  Input,
  LoadingBlock,
  Modal,
  useToast,
} from '@/components/ui'
import { AdminShell } from '@/features/admin/components/AdminShell'
import {
  countConflictingAppointments,
  createDayBlock,
  deleteAvailabilityBlock,
  fetchAvailabilityData,
  saveClinicAvailability,
  updateClinicSettings,
  type AvailabilityBlockRow,
} from '@/features/admin/services/adminService'
import { useAuth } from '@/features/auth/AuthContext'
import { cn } from '@/utils/cn'

const WEEKDAYS = [
  { day: 0, label: 'Domingo', short: 'Dom' },
  { day: 1, label: 'Segunda-feira', short: 'Seg' },
  { day: 2, label: 'Terça-feira', short: 'Ter' },
  { day: 3, label: 'Quarta-feira', short: 'Qua' },
  { day: 4, label: 'Quinta-feira', short: 'Qui' },
  { day: 5, label: 'Sexta-feira', short: 'Sex' },
  { day: 6, label: 'Sábado', short: 'Sáb' },
]

interface EditableDayRule {
  day_of_week: number
  is_active: boolean
  start_time: string
  end_time: string
  break_start: string
  break_end: string
  max_daily_appointments: string
}

export function AvailabilityPage() {
  const { activeClinic, refreshMemberships } = useAuth()
  const { showToast } = useToast()

  const [rules, setRules] = useState<EditableDayRule[]>([])
  const [blocks, setBlocks] = useState<AvailabilityBlockRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [slotDuration, setSlotDuration] = useState('30')
  const [minAdvance, setMinAdvance] = useState('2')
  const [maxAdvance, setMaxAdvance] = useState('60')
  const [waitlistEnabled, setWaitlistEnabled] = useState(false)

  const [blockDate, setBlockDate] = useState(() => format(new Date(), 'yyyy-MM-dd'))
  const [blockReason, setBlockReason] = useState('')
  const [blockingDay, setBlockingDay] = useState(false)
  const [pendingConflictBlock, setPendingConflictBlock] = useState<{
    date: string
    reason: string
    conflictCount: number
  } | null>(null)

  const loadData = useCallback(async () => {
    if (!activeClinic) return
    setLoading(true)
    setErrorMsg(null)
    try {
      const data = await fetchAvailabilityData(activeClinic.id)
      const mapped = WEEKDAYS.map((w) => {
        const existing = data.rules.find((r) => r.day_of_week === w.day)
        return {
          day_of_week: w.day,
          is_active: existing?.is_active ?? false,
          start_time: existing?.start_time?.slice(0, 5) ?? '09:00',
          end_time: existing?.end_time?.slice(0, 5) ?? '18:00',
          break_start: existing?.break_start?.slice(0, 5) ?? '',
          break_end: existing?.break_end?.slice(0, 5) ?? '',
          max_daily_appointments: existing?.max_daily_appointments?.toString() ?? '',
        }
      })
      setRules(mapped)
      setBlocks(data.blocks)
      setSlotDuration(String(activeClinic.slot_duration_minutes))
      setMinAdvance(String(activeClinic.min_advance_hours))
      setMaxAdvance(String(activeClinic.max_advance_days))
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar disponibilidade.')
    } finally {
      setLoading(false)
    }
  }, [activeClinic])

  useEffect(() => {
    void loadData()
  }, [loadData])

  useEffect(() => {
    if (activeClinic) {
      setWaitlistEnabled(Boolean(activeClinic.waitlist_enabled))
    }
  }, [activeClinic])

  if (!activeClinic) return null

  function updateRule(idx: number, patch: Partial<EditableDayRule>) {
    setRules((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)))
  }

  function applyToWeekdays(source: EditableDayRule) {
    setRules((prev) =>
      prev.map((item) =>
        item.day_of_week >= 1 && item.day_of_week <= 5
          ? {
              ...item,
              is_active: true,
              start_time: source.start_time,
              end_time: source.end_time,
              break_start: source.break_start,
              break_end: source.break_end,
              max_daily_appointments: source.max_daily_appointments,
            }
          : item,
      ),
    )
    showToast({
      title: 'Horário replicado para segunda a sexta',
      description: 'Clique em "Salvar alterações" para confirmar.',
      variant: 'info',
    })
  }

  function reportValidationError(msg: string) {
    setErrorMsg(msg)
    showToast({ title: 'Verifique os horários', description: msg, variant: 'error' })
  }

  async function handleSaveRulesAndParams() {
    if (!activeClinic) return
    setErrorMsg(null)

    const durationNum = Number(slotDuration)
    const minAdvNum = Number(minAdvance)
    const maxAdvNum = Number(maxAdvance)

    if (!Number.isFinite(durationNum) || durationNum < 10 || durationNum > 180) {
      reportValidationError('A duração da consulta deve ficar entre 10 e 180 minutos.')
      return
    }
    if (!Number.isFinite(minAdvNum) || minAdvNum < 0 || minAdvNum > 168) {
      reportValidationError('A antecedência mínima deve ficar entre 0 e 168 horas.')
      return
    }
    if (!Number.isFinite(maxAdvNum) || maxAdvNum < 1 || maxAdvNum > 365) {
      reportValidationError('A janela de agendamento deve ficar entre 1 e 365 dias.')
      return
    }

    for (const r of rules) {
      const dayLabel = WEEKDAYS.find((w) => w.day === r.day_of_week)?.label ?? 'Dia'
      if (!r.is_active) continue

      if (!r.start_time || !r.end_time || r.start_time >= r.end_time) {
        reportValidationError(`${dayLabel}: o horário de término deve ser maior que o de início.`)
        return
      }

      const hasBreakStart = Boolean(r.break_start)
      const hasBreakEnd = Boolean(r.break_end)
      if (hasBreakStart !== hasBreakEnd) {
        reportValidationError(
          `${dayLabel}: preencha início e fim do intervalo ou deixe ambos vazios.`,
        )
        return
      }

      if (hasBreakStart && hasBreakEnd) {
        if (r.break_start >= r.break_end) {
          reportValidationError(`${dayLabel}: o fim do intervalo deve ser maior que o início.`)
          return
        }
        if (r.break_start < r.start_time || r.break_end > r.end_time) {
          reportValidationError(
            `${dayLabel}: o intervalo deve estar dentro do horário de expediente.`,
          )
          return
        }
      }
    }

    setSaving(true)
    try {
      await saveClinicAvailability({
        clinicId: activeClinic.id,
        slotDurationMinutes: durationNum,
        minAdvanceHours: minAdvNum,
        maxAdvanceDays: maxAdvNum,
        rules: rules.map((r) => ({
          day_of_week: r.day_of_week,
          is_active: r.is_active,
          start_time: r.start_time,
          end_time: r.end_time,
          break_start: r.is_active && r.break_start ? r.break_start : null,
          break_end: r.is_active && r.break_end ? r.break_end : null,
          max_daily_appointments: r.max_daily_appointments
            ? Number(r.max_daily_appointments)
            : null,
        })),
      })

      await updateClinicSettings(activeClinic.id, {
        waitlist_enabled: waitlistEnabled,
      })

      await refreshMemberships()
      showToast({ title: 'Disponibilidade salva no banco com sucesso', variant: 'success' })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar disponibilidade.'
      reportValidationError(msg)
    } finally {
      setSaving(false)
    }
  }

  async function handleCreateBlock() {
    if (!activeClinic || !blockDate) return
    setErrorMsg(null)
    setBlockingDay(true)
    const startsAt = `${blockDate}T00:00:00-03:00`
    const endsAt = `${blockDate}T23:59:59-03:00`

    try {
      const conflictCount = await countConflictingAppointments(activeClinic.id, startsAt, endsAt)
      if (conflictCount > 0) {
        setPendingConflictBlock({
          date: blockDate,
          reason: blockReason,
          conflictCount,
        })
        return
      }

      await createDayBlock(activeClinic.id, blockDate, blockReason)
      setBlockReason('')
      showToast({ title: 'Dia bloqueado e salvo no banco', variant: 'success' })
      await loadData()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao bloquear dia.'
      reportValidationError(msg)
    } finally {
      setBlockingDay(false)
    }
  }

  async function confirmBlockWithConflict() {
    if (!activeClinic || !pendingConflictBlock) return
    setBlockingDay(true)
    try {
      await createDayBlock(activeClinic.id, pendingConflictBlock.date, pendingConflictBlock.reason)
      setPendingConflictBlock(null)
      setBlockReason('')
      showToast({ title: 'Dia bloqueado e salvo no banco', variant: 'success' })
      await loadData()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao bloquear dia.'
      reportValidationError(msg)
    } finally {
      setBlockingDay(false)
    }
  }

  async function handleRemoveBlock(id: string) {
    try {
      await deleteAvailabilityBlock(id)
      showToast({ title: 'Bloqueio removido', variant: 'info' })
      void loadData()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao remover bloqueio.')
    }
  }

  return (
    <AdminShell
      pageTitle="Disponibilidade e Horários"
      pageSubtitle="Configure dias de atendimento, duração das consultas, limites e bloqueios."
      headerActions={
        <Button
          size="sm"
          isLoading={saving}
          leftIcon={<Save className="h-3.5 w-3.5" />}
          onClick={() => void handleSaveRulesAndParams()}
        >
          Salvar alterações
        </Button>
      }
    >
      <div className="space-y-6">
        {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

        {loading ? (
          <LoadingBlock message="Carregando regras da agenda..." />
        ) : (
          <>
            {/* Parâmetros gerais */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Card>
                <CardContent className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-medium text-text-secondary">
                    <Clock className="h-4 w-4 text-primary-dark" />
                    <span>Duração da consulta (min)</span>
                  </div>
                  <Input
                    type="number"
                    min={10}
                    max={180}
                    value={slotDuration}
                    onChange={(e) => setSlotDuration(e.target.value)}
                    hint="Intervalo padrão de cada horário na agenda."
                  />
                </CardContent>
              </Card>

              <Card>
                <CardContent className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-medium text-text-secondary">
                    <Timer className="h-4 w-4 text-primary-dark" />
                    <span>Antecedência mínima (horas)</span>
                  </div>
                  <Input
                    type="number"
                    min={0}
                    max={168}
                    value={minAdvance}
                    onChange={(e) => setMinAdvance(e.target.value)}
                    hint="Tempo mínimo antes do horário para reservar."
                  />
                </CardContent>
              </Card>

              <Card>
                <CardContent className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-medium text-text-secondary">
                      <CalendarRange className="h-4 w-4 text-primary-dark" />
                      <span>Janela de agendamento (dias)</span>
                    </div>
                    <div className="flex items-center gap-1">
                      {[15, 30, 60, 90].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setMaxAdvance(String(preset))}
                          className={cn(
                            'rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer',
                            Number(maxAdvance) === preset
                              ? 'bg-primary text-white'
                              : 'bg-bg-secondary text-text-secondary hover:text-text-main',
                          )}
                        >
                          {preset}d
                        </button>
                      ))}
                    </div>
                  </div>
                  <Input
                    type="number"
                    min={1}
                    max={365}
                    value={maxAdvance}
                    onChange={(e) => setMaxAdvance(e.target.value)}
                    hint={`Agenda pública liberada até ${format(
                      addDays(new Date(), Math.max(1, Math.min(365, Number(maxAdvance) || 1))),
                      "dd 'de' MMM 'de' yyyy",
                      { locale: ptBR },
                    )}.`}
                  />
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-text-main">
                    Fila de espera quando não houver vagas
                  </p>
                  <p className="text-xs text-text-secondary">
                    Quando ativada e não existir nenhum horário disponível para o convênio
                    selecionado, o paciente poderá deixar o contato na fila de espera para ser
                    avisado pelo WhatsApp.
                  </p>
                </div>
                <label className="inline-flex shrink-0 cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={waitlistEnabled}
                    onChange={(e) => setWaitlistEnabled(e.target.checked)}
                    className="h-4 w-4 rounded border-border-strong text-primary focus:ring-primary"
                  />
                  <span className="text-sm font-medium text-text-main">
                    {waitlistEnabled ? 'Ativada' : 'Desativada'}
                  </span>
                </label>
              </CardContent>
            </Card>

            {/* Grade semanal limpa */}
            <Card>
              <CardHeader className="flex-row items-center justify-between gap-4">
                <div>
                  <CardTitle>Horários semanais</CardTitle>
                  <CardDescription>
                    Ative os dias de atendimento e defina expediente, intervalo e limite diário.
                  </CardDescription>
                </div>
              </CardHeader>

              <CardContent className="p-0">
                <div className="hidden grid-cols-12 items-center gap-3 border-b border-border bg-surface-muted/60 px-6 py-3 text-xs font-semibold text-text-secondary lg:grid">
                  <span className="col-span-3">Dia da semana</span>
                  <span className="col-span-4">Expediente (início — término)</span>
                  <span className="col-span-3">Intervalo</span>
                  <span className="col-span-1">Limite/dia</span>
                  <span className="col-span-1 text-right">Replicar</span>
                </div>

                <div className="divide-y divide-border/70">
                  {rules.map((rule, idx) => {
                    const weekday = WEEKDAYS.find((w) => w.day === rule.day_of_week)
                    return (
                      <div
                        key={rule.day_of_week}
                        className={cn(
                          'grid grid-cols-1 items-center gap-3 px-6 py-4 transition-colors lg:grid-cols-12',
                          !rule.is_active && 'bg-surface-muted/35',
                        )}
                      >
                        {/* Toggle + Nome do dia */}
                        <div className="flex items-center justify-between gap-3 lg:col-span-3 lg:justify-start">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={rule.is_active}
                            aria-label={`Ativar ${weekday?.label}`}
                            onClick={() => updateRule(idx, { is_active: !rule.is_active })}
                            className={cn(
                              'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer',
                              rule.is_active ? 'bg-primary' : 'bg-border-strong',
                            )}
                          >
                            <span
                              className={cn(
                                'inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-sm transition-transform',
                                rule.is_active ? 'translate-x-5.5' : 'translate-x-1',
                              )}
                            />
                          </button>

                          <div className="min-w-0">
                            <p
                              className={cn(
                                'text-sm font-medium',
                                rule.is_active ? 'text-text-main' : 'text-text-muted',
                              )}
                            >
                              {weekday?.label}
                            </p>
                          </div>
                        </div>

                        {rule.is_active ? (
                          <>
                            {/* Expediente */}
                            <div className="flex items-center gap-2 lg:col-span-4">
                              <Input
                                type="time"
                                aria-label={`Início ${weekday?.label}`}
                                value={rule.start_time}
                                onChange={(e) => updateRule(idx, { start_time: e.target.value })}
                              />
                              <span className="text-xs text-text-muted">até</span>
                              <Input
                                type="time"
                                aria-label={`Término ${weekday?.label}`}
                                value={rule.end_time}
                                onChange={(e) => updateRule(idx, { end_time: e.target.value })}
                              />
                            </div>

                            {/* Intervalo (opcional) */}
                            <div className="flex items-center gap-2 lg:col-span-3">
                              {rule.break_start || rule.break_end ? (
                                <>
                                  <Input
                                    type="time"
                                    aria-label={`Intervalo início ${weekday?.label}`}
                                    value={rule.break_start}
                                    onChange={(e) =>
                                      updateRule(idx, { break_start: e.target.value })
                                    }
                                  />
                                  <span className="text-xs text-text-muted">às</span>
                                  <Input
                                    type="time"
                                    aria-label={`Intervalo fim ${weekday?.label}`}
                                    value={rule.break_end}
                                    onChange={(e) => updateRule(idx, { break_end: e.target.value })}
                                  />
                                  <button
                                    type="button"
                                    title="Remover intervalo (atendimento contínuo)"
                                    aria-label={`Remover intervalo de ${weekday?.label}`}
                                    onClick={() =>
                                      updateRule(idx, { break_start: '', break_end: '' })
                                    }
                                    className="rounded-lg p-1.5 text-text-muted transition-colors hover:bg-bg-secondary hover:text-error cursor-pointer"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateRule(idx, { break_start: '12:00', break_end: '13:00' })
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-border-strong px-2.5 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:border-primary/60 hover:text-primary-dark cursor-pointer"
                                >
                                  <Plus className="h-3 w-3" />
                                  <span>Sem intervalo (adicionar)</span>
                                </button>
                              )}
                            </div>

                            {/* Limite diário */}
                            <div className="lg:col-span-1">
                              <Input
                                type="number"
                                min={1}
                                placeholder="∞"
                                aria-label={`Limite diário ${weekday?.label}`}
                                value={rule.max_daily_appointments}
                                onChange={(e) =>
                                  updateRule(idx, { max_daily_appointments: e.target.value })
                                }
                              />
                            </div>

                            {/* Copiar para seg-sex */}
                            <div className="flex justify-end lg:col-span-1">
                              <button
                                type="button"
                                title="Copiar este horário para segunda a sexta"
                                aria-label={`Copiar horário de ${weekday?.label} para dias úteis`}
                                onClick={() => applyToWeekdays(rule)}
                                className="rounded-lg border border-border bg-surface p-2 text-text-secondary transition-colors hover:border-primary/50 hover:text-primary-dark cursor-pointer"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </>
                        ) : (
                          <div className="lg:col-span-9">
                            <Badge variant="neutral" dot={false}>
                              Dia sem atendimento
                            </Badge>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>

                <div className="flex justify-end border-t border-border/70 bg-surface-muted/40 px-6 py-4">
                  <Button
                    isLoading={saving}
                    leftIcon={<Save className="h-4 w-4" />}
                    onClick={() => void handleSaveRulesAndParams()}
                  >
                    Salvar horários
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Bloqueios simples por dia */}
            <Card>
              <CardHeader>
                <CardTitle>Dias bloqueados, feriados e ausências</CardTitle>
                <CardDescription>
                  Escolha uma data para bloquear o dia inteiro na página pública de agendamento.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid grid-cols-1 items-end gap-3 rounded-xl border border-border bg-surface-muted/40 p-4 sm:grid-cols-12">
                  <div className="sm:col-span-4">
                    <DateInput
                      label="Data para bloquear"
                      value={blockDate}
                      onChange={(e) => setBlockDate(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <Input
                      label="Motivo (opcional)"
                      placeholder="Ex.: Feriado, Congresso, Folga"
                      value={blockReason}
                      onChange={(e) => setBlockReason(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Button
                      fullWidth
                      isLoading={blockingDay}
                      leftIcon={<Plus className="h-4 w-4" />}
                      onClick={() => void handleCreateBlock()}
                    >
                      Bloquear dia
                    </Button>
                  </div>
                </div>

                <div className="divide-y divide-border/70 rounded-xl border border-border">
                  {blocks.length === 0 ? (
                    <p className="flex items-center gap-2 p-4 text-sm text-text-secondary">
                      <CalendarOff className="h-4 w-4" />
                      Nenhum dia bloqueado cadastrado.
                    </p>
                  ) : (
                    blocks.map((block) => (
                      <div
                        key={block.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium text-text-main">
                              {new Intl.DateTimeFormat('pt-BR', {
                                timeZone: activeClinic.timezone,
                                dateStyle: 'long',
                              }).format(new Date(block.starts_at))}
                            </p>
                            <Badge variant="warning">Dia bloqueado</Badge>
                          </div>
                          {block.reason && (
                            <p className="text-xs text-text-secondary">{block.reason}</p>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label="Remover bloqueio"
                          onClick={() => void handleRemoveBlock(block.id)}
                        >
                          <Trash2 className="h-4 w-4 text-error" />
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <Modal
        isOpen={Boolean(pendingConflictBlock)}
        onClose={() => setPendingConflictBlock(null)}
        title="Existem agendamentos neste período"
        footer={
          <>
            <Button variant="outline" onClick={() => setPendingConflictBlock(null)}>
              Cancelar
            </Button>
            <Button onClick={() => void confirmBlockWithConflict()}>
              Criar bloqueio mesmo assim
            </Button>
          </>
        }
      >
        <p className="text-sm text-text-secondary">
          Há <strong>{pendingConflictBlock?.conflictCount}</strong> agendamento(s) ativo(s) neste
          intervalo. O bloqueio impedirá novas solicitações públicas, mas os agendamentos já
          existentes serão preservados para que você os gerencie manualmente.
        </p>
      </Modal>
    </AdminShell>
  )
}
