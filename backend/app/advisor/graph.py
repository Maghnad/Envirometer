"""LangGraph stateful workflow strictly grounded in deterministic telemetry."""

from __future__ import annotations

from collections.abc import Callable
from typing import Protocol, TypedDict, cast

from langgraph.graph import END, StateGraph

from app.advisor.knowledge import retrieve_relevant_guidance_async
from app.advisor.schemas import AdvisorChatResponse, GroundedTelemetryRef
from app.shared.llm_client import LLMClient

KIDS_SAFE_NAQI_LIMIT = 150
STANDARD_DISCLAIMER = (
    "Health Disclaimer: Telemetry uses ambient forecasts and physics models, "
    "not medical diagnosis. Consult a physician for asthma or respiratory symptoms."
)


class AdvisorState(TypedDict):
    """Typed LangGraph state passed across retrieval and synthesis nodes."""

    question: str
    telemetry: GroundedTelemetryRef
    guidance_note: str
    reply: str
    mode: str


class AdvisorRunnable(Protocol):
    """Typed protocol for compiled LangGraph advisor workflows."""

    async def ainvoke(self, input_state: AdvisorState) -> AdvisorState:
        """Execute graph state transitions asynchronously."""


def _kid_safety_detail(tel: GroundedTelemetryRef) -> str:
    """Format kid-specific outdoor safety guidance from NAQI."""
    safety = (
        "Outdoor exposure is relatively safer."
        if tel.outdoor_naqi <= KIDS_SAFE_NAQI_LIMIT
        else "Avoid outdoor toddler play right now."
    )
    return (
        f"{safety} Best daytime ventilation/brief check window is "
        f"{tel.cleanest_window}."
    )


_INTENT_BUILDERS: tuple[
    tuple[tuple[str, ...], Callable[[GroundedTelemetryRef], str]],
    ...,
] = (
    (("toddler", "kid", "child", "outside", "play", "safe"), _kid_safety_detail),
    (
        ("window", "air out", "ventilat", "open"),
        lambda tel: (
            f"Use the Cleanest Window Finder slot ({tel.cleanest_window}) to "
            "cross-ventilate briefly, keeping rooms sealed during morning/night peaks."
        ),
    ),
    (
        ("indoor", "purifier", "cook", "incense", "room"),
        lambda tel: (
            f"Current indoor mitigation projects NAQI {tel.projected_indoor_naqi} "
            f"(avoiding {tel.pm25_avoided_ugm3:.1f} µg/m³ PM2.5)."
        ),
    ),
    (
        ("commute", "metro", "car", "swap", "co2"),
        lambda tel: (
            f"Recommended commute & cooking swaps save "
            f"{tel.co2e_saved_kg_per_year:.1f} kg CO2e/year and cut "
            f"{tel.pm25_avoided_ugm3:.1f} µg/m³ PM2.5."
        ),
    ),
)


def _deterministic_grounded_reply(state: AdvisorState) -> str:
    """Compose a factual grounded answer when external LLM keys are unconfigured."""
    q = state["question"].lower()
    tel = state["telemetry"]
    intro = (
        f"In {tel.city}, current outdoor NAQI is {tel.outdoor_naqi} "
        f"({tel.outdoor_band.value})."
    )
    detail = (
        f"Cleanest Window is {tel.cleanest_window}; projected indoor NAQI is "
        f"{tel.projected_indoor_naqi}, saving {tel.co2e_saved_kg_per_year:.1f} kg "
        "CO2e/year with recommended swaps."
    )
    for keywords, builder in _INTENT_BUILDERS:
        if any(word in q for word in keywords):
            detail = builder(tel)
            break

    return f"{intro} {detail} {state['guidance_note']}"


def build_advisor_graph(llm_client: LLMClient) -> AdvisorRunnable:
    """Compile a deterministic + optional-LLM LangGraph advisor workflow."""

    async def retrieve_node(state: AdvisorState) -> dict[str, str]:
        entry = await retrieve_relevant_guidance_async(state["question"], llm_client)
        return {"guidance_note": entry.text}

    async def synthesize_node(state: AdvisorState) -> dict[str, str]:
        tel = state["telemetry"]
        if llm_client.is_configured:
            system = (
                "You are Envirometer's AI Air Advisor. Answer concisely using ONLY "
                "the provided grounded telemetry facts. Never invent metrics."
            )
            prompt = (
                f"Question: {state['question']}\n"
                f"Telemetry: city={tel.city}, outdoor_naqi={tel.outdoor_naqi} "
                f"({tel.outdoor_band.value}), cleanest_window={tel.cleanest_window}, "
                f"indoor_naqi={tel.projected_indoor_naqi}, "
                f"pm25_avoided={tel.pm25_avoided_ugm3}, "
                f"co2e_saved_yr={tel.co2e_saved_kg_per_year}\n"
                f"Guidance: {state['guidance_note']}"
            )
            llm_reply = await llm_client.generate_text(system, prompt)
            if llm_reply:
                return {"reply": llm_reply, "mode": "llm_grounded"}

        return {
            "reply": _deterministic_grounded_reply(state),
            "mode": "deterministic_grounded",
        }

    workflow = StateGraph(AdvisorState)
    workflow.add_node("retrieve", retrieve_node)
    workflow.add_node("synthesize", synthesize_node)
    workflow.set_entry_point("retrieve")
    workflow.add_edge("retrieve", "synthesize")
    workflow.add_edge("synthesize", END)
    return cast(AdvisorRunnable, workflow.compile())


def format_advisor_response(result: AdvisorState) -> AdvisorChatResponse:
    """Convert compiled LangGraph state output to API schema."""
    return AdvisorChatResponse(
        reply=result["reply"],
        mode=result["mode"],
        disclaimer=STANDARD_DISCLAIMER,
        telemetry=result["telemetry"],
    )
