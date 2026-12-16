import { AnalysisSettingsEditor } from '@/components/settings/analysis-settings-editor'
import { PageHeader } from '@/components/shared/page-header'
import { SectionHeading } from '@/components/shared/section-heading'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { getPageCopy } from '@/config/navigation'
import { useApp } from '@/lib/app-context'
import { useI18n } from '@/lib/i18n'

export function SettingsPage() {
  const { t, locale } = useI18n()
  const copy = getPageCopy('/settings', locale)!
  const { analysisSettings, refreshAnalysisSettings } = useApp()

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={copy.eyebrow} title={copy.title} />

      {analysisSettings ? (
        <section className="surface-raised max-w-4xl rounded-[28px] p-5 sm:p-6">
          <SectionHeading
            eyebrow="Atlas Analysis"
            title={t('综合指数公式', 'Composite Index Formula')}
            info={
              <span>
                {t(
                  '设置各精选榜的权重、计分方式、缺失成绩处理和入榜门槛。保存后会立即重新计算总览页的 Atlas Analysis。',
                  'Configure benchmark weights, scoring, missing-score handling and qualification floors. Saving immediately recomputes Atlas Analysis on the overview.',
                )}
              </span>
            }
          />
          <AnalysisSettingsEditor
            className="mt-5"
            payload={analysisSettings}
            submitLabel={t('保存设置', 'Save settings')}
          />
        </section>
      ) : (
        <section className="surface-raised max-w-4xl rounded-[28px] p-5 sm:p-6">
          <SectionHeading eyebrow="Atlas Analysis" title={t('综合指数公式', 'Composite Index Formula')} />
          <div className="mt-5 space-y-3">
            <Skeleton className="h-9 w-full rounded-xl" />
            <Skeleton className="h-9 w-full rounded-xl" />
            <Skeleton className="h-48 w-full rounded-[18px]" />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void refreshAnalysisSettings()}
              >
                {t('重新读取设置', 'Reload settings')}
              </Button>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
