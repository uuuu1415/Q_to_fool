import { useMemo, useState } from 'react'
import { Bookmark, BookX } from 'lucide-react'
import { levels } from '../../contracts/catalog'
import { commands } from '../../services/commands'
import { useApp } from '../../stores/workspace'
import { filterQuestions } from '../banks/filter'
import { QuestionSearch } from '../banks/QuestionFilter'
import { questionLabel, useQuestions } from './questions'
import { isCorrect, mistakes } from './study'
import '../../styles/saved-questions.css'

export function SavedQuestions({ favorites }: { favorites: boolean }) {
  const study = useApp((s) => s.study)
  const grading = useApp((s) => s.grading)
  const byId = useQuestions((s) => s.byId)
  const [query, setQuery] = useState('')
  const questions = useMemo(() => {
    const ids = favorites ? study.favorites : mistakes(study)
    return ids.flatMap((id) => byId.get(id) ?? [])
  }, [byId, favorites, study])
  const wrongCounts = useMemo(() => {
    const counts = new Map<number, number>()
    if (!favorites) {
      for (const attempt of study.attempts) {
        const q = byId.get(attempt.id)
        if (q && !isCorrect(attempt, q)) counts.set(q.id, (counts.get(q.id) ?? 0) + 1)
      }
    }
    return counts
  }, [byId, favorites, study.attempts])
  const items = filterQuestions(questions, query)
  const Mark = favorites ? Bookmark : BookX
  const remove = favorites ? '取消收藏' : '移出错题本'
  const action = favorites ? '练习' : '重练'
  return (
    <section className="saved-questions">
      <header className="saved-toolbar">
        <h2>{favorites ? '收藏夹' : '错题本'}</h2>
        <span aria-live="polite">{items.length} 题</span>
        {questions.length > 0 && (
          <>
            <QuestionSearch query={query} onChange={setQuery} />
            <button
              className="saved-practice"
              disabled={grading || !items.length}
              onClick={() =>
                commands.invoke(
                  'study.practiceList',
                  items.map((q) => q.id),
                )
              }
            >
              {query.trim() ? '练习这组' : '全部' + action}
            </button>
          </>
        )}
      </header>
      {items.length ? (
        <ul className="saved-list">
          {items.map((q) => {
            const tags = [...new Set([q.topic, ...q.tags])].filter(Boolean).join(' · ')
            const number = questionLabel(q.id)
            const wrong = wrongCounts.get(q.id)
            return (
              <li key={q.id}>
                <button
                  className="saved-question"
                  disabled={grading}
                  onClick={() => commands.invoke('study.practiceList', [q.id])}
                >
                  <span className="saved-number">{number}</span>
                  <span className="saved-main">
                    <span className="saved-text">{q.text}</span>
                    <span className="saved-meta">
                      {!!q.difficulty && (
                        <span data-level={q.difficulty}>{levels[q.difficulty]}</span>
                      )}
                      {tags && (
                        <span className="saved-tags" title={tags}>
                          {tags}
                        </span>
                      )}
                      {!favorites && <span>{wrong ? `答错 ${wrong} 次` : '手动加入'}</span>}
                    </span>
                  </span>
                  <span className="saved-action">{action}</span>
                </button>
                <button
                  className="saved-remove"
                  aria-label={remove + ' ' + number}
                  title={remove}
                  onClick={() =>
                    commands.invoke('study.mark', {
                      id: q.id,
                      kind: favorites ? 'favorite' : 'mistake',
                      enabled: false,
                    })
                  }
                >
                  <Mark fill={favorites ? 'currentColor' : 'none'} />
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="saved-empty">
          {questions.length ? '没有匹配的题目' : favorites ? '还没有收藏的题目' : '错题本是空的'}
        </p>
      )}
    </section>
  )
}
