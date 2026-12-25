import { SetupForm } from '../features/setup/SetupForm'
import { displayVersion } from '../../package.json'
import { useSetup } from '../features/setup/state'
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import {
  PanelLeft,
  SlidersHorizontal,
  Database,
  FolderSync,
  Keyboard,
  Bot,
  X,
  UserRound,
} from 'lucide-react'
import { AgentConfig } from '../features/agent/AgentConfig'
import { useUiPlugins } from '../features/plugins/uiRegistry'
import { Categories } from './Categories'
import { useApp } from '../stores/workspace'
import { useContentTransition } from '../layouts/useContentTransition'
import { commands } from '../services/commands'
import type { SettingsPage } from '../contracts/desktop'

import { panels, settings } from './labels'
import { SettingsSearch } from './SettingsSearch'
import { locateSetting, settingTarget, type SettingId, type SettingMatch } from './settingsIndex'

const tabs = {
  account: UserRound,
  sidebar: PanelLeft,
  general: SlidersHorizontal,
  database: Database,
  data: FolderSync,
  keys: Keyboard,
  agent: Bot,
} satisfies Record<SettingsPage, typeof PanelLeft>

function Switch({
  id,
  name,
  on,
  toggle,
}: {
  id?: SettingId
  name: string
  on: boolean
  toggle: () => void
}) {
  return (
    <div className="row" data-setting={id}>
      <span>{name}</span>
      <button
        aria-label={name}
        role="switch"
        className="toggle"
        aria-checked={on}
        onClick={toggle}
      />
    </div>
  )
}
function Contents() {
  const { tab, panel, dark, compact, study, enabledUiPlugins } = useApp()
  const plugins = useUiPlugins()
  if (panel === 'view' || (panel === 'settings' && tab === 'general'))
    return (
      <>
        <Switch
          id="expand"
          name="展开左栏"
          on={!compact}
          toggle={() => commands.invoke('sidebar.compact', !compact)}
        />
        <Switch
          id="theme"
          name="深色主题"
          on={dark}
          toggle={() => commands.invoke('view.theme', dark ? 'light' : 'dark')}
        />
        <div className="row" {...settingTarget('width')}>
          <span>左栏宽度</span>
          <button onClick={() => commands.invoke('sidebar.width', 210)}>恢复默认</button>
        </div>
        {panel === 'settings' && (
          <Switch
            id="autoMistakes"
            name="答错时自动加入错题本"
            on={study.autoMistakes}
            toggle={() => commands.invoke('study.autoMistakes', !study.autoMistakes)}
          />
        )}
      </>
    )
  if (panel === 'plugins')
    return (
      <>
        <Switch
          name="记忆卡片（内置示例）"
          on={study.cards}
          toggle={() =>
            commands.invoke('plugin.enable', { pluginId: 'memory', enabled: !study.cards })
          }
        />
        <p className="muted">开启后会在左栏添加记忆卡片入口。</p>
        {plugins.map((plugin) => {
          const on = enabledUiPlugins.includes(plugin.id)
          return (
            <div key={plugin.id}>
              <Switch
                name={plugin.name}
                on={on}
                toggle={() =>
                  commands.invoke('plugin.enable', { pluginId: plugin.id, enabled: !on })
                }
              />
              <p className="muted">{plugin.description}</p>
            </div>
          )
        })}
      </>
    )
  if (panel === 'help')
    return (
      <>
        <p>Q_to_fool　{displayVersion}</p>
        <p>
          目前可使用 Agent
          聊天和管理会话。在题库中按编号查看和整理题目。模型提议的操作需要逐项确认。
        </p>
        <p>
          在「设置 →
          Agent」配置兼容服务。「附带学习数据」会向模型发送当前页面、题号和主题、错题、收藏、待复习题号及答题统计。关闭后仍发送聊天文本和操作回执。
        </p>
      </>
    )
  switch (tab) {
    case 'account':
      return <SetupForm mode="person" />
    case 'sidebar':
      return <Categories />
    case 'agent':
      return <AgentConfig />
    case 'database':
      return <SetupForm mode="database" />
    case 'keys':
      return (
        <>
          <p {...settingTarget('find')}>Ctrl + F　搜索设置</p>
          <p {...settingTarget('esc')}>Esc　关闭浮窗或聊天</p>
          <p {...settingTarget('send')}>Enter　发送消息</p>
          <p {...settingTarget('newline')}>Shift + Enter　换行</p>
        </>
      )
    case 'data':
      return null
  }
}
export function Preferences() {
  const { tab, panel } = useApp()
  const busy = useSetup((s) => s.busy)
  const content = useContentTransition(tab, 'below')
  const [target, setTarget] = useState<SettingMatch | null>(null)
  useLayoutEffect(() => {
    if (panel !== 'settings' || !content.current || !target || target.page !== tab) return
    const node = locateSetting(content.current, target)
    if (!node) return
    const control =
      node.querySelector<HTMLElement>('input:enabled, select:enabled, button:enabled') ?? node
    if (control.tabIndex < 0) control.tabIndex = -1
    control.focus({ preventScroll: true })
    node.scrollIntoView({ block: 'nearest' })
    node.dataset.searchHit = ''
    const timer = setTimeout(() => setTarget(null), 1600)
    return () => {
      clearTimeout(timer)
      delete node.dataset.searchHit
    }
  }, [content, panel, tab, target])
  const ref = useRef<HTMLElement>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  function close() {
    if (!useSetup.getState().busy) void commands.invoke('window.dismiss')
  }
  function clamp(x: number, y: number) {
    const w = ref.current!
    Object.assign(w.style, {
      transform: 'none',
      left: Math.max(4, Math.min(x, innerWidth - w.offsetWidth - 4)) + 'px',
      top: Math.max(4, Math.min(y, innerHeight - w.offsetHeight - 4)) + 'px',
    })
  }
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing || e.keyCode === 229 || e.defaultPrevented) return
      if (e.target instanceof HTMLOptionElement) return
      if (
        e.target instanceof HTMLSelectElement &&
        CSS.supports('selector(:open)') &&
        e.target.matches(':open')
      )
        return
      close()
    }
    const resize = () => {
      const w = ref.current!
      if (w.style.left) clamp(w.offsetLeft, w.offsetTop)
    }
    window.addEventListener('keydown', esc)
    window.addEventListener('resize', resize)
    return () => {
      window.removeEventListener('keydown', esc)
      window.removeEventListener('resize', resize)
    }
  }, [])
  function down(e: PointerEvent<HTMLDivElement>) {
    if ((e.target as Element).closest('button') || e.button !== 0) return
    const dialog = ref.current!
    const box = dialog.getBoundingClientRect()
    // 上浮过程中开始拖动时，从鼠标按下的实际位置接管。
    const rise = dialog
      .getAnimations()
      .find((a) => a instanceof CSSAnimation && a.animationName === 'window-rise')
    if (rise) {
      rise.cancel()
      clamp(box.left, box.top)
    }
    start.current = { x: e.clientX - box.left, y: e.clientY - box.top }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  if (!panel) return null
  return (
    <div
      className="veil"
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section ref={ref} className="window" role="dialog" aria-modal="true" data-kind={panel}>
        <div
          className="handle"
          onPointerDown={down}
          onPointerMove={(e) => {
            if (start.current) clamp(e.clientX - start.current.x, e.clientY - start.current.y)
          }}
          onLostPointerCapture={() => (start.current = null)}
          onDoubleClick={() => ref.current?.removeAttribute('style')}
        >
          <h2>{panels[panel]}</h2>
          {panel === 'settings' && (
            <SettingsSearch
              disabled={busy}
              onSelect={(item) => {
                setTarget({ ...item })
                void commands.invoke('window.settings', item.page)
              }}
            />
          )}
          <button autoFocus aria-label="关闭浮窗" onClick={close}>
            <X />
          </button>
        </div>
        <div className="inside">
          {panel === 'settings' && (
            <nav className="prefs" inert={busy}>
              {(Object.keys(settings) as SettingsPage[]).map((id) => {
                const Icon = tabs[id]
                return (
                  <button
                    key={id}
                    aria-pressed={tab === id}
                    onClick={() => {
                      setTarget(null)
                      void commands.invoke('window.settings', id)
                    }}
                  >
                    <Icon />
                    {settings[id]}
                  </button>
                )
              })}
            </nav>
          )}
          <section ref={content} key={tab} className="content">
            {panel === 'settings' && <h3>{settings[tab]}</h3>}
            <Contents />
          </section>
        </div>
      </section>
    </div>
  )
}
