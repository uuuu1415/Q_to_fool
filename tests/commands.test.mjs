import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { commands, createCommands } from '../src/services/commands.ts'
import { registerWorkspaceCommands } from '../src/app/workspaceCommands.ts'
import { decide, resolveProposal } from '../src/features/agent/actions.ts'
import { cardsId, mistakes } from '../src/features/study/study.ts'
import { allQuestions, installQuestions } from '../src/features/study/questions.ts'
import { explainQuestion, grade } from '../src/features/study/grading.ts'
import { state, update, useApp } from '../src/stores/workspace.ts'
import { registerUiPlugin, useUiPlugins } from '../src/features/plugins/uiRegistry.ts'

registerWorkspaceCommands(commands)
const base = 'https://example.invalid/v1'
beforeEach(() => update(useApp.getInitialState(), true))

test('首次进入练习先选设置，开始新一轮时一起应用题库、顺序和提交方式', async () => {
  await commands.invoke('nav.practice')
  assert.equal(state().study.roundId, null)
  const settings = { source: 1, order: 'ascending', batch: true }
  await commands.invoke('study.configure', settings)
  const { roundId, queue, batch } = state().study
  assert.ok(roundId)
  assert.deepEqual(queue, [2, 1, 5])
  assert.equal(batch, true)
  await commands.invoke('study.draft', { id: 2, response: 0 })
  await commands.invoke('nav.home')
  await commands.invoke('nav.practice')
  assert.equal(state().study.drafts[2], 0)
  await commands.invoke('study.configure', { ...settings, batch: false })
  assert.notEqual(state().study.roundId, roundId)
  assert.deepEqual(state().study.drafts, {})
  assert.equal(state().study.batch, false)
})

test('收藏和错题筛选练习按列表顺序出题，空列表不覆盖当前练习', async () => {
  await commands.invoke('study.practiceList', [3, 1, 3])
  assert.deepEqual(state().study.queue, [3, 1])
  assert.equal(state().study.page, 'practice')
  assert.equal(state().study.source, 'custom')
  await assert.rejects(commands.invoke('study.practiceList', []))
  assert.deepEqual(state().study.queue, [3, 1])
})

test('按全局提交记录跳过已完成，答错也跳过，全部完成时保留原练习', async () => {
  await commands.invoke('study.action', { operation: 'practice', target: '#1' })
  await commands.invoke('study.submit', { id: 1, response: 0 })
  const settings = { source: 1, order: 'sequential', skipCompleted: true, batch: true }
  await commands.invoke('study.configure', settings)
  assert.deepEqual(state().study.queue, [2, 5])
  await commands.invoke('study.draft', { id: 2, response: 0 })
  await commands.invoke('study.next')
  await commands.invoke('study.draft', { id: 5, response: 1 })
  await commands.invoke('study.submitAll')
  const previous = state().study
  assert.equal(previous.attempts.length, 3)
  await assert.rejects(commands.invoke('study.configure', settings), /全部完成/)
  assert.equal(state().study, previous)
})

test('途中切换跳过已完成，保留草稿、随机顺序和当前题目', async () => {
  await commands.invoke('study.configure', { source: 1, order: 'sequential' })
  await commands.invoke('study.submit', { id: 1, response: 0 })
  await commands.invoke('study.next')
  await commands.invoke('study.submit', { id: 2, response: 0 })
  await commands.invoke('study.configure', { source: 1, order: 'random', batch: true })
  const { queue, roundId } = state().study
  await commands.invoke('study.jump', queue.indexOf(2))
  await commands.invoke('study.draft', { id: 2, response: 0 })
  await commands.invoke('study.skipCompleted', true)
  assert.deepEqual(state().study.queue, queue.filter((id) => id !== 1))
  assert.equal(state().study.queue[state().study.index], 2)
  await commands.invoke('study.skipCompleted', false)
  assert.deepEqual(state().study.queue, queue)
  assert.equal(state().study.index, queue.indexOf(2))
  assert.equal(state().study.drafts[2], 0)
  assert.equal(state().study.roundId, roundId)
  await commands.invoke('study.jump', queue.indexOf(1))
  await commands.invoke('study.skipCompleted', true)
  assert.notEqual(state().study.queue[state().study.index], 1)
})

test('AI 解析允许空白作答，保留第一个选项和判断题的否定答案', async () => {
  const q = allQuestions()[0]
  const ask = async (context) => context
  assert.deepEqual(await explainQuestion(q, undefined, ask), { question: q })
  for (const response of [0, false]) {
    assert.deepEqual(await explainQuestion(q, response, ask), { question: q, response })
  }
})

test('整组提交允许改答，缺题不交卷，交卷只记最终答案一次', async () => {
  await commands.invoke('study.configure', { source: 1, order: 'sequential' })
  await commands.invoke('study.batch', true)
  await commands.invoke('study.autoMistakes', true)
  const draft = (id, response) => commands.invoke('study.draft', { id, response })
  await draft(1, 0)
  await commands.invoke('study.jump', 2)
  await draft(5, 3)
  await assert.rejects(commands.invoke('study.submitAll'), /完成所有题目/)
  await commands.invoke('study.jump', 0)
  await draft(1, 1)
  await commands.invoke('study.jump', 1)
  await draft(2, 0)
  assert.deepEqual(state().study.attempts, [])
  assert.deepEqual(mistakes(state().study), [])
  await commands.invoke('study.submitAll')
  assert.deepEqual(
    state().study.attempts.map((a) => a.choice),
    [1, 0, 3],
  )
  assert.deepEqual(mistakes(state().study), [2])
  assert.deepEqual(state().study.drafts, {})
  await assert.rejects(commands.invoke('study.submitAll'))
  assert.equal(state().study.attempts.length, 3)
})

test('整组判题中途失败保留草稿，重试不重复记分', async (t) => {
  const original = allQuestions()
  t.after(() => installQuestions(original))
  installQuestions([
    original[0],
    { ...original[1], format: { type: 'math', data: { reference: '2', rubric: [{ points: 1 }] } } },
  ])
  let fail = true
  const api = createCommands()
  registerWorkspaceCommands(api, async () => {
    if (fail) throw Error('模型离线')
    return '{"scores":[1],"feedback":"正确"}'
  })
  await api.invoke('study.configure', { source: 'all', order: 'sequential' })
  await api.invoke('study.batch', true)
  await api.invoke('study.draft', { id: 1, response: 1 })
  await api.invoke('study.next')
  await api.invoke('study.draft', { id: 2, response: '2' })
  await assert.rejects(api.invoke('study.submitAll'), /模型离线/)
  assert.equal(state().study.attempts.length, 0)
  assert.equal(state().study.drafts[2], '2')
  fail = false
  await api.invoke('study.submitAll')
  assert.equal(state().study.attempts.length, 2)
})

test('答题卡回看本轮记录，重新练习清空答题卡并保留历史', async () => {
  await commands.invoke('study.configure', { source: 1, order: 'sequential' })
  await commands.invoke('study.submit', { id: 1, response: 1 })
  await commands.invoke('study.next')
  await commands.invoke('study.submit', { id: 2, response: 0 })
  await commands.invoke('study.jump', 0)
  assert.equal(state().study.pick, 1)
  await assert.rejects(commands.invoke('study.submit', { id: 1, response: 0 }))
  await commands.invoke('study.jump', 2)
  assert.equal(state().study.submitted, false)
  await commands.invoke('study.next')
  assert.deepEqual(state().study.round, {})
  assert.equal(state().study.attempts.length, 2)
})

test('自动收录默认关闭，不回填，关闭后保留已收录的题，订正后移除', async () => {
  const answer = async (response) => {
    await commands.invoke('study.action', { operation: 'practice', target: '#1' })
    await commands.invoke('study.submit', { id: 1, response })
    return mistakes(state().study)
  }
  assert.equal(state().study.autoMistakes, false)
  assert.deepEqual(await answer(0), [])
  await commands.invoke('study.autoMistakes', true)
  assert.deepEqual(mistakes(state().study), [])
  assert.deepEqual(await answer(0), [1])
  await commands.invoke('study.autoMistakes', false)
  assert.deepEqual(await answer(0), [1])
  assert.deepEqual(await answer(1), [])
  assert.equal(state().study.attempts.length, 4)
})

test('插件题型随插件启停，停用后保留判分', async (t) => {
  const original = allQuestions()
  const remove = registerUiPlugin({
    id: 'demo',
    regions: {},
    questionTypes: [{ id: 'pair', grade: (q, r) => r === q.format.data }],
  })
  t.after(() => {
    remove()
    installQuestions(original)
  })
  installQuestions([{ id: 1, text: '配对', format: { type: 'plugin:demo:pair', data: 'AB' } }])
  const submit = () => commands.invoke('study.submit', { id: 1, response: 'AB' })
  await assert.rejects(submit(), /未启用/)
  await commands.invoke('plugin.enable', { pluginId: 'demo', enabled: true })
  await submit()
  await commands.invoke('plugin.enable', { pluginId: 'demo', enabled: false })
  assert.equal(state().study.attempts[0].correct, true)
})

test('题库内按难度排序，手动标记与移除，练完只重复本库', async () => {
  await commands.invoke('study.configure', { source: 1, order: 'ascending' })
  assert.deepEqual(state().study.queue, [2, 1, 5])
  await commands.invoke('study.mark', { kind: 'mistake', id: 5, enabled: true })
  await commands.invoke('study.configure', { source: 1, order: 'mistakes' })
  assert.deepEqual(state().study.queue, [5, 1, 2])
  for (let i = 0; i < 3; i++) await commands.invoke('study.next')
  assert.deepEqual(state().study.queue, [5, 1, 2])
  await commands.invoke('study.mark', { kind: 'mistake', id: 5, enabled: false })
  assert.deepEqual(mistakes(state().study), [])
  await commands.invoke('study.configure', { source: 1, order: 'random' })
  assert.deepEqual([...state().study.queue].sort(), [1, 2, 5])
})

test('本地题型和数学分步评分', async () => {
  const submit = (type, data, response, ask) =>
    grade({ id: 2, text: '题目', format: { type, data } }, response, true, undefined, ask)
  assert.ok((await submit('boolean', { answer: false }, false)).correct)
  assert.ok((await submit('multiple', { answer: ['x', 'y'] }, ['y', 'x'])).correct)
  assert.ok((await submit('blank', { answers: [['甲', 'a'], ['乙']] }, ['a', '乙'])).correct)
  const math = { reference: '答案', rubric: [{ points: 3 }, { points: 2 }] }
  const result = await submit(
    'math',
    math,
    '解答',
    async () => '{"scores":[3,1],"feedback":"计算错误"}',
  )
  assert.equal(result.correct, false)
  assert.match(result.feedback, /4 \/ 5/)
  await assert.rejects(submit('math', math, '解答', async () => '{"scores":[8,1],"feedback":""}'))
})
function propose(...actions) {
  const session = state().sessions[0]
  update({
    chat: true,
    profile: { ...state().profile, base },
    sessions: [
      {
        ...session,
        endpoint: base,
        messages: [{ role: 'assistant', text: '', actions }],
      },
    ],
  })
}
function receipt(index = 0) {
  return state().sessions[0].messages[0].actions[index].receipt
}

test('操作可注销，重复注册和未接入操作不会覆盖已有处理器', async () => {
  const api = createCommands()
  const id = 'nav.plugin:example:page'
  const handler = () => {}
  const remove = api.register(id, handler)
  assert.throws(() => api.register(id, handler))
  remove()
  api.register(id, handler)
  remove()
  assert.ok(api.has(id))
  assert.equal(commands.has('data.restore'), false)
  await assert.rejects(commands.invoke('data.restore'))
  await assert.rejects(commands.invoke('constructor'))
})
test('界面插件可启停、注销，不改用户首页布局，也不允许占用已有 ID', async () => {
  const original = state().homeLayout
  const plugin = { id: 'sample', name: '测试', description: '', regions: { page: () => null } }
  const unregister = registerUiPlugin(plugin)
  assert.throws(() => registerUiPlugin(plugin))
  assert.throws(() => registerUiPlugin({ ...plugin, id: 'memory' }))
  const enable = (enabled) => commands.invoke('plugin.enable', { pluginId: 'sample', enabled })
  await enable(true)
  await enable(true)
  assert.deepEqual(state().enabledUiPlugins, ['sample'])
  await enable(false)
  assert.deepEqual(state().enabledUiPlugins, [])
  assert.equal(state().homeLayout, original)
  unregister()
  assert.equal(useUiPlugins.getState().length, 0)
  await assert.rejects(enable(true))
})
test('左栏操作支持同组排序、跨组移动、移除分类并恢复默认布局', async () => {
  await commands.invoke('sidebar.move', { id: 'home', groupId: 'main', after: 'bank' })
  assert.deepEqual(state().groups[0].items, ['bank', 'home', 'practice'])
  await commands.invoke('sidebar.group.add', '自定义')
  const id = state().groups.at(-1).id
  await commands.invoke('sidebar.move', { id: 'bank', groupId: id })
  await commands.invoke('sidebar.group.move', { id, index: 1 })
  await commands.invoke('sidebar.group.rename', { id, name: '题目' })
  assert.deepEqual(state().groups[1], { id, name: '题目', items: ['bank'] })
  await assert.rejects(commands.invoke('sidebar.group.add', '题目'))
  await assert.rejects(commands.invoke('sidebar.move', { id: 'bank', groupId: 'invalid' }))
  assert.deepEqual(state().groups[1].items, ['bank'])
  await commands.invoke('sidebar.group.remove', id)
  assert.ok(state().groups[0].items.includes('bank'))
  await commands.invoke('sidebar.reset')
  assert.deepEqual(state().groups, useApp.getInitialState().groups)
})
test('模型只能提议开放的操作，拒绝未声明命令和无效参数', () => {
  for (const [operation, target] of [
    ['window.close', '1'],
    ['chat.delete', 'any'],
    ['agent.configure', 'url'],
    ['settings', 'constructor'],
    ['panel', '__proto__'],
    ['panel', 'close'],
    ['sidebar', '151'],
    ['sidebar', '361'],
    ['sidebar', '2e2'],
    ['theme', 'toggle'],
    ['memory', 'install'],
    ['data.restore', 'file'],
    ['review', 'Q0'],
  ])
    assert.equal(resolveProposal(state().study, { operation, target }), null)
})
test('预览和取消没有副作用，确认时检查工具开关与原服务地址', async () => {
  const action = { operation: 'theme', target: 'dark' }
  propose(action)
  assert.ok(resolveProposal(state().study, action))
  assert.equal(state().dark, false)
  const { profile } = state()
  update({ profile: { ...profile, tools: false } })
  await decide(0, 0, true)
  update({ profile: { ...profile, base: base + '/other' } })
  await decide(0, 0, true)
  assert.equal(receipt(), undefined)
  update({ profile })
  await decide(0, 0, false)
  await decide(0, 0, true)
  assert.equal(receipt(), '已取消')
  assert.equal(state().dark, false)
})
test('界面和 Agent 共享命令，重复确认只执行一次，回执归属原会话', async () => {
  propose(
    { operation: 'sidebar', target: '270' },
    { operation: 'settings', target: 'database' },
    { operation: 'theme', target: 'dark' },
  )
  let changes = 0
  const unsubscribe = useApp.subscribe((s) => {
    if (s.width === 270) changes++
  })
  await Promise.all([decide(0, 0, true), decide(0, 0, true)])
  unsubscribe()
  assert.equal(changes, 2) // 一次宽度更新和一次回执
  assert.equal(state().width, 270)
  await decide(0, 1, true)
  assert.equal(state().panel, 'settings')
  assert.equal(state().tab, 'database')
  assert.equal(state().chat, false)
  const result = decide(0, 2, true)
  update({ active: 'other', sessions: [...state().sessions, { id: 'other', messages: [] }] })
  await result
  assert.ok(state().dark)
  assert.match(receipt(2), /^已执行/)
  assert.deepEqual(state().sessions[1].messages, [])
})
test('确认插件操作时重新检查状态，重复启用不会重复添加按钮', async () => {
  propose(
    { operation: 'memory', target: 'enable' },
    { operation: 'flashcards', target: 'Q1' },
    { operation: 'review', target: 'Q1' },
  )
  await decide(0, 0, true)
  await commands.invoke('plugin.enable', { pluginId: 'memory', enabled: true })
  assert.equal(
    state()
      .groups.flatMap((g) => g.items)
      .filter((id) => id === cardsId).length,
    1,
  )
  await commands.invoke('plugin.enable', { pluginId: 'memory', enabled: false })
  await decide(0, 1, true)
  assert.equal(receipt(1), undefined)
  await decide(0, 2, true)
  assert.deepEqual(state().study.review, [1])
})
