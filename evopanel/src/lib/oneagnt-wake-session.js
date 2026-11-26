import { startVoiceCapture, stopVoiceCapture, cancelVoiceCapture, isVoiceCaptureActive } from './voice-capture-service.js'
import { wakeCaptureDecision } from './oneagnt-wake-policy.js'
let state = { phase: 'off', text: '', error: '' }
let handler = null
let ownsCapture = false
let starting = false
let generation = 0
let timer = null
const listeners = new Set()
export function getWakeChatState() { return state }
export function subscribeWakeChat(fn) { listeners.add(fn); return () => { listeners.delete(fn) } }
function publish(patch) { state = { ...state, ...patch }; for (const fn of listeners) fn(state) }
export function registerWakeChatHandler(fn) {
  handler = fn
  return () => { if (handler === fn) { handler = null; cancelWakeChatCapture() } }
}
export function setWakeChatEnabled(enabled, error = '') { publish({ phase: enabled ? 'listening' : 'off', error, text: '' }) }
export function cancelWakeChatCapture() {
  generation++; clearInterval(timer); timer = null
  publish({ phase: state.phase === 'off' ? 'off' : 'listening', text: '' })
  if (ownsCapture) { ownsCapture = false; cancelVoiceCapture() }
}
export async function wakeCurrentChat() {
  if (starting || ownsCapture || ['starting', 'recording', 'transcribing', 'sending'].includes(state.phase)) return
  if (isVoiceCaptureActive()) return
  if (!handler) {
    const { navigate } = await import('../router.js')
    navigate('/chat')
    for (let i = 0; i < 20 && !handler; i++) await new Promise(r => setTimeout(r, 100))
  }
  if (!handler) { publish({ error: '请先打开一个对话，再说唤醒词' }); return }
  const send = handler
  const token = ++generation
  ownsCapture = true
  publish({ phase: 'starting', text: '', error: '' })
  let speechMs = 0, lastSpeech = Date.now(), lastLevelAt = Date.now()
  const finish = async (submit) => {
    if (token !== generation || !ownsCapture) return
    clearInterval(timer); timer = null
    publish({ phase: 'transcribing' })
    try {
      if (!submit) { cancelVoiceCapture(); return }
      const result = await stopVoiceCapture()
      if (token !== generation) return
      if (result.error) throw result.error
      const text = String(result.transcript || '').trim()
      if (!text) throw new Error('没有识别到指令，请靠近麦克风重试')
      if (handler !== send) throw new Error('对话已切换，本次语音未发送')
      publish({ phase: 'sending', text })
      await send(text)
    } catch (e) { if (token === generation) publish({ error: e?.message || String(e) }) }
    finally {
      if (token === generation) {
        ownsCapture = false
        const { isWakeWordActive } = await import('./background-voice.js')
        publish({ phase: isWakeWordActive() ? 'listening' : 'off' })
      }
    }
  }
  try {
    starting = true
    await startVoiceCapture({
      onPartial: text => { if (token === generation && text) { speechMs = Math.max(speechMs, 200); lastSpeech = Date.now(); publish({ text }) } },
      onLevel: levels => {
        const now = Date.now(), dt = Math.min(100, now - lastLevelAt); lastLevelAt = now
        if (Math.max(0, ...levels) > 0.12) { speechMs += dt; lastSpeech = now }
      },
    })
    if (token !== generation) { cancelVoiceCapture(); return }
    publish({ phase: 'recording' })
    const started = Date.now(); lastSpeech = started
    timer = setInterval(() => {
      const decision = wakeCaptureDecision({ elapsedMs: Date.now() - started, silenceMs: Date.now() - lastSpeech, speechMs })
      if (decision !== 'wait') void finish(decision === 'send')
    }, 100)
  } catch (e) {
    if (token === generation) { ownsCapture = false; publish({ phase: 'listening', error: e?.message || String(e) }) }
  } finally { starting = false }
}
