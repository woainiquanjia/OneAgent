import asyncio
from types import SimpleNamespace

from evoflow.agents.middlewares import model_fallback_middleware as module


def test_explicit_model_does_not_switch_on_provider_error(monkeypatch):
    monkeypatch.setattr(module, 'classify', lambda exc: SimpleNamespace(should_rotate_credential=False, should_fallback_provider=True))
    monkeypatch.setattr(module, '_extract_model_instance', lambda exc: SimpleNamespace(_evoflow_fallback_models=['old-model']))
    monkeypatch.setattr(module, '_resolve_model_name', lambda runtime: 'new-model')
    monkeypatch.setattr(module, '_filter_available_fallback_candidates', lambda *args: (_ for _ in ()).throw(AssertionError('fallback attempted')))
    middleware = module.ModelFallbackMiddleware()
    request = SimpleNamespace(runtime=object())
    assert middleware._try_credential_rotation_or_fallback(request, None, RuntimeError('failure')) is None
    assert asyncio.run(middleware._try_credential_rotation_or_fallback_async(request, None, RuntimeError('failure'))) is None
