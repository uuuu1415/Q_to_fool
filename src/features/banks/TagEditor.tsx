import { useState, type FormEvent } from 'react'
import { levels, type Question } from '../../contracts/catalog'
import { commands } from '../../services/commands'

export function TagEditor({ question }: { question: Question }) {
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (saving) return
    const fields = new FormData(e.currentTarget)
    const text = String(fields.get('tags'))
    setSaving(true)
    try {
      await commands.invoke('question.tags', {
        id: question.id,
        tags: text.split(/[,，、]/),
        difficulty: Number(fields.get('difficulty')),
      })
      setEditing(false)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    } finally {
      setSaving(false)
    }
  }
  if (!editing)
    return (
      <div className="tag-editor">
        <button
          onClick={() => {
            setError('')
            setEditing(true)
          }}
        >
          编辑标签和难度
        </button>
      </div>
    )
  return (
    <form className="tag-editor" onSubmit={save}>
      <select
        aria-label="题目难度"
        name="difficulty"
        defaultValue={question.difficulty ?? 0}
        disabled={saving}
      >
        {levels.map((name, i) => (
          <option key={name} value={i}>
            {name}
          </option>
        ))}
      </select>
      <input
        autoFocus
        name="tags"
        aria-label="题目标签"
        disabled={saving}
        defaultValue={question.tags.join('，')}
        placeholder="用逗号分隔标签"
      />
      <button type="submit" disabled={saving}>
        保存
      </button>
      <button type="button" disabled={saving} onClick={() => setEditing(false)}>
        取消
      </button>
      <small>用逗号分隔标签，修改会同步到引用这道题的所有题库。</small>
      {error && <span role="alert">{error}</span>}
    </form>
  )
}
