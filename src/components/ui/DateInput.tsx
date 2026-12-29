import { forwardRef } from 'react'
import { Calendar } from 'lucide-react'
import { Input, type InputProps } from '@/components/ui/Input'

export type DateInputProps = Omit<InputProps, 'type'>

export const DateInput = forwardRef<HTMLInputElement, DateInputProps>(({ ...props }, ref) => {
  return (
    <Input
      ref={ref}
      type="date"
      leftIcon={<Calendar className="h-4 w-4" />}
      {...props}
    />
  )
})

DateInput.displayName = 'DateInput'
