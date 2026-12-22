import { useTranslation } from 'react-i18next'
import { LANGUAGES, setLanguage } from '../../i18n/index.ts'
import type { Language } from '../../types.ts'

type LanguageSwitchProps = {
  onChange?: (language: Language) => void
}

// Two big buttons, each language written in its own name, so Grandma can
// always find hers — even if the screen is currently in the other language.
export function LanguageSwitch({ onChange }: LanguageSwitchProps) {
  const { t, i18n } = useTranslation()

  return (
    <div className="language-switch" role="group" aria-label={t('language.label')}>
      {LANGUAGES.map(({ code, name }) => {
        const selected = i18n.language === code
        return (
          <button
            key={code}
            type="button"
            lang={code}
            className={selected ? 'language-switch__option is-selected' : 'language-switch__option'}
            aria-pressed={selected}
            onClick={() => {
              setLanguage(code)
              onChange?.(code)
            }}
          >
            {selected && <span aria-hidden="true">✓ </span>}
            {name}
          </button>
        )
      })}
    </div>
  )
}
