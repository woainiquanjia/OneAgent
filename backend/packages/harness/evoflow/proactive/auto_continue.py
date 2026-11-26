"""Bounded continuation for explicitly authorized, unfinished employee tasks."""
from __future__ import annotations

from typing import Any

MAX_AUTO_CONTINUATIONS = 2


def can_auto_continue(task: dict[str, Any] | None, agent_code: str) -> bool:
    if not isinstance(task, dict):
        return False
    if str(task.get("assigned_to") or "").strip() != str(agent_code or "").strip():
        return False
    if str(task.get("status") or "").strip().lower() not in {"executing", "running", "in_progress"}:
        return False
    if not task.get("execution_authorized"):
        return False
    if task.get("handlers_pending_approval") or task.get("pending_approval"):
        return False
    try:
        progress = int(task.get("progress") or 0)
        attempts = int(task.get("auto_continuation_attempts") or 0)
    except (TypeError, ValueError):
        return False
    return 0 < progress < 100 and attempts < MAX_AUTO_CONTINUATIONS
