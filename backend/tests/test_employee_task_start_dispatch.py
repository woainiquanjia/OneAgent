import asyncio

import pytest


def test_direct_employee_task_detection():
    from app.gateway.routers.tasks import _is_employee_work_item

    assert _is_employee_work_item({"source": "role", "assigned_to": "developer"})
    assert _is_employee_work_item({"source": "chat", "assigned_to": "developer"})
    assert not _is_employee_work_item({"source": "role", "assigned_to": "developer", "subtasks": [{"id": "s"}]})
    assert not _is_employee_work_item({"source": "role", "assigned_to": "developer", "source_app_id": "app"})
    assert not _is_employee_work_item({"source": "manual", "assigned_to": "developer"})


def test_start_wakes_existing_task(monkeypatch):
    from app.gateway.routers import tasks
    from app.gateway.routers.tasks import _start_employee_work_item
    from evoflow.admin import employees
    from evoflow.collab import task_runtime_health

    calls = []
    monkeypatch.setattr(tasks, "get_project_storage", lambda: object())
    monkeypatch.setattr(tasks, "authorize_main_task_execution", lambda *args: (True, "ok"))
    monkeypatch.setattr(task_runtime_health, "resolve_task_runtime_health", lambda task: "interrupted")
    monkeypatch.setattr(employees, "wake", lambda target, **kwargs: calls.append((target, kwargs)) or {"ok": True})
    task = {"assigned_to": "developer", "name": "修复问题", "description": "修复页面"}
    result = asyncio.run(_start_employee_work_item("task-1", task))
    assert result["success"]
    assert calls[0][0] == "developer"
    assert calls[0][1]["task_id"] == "task-1"


def test_live_task_is_not_dispatched_again(monkeypatch):
    from app.gateway.routers.tasks import _start_employee_work_item
    from evoflow.admin import employees
    from evoflow.collab import task_runtime_health

    monkeypatch.setattr(task_runtime_health, "resolve_task_runtime_health", lambda task: "live")
    monkeypatch.setattr(employees, "wake", lambda *args, **kwargs: pytest.fail("duplicate dispatch"))
    assert asyncio.run(_start_employee_work_item("task-1", {"assigned_to": "developer"}))["already_running"]


def test_failed_dispatch_does_not_report_success(monkeypatch):
    from fastapi import HTTPException
    from app.gateway.routers import tasks
    from app.gateway.routers.tasks import _start_employee_work_item
    from evoflow.admin import employees
    from evoflow.collab import task_runtime_health

    monkeypatch.setattr(task_runtime_health, "resolve_task_runtime_health", lambda task: "interrupted")
    monkeypatch.setattr(tasks, "get_project_storage", lambda: object())
    monkeypatch.setattr(tasks, "authorize_main_task_execution", lambda *args: (True, "ok"))
    monkeypatch.setattr(employees, "wake", lambda *args, **kwargs: {"ok": False, "error": "员工不可用"})
    with pytest.raises(HTTPException):
        asyncio.run(_start_employee_work_item("task-1", {"assigned_to": "developer"}))
