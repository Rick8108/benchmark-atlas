import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

export type Locale = 'zh' | 'en'

const STORAGE_KEY = 'atlas-locale'

function normalizeLocale(value: string | null | undefined): Locale | null {
  if (!value) return null
  const lower = value.toLowerCase()
  if (lower.startsWith('zh')) return 'zh'
  if (lower.startsWith('en')) return 'en'
  return null
}

export function detectLocale(): Locale {
  if (typeof window === 'undefined') return 'zh'
  try {
    const stored = normalizeLocale(localStorage.getItem(STORAGE_KEY))
    if (stored) return stored
  } catch {
    // ignore storage errors
  }
  return normalizeLocale(navigator.language) ?? 'zh'
}

/** Current locale for non-React helpers (formatting, API headers, fallbacks). */
export function currentLocale(): Locale {
  try {
    const stored = normalizeLocale(localStorage.getItem(STORAGE_KEY))
    if (stored) return stored
  } catch {
    // ignore storage errors
  }
  if (typeof navigator !== 'undefined') return normalizeLocale(navigator.language) ?? 'zh'
  return 'zh'
}

export function tr(zh: string, en: string, locale: Locale = currentLocale()): string {
  return locale === 'en' ? en : zh
}

/** Pick the right option for the active locale. */
export function pick<T>(zh: T, en: T, locale: Locale = currentLocale()): T {
  return locale === 'en' ? en : zh
}

export function acceptLanguage(locale: Locale = currentLocale()): string {
  return locale === 'en' ? 'en-US,en;q=0.9' : 'zh-CN,zh;q=0.9'
}

interface I18nContextValue {
  locale: Locale
  setLocale: (next: Locale) => void
  toggleLocale: () => void
  t: (zh: string, en: string) => string
}

const I18nContext = createContext<I18nContextValue | null>(null)

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => detectLocale())

  useEffect(() => {
    document.documentElement.lang = locale === 'en' ? 'en' : 'zh-CN'
  }, [locale])

  const setLocale = useCallback((next: Locale) => {
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // ignore storage errors
    }
    setLocaleState(next)
  }, [])

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const next: Locale = prev === 'zh' ? 'en' : 'zh'
      try {
        localStorage.setItem(STORAGE_KEY, next)
      } catch {
        // ignore storage errors
      }
      return next
    })
  }, [])

  const t = useCallback((zh: string, en: string) => (locale === 'en' ? en : zh), [locale])

  const value = useMemo<I18nContextValue>(
    () => ({ locale, setLocale, toggleLocale, t }),
    [locale, setLocale, toggleLocale, t],
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used inside LocaleProvider')
  return ctx
}
