import { SetupForm } from '../features/setup/SetupForm'
import { Home } from '../features/home/Home'
import { Practice } from '../features/study/Practice'
import { SavedQuestions } from '../features/study/SavedQuestions'
import { PluginRegion } from '../features/plugins/PluginRegion'
import { useSetup } from '../features/setup/state'
import { BankPage } from '../features/banks/BankPage'
import type { CSSProperties } from 'react'
import { AgentChat } from '../features/agent/AgentChat'
import { LeaveDialog } from '../dialogs/LeaveDialog'
import { Preferences } from '../dialogs/Preferences'
import { Header } from '../layouts/Header'
import { Navigation } from '../layouts/Navigation'
import { pages } from '../features/study/study'
import { commands } from '../services/commands'
import { useApp } from '../stores/workspace'

export function App() {
  const { opening, ready, busy } = useSetup()
  const {
    dark,
    chat,
    panel,
    compact,
    width,
    saveWarning,
    profileWarning,
    study: { page },
  } = useApp()
  return (
    <div
      className={'app ' + (compact ? 'compact' : '')}
      data-theme={dark ? 'dark' : 'light'}
      style={{ '--navw': width + 'px' } as CSSProperties}
    >
      {!ready ? (
        <div className="workspace">
          <Header setup />
          <main className="welcome">
            {opening ? (
              <span className="opening" role="status">
                正在打开数据库…
              </span>
            ) : (
              <SetupForm mode="first" />
            )}
          </main>
        </div>
      ) : (
        <>
          <div className="workspace" inert={!!panel || busy}>
            <Header />
            <PluginRegion name="workspace">
              <div className="panel">
                <PluginRegion name="sidebar">
                  <Navigation />
                </PluginRegion>
                <button
                  className="splitter"
                  role="separator"
                  aria-orientation="vertical"
                  aria-valuemin={152}
                  aria-valuemax={360}
                  aria-valuenow={width}
                  aria-label="调整左栏宽度"
                  onDoubleClick={() => commands.invoke('sidebar.width', 210)}
                  onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
                  onPointerMove={(e) => {
                    if (e.currentTarget.hasPointerCapture(e.pointerId))
                      void commands.invoke('sidebar.width', e.clientX)
                  }}
                  onKeyDown={(e) => {
                    if (e.key.startsWith('Arrow'))
                      void commands.invoke(
                        'sidebar.width',
                        width + (e.key === 'ArrowRight' ? 8 : -8),
                      )
                  }}
                />
                <main className="page">
                  <PluginRegion name="page">
                    {page === 'home' ? (
                      <Home />
                    ) : page === 'bank' ? (
                      <BankPage />
                    ) : page === 'practice' ? (
                      <Practice />
                    ) : page === 'mistakes' || page === 'favorites' ? (
                      <SavedQuestions key={page} favorites={page === 'favorites'} />
                    ) : (
                      <h2 key={page}>{pages[page]}</h2>
                    )}
                  </PluginRegion>
                </main>
              </div>
            </PluginRegion>
          </div>
          {(saveWarning || profileWarning) && (
            <div className="warning" role="alert">
              {saveWarning && <div>{saveWarning}</div>}
              {profileWarning && <div>{profileWarning}</div>}
            </div>
          )}
          {chat && <AgentChat />}
          {panel && <Preferences />}
        </>
      )}
      <LeaveDialog />
    </div>
  )
}
