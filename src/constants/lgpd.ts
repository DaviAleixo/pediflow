export const LGPD_TERMS_VERSION = '2026-12-v1'

export interface LgpdPolicySection {
  title: string
  body: string
}

export function buildLgpdPolicySections(params: {
  clinicName: string
  specialty: string
  contactPhone?: string | null
  address?: string | null
}): LgpdPolicySection[] {
  const contactDetails = [
    params.contactPhone ? `telefone/WhatsApp ${params.contactPhone}` : null,
    params.address ? `endereço ${params.address}` : null,
  ]
    .filter(Boolean)
    .join(' ou ')

  return [
    {
      title: '1. Controlador e Finalidade',
      body: `Os dados informados neste formulário são tratados sob responsabilidade de ${params.clinicName} (${params.specialty}) exclusivamente para registrar sua solicitação de agendamento, verificar disponibilidade de agenda e entrar em contato pelo WhatsApp informado para confirmação da consulta.`,
    },
    {
      title: '2. Dados Pessoais Coletados (Minimização)',
      body: 'Coletamos apenas o estritamente necessário para o pré-atendimento: nome completo do paciente, data de nascimento, telefone/WhatsApp do responsável, convênio/plano de saúde e observações opcionais enviadas por você.',
    },
    {
      title: '3. Proteção de Dados de Crianças e Adolescentes (Art. 14 da LGPD)',
      body: 'Nos termos do art. 14 da Lei nº 13.709/2018 (LGPD), o tratamento de dados pessoais de crianças e adolescentes é realizado no melhor interesse do menor e depende do consentimento específico e em destaque fornecido por ao menos um dos pais ou responsável legal ao marcar o aceite neste formulário.',
    },
    {
      title: '4. Armazenamento, Isolamento e Segurança',
      body: `As informações são armazenadas em ambiente protegido com isolamento lógico por clínica e controle de acesso restrito aos profissionais autorizados de ${params.clinicName}. Nenhum dado pessoal de pacientes é exibido publicamente.`,
    },
    {
      title: '5. Direitos do Titular e do Responsável Legal (Art. 18 da LGPD)',
      body: `Você pode solicitar, a qualquer momento, confirmação da existência de tratamento, acesso, correção de dados incompletos ou desatualizados, revogação do consentimento ou eliminação dos dados pessoais junto a ${params.clinicName}${contactDetails ? ` (${contactDetails})` : ''}.`,
    },
  ]
}
