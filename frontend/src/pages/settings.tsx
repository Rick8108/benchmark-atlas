import { AnalysisSettingsEditor } from '@/components/settings/analysis-settings-editor'
import { PageHeader } from '@/components/shared/page-header'
import { SectionHeading } from '@/components/shared/section-heading'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { PAGE_COPY } from '@/config/navigation'
import { useApp } from '@/lib/app-context'

const copy = PAGE_COPY['/settings']

export function SettingsPage() {
  const { analysisSettings, refreshAnalysisSettings } = useApp()

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={copy.eyebrow} title={copy.title} />

      {analysisSettings ? (
        <section className="surface-raised max-w-4xl rounded-[28px] p-5 sm:p-6">
          <SectionHeading
            eyebrow="Atlas Analysis"
            title="综合指数公式"
            info={
              <span>
                设置各精选榜的权重、计分方式、缺失成绩处理和入榜门槛。保存后会立即重新计算总览页的 Atlas Analysis。
              </span>
            }
          />
          <AnalysisSettingsEditor
            className="mt-5"
            payload={analysisSettings}
            submitLabel="保存设置"
          />
        </section>
      ) : (
        <section className="surface-raised max-w-4xl rounded-[28px] p-5 sm:p-6">
          <SectionHeading eyebrow="Atlas Analysis" title="综合指数公式" />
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
                重新读取设置
              </Button>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
