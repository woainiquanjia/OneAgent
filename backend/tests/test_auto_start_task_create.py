from types import SimpleNamespace
from starlette.requests import Request
import pytest
from app.gateway.routers import tasks as routes
from app.gateway.unattended_task_pipeline import _classify_unattended_task

@pytest.mark.asyncio
@pytest.mark.parametrize('extra, expected_mode, expected_status, candidate', [
    ({}, 'unattended', 'pending', True),
    ({'run_mode':'manual'}, 'manual', 'pending', False),
    ({'lifecycle':'inbox'}, 'manual', 'inbox', False),
    ({'run_mode':'bad'}, 'manual', 'pending', False),
])
async def test_create_task_defaults_to_queue_without_changing_manual_or_inbox(monkeypatch, extra, expected_mode, expected_status, candidate):
    storage = SimpleNamespace(save_project=lambda _project: True)
    def make_task(*args, **kwargs):
        task = {'id':'test-task', 'status':'pending'}
        return {'tasks':[task]}, task
    monkeypatch.setattr(routes, 'get_project_storage', lambda: storage)
    monkeypatch.setattr(routes, 'new_project_bundle_root_task', make_task)
    monkeypatch.setattr(routes, '_public_task_dict', lambda task: dict(task))
    request = Request({'type':'http','method':'POST','path':'/','headers':[]})
    task = await routes.create_task(request, routes.CreateTaskRequest(name='test', **extra))
    assert task['run_mode'] == expected_mode
    assert task['status'] == expected_status
    assert _classify_unattended_task(task)[0] is candidate
    if candidate:
        assert task['unattended_stage'] == 'queued'


def test_queue_default_interval_and_override(monkeypatch):
    from app.gateway.task_queue_runner import task_queue_tick_seconds
    monkeypatch.delenv('EVOFLOW_TASK_QUEUE_TICK_SECONDS', raising=False)
    assert task_queue_tick_seconds() == 10
    monkeypatch.setenv('EVOFLOW_TASK_QUEUE_TICK_SECONDS','25')
    assert task_queue_tick_seconds() == 25
