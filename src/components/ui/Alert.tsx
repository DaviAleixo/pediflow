import type { ReactNode } from 'react'
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react'
import { cn } from '@/utils/cn'

export type AlertVariant = 'info' | 'success' | 'warning' | 'error'

export interface AlertProps {
  variant?: AlertVariant
  title?: string
  children: ReactNode
  onClose?: () => void
  className?: string
}

const variantStyles: Record<AlertVariant, { container: string; icon: ReactNode }> = {
  info: {
    container: 'bg-info-bg border-info-border text-info',
    icon: <Info className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  success: {
    container: 'bg-success-bg border-success-border text-success',
    icon: <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  warning: {
    container: 'bg-warning-bg border-warning-border text-warning',
    icon: <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  error: {
    container: 'bg-error-bg border-error-border text-error',
    icon: <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
}

export function Alert({ variant = 'info', title, children, onClose, className }: AlertProps) {
  const styles = variantStyles[variant]

  return (
    <div
      role="alert"
      className={cn(
        'flex items-start gap-3 rounded-xl border px-4 py-3 text-sm',
        styles.container,
        className,
      )}
    >
      <div className="mt-0.5">{styles.icon}</div>
      <div className="flex-1 space-y-0.5">
        {title && <p className="font-semibold">{title}</p>}
        <div className="text-text-main/90 leading-relaxed">{children}</div>
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar alerta"
          className="rounded-lg p-1 opacity-70 transition-opacity hover:opacity-100 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  )
}
