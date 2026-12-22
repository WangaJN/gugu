// Small helpers shared by every Edge Function.
// (CORS — the browser's cross-site permission check — is handled for us by
// the withSupabase wrapper from @supabase/server.)

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

// A friendly error for the app, without leaking internal details.
export function fail(message: string, status = 400): Response {
  return json({ error: message }, status)
}

// Read a JSON body safely (an invalid body becomes {}).
export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json()
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}
