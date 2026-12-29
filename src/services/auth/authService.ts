import { supabase } from '@/services/supabase/client'

export async function signInWithEmail(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw new Error(error.message)
  return data
}

export async function signUpWithEmail(email: string, password: string, fullName: string) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName.trim() },
    },
  })
  if (error) throw new Error(error.message)
  return data
}

export async function signOut() {
  const { error } = await supabase.auth.signOut()
  if (error) throw new Error(error.message)
}

export async function sendPasswordResetEmail(email: string) {
  const redirectTo = `${window.location.origin}/admin/redefinir-senha`
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo })
  if (error) throw new Error(error.message)
}

export async function updateUserPassword(newPassword: string) {
  const { error } = await supabase.auth.updateUser({ password: newPassword })
  if (error) throw new Error(error.message)
}

export async function getCurrentSession() {
  const { data, error } = await supabase.auth.getSession()
  if (error) throw new Error(error.message)
  return data.session
}

export async function getActiveTenantMemberships() {
  const { data, error } = await supabase
    .from('tenant_memberships')
    .select('id, clinic_id, role, is_active, clinics(id, slug, display_name, active)')
    .eq('is_active', true)

  if (error) throw new Error('Não foi possível carregar as clínicas vinculadas à conta.')
  return data ?? []
}
