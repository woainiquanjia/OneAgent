import pytest

from evoflow.proactive.auto_continue import can_auto_continue


@pytest.mark.parametrize('changes, expected', [
    ({}, True),
    ({'status': 'paused'}, False),
    ({'status': 'waiting_user'}, False),
    ({'status': 'completed'}, False),
    ({'execution_authorized': False}, False),
    ({'pending_approval': True}, False),
    ({'handlers_pending_approval': True}, False),
    ({'progress': 0}, False),
    ({'progress': 100}, False),
    ({'auto_continuation_attempts': 2}, False),
    ({'assigned_to': 'other'}, False),
])
def test_auto_continue_is_bounded_and_respects_stop(changes, expected):
    task = {'assigned_to': 'qa', 'status': 'executing', 'execution_authorized': True, 'progress': 30}
    task.update(changes)
    assert can_auto_continue(task, 'qa') is expected
