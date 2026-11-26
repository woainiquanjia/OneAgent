from langchain_core.messages import HumanMessage
from evoflow.models.openai_codex_provider import runtimeChatModel

def test_codex_disabled_thinking_uses_supported_low(monkeypatch):
    monkeypatch.setattr(runtimeChatModel, "model_post_init", lambda *args: None)
    model = runtimeChatModel(model="gpt-6.1-sol", reasoning_effort="none")
    object.__setattr__(model, '_access_token', 'test-token')
    object.__setattr__(model, '_account_id', 'test-account')
    captured = {}
    def fake(self, headers, payload):
        captured.update(payload)
        return {"output": []}
    monkeypatch.setattr(runtimeChatModel, "_stream_response", fake)
    model._call_codex_api([HumanMessage(content="test")])
    assert captured["reasoning"]["effort"] == "low"
    assert "This application is OneAgnt" in captured["instructions"]
    assert "gpt-6.1-sol" in captured["instructions"]
