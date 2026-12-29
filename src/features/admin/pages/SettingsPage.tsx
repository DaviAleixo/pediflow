import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ExternalLink, Image as ImageIcon, MapPin, Plus, Save, Trash2, Upload } from 'lucide-react'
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
  Textarea,
  useToast,
} from '@/components/ui'
import { MEDICAL_SPECIALTIES } from '@/constants/specialties'
import { AddressSection } from '@/features/admin/components/AddressSection'
import { AdminShell } from '@/features/admin/components/AdminShell'
import { updateClinicSettings } from '@/features/admin/services/adminService'
import { uploadClinicLogoFile } from '@/features/admin/services/logoUploadService'
import { useAuth } from '@/features/auth/AuthContext'
import { formatBrazilianCrm } from '@/utils/crm'
import { formatBrazilianPhone } from '@/utils/phone'

const settingsSchema = z.object({
  display_name: z.string().trim().min(3, 'Nome obrigatório.'),
  specialty: z.string().trim().min(2, 'Especialidade obrigatória.'),
  crm: z.string().trim().optional(),
  phone_whatsapp: z.string().trim().optional(),
  address: z.string().trim().optional(),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug inválido.'),
  logo_url: z.string().trim().optional(),
  primary_color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Cor HEX inválida.'),
  secondary_color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Cor HEX inválida.'),
  welcome_message: z.string().trim().optional(),
  insurance_info: z.string().trim().optional(),
})

type SettingsValues = z.infer<typeof settingsSchema>

export function SettingsPage() {
  const { activeClinic, refreshMemberships } = useAuth()
  const { showToast } = useToast()
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [slugAvailable, setSlugAvailable] = useState<boolean | null>(null)
  const [additionalAddresses, setAdditionalAddresses] = useState<string[]>([])
  const [addingExtraAddress, setAddingExtraAddress] = useState(false)
  const [draftExtraAddress, setDraftExtraAddress] = useState('')
  const [attendanceRules, setAttendanceRules] = useState<string[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)

  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<SettingsValues>({
    resolver: zodResolver(settingsSchema),
  })

  const currentLogoUrl = watch('logo_url')
  const currentSlug = watch('slug') ?? ''
  const currentAddress = watch('address') ?? ''

  useEffect(() => {
    if (!activeClinic) return
    reset({
      display_name: activeClinic.display_name,
      specialty: activeClinic.specialty,
      crm: activeClinic.crm ? formatBrazilianCrm(activeClinic.crm) : '',
      phone_whatsapp: activeClinic.phone_whatsapp
        ? formatBrazilianPhone(activeClinic.phone_whatsapp)
        : '',
      address: activeClinic.address ?? '',
      slug: activeClinic.slug,
      logo_url: activeClinic.logo_url ?? '',
      primary_color: activeClinic.primary_color,
      secondary_color: activeClinic.secondary_color,
      welcome_message: activeClinic.welcome_message ?? '',
      insurance_info: activeClinic.insurance_info ?? '',
    })
    const extras = Array.isArray(activeClinic.additional_addresses)
      ? activeClinic.additional_addresses.filter((item): item is string => typeof item === 'string')
      : []
    setAdditionalAddresses(extras)
    const rulesList = (activeClinic.insurance_info ?? '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
    setAttendanceRules(rulesList.length > 0 ? rulesList : [''])
  }, [activeClinic, reset])

  if (!activeClinic) return null

  async function handleLogoFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target
    const file = input.files?.[0]
    if (!file || !activeClinic) {
      input.value = ''
      return
    }

    setUploadingLogo(true)
    setErrorMsg(null)
    try {
      const url = await uploadClinicLogoFile(activeClinic.id, file)
      setValue('logo_url', url, { shouldDirty: true })
      showToast({
        title: 'Logotipo carregado',
        description: 'Clique em "Salvar configurações" para aplicar.',
        variant: 'success',
      })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível enviar o logotipo.')
    } finally {
      input.value = ''
      setUploadingLogo(false)
    }
  }

  async function onSubmit(values: SettingsValues) {
    if (!activeClinic) return
    if (slugAvailable === false) {
      setErrorMsg('Este slug já está em uso por outra clínica. Escolha outro.')
      return
    }
    setErrorMsg(null)
    try {
      const normalizedRules = attendanceRules
        .map((r) => r.trim())
        .filter(Boolean)
        .join('\n')

      await updateClinicSettings(activeClinic.id, {
        display_name: values.display_name,
        specialty: values.specialty,
        crm: values.crm || null,
        phone_whatsapp: values.phone_whatsapp?.replace(/\D/g, '') || null,
        address: values.address || null,
        additional_addresses: additionalAddresses,
        slug: values.slug,
        logo_url: values.logo_url || null,
        primary_color: values.primary_color,
        secondary_color: values.secondary_color,
        welcome_message: values.welcome_message || null,
        insurance_info: normalizedRules || null,
      })
      await refreshMemberships()
      showToast({ title: 'Configurações salvas com sucesso', variant: 'success' })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar configurações.')
    }
  }

  return (
    <AdminShell
      pageTitle="Configurações"
      pageSubtitle="Dados do estabelecimento, identidade visual e mensagens da página pública."
      headerActions={
        <a href={`/${activeClinic.slug}`} target="_blank" rel="noopener noreferrer">
          <Button variant="outline" size="sm" rightIcon={<ExternalLink className="h-3.5 w-3.5" />}>
            Abrir /{activeClinic.slug}
          </Button>
        </a>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
        {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle>Dados básicos</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Nome do profissional ou clínica"
              required
              error={errors.display_name?.message}
              {...register('display_name')}
            />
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
              label="Registro (CRM)"
              hint="Digite a sigla do estado e o número (ex.: MG123456)."
              error={errors.crm?.message}
              {...register('crm')}
            />
            <PhoneInput
              label="WhatsApp de contato"
              error={errors.phone_whatsapp?.message}
              {...register('phone_whatsapp')}
            />
            <Controller
              control={control}
              name="slug"
              render={({ field }) => (
                <SlugInput
                  label="Slug público"
                  required
                  value={currentSlug}
                  excludeClinicId={activeClinic.id}
                  onChange={(e) => field.onChange(e.target.value)}
                  onAvailabilityChange={setSlugAvailable}
                  error={errors.slug?.message}
                />
              )}
            />
            <div className="sm:col-span-2 space-y-4">
              <AddressSection
                title="Endereço principal do consultório (CEP)"
                currentAddress={currentAddress}
                onAddressChange={(formatted) =>
                  setValue('address', formatted, { shouldDirty: true })
                }
              />

              <div className="space-y-3 rounded-xl border border-border bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-text-main">
                      Locais de atendimento adicionais
                    </p>
                    <p className="text-xs text-text-secondary">
                      Opcional: adicione outros endereços/CEPs se você atender em mais de um local.
                    </p>
                  </div>
                  {!addingExtraAddress && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      leftIcon={<Plus className="h-3.5 w-3.5" />}
                      onClick={() => {
                        setDraftExtraAddress('')
                        setAddingExtraAddress(true)
                      }}
                    >
                      Adicionar outro CEP
                    </Button>
                  )}
                </div>

                {additionalAddresses.length > 0 && (
                  <div className="divide-y divide-border/70 rounded-xl border border-border">
                    {additionalAddresses.map((addr, index) => (
                      <div
                        key={`${addr}-${index}`}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                      >
                        <span className="flex items-center gap-2 text-text-main">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-primary-dark" />
                          {addr}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label="Remover endereço adicional"
                          onClick={() =>
                            setAdditionalAddresses((prev) => prev.filter((_, i) => i !== index))
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5 text-error" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                {addingExtraAddress && (
                  <div className="space-y-3">
                    <AddressSection
                      title="Novo local adicional (CEP)"
                      currentAddress={draftExtraAddress}
                      onAddressChange={setDraftExtraAddress}
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setAddingExtraAddress(false)
                          setDraftExtraAddress('')
                        }}
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={!draftExtraAddress.trim()}
                        onClick={() => {
                          if (!draftExtraAddress.trim()) return
                          setAdditionalAddresses((prev) => [...prev, draftExtraAddress.trim()])
                          setAddingExtraAddress(false)
                          setDraftExtraAddress('')
                        }}
                      >
                        Confirmar local adicional
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Identidade visual do estabelecimento</CardTitle>
            <CardDescription>Personalização aplicada apenas à sua clínica.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-4 rounded-xl border border-border bg-surface-muted/40 p-4 sm:flex-row sm:items-center">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface">
                {currentLogoUrl ? (
                  <img
                    src={currentLogoUrl}
                    alt="Prévia do logotipo"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <ImageIcon className="h-6 w-6 text-text-muted" aria-hidden="true" />
                )}
              </div>

              <div className="flex-1 space-y-2">
                <div>
                  <p className="text-sm font-medium text-text-main">Logotipo da clínica</p>
                  <p className="text-xs text-text-secondary">
                    Envie uma imagem PNG, JPG, WebP ou SVG (máximo 2 MB).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg"
                    className="sr-only"
                    onChange={(e) => void handleLogoFileChange(e)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    isLoading={uploadingLogo}
                    leftIcon={<Upload className="h-3.5 w-3.5" />}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {currentLogoUrl ? 'Alterar arquivo' : 'Enviar arquivo (PNG, JPG, SVG)'}
                  </Button>
                  {currentLogoUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      leftIcon={<Trash2 className="h-3.5 w-3.5 text-error" />}
                      onClick={() => setValue('logo_url', '', { shouldDirty: true })}
                    >
                      Remover
                    </Button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Cor principal (HEX)"
                type="color"
                error={errors.primary_color?.message}
                {...register('primary_color')}
              />
              <Input
                label="Cor secundária (HEX)"
                type="color"
                error={errors.secondary_color?.message}
                {...register('secondary_color')}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Apresentação e convênios (página pública)</CardTitle>
            <CardDescription>
              As mensagens padrão de agenda fechada e confirmação são gerenciadas automaticamente
              pelo sistema.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-text-main">
                    Convênios e regras de atendimento
                  </p>
                  <p className="text-xs text-text-secondary">
                    Cada regra aparece em uma linha destacada na página pública.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => setAttendanceRules((prev) => [...prev, ''])}
                >
                  Adicionar regra
                </Button>
              </div>

              <div className="space-y-2">
                {attendanceRules.map((ruleText, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <div className="flex-1">
                      <Input
                        placeholder="Ex.: Agendamento Unimed somente às Quintas."
                        value={ruleText}
                        onChange={(e) =>
                          setAttendanceRules((prev) =>
                            prev.map((item, i) => (i === idx ? e.target.value : item)),
                          )
                        }
                      />
                    </div>
                    {attendanceRules.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label="Remover regra"
                        onClick={() =>
                          setAttendanceRules((prev) => prev.filter((_, i) => i !== idx))
                        }
                      >
                        <Trash2 className="h-4 w-4 text-error" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <Textarea
              label="Mensagem de apresentação"
              placeholder="Ex.: Olá! Selecione abaixo a data e o horário de sua preferência."
              rows={2}
              error={errors.welcome_message?.message}
              {...register('welcome_message')}
            />
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" size="lg" isLoading={isSubmitting} leftIcon={<Save className="h-4 w-4" />}>
            Salvar configurações
          </Button>
        </div>
      </form>
    </AdminShell>
  )
}
