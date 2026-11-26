import { listenModalEscape } from './modal-chrome.js'

/** Close page-owned dialogs on Escape/navigation, releasing all listeners. */
export function bindPageDialogLifecycle(overlay) {
  const previousFocus = document.activeElement
  const initialHash = window.location.hash
  let closed = false
  const close = () => {
    if (closed) return
    closed = true
    unlistenEscape()
    window.removeEventListener('hashchange', close)
    overlay.remove()
    if (window.location.hash === initialHash && previousFocus?.isConnected) previousFocus.focus?.()
  }
  const unlistenEscape = listenModalEscape(close, { overlay, deferToNested: true })
  window.addEventListener('hashchange', close)
  return close
}
