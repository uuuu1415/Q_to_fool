import { questionLabel } from '../study/questions'
import { buildHistory } from './history'
import { loadProfile } from '../../app/persistence'
import type { AgentProfile, ChatMessage, ChatSession } from '../../contracts/desktop'
import { ask, desktop, saveProfile, stop } from '../../services/desktop'
import { newThread, state, update } from '../../stores/workspace'
import { contextFor, current } from '../study/study'

export const activeThread = () => state().sessions.find((x) => x.id === state().active)!
export function editThread(id: string, patch: Partial<ChatSession>) {
  update((s) => ({ sessions: s.sessions.map((t) => (t.id === id ? { ...t, ...patch } : t)) }))
}
export function createThread() {
  const t = newThread()
  update((s) => ({ sessions: [t, ...s.sessions], active: t.id }))
}
export function deleteThread(id: string) {
  cancel(id)
  const remaining = state().sessions.filter((t) => t.id !== id)
  if (!remaining.length) remaining.push(newThread())
  update({ sessions: remaining, active: state().active === id ? remaining[0].id : state().active })
}

export async function configure(profile: AgentProfile, key: string, clear: boolean) {
  if (!desktop) throw Error('请在 Windows 应用中配置服务。')
  try {
    const [saved, hasKey] = await saveProfile({ profile, key: key || null, clear })
    update({ profile: saved, hasKey, profileWarning: '' })
    return saved
  } catch (error) {
    await loadProfile()
    throw error
  }
}
export function cancel(id: string) {
  const requestId = state().pending[id]
  if (requestId) void stop(requestId).catch(() => {})
}
export async function sendMessage(input: string) {
  const { profile, study: lesson, share, pending } = state()
  const t = activeThread()
  const text = input.trim()
  if (!text || pending[t.id] || !profile.base || (t.endpoint && t.endpoint !== profile.base)) return
  const id = crypto.randomUUID()
  const context = contextFor(lesson, share, lesson.page === 'practice')
  const user: ChatMessage = {
    role: 'user',
    text,
    question: context.question?.id,
    context: JSON.stringify(context),
  }
  const messages = [...t.messages, user]
  editThread(t.id, {
    messages,
    draft: '',
    title: t.renamed || t.messages.length ? t.title : Array.from(text).slice(0, 22).join(''),
  })
  update((s) => ({ pending: { ...s.pending, [t.id]: id } }))
  let reply: ChatMessage
  try {
    const history = buildHistory(messages, share)
    const result = await ask({
      id,
      base: profile.base,
      turn: { context, messages: history },
    })
    reply = { role: 'assistant', text: result.text || '请确认以下操作。', actions: result.actions }
  } catch (error) {
    reply = { role: 'assistant', text: String(error), failed: true }
  }
  const latest = state().sessions.find((x) => x.id === t.id)
  if (latest && state().pending[t.id] === id) {
    editThread(t.id, {
      messages: [...latest.messages, reply],
      endpoint: reply.failed ? latest.endpoint : profile.base,
      draft: reply.failed && !latest.draft ? text : latest.draft,
    })
  }
  update((s) => {
    const next = { ...s.pending }
    delete next[t.id]
    return { pending: next }
  })
}

export function tutor(mode: 'hint' | 'why' | 'review') {
  const q = current(state().study)
  if (
    activeThread().draft ||
    state().pending[state().active] ||
    (activeThread().endpoint && activeThread().endpoint !== state().profile.base)
  )
    createThread()
  const prompt = {
    hint: '请只给我第一步提示，先不要告诉我答案。',
    why: '结合我的选择分析这题的解法和易错点，再出一道相似题。',
    review: '根据我的错题分布给我一个短复习计划，并提议开始错题练习。',
  }
  editThread(state().active, {
    draft: mode === 'review' ? prompt.review : questionLabel(q.id) + ' ' + prompt[mode],
  })
  update({ chat: true })
}
