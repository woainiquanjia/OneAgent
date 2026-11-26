/**
 * 应用全局左侧壳：主导航 + React 会话列表（#shell-chat-panel）
 */
import { navigate, getCurrentRoute } from '../router.js'
import { getPanelSetting, patchPanelSettings } from '../lib/panel-settings.js'
import { SHOW_KNOWLEDGE_OWNED_NAV } from '../lib/nav-visibility.js'
import { installSessionListDebugGlobal } from '../lib/session-list-debug.js'
import { mountSessionNotify } from '../lib/mount-session-notify.js'
import { mountShellAccount } from './shell-account.js'
import { APP_VERSION } from '../lib/product.js'
import { SCIFI_UI_EVENT } from '../lib/sci-fi-theme.js'
import { hasShimmerGradient } from '../lib/aside-title-shimmer.js'

/**
 * 侧栏图标:对齐 lucide-react 标准 (zcode 同款),14px / 1.5 stroke。
 * 这里用模板字符串渲染,避免引入 React.createElement 到非 JSX 文件。
 * 数据来源:node_modules/lucide-react/dist/esm/icons/<name>.mjs
 */
const ICONS = {
  "plus": "<path d=\"M5 12h14\"></path><path d=\"M12 5v14\"></path>",
  "house": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"></rect><path d=\"M3 9h18\"></path><path d=\"M9 21V9\"></path>",
  "listTodo": "<rect width=\"8\" height=\"4\" x=\"8\" y=\"2\" rx=\"1\" ry=\"1\"></rect><path d=\"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2\"></path><path d=\"M12 11h4\"></path><path d=\"M12 16h4\"></path><path d=\"M8 11h.01\"></path><path d=\"M8 16h.01\"></path>",
  "layoutGrid": "<rect width=\"8\" height=\"8\" x=\"3\" y=\"3\" rx=\"2\"></rect><path d=\"M7 11v4a2 2 0 0 0 2 2h4\"></path><rect width=\"8\" height=\"8\" x=\"13\" y=\"13\" rx=\"2\"></rect>",
  "users": "<path d=\"M18 21a8 8 0 0 0-16 0\"></path><circle cx=\"10\" cy=\"8\" r=\"5\"></circle><path d=\"M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3\"></path>",
  "bot": "<path d=\"M12 20v2\"></path><path d=\"M12 2v2\"></path><path d=\"M17 20v2\"></path><path d=\"M17 2v2\"></path><path d=\"M2 12h2\"></path><path d=\"M2 17h2\"></path><path d=\"M2 7h2\"></path><path d=\"M20 12h2\"></path><path d=\"M20 17h2\"></path><path d=\"M20 7h2\"></path><path d=\"M7 20v2\"></path><path d=\"M7 2v2\"></path><rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"2\"></rect><rect x=\"8\" y=\"8\" width=\"8\" height=\"8\" rx=\"1\"></rect>",
  "clock": "<path d=\"M20.341 6.484A10 10 0 0 1 10.266 21.85\"></path><path d=\"M3.659 17.516A10 10 0 0 1 13.74 2.152\"></path><circle cx=\"12\" cy=\"12\" r=\"3\"></circle><circle cx=\"19\" cy=\"5\" r=\"2\"></circle><circle cx=\"5\" cy=\"19\" r=\"2\"></circle>",
  "bookOpen": "<path d=\"M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z\"></path><path d=\"M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12\"></path><path d=\"M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17\"></path>",
  "fileSearch": "<path d=\"M12 7v14\"></path><path d=\"M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z\"></path>",
  "blocks": "<path d=\"M12 22v-5\"></path><path d=\"M15 8V2\"></path><path d=\"M17 8a1 1 0 0 1 1 1v4a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1z\"></path><path d=\"M9 8V2\"></path>",
  "chevronLeft": "<path d=\"m15 18-6-6 6-6\"></path>",
  "chevronRight": "<path d=\"m9 18 6-6-6-6\"></path>",
  "moreHorizontal": "<circle cx=\"12\" cy=\"12\" r=\"1\"></circle><circle cx=\"19\" cy=\"12\" r=\"1\"></circle><circle cx=\"5\" cy=\"12\" r=\"1\"></circle>",
  "settings": "<path d=\"M14 17H5\"></path><path d=\"M19 7h-9\"></path><circle cx=\"17\" cy=\"17\" r=\"3\"></circle><circle cx=\"7\" cy=\"7\" r=\"3\"></circle>",
  "help": "<circle cx=\"12\" cy=\"12\" r=\"10\"></circle><path d=\"M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3\"></path><path d=\"M12 17h.01\"></path>",
  "channels": "<path d=\"M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z\"></path><path d=\"M20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1\"></path>",
  "logs": "<path d=\"M16 22h2a2 2 0 0 0 2-2V8a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 14 2H6a2 2 0 0 0-2 2v2.85\"></path><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"></path><path d=\"M8 14v2.2l1.6 1\"></path><circle cx=\"8\" cy=\"16\" r=\"6\"></circle>",
  "models": "<path d=\"M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z\"></path><path d=\"m3.3 7 8.7 5 8.7-5\"></path><path d=\"M12 22V12\"></path>",
  "extensions": "<path d=\"M12 22v-9\"></path><path d=\"M15.17 2.21a1.67 1.67 0 0 1 1.63 0L21 4.57a1.93 1.93 0 0 1 0 3.36L8.82 14.79a1.655 1.655 0 0 1-1.64 0L3 12.43a1.93 1.93 0 0 1 0-3.36z\"></path><path d=\"M20 13v3.87a2.06 2.06 0 0 1-1.11 1.83l-6 3.08a1.93 1.93 0 0 1-1.78 0l-6-3.08A2.06 2.06 0 0 1 4 16.87V13\"></path><path d=\"M21 12.43a1.93 1.93 0 0 0 0-3.36L8.83 2.2a1.64 1.64 0 0 0-1.63 0L3 4.57a1.93 1.93 0 0 0 0 3.36l12.18 6.86a1.636 1.636 0 0 0 1.63 0z\"></path>"
}

/** 渲染一个 lucide 风格图标:14px / 1.5 stroke / currentColor */
function _lucide(name, size = 20, stroke = 1.6) {
  const body = ICONS[name] || ''
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`
}

installSessionListDebugGlobal()

const LS_SHELL_COLLAPSED = 'evopanel_shell_aside_collapsed'
const LS_SHELL_NAV_MORE = 'evopanel_shell_nav_more_expanded'

const MORE_NAV_PATHS = [
  '/expert',
  '/agents',
  '/tools',
  '/cron',
  '/automation',
  '/knowledge',
  '/assets',
  '/memory',
  '/skills',
  '/extensions',
  '/models',
  '/channels',
  '/logs',
]
// 评测中心(/eval)、会话调试(/observability)、系统日志(/logs)不挂侧栏，属运维内部入口，路径仍可直达

/** 与 react-chat.css 中 repeating-linear-gradient 周期（px）一致 */
const ASIDE_TITLE_SHIMMER_PERIOD_PX = 120
const ASIDE_TITLE_SHIMMER_DURATION_MS = 2600

let _asideTitleShimmerCancel = null
let _asideTitleShimmerIO = null
let _asideTitleShimmerBound = false
let _shellEl = null

function _stopAsideTitleShimmer() {
  if (typeof _asideTitleShimmerCancel === 'function') {
    _asideTitleShimmerCancel()
    _asideTitleShimmerCancel = null
  }
}

function _startAsideTitleShimmerLoop(titleEl) {
  _stopAsideTitleShimmer()
  // 没有可位移的渐变（默认主题 = background:none）：不启 rAF，
  // 并清掉上一主题可能留下的内联值。判断逻辑见 lib/aside-title-shimmer.js。
  if (!hasShimmerGradient(titleEl)) {
    titleEl.style.backgroundPosition = ''
    return
  }
  titleEl.style.animation = 'none'
  titleEl.style.webkitAnimation = 'none'
  let cancelled = false
  let rafId = 0
  const tick = () => {
    if (cancelled) return
    const elapsed = performance.now() % ASIDE_TITLE_SHIMMER_DURATION_MS
    const pos = (elapsed / ASIDE_TITLE_SHIMMER_DURATION_MS) * ASIDE_TITLE_SHIMMER_PERIOD_PX
    titleEl.style.backgroundPosition = `${pos}px 50%`
    rafId = window.requestAnimationFrame(tick)
  }
  rafId = window.requestAnimationFrame(tick)
  _asideTitleShimmerCancel = () => {
    cancelled = true
    if (rafId) window.cancelAnimationFrame(rafId)
  }
}

function _startAsideTitleShimmer(containerEl) {
  const titleEl = containerEl?.querySelector?.('.react-chat-aside-toolbar-title')
  if (!titleEl) return

  // 断开旧的 observer（如有）
  if (_asideTitleShimmerIO) {
    _asideTitleShimmerIO.disconnect()
    _asideTitleShimmerIO = null
  }
  _stopAsideTitleShimmer()

  // 页面不可见时也停止 RAF
  const onVisibilityChange = () => {
    if (document.hidden) _stopAsideTitleShimmer()
    else _startAsideTitleShimmerLoop(titleEl)
  }
  document.addEventListener('visibilitychange', onVisibilityChange)

  // IntersectionObserver：aside 不可见时停 RAF，可见时恢复
  if (typeof IntersectionObserver !== 'undefined' && containerEl) {
    _asideTitleShimmerIO = new IntersectionObserver((entries) => {
      const visible = entries[0]?.isIntersecting && !document.hidden
      if (visible) _startAsideTitleShimmerLoop(titleEl)
      else _stopAsideTitleShimmer()
    }, { threshold: 0.01 })
    _asideTitleShimmerIO.observe(containerEl)
  } else {
    // 降级：直接启动
    _startAsideTitleShimmerLoop(titleEl)
  }
}

function _isChatHashRoute() {
  const p = (getCurrentRoute() || '/chat').split('?')[0]
  return p === '/chat' || p === '/chat-react'
}

function _resolveShellEl() {
  return _shellEl || document.getElementById('app-shell-aside')
}

/** 侧栏收起后宽度为 0，折叠按钮不可见；在 #app 上挂全局展开钮（全路由可用） */
function _ensureExpandBtn() {
  let btn = document.getElementById('shell-aside-expand')
  if (btn) return btn
  btn = document.createElement('button')
  btn.type = 'button'
  btn.id = 'shell-aside-expand'
  btn.className = 'shell-aside-expand-btn'
  btn.title = '展开侧栏'
  btn.setAttribute('aria-label', '展开侧栏')
  btn.textContent = '»'
  btn.hidden = true
  btn.addEventListener('click', () => {
    setShellAsideCollapsed(false)
  })
  const aside = _resolveShellEl()
  if (aside?.parentNode) {
    aside.parentNode.insertBefore(btn, aside.nextSibling)
  } else {
    document.getElementById('app')?.appendChild(btn)
  }
  return btn
}

function _isAppStudioHashRoute() {
  const p = (getCurrentRoute() || '').split('?')[0]
  return /^\/apps\/[^/]+(?:\/(?:run|history))?$/.test(p) || /^\/extensions\/[^/]+$/.test(p)
}

function _syncExpandBtn(_collapsed = getShellAsideCollapsed()) {
  const btn = _ensureExpandBtn()
  // 折叠态改为 icon rail，侧栏内折叠钮即可展开；全局展开钮仅作兜底隐藏
  btn.hidden = true
  btn.classList.remove('is-visible')
}

function _clearHoverExpand(el = _resolveShellEl()) {
  if (!el) return
  el.classList.remove('is-hover-expanded', 'is-hover-expanded-ready')
}

function _applyCollapsed(collapsed) {
  const el = _resolveShellEl()
  if (!el) return
  if (!_shellEl) _shellEl = el
  void patchPanelSettings({ shellAsideCollapsed: !!collapsed }, { silent: true })
  el.classList.toggle('collapsed', !!collapsed)
  // 折叠/展开都清掉悬停 peek：在侧栏内点折叠时鼠标仍在上面，残留
  // is-hover-expanded 会立刻拉回宽度；展开也不该带着 peek 类。
  _clearHoverExpand(el)
  const btn = el.querySelector('#shell-aside-collapse')
  if (btn) {
    btn.title = collapsed ? '展开侧栏' : '折叠侧栏'
    btn.setAttribute('aria-label', collapsed ? '展开侧栏' : '折叠侧栏')
    btn.classList.toggle('is-collapsed', !!collapsed)
  }
  _syncExpandBtn(collapsed)
}

/** 桌面折叠态悬停：先变宽再挂会话列表，避免主栏回流 + 首帧大列表 layout */
function _bindHoverExpand(el) {
  if (!el || el.dataset.shellHoverExpandBound === '1') return
  el.dataset.shellHoverExpandBound = '1'

  const mq =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 769px)')
      : { matches: false }
  let leaveTimer = 0
  let readyTimer = 0

  const clearTimers = () => {
    if (leaveTimer) {
      window.clearTimeout(leaveTimer)
      leaveTimer = 0
    }
    if (readyTimer) {
      window.clearTimeout(readyTimer)
      readyTimer = 0
    }
  }

  el.addEventListener('pointerenter', () => {
    if (!mq.matches || !el.classList.contains('collapsed')) return
    clearTimers()
    el.classList.add('is-hover-expanded')
    // 等宽度动画走一段，再挂会话列表（与顶栏/导航同步靠 is-hover-expanded，勿用纯 CSS :hover）
    readyTimer = window.setTimeout(() => {
      readyTimer = 0
      if (el.classList.contains('is-hover-expanded') && el.classList.contains('collapsed')) {
        el.classList.add('is-hover-expanded-ready')
      }
    }, 260)
  })

  el.addEventListener('pointerleave', () => {
    clearTimers()
    leaveTimer = window.setTimeout(() => {
      leaveTimer = 0
      _clearHoverExpand(el)
    }, 100)
  })
}

function _isMoreNavRoute(routePath) {
  const p = String(routePath || '')
  return (
    p === '/expert' ||
    p.startsWith('/expert/') ||
    p === '/agents' ||
    p.startsWith('/agents/') ||
    p === '/tools' ||
    p.startsWith('/tools/') ||
    p === '/cron' ||
    p === '/automation' ||
    p.startsWith('/knowledge') ||
    p === '/assets' ||
    p.startsWith('/assets/') ||
    p === '/memory' ||
    p.startsWith('/memory/') ||
    p === '/skills' ||
    p.startsWith('/skills/') ||
    p === '/models' ||
    p === '/channels' ||
    p === '/logs' ||
    p === '/extensions' ||
    p.startsWith('/extensions/')
  )
}

function _getNavMoreExpanded() {
  // TEMP: 中间折叠线先隐藏，子项（自动化等）常显；恢复折叠时改回读 localStorage
  return true
}

function _setNavMoreExpanded(expanded) {
  try {
    localStorage.setItem(LS_SHELL_NAV_MORE, expanded ? '1' : '0')
  } catch {
    /* ignore */
  }
  _applyNavMoreExpanded(expanded)
}

function _applyNavMoreExpanded(expanded) {
  const el = _resolveShellEl()
  if (!el) return
  const group = el.querySelector('[data-shell-nav-more]')
  if (!group) return
  group.classList.toggle('is-expanded', !!expanded)
  const toggle = group.querySelector('[data-shell-nav-more-toggle]')
  if (toggle) {
    toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false')
    toggle.classList.toggle('is-expanded', !!expanded)
  }
}

function _syncNavActive() {
  if (!_shellEl) return
  const routePath = (getCurrentRoute() || '/chat').split('?')[0]
  let moreChildActive = false
  _shellEl.querySelectorAll('[data-shell-nav]').forEach((btn) => {
    const target = btn.dataset.shellNav || ''
    let active = routePath === target
    if (target === '/chat' && (routePath === '/chat' || routePath === '/chat-react')) active = true
    if (target === '/expert' && (routePath === '/agents' || routePath.startsWith('/agents/'))) active = true
    if (target === '/tasks' && (routePath === '/tasks' || routePath.startsWith('/task/'))) active = true
    if (target === '/apps' && (routePath === '/apps' || routePath.startsWith('/apps/'))) active = true
    if (target === '/cron' && (routePath === '/cron' || routePath === '/automation')) active = true
    if (target === '/proactive' && (routePath === '/proactive' || routePath.startsWith('/proactive/'))) active = true
    if (target === '/extensions' && (routePath === '/extensions' || routePath.startsWith('/extensions/'))) active = true
    if (target === '/knowledge') {
      active =
        routePath === '/knowledge' ||
        routePath.startsWith('/knowledge/')
    }
    if (target === '/assets') {
      active =
        routePath === '/assets' ||
        routePath.startsWith('/assets/') ||
        routePath === '/memory' ||
        routePath.startsWith('/memory/') ||
        routePath === '/skills' ||
        routePath.startsWith('/skills/')
    }
    btn.classList.toggle('active', active)
    if (active) btn.setAttribute('aria-current', 'page')
    else btn.removeAttribute('aria-current')
    if (active && MORE_NAV_PATHS.some((p) => target === p || target.startsWith(p))) moreChildActive = true
  })
  // 当前落在「更多」子项时自动展开，便于看见高亮
  if (moreChildActive || _isMoreNavRoute(routePath)) {
    _applyNavMoreExpanded(true)
  } else {
    _applyNavMoreExpanded(_getNavMoreExpanded())
  }
}

function _closeMobileShell() {
  const el = document.getElementById('app-shell-aside')
  const overlay = document.getElementById('shell-aside-overlay')
  if (el) el.classList.remove('shell-aside-open')
  if (overlay) overlay.classList.remove('visible')
}

/** @type {Promise<typeof import('./settings-modal.js')> | null} */
let _settingsModalModPromise = null

function _loadSettingsModalModule() {
  if (!_settingsModalModPromise) {
    _settingsModalModPromise = import('./settings-modal.js')
  }
  return _settingsModalModPromise
}

function _scheduleSettingsPrefetch() {
  const run = () => {
    _loadSettingsModalModule()
      .then((m) => m.prefetchSettingsModal?.())
      .catch(() => {})
  }
  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(run, { timeout: 6000 })
  } else {
    setTimeout(run, 2500)
  }
}

function _bindSettingsPrefetchTrigger(el) {
  const btn = el.querySelector('#shell-footer-settings')
  if (!btn || btn.dataset.settingsPrefetchBound) return
  btn.dataset.settingsPrefetchBound = '1'
  let warmed = false
  const warm = () => {
    if (warmed) return
    warmed = true
    _loadSettingsModalModule()
      .then((m) => m.prefetchSettingsModal?.())
      .catch(() => {})
  }
  btn.addEventListener('pointerenter', warm, { passive: true })
  btn.addEventListener('focusin', warm)
}

/** Hover-warm heavy panels (same idea as session-list history prefetch). */
function _bindNavPanelPrefetch(el) {
  if (!el || el.dataset.navPrefetchBound) return
  el.dataset.navPrefetchBound = '1'
  const warmPath = (path) => {
    const p = String(path || '').trim()
    if (!p) return
    void import('../lib/nav-panel-prefetch.js')
      .then((m) => m.prefetchShellNav(p))
      .catch(() => {})
  }
  el.querySelectorAll('[data-shell-nav]').forEach((btn) => {
    const path = btn.dataset.shellNav
    if (!path || path === '/chat') return
    const warm = () => warmPath(path)
    // pointerdown fires before click — covers fast taps that skip hover warm.
    btn.addEventListener('pointerenter', warm, { passive: true })
    btn.addEventListener('pointerdown', warm, { passive: true })
    btn.addEventListener('focusin', warm)
  })
  const moreToggle = el.querySelector('[data-shell-nav-more-toggle]')
  if (moreToggle) {
    const warmMore = () => {
      void import('../lib/nav-panel-prefetch.js')
        .then((m) => m.prefetchMoreNavPanels())
        .catch(() => {})
    }
    moreToggle.addEventListener('pointerenter', warmMore, { passive: true })
    moreToggle.addEventListener('pointerdown', warmMore, { passive: true })
    moreToggle.addEventListener('focusin', warmMore)
  }
}

async function _openSettingsFromShell() {
  try {
    const { openSettingsModal } = await _loadSettingsModalModule()
    await openSettingsModal()
  } catch (e) {
    console.error('[shell-aside] open settings failed', e)
  }
}

function _bindShell(el) {
  el.addEventListener('click', (e) => {
    const moreToggle = e.target.closest('[data-shell-nav-more-toggle]')
    if (moreToggle) {
      const group = moreToggle.closest('[data-shell-nav-more]')
      const next = !group?.classList.contains('is-expanded')
      _setNavMoreExpanded(next)
      return
    }
    const navBtn = e.target.closest('[data-shell-nav]')
    if (navBtn) {
      const path = navBtn.dataset.shellNav
      // 工作台：跳转仪表盘首页（不新建会话；发消息才 create）；会话列表「新对话」才是空白草稿
      if (path === '/chat' && navBtn.dataset.shellHome) {
        if (_isChatHashRoute()) {
          window.dispatchEvent(new CustomEvent('evopanel:shell-open-home'))
        } else {
          try {
            sessionStorage.setItem('evopanel_pending_open_home', '1')
          } catch {
            /* ignore */
          }
          navigate('/chat')
        }
        _closeMobileShell()
        return
      }
      if (path) navigate(path)
      _closeMobileShell()
      return
    }
    if (e.target.closest('#shell-aside-collapse')) {
      const aside = _resolveShellEl()
      if (aside) _applyCollapsed(!aside.classList.contains('collapsed'))
      return
    }
    if (e.target.closest('.react-chat-aside-brand')) {
      const aside = _resolveShellEl()
      if (aside) _applyCollapsed(!aside.classList.contains('collapsed'))
      return
    }
    if (e.target.closest('#shell-footer-help')) {
      void import('../lib/page-help.js').then(m => m.showPageHelpPanel(getCurrentRoute(), 'overview'))
      return
    }
    if (e.target.closest('#shell-footer-settings')) {
      void _openSettingsFromShell()
      _closeMobileShell()
    }
  })
}

export function getShellAsideCollapsed() {
  const el = _resolveShellEl()
  return !!el?.classList.contains('collapsed')
}

export function setShellAsideCollapsed(collapsed) {
  _applyCollapsed(!!collapsed)
}

export function toggleShellAsideCollapsed() {
  setShellAsideCollapsed(!getShellAsideCollapsed())
}

export function openMobileShellAside() {
  const el = document.getElementById('app-shell-aside')
  if (!el) return
  el.classList.add('shell-aside-open')
  let overlay = document.getElementById('shell-aside-overlay')
  if (!overlay) {
    overlay = document.createElement('div')
    overlay.id = 'shell-aside-overlay'
    overlay.className = 'shell-aside-overlay'
    overlay.addEventListener('click', _closeMobileShell)
    document.getElementById('app')?.appendChild(overlay)
  }
  requestAnimationFrame(() => overlay.classList.add('visible'))
}

export function initShellAside(el) {
  if (!el) return
  _stopAsideTitleShimmer()
  _shellEl = el
  el.id = 'app-shell-aside'
  el.className = 'react-chat-session-aside shell-aside-host'
  el.setAttribute('aria-label', '主导航')

  el.innerHTML = `
    <div class="react-chat-aside-toolbar">
      <div class="react-chat-aside-brand">
        <span class="react-chat-aside-brand-logo lighthouse-reference-mark" aria-hidden="true"></span>
        <span class="react-chat-aside-toolbar-title">OneAgent</span>
        <span class="react-chat-aside-version">v${APP_VERSION}</span>
      </div>
      <button type="button" class="react-chat-aside-icon-btn shell-aside-collapse-btn" id="shell-aside-collapse" title="折叠侧栏" aria-label="折叠侧栏">
        ${_lucide('chevronLeft', 14, 1.5)}
      </button>
    </div>
    <nav class="react-chat-aside-primary" aria-label="产品导航">
      <button type="button" class="react-chat-aside-nav-item" data-shell-nav="/chat" data-shell-home="1" id="shell-btn-new-task" title="工作台" aria-label="工作台">
        <span class="react-chat-aside-nav-ic" aria-hidden>${_lucide('house')}</span>
        <span class="react-chat-aside-nav-label">工作台</span>
      </button>
      <button type="button" class="react-chat-aside-nav-item" data-shell-nav="/tasks" data-premium-nav="tasks" title="任务中心">
        <span class="react-chat-aside-nav-ic" aria-hidden>${_lucide('listTodo')}</span>
        <span class="react-chat-aside-nav-label">任务中心</span>
      </button>
      <button type="button" class="react-chat-aside-nav-item" data-shell-nav="/apps" data-premium-nav="apps" title="工作流">
        <span class="react-chat-aside-nav-ic" aria-hidden>${_lucide('layoutGrid')}</span>
        <span class="react-chat-aside-nav-label">工作流</span>
      </button>
      <button type="button" class="react-chat-aside-nav-item" data-shell-nav="/proactive" data-premium-nav="proactive" title="员工">
        <span class="react-chat-aside-nav-ic" aria-hidden>${_lucide('users')}</span>
        <span class="react-chat-aside-nav-label">员工</span>
      </button>
      <div class="shell-aside-nav-more" data-shell-nav-more>
        <button type="button" class="shell-aside-nav-more-toggle" data-shell-nav-more-toggle title="更多" aria-expanded="false" aria-controls="shell-nav-more-body">
          <span class="shell-aside-nav-more-line" aria-hidden="true"></span>
          <span class="shell-aside-nav-more-toggle-inner">
            <span class="shell-aside-nav-more-chevron" aria-hidden="true">${_lucide('chevronRight', 10, 1.75)}</span>
          </span>
          <span class="shell-aside-nav-more-line" aria-hidden="true"></span>
        </button>
        <div class="shell-aside-nav-more-body" id="shell-nav-more-body" role="group" aria-label="更多导航">
          <button type="button" class="react-chat-aside-nav-item" data-shell-nav="/expert" title="智能体 · 能力模板">
            <span class="react-chat-aside-nav-ic" aria-hidden>${_lucide('bot')}</span>
            <span class="react-chat-aside-nav-label">智能体</span>
          </button>
          <button type="button" class="react-chat-aside-nav-item" data-shell-nav="/cron" title="自动化">
            <span class="react-chat-aside-nav-ic" aria-hidden>${_lucide('clock')}</span>
            <span class="react-chat-aside-nav-label">自动化</span>
          </button>
          ${
            SHOW_KNOWLEDGE_OWNED_NAV
              ? `<button type="button" class="react-chat-aside-nav-item" data-shell-nav="/knowledge" data-testid="nav-knowledge-owned" title="知识库">
            <span class="react-chat-aside-nav-ic" aria-hidden>${_lucide('fileSearch')}</span>
            <span class="react-chat-aside-nav-label">知识库</span>
          </button>`
              : ''
          }
          <button type="button" class="react-chat-aside-nav-item" data-shell-nav="/assets" data-testid="nav-assets" title="资产中心">
            <span class="react-chat-aside-nav-ic" aria-hidden>${_lucide('bookOpen')}</span>
            <span class="react-chat-aside-nav-label">资产中心</span>
          </button>
          <button type="button" class="react-chat-aside-nav-item" data-shell-nav="/models" title="模型与账号"><span class="react-chat-aside-nav-ic" aria-hidden>${_lucide('models')}</span><span class="react-chat-aside-nav-label">模型与账号</span></button>
          <button type="button" class="react-chat-aside-nav-item" data-shell-nav="/tools" title="工具与连接器"><span class="react-chat-aside-nav-ic" aria-hidden>${_lucide('blocks')}</span><span class="react-chat-aside-nav-label">工具与连接器</span></button>
          <button type="button" class="react-chat-aside-nav-item" data-shell-nav="/channels" title="消息渠道"><span class="react-chat-aside-nav-ic" aria-hidden>${_lucide('channels')}</span><span class="react-chat-aside-nav-label">消息渠道</span></button>
          <button type="button" class="react-chat-aside-nav-item" data-shell-nav="/logs" title="维护日志"><span class="react-chat-aside-nav-ic" aria-hidden>${_lucide('logs')}</span><span class="react-chat-aside-nav-label">维护日志</span></button>
          <button type="button" class="react-chat-aside-nav-item" data-shell-nav="/extensions" title="Agent应用">
            <span class="react-chat-aside-nav-ic" aria-hidden>${_lucide('extensions')}</span>
            <span class="react-chat-aside-nav-label">Agent应用</span>
          </button>

        </div>
      </div>
    </nav>
    <div class="shell-aside-nav-divider" aria-hidden="true"></div>
    <div id="shell-chat-panel" class="shell-aside-recent"></div>
    <div class="react-chat-aside-footer shell-aside-bottom-bar">
      <div class="shell-aside-account-mount" id="shell-aside-account-mount"></div>
      <button type="button" class="shell-footer-icon-btn" id="shell-footer-help" title="当前页面使用指南" aria-label="当前页面使用指南">${_lucide('help')}</button>
      <button type="button" class="shell-footer-icon-btn" id="shell-footer-settings" title="设置" aria-label="设置">
        <span class="react-chat-aside-nav-ic" aria-hidden>${_lucide('settings')}</span>
      </button>
      <div class="shell-aside-notify-mount" id="shell-aside-notify-mount"></div>
    </div>
  `

  if (getPanelSetting('shellAsideCollapsed', false)) _applyCollapsed(true)
  else _applyCollapsed(false)

  _bindShell(el)
  _bindHoverExpand(el)
  _scheduleSettingsPrefetch()
  _bindSettingsPrefetchTrigger(el)
  _bindNavPanelPrefetch(el)
  mountSessionNotify(el.querySelector('#shell-aside-notify-mount'))
  void mountShellAccount(el.querySelector('#shell-aside-account-mount'))

  window.addEventListener('hashchange', () => {
    _syncNavActive()
    _syncExpandBtn()
  })

  _syncNavActive()
  _syncExpandBtn()
  void import('../lib/ws-client.js').then(({ wsClient }) => {
    void wsClient.hydrateGlobalWorkspaceHistoryOnce()
  })
  _startAsideTitleShimmer(el)
  _bindAsideTitleShimmerThemeSync(el)
}

/** 主题切换（科技风开关/明暗切换）会改变标题是否带渐变：重判一次，避免 rAF 该停不停。 */
function _bindAsideTitleShimmerThemeSync(containerEl) {
  if (_asideTitleShimmerBound) return
  _asideTitleShimmerBound = true
  const resync = () => {
    const titleEl = containerEl?.querySelector?.('.react-chat-aside-toolbar-title')
    if (!titleEl) return
    if (hasShimmerGradient(titleEl)) _startAsideTitleShimmerLoop(titleEl)
    else _stopAsideTitleShimmer()
  }
  window.addEventListener(SCIFI_UI_EVENT, resync)
  window.addEventListener('evopanel:panel-settings-changed', resync)
  window.addEventListener('evopanel:panel-settings-loaded', resync)
}

/** Kept for callers after activate; premium menus stay always visible. */
export function refreshShellAsideNav() {
  const el = _shellEl || document.getElementById('app-shell-aside')
  if (!el) return
  el.querySelectorAll('[data-premium-nav]').forEach((btn) => {
    btn.removeAttribute('hidden')
  })
}


