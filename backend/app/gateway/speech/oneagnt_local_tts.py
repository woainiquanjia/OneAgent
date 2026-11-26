"""Windows installed voices. Plain text only; no network and no shell interpolation."""
import os
from pathlib import Path
import subprocess
import tempfile
import threading
_lock = threading.Lock()

def available():
    return os.name == "nt"

def synthesize(text):
    if not available(): raise ValueError("本机语音播报仅支持 Windows")
    if not text.strip() or len(text) > 4000: raise ValueError("播报文字长度无效")
    if not _lock.acquire(blocking=False): raise RuntimeError("语音正在合成，请稍后重试")
    try:
        with tempfile.TemporaryDirectory(prefix="oneagnt-tts-") as tmp:
            output = Path(tmp) / "speech.wav"
            env = dict(os.environ, ONEAGNT_TTS_TEXT=text, ONEAGNT_TTS_PATH=str(output))
            script = r"""$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $voice = $s.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like 'zh*' } | Select-Object -First 1
  if ($voice) { $s.SelectVoice($voice.VoiceInfo.Name) }
  $format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
  $s.SetOutputToWaveFile($env:ONEAGNT_TTS_PATH, $format)
  $s.Speak($env:ONEAGNT_TTS_TEXT)
} finally { $s.Dispose() }
"""
            subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", script], env=env, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, timeout=60, check=True, creationflags=subprocess.CREATE_NO_WINDOW)
            return output.read_bytes()
    finally:
        _lock.release()
