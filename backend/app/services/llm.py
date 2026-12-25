"""
Thin abstraction over OpenAI / Anthropic so the rest of the codebase
doesn't care which provider is active.
"""

import structlog
from typing import List, Optional

from app.core.config import settings

logger = structlog.get_logger(__name__)


class Message:
    def __init__(self, role: str, content: str):
        self.role = role
        self.content = content


class LLMResponse:
    def __init__(self, content: str, input_tokens: int = 0, output_tokens: int = 0):
        self.content = content
        self.input_tokens = input_tokens
        self.output_tokens = output_tokens

    @property
    def total_tokens(self) -> int:
        return self.input_tokens + self.output_tokens


async def complete(
    messages: List[dict],
    system: Optional[str] = None,
    model: Optional[str] = None,
    max_tokens: int = 2048,
    temperature: float = 0.3,
) -> LLMResponse:
    """
    Unified chat completion.  messages = [{"role": "user"|"assistant", "content": "..."}]
    """
    model = model or settings.DEFAULT_MODEL
    provider = settings.DEFAULT_LLM_PROVIDER

    if provider == "anthropic":
        return await _anthropic_complete(messages, system, model, max_tokens, temperature)
    elif provider == "openai":
        return await _openai_complete(messages, system, model, max_tokens, temperature)
    else:
        raise ValueError(f"Unknown LLM provider: {provider}")


async def _anthropic_complete(messages, system, model, max_tokens, temperature) -> LLMResponse:
    import anthropic

    client = anthropic.AsyncAnthropic(api_key=settings.ANTHROPIC_API_KEY)
    kwargs: dict = dict(
        model=model,
        max_tokens=max_tokens,
        temperature=temperature,
        messages=messages,
    )
    if system:
        kwargs["system"] = system

    resp = await client.messages.create(**kwargs)
    text = resp.content[0].text if resp.content else ""
    return LLMResponse(
        content=text,
        input_tokens=resp.usage.input_tokens,
        output_tokens=resp.usage.output_tokens,
    )


async def _openai_complete(messages, system, model, max_tokens, temperature) -> LLMResponse:
    from openai import AsyncOpenAI

    client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
    msgs = []
    if system:
        msgs.append({"role": "system", "content": system})
    msgs.extend(messages)

    resp = await client.chat.completions.create(
        model=model,
        messages=msgs,
        max_tokens=max_tokens,
        temperature=temperature,
    )
    text = resp.choices[0].message.content or ""
    usage = resp.usage
    return LLMResponse(
        content=text,
        input_tokens=usage.prompt_tokens if usage else 0,
        output_tokens=usage.completion_tokens if usage else 0,
    )
