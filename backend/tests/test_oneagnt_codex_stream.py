import asyncio
from langchain_core.messages import AIMessage, AIMessageChunk, HumanMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.callbacks import BaseCallbackHandler
from evoflow.models.openai_codex_provider import runtimeChatModel

class Tokens(BaseCallbackHandler):
    def __init__(self): self.tokens = []
    def on_llm_new_token(self, token, **kwargs): self.tokens.append(token)

def test_codex_async_stream_publishes_text_and_tools(monkeypatch):
    monkeypatch.setattr(runtimeChatModel, "model_post_init", lambda *a: None)
    message = AIMessage(content="OK", tool_calls=[{"name":"lookup", "args":{"q":"test"}, "id":"call1", "type":"tool_call"}], response_metadata={"model":"test"})
    monkeypatch.setattr(runtimeChatModel, "_generate", lambda *a, **kw: ChatResult(generations=[ChatGeneration(message=message)]))
    model = runtimeChatModel()
    handler = Tokens()
    async def run():
        chunks = [chunk async for chunk in model.astream([HumanMessage(content="test")], config={"callbacks":[handler]})]
        assert all(isinstance(c, AIMessageChunk) for c in chunks)
        assert "".join(c.content for c in chunks) == "OK"
        assert chunks[0].tool_calls == message.tool_calls
        assert chunks[0].response_metadata["model"] == "test"
    asyncio.run(run())
    assert "".join(handler.tokens) == "OK"
