"""Shared async HTTP JSON helper eliminating duplicate client lifecycle code."""

from __future__ import annotations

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
    if opts.http_client is not None:
        resp = await opts.http_client.request(
            method,
            url,
            params=opts.params,
            json=opts.json_body,
            headers=opts.headers,
            timeout=opts.timeout,
        )
        resp.raise_for_status()
        data: dict[str, Any] = resp.json()
        return data

    async with httpx.AsyncClient(timeout=opts.timeout) as client:
        resp = await client.request(
            method,
            url,
            params=opts.params,
            json=opts.json_body,
            headers=opts.headers,
        )
        resp.raise_for_status()
        parsed: dict[str, Any] = resp.json()
        return parsed
