import type { Locale } from '@/lib/i18n'

export interface NavItem {
  to: string
  label: string
  labelEn: string
  icon: string
  description: string
  descriptionEn: string
  end?: boolean
  badge?: 'benchmarks' | 'models'
}

export interface NavSection {
  label: string
  labelEn: string
  items: NavItem[]
}

export interface LocalizedNavItem {
  to: string
  label: string
  icon: string
  description: string
  end?: boolean
  badge?: 'benchmarks' | 'models'
}

export interface LocalizedNavSection {
  label: string
  items: LocalizedNavItem[]
}

export const NAV_SECTIONS: NavSection[] = [
  {
    label: '观测',
    labelEn: 'Observe',
    items: [
      {
        to: '/',
        label: '总览',
        labelEn: 'Overview',
        icon: 'LayoutDashboard',
        description: '能力前沿、焦点模型与生态信号',
        descriptionEn: 'Capability frontier, spotlight models and ecosystem signals',
        end: true,
      },
      {
        to: '/leaderboards',
        label: '榜单库',
        labelEn: 'Leaderboards',
        icon: 'Trophy',
        description: '逐榜查看排名、成本与配置',
        descriptionEn: 'Rankings, cost and harness configuration by benchmark',
        badge: 'benchmarks',
      },
      {
        to: '/models',
        label: '模型库',
        labelEn: 'Models',
        icon: 'Cpu',
        description: '模型档案与跨榜成绩',
        descriptionEn: 'Model profiles and cross-benchmark results',
        badge: 'models',
      },
      {
        to: '/compare',
        label: '模型对比',
        labelEn: 'Compare',
        icon: 'GitCompareArrows',
        description: '并排比较 2–4 个模型的能力轮廓',
        descriptionEn: 'Compare 2–4 models side by side',
      },
    ],
  },
  {
    label: '系统',
    labelEn: 'System',
    items: [
      {
        to: '/sources',
        label: '数据源',
        labelEn: 'Sources',
        icon: 'Database',
        description: '抓取状态、策略与同步日志',
        descriptionEn: 'Fetch health, policies and sync history',
      },
      {
        to: '/settings',
        label: '设置',
        labelEn: 'Settings',
        icon: 'Settings',
        description: '综合指数权重、计分与缺失处理',
        descriptionEn: 'Composite weights, scoring and missing-score handling',
      },
    ],
  },
]

export function localizedNav(locale: Locale): LocalizedNavSection[] {
  return NAV_SECTIONS.map((section) => ({
    label: locale === 'en' ? section.labelEn : section.label,
    items: section.items.map((item) => ({
      to: item.to,
      label: locale === 'en' ? item.labelEn : item.label,
      icon: item.icon,
      description: locale === 'en' ? item.descriptionEn : item.description,
      end: item.end,
      badge: item.badge,
    })),
  }))
}

export interface PageCopy {
  eyebrow: string
  title: string
  description: string
}

interface BilingualPageCopy {
  eyebrow: string
  title: string
  titleEn: string
  description: string
  descriptionEn: string
}

export const PAGE_COPY: Record<string, BilingualPageCopy> = {
  '/': {
    eyebrow: 'LIVE INTELLIGENCE',
    title: '模型能力观测站',
    titleEn: 'Model Capability Observatory',
    description: '把散落在全球的公开评测榜单收进一块画布：统一模型身份、对齐分数与成本，持续、主动地刷新。',
    descriptionEn:
      'Every public evaluation leaderboard on one canvas: unified model identities, aligned scores and costs, refreshed continuously.',
  },
  '/leaderboards': {
    eyebrow: 'LEADERBOARDS',
    title: '榜单库',
    titleEn: 'Leaderboards',
    description: '逐个榜单查看完整排名、单题成本、耗时与 Harness 配置；所有数值均实时来自公开来源。',
    descriptionEn:
      'Inspect full rankings, per-task cost, latency and harness configuration for each benchmark, sourced live from public publishers.',
  },
  '/models': {
    eyebrow: 'MODEL DIRECTORY',
    title: '模型库',
    titleEn: 'Models',
    description: '跨榜单对齐后的模型档案：谁在领跑、覆盖多少评测、相对榜首的位置，一眼看清。',
    descriptionEn:
      'Cross-benchmark model profiles: see who leads, how many evaluations they cover and where they sit relative to the top.',
  },
  '/compare': {
    eyebrow: 'HEAD TO HEAD',
    title: '模型对比',
    titleEn: 'Compare',
    description: '把至多四个模型放到同一张坐标系里：能力轮廓、逐项成绩与领先项一次对齐。',
    descriptionEn:
      'Put up to four models on the same coordinate system: capability shape, benchmark scores and head-to-head wins in one view.',
  },
  '/sources': {
    eyebrow: 'DATA PIPELINE',
    title: '数据源',
    titleEn: 'Sources',
    description: 'Atlas 主动抓取与调度的控制台：查看每个来源的健康度、抓取策略、手动触发同步与历史日志。',
    descriptionEn:
      'Atlas ingest and orchestration console: monitor source health, fetch policies, trigger syncs and inspect run history.',
  },
  '/settings': {
    eyebrow: 'SETTINGS',
    title: '设置',
    titleEn: 'Settings',
    description: '',
    descriptionEn: '',
  },
}

export function getPageCopy(pathname: string, locale: Locale): PageCopy | null {
  const entry = PAGE_COPY[pathname]
  if (!entry) return null
  return {
    eyebrow: entry.eyebrow,
    title: locale === 'en' ? entry.titleEn : entry.title,
    description: locale === 'en' ? entry.descriptionEn : entry.description,
  }
}

export const APP_TITLE_SUFFIX = 'Atlas'
