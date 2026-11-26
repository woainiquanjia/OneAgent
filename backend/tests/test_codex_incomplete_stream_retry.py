import pytest
from types import SimpleNamespace
from langchain_core.messages import HumanMessage

from evoflow.models.openai_codex_provider import CodexOverloadedError, IncompleteCodexStreamError, runtimeChatModel


def test_incomplete_stream_retries_once(monkeypatch):
    monkeypatch.setattr(runtimeChatModel, "_load_codex_auth", lambda *args: SimpleNamespace(access_token="test", account_id="test", source="test"))
    monkeypatch.setattr("evoflow.models.openai_codex_provider.time.sleep", lambda _: None)
    calls = []

    def stream(*args):
        calls.append(1)
        if len(calls) == 1:
            raise IncompleteCodexStreamError("incomplete")
        return {"output": []}

    monkeypatch.setattr(runtimeChatModel, "_stream_response", stream)
    assert runtimeChatModel()._call_codex_api([HumanMessage(content="test")]) == {"output": []}
    assert len(calls) == 2


def test_incomplete_stream_does_not_retry_forever(monkeypatch):
    monkeypatch.setattr(runtimeChatModel, "_load_codex_auth", lambda *args: SimpleNamespace(access_token="test", account_id="test", source="test"))
    monkeypatch.setattr("evoflow.models.openai_codex_provider.time.sleep", lambda _: None)
    calls = []

    def stream(*args):
        calls.append(1)
        raise IncompleteCodexStreamError("incomplete")

    monkeypatch.setattr(runtimeChatModel, "_stream_response", stream)
    with pytest.raises(RuntimeError, match="自动重试后"):
        runtimeChatModel(retry_max_attempts=3)._call_codex_api([HumanMessage(content="test")])
    assert len(calls) == 2


def test_overload_retries_once_without_replaying_tools(monkeypatch):
    monkeypatch.setattr(runtimeChatModel, "_load_codex_auth", lambda *args: SimpleNamespace(access_token="test", account_id="test", source="test"))
    waits, calls = [], []
    monkeypatch.setattr("evoflow.models.openai_codex_provider.time.sleep", waits.append)

    def stream(*args):
        calls.append(1)
        if len(calls) == 1:
            raise CodexOverloadedError("overloaded")
        return {"output": []}

    monkeypatch.setattr(runtimeChatModel, "_stream_response", stream)
    assert runtimeChatModel()._call_codex_api([HumanMessage(content="test")]) == {"output": []}
    assert len(calls) == 2 and waits == [5]


def test_overload_stops_after_one_retry(monkeypatch):
    monkeypatch.setattr(runtimeChatModel, "_load_codex_auth", lambda *args: SimpleNamespace(access_token="test", account_id="test", source="test"))
    monkeypatch.setattr("evoflow.models.openai_codex_provider.time.sleep", lambda _: None)
    calls = []

    def stream(*args):
        calls.append(1)
        raise CodexOverloadedError("overloaded")

    monkeypatch.setattr(runtimeChatModel, "_stream_response", stream)
    with pytest.raises(RuntimeError, match="服务繁忙"):
        runtimeChatModel()._call_codex_api([HumanMessage(content="test")])
    assert len(calls) == 2


def test_overload_sse_event_is_classified(monkeypatch):
    monkeypatch.setattr(runtimeChatModel, "_load_codex_auth", lambda *args: SimpleNamespace(access_token="test", account_id="test", source="test"))

    class Response:
        is_error = False
        def __enter__(self): return self
        def __exit__(self, *args): return False
        def raise_for_status(self): pass
        def iter_lines(self):
            return iter(['data: {"type":"response.failed","response":{"error":{"message":"Our servers are currently overloaded. Please try again later."}}}'])

    class Client:
        def __init__(self, **kwargs): pass
        def __enter__(self): return self
        def __exit__(self, *args): return False
        def stream(self, *args, **kwargs): return Response()

    monkeypatch.setattr("evoflow.models.openai_codex_provider.httpx.Client", Client)
    with pytest.raises(CodexOverloadedError):
        runtimeChatModel()._stream_response({}, {})
