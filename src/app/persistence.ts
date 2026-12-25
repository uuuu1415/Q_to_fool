import { useSetup } from '../features/setup/state'
import { randomAvatarSeed } from '../features/setup/avatar'
import { readLayout } from '../features/home/layout'
import { readEnabledPlugins } from '../features/plugins/uiRegistry'
import type { Setup, Identity } from '../contracts/identity'
import { loadCatalog, useBanks } from '../features/banks/catalog'
import * as desktopApi from '../services/desktop'
import { state, update, useApp } from '../stores/workspace'
import { createAutosave } from './autosave'
import { requestLeave } from './leave'

const autosave = createAutosave(desktopApi)
export const flush = () =>
  desktopApi.desktop && useSetup.getState().ready ? autosave.flush() : Promise.resolve(true)

export function requestRefresh() {
  if (useSetup.getState().busy || useSetup.getState().opening) return
  return requestLeave('refresh', flush, async () => {
    const requests = Object.values(state().pending).filter((id): id is string => !!id)
    await Promise.allSettled(requests.map((id) => desktopApi.stop(id)))
    location.reload()
  })
}

export async function loadProfile() {
  try {
    const saved = await desktopApi.getProfile()
    if (saved)
      update({
        profile: saved[0],
        hasKey: saved[1],
        profileWarning:
          saved[1] === null
            ? '无法读取 Windows 凭据，模型配置已保留。请检查凭据管理器后重试。'
            : '',
      })
  } catch {
    update({ profileWarning: '无法读取服务配置，请在设置中重新检查。' })
  }
}

export async function initialize() {
  try {
    const setup: Setup | null = desktopApi.desktop
      ? await desktopApi.getSetup()
      : JSON.parse(localStorage.getItem('qtf-setup') ?? 'null')
    if (!setup) return
    useSetup.setState({ setup })
    // 旧资料只补一次随机种子，保留已上传的头像。
    if (setup.person.avatarSeed == null) {
      await savePerson({ ...setup.person, avatarSeed: randomAvatarSeed() })
    }
    if (desktopApi.desktop && !(await desktopApi.restoreConnection())) return
    await openHome()
  } catch (e) {
    useSetup.setState({ error: String(e) })
  } finally {
    useSetup.setState({ opening: false })
  }
}

async function openHome() {
  if (desktopApi.desktop) {
    try {
      const catalog = await desktopApi.readCatalog()
      loadCatalog(catalog)
      update((s) => ({ study: { ...s.study, queue: catalog.questions.map((q) => q.id) } }))
    } catch {
      useBanks.setState({ banks: [], error: '无法读取题库，请刷新后重试。' })
    }
    await autosave.load()
    await loadProfile()
  } else {
    try {
      if (localStorage.getItem('qtf-auto-mistakes') === 'true') {
        update((s) => ({ study: { ...s.study, autoMistakes: true } }))
      }
      update({
        homeLayout: readLayout(JSON.parse(localStorage.getItem('qtf-home-layout') ?? 'null')),
      })
    } catch {
      // 预览布局损坏时沿用默认布局，不影响账户和题库。
    }
    try {
      const saved = JSON.parse(localStorage.getItem('qtf-ui-plugins') ?? '[]')
      update({ enabledUiPlugins: readEnabledPlugins(saved) })
    } catch {
      // 预览插件列表损坏时保持关闭。
    }
    useApp.subscribe((next, previous) => {
      try {
        if (next.study.autoMistakes !== previous.study.autoMistakes)
          localStorage.setItem('qtf-auto-mistakes', String(next.study.autoMistakes))
        if (next.enabledUiPlugins !== previous.enabledUiPlugins)
          localStorage.setItem('qtf-ui-plugins', JSON.stringify(next.enabledUiPlugins))
      } catch {
        update({ saveWarning: '浏览器无法保存设置，本次修改只在当前页面生效。' })
      }
    })
  }
  if (
    performance
      .getEntriesByType('navigation')
      .every((entry) => (entry as PerformanceNavigationTiming).type !== 'reload')
  ) {
    update((s) => ({ study: { ...s.study, page: 'home' } }))
  }
  useSetup.setState({ ready: true, error: '' })
}

export async function savePerson(person: Identity) {
  const setup = { ...useSetup.getState().setup, person }
  if (desktopApi.desktop) await desktopApi.saveIdentity(person)
  else localStorage.setItem('qtf-setup', JSON.stringify(setup))
  useSetup.setState({ setup })
}

// 切换前清空旧工作区的保存队列，避免把旧账号数据写入新连接。
export async function changeSource(setup: Setup | null, password = '') {
  if (useSetup.getState().busy) return
  if (Object.keys(state().pending).length) throw Error('请等 Agent 回复结束后再切换。')
  useSetup.setState({ busy: true })
  try {
    if (!(await flush())) throw Error('原工作区尚未保存，暂时无法切换。')
    if (desktopApi.desktop) {
      if (setup) await desktopApi.activateSetup(setup, password)
      else await desktopApi.signOut()
    } else {
      if (!setup || setup.connection.kind !== 'sqlite') throw Error('远程连接请使用 Windows 版。')
      localStorage.setItem('qtf-setup', JSON.stringify(setup))
    }
    if (useSetup.getState().ready) {
      autosave.dispose()
      location.reload()
      return
    }
    if (setup) {
      useSetup.setState({ setup })
      await openHome()
      update((s) => ({ study: { ...s.study, page: 'home' } }))
    }
  } finally {
    useSetup.setState({ busy: false })
  }
}
