import { tr } from './i18n'
import type { CategoryConfig, MetaPayload } from './types'

export const FALLBACK_CATEGORY: CategoryConfig = {
  id: 'other',
  name: '其他',
  description: '',
  color: 'var(--chart-1)',
  icon: 'Circle',
}

export function findCategory(meta: MetaPayload | null | undefined, id: string | null | undefined): CategoryConfig {
  if (!id) return { ...FALLBACK_CATEGORY, name: tr('其他', 'Other') }
  return (
    meta?.categories.find((category) => category.id === id) ?? {
      ...FALLBACK_CATEGORY,
      id,
      name: id,
    }
  )
}

export function categoryOrder(meta: MetaPayload | null | undefined): string[] {
  return meta?.categories.map((category) => category.id) ?? []
}
