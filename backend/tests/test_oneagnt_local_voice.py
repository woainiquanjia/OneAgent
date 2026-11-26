import io, wave
import pytest
from app.gateway.speech import oneagnt_local_asr as asr

def wav(rate=16000, channels=1):
    b=io.BytesIO()
    with wave.open(b,'wb') as w:
        w.setnchannels(channels); w.setsampwidth(2); w.setframerate(rate); w.writeframes(b'\x00\x00'*rate*channels)
    return b.getvalue()

def test_decode_pcm_and_reject_invalid_audio():
    assert len(asr.decode_wav(wav())) == 16000
    for value in [b'', b'invalid', wav(48000), wav(channels=2), b'x'*(asr.MAX_AUDIO_BYTES+1)]:
        with pytest.raises(ValueError): asr.decode_wav(value)

def test_silence_never_hallucinates_or_loads_model(monkeypatch):
    monkeypatch.setattr(asr,'available',lambda:True)
    monkeypatch.setattr(asr,'_model',None)
    assert asr.transcribe(wav()) == ''
    assert asr._model is None

def test_parallel_request_fails_fast(monkeypatch):
    monkeypatch.setattr(asr,'available',lambda:True)
    asr._lock.acquire()
    try:
        with pytest.raises(RuntimeError, match='正在识别'): asr.transcribe(wav())
    finally: asr._lock.release()
