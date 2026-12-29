import { useEffect, useState } from 'react'
import { Save } from 'lucide-react'
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  LoadingBlock,
  Textarea,
  useToast,
} from '@/components/ui'
import { SuperAdminShell } from '@/features/superadmin/components/SuperAdminShell'
import {
  fetchPlatformSettings,
  updatePlatformSettings,
} from '@/features/superadmin/services/superadminService'

export function SuperAdminSettingsPage() {
  const { showToast } = useToast()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [productName, setProductName] = useState('PediFlow')
  const [logoUrl, setLogoUrl] = useState('')
  const [institutionalInfo, setInstitutionalInfo] = useState('')
  const [defaultTimezone, setDefaultTimezone] = useState('America/Sao_Paulo')
  const [allowPublicSignup, setAllowPublicSignup] = useState(true)

  useEffect(() => {
    let active = true

    async function load() {
      try {
        const data = await fetchPlatformSettings()
        if (!active || !data) return
        setProductName(data.product_name)
        setLogoUrl(data.logo_url ?? '')
        setInstitutionalInfo(data.institutional_info ?? '')
        setDefaultTimezone(data.default_timezone)
        setAllowPublicSignup(data.allow_public_signup)
      } catch (err) {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar configurações.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [])

  async function handleSave() {
    setSaving(true)
    setErrorMsg(null)
    try {
      await updatePlatformSettings({
        product_name: productName.trim() || 'PediFlow',
        logo_url: logoUrl.trim() || null,
        institutional_info: institutionalInfo.trim() || null,
        default_timezone: defaultTimezone.trim() || 'America/Sao_Paulo',
        allow_public_signup: allowPublicSignup,
      })
      showToast({ title: 'Configurações globais atualizadas', variant: 'success' })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar configurações.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <SuperAdminShell
      pageTitle="Configurações Globais do PediFlow"
      pageSubtitle="Parâmetros institucionais da plataforma (não sobrescrevem a identidade visual dos tenants)."
    >
      {errorMsg && <Alert variant="error" className="mb-4">{errorMsg}</Alert>}

      {loading ? (
        <LoadingBlock message="Carregando configurações globais..." />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Identidade e Parâmetros da Plataforma</CardTitle>
            <CardDescription>
              Alterações aqui afetam apenas a camada global do SaaS PediFlow.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input
              label="Nome global do produto"
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
            />
            <Input
              label="URL do logotipo global"
              placeholder="https://..."
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
            />
            <Input
              label="Fuso horário padrão"
              value={defaultTimezone}
              onChange={(e) => setDefaultTimezone(e.target.value)}
            />
            <Textarea
              label="Informações institucionais"
              rows={3}
              value={institutionalInfo}
              onChange={(e) => setInstitutionalInfo(e.target.value)}
            />
            <label className="flex items-center gap-2.5 text-sm text-text-main cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary"
                checked={allowPublicSignup}
                onChange={(e) => setAllowPublicSignup(e.target.checked)}
              />
              <span>Permitir criação de novas contas SaaS pela página de login</span>
            </label>
            <div className="flex justify-end pt-2">
              <Button isLoading={saving} leftIcon={<Save className="h-4 w-4" />} onClick={() => void handleSave()}>
                Salvar configurações globais
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </SuperAdminShell>
  )
}
