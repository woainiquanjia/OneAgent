from types import SimpleNamespace


def test_browser_skill_keeps_kernel_after_profile_filter():
    from evoflow.agents.lead_agent.agent import _mount_required_plugin_kernels

    kernel = SimpleNamespace(name="mcp__node_repl__js")
    visible, catalog = _mount_required_plugin_kernels([], [], [kernel], {"control-browser"})
    assert visible == [kernel]
    assert catalog == [kernel]
    visible, catalog = _mount_required_plugin_kernels(visible, catalog, [kernel], {"control-browser"})
    assert len(visible) == len(catalog) == 1


def test_unselected_browser_skill_does_not_add_kernel():
    from evoflow.agents.lead_agent.agent import _mount_required_plugin_kernels

    kernel = SimpleNamespace(name="mcp__node_repl__js")
    assert _mount_required_plugin_kernels([], [], [kernel], {"other"}) == ([], [])
