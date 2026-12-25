import { useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { levels, type QuestionBank } from '../../contracts/catalog'
import { commands } from '../../services/commands'
import { useQuestionFilter } from './QuestionFilter'
import { questionLabel, useQuestions } from '../study/questions'

export function BankEditor({ bank, close }: { bank?: QuestionBank; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState(bank?.name ?? '')
  const [description, setDescription] = useState(bank?.description ?? '')
  const [ids, setIds] = useState<readonly number[]>(bank?.questionIds ?? [])
  const selected = useMemo(() => new Set(ids), [ids])
  const questions = useQuestions((s) => s.items)
  const { items, controls } = useQuestionFilter(questions)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (saving || !name.trim()) return
    setSaving(true)
    try {
      const fields = new FormData(e.currentTarget)
      const value = (key: string) => String(fields.get(key) ?? '').trim()
      const meta = {
        subject: value('subject'),
        category: value('category'),
        difficulty: Number(value('difficulty')),
        tags: [
          ...new Set(
            value('tags')
              .split(/[,，、]/)
              .map((t) => t.trim())
              .filter(Boolean),
          ),
        ],
      }
      await commands.invoke('bank.save', {
        id: bank?.id,
        name,
        description,
        questionIds: ids,
        meta,
      })
      close()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
      setSaving(false)
    }
  }
  return (
    <dialog
      className="bank-editor"
      ref={dialog}
      aria-labelledby="bank-editor-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!saving) close()
      }}
    >
      <form onSubmit={save}>
        <header>
          <h2 id="bank-editor-title">{bank ? '编辑题库' : '新建题库'}</h2>
          <button type="button" aria-label="关闭题库编辑" disabled={saving} onClick={close}>
            <X />
          </button>
        </header>
        <label>
          名称
          <input
            autoFocus
            required
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          介绍
          <textarea
            rows={2}
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <div className="bank-fields">
          <label>
            学科
            <input name="subject" maxLength={40} defaultValue={bank?.meta?.subject} />
          </label>
          <label>
            分类
            <input name="category" maxLength={40} defaultValue={bank?.meta?.category} />
          </label>
          <label>
            难度
            <select name="difficulty" defaultValue={bank?.meta?.difficulty ?? 0}>
              {levels.map((name, i) => (
                <option key={i} value={i}>
                  {i ? name : '自动'}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          题库标签
          <input name="tags" placeholder="用逗号分隔" defaultValue={bank?.meta?.tags.join('，')} />
        </label>
        <div>题目 · 已选 {ids.length} 题</div>
        {controls}
        <div className="bank-picker">
          {items.map((q) => (
            <label key={q.id} title={[q.text, q.tags.join(' · ')].join('\n')}>
              <input
                type="checkbox"
                checked={selected.has(q.id)}
                onChange={(e) =>
                  setIds(e.target.checked ? [...ids, q.id] : ids.filter((id) => id !== q.id))
                }
              />
              <span className="question-number">{questionLabel(q.id)}</span>
              <span className="picker-text">
                {q.text}
                {q.tags.length > 0 && <small>{q.tags.join(' · ')}</small>}
              </span>
            </label>
          ))}
          {!items.length && <p>没有匹配的题目</p>}
        </div>
        {error && <span role="alert">{error}</span>}
        <footer>
          <button type="button" onClick={close} disabled={saving}>
            取消
          </button>
          <button type="submit" disabled={saving || !name.trim()}>
            {bank ? '保存' : '创建'}
          </button>
        </footer>
      </form>
    </dialog>
  )
}
