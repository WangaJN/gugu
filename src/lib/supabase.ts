import { createClient } from '@supabase/supabase-js'
import { config } from '../config.ts'

// ONE shared connection to Supabase for the whole app.
// supabase-js keeps the login session in the browser's storage and
// refreshes it automatically, so Grandma stays signed in.
export const supabase = createClient(config.supabaseUrl, config.supabasePublishableKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false, // we handle the set-up link ourselves
  },
})

// Turn a Supabase/network error into a short, human message.
export function errorMessage(error: unknown): string {
  if (!error) return 'Something went wrong'
  if (typeof error === 'string') return error
  if (error instanceof Error) return error.message
  const maybe = error as { message?: string; error?: string }
  return maybe.message ?? maybe.error ?? 'Something went wrong'
}

// Call one of our Edge Functions and return its JSON (or throw a clear error).
export async function callFunction<T>(name: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body })
  if (error) {
    // The function's own { error: "..." } message is more useful than the generic one.
    let message = errorMessage(error)
    const context = (error as { context?: Response }).context
    if (context && typeof context.json === 'function') {
      try {
        const payload = await context.json()
        if (typeof payload?.error === 'string') message = payload.error
      } catch {
        // not JSON — keep the generic message
      }
    }
    throw new Error(message)
  }
  return data as T
}
