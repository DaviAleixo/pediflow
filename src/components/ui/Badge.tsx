import type { HTMLAttributes } from 'react'
import { cn } from '@/utils/cn'

export type BadgeVariant =
  | 'neutral'
  | 'primary'
  | 'pending'
  | 'confirmed'
  | 'completed'
  | 'cancelled'
  | 'info'
  | 'warning'
  | 'error'

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant
  dot?: boolean
}

const variantClasses: Record<BadgeVariant, string> = {
  neutral: 'bg-bg-secondary text-text-secondary border-border',
  primary: 'bg-primary-light text-primary-dark border-primary/25',
  pending: 'bg-warning-bg text-warning border-warning-border',
  confirmed: 'bg-success-bg text-success border-success-border',
  completed: 'bg-info-bg text-info border-info-border',
  cancelled: 'bg-error-bg text-error border-error-border',
  info: 'bg-info-bg text-info border-info-border',
  warning: 'bg-warning-bg text-warning border-warning-border',
  error: 'bg-error-bg text-error border-error-border',
}

const dotClasses: Record<BadgeVariant, string> = {
  neutral: 'bg-text-muted',
  primary: 'bg-primary-dark',
  pending: 'bg-warning',
  confirmed: 'bg-success',
  completed: 'bg-info',
  cancelled: 'bg-error',
  info: 'bg-info',
  warning: 'bg-warning',
  error: 'bg-error',
}

export function Badge({ className, variant = 'neutral', dot = true, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        variantClasses[variant],
        className,
      )}
      {...props}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', dotClasses[variant])} aria-hidden="true" />}
      {children}
    </span>
  )
}
