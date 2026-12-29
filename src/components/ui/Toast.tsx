import { useCallback, useState, type ReactNode } from 'react'
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react'
import { ToastContext, type ToastInput, type ToastVariant } from '@/hooks/useToast'
import { cn } from '@/utils/cn'

interface ToastItem extends ToastInput {
  id: string
  variant: ToastVariant
}

const toastStyles: Record<ToastVariant, { box: string; icon: ReactNode }> = {
  info: {
    box: 'border-info-border bg-surface text-text-main',
    icon: <Info className="h-4 w-4 text-info shrink-0" aria-hidden="true" />,
  },
  success: {
    box: 'border-success-border bg-surface text-text-main',
    icon: <CheckCircle2 className="h-4 w-4 text-success shrink-0" aria-hidden="true" />,
  },
  warning: {
    box: 'border-warning-border bg-surface text-text-main',
    icon: <AlertTriangle className="h-4 w-4 text-warning shrink-0" aria-hidden="true" />,
  },
  error: {
    box: 'border-error-border bg-surface text-text-main',
    icon: <AlertCircle className="h-4 w-4 text-error shrink-0" aria-hidden="true" />,
  },
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const showToast = useCallback(
    ({ title, description, variant = 'info', durationMs = 4000 }: ToastInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      setToasts((prev) => [...prev, { id, title, description, variant }])
      window.setTimeout(() => dismiss(id), durationMs)
    },
    [dismiss],
  )

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
      >
        {toasts.map((toast) => {
          const style = toastStyles[toast.variant]
          return (
            <div
              key={toast.id}
              className={cn(
                'pointer-events-auto flex items-start gap-3 rounded-xl border p-4 shadow-elevated',
                style.box,
              )}
            >
              <div className="mt-0.5">{style.icon}</div>
              <div className="flex-1 space-y-0.5 text-sm">
                <p className="font-semibold text-text-main">{toast.title}</p>
                {toast.description && <p className="text-text-secondary">{toast.description}</p>}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Fechar notificação"
                className="rounded-lg p-1 text-text-muted hover:bg-bg-secondary hover:text-text-main cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
