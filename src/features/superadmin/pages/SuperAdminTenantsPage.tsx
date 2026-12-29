import { useCallback, useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Building2, Plus, Search } from 'lucide-react'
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
  PhoneInput,
  Select,
  useToast,
  type BadgeVariant,
} from '@/components/ui'
import { SuperAdminShell } from '@/features/superadmin/components/SuperAdminShell'
import {
  changeTenantStatusBySuperAdmin,
  createTenantBySuperAdmin,
  fetchAllTenants,
  fetchPlans,
  updateTenantBySuperAdmin,
  type PlanRow,
  type SuperAdminTenantItem,
  type TenantAccountStatus,
} from '@/features/superadmin/services/superadminService'

const statusLabels: Record<TenantAccountStatus, string> = {
  active: 'Ativo',
  onboarding: 'Em implantação',
  suspended: 'Suspenso',
  closed: 'Encerrado',
}

const statusBadges: Record<TenantAccountStatus, BadgeVariant> = {
  active: 'confirmed',
  onboarding: 'info',
  suspended: 'warning',
  closed: 'cancelled',
}

export function SuperAdminTenantsPage() {
  const { showToast } = useToast()
  const [tenants, setTenants] = useState<SuperAdminTenantItem[]>([])
  const [plans, setPlans] = useState<PlanRow[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | TenantAccountStatus>('all')

  const [createOpen, setCreateOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newSlug, setNewSlug] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [newPhone, setNewPhone] = useState('')
  const [newPlanId, setNewPlanId] = useState('')
  const [saving, setSaving] = useState(false)

  const [selectedTenant, setSelectedTenant] = useState<SuperAdminTenantItem | null>(null)
  const [editName, setEditName] = useState('')
  const [editSlug, setEditSlug] = useState('')
  const [editPhone, setEditPhone] = useState('')
  const [editPlanId, setEditPlanId] = useState('')
  const [statusReason, setStatusReason] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const [tData, pData] = await Promise.all([fetchAllTenants(), fetchPlans()])
      setTenants(tData)
      setPlans(pData)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar clientes.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return tenants.filter((t) => {
      const matchesStatus = statusFilter === 'all' || t.account_status === statusFilter
      const matchesQuery =
        !q || t.display_name.toLowerCase().includes(q) || t.slug.toLowerCase().includes(q)
      return matchesStatus && matchesQuery
    })
  }, [tenants, search, statusFilter])

  function openDetails(tenant: SuperAdminTenantItem) {
    setSelectedTenant(tenant)
    setEditName(tenant.display_name)
    setEditSlug(tenant.slug)
    setEditPhone(tenant.phone_whatsapp ?? '')
    setEditPlanId(tenant.plan_id ?? '')
    setStatusReason('')
  }

  async function handleCreate() {
    setSaving(true)
    setErrorMsg(null)
    try {
      await createTenantBySuperAdmin({
        displayName: newName,
        slug: newSlug,
        ownerEmail: newEmail,
        phoneWhatsapp: newPhone,
        planId: newPlanId || null,
      })
      showToast({ title: 'Cliente criado com sucesso', variant: 'success' })
      setCreateOpen(false)
      setNewName('')
      setNewSlug('')
      setNewEmail('')
      setNewPhone('')
      setNewPlanId('')
      void load()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao criar cliente.')
    } finally {
      setSaving(false)
    }
  }

  async function handleSaveEdit() {
    if (!selectedTenant) return
    setSaving(true)
    try {
      await updateTenantBySuperAdmin({
        clinicId: selectedTenant.id,
        displayName: editName,
        slug: editSlug,
        phoneWhatsapp: editPhone,
        planId: editPlanId || null,
      })
      showToast({ title: 'Dados do cliente atualizados', variant: 'success' })
      setSelectedTenant(null)
      void load()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar cliente.')
    } finally {
      setSaving(false)
    }
  }

  async function handleStatusChange(nextStatus: TenantAccountStatus) {
    if (!selectedTenant) return
    setSaving(true)
    try {
      await changeTenantStatusBySuperAdmin(selectedTenant.id, nextStatus, statusReason)
      showToast({
        title: `Status alterado para ${statusLabels[nextStatus]}`,
        variant: 'success',
      })
      setSelectedTenant(null)
      void load()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao alterar status.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <SuperAdminShell
      pageTitle="Clientes (Tenants)"
      pageSubtitle="Administração de contas, status operacional e planos associados."
      headerActions={
        <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
          Novo cliente
        </Button>
      }
    >
      <div className="space-y-6">
        <Card>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Buscar por nome ou slug"
              placeholder="Ex.: caroline-ribeiro"
              leftIcon={<Search className="h-4 w-4" />}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select
              label="Filtrar por status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | TenantAccountStatus)}
              options={[
                { value: 'all', label: 'Todos' },
                { value: 'active', label: 'Ativo' },
                { value: 'onboarding', label: 'Em implantação' },
                { value: 'suspended', label: 'Suspenso' },
                { value: 'closed', label: 'Encerrado' },
              ]}
            />
          </CardContent>
        </Card>

        {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

        {loading ? (
          <LoadingBlock message="Carregando clientes..." />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Building2 className="h-5 w-5" />}
            title="Nenhum cliente encontrado"
            description="Cadastre um novo estabelecimento ou ajuste os filtros."
          />
        ) : (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-surface-muted text-xs font-semibold text-text-secondary">
                  <tr>
                    <th className="px-4 py-3.5">Estabelecimento</th>
                    <th className="px-4 py-3.5">Slug</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Plano</th>
                    <th className="px-4 py-3.5">Usuários</th>
                    <th className="px-4 py-3.5">Agendamentos</th>
                    <th className="px-4 py-3.5">Cadastro</th>
                    <th className="px-4 py-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {filtered.map((t) => {
                    const st = t.account_status as TenantAccountStatus
                    return (
                      <tr key={t.id} className="hover:bg-surface-muted/50">
                        <td className="px-4 py-3.5 font-medium text-text-main">{t.display_name}</td>
                        <td className="px-4 py-3.5 font-mono text-xs text-text-secondary">
                          /{t.slug}
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge variant={statusBadges[st]}>{statusLabels[st]}</Badge>
                        </td>
                        <td className="px-4 py-3.5 text-text-secondary">
                          {t.plan_name ?? 'Sem plano'}
                        </td>
                        <td className="px-4 py-3.5 text-text-main">{t.users_count}</td>
                        <td className="px-4 py-3.5 text-text-main">{t.appointments_count}</td>
                        <td className="px-4 py-3.5 text-xs text-text-secondary">
                          {format(new Date(t.created_at), 'dd/MM/yyyy', { locale: ptBR })}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <Button variant="outline" size="sm" onClick={() => openDetails(t)}>
                            Detalhes
                          </Button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      {/* Modal Criar Cliente */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Cadastrar novo cliente"
        description="O e-mail informado deve corresponder a um usuário já registrado no Supabase Auth."
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button isLoading={saving} onClick={() => void handleCreate()}>
              Criar cliente
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Nome do estabelecimento / profissional"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            required
          />
          <Input
            label="Slug exclusivo"
            placeholder="ex.: clinica-pediatrica"
            value={newSlug}
            onChange={(e) => setNewSlug(e.target.value)}
            required
          />
          <Input
            label="E-mail do responsável (Supabase Auth)"
            type="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            required
          />
          <PhoneInput label="WhatsApp de contato" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} />
          <Select
            label="Plano (opcional)"
            placeholder="Sem plano associado"
            value={newPlanId}
            onChange={(e) => setNewPlanId(e.target.value)}
            options={plans.map((p) => ({ value: p.id, label: p.name }))}
          />
        </div>
      </Modal>

      {/* Modal Detalhes & Controle de Status */}
      <Modal
        isOpen={Boolean(selectedTenant)}
        onClose={() => setSelectedTenant(null)}
        title={selectedTenant?.display_name ?? 'Detalhes do Cliente'}
        description={selectedTenant ? `ID: ${selectedTenant.id}` : undefined}
        size="lg"
      >
        {selectedTenant && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Nome comercial"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
              <Input label="Slug" value={editSlug} onChange={(e) => setEditSlug(e.target.value)} />
              <PhoneInput
                label="WhatsApp"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
              />
              <Select
                label="Plano associado"
                placeholder="Sem plano"
                value={editPlanId}
                onChange={(e) => setEditPlanId(e.target.value)}
                options={plans.map((p) => ({ value: p.id, label: p.name }))}
              />
            </div>

            <div className="flex justify-end">
              <Button isLoading={saving} onClick={() => void handleSaveEdit()}>
                Salvar alterações
              </Button>
            </div>

            <div className="space-y-3 border-t border-border pt-4">
              <p className="text-sm font-semibold text-text-main">Controle de status da conta</p>
              <Input
                label="Motivo da alteração (auditado)"
                placeholder="Ex.: Inadimplência, solicitação do cliente, liberação..."
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                {selectedTenant.account_status !== 'active' && (
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={saving}
                    onClick={() => void handleStatusChange('active')}
                  >
                    Ativar / Reativar
                  </Button>
                )}
                {selectedTenant.account_status !== 'suspended' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    isLoading={saving}
                    onClick={() => void handleStatusChange('suspended')}
                  >
                    Suspender conta
                  </Button>
                )}
                {selectedTenant.account_status !== 'closed' && (
                  <Button
                    variant="danger"
                    size="sm"
                    isLoading={saving}
                    onClick={() => void handleStatusChange('closed')}
                  >
                    Encerrar conta (preservar dados)
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </SuperAdminShell>
  )
}
