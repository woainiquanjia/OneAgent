import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../src/lib/tauri-api.js', () => ({ checkBackendReady: vi.fn() }))
vi.mock('../src/lib/skill-catalog.js', () => ({ loadSkillCatalog: vi.fn() }))
vi.mock('../src/lib/plugin-catalog.js', () => ({ loadPluginCatalog: vi.fn().mockResolvedValue([]) }))

import { checkBackendReady } from '../src/lib/tauri-api.js'
import { loadSkillCatalog } from '../src/lib/skill-catalog.js'
import { waitForFirstSurfaceReady } from '../src/lib/first-surface-ready.js'
import { publishStartupProgress } from '../src/lib/startup-progress.js'


describe('startup progress synchronization', () => {
  let events
  const listen = () => {
    const handler = event => events.push(event.detail)
    window.addEventListener('oneagnt:startup-progress', handler)
    return () => window.removeEventListener('oneagnt:startup-progress', handler)
  }

  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    events = []
    document.body.innerHTML = '<div id="app"></div><div id="chat-persistent-host"><div class="react-chat-main-col"></div></div>'
    delete window.__ONEAGNT_STARTUP_READY__
    delete window.__ONEAGNT_STARTUP_PROGRESS__
    Object.defineProperty(document, 'fonts', { configurable: true, value: { ready: Promise.resolve() } })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('publishes one truthful milestone for each completed resource', async () => {
    checkBackendReady.mockResolvedValue(true)
    loadSkillCatalog.mockResolvedValue([])
    const stop = listen()
    const pending = waitForFirstSurfaceReady()
    await vi.advanceTimersByTimeAsync(5000)
    await pending
    stop()
    expect(events.map(event => Math.round(event.progress))).toEqual([0, 17, 33, 50, 67, 83, 100])
    expect(events.map(event => event.completed)).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(events.at(-1).status).toBe('ready')
    expect(window.__ONEAGNT_STARTUP_READY__).toBe(true)
  })

  it('does not advance while the backend is still unavailable', async () => {
    checkBackendReady.mockResolvedValue(false)
    loadSkillCatalog.mockResolvedValue([])
    const stop = listen()
    const pending = waitForFirstSurfaceReady()
    await vi.advanceTimersByTimeAsync(20000)
    expect(events.every(event => event.progress === 0 && event.completed === 0)).toBe(true)
    expect(events.some(event => event.caption.includes('连接恢复'))).toBe(true)
    stop()
    // Keep this test focused on the waiting state; the timeout branch is bounded separately.
    checkBackendReady.mockResolvedValue(true)
    loadSkillCatalog.mockResolvedValue([])
    await vi.advanceTimersByTimeAsync(120000)
    await pending
  })

  it('keeps the last completed stage when resources fail', async () => {
    checkBackendReady.mockResolvedValue(true)
    loadSkillCatalog.mockRejectedValue(new Error('资源加载超时，请重试'))
    const stop = listen()
    const failure = expect(waitForFirstSurfaceReady()).rejects.toThrow('资源加载超时')
    await vi.advanceTimersByTimeAsync(1500)
    await failure
    stop()
    expect(events.at(-1)).toMatchObject({ completed: 2, status: 'loading' })
  })

  it('clamps malformed progress and supports retry reset', () => {
    expect(publishStartupProgress({ completed: 99, active: -2 }).progress).toBe(100)
    expect(publishStartupProgress({ completed: 0, active: 0 }).progress).toBe(0)
    expect(publishStartupProgress({ completed: 4, status: 'ready' }).caption).toBe('全部启动模块已就绪')
  })

  it('keeps waiting at 0% when the gateway warms longer than the old 120s budget', async () => {
    // Reproduces the "stuck on the first stage" bug: the sidecar can take minutes
    // to become ready. The first surface must not time out at the legacy 120s.
    let backendReady = false
    checkBackendReady.mockImplementation(() => Promise.resolve(backendReady))
    loadSkillCatalog.mockResolvedValue([])
    const host = document.getElementById('chat-persistent-host')
    host.hidden = false
    host.innerHTML = '<div class="evo-home-dashboard"><div class="react-chat-main-col"></div></div>'
    const stop = listen()

    const pending = waitForFirstSurfaceReady(() => {}, {
      backendBudgetMs: 300000,
      surfaceBudgetMs: 60000,
    })
    // Past the old shared 120s deadline, still warming → must remain at stage 0.
    await vi.advanceTimersByTimeAsync(150000)
    expect(window.__ONEAGNT_STARTUP_READY__).toBe(false)
    expect(events.at(-1).completed).toBe(0)

    backendReady = true
    await vi.advanceTimersByTimeAsync(5000)
    await pending
    stop()
    expect(window.__ONEAGNT_STARTUP_READY__).toBe(true)
    expect(events.at(-1)).toMatchObject({ completed: 6, progress: 100, status: 'ready' })
  })
})
