import { useState, useMemo, useEffect, useRef } from 'react'
import { Bookmark, BookX, Check, X, LibraryBig, ChevronLeft } from 'lucide-react'
import { AnswerSheet } from './AnswerSheet'
import { useBanks } from '../banks/catalog'
import { askStudy } from '../../app/commands'
import {
  levels,
  orders,
  type PracticeOrder,
  type PracticeSource,
  type Json,
  type Question,
} from '../../contracts/catalog'
import { commands } from '../../services/commands'
import { useApp } from '../../stores/workspace'
import { Fallback } from '../plugins/PluginRegion'
import { findQuestionType, useUiPlugins } from '../plugins/uiRegistry'
import { questionLabel, useQuestions } from './questions'
import { explainQuestion } from './grading'
import { practiceIds, unfinished } from './queue'
import { answered, isCorrect, mistakes, roundAnswer } from './study'
import '../../styles/practice.css'

type Option = { id: string; text: string }
const labels: Record<string, string> = {
  multiple: '多选题',
  boolean: '判断题',
  blank: '填空题',
  math: '解答题',
}

function optionsFor(q: Question): Option[] {
  if (!q.format) return q.options.map((text, i) => ({ id: String(i), text }))
  if (q.format.type === 'boolean')
    return [
      { id: 'true', text: '正确' },
      { id: 'false', text: '错误' },
    ]
  if (q.format.type === 'multiple') return (q.format.data as { options: Option[] }).options
  return []
}

function correctIds(q: Question) {
  if (!q.format) return [String(q.answer)]
  const { type, data } = q.format
  if (type === 'multiple') return (data as { answer: string[] }).answer
  if (type === 'boolean') return [String((data as { answer: boolean }).answer)]
  return []
}

function Exercise({ q }: { q: Question }) {
  const { study, grading, enabledUiPlugins } = useApp()
  const installed = useUiPlugins()
  const mainAction = useRef<HTMLButtonElement>(null)
  const resultPanel = useRef<HTMLDivElement>(null)
  const explanationPanel = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')
  const [explainError, setExplainError] = useState('')
  const [explanation, setExplanation] = useState('')
  const [loading, setLoading] = useState(false)
  const result = roundAnswer(study, q.id)
  const response = result && ('choice' in result ? result.choice : result.response)
  const draft = study.drafts[q.id]
  const answer = result ? response : draft
  const picked = Array.isArray(answer)
    ? answer.map((v) => (v == null ? '' : String(v)))
    : answer == null
      ? []
      : [String(answer)]
  const type = q.format?.type
  const options = optionsFor(q)
  const solution = result ? correctIds(q) : []
  const multiple = type === 'multiple'
  const custom = q.format && type !== 'math' && type !== 'blank' && !options.length
  const plugin = custom && type ? findQuestionType(type, installed, enabledUiPlugins) : undefined
  const count =
    q.format?.type === 'blank' ? (q.format.data as { answers: string[][] }).answers.length : 1
  const ready = answered(study, q.id)
  const batch = study.batch && study.queue.some((id) => !roundAnswer(study, id))
  const pending = batch ? study.queue.findIndex((id) => !answered(study, id)) : -1
  const complete = batch && pending < 0
  const final = study.index + 1 === study.queue.length
  const favorite = study.favorites.includes(q.id)
  const marked = useMemo(() => mistakes(study).includes(q.id), [study, q.id])
  const nextPending = final
    ? study.queue.findIndex((id) => id !== q.id && !roundAnswer(study, id))
    : -1
  useEffect(() => {
    if (result || error) resultPanel.current?.scrollIntoView({ block: 'nearest' })
  }, [result, error])
  useEffect(() => {
    if (explanation || explainError) explanationPanel.current?.scrollIntoView({ block: 'nearest' })
  }, [explanation, explainError])
  useEffect(() => {
    if (!options.length || grading) return
    function shortcut(e: KeyboardEvent) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing)
        return
      if (
        e.target instanceof Element &&
        e.target.closest(
          'input:not([type=radio],[type=checkbox]), textarea, select, [contenteditable], [inert]',
        )
      )
        return
      if (document.querySelector(':popover-open,dialog[open],.veil,.chat')) return
      if (e.key === 'Enter') {
        if (e.target instanceof HTMLButtonElement) return
        e.preventDefault()
        mainAction.current?.click()
        return
      }
      if (result) return
      const index = /^[a-z]$/i.test(e.key)
        ? e.key.toUpperCase().charCodeAt(0) - 65
        : Number(e.key) - 1
      if (options[index]) {
        e.preventDefault()
        choose(options[index].id)
        mainAction.current
          ?.closest('.practice-page')
          ?.querySelectorAll<HTMLInputElement>('.lesson-option input')
          [index]?.focus()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  })

  function save(response: Json) {
    void commands.invoke('study.draft', { id: q.id, response })
  }
  function submit(answer: Json) {
    setError('')
    if (batch) {
      save(answer)
      return
    }
    commands
      .invoke('study.submit', { id: q.id, response: answer })
      .catch((e) => setError(String(e)))
  }
  function choose(id: string) {
    if (multiple) save(picked.includes(id) ? picked.filter((v) => v !== id) : [...picked, id])
    else save(type === 'boolean' ? id === 'true' : Number(id))
  }
  function next() {
    if (final && nextPending >= 0) {
      void commands.invoke('study.jump', nextPending)
      return
    }
    setExplanation('')
    setError('')
    void commands.invoke('study.next')
  }
  async function explain() {
    setLoading(true)
    setExplainError('')
    try {
      setExplanation(await explainQuestion(q, answer, askStudy))
    } catch (e) {
      setExplainError(String(e))
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <div className="practice-body" data-split={q.passage?.trim() ? 'true' : undefined}>
        {q.passage?.trim() && (
          <article className="reading-pane" aria-label="阅读材料" tabIndex={0}>
            <div className="reading-content">
              <h3>阅读材料</h3>
              <p>{q.passage}</p>
            </div>
          </article>
        )}
        <section className="question-pane" aria-label="作答">
          <div className="lesson exercise">
            <header>
              <strong>第 {study.index + 1} 题</strong>
              <span>{type ? (labels[type] ?? '插件题') : '单选题'}</span>
              <span data-level={q.difficulty}>{levels[q.difficulty ?? 0]}</span>
              <span className="lesson-topic">{q.topic}</span>
              <span className="exercise-id">{questionLabel(q.id)}</span>
              <div className="lesson-marks">
                <button
                  title={favorite ? '取消收藏' : '收藏'}
                  aria-pressed={favorite}
                  onClick={() =>
                    commands.invoke('study.mark', {
                      id: q.id,
                      kind: 'favorite',
                      enabled: !favorite,
                    })
                  }
                >
                  <Bookmark fill={favorite ? 'currentColor' : 'none'} />
                </button>
                <button
                  title={marked ? '移出错题本' : '加入错题本'}
                  aria-pressed={marked}
                  onClick={() =>
                    commands.invoke('study.mark', { id: q.id, kind: 'mistake', enabled: !marked })
                  }
                >
                  <BookX />
                </button>
              </div>
            </header>
            <h2 id="question-text">{q.text}</h2>
            <fieldset disabled={grading || !!result} aria-labelledby="question-text">
              {options.map(({ id, text }, i) => {
                const selected = picked.includes(id)
                const mark =
                  result && (solution.includes(id) ? 'right' : selected ? 'wrong' : undefined)
                return (
                  <label className="lesson-option" key={id} data-mark={mark}>
                    <input
                      type={multiple ? 'checkbox' : 'radio'}
                      name="choice"
                      checked={selected}
                      onChange={() => choose(id)}
                    />
                    <span className="option-letter">{String.fromCharCode(65 + i)}.</span>
                    <span>{text}</span>
                    {mark && (
                      <small>
                        {mark === 'wrong' ? (
                          <X aria-label="你的错选" />
                        ) : (
                          <Check aria-label="正确答案" />
                        )}
                      </small>
                    )}
                  </label>
                )
              })}
              {type === 'math' && (
                <textarea
                  aria-label="解答过程"
                  placeholder="写下解答过程"
                  rows={6}
                  value={picked[0] ?? ''}
                  onChange={(e) => save(e.target.value)}
                />
              )}
              {type === 'blank' &&
                Array.from({ length: count }, (_, i) => (
                  <input
                    key={i}
                    name="answer"
                    aria-label={'第' + (i + 1) + '空'}
                    placeholder={'第 ' + (i + 1) + ' 空'}
                    value={picked[i] ?? ''}
                    onChange={(e) => {
                      const copy = [...picked]
                      copy[i] = e.target.value
                      save(copy)
                    }}
                  />
                ))}
              {custom &&
                !result &&
                (plugin && q.format ? (
                  <Fallback original={<p>题型加载失败</p>}>
                    <plugin.Answer question={q} draft={draft} batch={batch} submit={submit} />
                  </Fallback>
                ) : (
                  <p>未启用题型插件　{type}</p>
                ))}
            </fieldset>
            <div ref={resultPanel}>
              {result && (
                <div className="lesson-result" role="status">
                  <strong>{isCorrect(result, q) ? '回答正确' : '回答错误'}</strong>
                  {!!solution.length && (
                    <span>
                      正确答案　
                      {options
                        .flatMap(({ id }, i) =>
                          solution.includes(id) ? [String.fromCharCode(65 + i)] : [],
                        )
                        .join('、')}
                    </span>
                  )}
                  {q.format?.type === 'blank' && (
                    <p>
                      参考答案　
                      {(q.format.data as { answers: string[][] }).answers
                        .map((a) => a.join(' / '))
                        .join('，')}
                    </p>
                  )}
                  {'feedback' in result && <p>{result.feedback}</p>}
                  {q.why && <p>{q.why}</p>}
                </div>
              )}
              {error && <p role="alert">{error}</p>}
            </div>
            <div ref={explanationPanel} aria-live="polite">
              {explanation && (
                <div className="lesson-result">
                  <strong>AI 解析</strong>
                  <p>{explanation}</p>
                </div>
              )}
              {explainError && <p role="alert">{explainError}</p>}
            </div>
          </div>
        </section>
      </div>
      <footer className="practice-actions">
        <AnswerSheet />
        {batch ? (
          <span className="key-hint">
            已答 {study.queue.filter((id) => answered(study, id)).length} / {study.queue.length}
          </span>
        ) : study.batch && result ? (
          <span className="key-hint">
            答对 {study.queue.filter((id) => roundAnswer(study, id)?.correct).length} /{' '}
            {study.queue.length}
          </span>
        ) : (
          options.length > 0 &&
          !result && (
            <span className="key-hint">
              按 A–{String.fromCharCode(64 + options.length)} 选择，回车提交
            </span>
          )
        )}
        <div className="practice-buttons">
          <button
            className="practice-prev"
            aria-label="上一题"
            disabled={grading || study.index === 0}
            onClick={() => commands.invoke('study.jump', study.index - 1)}
          >
            <ChevronLeft />
            <span>上一题</span>
          </button>
          <button disabled={loading} onClick={explain}>
            {loading ? '生成中…' : explanation ? '重新解析' : 'AI 解析'}
          </button>
          {!batch && !result && (!final || custom || nextPending >= 0) && (
            <button disabled={grading} onClick={next}>
              {final ? (nextPending >= 0 ? '回到未答' : '重新练习') : '跳过'}
            </button>
          )}
          {batch ? (
            <button
              ref={mainAction}
              className="lesson-primary"
              disabled={grading || (final && pending === study.index)}
              onClick={() => {
                if (complete) {
                  setError('')
                  void commands.invoke('study.submitAll').catch((e) => setError(String(e)))
                } else if (final) void commands.invoke('study.jump', pending)
                else void commands.invoke('study.next')
              }}
            >
              {grading
                ? '判题中…'
                : complete
                  ? '整组交卷'
                  : final
                    ? pending === study.index
                      ? '整组交卷'
                      : '回到未答'
                    : '下一题'}
            </button>
          ) : result ? (
            <button ref={mainAction} className="lesson-primary" onClick={next}>
              {final ? (nextPending >= 0 ? '回到未答' : '再练一遍') : '下一题'}
            </button>
          ) : (
            !custom && (
              <button
                ref={mainAction}
                className="lesson-primary"
                disabled={grading || !ready}
                onClick={() => submit(draft)}
              >
                {grading ? '判题中…' : '提交答案'}
              </button>
            )
          )}
        </div>
      </footer>
    </>
  )
}

export function Practice() {
  const roundId = useApp((s) => s.study.roundId)
  return <PracticeRound key={roundId} />
}

type PracticeSettings = {
  source: PracticeSource
  order: PracticeOrder
  batch: boolean
  skipCompleted: boolean
}

function PracticeRound() {
  const { source, order, index, queue, fullQueue, batch, roundId, attempts, drafts } = useApp(
    (s) => s.study,
  )
  const grading = useApp((s) => s.grading)
  const banks = useBanks((s) => s.banks)
  const id = queue[index]
  const q = useQuestions((s) => s.byId.get(id))
  const active =
    typeof source === 'number' && !banks.some((b) => b.id === source) ? 'custom' : source
  const [pending, setPending] = useState<PracticeSettings | null>(null)
  const settings = pending ?? { source: active, order, batch, skipCompleted: !!fullQueue }
  const playing = !!roundId && !!q
  const live = playing && !pending
  const count = useMemo(() => {
    if (live) return queue.length
    const ids = practiceIds({ queue, fullQueue }, settings.source, banks)
    return settings.skipCompleted ? unfinished(ids, attempts).length : ids.length
  }, [live, queue, fullQueue, settings.source, settings.skipCompleted, banks, attempts])
  const allDone =
    useMemo(
      () => live && !fullQueue && attempts.length >= queue.length && !unfinished(queue, attempts).length,
      [live, fullQueue, queue, attempts],
    ) && !queue.some((id) => drafts[id] !== undefined)

  return (
    <div className="practice-page" data-setup={!playing || undefined} aria-label="练习">
      <div className="practice-tools">
        {!playing && (
          <div className="practice-heading">
            <h2>练习</h2>
            <span>{count ? `共 ${count} 题` : '已全部完成'}</span>
          </div>
        )}
        <label>
          <LibraryBig />
          <select
            aria-label="练习题库"
            disabled={grading}
            value={settings.source}
            onChange={(e) =>
              setPending({
                ...settings,
                source: e.target.value === 'all' ? 'all' : Number(e.target.value),
              })
            }
          >
            <option value="all">全部题目</option>
            {active === 'custom' && (
              <option value="custom" disabled>
                当前练习
              </option>
            )}
            {banks.map((bank) => (
              <option key={bank.id} value={bank.id} disabled={!bank.questionIds.length}>
                {bank.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <select
            aria-label="刷题顺序"
            disabled={grading}
            value={settings.order}
            onChange={(e) =>
              setPending({ ...settings, order: e.target.value as PracticeOrder })
            }
          >
            {Object.entries(orders).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <select
            aria-label="提交方式"
            disabled={grading}
            value={settings.batch ? 'batch' : 'single'}
            onChange={(e) => setPending({ ...settings, batch: e.target.value === 'batch' })}
          >
            <option value="single">逐题提交</option>
            <option value="batch">整组提交</option>
          </select>
        </label>
        <button
          className="practice-start practice-skip"
          aria-pressed={settings.skipCompleted}
          disabled={grading || allDone}
          title={allDone ? '已全部完成' : '跳过有提交记录的题目，包括答错的题目'}
          onClick={() => {
            const skipCompleted = !settings.skipCompleted
            if (live) void commands.invoke('study.skipCompleted', skipCompleted)
            else setPending({ ...settings, skipCompleted })
          }}
        >
          <Check aria-hidden="true" />
          跳过已完成
        </button>
        {live ? (
          <button className="practice-start" disabled={grading} onClick={() => setPending(settings)}>
            重新开始
          </button>
        ) : (
          <div className="practice-confirm">
            <button
              className="practice-start lesson-primary"
              disabled={grading || !count}
              onClick={() => commands.invoke('study.configure', settings)}
            >
              {count ? '开始练习' : '已全部完成'}
            </button>
            {playing && (
              <button className="practice-start" onClick={() => setPending(null)}>
                取消
              </button>
            )}
          </div>
        )}
        {playing && (
          <div className="lesson-count">
            <progress value={index + 1} max={queue.length} aria-label="练习进度" />
            {index + 1} / {queue.length}
          </div>
        )}
      </div>
      {playing && <Exercise key={id} q={q} />}
    </div>
  )
}
