import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, ExternalLink, MessageCircle, RefreshCw } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  LoadingBlock,
} from '@/components/ui'
import { AdminShell } from '@/features/admin/components/AdminShell'
import { AppointmentDetailModal } from '@/features/admin/components/AppointmentDetailModal'
import {
  appointmentStatusBadgeVariant,
  appointmentStatusLabel,
} from '@/features/admin/components/appointmentStatus'
import {
  fetchClinicAppointments,
  type AdminAppointmentItem,
} from '@/features/admin/services/adminService'
import { useAuth } from '@/features/auth/AuthContext'
import { supabase } from '@/services/supabase/client'
import { buildWhatsAppLink } from '@/services/whatsapp/whatsappLink'
import { formatBrazilianPhone } from '@/utils/phone'

export function DashboardPage() {
  const { activeClinic } = useAuth()
  const [appointments, setAppointments] = useState<AdminAppointmentItem[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [selectedAppt, setSelectedAppt] = useState<AdminAppointmentItem | null>(null)

  const loadData = useCallback(async () => {
    if (!activeClinic) return
    setErrorMsg(null)
    try {
      const data = await fetchClinicAppointments(activeClinic.id)
      setAppointments(data)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar indicadores.')
    } finally {
      setLoading(false)
    }
  }, [activeClinic])

  useEffect(() => {
    void loadData()
  }, [loadData])

  // Realtime restrito ao tenant ativo
  useEffect(() => {
    if (!activeClinic) return

    const channel = supabase
      .channel(`appointments-dashboard-${activeClinic.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'appointments',
          filter: `clinic_id=eq.${activeClinic.id}`,
        },
        () => {
          void loadData()
        },
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [activeClinic, loadData])

  const metrics = useMemo(() => {
    const tz = activeClinic?.timezone ?? 'America/Sao_Paulo'
    const todayKey = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date())

    let today = 0
    let pending = 0
    let confirmed = 0
    let completed = 0
    let cancelled = 0

    for (const appt of appointments) {
      const apptDayKey = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(
        new Date(appt.starts_at),
      )
      if (
        apptDayKey === todayKey &&
        (appt.status === 'pending' || appt.status === 'confirmed' || appt.status === 'rescheduled')
      ) {
        today += 1
      }
      if (appt.status === 'pending') pending += 1
      if (appt.status === 'confirmed') confirmed += 1
      if (appt.status === 'completed') completed += 1
      if (appt.status === 'cancelled') cancelled += 1
    }

    return { today, pending, confirmed, completed, cancelled }
  }, [appointments, activeClinic?.timezone])

  const upcoming = useMemo(() => {
    const nowMs = Date.now()
    return appointments
      .filter(
        (a) =>
          (a.status === 'pending' || a.status === 'confirmed' || a.status === 'rescheduled') &&
          new Date(a.ends_at).getTime() >= nowMs,
      )
      .slice(0, 8)
  }, [appointments])

  if (!activeClinic) return null

  return (
    <AdminShell
      pageTitle="Visão geral"
      pageSubtitle={`Operação em tempo real — ${activeClinic.display_name}`}
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/${activeClinic.slug}`} target="_blank" rel="noopener noreferrer">
            <Button variant="outline" size="sm" rightIcon={<ExternalLink className="h-3.5 w-3.5" />}>
              Página pública
            </Button>
          </Link>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void loadData()}
          >
            Atualizar
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

        {loading ? (
          <LoadingBlock message="Carregando indicadores..." />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              <Card>
                <CardContent className="space-y-1">
                  <p className="text-xs font-medium text-text-secondary">Consultas de hoje</p>
                  <p className="font-serif text-2xl font-semibold text-text-main">{metrics.today}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="space-y-1">
                  <p className="text-xs font-medium text-text-secondary">Pendentes</p>
                  <p className="font-serif text-2xl font-semibold text-warning">{metrics.pending}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="space-y-1">
                  <p className="text-xs font-medium text-text-secondary">Confirmadas</p>
                  <p className="font-serif text-2xl font-semibold text-success">
                    {metrics.confirmed}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="space-y-1">
                  <p className="text-xs font-medium text-text-secondary">Realizadas</p>
                  <p className="font-serif text-2xl font-semibold text-info">{metrics.completed}</p>
                </CardContent>
              </Card>
              <Card className="col-span-2 lg:col-span-1">
                <CardContent className="space-y-1">
                  <p className="text-xs font-medium text-text-secondary">Cancelamentos</p>
                  <p className="font-serif text-2xl font-semibold text-error">
                    {metrics.cancelled}
                  </p>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Próximos atendimentos</CardTitle>
                <CardDescription>
                  Solicitações pendentes, confirmadas ou reagendadas a partir de agora.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {upcoming.length === 0 ? (
                  <EmptyState
                    icon={<Calendar className="h-5 w-5" />}
                    title="Nenhum atendimento próximo"
                    description="Quando novos responsáveis solicitarem horários pela sua página pública, eles aparecerão aqui."
                  />
                ) : (
                  <div className="divide-y divide-border/70">
                    {upcoming.map((item) => {
                      const waLink = buildWhatsAppLink(item.guardian?.phone_whatsapp)
                      return (
                        <div
                          key={item.id}
                          className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-semibold text-text-main">
                                {item.patient?.full_name ?? 'Paciente'}
                              </p>
                              <Badge variant={appointmentStatusBadgeVariant[item.status]}>
                                {appointmentStatusLabel[item.status]}
                              </Badge>
                            </div>
                            <p className="text-xs text-text-secondary">
                              {new Intl.DateTimeFormat('pt-BR', {
                                timeZone: activeClinic.timezone,
                                dateStyle: 'short',
                                timeStyle: 'short',
                              }).format(new Date(item.starts_at))}
                              {item.guardian?.phone_whatsapp &&
                                ` • ${formatBrazilianPhone(item.guardian.phone_whatsapp)}`}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            {waLink && (
                              <a href={waLink} target="_blank" rel="noopener noreferrer">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  leftIcon={<MessageCircle className="h-3.5 w-3.5" />}
                                >
                                  WhatsApp
                                </Button>
                              </a>
                            )}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setSelectedAppt(item)}
                            >
                              Detalhes
                            </Button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <AppointmentDetailModal
        appointment={selectedAppt}
        clinicSlug={activeClinic.slug}
        clinicTimezone={activeClinic.timezone}
        onClose={() => setSelectedAppt(null)}
        onUpdated={() => void loadData()}
      />
    </AdminShell>
  )
}
