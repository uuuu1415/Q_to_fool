import { useId, useRef, useState } from 'react'
import { Grid2X2 } from 'lucide-react'
import { commands } from '../../services/commands'
import { useApp } from '../../stores/workspace'
import { questionLabel, useQuestions } from './questions'
import { answered, isCorrect, roundAnswer } from './study'

export function AnswerSheet() {
  const { study, grading } = useApp()
  const { queue, index } = study
  const byId = useQuestions((s) => s.byId)
  const sheet = useRef<HTMLDivElement>(null)
  const id = useId()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="sheet-toggle" popoverTarget={id} disabled={grading} aria-label="答题卡">
        <Grid2X2 />
        <span>答题卡</span>
      </button>
      <div
        className="answer-sheet"
        id={id}
        ref={sheet}
        popover="auto"
        role="group"
        aria-label="跳转到题目"
        onToggle={(e) => setOpen(e.newState === 'open')}
      >
        {open && (
          <>
            <div className="sheet-title">
              答题卡{' '}
              <span>
                已答 {queue.filter((id) => answered(study, id)).length} / {queue.length}
              </span>
            </div>
            <div className="sheet-grid">
              {queue.map((qid, i) => {
                const q = byId.get(qid)
                const result = roundAnswer(study, qid)
                const status =
                  result && q
                    ? isCorrect(result, q)
                      ? '正确'
                      : '错误'
                    : answered(study, qid)
                      ? '已答'
                      : '未答'
                return (
                  <button
                    key={qid}
                    data-status={status}
                    aria-current={i === index ? 'step' : undefined}
                    title={questionLabel(qid) + ' · ' + status}
                    aria-label={'第 ' + (i + 1) + ' 题，' + status}
                    onClick={() => {
                      sheet.current?.hidePopover()
                      void commands.invoke('study.jump', i)
                    }}
                  >
                    {i + 1}
                  </button>
                )
              })}
            </div>
          </>
        )}
      </div>
    </>
  )
}
