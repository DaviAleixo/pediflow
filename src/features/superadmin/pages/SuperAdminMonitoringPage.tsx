import { useCallback, useEffect, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { RefreshCw } from 'lucide-react'
import {
  Alert,
  Badge,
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
  fetchPlatformHealthAndAudit,
  type PlatformAuditRow,
  type PlatformHealthCheck,
} from '@/features/superadmin/services/superadminService'

export function SuperAdminMonitoringPage() {
  const [health, setHealth] = useState<PlatformHealthCheck | null>(null)
  const [audits, setAudits] = useState<PlatformAuditRow[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const data = await fetchPlatformHealthAndAudit()
      setHealth(data.health)
      setAudits(data.audits)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar monitoramento.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <SuperAdminShell
      pageTitle="Monitoramento e Auditoria Global"
      pageSubtitle="Verificação real do PostgreSQL e registro imutável de ações administrativas."
      headerActions={
        <Button
          variant="outline"
          size="sm"
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          onClick={() => void load()}
        >
          Verificar agora
        </Button>
      }
    >
      {errorMsg && <Alert variant="error" className="mb-4">{errorMsg}</Alert>}

      {loading || !health ? (
        <LoadingBlock message="Executando verificação operacional..." />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card>
              <CardContent className="space-y-1">
                <p className="text-xs font-medium text-text-secondary">Banco de Dados (PostgreSQL)</p>
                <Badge variant={health.db_ok ? 'confirmed' : 'error'}>
                  {health.db_ok ? 'Operacional' : 'Indisponível'}
                </Badge>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-1">
                <p className="text-xs font-medium text-text-secondary">Eventos SuperAdmin (24h)</p>
                <p className="font-serif text-2xl font-semibold text-text-main">
                  {health.recent_audit_events_24h}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-1">
                <p className="text-xs font-medium text-text-secondary">Telemetria externa / APM</p>
                <Badge variant="neutral">Não integrada</Badge>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Auditoria Administrativa Global</CardTitle>
              <CardDescription>Últimos 50 eventos registrados pelo SuperAdmin.</CardDescription>
            </CardHeader>
            <CardContent>
              {audits.length === 0 ? (
                <p className="text-sm text-text-secondary">Nenhum evento registrado ainda.</p>
              ) : (
                <div className="divide-y divide-border/70">
                  {audits.map((log) => (
                    <div
                      key={log.id}
                      className="flex flex-col justify-between gap-1 py-3 text-sm sm:flex-row sm:items-center"
                    >
                      <div>
                        <p className="font-medium text-text-main">{log.action}</p>
                        {log.reason && (
                          <p className="text-xs text-text-secondary">Motivo: {log.reason}</p>
                        )}
                      </div>
                      <span className="text-xs text-text-secondary">
                        {format(new Date(log.created_at), 'dd/MM/yyyy HH:mm:ss', { locale: ptBR })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </SuperAdminShell>
  )
}
