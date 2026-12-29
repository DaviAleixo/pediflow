import { forwardRef, useId, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/utils/cn'

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string
  hint?: string
  error?: string
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, hint, error, id, required, rows = 4, ...props }, ref) => {
    const generatedId = useId()
    const textareaId = id ?? generatedId
    const hintId = hint ? `${textareaId}-hint` : undefined
    const errorId = error ? `${textareaId}-error` : undefined

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label htmlFor={textareaId} className="text-sm font-medium text-text-main">
            {label}
            {required && <span className="ml-1 text-primary-dark" aria-hidden="true">*</span>}
          </label>
        )}

        <textarea
          ref={ref}
          id={textareaId}
          rows={rows}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : hintId}
          className={cn(
            'w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm text-text-main placeholder:text-text-muted',
            'transition-colors duration-150 resize-y',
            'focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary',
            'disabled:cursor-not-allowed disabled:bg-bg-secondary disabled:text-text-muted',
            error ? 'border-error focus:border-error focus:ring-error/20' : 'border-border hover:border-border-strong',
            className,
          )}
          {...props}
        />

        {error ? (
          <p id={errorId} role="alert" className="text-xs text-error">
            {error}
          </p>
        ) : (
          hint && (
            <p id={hintId} className="text-xs text-text-secondary">
              {hint}
            </p>
          )
        )}
      </div>
    )
  },
)

Textarea.displayName = 'Textarea'
