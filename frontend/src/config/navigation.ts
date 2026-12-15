export interface NavItem {
  to: string
  label: string
  icon: string
  description: string
  end?: boolean
  badge?: 'benchmarks' | 'models'
}

export interface NavSection {
  label: string
  items: NavItem[]
}

export const NAV_SECTIONS: NavSection[] = [
  {
    label: '观测',
    items: [
      {
        to: '/',
        label: '总览',
        icon: 'LayoutDashboard',
        description: '能力前沿、焦点模型与生态信号',
        end: true,
      },
      {
        to: '/leaderboards',
        label: '榜单库',
        icon: 'Trophy',
        description: '逐榜查看排名、成本与配置',
        badge: 'benchmarks',
      },
      {
        to: '/models',
        label: '模型库',
        icon: 'Cpu',
        description: '模型档案与跨榜成绩',
        badge: 'models',
      },
      {
        to: '/compare',
        label: '模型对比',
        icon: 'GitCompareArrows',
        description: '并排比较 2–4 个模型的能力轮廓',
      },
    ],
  },
  {
    label: '系统',
    items: [
      {
        to: '/sources',
        label: '数据源',
        icon: 'Database',
        description: '抓取状态、策略与同步日志',
      },
      {
        to: '/settings',
        label: '设置',
        icon: 'Settings',
        description: '综合指数权重、计分与缺失处理',
      },
    ],
  },
]

export interface PageCopy {
  eyebrow: string
  title: string
  description: string
}

export const PAGE_COPY: Record<string, PageCopy> = {
  '/': {
    eyebrow: 'LIVE INTELLIGENCE',
    title: '模型能力观测站',
    description: '把散落在全球的公开评测榜单收进一块画布：统一模型身份、对齐分数与成本，持续、主动地刷新。',
  },
  '/leaderboards': {
    eyebrow: 'LEADERBOARDS',
    title: '榜单库',
    description: '逐个榜单查看完整排名、单题成本、耗时与 Harness 配置；所有数值均实时来自公开来源。',
  },
  '/models': {
    eyebrow: 'MODEL DIRECTORY',
    title: '模型库',
    description: '跨榜单对齐后的模型档案：谁在领跑、覆盖多少评测、相对榜首的位置，一眼看清。',
  },
  '/compare': {
    eyebrow: 'HEAD TO HEAD',
    title: '模型对比',
    description: '把至多四个模型放到同一张坐标系里：能力轮廓、逐项成绩与领先项一次对齐。',
  },
  '/sources': {
    eyebrow: 'DATA PIPELINE',
    title: '数据源',
    description: 'Atlas 主动抓取与调度的控制台：查看每个来源的健康度、抓取策略、手动触发同步与历史日志。',
  },
  '/settings': {
    eyebrow: 'SETTINGS',
    title: '设置',
    description: '',
  },
}

export const APP_TITLE_SUFFIX = 'Atlas'
