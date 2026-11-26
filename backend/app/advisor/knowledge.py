"""Deterministic cosine-similarity RAG retrieval over clinical CPCB guidance."""

from __future__ import annotations

import math
from dataclasses import dataclass

from app.shared.llm_client import LLMClient

_VOCAB: tuple[str, ...] = (
    "toddler",
    "kid",
    "child",
    "elderly",
    "asthma",
    "window",
    "ventilate",
    "purifier",
    "hepa",
    "cooking",
    "incense",
    "metro",
    "commute",
    "exercise",
    "smog",
    "mask",
)


@dataclass(frozen=True, slots=True)
class KnowledgeEntry:
    """Curated evidence-based air quality guidance snippet."""

    topic: str
    text: str


_CORPUS: tuple[KnowledgeEntry, ...] = (
    KnowledgeEntry(
        topic="children_elderly",
        text=(
            "Children breathe faster per kilogram of body weight; avoid outdoor "
            "play when NAQI exceeds 150 and prioritize indoor active games."
        ),
    ),
    KnowledgeEntry(
        topic="ventilation",
        text=(
            "Winter nocturnal temperature inversions trap PM2.5 close to the "
            "ground; limit window airing strictly to the midday boundary-layer dip."
        ),
    ),
    KnowledgeEntry(
        topic="indoor_filtration",
        text=(
            "Running a CADR-matched HEPA H13 purifier or DIY MERV-13 fan filter "
            "with doors sealed reduces bedroom PM2.5 substantially."
        ),
    ),
    KnowledgeEntry(
        topic="commute_swaps",
        text=(
            "Switching daily car trips to metro cuts commuter PM2.5 inhalation "
            "exposure via cabin filtration and lowers annual CO2e emissions."
        ),
    ),
)


def _embed_text(text: str) -> list[float]:
    """Compute normalized bag-of-keywords embedding matching 16-dim vector space."""
    lowered = text.lower()
    raw = [1.0 if token in lowered else 0.0 for token in _VOCAB]
    norm = math.sqrt(sum(val * val for val in raw)) or 1.0
    return [val / norm for val in raw]


def _cosine_similarity(vec_a: list[float], vec_b: list[float]) -> float:
    """Compute cosine similarity between two numeric vectors."""
    dot = sum(a * b for a, b in zip(vec_a, vec_b, strict=False))
    norm_a = math.sqrt(sum(a * a for a in vec_a)) or 1.0
    norm_b = math.sqrt(sum(b * b for b in vec_b)) or 1.0
    return dot / (norm_a * norm_b)


_GEMINI_CORPUS_CACHE: dict[str, list[float]] = {}


def retrieve_relevant_guidance(query: str) -> KnowledgeEntry:
    """Return highest cosine-similarity clinical guidance entry for query."""
    q_vec = _embed_text(query)
    best_entry = _CORPUS[0]
    best_score = -1.0
    for entry in _CORPUS:
        doc_vec = _embed_text(f"{entry.topic} {entry.text}")
        score = sum(a * b for a, b in zip(q_vec, doc_vec, strict=True))
        if score > best_score:
            best_score = score
            best_entry = entry
    return best_entry


async def retrieve_relevant_guidance_async(
    query: str,
    llm_client: LLMClient | None = None,
) -> KnowledgeEntry:
    """Use Gemini semantic embeddings when configured, else deterministic RAG."""
    client = llm_client or LLMClient()
    q_vec = await client.embed_text(query)
    if q_vec is None:
        return retrieve_relevant_guidance(query)

    best_entry = _CORPUS[0]
    best_score = -1.0
    for entry in _CORPUS:
        doc_vec = _GEMINI_CORPUS_CACHE.get(entry.topic)
        if doc_vec is None:
            doc_vec = await client.embed_text(f"{entry.topic} {entry.text}")
            if doc_vec is None:
                return retrieve_relevant_guidance(query)
            _GEMINI_CORPUS_CACHE[entry.topic] = doc_vec
        score = _cosine_similarity(q_vec, doc_vec)
        if score > best_score:
            best_score = score
            best_entry = entry
    return best_entry
