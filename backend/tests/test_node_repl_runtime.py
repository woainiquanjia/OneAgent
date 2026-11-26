"""Runtime resolution coverage for the official node_repl kernel."""

from __future__ import annotations

from pathlib import Path
from unittest.mock import patch

from evoflow.plugins import node_repl


def test_resolve_node_command_uses_packaged_kws_runtime_when_path_has_no_node(monkeypatch, tmp_path):
    runtime = tmp_path / "kws-sidecar" / "runtime" / "node.exe"
    runtime.parent.mkdir(parents=True)
    runtime.write_bytes(b"")
    monkeypatch.delenv("EVOFLOW_NODE_COMMAND", raising=False)
    with patch("shutil.which", return_value=None), patch.object(
        node_repl.Path, "cwd", classmethod(lambda cls: tmp_path)
    ), patch.object(node_repl.sys, "executable", str(tmp_path / "python.exe")):
        assert node_repl._resolve_node_command() == str(runtime)


def test_resolve_node_command_honors_explicit_override(monkeypatch):
    monkeypatch.setenv("EVOFLOW_NODE_COMMAND", r"C:\\tools\\node.exe")

    assert node_repl._resolve_node_command() == r"C:\\tools\\node.exe"
