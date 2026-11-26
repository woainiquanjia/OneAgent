"""Durable idempotency and retry storage for channel/task deliveries."""

from __future__ import annotations

import threading
import time
from datetime import UTC, datetime, timedelta
from typing import Any

from evoflow.persistence.db import get_db, run_db_transaction
from evoflow.persistence.timestamps import now_iso_z

_prune_lock = threading.Lock()
_last_inbound_prune = 0.0


def enqueue_task_notification(
    *,
    notification_key: str,
    task_id: str,
    thread_id: str,
    session_key: str,
    notification_text: str,
) -> dict[str, Any]:
    key = str(notification_key or "").strip()
    tid = str(task_id or "").strip()
    thread = str(thread_id or "").strip()
    if not key or not tid or not thread:
        raise ValueError("notification_key, task_id and thread_id are required")
    now_iso = now_iso_z()

    def _do(db):
        accepted_cutoff = (datetime.now(UTC) - timedelta(days=30)).isoformat()
        db.execute(
            "DELETE FROM evoflow_task_notification_outbox WHERE status = 'accepted' AND created_at < ?",
            (accepted_cutoff,),
        )
        db.execute(
            """
            INSERT OR IGNORE INTO evoflow_task_notification_outbox
                (notification_key, task_id, thread_id, session_key, notification_text,
                 status, next_attempt_at, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, 'pending', 0, ?, ?)
            """,
            (key, tid, thread, str(session_key or ""), str(notification_text or ""), now_iso, now_iso),
        )
        row = db.execute(
            "SELECT * FROM evoflow_task_notification_outbox WHERE notification_key = ?",
            (key,),
        ).fetchone()
        return dict(row) if row else {}

    # Keep successful idempotency keys for 30 days, but do not clean the hot
    # path on every request; this bounded maintenance is cheap and indexed.
    return run_db_transaction(_do)


def claim_task_notification(notification_key: str, *, lease_seconds: int = 120) -> dict[str, Any] | None:
    key = str(notification_key or "").strip()
    if not key:
        return None
    now = time.time()
    now_iso = now_iso_z()

    def _do(db):
        cur = db.execute(
            """
            UPDATE evoflow_task_notification_outbox
            SET status = 'dispatching', attempts = attempts + 1,
                lease_until = ?, updated_at = ?
            WHERE notification_key = ?
              AND ((status IN ('pending', 'retry') AND next_attempt_at <= ?)
                   OR (status = 'dispatching' AND lease_until <= ?))
            """,
            (now + max(30, int(lease_seconds)), now_iso, key, now, now),
        )
        if cur.rowcount != 1:
            return None
        row = db.execute(
            "SELECT * FROM evoflow_task_notification_outbox WHERE notification_key = ?",
            (key,),
        ).fetchone()
        return dict(row) if row else None

    return run_db_transaction(_do)


def claim_due_task_notifications(*, limit: int = 20, lease_seconds: int = 120) -> list[dict[str, Any]]:
    now = time.time()
    now_iso = now_iso_z()
    cap = max(1, min(100, int(limit)))

    def _do(db):
        rows = db.execute(
            """
            SELECT notification_key FROM evoflow_task_notification_outbox
            WHERE (status IN ('pending', 'retry') AND next_attempt_at <= ?)
               OR (status = 'dispatching' AND lease_until <= ?)
            ORDER BY created_at ASC LIMIT ?
            """,
            (now, now, cap),
        ).fetchall()
        claimed: list[dict[str, Any]] = []
        for row in rows:
            key = str(row[0] or "")
            cur = db.execute(
                """
                UPDATE evoflow_task_notification_outbox
                SET status = 'dispatching', attempts = attempts + 1,
                    lease_until = ?, updated_at = ?
                WHERE notification_key = ?
                  AND ((status IN ('pending', 'retry') AND next_attempt_at <= ?)
                       OR (status = 'dispatching' AND lease_until <= ?))
                """,
                (now + max(30, int(lease_seconds)), now_iso, key, now, now),
            )
            if cur.rowcount == 1:
                item = db.execute(
                    "SELECT * FROM evoflow_task_notification_outbox WHERE notification_key = ?",
                    (key,),
                ).fetchone()
                if item:
                    claimed.append(dict(item))
        return claimed

    return run_db_transaction(_do)


def mark_task_notification_accepted(notification_key: str) -> None:
    key = str(notification_key or "").strip()
    run_db_transaction(
        lambda db: db.execute(
            """
            UPDATE evoflow_task_notification_outbox
            SET status = 'accepted', lease_until = 0, last_error = '', updated_at = ?
            WHERE notification_key = ?
            """,
            (now_iso_z(), key),
        )
    )


def retry_task_notification(notification_key: str, error: str = "") -> None:
    key = str(notification_key or "").strip()
    now = time.time()
    now_iso = now_iso_z()

    def _do(db):
        row = db.execute(
            "SELECT attempts FROM evoflow_task_notification_outbox WHERE notification_key = ?",
            (key,),
        ).fetchone()
        attempts = max(1, int(row[0] or 1)) if row else 1
        retry_at = now + min(300, 2 ** min(attempts, 8))
        db.execute(
            """
            UPDATE evoflow_task_notification_outbox
            SET status = 'pending', next_attempt_at = ?, lease_until = 0,
                last_error = ?, updated_at = ?
            WHERE notification_key = ?
            """,
            (retry_at, str(error or "")[:1000], now_iso, key),
        )

    run_db_transaction(_do)


def claim_inbound_channel_message(
    *,
    channel: str,
    account_id: str,
    external_message_id: str,
    lease_seconds: int = 900,
) -> bool:
    """Atomically claim an inbound ID; expired processing leases can be retried."""
    ch = str(channel or "").strip().lower()
    aid = str(account_id or "").strip()
    mid = str(external_message_id or "").strip()
    if not ch or not mid:
        return True
    now = time.time()
    now_iso = now_iso_z()

    global _last_inbound_prune
    if now - _last_inbound_prune > 6 * 60 * 60 and _prune_lock.acquire(blocking=False):
        try:
            if now - _last_inbound_prune > 6 * 60 * 60:
                cutoff = (datetime.now(UTC) - timedelta(days=30)).isoformat()
                run_db_transaction(
                    lambda db: db.execute(
                        "DELETE FROM evoflow_channel_inbound_dedup WHERE status = 'completed' AND updated_at < ?",
                        (cutoff,),
                    )
                )
                _last_inbound_prune = now
        finally:
            _prune_lock.release()

    def _do(db):
        db.execute(
            """
            INSERT OR IGNORE INTO evoflow_channel_inbound_dedup
                (channel, account_id, external_message_id, status, lease_until, created_at, updated_at)
            VALUES (?, ?, ?, 'processing', ?, ?, ?)
            """,
            (ch, aid, mid, now + max(60, int(lease_seconds)), now_iso, now_iso),
        )
        if db.execute("SELECT changes()").fetchone()[0] == 1:
            return True
        cur = db.execute(
            """
            UPDATE evoflow_channel_inbound_dedup
            SET status = 'processing', lease_until = ?, updated_at = ?
            WHERE channel = ? AND account_id = ? AND external_message_id = ?
              AND status != 'completed' AND lease_until <= ?
            """,
            (now + max(60, int(lease_seconds)), now_iso, ch, aid, mid, now),
        )
        return cur.rowcount == 1

    return bool(run_db_transaction(_do))


def finish_inbound_channel_message(*, channel: str, account_id: str, external_message_id: str) -> None:
    run_db_transaction(
        lambda db: db.execute(
            """
            UPDATE evoflow_channel_inbound_dedup
            SET status = 'completed', lease_until = 0, updated_at = ?
            WHERE channel = ? AND account_id = ? AND external_message_id = ?
            """,
            (now_iso_z(), str(channel or "").strip().lower(), str(account_id or "").strip(), str(external_message_id or "").strip()),
        )
    )


def release_inbound_channel_message(*, channel: str, account_id: str, external_message_id: str) -> None:
    run_db_transaction(
        lambda db: db.execute(
            """
            UPDATE evoflow_channel_inbound_dedup
            SET status = 'retry', lease_until = 0, updated_at = ?
            WHERE channel = ? AND account_id = ? AND external_message_id = ?
              AND status != 'completed'
            """,
            (now_iso_z(), str(channel or "").strip().lower(), str(account_id or "").strip(), str(external_message_id or "").strip()),
        )
    )
