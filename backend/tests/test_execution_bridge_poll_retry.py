import asyncio
from types import SimpleNamespace

import httpx


def test_poll_recovers_from_temporary_read_error(monkeypatch):
    from evoflow.proactive.execution_bridge import ExecutionBridge

    calls = []
    async def get(**kwargs):
        calls.append(kwargs)
        if len(calls) == 1:
            raise httpx.ReadError('temporary')
        return {'status': 'completed', 'results': {'ok': True}}

    async def no_sleep(_):
        pass

    monkeypatch.setattr(asyncio, 'sleep', no_sleep)
    client = SimpleNamespace(runs=SimpleNamespace(get=get))
    result = asyncio.run(ExecutionBridge()._wait_for_run(client, 'thread', 'run', timeout=3))
    assert result == {'ok': True}
    assert len(calls) == 2
