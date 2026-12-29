import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { cn } from '@/utils/cn'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  hint?: string
  error?: string
  leftIcon?: ReactNode
  rightIcon?: ReactNode
  rightElement?: ReactNode
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    { className, label, hint, error, leftIcon, rightIcon, rightElement, id, required, ...props },
    ref,
  ) => {
    const generatedId = useId()
    const inputId = id ?? generatedId
    const hintId = hint ? `${inputId}-hint` : undefined
    const errorId = error ? `${inputId}-error` : undefined

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label htmlFor={inputId} className="text-sm font-medium text-text-main">
            {label}
            {required && <span className="ml-1 text-primary-dark" aria-hidden="true">*</span>}
          </label>
        )}

        <div className="relative flex items-center">
          {leftIcon && (
            <span className="pointer-events-none absolute left-3.5 text-text-muted" aria-hidden="true">
              {leftIcon}
            </span>
          )}

          <input
            ref={ref}
            id={inputId}
            required={required}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : hintId}
            className={cn(
              'h-11 w-full rounded-xl border bg-surface px-3.5 text-sm text-text-main placeholder:text-text-muted',
              'transition-colors duration-150',
              'focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary',
              'disabled:cursor-not-allowed disabled:bg-bg-secondary disabled:text-text-muted',
              error ? 'border-error focus:border-error focus:ring-error/20' : 'border-border hover:border-border-strong',
              Boolean(leftIcon) && 'pl-10',
              Boolean(rightIcon || rightElement) && 'pr-10',
              className,
            )}
            {...props}
          />

          {rightElement ? (
            <div className="absolute right-2.5 flex items-center">{rightElement}</div>
          ) : (
            rightIcon && (
              <span className="pointer-events-none absolute right-3.5 text-text-muted" aria-hidden="true">
                {rightIcon}
              </span>
            )
          )}
        </div>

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

Input.displayName = 'Input'
