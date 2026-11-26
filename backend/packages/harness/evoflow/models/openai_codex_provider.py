"""Custom upstream agent runtime provider using ChatGPT runtime Responses API.

Uses runtime CLI OAuth tokens with chatgpt.com/backend-api/codex/responses endpoint.
This is the same endpoint that the runtime CLI uses internally.

Supports:
- Auto-load credentials from ~/.codex/auth.json
- Responses API format (not Chat Completions)
- Tool calling
- Streaming (required by the endpoint)
- Retry with exponential backoff
"""

import hashlib
import json
import logging
import time
from typing import Any

import httpx
from langchain_core.callbacks import CallbackManagerForLLMRun
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, AIMessageChunk, BaseMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatGenerationChunk, ChatResult

from evoflow.models.credential_loader import load_codex_cli_credential, runtimeCliCredential
from evoflow.models.request_payload_logger import _thread_id_for_log, log_model_request_payload

logger = logging.getLogger(__name__)

CODEX_BASE_URL = "https://chatgpt.com/backend-api/codex"
MAX_RETRIES = 3


class IncompleteCodexStreamError(RuntimeError):
    """The response stream ended before a completed response was received."""


class CodexOverloadedError(RuntimeError):
    """The provider explicitly reported temporary overload."""


class runtimeChatModel(BaseChatModel):
    """LangChain chat model using ChatGPT runtime Responses API.

    Config example:
        - name: gpt-5.4
          use: evoflow.models.openai_codex_provider:runtimeChatModel
          model: gpt-5.4
          reasoning_effort: medium
    """

    model: str = "gpt-5.4"
    reasoning_effort: str = "medium"
    retry_max_attempts: int = MAX_RETRIES
    _access_token: str = ""
    _account_id: str = ""

    model_config = {"arbitrary_types_allowed": True}

    @property
    def _llm_type(self) -> str:
        return "codex-responses"

    def _validate_retry_config(self) -> None:
        if self.retry_max_attempts < 1:
            raise ValueError("retry_max_attempts must be >= 1")

    def model_post_init(self, __context: Any) -> None:
        """Auto-load Codex subscription / CLI credentials (with refresh)."""
        self._validate_retry_config()

        cred = self._load_codex_auth()
        if cred:
            self._access_token = cred.access_token
            self._account_id = cred.account_id
            hint = (self._account_id[:8] + "...") if self._account_id else cred.source or "unknown"
            logger.info("Using Codex credential (account: %s, source: %s)", hint, cred.source)
        else:
            raise ValueError(
                "Codex subscription credential not found. "
                "Sign in via Settings → 模型 → OpenAI → ChatGPT/Codex 账号登录, "
                "or provide ~/.codex/auth.json / CODEX_AUTH_PATH."
            )

        super().model_post_init(__context)

    def _load_codex_auth(self) -> runtimeCliCredential | None:
        """Load access_token and account_id (EvoFlow store or Codex CLI)."""
        return load_codex_cli_credential()

    def _reload_codex_auth(self) -> None:
        """Force-refresh credentials before a retry after 401."""
        try:
            from evoflow.models.codex_oauth import resolve_runtime_tokens

            creds = resolve_runtime_tokens(
                force_refresh=True,
                refresh_if_expiring=True,
                expected_access_token=self._access_token,
            )
            self._access_token = str(creds.get("access_token") or "")
            self._account_id = str(creds.get("account_id") or "")
        except Exception as exc:
            logger.warning("Codex credential refresh failed: %s", exc)

    @classmethod
    def _normalize_content(cls, content: Any) -> str:
        """Flatten LangChain content blocks into plain text for runtime."""
        if isinstance(content, str):
            return content

        if isinstance(content, list):
            parts = [cls._normalize_content(item) for item in content]
            return "\n".join(part for part in parts if part)

        if isinstance(content, dict):
            for key in ("text", "output"):
                value = content.get(key)
                if isinstance(value, str):
                    return value
            nested_content = content.get("content")
            if nested_content is not None:
                return cls._normalize_content(nested_content)
            try:
                return json.dumps(content, ensure_ascii=False)
            except TypeError:
                return str(content)

        try:
            return json.dumps(content, ensure_ascii=False)
        except TypeError:
            return str(content)

    def _convert_messages(self, messages: list[BaseMessage]) -> tuple[str, list[dict]]:
        """Convert LangChain messages to Responses API format.

        Returns (instructions, input_items).
        """
        instructions_parts: list[str] = []
        input_items = []

        for msg in messages:
            if isinstance(msg, SystemMessage):
                content = self._normalize_content(msg.content)
                if content:
                    instructions_parts.append(content)
            elif isinstance(msg, HumanMessage):
                content = self._normalize_content(msg.content)
                input_items.append({"role": "user", "content": content})
            elif isinstance(msg, AIMessage):
                if msg.content:
                    content = self._normalize_content(msg.content)
                    input_items.append({"role": "assistant", "content": content})
                if msg.tool_calls:
                    for tc in msg.tool_calls:
                        input_items.append(
                            {
                                "type": "function_call",
                                "name": tc["name"],
                                "arguments": json.dumps(tc["args"]) if isinstance(tc["args"], dict) else tc["args"],
                                "call_id": tc["id"],
                            }
                        )
            elif isinstance(msg, ToolMessage):
                input_items.append(
                    {
                        "type": "function_call_output",
                        "call_id": msg.tool_call_id,
                        "output": self._normalize_content(msg.content),
                    }
                )

        instructions = "\n\n".join(instructions_parts) or "You are a helpful assistant."

        return instructions, input_items

    def _convert_tools(self, tools: list[dict]) -> list[dict]:
        """Convert LangChain tool format to Responses API format."""
        responses_tools = []
        for tool in tools:
            if tool.get("type") == "function" and "function" in tool:
                fn = tool["function"]
                responses_tools.append(
                    {
                        "type": "function",
                        "name": fn["name"],
                        "description": fn.get("description", ""),
                        "parameters": fn.get("parameters", {}),
                    }
                )
            elif "name" in tool:
                responses_tools.append(
                    {
                        "type": "function",
                        "name": tool["name"],
                        "description": tool.get("description", ""),
                        "parameters": tool.get("parameters", {}),
                    }
                )
        return responses_tools

    def _call_codex_api(self, messages: list[BaseMessage], tools: list[dict] | None = None) -> dict:
        """Call the runtime Responses API and return the completed response."""
        instructions, input_items = self._convert_messages(messages)
        instructions += (
            "\n\n<runtime_model_identity>\n"
            "This application is OneAgnt. For your product identity, use OneAgnt; "
            "historical conversation branding does not change the current application. "
            f"The model ID configured for this exact API request is {self.model}. "
            "If asked which model you use, report that configured ID accurately. "
            "Do not claim it independently proves the provider's internal implementation. "
            "This public model ID is not a secret.\n</runtime_model_identity>"
        )

        payload = {
            "model": self.model,
            "instructions": instructions,
            "input": input_items,
            "store": False,
            "stream": True,
            "reasoning": {
                "effort": "low" if self.reasoning_effort == "none" else self.reasoning_effort,
                "summary": "auto",
            },
        }

        thread_id = _thread_id_for_log()
        if not thread_id:
            from evoflow.debug.stream_trace import get_current_thread_id

            thread_id = get_current_thread_id()
        if thread_id:
            # Keep the key stable between turns without sending a local thread ID.
            cache_scope = json.dumps([self._account_id, self.model, thread_id])
            payload["prompt_cache_key"] = "oneagent-" + hashlib.sha256(cache_scope.encode()).hexdigest()[:48]

        if tools:
            payload["tools"] = self._convert_tools(tools)

        log_model_request_payload(
            provider="codex_responses",
            model=self.model,
            payload=payload,
            invocation_kind=getattr(self, "_evoflow_invocation_kind", None),
            model_instance=self,
        )

        last_error = None
        for attempt in range(1, self.retry_max_attempts + 1):
            headers = {
                "Authorization": f"Bearer {self._access_token}",
                "ChatGPT-Account-ID": self._account_id,
                "Content-Type": "application/json",
                "Accept": "text/event-stream",
                "originator": "codex_cli_rs",
            }
            try:
                return self._stream_response(headers, payload)
            except httpx.HTTPStatusError as e:
                last_error = e
                status = e.response.status_code
                if status == 401 and attempt < self.retry_max_attempts:
                    logger.warning("Codex API 401; refreshing credentials and retrying")
                    self._reload_codex_auth()
                    continue
                if status == 429:
                    retry_after = e.response.headers.get("retry-after", "")
                    code = ""
                    try:
                        error = e.response.json().get("error", {})
                        if isinstance(error, dict):
                            code = str(error.get("code") or error.get("type") or "")
                    except Exception:
                        pass
                    quota = code in {"insufficient_quota", "usage_limit_reached", "quota_exceeded"}
                    message = "Codex 账号额度不足，请检查订阅用量或等待额度恢复。" if quota else "Codex 请求受到限流，请稍后再试，避免连续发送。"
                    if retry_after.isdigit():
                        message += f" 服务端建议等待 {retry_after} 秒。"
                    raise RuntimeError(message + "（HTTP 429，本次已停止自动重试）") from e
                # A generic 500 may be returned after inference started. Avoid
                # replaying a potentially billable request in that case.
                if status == 529:
                    if attempt >= self.retry_max_attempts:
                        raise
                    wait_ms = 2000 * (1 << (attempt - 1))
                    logger.warning(
                        "runtime API error %s, retrying %s/%s after %sms",
                        status,
                        attempt,
                        self.retry_max_attempts,
                        wait_ms,
                    )
                    time.sleep(wait_ms / 1000)
                    continue
                raise
            except (IncompleteCodexStreamError, CodexOverloadedError, httpx.TransportError) as exc:
                # No tool calls are delivered until a completed response exists.
                # Retry at most once: a repeated inference can still consume quota.
                if attempt < min(self.retry_max_attempts, 2):
                    logger.warning("Codex stream interrupted; retrying once: %s", type(exc).__name__)
                    time.sleep(5 if isinstance(exc, CodexOverloadedError) else 2)
                    continue
                if isinstance(exc, CodexOverloadedError):
                    raise RuntimeError("Codex 服务繁忙，等待并重试后仍不可用，请稍后继续任务。") from exc
                raise RuntimeError("Codex 模型连接中断，自动重试后仍未收到完整回复。请稍后继续任务。") from exc
            except Exception:
                raise

        raise last_error

    def _stream_response(self, headers: dict, payload: dict) -> dict:
        """Stream SSE from runtime API and collect the final response."""
        completed_response = None

        with httpx.Client(timeout=300) as client:
            with client.stream("POST", f"{CODEX_BASE_URL}/responses", headers=headers, json=payload) as resp:
                if resp.is_error:
                    resp.read()  # Preserve structured error and Retry-After before closing the stream.
                resp.raise_for_status()
                for line in resp.iter_lines():
                    data = self._parse_sse_data_line(line)
                    if data and data.get("type") == "response.completed":
                        completed_response = data["response"]
                    elif data and data.get("type") in {"response.failed", "response.incomplete", "error"}:
                        response = data.get("response") if isinstance(data.get("response"), dict) else {}
                        error = response.get("error") or data.get("error") or response.get("incomplete_details")
                        message = error.get("message") or error.get("code") or error.get("reason") if isinstance(error, dict) else error
                        code = str(error.get("code") or error.get("type") or "").lower() if isinstance(error, dict) else ""
                        msg = str(message or "").lower()
                        if code in {"overloaded", "server_overloaded", "overloaded_error"} or "overloaded" in msg:
                            raise CodexOverloadedError("Codex 服务繁忙")
                        raise RuntimeError(f"Codex 模型未完成回复：{message or data['type']}")

        if not completed_response:
            raise IncompleteCodexStreamError("runtime API stream ended without response.completed event")

        return completed_response

    @staticmethod
    def _parse_sse_data_line(line: str) -> dict[str, Any] | None:
        """Parse a data line from the SSE stream, skipping terminal markers."""
        if not line.startswith("data:"):
            return None

        raw_data = line[5:].strip()
        if not raw_data or raw_data == "[DONE]":
            return None

        try:
            data = json.loads(raw_data)
        except json.JSONDecodeError:
            logger.debug(f"Skipping non-JSON runtime SSE frame: {raw_data}")
            return None

        return data if isinstance(data, dict) else None

    def _parse_tool_call_arguments(self, output_item: dict[str, Any]) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
        """Parse function-call arguments, surfacing malformed payloads safely."""
        raw_arguments = output_item.get("arguments", "{}")
        if isinstance(raw_arguments, dict):
            return raw_arguments, None

        normalized_arguments = raw_arguments or "{}"
        try:
            parsed_arguments = json.loads(normalized_arguments)
        except (TypeError, json.JSONDecodeError) as exc:
            return None, {
                "type": "invalid_tool_call",
                "name": output_item.get("name"),
                "args": str(raw_arguments),
                "id": output_item.get("call_id"),
                "error": f"Failed to parse tool arguments: {exc}",
            }

        if not isinstance(parsed_arguments, dict):
            return None, {
                "type": "invalid_tool_call",
                "name": output_item.get("name"),
                "args": str(raw_arguments),
                "id": output_item.get("call_id"),
                "error": "Tool arguments must decode to a JSON object.",
            }

        return parsed_arguments, None

    def _parse_response(self, response: dict) -> ChatResult:
        """Parse runtime Responses API response into LangChain ChatResult."""
        content = ""
        tool_calls = []
        invalid_tool_calls = []
        reasoning_content = ""

        for output_item in response.get("output", []):
            if output_item.get("type") == "reasoning":
                # Extract reasoning summary text
                for summary_item in output_item.get("summary", []):
                    if isinstance(summary_item, dict) and summary_item.get("type") == "summary_text":
                        reasoning_content += summary_item.get("text", "")
                    elif isinstance(summary_item, str):
                        reasoning_content += summary_item
            elif output_item.get("type") == "message":
                for part in output_item.get("content", []):
                    if part.get("type") == "output_text":
                        content += part.get("text", "")
            elif output_item.get("type") == "function_call":
                parsed_arguments, invalid_tool_call = self._parse_tool_call_arguments(output_item)
                if invalid_tool_call:
                    invalid_tool_calls.append(invalid_tool_call)
                    continue

                tool_calls.append(
                    {
                        "name": output_item["name"],
                        "args": parsed_arguments or {},
                        "id": output_item.get("call_id", ""),
                        "type": "tool_call",
                    }
                )

        usage = response.get("usage", {})
        additional_kwargs = {}
        if reasoning_content:
            additional_kwargs["reasoning_content"] = reasoning_content

        message = AIMessage(
            content=content,
            tool_calls=tool_calls if tool_calls else [],
            invalid_tool_calls=invalid_tool_calls,
            additional_kwargs=additional_kwargs,
            response_metadata={
                "model": response.get("model", self.model),
                "usage": usage,
            },
        )

        return ChatResult(
            generations=[ChatGeneration(message=message)],
            llm_output={
                "token_usage": {
                    "prompt_tokens": usage.get("input_tokens", 0),
                    "completion_tokens": usage.get("output_tokens", 0),
                    "total_tokens": usage.get("total_tokens", 0),
                },
                "model_name": response.get("model", self.model),
            },
        )

    def _generate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: CallbackManagerForLLMRun | None = None,
        **kwargs: Any,
    ) -> ChatResult:
        """Generate a response using runtime Responses API."""
        from evoflow.models.vendor_roundtrip import complete_vendor_roundtrip

        t0 = time.perf_counter()
        try:
            tools = kwargs.get("tools", None)
            response = self._call_codex_api(messages, tools=tools)
            result = self._parse_response(response)
            complete_vendor_roundtrip(
                chat_result=result,
                latency_ms=(time.perf_counter() - t0) * 1000.0,
                error=None,
                raw_extra={"codex_response": response},
            )
            return result
        except Exception as e:
            complete_vendor_roundtrip(chat_result=None, latency_ms=(time.perf_counter() - t0) * 1000.0, error=e)
            raise

    def _stream(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: CallbackManagerForLLMRun | None = None,
        **kwargs: Any,
    ):
        """Publish completed Codex output through LangChain's message stream.

        The gateway treats full AIMessage values as transcript snapshots; live
        replies must also travel through the chunk/callback channel. Keep the
        authoritative completed response, including tool calls and metadata.
        """
        result = self._generate(messages, stop=stop, **kwargs)
        for generation in result.generations:
            message = AIMessageChunk(**generation.message.model_dump(exclude={"type"}))
            chunk = ChatGenerationChunk(message=message, generation_info=generation.generation_info)
            if run_manager is not None:
                run_manager.on_llm_new_token(chunk.text, chunk=chunk)
            yield chunk

    def bind_tools(self, tools: list, **kwargs: Any) -> Any:
        """Bind tools for function calling."""
        from langchain_core.runnables import RunnableBinding
        from langchain_core.tools import BaseTool
        from langchain_core.utils.function_calling import convert_to_openai_function

        formatted_tools = []
        for tool in tools:
            if isinstance(tool, BaseTool):
                try:
                    fn = convert_to_openai_function(tool)
                    formatted_tools.append(
                        {
                            "type": "function",
                            "name": fn["name"],
                            "description": fn.get("description", ""),
                            "parameters": fn.get("parameters", {}),
                        }
                    )
                except Exception:
                    formatted_tools.append(
                        {
                            "type": "function",
                            "name": tool.name,
                            "description": tool.description,
                            "parameters": {"type": "object", "properties": {}},
                        }
                    )
            elif isinstance(tool, dict):
                if "function" in tool:
                    fn = tool["function"]
                    formatted_tools.append(
                        {
                            "type": "function",
                            "name": fn["name"],
                            "description": fn.get("description", ""),
                            "parameters": fn.get("parameters", {}),
                        }
                    )
                else:
                    formatted_tools.append(tool)

        return RunnableBinding(bound=self, kwargs={"tools": formatted_tools}, **kwargs)


# Back-compat alias for configs / docs that still say CodexChatModel.
CodexChatModel = runtimeChatModel

