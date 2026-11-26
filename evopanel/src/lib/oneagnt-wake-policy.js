export const ONEAGNT_WAKE_LABEL = '你好小万 / 小万小万'
export function matchesOneAgntWake(text) {
  const n = String(text || '').toLowerCase().replace(/[\s，。！？,.!?、_-]/g, '')
  return ['你好小万', '小万小万', '你好oneagnt', '你好oneagent'].some(p => n.includes(p))
}
export function wakeCaptureDecision({ elapsedMs, silenceMs, speechMs }) {
  if (elapsedMs >= 20000) return speechMs >= 200 ? 'send' : 'cancel'
  if (speechMs >= 200 && silenceMs >= 1400) return 'send'
  if (speechMs < 200 && elapsedMs >= 8000) return 'cancel'
  return 'wait'
}
