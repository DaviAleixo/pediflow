import { useCallback, useEffect, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, MessageCircle, Search, Users } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  LoadingBlock,
  Modal,
} from '@/components/ui'
import { AdminShell } from '@/features/admin/components/AdminShell'
import {
  appointmentStatusBadgeVariant,
  appointmentStatusLabel,
} from '@/features/admin/components/appointmentStatus'
import {
  fetchPatientsWithHistoryPage,
  type PatientWithHistory,
} from '@/features/admin/services/adminService'
import { useAuth } from '@/features/auth/AuthContext'
import { buildWhatsAppLink } from '@/services/whatsapp/whatsappLink'
import { formatBrazilianPhone } from '@/utils/phone'

export function PatientsPage() {
  const { activeClinic } = useAuth()
  const PAGE_SIZE = 15

  const [patients, setPatients] = useState<PatientWithHistory[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [selectedPatient, setSelectedPatient] = useState<PatientWithHistory | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search)
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const loadPatients = useCallback(async () => {
    if (!activeClinic) return
    setLoading(true)
    setErrorMsg(null)
    try {
      const result = await fetchPatientsWithHistoryPage(activeClinic.id, {
        search: debouncedSearch,
        page,
        pageSize: PAGE_SIZE,
      })
      setPatients(result.items)
      setTotalCount(result.totalCount)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar pacientes.')
    } finally {
      setLoading(false)
    }
  }, [activeClinic, debouncedSearch, page])

  useEffect(() => {
    void loadPatients()
  }, [loadPatients])

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  if (!activeClinic) return null

  return (
    <AdminShell
      pageTitle="Pacientes"
      pageSubtitle="Registro de pacientes atendidos e histórico de agendamentos (sem prontuário clínico)."
    >
      <div className="space-y-6">
        <Card>
          <CardContent>
            <Input
              label="Buscar paciente ou telefone do responsável"
              placeholder="Nome do paciente ou telefone"
              leftIcon={<Search className="h-4 w-4" />}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </CardContent>
        </Card>

        {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

        {loading ? (
          <LoadingBlock message="Carregando pacientes..." />
        ) : patients.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="Nenhum paciente registrado"
            description="Os pacientes serão listados aqui automaticamente após solicitações de agendamento."
          />
        ) : (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-surface-muted/70 text-xs font-semibold text-text-secondary">
                  <tr>
                    <th className="px-4 py-3.5">Nome completo do paciente</th>
                    <th className="px-4 py-3.5">Data de nascimento</th>
                    <th className="px-4 py-3.5">Telefone do responsável</th>
                    <th className="px-4 py-3.5">Consultas</th>
                    <th className="px-4 py-3.5 text-right">Histórico</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {patients.map((patient) => (
                    <tr key={patient.id} className="hover:bg-surface-muted/40">
                      <td className="px-4 py-3.5 font-medium text-text-main">
                        {patient.full_name}
                      </td>
                      <td className="px-4 py-3.5 text-text-secondary">
                        {format(new Date(`${patient.birth_date}T00:00:00`), 'dd/MM/yyyy', {
                          locale: ptBR,
                        })}
                      </td>
                      <td className="px-4 py-3.5 text-text-secondary">
                        {patient.guardian?.phone_whatsapp
                          ? formatBrazilianPhone(patient.guardian.phone_whatsapp)
                          : '—'}
                      </td>
                      <td className="px-4 py-3.5 text-text-main">
                        {patient.appointments.length}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedPatient(patient)}
                        >
                          Ver histórico
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-text-secondary">
              <span>
                Mostrando {(page - 1) * PAGE_SIZE + 1}–
                {Math.min(page * PAGE_SIZE, totalCount)} de {totalCount} paciente(s)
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

      <Modal
        isOpen={Boolean(selectedPatient)}
        onClose={() => setSelectedPatient(null)}
        title={selectedPatient?.full_name ?? 'Histórico do Paciente'}
        description={
          selectedPatient?.birth_date
            ? `Nascimento: ${format(new Date(`${selectedPatient.birth_date}T00:00:00`), 'dd/MM/yyyy', { locale: ptBR })}`
            : undefined
        }
        size="lg"
      >
        {selectedPatient && (
          <div className="space-y-4">
            {selectedPatient.guardian?.phone_whatsapp && (
              <div className="flex items-center justify-between rounded-xl border border-border bg-surface-muted/60 px-4 py-3 text-sm">
                <div>
                  <p className="text-xs text-text-secondary">Telefone do responsável</p>
                  <p className="font-medium text-text-main">
                    {formatBrazilianPhone(selectedPatient.guardian.phone_whatsapp)}
                  </p>
                </div>
                {(() => {
                  const link = buildWhatsAppLink(selectedPatient.guardian.phone_whatsapp)
                  return link ? (
                    <a href={link} target="_blank" rel="noopener noreferrer">
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={<MessageCircle className="h-3.5 w-3.5" />}
                      >
                        WhatsApp
                      </Button>
                    </a>
                  ) : null
                })()}
              </div>
            )}

            <div className="divide-y divide-border/70 rounded-xl border border-border">
              {selectedPatient.appointments.length === 0 ? (
                <p className="p-4 text-sm text-text-secondary">Sem agendamentos registrados.</p>
              ) : (
                selectedPatient.appointments.map((appt) => (
                  <div key={appt.id} className="flex items-center justify-between px-4 py-3 text-sm">
                    <div>
                      <p className="font-medium text-text-main">
                        {new Intl.DateTimeFormat('pt-BR', {
                          timeZone: activeClinic.timezone,
                          dateStyle: 'short',
                          timeStyle: 'short',
                        }).format(new Date(appt.starts_at))}
                      </p>
                      <p className="text-xs text-text-secondary">{appt.protocol}</p>
                    </div>
                    <Badge variant={appointmentStatusBadgeVariant[appt.status]}>
                      {appointmentStatusLabel[appt.status]}
                    </Badge>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </Modal>
    </AdminShell>
  )
}
