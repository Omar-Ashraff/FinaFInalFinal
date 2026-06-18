"""LLM-generated personas must carry the same numeric cluster facts as
rule-based ones — otherwise lead scoring (revenue opportunity), budget
estimation, and analytics silently degrade exactly when an API key is used."""
import json
from types import SimpleNamespace

from agents.persona_agent import PersonaAgent
from agents.strategy_agent import StrategyAgent
from agents.lead_scoring_agent import LeadScoringAgent


class FakeClient:
    """Returns a minimal valid persona JSON like a real LLM call would."""
    def __init__(self):
        self.messages = self

    def create(self, **kw):
        data = {"name": "High-Net-Worth Cairo Resident", "age_range": "35-55",
                "income_level": "High", "description": "d",
                "motivations": ["Exclusivity and prestige", "Compound security"],
                "pain_points": ["p"], "preferred_channels": ["Facebook"],
                "messaging_angle": "Own a rare piece of Cairo's skyline.",
                "budget_range": "5,000,000-20,000,000 EGP"}
        return SimpleNamespace(content=[SimpleNamespace(text=json.dumps(data))],
                               usage=SimpleNamespace(input_tokens=0, output_tokens=0))


def _cluster():
    return {"id": 0, "label": "Ultra-Premium", "unit_count": 14427,
            "centroid": {"avg_price": 12_000_000, "avg_area": 220, "avg_price_psm": 55_000},
            "locations": {"Cairo": 14427}, "unit_types": {"Villa": 14427}}


def _llm_personas():
    agent = PersonaAgent()
    agent.client = FakeClient()
    return agent.run([_cluster()])


def test_llm_persona_carries_pricing_facts():
    p = _llm_personas()[0]
    assert p["unit_count"] == 14427
    assert p["avg_unit_price"] == 12_000_000   # was missing -> zeroed revenue scoring


def test_revenue_scoring_nonzero_on_llm_personas():
    personas = _llm_personas()
    strategies = StrategyAgent().run(personas)
    scores = LeadScoringAgent().run(personas, strategies)
    assert scores[0]["breakdown"]["revenue_opportunity"] == 30   # 14427 units x 12M EGP >> cap


def test_messaging_fallback_uses_personas_own_angle():
    personas = _llm_personas()   # name not in MESSAGING_TEMPLATES
    s = StrategyAgent().run(personas)[0]
    assert s["messaging"]["emotional"] == "Own a rare piece of Cairo's skyline."
    # known template names keep their curated messaging
    s2 = StrategyAgent().run([{"name": "Luxury Buyers", "cluster_id": 1,
                               "preferred_channels": ["Instagram"], "income_level": "Very High"}])[0]
    assert "waves" in s2["messaging"]["emotional"]
