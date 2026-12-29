import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  Calendar,
  CalendarCheck2,
  Check,
  Clock,
  MessageCircle,
  RefreshCw,
  UserCheck,
  UserX,
  XCircle,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  DateInput,
  LoadingBlock,
  Modal,
  useToast,
} from '@/components/ui'
import {
  appointmentStatusBadgeVariant,
  appointmentStatusLabel,
  canTransitionTo,
} from '@/features/admin/components/appointmentStatus'
import {
  convertWaitlistToAppointment,
  fetchMatchingWaitlistForSlot,
  rescheduleAppointment,
  updateAppointmentStatus,
  type AdminAppointmentItem,
  type MatchingWaitlistEntry,
} from '@/features/admin/services/adminService'
import { fetchAvailableSlots, type AvailableSlot } from '@/features/booking/services/bookingService'
import { buildWhatsAppLink } from '@/services/whatsapp/whatsappLink'
import { formatBrazilianPhone } from '@/utils/phone'
import { cn } from '@/utils/cn'

interface AppointmentDetailModalProps {
  appointment: AdminAppointmentItem | null
  clinicSlug: string
  clinicTimezone: string
  onClose: () => void
  onUpdated: () => void
}

export function AppointmentDetailModal({
  appointment,
  clinicSlug,
  clinicTimezone,
  onClose,
  onUpdated,
}: AppointmentDetailModalProps) {
  const { showToast } = useToast()
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [confirmCancel, setConfirmCancel] = useState(false)

  const [rescheduleMode, setRescheduleMode] = useState(false)
  const [rescheduleDate, setRescheduleDate] = useState('')
  const [availableSlots, setAvailableSlots] = useState<AvailableSlot[]>([])
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [selectedNewSlot, setSelectedNewSlot] = useState('')
  const [waitlistMatches, setWaitlistMatches] = useState<MatchingWaitlistEntry[]>([])
  const [showWaitlistFit, setShowWaitlistFit] = useState(false)
  const [fittingId, setFittingId] = useState<string | null>(null)

  useEffect(() => {
    setErrorMsg(null)
    setConfirmCancel(false)
    setRescheduleMode(false)
    setRescheduleDate(format(new Date(), 'yyyy-MM-dd'))
    setAvailableSlots([])
    setSelectedNewSlot('')
    setWaitlistMatches([])
    setShowWaitlistFit(false)
    setFittingId(null)

    if (
      appointment &&
      appointment.status === 'cancelled' &&
      new Date(appointment.starts_at).getTime() > Date.now()
    ) {
      void fetchMatchingWaitlistForSlot(appointment.clinic_id, appointment.starts_at)
        .then((matches) => {
          if (matches.length > 0) {
            setWaitlistMatches(matches)
            setShowWaitlistFit(true)
          }
        })
        .catch(() => {})
    }
  }, [appointment])

  useEffect(() => {
    if (!rescheduleMode || !rescheduleDate || !clinicSlug) return
    let active = true

    async function load() {
      setSlotsLoading(true)
      setSelectedNewSlot('')
      try {
        const slots = await fetchAvailableSlots(
          clinicSlug,
          rescheduleDate,
          appointment?.insurance_name ?? undefined,
        )
        if (active) setAvailableSlots(slots)
      } catch {
        if (active) setAvailableSlots([])
      } finally {
        if (active) setSlotsLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [rescheduleMode, rescheduleDate, clinicSlug])

  if (!appointment) return null

  const currentAppt = appointment
  const whatsappUrl = buildWhatsAppLink(currentAppt.guardian?.phone_whatsapp)

  async function handleStatusChange(
    nextStatus: 'confirmed' | 'cancelled' | 'completed' | 'no_show',
  ) {
    setBusy(true)
    setErrorMsg(null)
    try {
      await updateAppointmentStatus(currentAppt.id, nextStatus)
      showToast({
        title: `Status atualizado para ${appointmentStatusLabel[nextStatus]}`,
        variant: 'success',
      })
      onUpdated()

      if (
        nextStatus === 'cancelled' &&
        new Date(currentAppt.starts_at).getTime() > Date.now()
      ) {
        try {
          const matches = await fetchMatchingWaitlistForSlot(
            currentAppt.clinic_id,
            currentAppt.starts_at,
          )
          if (matches.length > 0) {
            setConfirmCancel(false)
            setWaitlistMatches(matches)
            setShowWaitlistFit(true)
            return
          }
        } catch {
          // Se falhar a consulta da fila, apenas fecha normalmente
        }
      }

      onClose()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar agendamento.')
    } finally {
      setBusy(false)
    }
  }

  async function handleFitWaitlistEntry(entry: MatchingWaitlistEntry) {
    setFittingId(entry.id)
    setErrorMsg(null)
    try {
      const created = await convertWaitlistToAppointment(entry.id, currentAppt.starts_at)
      showToast({
        title: `${entry.patient_name} encaixado(a) neste horário!`,
        description: created?.protocol ? `Protocolo ${created.protocol}` : undefined,
        variant: 'success',
      })
      onUpdated()
      onClose()
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível encaixar este paciente.',
      )
    } finally {
      setFittingId(null)
    }
  }

  async function handleConfirmReschedule() {
    if (!selectedNewSlot) return
    setBusy(true)
    setErrorMsg(null)
    try {
      await rescheduleAppointment(currentAppt.id, selectedNewSlot)
      showToast({ title: 'Consulta reagendada com sucesso', variant: 'success' })
      onUpdated()
      onClose()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível reagendar.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      isOpen={Boolean(appointment)}
      onClose={onClose}
      title={currentAppt.patient?.full_name ?? 'Detalhes do Agendamento'}
      description={`Protocolo ${currentAppt.protocol}`}
      size="lg"
    >
      <div className="space-y-5">
        {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

        <div className="grid grid-cols-1 gap-4 rounded-xl border border-border bg-surface-muted/60 p-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs text-text-secondary">Data e horário</p>
            <p className="font-semibold text-text-main">
              {new Intl.DateTimeFormat('pt-BR', {
                timeZone: clinicTimezone,
                dateStyle: 'short',
                timeStyle: 'short',
              }).format(new Date(currentAppt.starts_at))}
            </p>
          </div>
          <div>
            <p className="text-xs text-text-secondary">Status</p>
            <div className="mt-1">
              <Badge variant={appointmentStatusBadgeVariant[currentAppt.status]}>
                {appointmentStatusLabel[currentAppt.status]}
              </Badge>
            </div>
          </div>
          <div>
            <p className="text-xs text-text-secondary">Nascimento do paciente</p>
            <p className="font-medium text-text-main">
              {currentAppt.patient?.birth_date
                ? format(new Date(`${currentAppt.patient.birth_date}T00:00:00`), 'dd/MM/yyyy', {
                    locale: ptBR,
                  })
                : '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-text-secondary">Telefone do responsável</p>
            <p className="font-medium text-text-main">
              {currentAppt.guardian?.phone_whatsapp
                ? formatBrazilianPhone(currentAppt.guardian.phone_whatsapp)
                : '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-text-secondary">Convênio</p>
            <p className="font-medium text-text-main">
              {currentAppt.insurance_name || 'Não informado'}
            </p>
          </div>
          <div>
            <p className="text-xs text-text-secondary">Aceite LGPD</p>
            <p className="font-medium text-text-main">
              {currentAppt.lgpd_consent_at
                ? `${format(new Date(currentAppt.lgpd_consent_at), 'dd/MM/yyyy HH:mm', { locale: ptBR })}${
                    currentAppt.lgpd_terms_version ? ` (${currentAppt.lgpd_terms_version})` : ''
                  }`
                : 'Registrado no responsável'}
            </p>
          </div>
          {currentAppt.reason && (
            <div className="sm:col-span-2">
              <p className="text-xs text-text-secondary">Observações enviadas</p>
              <p className="mt-0.5 text-sm text-text-main">{currentAppt.reason}</p>
            </div>
          )}
        </div>

        {whatsappUrl && (
          <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="block">
            <Button variant="outline" fullWidth leftIcon={<MessageCircle className="h-4 w-4" />}>
              Abrir conversa no WhatsApp
            </Button>
          </a>
        )}

        {showWaitlistFit && waitlistMatches.length > 0 ? (
          <div className="space-y-3 rounded-xl border border-primary/25 bg-primary-light/25 p-4">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-text-main">
                Horário liberado — Pacientes compatíveis na fila de espera
              </p>
              <p className="text-xs text-text-secondary">
                {waitlistMatches.length} paciente(s) aguardando compatíveis com{' '}
                {new Intl.DateTimeFormat('pt-BR', {
                  timeZone: clinicTimezone,
                  dateStyle: 'short',
                  timeStyle: 'short',
                }).format(new Date(currentAppt.starts_at))}
                .
              </p>
            </div>
            <div className="divide-y divide-border/70 rounded-xl border border-border bg-surface">
              {waitlistMatches.map((entry) => {
                const slotText = new Intl.DateTimeFormat('pt-BR', {
                  timeZone: clinicTimezone,
                  dateStyle: 'short',
                  timeStyle: 'short',
                }).format(new Date(currentAppt.starts_at))
                const waWaitlistUrl = buildWhatsAppLink(
                  entry.guardian_phone,
                  `Olá! Surgiu uma vaga para ${slotText} (${entry.insurance_name}). Gostaria de confirmar o encaixe para ${entry.patient_name}?`,
                )
                return (
                  <div
                    key={entry.id}
                    className="flex flex-col gap-2 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="text-xs">
                      <p className="text-sm font-medium text-text-main">{entry.patient_name}</p>
                      <p className="text-text-secondary">
                        {entry.insurance_name} • {formatBrazilianPhone(entry.guardian_phone)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {waWaitlistUrl && (
                        <a href={waWaitlistUrl} target="_blank" rel="noopener noreferrer">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            leftIcon={<MessageCircle className="h-3.5 w-3.5" />}
                          >
                            WhatsApp
                          </Button>
                        </a>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        isLoading={fittingId === entry.id}
                        disabled={Boolean(fittingId)}
                        leftIcon={<CalendarCheck2 className="h-3.5 w-3.5" />}
                        onClick={() => void handleFitWaitlistEntry(entry)}
                      >
                        Encaixar neste horário
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ) : null}

        {confirmCancel ? (
          <Alert variant="warning" title="Confirmar cancelamento">
            <p className="mb-3">
              Ao cancelar, o horário será liberado automaticamente na agenda pública. Deseja
              continuar?
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="danger"
                size="sm"
                isLoading={busy}
                onClick={() => void handleStatusChange('cancelled')}
              >
                Sim, cancelar consulta
              </Button>
              <Button variant="outline" size="sm" onClick={() => setConfirmCancel(false)}>
                Voltar
              </Button>
            </div>
          </Alert>
        ) : rescheduleMode ? (
          <div className="space-y-4 rounded-xl border border-border p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-text-main">Selecionar novo horário</p>
              <Button variant="ghost" size="sm" onClick={() => setRescheduleMode(false)}>
                Cancelar reagendamento
              </Button>
            </div>

            <DateInput
              label="Nova data"
              min={format(new Date(), 'yyyy-MM-dd')}
              value={rescheduleDate}
              onChange={(e) => setRescheduleDate(e.target.value)}
            />

            {slotsLoading ? (
              <LoadingBlock message="Consultando horários disponíveis..." />
            ) : availableSlots.length === 0 ? (
              <Alert variant="info">Nenhum horário livre para esta data.</Alert>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {availableSlots.map((slot) => (
                  <button
                    key={slot.slot_start}
                    type="button"
                    onClick={() => setSelectedNewSlot(slot.slot_start)}
                    className={cn(
                      'inline-flex items-center justify-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium cursor-pointer',
                      selectedNewSlot === slot.slot_start
                        ? 'border-primary bg-primary text-white'
                        : 'border-border bg-surface text-text-main hover:border-primary/60',
                    )}
                  >
                    <Clock className="h-3 w-3" />
                    {new Intl.DateTimeFormat('pt-BR', {
                      timeZone: clinicTimezone,
                      hour: '2-digit',
                      minute: '2-digit',
                    }).format(new Date(slot.slot_start))}
                  </button>
                ))}
              </div>
            )}

            <Button
              fullWidth
              disabled={!selectedNewSlot}
              isLoading={busy}
              onClick={() => void handleConfirmReschedule()}
            >
              Confirmar Reagendamento
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2.5 pt-1">
            {canTransitionTo(currentAppt.status, 'confirmed') && (
              <Button
                isLoading={busy}
                leftIcon={<Check className="h-4 w-4" />}
                onClick={() => void handleStatusChange('confirmed')}
              >
                Confirmar
              </Button>
            )}

            {canTransitionTo(currentAppt.status, 'rescheduled') && (
              <Button
                variant="secondary"
                leftIcon={<RefreshCw className="h-4 w-4" />}
                onClick={() => setRescheduleMode(true)}
              >
                Reagendar
              </Button>
            )}

            {canTransitionTo(currentAppt.status, 'completed') && (
              <Button
                variant="outline"
                isLoading={busy}
                leftIcon={<UserCheck className="h-4 w-4" />}
                onClick={() => void handleStatusChange('completed')}
              >
                Marcar como realizado
              </Button>
            )}

            {canTransitionTo(currentAppt.status, 'no_show') && (
              <Button
                variant="outline"
                isLoading={busy}
                leftIcon={<UserX className="h-4 w-4" />}
                onClick={() => void handleStatusChange('no_show')}
              >
                Não compareceu
              </Button>
            )}

            {canTransitionTo(currentAppt.status, 'cancelled') && (
              <Button
                variant="danger"
                leftIcon={<XCircle className="h-4 w-4" />}
                onClick={() => setConfirmCancel(true)}
              >
                Cancelar
              </Button>
            )}

            {currentAppt.status === 'cancelled' ||
            currentAppt.status === 'completed' ||
            currentAppt.status === 'no_show' ? (
              <p className="flex items-center gap-1.5 text-xs text-text-secondary">
                <Calendar className="h-3.5 w-3.5" />
                Agendamento finalizado ({appointmentStatusLabel[currentAppt.status]}).
              </p>
            ) : null}
          </div>
        )}
      </div>
    </Modal>
  )
}
