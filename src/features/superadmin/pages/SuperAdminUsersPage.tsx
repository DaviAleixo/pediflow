import { useCallback, useEffect, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ShieldOff, Users } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingBlock,
  Modal,
  Input,
  useToast,
} from '@/components/ui'
import { SuperAdminShell } from '@/features/superadmin/components/SuperAdminShell'
import {
  fetchAllPlatformUsers,
  revokeTenantMembership,
  type SuperAdminUserItem,
} from '@/features/superadmin/services/superadminService'

export function SuperAdminUsersPage() {
  const { showToast } = useToast()
  const [users, setUsers] = useState<SuperAdminUserItem[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [revokeTarget, setRevokeTarget] = useState<SuperAdminUserItem | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const data = await fetchAllPlatformUsers()
      setUsers(data)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao listar usuários.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function confirmRevoke() {
    if (!revokeTarget?.membership_id) return
    setBusy(true)
    try {
      await revokeTenantMembership(revokeTarget.membership_id, reason)
      showToast({ title: 'Acesso revogado com sucesso', variant: 'success' })
      setRevokeTarget(null)
      setReason('')
      void load()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao revogar vínculo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <SuperAdminShell
      pageTitle="Usuários da Plataforma"
      pageSubtitle="Consulta global de contas autenticadas e vínculos com estabelecimentos."
    >
      {errorMsg && <Alert variant="error" className="mb-4">{errorMsg}</Alert>}

      {loading ? (
        <LoadingBlock message="Carregando usuários..." />
      ) : users.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="Nenhum usuário encontrado"
          description="Os usuários cadastrados aparecerão aqui."
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted text-xs font-semibold text-text-secondary">
                <tr>
                  <th className="px-4 py-3.5">Nome</th>
                  <th className="px-4 py-3.5">E-mail</th>
                  <th className="px-4 py-3.5">Estabelecimento</th>
                  <th className="px-4 py-3.5">Função</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Cadastro</th>
                  <th className="px-4 py-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {users.map((u, idx) => (
                  <tr key={`${u.user_id}-${u.membership_id ?? idx}`} className="hover:bg-surface-muted/40">
                    <td className="px-4 py-3.5 font-medium text-text-main">
                      {u.full_name ?? '—'}
                    </td>
                    <td className="px-4 py-3.5 text-text-secondary">{u.email}</td>
                    <td className="px-4 py-3.5 text-text-main">
                      {u.clinic_name ?? (
                        <Badge variant="warning">Sem vínculo</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-text-secondary">{u.role ?? '—'}</td>
                    <td className="px-4 py-3.5">
                      {u.membership_id ? (
                        <Badge variant={u.is_active ? 'confirmed' : 'cancelled'}>
                          {u.is_active ? 'Ativo' : 'Revogado'}
                        </Badge>
                      ) : (
                        <Badge variant="neutral">Pendente</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-text-secondary">
                      {format(new Date(u.user_created_at), 'dd/MM/yyyy', { locale: ptBR })}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {u.membership_id && u.is_active && (
                        <Button
                          variant="danger"
                          size="sm"
                          leftIcon={<ShieldOff className="h-3.5 w-3.5" />}
                          onClick={() => setRevokeTarget(u)}
                        >
                          Revogar
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        isOpen={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        title="Revogar acesso ao tenant"
        description={`${revokeTarget?.email} — ${revokeTarget?.clinic_name}`}
        footer={
          <>
            <Button variant="outline" onClick={() => setRevokeTarget(null)}>
              Cancelar
            </Button>
            <Button variant="danger" isLoading={busy} onClick={() => void confirmRevoke()}>
              Confirmar revogação
            </Button>
          </>
        }
      >
        <Input
          label="Motivo da revogação (auditado)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Modal>
    </SuperAdminShell>
  )
}
