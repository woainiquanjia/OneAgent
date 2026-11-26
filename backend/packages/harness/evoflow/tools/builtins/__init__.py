"""Lazy exports for the built-in tool catalog.

Importing this namespace should stay cheap: the gateway imports several tool
modules only to construct a catalog, while most modules pull optional clients,
parsers, or embedding dependencies. Resolve each public tool at first access and
memoize it so callers keep the existing import surface without paying that cost
at application startup.
"""

from __future__ import annotations

from importlib import import_module
from typing import Any

# Public name -> (implementation module, exported object). Keep the historical
# names stable so existing registration code and plugins remain compatible.
_EXPORTS: dict[str, tuple[str, str]] = {
    "plan_tool": (".plan_tool", "plan_tool"),
    "ask_clarification_tool": (".clarification_tool", "ask_clarification_tool"),
    "view_image_tool": (".view_image_tool", "view_image_tool"),
    "task_tool": (".task_tool", "task_tool"),
    "tasks_tool": (".tasks_tool", "tasks_tool"),
    "supervisor_tool": (".supervisor_tool", "supervisor_tool"),
    "done_tool": (".subtask_outcome_report_tool", "done_tool"),
    "progress_tool": (".subtask_progress_tool", "progress_tool"),
    "checklist_tool": (".subtask_work_checklist_tool", "checklist_tool"),
    "peer_send_tool": (".collab_peer_tools", "peer_send_tool"),
    "peer_read_tool": (".collab_peer_tools", "peer_read_tool"),
    "peer_reply_tool": (".collab_peer_tools", "peer_reply_tool"),
    "todo_tool": (".todo_tool", "todo_tool"),
    "propose_goal_tool": (".propose_goal_tool", "propose_goal_tool"),
    "goal_report_tool": (".goal_report_tool", "goal_report_tool"),
    "knowledge_tool": (".knowledge_tool", "knowledge_tool"),
    "search_knowledge_base_tool": (".kb_search_tool", "search_knowledge_base_tool"),
    "platform_tool": (".platform_tool", "platform_tool"),
    "automation_tool": (".automation_tool", "automation_tool"),
    "create_agent_tool": (".create_agent_tool", "create_agent_tool"),
    "update_agent_tool": (".update_agent_tool", "update_agent_tool"),
    "list_assignable_tools_tool": (".catalog_tools", "list_assignable_tools_tool"),
    "list_skills_catalog_tool": (".catalog_tools", "list_skills_catalog_tool"),
    "list_agents_tool": (".list_agents_tool", "list_agents_tool"),
    "skill_manager_tool": (".skill_manager_tool", "skill_manager_tool"),
    "panel_set_tool": (".stage_tool", "panel_set_tool"),
    "stage_set_tool": (".stage_tool", "stage_set_tool"),
    "process_tool": (".process_tool", "process_tool"),
    "read_lints_tool": (".read_lints_tool", "read_lints_tool"),
    "person_memory_edit_tool": (".person_memory_edit_tool", "person_memory_edit_tool"),
    "memory_remember_tool": (".memory_remember_tool", "memory_remember_tool"),
    # Internal compatibility export, historically available but not in __all__.
    "session_workspace_tool": (".session_workspace_tool", "session_workspace_tool"),
}

__all__ = [
    "plan_tool",
    "ask_clarification_tool",
    "view_image_tool",
    "task_tool",
    "tasks_tool",
    "supervisor_tool",
    "done_tool",
    "progress_tool",
    "checklist_tool",
    "peer_send_tool",
    "peer_read_tool",
    "peer_reply_tool",
    "todo_tool",
    "propose_goal_tool",
    "goal_report_tool",
    "knowledge_tool",
    "search_knowledge_base_tool",
    "platform_tool",
    "automation_tool",
    "create_agent_tool",
    "update_agent_tool",
    "list_assignable_tools_tool",
    "list_skills_catalog_tool",
    "list_agents_tool",
    "skill_manager_tool",
    "panel_set_tool",
    "stage_set_tool",
    "process_tool",
    "read_lints_tool",
    "person_memory_edit_tool",
    "memory_remember_tool",
]


def __getattr__(name: str) -> Any:
    """Load a tool implementation only when a caller asks for that export."""
    target = _EXPORTS.get(name)
    if target is None:
        raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
    module_name, attribute = target
    value = getattr(import_module(module_name, __name__), attribute)
    globals()[name] = value
    return value


def __dir__() -> list[str]:
    return sorted(set(globals()) | set(_EXPORTS))
