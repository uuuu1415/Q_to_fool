import { useSetup } from './features/setup/state'
import { requestLeave } from './app/leave'
import { registerAppCommands } from './app/commands'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { registerUiPlugin } from './features/plugins/uiRegistry'
import { compactHome } from './features/plugins/compactHome'
import { flush, initialize, requestRefresh } from './app/persistence'
import { desktop } from './services/desktop'
import { installDesktopMenuPolicy } from './services/contextMenu'
import './styles/base.css'
import './styles/layout.css'
import './styles/dialogs.css'
import './styles/agent.css'
import './styles/banks.css'
import './styles/setup.css'
import './styles/select.css'

async function boot() {
  if (desktop) {
    installDesktopMenuPolicy()
    for (const event of ['dragover', 'drop']) {
      window.addEventListener(event, (e) => e.preventDefault())
    }
    window.addEventListener('keydown', (e) => {
      if (e.key === 'F5' || (e.ctrlKey && e.key.toLowerCase() === 'r')) {
        e.preventDefault()
        if (!e.repeat) void requestRefresh()
      }
    })
  }
  registerAppCommands()
  registerUiPlugin(compactHome)
  await desktop?.onCloseRequested(async (event) => {
    event.preventDefault()
    if (useSetup.getState().busy) return
    await requestLeave('close', flush, () => desktop?.destroy())
  })
  createRoot(document.getElementById('root')!).render(<App />)
  await initialize()
}
void boot()
