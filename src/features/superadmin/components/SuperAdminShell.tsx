import type { CSSProperties, ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Activity,
  ArrowLeftRight,
  Building2,
  Layers,
  LayoutDashboard,
  Settings,
  Users,
} from 'lucide-react'
import { AdminLayout, type AdminNavItem } from '@/components/layout'
import { useAuth } from '@/features/auth/AuthContext'

const superAdminThemeStyle = {
  '--color-primary': '#0F766E',
  '--color-primary-dark': '#115E59',
  '--color-primary-light': '#CCFBF1',
  '--color-secondary': '#94A3B8',
  '--color-bg-main': '#F8FAFC',
  '--color-bg-secondary': '#F1F5F9',
  '--color-surface': '#FFFFFF',
  '--color-surface-muted': '#F8FAFC',
  '--color-text-main': '#0F172A',
  '--color-text-secondary': '#475569',
  '--color-text-muted': '#64748B',
  '--color-border': '#E2E8F0',
  '--color-border-strong': '#CBD5E1',
} as CSSProperties

interface SuperAdminShellProps {
  pageTitle: string
  pageSubtitle?: string
  headerActions?: ReactNode
  children: ReactNode
}

export function SuperAdminShell({
  pageTitle,
  pageSubtitle,
  headerActions,
  children,
}: SuperAdminShellProps) {
  const { activeClinic, user, signOut } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  const navItems: AdminNavItem[] = [
    {
      id: 'dashboard',
      label: 'Visão Global',
      icon: <LayoutDashboard className="h-4 w-4" />,
      active: location.pathname === '/superadmin',
      onSelect: () => navigate('/superadmin'),
    },
    {
      id: 'tenants',
      label: 'Clientes (Tenants)',
      icon: <Building2 className="h-4 w-4" />,
      active: location.pathname === '/superadmin/clientes',
      onSelect: () => navigate('/superadmin/clientes'),
    },
    {
      id: 'users',
      label: 'Usuários',
      icon: <Users className="h-4 w-4" />,
      active: location.pathname === '/superadmin/usuarios',
      onSelect: () => navigate('/superadmin/usuarios'),
    },
    {
      id: 'plans',
      label: 'Planos e Limites',
      icon: <Layers className="h-4 w-4" />,
      active: location.pathname === '/superadmin/planos',
      onSelect: () => navigate('/superadmin/planos'),
    },
    {
      id: 'monitoring',
      label: 'Monitoramento e Auditoria',
      icon: <Activity className="h-4 w-4" />,
      active: location.pathname === '/superadmin/monitoramento',
      onSelect: () => navigate('/superadmin/monitoramento'),
    },
    {
      id: 'settings',
      label: 'Configurações Globais',
      icon: <Settings className="h-4 w-4" />,
      active: location.pathname === '/superadmin/configuracoes',
      onSelect: () => navigate('/superadmin/configuracoes'),
    },
    ...(activeClinic
      ? [
          {
            id: 'clinic-admin',
            label: 'Painel da Clínica',
            icon: <ArrowLeftRight className="h-4 w-4" />,
            active: false,
            onSelect: () => navigate('/admin'),
          },
        ]
      : []),
  ]

  return (
    <div style={superAdminThemeStyle}>
      <AdminLayout
        clinicName="PediFlow Global"
        accountLabel="SuperAdmin SaaS"
        userEmail={user?.email ?? undefined}
        onSignOut={() => void signOut()}
        pageTitle={pageTitle}
        pageSubtitle={pageSubtitle}
        headerActions={headerActions}
        navItems={navItems}
      >
        {children}
      </AdminLayout>
    </div>
  )
}
