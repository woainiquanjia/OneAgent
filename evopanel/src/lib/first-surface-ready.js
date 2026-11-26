/** Keep the opening screen until the first visible surface is usable. */
import { checkBackendReady } from './tauri-api.js'
import { loadSkillCatalog } from './skill-catalog.js'
import { loadPluginCatalog } from './plugin-catalog.js'
import { publishStartupProgress, STARTUP_STAGES } from './startup-progress.js'
import { bootMark } from './startup-trace.js'

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
let startupRun = 0

// Gateway cold start (sidecar re-spawn / warming) can legitimately take several
// minutes. The old single 120s budget gave up while the gateway was still starting
// and stranded the splash on the first stage (0%, "本地服务"). Give the backend its
// own longer budget instead of sharing one short deadline with the UI stages.
export const BACKEND_READY_BUDGET_MS = 300_000
// Once the gateway answers, the remaining renderer stages must finish promptly.
const SURFACE_READY_BUDGET_MS = 60_000
// Keep each fast/cached stage visible long enough for people to see its checkmark.
const MIN_STAGE_VISIBLE_MS = 650

async function bounded(promise, ms, message) {
  let timer
  try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms) })]) }
  finally { clearTimeout(timer) }
}
export async function waitForFirstSurfaceReady(update = () => {}, options = {}) {
  window.__ONEAGNT_STARTUP_READY__ = false
  startupRun = Math.max(startupRun, Number(window.__ONEAGNT_STARTUP_PROGRESS__?.run) || 0)
  const run = ++startupRun
  const backendBudget = Math.max(1000, Number(options.backendBudgetMs) || BACKEND_READY_BUDGET_MS)
  const surfaceBudget = Math.max(1000, Number(options.surfaceBudgetMs) || SURFACE_READY_BUDGET_MS)
  const stage = (completed, caption) => {
    if (run !== startupRun) return
    update(caption)
    bootMark(`startup stage ${STARTUP_STAGES[completed]?.id || 'unknown'} started`)
    publishStartupProgress({ completed, active: completed, caption, run })
  }

  // --- Stage 0: backend / gateway readiness (long, independent budget) ---
  const backendDeadline = Date.now() + backendBudget
  stage(0, '正在连接本地服务…')
  let ready = false
  while (Date.now() < backendDeadline) {
    // Desktop readiness probes include URL resolution and transport fallbacks.
    // One slow probe is not a startup failure; keep waiting within the cold-start budget.
    ready = await bounded(checkBackendReady(), Math.min(20000, backendDeadline - Date.now()), '服务仍在启动').catch(() => false)
    if (ready) break
    stage(0, '本地服务正在启动，连接恢复后会自动进入…')
    await sleep(700)
  }
  if (!ready) throw new Error('本地服务启动超时，请确认服务运行后重试')

  // --- Stages 1..5: renderer resources + first surface (separate, shorter budget) ---
  const surfaceDeadline = Date.now() + surfaceBudget
  const remain = () => Math.max(1000, surfaceDeadline - Date.now())
  const finishVisibleStage = async (startedAt, label) => {
    const waitMs = Math.max(0, MIN_STAGE_VISIBLE_MS - (Date.now() - startedAt))
    if (waitMs) await bounded(sleep(waitMs), remain(), `${label}展示超时，请重试`)
  }

  stage(1, '正在加载字体…')
  let stageStartedAt = Date.now()
  await bounded(Promise.all([document.fonts?.ready, sleep(MIN_STAGE_VISIBLE_MS)]), remain(), '字体加载超时，请重试')
  await finishVisibleStage(stageStartedAt, '字体')

  stage(2, '正在加载技能…')
  stageStartedAt = Date.now()
  await bounded(Promise.all([loadSkillCatalog(), sleep(MIN_STAGE_VISIBLE_MS)]), remain(), '技能加载超时，请重试')
  await finishVisibleStage(stageStartedAt, '技能')

  stage(3, '正在加载插件…')
  stageStartedAt = Date.now()
  await bounded(Promise.all([loadPluginCatalog({ strict: true }), sleep(MIN_STAGE_VISIBLE_MS)]), remain(), '插件加载超时，请重试')
  await finishVisibleStage(stageStartedAt, '插件')

  stage(4, '正在准备当前页面…')
  stageStartedAt = Date.now()
  // React may commit just after the route module resolves.
  await bounded(sleep(100), remain(), '页面准备超时，请重试')
  while (Date.now() < surfaceDeadline) {
    const host = document.querySelector('#chat-persistent-host:not([hidden])')
    const home = host?.querySelector('.evo-home-dashboard')
    const error = home?.querySelector('.evo-home-banner--error')
    if (error) throw new Error('工作台数据尚未加载完整，请重试')
    // The router and this gate start together. A missing/hidden chat host is
    // not evidence that the page is ready: the route may still be loading.
    // Non-chat routes render in #content instead.
    const content = document.querySelector('#content:not([hidden])')
    const visibleContent = content && getComputedStyle(content).display !== 'none' && content.childElementCount > 0
    const visibleChat = host && getComputedStyle(host).display !== 'none'
    const chatReady = visibleChat && host.querySelector('.react-chat-main-col, .evo-home-dashboard')
    const pending = home?.getAttribute('data-loading') === '1' || (!chatReady && !visibleContent)
    if (!pending) {
      await finishVisibleStage(stageStartedAt, '当前页面')
      stage(5, '正在加载界面图片…')
      stageStartedAt = Date.now()
      const images = [...document.querySelectorAll('#app img')].filter(img => img.getBoundingClientRect().width > 0)
      if (home) { const art = new Image(); art.src = '/images/oneagnt-workbench-reference.png'; images.push(art) }
      await bounded(Promise.all([
        Promise.all(images.map(img => img.decode?.().catch(() => {}))),
        sleep(MIN_STAGE_VISIBLE_MS),
      ]), Math.min(10000, remain()), '界面图片加载超时，请重试')
      await finishVisibleStage(stageStartedAt, '界面图片')
      window.__ONEAGNT_STARTUP_READY__ = true
      publishStartupProgress({ completed: 6, status: 'ready', run })
      bootMark('startup modules ready')
      window.dispatchEvent(new CustomEvent('oneagnt:startup-ready'))
      return
    }
    await sleep(150)
  }
  throw new Error('页面准备超时，请重试')
}
