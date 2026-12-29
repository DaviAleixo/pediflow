import { ShieldCheck } from 'lucide-react'
import { Button, Modal } from '@/components/ui'
import { buildLgpdPolicySections, LGPD_TERMS_VERSION } from '@/constants/lgpd'

interface LgpdPolicyModalProps {
  isOpen: boolean
  onClose: () => void
  onAccept: () => void
  clinicName: string
  specialty: string
  contactPhone?: string | null
  address?: string | null
}

export function LgpdPolicyModal({
  isOpen,
  onClose,
  onAccept,
  clinicName,
  specialty,
  contactPhone,
  address,
}: LgpdPolicyModalProps) {
  const sections = buildLgpdPolicySections({
    clinicName,
    specialty,
    contactPhone,
    address,
  })

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title="Política de Privacidade e Termo de Consentimento (LGPD)"
      description={`Versão ${LGPD_TERMS_VERSION} • Lei nº 13.709/2018`}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            Fechar
          </Button>
          <Button
            type="button"
            onClick={() => {
              onAccept()
              onClose()
            }}
          >
            <ShieldCheck className="h-4 w-4" />
            Li e concordo com o termo
          </Button>
        </>
      }
    >
      <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1 text-sm leading-relaxed text-text-secondary">
        {sections.map((section) => (
          <div
            key={section.title}
            className="rounded-xl border border-border bg-surface-muted/50 p-3.5"
          >
            <h4 className="mb-1 text-sm font-semibold text-text-main">{section.title}</h4>
            <p className="text-xs leading-relaxed text-text-secondary">{section.body}</p>
          </div>
        ))}
        <p className="text-[11px] text-text-muted">
          Ao confirmar sua solicitação de agendamento, a data, o horário e a versão deste termo (
          {LGPD_TERMS_VERSION}) ficam registrados junto ao agendamento para fins de auditoria e
          segurança jurídica.
        </p>
      </div>
    </Modal>
  )
}
