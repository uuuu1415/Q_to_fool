import { create } from 'zustand'
import type { ComponentType, ReactNode } from 'react'
import type { Json, TypedQuestion } from '../../contracts/catalog.ts'
import type { DesktopCommands, PageId } from '../../contracts/desktop.ts'
import { state, update } from '../../stores/workspace.ts'

export type UiRegion =
  | 'toolbar'
  | 'workspace'
  | 'sidebar'
  | 'page'
  | 'home'
  | 'home.profile'
  | 'home.stats'
  | 'home.activity'
export interface RegionProps {
  children: ReactNode
  page: PageId
  invoke: DesktopCommands['invoke']
}

export interface QuestionType {
  id: string
  Answer: ComponentType<{
    question: TypedQuestion
    draft?: Json
    batch: boolean
    submit: (response: Json) => void
  }>
  // 数据或作答格式不合法时抛错，宿主不会写入错题。
  grade: (question: TypedQuestion, response: Json) => boolean | Promise<boolean>
}

// 只注册随应用编译的受信任组件。插件可保留 children 进行组合，也可完全替换所在区域。
export interface UiPlugin {
  id: string
  name: string
  description: string
  regions: Partial<Record<UiRegion, ComponentType<RegionProps>>>
  questionTypes?: readonly QuestionType[]
}

export const useUiPlugins = create<readonly UiPlugin[]>(() => [])

export function readEnabledPlugins(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((id): id is string => typeof id === 'string'))]
}

export function registerUiPlugin(plugin: UiPlugin) {
  const installed = useUiPlugins.getState()
  if (!plugin.id.trim() || plugin.id === 'memory' || installed.some((p) => p.id === plugin.id))
    throw Error('插件标识为空或已被占用')
  const keys = new Set<string>()
  for (const type of plugin.questionTypes ?? []) {
    if (plugin.id.includes(':') || !type.id.trim() || type.id.includes(':') || keys.has(type.id))
      throw Error('插件题型标识无效或重复')
    keys.add(type.id)
  }
  useUiPlugins.setState([...installed, plugin], true)
  return () => {
    useUiPlugins.setState((current) => current.filter((p) => p !== plugin), true)
  }
}

export function findQuestionType(
  type: string,
  installed: readonly UiPlugin[],
  enabled: readonly string[],
) {
  const [prefix, owner, key, extra] = type.split(':')
  if (prefix !== 'plugin' || extra !== undefined || !enabled.includes(owner)) return
  return installed.find((p) => p.id === owner)?.questionTypes?.find((item) => item.id === key)
}

export function setUiPlugin(id: string, enabled: boolean) {
  if (!useUiPlugins.getState().some((plugin) => plugin.id === id)) throw Error('未安装该插件')
  const current = state().enabledUiPlugins
  if (enabled === current.includes(id)) return
  update({ enabledUiPlugins: enabled ? [...current, id] : current.filter((item) => item !== id) })
}
