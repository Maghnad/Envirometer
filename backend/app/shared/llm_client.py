"""Multi-provider async LLM client supporting blank-key deterministic fallback."""

from __future__ import annotations

import logging
from typing import Any

import httpx

from app.config import get_settings

logger = logging.getLogger("envirometer.llm")


class LLMClient:
    """Async adapter supporting Gemini, OpenAI, and OpenAI-compatible APIs."""

    def __init__(self, http_client: httpx.AsyncClient | None = None) -> None:
        """Initialize client configuration from environment settings."""
        self.settings = get_settings()
        self._http_client = http_client

    @property
    def is_configured(self) -> bool:
        """Return True only when an external LLM API key is populated."""
        return bool(self.settings.llm_api_key.strip())

    async def generate_text(
        self,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.2,
    ) -> str | None:
        """Request a grounded completion or return None for deterministic fallback."""
        if not self.is_configured:
            return None

        try:
            if self.settings.llm_provider == "gemini":
                return await self._call_gemini(system_prompt, user_prompt, temperature)
            return await self._call_openai_compat(
                system_prompt, user_prompt, temperature
            )
        except (httpx.HTTPError, KeyError, ValueError, TypeError) as exc:
            logger.warning("LLM provider fallback activated: %s", exc)
            return None

    async def _post_json(
        self,
        url: str,
        payload: dict[str, Any],
        headers: dict[str, str],
    ) -> dict[str, Any]:
        """Execute an HTTP POST call reusing an injected client when present."""
        if self._http_client is not None:
            response = await self._http_client.post(
                url, json=payload, headers=headers, timeout=15.0
            )
            response.raise_for_status()
            result: dict[str, Any] = response.json()
            return result

        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(url, json=payload, headers=headers)
            response.raise_for_status()
            parsed: dict[str, Any] = response.json()
            return parsed

    async def _call_gemini(
        self,
        system_prompt: str,
        user_prompt: str,
        temperature: float,
    ) -> str | None:
        """Call Google Gemini generateContent REST API."""
        model = self.settings.llm_model
        api_key = self.settings.llm_api_key.strip()
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{model}:generateContent?key={api_key}"
        )
        payload = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {"temperature": temperature, "maxOutputTokens": 600},
        }
        data = await self._post_json(url, payload, {"Content-Type": "application/json"})
        candidates = data.get("candidates", [])
        if not candidates:
            return None
        parts = candidates[0].get("content", {}).get("parts", [])
        return str(parts[0].get("text", "")).strip() or None

    async def _call_openai_compat(
        self,
        system_prompt: str,
        user_prompt: str,
        temperature: float,
    ) -> str | None:
        """Call OpenAI or any OpenAI-compatible chat completions endpoint."""
        base_url = self.settings.llm_base_url.strip() or "https://api.openai.com/v1"
        url = f"{base_url.rstrip('/')}/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.settings.llm_api_key.strip()}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": self.settings.llm_model,
            "temperature": temperature,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        data = await self._post_json(url, payload, headers)
        choices = data.get("choices", [])
        if not choices:
            return None
        content = choices[0].get("message", {}).get("content", "")
        return str(content).strip() or None

    async def embed_text(self, text: str) -> list[float] | None:
        """Compute semantic text embedding via Google Gemini embedContent REST API."""
        if not self.is_configured or self.settings.llm_provider != "gemini":
            return None

        model = self.settings.gemini_embedding_model
        api_key = self.settings.llm_api_key.strip()
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{model}:embedContent?key={api_key}"
        )
        payload = {"content": {"parts": [{"text": text}]}}
        try:
            data = await self._post_json(
                url, payload, {"Content-Type": "application/json"}
            )
            values = data.get("embedding", {}).get("values")
            if isinstance(values, list) and values:
                return [float(val) for val in values]
        except (httpx.HTTPError, KeyError, TypeError, ValueError) as exc:
            logger.warning("Gemini embedding fallback activated: %s", exc)
        return None
