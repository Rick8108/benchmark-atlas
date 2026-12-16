import { acceptLanguage, tr } from './i18n'
import type {
  AnalysisSettings,
  AnalysisSettingsPayload,
  BenchmarkData,
  BenchmarksPayload,
  MetaPayload,
  ModelProfile,
  ModelsPayload,
  OverviewPayload,
  SourcesPayload,
  StatusPayload,
} from './types'

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        'Accept-Language': acceptLanguage(),
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
    })
  } catch {
    throw new ApiError(
      tr(
        '无法连接到 Atlas 后端，请确认 Rust 服务已启动。',
        'Unable to reach the Atlas backend. Make sure the Rust service is running.',
      ),
      0,
    )
  }
  const text = await response.text()
  let payload: unknown = null
  if (text) {
    try {
      payload = JSON.parse(text)
    } catch {
      payload = null
    }
  }
  if (!response.ok) {
    const message =
      payload && typeof payload === 'object' && 'error' in payload
        ? String((payload as { error: unknown }).error)
        : tr(`请求失败（HTTP ${response.status}）`, `Request failed (HTTP ${response.status})`)
    throw new ApiError(message, response.status)
  }
  return payload as T
}

export interface SyncActionResponse {
  accepted: boolean
  message: string
}

export const api = {
  getMeta: () => request<MetaPayload>('/meta'),
  getStatus: () => request<StatusPayload>('/status'),
  getOverview: () => request<OverviewPayload>('/overview'),
  getBenchmarks: () => request<BenchmarksPayload>('/benchmarks'),
  getBenchmark: (id: string) => request<BenchmarkData>(`/benchmarks/${encodeURIComponent(id)}`),
  getModels: () => request<ModelsPayload>('/models'),
  getModel: (id: string) => request<ModelProfile>(`/models/${encodeURIComponent(id)}`),
  getSources: () => request<SourcesPayload>('/sources'),
  getAnalysisSettings: () => request<AnalysisSettingsPayload>('/settings/analysis'),
  saveAnalysisSettings: (settings: AnalysisSettings) =>
    request<AnalysisSettingsPayload>('/settings/analysis', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),
  syncAll: () => request<SyncActionResponse>('/sync', { method: 'POST' }),
  syncSource: (id: string) =>
    request<SyncActionResponse>(`/sources/${encodeURIComponent(id)}/sync`, { method: 'POST' }),
}

export const SNAPSHOT_EXPORT_URL = '/api/export'
