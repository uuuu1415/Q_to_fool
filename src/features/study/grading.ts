import type { Json, Question, TypedQuestion } from '../../contracts/catalog.ts'
import type { QuestionType } from '../plugins/uiRegistry.ts'
import type { Attempt } from './study.ts'

export type AskStudy = (context: unknown, prompt: string) => Promise<string>

export function explainQuestion(q: Question, answer: Json | undefined, ask: AskStudy) {
  const prompt = '请用中文逐步解析这道题，说明关键步骤和易错点。单选题答案下标从 0 开始。'
  return answer === undefined
    ? ask({ question: q }, prompt)
    : ask({ question: q, response: answer }, prompt + '请结合提供的作答分析思路。')
}

type Rule = { criterion: string; points: number }

export async function gradeMath(text: string, data: Json, work: Json, ask: AskStudy) {
  const { reference, rubric } = data as { reference: string; rubric: Rule[] }
  if (!rubric.length || typeof work !== 'string' || !work.trim()) throw Error('缺少评分点或解答')
  const reply = await ask(
    { text, reference, rubric, work },
    '按评分点顺序批改数学解答，允许等价解法。只返回 JSON，格式为 {"scores":[每项实得分],"feedback":"简述得分与扣分原因"}。',
  )
  const { scores, feedback } = JSON.parse(reply.replace(/^```(?:json)?\s*|\s*```$/gi, ''))
  if (
    !Array.isArray(scores) ||
    scores.length !== rubric.length ||
    rubric.some(
      ({ points }, i) => !Number.isFinite(scores[i]) || scores[i] < 0 || scores[i] > points,
    ) ||
    typeof feedback !== 'string'
  )
    throw Error('评分结果不完整，请重新提交')
  const total = rubric.reduce((sum, rule) => sum + rule.points, 0)
  const score = scores.reduce((sum: number, n: number) => sum + n, 0)
  return { correct: score === total, feedback: score + ' / ' + total + ' 分　' + feedback }
}

async function gradeTyped(
  q: TypedQuestion,
  response: Json,
  plugin: QuestionType | undefined,
  ask: AskStudy,
) {
  const { type, data } = q.format
  switch (type) {
    case 'math':
      return gradeMath(q.passage ? q.passage + '\n\n' + q.text : q.text, data, response, ask)
    case 'boolean':
      return { correct: response === (data as { answer: boolean }).answer }
    case 'multiple': {
      const { answer } = data as { answer: string[] }
      const picked = new Set(Array.isArray(response) ? response : [])
      return { correct: picked.size === answer.length && answer.every((id) => picked.has(id)) }
    }
    case 'blank': {
      const { answers } = data as { answers: string[][] }
      return {
        correct:
          Array.isArray(response) &&
          response.length === answers.length &&
          answers.every((accepted, i) => accepted.includes(response[i].trim())),
      }
    }
    default: {
      if (!plugin) throw Error('题型插件未启用')
      const correct = await plugin.grade(q, response)
      if (typeof correct !== 'boolean') throw Error('插件未返回判题结果')
      return { correct }
    }
  }
}

export async function grade(
  q: Question,
  response: Json,
  collect: boolean,
  plugin: QuestionType | undefined,
  ask: AskStudy,
): Promise<Attempt> {
  const record = { id: q.id, time: Date.now(), collect }
  if (!q.format) {
    if (
      typeof response !== 'number' ||
      !Number.isInteger(response) ||
      q.options[response] === undefined
    )
      throw Error('请选择选项')
    return { ...record, choice: response, correct: response === q.answer }
  }
  const result = await gradeTyped(q, response, plugin, ask)
  return { ...record, type: q.format.type, response, ...result }
}
