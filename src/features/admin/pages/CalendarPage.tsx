import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, Clock, Lock } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  LoadingBlock,
  Tabs,
} from '@/components/ui'
import { AdminShell } from '@/features/admin/components/AdminShell'
import { AppointmentDetailModal } from '@/features/admin/components/AppointmentDetailModal'
import {
  appointmentStatusBadgeVariant,
  appointmentStatusLabel,
} from '@/features/admin/components/appointmentStatus'
import {
  fetchAvailabilityData,
  fetchClinicAppointments,
  type AdminAppointmentItem,
  type AvailabilityBlockRow,
} from '@/features/admin/services/adminService'
import { fetchAvailableSlots, type AvailableSlot } from '@/features/booking/services/bookingService'
import { useAuth } from '@/features/auth/AuthContext'
import { cn } from '@/utils/cn'

type CalendarView = 'day' | 'week' | 'month'

export function CalendarPage() {
  const { activeClinic } = useAuth()
  const [view, setView] = useState<CalendarView>('day')
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date())

  const [appointments, setAppointments] = useState<AdminAppointmentItem[]>([])
  const [blocks, setBlocks] = useState<AvailabilityBlockRow[]>([])
  const [freeSlots, setFreeSlots] = useState<AvailableSlot[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [selectedAppt, setSelectedAppt] = useState<AdminAppointmentItem | null>(null)

  const range = useMemo(() => {
    if (view === 'day') {
      const iso = format(cursorDate, 'yyyy-MM-dd')
      return { startIso: `${iso}T00:00:00`, endIso: `${iso}T23:59:59`, days: [cursorDate] }
    }
    if (view === 'week') {
      const start = startOfWeek(cursorDate, { weekStartsOn: 0 })
      const end = endOfWeek(cursorDate, { weekStartsOn: 0 })
      const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
      return {
        startIso: `${format(start, 'yyyy-MM-dd')}T00:00:00`,
        endIso: `${format(end, 'yyyy-MM-dd')}T23:59:59`,
        days,
      }
    }
    const monthStart = startOfMonth(cursorDate)
    const monthEnd = endOfMonth(cursorDate)
    const calStart = startOfWeek(monthStart, { weekStartsOn: 0 })
    const calEnd = endOfWeek(monthEnd, { weekStartsOn: 0 })
    const days: Date[] = []
    let d = calStart
    while (d <= calEnd) {
      days.push(d)
      d = addDays(d, 1)
    }
    return {
      startIso: `${format(calStart, 'yyyy-MM-dd')}T00:00:00`,
      endIso: `${format(calEnd, 'yyyy-MM-dd')}T23:59:59`,
      days,
    }
  }, [view, cursorDate])

  const loadCalendar = useCallback(async () => {
    if (!activeClinic) return
    setLoading(true)
    setErrorMsg(null)
    try {
      const [appts, avail] = await Promise.all([
        fetchClinicAppointments(activeClinic.id, {
          startIso: range.startIso,
          endIso: range.endIso,
        }),
        fetchAvailabilityData(activeClinic.id),
      ])
      setAppointments(appts)
      setBlocks(avail.blocks)

      if (view === 'day') {
        const slots = await fetchAvailableSlots(
          activeClinic.slug,
          format(cursorDate, 'yyyy-MM-dd'),
        )
        setFreeSlots(slots)
      } else {
        setFreeSlots([])
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar agenda.')
    } finally {
      setLoading(false)
    }
  }, [activeClinic, range.startIso, range.endIso, view, cursorDate])

  useEffect(() => {
    void loadCalendar()
  }, [loadCalendar])

  if (!activeClinic) return null

  const tz = activeClinic.timezone

  function stepDate(direction: -1 | 1) {
    if (view === 'day') setCursorDate((d) => addDays(d, direction))
    else if (view === 'week') setCursorDate((d) => addDays(d, direction * 7))
    else setCursorDate((d) => addMonths(d, direction))
  }

  return (
    <AdminShell
      pageTitle="Agenda"
      pageSubtitle="Visualização diária, semanal e mensal com disponibilidade oficial do servidor."
      headerActions={
        <Tabs
          activeId={view}
          onChange={(id) => setView(id as CalendarView)}
          items={[
            { id: 'day', label: 'Diária' },
            { id: 'week', label: 'Semanal' },
            { id: 'month', label: 'Mensal' },
          ]}
        />
      }
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              aria-label="Período anterior"
              onClick={() => stepDate(-1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setCursorDate(new Date())}>
              Hoje
            </Button>
            <Button
              variant="outline"
              size="sm"
              aria-label="Próximo período"
              onClick={() => stepDate(1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <p className="font-serif text-lg font-semibold capitalize text-text-main">
            {view === 'month'
              ? format(cursorDate, 'MMMM yyyy', { locale: ptBR })
              : format(cursorDate, "EEEE, dd 'de' MMMM", { locale: ptBR })}
          </p>
        </div>

        {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

        {loading ? (
          <LoadingBlock message="Carregando agenda..." />
        ) : view === 'day' ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Agendamentos e bloqueios do dia</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {appointments.length === 0 && blocks.length === 0 ? (
                  <p className="text-sm text-text-secondary">
                    Nenhum agendamento registrado para esta data.
                  </p>
                ) : (
                  <>
                    {appointments.map((appt) => (
                      <button
                        key={appt.id}
                        type="button"
                        onClick={() => setSelectedAppt(appt)}
                        className="flex w-full items-center justify-between rounded-xl border border-border bg-surface p-3.5 text-left transition-colors hover:border-primary/60 cursor-pointer"
                      >
                        <div>
                          <p className="text-sm font-semibold text-text-main">
                            {new Intl.DateTimeFormat('pt-BR', {
                              timeZone: tz,
                              hour: '2-digit',
                              minute: '2-digit',
                            }).format(new Date(appt.starts_at))}{' '}
                            — {appt.patient?.full_name ?? 'Paciente'}
                          </p>
                          <p className="text-xs text-text-secondary">{appt.protocol}</p>
                        </div>
                        <Badge variant={appointmentStatusBadgeVariant[appt.status]}>
                          {appointmentStatusLabel[appt.status]}
                        </Badge>
                      </button>
                    ))}
                  </>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Horários livres (disponibilidade pública)</CardTitle>
              </CardHeader>
              <CardContent>
                {freeSlots.length === 0 ? (
                  <p className="text-sm text-text-secondary">
                    Sem horários livres disponíveis para esta data.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {freeSlots.map((slot) => (
                      <div
                        key={slot.slot_start}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-surface-muted/60 px-2.5 py-2 text-xs font-medium text-text-main"
                      >
                        <Clock className="h-3.5 w-3.5 text-primary-dark" />
                        {new Intl.DateTimeFormat('pt-BR', {
                          timeZone: tz,
                          hour: '2-digit',
                          minute: '2-digit',
                        }).format(new Date(slot.slot_start))}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        ) : (
          <div
            className={cn(
              'grid gap-3',
              view === 'week' ? 'grid-cols-1 md:grid-cols-7' : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7',
            )}
          >
            {range.days.map((day) => {
              const dayKey = format(day, 'yyyy-MM-dd')
              const dayAppts = appointments.filter(
                (a) =>
                  new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(
                    new Date(a.starts_at),
                  ) === dayKey,
              )
              const hasBlock = blocks.some((b) => {
                const startDay = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(
                  new Date(b.starts_at),
                )
                const endDay = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(
                  new Date(b.ends_at),
                )
                return dayKey >= startDay && dayKey <= endDay
              })

              return (
                <Card
                  key={dayKey}
                  className={cn(
                    'min-h-32',
                    view === 'month' && !isSameMonth(day, cursorDate) && 'opacity-50',
                  )}
                >
                  <CardContent className="space-y-2 p-3">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          setCursorDate(day)
                          setView('day')
                        }}
                        className="text-xs font-semibold capitalize text-text-main hover:text-primary-dark cursor-pointer"
                      >
                        {format(day, 'EEE dd/MM', { locale: ptBR })}
                      </button>
                      {hasBlock && (
                        <Lock className="h-3 w-3 text-warning" aria-label="Possui bloqueio" />
                      )}
                    </div>

                    <div className="space-y-1">
                      {dayAppts.map((appt) => (
                        <button
                          key={appt.id}
                          type="button"
                          onClick={() => setSelectedAppt(appt)}
                          className="block w-full truncate rounded-lg border border-border bg-surface-muted px-2 py-1 text-left text-[11px] font-medium text-text-main hover:border-primary cursor-pointer"
                        >
                          {new Intl.DateTimeFormat('pt-BR', {
                            timeZone: tz,
                            hour: '2-digit',
                            minute: '2-digit',
                          }).format(new Date(appt.starts_at))}{' '}
                          {appt.patient?.full_name}
                        </button>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </div>

      <AppointmentDetailModal
        appointment={selectedAppt}
        clinicSlug={activeClinic.slug}
        clinicTimezone={activeClinic.timezone}
        onClose={() => setSelectedAppt(null)}
        onUpdated={() => void loadCalendar()}
      />
    </AdminShell>
  )
}
