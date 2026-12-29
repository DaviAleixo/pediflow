import { useCallback, useEffect, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  MessageCircle,
  Search,
} from 'lucide-react'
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
  Modal,
  Select,
  useToast,
} from '@/components/ui'
import { AdminShell } from '@/features/admin/components/AdminShell'
import {
  convertWaitlistToAppointment,
  fetchClinicWaitlistPage,
  updateWaitlistStatus,
  type WaitlistEntryRow,
  type WaitlistStatus,
} from '@/features/admin/services/adminService'
import { useAuth } from '@/features/auth/AuthContext'
import { fetchAvailableSlots, type AvailableSlot } from '@/features/booking/services/bookingService'
import { buildWhatsAppLink } from '@/services/whatsapp/whatsappLink'
import { formatBrazilianPhone } from '@/utils/phone'

const statusLabel: Record<WaitlistStatus, string> = {
  waiting: 'Aguardando',
  contacted: 'Chamado',
  scheduled: 'Agendado',
  cancelled: 'Desistiu / Cancelado',
}

const statusVariant: Record<WaitlistStatus, 'pending' | 'info' | 'confirmed' | 'cancelled'> = {
  waiting: 'pending',
  contacted: 'info',
  scheduled: 'confirmed',
  cancelled: 'cancelled',
}

export function WaitlistPage() {
  const { activeClinic } = useAuth()
  const { showToast } = useToast()
  const PAGE_SIZE = 15

  const [entries, setEntries] = useState<WaitlistEntryRow[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<WaitlistStatus | 'all'>('all')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)

  const [fitEntry, setFitEntry] = useState<WaitlistEntryRow | null>(null)
  const [fitDate, setFitDate] = useState(() => format(new Date(), 'yyyy-MM-dd'))
  const [fitSlots, setFitSlots] = useState<AvailableSlot[]>([])
  const [fitSlotsLoading, setFitSlotsLoading] = useState(false)
  const [selectedFitSlot, setSelectedFitSlot] = useState('')
  const [busyFit, setBusyFit] = useState(false)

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
      const res = await fetchClinicWaitlistPage(activeClinic.id, {
        status: statusFilter,
        search: debouncedSearch,
        page,
        pageSize: PAGE_SIZE,
      })
      setEntries(res.items)
      setTotalCount(res.totalCount)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar fila de espera.')
    } finally {
      setLoading(false)
    }
  }, [activeClinic, statusFilter, debouncedSearch, page])

  useEffect(() => {
    void loadData()
  }, [loadData])

  useEffect(() => {
    if (!fitEntry || !activeClinic || !fitDate) return
    let active = true

    async function loadSlots() {
      if (!activeClinic || !fitEntry) return
      setFitSlotsLoading(true)
      setSelectedFitSlot('')
      try {
        const slots = await fetchAvailableSlots(
          activeClinic.slug,
          fitDate,
          fitEntry.insurance_name,
        )
        if (active) setFitSlots(slots)
      } catch {
        if (active) setFitSlots([])
      } finally {
        if (active) setFitSlotsLoading(false)
      }
    }

    void loadSlots()
    return () => {
      active = false
    }
  }, [fitEntry, activeClinic, fitDate])

  if (!activeClinic) return null

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  async function handleStatusChange(id: string, nextStatus: WaitlistStatus) {
    try {
      await updateWaitlistStatus(id, nextStatus)
      showToast({ title: `Status atualizado para ${statusLabel[nextStatus]}`, variant: 'success' })
      await loadData()
    } catch (err) {
      showToast({
        title: 'Erro ao atualizar status',
        description: err instanceof Error ? err.message : 'Tente novamente.',
        variant: 'error',
      })
    }
  }

  async function handleConfirmFit() {
    if (!fitEntry || !selectedFitSlot) return
    setBusyFit(true)
    try {
      const result = await convertWaitlistToAppointment(fitEntry.id, selectedFitSlot)
      showToast({
        title: 'Paciente encaixado e confirmado!',
        description: result?.protocol ? `Protocolo ${result.protocol}` : undefined,
        variant: 'success',
      })
      setFitEntry(null)
      await loadData()
    } catch (err) {
      showToast({
        title: 'Não foi possível encaixar',
        description: err instanceof Error ? err.message : 'Tente outro horário.',
        variant: 'error',
      })
    } finally {
      setBusyFit(false)
    }
  }

  return (
    <AdminShell
      pageTitle="Fila de espera"
      pageSubtitle="Pacientes aguardando vaga por ordem de chegada. Chame pelo WhatsApp ou encaixe em um horário."
    >
      <div className="space-y-6">
        {!activeClinic.waitlist_enabled && (
          <Alert variant="warning">
            A fila de espera está <strong>desativada</strong> para novos pacientes na página pública.
            Você pode ativá-la na aba <strong>Disponibilidade</strong>.
          </Alert>
        )}

        <Card>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Buscar paciente, telefone ou convênio"
              placeholder="Nome, telefone ou convênio"
              leftIcon={<Search className="h-4 w-4" />}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select
              label="Status na fila"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as WaitlistStatus | 'all')
                setPage(1)
              }}
              options={[
                { value: 'all', label: 'Todos os status' },
                { value: 'waiting', label: 'Aguardando' },
                { value: 'contacted', label: 'Chamado' },
                { value: 'scheduled', label: 'Agendado' },
                { value: 'cancelled', label: 'Desistiu / Cancelado' },
              ]}
            />
          </CardContent>
        </Card>

        {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

        {loading ? (
          <LoadingBlock message="Carregando fila de espera..." />
        ) : entries.length === 0 ? (
          <EmptyState
            icon={<Clock3 className="h-5 w-5" />}
            title="Nenhum paciente na fila de espera"
            description="Quando a agenda estiver sem vagas e a fila estiver ativada, os pacientes aparecerão aqui por ordem de chegada."
          />
        ) : (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-surface-muted/70 text-xs font-semibold text-text-secondary">
                  <tr>
                    <th className="px-4 py-3.5">Paciente</th>
                    <th className="px-4 py-3.5">Telefone</th>
                    <th className="px-4 py-3.5">Convênio</th>
                    <th className="px-4 py-3.5">Entrada na fila</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {entries.map((item) => {
                    const waLink = buildWhatsAppLink(
                      item.guardian_phone,
                      `Olá! Surgiu uma vaga na agenda de ${activeClinic.display_name} compatível com ${item.insurance_name}. Ainda tem interesse para ${item.patient_name}?`,
                    )
                    const canFit = item.status === 'waiting' || item.status === 'contacted'
                    return (
                      <tr key={item.id} className="hover:bg-surface-muted/40">
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-text-main">{item.patient_name}</p>
                          <p className="text-xs text-text-secondary">
                            Nasc.:{' '}
                            {format(new Date(`${item.patient_birth_date}T00:00:00`), 'dd/MM/yyyy', {
                              locale: ptBR,
                            })}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-text-secondary">
                          {formatBrazilianPhone(item.guardian_phone)}
                        </td>
                        <td className="px-4 py-3.5 text-text-main">{item.insurance_name}</td>
                        <td className="px-4 py-3.5 text-xs text-text-secondary">
                          {format(new Date(item.created_at), 'dd/MM/yyyy HH:mm', { locale: ptBR })}
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge variant={statusVariant[item.status]}>
                            {statusLabel[item.status]}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {waLink && (
                              <a
                                href={waLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => {
                                  if (item.status === 'waiting') {
                                    void handleStatusChange(item.id, 'contacted')
                                  }
                                }}
                              >
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  leftIcon={<MessageCircle className="h-3.5 w-3.5" />}
                                >
                                  WhatsApp
                                </Button>
                              </a>
                            )}
                            {canFit && (
                              <Button
                                variant="outline"
                                size="sm"
                                leftIcon={<CalendarCheck2 className="h-3.5 w-3.5" />}
                                onClick={() => setFitEntry(item)}
                              >
                                Encaixar
                              </Button>
                            )}
                            {canFit && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => void handleStatusChange(item.id, 'cancelled')}
                              >
                                Remover
                              </Button>
                            )}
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
                {Math.min(page * PAGE_SIZE, totalCount)} de {totalCount} registro(s)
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
        isOpen={Boolean(fitEntry)}
        onClose={() => setFitEntry(null)}
        title={`Encaixar ${fitEntry?.patient_name ?? ''}`}
        description={
          fitEntry
            ? `Convênio: ${fitEntry.insurance_name}`
            : undefined
        }
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setFitEntry(null)}>
              Cancelar
            </Button>
            <Button
              disabled={!selectedFitSlot}
              isLoading={busyFit}
              onClick={() => void handleConfirmFit()}
            >
              Confirmar encaixe
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <DateInput
            label="Data do encaixe"
            min={format(new Date(), 'yyyy-MM-dd')}
            value={fitDate}
            onChange={(e) => setFitDate(e.target.value)}
          />
          {fitSlotsLoading ? (
            <LoadingBlock message="Buscando horários livres compatíveis com o convênio..." />
          ) : fitSlots.length === 0 ? (
            <Alert variant="info">
              Nenhum horário livre encontrado nesta data para {fitEntry?.insurance_name}.
            </Alert>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {fitSlots.map((slot) => {
                const label = new Intl.DateTimeFormat('pt-BR', {
                  timeZone: activeClinic.timezone,
                  hour: '2-digit',
                  minute: '2-digit',
                }).format(new Date(slot.slot_start))
                const selected = selectedFitSlot === slot.slot_start
                return (
                  <button
                    key={slot.slot_start}
                    type="button"
                    onClick={() => setSelectedFitSlot(slot.slot_start)}
                    className={`rounded-lg border px-2 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'border-primary bg-primary text-white'
                        : 'border-border bg-surface text-text-main hover:border-primary/60'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </Modal>
    </AdminShell>
  )
}
