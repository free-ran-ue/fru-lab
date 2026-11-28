import i18n from 'i18next'
import { initReactI18next, useTranslation } from 'react-i18next'
import { resources } from './resources'

export type Lang = 'en' | 'zh-TW'
export const LANGS: { id: Lang; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'zh-TW', label: '中文' },
]

const STORAGE_KEY = 'frulab-lang'

// the saved choice, else the browser's language (any Chinese is zh-TW),
// else English
function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'en' || saved === 'zh-TW') return saved
  } catch { /* private mode */ }
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh-TW' : 'en'
}

const lng = initialLang()
document.documentElement.lang = lng

void i18n.use(initReactI18next).init({
  resources,
  lng,
  fallbackLng: 'en',
  defaultNS: 'common',
  ns: Object.keys(resources.en),
  // React escapes already
  interpolation: { escapeValue: false },
  returnNull: false,
})

// useLang is the current language and a setter that switches the whole UI
// and remembers the choice.
export function useLang(): [Lang, (l: Lang) => void] {
  const { i18n: inst } = useTranslation()
  const set = (l: Lang) => {
    try { localStorage.setItem(STORAGE_KEY, l) } catch { /* private mode */ }
    document.documentElement.lang = l
    void inst.changeLanguage(l)
  }
  return [(inst.resolvedLanguage as Lang) ?? 'en', set]
}

export default i18n
