import httpx
import pytest
from langchain_core.messages import HumanMessage
from evoflow.models.openai_codex_provider import runtimeChatModel

@pytest.mark.parametrize("code,expected", [("usage_limit_reached", "额度不足"), ("rate_limit_exceeded", "限流")])
def test_429_does_not_retry(monkeypatch, code, expected):
    monkeypatch.setattr(runtimeChatModel, "model_post_init", lambda *a: None)
    model = runtimeChatModel(model="gpt-6.1-sol")
    object.__setattr__(model, "_access_token", "test")
    object.__setattr__(model, "_account_id", "test")
    calls = []
    def fake(*args):
        calls.append(1)
        response = httpx.Response(429, headers={"retry-after": "60"}, json={"error": {"code": code}}, request=httpx.Request("POST", "https://example.invalid"))
        response.raise_for_status()
    monkeypatch.setattr(runtimeChatModel, "_stream_response", fake)
    with pytest.raises(RuntimeError, match=expected) as exc:
        model._call_codex_api([HumanMessage(content="test")])
    assert "60" in str(exc.value)
    assert len(calls) == 1