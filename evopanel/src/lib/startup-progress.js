/** The first visible surface owns startup progress; the splash only renders it. */
export const STARTUP_STAGES = Object.freeze([
  { id: 'backend', label: '本地服务', loading: '正在连接本地服务…' },
  { id: 'fonts', label: '字体', loading: '正在加载字体…' },
  { id: 'skills', label: '技能', loading: '正在加载技能…' },
  { id: 'plugins', label: '插件', loading: '正在加载插件…' },
  { id: 'surface', label: '当前页面', loading: '正在准备当前页面…' },
  { id: 'images', label: '界面图片', loading: '正在加载界面图片…' },
])

let startupSequence = 0

export function publishStartupProgress({ completed = 0, active = completed, status = 'loading', caption = '', run } = {}) {
  const hasRun = Number.isFinite(Number(run))
  const runId = hasRun ? Math.max(1, Math.floor(Number(run))) : startupSequence
  if (hasRun && runId < startupSequence) return null
  startupSequence = Math.max(startupSequence, runId)
  const stageCount = STARTUP_STAGES.length
  const done = Math.max(0, Math.min(stageCount, Math.floor(Number(completed) || 0)))
  const current = Math.max(0, Math.min(stageCount - 1, Math.floor(Number(active) || 0)))
  const state = ['loading', 'ready', 'error'].includes(status) ? status : 'loading'
  const detail = {
    completed: state === 'ready' ? stageCount : done,
    active: current,
    status: state,
    progress: state === 'ready' ? 100 : done * (100 / stageCount),
    caption: caption || (state === 'ready' ? '全部启动模块已就绪' : STARTUP_STAGES[current].loading),
    run: runId,
  }
  window.__ONEAGNT_STARTUP_PROGRESS__ = detail
  window.dispatchEvent(new CustomEvent('oneagnt:startup-progress', { detail }))
  return detail
}
