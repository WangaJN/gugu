import { useTranslation } from 'react-i18next'

type GreetingProps = {
  name: string
  hour: number // 0–23, in Grandma's time zone
}

function partOfDay(hour: number): 'morning' | 'afternoon' | 'evening' {
  if (hour < 12) return 'morning'
  if (hour < 17) return 'afternoon'
  return 'evening'
}

export function Greeting({ name, hour }: GreetingProps) {
  // useTranslation gives us `t`, which looks up words in the current language.
  const { t } = useTranslation()
  return <h1 className="greeting">{t(`greeting.${partOfDay(hour)}`, { name })}</h1>
}
