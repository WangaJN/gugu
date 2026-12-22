// Internationalisation (i18n) set-up for Grandma's app.
//
// Components never contain the words themselves — they ask for a KEY:
//   t('home.record')  ->  "Record blood sugar"  (or the Tshivenda text)
// The words live in JSON files (src/i18n/locales), one per language, so a
// translator can work on them without touching any code.

import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import type { Language } from '../types.ts'
import en from './locales/en/patient.json'
import ve from './locales/ve/patient.json'

export const LANGUAGE_STORAGE_KEY = 'gugu.language'
export const DEFAULT_LANGUAGE: Language = 've' // decision D8
export const LANGUAGES: { code: Language; name: string }[] = [
  { code: 've', name: 'Tshivenda' },
  { code: 'en', name: 'English' },
]

export function storedLanguage(): Language {
  const saved = typeof localStorage === 'undefined' ? null : localStorage.getItem(LANGUAGE_STORAGE_KEY)
  return saved === 'en' || saved === 've' ? saved : DEFAULT_LANGUAGE
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { patient: en },
    ve: { patient: ve },
  },
  lng: storedLanguage(),
  fallbackLng: 'en', // a missing Tshivenda key shows English, never a blank
  ns: ['patient'],
  defaultNS: 'patient',
  interpolation: { escapeValue: false }, // React already escapes text safely
  returnEmptyString: false,
  returnNull: false,
})

// Change language, remember it on this phone, and tell screen readers.
export function setLanguage(language: Language) {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, language)
  document.documentElement.lang = language
  void i18n.changeLanguage(language)
}

document.documentElement.lang = i18n.language

export default i18n
