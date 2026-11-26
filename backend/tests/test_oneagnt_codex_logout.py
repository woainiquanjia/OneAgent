import pytest
from evoflow.models import codex_oauth as auth

def test_logout_blocks_cli_fallback_without_touching_cli(tmp_path, monkeypatch):
    store = tmp_path / "local.json"
    monkeypatch.setattr(auth, "auth_store_path", lambda: store)
    monkeypatch.setattr(auth, "import_cli_tokens", lambda: pytest.fail("CLI fallback after explicit logout"))
    assert auth.clear_auth_store()
    assert auth.load_auth_store() == {"logged_out": True}
    with pytest.raises(auth.CodexAuthError):
        auth.resolve_runtime_tokens(refresh_if_expiring=False)
    assert auth.clear_auth_store()

def test_explicit_login_replaces_logout_marker(tmp_path, monkeypatch):
    monkeypatch.setattr(auth, "auth_store_path", lambda: tmp_path / "local.json")
    auth.clear_auth_store()
    auth.save_auth_store({"access_token": "test-access", "refresh_token": "test-refresh", "account_id": "test-account"})
    result = auth.resolve_runtime_tokens(refresh_if_expiring=False)
    assert result["logged_in"] is True
    assert result["source"] == "device-code"