import { beforeEach, afterEach, it, expect, vi } from 'vitest'

vi.mock('../src/lib/tauri-api.js', () => ({ checkBackendReady: vi.fn().mockResolvedValue(true) }))
vi.mock('../src/lib/skill-catalog.js', () => ({ loadSkillCatalog: vi.fn().mockResolvedValue([]) }))
vi.mock('../src/lib/plugin-catalog.js', () => ({ loadPluginCatalog: vi.fn().mockResolvedValue([]) }))
vi.mock('../src/lib/startup-trace.js', () => ({ bootMark: vi.fn() }))
import { waitForFirstSurfaceReady } from '../src/lib/first-surface-ready.js'

beforeEach(() => {
  vi.useFakeTimers()
  document.body.innerHTML = '<div id="app"><div id="chat-persistent-host" hidden></div><main id="content" hidden></main></div>'
  Object.defineProperty(document, 'fonts', { configurable: true, value: { ready: Promise.resolve() } })
})
afterEach(() => vi.useRealTimers())

it('waits for the actual first surface before completing startup', async () => {
  const pending = waitForFirstSurfaceReady()
  await vi.advanceTimersByTimeAsync(4000)
  expect(window.__ONEAGNT_STARTUP_READY__).toBe(false)
  const host = document.getElementById('chat-persistent-host')
  host.hidden = false
  host.innerHTML = '<div class="react-chat-main-col"></div>'
  await vi.advanceTimersByTimeAsync(2500)
  await pending
  expect(window.__ONEAGNT_STARTUP_READY__).toBe(true)
  expect(window.__ONEAGNT_STARTUP_PROGRESS__.progress).toBe(100)
})
