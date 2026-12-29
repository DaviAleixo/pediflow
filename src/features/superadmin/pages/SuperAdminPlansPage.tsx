import { useCallback, useEffect, useState } from 'react'
import { Layers, Plus } from 'lucide-react'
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
  Input,
  LoadingBlock,
  Modal,
  useToast,
} from '@/components/ui'
import { SuperAdminShell } from '@/features/superadmin/components/SuperAdminShell'
import {
  createPlan,
  fetchPlans,
  togglePlanStatus,
  type PlanRow,
} from '@/features/superadmin/services/superadminService'

export function SuperAdminPlansPage() {
  const { showToast } = useToast()
  const [plans, setPlans] = useState<PlanRow[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [maxUsers, setMaxUsers] = useState('')
  const [maxMonthlyAppts, setMaxMonthlyAppts] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const data = await fetchPlans()
      setPlans(data)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar planos.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function handleCreate() {
    setSaving(true)
    setErrorMsg(null)
    try {
      await createPlan({
        name,
        description,
        maxUsers: maxUsers ? Number(maxUsers) : null,
        maxMonthlyAppointments: maxMonthlyAppts ? Number(maxMonthlyAppts) : null,
      })
      showToast({ title: 'Plano estrutural criado', variant: 'success' })
      setModalOpen(false)
      setName('')
      setDescription('')
      setMaxUsers('')
      setMaxMonthlyAppts('')
      void load()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao criar plano.')
    } finally {
      setSaving(false)
    }
  }

  async function handleToggle(plan: PlanRow) {
    try {
      await togglePlanStatus(plan.id, plan.status === 'active' ? 'inactive' : 'active')
      showToast({ title: 'Status do plano atualizado', variant: 'info' })
      void load()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar plano.')
    }
  }

  return (
    <SuperAdminShell
      pageTitle="Planos e Limites (Estrutura Preparatória)"
      pageSubtitle="Catálogo estrutural de planos para associação a tenants (sem cobrança nesta fase)."
      headerActions={
        <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setModalOpen(true)}>
          Novo plano
        </Button>
      }
    >
      {errorMsg && <Alert variant="error" className="mb-4">{errorMsg}</Alert>}

      {loading ? (
        <LoadingBlock message="Carregando planos..." />
      ) : plans.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-5 w-5" />}
          title="Nenhum plano cadastrado"
          description="Crie planos estruturais para organizar limites futuros dos clientes."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {plans.map((plan) => (
            <Card key={plan.id}>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle>{plan.name}</CardTitle>
                  <Badge variant={plan.status === 'active' ? 'confirmed' : 'neutral'}>
                    {plan.status === 'active' ? 'Ativo' : 'Inativo'}
                  </Badge>
                </div>
                {plan.description && <CardDescription>{plan.description}</CardDescription>}
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p className="text-text-secondary">
                  Limite de usuários:{' '}
                  <strong className="text-text-main">{plan.max_users ?? 'Ilimitado'}</strong>
                </p>
                <p className="text-text-secondary">
                  Consultas/mês:{' '}
                  <strong className="text-text-main">
                    {plan.max_monthly_appointments ?? 'Ilimitado'}
                  </strong>
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  fullWidth
                  onClick={() => void handleToggle(plan)}
                >
                  {plan.status === 'active' ? 'Desativar' : 'Ativar'}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Novo plano estrutural"
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button isLoading={saving} onClick={() => void handleCreate()}>
              Criar plano
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input label="Nome do plano" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input
            label="Descrição"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <Input
            label="Máximo de usuários (opcional)"
            type="number"
            min={1}
            value={maxUsers}
            onChange={(e) => setMaxUsers(e.target.value)}
          />
          <Input
            label="Máximo de consultas/mês (opcional)"
            type="number"
            min={1}
            value={maxMonthlyAppts}
            onChange={(e) => setMaxMonthlyAppts(e.target.value)}
          />
        </div>
      </Modal>
    </SuperAdminShell>
  )
}
