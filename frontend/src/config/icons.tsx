import {
  BrainCircuit,
  Briefcase,
  Circle,
  Code2,
  Cpu,
  Database,
  Gauge,
  GitCompareArrows,
  LayoutDashboard,
  Palette,
  Settings,
  Trophy,
  Workflow,
  type LucideIcon,
} from 'lucide-react'

export const ICONS: Record<string, LucideIcon> = {
  LayoutDashboard,
  Trophy,
  Cpu,
  GitCompareArrows,
  Database,
  Gauge,
  BrainCircuit,
  Code2,
  Workflow,
  Palette,
  Briefcase,
  Settings,
  Circle,
}

export function resolveIcon(name: string | undefined | null): LucideIcon {
  if (!name) return Circle
  return ICONS[name] ?? Circle
}
