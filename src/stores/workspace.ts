import { create } from 'zustand'
import { defaultLayout, type HomeLayout } from '../features/home/layout.ts'
import { initialStudy, type Study, type Page } from '../features/study/study.ts'
import type { AgentProfile, ChatSession, PanelId, SettingsPage } from '../contracts/desktop'

export type Group = { id: string; name: string; items: Page[] }
export const defaultGroups = (): Group[] => [
  { id: 'main', name: '常用', items: ['home', 'bank', 'practice'] },
  { id: 'learn', name: '我的学习', items: ['mistakes', 'favorites', 'history', 'stats'] },
]
export const newThread = (): ChatSession => ({
  id: crypto.randomUUID(),
  title: '新会话',
  draft: '',
  messages: [],
})
const first = newThread()
const emptyProfile: AgentProfile = { base: '', api: 'chat/completions', model: '', tools: true }
export interface Local {
  enabledUiPlugins: readonly string[]
  homeLayout: HomeLayout
  study: Study
  sessions: ChatSession[]
  active: string
  groups: Group[]
  dark: boolean
  compact: boolean
  width: number
  share: boolean
}
interface State extends Local {
  grading: boolean
  profile: AgentProfile
  hasKey: boolean | null
  chat: boolean
  panel: PanelId | null
  tab: SettingsPage
  pending: Record<string, string | undefined>
  saveBlocked: boolean
  saveWarning: string
  profileWarning: string
}
export const useApp = create<State>(() => ({
  grading: false,
  enabledUiPlugins: [],
  homeLayout: defaultLayout,
  study: initialStudy,
  sessions: [first],
  active: first.id,
  groups: defaultGroups(),
  dark: false,
  compact: false,
  width: 210,
  share: true,
  profile: emptyProfile,
  hasKey: false,
  chat: false,
  panel: null,
  tab: 'account',
  pending: {},
  saveBlocked: false,
  saveWarning: '',
  profileWarning: '',
}))
export const state = useApp.getState
export const update = useApp.setState
export function study(patch: Partial<Study>) {
  update((s) => ({ study: { ...s.study, ...patch } }))
}

export function openSettings(tab: SettingsPage) {
  update({ chat: false, panel: 'settings', tab })
}
