import { describe, it, expect } from 'vitest'
import { bindPageDialogLifecycle } from '../src/lib/page-dialog-lifecycle.js'
function dialog() { const el = document.createElement('div'); el.className = 'modal-overlay'; document.body.append(el); return el }
describe('page dialog lifecycle', () => {
  it('Escape closes the dialog and returns focus', () => {
    const button = document.createElement('button'); document.body.append(button); button.focus()
    const el = dialog(); bindPageDialogLifecycle(el)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(el.isConnected).toBe(false); expect(document.activeElement).toBe(button); button.remove()
  })
  it('navigation removes the blocking overlay', () => {
    const el = dialog(); const close = bindPageDialogLifecycle(el)
    window.dispatchEvent(new Event('hashchange'))
    expect(el.isConnected).toBe(false); expect(() => close()).not.toThrow()
  })
  it('Escape defers to a nested dialog', () => {
    const outer = dialog(); const closeOuter = bindPageDialogLifecycle(outer)
    const inner = dialog(); bindPageDialogLifecycle(inner)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(inner.isConnected).toBe(false); expect(outer.isConnected).toBe(true); closeOuter()
  })
})
