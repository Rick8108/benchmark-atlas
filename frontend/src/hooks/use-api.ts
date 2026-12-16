import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '@/lib/app-context'
import { tr, useI18n } from '@/lib/i18n'

interface ApiState<T> {
  data: T | null
  loading: boolean
  error: string | null
}

/**
 * Small data-fetching hook wired to the global snapshot version. Every successful
 * background sync bumps `dataVersion`, which refreshes active views automatically.
 */
export function useApiData<T>(loader: () => Promise<T>, deps: unknown[] = []) {
  const { dataVersion } = useApp()
  const { locale } = useI18n()
  const [state, setState] = useState<ApiState<T>>({ data: null, loading: true, error: null })
  const [tick, setTick] = useState(0)
  const loaderRef = useRef(loader)
  loaderRef.current = loader

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      setState((prev) => ({ ...prev, loading: prev.data == null, error: null }))
      try {
        const data = await loaderRef.current()
        if (!cancelled) setState({ data, loading: false, error: null })
      } catch (error) {
        if (!cancelled) {
          const message = error instanceof Error ? error.message : tr('加载失败', 'Failed to load')
          setState((prev) => ({ ...prev, loading: false, error: message }))
        }
      }
    }
    void run()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataVersion, locale, tick, ...deps])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { ...state, reload }
}
