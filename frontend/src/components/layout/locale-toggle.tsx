import { Check, Globe } from 'lucide-react'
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
import { useI18n, type Locale } from '@/lib/i18n'
import { cn } from '@/lib/utils'

const OPTIONS: { value: Locale; label: string; short: string }[] = [
  { value: 'zh', label: '简体中文', short: '中文' },
  { value: 'en', label: 'English', short: 'EN' },
]

export function LocaleToggle({ className }: { className?: string }) {
  const { locale, setLocale, t } = useI18n()
  return (
    <ToggleGroup
      type="single"
      value={locale}
      onValueChange={(value) => {
        if (value) setLocale(value as Locale)
      }}
      className={cn('w-full justify-between', className)}
      aria-label={t('语言', 'Language')}
    >
      {OPTIONS.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          aria-label={option.label}
          className="flex-1 gap-1.5 px-2"
        >
          <Globe className="size-3.5" />
          <span className="text-[11.5px]">{option.short}</span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

export function LocaleMenu({ className }: { className?: string }) {
  const { locale, setLocale, t } = useI18n()
  const current = OPTIONS.find((option) => option.value === locale) ?? OPTIONS[0]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={cn('h-9 gap-1.5 rounded-full px-2.5 text-[11.5px] font-semibold', className)}
          aria-label={t('切换语言', 'Switch language')}
        >
          <Globe className="size-4" />
          <span>{current.short}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuLabel>{t('语言', 'Language')}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={locale} onValueChange={(value) => setLocale(value as Locale)}>
          {OPTIONS.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={option.value}>
              {option.label}
              {option.value === locale && <Check className="ml-auto size-3.5 text-muted-foreground" />}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
