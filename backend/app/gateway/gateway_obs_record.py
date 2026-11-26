"""Shared Gateway HTTP observability recording (REST middleware + LangGraph ASGI wrapper)."""

from __future__ import annotations

import asyncio
import logging
import os
import time
from collections import defaultdict
from typing import Any

from evoflow.observability.gateway_paths import normalize_gateway_obs_path

logger = logging.getLogger(__name__)

# In-memory spike detection: (method, normalized_path) -> (window_start, count)
_SPIKE_WINDOW_S = 60.0
_SPIKE_WARN_THRESHOLD = 30
_spike_buckets: dict[tuple[str, str], tuple[float, int]] = defaultdict(lambda: (0.0, 0))
_spike_warned: dict[tuple[str, str], float] = {}
try:
    _OBS_QUEUE_MAX = max(128, min(16_384, int(os.getenv("EVOFLOW_GATEWAY_OBS_QUEUE_MAX", "2048") or "2048")))
except (TypeError, ValueError):
    _OBS_QUEUE_MAX = 2048
_obs_queue: asyncio.Queue[dict[str, Any]] | None = None
_obs_queue_loop: asyncio.AbstractEventLoop | None = None
_obs_writer_task: asyncio.Task[None] | None = None
_obs_queue_dropped = 0
_obs_last_drop_warning = 0.0
_spike_last_prune = 0.0


def _occurred_at() -> str:
    try:
        from evoflow.timeutil import beijing_now_iso

        return beijing_now_iso()
    except Exception:
        return ""


def _maybe_log_request_spike(*, method: str, path: str) -> None:
    global _spike_last_prune
    key = (str(method or "").upper(), normalize_gateway_obs_path(path))
    now = time.monotonic()
    if now - _spike_last_prune >= 300 and len(_spike_buckets) > 2048:
        cutoff = now - _SPIKE_WINDOW_S * 2
        for bucket_key, (started, _) in list(_spike_buckets.items()):
            if started < cutoff:
                _spike_buckets.pop(bucket_key, None)
                _spike_warned.pop(bucket_key, None)
        _spike_last_prune = now
    window_start, count = _spike_buckets[key]
    if now - window_start >= _SPIKE_WINDOW_S:
        window_start, count = now, 0
    count += 1
    _spike_buckets[key] = (window_start, count)
    if count < _SPIKE_WARN_THRESHOLD:
        return
    last_warn = _spike_warned.get(key, 0.0)
    if now - last_warn < _SPIKE_WINDOW_S:
        return
    _spike_warned[key] = now
    logger.warning(
        "gateway request spike: %s %s — %d hits in %.0fs (check client retries or stale-thread rebuild)",
        key[0],
        key[1],
        count,
        _SPIKE_WINDOW_S,
    )


async def _gateway_obs_writer(queue: asyncio.Queue[dict[str, Any]]) -> None:
    """Serialize best-effort writes and cap pressure on the observability DB."""
    while True:
        payload = await queue.get()
        try:
            from evoflow.observability.recorder import get_observability_recorder

            await asyncio.to_thread(get_observability_recorder().record_gateway_request, **payload)
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.debug("gateway observability record task failed", exc_info=True)
        finally:
            queue.task_done()


def _ensure_gateway_obs_writer(loop: asyncio.AbstractEventLoop) -> asyncio.Queue[dict[str, Any]]:
    global _obs_queue, _obs_queue_loop, _obs_writer_task
    if _obs_queue is None or _obs_queue_loop is not loop:
        _obs_queue = asyncio.Queue(maxsize=_OBS_QUEUE_MAX)
        _obs_queue_loop = loop
        _obs_writer_task = None
    if _obs_writer_task is None or _obs_writer_task.done():
        _obs_writer_task = loop.create_task(_gateway_obs_writer(_obs_queue), name="gateway-observability-writer")
    return _obs_queue


def schedule_gateway_observability_record(payload: dict[str, Any]) -> None:
    """Queue a bounded, single-writer best-effort DB record; never blocks a request."""
    global _obs_queue_dropped, _obs_last_drop_warning
    method = str(payload.get("method") or "")
    path = str(payload.get("path") or "")
    _maybe_log_request_spike(method=method, path=path)

    try:
        loop = asyncio.get_running_loop()
        queue = _ensure_gateway_obs_writer(loop)
        queue.put_nowait(dict(payload))
    except asyncio.QueueFull:
        # Recent diagnostic data is more valuable than old backlog. Evict just
        # one oldest row, keep the queue bounded, and record the loss rate.
        try:
            queue.get_nowait()
            queue.task_done()
            _obs_queue_dropped += 1
        except (asyncio.QueueEmpty, UnboundLocalError):
            pass
        try:
            queue.put_nowait(dict(payload))
        except asyncio.QueueFull:
            _obs_queue_dropped += 1
    except RuntimeError:
        logger.debug("gateway observability record task could not be scheduled", exc_info=True)
        return

    now = time.monotonic()
    if _obs_queue_dropped and now - _obs_last_drop_warning >= 60:
        logger.warning("gateway observability queue shed %d stale records", _obs_queue_dropped)
        _obs_queue_dropped = 0
        _obs_last_drop_warning = now


def build_gateway_obs_payload(
    *,
    method: str,
    path: str,
    status_code: int,
    duration_ms: float,
    query_string: str | None = None,
    metadata: dict[str, Any] | None = None,
) -> dict[str, Any]:
    meta = dict(metadata or {})
    meta.setdefault("source", "gateway")
    return {
        "occurred_at": _occurred_at(),
        "method": method,
        "path": normalize_gateway_obs_path(path),
        "query_string": query_string or None,
        "client_ip": None,
        "user_agent": None,
        "request_content_type": None,
        "response_content_type": None,
        "status_code": int(status_code),
        "duration_ms": round(float(duration_ms), 2),
        "request_headers": None,
        "response_headers": None,
        "request_body_sample": None,
        "response_body_sample": None,
        "request_body_truncated": False,
        "response_body_truncated": False,
        "error_type": None,
        "metadata": meta,
    }
