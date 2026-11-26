import asyncio
import pytest
from evoflow.proactive.router import CreateEmployeeRequest, create_employee_endpoint
from evoflow.config.capability_packs import apply_capability_pack_to_create_payload

@pytest.mark.parametrize("pack,expected", [("coding", {"read", "write", "bash"}), ("writer", {"read", "write"}), ("research", {"web_search", "fetch_url"}), ("duty", {"tasks", "read"}), ("none", set())])
def test_employee_endpoint_preserves_selected_pack(monkeypatch, pack, expected):
    captured = {}
    def create(payload):
        captured.update(payload)
        bound = apply_capability_pack_to_create_payload(payload, forbid_inherit_all=True)
        assert expected <= set(bound["tools"])
        if pack == "none": assert bound["tools"] == []
        return {"agent_code": "qa-worker", "bindings_applied": {"tools": bound["tools"]}}
    monkeypatch.setattr("evoflow.proactive.router.require_org_admin", lambda req: None)
    monkeypatch.setattr("evoflow.admin.employees.create_employee", create)
    req = CreateEmployeeRequest(role_name="QA", capability_pack=pack, skills=["example"], mcp_servers=["local"])
    result = asyncio.run(create_employee_endpoint(None, req))
    assert result["ok"] is True
    assert "tools" not in captured  # omitted must not become inherit-all
    assert captured["skills"] == ["example"]
    assert captured["mcp_servers"] == ["local"]

def test_employee_explicit_inherit_all_still_requires_confirmation():
    req = CreateEmployeeRequest(role_name="QA", tools=None)
    with pytest.raises(ValueError):
        apply_capability_pack_to_create_payload(req.model_dump(exclude_unset=True), forbid_inherit_all=True)
    req = CreateEmployeeRequest(role_name="QA", tools=None, confirm_inherit_all=True)
    assert apply_capability_pack_to_create_payload(req.model_dump(exclude_unset=True), forbid_inherit_all=True)["tools"] is None
