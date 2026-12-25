import { useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import type { LucideIcon } from 'lucide-react'
import { canShowDesktopMenu } from '../services/contextMenu'
import '../styles/context-menu.css'

interface MenuAction {
  text: string
  icon: LucideIcon
  danger?: boolean
  run: () => void | Promise<void>
}

interface Popup {
  x: number
  y: number
  keyboard: boolean
  trigger: HTMLElement
  actions: MenuAction[]
}

function ContextMenu({ popup, label, close }: { popup: Popup; label: string; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const menu = ref.current!
    const { x, y, keyboard, trigger } = popup
    menu.showPopover()
    // 顶层弹窗使用视口坐标，靠近窗口边缘时向左或向上展开。
    const left = Math.min(x, innerWidth - menu.offsetWidth - 6)
    const top = y + menu.offsetHeight + 6 <= innerHeight ? y : y - menu.offsetHeight
    menu.style.left = Math.max(6, left) + 'px'
    menu.style.top = Math.max(6, top) + 'px'
    const first = menu.querySelector('button')!
    const dismiss = () => menu.hidePopover()
    trigger.setAttribute('data-menu-open', '')
    window.addEventListener('blur', dismiss)
    window.addEventListener('resize', dismiss)
    document.addEventListener('scroll', dismiss, true)
    if (keyboard) first.focus({ preventScroll: true })
    else menu.focus({ preventScroll: true })
    return () => {
      window.removeEventListener('blur', dismiss)
      window.removeEventListener('resize', dismiss)
      document.removeEventListener('scroll', dismiss, true)
      trigger.removeAttribute('data-menu-open')
      dismiss()
    }
  }, [popup])

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const menu = event.currentTarget
    if (event.key === 'Escape' || event.key === 'Tab') {
      menu.hidePopover()
      popup.trigger.focus({ preventScroll: true })
      if (event.key === 'Escape') event.preventDefault()
      return
    }
    const items = Array.from(menu.querySelectorAll('button'))
    const index = items.findIndex((item) => item === document.activeElement)
    let next: number
    switch (event.key) {
      case 'Home':
        next = 0
        break
      case 'End':
        next = items.length - 1
        break
      case 'ArrowDown':
        next = (index + 1) % items.length
        break
      case 'ArrowUp':
        next = index <= 0 ? items.length - 1 : index - 1
        break
      default:
        return
    }
    event.preventDefault()
    items[next].focus({ preventScroll: true })
  }

  return (
    <div
      ref={ref}
      className="context-menu"
      popover="auto"
      role="menu"
      aria-label={label}
      onBeforeToggle={(event) => {
        if (event.newState === 'closed') close()
      }}
      tabIndex={-1}
      onKeyDown={navigate}
      onContextMenu={(e) => e.preventDefault()}
    >
      {popup.actions.map(({ icon: Icon, text, run, danger }) => (
        <button
          data-danger={danger || undefined}
          key={text}
          type="button"
          role="menuitem"
          tabIndex={-1}
          onClick={() => {
            ref.current?.hidePopover()
            popup.trigger.focus({ preventScroll: true })
            run()?.catch(console.error)
          }}
        >
          <Icon aria-hidden />
          {text}
        </button>
      ))}
    </div>
  )
}

export function useDesktopMenu(label: string) {
  const [popup, setPopup] = useState<Popup | null>(null)
  function showMenu(event: MouseEvent<HTMLElement>, actions: MenuAction[]) {
    if (!canShowDesktopMenu(event)) return
    event.preventDefault()
    const trigger = event.currentTarget
    const keyboard = event.button !== 2 || (event.clientX === 0 && event.clientY === 0)
    const box = trigger.getBoundingClientRect()
    setPopup({
      x: keyboard ? box.left + 14 : event.clientX,
      y: keyboard ? box.top + box.height / 2 : event.clientY,
      keyboard,
      trigger,
      actions,
    })
  }
  const close = () => setPopup((current) => (current === popup ? null : current))
  return { showMenu, menu: popup && <ContextMenu popup={popup} label={label} close={close} /> }
}
