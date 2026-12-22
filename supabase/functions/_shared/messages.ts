// Notification wording, per language.
//
// RULES: friendly; never includes a reading value or any health detail
// (notifications can appear on a locked screen); never medical advice.
//
// Tshivenda: only VERIFIED translations go here. `null` means "not yet
// translated" and the English text is used instead. Ask a fluent speaker
// to fill these in (they mirror src/i18n/locales/*/patient.json).

type Language = 'en' | 've'
type MessageKey = 'reminderTitle' | 'reminderBody' | 'repeatBody' | 'manualBody' | 'snooze' | 'open'

const MESSAGES: Record<Language, Record<MessageKey, string | null>> = {
  en: {
    reminderTitle: 'Time for your reading',
    reminderBody: 'Good {{dayPart}}! It is time for your {{slot}} reading.',
    repeatBody: 'Just a reminder: please record your {{slot}} reading when you can.',
    manualBody: 'Your family is reminding you to record your reading.',
    snooze: 'Remind me later',
    open: 'Open',
  },
  ve: {
    reminderTitle: null,
    reminderBody: null,
    repeatBody: null,
    manualBody: null,
    snooze: null,
    open: null,
  },
}

const SLOT_NAMES: Record<Language, Record<string, string | null>> = {
  en: {
    'before-breakfast': 'before breakfast',
    'after-breakfast': 'after breakfast',
    'before-lunch': 'before lunch',
    'after-lunch': 'after lunch',
    'before-dinner': 'before dinner',
    'after-dinner': 'after dinner',
  },
  ve: {},
}

const DAY_PARTS: Record<Language, Record<'morning' | 'afternoon' | 'evening', string | null>> = {
  en: { morning: 'morning', afternoon: 'afternoon', evening: 'evening' },
  ve: { morning: null, afternoon: null, evening: null },
}

function pickLanguage(language: string): Language {
  return language === 've' ? 've' : 'en'
}

export function message(language: string, key: MessageKey, values: Record<string, string> = {}): string {
  const lang = pickLanguage(language)
  const template = MESSAGES[lang][key] ?? MESSAGES.en[key] ?? ''
  return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => values[name] ?? '')
}

export function slotName(language: string, measurementType: string, meal: string): string {
  const key = `${measurementType}-${meal}`
  const lang = pickLanguage(language)
  return SLOT_NAMES[lang][key] ?? SLOT_NAMES.en[key] ?? key
}

export function dayPart(language: string, hour: number): string {
  const part = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'
  const lang = pickLanguage(language)
  return DAY_PARTS[lang][part] ?? DAY_PARTS.en[part] ?? part
}
