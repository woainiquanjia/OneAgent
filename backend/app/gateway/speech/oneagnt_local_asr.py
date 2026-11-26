"""Local, bounded WAV transcription. Never download models on an API request."""
import importlib.util
import io
import os
from pathlib import Path
import threading
import wave

MAX_AUDIO_BYTES = 2 * 1024 * 1024
_lock = threading.Lock()
_model = None

def model_path():
    return Path(os.environ.get("ONEAGNT_WHISPER_MODEL") or str(Path(os.environ.get("EVOFLOW_CONFIG_DIR", str(Path.home() / ".oneagnt"))) / "models" / "whisper" / "tiny.pt"))

def available():
    return model_path().is_file() and importlib.util.find_spec("whisper") is not None

def decode_wav(data):
    import numpy as np
    if not data or len(data) > MAX_AUDIO_BYTES:
        raise ValueError("语音文件为空或超过 2 MB，请缩短录音")
    try:
        with wave.open(io.BytesIO(data), "rb") as wav:
            if wav.getnchannels() != 1 or wav.getsampwidth() != 2 or wav.getframerate() != 16000:
                raise ValueError("本地语音需要 16 kHz 单声道 PCM16 WAV")
            frames = wav.getnframes()
            if frames > 60 * 16000:
                raise ValueError("录音不能超过 60 秒")
            raw = wav.readframes(frames)
            if len(raw) != frames * 2:
                raise ValueError("语音文件不完整")
            return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    except (wave.Error, EOFError) as exc:
        raise ValueError("无效的 WAV 语音文件") from exc

def transcribe(data):
    global _model
    audio = decode_wav(data)
    if not available():
        raise ValueError("本地识别模型未安装")
    if not _lock.acquire(blocking=False):
        raise RuntimeError("本地语音正在识别，请稍后重试")
    try:
        import numpy as np
        if not len(audio) or float(np.max(np.abs(audio))) < 0.01:
            return ""
        if _model is None:
            import torch
            import whisper
            torch.set_num_threads(2)
            _model = whisper.load_model(str(model_path()), device="cpu")
        result = _model.transcribe(audio, language="zh", fp16=False, temperature=0, condition_on_previous_text=False)
        return "".join(str(s.get("text", "")) for s in result.get("segments", []) if float(s.get("no_speech_prob", 0)) < 0.6).strip()
    finally:
        _lock.release()
