import asyncio
from evoflow.models.factory import _instrument_vendor_call_timing

class Fake:
    def stream(self, messages, config=None, **kwargs):
        yield ("stream", messages, config)
    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        return ("sync", messages, stop, run_manager)
    async def astream(self, messages, config=None, **kwargs):
        yield ("astream", messages, config)
    async def _agenerate(self, messages, stop=None, run_manager=None, **kwargs):
        return ("async", messages, stop, run_manager)

def test_vendor_timing_preserves_methods_and_positional_arguments():
    model = Fake()
    _instrument_vendor_call_timing(model)
    assert model._generate("m", "stop", "manager") == ("sync", "m", "stop", "manager")
    assert list(model.stream("m", {"tags": ["test"]})) == [("stream", "m", {"tags": ["test"]})]
    async def check():
        assert await model._agenerate("m", "stop", "manager") == ("async", "m", "stop", "manager")
        assert [x async for x in model.astream("m", {"tags": []})] == [("astream", "m", {"tags": []})]
    asyncio.run(check())