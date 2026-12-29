import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  LoadingBlock,
} from '@/components/ui'
import { SuperAdminShell } from '@/features/superadmin/components/SuperAdminShell'
import {
  fetchSuperAdminMetrics,
  type SuperAdminDashboardMetrics,
} from '@/features/superadmin/services/superadminService'

export function SuperAdminDashboardPage() {
  const [metrics, setMetrics] = useState<SuperAdminDashboardMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const data = await fetchSuperAdminMetrics()
      setMetrics(data)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar métricas.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <SuperAdminShell
      pageTitle="Dashboard Global"
      pageSubtitle="Indicadores reais da plataforma PediFlow."
      headerActions={
        <Button
          variant="outline"
          size="sm"
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          onClick={() => void load()}
        >
          Atualizar
        </Button>
      }
    >
      {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

      {loading || !metrics ? (
        <LoadingBlock message="Carregando indicadores globais..." />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Card>
              <CardContent className="space-y-1">
                <p className="text-xs font-medium text-text-secondary">Total de clientes</p>
                <p className="font-serif text-2xl font-semibold text-text-main">
                  {metrics.total_clinics}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-1">
                <p className="text-xs font-medium text-text-secondary">Clientes ativos</p>
                <p className="font-serif text-2xl font-semibold text-success">
                  {metrics.active_clinics}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-1">
                <p className="text-xs font-medium text-text-secondary">Em implantação</p>
                <p className="font-serif text-2xl font-semibold text-info">
                  {metrics.onboarding_clinics}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-1">
                <p className="text-xs font-medium text-text-secondary">Suspensos</p>
                <p className="font-serif text-2xl font-semibold text-warning">
                  {metrics.suspended_clinics}
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="space-y-1">
                <p className="text-xs font-medium text-text-secondary">Usuários administrativos</p>
                <p className="font-serif text-2xl font-semibold text-text-main">
                  {metrics.total_admin_users}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-1">
                <p className="text-xs font-medium text-text-secondary">Agendamentos totais</p>
                <p className="font-serif text-2xl font-semibold text-text-main">
                  {metrics.total_appointments}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-1">
                <p className="text-xs font-medium text-text-secondary">Agendamentos no mês</p>
                <p className="font-serif text-2xl font-semibold text-primary-dark">
                  {metrics.month_appointments}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-1">
                <p className="text-xs font-medium text-text-secondary">Novos clientes (30d)</p>
                <p className="font-serif text-2xl font-semibold text-text-main">
                  {metrics.new_clinics_30d}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Distribuição por status</CardTitle>
              <CardDescription>
                Proporção atual de contas na plataforma (sem números artificiais).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {metrics.total_clinics === 0 ? (
                <p className="text-sm text-text-secondary">
                  Nenhum cliente cadastrado até o momento para exibir distribuição.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                  <div>
                    <p className="text-xs text-text-secondary">Ativos</p>
                    <p className="font-semibold text-text-main">{metrics.active_clinics}</p>
                  </div>
                  <div>
                    <p className="text-xs text-text-secondary">Em implantação</p>
                    <p className="font-semibold text-text-main">{metrics.onboarding_clinics}</p>
                  </div>
                  <div>
                    <p className="text-xs text-text-secondary">Suspensos</p>
                    <p className="font-semibold text-text-main">{metrics.suspended_clinics}</p>
                  </div>
                  <div>
                    <p className="text-xs text-text-secondary">Encerrados</p>
                    <p className="font-semibold text-text-main">{metrics.closed_clinics}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </SuperAdminShell>
  )
}
