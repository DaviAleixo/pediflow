import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Search,
  ShieldCheck,
} from 'lucide-react'
import { PublicLayout } from '@/components/layout'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DateInput,
  EmptyState,
  Input,
  LoadingBlock,
  PhoneInput,
  SearchableSelect,
  Textarea,
  useToast,
} from '@/components/ui'
import { ALL_WEEKDAYS, DEFAULT_INSURANCES, WEEKDAY_OPTIONS } from '@/constants/insurances'
import { LGPD_TERMS_VERSION } from '@/constants/lgpd'
import { LgpdPolicyModal } from '@/features/booking/components/LgpdPolicyModal'
import {
  publicBookingSchema,
  type PublicBookingFormValues,
} from '@/features/booking/schemas/bookingSchema'
import {
  fetchAvailableDates,
  fetchAvailableSlots,
  fetchPublicClinicInsurances,
  fetchPublicClinicProfile,
  submitPublicBookingRequest,
  submitPublicWaitlistEntry,
  type AvailableSlot,
  type PublicAppointmentConfirmation,
  type PublicClinicInsurance,
  type PublicClinicProfile,
} from '@/features/booking/services/bookingService'
import { buildBookingIdempotencyKey } from '@/features/booking/utils/idempotency'
import { cn } from '@/utils/cn'
import { formatCpf } from '@/utils/cpf'
import { buildTenantThemeStyle } from '@/utils/theme'
import { applyClinicFavicon } from '@/utils/favicon'
import { supabase } from '@/services/supabase/client'

function formatTimeInTimezone(isoString: string, timezone: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(isoString))
}

function getHourInTimezone(isoString: string, timezone: string): number {
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour: '2-digit',
    hour12: false,
  }).format(new Date(isoString))
  return Number(hourStr)
}

function formatSelectedDateHeading(dateStr: string): string {
  return format(parseISO(dateStr), "EEEE, dd 'de' MMMM", { locale: ptBR })
}

export function PublicBookingPage() {
  const { slug = '' } = useParams<{ slug: string }>()
  const navigate = useNavigate()
  const { showToast } = useToast()

  const [clinic, setClinic] = useState<PublicClinicProfile | null>(null)
  const [clinicInsurances, setClinicInsurances] = useState<PublicClinicInsurance[]>([])
  const [clinicLoading, setClinicLoading] = useState(true)
  const [clinicError, setClinicError] = useState<string | null>(null)

  const [availableDates, setAvailableDates] = useState<string[]>([])
  const [datesLoading, setDatesLoading] = useState(false)
  const [selectedDate, setSelectedDate] = useState<string>('')
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => startOfMonth(new Date()))

  const [slots, setSlots] = useState<AvailableSlot[]>([])
  const [slotsLoading, setSlotsLoading] = useState(false)

  const [submitError, setSubmitError] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState<PublicAppointmentConfirmation | null>(null)
  const [lgpdModalOpen, setLgpdModalOpen] = useState(false)
  const [waitlistBusy, setWaitlistBusy] = useState(false)
  const [waitlistError, setWaitlistError] = useState<string | null>(null)
  const [waitlistSuccess, setWaitlistSuccess] = useState(false)
  const submitInFlightRef = useRef(false)
  const selectedDateRef = useRef('')
  const selectedSlotRef = useRef('')
  const selectedInsuranceRef = useRef('')
  const confirmationRef = useRef<PublicAppointmentConfirmation | null>(null)

  const todayIso = useMemo(() => format(new Date(), 'yyyy-MM-dd'), [])

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PublicBookingFormValues>({
    resolver: zodResolver(publicBookingSchema),
    defaultValues: {
      patientName: '',
      patientCpf: '',
      patientBirthDate: '',
      guardianPhone: '',
      slotStart: '',
      insuranceName: '',
      reason: '',
      lgpdConsent: false,
    },
  })

  const selectedSlot = watch('slotStart')
  const selectedInsurance = watch('insuranceName') ?? ''

  useEffect(() => {
    selectedDateRef.current = selectedDate
  }, [selectedDate])

  useEffect(() => {
    selectedSlotRef.current = selectedSlot
  }, [selectedSlot])

  useEffect(() => {
    selectedInsuranceRef.current = selectedInsurance
  }, [selectedInsurance])

  useEffect(() => {
    confirmationRef.current = confirmation
  }, [confirmation])

  useEffect(() => {
    applyClinicFavicon(clinic?.logo_url)
    return () => {
      applyClinicFavicon(null)
    }
  }, [clinic?.logo_url])

  // 1. Carregar perfil público e convênios do tenant pelo slug
  useEffect(() => {
    let active = true

    async function loadClinic() {
      setClinicLoading(true)
      setClinicError(null)
      setConfirmation(null)
      setSelectedDate('')
      setSlots([])
      setClinicInsurances([])
      reset()

      try {
        const profile = await fetchPublicClinicProfile(slug)
        if (!active) return
        setClinic(profile)

        if (profile) {
          const insurances = await fetchPublicClinicInsurances(profile.slug)
          if (!active) return
          setClinicInsurances(insurances)
        }
      } catch (err) {
        if (!active) return
        setClinicError(err instanceof Error ? err.message : 'Erro ao carregar agenda.')
      } finally {
        if (active) {
          setClinicLoading(false)
        }
      }
    }

    void loadClinic()
    return () => {
      active = false
    }
  }, [slug, reset])

  // 1b. Carregar datas disponíveis (filtradas por convênio quando a clínica tem convênios configurados)
  useEffect(() => {
    if (!clinic) {
      setAvailableDates([])
      return
    }
    const currentClinic = clinic
    const insuranceFilter = clinicInsurances.length > 0 ? selectedInsurance || undefined : undefined
    let active = true

    async function loadDates() {
      setDatesLoading(true)
      try {
        const endWindow = format(
          addDays(new Date(), currentClinic.max_advance_days),
          'yyyy-MM-dd',
        )
        const dates = await fetchAvailableDates(
          currentClinic.slug,
          todayIso,
          endWindow,
          insuranceFilter,
        )
        if (!active) return
        setAvailableDates(dates)
        setSelectedDate((prev) => {
          if (prev && dates.includes(prev)) return prev
          const next = dates[0] ?? ''
          if (next) setCalendarMonth(startOfMonth(parseISO(next)))
          return next
        })
      } catch {
        if (!active) return
        setAvailableDates([])
      } finally {
        if (active) setDatesLoading(false)
      }
    }

    void loadDates()
    return () => {
      active = false
    }
  }, [clinic, clinicInsurances.length, selectedInsurance, todayIso])

  // 2. Carregar horários livres ao selecionar uma data
  useEffect(() => {
    if (!clinic || !selectedDate) {
      setSlots([])
      return
    }

    let active = true

    async function loadSlots() {
      if (!clinic) return
      setSlotsLoading(true)
      setValue('slotStart', '')
      try {
        const data = await fetchAvailableSlots(
          clinic.slug,
          selectedDate,
          selectedInsurance || undefined,
        )
        if (!active) return
        setSlots(data)
      } catch {
        if (!active) return
        setSlots([])
      } finally {
        if (active) setSlotsLoading(false)
      }
    }

    void loadSlots()
    return () => {
      active = false
    }
  }, [clinic, selectedDate, selectedInsurance, setValue])

  // 3. Atualização em tempo real (Realtime) sem precisar dar F5
  useEffect(() => {
    if (!clinic) return
    const currentClinic = clinic

    const channel = supabase
      .channel(`public-availability-${currentClinic.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'clinic_availability_ticks',
          filter: `clinic_id=eq.${currentClinic.id}`,
        },
        async () => {
          if (confirmationRef.current) return

          try {
            const endWindow = format(
              addDays(new Date(), currentClinic.max_advance_days),
              'yyyy-MM-dd',
            )
            const activeInsurance = selectedInsuranceRef.current || undefined
            const freshDates = await fetchAvailableDates(
              currentClinic.slug,
              todayIso,
              endWindow,
              activeInsurance,
            )
            setAvailableDates(freshDates)

            const activeDate = selectedDateRef.current
            if (activeDate) {
              const freshSlots = await fetchAvailableSlots(
                currentClinic.slug,
                activeDate,
                activeInsurance,
              )
              setSlots(freshSlots)

              const currentSelected = selectedSlotRef.current
              if (
                currentSelected &&
                !freshSlots.some((s) => s.slot_start === currentSelected)
              ) {
                setValue('slotStart', '')
                showToast({
                  title: 'Horário acabou de ser reservado',
                  description:
                    'A agenda foi atualizada em tempo real. Por favor, escolha outro horário.',
                  variant: 'warning',
                })
              }
            }
          } catch {
            // Ignora falha pontual de sincronização em segundo plano
          }
        },
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [clinic, todayIso, setValue, showToast])

  const availableDateSet = useMemo(() => new Set(availableDates), [availableDates])

  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(calendarMonth), { weekStartsOn: 0 })
    const end = endOfWeek(endOfMonth(calendarMonth), { weekStartsOn: 0 })
    const days: Date[] = []
    let cursor = start
    while (cursor <= end) {
      days.push(cursor)
      cursor = addDays(cursor, 1)
    }
    return days
  }, [calendarMonth])

  const groupedSlots = useMemo(() => {
    if (!clinic) return []
    const morning: AvailableSlot[] = []
    const afternoon: AvailableSlot[] = []
    const evening: AvailableSlot[] = []

    for (const slot of slots) {
      const hour = getHourInTimezone(slot.slot_start, clinic.timezone)
      if (hour < 12) morning.push(slot)
      else if (hour < 18) afternoon.push(slot)
      else evening.push(slot)
    }

    return [
      { label: 'Manhã', items: morning },
      { label: 'Tarde', items: afternoon },
      { label: 'Noite', items: evening },
    ].filter((g) => g.items.length > 0)
  }, [slots, clinic])

  const additionalAddresses = useMemo(
    () =>
      Array.isArray(clinic?.additional_addresses)
        ? clinic.additional_addresses.filter((item): item is string => typeof item === 'string')
        : [],
    [clinic?.additional_addresses],
  )

  const insuranceRules = useMemo(
    () =>
      (clinic?.insurance_info ?? '')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
    [clinic?.insurance_info],
  )

  const hasInstitutionalInfo = Boolean(
    clinic?.welcome_message ||
      insuranceRules.length > 0 ||
      clinic?.address ||
      additionalAddresses.length > 0,
  )
  const tenantThemeStyle = useMemo(
    () => (clinic ? buildTenantThemeStyle(clinic.primary_color, clinic.secondary_color) : undefined),
    [clinic],
  )

  async function handleWaitlistSubmit() {
    if (!clinic || waitlistBusy) return
    setWaitlistError(null)
    const values = watch()
    const parsed = publicBookingSchema.omit({ slotStart: true }).safeParse({
      patientName: values.patientName,
      patientBirthDate: values.patientBirthDate,
      guardianPhone: values.guardianPhone,
      insuranceName: values.insuranceName,
      reason: values.reason,
      lgpdConsent: values.lgpdConsent,
    })

    if (!parsed.success) {
      setWaitlistError(parsed.error.issues[0]?.message ?? 'Verifique os campos obrigatórios.')
      return
    }

    setWaitlistBusy(true)
    try {
      await submitPublicWaitlistEntry({
        clinicSlug: clinic.slug,
        patientName: parsed.data.patientName,
        patientBirthDate: parsed.data.patientBirthDate,
        guardianPhone: parsed.data.guardianPhone,
        insuranceName: parsed.data.insuranceName,
        preferredPeriod: 'any',
        reason: parsed.data.reason,
        lgpdConsent: parsed.data.lgpdConsent,
        lgpdTermsVersion: LGPD_TERMS_VERSION,
      })
      setWaitlistSuccess(true)
      showToast({
        title: 'Você entrou na fila de espera',
        description: 'Avisaremos pelo WhatsApp caso surja uma vaga.',
        variant: 'success',
      })
    } catch (err) {
      setWaitlistError(
        err instanceof Error ? err.message : 'Não foi possível entrar na fila de espera.',
      )
    } finally {
      setWaitlistBusy(false)
    }
  }

  async function onSubmit(values: PublicBookingFormValues) {
    if (!clinic || submitInFlightRef.current) return
    if (clinicInsurances.length > 0 && !values.insuranceName?.trim()) {
      setSubmitError('Selecione o convênio ou plano de saúde para continuar.')
      return
    }
    submitInFlightRef.current = true
    setSubmitError(null)

    try {
      const idempotencyKey = await buildBookingIdempotencyKey({
        clinicSlug: clinic.slug,
        slotStart: values.slotStart,
        patientName: values.patientName,
        patientBirthDate: values.patientBirthDate,
        guardianPhone: values.guardianPhone,
      })

      const result = await submitPublicBookingRequest({
        clinicSlug: clinic.slug,
        slotStart: values.slotStart,
        patientName: values.patientName,
        patientCpf: values.patientCpf,
        patientBirthDate: values.patientBirthDate,
        guardianPhone: values.guardianPhone,
        insuranceName: values.insuranceName,
        reason: values.reason,
        lgpdConsent: values.lgpdConsent,
        lgpdTermsVersion: LGPD_TERMS_VERSION,
        idempotencyKey,
      })

      setConfirmation(result)
      showToast({
        title: 'Solicitação registrada',
        description: `Protocolo ${result.protocol}`,
        variant: 'success',
      })
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Não foi possível concluir sua solicitação.'
      setSubmitError(message)

      // Recarrega horários da data selecionada caso outro usuário tenha reservado antes
      try {
        const refreshed = await fetchAvailableSlots(
          clinic.slug,
          selectedDate,
          selectedInsurance || undefined,
        )
        setSlots(refreshed)
        setValue('slotStart', '')
      } catch {
        // Ignora erro secundário de atualização de lista
      }
    } finally {
      submitInFlightRef.current = false
    }
  }

  if (clinicLoading) {
    return (
      <PublicLayout>
        <LoadingBlock message="Carregando informações da agenda..." />
      </PublicLayout>
    )
  }

  if (clinicError) {
    return (
      <PublicLayout>
        <Alert variant="error" title="Não foi possível carregar esta página">
          {clinicError}
        </Alert>
      </PublicLayout>
    )
  }

  if (!clinic) {
    return (
      <PublicLayout>
        <EmptyState
          icon={<Calendar className="h-5 w-5" />}
          title="Agenda não encontrada"
          description="O link informado não corresponde a nenhuma clínica ativa. Verifique o endereço com o consultório."
        />
      </PublicLayout>
    )
  }

  return (
    <div style={tenantThemeStyle}>
      <PublicLayout
        clinicName={clinic.display_name}
        professionalSubtitle={clinic.crm ? `${clinic.specialty} • ${clinic.crm}` : clinic.specialty}
        logoUrl={clinic.logo_url ?? undefined}
      >
        <div className="space-y-6">
          {/* Apresentação institucional do tenant (exibida apenas se houver conteúdo) */}
          {hasInstitutionalInfo && (
            <Card>
              <CardContent className="space-y-3.5">
                {clinic.welcome_message && (
                  <p className="text-sm leading-relaxed text-text-main">{clinic.welcome_message}</p>
                )}

                {insuranceRules.length > 0 && (
                  <ul className="space-y-2">
                    {insuranceRules.map((rule, idx) => (
                      <li
                        key={`${rule}-${idx}`}
                        className="flex items-start gap-2.5 rounded-xl border border-primary/20 bg-primary-light/40 px-3.5 py-2.5 text-xs font-medium text-primary-dark"
                      >
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="leading-relaxed">{rule}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {(clinic.address || additionalAddresses.length > 0) && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
                    {clinic.address && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg-secondary/60 px-3 py-1">
                        <MapPin className="h-3.5 w-3.5 text-primary-dark" aria-hidden="true" />
                        {clinic.address}
                      </span>
                    )}
                    {additionalAddresses.map((extraAddr, idx) => (
                      <span
                        key={`${extraAddr}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg-secondary/60 px-3 py-1"
                      >
                        <MapPin className="h-3.5 w-3.5 text-primary-dark" aria-hidden="true" />
                        {extraAddr}
                      </span>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {confirmation ? (
            <Card elevated>
              <CardHeader>
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-6 w-6 text-success" aria-hidden="true" />
                  <CardTitle>Solicitação Registrada</CardTitle>
                </div>
                <CardDescription>Protocolo {confirmation.protocol}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Alert variant="success">{clinic.success_message}</Alert>

                <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-surface-muted/70 p-4 text-sm sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-text-secondary">Data e horário solicitados</p>
                    <p className="font-semibold text-text-main">
                      {format(new Date(confirmation.starts_at), "dd/MM/yyyy 'às' HH:mm", {
                        locale: ptBR,
                      })}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-text-secondary">Status atual</p>
                    <div className="mt-0.5">
                      <Badge variant="pending">Pendente de confirmação</Badge>
                    </div>
                  </div>
                </div>

                <div className="pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    leftIcon={<Search className="h-3.5 w-3.5" aria-hidden="true" />}
                    onClick={() =>
                      navigate(
                        `/${clinic.slug}/consultar?protocolo=${encodeURIComponent(confirmation.protocol)}`,
                      )
                    }
                  >
                    Consultar situação ou cancelar pelo protocolo
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-6">
              <Card className="border-primary/35 bg-primary-light/30">
                <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white shadow-soft">
                      <Search className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-text-main">
                        Já fez um agendamento?
                      </p>
                      <p className="text-xs text-text-secondary">
                        Consulte a situação ou cancele usando protocolo, CPF ou nome do paciente.
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => navigate(`/${clinic.slug}/consultar`)}
                    className="shrink-0"
                  >
                    Consultar agendamento
                  </Button>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Convênio / Plano de saúde</CardTitle>
                  <CardDescription>
                    Selecione ou pesquise seu convênio para continuar.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  <SearchableSelect
                    label="Qual é o seu convênio?"
                    placeholder="Selecione ou digite para buscar..."
                    searchPlaceholder="Buscar convênio..."
                    required
                    error={errors.insuranceName?.message}
                    options={
                      clinicInsurances.length > 0
                        ? clinicInsurances.map((item) => item.name)
                        : DEFAULT_INSURANCES
                    }
                    value={selectedInsurance}
                    onChange={(val) => {
                      setValue('insuranceName', val, { shouldValidate: true })
                      setValue('slotStart', '')
                    }}
                  />
                  {(() => {
                    const chosen = clinicInsurances.find((i) => i.name === selectedInsurance)
                    if (!chosen) return null
                    if (chosen.allowed_days.length >= ALL_WEEKDAYS.length) {
                      return (
                        <p className="text-xs text-text-secondary">
                          Atendimento disponível em todos os dias de funcionamento da clínica.
                        </p>
                      )
                    }
                    const dayNames = WEEKDAY_OPTIONS.filter((d) =>
                      chosen.allowed_days.includes(d.value),
                    )
                      .map((d) => d.short)
                      .join(', ')
                    return (
                      <p className="text-xs font-medium text-primary-dark">
                        Dias de atendimento para {chosen.name}: {dayNames}
                      </p>
                    )
                  })()}
                </CardContent>
              </Card>

              {datesLoading ? (
                <LoadingBlock message="Consultando datas disponíveis..." />
              ) : availableDates.length === 0 ? (
                clinic.waitlist_enabled ? (
                  waitlistSuccess ? (
                    <Card>
                      <CardContent className="space-y-4 py-6 text-center">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-success-bg text-success">
                          <CheckCircle2 className="h-6 w-6" />
                        </div>
                        <div className="space-y-1.5">
                          <h2 className="font-serif text-xl font-semibold text-text-main">
                            Você entrou na fila de espera!
                          </h2>
                          <p className="mx-auto max-w-md text-sm text-text-secondary">
                            Se surgir uma vaga compatível com o seu convênio, nossa equipe entrará
                            em contato pelo WhatsApp informado.
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  ) : (
                    <Card>
                      <CardHeader>
                        <CardTitle>Sem vagas disponíveis — Entrar na fila de espera</CardTitle>
                        <CardDescription>
                          {selectedInsurance
                            ? `No momento não há horários livres para ${selectedInsurance}. Deixe seu contato para ser avisado pelo WhatsApp se surgir uma vaga.`
                            : 'Os horários disponíveis foram preenchidos. Deixe seu contato para ser avisado pelo WhatsApp se surgir uma vaga.'}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        {waitlistError && (
                          <Alert variant="error" title="Atenção">
                            {waitlistError}
                          </Alert>
                        )}

                        <Input
                          label="Nome completo do paciente"
                          placeholder="Digite o nome completo"
                          required
                          {...register('patientName')}
                        />

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <DateInput
                            label="Data de nascimento"
                            max={todayIso}
                            required
                            {...register('patientBirthDate')}
                          />
                          <PhoneInput
                            label="Telefone / WhatsApp do responsável"
                            hint="Avisaremos por este número caso surja vaga."
                            required
                            {...register('guardianPhone')}
                          />
                        </div>

                        <Textarea
                          label="Observações (opcional)"
                          placeholder="Se desejar, escreva alguma observação para a clínica..."
                          rows={2}
                          {...register('reason')}
                        />

                        <div className="rounded-xl border border-border bg-surface-muted/60 p-3.5">
                          <label className="flex items-start gap-3 text-xs leading-relaxed text-text-secondary cursor-pointer">
                            <input
                              type="checkbox"
                              className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
                              {...register('lgpdConsent')}
                            />
                            <span>
                              <ShieldCheck
                                className="mr-1 inline h-3.5 w-3.5 text-primary-dark"
                                aria-hidden="true"
                              />
                              Autorizo o uso dos dados informados exclusivamente para fins de fila
                              de espera e contato da clínica, em conformidade com a LGPD.{' '}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault()
                                  setLgpdModalOpen(true)
                                }}
                                className="font-semibold text-primary-dark underline hover:text-primary cursor-pointer"
                              >
                                Ler Política de Privacidade (v. {LGPD_TERMS_VERSION})
                              </button>
                            </span>
                          </label>
                        </div>

                        <Button
                          type="button"
                          size="lg"
                          fullWidth
                          isLoading={waitlistBusy}
                          onClick={() => void handleWaitlistSubmit()}
                        >
                          Entrar na fila de espera
                        </Button>
                      </CardContent>
                    </Card>
                  )
                ) : (
                  <EmptyState
                    icon={<Calendar className="h-5 w-5" />}
                    title="Agenda indisponível no momento"
                    description={
                      selectedInsurance
                        ? `Não há datas disponíveis para o convênio ${selectedInsurance} no período.`
                        : clinic.closed_agenda_message
                    }
                  />
                )
              ) : (
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
              {/* Seleção de Data e Horário */}
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle>1. Escolha a data e o horário</CardTitle>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-success-border bg-success-bg px-2.5 py-0.5 text-[11px] font-medium text-success">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success" />
                      Tempo real
                    </span>
                  </div>
                  <CardDescription>
                    Horários atualizados automaticamente • duração de {clinic.slot_duration_minutes}{' '}
                    min
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                    {/* Calendário Mensal Limpo */}
                    <div className="rounded-xl border border-border bg-surface-muted/40 p-4 md:col-span-5">
                      <div className="mb-3 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => setCalendarMonth((m) => addMonths(m, -1))}
                          aria-label="Mês anterior"
                          className="rounded-lg border border-border bg-surface p-1.5 text-text-secondary transition-colors hover:bg-bg-secondary hover:text-text-main cursor-pointer"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <p className="font-serif text-sm font-semibold capitalize text-text-main">
                          {format(calendarMonth, 'MMMM yyyy', { locale: ptBR })}
                        </p>
                        <button
                          type="button"
                          onClick={() => setCalendarMonth((m) => addMonths(m, 1))}
                          aria-label="Próximo mês"
                          className="rounded-lg border border-border bg-surface p-1.5 text-text-secondary transition-colors hover:bg-bg-secondary hover:text-text-main cursor-pointer"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mb-1.5 grid grid-cols-7 text-center text-[11px] font-medium text-text-muted">
                        <span>Dom</span>
                        <span>Seg</span>
                        <span>Ter</span>
                        <span>Qua</span>
                        <span>Qui</span>
                        <span>Sex</span>
                        <span>Sáb</span>
                      </div>

                      <div className="grid grid-cols-7 gap-1">
                        {calendarDays.map((day) => {
                          const iso = format(day, 'yyyy-MM-dd')
                          const inMonth = isSameMonth(day, calendarMonth)
                          const isAvailable = availableDateSet.has(iso)
                          const isSelected = iso === selectedDate

                          return (
                            <button
                              key={iso}
                              type="button"
                              disabled={!isAvailable}
                              onClick={() => setSelectedDate(iso)}
                              className={cn(
                                'flex h-9 w-full items-center justify-center rounded-lg text-xs font-medium transition-colors',
                                !inMonth && 'opacity-35',
                                isSelected
                                  ? 'bg-primary text-white shadow-soft cursor-pointer'
                                  : isAvailable
                                    ? 'bg-surface text-text-main border border-border/80 hover:border-primary hover:bg-primary-light/40 cursor-pointer'
                                    : 'text-text-muted/50 cursor-not-allowed',
                              )}
                            >
                              {format(day, 'd')}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {/* Horários Agrupados por Período */}
                    <div className="flex flex-col justify-between space-y-4 md:col-span-7">
                      <div className="space-y-4">
                        <div className="flex items-center justify-between border-b border-border/70 pb-2">
                          <p className="text-sm font-semibold capitalize text-text-main">
                            {selectedDate ? formatSelectedDateHeading(selectedDate) : 'Selecione uma data'}
                          </p>
                          <span className="text-xs text-text-secondary">
                            {slots.length} {slots.length === 1 ? 'horário' : 'horários'}
                          </span>
                        </div>

                        {slotsLoading ? (
                          <LoadingBlock message="Buscando horários livres..." />
                        ) : groupedSlots.length === 0 ? (
                          <Alert variant="info">
                            Todos os horários desta data foram preenchidos. Selecione outra data no
                            calendário.
                          </Alert>
                        ) : (
                          <div className="space-y-4">
                            {groupedSlots.map((group) => (
                              <div key={group.label} className="space-y-2">
                                <p className="text-xs font-medium uppercase tracking-wider text-text-muted">
                                  {group.label}
                                </p>
                                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                                  {group.items.map((slot) => {
                                    const isSelected = selectedSlot === slot.slot_start
                                    return (
                                      <button
                                        key={slot.slot_start}
                                        type="button"
                                        onClick={() =>
                                          setValue('slotStart', slot.slot_start, {
                                            shouldValidate: true,
                                          })
                                        }
                                        className={cn(
                                          'inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border text-sm font-medium transition-all cursor-pointer',
                                          isSelected
                                            ? 'border-primary bg-primary text-white shadow-soft'
                                            : 'border-border bg-surface text-text-main hover:border-primary/60 hover:bg-primary-light/35',
                                        )}
                                      >
                                        <Clock
                                          className={cn(
                                            'h-3.5 w-3.5',
                                            isSelected ? 'text-white/90' : 'text-text-muted',
                                          )}
                                          aria-hidden="true"
                                        />
                                        <span>
                                          {formatTimeInTimezone(slot.slot_start, clinic.timezone)}
                                        </span>
                                      </button>
                                    )
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {errors.slotStart && (
                          <p role="alert" className="text-xs text-error">
                            {errors.slotStart.message}
                          </p>
                        )}
                      </div>

                      {selectedSlot && selectedDate && (
                        <div className="flex items-center justify-between rounded-xl border border-primary/25 bg-primary-light/40 px-4 py-2.5 text-xs text-text-main">
                          <span>Horário selecionado</span>
                          <strong className="capitalize text-primary-dark">
                            {formatSelectedDateHeading(selectedDate)} às{' '}
                            {formatTimeInTimezone(selectedSlot, clinic.timezone)}
                          </strong>
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Dados mínimos do paciente e responsável */}
              <Card>
                <CardHeader>
                  <CardTitle>2. Dados para a solicitação</CardTitle>
                  <CardDescription>
                    Solicitamos apenas as informações essenciais para o atendimento pediátrico.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {submitError && (
                    <Alert variant="error" title="Atenção">
                      {submitError}
                    </Alert>
                  )}

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      label="Nome completo do paciente"
                      placeholder="Digite o nome completo"
                      required
                      error={errors.patientName?.message}
                      {...register('patientName')}
                    />

                    <Input
                      label="CPF do paciente"
                      placeholder="000.000.000-00"
                      inputMode="numeric"
                      maxLength={14}
                      required
                      error={errors.patientCpf?.message}
                      {...register('patientCpf', {
                        onChange: (e) => {
                          setValue('patientCpf', formatCpf(e.target.value), {
                            shouldValidate: Boolean(errors.patientCpf),
                          })
                        },
                      })}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <DateInput
                      label="Data de nascimento"
                      max={todayIso}
                      required
                      error={errors.patientBirthDate?.message}
                      {...register('patientBirthDate')}
                    />

                    <PhoneInput
                      label="Telefone / WhatsApp do responsável"
                      hint="Entraremos em contato por este número."
                      required
                      error={errors.guardianPhone?.message}
                      {...register('guardianPhone')}
                    />
                  </div>

                  <Textarea
                    label="Observações (opcional)"
                    placeholder="Se desejar, escreva alguma observação para a clínica..."
                    rows={3}
                    error={errors.reason?.message}
                    {...register('reason')}
                  />

                  <div className="rounded-xl border border-border bg-surface-muted/60 p-3.5">
                    <label className="flex items-start gap-3 text-xs leading-relaxed text-text-secondary cursor-pointer">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
                        {...register('lgpdConsent')}
                      />
                      <span>
                        <ShieldCheck
                          className="mr-1 inline h-3.5 w-3.5 text-primary-dark"
                          aria-hidden="true"
                        />
                        Autorizo o uso dos dados informados exclusivamente para fins de agendamento
                        e contato da clínica, em conformidade com a LGPD.{' '}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault()
                            setLgpdModalOpen(true)
                          }}
                          className="font-semibold text-primary-dark underline hover:text-primary cursor-pointer"
                        >
                          Ler Política de Privacidade (v. {LGPD_TERMS_VERSION})
                        </button>
                      </span>
                    </label>
                    {errors.lgpdConsent && (
                      <p role="alert" className="mt-1.5 text-xs text-error">
                        {errors.lgpdConsent.message}
                      </p>
                    )}
                  </div>

                  <Button
                    type="submit"
                    size="lg"
                    fullWidth
                    isLoading={isSubmitting}
                    disabled={!selectedSlot}
                  >
                    Solicitar Agendamento
                  </Button>
                </CardContent>
              </Card>
            </form>
              )}
            </div>
          )}
        </div>
      </PublicLayout>
      {clinic && (
        <LgpdPolicyModal
          isOpen={lgpdModalOpen}
          onClose={() => setLgpdModalOpen(false)}
          onAccept={() => setValue('lgpdConsent', true, { shouldValidate: true })}
          clinicName={clinic.display_name}
          specialty={clinic.specialty}
          address={clinic.address}
        />
      )}
    </div>
  )
}
