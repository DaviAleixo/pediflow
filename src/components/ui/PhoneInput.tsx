import { forwardRef, type ChangeEvent } from 'react'
import { Phone } from 'lucide-react'
import { Input, type InputProps } from '@/components/ui/Input'
import { formatBrazilianPhone } from '@/utils/phone'

export type PhoneInputProps = Omit<InputProps, 'type' | 'inputMode'>

export const PhoneInput = forwardRef<HTMLInputElement, PhoneInputProps>(
  ({ onChange, value, defaultValue, placeholder = '(11) 99999-9999', ...props }, ref) => {
    function handleChange(event: ChangeEvent<HTMLInputElement>) {
      const formatted = formatBrazilianPhone(event.target.value)
      event.target.value = formatted
      onChange?.(event)
    }

    const formattedValue =
      typeof value === 'string' ? formatBrazilianPhone(value) : value
    const formattedDefaultValue =
      typeof defaultValue === 'string' ? formatBrazilianPhone(defaultValue) : defaultValue

    return (
      <Input
        ref={ref}
        type="tel"
        inputMode="numeric"
        autoComplete="tel"
        placeholder={placeholder}
        leftIcon={<Phone className="h-4 w-4" />}
        value={formattedValue}
        defaultValue={formattedDefaultValue}
        onChange={handleChange}
        {...props}
      />
    )
  },
)

PhoneInput.displayName = 'PhoneInput'
