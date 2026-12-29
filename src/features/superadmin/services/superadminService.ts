import { supabase } from '@/services/supabase/client'
import type { Database } from '@/types/database.types'

export type TenantAccountStatus = 'active' | 'onboarding' | 'suspended' | 'closed'

export type SuperAdminDashboardMetrics =
  Database['public']['Functions']['sa_get_dashboard_metrics']['Returns'][number]

export type SuperAdminTenantItem =
  Database['public']['Functions']['sa_list_tenants']['Returns'][number]

export type SuperAdminUserItem =
  Database['public']['Functions']['sa_list_users']['Returns'][number]

export type PlatformHealthCheck =
  Database['public']['Functions']['sa_check_platform_health']['Returns'][number]

export type PlanRow = Database['public']['Tables']['plans']['Row']
export type PlatformSettingsRow = Database['public']['Tables']['platform_settings']['Row']
export type PlatformAuditRow = Database['public']['Tables']['platform_audit_logs']['Row']

export async function checkIsPlatformAdmin(): Promise<boolean> {
  const { data, error } = await supabase.rpc('is_platform_admin')
  if (error) return false
  return Boolean(data)
}

export async function fetchSuperAdminMetrics(): Promise<SuperAdminDashboardMetrics> {
  const { data, error } = await supabase.rpc('sa_get_dashboard_metrics')
  if (error) throw new Error(error.message || 'Erro ao carregar métricas globais.')
  if (!data?.[0]) throw new Error('Métricas indisponíveis.')
  return data[0]
}

export async function fetchAllTenants(): Promise<SuperAdminTenantItem[]> {
  const { data, error } = await supabase.rpc('sa_list_tenants')
  if (error) throw new Error(error.message || 'Erro ao listar clientes.')
  return data ?? []
}

export async function createTenantBySuperAdmin(input: {
  displayName: string
  slug: string
  ownerEmail: string
  specialty?: string
  phoneWhatsapp?: string
  planId?: string | null
  accountStatus?: TenantAccountStatus
}) {
  const { data, error } = await supabase.rpc('sa_create_tenant', {
    p_display_name: input.displayName,
    p_slug: input.slug,
    p_owner_email: input.ownerEmail,
    p_specialty: input.specialty || 'Pediatria',
    p_phone_whatsapp: input.phoneWhatsapp || undefined,
    p_plan_id: input.planId || undefined,
    p_account_status: input.accountStatus || 'onboarding',
  })
  if (error) throw new Error(error.message || 'Erro ao criar cliente.')
  return data
}

export async function updateTenantBySuperAdmin(input: {
  clinicId: string
  displayName: string
  slug: string
  phoneWhatsapp?: string
  planId?: string | null
}) {
  const { error } = await supabase.rpc('sa_update_tenant', {
    p_clinic_id: input.clinicId,
    p_display_name: input.displayName,
    p_slug: input.slug,
    p_phone_whatsapp: input.phoneWhatsapp || undefined,
    p_plan_id: input.planId || undefined,
  })
  if (error) throw new Error(error.message || 'Erro ao atualizar cliente.')
}

export async function changeTenantStatusBySuperAdmin(
  clinicId: string,
  newStatus: TenantAccountStatus,
  reason?: string,
) {
  const { error } = await supabase.rpc('sa_change_tenant_status', {
    p_clinic_id: clinicId,
    p_new_status: newStatus,
    p_reason: reason || undefined,
  })
  if (error) throw new Error(error.message || 'Erro ao alterar status do cliente.')
}

export async function fetchAllPlatformUsers(): Promise<SuperAdminUserItem[]> {
  const { data, error } = await supabase.rpc('sa_list_users')
  if (error) throw new Error(error.message || 'Erro ao listar usuários.')
  return data ?? []
}

export async function revokeTenantMembership(membershipId: string, reason?: string) {
  const { error } = await supabase.rpc('sa_revoke_membership', {
    p_membership_id: membershipId,
    p_reason: reason || undefined,
  })
  if (error) throw new Error(error.message || 'Erro ao revogar vínculo.')
}

export async function fetchPlans(): Promise<PlanRow[]> {
  const { data, error } = await supabase
    .from('plans')
    .select('*')
    .order('created_at', { ascending: true })
  if (error) throw new Error(error.message || 'Erro ao carregar planos.')
  return data ?? []
}

export async function createPlan(input: {
  name: string
  description?: string
  maxUsers?: number | null
  maxMonthlyAppointments?: number | null
}) {
  const { error } = await supabase.from('plans').insert({
    name: input.name.trim(),
    description: input.description?.trim() || null,
    max_users: input.maxUsers ?? null,
    max_monthly_appointments: input.maxMonthlyAppointments ?? null,
  })
  if (error) throw new Error(error.message || 'Erro ao criar plano.')
}

export async function togglePlanStatus(planId: string, nextStatus: 'active' | 'inactive') {
  const { error } = await supabase.from('plans').update({ status: nextStatus }).eq('id', planId)
  if (error) throw new Error(error.message || 'Erro ao atualizar plano.')
}

export async function fetchPlatformHealthAndAudit(): Promise<{
  health: PlatformHealthCheck
  audits: PlatformAuditRow[]
}> {
  const [healthRes, auditRes] = await Promise.all([
    supabase.rpc('sa_check_platform_health'),
    supabase
      .from('platform_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50),
  ])

  if (healthRes.error) throw new Error(healthRes.error.message || 'Erro ao verificar saúde.')
  if (auditRes.error) throw new Error(auditRes.error.message || 'Erro ao carregar auditoria.')

  return {
    health: healthRes.data?.[0] ?? {
      db_ok: false,
      checked_at: new Date().toISOString(),
      recent_audit_events_24h: 0,
      active_clinics: 0,
    },
    audits: auditRes.data ?? [],
  }
}

export async function fetchPlatformSettings(): Promise<PlatformSettingsRow | null> {
  const { data, error } = await supabase
    .from('platform_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle()
  if (error) throw new Error(error.message || 'Erro ao carregar configurações globais.')
  return data
}

export async function updatePlatformSettings(
  payload: Database['public']['Tables']['platform_settings']['Update'],
) {
  const { error } = await supabase.from('platform_settings').update(payload).eq('id', 1)
  if (error) throw new Error(error.message || 'Erro ao atualizar configurações globais.')
}
