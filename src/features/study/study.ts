import type { PageId, Proposal } from '../../contracts/desktop.ts'
import type { Json, Question, PracticeSource, PracticeOrder } from '../../contracts/catalog.ts'
import { allQuestions, question, questionLabel, questionId } from './questions.ts'

export const cardsId = 'plugin:memory:cards' as const
export const pages = {
  home: '首页',
  bank: '题库',
  practice: '练习',
  mistakes: '错题本',
  favorites: '收藏夹',
  history: '学习记录',
  stats: '统计分析',
  [cardsId]: '记忆卡片',
}
export type Page = keyof typeof pages & PageId
export type Attempt = {
  id: number
  time: number
  collect?: boolean
  correct?: boolean
} & ({ choice: number } | { type: string; response: Json; correct: boolean; feedback?: string })

// 老记录只有选项下标，新记录使用提交时的判分，停用插件不改变历史成绩。
export function isCorrect(a: Attempt, q: Question) {
  return a.correct ?? (!q.format && 'choice' in a && a.choice === q.answer)
}

export interface Study {
  roundId: string | null
  batch: boolean
  drafts: Record<number, Json>
  source: PracticeSource
  order: PracticeOrder
  mistakeMarks: Record<number, boolean>
  autoMistakes: boolean
  page: Page
  queue: number[]
  // 开启跳过已完成时保留原始顺序，关闭后无需重新随机。
  fullQueue: number[] | null
  // 仅保存本轮题号对应的作答下标，回看时不重复记录成绩。
  round: Record<number, number>
  index: number
  pick: number | null
  submitted: boolean
  attempts: Attempt[]
  favorites: number[]
  review: number[]
  cards: boolean
  query: string
}
export const initialStudy: Study = {
  roundId: null,
  batch: false,
  drafts: {},
  source: 'all',
  order: 'sequential',
  mistakeMarks: {},
  autoMistakes: false,
  page: 'home',
  queue: allQuestions().map((q) => q.id),
  fullQueue: null,
  round: {},
  index: 0,
  pick: null,
  submitted: false,
  attempts: [],
  favorites: [],
  review: [],
  cards: false,
  query: '',
}
// 旧工作区用 Q1 等字符串关联题目。载入时转换，保留顺序和每条作答记录。
export function normalizeStudy(s: Study): Study {
  function parse(value: unknown) {
    const id = questionId(value)
    if (id === undefined) throw Error('题目编号无效')
    return id
  }
  return {
    ...s,
    // 旧工作区没有轮次标识，保留已经开始的练习。
    roundId:
      s.roundId ??
      (s.index || s.submitted || Object.keys(s.round ?? {}).length || Object.keys(s.drafts ?? {}).length
        ? crypto.randomUUID()
        : null),
    batch: s.batch === true,
    drafts: s.drafts ?? {},
    source: s.source ?? 'all',
    order: s.order ?? 'sequential',
    mistakeMarks: s.mistakeMarks ?? {},
    autoMistakes: s.autoMistakes === true,
    queue: s.queue.map(parse),
    fullQueue: s.fullQueue?.map(parse) ?? null,
    round:
      s.round ??
      (s.submitted && s.attempts.length
        ? { [parse(s.queue[s.index])]: s.attempts.length - 1 }
        : {}),
    favorites: [...new Set(s.favorites.map(parse))],
    review: [...new Set(s.review.map(parse))],
    attempts: s.attempts.map((a) => ({ ...a, id: parse(a.id) })),
  }
}
export function current(s: Study) {
  return question(s.queue[s.index]) ?? allQuestions()[0]
}
export function roundAnswer(s: Study, id: number) {
  const attempt = s.attempts[s.round[id]]
  return attempt?.id === id ? attempt : undefined
}
export function visit(s: Study, index: number): Partial<Study> {
  const result = roundAnswer(s, s.queue[index])
  return { index, submitted: !!result, pick: result && 'choice' in result ? result.choice : null }
}
export function answered(s: Study, id: number) {
  if (roundAnswer(s, id)) return true
  const value = s.drafts[id]
  const q = question(id)
  if (!q || value === undefined) return false
  if (!q.format) return typeof value === 'number' && q.options[value] !== undefined
  switch (q.format.type) {
    case 'blank': {
      const { answers } = q.format.data as { answers: string[][] }
      return (
        Array.isArray(value) &&
        value.length === answers.length &&
        Array.from(value).every((v) => typeof v === 'string' && !!v.trim())
      )
    }
    case 'multiple':
      return Array.isArray(value) && value.length > 0
    case 'math':
      return typeof value === 'string' && !!value.trim()
    case 'boolean':
      return typeof value === 'boolean'
    default:
      return true
  }
}
export function mistakes(s: Study) {
  const ids = new Set<number>()
  for (const attempt of s.attempts) {
    const q = question(attempt.id)
    if (!q) continue
    if (isCorrect(attempt, q)) ids.delete(q.id)
    // 旧记录沿用原有的收录规则。新作答始终保存当时的开关值。
    else if (attempt.collect !== false) ids.add(q.id)
  }
  for (const [key, marked] of Object.entries(s.mistakeMarks)) {
    const id = Number(key)
    if (marked && question(id)) ids.add(id)
    else ids.delete(id)
  }
  return [...ids]
}
export function start(
  queue: number[],
  source: PracticeSource = 'custom',
  order: PracticeOrder = 'sequential',
): Partial<Study> {
  return {
    page: 'practice',
    roundId: crypto.randomUUID(),
    source,
    order,
    queue,
    fullQueue: null,
    drafts: {},
    round: {},
    index: 0,
    pick: null,
    submitted: false,
  }
}
export function contextFor(s: Study, share: boolean, questionVisible = false) {
  if (!share) return {}
  const q = current(s)
  const active = questionVisible && ((s.page === 'practice' && s.roundId) || s.page === cardsId)
  return {
    page: pages[s.page],
    flashcardsEnabled: s.cards,
    question: active
      ? {
          id: questionLabel(q.id),
          text: q.text,
          ...(q.passage && { passage: q.passage }),
          ...(!q.format && {
            options: q.options,
            selected: s.pick === null ? null : q.options[s.pick],
            ...(s.submitted && { correct: q.options[q.answer] }),
          }),
          ...(s.submitted && { explanation: q.why }),
        }
      : undefined,
    catalog: allQuestions().map(({ id, topic }) => ({ id: questionLabel(id), topic })),
    mistakes: mistakes(s).map(questionLabel),
    favorites: s.favorites.map(questionLabel),
    review: s.review.map(questionLabel),
    attempts: s.attempts.length,
    correct: s.attempts.filter((a) => {
      const q = question(a.id)
      return q && isCorrect(a, q)
    }).length,
  }
}

// 限制模型可提议的操作。确认时基于最新状态重新解析，绝不将模型字符串直传 IPC。
export function resolveAction(
  s: Study,
  a: Proposal,
): { label: string; patch: Partial<Study> } | null {
  const t = a.target
  if (a.receipt || typeof t !== 'string' || !t.trim() || t.length > 100) return null
  if (a.operation === 'navigate' && Object.hasOwn(pages, t) && t !== cardsId) {
    const page = t as Page
    return { label: '打开' + pages[page], patch: { page, query: '' } }
  }
  if (a.operation === 'search')
    return { label: '搜索题库「' + t + '」', patch: { page: 'bank', query: t } }
  const id = questionId(t)
  const q = id === undefined ? undefined : question(id)
  if (a.operation === 'practice') {
    const sources: Record<string, [string, number[]]> = {
      all: ['全部题目', allQuestions().map((q) => q.id)],
      mistakes: ['错题', mistakes(s)],
      favorites: ['收藏题', s.favorites],
      review: ['待复习题', s.review],
    }
    if (q) return { label: '练习 ' + questionLabel(q.id), patch: start([q.id]) }
    if (!Object.hasOwn(sources, t)) return null
    const [name, queue] = sources[t]
    if (queue.length)
      return {
        label: '开始练习' + name + '（' + queue.length + ' 题）',
        patch: start([...queue], t === 'all' ? 'all' : 'custom'),
      }
  }
  if (!q) return null
  const label = questionLabel(q.id)
  if (a.operation === 'flashcards' && s.cards)
    return { label: '打开 ' + label + ' 记忆卡片', patch: { ...start([q.id]), page: cardsId } }
  if (a.operation === 'favorite')
    return { label: '收藏 ' + label, patch: { favorites: [...new Set([...s.favorites, q.id])] } }
  if (a.operation === 'review')
    return {
      label: '把 ' + label + ' 加入复习',
      patch: { review: [...new Set([...s.review, q.id])] },
    }
  return null
}
