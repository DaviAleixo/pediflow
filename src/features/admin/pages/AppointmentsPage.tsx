import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, ClipboardList, MessageCircle, Search } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  DateInput,
  EmptyState,
  Input,
  LoadingBlock,
  Select,
} from '@/components/ui'
import { AdminShell } from '@/features/admin/components/AdminShell'
import { AppointmentDetailModal } from '@/features/admin/components/AppointmentDetailModal'
import {
  appointmentStatusBadgeVariant,
  appointmentStatusLabel,
} from '@/features/admin/components/appointmentStatus'
import {
  fetchClinicAppointmentsPage,
  type AdminAppointmentItem,
  type AppointmentStatus,
} from '@/features/admin/services/adminService'
import { useAuth } from '@/features/auth/AuthContext'
import { buildWhatsAppLink } from '@/services/whatsapp/whatsappLink'
import { formatBrazilianPhone } from '@/utils/phone'

export function AppointmentsPage() {
  const { activeClinic } = useAuth()
  const [appointments, setAppointments] = useState<AdminAppointmentItem[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const todayIso = useMemo(() => {
    const tz = activeClinic?.timezone ?? 'America/Sao_Paulo'
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date())
  }, [activeClinic?.timezone])

  const PAGE_SIZE = 15

  const [statusFilter, setStatusFilter] = useState<AppointmentStatus | 'all'>('all')
  const [startDate, setStartDate] = useState(todayIso)
  const [endDate, setEndDate] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [selectedAppt, setSelectedAppt] = useState<AdminAppointmentItem | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search)
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const loadData = useCallback(async () => {
    if (!activeClinic) return
    setLoading(true)
    setErrorMsg(null)
    try {
      const effectiveStart = startDate || todayIso
      const result = await fetchClinicAppointmentsPage(activeClinic.id, {
        status: statusFilter,
        cutoffIso: `${effectiveStart}T00:00:00`,
        endIso: endDate ? `${endDate}T23:59:59` : undefined,
        search: debouncedSearch,
        page,
        pageSize: PAGE_SIZE,
      })
      setAppointments(result.items)
      setTotalCount(result.totalCount)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao listar agendamentos.')
    } finally {
      setLoading(false)
    }
  }, [activeClinic, statusFilter, startDate, endDate, debouncedSearch, page, todayIso])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  if (!activeClinic) return null

  return (
    <AdminShell
      pageTitle="Agendamentos"
      pageSubtitle="Consulte solicitações, filtre por período e gerencie confirmações."
    >
      <div className="space-y-6">
        <Card>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              label="Buscar paciente ou telefone"
              placeholder="Nome ou DDD + número"
              leftIcon={<Search className="h-4 w-4" />}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select
              label="Status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as AppointmentStatus | 'all')
                setPage(1)
              }}
              options={[
                { value: 'all', label: 'Todos os status' },
                { value: 'pending', label: 'Pendente de confirmação' },
                { value: 'confirmed', label: 'Confirmado' },
                { value: 'rescheduled', label: 'Reagendado' },
                { value: 'completed', label: 'Realizado' },
                { value: 'cancelled', label: 'Cancelado' },
                { value: 'no_show', label: 'Não compareceu' },
              ]}
            />
            <DateInput
              label="Data inicial"
              min={todayIso}
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value)
                setPage(1)
              }}
            />
            <DateInput
              label="Data final"
              min={todayIso}
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value)
                setPage(1)
              }}
            />
          </CardContent>
        </Card>

        <Alert variant="info">
          Exibindo agendamentos a partir de hoje (00:00). Agendamentos{' '}
          <strong>pendentes de confirmação</strong> e <strong>reagendados</strong> permanecem
          visíveis mesmo após a meia-noite; os demais saem desta lista e ficam salvos em{' '}
          <Link to="/admin/relatorios" className="font-semibold underline">
            Relatórios
          </Link>
          .
        </Alert>

        {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

        {loading ? (
          <LoadingBlock message="Carregando agendamentos..." />
        ) : appointments.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" />}
            title="Nenhum agendamento encontrado"
            description="Ajuste os filtros acima ou aguarde novas solicitações."
          />
        ) : (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-surface-muted/70 text-xs font-semibold text-text-secondary">
                  <tr>
                    <th className="px-4 py-3.5">Paciente</th>
                    <th className="px-4 py-3.5">Nascimento</th>
                    <th className="px-4 py-3.5">Telefone</th>
                    <th className="px-4 py-3.5">Convênio</th>
                    <th className="px-4 py-3.5">Consulta</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Solicitado em</th>
                    <th className="px-4 py-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {appointments.map((item) => {
                    const waLink = buildWhatsAppLink(item.guardian?.phone_whatsapp)
                    return (
                      <tr key={item.id} className="hover:bg-surface-muted/40">
                        <td className="px-4 py-3.5 font-medium text-text-main">
                          {item.patient?.full_name ?? '—'}
                        </td>
                        <td className="px-4 py-3.5 text-text-secondary">
                          {item.patient?.birth_date
                            ? format(new Date(`${item.patient.birth_date}T00:00:00`), 'dd/MM/yyyy', {
                                locale: ptBR,
                              })
                            : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-text-secondary">
                          {item.guardian?.phone_whatsapp
                            ? formatBrazilianPhone(item.guardian.phone_whatsapp)
                            : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-text-secondary">
                          {item.insurance_name || '—'}
                        </td>
                        <td className="px-4 py-3.5 text-text-main">
                          {new Intl.DateTimeFormat('pt-BR', {
                            timeZone: activeClinic.timezone,
                            dateStyle: 'short',
                            timeStyle: 'short',
                          }).format(new Date(item.starts_at))}
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge variant={appointmentStatusBadgeVariant[item.status]}>
                            {appointmentStatusLabel[item.status]}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-text-secondary">
                          {format(new Date(item.created_at), 'dd/MM/yyyy HH:mm', { locale: ptBR })}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {waLink && (
                              <a href={waLink} target="_blank" rel="noopener noreferrer">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  aria-label="Abrir WhatsApp"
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
                              Gerenciar
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-text-secondary">
              <span>
                Mostrando {(page - 1) * PAGE_SIZE + 1}–
                {Math.min(page * PAGE_SIZE, totalCount)} de {totalCount} agendamento(s)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
                >
                  Anterior
                </Button>
                <span className="px-2 font-medium text-text-main">
                  Página {page} de {totalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
                >
                  Próxima
                </Button>
              </div>
            </div>
          </Card>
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
