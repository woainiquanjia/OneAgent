import { STARTUP_STAGES } from '../lib/startup-progress.js'

// Bundled Chinese greeting rendered offline with the system SAPI voice (Huihui).
// A real audio file is immune to WebView2 speechSynthesis quirks (missing onstart,
// swallowed speak calls) and plays under the packaged autoplay allowance.
const BOOT_VOICE_WAV = '/audio/oneagent-boot-greeting.wav'

const splash = document.getElementById('boot-splash')

if (splash) {
  const stage = splash.querySelector('.anime-stage')
  const loader = splash.querySelector('.anime-loader')
  const caption = splash.querySelector('.anime-caption')
  const track = splash.querySelector('.anime-track')
  const fill = track?.firstElementChild
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const list = loader?.querySelector('.boot-module-list') || document.createElement('div')
  const percent = loader?.querySelector('.boot-percent') || document.createElement('strong')
  const audioControls = document.createElement('div')
  const soundButton = document.createElement('button')
  const soundHint = document.createElement('span')
  const wave = document.createElement('span')
  let disposed = false
  let muted = false
  let audioContext = null
  let speechStarted = false
  let speechFinished = false
  let soundAttempted = false
  let gestureRetryArmed = false
  let autoplayBlocked = false
  let gestureRetryTeardown = null
  let waveTimer = 0
  let speechTimer = 0
  let blockedTimer = 0
  let chimeTimer = 0
  let greetingAudio = null

  list.className = 'boot-module-list'
  percent.className = 'boot-percent'
  audioControls.className = 'boot-audio-controls'
  soundButton.className = 'boot-sound-button'
  soundButton.type = 'button'
  soundHint.className = 'boot-sound-hint'
  wave.className = 'boot-voice-wave'
  wave.setAttribute('aria-hidden', 'true')
  for (let i = 0; i < 7; i += 1) wave.append(document.createElement('i'))
  audioControls.append(soundButton, wave, soundHint)
  if (loader) loader.append(percent, list, audioControls)

  track?.setAttribute('role', 'progressbar')
  track?.setAttribute('aria-label', '启动模块完成进度')
  track?.setAttribute('aria-valuemin', '0')
  track?.setAttribute('aria-valuemax', '100')

  try { muted = sessionStorage.getItem('oneagent:boot-muted') === '1' } catch { /* ignore */ }

  function renderProgress(detail) {
    if (disposed || !detail) return
    const completed = Math.max(0, Math.min(STARTUP_STAGES.length, Math.floor(Number(detail.completed) || 0)))
    const status = ['loading', 'ready', 'error'].includes(detail.status) ? detail.status : 'loading'
    const progress = status === 'ready' ? 100 : completed * (100 / STARTUP_STAGES.length)
    const active = Math.max(0, Math.min(STARTUP_STAGES.length - 1, Math.floor(Number(detail.active) || 0)))
    const text = detail.caption || (status === 'ready' ? '全部启动模块已就绪' : STARTUP_STAGES[active].loading)
    if (caption && caption.textContent !== text) caption.textContent = text

    // Percentage, bar, decorative light, module states and caption share one event.
    // No timer may invent progress between actual startup milestones.
    percent.textContent = `${progress}%`
    track?.setAttribute('aria-valuenow', String(progress))
    track?.setAttribute('aria-valuetext', `${text}，已完成 ${completed} / ${STARTUP_STAGES.length} 项`)
    fill?.style.setProperty('width', `${progress}%`, 'important')
    stage?.style.setProperty('--boot-progress', `${progress}%`)
    stage?.style.setProperty('--boot-scan-x', `${-65 + progress * 1.3}%`)
    stage?.style.setProperty('--boot-ring-angle', `${progress * 3.6}deg`)
    // Ambient sparks may move independently; they do not represent loading.
    splash.dataset.state = status
    list.replaceChildren(...STARTUP_STAGES.map((item, i) => {
      const element = document.createElement('span')
      const done = i < completed
      const loading = i === completed && status === 'loading'
      const failed = i === completed && status === 'error'
      element.textContent = `${done ? '✓' : loading ? '◌' : failed ? '!' : '○'} ${item.label}`
      element.dataset.state = done ? 'done' : loading ? 'loading' : failed ? 'error' : 'waiting'
      return element
    }))
  }

  function setSoundUI(state) {
    soundButton.dataset.state = state
    wave.dataset.state = state
    if (muted) {
      soundButton.textContent = '开启开机语音'
      soundButton.setAttribute('aria-pressed', 'false')
      soundHint.textContent = '声音已关闭'
    } else if (state === 'playing') {
      soundButton.textContent = '关闭开机语音'
      soundButton.setAttribute('aria-pressed', 'true')
      soundHint.textContent = '正在为你播报'
    } else if (state === 'blocked') {
      soundButton.textContent = '点击开启声音'
      soundButton.setAttribute('aria-pressed', 'false')
      soundHint.textContent = '系统需交互后播放'
    } else {
      soundButton.textContent = '关闭开机语音'
      soundButton.setAttribute('aria-pressed', 'true')
      soundHint.textContent = '开机语音提示'
    }
  }

  function stopAudio() {
    teardownGestureRetry()
    window.clearTimeout(waveTimer)
    window.clearTimeout(speechTimer)
    window.clearTimeout(blockedTimer)
    window.clearTimeout(chimeTimer)
    try { window.speechSynthesis?.cancel() } catch { /* ignore */ }
    if (greetingAudio) {
      greetingAudio.onplay = greetingAudio.onended = greetingAudio.onerror = null
      try { greetingAudio.pause() } catch { /* ignore */ }
      try { greetingAudio.src = '' } catch { /* ignore */ }
      greetingAudio = null
    }
    if (audioContext) void audioContext.close().catch(() => {})
    audioContext = null
    speechFinished = true
    setSoundUI(muted ? 'muted' : 'idle')
  }

  function animateWave() {
    if (disposed || speechFinished || muted) return
    wave.querySelectorAll('i').forEach((bar, i) => {
      const height = 5 + Math.round(Math.random() * 16) + (i === 3 ? 4 : 0)
      bar.style.setProperty('--voice-level', `${height}px`)
    })
    waveTimer = window.setTimeout(animateWave, 130)
  }

  async function playChime(allowResume = false) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (!AudioContextClass || muted || disposed) return false
    try {
      audioContext = new AudioContextClass()
      if (audioContext.state === 'suspended') {
        if (!allowResume) {
          await audioContext.close().catch(() => {})
          audioContext = null
          return false
        }
        await Promise.race([
          audioContext.resume(),
          new Promise(resolve => window.setTimeout(resolve, 700)),
        ])
      }
      if (audioContext.state !== 'running') return false
      const now = audioContext.currentTime
      ;[523.25, 659.25, 783.99].forEach((frequency, i) => {
        const oscillator = audioContext.createOscillator()
        const gain = audioContext.createGain()
        const start = now + i * 0.13
        oscillator.type = 'sine'
        oscillator.frequency.value = frequency
        gain.gain.setValueAtTime(0.0001, start)
        gain.gain.exponentialRampToValueAtTime(0.075, start + 0.025)
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.32)
        oscillator.connect(gain)
        gain.connect(audioContext.destination)
        oscillator.start(start)
        oscillator.stop(start + 0.34)
      })
      chimeTimer = window.setTimeout(() => {
        if (audioContext) void audioContext.close().catch(() => {})
        audioContext = null
      }, 1200)
      return true
    } catch {
      if (audioContext) void audioContext.close().catch(() => {})
      audioContext = null
      return false
    }
  }

  function teardownGestureRetry() {
    if (gestureRetryTeardown) {
      gestureRetryTeardown()
      gestureRetryTeardown = null
    }
    gestureRetryArmed = false
  }

  // WebView2 may block autoplay without the --autoplay-policy flag. When the
  // unattended boot sound cannot start, arm a one-shot retry on the first user
  // gesture so the greeting still plays rather than staying silent forever.
  function armGestureRetry() {
    if (gestureRetryArmed || muted || disposed) return
    gestureRetryArmed = true
    const onFirstGesture = event => {
      // The sound button owns its own click → don't double-play from this fallback.
      if (event.target === soundButton || soundButton.contains(event.target)) return
      teardownGestureRetry()
      if (muted || disposed || speechStarted) return
      // A gesture unlocks AudioContext / speechSynthesis; replay once.
      soundAttempted = false
      speechFinished = false
      autoplayBlocked = false
      setSoundUI('idle')
      void playVoice(true)
    }
    const opts = { capture: true }
    window.addEventListener('pointerdown', onFirstGesture, opts)
    window.addEventListener('keydown', onFirstGesture, opts)
    gestureRetryTeardown = () => {
      window.removeEventListener('pointerdown', onFirstGesture, opts)
      window.removeEventListener('keydown', onFirstGesture, opts)
    }
  }

  // Primary greeting path: a bundled WAV rendered offline from the system SAPI
  // voice. HTMLAudioElement autoplay is permitted inside the packaged WebView2
  // (additionalBrowserArgs carries --autoplay-policy=no-user-gesture-required),
  // and unlike speechSynthesis the play() promise reports blockage reliably.
  function playGreetingWav(userInitiated = false) {
    return new Promise(resolve => {
      try {
        const audio = new Audio(BOOT_VOICE_WAV)
        audio.preload = 'auto'
        audio.volume = 0.9
        greetingAudio = audio
        let settled = false
        const finish = outcome => {
          if (settled) return
          settled = true
          if (outcome === 'played') {
            speechFinished = false
            setSoundUI('playing')
            if (!reducedMotion.matches) animateWave()
          }
          resolve(outcome)
        }
        // "playing" means the pipeline actually emitted media. The bare "play"
        // event also fires before any data exists (even on a 404), so it cannot
        // be used as the success signal.
        audio.addEventListener('playing', () => {
          speechStarted = true
          autoplayBlocked = false
          teardownGestureRetry()
          window.clearTimeout(blockedTimer)
          finish('played')
        })
        audio.addEventListener('ended', () => {
          speechFinished = true
          window.clearTimeout(waveTimer)
          if (greetingAudio === audio) greetingAudio = null
          if (!disposed) setSoundUI('idle')
          finish('ended')
        })
        audio.addEventListener('error', () => {
          if (greetingAudio === audio) greetingAudio = null
          // Missing/failed asset → let the Web Speech fallback take over.
          finish('unsupported')
        })
        const playPromise = audio.play()
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              // Belt-and-braces if the "playing" event was missed.
              if (audio.readyState >= 2) finish('played')
            })
            .catch(err => {
              if (greetingAudio === audio) greetingAudio = null
              if (String(err?.name || '') === 'NotAllowedError') {
                if (!userInitiated) {
                  autoplayBlocked = true
                  armGestureRetry()
                }
                finish('blocked')
              } else {
                // NotSupportedError / AbortError: asset unusable → speech fallback.
                finish('unsupported')
              }
            })
        }
      } catch {
        greetingAudio = null
        resolve('unsupported')
      }
    })
  }

  async function playVoice(userInitiated = false) {
    if (soundAttempted || muted || disposed) return
    soundAttempted = true

    // 1) Bundled WAV greeting — deterministic and independent of Web Speech quirks.
    const wavResult = await playGreetingWav(userInitiated)
    if (wavResult === 'played' || wavResult === 'ended') return

    // 2) Fallback: synthesized three-note chime + Web Speech utterance.
    const chimePlayed = await playChime(userInitiated)
    const Speech = window.speechSynthesis
    const Utterance = window.SpeechSynthesisUtterance
    if (!Speech || !Utterance || muted || disposed) {
      if (!chimePlayed && !userInitiated) {
        autoplayBlocked = true
        armGestureRetry()
      }
      setSoundUI(chimePlayed ? 'idle' : 'blocked')
      return
    }
    const utterance = new Utterance('你好，One Agent 已启动，欢迎回来')
    utterance.lang = 'zh-CN'
    utterance.rate = 1.02
    utterance.pitch = 1.04
    utterance.volume = 0.85
    const voices = Speech.getVoices()
    const chineseVoice = voices.find(voice => /^zh[-_]CN/i.test(voice.lang)) || voices.find(voice => /^zh/i.test(voice.lang))
    if (chineseVoice) utterance.voice = chineseVoice
    utterance.onstart = () => {
      if (muted || disposed) { Speech.cancel(); return }
      speechStarted = true
      autoplayBlocked = false
      teardownGestureRetry()
      window.clearTimeout(blockedTimer)
      setSoundUI('playing')
      if (!reducedMotion.matches) animateWave()
    }
    utterance.onend = utterance.onerror = () => {
      speechFinished = true
      window.clearTimeout(waveTimer)
      if (!disposed) setSoundUI('idle')
    }
    try {
      // A short delay separates the voice from the three-note startup chime.
      await new Promise(resolve => { speechTimer = window.setTimeout(resolve, chimePlayed ? 480 : 80) })
      if (muted || disposed) return
      Speech.speak(utterance)
      blockedTimer = window.setTimeout(() => {
        if (!speechStarted && !speechFinished && !disposed && !muted) {
          setSoundUI('blocked')
          // speechSynthesis swallowed the call without a gesture → retry on first gesture.
          if (!userInitiated) {
            autoplayBlocked = true
            armGestureRetry()
          }
        }
      }, 900)
    } catch {
      if (!chimePlayed && !userInitiated) {
        autoplayBlocked = true
        armGestureRetry()
      }
      setSoundUI(chimePlayed ? 'idle' : 'blocked')
    }
  }

  soundButton.addEventListener('click', () => {
    const blocked = soundButton.dataset.state === 'blocked'
    if (muted || blocked) {
      muted = false
      soundAttempted = false
      speechFinished = false
      speechStarted = false
      setSoundUI('idle')
      void playVoice(true)
    } else {
      muted = true
      stopAudio()
    }
    try { sessionStorage.setItem('oneagent:boot-muted', muted ? '1' : '0') } catch { /* ignore */ }
  })

  const onProgress = event => {
    const detail = event.detail
    if (!detail || typeof detail !== 'object') return
    renderProgress(detail)
    if (detail.status === 'ready') window.removeEventListener('oneagnt:startup-progress', onProgress)
  }
  window.addEventListener('oneagnt:startup-progress', onProgress)

  // A navigation resets the shared loading surface before a new first-surface run.
  const onRetry = () => {
    renderProgress({ completed: 0, active: 0, status: 'loading', caption: '正在连接本地服务…' })
  }
  window.addEventListener('oneagnt:startup-retry', onRetry)

  // The renderer can start after the application has already reached a stage.
  if (window.__ONEAGNT_STARTUP_READY__) {
    renderProgress({ completed: STARTUP_STAGES.length, progress: 100, status: 'ready', caption: '全部启动模块已就绪' })
    window.removeEventListener('oneagnt:startup-progress', onProgress)
  } else {
    renderProgress(window.__ONEAGNT_STARTUP_PROGRESS__ || {
      completed: 0, active: 0, progress: 0, status: 'loading', caption: '正在连接本地服务…',
    })
  }

  const splashObserver = new MutationObserver(() => {
    if (!splash.isConnected || splash.classList.contains('boot-splash--hide')) {
      disposed = true
      window.removeEventListener('oneagnt:startup-progress', onProgress)
      window.removeEventListener('oneagnt:startup-retry', onRetry)
      splashObserver.disconnect()
      stopAudio()
    }
  })
  splashObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] })
  setSoundUI(muted ? 'muted' : 'idle')
  if (!muted) void playVoice()
}
