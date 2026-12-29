import type { BadgeVariant } from '@/components/ui'
import type { AppointmentStatus } from '@/features/admin/services/adminService'

export const appointmentStatusLabel: Record<AppointmentStatus, string> = {
  pending: 'Pendente de confirmação',
  confirmed: 'Confirmado',
  rescheduled: 'Reagendado',
  cancelled: 'Cancelado',
  completed: 'Realizado',
  no_show: 'Não compareceu',
}

export const appointmentStatusBadgeVariant: Record<AppointmentStatus, BadgeVariant> = {
  pending: 'pending',
  confirmed: 'confirmed',
  rescheduled: 'primary',
  cancelled: 'cancelled',
  completed: 'completed',
  no_show: 'warning',
}

export function canTransitionTo(current: AppointmentStatus, next: AppointmentStatus): boolean {
  if (current === 'pending') {
    return next === 'confirmed' || next === 'rescheduled' || next === 'cancelled'
  }
  if (current === 'confirmed' || current === 'rescheduled') {
    return (
      next === 'rescheduled' ||
      next === 'cancelled' ||
      next === 'completed' ||
      next === 'no_show' ||
      (current === 'rescheduled' && next === 'confirmed')
    )
  }
  return false
}
