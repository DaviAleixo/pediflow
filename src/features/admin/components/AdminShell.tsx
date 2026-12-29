import { useEffect, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Calendar,
  CalendarClock,
  ClipboardList,
  Clock3,
  FileSpreadsheet,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { AdminLayout, type AdminNavItem } from '@/components/layout'
import { useAuth } from '@/features/auth/AuthContext'
import { applyClinicFavicon } from '@/utils/favicon'

interface AdminShellProps {
  pageTitle: string
  pageSubtitle?: string
  headerActions?: ReactNode
  children: ReactNode
}

export function AdminShell({
  pageTitle,
  pageSubtitle,
  headerActions,
  children,
}: AdminShellProps) {
  const { activeClinic, user, isPlatformAdmin, signOut } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    applyClinicFavicon(activeClinic?.logo_url)
    return () => {
      applyClinicFavicon(null)
    }
  }, [activeClinic?.logo_url])

  const navItems: AdminNavItem[] = [
    {
      id: 'overview',
      label: 'Visão geral',
      icon: <LayoutDashboard className="h-4 w-4" />,
      active: location.pathname === '/admin',
      onSelect: () => navigate('/admin'),
    },
    {
      id: 'calendar',
      label: 'Agenda',
      icon: <Calendar className="h-4 w-4" />,
      active: location.pathname === '/admin/agenda',
      onSelect: () => navigate('/admin/agenda'),
    },
    {
      id: 'appointments',
      label: 'Agendamentos',
      icon: <ClipboardList className="h-4 w-4" />,
      active: location.pathname === '/admin/agendamentos',
      onSelect: () => navigate('/admin/agendamentos'),
    },
    {
      id: 'waitlist',
      label: 'Fila de espera',
      icon: <Clock3 className="h-4 w-4" />,
      active: location.pathname === '/admin/fila-espera',
      onSelect: () => navigate('/admin/fila-espera'),
    },
    {
      id: 'patients',
      label: 'Pacientes',
      icon: <Users className="h-4 w-4" />,
      active: location.pathname === '/admin/pacientes',
      onSelect: () => navigate('/admin/pacientes'),
    },
    {
      id: 'reports',
      label: 'Relatórios',
      icon: <FileSpreadsheet className="h-4 w-4" />,
      active: location.pathname === '/admin/relatorios',
      onSelect: () => navigate('/admin/relatorios'),
    },
    {
      id: 'availability',
      label: 'Disponibilidade',
      icon: <CalendarClock className="h-4 w-4" />,
      active: location.pathname === '/admin/disponibilidade',
      onSelect: () => navigate('/admin/disponibilidade'),
    },
    {
      id: 'insurances',
      label: 'Convênios',
      icon: <ShieldCheck className="h-4 w-4" />,
      active: location.pathname === '/admin/convenios',
      onSelect: () => navigate('/admin/convenios'),
    },
    {
      id: 'settings',
      label: 'Configurações',
      icon: <Settings className="h-4 w-4" />,
      active: location.pathname === '/admin/configuracoes',
      onSelect: () => navigate('/admin/configuracoes'),
    },
    ...(isPlatformAdmin
      ? [
          {
            id: 'superadmin',
            label: 'SuperAdmin',
            icon: <ShieldCheck className="h-4 w-4" />,
            active: location.pathname.startsWith('/superadmin'),
            onSelect: () => navigate('/superadmin'),
          },
        ]
      : []),
  ]

  return (
    <AdminLayout
      clinicName={activeClinic?.display_name ?? 'PediFlow'}
      accountLabel={activeClinic?.specialty ?? 'Painel Administrativo'}
      userEmail={user?.email ?? undefined}
      logoUrl={activeClinic?.logo_url}
      primaryColor={activeClinic?.primary_color}
      secondaryColor={activeClinic?.secondary_color}
      onSignOut={() => void signOut()}
      pageTitle={pageTitle}
      pageSubtitle={pageSubtitle}
      headerActions={headerActions}
      navItems={navItems}
    >
      {children}
    </AdminLayout>
  )
}
