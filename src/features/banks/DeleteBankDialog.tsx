import { useLayoutEffect, useRef, useState } from 'react'
import type { QuestionBank } from '../../contracts/catalog'
import { commands } from '../../services/commands'

export function DeleteBankDialog({ bank, close }: { bank: QuestionBank; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  async function remove() {
    setBusy(true)
    try {
      await commands.invoke('bank.delete', bank.id)
      close()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }
  return (
    <dialog
      ref={dialog}
      className="bank-editor bank-delete"
      aria-labelledby="delete-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <h2 id="delete-title">删除「{bank.name}」？</h2>
      <p>只删除这个题库，保留所有题目和答题记录。</p>
      {error && <p role="alert">{error}</p>}
      <footer>
        <button autoFocus disabled={busy} onClick={close}>
          取消
        </button>
        <button disabled={busy} onClick={remove}>
          {busy ? '删除中…' : '删除题库'}
        </button>
      </footer>
    </dialog>
  )
}
