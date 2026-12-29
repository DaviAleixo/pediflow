import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '@/services/supabase/client'
import type { Database } from '@/types/database.types'

export type ClinicRow = Database['public']['Tables']['clinics']['Row']
export type MembershipRole = 'owner' | 'admin' | 'staff'

export interface TenantMembershipWithClinic {
  id: string
  clinic_id: string
  role: MembershipRole
  is_active: boolean
  clinic: ClinicRow
}

interface AuthContextValue {
  session: Session | null
  user: User | null
  memberships: TenantMembershipWithClinic[]
  activeMembership: TenantMembershipWithClinic | null
  activeClinic: ClinicRow | null
  isPlatformAdmin: boolean
  loading: boolean
  setActiveClinicId: (clinicId: string) => void
  refreshMemberships: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

const ACTIVE_CLINIC_STORAGE_KEY = 'pediflow_active_clinic_id'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [memberships, setMemberships] = useState<TenantMembershipWithClinic[]>([])
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false)
  const [selectedClinicId, setSelectedClinicId] = useState<string | null>(() =>
    window.localStorage.getItem(ACTIVE_CLINIC_STORAGE_KEY),
  )
  const [loading, setLoading] = useState(true)

  const loadMemberships = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setMemberships([])
      setIsPlatformAdmin(false)
      return
    }

    const [{ data, error }, { data: adminFlag, error: adminErr }] = await Promise.all([
      supabase
        .from('tenant_memberships')
        .select('id, clinic_id, role, is_active, clinics(*)')
        .eq('user_id', userId)
        .eq('is_active', true),
      supabase.rpc('is_platform_admin'),
    ])

    setIsPlatformAdmin(!adminErr && Boolean(adminFlag))

    if (error) {
      setMemberships([])
      return
    }

    const mapped: TenantMembershipWithClinic[] = (data ?? [])
      .filter((item) => item.clinics !== null)
      .map((item) => ({
        id: item.id,
        clinic_id: item.clinic_id,
        role: item.role as MembershipRole,
        is_active: item.is_active,
        clinic: item.clinics as ClinicRow,
      }))

    setMemberships(mapped)
  }, [])

  useEffect(() => {
    let mounted = true

    async function init() {
      const { data } = await supabase.auth.getSession()
      if (!mounted) return
      setSession(data.session)
      await loadMemberships(data.session?.user?.id)
      if (mounted) setLoading(false)
    }

    void init()

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      void loadMemberships(nextSession?.user?.id)
    })

    return () => {
      mounted = false
      listener.subscription.unsubscribe()
    }
  }, [loadMemberships])

  const setActiveClinicId = useCallback((clinicId: string) => {
    setSelectedClinicId(clinicId)
    window.localStorage.setItem(ACTIVE_CLINIC_STORAGE_KEY, clinicId)
  }, [])

  const refreshMemberships = useCallback(async () => {
    await loadMemberships(session?.user?.id)
  }, [loadMemberships, session?.user?.id])

  const handleSignOut = useCallback(async () => {
    await supabase.auth.signOut()
    window.localStorage.removeItem(ACTIVE_CLINIC_STORAGE_KEY)
    setMemberships([])
    setIsPlatformAdmin(false)
  }, [])

  const activeMembership =
    memberships.find((m) => m.clinic_id === selectedClinicId) ?? memberships[0] ?? null

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        memberships,
        activeMembership,
        activeClinic: activeMembership?.clinic ?? null,
        isPlatformAdmin,
        loading,
        setActiveClinicId,
        refreshMemberships,
        signOut: handleSignOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth deve ser utilizado dentro de AuthProvider.')
  }
  return ctx
}
