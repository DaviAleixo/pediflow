import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  endOfDay,
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, Download, FileSpreadsheet, Printer } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  DateInput,
  EmptyState,
  LoadingBlock,
  Tabs,
} from '@/components/ui'
import { AdminShell } from '@/features/admin/components/AdminShell'
import {
  appointmentStatusBadgeVariant,
  appointmentStatusLabel,
} from '@/features/admin/components/appointmentStatus'
import {
  fetchClinicAppointments,
  fetchClinicReportsPage,
  type ReportAppointmentRow,
} from '@/features/admin/services/adminService'
import { buildCsvContent, downloadCsvFile } from '@/features/admin/utils/exportCsv'
import { useAuth } from '@/features/auth/AuthContext'
import { formatBrazilianPhone } from '@/utils/phone'

type ReportPeriod = 'day' | 'week' | 'month' | 'year' | 'custom'

export function ReportsPage() {
  const { activeClinic } = useAuth()
  const PAGE_SIZE = 15

  const [period, setPeriod] = useState<ReportPeriod>('month')
  const [customStart, setCustomStart] = useState(() => format(new Date(), 'yyyy-MM-dd'))
  const [customEnd, setCustomEnd] = useState(() => format(new Date(), 'yyyy-MM-dd'))
  const [page, setPage] = useState(1)

  const [appointments, setAppointments] = useState<ReportAppointmentRow[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    completed: 0,
    confirmed: 0,
    pending: 0,
    cancelled: 0,
    noShow: 0,
  })
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const range = useMemo(() => {
    const now = new Date()
    if (period === 'day') {
      return {
        startIso: startOfDay(now).toISOString(),
        endIso: endOfDay(now).toISOString(),
        label: format(now, "dd 'de' MMMM 'de' yyyy", { locale: ptBR }),
      }
    }
    if (period === 'week') {
      const start = startOfWeek(now, { weekStartsOn: 0 })
      const end = endOfWeek(now, { weekStartsOn: 0 })
      return {
        startIso: start.toISOString(),
        endIso: end.toISOString(),
        label: `${format(start, 'dd/MM')} até ${format(end, 'dd/MM/yyyy')}`,
      }
    }
    if (period === 'month') {
      const start = startOfMonth(now)
      const end = endOfMonth(now)
      return {
        startIso: start.toISOString(),
        endIso: end.toISOString(),
        label: format(now, "MMMM 'de' yyyy", { locale: ptBR }),
      }
    }
    if (period === 'year') {
      const start = startOfYear(now)
      const end = endOfYear(now)
      return {
        startIso: start.toISOString(),
        endIso: end.toISOString(),
        label: format(now, 'yyyy'),
      }
    }

    const safeStart = customStart || format(now, 'yyyy-MM-dd')
    const safeEnd = customEnd || safeStart
    return {
      startIso: `${safeStart}T00:00:00`,
      endIso: `${safeEnd}T23:59:59`,
      label: `${format(new Date(`${safeStart}T00:00:00`), 'dd/MM/yyyy')} até ${format(
        new Date(`${safeEnd}T00:00:00`),
        'dd/MM/yyyy',
      )}`,
    }
  }, [period, customStart, customEnd])

  const loadReport = useCallback(async () => {
    if (!activeClinic) return
    setLoading(true)
    setErrorMsg(null)
    try {
      const result = await fetchClinicReportsPage(activeClinic.id, {
        startIso: range.startIso,
        endIso: range.endIso,
        page,
        pageSize: PAGE_SIZE,
      })
      setAppointments(result.items)
      setSummary(result.summary)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar relatório.')
    } finally {
      setLoading(false)
    }
  }, [activeClinic, range.startIso, range.endIso, page])

  useEffect(() => {
    void loadReport()
  }, [loadReport])

  const totalPages = Math.max(1, Math.ceil(summary.total / PAGE_SIZE))

  if (!activeClinic) return null

  const tz = activeClinic.timezone

  async function handleExportCsv() {
    if (!activeClinic) return
    setExporting(true)
    try {
      const fullList = await fetchClinicAppointments(activeClinic.id, {
        startIso: range.startIso,
        endIso: range.endIso,
      })
      const headers = [
        'Protocolo',
        'Paciente',
        'Nascimento',
        'Telefone do Responsável',
        'Convênio',
        'Data',
        'Horário',
        'Status',
        'Aceite LGPD',
        'Versão Termo LGPD',
        'Observações',
      ]

      const rows = fullList.map((item) => {
        const dt = new Date(item.starts_at)
        const dateStr = new Intl.DateTimeFormat('pt-BR', {
          timeZone: tz,
          dateStyle: 'short',
        }).format(dt)
        const timeStr = new Intl.DateTimeFormat('pt-BR', {
          timeZone: tz,
          timeStyle: 'short',
        }).format(dt)
        const birthStr = item.patient?.birth_date
          ? format(new Date(`${item.patient.birth_date}T00:00:00`), 'dd/MM/yyyy')
          : ''
        const phoneStr = item.guardian?.phone_whatsapp
          ? formatBrazilianPhone(item.guardian.phone_whatsapp)
          : ''

        return [
          item.protocol,
          item.patient?.full_name ?? '',
          birthStr,
          phoneStr,
          item.insurance_name ?? '',
          dateStr,
          timeStr,
          appointmentStatusLabel[item.status],
          item.lgpd_consent_at
            ? new Intl.DateTimeFormat('pt-BR', {
                timeZone: tz,
                dateStyle: 'short',
                timeStyle: 'short',
              }).format(new Date(item.lgpd_consent_at))
            : '',
          item.lgpd_terms_version ?? '',
          item.reason ?? '',
        ]
      })

      const csv = buildCsvContent(headers, rows)
      const fileDate = format(new Date(), 'yyyy-MM-dd')
      downloadCsvFile(`relatorio-${activeClinic.slug}-${period}-${fileDate}.csv`, csv)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao exportar CSV.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <AdminShell
      pageTitle="Relatórios"
      pageSubtitle={`Histórico completo de pacientes e consultas (${range.label}).`}
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Printer className="h-3.5 w-3.5" />}
            disabled={summary.total === 0}
            onClick={() => window.print()}
          >
            Imprimir / PDF
          </Button>
          <Button
            size="sm"
            leftIcon={<Download className="h-3.5 w-3.5" />}
            disabled={summary.total === 0}
            isLoading={exporting}
            onClick={() => void handleExportCsv()}
          >
            Exportar CSV (Excel)
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <Card>
          <CardContent className="space-y-4">
            <Tabs
              activeId={period}
              onChange={(id) => {
                setPeriod(id as ReportPeriod)
                setPage(1)
              }}
              items={[
                { id: 'day', label: 'Dia' },
                { id: 'week', label: 'Semana' },
                { id: 'month', label: 'Mês' },
                { id: 'year', label: 'Ano' },
                { id: 'custom', label: 'Período personalizado' },
              ]}
            />

            {period === 'custom' && (
              <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2 md:max-w-lg">
                <DateInput
                  label="Data inicial"
                  value={customStart}
                  onChange={(e) => {
                    setCustomStart(e.target.value)
                    setPage(1)
                  }}
                />
                <DateInput
                  label="Data final"
                  value={customEnd}
                  onChange={(e) => {
                    setCustomEnd(e.target.value)
                    setPage(1)
                  }}
                />
              </div>
            )}
          </CardContent>
        </Card>

        {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

        {loading ? (
          <LoadingBlock message="Gerando relatório..." />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              <Card>
                <CardContent className="space-y-1">
                  <p className="text-xs font-medium text-text-secondary">Total</p>
                  <p className="font-serif text-2xl font-semibold text-text-main">
                    {summary.total}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="space-y-1">
                  <p className="text-xs font-medium text-text-secondary">Realizadas</p>
                  <p className="font-serif text-2xl font-semibold text-info">
                    {summary.completed}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="space-y-1">
                  <p className="text-xs font-medium text-text-secondary">Confirmadas</p>
                  <p className="font-serif text-2xl font-semibold text-success">
                    {summary.confirmed}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="space-y-1">
                  <p className="text-xs font-medium text-text-secondary">Pendentes</p>
                  <p className="font-serif text-2xl font-semibold text-warning">
                    {summary.pending}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="space-y-1">
                  <p className="text-xs font-medium text-text-secondary">Canceladas</p>
                  <p className="font-serif text-2xl font-semibold text-error">
                    {summary.cancelled}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="space-y-1">
                  <p className="text-xs font-medium text-text-secondary">Faltas</p>
                  <p className="font-serif text-2xl font-semibold text-text-secondary">
                    {summary.noShow}
                  </p>
                </CardContent>
              </Card>
            </div>

            {appointments.length === 0 ? (
              <EmptyState
                icon={<FileSpreadsheet className="h-5 w-5" />}
                title="Nenhum registro neste período"
                description="Altere o filtro acima (Dia, Semana, Mês, Ano ou Período personalizado) para consultar outros atendimentos."
              />
            ) : (
              <Card>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border bg-surface-muted/70 text-xs font-semibold text-text-secondary">
                      <tr>
                        <th className="px-4 py-3.5">Protocolo</th>
                        <th className="px-4 py-3.5">Paciente</th>
                        <th className="px-4 py-3.5">Nascimento</th>
                        <th className="px-4 py-3.5">Telefone</th>
                        <th className="px-4 py-3.5">Convênio</th>
                        <th className="px-4 py-3.5">Data / Hora</th>
                        <th className="px-4 py-3.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {appointments.map((item) => (
                        <tr key={item.id} className="hover:bg-surface-muted/40">
                          <td className="px-4 py-3.5 font-mono text-xs text-text-secondary">
                            {item.protocol}
                          </td>
                          <td className="px-4 py-3.5 font-medium text-text-main">
                            {item.patient_full_name ?? '—'}
                          </td>
                          <td className="px-4 py-3.5 text-text-secondary">
                            {item.patient_birth_date
                              ? format(
                                  new Date(`${item.patient_birth_date}T00:00:00`),
                                  'dd/MM/yyyy',
                                  { locale: ptBR },
                                )
                              : '—'}
                          </td>
                          <td className="px-4 py-3.5 text-text-secondary">
                            {item.guardian_phone_whatsapp
                              ? formatBrazilianPhone(item.guardian_phone_whatsapp)
                              : '—'}
                          </td>
                          <td className="px-4 py-3.5 text-text-secondary">
                            {item.insurance_name || '—'}
                          </td>
                          <td className="px-4 py-3.5 text-text-main">
                            {new Intl.DateTimeFormat('pt-BR', {
                              timeZone: tz,
                              dateStyle: 'short',
                              timeStyle: 'short',
                            }).format(new Date(item.starts_at))}
                          </td>
                          <td className="px-4 py-3.5">
                            <Badge variant={appointmentStatusBadgeVariant[item.status]}>
                              {appointmentStatusLabel[item.status]}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-text-secondary">
                  <span>
                    Mostrando {(page - 1) * PAGE_SIZE + 1}–
                    {Math.min(page * PAGE_SIZE, summary.total)} de {summary.total} registro(s)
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
          </>
        )}
      </div>
    </AdminShell>
  )
}
