"""Copy-only regeneration: re-runs the LLM text agents (Persona/Strategy/Content/
Email) over EXISTING clusters, preserving budgets (incl. user overrides), lead
scores, the campaign calendar, and analytics. Rule-based fallbacks apply when
no API key is configured, so this works on no-key runs too."""
from typing import Any, Callable

from agents import PersonaAgent, StrategyAgent, ContentAgent, EmailAgent, CampaignAgent

PRESERVED = ("total_budget", "budget_allocation", "est_leads", "avg_cpl")

REGEN_STEPS = ["persona", "strategy", "content", "email"]


def merge_strategies(old: list[dict], new: list[dict]) -> list[dict]:
    """Keep new text/copy, restore the previous (possibly user-overridden) budgets."""
    old_by_id = {s.get("cluster_id"): s for s in old}
    merged = []
    for s in new:
        prev = old_by_id.get(s.get("cluster_id"), {})
        merged.append({**s, **{k: prev[k] for k in PRESERVED if k in prev}})
    return merged


def regenerate_copy(result: dict[str, Any], brief: dict | None = None,
                    notify: Callable[[str, str], None] | None = None) -> dict[str, Any]:
    def note(step, msg):
        if notify:
            notify(step, msg)

    clusters = result.get("clusters") or []
    note("persona", "Regenerating buyer personas...")
    personas = PersonaAgent().run(clusters, brief=brief)

    note("strategy", "Rewriting strategy messaging and ad copy...")
    strategies = StrategyAgent().run(personas, brief=brief)
    strategies = merge_strategies(result.get("strategies") or [], strategies)

    note("content", "Regenerating creative assets and targeting lists...")
    content = ContentAgent().run(strategies, result.get("campaign_plan") or {}, brief=brief)

    note("email", "Regenerating email nurture sequences...")
    emails = EmailAgent().run(strategies, brief=brief)

    campaign_plan = dict(result.get("campaign_plan") or {})
    campaign_plan["ad_library"] = CampaignAgent()._build_ad_library(strategies)

    return {**result, "personas": personas, "strategies": strategies,
            "content": content, "email_sequences": emails,
            "campaign_plan": campaign_plan}
