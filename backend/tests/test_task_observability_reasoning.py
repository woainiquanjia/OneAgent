import json
import sqlite3


def test_task_metrics_show_wire_effort_not_runtime_metadata(monkeypatch):
    from evoflow.observability import queries

    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE evoflow_obs_model_invocations (thread_id TEXT, model TEXT, provider TEXT, requested_at TEXT, latency_ms REAL, usage_json TEXT, request_json TEXT, reasoning_effort TEXT)")
    db.execute("CREATE TABLE evoflow_obs_tool_invocations (thread_id TEXT, tool_name TEXT, status TEXT, duration_ms REAL, ended_at TEXT)")
    db.execute("CREATE TABLE evoflow_obs_runs (thread_id TEXT, started_at TEXT)")
    db.execute(
        "INSERT INTO evoflow_obs_model_invocations VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        ("thread", "sol", "openai-codex", "2026-11-23T13:00:00", 1, "{}", json.dumps({"reasoning": {"effort": "low"}}), "minimal"),
    )

    class Store:
        def _connection(self):
            return db

    monkeypatch.setattr(queries, "_store", lambda: Store())
    result = queries.fetch_observability_breakdown_by_thread(["thread"])["thread"]
    assert result["last_request_model"] == "sol"
    assert result["last_request_reasoning_effort"] == "low"
