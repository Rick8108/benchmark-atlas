import { AnalysisSettingsEditor } from '@/components/settings/analysis-settings-editor'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useApp } from '@/lib/app-context'

export function AnalysisSetupDialog() {
  const { analysisSettings } = useApp()
  const open = Boolean(analysisSettings && !analysisSettings.configured)
  if (!analysisSettings) return null

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent
        role="alertdialog"
        showCloseButton={false}
        className="max-h-[90vh] overflow-y-auto sm:max-w-[720px]"
        onEscapeKeyDown={(event) => event.preventDefault()}
        onPointerDownOutside={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <p className="eyebrow">Atlas Analysis · Setup</p>
          <DialogTitle>先配置综合指数的公式</DialogTitle>
          <DialogDescription>
            系统已经填好一份推荐配比。你可以直接保存，也可以按自己的偏好调整各榜权重、计分方式和缺失成绩的处理方式；之后随时能在「设置」里修改。
          </DialogDescription>
        </DialogHeader>
        <AnalysisSettingsEditor
          payload={analysisSettings}
          submitLabel="保存并开始"
        />
      </DialogContent>
    </Dialog>
  )
}
