// Display helpers for the (English) dashboard.

import { getLocalParts } from '../lib/time.ts'
import type { Reading } from '../types.ts'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function formatDate(iso: string, timeZone: string): string {
  const p = getLocalParts(new Date(iso), timeZone)
  return `${p.day} ${MONTHS[p.month - 1]} ${p.year}`
}

export function formatDateTime(iso: string | null | undefined, timeZone: string): string {
  if (!iso) return '—'
  const p = getLocalParts(new Date(iso), timeZone)
  return `${p.day} ${MONTHS[p.month - 1]} ${p.year}, ${p.timeText}`
}

export function formatDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}

// "3 minutes ago", "2 hours ago", "4 days ago"
export function timeAgo(iso: string | null | undefined, now = new Date()): string {
  if (!iso) return 'never'
  const minutes = Math.round((now.getTime() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} h ago`
  return `${Math.round(hours / 24)} days ago`
}

export const MEASUREMENT_LABEL = { before: 'Before meal', after: 'After meal' } as const
export const SOURCE_LABEL: Record<Reading['source'], string> = {
  app: 'Grandma (app)',
  caregiver: 'Caregiver',
  historical_import: 'Historical (paper)',
}
export const MEAL_LABEL: Record<string, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', other: 'Other' }

export function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
