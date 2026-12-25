import { create } from 'zustand'
import type { BankInput, Catalog, QuestionBank } from '../../contracts/catalog.ts'
import type { DesktopCommands } from '../../contracts/desktop.ts'
import { state, study } from '../../stores/workspace.ts'
import { practiceQueue } from '../study/queue.ts'
import { allQuestions, installQuestions, question } from '../study/questions.ts'
import seed from '../study/catalog.json' with { type: 'json' }

// 题库有独立的存储表，不随聊天和布局的自动保存重复写入。
interface BankState {
  banks: readonly QuestionBank[]
  selected: number | null
  error: string
}
export const useBanks = create<BankState>(() => ({ banks: seed.banks, selected: null, error: '' }))

export function loadCatalog(catalog: Catalog) {
  installQuestions(catalog.questions)
  useBanks.setState({ banks: catalog.banks, selected: null, error: '' })
}

export function registerBankCommands(
  commands: DesktopCommands,
  write?: (input: BankInput) => Promise<QuestionBank>,
  writeTags?: (id: number, tags: readonly string[], difficulty?: number) => Promise<void>,
  remove?: (id: number) => Promise<void>,
) {
  commands.register('bank.delete', async (id) => {
    const { banks, error } = useBanks.getState()
    if (error) throw Error(error)
    if (!banks.some((bank) => bank.id === id)) throw Error('题库不存在')
    await remove?.(id)
    if (state().study.source === id) study({ source: 'custom' })
    useBanks.setState((s) => ({
      banks: s.banks.filter((bank) => bank.id !== id),
      selected: s.selected === id ? null : s.selected,
    }))
  })

  commands.register('question.tags', async ({ id, tags, difficulty }) => {
    const { error } = useBanks.getState()
    if (error) throw Error(error)
    if (!question(id)) throw Error('题目不存在')
    const unique = [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))]
    await writeTags?.(id, unique, difficulty)
    installQuestions(
      allQuestions().map((q) =>
        q.id === id ? { ...q, tags: unique, difficulty: difficulty ?? q.difficulty } : q,
      ),
    )
  })

  commands.register('bank.open', (id) => {
    if (id !== null && !useBanks.getState().banks.some((bank) => bank.id === id))
      throw Error('题库不存在')
    useBanks.setState({ selected: id })
    study({ page: 'bank' })
  })

  commands.register('bank.save', async (input) => {
    const { banks, error } = useBanks.getState()
    if (error) throw Error(error)
    if (input.id !== undefined && !banks.some((b) => b.id === input.id)) throw Error('题库不存在')
    const name = input.name.trim()
    const description = input.description.trim()
    if (!name || name.length > 60 || description.length > 500)
      throw Error('请填写题库名称，名称限 60 字，介绍限 500 字。')
    const questionIds = [...new Set(input.questionIds)]
    if (questionIds.some((id) => !question(id))) throw Error('题库中包含不存在的题号')
    const meta = input.meta ?? banks.find((b) => b.id === input.id)?.meta
    const bank = { id: input.id, name, description, questionIds, ...(meta && { meta }) }
    const saved = write
      ? await write(bank)
      : { ...bank, id: bank.id ?? banks.reduce((max, b) => Math.max(max, b.id), 0) + 1 }
    useBanks.setState((s) => ({
      banks:
        input.id === undefined
          ? [...s.banks, saved]
          : s.banks.map((b) => (b.id === saved.id ? saved : b)),
    }))
    const active = state().study
    if (active.source === saved.id && !state().grading) {
      const old = banks.find((b) => b.id === saved.id)?.questionIds
      if (old?.length !== questionIds.length || questionIds.some((id, i) => id !== old?.[i])) {
        if (!questionIds.length) study({ source: 'custom' })
        else study({ ...practiceQueue(active, saved.id, active.order, [saved]), page: active.page })
      }
    }
  })
}
