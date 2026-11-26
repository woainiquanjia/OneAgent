from types import SimpleNamespace
from pathlib import Path
from unittest.mock import patch

from evoflow.admin.tasks import _ensure_employee_handoff_record


def test_handoff_preserves_existing_outputs_and_actual_summary(tmp_path):
    task = {"id": "task/1", "name": "检查", "assigned_to": "qa", "outputs": [{"type": "url", "key": "evidence", "value": "https://example.com"}]}
    with patch("evoflow.config.paths.get_paths", return_value=SimpleNamespace(base_dir=tmp_path)):
        updates = _ensure_employee_handoff_record(task, {"summary": "首页已检查，其他页面尚未检查。"}, target_status="completed")
    assert updates["handoff_record_status"] == "saved"
    assert len(updates["outputs"]) == 2
    text = Path(updates["outputs"][1]["value"]).read_text(encoding="utf-8")
    assert "首页已检查，其他页面尚未检查" in text
    assert "不代表已完成其他未记录的检查" in text


def test_missing_and_existing_outputs_and_nonterminal():
    task = {"id": "task2", "assigned_to": "qa"}
    assert _ensure_employee_handoff_record(task, {}, target_status="completed")["handoff_record_status"] == "missing"
    task["outputs"] = [{"type": "url", "key": "report", "value": "https://example.com"}]
    assert _ensure_employee_handoff_record(task, {}, target_status="completed")["handoff_record_status"] == "existing"
    assert _ensure_employee_handoff_record(task, {}, target_status="executing") == {}


def test_failed_write_does_not_interrupt_completion():
    task = {"id": "task3", "assigned_to": "qa"}
    with patch("evoflow.config.paths.get_paths", side_effect=OSError("disk unavailable")):
        updates = _ensure_employee_handoff_record(task, {"summary": "已检查首页"}, target_status="completed")
    assert updates["handoff_record_status"] == "save_failed"
    assert updates["summary"] == "已检查首页"
