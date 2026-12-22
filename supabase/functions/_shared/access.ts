import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

export type MemberRole = 'owner' | 'caregiver' | 'patient'

// Look up the caller's ACTIVE membership (or null).
// Uses the admin client, so it must always be filtered by the caller's id.
export async function findMembership(
  admin: SupabaseClient,
  userId: string,
): Promise<{ patientId: string; role: MemberRole } | null> {
  const { data, error } = await admin
    .from('patient_members')
    .select('patient_id, role, profiles!inner(status)')
    .eq('user_id', userId)
    .eq('profiles.status', 'active')
    .limit(1)
    .maybeSingle()

  if (error || !data) return null
  return { patientId: data.patient_id as string, role: data.role as MemberRole }
}
