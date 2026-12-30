import { Navigate, Route, Routes } from 'react-router-dom'
import { AppointmentsPage } from '@/features/admin/pages/AppointmentsPage'
import { AvailabilityPage } from '@/features/admin/pages/AvailabilityPage'
import { CalendarPage } from '@/features/admin/pages/CalendarPage'
import { DashboardPage } from '@/features/admin/pages/DashboardPage'
import { InsurancesPage } from '@/features/admin/pages/InsurancesPage'
import { PatientsPage } from '@/features/admin/pages/PatientsPage'
import { ReportsPage } from '@/features/admin/pages/ReportsPage'
import { SettingsPage } from '@/features/admin/pages/SettingsPage'
import { WaitlistPage } from '@/features/admin/pages/WaitlistPage'
import { AdminGuard } from '@/features/auth/AdminGuard'
import { AdminLoginPage } from '@/features/auth/AdminLoginPage'
import { ClinicOnboardingPage } from '@/features/auth/ClinicOnboardingPage'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { PublicBookingPage } from '@/features/booking/PublicBookingPage'
import { ProtocolLookupPage } from '@/features/booking/ProtocolLookupPage'
import { SuperAdminGuard } from '@/features/superadmin/components/SuperAdminGuard'
import { SuperAdminDashboardPage } from '@/features/superadmin/pages/SuperAdminDashboardPage'
import { SuperAdminMonitoringPage } from '@/features/superadmin/pages/SuperAdminMonitoringPage'
import { SuperAdminPlansPage } from '@/features/superadmin/pages/SuperAdminPlansPage'
import { SuperAdminSettingsPage } from '@/features/superadmin/pages/SuperAdminSettingsPage'
import { SuperAdminTenantsPage } from '@/features/superadmin/pages/SuperAdminTenantsPage'
import { SuperAdminUsersPage } from '@/features/superadmin/pages/SuperAdminUsersPage'

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/admin/login" replace />} />

      <Route path="/admin/login" element={<AdminLoginPage />} />
      <Route path="/admin/redefinir-senha" element={<ResetPasswordPage />} />
      <Route
        path="/admin/onboarding"
        element={
          <AdminGuard requireClinic={false}>
            <ClinicOnboardingPage />
          </AdminGuard>
        }
      />
      <Route
        path="/admin"
        element={
          <AdminGuard>
            <DashboardPage />
          </AdminGuard>
        }
      />
      <Route
        path="/admin/agenda"
        element={
          <AdminGuard>
            <CalendarPage />
          </AdminGuard>
        }
      />
      <Route
        path="/admin/agendamentos"
        element={
          <AdminGuard>
            <AppointmentsPage />
          </AdminGuard>
        }
      />
      <Route
        path="/admin/fila-espera"
        element={
          <AdminGuard>
            <WaitlistPage />
          </AdminGuard>
        }
      />
      <Route
        path="/admin/pacientes"
        element={
          <AdminGuard>
            <PatientsPage />
          </AdminGuard>
        }
      />
      <Route
        path="/admin/relatorios"
        element={
          <AdminGuard>
            <ReportsPage />
          </AdminGuard>
        }
      />
      <Route
        path="/admin/disponibilidade"
        element={
          <AdminGuard>
            <AvailabilityPage />
          </AdminGuard>
        }
      />
      <Route
        path="/admin/convenios"
        element={
          <AdminGuard>
            <InsurancesPage />
          </AdminGuard>
        }
      />
      <Route
        path="/admin/configuracoes"
        element={
          <AdminGuard>
            <SettingsPage />
          </AdminGuard>
        }
      />

      <Route
        path="/superadmin"
        element={
          <SuperAdminGuard>
            <SuperAdminDashboardPage />
          </SuperAdminGuard>
        }
      />
      <Route
        path="/superadmin/clientes"
        element={
          <SuperAdminGuard>
            <SuperAdminTenantsPage />
          </SuperAdminGuard>
        }
      />
      <Route
        path="/superadmin/usuarios"
        element={
          <SuperAdminGuard>
            <SuperAdminUsersPage />
          </SuperAdminGuard>
        }
      />
      <Route
        path="/superadmin/planos"
        element={
          <SuperAdminGuard>
            <SuperAdminPlansPage />
          </SuperAdminGuard>
        }
      />
      <Route
        path="/superadmin/monitoramento"
        element={
          <SuperAdminGuard>
            <SuperAdminMonitoringPage />
          </SuperAdminGuard>
        }
      />
      <Route
        path="/superadmin/configuracoes"
        element={
          <SuperAdminGuard>
            <SuperAdminSettingsPage />
          </SuperAdminGuard>
        }
      />

      <Route path="/consultar" element={<ProtocolLookupPage />} />
      <Route path="/:slug/consultar" element={<ProtocolLookupPage />} />
      <Route path="/:slug" element={<PublicBookingPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
