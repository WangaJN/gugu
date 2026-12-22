// Who is signed in to the dashboard, and what may they do?
//
// CONTEXT: instead of passing "the current user" through every component
// as a prop, we put it in a React Context that any component can read with
// useAdminAuth(). Like a noticeboard everyone in the building can see.
//
// Remember: hiding a button is NOT security. The database's security rules
// check every request anyway; this only decides what to SHOW.

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase.ts'
import type { MemberRole } from '../types.ts'

export type Profile = {
  id: string
  email: string
  displayName: string
  kind: 'caregiver' | 'patient'
  status: 'pending' | 'active' | 'disabled'
}

type AdminAuth = {
  loading: boolean
  session: Session | null
  profile: Profile | null
  patientId: string | null
  role: MemberRole | null
  isOwner: boolean
  refresh: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AdminAuth | null>(null)

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [patientId, setPatientId] = useState<string | null>(null)
  const [role, setRole] = useState<MemberRole | null>(null)

  const load = useCallback(async (current: Session | null) => {
    setSession(current)
    if (!current) {
      setProfile(null)
      setPatientId(null)
      setRole(null)
      setLoading(false)
      return
    }
    const [{ data: p }, { data: m }] = await Promise.all([
      supabase.from('profiles').select('id, email, display_name, kind, status').eq('id', current.user.id).maybeSingle(),
      supabase.from('patient_members').select('patient_id, role').eq('user_id', current.user.id).neq('role', 'patient').limit(1).maybeSingle(),
    ])
    setProfile(
      p
        ? { id: p.id, email: p.email, displayName: p.display_name, kind: p.kind, status: p.status }
        : null,
    )
    setPatientId(m?.patient_id ?? null)
    setRole((m?.role as MemberRole | undefined) ?? null)
    setLoading(false)
  }, [])

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => load(data.session))
    // Keep in step with sign-in / sign-out (also in other browser tabs).
    const { data: listener } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        // Run outside the callback (supabase-js recommends not awaiting inside it).
        setTimeout(() => void load(newSession), 0)
      }
    })
    return () => listener.subscription.unsubscribe()
  }, [load])

  const value: AdminAuth = {
    loading,
    session,
    profile,
    patientId,
    role,
    isOwner: role === 'owner' && profile?.status === 'active',
    refresh: async () => load((await supabase.auth.getSession()).data.session),
    signOut: async () => {
      await supabase.auth.signOut()
    },
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAdminAuth(): AdminAuth {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAdminAuth must be used inside AdminAuthProvider')
  return value
}
