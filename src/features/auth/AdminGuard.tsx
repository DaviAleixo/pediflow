import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { LoadingBlock } from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'

export function AdminGuard({
  children,
  requireClinic = true,
}: {
  children: ReactNode
  requireClinic?: boolean
}) {
  const { session, activeClinic, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg-main px-4">
        <div className="w-full max-w-md">
          <LoadingBlock message="Verificando sessão..." />
        </div>
      </div>
    )
  }

  if (!session) {
    return <Navigate to="/admin/login" state={{ from: location }} replace />
  }

  if (requireClinic && !activeClinic) {
    return <Navigate to="/admin/onboarding" replace />
  }

  return <>{children}</>
}
