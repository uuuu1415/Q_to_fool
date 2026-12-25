import { desktop } from './desktop'

const windowsApp = !!desktop && navigator.userAgent.includes('Windows NT')
const textInputs = new Set(['text', 'search', 'password', 'email', 'url', 'tel', 'number'])

// 仅接管桌面应用的页面菜单。输入法、文本编辑和选区复制由 WebView 处理。
function usesTextMenu(target: EventTarget | null) {
  if (!(target instanceof Element)) return false
  if (target instanceof HTMLInputElement) return textInputs.has(target.type)
  if (target instanceof HTMLTextAreaElement) return true
  if (target instanceof HTMLElement && target.isContentEditable) return true
  const selection = window.getSelection()
  return selection && !selection.isCollapsed && selection.containsNode(target, true)
}

export function canShowDesktopMenu(event: Pick<Event, 'target' | 'defaultPrevented'>) {
  return windowsApp && !event.defaultPrevented && !usesTextMenu(event.target)
}

export function installDesktopMenuPolicy() {
  if (!windowsApp) return
  window.addEventListener('contextmenu', (event) => {
    if (canShowDesktopMenu(event)) event.preventDefault()
  })
}
