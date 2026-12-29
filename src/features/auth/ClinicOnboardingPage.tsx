import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CrmInput,
  Input,
  PhoneInput,
  SearchableSelect,
  SlugInput,
  useToast,
} from '@/components/ui'
import { MEDICAL_SPECIALTIES } from '@/constants/specialties'
import { useAuth } from '@/features/auth/AuthContext'
import { supabase } from '@/services/supabase/client'

const onboardingSchema = z.object({
  displayName: z.string().trim().min(3, 'Informe o nome do profissional ou clínica.'),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use apenas letras minúsculas, números e hífens.'),
  specialty: z.string().trim().min(2, 'Informe a especialidade.'),
  crm: z.string().trim().optional(),
  phoneWhatsapp: z.string().trim().optional(),
  insuranceInfo: z.string().trim().optional(),
})

type OnboardingValues = z.infer<typeof onboardingSchema>

function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function ClinicOnboardingPage() {
  const { activeClinic, refreshMemberships, signOut } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [slugAvailable, setSlugAvailable] = useState<boolean | null>(null)

  const {
    control,
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<OnboardingValues>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      specialty: 'Pediatria',
      slug: '',
    },
  })

  const currentSlug = watch('slug') ?? ''

  if (activeClinic) {
    return <Navigate to="/admin" replace />
  }

  async function onSubmit(values: OnboardingValues) {
    if (slugAvailable === false) {
      setErrorMsg('Escolha um slug público que ainda não esteja em uso.')
      return
    }
    setErrorMsg(null)
    try {
      const { error } = await supabase.rpc('create_clinic_onboarding', {
        p_display_name: values.displayName,
        p_slug: values.slug,
        p_specialty: values.specialty,
        p_crm: values.crm || undefined,
        p_phone_whatsapp: values.phoneWhatsapp || undefined,
        p_insurance_info: values.insuranceInfo || undefined,
      })

      if (error) {
        throw new Error(error.message)
      }

      await refreshMemberships()
      showToast({
        title: 'Clínica configurada',
        description: 'Seu painel administrativo está pronto.',
        variant: 'success',
      })
      navigate('/admin', { replace: true })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao criar clínica.')
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg-main px-4 py-12">
      <div className="w-full max-w-lg space-y-4">
        <Card elevated>
          <CardHeader>
            <CardTitle>Configure seu espaço no PediFlow</CardTitle>
            <CardDescription>
              Essas informações definem sua página pública de agendamento e seu painel.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

              <Input
                label="Nome do profissional ou clínica"
                placeholder="Ex.: Dra. Caroline Ribeiro"
                required
                error={errors.displayName?.message}
                {...register('displayName', {
                  onChange: (e) => {
                    setValue('slug', slugify(e.target.value), { shouldValidate: false })
                  },
                })}
              />

              <Controller
                control={control}
                name="slug"
                render={({ field }) => (
                  <SlugInput
                    label="Link público (slug)"
                    placeholder="ex.: caroline-ribeiro"
                    required
                    value={currentSlug}
                    onChange={(e) => field.onChange(e.target.value)}
                    onAvailabilityChange={setSlugAvailable}
                    error={errors.slug?.message}
                  />
                )}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Controller
                  control={control}
                  name="specialty"
                  render={({ field }) => (
                    <SearchableSelect
                      label="Especialidade"
                      placeholder="Selecione a especialidade"
                      searchPlaceholder="Pesquisar especialidade..."
                      options={MEDICAL_SPECIALTIES}
                      value={field.value}
                      onChange={field.onChange}
                      required
                      error={errors.specialty?.message}
                    />
                  )}
                />
                <CrmInput
                  label="Registro profissional (CRM)"
                  hint="Digite a sigla do estado e o número (ex.: SP123456)."
                  error={errors.crm?.message}
                  {...register('crm')}
                />
              </div>

              <PhoneInput
                label="WhatsApp de contato da clínica"
                error={errors.phoneWhatsapp?.message}
                {...register('phoneWhatsapp')}
              />

              <Input
                label="Informações sobre convênios"
                placeholder="Ex.: Atendimento exclusivo para beneficiários Unimed"
                error={errors.insuranceInfo?.message}
                {...register('insuranceInfo')}
              />

              <div className="flex items-center justify-between gap-3 pt-2">
                <Button variant="ghost" type="button" onClick={() => void signOut()}>
                  Sair
                </Button>
                <Button type="submit" isLoading={isSubmitting}>
                  Concluir configuração
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
