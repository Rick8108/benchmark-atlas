import { Monitor, Moon, Sun } from 'lucide-react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { useTheme, type Theme } from '@/hooks/use-theme'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

const OPTIONS: { value: Theme; label: string; labelEn: string; shortZh: string; shortEn: string; icon: typeof Sun }[] = [
  { value: 'light', label: '浅色外观', labelEn: 'Light', shortZh: '浅色', shortEn: 'Light', icon: Sun },
  { value: 'dark', label: '深色外观', labelEn: 'Dark', shortZh: '深色', shortEn: 'Dark', icon: Moon },
  { value: 'system', label: '跟随系统', labelEn: 'System', shortZh: '系统', shortEn: 'Auto', icon: Monitor },
]

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme()
  const { t, locale } = useI18n()
  return (
    <ToggleGroup
      type="single"
      value={theme}
      onValueChange={(value) => {
        if (value) setTheme(value as Theme)
      }}
      className={cn('w-full justify-between', className)}
      aria-label={t('外观', 'Appearance')}
    >
      {OPTIONS.map((option) => {
        const optionLabel = locale === 'en' ? option.labelEn : option.label
        return (
          <ToggleGroupItem
            key={option.value}
            value={option.value}
            aria-label={optionLabel}
            className="flex-1 px-2"
          >
            <option.icon />
            <span className="text-[11.5px]">{locale === 'en' ? option.shortEn : option.shortZh}</span>
          </ToggleGroupItem>
        )
      })}
    </ToggleGroup>
  )
}

export function ThemeMenu({ className }: { className?: string }) {
  const { theme, resolvedTheme, setTheme } = useTheme()
  const { t, locale } = useI18n()
  const CurrentIcon = resolvedTheme === 'dark' ? Moon : Sun
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn('size-9 rounded-xl', className)}
          aria-label={t('切换外观', 'Switch appearance')}
        >
          <CurrentIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuLabel>{t('外观', 'Appearance')}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme} onValueChange={(value) => setTheme(value as Theme)}>
          {OPTIONS.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={option.value}>
              <option.icon className="text-muted-foreground" />
              {locale === 'en' ? option.labelEn : option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
