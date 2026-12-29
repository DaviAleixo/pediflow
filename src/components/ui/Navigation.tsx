import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'

export interface TabItem {
  id: string
  label: string
  icon?: ReactNode
}

export interface TabsProps {
  items: TabItem[]
  activeId: string
  onChange: (id: string) => void
  fullWidth?: boolean
  className?: string
}

export function Tabs({ items, activeId, onChange, fullWidth = false, className }: TabsProps) {
  return (
    <div
      role="tablist"
      className={cn(
        'items-center gap-1 rounded-xl border border-border bg-bg-secondary/70 p-1',
        fullWidth ? 'grid w-full grid-flow-col auto-cols-fr' : 'inline-flex flex-wrap',
        className,
      )}
    >
      {items.map((item) => {
        const isActive = item.id === activeId
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(item.id)}
            className={cn(
              'inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-all duration-150 cursor-pointer',
              fullWidth && 'w-full',
              isActive
                ? 'bg-surface text-text-main shadow-soft'
                : 'text-text-secondary hover:text-text-main',
            )}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        )
      })}
    </div>
  )
}
