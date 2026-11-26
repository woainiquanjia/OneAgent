"""Re-invoke the lead agent after a background Bash exits (ZCode task-notification turn)."""

from __future__ import annotations

import asyncio
import json
import logging
import threading
import time
from collections import OrderedDict

logger = logging.getLogger(__name__)

_DEDUP: OrderedDict[str, float] = OrderedDict()
_PENDING: set[str] = set()
_DEDUP_LOCK = threading.Lock()
_DEDUP_TTL_S = 24 * 60 * 60
_DEDUP_MAX = 2048


def schedule_bash_task_notification_turn(
    *,
    thread_id: str,
    session_key: str,
    notification_text: str,
    task_id: str,
) -> bool:
    """Fire-and-forget: enqueue a new LangGraph turn with the <task-notification> body."""
    tid = str(thread_id or "").strip()
    text = str(notification_text or "").strip()
    mid = f"bash-task-notification:{task_id}"
    if not tid or not text:
        return False
    sk = str(session_key or "").strip()
    with _DEDUP_LOCK:
        now = time.monotonic()
        cutoff = now - _DEDUP_TTL_S
        while _DEDUP:
            oldest, seen_at = next(iter(_DEDUP.items()))
            if seen_at >= cutoff:
                break
            _DEDUP.pop(oldest, None)
        if mid in _DEDUP or mid in _PENDING:
            return True
        _PENDING.add(mid)

    durable = False
    try:
        from evoflow.persistence.delivery_repositories import (
            claim_task_notification,
            enqueue_task_notification,
        )

        row = enqueue_task_notification(
            notification_key=mid,
            task_id=str(task_id),
            thread_id=tid,
            session_key=sk,
            notification_text=text,
        )
        durable = True
        if str(row.get("status") or "") == "accepted":
            _remember_accepted(mid)
            return True
        claimed = claim_task_notification(mid)
        if claimed is None:
            # Another process is dispatching it, or a retry delay is active.
            with _DEDUP_LOCK:
                _PENDING.discard(mid)
            return True
        from evoflow.subagents.detached_poll_scheduler import schedule_detached_poll

        schedule_detached_poll(
            lambda: _dispatch_claimed_notification(claimed),
            name=f"bash-task-notification-{task_id}",
        )
        return True
    except Exception:
        with _DEDUP_LOCK:
            _PENDING.discard(mid)
        if durable:
            try:
                from evoflow.persistence.delivery_repositories import retry_task_notification

                retry_task_notification(mid, "local scheduler failed to accept notification")
            except Exception:
                logger.warning("could not release failed task notification claim id=%s", mid, exc_info=True)
            # The outbox recovery loop will retry; report success because the
            # durable record, rather than this request's process, owns delivery.
            return True
        logger.warning("durable task notification unavailable; using process-local dispatch task=%s", task_id, exc_info=True)
        try:
            from evoflow.subagents.detached_poll_scheduler import schedule_detached_poll

            schedule_detached_poll(
                lambda: _dispatch_notification_once(tid, sk, text, mid),
                name=f"bash-task-notification-{task_id}",
            )
            return True
        except Exception:
            logger.warning("schedule bash task-notification turn failed task=%s", task_id, exc_info=True)
            return False


def _remember_accepted(message_id: str) -> None:
    with _DEDUP_LOCK:
        _PENDING.discard(message_id)
        _DEDUP[message_id] = time.monotonic()
        _DEDUP.move_to_end(message_id)
        while len(_DEDUP) > _DEDUP_MAX:
            _DEDUP.popitem(last=False)


def _forget_pending(message_id: str) -> None:
    with _DEDUP_LOCK:
        _PENDING.discard(message_id)


async def _dispatch_claimed_notification(record: dict[str, Any]) -> None:
    mid = str(record.get("notification_key") or "").strip()
    accepted = False
    error = ""
    try:
        accepted = await _run_notification_turn(
            str(record.get("thread_id") or ""),
            str(record.get("session_key") or ""),
            str(record.get("notification_text") or ""),
            mid,
        )
        if not accepted:
            error = "gateway did not accept notification turn"
    except Exception as exc:
        error = str(exc)
        logger.warning("task notification dispatch failed id=%s", mid, exc_info=True)

    try:
        from evoflow.persistence.delivery_repositories import (
            mark_task_notification_accepted,
            retry_task_notification,
        )

        if accepted:
            await asyncio.to_thread(mark_task_notification_accepted, mid)
            _remember_accepted(mid)
        else:
            await asyncio.to_thread(retry_task_notification, mid, error)
            _forget_pending(mid)
    except Exception:
        logger.warning("task notification outbox update failed id=%s", mid, exc_info=True)
        _forget_pending(mid)


async def recover_pending_task_notifications(stop: "asyncio.Event") -> None:
    """Reclaim outbox entries left pending by a process exit or expired lease."""
    while not stop.is_set():
        try:
            from evoflow.persistence.delivery_repositories import claim_due_task_notifications
            from evoflow.subagents.detached_poll_scheduler import schedule_detached_poll

            rows = await asyncio.to_thread(claim_due_task_notifications, limit=20)
            for record in rows:
                key = str(record.get("notification_key") or "")
                try:
                    schedule_detached_poll(
                        lambda item=record: _dispatch_claimed_notification(item),
                        name=f"bash-task-notification-recover-{key[-16:]}",
                    )
                except Exception as exc:
                    from evoflow.persistence.delivery_repositories import retry_task_notification

                    await asyncio.to_thread(retry_task_notification, key, str(exc))
        except Exception:
            logger.warning("task notification outbox recovery pass failed", exc_info=True)
        try:
            await asyncio.wait_for(stop.wait(), timeout=3.0)
        except asyncio.TimeoutError:
            pass


async def _dispatch_notification_once(
    thread_id: str,
    session_key: str,
    notification_text: str,
    message_id: str,
) -> None:
    """Keep a notification retryable until LangGraph accepts the turn."""
    accepted = False
    try:
        accepted = await _run_notification_turn(
            thread_id, session_key, notification_text, message_id
        )
    except Exception:
        logger.warning("task notification dispatch failed id=%s", message_id, exc_info=True)
    finally:
        if accepted:
            _remember_accepted(message_id)
        else:
            _forget_pending(message_id)


async def _run_notification_turn(
    thread_id: str,
    session_key: str,
    notification_text: str,
    message_id: str,
) -> bool:
    from evoflow.langgraph_run_config import (
        default_langgraph_thread_metadata,
        ensure_langgraph_thread_exists,
        resolve_langgraph_base_url,
    )
    from evoflow.runtime.long_run_limits import LONG_RUN_RECURSION_LIMIT

    try:
        from langgraph_sdk import get_client
    except Exception:
        logger.warning("langgraph_sdk unavailable for task-notification")
        return False

    client = get_client(url=resolve_langgraph_base_url())
    meta = default_langgraph_thread_metadata(
        source="bash_task_notification",
        session_key=session_key,
    )
    try:
        await ensure_langgraph_thread_exists(client, thread_id, metadata=meta)
    except Exception:
        logger.debug("ensure thread for task-notification failed tid=%s", thread_id, exc_info=True)

    run_config = {
        "recursion_limit": LONG_RUN_RECURSION_LIMIT,
        "configurable": {
            "session_key": session_key,
            "thread_id": thread_id,
            "triggered_by": "task-notification",
            "source": "bash_task_notification",
        },
    }
    run_body = json.dumps(
        {
            "assistant_id": "lead_agent",
            "input": {"messages": [{"role": "human", "content": notification_text, "id": message_id, "name": "bash_task_notification"}]},
            "config": run_config,
            "context": {
                "session_key": session_key,
                "thread_id": thread_id,
                "triggered_by": "task-notification",
            },
            "stream_mode": ["messages-tuple", "values", "custom"],
            "multitask_strategy": "enqueue",
        },
        ensure_ascii=False,
    ).encode("utf-8")

    try:
        from evoflow.runtime.ports import get_stream_background_worker_cls

        WorkerCls = get_stream_background_worker_cls()
        if WorkerCls is None:
            raise RuntimeError("StreamBackgroundWorker adapter not registered")
        worker, is_new = await WorkerCls.get_or_create_with_langgraph(
            thread_id=thread_id,
            langgraph_path=f"threads/{thread_id}/runs/stream",
            request_method="POST",
            request_body=run_body,
            request_headers={"content-type": "application/json"},
        )
        if is_new:
            await worker.start()
            logger.info(
                "bash task-notification turn started thread=%s message_id=%s",
                thread_id,
                message_id,
            )
            return True
        else:
            # Worker already streaming this thread: enqueue a follow-up run.
            # Do not put this on the user steer queue — that surfaces as 纠偏 / 用户气泡.
            try:
                await client.runs.create(
                    thread_id,
                    "lead_agent",
                    input={"messages": [{"role": "human", "content": notification_text, "id": message_id, "name": "bash_task_notification"}]},
                    config=run_config,
                    multitask_strategy="enqueue",
                )
                logger.info(
                    "bash task-notification enqueued on busy thread=%s",
                    thread_id,
                )
                return True
            except Exception:
                logger.warning(
                    "bash task-notification enqueue on busy thread failed tid=%s",
                    thread_id,
                    exc_info=True,
                )
                raise
    except Exception:
        # Gateway process may not expose StreamBackgroundWorker (harness-only). Fall back to SDK stream.
        try:
            async for _ in client.runs.stream(
                thread_id,
                "lead_agent",
                input={"messages": [{"role": "human", "content": notification_text, "id": message_id, "name": "bash_task_notification"}]},
                config=run_config,
                stream_mode=["messages-tuple", "values"],
                multitask_strategy="enqueue",
            ):
                pass
            logger.info("bash task-notification SDK stream finished thread=%s", thread_id)
            return True
        except Exception:
            logger.warning(
                "bash task-notification turn failed thread=%s",
                thread_id,
                exc_info=True,
            )
            return False
