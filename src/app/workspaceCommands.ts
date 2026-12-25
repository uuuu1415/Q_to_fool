import { useBanks } from '../features/banks/catalog.ts'
import type { DesktopCommands } from '../contracts/desktop.ts'
import { setMemoryCards } from '../features/plugins/memoryCards.ts'
import { findQuestionType, setUiPlugin, useUiPlugins } from '../features/plugins/uiRegistry.ts'
import {
  answered,
  cardsId,
  pages,
  resolveAction,
  roundAnswer,
  start,
  visit,
  type Attempt,
  type Page,
} from '../features/study/study.ts'
import type { Json } from '../contracts/catalog.ts'
import { grade, type AskStudy } from '../features/study/grading.ts'
import { question } from '../features/study/questions.ts'
import { practiceQueue, toggleCompleted } from '../features/study/queue.ts'
import { defaultGroups, openSettings, state, study, update } from '../stores/workspace.ts'

function checkedName(name: string, id?: string) {
  const value = name.trim()
  if (!value || value.length > 18 || state().groups.some((g) => g.id !== id && g.name === value))
    throw Error('分类名为空、过长或重复')
  return value
}

export function registerWorkspaceCommands(
  commands: DesktopCommands,
  ask: AskStudy = async () => {
    throw Error('未配置模型')
  },
) {
  for (const panel of ['view', 'plugins', 'help'] as const)
    commands.register(`window.${panel}`, () => update({ panel, chat: false }))
  commands.register('window.settings', (tab) => openSettings(tab || state().tab))
  commands.register('window.agent', () => update({ chat: !state().chat, panel: null }))
  commands.register('window.dismiss', () => update({ chat: false, panel: null }))
  commands.register('view.theme', (theme) => update({ dark: theme === 'dark' }))

  for (const page of Object.keys(pages) as Page[]) {
    commands.register(`nav.${page}`, () => {
      if (page === cardsId && !state().study.cards) throw Error('记忆卡片未启用')
      if (page === 'bank') useBanks.setState({ selected: null })
      study({ page })
    })
  }
  commands.register('study.autoMistakes', (enabled) => study({ autoMistakes: enabled }))
  commands.register('study.configure', ({ source, order, batch, skipCompleted }) => {
    const { study: current, grading } = state()
    if (grading) return
    study({
      ...practiceQueue(current, source, order, useBanks.getState().banks, skipCompleted),
      batch: batch ?? current.batch,
    })
  })
  commands.register('study.skipCompleted', (skip) => {
    const { study: current, grading } = state()
    if (!grading && current.roundId) study(toggleCompleted(current, skip))
  })
  commands.register('study.practiceList', (ids) => {
    if (state().grading) return
    const queue = [...new Set(ids)]
    if (!queue.length || queue.some((id) => !question(id))) throw Error('练习列表为空或题目不存在')
    study(start(queue))
  })
  commands.register('study.mark', ({ id, kind, enabled }) => {
    if (!question(id)) throw Error('题目不存在')
    const { favorites, mistakeMarks } = state().study
    if (kind === 'favorite')
      study({
        favorites: enabled ? [...new Set([...favorites, id])] : favorites.filter((v) => v !== id),
      })
    else study({ mistakeMarks: { ...mistakeMarks, [id]: enabled } })
  })
  commands.register('study.batch', (batch) => {
    if (!state().grading) study({ batch })
  })
  commands.register('study.draft', ({ id, response }) => {
    const { study: s, grading } = state()
    if (!grading && s.queue[s.index] === id && !roundAnswer(s, id))
      study({ drafts: { ...s.drafts, [id]: response } })
  })

  async function submitAnswers(answers: { id: number; response: Json }[]) {
    const { study: s, enabledUiPlugins, grading } = state()
    if (grading || !answers.length) throw Error('没有可提交的答案')
    update({ grading: true })
    try {
      // 整组判完后一次写入，模型失败时保留草稿，重试不会重复计分。
      const results: Attempt[] = []
      for (const { id, response } of answers) {
        const q = question(id)
        if (!q) throw Error('题目不存在')
        const plugin =
          q.format && findQuestionType(q.format.type, useUiPlugins.getState(), enabledUiPlugins)
        results.push(await grade(q, response, s.autoMistakes, plugin, ask))
      }
      const latest = state().study
      if (latest.queue !== s.queue) throw Error('练习已切换')
      const marks = { ...latest.mistakeMarks }
      const round = { ...latest.round }
      const drafts = { ...latest.drafts }
      results.forEach((result, i) => {
        const { id } = result
        if (!result.correct && result.collect && marks[id] === false) delete marks[id]
        round[id] = latest.attempts.length + i
        delete drafts[id]
      })
      const patch = {
        round,
        drafts,
        mistakeMarks: marks,
        attempts: [...latest.attempts, ...results],
      }
      study({ ...patch, ...visit({ ...latest, ...patch }, latest.index) })
    } finally {
      update({ grading: false })
    }
  }
  commands.register('study.submit', ({ id, response }) => {
    const s = state().study
    if (s.batch || s.queue[s.index] !== id || roundAnswer(s, id)) throw Error('当前题目无法提交')
    return submitAnswers([{ id, response }])
  })
  commands.register('study.submitAll', () => {
    const s = state().study
    if (!s.batch || !s.queue.every((id) => answered(s, id))) throw Error('请先完成所有题目')
    return submitAnswers(
      s.queue.filter((id) => !roundAnswer(s, id)).map((id) => ({ id, response: s.drafts[id] })),
    )
  })
  commands.register('study.jump', (index) => {
    const { study: s, grading } = state()
    if (!grading && Number.isInteger(index) && s.queue[index]) study(visit(s, index))
  })
  commands.register('study.next', () => {
    if (state().grading) return
    const { queue, index } = state().study
    if (index + 1 < queue.length) study(visit(state().study, index + 1))
    else if (!state().study.batch || queue.every((id) => roundAnswer(state().study, id))) {
      const active = state().study
      study(practiceQueue(active, active.source, active.order, useBanks.getState().banks))
    }
  })
  commands.register('study.action', (action) => {
    const plan = resolveAction(state().study, action)
    if (!plan) throw Error('学习操作已不可用')
    if (plan.patch.page === 'bank') useBanks.setState({ selected: null })
    study(plan.patch)
  })
  commands.register('plugin.enable', ({ pluginId, enabled }) => {
    if (pluginId === 'memory') setMemoryCards(enabled)
    else setUiPlugin(pluginId, enabled)
  })

  commands.register('sidebar.compact', (compact) => update({ compact }))
  commands.register('sidebar.width', (width) => {
    if (!Number.isFinite(width)) throw Error('左栏宽度无效')
    update({ width: Math.max(152, Math.min(360, width)) })
  })
  commands.register('sidebar.reset', () => {
    const groups = defaultGroups()
    if (state().study.cards) groups.push({ id: 'extras', name: '扩展', items: [cardsId] })
    update({ groups, width: 210 })
  })
  commands.register('sidebar.group.add', (name) => {
    const group = { id: crypto.randomUUID(), name: checkedName(name), items: [] }
    update({ groups: [...state().groups, group] })
  })
  commands.register('sidebar.group.rename', ({ id, name }) => {
    const value = checkedName(name, id)
    if (!state().groups.some((g) => g.id === id)) throw Error('分类不存在')
    update({ groups: state().groups.map((g) => (g.id === id ? { ...g, name: value } : g)) })
  })
  commands.register('sidebar.group.remove', (id) => {
    const { groups } = state()
    const group = groups.find((g) => g.id === id)
    if (!group || groups.length === 1) throw Error('无法移除此分类')
    const next = groups.filter((g) => g.id !== id)
    next[0] = { ...next[0], items: [...next[0].items, ...group.items] }
    update({ groups: next })
  })
  commands.register('sidebar.group.move', ({ id, index }) => {
    const groups = [...state().groups]
    const from = groups.findIndex((g) => g.id === id)
    if (from < 0 || !Number.isInteger(index) || index < 0 || index >= groups.length)
      throw Error('分类位置无效')
    groups.splice(index, 0, ...groups.splice(from, 1))
    update({ groups })
  })
  commands.register('sidebar.move', ({ id, groupId, after }) => {
    if (after === id) return
    const groups = state().groups.map((g) => ({ ...g, items: [...g.items] }))
    const source = groups.find((g) => g.items.some((item) => item === id))
    const target = groups.find((g) => g.id === groupId)
    if (!source || !target) throw Error('按钮或分类不存在')
    const [item] = source.items.splice(
      source.items.findIndex((item) => item === id),
      1,
    )
    const index = after === undefined ? 0 : target.items.findIndex((item) => item === after) + 1
    if (after !== undefined && index === 0) throw Error('目标按钮不存在')
    target.items.splice(index, 0, item)
    update({ groups })
  })
}
