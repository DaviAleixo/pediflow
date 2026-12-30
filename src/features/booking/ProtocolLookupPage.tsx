import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ArrowLeft, CalendarClock, Search, XCircle } from 'lucide-react'
import { PublicLayout } from '@/components/layout'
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
  type BadgeVariant,
} from '@/components/ui'
import {
  cancelPublicAppointmentByProtocol,
  fetchPublicClinicProfile,
  searchPublicAppointments,
  type PublicClinicProfile,
  type PublicProtocolAppointment,
} from '@/features/booking/services/bookingService'

const STATUS_DISPLAY: Record<string, { label: string; variant: BadgeVariant }> = {
  pending: { label: 'Pendente de confirmação', variant: 'pending' },
  confirmed: { label: 'Confirmado', variant: 'confirmed' },
  rescheduled: { label: 'Reagendado', variant: 'info' },
  cancelled: { label: 'Cancelado', variant: 'cancelled' },
  completed: { label: 'Realizado', variant: 'completed' },
  no_show: { label: 'Não compareceu', variant: 'neutral' },
}

export function ProtocolLookupPage() {
  const { slug } = useParams<{ slug?: string }>()
  const [searchParams] = useSearchParams()
  const { showToast } = useToast()

  const initialQuery = (searchParams.get('protocolo') ?? '').trim()
  const [queryInput, setQueryInput] = useState(initialQuery)
  const [clinic, setClinic] = useState<PublicClinicProfile | null>(null)
  const [appointments, setAppointments] = useState<PublicProtocolAppointment[]>([])
  const [searched, setSearched] = useState(false)
  const [loading, setLoading] = useState(false)
  const [cancellingProtocol, setCancellingProtocol] = useState<string | null>(null)
  const [confirmCancelProtocol, setConfirmCancelProtocol] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!slug) return
    let active = true
    fetchPublicClinicProfile(slug)
      .then((profile) => {
        if (active) setClinic(profile)
      })
      .catch(() => {
        /* mantem layout padrao caso o slug nao carregue */
      })
    return () => {
      active = false
    }
  }, [slug])

  async function runLookup(term: string) {
    const trimmed = term.trim()
    if (!trimmed) {
      setErrorMsg('Digite o protocolo (ex.: PF-909375), o CPF ou o nome do paciente.')
      return
    }

    setLoading(true)
    setErrorMsg(null)
    setConfirmCancelProtocol(null)
    try {
      const results = await searchPublicAppointments(trimmed, slug)
      setAppointments(results)
      setSearched(true)
    } catch (err) {
      setAppointments([])
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao consultar o agendamento.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (initialQuery) {
      void runLookup(initialQuery)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery, slug])

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    void runLookup(queryInput)
  }

  async function handleConfirmCancel(protocol: string) {
    setCancellingProtocol(protocol)
    setErrorMsg(null)
    try {
      const updated = await cancelPublicAppointmentByProtocol(protocol, slug)
      setAppointments((prev) =>
        prev.map((item) => (item.protocol === updated.protocol ? updated : item)),
      )
      setConfirmCancelProtocol(null)
      showToast({
        title: 'Agendamento cancelado',
        description: `Protocolo ${updated.protocol} atualizado para Cancelado.`,
        variant: 'success',
      })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível cancelar o agendamento.')
    } finally {
      setCancellingProtocol(null)
    }
  }

  return (
    <PublicLayout
      clinicName={clinic?.display_name}
      professionalSubtitle={
        clinic ? (clinic.crm ? `${clinic.specialty} • ${clinic.crm}` : clinic.specialty) : undefined
      }
      logoUrl={clinic?.logo_url ?? undefined}
    >
      <div className="space-y-6">
        {slug && (
          <div>
            <Link
              to={`/${slug}`}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary transition-colors hover:text-text-main"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Voltar para agendamento
            </Link>
          </div>
        )}

        <Card elevated>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <CalendarClock className="h-5 w-5 text-primary-dark" aria-hidden="true" />
              <CardTitle>Consultar agendamento</CardTitle>
            </div>
            <CardDescription>
              Informe o protocolo (ex.: PF-909375), o CPF ou o nome do paciente para acompanhar a
              situação da consulta ou cancelar, se precisar.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Input
                  label="Protocolo, CPF ou nome do paciente"
                  placeholder="Ex.: PF-909375, 000.000.000-00 ou Nome completo"
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  autoComplete="off"
                />
              </div>
              <Button
                type="submit"
                isLoading={loading}
                leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
                className="sm:w-auto"
              >
                Consultar
              </Button>
            </form>

            {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

            {searched && appointments.length === 0 && !errorMsg && (
              <Alert variant="warning">
                Nenhum agendamento encontrado. Confira se o protocolo, CPF ou nome está correto.
              </Alert>
            )}

            {appointments.map((appointment) => {
              const statusInfo = STATUS_DISPLAY[appointment.status] ?? {
                label: appointment.status,
                variant: 'neutral' as BadgeVariant,
              }
              const isConfirming = confirmCancelProtocol === appointment.protocol
              const isCancelling = cancellingProtocol === appointment.protocol

              return (
                <div
                  key={appointment.protocol}
                  className="space-y-4 rounded-xl border border-border bg-surface-muted/60 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                    <div>
                      <p className="text-xs text-text-secondary">Protocolo</p>
                      <p className="font-semibold text-text-main">{appointment.protocol}</p>
                    </div>
                    <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
                  </div>

                  <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <p className="text-xs text-text-secondary">Paciente</p>
                      <p className="font-medium text-text-main">{appointment.patient_name}</p>
                    </div>
                    <div>
                      <p className="text-xs text-text-secondary">Clínica / Profissional</p>
                      <p className="font-medium text-text-main">{appointment.clinic_name}</p>
                    </div>
                    <div>
                      <p className="text-xs text-text-secondary">Data e horário</p>
                      <p className="font-medium text-text-main">
                        {format(new Date(appointment.starts_at), "dd/MM/yyyy 'às' HH:mm", {
                          locale: ptBR,
                        })}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-text-secondary">Tipo de atendimento</p>
                      <p className="font-medium text-text-main">{appointment.consultation_type}</p>
                    </div>
                  </div>

                  {appointment.can_cancel && !isConfirming && (
                    <div className="pt-2">
                      <Button
                        type="button"
                        variant="danger"
                        leftIcon={<XCircle className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => setConfirmCancelProtocol(appointment.protocol)}
                      >
                        Cancelar agendamento
                      </Button>
                    </div>
                  )}

                  {appointment.can_cancel && isConfirming && (
                    <div className="space-y-3 rounded-xl border border-error-border bg-error-bg/40 p-3.5">
                      <p className="text-sm font-medium text-text-main">
                        Tem certeza que deseja cancelar este agendamento?
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="danger"
                          isLoading={isCancelling}
                          onClick={() => handleConfirmCancel(appointment.protocol)}
                        >
                          Confirmar cancelamento
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={isCancelling}
                          onClick={() => setConfirmCancelProtocol(null)}
                        >
                          Voltar
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  )
}
