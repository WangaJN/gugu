// Email alerts to caregivers, via Brevo's free transactional email API.
// Optional: if BREVO_API_KEY or ALERT_SENDER_EMAIL is not set, emails are
// skipped and flags still appear on the dashboard.
//
// PRIVACY: emails never contain reading values — only "something needs
// your attention, open the dashboard".

export function emailConfigured(): boolean {
  return Boolean(Deno.env.get('BREVO_API_KEY') && Deno.env.get('ALERT_SENDER_EMAIL'))
}

export async function sendEmail(to: string[], subject: string, text: string): Promise<boolean> {
  const apiKey = Deno.env.get('BREVO_API_KEY')
  const sender = Deno.env.get('ALERT_SENDER_EMAIL')
  if (!apiKey || !sender || to.length === 0) return false

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      sender: { email: sender, name: 'Gugu Tracker' },
      to: to.map((email) => ({ email })),
      subject,
      textContent: text,
    }),
  })

  if (!response.ok) {
    console.error('Email failed', response.status, await response.text())
  }
  return response.ok
}
