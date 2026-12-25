import type { BankInput, Json, PracticeOrder, PracticeSource } from './catalog.ts'
import type { HomeLayout } from '../features/home/layout.ts'

/** 应用操作契约。此文件只描述类型，不依赖 React 或 Tauri。 */
export type PanelId = 'view' | 'plugins' | 'settings' | 'help'
export type SettingsPage =
  'account' | 'sidebar' | 'general' | 'database' | 'data' | 'keys' | 'agent'
export type BuiltinPage =
  'home' | 'bank' | 'practice' | 'mistakes' | 'favorites' | 'history' | 'stats'
export type PluginPage = `plugin:${string}:${string}`
export type PageId = BuiltinPage | PluginPage
export type DatabaseType = 'sqlite' | 'mysql' | 'postgres'

export interface SidebarGroup {
  readonly id: string
  readonly name: string
  readonly items: readonly PageId[]
}

export interface SidebarLayout {
  /** null 表示按窗口宽度使用默认值。 */
  readonly preferredWidth: number | null
  readonly compact: boolean
  readonly groups: readonly SidebarGroup[]
}

export interface SidebarMove {
  id: PageId
  groupId: string
  /** 未指定时移至目标分类首位。 */
  after?: PageId
}

export interface PluginButton {
  id: string
  label: string
  icon: string
  onSelect(): void | Promise<void>
}

/** 由宿主分配插件命名空间。返回的函数用于停用时注销按钮。 */
export interface PluginNavigation {
  registerSidebarButton(pluginId: string, button: PluginButton): () => void
}

/** base 为 API 基础地址，例如 https://api.openai.com/v1。 */
export interface AgentProfile {
  readonly base: string
  readonly api: 'responses' | 'chat/completions'
  readonly model: string
  readonly tools: boolean
}

export interface ChatSession {
  readonly id: string
  readonly title: string
  readonly draft: string
  readonly messages: readonly ChatMessage[]
  readonly endpoint?: string
  readonly renamed?: boolean
}

export interface Proposal {
  operation: string
  target: string
  receipt?: string
}

export interface ChatMessage {
  readonly role: 'user' | 'assistant'
  readonly text: string
  readonly actions?: Proposal[]
  readonly question?: string
  readonly failed?: boolean
  readonly context?: string
}

export interface ChatInput {
  /** 会话标识随请求传递，切换会话不改变回复的归属。 */
  readonly id: ChatSession['id']
  readonly text: string
}

/** Rust 返回的建议只能交给本地操作解析器，不直接作为命令使用。 */
export interface AgentReply {
  text: string
  actions: Proposal[]
}

/** 每个操作只声明所需的参数。文件路径由宿主通过系统对话框获取。 */
export interface DesktopActions {
  'window.view': void
  'window.plugins': void
  /** 顶栏按钮切换非模态聊天面板，连接配置由 window.settings 打开。 */
  'window.agent': void
  'window.dismiss': void
  'chat.create': void
  'chat.select': ChatSession['id']
  'chat.rename': Pick<ChatSession, 'id' | 'title'>
  'chat.delete': ChatSession['id']
  'chat.send': ChatInput
  'chat.stop': ChatSession['id']
  'window.settings': SettingsPage | void
  'window.help': void
  'window.minimize': void
  'window.toggleMaximize': void
  'window.close': void
  'view.refresh': void
  'view.theme': 'light' | 'dark'
  'home.layout': HomeLayout
  'sidebar.compact': boolean
  'sidebar.width': number
  'sidebar.reset': void
  'sidebar.group.add': string
  'sidebar.group.rename': { id: string; name: string }
  'sidebar.group.remove': string
  'sidebar.group.move': { id: string; index: number }
  'sidebar.move': SidebarMove
  'sidebar.layout': SidebarLayout
  'plugin.enable': { pluginId: string; enabled: boolean }
  'bank.open': number | null
  'bank.save': BankInput
  'bank.delete': number
  'question.tags': { id: number; tags: readonly string[]; difficulty?: number }
  'study.configure': {
    source: PracticeSource
    order: PracticeOrder
    batch?: boolean
    skipCompleted?: boolean
  }
  'study.skipCompleted': boolean
  'study.practiceList': number[]
  'study.mark': { id: number; kind: 'favorite' | 'mistake'; enabled: boolean }
  'study.action': Pick<Proposal, 'operation' | 'target'>
  'study.autoMistakes': boolean
  'study.submit': { id: number; response: Json }
  'study.batch': boolean
  'study.draft': { id: number; response: Json }
  'study.submitAll': void
  'study.next': void
  'study.jump': number
  'database.select': DatabaseType
  'data.import': void
  'data.export': void
  'data.backup': void
  'data.restore': void
  'agent.configure': AgentProfile
}

export type ActionInputs = DesktopActions & Record<`nav.${PageId}`, void>

/** 注册供应用内部使用的操作。向 Agent 开放需另外声明并校验参数。 */
export interface DesktopCommands {
  has(id: keyof ActionInputs): boolean
  register<K extends keyof ActionInputs>(
    id: K,
    handler: (input: ActionInputs[K]) => void | Promise<void>,
  ): () => void
  invoke<K extends keyof ActionInputs>(
    id: K,
    ...args: void extends ActionInputs[K] ? [input?: ActionInputs[K]] : [input: ActionInputs[K]]
  ): Promise<void>
}
