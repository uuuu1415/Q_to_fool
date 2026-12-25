import { useMemo, useState, type MouseEventHandler } from 'react'
import { BookOpen, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react'
import { levels, type QuestionBank } from '../../contracts/catalog'
import { useApp } from '../../stores/workspace'
import { isCorrect } from '../study/study'
import { commands } from '../../services/commands'
import { useDesktopMenu } from '../../layouts/ContextMenu'
import { useContentTransition } from '../../layouts/useContentTransition'
import { useQuestions, questionLabel } from '../study/questions'
import { useBanks } from './catalog'
import { BankEditor } from './BankEditor'
import { DeleteBankDialog } from './DeleteBankDialog'
import { useQuestionFilter } from './QuestionFilter'
import { TagEditor } from './TagEditor'

function BankCard({
  bank,
  stats,
  onContextMenu,
}: {
  bank: QuestionBank
  stats: ReadonlyMap<number, { correct: number; total: number }>
  onContextMenu: MouseEventHandler<HTMLButtonElement>
}) {
  const byId = useQuestions((s) => s.byId)
  let total = 0,
    correct = 0,
    sum = 0,
    count = 0
  for (const id of bank.questionIds) {
    const stat = stats.get(id)
    if (stat) {
      total += stat.total
      correct += stat.correct
    }
    const level = byId.get(id)?.difficulty
    if (level) {
      count++
      sum += level
    }
  }
  const level = bank.meta?.difficulty || (count ? Math.round(sum / count) : 0)
  const subject = [bank.meta?.subject, bank.meta?.category].filter(Boolean).join(' / ')
  return (
    <button
      className="bank-card"
      onContextMenu={onContextMenu}
      onClick={() => commands.invoke('bank.open', bank.id)}
    >
      <span className="bank-line">
        <strong>{bank.name}</strong>
        <span>{bank.questionIds.length} 题</span>
      </span>
      <span className="bank-description">{bank.description || '暂无介绍'}</span>
      <span className="bank-labels">
        {subject && <span title={subject}>{subject}</span>}
        {bank.meta?.tags.map((tag) => (
          <span key={tag} className="bank-tag">
            {tag}
          </span>
        ))}
      </span>
      <span className="bank-stats">
        <span data-level={level}>{levels[level]}</span>
        <span title="包含这些题目的所有作答">
          正确率　{total ? Math.round((correct * 100) / total) + '%' : '—'}
        </span>
      </span>
    </button>
  )
}

function QuestionList({ bank }: { bank: QuestionBank }) {
  const byId = useQuestions((s) => s.byId)
  const questions = useMemo(
    () => bank.questionIds.map((id) => byId.get(id)).filter((q) => q !== undefined),
    [bank.questionIds, byId],
  )
  const { items, controls } = useQuestionFilter(questions)
  return (
    <>
      {bank.description && <p className="bank-intro">{bank.description}</p>}
      {questions.length !== bank.questionIds.length && <p role="alert">部分题目不可用</p>}
      {!bank.questionIds.length ? (
        <p className="bank-intro">题库还是空的，点击「编辑题库」添加题目。</p>
      ) : (
        controls
      )}
      <div className="bank-questions">
        {questions.length > 0 && !items.length && <p className="bank-intro">没有匹配的题目</p>}
        {items.map((q) => (
          <details key={q.id}>
            <summary>
              <span className="question-number">{questionLabel(q.id)}</span>
              <span>
                {q.text}
                <span className="question-tags">
                  <span data-level={q.difficulty}>{levels[q.difficulty ?? 0]}</span>
                  {q.tags.map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </span>
              </span>
              <ChevronRight />
            </summary>
            {!q.format && (
              <ol type="A">
                {q.options.map((option, i) => (
                  <li key={i}>{option}</li>
                ))}
              </ol>
            )}
            <TagEditor question={q} />
          </details>
        ))}
      </div>
    </>
  )
}

export function BankPage() {
  const { banks, selected, error } = useBanks()
  const attempts = useApp((s) => s.study.attempts)
  const byId = useQuestions((s) => s.byId)
  const stats = useMemo(() => {
    const counts = new Map<number, { total: number; correct: number }>()
    for (const attempt of attempts) {
      const q = byId.get(attempt.id)
      if (!q) continue
      const value = counts.get(q.id) ?? { correct: 0, total: 0 }
      value.total++
      if (isCorrect(attempt, q)) value.correct++
      counts.set(q.id, value)
    }
    return counts
  }, [attempts, byId])
  // null 表示关闭，'new' 表示新建。右击编辑不必先进入题库。
  const [editing, setEditing] = useState<QuestionBank | 'new' | null>(null)
  const [deleting, setDeleting] = useState<QuestionBank | null>(null)
  const { showMenu, menu } = useDesktopMenu('题库操作')
  const bank = banks.find((b) => b.id === selected)
  const content = useContentTransition(String(selected), bank ? 'right' : 'left')
  return (
    <section
      className="bank-page"
      onContextMenu={(event) => {
        if (error || bank || editing || deleting || event.defaultPrevented) return
        if (event.target instanceof Element && event.target.closest('button')) return
        showMenu(event, [{ text: '新建题库', icon: Plus, run: () => setEditing('new') }])
      }}
    >
      <div className="bank-bar">
        {bank ? (
          <div className="bank-trail">
            <button onClick={() => commands.invoke('bank.open', null)}>题库</button>
            <ChevronRight />
            <h2>{bank.name}</h2>
          </div>
        ) : (
          <h2>题库</h2>
        )}
        {!error && (
          <div className="bank-tools">
            {bank && bank.questionIds.length > 0 && (
              <button
                className="bank-action"
                onClick={() =>
                  commands.invoke('study.configure', { source: bank.id, order: 'sequential' })
                }
              >
                开始练习
              </button>
            )}
            <button className="bank-action" onClick={() => setEditing(bank ?? 'new')}>
              {bank ? <Pencil /> : <Plus />}
              {bank ? '编辑题库' : '新建题库'}
            </button>
            {bank && (
              <button
                className="bank-trash"
                title="删除题库"
                aria-label="删除题库"
                onClick={() => setDeleting(bank)}
              >
                <Trash2 />
              </button>
            )}
          </div>
        )}
      </div>
      <section ref={content} key={selected ?? 'list'}>
        {error ? (
          <p role="alert">{error}</p>
        ) : bank ? (
          <QuestionList bank={bank} />
        ) : (
          <div className="bank-grid">
            {banks.map((item) => (
              <BankCard
                key={item.id}
                bank={item}
                stats={stats}
                onContextMenu={(event) =>
                  showMenu(event, [
                    {
                      text: '打开题库',
                      icon: BookOpen,
                      run: () => commands.invoke('bank.open', item.id),
                    },
                    { text: '编辑题库', icon: Pencil, run: () => setEditing(item) },
                    { text: '删除题库', icon: Trash2, run: () => setDeleting(item), danger: true },
                  ])
                }
              />
            ))}
          </div>
        )}
      </section>
      {!bank && !editing && !deleting && !error && menu}
      {deleting && <DeleteBankDialog bank={deleting} close={() => setDeleting(null)} />}
      {editing && (
        <BankEditor bank={editing === 'new' ? undefined : editing} close={() => setEditing(null)} />
      )}
    </section>
  )
}
