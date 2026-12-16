import { currentLocale, pick, type Locale } from './i18n'

const formatters: Record<Locale, Intl.NumberFormat> = {
  zh: new Intl.NumberFormat('zh-CN'),
  en: new Intl.NumberFormat('en-US'),
}

export function formatInt(value: number): string {
  return formatters[currentLocale()].format(Math.round(value))
}

export function trimDecimal(value: number, digits: number): string {
  return value.toFixed(digits).replace(/\.?0+$/, '')
}

/** Format a capability score according to the benchmark unit. */
export function formatScore(score: number | null | undefined, unit: string): string {
  if (score == null || !Number.isFinite(score)) return '—'
  switch (unit) {
    case 'ECI':
      return score.toFixed(2)
    case '%':
      return `${score.toFixed(1)}%`
    case '分':
    case 'pts':
      return score.toFixed(2)
    case 'Elo':
      return Math.round(score).toString()
    default:
      return score.toFixed(2)
  }
}

export function formatScoreNumber(score: number | null | undefined, unit: string): string {
  if (score == null || !Number.isFinite(score)) return '—'
  switch (unit) {
    case 'ECI':
      return score.toFixed(2)
    case '%':
      return score.toFixed(1)
    case '分':
    case 'pts':
      return score.toFixed(2)
    default:
      return trimDecimal(score, 2)
  }
}

export function formatSigned(value: number | null | undefined, digits = 2): string {
  if (value == null || !Number.isFinite(value)) return '—'
  const abs = Math.abs(value)
  const body = abs >= 10 ? abs.toFixed(Math.max(0, digits - 1)) : abs.toFixed(digits)
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return `${sign}${body}`
}

/** Format a USD amount compactly while preserving tiny per-task costs. */
export function formatUsd(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—'
  const abs = Math.abs(value)
  if (abs === 0) return '$0'
  if (abs >= 1_000_000_000) return `$${trimDecimal(abs / 1_000_000_000, 2)}B`
  if (abs >= 1_000_000) return `$${trimDecimal(abs / 1_000_000, 1)}M`
  if (abs >= 10_000) return `$${trimDecimal(abs / 1_000, 1)}K`
  if (abs >= 1) return `$${abs.toFixed(2)}`
  if (abs >= 0.1) return `$${abs.toFixed(2)}`
  if (abs >= 0.01) return `$${trimDecimal(abs, 3)}`
  return `$${trimDecimal(abs, 4)}`
}

/** Compact scale: Chinese units (万/亿) on zh, K/M/B on en. */
export function formatCompact(value: number | null | undefined, digits = 2, locale: Locale = currentLocale()): string {
  if (value == null || !Number.isFinite(value)) return '—'
  if (locale === 'en') return formatCompactEn(value)
  const abs = Math.abs(value)
  const sign = value < 0 ? '−' : ''
  if (abs >= 1e16) return `${sign}${trimDecimal(abs / 1e15, 2)} 千万亿`
  if (abs >= 1e15) return `${sign}${trimDecimal(abs / 1e15, digits)} 千万亿`
  if (abs >= 1e12) return `${sign}${trimDecimal(abs / 1e12, abs / 1e12 >= 100 ? 1 : digits)} 万亿`
  if (abs >= 1e8) return `${sign}${trimDecimal(abs / 1e8, abs / 1e8 >= 100 ? 1 : digits)} 亿`
  if (abs >= 1e4) return `${sign}${trimDecimal(abs / 1e4, abs / 1e4 >= 100 ? 1 : digits)} 万`
  if (abs >= 1000) return `${sign}${formatInt(abs)}`
  return `${sign}${trimDecimal(abs, 2)}`
}

/** Backwards-compatible alias: now locale-aware. */
export function formatCompactZh(value: number | null | undefined, digits = 2): string {
  return formatCompact(value, digits)
}

/** Compact English scale used for token-per-task style numbers. */
export function formatCompactEn(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—'
  const abs = Math.abs(value)
  if (abs >= 1e12) return `${trimDecimal(value / 1e12, 2)}T`
  if (abs >= 1e9) return `${trimDecimal(value / 1e9, 2)}B`
  if (abs >= 1e6) return `${trimDecimal(value / 1e6, 2)}M`
  if (abs >= 1e3) return `${trimDecimal(value / 1e3, 1)}K`
  return trimDecimal(value, 0)
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return '—'
  if (seconds < 1) return `${Math.round(seconds * 1000)}ms`
  if (seconds < 60) return `${trimDecimal(seconds, 1)}s`
  if (seconds < 3600) {
    const m = Math.floor(seconds / 60)
    const s = Math.round(seconds % 60)
    return s > 0 ? `${m}m ${s}s` : `${m}m`
  }
  const h = Math.floor(seconds / 3600)
  const m = Math.round((seconds % 3600) / 60)
  return m > 0 ? `${h}h ${m}m` : `${h}h`
}

export function formatMs(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return '—'
  if (ms < 1000) return `${Math.round(ms)} ms`
  return `${trimDecimal(ms / 1000, ms < 10000 ? 2 : 1)} s`
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value.slice(0, 10)
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}.${m}.${d}`
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${formatDate(value)} ${hh}:${mm}`
}

export function timeAgo(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const diff = Date.now() - date.getTime()
  const future = diff < 0
  const abs = Math.abs(diff)
  const minute = 60_000
  const hour = 60 * minute
  const day = 24 * hour
  const en = currentLocale() === 'en'
  if (abs < 45_000) {
    return future ? pick('即将', 'in a moment', currentLocale()) : pick('刚刚', 'just now', currentLocale())
  }
  let body: string
  if (abs < hour) {
    const n = Math.round(abs / minute)
    body = en ? `${n} min` : `${n} 分钟`
  } else if (abs < day) {
    const n = Math.round(abs / hour)
    body = en ? `${n} hr` : `${n} 小时`
  } else if (abs < 30 * day) {
    const n = Math.round(abs / day)
    body = en ? `${n} d` : `${n} 天`
  } else {
    return formatDate(value)
  }
  return future
    ? pick(`${body}后`, `in ${body}`, currentLocale())
    : pick(`${body}前`, `${body} ago`, currentLocale())
}

export function formatMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '—'
  if (minutes < 60) return pick(`${minutes} 分钟`, `${minutes} min`, currentLocale())
  const h = Math.floor(minutes / 60)
  const m = Math.round(minutes % 60)
  return m > 0
    ? pick(`${h} 小时 ${m} 分钟`, `${h} h ${m} min`, currentLocale())
    : pick(`${h} 小时`, `${h} h`, currentLocale())
}

export function formatRank(rank: number): string {
  return `#${rank}`
}

export function hashString(input: string): number {
  let hash = 0
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0
  }
  return Math.abs(hash)
}

export function accentIndex(input: string, modulo = 6): number {
  return hashString(input) % modulo
}

/** Up to two-letter monogram used in avatars. */
export function monogram(name: string): string {
  const cleaned = name.replace(/^(claude|gpt|gemini|deepseek|google|meta|z\.ai|kimi|qwen|glm)[\s\-_.]*/i, '').trim()
  const source = cleaned || name
  const latin = source.match(/[A-Za-z0-9]+/g)
  if (latin && latin.length > 0) {
    const first = latin[0]
    if (latin.length > 1) return (first[0] + latin[1][0]).toUpperCase()
    return first.slice(0, 2).toUpperCase()
  }
  const cjk = source.replace(/[^\u4e00-\u9fff]/g, '')
  return cjk.slice(0, 2) || '·'
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
