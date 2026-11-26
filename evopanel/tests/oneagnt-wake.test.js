import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { matchesOneAgntWake, wakeCaptureDecision } from '../src/lib/oneagnt-wake-policy.js'
const mock = vi.hoisted(() => ({ start: vi.fn(), stop: vi.fn(), cancel: vi.fn(), active: vi.fn(() => false) }))
vi.mock('../src/lib/voice-capture-service.js', () => ({ startVoiceCapture: mock.start, stopVoiceCapture: mock.stop, cancelVoiceCapture: mock.cancel, isVoiceCaptureActive: mock.active }))
vi.mock('../src/lib/background-voice.js', () => ({ isWakeWordActive: () => true }))
describe('wake policy', () => {
 it('matches intended wake phrases without waking on old name or casual short names', () => {
  expect(matchesOneAgntWake('你好，小万！')).toBe(true)
  expect(matchesOneAgntWake('小万小万')).toBe(true)
  expect(matchesOneAgntWake('小万')).toBe(false)
  expect(matchesOneAgntWake('小V小V')).toBe(false)
 })
 it('does not send silence or a brief click, stops after a complete phrase', () => {
  expect(wakeCaptureDecision({elapsedMs: 8000,silenceMs: 7000,speechMs: 80})).toBe('cancel')
  expect(wakeCaptureDecision({elapsedMs: 3000,silenceMs: 1450,speechMs: 600})).toBe('send')
  expect(wakeCaptureDecision({elapsedMs: 2000,silenceMs: 100,speechMs: 600})).toBe('wait')
 })
})
describe('wake recording lifecycle', () => {
 let m, options, cleanup
 beforeEach(async () => {
  vi.useFakeTimers(); vi.resetModules(); vi.clearAllMocks()
  mock.start.mockImplementation(async o => { options = o })
  mock.stop.mockResolvedValue({transcript:'测试指令'})
  m = await import('../src/lib/oneagnt-wake-session.js')
  m.setWakeChatEnabled(true)
 })
 afterEach(() => { cleanup?.(); m.cancelWakeChatCapture(); vi.useRealTimers() })
 it('sends one completed utterance exactly once', async () => {
  const send=vi.fn(); cleanup=m.registerWakeChatHandler(send)
  await m.wakeCurrentChat()
  for(let i=0;i<6;i++){await vi.advanceTimersByTimeAsync(50); options.onLevel([0.7])}
  await vi.advanceTimersByTimeAsync(1600)
  expect(send).toHaveBeenCalledExactlyOnceWith('测试指令')
  expect(mock.stop).toHaveBeenCalledTimes(1)
 })
 it('cancels silence without sending', async () => {
  const send=vi.fn(); cleanup=m.registerWakeChatHandler(send)
  await m.wakeCurrentChat(); await vi.advanceTimersByTimeAsync(8100)
  expect(mock.cancel).toHaveBeenCalled(); expect(send).not.toHaveBeenCalled()
 })
 it('discards a transcription arriving after cancellation', async () => {
  let resolve; mock.stop.mockImplementation(() => new Promise(r => {resolve=r}))
  const send=vi.fn(); cleanup=m.registerWakeChatHandler(send)
  await m.wakeCurrentChat(); options.onPartial('测试指令')
  await vi.advanceTimersByTimeAsync(1500)
  m.cancelWakeChatCapture(); resolve({transcript:'迟到结果'})
  await vi.advanceTimersByTimeAsync(1)
  expect(send).not.toHaveBeenCalled()
 })
})
