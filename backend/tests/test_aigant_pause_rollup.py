import pytest
from evoflow.collab import task_progress

@pytest.mark.parametrize("status", ["paused", "pausing"])
@pytest.mark.parametrize("child_status", ["executing", "completed", "failed"])
@pytest.mark.parametrize("persist", [True, False])
def test_late_child_rollup_preserves_explicit_pause(monkeypatch, status, child_status, persist):
    task = {"id": "paused-task", "status": status, "progress": 35,
            "source_app_id": "workflow", "subtasks": [{"status": child_status, "progress": 100}]}
    monkeypatch.setattr(task_progress, "find_main_task", lambda *a, **kw: ({}, task))
    result = task_progress._sync_main_task_from_subtasks_locked(object(), "paused-task", persist=persist)
    assert result == {"ok": True, "changed": False, "status": status, "progress": 35}
    assert task["status"] == status
    assert task["progress"] == 35