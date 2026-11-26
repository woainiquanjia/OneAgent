// @ts-nocheck — mechanical P145 extract.
/**
 * Probe ASR / Web Speech availability and update speechEnabled.
 * Extracted from ChatApp.tsx (P145).
 */
export type RefreshSpeechConfiguredCtx = Record<string, any>

export function refreshSpeechConfigured(ctx: RefreshSpeechConfiguredCtx): void {
  void (async () => {
    try {
      const { isWebSpeechCaptureAvailable } = await import('../../../lib/web-speech-capture.js')
      const webAvailable = isWebSpeechCaptureAvailable()
      const { fetchSpeechConfigured } = await import('../../../lib/speech-client.js')
      ctx.setSpeechEnabled(!!(await fetchSpeechConfigured()) || webAvailable)
    } catch {
      ctx.setSpeechEnabled(false)
    }
  })()
}
