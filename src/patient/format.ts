// Date words come from the translation files (browsers often have no
// Tshivenda month or day names, so we can't rely on Intl for them).

import type { TFunction } from 'i18next'
import type { LocalParts } from '../lib/time.ts'

export function formatLongDate(t: TFunction, parts: LocalParts): string {
  return t('dates.longDate', {
    weekday: t(`dates.weekdays.${parts.weekday}`),
    day: parts.day,
    month: t(`dates.months.${parts.month}`),
  })
}
