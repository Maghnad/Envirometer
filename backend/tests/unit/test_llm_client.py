from __future__ import annotations

import json

import httpx
import pytest

from app.advisor.graph import (
    AdvisorState,
    build_advisor_graph,
    format_advisor_response,
)
from app.advisor.schemas import GroundedTelemetryRef
from app.config import get_settings
from app.shared.llm_client import LLMClient
from app.shared.naqi import NAQIBand


@pytest.mark.asyncio
async def test_llm_client_unconfigured_returns_none(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("LLM_API_KEY", "")
    get_settings.cache_clear()
    client = LLMClient()
    assert client.is_configured is False
    assert await client.generate_text("sys", "user") is None


@pytest.mark.asyncio
async def test_llm_client_gemini_paths(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LLM_PROVIDER", "gemini")
    monkeypatch.setenv("LLM_API_KEY", "test-gemini-key")
    get_settings.cache_clear()

    def _ok_handler(_request: httpx.Request) -> httpx.Response:
        body = {"candidates": [{"content": {"parts": [{"text": "Open at 14:00."}]}}]}
        return httpx.Response(200, json=body)

    async with httpx.AsyncClient(transport=httpx.MockTransport(_ok_handler)) as http:
        client = LLMClient(http_client=http)
        assert client.is_configured is True
        assert await client.generate_text("sys", "prompt") == "Open at 14:00."

    def _empty_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"candidates": []})

    async with httpx.AsyncClient(transport=httpx.MockTransport(_empty_handler)) as http:
        assert await LLMClient(http_client=http).generate_text("sys", "prompt") is None

    def _err_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(500, text="upstream error")

    async with httpx.AsyncClient(transport=httpx.MockTransport(_err_handler)) as http:
        assert await LLMClient(http_client=http).generate_text("sys", "prompt") is None


@pytest.mark.asyncio
async def test_llm_client_openai_compatible_and_advisor_graph(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("LLM_PROVIDER", "openai_compatible")
    monkeypatch.setenv("LLM_API_KEY", "test-openai-key")
    monkeypatch.setenv("LLM_BASE_URL", "https://example.invalid/v1")
    get_settings.cache_clear()

    def _openai_handler(request: httpx.Request) -> httpx.Response:
        payload = json.loads(request.content.decode("utf-8"))
        assert payload["messages"][0]["role"] == "system"
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": "Keep purifier on high."}}]},
        )

    transport = httpx.MockTransport(_openai_handler)
    async with httpx.AsyncClient(transport=transport) as http:
        client = LLMClient(http_client=http)
        reply = await client.generate_text("sys", "user")
        assert reply == "Keep purifier on high."

        graph = build_advisor_graph(client)
        state: AdvisorState = {
            "question": "Should I run a purifier?",
            "telemetry": GroundedTelemetryRef(
                city="Delhi NCR",
                outdoor_naqi=320,
                outdoor_band=NAQIBand.VERY_POOR,
                cleanest_window="14:00 - 16:00",
                projected_indoor_naqi=58,
                pm25_avoided_ugm3=110.0,
                co2e_saved_kg_per_year=680.0,
            ),
            "guidance_note": "",
            "reply": "",
            "mode": "deterministic_grounded",
        }
        result = await graph.ainvoke(state)  # type: ignore[attr-defined]
        formatted = format_advisor_response(result)
        assert formatted.mode == "llm_grounded"
        assert formatted.reply == "Keep purifier on high."

    def _empty_choices(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"choices": []})

    async with httpx.AsyncClient(transport=httpx.MockTransport(_empty_choices)) as http:
        assert await LLMClient(http_client=http).generate_text("sys", "user") is None


@pytest.mark.asyncio
async def test_gemini_embeddings_and_semantic_rag(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.advisor.knowledge import (
        _GEMINI_CORPUS_CACHE,
        retrieve_relevant_guidance_async,
    )

    _GEMINI_CORPUS_CACHE.clear()
    monkeypatch.setenv("LLM_PROVIDER", "gemini")
    monkeypatch.setenv("LLM_API_KEY", "test-gemini-key")
    get_settings.cache_clear()

    def _embed_handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        text = str(body["content"]["parts"][0]["text"]).lower()
        vec = [1.0, 0.0] if "purifier" in text or "hepa" in text else [0.0, 1.0]
        return httpx.Response(200, json={"embedding": {"values": vec}})

    async with httpx.AsyncClient(transport=httpx.MockTransport(_embed_handler)) as http:
        client = LLMClient(http_client=http)
        entry = await retrieve_relevant_guidance_async("Which HEPA purifier?", client)
        assert entry.topic == "indoor_filtration"
