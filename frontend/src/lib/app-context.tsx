import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { api, SNAPSHOT_EXPORT_URL } from './api'
import { tr, useI18n } from './i18n'
import type {
  AnalysisSettings,
  AnalysisSettingsPayload,
  MetaPayload,
  StatusPayload,
} from './types'

export interface ActionResult {
  ok: boolean
  message: string
}

interface AppContextValue {
  meta: MetaPayload | null
  status: StatusPayload | null
  metaError: string | null
  backendError: string | null
  /** Bumped whenever the persisted snapshot changes, so views can refetch. */
  dataVersion: number
  syncing: boolean
  actionError: string | null
  dismissActionError: () => void
  refreshStatus: () => Promise<void>
  retryBootstrap: () => Promise<void>
  syncAll: () => Promise<ActionResult>
  syncSource: (id: string) => Promise<ActionResult>
  analysisSettings: AnalysisSettingsPayload | null
  refreshAnalysisSettings: () => Promise<void>
  saveAnalysisSettings: (settings: AnalysisSettings) => Promise<ActionResult>
  exportUrl: string
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const { locale } = useI18n()
  const [meta, setMeta] = useState<MetaPayload | null>(null)
  const [metaError, setMetaError] = useState<string | null>(null)
  const [status, setStatus] = useState<StatusPayload | null>(null)
  const [backendError, setBackendError] = useState<string | null>(null)
  const [dataVersion, setDataVersion] = useState(0)
  const [analysisSettings, setAnalysisSettings] = useState<AnalysisSettingsPayload | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const metaRef = useRef<MetaPayload | null>(null)
  const lastGeneratedRef = useRef<string | null>(null)
  const wasSyncingRef = useRef(false)
  const lastLocaleRef = useRef(locale)

  metaRef.current = meta

  const loadMeta = useCallback(async () => {
    if (metaRef.current) return
    try {
      const payload = await api.getMeta()
      setMeta(payload)
      setMetaError(null)
    } catch (error) {
      setMetaError(
        error instanceof Error ? error.message : tr('读取站点配置失败', 'Failed to read site configuration'),
      )
    }
  }, [])

  const refreshStatus = useCallback(async () => {
    try {
      const payload = await api.getStatus()
      setBackendError(null)
      setStatus(payload)
    } catch (error) {
      setBackendError(
        error instanceof Error ? error.message : tr('无法连接到后端服务', 'Unable to reach the backend service'),
      )
    }
  }, [])

  const refreshAnalysisSettings = useCallback(async () => {
    try {
      const payload = await api.getAnalysisSettings()
      setAnalysisSettings(payload)
    } catch {
      // The setup dialog stays hidden until settings can be read; pages surface
      // backend errors through the boot screen instead.
    }
  }, [])

  useEffect(() => {
    void loadMeta()
    void refreshStatus()
    void refreshAnalysisSettings()
  }, [loadMeta, refreshStatus, refreshAnalysisSettings])

  // Switching language re-fetches localized configuration and bumps the view version.
  useEffect(() => {
    if (lastLocaleRef.current === locale) return
    lastLocaleRef.current = locale
    let cancelled = false
    api
      .getMeta()
      .then((payload) => {
        if (!cancelled) {
          setMeta(payload)
          setMetaError(null)
        }
      })
      .catch(() => {})
    void refreshAnalysisSettings()
    setDataVersion((version) => version + 1)
    return () => {
      cancelled = true
    }
  }, [locale, refreshAnalysisSettings])

  useEffect(() => {
    if (status?.ready && !analysisSettings) void refreshAnalysisSettings()
  }, [status?.ready, analysisSettings, refreshAnalysisSettings])

  useEffect(() => {
    const interval = !status?.ready || status?.syncing ? 1500 : 10000
    const timer = window.setInterval(() => {
      void refreshStatus()
      if (!metaRef.current) void loadMeta()
    }, interval)
    const onFocus = () => {
      void refreshStatus()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [status?.ready, status?.syncing, refreshStatus, loadMeta])

  useEffect(() => {
    if (!status) return
    const generated = status.generated_at
    const previousGenerated = lastGeneratedRef.current
    if (
      (previousGenerated && generated && generated !== previousGenerated) ||
      (wasSyncingRef.current && !status.syncing)
    ) {
      setDataVersion((v) => v + 1)
    }
    if (generated) lastGeneratedRef.current = generated
    wasSyncingRef.current = status.syncing
  }, [status])

  useEffect(() => {
    if (!actionError) return
    const timer = window.setTimeout(() => setActionError(null), 6000)
    return () => window.clearTimeout(timer)
  }, [actionError])

  const syncAll = useCallback(async (): Promise<ActionResult> => {
    try {
      const result = await api.syncAll()
      await refreshStatus()
      return { ok: true, message: result.message }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : tr('触发同步失败', 'Failed to start sync')
      setActionError(message)
      return { ok: false, message }
    }
  }, [refreshStatus])

  const syncSource = useCallback(
    async (id: string): Promise<ActionResult> => {
      try {
        const result = await api.syncSource(id)
        await refreshStatus()
        return { ok: true, message: result.message }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : tr('触发同步失败', 'Failed to start sync')
        setActionError(message)
        return { ok: false, message }
      }
    },
    [refreshStatus],
  )

  const saveAnalysisSettings = useCallback(
    async (settings: AnalysisSettings): Promise<ActionResult> => {
      try {
        const payload = await api.saveAnalysisSettings(settings)
        setAnalysisSettings(payload)
        setDataVersion((version) => version + 1)
        return { ok: true, message: tr('综合指数设置已保存', 'Composite index settings saved') }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : tr('保存设置失败', 'Failed to save settings')
        return { ok: false, message }
      }
    },
    [],
  )

  const retryBootstrap = useCallback(async () => {
    await refreshStatus()
    if (!metaRef.current) await loadMeta()
  }, [refreshStatus, loadMeta])

  const value = useMemo<AppContextValue>(
    () => ({
      meta,
      status,
      metaError,
      backendError,
      dataVersion,
      syncing: status?.syncing ?? false,
      actionError,
      dismissActionError: () => setActionError(null),
      refreshStatus,
      retryBootstrap,
      syncAll,
      syncSource,
      analysisSettings,
      refreshAnalysisSettings,
      saveAnalysisSettings,
      exportUrl: SNAPSHOT_EXPORT_URL,
    }),
    [
      meta,
      status,
      metaError,
      backendError,
      dataVersion,
      actionError,
      refreshStatus,
      retryBootstrap,
      syncAll,
      syncSource,
      analysisSettings,
      refreshAnalysisSettings,
      saveAnalysisSettings,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}
