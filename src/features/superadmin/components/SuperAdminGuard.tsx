import { useEffect, useState, type ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { Button, EmptyState, LoadingBlock } from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'
import { checkIsPlatformAdmin } from '@/features/superadmin/services/superadminService'

export function SuperAdminGuard({ children }: { children: ReactNode }) {
  const { session, loading: authLoading, signOut } = useAuth()
  const [checking, setChecking] = useState(true)
  const [isAdmin, setIsAdmin] = useState(false)

  useEffect(() => {
    let active = true

    async function verify() {
      if (!session) {
        if (active) {
          setIsAdmin(false)
          setChecking(false)
        }
        return
      }
      const allowed = await checkIsPlatformAdmin()
      if (active) {
        setIsAdmin(allowed)
        setChecking(false)
      }
    }

    if (!authLoading) {
      void verify()
    }

    return () => {
      active = false
    }
  }, [session, authLoading])

  if (authLoading || checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md">
          <LoadingBlock message="Validando autorização global..." />
        </div>
      </div>
    )
  }

  if (!session) {
    return <Navigate to="/admin/login" replace />
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md">
          <EmptyState
            icon={<ShieldAlert className="h-5 w-5" />}
            title="Acesso restrito"
            description="Esta área é exclusiva para administradores globais da plataforma PediFlow."
            action={
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => void signOut()}>
                  Sair
                </Button>
                <a href="/admin">
                  <Button>Ir para meu painel</Button>
                </a>
              </div>
            }
          />
        </div>
      </div>
    )
  }

  return <>{children}</>
}
