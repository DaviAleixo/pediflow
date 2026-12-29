import type { ReactNode } from 'react'
import { ShieldCheck } from 'lucide-react'
import { cn } from '@/utils/cn'

export interface PublicLayoutProps {
  clinicName?: string
  professionalSubtitle?: string
  logoUrl?: string
  children: ReactNode
  className?: string
}

export function PublicLayout({
  clinicName = 'PediFlow',
  professionalSubtitle = 'Agendamento Pediátrico',
  logoUrl,
  children,
  className,
}: PublicLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-bg-main text-text-main">
      <header className="border-b border-border/80 bg-surface/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            {logoUrl && (
              <img
                src={logoUrl}
                alt={clinicName}
                className="h-10 w-10 shrink-0 rounded-xl border border-border object-cover"
              />
            )}
            <div>
              <p className="font-serif text-lg font-semibold leading-tight text-text-main">
                {clinicName}
              </p>
              <p className="text-xs text-text-secondary">{professionalSubtitle}</p>
            </div>
          </div>

          <span className="hidden items-center gap-1.5 rounded-full border border-border bg-bg-secondary/70 px-3 py-1 text-xs font-medium text-text-secondary sm:inline-flex">
            <ShieldCheck className="h-3.5 w-3.5 text-primary-dark" aria-hidden="true" />
            Ambiente seguro
          </span>
        </div>
      </header>

      <main className={cn('mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-10', className)}>
        {children}
      </main>

      <footer className="border-t border-border/70 bg-surface-muted/70">
        <div className="mx-auto flex max-w-3xl flex-col items-center justify-between gap-2 px-4 py-5 text-center text-xs text-text-secondary sm:flex-row sm:px-6 sm:text-left">
          <span>{clinicName} — Plataforma PediFlow</span>
          <span>Dados protegidos em conformidade com a LGPD.</span>
        </div>
      </footer>
    </div>
  )
}
