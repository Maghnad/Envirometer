"""Shared async HTTP JSON helper eliminating duplicate client lifecycle code."""

from __future__ import annotations

from contextlib import AbstractAsyncContextManager, nullcontext
from dataclasses import dataclass
from typing import Any

import httpx


@dataclass(frozen=True, slots=True)
class HttpRequestOptions:
    """Optional parameters, JSON payload, headers, and pooled client override."""

    params: dict[str, str] | None = None
    json_body: dict[str, Any] | None = None
    headers: dict[str, str] | None = None
    timeout: float = 8.0
    http_client: httpx.AsyncClient | None = None


async def request_json(
    method: str,
    url: str,
    options: HttpRequestOptions | None = None,
) -> dict[str, Any]:
    """Execute an async HTTP request and return the decoded JSON object."""
    opts = options or HttpRequestOptions()
    client_cm: AbstractAsyncContextManager[httpx.AsyncClient] = (
        nullcontext(opts.http_client)
        if opts.http_client is not None
        else httpx.AsyncClient(timeout=opts.timeout)
    )
    async with client_cm as client:
        resp = await client.request(
            method,
            url,
            params=opts.params,
            json=opts.json_body,
            headers=opts.headers,
            timeout=opts.timeout,
        )
        resp.raise_for_status()
        parsed: dict[str, Any] = resp.json()
        return parsed
