import { useRef, useState, useEffect } from 'react'
import { api, checkBackendReady } from '../../lib/tauri-api.js'

export function AigantDiagnostics() {
  const [busy, setBusy] = useState(false)
  const [report, setReport] = useState('尚未检查。点击检查获取当前服务状态。')
  const alive = useRef(true)
  const running = useRef(false)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  async function inspect() {
    if (running.current) return
    running.current = true
    setBusy(true)
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const result = await Promise.race([
        (async () => {
          const ready = await checkBackendReady()
          if (!ready) return '后端尚未就绪。首次启动需要初始化，请稍后重新检查。'
          const response = await api.listModels()
          const models = Array.isArray(response) ? response : response?.models
          if (!Array.isArray(models)) return '后端已就绪，但模型列表格式无法识别，请检查模型设置。'
          return models.length ? `后端已就绪，已配置 ${models.length} 个模型。模型凭据和实际推理能力需要通过对话验证。` : '后端已就绪，尚未配置模型。请先添加模型，再开始执行任务。'
        })(),
        new Promise<string>((_, reject) => { timer = setTimeout(() => reject(new Error('检查超时，请稍后重试')), 15000) }),
      ])
      if (alive.current) setReport(`${new Date().toLocaleTimeString()} · ${result}`)
    } catch (error) {
      if (alive.current) setReport(`检查未完成：${error instanceof Error ? error.message : '服务连接失败'}`)
    } finally {
      clearTimeout(timer)
      running.current = false
      if (alive.current) setBusy(false)
    }
  }
  return <section className="aigant-diagnostics" aria-label="运行诊断">
    <div><h2>运行诊断</h2><p role="status" aria-live="polite">{report}</p></div>
    <div className="aigant-diagnostics-actions"><button type="button" disabled={busy} onClick={inspect}>{busy ? '检查中…' : '检查运行环境'}</button><a href="#/settings?tab=models">配置模型 →</a></div>
  </section>
}