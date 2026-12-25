import { useId, useMemo, useState } from 'react'
import {
  Archive,
  ArrowRightLeft,
  ChevronDown,
  CornerDownLeft,
  Database,
  GitFork,
  Layers,
  ListOrdered,
  Network,
  Search,
  Tag,
  Terminal,
  Workflow,
  type LucideIcon,
} from 'lucide-react'
import type { Question } from '../../contracts/catalog'
import { filterQuestions, type TagMatch } from './filter'
import '../../styles/question-filter.css'

const icons = new Map<string, [LucideIcon, number]>([
  ['队列', [ListOrdered, 214]],
  ['栈', [Layers, 266]],
  ['先进先出', [ArrowRightLeft, 161]],
  ['后进先出', [CornerDownLeft, 32]],
  ['树', [GitFork, 195]],
  ['图', [Network, 276]],
  ['算法', [Workflow, 34]],
  ['数据库', [Database, 211]],
  ['shell', [Terminal, 143]],
])

function TagIcon({ tag }: { tag: string }) {
  // 同一标签在不同题库里保持相同颜色。
  const [Icon, hue] = icons.get(tag.toLowerCase()) ?? [
    Tag,
    Array.from(tag).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 0),
  ]
  return <Icon aria-hidden style={{ color: `hsl(${hue} 75% var(--icon-lightness))` }} />
}

export function QuestionSearch({
  query,
  onChange,
}: {
  query: string
  onChange: (value: string) => void
}) {
  return (
    <label className="question-search">
      <Search aria-hidden />
      <input
        type="search"
        aria-label="查找题目"
        placeholder="题号、标签或关键词"
        value={query}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.preventDefault()
        }}
      />
    </label>
  )
}

export function useQuestionFilter(questions: readonly Question[]) {
  const panelId = useId()
  const [query, setQuery] = useState('')
  const [selection, setSelection] = useState<string[]>([])
  const [match, setMatch] = useState<TagMatch>('all')
  const tags = useMemo(() => [...new Set(questions.flatMap((q) => q.tags))], [questions])
  const selected = useMemo(() => selection.filter((tag) => tags.includes(tag)), [selection, tags])
  const items = useMemo(
    () => filterQuestions(questions, query, selected, match),
    [questions, query, selected, match],
  )

  function reset() {
    setSelection([])
    setMatch('all')
    setQuery('')
  }

  function toggle(tag: string) {
    setSelection(selected.includes(tag) ? selected.filter((t) => t !== tag) : [...selected, tag])
  }

  const controls = (
    <div className="question-filter">
      <div className="filter-row">
        <div className="tag-strip">
          <div className="quick-tags" role="group" aria-label="按标签快速查找">
            <button type="button" aria-pressed={!selected.length && !query.trim()} onClick={reset}>
              <Archive aria-hidden />
              全部题目
            </button>
            {tags.map((tag) => (
              <button
                key={tag}
                type="button"
                title={tag}
                aria-pressed={selected.includes(tag)}
                onClick={() => setSelection([tag])}
              >
                <TagIcon tag={tag} />
                <span>{tag}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="filter-tools">
          <QuestionSearch query={query} onChange={setQuery} />
          <button className="advanced-toggle" type="button" popoverTarget={panelId}>
            高级{selected.length > 1 && ' · ' + selected.length}
            <ChevronDown aria-hidden />
          </button>
        </div>
      </div>
      <div className="advanced-tags" id={panelId} popover="auto" role="group" aria-label="高级查找">
        <div className="tag-match">
          <strong>组合标签</strong>
          <div role="group" aria-label="匹配方式">
            <button type="button" aria-pressed={match === 'all'} onClick={() => setMatch('all')}>
              同时包含
            </button>
            <button type="button" aria-pressed={match === 'any'} onClick={() => setMatch('any')}>
              包含任一
            </button>
          </div>
        </div>
        <div className="tag-choices">
          {tags.map((tag) => (
            <label key={tag}>
              <input
                type="checkbox"
                checked={selected.includes(tag)}
                onChange={() => toggle(tag)}
              />
              <span>{tag}</span>
            </label>
          ))}
          {!tags.length && <span>暂无标签</span>}
        </div>
        <div className="tag-actions">
          <button type="button" onClick={reset}>
            重置
          </button>
          <button type="button" popoverTarget={panelId} popoverTargetAction="hide">
            查看 {items.length} 题
          </button>
        </div>
      </div>
    </div>
  )
  return { items, controls }
}
