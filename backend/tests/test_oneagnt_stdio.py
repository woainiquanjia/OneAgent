import gc
import io
from types import SimpleNamespace
from evoflow import desktop_stdio

def test_repeated_utf8_setup_keeps_streams_open(monkeypatch):
    stdout = io.TextIOWrapper(io.BytesIO(), encoding="ascii")
    stderr = io.TextIOWrapper(io.BytesIO(), encoding="ascii")
    fake = SimpleNamespace(stdout=stdout, stderr=stderr, frozen=False)
    monkeypatch.setattr(desktop_stdio, "sys", fake)
    monkeypatch.setattr(desktop_stdio, "os", SimpleNamespace(name="nt"))
    desktop_stdio.reconfigure_stdio_utf8()
    desktop_stdio.reconfigure_stdio_utf8()
    gc.collect()
    assert fake.stdout is stdout
    assert fake.stderr is stderr
    for stream in (stdout, stderr):
        stream.write("对话引擎正常")
        stream.flush()
        assert not stream.closed
        assert stream.encoding == "utf-8"