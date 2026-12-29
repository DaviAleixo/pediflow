import { useState, type ReactNode } from 'react'
import { LogOut, Menu, X } from 'lucide-react'
import { cn } from '@/utils/cn'
import { buildTenantThemeStyle } from '@/utils/theme'

export interface AdminNavItem {
  id: string
  label: string
  icon: ReactNode
  active?: boolean
  onSelect: () => void
}

export interface AdminLayoutProps {
  clinicName?: string
  accountLabel?: string
  userEmail?: string
  logoUrl?: string | null
  primaryColor?: string
  secondaryColor?: string
  onSignOut?: () => void
  pageTitle: string
  pageSubtitle?: string
  headerActions?: ReactNode
  navItems: AdminNavItem[]
  children: ReactNode
}

export function AdminLayout({
  clinicName = 'PediFlow',
  accountLabel = 'Painel da Clínica',
  userEmail,
  logoUrl,
  primaryColor,
  secondaryColor,
  onSignOut,
  pageTitle,
  pageSubtitle,
  headerActions,
  navItems,
  children,
}: AdminLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const themeStyle = buildTenantThemeStyle(primaryColor, secondaryColor)

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-6">
        <div className="flex items-center gap-3 border-b border-border/70 px-4 py-5">
          {logoUrl && (
            <img
              src={logoUrl}
              alt={clinicName}
              className="h-9 w-9 shrink-0 rounded-xl border border-border object-cover"
            />
          )}
          <div className="min-w-0">
            <p className="truncate font-serif text-base font-semibold text-text-main">{clinicName}</p>
            <p className="truncate text-xs text-text-secondary">{accountLabel}</p>
          </div>
        </div>

        <nav aria-label="Navegação administrativa" className="space-y-1 px-3">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                item.onSelect()
                setMobileMenuOpen(false)
              }}
              className={cn(
                'flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer',
                item.active
                  ? 'bg-primary-light/80 text-primary-dark'
                  : 'text-text-secondary hover:bg-bg-secondary hover:text-text-main',
              )}
            >
              <span className="shrink-0">{item.icon}</span>
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </nav>
      </div>

      <div className="space-y-2 border-t border-border/70 px-4 py-4">
        <p className="truncate text-xs font-medium text-text-main">{clinicName}</p>
        {userEmail && <p className="truncate text-xs text-text-secondary">{userEmail}</p>}
        {onSignOut ? (
          <button
            type="button"
            onClick={onSignOut}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-bg-secondary hover:text-error cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sair da conta</span>
          </button>
        ) : (
          <p className="text-xs text-text-muted">PediFlow SaaS</p>
        )}
      </div>
    </div>
  )

  return (
    <div style={themeStyle} className="flex min-h-screen bg-bg-main text-text-main">
      {/* Sidebar Desktop */}
      <aside className="hidden w-64 shrink-0 border-r border-border bg-surface lg:sticky lg:top-0 lg:block lg:h-screen lg:overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Drawer Mobile */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-text-main/30 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 border-r border-border bg-surface shadow-elevated">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Fechar menu"
              className="absolute right-3 top-4 rounded-lg p-1.5 text-text-secondary hover:bg-bg-secondary cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Área Principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b border-border bg-surface px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Abrir menu"
                className="rounded-xl border border-border p-2 text-text-secondary hover:bg-bg-secondary lg:hidden cursor-pointer"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="font-serif text-xl font-semibold text-text-main sm:text-2xl">
                  {pageTitle}
                </h1>
                {pageSubtitle && <p className="text-sm text-text-secondary">{pageSubtitle}</p>}
              </div>
            </div>

            {headerActions && <div className="flex items-center gap-2.5">{headerActions}</div>}
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  )
}
