import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import '@fontsource-variable/noto-sans-sc'
import './index.css'
import App from './App'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AppProvider } from '@/lib/app-context'
import { LocaleProvider } from '@/lib/i18n'
import { ThemeProvider } from '@/hooks/use-theme'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LocaleProvider>
      <ThemeProvider>
        <BrowserRouter>
          <AppProvider>
            <TooltipProvider>
              <App />
            </TooltipProvider>
          </AppProvider>
        </BrowserRouter>
      </ThemeProvider>
    </LocaleProvider>
  </StrictMode>,
)
