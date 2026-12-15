import { Route, Routes } from 'react-router-dom'
import { AppShell } from '@/components/layout/app-shell'
import { BootScreen } from '@/components/layout/boot-screen'
import { ComparePage } from '@/pages/compare'
import { LeaderboardsPage } from '@/pages/leaderboards'
import { ModelDetailPage } from '@/pages/model-detail'
import { ModelsPage } from '@/pages/models'
import { NotFoundPage } from '@/pages/not-found'
import { OverviewPage } from '@/pages/overview'
import { SettingsPage } from '@/pages/settings'
import { SourcesPage } from '@/pages/sources'
import { useApp } from '@/lib/app-context'

export default function App() {
  const { meta, status, backendError } = useApp()

  if (backendError && !status) return <BootScreen />
  if (!meta || !status || !status.ready) return <BootScreen />

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<OverviewPage />} />
        <Route path="leaderboards" element={<LeaderboardsPage />} />
        <Route path="models" element={<ModelsPage />} />
        <Route path="models/:modelId" element={<ModelDetailPage />} />
        <Route path="compare" element={<ComparePage />} />
        <Route path="sources" element={<SourcesPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
