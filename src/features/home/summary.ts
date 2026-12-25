import { isCorrect, type Attempt } from '../study/study.ts'
import type { Question } from '../../contracts/catalog.ts'
import { validGoal } from './layout.ts'

// 先取当地日历日期，避免夏令时切换使相邻两天相差 23 或 25 小时。
export function localDay(date: Date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
}

type DailyRecord = { first: Attempt; last: Attempt }
const accuracy = (correct: number, total: number) =>
  total ? Math.round((correct * 100) / total) : null

// 按题号只记一次。首次和最后一次都正确记 1，订正记 0.5，最后仍错记 0。
export function dailyIndex(credit: number | null, goal: number) {
  if (credit === null || !validGoal(goal)) return null
  return Math.min(100, Math.floor((credit * 100) / goal))
}

export function studySummary(
  attempts: readonly Attempt[],
  byId: ReadonlyMap<number, Question>,
  today: number,
) {
  const days = new Set<number>()
  const previous = new Set<number>()
  const daily = new Map<number, DailyRecord>()
  const week = new Set<number>()
  let correct = 0,
    graded = 0,
    weekCorrect = 0,
    weekGraded = 0
  for (const attempt of attempts) {
    const day = localDay(new Date(attempt.time))
    if (!Number.isFinite(day) || day > today) continue
    days.add(day)
    if (day === today) {
      const record = daily.get(attempt.id)
      if (!record) daily.set(attempt.id, { first: attempt, last: attempt })
      else {
        if (attempt.time < record.first.time) record.first = attempt
        if (attempt.time >= record.last.time) record.last = attempt
      }
    } else previous.add(attempt.id)
    const recent = day >= today - 6
    if (recent) week.add(attempt.id)
    const q = byId.get(attempt.id)
    if (q) {
      graded++
      if (recent) weekGraded++
      if (isCorrect(attempt, q)) {
        correct++
        if (recent) weekCorrect++
      }
    }
  }
  let fresh = 0,
    firstCorrect = 0,
    corrected = 0,
    todayGraded = 0,
    credit = 0
  for (const [id, { first, last }] of daily) {
    if (!previous.has(id)) fresh++
    const question = byId.get(id)
    if (!question) continue
    todayGraded++
    const right = isCorrect(first, question)
    if (right) firstCorrect++
    if (isCorrect(last, question)) {
      if (!right) corrected++
      credit += right ? 1 : 0.5
    }
  }
  let longest = 0,
    current = 0
  for (const start of days) {
    if (days.has(start - 1)) continue
    let end = start
    while (days.has(end + 1)) end++
    const length = end - start + 1
    longest = Math.max(longest, length)
    // 今天还未结束，昨天作答过就保留连续天数。
    if (end >= today - 1) current = length
  }
  return {
    questions: previous.size + fresh,
    accuracy: accuracy(correct, graded),
    days: days.size,
    longest,
    current,
    today: daily.size,
    firstAccuracy: accuracy(firstCorrect, todayGraded),
    corrected,
    fresh,
    repeated: daily.size - fresh,
    credit: todayGraded ? credit : null,
    weekQuestions: week.size,
    weekAccuracy: accuracy(weekCorrect, weekGraded),
    weekDays: [...days].filter((day) => day >= today - 6).length,
  }
}
