import test from 'node:test'
import assert from 'node:assert/strict'
import {
  cardsId,
  contextFor,
  initialStudy,
  mistakes,
  resolveAction,
} from '../src/features/study/study.ts'
import { allQuestions } from '../src/features/study/questions.ts'

const attempt = (choice) => ({ id: 1, time: 1, choice })
const practice = { ...initialStudy, page: 'practice', roundId: 'test', pick: 0 }
test('未交卷不给模型答案，关闭上下文时不发送学习数据', () => {
  assert.equal(contextFor({ ...initialStudy, page: 'practice' }, true, true).question, undefined)
  assert.equal(contextFor(practice, true).question, undefined)
  const ctx = contextFor(practice, true, true)
  assert.equal(ctx.question.id, '#1')
  assert.equal(ctx.question.selected, allQuestions()[0].options[0])
  assert.equal(Object.hasOwn(ctx.question, 'correct'), false)
  assert.equal(Object.hasOwn(ctx.question, 'explanation'), false)
  assert.deepEqual(contextFor(practice, false), {})
  assert.equal(contextFor({ ...practice, submitted: true }, true, true).question.correct, '5')
})
test('错题可复习，最近一次答对后移出错题本', () => {
  const study = { ...practice, attempts: [attempt(0)] }
  const action = { operation: 'practice', target: 'mistakes' }
  assert.deepEqual(resolveAction(study, action).patch.queue, [1])
  const fixed = { ...study, attempts: [attempt(0), attempt(1)] }
  assert.deepEqual(mistakes(fixed), [])
  assert.equal(resolveAction(fixed, action), null)
})
test('模型不能修改配置、调用任意宿主命令或引用不存在的题号', () => {
  for (const [operation, target] of [
    ['agent.configure', 'url'],
    ['review', 'Q0'],
    ['navigate', 'constructor'],
    ['practice', '__proto__'],
    ['flashcards', 'Q1'],
    ['window.close', '1'],
  ])
    assert.equal(resolveAction(practice, { operation, target }), null)
  assert.equal(
    resolveAction({ ...practice, cards: true }, { operation: 'flashcards', target: 'Q1' }).patch
      .page,
    cardsId,
  )
})
test('生成操作提议不修改状态，同一题不能重复加入复习', () => {
  const action = { operation: 'review', target: 'Q1' }
  const patch = resolveAction(practice, action).patch
  assert.deepEqual(practice.review, [])
  assert.deepEqual(resolveAction({ ...practice, ...patch }, action).patch.review, [1])
  assert.equal(resolveAction(practice, { ...action, receipt: '已取消' }), null)
})
