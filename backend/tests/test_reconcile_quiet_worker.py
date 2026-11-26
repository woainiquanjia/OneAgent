import asyncio

import pytest


@pytest.mark.parametrize("worker_active,expected", [(True, "kept"), (None, "kept"), (False, "cancelled")])
def test_stale_snapshot_does_not_cancel_running_or_unknown_worker(monkeypatch, worker_active, expected):
    from app.gateway import run_status_reconcile as reconcile
    from evoflow.persistence import session_repositories, stream_mirror_repositories

    async def active(*args, **kwargs):
        return True

    async def probe(*args, **kwargs):
        return worker_active

    cancelled = []

    async def cancel(*args):
        cancelled.append(args)

    monkeypatch.setattr(stream_mirror_repositories, "get_mirror_meta", lambda *args: None)
    monkeypatch.setattr(session_repositories, "get_session_row_for_ui", lambda *args: {"run_status": "running"})
    monkeypatch.setattr(reconcile, "is_thread_run_active", active)
    monkeypatch.setattr(reconcile, "_langgraph_has_active_run", probe)
    monkeypatch.setattr(reconcile, "_run_has_active_client", lambda *args: False)
    monkeypatch.setattr(reconcile, "_thread_has_running_background_bash", lambda *args: False)
    monkeypatch.setattr(reconcile, "_live_snapshot_is_stale", lambda *args: True)
    monkeypatch.setattr(reconcile, "_cancel_stale_active_run", cancel)
    result = asyncio.run(reconcile.reconcile_session_run_row(None, session_key="s", thread_id="t", run_id="r"))
    assert result == expected
    assert bool(cancelled) == (worker_active is False)
