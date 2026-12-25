import type { PracticeOrder, PracticeSource, QuestionBank } from '../../contracts/catalog.ts'
import { allQuestions, question } from './questions.ts'
import { mistakes, start, visit, type Study } from './study.ts'

export function practiceIds(
  s: Pick<Study, 'queue' | 'fullQueue'>,
  source: PracticeSource,
  banks: readonly QuestionBank[],
) {
  if (source === 'all') return allQuestions().map((q) => q.id)
  if (source === 'custom') return s.fullQueue ?? s.queue
  return banks.find((b) => b.id === source)?.questionIds ?? []
}

export function unfinished(
  ids: readonly number[],
  attempts: Study['attempts'],
  drafts?: Study['drafts'],
) {
  const completed = new Set(attempts.map((a) => a.id))
  return ids.filter((id) => !completed.has(id) || drafts?.[id] !== undefined)
}

export function toggleCompleted(s: Study, skip: boolean): Partial<Study> {
  if (skip === !!s.fullQueue) return {}
  const queue = skip ? unfinished(s.queue, s.attempts, s.drafts) : s.fullQueue!
  if (!queue.length) throw Error('已全部完成')
  // 保持当前题目。当前题被过滤掉时，优先跳到后面的第一道未完成题。
  const available = new Set(queue)
  const next = s.queue.slice(s.index).find((id) => available.has(id))
  const index = next === undefined ? 0 : queue.indexOf(next)
  return { queue, fullQueue: skip ? s.queue : null, ...visit({ ...s, queue }, index) }
}

export function practiceQueue(
  s: Study,
  source: PracticeSource,
  order: PracticeOrder,
  banks: readonly QuestionBank[],
  skipCompleted = false,
) {
  if (typeof source === 'number' && !banks.find((b) => b.id === source)?.questionIds.length)
    source = 'all'
  const queue = practiceIds(s, source, banks).filter((id) => question(id))
  if (!queue.length) throw Error('没有可练习的题目')
  if (order === 'random') {
    for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[queue[i], queue[j]] = [queue[j], queue[i]]
    }
  } else if (order === 'ascending' || order === 'descending') {
    const rank = (id: number) => {
      const level = question(id)?.difficulty
      return level ? (order === 'ascending' ? level : -level) : Infinity
    }
    queue.sort((a, b) => rank(a) - rank(b))
  } else if (order === 'mistakes') {
    const wrong = new Set(mistakes(s))
    queue.sort((a, b) => Number(wrong.has(b)) - Number(wrong.has(a)))
  }
  if (!skipCompleted) return start(queue, source, order)
  const remaining = unfinished(queue, s.attempts)
  if (!remaining.length) throw Error('已全部完成')
  return { ...start(remaining, source, order), fullQueue: queue }
}
