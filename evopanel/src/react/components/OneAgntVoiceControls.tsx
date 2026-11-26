import { useEffect, useRef, useState } from 'react'
import { getWakeChatState, subscribeWakeChat, registerWakeChatHandler, cancelWakeChatCapture, setWakeChatEnabled } from '../../lib/oneagnt-wake-session.js'
import { ONEAGNT_WAKE_LABEL } from '../../lib/oneagnt-wake-policy.js'
export function OneAgntVoiceControls({ onSend, sessionKey, busy }: { onSend: (text: string) => Promise<unknown> | void; sessionKey: string; busy: boolean }) {
  const [status, setStatus] = useState(getWakeChatState)
  const [enabled, setEnabled] = useState(false)
  const [changing, setChanging] = useState(false)
  const latest = useRef({ onSend, busy }); latest.current = { onSend, busy }
  useEffect(() => subscribeWakeChat((s: any) => { setStatus(s); setEnabled(s.phase !== 'off') }), [])
  useEffect(() => registerWakeChatHandler(async (text) => {
    if (latest.current.busy) throw new Error('当前对话正在处理任务，请稍后再说')
    return latest.current.onSend(text)
  }), [sessionKey])
  useEffect(() => {
    void import('../../lib/background-voice.js').then(m => {
      const active = m.isWakeWordActive(); setEnabled(active)
      if (active && getWakeChatState().phase === 'off') setWakeChatEnabled(true)
    })
  }, [])
  useEffect(() => {
    let disposed = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let attempts = 0
    async function probe() {
      try {
        const { fetchSpeechConfigured } = await import('../../lib/speech-client.js')
        if (await fetchSpeechConfigured()) {
          if (!disposed) window.dispatchEvent(new Event('evopanel:media-updated'))
          return
        }
      } catch { /* Gateway may still be starting. */ }
      if (!disposed && ++attempts < 30) timer = setTimeout(probe, 3000)
    }
    void probe()
    return () => { disposed = true; clearTimeout(timer) }
  }, [])
  async function toggle() {
    setChanging(true)
    try {
      const { toggleWakeWord, isWakeWordActive } = await import('../../lib/background-voice.js')
      const target = !isWakeWordActive()
      if (!target) cancelWakeChatCapture()
      const active = await toggleWakeWord(target)
      setEnabled(active)
      setWakeChatEnabled(active, target && !active ? '唤醒引擎未启动，请检查麦克风权限或设备是否被占用' : '')
      const { patchPanelSettings } = await import('../../lib/panel-settings.js')
      await patchPanelSettings({ voiceWakeEnabled: active, oneagntWakeConsent: active })
    } catch (e: any) {
      cancelWakeChatCapture()
      const { toggleWakeWord } = await import('../../lib/background-voice.js')
      await toggleWakeWord(false)
      setEnabled(false)
      setWakeChatEnabled(false, e?.message || String(e))
    }
    finally { setChanging(false) }
  }
  const labels: Record<string, string> = { off: '唤醒已关闭', listening: '正在监听唤醒词', starting: '正在打开麦克风', recording: '已唤醒，请说话；停顿后发送', transcribing: '正在本地识别', sending: '正在发送语音指令' }
  return <div className="oneagnt-voice-controls" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', padding: '8px 12px', border: '1px solid #dbeafe', borderRadius: 12, background: '#f5f9ff', color: '#214776', fontSize: 12 }}>
    <button type="button" className="btn btn-sm" aria-pressed={enabled} disabled={changing} onClick={() => void toggle()}>{changing ? '正在切换…' : enabled ? '关闭实时唤醒' : '开启实时唤醒'}</button>
    <span role="status" aria-live="polite">{status.error || labels[status.phase] || '语音助手'}</span>
    <span>唤醒词：{ONEAGNT_WAKE_LABEL}</span>
    <span>本机检测唤醒词 · 点击输入框麦克风可手动说话</span>
    {['starting', 'recording', 'transcribing'].includes(status.phase) && <button type="button" onClick={() => { cancelWakeChatCapture(); setWakeChatEnabled(enabled) }}>取消本次录音</button>}
  </div>
}
