import { forwardRef, type ChangeEvent } from 'react'
import { BadgeCheck } from 'lucide-react'
import { Input, type InputProps } from '@/components/ui/Input'
import { formatBrazilianCrm } from '@/utils/crm'

export type CrmInputProps = Omit<InputProps, 'type'>

export const CrmInput = forwardRef<HTMLInputElement, CrmInputProps>(
  ({ onChange, value, defaultValue, placeholder = 'CRM-SP 123456', ...props }, ref) => {
    function handleChange(event: ChangeEvent<HTMLInputElement>) {
      const formatted = formatBrazilianCrm(event.target.value)
      event.target.value = formatted
      onChange?.(event)
    }

    const formattedValue = typeof value === 'string' ? formatBrazilianCrm(value) : value
    const formattedDefaultValue =
      typeof defaultValue === 'string' ? formatBrazilianCrm(defaultValue) : defaultValue

    return (
      <Input
        ref={ref}
        type="text"
        placeholder={placeholder}
        leftIcon={<BadgeCheck className="h-4 w-4" />}
        value={formattedValue}
        defaultValue={formattedDefaultValue}
        onChange={handleChange}
        {...props}
      />
    )
  },
)

CrmInput.displayName = 'CrmInput'
